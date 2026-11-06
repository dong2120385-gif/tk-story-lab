import { getWorkflowJson, listWorkflowInputs, RUNNINGHUB_WORKFLOW_ID } from "@/lib/runninghub";
import {requireNativeOwner} from '@/lib/native-session';
import {savedH3Inputs} from '@/lib/h3-saved-workflow';

export const runtime = "edge";

export async function GET(request: Request) {
  if (!process.env.RUNNINGHUB_CN_API_KEY && !process.env.RUNNINGHUB_API_KEY) {
    return Response.json({ configured: false, workflowId: RUNNINGHUB_WORKFLOW_ID, inputs: [] });
  }
  try {
    const query = new URL(request.url).searchParams, includeGraph = query.get("include") === "graph",check=query.get('check')==='1';
    if(includeGraph||check){try{await requireNativeOwner()}catch{return Response.json({error:'请以 TK 所有者身份读取完整工作流。'},{status:403})}}
    const workflow = await getWorkflowJson();
    const validation=check?['480p','768p','1024p','1080p'].flatMap(resolution=>['16:9','9:16'].map(ratio=>{const prepared=savedH3Inputs(workflow,'H3G1 readonly parameter validation',[],{duration:30,resolution,ratio});return{...prepared.settings,inputs:prepared.nodeInfoList.map(item=>({nodeId:item.nodeId,fieldName:item.fieldName}))}})):undefined;
    return Response.json({ configured: true, workflowId: RUNNINGHUB_WORKFLOW_ID, inputs: listWorkflowInputs(workflow), ...(includeGraph ? { workflow } : {}),...(check?{inferenceSubmitted:false,validation}:{}) },{headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    return Response.json({ configured: true, workflowId: RUNNINGHUB_WORKFLOW_ID, inputs: [], error: error instanceof Error ? error.message : "读取工作流失败" }, { status: 502 });
  }
}
