import mysql from 'mysql2/promise';
import {readFile} from 'node:fs/promises';
const name=process.env.DB_NAME||'smartcart_ai';if(!/^[a-zA-Z0-9_]+$/.test(name))throw Error('Invalid database name');
const c=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',ssl:process.env.DB_SSL==='1'?{minVersion:'TLSv1.2',rejectUnauthorized:true}:undefined,charset:'utf8mb4'});
try{
 const sql=(await readFile(new URL('../database/schema.sql',import.meta.url),'utf8')).replaceAll('smartcart_ai',name);
 for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await c.query(statement);
 const [before]=await c.query('SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM products) products,(SELECT COUNT(*) FROM orders) orders');
 const[cols]=await c.query('SHOW COLUMNS FROM orders');const existing=cols.map(v=>v.Field);
 const additions={payment_method:"VARCHAR(12) NOT NULL DEFAULT 'cod'",payment_status:"VARCHAR(20) NOT NULL DEFAULT 'unpaid'",stripe_session_id:'VARCHAR(255) NULL',stripe_payment_intent:'VARCHAR(255) NULL',payment_expires_at:'BIGINT UNSIGNED NULL',paid_at:'TIMESTAMP NULL DEFAULT NULL'};
 for(const [column,definition]of Object.entries(additions))if(!existing.includes(column))await c.query(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
 const[indexes]=await c.query('SHOW INDEX FROM orders');if(!indexes.some(i=>i.Key_name==='stripe_session_unique'))await c.query('ALTER TABLE orders ADD UNIQUE KEY stripe_session_unique(stripe_session_id)');
 await c.query('CREATE TABLE IF NOT EXISTS payment_events(event_id VARCHAR(255) PRIMARY KEY,event_type VARCHAR(120) NOT NULL,processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
 await c.query('CREATE TABLE IF NOT EXISTS web_sessions(id CHAR(64) PRIMARY KEY,data JSON NOT NULL,expires_at TIMESTAMP NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(expires_at)) ENGINE=InnoDB');
 if(Number(before[0].products)===0){const seed=JSON.parse((await readFile(new URL('../database/seed-products.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''));for(const p of seed)await c.execute('INSERT INTO products(name,category,brand,price,stock,image,description,specs,badge) VALUES(?,?,?,?,?,?,?,?,?)',p);}
 const[after]=await c.query('SELECT (SELECT COUNT(*) FROM users) users,(SELECT COUNT(*) FROM products) products,(SELECT COUNT(*) FROM orders) orders');
 console.log('Next.js MySQL schema ready. Existing records preserved.',{before:before[0],after:after[0]});
}finally{await c.end();}
