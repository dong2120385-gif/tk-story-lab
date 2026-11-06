const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/native-workflow-return-sync.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,AbortController,Number,Math,Error,encodeURIComponent});
const flush=()=>new Promise(setImmediate);
function harness(){let id=0,loads=0,calls=0,state={revision:'queued',count:1,pending:true};const timers=new Map(),events=new Map(),docEvents=new Map();const host={setTimeout(fn,delay){timers.set(++id,{fn,delay});return id},clearTimeout(i){timers.delete(i)},addEventListener(n,f){events.set(n,f)},removeEventListener(n){events.delete(n)}};const doc={hidden:false,addEventListener(n,f){docEvents.set(n,f)},removeEventListener(n){docEvents.delete(n)}};const stop=m.exports.watchWorkflowReturns('episode-1',()=>loads++,{host,document:doc,fetch:async(url,opts)=>{assert.match(url,/\?returns=episode-1$/);assert.equal(opts.cache,'no-store');assert.equal(opts.method,undefined);calls++;return{ok:true,json:async()=>({...state})}}});return{stop,timers,events,docEvents,doc,set state(v){state=v},get loads(){return loads},get calls(){return calls},async next(){const entry=[...timers.entries()].find(([,v])=>v.delay!==25000);assert.ok(entry);timers.delete(entry[0]);entry[1].fn();await flush()}}}
(async()=>{
 const transition=m.exports.shouldRefreshWorkflowReturn;
 assert.equal(transition('FAILED','DONE'),true,'late verified #91 must replace failure');
 assert.equal(transition('RUNNING','DONE'),true);
 assert.equal(transition('RUNNING','FAILED'),true);
 assert.equal(transition('DONE','DONE'),false);
 assert.equal(transition('FAILED','FAILED'),false);
 assert.equal(transition('DONE','FAILED'),false,'stale failure cannot replace capture');
 assert.equal(transition(undefined,'DONE'),false);
 const h=harness();await flush();assert.equal(h.loads,1);
 // Continue beyond the original 12 minute task polling lifetime.
 for(let i=0;i<150;i++)await h.next();assert.equal(h.loads,1);
 h.state={revision:'captured',count:1,pending:false};await h.next();assert.equal(h.loads,2);await h.next();assert.equal(h.loads,2);
 h.doc.hidden=true;const before=h.calls;await h.next();assert.equal(h.calls,before);h.doc.hidden=false;h.state={revision:'second-return',count:2,pending:false};h.docEvents.get('visibilitychange')();await flush();assert.equal(h.loads,3);
 h.stop();assert.equal(h.timers.size,0);assert.equal(h.events.size,0);assert.equal(h.docEvents.size,0);
 let finish,reloads=0;const host={setTimeout:()=>1,clearTimeout(){},addEventListener(){},removeEventListener(){}};const stop=m.exports.watchWorkflowReturns('old-episode',()=>reloads++,{host,document:{hidden:false,addEventListener(){},removeEventListener(){}},fetch:()=>new Promise(r=>finish=r)});stop();finish({ok:true,json:async()=>({revision:'late',count:1,pending:false})});await flush();assert.equal(reloads,0);
 console.log('PASS: persisted returns refresh after original poll timeout; unchanged results do not reload; hidden/focus recovery; unmount and stale episode cleanup; only read requests.');
})().catch(e=>{console.error(e);process.exitCode=1});
