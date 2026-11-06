import {NextResponse} from "next/server";
import {storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";

export async function GET(){
 try{
  const [groups,directors]=await Promise.all([
   storyPost<any[]>("/aivideo/styles/list",{}),
   storyPost<any[]>("/aivideo/director-styles/list",{}),
  ]);
  const styles=(Array.isArray(groups)?groups:[]).flatMap(group=>(group.presets||[]).map((preset:any)=>({
   id:String(preset.id||""),label:String(preset.label||preset.labelEn||preset.key||""),category:String(group.label||group.labelEn||group.key||""),coverUrl:preset.coverUrl||null,
  }))).filter((item:any)=>item.id&&item.label);
  const directorStyles=(Array.isArray(directors)?directors:[]).filter(item=>item?.scriptAvailable!==false).map(item=>({
   key:String(item.styleKey||item.id||""),name:String(item.name||item.styleKey||""),brief:String(item.brief||""),category:String(item.category||""),coverUrl:item.coverUrl||null,
  })).filter(item=>item.key&&item.name);
  return NextResponse.json({styles,directorStyles});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"TK 选项加载失败"},{status:500})}
}
