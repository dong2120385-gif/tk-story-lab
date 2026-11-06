export type PavoOutput={url:string;kind:"image"|"video"};
export function extractPavoEvents(value:unknown,kind:"image"|"video",eventType="message"){
 const results:PavoOutput[]=[],errors:string[]=[];
 function visit(node:any,depth=0,inherited=""){
  if(depth>12||!node)return;
  if(typeof node==="string"){if(node.length<1000000&&/^[\[{]/.test(node.trim()))try{visit(JSON.parse(node),depth+1,inherited)}catch{}return}
  if(Array.isArray(node)){for(const item of node)visit(item,depth+1,inherited);return}
  if(typeof node!=="object"||node.role==="user")return;
  const type=String(node.type||node.event||inherited),payload=node.data&&typeof node.data==="object"&&!Array.isArray(node.data)?node.data:node;
  if(["GenerationArtifact","GenerationSuccess"].includes(type)){
   const rows=payload.results||payload.data?.results||node.results||[payload];
   for(const row of Array.isArray(rows)?rows:[]){const url=row?.url||row?.image_url||row?.video_url;if(typeof url!=="string"||!/^https:\/\//i.test(url))continue;
    const media=String(row.mimetype||row.mime_type||row.kind||payload.kind||"");const outputKind=/video/i.test(media)||row.video_url?"video":/image/i.test(media)||row.image_url?"image":kind;
    if(outputKind===kind&&!results.some(item=>item.url===url))results.push({url,kind:outputKind});
   }
  }
  if(["GenerationError","GenerationFailed","GenerationRetryAvailable","Error","error"].includes(type)){
   const message=payload.errorMessage||payload.error_message||payload.message||payload.reason||payload.error||node.error;
   if(typeof message==="string"&&message.trim())errors.push(message);
  }
  for(const [key,child] of Object.entries(node))if(!["prompt","images","videos","audios","files","userinfo"].includes(key)&&child!==node)visit(child,depth+1,key==="data"?type:"");
 }
 visit(value,0,eventType);return {results,errors:[...new Set(errors)]};
}
export async function consumePavoStream(response:Response,onEvent:(data:unknown,type:string)=>void,options:{maxDurationMs?:number}={}){
 if(!response.body)throw new Error("未收到 Pavo 事件流，请查询当前会话");
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer="";
 const dispatch=(frame:string)=>{let type="message";const lines:string[]=[];for(const line of frame.split("\n")){if(line.startsWith("event:"))type=line.slice(6).trim();if(line.startsWith("data:"))lines.push(line.slice(5).trimStart())}if(!lines.length)return;const raw=lines.join("\n");if(raw==="[DONE]")return;let data:unknown;try{data=JSON.parse(raw)}catch{return}onEvent(data,type)};
 const deadline=options.maxDurationMs?Date.now()+options.maxDurationMs:0;
 try{while(true){
  const remaining=deadline?deadline-Date.now():0;if(deadline&&remaining<=0){await reader.cancel();return}
  let timer:ReturnType<typeof setTimeout>|undefined;
  const next=deadline?await Promise.race([reader.read(),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),remaining)})]):await reader.read();
  if(timer)clearTimeout(timer);if(!next){await reader.cancel();return}
  const {value,done}=next;buffer=(buffer+(done?decoder.decode():decoder.decode(value,{stream:true}))).replace(/\r\n/g,"\n");let end;while((end=buffer.indexOf("\n\n"))>=0){dispatch(buffer.slice(0,end));buffer=buffer.slice(end+2)}if(buffer.length>2000000)throw new Error("Pavo 事件过大，请查询当前会话");if(done){if(buffer.trim())dispatch(buffer);return}
 }}finally{reader.releaseLock()}
}
