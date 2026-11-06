import {PAVO_MEDIA_ACCEPT,referenceLimit,type PavoMediaKind} from "@/lib/pavo-references";
import {pavoOwnerToken} from '@/lib/pavo-owner-auth';
import {pavoToken,pavoJson,pavoFailure,PavoError,PAVO_MODELS,PAVO_FULL_VIDEO} from "@/lib/pavo";
export const runtime="edge";
export async function POST(request:Request){try{
 const token=await pavoOwnerToken(request),form=await request.formData(),file=form.get("file"),purpose=String(form.get("purpose")||""),composition=purpose==="composition",type:PavoMediaKind=purpose==="reference-video"||composition?"video":purpose==="reference-audio"?"audio":"image";
 if(!(file instanceof File)||!PAVO_MEDIA_ACCEPT[type].split(",").includes(file.type))throw new PavoError(type==="video"?"请上传 MP4、MOV 或 WebM 视频":type==="audio"?"请上传 MP3、WAV、M4A、AAC、OGG 或 FLAC 音频":"请上传 PNG、JPG 或 WebP 图片",400);
 let maxBytes=(type==="image"?50:100)*1024*1024;
 if(!composition&&type!=="image"){const model=form.get("modelKey")==="full"?PAVO_FULL_VIDEO:PAVO_MODELS.video,capability=await pavoJson(`/v1/aigc/model-capability-spec?model_code=${model.code}`,token),spec=capability?.model?.video,limit=spec?.[`input_${type}`];if(referenceLimit(spec,type)===0)throw new PavoError(`当前免费模型不支持${type==="video"?"视频":"音频"}参考`,400);if(Number(limit?.max_file_size_bytes)>0)maxBytes=Math.min(maxBytes,Number(limit.max_file_size_bytes));if(limit?.mime_types?.length&&!limit.mime_types.includes(file.type))throw new PavoError("当前模型不支持这个文件格式",400)}
 if(!file.size||file.size>maxBytes)throw new PavoError(`文件不能为空且不能超过 ${Math.floor(maxBytes/1024/1024)}MB`,413);
 const signed=await pavoJson("/v1/file/presigned-url",token,{purpose:"chat_attachment",content_type:file.type,filename:file.name,file_size:file.size});
 const upload=new URL(String(signed?.upload_url||"")),publicUrl=new URL(String(signed?.public_url||""));
 if(upload.protocol!=="https:"||publicUrl.protocol!=="https:"||upload.username||upload.password)throw new PavoError("Pavo 上传地址无效");
 const response=await fetch(upload.href,{method:"PUT",headers:signed.required_headers||{},body:file,signal:AbortSignal.timeout(60000),redirect:"manual"});
 if(response.status>=300&&response.status<400)throw new PavoError("素材上传地址已重定向，请重新上传",502);
 if(!response.ok)throw new PavoError(`素材上传失败（${response.status}）`);
 await pavoJson("/v1/file/inspect",token,{content_type:file.type,url:publicUrl.href});
 return Response.json({url:publicUrl.href,...signed.meta_data?{meta_data:signed.meta_data}:{}},{headers:{"Cache-Control":"no-store"}});
}catch(error){return pavoFailure(error)}}
