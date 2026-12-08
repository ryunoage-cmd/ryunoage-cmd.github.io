import {validateTransition} from './v6-workflow-draft.mjs';
// Staging draft. Requires v6-schema-extension-draft.sql on disposable D1. verifiedProofs must be loaded server-side from private verified records.
export async function updateStatus(db,identity,bookingId,target,expectedRevision,eventId,verifiedProofs){
 if(identity?.verified!==true||identity.role!=='admin')throw Error('forbidden');
 if(!bookingId||!eventId)throw Error('missing identifier');
 const replay=async()=>{const event=await db.prepare('SELECT booking_id,status FROM booking_events WHERE id=?').bind(eventId).first();if(!event)return null;if(event.booking_id!==bookingId||event.status!==target)throw Error('event identifier conflict');const current=await db.prepare('SELECT status,revision FROM bookings WHERE id=?').bind(bookingId).first();if(!current)throw Error('not found');return {replayed:true,status:current.status,revision:current.revision,refreshRequired:true}};
 const prior=await replay();if(prior)return prior;
 const row=await db.prepare('SELECT status,revision,destinations_json,handoff_json FROM bookings WHERE id=?').bind(bookingId).first();
 if(!row)throw Error('not found');
 if(target==='配達完了'){
 const expected=JSON.parse(row.destinations_json),handoff=JSON.parse(row.handoff_json),proofs=verifiedProofs?.destinations;
 if(!Array.isArray(expected)||expected.length<1||expected.length>8||!Array.isArray(proofs)||proofs.length!==expected.length||!['photo','sign','both'].includes(handoff?.method))throw Error('incomplete destination proof');
 const indexes=new Set();
 for(const p of proofs){if(!p||!Number.isInteger(p.destinationIndex)||p.destinationIndex<0||p.destinationIndex>=expected.length||indexes.has(p.destinationIndex)||p.method!==handoff.method)throw Error('destination proof mismatch');indexes.add(p.destinationIndex)}
 }
 const next=validateTransition(row.status,target,{...verifiedProofs,revision:row.revision,expectedRevision});
 // Insert event first, conditional on current revision; update only if that event exists.
 // Unique event ID and transactional batch prevent stale requests from writing history.
 const event=db.prepare('INSERT INTO booking_events(id,booking_id,status) SELECT ?,id,? FROM bookings WHERE id=? AND revision=? AND status=?').bind(eventId,target,bookingId,row.revision,row.status);
 const update=db.prepare("UPDATE bookings SET status=?,completed_at=CASE WHEN ?='配達完了' THEN CURRENT_TIMESTAMP ELSE completed_at END,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND status=? AND EXISTS (SELECT 1 FROM booking_events WHERE id=? AND booking_id=? AND status=?)").bind(target,target,bookingId,row.revision,row.status,eventId,bookingId,target);
 let result;try{result=await db.batch([event,update])}catch(error){const prior=await replay();if(prior)return prior;throw error}
 if(result[0].meta.changes!==1||result[1].meta.changes!==1){const prior=await replay();if(prior)return prior;throw Error('revision conflict')}
 return next;
}
// Proof records must be immutable or checked in the same transaction before production.
// Customer tracking endpoint must independently authenticate the tracking token.
// Outbox notifications not yet wired.
