import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--module','commonjs','--moduleResolution','node','--esModuleInterop','--target','ES2022','--skipLibCheck','--rootDir','.','--outDir','.cache/runtime','lib/payments.ts'],{stdio:'inherit'});
const require=createRequire(import.meta.url);
const{rows,pool}=require('../.cache/runtime/lib/db.js');
const{beginPayment,refreshPayment}=require('../.cache/runtime/lib/payments.js');
try{
 const orders=await rows("SELECT * FROM orders WHERE payment_method='stripe' AND payment_status='pending' ORDER BY id LIMIT 100");
 for(let order of orders)try{
  if(!order.stripe_session_id){await beginPayment(order);order=(await rows('SELECT * FROM orders WHERE id=?',[order.id]))[0];}
  const updated=await refreshPayment(order);console.log(updated.reference,updated.payment_status);
 }catch{console.log(order.reference,'reconciliation deferred; stock remains reserved pending verification');}
}finally{await pool().end();}
