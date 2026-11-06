import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import {Resolver} from 'node:dns';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const directory=path.dirname(fileURLToPath(import.meta.url));
const target=new URL('https://rh-story-lab.dong2120385.chatgpt.site');
const localOrigin='http://127.0.0.1:17823';
const decrypt=file=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';$s=Get-Content -Raw -LiteralPath $env:TK_PROXY_CIPHER_PATH | ConvertTo-SecureString;[System.Net.NetworkCredential]::new('', $s).Password"],{env:{...process.env,PSModulePath:path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','Modules'),TK_PROXY_CIPHER_PATH:file},encoding:'utf8',windowsHide:true}).trim();
const optionalToken=file=>{try{const value=decrypt(path.join(directory,file));return value.length>=40?value:''}catch{return ''}};
const accessToken=optionalToken('sites-token.dpapi');
const ownerToken=optionalToken('local-proxy-token.dpapi');
const resolver=new Resolver();resolver.setServers(['1.1.1.1']);
const lookup=(hostname,options,callback)=>resolver.resolve4(hostname,(error,addresses)=>{if(error||!addresses?.length)return callback(error||new Error('DNS_EMPTY'));const address=addresses[0];return options?.all?callback(null,[{address,family:4}]):callback(null,address,4)});
const skip=new Set(['content-length','content-security-policy','content-security-policy-report-only','strict-transport-security','cross-origin-opener-policy','cross-origin-embedder-policy','cross-origin-resource-policy']);
const server=http.createServer((request,response)=>{const upstreamUrl=new URL(request.url||'/',target);const headers={...request.headers,host:target.host,'accept-encoding':'identity',...(accessToken?{'oai-sites-authorization':'Bearer '+accessToken}:{}),...(ownerToken?{'x-tk-local-proxy-authorization':'Bearer '+ownerToken}:{})};delete headers.connection;delete headers['content-length'];const upstream=https.request(upstreamUrl,{method:request.method,headers,lookup},incoming=>{const outputHeaders={};for(const [name,value] of Object.entries(incoming.headers)){if(skip.has(name)||value==null)continue;if(name==='location')outputHeaders[name]=String(value).replaceAll(target.origin,localOrigin);else if(name==='set-cookie')outputHeaders[name]=value.map(item=>item.replace(/;\s*Domain=[^;]+/ig,'').replace(/;\s*Secure/ig,'').replace(/SameSite=None/ig,'SameSite=Lax'));else outputHeaders[name]=value}const contentType=String(incoming.headers['content-type']||''),isText=/^(?:text\/|application\/(?:javascript|json|xml|manifest\+json))/i.test(contentType);if(!isText){response.writeHead(incoming.statusCode||502,outputHeaders);incoming.pipe(response);return}const chunks=[];let size=0;incoming.on('data',chunk=>{size+=chunk.length;if(size>16*1024*1024){upstream.destroy(new Error('TEXT_RESPONSE_TOO_LARGE'));return}chunks.push(chunk)});incoming.on('end',()=>{const body=Buffer.concat(chunks).toString('utf8').replaceAll(target.origin,localOrigin);delete outputHeaders['content-encoding'];delete outputHeaders['content-length'];response.writeHead(incoming.statusCode||502,outputHeaders);response.end(body)})});upstream.on('error',error=>{if(!response.headersSent)response.writeHead(502,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});response.end('TK 本机入口暂时无法连接：'+error.message)});request.pipe(upstream)});
server.listen(17823,'127.0.0.1',()=>process.stdout.write('TK_LOCAL_PROXY_READY\n'));

