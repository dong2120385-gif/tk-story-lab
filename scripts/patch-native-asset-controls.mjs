// Keep the upstream handlers and confirmation dialogs; expose their controls.
export function patchNativeAssetControls(html){
 const style=`<style id="tk-asset-controls-style">
.asset-card__preview-actions{opacity:1!important;visibility:visible!important;pointer-events:auto!important;transform:none!important;left:12px!important;right:auto!important;top:12px!important;bottom:auto!important}
.asset-card__empty-delete-host{display:none!important}
.asset-card-character-toolbar{opacity:1!important;visibility:visible!important;pointer-events:auto!important}
[data-tk-hide-asset-delete]{display:none!important}
.tk-clear-picture{position:absolute;top:12px;right:12px;z-index:5;padding:8px 12px;border:1px solid #8e6262;border-radius:8px;color:#ffd7d7;background:rgba(35,24,24,.95);font:500 13px/1.3 system-ui,sans-serif;cursor:pointer}
.tk-clear-picture:disabled{opacity:.5;cursor:default}
#tk-restore-picture{padding:8px 12px;border:1px solid #62676a;border-radius:8px;color:#ddd;background:#242728;font:500 13px/1.3 system-ui,sans-serif;cursor:pointer}
.asset-card__preview-actions button[data-tk-action-label]{width:auto!important;min-width:34px!important;padding:7px 10px!important;gap:5px!important;display:inline-flex!important;align-items:center!important;background:rgba(25,28,29,.94)!important;border:1px solid #62676a!important;border-radius:8px!important;color:#fff!important}
button[data-tk-action-label]::after{content:attr(data-tk-action-label);font:500 12px/1.25 system-ui,sans-serif;white-space:nowrap}
.asset-card__add-action-btn{width:auto!important;min-width:130px!important;height:44px!important;padding:10px 15px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;border:1px solid #b7d846!important;color:#dcff00!important;background:#232c10!important;border-radius:9px!important}
.asset-card__add-action-btn::after{content:attr(aria-label);white-space:nowrap;font:600 14px/1.3 system-ui,sans-serif}
#tk-add-asset{padding:8px 14px;border:1px solid #a8be3f;border-radius:8px;background:#26300d;color:#dcff00;font:600 13px/1.3 system-ui,sans-serif;white-space:nowrap;cursor:pointer}
#tk-add-asset:disabled{opacity:.45;cursor:default}
</style>`;
 const script=`<script id="tk-asset-controls">(()=>{
function label(button,text){if(button.dataset.tkActionLabel!==text)button.dataset.tkActionLabel=text;if(button.getAttribute('aria-label')!==text)button.setAttribute('aria-label',text);if(button.title!==text)button.title=text;}
function imageUrl(card){const image=card.querySelector('img.asset-card__preview-img');if(!image)return '';const url=new URL(image.currentSrc||image.src,location.origin);if(url.search.startsWith('?imageMogr2'))url.search='';return url.href;}
async function pictureRequest(body){const response=await fetch('/api/runninghub/asset-picture',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error||'图片操作失败');return result;}
function update(){
 for(const card of document.querySelectorAll('.asset-card:not(.asset-card--add)')){
  const toolbar=card.querySelector('.asset-card-character-toolbar');
  if(toolbar){for(const button of toolbar.querySelectorAll('button')){if(button.getAttribute('aria-haspopup')==='menu'||button.classList.contains('asset-card-character-toolbar__btn--upload'))label(button,'添加/替换图片');else if(!button.classList.contains('asset-card-character-toolbar__btn--expand')&&!button.closest('.asset-card__more'))button.dataset.tkHideAssetDelete='1';}}
  for(const button of card.querySelectorAll('.asset-card__preview-actions button[aria-label="删除"]'))button.dataset.tkHideAssetDelete='1';
  const preview=card.querySelector('.asset-card__preview');let clear=card.querySelector('.tk-clear-picture');
  if(preview&&!clear){clear=document.createElement('button');clear.type='button';clear.className='tk-clear-picture';clear.textContent='清空图片';clear.title='仅清空当前图片，保留角色、场景、道具资料及本集关联，可撤销';clear.onclick=async event=>{event.preventDefault();event.stopPropagation();const url=imageUrl(card),parts=location.pathname.split('/'),episodeId=parts[parts.indexOf('episodes')+1];if(!url||!episodeId)return;if(!confirm('只清空当前图片，保留素材资料和本集关联。原图保留，可撤销。是否继续？'))return;clear.disabled=true;try{await pictureRequest({imageUrl:url,episodeId});localStorage.setItem('tk-last-picture-clear',JSON.stringify({imageUrl:url}));location.reload();}catch(error){alert(error.message);clear.disabled=false;}};preview.append(clear);}
  if(clear){const disabled=!imageUrl(card);if(clear.disabled!==disabled)clear.disabled=disabled;}
 }
 const source=document.querySelector('.asset-card--add button[aria-label]'),host=document.querySelector('.art-toolbar__left');
 let add=document.getElementById('tk-add-asset');
 if(!source||!host){if(add)add.remove();return;}
 if(!add){add=document.createElement('button');add.type='button';add.id='tk-add-asset';add.onclick=event=>{event.preventDefault();event.stopPropagation();document.querySelector('.asset-card--add button[aria-label]')?.click();};host.append(add);}
 const name='+ '+source.getAttribute('aria-label');if(add.textContent!==name)add.textContent=name;if(add.disabled!==source.disabled)add.disabled=source.disabled;
 let restore=document.getElementById('tk-restore-picture');const last=localStorage.getItem('tk-last-picture-clear');if(last&&!restore){restore=document.createElement('button');restore.type='button';restore.id='tk-restore-picture';restore.textContent='撤销上次清空';restore.onclick=async()=>{restore.disabled=true;try{await pictureRequest({...JSON.parse(localStorage.getItem('tk-last-picture-clear')||'{}'),action:'restore'});localStorage.removeItem('tk-last-picture-clear');location.reload();}catch(error){alert(error.message);restore.disabled=false;}};host.append(restore);}else if(!last&&restore)restore.remove();
}
let queued=false;const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;update();});};
function start(){update();new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();</script>`;
 return html.replace('</head>',style+script+'</head>');
}

