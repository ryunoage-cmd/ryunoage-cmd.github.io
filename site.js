'use strict';
(()=>{
const MAP_BASE='https://noage-maps.ryunoage.workers.dev';
const MAP_PLACES=MAP_BASE+'/places';
const $=id=>document.getElementById(id), layer=$('layer'), modal=$('modal'), fields=$('fields'), editor=$('editor');
const titles=['トップ','安さの理由と安心へのこだわり','配送へのこだわり','ご依頼前の注意事項','集荷先・お届け先','配送料金のご案内','ご希望の日時','お荷物について','お受け渡しのご希望','お支払い方法','ご依頼内容の確認','ご依頼受付完了','配送状況の確認','料金シミュレーション','よくあるご質問','お問い合わせ','事業案内・名称の由来','オープニング・ご利用の流れ'];
const d={service:'omakase',pickup:'',pickupPlace:'',pickupBuilding:'',pickupName:'',pickupPhone:'',delivery:'',deliveryPlace:'',deliveryBuilding:'',deliveryName:'',deliveryPhone:'',km:'',kmSource:'',date:'',pickupEnd:'終日可能',deliveryEnd:'終日可能',count:1,types:[],other:'',length:'',width:'',height:'',weight:'',care:'',handover:'',stairs:'',parking:'',notes:'',payment:'',paymentWhen:'',sim:''};
d.extraDestinations=[];d.email='';
const emailOK=v=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)&&v.length<=254;
const dateState=new Map();
const addressOrigin={pickup:'',delivery:''};
let routeSeq=0, routeBusy=false, routeError='', current=1, history=[], modalSave=null, lastFocus=null, lastMove=0, down=null, wheelSum=0, imageMap=window.NOAGE_IMAGES||null;
const source=n=>imageMap?.[n-1]||`assets/NOAGE_${String(n).padStart(2,'0')}.webp`;
const money=n=>n.toLocaleString('ja-JP')+'円';
function quote(v,service=d.service){if(v===''||v===null||!Number.isFinite(Number(v))||Number(v)<0)return '未計算・要確認';const k=Number(v);return money((service==='spot'?1480:980)+Math.round(k*120))+'（税込）'}
const dateJP=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const phoneOK=v=>{
 if(typeof v!=='string')return false;
 const s=v.normalize('NFKC').trim();
 return /^\+?[0-9() -]{8,20}$/.test(s)&&/^\+?\d{8,15}$/.test(s.replace(/[() -]/g,''));
};
const extraCount=()=>d.extraDestinations.reduce((n,x)=>n+Number(x.count||0),0);
const extraIssues=()=>d.extraDestinations.some(x=>String(x.address||'').trim().length<3||!String(x.name||'').trim()||!phoneOK(x.phone)||!Number.isSafeInteger(Number(x.count))||Number(x.count)<1);
// Compare the selected Japanese calendar day and explicit deadlines in JST.
function deadlineOptions(key){
 return Array.from({length:key==='pickupEnd'?13:15},(_,i)=>(10+Math.floor(i/2))+':'+(i%2?'30':'00'));
}
function invalidHours(value,key){
 return value&&value!=='終日可能'&&(value<(key==='pickupEnd'?'09:40':'10:00')||value>(key==='pickupEnd'?'16:00':'17:00'));
}
function omakaseExpired(now=Date.now()){
 if(!d.date)return [];
 const stamp=new Date(now+32400000).toISOString();
 const sameDay=d.date===stamp.slice(0,10),time=stamp.slice(11,16);
 if(sameDay&&time>='15:50')return ['date'];
 const invalid=(v,k)=>invalidHours(v,k)||(sameDay&&k==='pickupEnd'&&v&&v!=='終日可能'&&now+600000>=Date.parse(d.date+'T'+v+':00+09:00'))||(sameDay&&!!v&&v!=='終日可能'&&v<=time);
 return ['pickupEnd','deliveryEnd'].filter(k=>invalid(d[k],k)).concat(
  d.extraDestinations.some(x=>invalid(x.deadline,'deliveryEnd'))?['extraDestinations']:[]);
}
function editLateStops(){
 const controls=[];
 modalOpen('追加納品先の受取期限',root=>{
  d.extraDestinations.forEach((x,i)=>{
   const label=document.createElement('label');label.textContent='納品先'+(i+2)+'　'+x.address;
   const select=document.createElement('select');
   for(const value of ['','終日可能',...deadlineOptions('deliveryEnd')]){
    const o=document.createElement('option');o.value=value;o.textContent=value||'共通の受取期限と同じ';select.append(o);
   }
   select.value=x.deadline||'';controls.push(select);label.append(select);root.append(label);
  });
 },()=>controls.forEach((el,i)=>d.extraDestinations[i].deadline=el.value));
}
const pageIssues={5:()=>['pickup','pickupName','pickupPhone','delivery','deliveryName','deliveryPhone'].filter(k=>!String(d[k]).trim()||(['pickup','delivery'].includes(k)&&d[k].trim().length<3)||((k.endsWith('Phone'))&&!phoneOK(d[k]))).concat(emailOK(d.email)?[]:['email']).concat((extraIssues()||d.service==='spot'&&d.extraDestinations.length)?['extraDestinations']:[]),7:()=>Array.from(new Set([...(!d.date||d.date<dateJP()||regularClosed(d.date)||dateState.get(d.date)?.available===false?['date']:[]),...omakaseExpired(),...(d.service==='spot'&&!spotTimesOK()?['pickupEnd','deliveryEnd']:[])])),8:()=>[...(!Number.isSafeInteger(d.count)||d.count<1+extraCount()?['count']:[]),...(!d.types.length?['types']:[]),...(d.types.includes('その他')&&!d.other.trim()?['other']:[]),...(['length','width','height','weight'].filter(k=>d[k]===''||!Number.isFinite(Number(d[k]))||Number(d[k])<=0))],6:()=>d.km===''?['km']:[],9:()=>!d.handover?['handover']:[],10:()=>[...(!['現金','銀行振込',...(onlineAvailable?['クレジットカード']:[])].includes(d.payment)?['payment']:[]),...(['現金','クレジットカード'].includes(d.payment)&&(!d.paymentWhen||d.paymentWhen==='オンライン決済'&&!onlineAvailable)?['paymentWhen']:[])]};
const spotTimesOK=()=>{const p=d.pickupEnd,t=d.deliveryEnd;return /^([01]\d|2[0-3]):[0-5]\d$/.test(p)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)&&p>='09:40'&&p<='16:00'&&t<='17:00'&&(+t.slice(0,2)*60 + +t.slice(3))-(+p.slice(0,2)*60 + +p.slice(3))>=20&&(d.date!==dateJP()||p>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()));};
const attempted=new Set();
const labels={email:'荷主様のメールアドレス（置き配写真の送付先）',pickup:'集荷先 住所・施設名',pickupBuilding:'集荷先 建物名・部屋番号',pickupName:'集荷先 ご担当者名',pickupPhone:'集荷先 電話番号',delivery:'お届け先 住所・施設名',deliveryBuilding:'お届け先 建物名・部屋番号',deliveryName:'お受け取りされる方のお名前',deliveryPhone:'お届け先 電話番号',km:'集荷先からお届け先までの走行距離（km）',date:'集荷希望日',pickupEnd:'何時までに集荷可能ですか？',deliveryEnd:'何時までに受け取り可能ですか？',count:'お荷物の個数',types:'お荷物の種類',other:'その他のお荷物の内容',length:'最大の縦（cm）',width:'最大の横（cm）',height:'最大の高さ（cm）',weight:'重量合計（kg）',care:'取り扱いの注意事項',handover:'受け渡し方法',stairs:'階段・エレベーター',parking:'搬入口・駐車場所',notes:'配送時の注意事項（任意）',payment:'お支払い方法',paymentWhen:'お支払い時期',sim:'走行距離（km）'};
function position(el,x,y,w,h){Object.assign(el.style,{left:x/704*100+'%',top:y/528*100+'%',width:w/704*100+'%',height:h/528*100+'%'});layer.append(el);return el}
function button(label,x,y,w,h,fn,{visible=false,selected=false,price=false,muted=false,key=null}={}){const b=document.createElement('button');b.type='button';b.className=visible?`field${selected?' choice on':''}${price?' price':''}${muted?' muted':''}`:'hot';b.textContent=label;b.setAttribute('aria-label',key?labels[key]+': '+label:label);if(key)b.dataset.field=key;b.onclick=fn;return position(b,x,y,w,h)}
function hot(label,x,y,w,h,fn){return button(label,x,y,w,h,fn)}
function field(k,x,y,w,h,placeholder='入力する'){return button(d[k]!==''?String(d[k]):placeholder,x,y,w,h,()=>edit(k),{visible:true,muted:d[k]==='',key:k})}
function choice(k,v,x,y,w,h){const b=button((d[k]===v?'✓ ':'□ ')+v,x,y,w,h,()=>{if(k==='pickupEnd'||k==='deliveryEnd')delete d.suggestedPickup;if(k==='payment'&&d[k]!==v)d.paymentWhen='';d[k]=v;render();},{visible:true,selected:d[k]===v,key:k});b.classList.add('choice');b.setAttribute('aria-pressed',String(d[k]===v));return b}
function feeNote(t,x,y,w,h){const el=document.createElement('div');el.className='feeNote';el.textContent=t;return position(el,x,y,w,h);}
function tag(text){const b=document.createElement('span');b.className='badge';b.textContent=text;layer.append(b)}
function say(text){if(text&&/エラー|入力してください|できません|選択してください/.test(text))$('foot').classList.add('expanded');$('hint').classList.remove('validationHint');$('hint').textContent=text}
function fit(){if(phone?.matches)return;const v=$('viewport'),stage=$('stage');const w=Math.max(1,Math.min(v.clientWidth,v.clientHeight*4/3));stage.style.width=w+'px';stage.style.height=Math.max(1,w*3/4)+'px';stage.style.transform='none';
document.body.style.setProperty('--artWidth',w+'px');
document.body.classList.toggle('wide',v.clientWidth-w>=332);}
let reviewEdit=0;
function editFromReview(page,section){
 if(bookingAttempt||bookingBusy||current!==11)return;
 reviewEdit=page;
 jump(page,false);
 if(page===5&&section==='お届け先')layer.querySelector?.('[data-field="delivery"]')?.scrollIntoView({block:'center'});
}
function advancePage(){
 if(reviewEdit!==current){jump(current+1);return}
 // Address edits can invalidate the distance. Show the new quote before returning.
 if(current===5&&pageIssues[6]().length){reviewEdit=6;jump(6,false);return}
 jump(11,false);
}
const estimateOnly=false;
let navigationVersion=0;
function showBookingHelp(error,n,remember){
 modalOpen(error?'Web受付の状況を確認できません':'電話・公式LINEで配送を依頼する',root=>{
  addP(root,'電話受付 7:00〜21:00 ／ 公式LINEは24時間送信できます。');
  contactLinks(root);
  addP(root,'希望日、集荷先とお届け先の市区町村、荷物の種類・大きさ・個数をお知らせください。');
  addP(root,'空き状況と料金をご案内し、双方の合意で予約が確定します。LINEの送信だけでは確定しません。');
  if(error)bookBtn(root,'もう一度確認する',()=>{modal.close();receptionCache=null;jump(n,remember)},'searchAction');
  bookBtn(root,'料金を確認する',()=>{modal.close();jump(14)},'searchAction');

 });
}
function jump(n,remember=true){
 const ticket=++navigationVersion;
 if(n>=4&&n<=11&&(estimateOnly||current<4||current>11)&&!(n===11&&bookingAttempt&&!bookingAttempt.result)&&!bookingBusy){
  if(estimateOnly)return showBookingHelp(false,n,remember);
  const age=receptionCache?.day===dateJP()?Date.now()-receptionCache.at:Infinity;
  if(age<0||age>=30000||!receptionCache){
   say('受付状況を確認しています…');
   return refreshReception(true).then(()=>{
    if(ticket!==navigationVersion||modal.open||bookingBusy)return;
    if(receptionCache?.value?.bookingEnabled===true)jump(n,remember);
    else showBookingHelp(receptionCache?.value?.error,n,remember);
   });
  }
  if(receptionCache.value.bookingEnabled!==true)return showBookingHelp(receptionCache.value.error,n,remember);
 }
if(n<1||n>18||bookingBusy)return;
if(n>=4&&n<=11&&bookingAttempt?.result){alert('受付済みです。新しいご依頼はトップから開始してください。');return}
if(bookingAttempt&&!bookingAttempt.result&&n!==11){say('受付結果を確認中です。送信画面で確認してください。');return;}if(n===12&&!d.receiptId){say('受付完了画面はご依頼の送信後に表示されます。');return;}if(current===12&&n!==12)saveReceiptView(null);if(n===12&&current!==12&&d.receiptId)saveReceiptView(d.receiptId);if(n!==reviewEdit)reviewEdit=0;if(remember&&n!==current)history.push(current);current=n;render();if([6,14].includes(n)&&!routeBusy&&d.km===''&&!routeError)autoDistance();}
function back(){if(reviewEdit){jump(11,false);return}if(history.length)jump(history.pop(),false);else jump(current>1?current-1:1,false)}
function issueMessage(k){
 if(current===7&&omakaseExpired().includes(k)){
   if(k==='date')return '本日分の受付は15時50分で終了しました。別の日付を選んでください。';
   if(k==='extraDestinations'&&d.extraDestinations.some(x=>invalidHours(x.deadline,'deliveryEnd')))return '追加納品先の受取期限は10:00〜17:00で選んでください。';
   if(k==='pickupEnd'&&d[k]>new Date(Date.now()+32400000).toISOString().slice(11,16)&&!invalidHours(d[k],k))return '集荷作業に10分必要です。後の時刻か別の日付を選んでください。';
   if(k!=='extraDestinations'&&invalidHours(d[k],k))return k==='pickupEnd'?'集荷期限は10:00〜16:00で選んでください。':'受取期限は10:00〜17:00で選んでください。';
 }
 if(current===7&&omakaseExpired().includes(k))return ({pickupEnd:'集荷期限',deliveryEnd:'受取期限',extraDestinations:'追加納品先の受取期限'})[k]+'が過ぎています。現在時刻より後の時刻か別の日付を選んでください。';
 if(k==='extraDestinations')return '追加納品先のお名前・電話番号・荷物個数をご確認ください。';if(['pickupEnd','deliveryEnd'].includes(k)&&d.service==='spot')return '優先配送（スポット）の時刻を確認してください（集荷09:40〜16:00、お届け完了17:00まで、集荷から20分以上）。';if(k==='count'&&d.extraDestinations.length)return '全納品先の合計個数は'+(1+extraCount())+'個以上必要です。';if(k==='km'&&routeError)return routeError;if(k==='km')return routeBusy?'走行距離の取得完了をお待ちください。':'概算料金を計算してください。';if(k==='email')return '荷主様のメールアドレス（置き配写真の送付先）を確認してください。';if(k==='date'&&dateState.get(d.date)?.available===false)return 'この日は受付できません。別の日付を選択してください。';if(k==='date')return d.date?'本日以降の営業日を選択してください。':'集荷希望日を選択してください。';if(k.endsWith('Phone')&&String(d[k]).trim())return labels[k]+'を確認してください。';return labels[k]+(['types','handover','payment','paymentWhen'].includes(k)?'を選択してください。':'を入力してください。');}
