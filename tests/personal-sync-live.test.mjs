import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transport} from '../personal-sync-client.mjs';
// Only the public client key is read from the app. No service-role credentials.
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const api=html.match(/pairAPI="([^"]+)"/)?.[1],apiKey=html.match(/pairKey="([^"]+)"/)?.[1];
assert.equal(api,'https://zzqpzwwpevfwsotsqwyp.supabase.co');
assert.ok(apiKey?.startsWith('sb_publishable_'));
const url=api+'/rest/v1/between_us_personal_records';
const target='00000000-0000-4000-8000-000000000000';
async function request(path,options={}){
 const r=await fetch(url+path,{...options,headers:{apikey:apiKey,'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(20000),redirect:'error',cache:'no-store'});
 return {status:r.status,body:await r.json()};
}
const query='?user_id=eq.'+target+'&select=record_id&limit=0';
const anonymous=await request(query);
assert.ok([401,403].includes(anonymous.status),'Anonymous request must be denied; status '+anonymous.status);
const invalid=await request(query,{headers:{Authorization:'Bearer deliberately-invalid-token'}});
assert.equal(invalid.status,401);
console.log('PASS personal live REST access boundary: anonymous and malformed session denied');
// Optional acceptance: run locally with two dedicated QA access tokens.
// Never inject secrets into a public push workflow or log response bodies.
if(process.env.PERSONAL_QA_TOKEN_A&&process.env.PERSONAL_QA_TOKEN_B){
 const tokens=[process.env.PERSONAL_QA_TOKEN_A,process.env.PERSONAL_QA_TOKEN_B];
 const owners=[];
 for(const token of tokens){
  const response=await fetch(api+'/auth/v1/user',{headers:{apikey:apiKey,Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'});
  assert.equal(response.status,200);const user=await response.json();
  assert.ok(user.id&&user.email_confirmed_at&&!user.is_anonymous);
  owners.push(user.id);
 }
 assert.notEqual(owners[0],owners[1]);
 const client=transport({api,apiKey,valid:()=>true});
 for(let i=0;i<2;i++){
  const rows=await client.read(owners[i],tokens[i]);
  assert.ok(rows.every(r=>r.user_id===owners[i]));
  assert.deepEqual(await client.read(owners[1-i],tokens[i]),[]);
 }
 console.log('PASS personal live authenticated read isolation');
}else console.log('INFO authenticated live test not executed: dedicated QA sessions not configured');

// Staged destructive RPC must remain inaccessible to unauthenticated clients.
const eraseUrl=api+'/rest/v1/rpc/between_us_erase_personal_generation';
for(const token of [null,'deliberately-invalid-token']){
 const response=await fetch(eraseUrl,{method:'POST',headers:{apikey:apiKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({expected_generation:1,confirmed:false}),signal:AbortSignal.timeout(20000),redirect:'error',cache:'no-store'});
 assert.ok([401,403,404].includes(response.status),'Staged erase RPC must deny unauthenticated request: '+response.status);
}
console.log('PASS staged erase live REST boundary: anonymous and malformed session denied');
