import {env} from 'cloudflare:workers';
import {storyPost} from './runninghub-story';
import {RH_ENHANCED_MODEL_ID} from './rh-enhanced-model';

type Preference={videoAppId:string;videoModelParams?:Record<string,unknown>};
const root='tk-private/video-preferences/';
function bucket(){if(!env.BUCKET)throw Error('视频设置存储不可用，未保存模型切换');return env.BUCKET}
const own=(value:object,key:string)=>Object.prototype.hasOwnProperty.call(value,key);
/** Persist TK-only model identity without sending a fabricated model id to Story. */
export async function nativeVideoPreference(path:string,body:Record<string,unknown>,upstream:(body:Record<string,unknown>)=>Promise<unknown>){
 const get=path==='/aivideo/assets/preference/get',save=path==='/aivideo/assets/preference/save';
 if(!get&&(!save||!own(body,'videoAppId')&&!own(body,'videoModelParams')))return null;
 const id=String(body.projectId||'');if(!/^[1-9]\d{0,23}$/.test(id))throw Error('项目编号无效');
 const key=root+id+'.json',stored=await bucket().get(key),previous=stored?await stored.json<Preference>():null;
 if(get){const result=await upstream(body);return {data:{...(result&&typeof result==='object'?result:{}),...(previous?.videoAppId===RH_ENHANCED_MODEL_ID?previous:{})}}}
 const writesAppId=own(body,'videoAppId');
 const appId=String(body.videoAppId??previous?.videoAppId??'');
 const selectsEnhanced=appId===RH_ENHANCED_MODEL_ID;
 const leavesEnhanced=writesAppId&&previous?.videoAppId===RH_ENHANCED_MODEL_ID&&!selectsEnhanced;
 // Official model ids are owned by Story and must pass through untouched.  This
 // adapter only intercepts TK Enhanced, its parameter updates, or a switch away
 // from a previously stored TK Enhanced selection.
 if(!selectsEnhanced&&!leavesEnhanced)return null;
 const params=own(body,'videoModelParams')?body.videoModelParams:previous?.videoModelParams;
 if(params!==undefined&&(!params||typeof params!=='object'||Array.isArray(params)||JSON.stringify(params).length>16000))throw Error('视频模型参数格式无效');
 const project=await storyPost<{id:unknown}>('/aivideo/projects/detail',{projectId:id});
 if(!project||String(project.id)!==id)throw Error('项目访问未确认，未保存视频设置');
 const sent:Record<string,unknown>=selectsEnhanced?{...body,videoAppId:'64'}:{...body};
 // The official H3 template remains only a compiler; CN parameters belong to TK.
 if(selectsEnhanced)delete sent.videoModelParams;
 const result=await upstream(sent);
 if(selectsEnhanced){
  const selected:Preference={videoAppId:appId,...params!==undefined?{videoModelParams:params as Record<string,unknown>}:{}};
  await bucket().put(key,JSON.stringify(selected),{httpMetadata:{contentType:'application/json'}});
  return {data:{...(result&&typeof result==='object'?result:{}),...selected}};
 }
 await bucket().delete(key);
 return {data:result};
}
