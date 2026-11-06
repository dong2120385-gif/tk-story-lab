import type { Metadata } from "next";
import "./globals.css";
import "./modules.css";
import "./video-layout.css";
import "./official-options.css";
import "./film-workbench.css";
import "./official-asset-detail.css";
import "./official-asset-drawer.css";

export const metadata: Metadata = {
  title: "TK Story Lab · 小说转剧本",
  description: "在线将小说改编为事件因果链、大白话旁白和口语短剧剧本。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
