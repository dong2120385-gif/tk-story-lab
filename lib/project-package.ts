import type {StoryProject,Episode} from "./story-store";

export type StoryPackage={schemaVersion:"tk-story-package-v1";packageId:string;project:StoryProject};
export function readStoryPackage(value:unknown):StoryPackage{
 if(!value||typeof value!=="object")throw new Error("请选择 TK 剧本素材包 JSON");
 const data=value as Partial<StoryPackage>,project=data.project;
 if(data.schemaVersion!=="tk-story-package-v1"||typeof data.packageId!=="string"||!project||typeof project.id!=="string"||typeof project.title!=="string"||!Array.isArray(project.episodes)||!project.episodes.length)throw new Error("剧本素材包格式不正确");
 const ids=new Set<string>();let count=0;
 for(const episode of project.episodes){
  if(typeof episode.id!=="string"||ids.has(episode.id)||typeof episode.title!=="string"||typeof episode.script!=="string"||typeof episode.source!=="string"||![episode.characters,episode.scenes,episode.props,episode.shots].every(Array.isArray))throw new Error("分集内容不完整或编号重复");
  ids.add(episode.id);const shots=new Set<string>();
  for(const shot of episode.shots){if(!shot.id||shots.has(shot.id)||typeof shot.prompt!=="string"||!shot.prompt.trim()||!Number.isFinite(shot.duration)||shot.duration<1||shot.duration>30)throw new Error("分镜提示词、时长或编号无效");shots.add(shot.id);count++}
  for(const url of [...Object.values(episode.assetImageUrls||{}),...(episode.referenceFiles||[]).flatMap(ref=>ref.downloadUrl?[ref.downloadUrl]:[])])if(!/^https:\/\//i.test(url)&&!/^\/api\/assets\?/.test(url))throw new Error("参考图必须使用已保存的图片地址");
 }
 if(count>1000)throw new Error("一次最多导入1000个镜头");
 return data as StoryPackage;
}

export function importStoryPackage(projects:StoryProject[],data:StoryPackage,targetId="",updateExisting=false){
 const target=targetId?projects.find(project=>project.id===targetId):projects.find(project=>project.id===data.project.id);
 if(targetId&&!target)throw new Error("目标剧本不存在，请重新选择");
 if(!target)return {projects:[{...data.project,updatedAt:"刚刚"},...projects],projectId:data.project.id,added:data.project.episodes.length,updated:0};
 const existing=new Set(target.episodes.map(episode=>episode.id));
 const additions:Episode[]=data.project.episodes.filter(episode=>!existing.has(episode.id));
 const incoming=new Map(data.project.episodes.map(episode=>[episode.id,episode]));
 let updated=0;
 const episodes=target.episodes.map(episode=>{const replacement=incoming.get(episode.id);if(!updateExisting||!replacement)return episode;updated++;return {...episode,...replacement,shots:replacement.shots.map(shot=>{const current=episode.shots.find(row=>row.id===shot.id);return current?{...current,...shot,status:current.status}:shot})}});
 return {projects:projects.map(project=>project.id===target.id?{...project,episodes:[...episodes,...additions],updatedAt:additions.length||updated?"刚刚":project.updatedAt}:project),projectId:target.id,added:additions.length,updated};
}
