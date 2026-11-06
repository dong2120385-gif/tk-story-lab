const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const custom='tk-minimax-h3-rh-enhanced-cn',data=new Map(),calls=[];let allowed=true,upstreamFail=false;
const store={get:async key=>data.has(key)?{json:async()=>JSON.parse(data.get(key))}:null,put:async(key,value)=>{data.set(key,value)},delete:async key=>{data.delete(key)}};
const mod={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/native-video-preferences.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>({'cloudflare:workers':{env:{BUCKET:store}},'./rh-enhanced-model':{RH_ENHANCED_MODEL_ID:custom},'./runninghub-story':{storyPost:async(path,body)=>{assert.equal(path,'/aivideo/projects/detail');if(!allowed)throw Error('denied');return{id:body.projectId}}}}[name])});
const handle=mod.exports.nativeVideoPreference,get='/aivideo/assets/preference/get',save='/aivideo/assets/preference/save';
async function upstream(body){calls.push(body);assert.notEqual(body.videoAppId,custom);if(upstreamFail)throw Error('upstream failed');return{videoAppId:'64',characterAppId:'existing-image-model',videoModelParams:{duration:8}}}
(async()=>{
 assert.equal(await handle(save,{projectId:'1',characterAppId:'image'},upstream),null);
 assert.equal(await handle(save,{projectId:'1',videoAppId:'official-v2',characterAppId:'image'},upstream),null);assert.equal(calls.length,0);
 let saved=await handle(save,{projectId:'1',videoAppId:custom,videoModelParams:{duration:12,resolution:'1080p'}},upstream);assert.equal(saved.data.videoAppId,custom);assert.equal(calls[0].videoAppId,'64');assert.equal(calls[0].videoModelParams,undefined);
 let read=await handle(get,{projectId:'1'},upstream);assert.equal(read.data.videoAppId,custom);assert.equal(read.data.videoModelParams.resolution,'1080p');assert.equal(read.data.characterAppId,'existing-image-model');
 await handle(save,{projectId:'1',videoModelParams:{duration:10}},upstream);assert.equal((await handle(get,{projectId:'1'},upstream)).data.videoAppId,custom);
 assert.equal((await handle(get,{projectId:'2'},upstream)).data.videoAppId,'64');
 const old=JSON.stringify([...data]);allowed=false;await assert.rejects(()=>handle(save,{projectId:'1',videoAppId:'64'},upstream));assert.equal(JSON.stringify([...data]),old);allowed=true;
 upstreamFail=true;await assert.rejects(()=>handle(save,{projectId:'1',videoAppId:'64'},upstream));assert.equal(JSON.stringify([...data]),old);upstreamFail=false;
 await handle(save,{projectId:'1',videoAppId:'official-v2',videoModelParams:{duration:8}},upstream);assert.equal(calls.at(-1).videoAppId,'official-v2');assert.equal((await handle(get,{projectId:'1'},upstream)).data.videoAppId,'64');assert.equal(data.size,0);
 assert.equal(await handle(save,{projectId:'1',videoAppId:'unknown'},upstream),null);await assert.rejects(()=>handle(save,{projectId:'../2',videoAppId:custom},upstream));await assert.rejects(()=>handle(save,{projectId:'1',videoAppId:custom,videoModelParams:[]},upstream));
 data.set('tk-private/video-preferences/1.json',JSON.stringify({videoAppId:custom,videoModelParams:{duration:12}}));
 assert.equal(await handle(save,{projectId:'1',stylePresetId:'cinema-real'},upstream),null);assert.equal(JSON.parse(data.get('tk-private/video-preferences/1.json')).videoAppId,custom);
 console.log('PASS: Enhanced selection and parameters survive reload per project; official ids pass through; style-only saves are not intercepted; ownership/upstream failure never marks saved; switching back clears custom selection. No paid calls.');
})().catch(error=>{console.error(error);process.exitCode=1});