function showValidation(n,focus=false){
 const issues=attempted.has(n)?(pageIssues[n]?.()||[]):[];
 if(!issues.length){attempted.delete(n);return true;}
 const invalid=new Set(issues);let first=null;
 for(const el of document.querySelectorAll('#layer [data-field],#quickInputs [data-field]')){const k=el.dataset.field;if(!invalid.has(k))continue;
  if(k==='paymentWhen'&&d.payment&&el.dataset.paymentFor!==d.payment)continue;
  el.classList.add('invalidField');el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','hint');el.title=issueMessage(k);if(!first)first=el;
  if(el.tagName==='BUTTON'&&!el.classList.contains('choice')&&String(d[k]??'').trim()===''&&k!=='km')el.textContent=k==='date'?'必須：日付を選択':'必須：入力してください';
 }
 // Validation belongs to the rendered page, not the modal or browser form submission.
 const heading=issues.length===1?'入力内容をご確認ください。':'未入力・要確認の項目が'+issues.length+'件あります。';
 say(heading+' '+issues.map(issueMessage).join(' '));$('hint').classList.add('validationHint');
 if(invalid.has('extraDestinations')){const el=$('addDestination');if(n===7){el.hidden=false;el.textContent='追加納品先の受取期限を変更';el.onclick=editLateStops;}el.classList.add('invalidField');el.setAttribute('aria-invalid','true');if(!first)first=el;}
 if(phone?.matches&&first&&first.closest){
  const target=first.closest('.mRow,label')||first;
  if(!target.nextElementSibling?.classList.contains('mProblem')){
   const msg=document.createElement('p');msg.className='mProblem';msg.textContent=issueMessage(first.dataset.field||'extraDestinations');target.after(msg);
   if(first.tagName==='INPUT')first.addEventListener('input',()=>msg.remove(),{once:true});
  }
 }
 if(focus&&first){first.focus({preventScroll:true});if(phone?.matches)first.scrollIntoView({block:"center"});}return false;
}
function checkPage(n){const issues=pageIssues[n]?.()||[];if(!issues.length){attempted.delete(n);return true;}attempted.add(n);render();showValidation(n,true);if($("quickInputs").querySelector("[aria-invalid=true]"))$("foot").classList.add("expanded");return false;}
let availabilitySeq=0,availabilityPending=null;
async function next(){if(bookingBusy||current===6&&routeBusy)return;if(current===7){if(!checkPage(7)){if(!d.date||d.date<dateJP()||regularClosed(d.date)||omakaseExpired().length||dateState.get(d.date)?.available===false)offerAgain();return;}const chosen=d.date,initial=snap(),nav=navigationVersion;
 if(availabilityPending?.nav===nav&&availabilityPending.initial===initial)return;
 const seq=++availabilitySeq;availabilityPending={nav,initial,seq};
 const stale=()=>seq!==availabilitySeq||nav!==navigationVersion||current!==7||snap()!==initial||modal.open;say('受付状況を確認しています…');try{const a=await window.NOAGEBooking.create().availability(chosen,d.service);if(stale())return;dateState.set(chosen,a);if(!checkPage(7)){offerAgain();return;}
 const client=window.NOAGEBooking.create();
 if(client.suggestions){
  const old=snap(),result=await client.suggestions(d,chosen,d.suggestedPickup);
  if(stale()||snap()!==old)return;
  if(result.reason==='disabled'){say('申し訳ございません。Web受付を停止しています。');return;}
  if(result.reason==='distance'&&!d.suggestedPickup){
   modalOpen('集荷日時のご相談',root=>{
    addP(root,'走行距離を確認できないため、集荷時刻は個別にご案内します。ご希望の日時で仮受付に進みますか？');
    bookBtn(root,'この日時で相談する',()=>{modal.close();advancePage();},'offerApply');
    bookBtn(root,'別の日時を選ぶ',()=>chooseDate(),'offerOther');
   });return;
  }
  const matches=d.suggestedPickup&&result.options.some(o=>o.date===chosen&&o.time===d.suggestedPickup);
  if(!matches&&(d.suggestedPickup||!['available','shared'].includes(result.reason))){
    proposalDialog(chosen,result,a.available&&result.reason==='busy');return;
  }
 }
 advancePage();}catch{if(!stale())say('空き状況を確認できません。入力は残っています。通信が戻ったら「次へ」を押してください。');}finally{if(availabilityPending?.seq===seq)availabilityPending=null;}return;}if(current===11){submitRequest();return}if([12,13,18].includes(current)){jump(1);return}if(!checkPage(current))return;advancePage()}
