const INSTANT_SELECT_OLD='async function me(e,t){if(!Se.value&&!n.confirmLoading&&(n.instantSelect||ct.value)){if(Ce.value=e,n.instantSelect){const l=lt.value.find((t=>String(t.id)===String(e)));return ve("confirm",{stylePresetId:e,stylePresetLabel:String(t??l?.name??"").trim(),stylePresetCoverUrl:l?.coverUrl??""}),void ve("update:modelValue",!1)}Se.value=!0;';
const INSTANT_SELECT_NEW='async function me(e,t){if(n.instantSelect){Ce.value=e;const l=lt.value.find((t=>String(t.id)===String(e)));return ve("confirm",{stylePresetId:e,stylePresetLabel:String(t??l?.name??"").trim(),stylePresetCoverUrl:l?.coverUrl??""}),void ve("update:modelValue",!1)}if(!Se.value&&!n.confirmLoading&&ct.value){Ce.value=e,Se.value=!0;';
const DISABLED_OLD='Se.value||e.confirmLoading||!e.instantSelect&&!ct.value';
const DISABLED_NEW='!e.instantSelect&&(Se.value||e.confirmLoading||!ct.value)';
const PREFERENCE_OLD='if(n.projectId)try{await fe.saveAssetPreference({projectId:n.projectId,stylePresetId:Ce.value,characterAppId:we.value,scenePropAppId:ke.value,...Ue.value.length>0?{videoAppId:Ae.value}:{}})}catch{return void M.error(ge("AiComic.ScreenSettingErrorSavePreferenceFailed"))}';
const PREFERENCE_INTERMEDIATE='if(n.projectId)try{const e={projectId:n.projectId,stylePresetId:Ce.value};"style-only"!==a&&Object.assign(e,{characterAppId:we.value,scenePropAppId:ke.value,...Ue.value.length>0?{videoAppId:Ae.value}:{}}),await fe.saveAssetPreference(e)}catch{return void M.error(ge("AiComic.ScreenSettingErrorSavePreferenceFailed"))}';
const PREFERENCE_NEW='if(n.projectId)try{await fe.saveAssetPreference({projectId:n.projectId,stylePresetId:Ce.value})}catch{return void M.error(ge("AiComic.ScreenSettingErrorSavePreferenceFailed"))}';

export function patchNativeStylePicker(source){
  let result=source;
  if(result.includes(INSTANT_SELECT_OLD))result=result.replace(INSTANT_SELECT_OLD,INSTANT_SELECT_NEW);
  else if(!result.includes(INSTANT_SELECT_NEW))throw new Error('Native style instant-select boundary changed');
  const disabledCount=result.split(DISABLED_OLD).length-1;
  if(disabledCount===2)result=result.replaceAll(DISABLED_OLD,DISABLED_NEW);
  else if(disabledCount!==0||result.split(DISABLED_NEW).length-1!==2)throw new Error(`Native style disabled boundary changed (${disabledCount})`);
  if(result.includes(PREFERENCE_OLD))result=result.replace(PREFERENCE_OLD,PREFERENCE_NEW);
  else if(result.includes(PREFERENCE_INTERMEDIATE))result=result.replace(PREFERENCE_INTERMEDIATE,PREFERENCE_NEW);
  else if(!result.includes(PREFERENCE_NEW))throw new Error('Native style preference payload boundary changed');
  return result;
}
