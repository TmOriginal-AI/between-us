import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {transport,sync} from '../personal-sync-client.mjs';
const e=process.env;
assert.equal(e.PERSONAL_QA_CONFIRM,'DISPOSABLE_QA_ONLY');
const [a,b]=[e.PERSONAL_QA_OWNER_A,e.PERSONAL_QA_OWNER_B], [ta,tb]=[e.PERSONAL_QA_TOKEN_A,e.PERSONAL_QA_TOKEN_B];
assert.equal(a,'1edc3511-f855-4bdb-8389-7771cd2f70c0');assert.equal(b,'7a823a2e-490f-421d-b1f4-016b9a07532e');assert.ok(ta&&tb);
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const api='https://zzqpzwwpevfwsotsqwyp.supabase.co',apiKey=html.match(/pairKey="([^"]+)"/)?.[1];
assert.ok(apiKey?.startsWith('sb_publishable_'));
const config={api,apiKey,valid:()=>true},base=transport(config);
for(const [owner,token] of [[a,ta],[b,tb]]){
 const rows=await base.read(owner,token);
 assert.ok(rows.every(r=>r.record_id.startsWith('qa-')&&r.payload===null),'Non-disposable data present');
}
const {generation}=await base.readGeneration(a,ta);
const remote=transport({...config,generation}),id='qa-'+randomUUID();
const row={user_id:a,kind:'journal',record_id:id,payload:{id,text:'QA recovery',at:1}};
const find=rows=>rows.find(r=>r.record_id===id);
function device(initial=[]){let state={owner:a,local:structuredClone(initial),base:[],conflicts:[]};return {get:()=>state,edit:fn=>{state=fn(structuredClone(state))},run:()=>sync({owner:a,token:ta,remote,valid:()=>true,readState:()=>state,replaceState:(old,next)=>{if(state!==old)return false;state=next;return true}})}}
const d1=device([row]),d2=device();
try{
 assert.equal(await d1.run(),'synced');
 assert.equal(await d2.run(),'synced');assert.equal(find(d2.get().local)?.payload?.text,'QA recovery');
 d1.edit(s=>({...s,local:s.local.map(r=>r.record_id===id?{...r,payload:{...r.payload,text:'QA updated'}}:r)}));
 assert.equal(await d1.run(),'synced');assert.equal(await d2.run(),'synced');assert.equal(find(d2.get().local)?.payload?.text,'QA updated');
 console.log('PASS independent client states synchronize via live REST');
 const url=api+'/rest/v1/between_us_personal_records';
 const headers={apikey:apiKey,Authorization:'Bearer '+tb,'Content-Type':'application/json',Prefer:'return=representation'};
 const request=(path,method,body)=>fetch(url+path,{method,headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 const target='?user_id=eq.'+a+'&kind=eq.journal&record_id=eq.'+id;
 const patch=await request(target,'PATCH',{payload:{id,text:'Forbidden',at:1},revision:3,generation});
 assert.ok([401,403].includes(patch.status)||(patch.ok&&Array.isArray(await patch.json())&&(await base.read(a,ta)).some(r=>r.record_id===id&&r.revision===2&&r.payload?.text==='QA updated')));
 const forbiddenId='qa-'+randomUUID();
 const insert=await request('','POST',{...row,record_id:forbiddenId,revision:1,generation});
 assert.ok([401,403].includes(insert.status),'Cross-owner insert must be denied');
 assert.equal(find(await base.read(a,ta))?.payload?.text,'QA updated');
 console.log('PASS cross-owner direct REST write denied');
 d2.edit(s=>({...s,local:s.local.map(r=>r.record_id===id?{...r,payload:{...r.payload,text:'Stale offline edit'}}:r)}));
 d1.edit(s=>({...s,local:s.local.map(r=>r.record_id===id?{...r,payload:null}:r)}));
 assert.equal(await d1.run(),'synced');assert.equal(await d2.run(),'conflict');
 assert.equal(find(await base.read(a,ta))?.payload,null);
 const fresh=device();assert.equal(await fresh.run(),'synced');assert.equal(find(fresh.get().local)?.payload,null);
 console.log('PASS stale offline edit cannot resurrect deleted data; fresh client restores tombstone');
}finally{
 const found=find(await base.read(a,ta));
 if(found&&found.payload!==null)await remote.write(a,ta,{operation:'update',expectedRevision:found.revision,row:{...found,revision:found.revision+1,payload:null}});
}
