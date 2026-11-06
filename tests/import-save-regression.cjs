
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),assert=require("node:assert/strict"),{createRequire}=require("node:module");
const root=path.resolve(process.argv[2]||"."),localRequire=createRequire(path.join(root,"package.json")),ts=localRequire("typescript");
function load(file,requireFn=localRequire,extra={}){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:requireFn,console,setTimeout,clearTimeout,TextDecoder,TextEncoder,Uint8Array,ArrayBuffer,Buffer,...extra},{filename:file});
 return module.exports;
}
(async()=>{
 const calls=[];
 const api=load("app/api/runninghub/story/route.ts",name=>{
  if(name==="next/server")return{NextResponse:{json:(body,options)=>({body,status:options?.status||200})}};
  if(name==="@/lib/runninghub-story")return{storyPost:async(endpoint,payload)=>{calls.push({endpoint,payload});return endpoint.endsWith("studio-data")?{assetsStatus:"DONE"}:{id:"snapshot"};}};
  return localRequire(name);
 });
 let result=await api.POST({json:async()=>({action:"confirm-script",episodeId:"e",content:"已经修改的剧本"})});
 assert.equal(result.status,200);
 assert.equal(calls[0].endpoint,"/aivideo/episodes/script/snapshot");
 assert.equal(calls[0].payload.content,"已经修改的剧本");
 assert.equal(calls[1].endpoint,"/aivideo/episodes/studio-data","snapshot must precede extraction state checks");
 const before=calls.length;
 result=await api.POST({json:async()=>({action:"save-script",episodeId:"e",content:" "})});
 assert.equal(result.status,400);assert.equal(calls.length,before);
 result=await api.POST({json:async()=>({action:"save-script",episodeId:"e",content:"新草稿"})});
 assert.equal(result.body.ok,true);
 const reader=load("lib/script-import.ts",name=>{
  if(name==="mammoth")return localRequire("mammoth/mammoth.browser");
  if(name==="pdfjs-dist")return localRequire("pdfjs-dist/legacy/build/pdf.mjs");
  if(name.endsWith("?url"))return{default:require("node:url").pathToFileURL(localRequire.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs")).href,__esModule:true};
  return localRequire(name);
 });
 const fixtures=path.resolve("tests/fixtures");
 const docx=await reader.readScriptFile(new File([fs.readFileSync(path.join(fixtures,"script.docx"))],"script.docx"));
 assert(docx.includes("阿青走进旧照相馆"));
 const pdf=await reader.readScriptFile(new File([fs.readFileSync(path.join(fixtures,"script.pdf"))],"script.pdf"));
 assert(pdf.includes("Alice enters the old photo studio"));
 const csv=await reader.readScriptFile(new File(["人物,对白\n阿青,有人吗"],"script.csv"));
 assert(csv.includes("阿青｜有人吗"));
 await assert.rejects(reader.readScriptFile(new File([""],"empty.txt")),/未识别/);
 await assert.rejects(reader.readScriptFile(new File([new Uint8Array(10*1024*1024+1)],"big.txt")),/10MB/);
 console.log("PASS: DOCX/PDF/CSV import, empty/oversize validation, and upstream script save before confirmation.");
})().catch(error=>{console.error(error);process.exitCode=1});

