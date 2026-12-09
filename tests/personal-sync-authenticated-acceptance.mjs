import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {transport} from '../personal-sync-client.mjs';

// Manual only. Never use real accounts or put tokens in repository or CI logs.
// Dedicated disposable QA accounts must be empty before testing.
// Tombstones remain intentionally; do not reuse these accounts for personal data.
const env=process.env;
if(env.PERSONAL_QA_CONFIRM!=='DISPOSABLE_QA_ONLY') throw Error('Explicit disposable QA confirmation required');
const tokens=[env.PERSONAL_QA_TOKEN_A,env.PERSONAL_QA_TOKEN_B];
const expected=[env.PERSONAL_QA_OWNER_A,env.PERSONAL_QA_OWNER_B];
assert.ok(tokens.every(Boolean)&&expected.every(x=>/^[0-9a-f-]{36}$/i.test(x||'')));
assert.notEqual(expected[0],expected[1]);
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const api=html.match(/pairAPI="([^"]+)"/)?.[1],apiKey=html.match(/pairKey="([^"]+)"/)?.[1];
assert.equal(api,'https://zzqpzwwpevfwsotsqwyp.supabase.co');
assert.ok(apiKey?.startsWith('sb_publishable_'));
const base=transport({api,apiKey,valid:()=>true});
const clients=[];
for(let i=0;i<2;i++){
 const res=await fetch(api+'/auth/v1/user',{headers:{apikey:apiKey,Authorization:'Bearer '+tokens[i]},redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(res.status,200);
 const u=await res.json();
 assert.ok(u.id===expected[i]&&u.email_confirmed_at&&!u.is_anonymous,'Dedicated identity mismatch');
 assert.equal((await base.read(expected[i],tokens[i])).length,0,'QA account must be empty');
 const {generation}=await base.readGeneration(expected[i],tokens[i]);
 clients.push(transport({api,apiKey,valid:()=>true,generation}));
}
const ids=expected.map(()=> 'qa-'+randomUUID());
const row=(i,revision,payload)=>({user_id:expected[i],kind:'journal',record_id:ids[i],revision,payload});
const write=(i,revision,payload)=>clients[i].write(expected[i],tokens[i],{operation:revision===1?'insert':'update',expectedRevision:revision-1,row:row(i,revision,payload)});
try{
 for(let i=0;i<2;i++){
  await write(i,1,{id:ids[i],text:'Synthetic QA',at:1});
  assert.ok((await base.read(expected[i],tokens[i])).some(r=>r.record_id===ids[i]&&r.revision===1));
  assert.deepEqual(await base.read(expected[i],tokens[1-i]),[]);
  await write(i,2,{id:ids[i],text:'Synthetic QA updated',at:1});
  assert.ok((await base.read(expected[i],tokens[i])).some(r=>r.record_id===ids[i]&&r.payload?.text==='Synthetic QA updated'));
  await write(i,3,null);
  await assert.rejects(()=>write(i,4,{id:ids[i],text:'Forbidden resurrection',at:1}));
  assert.ok((await base.read(expected[i],tokens[i])).some(r=>r.record_id===ids[i]&&r.payload===null));
 }
 console.log('PASS dedicated authenticated REST create/read/update/tombstone/isolation');
}finally{
 // Best-effort cleanup only for this invocation's exact synthetic IDs.
 for(let i=0;i<2;i++){
  const found=(await base.read(expected[i],tokens[i])).find(r=>r.record_id===ids[i]&&r.kind==='journal');
  if(found&&found.payload!==null) await write(i,found.revision+1,null);
 }
}
