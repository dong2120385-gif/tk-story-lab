import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {storyPost} from '@/lib/runninghub-story';
import {getStoryAccessToken} from '@/lib/story-auto-session';
import {migrationTarget} from '@/lib/legacy-native-migration';
import {importLegacyNativeVideo,uploadLegacyNativeVideo} from '@/lib/native-workflow-ledger';

export const runtime='edge';
export const dynamic='force-dynamic';
const MAX_BYTES=4*1024*1024;
const text=(value:unknown,max=200000)=>typeof value==='string'?value.trim().slice(0,max):'';
const rows=(value:unknown)=>Array.isArray(value)?value:[];
const esc=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]||char));
async function storyCall<T=unknown>(path:string,body:unknown):Promise<T>{for(let attempt=0;;attempt++)try{return await storyPost<T>(path,body)}catch(error){if(attempt>=4||!/too frequent/i.test(error instanceof Error?error.message:''))throw error;await new Promise(resolve=>setTimeout(resolve,2500*(attempt+1)))}}
function flattenShots(value:any):any[]{
 const scenes=rows(value?.scenes||value?.list||value?.records||value?.items||value);
 return scenes.flatMap((scene:any)=>rows(scene?.shots||scene?.list||scene?.records||scene?.items));
}
async function requireOwner(){
 const user=await getChatGPTUser(),owner=process.env.TK_STORY_OWNER_USER_ID;
 return user&&owner&&user.userId===owner?user:null;
}
async function findLegacyProjects(userId:string,query:string){
 const matches:Array<{backupKey:string;projectIndex:number;project:any}>=[];
 if(!env.BUCKET||!query)return matches;
 let cursor:string|undefined;
 do{
  const listed=await env.BUCKET.list({prefix:`legacy-migrations/${userId}/`,cursor,limit:100});
  const objects=[...listed.objects].sort((a:any,b:any)=>new Date(b.uploaded||0).getTime()-new Date(a.uploaded||0).getTime());
  for(const object of objects){
   const stored=await env.BUCKET.get(object.key);if(!stored)continue;
   let payload:any;try{payload=JSON.parse(await stored.text())}catch{continue}
   rows(payload?.projects).forEach((project:any,projectIndex:number)=>{if(JSON.stringify(project).includes(query))matches.push({backupKey:object.key,projectIndex,project})});
  }
  cursor=listed.truncated?listed.cursor:undefined;
 }while(cursor&&matches.length<50);
 const seen=new Set<string>();
 return matches.filter(item=>{const key=String(item.project?.id||item.project?.title||item.projectIndex);if(seen.has(key))return false;seen.add(key);return true}).slice(0,20);
}
function videoRefCount(value:any):number{
 let count=0;const visit=(node:any)=>{if(!node||typeof node!=='object')return;for(const[key,item]of Object.entries(node)){if(typeof item==='string'&&/(video|movie|film|mp4|m3u8)/i.test(key+item))count++;else if(typeof item==='object')visit(item)}};visit(value);return count;
}
function videoRefSummary(value:any){
 const found:string[]=[];const visit=(node:any,path:string)=>{if(!node||typeof node!=='object'||found.length>=12)return;for(const[key,item]of Object.entries(node)){const next=path?`${path}.${key}`:key;if(typeof item==='string'&&/(video|movie|film|mp4|m3u8)/i.test(key+item))found.push(`${next}: ${item.slice(0,500)}`);else if(typeof item==='object')visit(item,next)}};visit(value,'');return found;
}
function idOf(value:any){return String(value?.id||value?.sceneId||value?.shotId||'')}
function assetIdOf(value:any){return String(value?.id||value?.assetId||'')}
function definition(value:unknown,prompt?:unknown){const raw=text(value,4000),parts=raw.split('｜'),name=text(parts.shift(),120),description=text(prompt,12000)||text(parts.join('｜'),12000);return{name,description}}
function assetDefinitions(episode:any){return ([['CHARACTER',episode?.characters,episode?.characterPrompts],['SCENE',episode?.scenes,episode?.scenePrompts],['PROP',episode?.props,episode?.propPrompts]] as const).flatMap(([type,values,prompts])=>rows(values).map(value=>{const raw=text(value,4000),name=text(raw.split('｜')[0],120);return{type,...definition(raw,prompts?.[name])}}).filter(item=>item.name))}
function assetImageRef(episode:any,type:string,name:string){const refs=rows(episode?.referenceFiles),reference=refs.find((item:any)=>!item?.deleted&&String(item?.assetType||'').toUpperCase()===type&&text(item?.assetName,120)===name),urls=episode?.assetImageUrls&&typeof episode.assetImageUrls==='object'?episode.assetImageUrls:{};return{blobKey:text(reference?.assetBlobKey,500),url:text(reference?.downloadUrl||reference?.previewDataUrl||urls[`${type}:${name}`]||(type==='CHARACTER'?urls[name]:''),4000),mime:text(reference?.mimeType,100)}}
function imageMime(bytes:ArrayBuffer,hint=''){const sig=new Uint8Array(bytes.slice(0,12));if(sig[0]===137&&sig[1]===80)return'image/png';if(sig[0]===255&&sig[1]===216)return'image/jpeg';if(String.fromCharCode(...sig.slice(0,4))==='RIFF'&&String.fromCharCode(...sig.slice(8,12))==='WEBP')return'image/webp';return /^image\/(png|jpeg|webp)$/.test(hint)?hint:''}
async function legacyAssetImage(episode:any,type:string,name:string,sourceOrigin:string,headers:Record<string,string>){const ref=assetImageRef(episode,type,name);let bytes:ArrayBuffer|null=null,mime=ref.mime;if(ref.blobKey&&!ref.blobKey.startsWith('tk-private/')){const object=env.BUCKET?await env.BUCKET.get(ref.blobKey):null;if(object){bytes=await object.arrayBuffer();mime=object.httpMetadata?.contentType||mime}}
 if(!bytes&&ref.url){if(ref.url.startsWith('data:image/')&&ref.url.includes(';base64,')){const [meta,data]=ref.url.split(',',2),binary=atob(data||'');bytes=Uint8Array.from(binary,char=>char.charCodeAt(0)).buffer;mime=meta.slice(5).split(';')[0]}
  else try{const source=new URL(ref.url,sourceOrigin);if(source.pathname==='/api/assets'){const key=source.searchParams.get('key');if(key&&!key.startsWith('tk-private/')){const object=env.BUCKET?await env.BUCKET.get(key):null;if(object){bytes=await object.arrayBuffer();mime=object.httpMetadata?.contentType||mime}}}if(!bytes&&source.protocol==='https:'){if(source.hostname.endsWith('.chatgpt.site'))source.host=new URL(sourceOrigin).host;const response=await fetch(source,{headers,cache:'no-store'});if(response.ok){bytes=await response.arrayBuffer();mime=response.headers.get('content-type')||mime}}}catch{}}
 if(!bytes||bytes.byteLength<16||bytes.byteLength>20*1024*1024)return null;const detected=imageMime(bytes,mime);return detected?{bytes,mime:detected}:null}
