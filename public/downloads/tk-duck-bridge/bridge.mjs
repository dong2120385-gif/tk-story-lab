import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';

const VERSION='1.0.0',root=process.env.TK_DUCK_BRIDGE_HOME||path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'无限破甲','TKDuckBridge'),configPath=path.join(root,'config.json'),port=9333;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const safeSite=value=>{const url=new URL(value);if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))throw Error('站点地址必须使用 HTTPS');return url.origin};
async function readConfig(){return JSON.parse(await fs.readFile(configPath,'utf8'))}
async function writeConfig(value){await fs.mkdir(root,{recursive:true});await fs.writeFile(configPath,JSON.stringify(value,null,2),{mode:0o600})}
async function api(config,body){const response=await fetch(config.siteUrl+'/api/duck-bridge/worker',{method:'POST',headers:{'Content-Type':'application/json','OAI-Sites-Authorization':'Bearer '+config.accessToken,...(config.token?{'X-TK-Duck-Device-Token':config.token,'X-TK-Duck-Bridge-Version':VERSION}:{})},body:JSON.stringify(body)}),text=await response.text();let value;try{value=JSON.parse(text)}catch{throw Error('私有站点桥接凭据无效')};if(!response.ok)throw Error(value.error||'桥接接口失败');return value}

async function pair(siteUrl,code,accessToken,name=os.hostname()){
 const config={siteUrl:safeSite(siteUrl),accessToken:String(accessToken||'')};if(config.accessToken.length<20)throw Error('私有站点桥接凭据无效');const value=await api(config,{action:'pair',code,name,version:VERSION});await writeConfig({...config,token:value.token,deviceId:value.device.id,name:value.device.name});console.log('PAIR_OK '+value.device.name);
}

