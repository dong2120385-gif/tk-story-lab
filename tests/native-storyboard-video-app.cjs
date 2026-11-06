const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const custom='tk-minimax-h3-rh-enhanced-cn',data=new Map(),calls=[];
const store={get:async key=>data.has(key)?{json:async()=>JSON.parse(data.get(key))}:null,put:async(key,value)=>data.set(key,value),delete:async key=>data.delete(key)};
const mod={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/native-storyboard-video-app.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>({'cloudflare:workers':{env:{BUCKET:store}},'./rh-enhanced-model':{RH_ENHANCED_MODEL_ID:custom}}[name])});
(async()=>{
 const upstream=async body=>{calls.push(body);assert.equal(body.appId,'64');return{id:body.episodeId,storyboardVideoAppId:'64'}};
 await mod.exports.saveNativeStoryboardVideoApp({episodeId:'123',appId:custom},upstream);
 assert.equal((await mod.exports.restoreNativeStoryboardVideoApp({id:'123',storyboardVideoAppId:'64'})).storyboardVideoAppId,custom);
 assert.equal((await mod.exports.restoreNativeStoryboardVideoApp({id:'456',storyboardVideoAppId:'64'})).storyboardVideoAppId,'64');
 await mod.exports.saveNativeStoryboardVideoApp({episodeId:'123',appId:'64'},upstream);
 assert.equal((await mod.exports.restoreNativeStoryboardVideoApp({id:'123',storyboardVideoAppId:'64'})).storyboardVideoAppId,'64');
 await assert.rejects(()=>mod.exports.saveNativeStoryboardVideoApp({episodeId:'../1',appId:custom},upstream));
 await assert.rejects(()=>mod.exports.saveNativeStoryboardVideoApp({episodeId:'123',appId:'bad'},upstream));
 console.log('PASS: TK model selection is mapped to official compiler id, restored per episode, and cleared when switching back.');
})().catch(error=>{console.error(error);process.exitCode=1});
