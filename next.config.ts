import type { NextConfig } from 'next';
const config:NextConfig={distDir:process.env.NEXT_BUILD_DIR||'.next',poweredByHeader:false,serverExternalPackages:['mysql2','bcryptjs'],async headers(){return[{source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]}]}};
export default config;
