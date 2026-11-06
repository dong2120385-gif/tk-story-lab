import {relocateMediaResponse} from '@/lib/site-media-origin';
import {getStoryAccessToken} from '@/lib/story-auto-session';
import {RH_ENHANCED_MODEL_ID} from '@/lib/rh-enhanced-model';
import {getNativeSession,requireNativeOwner} from '@/lib/native-session';
import {nativeOperation} from '@/lib/native-transport-policy';
import {handleNativeHistory} from '@/lib/native-history-adapter';
import {nativeCreationWorkflowModels,nativeWorkflowModels} from '@/lib/native-workflow-model';
import {storyPost} from '@/lib/runninghub-story';
import {nativeFilmSources} from '@/lib/native-film-sources';
import {validateNativeAgentMessage} from '@/lib/native-agent-message';
import {nativeScriptImport,nativeCreationHome} from '@/lib/native-script-import';
import {handleReplicateAsset} from '@/lib/native-replicate-images';
import {replicateImageModels} from '@/lib/replicate-image';
import {handleFreeImages,freeImageModels} from '@/lib/native-free-images';
import {filterClearedAssetPictures} from '@/lib/asset-image-clears';
import {handleShotImages,shotImageModels} from '@/lib/native-shot-images';
import {nativeVideoPreference} from '@/lib/native-video-preferences';
import {agnesImageModels} from '@/lib/agnes-image-model';
import {agnesImagePreferences,handleAgnesImages} from '@/lib/native-agnes-images';
import {duckImageModels} from '@/lib/duck-image-model';
import {duckImagePreferences,handleDuckImages} from '@/lib/native-duck-images';
import {restoreNativeStoryboardVideoApp,saveNativeStoryboardVideoApp} from '@/lib/native-storyboard-video-app';
export const dynamic='force-dynamic';
async function transport(request:Request,context:{params:Promise<{path:string[]}>}){const path='/'+(await context.params).path.join('/');try{
 await requireNativeOwner();
 if(path==='/uc/getUserInfo')return Response.json({code:0,data:(await getNativeSession()).user},{headers:{'Cache-Control':'private, no-store'}});
 const operation=nativeOperation(path,request.method);
 if(operation==='video-workflow')return Response.json({code:409,msg:path.startsWith('/aivideo/agent/')?'此助手动作未获开放；视频生成仍只使用 TK 工作流，本次未批准官方工具执行。':'视频生成只使用国内 H3G1 工作流；此原版提交入口尚在适配，未创建生成任务。',data:null},{status:409});
 if(operation==='denied')return Response.json({code:403,msg:'该路径不在已核对的官方业务接口清单中，未发送请求。',data:null},{status:403});
 const token=(await getStoryAccessToken());
 if(!token)return Response.json({code:401,msg:'官方账号连接不可用。',data:null},{status:401});
 const type=request.headers.get('content-type')||'application/json';
 if((operation==='agent-message'||operation==='script-import')&&!type.includes('application/json'))return Response.json({code:403,msg:'提交参数必须为JSON，本次未发送。',data:null},{status:403});
 let creationSelection:Record<string,unknown>|undefined;
 let bytes:ArrayBuffer|undefined,body:BodyInit|null|undefined=request.method==='GET'?undefined:request.body;
 if(request.method!=='GET'&&type.includes('application/json')){
  bytes=await request.arrayBuffer();if(bytes.byteLength>2*1024*1024)return Response.json({code:413,msg:'本次业务参数过大。',data:null},{status:413});body=bytes;
  const payload=JSON.parse(new TextDecoder().decode(bytes)||'{}');
  if(path==='/aivideo/assets/preference/get'||path==='/aivideo/assets/preference/save'){
   const next=async(params:any)=>{const images=process.env.TK_REPLICATE_IMAGES==='enabled'?await handleReplicateAsset(path,params):process.env.TK_FREE_IMAGES==='enabled'?await handleFreeImages(path,params):null;return images?images.data:storyPost(path,params)};
   const handled=await nativeVideoPreference(path,payload,async parameters=>{
    const duck=await duckImagePreferences(path,parameters,next);if(duck)return duck.data;const agnes=await agnesImagePreferences(path,parameters,next);return agnes?agnes.data:next(parameters);
   });
   if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}});
   const duck=await duckImagePreferences(path,payload,next);if(duck)return Response.json({code:0,data:duck.data},{headers:{'Cache-Control':'private, no-store'}});const images=await agnesImagePreferences(path,payload,next);if(images)return Response.json({code:0,data:images.data},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(path==='/aivideo/shot-videos/preview-prompt'&&payload.appId===RH_ENHANCED_MODEL_ID)body=JSON.stringify({...payload,appId:'64'});
  if(path==='/aivideo/episodes/update-storyboard-video-app'){
   const result=await saveNativeStoryboardVideoApp(payload,params=>storyPost(path,params));
   return Response.json({code:0,data:result},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(path==='/aivideo/runninghub-models/options'&&payload.capability==='IMAGE'){
   const official=await storyPost<any>(path,payload),custom=[...duckImageModels(),...agnesImageModels(),...(process.env.TK_REPLICATE_IMAGES==='enabled'?replicateImageModels():[]),...(process.env.TK_FREE_IMAGES==='enabled'?freeImageModels():[])].map(model=>({...model,tkShotImage:true,pairedT2iModel:'pairedT2iModel' in model?model.pairedT2iModel:shotImageModels().find(item=>item.id===model.id)?.pairedT2iModel})),items=[...custom,...(Array.isArray(official)?official:[])];
   return Response.json({code:0,data:items.filter((item,index)=>items.findIndex(other=>String(other?.id)===String(item?.id))===index)},{headers:{'Cache-Control':'private, no-store'}});
  }
  try{const handled=await handleDuckImages(path,payload,async params=>{const agnes=await handleAgnesImages(path,params,request,async nested=>{const local=await handleShotImages(path,nested);return local?local.data:storyPost(path,nested)});return agnes?agnes.data:(await handleShotImages(path,params))?.data??storyPost(path,params)});if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}})}catch(error){const msg=error instanceof Error?error.message:'Duck 生图桥失败';console.warn('TK Duck bridge request failed',JSON.stringify({path,message:msg.slice(0,500)}));return Response.json({code:400,msg,message:msg,error:msg,data:null},{headers:{'Cache-Control':'private, no-store'}})}
  try{const handled=await handleAgnesImages(path,payload,request,async params=>{const local=await handleShotImages(path,params);return local?local.data:storyPost(path,params)});if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}})}catch(error){const msg=error instanceof Error?error.message:'Agnes 生图接口失败';console.warn('TK Agnes request failed',JSON.stringify({path,message:msg.replace(/eyJ[A-Za-z0-9_.-]+/g,'[redacted]').slice(0,500)}));return Response.json({code:400,msg,message:msg,error:msg,data:null},{headers:{'Cache-Control':'private, no-store'}})}
  if(process.env.TK_FREE_IMAGES==='enabled'||process.env.TK_REPLICATE_IMAGES==='enabled'){try{const handled=await handleShotImages(path,payload);if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}})}catch(error){return Response.json({code:400,msg:error instanceof Error?error.message:'分镜图片接口失败',data:null},{status:400,headers:{'Cache-Control':'private, no-store'}})}}
  if(process.env.TK_REPLICATE_IMAGES==='enabled'){try{const handled=await handleReplicateAsset(path,payload);if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}})}catch(error){const msg=error instanceof Error?error.message:'Replicate 图片接口失败';return Response.json({code:msg.includes('402')?402:400,msg,data:null},{status:msg.includes('402')?402:400,headers:{'Cache-Control':'private, no-store'}})}}
  if(process.env.TK_FREE_IMAGES==='enabled'){try{const handled=await handleFreeImages(path,payload);if(handled)return Response.json({code:0,data:handled.data},{headers:{'Cache-Control':'private, no-store'}})}catch(error){return Response.json({code:400,msg:error instanceof Error?error.message:'免费图片接口失败',data:null},{status:400,headers:{'Cache-Control':'private, no-store'}})}}
  if(operation==='script-import'){
   let checked;try{checked=nativeScriptImport(payload)}catch(error){return Response.json({code:400,msg:error instanceof Error?error.message:'剧本解析参数无效。',data:null},{status:400,headers:{'Cache-Control':'private, no-store'}})}
   // Preserve the upstream business response. storyPost throws it into the
   // generic catch below and used to hide the exact cause behind a 502.
   body=JSON.stringify(checked);
   const setting=checked.videoSetting as Record<string,unknown>|undefined;
   creationSelection={mode:checked.mode,aspectRatio:checked.aspectRatio,stylePresetId:setting?.stylePresetId,directorStyleKey:setting?.directorStyleKey,videoAppId:setting?.videoAppId};
  }
  if(operation==='agent-message'){const checked=validateNativeAgentMessage(payload);if(!checked.ok)return Response.json({code:403,msg:checked.message,data:null},{status:403});body=JSON.stringify(checked.payload)}
  if(path==='/aivideo/episodes/film-sources'){const sources=await nativeFilmSources(String(payload.episodeId||''));if(sources)return Response.json({code:0,data:sources},{headers:{'Cache-Control':'private, no-store'}})}
  if(path==='/aivideo/runninghub-models/options'&&payload.capability==='VIDEO'){
   const models=await storyPost(path,payload);
   return Response.json({code:0,data:nativeCreationHome(request)?nativeCreationWorkflowModels(models):nativeWorkflowModels(models)},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(/^\/aivideo\/shot-videos\//.test(path)||path==='/aivideo/runninghub/query'){const history=await handleNativeHistory(path,payload);if(history.handled)return Response.json({code:0,data:history.data},{headers:{'Cache-Control':'private, no-store'}})}
 }
 const base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');
 const search=operation==='agent-message'||operation==='script-import'?'':new URL(request.url).search;
 const upstream=await fetch(base+path+search,{method:request.method,headers:{'Content-Type':type,Authorization:`Bearer ${token}`,'User-Language':'zh',Accept:request.headers.get('accept')||'application/json'},body,redirect:'manual',cache:'no-store'});
 if(upstream.status>=300&&upstream.status<400)return Response.json({code:502,msg:'官方接口返回跳转，已停止转发。',data:null},{status:502});
 if(path==='/aivideo/scenes/list'){
  const answer=await upstream.clone().json().catch(()=>null) as any;
  console.info('TK scene list diagnostic',JSON.stringify({httpStatus:upstream.status,code:answer?.code,message:typeof answer?.msg==='string'?answer.msg.replace(/eyJ[A-Za-z0-9_.-]+/g,'[redacted]').slice(0,200):null,dataType:Array.isArray(answer?.data)?'array':typeof answer?.data,dataKeys:answer?.data&&typeof answer.data==='object'?Object.keys(answer.data).slice(0,12):[],scenesType:Array.isArray(answer?.data?.scenes)?'array':typeof answer?.data?.scenes,sceneCount:Array.isArray(answer?.data?.scenes)?answer.data.scenes.length:null}));
 }
 if(path==='/aivideo/theater/process/access'){
  const access=await upstream.clone().json().catch(()=>null) as any;
  console.info('TK project access preflight',JSON.stringify({httpStatus:upstream.status,code:access?.code,mode:typeof access?.data?.mode==='string'?access.data.mode:undefined,dataKeys:access?.data&&typeof access.data==='object'?Object.keys(access.data):[],hasData:access?.data!=null}));
 }
 if(creationSelection){const result=await upstream.clone().json().catch(()=>null) as any;console.warn('TK creation upstream result',JSON.stringify({...creationSelection,httpStatus:upstream.status,code:result?.code,msg:typeof result?.msg==='string'?result.msg.slice(0,400):undefined,dataKeys:result?.data&&typeof result.data==='object'?Object.keys(result.data):[],jobId:result?.data?.jobId??null}));}
 if(path==='/aivideo/quick/job/status'){const result=await upstream.clone().json().catch(()=>null) as any;const job=result?.data;if(['DONE','ERROR','CANCELED'].includes(job?.status))console.warn('TK creation terminal result',JSON.stringify({id:job.id,status:job.status,errorCode:job.errorCode,error:typeof job.error==='string'?job.error.slice(0,400):undefined,steps:Array.isArray(job.steps)?job.steps.map((step:any)=>({stage:step.stage,status:step.status})):[],projectId:job.output?.data?.projectId,episodeId:job.output?.data?.episodeId}));}
 const responseHeaders=new Headers({'Cache-Control':'private, no-store','Content-Type':upstream.headers.get('content-type')||'application/json'});
 const disposition=upstream.headers.get('content-disposition');if(disposition)responseHeaders.set('Content-Disposition',disposition);
 if(upstream.ok&&responseHeaders.get('Content-Type')?.includes('application/json')&&/^\/aivideo\/(assets\/(get|list-by-episode|list-by-project|scene-list)|episodes\/studio-data|shots\/)/.test(path)){
  const answer=await upstream.json() as any;if(answer.code===0){answer.data=await filterClearedAssetPictures(path,answer.data);if(path==='/aivideo/episodes/studio-data')answer.data=await restoreNativeStoryboardVideoApp(answer.data)}return Response.json(answer,{status:upstream.status,headers:responseHeaders});
 }
 return new Response(upstream.body,{status:upstream.status,headers:responseHeaders});
 }catch(error){const message=error instanceof Error?error.message:'官方连接失败';const status=/owner|所有者|登录|sign.?in/i.test(message)?403:502;return Response.json({code:status,msg:status===403?'请以 TK 所有者身份登录。':'官方请求失败，请重试或查看接口返回结果。',data:null},{status,headers:{'Cache-Control':'private, no-store'}})}}
async function currentSiteTransport(request:Request,context:{params:Promise<{path:string[]}>}){return relocateMediaResponse(await transport(request,context),request)}
export const GET=currentSiteTransport;export const POST=currentSiteTransport;export const PUT=currentSiteTransport;
