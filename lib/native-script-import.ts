// Homepage creation uses Story's own request contract. Validate the operation
// boundary without inventing defaults, coercing preset IDs, or rebuilding it.
export function nativeScriptImport(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('剧本解析参数无效。');
 const input=value as Record<string,unknown>;
 if(input.mode!=='script'&&input.mode!=='agent')throw new Error('此入口仅处理剧本或故事想法，视频生成请在镜头页操作。');
 const key=input.mode==='script'?'script':'idea',content=input[key];
 if(typeof content!=='string'||!content.trim()||content.length>150000)throw new Error('请提供非空且不超过十五万字的剧本或故事想法。');
 return input;
}

export function nativeCreationHome(request:Request){
 try{const referer=new URL(request.headers.get('referer')||'');return referer.origin===new URL(request.url).origin&&/^\/rh-native\/(?:zh-cn|en)\/ai-comic\/?$/.test(referer.pathname)}catch{return false}
}
