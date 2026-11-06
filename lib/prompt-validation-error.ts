export const PROMPT_VALIDATION_NOTICE='国内 Plus 拒绝创建任务：输入校验失败（VALIDATE_PROMPT_ERROR），已释放本镜占用，未自动重试。';
export function isPromptValidationRejection(message?:string){return /^(?:RunningHub|TK) \/task\/create（HTTP 200，业务码 422）：\s*VALIDATE_PROMPT_ERROR$/.test(message||'')}
export function promptValidationDetails(value:any){
 const nodes=value?.node_errors??value?.data?.node_errors??value?.data?.nodeErrors;
 if(!nodes||typeof nodes!=='object'||Array.isArray(nodes))return [];
 return Object.entries(nodes).slice(0,30).map(([id,node]:[string,any])=>({nodeId:id.slice(0,80),classType:String(node?.class_type||'').slice(0,100),errors:(Array.isArray(node?.errors)?node.errors:[]).slice(0,10).map((e:any)=>({type:String(e?.type||'').slice(0,100),message:String(e?.message||'').slice(0,300)}))}));
}
