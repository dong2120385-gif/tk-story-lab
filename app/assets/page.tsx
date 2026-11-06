"use client";
import {useEffect,useState} from "react";
import {PublicAssetLibrary} from "@/components/public-asset-library";
import {AppNav} from "@/components/app-nav";
import {MediaGallery} from "@/components/media-gallery";
import {type LibraryAsset,loadAssets} from "@/lib/asset-store";
import {loadProjects,type StoryProject} from "@/lib/story-store";
import {collectProjectMedia,filterProjectMedia} from "@/lib/project-media";
import {loadAssetTrash,trashLibraryAsset,restoreLibraryAsset,visibleLibraryAssets,type TrashedAsset} from "@/lib/asset-trash";
import {UNFILED,loadAssetCategories,saveAssetCategories,resolveAssetCategory,assetCategoryLabel,type AssetCategories} from "@/lib/asset-categories";
import "./assets.css";

export default function Assets(){
 const[kind,setKind]=useState("图片"),[scope,setScope]=useState("我的素材"),[query,setQuery]=useState(""),[projectId,setProjectId]=useState(""),[episodeId,setEpisodeId]=useState("");
 const[projects,setProjects]=useState<StoryProject[]>([]),[saved,setSaved]=useState<LibraryAsset[]>([]),[categories,setCategories]=useState<AssetCategories>({});
 const[trash,setTrash]=useState<TrashedAsset[]>([]),[message,setMessage]=useState(""),[selected,setSelected]=useState<Set<string>>(new Set());
 const[assigning,setAssigning]=useState<LibraryAsset[]>([]),[targetProject,setTargetProject]=useState(""),[targetEpisode,setTargetEpisode]=useState("");
 function refresh(){try{const rows=loadProjects();setProjects(rows);setSaved(collectProjectMedia(rows,loadAssets()));setTrash(loadAssetTrash());setCategories(loadAssetCategories())}catch(error){setMessage(error instanceof Error?error.message:"素材读取失败")}}
 useEffect(()=>{refresh();window.addEventListener("storage",refresh);window.addEventListener("focus",refresh);try{const view=JSON.parse(localStorage.getItem("tk-assets-view-v1")||"{}");if(typeof view.projectId==="string")setProjectId(view.projectId);if(typeof view.episodeId==="string")setEpisodeId(view.episodeId)}catch{}return()=>{window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh)}},[]);
 useEffect(()=>{setSelected(new Set())},[scope,kind,query,projectId,episodeId]);
 useEffect(()=>{if(!assigning.length)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setAssigning([])};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[assigning.length]);
 function chooseProject(id:string){setProjectId(id);setEpisodeId("");localStorage.setItem("tk-assets-view-v1",JSON.stringify({projectId:id,episodeId:""}))}
 function chooseEpisode(id:string){setEpisodeId(id);localStorage.setItem("tk-assets-view-v1",JSON.stringify({projectId,episodeId:id}))}
 function changeTrash(item:LibraryAsset,restore=false){try{if(restore)restoreLibraryAsset(item);else trashLibraryAsset(item);refresh();setSelected(current=>new Set([...current].filter(id=>id!==item.id)));setMessage(restore?"素材已恢复":"素材已移到回收站，项目中的原文件保留")}catch(error){setMessage(error instanceof Error?error.message:"素材操作失败")}}
 const category=(item:LibraryAsset)=>resolveAssetCategory(item,projects,categories);
 const label=(item:LibraryAsset)=>assetCategoryLabel(category(item),projects);
 const visible=visibleLibraryAssets(saved,trash),scoped=scope==="素材库"?[]:scope==="回收站"?trash.map(entry=>entry.asset):scope==="项目素材"?visible.filter(item=>Boolean(category(item).projectId)):visible;
 const knownProjects=projects.map(project=>({id:project.id,title:project.title}));
 for(const item of scoped){const id=category(item).projectId;if(id&&!knownProjects.some(project=>project.id===id))knownProjects.push({id,title:"已移除的剧本"})}
 const counts=new Map<string,number>();
 for(const item of filterProjectMedia(scoped,kind)){const key=category(item).projectId||UNFILED;counts.set(key,(counts.get(key)||0)+1)}
 const search=query.trim().toLocaleLowerCase();
 const media=filterProjectMedia(scoped,kind).filter(item=>{const c=category(item);return (!projectId||(projectId===UNFILED?!c.projectId:c.projectId===projectId))&&(!episodeId||(episodeId===UNFILED?!c.episodeId:c.episodeId===episodeId))&&(!search||`${item.name} ${item.assetName||""} ${label(item)}`.toLocaleLowerCase().includes(search))});
 const activeProject=projects.find(project=>project.id===projectId);
 const groups=projectId?[{id:projectId,title:projectId===UNFILED?"未分类":activeProject?.title||"已移除的剧本",items:media}]:[...knownProjects.map(project=>({...project,items:media.filter(item=>category(item).projectId===project.id)})),{id:UNFILED,title:"未分类",items:media.filter(item=>!category(item).projectId)}].filter(group=>group.items.length);
 function openAssign(items:LibraryAsset[]){if(!items.length)return;const current=category(items[0]);setTargetProject(projects.some(project=>project.id===current.projectId)?current.projectId:"");setTargetEpisode(current.episodeId);setAssigning(items)}
 function assign(unfiled=false){try{if(!unfiled&&!projects.some(project=>project.id===targetProject))throw new Error("请选择一个剧本");const project=projects.find(project=>project.id===targetProject),episode=targetEpisode&&project?.episodes.some(row=>row.id===targetEpisode)?targetEpisode:"";setCategories(saveAssetCategories(assigning,{projectId:unfiled?"":targetProject,episodeId:unfiled?"":episode}));setMessage(`已将 ${assigning.length} 项素材归入${unfiled?"未分类":project?.title+(episode?" · "+project?.episodes.find(row=>row.id===episode)?.title:" · 全剧通用")}，刷新后保留`);setAssigning([]);setSelected(new Set())}catch(error){setMessage(error instanceof Error?error.message:"归类失败")}}
 return <main className="module-page">
  <header className="topbar"><a className="brand" href="/"><i>TK</i> STORY LAB</a><AppNav/></header>
  <section className="module-wrap assets-page">
   <div className="module-head"><div><small>ASSET LIBRARY</small><h1>资产库</h1></div><input aria-label="搜索素材" value={query} onChange={event=>setQuery(event.target.value)} placeholder="搜索素材、剧本或分集"/></div>
   <div className="filter-tabs">{["素材库","项目素材","我的素材","回收站"].map(value=><button key={value} onClick={()=>{setScope(value);if(value==="素材库"&&(kind==="图片"||kind==="视频"))setKind("角色")}} className={scope===value?"active":""}>{value}</button>)}</div>
   {message&&<p role="status">{message}</p>}
   {scope!=="素材库"&&<section className="asset-script-browser" aria-label="剧本分类"><div className="asset-script-heading"><div><h2>按剧本找素材</h2><p>同一剧本放在一起，可继续按分集和素材类型查找。</p></div><a href="/projects">管理剧本 →</a></div><div className="asset-script-filters"><label>所属剧本<select aria-label="筛选所属剧本" value={projectId} onChange={event=>chooseProject(event.target.value)}><option value="">全部剧本</option>{knownProjects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}<option value={UNFILED}>未分类</option></select></label><label>分集<select aria-label="筛选素材分集" value={episodeId} disabled={!activeProject} onChange={event=>chooseEpisode(event.target.value)}><option value="">全部分集</option>{activeProject?.episodes.map(episode=><option key={episode.id} value={episode.id}>{episode.title}</option>)}<option value={UNFILED}>全剧通用 / 未指定分集</option></select></label></div><div className="asset-script-folders"><button className={!projectId?"active":""} aria-pressed={!projectId} onClick={()=>chooseProject("")}><b>全部剧本</b><span>{filterProjectMedia(scoped,kind).length} 项{kind}</span></button>{knownProjects.map(project=><button key={project.id} className={projectId===project.id?"active":""} aria-pressed={projectId===project.id} onClick={()=>chooseProject(project.id)}><b>▱ {project.title}</b><span>{counts.get(project.id)||0} 项{kind}</span></button>)}<button className={projectId===UNFILED?"active":""} aria-pressed={projectId===UNFILED} onClick={()=>chooseProject(UNFILED)}><b>未分类</b><span>{counts.get(UNFILED)||0} 项{kind}</span></button></div></section>}
   <div className="asset-kinds">{["图片","视频","角色","场景","道具"].map(value=><button key={value} onClick={()=>setKind(value)} className={kind===value?"active":""}>{value}</button>)}</div>
   {scope==="素材库"?<PublicAssetLibrary kind={kind} query={query}/>:<>
    {scope!=="回收站"&&<div className="asset-bulk-actions"><label><input type="checkbox" aria-label="全选当前素材" checked={media.length>0&&media.every(item=>selected.has(item.id))} onChange={event=>setSelected(event.target.checked?new Set(media.map(item=>item.id)):new Set())}/>全选当前结果</label><span>共 {media.length} 项 · 已选 {media.filter(item=>selected.has(item.id)).length} 项</span><button disabled={!media.some(item=>selected.has(item.id))} onClick={()=>openAssign(media.filter(item=>selected.has(item.id)))}>批量归类</button></div>}
    {!media.length&&<div className="empty-box">{query?"当前分类下没有匹配的素材":`当前分类暂无${kind}，可切换剧本或素材类型`}</div>}
    {groups.filter(group=>group.items.length).map(group=><section className="asset-script-group" key={group.id}><header><h2>{group.title} <small>{group.items.length} 项{kind}</small></h2>{!projectId&&<button onClick={()=>chooseProject(group.id)}>只看此剧本 →</button>}</header><MediaGallery items={group.items} categoryLabel={label} onDelete={scope==="回收站"?undefined:item=>changeTrash(item)} onRestore={scope==="回收站"?item=>changeTrash(item,true):undefined} onClassify={scope==="回收站"?undefined:item=>openAssign([item])} selectedIds={selected} onToggleSelect={scope==="回收站"?undefined:item=>setSelected(current=>{const next=new Set(current);next.has(item.id)?next.delete(item.id):next.add(item.id);return next})}/></section>)}
   </>}
   {assigning.length>0&&<div className="asset-classify-backdrop"><section className="asset-classify-dialog" role="dialog" aria-modal="true" aria-labelledby="asset-classify-title"><h2 id="asset-classify-title">将 {assigning.length} 项素材归类到剧本</h2><p>分类只调整素材库的归属显示，保留分镜中的原有引用。</p><label>剧本<select autoFocus aria-label="归类到剧本" value={targetProject} onChange={event=>{setTargetProject(event.target.value);setTargetEpisode("")}}><option value="">请选择剧本</option>{projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select></label><label>分集<select aria-label="归类到分集" disabled={!targetProject} value={targetEpisode} onChange={event=>setTargetEpisode(event.target.value)}><option value="">全剧通用 / 未指定分集</option>{projects.find(project=>project.id===targetProject)?.episodes.map(episode=><option key={episode.id} value={episode.id}>{episode.title}</option>)}</select></label><footer><button onClick={()=>setAssigning([])}>取消</button><button onClick={()=>assign(true)}>移至未分类</button><button disabled={!targetProject} onClick={()=>assign()}>保存分类</button></footer></section></div>}
  </section>
 </main>;
}
