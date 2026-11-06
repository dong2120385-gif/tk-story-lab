const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const source=fs.readFileSync('app/studio/page.tsx','utf8'),ast=ts.createSourceFile('studio.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),fns=new Map();
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name)fns.set(node.name.text,node.getText(ast));ts.forEachChild(node,visit)}visit(ast);
const audios=[],messages=[],commits=[],state={voiceAudio:{current:null},voicePreviewId:{current:''},previewVideo:{current:{pauses:0,pause(){this.pauses++}}},ep:{voiceAssignments:{}},voiceRole:'唐东',voiceDraft:'voice',setPlayingVoice:value=>state.playing=value,setSaved:value=>messages.push(value),setVoiceRole:value=>state.role=value,commit:value=>commits.push(value)};
class AudioMock{
 constructor(src){this.src=src;this.pauses=0;this.loads=0;this.paused=true;audios.push(this)}
 play(){this.paused=false;return new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject})}
 pause(){this.paused=true;this.pauses++}removeAttribute(key){if(key==='src')this.src=''}load(){this.loads++}
}
const names=['stopVoicePreview','stopStudioMedia','previewVoice','saveVoiceSelection','promptBeatFields','cleanPromptFact','promptBeats','buildH3Soundscape'];
const moduleObj={exports:{}};vm.runInNewContext(ts.transpileModule(names.map(n=>fns.get(n)).join('\n')+'\nmodule.exports={'+names.join(',')+'}',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:moduleObj,exports:moduleObj.exports,Audio:AudioMock,console,...state});const api=moduleObj.exports;
(async()=>{
 // Confirming a voice selection releases the detached Audio, including pending play().
 const first=api.previewVoice({id:'one',name:'one'});const old=audios[0];assert.equal(state.voiceAudio.current,old);assert(state.previewVideo.current.pauses>0);
 api.saveVoiceSelection();assert.equal(state.voiceAudio.current,null);assert.equal(old.src,'');assert(old.paused);assert.equal(old.onended,null);assert.equal(commits.length,1);
 old.resolve();await first;assert(!messages.some(message=>message==='正在试听：one'));
 // An earlier pending preview must not clear a newer preview when it rejects later.
 const a=api.previewVoice({id:'two',name:'two'}),second=audios[1];const b=api.previewVoice({id:'three',name:'three'}),third=audios[2];second.reject(Error('old load aborted'));await a;assert.equal(state.voiceAudio.current,third);third.resolve();await b;assert.equal(state.voicePreviewId.current,'three');
 api.stopStudioMedia();assert.equal(state.voiceAudio.current,null);assert(third.paused);assert.equal(third.src,'');
 const quiet=api.buildH3Soundscape('【画面】唐东看向门口',10);assert.match(quiet,/near-silence/);assert(!quiet.includes('breathing'));
 const written=api.buildH3Soundscape('0-5秒：【对白】唐东：“走。”【声音】一次敲门声\n5-10秒：【画面】关门',10);assert.match(written,/sole audio execution timeline/);assert(!written.includes('一次敲门声'),'soundscape must not duplicate the execution timeline');assert.match(written,/each once/);assert.match(written,/Previous-shot text.*visual references only/);
 // Lifecycle changes and video playback call the same actual cleanup path.
 assert.match(source,/return\(\)=>\{video\?\.pause\(\);stopVoicePreview\(\)\}.*activeShot\?\.id.*activeShot\?\.resultUrl/);
 assert.match(source,/onPlay=\{stopVoicePreview\}/);assert.match(fns.get('openAutomaticShotGenerator'),/stopStudioMedia\(\)/);
 console.log('PASS: confirming/cancelling preview, pending play races, video/shot cleanup, and source-bound fresh H3 sound timelines.');
})().catch(error=>{console.error(error);process.exitCode=1});
