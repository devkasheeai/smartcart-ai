import mysql,{type PoolConnection,type RowDataPacket,type ResultSetHeader} from 'mysql2/promise';
const globalDb=globalThis as unknown as {smartcartPool?:mysql.Pool};
export function pool(){return globalDb.smartcartPool??=(mysql.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',database:process.env.DB_NAME||'smartcart_ai',ssl:process.env.DB_SSL==='1'?{minVersion:'TLSv1.2',rejectUnauthorized:true}:undefined,connectionLimit:process.env.VERCEL?2:8,charset:'utf8mb4',timezone:'Z',dateStrings:true,decimalNumbers:false}));}
export type Db=PoolConnection|mysql.Pool;
export type SqlValue=string|number|boolean|null|Date|Buffer;
export async function rows<T>(sql:string,args:SqlValue[]=[],db:Db=pool()):Promise<T[]>{const[result]=await db.execute<RowDataPacket[]>(sql,args);return result as T[];}
export async function exec(sql:string,args:SqlValue[]=[],db:Db=pool()){const[result]=await db.execute<ResultSetHeader>(sql,args);return result;}
export async function transaction<T>(work:(connection:PoolConnection)=>Promise<T>):Promise<T>{const c=await pool().getConnection();try{await c.beginTransaction();const result=await work(c);await c.commit();return result;}catch(error){await c.rollback();throw error;}finally{c.release();}}
