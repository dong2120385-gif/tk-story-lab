
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),ts=require("typescript"),{createRequire}=require("node:module");
const root=process.argv[2]||".";
const requireProject=createRequire(require("node:path").resolve(root,"package.json"));
const modules={};
function load(name,extra={}){
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+"/"+name,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module,exports:module.exports,require:requireProject,console,setTimeout,clearTimeout,...extra},{filename:name});
 return module.exports;
}
let state=new Map();
const localStorage={getItem:k=>state.get(k)??null,setItem:(k,v)=>state.set(k,v),removeItem:k=>state.delete(k)};
const store=load("lib/story-store.ts",{localStorage,window:{},crypto:require("node:crypto").webcrypto});
assert.equal(store.loadProjects().length,0,"new account must start empty");
store.saveProjects([]);assert.equal(store.loadProjects().length,0,"deleting all projects must stay empty after reload");
const project={id:"p",title:"手动改名",summary:"",updatedAt:"刚刚",published:false,episodes:[{id:"e",title:"第一集",status:"剧本",source:"【剧名】原来的名字\n好再来39元海鲜自助烤肉 唐04",script:"",characters:[],scenes:[],props:[],shots:[],updatedAt:"刚刚"}]};
store.saveProjects([project]);assert.equal(store.loadProjects()[0].title,"手动改名","reload must preserve manually edited project title");
const current=[{...project,episodes:[{...project.episodes[0],script:"等待期间的新编辑",shots:[{id:"s",title:"镜头1",prompt:"新提示词",duration:10,status:"生成中",taskId:"new-task"}]}]}];
const ignored=store.patchShotTask(current,"p","e","s","old-task",{status:"已完成",resultUrl:"old.mp4"});
assert.equal(ignored[0].episodes[0].shots[0].resultUrl,undefined,"old task result must never overwrite a rerolled shot");
const completed=store.patchShotTask(current,"p","e","s","new-task",{status:"已完成",resultUrl:"new.mp4"});
assert.equal(completed[0].episodes[0].script,"等待期间的新编辑");
assert.equal(completed[0].episodes[0].shots[0].prompt,"新提示词");
assert.equal(completed[0].episodes[0].shots[0].resultUrl,"new.mp4");
const media=load("lib/project-media.ts");
project.episodes[0].shots=[{id:"s",title:"镜头1",prompt:"",duration:10,status:"已完成",resultUrl:"https://example.test/result.mp4"}];
project.episodes[0].assetImageUrls={"CHARACTER:阿青":"https://example.test/image.png"};
const archived=[{id:"a",type:"video",name:"已归档",createdAt:1,projectId:"p",episodeId:"e",shotId:"s",blobKey:"v"}];
const items=media.collectProjectMedia([project],archived);
assert.equal(items.length,2,"archived output and shot output must merge");
assert.equal(archived[0].url,undefined,"collector must not mutate the archive");
assert.equal(media.filterProjectMedia(items,"角色").length,1);
assert.equal(media.filterProjectMedia(items,"场景").length,0);
assert.equal(media.filterProjectMedia(items,"视频","已归档","p").length,1);
assert.equal(media.filterProjectMedia(items,"视频","","other").length,0);
const source=fs.readFileSync(root+"/app/studio/page.tsx","utf8");
const ast=ts.createSourceFile("studio.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let importer,duration;
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text==="importStoryboard")importer=node.getText(ast);if(ts.isFunctionDeclaration(node)&&node.name?.text==="importedShotDuration")duration=node.getText(ast);ts.forEachChild(node,visit)}visit(ast);
assert(importer&&duration);
let saved,message="",seq=0;
const episode={...project.episodes[0],shots:[]};
const context={module:{exports:{}},require:requireProject,File,ep:episode,newId:()=>String(++seq),importedShotAssets:()=>[],commit:(ep)=>saved=ep,setSelectedShot:()=>{},setShotModal:()=>{},setImportFiles:()=>{},setImportName:()=>{},goStage:()=>{},setSaved:v=>message=v,console};
context.exports=context.module.exports;
vm.runInNewContext(ts.transpileModule(duration+"\n"+importer+"\nmodule.exports={importStoryboard};",{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
(async()=>{
 const csv='镜头ID,镜头标题,提示词,时长\n1,镜头1,"雨夜，阿青走进门",10\n2,镜头2,"阿青：你好",12';
 await context.module.exports.importStoryboard([new File([csv],"part1.csv"),new File([csv],"part2.csv")]);
 assert(saved,"CSV import should produce a project: "+message);
 assert.equal(saved.shots.length,4,"matching shot IDs in different files must not drop content");
 assert.equal(new Set(saved.shots.map(s=>s.id)).size,4,"all imported shots must have unique IDs");
 assert.equal(saved.shots[0].prompt,"雨夜，阿青走进门","CSV quoted fields must retain Chinese text and punctuation");
 assert.equal(saved.shots[1].duration,12);
 console.log("PASS: empty project persistence, title preservation, media collection/filtering, CSV parsing and multi-file shot IDs.");
})().catch(error=>{console.error(error);process.exitCode=1});


