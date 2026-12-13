export type Product={id:number;name:string;category:string;brand:string;price:string;stock:number;image:string;description:string;specs:string;badge:string;active:number;created_at?:string};
export type Customer={id:number;name:string;email:string;role:'customer'|'admin'};
export type CartLine=Product&{qty:number};
export type SessionData={csrf:string;uid?:number;cart:Record<string,number>;wishlist:number[];orders:Record<string,string>};
export type StoreState={csrf:string;user:Customer|null;cart:CartLine[];wishlist:number[];subtotal:number;shipping:number;total:number;stripeEnabled:boolean};
export type Order={id:number;reference:string;user_id:number|null;guest_token:string;name:string;email:string;phone:string;city:string;address:string;postal_code:string;notes:string;subtotal:string;shipping:string;total:string;status:string;payment_method:'cod'|'stripe';payment_status:string;stripe_session_id:string|null;stripe_payment_intent:string|null;payment_expires_at:number|null;created_at:string;paid_at:string|null;idempotency_key:string};
export type OrderItem={id:number;order_id:number;product_id:number;name:string;price:string;quantity:number};
export const money=(minor:number)=>'PKR '+(minor/100).toLocaleString('en-PK',{maximumFractionDigits:2});
