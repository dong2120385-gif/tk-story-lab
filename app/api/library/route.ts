import {NextResponse} from "next/server";
import {storyPost} from "@/lib/runninghub-story";

export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const query=new URL(request.url).searchParams,type=query.get("type")||"CHARACTER";
  if(!["CHARACTER","SCENE","PROP"].includes(type))return NextResponse.json({error:"素材类别无效"},{status:400});
  const clusterKey=query.get("group");
  if(clusterKey){
   const raw=await storyPost<any>("/aivideo/library-assets/group-detail",{source:"LIBRARY",bizType:type,clusterKey});
   const items=Array.isArray(raw)?raw:Array.isArray(raw?.records)?raw.records:[];
   return NextResponse.json({items:items.map((item:any)=>({id:String(item.id),type:"image",assetType:type,name:String(item.name||"素材"),url:String(item.mediaUrl||item.coverUrl||""),createdAt:0}))});
  }
  const requested=Number(query.get("page")||1),page=Number.isFinite(requested)?Math.max(1,Math.min(10000,Math.floor(requested))):1;
  const data=await storyPost<any>("/aivideo/library-assets/list",{source:"LIBRARY",bizType:type,keyword:(query.get("q")||"").trim().slice(0,128)||undefined,current:page,size:32});
  return NextResponse.json({page,total:Number(data?.total||0),groups:(Array.isArray(data?.records)?data.records:[]).map((item:any)=>({key:String(item.clusterKey||item.id),name:String(item.name||"素材"),coverUrl:String(item.coverUrl||item.coverMediaUrl||""),count:Number(item.itemCount||0)}))});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"官方素材库读取失败"},{status:502})}
}
