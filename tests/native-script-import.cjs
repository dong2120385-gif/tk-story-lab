const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
let upstreamResponse={status:200,body:{code:0,data:{jobId:'mock-script-job'}}};
function load(file,imports={}){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:n=>{if(!(n in imports))throw Error('Unexpected dependency '+n);return imports[n]},Request,Response,Headers,URL,TextDecoder,fetch:async(url,options)=>{assert.equal(url,'https://story.runninghub.ai/aivideo/quick/run');calls.push({path:'/aivideo/quick/run',payload:JSON.parse(options.body)});return Response.json(upstreamResponse.body,{status:upstreamResponse.status})},process:{env:{RUNNINGHUB_STORY_ACCESS_TOKEN:'mock-token'}}});return mod.exports}
const compile=load('lib/native-script-import.ts'),calls=[];
const route=load('app/api/runninghub/native/[...path]/route.ts',{
 '@/lib/native-session':{requireNativeOwner:async()=>{},getNativeSession:async()=>({})},
 '@/lib/native-transport-policy':{nativeOperation:(path)=>path==='/aivideo/quick/run'?'script-import':'video-workflow'},
 '@/lib/native-history-adapter':{},'@/lib/native-workflow-model':{},'@/lib/native-film-sources':{},'@/lib/native-agent-message':{},
 '@/lib/native-script-import':compile,
 '@/lib/native-replicate-images':{handleReplicateAsset:async()=>null},
 '@/lib/native-free-images':{handleFreeImages:async()=>null},
 '@/lib/runninghub-story':{storyPost:async(path,payload)=>{calls.push({path,payload});return {jobId:'mock-script-job'}}},
});
const script='场次一：厂房\n唐东：那是我三个月的命。\n系统：普通死士十名。';
const payload={mode:'script',script,scriptFileName:'03_优化剧本.txt',aspectRatio:'9:16',projectScope:'PERSONAL',contentLanguage:'zh',inputSource:'UPLOAD',videoSetting:{videoAppId:'64',aspectRatio:'9:16',resolution:'720p',stylePresetId:'real-style',directorStyleKey:'real-director'}};
const request=(body,path='/aivideo/quick/run')=>route.POST(new Request('https://tk.test/api/runninghub/native'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{params:Promise.resolve({path:path.slice(1).split('/')})});
(async()=>{
 const response=await request(payload);assert.equal(response.status,200);assert.equal((await response.json()).data.jobId,'mock-script-job');assert.equal(calls.length,1);assert.equal(calls[0].path,'/aivideo/quick/run');assert.equal(calls[0].payload.script,script);assert.equal(calls[0].payload.aspectRatio,'9:16');assert.equal(calls[0].payload.videoSetting.directorStyleKey,'real-director');assert.deepEqual(calls[0].payload,payload);const upstreamPreset={...payload,videoSetting:{videoAppId:'other-upstream-id',aspectRatio:'9:16',resolution:'2K',stylePresetId:123,upstreamOption:'keep'}};assert.equal(compile.nativeScriptImport(upstreamPreset),upstreamPreset);assert.equal('videoSetting' in compile.nativeScriptImport({mode:'script',script}),false);assert.equal(compile.nativeCreationHome(new Request('https://tk.test/api/runninghub/native/aivideo/runninghub-models/options',{headers:{referer:'https://tk.test/rh-native/zh-cn/ai-comic'}})),true);assert.equal(compile.nativeCreationHome(new Request('https://tk.test/api/runninghub/native/aivideo/runninghub-models/options',{headers:{referer:'https://tk.test/rh-native/zh-cn/ai-comic/studio'}})),false);
 for(const invalid of [{...payload,mode:'video'},{...payload,script:''}]){calls.length=0;assert.equal((await request(invalid)).status,400);assert.equal(calls.length,0)}
 calls.length=0;assert.equal((await request(payload,'/aivideo/shot-videos/generate')).status,409);assert.equal(calls.length,0);
 upstreamResponse={status:400,body:{code:40001,msg:'视频预设分辨率无效',data:null}};
 const errorResponse=await request(payload);assert.equal(errorResponse.status,400);assert.equal((await errorResponse.json()).msg,'视频预设分辨率无效');
 const idea=compile.nativeScriptImport({mode:'agent',idea:'一个穷工人养十个小弟的故事',inputSource:'IDEA',aspectRatio:'16:9'});assert.equal(idea.mode,'agent');assert.equal(idea.idea,'一个穷工人养十个小弟的故事');
 console.log('PASS: uploaded script reaches the parse job unchanged; upstream presets are preserved without local defaults; actual video submission remains separate. Mock only, no charged generation.');
})().catch(e=>{console.error(e);process.exitCode=1});

