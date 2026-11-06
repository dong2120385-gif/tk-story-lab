import {getNativeSessionOrOffline} from '@/lib/native-session';
export const dynamic='force-dynamic';
export async function GET(){try{return Response.json(await getNativeSessionOrOffline(),{headers:{'Cache-Control':'private, no-store'}})}catch{return Response.json({authenticated:false,error:'请以 TK 所有者身份登录。'},{status:403,headers:{'Cache-Control':'private, no-store'}})}}
