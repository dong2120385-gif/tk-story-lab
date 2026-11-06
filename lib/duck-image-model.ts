export const DUCK_IMAGE_ID='tk-duck-gpt-image';
export const DUCK_IMAGE_NAME='Duck.ai GPT Image（本机）';
export function duckImageModels(){
 const fields=[{fieldKey:'prompt',type:'STRING',title:'提示词',defaultValue:''},{fieldKey:'aspectRatio',type:'LIST',title:'画幅',defaultValue:'1:1',options:[{value:'1:1'}]},{fieldKey:'imageUrls',type:'IMAGE',title:'参考图',multipleInputs:true,maxCount:3,maxInputNum:3}];
 const model={id:DUCK_IMAGE_ID,appKey:DUCK_IMAGE_ID,displayName:DUCK_IMAGE_NAME,name:DUCK_IMAGE_NAME,apiType:'LOCAL_BRIDGE',capability:'IMAGE',skuId:null,tkShotImage:true,free:true,recommended:true,description:'由已绑定电脑上的 Chrome 调用 Duck.ai 生图',requestTemplate:JSON.stringify(fields)};
 return [{...model,pairedT2iModel:model}];
}
