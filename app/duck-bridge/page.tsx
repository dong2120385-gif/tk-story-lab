import {requireChatGPTUser} from '@/app/chatgpt-auth';
import DuckBridgeManager from '@/components/duck-bridge-manager';

export const dynamic='force-dynamic';
export default async function DuckBridgePage(){await requireChatGPTUser('/duck-bridge');return <DuckBridgeManager/>}
