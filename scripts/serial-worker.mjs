import fs from 'node:fs/promises';
import path from 'node:path';
import {decodeVideo,imageSignature,technicalInspection,command} from './serial-media.mjs';
export function createSerialWorker({origin,token,accessToken,ffmpeg,ffprobe,stateDir,fetchImpl=fetch,log=()=>{}}){
 const endpoint=new URL('/api/runninghub/serial-generation',origin),headers={Authorization:'Bearer '+token,...(accessToken?{'OAI-Sites-Authorization':'Bearer '+accessToken}:{})};let stopped=false,timer;
 async function json(url,body){const response=await fetchImpl(url,{headers:{...headers,...(body&&! (body instanceof FormData)?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:body instanceof FormData?body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(180000)});const data=await response.json();if(!response.ok)throw Error(data.error||'队列网络错误 '+response.status);return data}
 async function download(url,file){const u=new URL(url,origin);if(u.origin!==new URL(origin).origin)throw Error('队列下载来源不匹配');const r=await fetchImpl(u,{headers,signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('素材读取失败 '+r.status);if(Number(r.headers.get('content-length'))>120*1024*1024)throw Error('原片过大');const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>120*1024*1024)throw Error('原片过大');await fs.writeFile(file,bytes);return file}
 async function work(job){
  if(!/^[a-zA-Z0-9-]+$/.test(job.runId)||!/^\d+$/.test(job.shotId))throw Error('队列任务编号无效');
  const dir=path.join(stateDir,job.runId,job.shotId);await fs.mkdir(dir,{recursive:true});
  if(job.kind==='submit'){
   const form=new FormData();for(const key of ['episodeId','runId','preparationId'])form.set(key,job[key]);
   if(job.source){const file=await download(job.source.video,path.join(dir,'previous.mp4'));const decoded=await decodeVideo(file,{ffmpeg,ffprobe},dir);form.set('frame',new Blob([decoded.png],{type:'image/png'}),'actual-last-frame.png');form.set('evidence',JSON.stringify(decoded.evidence))}
   // No retry loop here. The server stores a submission reservation before create.
   await json(endpoint,form);log('serial_submitted',job.shotId);return;
  }
  if(job.kind==='quality'){
   const file=await download(job.video,path.join(dir,'result.mp4')),decoded=await decodeVideo(file,{ffmpeg,ffprobe},dir);if(decoded.videoHash!==job.expectedHash)throw Error('#91 文件哈希不匹配');
   const media=(kind,index)=>{const u=new URL(endpoint);u.search=new URLSearchParams({episodeId:job.episodeId,runId:job.runId,media:kind,...(index===undefined?{}:{index:String(index)})}).toString();return u.href};
   const refs=[];for(let n=0;n<job.referenceCount;n++)refs.push(await imageSignature(await download(media('reference',n),path.join(dir,'ref-'+n+'.img')),ffmpeg));
   const tail=job.hasTail?await imageSignature(await download(media('tail'),path.join(dir,'input-tail.png')),ffmpeg):undefined;
   const quality={taskId:job.taskId,nodeId:'91',videoHash:decoded.videoHash,decodable:true,width:decoded.width,height:decoded.height,duration:decoded.duration,...technicalInspection(decoded,refs,tail)};
   await fs.writeFile(path.join(dir,'quality.json'),JSON.stringify(quality,null,2));
   await json(endpoint,{action:'quality',episodeId:job.episodeId,runId:job.runId,recordId:job.recordId,quality});log('serial_quality',job.shotId);
  }
 }
 async function tick(){if(stopped)return;try{await command(ffmpeg,['-version']);await command(ffprobe,['-version']);const {jobs}=await json(endpoint.href+'?worker=1');for(const job of jobs||[]){if(stopped)break;try{await work(job)}catch(e){log('serial_job_blocked',job.shotId+': '+e.message)}}}catch(e){log('serial_connection',e.message)}finally{if(!stopped)timer=setTimeout(tick,15000)}}
 return{start:tick,stop(){stopped=true;clearTimeout(timer)}};
}
