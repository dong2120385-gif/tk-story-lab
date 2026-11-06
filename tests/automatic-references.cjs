const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function evaluate(source,context={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,console,URL,Blob,File,FormData,Response,...context});return module.exports}
const auto=evaluate(fs.readFileSync('lib/automatic-references.ts','utf8')),durationApi=evaluate(fs.readFileSync('lib/h3-duration.ts','utf8'));
const names=['唐东','虎哥','唐10','唐101','A+B',...Array.from({length:10},(_,i)=>'路人'+i)];
const refs=names.map((name,i)=>({assetType:'CHARACTER',assetName:name,name,mimeType:'image/png',fileName:'model-'+i,downloadUrl:'https://example.test/'+i+'.png'}));
const episode={id:'e',characters:names,scenes:['仓库'],props:['手机'],referenceFiles:[...refs,{assetType:'SCENE',assetName:'仓库',name:'仓库',mimeType:'image/png',fileName:'scene',downloadUrl:'https://example.test/scene.png'},{assetType:'PROP',assetName:'手机',name:'手机',mimeType:'image/png',fileName:'phone',downloadUrl:'https://example.test/phone.png'},{name:'other-shot',mimeType:'image/png',fileName:'wrong',shotId:'other'}],assetImageUrls:{'SCENE:仓库':'https://example.test/scene.png','PROP:手机':'https://example.test/phone.png'},shots:[]};
const shot={id:'s',prompt:'唐东在仓库掏出手机，唐101看向A+B。',duration:10,status:'待生成'};
let assets=auto.resolveShotAssets(episode,shot);
assert.deepEqual(Array.from(assets,x=>x.name),['唐东','唐101','A+B','仓库','手机']);
let plan=auto.buildAutomaticReferencePlan(episode,shot,assets,'minimax-h3');
assert.equal(plan.images.length,5);assert(!plan.references.some(r=>r.fileName==='wrong'||r.assetName==='虎哥'||r.assetName==='唐10'));
const version='a'.repeat(32),dedupEpisode={...episode,referenceFiles:[...refs,{name:'same image',mimeType:'image/png',fileName:'copy',shotId:'s',downloadUrl:'/api/assets?key=copy&v='+version}]};
const dedupAssets=[{type:'CHARACTER',name:'new',imageUrl:'/api/assets?key=original&v='+version}];
assert.equal(auto.buildAutomaticReferencePlan(dedupEpisode,shot,dedupAssets,'minimax-h3').images.length,1);
const crowded={...shot,relatedAssets:names.map(name=>({type:'CHARACTER',name}))};
assets=auto.resolveShotAssets(episode,crowded);
assert.equal(auto.buildAutomaticReferencePlan(episode,crowded,assets,'minimax-h3').images.length,9);
assert.equal(auto.buildAutomaticReferencePlan(episode,crowded,assets,'minimax-h3',true).images.length,8);
assert.equal(auto.buildAutomaticReferencePlan(episode,crowded,assets,'seedance-2.5').images.length,5);
assert.equal(auto.resolveShotAssets(episode,{...crowded,promptEdited:true}).length,5);
const fuzzyEpisode={...episode,characters:['唐东（主形象）','虎哥-西装','Alex Chen'],scenes:['废弃厂房（夜景）'],props:['黑色手机'],referenceFiles:[],assetImageUrls:{}};
const fuzzyAssets=auto.resolveShotAssets(fuzzyEpisode,{...shot,prompt:'唐东在厂房看向虎哥，AlexChen拿出手机。'});
assert.deepEqual(Array.from(fuzzyAssets,x=>x.name),['唐东（主形象）','虎哥-西装','Alex Chen','废弃厂房（夜景）','黑色手机']);
const ambiguous=auto.resolveShotAssets({...fuzzyEpisode,characters:['唐东-雨衣','唐东-西装']},{...shot,prompt:'唐东走进厂房'});
assert(!ambiguous.some(asset=>asset.type==='CHARACTER'),'ambiguous costume alias must not select arbitrary images');
const canonical=auto.resolveShotAssets(fuzzyEpisode,{...shot,relatedAssets:[{type:'SCENE',name:'厂房'}]});
assert.equal(canonical[0].name,'废弃厂房（夜景）');
const deletedEpisode={...episode,referenceFiles:episode.referenceFiles.map(reference=>reference.assetName==='唐东'?{...reference,deleted:true,fileName:'',downloadUrl:undefined}:reference)};
const deletedAssets=auto.resolveShotAssets(deletedEpisode,shot,()=> 'https://example.test/stale.png');
assert.equal(deletedAssets.find(asset=>asset.name==='唐东').imageUrl,'');
assert(!auto.buildAutomaticReferencePlan(deletedEpisode,shot,deletedAssets,'minimax-h3').images.some(image=>image.asset?.name==='唐东'));
const source=fs.readFileSync('app/studio/page.tsx','utf8'),ast=ts.createSourceFile('studio.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),functions=new Map();
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name)functions.set(node.name.text,node.getText(ast));ts.forEachChild(node,visit)}visit(ast);
async function submission(target,continuity,model="minimax-h3",spec="16:9 / 720p"){
 const requests=[],messages=[],commits=[];const ep={...episode,shots:[{id:'previous',prompt:'上一镜',assetBlobKey:'video'},target]};
 const names=['shotAssetsFor','automaticPlanFor','referencesForShot','prepareAutomaticReferences','selectedPrompt','uploadShotReferences','openCurrentShotGenerator','openAutomaticShotGenerator','absoluteSeedanceUrl','seedanceReferencePlan','buildSeedancePrompt','promptBeats','promptBeatFields','cleanPromptFact'];
 const functionsModule=evaluate(names.map(name=>functions.get(name)).join('\n')+'\nmodule.exports={openAutomaticShotGenerator};',{
  ...auto,...durationApi,loadH3ReferenceLimit:async()=>9,setH3ReferenceLimit:()=>{},h3ReferenceLimit:9,ep,p:{id:'p'},visualStyle:'电影超写实',videoSpec:model==='seedance-2.5'?'16:9 / 480p':spec,seedanceDuration:10,videoModel:model,tailFrame:continuity,selectedShot:1,
  preparingReferences:{current:false},submittingVideo:{current:false},location:{origin:'https://site.test'},
  assetName:value=>value.split("｜")[0],referenceBinding:r=>r.assetType?{type:r.assetType,name:r.assetName}:undefined,assetImageFor:()=>'',
  soundJob:{current:null},stopStudioMedia:()=>{},setSaved:value=>messages.push(value),friendlyGenerationError:error=>error.message,
  commit:value=>commits.push(value),loadAssets:()=>[],loadAssetBlob:async()=>new Blob(['video']),
  lastVideoFrame:async()=>new File(['frame'],'tail.png',{type:'image/png'}),
  fetch:async(url,options)=>{const body=url.endsWith('/start')?JSON.parse(options.body):null;requests.push({url,body});if(url.endsWith('/upload'))return Response.json({fileName:'continuity',stableUrl:'/api/assets?key=tail'});if(url.endsWith('/upload-remote')){const input=JSON.parse(options.body);return Response.json({assets:input.references.map((r,i)=>({fileName:'remote-'+i,mimeType:'image/png'}))})}if(url.endsWith('/start'))return Response.json({taskId:'mock-task'});throw Error('Unexpected fetch '+url)}
 });
 await functionsModule.openAutomaticShotGenerator(target);
 assert.equal(commits.length,1,messages.join('\n'));
 const payload=requests.find(r=>r.url.endsWith('/start')).body;
 if(model==='minimax-h3'){assert.equal(payload.duration,durationApi.h3GenerationSeconds(target));assert(payload.files.length<=9);assert(!payload.files.some(r=>r.fileName==='wrong'))}else assert(payload.imageUrls.length<=5);
 return {payload,requests};
}
(async()=>{
 for(const spec of ["16:9 / 720p","9:16 / 720p","16:9 / 1080p","9:16 / 1080p"]){const run=await submission(shot,false,"minimax-h3",spec);assert.equal(run.payload.ratio,spec.split(" / ")[0]);assert.equal(run.payload.resolution,spec.split(" / ")[1]);}
 const timed=await submission({...shot,h3Duration:8},false);assert.equal(timed.payload.duration,8);assert.match(timed.payload.prompt,/本次生成时长】8秒/);
 const small=await submission(shot,false);assert.equal(small.payload.files.length,5);assert(!small.payload.files.some(r=>r.fileName==='model-1'));
 const manual=await submission({...shot,prompt:'唐东看向门口',promptEdited:true,manualAssets:[{type:'SCENE',name:'仓库'},{type:'PROP',name:'手机'}]},false);assert(manual.payload.files.some(file=>file.fileName==='scene'));assert(manual.payload.files.some(file=>file.fileName==='phone'));assert.match(manual.payload.prompt,/本镜手动关联设定/);assert.match(manual.payload.prompt,/场景：仓库/);assert.match(manual.payload.prompt,/道具：手机/);
 const seedance=await submission({...shot,prompt:'唐东看向门口',promptEdited:true,storyboardImageUrl:'https://runninghub.ai/board.png',manualAssets:[{type:'SCENE',name:'仓库'},{type:'PROP',name:'手机'}]},false,'seedance-2.5');assert(seedance.payload.imageUrls.includes('https://example.test/scene.png'));assert(seedance.payload.imageUrls.includes('https://example.test/phone.png'));assert.match(seedance.payload.prompt,/本镜设定约束/);
 const large=await submission(crowded,true);assert.equal(large.payload.files.length,9);assert.equal(large.payload.files[0].fileName,'continuity');assert(!large.requests.some(r=>r.url.endsWith('/upload-remote')),'saved assets must not upload twice');
 console.log('PASS: plot matching without tags, overlapping/regex names, unrelated assets excluded, image deduplication, H3/Seedance budgets, and actual unchanged generator submission including continuity.');
})().catch(error=>{console.error(error);process.exitCode=1});
