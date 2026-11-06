export type NativeH3Request={shotId:string;appId:string;modelParams?:Record<string,unknown>;promptOverride?:string;bindMentionRefs?:boolean;continuationMode?:string;audioUrls?:string[];referenceSourceVideoId?:string;[key:string]:unknown};
export type CompiledNativeH3={prompt:string;imageUrls:string[];duration:number;ratio:string;resolution:string;warnings:string[];appKey:string;continuityPicturesResolved?:boolean;referenceSlots?:Array<{subject:number;picture:number;name:string;url:string;role?:string}>};
export function parseNativeH3Preview(value:unknown,request:NativeH3Request):CompiledNativeH3{
 if(String(request.appId)!=='64')throw new Error('此入口只接 H3G1 国内保存工作流；未提交其它模型。');
 if(request.continuationMode==='video_extend')throw new Error('H3G1 当前采用真实尾帧续镜，未开放视频延长输入。');
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('官方最终提示词响应无效；未使用本地摘要替代。');
 const preview=value as Record<string,unknown>,params=preview.params;
 if(!params||typeof params!=='object'||Array.isArray(params))throw new Error('官方未返回最终参考资料；未使用工作流默认图片兜底。');
 const data=params as Record<string,unknown>,appKey=String(preview.appKey||'');
 if(!/MINIMAX_H3/i.test(appKey))throw new Error('官方预览模型与 H3G1 不一致。');
 const override=request.bindMentionRefs===true?'':String(request.promptOverride||'').trim(),prompt=override||String(preview.prompt||'').trim();
 if(!prompt)throw new Error('官方最终提示词为空；未提交任务。');
 const images=data.imageUrls;
 if(!Array.isArray(images)||images.some(url=>typeof url!=='string'||!url.trim()))throw new Error('官方参考图列表无效，未静默丢弃参考图。');
 const imageUrls=images.map(value=>{const url=new URL(String(value));if(url.protocol!=='https:')throw new Error('参考图地址必须使用 HTTPS');return url.href});
 if(imageUrls.length>9)throw new Error('参考图超过 H3G1 的九张槽位。');
 const audioUrls=data.audioUrls,videoUrls=data.videoUrls;
 if(!Array.isArray(audioUrls))throw new Error('官方音频参考列表无效；未提交任务。');
 if(!Array.isArray(videoUrls))throw new Error('官方视频参考列表无效；未提交任务。');
 if(videoUrls.length)throw new Error('H3G1 当前未开放视频参考输入；未忽略素材提交。');
 const duration=Number(data.duration),ratio=String(data.ratio||''),resolution=String(data.resolution||'');
 if(!Number.isFinite(duration)||duration<1||duration>30)throw new Error('H3G1 时长须为 1–30 秒。');
 if(!['9:16','16:9'].includes(ratio))throw new Error('H3G1 当前只开放 9:16 和 16:9。');
 if(!['480p','768p','1024p','720p','1080p'].includes(resolution))throw new Error('H3G1 分辨率须为 480p、720p、768p、1024p 或 1080p。');
 const expected=request.modelParams||{};
 for(const [name,actual]of Object.entries({duration,ratio,resolution}))if(expected[name]!==undefined&&String(expected[name])!==String(actual))throw new Error('官方预览返回的 '+name+' 与本次选择不一致。');
 const warnings=Array.isArray(preview.warnings)?preview.warnings.map(String):[];
 // H3G1's saved workflow has no audio input node. Audio references can still
 // be present on a shot because the shared official editor supports them for
 // other models. Ignore only those incidental audio references here so they
 // cannot block image-to-video generation; the saved workflow itself remains
 // unchanged and receives no fabricated or remapped input.
 if(audioUrls.length||request.audioUrls?.length)warnings.push('H3G1 不支持音频参考，本次已自动跳过音频，仅提交提示词、参考图和续画尾帧。');
 return{prompt,imageUrls,duration,ratio,resolution,appKey,warnings};
}
export function withContinuityImage(prompt:string){
 const shifted=prompt.replace(/<Picture\s+(\d+)>/gi,(_,number:string)=>'<Picture '+(Number(number)+1)+'>');
 const sections=['subject_definitions','summary','retention_analysis','detailed_description','overall_soundscape','non_diegetic_music'];
 if(sections.every(name=>new RegExp('(?:^|\\n)\\s*'+name+'\\s*:','i').test(shifted))){
  // Keep continuation inside the authored six-section contract. Picture IDs
  // identify input images; Subject IDs continue to identify the same cast.
  let structured=shifted.replace(/(subject_definitions\s*:\s*)/i,'$1\n<Picture 1> is the starting keyframe: the unmodified final decoded frame of the selected preceding clip. It defines the opening composition, visible poses, gaze and prop state.\n');
  structured=structured.replace(/(retention_analysis\s*:\s*)/i,'$1\n<Picture 1> (starting keyframe, appears in the opening of [Shot 1]): fully_preserved - begin with this complete scene composition, then continue the action forward.\n');
  structured=structured.replace(/(summary\s*:\s*)\[(?:reference generation|keyframe completion\s*\+\s*reference generation)\]/i,'$1[keyframe completion + reference generation]');
  const opening='[Opening continuity] The first visible frame is the complete scene in <Picture 1>. Continue from that state into live action. Other pictures supply identity and object design only; they are never opening, transition or ending shots. Preserve established exposure, white balance, readable skin midtones and light direction; do not inherit compression softness or introduce a darker grade.\n';
  structured=structured.replace(/(detailed_description\s*:[\s\S]*?)(\[Shot 1\])/i,(_,before:string,shot:string)=>before+opening+shot);
  return structured;
 }
 return [
  'CONTINUITY INPUT: <Picture 1> is the unmodified last decoded frame of the selected previous clip. Use it for the exact opening composition, pose, gaze, visible prop state and action phase. Continue forward without an opening reset or replaying completed actions.',
  'IMAGE QUALITY CONTINUITY: Continue the established scene exposure, white balance, natural skin color and color relationships. The decoded still is a continuity guide, not a target for reduced image quality. Reconstruct clean moving detail using the bound original character, location and prop references; do not copy compression artifacts, transient motion blur or softness from the still into the whole new clip. Preserve natural motion blur only where movement requires it.',
  'Keep face midtones and shadow texture readable at the established lighting level. Do not introduce an unmotivated exposure drop, crushed blacks, desaturation, gray haze, added vignette or a darker cinematic grade. Do not globally brighten, relight, oversaturate or sharpen the opening: it must join naturally. Change illumination only when the described scene action explicitly causes it; maintain the established light direction. Other reference layouts, poses and camera framing do not replace the continuing scene.',
 ].join('\n')+'\n\n'+shifted;
}
