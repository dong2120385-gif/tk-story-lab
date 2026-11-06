import {env} from "cloudflare:workers";
import {assetVersionKey,persistStoredImage,storedImageHeaders} from "@/lib/stored-image";
export const runtime="edge";
async function readStoredImage(request:Request,head=false){
 const query=new URL(request.url).searchParams,key=query.get("key"),revision=query.get("v");
 if(!key||key.startsWith('tk-private/')||!env.BUCKET)return new Response(null,{status:404});
 const bucket=env.BUCKET,fetchObject=async(path:string)=>head?bucket.head(path):bucket.get(path);
 let object=await fetchObject(revision?assetVersionKey(key,revision):key);
 if(!object&&revision){const legacy=await fetchObject(key);if(legacy?.etag===revision)object=legacy}
 if(!object)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
 return new Response(head?null:(object as R2ObjectBody).body,{headers:storedImageHeaders(object)});
}
export async function GET(request:Request){return readStoredImage(request)}
export async function HEAD(request:Request){return readStoredImage(request,true)}
export async function POST(request:Request){
 if(!env.BUCKET)return Response.json({error:"素材存储尚未启用"},{status:503});
 const form=await request.formData(),file=form.get("file"),projectId=String(form.get("projectId")||""),episodeId=String(form.get("episodeId")||""),assetType=String(form.get("assetType")||""),assetName=String(form.get("assetName")||"");
 if(!(file instanceof File)||!projectId||!episodeId||!assetType||!assetName)return Response.json({error:"缺少素材绑定信息"},{status:400});
 return Response.json(await persistStoredImage(env.BUCKET,file,projectId,episodeId,assetType,assetName));
}
