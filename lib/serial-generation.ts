import {env} from 'cloudflare:workers';
import {nativeOrderedShots,prepareNativeWorkflow,type NativePreparation} from './native-workflow-prepare';
import {getNativePreparation,getNativeFrame,listNativeVideos,findNativeVideo,nativePendingLock,saveNativeVideo,type NativeWorkflowRecord} from './native-workflow-ledger';
import {submitNativeWorkflow,readNativeMedia} from './native-workflow-submit';
import {syncNativeVideo} from './native-workflow-status';
import {checkSerialPreflight,checkSerialQuality,type Quality} from './serial-generation-policy';
import type {TailFrameEvidence} from './video-tail-frame';
import {RUNNINGHUB_WORKFLOW_ID,RUNNINGHUB_API_BASE} from './runninghub';

const ROOT='tk-private/serial-generation/';
const store=()=>{if(!env.BUCKET)throw Error('队列存储不可用');return env.BUCKET};
const safe=(s:string)=>{if(!/^\d{1,30}$/.test(s))throw Error('剧集编号无效');return s};
type Item={shotId:string;label:string;phase:'ready'|'preparing'|'prepared'|'submitting'|'waiting'|'quality'|'review'|'blocked'|'passed';preparationId?:string;recordId?:string;startedAt?:string;error?:string;quality?:Quality;acceptedHash?:string;reuse?:boolean};
export type SerialRun={id:string;episodeId:string;status:'running'|'paused'|'completed';scope:'strict'|'technical';createdAt:string;updatedAt:string;revision:number;maxSubmissions:number;submissions:number;shots:Item[]};
type Snapshot={run:SerialRun;etag:string};
const key=(episode:string)=>ROOT+'runs/'+safe(episode)+'.json';
export async function readSerial(episode:string):Promise<Snapshot|null>{const o=await store().get(key(episode));return o?{run:await o.json<SerialRun>(),etag:o.httpEtag}:null}
async function save(s:Snapshot){s.run.updatedAt=new Date().toISOString();s.run.revision++;const result=await store().put(key(s.run.episodeId),JSON.stringify(s.run),{onlyIf:new Headers({'If-Match':s.etag}),httpMetadata:{contentType:'application/json'}});if(!result)throw Error('队列已被另一操作更新，请读取最新状态');s.etag=result.httpEtag;return s.run}
export async function listSerial(){let cursor:string|undefined;const rows:SerialRun[]=[];do{const page=await store().list({prefix:ROOT+'runs/',cursor,limit:100});for(const x of page.objects){const o=await store().get(x.key);if(o)rows.push(await o.json<SerialRun>())}cursor=page.truncated?page.cursor:undefined}while(cursor);return rows}
export async function serialHeartbeat(){await store().put(ROOT+'heartbeat.json',JSON.stringify({at:new Date().toISOString(),decoder:true}));}
export async function serialHealth(){const o=await store().get(ROOT+'heartbeat.json');const v=o?await o.json<{at:string}>():null;return {ready:!!v&&Date.now()-Date.parse(v.at)<90000,lastSeen:v?.at||null}}
export async function createSerial(input:{episodeId:string;start:number;end:number;scope:'strict'|'technical';maxSubmissions:number}){
 const episode=safe(input.episodeId),old=await readSerial(episode);if(old&&old.run.status!=='completed')throw Error('本集已有队列，请继续或暂停原队列');
 const shots=await nativeOrderedShots(episode);if(!Number.isInteger(input.start)||!Number.isInteger(input.end)||input.start<1||input.end<input.start||input.end>shots.length)throw Error('镜头范围无效');
 if(!['strict','technical'].includes(input.scope)||!Number.isInteger(input.maxSubmissions)||input.maxSubmissions<1||input.maxSubmissions>shots.length)throw Error('质检模式或提交上限无效');
 const now=new Date().toISOString(),run:SerialRun={id:crypto.randomUUID(),episodeId:episode,status:'running',scope:input.scope,createdAt:now,updatedAt:now,revision:1,maxSubmissions:input.maxSubmissions,submissions:0,shots:shots.slice(input.start-1,input.end).map((s,i)=>({shotId:String(s.id),label:'第 '+(input.start+i)+' 镜',phase:'ready'}))};
 const out=await store().put(key(episode),JSON.stringify(run),{onlyIf:new Headers(old?{'If-Match':old.etag}:{'If-None-Match':'*'})});if(!out)throw Error('本集已有并发创建请求');return run;
}
export async function controlSerial(episode:string,action:string,runId:string,recordId?:string){
 const s=await readSerial(episode);if(!s||s.run.id!==runId)throw Error('队列已变化');
 if(action==='pause')s.run.status='paused';
 else if(action==='resume'){
  if(s.run.status==='completed')throw Error('队列已完成');
  for(const item of s.run.shots){
   const record=item.recordId?await findNativeVideo(item.recordId):null;
   const preparation=item.preparationId?await getNativePreparation<NativePreparation>(item.preparationId):null;
   const deletedResult=item.phase==='passed'&&record?.deleted;
   const rejectedPreview=item.phase==='blocked'&&/^校验预览参数失败：/.test(item.error||'')&&!item.recordId&&!preparation?.recordId;
   if(deletedResult||rejectedPreview){
    const pending=await nativePendingLock(episode,item.shotId);
    item.phase=pending?'waiting':'ready';item.recordId=pending?.id;item.preparationId=undefined;item.quality=undefined;item.acceptedHash=undefined;item.reuse=false;item.error=undefined;item.startedAt=pending?new Date().toISOString():undefined;
   }
  }
  s.run.status='running';
 }
 else if(action==='approve'){
  const item=s.run.shots.find(x=>x.phase!=='passed');if(!item||item.phase!=='review'||!item.quality||item.recordId!==recordId)throw Error('没有可确认的本镜质检');
  const r=await findNativeVideo(recordId!);if(!r||r.captureEvidence?.videoSha256!==item.quality.videoHash)throw Error('成片已变化');
  const q={...item.quality,content:'pass' as const};if(checkSerialQuality(q).length)throw Error('技术质检未通过，不能人工覆盖');
  await accept(item,r);item.quality=q;
 }else throw Error('不支持的队列操作');return save(s);
}
async function accept(item:Item,r:NativeWorkflowRecord){
 for(const other of await listNativeVideos(r.episodeId))if(other.shotId===r.shotId&&other.id!==r.id&&other.selected){other.selected=false;await saveNativeVideo(other)}
 r.selected=true;await saveNativeVideo(r);item.phase='passed';item.acceptedHash=String(r.captureEvidence?.videoSha256||'');item.error=undefined;
}
function inspect(p:NativePreparation){
 const errors=checkSerialPreflight({prompt:p.compiled.prompt,references:p.compiled.imageUrls,warnings:p.compiled.warnings,workflowId:'2111873804908716033',mode:'plus',previousRequired:false,bindingsComplete:!p.compiled.warnings.some(w=>/UNBOUND_MENTION|未解析/.test(w))});
 const nums=[...p.compiled.prompt.matchAll(/<Picture\s+(\d+)>/gi)].map(m=>Number(m[1]));if(nums.some(n=>n<1||n>p.compiled.imageUrls.length))errors.push('参考图编号越界');
 if(errors.length)throw Error(errors.join('；'));
}
// This operation never creates a RunningHub task. It can safely be retried.
export async function advanceSerial(episode:string){
 const s=await readSerial(episode);if(!s||s.run.status!=='running')return s?.run;
 const item=s.run.shots.find(x=>x.phase!=='passed');if(!item){s.run.status='completed';return save(s)}
 if(item.phase==='prepared'){
  const p=item.preparationId?await getNativePreparation<NativePreparation>(item.preparationId):null;
  if(p&&Date.now()-Date.parse(p.createdAt)<25*60000)return s.run;
  item.phase='ready';item.preparationId=undefined;
 }
 if(item.phase==='blocked'&&item.recordId){
  const recovered=await findNativeVideo(item.recordId);
  if(recovered&&item.quality){
   const replacement=(await listNativeVideos(episode)).filter(r=>!r.deleted&&!r.material&&r.shotId===item.shotId&&r.createdAt>recovered.createdAt&&r.taskId&&r.status!=='FAILED'&&r.status!=='UNKNOWN').sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
   if(replacement){item.recordId=replacement.id;item.phase='waiting';item.quality=undefined;item.error=undefined;return save(s)}
  }
  if(!item.quality&&recovered?.status==='DONE'&&!recovered.deleted&&recovered.shotId===item.shotId&&recovered.episodeId===episode&&recovered.taskId&&recovered.captureEvidence?.nodeId==='91'&&recovered.captureEvidence.taskId===recovered.taskId){
   item.phase='quality';item.error=undefined;return save(s);
  }
 }
 if(['blocked','review','quality'].includes(item.phase))return s.run;
 if(['submitting','waiting'].includes(item.phase)){
  const p=item.preparationId?await getNativePreparation<NativePreparation>(item.preparationId):null;
  const lock=await nativePendingLock(episode,item.shotId),id=item.recordId||p?.recordId||lock?.id;
  let r=id?await findNativeVideo(id):null;
  if(!r){if(item.startedAt&&Date.now()-Date.parse(item.startedAt)>180000){item.phase='blocked';item.error='提交结果未知，禁止自动重提；须核对国内 Plus 任务记录';return save(s)}return s.run;}
  item.recordId=r.id;
  if(r.taskId&&!['DONE','FAILED'].includes(r.status)){try{r=await syncNativeVideo(r)}catch{/* polling failure never authorizes retry */}}
  if(r.status==='DONE'&&r.captureEvidence?.nodeId==='91'){item.phase='quality';item.error=undefined}
  else if(r.status==='FAILED'){item.phase='blocked';item.error=r.error||'生成失败，需检查后重建队列'}
  else if(r.status==='UNKNOWN'){item.phase='blocked';item.error='上游提交结果未知，保留任务占用，禁止自动重提'}
  else item.phase='waiting';return save(s);
 }
 if(item.phase==='preparing'){
  if(Date.now()-Date.parse(item.startedAt||'')<120000)return s.run;
  // Only read-only preparation may be restarted, never a submit reservation.
  item.phase='ready';
 }
 const records=(await listNativeVideos(episode)).filter(r=>!r.deleted),active=records.find(r=>r.shotId===item.shotId&&!r.material&&!['DONE','FAILED'].includes(r.status));
 if(active){item.recordId=active.id;item.phase='waiting';item.startedAt=active.createdAt;return save(s)}
 const selected=records.filter(r=>r.shotId===item.shotId&&!r.material&&r.selected&&r.status==='DONE');
 if(selected.length>1){item.phase='blocked';item.error='本镜有多个已选成片';return save(s)}
 if(selected.length===1){item.recordId=selected[0].id;item.phase='quality';item.reuse=true;return save(s)}
 item.phase='preparing';item.startedAt=new Date().toISOString();await save(s);
 try{
  const p=await prepareNativeWorkflow({shotId:item.shotId,appId:'64',bindMentionRefs:true,continuationMode:'last_frame'});inspect(p);
  const fresh=await readSerial(episode);if(!fresh||fresh.run.id!==s.run.id||fresh.run.status!=='running'||fresh.etag!==s.etag)return fresh?.run;
  item.preparationId=p.id;item.phase='prepared';item.error=undefined;return save(s);
 }catch(e){item.phase='blocked';item.error=e instanceof Error?e.message:'预检失败';return save(s)}
}
export async function serialJob(episode:string){
 await advanceSerial(episode);const s=await readSerial(episode);if(!s||s.run.status!=='running')return null;const i=s.run.shots.find(x=>x.phase!=='passed');if(!i)return null;
 if(i.phase==='prepared'){
  const p=await getNativePreparation<NativePreparation>(i.preparationId!);if(!p)throw Error('预检资料丢失');
  return{episodeId:episode,runId:s.run.id,shotId:i.shotId,kind:'submit',preparationId:p.id,source:p.source?{taskId:p.source.taskId,video:'/api/runninghub/serial-generation?episodeId='+episode+'&media=source&runId='+s.run.id}:null};
 }
 if(i.phase==='quality'){
  const r=await findNativeVideo(i.recordId!);if(!r)throw Error('成片记录丢失');
  return{episodeId:episode,runId:s.run.id,shotId:i.shotId,kind:'quality',recordId:r.id,taskId:r.taskId,video:'/api/runninghub/serial-generation?episodeId='+episode+'&media=result&runId='+s.run.id,settings:r.promptSnapshot.settings,expectedHash:r.captureEvidence?.videoSha256,referenceCount:Array.isArray(r.promptSnapshot.referenceImageUrls)?r.promptSnapshot.referenceImageUrls.length:0,hasTail:!!r.continuitySource};
 }return null;
}
export async function submitSerial(episode:string,runId:string,preparationId:string,frame:File|null,evidence:TailFrameEvidence|null,origin:string){
 const s=await readSerial(episode),i=s?.run.shots.find(x=>x.phase!=='passed');
 if(!s||s.run.id!==runId||s.run.status!=='running'||i?.phase!=='prepared'||i.preparationId!==preparationId)throw Error('队列已占用或状态改变，未重复提交');
 if(s.run.submissions>=s.run.maxSubmissions){i.phase='blocked';i.error='已达到本次提交上限';return save(s)}
 if(RUNNINGHUB_WORKFLOW_ID!=='2111873804908716033'||(process.env.RUNNINGHUB_INSTANCE_TYPE||'plus')!=='plus'||! /^(?:www\.)?runninghub\.cn$/.test(new URL(RUNNINGHUB_API_BASE).hostname))throw Error('自动队列只允许原国内 Plus H3G1');
 const p=await getNativePreparation<NativePreparation>(preparationId);if(!p||p.shotId!==i.shotId)throw Error('镜头预检不匹配');inspect(p);
 i.phase='submitting';i.startedAt=new Date().toISOString();s.run.submissions++;await save(s);
 try{await submitNativeWorkflow(preparationId,frame,evidence,origin)}catch(e){
  // Preserve reservation even on timeout; advanceSerial reconciles persisted record.
  const current=await readSerial(episode);if(current?.run.id===runId){const item=current.run.shots.find(x=>x.shotId===i.shotId)!;item.error=e instanceof Error?e.message:'提交待核对';await save(current)}
 }
 return advanceSerial(episode);
}
export async function reviewSerial(episode:string,runId:string,recordId:string,q:Quality){
 const s=await readSerial(episode),i=s?.run.shots.find(x=>x.phase!=='passed');if(!s||s.run.id!==runId||i?.phase!=='quality'||i.recordId!==recordId)throw Error('质检任务已改变');
 const r=await findNativeVideo(recordId),settings=r?.promptSnapshot.settings as Record<string,unknown>|undefined;
 if(!r||r.taskId!==q.taskId||r.captureEvidence?.nodeId!=='91'||r.captureEvidence.videoSha256!==q.videoHash||!settings)throw Error('质检与 #91 原片不匹配');
 q={...q,nodeId:'91',expectedWidth:Number(settings.width),expectedHeight:Number(settings.height),expectedDuration:Number(settings.actualDuration||settings.duration),content:'unknown'};
 const errors=checkSerialQuality(q,'technical');i.quality=q;
 if(errors.length){i.phase='blocked';i.error='技术质检未通过：'+errors.join('；')}
 else if(s.run.scope==='strict'){i.phase='review';i.error='技术质检通过，等待剧情、台词和人物人工验片'}
 else await accept(i,r);
 return save(s);
}
export async function serialMedia(episode:string,runId:string,kind:string,index:string|null,origin:string){
 const s=await readSerial(episode),i=s?.run.shots.find(x=>x.phase!=='passed');if(!s||s.run.id!==runId||!i)throw Error('队列已变化');
 if(kind==='source'){const p=i.preparationId?await getNativePreparation<NativePreparation>(i.preparationId):null;if(!p?.source)throw Error('缺少前镜');return readNativeMedia(p.source.videoUrl,origin)}
 const r=i.recordId?await findNativeVideo(i.recordId):null;if(!r||r.status!=='DONE')throw Error('原片未就绪');
 if(kind==='result')return readNativeMedia(r.videoUrl!,origin);
 if(kind==='tail'){const url=new URL(String(r.continuitySource?.firstFrameImageUrl||''),origin),frame=await getNativeFrame(url.searchParams.get('frame')||'');if(!frame)throw Error('输入尾帧丢失');return new Response(frame.body,{headers:{'Content-Type':'image/png'}})}
 if(kind==='reference'){const n=Number(index),urls=r.promptSnapshot.referenceImageUrls;if(!Number.isInteger(n)||n<0||!Array.isArray(urls)||typeof urls[n]!=='string')throw Error('参考图编号无效');return readNativeMedia(urls[n],origin)}
 throw Error('素材类型无效');
}
