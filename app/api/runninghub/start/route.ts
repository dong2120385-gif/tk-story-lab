import { getWorkflowJson, runningHubJson, RUNNINGHUB_WORKFLOW_ID, unwrapData, type UploadedAsset } from "@/lib/runninghub";
import { acceptsWorkflowVideo, WORKFLOW_ONLY_ERROR } from "@/lib/generation-channel";
import { savedH3Inputs } from "@/lib/h3-saved-workflow";
import {assertReceiverReady,prepareCapture,attachCapture} from '@/lib/workflow-receiver';
import {claimNativeShot,saveNativeVideo,indexNativeTask,type NativeWorkflowRecord} from '@/lib/native-workflow-ledger';
import {submitBytePlusVideo} from '@/lib/byteplus-video';
import {requireNativeOwner} from '@/lib/native-session';
import {submitRhEnhancedVideo} from '@/lib/rh-enhanced-video';

export const runtime = "edge";

const INSTANCE_TYPE = ["default", "plus", "ultra"].includes(process.env.RUNNINGHUB_INSTANCE_TYPE || "")
  ? process.env.RUNNINGHUB_INSTANCE_TYPE!
  : "plus";
export async function POST(request: Request) {
  try {
    const body = await request.json() as { prompt?: string; files?: Array<string | UploadedAsset>; model?: "minimax-h3-rh-enhanced" | "minimax-h3" | "seedance-2.5"; imageUrls?: string[]; audioUrls?: string[]; videoUrls?: string[]; duration?: number; ratio?: string; resolution?: string; allowTextOnly?: boolean };
    if(body.model==='minimax-h3-rh-enhanced'){await requireNativeOwner();const record=await submitRhEnhancedVideo(body,new URL(request.url).origin);return Response.json({taskId:record.taskId,status:record.status,model:'minimax-h3-rh-enhanced',provider:'runninghub-enhanced',duration:record.promptSnapshot.submittedDuration,requestedDuration:record.promptSnapshot.requestedDuration,receiver:'server',outputNodeId:'91',callbackMode:'normalized-91'},{headers:{'Cache-Control':'private, no-store'}})}
    if(body.model==='seedance-2.5'){await requireNativeOwner();const record=await submitBytePlusVideo(body,new URL(request.url).origin);return Response.json({taskId:record.taskId,status:record.status,model:'seedance-2.5',provider:'byteplus',receiver:'server',outputNodeId:'91',tailNodes:['331','332','900','901','902','903']},{headers:{'Cache-Control':'private, no-store'}})}
    if (!acceptsWorkflowVideo(body.model)) return Response.json(WORKFLOW_ONLY_ERROR, { status: 400 });
    if ("workflow" in body || "workflowJson" in body || "nodeInfoList" in body) {
      return Response.json({ error: "只能调用平台已保存的工作流；不接受调用方改写工作流或直接覆盖节点列表", code: "WORKFLOW_OVERRIDE_FORBIDDEN", workflowId: RUNNINGHUB_WORKFLOW_ID }, { status: 400 });
    }
    const prompt = body.prompt?.trim();
    if (!prompt) return Response.json({ error: "提示词不能为空" }, { status: 400 });
    await assertReceiverReady();
    const files: UploadedAsset[] = Array.isArray(body.files) ? body.files.flatMap(item => {
      if (typeof item === "string") return [{ fileName: item }];
      return item && typeof item.fileName === "string" ? [{ fileName: item.fileName, mimeType: item.mimeType }] : [];
    }) : [];
    const workflow = await getWorkflowJson();
    const prepared = savedH3Inputs(workflow, prompt, files, { duration: body.duration, ratio: body.ratio, resolution: body.resolution });
    const nodeInfoList = prepared.nodeInfoList;
    if (!nodeInfoList.some(item => item.fieldValue===prompt)) {
      return Response.json({ error: "未识别到工作流提示词输入节点，请配置 RUNNINGHUB_PROMPT_NODE_ID 和 RUNNINGHUB_PROMPT_FIELD" }, { status: 422 });
    }
    const now=new Date().toISOString(),id='tk-workflow:'+crypto.randomUUID();
    const record:NativeWorkflowRecord={id,episodeId:'toolbox',shotId:id,shotIndex:0,status:'SUBMITTING',createdAt:now,updatedAt:now,promptSnapshot:{finalPrompt:prompt,workflowId:RUNNINGHUB_WORKFLOW_ID,settings:prepared.settings}};
    await claimNativeShot(record.episodeId,record.shotId,record);
    const webhookUrl=await prepareCapture(record,new URL(request.url).origin);
    const payload = unwrapData(await runningHubJson("/task/openapi/create", {
      workflowId: RUNNINGHUB_WORKFLOW_ID,
      nodeInfoList,
      addMetadata: true,
      instanceType: INSTANCE_TYPE,
      webhookUrl,
    })) as Record<string, unknown>;
    const taskId = String(payload.taskId || "");
    if (!taskId) return Response.json({ error: "TK 未返回 taskId" }, { status: 502 });
    record.taskId=taskId;record.status='QUEUED';await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,payload.netWssUrl||payload.wssUrl);
    return Response.json({ taskId, status: payload.taskStatus || payload.status || "QUEUED", model: "minimax-h3", receiver:'server', clientId: payload.clientId || "", workflowId: RUNNINGHUB_WORKFLOW_ID, instanceType: INSTANCE_TYPE, outputNodeId: "91", settings: prepared.settings, appliedInputs: nodeInfoList.map(x => ({ nodeId: x.nodeId, fieldName: x.fieldName })) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "任务提交失败" }, { status: 502 });
  }
}
