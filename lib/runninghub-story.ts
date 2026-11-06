import {getStoryAccessToken} from '@/lib/story-auto-session';
const BASE=(process.env.RUNNINGHUB_STORY_API_BASE||"https://story.runninghub.ai").replace(/\/$/,"");

import {filterClearedAssetPictures} from './asset-image-clears';
type ApiEnvelope<T>={code:number;msg?:string;data:T};
// These POST endpoints only read shot context. Never replay task creation or edits.
const PREPARATION_READS=new Set(['/aivideo/shots/get','/aivideo/scenes/list','/aivideo/shots/list','/aivideo/shot-videos/list','/aivideo/shot-videos/preview-prompt','/aivideo/episodes/studio-data']);

export async function storyPost<T>(path:string,body:unknown):Promise<T>{
 const token=(await getStoryAccessToken());
 if(!token)throw new Error("TK 账号尚未连接");
 const read=PREPARATION_READS.has(path),limit=read?3:1;
 for(let attempt=1;attempt<=limit;attempt++){
  let response:Response;
  try{response=await fetch(`${BASE}${path}`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`,"User-Language":"zh"},body:JSON.stringify(body),cache:"no-store",...(read?{signal:AbortSignal.timeout(8000)}:{})})}
  catch(error){
   const transient=error instanceof Error&&['TypeError','TimeoutError','AbortError'].includes(error.name);
   console.warn('TK_STORY_READ_TRANSPORT',{path,attempt,read,kind:error instanceof Error?error.name:'unknown'});
   if(read&&transient&&attempt<limit){await new Promise(resolve=>setTimeout(resolve,attempt*350));continue}
   throw new Error(`TK ${read?'只读接口':'接口'} ${path} 连接失败（${attempt}次尝试）；未重放写入请求。`);
  }
  const transient=[502,503,504,520,521,522,523,524,525,526,554].includes(response.status);
  if(!response.ok)console.warn('TK_STORY_HTTP_FAILURE',{path,status:response.status,attempt,read,contentType:response.headers?.get('content-type')||'',requestId:response.headers?.get('cf-ray')||''});
  if(read&&transient&&attempt<limit){await response.body?.cancel();await new Promise(resolve=>setTimeout(resolve,attempt*350));continue}
  const json=await response.json().catch(()=>null) as ApiEnvelope<T>|null;
  if(!response.ok||!json||json.code!==0)throw new Error(`${json?.msg||'TK 请求失败'}（${path}，HTTP ${response.status}，${attempt}次尝试）`);
  return filterClearedAssetPictures(path,json.data);
 }
 throw new Error('TK 读取重试已结束。');
}

export async function storyGet<T>(path:string):Promise<T>{
 const token=(await getStoryAccessToken());
 if(!token)throw new Error("TK 账号尚未连接");
 const response=await fetch(`${BASE}${path}`,{headers:{Authorization:`Bearer ${token}`,"User-Language":"zh"},cache:"no-store"});
 const json=await response.json().catch(()=>null) as ApiEnvelope<T>|null;
 if(!response.ok||!json||json.code!==0)throw new Error(json?.msg||`TK 请求失败 (${response.status})`);
 return json.data;
}

export async function waitForJob(path:string,id:string,timeoutMs=210000){
 const started=Date.now();
 while(Date.now()-started<timeoutMs){
  const job=await storyPost<any>(path,{id});
  if(["DONE","SUCCESS","COMPLETED"].includes(String(job?.status).toUpperCase()))return job;
  if(["FAILED","ERROR","CANCELLED","CANCELED"].includes(String(job?.status).toUpperCase()))throw new Error(job?.error||job?.errorMessage||"TK 任务失败");
  await new Promise(resolve=>setTimeout(resolve,2000));
 }
 throw new Error("TK 任务仍在处理中，请稍后重试");
}

export function parseCharacters(value:unknown):Array<{name:string;role:string;description:string}>{
 try{
  const list=Array.isArray(value)?value:JSON.parse(String(value||"[]"));
  return list.map((x:any)=>({name:String(x?.name||"").trim(),role:String(x?.role||"人物").trim(),description:String(x?.intro||x?.description||"").trim()})).filter((x:any)=>x.name);
 }catch{return[]}
}

export function parseEditorScenes(script:string){
 const matches=[...script.matchAll(/(?:^|\n)(场次\s*[一二三四五六七八九十百\d]+\s*[：:][^\n]*)([\s\S]*?)(?=\n场次\s*[一二三四五六七八九十百\d]+\s*[：:]|$)/g)];
 return matches.map((match,index)=>{
  const block=`${match[1]}${match[2]}`.trim();
  const sceneLine=block.match(/(?:^|\n)场景\s*[：:]\s*([^\n]+)/)?.[1]?.trim();
  const heading=sceneLine?`${match[1].trim()}\n场景：${sceneLine}`:match[1].trim();
  const lines=block.split(/\n+/).slice(1).map(raw=>raw.trim()).filter(Boolean).map(text=>{
   const dialogue=text.match(/^([^：:（）]{1,24})[：:]\s*[“\"]?([\s\S]*?)[”\"]?$/);
   if(dialogue&&!/^(场景|人物|动作提示|动作)$/.test(dialogue[1]))return{type:"dialogue",speaker:dialogue[1],text:dialogue[2]};
   return{type:"action",speaker:"动作",text:text.replace(/^（?(?:动作提示|动作)[：:]\s*/ ,"").replace(/）$/ ,"")};
  });
  return{scene_id:`S${String(index+1).padStart(2,"0")}`,heading,raw:block,lines};
 });
}

export function normalizeAssets(list:any[]){
 const groups={characters:[] as string[],scenes:[] as string[],props:[] as string[],images:{} as Record<number,string>,imageUrls:{} as Record<string,string>};
 for(const item of Array.isArray(list)?list:[]){
  const type=String(item?.type||item?.assetType||"CHARACTER").toUpperCase();
  const name=String(item?.name||item?.assetName||"").trim();
  const rawDescription=item?.description||item?.intro||item?.prompt||"";
  let description="";
  if(rawDescription&&typeof rawDescription==="object")description=String(rawDescription.summary||rawDescription.description||rawDescription.prompt||"").trim();
  else{
   const text=String(rawDescription).trim();
   try{const parsed=JSON.parse(text);description=String(parsed?.summary||parsed?.description||parsed?.prompt||text).trim()}catch{description=text}
  }
  const label=description?`${name}｜${description}`:name;
  const target=type.includes("SCENE")||type.includes("LOCATION")?groups.scenes:type.includes("PROP")||type.includes("OBJECT")?groups.props:groups.characters;
  if(label)target.push(label);
  const image=item?.imageUrl||item?.variants?.find((v:any)=>v?.imageUrl)?.imageUrl;
  if(image&&target===groups.characters)groups.images[groups.characters.length-1]=String(image);
  if(image&&name)groups.imageUrls[`${target===groups.scenes?"SCENE":target===groups.props?"PROP":"CHARACTER"}:${name}`]=String(image);
 }
 return groups;
}

export function normalizeShots(scenes:any[]){
 const textOf=(value:any):string=>{
  if(typeof value==="string")return value;
  if(typeof value?.text==="string")return value.text;
  if(Array.isArray(value?.tokens))return value.tokens.map((token:any)=>token?.type==="mention"?`@${String(token?.displayName||"")}`:String(token?.text||"")).join("");
  return"";
 };
 const shots:any[]=[];
 for(const [sceneIndex,scene] of (Array.isArray(scenes)?scenes:[]).entries()){
  for(const [shotIndex,shot] of (Array.isArray(scene?.shots)?scene.shots:[]).entries()){
   const description=textOf(shot?.description)||textOf(shot?.promptPositive)||textOf(shot?.prompt)||textOf(shot?.narrative)||"";
   const relatedAssets=(Array.isArray(shot?.shotAssets)?shot.shotAssets:[]).map((asset:any)=>{
    const rawType=String(asset?.assetType||asset?.role||"").toUpperCase();
    const type=rawType.includes("SCENE")||rawType.includes("LOCATION")?"SCENE":rawType.includes("PROP")||rawType.includes("OBJECT")?"PROP":"CHARACTER";
    return{name:String(asset?.assetName||asset?.name||"").trim(),type,imageUrl:String(asset?.assetImageUrl||asset?.imageUrl||"").trim()||undefined,assetId:String(asset?.assetId||"").trim()||undefined};
   }).filter((asset:any)=>asset.name);
   const storyboardImageUrl=String(shot?.selectedStoryboardImage?.imageUrl||shot?.referenceImageUrl||"").trim()||undefined;
   const storyboardGridUrl=String(shot?.selectedStoryboardGrid?.gridImageUrl||shot?.selectedStoryboardGrid?.imageUrl||"").trim()||undefined;
   const storyboardGridTiles=(Array.isArray(shot?.selectedStoryboardGrid?.tiles)?shot.selectedStoryboardGrid.tiles:[]).map((tile:any)=>String(tile?.imageUrl||"").trim()).filter(Boolean);
   shots.push({id:String(shot?.id||`shot-${sceneIndex+1}-${shotIndex+1}`),title:`镜头${sceneIndex+1}-${shotIndex+1}`,prompt:String(description),duration:Number(shot?.durationSec||shot?.duration||5),status:"待生成" as const,relatedAssets,storyboardImageUrl,storyboardGridUrl,storyboardGridTiles});
  }
 }
 return shots;
}
