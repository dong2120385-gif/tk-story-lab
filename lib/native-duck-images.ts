import {getStoryAccessToken} from '@/lib/story-auto-session';
import {requireNativeOwner} from '@/lib/native-session';
import {storyPost} from '@/lib/runninghub-story';
import {buildReplicateAssetInput} from '@/lib/replicate-image';
import {compileShotImage,prepareShotImage} from '@/lib/native-shot-images';
import {DUCK_IMAGE_ID,DUCK_IMAGE_NAME} from '@/lib/duck-image-model';
import {createDuckJob,duckJobsForShot,duckResult,readDuckJob,releaseDuckJob,saveDuckJob,type DuckBridgeJob} from '@/lib/duck-bridge';
import {env} from 'cloudflare:workers';

const ROOT='tk-private/duck-bridge/';
const numeric=(value:unknown)=>{const id=String(value||'');if(!/^[1-9]\d{0,23}$/.test(id))throw Error('图片所属编号无效');return id};
const isJob=(value:unknown)=>typeof value==='string'&&/^tk-duck:[a-f0-9-]{36}$/.test(value);
function view(job:DuckBridgeJob){return {...job.gridRecord,...job,...(job.target==='storyboard-grid'?{gridImageUrl:job.imageUrl,tiles:job.gridRecord?.tiles||[],selectedImageKeys:job.gridRecord?.selectedImageKeys||['grid']}:{ }),appId:DUCK_IMAGE_ID,appKey:DUCK_IMAGE_ID,runninghubAppId:DUCK_IMAGE_ID,model:DUCK_IMAGE_NAME,taskId:job.id,generationId:job.id,phase:job.status==='READY'?'DONE':job.status==='RESULT'?'SAVING':job.status,status:job.status==='RESULT'?'SAVING':job.status,source:'GENERATED',selected:false,shotId:job.fields.shotId,assetId:job.fields.assetId,variantId:job.fields.variantId,resultImageUrl:job.imageUrl,resultImageUrls:job.imageUrl?[job.imageUrl]:[],inputImageUrls:job.references}}
function queryView(job:DuckBridgeJob){const url=job.status==='READY'?job.imageUrl:undefined;return {...view(job),status:job.status==='READY'?'SUCCESS':job.status==='FAILED'?'FAILED':'RUNNING',outputUrl:url,results:url?[{url,fileUrl:url,outputType:'image'}]:[],images:url?[{url}]:[]}}

async function persist(job:DuckBridgeJob){
 if(job.status!=='RESULT'||!job.resultKey)return job;if(job.deleted){job.status='READY';await saveDuckJob(job);return job}
 const gate=ROOT+'saving/'+job.id,claimed=await env.BUCKET?.put(gate,'1',{onlyIf:new Headers({'If-None-Match':'*'})});if(!claimed)return job;
 try{const object=await duckResult(job);if(!object)throw Error('本机生图成品不存在');const bytes=await object.arrayBuffer(),mime=job.resultMime||object.httpMetadata?.contentType||'image/jpeg';
  if(job.target==='toolbox'){job.imageUrl='/api/duck-bridge/image?id='+encodeURIComponent(job.id);job.status='READY';await saveDuckJob(job);return job}
  const form=new FormData();for(const [name,value] of Object.entries(job.fields))form.set(name,value);form.set('file',new File([bytes],'duck.'+(mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg'),{type:mime}));
  const path=job.target==='asset'?'/aivideo/assets/upload-image':job.target==='storyboard-grid'?'/aivideo/shot-storyboard-grids/upload-image':'/aivideo/shot-'+job.target+'-images/upload-image',base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');
  const response=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+await getStoryAccessToken(),'User-Language':'zh'},body:form,redirect:'manual'}),answer=await response.json() as any;if(!response.ok||answer.code!==0)throw Error('Duck 成品已保留，回写未完成：'+String(answer.msg||response.status));
  if(job.target==='storyboard-grid')job.gridRecord=answer.data;job.upstreamId=answer.data?.id?String(answer.data.id):undefined;job.imageUrl=String(answer.data?.gridImageUrl||answer.data?.imageUrl||answer.data?.url||'');job.status='READY';job.errorMessage=undefined;await saveDuckJob(job);return job;
 }finally{await env.BUCKET?.delete(gate)}
}

async function sync(job:DuckBridgeJob){if(job.status==='RESULT')try{return await persist(job)}catch(error){job.errorMessage=error instanceof Error?error.message:'Duck 成品回写待恢复';await saveDuckJob(job)}return job}
async function start(body:any,target:DuckBridgeJob['target'],fields:Record<string,string>,slot:string){
 const owner=await requireNativeOwner(),prompt=String(body.prompt||'').trim(),references=(body.referenceImageUrls||body.images?.map((row:any)=>row.url)||[]).filter((value:unknown)=>typeof value==='string').slice(0,3);if(!prompt)throw Error('请填写 Duck 生图提示词');if(prompt.length>20000)throw Error('Duck 生图提示词不能超过 20000 字');
 return createDuckJob({userId:owner.userId,prompt,ratio:'1:1',references,target,fields,slot});
}

export async function duckImagePreferences(path:string,body:any,next:(body:any)=>Promise<any>){
 if(!path.startsWith('/aivideo/assets/preference/'))return null;const projectId=numeric(body.projectId),filename=ROOT+'preferences/'+projectId,old=await env.BUCKET?.get(filename),previous=old?await old.json<Record<string,unknown>>():{};
 if(path.endsWith('/get'))return {data:{...await next(body),...previous}};const rest={...body},local={...previous};for(const field of ['characterAppId','scenePropAppId']){const params=field==='characterAppId'?'characterModelParams':'scenePropModelParams';if(body[field]===DUCK_IMAGE_ID||body[field]===undefined&&previous[field]===DUCK_IMAGE_ID&&body[params]!==undefined){local[field]=DUCK_IMAGE_ID;if(body[params]!==undefined)local[params]=body[params];delete rest[field];delete rest[params]}else if(body[field]!==undefined){delete local[field];delete local[params]}}
 if(!Object.keys(previous).length&&!Object.keys(local).length)return null;const upstream=Object.keys(rest).some(field=>field!=='projectId')?await next(rest):{};await env.BUCKET?.put(filename,JSON.stringify(local));return {data:{...upstream,...local}};
}

