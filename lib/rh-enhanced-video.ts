import {unwrapData} from './runninghub';
import {runningHubCnJson,assertRunningHubCnConfigured} from './runninghub-cn';
import {storyPost} from './runninghub-story';
import {rhtvMemberEnabled,memberParams,submitMember,queryMember} from './rhtv-member';
import {ruBillingChildren,ruCanvasCancel,ruTaskCancel} from './ru-agent-server';
import {claimNativeShot,findNativeTask,findNativeVideo,indexNativeTask,nativePendingLock,releaseNativeShot,saveNativeVideo,putNativePreparation,type NativeWorkflowRecord} from './native-workflow-ledger';
import {attachCapture,persistWorkflowOutput,prepareEnhancedCapture} from './workflow-receiver';
export const RH_ENHANCED_ENDPOINT='/openapi/v2/rhart-video/minimax-h3-rh-enhanced/ref2va';
export type RhEnhancedStartInput={prompt?:string;imageUrls?:string[];audioUrls?:string[];videoUrls?:string[];duration?:number;ratio?:string;resolution?:string;audioMode?:string};
const IMAGE_KEYS=['refImage1','refImage2','refImage3','refImage4','refImage5','refImage6','refImage7','refImage8','refImage9'];
const VIDEO_KEYS=['refVideo1','refVideo2','refVideo3'];
const AUDIO_KEYS=['driveAudio','refAudio1','refAudio2','refAudio3'];
function media(value:unknown,limit:number){if(value===undefined)return[];if(!Array.isArray(value)||value.length>limit||value.some(v=>typeof v!=='string'||!v))throw Error('Enhanced 参考素材数量或格式不正确');return value.map(v=>{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error('RH Enhanced 参考素材必须是 HTTPS 地址');return u.href})}
/** Public API paramKey names, not the workflow editor's internal node fieldKey names.
 * Source: https://www.runninghub.cn/call-api/api-detail/2102407820434608129 (2026-10-21).
 */
