export async function officialStoryCall<T=Record<string,unknown>>(path:string,payload:Record<string,unknown>={},signal?:AbortSignal):Promise<T>{
 const response=await fetch("/api/runninghub/official",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({path,payload}),signal,cache:"no-store"});
 const result=await response.json() as{data:T;error?:string};
 if(!response.ok)throw new Error(result.error||"官方操作未完成");
 return result.data;
}
export function officialJobOutput(job:Record<string,any>){let output=job.output;if(typeof output==="string"){try{output=JSON.parse(output)}catch{throw new Error("官方任务输出格式无效")}}return output?.data||output||{}}
export async function waitOfficialJob(path:string,jobId:string,signal:AbortSignal,onStatus?:(job:Record<string,any>)=>void){
 for(let attempt=0;attempt<120;attempt++){
  signal.throwIfAborted();const job=await officialStoryCall<Record<string,any>>(path,{id:jobId},signal);onStatus?.(job);
  const status=String(job.status||"").toUpperCase();
  if(["DONE","SUCCESS","COMPLETED","FINISHED"].includes(status))return job;
  if(["ERROR","FAILED","CANCELED","CANCELLED","UNKNOWN"].includes(status))throw new Error(String(job.error||job.errorMessage||"官方任务失败"));
  await new Promise<void>((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(new DOMException("已停止等待","AbortError"))};const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve()},2500);signal.addEventListener("abort",abort,{once:true})});
 }
 throw new Error("官方任务仍在后台处理，请查询原任务，避免重复提交");
}
