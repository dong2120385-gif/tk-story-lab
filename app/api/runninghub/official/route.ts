import {getChatGPTUser} from "@/app/chatgpt-auth";
import {storyPost} from "@/lib/runninghub-story";
import {OFFICIAL_STORY_PATHS} from "@/lib/official-story-contract";
import {WORKFLOW_ONLY_ERROR} from "@/lib/generation-channel";
export const dynamic="force-dynamic";
const PUBLIC_CATALOGS=new Set(["/aivideo/styles/list","/aivideo/director-styles/list","/aivideo/style-showcase/list","/aivideo/runninghub-models/options","/aivideo/assets/voice-presets"]);
// All video submission stays on /api/runninghub/start. Do not forward any
// generation, retake or rerun operation to Story's model billing channel.
function videoSubmission(path:string){return /^\/aivideo\/shot-videos\/(?:generate(?:\/async)?|retake)$/.test(path)||/^\/aivideo\/scenes\/rerun-videos(?:\/async)?$/.test(path)}
export async function POST(request:Request){
 try{
  const envelope=await request.json() as {path?:unknown;payload?:unknown};
  if(typeof envelope.path!=="string"||!OFFICIAL_STORY_PATHS.has(envelope.path))return Response.json({error:"未登记的官方操作",code:"UNKNOWN_OFFICIAL_OPERATION"},{status:400});
  const path=envelope.path;
  if(videoSubmission(path))return Response.json(WORKFLOW_ONLY_ERROR,{status:400});
  if(!PUBLIC_CATALOGS.has(path)){
   const user=await getChatGPTUser();
   if(!user||!process.env.TK_STORY_OWNER_USER_ID||user.userId!==process.env.TK_STORY_OWNER_USER_ID)return Response.json({error:"请以 TK 所有者身份登录后操作已连接的官方工程",code:"OWNER_REQUIRED"},{status:403});
  }
  if(envelope.payload!==undefined&&(!envelope.payload||typeof envelope.payload!=="object"||Array.isArray(envelope.payload)))return Response.json({error:"官方操作参数必须是对象"},{status:400});
  const data=await storyPost<unknown>(path,envelope.payload||{});
  return Response.json({data},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"官方操作未完成，请检查参数或稍后重试。未使用其他接口兜底。"},{status:502})}
}
