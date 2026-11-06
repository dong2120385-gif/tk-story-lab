// Independent still-image super-resolution. No generation or video workflow calls.
function addAssetLinks(){
 for(const actions of document.querySelectorAll<HTMLElement>('.asset-preview-actions')){
  if(actions.querySelector('[data-tk-upscale]'))continue;
  const link=document.createElement('a');link.dataset.tkUpscale='1';link.textContent='AI 放大';link.className='asset-preview-actions__button';link.style.cssText='color:#dcff00;font-size:13px;text-decoration:none;padding:6px 10px;white-space:nowrap';link.target='_blank';link.rel='noopener';
  link.href='/image-upscale';link.addEventListener('click',event=>{
   let container:Element|null=actions.parentElement,image:HTMLImageElement|null=null;
   while(container&&!image){image=container.querySelector<HTMLImageElement>('img[class*="preview-img"]');container=container.parentElement;}
   const value=image?.currentSrc||image?.src;
   if(!value){event.preventDefault();return;}
   const source=new URL(value,location.origin);if(source.search.startsWith('?imageMogr2'))source.search='';
   link.href='/image-upscale?image='+encodeURIComponent(source.href);
  });actions.append(link);
 }
}
if(location.pathname.startsWith('/rh-native/')){
 const observer=new MutationObserver(addAssetLinks);observer.observe(document.documentElement,{childList:true,subtree:true});addAssetLinks();
}
if(location.pathname==='/image-upscale')void initUpscaler();
async function initUpscaler(){
 const byId=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
 const input=byId<HTMLInputElement>('image-file'),scale=byId<HTMLSelectElement>('scale'),run=byId<HTMLButtonElement>('run'),cancel=byId<HTMLButtonElement>('cancel'),status=byId<HTMLElement>('status'),info=byId<HTMLElement>('dimensions'),original=byId<HTMLImageElement>('original'),result=byId<HTMLImageElement>('result'),download=byId<HTMLAnchorElement>('download'),meter=byId<HTMLProgressElement>('progress');
 let source='',sourceWidth=0,sourceHeight=0,engine:any,busy=false;
 const say=(message:string)=>{status.textContent=message;};
 function describe(){const factor=Number(scale.value);info.textContent=sourceWidth?`${sourceWidth} × ${sourceHeight} → ${sourceWidth*factor} × ${sourceHeight*factor}`:'';}
 async function load(blob:Blob){
  if(!/^image\/(png|jpeg|webp)$/.test(blob.type))throw Error('请选择 PNG、JPEG 或 WebP 图片。');
  if(blob.size>20*1024*1024)throw Error('图片超过 20 MB，请先压缩文件。');
  if(source)URL.revokeObjectURL(source);source=URL.createObjectURL(blob);original.src=source;await original.decode();sourceWidth=original.naturalWidth;sourceHeight=original.naturalHeight;describe();run.disabled=false;download.hidden=true;result.removeAttribute('src');say('图片已就绪。点击开始放大。');
 }
 input.onchange=()=>{const file=input.files?.[0];if(file)void load(file).catch(error=>say(error.message));};scale.onchange=describe;
 cancel.onclick=()=>engine?.abort();
 run.onclick=async()=>{
  if(busy||!source)return;
  const factor=Number(scale.value);
  if(sourceWidth*sourceHeight*factor*factor>24_000_000){say('输出超过 2400 万像素，浏览器可能耗尽显存。请改选 2 倍或缩小输入图。');return;}
  busy=true;run.disabled=true;input.disabled=true;scale.disabled=true;cancel.hidden=false;meter.hidden=false;meter.value=0;download.hidden=true;result.removeAttribute('src');const started=performance.now();
  try{
   say('加载独立放大模型…首次使用需下载约 3 MB 模型。');
   const [{default:Upscaler},tf]=await Promise.all([import('upscaler'),import('@tensorflow/tfjs')]);
   if(!tf.getBackend()){try{await tf.setBackend('webgl');}catch{await tf.setBackend('cpu');}}await tf.ready();
   engine=new Upscaler({model:{scale:factor,path:`/image-tools/models/x${factor}/model.json`,modelType:'layers',inputRange:[0,255],outputRange:[0,255]}});
   await engine.ready;say('正在放大：0%');
   const output=await engine.upscale(source,{patchSize:64,padding:6,awaitNextFrame:true,progress:(fraction:number)=>{meter.value=fraction;say(`正在放大：${Math.round(fraction*100)}%`);}});
   result.src=output;await result.decode();
   if(result.naturalWidth!==sourceWidth*factor||result.naturalHeight!==sourceHeight*factor)throw Error('输出尺寸校验失败，请保留原图。');
   download.href=output;download.download=`TK_ESRGAN_${result.naturalWidth}x${result.naturalHeight}.png`;download.hidden=false;meter.value=1;say(`放大完成 · ${result.naturalWidth} × ${result.naturalHeight} · ${((performance.now()-started)/1000).toFixed(1)} 秒`);
  }catch(error){say(error instanceof Error?error.message:'放大失败。原图未修改。');}
  finally{await engine?.dispose();engine=undefined;busy=false;run.disabled=false;input.disabled=false;scale.disabled=false;cancel.hidden=true;}
 };
 const remote=new URL(location.href).searchParams.get('image');
 if(remote)try{say('读取资产原图…');const response=await fetch('/api/runninghub/native-media?url='+encodeURIComponent(remote),{credentials:'same-origin'});if(!response.ok)throw Error('无法读取原图，请从本机选择图片。');await load(await response.blob());}catch(error){say(error instanceof Error?error.message:'无法读取原图。');}
}
