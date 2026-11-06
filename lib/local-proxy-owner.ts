export const LOCAL_PROXY_OWNER_HEADER='x-tk-local-proxy-authorization';

function equal(left:string,right:string){
 const a=new TextEncoder().encode(left),b=new TextEncoder().encode(right);
 if(a.length!==b.length)return false;
 let difference=0;for(let index=0;index<a.length;index++)difference|=a[index]^b[index];
 return difference===0;
}

export function localProxyOwner(headers:Headers){
 const token=process.env.TK_LOCAL_PROXY_TOKEN||'';
 if(token.length<40)return false;
 return equal(headers.get(LOCAL_PROXY_OWNER_HEADER)||'','Bearer '+token);
}
