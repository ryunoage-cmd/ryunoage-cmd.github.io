// Staging-only policy helper. Trusted area resolution and operator cargo review required.
// Never trust client-supplied municipality or cargo approval.
const pickupCities=new Set(['草加市','越谷市','三郷市','八潮市','川口市']);
const wards=new Set('千代田区 中央区 港区 新宿区 文京区 台東区 墨田区 江東区 品川区 目黒区 大田区 世田谷区 渋谷区 中野区 杉並区 豊島区 北区 荒川区 板橋区 練馬区 足立区 葛飾区 江戸川区'.split(' '));
const kanto=new Set(['東京都','埼玉県','千葉県','神奈川県','茨城県','栃木県','群馬県']);
export function reviewService({pickup,destinations,cargo,operatorReview}={}){
 if(!pickup||!Array.isArray(destinations)||destinations.length<1||destinations.length>8||!cargo)return {state:'review',reason:'情報不足'};
 if(pickup.verified!==true||destinations.some(d=>d?.verified!==true))return {state:'review',reason:'住所の確認が必要'};
 if(!((pickup.prefecture==='東京都'&&wards.has(pickup.municipality))||(pickup.prefecture==='埼玉県'&&pickupCities.has(pickup.municipality))))return {state:'outside',reason:'集荷エリア外'};
 if(destinations.some(d=>!kanto.has(d.prefecture)))return {state:'outside',reason:'配達エリア外'};
 if(['冷蔵','冷凍','温度管理必須'].includes(cargo.temperature))return {state:'outside',reason:'常温配送のみ'};
 if(cargo.temperature!=='常温'||!Number.isSafeInteger(cargo.count)||cargo.count<1||!Number.isFinite(cargo.weightKg)||cargo.weightKg<=0||!Array.isArray(cargo.dimensionsCm)||cargo.dimensionsCm.length!==3||cargo.dimensionsCm.some(n=>!Number.isFinite(n)||n<=0))return {state:'review',reason:'荷物詳細の確認が必要'};
 if(operatorReview?.verified!==true||operatorReview?.fits!==true||operatorReview?.allowedCargo!==true)return {state:'review',reason:'積載・品目の管理者確認が必要'};
 return {state:'eligible',reason:'受付条件確認済み（予約確定ではない）'};
}
// Caller must bind operator review to the exact booking revision and authenticated identity.
// No vehicle limit assumed. Not wired to HTTP or booking persistence.
