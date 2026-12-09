import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const html=await readFile('index.html','utf8');
const gate=html.match(/const PERSONAL_SYNC_ENABLED=false;\nconst QA_PERSONAL_SYNC_OWNERS=[^\n]+\nfunction personalSyncEnabled\(\)\{[^\n]+\}/)?.[0];
assert.ok(gate);
const c=vm.createContext({accessGranted:false,activeUserId:null,personalVerifiedOwner:null});
vm.runInContext(gate,c);
const ids=['1edc3511-f855-4bdb-8389-7771cd2f70c0','7a823a2e-490f-421d-b1f4-016b9a07532e'];
for(const owner of [...ids,'ordinary-user',null]){
 for(const verified of [...ids,'ordinary-user',null]){
  for(const access of [true,false]){
   Object.assign(c,{activeUserId:owner,personalVerifiedOwner:verified,accessGranted:access});
   assert.equal(vm.runInContext('personalSyncEnabled()',c),access&&owner===verified&&ids.includes(owner));
  }
 }
}
assert.ok(html.includes('const PERSONAL_ERASE_ENABLED=false;'));
console.log('PASS QA-only activation, verified identity, guest and ordinary-user denial; erase remains disabled');
