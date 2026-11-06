import {env} from 'cloudflare:workers';
type ClearRecord={assetId:string;variantId:string;imageUrl:string;clearedAt:string};
const prefix='tk-private/asset-image-clears/';
export function originalImageUrl(value:string){try{const url=new URL(value);if(url.search.startsWith('?imageMogr2'))url.search='';return url.href}catch{return value}}
async function recordKey(url:string){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(originalImageUrl(url)));return prefix+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')+'.json'}
export async function clearAssetPicture(record:ClearRecord){if(!env.BUCKET)throw Error('图片记录存储不可用');await env.BUCKET.put(await recordKey(record.imageUrl),JSON.stringify(record),{httpMetadata:{contentType:'application/json'}})}
export async function restoreAssetPicture(url:string){if(!env.BUCKET)throw Error('图片记录存储不可用');await env.BUCKET.delete(await recordKey(url))}
export function applyPictureClears<T>(data:T,records:ClearRecord[]):T{
 function walk(value:any,assetId='',variantId=''):any{
  if(Array.isArray(value))return value.map(x=>walk(x,assetId,variantId));
  if(!value||typeof value!=='object')return value;
  const currentAsset=records.find(r=>String(value.assetId||value.id||'')===r.assetId)?.assetId||assetId;
  const currentVariant=records.find(r=>r.assetId===currentAsset&&String(value.variantId||value.id||'')===r.variantId)?.variantId||variantId;
  const result:any={};for(const [key,item] of Object.entries(value)){
   if(typeof item==='string'&&/url$/i.test(key)&&records.some(r=>r.assetId===currentAsset&&(!currentVariant||r.variantId===currentVariant)&&originalImageUrl(item)===r.imageUrl))result[key]=null;
   else result[key]=walk(item,currentAsset,currentVariant);
  }return result;
 }return walk(data);
}
export async function filterClearedAssetPictures<T>(path:string,data:T):Promise<T>{
 if(!env.BUCKET||!/\/aivideo\/(?:assets\/(?:get|list-by-episode|list-by-project|scene-list)|episodes\/studio-data|shots\/)/.test(path))return data;
 const urls=new Set<string>();function collect(value:any){if(Array.isArray(value)){value.forEach(collect);return}if(value&&typeof value==='object')for(const [key,item]of Object.entries(value)){if(typeof item==='string'&&/url$/i.test(key)&&/^https?:/.test(item))urls.add(originalImageUrl(item));else collect(item)}}collect(data);
 const records=(await Promise.all([...urls].map(async url=>{const record=await env.BUCKET!.get(await recordKey(url));return record?record.json<ClearRecord>():null}))).filter((r):r is ClearRecord=>!!r);
 return records.length?applyPictureClears(data,records):data;
}
