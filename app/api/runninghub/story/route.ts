import {NextResponse} from "next/server";
import {normalizeAssets,normalizeShots,storyPost} from "@/lib/runninghub-story";
import {getChatGPTUser} from "@/app/chatgpt-auth";

export const dynamic="force-dynamic";

const terminalSuccess=new Set(["DONE","SUCCESS","COMPLETED"]);
const terminalFailure=new Set(["FAILED","ERROR","CANCELLED","CANCELED"]);
const activeStatus=new Set(["PENDING","PROCESSING","RUNNING","QUEUED"]);
function extractionJob(studio:any){
 return (Array.isArray(studio?.activeJobs)?studio.activeJobs:[]).find((job:any)=>["EXTRACT_ASSETS_V2","REBUILD_SCENES","GENERATE_ASSETS"].includes(String(job?.type||job?.jobType||"").toUpperCase())&&activeStatus.has(String(job?.status||"").toUpperCase()))||null;
}
function extractionState(studio:any){
 const assetsStatus=String(studio?.assetsStatus||"").toUpperCase(),job=extractionJob(studio);
 return{assetsStatus,job,done:assetsStatus==="DONE",failed:assetsStatus==="FAILED",running:assetsStatus==="GENERATING"||Boolean(job)};
}
function listFrom(value:any,keys:string[]){
 if(Array.isArray(value))return value;
 for(const key of keys)if(Array.isArray(value?.[key]))return value[key];
 const nested=value?.data;
 if(nested&&nested!==value)return listFrom(nested,keys);
 return[];
}

export async function POST(request:Request){
 const user=await getChatGPTUser();
 if(!user||!process.env.TK_STORY_OWNER_USER_ID||user.userId!==process.env.TK_STORY_OWNER_USER_ID)return NextResponse.json({error:"请以 TK 所有者身份登录后操作官方工程"},{status:403});
 try{
  const body=await request.json() as any;
  const episodeId=String(body.episodeId||"");
  if(!episodeId)return NextResponse.json({error:"缺少 TK 分集编号"},{status:400});
  if(body.action==="save-script"||body.action==="confirm-script"&&typeof body.content==="string"){
   const content=String(body.content||"").trim();
   if(!content)return NextResponse.json({error:"剧本内容不能为空"},{status:400});
   const snapshot=await storyPost<any>("/aivideo/episodes/script/snapshot",{episodeId,content});
   if(body.action==="save-script")return NextResponse.json({ok:true,snapshot});
  }
  if(body.action==="confirm-script"){
   const before=await storyPost<any>("/aivideo/episodes/studio-data",{episodeId}).catch(()=>null);
   const prior=extractionState(before);
   if(prior.done&&before?.scriptConfirmed===true&&before?.needReconfirm!==true)return NextResponse.json({job:{status:"DONE",alreadyDone:true},studio:before,assetsStatus:prior.assetsStatus});
   if(prior.running&&prior.job)return NextResponse.json({job:prior.job,resumed:true,studio:before,assetsStatus:prior.assetsStatus});
   let stylePresetId=String(body.stylePresetId||"");
   if(body.styleName){
    const groups=await storyPost<any[]>("/aivideo/styles/list",{}).catch(()=>[]);
    const presets=groups.flatMap((group:any)=>Array.isArray(group?.presets)?group.presets:[]);
    const found=presets.find((preset:any)=>String(preset?.label||preset?.labelEn||preset?.name||preset?.title||"").trim()===String(body.styleName).trim());
    if(found?.id)stylePresetId=String(found.id);
   }
   if(!stylePresetId)stylePresetId=String(before?.episode?.stylePresetId||before?.stylePresetId||"");
   if(!stylePresetId)return NextResponse.json({error:"请选择有效的官方画面风格后确认剧本"},{status:400});
   return NextResponse.json({job:await storyPost<any>("/aivideo/episodes/confirm-script-v2",{episodeId,stylePresetId})});
  }
  if(body.action==="job-status"){
   const [job,studio]=await Promise.all([
    body.jobId?storyPost<any>("/aivideo/episodes/job/status",{id:String(body.jobId)}).catch(()=>null):Promise.resolve(null),
    storyPost<any>("/aivideo/episodes/studio-data",{episodeId}).catch(()=>null)
   ]);
   const state=extractionState(studio),storyboardStatus=String(studio?.storyboardStatus||"").toUpperCase();
   const storyboardJob=(Array.isArray(studio?.activeJobs)?studio.activeJobs:[]).find((item:any)=>String(item?.type||item?.jobType||"").toUpperCase()==="GENERATE_STORYBOARD"&&activeStatus.has(String(item?.status||"").toUpperCase()))||null;
   const isStoryboard=body.jobKind==="storyboard",resolved=job||(isStoryboard?storyboardJob:state.job)||{};
   const status=String(resolved?.status||"").toUpperCase();
   const ready=isStoryboard?storyboardStatus==="DONE":state.done,failed=isStoryboard?storyboardStatus==="FAILED":state.failed,running=isStoryboard?storyboardStatus==="GENERATING"||Boolean(storyboardJob):state.running;
   if(ready&&!terminalSuccess.has(status))resolved.status="DONE";
   if(failed&&!terminalFailure.has(status))resolved.status="FAILED";
   return NextResponse.json({job:resolved,studio,assetsStatus:state.assetsStatus,storyboardStatus,ready,running});
  }
  if(body.action==="studio-data"){
   const [studio,assets,sceneResponse]=await Promise.all([storyPost<any>("/aivideo/episodes/studio-data",{episodeId}),storyPost<any[]>("/aivideo/assets/list-by-episode",{episodeId}).catch(()=>[]),storyPost<any>("/aivideo/scenes/list",{episodeId}).catch(()=>({scenes:[]}))]);
   const scenes=listFrom(sceneResponse,["scenes","list","records","items","rows","content"]);
   const scenesWithShots=await Promise.all(scenes.map(async(scene:any)=>{
    const sceneId=String(scene?.id||scene?.sceneId||scene?.scene_id||"");
    const response=sceneId?await storyPost<any>("/aivideo/shots/list",{id:sceneId,sceneId,episodeId}).catch(()=>null):null;
    const fetched=listFrom(response,["shots","list","records","items","rows","content"]);
    const embedded=listFrom(scene?.shots,["shots","list","records","items"]);
    const shots=fetched.length?fetched:embedded;
    return{...scene,id:sceneId,shots};
   }));
   return NextResponse.json({studio,assets:normalizeAssets(assets),shots:normalizeShots(scenesWithShots),rawScenes:scenesWithShots});
  }
  if(body.action==="generate-storyboard"){
   await storyPost("/aivideo/episodes/confirm-art",{episodeId});
   await storyPost("/aivideo/episodes/storyboard-preference",{episodeId,preference:body.preference||"",durationMode:body.durationMode==="自适应分镜"?"adaptive":"standard",targetDurationSec:Number(body.targetDurationSec)||120,directorStyleKey:null,directorStyleContent:body.directorStyle||null,pacingMode:null});
   return NextResponse.json({job:await storyPost<any>("/aivideo/episodes/generate-shots/async",{episodeId})});
  }
  return NextResponse.json({error:"未知操作"},{status:400});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"TK 请求失败"},{status:500})}
}
