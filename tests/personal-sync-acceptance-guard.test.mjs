import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./personal-sync-authenticated-acceptance.mjs',import.meta.url));
const env={...process.env};
for(const k of Object.keys(env))if(k.startsWith('PERSONAL_QA_'))delete env[k];
function rejects(extra,message){
 const r=spawnSync(process.execPath,[script],{env:{...env,...extra},encoding:'utf8',timeout:5000});
 assert.ifError(r.error);assert.equal(r.status,1);assert.match(r.stderr,message);
}
rejects({},/Explicit disposable QA confirmation required/);
rejects({PERSONAL_QA_CONFIRM:'DISPOSABLE_QA_ONLY'},/AssertionError/);
const id='00000000-0000-4000-8000-000000000001';
rejects({PERSONAL_QA_CONFIRM:'DISPOSABLE_QA_ONLY',PERSONAL_QA_TOKEN_A:'synthetic',PERSONAL_QA_TOKEN_B:'synthetic',PERSONAL_QA_OWNER_A:id,PERSONAL_QA_OWNER_B:id},/AssertionError/);
console.log('PASS manual acceptance fails closed without confirmation, credentials or distinct owners');
