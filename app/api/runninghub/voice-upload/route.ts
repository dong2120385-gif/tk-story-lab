import {getStoryAccessToken} from '@/lib/story-auto-session';
import {getChatGPTUser} from "@/app/chatgpt-auth";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const user=await getChatGPTUser();
 if(!user||!process.env.TK_STORY_OWNER_USER_ID||user.userId!==process.env.TK_STORY_OWNER_USER_ID)return Response.json({error:"请以 TK 所有者身份登录后上传角色声音"},{status:403});
 try{
  const input=await request.formData(),file=input.get("file"),assetId=input.get("assetId");
  if(!(file instanceof File)||file.size>10485760||file.size===0||(!/\.(mp3|wav)$/i.test(file.name)&&!/^audio\/(mpeg|mp3|wav|x-wav)$/.test(file.type))||typeof assetId!=="string"||!assetId.trim())return Response.json({error:"请选择角色与 10MB 以内的 MP3 / WAV"},{status:400});
  const token=(await getStoryAccessToken());if(!token)throw new Error("未连接官方账号");
  const form=new FormData();form.append("assetId",assetId);form.append("file",file,file.name);
  const response=await fetch(new URL("/aivideo/assets/upload-voice",process.env.RUNNINGHUB_STORY_API_BASE||"https://story.runninghub.ai"),{method:"POST",headers:{Authorization:`Bearer ${token}`,"User-Language":"zh"},body:form});
  const result=await response.json() as {code:number;data?:{audioUrl?:string;voiceLabel?:string}};
  if(!response.ok||result.code!==0||!result.data?.audioUrl)throw new Error("未收到音频地址");
  return Response.json(result.data,{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"官方声音上传未完成，请重试；未修改角色音色"},{status:502})}
}
