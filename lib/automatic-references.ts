import type {Episode,ReferenceFile,Shot,ShotAsset,VideoModelKey} from "./story-store";

export type AutomaticImage={key:string;label:string;url:string;source:"asset"|"direct"|"storyboard"|"grid";asset?:ShotAsset;reference?:ReferenceFile;priority:number};
export type AutomaticReferencePlan={images:AutomaticImage[];assets:ShotAsset[];references:ReferenceFile[];limit:number;reserved:number;omitted:number;pendingNames:string[];missingCharacters:string[]};
export type GenerationShot=Shot&{automaticReferencePlan?:AutomaticReferencePlan;preparedReferences?:ReferenceFile[]};
const nameOf=(value:string)=>value.split("｜")[0].trim(),assetKey=(asset:Pick<ShotAsset,"type"|"name">)=>asset.type+":"+asset.name;

// Normalize presentation differences, then allow only unambiguous meaningful aliases.
function normalizedName(value:string){return value.normalize("NFKC").toLowerCase().replace(/[\s·•，,。:：/\\_—－-]+/g,"")}
function mentionedNames(text:string,definitions:ShotAsset[]){
 const names=[...new Set(definitions.map(asset=>asset.name))],result=new Set<string>();let remaining=normalizedName(text);
 const escaped=(value:string)=>value.replace(/[\\^$.*+?()[\]{}|]/g,"\\$&");
 const consume=(name:string,value:string)=>{if(!value)return;const prefix=/^[a-z0-9]/.test(value)?"(?<![a-z0-9])":"",suffix=/[a-z0-9]$/.test(value)?"(?![a-z0-9])":"";remaining=remaining.replace(new RegExp(prefix+escaped(value)+suffix,"g"),()=>{result.add(name);return " "})};
 for(const name of names.sort((a,b)=>b.length-a.length))consume(name,normalizedName(name));
 const aliases=new Map<string,Set<string>>();
 for(const asset of definitions){
  const base=asset.name.replace(/[（(【\[].*?[）)】\]]/g,"").trim(),parts=base.split(/[·•:：/\\_—－-]+/),values=[base,...parts];
  if(asset.type==="SCENE"){const location=base.match(/(仓库|厂房|办公室|会议室|客厅|卧室|走廊|街道|停车场|地下室|天台|院子|餐厅|酒吧|医院|学校)(?:内景|外景|内部|外部|内|外)?$/);if(location)values.push(location[1])}
  if(asset.type==="PROP")values.push(base.replace(/^(?:黑色|白色|红色|蓝色|金色|银色|旧|新|破旧|一把|一部|一个)+/,""));
  for(const value of values){const key=normalizedName(value);if(key.length<2||/^(?:角色|场景|道具|主角|配角|主形象|参考图|白天|夜晚|室内|室外)$/.test(key))continue;const owners=aliases.get(key)||new Set<string>();owners.add(asset.name);aliases.set(key,owners)}
 }
 for(const [alias,owners]of [...aliases].sort((a,b)=>b[0].length-a[0].length))if(owners.size===1)consume([...owners][0],alias);
 return result;
}

export function resolveShotAssets(episode:Episode,shot:Shot,imageFor?:(type:ShotAsset["type"],name:string,index:number)=>string):ShotAsset[]{
 const definitions:ShotAsset[]=[...episode.characters.map(name=>({name:nameOf(name),type:"CHARACTER" as const})),...episode.scenes.map(name=>({name:nameOf(name),type:"SCENE" as const})),...episode.props.map(name=>({name:nameOf(name),type:"PROP" as const}))];
 const mentioned=mentionedNames(shot.prompt,definitions);
 const structured=!shot.promptEdited?shot.relatedAssets||[]:[],detected=[...structured,...definitions.filter(asset=>mentioned.has(asset.name))],source=[...(shot.manualAssets||[]),...detected];
 const chosen=new Map<string,ShotAsset>();
 for(let asset of source){
  const sameType=definitions.filter(item=>item.type===asset.type),matches=mentionedNames(asset.name,sameType),canonical=definitions.find(item=>item.type===asset.type&&item.name===asset.name)|| (matches.size===1?sameType.find(item=>matches.has(item.name)):undefined);
  asset=canonical?{...asset,name:canonical.name}:asset;
  const key=assetKey(asset);if(!asset.name||episode.assetDefinitionChanges?.[key]?.deleted||shot.excludedAssets?.includes(key)||chosen.has(key))continue;
  const reference=episode.referenceFiles?.find(reference=>reference.assetType===asset.type&&reference.assetName===asset.name),index=episode.characters.findIndex(item=>nameOf(item)===asset.name);
  const imageUrl=reference?.deleted?"":reference?.downloadUrl||imageFor?.(asset.type,asset.name,index)||episode.assetImageUrls?.[key]||(asset.type==="CHARACTER"?episode.assetImageUrls?.[asset.name]:undefined)||asset.imageUrl;
  chosen.set(key,{...asset,imageUrl});
 }
 return [...chosen.values()];
}

