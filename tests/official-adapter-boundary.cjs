const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function compile(file,requires={},extra={}){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>{if(!(name in requires))throw Error('Unexpected '+name);return requires[name]},Response,Request,process:{env:{TK_STORY_OWNER_USER_ID:'OWNER'}},...extra});return mod.exports}
const paths=compile('lib/official-story-contract.ts'),policy=compile('lib/generation-channel.ts'),calls=[];let user=null;
const route=compile('app/api/runninghub/official/route.ts',{'@/app/chatgpt-auth':{getChatGPTUser:async()=>user},'@/lib/runninghub-story':{storyPost:async(path,payload)=>{calls.push({path,payload});return{read:true}}},'@/lib/official-story-contract':paths,'@/lib/generation-channel':policy});
const post=(path,payload={})=>route.POST(new Request('https://tk.test/api/runninghub/official',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path,payload})}));
(async()=>{
 assert.equal((await post('/aivideo/styles/list')).status,200,'公开目录无需登录');calls.length=0;
 assert.equal((await post('/aivideo/projects/list')).status,403);assert.equal(calls.length,0);
 user={userId:'OTHER'};assert.equal((await post('/aivideo/projects/create')).status,403);assert.equal(calls.length,0);
 user={userId:'OWNER'};
 for(const path of ['https://evil.test/','/aivideo/../private','/aivideo/llm-providers/list','/aivideo/shot-videos/generate','/aivideo/shot-videos/generate/async','/aivideo/shot-videos/retake','/aivideo/scenes/rerun-videos']){const r=await post(path);assert.equal(r.status,400);assert.equal(calls.length,0,'禁止操作不应触发上游')}
 assert.equal((await post('/aivideo/projects/list',[])).status,400);assert.equal(calls.length,0);
 const r=await post('/aivideo/projects/list',{current:1,size:20});assert.equal(r.status,200);assert.equal(calls[0].path,'/aivideo/projects/list');
 const {copyShotDraft}=compile('lib/shot-draft.ts');
 const copied=copyShotDraft({id:'old',title:'old',prompt:'preserved prompt',duration:12,status:'已完成',taskId:'old-task',taskStartedAt:1,generationModel:'minimax-h3',resultUrl:'old-video',assetBlobKey:'old-blob',soundOptimized:{blobKey:'old-sound'},continuitySource:{sourceTaskId:'older'},acceptedSourceTaskId:'old-task'},'new','new');
 assert.equal(copied.prompt,'preserved prompt');assert.equal(copied.status,'待生成');for(const key of ['taskId','taskStartedAt','resultUrl','assetBlobKey','soundOptimized','continuitySource','acceptedSourceTaskId','generationModel'])assert.equal(copied[key],undefined,'新镜不能继承旧任务或媒体身份');
 console.log('PASS: 公开目录、私有工程账号隔离、固定接口白名单、模型视频阻断、复制镜头身份清理。');
})().catch(error=>{console.error(error);process.exitCode=1});
