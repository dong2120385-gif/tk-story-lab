"use client";
import {useEffect,useState} from "react";
import {LibraryAsset} from "@/lib/asset-store";
import {MediaGallery} from "@/components/media-gallery";

type Group={key:string;name:string;coverUrl:string;count:number};
export function PublicAssetLibrary({kind,query}:{kind:string;query:string}){
 const[page,setPage]=useState(1),[groups,setGroups]=useState<Group[]>([]),[total,setTotal]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[selected,setSelected]=useState<Group|null>(null),[items,setItems]=useState<LibraryAsset[]>([]);
 const type=({角色:"CHARACTER",场景:"SCENE",道具:"PROP"} as Record<string,string>)[kind];
 useEffect(()=>{setPage(1);setSelected(null)},[kind,query]);
 useEffect(()=>{
  if(!type)return;let cancelled=false;
  const timer=setTimeout(()=>{setBusy(true);setError("");setGroups([]);
   void fetch("/api/library?"+new URLSearchParams({type,q:query,page:String(page)})).then(async response=>{const data=await response.json() as{error?:string;groups:Group[];total:number};if(!response.ok)throw new Error(data.error||"读取失败");if(!cancelled){setGroups(data.groups||[]);setTotal(data.total||0)}}).catch(error=>{if(!cancelled)setError(error instanceof Error?error.message:"素材库读取失败")}).finally(()=>{if(!cancelled)setBusy(false)});
  },200);
  return()=>{cancelled=true;clearTimeout(timer)};
 },[type,query,page]);
 useEffect(()=>{
  if(!selected||!type)return;let cancelled=false;setBusy(true);setError("");setItems([]);
  void fetch("/api/library?"+new URLSearchParams({type,group:selected.key})).then(async response=>{const data=await response.json() as{error?:string;items:LibraryAsset[]};if(!response.ok)throw new Error(data.error||"读取失败");if(!cancelled)setItems(data.items||[])}).catch(error=>{if(!cancelled)setError(error instanceof Error?error.message:"素材组读取失败")}).finally(()=>{if(!cancelled)setBusy(false)});
  return()=>{cancelled=true};
 },[selected?.key,type]);
 if(!type)return <div className="empty-box">官方素材库提供角色、场景和道具，请选择对应分类</div>;
 return <div>{selected&&<p><button onClick={()=>setSelected(null)}>返回素材库</button>　{selected.name}</p>}{error&&<div className="empty-box" role="alert">{error}</div>}{busy?<div className="empty-box">正在读取官方素材…</div>:selected?<MediaGallery items={items} emptyText="该素材组暂无可用图片"/>:<><div className="library-grid">{groups.map(group=><article key={group.key}><button className="public-library-group" onClick={()=>setSelected(group)}>{group.coverUrl&&<img className="library-media" src={group.coverUrl} alt={group.name} loading="lazy"/>}<h3>{group.name}</h3><p>{group.count} 个素材</p></button></article>)}</div>{!error&&!groups.length&&<div className="empty-box">没有匹配的素材</div>}<p><button disabled={page<=1} onClick={()=>setPage(value=>value-1)}>上一页</button>　第 {page} 页 · 共 {total} 组　<button disabled={page*32>=total} onClick={()=>setPage(value=>value+1)}>下一页</button></p></>}</div>;
}
