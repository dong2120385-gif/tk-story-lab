export type TailFrameEvidence={
 sourceVideoSha256:string;firstFrameSha256:string;sourceVideoFrames:number;
 lastFrameIndexZeroBased:number;timestamp:number;width:number;height:number;
};
async function sha256(blob:Blob){const hash=await crypto.subtle.digest("SHA-256",await blob.arrayBuffer());return Array.from(new Uint8Array(hash),value=>value.toString(16).padStart(2,"0")).join("")}

// Decode to the actual end; do not guess a timestamp before the last frame.
export async function extractVideoTail(blob:Blob,fileName:string){
 const {Input,BlobSource,ALL_FORMATS,VideoSampleSink}=await import("mediabunny");
 const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
 let last:import("mediabunny").VideoSample|undefined,count=0;
 try{
  const track=await input.getPrimaryVideoTrack();
  if(!track||!await track.canDecode())throw new Error("当前浏览器不能解码这个视频，无法核对真实尾帧；未使用估算时间帧替代。");
  for await(const frame of new VideoSampleSink(track).samples()){last?.close();last=frame;count++}
  if(!last||!count)throw new Error("视频没有可解码画面");
  const canvas=document.createElement("canvas");canvas.width=last.displayWidth;canvas.height=last.displayHeight;
  const context=canvas.getContext("2d",{alpha:false,colorSpace:"srgb"});
  if(!context)throw new Error("浏览器无法导出真实尾帧");
  last.draw(context,0,0,canvas.width,canvas.height);
  const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("尾帧编码失败")),"image/png"));
  const file=new File([png],fileName,{type:"image/png"});
  const [sourceVideoSha256,firstFrameSha256]=await Promise.all([sha256(blob),sha256(file)]);
  const evidence:TailFrameEvidence={sourceVideoSha256,firstFrameSha256,sourceVideoFrames:count,lastFrameIndexZeroBased:count-1,timestamp:last.timestamp,width:canvas.width,height:canvas.height};
  return {file,evidence};
 }finally{last?.close();input.dispose()}
}
export async function lastVideoFrame(blob:Blob,fileName:string){return (await extractVideoTail(blob,fileName)).file}
