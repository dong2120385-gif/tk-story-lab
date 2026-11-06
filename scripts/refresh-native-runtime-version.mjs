import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const root=process.cwd(),publicRoot=path.join(root,'public','rh-native'),source=path.join(publicRoot,'_nuxt');
const names=(await fs.readdir(source)).sort(),hash=crypto.createHash('sha256');
for(const name of names){hash.update(name);hash.update(await fs.readFile(path.join(source,name)))}
const runtimeVersion='runtime-'+hash.digest('hex').slice(0,12),target=path.join(publicRoot,runtimeVersion,'_nuxt');
await fs.mkdir(target,{recursive:true});
for(const name of names)await fs.copyFile(path.join(source,name),path.join(target,name));
for(const entry of await fs.readdir(publicRoot,{withFileTypes:true}))if(entry.isDirectory()&&/^runtime-[a-f0-9]{12}$/.test(entry.name)&&entry.name!==runtimeVersion){
 const candidate=path.resolve(publicRoot,entry.name);
 if(path.dirname(candidate)!==path.resolve(publicRoot))throw new Error('Unsafe native runtime directory');
 await fs.rm(candidate,{recursive:true});
}
const shellPath=path.join(root,'lib','native-shell-template.ts'),before=await fs.readFile(shellPath,'utf8');
const after=before
 .replace(/\/rh-native\/runtime-[a-f0-9]{12}\/_nuxt\//g,`/rh-native/${runtimeVersion}/_nuxt/`)
 .replace(/buildAssetsDir:\\"\/runtime-[a-f0-9]{12}\/_nuxt\//g,`buildAssetsDir:\\"/${runtimeVersion}/_nuxt/`);
if(after===before&&!before.includes(`/rh-native/${runtimeVersion}/_nuxt/`))throw new Error('Native shell runtime boundary changed');
await fs.writeFile(shellPath,after);
console.log(runtimeVersion);
