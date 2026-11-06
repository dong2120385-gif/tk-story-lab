import {requireNativeOwner} from '@/lib/native-session';
import SerialPanel from '@/components/serial-generation-panel';
import {chatGPTSignInPath} from '@/app/chatgpt-auth';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{episodeId?:string}>}){
 try{await requireNativeOwner()}catch{return <main style={{padding:40}}><p>请以 TK 所有者身份登录。</p><a href={chatGPTSignInPath('/auto-generation')}>登录 TK</a></main>}
 const {episodeId=''}=await searchParams;return <SerialPanel initialEpisode={/^\d{1,30}$/.test(episodeId)?episodeId:''}/>;
}
