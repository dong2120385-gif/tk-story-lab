import {acceptCallback} from '@/lib/workflow-receiver';
export async function POST(request:Request){try{return await acceptCallback(request)}catch{return Response.json({error:'回调数据无效'},{status:400})}}
