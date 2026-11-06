export function patchNativeRuStoryboard(original){
 const anchor='ne(Yy),ae((()=>{Yy(),window.addEventListener("pageshow",Zy)';
 const dispose='window.removeEventListener("pageshow",Zy)';
 if(original.split(anchor).length!==2||original.split(dispose).length!==2)throw Error('Storyboard RU refresh boundary changed');
 let source=original.replace(anchor,'async function tkRuRefresh(e){if(String(e.detail?.episodeId||"")!==String(As.value))return;try{await Ms.refreshAllDetails(_s);Is("regenerated",{scope:"all"})}catch(e){console.warn("TK storyboard synchronization failed",e)}}ne(Yy),ae((()=>{Yy(),window.addEventListener("tk-ru-storyboard-changed",tkRuRefresh),window.addEventListener("pageshow",Zy)');
 source=source.replace(dispose,'window.removeEventListener("tk-ru-storyboard-changed",tkRuRefresh),'+dispose);
 const visualState='const tm=U(!1),am=U(!1),im=U(""),om=U("");';
 const visualBusy='sm=$((()=>tm.value&&Bg(nm.value)))';
 const visualResult='if(!e||"READY"!==e.status||String(e.id)===im.value||String(e.id)!==Zd.getCreatedImageId(nm.value,om.value))return null;';
 const visualSubmit='function vm(e){const t=nm.value;im.value=String($u.value?Zd.getImage(t,String($u.value.id))?.id??"":""),am.value=!0,Xg(t,0,{appId:e.appId??void 0,aspectRatio:e.aspectRatio,resolution:e.resolution??void 0})}';
 if(!source.includes(visualState)||!source.includes(visualBusy)||!source.includes(visualResult)||!source.includes(visualSubmit))throw Error('Storyboard visual polling boundary changed');
 source=source.replace(visualState,'const tm=U(!1),am=U(!1),im=U(""),om=U(""),tkVisualPending=U(!1),tkVisualPollToken=U(0);');
 source=source.replace(visualBusy,'sm=$((()=>tm.value&&(Bg(nm.value)||tkVisualPending.value)))');
 source=source.replace(visualResult,'if(!e||"READY"!==e.status||String(e.id)===im.value)return null;');
 source=source.replace(visualSubmit,'async function vm(e){const t=nm.value,a=String($u.value?.id??"");if(!a)return;im.value=String(Zd.getImage(t,a)?.id??""),am.value=!0,tkVisualPending.value=!0;const i=++tkVisualPollToken.value;try{await Xg(t,0,{appId:e.appId??void 0,aspectRatio:e.aspectRatio,resolution:e.resolution??void 0});for(let e=0;e<300&&tkVisualPollToken.value===i&&tm.value;e++){await Wh(a,t);const e=Zd.getImage(t,a);if(e&&String(e.id)!==im.value&&"PENDING"!==e.status){if("READY"===e.status){const t=Jd.value.find(e=>String(e.id)===a);t&&Is("regenerated",{sceneId:t._sceneId})}return}await new Promise(e=>window.setTimeout(e,3e3))}}finally{tkVisualPollToken.value===i&&(tkVisualPending.value=!1)}}');
 return source;
}
