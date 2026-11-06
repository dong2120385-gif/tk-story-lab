import {isPromptValidationRejection,PROMPT_VALIDATION_NOTICE} from './prompt-validation-error';
import {RH_ENHANCED_MODEL_ID} from './rh-enhanced-model';
import {env} from 'cloudflare:workers';

export type NativeWorkflowRecord={
 id:string;episodeId:string;shotId:string;shotIndex:number;taskId?:string;projectId?:string;material?:boolean;referenceAssetIds?:string[];
 status:'SUBMITTING'|'QUEUED'|'RUNNING'|'DONE'|'FAILED'|'UNKNOWN';
 createdAt:string;updatedAt:string;videoUrl?:string;error?:string;deleted?:boolean;statusCheckedAt?:string;missingTaskSince?:string;missingTaskChecks?:number;
 marked?:boolean;selected?:boolean;editConfig?:unknown;durationActual?:number;actualFirstFrameImageUrl?:string;mediaProbe?:Record<string,unknown>;origin?:'tk-local-edit'|'tk-legacy-import';localMediaKey?:string;sourceRecordId?:string;
 promptSnapshot:Record<string,unknown>;continuitySource?:Record<string,unknown>;capturedMediaKey?:string;captureEvidence?:Record<string,unknown>;submissionStage?:string;submissionError?:string;submissionResolution?:Record<string,unknown>;provider?:'runninghub'|'runninghub-enhanced'|'byteplus';
};
const ROOT='tk-private/native-videos/';
function bucket(){if(!env.BUCKET)throw new Error('TK 视频记录存储不可用；未提交任务。');return env.BUCKET}
function safe(value:string){if(!/^[a-zA-Z0-9:_-]{1,160}$/.test(value))throw new Error('无效的 TK 视频记录编号');return value}
function key(episodeId:string,id:string){return ROOT+safe(episodeId)+'/records/'+safe(id)+'.json'}
export function isBalanceRejection(message?:string){
 return /^(?:RunningHub \/task\/create（HTTP \d{3}，业务码 -?\d+）：)?NOT_ENOUGH_BALANCE$/.test(message||'');
}
export const TASK_LIMIT_NOTICE='国内 Plus 当前任务数已达上限，本次未创建任务。请等已有任务结束后再提交。';
export function isTaskLimitRejection(message?:string){return /^(?:RunningHub|TK) \/task\/create（HTTP 200，业务码 423）：\s*CREATE_MAX_TASKS_LIMIT$/.test(message||'')}
export function isCreateRejection(message?:string){
 return isPromptValidationRejection(message)||isTaskLimitRejection(message)||isBalanceRejection(message)||Boolean(message?.includes('because "prompt" is null')&&message.includes("com.google.gson.JsonObject.entrySet()"));
}
async function withCapturedResult(record:NativeWorkflowRecord){
 const observation=await bucket().get(ROOT+'observations/'+safe(record.id)+'.json');
 if(observation){const probe=await observation.json<Partial<NativeWorkflowRecord>>();if(probe.mediaProbe?.taskId===record.taskId)record={...record,actualFirstFrameImageUrl:probe.actualFirstFrameImageUrl,durationActual:probe.durationActual,mediaProbe:probe.mediaProbe}}
 const pointer=await bucket().get(ROOT+'captured/'+safe(record.id)+'.json');
 if(pointer){const result=await pointer.json<Partial<NativeWorkflowRecord>>();return{...record,...result,status:'DONE' as const,error:undefined}}
 if(record.status!=='UNKNOWN'||record.taskId||record.submissionStage!=='CREATE_REQUESTED')return record;
 const balance=isBalanceRejection(record.submissionError);
 if(!isCreateRejection(record.submissionError)&&record.submissionError!=='TASK_QUEUE_MAXED')return record;
 record.status='FAILED';record.submissionStage='CREATE_REJECTED';
 record.error=isPromptValidationRejection(record.submissionError)?PROMPT_VALIDATION_NOTICE:isTaskLimitRejection(record.submissionError)?TASK_LIMIT_NOTICE:record.submissionError?.includes('JsonObject.entrySet()')?record.submissionError:balance?'上游拒绝创建任务（NOT_ENOUGH_BALANCE）。':'上游任务队列已满（TASK_QUEUE_MAXED），未创建任务；已释放本镜占用，请稍后手动提交。';
 record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await releaseNativeShot(record);return record;
}
export async function pinCapturedResult(record:NativeWorkflowRecord){await bucket().put(ROOT+'captured/'+safe(record.id)+'.json',JSON.stringify({capturedMediaKey:record.capturedMediaKey,videoUrl:record.videoUrl,captureEvidence:record.captureEvidence,updatedAt:record.updatedAt}))}
export async function putNativePreparation(id:string,value:unknown){await bucket().put(ROOT+'preparations/'+safe(id)+'.json',JSON.stringify(value),{httpMetadata:{contentType:'application/json'}})}
export async function getNativePreparation<T>(id:string){const object=await bucket().get(ROOT+'preparations/'+safe(id)+'.json');return object?object.json<T>():null}
export async function putNativeFrame(id:string,value:ArrayBuffer){await bucket().put(ROOT+'frames/'+safe(id)+'.png',value,{httpMetadata:{contentType:'image/png'}})}
export async function getNativeFrame(id:string){return bucket().get(ROOT+'frames/'+safe(id)+'.png')}
export async function putNativeEditedMedia(id:string,body:ReadableStream<Uint8Array>|ArrayBuffer,type:string){const key=ROOT+'edited/'+safe(id)+'.video';await bucket().put(key,body,{httpMetadata:{contentType:type}});return key}
export async function getNativeEditedMedia(record:NativeWorkflowRecord){if(!record.localMediaKey?.startsWith(ROOT+'edited/'))throw new Error('本地剪辑文件编号无效。');return bucket().get(record.localMediaKey)}
export async function getNativeRestoredMedia(record:NativeWorkflowRecord,range?:Headers){if(!record.capturedMediaKey?.startsWith(ROOT+'videos/'))return null;return bucket().get(record.capturedMediaKey,range?{range}:undefined)}
export function isNativeVideoId(id:unknown){return typeof id==='string'&&/^tk-workflow:[a-zA-Z0-9_-]+$/.test(id)}
export async function saveNativeVideo(record:NativeWorkflowRecord){await bucket().put(key(record.episodeId,record.id),JSON.stringify(record),{httpMetadata:{contentType:'application/json'}})}
// Browser decoding can finish while the receiver or user selects a version.
// Its stale record must never overwrite selection, deletion or task state.
export async function saveNativeObservation(record:NativeWorkflowRecord){
 const {actualFirstFrameImageUrl,durationActual,mediaProbe}=record;
 await bucket().put(ROOT+'observations/'+safe(record.id)+'.json',JSON.stringify({actualFirstFrameImageUrl,durationActual,mediaProbe}),{httpMetadata:{contentType:'application/json'}});
}
export async function importLegacyNativeVideo(input:{episodeId:string;shotId:string;shotIndex:number;projectId:string;legacyMediaKey?:string;legacyVideoUrl?:string;sourceOrigin?:string;requestHeaders?:Record<string,string>;prompt?:string;duration?:number}){
 const store=bucket(),legacyKey=String(input.legacyMediaKey||'');
 const prior=(await listNativeVideos(input.episodeId)).find(row=>row.origin==='tk-legacy-import'&&row.shotId===input.shotId);
 if(prior){
  if(prior.localMediaKey||prior.capturedMediaKey?.startsWith(ROOT+'videos/'))return prior;
  if(prior.videoUrl?.includes('/workflow-video/'))throw new Error('旧成片需要重新保存为本地媒体');
  return prior;
 }
 let source=legacyKey&&/^video:[a-zA-Z0-9:_-]{1,240}$/.test(legacyKey)?await store.get(legacyKey):null,sourceLabel=legacyKey,sourceBody:ReadableStream<Uint8Array>|null=source?.body||null,contentType=source?.httpMetadata?.contentType||'video/mp4';
 if(!sourceBody){const match=String(input.legacyVideoUrl||'').match(/workflow-video\/([^/?]+)\.mp4/i),sourceId=match?decodeURIComponent(match[1]):'';const old=sourceId?await findNativeVideo(sourceId):null;if(old?.capturedMediaKey?.startsWith(ROOT+'videos/')){source=await store.get(old.capturedMediaKey);sourceBody=source?.body||null;contentType=source?.httpMetadata?.contentType||contentType;sourceLabel=old.id}}
 if(!sourceBody&&/^https:\/\//.test(String(input.legacyVideoUrl||''))){let sourceUrl=String(input.legacyVideoUrl);try{const old=new URL(sourceUrl),origin=new URL(String(input.sourceOrigin||''));if(old.hostname.endsWith('.chatgpt.site')&&old.pathname.startsWith('/api/runninghub/workflow-video/'))sourceUrl=new URL(old.pathname+old.search,origin).href}catch{}const response=await fetch(sourceUrl,{headers:input.requestHeaders,cache:'no-store'});if(response.ok&&response.body){sourceBody=response.body;contentType=response.headers.get('content-type')||contentType;sourceLabel=String(input.legacyVideoUrl)}}
 if(!sourceBody)throw new Error('旧版视频文件不存在');
 const id='tk-workflow:legacy-'+crypto.randomUUID(),now=new Date().toISOString(),mediaKey=ROOT+'videos/'+safe(id)+'.mp4';
 await store.put(mediaKey,sourceBody,{httpMetadata:{contentType}});
 const record:NativeWorkflowRecord={id,episodeId:safe(input.episodeId),shotId:safe(input.shotId),shotIndex:Math.max(0,Math.floor(input.shotIndex)),projectId:safe(input.projectId),status:'DONE',createdAt:now,updatedAt:now,videoUrl:'/api/runninghub/workflow-video/'+encodeURIComponent(id)+'.mp4',capturedMediaKey:mediaKey,selected:true,origin:'tk-legacy-import',durationActual:Number(input.duration)||undefined,promptSnapshot:{prompt:String(input.prompt||''),restoredFrom:sourceLabel},captureEvidence:{source:'legacy-project-backup',legacyMediaKey:sourceLabel,receivedAt:now}};
 await store.put(ROOT+'index/'+safe(id)+'.json',JSON.stringify({episodeId:record.episodeId}),{httpMetadata:{contentType:'application/json'}});
 await store.put(ROOT+'shots/'+safe(record.shotId)+'.json',JSON.stringify({episodeId:record.episodeId}),{httpMetadata:{contentType:'application/json'}});
 await store.put(ROOT+'projects/'+safe(record.projectId!)+'/'+safe(record.episodeId)+'.json','{}',{httpMetadata:{contentType:'application/json'}});
 await saveNativeVideo(record);await pinCapturedResult(record);return record;
}
export async function uploadLegacyNativeVideo(input:{episodeId:string;shotId:string;shotIndex:number;projectId:string;prompt?:string;duration?:number},file:File){
 const prior=(await listNativeVideos(input.episodeId)).find(row=>row.origin==='tk-legacy-import'&&row.shotId===input.shotId);
 if(!file.size||file.size>100*1024*1024||!/^video\//.test(file.type))throw new Error('请选择 100MB 内的旧版视频文件');
 if(prior){prior.localMediaKey=await putNativeEditedMedia(prior.id,file.stream(),file.type||'video/mp4');prior.capturedMediaKey=undefined;prior.videoUrl='/api/runninghub/native-workflow?video='+encodeURIComponent(prior.id);prior.updatedAt=new Date().toISOString();await saveNativeVideo(prior);await pinCapturedResult(prior);return prior}
 const store=bucket(),id='tk-workflow:legacy-'+crypto.randomUUID(),now=new Date().toISOString(),mediaKey=ROOT+'videos/'+safe(id)+'.mp4';
 await store.put(mediaKey,file.stream(),{httpMetadata:{contentType:file.type||'video/mp4'}});
 const record:NativeWorkflowRecord={id,episodeId:safe(input.episodeId),shotId:safe(input.shotId),shotIndex:Math.max(0,Math.floor(input.shotIndex)),projectId:safe(input.projectId),status:'DONE',createdAt:now,updatedAt:now,videoUrl:'/api/runninghub/workflow-video/'+encodeURIComponent(id)+'.mp4',capturedMediaKey:mediaKey,selected:true,origin:'tk-legacy-import',durationActual:Number(input.duration)||undefined,promptSnapshot:{prompt:String(input.prompt||''),restoredFrom:'owner-upload'},captureEvidence:{source:'legacy-project-owner-upload',filename:file.name,sizeBytes:file.size,receivedAt:now}};
 await store.put(ROOT+'index/'+safe(id)+'.json',JSON.stringify({episodeId:record.episodeId}),{httpMetadata:{contentType:'application/json'}});await store.put(ROOT+'shots/'+safe(record.shotId)+'.json',JSON.stringify({episodeId:record.episodeId}),{httpMetadata:{contentType:'application/json'}});await store.put(ROOT+'projects/'+safe(record.projectId!)+'/'+safe(record.episodeId)+'.json','{}',{httpMetadata:{contentType:'application/json'}});await saveNativeVideo(record);await pinCapturedResult(record);return record;
}
export async function indexNativeTask(record:NativeWorkflowRecord){if(record.taskId)await bucket().put(ROOT+'tasks/'+safe(record.taskId)+'.json',JSON.stringify({id:record.id}),{httpMetadata:{contentType:'application/json'}})}
export async function findNativeTask(taskId:string){if(!/^(?:[0-9]{1,30}|cgt-[a-zA-Z0-9_-]{6,120})$/.test(taskId))return null;const object=await bucket().get(ROOT+'tasks/'+safe(taskId)+'.json');return object?findNativeVideo((await object.json<{id:string}>()).id):null}
export async function nativeEpisodeForShot(shotId:string){const object=await bucket().get(ROOT+'shots/'+safe(shotId)+'.json');return object?(await object.json<{episodeId:string}>()).episodeId:null}
export async function nativeProjectEpisodes(projectId:string){const prefix=ROOT+'projects/'+safe(projectId)+'/';let cursor:string|undefined,ids:string[]=[];do{const page=await bucket().list({prefix,cursor,limit:1000});ids.push(...page.objects.map(item=>item.key.slice(prefix.length).replace(/\.json$/,'')));cursor=page.truncated?page.cursor:undefined}while(cursor);return ids}
export async function listNativeVideos(episodeId:string,options:{includeDeleted?:boolean}={}){
 const store=bucket(),prefix=ROOT+safe(episodeId)+'/records/';let cursor:string|undefined,records:NativeWorkflowRecord[]=[];
 do{const page=await store.list({prefix,cursor,limit:1000});const chunk=await Promise.all(page.objects.map(async item=>{const object=await store.get(item.key);return object?await object.json<NativeWorkflowRecord>():null}));records.push(...chunk.filter((x):x is NativeWorkflowRecord=>!!x&&(options.includeDeleted||!x.deleted)));cursor=page.truncated?page.cursor:undefined;if(records.length>5000)throw new Error('本集视频历史过多，请分集管理。')}while(cursor);
 return (await Promise.all(records.map(withCapturedResult))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function findNativeVideo(id:string){
 if(!isNativeVideoId(id))return null;const index=await bucket().get(ROOT+'index/'+safe(id)+'.json');if(!index)return null;const location=await index.json<{episodeId:string}>(),object=await bucket().get(key(location.episodeId,id));return object?withCapturedResult(await object.json<NativeWorkflowRecord>()):null;
}
export async function nativePendingLock(episodeId:string,shotId:string){const object=await bucket().get(ROOT+safe(episodeId)+'/pending/'+safe(shotId)+'.json');return object?object.json<{id:string;createdAt:string}>():null}
/** A provider is never called until claimNativeShot has persisted its record.
 * Recover only an aged gate with no record, using an ETag claim before repair.
 * Existing SUBMITTING/UNKNOWN records are deliberately retained.
 */
export async function recoverNativeOrphanLocks(episodeId:string){
 const store=bucket(),prefix=ROOT+safe(episodeId)+'/pending/';let cursor:string|undefined,recovered=0;
 do{const page=await store.list({prefix,cursor,limit:100});cursor=page.truncated?page.cursor:undefined;
  for(const item of page.objects){const gate=item.key,object=await store.get(gate);if(!object)continue;const lock=await object.json<{id:string;createdAt:string}>(),created=Date.parse(lock.createdAt),shotId=gate.slice(prefix.length).replace(/\.json$/,'');
   if(!isNativeVideoId(lock.id)||!Number.isFinite(created)||Date.now()-created<120000)continue;
   const raw=await store.get(key(episodeId,lock.id));if(raw)continue;
   const index=await store.get(ROOT+'index/'+safe(lock.id)+'.json');if(index&&(await index.json<{episodeId:string}>()).episodeId!==episodeId)continue;
   if(!object.httpEtag)continue;const token=crypto.randomUUID(),claimed=await store.put(gate,JSON.stringify({...lock,repairToken:token}),{onlyIf:new Headers({'If-Match':object.httpEtag}),httpMetadata:{contentType:'application/json'}});if(!claimed)continue;
   const now=new Date().toISOString(),record:NativeWorkflowRecord={id:lock.id,episodeId,shotId,shotIndex:0,status:'FAILED',createdAt:lock.createdAt,updatedAt:now,promptSnapshot:{recovery:'orphan-before-record-persistence'},submissionStage:'LOCAL_CLAIM_INTERRUPTED',error:'本地占用建立后，任务记录保存中断，尚未进入生成接口调用；已恢复本镜操作，未自动生成。'};
   await saveNativeVideo(record);await store.put(ROOT+'index/'+safe(lock.id)+'.json',JSON.stringify({episodeId}));await store.put(ROOT+'shots/'+safe(shotId)+'.json',JSON.stringify({episodeId}));
   const current=await store.get(gate);if(current&&(await current.json<{repairToken?:string}>()).repairToken===token){await store.delete(gate);recovered++}
  }
 }while(cursor);return recovered;
}
export async function claimNativeShot(episodeId:string,shotId:string,record:NativeWorkflowRecord){
 const store=bucket(),gate=ROOT+safe(episodeId)+'/pending/'+safe(shotId)+'.json';
 const previous=await store.get(gate);if(previous){const existing=await previous.json<{id:string}>(),old=await findNativeVideo(existing.id);if(old&&(old.status==='DONE'||old.status==='FAILED'))await releaseNativeShot(old)}
 // R2 conditional PUT is atomic. A request with an unknown outcome keeps this gate.
 const claimed=await store.put(gate,JSON.stringify({id:record.id,createdAt:record.createdAt}),{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:'application/json'}});
 if(!claimed){const previous=await store.get(gate),existing=previous?await previous.json<{id:string}>():null,active=existing?await findNativeVideo(existing.id):null;throw new Error(active?.status==='UNKNOWN'?'旧提交仍待核对（'+active.id+'，提交时间 '+active.createdAt+'）；本次未重新提交，请先核对上游任务。':'本镜已有提交中或结果待核对的任务'+(existing?'（'+existing.id+'）':'')+'，未重复提交。')}
 await store.put(ROOT+'index/'+safe(record.id)+'.json',JSON.stringify({episodeId}),{httpMetadata:{contentType:'application/json'}});await store.put(ROOT+'shots/'+safe(shotId)+'.json',JSON.stringify({episodeId}),{httpMetadata:{contentType:'application/json'}});await saveNativeVideo(record);
 if(record.projectId)await store.put(ROOT+'projects/'+safe(record.projectId)+'/'+safe(episodeId)+'.json','{}',{httpMetadata:{contentType:'application/json'}});
 const confirmed=await store.get(gate),owner=confirmed?await confirmed.json<{id:string;repairToken?:string}>():null;
 if(!owner||owner.id!==record.id||owner.repairToken){record.status='FAILED';record.error='本次占用已恢复或转移，未调用生成接口。';await saveNativeVideo(record);throw new Error(record.error)}
}
export async function releaseNativeShot(record:NativeWorkflowRecord){const store=bucket(),gate=ROOT+safe(record.episodeId)+'/pending/'+safe(record.shotId)+'.json',object=await store.get(gate);if(object&&(await object.json<{id:string}>()).id===record.id)await store.delete(gate)}
export function nativeVideoView(record:NativeWorkflowRecord,ownOrigin?:string){
 const {localMediaKey,capturedMediaKey,...view}=record,terminal=['DONE','FAILED','UNKNOWN'].includes(record.status);
 let origin=typeof ownOrigin==='string'?ownOrigin:undefined;try{origin||=record.videoUrl?new URL(record.videoUrl).origin:undefined}catch{}
 const absolute=(value:unknown)=>typeof value==='string'&&origin&&value.startsWith('/api/')?new URL(value,origin).href:value;
 const continuitySource=record.continuitySource?{...record.continuitySource,sourceVideoUrl:absolute(record.continuitySource.sourceVideoUrl),firstFrameImageUrl:absolute(record.continuitySource.firstFrameImageUrl)}:record.continuitySource;
 // The embedded client keeps an optimistic clip while a task is running and
 // reconciles it with persisted returns by shotVideoId. Keep this identity
 // stable across the submit response and every later return snapshot.
 return {...view,recordId:record.id,shotVideoId:record.id,videoUrl:absolute(record.videoUrl),continuitySource,origin:record.origin||'tk-saved-workflow',appId:record.provider==='runninghub-enhanced'?RH_ENHANCED_MODEL_ID:'64',durationMs:record.durationActual?Math.round(record.durationActual*1000):undefined,generatingTask:terminal?null:{taskId:record.taskId||(record.submissionStage==='WAITING_CAPACITY'?record.id:null),errorMessage:record.error||null,waitingForCapacity:record.submissionStage==='WAITING_CAPACITY'},latestFailedTask:['FAILED','UNKNOWN'].includes(record.status)?{taskId:record.taskId||(record.submissionStage==='WAITING_CAPACITY'?record.id:null),errorMessage:record.error||null,waitingForCapacity:record.submissionStage==='WAITING_CAPACITY'}:null,firstFrameImageUrl:absolute(record.actualFirstFrameImageUrl)||null};
}


