import {rows,type Db,type SqlValue,pool} from './db';
import type {Product,CartLine,StoreState} from './types';
import {currentUser,type Session} from './security';
import {minor,delivery} from './validation';
export function imagePath(p:Product):Product{return{...p,image:p.image.startsWith('/')?p.image:'/'+p.image};}
export async function catalog(params:URLSearchParams,admin=false){
 const conditions=admin?['1=1']:['active=1'];const args:SqlValue[]=[];
 const q=(params.get('q')||'').slice(0,160);if(q){conditions.push('(name LIKE ? OR description LIKE ?)');args.push('%'+q+'%','%'+q+'%');}
 for(const key of ['category','brand']){const value=params.get(key);if(value){conditions.push(`${key}=?`);args.push(value.slice(0,80));}}
 for(const [key,op]of [['min','>='],['max','<=']]){const value=params.get(key);if(value&&/^\d{1,8}(\.\d{1,2})?$/.test(value)){conditions.push(`price${op}?`);args.push(value);}}
 if(params.get('available')==='1')conditions.push('stock>0');
 const sort=({'price-asc':'price ASC,id ASC','price-desc':'price DESC,id DESC',newest:'id DESC',featured:'id ASC'}as Record<string,string>)[params.get('sort')||'featured']||'id ASC';
 const where=conditions.join(' AND ');const count=Number((await rows<{total:number}>(`SELECT COUNT(*) total FROM products WHERE ${where}`,args))[0].total);
 const pages=Math.max(1,Math.ceil(count/8));const page=Math.min(pages,Math.max(1,Number.parseInt(params.get('p')||'1')||1));
 const products=(await rows<Product>(`SELECT * FROM products WHERE ${where} ORDER BY ${sort} LIMIT 8 OFFSET ${(page-1)*8}`,args)).map(imagePath);
 return{products,total:count,page,pages};
}
export async function product(id:number,db:Db=pool(),lock=false){return(await rows<Product>('SELECT * FROM products WHERE id=?'+(lock?' FOR UPDATE':''),[id],db))[0];}
export async function cartLines(s:Session,db:Db=pool()){const out:CartLine[]=[];for(const id of Object.keys(s.data.cart).sort((a,b)=>Number(a)-Number(b))){const p=await product(Number(id),db);if(p&&p.active)out.push({...imagePath(p),qty:s.data.cart[id]});}return out;}
export async function state(s:Session):Promise<StoreState>{const cart=await cartLines(s);const subtotal=cart.reduce((sum,p)=>sum+minor(p.price)*p.qty,0);return{csrf:s.data.csrf,user:await currentUser(s),cart,wishlist:s.data.wishlist,subtotal,shipping:delivery(subtotal),total:subtotal+delivery(subtotal),stripeEnabled:(process.env.STRIPE_SECRET_KEY||'').startsWith('sk_test_')};}