function start(service='omakase'){if(bookingBusy)return;if(bookingAttempt&&!bookingAttempt.result){serverBooking();return}delete d.suggestedPickup;const mode=service==='spot'?'spot':'omakase';if(mode==='spot'&&d.extraDestinations.length){say('優先配送（スポット）のWeb受付は納品先1か所です。複数納品先はお電話・LINEでご相談ください。');return;}if(d.service!==mode){d.service=mode;d.pickupEnd=d.deliveryEnd=mode==='spot'?'':'終日可能';dateState.clear();finalQuote=null;finalSnapshot='';}bookingAttempt=null;d.receiptId='';jump(4)}
function modalOpen(title,build,save=null){lastFocus=document.activeElement;$('modalTitle').textContent=title;fields.replaceChildren();$('err').textContent='';modalSave=save;build(fields);$('save').hidden=!save;if(!modal.open)modal.showModal();}
function addP(parent,t){const p=document.createElement('p');p.textContent=t;parent.append(p);return p}
function edit(k){if(k==='date'){chooseDate();return;}if(['pickup','delivery'].includes(k)){addressSearch(k);return}let el;const isNum=['km','sim','count','length','width','height','weight'].includes(k),isTime=['pickupEnd','deliveryEnd'].includes(k);modalOpen(isTime&&d.service==='spot'?(k==='pickupEnd'?'集荷期限':'お届け期限'):labels[k],root=>{const l=document.createElement('label');l.textContent=labels[k];if(isTime&&d.service==='spot'){el=document.createElement('input');el.type='time';el.step='60';el.min=k==='pickupEnd'?'09:40':'10:00';el.max=k==='pickupEnd'?'16:00':'17:00';l.textContent=k==='pickupEnd'?'集荷期限':'お届け期限';}else if(isTime){el=document.createElement('select');['終日可能',...deadlineOptions(k)].forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;el.append(o)})}else{el=document.createElement(['care','notes','parking','other'].includes(k)?'textarea':'input');if(el.tagName==='INPUT'){el.type=isNum?'number':k==='date'?'date':k.endsWith('Phone')?'tel':'text';if(isNum){el.min=['km','sim'].includes(k)?'0':'0.01';el.step=k==='count'?'1':'any';el.inputMode=k==='count'?'numeric':'decimal'}if(k==='date')el.min=dateJP()}el.maxLength=300;}el.id='editValue';el.value=d[k];l.append(el);root.append(l);if(['km','sim'].includes(k))addP(root,'一般道の走行距離を入力してください。手入力の概算であり、正式料金ではありません。');if(isTime)addP(root,d.service==='spot'?'集荷とお届けの期限を入力してください。':'早めをご希望の場合は期限を早めに設定してください。希望への対応可否は予約確定時にご案内します。');},()=>{let v=el.value.trim();if(isTime&&d.service==='spot'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('期限を選択してください。');if(isNum&&v!==''&&(!Number.isFinite(Number(v))||Number(v)<(['km','sim'].includes(k)?0:0.01)||(k==='count'&&!Number.isInteger(Number(v)))))throw Error('正しい数値を入力してください。');if(k.endsWith('Phone')&&(!v||!phoneOK(v)))throw Error('電話番号をご確認ください。');if(k==='date'&&v&&v<dateJP())throw Error('本日以降の日付を選択してください。');if(k==='count'&&!v)throw Error('個数を入力してください。');if(isTime)delete d.suggestedPickup;d[k]=k==='count'?Number(v):v;if(k==='km'){delete d.suggestedPickup;routeSeq++;routeBusy=false;routeError='';d.kmSource=v===''?'':'手入力・要確認';}});}
function pickupLabel(option){
 const day=new Date(option.date+'T12:00:00+09:00');
 const name=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',weekday:'short'}).format(day);
 const prefix=option.date===dateJP()?'本日 ':option.date===new Date(Date.parse(dateJP()+'T00:00:00Z')+86400000).toISOString().slice(0,10)?'明日 ':'';
 return prefix+name+' '+option.time+(d.service==='spot'?'集荷希望':'以降の集荷');
}
function pickupNotice(root,firstDay,valid,initial=null){
 const client=window.NOAGEBooking.create();
 if(!client.suggestions)return;
 const panel=document.createElement('section');panel.className='pickupOffer';panel.setAttribute('aria-live','polite');root.append(panel);
 async function show(result){
  if(!valid())return;
  panel.hidden=false;panel.replaceChildren();
  if(result.reason==='shared'){
   if(result.next){
    addP(panel,'申し訳ございません。別日のおまかせ便はいかがでしょうか。空き状況はご依頼時に確認します。');
    bookBtn(panel,result.next+' のおまかせ便を確認',()=>{if(valid()&&modal.open)applyAlternative({date:result.next,service:'omakase'});},'offerApply');
    return;
   }
   addP(panel,'どちらの便も当日・事前予約が可能です。集荷・お届けの期限をもとに確認します。');return;}if(result.reason==='disabled'){addP(panel,'申し訳ございません。現在Web受付を停止しています。お電話でご相談ください。');return;}
  if(result.reason==='distance'){addP(panel,'距離が未確認のため、集荷時刻は個別にご案内します。ご希望の日付をお選びください。');return;}
  if(!initial&&result.reason==='available'&&!panel.dataset.shown){panel.hidden=true;return;}
  panel.dataset.shown='1';const option=result.options[0];
  const reason={full:'ご希望日の予約枠は埋まっております。',unknown:'現在配送中のため、本日の集荷時刻をご案内できません。',ended:'本日の集荷受付は終了いたしました。',busy:'ご希望の時間帯は集荷が難しい状況です。',closed:'ご希望日は集荷をお受けできません。'}[result.reason];
  if(reason)addP(panel,'申し訳ございません。'+reason);
  if(!option){addP(panel,'ご希望に合う候補が見つかりません。別の日時をお選びいただくか、お電話でご相談ください。');return;}
  addP(panel,pickupLabel(option)+'はいかがでしょうか？');
  addP(panel,'仮受付の候補です。配送予定を確認後に確定します。');
  const btn=bookBtn(panel,'この日時を選ぶ',async()=>{
   if(btn.disabled||!valid()||!modal.open)return;
   btn.disabled=true;btn.textContent='空きを再確認中…';
   try{
    const check=await client.suggestions(d,firstDay,d.suggestedPickup);
    if(!valid()||!modal.open)return;
    if(!check.options.some(x=>x.date===option.date&&x.time===option.time)){
     await show(check);addP(panel,'空き状況が変わりました。もう一度お選びください。');return;
    }
    const available=await client.availability(option.date,d.service);
    if(!valid()||!modal.open)return;
    if(!available.available){panel.replaceChildren();addP(panel,'受付状況が変わりました。別の日付をお選びください。');return;}
    dateState.set(option.date,available);
    d.date=option.date;d.suggestedPickup=option.time;
    if(d.service==='spot')d.pickupEnd=option.time;
    finalQuote=null;finalSnapshot='';modal.close();render();
   }catch{if(valid()){btn.disabled=false;btn.textContent='空きを再確認する';addP(panel,'通信をご確認ください。日時は変更していません。');}}
  },'offerApply');
 }
 if(initial)Promise.resolve().then(()=>show(initial));
 else client.suggestions(d,firstDay).then(show).catch(()=>{if(valid()){panel.replaceChildren();addP(panel,'集荷候補を確認できません。下の日付からお選びください。');}});
}
function proposalDialog(first,result,allowOriginal){
 modalOpen('集荷日時のご提案',root=>{if(d.suggestedPickup)addP(root,'申し訳ございません。選択中の集荷候補が変わりました。入力内容はそのままです。');
  pickupNotice(root,first,()=>current===7&&modal.open,result);
  bookBtn(root,'別の日時を選ぶ',()=>chooseDate(),'offerOther');
  if(allowOriginal&&!d.suggestedPickup)bookBtn(root,'元の希望で相談する',()=>{modal.close();advancePage();},'offerOther');
 });
}
function offerAgain(){
 if(current!==7||bookingBusy||!window.NOAGEBooking.create().suggestions)return;
 chooseDate(d.date>dateJP()?d.date:dateJP());
}
function chooseDate(fromDay=dateJP()){
 if(typeof fromDay!=='string')fromDay=dateJP();
 let offset=0, generation=0;
 modalOpen('集荷希望日を選択',root=>{
  const offerBox=document.createElement('div');root.append(offerBox);
  const note=addP(root,'日曜・祝日（振替休日などを含む）は定休日です。○・△の日付を選択できます。');
  const nav=document.createElement('div');nav.className='dateNav';root.append(nav);
  const prev=bookBtn(nav,'前の週',()=>{offset=Math.max(0,offset-7);draw();});const label=document.createElement('strong');nav.append(label);bookBtn(nav,'次の週',()=>{offset+=7;draw();});
  const grid=document.createElement('div');grid.className='dateGrid';root.append(grid);
  function draw(){const seq=++generation;grid.replaceChildren();offerBox.replaceChildren();
   const first=offset?new Date(Date.parse(dateJP()+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10):fromDay;
   pickupNotice(offerBox,first,()=>seq===generation&&current===7&&modal.open);
   prev.disabled=offset===0;const base=new Date(dateJP()+'T12:00:00+09:00');const dates=Array.from({length:7},(_,i)=>new Date(base.getTime()+(offset+i)*86400000));const fmt=x=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',weekday:'short'}).format(x);label.textContent=fmt(dates[0])+' ～ '+fmt(dates[6]);for(const x of dates){const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(x);const b=bookBtn(grid,fmt(x)+' 確認中',()=>{delete d.suggestedPickup;d.date=day;modal.close();render();},'dayOption');b.dataset.date=day;b.disabled=true;const apply=a=>{if(seq!==generation)return;dateState.set(day,a);b.disabled=!a.available;b.classList.toggle('unavailable',!a.available);b.textContent=fmt(x)+' '+(a.available?(d.service==='spot'?'△':a.plans.omakase.state):'× 受付不可');if(a.available&&d.date===day)b.classList.add('selectedDay');};if(regularClosed(day)){apply({available:false});continue;}window.NOAGEBooking.create().availability(day,d.service).then(apply).catch(()=>{if(seq!==generation)return;b.textContent=fmt(x)+' 確認不可';b.classList.add('unknownDay');note.textContent='受付状況を取得できない日があります。通信をご確認ください。';});}}
  draw();
 });
}
function quickInput(key,type,caption){const l=document.createElement('label');l.textContent=caption;const x=document.createElement('input');x.type=type;x.dataset.field=key;x.setAttribute('aria-label',caption);if(type==='checkbox')x.checked=d[key];else{x.value=d[key];x.maxLength=key==='email'?254:200;if(key==='email')x.autocomplete='email';}x.oninput=()=>{d[key]=type==='checkbox'?x.checked:x.value.trim();x.removeAttribute('aria-invalid');x.classList.remove('invalidField');};l.append(x);$('quickInputs').append(l);}
function confirmEdit(){if(!modal.open||!modalSave)return;try{modalSave();modalSave=null;modal.close();render();if(current===14)autoDistance()}catch(e){$('err').textContent=e.message||'入力を確認してください。';const input=$('editValue');if(input){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','err');input.focus({preventScroll:true});}}}
// No HTML form submission: embedded previews may prohibit it via iframe sandbox.
$('save').addEventListener('click',confirmEdit);fields.addEventListener('input',e=>{e.target.removeAttribute('aria-invalid');$('err').textContent='';});
editor.addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.defaultPrevented||!modalSave||!['INPUT','SELECT'].includes(e.target.tagName)||e.target.id==='placeQuery'||e.target.type==='checkbox')return;e.preventDefault();confirmEdit()});
$('cancel').onclick=()=>{modalSave=null;modal.close()};modal.addEventListener('close',()=>{modal.style.maxHeight='';lastFocus?.focus?.({preventScroll:true})});
function route(){if(!d.pickup||!d.delivery){say('集荷先とお届け先の住所を入力してください。');return}const url=new URL('https://www.google.com/maps/dir/');url.searchParams.set('api','1');url.searchParams.set('origin',d.pickup);url.searchParams.set('destination',allDestinations().at(-1));if(d.extraDestinations.length)url.searchParams.set('waypoints',allDestinations().slice(0,-1).join('|'));url.searchParams.set('travelmode','driving');url.searchParams.set('avoid','tolls,highways');modalOpen('走行距離を確認',root=>{addP(root,'Googleマップを開くと入力済みの住所がGoogleに送られます。一般道の経路をご確認ください。概算料金は自動計算します。');const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Googleマップで経路を確認';root.append(a)});}
function setPlace(k,address,name='',origin='manual'){const old=d[k+'Place'];const changed=d[k]!==address;addressOrigin[k]=origin;d[k]=address;d[k+'Place']=name;if(changed||!d[k+'Building']||d[k+'Building']===old)d[k+'Building']=name;if(changed)resetRoute();}

const allDestinations=()=>[d.delivery,...d.extraDestinations.map(x=>x.address)];
let formClient;
function quoteClient(){return formClient??=window.NOAGEBooking.create();}
function resetRoute(){formClient?.clearQuote?.();delete d.suggestedPickup;routeSeq++;routeBusy=false;routeError='';d.km='';d.kmSource='';}
function extraDestinationEditor(){
 const blank=()=>({address:'',building:'',name:'',phone:'',count:'1',deadline:'',handover:'',cargoNote:''});
 const draft=d.extraDestinations.map(x=>({...blank(),...x})),quoteOnly=current===14;
 modalOpen('納品先を追加・編集',root=>{
 addP(root,'集荷先からお届け先を入力順に回ります。納品先は合計8か所まで。');
 if(!quoteOnly)addP(root,'追加先ごとの荷物個数と受取情報を入力してください。共通の日時・受け渡し方法は後のページで指定できます。');
 const list=document.createElement('div');root.append(list);
 function draw(){list.replaceChildren();draft.forEach((x,i)=>{const row=document.createElement('section');row.className='stopEditor';const h=document.createElement('strong');h.textContent='納品先 '+(i+2);row.append(h);
 const items=[['address','住所・施設名','text']];if(!quoteOnly)items.push(['building','建物・部屋番号（任意）','text'],['name','受取人名（必須）','text'],['phone','電話番号（必須）','tel'],['count','この納品先の荷物個数','number'],['cargoNote','荷物の内容・識別（任意）','text']);
 for(const [key,label,type] of items){const l=document.createElement('label');l.textContent=label;const inp=document.createElement('input');inp.type=type;inp.maxLength=300;if(type==='number'){inp.min='1';inp.step='1';inp.inputMode='numeric';}inp.value=x[key]||'';inp.addEventListener('input',()=>{x[key]=inp.value});l.append(inp);row.append(l);}
 if(!quoteOnly){for(const [key,label,opts] of [['deadline','受取可能期限',['','終日可能',...deadlineOptions('deliveryEnd')]],['handover','受け渡し方法',['','手渡し','置き配']]]){const l=document.createElement('label');l.textContent=label;const select=document.createElement('select');for(const value of opts){const o=document.createElement('option');o.value=value;o.textContent=value||'あとで指定する共通の希望と同じ';select.append(o);}select.value=x[key];select.addEventListener('change',()=>{x[key]=select.value});l.append(select);row.append(l);}}
 const remove=bookBtn(row,'この納品先を削除',()=>{draft.splice(i,1);draw()});list.append(row);});add.disabled=draft.length>=7;}
 const add=bookBtn(root,'＋納品先を追加',()=>{if(draft.length<7){draft.push(blank());draw();}},'searchAction');
 if(!draft.length)draft.push(blank());draw();
 },()=>{if(draft.some(x=>x.address.trim().length<3))throw Error('追加した納品先の住所を入力してください。');if(!quoteOnly&&draft.some(x=>!x.name.trim()||!phoneOK(x.phone)||!Number.isSafeInteger(Number(x.count))||Number(x.count)<1))throw Error('追加した納品先のお名前・電話番号・荷物個数をご確認ください。');const oldStops=JSON.stringify(d.extraDestinations.map(x=>x.address));d.extraDestinations=draft.map(x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,String(v).trim()])));if(oldStops!==JSON.stringify(d.extraDestinations.map(x=>x.address)))resetRoute();});
}
function extraDestinationButton(){if(d.service==='spot'&&current!==14)return;const b=$('addDestination');b.hidden=false;b.classList.remove('invalidField');b.removeAttribute('aria-invalid');b.textContent='＋納品先を追加'+(d.extraDestinations.length?'・編集（計'+(1+d.extraDestinations.length)+'か所）':'');b.onclick=extraDestinationEditor;}

function quoteSource(){return d.kmSource?`／${d.kmSource}`:'';}
async function autoDistance(force=false){
 if(!d.pickup||!d.delivery||routeBusy||(!force&&(d.km!=='')))return;

 
 const ticket=++routeSeq;routeBusy=true;routeError='';d.km='';d.kmSource='';render();
 try{
 const q=await quoteClient().preview(d);
 if(q.km===null||q.manualReview===true){if(ticket===routeSeq){d.km='';d.kmSource='';routeError='料金を計算できません。お電話でご相談ください。';}return;}
 const total=q.meters.reduce((sum,m)=>sum+m,0);
 if(ticket!==routeSeq)return;d.km=String(total/1000);d.kmSource='Google Maps 概算';}
 catch(e){if(ticket===routeSeq)routeError=e.message==='429'||e.status===429?'自動計算は一時休止中です。金額欄からお電話でご相談ください。':[404,405,503].includes(e.status)?'現在、自動見積もりを利用できません。お電話でご相談ください。':'距離を取得できません（'+(/^[0-9]{3}$/.test(e.message)?'HTTP '+e.message:'通信エラー')+'）。住所を確認して再計算するかお問い合わせください。';}finally{if(ticket===routeSeq){routeBusy=false;render();}}
}
function distanceDialog(){modalOpen('概算料金の確認',root=>{addP(root,'おまかせ便 基本980円／優先配送（スポット） 基本1,480円、どちらも1kmあたり120円（税込）。高速・駐車場料金は実費別途。');addP(root,'おまかせ便は複数のお荷物を効率よく運びます。優先配送も混載で、可能な範囲で優先します。貸切・直送・到着時刻の保証はありません。');if(d.km!=='')addP(root,`${d.km}km／${quote(d.km)}${quoteSource()}`);if(routeError)addP(root,routeError);const g=document.createElement('div');g.className='catalog';for(const [label,fn] of [['距離を自動計算する',()=>{modal.close();autoDistance(true)}],['Googleマップで経路を確認',route],['電話で相談する',()=>{modal.close();contact(false)}]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;g.append(b)}root.append(g);});}

function addressSearch(k){let q,manual,results,status,maps,seq=0,originalQuery,manualEdited=false;const endpoint=MAP_PLACES;
 modalOpen(labels[k]+'の検索',root=>{
  addP(root,'住所がわかる場合は下の住所欄に直接入力できます。検索する場合は候補から選んでください。');
  addP(root,'検索語と、概算計算時の集荷先・お届け先住所はGoogle Mapsに送信されます。');
  const l=document.createElement('label');l.textContent='住所・施設名など';q=document.createElement('input');q.id='placeQuery';q.placeholder='例：草加市役所';q.maxLength=200;q.value=d[k+'Place']||d[k];l.append(q);root.append(l);
  const search=document.createElement('button');search.type='button';search.className='searchAction';search.textContent='施設名・住所を検索';root.append(search);
  status=addP(root,'');status.id='placeStatus';status.setAttribute('role','status');results=document.createElement('div');results.className='placeResults';root.append(results);
  const ml=document.createElement('label');ml.textContent='住所を直接入力（番地まで）';manual=document.createElement('input');manual.id='editValue';manual.maxLength=300;manual.placeholder='都道府県・市区町村・番地';manual.value=d[k];ml.append(manual);root.append(ml);
  originalQuery=q.value;
  manual.addEventListener('input',()=>{seq++;unlockSearch();results.replaceChildren();status.textContent='';manualEdited=true;manual.removeAttribute('aria-invalid');$('err').textContent=''});
  const copy=bookBtn(root,'検索欄の文字を住所欄にコピー',()=>{
   const value=q.value.trim();if(!value)return;
   seq++;unlockSearch();results.replaceChildren();manual.value=value;manualEdited=true;manual.focus();manual.scrollIntoView?.({block:'center'});
   status.textContent='都道府県から番地まで確認し、不足があれば追記してから確定してください。';
   manual.removeAttribute('aria-invalid');$('err').textContent='';
  },'searchAction');
  maps=document.createElement('a');maps.textContent='Googleマップで施設・住所を調べる（外部）';maps.target='_blank';maps.rel='noopener noreferrer';root.append(maps);
  const updateLink=()=>{const u=new URL('https://www.google.com/maps/search/');u.searchParams.set('api','1');u.searchParams.set('query',q.value.trim());maps.href=u.href;maps.hidden=!q.value.trim();copy.hidden=maps.hidden;};updateLink();
  q.addEventListener('input',()=>{seq++;unlockSearch();manualEdited=false;results.replaceChildren();status.textContent='';updateLink()});
  let runningSearch=0;
  const unlockSearch=()=>{runningSearch=0;search.disabled=false;search.textContent='施設名・住所を検索'};
  const run=async()=>{if(runningSearch)return;const term=q.value.trim();if(!term){status.textContent='検索する施設名または住所を入力してください。';return;}const ticket=++seq;runningSearch=ticket;search.disabled=true;search.textContent='検索中…';results.replaceChildren();status.textContent='検索中です。住所が分かれば下の欄に直接入力できます。';let rows=[];
   try{const u=new URL(endpoint,location.href);if(u.protocol!=='https:'||u.origin!==MAP_BASE)throw Error();const response=await fetch(u.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:term}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error(String(response.status));const data=await response.json();if(!Array.isArray(data.places))throw Error();rows=data.places.filter(x=>typeof x.name==='string'&&typeof x.address==='string'&&x.address.trim()).slice(0,8);
   if(ticket!==seq||!modal.open)return;status.textContent=rows.length?'候補から正しい場所を選択してください。（Google Maps）':'候補がありません。住所を直接入力するか地図でご確認ください。';
   for(const r of rows){const btn=document.createElement('button');btn.type='button';btn.className='placeResult';const strong=document.createElement('strong');strong.textContent=r.name;const span=document.createElement('span');span.textContent=r.address;btn.append(strong,span);btn.onclick=()=>{setPlace(k,r.address,r.name,'google');modal.close();render();if(current===14)autoDistance()};results.append(btn);}
   }catch(e){if(ticket===seq&&modal.open)status.textContent=e.message==='429'?'検索が混み合っています。下の住所欄に直接入力できます。':'検索できませんでした。下の住所欄に番地まで入力するか、もう一度検索してください。';}finally{if(runningSearch===ticket)unlockSearch()}};
  search.onclick=run;q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();run()}});
 },()=>{const address=manual.value.trim();if(!manualEdited&&q.value.trim()!==originalQuery.trim()&&address!==q.value.trim())throw Error('検索欄を変更しました。候補を選ぶか、住所欄に正しい住所を入力してください。');if(!address)throw Error('検索候補を選択するか、正確な住所を入力してください。');
 if(address.length<3){manual.setAttribute('aria-invalid','true');manual.focus();throw Error('市区町村・番地を含む住所を3文字以上で入力してください。');}
 setPlace(k,address,address===d[k]?d[k+'Place']:'',address===d[k]?addressOrigin[k]||'manual':'manual');});
}

// V10: optional, first-party address book, local to this browser. Never cache Google results or quotes.
const BOOK_KEY='noage.preview.addressBook', BOOK_MAX=5, BOOK_TTL=90*86400000;
const sideTitle={pickup:'集荷先',delivery:'お届け先'};
const bookFields=[['address','住所（お客様ご自身の住所情報）'],['building','建物名・部屋番号'],['name','お名前・ご担当者名'],['phone','電話番号']];
function loadBook(){
 const raw=localStorage.getItem(BOOK_KEY); const v=raw?JSON.parse(raw):{}; const result={pickup:[],delivery:[]};
 for(const k of Object.keys(result)){if(Array.isArray(v[k]))result[k]=v[k].filter(x=>x&&Number.isFinite(x.savedAt)&&Date.now()-x.savedAt<BOOK_TTL&&x.savedAt<=Date.now()&&bookFields.every(([f])=>typeof x[f]==='string')&&x.address.trim()).slice(0,BOOK_MAX).map(x=>Object.fromEntries([...bookFields.map(([f])=>[f,x[f].slice(0,300)]),['savedAt',x.savedAt]]));}
 if(raw&&JSON.stringify(v)!==JSON.stringify(result))writeBook(result);
 return result;
}
function writeBook(book){if(!book.pickup.length&&!book.delivery.length)localStorage.removeItem(BOOK_KEY);else localStorage.setItem(BOOK_KEY,JSON.stringify(book));}
function bookBtn(parent,text,fn,cls=''){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;b.onclick=fn;parent.append(b);return b;}
function bookError(e){$('err').textContent='このブラウザでは保存情報を操作できません。通常の入力でご利用ください。';}
function bookHome(){modalOpen('入力履歴・保存',root=>{
 addP(root,'ご希望の方のみ、このブラウザに保存できます。会員登録は不要です。共用端末では保存しないでください。各5件・90日間呼び出し可能です。');
 const g=document.createElement('div');g.className='catalog';root.append(g);
 for(const k of ['pickup','delivery'])bookBtn(g,sideTitle[k]+'の履歴・保存',()=>bookSide(k));
 const clear=bookBtn(root,'保存した情報をすべて削除',()=>{modalOpen('保存情報をすべて削除',r=>addP(r,'このブラウザに保存した集荷先・お届け先をすべて削除します。現在の入力内容は変更しません。'),()=>localStorage.removeItem(BOOK_KEY));},'bookDelete');
});}
function bookSide(k){modalOpen(sideTitle[k]+'の履歴・保存',root=>{
 addP(root,'保存済みの情報を選択すると、現在の'+sideTitle[k]+'の入力内容を置き換えます。');
 let book;try{book=loadBook();}catch(e){bookError(e);return;}
 if(!book[k].length)addP(root,'保存されている情報はありません。');
 for(const [i,x] of book[k].entries()){
  const row=document.createElement('div');row.className='bookEntry';root.append(row);
  const use=bookBtn(row,'',()=>{setPlace(k,x.address,'','manual');d[k+'Building']=x.building;d[k+'Name']=x.name;d[k+'Phone']=x.phone;modal.close();render();say(sideTitle[k]+'の保存情報を読み込みました。内容をご確認ください。');},'placeResult');
  const strong=document.createElement('strong');strong.textContent=x.name||x.building||sideTitle[k];const span=document.createElement('span');span.textContent=x.address+' '+x.building;use.append(strong,span);use.setAttribute('aria-label',sideTitle[k]+'の保存情報 '+(i+1)+' を使用');
  bookBtn(row,'削除',()=>{try{const b=loadBook();b[k]=b[k].filter(y=>!(y.savedAt===x.savedAt&&y.address===x.address&&y.name===x.name));writeBook(b);bookSide(k);}catch(e){bookError(e);}},'bookDelete');
 }
 bookBtn(root,'次回のために情報を保存する',()=>bookEdit(k),'searchAction');
 bookBtn(root,'履歴メニューへ戻る',bookHome,'bookBack');
});}
function bookEdit(k){let inputs={},consent;modalOpen(sideTitle[k]+'の情報を保存',root=>{
 const fromGoogle=addressOrigin[k]==='google';
 addP(root,'保存する住所は、お客様ご自身が把握している住所を入力してください。Google Mapsの検索結果や距離・料金は保存しません。');
 const initial={address:fromGoogle?'':d[k],building:d[k+'Building']===d[k+'Place']?'':d[k+'Building'],name:d[k+'Name'],phone:d[k+'Phone']};
 for(const [f,t] of bookFields){const l=document.createElement('label');l.textContent=t;const el=document.createElement('input');el.id='book_'+f;el.type=f==='phone'?'tel':'text';el.maxLength=300;el.value=initial[f]||'';l.append(el);root.append(l);inputs[f]=el;}
 const l=document.createElement('label');l.className='bookConsent';consent=document.createElement('input');consent.type='checkbox';consent.id='bookConsent';l.append(consent,document.createTextNode('次回の利用のため、この端末のブラウザに保存することに同意します。'));root.append(l);
 addP(root,'住所は必須です。名前・電話番号は必要に応じて保存してください。保存した情報は履歴メニューから削除できます。');
},()=>{
 if(!consent.checked)throw Error('保存への同意にチェックを入れてください。');
 const x=Object.fromEntries(bookFields.map(([f])=>[f,inputs[f].value.trim()]));if(!x.address)throw Error('住所を入力してください。');if(x.address.length<3)throw Error('市区町村・番地を含む住所を3文字以上で入力してください。');
 if(x.phone&&!phoneOK(x.phone))throw Error('電話番号を確認してください。');
 const b=loadBook();x.savedAt=Date.now();b[k]=[x,...b[k].filter(y=>!bookFields.every(([f])=>x[f]===y[f]))].slice(0,BOOK_MAX);writeBook(b);
 // Saving is separate from the current order: never overwrite the active form implicitly.
 setTimeout(()=>{if(current===5&&!modal.open)say(sideTitle[k]+'の情報をこのブラウザに保存しました。');},0);
});}

