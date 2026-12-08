// Staging draft: append to the SAME D1 batch as conditional event insert and status update.
// Caller must authenticate admin, verify proof, validate transition and use fresh unique event ID.
export function notificationStatement(db,{bookingId,eventId,target,expectedRevision,channel,notificationId}){
 if(!['仮受付','予約確定','集荷完了','配達完了','受付不可'].includes(target))return null;
 if(!['line','email'].includes(channel)||![bookingId,eventId,notificationId].every(x=>typeof x==='string'&&x.length>0&&x.length<=128)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('invalid notification');
 return db.prepare("INSERT INTO notification_outbox(id,booking_id,event_id,channel,state,attempts,next_attempt_at) SELECT ?,b.id,e.id,?,'pending',0,CURRENT_TIMESTAMP FROM bookings b JOIN booking_events e ON e.booking_id=b.id WHERE b.id=? AND e.id=? AND e.status=? AND b.status=? AND b.revision=?").bind(notificationId,channel,bookingId,eventId,target,target,expectedRevision+1);
}
// Add only for a verified recipient who consented to this channel.
// Unique(event_id,channel) prevents duplicate outbox records.
// No LINE sending here; worker must claim jobs atomically and use provider retry keys.
