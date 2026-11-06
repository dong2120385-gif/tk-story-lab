import {NextResponse} from 'next/server';
import {requireNativeOwner} from '@/lib/native-session';
import {duckResult,readDuckJob} from '@/lib/duck-bridge';

export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{const owner=await requireNativeOwner(),id=new URL(request.url).searchParams.get('id')||'',job=await readDuckJob(owner.userId,id),object=await duckResult(job);if(!object)return NextResponse.json({error:'图片不存在'},{status:404});return new NextResponse(object.body,{headers:{'Content-Type':job.resultMime||object.httpMetadata?.contentType||'image/jpeg','Cache-Control':'private, max-age=300'}})}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:'读取失败'},{status:404,headers:{'Cache-Control':'private, no-store'}})}
}
