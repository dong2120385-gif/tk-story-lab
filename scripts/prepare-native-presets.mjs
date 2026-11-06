import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
export async function prepareNativePresets(site,dest){
 const root=path.join(site,'scripts/native-client/preset-media'),rows=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
 const catalogFile=path.join(dest,'DVSgSucw.js');let text=await fs.readFile(catalogFile,'utf8');
 const names=[...new Set([...text.matchAll(/new URL\("([^"/]+\.(?:jpg|m4v))",import.meta.url\)/g)].map(m=>m[1]))];
 if(names.length!==322)throw Error('Preset catalog boundary changed');
 const remotes={},assets=[];
 for(const original of names){
  const file='preset-'+crypto.createHash('sha256').update(original).digest('hex').slice(0,16)+path.extname(original);
  if(original.endsWith('.jpg')){const row=rows.find(r=>r.original===original);if(!row||row.file!==file)throw Error('Missing preset image '+original);const data=await fs.readFile(path.join(root,file));if(crypto.createHash('sha256').update(data).digest('hex')!==row.sha256)throw Error('Preset image hash mismatch '+original);await fs.writeFile(path.join(dest,file),data);assets.push({name:file,sha256:row.sha256})}
  text=text.replaceAll(JSON.stringify(original),JSON.stringify(file));remotes[file]=original;remotes[original]=original;
 }
 await fs.writeFile(catalogFile,text);
 await fs.writeFile(path.join(site,'lib/native-preset-media.ts'),'// Exact public preset filenames from the pinned official catalog.\nexport const NATIVE_PRESET_MEDIA:Record<string,string>='+JSON.stringify(remotes)+';\n');
 return {names:Object.keys(remotes),assets};
}
