import {env} from 'cloudflare:workers';
import {requireNativeOwner} from '@/lib/native-session';
import {connectStorySession} from '@/lib/story-auto-session';

export const dynamic='force-dynamic';
const ALLOWED=new Set([
 'https://www.runninghub.ai',
 'https://story.runninghub.ai',
 'https://www.runninghub.cn',
 'https://story.runninghub.cn',
]);
const PREFIX='tk-private/story-handoff/';
const cors=(origin:string)=>({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Cache-Control':'private, no-store','Vary':'Origin'});
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');

export async function GET(){
 await requireNativeOwner();
 const nonce=crypto.randomUUID()+crypto.randomUUID(),key=PREFIX+await hash(nonce);
 await env.BUCKET?.put(key,JSON.stringify({expiresAt:Date.now()+5*60_000}),{httpMetadata:{contentType:'application/json'}});
 return Response.json({nonce,expiresAt:Date.now()+5*60_000},{headers:{'Cache-Control':'private, no-store'}});
}

export async function OPTIONS(request:Request){const origin=request.headers.get('origin')||'';return new Response(null,{status:ALLOWED.has(origin)?204:403,headers:ALLOWED.has(origin)?cors(origin):undefined})}

export async function POST(request:Request){
 const origin=request.headers.get('origin')||'',sameOrigin=origin===new URL(request.url).origin;
 if(!ALLOWED.has(origin)&&!sameOrigin)return Response.json({error:'ORIGIN_REJECTED'},{status:403});
 const headers=ALLOWED.has(origin)?cors(origin):{'Cache-Control':'private, no-store'};
 try{
  const body=await request.json() as Record<string,unknown>;
  if(sameOrigin){
   await requireNativeOwner();
  }else{
   const nonce=String(body.nonce||''),key=PREFIX+await hash(nonce),object=await env.BUCKET?.get(key);
   if(!nonce||!object)return Response.json({error:'HANDOFF_EXPIRED'},{status:403,headers});
   const gate=await object.json<{expiresAt?:number}>();await env.BUCKET?.delete(key);
   if(Number(gate?.expiresAt||0)<Date.now())return Response.json({error:'HANDOFF_EXPIRED'},{status:403,headers});
  }
  const connected=await connectStorySession({token:String(body.token||''),refreshToken:String(body.refreshToken||''),expiresAt:Number(body.expiresAt||0)});
  return Response.json({connected:true,userId:connected.userId,expiresAt:connected.expiresAt},{headers});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'HANDOFF_FAILED'},{status:400,headers})}
}
