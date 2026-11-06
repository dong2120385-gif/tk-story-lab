const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');

function load(file, imports = {}, extra = {}) {
  const mod = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, {
    module: mod,
    exports: mod.exports,
    require: name => imports[name],
    URL,
    Request,
    Response,
    Headers,
    AbortSignal,
    ...extra,
  });
  return mod.exports;
}

(async () => {
  const calls = [];
  const memberCalls = [];
  const runninghub = load('lib/runninghub.ts', { './ru-agent-server': { ruMemberTaskJson: async (path, body, acceptedCodes) => { memberCalls.push({ path, body, acceptedCodes }); return { code: 0, data: { taskId: '2111000000000000000' } }; } } }, {
    process: { env: { RUNNINGHUB_CN_API_KEY: 'cn-fixture', RUNNINGHUB_API_KEY: 'international-fixture' } },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({ code: 0, data: { taskId: '2111000000000000000' } });
    },
  });
  assert.equal(runninghub.RUNNINGHUB_API_BASE, 'https://www.runninghub.cn');
  assert.equal(runninghub.RUNNINGHUB_WORKFLOW_ID, '2111873804908716033');
  await runninghub.runningHubJson('/task/openapi/create', { workflowId: runninghub.RUNNINGHUB_WORKFLOW_ID });
  assert.equal(new URL(calls[0].url).hostname, 'www.runninghub.cn');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer cn-fixture');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.apiKey, 'cn-fixture');
  assert.equal(body.workflowId, '2111873804908716033');
  await runninghub.runningHubMemberJson('/task/create', { workflowId: runninghub.RUNNINGHUB_WORKFLOW_ID, instanceType: 'plus' });
  assert.equal(memberCalls[0].path, '/task/create');
  const memberBody = memberCalls[0].body;
  assert.equal(memberBody.workflowId, '2111873804908716033');
  assert.equal(memberBody.instanceType, 'plus');
  assert.equal('apiKey' in memberBody, false);
  const memberTransport = fs.readFileSync('lib/ru-agent-server.ts', 'utf8');
  assert.match(memberTransport, /'promptContent'in body/);
  const submit = fs.readFileSync('lib/native-workflow-submit.ts','utf8');
  assert.match(submit,/workflowId:RUNNINGHUB_WORKFLOW_ID,promptContent,clientId,instanceType,webhookUrl/);
  const {h3MemberExecution}=load('lib/h3-member-execution.ts',{}, {structuredClone});
  const graph=require('./h3-nine-topology.json'),before=JSON.stringify(graph);
  const run=JSON.parse(h3MemberExecution(graph,[{nodeId:'83',fieldName:'text',fieldValue:'this shot'},{nodeId:'917',fieldName:'image',fieldValue:'shot-1.png'},{nodeId:'108',fieldName:'length',fieldValue:175}],'client'));
  assert.equal(run.client_id,'client');
  assert.equal(run.prompt['83'].inputs.text,'this shot');
  assert.equal(run.prompt['917'].inputs.image,'shot-1.png');
  assert.equal(run.prompt['108'].inputs.length,175);
  assert.deepEqual(run.prompt['91'],graph['91']);
  assert.equal(JSON.stringify(graph),before);
  assert.deepEqual(Object.keys(run.prompt['108'].inputs).filter(k=>k.startsWith('ref_images.')),Array.from({length:9},(_,i)=>'ref_images.ref_image_'+i));
  for(const [id,node] of Object.entries(graph)){
    assert.deepEqual(Object.keys(run.prompt[id]).sort(),Object.keys(node).sort());
    for(const [field,value] of Object.entries(node.inputs||{})){
      if((id==='83'&&field==='text')||(id==='917'&&field==='image')||(id==='108'&&field==='length'))continue;
      assert.deepEqual(run.prompt[id].inputs[field],value,'preserve '+id+'.'+field);
    }
  }
  // Reordered JSON properties must not reconnect any saved graph edge/output.
  for(const id of ['91','332','900','901','903'])if(graph[id])assert.deepEqual(run.prompt[id],graph[id]);

  const enhanced = load('lib/rh-enhanced-model.ts', {}, { process: { env: {} } });
  const models = load('lib/native-workflow-model.ts', { './rh-enhanced-model': enhanced }, { process: { env: {} } });
  assert.equal(models.nativeWorkflowModels([{ id: '64' }])[0].name, 'H3G1');
  console.log('PASS: H3G1 member execution carries shot inputs in promptContent.prompt; original graph and #91 preserved.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
