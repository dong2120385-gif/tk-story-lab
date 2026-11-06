import assert from 'node:assert/strict';
import {retrySceneRead} from '../scripts/patch-scene-read-retry.mjs';
let calls=0;const delays=[];const data={scenes:[{id:'scene1'}]};
assert.equal(await retrySceneRead(async()=>{if(++calls<3)throw Error('temporary');return data},()=>true,async ms=>delays.push(ms)),data);
assert.equal(calls,3);assert.deepEqual(delays,[500,1500]);
for(const status of [401,403,404]){calls=0;await assert.rejects(retrySceneRead(async()=>{calls++;throw {response:{status}}},()=>true,async()=>{}));assert.equal(calls,1)}
let current=true;calls=0;await assert.rejects(retrySceneRead(async()=>{calls++;throw Error('temporary')},()=>current,async()=>{current=false}));assert.equal(calls,1);
calls=0;await assert.rejects(retrySceneRead(async()=>{calls++;throw Error('persistent')},()=>true,async()=>{}),/persistent/);assert.equal(calls,3);
console.log('PASS: scene reads recover transient errors; retain real data; bound retries; do not retry denied access or old episode.');