function imageIdentity(image:AutomaticImage){
 try{const url=new URL(image.url,"https://reference.local");if(url.pathname==="/api/assets"&&/^[a-f0-9]{32,64}$/i.test(url.searchParams.get("v")||""))return "content:"+url.searchParams.get("v");url.hash="";return url.pathname==="/api/assets"?url.pathname+"?"+url.searchParams.toString():url.href}catch{return image.url||"file:"+image.reference?.fileName}
}

export function buildAutomaticReferencePlan(episode:Episode,shot:Shot,assets:ShotAsset[],model:VideoModelKey,continuity=false,imageLimit=9):AutomaticReferencePlan{
 const limit=model==="seedance-2.5"?5:Math.max(1,Math.min(9,imageLimit)),reserved=continuity?1:0,candidates:AutomaticImage[]=[];
 const roleNames={CHARACTER:"角色",SCENE:"场景",PROP:"道具"};
 for(const asset of assets){
  const reference=episode.referenceFiles?.find(reference=>reference.assetType===asset.type&&reference.assetName===asset.name),url=reference?.downloadUrl||asset.imageUrl||"";
  if(!reference?.deleted&&(url||reference?.fileName||reference?.uploadPending))candidates.push({key:assetKey(asset),label:roleNames[asset.type]+"："+asset.name+(shot.manualAssets?.some(item=>assetKey(item)===assetKey(asset))?" · 手动关联":""),url,source:"asset",asset,reference,priority:shot.manualAssets?.some(item=>assetKey(item)===assetKey(asset))?2:asset.type==="CHARACTER"?10:asset.type==="SCENE"?20:30});
 }
 const direct=(episode.referenceFiles||[]).filter(reference=>!reference.deleted&&!reference.assetType&&reference.shotId===shot.id);
 for(const [index,reference]of direct.entries())if(reference.mimeType.startsWith("image/")&&(reference.downloadUrl||reference.fileName)){
  candidates.push({key:"direct:"+index,label:reference.name,url:reference.downloadUrl||"",source:"direct",reference,priority:reference.mediaRole==="FIRST_FRAME"?0:reference.mediaRole==="LAST_FRAME"?35:45});
 }
 if(shot.storyboardImageUrl)candidates.push({key:"storyboard",label:"当前镜头故事板",url:shot.storyboardImageUrl,source:"storyboard",priority:1});
 if(shot.storyboardGridUrl)candidates.push({key:"grid",label:"当前镜头分解图",url:shot.storyboardGridUrl,source:"grid",priority:50});
 const seenUrls=new Set<string>(),seenFiles=new Set<string>();
 const unique=candidates.sort((a,b)=>a.priority-b.priority).filter(image=>{const key=imageIdentity(image),file=image.reference?.fileName;if(seenUrls.has(key)||file&&seenFiles.has(file))return false;seenUrls.add(key);if(file)seenFiles.add(file);return true});
 const images=unique.slice(0,Math.max(0,limit-reserved));
 const references:ReferenceFile[]=images.map(image=>({...image.reference,...(image.asset?{assetType:image.asset.type,assetName:image.asset.name}:{}),fileName:image.reference?.fileName||"",mimeType:image.reference?.mimeType||"image/png",name:image.label,downloadUrl:image.url||image.reference?.downloadUrl,...(image.source==="storyboard"?{mediaRole:"FIRST_FRAME" as const}:image.source==="grid"?{mediaRole:"SHOT_REFERENCE" as const}:{})}));
 references.push(...direct.filter(reference=>reference.mimeType.startsWith("audio/")||reference.mimeType.startsWith("video/")));
 return {images,assets:images.flatMap(image=>image.asset?[image.asset]:[]),references,limit,reserved,omitted:unique.length-images.length,pendingNames:images.filter(image=>image.reference?.uploadPending).map(image=>image.label),missingCharacters:assets.filter(asset=>asset.type==="CHARACTER"&&!asset.imageUrl&&!episode.referenceFiles?.some(reference=>reference.assetType===asset.type&&reference.assetName===asset.name&&reference.downloadUrl)).map(asset=>asset.name)};
}
