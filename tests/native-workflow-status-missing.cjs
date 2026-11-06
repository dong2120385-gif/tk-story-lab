const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync('lib/native-workflow-status.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
async function run(status,overrides={}){
 let saved,released=0,calls=[];const mod={exports:{}};
 vm.runInNewContext(compiled,{module:mod,exports:mod.exports,Date,URL,require:name=>({
 './runninghub':{unwrapData:x=>x.data,runningHubJson:async(path)=>{calls.push(path);if(path.endsWith('/outputs')||status==='NOT_FOUND')throw Error('APIKEY_TASK_NOT_FOUND');return{data:status}}},
 './native-workflow-ledger':{saveNativeVideo:async r=>saved={...r},findNativeVideo:async()=>saved,releaseNativeShot:async()=>released++},
 './workflow-receiver':{persistWorkflowOutput:async()=>{throw Error('unexpected media request')}}
 }[name])});
 const result=await mod.exports.syncNativeVideo({id:'tk-workflow:test',taskId:'2112492396304990210',status:'RUNNING',...overrides});
 assert.deepEqual(calls,['/task/openapi/outputs','/task/openapi/status']);
 return{result,released};
}
(async()=>{
 for(const state of ['FAILED','CANCELED','CANCELLED']){const {result,released}=await run(state);assert.equal(result.status,'FAILED');assert.equal(released,1)}
 for(const state of ['NOT_FOUND','SUCCESS']){const {result,released}=await run(state);assert.equal(result.status,'UNKNOWN');assert.match(result.error,/2112492396304990210/);assert.equal(released,0)}
 const repeated=await run('NOT_FOUND',{createdAt:new Date(Date.now()-180000).toISOString(),missingTaskSince:new Date(Date.now()-61000).toISOString(),missingTaskChecks:2});assert.equal(repeated.result.status,'FAILED');assert.equal(repeated.released,1);assert.match(repeated.result.error,/连续多次/);
 const early=await run('NOT_FOUND',{createdAt:new Date(Date.now()-180000).toISOString(),missingTaskSince:new Date().toISOString(),missingTaskChecks:5});assert.equal(early.result.status,'UNKNOWN');assert.equal(early.released,0);
 const live=await run('RUNNING');assert.equal(live.result.status,'RUNNING');assert.equal(live.released,0);
 console.log('PASS: missing output reconciles real task status; only confirmed terminal tasks release locks; unknown tasks retain actionable error; no generation call.');
})().catch(error=>{console.error(error);process.exitCode=1});
