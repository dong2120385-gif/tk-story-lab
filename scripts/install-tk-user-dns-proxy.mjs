import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
const root=path.join(process.env.LOCALAPPDATA,'无限破甲','tk-user-dns-proxy');await fs.mkdir(root,{recursive:true});
await fs.copyFile(new URL('./tk-user-dns-proxy.mjs',import.meta.url),path.join(root,'tk-user-dns-proxy.mjs'));
const key='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',backup=path.join(root,'internet-settings-backup.json');
try{await fs.access(backup)}catch{let autoConfigURL=null;try{const value=execFileSync('reg.exe',['query',key,'/v','AutoConfigURL'],{encoding:'utf8',windowsHide:true});autoConfigURL=value.match(/AutoConfigURL\s+REG_SZ\s+(.+)/)?.[1]?.trim()||null}catch{}await fs.writeFile(backup,JSON.stringify({autoConfigURL,createdAt:new Date().toISOString()}))}
execFileSync('reg.exe',['add',key,'/v','AutoConfigURL','/t','REG_SZ','/d','http://127.0.0.1:17825/proxy.pac','/f'],{stdio:'ignore',windowsHide:true});
const startup=path.join(process.env.APPDATA,'Microsoft','Windows','Start Menu','Programs','Startup','TK-Story-DNS.cmd'),quote=value=>'"'+String(value).replaceAll('"','""')+'"';
await fs.writeFile(startup,'@echo off\r\nstart "" /min '+quote(process.execPath)+' '+quote(path.join(root,'tk-user-dns-proxy.mjs'))+'\r\n');
const child=spawn(process.execPath,[path.join(root,'tk-user-dns-proxy.mjs')],{cwd:root,detached:true,stdio:'ignore',windowsHide:true});child.unref();
process.stdout.write(JSON.stringify({pac:'http://127.0.0.1:17825/proxy.pac',proxy:'http://127.0.0.1:17824'}));
