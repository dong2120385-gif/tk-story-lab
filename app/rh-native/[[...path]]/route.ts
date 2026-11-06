import {getNativeSessionOrOffline} from '@/lib/native-session';
import {NATIVE_SHELL_TEMPLATE} from '@/lib/native-shell-template';
import {NATIVE_ASSET_NAMES} from '@/lib/native-asset-manifest';
import {NATIVE_PRESET_MEDIA} from '@/lib/native-preset-media';
export const dynamic='force-dynamic';
export async function GET(request:Request,context:{params:Promise<{path?:string[]}>}){
 const parts=(await context.params).path||[];
 // The local editor retains browser-local projects. Connected cloud projects
 // use the deployed owner's session instead of needing copied secrets locally.
 const localUrl=new URL(request.url);
 if(process.env.NODE_ENV==='development'&&process.env.TK_LOCAL_HOSTED_ORIGIN==='https://rh-story-lab.dong2120385.chatgpt.site'&&['127.0.0.1','localhost'].includes(localUrl.hostname)&&parts[0]!=='_nuxt'&&!/^runtime-[a-f0-9]{12}$/.test(parts[0]||''))return Response.redirect(new URL(localUrl.pathname+localUrl.search,process.env.TK_LOCAL_HOSTED_ORIGIN),307);
 if(parts[0]==='_nuxt'||(/^runtime-[a-f0-9]{12}$/.test(parts[0]||'')&&parts[1]==='_nuxt')){
  const name=parts.slice(parts[0]==='_nuxt'?1:2).join('/');
  const preset=Object.hasOwn(NATIVE_PRESET_MEDIA,name)?NATIVE_PRESET_MEDIA[name]:undefined;if(preset){const range=request.headers.get('range'),remote=await fetch('https://story.runninghub.ai/_nuxt/'+encodeURIComponent(preset),{redirect:'manual',headers:range?{Range:range}:undefined});if(!remote.ok)return new Response('Preset media unavailable',{status:502});const headers=new Headers({'Cache-Control':'public, max-age=31536000, immutable','Content-Type':preset.endsWith('.m4v')?'video/mp4':'image/jpeg'});for(const h of ['content-length','content-range','accept-ranges','etag']){const value=remote.headers.get(h);if(value)headers.set(h,value)}return new Response(remote.body,{status:remote.status,headers})}
  if(!NATIVE_ASSET_NAMES.has(name)||name==='DL7yPW8l.js')return new Response('Pinned static asset unavailable',{status:404});
  const remote=await fetch('https://story.runninghub.ai/_nuxt/'+name,{redirect:'manual'});if(!remote.ok)return new Response('Pinned static asset unavailable',{status:404});
  return new Response(remote.body,{headers:{'Content-Type':remote.headers.get('Content-Type')||'application/octet-stream','Cache-Control':'public, max-age=31536000, immutable'}});
 }
 try{const session=await getNativeSessionOrOffline(),safe=JSON.stringify(session).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');return new Response(NATIVE_SHELL_TEMPLATE.replace('__TK_NATIVE_BOOTSTRAP__',safe).replace('</head>','<script defer src="/tk-media-thumbnails.js?v=1"></script></head>'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'same-origin'}})}catch{return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>TK 登录</title><body style="background:#121212;color:white;font:16px sans-serif;padding:40px"><p>请以 TK 所有者身份登录。</p><a style="color:#dcff00" href="/account">登录 TK</a></body></html>',{status:403,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}})}
}
