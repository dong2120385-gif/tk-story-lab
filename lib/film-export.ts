export type FilmPart={id:string;blob:Blob;inPoint?:number;outPoint?:number};
export type FilmExportProgress={percent:number;message:string};
function bytes(value:AllowSharedBufferSource|undefined){if(!value)return "";const data=ArrayBuffer.isView(value)?new Uint8Array(value.buffer,value.byteOffset,value.byteLength):new Uint8Array(value);return Array.from(data).join(",")}
function configKey(config:VideoDecoderConfig){const{description,...rest}=config;return JSON.stringify({...rest,description:bytes(description)})}

export async function exportFilm(parts:FilmPart[],options:{signal?:AbortSignal;onProgress?:(value:FilmExportProgress)=>void}={}){
 if(!parts.length)throw new Error("没有可合成的镜头");
 if(parts.reduce((sum,part)=>sum+part.blob.size,0)>600*1024*1024)throw new Error("本次本地导出素材超过 600MB，请分段导出");
 const m=await import("mediabunny"),inputs:import("mediabunny").Input[]=[],clips:Array<{id:string;input:import("mediabunny").Input;video:import("mediabunny").InputVideoTrack;audio:import("mediabunny").InputAudioTrack|null;config:VideoDecoderConfig;origin:number;duration:number;start:number;end:number;offset:number}>=[];
 let output:import("mediabunny").Output|undefined,total=0;
 const check=()=>options.signal?.throwIfAborted(),progress=(percent:number,message:string)=>{check();options.onProgress?.({percent,message})};
 const abort=()=>{void output?.cancel().catch(()=>{})};options.signal?.addEventListener("abort",abort,{once:true});
 try{
  for(const part of parts){
   check();const input=new m.Input({source:new m.BlobSource(part.blob),formats:m.ALL_FORMATS});inputs.push(input);
   const video=await input.getPrimaryVideoTrack();if(!video)throw new Error(`${part.id} 没有视频轨道`);
   const config=await video.getDecoderConfig();if(!config)throw new Error(`${part.id} 视频编码信息无效`);
   const origin=await video.getFirstTimestamp(),duration=await input.computeDuration([video])-origin,start=Math.max(0,part.inPoint||0),end=Math.min(duration,part.outPoint??duration);
   if(!(end>start))throw new Error(`${part.id} 的裁切区间无效`);
   clips.push({id:part.id,input,video,audio:await input.getPrimaryAudioTrack(),config,origin,duration,start,end,offset:total});total+=end-start;
  }
  if(total>600)throw new Error("本地单次导出最多 10 分钟，请分集或分段导出");
  const first=clips[0],copy=clips.every(clip=>clip.start===0&&Math.abs(clip.end-clip.duration)<0.00001&&configKey(clip.config)===configKey(first.config)&&clip.video.rotation===first.video.rotation);
  const width=first.video.displayWidth,height=first.video.displayHeight;
  if(!copy&&!await m.canEncodeVideo("avc",{width,height}))throw new Error("当前浏览器不能编码裁切后的 MP4，请使用新版 Chrome / Edge");
  if(!await m.canEncodeAudio("aac",{sampleRate:48000,numberOfChannels:2}))throw new Error("当前浏览器无法导出 AAC 原声音轨");
  const target=new m.BufferTarget();output=new m.Output({format:new m.Mp4OutputFormat({fastStart:"in-memory"}),target});
  const videoCopy=copy?new m.EncodedVideoPacketSource(first.video.codec!):null,videoEncode=copy?null:new m.VideoSampleSource({codec:"avc",bitrate:8_000_000}),audioSource=new m.AudioBufferSource({codec:"aac",bitrate:192000});
  output.addVideoTrack(videoCopy||videoEncode!,copy?{rotation:first.video.rotation}:undefined);output.addAudioTrack(audioSource);
  await output.start();let initialized=false;
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const context=canvas.getContext("2d",{alpha:false});if(!context)throw new Error("浏览器画布不可用");
  for(const clip of clips){
   check();progress(5+clip.offset/total*88,`正在合成 ${clip.id}（${copy?"保留原片画面编码":"统一裁切画面"}）`);
   await Promise.all([
    (async()=>{
     if(videoCopy){for await(const packet of new m.EncodedPacketSink(clip.video).packets()){check();await videoCopy.add(packet.clone({timestamp:packet.timestamp-clip.origin+clip.offset}),initialized?undefined:{decoderConfig:first.config});initialized=true}}
     else{
      const from=clip.origin+clip.start,to=clip.origin+clip.end;
      for await(const frame of new m.VideoSampleSink(clip.video).samples()){
       try{check();const end=frame.timestamp+(frame.duration||1/24);if(end<=from)continue;if(frame.timestamp>=to)break;
        const scale=Math.min(width/frame.displayWidth,height/frame.displayHeight),w=frame.displayWidth*scale,h=frame.displayHeight*scale;context.fillStyle="#000";context.fillRect(0,0,width,height);frame.draw(context,(width-w)/2,(height-h)/2,w,h);
        const mapped=new m.VideoSample(canvas,{timestamp:clip.offset+Math.max(0,frame.timestamp-from),duration:Math.min(to,end)-Math.max(from,frame.timestamp)});try{await videoEncode!.add(mapped)}finally{mapped.close()}
       }finally{frame.close()}
      }
     }
    })(),
    (async()=>{
     const rate=48000,startSample=Math.round(clip.offset*rate),length=Math.round((clip.offset+clip.end-clip.start)*rate)-startSample,channels=[new Float32Array(length),new Float32Array(length)];
     if(clip.audio){
      if(!await clip.audio.canDecode())throw new Error(`${clip.id} 原声音轨无法解码，未用静音替代`);
      for await(const part of new m.AudioBufferSink(clip.audio).buffers()){
       check();const localStart=part.timestamp-clip.origin-clip.start,localEnd=localStart+part.buffer.duration;
       const begin=Math.max(0,Math.ceil((clip.offset+localStart)*rate)-startSample),end=Math.min(length,Math.ceil((clip.offset+localEnd)*rate)-startSample);
       for(let channel=0;channel<2;channel++){const samples=part.buffer.getChannelData(Math.min(channel,part.buffer.numberOfChannels-1));for(let index=begin;index<end;index++){const position=((startSample+index)/rate-clip.offset-localStart)*part.buffer.sampleRate,left=Math.max(0,Math.min(samples.length-1,Math.floor(position))),right=Math.min(samples.length-1,left+1),fraction=Math.max(0,Math.min(1,position-left));channels[channel][index]=samples[left]*(1-fraction)+samples[right]*fraction}}
      }
     }
     check();const buffer=new AudioBuffer({numberOfChannels:2,length,sampleRate:rate});channels.forEach((channel,index)=>buffer.copyToChannel(channel,index));await audioSource.add(buffer);
    })(),
   ]);
  }
  videoCopy?.close();videoEncode?.close();audioSource.close();progress(96,"正在封装 MP4");await output.finalize();check();
  if(!target.buffer?.byteLength)throw new Error("合成未返回有效文件");progress(100,"短片导出完成");
  return {blob:new Blob([target.buffer],{type:"video/mp4"}),duration:total,videoCopied:copy,width,height};
 }catch(error){await output?.cancel().catch(()=>{});throw error}finally{options.signal?.removeEventListener("abort",abort);inputs.forEach(input=>input.dispose())}
}
