type LegacyEpisode={
 id?:unknown;title?:unknown;script?:unknown;source?:unknown;
 runningHubEpisodeId?:unknown;shots?:unknown;
};
type LegacyProject={id?:unknown;runningHubProjectId?:unknown;episodes?:unknown};

const digits=(value:unknown)=>/^\d{1,24}$/.test(String(value||''))?String(value):'';
const PROJECT_ALIASES:Record<string,string>={'2111446915609239553':'2112923029311893505'};
const EPISODE_ALIASES:Record<string,string>={'2111446915609239554':'2112923116834435074'};
export function remoteProjectId(project:LegacyProject){
 return digits(project.runningHubProjectId)||String(project.id||'').match(/^official-(\d{1,24})$/)?.[1]||'';
}
export function remoteEpisodeId(episode:LegacyEpisode){
 return digits(episode.runningHubEpisodeId)||String(episode.id||'').match(/^official-ep-(\d{1,24})$/)?.[1]||'';
}
function clean(value:unknown,depth=0):unknown{
 if(depth>12)return undefined;
 if(typeof value==='string')return /^data:(?:image|video|audio)\//i.test(value)?undefined:value.slice(0,200000);
 if(Array.isArray(value))return value.slice(0,500).map(item=>clean(item,depth+1)).filter(item=>item!==undefined);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value as Record<string,unknown>).slice(0,500).map(([key,item])=>[key,clean(item,depth+1)]).filter(([,item])=>item!==undefined));
 return value;
}
export function compactLegacyValue(value:unknown){return clean(value)}
export function migrationPayload(projects:unknown){
 const rows=Array.isArray(projects)?projects.slice(0,200):[];
 return{schemaVersion:1,projects:clean(rows),migratedAt:new Date().toISOString()};
}
export function nativeStudioPath(project:LegacyProject,episode:LegacyEpisode,step='storyboard'){
 const sourceProject=remoteProjectId(project),sourceEpisode=remoteEpisodeId(episode),projectId=PROJECT_ALIASES[sourceProject]||sourceProject,episodeId=EPISODE_ALIASES[sourceEpisode]||sourceEpisode;
 return projectId&&episodeId?`/rh-native/zh-cn/ai-comic/projects/${projectId}/episodes/${episodeId}/studio?step=${encodeURIComponent(step)}`:'';
}
export function migrationTarget(project:LegacyProject,episode:LegacyEpisode){
 const sourceProject=remoteProjectId(project),sourceEpisode=remoteEpisodeId(episode);
 return{projectId:PROJECT_ALIASES[sourceProject]||sourceProject,episodeId:EPISODE_ALIASES[sourceEpisode]||sourceEpisode};
}
