import { unwrapData, uploadTKFile } from "@/lib/runninghub";

export const runtime = "edge";

type RemoteReference = { url?: string; name?: string; mimeType?: string };

function allowedReferenceUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:") return null;
    if (!["xiaoyaoyou.com", "runninghub.ai", "runninghub.cn"].some(domain => host === domain || host.endsWith(`.${domain}`))) return null;
    return url;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { references?: RemoteReference[] };
    const references = (Array.isArray(body.references) ? body.references : []).map(reference => ({ reference, url: allowedReferenceUrl(String(reference.url || "")) })).filter((item): item is { reference: RemoteReference; url: URL } => Boolean(item.url)).slice(0, 9);
    if (!references.length) return Response.json({ assets: [] });
    const assets = [];
    for (const [index, item] of references.entries()) {
      const { reference, url } = item;
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(`参考图下载失败（HTTP ${response.status}）`);
      const mimeType = String(response.headers.get("content-type") || reference.mimeType || "image/png").split(";")[0];
      if (!mimeType.startsWith("image/")) throw new Error("远程素材不是图片");
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > 20 * 1024 * 1024) throw new Error("单张参考图不能超过 20MB");
      const extension = mimeType.split("/")[1]?.replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "png";
      const safeName = String(reference.name || `shot-reference-${index + 1}`).replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(0, 80);
      const file = new File([bytes], `${safeName}.${extension}`, { type: mimeType });
      const data = unwrapData(await uploadTKFile(file)) as Record<string, unknown>;
      if (!data.fileName) throw new Error("TK 未返回参考图文件名");
      assets.push({ fileName: String(data.fileName), mimeType, name: String(reference.name || `参考图${index + 1}`) });
    }
    return Response.json({ assets });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "参考图转存失败" }, { status: 502 });
  }
}
