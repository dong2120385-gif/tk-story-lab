"use client";
import {useEffect,useState} from "react";
import {loadAssetBlob,LibraryAsset} from "@/lib/asset-store";

export function MediaGallery({items,emptyText="暂无素材",onDelete,onRestore,onClassify,selectedIds,onToggleSelect,categoryLabel}:{items:LibraryAsset[];emptyText?:string;onDelete?:(item:LibraryAsset)=>void;onRestore?:(item:LibraryAsset)=>void;onClassify?:(item:LibraryAsset)=>void;selectedIds?:Set<string>;onToggleSelect?:(item:LibraryAsset)=>void;categoryLabel?:(item:LibraryAsset)=>string}){
 const[urls,setUrls]=useState<Record<string,string>>({});
 const[errors,setErrors]=useState<Record<string,boolean>>({});
 const signature=items.map(item=>item.id+":"+item.blobKey+":"+item.url).join("|");
 useEffect(()=>{
  let cancelled=false;
  const created:string[]=[];
  setUrls({});setErrors({});
  void Promise.all(items.map(async item=>{
   if(!item.blobKey)return null;
   const blob=await loadAssetBlob(item.blobKey).catch(()=>null);
   if(!blob||cancelled)return null;
   const url=URL.createObjectURL(blob);created.push(url);
   return[item.id,url] as const;
  })).then(results=>{if(!cancelled)setUrls(Object.fromEntries(results.filter((item):item is readonly[string,string]=>Boolean(item))))});
  return()=>{cancelled=true;created.forEach(url=>URL.revokeObjectURL(url))};
 },[signature]);
 if(!items.length)return <div className="empty-box">{emptyText}</div>;
 return <div className="library-grid">{items.map(item=>{
  const url=urls[item.id]||item.url;
  return <article key={item.id}>
   {onToggleSelect&&<label className="library-select"><input type="checkbox" aria-label={`选择素材：${item.name}`} checked={selectedIds?.has(item.id)||false} onChange={()=>onToggleSelect(item)}/>选择素材</label>}
   {url&&!errors[item.id]?(item.type==="video"?<video className="library-media" src={url} controls playsInline preload="metadata" onError={()=>setErrors(value=>({...value,[item.id]:true}))}/>:<img className="library-media" src={url} alt={item.name} loading="lazy" onError={()=>setErrors(value=>({...value,[item.id]:true}))}/>):<div className="asset-portrait saved-image"><span>{errors[item.id]?"预览暂不可用":item.type==="video"?"视频":"图片"}</span></div>}
   <h3>{item.name}</h3>{categoryLabel&&<p className="library-category">{categoryLabel(item)}</p>}<p>{item.fileName||item.assetName||"已保存"}</p>
   <div className="library-card-actions">{url&&<><a href={url} target="_blank" rel="noreferrer">打开素材</a><a href={url} download={item.fileName||item.name+(item.type==="video"?".mp4":".png")}>下载</a></>}
   {onDelete&&<button type="button" aria-label={`删除素材：${item.name}`} title="移到回收站，可恢复；项目中的原文件保留" onClick={()=>onDelete(item)}>删除</button>}
   {onRestore&&<button type="button" aria-label={`恢复素材：${item.name}`} onClick={()=>onRestore(item)}>恢复</button>}</div>
   {onClassify&&<button className="library-classify" type="button" aria-label={`归类素材：${item.name}`} onClick={()=>onClassify(item)}>归类到剧本</button>}
  </article>;
 })}</div>;
}
