import {getStoryAccessToken} from '@/lib/story-auto-session';
import {getChatGPTUser} from "@/app/chatgpt-auth";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const user=await getChatGPTUser();
 if(!user||!process.env.TK_STORY_OWNER_USER_ID||user.userId!==process.env.TK_STORY_OWNER_USER_ID)return Response.json({error:"请以 TK 所有者身份登录后上传官方风格封面"},{status:403});
 try{
  const data=await request.formData(),file=data.get("file");
  if(!(file instanceof File)||!/^image\/(?:png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024)return Response.json({error:"封面支持 5MB 以内的 PNG / JPG / WebP"},{status:400});
  const base=process.env.RUNNINGHUB_STORY_API_BASE||"https://story.runninghub.ai",token=(await getStoryAccessToken());
  if(!token)throw new Error("未连接官方账号");
  const form=new FormData();form.append("file",file,file.name);
  const response=await fetch(new URL("/aivideo/upload/file",base),{method:"POST",headers:{Authorization:`Bearer ${token}`,"User-Language":"zh"},body:form}),result=await response.json() as{code:number;data?:{url?:string;objectKey?:string};msg?:string};
  if(!response.ok||result.code!==0||!result.data?.url)throw new Error("上传未返回封面地址");
  return Response.json({url:result.data.url,objectKey:result.data.objectKey},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"官方封面上传未完成，请重试"},{status:502})}
}
