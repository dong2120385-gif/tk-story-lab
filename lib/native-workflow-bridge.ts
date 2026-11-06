import {watchWorkflowReturns,mergeWorkflowReturns} from './native-workflow-return-sync';
import {installSerialEntry} from './native-serial-entry';
import {installNativeOfficialAgent} from './native-official-agent';
import {installNativeWhiteLabel} from './native-white-label';
import {installNativeAutoRecognition} from './native-auto-recognition';
import {ensureAgnesSession} from './agnes-session';
import {extractVideoTail} from './video-tail-frame';
import {probeNativeMedia} from './native-media-probe';
import {migrateLegacyProjects} from './legacy-migration-client';
import {composeNativeFilm,saveNativeFilmFile} from './native-film-bridge';
import type {NativeH3Request} from './native-h3-preview';
type PreparationResponse={id:string;source:{id:string;taskId:string;videoUrl:string}|null};
async function json<T=unknown>(response:Response):Promise<T>{const value=await response.json() as T&{error?:string;msg?:string};if(!response.ok)throw new Error(value?.error||value?.msg||'TK 工作流请求失败。');return value}
async function generate(request:NativeH3Request){
 const preparation=await json<PreparationResponse>(await fetch('/api/runninghub/native-workflow',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'prepare',request})}));
 const form=new FormData();form.set('preparationId',preparation.id);
 if(preparation.source){
  const original=await fetch(preparation.source.videoUrl,{credentials:'same-origin',cache:'no-store'});if(!original.ok)throw new Error('上一镜所选原片读取失败，未换用其它参考图。');
  const {file,evidence}=await extractVideoTail(await original.blob(),'previous-selected-last-frame.png');form.set('frame',file);form.set('evidence',JSON.stringify(evidence));
 }
 return json(await fetch('/api/runninghub/native-workflow',{method:'POST',credentials:'same-origin',body:form}));
}
const probes=new Map<string,Promise<unknown>>();
async function observe(result:any){
 if(result?.origin!=='tk-saved-workflow'||result.status!=='SUCCESS'||!result.recordId||result.mediaProbe)return result;
 if(!probes.has(result.recordId))probes.set(result.recordId,(async()=>{const response=await fetch('/api/runninghub/native-workflow?video='+encodeURIComponent(result.recordId),{credentials:'same-origin'});if(!response.ok)throw new Error('返回视频不能读取。');const sourceUrl=result.continuitySource?.firstFrameImageUrl;let reference:Blob|undefined;if(sourceUrl){const source=await fetch(sourceUrl,{credentials:'same-origin'});if(!source.ok)throw new Error('实际输入尾帧无法读取，未省略比较。');reference=await source.blob()}
 const {file,evidence}=await probeNativeMedia(await response.blob(),reference),form=new FormData();form.set('action','probe');form.set('recordId',result.recordId);form.set('frame',file);form.set('evidence',JSON.stringify(evidence));await json(await fetch('/api/runninghub/native-workflow',{method:'POST',credentials:'same-origin',body:form}));return evidence})());
 // Audit large files in the background. A saved video is already ready to display.
 void probes.get(result.recordId)!.then(evidence=>{result.mediaProbe=evidence}).catch(error=>{probes.delete(result.recordId);result.continuityAuditError=error instanceof Error?error.message:'首帧观察失败';console.warn('TK actual output observation failed',result.continuityAuditError)});return result;
}
async function saveEditedShot(sourceId:string,exportRequestId:string,file:File){
 const {file:first,evidence}=await probeNativeMedia(file),query=new URLSearchParams({source:sourceId,exportRequestId,sha256:evidence.videoSha256,duration:String(evidence.durationActual)});
 const record=await json<any>(await fetch('/api/runninghub/native-shot-edit?'+query,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type},body:file}));
 const form=new FormData();form.set('action','probe');form.set('recordId',record.id);form.set('frame',first);form.set('evidence',JSON.stringify(evidence));return json(await fetch('/api/runninghub/native-workflow',{method:'POST',credentials:'same-origin',body:form}));
}
declare global{interface Window{__TKWorkflowGenerate?:(request:NativeH3Request)=>Promise<unknown>;__TKWorkflowObserve?:(result:unknown)=>Promise<unknown>;__TKComposeFilm?:typeof composeNativeFilm;__TKSaveEditedShot?:typeof saveEditedShot;__TKRegisterFilm?:typeof saveNativeFilmFile}}

window.__TKWorkflowGenerate=generate;
window.__TKWorkflowObserve=observe;
window.__TKComposeFilm=composeNativeFilm;
window.__TKSaveEditedShot=saveEditedShot;
window.__TKRegisterFilm=saveNativeFilmFile;
await migrateLegacyProjects().catch(error=>console.warn('TK legacy migration deferred',error));
if(document.cookie.split(';').some(part=>part.trim()==='tk_pavo_connected=1'))void ensureAgnesSession().catch(()=>{});


(window as any).__TKWatchWorkflowReturns=watchWorkflowReturns;
(window as any).__TKMergeWorkflowReturns=mergeWorkflowReturns;

function installUi(){installNativeOfficialAgent();installNativeWhiteLabel();installNativeAutoRecognition();installSerialEntry()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installUi,{once:true});else installUi();
