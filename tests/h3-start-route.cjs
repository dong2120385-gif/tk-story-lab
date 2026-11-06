const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),{webcrypto}=require('node:crypto');
function evaluate(file,extra={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,structuredClone,crypto:webcrypto,process:{env:{}},URL,URLSearchParams,Request,Response,...extra});return module.exports}
const rh=evaluate('lib/runninghub.ts'),task=evaluate('lib/h3-saved-workflow.ts',{require:()=>rh}),graph=require('./h3-nine-topology.json'),before=JSON.stringify(graph),calls=[];
const api=evaluate('app/api/runninghub/start/route.ts',{require:name=>{
 if(name==='@/lib/runninghub')return{...rh,getWorkflowJson:async()=>graph,runningHubJson:async(path,body)=>{calls.push({path,body});return{data:{taskId:'mock-only'}}}};
 if(name==='@/lib/generation-channel')return{acceptsWorkflowVideo:()=>true,WORKFLOW_ONLY_ERROR:{error:'workflow only'}};
 if(name==='@/lib/h3-saved-workflow')return task;
 if(name==='@/lib/workflow-receiver')return{assertReceiverReady:async()=>{},prepareCapture:async()=> 'https://test/callback',attachCapture:async()=>{}};
 if(name==='@/lib/native-workflow-ledger')return{claimNativeShot:async()=>{},saveNativeVideo:async()=>{},indexNativeTask:async()=>{}};
 if(name==='@/lib/native-session')return{requireNativeOwner:async()=>{}};
 if(name==='@/lib/byteplus-video')return{submitBytePlusVideo:async()=>{throw Error('unexpected')}};
 if(name==='@/lib/rh-enhanced-video')return{submitRhEnhancedVideo:async()=>{throw Error('unexpected')}};
 throw Error('unexpected import '+name);
}});
(async()=>{
 const response=await api.POST(new Request('https://test/api/runninghub/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'Current shot dialogue only. No music.',files:[{fileName:'role.png'},{fileName:'scene.png'},{fileName:'prop.png'}],duration:30,ratio:'9:16',resolution:'1080p'})}));
 const data=await response.json();assert.equal(response.status,200);assert.equal(calls.length,1);const sent=calls[0];assert.equal(sent.path,'/task/openapi/create');assert.equal(sent.body.workflowId,'2111873804908716033');
 assert(!('workflow' in sent.body));assert.equal(JSON.stringify(graph),before);assert.equal(data.settings.referenceCount,3);assert.equal(data.settings.duration,30);assert.equal(data.settings.frames,736);assert.equal(data.settings.resolution,'1080p');assert.equal(data.settings.executionMode,'saved-workflow');assert.equal(data.outputNodeId,'91');
 const fields=sent.body.nodeInfoList;assert(fields.some(x=>x.nodeId==='108'&&x.fieldName==='width'&&x.fieldValue===1088));assert(fields.some(x=>x.nodeId==='108'&&x.fieldName==='height'&&x.fieldValue===1920));assert(fields.some(x=>x.nodeId==='108'&&x.fieldName==='length'&&x.fieldValue===736));for(const field of ['save_output','ref_image_size','audio','audio_vae','model','vae'])assert(!fields.some(x=>x.fieldName===field),'must not override '+field);
 const textResponse=await api.POST(new Request('https://test/api/runninghub/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'A quiet forest at dawn.',files:[],duration:8,ratio:'16:9',resolution:'720p'})}));
 assert.equal(textResponse.status,200);assert.equal(calls.length,2,'no-upload submission should use the saved workflow');assert.equal(textResponse.status,200);assert.equal(JSON.stringify(graph),before);assert.equal((await textResponse.clone().json()).settings.referenceCount,0);assert(!calls[1].body.nodeInfoList.some(x=>x.fieldName==='image'),'no-upload submission must preserve saved image inputs');
 const overrideResponse=await api.POST(new Request('https://test/api/runninghub/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'shot',workflow:{bad:'override'},files:[{fileName:'role.png'}]})}));assert.equal(overrideResponse.status,400);assert.equal(calls.length,2,'caller supplied graph must be rejected before any paid submission');
 console.log('PASS: saved workflow API accepts 30-second 1080p and writes 736 frames plus 1088x1920 to the saved graph inputs; graph override remains forbidden. All network calls mocked; no generation submitted.');
})().catch(e=>{console.error(e);process.exitCode=1});
