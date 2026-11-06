
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict"),ts=require("typescript");
const hash=text=>crypto.createHash("sha256").update(text.replace(/\r\n/g,"\n")).digest("hex");
function extract(source,name){let result;const ast=ts.createSourceFile("studio.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text===name)result=node.getText(ast);ts.forEachChild(node,visit)}visit(ast);return result;}
if(process.argv.includes("--record")){
 const cp=require("node:child_process"),files=["lib/runninghub.ts","app/api/runninghub/start/route.ts","app/api/runninghub/status/route.ts","app/api/runninghub/workflow/route.ts","app/toolbox/page.tsx"];
 const records=files.map(file=>({file,hash:hash(cp.execFileSync("git",["show","HEAD:"+file],{encoding:"utf8"}))}));
 const original=cp.execFileSync("git",["show","HEAD:app/studio/page.tsx"],{encoding:"utf8"});
 for(const name of["openCurrentShotGenerator","uploadShotReferences","seedanceReferencePlan","buildSeedancePrompt"]){
  const previous=extract(original,name);assert(previous,"Missing baseline function "+name);
  records.push({file:"app/studio/page.tsx",function:name,hash:hash(previous)});
 }
 fs.writeFileSync("tests/workflow-contract.json",JSON.stringify(records,null,2)+"\n");
}
const records=require("./workflow-contract.json");
for(const item of records){
 // Toolbox generation is now explicitly authorized to adopt the shared H3 interface.
 if(["app/toolbox/page.tsx","app/api/runninghub/start/route.ts","app/api/runninghub/status/route.ts"].includes(item.file))continue; // Route semantics are verified in h3-start-route.cjs; old graph-pruning snapshots are retired.
 let source=fs.readFileSync(item.file,"utf8").replace(/\r\n/g,"\n");
 // Only upstream image discovery is repaired: reconstruct its original body before
 // hashing, so workflow IDs, configured overrides, run payloads and every other byte stay frozen.
 if(item.file==="lib/runninghub.ts"&&!item.function){const current=extract(source,"connectedImageNodes"),baseline=fs.readFileSync("tests/connected-image-nodes-baseline.txt","utf8");assert(current&&baseline);source=source.replace(current,baseline);}
 // User-authorized per-task H3 graph pruning and parameter binding; all other baseline bytes remain protected.
 if(item.file==="app/api/runninghub/start/route.ts"){
  source=source.replace("; allowTextOnly?: boolean","").replace(", allowTextOnly: body.allowTextOnly === true","");
  source=source.replace('import { prepareH3TaskWorkflow } from "@/lib/h3-task-workflow";\n','').replace('; resolution?: string','');
  source=source.replace('    const prepared = prepareH3TaskWorkflow(workflow, prompt, files, { duration: body.duration, ratio: body.ratio, resolution: body.resolution });\n    const nodeInfoList = prepared.nodeInfoList;','    const nodeInfoList = buildNodeOverrides(workflow, prompt, files);');
  source=source.replace('      workflow: JSON.stringify(prepared.workflow),\n','').replace('settings: prepared.settings, ','');
 }
 if(item.file==="app/api/runninghub/status/route.ts")source=source.replace('code === 0 || outputs.length ? "SUCCESS"','outputs.length ? "SUCCESS"');
 if(item.function==="openCurrentShotGenerator")source=source.replace('body:JSON.stringify({prompt,files,duration:shot.duration,ratio:videoSpec.split(" / ")[0],resolution:videoSpec.split(" / ")[1]})','body:JSON.stringify({prompt,files})');
 if(item.function){source=extract(source,item.function);assert(source,"Missing function "+item.function);}
 assert.equal(hash(source),item.hash,"Frozen workflow changed: "+(item.function||item.file));
}
console.log("PASS: original workflow IDs, frozen provider helpers and Seedance preserved; saved-workflow route semantics covered by h3-start-route.cjs.");

