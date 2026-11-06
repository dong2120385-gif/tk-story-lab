import {relocateMediaResponse} from '@/lib/site-media-origin';
import {RH_ENHANCED_MODEL_ID} from '@/lib/rh-enhanced-model';
import {prepareNativeEnhanced,submitNativeEnhanced,type EnhancedPreparation} from '@/lib/native-enhanced-video';
import {requireNativeOwner} from '@/lib/native-session';
import {inspectNativeWorkflow,prepareNativeWorkflow,type NativePreparation} from '@/lib/native-workflow-prepare';
import {submitNativeWorkflow,readNativeMedia} from '@/lib/native-workflow-submit';
import {getNativePreparation,getNativeFrame,findNativeVideo,listNativeVideos,nativeVideoView,recoverNativeOrphanLocks,nativePendingLock} from '@/lib/native-workflow-ledger';
import {cancelNativeVideo,syncNativeVideo} from '@/lib/native-workflow-status';
import {saveNativeProbe} from '@/lib/native-workflow-probe';
import {submitOfflineNativeWorkflow} from '@/lib/offline-native-workflow';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){return relocateMediaResponse(await readWorkflowResponse(request),request)}
async function readWorkflowResponse(request:Request){try{await requireNativeOwner();const url=new URL(request.url),episodeId=url.searchParams.get('returns');
 const checkShot=url.searchParams.get('checkShot');
 if(checkShot){
  const modelParams=Object.fromEntries(['duration','ratio','resolution'].filter(k=>url.searchParams.has(k)).map(k=>[k,url.searchParams.get(k)]));
  try{
   const result=await inspectNativeWorkflow({shotId:checkShot,appId:'64',modelParams});
   const {duration,ratio,resolution,imageUrls}=result.compiled;
   return Response.json({ready:true,duration,ratio,resolution,references:imageUrls.length,referenceImageUrls:imageUrls,referenceSlots:result.compiled.referenceSlots?.map(r=>({...r,picture:r.picture+(result.source?1:0)})),promptBeforeTailInsertion:result.compiled.prompt,continuitySourceTaskId:result.source?.taskId??null},{headers});
  }catch(error){return Response.json({ready:false,error:error instanceof Error?error.message:'准备失败'},{status:422,headers})}
 }
 const recordId=url.searchParams.get('record');if(recordId){let record=await findNativeVideo(recordId);if(record?.taskId&&!['DONE','FAILED'].includes(record.status))record=await syncNativeVideo(record);return Response.json({record:record?nativeVideoView(record,url.origin):null},{headers})}
 if(episodeId){
  if(!/^[a-zA-Z0-9:_-]{1,160}$/.test(episodeId))return Response.json({error:'无效剧集编号'},{status:400,headers});
  await recoverNativeOrphanLocks(episodeId);
  const allRecords=(await listNativeVideos(episodeId,{includeDeleted:true})).filter(r=>!r.material);
  // Also recover cancellation when the original browser poll or receiver stopped.
  const pending=allRecords.filter(r=>r.taskId&&!['DONE','FAILED'].includes(r.status)).sort((a,b)=>String(a.statusCheckedAt||'').localeCompare(String(b.statusCheckedAt||''))).slice(0,4);
  await Promise.allSettled(pending.map(async record=>{
   // Older builds could hide a pending card without cancelling its provider
   // task or releasing its shot. Reopening the episode repairs that state.
   Object.assign(record,await syncNativeVideo(record));
   if(record.deleted&&record.taskId&&!['DONE','FAILED'].includes(record.status)&&record.submissionStage!=='CANCEL_REQUESTED')Object.assign(record,await cancelNativeVideo(record.taskId));
  }));
  const records=allRecords.filter(r=>!r.deleted),lockShot=url.searchParams.get('lockShot');if(lockShot)return Response.json({lock:await nativePendingLock(episodeId,lockShot),records:allRecords.filter(r=>r.shotId===lockShot).map(r=>nativeVideoView(r,url.origin))},{headers});
  const rows=records.map(r=>[r.id,r.status,r.videoUrl||'',Boolean(r.selected),r.error||'',r.actualFirstFrameImageUrl||'',r.durationActual||0]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
  const revision=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))),x=>x.toString(16).padStart(2,'0')).join('');
  return Response.json({revision,count:records.length,pending:records.some(r=>!['DONE','FAILED'].includes(r.status)),records:records.map(r=>nativeVideoView(r,url.origin))},{headers});
 }
 const frame=url.searchParams.get('frame');if(frame){const object=await getNativeFrame(frame);return object?new Response(object.body,{headers:{...headers,'Content-Type':'image/png'}}):new Response(null,{status:404})}
 const video=url.searchParams.get('video');let media:string|undefined;if(video){const record=await findNativeVideo(video);if(!record||record.deleted||record.status!=='DONE')throw new Error('这条工作流视频尚不可读取。');media=record.videoUrl}else{const preparation=await getNativePreparation<NativePreparation>(url.searchParams.get('media')||'');if(!preparation?.source||Date.now()-Date.parse(preparation.createdAt)>30*60*1000)return Response.json({error:'本次原片读取资料已失效。'},{status:404,headers});media=preparation.source.videoUrl}
 if(!media)throw new Error('没有真实视频地址。');const response=await readNativeMedia(media,url.origin);return new Response(response.body,{headers:{...headers,'Content-Type':response.headers.get('content-type')||'video/mp4'}})}catch(error){return Response.json({error:error instanceof Error?error.message:'读取失败。'},{status:403,headers})}}
