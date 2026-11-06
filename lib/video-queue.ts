export type VideoQueueStatus={available:boolean|null;concurrentLimit?:number;runningCount?:number;queuedCount?:number;activeTaskId?:string;activeTaskStatus?:string};
export async function waitForVideoQueue(read:()=>Promise<VideoQueueStatus>,sleep:(ms:number)=>Promise<unknown>,update:(status:VideoQueueStatus,seconds:number)=>void,signal:AbortSignal,forceWait=false){
 const check=()=>{if(signal.aborted)throw new Error("已停止等待，未提交新任务")};
 while(true){
  check();const status=await read().catch(()=>({available:null} as VideoQueueStatus));check();
  const active=status.activeTaskStatus==="RUNNING"||status.activeTaskStatus==="QUEUED";
  if(status.available!==false&&!active&&!forceWait)return;
  for(let seconds=15;seconds>0;seconds--){check();update(status,seconds);await sleep(1000)}
  forceWait=false;
 }
}