function summary(){return [d.service==='spot'?'優先配送（スポット・混載）':'おまかせ便（混載）',`集荷先：${d.pickup} ${d.pickupBuilding}／${d.pickupName}／${d.pickupPhone}`,`お届け先：${d.delivery} ${d.deliveryBuilding}／${d.deliveryName}／${d.deliveryPhone}`,...(d.extraDestinations.length?[`納品先1の荷物：${d.count-extraCount()}個`]:[]),...d.extraDestinations.map((x,i)=>`納品先${i+2}：${x.address} ${x.building}／${x.name}／${x.phone}／${x.count}個 ${x.cargoNote||''}／受取期限：${x.deadline||d.deliveryEnd}／${x.handover||d.handover}`),`集荷希望日：${d.date||'未入力'}${d.suggestedPickup?' 集荷候補 '+d.suggestedPickup+(d.service==='spot'?'':'以降')+'（仮受付）':''}／${d.service==='spot'?'集荷期限':'集荷期限'}：${d.pickupEnd}／${d.service==='spot'?'お届け期限':'受取期限'}：${d.deliveryEnd}`,`荷物：${d.count}個／${d.types.join('・')||'未選択'} ${d.other}／${d.length}×${d.width}×${d.height}cm／${d.weight}kg／${d.care||'注意事項なし'}`,`受け渡し：${d.handover}／${d.parking||'指定なし'}／${d.notes||'備考なし'}`,`支払い：${d.payment} ${d.paymentWhen}`,`概算：${current===11&&finalQuote&&finalSnapshot===snap()?(finalQuote.price===null?'料金を再確認してください':money(finalQuote.price)+'（税込）'):quote(d.km)}${d.km!==''?'／'+d.km+'km':''}${quoteSource()}`].join('\n')}
function comparePlans(){
 if(!finalQuote||finalSnapshot!==snap()||bookingAttempt||bookingBusy||finalQuote.manualReview||d.extraDestinations.length)return details();
 if(!checkPageBeforeSend())return;
 if(finalQuote.expires<=Date.now()+5000){prepareFinal();say('料金を更新中です。更新後にもう一度比較してください。');return;}
 const key=snap();
 modalOpen('料金とお届け見込み',root=>{
  addP(root,'住所・期限・荷物の情報で比較します。予約・通知は行いません。見込み時刻は交通状況などで変わります。');
  const btn=bookBtn(root,'両便を比較する',async()=>{
   if(key!==snap()||bookingBusy||bookingAttempt)return;
   btn.disabled=true;btn.textContent='確認中…';
   try{
    const payload={service:d.service,date:d.date,pickup:d.pickup.trim(),destinations:[d.delivery.trim()],
     pickupWindow:d.pickupEnd,deliveryWindow:d.deliveryEnd,quote:finalQuote,hasNote:!!d.notes,
     cargoDetails:{count:d.count,maxPerBox:d.count>1,weight:Number(d.weight),length:Number(d.length),width:Number(d.width),height:Number(d.height),types:d.types,care:d.care?'要確認':''},
     needsReview:Boolean(d.stairs||d.parking||d.proxyPickup||d.handover==='置き配'&&d.paymentWhen==='お届け時')};
    const {omakase:a,spot:b}=await quoteClient().compare(payload);
    if(!a||!b||!Number.isSafeInteger(a.price)||b.price!==a.price+500||finalQuote?.price!==(d.service==='spot'?b.price:a.price)||[a,b].some(x=>x.finish!==null&&(!Number.isInteger(x.finish)||x.finish<570||x.finish>1020)))throw Error('見込みを再確認してください');
    if(!modal.open||key!==snap()||!btn.isConnected)return;
    const label=x=>money(x.price)+'　'+(Number.isInteger(x.finish)?Math.floor(x.finish/60)+'時'+String(x.finish%60).padStart(2,'0')+'分頃':'時刻は要確認');
    btn.remove();addP(root,'おまかせ便　'+label(a));addP(root,'優先配送　'+label(b));
    if(a.finish!=null&&b.finish!=null)addP(root,b.finish<a.finish?'優先配送で約'+(a.finish-b.finish)+'分早まる見込みです。':'優先配送でも早まらないため、おまかせ便がおすすめです。');
    else addP(root,'時刻を比較できない場合、優先配送で早まるかは未確認です。');
    bookBtn(root,d.service==='spot'?'おまかせ便に変更する':'優先配送に変更する',()=>{
     if(key!==snap()||bookingBusy||bookingAttempt)return;
     modal.close();delete d.suggestedPickup;d.service=d.service==='spot'?'omakase':'spot';
     if(d.service==='spot'){if(d.pickupEnd==='終日可能')d.pickupEnd='16:00';if(d.deliveryEnd==='終日可能')d.deliveryEnd='17:00';}
     dateState.clear();quoteClient().clearQuote();finalQuote=null;finalSnapshot='';jump(7);
    },'searchAction');
   }catch{btn.textContent='見込みを確認できません。予約は送信していません。';}
  },'searchAction');
 });
}
function details(){if(bookingBusy)return;modalOpen('ご依頼内容の確認',root=>{const p=document.createElement('pre');p.textContent=summary();root.append(p);addP(root,'送信前に内容をご確認ください。')});}
let bookingAttempt=null, bookingBusy=false, finalQuote=null, finalPending=null, finalError='', finalSnapshot='';
 // Store only the receipt key and duplicate-check digest in this tab.
 const RECEIPT_KEY='noage.pendingReceipt.v1', receiptKeyOK=k=>typeof k==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(k);
 function rememberReceipt(key){
  try{
   sessionStorage.setItem(RECEIPT_KEY,key);
   if(sessionStorage.getItem(RECEIPT_KEY)!==key)throw Error();
   clearPendingHistory();
   const hash=bookingAttempt?.repeatChecked;
   if(hash)sessionStorage.setItem(RECEIPT_KEY+'.match',JSON.stringify([key,hash]));
   else sessionStorage.removeItem(RECEIPT_KEY+'.match');
   return true;
  }catch{
   try{if(sessionStorage.getItem(RECEIPT_KEY)===key)return true}catch{}
   try{
    const h=window.history,state={...h.state,noagePending:{key,at:Date.now()}};
    delete state.noageReceipt;
    h.replaceState(state,'');
    return h.state?.noagePending?.key===key;
   }catch{return false}
  }
 }
 function clearPendingHistory(){
  try{
   const h=window.history;
   if(!h?.state?.noagePending)return;
   const state={...h.state};delete state.noagePending;h.replaceState(state,'');
  }catch{}
 }
 function pendingMatch(key){
  try{
   const [saved,hash]=JSON.parse(sessionStorage.getItem(RECEIPT_KEY+'.match'));
   if(saved===key&&typeof hash==='string'&&/^(?:[0-9]{1,3}\.){31}[0-9]{1,3}$/.test(hash))return hash;
  }catch{}
 }
 function clearReceipt(){clearPendingHistory();try{sessionStorage.removeItem(RECEIPT_KEY);sessionStorage.removeItem(RECEIPT_KEY+'.match')}catch{}}
 function pendingReceipt(){
  try{
   const pending=window.history?.state?.noagePending;
   if(pending){
    const age=Date.now()-pending.at;
    if(receiptKeyOK(pending.key)&&Number.isFinite(pending.at)&&age>=0&&age<1800000)return pending.key;
    clearPendingHistory();
   }
  }catch{}
  try{const key=sessionStorage.getItem(RECEIPT_KEY);return receiptKeyOK(key)?key:null}catch{return null}
 }
 async function recoverReceiptOnly(){
  if(bookingBusy||!bookingAttempt?.recoveredKey)return;
  bookingBusy=true;updateFinal();finalMessage('前回の受付結果を確認しています。');
  try{const result=await window.NOAGEBooking.create().receipt(bookingAttempt.recoveredKey);if(result){finishBooking(result);return;}
   finalMessage('前回の受付番号はまだ確認できません。重複依頼を防ぐため、再送せず受付結果を確認してください。',true);
  }catch{finalMessage('通信が不安定です。受付結果をもう一度ご確認ください。',true);}
  finally{bookingBusy=false;if(current===11){const hint=$('hint').textContent;updateFinal();finalMessage(hint,true);}}
 }

const snap=()=>JSON.stringify(d);
function finalMessage(t,error=false){say(t);if(error)$('hint').classList.add('validationHint');}
function contactExtra(){return {shipperPhone,dropPermissions:permittedDrops,email:d.email,consent:true};}
function invalidPage(){for(const p of [5,6,7,8,9,10])if((pageIssues[p]?.()||[]).length)return p;return null;}
function recoveryContact(){if(bookingBusy)return;modalOpen('前回の受付結果について',root=>{addP(root,'重複配送を防ぐため、前回の依頼が受け付けられていないことをお電話でご確認ください。');for(const tel of ['048-947-5253','080-7084-1677']){const a=document.createElement('a');a.href='tel:'+tel.replaceAll('-','');a.textContent=tel;root.append(a);}bookBtn(root,'未受付を確認したので新しく依頼する',()=>{clearReceipt();bookingAttempt=null;modal.close();start();},'searchAction');});}
let checkingPickup=false;
async function verifySelectedPickup(){
 if(checkingPickup||document.hidden||modal.open||current<7||current>11||bookingAttempt||bookingBusy||!d.suggestedPickup)return;
 const client=window.NOAGEBooking.create();if(!client.suggestions)return;
 const old=snap();
 checkingPickup=true;
 try{
  const result=await client.suggestions(d,d.date<dateJP()?dateJP():d.date,d.suggestedPickup);
  if(snap()!==old||document.hidden||modal.open||current<7||current>11||bookingAttempt||bookingBusy)return;
  if(result.options.some(o=>o.date===d.date&&o.time===d.suggestedPickup))return;
  finalPending=null;finalQuote=null;finalSnapshot='';
  jump(7);proposalDialog(d.date,result,false);
  finalMessage('選択中の候補に空きがなくなりました。入力内容はそのままです。日時を選び直してください。',true);
 }catch{if(!bookingAttempt&&!bookingBusy&&snap()===old&&current>=7&&current<=11)say('空き状況の更新ができません。送信時にもう一度確認します。');}
 finally{checkingPickup=false;}
}
function updateFinal(){if(current!==11)return;const b=$('finalSend'),amount=$('finalAmount');if(!b||!amount)return;
 if(bookingAttempt?.recoveredKey&&!bookingAttempt.result){const e=$('extra');e.hidden=false;e.textContent='電話で受付結果を確認';e.disabled=bookingBusy;e.onclick=recoveryContact;}

 if(bookingAttempt&&!bookingAttempt.result){b.disabled=bookingBusy;b.textContent=bookingBusy?(bookingAttempt.recoveredKey?'受付結果を確認中…':'送信中…'):'受付結果を確認する';if(bookingAttempt.recoveredKey&&!bookingBusy)say('前回の受付結果を確認してください。結果が不明な場合は、新しい配送依頼を送信する前にお電話でご相談ください。');return;}

 if(invalidPage()){b.disabled=false;b.textContent='入力内容を確認する';finalMessage('未入力・要確認の項目があります。');return;}
 if(finalQuote&&finalSnapshot===snap()){amount.removeAttribute('aria-label');amount.textContent=finalQuote.price===null?'料金を再確認してください':money(finalQuote.price)+(d.extraDestinations.length?'（税込）':'（税込）｜両便を比較');b.disabled=bookingBusy;b.textContent=bookingBusy?'送信中…':finalQuote.price===null?'料金を再確認する':reviewSnapshot===snap()?'元の条件で確認を依頼する':'この内容で配送を依頼する';const changed=d.km!==''&&finalQuote.price!==null&&Number(d.km)!==finalQuote.km;
 finalMessage(bookingBusy?'受付処理中です。画面を閉じないでください。':finalQuote.price===null?'料金と配送はまだ確定していません。内容を確認後、ご連絡します。ご利用条件と個人情報の取り扱いをご確認ください。':(changed?'距離を再計算しました。概算 '+quote(d.km)+' から最新の '+money(finalQuote.price)+' に更新しました。金額をご確認ください。':'')+'待機料・高速代・駐車代は別途。ご利用条件・個人情報の取り扱いを確認し、同意のうえご依頼ください。'+(d.service==='spot'?' 優先配送（スポット）は空き状況確認後に予約確定します。':d.extraDestinations.length?' 複数納品先は内容確認後に予約確定となります。':''));return;}
 b.disabled=!!finalPending;b.textContent=finalPending?'料金・受付状況を確認中…':'もう一度確認する';if(finalError)finalMessage(finalError,true);else finalMessage('料金と受付状況を自動で確認しています。');
}
async function prepareFinal(){const snapshot=snap();if(finalPending?.snapshot===snapshot)return finalPending.promise;finalQuote=null;finalSnapshot='';finalError='';const job={snapshot};finalPending=job;updateFinal();
 const slow=setTimeout(()=>{if(current===11&&finalPending===job&&snap()===snapshot&&!bookingAttempt)finalMessage('料金と空き状況を確認中です。まだ依頼は送信されていません。')},3500);
 job.promise=(async()=>{try{const q=await quoteClient().prepare(JSON.parse(snapshot),true);if(finalPending!==job||snap()!==snapshot||current!==11)return null;if(q.price===null){d.km='';d.kmSource='';routeError='料金を計算できません。お電話でご相談ください。';}finalQuote=q;finalSnapshot=snap();return q;}catch(e){if(finalPending===job&&snap()===snapshot&&current===11){if(e.code==='DATE_CLOSED'){dateState.set(d.date,{available:false});finalPending=null;jump(7);checkPage(7);offerAgain();}else finalError=[429,503].includes(e.status)?'時間をおいて再計算するか、お電話でご相談ください。':'受付・料金を確認できません。もう一度お試しください。';}return null;}finally{clearTimeout(slow);if(finalPending===job){finalPending=null;updateFinal();}}})();return job.promise;}
