// D1 staging adapter draft. Caller must authenticate owner, validate input and calculate quote server-side.
// Never expose this module as a public endpoint without rate limits and authorization.
export async function insertBooking(db,b) {
 if(!['omakase','charter'].includes(b.plan)||!Number.isSafeInteger(b.distanceM)||b.distanceM<0)throw Error('invalid server route');
 const expected=b.plan==='charter'||b.distanceM>=35000?null:1280+Math.round(b.distanceM/10);
 if(b.quoteYen!==expected)throw Error('server quote mismatch');
 if(!['現金','銀行振込','Square','請求書払い'].includes(b.paymentMethod))throw Error('invalid payment method');
 const sql=`INSERT INTO bookings (id,idempotency_key,request_hash,tracking_token_hash,status,plan,distance_m,quote_yen,customer_json,pickup_json,destinations_json,schedule_json,cargo_json,handoff_json,consent_version,consent_at,payment_method) VALUES (?,?,?,?,'仮受付',?,?,?,?,?,?,?,?,?,?,?,?)`;
 const values=[b.id,b.idempotencyKey,b.requestHash,b.trackingTokenHash,b.plan,b.distanceM,b.quoteYen,...[b.customer,b.pickup,b.destinations,b.schedule,b.cargo,b.handoff].map(JSON.stringify),b.consentVersion,b.consentAt,b.paymentMethod];
 if(values.length!==16||values.some(v=>v===undefined))throw Error('incomplete booking');
 const event=db.prepare("INSERT INTO booking_events(id,booking_id,status) VALUES (?,?,'仮受付')").bind(b.eventId,b.id);
 // D1 batch is transactional; uniqueness conflicts must be handled by an authenticated retry path.
 await db.batch([db.prepare(sql).bind(...values),event]);
 return {id:b.id,status:'仮受付'};
}
export async function findRetry(db,key,requestHash,verifiedOwnerBookingId) {
 const row=await db.prepare('SELECT id,request_hash,status FROM bookings WHERE idempotency_key=?').bind(key).first();
 if(!row)return null;
 if(!verifiedOwnerBookingId||row.id!==verifiedOwnerBookingId||row.request_hash!==requestHash)throw Error('conflict');
 return {id:row.id,status:row.status};
}
// Owner binding and recovery of the tracking credential still require an authenticated session design.
// Notification recipients, outbox insertion and delivery are not enabled here.
