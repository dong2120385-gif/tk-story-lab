const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const source=fs.readFileSync('lib/legacy-native-migration.ts','utf8'),js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};vm.runInNewContext(js,{module:m,exports:m.exports,require});
assert.equal(m.exports.remoteProjectId({id:'official-211'}),'211');
assert.equal(m.exports.remoteEpisodeId({id:'official-ep-311'}),'311');
assert.equal(m.exports.nativeStudioPath({id:'official-211'},{id:'official-ep-311'}),'/rh-native/zh-cn/ai-comic/projects/211/episodes/311/studio?step=storyboard');
assert.equal(m.exports.nativeStudioPath({id:'official-2111446915609239553'},{id:'official-ep-2111446915609239554'}),'/rh-native/zh-cn/ai-comic/projects/2112923029311893505/episodes/2112923116834435074/studio?step=storyboard');
const payload=m.exports.migrationPayload([{id:'official-211',cover:'data:image/png;base64,abc'}]);
assert.equal(payload.projects[0].cover,undefined);
console.log('PASS: legacy projects map to native IDs and inline media is excluded from the migration backup.');
