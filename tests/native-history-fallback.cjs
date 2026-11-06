const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync('lib/native-history-adapter.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,moduleObject={exports:{}};
const native=[{id:'tk-workflow:one',episodeId:'ep',shotId:'shot',status:'DONE',selected:true,material:false,createdAt:'2026-10-24T00:00:00Z',videoUrl:'https://tk.example/video.mp4'}];
vm.runInNewContext(source,{module:moduleObject,exports:moduleObject.exports,URL,crypto:require('node:crypto').webcrypto,require:name=>({
 './runninghub-story':{storyPost:async()=>{throw Error('official unavailable')}},
 './native-workflow-ledger':{listNativeVideos:async()=>native,nativeVideoView:value=>({...value,origin:'tk-saved-workflow'})},
 './native-workflow-prepare':{},'./native-workflow-status':{},'./rh-enhanced-video':{}
}[name])});
(async()=>{const result=await moduleObject.exports.handleNativeHistory('/aivideo/shot-videos/episode-list',{episodeId:'ep'});assert.equal(result.handled,true);assert.equal(result.data.shotVideos.length,1);assert.equal(result.data.shotVideos[0].id,'tk-workflow:one');assert.equal(result.data.officialHistoryUnavailable,true);console.log('PASS: saved TK video history stays available when the official history endpoint fails.');})().catch(error=>{console.error(error);process.exitCode=1});
