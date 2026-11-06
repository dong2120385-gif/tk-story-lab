import {requireNativeOwner} from '@/lib/native-session';
import {storyPost} from '@/lib/runninghub-story';
import {env} from 'cloudflare:workers';
export const dynamic='force-dynamic';
// Read back saved creative preferences without confirming a script or generating media.
export async function GET(request:Request){
 try{
  await requireNativeOwner();
  const episodeId=new URL(request.url).searchParams.get('episodeId')||'';
  if(!/^[1-9][0-9]{0,19}$/.test(episodeId))return Response.json({error:'剧集编号无效。'},{status:400});
  const studio=await storyPost<any>('/aivideo/episodes/studio-data',{episodeId});
  if(new URL(request.url).searchParams.get('images')==='1'){
   const lists=await Promise.all(['tk-private/replicate-images/','tk-private/free-images/'].map(prefix=>env.BUCKET.list({prefix,limit:100})));const listed={objects:lists.flatMap(list=>list.objects)};
   const records=await Promise.all(listed.objects.filter((item:any)=>/^tk-private\/(?:replicate|free)-images\/[a-f0-9-]{36}\.json$/.test(item.key)).map(async(item:any)=>(await env.BUCKET.get(item.key))?.json<any>()));
   const images=records.filter((record:any)=>record?.episodeId===episodeId);
   if(new URL(request.url).searchParams.get('view')==='images'){
    const tasks=JSON.stringify(images.map((r:any)=>({id:r.id,model:r.model,phase:r.phase,error:r.error,prefix:["cloudflare","modelscope"].includes(r.provider)?"tk-free:":"tk-replicate:"}))).replace(/</g,'\\u003c');
    return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>图片任务恢复</title><style>body{background:#171717;color:#eee;font:16px system-ui;padding:32px;max-width:1000px}button{padding:12px;margin:12px 0;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere}article{border:1px solid #555;padding:20px;margin:16px 0}</style><h1>图片任务恢复</h1><p>继续处理已有图片，不重新生图。已用尽额度的任务保持停止。</p><main></main><script>const tasks=${tasks};for(const t of tasks){const a=document.createElement('article'),h=document.createElement('h2'),p=document.createElement('pre'),b=document.createElement('button');h.textContent=t.model;p.textContent=JSON.stringify(t,null,2);b.textContent='继续回写并检查放大结果';a.append(h,p,b);document.querySelector('main').append(a);b.onclick=async()=>{b.disabled=true;try{const r=await fetch('/api/runninghub/native/aivideo/assets/generate-image/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({generationId:t.prefix+t.id})});const v=await r.json();p.textContent=JSON.stringify(v,null,2);if(!r.ok)throw Error(v.msg||v.error);if(v.data?.phase==='DONE'||v.data?.phase==='FAILED'){b.disabled=false;return}setTimeout(b.onclick,5000)}catch(e){p.textContent+='\\n'+e.message;b.disabled=false}}}</script></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'}});
   }
   return Response.json({images,generationSubmitted:false},{headers:{'Cache-Control':'private, no-store'}});
  }
  const select=(value:any)=>Object.fromEntries(Object.entries(value||{}).filter(([key])=>/^(?:id|projectId|aspectRatio|orientation|screenAspectRatio|stylePresetId|scriptDirectorStyleKey|storyboardDirectorStyleKey|directorStyleKey|scriptDirectorStyleContent|storyboardDirectorStyleContent)$/.test(key)));
  return Response.json({episode:select(studio),project:select(studio.project),generationSubmitted:false},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return Response.json({error:'无法读取已保存的创作设定。'},{status:502,headers:{'Cache-Control':'private, no-store'}})}
}

