import {env} from 'cloudflare:workers';

const BASE=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');
const KEY='tk-private/story-auto-session.json';
const BINDING_KEY='tk-private/story-auto-session-binding.json';
type Session={token:string;refreshToken?:string;userId:string;expiresAt:number};
let pending:Promise<string>|undefined,memo:Session|undefined,lastFailure=0;
function tokenClaims(token:string){try{return JSON.parse(atob(token.replace(/^Bearer\s+/i,'').trim().split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))}catch{return {}}}
function b64(value:Uint8Array){let text='';for(const byte of value)text+=String.fromCharCode(byte);return btoa(text)}
function unb64(value:string){return Uint8Array.from(atob(value),char=>char.charCodeAt(0))}
async function encryptionKey(secret:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('tk-ru-agent-v1:'+secret));return crypto.subtle.importKey('raw',digest,'AES-GCM',false,['encrypt','decrypt'])}
// Keep the official account session independent from the local workflow receiver.
// The recovery key is stable across receiver reinstalls/rotations, while older
// records encrypted with the receiver token remain readable during migration.
function secrets(){return[process.env.TK_STORY_SESSION_RECOVERY_KEY,process.env.TK_WORKFLOW_RECEIVER_TOKEN].filter((value,index,items):value is string=>Boolean(value)&&items.indexOf(value)===index)}
async function key(){const secret=secrets()[0];if(!secret)throw Error('STORY_SESSION_ENCRYPTION_UNAVAILABLE');return encryptionKey(secret)}
async function read(name:string):Promise<Session|null>{try{const object=await env.BUCKET?.get(name);if(!object)return null;const saved=await object.json<any>();for(const secret of secrets())try{const value=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(saved.iv)},await encryptionKey(secret),unb64(saved.cipher)))),claims=tokenClaims(value.token||'');return{...value,userId:String(value.userId||claims.sub||''),expiresAt:Number(value.expiresAt||Number(claims.exp)*1000)}}catch{}return null}catch{return null}}
async function save(session:Session){if(!env.BUCKET)throw Error('STORY_SESSION_STORAGE_UNAVAILABLE');const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),new TextEncoder().encode(JSON.stringify(session)));await env.BUCKET.put(KEY,JSON.stringify({iv:b64(iv),cipher:b64(new Uint8Array(cipher))}),{httpMetadata:{contentType:'application/json'}});memo=session}
async function boundUserId(){try{const object=await env.BUCKET?.get(BINDING_KEY);if(!object)return'';const value=await object.json<any>();return String(value?.userId||'')}catch{return''}}
async function request(path:string,token:string,body:unknown){const response=await fetch(BASE+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'User-Language':'zh'},body:JSON.stringify(body),redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});const result=await response.json().catch(()=>null) as any;return{ok:response.ok&&result?.code===0,data:result?.data,code:String(result?.code??response.status),message:String(result?.msg||'').replace(/eyJ[A-Za-z0-9_.-]+/g,'[redacted]').slice(0,100)}}
function report(source:string,stage:string,result:string){console.info('TK automatic session',JSON.stringify({source,stage,result}))}
async function verify(session:Session,expected:string,source:string){if(session.userId!==expected||String(tokenClaims(session.token).sub||'')!==expected){report(source,'identity','MISMATCH');return false}const result=await request('/uc/getUserInfo',session.token,{userId:expected});const valid=result.ok&&String(result.data?.id||'')===expected;report(source,'verify',valid?'OK':result.code+':'+result.message);return valid}
async function renew(session:Session,expected:string,source:string):Promise<Session|null>{
 const token=session.refreshToken||session.token;
 const result=await request('/uc/token/refresh',token,{});
 if(!result.ok||typeof result.data?.access_token!=='string'){report(source,'refresh',result.code+':'+result.message);return null}
 const claims=tokenClaims(result.data.access_token),next={token:result.data.access_token,refreshToken:result.data.refresh_token||session.refreshToken,userId:String(claims.sub||''),expiresAt:Number(claims.exp)*1000};
 if(!await verify(next,expected,source+':renewed'))return null;await save(next);return next;
}
async function recover(expected:string,configured:Session,force:boolean){
 const stored=await read(KEY),story=await read('tk-private/ru-storyboard-agent/story-authorization.json'),ru=await read('tk-private/ru-storyboard-agent/authorization.json');
 const candidates:Array<[string,Session|null]>=[['automatic',stored],['existing-story',story],['existing-ru',ru],['original',configured]];
 const seen=new Set<string>();
 for(const [source,session] of candidates){
  if(!session?.token||seen.has(session.token))continue;seen.add(session.token);
  if(session.userId!==expected){report(source,'identity','MISMATCH');continue}
  try{
   if(!force&&session.expiresAt>Date.now()&&await verify(session,expected,source)){
    if(session.expiresAt<Date.now()+600000&&session.refreshToken){const renewed=await renew(session,expected,source);if(renewed)return renewed.token}
    await save(session);return session.token;
   }
   const renewed=await renew(session,expected,source);if(renewed)return renewed.token;
  }catch{report(source,'transport','UNAVAILABLE')}
 }
 lastFailure=Date.now();throw Error('STORY_AUTO_SESSION_UNAVAILABLE');
}
export async function getStoryAccessToken(force=false):Promise<string>{
 const token=(process.env.RUNNINGHUB_STORY_ACCESS_TOKEN||'').replace(/^Bearer\s+/i,'').trim(),claims=tokenClaims(token),expected=await boundUserId()||process.env.RUNNINGHUB_STORY_USER_ID||String(claims.sub||'');
 if(!expected)throw Error('CONNECTED_ID_UNAVAILABLE');
 if(!force&&memo&&memo.expiresAt>Date.now()+600000)return memo.token;
 if(!force&&Date.now()-lastFailure<30000)throw Error('STORY_AUTO_SESSION_UNAVAILABLE');
 if(pending)return pending;
 pending=recover(expected,{token,userId:expected,expiresAt:Number(claims.exp)*1000},force);try{return await pending}finally{pending=undefined}
}

export async function connectStorySession(input:{token:string;refreshToken?:string;expiresAt?:number}){
 const token=String(input.token||'').replace(/^Bearer\s+/i,'').trim(),claims=tokenClaims(token),userId=String(claims.sub||'');
 if(!token||!userId)throw Error('STORY_SESSION_INVALID');
 const session:Session={token,refreshToken:String(input.refreshToken||'').trim()||undefined,userId,expiresAt:Number(input.expiresAt||Number(claims.exp)*1000)};
 if(!await verify(session,userId,'browser-handoff'))throw Error('STORY_SESSION_REJECTED');
 await save(session);await env.BUCKET?.put(BINDING_KEY,JSON.stringify({userId,connectedAt:Date.now()}),{httpMetadata:{contentType:'application/json'}});lastFailure=0;
 return{userId,expiresAt:session.expiresAt};
}
