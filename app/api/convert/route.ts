import {NextResponse} from "next/server";
import {parseCharacters,parseEditorScenes,storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";

export async function POST(request:Request){
 try{
  const {text,config={},action="submit",jobId=""}=await request.json() as {text?:string;config?:Record<string,unknown>;action?:string;jobId?:string};
  if(action==="status"){
   if(!jobId)return NextResponse.json({error:"缺少任务编号"},{status:400});
   const job=await storyPost<any>("/aivideo/quick/job/status",{id:String(jobId)});
   const status=String(job?.status||"RUNNING").toUpperCase();
   if(["FAILED","ERROR","CANCELLED","CANCELED"].includes(status))return NextResponse.json({error:job?.error||job?.errorMessage||"TK 生成失败",status},{status:500});
   if(!["DONE","SUCCESS","COMPLETED"].includes(status))return NextResponse.json({status,jobId});
   const ids=job?.output?.data||job?.output||{};
   const episodeId=String(ids.episodeId||""),projectId=String(ids.projectId||"");
   if(!episodeId||!projectId)throw new Error("TK 未返回项目编号");
   const [studio,editor,project]=await Promise.all([
    storyPost<any>("/aivideo/episodes/studio-data",{episodeId}),
    storyPost<any>("/aivideo/episodes/script/editor-content",{episodeId}),
    storyPost<any>("/aivideo/projects/detail",{projectId}),
   ]);
   const generatedScript=String(editor?.content||studio?.editorContent||"").trim(),projectData=studio?.project||project||{};
   return NextResponse.json({status:"DONE",title:projectData.title||project?.title||"新建故事",summary:projectData.description||projectData.scriptOverview||"",script:generatedScript,scenes:parseEditorScenes(generatedScript),characters:parseCharacters(projectData.charactersIntro),meta:{mode:"runninghub",projectId,episodeId,jobId:String(jobId),studioUrl:ids.studioUrl||null}});
  }
  const script=String(text||"").trim();
  const idea=String(config.mode||"")==="有想法",minimum=idea?12:80;
  if(script.replace(/\s/g,"").length<minimum)return NextResponse.json({error:idea?`请描述至少 ${minimum} 字的故事想法`:"请粘贴或导入至少 80 字的内容"},{status:400});
  const ratio=String(config.format||"16:9");
  const stylePresetId=String(config.stylePresetId||"").trim();
  const directorStyleKey=String(config.directorStyleKey||"").trim();
  const videoSetting={videoAppId:"64",aspectRatio:ratio,resolution:"768p",...(stylePresetId?{stylePresetId}:{}),...(directorStyleKey?{directorStyleKey}:{})};
  const queued=await storyPost<any>("/aivideo/quick/run",idea?{mode:"agent",idea:script,aspectRatio:ratio,projectScope:"PERSONAL",contentLanguage:"zh",inputSource:"IDEA",videoSetting}:{mode:"script",script,aspectRatio:ratio,projectScope:"PERSONAL",contentLanguage:"zh",inputSource:"TEXT",videoSetting});
  if(!queued?.jobId)throw new Error("TK 未返回任务编号");
  return NextResponse.json({status:"QUEUED",jobId:String(queued.jobId)});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"TK 生成失败"},{status:500})}
}
