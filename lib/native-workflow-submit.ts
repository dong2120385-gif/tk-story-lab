import {isPromptValidationRejection,PROMPT_VALIDATION_NOTICE} from './prompt-validation-error';
import {relocateSiteMedia} from './site-media-origin';
import {isCreateRejection,isTaskLimitRejection,TASK_LIMIT_NOTICE} from './native-workflow-ledger';
import {enqueueCapacity} from './native-capacity-queue';
import {getWorkflowJson,runningHubMemberJson,unwrapData,uploadTKFile,RUNNINGHUB_WORKFLOW_ID,RUNNINGHUB_API_BASE,type UploadedAsset} from './runninghub';
import {savedH3Inputs} from './h3-saved-workflow';
import {h3MemberExecution} from './h3-member-execution';
import {ruMemberWorkflowSession} from './ru-agent-server';
import {assertNativeFirstReference} from './native-continuity-input';
import {prepareH3ReferencePresentation} from './h3-reference-presentation';
import {selectedNativeSource,type NativePreparation} from './native-workflow-prepare';
import {getNativePreparation,putNativePreparation,putNativeFrame,findNativeVideo,getNativeEditedMedia,claimNativeShot,releaseNativeShot,saveNativeVideo,indexNativeTask,nativeVideoView,type NativeWorkflowRecord} from './native-workflow-ledger';
import type {TailFrameEvidence} from './video-tail-frame';
import {assertReceiverReady,prepareCapture,attachCapture,capturedVideo} from './workflow-receiver';
const hex=(value:ArrayBuffer)=>Array.from(new Uint8Array(value),v=>v.toString(16).padStart(2,'0')).join('');
export function nativeMediaUrl(value:string,ownOrigin:string){const url=new URL(relocateSiteMedia(value,ownOrigin) as string,ownOrigin),host=url.hostname.toLowerCase();if(url.protocol!=='https:'||url.username||url.password||!(['runninghub.ai','runninghub.cn','xiaoyaoyou.com','myqcloud.com','aliyuncs.com'].some(domain=>host===domain||host.endsWith('.'+domain))||url.origin===ownOrigin))throw new Error('素材地址不属于已核对的工作流或官方素材域。');return url}
export async function readNativeMedia(value:string,ownOrigin:string){const url=nativeMediaUrl(value,ownOrigin);if(url.origin===ownOrigin&&url.pathname.startsWith('/api/runninghub/workflow-video/')){const record=await findNativeVideo(decodeURIComponent(url.pathname.split('/').pop()||'').replace(/\.mp4$/,''));if(!record||record.deleted||record.status!=='DONE')throw new Error('回传原片记录不可读取');const object=await capturedVideo(record);if(!object)throw new Error('回传原片不存在');return new Response(object.body,{headers:{'Content-Type':'video/mp4'}})}if(url.origin===ownOrigin&&url.pathname==='/api/runninghub/native-workflow'&&url.searchParams.has('video')){const record=await findNativeVideo(url.searchParams.get('video')||'');if(!record||record.deleted||record.status!=='DONE')throw new Error('原片记录不可读取。');if(record.capturedMediaKey){const object=await capturedVideo(record);if(!object)throw new Error('回传原片不存在');return new Response(object.body,{headers:{'Content-Type':'video/mp4'}})}if(record.localMediaKey){const object=await getNativeEditedMedia(record);if(!object)throw new Error('剪辑原文件不存在。');return new Response(object.body,{headers:{'Content-Type':object.httpMetadata?.contentType||'video/mp4'}})}if(!record.videoUrl||record.videoUrl===value)throw new Error('原片地址无效。');return readNativeMedia(record.videoUrl,ownOrigin)}const response=await fetch(url,{redirect:'manual',cache:'no-store'});if(!response.ok)throw new Error('原始素材读取失败（'+response.status+'），未替换其它素材。');return response}
export async function sourceDigest(url:string,ownOrigin:string){const response=await readNativeMedia(url,ownOrigin);if(!response.body)throw new Error('原片没有可读取内容。');const Digest=(crypto as any).DigestStream;
 if(Digest){const digest=new Digest('SHA-256');await response.body.pipeTo(digest);return hex(await digest.digest)}
 if(Number(response.headers.get('content-length'))>40*1024*1024)throw new Error('当前运行环境不能流式核对这段原片的哈希。');const bytes=await response.arrayBuffer();if(bytes.byteLength>40*1024*1024)throw new Error('原片过大，未省略来源核对。');return hex(await crypto.subtle.digest('SHA-256',bytes));
}
async function uploaded(file:File):Promise<UploadedAsset>{const data=unwrapData(await uploadTKFile(file)) as Record<string,unknown>;if(typeof data.fileName!=='string'||!data.fileName)throw new Error('工作流未返回上传文件编号。');return{fileName:data.fileName,mimeType:file.type}}
export async function submitNativeWorkflow(preparationId:string,frame:File|null,evidence:TailFrameEvidence|null,ownOrigin:string){
 const preparation=await getNativePreparation<NativePreparation>(preparationId);if(!preparation||Date.now()-Date.parse(preparation.createdAt)>30*60*1000)throw new Error('本次预检已失效，请重新读取本镜最新资料。');
 if(preparation.recordId){const existing=await findNativeVideo(preparation.recordId);if(existing?.taskId||existing?.submissionStage==='WAITING_CAPACITY')return nativeVideoView(existing);throw new Error('本次提交结果仍待核对，未重复提交。')}
 if(!/^(?:www\.)?runninghub\.cn$/.test(new URL(RUNNINGHUB_API_BASE).hostname))throw new Error('当前仅允许国内站 H3G1 通道，未向国际站提交任务。');
 await assertReceiverReady();
 const files:UploadedAsset[]=[],source=preparation.source;let continuity:Record<string,unknown>|undefined;
 if(source){
  const current=await selectedNativeSource(preparation.episodeId,source.shotId);if(current.id!==source.id||current.taskId!==source.taskId||current.videoUrl!==source.videoUrl)throw new Error('上一镜所选成片已改变，必须重新提取真实尾帧。');
  if(!frame||frame.type!=='image/png'||!evidence)throw new Error('续镜缺少实际尾帧及来源证据，未提交。');
  if(!Number.isInteger(evidence.sourceVideoFrames)||evidence.sourceVideoFrames<1||evidence.lastFrameIndexZeroBased!==evidence.sourceVideoFrames-1||!Number.isFinite(evidence.timestamp)||evidence.timestamp<0||!Number.isInteger(evidence.width)||!Number.isInteger(evidence.height)||evidence.width<1||evidence.height<1)throw new Error('真实尾帧索引或尺寸证据无效。');
  const bytes=await frame.arrayBuffer();if(bytes.byteLength>20*1024*1024||bytes.byteLength<24)throw new Error('尾帧文件大小无效。');const png=new DataView(bytes);if(png.getUint32(0)!==0x89504e47||png.getUint32(4)!==0x0d0a1a0a||png.getUint32(16)!==evidence.width||png.getUint32(20)!==evidence.height)throw new Error('尾帧 PNG 尺寸与提取证据不一致。');
  const imageHash=hex(await crypto.subtle.digest('SHA-256',bytes));if(imageHash!==evidence.firstFrameSha256||await sourceDigest(source.videoUrl,ownOrigin)!==evidence.sourceVideoSha256)throw new Error('原片或尾帧哈希不匹配，未提交。');
  files.push(await uploaded(frame));await putNativeFrame(preparation.id,bytes);
  continuity={...evidence,sourceTaskId:source.taskId,sourceVideoId:source.id,sourceVideoUrl:source.videoUrl,firstFrameImageUrl:new URL('/api/runninghub/native-workflow?frame='+encodeURIComponent(preparation.id),ownOrigin).href,firstUploadedFileName:files[0].fileName};
 }
 for(const [index,url]of preparation.compiled.imageUrls.entries()){
  const response=await readNativeMedia(url,ownOrigin),mime=(response.headers.get('content-type')||'').split(';')[0];if(!mime.startsWith('image/'))throw new Error('参考素材不是图片，未忽略后提交。');if(Number(response.headers.get('content-length'))>20*1024*1024)throw new Error('单张参考图超过 20 MB。');const bytes=await response.arrayBuffer();if(bytes.byteLength>20*1024*1024)throw new Error('单张参考图超过 20 MB。');files.push(await uploaded(new File([bytes],'reference-'+(index+1)+'.'+(mime==='image/jpeg'?'jpg':'png'),{type:mime})));
 }
 const compiled=preparation.compiled,sceneReference=compiled.referenceSlots?.find(r=>r.role==='SCENE'),paddingSourceIndex=sceneReference?sceneReference.picture-1+(source?1:0):undefined,workflow=await getWorkflowJson(),presentation=prepareH3ReferencePresentation(workflow,files,compiled.prompt,Boolean(source),paddingSourceIndex,compiled.continuityPicturesResolved),prompt=presentation.prompt,prepared=savedH3Inputs(workflow,prompt,presentation.files,{duration:compiled.duration,ratio:compiled.ratio,resolution:compiled.resolution});
 if(!prepared.nodeInfoList.some(input=>input.fieldValue===prompt))throw new Error('H3G1 工作流的提示词输入未定位，未提交。');
 if(evidence&&source&&(evidence.width!==prepared.settings.width||evidence.height!==prepared.settings.height))throw new Error('续镜分辨率与上一镜原片不一致，未裁切或缩放尾帧后提交。');
 const referenceBindings=presentation.files.map((file,index)=>({...assertNativeFirstReference(workflow,prepared.nodeInfoList,file.fileName,index),sourceReferenceIndex:presentation.sourceIndices[index],padding:index>=files.length}));
 if(source)continuity={...continuity,actualFirstInput:referenceBindings[0]};
 const now=new Date().toISOString(),record:NativeWorkflowRecord={id:'tk-workflow:'+crypto.randomUUID(),episodeId:preparation.episodeId,shotId:preparation.shotId,shotIndex:preparation.shotIndex,projectId:preparation.projectId,material:preparation.request.material===true,referenceAssetIds:Array.isArray(preparation.request.referenceAssetIds)?preparation.request.referenceAssetIds.map(String):[],status:'SUBMITTING',createdAt:now,updatedAt:now,selected:false,promptSnapshot:{duration:compiled.duration,resolution:compiled.resolution,ratio:compiled.ratio,finalPrompt:prompt,settings:prepared.settings,referenceImageUrls:compiled.imageUrls,referenceMode:files.length?'explicit-uploads':'saved-workflow-defaults',workflowId:RUNNINGHUB_WORKFLOW_ID,warnings:compiled.warnings},continuitySource:continuity};
 record.promptSnapshot.referenceBindings=referenceBindings;
 record.promptSnapshot.referencePresentation={version:2,padding:paddingSourceIndex===undefined?'cycle-selected-inputs':'scene-reference',paddingSourceIndex,selectedReferenceCount:files.length,submittedReferenceCount:presentation.files.length};
 await claimNativeShot(record.episodeId,record.shotId,record);preparation.recordId=record.id;await putNativePreparation(preparation.id,preparation);
 let createStarted=false;let createRequest:Record<string,unknown>|undefined;
 try{
  const instanceType=['default','plus','ultra'].includes(process.env.RUNNINGHUB_INSTANCE_TYPE||'')?process.env.RUNNINGHUB_INSTANCE_TYPE!:'plus';
  const webhookUrl=await prepareCapture(record,ownOrigin);
  const {clientId}=await ruMemberWorkflowSession(RUNNINGHUB_WORKFLOW_ID);
  const promptContent=h3MemberExecution(workflow,prepared.nodeInfoList,clientId);
  // Check the serialized request, not merely the pre-serialization override list.
  const execution=JSON.parse(promptContent).prompt as Record<string,{class_type?:string;inputs:Record<string,unknown>}>;
  const executionH3=Object.values(execution).find(n=>/minimax.*h3.*reference.*video/i.test(n.class_type||''));
  const serializedSlots=Object.keys(executionH3?.inputs||{}).filter(key=>/^ref_images\.ref_image_\d+$/.test(key));
  if(serializedSlots.length!==referenceBindings.length||serializedSlots.some((key,i)=>key!==referenceBindings[i].h3ReferenceSlot))throw Error('H3G1 最终执行请求的图片顺序不一致，未提交。');
  for(const binding of referenceBindings){
   if(execution[binding.loaderNodeId]?.inputs.image!==binding.fileName)throw Error('H3G1 最终执行请求的图片文件不一致，未提交。');
   assertNativeFirstReference(execution,prepared.nodeInfoList,binding.fileName,Number(binding.h3ReferenceSlot.match(/\d+$/)![0]));
  }
  record.promptSnapshot.executionReferenceOrder=referenceBindings.map((binding,index)=>({picture:index+1,...binding}));
  record.promptSnapshot.memberSubmission={clientId,workflowId:RUNNINGHUB_WORKFLOW_ID,instanceType,requestedAt:new Date().toISOString()};record.submissionStage='CREATE_REQUESTED';await saveNativeVideo(record);createStarted=true;
  createRequest={workflowId:RUNNINGHUB_WORKFLOW_ID,promptContent,clientId,instanceType,webhookUrl};
  const result=unwrapData(await runningHubMemberJson('/task/create',createRequest)) as Record<string,unknown>;
  const taskId=String(result.taskId||'');if(!/^\d{1,30}$/.test(taskId))throw new Error('工作流未返回可核对的 taskId。');record.taskId=taskId;record.status='QUEUED';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,result.netWssUrl||result.wssUrl);return nativeVideoView(record);
 }catch(error){
  record.submissionError=(error instanceof Error?error.message:'提交异常').slice(0,400);
  if(record.taskId){record.status='QUEUED';record.submissionStage='CREATE_ACCEPTED_CAPTURE_PENDING';record.error='上游已接收任务 '+record.taskId+'，回传连接待恢复；未重复生成。';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);return nativeVideoView(record)}
  if(error&&typeof error==='object'&&'validationDetails'in error)record.submissionResolution={validationDetails:error.validationDetails,observedAt:new Date().toISOString()};
  const createRejected=createStarted&&!record.taskId&&isCreateRejection(record.submissionError);
  const queueRejected=createStarted&&!record.taskId&&record.submissionError==='TASK_QUEUE_MAXED',definite=!createStarted||queueRejected||createRejected;
  if(queueRejected&&createRequest){await enqueueCapacity(record,createRequest);return nativeVideoView(record)}
  record.status=definite?'FAILED':'UNKNOWN';if(queueRejected)record.submissionStage='CREATE_REJECTED';
  record.error=queueRejected?'上游任务队列已满（TASK_QUEUE_MAXED），未创建任务；已释放本镜占用，请稍后手动提交。':createStarted?'本次提交结果待核对：'+record.submissionError+'。未自动重试。':'提交前检查失败：'+record.submissionError+'。未发起生成。';
  if(createRejected){record.submissionStage='CREATE_REJECTED';record.error=isPromptValidationRejection(record.submissionError)?PROMPT_VALIDATION_NOTICE:isTaskLimitRejection(record.submissionError)?TASK_LIMIT_NOTICE:record.submissionError}
  record.updatedAt=new Date().toISOString();await saveNativeVideo(record);if(definite)await releaseNativeShot(record);throw new Error(record.error)
 }
}



