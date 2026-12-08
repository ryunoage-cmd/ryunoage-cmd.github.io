// Staging retry policy; no network calls.
export function retryPlan({attempts,status,providerAccepted=false,dedupGuaranteed=false},now=Date.now()){
 if(!Number.isSafeInteger(attempts)||attempts<1||attempts>5||!Number.isFinite(now))throw Error('invalid attempt');
 if(providerAccepted||Number.isInteger(status)&&status>=200&&status<300)return {state:'sent'};
 const transient=status===0||status===408||status===429||Number.isInteger(status)&&status>=500&&status<=599;
 if(!transient||attempts>=5||!dedupGuaranteed)return {state:'failed',manualReview:true};
 return {state:'pending',nextAttemptAt:new Date(now+[60,300,900,3600][attempts-1]*1000).toISOString()};
}
// Reuse the same provider retry key for every attempt. Only verified provider acceptance counts.
// Atomic job claiming, lease expiry, retry-key validity and recipient consent are required before deployment.
