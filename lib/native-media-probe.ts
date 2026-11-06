// Observe the returned media without replacing any frame or audio.
export async function probeNativeMedia(blob:Blob,reference?:Blob){
 const {Input,BlobSource,ALL_FORMATS,VideoSampleSink}=await import('mediabunny');
 const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
 let first:import('mediabunny').VideoSample|undefined,count=0,lastEnd=0;
 try{
  const track=await input.getPrimaryVideoTrack();if(!track||!await track.canDecode())throw new Error('返回视频不能解码，未标记首帧核对通过。');
  for await(const frame of new VideoSampleSink(track).samples()){count++;lastEnd=frame.timestamp+(frame.duration||0);if(!first)first=frame;else frame.close()}
  if(!first||!count)throw new Error('视频没有可解码帧。');
  const canvas=document.createElement('canvas');canvas.width=first.displayWidth;canvas.height=first.displayHeight;
  const ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb'});if(!ctx)throw new Error('首帧核对画布不可用。');first.draw(ctx,0,0,canvas.width,canvas.height);
  const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('首帧导出失败')),'image/png'));
  let comparison:Record<string,unknown>|null=null;
  if(reference){const image=await createImageBitmap(reference);try{
   if(image.width!==canvas.width||image.height!==canvas.height)comparison={sameDimensions:false,referenceWidth:image.width,referenceHeight:image.height};
   else{const actual=ctx.getImageData(0,0,canvas.width,canvas.height).data;ctx.drawImage(image,0,0);const expected=ctx.getImageData(0,0,canvas.width,canvas.height).data;let diff=0,luma=0,refLuma=0;
    for(let i=0;i<actual.length;i+=4){for(let c=0;c<3;c++)diff+=Math.abs(actual[i+c]-expected[i+c]);luma+=.2126*actual[i]+.7152*actual[i+1]+.0722*actual[i+2];refLuma+=.2126*expected[i]+.7152*expected[i+1]+.0722*expected[i+2]}
    const pixels=canvas.width*canvas.height;comparison={sameDimensions:true,pixelMeanAbsoluteDifference:diff/(pixels*3),firstFrameMeanLuma:luma/pixels,sourceTailMeanLuma:refLuma/pixels,lumaDifference:(luma-refLuma)/pixels,exactPixels:diff===0};
   }
  }finally{image.close()}}
  const digest=async(value:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await value.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  return{file:new File([png],'actual-first-frame.png',{type:'image/png'}),evidence:{videoSha256:await digest(blob),firstFrameSha256:await digest(png),decodedFrames:count,width:canvas.width,height:canvas.height,durationActual:lastEnd-first.timestamp,audioPresent:Boolean(await input.getPrimaryAudioTrack()),comparison,assessment:'observed-only; requires visual continuity review'}};
 }finally{first?.close();input.dispose()}
}
