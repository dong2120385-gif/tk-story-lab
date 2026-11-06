import {referenceError,type PavoReference} from "./pavo-references";
export const PAVO_API_BASE="https://api.pavo-ai.cn/api";
export const PAVO_MODELS={image:{code:"agnes-image",mode:"generate_image",name:"Agnes Image 2.5 Flash"},video:{code:"agnes-video-new-flash",mode:"omni_to_video",name:"Agnes Video 2.5 Flash"}} as const;
export const PAVO_FULL_VIDEO={code:"agnes-video-new",mode:"omni_to_video",name:"Agnes Video 2.5 全能参考"} as const;
export type PavoKind=keyof typeof PAVO_MODELS;
export class PavoError extends Error { constructor(message:string,public status=502){super(message)} }
export function pavoToken(request:Request){const cookies=new Map((request.headers.get("Cookie")||"").split(";").map(part=>{const i=part.indexOf("=");return [part.slice(0,i).trim(),part.slice(i+1)]}));let saved="";try{saved=decodeURIComponent(Array.from({length:4},(_,i)=>cookies.get(`tk_pavo_auth_${i}`)||"").join(""))}catch{}const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim()||saved;if(!token||token.length>12000||/[\r\n]/.test(token))throw new PavoError("请先连接你的 Pavo 账号",401);return token}
export function pavoAuthCookies(headers:Headers,token=""){
 const encoded=encodeURIComponent(token);if(encoded.length>12000)throw new PavoError("Pavo 授权内容过长",400);
 for(let i=0;i<4;i++){const value=encoded.slice(i*3000,(i+1)*3000);headers.append("Set-Cookie",`tk_pavo_auth_${i}=; Path=/api/pavo; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);headers.append("Set-Cookie",`tk_pavo_auth_${i}=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict${value?"":"; Max-Age=0"}`)}
 headers.append("Set-Cookie",`tk_pavo_connected=${token?"1":""}; Path=/; Secure; SameSite=Strict${token?"":"; Max-Age=0"}`);
}
export function pavoHeaders(token:string){return {Authorization:`Bearer ${token}`,"Content-Type":"application/json","X-User-Language":"zh","X-Platform":"1","X-App-Timezone":"Asia/Shanghai","X-Client-Time-Ms":String(Date.now())}}
export async function pavoJson(path:string,token:string,body?:unknown){
 const response=await fetch(PAVO_API_BASE+path,{method:body===undefined?"GET":"POST",headers:pavoHeaders(token),...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(response.status===401)throw new PavoError("Pavo 授权已过期，请重新连接",401);
 const text=await response.text(),payload=JSON.parse(text.replace(/("(?:conversation_id|conversationId|task_id|taskId|visual_id|project_id|id)"\s*:\s*)(\d{16,})/g,'$1"$2"')) as Record<string,any>;
 if(payload.code==="000501")throw new PavoError("Pavo 授权已过期，请重新连接",401);
 if(!response.ok||payload.code!=="000000"){const extra=payload.errors||payload.detail||payload.data;let detail="";if(extra&&typeof extra==="object")detail=JSON.stringify(extra,(key,value)=>/token|authorization|password|cookie|input|url/i.test(key)?undefined:value).split(token).join("[redacted]").slice(0,1000);throw new PavoError(String(payload.message||`Pavo 请求失败（${response.status}）`)+(detail?`：${detail}`:""),response.status===429?429:502)}
 return payload.data;
}
export async function checkFreeModel(kind:PavoKind,token:string){
 const model=PAVO_MODELS[kind],data=await pavoJson(`/v1/pixa/mode_support_models?mode_code=${model.mode}`,token);
 const row=data?.models?.find((item:any)=>(item.code||item.model_code)===model.code);
 if(!row||row.is_online===false||!row.tags?.some((tag:any)=>tag.code==="free"))throw new PavoError("该 Flash 模型当前未标记免费，已停止提交，请稍后查看 Pavo",409);
 return model;
}
/** Official web image submission omits count; estimation count is a separate contract. */
export function pavoImagePayload(input:ReturnType<typeof generationInput>,conversationId:string,resolution:string){
 const blocks=[...input.images.map((image,index)=>({type:'image',url:image.url,source_index:index+1})),{type:'text',content:input.prompt}];
 return {conversation_id:conversationId,mode:PAVO_MODELS.image.mode,model:PAVO_MODELS.image.code,prompt:input.prompt,creative_prompt_json:JSON.stringify(blocks),resolution,...input.images.length?{images:input.images.map(({url,meta_data})=>({url,...meta_data?{meta_data}:{}}))}:{},...input.ratio?{ratio:input.ratio}:{}};
}
export function generationInput(body:Record<string,any>){
 const kind:PavoKind=body.kind==="image"?"image":body.kind==="video"?"video":(()=>{throw new PavoError("请选择图片或视频生成",400)})();
 const prompt=String(body.prompt||"").trim();if(!prompt||prompt.length>12000)throw new PavoError("请填写不超过 12000 字的提示词",400);
 const normalize=(value:unknown):PavoReference[]=>{const rows=Array.isArray(value)?value:[];if(rows.length>20)throw new PavoError("参考素材数量过多",400);return rows.map((item:any)=>{let url:URL;try{url=new URL(item.url)}catch{throw new PavoError("参考素材地址无效",400)}if(url.protocol!=="https:"||url.username||url.password)throw new PavoError("参考素材必须使用 HTTPS 地址",400);const metadata:Record<string,any>={};for(const key of ["duration","size","width","height"]){const number=Number(item[key]);if(Number.isFinite(number)&&number>0)metadata[key]=number}return{url:url.href,...item.meta_data&&typeof item.meta_data==="object"?{meta_data:item.meta_data}:{},...item.mimeType?{mimeType:String(item.mimeType)}:{},...metadata}})};
 const refs=normalize(body.images),videos=normalize(body.videos),audios=normalize(body.audios);if(refs.length>9)throw new PavoError("最多使用 9 张参考图",400);if(kind==="image"&&(videos.length||audios.length))throw new PavoError("视频和音频参考仅用于全能生视频",400);
 const duration=Number(body.duration??5);if(kind==="video"&&(!Number.isInteger(duration)||duration<1||duration>30))throw new PavoError("视频时长应为 1 至 30 秒",400);
 const ratio=["16:9","9:16","1:1","4:3","3:4"].includes(body.ratio)?body.ratio:undefined;
 const resolution=String(body.resolution||"").trim();
 return {kind,prompt,images:refs,videos,audios,duration,ratio,resolution,sound:body.sound===true,modelKey:kind==="video"&&body.modelKey==="full"?"full":"free",acceptedCredits:typeof body.acceptedCredits==="number"&&Number.isFinite(body.acceptedCredits)&&body.acceptedCredits>=0?body.acceptedCredits:undefined};
}
export async function freeEstimate(input:ReturnType<typeof generationInput>,token:string,quoteOnly=false){
 let model:{code:string;mode:string;name:string}=PAVO_MODELS[input.kind];
 if(input.modelKey==="full"){model=PAVO_FULL_VIDEO;const available=await pavoJson(`/v1/pixa/mode_support_models?mode_code=${model.mode}`,token);if(!available?.models?.some((row:any)=>(row.code||row.model_code)===model.code&&row.is_online!==false))throw new PavoError("完整全能参考模型暂不可用",409)}else model=await checkFreeModel(input.kind,token);
 const capability=await pavoJson(`/v1/aigc/model-capability-spec?model_code=${model.code}`,token),spec=capability?.model?.[input.kind];
 const resolutions=(spec?.supported_resolutions||[]).map((row:any)=>typeof row==="string"?row:row.value).filter(Boolean);
 const requested=String(input.resolution||'').toLowerCase(),aliases:Record<string,string>={"1k":"sd","2k":"hd","4k":"uhd",sd:"1k",hd:"2k",uhd:"4k"};
 const resolution=requested?(resolutions.find((value:string)=>value.toLowerCase()===requested)||(input.kind==='image'&&model.code===PAVO_MODELS.image.code?resolutions.find((value:string)=>value.toLowerCase()===aliases[requested]):undefined)):(resolutions.includes(spec?.default_resolution)?spec.default_resolution:resolutions[0]);
 if(requested&&!resolution)throw new PavoError("该模型不支持所选分辨率，请重新选择",400);
 if(!resolution)throw new PavoError("未取得模型支持的清晰度，已停止提交",409);
 for(const [type,items] of [["image",input.images],["video",input.videos],["audio",input.audios]] as const){const error=referenceError(spec,type,items);if(error)throw new PavoError(error,400)}
 const inputCount=input.images.length+input.videos.length+input.audios.length;if(Number(spec?.max_total_count)>0&&inputCount>Number(spec.max_total_count))throw new PavoError(`参考素材合计最多 ${spec.max_total_count} 个`,400);
 if(input.sound&&spec?.supports_generated_audio===false)throw new PavoError("当前模型不支持生成声音",400);
 const totalVideoSeconds=input.videos.reduce((sum,item)=>sum+(item.duration||0),input.duration);if(Number(spec?.max_total_input_output_video_seconds)>0&&totalVideoSeconds>Number(spec.max_total_input_output_video_seconds))throw new PavoError(`视频参考与生成时长合计不能超过 ${spec.max_total_input_output_video_seconds} 秒`,400);
 const durations=Array.isArray(spec?.duration_seconds)?spec.duration_seconds.map(Number).filter(Number.isFinite):[];
 if(input.kind==="video"&&durations.length&&(input.duration<Math.min(...durations)||input.duration>Math.max(...durations)))throw new PavoError(`该模型支持 ${Math.min(...durations)} 至 ${Math.max(...durations)} 秒视频`,400);
 const outputs=[{count:1,media_type:input.kind,resolution,...(input.kind==="video"?{duration_seconds:input.duration,gen_audio:input.sound}:{})}];
 const inputs=[...input.images.map(()=>({count:1,media_type:"image"})),...input.videos.map(item=>({count:1,media_type:"video",duration_seconds:item.duration})),...input.audios.map(item=>({count:1,media_type:"audio",duration_seconds:item.duration}))];
 const data=await pavoJson("/v1/aigc/credits/estimate",token,{model_code:model.code,model_type:input.kind,outputs,...inputs.length?{inputs}:{}});
 const cost=data?.required_credits;if(cost===null||cost===undefined||String(cost).trim()===""||(!Number.isFinite(Number(cost))||Number(cost)<0))throw new PavoError("未能确认本次积分费用，已停止提交",409);
 if(Number(cost)!==0&&input.modelKey!=="full")throw new PavoError(`本次预估需要 ${cost} 积分，免费通道已停止提交`,409);
 if(input.modelKey==="full"&&!quoteOnly&&(input.acceptedCredits===undefined||Number(cost)>input.acceptedCredits))throw new PavoError(`本次预估 ${cost} 积分，请先确认费用后再生成`,409);
 return {model,credits:Number(cost),resolution};
}
export function pavoFailure(error:unknown){const status=error instanceof PavoError?error.status:502,headers=new Headers({"Cache-Control":"no-store"});if(status===401)pavoAuthCookies(headers);return Response.json({error:error instanceof Error?error.message:"Pavo 请求失败"},{status,headers})}
