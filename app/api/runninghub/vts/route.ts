import {NextResponse} from "next/server";
import {parseCharacters,parseEditorScenes,storyGet,storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";

export async function POST(request:Request){
 try{
  const body=await request.json() as any;
  if(body.action==="submit"){
   const episodes=Array.isArray(body.episodes)?body.episodes:[];
   if(!episodes.length||episodes.length>100)throw new Error("请选择 1–100 集视频");
   const job=await storyPost<any>("/aivideo/vts/jobs",{episodes,projectScope:"PERSONAL"});
   return NextResponse.json({jobId:String(job.jobId||"")});
  }
  if(body.action==="status"){
   const jobId=String(body.jobId||"");
   if(!jobId)throw new Error("缺少视频转剧本任务编号");
   const job=await storyGet<any>(`/aivideo/vts/jobs/${encodeURIComponent(jobId)}`);
   const status=String(job?.status||"").toUpperCase();
   if(status!=="DONE")return NextResponse.json({status,steps:job?.steps||[],error:job?.error||null});
   const ids=job?.output?.data||job?.output||{};
   const projectId=String(ids.projectId||""),episodeId=String(ids.episodeId||"");
   if(!projectId||!episodeId)throw new Error("TK 未返回项目编号");
   const [studio,editor,project]=await Promise.all([
    storyPost<any>("/aivideo/episodes/studio-data",{episodeId}),
    storyPost<any>("/aivideo/episodes/script/editor-content",{episodeId}),
    storyPost<any>("/aivideo/projects/detail",{projectId}),
   ]);
   const script=String(editor?.content||studio?.editorContent||"").trim();
   const projectData=studio?.project||project||{};
   return NextResponse.json({status,title:projectData.title||project?.title||"视频转剧本",summary:projectData.description||projectData.scriptOverview||"",script,scenes:parseEditorScenes(script),characters:parseCharacters(projectData.charactersIntro),meta:{mode:"vts",projectId,episodeId,jobId}});
  }
  throw new Error("不支持的操作");
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"TK 视频转剧本失败"},{status:500})}
}