async function uploadLegacyAssetImage(assetId:string,episodeId:string,assetType:string,image:{bytes:ArrayBuffer;mime:string}){const detail=await storyCall<any>('/aivideo/assets/get',{assetId}),variantId=String(detail?.defaultVariantId||rows(detail?.variants)[0]?.id||'');if(!/^\d{1,24}$/.test(variantId))return false;const form=new FormData(),ext=image.mime==='image/png'?'png':image.mime==='image/jpeg'?'jpg':'webp';form.set('assetId',assetId);form.set('variantId',variantId);form.set('episodeId',episodeId);if(assetType==='CHARACTER')form.set('characterImageMode','TURNAROUND');if(assetType==='SCENE')form.set('sceneImageMode','NORMAL');form.set('file',new File([image.bytes],`legacy-asset.${ext}`,{type:image.mime}));const base=(process.env.RUNNINGHUB_STORY_API_BASE||'https://story.runninghub.cn').replace(/\/$/,'');const response=await fetch(base+'/aivideo/assets/upload-image',{method:'POST',headers:{Authorization:'Bearer '+await getStoryAccessToken(),'User-Language':'zh'},body:form});const answer=await response.json().catch(()=>null) as any;if(!response.ok||answer?.code!==0)throw new Error(answer?.msg||'旧资产图片回写失败');return true}
function legacyVideo(shot:any){
 const key=text(shot?.assetBlobKey,300);if(key&&/^video:/.test(key))return key;
 for(const row of rows(shot?.videos||shot?.videoOutputs||shot?.history)){const nested=text(row?.assetBlobKey||row?.blobKey,300);if(nested&&/^video:/.test(nested))return nested}
 return'';
}
export async function GET(request:Request){
 const user=await requireOwner();if(!user)return new Response('请以 TK 所有者身份登录',{status:403});
 const query=text(new URL(request.url).searchParams.get('q'),200);
 const matches=await findLegacyProjects(user.userId,query);
 const cards=matches.map(item=>{const episodes=rows(item.project?.episodes);const detail=episodes.map((episode:any,index:number)=>{const assets=assetDefinitions(episode),images=assets.filter(asset=>{const ref=assetImageRef(episode,asset.type,asset.name);return Boolean(ref.blobKey||ref.url)}).length;return`第${index+1}集 ID ${esc(episode?.id||episode?.episodeId||'无')} · 镜头 ${rows(episode?.shots).length} · 资产 ${assets.length} · 图片引用 ${images} · 视频记录 ${videoRefCount(episode)}`}).join('<br>');const refs=videoRefSummary(item.project).map(ref=>esc(ref)).join('<br>');return `<article><h2>${esc(item.project?.title||'未命名项目')}</h2><p>${esc(text(item.project?.summary||item.project?.description,500))}</p><p>旧项目 ID ${esc(item.project?.id||'无')} · 上游 ID ${esc(item.project?.runningHubProjectId||'无')} · ${episodes.length} 集 · 项目视频记录 ${videoRefCount(item.project)}</p><p>${detail}</p>${refs?`<details><summary>视频记录详情</summary><p>${refs}</p></details>`:''}<form method="post"><input type="hidden" name="action" value="restore"><input type="hidden" name="backupKey" value="${esc(item.backupKey)}"><input type="hidden" name="projectIndex" value="${item.projectIndex}"><button>恢复到新版</button></form></article>`}).join('');
 return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>旧项目恢复</title><style>body{background:#111;color:#eee;font:16px sans-serif;max-width:900px;margin:40px auto;padding:20px}article{background:#202124;border:1px solid #444;border-radius:12px;padding:20px;margin:16px 0}button{background:#d9ff00;color:#111;border:0;border-radius:8px;padding:10px 18px;font-weight:700}a{color:#d9ff00}</style><h1>旧项目恢复</h1><p>搜索：${esc(query)}</p>${cards||'<p>迁移备份中没有找到匹配项目。</p>'}<p><a href="/rh-native/zh-cn/ai-comic/projects">返回我的项目</a></p></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}});
}
export async function POST(request:Request){
 const user=await requireOwner();
 if(!user)return Response.json({error:'请以 TK 所有者身份登录后迁移旧版数据'},{status:403});
 if((request.headers.get('content-type')||'').includes('multipart/form-data')){
  const form=await request.formData(),file=form.get('video'),episodeId=String(form.get('episodeId')||''),shotId=String(form.get('shotId')||''),projectId=String(form.get('projectId')||''),shotIndex=Number(form.get('shotIndex')||0),duration=Number(form.get('duration')||5),prompt=String(form.get('prompt')||'');
  if(!(file instanceof File)||![episodeId,shotId,projectId].every(value=>/^\d{1,24}$/.test(value)))return new Response('上传恢复参数无效',{status:400});
  await uploadLegacyNativeVideo({episodeId,shotId,shotIndex,projectId,prompt,duration},file);
  return Response.redirect(new URL(String(form.get('resumeUrl')||'/api/runninghub/legacy-migrate'),request.url),303);
 }
 if((request.headers.get('content-type')||'').includes('application/x-www-form-urlencoded')){
  try{
  const form=await request.formData(),backupKey=String(form.get('backupKey')||''),projectIndex=Number(form.get('projectIndex'));
  if(!backupKey.startsWith(`legacy-migrations/${user.userId}/`)||!Number.isInteger(projectIndex))return new Response('恢复参数无效',{status:400});
  const stored=env.BUCKET?await env.BUCKET.get(backupKey):null;if(!stored)return new Response('迁移备份不存在',{status:404});
  let payload:any;try{payload=JSON.parse(await stored.text())}catch{return new Response('迁移备份损坏',{status:422})}
  const project=rows(payload?.projects)[projectIndex] as any;if(!project)return new Response('项目不存在',{status:404});
  const title=text(project?.title||project?.name,100)||'恢复项目',description=text(project?.summary||project?.description,2000);
  const existing=await storyCall<any>('/aivideo/projects/list',{current:1,size:100,scope:'PERSONAL'}).catch(()=>({records:[]}));
  const records=Array.isArray(existing)?existing:rows(existing?.records);let nativeProject=records.find((item:any)=>String(item?.title||'').trim()===title);
  if(!nativeProject)nativeProject=await storyCall<any>('/aivideo/projects/create',{title,...(description?{description}: {})});
  const projectId=String(nativeProject?.id||nativeProject?.projectId||'');if(!/^\d{1,24}$/.test(projectId))return new Response('新版项目创建失败',{status:502});
  const detail=await storyCall<any>('/aivideo/projects/detail',{projectId}).catch(()=>({episodes:[]}));const existingEpisodes=rows(detail?.episodes);
  let firstEpisodeId='';let restoredVideos=0;for(const [index,episode] of rows(project?.episodes).entries()){
   const episodeTitle=text(episode?.title||episode?.name,80)||`第${index+1}集`;
   let created=existingEpisodes.find((item:any)=>String(item?.title||'').trim()===episodeTitle);if(!created&&index===0&&existingEpisodes.length===1)created=existingEpisodes[0];
   if(!created)created=await storyCall<any>('/aivideo/episodes/create',{projectId,title:episodeTitle});const episodeId=String(created?.id||created?.episodeId||'');
   if(!firstEpisodeId)firstEpisodeId=episodeId;const script=text(episode?.script)||text(episode?.source)||text(episode?.content);
   if(/^\d{1,24}$/.test(episodeId)&&script)await storyCall('/aivideo/episodes/script/snapshot',{episodeId,content:script});
   if(!/^\d{1,24}$/.test(episodeId))continue;
   const sourceHeaders:Record<string,string>={};for(const name of ['cookie','oai-authenticated-user-id','oai-authenticated-user-email','oai-sites-authorization']){const value=request.headers.get(name);if(value)sourceHeaders[name]=value}
   const listedAssets=await storyCall<any>('/aivideo/assets/list-by-episode',{episodeId,trimOutfits:false}).catch(()=>[]),nativeAssets=Array.isArray(listedAssets)?listedAssets:rows(listedAssets?.assets||listedAssets?.items||listedAssets?.records);
   for(const item of assetDefinitions(episode)){let asset=nativeAssets.find((row:any)=>String(row?.type||row?.assetType).toUpperCase()===item.type&&text(row?.name||row?.assetName,120)===item.name);if(!asset){asset=await storyCall<any>('/aivideo/assets/create',{projectId,episodeId,type:item.type,name:item.name,...(item.description?{description:item.description}:{})});nativeAssets.push(asset)}const assetId=assetIdOf(asset);if(!/^\d{1,24}$/.test(assetId)||rows(asset?.variants).some((variant:any)=>variant?.imageUrl))continue;const ref=assetImageRef(episode,item.type,item.name);if(!ref.blobKey&&!ref.url)continue;const image=await legacyAssetImage(episode,item.type,item.name,new URL(request.url).origin,sourceHeaders);if(!image)throw new Error(`旧资产图片读取失败：${item.type}:${item.name}`);await uploadLegacyAssetImage(assetId,episodeId,item.type,image)}
   const sceneList=await storyCall<any>('/aivideo/scenes/list',{episodeId}).catch(()=>({scenes:[]}));let scenes=rows(sceneList?.scenes||sceneList);
   if(!scenes.length){const made=await storyCall<any>('/aivideo/scenes/create',{episodeId,title:'恢复分镜',description:{tokens:[]}});scenes=[made]}
   const scene=scenes[0],sceneId=idOf(scene);if(!/^\d{1,24}$/.test(sceneId))continue;
   let nativeShots=rows(scene?.shots);if(!nativeShots.length)nativeShots=await storyCall<any>('/aivideo/shots/list',{id:sceneId}).then((value:any)=>rows(value?.shots||value)).catch(()=>[]);
   for(const [shotIndex,shot] of rows(episode?.shots).entries()){
    const prompt=text(shot?.h3Prompt)||text(shot?.prompt)||text(shot?.description),duration=Math.max(1,Math.min(60,Math.round(Number(shot?.h3Duration||shot?.duration)||5)));
    let nativeShot=nativeShots[shotIndex];if(!nativeShot){const made=await storyCall<any>('/aivideo/shots/create',{sceneId,description:{tokens:prompt?[{type:'text',text:prompt}]:[]},duration});const next=rows(made?.shots||made);nativeShots=next.length?next:nativeShots;nativeShot=nativeShots[shotIndex]||next.at(-1)}
    const shotId=idOf(nativeShot);if(!/^\d{1,24}$/.test(shotId))continue;
    await storyCall('/aivideo/shots/update',{shotId,...(prompt?{narrativeCache:{tokens:[{type:'text',text:prompt}]}}:{}),duration}).catch(()=>null);
    const mediaKey=legacyVideo(shot),legacyVideoUrl=text(shot?.resultUrl||shot?.videoUrl,2000);if(mediaKey||legacyVideoUrl){const forward:Record<string,string>={};for(const name of ['cookie','oai-authenticated-user-id','oai-authenticated-user-email','oai-sites-authorization']){const value=request.headers.get(name);if(value)forward[name]=value}try{await importLegacyNativeVideo({episodeId,shotId,shotIndex,projectId,legacyMediaKey:mediaKey,legacyVideoUrl,sourceOrigin:new URL(request.url).origin,requestHeaders:forward,prompt,duration});restoredVideos++}catch(error){if(!legacyVideoUrl)throw error;const resume=request.headers.get('referer')||'/api/runninghub/legacy-migrate';return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>上传旧成片</title><body style="background:#111;color:#eee;font:16px sans-serif;padding:40px"><h1>上传旧成片完成回迁</h1><p>旧链接仍可播放，但服务器内复制受登录边界限制。请选择刚保存的旧成片，不会重新生成或扣费。</p><form method="post" enctype="multipart/form-data"><input type="hidden" name="episodeId" value="${esc(episodeId)}"><input type="hidden" name="shotId" value="${esc(shotId)}"><input type="hidden" name="projectId" value="${esc(projectId)}"><input type="hidden" name="shotIndex" value="${shotIndex}"><input type="hidden" name="duration" value="${duration}"><input type="hidden" name="prompt" value="${esc(prompt)}"><input type="hidden" name="resumeUrl" value="${esc(resume)}"><input type="file" name="video" accept="video/mp4" required><button style="display:block;margin-top:20px;padding:10px 18px">上传并恢复</button></form></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}})}}
   }
  }
  const target=firstEpisodeId?`/rh-native/zh-cn/ai-comic/projects/${projectId}/episodes/${firstEpisodeId}/studio?step=${restoredVideos?'video':'storyboard'}`:`/rh-native/zh-cn/ai-comic/projects/${projectId}`;
  return Response.redirect(new URL(target,request.url),303);
  }catch(error){return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>恢复失败</title><body style="background:#111;color:#eee;font:16px sans-serif;padding:40px"><h1>恢复失败</h1><pre style="white-space:pre-wrap">${esc(error instanceof Error?error.message:'未知错误')}</pre><p><a style="color:#d9ff00" href="${esc(request.headers.get('referer')||'/api/runninghub/legacy-migrate')}">返回重试</a></p></body></html>`,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}})}
 }
 const length=Number(request.headers.get('content-length')||0);
 if(length>MAX_BYTES)return Response.json({error:'旧版数据超过 4MB；内嵌媒体已保留在原浏览器，请先刷新后重试迁移'},{status:413});
 let body:any;try{body=await request.json()}catch{return Response.json({error:'旧版数据格式无效'},{status:400})}
 const projects=rows(body?.projects).slice(0,200),serialized=JSON.stringify(body);
 if(new TextEncoder().encode(serialized).byteLength>MAX_BYTES)return Response.json({error:'旧版数据超过 4MB'},{status:413});
 const stamp=new Date().toISOString(),backupKey=`legacy-migrations/${user.userId}/${stamp.replace(/[:.]/g,'-')}.json`;
 if(env.BUCKET)await env.BUCKET.put(backupKey,serialized,{httpMetadata:{contentType:'application/json'}});
 let migratedEpisodes=0,migratedShots=0;const errors:string[]=[];
 for(const project of projects){
  for(const episode of rows(project?.episodes)){
   const{projectId,episodeId}=migrationTarget(project,episode);if(!projectId||!episodeId)continue;
   try{
    const script=text(episode?.script)||text(episode?.source);
    if(script)await storyPost('/aivideo/episodes/script/snapshot',{episodeId,content:script});
    const title=text(episode?.title,200);if(title)await storyPost('/aivideo/episodes/update',{episodeId,title}).catch(()=>null);
    const sceneResponse=await storyPost<any>('/aivideo/scenes/list',{episodeId}).catch(()=>({scenes:[]}));
    const remoteShots=flattenShots(sceneResponse);
    for(const [index,shot] of rows(episode?.shots).entries()){
     const direct=/^\d{1,24}$/.test(String(shot?.id||''))?String(shot.id):'';
     const shotId=direct||String(remoteShots[index]?.id||remoteShots[index]?.shotId||'');
     if(!/^\d{1,24}$/.test(shotId))continue;
     const prompt=text(shot?.h3Prompt)||text(shot?.prompt),duration=Math.max(1,Math.min(60,Math.round(Number(shot?.h3Duration||shot?.duration)||5)));
     await storyPost('/aivideo/shots/update',{shotId,...(prompt?{narrativeCache:prompt}:{}),duration});migratedShots++;
    }
    migratedEpisodes++;
   }catch(error){errors.push(`${projectId}/${episodeId}: ${error instanceof Error?error.message:'迁移失败'}`.slice(0,500))}
  }
 }
 return Response.json({ok:true,backupKey,migratedEpisodes,migratedShots,errors});
}
