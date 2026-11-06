import {enqueueCapacity} from './native-capacity-queue';
import {getWorkflowJson,runningHubJson,unwrapData,uploadTKFile,RUNNINGHUB_WORKFLOW_ID,RUNNINGHUB_API_BASE,type UploadedAsset} from './runninghub';
import {savedH3Inputs} from './h3-saved-workflow';
import {isTaskLimitRejection,TASK_LIMIT_NOTICE,claimNativeShot,releaseNativeShot,saveNativeVideo,indexNativeTask,nativeVideoView,type NativeWorkflowRecord} from './native-workflow-ledger';
import {assertReceiverReady,prepareCapture,attachCapture} from './workflow-receiver';

export type OfflineWorkflowRequest={projectId:string;episodeId:string;shotId:string;shotIndex:number;prompt:string;duration:number;ratio:string;resolution:string};
const safeId=(value:unknown,label:string)=>{const text=String(value||'');if(!/^[a-zA-Z0-9:_-]{1,160}$/.test(text))throw new Error(label+'编号无效');return text};
async function uploaded(file:File):Promise<UploadedAsset>{
 if(!file.size||file.size>20*1024*1024||!file.type.startsWith('image/'))throw new Error('参考图须为 20 MB 内的图片文件');
 const data=unwrapData(await uploadTKFile(file)) as Record<string,unknown>;
 if(typeof data.fileName!=='string'||!data.fileName)throw new Error('H3G1 未返回上传文件编号');
 return{fileName:data.fileName,mimeType:file.type};
}

export async function submitOfflineNativeWorkflow(input:OfflineWorkflowRequest,references:File[],ownOrigin:string){
 if(!/^(?:www\.)?runninghub\.cn$/.test(new URL(RUNNINGHUB_API_BASE).hostname))throw new Error('当前仅允许 TK 国内站 H3G1 通道，未向国际站提交任务。');
 const projectId=safeId(input.projectId,'项目'),episodeId=safeId(input.episodeId,'剧集'),shotId=safeId(input.shotId,'分镜');
 const prompt=String(input.prompt||'').trim();if(!prompt||prompt.length>6000)throw new Error('分镜提示词须为 1–6000 字');
 if(references.length<1)throw new Error('离线生成至少需要 1 张参考图');
 if(references.length>9)throw new Error('H3G1 最多接收 9 张参考图');
 await assertReceiverReady();
 const files:UploadedAsset[]=[];for(const file of references)files.push(await uploaded(file));
 const workflow=await getWorkflowJson(),prepared=savedH3Inputs(workflow,prompt,files,{duration:Number(input.duration),ratio:String(input.ratio),resolution:String(input.resolution)});
 if(!prepared.nodeInfoList.some(node=>node.fieldValue===prompt))throw new Error('H3G1 工作流的提示词输入未定位，未提交。');
 const now=new Date().toISOString(),record:NativeWorkflowRecord={id:'tk-workflow:'+crypto.randomUUID(),projectId,episodeId,shotId,shotIndex:Math.max(0,Math.floor(Number(input.shotIndex)||0)),status:'SUBMITTING',createdAt:now,updatedAt:now,selected:false,referenceAssetIds:references.map(file=>file.name),promptSnapshot:{origin:'offline-creator',finalPrompt:prompt,duration:Number(input.duration),ratio:String(input.ratio),resolution:String(input.resolution),settings:prepared.settings,referenceMode:'explicit-uploads',referenceCount:files.length,workflowId:RUNNINGHUB_WORKFLOW_ID}};
 await claimNativeShot(episodeId,shotId,record);
 let createStarted=false;let createRequest:Record<string,unknown>|undefined;
 try{
  const instanceType=['default','plus','ultra'].includes(process.env.RUNNINGHUB_INSTANCE_TYPE||'')?process.env.RUNNINGHUB_INSTANCE_TYPE!:'plus';
  const webhookUrl=await prepareCapture(record,ownOrigin);
  record.submissionStage='CREATE_REQUESTED';await saveNativeVideo(record);createStarted=true;
  createRequest={workflowId:RUNNINGHUB_WORKFLOW_ID,nodeInfoList:prepared.nodeInfoList,addMetadata:true,instanceType,webhookUrl};
  const result=unwrapData(await runningHubJson('/task/openapi/create',createRequest)) as Record<string,unknown>;
  const taskId=String(result.taskId||'');if(!/^\d{1,30}$/.test(taskId))throw new Error('工作流未返回可核对的 taskId。');
  record.taskId=taskId;record.status='QUEUED';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,result.netWssUrl||result.wssUrl);return nativeVideoView(record,ownOrigin);
 }catch(error){
  record.submissionError=(error instanceof Error?error.message:'提交异常').slice(0,400);
  const queueRejected=createStarted&&!record.taskId&&record.submissionError==='TASK_QUEUE_MAXED',limited=createStarted&&!record.taskId&&isTaskLimitRejection(record.submissionError),definite=!createStarted||queueRejected||limited;
  if(queueRejected&&createRequest){await enqueueCapacity(record,createRequest);return nativeVideoView(record,ownOrigin)}
  record.status=definite?'FAILED':'UNKNOWN';if(queueRejected||limited)record.submissionStage='CREATE_REJECTED';
  record.error=limited?TASK_LIMIT_NOTICE:queueRejected?'上游队列已满，任务已进入 TK 容量队列。':createStarted?'本次提交结果待核对：'+record.submissionError+'。未自动重试。':'提交前检查失败：'+record.submissionError+'。未发起生成。';
  record.updatedAt=new Date().toISOString();await saveNativeVideo(record);if(definite)await releaseNativeShot(record);throw new Error(record.error);
 }
}
