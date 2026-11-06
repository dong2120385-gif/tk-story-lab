const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(source,imports={}){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:n=>imports[n]});return mod.exports}
const c=load(fs.readFileSync('lib/official-story-contract.ts','utf8'));
const extra=load(fs.readFileSync('lib/native-additional-contract.ts','utf8'));
const p=load(fs.readFileSync('lib/native-transport-policy.ts','utf8'),{'./official-story-contract':c,'./native-additional-contract':extra});
for(const path of ['/aivideo/shot-videos/generate','/aivideo/shot-videos/generate/async','/aivideo/shot-videos/retake','/aivideo/scenes/rerun-videos/async'])assert.equal(p.nativeOperation(path,'POST'),'video-workflow',path);
assert.equal(p.nativeOperation('/aivideo/quick/run','POST'),'script-import');
for(const method of ['GET','PUT','DELETE'])assert.equal(p.nativeOperation('/aivideo/quick/run',method),'denied');
for(const path of ['/aivideo/shot-videos/episode-list','/aivideo/shot-videos/preview-prompt','/aivideo/episodes/script/snapshot','/aivideo/projects/create','/aivideo/assets/update','/aivideo/upload/file'])assert.equal(p.nativeOperation(path,'POST'),'official',path);
for(const path of ['/uc/changePassword','/api/billing/pay','https://evil.example/aivideo/projects/list','/aivideo/projects/list/../../uc/changePassword'])assert.equal(p.nativeOperation(path,'POST'),'denied');
assert.equal(p.nativeOperation('/aivideo/projects/create','DELETE'),'denied');
assert.equal(p.nativeOperation('/aivideo/agent/message','POST'),'agent-message');
assert.equal(p.nativeOperation('/aivideo/agent/message','GET'),'denied');
assert.equal(p.nativeOperation('/aivideo/agent/action/approve','POST'),'video-workflow');
for(const path of ['/api/area/price/calculate','/api/sku/detail']){assert.equal(p.nativeOperation(path,'POST'),'official');for(const method of ['GET','PUT','DELETE'])assert.equal(p.nativeOperation(path,method),'denied');}
console.log('PASS: script import is separate from video billing; video, account and arbitrary path boundaries remain enforced.');
