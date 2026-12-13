import {rows,exec,transaction} from './db';
import {cartLines,product} from './catalog';
import {AppError,currentUser,equal,randomToken,saveSession,sessionDataLocked,type Session} from './security';
import {checkoutSchema,minor,delivery} from './validation';
import type {Order,OrderItem,CartLine} from './types';
export async function authorizedOrder(reference:string,s:Session,token?:string,admin=false){
 const o=(await rows<Order>('SELECT * FROM orders WHERE reference=?',[reference]))[0];const u=await currentUser(s);
 if(!o||!(admin&&u?.role==='admin')&&!(u&&o.user_id===u.id)&&!equal(o.guest_token,token||s.data.orders[reference]||''))throw new AppError('Order not found.',404);
 return o;
}
export async function orderDetails(order:Order){const{guest_token,idempotency_key,...safe}=order;void idempotency_key;return{...safe,token:guest_token,items:await rows<OrderItem>('SELECT * FROM order_items WHERE order_id=?',[order.id])};}
export async function createOrder(data:unknown,s:Session){
 const fields=checkoutSchema.parse(data);if(fields.payment_method==='stripe'&&!(process.env.STRIPE_SECRET_KEY||'').startsWith('sk_test_'))throw new AppError('Card payments are not configured.');
 return transaction(async db=>{
  await sessionDataLocked(s,db);
  const previous=(await rows<Order>('SELECT * FROM orders WHERE idempotency_key=?',[fields.key],db))[0];
  if(previous){if(s.data.orders[previous.reference]!==previous.guest_token&&s.data.uid!==previous.user_id)throw new AppError('Invalid checkout key.',409);return previous;}
  const lines=await cartLines(s,db);if(!lines.length)throw new AppError('Your cart is empty.');
  let subtotal=0;const locked:CartLine[]=[];
  for(const line of lines){const p=await product(line.id,db,true);if(!p||!p.active||p.stock<line.qty)throw new AppError('Stock changed for '+line.name+'. Update your bag.');subtotal+=minor(p.price)*line.qty;locked.push({...p,qty:line.qty});}
  const fee=delivery(subtotal),reference='SC-'+randomToken().slice(0,10).toUpperCase(),token=randomToken();const u=await currentUser(s,db);
  const inserted=await exec('INSERT INTO orders(reference,user_id,guest_token,name,email,phone,city,address,postal_code,notes,subtotal,shipping,total,idempotency_key,payment_method,payment_status,payment_expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[reference,u?.id||null,token,fields.name,fields.email,fields.phone,fields.city,fields.address,fields.postal_code,fields.notes,(subtotal/100).toFixed(2),(fee/100).toFixed(2),((subtotal+fee)/100).toFixed(2),fields.key,fields.payment_method,fields.payment_method==='stripe'?'pending':'unpaid',fields.payment_method==='stripe'?Math.floor(Date.now()/1000)+1860:null],db);
  for(const line of locked){await exec('INSERT INTO order_items(order_id,product_id,name,price,quantity) VALUES(?,?,?,?,?)',[inserted.insertId,line.id,line.name,line.price,line.qty],db);await exec('UPDATE products SET stock=stock-? WHERE id=?',[line.qty,line.id],db);}
  s.data.cart={};s.data.orders[reference]=token;await saveSession(s,db);
  return(await rows<Order>('SELECT * FROM orders WHERE id=?',[inserted.insertId],db))[0];
 });
}
