import {redirect} from 'next/navigation';
import {nativeProjectEntry} from '@/lib/native-entry';
export default async function Project({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const entry=nativeProjectEntry(await searchParams);
 redirect(entry||'/rh-native/zh-cn/ai-comic');
}
