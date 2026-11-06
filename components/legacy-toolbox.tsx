"use client";

import { useEffect, useRef, useState } from "react";
import { AppNav } from "@/components/app-nav";
import { loadProjects, saveProjects } from "@/lib/story-store";
import { archiveVideo as archiveWorkflowVideo,loadAssets,loadAssetBlob,upsertAsset } from "@/lib/asset-store";
import { H3_VIDEO_SPECS, h3VideoRequest } from "@/lib/video-generation-settings";
import {waitForVideoQueue,type VideoQueueStatus} from "@/lib/video-queue";
import {openH3WorkflowStream} from "@/lib/h3-workflow-stream";
import {AGNES_IMAGE_ID,AGNES_IMAGE_NAME} from '@/lib/agnes-image-model';
import {ensureAgnesSession} from '@/lib/agnes-session';

type Reference = { id: string; file: File; url: string };
type LinkedReference = { fileName: string; mimeType: string; name: string; downloadUrl?: string };
type Result = { url: string; outputType?: string };
type Shot = { id: number; status: string; prompt: string; taskId?: string; taskStartedAt?: number; result?: Result };
type WorkflowInput = { nodeId: string; classType: string; title: string; fields: string[] };

const WORKFLOW_ID = "2111873804908716033";
const RUNNING_MODE = "Plus（48GB）";
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const formatElapsed = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

async function json(response: Response) {
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.error || `请求失败（${response.status}）`);
  return data;
}

function errorText(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === "string") {
    if (/APIKEY_TASK_NOT_FOUND|TASK_NOT_FOUND/i.test(value)) return "TK 找不到该任务，旧任务可能已过期或不属于当前 API Key；请重新生成";
    if (/APIKEY_INVALID|INVALID_API_KEY|UNAUTHORIZED/i.test(value)) return "TK API Key 无效或已过期，请更新服务端配置";
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (!value) return "";
  if (Array.isArray(value)) return value.map(errorText).filter(Boolean).join("；");
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    for (const key of ["errorMessage", "failedReason", "taskErrorMessages", "errorDetails", "message", "msg", "exception_message", "details", "reason", "promptTips", "error", "node_errors"]) {
      if (object[key]) { const nested = errorText(object[key]); if (nested) return nested; }
    }
    if (!Object.keys(object).length) return "";
    try { return JSON.stringify(value); } catch { return "TK 返回了无法解析的错误"; }
  }
  return String(value);
}

function preferredResult(results: Array<Record<string, unknown>>) {
  return results.find(item => String(item.nodeId || "") === "91" && /mp4|video/i.test(String(item.fileType || item.outputType || item.fileUrl || item.url || "")));
}

