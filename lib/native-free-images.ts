import {getStoryAccessToken} from '@/lib/story-auto-session';
import {env} from 'cloudflare:workers';
export {modelScope};
import {storyPost} from './runninghub-story';
import {buildReplicateAssetInput} from './replicate-image';
const ROOT='tk-private/free-images/',CF='tk-cloudflare-flux-klein',MS='tk-modelscope-qwen-edit';
const bucket=()=>{if(!env.BUCKET)throw Error('图片任务存储不可用');return env.BUCKET};
const enabled=()=>process.env.TK_FREE_IMAGES==='enabled';
const key=(id:string)=>ROOT+id+'.json';
const save=async(r:any)=>bucket().put(key(r.id),JSON.stringify(r),{httpMetadata:{contentType:'application/json'}});
async function read(id:string){if(!/^[a-f0-9-]{36}$/.test(id))throw Error('图片任务编号无效');const item=await bucket().get(key(id));if(!item)throw Error('图片任务不存在');return item.json<any>()}
function status(r:any){return {generationId:'tk-free:'+r.id,taskId:'tk-free:'+r.id,assetId:r.assetId,variantId:r.variantId,phase:r.phase,status:r.phase==='DONE'?'SUCCESS':r.phase==='FAILED'?'FAILED':'RUNNING',errorMessage:r.error,provider:r.provider,model:r.model,outputUrl:r.outputUrl,...r.phase==='DONE'?{resultImageUrl:r.outputUrl,resultImageUrls:[r.outputUrl],images:[{url:r.outputUrl}],results:[{fileUrl:r.outputUrl,url:r.outputUrl}]}:{}}}
export function freeImageModels(){
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',defaultValue:''},{fieldKey:'aspectRatio',type:'LIST',title:'画幅',defaultValue:'9:16',options:['1:1','9:16','16:9','3:4','4:3'].map(value=>({value}))},{fieldKey:'resolution',type:'LIST',title:'尺寸',defaultValue:'1K',options:[{value:'1K'}]}];
 return [{id:CF,displayName:'Cloudflare · FLUX.2 Klein 4B',name:'Cloudflare · FLUX.2 Klein 4B',capability:'IMAGE',skuId:null,requestTemplate:JSON.stringify(fields)},
 {id:MS,displayName:'魔搭 · Qwen Image Edit'+(!process.env.TK_MODELSCOPE_TOKEN?'（待连接）':''),name:'魔搭 · Qwen Image Edit',capability:'IMAGE',skuId:null,requestTemplate:JSON.stringify([fields[0],{fieldKey:'imageUrls',type:'IMAGE',title:'参考图',multipleInputs:true,maxCount:3,maxInputNum:3}])}];
}
const dimensions:Record<string,number[]>={'1:1':[1024,1024],'9:16':[720,1280],'16:9':[1280,720],'3:4':[864,1152],'4:3':[1152,864]};
async function persist(r:any,bytes:ArrayBuffer){
 if(bytes.byteLength<16||bytes.byteLength>20*1024*1024)throw Error('图片大小无效');const sig=new Uint8Array(bytes.slice(0,12));const mime=sig[0]===137&&sig[1]===80?'image/png':sig[0]===255&&sig[1]===216?'image/jpeg':String.fromCharCode(...sig.slice(0,4))==='RIFF'&&String.fromCharCode(...sig.slice(8))==='WEBP'?'image/webp':null;if(!mime)throw Error('返回内容不是图片');
 await bucket().put(ROOT+r.id+'.original.image',bytes,{httpMetadata:{contentType:mime}});
 const form=new FormData();for(const field of ['assetId','variantId','episodeId','characterImageMode','sceneImageMode'])if(r[field])form.set(field,r[field]);form.set('file',new File([bytes],'asset.'+(mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'webp'),{type:mime}));
 const base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');const response=await fetch(base+'/aivideo/assets/upload-image',{method:'POST',headers:{Authorization:'Bearer '+(await getStoryAccessToken()),'User-Language':'zh'},body:form});const answer=await response.json() as any;if(!response.ok||answer.code!==0)throw Error('原图已保存，但回写资产失败：'+String(answer.msg||response.status));
 const asset=await storyPost<any>('/aivideo/assets/get',{assetId:r.assetId});const variant=asset.variants?.find((item:any)=>String(item.id)===r.variantId);if(!variant?.imageUrl)throw Error('资产尚未确认保存图片');return String(variant.imageUrl);
}
async function modelScope(path:string,body?:any){const token=process.env.TK_MODELSCOPE_TOKEN;if(!token)throw Error('魔搭尚未连接：请先完成登录并配置 ModelScope Token。未提交改图。');const response=await fetch('https://api-inference.modelscope.cn/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...body?{'X-ModelScope-Async-Mode':'true'}:{'X-ModelScope-Task-Type':'image_generation'}},body:body?JSON.stringify(body):undefined,redirect:'manual'});const data=await response.json() as any;if(!response.ok){const message=String(data.message||data.errors?.message||data.error?.message||data.detail||'请求失败');throw Error('魔搭接口 '+response.status+'：'+(/bind your Alibaba Cloud account/i.test(message)?'请先在魔搭账号设置中绑定阿里云账号并完成平台要求的认证。':message)+'；已停止，未重试或切换收费通道。')}return data}
async function poll(r:any){
 if(['DONE','FAILED'].includes(r.phase))return status(r);
 if(r.provider==='cloudflare'&&Date.now()-Date.parse(r.createdAt)>5*60*1000){r.phase='FAILED';r.error='此前生图请求已中断，未获取到可保存的结果。未自动重试，请确认平台用量后手动生成。';await save(r);return status(r)}
 if(r.provider==='modelscope'){
  const data=await modelScope('tasks/'+encodeURIComponent(r.providerTaskId));
  if(data.task_status==='FAILED'){r.phase='FAILED';r.error=String(data.message||data.error||'魔搭改图失败');await save(r)}
  else if(data.task_status==='SUCCEED'){
   const lock=await bucket().put(ROOT+r.id+'.persisting','1',{onlyIf:new Headers({'If-None-Match':'*'})});if(lock)try{const url=new URL(data.output_images?.[0]);if(url.protocol!=='https:'||!['.modelscope.cn','.aliyuncs.com'].some(suffix=>url.hostname.endsWith(suffix)))throw Error('魔搭返回了不支持的图片地址');const image=await fetch(url,{redirect:'manual'});if(!image.ok)throw Error('魔搭图片下载失败');r.outputUrl=await persist(r,await image.arrayBuffer());r.phase='DONE';await save(r)}catch(error){r.phase='FAILED';r.error=error instanceof Error?error.message:'图片保存失败';await save(r)}
  }
 }
 return status(r);
}
export async function handleFreeImages(path:string,body:any):Promise<any>{
 if(!enabled())return null;
 if(path==='/aivideo/runninghub-models/options'&&body.capability==='IMAGE'&&body.usageScope==='SCENE_PROP_EDIT')return {data:freeImageModels().filter(model=>model.id===MS)};
 if(path==='/aivideo/runninghub-models/options'&&body.capability==='IMAGE'&&(!body.usageScope||['CHARACTER','SCENE','PROP','SCENE_PROP'].includes(body.usageScope)))return {data:freeImageModels()};
 if(path==='/aivideo/assets/preference/get'){const upstream=await storyPost<any>(path,body);return {data:{...upstream,characterAppId:CF,scenePropAppId:CF}}}
 if(path==='/aivideo/assets/preference/save'&&[body.characterAppId,body.scenePropAppId].some(x=>[CF,MS].includes(x))){const rest={...body};delete rest.characterAppId;delete rest.scenePropAppId;if(Object.keys(rest).some(x=>x!=='projectId'))await storyPost(path,rest);return {data:{characterAppId:CF,scenePropAppId:CF}}}
 const id=path==='/aivideo/runninghub/query'?body.taskId:path==='/aivideo/assets/generate-image/status'?body.generationId:null;if(String(id||'').startsWith('tk-free:'))return {data:await poll(await read(String(id).slice(8)))};
 if(!['/aivideo/assets/generate-image','/aivideo/assets/generate-image/async','/aivideo/assets/edit-image'].includes(path))return null;
 if(![CF,MS].includes(String(body.appId||'')))return null;
 if(body.stateId||body.customImageTypeId||body.imagePurpose==='REFERENCE')throw Error('此免费通道目前支持资产主形象与服装，当前图片类型尚未接入，未提交。');
 const editing=path.endsWith('/edit-image');if(editing&&!String(body.editPrompt||'').trim())throw Error('请填写改图要求');
 if(!/^[1-9][0-9]{0,19}$/.test(String(body.assetId||'')))throw Error('资产编号无效');
 const asset=await storyPost<any>('/aivideo/assets/get',{assetId:String(body.assetId)});const episodeId=String(body.episodeId||asset.episodeIds?.[0]||'');if(!/^[1-9][0-9]{0,19}$/.test(episodeId))throw Error('缺少剧集编号');
 const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});if(String(asset.projectId)!==String(studio.projectId||studio.project?.id))throw Error('资产与剧集不属于同一项目');
 const references=Array.isArray(body.referenceImageUrls)?body.referenceImageUrls.filter(Boolean):[];if(editing&&!references.length){const anchor=asset.variants?.find((v:any)=>String(v.id)===String(body.variantId||asset.defaultVariantId))?.imageUrl;if(anchor)references.push(anchor)}
 if(references.length>3||references.some((url:any)=>{try{return typeof url!=='string'||new URL(url).protocol!=='https:'}catch{return true}}))throw Error('魔搭改图最多接受3张HTTPS参考图');
 const useMS=editing||body.appId===MS||references.length>0;
 if(useMS&&!references.length)throw Error('魔搭改图需要参考图');if(useMS&&!process.env.TK_MODELSCOPE_TOKEN)throw Error('魔搭尚未连接：请先完成登录并配置 ModelScope Token。未提交改图。');
 if(!useMS&&(!process.env.TK_CLOUDFLARE_AI_TOKEN||!process.env.TK_CLOUDFLARE_ACCOUNT_ID))throw Error('Cloudflare生图凭据未配置');
 const groups=await storyPost<any[]>('/aivideo/styles/list',{});const preset=groups.flatMap(group=>group.presets||[]).find(item=>String(item.id)===String(asset.stylePresetId||studio.stylePresetId));
 // The edit API has no declared aspect-ratio parameter. Reuse the prompt builder without Replicate's ratio restrictions.
 const prepared=buildReplicateAssetInput({...body,appId:undefined,modelParams:useMS?undefined:body.modelParams,referenceImageUrls:references.slice(0,1)},asset,studio,preset);const ratio=String(body.modelParams?.aspectRatio||studio.orientation==='PORTRAIT'&&'9:16'||'16:9');if(!useMS&&!dimensions[ratio])throw Error('不支持所选画幅');
 const r:any={id:crypto.randomUUID(),assetId:String(asset.id),episodeId,variantId:prepared.variantId,provider:useMS?'modelscope':'cloudflare',model:useMS?'Qwen/Qwen-Image-Edit-2509':'@cf/black-forest-labs/flux-2-klein-4b',prompt:prepared.prompt,stylePresetId:prepared.stylePresetId,stylePrompt:prepared.stylePrompt,directorStyleKey:studio.storyboardDirectorStyleKey,requestedAspectRatio:ratio,characterImageMode:body.characterImageMode,sceneImageMode:body.sceneImageMode,phase:'PREPARING',createdAt:new Date().toISOString(),automaticUpscale:false};await save(r);
 try{
  if(useMS){const answer=await modelScope('images/generations',{model:r.model,prompt:r.prompt,image_url:references});if(!answer.task_id)throw Error('魔搭未返回任务编号，未自动重试');r.providerTaskId=answer.task_id;await save(r)}
  else{
   const [width,height]=dimensions[ratio];r.width=width;r.height=height;await save(r);const form=new FormData();form.set('prompt',r.prompt);form.set('width',String(width));form.set('height',String(height));
   const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(process.env.TK_CLOUDFLARE_ACCOUNT_ID!)+'/ai/run/'+r.model,{method:'POST',headers:{Authorization:'Bearer '+process.env.TK_CLOUDFLARE_AI_TOKEN},body:form,redirect:'manual'});const data=await response.json() as any;
   if(!response.ok||data.success===false)throw Error('Cloudflare生图失败（'+response.status+'）：'+String(data.errors?.map((e:any)=>e.message).join('；')||data.error||'额度不足或模型不可用')+'；已停止，未重试或切换收费通道。');
   const image=data.result?.image||data.image;if(typeof image!=='string')throw Error('Cloudflare未返回有效图片');const binary=atob(image.replace(/^data:image\/[^;]+;base64,/,''));const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));r.outputUrl=await persist(r,bytes.buffer);r.phase='DONE';await save(r);
  }
 }catch(error){r.phase='FAILED';r.error=error instanceof Error?error.message:'图片处理失败';await save(r);throw error}
 return {data:status(r)};
}

