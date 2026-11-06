import {getChatGPTUser} from "@/app/chatgpt-auth";
import {storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";
async function identity(){const user=await getChatGPTUser();return {user,canWrite:Boolean(user&&process.env.TK_STORY_OWNER_USER_ID&&user.userId===process.env.TK_STORY_OWNER_USER_ID)}}
export async function GET(){
 try{
  const {user,canWrite}=await identity();
  const [groups,directors,custom,favorites]=await Promise.all([
   storyPost<any[]>("/aivideo/styles/list",{}),storyPost<any[]>("/aivideo/director-styles/list",{}),
   canWrite?storyPost<any[]>("/aivideo/director-styles/custom/list",{}):Promise.resolve([]),
   canWrite?storyPost<any[]>("/aivideo/director-styles/favorite/list",{}):Promise.resolve([]),
  ]);
  return Response.json({styles:(Array.isArray(groups)?groups:[]).flatMap(group=>(group.presets||[]).map((item:any)=>({...item,id:String(item.id),label:String(item.label||item.name||""),category:String(group.label||group.key||""),isCustom:Boolean(item.isCustom||item.custom||String(item.source).toUpperCase()==="CUSTOM"||String(group.key).toLowerCase()==="custom")}))),directors:(Array.isArray(directors)?directors:[]).map(item=>({...item,key:String(item.styleKey||item.id),isCustom:false})),customDirectors:(Array.isArray(custom)?custom:[]).map(item=>({...item,key:`custom-${item.id}`,isCustom:true})),favorites:(Array.isArray(favorites)?favorites:[]).map(item=>String(item.optionId||"")),signedIn:Boolean(user),userId:user?.userId||null,canWrite},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"官方风格库读取失败，请重试；未改用替代目录。"},{status:502})}
}
const text=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
export async function POST(request:Request){
 const {canWrite}=await identity();
 if(!canWrite)return Response.json({error:"请使用 TK 站点所有者登录后保存官方账号的风格与收藏。",code:"OWNER_REQUIRED"},{status:403});
 try{
  const body=await request.json() as Record<string,unknown>;
  if(body.action==="favorite"){
   const key=text(body.key,120);if(!key) return Response.json({error:"缺少风格编号"},{status:400});
   const payload=key.startsWith("custom-")?{source:"CUSTOM",customId:key.slice(7)}:{source:"SYSTEM",styleKey:key};
   return Response.json({ok:true,data:await storyPost("/aivideo/director-styles/favorite/toggle",payload)});
  }
  if(body.action==="create-visual"){
   const label=text(body.label,32),prompt=text(body.prompt,2000);if(!label||!prompt)return Response.json({error:"请填写风格名称和提示词"},{status:400});
   return Response.json({ok:true,data:await storyPost("/aivideo/styles/custom/create",{label,prompt,coverUrl:text(body.coverUrl,2000)||undefined,contentLanguage:"zh"})});
  }
  if(body.action==="create-director"){
   const name=text(body.name,80),brief=text(body.brief,500),storyboardContent=text(body.storyboardContent,16000),scriptContent=text(body.scriptContent,16000);
   if(!name||!brief||(!storyboardContent&&!scriptContent))return Response.json({error:"请填写名称、简介，以及剧本或分镜风格内容"},{status:400});
   return Response.json({ok:true,data:await storyPost("/aivideo/director-styles/custom/save",{name,brief,storyboardContent,scriptContent,coverUrl:text(body.coverUrl,2000)||undefined})});
  }
  return Response.json({error:"不支持的风格操作"},{status:400});
 }catch{return Response.json({error:"官方未保存本次修改，请检查输入或连接后重试。"},{status:502})}
}
