import { unwrapData, uploadTKFile } from "@/lib/runninghub";
import { env } from "cloudflare:workers";
import { persistStoredImage } from "@/lib/stored-image";

export const runtime = "edge";

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "缺少上传文件" }, { status: 400 });
    if (file.size > 100 * 1024 * 1024) return Response.json({ error: "单个文件不能超过 100MB" }, { status: 413 });
    const projectId=String(form.get("projectId")||""),episodeId=String(form.get("episodeId")||""),assetType=String(form.get("assetType")||""),assetName=String(form.get("assetName")||"");
    const data = unwrapData(await uploadTKFile(file)) as Record<string, unknown>;
    let stableUrl="";
    if(env.BUCKET&&projectId&&episodeId&&assetType&&assetName){stableUrl=(await persistStoredImage(env.BUCKET,file,projectId,episodeId,assetType,assetName)).stableUrl}
    return Response.json({ fileName: data.fileName, downloadUrl: data.download_url || data.downloadUrl, stableUrl, type: data.type || data.fileType });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "上传失败" }, { status: 502 });
  }
}
