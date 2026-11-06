import { runningHubAuthorizedJson, unwrapData } from "@/lib/runninghub";
import {AGNES_IMAGE_ID} from '@/lib/agnes-image-model';
import {startAgnesImage,queryAgnesImage} from '@/lib/native-agnes-images';
import {requireNativeOwner} from '@/lib/native-session';

export const runtime = "edge";

type Body = {
  action?: "generate" | "upscale" | "query";
  prompt?: string;
  aspectRatio?: string;
  imageUrl?: string;
  taskId?: string;
  model?:string;
  resolution?:string;
  referenceImageUrls?:string[];
};

function taskIdOf(payload: unknown) {
  const data = unwrapData(payload) as Record<string, unknown>;
  return String(data?.taskId || data?.task_id || (payload as Record<string, unknown>)?.taskId || "");
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Body;
    if(body.model===AGNES_IMAGE_ID&&body.action!=='query'&&body.action!=='upscale'){await requireNativeOwner();return Response.json(await startAgnesImage(request,{prompt:body.prompt,aspectRatio:body.aspectRatio==='match_input_image'?undefined:body.aspectRatio,resolution:body.resolution,referenceImageUrls:body.referenceImageUrls|| (body.imageUrl?[body.imageUrl]:[])}));}
    if(body.action==='query'&&body.taskId?.startsWith('tk-agnes:')){await requireNativeOwner();return Response.json(await queryAgnesImage(request,body.taskId),{headers:{'Cache-Control':'no-store'}});}
    if (body.action === "query") {
      if (!body.taskId) return Response.json({ error: "缺少图片任务 ID" }, { status: 400 });
      return Response.json(await runningHubAuthorizedJson("/openapi/v2/query", { taskId: body.taskId }, [0, 804, 805, 813]), { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "upscale") {
      if (!body.imageUrl) return Response.json({ error: "缺少待超分图片" }, { status: 400 });
      const endpoint = process.env.RUNNINGHUB_IMAGE_UPSCALE_ENDPOINT || "/openapi/v2/topazlabs/image-gigapixel-standard-2";
      const payload = await runningHubAuthorizedJson(endpoint, {
        imageUrl: body.imageUrl,
        scale: "2x",
        subjectDetection: "All",
        faceEnhancement: true,
      });
      const taskId = taskIdOf(payload);
      if (!taskId) throw new Error("Topaz 已接收请求但未返回任务 ID");
      return Response.json({ taskId, model: "topazlabs-image-gigapixel-standard-2", scale: "2x" });
    }

    const prompt = String(body.prompt || "").trim();
    if (!prompt) return Response.json({ error: "请输入图片提示词" }, { status: 400 });
    const endpoint = process.env.RUNNINGHUB_IMAGE_ENDPOINT || "/openapi/v2/rhart-image-v1/text-to-image";
    const payload = await runningHubAuthorizedJson(endpoint, {
      prompt,
      model: "flux-kontext-pro",
      aspectRatio: body.aspectRatio || (body.imageUrl ? "match_input_image" : "16:9"),
      numImages: 1,
      ...(body.imageUrl ? { imageUrl: body.imageUrl } : {}),
    });
    const taskId = taskIdOf(payload);
    if (!taskId) throw new Error("FLUX Kontext Pro 已接收请求但未返回任务 ID");
    return Response.json({ taskId, model: "flux-kontext-pro" });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "图片任务提交失败" }, { status: 502 });
  }
}
