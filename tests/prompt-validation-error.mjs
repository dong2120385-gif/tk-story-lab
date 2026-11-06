import ts from 'typescript';import fs from 'node:fs';import assert from 'node:assert/strict';
const code=ts.transpileModule(fs.readFileSync('lib/prompt-validation-error.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022}}).outputText;
const {isPromptValidationRejection:v,promptValidationDetails:d}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert(v('RunningHub /task/create（HTTP 200，业务码 422）：VALIDATE_PROMPT_ERROR'));
assert(v('TK /task/create（HTTP 200，业务码 422）：VALIDATE_PROMPT_ERROR'));
for(const s of ['VALIDATE_PROMPT_ERROR','The operation was aborted due to timeout','RunningHub /task/create（HTTP 500，业务码 422）：VALIDATE_PROMPT_ERROR','RunningHub /task/create（HTTP 200，业务码 423）：CREATE_MAX_TASKS_LIMIT'])assert(!v(s));
assert.deepEqual(d({data:{node_errors:{917:{class_type:'LoadImage',inputs:{secret:'never copy'},errors:[{type:'value_not_in_list',message:'Invalid image',extra_info:{token:'never copy'}}]}}}}),[{nodeId:'917',classType:'LoadImage',errors:[{type:'value_not_in_list',message:'Invalid image'}]}]);
assert.deepEqual(d({}),[]);console.log('PASS: exact validation rejection; timeouts stay unknown; filtered node error details.');
