import type {LibraryAsset} from "./asset-store";
import type {StoryProject} from "./story-store";
export type AssetCategory={projectId:string;episodeId:string};
export type AssetCategories=Record<string,AssetCategory>;
export const UNFILED="__unfiled__";
const KEY="tk-asset-categories-v1";
export function loadAssetCategories():AssetCategories{
 if(typeof localStorage==="undefined")return {};
 const value=JSON.parse(localStorage.getItem(KEY)||"{}");
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("素材分类数据无法读取");
 return value;
}
export function saveAssetCategories(items:LibraryAsset[],category:AssetCategory){
 const next=loadAssetCategories();
 for(const item of items)next[item.id]={...category};
 localStorage.setItem(KEY,JSON.stringify(next));
 return next;
}
// Library classification never rewrites a shot's ownership, blob slot or trash key.
export function resolveAssetCategory(item:LibraryAsset,projects:StoryProject[],overrides:AssetCategories={}):AssetCategory{
 const manual=overrides[item.id];
 if(manual&&typeof manual.projectId==="string"&&typeof manual.episodeId==="string")return manual;
 if(item.projectId)return {projectId:item.projectId,episodeId:item.episodeId||""};
 const matches:AssetCategory[]=[],name=item.name.replace(/^Pavo 合成 · /,"");
 for(const project of projects)for(const episode of project.episodes){
  const sameShot=episode.shots.some(shot=>Boolean(item.taskId&&shot.taskId===item.taskId)||Boolean(item.url&&(shot.resultUrl===item.url||shot.storyboardImageUrl===item.url))||Boolean(item.blobKey&&shot.assetBlobKey===item.blobKey));
  const named=name===`${project.title} · ${episode.title}`||name.startsWith(`${project.title} · ${episode.title} · `);
  if(sameShot||named)matches.push({projectId:project.id,episodeId:episode.id});
 }
 return matches.length===1?matches[0]:{projectId:"",episodeId:""};
}
export function assetCategoryLabel(category:AssetCategory,projects:StoryProject[]){
 if(!category.projectId)return "未分类";
 const project=projects.find(row=>row.id===category.projectId),episode=project?.episodes.find(row=>row.id===category.episodeId);
 return (project?.title||"已移除的剧本")+(category.episodeId?` · ${episode?.title||"已移除的分集"}`:" · 全剧通用");
}
