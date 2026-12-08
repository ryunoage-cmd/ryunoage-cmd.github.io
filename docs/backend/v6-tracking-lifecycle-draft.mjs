// Staging-only tracking lifecycle guard. No HTTP endpoint or live writes.
export function trackingAllowed(record,now=Date.now()){
 if(!record||record.tracking_revoked_at!==null||!Number.isFinite(now))return false;
 const raw=record.tracking_expires_at;
 if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw))return false;
 const expiry=Date.parse(raw);
 return Number.isFinite(expiry)&&new Date(expiry).toISOString()===raw&&expiry>now;
}
export function publicStatus(record,now=Date.now()){
 if(!trackingAllowed(record,now))return null;
 const allowed=['仮受付','予約確定','集荷へ移動中','集荷完了','配送中','配達完了','受付不可','キャンセル'];
 if(!allowed.includes(record.status)||!Number.isSafeInteger(record.revision)||record.revision<0)return null;
 return {status:record.status,revision:record.revision,updatedAt:record.updated_at??null};
}
// Apply guard in the same database read as token-hash lookup, before returning any data.
// Proof and report routes must use the same expiry/revocation policy.
// No automatic polling or public deployment until rate limits and token lifecycle are configured.
