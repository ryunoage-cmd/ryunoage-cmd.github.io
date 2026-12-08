// Staging-only helper. No automatic dispatch or booking confirmation.
export function reviewRun({stops,capacity,operatorApproved}={}){
 const review=reason=>({state:'review',reason});
 if(!Array.isArray(stops)||!stops.length||!capacity||!Number.isFinite(capacity.kg)||capacity.kg<=0||!Number.isSafeInteger(capacity.slots)||capacity.slots<=0)return review('車両の確認済み積載条件が必要');
 const onboard=new Map(),seen=new Set();let kg=0,slots=0,peakKg=0,peakSlots=0,lastEnd=0;
 for(const s of stops){
 if(!s||typeof s.id!=='string'||!s.id||!['pickup','delivery'].includes(s.kind)||!Number.isSafeInteger(s.start)||!Number.isSafeInteger(s.end)||s.start<0||s.end>1440||s.end<=s.start||!Number.isSafeInteger(s.travelMinutes)||s.travelMinutes<0||s.start<lastEnd+s.travelMinutes)return review('運行時間・移動時間の確認が必要');
 if(s.kind==='pickup'){
 if(seen.has(s.id)||!Number.isFinite(s.kg)||s.kg<=0||!Number.isSafeInteger(s.slots)||s.slots<=0||typeof s.exclusive!=='boolean')return review('荷物情報の確認が必要');
 if((s.exclusive&&onboard.size)||[...onboard.values()].some(x=>x.exclusive))return review('貸切便と混載便の重複');
 seen.add(s.id);onboard.set(s.id,s);kg+=s.kg;slots+=s.slots;
 if(kg>capacity.kg||slots>capacity.slots)return review('積載上限超過');
 peakKg=Math.max(peakKg,kg);peakSlots=Math.max(peakSlots,slots);
 }else{
 const p=onboard.get(s.id);if(!p)return review('集荷前の配達または重複配達');
 kg-=p.kg;slots-=p.slots;onboard.delete(s.id);
 }
 lastEnd=s.end;
 }
 if(onboard.size)return review('当日未配達の荷物あり');
 if(operatorApproved!==true)return review('実際の荷姿・固定・時間指定の管理者確認が必要');
 return {state:'reviewed',peakKg,peakSlots,reason:'運行案確認済み・予約確定ではない'};
}
// Minutes are Japan local minutes within one service day. One pickup/delivery pair per ID.
// Multiple destinations require separately allocated cargo IDs. Capacity slots are operator-defined,
// not inferred from box volume. Travel times and capacity must be trusted server/operator values.
// Bind review to exact schedule revision; actual route and physical loading tests still required.
