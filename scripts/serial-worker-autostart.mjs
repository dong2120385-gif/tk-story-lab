import fs from 'node:fs/promises';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {createSerialWorker} from './serial-worker.mjs';
export async function startSerialSidecar(directory){
 const ffmpeg=path.join(directory,'ffmpeg.exe'),ffprobe=path.join(directory,'ffprobe.exe');await fs.access(ffmpeg);await fs.access(ffprobe);
 const origin=(await fs.readFile(path.join(directory,'site-origin.txt'),'utf8')).trim(),u=new URL(origin);if(u.protocol!=='https:'||!(u.hostname==='tk.cineflowai.xyz'||u.hostname.endsWith('.chatgpt.site')))throw Error('SITE_ORIGIN_INVALID');
 const decrypt=file=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$s=Get-Content -Raw -LiteralPath $env:TK_SERIAL_CIPHER | ConvertTo-SecureString;[System.Net.NetworkCredential]::new('', $s).Password"],{env:{...process.env,PSModulePath:path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','Modules'),TK_SERIAL_CIPHER:file},encoding:'utf8',windowsHide:true}).trim();
 const token=decrypt(path.join(directory,'receiver-token.dpapi'));let accessToken='';try{accessToken=decrypt(path.join(directory,'sites-token.dpapi'))}catch{}
 let lastError='',lastAt=0;const log=(event,message)=>{const line=event+' '+message;if(line===lastError&&Date.now()-lastAt<300000)return;lastError=line;lastAt=Date.now();fs.appendFile(path.join(directory,'serial.log'),new Date().toISOString()+' '+line+'\n').catch(()=>{})};
 const worker=createSerialWorker({origin:u.origin,token,accessToken,ffmpeg,ffprobe,stateDir:path.join(directory,'serial-media'),log});process.on('SIGTERM',()=>worker.stop());process.on('SIGINT',()=>worker.stop());void worker.start();return worker;
}
