import {storyPost} from './runninghub-story';
import {parseNativeH3Preview,type NativeH3Request,type CompiledNativeH3} from './native-h3-preview';
import {listNativeVideos,putNativePreparation} from './native-workflow-ledger';
import {orderTKReferences} from './tk-reference-order';
export type NativeContinuationSource={id:string;taskId:string;shotId:string;videoUrl:string;origin:'tk-saved-workflow'|'official-selected-video'};
export type NativePreparation={id:string;createdAt:string;request:NativeH3Request;compiled:CompiledNativeH3;shotId:string;episodeId:string;projectId?:string;shotIndex:number;source:NativeContinuationSource|null;recordId?:string};
function id(value:unknown){const text=String(value||'');if(!/^\d{1,24}$/.test(text))throw new Error('镜头或分集编号无效。');return text}
function array(value:any,key:string):any[]{return Array.isArray(value)?value:Array.isArray(value?.[key])?value[key]:[]}
export async function nativeOrderedShots(episodeId:string){
 const result=await storyPost<any>('/aivideo/scenes/list',{episodeId:id(episodeId)}),scenes=array(result,'scenes').sort((a,b)=>Number(a.sortOrder??a.sceneIndex??0)-Number(b.sortOrder??b.sceneIndex??0));
 // Do not burst every scene request at the upstream gateway. Keep result
 // positions stable even when bounded concurrent reads finish out of order.
 const groups:any[][]=new Array(scenes.length);let cursor=0;
 await Promise.all(Array.from({length:Math.min(3,scenes.length)},async()=>{
  while(cursor<scenes.length){const index=cursor++,scene=scenes[index];groups[index]=array(await storyPost('/aivideo/shots/list',{id:id(scene.id)}),'shots').sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0));}
 }));return groups.flat();
}
export async function selectedNativeSource(episodeId:string,previousShotId:string):Promise<NativeContinuationSource>{
 const native=(await listNativeVideos(episodeId)).filter(record=>!record.material&&record.shotId===previousShotId&&record.selected);
 if(native.length>1)throw new Error('上一镜存在多个已选版本，请先明确选择一个成片。');
 if(native.length===1){const record=native[0];if(record.status!=='DONE'||!record.taskId||!record.videoUrl)throw new Error('上一镜所选视频尚未完成，不能取作续镜来源。');return{id:record.id,taskId:record.taskId,shotId:previousShotId,videoUrl:record.videoUrl,origin:'tk-saved-workflow'}}
 const response=await storyPost<any>('/aivideo/shot-videos/list',{id:previousShotId,offset:0,limit:100}),selected=array(response,'shotVideos').filter(record=>record.selected);
 if(selected.length!==1)throw new Error('请先在上一镜历史中选择实际通过的成片；未使用相似图或其它通道尾帧替代。');
 const record=selected[0],taskId=String(record.generatingTask?.taskId||record.taskId||''),videoUrl=String(record.videoUrl||'');
 if(!/^\d{1,30}$/.test(taskId)||!videoUrl||!['DONE','SUCCESS','COMPLETED'].includes(String(record.status).toUpperCase()))throw new Error('上一镜已选成片缺少可核对的原任务或原片。');
 return{id:String(record.id),taskId,shotId:previousShotId,videoUrl,origin:'official-selected-video'};
}
export async function inspectNativeWorkflow(request:NativeH3Request){
 const shotId=id(request.shotId);if(String(request.appId)!=='64')throw new Error('只接 H3G1 国内保存工作流。');
 let stage='读取镜头';
 try{
 const shot=await storyPost<any>('/aivideo/shots/get',{id:shotId}),episodeId=id(shot.episodeId);
 stage='读取分镜顺序';
 const shots=await nativeOrderedShots(episodeId),shotIndex=shots.findIndex(item=>String(item.id)===shotId);
 if(shotIndex<0)throw new Error('当前镜头不在已保存分集顺序中，未提交。');
 // A history snapshot reference is not the preceding shot. Resolve by actual order.
 // The UI sends `last_frame` only while the tail-frame switch is on. Respect
 // the current switch state instead of enabling continuity for every non-first
 // shot merely because those shots default to on when first opened.
 // Continuity is the server-side default for every non-first shot. The client
 // sends `off` only when the user explicitly disables the tail-frame switch.
 stage='读取上一镜已选成片';
 const source=shotIndex>0&&request.material!==true&&request.continuationMode!=='off'?await selectedNativeSource(episodeId,id(shots[shotIndex-1].id)):null;
 stage='读取剧集项目';
 const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});
 // Background jobs do not have the editor's in-memory modelParams. Read the
 // same saved project preferences instead of asking preview to guess a ratio.
 if(!request.modelParams?.ratio||!request.modelParams?.resolution){
  stage='读取已保存视频参数';
  const preferences=await storyPost<any>('/aivideo/assets/preference/get',{projectId:id(studio.projectId??studio.project?.id)});
  const saved=preferences?.videoModelParams||{},modelParams={...request.modelParams};
  if(!modelParams.ratio)modelParams.ratio=saved.ratio||(studio.orientation==='PORTRAIT'?'9:16':studio.orientation==='LANDSCAPE'?'16:9':undefined);
  if(!modelParams.resolution&&saved.resolution)modelParams.resolution=saved.resolution;
  request={...request,modelParams};
 }
 stage='预览提示词';
 const preview=await storyPost('/aivideo/shot-videos/preview-prompt',{...request,shotId,appId:'64',...(source?{continuationMode:'last_frame'}:{})});
 stage='校验预览参数';
 let compiled=parseNativeH3Preview(preview,request);
 if(!request.material){
  const assets=Array.isArray(shot.shotAssets)?shot.shotAssets:[];
  compiled=orderTKReferences(compiled,shot,Boolean(source));
  request={...request,referenceAssetIds:[...new Set([...(Array.isArray(request.referenceAssetIds)?request.referenceAssetIds:[]),...assets.map((a:any)=>a.assetId).filter(Boolean)].map(String))]};
 }
 if(compiled.imageUrls.length+(source?1:0)>9)throw Error('本镜所选素材及尾帧合计超过 9 张，请减少参考图后提交。');
 return {id:crypto.randomUUID(),createdAt:new Date().toISOString(),request,compiled,shotId,episodeId,projectId:id(studio.projectId??studio.project?.id),shotIndex,source} satisfies NativePreparation;
 }catch(error){
  console.warn('H3G1 preparation failed',{stage});
  throw new Error(stage+'失败：'+(error instanceof Error?error.message:'请求失败'));
 }
}
export async function prepareNativeWorkflow(request:NativeH3Request){
 const preparation=await inspectNativeWorkflow(request);
 await putNativePreparation(preparation.id,preparation);return preparation;
}
