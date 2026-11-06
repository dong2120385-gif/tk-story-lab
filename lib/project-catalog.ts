import type {StoryProject} from './story-store';
import type {OfficialProject} from './official-projects';
export type ProjectCard=StoryProject&{cloud?:boolean;episodeCount?:number;href:string};
export type ProjectLastUsed=Record<string,number>;
export const PROJECT_LAST_USED_KEY='rh-story-project-last-used-v1';

export function projectRemoteId(project:Pick<StoryProject,'id'|'runningHubProjectId'>){
 return project.runningHubProjectId||project.id.match(/^official-(\d+)$/)?.[1]||'';
}

/** Remove both sides of a merged catalog entry so a deleted cloud project
 * cannot be reintroduced by either the local cache or the next remote sync. */
export function removeProjectSources(local:StoryProject[],remote:OfficialProject[],target:Pick<ProjectCard,'id'|'runningHubProjectId'>){
 const remoteId=projectRemoteId(target);
 return{
  remoteId,
  local:local.filter(project=>project.id!==target.id&&(!remoteId||projectRemoteId(project)!==remoteId)),
  remote:remoteId?remote.filter(project=>String(project.id)!==remoteId):remote,
 };
}

function projectDate(value:string){const parsed=Date.parse(value);return Number.isFinite(parsed)?parsed:0}
export function projectLastUsedAt(project:Pick<ProjectCard,'id'|'updatedAt'>,lastUsed:ProjectLastUsed){
 return Number(lastUsed[project.id])||projectDate(project.updatedAt);
}
export function sortProjectsByLastUsed(a:Pick<ProjectCard,'id'|'updatedAt'>,b:Pick<ProjectCard,'id'|'updatedAt'>,lastUsed:ProjectLastUsed){
 return projectLastUsedAt(b,lastUsed)-projectLastUsedAt(a,lastUsed);
}
export function loadProjectLastUsed():ProjectLastUsed{
 if(typeof localStorage==='undefined')return{};
 try{const value=JSON.parse(localStorage.getItem(PROJECT_LAST_USED_KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return{}}
}
export function markProjectLastUsed(projectId:string,at=Date.now()){
 const value={...loadProjectLastUsed(),[projectId]:at};
 localStorage.setItem(PROJECT_LAST_USED_KEY,JSON.stringify(value));
 return value;
}
/** Merge only the display catalog; never rewrite or remove either source. */
export function unifiedProjectCatalog(local:StoryProject[],remote:OfficialProject[]):ProjectCard[]{
 const cards=new Map<string,ProjectCard>();
 for(const project of local){const remoteId=projectRemoteId(project),id=remoteId?'official-'+remoteId:project.id;cards.set(id,{...project,cloud:false,href:`/project?id=${encodeURIComponent(project.id)}&source=local`})}
 for(const project of remote){const id='official-'+String(project.id),old=cards.get(id);cards.set(id,{...old,id,cloud:true,href:`/project?id=${encodeURIComponent(id)}`,runningHubProjectId:String(project.id),title:project.title,summary:project.description||'',cover:project.coverImageUrl||old?.cover,updatedAt:project.createdAt||old?.updatedAt||'',published:old?.published||false,episodes:old?.episodes||[],episodeCount:project.episodeCount??project.episodes?.length??old?.episodes.length??0})}
 return [...cards.values()];
}
