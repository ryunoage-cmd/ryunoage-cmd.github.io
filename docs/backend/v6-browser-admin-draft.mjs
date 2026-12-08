// Read-only admin browser adapter, staging draft. Serve from authenticated API origin.
export function makeAdminClient(fetcher){
 if(typeof fetcher!=='function')throw Error('fetch required');
 async function read(path){
 const r=await fetcher(path,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
 if(r.status===401||r.status===403)throw Error('管理者認証が必要です');
 if(!r.ok)throw Error('取得できません。再度お試しください');
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('unexpected response');
 return r.json();
 }
 return {
 async list({filter='active',limit=30,offset=0}={}){
 if(!['active','pending','done','all'].includes(filter)||!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('invalid query');
 const data=await read('/admin/bookings?filter='+filter+'&limit='+limit+'&offset='+offset);
 if(!Array.isArray(data.bookings))throw Error('invalid response');
 return data.bookings;
 },
 async detail(id){
 if(typeof id!=='string'||!/^[-_A-Za-z0-9]{1,128}$/.test(id))throw Error('invalid ID');
 const data=await read('/admin/bookings/'+id);
 if(!data.booking||typeof data.booking!=='object'||Array.isArray(data.booking))throw Error('invalid response');
 return data.booking;
 }
 };
}
// No localStorage, writes, or automatic retry. Render untrusted values with textContent.
// Actual Access login, same-origin hosting and iPhone testing remain prerequisites.

// UI controller: clear stale records on failure, ignore superseded responses.
export function createAdminReadGuard(client,{onState,timeoutMs=15000}={}){
 if(typeof onState!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error('invalid options');
 let generation=0;
 function invalidate(){generation++;onState({state:'idle',data:null,canWrite:false})}
 async function load(method,arg){
  const seq=++generation;let timer;
  onState({state:'loading',data:null,canWrite:false});
  try{
   const data=await Promise.race([Promise.resolve().then(()=>client[method](arg)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeoutMs)})]);
   if(seq!==generation)return;
   onState({state:'ready',data,canWrite:false,checkedAt:new Date().toISOString()});
  }catch{
   if(seq===generation)onState({state:'unavailable',data:null,canWrite:false,message:'最新情報を取得できません。通信と認証を確認し、再読み込みしてください。'});
  }finally{clearTimeout(timer)}
 }
 return {list:arg=>load('list',arg),detail:id=>load('detail',id),invalidate};
}
// Bind invalidate to offline, pagehide and logout in the actual UI.
// Timeout discards the response; it does not abort the underlying read.
// Writes remain disabled until authenticated revision-checked endpoints are integrated.
