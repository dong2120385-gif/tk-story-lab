export type LibraryAsset={id:string;type:"image"|"video";name:string;url?:string;blobKey?:string;fileName?:string;mimeType?:string;durationSec?:number;projectId?:string;episodeId?:string;shotId?:string;taskId?:string;assetType?:"CHARACTER"|"SCENE"|"PROP";assetName?:string;createdAt:number};
const KEY="rh-story-asset-library-v1";
const DB_NAME="rh-story-media-v1",STORE="blobs";
function openMediaDb(){return new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open(DB_NAME,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE)};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
export async function saveAssetBlob(key:string,blob:Blob){const db=await openMediaDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(blob,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});db.close()}
export async function deleteAssetBlob(key?:string){if(!key||typeof indexedDB==="undefined")return;const db=await openMediaDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});db.close()}
export async function loadAssetBlob(key?:string){if(!key||typeof indexedDB==="undefined")return null;const db=await openMediaDb();const blob=await new Promise<Blob|null>((resolve,reject)=>{const tx=db.transaction(STORE,"readonly"),request=tx.objectStore(STORE).get(key);request.onsuccess=()=>resolve(request.result instanceof Blob?request.result:null);request.onerror=()=>reject(request.error)});db.close();return blob}
export async function videoBlobDuration(blob:Blob){return new Promise<number>((resolve,reject)=>{const video=document.createElement("video"),url=URL.createObjectURL(blob);let settled=false;const finish=(value:number,error?:Error)=>{if(settled)return;settled=true;clearTimeout(timer);video.onloadedmetadata=null;video.onerror=null;video.removeAttribute("src");video.load();URL.revokeObjectURL(url);error?reject(error):resolve(value)},timer=setTimeout(()=>finish(0,new Error("视频元数据读取超时")),12000);video.preload="metadata";video.muted=true;video.onloadedmetadata=()=>{const duration=Number(video.duration);finish(Number.isFinite(duration)?duration:0)};video.onerror=()=>finish(0,new Error("视频文件无法解码"));video.src=url})}
export function loadAssets():LibraryAsset[]{if(typeof window==="undefined")return[];try{const value=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(value)?value:[]}catch{return[]}}
function sameAssetSlot(item:LibraryAsset,asset:Omit<LibraryAsset,"id"|"createdAt">){
 if(item.type!==asset.type)return false;
 if(asset.type==="video"&&asset.projectId&&asset.episodeId&&asset.shotId)return item.projectId===asset.projectId&&item.episodeId===asset.episodeId&&item.shotId===asset.shotId;
 if(asset.type==="image"&&asset.projectId&&asset.episodeId&&asset.assetType&&asset.assetName)return item.projectId===asset.projectId&&item.episodeId===asset.episodeId&&item.assetType===asset.assetType&&item.assetName===asset.assetName;
 if(asset.type==="image"&&asset.projectId&&asset.episodeId&&asset.shotId)return item.projectId===asset.projectId&&item.episodeId===asset.episodeId&&item.shotId===asset.shotId&&item.name===asset.name;
 const key=asset.taskId||asset.url||asset.fileName||asset.name;
 return (item.taskId||item.url||item.fileName||item.name)===key;
}
export function upsertAsset(asset:Omit<LibraryAsset,"id"|"createdAt">){const current=loadAssets(),index=current.findIndex(item=>sameAssetSlot(item,asset)),next:LibraryAsset={id:index>=0?current[index].id:`asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`,createdAt:Date.now(),...asset};if(index>=0)current[index]=next;else current.unshift(next);localStorage.setItem(KEY,JSON.stringify(current));return next}
export async function archiveImage(blob:Blob,asset:Omit<LibraryAsset,"id"|"createdAt"|"blobKey"|"type">){
 const stableSlot=asset.projectId&&asset.episodeId&&asset.assetType&&asset.assetName?`${asset.projectId}:${asset.episodeId}:${asset.assetType}:${asset.assetName}`:asset.projectId&&asset.episodeId&&asset.shotId?`${asset.projectId}:${asset.episodeId}:${asset.shotId}:${asset.name}`:`${Date.now()}:${asset.name}`;
 const blobKey=`image:${stableSlot}`;
 await saveAssetBlob(blobKey,blob);
 return upsertAsset({...asset,type:"image",blobKey});
}
export async function archiveVideo(url:string,asset:Omit<LibraryAsset,"id"|"createdAt"|"blobKey">){
 if(!asset.taskId)throw new Error("缺少视频任务 ID");
 let lastError="TK 成品尚未写入完成";
 for(let attempt=0;attempt<6;attempt++){
  if(attempt)await new Promise(resolve=>setTimeout(resolve,2000));
  try{
   const separator=url.includes("?")?"&":"?",response=await fetch(`${url}${separator}archiveAttempt=${Date.now()}-${attempt}`,{cache:"no-store"});
   if(!response.ok)throw new Error(`视频归档失败（${response.status}）`);
   const blob=await response.blob();
   if(blob.size<12)throw new Error("视频归档内容为空");
   const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer()),isMp4=String.fromCharCode(...bytes.slice(4,8))==="ftyp";
   if(!isMp4)throw new Error("TK 返回内容不是 MP4");
   const durationSec=await videoBlobDuration(blob);
   if(!(durationSec>0.1))throw new Error("TK 返回的是 0 秒未完成视频");
   const existing=loadAssets().find(item=>sameAssetSlot(item,asset)),blobKey=asset.projectId&&asset.episodeId&&asset.shotId?`video:${asset.projectId}:${asset.episodeId}:${asset.shotId}`:asset.taskId;
   await saveAssetBlob(blobKey,blob);
   const saved=upsertAsset({...asset,url,blobKey,mimeType:"video/mp4",durationSec});
   if(existing?.blobKey&&existing.blobKey!==blobKey)await deleteAssetBlob(existing.blobKey).catch(()=>{});
   return saved;
  }catch(error){lastError=error instanceof Error?error.message:"视频归档失败"}
 }
 throw new Error(`${lastError}，已停止保存无效视频`);
}
