import {env} from 'cloudflare:workers';
import {RH_ENHANCED_MODEL_ID} from './rh-enhanced-model';

const root='tk-private/storyboard-video-apps/';
const validId=(value:unknown)=>/^[1-9]\d{0,23}$/.test(String(value||''));
const bucket=()=>{if(!env.BUCKET)throw Error('镜头模型设置存储不可用');return env.BUCKET};

/**
 * Story only accepts its numeric catalog id. Keep TK's Enhanced choice beside
 * the episode, while persisting the official H3 compiler id upstream.
 */
export async function saveNativeStoryboardVideoApp(
 body:Record<string,unknown>,
 upstream:(body:Record<string,unknown>)=>Promise<unknown>,
){
 const episodeId=String(body.episodeId||''),appId=String(body.appId??'64');
 if(!validId(episodeId))throw Error('分集编号无效');
 if(!['64',RH_ENHANCED_MODEL_ID].includes(appId))throw Error('未知的 TK 视频模型，未保存');
 const result=await upstream({...body,appId:'64'});
 const key=root+episodeId+'.json';
 if(appId===RH_ENHANCED_MODEL_ID)await bucket().put(key,JSON.stringify({appId}),{httpMetadata:{contentType:'application/json'}});
 else await bucket().delete(key);
 return result;
}

export async function restoreNativeStoryboardVideoApp(data:unknown){
 if(!data||typeof data!=='object'||Array.isArray(data))return data;
 const episode=data as Record<string,unknown>,episodeId=String(episode.id||'');
 if(!validId(episodeId))return data;
 const stored=await bucket().get(root+episodeId+'.json');
 if(!stored)return data;
 const selected=await stored.json<{appId?:unknown}>();
 return selected.appId===RH_ENHANCED_MODEL_ID?{...episode,storyboardVideoAppId:RH_ENHANCED_MODEL_ID}:data;
}
