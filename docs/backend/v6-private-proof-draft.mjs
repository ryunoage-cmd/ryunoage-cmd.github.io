// Staging draft: private R2 proof retrieval; no public bucket URLs.
// identity must be verified by the HTTP layer, never supplied by a browser.
export async function readProof(db,bucket,identity,bookingId,proofId){
 if(identity?.verified!==true||!(identity.role==='admin'||identity.role==='tracking'&&identity.bookingId===bookingId))throw Error('forbidden');
 if(typeof bookingId!=='string'||typeof proofId!=='string'||!bookingId||!proofId||bookingId.length>128||proofId.length>128)throw Error('invalid identifier');
 if(identity.role==='tracking'){
 const booking=await db.prepare('SELECT tracking_expires_at,tracking_revoked_at FROM bookings WHERE id=?').bind(bookingId).first();
 if(!booking||booking.tracking_revoked_at!==null||typeof booking.tracking_expires_at!=='string'||!Number.isFinite(Date.parse(booking.tracking_expires_at))||Date.parse(booking.tracking_expires_at)<=Date.now())return null;
 }
 const row=await db.prepare('SELECT object_key,mime_type,created_at,kind FROM proofs WHERE id=? AND booking_id=?').bind(proofId,bookingId).first();
 if(!row||!['image/jpeg','image/png'].includes(row.mime_type))return null;
 const obj=await bucket.get(row.object_key);
 if(!obj||!Number.isSafeInteger(obj.size)||obj.size<1||obj.size>5*1024*1024||obj.httpMetadata?.contentType!==row.mime_type)return null;
 return {body:obj.body,createdAt:row.created_at,kind:row.kind,headers:{'Content-Type':row.mime_type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}};
}
export function validateProofMetadata({kind,mime,size,destinationIndex}){
 if(!['pickup_photo','delivery_photo','signature'].includes(kind)||!['image/jpeg','image/png'].includes(mime)||!Number.isSafeInteger(size)||size<1||size>5*1024*1024||!Number.isSafeInteger(destinationIndex)||destinationIndex<0||destinationIndex>7)throw Error('invalid proof');
 return true;
}
// Upload must decode and re-encode image bytes, strip EXIF, validate destination against booking,
// use immutable random object keys, and reconcile orphaned objects on DB failure.
// Receiver name and handoff time require separate validated records; not implemented here.
