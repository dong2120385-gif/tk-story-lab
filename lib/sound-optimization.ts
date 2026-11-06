export type SoundProgress={percent:number;message:string};
type DenoiseOptions={signal?:AbortSignal;onProgress?:(percent:number)=>void};
const check=(signal?:AbortSignal)=>{if(signal?.aborted)throw new DOMException("已取消声音优化","AbortError")};
function fft(real:Float64Array,imag:Float64Array,inverse=false){
 const n=real.length;for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[real[i],real[j]]=[real[j],real[i]];[imag[i],imag[j]]=[imag[j],imag[i]]}}
 for(let len=2;len<=n;len<<=1){const angle=(inverse?2:-2)*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);for(let i=0;i<n;i+=len){let ur=1,ui=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,tr=real[b]*ur-imag[b]*ui,ti=real[b]*ui+imag[b]*ur;real[b]=real[a]-tr;imag[b]=imag[a]-ti;real[a]+=tr;imag[a]+=ti;const next=ur*wr-ui*wi;ui=ur*wi+ui*wr;ur=next}}}
 if(inverse)for(let i=0;i<n;i++){real[i]/=n;imag[i]/=n}
}
// A conservative stereo-linked spectral gate. No voice synthesis and no gain boost.
export async function denoiseChannels(channels:Float32Array[],sampleRate:number,options:DenoiseOptions={}):Promise<Float32Array[]>{
 if(!channels.length||channels.some(channel=>channel.length!==channels[0].length)||sampleRate<8000)throw new Error("无效的音轨数据");
 check(options.signal);const size=1024,hop=256,bins=size/2+1,length=channels[0].length,frames=Math.ceil((length+size)/hop),window=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size));
 const real=new Float64Array(size),imag=new Float64Array(size),powers=Array.from({length:bins},()=>new Float32Array(frames)),energies=new Float64Array(frames);
 for(let frame=0;frame<frames;frame++){
  const start=frame*hop-size;for(let c=0;c<channels.length;c++){imag.fill(0);for(let i=0;i<size;i++)real[i]=(channels[c][start+i]||0)*window[i];fft(real,imag);for(let k=0;k<bins;k++){const power=(real[k]*real[k]+imag[k]*imag[k])/channels.length;powers[k][frame]+=power;energies[frame]+=power}}
  if(frame%40===0){check(options.signal);options.onProgress?.(frame/frames*35);await new Promise(resolve=>setTimeout(resolve,0))}
 }
 const ranked=Array.from(energies,(_,i)=>i).filter(i=>i*hop-size>=0&&i*hop<=length).sort((a,b)=>energies[a]-energies[b]),quiet=ranked.slice(0,Math.max(1,Math.ceil(ranked.length*.2))),noise=new Float64Array(bins);
 for(let k=0;k<bins;k++){const values=quiet.map(i=>powers[k][i]).sort((a,b)=>a-b);noise[k]=values[Math.floor(values.length*.5)]||0}
 // Do not mistake steady narrow-band speech harmonics for broadband noise.
 const profile=noise.slice();for(let k=0;k<bins;k++){const nearby=Array.from(profile.slice(Math.max(0,k-5),Math.min(bins,k+6))).sort((a,b)=>a-b);noise[k]=Math.min(profile[k],(nearby[Math.floor(nearby.length/2)]||0)*3)}
 const output=channels.map(()=>new Float32Array(length)),weights=new Float64Array(length),previous=new Float64Array(bins).fill(1),gain=new Float64Array(bins);
 for(let frame=0;frame<frames;frame++){
  const start=frame*hop-size;for(let k=0;k<bins;k++){const raw=Math.sqrt(Math.max(.035,1-1.4*noise[k]/Math.max(1e-16,powers[k][frame]))),mix=raw>previous[k]? .75:.22;gain[k]=previous[k]+mix*(raw-previous[k]);previous[k]=gain[k]}
  for(let c=0;c<channels.length;c++){
   imag.fill(0);for(let i=0;i<size;i++)real[i]=(channels[c][start+i]||0)*window[i];fft(real,imag);
   for(let k=0;k<bins;k++){const smooth=(gain[Math.max(0,k-1)]+2*gain[k]+gain[Math.min(bins-1,k+1)])/4,frequency=k*sampleRate/size,high=frequency?1/Math.sqrt(1+Math.pow(65/frequency,4)):0,low=1/Math.sqrt(1+Math.pow(frequency/12000,8)),factor=smooth*high*low;real[k]*=factor;imag[k]*=factor;if(k>0&&k<size/2){real[size-k]*=factor;imag[size-k]*=factor}}
   fft(real,imag,true);for(let i=0;i<size;i++){const pos=start+i;if(pos>=0&&pos<length){output[c][pos]+=real[i]*window[i];if(c===0)weights[pos]+=window[i]*window[i]}}
  }
  if(frame%40===0){check(options.signal);options.onProgress?.(35+frame/frames*65);await new Promise(resolve=>setTimeout(resolve,0))}
 }
 for(const channel of output)for(let i=0;i<length;i++){let sample=weights[i]>1e-8?channel[i]/weights[i]:0;const magnitude=Math.abs(sample);if(magnitude>.9)sample=Math.sign(sample)*(.9+.08*Math.tanh((magnitude-.9)/.08));channel[i]=Number.isFinite(sample)?sample:0}
 check(options.signal);options.onProgress?.(100);return output;
}

