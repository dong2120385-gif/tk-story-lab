export type PavoMediaKind="image"|"video"|"audio";
export type PavoReference={url:string;meta_data?:Record<string,unknown>;duration?:number;size?:number;mimeType?:string;width?:number;height?:number};
export const PAVO_MEDIA_ACCEPT={image:"image/png,image/jpeg,image/webp",video:"video/mp4,video/webm,video/quicktime",audio:"audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/flac,audio/webm"};
export const mediaLabel={image:"图片",video:"视频",audio:"音频"};
export function referenceLimit(spec:any,type:PavoMediaKind){const count=Number(spec?.[`input_${type}`]?.max_count);return Number.isFinite(count)?Math.max(0,Math.floor(count)):type==="image"?9:0}
export function referenceError(spec:any,type:PavoMediaKind,items:PavoReference[]){
 if(items.length>referenceLimit(spec,type))return `当前模型最多支持 ${referenceLimit(spec,type)} 个${mediaLabel[type]}参考`;
 const limit=spec?.[`input_${type}`];for(const item of items){
  const maxSize=Math.min(type==="image"?50*1024*1024:100*1024*1024,Number(limit?.max_file_size_bytes)||Infinity);if(item.size&&item.size>maxSize)return `${mediaLabel[type]}参考不能超过 ${Math.floor(maxSize/1024/1024)}MB`;
  if(item.mimeType&&Array.isArray(limit?.mime_types)&&limit.mime_types.length&&!limit.mime_types.includes(item.mimeType))return `当前模型不支持 ${item.mimeType} 格式`;
  if(type!=="image"){if(!Number.isFinite(item.duration)||!(item.duration!>0))return `无法读取${mediaLabel[type]}时长，请使用可正常播放的文件`;const range=limit?.duration_range_seconds;if(Array.isArray(range)&&range.length===2&&(item.duration!<Number(range[0])||item.duration!>Number(range[1])))return `${mediaLabel[type]}参考时长应为 ${range[0]} 至 ${range[1]} 秒`}
  if(item.width&&item.height){for(const [value,range,label] of [[Math.min(item.width,item.height),limit?.side_length_range,"短边"],[Math.max(item.width,item.height),limit?.side_length_range,"长边"],[item.width/item.height,limit?.aspect_ratio_range,"宽高比"],[item.width*item.height,type==="video"?limit?.frame_pixel_count_range:limit?.pixel_count_range,"像素数"]] as [number,number[]|undefined,string][]){if(Array.isArray(range)&&range.length===2&&(value<Number(range[0])||value>Number(range[1])))return `${mediaLabel[type]}${label}不在模型支持范围内`}}
 }
 const total=items.reduce((sum,item)=>sum+(Number(item.duration)||0),0),range=limit?.total_duration_range_seconds;if(items.length&&Array.isArray(range)&&range.length===2&&total>Number(range[1])+.001)return `${mediaLabel[type]}参考总时长不能超过 ${range[1]} 秒`;
 return "";
}
export async function localReferenceMetadata(file:File,type:PavoMediaKind):Promise<Omit<PavoReference,"url">>{
 const base={size:file.size,mimeType:file.type};return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file);let settled=false;const media=type==="image"?new Image():document.createElement(type);const finish=(data?:Omit<PavoReference,"url">)=>{if(settled)return;settled=true;clearTimeout(timer);URL.revokeObjectURL(url);if(type!=="image"){(media as HTMLMediaElement).removeAttribute("src");(media as HTMLMediaElement).load()}data?resolve(data):reject(new Error(`无法读取${mediaLabel[type]}，请使用可正常播放的文件`))};const timer=setTimeout(()=>finish(),15000);media.onerror=()=>finish();if(type==="image"){(media as HTMLImageElement).onload=()=>finish({...base,width:(media as HTMLImageElement).naturalWidth,height:(media as HTMLImageElement).naturalHeight})}else{const element=media as HTMLMediaElement;element.preload="metadata";element.muted=true;element.onloadedmetadata=()=>Number.isFinite(element.duration)&&element.duration>0?finish({...base,duration:element.duration,...type==="video"?{width:(element as HTMLVideoElement).videoWidth,height:(element as HTMLVideoElement).videoHeight}:{}}):finish()}media.src=url})
}
