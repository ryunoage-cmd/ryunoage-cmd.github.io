// Browser integration draft; real submissions intentionally disabled.
export function buildBookingPayload(input,key,consentVersion){
 if(!input||input.consent!==true||!consentVersion||!key)throw Error('missing consent or request key');
 return {idempotencyKey:key,consent:true,consentVersion,plan:input.plan,date:input.date,pickup:input.pickup,destinations:input.destinations,pickupWindow:input.pickupWindow,cargo:input.cargo,handoff:input.handoff,customer:input.customer,paymentMethod:input.paymentMethod};
}
export async function checkStagingHealth(base,fetcher){
 if(typeof base!=='string'||!/^https:\/\/[a-z0-9.-]+(?::443)?$/i.test(base))throw Error('invalid API origin');
 const response=await fetcher(base+'/health',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('API unavailable');
 const result=await response.json();
 if(result.status!=='staging'||result.bookingEnabled!==false)throw Error('unexpected environment');
 return {connected:true,bookingEnabled:false};
}
export async function submitBooking(){throw Error('本番受付は停止中です。')}
// No browser payload is sent or persisted here. Integrate only after server-side validation,
// owner binding, approved consent, full cargo/payment fields and actual staging API tests.

// In-memory staging transport only. Never auto-resend or persist customer data.
export function createSubmissionGuard({send,makeKey=()=>crypto.randomUUID()}){
 let attempt=null,busy=false;
 return {
 get state(){return busy?'sending':attempt?.state||'idle'},
 async submit(input,consentVersion){
  if(busy)throw Error('送信処理中です。');
  const fingerprint=JSON.stringify(buildBookingPayload(input,'placeholder',consentVersion));
  if(attempt&&attempt.fingerprint!==fingerprint)throw Error('前回の受付結果を確認してください。');
  if(attempt?.state==='accepted')return attempt.result;
  if(!attempt)attempt={key:makeKey(),fingerprint,state:'unknown'};
  busy=true;
  try{
   const result=await send(buildBookingPayload(input,attempt.key,consentVersion));
   if(!result||result.accepted!==true||typeof result.bookingId!=='string'||!result.bookingId)throw Error('受付結果未確認');
   attempt.state='accepted';attempt.result=result;return result;
  }catch(error){attempt.state='unknown';throw error}
  finally{busy=false}
 },
 // Only a verified server-side reconciliation may release an unresolved key.
 resetAfterVerifiedResolution(resolution){
  if(busy||!attempt||resolution?.key!==attempt.key||resolution?.verified!==true||!['notAccepted','accepted'].includes(resolution.outcome))throw Error('受付結果の確認が必要です。');
  attempt=null;
 }
 };
}
