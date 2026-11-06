import {requireNativeOwner} from '@/lib/native-session';
import {findNativeVideo,putNativeEditedMedia,claimNativeShot,releaseNativeShot,saveNativeVideo,nativeVideoView,type NativeWorkflowRecord} from '@/lib/native-workflow-ledger';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){try{await requireNativeOwner();const url=new URL(request.url),sourceId=url.searchParams.get('source')||'',exportId=url.searchParams.get('exportRequestId')||'',hash=url.searchParams.get('sha256')||'',duration=Number(url.searchParams.get('duration'));
 if(!/^[a-zA-Z0-9_-]{16,64}$/.test(exportId)||!/^[a-f0-9]{64}$/.test(hash)||!Number.isFinite(duration)||duration<=0||duration>600)throw new Error('剪辑导出资料无效。');
 const id='tk-workflow:edit-'+exportId,existing=await findNativeVideo(id);if(existing){if(existing.sourceRecordId!==sourceId||existing.mediaProbe?.videoSha256!==hash||existing.status!=='DONE')throw new Error('该导出记录已存在但内容或状态不一致，未覆盖。');return Response.json(nativeVideoView(existing),{headers})}
 const source=await findNativeVideo(sourceId);if(!source||source.deleted||source.status!=='DONE'||!source.videoUrl)throw new Error('原工作流视频不可用，未保存来源不明的剪辑。');
 const type=request.headers.get('content-type')||'',length=Number(request.headers.get('content-length'));if(!/^video\/(mp4|webm|quicktime)$/.test(type)||!request.body||!(length>0)||length>100*1024*1024)throw new Error('单镜剪辑文件须为 100MB 内的有效视频。');
 const now=new Date().toISOString(),record:NativeWorkflowRecord={id,episodeId:source.episodeId,shotId:source.shotId,shotIndex:source.shotIndex,taskId:source.taskId,status:'SUBMITTING',origin:'tk-local-edit',sourceRecordId:source.id,selected:false,createdAt:now,updatedAt:now,promptSnapshot:{...source.promptSnapshot,editSourceRecordId:source.id},mediaProbe:{videoSha256:hash,assessment:'browser-exported; not original node91 output'}};
 await claimNativeShot(record.episodeId,record.shotId,record);
 try{const Digest=(crypto as any).DigestStream;let body:ReadableStream<Uint8Array>|ArrayBuffer=request.body,actual:string;
  if(Digest){const [save,check]=request.body.tee(),digest=new Digest('SHA-256'),saving=putNativeEditedMedia(id,save,type);await check.pipeTo(digest);actual=Array.from(new Uint8Array(await digest.digest),v=>v.toString(16).padStart(2,'0')).join('');record.localMediaKey=await saving}
  else{if(length>40*1024*1024)throw new Error('当前环境不能流式核对该大小的视频。');body=await request.arrayBuffer();actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),v=>v.toString(16).padStart(2,'0')).join('');record.localMediaKey=await putNativeEditedMedia(id,body,type)}
  if(actual!==hash)throw new Error('保存文件与导出哈希不一致，未登记为可用视频。');record.videoUrl=url.origin+'/api/runninghub/native-workflow?video='+encodeURIComponent(id);record.durationActual=duration;record.status='DONE';await saveNativeVideo(record);await releaseNativeShot(record);return Response.json(nativeVideoView(record),{headers});
 }catch(error){record.status='FAILED';record.error=error instanceof Error?error.message:'剪辑保存失败。';await saveNativeVideo(record);await releaseNativeShot(record);throw error}
 }catch(error){return Response.json({error:error instanceof Error?error.message:'剪辑保存失败。'},{status:422,headers})}}
