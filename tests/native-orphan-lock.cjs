const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),{webcrypto}=require('node:crypto');
const memory=new Map();let version=0,race=false;
const bucket={get:async k=>{const v=memory.get(k);return v?{httpEtag:'"'+v.version+'"',json:async()=>JSON.parse(v.body)}:null},put:async(k,body,o)=>{const previous=memory.get(k),condition=o?.onlyIf;if(condition?.get('If-None-Match')==='*'&&previous)return null;if(condition?.get('If-Match')&&(race||condition.get('If-Match')!=='"'+previous?.version+'"'))return null;memory.set(k,{body,version:++version});return{key:k}},delete:async k=>memory.delete(k),list:async({prefix})=>({objects:[...memory.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false})};
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/native-workflow-ledger.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>n==='cloudflare:workers'?{env:{BUCKET:bucket}}:{RH_ENHANCED_MODEL_ID:'enhanced'},Headers,Date,crypto:webcrypto});
const api=m.exports,root='tk-private/native-videos/',old=new Date(Date.now()-300000).toISOString(),fresh=new Date().toISOString();
async function gate(shot,id,createdAt=old){await bucket.put(root+'10/pending/'+shot+'.json',JSON.stringify({id,createdAt}))}
async function record(shot,id,status){await bucket.put(root+'10/records/'+id+'.json',JSON.stringify({id,episodeId:'10',shotId:shot,shotIndex:0,status,createdAt:old,updatedAt:old,promptSnapshot:{}}));await bucket.put(root+'index/'+id+'.json',JSON.stringify({episodeId:'10'}))}
(async()=>{
for(const [shot,taskId,reason,release] of [['26',undefined,'NOT_ENOUGH_BALANCE',true],['27','123','NOT_ENOUGH_BALANCE',false],['28',undefined,'timeout',false]]){
 const id='tk-workflow:balance-'+shot;
 await record(shot,id,'UNKNOWN');await gate(shot,id);
 const oldRecord=await api.findNativeVideo(id);
 await api.saveNativeVideo({...oldRecord,deleted:true,taskId,submissionStage:'CREATE_REQUESTED',submissionError:reason});
 const checked=await api.findNativeVideo(id);
 assert.equal(checked.status,release?'FAILED':'UNKNOWN');
 assert.equal(Boolean(await api.nativePendingLock('10',shot)),!release);
}
await gate('20','tk-workflow:orphan');await gate('21','tk-workflow:fresh',fresh);await gate('22','tk-workflow:submitting');await record('22','tk-workflow:submitting','SUBMITTING');await gate('23','tk-workflow:unknown');await record('23','tk-workflow:unknown','UNKNOWN');await gate('24','tk-workflow:foreign');await bucket.put(root+'index/tk-workflow:foreign.json',JSON.stringify({episodeId:'other'}));
assert.equal(await api.recoverNativeOrphanLocks('10'),1);assert.equal(await api.nativePendingLock('10','20'),null);const recovered=await api.findNativeVideo('tk-workflow:orphan');assert.equal(recovered.status,'FAILED');assert.equal(recovered.submissionStage,'LOCAL_CLAIM_INTERRUPTED');assert.equal(recovered.taskId,undefined);assert.equal(api.nativeVideoView(recovered).generatingTask,null);
for(const shot of ['21','22','23','24'])assert.ok(await api.nativePendingLock('10',shot));
await gate('25','tk-workflow:raced');race=true;assert.equal(await api.recoverNativeOrphanLocks('10'),0);assert.equal(await api.findNativeVideo('tk-workflow:raced'),null);assert.ok(await api.nativePendingLock('10','25'));race=false;
const r={id:'tk-workflow:next',episodeId:'10',shotId:'20',shotIndex:0,status:'SUBMITTING',createdAt:fresh,updatedAt:fresh,promptSnapshot:{}};await api.claimNativeShot('10','20',r);assert.equal((await api.nativePendingLock('10','20')).id,r.id);await assert.rejects(()=>api.claimNativeShot('10','20',{...r,id:'tk-workflow:duplicate'}),/未重复提交/);
console.log('PASS: aged pre-record orphan recovered with ETag claim and durable failure receipt; recent, live, unknown, foreign and concurrent gates retained; normal duplicate protection preserved. No provider calls.');
})().catch(e=>{console.error(e);process.exitCode=1});
