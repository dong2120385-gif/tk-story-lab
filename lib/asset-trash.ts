import type {LibraryAsset} from "./asset-store";

const KEY="rh-story-asset-trash-v1";
export type TrashedAsset={key:string;asset:LibraryAsset;deletedAt:number};
export function assetTrashKey(asset:LibraryAsset){
 // Use content/task identity, since a new render reuses its shot's ID and blob slot.
 return JSON.stringify([asset.type,asset.projectId||"",asset.episodeId||"",asset.taskId?"task:"+asset.taskId:asset.url?"url:"+asset.url:asset.blobKey?"blob:"+asset.blobKey+":"+asset.createdAt:"id:"+asset.id]);
}
export function loadAssetTrash():TrashedAsset[]{
 if(typeof localStorage==="undefined")return[];
 const raw=localStorage.getItem(KEY);if(!raw)return[];
 const entries=JSON.parse(raw);if(!Array.isArray(entries))throw new Error("素材回收站数据无法读取");
 return entries;
}
export function trashLibraryAsset(asset:LibraryAsset){
 const key=assetTrashKey(asset),entries=loadAssetTrash().filter(item=>item.key!==key);
 localStorage.setItem(KEY,JSON.stringify([{key,asset,deletedAt:Date.now()},...entries]));
}
export function restoreLibraryAsset(asset:LibraryAsset){
 const key=assetTrashKey(asset);localStorage.setItem(KEY,JSON.stringify(loadAssetTrash().filter(item=>item.key!==key)));
}
export function visibleLibraryAssets(assets:LibraryAsset[],trash:TrashedAsset[]){
 const deleted=new Set(trash.map(item=>item.key));return assets.filter(asset=>!deleted.has(assetTrashKey(asset)));
}