async function chromePath(){for(const candidate of [process.env.PROGRAMFILES&&path.join(process.env.PROGRAMFILES,'Google','Chrome','Application','chrome.exe'),process.env['PROGRAMFILES(X86)']&&path.join(process.env['PROGRAMFILES(X86)'],'Google','Chrome','Application','chrome.exe'),process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Google','Chrome','Application','chrome.exe'),process.env.PROGRAMFILES&&path.join(process.env.PROGRAMFILES,'Microsoft','Edge','Application','msedge.exe')].filter(Boolean))try{await fs.access(candidate);return candidate}catch{}throw Error('未找到 Chrome 或 Edge')}
async function ensureChrome(){
 try{const list=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());if(Array.isArray(list))return}catch{}
 const profile=path.join(root,'chrome-profile'),exe=await chromePath();spawn(exe,[`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','https://duck.ai/'],{detached:true,stdio:'ignore'}).unref();
 for(let i=0;i<40;i++){await sleep(500);try{await fetch(`http://127.0.0.1:${port}/json/version`);return}catch{}}throw Error('Chrome 生图窗口启动超时');
}
async function target(){await ensureChrome();let list=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json()),item=list.find(row=>row.type==='page'&&String(row.url).includes('duck.ai'));if(!item){await fetch(`http://127.0.0.1:${port}/json/new?https://duck.ai/`,{method:'PUT'});await sleep(2500);list=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());item=list.find(row=>row.type==='page'&&String(row.url).includes('duck.ai'))}if(!item?.webSocketDebuggerUrl)throw Error('没有找到 Duck.ai Chrome 页面');return item}
async function cdp(){
 const item=await target(),socket=new WebSocket(item.webSocketDebuggerUrl),pending=new Map();let id=1;
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 socket.addEventListener('message',event=>{const value=JSON.parse(event.data);if(!value.id)return;const waiter=pending.get(value.id);if(!waiter)return;pending.delete(value.id);value.error?waiter.reject(Error(JSON.stringify(value.error))):waiter.resolve(value.result)});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const call=id++;pending.set(call,{resolve,reject});socket.send(JSON.stringify({id:call,method,params}))});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text||'浏览器脚本执行失败');return result.result?.value};
 return {socket,send,evaluate};
}
async function dataFiles(urls){const files=[];for(const url of urls.slice(0,3)){const response=await fetch(url);if(!response.ok)throw Error('参考图下载失败：'+response.status);const type=(response.headers.get('content-type')||'image/jpeg').split(';')[0],bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>12*1024*1024)throw Error('参考图超过 12MB');files.push({type,name:'reference.'+(type==='image/png'?'png':type==='image/webp'?'webp':'jpg'),base64:bytes.toString('base64')})}return files}
async function generate(job){
 const browser=await cdp();try{
  await browser.send('Page.enable');await browser.evaluate(`location.hostname==='duck.ai'`);const initial=await browser.evaluate(`[...document.images].filter(x=>x.alt==='选定的生成图像'||x.alt==='Selected generated image').map(x=>x.src)`);
  const opened=await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/新图像|New image/i.test(x.innerText||x.getAttribute('aria-label')||''));if(b){b.click();return true}return false})()`);if(!opened)throw Error('Duck.ai 页面未就绪，请在弹出的 Chrome 中打开 Duck.ai');await sleep(900);
  const refs=await dataFiles(job.references||[]);if(refs.length)await browser.evaluate(`(()=>{const input=document.querySelector('input[type=file]');if(!input)throw Error('Duck 参考图入口不可用');const dt=new DataTransfer();for(const row of ${JSON.stringify(refs)}){const bin=atob(row.base64),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);dt.items.add(new File([bytes],row.name,{type:row.type}))}input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));return input.files.length})()`);
  await browser.evaluate(`(()=>{const t=document.querySelector('textarea[placeholder="私密地提问任何问题"]')||document.querySelector('textarea');if(!t)throw Error('Duck 提示词输入框不可用');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${JSON.stringify(job.prompt)});t.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:${JSON.stringify(job.prompt)}}));t.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await sleep(500);
  const clicked=await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>['创建','发送','Create','Send'].includes((x.innerText||x.getAttribute('aria-label')||'').trim())&&!x.disabled);if(!b)return false;b.click();return true})()`);if(!clicked)throw Error('Duck 创建按钮不可用');
  const deadline=Date.now()+180_000;let source='';while(Date.now()<deadline){source=await browser.evaluate(`(()=>{const old=new Set(${JSON.stringify(initial)}),rows=[...document.images].filter(x=>(x.alt==='选定的生成图像'||x.alt==='Selected generated image')&&!old.has(x.src)&&x.naturalWidth>128);return rows.at(-1)?.src||''})()`);if(source.startsWith('data:image/'))break;await sleep(1500)}if(!source)throw Error('等待 Duck 生图结果超时');await sleep(1500);const match=source.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s);if(!match)throw Error('Duck 返回的图片格式不支持');return {type:match[1],bytes:Buffer.from(match[2],'base64')};
 }finally{browser.socket.close()}
}
async function work(){
 const config=await readConfig();await ensureChrome();console.log('BRIDGE_READY '+config.name);
 while(true){try{const {job}=await api(config,{action:'poll'});if(!job){await sleep(3000);continue}try{const image=await generate(job),response=await fetch(config.siteUrl+'/api/duck-bridge/worker?jobId='+encodeURIComponent(job.id),{method:'POST',headers:{'OAI-Sites-Authorization':'Bearer '+config.accessToken,'X-TK-Duck-Device-Token':config.token,'X-TK-Duck-Bridge-Version':VERSION,'Content-Type':image.type},body:image.bytes}),value=await response.json();if(!response.ok)throw Error(value.error||'图片回传失败');console.log('JOB_OK '+job.id)}catch(error){await api(config,{action:'fail',jobId:job.id,error:error instanceof Error?error.message:String(error)}).catch(()=>{});console.error('JOB_FAILED '+job.id+' '+(error instanceof Error?error.message:String(error)))}}catch(error){console.error('POLL_FAILED '+(error instanceof Error?error.message:String(error)));await sleep(8000)}}
}
async function selfTest(){console.log(JSON.stringify({version:VERSION,root,node:process.version,webSocket:typeof WebSocket==='function',fetch:typeof fetch==='function'}))}
const [command,...args]=process.argv.slice(2);if(command==='pair')await pair(args[0],args[1],args[2],args[3]);else if(command==='run')await work();else if(command==='self-test')await selfTest();else throw Error('用法：bridge.mjs pair <site> <code> <site-access-token> [name] | run | self-test');
