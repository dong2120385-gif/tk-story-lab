// Reuse OpenCut's media cards, drag/drop and download cache; only data comes from Story APIs.
export function createStoryLibrary(React, MediaCard, request, labels) {
    const h = React.createElement;
    return function StoryLibrary({ kind }) {
        const [target, setTarget] = React.useState(kind === 'source' ? 'episode' : 'films');
        const [folder, setFolder] = React.useState(null);
        const [items, setItems] = React.useState([]);
        const [folders, setFolders] = React.useState([]);
        const [targets, setTargets] = React.useState([]);
        const [page, setPage] = React.useState(1);
        const [hasMore, setHasMore] = React.useState(false);
        const [busy, setBusy] = React.useState(false);
        const [error, setError] = React.useState(false);
        const failedRequest = React.useRef({ page: 1, replace: true });
        const epoch = React.useRef(0);
        const load = async (nextPage, replace) => {
            const current = ++epoch.current;
            setBusy(true); setError(false);
            try {
                const result = await request('story-media', { kind, target, folder, page: nextPage });
                if (current !== epoch.current) return;
                const merge = (previous, next) => [...new Map([...(replace ? [] : previous), ...next].map(item => [item.id, item])).values()];
                setItems(previous => merge(previous, result.items));
                setFolders(previous => merge(previous, result.folders || []));
                setTargets(result.targets || []); setHasMore(Boolean(result.hasMore)); setPage(nextPage);
            } catch { if (current === epoch.current) { failedRequest.current = { page: nextPage, replace }; setError(true); } }
            finally { if (current === epoch.current) setBusy(false); }
        };
        React.useEffect(() => {
            setItems([]); setFolders([]); setPage(1); setHasMore(false);
            failedRequest.current = { page: 1, replace: true };
            load(1, true);
            return () => { epoch.current += 1; };
        }, [kind, target, folder]);
        const button = (text, onClick, disabled = busy) => h('button', {
            type: 'button', disabled, onClick, className: 'rounded px-3 py-1 text-xs bg-white/10 hover:bg-white/15 disabled:opacity-40'
        }, text);
        return h('div', { className: 'flex h-full flex-col gap-2 p-2' },
            h('div', { className: 'flex shrink-0 gap-2' },
                kind === 'source' && h('select', { value: target, disabled: busy, onChange: e => { setFolder(null); setTarget(e.target.value); },
                    className: 'min-w-0 flex-1 rounded bg-black/30 p-1 text-xs', 'aria-label': labels.sourceScope },
                    h('option', { value: 'episode' }, labels.episodeAssets),
                    h('option', { value: 'project' }, labels.projectAssets),
                    h('option', { value: 'project-other' }, labels.projectOther)),
                kind === 'history' && h('select', { value: target, onChange: e => setTarget(e.target.value),
                    className: 'min-w-0 flex-1 rounded bg-black/30 p-1 text-xs', 'aria-label': labels.history },
                    h('option', { value: 'films' }, labels.films),
                    targets.map(item => h('option', { key: item.id, value: item.id }, item.name))),
                folder && button('← ' + labels.back, () => setFolder(null)),
                button(labels.refresh, () => load(1, true))),
            h('div', { className: 'panel-scroll' },
                h('div', { className: 'grid grid-cols-2 gap-2', style: { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' } },
                    folders.map(item => h('button', { key: item.id, type: 'button', disabled: busy, onClick: () => setFolder(item.id),
                        className: 'flex min-w-0 flex-col gap-1 rounded bg-white/5 p-1 text-xs text-left' },
                        item.thumbnail && h('img', { src: item.thumbnail, alt: '', loading: 'lazy', className: 'aspect-video w-full object-cover' }),
                        h('span', { className: 'truncate w-full' }, item.name))),
                    items.map(item => h(MediaCard, { key: item.id, item }))),
                !busy && !error && !items.length && !folders.length && h('p', { className: 'text-xs text-muted-foreground p-3' }, labels.empty),
                busy && h('p', { className: 'text-xs p-3' }, labels.loading),
                error && h('p', { className: 'text-xs p-3', role: 'alert' }, labels.failed, ' ', button(labels.retry, () => load(failedRequest.current.page, failedRequest.current.replace))),
                hasMore && button(labels.more, () => load(page + 1, false))));
    };
}
