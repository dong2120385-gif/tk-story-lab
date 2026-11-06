import { RUNNINGHUB_API_BASE } from "@/lib/runninghub";

export const runtime = "edge";

const MEDIA_PARAMS = ["filename", "subfolder", "type", "format", "frame_rate"] as const;
const ROUTING_PARAMS = ["c_host", "c_port", "clientId", "workflowId", "target"] as const;

function isSafeRunningHost(url: URL) {
  if (!["http:", "https:"].includes(url.protocol)) return false;
  const host = url.hostname.toLowerCase();
  return host !== "localhost" && host !== "127.0.0.1" && host !== "0.0.0.0" && host !== "::1";
}

function copyParams(from: URLSearchParams, to: URLSearchParams, keys: readonly string[]) {
  for (const key of keys) {
    const value = from.get(key);
    if (value) to.set(key, value);
  }
}

export async function GET(request: Request) {
  try {
    const incoming = new URL(request.url);
    const filename = incoming.searchParams.get("filename")?.trim();
    const auth = incoming.searchParams.get("auth")?.trim();
    const suppliedIdentify = incoming.searchParams.get("identify")?.trim() || "";
    const clientId = incoming.searchParams.get("clientId")?.trim() || "";
    const identify = suppliedIdentify && suppliedIdentify !== clientId ? suppliedIdentify : "";
    if (!filename || !auth) return Response.json({ error: "缺少 TK 成品地址参数" }, { status: 400 });

    const headers = new Headers({ "Rh-Comfy-Auth": auth });
    if (identify) headers.set("Rh-Identify", identify);
    const range = request.headers.get("range");
    if (range) headers.set("range", range);

    const candidates: URL[] = [];
    const target = incoming.searchParams.get("target");
    if (target) {
      try {
        const targetUrl = new URL(target);
        if (isSafeRunningHost(targetUrl)) {
          const direct = new URL("/view", targetUrl);
          copyParams(incoming.searchParams, direct.searchParams, MEDIA_PARAMS);
          direct.searchParams.set("Rh-Comfy-Auth", auth);
          if (identify) direct.searchParams.set("Rh-Identify", identify);
          candidates.push(direct);
        }
      } catch {}
    }
    // The ComfyUI iframe resolves `/view` against the same regional TK
    // origin that created the task.  Using the .cn origin for a .ai task returns
    // 404 even though node #91 has a valid preview in the workflow.
    const gateway = new URL("/view", `${RUNNINGHUB_API_BASE.replace(/\/$/, "")}/`);
    copyParams(incoming.searchParams, gateway.searchParams, [...MEDIA_PARAMS, ...ROUTING_PARAMS]);
    gateway.searchParams.set("Rh-Comfy-Auth", auth);
    if (identify) gateway.searchParams.set("Rh-Identify", identify);
    candidates.push(gateway);

    let response: Response | null = null;
    for (const upstream of candidates) {
      const attempt = await fetch(upstream, { headers, cache: "no-store" });
      if (attempt.ok || attempt.status === 206) { response = attempt; break; }
      response = attempt;
    }
    if (!response) return Response.json({ error: "TK 成品地址不可用" }, { status: 502 });
    if (!response.ok && response.status !== 206) return Response.json({ error: `TK 成品读取失败（${response.status}）` }, { status: 502 });
    const forwarded = new Headers();
    for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = response.headers.get(name);
      if (value) forwarded.set(name, value);
    }
    // Node #91 can expose its filename a moment before the MP4 moov atom is
    // finalized. Never cache that transient response as the finished asset.
    forwarded.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return new Response(response.body, { status: response.status, headers: forwarded });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取 #91 成品视频失败" }, { status: 502 });
  }
}
