export type ShotAsset={name:string;type:"CHARACTER"|"SCENE"|"PROP";imageUrl?:string;assetId?:string};
export type VideoModelKey="minimax-h3-rh-enhanced"|"minimax-h3"|"seedance-2.5";
export type Shot={acceptedSourceTaskId?:string;continuitySource?:{sourceTaskId:string;sourceShotId:string;sourceVideoSha256:string;firstFrameSha256:string;sourceVideoFrames:number;lastFrameIndexZeroBased:number;timestamp:number;width:number;height:number;firstFrameFileName?:string};h3Duration?:number;h3DurationUpdatedAt?:number;manualAssets?:ShotAsset[];manualAssetsUpdatedAt?:number;soundOptimized?:{blobKey:string;sourceTaskId?:string;sourceBlobKey?:string;mimeType:string;createdAt:number};id:string;title:string;prompt:string;promptEdited?:boolean;excludedAssets?:string[];originalPrompt?:string;h3Prompt?:string;promptMode?:"original"|"h3";duration:number;importedFrom?:"excel"|"json"|"text";chapterGroup?:string;status:"待生成"|"等待模型服务"|"生成中"|"已完成"|"生成失败";taskId?:string;taskStartedAt?:number;generationModel?:VideoModelKey;resultUrl?:string;assetBlobKey?:string;relatedAssets?:ShotAsset[];storyboardImageUrl?:string;storyboardGridUrl?:string;storyboardGridTiles?:string[]};
export type ShotMediaRole="FIRST_FRAME"|"LAST_FRAME"|"MOTION_VIDEO"|"AUDIO"|"SHOT_REFERENCE";
export type ReferenceFile={deleted?:boolean;selectedAt?:number;uploadRevision?:string;uploadPending?:boolean;uploadError?:string;fileName:string;mimeType:string;name:string;downloadUrl?:string;previewDataUrl?:string;assetBlobKey?:string;assetType?:"CHARACTER"|"SCENE"|"PROP";assetName?:string;shotId?:string;mediaRole?:ShotMediaRole};
export type AssetDefinitionChanges=Record<string,{deleted:boolean;at:number}>;
export type Episode={filmCuts?:Record<string,{inPoint:number;outPoint:number}>;assetDefinitionChanges?:AssetDefinitionChanges;id:string;title:string;status:"剧本"|"设定"|"分镜"|"短片";source:string;script:string;characters:string[];scenes:string[];props:string[];shots:Shot[];updatedAt:string;runningHubProjectId?:string;runningHubEpisodeId?:string;runningHubJobId?:string;visualStyle?:string;visualStyleId?:string;directorStyle?:string;directorStyleKey?:string;characterPrompts?:Record<string,string>;scenePrompts?:Record<string,string>;propPrompts?:Record<string,string>;voiceAssignments?:Record<string,string>;referenceFiles?:ReferenceFile[];assetImageUrls?:Record<string,string>};
export type StoryProject={runningHubProjectId?:string;id:string;title:string;summary:string;updatedAt:string;published:boolean;episodes:Episode[];cover?:string};
const KEY="rh-story-projects-v2";
const SHARE_KEY="rh-story-project-share-keys-v1";
const shareTimers=new Map<string,ReturnType<typeof setTimeout>>();
const demo:StoryProject={id:"demo-1",title:"雨夜来客",summary:"林舟在旧照相馆发现预告未来死亡的照片，必须在午夜前进入钟楼寻找失踪的哥哥。",updatedAt:"刚刚",published:false,episodes:[{id:"ep-1",title:"第1集",status:"剧本",source:"雨下得很大，林舟推开旧照相馆的门。桌上的照片显示三天后的街道，而倒在街中央的人穿着哥哥的风衣。",script:"场景一｜旧照相馆｜雨夜\n\n林舟推门而入，铜铃只响了半声。\n\n林舟：有人吗？\n\n他拿起桌上的照片，认出照片里那件灰色风衣属于失踪的哥哥。",characters:["林舟｜执着、警觉的年轻调查者","林川｜林舟失踪的哥哥","陈姨｜知道秘密的卖花人"],scenes:["旧照相馆｜雨夜、暗房红光","钟楼地下室｜潮湿、封闭"],props:["未来照片","刻有编号的钥匙","灰色风衣"],shots:[{id:"shot-1",title:"镜头1",prompt:"雨夜，旧照相馆门口，中景跟拍林舟推门进入，铜铃轻晃，电影感冷色光。",duration:5,status:"待生成"}],updatedAt:"刚刚"}]};

