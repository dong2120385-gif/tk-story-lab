import {redirect} from 'next/navigation';
import {nativeStudioEntry} from '@/lib/native-entry';
export default async function Studio({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const entry=nativeStudioEntry(await searchParams);
 redirect(entry||'/rh-native/zh-cn/ai-comic');
}
