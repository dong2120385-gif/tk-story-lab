
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),crypto=require("node:crypto"),ts=require("typescript");
function evaluate(source,context,filename){
 const module={exports:{}},sandbox={module,exports:module.exports,console,File,Blob,FormData,Request,Response,Headers,URL,URLSearchParams,Uint8Array,ArrayBuffer,TextEncoder,TextDecoder,setTimeout,clearTimeout,...context};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,sandbox,{filename});
 return {exports:module.exports,sandbox};
}
const localData=new Map(),blobs=new Map();
const localStorage={getItem:key=>localData.get(key)??null,setItem:(key,value)=>localData.set(key,value),removeItem:key=>localData.delete(key)};
const store=evaluate(fs.readFileSync("lib/story-store.ts","utf8"),{window:{},localStorage,crypto:crypto.webcrypto,require},"store").exports;
const source=fs.readFileSync("app/studio/page.tsx","utf8"),ast=ts.createSourceFile("studio.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),functions=new Map();
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name)functions.set(node.name.text,node.getText(ast));ts.forEachChild(node,visit)}visit(ast);
const names=["saveReference","finishReferenceUpload","attachFile","commit","syncStudio","assetImageFor","removeSavedReference","removeAssetReference","removeAsset"];
for(const name of names)assert(functions.has(name),"Missing "+name);
const clone=value=>JSON.parse(JSON.stringify(value));
const originalEpisode={id:"e",title:"第一集",status:"设定",source:"",script:"已经编辑的正文",characters:["阿青"],scenes:[],props:[],shots:[],updatedAt:"刚刚",referenceFiles:[{fileName:"old-model-file.png",mimeType:"image/png",name:"old.png",assetType:"CHARACTER",assetName:"阿青",downloadUrl:"https://example.test/old.png"}],assetImageUrls:{"CHARACTER:阿青":"https://example.test/old.png"}};
const original={id:"p",title:"Test reference persistence",summary:"",updatedAt:"刚刚",published:false,episodes:[originalEpisode]};
let serial=0;
function harness(projects,fetchImpl,remote){
 const projectState={current:projects},previews={},messages=[];
 const context={
  require,applyAssetDefinitionChanges:store.applyAssetDefinitionChanges,projectState,projects,p:projects[0],ep:projects[0].episodes[0],assetType:"角色",
  referenceSelections:{current:new Map()},attemptedReferenceUploads:{current:new Set()},
  newId:()=>"reference-"+(++serial),saveProjects:store.saveProjects,
  setProjects:()=>{},setSaved:text=>messages.push(text),setAssetPreviewUrls:fn=>Object.assign(previews,fn(previews)),
  assetPreviewUrls:previews,assetImages:{0:"https://example.test/old-from-server.png"},
  referenceBinding:r=>r.assetType&&r.assetName?{type:r.assetType,name:r.assetName}:undefined,
  assetPreviewKey:(type,name)=>type+":"+name,assetName:value=>value.split("｜")[0],
  saveAssetBlob:async(key,blob)=>blobs.set(key,blob),loadAssetBlob:async key=>blobs.get(key)||null,
  upsertAsset:()=>{},durableImagePreview:async file=>"data:image/png;base64,"+file.name,
  fetch:fetchImpl,callStory:()=>remote,mergeAssetDefinitions:(_remote,local)=>local,
  remoteEpisode:{current:null},setAssetImages:()=>{},goStage:()=>{},importedShotDuration:v=>v,promptDuration:(_p,d)=>d
 };
 const result=evaluate(names.map(name=>functions.get(name)).join("\n")+"\nmodule.exports={"+names.join(",")+"};",context,"studio-functions");
 return {...result.exports,context:result.sandbox,projectState,previews,messages};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const reply=(filename,version)=>Response.json({fileName:filename,stableUrl:"/api/assets?key=test&v="+version});
(async()=>{
 // The model upload has not replied yet: the reference and bytes must survive a refresh already.
 let resolveUpload;
 const h=harness([clone(original)],()=>new Promise(resolve=>resolveUpload=resolve));
 const file=new File(["replacement-one"],"new-one.png",{type:"image/png"});
 const uploading=h.attachFile(file,"阿青参考图",{assetType:"CHARACTER",assetName:"阿青"});
 await tick();
 const persisted=store.loadProjects()[0].episodes[0].referenceFiles[0];
 assert.equal(persisted.name,"new-one.png");assert.equal(persisted.uploadPending,true);
 assert.equal(await blobs.get(persisted.assetBlobKey).text(),"replacement-one");
 assert.equal(persisted.previewDataUrl,undefined,"inline preview must not be required after refresh");
 // A fresh page resumes the pending reference from durable bytes.
 const refreshed=harness(store.loadProjects(),async()=>reply("model-new.png","new"));
 assert.equal(refreshed.assetImageFor("CHARACTER","阿青",0),"","pending references must not display the old server image while restoring");
 await refreshed.finishReferenceUpload("p","e",persisted);
 let selected=store.loadProjects()[0].episodes[0].referenceFiles[0];
 assert.equal(selected.uploadPending,false);assert.equal(selected.downloadUrl,"/api/assets?key=test&v=new");
 resolveUpload(reply("model-new.png","new"));await uploading;
 // Out-of-order completions must retain the final user choice and its distinct original.
 const pending=[];
 const rapid=harness([clone(original)],()=>new Promise(resolve=>pending.push(resolve)));
 const first=rapid.attachFile(new File(["older-choice"],"older.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});await tick();
 const second=rapid.attachFile(new File(["last-choice"],"latest.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});await tick();
 assert.equal(pending.length,2);
 pending[1](reply("latest-model.png","latest"));await second;
 pending[0](reply("older-model.png","older"));await first;
 selected=store.loadProjects()[0].episodes[0].referenceFiles[0];
 assert.equal(selected.name,"latest.png");assert.equal(selected.fileName,"latest-model.png");
 assert.equal(await blobs.get(selected.assetBlobKey).text(),"last-choice");
 // A studio request that began with old state must merge into the current selection when it returns.
 let resolveStudio,resolveSlowUpload;
 const sync=harness([clone(original)],()=>new Promise(resolve=>resolveSlowUpload=resolve),new Promise(resolve=>resolveStudio=resolve));
 const syncing=sync.syncStudio("设定");
 const replacing=sync.attachFile(new File(["selected-during-sync"],"during-sync.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});await tick();
 resolveStudio({assets:{imageUrls:{"CHARACTER:阿青":"https://example.test/old-from-server.png"}},shots:[]});
 await syncing;
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].name,"during-sync.png");
 resolveSlowUpload(reply("during-model.png","during"));await replacing;
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].downloadUrl,"/api/assets?key=test&v=during");
 // Failed upload keeps the new choice, and a new page retries it.
 const failure=harness([clone(original)],async()=>Response.json({error:"Temporary upstream outage"},{status:502}));
 await failure.attachFile(new File(["offline-choice"],"offline.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});
 const failed=store.loadProjects()[0].episodes[0].referenceFiles[0];
 assert.equal(failed.name,"offline.png");assert.equal(failed.uploadPending,true);assert(failed.uploadError);
 const retry=harness(store.loadProjects(),async()=>reply("recovered-model.png","recovered"));
 await retry.finishReferenceUpload("p","e",failed);
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].uploadPending,false);
 // An older shared-project snapshot must not restore the old selected image.
 const local=store.loadProjects()[0],merged=store.mergeReferenceSelections(clone(original),local);
 assert.equal(merged.episodes[0].referenceFiles[0].name,"offline.png");
 const newer=clone(merged);newer.episodes[0].referenceFiles[0].selectedAt+=1000;newer.episodes[0].referenceFiles[0].name="remote-newest.png";
 assert.equal(store.mergeReferenceSelections(newer,local).episodes[0].referenceFiles[0].name,"remote-newest.png");
 // The library can retain more than nine settings; only generation has an image budget.
 const library=clone(original);library.episodes[0].referenceFiles=Array.from({length:12},(_,i)=>({fileName:"saved-"+i,mimeType:"image/png",name:"角色"+i,assetType:"CHARACTER",assetName:"角色"+i}));
 const largeLibrary=harness([library],async()=>reply("thirteenth-model.png","thirteen"));
 await largeLibrary.attachFile(new File(["thirteenth"],"thirteenth.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"第十三角色"});
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles.length,13);
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles.find(r=>r.assetName==="第十三角色").fileName,"thirteenth-model.png");
 // Deletion survives reload, stale shared snapshots, late upload completion, and permits replacement.
 let finishDeletedUpload;
 const deleting=harness([clone(original)],()=>new Promise(resolve=>finishDeletedUpload=resolve));
 const unfinished=deleting.attachFile(new File(["deleted-before-upload"],"deleted.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});await tick();
 deleting.removeAssetReference("CHARACTER","阿青");
 const deletion=store.loadProjects()[0];
 assert.equal(deletion.episodes[0].referenceFiles[0].deleted,true);
 finishDeletedUpload(reply("too-late-model.png","late"));await unfinished;
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].deleted,true);
 const deletedReload=harness(store.loadProjects(),async()=>reply("replacement.png","replacement"));
 assert.equal(deletedReload.assetImageFor("CHARACTER","阿青",0),"");
 const deletionMerged=store.mergeReferenceSelections(clone(original),store.loadProjects()[0]);
 assert.equal(deletionMerged.episodes[0].referenceFiles[0].deleted,true);
 assert.equal(deletionMerged.episodes[0].assetImageUrls["CHARACTER:阿青"],undefined);
 assert.equal(store.mergeReferenceSelections(deletionMerged,clone(original)).episodes[0].referenceFiles[0].deleted,true);
 await deletedReload.attachFile(new File(["after-delete"],"re-added.png",{type:"image/png"}),"ref",{assetType:"CHARACTER",assetName:"阿青"});
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].deleted,undefined);
 assert.equal(store.loadProjects()[0].episodes[0].referenceFiles[0].fileName,"replacement.png");
 // Removing the entire card clears definitions, prompts, voice and shot relations; empty cards are removable.
 const cardProject=clone(original),cardEpisode=cardProject.episodes[0];cardEpisode.characters.push("空白角色");cardEpisode.characterPrompts={"阿青":"prompt"};cardEpisode.voiceAssignments={"阿青":"voice"};cardEpisode.shots=[{id:"s",title:"镜头",prompt:"阿青出场",duration:10,status:"待生成",relatedAssets:[{type:"CHARACTER",name:"阿青",imageUrl:"https://example.test/old.png"}]}];
 const cards=harness([cardProject],async()=>reply("unused","unused"));cards.removeAsset("角色",0);
 const cardRemoved=store.loadProjects()[0],removedEpisode=cardRemoved.episodes[0];
 assert.deepEqual(Array.from(removedEpisode.characters),["空白角色"]);
 assert.equal(removedEpisode.characterPrompts["阿青"],undefined);assert.equal(removedEpisode.voiceAssignments["阿青"],undefined);assert.equal(removedEpisode.shots[0].relatedAssets.length,0);
 const restoredCard=store.mergeReferenceSelections(cardProject,cardRemoved).episodes[0];assert(!restoredCard.characters.includes("阿青"));
 const cleanLibrary=harness(store.loadProjects(),async()=>reply("unused","unused"));cleanLibrary.removeAsset("角色",0);assert.equal(store.loadProjects()[0].episodes[0].characters.length,0);
 const state=removedEpisode.assetDefinitionChanges["CHARACTER:阿青"];
 const reAdded=store.applyAssetDefinitionChanges({...restoredCard,characters:["阿青"],assetDefinitionChanges:{"CHARACTER:阿青":{deleted:false,at:state.at+1}}},removedEpisode.assetDefinitionChanges);assert.equal(reAdded.characters[0],"阿青");
 const stale=store.applyAssetDefinitionChanges(cardEpisode,removedEpisode.assetDefinitionChanges);assert(!stale.characters.includes("阿青"));
 // The real asset route serves separate immutable versions and disables stale mutable caching.
 const keyModule=evaluate(fs.readFileSync("lib/asset-key.ts","utf8"),{require},"asset-key").exports;
 const stored=evaluate(fs.readFileSync("lib/stored-image.ts","utf8"),{require:name=>name==="./asset-key"?keyModule:require(name)},"stored-image").exports;
 const objects=new Map();
 const bucket={
  async put(key,body,options){const bytes=Buffer.from(await new Response(body).arrayBuffer()),etag=crypto.createHash("md5").update(bytes).digest("hex");const object={etag,httpMetadata:options.httpMetadata,bytes};objects.set(key,object);return object},
  async get(key){const object=objects.get(key);return object?{...object,body:object.bytes}:null},
  async head(key){return objects.get(key)||null}
 };
 const route=evaluate(fs.readFileSync("app/api/assets/route.ts","utf8"),{require:name=>name==="cloudflare:workers"?{env:{BUCKET:bucket}}:name==="@/lib/stored-image"?stored:require(name)},"assets-route").exports;
 const firstStored=await stored.persistStoredImage(bucket,new File(["old-original"],"old.png",{type:"image/png"}),"p","e","CHARACTER","阿青");
 const secondStored=await stored.persistStoredImage(bucket,new File(["new-original"],"new.png",{type:"image/png"}),"p","e","CHARACTER","阿青");
 assert.notEqual(firstStored.stableUrl,secondStored.stableUrl);
 assert.equal(await(await route.GET(new Request("https://site.test"+firstStored.stableUrl))).text(),"old-original");
 const fresh=await route.GET(new Request("https://site.test"+secondStored.stableUrl));
 assert.equal(await fresh.text(),"new-original");assert.match(fresh.headers.get("Cache-Control"),/no-store/);
 const head=await route.HEAD(new Request("https://site.test/api/assets?key="+encodeURIComponent(secondStored.key)));
 assert.equal(head.headers.get("ETag"),'"'+secondStored.revision+'"');
 console.log("PASS: refresh during upload, reload recovery, out-of-order uploads, late studio sync, offline retry, shared snapshot merge, immutable image versions and cache headers.");
})().catch(error=>{console.error(error);process.exitCode=1});

