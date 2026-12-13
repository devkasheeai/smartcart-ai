import {NextRequest,NextResponse} from 'next/server';
import {stripeClient,applyStripeSession} from '@/lib/payments';
export const runtime='nodejs';
export async function POST(request:NextRequest){
 const secret=process.env.STRIPE_WEBHOOK_SECRET;if(!secret)return NextResponse.json({error:'Webhook signing secret not configured'},{status:503});
 const payload=await request.text();if(Buffer.byteLength(payload)>1048576)return new NextResponse(null,{status:413});
 let event;
 try{event=stripeClient().webhooks.constructEvent(payload,request.headers.get('stripe-signature')||'',secret);if(event.livemode)throw new Error('Live event');}catch{return NextResponse.json({error:'Invalid signature or mode'},{status:400});}
 try{
  if(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded'].includes(event.type)){
   const object=event.data.object as {id:string};if(!object.id.startsWith('cs_test_'))throw new Error('Invalid session');
   await applyStripeSession(await stripeClient().checkout.sessions.retrieve(object.id),{id:event.id,type:event.type});
  }
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:'Payment update deferred; retry event'},{status:500});}
}
