'use client';
import type {Product} from '@/lib/types';
import {money} from '@/lib/types';
import {minor} from '@/lib/validation';
import {useStore} from './store-context';
import {Icon} from './ui';
export function ProductCard({product:p}:{product:Product}){
 const{state,request,setMessage}=useStore();
 async function act(kind:string){try{await request(kind,{id:p.id,...(kind==='cart'?{qty:1}:{})});setMessage(kind==='cart'?'Added to your bag.':'Wishlist updated.');}catch(e){setMessage((e as Error).message);}}
 return<article className="product-card"><div className="product-photo"><a href={'/product/'+p.id}><img src={p.image} alt={p.name} loading="lazy" width="480" height="480"/></a>{p.badge&&<span className="badge">{p.badge}</span>}<div className="wish-form"><button onClick={()=>act('wishlist')} className={'icon-button '+(state?.wishlist.includes(p.id)?'saved':'')} aria-label={(state?.wishlist.includes(p.id)?'Remove ':'Save ')+p.name}><Icon name="heart"/></button></div></div><div className="product-body"><span className="eyebrow muted">{p.category}</span><h3><a href={'/product/'+p.id}>{p.name}</a></h3><p className="stock">{p.stock?'In stock · Ready to explore':'Currently sold out'}</p><div className="price-row"><strong>{money(minor(p.price))}</strong><button className="add-button" disabled={!p.stock||!state} onClick={()=>act('cart')} aria-label={'Add '+p.name+' to cart'}><Icon name="cart"/></button></div></div></article>;
}
