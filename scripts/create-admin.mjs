// Explicit owner-invoked setup only. This command is not run by migration or application startup.
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import {randomBytes} from 'node:crypto';
const args=process.argv.slice(2),email=args.find(v=>v.startsWith('--email='))?.slice(8);
if(!args.includes('--confirm-admin-creation')||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
 console.log('Creates a privileged store administrator. Owner approval is required.');
 console.log('Usage: npm run admin:create -- --email=you@example.com --confirm-admin-creation');process.exit(1);
}
const db=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),database:process.env.DB_NAME||'smartcart_ai',user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||''});
try{
 const[existing]=await db.execute('SELECT id FROM users WHERE email=?',[email]);if(existing.length)throw Error('Account already exists. No permissions or credentials were changed.');
 const password=randomBytes(18).toString('base64url');await db.execute("INSERT INTO users(name,email,password_hash,role) VALUES('Store Admin',?,?,'admin')",[email,await bcrypt.hash(password,12)]);
 console.log('Administrator created. Save this local credential privately; it is displayed only now.');console.log('Email:',email);console.log('Password:',password);
}finally{await db.end();}
