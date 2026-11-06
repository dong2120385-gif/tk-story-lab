import { newStoryState, changeStoryState, bindStoryExport, rememberStoryExport, forgetStoryExport,
    supersedeUnconfirmedStoryExports, settleStoryExport } from './state.js';
import { createStoryLibrary } from './library.js';

const origin = window.location.origin;
const params = new URLSearchParams(window.location.search);
const projectKey = params.get('project') || '';
const mode = params.get('mode') || 'film';
const exportName = (params.get('exportName') || 'Story').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'Story';
const post = (type, data) => window.parent.postMessage({ type, data }, origin);
const isParent = event => event.origin === origin && event.source === window.parent;
const requests = new Map();

window.__storyBootFailure = () => post('story:boot-error', { error: 'Editor project could not be restored' });
const sourceScopeLabels = {
    en: { sourceScope: 'Asset scope', episodeAssets: 'This episode', projectAssets: 'Project characters / scenes / props', projectOther: 'Project other images' },
    zh: { sourceScope: '素材范围', episodeAssets: '本集素材', projectAssets: '项目角色／场景／道具', projectOther: '项目其他图片' },
    ja: { sourceScope: '素材の範囲', episodeAssets: 'このエピソード', projectAssets: 'プロジェクトのキャラクター／シーン／小道具', projectOther: 'プロジェクトのその他の画像' },
    ko: { sourceScope: '소재 범위', episodeAssets: '현재 에피소드', projectAssets: '프로젝트 캐릭터／장면／소품', projectOther: '프로젝트 기타 이미지' }
};
const importSuccessLabels = {
    zh: count => count ? `时间线已导入（含 ${count} 段音频）` : '时间线已按快捷剪辑轨道导入',
    en: count => count ? `Timeline imported (${count} audio clips)` : 'Timeline imported',
    ja: count => count ? `タイムラインをインポートしました（音声 ${count} 件）` : 'タイムラインをインポートしました',
    ko: count => count ? `타임라인을 가져왔습니다(오디오 ${count}개)` : '타임라인을 가져왔습니다'
};
window.__storyImportSuccess = count => (importSuccessLabels[params.get('lang')] || importSuccessLabels.zh)(Number(count) || 0);
window.__storyCreateLibrary = (React, MediaCard) => createStoryLibrary(React, MediaCard, libraryRequest,
    { ...(sourceScopeLabels[params.get('lang')] || sourceScopeLabels.zh),
    ...(params.get('lang') === 'en' ? { history: 'History', films: 'Episode films', back: 'Back', refresh: 'Refresh',
        empty: 'No available media', loading: 'Loading…', failed: 'Loading failed', retry: 'Retry', more: 'Load more' }
    : { history: '历史范围', films: '本集成片', back: '返回', refresh: '刷新', empty: '暂无可用素材',
        loading: '加载中…', failed: '加载失败', retry: '重试', more: '加载更多' }) });

function libraryRequest(path, body) {
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { requests.delete(requestId); reject(new Error('Story assets request timed out')); }, 30_000);
        requests.set(requestId, { resolve, reject, timeout });
        post('story:library-request', { requestId, path, body });
    });
}

window.addEventListener('message', event => {
    if (!isParent(event) || event.data?.type !== 'story:library-response') return;
    const data = event.data.data;
    const request = requests.get(data?.requestId);
    if (!request) return;
    clearTimeout(request.timeout); requests.delete(data.requestId);
    data.error ? request.reject(new Error(data.error)) : request.resolve(data.result);
});

