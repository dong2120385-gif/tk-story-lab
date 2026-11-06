import {OFFICIAL_STORY_PATHS} from './official-story-contract';
import {NATIVE_ADDITIONAL_PATHS} from './native-additional-contract';

// Video production is deliberately a separate adapter, never a generic proxy.
const WORKFLOW_VIDEO_OPERATIONS=new Set([
 '/aivideo/shot-videos/generate','/aivideo/shot-videos/generate/async',
 '/aivideo/shot-videos/retake','/aivideo/shot-videos/process',
 '/aivideo/scenes/rerun-videos','/aivideo/scenes/rerun-videos/async',
 '/aivideo/remake/shots/generate','/aivideo/remake/shots/retake',
 '/aivideo/shot-videos/batch-process/submit',
 '/aivideo/agent/action/approve',
]);
const CONFIG_READS=new Set(['/api/system/getConfig','/api/portal/v2/getDictConfig','/api/portal/getDictConfig','/aivideo/voice/design/config','/aivideo/theater/works/page']);
export function nativeOperation(path:string,method:string):'video-workflow'|'script-import'|'agent-message'|'official'|'denied'{
 if(!['GET','POST','PUT'].includes(method))return 'denied';
 // Read-only quotes used by the existing editor's optional postprocessing tools.
 // TK video channels skip these SKU quotes and show their own billing basis.
 if(method==='POST'&&['/api/area/price/calculate','/api/sku/detail'].includes(path))return 'official';
 if(path==='/aivideo/quick/run')return method==='POST'?'script-import':'denied';
 if(path==='/aivideo/agent/message')return method==='POST'?'agent-message':'denied';
 if(WORKFLOW_VIDEO_OPERATIONS.has(path))return 'video-workflow';
 if(method==='GET'&&['/uc/team/my-teams','/uc/team/wallet/current-subject-balance'].includes(path))return 'official';
 if(method==='POST'&&path==='/api/message/user/unreadCount')return 'official';
 if(method==='PUT')return /^\/aivideo\/previz-web\/jobs\/[a-zA-Z0-9_-]+\/(?:keyframes|director-project)$/.test(path)?'official':'denied';
 if(method==='GET'&&/^\/aivideo\/(?:shots\/[a-zA-Z0-9_-]+\/previz(?:-web)?\/latest|(?:previz|previz-web)\/jobs\/[a-zA-Z0-9_-]+|assets\/import\/jobs\/[a-zA-Z0-9_-]+|core-assets\/projects\/[a-zA-Z0-9_-]+\/agent-report\/latest|vts\/jobs\/[a-zA-Z0-9_-]+)$/.test(path))return 'official';
 if(method==='POST'&&/^\/aivideo\/(?:assets\/[a-zA-Z0-9_-]+\/panorama-slices\/(?:generate|capture)|shots\/[a-zA-Z0-9_-]+\/previz(?:-web)?(?:\/adopt)?|vts\/jobs\/[a-zA-Z0-9_-]+\/cancel)$/.test(path))return 'official';
 if(OFFICIAL_STORY_PATHS.has(path)||NATIVE_ADDITIONAL_PATHS.has(path)||CONFIG_READS.has(path))return 'official';
 return 'denied';
}
