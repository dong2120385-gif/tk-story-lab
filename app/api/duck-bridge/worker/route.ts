import {NextResponse} from 'next/server';
import {authorizeDuckDevice,completeDuckJob,failDuckJob,pollDuckJob,redeemDuckPairing} from '@/lib/duck-bridge';

export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(request:Request){
 try{
  const url=new URL(request.url),jobId=url.searchParams.get('jobId');
  if(jobId){const device=await authorizeDuckDevice(request);return json({job:await completeDuckJob(device,jobId,request)});}
  const body=await request.json() as any;
  if(body.action==='pair')return json(await redeemDuckPairing(String(body.code||''),String(body.name||''),String(body.version||'1')));
  const device=await authorizeDuckDevice(request);
  if(body.action==='poll')return json({job:await pollDuckJob(device)});
  if(body.action==='fail')return json({job:await failDuckJob(device,String(body.jobId||''),String(body.error||''))});
  return json({error:'不支持的桥接操作'},400);
 }catch(error){return json({error:error instanceof Error?error.message:'桥接请求失败'},400)}
}
