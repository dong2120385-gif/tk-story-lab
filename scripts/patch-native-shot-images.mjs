export function patchShotImageCatalog(source){
 if(source.includes('/*tk-shot-images*/'))return source;
 const needle='if(!d(n.name||n.nameEn))return!1;';
 if(!source.includes(needle))throw Error('Shot image catalog filter boundary changed');
 const defaultNeedle='if(e&&i.value.some((n=>String(n.id)===e)))return e;const t=i.value[0];';
 if(!source.includes(defaultNeedle))throw Error('Shot image default model boundary changed');
 return source.replace(needle,'/*tk-shot-images*/if(n.tkShotImage)return!0;'+needle).replace('i.value=u,_=!0','i.value=u.map(n=>n.tkShotImage?{...n,name:(n.name||n.displayName).replace(" → Topaz 2×","")}:n),_=!0').replace(defaultNeedle,'if(e&&i.value.some((n=>String(n.id)===e&&n.tkShotImage)))return e;const custom=i.value.find(n=>n.id==="tk-cloudflare-flux-klein")||i.value.find(n=>n.tkShotImage);if(custom)return String(custom.id);'+defaultNeedle);
}
export function patchShotImageModal(source){
 if(source.includes('/*tk-shot-resolutions-v3*/'))return source;
 if(source.includes('/*tk-shot-resolutions-v2*/'))source=source.replace('/*tk-shot-resolutions-v2*/','/*tk-shot-resolutions*/');
 const needle='ie=l((()=>k(te.value).options))';
 if(source.includes('/*tk-shot-resolutions*/'))source=source.replace('/*tk-shot-resolutions*/','/*tk-shot-resolutions-v2*/');
 else{if(!source.includes(needle))throw Error('Shot image resolution boundary changed');source=source.replace(needle,'ie=l((()=>/*tk-shot-resolutions-v2*/te.value?.tkShotImage?String(te.value.id)==="tk-modelscope-qwen-edit"?[]:["1k"]:k(te.value).options))')}
 source=source.replace('/*tk-shot-resolutions-v2*/','/*tk-shot-resolutions-v3*/').replace('te.value?.tkShotImage?String(te.value.id)===', 'te.value?.tkShotImage?String(te.value.id)===\"tk-agnes-image-25-flash\"?[\"1k\",\"2k\",\"4k\"]:String(te.value.id)===');
 const picker='v(R,{"aspect-ratio":Z.value,"onUpdate:aspectRatio":a[1]||(a[1]=e=>Z.value=e),resolution:ee.value,"onUpdate:resolution":a[2]||(a[2]=e=>ee.value=e),"resolution-options":ie.value,disabled:e.generating},null,8,["aspect-ratio","resolution","resolution-options","disabled"])';
 if(source.includes('disabled:e.generating||String(X.value)==="tk-modelscope-qwen-edit"'))return source;
 if(!source.includes(picker))throw Error('Shot image parameter picker boundary changed');
 source=source.replace('String(X.value)==="tk-modelscope-qwen-edit"?r("span",{class:"shot-visual-gen-modal__reason"},"跟随参考图尺寸 · 放大单独处理"):'+picker,picker);
 return source.replace(picker,picker.replace('"aspect-ratio":Z.value','"aspect-ratio":String(X.value)==="tk-modelscope-qwen-edit"?"跟随参考图尺寸 · 放大单独处理":Z.value').replace('disabled:e.generating','disabled:e.generating||String(X.value)==="tk-modelscope-qwen-edit"'));
}
