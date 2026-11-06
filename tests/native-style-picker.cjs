const fs=require('node:fs');
const assert=require('node:assert/strict');

const roots=['public/rh-native/_nuxt',...fs.readdirSync('public/rh-native').filter(name=>/^runtime-[a-f0-9]{12}$/.test(name)).map(name=>`public/rh-native/${name}/_nuxt`)];
for(const root of roots){
  const source=fs.readFileSync(`${root}/CWcWQzRb.js`,'utf8');
  const instant=source.indexOf('async function me(e,t){if(n.instantSelect)');
  const guarded=source.indexOf('if(!Se.value&&!n.confirmLoading&&ct.value)',instant);
  assert.ok(instant>=0,`${root}: instant style selection has its own branch`);
  assert.ok(guarded>instant,`${root}: full settings guard runs only after instant selection`);
  assert.equal(source.includes('disabled:!e.instantSelect&&(Se.value||e.confirmLoading||!ct.value)'),true,`${root}: preset cards remain clickable in instant mode`);
  assert.equal(source.includes('"is-disabled":!e.instantSelect&&(Se.value||e.confirmLoading||!ct.value)'),true,`${root}: custom cards remain clickable in instant mode`);
  assert.equal(source.includes('Se.value||e.confirmLoading||!e.instantSelect&&!ct.value'),false,`${root}: stale instant-mode lock is removed`);
  assert.equal(source.includes('const e={projectId:n.projectId,stylePresetId:Ce.value};"style-only"!==a&&Object.assign(e,'),true,`${root}: style-only changes omit unrelated model ids`);
  assert.equal(source.includes('saveAssetPreference({projectId:n.projectId,stylePresetId:Ce.value,characterAppId:'),false,`${root}: style selection no longer resubmits stale model ids`);
}
console.log('PASS: instant style selection writes back and closes without stale loading/confirmation locks.');
