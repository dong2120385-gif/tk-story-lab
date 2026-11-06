const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync('lib/native-workflow-status.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
async function run({missing=false,done=false}={}){
 const record={id:'tk-workflow:cancel',episodeId:'ep',shotId:'shot-1',taskId:'2114455524346134529',status:done?'DONE':'UNKNOWN',createdAt:'2026-10-26T00:00:00.000Z',updatedAt:'2026-10-26T00:00:00.000Z',promptSnapshot:{}},calls=[],saved=[],released=[];const m={exports:{}};
 vm.runInNewContext(compiled,{module:m,exports:m.exports,URL,Date,require:n=>({
  './runninghub':{unwrapData:x=>x.data,runningHubJson:async(path,body)=>{calls.push([path,body]);if(missing)throw Error('APIKEY_TASK_NOT_FOUND');return{code:0}}},
  './native-workflow-ledger':{findNativeTask:async id=>id===record.taskId?record:null,findNativeVideo:async()=>null,saveNativeVideo:async value=>saved.push({...value}),releaseNativeShot:async value=>released.push(value.id)},
  './workflow-receiver':{attachCapture:async()=>{},persistWorkflowOutput:async()=>null},
  './rh-enhanced-video':{cancelRhEnhancedVideo:async()=>{throw Error('unexpected enhanced cancel')},syncRhEnhancedVideo:async()=>{throw Error('unexpected enhanced sync')}}
 }[n])});
 let error;try{return{result:await m.exports.cancelNativeVideo(record.taskId),calls,saved,released}}catch(value){error=value;return{error,calls,saved,released}}
}
(async()=>{
 let value=await run();assert.equal(value.calls[0][0],'/task/openapi/cancel');assert.equal(value.calls[0][1].taskId,'2114455524346134529');assert.equal(value.result.status,'FAILED');assert.equal(value.result.submissionStage,'CANCEL_CONFIRMED');assert.match(value.result.error,/已取消/);assert.equal(value.saved.length,1);assert.deepEqual(value.released,['tk-workflow:cancel']);
 value=await run({missing:true});assert.equal(value.result.status,'FAILED');assert.match(value.result.error,/取消操作.*TASK|取消操作.*当前 API/s);assert.equal(value.result.submissionResolution.upstreamResult,'TASK_NOT_FOUND');assert.deepEqual(value.released,['tk-workflow:cancel']);
 value=await run({done:true});assert.match(String(value.error),/已经完成/);assert.equal(value.calls.length,0);assert.equal(value.released.length,0);
 console.log('PASS: explicit H3G1 cancellation calls the upstream cancel endpoint, closes TASK_NOT_FOUND records, releases the shot lock, and never resubmits generation.');
})().catch(error=>{console.error(error);process.exitCode=1});
