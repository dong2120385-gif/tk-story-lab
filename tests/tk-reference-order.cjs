const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
function load(file,imports={},extra={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:n=>imports[n],URL,console,AbortSignal,...extra});return module.exports}
const {orderTKReferences}=load('lib/tk-reference-order.ts'),{withContinuityImage}=load('lib/native-h3-preview.ts');
const asset=(name,role)=>({assetName:name,role,assetImageUrl:'https://refs.test/'+name+'.png'});
const shot={shotAssets:[asset('唐东','CHARACTER'),asset('厂房','SCENE'),asset('彪哥','CHARACTER'),asset('唐101','CHARACTER'),asset('手机','PROP')],shotReferences:[{name:'其他图',url:'https://refs.test/extra.png'},{name:'取消九宫格',url:'https://refs.test/canceled.png'}]};
const input={prompt:'<Subject 1> is Tang Dong, defined by 唐东<Subject 1>.\n<Subject 2> is Biao Ge, defined by 彪哥<Subject 3>.\n<Subject 3> is Tang101, defined by 唐101<Subject 4>.\n<Subject 4> is factory, defined by 厂房<Subject 2>.\n<Subject 5> is phone, defined by 手机<Subject 5>.\n<Subject 2> says: 大哥我这儿有。 <Subject 3> says: 没有。 Source <Picture 4>.',imageUrls:shot.shotAssets.map(a=>a.assetImageUrl).concat('https://refs.test/extra.png')};
const r=orderTKReferences(input,shot);
const collapsed=orderTKReferences({...input,prompt:input.prompt.replace(/\n/g,'')},shot);
assert.match(collapsed.prompt,/<Subject 2> says: 大哥我这儿有/);
assert.match(collapsed.prompt,/<Subject 3> says: 没有/);
assert.deepEqual(Array.from(r.referenceSlots,x=>x.name),['唐东','彪哥','唐101','厂房','手机','其他图']);
assert.equal(r.referenceSlots[5].subject,6);assert.match(r.prompt,/<Subject 2> says: 大哥我这儿有/);assert.match(r.prompt,/<Subject 3> says: 没有/);assert.match(r.prompt,/Source <Picture 3>/);
assert.match(r.prompt,/<Subject 2> is 彪哥 in <Picture 2>/);
assert(r.prompt.indexOf('<Subject 2> is 彪哥 in <Picture 2>')<r.prompt.indexOf('<Subject 2> says:'));
assert.equal(r.referenceSlots[3].role,'SCENE');
assert(!r.prompt.includes('Reference mapping (TK editor order)'));
assert(!r.imageUrls.some(u=>u.includes('canceled')));assert.equal(input.imageUrls[1],shot.shotAssets[1].assetImageUrl);
const final=withContinuityImage(r.prompt);assert.match(final,/<Subject 2> is 彪哥 in <Picture 3>/);assert.match(final,/<Subject 6> is 其他图 in <Picture 7>/);
const extra={...shot,shotAssets:[...shot.shotAssets,asset('护卫','CHARACTER')]};
const next=orderTKReferences(input,extra);assert.deepEqual(Array.from(next.referenceSlots,x=>x.name),['唐东','彪哥','唐101','护卫','厂房','手机','其他图']);assert.equal(next.referenceSlots[6].subject,7);
const plain=orderTKReferences({...input,prompt:'唐东<Subject 1> asks. 彪哥<Subject 3> answers. 唐101<Subject 4> waits. 厂房<Subject 2>.'},shot);assert.match(plain.prompt,/彪哥<Subject 2> answers/);assert.match(plain.prompt,/厂房<Subject 4>/);
// Production regression: smart recognition adds upstream numbers throughout
// retention prose; they must not be interpreted as authored Subject numbers.
const mixed=orderTKReferences({...input,prompt:input.prompt+'\nretention_analysis:<Subject 2> (彪哥<Subject 3>): preserved. <Subject 4> (厂房<Subject 2>): preserved.'},shot);
assert.match(mixed.prompt,/<Subject 2> \(彪哥<Subject 2>\): preserved/);
assert.match(mixed.prompt,/<Subject 4> \(厂房<Subject 4>\): preserved/);
const mixedTail=withContinuityImage(mixed.prompt);
assert.match(mixedTail,/<Subject 2> is 彪哥 in <Picture 3>/);
assert.match(mixedTail,/<Subject 2> \(彪哥<Subject 2>\)/);
assert(!mixedTail.includes('TK_BOUND_'));
// Production 1-4: the last definition is immediately followed by summary and
// retention for all assets, with no newlines after smart recognition/save.
const walletShot={shotAssets:[asset('唐东','CHARACTER'),asset('彪哥','CHARACTER'),asset('厂房','SCENE'),asset('钱包','PROP')]};
const walletPrompt='subject_definitions:<Subject 1> is Tang Dong, defined by 唐东<Subject 1>.<Subject 2> is Biao, defined by 彪哥<Subject 2>.<Subject 3> is factory, defined by 厂房<Subject 3>.<Subject 4> is wallet, defined by 钱包<Subject 4>.summary:Offer.retention_analysis:<Subject 1> (唐东<Subject 1>): preserved.<Subject 2> (彪哥<Subject 2>): preserved.<Subject 3> (厂房<Subject 3>): preserved.<Subject 4> (钱包<Subject 4>): preserved.detailed_description:<Subject 2> retrieves <Subject 4>.overall_soundscape:Leather rustle.non_diegetic_music:None.';
const walletResult=orderTKReferences({prompt:walletPrompt,imageUrls:walletShot.shotAssets.map(a=>a.assetImageUrl)},walletShot);
assert.match(walletResult.prompt,/<Subject 4> is 钱包 in <Picture 4>/);
assert.match(walletResult.prompt,/<Subject 2> retrieves <Subject 4>/);
assert.match(withContinuityImage(walletResult.prompt),/<Subject 4> is 钱包 in <Picture 5>/);
assert.equal((walletResult.prompt.match(/summary:/g)||[]).length,1);
// Explicit reserved Subject 1 survives smart-recognition expansion and tail
// insertion. Shift authored IDs only; upstream mention IDs stay upstream.
const reservedPrompt=walletPrompt.replace(/<Subject (\d+)>/g,(tag,n,offset,text)=>text.slice(0,offset).endsWith('东')||text.slice(0,offset).endsWith('哥')||text.slice(0,offset).endsWith('房')||text.slice(0,offset).endsWith('包')?tag:'<Subject '+(Number(n)+1)+'>');
const reservedInput={prompt:reservedPrompt,imageUrls:walletShot.shotAssets.map(a=>a.assetImageUrl)};
const reserved=orderTKReferences(reservedInput,walletShot,true);
const reservedFinal=withContinuityImage(reserved.prompt);
assert.match(reservedFinal,/<Subject 2> is 唐东 in <Picture 2>/);
assert.match(reservedFinal,/<Subject 3> is 彪哥 in <Picture 3>/);
assert.match(reservedFinal,/<Subject 5> is 钱包 in <Picture 5>/);
assert.match(reservedFinal,/<Subject 3> retrieves <Subject 5>/);
assert.match(reservedFinal,/<Subject 3> \(彪哥<Subject 3>\)/);
assert(!reservedFinal.includes('<Subject 1>'));
const explicitPrompt='subject_definitions:\n<Picture 1> is the prior tail.\n<Subject 2> is Tang Dong in <Picture 2>.\n<Subject 3> is Biao Ge in <Picture 3>.\n<Subject 4> is the factory in <Picture 4>.\n<Subject 5> is the wallet in <Picture 5>.\nsummary:\n[keyframe completion + reference generation] <Subject 3> holds <Subject 5>.\nretention_analysis:\n<Picture 1> is preserved.\ndetailed_description:\n[Shot 1] Begin on <Picture 1>.\noverall_soundscape:\nRain.\nnon_diegetic_music:\nNone.';
const explicitResult=orderTKReferences({prompt:explicitPrompt,imageUrls:[]},walletShot,true);
assert.equal(explicitResult.prompt,explicitPrompt);
assert.equal(explicitResult.continuityPicturesResolved,true);
const collapsedExplicit=orderTKReferences({prompt:explicitPrompt.replace(/\n/g,''),imageUrls:[]},walletShot,true);
assert.match(collapsedExplicit.prompt,/\ndetailed_description:\n/);
assert.match(collapsedExplicit.prompt,/<Subject 5> is the wallet in <Picture 5>/);
assert.deepEqual(Array.from(explicitResult.referenceSlots,r=>r.subject),[2,3,4,5]);
assert.throws(()=>orderTKReferences({prompt:explicitPrompt+'<Subject 1> speaks.',imageUrls:[]},walletShot,true),/未绑定标签/);
assert.throws(()=>orderTKReferences({prompt:explicitPrompt.replace('Picture 5','Picture 9'),imageUrls:[]},walletShot,true));
assert.equal(reserved.imageUrls.join('|'),walletResult.imageUrls.join('|'));
assert.equal(orderTKReferences(reservedInput,walletShot).prompt,walletResult.prompt);
assert.equal(orderTKReferences({prompt:walletPrompt,imageUrls:reservedInput.imageUrls},walletShot,true).prompt,walletResult.prompt);
assert.throws(()=>orderTKReferences({...input,prompt:'<Subject 99> speaks'},shot),/无法核对/);
// Retry only allowlisted read endpoints. Never replay task creation or edits.
(async()=>{for(const [path,status,count] of [['/aivideo/scenes/list',522,2],['/aivideo/shots/list',525,2],['/task/create',522,1],['/aivideo/shots/update',522,1],['/aivideo/scenes/list',403,1]]){let calls=0;const api=load('lib/runninghub-story.ts',{'@/lib/story-auto-session':{getStoryAccessToken:async()=> 'test'},'./asset-image-clears':{filterClearedAssetPictures:(_,d)=>d}},{process:{env:{}},setTimeout:fn=>fn(),fetch:async()=>{calls++;return{status:calls===1?status:200,ok:calls>1,body:{cancel:async()=>{}},json:async()=>calls>1?{code:0,data:[]}:null}}});try{await api.storyPost(path,{})}catch{}assert.equal(calls,count,path)}console.log('PASS: grouped dynamic order, collision remap, actual tail offset, deselected grid exclusion, bounded read-only 522 retry.');})().catch(e=>{console.error(e);process.exitCode=1});

