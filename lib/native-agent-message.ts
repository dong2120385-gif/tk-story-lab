type Result={ok:true;payload:Record<string,unknown>}|{ok:false;message:string};
export function validateNativeAgentMessage(value:unknown):Result{
 const denied={ok:false as const,message:'请输入内容，并保留当前项目和会话信息；本次未发送。'};
 if(!value||typeof value!=='object'||Array.isArray(value))return denied;
 const input=value as Record<string,unknown>,context=input.pageContext as Record<string,unknown>|undefined;
 if(typeof input.sessionId!=='string'||!input.sessionId||input.sessionId.length>200||typeof input.requestId!=='string'||!input.requestId||input.requestId.length>120||typeof input.content!=='string'||!input.content.trim()||input.content.length>20000||!context||Array.isArray(context)||typeof context.stage!=='string'||!context.stage||context.stage.length>50||!/^\d+$/.test(String(context.projectId||''))||context.selection!==undefined&&!Array.isArray(context.selection))return denied;
 // Owner authentication and video/action-approval boundaries remain in transport.
 // Send the user's text unchanged; do not add instructions or enable execution capabilities.
 return {ok:true,payload:{sessionId:input.sessionId,requestId:input.requestId,content:input.content,pageContext:context,capabilities:['thinking','interaction','steering']}};
}
