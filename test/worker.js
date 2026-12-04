
// Cloudflare Worker + D1. Secrets are stored on the server, never in the public site.
const slots=['11:00','12:30','14:00','15:30'];
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dayOK=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const sunday=x=>new Date(x+'T12:00:00+09:00').getUTCDay()===0;
function clean(x,max=2000){return typeof x==='string'&&x.trim().length<=max?x.trim():''}
async function availability(db,day){const rows=(await db.prepare('SELECT slot,state FROM availability WHERE day=?').bind(day).all()).results;const closed=day<today()||sunday(day)||!!(await db.prepare('SELECT day FROM holidays WHERE day=?').bind(day).first());return {closed,slots:Object.fromEntries(slots.map(t=>[t,closed?'×':rows.find(x=>x.slot===t)?.state||'△']))};}
async function plans(db,day){await db.prepare('CREATE TABLE IF NOT EXISTS plan_availability (day TEXT NOT NULL, service TEXT NOT NULL, state TEXT NOT NULL, start TEXT, end TEXT, PRIMARY KEY(day,service))').run();const rows=(await db.prepare('SELECT service,state,start,end FROM plan_availability WHERE day=?').bind(day).all()).results;const av=await availability(db,day);return Object.fromEntries(['omakase','normal'].map(k=>{const r=rows.find(x=>x.service===k);return [k,av.closed?{state:'×'}:r?{state:r.state,start:r.start,end:r.end}:{state:'×'}]}));}
async function notify(env,recipient,subject,body){if(!recipient||!env.RESEND_API_KEY||!env.FROM_EMAIL)return false;try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.FROM_EMAIL,to:[recipient],subject,text:body}),signal:AbortSignal.timeout(10000)});return r.ok}catch{return false}}
async function line(env,to,message){if(!to||!env.LINE_CHANNEL_ACCESS_TOKEN)return false;try{const r=await fetch('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{Authorization:'Bearer '+env.LINE_CHANNEL_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({to,messages:[{type:'text',text:message}]}),signal:AbortSignal.timeout(10000)});return r.ok}catch{return false}}

// Server-side pricing and signed quotes. No secret is exposed to the browser.
const validAddress=x=>typeof x==='string'&&x.trim().length>=3&&x.trim().length<=300&&!/[\x00-\x1F\x7F]/.test(x);
const clockOK=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const jstClock=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
const serviceOK=s=>s==='normal'||s==='omakase';
const basePrice=s=>s==='omakase'?1000:1500;
const quotePrice=(s,meters)=>basePrice(s)+Math.round(meters.reduce((a,b)=>a+b,0)/10);
const quoteBytes=(addresses,service,meters,expires)=>new TextEncoder().encode(JSON.stringify(['NOAGE-quote-v2',addresses,service,meters,expires]));
async function quoteKey(env){return crypto.subtle.importKey('raw',new TextEncoder().encode(env.RATE_LIMIT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function signedQuote(env,addresses,service,meters){
 const expires=Date.now()+30*60*1000;
 const signature=await crypto.subtle.sign('HMAC',await quoteKey(env),quoteBytes(addresses,service,meters,expires));
 return {service,meters,km:meters.reduce((a,b)=>a+b,0)/1000,price:quotePrice(service,meters),expires,token:Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,'0')).join('')};
}
async function verifyQuote(env,addresses,service,q){
 if(!q||q.service!==service||!Array.isArray(q.meters)||q.meters.length!==addresses.length-1||q.meters.some(m=>!Number.isSafeInteger(m)||m<0)||!Number.isSafeInteger(q.expires)||q.expires<Date.now()||q.expires>Date.now()+30*60*1000||typeof q.token!=='string'||!/^[0-9a-f]{64}$/.test(q.token))return null;
 const sig=Uint8Array.from(q.token.match(/../g),x=>parseInt(x,16));
 if(!await crypto.subtle.verify('HMAC',await quoteKey(env),sig,quoteBytes(addresses,service,q.meters,q.expires)))return null;
 return {service,meters:q.meters,km:q.meters.reduce((a,b)=>a+b,0)/1000,price:quotePrice(service,q.meters),verified:true};
}

// Separate reservation and quote quotas; all timestamps use JST.
async function reserveQuota(env,ip,scope='quote') {
 if(!env.DB || !env.RATE_LIMIT_SECRET || !ip) throw Error('quota unavailable');
 const now=new Date(), jst=new Date(now.getTime()+32400000).toISOString();
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.RATE_LIMIT_SECRET+':'+ip));
 const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const prefix=scope==='quote'?'':scope+':';
 const limits=scope==='quote'?[3,10,50,500]:[2,10,50,500];
 const keys=['ip-minute:'+hash+':'+jst.slice(0,16),'ip-day:'+hash+':'+jst.slice(0,10),'global-day:'+jst.slice(0,10),'global-month:'+jst.slice(0,7)];
 for(let i=0;i<keys.length;i++){
 const result=await env.DB.prepare(`INSERT INTO rate_limits(bucket,hits,updated_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=rate_limits.hits+1,updated_at=excluded.updated_at WHERE rate_limits.hits<? RETURNING hits`).bind(prefix+keys[i],now.toISOString(),limits[i]).first();
 if(!result)return false;
 }return true;
}
async function boundedJSON(req,max){
 if(!(req.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))throw Error('content type');
 if(Number(req.headers.get('Content-Length')||0)>max)throw Error('size');
 const reader=req.body.getReader(), decoder=new TextDecoder();let raw='',size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('size')}raw+=decoder.decode(value,{stream:true});}
 return JSON.parse(raw+decoder.decode());
}

