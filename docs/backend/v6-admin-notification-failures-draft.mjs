// Staging admin notification failure read model; no sending or writes.
export async function listFailedNotifications(db,identity,limit=30){
 if(identity?.verified!==true||identity.role!=='admin')throw Error('forbidden');
 if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('invalid limit');
 const r=await db.prepare("SELECT n.id,n.booking_id,n.channel,n.attempts,n.state,e.status AS event_status FROM notification_outbox n JOIN booking_events e ON e.id=n.event_id AND e.booking_id=n.booking_id WHERE n.state='failed' ORDER BY n.next_attempt_at DESC,n.id LIMIT ?").bind(limit).all();
 return r.results.map(x=>({id:x.id,bookingId:x.booking_id,channel:x.channel,attempts:x.attempts,state:x.state,eventStatus:x.event_status}));
}
// No recipient addresses, message body, secrets or raw provider errors.
// Manual review does not imply resend. Require provider reconciliation before any resend.