export async function handleDuckImages(path:string,body:any,next:(body:any)=>Promise<any>):Promise<any>{
 const owner=await requireNativeOwner(),id=path==='/aivideo/runninghub/query'?body.taskId:path==='/aivideo/assets/generate-image/status'?body.generationId:null;if(isJob(id))return {data:queryView(await sync(await readDuckJob(owner.userId,id)))};
 const match=path.match(/^\/aivideo\/shot-(storyboard-images|blocking-images|storyboard-grids)(?:\/(generate-async|edit-async|list-batch|select|select-tile|video-selection|delete|cancel))?$/);
 if(match){const [,routeKind,action]=match,kind=routeKind==='storyboard-grids'?'storyboard-grid':routeKind.replace('-images','');
  if(action==='list-batch'||!action){const ids=action==='list-batch'?(body.ids||[]):[body.shotId||body.id],groups=new Map<string,DuckBridgeJob[]>();for(const value of ids){const shotId=numeric(value),jobs=await duckJobsForShot(owner.userId,kind,shotId);if(jobs.length)groups.set(shotId,jobs)}if(!groups.size)return null;const upstream=await next(body),merged=action==='list-batch'?{...upstream}:[];for(const [shotId,jobs] of groups){const synced=await Promise.all(jobs.map(sync)),rows=synced.filter(row=>!row.deleted),originals=action==='list-batch'?upstream?.[shotId]||[]:Array.isArray(upstream)?upstream:[],combined=[...rows.map(row=>({...view(row),selected:originals.some((item:any)=>String(item.id)===row.upstreamId&&item.selected)})),...originals.filter((item:any)=>!synced.some(row=>row.upstreamId===String(item.id)))];if(action==='list-batch')merged[shotId]=combined;else return {data:combined}}return {data:merged}}
  if(['select','select-tile','video-selection','delete','cancel'].includes(action||'')&&isJob(body.id||body.gridId)){const job=await readDuckJob(owner.userId,body.id||body.gridId);if(job.target!==kind)throw Error('图片类型不匹配');if((action==='cancel'||action==='delete')&&!['READY','FAILED'].includes(job.status)){job.status='CANCELED';job.errorMessage='已取消本机 Duck 生图';await releaseDuckJob(job)}if(job.upstreamId){const upstream=await next({...body,...body.id?{id:job.upstreamId}:{},...body.gridId?{gridId:job.upstreamId}:{}});if(kind==='storyboard-grid'&&upstream)job.gridRecord={...job.gridRecord,...upstream}}if(action==='delete')job.deleted=true;await saveDuckJob(job);return {data:view(job)}}
  if(['generate-async','edit-async'].includes(action||'')&&body.appId===DUCK_IMAGE_ID){const {shotId,shot,studio,preset}=await prepareShotImage({...body,resolution:undefined},kind);const refs=body.referenceImageUrls?.length?body.referenceImageUrls:(shot.shotAssets||[]).map((asset:any)=>asset.assetImageUrl).filter(Boolean),prepared=compileShotImage({...body,resolution:undefined,referenceImageUrls:refs},shot,studio,preset,kind);return {data:view(await start({...prepared,prompt:prepared.prompt,referenceImageUrls:prepared.references},kind as DuckBridgeJob['target'],{shotId},kind+'/'+shotId))}}
 }
 if(!['/aivideo/assets/generate-image','/aivideo/assets/generate-image/async','/aivideo/assets/edit-image'].includes(path)||body.appId!==DUCK_IMAGE_ID)return null;
 const assetId=numeric(body.assetId),asset=await storyPost<any>('/aivideo/assets/get',{assetId}),episodeId=numeric(body.episodeId||asset.episodeIds?.[0]),studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});if(String(asset.projectId)!==String(studio.projectId||studio.project?.id))throw Error('资产与剧集不属于同一项目');
 const groups=await storyPost<any[]>('/aivideo/styles/list',{}),preset=groups.flatMap(group=>group.presets||[]).find(item=>String(item.id)===String(asset.stylePresetId||studio.stylePresetId)),refs=[...(body.referenceImageUrls||[])],variant=asset.variants?.find((item:any)=>String(item.id)===String(body.variantId||asset.defaultVariantId))||asset.variants?.[0];if(!refs.length&&!body.disableAutoReference){const anchor=asset.referenceImageUrl||variant?.imageUrl;if(anchor)refs.push(anchor)}
 if(path.endsWith('/edit-image')&&!String(body.editPrompt||'').trim())throw Error('请填写改图要求');const prepared=buildReplicateAssetInput({...body,appId:undefined,referenceImageUrls:refs.slice(0,3)},asset,studio,preset),fields:Record<string,string>={assetId,episodeId,variantId:prepared.variantId};for(const field of ['stateId','customImageTypeId'])if(body[field])fields[field]=numeric(body[field]);for(const field of ['imagePurpose','characterImageMode','sceneImageMode'])if(body[field])fields[field]=String(body[field]);
 return {data:view(await start({prompt:prepared.prompt,referenceImageUrls:refs},'asset',fields,'asset/'+[assetId,fields.variantId,fields.stateId||'',fields.customImageTypeId||'',fields.imagePurpose||''].join('_')))};
}
