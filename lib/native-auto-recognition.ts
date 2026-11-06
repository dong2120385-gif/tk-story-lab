const EDITOR_SELECTOR='.shot-mention-input__para[role="textbox"][contenteditable="true"]';
const HOST_SELECTOR='.shot-mention-input';
const BUTTON_SELECTOR='.shot-mention-input__reset-btn';
const DEBOUNCE_MS=900;

const timers=new WeakMap<HTMLElement,number>();
const lastRecognized=new WeakMap<HTMLElement,string>();
const composing=new WeakSet<HTMLElement>();

function promptValue(editor:HTMLElement){
 return (editor.innerText||editor.textContent||'').replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n').trim();
}

function recognitionButton(editor:HTMLElement){
 const host=editor.closest<HTMLElement>(HOST_SELECTOR);
 const button=host?.querySelector<HTMLButtonElement>(BUTTON_SELECTOR);
 return button?.textContent?.trim()==='智能识别'?button:null;
}

function enabled(button:HTMLButtonElement){
 return !button.disabled&&button.getAttribute('aria-disabled')!=='true'&&button.getClientRects().length>0;
}

function schedule(editor:HTMLElement){
 const previous=timers.get(editor);if(previous!==undefined)window.clearTimeout(previous);
 timers.set(editor,window.setTimeout(()=>{
  timers.delete(editor);
  if(!editor.isConnected||composing.has(editor))return;
  const value=promptValue(editor),button=recognitionButton(editor);
  if(!value||value===lastRecognized.get(editor)||!button||!enabled(button))return;
  lastRecognized.set(editor,value);
  button.click();
  window.dispatchEvent(new CustomEvent('tk-auto-recognition',{detail:{status:'triggered'}}));
 },DEBOUNCE_MS));
}

function editorFromEvent(event:Event){
 const target=event.target;
 return target instanceof HTMLElement?target.closest<HTMLElement>(EDITOR_SELECTOR):null;
}

export function installNativeAutoRecognition(){
 document.addEventListener('compositionstart',event=>{const editor=editorFromEvent(event);if(editor)composing.add(editor)},true);
 document.addEventListener('compositionend',event=>{const editor=editorFromEvent(event);if(editor){composing.delete(editor);schedule(editor)}},true);
 document.addEventListener('input',event=>{const editor=editorFromEvent(event);if(editor&&!composing.has(editor))schedule(editor)},true);
 document.addEventListener('change',event=>{const editor=editorFromEvent(event);if(editor)schedule(editor)},true);
}
