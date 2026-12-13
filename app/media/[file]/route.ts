import {NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export const runtime='nodejs';
export async function GET(_:Request,{params}:{params:Promise<{file:string}>}){const{file}=await params;if(!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(file))return new NextResponse(null,{status:404});try{const data=await readFile(path.join(process.cwd(),'storage','uploads',file));return new NextResponse(data,{headers:{'Content-Type':file.endsWith('.png')?'image/png':file.endsWith('.webp')?'image/webp':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400'}});}catch{return new NextResponse(null,{status:404});}}