window.__storyInstallEditor = (editor, helpers) => {
    let disposed = false;
    let phase = 'boot';
    let locked = false;
    let closeLock = null;
    let saveStatus = 'saved';
    let saveTail = Promise.resolve();
    let settlementTail = Promise.resolve();
    const failedMedia = new Map();
    const writes = new Set();
    const active = () => editor.project.getActiveOrNull();
    const hasTimeline = () => editor.scenes.getScenes().some(scene => scene.tracks?.some(track => track.elements?.length));
    const initial = active()?.storyState;
    if (initial && (initial.version !== 1 || typeof initial.snapshotId !== 'string' || !initial.pending)) {
        window.__storyBootFailure();
        return;
    }
    let state = initial?.version === 1 && typeof initial.snapshotId === 'string'
        ? { ...initial, pending: { ...(initial.pending || {}) } }
        : newStoryState(undefined, hasTimeline(), hasTimeline());
    let settings = JSON.stringify(active()?.settings || {});
    const update = next => { state = next; if (active()) active().storyState = state; };
    const report = nextStatus => {
        if (nextStatus) saveStatus = nextStatus;
        if (!disposed) post('story:state', { state, saveStatus, phase });
    };
    const nativeSave = editor.project.saveCurrentProject.bind(editor.project);
    const nativeReset = editor.project.reloadFreshProject.bind(editor.project);
    const nativeAdd = editor.media.addMediaAsset.bind(editor.media);
    const nativeStoreMedia = helpers.storage.saveMediaAsset.bind(helpers.storage);
    const nativeStoreProject = helpers.storage.saveProject.bind(helpers.storage);
    const nativeAutoSave = editor.save.saveNow.bind(editor.save);
    const nativePost = helpers.api.post.bind(helpers.api);
    const libraryPaths = new Set(['/canvas/getCanvasDetail', '/canvas/his/list', '/canvas/asset/user/group/list', '/canvas/asset/user/group/item/list']);
    helpers.api.post = (path, body, config) => libraryPaths.has(path) ? libraryRequest(path, body) : nativePost(path, body, config);

    function assertMedia() {
        const assets = new Map(editor.media.getAssets().map(asset => [asset.id, asset]));
        for (const scene of editor.scenes.getScenes()) for (const track of scene.tracks || []) for (const element of track.elements || []) {
            if (element.mediaId && (!assets.get(element.mediaId) || !(assets.get(element.mediaId).file instanceof Blob))) {
                throw new Error('Some project media could not be restored');
            }
        }
    }

    editor.media.addMediaAsset = args => {
        const promise = nativeAdd({ ...args, asset: { ...args.asset, ephemeral: false } });
        writes.add(promise);
        promise.then(() => writes.delete(promise), () => writes.delete(promise));
        return promise;
    };
    // Native import/drag commands write storage directly, bypassing MediaManager.addMediaAsset.
    helpers.storage.saveMediaAsset = args => {
        const promise = nativeStoreMedia({ ...args, mediaAsset: { ...args.mediaAsset, ephemeral: false } });
        writes.add(promise);
        promise.then(() => { writes.delete(promise); failedMedia.delete(args.mediaAsset.id); }, () => {
            writes.delete(promise); failedMedia.set(args.mediaAsset.id, args);
        });
        return promise;
    };
    helpers.storage.saveProject = args => nativeStoreProject({ ...args, project: args.project.metadata.id === projectKey
        ? { ...args.project, storyState: state } : args.project });
    editor.project.saveCurrentProject = () => {
        report('saving');
        const save = async () => {
            await Promise.all([...writes]);
            for (const [id, args] of failedMedia) {
                if (editor.media.getAssets().some(asset => asset.id === id)) await nativeStoreMedia(args);
                failedMedia.delete(id);
            }
            if (state.initialized) assertMedia();
            if (!active() || active().metadata.id !== projectKey) throw new Error('Editor project changed');
            active().storyState = state;
            const revision = state.snapshotId;
            await nativeSave();
            report(revision === state.snapshotId ? 'saved' : 'saving');
            return revision;
        };
        saveTail = saveTail.catch(() => {}).then(save);
        return saveTail.catch(error => { report('error'); throw error; });
    };
    editor.save.saveNow = () => nativeAutoSave().catch(() => report('error'));
    const save = () => editor.project.saveCurrentProject();

    editor.project.reloadFreshProject = async args => {
        phase = 'importing'; locked = true;
        const pending = state.pending;
        await saveTail;
        await Promise.all([...writes]);
        update({ ...newStoryState(), pending });
        // Persist reset intent and old registration metadata before removing replaceable media.
        await save();
        await nativeReset(args);
        settings = JSON.stringify(active()?.settings || {});
        await save();
    };
    window.__storyImportFinished = async () => {
        await Promise.all([...writes]);
        assertMedia();
        update({ ...state, initialized: true, dirty: false });
        await save();
        phase = 'ready'; locked = false; report();
    };

    const dirty = () => {
        // Locking user input must not hide a late async media insertion/change from revision tracking.
        if (phase === 'boot' || phase === 'importing') return;
        update(changeStoryState(state));
        report('saving');
        editor.save.markDirty({ force: true });
    };
    const subscriptions = [editor.timeline.subscribe(dirty), editor.scenes.subscribe(dirty), editor.project.subscribe(() => {
        const next = JSON.stringify(active()?.settings || {});
        if (next !== settings) { settings = next; dirty(); }
        if (phase === 'rendering') post('story:render-progress', { progress: editor.project.getExportState()?.progress || 0 });
    })];
    const keyboard = event => { if (locked && event.key !== 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); } };
    document.addEventListener('keydown', keyboard, true);

    function settle(context) {
        // Serialize state mutation and persistence so one failure cannot undo another success.
        settlementTail = settlementTail.catch(() => {}).then(() => persistSettlement(context));
        return settlementTail;
    }
    async function persistSettlement(context) {
        const previous = state;
        const result = settleStoryExport(state, context, projectKey);
        update(result.state);
        try { await save(); }
        catch (error) {
            // Restore only this settlement; a late edit or another export keeps its own state.
            const pending = { ...state.pending };
            if (previous.pending[context.exportRequestId] && !pending[context.exportRequestId]) {
                pending[context.exportRequestId] = previous.pending[context.exportRequestId];
            }
            update({ ...state, pending,
                dirty: result.current && state.snapshotId === context.exportSnapshotId ? previous.dirty : state.dirty,
                exportedSnapshotId: result.current && state.exportedSnapshotId === context.exportSnapshotId
                    ? previous.exportedSnapshotId : state.exportedSnapshotId });
            report('error');
            throw error;
        }
        return { current: result.current && state.snapshotId === context.exportSnapshotId, state, settled: result.settled };
    }
    function download(files) {
        for (const file of files) {
            const url = URL.createObjectURL(file);
            const anchor = document.createElement('a');
            anchor.href = url; anchor.download = file.name; anchor.rel = 'noopener';
            document.body.appendChild(anchor); anchor.click(); anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
    }

    async function render({ destination, options, done = () => {} }) {
        if (locked || phase !== 'ready' || !state.initialized) throw new Error('Editor is not ready');
        const target = destination === 'download' ? 'download' : 'story';
        const context = bindStoryExport(state, projectKey, target);
        locked = true; phase = 'rendering';
        post('story:export-started', { context });
        let handlePromise;
        const oneFile = Number(Boolean(options.exportVideo)) + Number(Boolean(options.exportAudio)) === 1;
        // Invoke the picker before the first await, while the click still has transient user activation.
        update(rememberStoryExport(target === 'story' ? supersedeUnconfirmedStoryExports(state, context) : state,
            context, { stage: 'rendering' }));
        try {
            if (target === 'download' && oneFile && typeof window.showSaveFilePicker === 'function') {
                const ext = options.exportVideo ? String(options.format || 'mp4') : String(options.audioFormat || 'wav');
                handlePromise = window.showSaveFilePicker({ suggestedName: `${exportName}.${ext}` });
            }
            const handle = handlePromise ? await handlePromise : null;
            await save();
            if (state.snapshotId !== context.exportSnapshotId) throw new Error('Project changed while preparing export; retry');
            const result = await editor.project.export({ options });
            if (result.cancelled) throw new DOMException('Export cancelled', 'AbortError');
            if (!result.success || !result.artifacts?.length) throw new Error(result.error || 'Export failed');
            const files = helpers.files({ artifacts: result.artifacts, baseFilename: exportName });
            if (!files.length || files.some(file => file.size <= 0)) throw new Error('Empty export');
            if (target === 'download') {
                if (handle) {
                    const writable = await handle.createWritable();
                    try { await writable.write(files[0]); await writable.close(); }
                    catch (error) { await writable.abort().catch(() => {}); throw error; }
                    const settled = await settle(context);
                    post('story:download-saved', { context, ...settled });
                } else {
                    update(rememberStoryExport(state, context, { stage: 'confirm-download', filenames: files.map(file => file.name) }));
                    await save();
                    // Multiple automatic downloads are blocked by Chrome. The host retains both
                    // artifacts and exposes a separate user-clicked download link for each file.
                    if (files.length === 1) download(files);
                    post('story:download-confirm', { context, filenames: files.map(file => file.name),
                        files: files.length > 1 ? files : undefined });
                }
            } else {
                update(rememberStoryExport(state, context, { stage: 'uploading' }));
                await save();
                post('story:export-ready', { context, files });
                phase = 'uploading';
            }
            done();
        } catch (error) {
            if (state.pending[context.exportRequestId]?.stage === 'rendering') {
                update(forgetStoryExport(state, context.exportRequestId));
            }
            post('story:export-error', { context, cancelled: error?.name === 'AbortError', error: 'Export or file save failed' });
            await save().catch(() => {});
        } finally {
            editor.project.clearExportState();
            if (phase !== 'uploading') { phase = 'ready'; locked = false; }
            report();
        }
    }
    window.__storyExportFromDialog = render;

    const handler = async event => {
        if (!isParent(event) || event.data?.type !== 'story:command') return;
        const { requestId, op, context, details } = event.data.data || {};
        try {
            if (context && (context.editorProjectKey !== projectKey || !state.pending[context.exportRequestId]
                || state.pending[context.exportRequestId].exportSnapshotId !== context.exportSnapshotId)) {
                throw new Error('Mismatched export context');
            }
            let result;
            if (op === 'state') result = { state, phase };
            else if (op === 'flush') {
                if (details?.lockCurrent) { closeLock = requestId; locked = true; phase = 'saving'; }
                const savedRevision = await save();
                if (savedRevision !== state.snapshotId) throw new Error('Project changed while saving; retry');
                result = { state };
            }
            else if (op === 'pending') {
                const previous = state.pending[context.exportRequestId];
                update(rememberStoryExport(state, context, details));
                try { await save(); }
                catch (error) {
                    const pending = { ...state.pending };
                    if (previous) pending[context.exportRequestId] = previous;
                    else delete pending[context.exportRequestId];
                    update({ ...state, pending }); report('error');
                    throw error;
                }
                result = { state };
            }
            else if (op === 'settle') {
                result = await settle(context);
                locked = Boolean(result.current && details?.lockCurrent);
                phase = locked ? 'uploading' : 'ready';
            }
            else if (op === 'lock') { locked = true; phase = 'uploading'; result = { state }; }
            else if (op === 'release') { closeLock = null; phase = 'ready'; locked = false; result = { state }; }
            else if (op === 'discard') { update(forgetStoryExport(state, context.exportRequestId)); await save(); result = { state }; }
            else if (op === 'cancel') { editor.project.cancelExport(); result = {}; }
            else if (op === 'render-shot' && mode === 'shot') {
                await render({ destination: 'story', options: { ...helpers.defaults, format: 'mp4',
                    fps: active()?.settings.fps || 30, exportVideo: true, exportAudio: false,
                    includeAudioInVideo: true, addCoverToHead: false } });
                result = { state };
            } else throw new Error('Unsupported Story command');
            post('story:response', { requestId, result });
        } catch {
            if (op === 'flush' && closeLock === requestId) { closeLock = null; locked = false; phase = 'ready'; }
            post('story:response', { requestId, error: 'Story project operation failed' });
        }
    };
    window.addEventListener('message', handler);
    update(state);
    try {
        if (state.initialized && (state.dirty || Object.values(state.pending).some(item => item.exportSnapshotId === state.snapshotId))) assertMedia();
        phase = 'ready'; report(); post('story:ready', { state });
    }
    catch { window.__storyBootFailure(); }
    return () => {
        disposed = true;
        subscriptions.forEach(unsubscribe => unsubscribe());
        document.removeEventListener('keydown', keyboard, true);
        window.removeEventListener('message', handler);
        requests.forEach(request => { clearTimeout(request.timeout); request.reject(new Error('Editor closed')); });
        requests.clear();
        editor.project.saveCurrentProject = nativeSave;
        editor.project.reloadFreshProject = nativeReset;
        editor.media.addMediaAsset = nativeAdd;
        editor.save.saveNow = nativeAutoSave;
        helpers.storage.saveMediaAsset = nativeStoreMedia;
        helpers.storage.saveProject = nativeStoreProject;
        helpers.api.post = nativePost;
    };
};
