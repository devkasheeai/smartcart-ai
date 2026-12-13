import {NextResponse} from 'next/server';
import {rows} from '../../../lib/db';
export const runtime='nodejs';
export async function GET(_:Request,{params}:{params:Promise<{file:string}>}){const{file}=await params;if(!/^[a-f0-9]{64}\.(jpg|png|webp)$/.test(file))return new NextResponse(null,{status:404});try{const asset=(await rows<{mime:string;data:Buffer}>('SELECT mime,data FROM media_assets WHERE name=?',[file]))[0];if(!asset)return new NextResponse(null,{status:404});return new NextResponse(Uint8Array.from(asset.data),{headers:{'Content-Type':asset.mime,'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400'}});}catch{return new NextResponse(null,{status:404});}}
