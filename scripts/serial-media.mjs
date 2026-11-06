import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const exec=promisify(execFile);
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function command(binary,args){return exec(binary,args,{windowsHide:true,timeout:180000,maxBuffer:64*1024*1024,encoding:'buffer'})}
export async function decodeVideo(file,{ffmpeg,ffprobe},directory){
 const {stdout}=await command(ffprobe,['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=width,height,nb_read_frames,duration,r_frame_rate:frame=best_effort_timestamp_time,pkt_duration_time,duration_time','-show_frames','-of','json',file]);
 const data=JSON.parse(stdout.toString()),s=data.streams?.[0],frames=data.frames||[];
 if(!s||!frames.length||Number(s.nb_read_frames)!==frames.length)throw Error('视频帧数不可核对');
 const width=Number(s.width),height=Number(s.height),last=frames.at(-1),start=Number(frames[0].best_effort_timestamp_time),timestamp=Number(last.best_effort_timestamp_time),duration=timestamp+Number(last.duration_time||last.pkt_duration_time||0)-start;
 if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(timestamp))throw Error('视频时间戳无效');
 const tail=path.join(directory,'tail.png');
 await command(ffmpeg,['-v','error','-xerror','-i',file,'-map','0:v:0','-vf',`select=eq(n\\,${frames.length-1})`,'-frames:v','1','-vsync','0','-y',tail]);
 const raw=(await command(ffmpeg,['-v','error','-xerror','-i',file,'-map','0:v:0','-vf','scale=32:32:flags=area,format=gray','-vsync','0','-f','rawvideo','pipe:1'])).stdout;
 if(raw.length!==frames.length*1024)throw Error('完整逐帧解码失败');
 const videoHash=digest(await fs.readFile(file)),png=await fs.readFile(tail);
 return{raw,tail,png,width,height,duration,videoHash,evidence:{sourceVideoSha256:videoHash,firstFrameSha256:digest(png),sourceVideoFrames:frames.length,lastFrameIndexZeroBased:frames.length-1,timestamp,width,height}};
}
export async function imageSignature(file,ffmpeg){return (await command(ffmpeg,['-v','error','-i',file,'-vf','scale=32:32:flags=area,format=gray','-frames:v','1','-f','rawvideo','pipe:1'])).stdout}
export function difference(a,b){if(a.length!==1024||b.length!==1024)throw Error('图像签名尺寸无效');let sum=0;for(let i=0;i<1024;i++)sum+=Math.abs(a[i]-b[i]);return sum/1024}
export function technicalInspection(decoded,referenceSignatures=[],tailSignature){
 const count=decoded.raw.length/1024;let dark=0,maxDark=0,referenceRun=0,maxReferenceRun=0;
 for(let f=0;f<count;f++){
  const frame=decoded.raw.subarray(f*1024,(f+1)*1024),mean=frame.reduce((a,b)=>a+b,0)/1024;
  dark=mean<4?dark+1:0;maxDark=Math.max(maxDark,dark);
  const hit=f>1&&referenceSignatures.some(ref=>difference(frame,ref)<7);
  referenceRun=hit?referenceRun+1:0;maxReferenceRun=Math.max(maxReferenceRun,referenceRun);
 }
 const secondsPerFrame=decoded.duration/count,tailDifference=tailSignature?difference(decoded.raw.subarray(0,1024),tailSignature):0;
 return{blackFrames:maxDark*secondsPerFrame>=0.25,referenceIntrusion:maxReferenceRun*secondsPerFrame>=0.2?'fail':'pass',continuity:tailDifference>28?'fail':'pass',content:'unknown',metrics:{maxBlackSeconds:maxDark*secondsPerFrame,maxReferenceMatchSeconds:maxReferenceRun*secondsPerFrame,tailMeanAbsoluteDifference:tailDifference,scope:'technical-heuristics; not semantic or voice review'}};
}
