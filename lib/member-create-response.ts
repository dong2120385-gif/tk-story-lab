/** One attempt only: a timeout never proves that creation failed. */
export const MEMBER_CREATE_TIMEOUT_MS=120_000;
export async function memberCreateResponse(url:string,init:RequestInit,fetchImpl:typeof fetch=fetch,timeoutMs=MEMBER_CREATE_TIMEOUT_MS){
 let stage='等待响应头';
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetchImpl(url,{...init,signal:controller.signal});
  stage='读取响应正文';
  const raw=await response.text();
  return {response,raw};
 }catch(error){
  if(controller.signal.aborted)throw new Error(`H3G1 国内 Plus 提交响应超时（${stage}，${timeoutMs/1000} 秒）；上游是否创建任务尚未确认`);
  throw error;
 }finally{clearTimeout(timer)}
}
