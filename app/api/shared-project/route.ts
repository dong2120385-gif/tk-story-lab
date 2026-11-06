import {env} from "cloudflare:workers";
import type {StoryProject} from "@/lib/story-store";

export const runtime="edge";

type SharedProjectRecord={schemaVersion:1;tokenHash:string;updatedAt:string;project:StoryProject};
const MAX_BYTES=4*1024*1024;

function projectKey(projectId:string){return`shared-projects/${projectId}.json`}
function validProjectId(value:string){return/^[A-Za-z0-9_-]{3,120}$/.test(value)}
function validToken(value:string){return/^[A-Za-z0-9_-]{32,160}$/.test(value)}
async function tokenHash(token:string){const bytes=new TextEncoder().encode(token),digest=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,"0")).join("")}
function sameHash(left:string,right:string){if(left.length!==right.length)return false;let result=0;for(let i=0;i<left.length;i++)result|=left.charCodeAt(i)^right.charCodeAt(i);return result===0}
function validProject(value:unknown,projectId:string):value is StoryProject{if(!value||typeof value!=="object")return false;const candidate=value as Partial<StoryProject>;return candidate.id===projectId&&typeof candidate.title==="string"&&Array.isArray(candidate.episodes)}

export async function GET(request:Request){
 if(!env.BUCKET)return Response.json({error:"云端项目存储尚未启用"},{status:503});
 const query=new URL(request.url).searchParams,projectId=query.get("project")||"",token=query.get("token")||"";
 if(!validProjectId(projectId)||!validToken(token))return Response.json({error:"共享链接无效"},{status:400});
 const object=await env.BUCKET.get(projectKey(projectId));if(!object)return Response.json({error:"共享项目不存在或尚未发布"},{status:404});
 let record:SharedProjectRecord;try{record=await object.json<SharedProjectRecord>()}catch{return Response.json({error:"共享项目数据损坏"},{status:500})}
 if(!sameHash(record.tokenHash,await tokenHash(token)))return Response.json({error:"共享密钥不正确"},{status:403});
 return Response.json({project:record.project,updatedAt:record.updatedAt},{headers:{"Cache-Control":"no-store"}});
}

export async function PUT(request:Request){
 if(!env.BUCKET)return Response.json({error:"云端项目存储尚未启用"},{status:503});
 const contentLength=Number(request.headers.get("content-length")||0);if(contentLength>MAX_BYTES)return Response.json({error:"项目数据超过 4MB，请先清理内嵌素材"},{status:413});
 let body:{project?:unknown;token?:unknown};try{body=await request.json()}catch{return Response.json({error:"项目数据格式错误"},{status:400})}
 const projectId=typeof body.project==="object"&&body.project?String((body.project as {id?:unknown}).id||""):"",token=String(body.token||"");
 if(!validProjectId(projectId)||!validToken(token)||!validProject(body.project,projectId))return Response.json({error:"共享项目或密钥无效"},{status:400});
 const serialized=JSON.stringify(body.project);if(new TextEncoder().encode(serialized).byteLength>MAX_BYTES)return Response.json({error:"项目数据超过 4MB，请先清理内嵌素材"},{status:413});
 const key=projectKey(projectId),existing=await env.BUCKET.get(key),hash=await tokenHash(token);
 if(existing){let record:SharedProjectRecord;try{record=await existing.json<SharedProjectRecord>()}catch{return Response.json({error:"共享项目数据损坏"},{status:500})}if(!sameHash(record.tokenHash,hash))return Response.json({error:"共享密钥不正确"},{status:403})}
 const updatedAt=new Date().toISOString(),record:SharedProjectRecord={schemaVersion:1,tokenHash:hash,updatedAt,project:body.project};
 await env.BUCKET.put(key,JSON.stringify(record),{httpMetadata:{contentType:"application/json"}});
 return Response.json({ok:true,updatedAt});
}
