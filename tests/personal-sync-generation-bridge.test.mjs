import assert from 'node:assert/strict';
import {createPersonalBridge} from '../personal-sync-bridge.mjs';
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
const defaults={journal:[],commitments:[],sessions:[],checkins:[],tasks:{}};
const legacyKey='between-us-local-v1:a',key=legacyKey+':sync-v2';
let generation=1,writes=0,recordReads=0;
const fetcher=async(url,opts)=>{
 if(url.includes('personal_generations'))return {ok:true,json:async()=>[{user_id:'a',generation}]};
 if(opts.method==='GET'){recordReads++;return {ok:true,json:async()=>[]}}
 writes++;const body=JSON.parse(opts.body);
 assert.equal(body.generation,generation);return {ok:true,json:async()=>[body]};
};
const bridge=createPersonalBridge({storage,legacyKey,defaults,api:'https://example.invalid',apiKey:'mock',valid:()=>true,fetcher,requireGeneration:true});
const local={...defaults,journal:[{id:'j',text:'synthetic',prompt:'test',at:1}]};
bridge.stage('a',local);
assert.equal(await bridge.run('a','mock'),'review');assert.equal(writes,0);assert.equal(recordReads,0);
map.delete(key);bridge.stage('a',defaults);
assert.equal(await bridge.run('a','mock'),'synced');assert.equal(bridge.read().generationBinding.generation,1);
bridge.stage('a',local);generation=2;
assert.equal(await bridge.run('a','mock'),'blocked');assert.equal(writes,0);assert.equal(recordReads,1);
assert.equal(bridge.read().state.local[0].payload.text,'synthetic');
assert.equal(bridge.read().generationBinding.generation,1);
console.log('PASS personal generation bridge: initial review, persisted binding, stale-device block and local data preservation');

map.delete(key);generation=1;bridge.stage('a',local);
const review=await bridge.reviewInitial('a','mock');
assert.equal(review.count,1);
await assert.rejects(bridge.approveInitial('a','mock',review,false),/Explicit/);
assert.equal(writes,0);
generation=2;
await assert.rejects(bridge.approveInitial('a','mock',review,true),/unavailable/);
generation=1;
bridge.stage('a',{...local,journal:[{...local.journal[0],text:'changed'}]});
await assert.rejects(bridge.approveInitial('a','mock',review,true),/Review changed/);
const revised=await bridge.reviewInitial('a','mock');
assert.equal(await bridge.approveInitial('a','mock',revised,true),'approved');
assert.equal(writes,0);
assert.equal(await bridge.run('a','mock'),'synced');
assert.equal(writes,1);
assert.equal(bridge.read().generationBinding.generation,1);
console.log('PASS explicit initial import approval: snapshot binding, stale generation denial and no upload before approval');

// Fresh-device defaults are not user edits. Existing cloud preferences must
// restore without a spurious conflict; saved local preferences still conflict.
for(const serverGeneration of [1,2]){
 const freshDefaults={journal:[],commitments:[],sessions:[],checkins:[],tasks:{},name:'',mode:'personal'};
 const owner='fresh-qa',legacyKey='between-us-local-v1:'+owner;
 const cloud=[
  {user_id:owner,kind:'preferences',record_id:'name',payload:{value:'Cloud nickname'},revision:3,generation:serverGeneration},
  {user_id:owner,kind:'preferences',record_id:'mode',payload:{value:'personal'},revision:1,generation:serverGeneration}
 ];
 let requestsToWrite=0;
 function fixture(saved){
  const map=new Map();if(saved)map.set(legacyKey,JSON.stringify(freshDefaults));
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const fetcher=async(url,opts)=>{
   if(url.includes('personal_generations'))return {ok:true,json:async()=>[{user_id:owner,generation:serverGeneration}]};
   if(opts.method==='GET')return {ok:true,json:async()=>structuredClone(cloud)};
   requestsToWrite++;throw Error('Unexpected cloud write');
  };
  return createPersonalBridge({storage,legacyKey,defaults:freshDefaults,api:'https://example.invalid',apiKey:'mock',valid:()=>true,fetcher,requireGeneration:true});
 }
 const fresh=fixture(false);
 fresh.stage(owner,freshDefaults);
 assert.equal(fresh.read().state.local.length,0);
 assert.equal(await fresh.run(owner,'mock'),'synced');
 assert.equal(fresh.read().state.conflicts.length,0);
 assert.equal(fresh.apply(owner).name,'Cloud nickname');
 assert.equal(requestsToWrite,0);
 // An explicitly saved blank preference cannot be silently discarded.
 const savedBlank=fixture(true);
 savedBlank.stage(owner,freshDefaults);
 assert.ok(savedBlank.read().state.local.some(r=>r.record_id==='name'&&r.payload.value===''));
 assert.equal(await savedBlank.run(owner,'mock'),'review');
 if(serverGeneration===1){
  const review=await savedBlank.reviewInitial(owner,'mock');
  await savedBlank.approveInitial(owner,'mock',review,true);
  assert.equal(await savedBlank.run(owner,'mock'),'conflict');
  assert.equal(savedBlank.read().state.conflicts[0].remote.payload.value,'Cloud nickname');
 }
 assert.equal(requestsToWrite,0);
 console.log('PASS fresh-device preference restoration without false conflict; explicit blank preserved',serverGeneration);
}
