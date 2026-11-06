"use client";
import { usePathname } from "next/navigation";
const links=[{href:"/",label:"开始创作"},{href:"/toolbox",label:"工具箱"},{href:"/projects",label:"我的项目"},{href:"/assets",label:"资产库"}];
export function AppNav(){const path=usePathname();return <nav className="app-nav">{links.map(l=><a key={l.href} href={l.href} className={path===l.href?"active":""}>{l.label}</a>)}</nav>}