// Keep only the receipt reference in the current browser entry, never the URL or form.
function saveReceiptView(id){
 try{
  const state={...window.history.state};
  if(id)state.noageReceipt={id,at:Date.now()};
  else delete state.noageReceipt;
  window.history.replaceState(state,'');
 }catch{}
}
function restoreReceiptView(){
 const view=window.history?.state?.noageReceipt;
 if(!view)return;
 const age=Date.now()-view.at;
 if(!Number.isFinite(view.at)||age<0||age>=1800000||typeof view.id!=='string'||!view.id.startsWith('req-')||!receiptKeyOK(view.id.slice(4))){saveReceiptView(null);return;}
 d.receiptId=view.id;d.receiptStatus='unverified';
 bookingAttempt={result:{id:view.id,status:'unverified'}};current=12;
 setTimeout(()=>{if(current===12&&d.receiptId===view.id&&d.receiptStatus==='unverified')$('extra').click();},0);
}
const receiptLabels={
 unverified:['予約状況は未確認','受付番号','最新の予約状況をご確認ください。再送は不要です。'],
 expired:['受付期限終了','受付番号','期限内に確定できなかったため、予約は成立していません。別の日時でお申し込みください。'],
 pending:['仮受付完了・予約確定前','仮受付番号','まだ予約は確定していません。受付番号を控え、予約状況をご確認ください。'],
 approved:['予約確定','予約確定番号','ご予約が確定しました。'],
 consult:['ご相談中・予約確定前','受付番号','ご相談中です。予約確定前のため、担当者からの連絡をご確認ください。'],
 declined:['受付不可','受付番号','今回はお受けできませんでした。別の日時をご相談ください。'],
 cancelled:['キャンセル済み','受付番号','このご依頼はキャンセル済みです。']
};
function latestReceipt(result){
 const status=result.currentStatus??result.status;
 return Object.hasOwn(receiptLabels,status)?status:'unverified';
}
let receiptVersion=0;
function receiptPanel(){
 const id=d.receiptId,attempt=bookingAttempt,version=++receiptVersion;
 const [label,number,detail]=receiptLabels[d.receiptStatus]||receiptLabels.unverified;
 tag(label);
 $('art').alt='受付結果';
 $('stage').setAttribute('aria-label','12ページ目 受付結果 '+label);
 if(phone && !phone.matches){
  // Cover the fixed success wording on the original artwork for every status.
  $('tools').hidden=true;
  const title=document.createElement('strong');
  title.className='receiptHeading';
  title.textContent='受付結果';
  position(title,147,16,290,105);
  const panel=document.createElement('section');
  panel.className='receiptResult';
  panel.setAttribute('aria-live','polite');
  const heading=document.createElement('strong');
  heading.textContent=label;
  panel.append(heading,$('foot'));
  position(panel,151,134,548,266);
 }
 hot('トップへ戻る',231,419,329,29,()=>jump(1));
 say(number+'：'+id+'（'+detail+'）');
 const refresh=$('extra');
 refresh.hidden=false;refresh.disabled=false;refresh.textContent='予約状況を確認';
 refresh.onclick=async()=>{
  if(refresh.disabled||current!==12||version!==receiptVersion)return;
  refresh.disabled=true;refresh.textContent='確認中…';
  const active=()=>current===12&&version===receiptVersion&&id===d.receiptId&&attempt===bookingAttempt;
  try{
   const result=await window.NOAGEBooking.create().receipt(id.slice(4));
   if(!active())return;
   if(!result||result.id!==id)throw Error('unknown');
   d.receiptStatus=latestReceipt(result);
   if(attempt)attempt.result=result;
   render();
   if(d.receiptStatus!=='unverified')say($('hint').textContent+'　最新の状況を確認しました。');
  }catch{
   if(active()&&d.receiptStatus==='unverified')say('受付番号：'+id+'　通信回復後に「予約状況を確認」を押してください。再送は不要です。');else if(active())say(number+'：'+id+'　最新の状況を取得できません。表示は前回確認時のものです。時間をおいてもう一度ご確認ください。');
  }finally{
   if(version===receiptVersion){refresh.disabled=false;refresh.textContent='予約状況を確認';}
  }
 };
}
function matchBooking(p){
 const norm=v=>String(v??'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const phone=norm(p?.phone).replace(/\D/g,'');
 if(!phone||!p.date||!p.pickup||!Array.isArray(p.destinations)||!p.destinations.length)return '';
 return JSON.stringify([phone,p.date,norm(p.pickup),p.destinations.map(norm),p.pickupWindow||p.pickupTime,p.deliveryWindow||p.deliveryTime,p.deliveryStops?.map(x=>x.deadline)]);
}
const recentJobs=new Map();
function recentBookings(){
 try{
  const list=JSON.parse(sessionStorage.getItem('noage-recent66')||'[]');
  const now=Date.now();
  if(Array.isArray(list))for(const pair of list.slice(-30)){
   if(!Array.isArray(pair))continue;
   const [hash,until]=pair;
   if(typeof hash==='string'&&hash.length<=127&&Number.isSafeInteger(until)&&until>now&&until<=now+1800000)recentJobs.set(hash,until);
  }
 }catch{}
 for(const [hash,until] of recentJobs)if(until<=Date.now())recentJobs.delete(hash);
 try{if(!recentJobs.size)sessionStorage.removeItem('noage-recent66');else sessionStorage.setItem('noage-recent66',JSON.stringify([...recentJobs].slice(-30)))}catch{}
 return recentJobs;
}
async function checkRepeat(attempt){
 const k=matchBooking(attempt.payload);
 if(!k||attempt.repeatChecked)return true;
 let hash;
 try{hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(k)))).join('.');}catch{return true;}
 if(recentBookings().has(hash)&&!window.confirm('この画面で同じ電話番号・日付・経路・時間の依頼を受け付けています。別の配送として依頼しますか？'))return false;
 attempt.repeatChecked=hash;return true;
}
function finishBooking(result){
 if(bookingAttempt?.repeatChecked&&['pending','consult','approved'].includes(latestReceipt(result))){
  recentBookings().set(bookingAttempt.repeatChecked,Date.now()+1800000);
  try{sessionStorage.setItem('noage-recent66',JSON.stringify([...recentJobs].slice(-30)));}catch{}
 }
saveReceiptView(result.id);formClient?.clearQuote?.();clearReceipt();bookingAttempt.result=result;d.receiptId=result.id;d.receiptStatus=latestReceipt(result);bookingBusy=false;finalQuote=null;finalSnapshot='';jump(12);}
function checkPageBeforeSend(){
 if(!pageIssues[7]().length)return true;
 jump(7);checkPage(7);offerAgain();return false;
}
function applyAlternative(option){
 if(bookingBusy||bookingAttempt)return;
 const service=option.service;
 if(service!==d.service){d.service=service;dateState.clear();quoteClient().clearQuote?.();}
 d.date=option.date;delete d.suggestedPickup;
 if(option.pickup){d.pickupEnd=option.pickup;d.deliveryEnd=option.delivery;}
 else if(!d.pickupEnd||!d.deliveryEnd)d.pickupEnd=d.deliveryEnd='終日可能';
 dateState.delete(d.date);finalPending=null;finalQuote=null;finalSnapshot='';finalError='';
 modal.close();jump(7,false);
 say('候補を選びました。集荷とお届けの期限、最終確認の料金をご確認ください。');
}
function offerRoute(option){
 modalOpen('配送日時のご相談',root=>{
  addP(root,'申し訳ございません。ご希望の期限に間に合うコースを見つけられませんでした。まだ予約は入っていません。');
  addP(root,option.date+'　'+(option.service==='spot'?'優先配送（スポット）':'おまかせ便'));
  addP(root,'集荷 '+option.pickup+' まで ／ お届け '+option.delivery+' まで');
  if(option.service!==d.service)addP(root,'おまかせ便に変わります。基本料は980円です。');
  addP(root,'この条件でいかがでしょうか。お申し込み時に空き状況を再確認します。');
  bookBtn(root,'この条件で料金を確認',()=>applyAlternative(option),'offerApply');
  bookBtn(root,'別の日付を選ぶ',()=>{modal.close();jump(7,false);chooseDate();},'offerOther');
  bookBtn(root,'元の条件で相談する',()=>{modal.close();reviewSnapshot=snap();updateFinal();finalMessage('元のご希望で確認を依頼します。内容をご確認のうえ送信してください。');},'offerOther');
 });
}
let reviewSnapshot='';

function navigatorOffline(){return typeof navigator!=='undefined'&&navigator.onLine===false;}
async function serverBooking(){if(bookingBusy)return;if(current!==11){jump(11);return;}
 const bridge=window.NOAGEBooking,transport=bridge.create();
 if(bookingAttempt?.result){jump(12);return;}if(bookingAttempt?.recoveredKey){await recoverReceiptOnly();return;}
 if(!bookingAttempt){const bad=invalidPage();if(bad){jump(bad);checkPage(bad);if(bad===7)offerAgain();return;}

  if(!finalQuote||finalSnapshot!==snap()){await prepareFinal();return;}
  if(finalQuote.expires<=Date.now()+5000){const old=finalQuote.price;const q=await prepareFinal();if(bookingBusy||bookingAttempt||current!==11)return;if(!q||q.price!==old){if(q)finalMessage('料金が更新されました。変更後の料金をご確認のうえ送信してください。',true);return;}}
  if(!checkPageBeforeSend())return;
  try{bookingAttempt={payload:bridge.payload(d,contactExtra(),finalQuote,crypto.randomUUID()),result:null};if(reviewSnapshot===snap())bookingAttempt.payload.requestReview=true;reviewSnapshot='';}catch(e){finalMessage(e.message,true);return;}
 }
 bookingBusy=true;updateFinal();finalMessage('受付処理中です。画面を閉じないでください。');
 const attempt=bookingAttempt;
 const allowed=await checkRepeat(attempt);
 if(attempt!==bookingAttempt||!allowed){
  if(attempt===bookingAttempt)bookingAttempt=null;
  bookingBusy=false;updateFinal();finalMessage('追加の依頼は送信していません。');return;
 }
 const key=bookingAttempt.payload.idempotencyKey;
 const savedKey=rememberReceipt(key);
 if(!savedKey)finalMessage('送信中です。受付結果を復元できない場合があるため、画面を閉じたり再読み込みしたりしないでください。',true);
 try{
  finishBooking(await transport.send(bookingAttempt.payload));
 }catch(e){
   if(e?.beforeSubmit){
     clearReceipt();bookingAttempt=null;finalQuote=null;finalSnapshot='';
     finalError='依頼は送信されていません。'+(d.payment==='クレジットカード'?'お支払い方法と受付状況をご確認ください。':'通信と受付状況をご確認のうえ、もう一度お試しください。');
     return;
   }
   // A POST may already have committed. A status check must never send a new request.
   bookingAttempt={recoveredKey:key,repeatChecked:attempt.repeatChecked,result:null};
   let receipt,known=false;
   // After a lost response, only look up the original key. Never replay the booking.
   const until=Date.now()+10000;
   for(const delay of [0,650,1600]){
    if(delay){
     if(Date.now()+delay>=until||document.hidden||navigatorOffline())break;
     finalMessage('通信が不安定なため、受付結果を再確認しています。依頼は再送しません。');
     await new Promise(resolve=>setTimeout(resolve,delay));
     if(document.hidden||navigatorOffline()||Date.now()>=until)break;
    }
    if(bookingAttempt?.recoveredKey!==key) return;
    try{
     receipt=await transport.receipt(key);known=true;
     if(receipt||[400,409,429].includes(e?.status))break;
    }catch(err){if([400,401,403,429].includes(err?.status))break;}
   }
   if(receipt){finishBooking(receipt);return;}
   if(known&&e.status===409&&e.code==='ROUTE_OPTION'&&e.option){
     clearReceipt();bookingAttempt=null;bookingBusy=false;offerRoute(e.option);return;
   }
   if(known&&[400,409,429].includes(e.status)){clearReceipt();bookingAttempt=null;finalQuote=null;finalSnapshot='';if(e.status===409){dateState.delete(d.date);bookingBusy=false;jump(7);
    if(e.code==='OPTION_CHANGED'){
     finalMessage('集荷候補が変わりました。依頼は受け付けられていません。日時を選び直してください。',true);
     verifySelectedPickup();return;
    }if(checkPage(7))finalMessage(e.code==='DEADLINE_PASSED'?'受付期限を過ぎています。日時を選び直してください。':'受付状況が変わりました。日付をもう一度確認してください。',true);offerAgain();return;}finalError=e.status===429?'アクセスが集中しています。依頼は未受付です。少し待って「もう一度確認する」を押してください。':'依頼は未受付です。入力内容を確認して「もう一度確認する」を押してください。';}
 }finally{bookingBusy=false;updateFinal();}
 if(bookingAttempt&&!bookingAttempt.result)finalMessage('受付結果が不明です。「受付結果を確認する」で照会してください。依頼は再送されません。',true);
}
let permittedDrops,shipperPhone='',shipperSource='';
function submitRequest(){
 if(bookingBusy||modal.open)return;
 if(bookingAttempt||invalidPage()||!finalQuote||finalSnapshot!==snap())return confirmedRequest();
 if(navigatorOffline()){finalMessage('インターネット接続が切れています。まだ送信していません。この画面のまま、接続が戻ったらもう一度押してください。',true);return;}
 const snapshot=snap(),inputs=[];
 const needsDrop=[d,...d.extraDestinations].some(x=>(x.handover||d.handover)==='置き配');
 modalOpen(needsDrop?'置き配場所の確認':'手渡し・ご不在時の確認',root=>{
  const cash=d.payment==='現金'&&d.paymentWhen==='お届け時';
  const sender=document.createElement('input'),caption=document.createElement('label');
  caption.textContent='荷主様の電話番号（不在時・置き配前の連絡先）';
  sender.type='tel';sender.id='shipperPhone';sender.maxLength=20;sender.autocomplete='off';
  const sourceKey=JSON.stringify([d.pickup,d.pickupPhone,d.email]);
  sender.value=shipperSource===sourceKey?shipperPhone:d.pickupPhone;
  caption.append(sender);root.append(caption);
  addP(root,'初期値は集荷先の番号です。代理受け取りなどで荷主様の番号が異なる場合は、ここで変更してください。');
  if(!needsDrop)addP(root,d.payment==='現金'&&d.paymentWhen==='お届け時'?'お届け時の現金払いは手渡しです。内容を読み「確認して次へ」を押してください。':'手渡しのみならチェックは不要です。内容を読み「確認して次へ」を押してください。');
  addP(root,'ご不在による再配達は承っておりません。不在時は受取人と送り主の双方に電話します。置き配を断られた場合や安全に置けない場合は、荷主様と返送日時を調整します。返送料は事前に金額をご案内し、合意後に別途請求します。');
  if(!cash){
  addP(root,'置き配は、お届け時に荷主様と受取人の双方から電話で了承を得た場合に限ります。どちらかと連絡が取れない場合や、安全を確認できない場合は置きません。');
  addP(root,'受取人が了承した場合のみチェックし、指定場所を入力してください。手渡しでチェックがない場合、不在でも置き配しません。');
  addP(root,'指定どおりに置いた時点で引き渡しとなり、その後の盗難・紛失等は原則として補償対象外です。当店に責任がある場合を除きます。写真はお届け先ごとの完了メールに添付し、荷主様の登録アドレスへ送ります。');

  }
  if(cash&&needsDrop)addP(root,'お届け時の現金払いでは置き配を選べません。手渡しまたは別のお支払い方法をお選びください。');
  [d,...d.extraDestinations].forEach((x,i)=>{
   const required=(x.handover||d.handover)==='置き配';
   addP(root,(i+1)+'　'+(i?x.address:d.delivery)+' '+(i?x.building||'':d.deliveryBuilding||'')+' ／ '+(i?x.name:d.deliveryName));
   const check=document.createElement('input'),place=document.createElement('input'),label=document.createElement('label'),span=document.createElement('span');
   check.type='checkbox';check.disabled=cash;check.id='dropConsent'+i;
   span.textContent=(required?'置き配（必須）':'不在時のみ置き配（任意）')+'　受取人の了承を確認し、お届け時に双方が電話で了承した場合の置き配と写真のメール送付に同意します';
   label.append(check,span);place.maxLength=70;place.id='dropLocation'+i;place.placeholder='受取人の指定場所（例：玄関ドア右側）';place.setAttribute('aria-label','納品先'+(i+1)+'の指定場所');
   place.disabled=true;check.onchange=()=>{$('err').textContent='';place.disabled=!check.checked;if(!check.checked)place.value=''};
   if(!cash||required)root.append(label,place);inputs.push({required,check,place});
  });
  bookBtn(root,'確認して次へ',()=>{
   if(bookingBusy||!modal.open||snapshot!==snap())return;
   if(!phoneOK(sender.value)){$('err').textContent='荷主様の電話番号を確認してください。';sender.focus();return}
   const choices=[];
   for(const [i,{required,check,place}] of inputs.entries()){
    if(required&&!check.checked||check.checked&&(!place.value.trim()||cash)){
     const missing=check.checked?place:check;
     $('err').textContent='納品先'+(i+1)+(cash?'は手渡しに変更してください。':check.checked?'の指定場所を入力してください。':'の置き配には受取人の了承が必要です。了承がない場合は手渡しを選んでください。');
     if(!cash){missing.focus?.();missing.scrollIntoView?.({block:'center'})}return;
    }
    choices.push(check.checked?{phoneApprovalRequired:true,recipientAgreed:true,place:place.value.trim()}:null);
   }
   if(navigatorOffline()){$('err').textContent='まだ送信していません。接続が戻ったら、入力したまま「確認して次へ」を押してください。';return;}
   shipperSource=sourceKey;shipperPhone=sender.value.normalize("NFKC").trim();permittedDrops=choices;modal.close();return confirmedRequest();
  },'searchAction');
 });
}
function confirmedRequest(){
 if(bookingBusy)return;
 if(!bookingAttempt&&!invalidPage()&&finalQuote&&finalSnapshot===snap()){
  const price=finalQuote.price===null?'料金未確定':money(finalQuote.price)+'（税込）\n集荷先・各お届け先で待機15分まで無料。超過5分ごとに200円（端数切り捨て）。\n高速・駐車場は事前確認のうえ実費を加算します。';
  if(!confirm(d.date+'　'+(d.service==='spot'?'優先配送（スポット）':'おまかせ便')+'　'+price+'\n集荷先：'+d.pickup+'\nお届け先：'+d.delivery+(d.extraDestinations.length?' ほか'+d.extraDestinations.length+'か所':'')+'\n荷主様の電話番号：'+shipperPhone+'\n荷主様のメール：'+d.email+'\nご不在による再配達はできません。'+(d.payment==='現金'&&d.paymentWhen==='お届け時'?'お届け時の現金払いは手渡しのみです。':permittedDrops?.some(Boolean)?'置き配はお届け時に荷主様と受取人の双方から電話で了承を得た場合に限ります。完了メールに写真を添付します。':'手渡しのみです。不在時も置き配は行いません。')+'\nご利用条件と個人情報の取り扱いに同意して配送を依頼しますか？'))return;
 }
 return serverBooking();
}
modal.addEventListener('cancel',e=>{if(bookingBusy)e.preventDefault()});

