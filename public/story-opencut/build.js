// Fixed existing OpenCut build. The Story adapter must fail closed on a different bundle.
import { patchStoryTextStyles } from './styles.js';
export const STORY_EDITOR_BUILD = Object.freeze({
    module: 'assets/index-CTfB2_56.js',
    stylesheet: 'assets/index-RYhyYsLZ.css',
    sha256: 'ee6d763f5212447286e76543d50a3f1d2d9edbd41762ddbcf6792713aaf4623e'
});

export function patchStoryEditor(source, moduleUrl) {
    source = patchStoryTextStyles(source);
    function replaceOnce(marker, value) {
        const index = source.indexOf(marker);
        if (index < 0 || source.indexOf(marker, index + marker.length) >= 0) throw new Error('Unsupported Story editor build');
        source = source.slice(0, index) + value + source.slice(index + marker.length);
    }
    const audioLabels = {
        en: { library: 'My Audio', upload: 'Upload audio' },
        ja: { library: 'マイオーディオ', upload: '音声をアップロード' },
        ko: { library: '내 오디오', upload: '오디오 업로드' },
        zh: { library: '我的音频', upload: '上传音频' }
    };
    const audioLabel = audioLabels[new URLSearchParams(window.location.search).get('lang')] || audioLabels.zh;
    replaceOnce('y.jsx(zf,{value:"upload",children:t("sounds.upload")})',
        `y.jsx(zf,{value:"upload",children:${JSON.stringify(audioLabel.library)}})`);
    replaceOnce('t("sounds.localUpload")', JSON.stringify(audioLabel.upload));
    replaceOnce('timelineViewState:e.timelineViewState', 'timelineViewState:e.timelineViewState,storyState:e.storyState');
    replaceOnce('timelineViewState:n.timelineViewState', 'timelineViewState:n.timelineViewState,storyState:n.storyState');
    replaceOnce('this.projectsAdapter.set(e.metadata.id,i)', 'this.projectsAdapter.set(e.metadata.id,structuredClone(i))');
    replaceOnce('console.error("Failed to save project:",e)', 'console.error("Failed to save project:",e);throw e');
    replaceOnce('console.warn("[ProjectManager] loadOrCreateProject: load failed, will create",i)', 'console.warn("[Story] Project restore failed");throw i');
    replaceOnce('console.warn("[ProjectManager] reloadFreshProject: delete failed",s)', 'console.warn("[Story] Project reset failed");throw s');
    // Keep the runtime mounted during reset. deleteProjects clears active, remounting wrappers mid-reset.
    // The fresh project overwrites its metadata; pending exports must survive until that write commits.
    replaceOnce('await this.deleteProjects({ids:[e]})', 'await Yt.deleteProjectMedia({projectId:e})');
    // The native fresh-project path never clears isLoading, so SaveManager otherwise skips every autosave.
    replaceOnce('this.isCurrentLoadEpoch(r)&&this.updateMetadata(s),s.metadata.id',
        'this.isCurrentLoadEpoch(r)&&(this.isLoading=!1,this.isInitialized=!0,this.updateMetadata(s)),s.metadata.id');
    replaceOnce('console.error("Failed to load media assets:",n)', 'console.error("Failed to load media assets:",n);throw n');
    replaceOnce('console.error("[EditorProvider] failed to load/create project",g)', 'console.error("[EditorProvider] failed to load/create project",g),window.__storyBootFailure?.()');
    replaceOnce('await Yt.saveProject({project:n}),this.active=n,this.updateMetadata(n)',
        'await Yt.saveProject({project:n}),this.active?.metadata.id===n.metadata.id&&(this.active={...this.active,scenes:this.editor.scenes.getScenes(),metadata:{...this.active.metadata,updatedAt:n.metadata.updatedAt}},this.updateMetadata(this.active))');

    const storageClass = source.indexOf('class sc{');
    const setStart = source.indexOf('async set(e,n){', storageClass);
    const setEnd = source.indexOf('async remove(e){', setStart);
    if (storageClass < 0 || setStart < 0 || setEnd < 0) throw new Error('Unsupported Story storage adapter');
    source = source.slice(0, setStart) + `async set(e,n){const db=await this.getDB(),tx=db.transaction([this.storeName],"readwrite");return new Promise((resolve,reject)=>{tx.oncomplete=()=>{db.close();resolve()},tx.onabort=()=>{db.close();reject(tx.error||new Error("Project storage aborted"))},tx.onerror=()=>reject(tx.error||new Error("Project storage failed"));tx.objectStore(this.storeName).put({id:e,...n})})}` + source.slice(setEnd);

    replaceOnce('const Hwe="opencut:flush-save";',
        'function StoryRuntimeBindings(){const editor=Pe();return b.useEffect(()=>window.__storyInstallEditor(editor,{storage:Yt,files:Kxe,defaults:Da,api:I0}),[editor]),null}const Hwe="opencut:flush-save";');
    replaceOnce('dwe(),lwe(),Swe(),Lwe(),$we(),null', 'dwe(),lwe(),Swe(),Lwe(),$we(),StoryRuntimeBindings(),null');
    replaceOnce('TA({type:Twe})', 'await window.__storyImportFinished(),TA({type:Twe})');
    replaceOnce('i=({laneId:u,trackType:d,laneTrackIds:h})=>{const m=h.get(u);',
        'i=({laneId:u,trackType:d,laneTrackIds:h})=>{if(u==="story-video-main"&&!h.has(u)){const main=t.timeline.getTracks().find(track=>track.type==="video"&&track.isMain&&track.elements.length===0);if(main){h.set(u,main.id);return main.id}}const m=h.get(u);');

    // A failed media decode must not be replaced with a fabricated-duration asset.
    const importStart = source.indexOf('async function jwe(');
    const importEnd = source.indexOf('function Owe(', importStart);
    if (importStart < 0 || importEnd < 0) throw new Error('Unsupported Story import adapter');
    source = source.slice(0, importStart) + `async function jwe(t,e){if(!t.url)throw new Error("Missing Story media URL");const r=zD(t.type),i=_we({name:t.name,url:t.url,index:e,fallbackType:t.type}),s=await bk({mediaType:r,url:t.url,name:i}),c=await jc({files:[s],skipFilmstrip:!0});if(!c[0]||r!=="image"&&!(Number.isFinite(c[0].duration)&&c[0].duration>0))throw new Error("Unable to decode Story media");return EA({item:t,mediaType:r,asset:{...c[0],type:r,name:i}})}` + source.slice(importEnd);
    replaceOnce('h>0?`时间线已导入（含 ${h} 段音频）`:"时间线已按快捷剪辑轨道导入"', 'window.__storyImportSuccess(h)');

    // Keep the existing secondary entry layout, replacing only canvas data views with scoped Story views.
    for (const [name, next, kind] of [['i0e', 'const s0e=', 'source'], ['o0e', 'function c0e(', 'history'], ['c0e', 'function l0e(', 'mine']]) {
        const start = source.indexOf(`function ${name}()`), end = source.indexOf(next, start);
        if (start < 0 || end < 0) throw new Error('Unsupported Story library adapter');
        source = source.slice(0, start) + `function ${name}(){return y.jsx(StoryLibrary,{kind:"${kind}"})}` + source.slice(end);
    }
    replaceOnce('function i0e()', 'const StoryLibrary=window.__storyCreateLibrary(b,qge);function i0e()');

    // Keep the native export dialog/controls, route only its final operation through the Story contract.
    const exportStart = source.indexOf('de=async({destination:Te})=>{');
    const exportEnd = source.indexOf('},Se=async()=>{', exportStart);
    if (exportStart < 0 || exportEnd < 0) throw new Error('Unsupported Story export adapter');
    source = source.slice(0, exportStart) + 'de=async({destination:Te})=>{if(!s||(!A&&!I))return;await window.__storyExportFromDialog({destination:Te,filename:h||s.metadata.name,options:{format:g,quality:x,fps:k,exportVideo:A,exportAudio:I,includeAudioInVideo:A&&E,audioFormat:_,addCoverToHead:A&&X,coverImage:Z,coverDurationSeconds:Da.coverDurationSeconds},done:()=>{r.project.clearExportState(),t(!1)}})' + source.slice(exportEnd);
    // Blob module execution otherwise breaks workers and lazy imports resolved against import.meta.url.
    return source.replace(/import\("(\.\/[^"\\]+)"\)/g, (_match, relative) => `import(${JSON.stringify(new URL(relative, moduleUrl).href)})`)
        .replaceAll('import.meta.url', JSON.stringify(moduleUrl));
}
