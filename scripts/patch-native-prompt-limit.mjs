export function patchNativePromptLimit(storyboardSource,inputSource){
 const limitProp='"max-visible-length":5e3,';
 if(storyboardSource.split(limitProp).length!==4)throw new Error('Native storyboard prompt limit boundary changed');
 const saveGuard='if(i<=0||i>5e3)return u.warning(Vs("AiComic.StoryboardPresetSaveBodyFirst")),Promise.resolve(!1);';
 if(storyboardSource.split(saveGuard).length!==2)throw new Error('Native storyboard save limit boundary changed');
 const maxLabel='h("span",$e,g(e.maxVisibleLength),1)';
 const unlimitedLabel='h("span",$e,g(e.maxVisibleLength>0?e.maxVisibleLength:"∞"),1)';
 if(inputSource.split(maxLabel).length!==2&&inputSource.split(unlimitedLabel).length!==2)throw new Error('Native prompt counter boundary changed');
 return{
  storyboard:storyboardSource.replaceAll(limitProp,'"max-visible-length":0,').replace(saveGuard,'if(i<=0)return u.warning(Vs("AiComic.StoryboardPresetSaveBodyFirst")),Promise.resolve(!1);'),
  input:inputSource.replace(maxLabel,unlimitedLabel)
 };
}

export function patchNativePromptLocale(localeSource){
 const oldText='请先保存非空且不超过5000字的镜头描述';
 const newText='请先保存非空的镜头描述';
 if(localeSource.split(oldText).length!==2&&localeSource.split(newText).length!==2)throw new Error('Native prompt warning locale boundary changed');
 return localeSource.replace(oldText,newText);
}