export async function optimizeVideoSound(blob:Blob,options:{signal?:AbortSignal;onProgress?:(progress:SoundProgress)=>void}={}){
 check(options.signal);if(blob.size>200*1024*1024)throw new Error("请使用 200MB 以内的镜头视频进行声音优化");
 const {Input,BlobSource,ALL_FORMATS,AudioBufferSink,AudioBufferSource,Output,BufferTarget,Mp4OutputFormat,Conversion,canEncodeAudio}=await import("mediabunny");
 const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});let output:InstanceType<typeof Output>|undefined,conversion:import("mediabunny").Conversion|undefined;
 const abort=()=>{void conversion?.cancel().catch(()=>{});void output?.cancel().catch(()=>{})};options.signal?.addEventListener("abort",abort,{once:true});
 const progress=(percent:number,message:string)=>{check(options.signal);options.onProgress?.({percent,message})};
 try{
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();if(!video)throw new Error("这个文件没有视频画面");if(!audio)throw new Error("这个视频没有音轨，无需声音优化");
  const start=Math.max(0,await video.getFirstTimestamp()),duration=(await input.computeDuration([video]))-start;if(!(duration>0&&duration<=120))throw new Error("声音优化支持 120 秒以内的镜头视频");
  progress(5,"正在读取原片音轨");let channels:Float32Array[]|undefined,sampleRate=0;
  for await(const part of new AudioBufferSink(audio).buffers()){
   check(options.signal);if(!channels){sampleRate=part.buffer.sampleRate;if(part.buffer.numberOfChannels>2)throw new Error("目前支持单声道或双声道视频");channels=Array.from({length:part.buffer.numberOfChannels},()=>new Float32Array(Math.ceil(duration*sampleRate)))}
   if(part.buffer.sampleRate!==sampleRate||part.buffer.numberOfChannels!==channels.length)throw new Error("音轨参数在片段内变化，暂无法处理");
   const offset=Math.round((part.timestamp-start)*sampleRate),skip=Math.max(0,-offset),position=Math.max(0,offset),count=Math.min(part.buffer.length-skip,channels[0].length-position);if(count>0)channels.forEach((channel,index)=>channel.set(part.buffer.getChannelData(index).subarray(skip,skip+count),position));
  }
  if(!channels||!sampleRate)throw new Error("无法读取有效音轨");
  const cleaned=await denoiseChannels(channels,sampleRate,{signal:options.signal,onProgress:percent=>progress(15+percent*.6,"正在降噪、压低底噪和限制爆音")});
  progress(76,"正在合成优化副本，保留原片画面");
  const codecOptions={sampleRate,numberOfChannels:cleaned.length};const codec=await canEncodeAudio("aac",codecOptions)?"aac":await canEncodeAudio("opus",codecOptions)?"opus":null;if(!codec)throw new Error("当前浏览器无法导出音轨，请用新版 Chrome 或 Edge 打开本站");
  const target=new BufferTarget();output=new Output({format:new Mp4OutputFormat({fastStart:"in-memory"}),target});
  conversion=await Conversion.init({input,output,audio:{discard:true},tracks:"primary",copy:{mode:"forced"},composable:true});
  if(!conversion.isValid||!conversion.utilizedTracks.includes(video))throw new Error("当前视频格式无法保留原画面导出，请使用 MP4 成片");
  const source=new AudioBufferSource({codec,bitrate:192000});output.addAudioTrack(source);
  const buffer=new AudioBuffer({numberOfChannels:cleaned.length,length:cleaned[0].length,sampleRate});cleaned.forEach((channel,index)=>buffer.copyToChannel(new Float32Array(channel),index));
  conversion.onProgress=value=>progress(76+value*22,"正在保存优化后的音轨和视频");check(options.signal);await output.start();
  await Promise.all([conversion.execute(),source.add(buffer).then(()=>source.close())]);check(options.signal);await output.finalize();check(options.signal);
  if(!target.buffer?.byteLength)throw new Error("声音优化没有生成有效视频");progress(100,"声音优化完成");return new Blob([target.buffer],{type:"video/mp4"});
 }catch(error){await conversion?.cancel().catch(()=>{});await output?.cancel().catch(()=>{});if(options.signal?.aborted)throw new DOMException("已取消声音优化","AbortError");throw error}
 finally{options.signal?.removeEventListener("abort",abort);input.dispose()}
}
