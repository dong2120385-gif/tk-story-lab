import './runtime.js?v=ee6d763f5212';
import { installStoryStyles } from './styles.js?v=ee6d763f5212';
import { STORY_EDITOR_BUILD, patchStoryEditor } from './build.js?v=ee6d763f5212';

const base = new URL('/story-opencut-assets/', location.origin);
const errorBox = document.getElementById('story-editor-error');
async function load() {
    installStoryStyles();
    const baseTag = document.createElement('base'); baseTag.href = base.href; document.head.prepend(baseTag);
    const stylesheet = document.createElement('link'); stylesheet.rel = 'stylesheet';
    const version = STORY_EDITOR_BUILD.sha256.slice(0, 12);
    stylesheet.href = new URL(`${STORY_EDITOR_BUILD.stylesheet}?v=${version}`, base).href; document.head.appendChild(stylesheet);
    const moduleUrl = new URL(`${STORY_EDITOR_BUILD.module}?v=${version}`, base).href;
    const response = await fetch(moduleUrl, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('Editor resource unavailable');
    const bytes = await response.arrayBuffer();
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    if (digest !== STORY_EDITOR_BUILD.sha256) throw new Error('Editor resource version does not match the Story adapter');
    const source = patchStoryEditor(new TextDecoder().decode(bytes), moduleUrl);
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
        const value = typeof input === 'string' ? input : input instanceof URL ? input.href : null;
        if (value && /^\/(effects|flags|countries\.json)(\/|\?|$)/.test(value)) return nativeFetch(new URL(value.slice(1), base), init);
        return nativeFetch(input, init);
    };
    const script = document.createElement('script'); script.type = 'module';
    script.src = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    script.onerror = () => window.__storyBootFailure();
    document.head.appendChild(script);
}
load().catch(error => {
    document.getElementById('root').style.display = 'none';
    errorBox.hidden = false; errorBox.textContent = error.message;
    window.__storyBootFailure();
});
