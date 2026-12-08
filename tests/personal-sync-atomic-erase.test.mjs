import assert from 'node:assert/strict';
import {requestAtomicErase} from '../personal-sync-atomic-erase.mjs';
import {mountPrivacy,eraseLabels} from '../personal-sync-privacy.mjs';
let calls=0;
const args={api:'https://example.invalid',apiKey:'mock',owner:'a',token:'mock',expectedGeneration:2,confirmed:true,valid:()=>true,fetcher:async(url,opt)=>{calls++;assert.match(url,/rpc\/between_us_erase_personal_generation$/);assert.deepEqual(JSON.parse(opt.body),{expected_generation:2,confirmed:true});return {ok:true,json:async()=>[{generation:3,erased_count:2}]}}};
await assert.rejects(requestAtomicErase({...args,confirmed:false}),/Explicit/);assert.equal(calls,0);
assert.deepEqual(await requestAtomicErase(args),{generation:3,erased_count:2});
await assert.rejects(requestAtomicErase({...args,fetcher:async()=>({ok:true,json:async()=>[{generation:2,erased_count:2}]})}),/Unconfirmed/);
await assert.rejects(requestAtomicErase({...args,fetcher:async()=>({ok:false,status:403})}),/HTTP 403/);
assert.equal(Object.keys(eraseLabels).length,8);
class N{constructor(d){this.ownerDocument=d;this.children=[]}append(...x){this.children.push(...x)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(k,f){this[k]=f}}
const doc={createElement:()=>new N(doc)},root=new N(doc);let clicks=0;
const opt={lang:'he',enabled:true,consented:true,online:true,status:'idle',valid:()=>true,onConsent:()=>{},showErase:true,eraseEnabled:false,onErase:()=>clicks++};
mountPrivacy(root,opt);assert.equal(root.children[5].disabled,true);root.children[5].click();assert.equal(clicks,0);
mountPrivacy(root,{...opt,eraseEnabled:true});root.children[5].click();assert.equal(clicks,1);
mountPrivacy(root,{...opt,eraseEnabled:true,online:false});root.children[5].click();assert.equal(clicks,1);
console.log('PASS staged atomic erase UI and transport: explicit confirmation, disabled gate, offline guard and response validation');
