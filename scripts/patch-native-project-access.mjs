import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export function patchNativeProjectAccess(source,version){
 const start='async function(e){const a=G(e);';
 const end='}({path:ae.path';
 const from=source.indexOf(start),to=source.indexOf(end,from);
 if(from<0||to<from||source.indexOf(start,from+1)>=0)throw Error('Project access guard boundary changed');
 const original=source.slice(from,to+1);
 if(!original.includes('fetchAccess')||!original.includes('fetchOwnedProject')||!original.includes('fetchProcessPreview'))throw Error('Project access guard contract changed');
 return `import{resolveNativeProjectAccess as tkResolveProjectAccess}from"/rh-native/bridge/project-access.js?v=${version}";`+
  source.slice(0,from)+'async function(e){const context=G(e);if(!context)return{kind:"skip"};return tkResolveProjectAccess({...e,projectId:context.projectId,episodeId:context.episodeId,previewPath:J(context,e.localePath)})}'+source.slice(to+1);
}
export async function prepareNativeProjectAccess(site,dest,parse){
 const version=crypto.createHash('sha256').update(await fs.readFile(path.join(site,'public/rh-native/bridge/project-access.js'))).digest('hex').slice(0,12);
 const file=path.join(dest,'BmmuuhpE.js');
 const patched=patchNativeProjectAccess(await fs.readFile(file,'utf8'),version);
 parse(patched,{sourceType:'module'});
 await fs.writeFile(file,patched);
}
