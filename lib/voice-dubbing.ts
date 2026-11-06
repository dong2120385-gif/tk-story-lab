export type DubProgress={percent:number;message:string};

const yieldFrame=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

async function decodeAudio(blob:Blob){
 const {Input,BlobSource,ALL_FORMATS,AudioBufferSink}=await import('mediabunny');
 const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
 try{
  const track=await input.getPrimaryAudioTrack();if(!track)throw new Error('音频文件没有可用音轨');
  const chunks:{timestamp:number;buffer:AudioBuffer}[]=[];let sampleRate=0,channels=0,end=0;
  for await(const part of new AudioBufferSink(track).buffers()){
   sampleRate||=part.buffer.sampleRate;channels||=part.buffer.numberOfChannels;
   if(part.buffer.sampleRate!==sampleRate||part.buffer.numberOfChannels!==channels)throw new Error('音轨参数在片段内发生变化');
   chunks.push({timestamp:part.timestamp,buffer:part.buffer});end=Math.max(end,part.timestamp+part.buffer.duration);
  }
  if(!sampleRate||!channels||!chunks.length)throw new Error('没有读取到有效音频');
  const start=Math.min(...chunks.map(item=>item.timestamp)),length=Math.max(1,Math.ceil((end-start)*sampleRate)),output=Array.from({length:channels},()=>new Float32Array(length));
  for(const chunk of chunks){const offset=Math.max(0,Math.round((chunk.timestamp-start)*sampleRate));for(let c=0;c<channels;c++){const source=chunk.buffer.getChannelData(c),count=Math.min(source.length,length-offset);if(count>0)output[c].set(source.subarray(0,count),offset)}}
  return{channels:output,sampleRate,duration:length/sampleRate};
 }finally{input.dispose()}
}

function resample(source:Float32Array,from:number,to:number){
 if(from===to)return source;const length=Math.max(1,Math.round(source.length*to/from)),output=new Float32Array(length),ratio=from/to;
 for(let i=0;i<length;i++){const position=i*ratio,left=Math.floor(position),right=Math.min(source.length-1,left+1),mix=position-left;output[i]=(source[left]||0)*(1-mix)+(source[right]||0)*mix}return output;
}

/** Keeps the original video bit-for-bit at the track level and only replaces a short speech window. */
export async function dubVideoSpeech(videoBlob:Blob,voiceBlob:Blob,options:{startSeconds:number;voiceGain?:number;duckGain?:number;onProgress?:(value:DubProgress)=>void}){
 if(videoBlob.size>200*1024*1024)throw new Error('请使用 200MB 以内的单镜视频');
 const report=(percent:number,message:string)=>options.onProgress?.({percent,message});report(3,'正在读取原片');
 const {Input,BlobSource,ALL_FORMATS,AudioBufferSink,AudioBufferSource,Output,BufferTarget,Mp4OutputFormat,Conversion,canEncodeAudio}=await import('mediabunny');
 const input=new Input({source:new BlobSource(videoBlob),formats:ALL_FORMATS});let output:InstanceType<typeof Output>|undefined,conversion:import('mediabunny').Conversion|undefined;
 try{
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();if(!video)throw new Error('原片没有视频画面');if(!audio)throw new Error('原片没有音轨，无法替换对白');
  const videoStart=Math.max(0,await video.getFirstTimestamp()),duration=(await input.computeDuration([video]))-videoStart;if(!(duration>0&&duration<=120))throw new Error('仅支持 120 秒以内的单镜视频');
  let sampleRate=0,original:Float32Array[]|undefined;report(10,'正在解码原片声音');
  for await(const part of new AudioBufferSink(audio).buffers()){
   if(!original){sampleRate=part.buffer.sampleRate;if(part.buffer.numberOfChannels>2)throw new Error('原片音轨超过双声道，暂不支持');original=Array.from({length:part.buffer.numberOfChannels},()=>new Float32Array(Math.ceil(duration*sampleRate)))}
   const offset=Math.round((part.timestamp-videoStart)*sampleRate),skip=Math.max(0,-offset),position=Math.max(0,offset),count=Math.min(part.buffer.length-skip,original[0].length-position);if(count>0)original.forEach((channel,index)=>channel.set(part.buffer.getChannelData(Math.min(index,part.buffer.numberOfChannels-1)).subarray(skip,skip+count),position));
  }
  if(!original||!sampleRate)throw new Error('无法读取原片声音');report(32,'正在读取八音童芽对白');
  const voice=await decodeAudio(voiceBlob),spoken=voice.channels.map(channel=>resample(channel,voice.sampleRate,sampleRate)),start=Math.max(0,Math.round(options.startSeconds*sampleRate)),voiceLength=Math.min(spoken[0].length,original[0].length-start);
  if(voiceLength<=0)throw new Error('配音起点超出原片时长');
  const voiceGain=options.voiceGain??1,duckGain=options.duckGain??0,fade=Math.max(1,Math.round(sampleRate*.04)),padding=Math.round(sampleRate*.18),duckStart=Math.max(0,start-padding),duckEnd=Math.min(original[0].length,start+Math.max(voiceLength+padding,Math.round(sampleRate*5)));
  report(48,'正在替换错误男声');
  for(let c=0;c<original.length;c++){
   const target=original[c],source=spoken[Math.min(c,spoken.length-1)];
   for(let i=duckStart;i<duckEnd;i++){const edge=Math.min(1,(i-duckStart)/fade,(duckEnd-1-i)/fade),gain=1-(1-duckGain)*Math.max(0,edge);target[i]*=gain}
   for(let i=0;i<voiceLength;i++){const envelope=Math.min(1,i/fade,(voiceLength-1-i)/fade),value=(source[i]||0)*voiceGain*Math.max(0,envelope);target[start+i]=Math.max(-.98,Math.min(.98,target[start+i]+value))}
  }
  await yieldFrame();report(62,'正在封装新配音版，画面保持不变');
  const codecOptions={sampleRate,numberOfChannels:original.length},codec=await canEncodeAudio('aac',codecOptions)?'aac':await canEncodeAudio('opus',codecOptions)?'opus':null;if(!codec)throw new Error('当前浏览器不能导出音轨，请使用新版 Chrome');
  const target=new BufferTarget();output=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});conversion=await Conversion.init({input,output,audio:{discard:true},tracks:'primary',copy:{mode:'forced'},composable:true});
  if(!conversion.isValid||!conversion.utilizedTracks.includes(video))throw new Error('当前原片格式无法无损保留画面');
  const source=new AudioBufferSource({codec,bitrate:192000});output.addAudioTrack(source);const buffer=new AudioBuffer({numberOfChannels:original.length,length:original[0].length,sampleRate});original.forEach((channel,index)=>buffer.copyToChannel(Float32Array.from(channel),index));conversion.onProgress=value=>report(62+value*34,'正在保存新配音版');
  await output.start();await Promise.all([conversion.execute(),source.add(buffer).then(()=>source.close())]);await output.finalize();if(!target.buffer?.byteLength)throw new Error('没有生成有效的新配音视频');report(100,'新配音版已生成');return new Blob([target.buffer],{type:'video/mp4'});
 }catch(error){await conversion?.cancel().catch(()=>{});await output?.cancel().catch(()=>{});throw error}finally{input.dispose()}
}
