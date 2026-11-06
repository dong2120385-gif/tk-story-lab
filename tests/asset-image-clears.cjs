const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const entries=new Map(),bucket={get:async key=>entries.has(key)?{json:async()=>JSON.parse(entries.get(key))}:null,put:async(key,value)=>entries.set(key,value),delete:async key=>entries.delete(key)};
const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/asset-image-clears.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,URL,TextEncoder,crypto:require('node:crypto').webcrypto,require:name=>{assert.equal(name,'cloudflare:workers');return {env:{BUCKET:bucket}}}});
const api=mod.exports;
(async()=>{
 const url='https://example.com/a.png',other='https://example.com/b.png';
 const asset={id:'11',name:'role',description:'keep',episodeIds:['22'],variants:[{id:'33',imageUrl:url,referenceImages:[]},{id:'44',imageUrl:other}]};
 const data=[asset,{id:'55',name:'another',variants:[{id:'66',imageUrl:url}]}];
 await api.clearAssetPicture({assetId:'11',variantId:'33',imageUrl:url,clearedAt:'now'});
 const result=await api.filterClearedAssetPictures('/aivideo/assets/list-by-episode',data);
 assert.equal(result.length,2);assert.equal(result[0].name,'role');assert.equal(result[0].description,'keep');assert.equal(result[0].episodeIds[0],'22');assert.equal(result[0].variants.length,2);assert.equal(result[0].variants[0].imageUrl,null);assert.equal(result[0].variants[1].imageUrl,other);assert.equal(result[1].variants[0].imageUrl,url);assert.equal(asset.variants[0].imageUrl,url);
 assert.equal((await api.filterClearedAssetPictures('/aivideo/assets/get',asset)).variants[0].imageUrl,null);
 assert.equal((await api.filterClearedAssetPictures('/aivideo/assets/variant/history',asset)).variants[0].imageUrl,url);
 const newAsset={...asset,variants:[{id:'33',imageUrl:other}]};assert.equal((await api.filterClearedAssetPictures('/aivideo/assets/get',newAsset)).variants[0].imageUrl,other);
 await api.restoreAssetPicture(url);assert.equal((await api.filterClearedAssetPictures('/aivideo/assets/get',asset)).variants[0].imageUrl,url);
 const {patchNativeAssetControls}=await import('../scripts/patch-native-asset-controls.mjs');const html=patchNativeAssetControls('<head></head>');const marker='<script id="tk-asset-controls">';const script=html.slice(html.indexOf(marker)+marker.length,html.indexOf('</script>'));new Function(script);
 console.log('PASS: clear only the selected image; preserve asset, relations, other images and history; replacement and undo work; generated UI script parses.');
})().catch(error=>{console.error(error);process.exitCode=1});
