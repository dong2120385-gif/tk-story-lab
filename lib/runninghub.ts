import {ruMemberTaskJson} from './ru-agent-server';

export const RUNNINGHUB_WORKFLOW_ID = process.env.RUNNINGHUB_WORKFLOW_ID || "2111873804908716033";
export const RUNNINGHUB_API_BASE = process.env.RUNNINGHUB_API_BASE || "https://www.runninghub.cn";
export const RUNNINGHUB_SEEDANCE_API_BASE = process.env.RUNNINGHUB_SEEDANCE_API_BASE || "https://www.runninghub.cn";

export type NodeOverride = { nodeId: string; fieldName: string; fieldValue: unknown };
export type WorkflowInput = { nodeId: string; classType: string; title: string; fields: string[] };
export type UploadedAsset = { fileName: string; mimeType?: string };

type JsonObject = Record<string, unknown>;

function key() {
  const domestic = /(^|\.)runninghub\.cn$/i.test(new URL(RUNNINGHUB_API_BASE).hostname);
  const value = (domestic ? process.env.RUNNINGHUB_CN_API_KEY : process.env.RUNNINGHUB_API_KEY)?.trim();
  if (!value) throw new Error(`${domestic ? "RUNNINGHUB_CN_API_KEY" : "RUNNINGHUB_API_KEY"} 尚未配置`);
  return value;
}

function modelKey() {
  const value = (process.env.RUNNINGHUB_SEEDANCE_API_KEY || process.env.RUNNINGHUB_MODEL_API_KEY || process.env.RUNNINGHUB_API_KEY)?.trim();
  if (!value) throw new Error("RUNNINGHUB_MODEL_API_KEY 尚未配置");
  return value;
}

async function parseResponse(response: Response, acceptedCodes = [0]) {
  const text = await response.text();
  let payload: unknown;
  try {
    const lossless = text.replace(/("(?:taskId|parentTaskId|jobId)"\s*:\s*)(\d{16,})/g, '$1"$2"');
    payload = JSON.parse(lossless);
  } catch { throw new Error(`TK 返回了非 JSON 响应（HTTP ${response.status}）`); }
  const root = payload as JsonObject;
  if (!response.ok) throw new Error(String(root.message || root.msg || root.errorMessage || `TK HTTP ${response.status}`));
  if (typeof root.code === "number" && !acceptedCodes.includes(root.code)) {
    throw new Error(String(root.message || root.msg || root.errorMessage || `TK 错误 ${root.code}`));
  }
  return payload;
}

export async function runningHubMemberJson(path: string, body: JsonObject, acceptedCodes = [0]) {
  if (new URL(RUNNINGHUB_API_BASE).hostname !== "www.runninghub.cn") throw new Error("H3G1 会员通道仅允许国内站");
  return ruMemberTaskJson(path, body, acceptedCodes);
}

export async function runningHubJson(path: string, body: JsonObject, acceptedCodes = [0]) {
  const apiKey = key();
  return parseResponse(await fetch(`${RUNNINGHUB_API_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, apiKey }),
    cache: "no-store",
    signal: AbortSignal.timeout(['/task/openapi/status','/task/openapi/outputs'].includes(path)?8000:45000),
  }), acceptedCodes);
}

export async function runningHubAuthorizedJson(path: string, body: JsonObject, acceptedCodes = [0]) {
  const apiKey = modelKey();
  return parseResponse(await fetch(`${RUNNINGHUB_SEEDANCE_API_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  }), acceptedCodes);
}

export async function runningHubGet(path: string, query: Record<string, string>, acceptedCodes = [0]) {
  const apiKey = key();
  const url = new URL(path, `${RUNNINGHUB_API_BASE.replace(/\/$/, "")}/`);
  Object.entries({ ...query, apiKey }).forEach(([name, value]) => url.searchParams.set(name, value));
  return parseResponse(await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  }), acceptedCodes);
}

