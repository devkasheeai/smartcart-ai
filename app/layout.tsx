import type {Metadata} from 'next';
import './globals.css';
import {StoreProvider} from '@/components/store-context';
export const metadata:Metadata={title:'SmartCart AI — Good finds. Smarter living.',description:'Thoughtful technology and everyday essentials. A local Next.js demonstration store.',robots:{index:false,follow:false}};
export default function Layout({children}:{children:React.ReactNode}){return<html lang="en"><body><StoreProvider>{children}</StoreProvider></body></html>;}
