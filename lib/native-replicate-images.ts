import {getStoryAccessToken} from '@/lib/story-auto-session';
import {env} from 'cloudflare:workers';
import {storyPost} from './runninghub-story';
import {buildReplicateAssetInput,replicateImageModels,replicateRequest} from './replicate-image';
const ROOT='tk-private/replicate-images/';
const store=()=>{if(!env.BUCKET)throw Error('图片任务存储不可用。');return env.BUCKET};
const key=(id:string)=>ROOT+id+'.json';
async function read(id:string){const object=await store().get(key(id));if(!object)throw Error('没有找到 Replicate 图片任务。');return object.json<any>()}
async function save(record:any){await store().put(key(record.id),JSON.stringify(record),{httpMetadata:{contentType:'application/json'}})}
function result(record:any){return {generationId:'tk-replicate:'+record.id,taskId:'tk-replicate:'+record.id,assetId:record.assetId,variantId:record.variantId,phase:record.phase,generationStatus:record.phase==='DONE'?'SUCCESS':record.phase==='FAILED'?'FAILED':'PROCESSING',outputUrl:record.outputUrl,...record.phase==='DONE'?{resultImageUrl:record.outputUrl,resultImageUrls:[record.outputUrl]}:{},errorMessage:record.error,provider:'replicate',model:record.model}}
async function persistPredictionImage(record:any,prediction:any,kind:'original'|'upscaled'){
 const url=Array.isArray(prediction.output)?prediction.output[0]:prediction.output;
 const target=new URL(String(url||''));if(target.protocol!=='https:'||!(target.hostname==='replicate.delivery'||target.hostname.endsWith('.replicate.delivery')))throw Error('Replicate 返回了不支持的图片地址。');
 const response=await fetch(target.href,{redirect:'manual'});if(!response.ok)throw Error('Replicate 图片下载失败或返回了跳转。');
 const bytes=await response.arrayBuffer();if(bytes.byteLength<16||bytes.byteLength>20*1024*1024)throw Error('返回图片大小无效。');
 const sig=new Uint8Array(bytes.slice(0,12));const mime=sig[0]===137&&sig[1]===80?'image/png':sig[0]===255&&sig[1]===216?'image/jpeg':String.fromCharCode(...sig.slice(0,4))==='RIFF'&&String.fromCharCode(...sig.slice(8))==='WEBP'?'image/webp':null;if(!mime)throw Error('Replicate 返回内容不是有效图片。');
 await store().put(ROOT+record.id+'.'+kind+'.image',bytes,{httpMetadata:{contentType:mime}});
 const form=new FormData();form.set('assetId',record.assetId);form.set('variantId',record.variantId);form.set('episodeId',record.episodeId);form.set('file',new File([bytes],'replicate.'+(mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'webp'),{type:mime}));
 if(record.characterImageMode)form.set('characterImageMode',record.characterImageMode);if(record.sceneImageMode)form.set('sceneImageMode',record.sceneImageMode);
 const base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');
 const uploaded=await fetch(base+'/aivideo/assets/upload-image',{method:'POST',headers:{Authorization:`Bearer ${(await getStoryAccessToken())}`,'User-Language':'zh'},body:form});const answer=await uploaded.json() as any;
 if(!uploaded.ok||answer?.code!==0)throw Error('Replicate 已生成图片，但回写资产失败：'+String(answer?.msg||uploaded.status));
 const asset=await storyPost<any>('/aivideo/assets/get',{assetId:record.assetId});const variant=(asset?.variants||[]).find((item:any)=>String(item.id)===record.variantId);
 if(!variant?.imageUrl)throw Error('资产接口没有返回已保存的形象图，未标记完成。');
 return {url:String(variant.imageUrl),upload:answer.data};
}
export async function handleReplicateAsset(path:string,body:any){
 if(process.env.TK_REPLICATE_IMAGES!=='enabled')return null;
 if(path==='/aivideo/runninghub-models/options'&&body.capability==='IMAGE'&&(!body.usageScope||['CHARACTER','SCENE','PROP','SCENE_PROP'].includes(body.usageScope)))return {data:replicateImageModels()};
 if(path==='/aivideo/runninghub/query'&&String(body.taskId||'').startsWith('tk-replicate:')){
  const checked=await handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:body.taskId});const data=checked!.data;
  return {data:{...data,status:data.phase==='DONE'?'SUCCESS':data.phase==='FAILED'?'FAILED':'RUNNING',errorMessage:data.errorMessage,images:data.phase==='DONE'?[{url:data.outputUrl,imageUrl:data.outputUrl}]:[],results:data.phase==='DONE'?[{url:data.outputUrl,fileUrl:data.outputUrl}]:[]}};
 }
 if(path==='/aivideo/assets/preference/get'){
  const upstream=await storyPost<any>(path,body);const object=await store().get(ROOT+'preferences/'+encodeURIComponent(String(body.projectId))+'.json');const local=object?await object.json<any>():{};
  return {data:{...upstream,characterAppId:replicateImageModels()[0].id,scenePropAppId:replicateImageModels()[0].id,...local}};
 }
 if(path==='/aivideo/assets/preference/save'&&[body.characterAppId,body.scenePropAppId].some(value=>String(value||'').startsWith('tk-replicate-'))){
  if(!/^[1-9][0-9]{0,19}$/.test(String(body.projectId||'')))throw Error('项目编号无效。');
  const filename=ROOT+'preferences/'+body.projectId+'.json',object=await store().get(filename),local=object?await object.json<any>():{};
  for(const field of ['characterAppId','scenePropAppId'])if(body[field]){if(!replicateImageModels().some(item=>item.id===body[field]))throw Error('未知 Replicate 图片模型。');local[field]=body[field]}
  const rest={...body};delete rest.characterAppId;delete rest.scenePropAppId;if(Object.keys(rest).some(field=>field!=='projectId'))await storyPost(path,rest);
  await store().put(filename,JSON.stringify(local));return {data:{...local,provider:'replicate'}};
 }
 if(['/aivideo/assets/generate-image/async','/aivideo/assets/generate-image','/aivideo/assets/edit-image'].includes(path)){
  if(!replicateImageModels().some(item=>item.id===String(body.appId||'')))return null;
  const editing=path==='/aivideo/assets/edit-image';
  if(body.imagePurpose==='REFERENCE')throw Error('参考画布的独立图片回写尚未接入 Replicate，未提交任务。请使用资产主形象改图。');
  if(editing&&!String(body.editPrompt||'').trim())throw Error('请填写改图要求，未提交任务。');
  if(body.stateId||body.customImageTypeId)throw Error('当前 Replicate 接入支持角色主形象、服装、场景与道具；状态图和自定义图片类型尚未接入，未提交生成。');
  if(!/^[1-9][0-9]{0,19}$/.test(String(body.assetId||'')))throw Error('资产编号无效。');
  const asset=await storyPost<any>('/aivideo/assets/get',{assetId:String(body.assetId)});
  const episodeId=String(body.episodeId||asset.episodeIds?.[0]||'');if(!/^[1-9][0-9]{0,19}$/.test(episodeId))throw Error('缺少资产所属剧集。');
  const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});
  if(String(asset.projectId)!==String(studio.projectId||studio.project?.id))throw Error('资产与剧集不属于同一项目。');
  const groups=await storyPost<any[]>('/aivideo/styles/list',{});const styleId=String(asset.stylePresetId||studio.stylePresetId||'');const preset=groups.flatMap(group=>group.presets||[]).find(item=>String(item.id)===styleId);
  const anchor=asset.referenceImageUrl||(asset.variants||[]).find((item:any)=>String(item.id)===String(asset.defaultVariantId))?.imageUrl;
  const effective={...body,...!body.disableAutoReference&&!body.referenceImageUrls?.length&&anchor?{referenceImageUrls:[anchor]}:{},...editing?{appId:'tk-replicate-kontext-pro'}:{}};
  const prepared=buildReplicateAssetInput(effective,asset,studio,preset);const id=crypto.randomUUID(),record:any={id,assetId:String(asset.id),episodeId,...prepared,directorStyleKey:studio.storyboardDirectorStyleKey,characterImageMode:body.characterImageMode,sceneImageMode:body.sceneImageMode,phase:'PREPARING',createdAt:new Date().toISOString()};
  // No provider fallback or automatic paid retry. A 402 ends this request.
  const prediction=await replicateRequest('/models/'+prepared.model+'/predictions',{input:prepared.input});if(!prediction?.id)throw Error('Replicate 未返回任务编号，请先检查任务列表；未自动重试。');record.predictionId=prediction.id;await save(record);return {data:result(record)};
 }
 if(path==='/aivideo/assets/generate-image/status'&&String(body.generationId||'').startsWith('tk-replicate:')){
  const id=String(body.generationId).slice(13);if(!/^[a-f0-9-]{36}$/.test(id))throw Error('图片任务编号无效。');const record=await read(id);
  // This exact edge-runtime failure occurred before any download/upload or Topaz
  // submission. Resume persistence of the same prediction, never resubmit it.
  if(record.phase==='FAILED'&&String(record.error).startsWith('Invalid redirect value,')&&!record.originalOutputUrl&&!record.upscalePredictionId){await store().delete(ROOT+id+'.generated');record.phase='PREPARING';delete record.error;await save(record)}
  if(!['DONE','FAILED'].includes(record.phase)){
   const upscaling=record.phase==='UPSCALING';const prediction=await replicateRequest('/predictions/'+encodeURIComponent(upscaling?record.upscalePredictionId:record.predictionId));
   if(prediction.status==='succeeded'){
    const lock=await store().put(ROOT+id+(upscaling?'.upscaled':'.generated'),'1',{onlyIf:new Headers({'If-None-Match':'*'})});
    if(lock)try{
     const persisted=await persistPredictionImage(record,prediction,upscaling?'upscaled':'original');record.outputUrl=persisted.url;
     if(upscaling){record.upscaledOutputUrl=persisted.url;record.phase='DONE';record.completedAt=new Date().toISOString()}
     else{record.originalOutputUrl=persisted.url;await save(record);const image=Array.isArray(prediction.output)?prediction.output[0]:prediction.output;const enhanced=await replicateRequest('/models/topazlabs/image-upscale/predictions',{input:{image,upscale_factor:'2x',enhance_model:'High Fidelity V2',output_format:'png',face_enhancement:false}});record.upscalePredictionId=enhanced.id;record.phase='UPSCALING'}
     await save(record);
    }catch(error){record.phase='FAILED';record.error=(record.originalOutputUrl?'原图已保存；':'')+(error instanceof Error?error.message:'图片处理失败');await save(record)}
   }else if(['failed','canceled'].includes(prediction.status)){record.phase='FAILED';record.error=(record.originalOutputUrl?'原图已保存；Topaz 放大未完成：':'')+String(prediction.error||'Replicate 图片任务已停止。');await save(record)}
  }
  return {data:result(record)};
 }
 return null;
}
