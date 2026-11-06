import {ruCanvasRead,ruCanvasSubmit} from './ru-agent-server';
import type {RhEnhancedStartInput} from './rh-enhanced-video';
const PREFERRED_MODEL='multimodal-video-rhart-video-minimax-h3-rh-enhanced-ref2va-app';
const CANVAS='2112594276442865666';
export function rhtvMemberEnabled(){return process.env.RUNNINGHUB_ENHANCED_CHANNEL==='RHTV_MEMBER'}
export function memberParams(input:RhEnhancedStartInput){
 if(!['480p','768p','1080p'].includes(input.resolution||'768p'))throw Error('RHTV 会员免费通道支持 480p、768p、1080p，请调整分辨率');
 if(input.videoUrls?.length)throw Error('RHTV 当前会员免费模型未开放视频参考，未忽略素材或改走收费接口');
 if((input.audioUrls?.length||0)>3)throw Error('RHTV 会员通道最多三路参考音频');
 if(input.audioMode&&input.audioMode!=='native'&&input.audioMode!=='reference_only')throw Error('RHTV 当前会员通道仅支持原生声音或音色参考');
 const requestedDuration=Number(input.duration??10);if(!Number.isInteger(requestedDuration)||requestedDuration<4||requestedDuration>30)throw Error('RHTV Enhanced 时长须为 4–30 秒整数');
 const p:Record<string,unknown>={prompt:String(input.prompt||'').trim(),aspectRatio:input.ratio||'16:9',resolution:input.resolution||'768p',duration:String(Math.min(15,requestedDuration)),audioMode:input.audioMode||'native'};
 input.imageUrls?.forEach((u,i)=>p['refImage'+(i+1)]=u);input.audioUrls?.forEach((u,i)=>p['refAudio'+(i+1)]=u);return p;
}
export function assertMemberQuote(quote:any){
 // The official client also accepts an explicit zero totalPrice without freeLimit.
 // Never turn missing price data or an unestimable token price into zero.
 const amount=quote?.totalPrice,remaining=quote?.freeLimitCount;
 if(amount===undefined||amount===null||String(amount).trim()===''||!Number.isFinite(Number(amount))||Number(amount)!==0||quote?.tokenPriceEstimable===false||quote?.tokenPriceEstimable==='false'||remaining!==undefined&&remaining!==null&&Number(remaining)<=0)throw Error('RHTV 未确认本次会员免费额度，已停止提交；不会切换付费 API');
 if(quote.discountTotalPrice!==undefined&&quote.discountTotalPrice!==null&&Number(quote.discountTotalPrice)!==0)throw Error('RHTV 折后报价不是零费用，已停止提交');
 if(quote.totalPrice!==undefined&&Number(quote.totalPrice)>0||quote.estimatedPoint!==undefined&&quote.estimatedPoint!==null&&Number(quote.estimatedPoint)>0)throw Error('RHTV 本次报价含付费消耗，已停止提交');
}
function modelConfigs(model:any){return Array.isArray(model?.config)?model.config:[]}
function knownModelParams(model:any){return new Set(modelConfigs(model).flatMap((c:any)=>c.paramName?[c.paramName]:Array.isArray(c.paramNames)?c.paramNames.map((p:any)=>p.paramName):[]))}
function isEnhancedH3(model:any){
 const identity=[model?.modelCode,model?.modelName,model?.modelNameEn].filter(Boolean).join(' ').toLowerCase();
 return identity.includes('minimax')&&identity.includes('h3')&&identity.includes('enhanced');
}
export function selectMemberModel(groups:any,params:Record<string,unknown>){
 const models=(Array.isArray(groups)?groups:[]).flatMap((g:any)=>Array.isArray(g?.modelList)?g.modelList:[]),required=Object.keys(params);
 const compatible=models.filter((model:any)=>model?.available===true&&isEnhancedH3(model)&&modelConfigs(model).some((c:any)=>c.type==='modelAuthConfig'&&c.free===true)&&required.every(key=>knownModelParams(model).has(key)));
 return compatible.sort((a:any,b:any)=>Number(b.modelCode===PREFERRED_MODEL)-Number(a.modelCode===PREFERRED_MODEL)||Number(String(b.modelCode).includes('ref2va'))-Number(String(a.modelCode).includes('ref2va')))[0]||null;
}
export async function prepareMember(input:RhEnhancedStartInput,inspectOnly=false){
 const params=memberParams(input),groups=await ruCanvasRead('/canvas/model/list',{types:['MULTIMODAL_VIDEO']}),model=selectMemberModel(groups,params);
 if(!model)throw Error('RHTV 当前没有可用且参数兼容的 H3 Enhanced 会员免费模型');
 const config=modelConfigs(model),auth=config.find((c:any)=>c.type==='modelAuthConfig');
 // Local submission is available all day. The provider still authorizes the
 // account and quotes each request; a nonzero/unknown quote never submits.
 if(auth?.free!==true)throw Error('RHTV 未确认此模型具有会员免费配置，未提交任务');
 const known=knownModelParams(model);
 if(Object.keys(params).some(k=>!known.has(k)))throw Error('RHTV 模型参数已变更，请重新核对；未丢弃素材');
 const priceFactors=Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([fieldKey,fieldValue])=>{const c=config.find((x:any)=>x.paramName===fieldKey);return{fieldKey,fieldValue,type:c?.type,title:c?.title,titleEn:c?.titleEn}});
 const quote=await ruCanvasRead('/canvas/price/calculate',{skuId:String(model.skuId),priceFactors});if(!inspectOnly)assertMemberQuote(quote);
 return{modelCode:String(model.modelCode),params,quote,checkedAt:new Date().toISOString()};
}
export async function submitMember(input:RhEnhancedStartInput,name:string){
 let plan;try{plan=await prepareMember(input)}catch(error){throw Error('RHTV_PRECHECK: '+(error instanceof Error?error.message:String(error)))}const nodeId='tk_'+crypto.randomUUID().replace(/-/g,'');
 const node={id:nodeId,type:'rh-video',position:{x:0,y:0},data:{title:name,label:name,status:'idle',modelCode:plan.modelCode,modelType:'OPENAPI',subType:'multimodal-video',generateNum:1,prompt:plan.params.prompt,params:plan.params},style:{width:360,height:204}};
 const result=await ruCanvasSubmit({canvasId:CANVAS,targetType:'NODE',targetId:nodeId,name,canvas:{nodes:[node],edges:[]}});
 return{result,quote:plan.quote,canvasId:CANVAS,nodeId};
}
export async function queryMember(taskId:string,nodeId?:string){
 const data=await ruCanvasRead('/canvas/task/batchStatus',{taskIds:[taskId],includeResults:true}),task=Array.isArray(data?.tasks)?data.tasks.find((t:any)=>String(t.taskId??t.id)===taskId):null;
 if(!task)throw Error('RHTV_TASK_NOT_FOUND');
 const plans=Array.isArray(task.plans)?task.plans:[],plan=nodeId?plans.find((p:any)=>String(p.nodeId)===nodeId):plans.length===1?plans[0]:null;
 const status=String(plan?.status??task.status??'UNKNOWN').toUpperCase(),outputs=plan?.outputs??plan?.output??task.outputs??task.output??[];
 const childTaskIds=new Set<string>();
 const collect=(value:any,depth=0)=>{if(depth>5||!value||typeof value!=='object')return;for(const [key,item] of Object.entries(value)){if(/^(taskPlanId|jobId|subTaskId|executionTaskId)$/i.test(key)&&/^\d{1,30}$/.test(String(item))&&String(item)!==taskId)childTaskIds.add(String(item));else if(typeof item==='object')collect(item,depth+1)}};
 if(plan)collect(plan);for(const item of Array.isArray(outputs)?outputs:[])collect(item);
 return{taskId,status:status==='FINISHED'?'SUCCESS':status,results:Array.isArray(outputs)?outputs:[],errorMessage:plan?.errorMessage??task.errorMessage,parentStatus:String(task.status??'UNKNOWN').toUpperCase(),childTaskIds:[...childTaskIds],plans:plans.map((p:any)=>({nodeId:String(p.nodeId??''),status:String(p.status??'UNKNOWN').toUpperCase(),taskPlanId:String(p.taskPlanId??''),jobId:String(p.jobId??p.taskId??p.id??'')}))};
}
