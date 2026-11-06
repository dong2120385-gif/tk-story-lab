import {NextRequest,NextResponse} from 'next/server';
import {OWNER_DEVICE_COOKIE,verifyOwnerDeviceSession,issueOwnerDeviceSession,ownerDeviceCookie} from '@/lib/owner-device-session';
import {localProxyOwner} from '@/lib/local-proxy-owner';
export async function middleware(request:NextRequest){
 const owner=process.env.TK_STORY_OWNER_USER_ID;
 const headerOwner=Boolean(owner&&request.headers.get('oai-authenticated-user-id')===owner&&request.headers.get('oai-authenticated-user-email'));
 const deviceOwner=await verifyOwnerDeviceSession(request.cookies.get(OWNER_DEVICE_COOKIE)?.value,owner);
 const path=request.nextUrl.pathname;
 const callback=request.method==='POST'&&['/api/runninghub/serial-generation','/api/runninghub/workflow-receiver','/api/runninghub/workflow-callback','/api/runninghub/story-session','/api/duck-bridge/worker'].includes(path);
 if(path.startsWith('/api/')&&!['GET','HEAD','OPTIONS'].includes(request.method)&&!callback&&!headerOwner&&!deviceOwner&&!localProxyOwner(request.headers))return NextResponse.json({error:'请先登录 TK 所有者账号。',code:'OWNER_REQUIRED'},{status:403,headers:{'Cache-Control':'private, no-store'}});
 const response=NextResponse.next();
 // Persist only identity authenticated by Sites, never anonymous or receiver access.
 if(headerOwner&&!deviceOwner&&path!=='/api/auth/logout'){
  try{response.headers.append('Set-Cookie',ownerDeviceCookie(await issueOwnerDeviceSession(owner!)));response.headers.set('Cache-Control','private, no-store');}catch{console.error('OWNER_DEVICE_SESSION_SAVE_FAILED');}
 }
 return response;
}
export const config={matcher:['/api/:path*','/account','/rh-native/:path*','/']};
