export const RH_ENHANCED_MODEL_ID='tk-minimax-h3-rh-enhanced-cn';
export function rhEnhancedModel(template:Record<string,unknown>){
 const member=process.env.RUNNINGHUB_ENHANCED_CHANNEL==='RHTV_MEMBER';
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',defaultValue:''},
 {fieldKey:'duration',type:'INT',title:'时长（秒）',min:4,max:30,defaultValue:10,required:true},
 {fieldKey:'ratio',type:'LIST',title:'画幅',defaultValue:'16:9',options:['16:9','9:16','1:1','2:3','3:2','3:4','4:3','21:9'].map(value=>({value}))},
 {fieldKey:'resolution',type:'LIST',title:'分辨率',defaultValue:'768p',options:['480p','768p','1080p'].map(value=>({value}))},
 {fieldKey:'imageUrls',type:'IMAGE',title:'参考图',multipleInputs:true,maxCount:9,maxInputNum:9,maxInpuNum:9,maxSize:10*1024*1024,accept:JSON.stringify(['JPG','PNG','WEBP'])},
 {fieldKey:'videoUrls',type:'VIDEO',title:'参考视频',multipleInputs:true,maxCount:3,maxInputNum:3,maxInpuNum:3},
 {fieldKey:'audioUrls',type:'AUDIO',title:member?'参考音频':'驱动音频及参考音频',multipleInputs:true,maxCount:member?3:4,maxInputNum:member?3:4,maxInpuNum:member?3:4}];
 return{...template,id:RH_ENHANCED_MODEL_ID,appKey:'TK_MINIMAX_H3_RH_ENHANCED_CN',tkMemberChannel:member,displayName:member?'MiniMax H3 Enhanced · 会员通道':'MiniMax H3 Enhanced · 国内通道',name:member?'MiniMax H3 Enhanced · 会员通道':'MiniMax H3 Enhanced · 国内通道',nameEn:'MiniMax H3 Enhanced · CN',description:member?'会员视频生成通道；4–30 秒，480p / 768p / 1080p，会员免费额度在提交前自动核对。':'国内增强视频生成通道；4–30 秒，480p / 768p / 1080p，最多九图、三视频及音频参考。按模型 API 实际计费。',apiType:'TK_RH_ENHANCED_CN',tkWorkflow:false,requestTemplate:JSON.stringify(member?fields.filter(f=>f.fieldKey!=='videoUrls'):fields),skuId:null,memberSkuId:null,effectiveSkuId:null,effectiveSkuReason:null,freeStartMinute:null,freeEndMinute:null};
}
