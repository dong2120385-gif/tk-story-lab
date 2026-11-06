import {OfficialAgentWorkspace} from '@/components/official-agent-workspace';
export default async function OfficialAgent({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const query=await searchParams,episodeId=typeof query.episodeId==='string'&&/^\d{1,24}$/.test(query.episodeId)?query.episodeId:undefined;return <OfficialAgentWorkspace episodeId={episodeId}/>}
