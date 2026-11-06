const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function compile(file,requires){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>{if(!(name in requires))throw Error('Unexpected dependency '+name);return requires[name]},Response,Request,URL,crypto:require('node:crypto').webcrypto,process:{env:{}}});return mod.exports}
const policy=compile('lib/generation-channel.ts',{}),calls=[];
const route=compile('app/api/runninghub/start/route.ts',{
 '@/lib/generation-channel':policy,'@/lib/workflow-receiver':{assertReceiverReady:async()=>{},prepareCapture:async()=> 'https://tk.test/callback',attachCapture:async()=>{}},'@/lib/native-workflow-ledger':{claimNativeShot:async()=>{},saveNativeVideo:async()=>{},indexNativeTask:async()=>{}},
 '@/lib/runninghub':{RUNNINGHUB_WORKFLOW_ID:'ORIGINAL_SAVED_WORKFLOW',getWorkflowJson:async()=>{calls.push('read-workflow');return{}},unwrapData:value=>value,runningHubJson:async(path,body)=>{calls.push({path,body});return{taskId:'WORKFLOW_TASK'}}},
 '@/lib/h3-saved-workflow':{savedH3Inputs:(_workflow,prompt)=>({nodeInfoList:[{nodeId:'SAVED_PROMPT_INPUT',fieldName:'prompt',fieldValue:prompt}],settings:{}})},
});
const post=body=>route.POST(new Request('https://tk.test/api/runninghub/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
(async()=>{
 for(const model of ['seedance-2.5','pavo','official-story','',null,{},[]]){calls.length=0;const r=await post({model,prompt:'test'});assert.equal(r.status,400);assert.equal((await r.json()).code,'WORKFLOW_ONLY');assert.equal(calls.length,0,'拒绝的通道不可触发任何上游调用')}
 for(const key of ['workflow','workflowJson','nodeInfoList']){calls.length=0;const r=await post({prompt:'test',[key]:{}});assert.equal(r.status,400);assert.equal(calls.length,0)}
 for(const model of [undefined,'minimax-h3']){calls.length=0;const r=await post({model,prompt:'test'}),data=await r.json();assert.equal(r.status,200);assert.equal(data.outputNodeId,'91');assert.equal(data.workflowId,'ORIGINAL_SAVED_WORKFLOW');assert.equal(data.taskId,'WORKFLOW_TASK');assert.equal(calls.length,2);assert.equal(calls[1].path,'/task/openapi/create');assert.equal(calls[1].body.workflowId,'ORIGINAL_SAVED_WORKFLOW')}
 console.log('PASS: 视频仅提交已保存工作流、拒绝其他通道且零上游调用、禁止改图、绑定 #91；未提交真实生成。');
})().catch(error=>{console.error(error);process.exitCode=1});
