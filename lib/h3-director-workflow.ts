import type {NodeOverride,UploadedAsset} from './runninghub';

type JsonObject=Record<string,unknown>;
const object=(value:unknown):JsonObject=>value&&typeof value==='object'&&!Array.isArray(value)?value as JsonObject:{};
function parseTimeline(value:unknown):JsonObject{if(typeof value==='string')try{return object(JSON.parse(value))}catch{}return{}}

// Build documented per-run widgets for the saved Director graph. The graph is
// never cloned or rewritten; reference images travel in timeline_data.
export function savedH3DirectorInputs(workflow:JsonObject,prompt:string,assets:UploadedAsset[],options:{duration?:number;ratio?:string;resolution?:string}={}){
 const unet=Object.values(workflow).map(object).find(value=>/UNETLoader/i.test(String(value.class_type||value.classType||''))),unetName=String(object(unet?.inputs).unet_name||'');
 if(unetName!=='minimax_h3_ref2va_pruned_int8_convrot.safetensors')throw new Error(`H3 Director r2v 必须使用 ref2va 权重；当前为 ${unetName||'未配置'}`);
 const entry=Object.entries(workflow).find(([,value])=>/MiniMaxH3Director/i.test(String(object(value).class_type||object(value).classType||'')));
 if(!entry)throw new Error('minimax_h3_director_r2v-D-Y-T 缺少 MiniMaxH3Director 节点');
 const [nodeId,nodeRaw]=entry,inputs=object(object(nodeRaw).inputs);
 for(const field of ['task_type','global_prompt','frame_rate','width','height','ref_max_size','total_frames','timeline_data'])if(!(field in inputs))throw new Error(`导演台工作流未开放参数 ${field}`);
 const files=assets.filter((asset,index,all)=>(!asset.mimeType||asset.mimeType.startsWith('image/'))&&asset.fileName&&all.findIndex(other=>other.fileName===asset.fileName)===index);
 if(files.length>9)throw new Error('MiniMax H3 Director r2v 最多支持 9 张参考图');
 const duration=Number(options.duration??5),ratio=options.ratio||'16:9',resolution=options.resolution||'768p';
 if(!Number.isFinite(duration)||duration<1||duration>30)throw new Error('导演台单镜时长须为 1–30 秒');
 if(!['16:9','9:16'].includes(ratio))throw new Error('导演台当前只开放 16:9 和 9:16');
 const sizes:Record<string,[number,number]>={'480p':[864,480],'768p':[1376,768],'1024p':[1824,1024],'1080p':[1920,1088]};
 if(!sizes[resolution])throw new Error('导演台当前只开放 480p、768p、1024p 和 1080p');
 const landscape=sizes[resolution],width=ratio==='9:16'?landscape[1]:landscape[0],height=ratio==='9:16'?landscape[0]:landscape[1],longEdge=Math.max(width,height),raw=Math.max(5,Math.round(duration*24)),frames=raw+((5-raw%17+17)%17);
 const refs=files.map((asset,index)=>({index,imageFile:asset.fileName,imageB64:''}));
 const tagGuide=files.map((_,index)=>`<Picture ${index+1}>：参考图槽位 ${index+1}`).filter(line=>!prompt.includes(line.split('：')[0])).join('\n'),directorPrompt=tagGuide?`【Director 参考素材】\n${tagGuide}\n\n${prompt}`:prompt;
 const timeline=parseTimeline(inputs.timeline_data),global=object(timeline.global),segments=Array.isArray(timeline.segments)?timeline.segments:[];
 const nextTimeline={...timeline,version:Number(timeline.version)||4,editMode:'global',timelineMode:'gen_blank',totalFrames:frames,frameRate:24,width,height,refMaxSize:longEdge,output:{...object(timeline.output),mode:'fixed',longEdge,width,height,maxExportFrames:0,exportMode:'all'},global:{...global,taskType:'r2v — 参考主体生视频(Reference to Video)',prompt:directorPrompt,refs,commonEnabled:true,commonCollapsed:false,referenceVideo:{},continuousReference:false,genImage:{imageFile:''}},segments:[{...object(segments[0]),id:String(object(segments[0]).id||'s0'),start:0,length:frames,frameCount:frames,durationSec:duration,prompt:'',taskType:'',refs:[],referenceVideo:{},genImage:{imageFile:''},negativePrompt:''}],gen:{...object(timeline.gen),defaultFrameCount:frames},runSelectEnabled:false,runSelection:[]};
 const nodeInfoList:NodeOverride[]=[
  {nodeId,fieldName:'task_type',fieldValue:'r2v — 参考主体生视频(Reference to Video)'},{nodeId,fieldName:'global_prompt',fieldValue:directorPrompt},{nodeId,fieldName:'frame_rate',fieldValue:24},{nodeId,fieldName:'width',fieldValue:width},{nodeId,fieldName:'height',fieldValue:height},{nodeId,fieldName:'ref_max_size',fieldValue:longEdge},{nodeId,fieldName:'total_frames',fieldValue:frames},{nodeId,fieldName:'timeline_data',fieldValue:JSON.stringify(nextTimeline)},
 ];
 return{nodeInfoList,settings:{duration,frames,actualDuration:frames/24,width,height,ratio,resolution,referenceCount:files.length,unetName,executionMode:'saved-director-r2v',workflowName:'minimax_h3_director_r2v-D-Y-T'}};
}
