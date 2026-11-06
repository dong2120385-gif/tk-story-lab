import {env} from 'cloudflare:workers';
import {requireNativeOwner} from '@/lib/native-session';
import {issueOwnerDeviceSession,ownerDeviceCookie} from '@/lib/owner-device-session';

export const dynamic='force-dynamic';
const PREFIX='tk-private/device-handoff/';
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(byte=>byte.toString(16).padStart(2,'0')).join('');
const safeReturn=(value:string|null)=>value?.startsWith('/')&&!value.startsWith('//')?value:'/rh-native/zh-cn/ai-comic';

export async function GET(request:Request){
 const url=new URL(request.url),code=url.searchParams.get('code');
 if(code){
  const key=PREFIX+await hash(code),object=await env.BUCKET?.get(key);
  if(!object)return new Response('本机授权已失效，请重新发起。',{status:403});
  const gate=await object.json<{userId:string;expiresAt:number;returnTo:string}>();await env.BUCKET?.delete(key);
  if(gate.expiresAt<Date.now()||gate.userId!==process.env.TK_STORY_OWNER_USER_ID)return new Response('本机授权已失效，请重新发起。',{status:403});
  const session=await issueOwnerDeviceSession(gate.userId),headers=new Headers({'Location':safeReturn(gate.returnTo),'Cache-Control':'private, no-store','Set-Cookie':ownerDeviceCookie(session)});
  return new Response(null,{status:303,headers});
 }
 const owner=await requireNativeOwner(),nonce=crypto.randomUUID()+crypto.randomUUID(),key=PREFIX+await hash(nonce),returnTo=safeReturn(url.searchParams.get('returnTo'));
 await env.BUCKET?.put(key,JSON.stringify({userId:owner.userId,expiresAt:Date.now()+5*60_000,returnTo}),{httpMetadata:{contentType:'application/json'}});
 return Response.json({open:new URL('/api/runninghub/device-session?code='+encodeURIComponent(nonce),url.origin).href,expiresAt:Date.now()+5*60_000},{headers:{'Cache-Control':'private, no-store'}});
}
