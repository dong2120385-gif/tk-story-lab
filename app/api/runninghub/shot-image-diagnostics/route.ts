import {requireNativeOwner} from '@/lib/native-session';
import {shotImageDiagnostics} from '@/lib/native-shot-images';
import {agnesImageDiagnostics} from '@/lib/native-agnes-images';
export const dynamic='force-dynamic';
export async function GET(request:Request){const headers={'Cache-Control':'private, no-store'};try{await requireNativeOwner();const episodeId=new URL(request.url).searchParams.get('episodeId')||'';return Response.json({...await shotImageDiagnostics(episodeId),agnes:await agnesImageDiagnostics(episodeId)},{headers})}catch(error){return Response.json({error:error instanceof Error?error.message:'检查失败'},{status:400,headers})}}
