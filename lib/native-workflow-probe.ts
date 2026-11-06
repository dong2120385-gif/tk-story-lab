import {findNativeVideo,saveNativeObservation,putNativeFrame,nativeVideoView} from './native-workflow-ledger';
export async function saveNativeProbe(id:string,file:File,evidence:Record<string,any>,ownOrigin?:string){
 const record=await findNativeVideo(id);if(!record||record.deleted||record.status!=='DONE'||!record.videoUrl)throw new Error('只有已取回 #91 的真实视频才能登记观察结果。');
 if(file.type!=='image/png'||file.size>20*1024*1024||!Number.isInteger(evidence.decodedFrames)||evidence.decodedFrames<1||!Number.isFinite(evidence.durationActual)||evidence.durationActual<=0||!Number.isInteger(evidence.width)||!Number.isInteger(evidence.height)||evidence.width<1||evidence.height<1||!/^\w{64}$/.test(String(evidence.videoSha256)))throw new Error('视频观察资料无效。');
 const bytes=await file.arrayBuffer(),view=new DataView(bytes);if(bytes.byteLength<24||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||view.getUint32(16)!==evidence.width||view.getUint32(20)!==evidence.height)throw new Error('首帧 PNG 与观察尺寸不一致。');
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');if(sha!==evidence.firstFrameSha256)throw new Error('首帧图片哈希不一致。');
 await putNativeFrame(id,bytes);record.actualFirstFrameImageUrl=ownOrigin?new URL('/api/runninghub/native-workflow?frame='+encodeURIComponent(id),ownOrigin).href:'/api/runninghub/native-workflow?frame='+encodeURIComponent(id);record.durationActual=evidence.durationActual;
 record.mediaProbe={...evidence,assessment:'browser-observed; not an automatic visual approval',recordedAt:new Date().toISOString(),taskId:record.taskId};await saveNativeObservation(record);return nativeVideoView(await findNativeVideo(id)||record,ownOrigin);
}
