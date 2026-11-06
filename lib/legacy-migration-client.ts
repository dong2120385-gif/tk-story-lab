import {compactLegacyValue,migrationPayload} from './legacy-native-migration';

const SOURCE_KEYS=['rh-story-projects-v2','story-lab-project','rh-story-asset-library-v1','rh-story-team-projects-v1'];
const MARKER='tk-native-migration-v2';
export async function migrateLegacyProjects(){
 if(typeof window==='undefined'||localStorage.getItem(MARKER))return;
 const projectsRaw=localStorage.getItem(SOURCE_KEYS[0]);
 let projects:unknown=[];
 try{projects=projectsRaw?JSON.parse(projectsRaw):[]}catch{}
 if(!Array.isArray(projects)||!projects.length){localStorage.setItem(MARKER,JSON.stringify({empty:true,at:new Date().toISOString()}));return}
 const extras=Object.fromEntries(SOURCE_KEYS.slice(1).flatMap(key=>{const raw=localStorage.getItem(key);if(!raw)return[];try{return[[key,compactLegacyValue(JSON.parse(raw))]]}catch{return[[key,textOnly(raw)]]}}));
 const response=await fetch('/api/runninghub/legacy-migrate',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...migrationPayload(projects),extras})});
 const result=await response.json() as{error?:string;backupKey?:string;migratedEpisodes?:number;migratedShots?:number};
 if(!response.ok)throw new Error(result.error||'旧版数据迁移失败');
 localStorage.setItem(MARKER,JSON.stringify({...result,at:new Date().toISOString()}));
}
function textOnly(value:string){return value.replace(/data:(?:image|video|audio)\/[^;]+;base64,[A-Za-z0-9+/=]+/gi,'[inline media preserved in browser]').slice(0,200000)}
