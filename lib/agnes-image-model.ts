export const AGNES_IMAGE_ID='tk-agnes-image-25-flash';
export const AGNES_IMAGE_NAME='Agnes Image 2.5 Flash';
export function agnesImageModels(){
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',defaultValue:''},{fieldKey:'aspectRatio',type:'LIST',title:'画幅',defaultValue:'16:9',options:['1:1','9:16','16:9','3:4','4:3'].map(value=>({value}))},{fieldKey:'resolution',type:'LIST',title:'分辨率',defaultValue:'1k',options:['1k','2k','4k'].map(value=>({value}))},{fieldKey:'imageUrls',type:'IMAGE',title:'参考图',multipleInputs:true,maxCount:6,maxInputNum:6}];
 const model={id:AGNES_IMAGE_ID,appKey:AGNES_IMAGE_ID,displayName:AGNES_IMAGE_NAME,name:AGNES_IMAGE_NAME,apiType:'PAVO',capability:'IMAGE',skuId:null,tkShotImage:true,requestTemplate:JSON.stringify(fields)};
 return [{...model,pairedT2iModel:model}];
}
