import {requireNativeOwner} from '@/lib/native-session';
import {receiverAuthorized} from '@/lib/workflow-receiver';
import {createSerial,readSerial,listSerial,controlSerial,serialJob,submitSerial,reviewSerial,serialMedia,serialHeartbeat,serialHealth} from '@/lib/serial-generation';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{
 const u=new URL(request.url),worker=await receiverAuthorized(request);if(!worker)await requireNativeOwner();
 if(u.searchParams.get('worker')==='1'){if(!worker)return new Response(null,{status:403});await serialHeartbeat();const jobs=[];for(const r of await listSerial())if(r.status==='running'){try{const j=await serialJob(r.episodeId);if(j)jobs.push(j)}catch{/* transient read failure: preserve state */}}return Response.json({jobs},{headers})}
 const ep=u.searchParams.get('episodeId');if(u.searchParams.has('media')){if(!ep)throw Error('缺少剧集');const media=await serialMedia(ep,u.searchParams.get('runId')||'',u.searchParams.get('media')||'',u.searchParams.get('index'),u.origin);return new Response(media.body,{headers:{...headers,'Content-Type':media.headers.get('content-type')||'application/octet-stream'}})}
 return Response.json({runs:ep?[(await readSerial(ep))?.run].filter(Boolean):await listSerial(),worker:await serialHealth()},{headers});
 }catch(e){return Response.json({error:e instanceof Error?e.message:'读取失败'},{status:400,headers})}}
export async function POST(request:Request){try{
 const worker=await receiverAuthorized(request),origin=new URL(request.url).origin;
 if(request.headers.get('content-type')?.includes('multipart/form-data')){if(!worker)return new Response(null,{status:403});const f=await request.formData(),frame=f.get('frame');return Response.json(await submitSerial(String(f.get('episodeId')),String(f.get('runId')),String(f.get('preparationId')),frame instanceof File?frame:null,f.get('evidence')?JSON.parse(String(f.get('evidence'))):null,origin),{headers})}
 const b=await request.json() as any;if(b.action==='quality'){if(!worker)return new Response(null,{status:403});return Response.json(await reviewSerial(b.episodeId,b.runId,b.recordId,b.quality),{headers})}
 await requireNativeOwner();if(b.action==='create')return Response.json(await createSerial(b),{headers});return Response.json(await controlSerial(b.episodeId,b.action,b.runId,b.recordId),{headers});
 }catch(e){return Response.json({error:e instanceof Error?e.message:'队列操作失败'},{status:409,headers})}}
