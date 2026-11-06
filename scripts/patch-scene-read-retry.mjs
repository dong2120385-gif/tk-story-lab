export async function retrySceneRead(read,isCurrent=()=>true,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 for(let attempt=0;attempt<3;attempt++){
  if(!isCurrent())throw new Error('Scene loading superseded');
  try{return await read()}catch(error){
   const status=Number(error?.response?.status??error?.status??0);
   const code=Number(error?.response?.data?.code??error?.code??0);
   if(attempt===2||[400,401,403,404,409,422].includes(status)||[401,403].includes(code)||error?.name==='AbortError'||!isCurrent())throw error;
   await wait(attempt===0?500:1500);
  }
 }
}
export function patchSceneReadRetry(source){
 const needle='Za("scenes/summaries",(()=>ht.loadSummaries(st,e)))';
 if(source.includes('function retrySceneRead('))return source;
 if(source.split(needle).length!==2)throw Error('Scene summary load boundary changed');
 return retrySceneRead.toString()+'\n'+source.replace(needle,'Za("scenes/summaries",(()=>retrySceneRead(()=>ht.loadSummaries(st,e),()=>vt.value===e)))');
}
