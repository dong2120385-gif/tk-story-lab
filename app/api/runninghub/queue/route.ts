import {RUNNINGHUB_API_BASE,runningHubJson} from "@/lib/runninghub";
import type {VideoQueueStatus} from "@/lib/video-queue";

export const runtime="edge";
export async function GET(request:Request){
 const result:VideoQueueStatus={available:null},taskId=new URL(request.url).searchParams.get("taskId")||"";
 const domestic=/(^|\.)runninghub\.cn$/i.test(new URL(RUNNINGHUB_API_BASE).hostname),key=(domestic?process.env.RUNNINGHUB_CN_API_KEY:process.env.RUNNINGHUB_API_KEY)?.trim();if(!key)return Response.json({error:"RunningHub 尚未配置"},{status:503});
 await Promise.all([
  (async()=>{try{const response=await fetch(`${RUNNINGHUB_API_BASE}/openapi/v2/queue/status`,{headers:{Authorization:`Bearer ${key}`},cache:"no-store"});const payload=await response.json() as {code?:number;data?:Record<string,unknown>};if(!response.ok||payload.code!==0||!payload.data)return;const data=payload.data,limit=Number(data.concurrentLimit),running=Number(data.runningCount),queued=Number(data.queuedCount),total=Number(data.totalCurrentTasks??running+queued);if(limit>0&&Number.isFinite(total)){result.available=total<limit;result.concurrentLimit=limit;if(Number.isFinite(running))result.runningCount=running;if(Number.isFinite(queued))result.queuedCount=queued}}catch{}})(),
  (async()=>{if(!/^\d{16,22}$/.test(taskId))return;try{const payload=await runningHubJson("/task/openapi/outputs",{taskId},[0,804,805,813]) as {code?:number;data?:unknown};result.activeTaskId=taskId;result.activeTaskStatus=payload.code===805?"FAILED":payload.code===813?"QUEUED":payload.code===804?"RUNNING":payload.code===0?"SUCCESS":"UNKNOWN"}catch{result.activeTaskStatus="UNKNOWN"}})(),
 ]);
 return Response.json(result,{headers:{"Cache-Control":"no-store"}});
}
