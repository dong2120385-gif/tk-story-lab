// Merge receiver results into reactive video state without reloading scene/editor data.
export function patchStoryboardReturns(source){
 const state='ks=e,ws=nt';
 const render='return(e,t)=>{const a=I,i=A,o=M,n=le("lazy-media");';
 const terminal='}),Is("video-generated")},onBalanceRefresh:mv';
 for(const needle of [state,render,terminal])if(source.split(needle).length!==2)throw Error('Storyboard return boundary changed: '+needle);
 source=source.replaceAll('ks.shotVideos','tkShotVideos.value');
 source=source.replace(state,'ks=e,tkReturnRows=U([]),tkShotVideos=$(()=>typeof window.__TKMergeWorkflowReturns==="function"?window.__TKMergeWorkflowReturns(ks.shotVideos,tkReturnRows.value):(ks.shotVideos||[])),ws=nt');
 source=source.replace(terminal,'})},onBalanceRefresh:mv');
 source=source.replace(render,'O(()=>ks.episodeId,(id,old,onCleanup)=>{tkReturnRows.value=[];if(!id)return;let stop,timer,disposed=false;const attach=()=>{if(disposed)return;if(typeof window.__TKWatchWorkflowReturns!=="function"){timer=setTimeout(attach,250);return}stop=window.__TKWatchWorkflowReturns(String(id),state=>{tkReturnRows.value=state.records||[]})};attach();onCleanup(()=>{disposed=true;clearTimeout(timer);stop?.()})},{immediate:!0});'+render);
 return source;
}
