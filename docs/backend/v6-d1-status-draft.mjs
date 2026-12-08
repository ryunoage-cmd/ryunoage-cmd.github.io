import {validateTransition} from './v6-workflow-draft.mjs';
// Staging draft. Requires v6-schema-extension-draft.sql on disposable D1. verifiedProofs must be loaded server-side from private verified records.
export async function updateStatus(db,identity,bookingId,target,expectedRevision,eventId,verifiedProofs){
 if(identity?.verified!==true||identity.role!=='admin')throw Error('forbidden');
 if(!bookingId||!eventId)throw Error('missing identifier');
 const row=await db.prepare('SELECT status,revision FROM bookings WHERE id=?').bind(bookingId).first();
 if(!row)throw Error('not found');
 const next=validateTransition(row.status,target,{...verifiedProofs,revision:row.revision,expectedRevision});
 // Insert event first, conditional on current revision; update only if that event exists.
 // Unique event ID and transactional batch prevent stale requests from writing history.
 const event=db.prepare('INSERT INTO booking_events(id,booking_id,status) SELECT ?,id,? FROM bookings WHERE id=? AND revision=? AND status=?').bind(eventId,target,bookingId,row.revision,row.status);
 const update=db.prepare('UPDATE bookings SET status=?,completed_at=CASE WHEN ?='配達完了' THEN CURRENT_TIMESTAMP ELSE completed_at END,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND status=? AND EXISTS (SELECT 1 FROM booking_events WHERE id=? AND booking_id=? AND status=?)').bind(target,target,bookingId,row.revision,row.status,eventId,bookingId,target);
 const result=await db.batch([event,update]);
 if(result[0].meta.changes!==1||result[1].meta.changes!==1)throw Error('revision conflict');
 return next;
}
// Proof records must be immutable or checked in the same transaction before production.
// Customer tracking endpoint must independently authenticate the tracking token.
// Outbox notifications not yet wired.
