type Query=Record<string,string|string[]|undefined>;
const scalar=(value:Query[string])=>typeof value==='string'?value:'';
const projectId=(value:string)=>/^official-\d+$/.test(value)?value.slice('official-'.length):null;
const PROJECT_ALIASES:Record<string,string>={'2111446915609239553':'2112923029311893505'};
const EPISODE_ALIASES:Record<string,string>={'2111446915609239554':'2112923116834435074'};
const projectTarget=(value:string)=>PROJECT_ALIASES[value]||value;
const episodeTarget=(value:string)=>EPISODE_ALIASES[value]||value;
export function nativeProjectEntry(query:Query):string|null{
 const id=projectId(scalar(query.id));
 return id?`/rh-native/zh-cn/ai-comic/projects/${projectTarget(id)}`:'/rh-native/zh-cn/ai-comic';
}
export function nativeStudioEntry(query:Query):string|null{
 const project=projectId(scalar(query.project));
 if(!project)return '/rh-native/zh-cn/ai-comic';
 const episode=scalar(query.episode).match(/^official-ep-(\d+)$/)?.[1];
 if(!episode)return `/rh-native/zh-cn/ai-comic/projects/${projectTarget(project)}`;
 const steps:Record<string,string>={'剧本':'script','设定':'art','分镜':'storyboard','短片':'video',script:'script',art:'art',storyboard:'storyboard',video:'video'};
 const step=steps[scalar(query.step)];
 return `/rh-native/zh-cn/ai-comic/projects/${projectTarget(project)}/episodes/${episodeTarget(episode)}/studio${step?`?step=${step}`:''}`;
}
