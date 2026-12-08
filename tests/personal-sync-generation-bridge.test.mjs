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
