// Draft only: no network requests, secrets, checkout creation or real payments.
export function checkoutInput(booking, key, locationId) {
 if(!booking||booking.status!=='予約確定'||booking.paymentMethod!=='Square'||booking.paymentStatus!=='未払い'||booking.quoteFinal!==true)throw Error('not payable');
 if(!Number.isSafeInteger(booking.quoteYen)||booking.quoteYen<=0)throw Error('invalid amount');
 if(typeof key!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(key))throw Error('invalid idempotency key');
 if(typeof locationId!=='string'||!locationId.trim()||locationId.length>128)throw Error('missing location');
 return {idempotency_key:key,quick_pay:{name:'NOAGE 配送料',price_money:{amount:booking.quoteYen,currency:'JPY'},location_id:locationId}};
}
export function verifyPaymentRecord(expected,payment) {
 // Caller must first verify webhook signature, retrieve payment from Square and bind to stored order.
 if(!expected||!payment||!expected.orderId||!expected.locationId||!payment.id||payment.order_id!==expected.orderId||payment.location_id!==expected.locationId||payment.status!=='COMPLETED'||payment.amount_money?.currency!=='JPY'||!Number.isSafeInteger(expected.amount)||expected.amount<=0||payment.amount_money.amount!==expected.amount||payment.refunded_money&&(payment.refunded_money.currency!=='JPY'||payment.refunded_money.amount!==0)||payment.total_money&&(payment.total_money.currency!=='JPY'||payment.total_money.amount!==expected.amount))return false;
 return true;
}
// Persist one checkout attempt/key per booking and quote revision before calling provider.
// Atomically deduplicate webhook event IDs and payment IDs; reconcile uncertain requests with same key.
// Never accept payment status from browser. Refunds and partial payments require separate reconciliation.

// A successful payment is not proof of an unrefunded balance forever. Reconcile later refund events separately.
