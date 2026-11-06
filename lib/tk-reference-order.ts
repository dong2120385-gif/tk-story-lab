import type {CompiledNativeH3} from './native-h3-preview';

const roleOrder:Record<string,number>={CHARACTER:0,SCENE:1,PROP:2};
const rank=(a:any)=>roleOrder[String(a.role||a.assetType||'').toUpperCase()]??3;
const key=(value:string)=>{const u=new URL(value);return u.origin+u.pathname};
export type ReferenceSlot={subject:number;picture:number;name:string;url:string;role?:string};

// The editor groups assets by role, preserving their order within each group.
// This changes only execution inputs, never the saved workflow graph.
export function orderTKReferences(compiled:CompiledNativeH3,shot:any,reserveTailSubject=false){
 const original=[...compiled.imageUrls];
 const assets=(Array.isArray(shot.shotAssets)?shot.shotAssets:[]).map((a:any,i:number)=>({a,i})).sort((a:any,b:any)=>rank(a.a)-rank(b.a)||a.i-b.i).map((x:any)=>x.a);
 const rows:ReferenceSlot[]=[],seen=new Set<string>();
 const add=(url:unknown,name:string,role='OTHER')=>{if(typeof url!=='string'||!url)return;const parsed=new URL(url);if(parsed.protocol!=='https:')throw Error('素材图片必须使用 HTTPS：'+name);const k=key(url);if(seen.has(k))return;seen.add(k);rows.push({subject:rows.length+1,picture:rows.length+1,name,url:parsed.href,role})};
 for(const a of assets)add(a.assetImageUrl||a.imageUrl,String(a.assetName||a.name||'素材'),String(a.role||a.assetType||'OTHER').toUpperCase());
 // Only include additional images actually selected by the preview. Deselected
 // storyboards and historical grids must never be resurrected from shot data.
 for(const r of Array.isArray(shot.shotReferences)?shot.shotReferences:[]){if(r.url&&original.some(u=>key(u)===key(r.url)))add(r.url,String(r.name||'其他关联'))}
 for(const u of original)add(u,'其他关联 '+(rows.length+1));
 // Explicit English tag mode: the author reserves Picture 1 for the decoded
 // tail and binds every remaining Subject directly to its final UI-order slot.
 // No smart-recognition/name expansion or second Picture shift is needed.
 const explicit=compiled.prompt.match(/subject_definitions\s*:([\s\S]*?)summary\s*:/i)?.[1]||'';
 const direct=[...explicit.matchAll(/<Subject\s+(\d+)>\s+is\b[^\n]*?\bin\s+<Picture\s+(\d+)>/gi)];
 if(reserveTailSubject&&direct.length&&direct.every(m=>Number(m[1])===Number(m[2]))&&Math.min(...direct.map(m=>Number(m[1])))===2){
  const ids=new Set(direct.map(m=>Number(m[1])));
  if(ids.size!==rows.length||direct.length!==rows.length||rows.some((_,i)=>!ids.has(i+2)))throw Error('显式图片标签与本镜实际素材数量不一致，未提交。');
  if(!/<Picture\s+1>/i.test(compiled.prompt))throw Error('显式续镜提示词缺少 Picture 1 尾帧说明，未提交。');
  for(const m of compiled.prompt.matchAll(/<(Subject|Picture)\s+(\d+)>/gi)){
   const n=Number(m[2]);if(n>rows.length+1||n<(m[1].toLowerCase()==='subject'?2:1))throw Error('显式续镜提示词存在未绑定标签 '+m[0]+'，未提交。');
  }
  for(const row of rows)row.subject+=1;
  const prompt=compiled.prompt.replace(/\s*(subject_definitions|summary|retention_analysis|detailed_description|overall_soundscape|non_diegetic_music)\s*:\s*/gi,'\n$1:\n').trim();
  return {...compiled,prompt,imageUrls:rows.map(r=>r.url),referenceSlots:rows,continuityPicturesResolved:true};
 }
 const official=new Map<number,number>(),manual=new Map<number,number>();
 const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const bind=(map:Map<number,number>,old:number,next:number)=>{if(map.has(old)&&map.get(old)!==next)throw Error('同一 Subject 对应多个素材，请修正定义后再提交。');map.set(old,next)};
 for(const r of rows){
  const re=new RegExp(esc(r.name)+'\\s*<Subject\\s+(\\d+)>','g');
  for(const m of compiled.prompt.matchAll(re))bind(official,Number(m[1]),r.subject);
 }
 // Explicit user definitions can disagree with mention expansion. Resolve each
 // definition by its named bound asset, then remap all authored references once.
 // Rich-text editors may collapse line breaks between definition paragraphs.
 // Section boundaries survive rich-text serialization even when line breaks do
 // not. End the last definition before summary/retention/body: otherwise names
 // from the entire scene make a uniquely bound final asset look ambiguous.
 const lines=compiled.prompt
  .replace(/\s*(subject_definitions|summary|retention_analysis|detailed_description|integrated_multimodal_description|overall_soundscape|non_diegetic_music)\s*:\s*/gi,'\n$1:\n')
  .replace(/(?=<Subject\s+\d+>\s+(?:is\b|为|是))/gi,'\n').split('\n');
 for(const line of lines){const start=line.match(/^\s*<Subject\s+(\d+)>\s+(?:is\b|为|是)/i);if(!start)continue;
  const named=rows.filter(r=>line.includes(r.name));
  if(named.length===1)bind(manual,Number(start[1]),named[0].subject);
 }
 // Honor an explicitly authored 2..N+1 identity sequence when a real tail
 // occupies Picture 1. Ordinary 1..N prompts keep their existing behavior.
 // Picture IDs are shifted separately when the decoded tail is inserted.
 if(reserveTailSubject&&rows.length>0&&manual.size===rows.length&&
    [...manual].every(([authored,ordered])=>authored===ordered+1)){
  for(const row of rows)row.subject+=1;
  for(const [old,next] of manual)manual.set(old,next+1);
  for(const [old,next] of official)official.set(old,next+1);
 }
 let prompt=lines.map(line=>/^\s*<Subject\s+\d+>\s+(?:is|为|是)/i.test(line)?line.replace(/([^\n]*?defined by\s+[^<\n]+)<Subject\s+\d+>/i,'$1'):line).join('\n');
 // Mention expansion uses upstream asset order, while authored Subject tags
 // use the explicit definitions. Protect named expansion tags from the authored
 // remap, including mentions in retention_analysis (not just definitions).
 const namedTags:string[]=[];
 for(const row of [...rows].sort((a,b)=>b.name.length-a.name.length)){
  prompt=prompt.replace(new RegExp('('+esc(row.name)+')\\s*<Subject\\s+\\d+>','g'),(_,name)=>{
   const index=namedTags.push('<Subject '+row.subject+'>')-1;
   return name+'\uE000TK_BOUND_'+index+'\uE001';
  });
 }
 const mapping=manual.size?manual:official;
 prompt=prompt.replace(/<Subject\s+(\d+)>/gi,(tag,n)=>{const next=mapping.get(Number(n));if(next===undefined)throw Error('无法核对 '+tag+' 的素材绑定，未提交。');return '<Subject '+next+'>'});
 prompt=prompt.replace(/\uE000TK_BOUND_(\d+)\uE001/g,(_,n)=>namedTags[Number(n)]);
 const pictureMap=new Map(original.map((u,i)=>[i+1,rows.findIndex(r=>key(r.url)===key(u))+1]));
 prompt=prompt.replace(/<Picture\s+(\d+)>/gi,(_,n)=>{const next=pictureMap.get(Number(n));if(!next)throw Error('提示词图片编号不在实际参考清单中，未提交。');return '<Picture '+next+'>'});
 // Bind the actual picture in the definition, before any dialogue/action.
 // Do not leave the only visual binding in an appendix after the soundtrack.
 const defined=new Set<number>();
 prompt=prompt.replace(/(<Subject\s+(\d+)>\s+(?:is\b|为|是))([^\n]*)/gi,(all,head,n,description)=>{
  const row=rows.find(r=>r.subject===Number(n));if(!row)return all;
  defined.add(row.subject);
  const cleaned=description.replace(new RegExp('(?:visually\\s+)?defined by\\s+'+esc(row.name),'i'),'').replace(/,\s*,/g,',').trim();
  return head+' '+row.name+' in <Picture '+row.picture+'>. '+cleaned;
 });
 const missing=rows.filter(r=>!defined.has(r.subject)).map(r=>'<Subject '+r.subject+'> is '+r.name+' in <Picture '+r.picture+'>.').join('\n');
 if(missing)prompt='Reference identities:\n'+missing+'\n\n'+prompt;
 return {...compiled,prompt,imageUrls:rows.map(r=>r.url),referenceSlots:rows};
}
