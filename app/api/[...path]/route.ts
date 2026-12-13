import {NextRequest,NextResponse} from 'next/server';
import {ZodError,z} from 'zod';
import bcrypt from 'bcryptjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {rows,exec,transaction} from '@/lib/db';
import {session,attachSession,protectMutation,requireUser,currentUser,rotateSession,loginAttempt,AppError,randomToken,saveSession,sessionDataLocked,type Session} from '@/lib/security';
import {catalog,cartLines,product,state,imagePath} from '@/lib/catalog';
import {loginSchema,registerSchema,profileSchema,productSchema} from '@/lib/validation';
import {authorizedOrder,orderDetails,createOrder} from '@/lib/orders';
import {beginPayment,refreshPayment,applyStripeSession,cancelOrder,permittedTransitions} from '@/lib/payments';
import type {Customer,Order,Product} from '@/lib/types';
export const runtime='nodejs';export const dynamic='force-dynamic';
type Context={params:Promise<{path:string[]}>};
function reply(data:unknown,s:Session,status=200){return attachSession(NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}}),s);}
async function handle(request:NextRequest,context:Context){
 let s:Session|undefined;
 try{
  const route=(await context.params).path.join('/');s=await session(request);const params=request.nextUrl.searchParams;
  if(route.startsWith('admin/'))await requireUser(s,true);
  if(request.method==='GET'){
   if(route==='state')return reply(await state(s),s);
   if(route==='catalog'){const result=await catalog(params);const categories=await rows<{category:string}>('SELECT DISTINCT category FROM products WHERE active=1 ORDER BY category');const brands=await rows<{brand:string}>('SELECT DISTINCT brand FROM products WHERE active=1 ORDER BY brand');return reply({...result,categories:categories.map(v=>v.category),brands:brands.map(v=>v.brand)},s);}
   if(route.startsWith('product/')){const p=await product(Number(route.split('/')[1]));if(!p||!p.active)throw new AppError('Product not found.',404);return reply({product:imagePath(p),related:(await rows<Product>('SELECT * FROM products WHERE active=1 AND id<>? ORDER BY category=? DESC,id LIMIT 4',[p.id,p.category])).map(imagePath)},s);}
   if(route==='wishlist'){const list=s.data.wishlist.length?await rows<Product>(`SELECT * FROM products WHERE active=1 AND id IN (${s.data.wishlist.map(()=>'?').join(',')})`,s.data.wishlist):[];return reply({products:list.map(imagePath)},s);}
   if(route==='orders'){const u=await requireUser(s);const orders=await rows<Omit<Order,'guest_token'|'idempotency_key'>>('SELECT id,reference,total,status,payment_method,payment_status,created_at FROM orders WHERE user_id=? ORDER BY id DESC',[u.id]);return reply({orders},s);}
   if(route.startsWith('order/')){let order=await authorizedOrder(route.slice(6),s,params.get('token')||undefined);let warning='';try{order=await refreshPayment(order);}catch{warning='Stripe could not be refreshed. Payment has not been assumed successful.';}return reply({order:await orderDetails(order),warning},s);}
   if(route==='admin/overview'){
    const orders=(await rows<Record<string,unknown>>("SELECT COUNT(*) orders,COALESCE(SUM(payment_method='stripe' AND payment_status='paid'),0) paid_orders,COALESCE(SUM(CASE WHEN payment_status='paid' AND status<>'Cancelled' THEN total ELSE 0 END),0) paid_revenue,COALESCE(SUM(CASE WHEN payment_method='cod' AND status NOT IN ('Cancelled','Delivered') THEN total ELSE 0 END),0) cod_outstanding,COALESCE(SUM(status='Pending'),0) pending FROM orders"))[0];
    const products=(await rows<Record<string,unknown>>('SELECT COUNT(*) products,COALESCE(SUM(active=1 AND stock<5),0) low_stock FROM products'))[0];
    const customers=(await rows<{customers:number}>("SELECT COUNT(*) customers FROM users WHERE role='customer'"))[0];
    const recent=await rows<Order>('SELECT id,reference,name,total,status,payment_method,payment_status,created_at FROM orders ORDER BY id DESC LIMIT 8');
    const trend=await rows<Record<string,unknown>>("SELECT DATE(created_at) date,COUNT(*) orders,COALESCE(SUM(CASE WHEN payment_status='paid' THEN total ELSE 0 END),0) paid_revenue FROM orders WHERE created_at>=DATE_SUB(NOW(),INTERVAL 30 DAY) GROUP BY DATE(created_at) ORDER BY date");return reply({stats:{...orders,...products,...customers},recent,trend},s);
   }
   if(route==='admin/products')return reply(await catalog(params,true),s);
   if(route.startsWith('admin/product/')){const p=await product(Number(route.split('/')[2]));if(!p)throw new AppError('Product not found.',404);return reply({product:imagePath(p)},s);}
   if(route==='admin/categories'){return reply({categories:await rows<{category:string;products:number}>('SELECT category,COUNT(*) products FROM products GROUP BY category ORDER BY category')},s);}
   if(route==='admin/orders'){
    const q=(params.get('q')||'').slice(0,100),status=params.get('status')||'';const where='WHERE (reference LIKE ? OR name LIKE ?) AND (?=\'\' OR status=?)';const args=['%'+q+'%','%'+q+'%',status,status];
    const total=Number((await rows<{total:number}>('SELECT COUNT(*) total FROM orders '+where,args))[0].total);const pages=Math.max(1,Math.ceil(total/20)),page=Math.min(pages,Math.max(1,Number(params.get('p'))||1));
    return reply({orders:await rows<Order>('SELECT id,reference,name,total,status,payment_method,payment_status,created_at FROM orders '+where+' ORDER BY id DESC LIMIT 20 OFFSET '+((page-1)*20),args),total,page,pages},s);
   }
   if(route.startsWith('admin/order/')){let o=(await rows<Order>('SELECT * FROM orders WHERE id=?',[Number(route.split('/')[2])]))[0];if(!o)throw new AppError('Order not found.',404);let warning='';try{o=await refreshPayment(o);}catch{warning='Stripe status refresh is unavailable.';}return reply({order:await orderDetails(o),warning},s);}
   if(route==='admin/customers'){
    const q=(params.get('q')||'').slice(0,100);const customers=await rows<Customer&{order_count:number}>('SELECT u.id,u.name,u.email,u.created_at,COUNT(o.id) order_count FROM users u LEFT JOIN orders o ON o.user_id=u.id WHERE u.role=? AND (u.name LIKE ? OR u.email LIKE ?) GROUP BY u.id ORDER BY u.id DESC LIMIT 100',['customer','%'+q+'%','%'+q+'%']);return reply({customers},s);
   }
   if(route.startsWith('admin/customer/')){
    const id=Number(route.split('/')[2]);const customer=(await rows<Customer>("SELECT id,name,email,created_at FROM users WHERE id=? AND role='customer'",[id]))[0];if(!customer)throw new AppError('Customer not found.',404);
    return reply({customer,orders:await rows<Order>('SELECT id,reference,total,status,payment_method,payment_status,created_at FROM orders WHERE user_id=? ORDER BY id DESC',[id])},s);
   }
  }else if(request.method==='POST'){
   protectMutation(request,s);
   if(route==='admin/upload'){
    const form=await request.formData();const f=form.get('image');if(!(f instanceof File)||f.size>5*1024*1024||f.size<12)throw new AppError('Upload a JPG, PNG or WebP image below 5 MB.');
    const b=Buffer.from(await f.arrayBuffer());let ext='';if(b.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])))ext='jpg';else if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')ext='webp';
    if(!ext)throw new AppError('Invalid image type. SVG and executable files are not accepted.');const name=randomToken()+'.'+ext;const folder=path.join(process.cwd(),'storage','uploads');await mkdir(folder,{recursive:true});await writeFile(path.join(folder,name),b,{flag:'wx'});return reply({image:'/media/'+name},s);
   }
   const body=await request.json();
   if(route==='auth/register'){
    const data=registerSchema.parse(body);await loginAttempt(data.email,request);if((await rows('SELECT id FROM users WHERE email=?',[data.email])).length)throw new AppError('This email already has an account.');
    const result=await exec('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)',[data.name,data.email,await bcrypt.hash(data.password,12)]);await rotateSession(s,result.insertId);return reply({state:await state(s)},s);
   }
   if(route==='auth/login'){
    const data=loginSchema.parse(body);await loginAttempt(data.email,request);const u=(await rows<Customer&{password_hash:string}>('SELECT * FROM users WHERE email=?',[data.email]))[0];
    if(!u||!await bcrypt.compare(data.password,u.password_hash.replace(/^\$2y\$/,'$2b$')))throw new AppError('Email or password is incorrect.',401);
    await rotateSession(s,u.id);return reply({state:await state(s)},s);
   }
   if(route==='auth/logout'){await rotateSession(s);return reply({state:await state(s)},s);}
   if(route==='account/profile'){const u=await requireUser(s),data=profileSchema.parse(body);await exec('UPDATE users SET name=? WHERE id=?',[data.name,u.id]);return reply({state:await state(s)},s);}
   if(route==='cart'){
    const data=z.object({id:z.number().int().positive(),qty:z.number().int().min(0).max(99),replace:z.boolean().default(false)}).parse(body);
    await transaction(async db=>{await sessionDataLocked(s!,db);const p=await product(data.id,db);const quantity=data.replace?data.qty:(s!.data.cart[data.id]||0)+data.qty;if(!p||!p.active||quantity>99||p.stock<quantity)throw new AppError('Requested quantity is unavailable.');if(quantity)s!.data.cart[data.id]=quantity;else delete s!.data.cart[data.id];await saveSession(s!,db);});return reply({state:await state(s)},s);
   }
   if(route==='wishlist'){
    const id=z.number().int().positive().parse(body.id);const p=await product(id);if(!p||!p.active)throw new AppError('Product unavailable.');
    await transaction(async db=>{await sessionDataLocked(s!,db);s!.data.wishlist=s!.data.wishlist.includes(id)?s!.data.wishlist.filter(v=>v!==id):[...s!.data.wishlist,id];await saveSession(s!,db);});return reply({state:await state(s)},s);
   }
   if(route==='checkout'){
    const order=await createOrder(body,s);let checkoutUrl:string|undefined,warning:string|undefined;
    if(order.payment_method==='stripe'&&order.payment_status==='pending')try{const checkout=await beginPayment(order);if(checkout.payment_status==='paid')await applyStripeSession(checkout);else if(checkout.url)checkoutUrl=checkout.url;}catch{warning='Your order is saved. Stripe could not open this payment; retry from the order page.';}
    return reply({order:await orderDetails(order),checkoutUrl,warning,state:await state(s)},s);
   }
   if(route==='order/pay'||route==='order/cancel'){
    const data=z.object({reference:z.string().max(30),token:z.string().max(64).optional()}).parse(body);const o=await authorizedOrder(data.reference,s,data.token);
    if(route==='order/cancel'){if(o.payment_status==='paid')throw new AppError('A paid test order requires refund review by an administrator.');await cancelOrder(o.id);return reply({order:await orderDetails((await rows<Order>('SELECT * FROM orders WHERE id=?',[o.id]))[0])},s);}
    const checkout=await beginPayment(o);await applyStripeSession(checkout);return reply({checkoutUrl:checkout.url},s);
   }
   if(route==='admin/product'){
    const data=productSchema.parse(body);const values=[data.name,data.category,data.brand,data.price,data.stock,data.image,data.description,data.specs,data.badge,data.active?1:0];
    if(data.id){if(!await product(data.id))throw new AppError('Product not found.',404);await exec('UPDATE products SET name=?,category=?,brand=?,price=?,stock=?,image=?,description=?,specs=?,badge=?,active=? WHERE id=?',[...values,data.id]);}
    else await exec('INSERT INTO products(name,category,brand,price,stock,image,description,specs,badge,active) VALUES(?,?,?,?,?,?,?,?,?,?)',values);return reply({saved:true},s);
   }
   if(route==='admin/category'){
    const data=z.object({from:z.string().min(1).max(80),to:z.string().trim().min(1).max(80)}).parse(body);await exec('UPDATE products SET category=? WHERE category=?',[data.to,data.from]);return reply({saved:true},s);
   }
   if(route==='admin/order/status'){
    const data=z.object({id:z.number().int().positive(),status:z.string(),refundApproved:z.boolean().default(false)}).parse(body);
    if(data.status==='Cancelled')await cancelOrder(data.id,data.refundApproved);else await transaction(async db=>{
     const o=(await rows<Order>('SELECT * FROM orders WHERE id=? FOR UPDATE',[data.id],db))[0];if(!o)throw new AppError('Order not found.',404);if(data.status!==o.status&&!permittedTransitions[o.status]?.includes(data.status))throw new AppError('This status transition is not permitted.');if(o.payment_method==='stripe'&&o.payment_status!=='paid')throw new AppError('Verify payment before confirming or shipping.');await exec('UPDATE orders SET status=? WHERE id=?',[data.status,o.id],db);
    });return reply({saved:true},s);
   }
  }
  throw new AppError('Endpoint not found.',404);
 }catch(error){
  const status=error instanceof AppError?error.status:error instanceof ZodError?400:500;
  const message=error instanceof AppError?error.message:error instanceof ZodError?'Check the form fields: '+error.issues.map(i=>i.path.join('.')+' '+i.message).slice(0,3).join('; '):'We could not complete this request. Please try again.';
  if(status===500)console.error('SmartCart request failed:',error instanceof Error?error.name:'unknown');
  const response=NextResponse.json({error:message},{status,headers:{'Cache-Control':'no-store'}});return s?attachSession(response,s):response;
 }
}
export const GET=handle;export const POST=handle;
