const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,imports={}){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:name=>imports[name],URL,process:{env:{}}});return module.exports}
const parser=load('lib/native-h3-preview.ts'),{prepareH3ReferencePresentation:prepare}=load('lib/h3-reference-presentation.ts',{'./native-h3-preview':parser});
const graph=JSON.parse(fs.readFileSync('tests/h3-reference-topology.json','utf8')),before=JSON.stringify(graph);
const files=['real-tail','multiview-hero','multiview-villain'].map(name=>({fileName:name+'.png',mimeType:'image/png'}));
const result=prepare(graph,files,'Hero @image1 faces villain <Picture 2>. <d>[Chinese] 你们是什么人？</d>',true);
assert.equal(result.files[0].fileName,'real-tail.png');
assert.deepEqual(Array.from(result.sourceIndices),[0,1,2,0,1]);
assert.match(result.prompt,/Hero <Picture 2> faces villain <Picture 3>/);
assert.match(result.prompt,/<d>\[Chinese\] 你们是什么人？<\/d>/);
assert.match(result.prompt,/all panels describe the SAME individual/);
assert.match(result.prompt,/<Picture 4> repeats <Picture 1>/);
assert.equal(JSON.stringify(graph),before,'saved graph must not change');
const direct=prepare(graph,files,'subject_definitions:\n<Picture 1> is the true tail.\n<Subject 2> is the hero in <Picture 2>.\n<Subject 3> is the villain in <Picture 3>.\ndetailed_description:\n[Shot 1] Begin on <Picture 1>. <Subject 3> speaks.',true,undefined,true);
assert.match(direct.prompt,/<Subject 2> is the hero in <Picture 2>/);
assert.match(direct.prompt,/<Subject 3> is the villain in <Picture 3>/);
assert.match(direct.prompt,/Begin on <Picture 1>/);
assert.equal(direct.files[0].fileName,'real-tail.png');
assert.throws(()=>prepare(graph,files,'<Picture 4>',true,undefined,true),/未绑定/);
assert.throws(()=>prepare(graph,files,'<Picture 1>',false,undefined,true),/缺少真实/);
const rh=load('lib/runninghub.ts',{'./ru-agent-server':{}}),binding=load('lib/native-continuity-input.ts');
const overrides=rh.buildNodeOverrides(graph,result.prompt,result.files);
result.files.forEach((file,index)=>binding.assertNativeFirstReference(graph,overrides,file.fileName,index));
assert.equal(JSON.stringify(graph),before,'building and auditing actual overrides must not mutate the saved graph');
const nine=JSON.parse(before);
for(let i=5;i<9;i++){nine['108'].inputs['ref_images.ref_image_'+i]=['test-loader-'+i,0];nine['test-loader-'+i]={class_type:'LoadImage',inputs:{image:'saved-default.png'}}}
const six=Array.from({length:6},(_,i)=>({fileName:'selected-'+i+'.png',mimeType:'image/png'}));
const expanded=prepare(nine,six,'actor <Picture 5>',true),actual=rh.buildNodeOverrides(nine,expanded.prompt,expanded.files);
assert.deepEqual(Array.from(expanded.sourceIndices),[0,1,2,3,4,5,0,1,2]);
const scenePadded=prepare(nine,six,'actor <Picture 2>',true,4);
assert.deepEqual(Array.from(scenePadded.sourceIndices),[0,1,2,3,4,5,4,4,4]);
assert.equal(scenePadded.files.filter(f=>f===six[2]).length,1,'Biao reference is uploaded exactly once');
assert.equal(scenePadded.files[0],six[0],'true tail stays first');
const sceneOverrides=rh.buildNodeOverrides(nine,scenePadded.prompt,scenePadded.files);
scenePadded.files.forEach((file,index)=>binding.assertNativeFirstReference(nine,sceneOverrides,file.fileName,index));
assert.throws(()=>prepare(nine,six,'',true,99),/来源无效/);
expanded.files.forEach((file,index)=>binding.assertNativeFirstReference(nine,actual,file.fileName,index));
assert.equal(expanded.files.filter(file=>file===six[5]).length,1,'last character sheet must not be multiplied into spare slots');
assert.throws(()=>prepare(graph,files,'@image3',true),/未绑定/);
assert.throws(()=>prepare(graph,files,'<Picture 0>',false),/未绑定/);
assert.throws(()=>prepare(graph,[], '',true),/真实尾帧/);
const full=prepare(graph,Array.from({length:5},(_,i)=>({fileName:i+'.png'})),'',false);
assert.deepEqual(Array.from(full.sourceIndices),[0,1,2,3,4]);
assert.equal(prepare(graph,[],'saved inputs',false).prompt,'saved inputs');
const sixSection=`subject_definitions:
<Subject 1> is Tang Dong in <Picture 1>.
<Subject 2> is Biao Ge in <Picture 2>.
summary:
[reference generation] Tang Dong asks and Biao Ge answers.
retention_analysis:
<Subject 2> (appears in [Shot 2]): fully_preserved - same identity.
detailed_description:
Photorealistic live action.
[Shot 1] <Subject 1> listens.
[Shot 2] At 00:08.000, <Subject 2> says: <d>[Chinese] 钱都交商社了！</d>
overall_soundscape:
Rain.
non_diegetic_music:
No music.`;
const structured=prepare(graph,files,sixSection,true).prompt;
assert.ok(structured.startsWith('subject_definitions:'));
assert.match(structured,/<Picture 1> is the starting keyframe/);
assert.match(structured,/<Subject 1> is Tang Dong in <Picture 2>/);
assert.match(structured,/<Subject 2> is Biao Ge in <Picture 3>/);
assert.match(structured,/summary:\s*\[keyframe completion \+ reference generation\]/);
assert.match(structured,/retention_analysis:\s*<Picture 1>.*fully_preserved/);
assert.match(structured,/<Subject 2> says: <d>\[Chinese\] 钱都交商社了！<\/d>/);
assert.ok(structured.indexOf('REFERENCE INTERPRETATION')>structured.indexOf('detailed_description:'));
assert.ok(structured.indexOf('REFERENCE INTERPRETATION')<structured.indexOf('[Shot 1] <Subject 1> listens.'));
assert.equal(structured.split('non_diegetic_music:')[1].trim(),'No music.');
assert.equal(JSON.stringify(graph),before,'six-section compilation never changes the graph');
console.log('PASS: real tail stays first; multiview identities retained; padding balanced; aliases shifted once; dialogue intact; invalid bindings rejected; saved graph unchanged.');
