import {env} from 'cloudflare:workers';

export const DUCK_BRIDGE_ROOT='tk-private/duck-bridge/';
export type DuckBridgeDevice={id:string;userId:string;name:string;createdAt:string;lastSeenAt?:string;revokedAt?:string;version?:string};
export type DuckBridgeJob={id:string;userId:string;status:'QUEUED'|'PROCESSING'|'RESULT'|'READY'|'FAILED'|'CANCELED';createdAt:string;updatedAt:string;prompt:string;ratio:string;references:string[];target:'asset'|'storyboard'|'blocking'|'storyboard-grid'|'toolbox';fields:Record<string,string>;slot:string;deviceId?:string;claimedAt?:string;resultKey?:string;resultMime?:string;imageUrl?:string;upstreamId?:string;gridRecord?:Record<string,any>;errorMessage?:string;deleted?:boolean;queueKey:string};

const bucket=()=>{if(!env.BUCKET)throw Error('Duck 生图桥存储不可用');return env.BUCKET};
const encode=(bytes:Uint8Array)=>{let value='';for(const byte of bytes)value+=String.fromCharCode(byte);return btoa(value).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const random=(size:number)=>encode(crypto.getRandomValues(new Uint8Array(size)));
export const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(byte=>byte.toString(16).padStart(2,'0')).join('');
const userSegment=(value:string)=>encodeURIComponent(value);
const deviceKey=(userId:string,id:string)=>DUCK_BRIDGE_ROOT+'devices/'+userSegment(userId)+'/'+id+'.json';
const tokenKey=async(token:string)=>DUCK_BRIDGE_ROOT+'tokens/'+await hash(token)+'.json';
const pairingKey=async(code:string)=>DUCK_BRIDGE_ROOT+'pairings/'+await hash(normalizePairingCode(code))+'.json';
const jobKey=(job:DuckBridgeJob|string,userId?:string)=>DUCK_BRIDGE_ROOT+'jobs/'+userSegment(typeof job==='string'?String(userId):job.userId)+'/'+(typeof job==='string'?job:job.id)+'.json';
const claimKey=(id:string)=>DUCK_BRIDGE_ROOT+'claims/'+id+'.json';
const pendingKey=async(userId:string,slot:string)=>DUCK_BRIDGE_ROOT+'pending/'+userSegment(userId)+'/'+await hash(slot)+'.json';
const normalizePairingCode=(value:string)=>String(value||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase();

async function readJson<T>(key:string){const object=await bucket().get(key);return object?object.json<T>():null}
async function putJson(key:string,value:unknown,options?:R2PutOptions){return bucket().put(key,JSON.stringify(value),{httpMetadata:{contentType:'application/json'},...options})}

export async function createDuckPairing(userId:string){
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',raw=Array.from(crypto.getRandomValues(new Uint8Array(20)),byte=>alphabet[byte%alphabet.length]).join(''),code=raw.match(/.{4}/g)!.join('-'),expiresAt=Date.now()+10*60_000;
 await putJson(await pairingKey(code),{userId,expiresAt,createdAt:new Date().toISOString()});
 return {code,expiresAt};
}

export async function redeemDuckPairing(code:string,name:string,version='1'){
 const key=await pairingKey(code),object=await bucket().get(key);if(!object)throw Error('设备绑定码无效或已使用');
 const pairing=await object.json<{userId:string;expiresAt:number}>();await bucket().delete(key);if(!pairing.userId||pairing.expiresAt<Date.now())throw Error('设备绑定码已过期');
 const id=crypto.randomUUID(),token='tkduck_'+random(36),now=new Date().toISOString(),device:DuckBridgeDevice={id,userId:pairing.userId,name:String(name||'Windows 电脑').trim().slice(0,80)||'Windows 电脑',createdAt:now,lastSeenAt:now,version:String(version||'1').slice(0,20)};
 await Promise.all([putJson(deviceKey(device.userId,id),device),putJson(await tokenKey(token),{userId:device.userId,deviceId:id,createdAt:now})]);
 return {device,token};
}

export async function authorizeDuckDevice(request:Request){
 const authorization=request.headers.get('authorization')||'',token=request.headers.get('x-tk-duck-device-token')||(authorization.startsWith('Bearer tkduck_')?authorization.slice(7):'');if(!/^tkduck_[A-Za-z0-9_-]{20,}$/.test(token))throw Error('设备令牌无效');
 const index=await readJson<{userId:string;deviceId:string}>(await tokenKey(token));if(!index)throw Error('设备令牌无效');
 const device=await readJson<DuckBridgeDevice>(deviceKey(index.userId,index.deviceId));if(!device||device.revokedAt)throw Error('设备已解绑');
 device.lastSeenAt=new Date().toISOString();device.version=request.headers.get('x-tk-duck-bridge-version')?.slice(0,20)||device.version;await putJson(deviceKey(device.userId,device.id),device);
 return device;
}

export async function listDuckDevices(userId:string){
 const page=await bucket().list({prefix:DUCK_BRIDGE_ROOT+'devices/'+userSegment(userId)+'/',limit:100});
 return (await Promise.all(page.objects.map(item=>readJson<DuckBridgeDevice>(item.key)))).filter((item):item is DuckBridgeDevice=>Boolean(item)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}

export async function revokeDuckDevice(userId:string,id:string){
 const key=deviceKey(userId,id),device=await readJson<DuckBridgeDevice>(key);if(!device)throw Error('没有找到该设备');device.revokedAt=new Date().toISOString();await putJson(key,device);return device;
}

export async function hasOnlineDuckDevice(userId:string){
 const devices=await listDuckDevices(userId),threshold=Date.now()-90_000;return devices.some(device=>!device.revokedAt&&Date.parse(device.lastSeenAt||'')>=threshold);
}

export async function createDuckJob(input:Omit<DuckBridgeJob,'id'|'status'|'createdAt'|'updatedAt'|'queueKey'>){
 if(!await hasOnlineDuckDevice(input.userId))throw Error('本机 Duck 生图桥离线，请先启动已绑定电脑上的 TK Duck Image Bridge');
 const now=new Date().toISOString(),id='tk-duck:'+crypto.randomUUID(),queueKey=DUCK_BRIDGE_ROOT+'queue/'+userSegment(input.userId)+'/'+String(Date.now()).padStart(13,'0')+'-'+id.slice(8)+'.json',job:DuckBridgeJob={...input,id,status:'QUEUED',createdAt:now,updatedAt:now,queueKey};
 const gate=await pendingKey(input.userId,input.slot),claimed=await putJson(gate,{id},{onlyIf:new Headers({'If-None-Match':'*'})});if(!claimed){const active=await readJson<{id:string}>(gate);throw Error('此图片已有 Duck 生图任务，未重复生成：'+String(active?.id||''))}
 await Promise.all([putJson(jobKey(job),job),putJson(queueKey,{id,userId:job.userId}),...(['storyboard','blocking','storyboard-grid'].includes(job.target)?[putJson(DUCK_BRIDGE_ROOT+'shots/'+job.target+'/'+job.fields.shotId+'/'+job.id+'.json',{userId:job.userId})]:[])]);return job;
}

export async function readDuckJob(userId:string,id:string){if(!/^tk-duck:[a-f0-9-]{36}$/.test(id))throw Error('Duck 任务编号无效');const job=await readJson<DuckBridgeJob>(jobKey(id,userId));if(!job)throw Error('Duck 生图任务不存在');return job}
export async function saveDuckJob(job:DuckBridgeJob){job.updatedAt=new Date().toISOString();await putJson(jobKey(job),job)}
export async function releaseDuckJob(job:DuckBridgeJob){
 await Promise.all([bucket().delete(job.queueKey),bucket().delete(claimKey(job.id))]);const gate=await pendingKey(job.userId,job.slot),current=await readJson<{id:string}>(gate);if(current?.id===job.id)await bucket().delete(gate);
}

export async function pollDuckJob(device:DuckBridgeDevice){
 const prefix=DUCK_BRIDGE_ROOT+'queue/'+userSegment(device.userId)+'/',page=await bucket().list({prefix,limit:25});
 for(const item of page.objects){const queued=await readJson<{id:string;userId:string}>(item.key);if(!queued?.id)continue;let job:DuckBridgeJob;try{job=await readDuckJob(device.userId,queued.id)}catch{await bucket().delete(item.key);continue}
  if(!['QUEUED','PROCESSING'].includes(job.status)){await releaseDuckJob(job);continue}
  const claim=await readJson<{deviceId:string;claimedAt:string}>(claimKey(job.id));if(claim&&Date.now()-Date.parse(claim.claimedAt)<150_000&&claim.deviceId!==device.id)continue;if(claim)await bucket().delete(claimKey(job.id));
  const claimedAt=new Date().toISOString(),won=await putJson(claimKey(job.id),{deviceId:device.id,claimedAt},{onlyIf:new Headers({'If-None-Match':'*'})});if(!won)continue;job.status='PROCESSING';job.deviceId=device.id;job.claimedAt=claimedAt;await saveDuckJob(job);return job;
 }
 return null;
}

export async function completeDuckJob(device:DuckBridgeDevice,id:string,request:Request){
 const job=await readDuckJob(device.userId,id);if(job.deviceId!==device.id||job.status!=='PROCESSING')throw Error('任务不属于当前设备');const type=(request.headers.get('content-type')||'').split(';')[0].trim();if(!['image/jpeg','image/png','image/webp'].includes(type))throw Error('Duck 成品格式无效');
 const bytes=await request.arrayBuffer();if(bytes.byteLength<32||bytes.byteLength>20*1024*1024)throw Error('Duck 成品大小无效');const resultKey=DUCK_BRIDGE_ROOT+'results/'+job.id+'.'+(type==='image/png'?'png':type==='image/webp'?'webp':'jpg');await bucket().put(resultKey,bytes,{httpMetadata:{contentType:type}});job.resultKey=resultKey;job.resultMime=type;job.status='RESULT';job.errorMessage=undefined;await saveDuckJob(job);await releaseDuckJob(job);return job;
}

export async function failDuckJob(device:DuckBridgeDevice,id:string,message:string){const job=await readDuckJob(device.userId,id);if(job.deviceId!==device.id)throw Error('任务不属于当前设备');job.status='FAILED';job.errorMessage=String(message||'本机 Duck 生图失败').slice(0,500);await saveDuckJob(job);await releaseDuckJob(job);return job}

export async function duckJobsForShot(userId:string,kind:string,shotId:string){const page=await bucket().list({prefix:DUCK_BRIDGE_ROOT+'shots/'+kind+'/'+shotId+'/',limit:100});const jobs:DuckBridgeJob[]=[];for(const item of page.objects){const index=await readJson<{userId:string}>(item.key);if(index?.userId===userId)try{jobs.push(await readDuckJob(userId,item.key.split('/').pop()!.replace(/\.json$/,'')))}catch{}}return jobs.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))}
export async function duckResult(job:DuckBridgeJob){if(!job.resultKey)return null;return bucket().get(job.resultKey)}