export default function Toolbox() {
  const [type, setType] = useState("视频生成");
  const [videoSettings,setVideoSettings]=useState({duration:15,spec:"16:9 / 768p"});
  const [imageAspect,setImageAspect]=useState("16:9");
  const [imageModel,setImageModel]=useState('flux-kontext-pro'),[imageResolution,setImageResolution]=useState('1k');
  const [imagePurpose,setImagePurpose]=useState<"分镜图"|"角色"|"场景"|"道具">("分镜图");
  const [upscaling,setUpscaling]=useState(false);
  const [prompt, setPrompt] = useState("");
  const [refs, setRefs] = useState<Reference[]>([]);
  const [linkedRefs, setLinkedRefs] = useState<LinkedReference[]>([]);
  const [shots, setShots] = useState<Shot[]>([{ id: 1, status: "待生成", prompt: "" }]);
  const [cachedVideo,setCachedVideo]=useState<{taskId:string;url:string}|null>(null);
  const [selected, setSelected] = useState(1);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [workflowInputs, setWorkflowInputs] = useState<WorkflowInput[]>([]);
  const [workflowError, setWorkflowError] = useState("");
  const [busy, setBusy] = useState(false);
  const [queueWaiting,setQueueWaiting]=useState(false);
  const queueAbort=useRef<AbortController|null>(null);
  useEffect(()=>()=>queueAbort.current?.abort(),[]);
  const [elapsed, setElapsed] = useState(0);
  const [timing, setTiming] = useState(false);
  const [timerStartedAt, setTimerStartedAt] = useState(0);
  const [error, setError] = useState("");
  const [projectTitle, setProjectTitle] = useState("默认项目");
  const [episodeTitle, setEpisodeTitle] = useState("第1集");
  const [tailFrameEnabled, setTailFrameEnabled] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const contextRef = useRef({ projectId: "", episodeId: "", shotId: "" });
  const autoStartRef = useRef(false);
  const current = shots.find(shot => shot.id === selected) || shots[0];
  useEffect(()=>{let cancelled=false,objectUrl="";setCachedVideo(null);const saved=current?.taskId?loadAssets().find(asset=>asset.type==="video"&&asset.taskId===current.taskId):undefined;if(saved?.blobKey)void loadAssetBlob(saved.blobKey).then(blob=>{if(!blob||cancelled)return;objectUrl=URL.createObjectURL(blob);setCachedVideo({taskId:current.taskId!,url:objectUrl})});return()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl)}},[current?.taskId,current?.result?.url]);

  useEffect(() => {
    if (!timing || !timerStartedAt) return;
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [timing, timerStartedAt]);

  function persistGeneration(patch: { taskId?: string; taskStartedAt?: number; status?: "生成中"|"已完成"|"生成失败"; resultUrl?: string }) {
    const context = contextRef.current;
    if (!context.projectId || !context.episodeId || !context.shotId) return;
    const all = loadProjects();
    saveProjects(all.map(project => project.id !== context.projectId ? project : ({
      ...project,
      episodes: project.episodes.map(episode => episode.id !== context.episodeId ? episode : ({
        ...episode,
        shots: episode.shots.map(shot => shot.id !== context.shotId ? shot : ({ ...shot, ...patch })),
      })),
    })));
  }

  async function archiveVideo(url: string, taskId: string) { const context=contextRef.current; return archiveWorkflowVideo(url,{type:"video",name:`${projectTitle} · ${episodeTitle} · ${context.shotId||"镜头"}`,url,mimeType:"video/mp4",projectId:context.projectId,episodeId:context.episodeId,shotId:context.shotId,taskId}); }

  useEffect(() => {
    let cancelled = false,callbackUrl="",noVideoSince=0;let closeResumeStream=()=>{};
    const query = new URLSearchParams(location.search);
    contextRef.current = { projectId: query.get("project") || "", episodeId: query.get("episode") || "", shotId: query.get("shot") || "" };
    const suppliedPrompt = query.get("prompt");
    const project = loadProjects().find(item => item.id === query.get("project"));
    const episode = project?.episodes.find(item => item.id === query.get("episode"));
    const sourceShot = episode?.shots.find(item => item.id === query.get("shot"));
    try{const saved=JSON.parse(localStorage.getItem("rh-toolbox-video-settings-v1")||"{}");setVideoSettings({duration:Math.max(1,Math.min(30,Number(query.get("duration")||sourceShot?.h3Duration||sourceShot?.duration||saved.duration)||15)),spec:H3_VIDEO_SPECS.some(item=>item.value===saved.spec)?saved.spec:"16:9 / 768p"})}catch{}
    const previousPrompt = query.get("previousPrompt") || "";
    const continuity = query.get("tailFrame") === "1";
    try{const linked=JSON.parse(query.get("refs")||"[]");if(Array.isArray(linked))setLinkedRefs(linked.filter(item=>item?.fileName).slice(0,9))}catch{}
    const initialPrompt = suppliedPrompt || sourceShot?.prompt || "";
    setTailFrameEnabled(continuity);
    if (query.get("mode") === "image") setType("图片生成");
    const suppliedPurpose=query.get("purpose");
    if(["分镜图","角色","场景","道具"].includes(suppliedPurpose||""))setImagePurpose(suppliedPurpose as "分镜图"|"角色"|"场景"|"道具");
    setProjectTitle(query.get("projectTitle") || project?.title || "默认项目");
    setEpisodeTitle(query.get("episodeTitle") || episode?.title || "第1集");
    if (initialPrompt) {
      const linkedPrompt = continuity && previousPrompt ? `【尾帧衔接】承接上一镜头落幅，保持人物位置、朝向、动作和光线连续。上一镜头参考：${previousPrompt.slice(-360)}\n\n${initialPrompt}` : initialPrompt;
      setPrompt(linkedPrompt);
      setShots([{ id: 1, status: "待生成", prompt: linkedPrompt }]);
    }
    fetch("/api/runninghub/workflow").then(json).then(data => {
      setConfigured(Boolean(data.configured));
      setWorkflowInputs(Array.isArray(data.inputs) ? data.inputs : []);
      setWorkflowError("");
    }).catch(cause => {
      setConfigured(false);
      setWorkflowInputs([]);
      setWorkflowError(cause instanceof Error ? cause.message : "工作流读取失败");
    });
    const resumeTask = query.get("resumeTask") || sourceShot?.taskId;
    if (resumeTask) {
      const resumedAt = Number(query.get("taskStartedAt") || sourceShot?.taskStartedAt || Date.now());
      setTimerStartedAt(resumedAt);
      setElapsed(resumedAt > 0 ? Math.max(0, Math.floor((Date.now() - resumedAt) / 1000)) : 0);
      setTiming(true);
      setShots([{ id: 1, status: "查询任务", prompt: initialPrompt, taskId: resumeTask }]);
      void (async()=>{let statusErrors=0;try{const saved=loadAssets().find(asset=>asset.type==="video"&&asset.taskId===resumeTask);if(saved?.blobKey&&await loadAssetBlob(saved.blobKey)){if(cancelled)return;setShots([{id:1,status:"已完成（本地已归档）",prompt:initialPrompt,taskId:resumeTask,taskStartedAt:resumedAt,result:{url:saved.url||"",outputType:"mp4"}}]);closeResumeStream();setTiming(false);return}closeResumeStream=openH3WorkflowStream(sessionStorage.getItem(`rh-wss-${resumeTask}`)||"",url=>{callbackUrl=url});for(let attempt=0;attempt<180&&!cancelled;attempt++){
        let raw;
        try{raw=callbackUrl?{data:{status:"SUCCESS",results:[{nodeId:"91",fileUrl:callbackUrl,fileType:"mp4"}]}}:await json(await fetch("/api/runninghub/status",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({taskId:resumeTask}),cache:"no-store"}));statusErrors=0}
        catch(cause){statusErrors++;if(statusErrors<=12){setShots([{id:1,status:`状态查询暂时失败，继续等待（${statusErrors}/12）`,prompt:initialPrompt,taskId:resumeTask}]);await wait(5000);continue}throw cause}
        const data=raw.data&&typeof raw.data==="object"&&!Array.isArray(raw.data)?raw.data:raw,status=String(data.status||data.taskStatus||"RUNNING").toUpperCase();
        const results=Array.isArray(data.results)?data.results:Array.isArray(data.data)?data.data:[];
        if(results.length){const first=preferredResult(results)||{},result={url:String(first.url||first.fileUrl||""),outputType:String(first.outputType||first.fileType||"mp4")};if(result.url){setShots([{id:1,status:"正在归档原工作流 #91 视频",prompt:initialPrompt,taskId:resumeTask,taskStartedAt:resumedAt}]);await archiveVideo(result.url,resumeTask);if(cancelled)return;setShots([{id:1,status:data.recoveredFromOutputs?"已完成（已提取输出）":"已完成",prompt:initialPrompt,taskId:resumeTask,taskStartedAt:resumedAt,result}]);persistGeneration({taskId:resumeTask,taskStartedAt:resumedAt,status:"已完成",resultUrl:result.url});closeResumeStream();setTiming(false);return}}
        const failure=[data.failedReason,data.errorMessage,data.error,data.node_errors,data.taskErrorMessages,data.outputError,data.promptTips,data.errorCode].map(errorText).find(Boolean)||"";
        if(failure||["FAILED","FAILURE","ERROR","CANCELLED","CANCELED","SUCCESS","COMPLETED"].includes(status)){noVideoSince||=Date.now();if(Date.now()-noVideoSince<90000){await wait(5000);continue}}
        if(["FAILED","FAILURE","ERROR","CANCELLED","CANCELED"].includes(status)||failure)throw new Error(failure||errorText(data));
        if(status==="SUCCESS")throw new Error("任务完成但未返回视频地址");
        setShots([{id:1,status:status==="QUEUED"?"排队中":"生成中",prompt:initialPrompt,taskId:resumeTask}]);await wait(5000)
      }}catch(cause){const message=errorText(cause);setError(message);setShots([{id:1,status:`生成失败：${message}`,prompt:initialPrompt,taskId:resumeTask}]);setTiming(false)}})();
    }
    return()=>{cancelled=true;closeResumeStream()};
  }, []);

  function patchShot(id: number, patch: Partial<Shot>) {
    setShots(items => items.map(shot => shot.id === id ? { ...shot, ...patch } : shot));
  }

  function imageAssetFields(text:string){
    const assetName=text.replace(/\s+/g," ").trim().slice(0,28)||imagePurpose;
    const assetType=({角色:"CHARACTER",场景:"SCENE",道具:"PROP"} as const)[imagePurpose as "角色"|"场景"|"道具"];
    return {name:`${projectTitle} · ${episodeTitle} · ${imagePurpose} · ${assetName}`,...(assetType?{assetType,assetName}:{})};
  }

  function addFiles(files: FileList | null) {
    if (!files) return;
    const limit = type === "视频生成" ? 9 : 10;
    const images=[...files].filter(file=>file.type.startsWith("image/"));
    if(images.length!==files.length)setError("当前 H3 工作流仅接入图片参考，请上传图片");
    const added = images.slice(0, Math.max(0, limit - refs.length - linkedRefs.length)).map(file => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`,
      file,
      url: URL.createObjectURL(file),
    }));
    setRefs(items => [...items, ...added]);
  }

  function removeReference(id: string) {
    setRefs(items => {
      const target = items.find(item => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return items.filter(item => item.id !== id);
    });
  }

  async function upload(reference: Reference) {
    const form = new FormData();
    form.append("file", reference.file, reference.file.name);
    const data=await json(await fetch("/api/runninghub/upload", { method: "POST", body: form }));
    if(data.fileName){const context=contextRef.current;upsertAsset({type:"image",name:reference.file.name,fileName:String(data.fileName),mimeType:reference.file.type||"image/png",projectId:context.projectId,episodeId:context.episodeId,shotId:context.shotId})}
    return data;
  }

  async function generate() {
    const text = prompt.trim();
    if (!text || busy || timing) return;
    const id = selected;
    const controller=new AbortController();queueAbort.current=controller;let acceptedTaskId="",callbackUrl="",noVideoSince=0;let closeWorkflowStream=()=>{};
    const generationStartedAt = Date.now();
    setBusy(true);
    setElapsed(0);
    setTimerStartedAt(generationStartedAt);
    setTiming(true);
    setError("");
    patchShot(id, { prompt: text, status: refs.length ? `上传素材 0/${refs.length}` : "提交任务" });
    try {
      if(type==="图片生成"){
        const agnes=imageModel===AGNES_IMAGE_ID;if(agnes)await ensureAgnesSession();
        if(!agnes&&refs.length+linkedRefs.length>1)throw Error('FLUX Kontext Pro 当前接入一张参考图；多图参考请选择 Agnes Image 2.5 Flash');
        const referenceImageUrls=agnes?linkedRefs.map(row=>row.downloadUrl||''):[];if(agnes&&referenceImageUrls.some(url=>!url))throw Error('关联图片缺少可读取地址');
        let sourceUrl=linkedRefs[0]?.downloadUrl||"";
        for(const ref of agnes?refs:refs.slice(0,1)){patchShot(id,{status:"上传图片参考"});const uploaded=await upload(ref),url=String(uploaded.downloadUrl||uploaded.stableUrl||'');if(!url)throw Error('参考图片上传未返回地址');if(agnes)referenceImageUrls.push(url);else sourceUrl=url}
        patchShot(id,{status:'提交 '+(agnes?AGNES_IMAGE_NAME:'FLUX Kontext Pro')});
        const started=await json(await fetch("/api/runninghub/image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"generate",model:imageModel,prompt:text,aspectRatio:!agnes&&sourceUrl?"match_input_image":imageAspect,...agnes?{referenceImageUrls,resolution:imageResolution}:{imageUrl:sourceUrl||undefined}})}));
        acceptedTaskId=String(started.taskId);patchShot(id,{taskId:acceptedTaskId,taskStartedAt:generationStartedAt,status:"图片生成中"});
        for(let attempt=0;attempt<180;attempt++){
          await wait(3000);
          const raw=await json(await fetch("/api/runninghub/image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"query",taskId:acceptedTaskId}),cache:"no-store"}));
          const data=raw.data&&typeof raw.data==="object"&&!Array.isArray(raw.data)?raw.data:raw,status=String(data.status||data.taskStatus||"").toUpperCase(),results=Array.isArray(data.results)?data.results:[];
          const output=results.map((item:Record<string,unknown>)=>String(item.url||item.outputUrl||item.fileUrl||"")).find(Boolean);
          if(output){const result={url:output,outputType:"image"};patchShot(id,{status:`已完成 · ${imagePurpose}`,result});upsertAsset({type:"image",...imageAssetFields(text),url:output,mimeType:"image/png",projectId:contextRef.current.projectId,episodeId:contextRef.current.episodeId,shotId:contextRef.current.shotId,taskId:acceptedTaskId});return}
          const failure=[data.failedReason,data.errorMessage,data.error,data.message].map(errorText).find(Boolean)||"";
          if(failure||["FAILED","ERROR","CANCEL","CANCELED"].includes(status))throw new Error(failure||"图片生成失败");
          patchShot(id,{status:status==="QUEUED"?"图片排队中":"图片生成中"});
        }
        throw new Error("图片任务等待超时，可稍后凭 taskId 查询");
      }
      const waitForSlot=async(forceWait=false)=>{
        let activeTaskId=current?.taskId||new URL(location.href).searchParams.get("resumeTask")||"";
        if(!activeTaskId)try{activeTaskId=JSON.parse(localStorage.getItem("rh-toolbox-active-task-v1")||"{}").taskId||""}catch{}
        await waitForVideoQueue(async()=>json(await fetch("/api/runninghub/queue"+(activeTaskId?"?taskId="+encodeURIComponent(activeTaskId):""),{cache:"no-store"})) as Promise<VideoQueueStatus>,wait,(status,seconds)=>{
          setQueueWaiting(true);const text=status.activeTaskStatus==="RUNNING"||status.activeTaskStatus==="QUEUED"?`已有任务 ${status.activeTaskId} 正在处理，${seconds} 秒后查询；未重复提交`:status.concurrentLimit?`并发已满（运行 ${status.runningCount||0} / 上限 ${status.concurrentLimit}），${seconds} 秒后查询名额`:`等待生成服务空闲名额，${seconds} 秒后查询`;
          patchShot(id,{status:text});
        },controller.signal,forceWait);setQueueWaiting(false);
      };
      await waitForSlot();
      const uploaded: Array<{ fileName: string; mimeType: string }> = linkedRefs.map(item=>({fileName:item.fileName,mimeType:item.mimeType}));
      for (let index = 0; index < refs.length; index++) {
        const data = await upload(refs[index]);
        if (!data.fileName) throw new Error(`素材 ${refs[index].file.name} 上传后未返回 fileName`);
        uploaded.push({ fileName: data.fileName, mimeType: refs[index].file.type });
        patchShot(id, { status: `上传素材 ${index + 1}/${refs.length}` });
      }
      patchShot(id, { status: "提交 TK" });
      let queueRetries = 0;
      const queueMaxed = (value: unknown) => /TASK_QUEUE_MAXED|QUEUE_MAXED|队列.*满/i.test(errorText(value));
      const submit = async () => {
        while (true) {
          try {
            if(controller.signal.aborted)throw new Error("已停止等待，未提交新任务");
            const generationPrompt=`【本次生成时长】${videoSettings.duration}秒。只生成当前镜头；仅生成提示词中明确写出的对白和音效，没有要求的音乐、人声与杂音不添加。\n\n${text}`;
            return await json(await fetch("/api/runninghub/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(h3VideoRequest(generationPrompt,uploaded,videoSettings.duration,videoSettings.spec)) }));
          } catch (cause) {
            if (!queueMaxed(cause) || queueRetries >= 12) throw cause;
            queueRetries++;
            await waitForSlot(true);
          }
        }
      };
      let started = await submit();
      const rememberTask = () => {
        acceptedTaskId=String(started.taskId);localStorage.setItem("rh-toolbox-active-task-v1",JSON.stringify({taskId:acceptedTaskId,startedAt:generationStartedAt}));
        const taskUrl = new URL(location.href);
        taskUrl.searchParams.set("resumeTask", String(started.taskId));
        taskUrl.searchParams.set("taskStartedAt", String(generationStartedAt));
        history.replaceState(null, "", taskUrl.toString());
        patchShot(id, { taskId: started.taskId, taskStartedAt: generationStartedAt, status: "排队中" });
        persistGeneration({ taskId: String(started.taskId), taskStartedAt: generationStartedAt, status: "生成中" });
      };
      rememberTask();
      if(started.netWssUrl){sessionStorage.setItem(`rh-wss-${started.taskId}`,String(started.netWssUrl));closeWorkflowStream=openH3WorkflowStream(String(started.netWssUrl),url=>{callbackUrl=url})}
      let statusErrors = 0;
      for (let attempt = 0; attempt < 180; attempt++) {
        await wait(5000);
        let raw;
        try {
          raw = callbackUrl?{data:{status:"SUCCESS",results:[{nodeId:"91",fileUrl:callbackUrl,fileType:"mp4"}]}}:await json(await fetch("/api/runninghub/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId: started.taskId }), cache: "no-store" }));
          statusErrors = 0;
        } catch (cause) {
          statusErrors++;
          if (statusErrors <= 12) {
            patchShot(id, { status: `状态查询暂时失败，继续等待（${statusErrors}/12）` });
            continue;
          }
          throw cause;
        }
        const data = raw.data && typeof raw.data === "object" && !Array.isArray(raw.data) ? raw.data : raw;
        const status = String(data.status || data.taskStatus || "RUNNING").toUpperCase();
        const results = Array.isArray(data.results) ? data.results : Array.isArray(data.data) ? data.data : [];
        if (results.length) {
          const first = preferredResult(results) || {};
          const result = { url: String(first.url || first.fileUrl || ""), outputType: String(first.outputType || first.fileType || "mp4") };
          if (result.url) {
            patchShot(id, { status: "正在归档原工作流 #91 视频" });
            await archiveVideo(result.url,String(started.taskId));
            patchShot(id, { status: data.recoveredFromOutputs ? "已完成（已提取输出）" : "已完成", result });
            persistGeneration({ taskId: String(started.taskId), taskStartedAt: generationStartedAt, status: "已完成", resultUrl: result.url });
            localStorage.removeItem("rh-toolbox-active-task-v1");
            return;
          }
        }
        const failure=[data.failedReason,data.errorMessage,data.error,data.node_errors,data.taskErrorMessages].map(errorText).find(Boolean)||"";
        if(failure||["FAILED","FAILURE","ERROR","CANCELLED","CANCELED","SUCCESS","COMPLETED"].includes(status)){noVideoSince||=Date.now();if(Date.now()-noVideoSince<90000){patchShot(id,{status:"等待原工作流 #91 视频回调"});continue}}
        if (["FAILED", "FAILURE", "ERROR", "CANCELLED", "CANCELED"].includes(status) || failure) {
          const message = failure || errorText(data);
          localStorage.removeItem("rh-toolbox-active-task-v1");
          throw new Error(message);
        }
        if (status === "SUCCESS") throw new Error("任务完成但未返回视频地址");
        patchShot(id, { status: status === "QUEUED" ? "排队中" : "生成中" });
      }
      throw new Error("任务等待超时，可稍后凭 taskId 查询 TK 任务列表");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "生成失败";
      setError(message);
      patchShot(id, { status: controller.signal.aborted?"已停止等待":"生成失败" });
      if(acceptedTaskId)persistGeneration({ status: "生成失败" });
    } finally {
      closeWorkflowStream();
      if(queueAbort.current===controller)queueAbort.current=null;setQueueWaiting(false);
      setBusy(false);
      setTiming(false);
    }
  }

  async function upscaleCurrent(){
    const source=current?.result?.url;if(!source||current.result?.outputType!=="image"||upscaling)return;
    setUpscaling(true);setError("");
    try{
      patchShot(current.id,{status:"Topaz 2× 超分中"});
      const started=await json(await fetch("/api/runninghub/image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"upscale",imageUrl:source})}));
      for(let attempt=0;attempt<180;attempt++){
        await wait(3000);const raw=await json(await fetch("/api/runninghub/image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"query",taskId:started.taskId}),cache:"no-store"}));
        const data=raw.data&&typeof raw.data==="object"&&!Array.isArray(raw.data)?raw.data:raw,status=String(data.status||data.taskStatus||"").toUpperCase(),results=Array.isArray(data.results)?data.results:[];
        const output=results.map((item:Record<string,unknown>)=>String(item.url||item.outputUrl||item.fileUrl||"")).find(Boolean);
        if(output){patchShot(current.id,{status:`已完成 · ${imagePurpose} · Topaz 2×`,result:{url:output,outputType:"image"}});upsertAsset({type:"image",...imageAssetFields(current.prompt||prompt),name:`${imageAssetFields(current.prompt||prompt).name} · 2×超分`,url:output,mimeType:"image/png",projectId:contextRef.current.projectId,episodeId:contextRef.current.episodeId,shotId:contextRef.current.shotId,taskId:String(started.taskId)});return}
        const failure=[data.failedReason,data.errorMessage,data.error,data.message].map(errorText).find(Boolean)||"";if(failure||["FAILED","ERROR","CANCEL","CANCELED"].includes(status))throw new Error(failure||"超分失败");
      }
      throw new Error("Topaz 超分等待超时");
    }catch(cause){setError(errorText(cause)||"超分失败");patchShot(current.id,{status:"超分失败"})}finally{setUpscaling(false)}
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).get("autoStart") !== "1" || autoStartRef.current || configured !== true || busy || timing || !prompt.trim()) return;
    autoStartRef.current = true;
    setError("提示词和素材已载入；请点击生成。打开页面不会自动提交收费任务。");
  }, [configured, prompt, linkedRefs.length, refs.length, type, busy, timing]);

  return <main className="module-page toolbox">
    <header className="topbar"><a className="brand" href="/"><i>TK</i> STORY LAB</a><AppNav/></header>
    <div className="tool-head"><select value={projectTitle} readOnly><option>{projectTitle}</option></select><select value={episodeTitle} readOnly><option>{episodeTitle}</option></select><button>历史项目</button></div>
    <div className="tool-layout">
      <aside className="tool-controls">
        <div className="tool-tabs">{["视频生成", "图片生成"].map(x => <button className={type === x ? "active" : ""} onClick={() => setType(x)} key={x}>{x}</button>)}</div>
        <a className="pavo-entry" href="/pavo"><span><b>Pavo 免费生图 / 视频</b><small>Agnes Flash · 独立生成通道</small></span><strong aria-hidden="true">→</strong></a>
        <div className={`workflow-badge ${configured ? "ready" : ""}`} title={workflowInputs.map(node => `${node.nodeId} · ${node.title || node.classType} · ${node.fields.join(", ")}`).join("\n")}><span/><div><b>TK 自用工作流</b><small>ID {WORKFLOW_ID}{configured ? ` · 已识别 ${workflowInputs.length} 个节点` : ""} · 运行模式 {RUNNING_MODE} · 成品节点 91</small></div><em>{configured === null ? "检测中" : configured ? "已连接" : "连接异常"}</em></div>
        {workflowError && <p className="tool-error">{workflowError}</p>}
        <h3>参考素材（可选） <small>{refs.length+linkedRefs.length} / 9 张图片</small></h3>
        <input ref={fileRef} hidden multiple type="file" accept="image/*" onChange={event => addFiles(event.target.files)}/>
        <div className="ref-grid"><button onClick={() => fileRef.current?.click()}>＋<span>本地上传</span></button>{linkedRefs.map((item,index)=><div className="ref-thumb linked" key={`${item.fileName}-${index}`} title={item.name}>{item.downloadUrl?<img src={item.downloadUrl} alt={item.name}/>:<span>已关联</span>}<small>{item.name}</small><button onClick={()=>setLinkedRefs(items=>items.filter((_,i)=>i!==index))}>×</button></div>)}{refs.map(item => <div className="ref-thumb" key={item.id} title={item.file.name}>{item.file.type.startsWith("image/") ? <img src={item.url} alt={item.file.name}/> : <span>♪</span>}<button onClick={() => removeReference(item.id)}>×</button></div>)}</div>
        {type === "视频生成" && !refs.length && !linkedRefs.length && <p className="tool-warning">未上传图片时，使用工作流内已保存的参考图。</p>}
        {type==="图片生成"&&<><h3>图片用途</h3><div className="image-purpose-tabs" role="group" aria-label="图片用途">{(["分镜图","角色","场景","道具"] as const).map(item=><button type="button" key={item} className={imagePurpose===item?"active":""} aria-pressed={imagePurpose===item} onClick={()=>setImagePurpose(item)} disabled={busy||timing}>{item}</button>)}</div></>}
        <h3>提示词 {tailFrameEnabled && <small className="continuity-on">⛓ 尾帧衔接已开启</small>}</h3>
        <div className="prompt-tools"><button onClick={() => setPrompt(prompt.replace(/\s+/g, " ").trim())}>优化</button><button onClick={() => setPrompt(`电影级镜头，${prompt}`)}>智能识别</button></div>
        <textarea value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={type==="图片生成"?`${imagePurpose}：描述主体、构图、环境、光线、色调和细节；可选上传参考图。`:"描述人物、场景、动作与运镜；可选上传本镜参考图。"}/>
        {type==="视频生成"?<><div className="model-row"><select aria-label="视频模型"><option>MiniMax H3 Director r2v · 768p</option></select><select aria-label="视频画幅与清晰度" disabled={busy||timing} value={videoSettings.spec} onChange={event=>{const next={...videoSettings,spec:event.target.value};setVideoSettings(next);localStorage.setItem("rh-toolbox-video-settings-v1",JSON.stringify(next))}}>{H3_VIDEO_SPECS.map(spec=><option key={spec.value} value={spec.value}>{spec.value} · {spec.width}×{spec.height}</option>)}</select></div><div className="model-row"><label>时长<select aria-label="工具箱生成时长" disabled={busy||timing} value={videoSettings.duration} onChange={event=>{const next={...videoSettings,duration:Number(event.target.value)};setVideoSettings(next);localStorage.setItem("rh-toolbox-video-settings-v1",JSON.stringify(next))}}>{Array.from({length:30},(_,i)=>i+1).map(seconds=><option key={seconds} value={seconds}>{seconds} 秒</option>)}</select></label><small>画面尺寸按模型网格对齐，以上为实际像素。</small></div></>:<div className="model-row"><select aria-label="图片模型" value={imageModel} onChange={event=>setImageModel(event.target.value)} disabled={busy||timing}><option value="flux-kontext-pro">FLUX Kontext Pro</option><option value={AGNES_IMAGE_ID}>{AGNES_IMAGE_NAME} · 免费校验</option></select>{imageModel===AGNES_IMAGE_ID&&<select aria-label="图片分辨率" value={imageResolution} onChange={event=>setImageResolution(event.target.value)} disabled={busy||timing}>{["1k","2k","4k"].map(size=><option key={size} value={size}>{size.toUpperCase()}</option>)}</select>}<select aria-label="图片画幅" value={imageAspect} onChange={event=>setImageAspect(event.target.value)} disabled={busy||timing}>{(imageModel===AGNES_IMAGE_ID?["16:9","9:16","1:1","4:3","3:4"]:["16:9","9:16","1:1","4:3","3:4","3:2","2:3"]).map(ratio=><option key={ratio}>{ratio}</option>)}</select></div>}
        <button className="generate" onClick={generate} disabled={!prompt.trim() || busy || timing || (!(type==="图片生成"&&imageModel===AGNES_IMAGE_ID)&&configured !== true)}>{queueWaiting?"等待空闲名额…":busy||timing ? current?.status || "生成中" : type==="图片生成"?"生成图片":"生成视频"}</button>
        {queueWaiting&&<button className="queue-stop" onClick={()=>queueAbort.current?.abort()}>停止等待（不取消运行任务）</button>}
        {error && <p className="tool-error">{error}</p>}
        <p className="tool-warning">{type==="图片生成"?`当前生成：${imagePurpose}；使用 ${imageModel===AGNES_IMAGE_ID?AGNES_IMAGE_NAME+"，需连接 Pavo，提交前校验 0 积分":"FLUX Kontext Pro，完成后可选择 Topaz 2× 超分"}。`:"生成会调用 TK 工作流并产生平台费用；API Key 仅保存在服务端。"}</p>
      </aside>
      <section className="tool-canvas">
        <div className="tool-preview">{current?.result?.url ? current.result.outputType==="image"?<div className="image-result"><img src={current.result.url} alt="生成结果"/><button className="generate" onClick={()=>void upscaleCurrent()} disabled={upscaling}>{upscaling?"Topaz 2× 超分中…":"Topaz 2× 超分"}</button></div>:<video className="result-video" src={cachedVideo?.taskId===current.taskId?cachedVideo.url:current.result.url} controls playsInline/> : <div className="canvas-empty"><b>{current?.status === "待生成" ? "等待生成" : current?.status}</b>{(timing||elapsed>0)&&<strong className="elapsed-timer">已用时间　{formatElapsed(elapsed)}</strong>}<span>{current?.taskId ? `TK taskId：${current.taskId}` : type==="图片生成"?"输入提示词生成图片；可选上传一张参考图":"填写提示词即可使用 MiniMax H3 Director r2v 生成；可选上传参考图"}</span></div>}</div>
        <div className="shot-strip">{shots.map(shot => <button className={selected === shot.id ? "active" : ""} key={shot.id} onClick={() => { setSelected(shot.id); setPrompt(shot.prompt); }}><b>{shot.result ? "▶" : shot.id}</b><span>镜头 {shot.id} · {shot.status}</span></button>)}<button className="add-shot" onClick={() => { const id = shots.length + 1; setShots(items => [...items, { id, status: "待生成", prompt: "" }]); setSelected(id); setPrompt(""); }}>＋ 新增片段</button>{current?.result?.url && <a className="save-result" href={current.result.url} target="_blank" rel="noreferrer">打开结果</a>}</div>
      </section>
      <aside className="history"><h3>历史记录</h3>{shots.filter(shot => shot.status !== "待生成").map(shot => <article key={shot.id}><b>镜头 {shot.id}</b><span>{shot.status}</span><p>{shot.prompt}</p>{shot.taskId && <small>{shot.taskId}</small>}</article>)}</aside>
    </div>
  </main>;
}
