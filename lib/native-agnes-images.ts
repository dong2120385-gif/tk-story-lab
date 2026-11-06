import {getStoryAccessToken} from '@/lib/story-auto-session';
import {env,waitUntil} from 'cloudflare:workers';
import {AGNES_IMAGE_ID,AGNES_IMAGE_NAME} from './agnes-image-model';
import {PAVO_API_BASE,pavoJson,pavoHeaders,generationInput,freeEstimate,pavoImagePayload} from './pavo';
import {consumePavoStream,extractPavoEvents} from './pavo-events';
import {pavoOwnerToken} from './pavo-owner-auth';
import {storyPost} from './runninghub-story';
import {buildReplicateAssetInput} from './replicate-image';
import {compileShotImage,prepareShotImage} from './native-shot-images';
const ROOT='tk-private/agnes-images/',PREFIX='tk-agnes:';
type Job={id:string;status:string;createdAt:string;updatedAt:string;prompt:string;ratio?:string;resolution:string;references:string[];conversationId?:string;outputUrl?:string;imageUrl?:string;errorMessage?:string;target:'asset'|'storyboard'|'blocking'|'storyboard-grid'|'toolbox';gridRecord?:Record<string,any>;fields:Record<string,string>;upstreamId?:string;deleted?:boolean;slot:string};
const bucket=()=>{if(!env.BUCKET)throw Error('Agnes 图片任务存储不可用');return env.BUCKET};
const isJob=(id:unknown)=>typeof id==='string'&&/^tk-agnes:[a-f0-9-]{36}$/.test(id);
const key=(id:string)=>ROOT+'records/'+id+'.json';
const numeric=(value:unknown)=>{const id=String(value||'');if(!/^[1-9]\d{0,23}$/.test(id))throw Error('图片所属编号无效');return id};
async function read(id:string){if(!isJob(id))throw Error('Agnes 图片任务编号无效');const object=await bucket().get(key(id));if(!object)throw Error('Agnes 图片任务不存在');return object.json<Job>()}
async function save(job:Job){job.updatedAt=new Date().toISOString();await bucket().put(key(job.id),JSON.stringify(job));}
async function release(job:Job){const path=ROOT+'pending/'+job.slot,object=await bucket().get(path);if(object&&(await object.json<{id:string}>()).id===job.id)await bucket().delete(path)}
function view(job:Job){return {...job.gridRecord,...job,...(job.target==='storyboard-grid'?{gridImageUrl:job.imageUrl||job.outputUrl,tiles:job.gridRecord?.tiles||[],selectedImageKeys:job.gridRecord?.selectedImageKeys||['grid']}:{ }),appId:AGNES_IMAGE_ID,appKey:AGNES_IMAGE_ID,runninghubAppId:AGNES_IMAGE_ID,model:AGNES_IMAGE_NAME,taskId:job.id,generationId:job.id,phase:job.status==='READY'?'DONE':job.status,status:job.status,source:'GENERATED',selected:false,shotId:job.fields.shotId,assetId:job.fields.assetId,variantId:job.fields.variantId,resultImageUrl:job.imageUrl||job.outputUrl,resultImageUrls:job.imageUrl||job.outputUrl?[job.imageUrl||job.outputUrl]:[],inputImageUrls:job.references}}
function queryView(job:Job){const url=job.status==='READY'?(job.imageUrl||job.outputUrl):undefined;return {...view(job),status:job.status==='READY'?'SUCCESS':job.status==='FAILED'?'FAILED':'RUNNING',outputUrl:url,results:url?[{url,fileUrl:url,outputType:'image'}]:[],images:url?[{url}]:[]}}
function input(job:Job){return generationInput({kind:'image',prompt:job.prompt,ratio:job.ratio,resolution:job.resolution,images:job.references.map(url=>({url}))})}
/** Only generated artifact events supply download addresses; prompt/reference URLs never do. */
async function generatedBytes(address:string){
 const checked=(value:string)=>{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||/^(?:localhost|.*\.localhost|.*\.local|.*\.internal)$|^[\d.]+$|:/.test(url.hostname))throw Error('Agnes 返回了不支持的成品地址');return url};
 let url=checked(address),response:Response|undefined;for(let hop=0;hop<4;hop++){response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(30000)});if(![301,302,303,307,308].includes(response.status))break;const location=response.headers.get('location');if(!location)throw Error('Agnes 成品跳转缺少地址');url=checked(new URL(location,url).href)}
 if(!response?.ok||Number(response.headers.get('content-length'))>50*1024*1024)throw Error('Agnes 成品下载失败或超过 50 MB');
 if(!response.body)throw Error('Agnes 成品内容为空');const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>50*1024*1024)throw Error('Agnes 成品超过 50 MB');chunks.push(value)}}finally{await reader.cancel()}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}const mime=bytes[0]===137&&bytes[1]===80?'image/png':bytes[0]===255&&bytes[1]===216?'image/jpeg':String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'image/webp':null;if(!mime||size<16)throw Error('Agnes 未返回有效图片');return {bytes,mime};
}
async function persist(job:Job){
 if(!job.outputUrl)return;
 if(job.deleted){job.status='READY';await save(job);return}
 if(job.target==='toolbox'){job.imageUrl=job.outputUrl;job.status='READY';await save(job);return}
 const gate=ROOT+'saving/'+job.id,claimed=await bucket().put(gate,'1',{onlyIf:new Headers({'If-None-Match':'*'})});if(!claimed)return;
 try{
  const {bytes,mime}=await generatedBytes(job.outputUrl);await bucket().put(ROOT+'originals/'+job.id,bytes,{httpMetadata:{contentType:mime}});
  const form=new FormData();for(const [name,value] of Object.entries(job.fields))form.set(name,value);form.set('file',new File([bytes],'agnes.'+(mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'webp'),{type:mime}));
  const path=job.target==='asset'?'/aivideo/assets/upload-image':job.target==='storyboard-grid'?'/aivideo/shot-storyboard-grids/upload-image':'/aivideo/shot-'+job.target+'-images/upload-image',base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');
  const response=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+(await getStoryAccessToken()),'User-Language':'zh'},body:form,redirect:'manual'}),answer=await response.json() as any;
  if(!response.ok||answer.code!==0)throw Error('Agnes 成品已保留，回写未完成：'+String(answer.msg||response.status));
  if(job.target==='storyboard-grid')job.gridRecord=answer.data;job.upstreamId=answer.data?.id?String(answer.data.id):undefined;job.imageUrl=String(answer.data?.gridImageUrl||answer.data?.imageUrl||answer.data?.url||job.outputUrl);job.status='READY';job.errorMessage=undefined;await save(job);
 }finally{await bucket().delete(gate)}
}
async function poll(job:Job,token:string){
 if(['READY','FAILED'].includes(job.status)){await release(job);return job}
 if(!job.outputUrl&&job.conversationId){
  const result=extractPavoEvents(await pavoJson('/v1/pixa/conversation/replay?conversation_id='+encodeURIComponent(job.conversationId),token),'image');
  if(result.results.length){job.outputUrl=result.results[0].url;job.status='SAVING';job.errorMessage=undefined;await save(job);await release(job)}
  else if(result.errors.length){job.status='FAILED';job.errorMessage=result.errors.join('；');await save(job);await release(job)}
  else if((job.errorMessage&&Date.now()-Date.parse(job.createdAt)>120000)||Date.now()-Date.parse(job.createdAt)>480000){job.status='FAILED';job.errorMessage='Agnes 上游未在时限内返回本次生成结果，请重新生成；旧任务已释放，不会重复扣费';await save(job);await release(job)}
 }
 if(job.outputUrl)try{await persist(job)}catch(error){job.status='SAVING';job.errorMessage=error instanceof Error?error.message:'成品保存待恢复';await save(job)}
 return job;
}
async function finishSubmission(job:Job,token:string,prepared:ReturnType<typeof input>){
 let requested=false;
 try{
  console.info('TK Agnes submission',JSON.stringify({stage:'start',jobId:job.id,conversationId:job.conversationId,promptLength:job.prompt.length,referenceCount:job.references.length,resolution:job.resolution}));
  requested=true;
  const response=await fetch(PAVO_API_BASE+'/v1/chat/stream',{method:'POST',headers:{...pavoHeaders(token),Accept:'text/event-stream','Cache-Control':'no-cache'},body:JSON.stringify(pavoImagePayload(prepared,job.conversationId!,job.resolution)),signal:AbortSignal.timeout(28000),cache:'no-store'});
  console.info('TK Agnes submission',JSON.stringify({stage:'headers',jobId:job.id,status:response.status,contentType:response.headers.get('content-type')||''}));
  if(!response.ok){if([400,401,403,409,422,429].includes(response.status))requested=false;throw Error('Agnes 提交返回 '+response.status+'；请检查连接或已有会话')}
  if(!response.headers.get('content-type')?.includes('text/event-stream'))throw Error('Agnes 未返回事件流，保留会话待核对');
  let failure='';await consumePavoStream(response,(data,type)=>{const event=extractPavoEvents(data,'image',type);if(event.results.length)job.outputUrl=event.results[0].url;if(event.errors.length)failure=event.errors.join('；')},{maxDurationMs:1500});
  if(failure&&!job.outputUrl){job.status='FAILED';job.errorMessage=failure;await save(job);await release(job)}
  if(job.outputUrl){job.status='SAVING';await save(job);await release(job);await persist(job)}
 }catch(error){job.errorMessage=error instanceof Error?error.message:'Agnes 连接中断';job.status=job.outputUrl?'SAVING':requested?'PENDING':'FAILED';console.warn('TK Agnes submission',JSON.stringify({stage:'failed',jobId:job.id,status:job.status,error:job.errorMessage.slice(0,240)}));await save(job);if(job.status!=='PENDING')await release(job)}
}
async function submit(job:Job,token:string){
 const prepared=input(job),quote=await freeEstimate(prepared,token);job.resolution=quote.resolution;
 const path=ROOT+'pending/'+job.slot,old=await bucket().get(path);if(old){const previous=await read((await old.json<{id:string}>()).id);await poll(previous,token);const current=await bucket().get(path);if(current)throw Error('此图片已有 Agnes 任务，正在等待已有会话结果，未重复生成：'+previous.id)}
 const claimed=await bucket().put(path,JSON.stringify({id:job.id}),{onlyIf:new Headers({'If-None-Match':'*'})});if(!claimed)throw Error('此图片已有 Agnes 提交，未重复生成');
 await save(job);if(job.target==='storyboard'||job.target==='blocking'||job.target==='storyboard-grid')await bucket().put(ROOT+'shots/'+job.target+'/'+job.fields.shotId+'/'+job.id,'{}');
 try{
  const conversation=await pavoJson('/v1/chat/conversation',token,{title:job.prompt.slice(0,80),folder_id:'',kb_strict:false});if(!conversation?.conversation_id)throw Error('Agnes 未返回会话编号');job.conversationId=String(conversation.conversation_id);job.status='PENDING';await save(job);
  // Return the TK task immediately. The prior implementation waited for the
  // provider stream and the browser canceled the request at 30 seconds, leaving
  // an empty Pavo conversation and a permanent "生成中" record.
  waitUntil(finishSubmission(job,token,prepared));
 }catch(error){job.errorMessage=error instanceof Error?error.message:'Agnes 连接中断';job.status='FAILED';await save(job);await release(job);throw error}
 return view(job);
}
export async function startAgnesImage(request:Request,body:any,target:Job['target']='toolbox',fields:Record<string,string>={},slot?:string){
 const token=await pavoOwnerToken(request),references=(body.referenceImageUrls||body.images?.map((row:any)=>row.url)||[]).filter(Boolean),now=new Date().toISOString();
 const ratio=body.aspectRatio||body.ratio;if(ratio&&!['1:1','9:16','16:9','3:4','4:3'].includes(ratio))throw Error('Agnes 当前接入不支持所选画幅');
 const prepared=generationInput({kind:'image',prompt:body.prompt,ratio:body.aspectRatio||body.ratio,resolution:String(body.resolution||'').toLowerCase(),images:references.map((url:string)=>({url}))});
 const job:Job={id:PREFIX+crypto.randomUUID(),status:'PREPARING',createdAt:now,updatedAt:now,prompt:prepared.prompt,ratio:prepared.ratio,resolution:prepared.resolution,references,target,fields,slot:slot||'toolbox'};return submit(job,token);
}
export async function queryAgnesImage(request:Request,id:string){return queryView(await poll(await read(id),await pavoOwnerToken(request)))}
export async function agnesImageDiagnostics(episodeId:string){
 const sceneResult=await storyPost<any>('/aivideo/scenes/list',{episodeId:numeric(episodeId)}),scenes=Array.isArray(sceneResult)?sceneResult:sceneResult.scenes||[],records:any[]=[];
 for(const scene of scenes){const shotResult=await storyPost<any>('/aivideo/shots/list',{id:numeric(scene.id)}),shots=Array.isArray(shotResult)?shotResult:shotResult.shots||[];for(const shot of shots){for(const kind of ['storyboard','blocking','storyboard-grid']){const page=await bucket().list({prefix:ROOT+'shots/'+kind+'/'+numeric(shot.id)+'/',limit:100});for(const entry of page.objects){const job=await read(entry.key.split('/').pop()!);records.push({shotId:String(shot.id),kind,id:job.id,status:job.status,createdAt:job.createdAt,updatedAt:job.updatedAt,conversationId:job.conversationId||'',promptLength:job.prompt.length,referenceCount:job.references.length,error:job.errorMessage||'',hasOutput:Boolean(job.outputUrl),hasSavedImage:Boolean(job.imageUrl),deleted:Boolean(job.deleted)})}}}}
 return records.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function agnesImagePreferences(path:string,body:any,next:(body:any)=>Promise<any>){
 if(!path.startsWith('/aivideo/assets/preference/'))return null;const projectId=numeric(body.projectId),filename=ROOT+'preferences/'+projectId,old=await bucket().get(filename),previous=old?await old.json<Record<string,unknown>>():{};
 if(path.endsWith('/get'))return {data:{...await next(body),...previous}};
 const rest={...body},local={...previous};for(const field of ['characterAppId','scenePropAppId']){const params=field==='characterAppId'?'characterModelParams':'scenePropModelParams';if(body[field]===AGNES_IMAGE_ID||body[field]===undefined&&previous[field]===AGNES_IMAGE_ID&&body[params]!==undefined){local[field]=AGNES_IMAGE_ID;if(body[params]!==undefined)local[params]=body[params];delete rest[field];delete rest[params]}else if(body[field]!==undefined){delete local[field];delete local[params]}}
 if(!Object.keys(previous).length&&!Object.keys(local).length)return null;const upstream=Object.keys(rest).some(field=>field!=='projectId')?await next(rest):{};await bucket().put(filename,JSON.stringify(local));return {data:{...upstream,...local}};
}
export async function handleAgnesImages(path:string,body:any,request:Request,next:(body:any)=>Promise<any>):Promise<any>{
 const id=path==='/aivideo/runninghub/query'?body.taskId:path==='/aivideo/assets/generate-image/status'?body.generationId:null;
 if(isJob(id))return {data:await queryAgnesImage(request,id)};
 const match=path.match(/^\/aivideo\/shot-(storyboard-images|blocking-images|storyboard-grids)(?:\/(generate-async|edit-async|list-batch|select|select-tile|video-selection|delete|cancel))?$/);
 if(match){const [,routeKind,action]=match,kind=routeKind==='storyboard-grids'?'storyboard-grid':routeKind.replace('-images','');
  if(action==='list-batch'||!action){const ids=action==='list-batch'?(body.ids||[]):[body.shotId||body.id],groups=new Map<string,Job[]>();for(const value of ids){const shotId=numeric(value);let cursor:string|undefined;const jobs:Job[]=[];do{const page=await bucket().list({prefix:ROOT+'shots/'+kind+'/'+shotId+'/',cursor,limit:1000});jobs.push(...await Promise.all(page.objects.map(async item=>read(item.key.split('/').pop()!))));cursor=page.truncated?page.cursor:undefined}while(cursor);if(jobs.length)groups.set(shotId,jobs)}if(!groups.size)return null;
   const upstream=await next(body),merged=action==='list-batch'?{...upstream}:[];let token='';try{token=await pavoOwnerToken(request)}catch{}
   for(const [shotId,jobs] of groups){const synced=token?await Promise.all(jobs.map(row=>poll(row,token).catch(()=>row))):jobs,rows=synced.filter(row=>!row.deleted),originals=action==='list-batch'?upstream?.[shotId]||[]:Array.isArray(upstream)?upstream:[],combined=[...rows.map(row=>({...view(row),selected:originals.some((item:any)=>String(item.id)===row.upstreamId&&item.selected)})),...originals.filter((item:any)=>!synced.some(row=>row.upstreamId===String(item.id)))];if(action==='list-batch')merged[shotId]=combined;else return {data:combined}}return {data:merged};
  }
  if(['select','select-tile','video-selection','delete','cancel'].includes(action||'')&&isJob(body.id||body.gridId)){const job=await read(body.id||body.gridId);if(job.target!==kind)throw Error('图片类型不匹配');if((action==='cancel'||action==='delete')&&!['READY','FAILED'].includes(job.status)){job.status='FAILED';job.errorMessage=action==='cancel'?'已取消 Agnes 生成':'已删除未完成的 Agnes 任务';await release(job)}if(job.upstreamId){const upstream=await next({...body,...body.id?{id:job.upstreamId}:{},...body.gridId?{gridId:job.upstreamId}:{}});if(kind==='storyboard-grid'&&upstream)job.gridRecord={...job.gridRecord,...upstream}};if(action==='delete')job.deleted=true;await save(job);return {data:view(job)}}
  if(['generate-async','edit-async'].includes(action||'')&&body.appId===AGNES_IMAGE_ID){await pavoOwnerToken(request);const {shotId,shot,studio,preset}=await prepareShotImage({...body,resolution:undefined},kind);const refs=body.referenceImageUrls?.length?body.referenceImageUrls:(shot.shotAssets||[]).map((asset:any)=>asset.assetImageUrl).filter(Boolean);const prepared=compileShotImage({...body,resolution:undefined,referenceImageUrls:refs},shot,studio,preset,kind);return {data:await startAgnesImage(request,{...prepared,prompt:prepared.prompt,aspectRatio:prepared.ratio,referenceImageUrls:prepared.references,resolution:body.resolution||body.modelParams?.resolution},kind as Job['target'],{shotId},kind+'/'+shotId)}}
 }
 if(!['/aivideo/assets/generate-image','/aivideo/assets/generate-image/async','/aivideo/assets/edit-image'].includes(path)||body.appId!==AGNES_IMAGE_ID)return null;
 await pavoOwnerToken(request);const assetId=numeric(body.assetId),asset=await storyPost<any>('/aivideo/assets/get',{assetId}),episodeId=numeric(body.episodeId||asset.episodeIds?.[0]),studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});if(String(asset.projectId)!==String(studio.projectId||studio.project?.id))throw Error('资产与剧集不属于同一项目');
 const groups=await storyPost<any[]>('/aivideo/styles/list',{}),preset=groups.flatMap(group=>group.presets||[]).find(item=>String(item.id)===String(asset.stylePresetId||studio.stylePresetId));
 const refs=[...(body.referenceImageUrls||[])],variant=asset.variants?.find((item:any)=>String(item.id)===String(body.variantId||asset.defaultVariantId))||asset.variants?.[0];if(!refs.length&&!body.disableAutoReference){const anchor=asset.referenceImageUrl||variant?.imageUrl;if(anchor)refs.push(anchor)}
 if(path.endsWith('/edit-image')&&!String(body.editPrompt||'').trim())throw Error('请填写改图要求');
 const prepared=buildReplicateAssetInput({...body,appId:undefined,referenceImageUrls:refs.slice(0,1)},asset,studio,preset),fields:Record<string,string>={assetId,episodeId,variantId:prepared.variantId};
 for(const field of ['stateId','customImageTypeId'])if(body[field])fields[field]=numeric(body[field]);for(const field of ['imagePurpose','characterImageMode','sceneImageMode'])if(body[field])fields[field]=String(body[field]);
 const slot='asset/'+[assetId,fields.variantId,fields.stateId||'',fields.customImageTypeId||'',fields.imagePurpose||'',fields.characterImageMode||'',fields.sceneImageMode||''].join('_');
 return {data:await startAgnesImage(request,{prompt:prepared.prompt,referenceImageUrls:refs,aspectRatio:body.modelParams?.aspectRatio||prepared.input.aspect_ratio,resolution:body.modelParams?.resolution},'asset',fields,slot)};
}
