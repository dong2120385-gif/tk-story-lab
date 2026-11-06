import {requireNativeOwner} from '@/lib/native-session';
import {storyPost} from '@/lib/runninghub-story';
import {nativeOrderedShots} from '@/lib/native-workflow-prepare';

export const dynamic='force-dynamic';

const esc=(value:unknown)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const selected=(value:string,current:string)=>value===current?' selected':'';

function page(output:unknown='',values:Record<string,string>={}){
 return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TK · H3W1 生成前核对</title><style>body{background:#101112;color:#eee;font:16px/1.7 sans-serif;margin:32px auto;max-width:1100px;padding:20px}input,select,button{font:inherit;background:#222;color:inherit;border:1px solid #555;border-radius:8px;padding:10px;margin:6px}button{cursor:pointer;background:#d9ff00;color:#111}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#191b1b;padding:20px;border-radius:12px}label{display:inline-block}a{color:#d9ff00}</style><h1>H3W1 生成前核对</h1><p>读取已保存分镜、官方最终提示词和参考图映射；此页不会提交生成任务。</p><form method="post"><label>分集编号 <input name="episodeId" value="${esc(values.episodeId)}"></label><label>镜头编号 <input name="shotId" value="${esc(values.shotId)}"></label><label>时长 <input name="duration" type="number" min="1" max="30" value="${esc(values.duration||'12')}"></label><label>画幅 <select name="ratio"><option${selected('9:16',values.ratio||'9:16')}>9:16</option><option${selected('16:9',values.ratio)}>16:9</option></select></label><label>分辨率 <select name="resolution"><option${selected('720p',values.resolution||'720p')}>720p</option><option${selected('1080p',values.resolution)}>1080p</option></select></label><p><button name="action" value="shots">读取分集镜头</button><button name="action" value="preview">读取最终提示词与参考资料</button></p></form><pre>${esc(typeof output==='string'?output:JSON.stringify(output,null,2))}</pre><a href="/rh-native/zh-cn/ai-comic/projects">返回项目</a></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}});
}

async function read(values:Record<string,string>){
 if(values.action==='shots'){
  if(!/^\d+$/.test(values.episodeId))return page('请填写实际分集编号。',values);
  const shots=await nativeOrderedShots(values.episodeId);
  return page({episodeId:values.episodeId,shots:shots.map((shot:any,index:number)=>({id:shot.id,sceneId:shot.sceneId,index,description:shot.description,selectedVideo:shot.selectedVideo}))},values);
 }
 if(!/^\d+$/.test(values.shotId))return page('请填写实际镜头编号。',values);
 const result=await storyPost('/aivideo/shot-videos/preview-prompt',{shotId:values.shotId,appId:'64',modelParams:{duration:values.duration||'12',ratio:values.ratio||'9:16',resolution:values.resolution||'720p'}});
 return page(result,values);
}

export async function GET(request:Request){
 try{
  await requireNativeOwner();
  const values=Object.fromEntries(new URL(request.url).searchParams.entries());
  return values.action?await read(values):page('',values);
 }catch(error){return new Response(error instanceof Error?error.message:'请先登录 TK 所有者账号。',{status:403})}
}

export async function POST(request:Request){
 try{
  await requireNativeOwner();
  const form=await request.formData(),values=Object.fromEntries([...form].map(([key,value])=>[key,String(value)]));
  return await read(values);
 }catch(error){return page({error:error instanceof Error?error.message:'核对失败；未提交生成任务。'})}
}
