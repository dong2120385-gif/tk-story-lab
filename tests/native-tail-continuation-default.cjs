const fs = require('node:fs');
const assert = require('node:assert/strict');

const generated = fs.readFileSync('public/rh-native/_nuxt/ApiwckBS.js', 'utf8');
const patched = 'function ea(e,t){const o=t[0];return!o||o.shotIndex===e.shotIndex}';
const oldPerSceneReset = 'function ea(e,t){const o=Number(e.sceneIndex);for(const a of t)if(Number(a.sceneIndex)===o)return a.shotIndex===e.shotIndex;return!0}';

assert.ok(generated.includes(patched), 'only the first shot of the episode may default tail-frame continuation off');
assert.ok(!generated.includes(oldPerSceneReset), 'scene boundaries must not reset tail-frame continuation');
assert.ok(generated.includes('ea(e,Ro.value)?(bo.value=!1,Co.value=!1):(bo.value=!0,Co.value=!1)'), 'shot navigation must still apply the continuation default');

console.log('PASS: first episode shot remains user-controlled and every later shot defaults tail-frame continuation on.');
