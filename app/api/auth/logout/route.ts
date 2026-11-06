import {OWNER_DEVICE_COOKIE} from '@/lib/owner-device-session';
export function GET(){
 return new Response(null,{status:303,headers:{Location:'/signout-with-chatgpt?return_to=%2F', 'Cache-Control':'private, no-store','Set-Cookie':`${OWNER_DEVICE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`}});
}
