import {storyPost} from './runninghub-story';
import {nativeOrderedShots,selectedNativeSource,type NativePreparation} from './native-workflow-prepare';
import {RH_ENHANCED_MODEL_ID} from './rh-enhanced-model';
import {type NativeH3Request,type CompiledNativeH3,withContinuityImage} from './native-h3-preview';
import {putNativePreparation,putNativeFrame,findNativeVideo,nativeVideoView} from './native-workflow-ledger';
import {sourceDigest} from './native-workflow-submit';
import {uploadRunningHubCn} from './runninghub-cn';
import {submitRhEnhancedVideo} from './rh-enhanced-video';
import type {TailFrameEvidence} from './video-tail-frame';
export type EnhancedCompiled=CompiledNativeH3&{audioUrls:string[];videoUrls:string[]};
export type EnhancedPreparation=NativePreparation&{provider:'runninghub-enhanced';compiled:EnhancedCompiled};
function urls(value:unknown,limit:number,label:string){if(!Array.isArray(value)||value.length>limit||value.some(v=>typeof v!=='string'||!v))throw Error(label+'数量或格式不正确');return value.map(v=>{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error(label+'须为 HTTPS 地址');return u.href})}
export function parseEnhancedPreview(preview:any,request:NativeH3Request):EnhancedCompiled{
 if(request.appId!==RH_ENHANCED_MODEL_ID||!preview||!preview.params||!/MINIMAX_H3/i.test(String(preview.appKey)))throw Error('Enhanced 官方提示词预览无效');
 const data=preview.params,prompt=(request.bindMentionRefs===true?'':String(request.promptOverride||'').trim())||String(preview.prompt||'').trim();if(!prompt)throw Error('Enhanced 提示词不能为空');
 const imageUrls=urls(data.imageUrls,9,'参考图'),audioUrls=urls(request.audioUrls?.length?request.audioUrls:data.audioUrls||[],4,'音频'),videoUrls=urls(data.videoUrls||[],3,'参考视频');
 const duration=Number(data.duration),ratio=String(data.ratio||''),resolution=String(data.resolution||'');
 if(!Number.isInteger(duration)||duration<4||duration>30)throw Error('Enhanced 时长须为 4–30 秒整数');if(!['16:9','9:16','1:1','2:3','3:2','3:4','4:3','21:9'].includes(ratio)||!['480p','768p','1080p'].includes(resolution))throw Error('Enhanced 画幅或分辨率无效');
 for(const [key,value]of Object.entries({duration,ratio,resolution}))if(request.modelParams?.[key]!==undefined&&String(request.modelParams[key])!==String(value))throw Error('Enhanced 预览与所选 '+key+' 不一致');
 return{prompt,imageUrls,audioUrls,videoUrls,duration,ratio,resolution,appKey:String(preview.appKey),warnings:Array.isArray(preview.warnings)?preview.warnings.map(String):[]};
}
export async function prepareNativeEnhanced(request:NativeH3Request){
 if(request.appId!==RH_ENHANCED_MODEL_ID||!/^\d{1,24}$/.test(request.shotId))throw Error('Enhanced 镜头或模型编号无效');if(request.continuationMode==='video_extend')throw Error('本通道使用真实尾帧续镜；视频延长尚未开放');
 const shot=await storyPost<any>('/aivideo/shots/get',{id:request.shotId}),episodeId=String(shot.episodeId),shots=await nativeOrderedShots(episodeId),shotIndex=shots.findIndex(s=>String(s.id)===request.shotId);if(shotIndex<0)throw Error('镜头不在已保存分集中');
 const source=shotIndex>0&&request.material!==true&&request.continuationMode!=='off'?await selectedNativeSource(episodeId,String(shots[shotIndex-1].id)):null;
 const preview=await storyPost('/aivideo/shot-videos/preview-prompt',{...request,appId:'64',...(source?{continuationMode:'last_frame'}:{})}),compiled=parseEnhancedPreview(preview,request);
 if(source&&compiled.imageUrls.length>8){
  compiled.imageUrls=compiled.imageUrls.slice(0,8);
  compiled.warnings=[...compiled.warnings,'续镜已为真实尾帧保留首个槽位，仅采用前八张其他参考图。'];
 }
 const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId}),p:EnhancedPreparation={id:crypto.randomUUID(),createdAt:new Date().toISOString(),request,compiled,shotId:request.shotId,episodeId,projectId:String(studio.projectId),shotIndex,source,provider:'runninghub-enhanced'};await putNativePreparation(p.id,p);return p;
}
export async function submitNativeEnhanced(p:EnhancedPreparation,frame:File|null,evidence:TailFrameEvidence|null,origin:string){
 if(Date.now()-Date.parse(p.createdAt)>1800000)throw Error('Enhanced 预检已过期');if(p.recordId){const record=await findNativeVideo(p.recordId);if(record?.taskId)return nativeVideoView(record);throw Error('此预检已提交或结果待核对，未重复提交')}
 let imageUrls=[...p.compiled.imageUrls],continuity:Record<string,unknown>|undefined;
 if(p.source){
  const source=p.source,current=await selectedNativeSource(p.episodeId,source.shotId);if(current.id!==source.id||current.taskId!==source.taskId||current.videoUrl!==source.videoUrl)throw Error('上一镜所选成片已改变，请重新提取尾帧');
  if(!frame||frame.type!=='image/png'||!evidence||!Number.isInteger(evidence.sourceVideoFrames)||evidence.sourceVideoFrames<1||evidence.lastFrameIndexZeroBased!==evidence.sourceVideoFrames-1)throw Error('缺少真实末帧及索引证据');
  const bytes=await frame.arrayBuffer();if(bytes.byteLength<24||bytes.byteLength>10*1024*1024)throw Error('尾帧文件大小无效');const png=new DataView(bytes);if(png.getUint32(0)!==0x89504e47||png.getUint32(4)!==0x0d0a1a0a||png.getUint32(16)!==evidence.width||png.getUint32(20)!==evidence.height)throw Error('末帧 PNG 与证据不一致');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==evidence.firstFrameSha256||await sourceDigest(source.videoUrl,origin)!==evidence.sourceVideoSha256)throw Error('原片或末帧哈希不匹配');
  const url=await uploadRunningHubCn(frame);imageUrls=[url,...imageUrls];await putNativeFrame(p.id,bytes);continuity={...evidence,sourceTaskId:source.taskId,sourceVideoId:source.id,sourceVideoUrl:source.videoUrl,firstFrameImageUrl:new URL('/api/runninghub/native-workflow?frame='+encodeURIComponent(p.id),origin).href,domesticUploadedFirstImage:url};
 }
 const input={...p.compiled,imageUrls,prompt:p.source?withContinuityImage(p.compiled.prompt):p.compiled.prompt};
 const context={episodeId:p.episodeId,shotId:p.shotId,shotIndex:p.shotIndex,projectId:p.projectId,material:p.request.material===true,referenceAssetIds:Array.isArray(p.request.referenceAssetIds)?p.request.referenceAssetIds.map(String):[],continuitySource:continuity,preparation:p};
 return nativeVideoView(await submitRhEnhancedVideo(input,origin,context));
}
