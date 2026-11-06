import {buildNodeOverrides,type UploadedAsset,type NodeOverride} from './runninghub';

// Build only documented per-run inputs. Never clone, prune, rewrite or submit a graph.
export function savedH3Inputs(workflow:Record<string,unknown>,prompt:string,assets:UploadedAsset[],options:{duration?:number;ratio?:string;resolution?:string}={}){
 const entry=Object.entries(workflow).find(([,value])=>value&&typeof value==='object'&&/minimax.*h3.*reference.*video/i.test(String((value as Record<string,unknown>).class_type||'')));
 if(!entry)throw new Error('原工作流缺少 H3 多参考生成节点');
 const [nodeId,node]=entry,inputs=(node as {inputs:Record<string,unknown>}).inputs;
 const slots=Object.keys(inputs).filter(key=>/^ref_images\.ref_image_\d+$/.test(key));
 const files=assets.filter(asset=>(!asset.mimeType||asset.mimeType.startsWith('image/'))&&asset.fileName);
 // With no uploaded images, omit image overrides and let the saved workflow use its own references.
 if(files.length>Math.min(9,slots.length))throw new Error('参考图数量超过原工作流槽位');
 const duration=Number(options.duration??15),ratio=options.ratio||'16:9',resolution=options.resolution||'768p';
 if(!Number.isFinite(duration)||duration<1||duration>30)throw new Error('H3 单镜时长须为 1–30 秒');
 if(!['16:9','9:16'].includes(ratio)||!['480p','768p','1024p','720p','1080p'].includes(resolution))throw new Error('不支持的 H3 画幅或分辨率');
 const dimensions:Record<string,[number,number]>={'480p':[864,480],'768p':[1376,768],'1024p':[1824,1024],'720p':[1280,736],'1080p':[1920,1088]};
 const [long,short]=dimensions[resolution];
 const width=ratio==='9:16'?short:long,height=ratio==='9:16'?long:short,raw=Math.max(5,Math.round(duration*24)),frames=raw+((5-raw%17+17)%17);
 const nodeInfoList:NodeOverride[]=buildNodeOverrides(workflow,prompt,files);
 // Width/height/length are task inputs, not saved workflow configuration.
 for(const [fieldName,fieldValue]of Object.entries({width,height,length:frames})){
  if(!(fieldName in inputs))throw new Error(`原工作流未开放参数 ${fieldName}`);
  nodeInfoList.push({nodeId,fieldName,fieldValue});
 }
 return {nodeInfoList,settings:{duration,frames,actualDuration:frames/24,width,height,ratio,resolution,referenceCount:files.length,executionMode:'saved-workflow'}};
}
