// TK's virtual canvas exposes saved storyboard text and duration, never generation APIs.
export const RU_CAPABILITIES=['canvas.read.v1','canvas.node.update.v1'];
export type Shot=Record<string,any>;
export function textOf(value:any):string{if(typeof value==='string')return value;if(typeof value?.text==='string')return value.text;if(Array.isArray(value?.tokens))return value.tokens.map((t:any)=>t.type==='mention'?'@'+String(t.displayName||''):String(t.text||'')).join('');return ''}
export function editable(shot:Shot){return{narrativeCache:shot.narrativeCache??shot.description??null,duration:shot.duration??shot.durationSec??null}}
export function virtualNodes(shots:Shot[],args:any={}){
 const ids=args.node_ids;if(ids!==undefined&&(!Array.isArray(ids)||ids.some((id:any)=>typeof id!=='string')))throw Error('node_ids 必须为镜头节点编号数组');
 const nodes=shots.filter(s=>!ids||ids.includes('tk-shot:'+s.id)).map((s,index)=>({id:'tk-shot:'+s.id,type:'rh-text',data:{title:s.title||'镜头 '+(index+1),shotId:String(s.id),sceneId:String(s.sceneId||''),params:{prompt:textOf(editable(s).narrativeCache),duration:editable(s).duration},editable_params:['prompt','duration']}}));
 return{nodes,edges:[],...(ids?{missing_node_ids:ids.filter((id:string)=>!nodes.some(n=>n.id===id))}:{})};
}
export function proposedPatch(shot:Shot,args:any){
 if(args.node_id!=='tk-shot:'+shot.id)throw Error('镜头不属于当前分集');
 if(args.title!==undefined)throw Error('当前适配器只支持分镜正文与时长，暂不支持改标题');
 if(!args.params||typeof args.params!=='object'||Array.isArray(args.params))throw Error('params 无效');
 const keys=Object.keys(args.params);if(!keys.length||keys.some(k=>!['prompt','duration'].includes(k)))throw Error('只允许修改 prompt（分镜正文）和 duration（秒）');
 const patch:Shot={},diff:Array<{field:string;before:any;after:any}>=[];
 if('prompt' in args.params){const value=args.params.prompt;if(typeof value!=='string'||!value.trim()||value.length>24000)throw Error('分镜正文须为 1–24000 字符');const before=textOf(editable(shot).narrativeCache);if(before!==value){patch.narrativeCache={tokens:[{type:'text',text:value}]};patch.narrativeDirty=true;diff.push({field:'分镜正文',before,after:value})}}
 if('duration' in args.params){const value=args.params.duration;if(!Number.isInteger(value)||value<1||value>60)throw Error('镜头时长须为 1–60 秒整数');if(Number(editable(shot).duration)!==value){patch.duration=value;diff.push({field:'时长（秒）',before:editable(shot).duration,after:value})}}
 return{patch,diff};
}
export function stable(value:any):string{if(Array.isArray(value))return'['+value.map(stable).join(',')+']';if(value&&typeof value==='object')return'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';return JSON.stringify(value)??'null'}
export async function fingerprint(shot:Shot){const data=new TextEncoder().encode(stable({id:String(shot.id),...editable(shot),narrativeDirty:shot.narrativeDirty??null,storyboardPresetBase:shot.storyboardPresetBase??null}));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')}
export function verifySaved(shot:Shot,patch:Shot){if(patch.narrativeCache&&textOf(shot.narrativeCache)!==textOf(patch.narrativeCache))throw Error('分镜正文回读不一致；请检查保存结果，未报告成功');if('duration'in patch&&Number(shot.duration??shot.durationSec)!==patch.duration)throw Error('时长回读不一致；请检查保存结果，未报告成功')}

/** Official HTTP rich stream: text interleaved with RS + JSON + newline. */
export async function readRuStream(response:Response){
 if(!response.ok)throw Error('RU Agent 请求失败（'+response.status+'）');
 if((response.headers.get('content-type')||'').includes('application/json')){const e:any=await response.json();throw Error('RU 官方拒绝请求：'+String(e.msg||e.message||e.code||'未知响应').slice(0,180))}
 if(!response.body)throw Error('RU 没有返回数据流');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',text='',bytes=0;const calls:any[]=[];
 function consume(final=false){while(pending){const i=pending.indexOf('\x1e');if(i<0){text+=pending;pending='';break}if(i>0){text+=pending.slice(0,i);pending=pending.slice(i)}const end=pending.indexOf('\n');if(end<0){if(final)throw Error('RU 工具消息不完整');break}const line=pending.slice(1,end);pending=pending.slice(end+1);let event:any;try{event=JSON.parse(line)}catch{throw Error('RU 工具消息格式无效')}if(event.type==='client_tool_call')calls.push(event.call)}}
 try{for(;;){const{value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2_000_000)throw Error('RU 响应超过大小限制');pending+=decoder.decode(value,{stream:true});consume()}pending+=decoder.decode();consume(true)}catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
 if(/(?:^|\n)\[error\]/i.test(text))throw Error(text.slice(text.lastIndexOf('[error]')+7).trim().slice(0,200));
 if(calls.length>1)throw Error('RU 返回多个并行工具调用，当前会话暂停，请重新发起单镜修改');
 return{text:text.trim(),call:calls[0]||null};
}