export async function runningHubModelJson(path: string, body: JsonObject, acceptedCodes = [0]) {
  const apiKey = modelKey();
  return parseResponse(await fetch(`${RUNNINGHUB_SEEDANCE_API_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, apiKey }),
    cache: "no-store",
  }), acceptedCodes);
}

export async function uploadTKFile(file: File) {
  const apiKey = key();
  const form = new FormData();
  form.append("file", file, file.name);
  return parseResponse(await fetch(`${RUNNINGHUB_API_BASE}/openapi/v2/media/upload/binary`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    cache: "no-store",
  }));
}

function unwrapWorkflow(payload: unknown): JsonObject {
  let value: unknown = payload;
  for (let i = 0; i < 5; i++) {
    if (typeof value === "string") {
      try { value = JSON.parse(value); continue; } catch { break; }
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) break;
    const object = value as JsonObject;
    const next = object.data ?? object.workflow ?? object.prompt ?? object.json;
    if (next && next !== value) { value = next; continue; }
    break;
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}

export async function getWorkflowJson() {
  return unwrapWorkflow(await runningHubJson("/api/openapi/getJsonApiFormat", { workflowId: RUNNINGHUB_WORKFLOW_ID }));
}

export function listWorkflowInputs(workflow: JsonObject): WorkflowInput[] {
  return Object.entries(workflow).flatMap(([nodeId, value]) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const node = value as JsonObject;
    const inputs = node.inputs && typeof node.inputs === "object" && !Array.isArray(node.inputs) ? node.inputs as JsonObject : {};
    return [{
      nodeId,
      classType: String(node.class_type || node.classType || ""),
      title: String((node._meta as JsonObject | undefined)?.title || node.title || ""),
      fields: Object.keys(inputs),
    }];
  });
}

function configuredOverrides(prompt: string, assets: UploadedAsset[]) {
  const result: NodeOverride[] = [];
  const promptNodeId = process.env.RUNNINGHUB_PROMPT_NODE_ID?.trim();
  const promptField = process.env.RUNNINGHUB_PROMPT_FIELD?.trim() || "prompt";
  if (promptNodeId) result.push({ nodeId: promptNodeId, fieldName: promptField, fieldValue: prompt });
  const imageField = process.env.RUNNINGHUB_IMAGE_FIELD?.trim() || "image";
  const ids = (process.env.RUNNINGHUB_IMAGE_NODE_IDS || "").split(",").map(x => x.trim()).filter(Boolean);
  const images = assets.filter(asset => asset.mimeType?.startsWith("image/") || !asset.mimeType);
  if (images.length) ids.forEach((nodeId, i) => result.push({ nodeId, fieldName: imageField, fieldValue: images[Math.min(i, images.length - 1)].fileName }));
  return result;
}

function connectedImageNodes(workflow: JsonObject, nodes: WorkflowInput[]) {
  const h3 = Object.values(workflow).find(value => value && typeof value === "object" && !Array.isArray(value) && /minimax.*h3.*reference.*video/i.test(String((value as JsonObject).class_type || (value as JsonObject).classType || ""))) as JsonObject | undefined;
  const loadImages = nodes.filter(node => /loadimage/i.test(node.classType.replace(/[^a-z]/gi, "")) && node.fields.includes("image"));
  if (!h3) return loadImages;
  const inputs = h3.inputs && typeof h3.inputs === "object" && !Array.isArray(h3.inputs) ? h3.inputs as JsonObject : {};
  const connected: WorkflowInput[] = [], included = new Set<string>();
  const walk = (nodeId: string, visited: Set<string>) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const loader = loadImages.find(node => node.nodeId === nodeId);
    if (loader) { if (!included.has(nodeId)) { included.add(nodeId); connected.push(loader); } return; }
    const node = workflow[nodeId] as JsonObject | undefined;
    if (!node || !node.inputs || typeof node.inputs !== "object" || Array.isArray(node.inputs)) return;
    for (const value of Object.values(node.inputs as JsonObject)) if (Array.isArray(value) && (typeof value[0] === "string" || typeof value[0] === "number")) walk(String(value[0]), visited);
  };
  Object.entries(inputs).filter(([field]) => /^ref_images\.ref_image_\d+$/.test(field)).sort(([left], [right]) => Number(left.match(/\d+$/)?.[0] || 0) - Number(right.match(/\d+$/)?.[0] || 0)).forEach(([,value]) => { if (Array.isArray(value)) walk(String(value[0]), new Set()); });
  return connected;
}

export function buildNodeOverrides(workflow: JsonObject, prompt: string, assets: UploadedAsset[]) {
  const fixed = configuredOverrides(prompt, assets);
  const nodes = listWorkflowInputs(workflow);
  const promptFields = ["prompt", "text", "positive", "description", "scene_prompt", "prompt_text"];
  const promptNode = nodes
    .filter(node => !/negative|负面|反向/i.test(`${node.title} ${node.classType}`))
    .map(node => ({ node, field: promptFields.find(field => node.fields.includes(field)) }))
    .find(item => item.field && /prompt|text|h3|minimax|提示词|描述/i.test(`${item.node.title} ${item.node.classType} ${item.field}`));
  const result: NodeOverride[] = [...fixed];
  if (!fixed.some(item => item.fieldValue === prompt) && promptNode?.field) result.push({ nodeId: promptNode.node.nodeId, fieldName: promptNode.field, fieldValue: prompt });
  const imageNodes = connectedImageNodes(workflow, nodes);
  const audioNodes = nodes.filter(node => /loadaudio/i.test(node.classType.replace(/[^a-z]/gi, "")) && node.fields.includes("audio"));
  const images = assets.filter(asset => asset.mimeType?.startsWith("image/") || !asset.mimeType);
  const audios = assets.filter(asset => asset.mimeType?.startsWith("audio/"));
  const configuredImageIds = (process.env.RUNNINGHUB_IMAGE_NODE_IDS || "").split(",").map(value => value.trim()).filter(Boolean);
  if (images.length && !configuredImageIds.length) imageNodes.forEach((node, index) => {
    const asset = images[Math.min(index, images.length - 1)];
    result.push({ nodeId: node.nodeId, fieldName: "image", fieldValue: asset.fileName });
  });
  audios.forEach((asset, index) => {
    const node = audioNodes[index];
    if (!node) return;
    result.push({ nodeId: node.nodeId, fieldName: "audio", fieldValue: asset.fileName });
  });
  return result;
}

export function unwrapData(payload: unknown) {
  if (!payload || typeof payload !== "object") return payload;
  const object = payload as JsonObject;
  return object.data ?? payload;
}