function inferTitle(p:StoryProject){
 const source=p.episodes?.[0]?.source||"",explicit=source.match(/【剧名】\s*\n?([^\n]+)/)?.[1]?.trim();
 if(explicit&&(!p.title||p.title==="未命名项目"))return{...p,title:explicit};

 return p;
}

export function loadProjects():StoryProject[]{
 if(typeof window==="undefined")return[];
 try{
  const raw=localStorage.getItem(KEY);
  if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))return parsed.map(inferTitle)}
  const legacy=localStorage.getItem("story-lab-project");
  if(legacy){const v=JSON.parse(legacy);if(v.source)return[inferTitle({...demo,id:"current",title:v.project||"未命名项目",summary:String(v.source).replace(/\s/g,"").slice(0,100),episodes:[{...demo.episodes[0],source:v.source,characters:[],scenes:[],props:[],shots:[],script:v.result?.scenes?.map((s:any)=>`${s.heading}\n${s.lines?.map((l:any)=>`${l.speaker||l.type}：${l.text}`).join("\n")}`).join("\n\n")||""}]})]}
 }catch{}
 return[];
}

function isInlineMedia(value?:string){return Boolean(value&&/^data:(?:image|video)\//i.test(value))}

function compactProjectMedia(value:StoryProject[],aggressive=false):StoryProject[]{
 return value.map(inferTitle).map(project=>({...project,episodes:project.episodes.map(episode=>({
  ...episode,
  referenceFiles:episode.referenceFiles?.map(reference=>{
   if(aggressive||reference.assetBlobKey||reference.downloadUrl){const{previewDataUrl:_,...persisted}=reference;return persisted}
   return reference
  }),
  assetImageUrls:episode.assetImageUrls?Object.fromEntries(Object.entries(episode.assetImageUrls).filter(([,url])=>!(aggressive&&isInlineMedia(url)))):undefined,
  shots:episode.shots.map(shot=>aggressive?{
   ...shot,
   storyboardImageUrl:isInlineMedia(shot.storyboardImageUrl)?undefined:shot.storyboardImageUrl,
   storyboardGridUrl:isInlineMedia(shot.storyboardGridUrl)?undefined:shot.storyboardGridUrl,
   storyboardGridTiles:shot.storyboardGridTiles?.filter(tile=>!isInlineMedia(tile)),
  }:shot),
 }))}))
}

function isQuotaError(error:unknown){
 if(!error||typeof error!=="object")return false;
 const candidate=error as{name?:unknown;code?:unknown;message?:unknown};
 return candidate.name==="QuotaExceededError"||candidate.name==="NS_ERROR_DOM_QUOTA_REACHED"||candidate.code===22||candidate.code===1014||String(candidate.message||"").toLowerCase().includes("exceeded the quota")
}

function serializeWithoutInlineMedia(value:unknown){
 return JSON.stringify(value,(_key,item)=>typeof item==="string"&&isInlineMedia(item)?undefined:item)
}

function compactAuxiliaryStorage(){
 for(const key of["rh-story-asset-library-v1","rh-story-team-projects-v1"]){
  const raw=localStorage.getItem(key);
  if(!raw)continue;
  try{localStorage.setItem(key,serializeWithoutInlineMedia(JSON.parse(raw)))}catch{}
 }
 // Once v2 exists, this legacy draft is only a redundant migration source.
 localStorage.removeItem("story-lab-project")
}

export function saveProjects(value:StoryProject[]){
 if(typeof localStorage==="undefined")return;
 const persisted=compactProjectMedia(value,true);
 const payload=serializeWithoutInlineMedia(persisted);
 try{
  // Project JSON must never duplicate uploaded/generated image or video bytes.
  // Those originals are restored from IndexedDB or their durable R2 URL.
  localStorage.setItem(KEY,payload)
 }catch(error){
  if(!isQuotaError(error))throw error;
  // Reclaim duplicated media from older stores before retrying the compact
  // project write.  Structured text and durable asset references stay intact.
  compactAuxiliaryStorage();
  localStorage.setItem(KEY,payload)
 }
 for(const project of persisted){const token=getProjectShareToken(project.id);if(token)scheduleSharedProjectSync(project,token)}
}
export function newId(prefix:string){return`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`}
export function createProject():StoryProject{return{id:newId("project"),title:"未命名项目",summary:"点击进入项目，添加第一集内容。",updatedAt:"刚刚",published:false,episodes:[]}}

function loadShareTokens():Record<string,string>{if(typeof localStorage==="undefined")return{};try{return JSON.parse(localStorage.getItem(SHARE_KEY)||"{}")||{}}catch{return{}}}
export function getProjectShareToken(projectId:string){return loadShareTokens()[projectId]||""}
export function setProjectShareToken(projectId:string,token:string){if(typeof localStorage==="undefined")return;const tokens=loadShareTokens();tokens[projectId]=token;localStorage.setItem(SHARE_KEY,JSON.stringify(tokens))}
export function createProjectShareToken(){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
function cloudProject(project:StoryProject){return compactProjectMedia([project],true)[0]}
export async function putSharedProject(project:StoryProject,token:string){const response=await fetch("/api/shared-project",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({project:cloudProject(project),token})}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"共享项目保存失败");return data as{ok:true;updatedAt:string}}
export async function getSharedProject(projectId:string,token:string){const query=new URLSearchParams({project:projectId,token}),response=await fetch(`/api/shared-project?${query.toString()}`,{cache:"no-store"}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"共享项目读取失败");return data.project as StoryProject}
function scheduleSharedProjectSync(project:StoryProject,token:string){const previous=shareTimers.get(project.id);if(previous)clearTimeout(previous);shareTimers.set(project.id,setTimeout(()=>{shareTimers.delete(project.id);void putSharedProject(project,token).catch(()=>{})},700))}


// Apply asynchronous output to the current state, preserving edits made while a task ran.
export function patchShotTask(projects:StoryProject[],projectId:string,episodeId:string,shotId:string,taskId:string,patch:Partial<Shot>):StoryProject[]{
 return projects.map(project=>project.id!==projectId?project:{...project,episodes:project.episodes.map(episode=>episode.id!==episodeId?episode:{...episode,shots:episode.shots.map(shot=>shot.id===shotId&&shot.taskId===taskId?{...shot,...patch}:shot)})});
}


// A shared snapshot may arrive before a just-selected reference has synchronized.
export function applyAssetDefinitionChanges(episode:Episode,other:AssetDefinitionChanges={}):Episode{
 const changes={...(episode.assetDefinitionChanges||{})};for(const [key,state]of Object.entries(other))if(!changes[key]||state.at>changes[key].at)changes[key]=state;
 const removed=new Set(Object.entries(changes).filter(([,state])=>state.deleted).map(([key])=>key));
 if(!Object.keys(changes).length)return episode;
 const keep=(type:string,value:string)=>!removed.has(type+":"+value.split("｜")[0].trim()),clean=(values:Record<string,string>|undefined,type:string)=>values?Object.fromEntries(Object.entries(values).filter(([name])=>keep(type,name))):values;
 const urls={...(episode.assetImageUrls||{})};for(const key of removed){delete urls[key];if(key.startsWith("CHARACTER:"))delete urls[key.slice(10)]}
 return {...episode,assetDefinitionChanges:changes,characters:episode.characters.filter(name=>keep("CHARACTER",name)),scenes:episode.scenes.filter(name=>keep("SCENE",name)),props:episode.props.filter(name=>keep("PROP",name)),characterPrompts:clean(episode.characterPrompts,"CHARACTER"),scenePrompts:clean(episode.scenePrompts,"SCENE"),propPrompts:clean(episode.propPrompts,"PROP"),voiceAssignments:clean(episode.voiceAssignments,"CHARACTER"),assetImageUrls:urls,referenceFiles:episode.referenceFiles?.filter(reference=>!reference.assetType||!reference.assetName||keep(reference.assetType,reference.assetName)||reference.deleted),shots:episode.shots.map(shot=>({...shot,relatedAssets:shot.relatedAssets?.filter(asset=>keep(asset.type,asset.name)),manualAssets:shot.manualAssets?.filter(asset=>keep(asset.type,asset.name))}))};
}

export function mergeReferenceSelections(remote:StoryProject,local?:StoryProject):StoryProject{
 if(!local||local.id!==remote.id)return remote;
 return {...remote,episodes:remote.episodes.map(episode=>{
  const saved=local.episodes.find(item=>item.id===episode.id);if(!saved)return episode;
  const slot=(reference:ReferenceFile)=>reference.assetType&&reference.assetName?reference.assetType+":"+reference.assetName:"shot:"+reference.shotId+":"+reference.name;
  let references=[...(episode.referenceFiles||[])],imageUrls={...(episode.assetImageUrls||{})};
  for(const reference of saved.referenceFiles||[]){
   if(!reference.uploadRevision)continue;
   const existing=references.find(item=>slot(item)===slot(reference));
   if(existing?.uploadRevision&&Number(existing.selectedAt||0)>Number(reference.selectedAt||0))continue;
   references=[...references.filter(item=>slot(item)!==slot(reference)),reference];
   if(reference.assetType&&reference.assetName){const key=slot(reference);if(reference.downloadUrl)imageUrls[key]=reference.downloadUrl;else if(reference.uploadPending||reference.deleted){delete imageUrls[key];if(reference.assetType==="CHARACTER")delete imageUrls[reference.assetName]}}
  }
  const shots=episode.shots.map(shot=>{const local=saved.shots.find(item=>item.id===shot.id);let merged=local&&Number(local.manualAssetsUpdatedAt||0)>Number(shot.manualAssetsUpdatedAt||0)?{...shot,manualAssets:local.manualAssets,manualAssetsUpdatedAt:local.manualAssetsUpdatedAt,excludedAssets:local.excludedAssets}:shot;if(local&&Number(local.h3DurationUpdatedAt||0)>Number(shot.h3DurationUpdatedAt||0))merged={...merged,h3Duration:local.h3Duration,h3DurationUpdatedAt:local.h3DurationUpdatedAt};return merged});
  const manualKeys=new Set(shots.flatMap(shot=>(shot.manualAssets||[]).map(asset=>asset.type+":"+asset.name))),definitions=(remote:string[],local:string[],type:string)=>[...remote,...local.filter(item=>manualKeys.has(type+":"+item.split("｜")[0].trim())&&!remote.some(existing=>existing.split("｜")[0].trim()===item.split("｜")[0].trim()))];
  return applyAssetDefinitionChanges({...episode,shots,characters:definitions(episode.characters,saved.characters,"CHARACTER"),scenes:definitions(episode.scenes,saved.scenes,"SCENE"),props:definitions(episode.props,saved.props,"PROP"),referenceFiles:references,assetImageUrls:imageUrls},saved.assetDefinitionChanges);
 })};
}
