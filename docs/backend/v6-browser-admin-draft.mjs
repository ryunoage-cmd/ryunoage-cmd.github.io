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
