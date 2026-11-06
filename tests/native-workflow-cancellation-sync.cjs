const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync('lib/native-workflow-status.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
async function run(state,{code=804,throws=false,concurrent=false}={}){
 let saved,released=0,calls=[],reads=0;const m={exports:{}};
 vm.runInNewContext(compiled,{module:m,exports:m.exports,URL,Date,require:n=>({
  './runninghub':{unwrapData:x=>x.data,runningHubJson:async path=>{calls.push(path);if(path.endsWith('/outputs'))return{code,data:{}};if(throws)throw Error(state);return{data:{taskStatus:state}}}},
  './native-workflow-ledger':{findNativeVideo:async()=>{reads++;return concurrent&&reads>1?{id:'tk-workflow:test',status:'DONE',videoUrl:'/saved.mp4'}:saved},saveNativeVideo:async r=>saved={...r},releaseNativeShot:async()=>released++},
  './workflow-receiver':{attachCapture:async()=>{},persistWorkflowOutput:async()=>{throw Error('Unexpected capture')}}
 }[n])});
 const result=await m.exports.syncNativeVideo({id:'tk-workflow:test',taskId:'2112576974935621634',status:'RUNNING'});return{result,released,calls,saved,query:m.exports.nativeQueryView(result)};
}
(async()=>{
 for(const state of ['CANCELLED','CANCELED',' cancelled ','CANCELLED_BY_USER','FAILED','ERROR']){
  const {result,released,calls}=await run(state);assert.equal(result.status,'FAILED');assert.equal(released,1);assert.equal(calls.length,2);assert.match(result.error,/取消|失败/);
 }
 const queued=await run('CANCELLED',{code:813});assert.equal(queued.result.status,'FAILED');
 const active=await run('RUNNING');assert.equal(active.result.status,'RUNNING');assert.equal(active.released,0);
 const missing=await run('APIKEY_TASK_NOT_FOUND',{throws:true});assert.equal(missing.result.status,'UNKNOWN');assert.equal(missing.query.status,'ERROR');assert.equal(missing.query.taskState,'UNKNOWN');assert.equal(missing.released,0);
 const timeout=await run('TimeoutError',{throws:true});assert.equal(timeout.result.status,'RUNNING');assert.equal(timeout.released,0);
 const raced=await run('CANCELED',{concurrent:true});assert.equal(raced.result.status,'DONE');assert.equal(raced.saved,undefined);assert.equal(raced.result.videoUrl,'/saved.mp4');
 console.log('PASS: stale RUNNING/QUEUED output cannot conceal task cancellation; transient errors do not cancel; missing tasks stop pretending to run; a concurrent saved video wins. No generation calls.');
})().catch(e=>{console.error(e);process.exitCode=1});
