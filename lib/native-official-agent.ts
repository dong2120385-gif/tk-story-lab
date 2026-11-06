import {mountOfficialCanvasAgent} from './official-canvas-agent';
export function installNativeOfficialAgent(){
 let stop:(()=>void)|undefined,key='',scheduled=false;
 function update(){scheduled=false;const match=location.pathname.match(/\/projects\/(\d+)\/episodes\/(\d+)\/studio\/?$/),stage=new URLSearchParams(location.search).get('step');const next=match&&stage==='storyboard'?match[2]:'';if(next===key)return;stop?.();stop=undefined;key=next;if(!next)return;
  stop=mountOfficialCanvasAgent(document.body,{storageKey:'tk-ru-agent-canvas:'+next,getContext:async()=>{const response=await fetch('/api/runninghub/official-agent/context?episodeId='+encodeURIComponent(next),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000)}),result=await response.json();if(!response.ok)throw Error(result.error||'分镜读取失败');return result}});
 }
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update)}};
 const observer=new MutationObserver(schedule);observer.observe(document.body,{subtree:true,childList:true});window.addEventListener('popstate',schedule);update();
 return()=>{observer.disconnect();window.removeEventListener('popstate',schedule);stop?.()};
}
