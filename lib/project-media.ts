import type {LibraryAsset} from "./asset-store";
import type {StoryProject} from "./story-store";

export function collectProjectMedia(projects:StoryProject[], archived:LibraryAsset[]):LibraryAsset[]{
 const result=archived.map(item=>({...item}));
 const add=(item:LibraryAsset)=>{
  const found=result.find(existing=>existing.id===item.id||
   Boolean(item.blobKey&&existing.blobKey===item.blobKey)||
   Boolean(item.url&&existing.url===item.url&&existing.projectId===item.projectId&&existing.episodeId===item.episodeId)||
   Boolean(item.shotId&&item.type==="video"&&existing.type==="video"&&existing.projectId===item.projectId&&existing.episodeId===item.episodeId&&existing.shotId===item.shotId)||
   Boolean(item.assetType&&item.assetName&&existing.type===item.type&&existing.projectId===item.projectId&&existing.episodeId===item.episodeId&&existing.assetType===item.assetType&&existing.assetName===item.assetName));
  if(found){if(!found.url&&item.url)found.url=item.url;if(!found.blobKey&&item.blobKey)found.blobKey=item.blobKey;return}
  result.push(item);
 };
 for(const project of projects)for(const episode of project.episodes){
  const context={projectId:project.id,episodeId:episode.id,createdAt:0};
  for(const shot of episode.shots){
   if(shot.resultUrl||shot.assetBlobKey)add({...context,id:"shot:"+project.id+":"+episode.id+":"+shot.id,type:"video",name:project.title+" · "+episode.title+" · "+shot.title,url:shot.resultUrl,blobKey:shot.assetBlobKey,shotId:shot.id,taskId:shot.taskId});
   if(shot.storyboardImageUrl)add({...context,id:"board:"+project.id+":"+episode.id+":"+shot.id,type:"image",name:shot.title+" · 故事板",url:shot.storyboardImageUrl,shotId:shot.id});
  }
  for(const [index,ref]of(episode.referenceFiles||[]).entries()){
   const type=ref.mimeType.startsWith("image/")?"image":ref.mimeType.startsWith("video/")?"video":null;
   if(type&&(ref.downloadUrl||ref.assetBlobKey||ref.previewDataUrl))add({...context,id:"reference:"+project.id+":"+episode.id+":"+index,type,name:ref.assetName||ref.name,url:ref.downloadUrl||ref.previewDataUrl,blobKey:ref.assetBlobKey,mimeType:ref.mimeType,shotId:ref.shotId,assetType:ref.assetType,assetName:ref.assetName});
  }
  for(const [key,url]of Object.entries(episode.assetImageUrls||{})){
   const match=key.match(/^(CHARACTER|SCENE|PROP):(.*)$/);
   const name=match?.[2]||key;
   const assetType=(match?.[1]||"CHARACTER") as LibraryAsset["assetType"];
   add({...context,id:"definition:"+project.id+":"+episode.id+":"+key,type:"image",name,url,assetType,assetName:name});
  }
 }
 return result.sort((a,b)=>b.createdAt-a.createdAt);
}

export function filterProjectMedia(items:LibraryAsset[],kind:string,query="",projectId?:string){
 const type=kind==="视频"?"video":"image";
 const assetType=({角色:"CHARACTER",场景:"SCENE",道具:"PROP"} as Record<string,string>)[kind];
 const search=query.trim().toLocaleLowerCase();
 return items.filter(item=>item.type===type&&(!assetType||item.assetType===assetType)&&(!projectId||item.projectId===projectId)&&(!search||(item.name+" "+(item.assetName||"")).toLocaleLowerCase().includes(search)));
}
