const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const load=(file,imports={},extra={})=>{const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>imports[n],...extra});return m.exports};
const {mergeWorkflowReturns}=load('lib/native-workflow-return-sync.ts');
const {nativeVideoView}=load('lib/native-workflow-ledger.ts',{'cloudflare:workers':{env:{}}},{URL});
const row={id:'tk-workflow:1',shotId:'shot-1',shotIndex:0,taskId:'123456789',status:'RUNNING',updatedAt:'2026-10-21T01:00:00Z',generatingTask:{taskId:'123456789'}};
const canceled=nativeVideoView({...row,status:'FAILED',error:'上游任务已取消',updatedAt:'2026-10-21T01:01:00Z'});
let visible=mergeWorkflowReturns([row],[canceled]);assert.equal(visible[0].status,'FAILED');assert.equal(visible[0].generatingTask,null);assert.match(visible[0].latestFailedTask.errorMessage,/取消/);
const done=nativeVideoView({...row,status:'DONE',videoUrl:'/saved.mp4',selected:true,updatedAt:'2026-10-21T01:02:00Z'});
assert.equal(done.recordId,row.id);assert.equal(done.shotVideoId,row.id);
visible=mergeWorkflowReturns([row,{id:'official-1',shotId:'shot-1',selected:true}],[done]);assert.equal(visible[0].videoUrl,'/saved.mp4');assert.equal(visible[0].generatingTask,null);assert.equal(visible[1].selected,false);
const unknown=nativeVideoView({...row,status:'UNKNOWN',error:'上游查不到此任务，状态待核对'});assert.equal(unknown.generatingTask,null);assert.match(unknown.latestFailedTask.errorMessage,/待核对/);
const absolute=nativeVideoView({...row,status:'DONE',videoUrl:'https://tk.example/api/runninghub/workflow-video/tk-workflow%3A1.mp4',actualFirstFrameImageUrl:'/api/runninghub/native-workflow?frame=one',continuitySource:{firstFrameImageUrl:'/api/runninghub/native-workflow?frame=source'}});assert.equal(absolute.firstFrameImageUrl,'https://tk.example/api/runninghub/native-workflow?frame=one');assert.equal(absolute.continuitySource.firstFrameImageUrl,'https://tk.example/api/runninghub/native-workflow?frame=source');
// A slow, older snapshot must not undo more recent history state.
assert.equal(mergeWorkflowReturns([done],[row])[0].status,'DONE');
const film=fs.readFileSync('public/rh-native/_nuxt/ApiwckBS.js','utf8');assert.ok(film.includes('tkReturnRows=S([])'));assert.ok(film.includes('__TKMergeWorkflowReturns(Gt.shotVideos,tkReturnRows.value)'));assert.ok(film.includes('tkReturnRows.value=state.records||[]'));
console.log('PASS: real generated UI consumes return rows directly; completion replaces stale preview; cancellation/unknown stop the spinner; older snapshots cannot regress newer history.');
