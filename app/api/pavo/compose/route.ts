import {pavoToken,pavoJson,pavoFailure,PavoError} from "@/lib/pavo";
import {pavoOwnerToken} from '@/lib/pavo-owner-auth';
import {prepareComposition,compositionContext,compositionProgress} from "@/lib/pavo-composition";
export const runtime="edge";
export async function POST(request:Request){try{const token=await pavoOwnerToken(request),body=await request.json() as Record<string,any>;let data;
 if(body.action==="prepare")data=await prepareComposition(body,token);
 else if(body.action==="submit"){const context=compositionContext(body);const row=await pavoJson(`/v1/pixa/canvas/project/${encodeURIComponent(context.projectUuid)}/generation/create`,token,{nodeKey:context.nodeKey,requestId:context.requestId,canvasUuid:context.canvasUuid});if(row?.errorCode||row?.status==="failed")throw new PavoError(row.errorMessage||row.errorCode||"合成提交失败");const taskId=String(row?.task_id||row?.taskId||"");if(!taskId)throw new PavoError("Pavo 未返回合成任务编号，请在画布查看后再操作");data={taskId}}
 else if(body.action==="progress"){const taskId=String(body.taskId||"");if(!/^[a-zA-Z0-9_-]{1,150}$/.test(taskId))throw new PavoError("合成任务编号无效",400);data=compositionProgress(await pavoJson("/v1/pixa/canvas/generation/progress",token,{taskIds:[taskId]}),taskId)}
 else throw new PavoError("不支持的合成操作",400);
 return Response.json(data,{headers:{"Cache-Control":"no-store"}})
}catch(error){return pavoFailure(error)}}
