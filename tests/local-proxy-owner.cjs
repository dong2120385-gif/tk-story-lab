const assert=require('assert'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
const source=ts.transpileModule(fs.readFileSync('lib/local-proxy-owner.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const load=token=>{const moduleObject={exports:{}};vm.runInNewContext(source,{module:moduleObject,exports:moduleObject.exports,process:{env:{TK_LOCAL_PROXY_TOKEN:token}},Headers,TextEncoder});return moduleObject.exports};
const token='a'.repeat(64),auth=load(token);
assert.equal(auth.localProxyOwner(new Headers()),false);
assert.equal(auth.localProxyOwner(new Headers({'x-tk-local-proxy-authorization':'Bearer '+token})),true);
assert.equal(auth.localProxyOwner(new Headers({'x-tk-local-proxy-authorization':'Bearer '+token.slice(1)})),false);
assert.equal(load('short').localProxyOwner(new Headers({'x-tk-local-proxy-authorization':'Bearer short'})),false);
console.log('PASS: local proxy owner authorization requires an exact high-entropy server secret and fails closed.');
