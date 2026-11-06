const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,imports){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:n=>imports[n],URL,crypto:require('crypto').webcrypto,console});return module.exports}
const parser=load('lib/native-h3-preview.ts',{});let sent;
const api=load('lib/native-workflow-prepare.ts',{'./tk-reference-order':load('lib/tk-reference-order.ts',{}),'./native-h3-preview':parser,'./native-workflow-ledger':{},'./runninghub-story':{storyPost:async(path,body)=>{
 if(path==='/aivideo/shots/get')return{episodeId:'2',shotAssets:[]};
 if(path==='/aivideo/scenes/list')return[{id:'3'}];
 if(path==='/aivideo/shots/list')return[{id:'1'}];
 if(path==='/aivideo/episodes/studio-data')return{projectId:'4',orientation:'LANDSCAPE'};
 if(path==='/aivideo/assets/preference/get')return{videoModelParams:{ratio:'16:9',resolution:'768p',duration:30}};
 if(path==='/aivideo/shot-videos/preview-prompt'){sent=body;return{appKey:'MINIMAX_H3',prompt:'scene',params:{...body.modelParams,duration:15,imageUrls:[],audioUrls:[],videoUrls:[]}}}
 throw Error(path);
}}});
(async()=>{const p=await api.inspectNativeWorkflow({shotId:'1',appId:'64',bindMentionRefs:true});assert.equal(sent.modelParams.ratio,'16:9');assert.equal(sent.modelParams.resolution,'768p');assert.equal(sent.modelParams.duration,undefined);assert.equal(p.compiled.duration,15);await api.inspectNativeWorkflow({shotId:'1',appId:'64',modelParams:{ratio:'9:16',resolution:'1080p'}});assert.equal(sent.modelParams.ratio,'9:16');assert.equal(sent.modelParams.resolution,'1080p');console.log('PASS: background preview inherits saved ratio/resolution without overriding shot duration or explicit editor choices.');})().catch(e=>{console.error(e);process.exitCode=1});
