const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),crypto=require('node:crypto').webcrypto;
const settings={TK_FREE_IMAGES:'enabled',TK_CLOUDFLARE_AI_TOKEN:'mock',TK_CLOUDFLARE_ACCOUNT_ID:'account',RUNNINGHUB_STORY_ACCESS_TOKEN:'mock'};
function compile(file,extra={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,Error,URL,Response,File,FormData,Headers,Uint8Array,crypto,atob,process:{env:settings},...extra});return module.exports}
const base=compile('lib/replicate-image.ts'),memory=new Map(),calls=[];let imageUrl='',quota=false,msBlocked=false;
const bytes=new Uint8Array(32);bytes[0]=137;bytes[1]=80;const encoded=Buffer.from(bytes).toString('base64');
const store={get:async key=>memory.has(key)?{json:async()=>JSON.parse(memory.get(key))}:null,put:async(key,value,options)=>{if(options?.onlyIf&&memory.has(key))return null;memory.set(key,value);return {etag:'mock'}}};
const asset=()=>({id:'1',projectId:'9',type:'CHARACTER',name:'唐东',defaultVariantId:'2',description:'青年工人',variants:[{id:'2',description:'灰色工装',imageUrl}]});
const api=compile('lib/native-free-images.ts',{require:name=>{
 if(name==='cloudflare:workers')return {env:{BUCKET:store}};if(name==='./replicate-image')return base;
 if(name==='./runninghub-story')return {storyPost:async(path)=>{if(path==='/aivideo/assets/get')return asset();if(path==='/aivideo/episodes/studio-data')return {projectId:'9',orientation:'PORTRAIT',stylePresetId:'101',storyboardDirectorStyleKey:'xuanyijingsong'};if(path==='/aivideo/styles/list')return [{presets:[{id:'101',prompt:'真人电影写实，皮肤肌理'}]}];throw Error('Unexpected native API '+path)}};throw Error('Unexpected import '+name);
},fetch:async(url,options)=>{
 const target=String(url);calls.push({url:target,options});
 if(target.startsWith('https://api.cloudflare.com/')){assert.equal(options.redirect,'manual');assert.equal(options.body.get('width'),'720');assert.equal(options.body.get('height'),'1280');assert.ok(options.body.get('prompt').includes('皮肤肌理'));return quota?Response.json({success:false,errors:[{message:'daily limit exceeded'}]},{status:429}):Response.json({success:true,result:{image:encoded}})}
 if(target.endsWith('/aivideo/assets/upload-image')){assert.equal(options.body.get('episodeId'),'8');imageUrl='https://native.test/'+calls.length+'.png';return Response.json({code:0,data:{imageUrl}})}
 if(target==='https://api-inference.modelscope.cn/v1/images/generations'){if(msBlocked)return Response.json({errors:{message:'Please bind your Alibaba Cloud account before use.'}},{status:401});const body=JSON.parse(options.body);assert.equal(body.model,'Qwen/Qwen-Image-Edit-2509');assert.ok(body.prompt.includes('改成蓝色'));assert.deepEqual(body.image_url,['https://native.test/reference.png']);return Response.json({task_id:'ms-task'})}
 if(target==='https://api-inference.modelscope.cn/v1/tasks/ms-task')return Response.json({task_status:'SUCCEED',output_images:['https://example.modelscope.cn/image.png']});
 if(target==='https://example.modelscope.cn/image.png')return new Response(bytes);
 throw Error('Unexpected paid/fallback request '+target);
}});
(async()=>{
 const editModels=await api.handleFreeImages('/aivideo/runninghub-models/options',{capability:'IMAGE',usageScope:'SCENE_PROP_EDIT'});assert.equal(editModels.data.length,1);assert.equal(editModels.data[0].id,'tk-modelscope-qwen-edit');
 const first=await api.handleFreeImages('/aivideo/assets/generate-image/async',{appId:'tk-cloudflare-flux-klein',assetId:'1',episodeId:'8'});assert.equal(first.data.phase,'DONE');const count=calls.length;const done=await api.handleFreeImages('/aivideo/runninghub/query',{taskId:first.data.taskId});assert.equal(done.data.status,'SUCCESS');assert.equal(calls.length,count);
 await assert.rejects(()=>api.handleFreeImages('/aivideo/assets/edit-image',{appId:'tk-modelscope-qwen-edit',assetId:'1',episodeId:'8',editPrompt:'改成蓝色'}),/魔搭尚未连接/);assert.equal(calls.length,count);
 settings.TK_MODELSCOPE_TOKEN='mock';const edit=await api.handleFreeImages('/aivideo/assets/edit-image',{appId:'tk-modelscope-qwen-edit',assetId:'1',episodeId:'8',editPrompt:'改成蓝色',referenceImageUrls:['https://native.test/reference.png']});assert.equal(edit.data.phase,'PREPARING');const edited=await api.handleFreeImages('/aivideo/assets/generate-image/status',{generationId:edit.data.generationId});assert.equal(edited.data.phase,'DONE');
 for(const aspectRatio of ['21:9','adaptive','19:32']){const ratioEdit=await api.handleFreeImages('/aivideo/assets/edit-image',{appId:'tk-modelscope-qwen-edit',assetId:'1',episodeId:'8',editPrompt:'改成蓝色',referenceImageUrls:['https://native.test/reference.png'],modelParams:{aspectRatio}});assert.equal(ratioEdit.data.phase,'PREPARING');const requestBody=JSON.parse(calls.at(-1).options.body);assert.equal(requestBody.aspectRatio,undefined);assert.equal(requestBody.size,undefined);assert.ok(requestBody.prompt.includes('皮肤肌理'));}
 msBlocked=true;await assert.rejects(()=>api.handleFreeImages('/aivideo/assets/edit-image',{appId:'tk-modelscope-qwen-edit',assetId:'1',episodeId:'8',editPrompt:'改成蓝色',referenceImageUrls:['https://native.test/reference.png']}),/绑定阿里云账号/);msBlocked=false;
 quota=true;const before=calls.length;await assert.rejects(()=>api.handleFreeImages('/aivideo/assets/generate-image/async',{appId:'tk-cloudflare-flux-klein',assetId:'1',episodeId:'8'}),/429/);assert.equal(calls.length,before+1);assert.ok(!calls.some(c=>/replicate|topaz/.test(c.url)));
 assert.equal(await api.handleFreeImages('/aivideo/shot-videos/generate',{}),null);assert.equal(await api.handleFreeImages('/aivideo/runninghub-models/options',{capability:'VIDEO'}),null);
 console.log('PASS (mock): CF multipart portrait + actual style, native persistence, idempotent polling, MS reference edit, missing-token stop, quota stop, no paid fallback or video change.');
})().catch(error=>{console.error(error);process.exitCode=1});

