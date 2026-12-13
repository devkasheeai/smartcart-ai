import Stripe from 'stripe';
import {rows,exec,transaction,type Db} from './db';
import {AppError} from './security';
import {minor} from './validation';
import type {Order,OrderItem} from './types';
let client:Stripe|undefined;
export function stripeClient(){const key=process.env.STRIPE_SECRET_KEY||'';if(!/^sk_test_[A-Za-z0-9]+$/.test(key))throw new AppError('Stripe test payments are not configured.',503);return client??=new Stripe(key,{maxNetworkRetries:2,timeout:20000});}
export function orderUrl(order:Order){return'/orders/'+order.reference+'?token='+order.guest_token;}
export function verifyStripeOrder(order:Order,session:Stripe.Checkout.Session){if(session.livemode||session.mode!=='payment'||session.id!==order.stripe_session_id||session.client_reference_id!==order.reference||session.metadata?.order_reference!==order.reference||session.currency!=='pkr'||session.amount_total!==minor(order.total))throw new AppError('Payment verification mismatch. Contact store support.',409);}
export async function beginPayment(order:Order){
 if(order.payment_method!=='stripe'||order.payment_status!=='pending'||order.status==='Cancelled')throw new AppError('This order is not awaiting card payment.');
 const stripe=stripeClient();if(order.stripe_session_id)return stripe.checkout.sessions.retrieve(order.stripe_session_id);
 const base=(process.env.APP_URL||'http://localhost:3000').replace(/\/$/,'');
 const lines=await rows<OrderItem>('SELECT * FROM order_items WHERE order_id=? ORDER BY id',[order.id]);
 const line_items:Stripe.Checkout.SessionCreateParams.LineItem[]=lines.map(p=>({price_data:{currency:'pkr',unit_amount:minor(p.price),product_data:{name:p.name}},quantity:p.quantity}));
 if(minor(order.shipping))line_items.push({price_data:{currency:'pkr',unit_amount:minor(order.shipping),product_data:{name:'Delivery'}},quantity:1});
 const session=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],line_items,client_reference_id:order.reference,metadata:{order_reference:order.reference,integration:'smartcart_ai_next'},payment_intent_data:{metadata:{order_reference:order.reference}},expires_at:Number(order.payment_expires_at),success_url:base+orderUrl(order)+'&payment=return&session_id={CHECKOUT_SESSION_ID}',cancel_url:base+orderUrl(order)+'&payment=cancel'},{idempotencyKey:'smartcart-next-checkout-'+order.reference});
 if(session.livemode||!session.id.startsWith('cs_test_'))throw new AppError('Live payments are disabled.',409);
 await exec('UPDATE orders SET stripe_session_id=? WHERE id=? AND stripe_session_id IS NULL',[session.id,order.id]);return session;
}
export async function releaseStock(order:Order,db:Db){const lines=await rows<OrderItem>('SELECT * FROM order_items WHERE order_id=? ORDER BY product_id',[order.id],db);for(const p of lines)await exec('UPDATE products SET stock=stock+? WHERE id=?',[p.quantity,p.product_id],db);}
export async function applyStripeSession(session:Stripe.Checkout.Session,event?:{id:string;type:string}){
 return transaction(async db=>{
  const order=(await rows<Order>('SELECT * FROM orders WHERE stripe_session_id=? AND payment_method=? FOR UPDATE',[session.id,'stripe'],db))[0];if(!order)return null;
  verifyStripeOrder(order,session);
  if(event){const saved=await exec('INSERT IGNORE INTO payment_events(event_id,event_type) VALUES(?,?)',[event.id,event.type],db);if(!saved.affectedRows)return order;}
  if(session.payment_status==='paid'&&!['paid','refunded'].includes(order.payment_status)){
   if(order.status==='Cancelled'||order.payment_status==='expired')throw new AppError('Paid session conflicts with released stock. Manual review required.',409);
   const intent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id||null;
   await exec("UPDATE orders SET payment_status='paid',paid_at=NOW(),stripe_payment_intent=?,status=IF(status='Pending','Confirmed',status) WHERE id=?",[intent,order.id],db);
  }else if(session.status==='expired'&&order.payment_status==='pending'){
   await releaseStock(order,db);await exec("UPDATE orders SET payment_status='expired',status='Cancelled' WHERE id=?",[order.id],db);
  }
  return(await rows<Order>('SELECT * FROM orders WHERE id=?',[order.id],db))[0];
 });
}
export async function refreshPayment(order:Order){if(order.payment_method!=='stripe'||!order.stripe_session_id||['refunded','expired'].includes(order.payment_status))return order;return await applyStripeSession(await stripeClient().checkout.sessions.retrieve(order.stripe_session_id))||order;}
export async function cancelOrder(id:number,refundApproved=false){
 return transaction(async db=>{
  const o=(await rows<Order>('SELECT * FROM orders WHERE id=? FOR UPDATE',[id],db))[0];if(!o)throw new AppError('Order not found.',404);
  if(o.status==='Cancelled')return o;
  if(['Shipped','Delivered'].includes(o.status))throw new AppError('Shipped or delivered orders cannot be cancelled.');
  let payment=o.payment_status;
  if(o.payment_method==='stripe'){
   if(!o.stripe_session_id)throw new AppError('Payment session recovery is required before cancellation.');
   const stripe=stripeClient();let session=await stripe.checkout.sessions.retrieve(o.stripe_session_id);verifyStripeOrder(o,session);
   if(session.status==='open')session=await stripe.checkout.sessions.expire(session.id,{},{idempotencyKey:'smartcart-next-expire-'+o.reference});
   if(session.payment_status==='paid'){
    if(!refundApproved)throw new AppError('This paid test order requires an explicit test refund before cancellation.');
    const intent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
    if(!intent)throw new AppError('Missing Stripe payment reference.');
    const refund=await stripe.refunds.create({payment_intent:intent,amount:minor(o.total)},{idempotencyKey:'smartcart-next-refund-'+o.reference});
    if(refund.status!=='succeeded'||refund.amount!==minor(o.total))throw new AppError('Refund is pending. Stock has not been restored.');payment='refunded';
   }else if(session.status==='expired')payment='expired';else throw new AppError('Payment is still processing. Check its status before cancelling.');
  }
  await releaseStock(o,db);await exec("UPDATE orders SET status='Cancelled',payment_status=? WHERE id=?",[payment,o.id],db);return{...o,status:'Cancelled',payment_status:payment};
 });
}
export const permittedTransitions:Record<string,string[]>={Pending:['Confirmed','Cancelled'],Confirmed:['Processing','Cancelled'],Processing:['Shipped','Cancelled'],Shipped:['Delivered'],Delivered:[],Cancelled:[]};
