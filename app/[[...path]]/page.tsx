import {Storefront} from '@/components/storefront';
import {notFound} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{path?:string[]}>}){const path=(await params).path||[];if(path.length){const view=path[0];if(['product','orders'].includes(view)){if(path.length!==2||!(view==='product'?/^\d+$/.test(path[1]):/^SC-[A-F0-9]{10}$/.test(path[1])))notFound();}else if(path.length!==1||!['catalog','finder','wishlist','cart','checkout','login','register','account','support','policy'].includes(view))notFound();}return<Storefront/>;}
