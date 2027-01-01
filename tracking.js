/* V13: dedicated tracking link; no token in query, no persistence. */
(function(root){'use strict';
const BASE='https://api.noage-delivery.com';
const steps=['ご依頼受付','配送確定','集荷に向かっています','集荷完了','配送中','お届け完了'];
function tokenFromHash(hash){const s=String(hash||'').replace(/^#/,'');return /^(?:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}){2}$/i.test(s)?s:null;}
function safePaymentLink(v){try{const u=new URL(v);return u.protocol==='https:'&&['square.link','checkout.square.site'].includes(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}}
function normalize(r){if(!r||typeof r.id!=='string'||!Number.isInteger(r.step)||r.step<1||r.step>5)throw Error('配送状況の応答が不正です。');
 const stops=r.stops===undefined?null:r.stops;
 if(stops!==null&&(!Array.isArray(stops)||stops.length<2||stops.length>8||stops.some((s,i)=>s?.index!==i||typeof s.completed!=='boolean'||s.completed&&(!s.recipient||!s.deliveredAt))||(r.step===5)!==stops.every(s=>s.completed||['waiting','returned'].includes(s.returnState))))throw Error('納品先の配送状況が不正です。');
 const b=r.bill,bill=b&&[b.fare,b.waitFee,b.toll,b.total,b.prepaid,b.balance].every(n=>Number.isSafeInteger(n)&&n>=0)&&b.total===b.fare+b.waitFee+b.toll&&b.prepaid<=b.total&&b.balance<=b.total?b:null;
 const billingIssue=b!=null&&(!bill||bill.total!==r.payment_amount||
  (r.payment_state==='paid'?bill.balance!==0:
   r.payment_state!=='unpaid'||bill.balance!==bill.total-bill.prepaid||bill.balance===0));
 const payable=!billingIssue&&r.step===5&&!r.cancelled&&r.payment_state==='unpaid'&&Number.isSafeInteger(r.payment_amount)&&r.payment_amount>0&&r.payment_amount<=1e7&&
  (b==null||(bill&&bill.total===r.payment_amount&&bill.balance===bill.total&&bill.prepaid===0));
 return {imagesExpired:r.imagesExpired===true,stops,returnState:r.returnState,...(r.cancelled===true?{cancelled:true}:{}),...(billingIssue?{billingIssue:true}:bill?{bill}:{}),...(payable&&safePaymentLink(r.payment_link)?{paymentLink:safePaymentLink(r.payment_link)}:{}),id:r.id,step:r.step,requestedAt:r.requested_at||null,deliveryDate:r.delivery_date||null,recipient:r.step===5?r.recipient:null,deliveredAt:r.step===5?r.delivered_at:null,photo:r.step===5&&validImage(r.photo,'jpeg')?r.photo:null,signature:r.step===5&&validImage(r.signature,'png')?r.signature:null,bankDue:/^\d{4}-\d{2}-\d{2}$/.test(r.bankDue||'')?r.bankDue:null,payment:['paid','unpaid'].includes(r.payment_state)?r.payment_state:'unrecorded',amount:Number.isSafeInteger(r.payment_amount)&&r.payment_amount>=0?r.payment_amount:null};}
function validImage(v,t){return typeof v==='string'&&v.length<=1e6&&new RegExp('^data:image/'+t+';base64,[A-Za-z0-9+/]+={0,2}$').test(v);}
async function load(token,fetcher=fetch){if(typeof location!=='undefined'&&location.origin!=='https://noage-delivery.com')throw Error('正式サイトの専用URLをご利用ください。');if(!tokenFromHash(token))throw Error('有効な専用URLを開いてください。');const r=await fetcher(BASE+'/tracking',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(r.status===404?'配送状況が見つかりません。専用URLをご確認ください。':'配送状況を取得できませんでした。');return normalize((await r.json()).tracking);}
async function loadStopProof(token,index,fetcher=fetch){if(typeof location!=='undefined'&&location.origin!=='https://noage-delivery.com')throw Error('正式サイトの専用URLをご利用ください。');if(!tokenFromHash(token)||!Number.isInteger(index)||index<0||index>7)throw Error('納品先が不正です。');const r=await fetcher(BASE+'/tracking-stop',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,index}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('納品先の受領記録を取得できませんでした。');const p=(await r.json()).proof;if(p?.index!==index||!p.recipient||!p.delivered_at||!validImage(p.photo,'jpeg'))throw Error('受領記録が不正です。');return {index,recipient:p.recipient,deliveredAt:p.delivered_at,photo:p.photo,signature:validImage(p.signature,'png')?p.signature:null};}
const api={steps,tokenFromHash,normalize,load,loadStopProof};if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}root.NOAGETracking=api;
const $=id=>document.getElementById(id);let busy=false,reportBusy=false,stopCards=[];const token=tokenFromHash(location.hash);
function setText(id,value){$(id).textContent=value??'—';}function jst(v){const d=new Date(v);return v&&!Number.isNaN(+d)?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'short'}).format(d):'—';}
function stopEl(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
async function revealStop(card){if(card.loaded)return;if(card.loading)return card.loading;card.button.disabled=true;card.message.textContent='取得中…';card.loading=(async()=>{try{const p=await loadStopProof(token,card.index);if(!currentLink())return;for(const [kind,label] of [['photo','お届け時の荷姿写真'],['signature','受取サイン']])if(p[kind]){const img=stopEl('img');img.alt=label;img.src=p[kind];card.body.append(img);}card.loaded=true;card.button.hidden=true;card.message.textContent='';}catch(e){card.message.textContent=e.message;throw e;}finally{card.button.disabled=false;card.loading=null;}})();return card.loading;}
function drawStops(stops,expired){stopCards=[];$('stopList').replaceChildren();$('multiProof').hidden=!stops;if(!stops)return;for(const s of stops){const article=stopEl('article');article.className='stopProof';article.setAttribute('data-receipt',$('id').textContent);article.append(stopEl('strong','納品先 '+(s.index+1)+' ／ '+(s.returnState==='waiting'?'返送待ち':s.returnState==='returned'?'返送完了':s.completed?'お届け完了':'未完了')));if(s.completed){article.append(stopEl('p',s.recipient+' ／ '+jst(s.deliveredAt)));if(expired){article.append(stopEl('p','保存期間が終了したため写真・サインは削除済みです。'));$('stopList').append(article);continue}const button=stopEl('button','写真・サインを表示'),message=stopEl('p',''),body=stopEl('div');message.setAttribute('role','status');const card={index:s.index,button,message,body,loaded:false,loading:null};stopCards.push(card);button.onclick=()=>revealStop(card).catch(()=>{});article.append(button,message,body);}$('stopList').append(article);}}
function draw(r){if(r.cancelled)r={...r,stops:null,recipient:null,deliveredAt:null,photo:null,signature:null,paymentLink:null};$('result').hidden=false;$('cancelledNotice').hidden=!r.cancelled;$('steps').hidden=!!r.cancelled;$('steps').replaceChildren(...steps.map((s,i)=>{const li=document.createElement('li');li.textContent=i===5&&r.returnState?(r.returnState==='waiting'?'返送待ち':'返送完了'):s;if(i<=r.step)li.className=i===r.step?'current':'done';if(i===r.step)li.setAttribute('aria-current','step');return li;}));setText('id',r.id);setText('requested',jst(r.requestedAt));setText('date',r.deliveryDate);setText('recipient',r.recipient);setText('delivered',jst(r.deliveredAt));const bill=r.bill,paid=r.payment==='paid';
 const partial=bill&&!paid&&bill.prepaid>0&&bill.balance>0;
 const state=partial?'一部お支払い済み':({paid:'入金確認済み',unpaid:'未入金',unrecorded:'未確認'})[r.payment];
 setText('payment',r.billingIssue?'金額を確認中':state+(r.bankDue&&!paid?' ／ 入金期限 '+r.bankDue:''));
 setText('amountLabel',bill?'お支払い残額':paid?'受領額':'金額');
 const amount=bill?bill.balance:r.amount;
 setText('amount',r.billingIssue?'要確認':amount===null?'未確定':amount.toLocaleString('ja-JP')+'円');
 $('billDetails').hidden=!bill;const yen=n=>n.toLocaleString('ja-JP')+'円';if(bill){for(const [id,value] of Object.entries({billFare:bill.fare,billWait:bill.waitFee,billToll:bill.toll,billTotal:bill.total,billPrepaid:paid?bill.total:bill.prepaid,billBalance:bill.balance}))setText(id,yen(value));if(Number.isSafeInteger(bill.roadToll)&&bill.roadToll>=0&&Number.isSafeInteger(bill.parking)&&bill.parking>=0&&bill.roadToll+bill.parking===bill.toll)setText('billToll',yen(bill.toll)+'（高速 '+yen(bill.roadToll)+'・駐車場 '+yen(bill.parking)+'）');$('billPaidNote').hidden=r.payment!=='paid';}const pay=$('payLink');pay.hidden=!r.paymentLink;if(r.paymentLink)pay.href=r.paymentLink;else pay.removeAttribute('href');$('proof').hidden=!!r.returnState||!!r.cancelled||r.step!==5||!!r.stops;if($('proofExpired'))$('proofExpired').hidden=!r.imagesExpired;drawStops(r.stops,r.imagesExpired);for(const k of ['photo','signature']){const img=$(k);img.hidden=!r[k];if(r[k])img.src=r[k];else img.removeAttribute('src');}$('report').hidden=!!r.returnState||!!r.cancelled||r.step!==5;}
let refreshPending=false, openedCheckout=false, switching=false;
function currentLink(){
 if(switching)return false;
 if(token===tokenFromHash(location.hash))return true;
 switching=true;
 hideCheckout();
 $('result').hidden=true;
 $('refresh').disabled=$('report').disabled=true;
 $('stopList').replaceChildren();
 for(const id of ['photo','signature'])$(id).removeAttribute('src');
 setText('message','配送状況を切り替えています…');
 location.reload();
 return false;
}
window.addEventListener('hashchange',currentLink);
window.addEventListener('popstate',currentLink);
function hideCheckout(){
 const a=$('payLink');a.hidden=true;a.removeAttribute('href');
}
function recheck(){
 if(document.hidden)return;
 if(busy||reportBusy){refreshPending=true;return}
 return refresh();
}
async function refresh(){
 if(!currentLink()||busy||reportBusy)return;
 busy=true;refreshPending=false;hideCheckout();$('refresh').disabled=true;setText('message','確認中…');
 try{
  const r=await load(token);
  if(!currentLink())return;
  if(document.hidden||refreshPending){refreshPending=true;return}
  draw(r);
  if(r.payment==='paid')openedCheckout=false;
  if(r.billingIssue)setText('message','請求額と入金記録を照合できません。お支払いはせず、受付番号を添えてお問い合わせください。');
  else if(r.returnState)setText('message',r.returnState==='waiting'?'返送待ちの荷物があります。返送日時・料金は荷主様とご相談します。':'荷主様への返送を記録しました。');
  else if(!r.cancelled&&r.payment==='unpaid'&&r.step===5&&!r.paymentLink&&r.amount===null) setText('message','お支払い金額を確認できません。お支払い前にお問い合わせください。');
  else if(openedCheckout&&r.payment!=='paid')setText('message','入金の反映を確認できていません。決済済みの場合は再度支払わず、時間をおいて最新の状況をご確認ください。');
  else setText('message','最新の配送状況を取得しました。');
 }catch(e){hideCheckout();$('result').hidden=true;setText('message',e.message||'通信に失敗しました。');}
 finally{busy=false;$('refresh').disabled=!token;if(refreshPending&&!document.hidden)recheck();}
}
if(token){
 $('payLink').addEventListener('click',e=>{
  if(!currentLink()||busy||reportBusy||$('payLink').hidden){e.preventDefault();return}
  if(openedCheckout&&!window.confirm('すでにお支払いの場合は再度決済しないでください。前回の決済を完了していない場合のみ、支払い画面を開きますか？')){e.preventDefault();return}
  openedCheckout=true;
  setText('message','決済後は入金反映まで少し時間がかかります。再度のお支払いはお控えください。');
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hideCheckout();refreshPending=true}
  else if(refreshPending)recheck();
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)recheck()});
 window.addEventListener('focus',()=>{if(openedCheckout&&!busy&&!reportBusy&&!document.hidden)recheck()});
}
$('refresh').addEventListener('click',refresh);
$('report').addEventListener('click',async()=>{
 if(!currentLink()||reportBusy||busy||$('result').hidden||$('report').hidden)return;
 reportBusy=true;
 $('report').disabled=$('refresh').disabled=true;
 const previous=$('message').textContent;
 setText('message','受領記録を確認しています…');
 try{
  for(const card of stopCards){
   if(!currentLink()||refreshPending||document.hidden)return;
   await revealStop(card);
  }
  const images=$('result').querySelectorAll('#proof:not([hidden]) img:not([hidden]), #stopList img');
  await Promise.all(Array.from(images,img=>img.decode()));
  if(!currentLink()||refreshPending||document.hidden)return;
  setText('message',previous);
  window.print();
 }catch{
  setText('message','受領記録を取得できませんでした。最新の状況を確認してからもう一度お試しください。');
 }finally{
  reportBusy=false;
  $('report').disabled=$('refresh').disabled=switching;
  if(refreshPending&&!switching)recheck();
 }
});
if(token)refresh();else{setText('message','NOAGEから届いた配送状況確認用の専用URLを開いてください。');$('refresh').disabled=true;}
})(typeof globalThis!=='undefined'?globalThis:this);
