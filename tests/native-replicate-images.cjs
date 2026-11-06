const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),crypto=require('node:crypto').webcrypto;
function compile(file,context={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,Error,URL,Response,File,FormData,Headers,crypto,process:{env:{TK_REPLICATE_IMAGES:'enabled',RUNNINGHUB_STORY_ACCESS_TOKEN:'mock'}},...context});return module.exports}
const base=compile('lib/replicate-image.ts'),memory=new Map(),predictions=[],uploads=[];let imageUrl='',quotaFailure=false;
const bucket={get:async key=>memory.has(key)?{json:async()=>JSON.parse(memory.get(key))}:null,put:async(key,value,options)=>{if(options?.onlyIf&&memory.has(key))return null;memory.set(key,value);return {etag:'mock'}}};
const asset=()=>({id:'1',projectId:'9',type:'CHARACTER',name:'唐东',defaultVariantId:'2',description:'工人',variants:[{id:'2',description:'灰工装',imageUrl}]});
const api=compile('lib/native-replicate-images.ts',{require:name=>{
 if(name==='cloudflare:workers')return {env:{BUCKET:bucket}};
 if(name==='./runninghub-story')return {storyPost:async(path,body)=>{
  if(path==='/aivideo/assets/get')return asset();if(path==='/aivideo/episodes/studio-data')return {projectId:'9',orientation:'PORTRAIT',stylePresetId:'101',storyboardDirectorStyleKey:'xuanyijingsong'};
  if(path==='/aivideo/styles/list')return [{presets:[{id:'101',prompt:'真人电影写实，真实皮肤肌理'}]}];throw Error('Unexpected upstream operation '+path);
 }};
 if(name==='./replicate-image')return {...base,replicateRequest:async(path,body)=>{
  predictions.push({path,body});if(path.includes('topazlabs')&&quotaFailure)throw Error('Replicate 免费额度已用尽（402），已停止');
  if(body)return {id:path.includes('topazlabs')?'upscale':'generate'};return {status:'succeeded',output:'https://mock.replicate.delivery/image.png'};
 }};throw Error('Unexpected import '+name);
},fetch:async(url,options)=>{
 if(url==='https://mock.replicate.delivery/image.png'){assert.equal(options.redirect,'manual');const bytes=new Uint8Array(32);bytes[0]=137;bytes[1]=80;return new Response(bytes)}
 assert.equal(url,'https://story.runninghub.ai/aivideo/assets/upload-image');assert.equal(options.body.get('assetId'),'1');assert.equal(options.body.get('variantId'),'2');assert.equal(options.body.get('episodeId'),'8');uploads.push(options.body);imageUrl='https://native.test/'+uploads.length+'.png';return Response.json({code:0,data:{imageUrl}});
}});
(async()=>{
 const first=await api.handleReplicateAsset('/aivideo/assets/generate-image/async',{appId:'tk-replicate-imagen-4',assetId:'1',variantId:'2',episodeId:'8',characterImageMode:'TURNAROUND'});const id=first.data.generationId;assert.equal(first.data.phase,'PREPARING');
 const second=await api.handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:id});assert.equal(second.data.phase,'UPSCALING');assert.equal(uploads.length,1);const topaz=predictions.find(item=>item.path.includes('topazlabs'));assert.equal(topaz.body.input.upscale_factor,'2x');assert.equal(topaz.body.input.face_enhancement,false);
 const third=await api.handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:id});assert.equal(third.data.phase,'DONE');assert.equal(third.data.outputUrl,'https://native.test/2.png');assert.equal(uploads.length,2);
 const count=predictions.length;await api.handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:id});assert.equal(predictions.length,count);
 quotaFailure=true;const next=await api.handleReplicateAsset('/aivideo/assets/generate-image/async',{appId:'tk-replicate-imagen-4',assetId:'1',episodeId:'8',disableAutoReference:true});const failed=await api.handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:next.data.generationId});assert.equal(failed.data.phase,'FAILED');assert.ok(failed.data.errorMessage.includes('原图已保存'));assert.ok(failed.data.errorMessage.includes('402'),failed.data.errorMessage);const stopped=predictions.length;await api.handleReplicateAsset('/aivideo/assets/generate-image/status',{generationId:next.data.generationId});assert.equal(predictions.length,stopped);
 quotaFailure=false;const edited=await api.handleReplicateAsset('/aivideo/assets/edit-image',{appId:'tk-replicate-kontext-pro',assetId:'1',episodeId:'8',editPrompt:'只把夹克改成蓝色',referenceImageUrls:['https://native.test/1.png']});
 assert.ok(edited.data.taskId.startsWith('tk-replicate:'));const editRequest=predictions.at(-1);assert.ok(editRequest.path.includes('flux-kontext-pro'));assert.ok(editRequest.body.input.prompt.includes('只把夹克改成蓝色'));assert.equal(editRequest.body.input.input_image,'https://native.test/1.png');
 const running=await api.handleReplicateAsset('/aivideo/runninghub/query',{taskId:edited.data.taskId});assert.equal(running.data.status,'RUNNING');
 const done=await api.handleReplicateAsset('/aivideo/runninghub/query',{taskId:edited.data.taskId});assert.equal(done.data.status,'SUCCESS');assert.ok(done.data.results[0].fileUrl);const calls=predictions.length;await api.handleReplicateAsset('/aivideo/runninghub/query',{taskId:edited.data.taskId});assert.equal(predictions.length,calls);
 const options=await api.handleReplicateAsset('/aivideo/runninghub-models/options',{capability:'IMAGE',usageScope:'SCENE_PROP'});assert.ok(options.data.every(model=>model.skuId===null));
 assert.equal(await api.handleReplicateAsset('/aivideo/shot-videos/generate',{}),null);
 console.log('PASS: Imagen then Topaz 2x, original and enhanced image persistence, no repeated prediction on polling, quota failure preserves original and stops; video route untouched. Mock only.');
})().catch(error=>{console.error(error);process.exitCode=1});


