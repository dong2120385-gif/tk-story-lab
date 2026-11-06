import {getStoryAccessToken} from '@/lib/story-auto-session';
import {env} from 'cloudflare:workers';
import {storyPost} from './runninghub-story';
import {freeImageModels,modelScope} from './native-free-images';
import {replicateImageModels,replicateRequest} from './replicate-image';
const ROOT='tk-private/shot-images/',PREFIX='tk-shot-image:';
const sizes:Record<string,[number,number]>={'16:9':[1280,720],'9:16':[720,1280]};
const store=()=>{if(!env.BUCKET)throw Error('分镜图片存储不可用');return env.BUCKET};
type Row={id:string;shotId:string;kind:string;appId:string;provider:string;status:string;createdAt:string;prompt:string;references:string[];ratio:string;taskId?:string;imageUrl?:string;upstreamId?:string;errorMessage?:string;deleted?:boolean};
function safe(value:unknown){const id=String(value||'');if(!/^[1-9][0-9]{0,19}$/.test(id))throw Error('镜头编号无效');return id}
function local(value:unknown){return typeof value==='string'&&/^tk-shot-image:[a-f0-9-]{36}$/.test(value)}
const key=(id:string)=>ROOT+'records/'+id+'.json';
async function save(row:Row){await store().put(key(row.id),JSON.stringify(row));await store().put(ROOT+'shots/'+row.kind+'/'+row.shotId+'/'+row.id+'.json','{}');if(row.status!=='PENDING'){const gate=ROOT+'pending/'+row.kind+'/'+row.shotId,object=await store().get(gate);if(object&&(await object.json<{id:string}>()).id===row.id)await store().delete(gate)}}
async function read(id:string){if(!local(id))throw Error('图片记录编号无效');const item=await store().get(key(id));if(!item)throw Error('没有找到分镜图片任务');return item.json<Row>()}
function view(row:Row){return {...row,runninghubAppId:row.appId,appKey:row.appId,taskId:row.id,source:'GENERATED',selected:false,inputImageUrls:row.references}}
export function shotImageModels(){return [...(process.env.TK_FREE_IMAGES==='enabled'?freeImageModels():[]),...(process.env.TK_REPLICATE_IMAGES==='enabled'?replicateImageModels():[])].map(model=>{const name=model.name.replace(' → Topaz 2×',''),base={...model,name,displayName:name,tkShotImage:true};return {...base,pairedT2iModel:base}})}
function text(value:any):string{return typeof value==='string'?value:value&&typeof value==='object'?Object.values(value).map(text).join('\n'):''}
export function directorImagePrompt(director:any){
 // System presets expose public descriptions, custom presets may also expose full instructions.
 return text(director?.storyboardContent).trim()||[director?.name,director?.brief,director?.useScenario].filter(Boolean).join('\n').trim();
}
export async function prepareShotImage(body:any,kind:string){
 const shotId=safe(body.shotId),shot=await storyPost<any>('/aivideo/shots/get',{id:shotId}),studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId:safe(shot.episodeId)}),groups=await storyPost<any[]>('/aivideo/styles/list',{}),styleId=shot.styleOverride?.presetId||studio.stylePresetId||studio.project?.stylePresetId,preset=groups.flatMap(group=>group.presets||[]).find(item=>String(item.id)===String(styleId));
 const directorKey=String(studio.storyboardDirectorStyleKey||studio.project?.storyboardDirectorStyleKey||'');
 if(directorKey&&!studio.storyboardDirectorStyleContent){const directors=await storyPost<any[]>(directorKey.startsWith('custom-')?'/aivideo/director-styles/custom/list':'/aivideo/director-styles/list',{}),director=directors.find(item=>String(item.styleKey||item.id)===directorKey.replace(/^custom-/,'')),content=directorImagePrompt(director);if(!content)throw Error('所选导演风格内容不可用，未提交生图');studio.storyboardDirectorStyleContent=content}
 return {shotId,shot,studio,preset,prepared:compileShotImage(body,shot,studio,preset,kind)};
}
export function compileShotImage(body:any,shot:any,studio:any,preset:any,kind:string){
 const ratio=String(body.aspectRatio||(studio.orientation==='PORTRAIT'?'9:16':'16:9'));if(!sizes[ratio])throw Error('分镜图片当前支持 16:9、9:16');
 if(body.resolution&&!/^1k$/i.test(String(body.resolution)))throw Error('此通道只支持原始 1K；放大请单独处理');
 const edit=String(body.editPrompt||'').trim(),source=text(body.prompt||shot.narrativeCache||shot.visualDescription||shot.description||shot.narrative||shot.content);
 if(!edit&&!source.trim())throw Error('镜头缺少画面描述，未提交生图');
 const style=String(preset?.prompt||preset?.promptEn||'').trim();if(!style)throw Error('画面风格缺少实际提示词，未提交生图');
 const director=text(studio.storyboardDirectorStyleContent||studio.project?.storyboardDirectorStyleContent),assets=(shot.shotAssets||[]).map((asset:any)=>[asset.assetName,asset.description,asset.emotionNote].filter(Boolean).join('：')).join('\n');
 const references=[...new Set<string>((Array.isArray(body.referenceImageUrls)?body.referenceImageUrls:[]).filter(Boolean))];
 if(!references.length&&['tk-modelscope-qwen-edit','tk-replicate-kontext-pro'].includes(body.appId))for(const asset of shot.shotAssets||[])if(asset.assetImageUrl&&!references.includes(asset.assetImageUrl))references.push(asset.assetImageUrl);
 const maxReferences=body.appId==='tk-agnes-image-25-flash'?6:3;if(references.length>maxReferences||references.some(url=>{try{return new URL(url).protocol!=='https:'}catch{return true}}))throw Error('改图最多支持 '+maxReferences+' 张 HTTPS 参考图');
 const header=kind==='storyboard-grid'?'生成一张3×3电影分镜图，按从左到右、从上到下呈现本镜头九个连续关键状态。九格等大，人物身份、服装、道具、空间轴线与运动方向保持一致；每格景别或动作阶段有所变化，细分隔线，无新增字幕。':kind==='blocking'?'生成本镜头的单张站位图，清晰表达人物相对位置、视线、景别和机位。':'生成本镜头的单张电影故事板画面，无拼贴、无九宫格、无新增字幕。';
 const settings=['关联素材：'+assets,'画面风格：'+style,director?'导演风格：'+director:'',edit?'修改要求：'+edit+'；保留未要求改变的人物身份和细节。':'',`画幅 ${ratio}`].filter(Boolean).join('\n');
 // Reserve room for the selected styles and edit requirements BEFORE shortening the narrative.
 // ModelScope rejects prompts over 4,000 characters, including our appended instructions.
 const limit=body.appId==='tk-modelscope-qwen-edit'?4000:16000,available=limit-header.length-settings.length-2;
 if(available<128)throw Error('风格、素材与改图要求过长，请精简后再提交；未丢弃所选风格');
 const prompt=[header,source.slice(0,available),settings].join('\n');
 return{ratio,prompt,references};
}
async function downloadImage(address:string,provider:string){const url=new URL(address),domains=provider==='modelscope'?['modelscope.cn','aliyuncs.com']:['replicate.delivery'];if(url.protocol!=='https:'||!domains.some(host=>url.hostname===host||url.hostname.endsWith('.'+host)))throw Error('图片地址不属于所选提供方');const response=await fetch(url,{redirect:'manual'});if(!response.ok)throw Error('上游图片下载失败');if(Number(response.headers.get('content-length'))>20*1024*1024)throw Error('图片超过 20 MB');return response.arrayBuffer()}
async function persist(row:Row,bytes:ArrayBuffer){
 if(bytes.byteLength<16||bytes.byteLength>20*1024*1024)throw Error('图片大小无效');const sig=new Uint8Array(bytes.slice(0,12)),mime=sig[0]===137&&sig[1]===80?'image/png':sig[0]===255&&sig[1]===216?'image/jpeg':String.fromCharCode(...sig.slice(0,4))==='RIFF'&&String.fromCharCode(...sig.slice(8))==='WEBP'?'image/webp':null;if(!mime)throw Error('上游未返回有效图片');
 await store().put(ROOT+'originals/'+row.id+'.image',bytes,{httpMetadata:{contentType:mime}});
 const form=new FormData();form.set('shotId',row.shotId);form.set('file',new File([bytes],'shot.'+(mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'webp'),{type:mime}));
 const base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.ai').replace(/\/$/,'');const response=await fetch(base+'/aivideo/shot-'+row.kind+'-images/upload-image',{method:'POST',headers:{Authorization:'Bearer '+(await getStoryAccessToken()),'User-Language':'zh'},body:form});const answer=await response.json() as any;
 if(!response.ok||answer.code!==0||!answer.data?.id||!answer.data?.imageUrl)throw Error('原图已保存，但镜头图片回写未确认：'+String(answer.msg||response.status));
 row.upstreamId=String(answer.data.id);row.imageUrl=String(answer.data.imageUrl);row.status='READY';await save(row);
}
async function poll(row:Row){
 if(row.status!=='PENDING')return row;
 try{
  let address='';if(row.provider==='cloudflare'){if(Date.now()-Date.parse(row.createdAt)>300000){row.status='FAILED';row.errorMessage='此前生图请求已中断；未自动重试。';await save(row)}return row}if(!row.taskId)return row;
  if(row.provider==='modelscope'){const result=await modelScope('tasks/'+encodeURIComponent(row.taskId));if(result.task_status==='FAILED')throw Error(String(result.message||'魔搭任务失败'));if(result.task_status==='SUCCEED')address=String(result.output_images?.[0]||'')}
  else{const result=await replicateRequest('/predictions/'+encodeURIComponent(row.taskId));if(['failed','canceled'].includes(result.status))throw Error(String(result.error||'Replicate 任务结束'));if(result.status==='succeeded')address=String(Array.isArray(result.output)?result.output[0]:result.output||'')}
  if(address){const lock=await store().put(ROOT+'persisting/'+row.id,'1',{onlyIf:new Headers({'If-None-Match':'*'})});if(lock)await persist(row,await downloadImage(address,row.provider));else return await read(row.id)}
 }catch(error){row.status='FAILED';row.errorMessage=error instanceof Error?error.message:'图片任务失败';await save(row)}return row;
}
async function rowsFor(kind:string,shotId:string){let cursor:string|undefined,rows:Row[]=[];do{const page=await store().list({prefix:ROOT+'shots/'+kind+'/'+shotId+'/',cursor,limit:1000});for(const item of page.objects){const row=await read(item.key.split('/').pop()!.replace(/\.json$/,''));if(!row.deleted)rows.push(await poll(row))}cursor=page.truncated?page.cursor:undefined}while(cursor);return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))}
export async function handleShotImages(path:string,body:any):Promise<any>{
 if(path==='/aivideo/runninghub/query'&&local(body.taskId)){const row=await poll(await read(body.taskId));return{data:{...view(row),status:row.status==='READY'?'SUCCESS':row.status==='FAILED'?'FAILED':'RUNNING',outputUrl:row.imageUrl,results:row.imageUrl?[{url:row.imageUrl,fileUrl:row.imageUrl}]:[]}}}
 const match=path.match(/^\/aivideo\/shot-(storyboard|blocking)-images(?:\/(generate-async|edit-async|list-batch|select|delete|cancel))?$/);if(!match)return null;const [,kind,action]=match;
 if(action==='list-batch'||!action){const upstream=await storyPost<any>(path,body),ids=action==='list-batch'?(body.ids||[]):[body.shotId||body.id],merged:any=action==='list-batch'?{...upstream}:null;for(const value of ids){const id=safe(value),localRows=await rowsFor(kind,id);if(!localRows.length)continue;const originals=action==='list-batch'?upstream?.[id]||[]:Array.isArray(upstream)?upstream:[],list=[...localRows.map(row=>({...view(row),selected:originals.some((item:any)=>String(item.id)===row.upstreamId&&item.selected)})),...originals.filter((item:any)=>!localRows.some(row=>row.upstreamId===String(item.id)))];if(action==='list-batch')merged[id]=list;else return{data:list}}return{data:action==='list-batch'?merged:upstream}}
 if(['select','delete','cancel'].includes(action||'')&&local(body.id)){const row=await read(body.id);if(row.kind!==kind)throw Error('图片类型不匹配');if(action==='cancel'&&row.status==='PENDING')throw Error('此提供方暂未接入取消；任务仍保留，请等待结果。');if(row.upstreamId)await storyPost(path,{...body,id:row.upstreamId});if(action==='delete')row.deleted=true;await save(row);return{data:view(row)}}
 if(!['generate-async','edit-async'].includes(action||'')||!shotImageModels().some(model=>model.id===body.appId))return null;
 const {shotId,prepared}=await prepareShotImage(body,kind),appId=String(body.appId),provider=appId.startsWith('tk-replicate-')?'replicate':appId==='tk-modelscope-qwen-edit'?'modelscope':'cloudflare';
 if(action==='edit-async'&&!String(body.editPrompt||'').trim())throw Error('请填写改图要求');
 if(provider==='cloudflare'&&(prepared.references.length||action==='edit-async'))throw Error('此 Cloudflare 通道仅接入文生图；改图请选择魔搭或 Kontext，未提交任务');
 if((provider==='modelscope'||appId==='tk-replicate-kontext-pro')&&!prepared.references.length)throw Error('改图模型需要参考图；请先上传或关联带图片的素材');
 if(appId==='tk-replicate-kontext-pro'&&prepared.references.length!==1)throw Error('Kontext 需要一张参考图');
 if(appId==='tk-replicate-imagen-4'&&prepared.references.length)throw Error('Imagen 4 不支持改图，不能忽略参考图');
 if(provider==='cloudflare'&&(!process.env.TK_CLOUDFLARE_AI_TOKEN||!process.env.TK_CLOUDFLARE_ACCOUNT_ID))throw Error('Cloudflare 尚未连接');
 if((await rowsFor(kind,shotId)).some(row=>row.status==='PENDING'))throw Error('本镜此类图片已有任务，未重复提交');
 const row:Row={id:PREFIX+crypto.randomUUID(),shotId,kind,appId,provider,status:'PENDING',createdAt:new Date().toISOString(),...prepared};const claimed=await store().put(ROOT+'pending/'+kind+'/'+shotId,JSON.stringify({id:row.id}),{onlyIf:new Headers({'If-None-Match':'*'})});if(!claimed)throw Error('本镜此类图片已有提交，未重复生成');await save(row);
 try{
  if(provider==='modelscope'){const result=await modelScope('images/generations',{model:'Qwen/Qwen-Image-Edit-2509',prompt:row.prompt,image_url:row.references});if(!result.task_id)throw Error('上游未返回任务编号，未自动重试');row.taskId=result.task_id;await save(row)}
  else if(provider==='replicate'){const model=appId==='tk-replicate-kontext-pro'?'black-forest-labs/flux-kontext-pro':'google/imagen-4',result=await replicateRequest('/models/'+model+'/predictions',{input:{prompt:row.prompt,aspect_ratio:row.ratio,output_format:'png',...(appId==='tk-replicate-kontext-pro'?{input_image:row.references[0],prompt_upsampling:false}:{image_size:'1K'})}});if(!result.id)throw Error('上游未返回任务编号，未自动重试');row.taskId=result.id;await save(row)}
  else{const [width,height]=sizes[row.ratio],form=new FormData();form.set('prompt',row.prompt);form.set('width',String(width));form.set('height',String(height));const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(process.env.TK_CLOUDFLARE_ACCOUNT_ID!)+'/ai/run/@cf/black-forest-labs/flux-2-klein-4b',{method:'POST',headers:{Authorization:'Bearer '+process.env.TK_CLOUDFLARE_AI_TOKEN},body:form,redirect:'manual'}),result=await response.json() as any;if(!response.ok||result.success===false)throw Error('Cloudflare 生图失败：'+String(result.errors?.map((item:any)=>item.message).join('；')||response.status));const image=result.result?.image||result.image;if(typeof image!=='string')throw Error('未返回图片');const binary=atob(image.replace(/^data:image\/[^;]+;base64,/,''));await persist(row,Uint8Array.from(binary,c=>c.charCodeAt(0)).buffer)}
 }catch(error){row.status='FAILED';row.errorMessage=error instanceof Error?error.message:'生图失败';await save(row);throw error}return{data:view(row)};
}
export async function shotImageDiagnostics(episodeId:string){
 const scenes=await storyPost<any>('/aivideo/scenes/list',{episodeId:safe(episodeId)}),scene=(Array.isArray(scenes)?scenes:scenes.scenes||[])[0];if(!scene)throw Error('分集没有场次');
 const result=await storyPost<any>('/aivideo/shots/list',{id:safe(scene.id)}),shot=(Array.isArray(result)?result:result.shots||[])[0];if(!shot)throw Error('场次没有镜头');
 const checks=[];for(const model of shotImageModels())try{const p=await prepareShotImage({shotId:safe(shot.id),appId:model.id},'storyboard');checks.push({model:model.id,prepared:true,promptLength:p.prepared.prompt.length,referenceCount:p.prepared.references.length,styleId:String(p.preset?.id||''),directorApplied:Boolean(p.studio.storyboardDirectorStyleContent),shotKeys:Object.keys(p.shot),studioKeys:Object.keys(p.studio)})}catch(error){checks.push({model:model.id,prepared:false,error:error instanceof Error?error.message:'准备失败'})}
 const errors=[];for(const kind of ['storyboard','blocking']){const page=await store().list({prefix:ROOT+'shots/'+kind+'/'+safe(shot.id)+'/',limit:100});for(const entry of page.objects){const row=await read(entry.key.split('/').pop()!.replace(/\.json$/,''));errors.push({kind,provider:row.provider,status:row.status,error:row.errorMessage,createdAt:row.createdAt})}}
 return{inferenceSubmitted:false,shotId:String(shot.id),checks,records:errors,credentials:{cloudflare:Boolean(process.env.TK_CLOUDFLARE_AI_TOKEN&&process.env.TK_CLOUDFLARE_ACCOUNT_ID),modelscope:Boolean(process.env.TK_MODELSCOPE_TOKEN),replicate:Boolean(process.env.REPLICATE_API_TOKEN)}};
}
