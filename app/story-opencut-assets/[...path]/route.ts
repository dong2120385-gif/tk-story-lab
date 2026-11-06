import {getStoryAccessToken} from '@/lib/story-auto-session';
import {requireNativeOwner} from '@/lib/native-session';
export const dynamic='force-dynamic';
export async function GET(_request:Request,context:{params:Promise<{path:string[]}>}){try{await requireNativeOwner();const path=(await context.params).path.join('/');
 if(!/^(?:countries\.json|fonts\/font-atlas\.json|fonts\/font-chunk-\d+\.avif|flags\/[A-Za-z]{2}\.svg|effects\/preview\.jpg)$/.test(path))return new Response(null,{status:404});
 const response=await fetch('https://story.runninghub.ai/story-opencut-assets/'+path,{headers:{Authorization:'Bearer '+(await getStoryAccessToken())},redirect:'manual',cache:'no-store'});if(!response.ok)return new Response(null,{status:response.status>=300&&response.status<400?502:response.status});
 return new Response(response.body,{headers:{'Content-Type':response.headers.get('content-type')||'application/octet-stream','Cache-Control':'private, no-store'}});
 }catch{return new Response(null,{status:403})}}
