import type {UploadedAsset} from './runninghub';
import {withContinuityImage} from './native-h3-preview';

// Per-run inputs only. The saved graph, links, and output nodes stay untouched.
export function prepareH3ReferencePresentation(workflow:Record<string,unknown>,assets:UploadedAsset[],text:string,continuity:boolean,paddingSourceIndex?:number,continuityPicturesResolved=false){
 const h3=Object.values(workflow).find((node:any)=>/minimax.*h3.*reference.*video/i.test(String(node?.class_type||''))) as {inputs?:Record<string,unknown>}|undefined;
 const slots=Object.keys(h3?.inputs||{}).filter(key=>/^ref_images\.ref_image_\d+$/.test(key)).map(key=>Number(key.split('_').pop())).sort((a,b)=>a-b);
 if(!slots.length||slots.some((slot,index)=>slot!==index))throw new Error('H3G1 参考槽位不连续，未提交。');
 if(assets.length>Math.min(9,slots.length))throw new Error('参考图数量超过原工作流槽位');
 if(continuity&&!assets.length)throw new Error('续镜缺少真实尾帧，未提交。');
 // Normalize only explicit image markers, not dialogue or ordinary numbers.
 let prompt=text.replace(/@image\s*(\d+)\b/gi,'<Picture $1>');
 if(continuityPicturesResolved&&!continuity)throw Error('已定位的尾帧标签缺少真实续镜来源，未提交。');
 const selectedCount=assets.length-(continuity&&!continuityPicturesResolved?1:0);
 for(const match of prompt.matchAll(/<Picture\s+(\d+)>/gi)){
  const index=Number(match[1]);
  if(index<1||index>selectedCount)throw new Error('提示词引用了未绑定的参考图 '+index+'，请先智能识别并核对素材。');
 }
 if(continuity&&!continuityPicturesResolved)prompt=withContinuityImage(prompt);
 if(!assets.length)return{prompt,files:assets,sourceIndices:[] as number[],selectedCount:0};
 // Fixed saved slots must all receive this shot's inputs. Spread unavoidable
 // padding instead of multiplying the last character sheet in every spare slot.
 if(paddingSourceIndex!==undefined&&(!Number.isInteger(paddingSourceIndex)||paddingSourceIndex<0||paddingSourceIndex>=assets.length))throw Error('空余槽位的场景来源无效，未提交。');
 // Prefer the explicitly bound set image for unused fixed slots. Do not
 // multiply character contact sheets when a scene reference is available.
 const sourceIndices=slots.map(index=>index<assets.length?index:paddingSourceIndex??index%assets.length),files=sourceIndices.map(index=>assets[index]);
 const duplicates=sourceIndices.flatMap((source,index)=>index>=assets.length?[`<Picture ${index+1}> repeats <Picture ${source+1}>; it adds no actor, object, viewpoint or shot.`]:[]);
 const roles=[
  'REFERENCE INTERPRETATION: Render the described action as one continuous live-action scene.',
  'When a character reference contains front, side, back and facial views, all panels describe the SAME individual. Fuse their facial geometry, hair and costume into that individual; render only the cast and count explicitly required by the shot description.',
  'Reference-sheet panels, borders, labels and studio backgrounds are source-document layout, not scene content. Keep the camera inside the described physical set throughout the clip, including its final frame.',
  continuity?'Only <Picture 1> defines the opening scene state. Other references supply identity, costume, location or prop appearance; their poses and framing do not replace the continuing action.':'Use references for identity, costume, location and prop appearance; staging and camera movement follow the shot description.',
  ...duplicates,
 ].join('\n');
 // Do not append image instructions to the music section of a structured
 // prompt. Keep them with the visual description, before its first shot.
 const structured=/(?:^|\n)\s*detailed_description\s*:/i.test(prompt)&&/\[Shot 1\]/i.test(prompt);
 const finalPrompt=structured?prompt.replace(/(detailed_description\s*:[\s\S]*?)(\[Shot 1\])/i,(_,before:string,shot:string)=>before+roles+'\n\n'+shot):prompt+'\n\n'+roles;
 return{prompt:finalPrompt,files,sourceIndices,selectedCount:assets.length};
}
