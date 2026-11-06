import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
const root=path.join(process.env.LOCALAPPDATA,'无限破甲','tk-workflow-receiver');await fs.mkdir(root,{recursive:true});
const readSecret=async()=>new Promise(resolve=>{process.stdin.setEncoding('utf8');process.stdin.once('data',value=>{process.stdin.pause();resolve(value.trim())})});
const cipher=path.join(root,'receiver-token.dpapi');let token=process.env.TK_WORKFLOW_RECEIVER_TOKEN?.trim();
const encrypt=value=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$v=[Console]::In.ReadToEnd();ConvertTo-SecureString -String $v -AsPlainText -Force | ConvertFrom-SecureString"],{input:value,encoding:'utf8',windowsHide:true,env:{...process.env,PSModulePath:path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','Modules')}}).trim();
const decrypt=file=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';$s=Get-Content -Raw -LiteralPath $env:TK_RECEIVER_CIPHER_PATH | ConvertTo-SecureString;[System.Net.NetworkCredential]::new('', $s).Password"],{env:{...process.env,PSModulePath:path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','Modules'),TK_RECEIVER_CIPHER_PATH:file},encoding:'utf8',windowsHide:true}).trim();
if(!token)try{await fs.access(cipher);token=decrypt(cipher)}catch{token=await readSecret()}
if(!token)token=crypto.randomBytes(48).toString('hex');
if(token.length<40)throw new Error('receiver token invalid');
await fs.writeFile(cipher,encrypt(token));
const accessCipher=path.join(root,'sites-token.dpapi');let sitesToken=process.env.TK_SITES_BYPASS_TOKEN?.trim();
if(!sitesToken)try{sitesToken=decrypt(accessCipher)}catch{}
if(sitesToken&&sitesToken.length>=40)await fs.writeFile(accessCipher,encrypt(sitesToken));
const origin=(process.env.TK_SITE_ORIGIN||'https://rh-story-lab.dong2120385.chatgpt.site').trim();
const originUrl=new URL(origin);if(originUrl.protocol!=='https:'||!originUrl.hostname.endsWith('.chatgpt.site'))throw new Error('TK_SITE_ORIGIN is invalid');
await fs.writeFile(path.join(root,'site-origin.txt'),originUrl.origin);
await fs.copyFile(new URL('./workflow-receiver.mjs',import.meta.url),path.join(root,'workflow-receiver.mjs'));
const startup=path.join(process.env.APPDATA,'Microsoft','Windows','Start Menu','Programs','Startup','TK-H3G1-Receiver.cmd');
const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
await fs.writeFile(startup,'@echo off\r\nstart "" /min '+quote(process.execPath)+' '+quote(path.join(root,'workflow-receiver.mjs'))+'\r\n');
const child=spawn(process.execPath,[path.join(root,'workflow-receiver.mjs')],{cwd:root,detached:true,stdio:'ignore',windowsHide:true});child.unref();
process.stdout.write(JSON.stringify({root}));
