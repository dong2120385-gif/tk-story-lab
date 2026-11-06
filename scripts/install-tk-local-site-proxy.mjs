import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
const receiverRoot=path.join(process.env.LOCALAPPDATA,'无限破甲','tk-workflow-receiver');
const proxyRoot=path.join(process.env.LOCALAPPDATA,'无限破甲','tk-local-site');
await fs.mkdir(proxyRoot,{recursive:true});
await fs.copyFile(new URL('./tk-local-site-proxy.mjs',import.meta.url),path.join(proxyRoot,'tk-local-site-proxy.mjs'));
try{await fs.copyFile(path.join(receiverRoot,'sites-token.dpapi'),path.join(proxyRoot,'sites-token.dpapi'))}catch(error){if(error?.code!=='ENOENT')throw error}
const localTokenSource=process.env.TK_LOCAL_PROXY_TOKEN_CIPHER;
if(localTokenSource)await fs.copyFile(localTokenSource,path.join(proxyRoot,'local-proxy-token.dpapi'));
const startup=path.join(process.env.APPDATA,'Microsoft','Windows','Start Menu','Programs','Startup','TK-Story-Local.cmd');
const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
await fs.writeFile(startup,'@echo off\r\nstart "" /min '+quote(process.execPath)+' '+quote(path.join(proxyRoot,'tk-local-site-proxy.mjs'))+'\r\n');
const child=spawn(process.execPath,[path.join(proxyRoot,'tk-local-site-proxy.mjs')],{cwd:proxyRoot,detached:true,stdio:'ignore',windowsHide:true});child.unref();
process.stdout.write(JSON.stringify({url:'http://127.0.0.1:17823',root:proxyRoot}));
