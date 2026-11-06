const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const source=path.join('public','rh-native','_nuxt'),hash=crypto.createHash('sha256');
for(const name of fs.readdirSync(source).sort()){hash.update(name);hash.update(fs.readFileSync(path.join(source,name)))}
const version='runtime-'+hash.digest('hex').slice(0,12),shell=fs.readFileSync(path.join('lib','native-shell-template.ts'),'utf8');
assert.ok(fs.existsSync(path.join('public','rh-native',version,'_nuxt')),`missing ${version}`);
assert.ok(shell.includes(`/rh-native/${version}/_nuxt/`),'shell must point to content-addressed native runtime');
assert.ok(shell.includes(`buildAssetsDir:\\"/${version}/_nuxt/`),'Nuxt dynamic imports must use the content-addressed runtime');
const stale=fs.readdirSync(path.join('public','rh-native')).filter(name=>/^runtime-[a-f0-9]{12}$/.test(name)&&name!==version);
assert.deepEqual(stale,[],'stale runtime directories must not remain deployable');
console.log(`PASS: native shell and dynamic imports use ${version}; patched bundles cannot be hidden by an older browser cache.`);
