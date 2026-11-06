type AccessContext={
 projectId:string;episodeId?:string;previewPath:string;hasToken:boolean;
 fetchAccess?:(projectId:string)=>Promise<unknown>;
 fetchOwnedProject:(projectId:string)=>Promise<unknown>;
 fetchProcessPreview:(projectId:string,episodeId?:string)=>Promise<unknown>;
};
type AccessDecision={kind:'login'|'allow'|'unavailable'}|{kind:'redirect';path:string};
function stop(error:unknown){
 const item=error as {name?:string;code?:unknown;response?:{status?:number}};
 // Never retry a superseded route or reinterpret an authentication failure.
 return item?.name==='AbortError'||item?.code==='ERR_CANCELED'||[401,403].includes(Number(item?.response?.status))||[401,403,412].includes(Number(item?.code));
}
/** Optional access discovery cannot replace the authoritative, authenticated detail read. */
export async function resolveNativeProjectAccess(context:AccessContext):Promise<AccessDecision>{
 if(!context.hasToken)return {kind:'login'};
 if(!/^\d+$/.test(context.projectId))return {kind:'unavailable'};
 if(context.fetchAccess){
  try{
   const access=await context.fetchAccess(context.projectId) as {mode?:unknown}|null;
   if(access?.mode==='WORKBENCH')return {kind:'allow'};
   if(access?.mode==='PREVIEW')return {kind:'redirect',path:context.previewPath};
  }catch(error){if(stop(error))throw error}
 }
 try{
  const detail=await context.fetchOwnedProject(context.projectId) as {id?:unknown}|null;
  if(detail&&String(detail.id)===context.projectId)return {kind:'allow'};
 }catch(error){if(stop(error))throw error}
 try{
  const preview=await context.fetchProcessPreview(context.projectId,context.episodeId);
  if(preview&&typeof preview==='object')return {kind:'redirect',path:context.previewPath};
 }catch(error){if(stop(error))throw error}
 return {kind:'unavailable'};
}
