import {storyPost} from './runninghub-story';
import {listNativeVideos} from './native-workflow-ledger';
import {nativeOrderedShots} from './native-workflow-prepare';
export async function nativeFilmSources(episodeId:string){
 const selected=(await listNativeVideos(episodeId)).filter(item=>item.selected&&!item.material),groups=new Map<string,typeof selected>();for(const record of selected){const group=groups.get(record.shotId)||[];group.push(record);groups.set(record.shotId,group)}
 const ambiguousSelectionCount=[...groups.values()].filter(group=>group.length>1).length,native=[...groups.values()].map(group=>group.sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)))[0]).filter(record=>record.status==='DONE'&&record.videoUrl);
 if(!selected.length)return null;
 const [officialResult,shotsResult]=await Promise.allSettled([storyPost<any>('/aivideo/episodes/film-sources',{episodeId}),nativeOrderedShots(episodeId)]);
 const official=officialResult.status==='fulfilled'&&Array.isArray(officialResult.value?.items)?officialResult.value:{items:[]};
 if(shotsResult.status==='rejected'){
  const items=native.sort((a,b)=>a.shotIndex-b.shotIndex).map(record=>({sceneId:'',shotId:record.shotId,shotIndex:record.shotIndex,shotVideoId:record.id,videoUrl:record.videoUrl!,durationActual:record.durationActual??null,editConfig:record.editConfig??null,fallback:false,origin:record.origin||'tk-saved-workflow'}));
  return{items,usableShotCount:items.length,origin:'tk-selected-workflow-sources',officialSourcesUnavailable:officialResult.status==='rejected',shotOrderUnavailable:true,ambiguousSelectionCount,incompleteSelectedCount:selected.length-native.length};
 }
 const shots=shotsResult.value;
 const items=shots.flatMap((shot,index)=>{
  const matches=native.filter(item=>item.shotId===String(shot.id));
  if(matches.length){const record=matches[0];return[{sceneId:String(shot.sceneId),shotId:record.shotId,shotIndex:index,shotVideoId:record.id,videoUrl:record.videoUrl,durationActual:record.durationActual??null,editConfig:record.editConfig??null,fallback:false,origin:record.origin||'tk-saved-workflow'}]}
  return official.items.filter((item:any)=>String(item.shotId)===String(shot.id)).map((item:any)=>({...item,shotIndex:index}));
 });
 const orphanSelectedCount=native.filter(record=>!shots.some(shot=>String(shot.id)===record.shotId)).length;
 return{...official,items,usableShotCount:items.filter(item=>item.videoUrl).length,origin:'tk-selected-workflow-sources',officialSourcesUnavailable:officialResult.status==='rejected',ambiguousSelectionCount,incompleteSelectedCount:selected.length-native.length,orphanSelectedCount};
}
