import {env} from 'cloudflare:workers';
import {runningHubMemberJson,unwrapData} from './runninghub';
import {findNativeVideo,saveNativeVideo,indexNativeTask,releaseNativeShot,type NativeWorkflowRecord} from './native-workflow-ledger';
import {attachCapture} from './workflow-receiver';
const ROOT='tk-private/capacity-queue/';
type QueueItem={recordId:string;createdAt:string;request:Record<string,unknown>;state:'waiting'|'submitting'|'accepted'|'completed'|'unknown';attempt:number;nextAttemptAt:number;result?:Record<string,unknown>};
const bucket=()=>{if(!env.BUCKET)throw new Error('排队存储不可用');return env.BUCKET};
const key=(id:string)=>{if(!/^tk-workflow:[a-zA-Z0-9_-]+$/.test(id))throw new Error('无效的排队记录');return ROOT+'jobs/'+id+'.json'};
export async function enqueueCapacity(record:NativeWorkflowRecord,request:Record<string,unknown>){
 const item:QueueItem={recordId:record.id,createdAt:record.createdAt,request,state:'waiting',attempt:0,nextAttemptAt:Date.now()+30000};
 await bucket().put(key(record.id),JSON.stringify(item));record.status='QUEUED';record.submissionStage='WAITING_CAPACITY';record.submissionError=undefined;record.error=undefined;record.updatedAt=new Date().toISOString();await saveNativeVideo(record);
}
export async function pendingCapacity(){const jobs:Array<{recordId:string;createdAt:string;waitingCapacity:true}>=[];let cursor:string|undefined;do{const page=await bucket().list({prefix:ROOT+'jobs/',cursor,limit:1000});for(const obj of page.objects){const value=await bucket().get(obj.key);if(!value)continue;const item=await value.json<QueueItem>();if(item.state==='accepted'||item.state==='waiting'&&item.nextAttemptAt<=Date.now())jobs.push({recordId:item.recordId,createdAt:item.createdAt,waitingCapacity:true})}cursor=page.truncated?page.cursor:undefined}while(cursor);return jobs.sort((a,b)=>a.createdAt.localeCompare(b.createdAt))}
export async function dispatchCapacity(recordId:string){
 const object=await bucket().get(key(recordId));if(!object)throw new Error('没有待提交的排队记录');const item=await object.json<QueueItem>();let record=await findNativeVideo(recordId);
 if(!record||record.deleted||record.status==='DONE'||record.status==='FAILED'){item.state='completed';await bucket().put(key(recordId),JSON.stringify(item));if(record)await releaseNativeShot(record);return{status:'STOPPED'}}
 async function finish(){const result=item.result!,taskId=String(result.taskId||'');record=(await findNativeVideo(recordId))!;if(!record||record.deleted)throw new Error('视频记录已移除');if(record.taskId&&record.taskId!==taskId)throw new Error('任务编号冲突');record.taskId=taskId;record.status='QUEUED';record.submissionStage='CREATE_ACCEPTED';record.error=undefined;record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,result.netWssUrl||result.wssUrl);item.state='completed';await bucket().put(key(recordId),JSON.stringify(item));return{status:'QUEUED',taskId}}
 if(item.state==='accepted')return finish();if(record.taskId)return{status:record.status,taskId:record.taskId};if(item.state!=='waiting'||item.nextAttemptAt>Date.now())return{status:'WAITING_CAPACITY'};
 // One permanent conditional receipt per attempt: a crash/timeout cannot resubmit it.
 const attempt=item.attempt+1,receipt=await bucket().put(ROOT+'attempts/'+recordId+'-'+attempt+'.json',JSON.stringify({at:new Date().toISOString()}),{onlyIf:new Headers({'If-None-Match':'*'})});if(!receipt)return{status:'WAITING_CAPACITY'};
 item.state='submitting';item.attempt=attempt;await bucket().put(key(recordId),JSON.stringify(item));record.submissionStage='CREATE_REQUESTED';record.submissionError=undefined;await saveNativeVideo(record);
 try{const result=unwrapData(await runningHubMemberJson('/task/create',item.request)) as Record<string,unknown>;if(!/^\d{1,30}$/.test(String(result.taskId||'')))throw new Error('工作流未返回可核对的 taskId。');item.result=result;item.state='accepted';await bucket().put(key(recordId),JSON.stringify(item));return await finish()}
 catch(error){if(item.state==='accepted')throw error;const message=error instanceof Error?error.message:String(error);record=(await findNativeVideo(recordId))!;
  if(!record.taskId&&message==='TASK_QUEUE_MAXED'){item.state='waiting';item.nextAttemptAt=Date.now()+30000;record.status='QUEUED';record.submissionStage='WAITING_CAPACITY';record.submissionError=undefined;record.error=undefined}
  else{item.state='unknown';record.status='UNKNOWN';record.error='提交结果待核对：'+message.slice(0,400)+'。已暂停自动提交，避免重复生成。'}
  record.submissionError=message.slice(0,400);record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await bucket().put(key(recordId),JSON.stringify(item));return{status:item.state==='waiting'?'WAITING_CAPACITY':'UNKNOWN'};
 }
}
