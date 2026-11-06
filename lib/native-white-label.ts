const STYLE_ID='tk-native-white-label';

function installStyle(){
 if(document.getElementById(STYLE_ID))return;
 const style=document.createElement('style');style.id=STYLE_ID;
 style.textContent=`.acb-user-logo{display:none!important}.acb-brand.tk-brand{display:inline-flex!important;align-items:center!important;gap:8px!important;text-decoration:none!important;color:#f5f5f5!important}.tk-brand__mark{display:inline-flex;align-items:center;justify-content:center;min-width:38px;height:30px;padding:0 7px;border:2px solid currentColor;border-radius:3px;font:800 17px/1 system-ui,sans-serif;letter-spacing:-.5px;box-sizing:border-box}.tk-brand__word{font:800 22px/1 system-ui,sans-serif;letter-spacing:-.8px}`;
 document.head.append(style);
}
function brand(){for(const link of document.querySelectorAll<HTMLAnchorElement>('a.acb-brand')){if(link.dataset.tkWhiteLabel==='1')continue;link.dataset.tkWhiteLabel='1';link.classList.add('tk-brand');link.href='/rh-native/zh-cn/ai-comic';link.setAttribute('aria-label','TK STORY');link.replaceChildren();const mark=document.createElement('span'),word=document.createElement('span');mark.className='tk-brand__mark';mark.textContent='TK';word.className='tk-brand__word';word.textContent='STORY';link.append(mark,word)}}
function removeExternalBranding(){document.querySelectorAll('.acb-user-logo').forEach(node=>node.remove())}
const TEXT_REPLACEMENTS:[RegExp,string][]=[[/RunningHub\s*RH剧场/gi,'TK STORY'],[/RH\s*STORY/gi,'TK STORY'],[/RHSTORY/gi,'TK STORY'],[/RU\s*官方\s*Agent/gi,'TK 分镜助手'],[/RU\s*Agent/gi,'TK 分镜助手'],[/RU\s*官方/gi,'TK'],[/RHTV/gi,'会员'],[/RH\s*Enhanced/gi,'H3 Enhanced'],[/RunningHub/gi,'TK']];
function text(){const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node:Node|null;while(node=walker.nextNode()){const parent=(node as Text).parentElement;if(!parent||parent.closest('script,style,textarea,input,[contenteditable="true"]'))continue;const value=node.nodeValue||'';let next=value;for(const [pattern,replacement] of TEXT_REPLACEMENTS)next=next.replace(pattern,replacement);if(next!==value)node.nodeValue=next}}
function apply(){document.title='TK STORY · 视频创作';installStyle();brand();removeExternalBranding();text()}
export function installNativeWhiteLabel(){let queued=false;const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;apply()})};apply();new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true})}
