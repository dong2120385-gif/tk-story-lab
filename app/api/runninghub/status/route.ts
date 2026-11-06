import { runningHubJson, runningHubModelJson, unwrapData, RUNNINGHUB_WORKFLOW_ID } from "@/lib/runninghub";
import {findNativeTask} from '@/lib/native-workflow-ledger';
import {syncNativeVideo,nativeQueryView} from '@/lib/native-workflow-status';
import {syncBytePlusVideo} from '@/lib/byteplus-video';
import {syncRhEnhancedVideo} from '@/lib/rh-enhanced-video';

export const runtime = "edge";

async function queryTask(taskId?: string, model: "minimax-h3-rh-enhanced" | "minimax-h3" | "seedance-2.5" = "minimax-h3") {
  try {
    if (!taskId) return Response.json({ error: "缺少 taskId" }, { status: 400 });
    const native=await findNativeTask(taskId);if(native){const synced=native.provider==='byteplus'?await syncBytePlusVideo(taskId):native.provider==='runninghub-enhanced'?await syncRhEnhancedVideo(taskId):await syncNativeVideo(native);return Response.json({code:0,data:nativeQueryView(synced)},{headers:{'Cache-Control':'private, no-store'}})}
    if (model === "seedance-2.5") {
      const payload = await runningHubModelJson("/openapi/v2/query", { taskId }) as Record<string, unknown>;
      const data = unwrapData(payload);
      const statusObject = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
      const results = Array.isArray(statusObject.results) ? statusObject.results : Array.isArray(data) ? data : [];
      return Response.json({ ...payload, data: { ...statusObject, status: String(statusObject.status || payload.status || "RUNNING").toUpperCase(), results } }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
    }
    // `/task/openapi/create` 的任务必须从同一套 ComfyUI OpenAPI 输出接口查询。
    // `/openapi/v2/query` 属于模型 API，拿这里的 taskId 查询会误报 FAILED/NOT_FOUND。
    const payload = await runningHubJson("/task/openapi/outputs", { taskId }, [0, 804, 805, 813]) as Record<string, unknown>;
    const code = Number(payload.code ?? 0);
    const data = unwrapData(payload);
    const statusObject = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
    const outputs = Array.isArray(data) ? data : Array.isArray(statusObject.results) ? statusObject.results : Array.isArray(statusObject.outputs) ? statusObject.outputs : [];
    const status = code === 804 ? "RUNNING" : code === 813 ? "QUEUED" : code === 805 ? "FAILED" : code === 0 || outputs.length ? "SUCCESS" : "RUNNING";
    const preferred = outputs.filter(item => {
      if (!item || typeof item !== "object") return false;
      const row = item as Record<string, unknown>;
      return String(row.nodeId || "") === "91" && /mp4|video/i.test(String(row.fileType || row.outputType || row.fileUrl || row.url || ""));
    });
    const results = preferred;
    return Response.json({ ...payload, data: { ...statusObject, workflowId: RUNNINGHUB_WORKFLOW_ID, outputNodeId: "91", status, results, recoveredFromOutputs: results.length > 0, failedReason: code === 805 ? statusObject.failedReason || payload.msg || "TK 工作流执行失败" : undefined } }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "状态查询失败";
    if (/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/i.test(message)) {
      return Response.json({ code: "TASK_NOT_FOUND", error: "TK 找不到该任务，任务可能已过期或不属于当前 API Key" }, { status: 404, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
    }
    return Response.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const { taskId, model } = await request.json() as { taskId?: string; model?: "minimax-h3-rh-enhanced" | "minimax-h3" | "seedance-2.5" };
  return queryTask(taskId, model);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const model=url.searchParams.get("model");return queryTask(url.searchParams.get("taskId") || undefined, model === "seedance-2.5" ? "seedance-2.5" : model === "minimax-h3-rh-enhanced" ? "minimax-h3-rh-enhanced" : "minimax-h3");
}
