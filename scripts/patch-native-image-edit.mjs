export function patchNativeImageEdit(source){
 const before='const e=o?.message||o?.data?.msg;';
 const after='const e=o?.data?.msg||o?.response?.data?.msg||o?.msg||o?.message;';
 if(source.split(before).length!==2)throw Error('Image edit error boundary changed');
 const model='ea.value=String(aa.value[0].id)';
 if(source.split(model).length!==3)throw Error('Image edit model selection boundary changed');
 return source.replace(before,after).replaceAll(model,'ea.value=String(aa.value.find(model=>String(model.id)==="tk-modelscope-qwen-edit")?.id||aa.value.find(model=>String(model.id)==="tk-replicate-kontext-pro")?.id||aa.value[0].id)');
}
