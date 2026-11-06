const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,imports={}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,URL,Response,Headers,require:n=>imports[n]||{}});return m.exports}
const media=load('lib/site-media-origin.ts');
const submit=load('lib/native-workflow-submit.ts',{'./site-media-origin':media});
const origin='https://tkh3.dong2120385.chatgpt.site';
assert.equal(submit.nativeMediaUrl('https://rh-story-lab.dong2120385.chatgpt.site/api/runninghub/workflow-video/tk-workflow%3A1.mp4',origin).origin,origin);
assert.equal(submit.nativeMediaUrl('https://rh-manju-files.xiaoyaoyou.com/a.jpg',origin).hostname,'rh-manju-files.xiaoyaoyou.com');
assert.throws(()=>submit.nativeMediaUrl('https://unknown.chatgpt.site/api/runninghub/workflow-video/test.mp4',origin));
assert.throws(()=>submit.nativeMediaUrl('https://rh-story-lab.dong2120385.chatgpt.site/unrelated',origin));
console.log('PASS migrated original-media reads preserve the provider allowlist and reject unrelated hosts/paths');