export function rhEnhancedRequest(input:RhEnhancedStartInput,webhookUrl:string){
 const prompt=String(input.prompt||'').trim();if(!prompt)throw Error('Enhanced 提示词不能为空');
 const requestedDuration=Number(input.duration??10),duration=Math.min(15,requestedDuration),ratio=String(input.ratio||'16:9'),resolution=String(input.resolution||'768p');
 if(!Number.isInteger(requestedDuration)||requestedDuration<4||requestedDuration>30)throw Error('Enhanced 时长须为 4–30 秒整数');
 if(!['1:1','2:3','3:2','3:4','4:3','9:16','16:9','21:9'].includes(ratio)||!['480p','768p','1080p'].includes(resolution))throw Error('Enhanced 画幅或分辨率无效');
 const images=media(input.imageUrls,9),videos=media(input.videoUrls,3),audios=media(input.audioUrls,4),audioMode=input.audioMode||(audios.length?'lock_source':'native');
 if(!['lock_source','remix_source','reference_only','native'].includes(audioMode)||audioMode!=='native'&&!audios.length)throw Error('所选音频模式需要驱动音频');
 const request:Record<string,unknown>={prompt,aspectRatio:ratio,resolution,duration,audioMode,webhookUrl};
 images.forEach((u,i)=>request[IMAGE_KEYS[i]]=u);videos.forEach((u,i)=>request[VIDEO_KEYS[i]]=u);audios.forEach((u,i)=>request[AUDIO_KEYS[i]]=u);return request;
}
function videoResult(value:unknown){const root=unwrapData(value),object=root&&typeof root==='object'&&!Array.isArray(root)?root as Record<string,unknown>:{},rows=Array.isArray(object.results)?object.results:Array.isArray(root)?root:[];return rows.find((item:any)=>/mp4|video/i.test(String(item?.outputType||item?.fileType||item?.url||item?.fileUrl||''))) as Record<string,unknown>|undefined}
async function syncEnhancedShotDuration(record:NativeWorkflowRecord){
 const submitted=Number(record.promptSnapshot?.submittedDuration),lastAttempt=Date.parse(String(record.promptSnapshot?.shotDurationSyncAttemptAt||''));
 if(!(submitted===15&&/^\d{1,24}$/.test(record.shotId))||record.promptSnapshot?.shotDurationSynchronizedAt||Number.isFinite(lastAttempt)&&Date.now()-lastAttempt<10000)return record;
 record.promptSnapshot={...record.promptSnapshot,shotDurationSyncAttemptAt:new Date().toISOString()};
 try{await storyPost('/aivideo/shots/update',{shotId:record.shotId,duration:submitted});const saved=await storyPost<any>('/aivideo/shots/get',{id:record.shotId}),actual=Number(saved?.duration??saved?.durationSec);if(actual!==submitted)throw Error('回读仍为 '+actual+' 秒');record.promptSnapshot={...record.promptSnapshot,shotDuration:submitted,shotDurationSynchronizedAt:new Date().toISOString(),shotDurationSyncError:undefined}}
 catch(error){record.promptSnapshot={...record.promptSnapshot,shotDurationSyncError:String(error instanceof Error?error.message:error).slice(0,240)}}
 await saveNativeVideo(record);return record
}
async function cancelMemberChildren(record:NativeWorkflowRecord,state:any,strict=false){
 const prior=new Set(Array.isArray(record.promptSnapshot?.childCancelAcceptedIds)?record.promptSnapshot.childCancelAcceptedIds.map(String):[]),found=new Set((Array.isArray(state?.childTaskIds)?state.childTaskIds:[]).map(String));
 try{for(const row of await ruBillingChildren(String(record.taskId||'')))if(row?.taskId)found.add(String(row.taskId))}catch(error){const message=String(error instanceof Error?error.message:error).slice(0,180);record.promptSnapshot={...record.promptSnapshot,childDiscoveryError:message};if(strict)throw Error('内部子任务尚未核对，父任务未取消：'+message)}
 const ids=[...found].filter((id:string)=>/^\d{1,30}$/.test(id)&&id!==record.taskId&&!prior.has(id));if(!ids.length)return[];
 const results=await Promise.allSettled(ids.map((id:string)=>ruTaskCancel(id))),accepted:string[]=[],rejected:string[]=[];results.forEach((result,index)=>{if(result.status==='fulfilled')accepted.push(ids[index]);else rejected.push(ids[index]+': '+String(result.reason instanceof Error?result.reason.message:result.reason).slice(0,180))});
 record.promptSnapshot={...record.promptSnapshot,childCancelTaskIds:[...new Set([...(Array.isArray(record.promptSnapshot?.childCancelTaskIds)?record.promptSnapshot.childCancelTaskIds.map(String):[]),...ids])],childCancelAcceptedIds:[...new Set([...prior,...accepted])],...(rejected.length?{childCancelErrors:rejected}:{})};if(strict&&rejected.length)throw Error('内部子任务取消未被接受，父任务未取消：'+rejected.join('；'));return rejected
}
export async function submitRhEnhancedVideo(input:RhEnhancedStartInput,origin:string,context?:{episodeId:string;shotId:string;shotIndex:number;projectId?:string;material?:boolean;referenceAssetIds?:string[];continuitySource?:Record<string,unknown>;preparation?:any}){
 // Validate before creating a lock, callback or paid task.
 const requestedDuration=Number(input.duration??10),submittedDuration=Math.min(15,requestedDuration),submissionInput={...input,duration:submittedDuration};
 const member=rhtvMemberEnabled();if(!member)assertRunningHubCnConfigured();rhEnhancedRequest(input,new URL('/api/runninghub/rh-enhanced/callback',origin).href);if(member)memberParams(submissionInput);
 const now=new Date().toISOString(),id='tk-workflow:'+crypto.randomUUID(),record:NativeWorkflowRecord={id,episodeId:context?.episodeId||'toolbox',shotId:context?.shotId||id,shotIndex:context?.shotIndex||0,projectId:context?.projectId,material:context?.material,referenceAssetIds:context?.referenceAssetIds,continuitySource:context?.continuitySource,status:'SUBMITTING',createdAt:now,updatedAt:now,provider:'runninghub-enhanced',promptSnapshot:{finalPrompt:String(input.prompt||'').trim(),model:'minimax-h3-rh-enhanced',region:'CN',apiBase:'https://www.runninghub.cn',requestedDuration,submittedDuration,duration:submittedDuration,ratio:input.ratio,resolution:input.resolution,referenceImageUrls:input.imageUrls||[],referenceVideoUrls:input.videoUrls||[],referenceAudioUrls:input.audioUrls||[],outputNodeId:'91',callbackMode:'normalized-91'}};
 if(member)record.promptSnapshot={...record.promptSnapshot,channel:'RHTV_MEMBER',billing:'member-free-only',apiPath:'/canvas/task/run'};
 const existingLock=await nativePendingLock(record.episodeId,record.shotId),existing=existingLock?await findNativeVideo(existingLock.id):null;
 if(existing?.taskId&&existing.provider==='runninghub-enhanced'&&!['DONE','FAILED'].includes(existing.status))await syncRhEnhancedVideo(existing.taskId);
 await claimNativeShot(record.episodeId,record.shotId,record);let requested=false;
 try{if(context?.preparation){context.preparation.recordId=record.id;await putNativePreparation(context.preparation.id,context.preparation)}const webhookUrl=await prepareEnhancedCapture(record,origin),request=rhEnhancedRequest(submissionInput,webhookUrl);record.submissionStage='CREATE_REQUESTED';await saveNativeVideo(record);requested=true;
  const submitted=member?await submitMember(submissionInput,'TK 镜头 '+record.shotId):null;
  const raw=(submitted?submitted.result:await runningHubCnJson(RH_ENHANCED_ENDPOINT,request)) as Record<string,unknown>,data=unwrapData(raw) as Record<string,unknown>,taskId=String(data?.taskId||raw.taskId||'');if(!/^\d{1,30}$/.test(taskId))throw Error('RH Enhanced 未返回可核对的任务 ID');if(submitted)record.promptSnapshot={...record.promptSnapshot,memberQuote:submitted.quote,canvasId:submitted.canvasId,nodeId:submitted.nodeId};record.taskId=taskId;record.status='QUEUED';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,undefined);await syncEnhancedShotDuration(record);return record;
 }catch(error){const message=error instanceof Error?error.message:String(error),definite=!requested||/RHTV_PRECHECK|RHTV_REJECTED|CN_REJECTED|余额不足|invalid|unauthorized|forbidden|parameter|APIKEY_INVALID|APIKEY_NOT_FOUND|INSUFFICIENT/i.test(message);record.status=definite?'FAILED':'UNKNOWN';record.submissionError=message.slice(0,400);record.error=definite?'国内 Enhanced 未创建任务：'+record.submissionError:'国内 Enhanced 提交结果待核对：'+record.submissionError+'。未自动重试。';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);if(definite)await releaseNativeShot(record);throw Error(record.error)}
}
export async function syncRhEnhancedVideo(taskId:string){
 const record=await findNativeTask(taskId);if(!record||record.provider!=='runninghub-enhanced')throw Error('RH_ENHANCED_TASK_NOT_FOUND');await syncEnhancedShotDuration(record);if(record.status==='DONE'||record.status==='FAILED'){await releaseNativeShot(record);return record}
 let raw:Record<string,unknown>;try{raw=record.promptSnapshot?.channel==='RHTV_MEMBER'?await queryMember(taskId,String(record.promptSnapshot.nodeId||'')):await runningHubCnJson('/openapi/v2/query',{taskId})}catch(error){if(!/TASK_NOT_FOUND|APIKEY_TASK_NOT_FOUND/.test(error instanceof Error?error.message:''))throw error;record.status='UNKNOWN';record.error='国内接口暂时查不到任务，已停止显示生成中；未重复提交。';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);return record}
 const data=unwrapData(raw),object=data&&typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:{},status=String(object.status||raw.status||'RUNNING').toUpperCase(),result=videoResult(raw),url=result?String(result.url||result.fileUrl||''):'';
 if(record.submissionStage==='CANCEL_REQUESTED'&&record.promptSnapshot?.channel==='RHTV_MEMBER'&&!['DONE','SUCCESS','SUCCEEDED','COMPLETED','FAILED','FAILURE','ERROR','CANCELLED','CANCELED','CANCEL'].includes(status))await cancelMemberChildren(record,raw);
 record.updatedAt=new Date().toISOString();record.statusCheckedAt=record.updatedAt;
 const succeeded=['DONE','SUCCESS','SUCCEEDED','COMPLETED'].includes(status);
 if(succeeded){
  record.promptSnapshot={...record.promptSnapshot,upstreamStatus:status,...(url?{upstreamOutputUrl:url}:{})};
  // Deleting a history row never cancels its provider task. Reconcile the task
  // through completion, but do not download or reselect a deleted result.
  record.status=record.deleted?'DONE':'UNKNOWN';record.selected=record.deleted?false:record.selected;record.error=record.deleted?undefined:'上游已生成完成，成片保存待核对；已解除本镜占用。';await saveNativeVideo(record);await releaseNativeShot(record);
  if(record.deleted)return record;
 }
 if(url){try{const saved=await persistWorkflowOutput(record,url);return saved||await findNativeVideo(record.id)||record}catch(error){if(!succeeded)throw error;record.status='UNKNOWN';record.error='上游已成功，成片本地保存待恢复；本镜已解锁。'+(error instanceof Error?error.message:String(error));await saveNativeVideo(record);return record}}
 if(['FAILED','FAILURE','ERROR','CANCELLED','CANCELED','CANCEL'].includes(status)){record.status='FAILED';record.error=String(object.errorMessage||object.failedReason||object.error||'国内 Enhanced 任务已结束');await saveNativeVideo(record);await releaseNativeShot(record)}else if(['DONE','SUCCESS','SUCCEEDED','COMPLETED'].includes(status)){record.status='UNKNOWN';record.error='国内任务已结束，成片地址尚未取得；未重复生成。'}else{record.status=['QUEUED','PENDING','WAITING'].includes(status)?'QUEUED':'RUNNING';record.error=record.submissionStage==='CANCEL_REQUESTED'?'RHTV 已接受取消请求，内部生成任务仍在结束中；结束前保持本镜占用。':undefined}
 if(record.promptSnapshot?.channel==='RHTV_MEMBER'&&!['RUNNING','QUEUED','PENDING','WAITING','SUBMITTING'].includes(status)&&record.status!=='FAILED'){record.status='UNKNOWN';record.error='RHTV 状态待核对（'+status+'），未重复提交'}
 await saveNativeVideo(record);return record;
}

