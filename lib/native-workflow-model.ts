import {rhEnhancedModel} from './rh-enhanced-model';
function h3g1Model(h3:any){
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',titleEn:'Prompt',defaultValue:'',required:false},
  {fieldKey:'duration',type:'INT',title:'时长',titleEn:'Duration',min:1,max:30,defaultValue:12,required:true},
  {fieldKey:'ratio',type:'LIST',title:'画幅',titleEn:'Aspect ratio',defaultValue:'9:16',options:[{value:'9:16'},{value:'16:9'}]},
  {fieldKey:'resolution',type:'LIST',title:'分辨率',titleEn:'Resolution',defaultValue:'768p',options:[{value:'480p'},{value:'768p'},{value:'1024p'},{value:'1080p'}]},
  {fieldKey:'imageUrls',type:'IMAGE',title:'参考图',titleEn:'Reference images',multipleInputs:true,maxCount:9,maxInputNum:9,maxInpuNum:9,maxSize:20*1024*1024,accept:JSON.stringify(['JPG','PNG','WEBP'])}];
 return {...h3,displayName:'H3G1',name:'H3G1',nameEn:'H3G1',description:'MiniMax H3G1 国内保存工作流；1–30 秒，480p / 768p / 1024p / 1080p，最多九张参考图，成品由 #91 回传。按工作流实际计费。',descriptionEn:'MiniMax H3G1 domestic saved workflow with up to nine reference images, 30-second clips, 1080p output and #91 delivery.',apiType:'TK_SAVED_WORKFLOW',tkWorkflow:true,requestTemplate:JSON.stringify(fields),skuId:null,memberSkuId:null,effectiveSkuId:null,effectiveSkuReason:null,freeStartMinute:null,freeEndMinute:null};
}

function officialH3(models:unknown){
 if(!Array.isArray(models))throw new Error('官方未返回模型目录。');
 const h3=models.find(item=>String(item?.id)==='64');
 if(!h3)throw new Error('官方 H3 提示词模板当前不可用。');
 return h3;
}

export function nativeWorkflowModels(models:unknown){
 // Model 64 supplies prompt compilation only. Its model billing SKU is not a workflow quote.
 const h3=officialH3(models);return[h3g1Model(h3),rhEnhancedModel(h3)];
}

// Project creation still needs the complete official catalog for style/preset
// validation. Replace only model 64 and keep every other official option.
export function nativeCreationWorkflowModels(models:unknown){
 const h3=officialH3(models),items=models as any[];
 return [h3g1Model(h3),...items.filter(item=>String(item?.id)!=='64')];
}
