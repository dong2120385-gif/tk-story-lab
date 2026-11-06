const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const storage=new Map(),localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
function load(file){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,localStorage});return module.exports}
const api=load('lib/asset-trash.ts'),media=load('lib/project-media.ts');
const project={id:'p',title:'P',episodes:[{id:'e',title:'E',shots:[{id:'s',title:'S',taskId:'t1',resultUrl:'https://test/one.mp4'}]}]},archived=[{id:'a',type:'video',name:'Video',projectId:'p',episodeId:'e',shotId:'s',taskId:'t1',blobKey:'video-slot',url:'https://test/one.mp4',createdAt:1}];
const original=JSON.stringify({project,archived}),items=media.collectProjectMedia([project],archived);
api.trashLibraryAsset(items[0]);assert.equal(api.visibleLibraryAssets(items,api.loadAssetTrash()).length,0);
const reloaded=load('lib/asset-trash.ts');assert.equal(reloaded.visibleLibraryAssets(media.collectProjectMedia([project],archived),reloaded.loadAssetTrash()).length,0,'derived project media must not resurrect');
assert.equal(JSON.stringify({project,archived}),original,'source files and project bindings preserved');
const newer={...items[0],taskId:'t2',url:'https://test/two.mp4',createdAt:2};assert.equal(api.visibleLibraryAssets([newer],api.loadAssetTrash()).length,1,'new render in reused blob/ID slot must stay visible');
const other={...items[0],projectId:'other'};assert.equal(api.visibleLibraryAssets([other],api.loadAssetTrash()).length,1);
api.trashLibraryAsset(items[0]);assert.equal(api.loadAssetTrash().length,1);api.restoreLibraryAsset(items[0]);assert.equal(api.visibleLibraryAssets(items,api.loadAssetTrash()).length,1);
for(const type of ['image','video']){const local={id:'local-'+type,type,name:type,blobKey:'local-'+type,createdAt:1};api.trashLibraryAsset(local);assert.equal(api.visibleLibraryAssets([local],api.loadAssetTrash()).length,0);api.restoreLibraryAsset(local);assert.equal(api.visibleLibraryAssets([local],api.loadAssetTrash()).length,1)}
console.log('PASS: deletion and reload, regenerated project listing suppression, restore, image/video/local-only items, independent projects and new rerenders.');
