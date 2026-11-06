import {requireNativeOwner} from '@/lib/native-session';
import {ruCanvasRead} from '@/lib/ru-agent-server';
import {prepareMember,queryMember} from '@/lib/rhtv-member';
export const dynamic='force-dynamic';
export async function GET(request:Request){const headers={'Cache-Control':'private, no-store'};try{
 await requireNativeOwner();const url=new URL(request.url),canvasId=url.searchParams.get('canvasId')||'2112594276442865666';if(!/^\d{1,24}$/.test(canvasId))throw Error('画布编号无效');
 const taskId=url.searchParams.get('taskId');if(taskId){if(!/^\d{1,30}$/.test(taskId))throw Error('任务编号无效');return Response.json(await queryMember(taskId),{headers})}
 if(url.searchParams.get('check')==='quote'){
  const duration=Number(url.searchParams.get('duration')||5),resolution=url.searchParams.get('resolution')||'768p',ratio=url.searchParams.get('ratio')||'16:9';
  return Response.json(await prepareMember({prompt:'RHTV 会员资格只读核对，不生成视频',duration,resolution,ratio},true),{headers});
 }
 const [groups,canvas]=await Promise.all([ruCanvasRead('/canvas/model/list',{types:['MULTIMODAL_VIDEO']}),ruCanvasRead('/canvas/getCanvasDetail',{id:canvasId})]);
 const models=(Array.isArray(groups)?groups:[]).flatMap((g:any)=>g.modelList||[]).filter((m:any)=>{const identity=[m?.modelCode,m?.modelName,m?.modelNameEn].filter(Boolean).join(' ').toLowerCase();return identity.includes('minimax')&&identity.includes('h3')&&identity.includes('enhanced')});
 return Response.json({channel:'RHTV',models,canvas},{headers});
 }catch(error){const message=error instanceof Error?error.message:'RHTV 读取失败';return Response.json({error:message},{status:/OWNER_REQUIRED/.test(message)?403:502,headers})}}
