import {acceptBytePlusCallback} from '@/lib/workflow-receiver';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{return await acceptBytePlusCallback(request)}catch(error){return Response.json({error:error instanceof Error?error.message:'BytePlus 回调处理失败'},{status:422})}}
