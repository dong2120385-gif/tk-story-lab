import {exportFilm,type FilmPart,type FilmExportProgress} from './film-export';
type Source={shotId:string;shotIndex:number;shotVideoId:string;videoUrl:string;editConfig?:any};
async function envelope(response:Response){const value=await response.json() as any;if(!response.ok||value?.code!==0)throw new Error(value?.msg||'成片保存失败。');return value.data}
export async function composeNativeFilm(episodeId:string,sources:Source[],onProgress?:(progress:FilmExportProgress)=>void){
 if(!/^\d{1,24}$/.test(episodeId)||!sources.length)throw new Error('真实分集或选用镜头清单无效。');
 const ordered=[...sources].sort((a,b)=>a.shotIndex-b.shotIndex),parts:FilmPart[]=[];
 for(const source of ordered){
  if(!source.videoUrl)continue;
  const url=source.shotVideoId.startsWith('tk-workflow:')?'/api/runninghub/native-workflow?video='+encodeURIComponent(source.shotVideoId):'/api/runninghub/native-media?url='+encodeURIComponent(source.videoUrl);
  const response=await fetch(url,{credentials:'same-origin'});if(!response.ok)throw new Error('镜头 '+(source.shotIndex+1)+' 原片读取失败。');const blob=await response.blob(),edit=source.editConfig;
  if(edit?.speed!=null&&Number(edit.speed)!==1)throw new Error('当前合成不能忽略变速设置，请使用时间线编辑器导出。');
  const segments=Array.isArray(edit?.segments)&&edit.segments.length?edit.segments:[edit||{}];
  for(const [index,segment]of segments.entries()){if(segment.speed!=null&&Number(segment.speed)!==1)throw new Error('当前合成不能忽略片段变速设置。');parts.push({id:source.shotId+':'+index,blob,inPoint:Number(segment.trimStart??segment.start??0),outPoint:segment.trimEnd??segment.end??undefined})}
 }
 const result=await exportFilm(parts,{onProgress});onProgress?.({percent:100,message:'正在保存真实合成文件'});
 const exportRequestId=crypto.randomUUID(),file=new File([result.blob],'TK-film-'+exportRequestId+'.mp4',{type:'video/mp4'});return saveNativeFilmFile(episodeId,exportRequestId,file);
}
export async function saveNativeFilmFile(episodeId:string,exportRequestId:string,file:File){
 if(!/^\d{1,24}$/.test(episodeId)||!/^[-\w]{16,64}$/.test(exportRequestId)||!file.size||!file.type.startsWith('video/'))throw new Error('成片登记参数无效。');
 const query=new URLSearchParams({episodeId,exportRequestId,filename:file.name});
 const uploaded=await envelope(await fetch('/api/runninghub/native/aivideo/episodes/edited-video-upload?'+query,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:file}));
 if(typeof uploaded?.objectKey!=='string'||!uploaded.objectKey)throw new Error('官方未返回本次上传文件编号，未伪造保存结果。');
 const film=await envelope(await fetch('/api/runninghub/native/aivideo/episodes/save-edited-film',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({episodeId,exportRequestId,objectKey:uploaded.objectKey})}));
 if(!film?.id||!film.videoUrl)throw new Error('官方未返回可回看的真实成片。');return film;
}
