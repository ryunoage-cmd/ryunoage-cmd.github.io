// Health-only staging entrypoint. Never replace production Worker with this file.
export default {async fetch(request){
 const path=new URL(request.url).pathname;
 const health=request.method==='GET'&&path==='/health';
 return new Response(JSON.stringify(health?{status:'staging',bookingEnabled:false}:{error:request.method==='GET'?'not_found':'writes_disabled'}),{status:health?200:request.method==='GET'?404:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
}};