function playOpening(waitForTap=false){
 if(bookingBusy||modal.open||document.getElementById('noa-stage')||(bookingAttempt&&!bookingAttempt.result))return;
 const stage=document.createElement('dialog');
 stage.id='noa-stage';stage.setAttribute('aria-label','ノアくんの星のおとどけ');
 stage.innerHTML='<video playsinline preload="auto" aria-label="ノアくんの星のおとどけ"></video><div class="noa-start"><button type="button" class="noa-go"><span>タップしてください</span></button><div role="status"></div></div><button type="button" class="noa-skip">スキップ <span aria-hidden="true">▶▶</span></button>';
 const film=stage.querySelector('video'),start=stage.querySelector('.noa-start'),go=stage.querySelector('.noa-go'),skip=stage.querySelector('.noa-skip'),note=stage.querySelector('[role=status]');
 film.playsInline=true;film.disablePictureInPicture=true;film.poster='movie/curtain.png?v=96';
 let gone=false,serial=0,watchdog,lite=false;
 const keys=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();finish()}};
 function finish(){
  if(gone)return;
  gone=true;serial++;clearTimeout(watchdog);
  window.removeEventListener('pagehide',finish);
  film.onended=film.onerror=film.onplaying=film.onpause=film.onwaiting=film.ontimeupdate=null;
  film.pause();film.removeAttribute('src');film.load();
  stage.close();stage.remove();
  if(current!==1&&current!==12)jump(1,false);
 }
 function prompt(label,info=''){
  if(gone)return;
  clearTimeout(watchdog);go.firstElementChild.textContent=label;note.textContent=info;start.hidden=false;
 }
 function watch(){
  clearTimeout(watchdog);
  watchdog=setTimeout(()=>{if(!gone&&!film.ended)prompt('▶　再生をやり直す','読み込みに時間がかかっています。')},8000);
 }
 function startMovie(reload=false){
  if(gone)return;
  const ticket=++serial;start.hidden=true;
  if(reload||!film.hasAttribute('src'))film.src=lite?'movie/opening-lite.mp4?v=96':'movie/opening.mp4?v=96';
  film.defaultMuted=false;film.muted=false;
  watch();
  const fail=e=>{
   if(gone||ticket!==serial)return;
   if(e.name==='NotAllowedError')prompt('タップしてください');
   else if(!lite){lite=true;startMovie(true)}
   else prompt('▶　再試行','通信状況を確認してください。');
  };
  try{film.play()?.catch(fail)}catch(e){fail(e)}
 }
 film.onplaying=()=>{start.hidden=true;watch()};
 film.ontimeupdate=()=>{if(!film.paused&&!film.ended)watch()};
 film.onwaiting=watch;
 film.onpause=()=>{if(!film.ended&&!gone&&!film.error)prompt('▶　続きを再生')};
 film.onerror=()=>{if(gone)return;if(!lite){lite=true;startMovie(true)}else prompt('▶　再試行','動画を読み込めませんでした。')};
 film.onended=finish;skip.onclick=finish;
 go.onclick=()=>{if(start.hidden)return;const reload=!!film.error||go.textContent.includes('やり直す');if(reload)lite=!lite;startMovie(reload)};
 stage.oncancel=e=>{e.preventDefault();finish()};
 stage.addEventListener('keydown',keys);stage.addEventListener('wheel',e=>e.stopPropagation());
 for(const e of ['touchstart','touchmove','touchend','pointerdown','pointerup'])stage.addEventListener(e,x=>x.stopPropagation());
 document.body.append(stage);stage.showModal();skip.blur();
 window.addEventListener('pagehide',finish,{once:true});if(waitForTap!==true)startMovie();
}
function openCatalog(){if(bookingBusy||bookingAttempt&&!bookingAttempt.result)return;modalOpen('ご案内一覧',root=>{addP(root,'配送依頼はトップのボタンから開始してください。');const g=document.createElement('div');g.className='catalog';titles.forEach((t,i)=>{if(i===11&&!d.receiptId)return;const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>{modal.close();jump(i+1)};g.append(b)});root.append(g)});}
function contactLinks(root){const g=document.createElement('div');g.className='linkrow';for(const [text,href] of [['048-947-5253','tel:0489475253'],['080-7084-1677','tel:08070841677'],['公式LINE','https://line.me/R/ti/p/@875pekhu']]){const a=document.createElement('a');a.textContent=text;a.href=href;a.rel='noopener noreferrer';g.append(a)}root.append(g);}
function contact(spot=false){spot=spot===true;modalOpen(spot?'優先配送（スポット）のご相談':'お問い合わせ',root=>{if(spot){addP(root,'優先・混載：基本1,480円＋120円/km（税込）。高速道路・駐車場は別途実費。');if(d.km!=='')addP(root,'走行距離 '+d.km+'km／概算 '+quote(d.km,'spot'));addP(root,'混載の中で可能な範囲で優先します。貸切・直送・時刻保証はありません。空き状況と既存予約を確認してから確定します。');if(!estimateOnly)bookBtn(root,'優先配送（スポット）をWebで仮受付する',()=>{modal.close();start('spot')},'searchAction');}addP(root,'電話受付 7:00〜21:00／公式LINE');contactLinks(root);addP(root,'急ぎの配送はお電話でご相談ください。')});}
let receptionCache=null,receptionPending=false;
let receptionTimer;
function planReceptionChange(){
 clearTimeout(receptionTimer);
 const today=dateJP(),now=Date.now(),cutoff=Date.parse(today+'T15:50:00+09:00');
 const next=now<cutoff?cutoff:Date.parse(today+'T00:00:00+09:00')+86400000;
 receptionTimer=setTimeout(()=>{if(current===1&&!document.hidden)refreshReception()},Math.max(50,next-now+25));
}
function updateReception(){
 const el=$('todayReception');if(!el||current!==1)return;
 const status=estimateOnly?{bookingEnabled:false}:receptionCache?.day===dateJP()?receptionCache.value:null;
 if(status?.bookingEnabled&&Date.now()>=Date.parse(dateJP()+'T15:50:00+09:00')){
  el.className='todayReception stop';el.textContent='× 本日の集荷受付は終了';return;
 }
 const info=!status?['checking','受付状況を確認中…']:status.error?['checking','受付状況を確認できません']:!status.bookingEnabled?['consult','電話・LINEで受付']:status.state==='○'?['open','○ 即時確定（条件による）']:status.state==='△'?['consult','空き状況を確認して受付']:['stop','本日分は受付終了'];
 el.className='todayReception '+info[0];el.textContent=info[1];
}
function refreshReception(forEntry=false){
 if(current!==1&&!forEntry)return;
 updateReception();
 if(estimateOnly)return Promise.resolve();
 if(current===1)planReceptionChange();
 if(receptionPending)return receptionPending;
 const age=receptionCache?.day===dateJP()?Date.now()-receptionCache.at:Infinity;
 if(age>=0&&age<30000)return Promise.resolve();
 const day=dateJP();
 receptionPending=Promise.resolve().then(()=>window.NOAGEBooking.create().reception(day))
  .then(value=>{if(typeof value?.bookingEnabled!=='boolean')throw Error();receptionCache={day,at:Date.now(),value}})
  .catch(()=>{receptionCache={day,at:Date.now(),value:{error:true}}})
  .finally(()=>{receptionPending=false;if(day!==dateJP()){receptionCache=null;return refreshReception(true)}updateReception()});
 return receptionPending;
}
let onlineAvailable=false,onlineCheckedAt=0,onlineChecking=false;
async function refreshOnline(){if(onlineChecking||Date.now()-onlineCheckedAt<30000)return;onlineChecking=true;let enabled=false;try{enabled=await window.NOAGEBooking.create().paymentAvailability();}catch{}onlineChecking=false;onlineCheckedAt=Date.now();const changed=onlineAvailable!==enabled;onlineAvailable=enabled;if(changed&&current===10)render();}
// Reflow the same controls, so booking, consent and quote state stay with the P31 controller.
const phone=window.matchMedia?.('(max-width: 560px), (orientation: portrait) and (max-width: 1100px)');
let lastPhonePage=0;
phone?.addEventListener?.('change',()=>{
 const checking=current===12&&$('extra').disabled;
 render();
 if(checking)$('extra').click();
});
function resetLayout(n){
 if(!phone)return;
 $('viewport').before($('earlyBookingNotice'));
 $('modal').before($('foot'));
 document.body.classList.toggle('phone',phone.matches);
 $('next').hidden=phone.matches&&n===11;
 if(!phone.matches)lastPhonePage=0;
}
function phonePage(n){
 if(!phone?.matches)return;
 const all=Array.from(layer.children);
 const one=c=>all.find(e=>e.classList.contains(c));
 const byKey=k=>all.filter(e=>e.dataset.field===k);
 const action=t=>all.find(e=>e.classList.contains('hot')&&e.textContent===t);
 const make=(tag,cls='',txt='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e};
 const add=(...els)=>layer.append(...els);
 const row=(...els)=>{const r=make('div','mRow');r.append(...els);return r};
 const title=t=>add(make('h2','mLabel',t));
 const note=t=>add(make('p','mNote',t));
 const info=(t,s)=>{const a=make('section','mInfo');a.append(make('h2','',t),make('p','',s));add(a)};
 const group=(k,label=labels[k])=>{title(label);add(...byKey(k))};
 const reviewLabel=(text,page)=>{
   if(bookingAttempt){title(text);return}
   const h=make('div','mReview'),b=make('button','mEdit','変更');
   b.type='button';b.setAttribute('aria-label',text+'を変更');b.onclick=()=>editFromReview(page,text);
   h.append(make('h2','mLabel',text),b);add(h);
 };
 const primary=(e,cls='mOrder')=>{e.classList.add(cls);return e};
 const crop=(x,y,w,h)=>{const frame=make('div','mCrop'),img=make('img');img.alt='';img.src=source(n);
 frame.style.aspectRatio=w+' / '+h;Object.assign(img.style,{width:70400/w+'%',left:-x*100/w+'%',top:-y*100/h+'%'});frame.append(img);return frame};
 const spot=d.service==='spot';
 const send=$('finalSend'),total=$('finalAmount'),reception=$('todayReception');
 for(const el of all)if(!el.classList.contains('serviceTitle'))el.style.cssText='';
 layer.replaceChildren();
 if(n===1){
  const hero=crop(0,0,704,126);hero.classList.add('mBanner');hero.append(one('serviceTitle'));add(hero);
  const offer=make('div','mOffer'),copy=make('div');
  copy.append(make('h1','','おまかせ便'),make('strong','','980円 ＋ 120円/km'),make('span','','基本料金 ＋ 走行距離（税込）'),make('p','','当日・事前予約に対応。受付状況は下記をご確認ください。'));
  offer.append(crop(23,150,114,275),copy);add(offer);
  const state=row(make('strong','','本日の集荷'),reception);state.classList.add('mState');add(state);
  add(primary(action('配送を依頼する')),primary(action('料金を確認する'),'mFare'),one('spotStrip'),$('earlyBookingNotice'));
  say(''); 
 }else{
  const head=make('div','mHead'),text=make('div');
  text.append(make('span','',n>=4&&n<=11?(spot?'優先配送（スポット）':'おまかせ便')+'　'+(n-3)+' / 8':'NOAGE　軽貨物配送サービス'),make('h1','',n===18?'ご利用の流れ':n===12?'受付結果':titles[n-1]));
  const [y,h]=[[0,0],[178,218],[195,177],[178,228],[181,204],[190,188],[180,205],[180,202],[190,196],[172,216],[177,216],[151,231],[221,171],[226,160],[221,170],[223,165],[224,162],[224,166]][n-1];
  head.append(crop(18,y,119,h),text);add(head);
 }
 switch(n){
 case 2:
  info('安さの理由','ご予約をもとに配送ルートを組み、複数のお荷物を一緒に運んで移動の無駄を減らします。');
  info('お荷物1個から承ります','法人・個人を問わず、受付からお届けまで自社便で対応します。');
  info('ゆとりのある積載','荷物を詰め込みすぎず、丁寧に運びます。お届け時には写真で記録を残します。');
  info('早めの集荷・お届けをご希望の方へ','集荷・受け取りが可能な期限を早めに設定してください。');break;
 case 3:
  info('集荷したその日にお届け','お預かりした荷物をその日のうちにお届けします。急ぎの配送は空き状況に応じてご相談ください。');
  info('手渡しを基本に','お荷物の状態に配慮して運びます。置き配にも対応しております。');
  info('予約制中心でスムーズ','事前予約を中心に、効率よく配送いたします。当日のご依頼もお気軽にご相談ください。');break;
 case 4:
  add($('earlyBookingNotice'));
  info('ご予約と時間指定',spot?'混載の中で可能な範囲で優先します。貸切・直送・時刻保証はありません。集荷・お届けの期限をご指定ください。':'当日・事前予約に対応します。短い時間帯の指定はできません。集荷・受け取りが可能な期限をお知らせください。');
  info('お運びできるもの','常温で運べる食品・書類・備品・日用品など。外装が汚れているお荷物や、液漏れなどでほかのお荷物を汚すおそれがあるものはお預かりできません。危険物、法令で禁止されているもの、温度管理が必要なものはお受けできません。');
  info('ご不在による再配達はできません','手渡しの場合は当日受け取れることをご確認ください。不在時は受取人と送り主に電話します。');
  info('梱包とお受け渡し','破損や水漏れを防げるよう梱包してください。手渡しが基本です。置き配はお届け時に荷主様と受取人の双方から電話で了承を得た場合に限ります。安全な指定場所に置き、完了メールに写真を添付します。送信前に指定場所を登録します。');break;
 case 5:
  for(const k of ['pickup','delivery']){
   title(k==='pickup'?'集荷先':'お届け先');
   for(const [suffix,label] of [['','住所・施設名を検索'],['Building','建物名・部屋番号（任意）'],['Name',k==='pickup'?'ご担当者名':'受け取る方のお名前'],['Phone','電話番号']]){
    const b=byKey(k+suffix)[0];if(!suffix&&!d[k])b.textContent='住所・施設名を検索';
    add(make('div','mCaption',label),b);
   }
  }break;
 case 6:
  add(one('quoteHero'));info('料金について','複数のお届け先でも基本料は1回分です。全区間の合計距離で計算し、距離料金は1円未満を四捨五入します。高速・駐車場は事前確認のうえ実費を加算します。');
  info('待機料金','各場所で15分まで無料。超過5分ごとに200円で、5分未満の端数は切り捨てます。');
  info('キャンセル','仮受付中・集荷前日まで・荷主様に責任のない場合は無料です。予約確定後、集荷当日（出発前から集荷直前まで）に荷主様のご都合で中止する場合は、引受書の運賃・料金等の50％、基本料金（おまかせ便980円、優先配送（スポット）1,480円）、回収できない実費のうち最も低い金額が上限です。実費がなければ無料です。集荷後の精算などはご利用条件をご覧ください。');break;
 case 7:
  group('date');if(d.suggestedPickup)note('集荷候補 '+d.suggestedPickup+(spot?'':'以降')+'（仮受付）');group('pickupEnd',spot?'集荷期限':labels.pickupEnd);group('deliveryEnd',spot?'お届け期限':labels.deliveryEnd);
  if(!spot)note('初回集荷は9時半頃から。集荷期限は10〜16時、受取期限は10〜17時です。当日分は15時50分で受付を終了します。');break;
 case 8:{
  note('外装が汚れているお荷物や、液漏れなどでほかのお荷物を汚すおそれがあるものはお預かりできません。');title('お荷物の個数');const minus=action('個数を減らす'),plus=action('個数を増やす');minus.textContent='−';plus.textContent='＋';add(row(minus,...byKey('count'),plus));
  title('お荷物の種類（複数選択可）');add(row(...byKey('types')));if(d.types.includes('その他'))group('other');
  title('サイズ（各辺の最大値・cm）');add(row(...['length','width','height'].map(k=>{const col=make('div','mSize',labels[k].split('（')[0]);col.append(...byKey(k));return col})));
  group('weight');group('care','取り扱いの注意事項（任意）');break}
 case 9:
  title('受け渡し方法');add(row(...byKey('handover')));note('置き配はお届け時に荷主様と受取人の双方から電話で了承を得た場合に限ります。安全な指定場所に置き、完了メールに写真を添付します。送信前に指定場所を登録します。');group('notes');note('搬入口・駐車場所・受け渡し場所などをご記入ください。');break;
 case 10:
  for(const [i,b] of byKey('payment').entries()){
   add(b);if(i<2&&b.classList.contains('on')){title('お支払いのタイミング');add(...byKey('paymentWhen').filter(el=>el.dataset.paymentFor===d.payment))}
   if(i===2)note('配送後7日以内にご入金ください。配送翌日から土日祝を含めて数えます。手数料はお客様負担です。');
   
  }break;
 case 11:
  all.filter(el=>el.classList.contains('field')&&el!==total).forEach((el,i)=>{reviewLabel(['集荷先','お届け先','ご希望の日時','お荷物','受け渡し','お支払い'][i],[5,5,7,8,9,10][i]);add(el)});
  reviewLabel('概算配送料金',6);add(total);send.removeAttribute('aria-label');break;
 case 12:case 13:add(one('badge'));break;
 case 14:
  note('両便とも混載です。優先配送は可能な範囲で優先し、到着時刻の保証はありません。');
  note('集荷先とお届け先の住所・施設名で概算を確認できます。検索語と住所はGoogle Mapsに送信されます。');
  group('pickup','集荷先');group('delivery','お届け先');add(one('simAmount'),one('spotStrip'),one('feeNote'),primary(one('omakaseRequest')));break;
 case 15:
  info('当日でも依頼できますか？','Web受付中は両便とも当日の空き状況に応じて承ります。Web受付停止中も電話・公式LINEでご依頼いただけます。');
  info('時間指定はできますか？','両便とも集荷と配達の期限を確認します。時刻の指定や到着時刻の保証はできません。');
  info('冷蔵・冷凍品は運べますか？','常温で運べるお荷物のみ承ります。');
  info('支払い方法は？','現金は集荷時またはお届け時、銀行振込は配送完了後7日以内（土日祝を含む）です。予約時にカードを選べる場合は配送後にSquareのリンクからお支払いください。');
  info('不在時は再配達できますか？','再配達は承っておりません。荷主様と受取人の双方から電話で了承を得られた場合のみ、安全な指定場所に置き、完了メールに写真を添付します。置けない場合は荷主様と返送日時を調整し、事前に合意した返送料を別途請求します。');
  info('キャンセル料は？','仮受付中・集荷前日まで・荷主様に責任のない場合は無料です。予約確定後、集荷当日（出発前から集荷直前まで）に荷主様のご都合で中止する場合は、引受書の運賃・料金等の50％、基本料金（おまかせ便980円、優先配送（スポット）1,480円）、回収できない実費のうち最も低い金額が上限です。実費がなければ無料です。集荷後の精算などはご利用条件をご覧ください。');break;
 case 16:
  info('電話受付　7:00〜21:00','048-947-5253　／　直通 080-7084-1677');add(primary(action('電話・公式LINE'),'mGo'));
  info('集荷エリア','東京23区、草加市、越谷市、三郷市、八潮市、川口市');info('お届けエリア','関東圏。遠方は個別にご相談ください。');break;
 case 17:
  info('屋号','NOAGE（ノアージュ）／ 埼玉県草加市');
  info('名前の由来','ノアの箱舟をイメージして、大切なお荷物を大切に運ぶという想いを込めました。');
  info('事業内容','軽貨物配送サービス。おまかせ便のほか、急ぎの配送もご相談ください。');break;
 case 18:
  ['配送依頼｜必要な情報を入力します。','予約確定｜確定のご連絡をお待ちください。','集荷｜お荷物をお預かりします。','配達｜お届け先へ向かいます。','お届け完了｜配達完了をご報告します。'].forEach((v,i)=>{const [a,b]=v.split('｜');info((i+1)+'　'+a,b)});say('集荷したその日にお届け。配送状況は専用URLから確認できます。');break;
 }
 add($('foot'));
 const forward=n===11?send:n===1?one('homeArrow'):action('トップへ戻る')||action('次へ進む');
 if(n===1){forward.textContent='サービスのご案内へ　→';forward.setAttribute('aria-label','サービスのご案内へ');}
 if(n===13){const b=make('button','','トップへ戻る');b.onclick=()=>jump(1);add(primary(b,'mGo'))}
 if(forward&&reviewEdit===n){
   const caption=n===5&&pageIssues[6]().length?'配送料金を確認する':'確認画面に戻る';
   forward.textContent=caption;forward.setAttribute('aria-label',caption);
 }
 if(forward)add(primary(forward,n===11?'mOrder':'mGo'));
 if(!reviewEdit&&action('戻る'))add(action('戻る'));
 const links=row(...['よくあるご質問','お問い合わせ','オープニング'].map(action));links.classList.add('mLinks');add(links);
 if(lastPhonePage!==n){window.scrollTo(0,0);lastPhonePage=n}
}

function render(){resetLayout(current);const n=current,art=$('art');
document.body.style.setProperty('--scene','url("'+source(n)+'")');
$('foot').classList.remove('expanded');
$('tools').textContent=n===5?'メール・追加先':n===11?'ご利用条件':n===10?'お支払い詳細':'補足・操作';
$('tools').hidden=![1,4,5,6,7,8,9,10,11,12,14,16].includes(n);
$('earlyBookingNotice').hidden=![1,4].includes(n);$('policyLinks').hidden=![1,4,6,11,15,16].includes(n);{const link=$('policyLinks').querySelector('a');if(link)link.hash=(n===6||n===15)?'cancel':'terms';}if(art.getAttribute('src')!==source(n)){
 // Hide the previous illustration until the new page has loaded.
 art.style.visibility='hidden';
 art.onload=()=>{if(art.complete&&art.naturalWidth&&art.getAttribute('src')===source(current))art.style.visibility='visible'};
 art.src=source(n);
 if(art.complete&&art.naturalWidth)art.onload();
}
art.alt=titles[n-1];$('stage').setAttribute('aria-label',`${n}ページ目 ${titles[n-1]}`);$('counter').textContent=`${n} / 18`;$('prev').disabled=n===1&&!history.length;$('next').textContent=n===11?'確認・送信':([12,13,18].includes(n)?'トップ':'→');layer.replaceChildren();$('extra').hidden=true;$('addDestination').hidden=true;$('quickInputs').replaceChildren();$('quickInputs').hidden=true;say(n===1?'左右スワイプ・矢印で案内。配送依頼は注意事項へ直接進みます。':'');
// Footer buttons align with the original artwork; top and result pages have no painted arrows.
if(n===1){const reception=document.createElement('div');reception.id='todayReception';reception.setAttribute('role','status');position(reception,386,337,277,30);updateReception();refreshReception();const title=document.createElement('div');title.className='serviceTitle';title.innerHTML='<span>軽貨物配送サービス</span><strong>ノアージュ</strong>';position(title,158,17,263,62);hot('配送を依頼する',142,375,263,58,start);hot('料金を確認する',406,375,269,58,()=>jump(14));const spot=button('優先配送（スポット） 1,480円＋120円/km（税込）｜ご相談',151,299,513,29,()=>contact(true),{visible:true});spot.classList.add('spotStrip');hot('よくあるご質問',39,445,190,47,()=>jump(15));hot('お問い合わせ',235,445,192,47,()=>jump(16));hot('オープニング',434,445,186,47,playOpening);const arrow=button('次へ進む',622,446,78,78,()=>jump(2),{visible:true});arrow.className='homeArrow';arrow.innerHTML='<span aria-hidden="true">➜</span><strong>次へ進む</strong>';}
else if([12,13,18].includes(n)){hot('よくあるご質問',40,447,190,44,()=>jump(15));hot('お問い合わせ',238,447,190,44,()=>jump(16));hot('オープニング',440,447,180,44,playOpening);}
else{hot('戻る',0,438,90,90,back);hot('よくあるご質問',91,446,164,47,()=>jump(15));hot('お問い合わせ',259,446,170,47,()=>jump(16));hot('オープニング',432,446,174,47,playOpening);if(n!==11)hot('次へ進む',613,438,91,90,next);}
if(!phone?.matches){
 if(n===1)feeNote('当日・事前予約に対応　受付状況は下記へ',146,192,508,48);
 if(n===2)feeNote('複数のご依頼をまとめて、移動の無駄を減らします。',162,162,154,48);
 if(n===3){
  const copy=document.createElement('div');
  copy.style.cssText='position:absolute;inset:0;pointer-events:none';
  copy.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 900 675" style="display:block" font-family="'Hiragino Sans','Noto Sans CJK JP',sans-serif" font-weight="700" font-size="16" fill="#070949">
   <defs><linearGradient id="cardSky"><stop stop-color="#d9f4fd"/><stop offset=".36" stop-color="#e8f8fd"/><stop offset=".65" stop-color="#e8f7fe"/><stop offset="1" stop-color="#cef3fe"/></linearGradient>
   <linearGradient id="cardShade" x2="0" y2="1"><stop stop-color="#74dafa" stop-opacity="0"/><stop offset="1" stop-color="#74dafa" stop-opacity=".21"/></linearGradient>
   <linearGradient id="dropSky"><stop stop-color="#cff1fe"/><stop offset=".5" stop-color="#e0f6fb"/><stop offset="1" stop-color="#dff6fc"/></linearGradient></defs>
   <rect x="240" y="363" width="329" height="21" fill="url(#dropSky)"/>
   <text x="244" y="379">置き配にも対応しております。</text>
   <rect x="237" y="453" width="496" height="41" fill="url(#cardSky)"/>
   <rect x="237" y="453" width="496" height="41" fill="url(#cardShade)"/>
   <text x="244" y="469">事前予約を中心に、効率よく配送いたします。</text>
   <text x="244" y="490">当日のご依頼もお気軽にご相談ください。</text>
  </svg>`;
  layer.append(copy);
 }
 if(n===4&&d.service!=='spot')feeNote('当日・事前予約ともに、空き状況を確認します。',161,163,229,48);
 if(n===15)feeNote('現金・振込（配送後7日以内）・カード（選択時のみ）',160,344,512,26);
}
if(n===4){if(d.service==='spot'){feeNote('混載で可能な範囲で優先。時刻保証はありません。',162,164,225,44);feeNote('集荷期限・お届け期限を入力。時間指定はできません。',415,160,188,54);}say('注意事項をご確認のうえ「次へ進む」を押してください。高速道路・駐車場料金は別途実費請求です。');}
if(n===5){$('quickInputs').hidden=false;quickInput('email','email','荷主様のメール（必須）');[['pickup',303,159,243,18],['pickupBuilding',303,186,328,18],['pickupName',303,213,328,18],['pickupPhone',303,240,328,18],['delivery',303,315,243,18],['deliveryBuilding',303,342,328,18],['deliveryName',303,369,328,18],['deliveryPhone',303,399,328,18]].forEach(a=>field(...a));for(const [k,y] of [['pickup',157],['delivery',313]]){const label=document.createElement('span');label.textContent='住所・施設名';label.className='placeLabel';position(label,155,y,141,23);const search=button('施設・住所検索',587,y,89,23,()=>addressSearch(k),{visible:true});search.className='placeSearch';}say('住所・施設名を押して検索。検索語と料金計算用の住所はGoogle Mapsへ送信されます。');const extra=$('extra');extra.hidden=false;extra.textContent='入力履歴・保存';extra.onclick=bookHome;extraDestinationButton();}
if(n===6){
 const hasQuote=d.km!==''&&!routeBusy;
 if(!phone?.matches)feeNote('前日まで無料。当日は規約参照',272,341,286,55);
 feeNote('高速道路・駐車場料金は別途実費請求',277,224,277,48);
 const amount=routeBusy?'走行距離を取得中…':!hasQuote?(routeError?'再計算・電話相談':'概算料金を計算する'):money((d.service==='spot'?1480:980)+Math.round(Number(d.km)*120));
 const b=button(amount,155,145,516,67,distanceDialog,{visible:true,price:true,key:'km'});b.classList.add('routePrice','quoteHero');if(!hasQuote)b.classList.add('quoteHeroText');b.replaceChildren();
 const top=document.createElement('span');top.className='quoteHeroTop';top.textContent=(d.service==='spot'?'優先配送（スポット）':'おまかせ便')+'の概算配送料金'+(hasQuote?'　｜　走行距離 '+d.km+'km':'');
 const middle=document.createElement('span');middle.className='quoteHeroMiddle';const num=document.createElement('strong');num.textContent=amount;middle.append(num);if(hasQuote){const tax=document.createElement('span');tax.textContent='（税込）';middle.append(tax);}
 const bottom=document.createElement('span');bottom.className='quoteHeroFormula';bottom.textContent='基本料金'+(d.service==='spot'?'1,480':'980')+'円 ＋ 1kmあたり120円（税込）';b.append(top,middle,bottom);
 b.setAttribute('aria-label',`${top.textContent} ${amount}${hasQuote?'（税込）':''} ${bottom.textContent} 距離・料金を確認`);
 say(routeBusy?'走行距離を取得しています。':hasQuote?(d.kmSource||'走行距離に基づく概算です。')+'。 金額欄を押すと距離・料金の詳細を確認できます。':routeError||'集荷先・お届け先から走行距離を計算します。');
}
if(n===7){if(d.suggestedPickup)say('集荷候補 '+d.suggestedPickup+(d.service==='spot'?'':'以降')+'（仮受付）');field('date',186,172,371,41,'年／月／日を選択');if(d.service==='spot'){feeNote('優先配送（スポット）：集荷期限',158,228,410,28);feeNote('お届け期限',158,314,410,28);field('pickupEnd',165,263,408,36,'集荷期限を選択（09:40〜16:00）');field('deliveryEnd',165,348,408,36,'お届け期限を選択（17:00まで）');say('両方の期限に間に合うか確認します。');}else for(const [k,y] of [['pickupEnd',263],['deliveryEnd',348]]){choice(k,'終日可能',166,y,167,36);const b=button(d[k]==='終日可能'?'□ 時間を選択':'✓ '+d[k]+'まで',343,y,230,36,()=>edit(k),{visible:true,selected:d[k]!=='終日可能',key:k});b.classList.add('choice');}}
if(n===8){say('サイズは各辺の最大値、重量は全箱の合計です。');if(d.extraDestinations.length)say('各辺は最大値、重さ・個数は合計です。追加先 '+extraCount()+'個／1番目 '+Math.max(0,d.count-extraCount())+'個。');hot('個数を減らす',397,132,37,38,()=>{d.count=Math.max(1,d.count-1);render()});field('count',439,136,70,31);hot('個数を増やす',515,132,40,38,()=>{d.count++;render()});for(const [v,x] of [['箱',405],['袋',495],['その他',584]]){const b=button((d.types.includes(v)?'✓ ':'□ ')+v,x,186,85,34,()=>{d.types=d.types.includes(v)?d.types.filter(t=>t!==v):[...d.types,v];render()},{visible:true,selected:d.types.includes(v),key:'types'});b.classList.add('choice');b.setAttribute('aria-pressed',String(d.types.includes(v)))}field('length',395,236,50,26,'cm');field('width',495,236,48,26,'cm');field('height',594,236,49,26,'cm');field('weight',395,286,90,27,'kg');field('care',375,338,304,38,'例：われもの・天地無用');field('other',232,397,387,24,'その他を選択した場合に入力');}
if(n===9){choice('handover','手渡し',400,140,132,38);choice('handover','置き配',539,140,141,38);const panel=document.createElement('div');panel.className='optionalRow';panel.style.flexDirection='column';panel.style.justifyContent='flex-start';panel.style.paddingTop='2%';panel.innerHTML='<strong>配送時の注意事項（任意）</strong><span>搬入口・駐車場所・受け渡し場所など</span>';position(panel,144,194,545,193);field('notes',161,278,509,87,'タップして入力');}
if(n===10){refreshOnline();if(d.payment==='クレジットカード'&&(!onlineAvailable||d.paymentWhen!=='オンライン決済')){d.payment='';d.paymentWhen='';}choice('payment','現金',155,174,246,23);const card=choice('payment','クレジットカード',421,174,246,74);if(onlineAvailable){
 card.textContent=(d.payment==='クレジットカード'?'✓ ':'□ ')+'カード（配送後・Square）';
 card.onclick=()=>{d.payment='クレジットカード';d.paymentWhen='オンライン決済';render()};
}else{card.textContent='クレジットカード決済は現在準備中です。';card.disabled=true;card.onclick=null;card.setAttribute('aria-label',card.textContent);card.setAttribute('aria-disabled','true');}for(const [v,x,y,pay] of [['集荷時',162,199,'現金'],['お届け時',162,226,'現金']]){const b=button(v==='オンライン決済'&&!onlineAvailable?'オンライン決済（準備中）':(d.payment===pay&&d.paymentWhen===v?'✓ ':'□ ')+v,x,y,237,22,()=>{d.payment=pay;d.paymentWhen=v;render()},{visible:true,selected:d.payment===pay&&d.paymentWhen===v,key:'paymentWhen'});b.classList.add('choice');b.dataset.paymentFor=pay;if(v==='オンライン決済'&&!onlineAvailable)b.disabled=true;};const panel=document.createElement('div');panel.className='optionalRow';panel.style.justifyContent='center';panel.style.alignItems='flex-end';panel.style.paddingBottom='2%';panel.innerHTML='<span>配送後7日以内にご入金ください。<br>配送翌日から土日祝を含めて数えます。法人・個人共通です。</span>';position(panel,147,255,535,127);choice('payment','銀行振込',158,263,511,48);if(d.paymentWhen==='オンライン決済')say('お届け完了後、確定金額のSquare決済リンクをご案内します。');}
if(n===11){const rows=[`${d.pickup||'未入力'} ${d.pickupBuilding} ${d.pickupName} ${d.pickupPhone}`,`${d.delivery||'未入力'} ${d.deliveryBuilding} ${d.deliveryName} ${d.deliveryPhone}${d.extraDestinations.length?' ＋'+d.extraDestinations.length+'か所':''}`,`${d.date||'未入力'}${d.suggestedPickup?' 集荷候補 '+d.suggestedPickup+(d.service==='spot'?'':'以降')+'（仮受付）':''}／${d.pickupEnd}／${d.deliveryEnd}`,`${d.count}個 ${d.types.join('・')} ${d.length}×${d.width}×${d.height}cm ${d.weight}kg`,`${d.handover||'未選択'} ${d.parking} ${d.notes}`,`${d.payment||'未選択'} ${d.paymentWhen}`];rows.forEach((v,i)=>{const b=button(v,282,138+i*35,391,27,details,{visible:true});b.title=v});const a=button(quote(d.km),331,350,343,29,d.km===''?()=>jump(6):comparePlans,{visible:true,price:true});a.id='finalAmount';const b=button('予約内容を送信',164,392,495,42,submitRequest,{visible:true});b.id='finalSend';b.className='finalSend';updateFinal();if(!bookingAttempt&&!invalidPage()&&(!finalQuote||finalSnapshot!==snap()))prepareFinal();}
if(n===12)receiptPanel();
if(n===13){tag('配送状況は専用URLで確認');say('配送状況は、NOAGEからお知らせする専用URLでご確認ください。');}
if(n===14){
 extraDestinationButton();
 const heading=document.createElement('div');heading.className='simHeading';heading.textContent='住所・施設名から配送料金を自動計算';position(heading,155,145,521,32);
 const panel=document.createElement('div');panel.className='simPanel';position(panel,155,183,521,59);
 for(const [k,label,y] of [['pickup','集荷先',187],['delivery','お届け先',215]]){const l=document.createElement('span');l.className='placeLabel';l.textContent=label;position(l,160,y,94,24);const b=field(k,258,y,321,24,'住所・施設名を入力');b.title=d[k];const search=button('検索',584,y,87,24,()=>addressSearch(k),{visible:true});search.className='placeSearch';}
 const ready=!!d.pickup&&!!d.delivery, has=d.km!==''&&!routeBusy, amount=routeBusy?'走行距離を取得中…':has?quote(d.km,'omakase'):ready?'再計算する':'集荷先・お届け先を入力';
 const b=button(amount,155,245,521,51,()=>{if(!d.pickup)addressSearch('pickup');else if(!d.delivery)addressSearch('delivery');else if(has)distanceDialog();else autoDistance(true)},{visible:true,price:true});b.classList.add('simAmount');b.replaceChildren();const a=document.createElement('strong');a.textContent=has?'おまかせ便 '+amount:amount;const line=document.createElement('span');line.textContent=has?'走行距離 '+d.km+'km ／ Google Maps 概算':ready?'一般道優先の概算':'名前・電話番号の入力は不要です';b.append(a,line);
 const spot=button(has?'優先配送（スポット） '+quote(d.km,'spot')+'｜相談する':'優先配送（スポット） 1,480円＋120円/km｜相談する',157,333,517,33,()=>contact(true),{visible:true});spot.classList.add('spotStrip');
 feeNote('おまかせ便 980円＋120円/km（税込）／高速道路・駐車場は別途実費',157,366,517,19);
 const request=button(estimateOnly?'配送のご相談はこちら':'おまかせ便を依頼する',246,407,338,25,estimateOnly?()=>contact(false):start,{visible:true});request.classList.add('omakaseRequest');say(routeError|| (routeBusy?'走行距離を取得しています。':'両便とも混載です。優先配送は可能な範囲で優先し、到着時刻の保証はありません。'));
}
if(n===15){feeNote('仮受付中・前日まで無料。当日の条件はご利用条件へ',162,403,510,23);feeNote('両便とも集荷と配達の期限を確認します。時刻保証はありません。',161,230,511,22);}
if(n===16){hot('電話・公式LINE',152,147,526,119,contact);say('電話・公式LINEの案内をタップすると連絡先を確認できます。');}
if(n===17&&!phone?.matches){
  for(const [style,label,x,y,w,h] of [
    ['heading','事業案内・名称の由来',158,36,259,38],
    ['caption','屋号',199,152,435,21],
    ['brand','NOAGE（ノアージュ）',160,177,510,31]]){
    const item=document.createElement('div');item.className='operatorText '+style;item.textContent=label;position(item,x,y,w,h);
  }
}
if(n===18){hot('トップへ戻る',231,416,329,33,()=>jump(1));say('配送依頼からお届け完了までの流れです。');}
phonePage(n);
const nextButton=$('next');
if(n===6&&routeBusy){nextButton.disabled=true;nextButton.dataset.waitingDistance='yes';}
else if(nextButton.dataset.waitingDistance){delete nextButton.dataset.waitingDistance;nextButton.disabled=false;}
if(n===7&&omakaseExpired().includes('extraDestinations')){
 const btn=$('addDestination');btn.hidden=false;btn.textContent='追加納品先の受取期限を変更';btn.onclick=editLateStops;
}
showValidation(n);fit();
if(!phone?.matches && !document.body.classList.contains('wide') && [12].includes(n))$('foot').classList.add('expanded');}
$('home').onclick=()=>jump(1);$('prev').onclick=back;$('next').onclick=next;$('catalog').onclick=openCatalog;
$('tools').onclick=()=>$('foot').classList.toggle('expanded');
$('fold').onclick=()=>$('foot').classList.remove('expanded');

window.setInterval?.(verifySelectedPickup,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)verifySelectedPickup()});
window.addEventListener('resize',fit);window.addEventListener('focus',()=>refreshReception());document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshReception()});window.setInterval?.(()=>{if(!document.hidden)refreshReception()},60000);if('ResizeObserver'in window)new ResizeObserver(fit).observe($('viewport'));
if(window.visualViewport)window.visualViewport.addEventListener('resize',()=>{if(modal.open){modal.style.maxHeight=Math.max(120,window.visualViewport.height-16)+'px';}else modal.style.maxHeight='';});
const navAllowed=()=>!document.getElementById("noa-stage")&&!bookingBusy&&!modal.open&&![11,12,13].includes(current);
$('stage').addEventListener('touchstart',e=>{if(e.touches.length===1)down={x:e.touches[0].clientX,y:e.touches[0].clientY};else down=null},{passive:true});$('stage').addEventListener('touchend',e=>{if(!down||!navAllowed()){down=null;return}const t=e.changedTouches[0],dx=t.clientX-down.x,dy=t.clientY-down.y;down=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4){lastMove=Date.now();dx<0?next():back()}},{passive:true});$('stage').addEventListener('click',e=>{if(Date.now()-lastMove<350){e.preventDefault();e.stopImmediatePropagation()}},true);
$('viewport').addEventListener('wheel',e=>{if(phone?.matches||!navAllowed()||e.ctrlKey)return;e.preventDefault();if(Date.now()-lastMove<700)return;wheelSum+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(wheelSum)>65){lastMove=Date.now();const dir=wheelSum;wheelSum=0;dir>0?next():back()}},{passive:false});
document.addEventListener('keydown',e=>{if(!navAllowed()||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName))return;if(e.key==='ArrowRight'){e.preventDefault();next()}if(e.key==='ArrowLeft'){e.preventDefault();back()}});

const pendingKey=pendingReceipt();if(pendingKey){bookingAttempt={recoveredKey:pendingKey,repeatChecked:pendingMatch(pendingKey),result:null};current=11;setTimeout(()=>recoverReceiptOnly(),0);}else restoreReceiptView();
render();
if(current===1&&!pendingKey&&!bookingAttempt)playOpening(true);
})();

// Japan, modern holiday rules (2022 onward). Equinox dates projected after 2027.
function regularClosed(day){
 const year=Number(day.slice(0,4)),dow=d=>new Date(d+'T00:00:00Z').getUTCDay();
 if(dow(day)===0)return true;
 const date=(m,d)=>new Date(Date.UTC(year,m-1,d)).toISOString().slice(0,10);
 const mon=(m,n)=>date(m,1+(8-dow(date(m,1)))%7+7*(n-1));
 const eq=a=>Math.floor(a+0.242194*(year-1980)-Math.floor((year-1980)/4));
 const h=new Set([date(1,1),mon(1,2),date(2,11),date(2,23),date(3,eq(20.8431)),date(4,29),date(5,3),date(5,4),date(5,5),mon(7,3),date(8,11),mon(9,3),date(9,eq(23.2488)),mon(10,2),date(11,3),date(11,23)]);
 const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 if(h.has(day)||h.has(shift(day,-1))&&h.has(shift(day,1)))return true;
 for(let d=shift(day,-1);h.has(d);d=shift(d,-1))if(dow(d)===0)return true;
 return false;
}
