// Staging router draft. No production deployment; all writes disabled.
import {listBookings,bookingDetail} from './v6-d1-admin-draft.mjs';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers})}
export async function route(request,env,verifyAdmin){
 try{
 const url=new URL(request.url),path=url.pathname;
 if(request.method==='GET'&&path==='/health')return reply({status:'staging',bookingEnabled:false});
 if(request.method!=='GET')return reply({error:'writes_disabled'},503);
 if(path!=='/admin/bookings'&&!/^\/admin\/bookings\/[A-Za-z0-9_-]{1,128}$/.test(path))return reply({error:'not_found'},404);
 if(typeof verifyAdmin!=='function')return reply({error:'unavailable'},503);
 const identity=await verifyAdmin(request);
 if(identity?.verified!==true||identity.role!=='admin')return reply({error:'forbidden'},403);
 if(path==='/admin/bookings'){
 const filter=url.searchParams.get('filter')??'active';
 const limit=Number(url.searchParams.get('limit')??30),offset=Number(url.searchParams.get('offset')??0);
 if(!['active','pending','done','all'].includes(filter)||!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply({error:'invalid_query'},400);
 return reply({bookings:await listBookings(env.DB,identity,{filter,limit,offset})});
 }
 const row=await bookingDetail(env.DB,identity,path.split('/').pop());
 return row?reply({booking:row}):reply({error:'not_found'},404);
 }catch{return reply({error:'unavailable'},503)}
}
// No default Worker export: real verified identity, rate limits, staging bindings and origin policy required.
// Tracking route intentionally disabled until token expiry/revocation is implemented.
