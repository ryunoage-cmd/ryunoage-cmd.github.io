/* NOAGE P2 production candidate bridge. No secrets or customer data persisted. */
(function(root){
'use strict';
const BASE='https://api.noage-delivery.com';
const POLICY_VERSION='noage-policy-p49-draft24';
const ORIGINS=['https://noage-delivery.com'];
const paymentMap={'現金|集荷時':'cash_pickup','現金|お届け時':'cash_delivery','クレジットカード|集荷時決済':'card_pickup','クレジットカード|オンライン決済':'card_online','銀行振込|':'bank'};
const txt=(v,n)=>String(v??'').trim().slice(0,n);
function fare(meters,service="omakase"){if(!Number.isSafeInteger(meters)||meters<0)throw Error('距離が不正です');if(!["omakase","spot"].includes(service))throw Error("サービスが不正です");return (service==="spot"?1480:980)+Math.round(meters*120/1000);}
function spotTimes(p,d){return /^([01]\d|2[0-3]):[0-5]\d$/.test(p)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(d)&&p>="09:40"&&p<="16:00"&&d<="17:00"&&((+d.slice(0,2)*60 + +d.slice(3))-(+p.slice(0,2)*60 + +p.slice(3)))>=20;}
const phoneOK=v=>{
 if(typeof v!=='string')return false;
 const s=v.normalize('NFKC').trim();
 return /^\+?[0-9() -]{8,20}$/.test(s)&&/^\+?\d{8,15}$/.test(s.replace(/[() -]/g,''));
};
function destinations(d){return [txt(d.delivery,300),...(d.extraDestinations||[]).map(x=>txt(x.address,300))];}
function validateQuote(q,expectedLegs,service='omakase'){if(q?.manualReview===true)throw Error('自動計算できません。お電話でご相談ください。');if(!q||q.service!==service||!Array.isArray(q.meters)||q.meters.length<1||q.meters.length>8||(expectedLegs!==undefined&&q.meters.length!==expectedLegs)||q.meters.some(m=>!Number.isSafeInteger(m)||m<0)||q.km!==q.meters.reduce((a,b)=>a+b,0)/1000||q.price!==fare(q.meters.reduce((a,b)=>a+b,0),service)||q.manualReview!==false||!Number.isSafeInteger(q.expires)||q.expires<=Date.now()||q.expires>Date.now()+30*60*1000||typeof q.token!=='string'||! /^[0-9a-f]{64}$/.test(q.token))throw Error('サーバーの見積もりが最新料金と一致しません。');return q;}
function buildStops(d){const a=d.extraDestinations||[];if(!a.length)return null;if(a.length>7)throw Error('納品先は8か所までです。');
const extras=a.map(x=>({address:txt(x.address,300),building:txt(x.building,300),name:txt(x.name,150),phone:txt(x.phone,50),count:Number(x.count),deadline:x.deadline||d.deliveryEnd,handover:x.handover||d.handover,cargoNote:txt(x.cargoNote,300)}));
const stops=[{address:txt(d.delivery,300),building:txt(d.deliveryBuilding,300),name:txt(d.deliveryName,150),phone:txt(d.deliveryPhone,50),count:d.count-extras.reduce((sum,x)=>sum+x.count,0),deadline:d.deliveryEnd,handover:d.handover,cargoNote:''},...extras];
if(!Number.isSafeInteger(d.count)||stops.some(x=>x.address.length<3||!x.name||!phoneOK(x.phone)||!Number.isSafeInteger(x.count)||x.count<1||!(x.deadline==='終日可能'||/^([01]\d|2[0-3]):[0-5]\d$/.test(x.deadline))||!['手渡し','置き配'].includes(x.handover)))throw Error('納品先ごとの住所・連絡先・荷物個数・受取期限・受け渡し方法をご確認ください。');return stops;}
function payload(d,extra,q,key){const service=d.service==="spot"?"spot":"omakase";if(service==="spot"&&!spotTimes(d.pickupEnd,d.deliveryEnd))throw Error("優先配送（スポット）の集荷・お届け期限を確認してください。");if(service==="spot"&&d.extraDestinations?.length)throw Error("優先配送（スポット）の複数納品先は電話・LINEでご相談ください。");const deliveryStops=buildStops(d);validateQuote(q,destinations(d).length,service);if(d.payment==='クレジットカード'&&d.paymentWhen!=='オンライン決済')throw Error('クレジットカード決済は現在準備中です。現金または銀行振込をお選びください。');const method=paymentMap[d.payment+'|'+(d.paymentWhen||'')];const email=txt(extra.email,254);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('メールアドレスを入力してください。');if(method==='card_online'&&q.productionPaymentsEnabled!==true)throw Error('オンライン決済は準備中です。別のお支払い方法をご選択ください。');if(!method)throw Error('支払い方法をご確認ください。');if(extra.consent!==true)throw Error('配送依頼への同意が必要です。');const detail={pickupName:txt(d.pickupName,150),pickupPhone:txt(d.pickupPhone,50),pickupBuilding:txt(d.pickupBuilding,300),deliveryName:txt(d.deliveryName,150),deliveryPhone:txt(d.deliveryPhone,50),deliveryBuilding:txt(d.deliveryBuilding,300),handover:d.handover,parking:txt(d.parking,300),notes:txt(d.notes,300)};for(const k of ['pickupName','pickupPhone','deliveryName','deliveryPhone'])if(!detail[k]||(k.endsWith('Phone')&&!phoneOK(detail[k])))throw Error('連絡先をご確認ください。');if(!['手渡し','置き配'].includes(detail.handover))throw Error('受け渡し方法をご確認ください。');if(!/^[0-9a-f-]{36}$/i.test(key))throw Error('受付キーが不正です。');return {idempotencyKey:key,...(extra.dropPermissions?{dropPermissions:extra.dropPermissions}:{}),...(d.suggestedPickup?{suggestedPickup:d.suggestedPickup}:{}),service,date:d.date,slot:service,...(service==='spot'?{pickupTime:d.pickupEnd,deliveryTime:d.deliveryEnd}:{}),client:detail.pickupName,phone:txt(extra.shipperPhone??detail.pickupPhone,50),email,pickup:txt(d.pickup,300),destinations:destinations(d),...(deliveryStops?{deliveryStops}:{}),pickupWindow:d.pickupEnd,deliveryWindow:d.deliveryEnd,cargo:`${d.count}個／${d.types.join('・')} ${txt(d.other,300)}／${d.length}×${d.width}×${d.height}cm／${d.weight}kg／注意：${txt(d.care,300)}`,message:`集荷先建物：${detail.pickupBuilding}\nお届け先建物：${detail.deliveryBuilding}\n受取人：${detail.deliveryName}／${detail.deliveryPhone}\n受け渡し：${detail.handover}\n駐車：${detail.parking}\n備考：${detail.notes}`,cargoDetails:{count:d.count,...(d.count>1?{maxPerBox:true}:{}),types:d.types,length:Number(d.length),width:Number(d.width),height:Number(d.height),weight:Number(d.weight),care:txt(d.care,300)},deliveryDetail:{...detail,stairs:txt(d.stairs,300)},paymentMethod:method,consent:true,policyVersion:POLICY_VERSION,quote:Object.fromEntries(Object.entries(q).filter(([k])=>!['bookingTiming','availabilityState'].includes(k)))};}
function create({fetcher=fetch,origin=location.origin}={}){
 function assertOrigin(){if(!ORIGINS.includes(origin))throw Error('正式サイトでのみご依頼いただけます。');}
 async function api(path,body){assertOrigin();const response=await fetcher(BASE+path,{method:body===undefined?'GET':'POST',credentials:'omit',cache:'no-store',redirect:'error',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:AbortSignal.timeout(path==='/requests/receipt'?6500:25000)});let data;try{data=await response.json()}catch{throw Error('サーバーからの応答を確認できません。');}if(!response.ok){const e=Error('サーバー応答 HTTP '+response.status+'：'+(response.status===429?'アクセスが集中しています。時間をおいてご確認ください。':response.status>=500?'現在、受付状況を確認できません。':'入力内容と受付条件をご確認ください。'));e.status=response.status;if(['DEADLINE_PASSED','OPTION_CHANGED'].includes(data?.code))e.code=data.code;if(data?.code==='ROUTE_OPTION'&&data.option){e.code=data.code;e.option=data.option;}throw e;}return data;}
 async function health(){const h=await api('/health');
 if(h?.status==='production'&&/^P31-v(?:2[0-3]|29|3[0-9]|40|41|42|43|44|45|46|47|48|49|5[0-9]|6[0-9]|7[0-9]|8[0-9]|90|91|92|93|94|95|96|97|98|99|100|101|102|103|104|105)-closed$/.test(h.build)&&h.bookingEnabled===false)return {bookingEnabled:false,productionPaymentsEnabled:false};
 if(!h||h.status!=='production'||h.release!=='P31-production-candidate'||h.build!=='P31.0'||h.pickupProofEnabled!==true||h.notificationRevision!=='P31-v15'||h.billingRevision!=='P31-v16'||h.manualApproval!==true||h.configurationReady!==true||h.priceVersion!=='p29-980-1480-120-v6'||typeof h.bookingEnabled!=='boolean'||h.policyVersion!==POLICY_VERSION||typeof h.policyApproved!=='boolean'||(h.bookingEnabled&&!h.policyApproved)||typeof h.notificationsEnabled!=='boolean'||typeof h.productionPaymentsEnabled!=='boolean'||h.sandboxAutoPollEnabled!==false)throw Error('現在Web受付は確認できません。お電話でご相談ください。');return h;}
 async function ready(){const h=await health();if(!h.bookingEnabled)throw Error('現在Web受付は停止中です。お電話でご相談ください。');return h;}
 async function reception(date){const h=await health();if(!h.bookingEnabled)return {bookingEnabled:false};const a=await availability(date,'spot');return {bookingEnabled:a.bookingEnabled,state:a.closed?'×':a.serviceState};}
 // Only this form instance can reuse a signed quote. Explicit previews always refresh.
 let recent=null, sequence=0;
 function clearQuote(){recent=null;sequence++;}
 async function preview(d,service=d.service==='spot'?'spot':'omakase',reuse=false){
  const body={service,addresses:[txt(d.pickup,300),...destinations(d)]};
  const key=JSON.stringify(body),legs=body.addresses.length-1;
  if(reuse && recent?.key===key && recent.at<=Date.now() && recent.until>Date.now())
   return validateQuote(JSON.parse(recent.json),legs,service);
  clearQuote();
  const ticket=sequence;
  const q=validateQuote(await api('/quote',body),legs,service);
  if(ticket===sequence)recent={key,at:Date.now(),json:JSON.stringify(q),until:Math.min(Date.now()+300000,q.expires-60000)};
  return q;
 }
 async function availability(date,service='omakase'){const a=await api('/availability?date='+encodeURIComponent(date));if(typeof a.bookingEnabled!=='boolean'||typeof a.closed!=='boolean'||!['○','△','×'].includes(a.plans?.omakase?.state))throw Error('受付状況を取得できません。');if(service==='spot'&&a.plans.spot&&!['○','△','×'].includes(a.plans.spot.state))throw Error('受付状況を取得できません。');const state=service==='spot'?(a.plans.spot?.state??(a.plans.omakase.state==='×'?'×':'△')):a.plans.omakase.state;return {...a,serviceState:state,available:a.bookingEnabled===true&&a.closed===false&&['○','△'].includes(state)};}
 async function prepare(d,reuse=false){const h=await ready();const a=await availability(d.date,d.service);if(!a.available){const e=Error('この日は受付できません。別の日付を選択してください。');e.code='DATE_CLOSED';throw e;}const q=await preview(d,undefined,reuse);return {...q,bookingTiming:a.bookingTiming,availabilityState:a.serviceState,productionPaymentsEnabled:h.productionPaymentsEnabled};}
 async function send(p){try{if(p.paymentMethod==='card_pickup')throw Error('クレジットカード決済は現在準備中です。現金または銀行振込をお選びください。');const h=await ready();if(p.paymentMethod==='card_online'&&!h.productionPaymentsEnabled)throw Error('オンライン決済は準備中です。別のお支払い方法をご選択ください。');}catch(cause){throw Object.assign(new Error(cause.message),{beforeSubmit:true});}const r=await api('/requests',p);if(!['pending','approved','cancelled'].includes(r.status)||r.id!=='req-'+p.idempotencyKey.toLowerCase())throw Error('受付番号を確認できません。再送前に受付結果をご確認ください。');return r;}
 async function receipt(key){const r=await api('/requests/receipt',{idempotencyKey:key});if(['pending','approved','cancelled'].includes(r.status)&&r.id==='req-'+key.toLowerCase())return r;if(r.status==='unknown')return null;throw Error('受付状態を確認できません。');}
 async function suggestions(d,date,notBefore){
  const value=await api('/pickup-options',{date,service:d.service==='spot'?'spot':'omakase',notBefore,km:/手入力|個別見積/.test(d.kmSource||'')?null:(Number(d.km)||null),pickupEnd:d.pickupEnd,deliveryEnd:d.deliveryEnd,extra:(d.extraDestinations||[]).map(x=>x.deadline||d.deliveryEnd)});
  if(!Array.isArray(value.options)||value.options.some(x=>!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(x.date)||x.date<date||!/^(09:(30|45)|1[0-6]:(00|15|30|45))$/.test(x.time)||x.time>'16:00'))throw Error('候補を確認できません。');
  return value;
 }
 return {compare:p=>api("/compare",p),clearQuote,suggestions,availability,preview,prepare,send,receipt,reception,paymentAvailability:async()=>{const h=await health();return h.bookingEnabled===true&&h.productionPaymentsEnabled===true;}};
}
const bridge={create,validateQuote,fare,spotTimes,payload,destinations,BASE,ORIGINS};if(typeof module!=='undefined'&&module.exports)module.exports=bridge;else root.NOAGEBooking=bridge;
})(typeof globalThis!=='undefined'?globalThis:this);
