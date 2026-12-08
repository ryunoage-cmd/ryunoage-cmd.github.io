// Requires staging schema extension. Staging-only D1 admin read adapter. Identity must come from verified server authentication.
function authorize(identity){if(identity?.role!=='admin'||identity.verified!==true)throw Error('forbidden')}
export async function listBookings(db,identity,{filter='active',limit=30,offset=0}={}){
 authorize(identity);
 const filters={active:"status NOT IN ('配達完了','受付不可','キャンセル')",pending:"status='仮受付'",done:"status IN ('配達完了','受付不可','キャンセル')",all:"1=1"};
 if(!Object.hasOwn(filters,filter)||!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('invalid query');
 const result=await db.prepare("SELECT id,status,plan,quote_yen,quote_final,payment_method,completed_at,payment_status,created_at,updated_at,revision FROM bookings WHERE "+filters[filter]+" ORDER BY CASE WHEN status='仮受付' THEN 0 ELSE 1 END, created_at DESC,id DESC LIMIT ? OFFSET ?").bind(limit,offset).all();
 return result.results;
}
export async function bookingDetail(db,identity,id){
 authorize(identity);
 if(typeof id!=='string'||!id||id.length>128)throw Error('invalid id');
 return db.prepare("SELECT id,status,plan,distance_m,quote_yen,customer_json,pickup_json,destinations_json,schedule_json,cargo_json,handoff_json,quote_final,payment_method,completed_at,payment_status,created_at,updated_at,revision FROM bookings WHERE id=?").bind(id).first();
}
// HTTP caller must verify signed identity, enforce no-store, and never log personal data.
// No public endpoint or deployment included. No tracking token hashes returned.
