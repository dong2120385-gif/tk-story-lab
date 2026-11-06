/** A verified late #91 capture supersedes an earlier upstream node failure. */
export function shouldRefreshWorkflowReturn(before:string|undefined,status:string){
 return before!==undefined&&before!==status&&(['DONE','FAILED'].includes(status))&&(status==='DONE'||!['DONE','FAILED'].includes(before));
}
/** Watch persisted TK returns independently of the upstream task poll lifetime. */
export function mergeWorkflowReturns(original:any[],returns:any[]){
 const byId=new Map((Array.isArray(original)?original:[]).map(r=>[String(r.id),r]));
 for(const row of returns||[]){const old=byId.get(String(row.id));if(!old||String(row.updatedAt||'')>=String(old.updatedAt||''))byId.set(String(row.id),{...old,...row})}
 const selected=new Set((returns||[]).filter(r=>r.selected).map(r=>String(r.shotId)));
 return [...byId.values()].map(row=>selected.has(String(row.shotId))&&!(returns||[]).some(r=>String(r.id)===String(row.id)&&r.selected)?{...row,selected:false}:row);
}
export function watchWorkflowReturns(episodeId:string,onChange:(state:any)=>void|Promise<void>,options:any={}){
 const host=options.host||window,doc=options.document||document,request=options.fetch||fetch;
 let stopped=false,busy=false,timer:any,controller:AbortController|null=null,revision:string|undefined,failures=0;
 const schedule=(delay:number)=>{host.clearTimeout(timer);if(!stopped)timer=host.setTimeout(tick,delay)};
 async function tick(){
  if(stopped||busy)return;if(doc.hidden){schedule(15000);return}
  busy=true;controller=new AbortController();const timeout=host.setTimeout(()=>controller?.abort(),25000);
  let delay=5000;
  try{
   const response=await request('/api/runninghub/native-workflow?returns='+encodeURIComponent(episodeId),{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw new Error('Return snapshot unavailable');
   const state=await response.json();if(stopped)return;
   if(typeof state.revision!=='string'||!Number.isFinite(state.count))throw new Error('Invalid return snapshot');
   const changed=revision===undefined?state.count>0:revision!==state.revision;
   if(changed)await onChange(state);
   if(stopped)return;revision=state.revision;failures=0;delay=state.pending?5000:15000;
  }catch{failures++;delay=Math.min(60000,5000*2**Math.min(failures,4))}
  finally{host.clearTimeout(timeout);busy=false;controller=null;if(!stopped)schedule(delay)}
 }
 const wake=()=>{if(!doc.hidden){host.clearTimeout(timer);void tick()}};
 doc.addEventListener('visibilitychange',wake);host.addEventListener('focus',wake);void tick();
 return()=>{stopped=true;host.clearTimeout(timer);controller?.abort();doc.removeEventListener('visibilitychange',wake);host.removeEventListener('focus',wake)};
}
