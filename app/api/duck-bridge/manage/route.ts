import {NextResponse} from 'next/server';
import {requireNativeOwner} from '@/lib/native-session';
import {createDuckJob,createDuckPairing,listDuckDevices,readDuckJob,revokeDuckDevice} from '@/lib/duck-bridge';

export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(request:Request){
 try{
  const owner=await requireNativeOwner(),body=await request.json() as any;
  if(body.action==='pairing'){const accessToken=process.env.TK_SITES_BRIDGE_ACCESS_TOKEN;if(!accessToken)throw Error('私有站点桥接凭据尚未配置');return json({...await createDuckPairing(owner.userId),accessToken});}
  if(body.action==='list'){
   const now=Date.now(),devices=(await listDuckDevices(owner.userId)).map(device=>({...device,online:!device.revokedAt&&Date.parse(device.lastSeenAt||'')>=now-90_000}));
   return json({devices});
  }
  if(body.action==='revoke')return json({device:await revokeDuckDevice(owner.userId,String(body.deviceId||''))});
  if(body.action==='test'){
   const job=await createDuckJob({userId:owner.userId,prompt:'电影超写实真人摄影，一只戴着绿色围巾的白色小猫坐在木质窗台，窗外是冬夜飘雪，暖色室内灯光，细腻毛发，真实镜头景深，无文字，无水印',ratio:'1:1',references:[],target:'toolbox',fields:{},slot:'toolbox/test'});
   return json({jobId:job.id,status:job.status});
  }
  if(body.action==='test-status'){
   const job=await readDuckJob(owner.userId,String(body.jobId||''));
   const complete=['RESULT','READY'].includes(job.status);return json({jobId:job.id,status:complete?'READY':job.status,error:job.errorMessage,imageUrl:complete?'/api/duck-bridge/image?id='+encodeURIComponent(job.id):undefined});
  }
  return json({error:'不支持的操作'},400);
 }catch(error){const message=error instanceof Error?error.message:'操作失败';return json({error:message},message==='OWNER_REQUIRED'?403:400)}
}
