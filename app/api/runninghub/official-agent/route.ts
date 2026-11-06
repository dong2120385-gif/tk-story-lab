import {requireNativeOwner} from '@/lib/native-session';
import {chatRu,connectRu,decideRu,disconnectRu,reconcileRu,ruStatus,undoRu} from '@/lib/ru-agent-server';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
function errorResponse(error:unknown){const text=error instanceof Error?error.message:'RU 请求失败';return Response.json({error:text},{status:text==='OWNER_REQUIRED'?403:/RU_NOT_CONNECTED/.test(text)?401:409,headers})}
export async function GET(request:Request){try{await requireNativeOwner();return Response.json(await ruStatus(new URL(request.url).searchParams.get('episodeId')||''),{headers})}catch(error){return errorResponse(error)}}
export async function POST(request:Request){try{
 await requireNativeOwner();const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)return Response.json({error:'不允许跨站操作'},{status:403,headers});
 const raw=await request.text();if(raw.length>26000)return Response.json({error:'请求过大'},{status:413,headers});const body=JSON.parse(raw);
 let result:any;switch(body.action){case'connect':result=await connectRu(body.token);break;case'disconnect':result=await disconnectRu();break;case'chat':result=await chatRu(body.episodeId,body.message);break;case'decide':if(typeof body.approve!=='boolean')throw Error('操作无效');result=await decideRu(body.episodeId,body.proposalId,body.approve);break;case'undo':result=await undoRu(body.episodeId,body.proposalId);break;case'reconcile':result=await reconcileRu(body.episodeId);break;default:throw Error('未知操作')}
 return Response.json(result,{headers});
 }catch(error){return errorResponse(error)}}
