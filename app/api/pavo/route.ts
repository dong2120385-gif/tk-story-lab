import {WORKFLOW_ONLY_ERROR} from "@/lib/generation-channel";
import {pavoOwnerToken,rememberPavoOwnerToken,forgetPavoOwnerToken} from '@/lib/pavo-owner-auth';
import {PAVO_API_BASE,PAVO_FULL_VIDEO,PavoError,pavoToken,pavoAuthCookies,pavoHeaders,pavoJson,pavoFailure,checkFreeModel,generationInput,freeEstimate,pavoImagePayload} from "@/lib/pavo";
export const runtime="edge";
export async function GET(request:Request){try{const token=await pavoOwnerToken(request),model=await checkFreeModel('image',token),capability=await pavoJson(`/v1/aigc/model-capability-spec?model_code=${model.code}`,token),spec=capability?.model?.image;return Response.json({connected:true,model:model.name,modelCode:model.code,resolutions:spec?.supported_resolutions||[],maxReferences:spec?.input_image?.max_count},{headers:{'Cache-Control':'private, no-store'}})}catch(error){return pavoFailure(error)}}
export async function POST(request:Request){try{
 const body=await request.json() as Record<string,any>;
 if(body.action==="disconnect"){await forgetPavoOwnerToken();const headers=new Headers({"Cache-Control":"no-store"});pavoAuthCookies(headers);return Response.json({connected:false},{headers})}
 const token=await pavoOwnerToken(request);
 if(body.action==='image-session'){await checkFreeModel('image',token);await rememberPavoOwnerToken(token);const headers=new Headers({'Cache-Control':'no-store'});pavoAuthCookies(headers,token);return Response.json({connected:true},{headers})}
 if(body.action==="connect"){
  const image=await checkFreeModel("image",token),video=await checkFreeModel("video",token);
  const capabilities=await Promise.all([pavoJson(`/v1/aigc/model-capability-spec?model_code=${image.code}`,token),pavoJson(`/v1/aigc/model-capability-spec?model_code=${video.code}`,token),pavoJson(`/v1/aigc/model-capability-spec?model_code=${PAVO_FULL_VIDEO.code}`,token).catch(()=>null)]);
  await rememberPavoOwnerToken(token);const headers=new Headers({"Cache-Control":"no-store"});pavoAuthCookies(headers,token);
  return Response.json({connected:true,models:{image,video,fullVideo:PAVO_FULL_VIDEO},capabilities},{headers});
 }
 if(body.action==="recover"){
  const id=String(body.conversationId||"");if(!/^[a-zA-Z0-9_-]{1,150}$/.test(id))throw new PavoError("会话编号无效",400);
  return Response.json({data:await pavoJson(`/v1/pixa/conversation/replay?conversation_id=${encodeURIComponent(id)}`,token)},{headers:{"Cache-Control":"no-store"}});
 }
 if(body.action==="estimate")return Response.json(await freeEstimate(generationInput(body),token,true),{headers:{"Cache-Control":"no-store"}});
 if(body.action==="conversation"){
  const input=generationInput(body);await freeEstimate(input,token);
  const data=await pavoJson("/v1/chat/conversation",token,{title:input.prompt.slice(0,80),folder_id:"",kb_strict:false});
  if(!data?.conversation_id)throw new PavoError("Pavo 未返回会话编号");
  return Response.json({conversationId:String(data.conversation_id)},{headers:{"Cache-Control":"no-store"}});
 }
 if(body.action==="generate"){
  const input=generationInput(body);if(input.kind==="video")return Response.json(WORKFLOW_ONLY_ERROR,{status:400});const {model,resolution}=await freeEstimate(input,token),conversationId=String(body.conversationId||"");
  if(!/^[a-zA-Z0-9_-]{1,150}$/.test(conversationId))throw new PavoError("缺少有效的会话编号",400);
  const payload=pavoImagePayload(input,conversationId,resolution);
  const response=await fetch(PAVO_API_BASE+"/v1/chat/stream",{method:"POST",headers:{...pavoHeaders(token),Accept:"text/event-stream"},body:JSON.stringify(payload),cache:"no-store"});
  if(!response.ok){let detail="";try{const data=await response.json() as Record<string,any>;const errors=data.detail||data.message||data.error?.message||data.error;if(typeof errors==="string"){detail=errors;const extra=data.data||data.errors||data.error_details;if(extra&&typeof extra==="object")detail+=" "+JSON.stringify(extra,(key,value)=>/token|authorization|password|cookie|input/i.test(key)?undefined:value).split(token).join("[redacted]")}else if(Array.isArray(errors))detail=errors.map((row:any)=>[Array.isArray(row.loc)?row.loc.join("."):"",row.msg||row.message||""].filter(Boolean).join(": ")).join("；")}catch{}throw new PavoError(response.status===401?"Pavo 授权已过期，请重新连接":response.status===409?"Pavo 已有任务正在处理，请先查询已有结果":`Pavo 提交失败（${response.status}）${detail?`：${detail.slice(0,800)}`:""}`,response.status===401?401:502)}
  if(!response.headers.get("Content-Type")?.includes("text/event-stream"))throw new PavoError("Pavo 未返回生成事件流；请查询当前会话，避免重复提交");
  return new Response(response.body,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store, no-transform","X-Accel-Buffering":"no"}});
 }
 throw new PavoError("不支持的操作",400);
}catch(error){return pavoFailure(error)}}
