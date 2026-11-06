import fs from 'node:fs/promises';
import path from 'node:path';
import {patchNativeStylePicker} from './patch-native-style-picker.mjs';

const publicRoot=path.join(process.cwd(),'public','rh-native');
const roots=[path.join(publicRoot,'_nuxt')];
for(const entry of await fs.readdir(publicRoot,{withFileTypes:true})){
  if(entry.isDirectory()&&/^runtime-[a-f0-9]{12}$/.test(entry.name))roots.push(path.join(publicRoot,entry.name,'_nuxt'));
}
let changed=0;
for(const root of roots){
  const target=path.join(root,'CWcWQzRb.js');
  const source=await fs.readFile(target,'utf8');
  const patched=patchNativeStylePicker(source);
  if(patched!==source){await fs.writeFile(target,patched);changed++}
}
console.log(`Patched native style picker in ${changed} runtime asset(s).`);
