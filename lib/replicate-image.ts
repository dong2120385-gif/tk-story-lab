export const REPLICATE_IMAGEN='tk-replicate-imagen-4';
export const REPLICATE_KONTEXT='tk-replicate-kontext-pro';
export function replicateImageModels(){
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',defaultValue:''},{fieldKey:'aspectRatio',type:'LIST',title:'画幅',defaultValue:'9:16',options:['1:1','9:16','16:9','3:4','4:3'].map(value=>({value}))},{fieldKey:'resolution',type:'LIST',title:'尺寸',defaultValue:'1K',options:[{value:'1K'}]}];
 return [{id:REPLICATE_IMAGEN,appKey:'TK_REPLICATE_IMAGEN4',displayName:'Replicate · Imagen 4 → Topaz 2×',name:'Replicate · Imagen 4 → Topaz 2×',apiType:'REPLICATE',capability:'IMAGE',skuId:null,requestTemplate:JSON.stringify(fields)},
 {id:REPLICATE_KONTEXT,appKey:'TK_REPLICATE_KONTEXT',displayName:'Replicate · FLUX Kontext Pro → Topaz 2×',name:'Replicate · FLUX Kontext Pro → Topaz 2×',apiType:'REPLICATE',capability:'IMAGE',skuId:null,requestTemplate:JSON.stringify([...fields,{fieldKey:'imageUrls',type:'IMAGE',title:'参考图',multipleInputs:false,maxCount:1,maxInputNum:1}])}];
}
function text(value:unknown):string{if(typeof value==='string')return value;if(value&&typeof value==='object')return Object.entries(value).map(([key,item])=>`${key}: ${text(item)}`).join('\n');return value==null?'':String(value)}
export function buildReplicateAssetInput(body:any,asset:any,studio:any,preset:any){
 const variant=(asset.variants||[]).find((item:any)=>String(item.id)===String(body.variantId||asset.defaultVariantId))||(asset.variants||[])[0];
 if(!variant)throw Error('没有可生成的资产形象。');
 if(body.variantId&&String(variant.id)!==String(body.variantId))throw Error('形象编号不属于当前资产。');
 const references=(Array.isArray(body.referenceImageUrls)?body.referenceImageUrls:[]).filter((item:unknown)=>typeof item==='string'&&item);
 if(references.length>1)throw Error('当前 Kontext Pro 接口只支持一张参考图，请选择一张定妆图。');
 if(references.some((item:string)=>{try{return new URL(item).protocol!=='https:'}catch{return true}}))throw Error('参考图必须使用 HTTPS 地址。');
 const kontext=body.appId===REPLICATE_KONTEXT||references.length>0;
 if(kontext&&!references.length)throw Error('FLUX Kontext Pro 需要一张参考图；首张定妆图请选择 Imagen 4。');
 const aspectRatio=String(body.modelParams?.aspectRatio||studio.orientation==='PORTRAIT'&&'9:16'||'16:9');
 if(!['1:1','9:16','16:9','3:4','4:3'].includes(aspectRatio))throw Error('当前生图模型不支持所选画幅。');
 const stylePrompt=String(preset?.prompt||preset?.promptEn||'').trim();
 if(!stylePrompt)throw Error('所选画面风格没有实际提示词，已停止生图。');
 const layout=asset.type==='CHARACTER'&&body.characterImageMode==='TURNAROUND'?'同一角色的全身正面、侧面、背面三视图，统一容貌与服装，简洁中性背景，无文字。':asset.type==='CHARACTER'?'单个角色全身定妆照，人物与服装完整可见，无文字。':body.sceneImageMode==='TOP_DOWN'?'俯视场景空间布局。':'单张完整资产画面，无文字。';
 const edit=String(body.editPrompt||'').trim();
 const prompt=[`资产：${asset.name}`,text(asset.description),text(variant.description),body.statePrompt||'',`画面风格：${stylePrompt}`,edit?'按以下要求修改参考图：'+edit+'。保留未要求改变的构图、人物身份、服装与其他细节。':body.promptOverride||layout,kontext?'保持参考图中的人物身份和面部特征。':''].filter(Boolean).join('\n').slice(0,16000);
 return {variantId:String(variant.id),model:kontext?'black-forest-labs/flux-kontext-pro':'google/imagen-4',stylePresetId:String(preset.id),stylePrompt,prompt,input:{prompt,aspect_ratio:aspectRatio,output_format:'png',...kontext?{input_image:references[0],prompt_upsampling:false}:{image_size:'1K'}}};
}
export async function replicateRequest(path:string,body?:unknown){
 const token=process.env.REPLICATE_API_TOKEN;if(!token)throw Error('Replicate 凭据尚未配置。');
 const response=await fetch('https://api.replicate.com/v1'+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const result=await response.json() as any;
 if(!response.ok){const detail=String(result?.detail||result?.error||response.status).slice(0,400);throw Error(response.status===402?`Replicate 免费额度已用尽或余额不足（402）：${detail}。已停止，未改走收费通道。`:`Replicate (${response.status})：${detail}`)}
 return result;
}
