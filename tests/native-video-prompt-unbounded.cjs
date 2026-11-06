const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,imports,globals={}){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>imports[name]||{},process:{env:{}},URL,Date,crypto:require('node:crypto').webcrypto,...globals});return mod.exports}
const enhancedModel=load('lib/rh-enhanced-model.ts',{}),catalog=load('lib/native-workflow-model.ts',{'./rh-enhanced-model':enhancedModel});
for(const option of catalog.nativeWorkflowModels([{id:'64'}]))assert.equal(JSON.parse(option.requestTemplate).find(field=>field.fieldKey==='prompt').maxLength,undefined);
const long='超长提示词'.repeat(25000),preview={appKey:'MINIMAX_H3',prompt:long,params:{imageUrls:[],audioUrls:[],videoUrls:[],duration:10,ratio:'16:9',resolution:'768p'}};
const nativeEnhanced=load('lib/native-enhanced-video.ts',{'./rh-enhanced-model':enhancedModel});assert.equal(nativeEnhanced.parseEnhancedPreview(preview,{appId:enhancedModel.RH_ENHANCED_MODEL_ID}).prompt,long);
const enhanced=load('lib/rh-enhanced-video.ts',{}),request=enhanced.rhEnhancedRequest({prompt:long,duration:10,ratio:'16:9',resolution:'768p'},'https://tk.example/callback');assert.equal(request.prompt,long);assert.equal(request.prompt.length,long.length);
console.log('PASS: H3G1 and H3 Enhanced expose no TK prompt character cap and preserve a 100k+ character prompt without truncation. No generation call.');
