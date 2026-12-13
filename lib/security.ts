import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import type {NextRequest} from 'next/server';
import {NextResponse} from 'next/server';
import {rows,exec,type Db,pool} from './db';
import type {Customer,SessionData} from './types';
export class AppError extends Error{constructor(message:string,public status=400){super(message);}}
export const randomToken=()=>randomBytes(32).toString('hex');
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export type Session={raw:string;key:string;data:SessionData;fresh:boolean};
export async function session(request:NextRequest):Promise<Session>{
 const raw=request.cookies.get('smartcart_next')?.value;
 if(raw&&/^[a-f0-9]{64}$/.test(raw)){
  const found=(await rows<{data:SessionData|string}>('SELECT data FROM web_sessions WHERE id=? AND expires_at>NOW()',[hash(raw)]))[0];
  if(found)return{raw,key:hash(raw),data:typeof found.data==='string'?JSON.parse(found.data):found.data,fresh:false};
 }
 const id=randomToken();const data:SessionData={csrf:randomToken(),cart:{},wishlist:[],orders:{}};
 await exec('INSERT INTO web_sessions(id,data,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))',[hash(id),JSON.stringify(data)]);
 return{raw:id,key:hash(id),data,fresh:true};
}
export async function sessionDataLocked(s:Session,db:Db){const found=(await rows<{data:SessionData|string}>('SELECT data FROM web_sessions WHERE id=? AND expires_at>NOW() FOR UPDATE',[s.key],db))[0];if(!found)throw new AppError('Session expired. Reload this page.',401);s.data=typeof found.data==='string'?JSON.parse(found.data):found.data;return s.data;}
export async function saveSession(s:Session,db:Db=pool()){await exec('UPDATE web_sessions SET data=? WHERE id=?',[JSON.stringify(s.data),s.key],db);}
export async function rotateSession(s:Session,uid?:number){
 const old=s.key;s.raw=randomToken();s.key=hash(s.raw);s.data.csrf=randomToken();if(uid)s.data.uid=uid;else delete s.data.uid;
 await exec('INSERT INTO web_sessions(id,data,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))',[s.key,JSON.stringify(s.data)]);await exec('DELETE FROM web_sessions WHERE id=?',[old]);s.fresh=true;
}
export function attachSession(response:NextResponse,s:Session){if(s.fresh)response.cookies.set('smartcart_next',s.raw,{httpOnly:true,sameSite:'lax',secure:new URL(process.env.APP_URL||'http://localhost:3000').protocol==='https:',path:'/',maxAge:604800});return response;}
export async function currentUser(s:Session,db:Db=pool()){return s.data.uid?(await rows<Customer>('SELECT id,name,email,role FROM users WHERE id=?',[s.data.uid],db))[0]??null:null;}
export async function requireUser(s:Session,admin=false){const u=await currentUser(s);if(!u)throw new AppError('Please sign in.',401);if(admin&&u.role!=='admin')throw new AppError('Administrator access required.',403);return u;}
export function protectMutation(request:NextRequest,s:Session){const origin=request.headers.get('origin');const expected=new URL(process.env.APP_URL||'http://localhost:3000').origin;if(origin!==expected)throw new AppError('Request origin rejected.',403);const csrf=request.headers.get('x-csrf-token')||'';if(!equal(csrf,s.data.csrf))throw new AppError('Your session expired. Reload and try again.',403);}
export async function loginAttempt(email:string,request:NextRequest){
 // No proxy headers are trusted for client identity; limit per email, plus a global backstop.
 const identity=hash('next-login|'+email);
 const count=(await rows<{attempts:number}>('SELECT COUNT(*) attempts FROM login_attempts WHERE identity=? AND attempted_at>DATE_SUB(NOW(),INTERVAL 15 MINUTE)',[identity]))[0];
 const all=(await rows<{attempts:number}>('SELECT COUNT(*) attempts FROM login_attempts WHERE attempted_at>DATE_SUB(NOW(),INTERVAL 1 MINUTE)'))[0];
 if(Number(count.attempts)>=8||Number(all.attempts)>=100)throw new AppError('Too many attempts. Try again later.',429);
 await exec('INSERT INTO login_attempts(identity) VALUES(?)',[identity]);void request;
}
