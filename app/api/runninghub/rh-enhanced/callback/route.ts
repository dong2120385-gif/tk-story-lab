import {acceptEnhancedCallback} from '@/lib/workflow-receiver';
import {syncRhEnhancedVideo} from '@/lib/rh-enhanced-video';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{return await acceptEnhancedCallback(request,syncRhEnhancedVideo)}catch{return Response.json({error:'国内 Enhanced 回传暂未保存，将由任务查询补回'},{status:503,headers:{'Cache-Control':'no-store'}})}}