export default {async fetch(req,env){const url=new URL(req.url),origin=req.headers.get('Origin');const allow=env.PUBLIC_ORIGIN||'https://ryunoage-cmd.github.io';const cors={'Access-Control-Allow-Origin':allow,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};const reply=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});if(url.pathname==='/'&&req.method==='GET')return reply({service:'NOAGE API',status:'online'});if(origin!==allow)return reply({error:'Access denied'},403);if(req.method==='OPTIONS')return new Response(null,{headers:cors});try{const path=url.pathname.replace(/\/$/,'');let b={};if(req.method==='POST'){try{b=await boundedJSON(req,path==='/quote'?8192:20000)}catch(e){return reply({error:'Invalid request'},e.message==='size'?413:e.message==='content type'?415:400)}}if(req.method==='POST'&&(!b||typeof b!=='object'||Array.isArray(b)))return reply({error:'Invalid request'},400);const admin=path.startsWith('/admin/');if(admin&&(!env.ADMIN_TOKEN||req.headers.get('Authorization')!=='Bearer '+env.ADMIN_TOKEN))return reply({error:'unauthorized'},401);
if(path==='/availability'&&req.method==='GET'){const day=url.searchParams.get('date');if(!dayOK(day))return reply({error:'date'},400);const av=await availability(env.DB,day);return reply({...av,omakase:av.closed||Object.values(av.slots).every(v=>v==='×')?'×':'△',plans:await plans(env.DB,day),bookingEnabled:false})}
if(path==='/pricing'&&req.method==='GET')return reply({currency:'JPY',taxIncluded:true,base:{normal:1500,omakase:1000},perKm:100,handling:{freeMinutesPerStop:15,extraMinutes:5,extraPrice:200},tolls:'actual',quoteValidityMinutes:30,maxDestinations:8});
if(path==='/quote'&&req.method==='POST'){
 if(!env.GOOGLE_ROUTES_KEY||!env.RATE_LIMIT_SECRET||!env.DB)return reply({error:'Service not configured'},503);
 const ip=req.headers.get('CF-Connecting-IP');if(!ip)return reply({error:'Access denied'},403);
 const service=b?.service??'normal';if(!serviceOK(service))return reply({error:'Invalid service'},400);
 const a=b?.addresses;if(!Array.isArray(a)||a.length<2||a.length>9||a.some(x=>typeof x!=='string'||x.trim().length<3||x.trim().length>300||/[\x00-\x1F\x7F]/.test(x)))return reply({error:'Invalid addresses'},400);
 try{if(!await reserveQuota(env,ip))return reply({error:'Usage limit reached',message:'利用回数の上限に達しました。手入力をご利用ください。'},429)}catch{return reply({error:'Quota protection unavailable'},503)}
 const points=a.map(address=>({address:address.trim()}));
 try{const r=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':env.GOOGLE_ROUTES_KEY,'X-Goog-FieldMask':'routes.legs.distanceMeters'},body:JSON.stringify({origin:points[0],destination:points.at(-1),intermediates:points.slice(1,-1),travelMode:'DRIVE',routingPreference:'TRAFFIC_UNAWARE',computeAlternativeRoutes:false,optimizeWaypointOrder:false,routeModifiers:{avoidHighways:true,avoidTolls:true},languageCode:'ja',regionCode:'JP',units:'METRIC'}),signal:AbortSignal.timeout(12000)});if(!r.ok)return reply({error:'Route service error'},502);const data=await r.json(),legs=data.routes?.[0]?.legs;if(!Array.isArray(legs)||legs.length!==a.length-1)return reply({error:'Route not found'},422);const meters=legs.map(x=>x.distanceMeters);if(meters.some(m=>!Number.isSafeInteger(m)||m<0))return reply({error:'Invalid route result'},502);return reply(await signedQuote(env,a.map(x=>x.trim()),service,meters))}catch{return reply({error:'Distance retrieval failed'},502)}
}
if(path==='/requests'&&req.method==='POST'){
 if(true) /* staging: booking remains disabled */return reply({error:'Booking not enabled'},503);
 const service=b.service??'normal';
 if(!serviceOK(service)||!dayOK(b.date)||b.date<today()||b.consent!==true||!clean(b.client,150)||!clean(b.phone,50)||!clean(b.email,254)||!/^\S+@\S+\.\S+$/.test(b.email)||!validAddress(b.pickup)||!clean(b.cargo)||!Array.isArray(b.destinations)||!b.destinations.length||b.destinations.length>8||b.destinations.some(x=>!validAddress(x)))return reply({error:'invalid'},400);
 const slot=service;
 
 const pickupTime=clean(b.pickupTime,10),deliveryTime=clean(b.deliveryTime,10);
 const pickupWindow=clean(b.pickupWindow,300),deliveryWindow=clean(b.deliveryWindow,1000);
 if(service==='omakase'&&(!pickupWindow||!deliveryWindow))return reply({error:'Available pickup and delivery hours required'},400);
 if(service==='normal'&&((pickupTime&&!clockOK(pickupTime))||(deliveryTime&&!clockOK(deliveryTime))))return reply({error:'Invalid time'},400);
 if(service==='normal'&&pickupTime&&deliveryTime&&pickupTime>deliveryTime)return reply({error:'Invalid time order'},400);
   const ps=await plans(env.DB,b.date);if(ps[service].state==='×')return reply({error:'closed'},409);
try{if(!await reserveQuota(env,req.headers.get('CF-Connecting-IP'),'booking'))return reply({error:'Usage limit reached'},429)}catch{return reply({error:'Quota protection unavailable'},503)}
 const addresses=[b.pickup.trim(),...b.destinations.map(x=>x.trim())];
 let verifiedQuote=null;
 if(b.quote!==undefined&&b.quote!==null){verifiedQuote=await verifyQuote(env,addresses,service,b.quote);if(!verifiedQuote)return reply({error:'Invalid or expired quote'},400)}
 const id=crypto.randomUUID();
 const payload={date:b.date,slot,client:clean(b.client,150),phone:clean(b.phone,50),email:clean(b.email,254),service,pickup:addresses[0],destinations:addresses.slice(1),pickupTime:service==='normal'?pickupTime:'',deliveryTime:service==='normal'?deliveryTime:'',pickupWindow,deliveryWindow,cargo:clean(b.cargo),message:clean(b.message),proxyPickup:b.proxyPickup===true,consent:true,quote:verifiedQuote,quoteStatus:verifiedQuote?'verified':'manual_review'};
 await env.DB.prepare('INSERT INTO requests(id,created,status,payload) VALUES(?,?,?,?)').bind(id,new Date().toISOString(),'pending',JSON.stringify(payload)).run();
 const msg='NOAGE 仮受付番号：'+id+'\n'+b.date+' '+(service==='omakase'?'おまかせ便':slot)+'\n予約はまだ確定していません。';
 const results=await Promise.all([notify(env,payload.email,'NOAGE 仮受付のお知らせ',msg),notify(env,env.ADMIN_EMAIL,'NOAGE 新規依頼',msg+'\n管理画面で詳細をご確認ください。'),line(env,env.ADMIN_LINE_USER_ID,msg+'\n管理画面でご確認ください。')]);
 return reply({id,status:'pending',notifications:results},201)
}
if(path==='/admin/plans'&&req.method==='GET'){const day=url.searchParams.get('date');if(!dayOK(day))return reply({error:'date'},400);return reply({plans:await plans(env.DB,day)});}
if(path==='/admin/plan'&&req.method==='POST'){if(!dayOK(b.date)||!serviceOK(b.service)||!['○','△','×'].includes(b.state)|| (b.state==='△'&&(!clockOK(b.start)||!clockOK(b.end)||b.start>b.end)))return reply({error:'invalid'},400);await plans(env.DB,b.date);await env.DB.prepare('INSERT INTO plan_availability(day,service,state,start,end) VALUES(?,?,?,?,?) ON CONFLICT(day,service) DO UPDATE SET state=excluded.state,start=excluded.start,end=excluded.end').bind(b.date,b.service,b.state,b.state==='△'?b.start:null,b.state==='△'?b.end:null).run();return reply({ok:true});}
if(path==='/admin/requests'&&req.method==='GET'){const rows=(await env.DB.prepare('SELECT * FROM requests ORDER BY created DESC LIMIT 200').all()).results;return reply({requests:rows.map(x=>({...x,payload:JSON.parse(x.payload)}))})}
if(path==='/admin/decision'&&req.method==='POST'){if(!['approved','declined','consult'].includes(b.status)||!clean(b.id,100))return reply({error:'invalid'},400);const row=await env.DB.prepare('SELECT * FROM requests WHERE id=?').bind(b.id).first();if(!row)return reply({error:'not found'},404);if(['approved','declined'].includes(row.status))return reply({error:'already decided'},409);const p=JSON.parse(row.payload);if(b.status==='approved'&&p.quote?.verified!==true&&b.manualQuoteConfirmed!==true)return reply({error:'Manual quote confirmation required'},409);const msg=clean(b.message);const result=await env.DB.prepare("UPDATE requests SET status=?,decision=? WHERE id=? AND status IN ('pending','consult')").bind(b.status,msg,b.id).run();if(!result.meta.changes)return reply({error:'already decided'},409);const title={approved:'予約確定',declined:'受付不可',consult:'ご相談'}[b.status];const sent=await notify(env,p.email,'NOAGE '+title,'受付番号：'+b.id+'\n'+title+'\n'+msg);return reply({status:b.status,emailSent:sent})}
if(path==='/admin/availability'&&req.method==='POST'){if(!dayOK(b.date)||!slots.includes(b.slot)||!['○','△','×'].includes(b.state))return reply({error:'invalid'},400);await env.DB.prepare('INSERT INTO availability(day,slot,state) VALUES(?,?,?) ON CONFLICT(day,slot) DO UPDATE SET state=excluded.state').bind(b.date,b.slot,b.state).run();return reply({ok:true})}
if(path==='/admin/holiday'&&req.method==='POST'){if(!dayOK(b.date)||typeof b.closed!=='boolean')return reply({error:'invalid'},400);if(b.closed)await env.DB.prepare('INSERT OR IGNORE INTO holidays(day) VALUES(?)').bind(b.date).run();else await env.DB.prepare('DELETE FROM holidays WHERE day=?').bind(b.date).run();return reply({ok:true})}
return reply({error:'not found'},404)}catch{return reply({error:'server error'},500)}}};

