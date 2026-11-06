import {storyPost} from './runninghub-story';
import {findNativeVideo,findNativeTask,isNativeVideoId,listNativeVideos,nativeEpisodeForShot,nativeProjectEpisodes,nativeVideoView,saveNativeVideo,claimNativeShot,releaseNativeShot,type NativeWorkflowRecord} from './native-workflow-ledger';
import {nativeOrderedShots} from './native-workflow-prepare';
import {cancelNativeVideo,syncNativeVideo,nativeQueryView} from './native-workflow-status';
import {cancelRhEnhancedVideo} from './rh-enhanced-video';
const rows=(value:any)=>Array.isArray(value)?value:Array.isArray(value?.shotVideos)?value.shotVideos:[];
function merge(original:any[],native:NativeWorkflowRecord[]){const selected=new Set(native.filter(item=>item.selected).map(item=>item.shotId));return [...native.map(item=>nativeVideoView(item)),...original.map(item=>selected.has(String(item.shotId))?{...item,selected:false}:item)].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')))}
async function optionalHistory(path:string,body:Record<string,any>){try{return{value:await storyPost<any>(path,body),unavailable:false}}catch{return{value:{shotVideos:[]},unavailable:true}}}
async function refreshPending(records:NativeWorkflowRecord[]){
 // History reload must reconcile real task state, even after the original poll stopped.
 for(const record of records)if(record.taskId&&(!['DONE','FAILED'].includes(record.status)||record.error==='[object Object]')){
  try{Object.assign(record,await syncNativeVideo(record))}catch{ /* A transport error is not proof the task failed. */ }
 }
 return records;
}
export async function handleNativeHistory(path:string,body:Record<string,any>):Promise<{handled:boolean;data?:unknown}>{
 if(path==='/aivideo/runninghub/query'){
  let record=isNativeVideoId(body.taskId)?await findNativeVideo(body.taskId):await findNativeTask(String(body.taskId||''));
  if(record&&body.shotVideoId&&record.id!==String(body.shotVideoId))throw new Error('工作流排队记录与镜头不匹配。');
  if(!record&&isNativeVideoId(body.shotVideoId)){record=await findNativeVideo(body.shotVideoId);if(record?.taskId!==String(body.taskId||''))throw new Error('工作流任务与本镜历史记录不匹配。')}
  if(record)return{handled:true,data:nativeQueryView(await syncNativeVideo(record))};return{handled:false};
 }
 if(path==='/aivideo/shot-videos/episode-list'){
  const native=(await listNativeVideos(String(body.episodeId||''))).filter(item=>!item.material);if(!native.length)return{handled:false};await refreshPending(native);const {value:original,unavailable}=await optionalHistory(path,body),merged=merge(rows(original),native);return{handled:true,data:Array.isArray(original)?merged:{...original,shotVideos:merged,officialHistoryUnavailable:unavailable}};
 }
 if(path==='/aivideo/shot-videos/material-list'){const episodes=body.episodeId?[String(body.episodeId)]:await nativeProjectEpisodes(String(body.projectId||'')),native=(await Promise.all(episodes.map(listNativeVideos))).flat().filter(item=>item.material);if(!native.length)return{handled:false};const {value:original,unavailable}=await optionalHistory(path,body),merged=merge(rows(original),native);return{handled:true,data:Array.isArray(original)?merged:{...original,shotVideos:merged,officialHistoryUnavailable:unavailable}}}
 if(path==='/aivideo/shot-videos/copy-from-history'&&isNativeVideoId(body.sourceShotVideoId)){
  const source=await findNativeVideo(body.sourceShotVideoId);if(!source||source.deleted||source.status!=='DONE'||!source.videoUrl)throw new Error('历史原片尚不可复制。');
  const target=await storyPost<any>('/aivideo/shots/get',{id:String(body.targetShotId)}),episodeId=String(target.episodeId||''),shots=await nativeOrderedShots(episodeId),index=shots.findIndex(item=>String(item.id)===String(body.targetShotId));if(index<0)throw new Error('复制目标不在实际剧集镜头中。');
  const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId}),now=new Date().toISOString(),record:NativeWorkflowRecord={...source,id:'tk-workflow:'+crypto.randomUUID(),episodeId,projectId:String(studio.projectId),shotId:String(body.targetShotId),shotIndex:index,selected:false,marked:false,createdAt:now,updatedAt:now,promptSnapshot:{...source.promptSnapshot,copySourceVideoId:source.id},continuitySource:undefined};if(record.localMediaKey)record.videoUrl=new URL('/api/runninghub/native-workflow?video='+encodeURIComponent(record.id),source.videoUrl).href;await claimNativeShot(episodeId,record.shotId,record);await releaseNativeShot(record);return{handled:true,data:nativeVideoView(record)};
 }
 if(path==='/aivideo/shot-videos/list'){
  const episodeId=await nativeEpisodeForShot(String(body.id||''));if(!episodeId)return{handled:false};const native=(await listNativeVideos(episodeId)).filter(item=>item.shotId===String(body.id)&&(!body.markedOnly||item.marked));if(!native.length)return{handled:false};await refreshPending(native);const offset=Math.max(0,Number(body.offset)||0),limit=Math.min(100,Math.max(1,Number(body.limit)||20)),{value:original,unavailable}=await optionalHistory(path,{...body,offset:0,limit:Math.min(500,offset+limit)}),merged=merge(rows(original),native);return{handled:true,data:{shotVideos:merged.slice(offset,offset+limit),hasMore:Boolean(original?.hasMore)||merged.length>offset+limit,officialHistoryUnavailable:unavailable}};
 }
 const id=String(body.id||body.shotVideoId||'');
 if(!isNativeVideoId(id)){
  if(path==='/aivideo/shot-videos/select'){
   const official=await storyPost<any>('/aivideo/shot-videos/get',{id}),episodeId=await nativeEpisodeForShot(String(official.shotId||''));if(!episodeId)return{handled:false};
   const result=await storyPost(path,body);for(const item of await listNativeVideos(episodeId))if(item.shotId===String(official.shotId)&&Boolean(item.material)===Boolean(official.material)&&item.selected){item.selected=false;await saveNativeVideo(item)}return{handled:true,data:result};
  }return{handled:false};
 }
 const record=await findNativeVideo(id);if(!record||record.deleted)throw new Error('找不到这条 TK 工作流视频记录。');
 if(path==='/aivideo/shot-videos/get')return{handled:true,data:nativeVideoView(await syncNativeVideo(record))};
 if(path==='/aivideo/shot-videos/media'){if(!record.videoUrl)throw new Error('视频还未完成。');return{handled:true,data:{url:record.videoUrl}}}
 if(path==='/aivideo/shot-videos/select'){
  if(record.status!=='DONE'||!record.videoUrl)throw new Error('只能选择已完成的真实视频。');
  for(const item of await listNativeVideos(record.episodeId))if(item.shotId===record.shotId&&Boolean(item.material)===Boolean(record.material)&&item.id!==record.id&&item.selected){item.selected=false;await saveNativeVideo(item)}record.selected=true;
 }else if(path==='/aivideo/shot-videos/mark')record.marked=typeof body.marked==='boolean'?body.marked:!record.marked;
 else if(path==='/aivideo/shot-videos/delete'){
  // A pending card is a provider task, not merely a local history row.
  // Cancel upstream first; only hide it after cancellation reaches a local
  // terminal state. TASK_NOT_FOUND is accepted only inside this explicit
  // user cancellation path, never during ordinary polling.
  if(record.taskId&&!['DONE','FAILED'].includes(record.status))Object.assign(record,record.provider==='runninghub-enhanced'&&record.promptSnapshot?.channel==='RHTV_MEMBER'?await cancelRhEnhancedVideo(record.taskId):await cancelNativeVideo(record.taskId));
  record.deleted=true;record.selected=false;
 }
 else if(path==='/aivideo/shot-videos/save-edit-config')record.editConfig=body.editConfig;
 else if(path==='/aivideo/shot-videos/reset-edit-config')record.editConfig=null;
 else throw new Error('TK 工作流视频不能送入需要官方视频编号的后处理；请使用 TK 本地剪辑与合成。');
 record.updatedAt=new Date().toISOString();await saveNativeVideo(record);return{handled:true,data:nativeVideoView(record)};
}
