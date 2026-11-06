const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const parser=require('next/dist/compiled/babel/parser.js');
const source=fs.readFileSync('public/rh-native/_nuxt/DuUbyZrU.js','utf8'),ast=parser.parse(source,{sourceType:'module'});
let target;for(const node of ast.program.body)if(node.type==='VariableDeclaration')for(const declaration of node.declarations)if(declaration.id.name==='M')target=declaration.init;
assert.ok(target,'Pinned price composable changed');
const useQuote=vm.runInNewContext('('+source.slice(target.start,target.end)+')',{l:value=>({value}),o:fn=>({get value(){return fn()}}),u:()=>{},v:model=>model?.skuId,S:()=>[],b:v=>v,a:v=>v,s:()=> 'REAL_QUOTE',C:()=>'',clearTimeout,setTimeout});
(async()=>{
 let finish,calls=0;const model={value:{id:'normal',skuId:'real-sku'}},ref={value:10};
 const quote=useQuote({model,durationSec:ref,resolution:ref,ratio:ref,priceCalculate:async()=>{calls++;return new Promise(resolve=>finish=resolve)}});
 const old=quote.estimate();assert.equal(calls,1);
 model.value={id:'tk-minimax-h3-rh-enhanced-cn',apiType:'TK_RH_ENHANCED_CN',skuId:null};await quote.estimate();assert.equal(quote.label.value,'按国内模型 API 实际计费');assert.equal(calls,1);assert.equal(quote.loading.value,false);
 finish({discountPrice:null,totalPrice:99,currency:'CNY'});await old;assert.equal(quote.label.value,'按国内模型 API 实际计费');assert.equal(quote.priceInfo.value,null);
 model.value={id:'64',tkWorkflow:true};await quote.estimate();assert.equal(quote.label.value,'按实际工作流计费');assert.equal(calls,1);
 console.log('PASS: domestic channel and saved workflow never request an unrelated SKU quote; billing basis is explicit; late official quotes cannot overwrite a new model selection.');
})().catch(error=>{console.error(error);process.exitCode=1});
