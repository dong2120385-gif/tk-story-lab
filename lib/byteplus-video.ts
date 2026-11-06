import {claimNativeShot,findNativeTask,findNativeVideo,indexNativeTask,releaseNativeShot,saveNativeVideo,type NativeWorkflowRecord} from './native-workflow-ledger';
import {attachCapture,persistBytePlusOutput,prepareBytePlusCapture} from './workflow-receiver';

export const BYTEPLUS_VIDEO_MODEL='dreamina-seedance-2-5-260628';
const BASE='https://ark.ap-southeast.bytepluses.com/api/v3';
export type BytePlusStartInput={prompt?:string;imageUrls?:string[];audioUrls?:string[];videoUrls?:string[];duration?:number;ratio?:string;resolution?:string};

function apiKey(){const value=process.env.BYTEPLUS_ARK_API_KEY||process.env.ARK_API_KEY||'';if(!value)throw new Error('BYTEPLUS_API_KEY_MISSING：BytePlus API Key 尚未写入站点密钥');return value}
function mediaUrl(value:string){const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error('BytePlus 参考素材必须是 HTTPS 地址');return url.href}
export function bytePlusRequest(input:BytePlusStartInput,callbackUrl:string){
 const prompt=String(input.prompt||'').trim();if(!prompt)throw new Error('提示词不能为空');
 const duration=Math.max(4,Math.min(30,Math.round(Number(input.duration)||5)));
 const ratio=['adaptive','16:9','9:16','1:1','4:3','3:4','21:9'].includes(String(input.ratio))?String(input.ratio):'adaptive';
 const resolution=['480p','720p','1080p'].includes(String(input.resolution))?String(input.resolution):'720p';
 const images=(input.imageUrls||[]).filter(Boolean).slice(0,9).map(mediaUrl),audios=(input.audioUrls||[]).filter(Boolean).slice(0,3).map(mediaUrl),videos=(input.videoUrls||[]).filter(Boolean).slice(0,3).map(mediaUrl);
 const content:Array<Record<string,unknown>>=[{type:'text',text:prompt}];
 images.forEach((url,index)=>content.push({type:'image_url',image_url:{url},...(index===0?{role:'first_frame'}:{})}));
 videos.forEach(url=>content.push({type:'video_url',video_url:{url},role:'reference_video'}));
 audios.forEach(url=>content.push({type:'audio_url',audio_url:{url},role:'reference_audio'}));
 return{model:BYTEPLUS_VIDEO_MODEL,content,generate_audio:true,ratio,duration,resolution,output_format:'mp4',watermark:false,callback_url:callbackUrl,execution_expires_after:3600};
}
async function api(path:string,init?:RequestInit){const response=await fetch(BASE+path,{...init,headers:{Authorization:'Bearer '+apiKey(),'Content-Type':'application/json',...(init?.headers||{})},cache:'no-store'}),text=await response.text();let data:any;try{data=text?JSON.parse(text):{}}catch{data={message:text}}if(!response.ok)throw new Error(`BytePlus API ${response.status}：${data?.error?.message||data?.message||'请求失败'}`);return data}

export async function submitBytePlusVideo(input:BytePlusStartInput,origin:string){
 apiKey();
 const now=new Date().toISOString(),id='tk-workflow:'+crypto.randomUUID(),record:NativeWorkflowRecord={id,episodeId:'toolbox',shotId:id,shotIndex:0,status:'SUBMITTING',createdAt:now,updatedAt:now,provider:'byteplus',promptSnapshot:{finalPrompt:String(input.prompt||'').trim(),model:BYTEPLUS_VIDEO_MODEL,duration:input.duration,ratio:input.ratio,resolution:input.resolution,outputNodeId:'91',tailNodes:['331','332','900','901','902','903']}};
 await claimNativeShot(record.episodeId,record.shotId,record);let requested=false;
 try{const callbackUrl=await prepareBytePlusCapture(record,origin),request=bytePlusRequest(input,callbackUrl);record.promptSnapshot={...record.promptSnapshot,duration:request.duration,ratio:request.ratio,resolution:request.resolution};record.submissionStage='CREATE_REQUESTED';await saveNativeVideo(record);requested=true;
  const result=await api('/contents/generations/tasks',{method:'POST',body:JSON.stringify(request)}),taskId=String(result.id||'');if(!/^cgt-[a-zA-Z0-9_-]{6,120}$/.test(taskId))throw new Error('BytePlus 未返回可核对的任务 ID');record.taskId=taskId;record.status=String(result.status||'queued').toLowerCase()==='running'?'RUNNING':'QUEUED';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);await indexNativeTask(record);await attachCapture(record,undefined);return record;
 }catch(error){const message=error instanceof Error?error.message:String(error),definite=!requested||/^BytePlus API \d+：/.test(message)||/未返回可核对的任务 ID/.test(message);record.status=definite?'FAILED':'UNKNOWN';record.submissionError=message.slice(0,500);record.error=definite?'BytePlus 未创建任务：'+record.submissionError:'BytePlus 提交结果待核对：'+record.submissionError+'。未自动重试。';record.updatedAt=new Date().toISOString();await saveNativeVideo(record);if(definite)await releaseNativeShot(record);throw error}
}
export async function syncBytePlusVideo(taskId:string){const record=await findNativeTask(taskId);if(!record||record.provider!=='byteplus')throw new Error('BYTEPLUS_TASK_NOT_FOUND');if(record.status==='DONE'||record.status==='FAILED')return record;const result=await api('/contents/generations/tasks/'+encodeURIComponent(taskId)),status=String(result.status||'').toLowerCase();record.updatedAt=new Date().toISOString();if(status==='succeeded'&&result.content?.video_url){const saved=await persistBytePlusOutput(record,String(result.content.video_url));return saved||await findNativeVideo(record.id)||record}if(['failed','expired','cancelled','canceled'].includes(status)){record.status='FAILED';record.error=String(result.error?.message||result.error||`BytePlus 任务${status}`);await releaseNativeShot(record)}else record.status=status==='running'?'RUNNING':'QUEUED';await saveNativeVideo(record);return record}
