const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),{webcrypto}=require('node:crypto');
function load(file,imports){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:name=>{if(!(name in imports))throw Error('unexpected '+name);return imports[name]},URL,crypto:webcrypto,Date});return m.exports}
let selectedCalls=0,previewBodies=[],stored=[];
const storyPost=async(path,body)=>{
 if(path.endsWith('/get'))return{episodeId:'11'};
 if(path.endsWith('/preview-prompt')){previewBodies.push(body);return{appKey:'MINIMAX_H3',prompt:'人物向前走',params:{imageUrls:[],audioUrls:[],videoUrls:[],duration:8,ratio:'9:16',resolution:'768p'}}}
 if(path.endsWith('/studio-data'))return{projectId:'33'};
 throw Error('unexpected '+path);
};
const parser=load('lib/native-h3-preview.ts',{});
const prepare=load('lib/native-workflow-prepare.ts',{
 './runninghub-story':{storyPost},
 './native-h3-preview':parser,
 './native-workflow-ledger':{listNativeVideos:async()=>[],putNativePreparation:async(_id,value)=>stored.push(value)},
});
prepare.nativeOrderedShots=async()=>[{id:'21'},{id:'22'}];
prepare.selectedNativeSource=async()=>{selectedCalls++;return{id:'video-21',taskId:'2112345678901234567',shotId:'21',videoUrl:'https://site.example/previous.mp4',origin:'tk-saved-workflow'}};

// Load a dependency-injected copy so calls inside prepareNativeWorkflow use the
// test doubles above rather than the exported bindings of the first copy.
const injected=load('lib/native-workflow-prepare.ts',{
 './runninghub-story':{storyPost:async(path,body)=>{
  if(path.endsWith('/scenes/list'))return{scenes:[{id:'12'}]};
  if(path.endsWith('/shots/list'))return[{id:'21'},{id:'22'}];
  return storyPost(path,body);
 }},
 './native-h3-preview':parser,
 './native-workflow-ledger':{
  listNativeVideos:async()=>{selectedCalls++;return[{id:'video-21',episodeId:'11',shotId:'21',selected:true,status:'DONE',taskId:'2112345678901234567',videoUrl:'https://site.example/previous.mp4'}]},
  putNativePreparation:async(_id,value)=>stored.push(value),
 },
});
(async()=>{
 const off=await injected.prepareNativeWorkflow({shotId:'22',appId:'64',continuationMode:'off',modelParams:{duration:8,ratio:'9:16',resolution:'768p'}});
 assert.equal(off.source,null);assert.equal(selectedCalls,0,'关闭时不得查询上一镜历史');assert.equal(previewBodies[0].continuationMode,'off');
 const on=await injected.prepareNativeWorkflow({shotId:'22',appId:'64',continuationMode:'last_frame',modelParams:{duration:8,ratio:'9:16',resolution:'768p'}});
 assert.equal(on.source.shotId,'21');assert.equal(selectedCalls,1);assert.equal(previewBodies[1].continuationMode,'last_frame');
 const defaultOn=await injected.prepareNativeWorkflow({shotId:'22',appId:'64'});
 assert.equal(defaultOn.source.taskId,on.source.taskId);assert.equal(previewBodies[2].continuationMode,'last_frame');
 console.log('PASS: H3G1 respects the current tail-frame toggle; off skips previous-shot validation and on uses the real selected clip. No generation.');
})().catch(error=>{console.error(error);process.exitCode=1});
