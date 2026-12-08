// Staging draft. Bearer token must never be logged.
export async function trackingView(db,token){
 if(typeof token!=='string'||! /^[0-9a-f]{64}$/.test(token))return null;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const row=await db.prepare('SELECT id,status,payment_status,updated_at,tracking_expires_at,tracking_revoked_at FROM bookings WHERE tracking_token_hash=?').bind(hash).first();
 if(!row||row.tracking_revoked_at!==null||typeof row.tracking_expires_at!=='string')return null;
 const expires=Date.parse(row.tracking_expires_at);if(!Number.isFinite(expires)||expires<=Date.now())return null;
 return {reference:row.id,status:row.status,paymentStatus:row.payment_status,updatedAt:row.updated_at};
}
export function trackingHeaders(){return {'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Type':'application/json; charset=utf-8'}}
// HTTP layer must enforce HTTPS, rate limits and uniform not-found responses.
// Prefer URL fragment exchanged in POST body. Never log credentials.
// Proof images and receiver names require separately authorized private retrieval.
