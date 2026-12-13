'use client';
import {createContext,useContext,useEffect,useState,useCallback,type ReactNode} from 'react';
import type {StoreState} from '@/lib/types';
type StoreContext={state:StoreState|null;loading:boolean;message:string;setMessage:(s:string)=>void;refresh:()=>Promise<void>;request:<T=Record<string,unknown>>(path:string,body?:unknown)=>Promise<T>};
const Context=createContext<StoreContext|null>(null);
export function StoreProvider({children}:{children:ReactNode}){
 const[state,setState]=useState<StoreState|null>(null),[loading,setLoading]=useState(true),[message,setMessage]=useState('');
 const refresh=useCallback(async()=>{try{const r=await fetch('/api/state',{cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error);setState(data);}catch(e){setMessage(e instanceof Error?e.message:'Unable to connect.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function request<T=Record<string,unknown>>(path:string,body?:unknown):Promise<T>{
  const multipart=body instanceof FormData;const response=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',cache:'no-store',headers:body===undefined?{}:{...(multipart?{}:{'Content-Type':'application/json'}),'X-CSRF-Token':state?.csrf||''},body:body===undefined?undefined:multipart?body:JSON.stringify(body)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed.');if(data.state)setState(data.state);return data as T;
 }
 return<Context.Provider value={{state,loading,message,setMessage,refresh,request}}>{children}</Context.Provider>;
}
export function useStore(){const c=useContext(Context);if(!c)throw Error('Store context unavailable');return c;}
