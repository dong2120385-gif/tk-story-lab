import {getChatGPTUser} from '@/app/chatgpt-auth';
import {storyPost} from '@/lib/runninghub-story';
import {getStoryAccessToken} from '@/lib/story-auto-session';
const FIELDS=new Set(['id','nickName','headIcon','email','userFlag','type','memberInfo','balance','totalCoin','powerValue','instanceState','instanceExpireTime','instanceExpireTimeStr','instanceCount','multiplier','multiplierCorpApi','currentPackageId','watermarkRemovalType','defaultWatermarkText','watermarkText','userConfig','webTaskMaxCountLimit','role']);
function clean(value:unknown):unknown{if(Array.isArray(value))return value.map(clean);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!/token|secret|password|api.?key|access.?key|authorization|refresh|mobile|phone|ipAddress/i.test(key)).map(([key,item])=>[key,clean(item)]));return value}
export async function requireNativeOwner(){
 const owner=await getChatGPTUser();if(!owner||!process.env.TK_STORY_OWNER_USER_ID||owner.userId!==process.env.TK_STORY_OWNER_USER_ID)throw new Error('OWNER_REQUIRED');return owner;
}
export async function getNativeSession(){
 await requireNativeOwner();
 const token=await getStoryAccessToken();let id='';
 try{const part=token.split('.')[1],claims=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));id=String(claims.sub||'')}catch{throw new Error('CONNECTED_ID_UNAVAILABLE')}
 if(!id)throw new Error('CONNECTED_ID_UNAVAILABLE');
 const account=await storyPost<Record<string,unknown>>('/uc/getUserInfo',{userId:id});
 if(String(account.id||'')!==id)throw new Error('CONNECTED_ID_MISMATCH');
 const user=clean(Object.fromEntries(Object.entries(account).filter(([key])=>FIELDS.has(key)))) as Record<string,unknown>;user.id=id;
 return {authenticated:true,user};
}

export async function getNativeSessionOrOffline(){
 await requireNativeOwner();
 try{return{...(await getNativeSession()),officialConnected:true}}
 catch{return{authenticated:true,officialConnected:false,user:{id:'tk-offline-owner',nickName:'TK（官方账号离线）',headIcon:'',email:'',userFlag:0,type:0,memberInfo:null,balance:'0',totalCoin:'0',powerValue:'0',instanceState:0,instanceExpireTime:0,instanceExpireTimeStr:'',instanceCount:0,multiplier:'1',multiplierCorpApi:'1',currentPackageId:'',watermarkRemovalType:0,defaultWatermarkText:'',watermarkText:'',userConfig:{},webTaskMaxCountLimit:0,role:''}}}
}