export async function POST(request:Request){try{await requireNativeOwner();const ownOrigin=new URL(request.url).origin;
 if(request.headers.get('content-type')?.includes('multipart/form-data')){const form=await request.formData(),raw=form.get('frame'),evidence=String(form.get('evidence')||''),action=String(form.get('action')||'');if(action==='probe'){if(!(raw instanceof File)||!evidence)throw new Error('缺少实际首帧观察资料。');return Response.json(await saveNativeProbe(String(form.get('recordId')||''),raw,JSON.parse(evidence),ownOrigin),{headers})}if(action==='offline-submit'){const requestData=JSON.parse(String(form.get('request')||'{}')),references=form.getAll('reference').filter((value):value is File=>value instanceof File);return Response.json(await submitOfflineNativeWorkflow(requestData,references,ownOrigin),{headers})}const preparationId=String(form.get('preparationId')||''),prepared=await getNativePreparation<EnhancedPreparation>(preparationId);return Response.json(prepared?.provider==='runninghub-enhanced'?await submitNativeEnhanced(prepared,raw instanceof File?raw:null,evidence?JSON.parse(evidence):null,ownOrigin):await submitNativeWorkflow(preparationId,raw instanceof File?raw:null,evidence?JSON.parse(evidence):null,ownOrigin),{headers})}
 const body=await request.json() as any;
 if(body.action==='cancel'){
  const taskId=String(body.taskId||'');if(!/^\d{1,30}$/.test(taskId))return Response.json({error:'无效的任务编号。'},{status:400,headers});
  const record=await cancelNativeVideo(taskId),cancelled=record.submissionStage==='CANCEL_CONFIRMED'||record.status==='FAILED';return Response.json({cancelRequested:true,cancelled,taskId,status:record.status,recordId:record.id,message:cancelled?'生成任务已终止，本镜占用已释放。':'取消请求已接受，生成任务结束后自动释放本镜占用。'},{status:cancelled?200:202,headers});
 }
 if(body.action!=='prepare')return Response.json({error:'未知的工作流操作。'},{status:400,headers});const preparation=body.request?.appId===RH_ENHANCED_MODEL_ID?await prepareNativeEnhanced(body.request):await prepareNativeWorkflow(body.request);return Response.json({id:preparation.id,shotIndex:preparation.shotIndex,source:preparation.source?{id:preparation.source.id,taskId:preparation.source.taskId,videoUrl:'/api/runninghub/native-workflow?media='+encodeURIComponent(preparation.id)}:null,compiled:preparation.compiled,referenceMode:preparation.compiled.imageUrls.length?'explicit-references':'saved-workflow-defaults'},{headers});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'工作流操作失败；未使用模型接口兜底。'},{status:422,headers})}}
