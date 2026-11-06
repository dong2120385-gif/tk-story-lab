import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createReceiver} from '../scripts/workflow-receiver.mjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'tk-receiver-test-')),job={recordId:'tk-workflow:test',taskId:'2112076263554830338',wssUrl:'wss://www.runninghub.ai/ws?Rh-Comfy-Auth=test-only'},sockets=[];let saves=0,failSave=true;
class Socket{listeners={};constructor(url){this.url=url;sockets.push(this)}addEventListener(name,fn){this.listeners[name]=fn}close(){this.closed=true;this.listeners.close?.()}async event(value){await this.listeners.message({data:JSON.stringify(value)})}}
const fetchImpl=async(_url,request)=>{assert.equal(request.headers.Authorization,'Bearer test');assert.equal(request.headers['OAI-Sites-Authorization'],'Bearer site-access');if(request.method==='GET')return Response.json({jobs:[job]});const body=JSON.parse(request.body);if(body.action==='reconcile')return Response.json({status:'RUNNING'});saves++;if(failSave)return new Response(null,{status:503});assert.equal(body.message.data.node,'91');return Response.json({saved:true})};
const options={origin:'https://tk.example',token:'test',accessToken:'site-access',stateDir:root,fetchImpl,WebSocketImpl:Socket};const first=createReceiver(options);await first.start();assert.equal(sockets.length,1);await sockets[0].event({type:'executed',data:{node:'332',output:{}}});assert.equal(saves,0);await sockets[0].event({type:'executed',data:{node:'91',output:{gifs:[{filename:'test.mp4'}]}}});assert.equal(saves,1);assert.equal((await fs.readdir(root)).filter(x=>x.endsWith('.event.json')).length,1);first.stop();
// No page is involved. The replacement background process replays its disk outbox.
failSave=false;const second=createReceiver(options);await second.start();assert.equal(saves,2);assert.equal((await fs.readdir(root)).length,0);second.stop();await fs.rm(root,{recursive:true});console.log('PASS: background receiver ignores other nodes and preserves/replays #91 events across process restarts, with no browser dependency or generation call.');

// A provider tail failure does not close the #91 receiver. Socket errors reconnect.
const reconnectRoot=await fs.mkdtemp(path.join(os.tmpdir(),'tk-reconnect-'));let clock=100000,historyMatch=false,historyReads=0;const before=sockets.length;
const boundJob={...job,createdAt:new Date(90000).toISOString(),wssUrl:job.wssUrl+'&clientId=bound-client'};
const repair=createReceiver({...options,stateDir:reconnectRoot,now:()=>clock,fetchImpl:async(url,request)=>{if(new URL(url).pathname==='/history'){historyReads++;return Response.json({prompt:{prompt:[null,null,null,{client_id:historyMatch?'bound-client':'other-client'}],outputs:{'91':{gifs:[{filename:'test.mp4'}]}}}})}if(request.method==='GET')return Response.json({jobs:[boundJob]});const body=JSON.parse(request.body);if(body.action==='reconcile')return Response.json({status:'FAILED'});assert.equal(body.taskId,job.taskId);assert.equal(body.message.data.node,'91');saves++;return Response.json({saved:true})}});
await repair.start();assert.equal(repair.active.size,1);assert.equal(sockets[before].closed,undefined);const savesBefore=saves;sockets[before].listeners.error();assert.equal(repair.active.size,0);clock+=31000;await repair.start();assert.equal(sockets.length,before+2);assert.equal(saves,savesBefore);historyMatch=true;clock+=31000;await repair.start();assert.equal(saves,savesBefore+1);assert.equal(repair.active.size,0);assert.ok(historyReads>=3);repair.stop();await fs.rm(reconnectRoot,{recursive:true});
console.log('PASS: failed tail keeps capture alive; dropped sockets reconnect; history requires exact API client identity.');

// Refreshing a provider session must replace even an open socket for that task.
const refreshRoot=await fs.mkdtemp(path.join(os.tmpdir(),'tk-session-refresh-'));
let currentJob={...job};const sessionStart=sockets.length;
const refresh=createReceiver({...options,stateDir:refreshRoot,fetchImpl:async(_url,request)=>request.method==='GET'?Response.json({jobs:[currentJob]}):Response.json({status:'RUNNING'})});
await refresh.start();currentJob={...job,wssUrl:job.wssUrl+'&clientId=reconnected'};
await refresh.start();assert.equal(sockets[sessionStart].closed,true);assert.equal(sockets[sessionStart+1].url,currentJob.wssUrl);assert.equal(refresh.active.size,1);
// A late close from the old session cannot drop the replacement.
sockets[sessionStart].listeners.close();assert.equal(refresh.active.size,1);
refresh.stop();await fs.rm(refreshRoot,{recursive:true});
console.log('PASS: changed provider sessions replace existing sockets; late old-session events preserve the replacement.');
