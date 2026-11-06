import {cancelRhEnhancedVideo,syncRhEnhancedVideo} from './rh-enhanced-video';
import {runningHubJson,unwrapData} from './runninghub';
import {saveNativeVideo,releaseNativeShot,findNativeTask,findNativeVideo,type NativeWorkflowRecord} from './native-workflow-ledger';
import {persistWorkflowOutput,attachCapture} from './workflow-receiver';
import {ruTaskCancel} from './ru-agent-server';
export function workflowFailureMessage(reason:unknown,fallback:unknown){
 if(reason&&typeof reason==='object'){const failure=reason as Record<string,unknown>;return ['H3G1 工作流执行失败',failure.node_id?'节点 #'+failure.node_id:'',failure.node_name,failure.exception_message].filter(Boolean).join('；')+'。输出接口未返回 #91 视频；未重新生成。'}
 return String(reason||fallback||'H3G1 工作流执行失败');
}
export async function cancelNativeVideo(taskId:string){
 const record=await findNativeTask(taskId);if(!record)throw new Error('RH_NATIVE_TASK_NOT_FOUND');
 if(record.provider==='runninghub-enhanced')return cancelRhEnhancedVideo(taskId);
 if(record.status==='DONE')throw new Error('任务已经完成，不能取消；可单独删除本地历史记录。');
 if(record.status==='FAILED'){await releaseNativeShot(record);return record}
 let missing=false;
 try{await ruTaskCancel(taskId)}
 catch(error){const message=error instanceof Error?error.message:String(error);if(!/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/.test(message))throw error;missing=true}
 const concurrent=await findNativeVideo(record.id);if(concurrent?.status==='DONE')return concurrent;
 record.status='FAILED';record.submissionStage='CANCEL_CONFIRMED';record.updatedAt=new Date().toISOString();record.statusCheckedAt=record.updatedAt;record.missingTaskSince=undefined;record.missingTaskChecks=undefined;
 record.error=missing?'已按取消操作结束本地等待；当前 API 账号已找不到该上游任务，本镜占用已释放，未重复生成。':'H3G1 上游任务已取消，本镜占用已释放，未重复生成。';
 record.submissionResolution={cancelRequestedAt:record.updatedAt,upstreamResult:missing?'TASK_NOT_FOUND':'CANCEL_ACCEPTED'};
 await saveNativeVideo(record);await releaseNativeShot(record);return record;
}
export async function syncNativeVideo(record:NativeWorkflowRecord){
 if(record.provider==='runninghub-enhanced'&&record.taskId)return syncRhEnhancedVideo(record.taskId);
 const latest=await findNativeVideo(record.id);if(latest&&(latest.status==='DONE'||latest.status==='FAILED'&&latest.error!=='[object Object]'))return latest;
 if(!record.taskId||record.status==='DONE'||record.status==='FAILED'&&record.error!=='[object Object]')return record;
 let payload:Record<string,unknown>;
 try{payload=await runningHubJson('/task/openapi/outputs',{taskId:record.taskId},[0,804,805,813]) as Record<string,unknown>}
 catch(error){
  if(!/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/.test(error instanceof Error?error.message:String(error)))throw error;
  // A missing output is not proof of cancellation. Check the task endpoint
  // before changing the shot lock, and never submit another generation here.
  let status='UNKNOWN';
  let confirmedMissing=false;
  try{const result=unwrapData(await runningHubJson('/task/openapi/status',{taskId:record.taskId}));status=String(typeof result==='string'?result:(result as any)?.status||(result as any)?.taskStatus||'UNKNOWN').trim().toUpperCase();record.statusCheckedAt=new Date().toISOString()}
  catch(statusError){if(!/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/.test(statusError instanceof Error?statusError.message:String(statusError)))throw statusError;confirmedMissing=true}
  record.updatedAt=new Date().toISOString();
  if(['FAILED','ERROR','CANCELED','CANCELLED','CANCEL','CANCELLED_BY_USER','CANCELED_BY_USER'].includes(status)){record.status='FAILED';record.error='已核对上游任务结束（'+status+'），已解除本镜占用；未重新生成。'}
  else if(['RUNNING','QUEUED','PENDING'].includes(status)){record.status=status==='RUNNING'?'RUNNING':'QUEUED';record.error=undefined;record.missingTaskSince=undefined;record.missingTaskChecks=undefined}
  else{record.status='UNKNOWN';record.error='上游暂无法核对任务 '+record.taskId+'（APIKEY_TASK_NOT_FOUND）。请在 RunningHub 任务记录核对是否结束及当前 API 账号；保留本镜占用，未重复生成。'}
  if(confirmedMissing){
   record.missingTaskSince ||= new Date().toISOString();record.missingTaskChecks=(record.missingTaskChecks||0)+1;record.statusCheckedAt=new Date().toISOString();
   // Require both independent endpoints, repeated observations and a grace
   // period. A single miss, a timeout or an output/status disagreement cannot unlock.
   if(record.missingTaskChecks>=3&&Date.now()-Date.parse(record.missingTaskSince)>=60000&&Date.now()-Date.parse(record.createdAt)>=120000){record.status='FAILED';record.error='上游输出和任务接口连续多次确认任务不存在，已结束本地等待并解除本镜占用；未重新生成。';}
  }
  const concurrent=await findNativeVideo(record.id);if(concurrent&&(concurrent.status==='DONE'||concurrent.status==='FAILED'&&concurrent.error!=='[object Object]'))return concurrent;
  await saveNativeVideo(record);const saved=await findNativeVideo(record.id)||record;if(saved.status==='DONE'||saved.status==='FAILED')await releaseNativeShot(saved);return saved;
 }
 const code=Number(payload.code??0),data=unwrapData(payload),details=data&&typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:{};
 record.missingTaskSince=undefined;record.missingTaskChecks=undefined;
 // A running task may be moved or reconnected by the provider. Keep the
 // background receiver bound to the current task session, without submitting.
 if(code===804&&typeof details.netWssUrl==='string'&&details.netWssUrl)await attachCapture(record,details.netWssUrl);
 const outputs=Array.isArray(data)?data:Array.isArray(details.outputs)?details.outputs:Array.isArray(details.results)?details.results:[];
 const video=outputs.find((row:any)=>String(row?.nodeId)==='91'&&/mp4|video/i.test(String(row.fileType||row.outputType||row.fileUrl||row.url||''))) as Record<string,unknown>|undefined;
 const url=video?String(video.fileUrl||video.url||''):'';
 record.updatedAt=new Date().toISOString();
 if(url){const parsed=new URL(url);if(parsed.protocol!=='https:')throw new Error('#91 返回的视频地址无效');const captured=await persistWorkflowOutput(record,url);if(captured)return captured;record.status='DONE';record.videoUrl=url;record.error=undefined}
 else if(code===805||code===0){record.status='FAILED';record.error=code===805?workflowFailureMessage(details.failedReason,payload.msg):'工作流已结束，但输出中没有 #91 的视频；未自动重新生成。'}
 else{
  record.status=code===813?'QUEUED':'RUNNING';record.error=undefined;
  // Output caches can still say RUNNING after a task has been cancelled.
  // Reconcile the independent task endpoint periodically, not only on 404.
  if(!record.statusCheckedAt||Date.now()-Date.parse(record.statusCheckedAt)>=30000){
   try{
    const result=unwrapData(await runningHubJson('/task/openapi/status',{taskId:record.taskId}));
    const status=String(typeof result==='string'?result:(result as any)?.status||(result as any)?.taskStatus||'UNKNOWN').trim().toUpperCase();
    record.statusCheckedAt=new Date().toISOString();
    if(['FAILED','ERROR','CANCELED','CANCELLED','CANCEL','CANCELLED_BY_USER','CANCELED_BY_USER'].includes(status)){
     record.status='FAILED';record.error=/CANCEL/.test(status)?'上游任务已取消，已解除本镜占用；未重新生成。':'上游任务已失败，已解除本镜占用；未重新生成。';
    }else if(['QUEUED','PENDING'].includes(status))record.status='QUEUED';
   }catch(error){
    if(/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/.test(error instanceof Error?error.message:String(error))){record.status='UNKNOWN';record.error='上游查不到此任务，状态待核对；已停止显示生成中。保留占用以避免重复提交。'}
    // Transient network errors never cancel an existing task.
   }
  }
 }
 const concurrent=await findNativeVideo(record.id);if(concurrent&&(concurrent.status==='DONE'||concurrent.status==='FAILED'&&concurrent.error!=='[object Object]')){await releaseNativeShot(concurrent);return concurrent}
 await saveNativeVideo(record);const saved=await findNativeVideo(record.id)||record;if(saved.status==='DONE'||saved.status==='FAILED')await releaseNativeShot(saved);return saved;
}
export function nativeQueryView(record:NativeWorkflowRecord){return{recordId:record.id,mediaProbe:record.mediaProbe||null,continuitySource:record.continuitySource||null,taskId:record.taskId||(record.submissionStage==='WAITING_CAPACITY'?record.id:undefined),waitingForCapacity:record.submissionStage==='WAITING_CAPACITY',status:record.status==='DONE'?'SUCCESS':record.status==='UNKNOWN'?'ERROR':record.status==='FAILED'?'FAILED':record.status,taskState:record.status,error:record.error||null,failedReason:record.error||null,outputUrl:record.videoUrl||null,videoUrl:record.videoUrl||null,results:record.videoUrl?[{nodeId:'91',url:record.videoUrl,fileUrl:record.videoUrl,fileType:'video'}]:[],outputNodeId:'91',origin:'tk-saved-workflow'}}
