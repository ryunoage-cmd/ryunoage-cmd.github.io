// Staging draft. sanitizedBytes must originate from a trusted image decoder/re-encoder,
// not directly from HTTP input. No public R2 access.
import {validateProofMetadata} from './v6-private-proof-draft.mjs';
export async function saveProof(db,bucket,identity,{bookingId,proofId,kind,mime,destinationIndex,sanitizedBytes}){
 if(identity?.verified!==true||identity.role!=='admin')throw Error('forbidden');
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(bookingId||'')||!/^[a-f0-9-]{36}$/.test(proofId||''))throw Error('invalid identifier');
 if(!(sanitizedBytes instanceof Uint8Array))throw Error('invalid bytes');
 validateProofMetadata({kind,mime,size:sanitizedBytes.byteLength,destinationIndex});
 const row=await db.prepare('SELECT status,destinations_json FROM bookings WHERE id=?').bind(bookingId).first();
 if(!row|| (kind==='pickup_photo'?row.status!=='集荷へ移動中':row.status!=='配送中'))throw Error('invalid stage');
 const destinations=JSON.parse(row.destinations_json);
 if(!Array.isArray(destinations)||destinationIndex>=destinations.length)throw Error('invalid destination');
 const key='proofs/'+bookingId+'/'+proofId;
 const object=await bucket.put(key,sanitizedBytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:mime}});
 if(!object)throw Error('object already exists');
 // On uncertain DB failure retain private object for reconciliation; never delete blindly.
 const result=await db.prepare('INSERT INTO proofs(id,booking_id,destination_index,kind,object_key,mime_type) SELECT ?,id,?,?,?,? FROM bookings WHERE id=? AND status=?').bind(proofId,destinationIndex,kind,key,mime,bookingId,row.status).run();
 if(result.meta.changes!==1)throw Error('stage changed; reconcile orphan');
 return {proofId,kind,destinationIndex};
}
export async function reportProofIndex(db,identity,bookingId){
 if(identity?.verified!==true||!(identity.role==='admin'||identity.role==='tracking'&&identity.bookingId===bookingId))throw Error('forbidden');
 const booking=await db.prepare("SELECT id,status,updated_at,payment_status FROM bookings WHERE id=? AND status='配達完了'").bind(bookingId).first();
 if(!booking)return null;
 const result=await db.prepare('SELECT id,destination_index,kind,created_at FROM proofs WHERE booking_id=? ORDER BY destination_index,created_at,id').bind(bookingId).all();
 return {booking,proofs:result.results};
}
// Actual decoder, R2 conditional write behavior, retention, orphan cleanup,
// immutable handoff records and completed_at field must be verified before deployment.
