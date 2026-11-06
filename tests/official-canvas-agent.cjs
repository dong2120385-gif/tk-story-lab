const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),{webcrypto}=require('node:crypto');
function load(file,imports={},extra={}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>{if(!(n in imports))throw Error('Unknown import '+n);return imports[n]},URL,Response,Request,Error,TextEncoder,TextDecoder,Uint8Array,AbortSignal,crypto:webcrypto,btoa,atob,Date,process:{env:{TK_WORKFLOW_RECEIVER_TOKEN:'test-only-encryption-key'}},...extra});return m.exports}
const tools=load('lib/ru-storyboard-tools.ts');
const memory=new Map(),bucket={async get(k){const value=memory.get(k);return value?{json:async()=>JSON.parse(value)}:null},async put(k,v,opts){if(opts?.onlyIf?.etagDoesNotMatch==='*'&&memory.has(k))return null;memory.set(k,v);return{etag:'test'}},async delete(k){memory.delete(k)}};
let shot={id:'22',sceneId:'33',episodeId:'11',narrativeCache:{tokens:[{type:'text',text:'角色向右走到门口。'}]},duration:8,narrativeDirty:false};
let writes=0,fetches=0,next='read',failResume=false,failReadback=false;
const clone=v=>JSON.parse(JSON.stringify(v));
const call=(tool,args)=>({schema:'runninghub.client-tool-call.v1',session_id:currentSession(),resume_token:'r'.repeat(40),call_id:tool+'-'+sequence,execution_key:'exec-'+tool+'-'+sequence,arguments_digest:'a'.repeat(64),capability:tool==='read_canvas'?'canvas.read.v1':'canvas.node.update.v1',tool_name:tool,arguments:args});
let sequence=0;
function currentSession(){const s=memory.get('tk-private/ru-storyboard-agent/episodes/11.json');return JSON.parse(s).id}
const provider=async(url,init)=>{fetches++;if(url.includes('config/query'))return Response.json({code:0,data:{content:JSON.stringify({platformKey:'public-config-test'})}});if(url.includes('sessions?'))return Response.json({code:0,data:{items:[]}});const body=JSON.parse(init.body);assert.equal(body.session_id,currentSession());if(url.endsWith('/chat/stream')){sequence++;next='update';return new Response('正在读取\n\x1e'+JSON.stringify({type:'client_tool_call',call:call('read_canvas',{})})+'\n',{headers:{'content-type':'text/plain'}})}
if(url.endsWith('/resume/stream')){if(failResume)throw Error('resume disconnected');if(next==='update'){next='done';return new Response('\x1e'+JSON.stringify({type:'client_tool_call',call:call('update_canvas_node',{node_id:'tk-shot:22',params:{prompt:'角色继续向右，推门进入。',duration:9}})})+'\n')}return new Response('已根据工具回执完成修改。')}throw Error('unexpected '+url)};
const server=load('lib/ru-agent-server.ts',{'cloudflare:workers':{env:{BUCKET:bucket}},'./runninghub-story':{storyPost:async(path,body)=>{assert.equal(body.id||body.shotId,'22');if(path.endsWith('/update')){writes++;Object.assign(shot,clone(body));return clone(shot)}if(path.endsWith('/get'))return failReadback&&writes>=3?{...clone(shot),duration:55}:clone(shot);throw Error(path)}},'./native-workflow-prepare':{nativeOrderedShots:async ep=>ep==='11'?[clone(shot)]:[]},'./ru-storyboard-tools':tools},{fetch:provider});
(async()=>{
 assert.equal(tools.virtualNodes([shot]).nodes[0].data.params.prompt,'角色向右走到门口。');
 for(const args of [{node_id:'tk-shot:99',params:{prompt:'x'}},{node_id:'tk-shot:22',params:{videoUrl:'https://bad'}},{node_id:'tk-shot:22',params:{duration:0}}])assert.throws(()=>tools.proposedPatch(shot,args));
 const c=JSON.stringify({type:'client_tool_call',call:{test:1}}),bytes=new TextEncoder().encode('开始\x1e'+c+'\n结束');let pos=0;
 const split=new ReadableStream({pull(controller){if(pos>=bytes.length){controller.close();return}controller.enqueue(bytes.slice(pos,pos+1));pos++}});
 const parsed=await tools.readRuStream(new Response(split));assert.equal(parsed.text,'开始结束');assert.equal(parsed.call.test,1);
 await assert.rejects(()=>tools.readRuStream(Response.json({code:403,msg:'TOKEN_MISSION'})),/TOKEN_MISSION/);
 await assert.rejects(()=>tools.readRuStream(new Response('x\n[error] failed')),/failed/);
 assert.equal((await server.ruStatus('11')).connected,false);
 await assert.rejects(()=>server.chatRu('11','修改'),/RU_NOT_CONNECTED/);assert.equal(writes,0);
 const token='header.'+Buffer.from(JSON.stringify({sub:'12345678',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.signature';await server.connectRu(token);
 assert.equal(memory.get('tk-private/ru-storyboard-agent/authorization.json').includes(token),false);
 const result=await server.chatRu('11','修改第一个镜头');assert.ok(result.pending);assert.equal(writes,0);assert.equal(result.pending.diff.length,2);assert.equal(JSON.stringify(result).includes('resume_token'),false);
 shot.duration=10;await assert.rejects(()=>server.decideRu('11',result.pending.id,true),/其它编辑/);assert.equal(writes,0);shot.duration=8;
 const applied=await server.decideRu('11',result.pending.id,true);assert.equal(applied.changed,true);assert.equal(writes,1);assert.equal(shot.duration,9);assert.equal(tools.textOf(shot.narrativeCache),'角色继续向右，推门进入。');
 await assert.rejects(()=>server.decideRu('11',result.pending.id,true),/已处理/);assert.equal(writes,1);
 shot.duration=12;await assert.rejects(()=>server.undoRu('11',applied.lastEdit.id),/后续编辑/);shot.duration=9;
 const undone=await server.undoRu('11',applied.lastEdit.id);assert.equal(undone.lastEdit.status,'undone');assert.equal(shot.duration,8);assert.equal(tools.textOf(shot.narrativeCache),'角色向右走到门口。');assert.equal(writes,2);
 const reject=await server.chatRu('11','再改');await server.decideRu('11',reject.pending.id,false);assert.equal(writes,2);
 const uncertain=await server.chatRu('11','再改');failReadback=true;await assert.rejects(()=>server.decideRu('11',uncertain.pending.id,true),/未确认/);assert.equal(writes,3);assert.equal((await server.ruStatus('11')).blocked,true);await assert.rejects(()=>server.chatRu('11','重复'),/尚未确认/);assert.equal(writes,3);failReadback=false;await server.reconcileRu('11');assert.equal(writes,3);assert.equal((await server.ruStatus('11')).blocked,false);
 let denied=true;const route=load('app/api/runninghub/official-agent/route.ts',{'@/lib/native-session':{requireNativeOwner:async()=>{if(denied)throw Error('OWNER_REQUIRED')}},'@/lib/ru-agent-server':server});
 assert.equal((await route.GET(new Request('https://tk.example/api/runninghub/official-agent?episodeId=11'))).status,403);denied=false;
 assert.equal((await route.POST(new Request('https://tk.example/api/runninghub/official-agent',{method:'POST',headers:{origin:'https://evil.example'},body:JSON.stringify({action:'disconnect'})}))).status,403);
 await server.disconnectRu();assert.equal((await server.ruStatus('11')).connected,false);
 assert.ok(!fs.readFileSync('lib/official-canvas-agent.ts','utf8').includes('iframe'));assert.ok(!fs.readFileSync('lib/official-canvas-agent.ts','utf8').includes('clipboard.writeText'));
 const legacy=fs.readFileSync('components/legacy-studio.tsx','utf8');assert.ok(legacy.includes('<OfficialAssistantShortcuts episodeTitle={ep.title}/>'));assert.ok(legacy.includes('<RunningHubOfficialAgent context='));
 const patch=await import('../scripts/patch-native-ru-storyboard.mjs');const original=fs.readFileSync('scripts/native-client/original/irriYVbL.js','utf8'),patched=patch.patchNativeRuStoryboard(original);assert.ok(patched.includes('window.addEventListener("tk-ru-storyboard-changed",tkRuRefresh)'));assert.ok(patched.includes('window.removeEventListener("tk-ru-storyboard-changed",tkRuRefresh)'));
 console.log('PASS: RU protocol chunk parsing, encrypted authorized connection, current-episode read/update, proposal, stale-write rejection, idempotency, actual save/readback, safe undo, uncertain-result recovery without replay, owner/origin checks, direct UI and storyboard synchronization.');
})().catch(e=>{console.error(e);process.exitCode=1});

