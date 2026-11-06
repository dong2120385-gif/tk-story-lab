const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const compiled=ts.transpileModule(fs.readFileSync('lib/native-workflow-status.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let refreshed,saved,calls=0;const m={exports:{}};
vm.runInNewContext(compiled,{module:m,exports:m.exports,URL,Date,require:name=>({
 './runninghub':{unwrapData:x=>x.data,runningHubJson:async path=>{calls++;if(path.endsWith('/status'))return{data:'RUNNING'};assert.equal(path,'/task/openapi/outputs');return{code:804,data:{netWssUrl:'wss://www.runninghub.ai/ws?clientId=fresh'}}}},
 './workflow-receiver':{attachCapture:async(record,url)=>refreshed={id:record.id,url},persistWorkflowOutput:()=>{throw Error('unexpected output')}},
 './native-workflow-ledger':{saveNativeVideo:async r=>saved=r,findNativeVideo:async()=>saved,releaseNativeShot:()=>{throw Error('active lock must remain')}}
 }[name])});
(async()=>{const result=await m.exports.syncNativeVideo({id:'tk-workflow:test',taskId:'2112576974935621634',status:'RUNNING'});assert.equal(result.status,'RUNNING');assert.equal(refreshed.url,'wss://www.runninghub.ai/ws?clientId=fresh');assert.equal(calls,2);console.log('PASS: running output refreshes receiver session; no submission or lock release.');})().catch(e=>{console.error(e);process.exitCode=1});
