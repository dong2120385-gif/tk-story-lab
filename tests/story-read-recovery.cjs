const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
function load(file,imports,extra={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:n=>imports[n],URL,Error,TypeError,AbortSignal,console:{warn(){}},setTimeout:fn=>fn(),process:{env:{}},...extra});return module.exports}
const response=(status,code=0)=>({status,ok:status===200,headers:new Headers(),body:{cancel:async()=>{}},json:async()=>({code,data:['ok']})});
async function scenario(path,steps,expected,error){let count=0;const api=load('lib/runninghub-story.ts',{'@/lib/story-auto-session':{getStoryAccessToken:async()=> 'secret-not-logged'},'./asset-image-clears':{filterClearedAssetPictures:(_,d)=>d}},{fetch:async()=>{const value=steps[Math.min(count++,steps.length-1)];if(value instanceof Error)throw value;return value;}});if(error)await assert.rejects(()=>api.storyPost(path,{}),error);else assert.deepEqual(Array.from(await api.storyPost(path,{})),['ok']);assert.equal(count,expected);}
(async()=>{
 await scenario('/aivideo/scenes/list',[response(554),response(554),response(200)],3);
 await scenario('/aivideo/scenes/list',[response(554)],3,/scenes\/list.*HTTP 554.*3次/);
 await scenario('/aivideo/shots/list',[new TypeError('network'),response(200)],2);
 await scenario('/aivideo/scenes/list',[response(403)],1,/HTTP 403/);
 await scenario('/aivideo/scenes/list',[response(200,401)],1,/HTTP 200/);
 await scenario('/task/create',[response(554)],1,/HTTP 554/);
 await scenario('/aivideo/shots/update',[new TypeError('network')],1,/未重放写入/);
 let active=0,max=0;
 const api=load('lib/native-workflow-prepare.ts',{'./runninghub-story':{storyPost:async(path,body)=>{
  if(path.endsWith('scenes/list'))return Array.from({length:15},(_,i)=>({id:String(15-i),sortOrder:15-i}));
  active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,Number(body.id)%3));active--;
  return [{id:body.id+'2',sortOrder:2},{id:body.id+'1',sortOrder:1}];
 }},'./native-h3-preview':{},'./native-workflow-ledger':{},'./tk-reference-order':{}});
 const shots=await api.nativeOrderedShots('123');assert(max<=3);assert.equal(shots.length,30);assert.equal(shots[0].id,'11');assert.equal(shots[29].id,'152');
 console.log('PASS: 554 recovery/exhaustion, network recovery, no auth/business/write retry, 15 scenes ordered with <=3 concurrent reads.');
})().catch(e=>{console.error(e);process.exitCode=1});
