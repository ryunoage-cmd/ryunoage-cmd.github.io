// Draft state machine; not deployed. Authorization and atomic persistence required by caller.
const next = new Map([
 ['仮受付',['予約確定','受付不可','キャンセル']],
 ['予約確定',['集荷へ移動中','キャンセル']],
 ['集荷へ移動中',['集荷完了','キャンセル']],
 ['集荷完了',['配送中']],
 ['配送中',['配達完了']]
]);
export function validateTransition(current,target,{pickupVerified=false,destinations=[],revision,expectedRevision}={}) {
 if(!Number.isSafeInteger(revision)||revision<0||revision!==expectedRevision) throw Error('revision conflict');
 if(!next.get(current)?.includes(target)) throw Error('invalid transition');
 if(target==='集荷完了'&&pickupVerified!==true) throw Error('pickup proof required');
 if(target==='配達完了'&&(!Array.isArray(destinations)||destinations.length===0||!destinations.every(d=>d&&d.receiverRecorded===true&&((d.method==='photo'&&d.photoVerified===true)||(d.method==='sign'&&d.signatureVerified===true)||(d.method==='both'&&d.photoVerified===true&&d.signatureVerified===true))))) throw Error('delivery proof required');
 return {status:target,revision:revision+1};
}
// Proof flags must originate from authorized, verified private object records, never request body.
