import {getChatGPTUser,chatGPTSignInPath} from "@/app/chatgpt-auth";
import StorySessionConnect from '@/components/story-session-connect';
export const dynamic="force-dynamic";
export default async function Account(){
 const user=await getChatGPTUser();
 const owner=Boolean(user&&process.env.TK_STORY_OWNER_USER_ID===user.userId);
 return <main style={{maxWidth:700,margin:"80px auto",padding:32,color:"#eee",background:"#202222",borderRadius:18}}><a href="/">← 返回 TK</a><h1>TK 账号连接</h1>{user?<><p>已登录 TK</p><p>此浏览器会记住登录 180 天。</p><a href="/api/auth/logout" target="_top">退出登录</a><p>站点用户编号：<code>{user.userId}</code></p><p>官方账号写入权限：{owner?"已连接":"尚未绑定"}</p>{owner&&<><StorySessionConnect/><p><a href="/duck-bridge">安装/管理本机 Chrome 生图桥</a></p></>}<a href="/">返回创作</a></>:<><p>公开目录可以直接查看。保存到已连接的官方账号，需要验证站点所有者身份。</p><a href={chatGPTSignInPath("/account")} target="_top">使用 ChatGPT 登录 TK</a></>}</main>
}

