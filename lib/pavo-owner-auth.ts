import {requireNativeOwner} from './native-session';
import {pavoToken,PavoError,checkFreeModel} from './pavo';
import {env} from 'cloudflare:workers';
const KEY='tk-private/pavo/owner-authorization.json';
const b64=(bytes:Uint8Array)=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
const unb64=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function encryptionKey(){const secret=process.env.TK_WORKFLOW_RECEIVER_TOKEN;if(!secret)throw new PavoError('Pavo 授权加密配置不可用',503);return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tk-pavo-owner-v1:'+secret)),'AES-GCM',false,['encrypt','decrypt'])}
/** Persist only a credential that this provider has actually accepted. */
export async function rememberPavoOwnerToken(token:string){
 try{await requireNativeOwner()}catch{return false}
 await checkFreeModel('image',token);if(!env.BUCKET)throw new PavoError('Pavo 授权保存不可用',503);
 const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(),new TextEncoder().encode(token));await env.BUCKET.put(KEY,JSON.stringify({iv:b64(iv),cipher:b64(new Uint8Array(cipher)),verifiedAt:new Date().toISOString()}),{httpMetadata:{contentType:'application/json'}});return true;
}
export async function forgetPavoOwnerToken(){try{await requireNativeOwner()}catch{return false}await env.BUCKET?.delete(KEY);return true}
/** Story's Authorization header is a separate login and must never reach Pavo. */
export async function pavoOwnerToken(request:Request){
 const pathname=new URL(request.url).pathname;
 if(/^\/api\/pavo(?:\/|$)/.test(pathname)&&request.headers.get('Authorization'))return pavoToken(request);
 try{await requireNativeOwner()}catch{throw new PavoError('请以 TK 所有者账号登录后使用已连接的 Pavo 授权',401)}
 const saved=await env.BUCKET?.get(KEY);if(saved){try{const record=await saved.json<{iv:string;cipher:string}>();return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(record.iv)},await encryptionKey(),unb64(record.cipher)))}catch{throw new PavoError('已保存的 Pavo 授权无法读取，请重新连接',401)}}
 // Credentials for Story/RH in the incoming header are unrelated to this provider.
 return pavoToken(new Request(request.url,{headers:{Cookie:request.headers.get('Cookie')||''}}));
}
