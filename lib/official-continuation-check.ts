export const OFFICIAL_EPISODE_ID = "2109198407426576387";
export const ACCEPTED_PREVIOUS_TASK_ID = "2111868713018089473";
type Row = Record<string, any>;
type Post = (path: string, body: Record<string, unknown>) => Promise<any>;
function rows(value: any, keys: string[]): Row[] {
  if (Array.isArray(value)) return value;
  for (const key of keys) if (Array.isArray(value?.[key])) return value[key];
  return [];
}
// Fixed project and read-only upstream endpoints only. No generation fallback.
export async function inspectOfficialContinuation(post: Post) {
  const studio = await post("/aivideo/episodes/studio-data", { episodeId: OFFICIAL_EPISODE_ID });
  const sceneData = await post("/aivideo/scenes/list", { episodeId: OFFICIAL_EPISODE_ID });
  const scenes = rows(sceneData, ["scenes", "list", "records", "items", "rows", "content"]);
  const shots: Row[] = [];
  for (const scene of scenes) {
    const sceneId = String(scene.id || scene.sceneId || "");
    if (!/^\d{16,22}$/.test(sceneId)) throw new Error("官方返回的场次编号无效，已停止核对");
    const result = await post("/aivideo/shots/list", { id: sceneId, sceneId, episodeId: OFFICIAL_EPISODE_ID });
    shots.push(...rows(result, ["shots", "list", "records", "items", "rows", "content"]));
  }
  let models: { id: string; name: string; imageInputPresent: boolean }[] = [];
  let catalogError = "";
  try {
    const catalog = await post("/aivideo/runninghub-models/options", { capability: "VIDEO" });
    models = rows(catalog, ["apps", "list", "records", "items"]).filter(row => /minimax.?h3|MiniMax H3/i.test(`${row.name || ""} ${row.nameEn || ""} ${row.appKey || ""}`)).map(row => ({
      id: String(row.id || ""), name: String(row.name || row.nameEn || row.appKey || "H3"),
      imageInputPresent: /imageUrls/i.test(typeof row.requestTemplate === "string" ? row.requestTemplate : JSON.stringify(row.requestTemplate || []))
    }));
  } catch { catalogError = "已读到工程，但模型目录暂未取得，不能据此确认续画能力"; }
  let previousVideoCount = 0;
  let acceptedSourceLinked = false;
  let historyChecked = false;
  if (shots[1]?.id) {
    const history = await post("/aivideo/shot-videos/list", { id: String(shots[1].id), offset: 0, limit: 20 });
    const videos = rows(history, ["shotVideos", "list", "records", "items"]);
    previousVideoCount = videos.length;
    acceptedSourceLinked = videos.some(video => String(video.taskId || video.generatingTask?.taskId || "") === ACCEPTED_PREVIOUS_TASK_ID);
    historyChecked = true;
  }
  return {
    checkedAt: new Date().toISOString(), apiReachable: true, authenticationVerified: true,
    projectId: String(studio.projectId || ""), episodeId: OFFICIAL_EPISODE_ID,
    sceneCount: scenes.length, shotCount: shots.length,
    models, catalogError, historyChecked, previousVideoCount, acceptedSourceLinked,
    acceptedPreviousTaskId: ACCEPTED_PREVIOUS_TASK_ID,
    generationEnabled: false, generationSubmitted: false,
    continuationMode: "last_frame", continuationSubmissionVerified: false,
    reasons: [
      "本次仅验证服务端鉴权和只读工程/模型/视频查询，尚未提交官方续画",
      acceptedSourceLinked ? "找到同任务关联仍需核对原片哈希、末帧和实际提交素材" : "尚未核实官方前镜记录对应你选定的 H3 第二镜，不能自动用其他视频替代",
      "不能用工作流会员权益或目录价格推断 RH 剧场本次生成免扣费"
    ]
  };
}