export async function cancelRhEnhancedVideo(taskId:string){
 const record=await findNativeTask(taskId);if(!record||record.provider!=='runninghub-enhanced')throw Error('RH_ENHANCED_TASK_NOT_FOUND');
 if(record.promptSnapshot?.channel!=='RHTV_MEMBER')throw Error('当前 Enhanced 通道没有已核对的远端取消接口；本地记录保持不变。');
 if(record.status==='DONE')throw Error('任务已经完成，不能取消；可单独删除本地历史记录。');
 if(record.status==='FAILED'){await releaseNativeShot(record);return record}
 const terminal=new Set(['FAILED','FAILURE','ERROR','CANCELLED','CANCELED','CANCEL']),success=new Set(['DONE','SUCCESS','SUCCEEDED','COMPLETED']);
 let state=await queryMember(taskId,String(record.promptSnapshot.nodeId||''));
 if(success.has(String(state.status).toUpperCase()))return syncRhEnhancedVideo(taskId);
 const now=new Date().toISOString();
 if(!terminal.has(String(state.status).toUpperCase())){await cancelMemberChildren(record,state,true);await ruCanvasCancel(taskId);record.submissionStage='CANCEL_REQUESTED';record.promptSnapshot={...record.promptSnapshot,cancelRequestedAt:now,upstreamStatus:'CANCEL_REQUEST_ACCEPTED'};state=await queryMember(taskId,String(record.promptSnapshot.nodeId||''));await cancelMemberChildren(record,state)}
 const status=String(state.status).toUpperCase();record.updatedAt=new Date().toISOString();record.statusCheckedAt=record.updatedAt;
 if(terminal.has(status)){record.status='FAILED';record.submissionStage='CANCEL_CONFIRMED';record.error='RHTV 内部生成任务已终止，本镜占用已释放。';record.promptSnapshot={...record.promptSnapshot,cancelConfirmedAt:record.updatedAt,upstreamStatus:status};await saveNativeVideo(record);await releaseNativeShot(record);return record}
 if(success.has(status))return syncRhEnhancedVideo(taskId);
 record.status=['QUEUED','PENDING','WAITING'].includes(status)?'QUEUED':'RUNNING';record.error='RHTV 已接受取消请求，内部生成任务仍在结束中；结束前保持本镜占用。';record.promptSnapshot={...record.promptSnapshot,upstreamStatus:status};await saveNativeVideo(record);return record;
}
