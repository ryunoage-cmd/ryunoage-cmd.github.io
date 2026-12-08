// Draft validation only; not a deployed endpoint.
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('invalid text');return v.trim()};
const time=v=>{if(typeof v!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('invalid time');return v};
const range=v=>{const start=time(v?.start),end=time(v?.end);if(start>=end)throw Error('invalid range');return {start,end}};
export function validateBooking(v,approvedConsentVersion,now=new Date()){
 if(!v||typeof v!=='object'||!approvedConsentVersion||v.consentVersion!==approvedConsentVersion||v.consent!==true)throw Error('consent required');
 if(!['omakase','charter'].includes(v.plan))throw Error('invalid plan');
 if(!Array.isArray(v.destinations)||v.destinations.length<1||v.destinations.length>8)throw Error('invalid destinations');
 if(typeof v.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.date))throw Error('invalid date');
 const date=new Date(v.date+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==v.date)throw Error('invalid date');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);if(v.date<today)throw Error('past pickup date');
 const pickup=str(v.pickup,300),pickupWindow=range(v.pickupWindow),destinations=v.destinations.map(d=>({address:str(d?.address,300),window:range(d?.window)}));
 if(destinations.some(d=>d.address===pickup||d.window.end<=pickupWindow.start))throw Error('invalid destination or delivery window');
 if(!Number.isSafeInteger(v.cargo?.count)||v.cargo.count<1||v.cargo.count>999)throw Error('invalid count');
 if(!['photo','sign','both'].includes(v.handoff?.method))throw Error('invalid handoff');
 const {weightKg,dimensionsCm,temperature}=v.cargo;
 if(!Number.isFinite(weightKg)||weightKg<=0||!Array.isArray(dimensionsCm)||dimensionsCm.length!==3||dimensionsCm.some(n=>!Number.isFinite(n)||n<=0)||temperature!=='常温')throw Error('invalid cargo details');
 if(typeof v.handoff.dropoffAllowed!=='boolean'||(v.handoff.dropoffAllowed&&v.handoff.method==='sign'))throw Error('invalid dropoff');
 const optional=(value,max)=>value===undefined||value===''?'':str(value,max);
 const handoff={method:v.handoff.method,dropoffAllowed:v.handoff.dropoffAllowed,notes:optional(v.handoff.notes,1000),pickupBuilding:optional(v.handoff.pickupBuilding,300)};
 for(let i=0;i<destinations.length;i++){destinations[i].building=optional(v.destinations[i].building,300);destinations[i].notes=optional(v.destinations[i].notes,1000)}
 if(typeof v.idempotencyKey!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v.idempotencyKey))throw Error('invalid key');
 if(!['現金','銀行振込','Square','請求書払い'].includes(v.paymentMethod))throw Error('invalid payment method');
 return {paymentMethod:v.paymentMethod,idempotencyKey:v.idempotencyKey.toLowerCase(),plan:v.plan,date:v.date,pickup,destinations,pickupWindow,cargo:{name:str(v.cargo.name,200),count:v.cargo.count,weightKg,dimensionsCm:[...dimensionsCm],temperature},handoff,customer:{name:str(v.customer?.name,100),phone:str(v.customer?.phone,40)},consentVersion:v.consentVersion};
}
export function classifyRetry(existing,requestHash,verifiedOwner){
 if(!existing)return 'new';
 if(verifiedOwner!==true||existing.request_hash!==requestHash)throw Error('conflict');
 return 'existing';
}
// Before persistence: verify service area, business hours, cargo size/weight, payment, date, owner and route distance.
// Use database UNIQUE constraint and atomic transaction; classifyRetry alone cannot prevent concurrent inserts.
