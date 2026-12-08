import {validateTransition} from './v6-workflow-draft.mjs';
import {quoteOmakase} from './v6-security-draft.mjs';
import {validateBooking,classifyRetry} from './v6-booking-validation-draft.mjs';
import {publicStatus} from './v6-tracking-lifecycle-draft.mjs';
export function runScenario(){
 let count=0;
 function check(v){if(!v)throw Error('scenario check '+count);count++}
 function reject(fn){let rejected=false;try{fn()}catch{rejected=true}check(rejected)}
 const window={start:'13:00',end:'15:00'};
 const input={consent:true,consentVersion:'demo',plan:'omakase',date:'2026-12-09',pickup:'架空集荷先',destinations:[{address:'架空納品先',window}],pickupWindow:window,cargo:{name:'テスト箱',count:2},handoff:{method:'both'},customer:{name:'テスト',phone:'000'},idempotencyKey:'00000000-0000-4000-8000-000000000001'};
 const booking=validateBooking(input,'demo');
 check(booking.cargo.count===2);
 reject(()=>validateBooking({...input,consent:false},'demo'));
 check(quoteOmakase(10000,booking.plan).yen===2280);
 check(quoteOmakase(35000,booking.plan).type==='manual');
 check(classifyRetry({request_hash:'demo'},'demo',true)==='existing');
 reject(()=>classifyRetry({request_hash:'demo'},'demo',false));
 let row={status:'仮受付',revision:0,tracking_revoked_at:null,tracking_expires_at:'2026-12-10T00:00:00.000Z'};
 const now=Date.parse('2026-12-09T00:00:00.000Z');
 function move(target,proof={}){row={...row,...validateTransition(row.status,target,{revision:row.revision,expectedRevision:row.revision,...proof})};check(publicStatus(row,now)?.status===target)}
 move('予約確定');move('集荷へ移動中');
 reject(()=>validateTransition(row.status,'集荷完了',{revision:row.revision,expectedRevision:row.revision}));
 move('集荷完了',{pickupVerified:true});move('配送中');
 reject(()=>validateTransition(row.status,'配達完了',{revision:row.revision,expectedRevision:row.revision,destinations:[{method:'both',photoVerified:true,receiverRecorded:true}]}));
 move('配達完了',{destinations:[{method:'both',photoVerified:true,signatureVerified:true,receiverRecorded:true}]});
 check(publicStatus({...row,tracking_revoked_at:'demo'},now)===null);
 check(publicStatus(row,Date.parse('2026-12-11T00:00:00.000Z'))===null);
 return count;
}
// Pure in-memory scenario; does not test HTTP, database, actual proof or notifications.
