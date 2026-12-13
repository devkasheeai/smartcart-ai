'use client';
export default function ErrorView({reset}:{reset:()=>void}){return<main className="container"><section className="empty-state spaced"><h1>Something interrupted your visit.</h1><p>Please retry. If the issue continues, check the local MySQL service and application log.</p><button className="button" onClick={reset}>Try again</button></section></main>;}
