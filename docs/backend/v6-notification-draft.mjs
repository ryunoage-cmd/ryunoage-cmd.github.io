// Notification draft: pure functions only; no real messages are sent.
const templates = {
 '仮受付':'配送のご依頼を受け付けました。現在、内容を確認しております。予約確定までお待ちください。',
 '予約確定':'配送のご予約が確定しました。',
 '集荷完了':'お荷物の集荷が完了しました。',
 '配達完了':'お荷物のお届けが完了しました。配送完了報告書は配送状況ページからご確認いただけます。',
 '受付不可':'ご希望の配送をお受けできませんでした。'
};
export function notificationFor(status, channel, eventId) {
 if(!Object.hasOwn(templates,status)||!['line','email'].includes(channel)||typeof eventId!=='string'||!eventId)throw Error('invalid notification');
 return {eventId,channel,subject:'NOAGE（ノアージュ）配送のお知らせ',text:templates[status],dedupeKey:eventId+':'+channel};
}
export function retryDecision(attempts,httpStatus,nowMs) {
 if(!Number.isSafeInteger(attempts)||attempts<1||!Number.isSafeInteger(nowMs)||nowMs<0)throw Error('invalid retry');
 if(httpStatus>=200&&httpStatus<300)return {state:'sent'};
 if(attempts>=5||!(httpStatus===0||httpStatus===408||httpStatus===429||httpStatus>=500&&httpStatus<=599))return {state:'failed'};
 return {state:'pending',nextAttemptAt:new Date(nowMs+Math.min(3600000,60000*2**(attempts-1))).toISOString()};
}
// Real worker must claim jobs atomically, verify recipient consent and identity,
// honor Retry-After, use provider idempotency and reconcile ambiguous timeouts.
// No automatic retries for ambiguous sends without provider deduplication.
