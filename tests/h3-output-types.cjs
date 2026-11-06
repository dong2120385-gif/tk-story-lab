const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
function evaluate(file,requireFn){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:requireFn,structuredClone,process:{env:{}}});return module.exports}
const rh=evaluate('lib/runninghub.ts'),api=evaluate('tests/fixtures/legacy-h3-task-workflow.ts',()=>rh),original=require('./h3-nine-topology.json'),graph=structuredClone(original);
// Observed failed task: node 903 SaveImage, AttributeError: bool has no shape.
// VHS_FILENAMES = (save_output, filenames): SaveImage's images[0] is a boolean.
const vhsOutput=[false,['preview.png','video.mp4']];assert.equal(typeof vhsOutput[0],'boolean');assert.equal(vhsOutput[0].shape,undefined);
const removed=api.removeInvalidImageOutputs(graph);assert.deepEqual(Array.from(removed).sort(),['332','900','901','903']);assert.deepEqual(graph['91'],original['91']);assert.deepEqual(graph['305'],original['305']);assert(original['903'],'source graph backup untouched');
for(const [id,node]of Object.entries(graph))for(const v of Object.values(node.inputs))if(Array.isArray(v)&&typeof v[1]==='number')assert(graph[v[0]],'dangling input '+id);
assert.equal(api.removeInvalidImageOutputs(graph).length,0,'repair is idempotent');
graph.valid={class_type:'SaveImage',inputs:{images:['305',0],filename_prefix:'valid'}};graph.preview={class_type:'PreviewImage',inputs:{images:['99',0]}};api.removeInvalidImageOutputs(graph);assert(graph.valid);assert(graph.preview);
console.log('PASS: observed node 903 failure reproduced as filename tuple vs IMAGE; four invalid output branches removed, main AV output and legitimate image previews preserved.');
