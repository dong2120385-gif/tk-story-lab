/** Pure local state rules shared by the Story bridge and its regression tests. */
export function newStoryState(snapshotId = crypto.randomUUID(), initialized = false, dirty = false) {
    return { version: 1, snapshotId, initialized, dirty, exportedSnapshotId: null, pending: {} };
}

export function changeStoryState(state, snapshotId = crypto.randomUUID()) {
    return { ...state, snapshotId, dirty: true };
}

export function bindStoryExport(state, editorProjectKey, destination, exportRequestId = crypto.randomUUID()) {
    if (!state.initialized) throw new Error('Editor import is not complete');
    return { editorProjectKey, exportSnapshotId: state.snapshotId, exportRequestId, destination, createdAt: Date.now() };
}

export function rememberStoryExport(state, context, details = {}) {
    return {
        ...state,
        pending: { ...state.pending, [context.exportRequestId]: { ...details, ...context } }
    };
}

export function forgetStoryExport(state, requestId) {
    const pending = { ...state.pending };
    delete pending[requestId];
    return { ...state, pending };
}

/** A deliberate re-export supersedes only unconfirmed upload attempts for the same Story snapshot. */
export function supersedeUnconfirmedStoryExports(state, context) {
    const pending = Object.fromEntries(Object.entries(state.pending).filter(([requestId, item]) => requestId === context.exportRequestId
        || item.editorProjectKey !== context.editorProjectKey || item.exportSnapshotId !== context.exportSnapshotId
        || item.destination !== 'story' || item.stage !== 'uploading'));
    return { ...state, pending };
}

/** A's successful retry may finish A, but must never settle or close the newer B. */
export function settleStoryExport(state, context, currentProjectKey) {
    const pending = state.pending[context.exportRequestId];
    if (!pending || pending.editorProjectKey !== context.editorProjectKey
        || pending.exportSnapshotId !== context.exportSnapshotId
        || pending.destination !== context.destination) {
        return { state, current: false, settled: false };
    }
    const current = currentProjectKey === context.editorProjectKey
        && state.snapshotId === context.exportSnapshotId;
    const next = forgetStoryExport(state, context.exportRequestId);
    if (current) {
        next.dirty = false;
        next.exportedSnapshotId = context.exportSnapshotId;
    }
    return { state: next, current, settled: true };
}
