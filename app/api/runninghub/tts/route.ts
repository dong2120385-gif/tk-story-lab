import {runningHubJson,unwrapData} from "@/lib/runninghub";
import {storyPost} from "@/lib/runninghub-story";

export const runtime="edge";

function findAudioUrl(value:unknown):string{
 if(typeof value==="string"&&/https?:\/\/[^\s"']+\.(?:mp3|wav|m4a|aac|flac)(?:\?[^\s"']*)?$/i.test(value))return value;
 if(Array.isArray(value)){for(const item of value){const found=findAudioUrl(item);if(found)return found}}
 else if(value&&typeof value==="object"){const record=value as Record<string,unknown>;for(const key of ["fileUrl","url","audioUrl","downloadUrl"]){const found=findAudioUrl(record[key]);if(found)return found}for(const child of Object.values(record)){const found=findAudioUrl(child);if(found)return found}}
 return "";
}
function findTaskId(value:unknown):string{
 if((typeof value==="string"||typeof value==="number")&&/^\d{16,}$/.test(String(value)))return String(value);
 if(Array.isArray(value)){for(const item of value){const found=findTaskId(item);if(found)return found}}
 else if(value&&typeof value==="object"){const record=value as Record<string,unknown>;for(const key of ["taskId","task_id","id"]){const found=findTaskId(record[key]);if(found)return found}for(const child of Object.values(record)){const found=findTaskId(child);if(found)return found}}
 return "";
}

export async function POST(request:Request){
 try{
  const body=await request.json() as {action?:string;taskId?:string;voiceId?:string;text?:string;episodeId?:string;assetId?:string;voiceDesignId?:string;pitch?:number;speed?:number;url?:string};
  if(body.action==="audio-proxy"){
   const url=new URL(String(body.url||""));if(!["runninghub.cn","runninghub.ai","myqcloud.com","xiaoyaoyou.com"].some(domain=>url.hostname===domain||url.hostname.endsWith("."+domain)))return Response.json({error:"系统配音地址不受信任"},{status:400});
   const audio=await fetch(url,{cache:"no-store"});if(!audio.ok||!audio.body)return Response.json({error:"系统配音读取失败"},{status:502});return new Response(audio.body,{headers:{"Content-Type":audio.headers.get("content-type")||"audio/mpeg","Cache-Control":"private, no-store"}});
  }
  if(body.action==="voices"){
   const rows=await storyPost<Array<{id?:unknown;key?:unknown;label?:unknown;displayName?:unknown;audioUrl?:unknown}>>("/aivideo/assets/voice-presets",{});
   return Response.json({voices:(Array.isArray(rows)?rows:[]).map(item=>({id:String(item?.id||""),key:String(item?.key||""),label:String(item?.label||item?.displayName||item?.key||""),audioUrl:String(item?.audioUrl||"")}))});
  }
  if(body.action==="design-submit"){
   const episodeId=String(body.episodeId||""),text=String(body.text||"").trim().slice(0,80);if(!episodeId||!text)return Response.json({error:"缺少分集编号或系统对白"},{status:400});
   const assets=await storyPost<Array<{id?:unknown;name?:unknown;type?:unknown;assetType?:unknown}>>("/aivideo/assets/list-by-episode",{episodeId}),matches=assets.filter(item=>/系统/.test(String(item.name||""))&&!/SCENE|PROP/.test(String(item.type||item.assetType||"")));
   if(matches.length!==1)return Response.json({error:"未找到唯一的系统音角色资产"},{status:422});
   const assetId=String(matches[0].id||""),created=await storyPost<Record<string,unknown>>("/aivideo/voice/design/submit",{assetId,prompt:"5至7岁幼女系统精灵声，明显高音区，轻细清脆、稚嫩灵动，带少量电子合成器质感；完全没有成年男性的低频、胸腔共鸣或沙哑感；吐字清楚、冷静播报，香港 TVB 科幻电影国语配音风格，两句话之间自然停顿",previewText:text,clientRequestId:crypto.randomUUID()});
   return Response.json({assetId,voiceDesignId:String(created.voiceDesignId||""),taskId:String(created.remoteTaskId||"")});
  }
  if(body.action==="design-status"){
   const assetId=String(body.assetId||""),voiceDesignId=String(body.voiceDesignId||""),taskId=String(body.taskId||"");if(!assetId||!voiceDesignId||!taskId)return Response.json({error:"缺少音色设计任务资料"},{status:400});
   const task=await storyPost<Record<string,unknown>>("/aivideo/runninghub/query",{taskId,assetId}),status=String(task.status||"").toUpperCase();
   if(["ERROR","FAILED","CANCELED","CANCELLED"].includes(status))return Response.json({status:"FAILED",error:String(task.error||task.errorMessage||"系统音色设计失败")});
   if(!["SUCCESS","DONE","COMPLETED"].includes(status))return Response.json({status:status||"RUNNING"});
   const history=await storyPost<Array<{id?:unknown;audioUrl?:unknown}>>("/aivideo/voice/design/history",{assetId}),item=history.find(value=>String(value.id||"")===voiceDesignId);let url=String(item?.audioUrl||"");
   if(url&&!/^(https?:|data:|blob:|\/)/.test(url)){const signed=await storyPost<{urls?:Record<string,string>}>("/aivideo/cos/presign-url",{objectKeys:[url]});url=String(signed.urls?.[url]||"")}
   if(!url)return Response.json({status:"RUNNING"});return Response.json({status:"SUCCESS"});
  }
  if(body.action==="design-audio"){
   const assetId=String(body.assetId||""),voiceDesignId=String(body.voiceDesignId||"");if(!assetId||!voiceDesignId)return Response.json({error:"缺少系统音色资料"},{status:400});
   const history=await storyPost<Array<{id?:unknown;audioUrl?:unknown}>>("/aivideo/voice/design/history",{assetId}),item=history.find(value=>String(value.id||"")===voiceDesignId);let url=String(item?.audioUrl||"");if(!url)return Response.json({error:"系统配音尚未返回音频"},{status:409});
   if(!/^(https?:|data:|blob:|\/)/.test(url)){const signed=await storyPost<{urls?:Record<string,string>}>("/aivideo/cos/presign-url",{objectKeys:[url]});url=String(signed.urls?.[url]||"")}
   const audio=await fetch(url,{cache:"no-store"});if(!audio.ok||!audio.body)return Response.json({error:"上游系统配音无法读取"},{status:502});return new Response(audio.body,{headers:{"Content-Type":audio.headers.get("content-type")||"audio/mpeg","Cache-Control":"private, no-store"}});
  }
  if(body.action==="submit"){
   const text=String(body.text||"").trim().slice(0,80),voiceId=String(body.voiceId||"").trim();
   if(!text||!voiceId)return Response.json({error:"缺少试听文本或音色编号"},{status:400});
   const pitch=Math.max(-12,Math.min(12,Number(body.pitch)||0)),speed=Math.max(.5,Math.min(2,Number(body.speed)||1)),payload=await runningHubJson("/openapi/v2/rhart-audio/text-to-audio/speech-2.6-turbo",{text,voice_id:voiceId,speed,volume:1,pitch,emotion:"neutral",enable_base64_output:false,english_normalization:false}) as Record<string,unknown>,data=unwrapData(payload),record=data&&typeof data==="object"&&!Array.isArray(data)?data as Record<string,unknown>:{},url=findAudioUrl(payload);
   if(url)return Response.json({status:"SUCCESS",url});
   const taskId=findTaskId(payload);if(!taskId)throw new Error("TK 未返回音色试听任务编号")
   return Response.json({taskId,status:record.status||payload.status||"RUNNING"});
  }
  if(body.action==="status"){
   const taskId=String(body.taskId||"");if(!taskId)return Response.json({error:"缺少音色试听任务编号"},{status:400});
   const payload=await runningHubJson("/openapi/v2/query",{taskId},[0,804,805,813]) as Record<string,unknown>,data=unwrapData(payload) as Record<string,unknown>,status=String(data?.status||payload.status||"").toUpperCase(),url=findAudioUrl(data||payload);
   if(url)return Response.json({status:"SUCCESS",url});
   if(["FAILED","ERROR","CANCELLED","CANCELED"].includes(status)||Number(payload.code)===805)return Response.json({status:"FAILED",error:String(data?.errorMessage||data?.failedReason||payload.msg||"音色试听生成失败")});
   return Response.json({status:status||"RUNNING"});
  }
  return Response.json({error:"不支持的音色试听操作"},{status:400});
 }catch(error){return Response.json({error:error instanceof Error?error.message:"音色试听失败"},{status:502})}
}
