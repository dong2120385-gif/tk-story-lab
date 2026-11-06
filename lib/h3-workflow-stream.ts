type Media=Record<string,unknown>;
export function h3WorkflowVideoUrl(wssUrl:string,output:unknown):string{
 const candidates:Media[]=[];
 const visit=(value:unknown)=>{if(!value||typeof value!=='object')return;if(Array.isArray(value)){value.forEach(visit);return}const row=value as Media;if(row.filename||row.fileUrl||row.url)candidates.push(row);Object.values(row).filter(v=>v&&typeof v==='object').forEach(visit)};
 visit(output);
 const media=candidates.find(row=>/\.mp4(?:$|\?)|video\/(?:h264-mp4|mp4)/i.test(String(row.filename||row.fileUrl||row.url||row.format||'')));
 if(!media)return '';
 if(media.fileUrl||media.url)return String(media.fileUrl||media.url);
 const ws=new URL(wssUrl),query=new URLSearchParams({filename:String(media.filename),subfolder:String(media.subfolder||''),type:String(media.type||'output'),auth:ws.searchParams.get('Rh-Comfy-Auth')||''});
 const identify=ws.searchParams.get('Rh-Identify');if(identify)query.set('identify',identify);
 for(const key of ['c_host','c_port','clientId','workflowId','target']){const value=ws.searchParams.get(key);if(value)query.set(key,value)}
 if(media.format)query.set('format',String(media.format));
 if(media.frame_rate)query.set('frame_rate',String(media.frame_rate));
 return '/api/runninghub/media?'+query.toString();
}
// Only accept the executed event of the saved workflow's final video node.
export function openH3WorkflowStream(wssUrl:string,onVideo:(url:string)=>void){
 if(!/^wss?:\/\//i.test(wssUrl))return ()=>{};
 const socket=new WebSocket(wssUrl);
 socket.addEventListener('message',event=>{if(typeof event.data!=='string')return;try{const message=JSON.parse(event.data),detail=message.data||{};if(message.type!=='executed'||String(detail.node||detail.display_node||'')!=='91')return;const url=h3WorkflowVideoUrl(wssUrl,detail.output);if(url)onVideo(url)}catch{}});
 return ()=>socket.close();
}
