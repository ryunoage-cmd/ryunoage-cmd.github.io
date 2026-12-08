// Browser integration draft; real submissions intentionally disabled.
export function buildBookingPayload(input,key,consentVersion){
 if(!input||input.consent!==true||!consentVersion||!key)throw Error('missing consent or request key');
 return {idempotencyKey:key,consent:true,consentVersion,plan:input.plan,date:input.date,pickup:input.pickup,destinations:input.destinations,pickupWindow:input.pickupWindow,cargo:input.cargo,handoff:input.handoff,customer:input.customer};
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
