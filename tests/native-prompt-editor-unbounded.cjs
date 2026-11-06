const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {patchNativePromptLimit,patchNativePromptLocale}=await import('../scripts/patch-native-prompt-limit.mjs');
 const storyboard=fs.readFileSync('scripts/native-client/original/irriYVbL.js','utf8');
 const input=fs.readFileSync('public/rh-native/_nuxt/Bnzcj3JV.js','utf8');
 const patched=patchNativePromptLimit(storyboard,input);
 assert.equal((patched.storyboard.match(/"max-visible-length":0,/g)||[]).length,3);
 assert.equal(patched.storyboard.includes('"max-visible-length":5e3,'),false);
 assert.equal(patched.storyboard.includes('i<=0||i>5e3'),false);
 assert.match(patched.storyboard,/if\(i<=0\)return u\.warning\(Vs\("AiComic\.StoryboardPresetSaveBodyFirst"\)\)/);
 assert.match(patched.input,/e\.maxVisibleLength>0\?e\.maxVisibleLength:"∞"/);
 assert.match(patched.input,/if\(o<=0\)return/);
 assert.match(patched.input,/tt\.maxVisibleLength<=0\|\|/);
 const locale=patchNativePromptLocale(fs.readFileSync('public/rh-native/_nuxt/Bei08Apl.js','utf8'));
 assert.equal(locale.includes('请先保存非空且不超过5000字的镜头描述'),false);
 assert.match(locale,/请先保存非空的镜头描述/);
 console.log('PASS: native shot prompt editor and save-before-optimize flow disable every 5000-character gate.');
})().catch(error=>{console.error(error);process.exitCode=1});
