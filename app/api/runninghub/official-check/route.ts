import { storyPost } from "@/lib/runninghub-story";
import { inspectOfficialContinuation } from "@/lib/official-continuation-check";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    return Response.json(await inspectOfficialContinuation(storyPost), { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Do not forward raw upstream errors that might contain credential material.
    return Response.json({ apiReachable: false, authenticationVerified: false, generationEnabled: false, generationSubmitted: false,
      error: "官方工程只读核对未完成，请检查服务端 RH 剧场登录凭据或工程访问权限；未提交生成" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
