import assert from 'node:assert/strict';
import {labels,statusIndex,mountPrivacy} from '../personal-sync-privacy.mjs';
assert.equal(Object.keys(labels).length,8);for(const l of Object.values(labels)){assert.equal(l.length,12);assert.ok(l.every(x=>typeof x==='string'&&x.length>0))}
assert.equal(statusIndex({enabled:false,consented:true,online:true,status:'synced'}),2);
assert.equal(statusIndex({enabled:true,consented:false,online:true}),5);
assert.equal(statusIndex({enabled:true,consented:true,online:false}),6);
for(const [status,i] of Object.entries({syncing:7,synced:8,conflict:9,error:10}))assert.equal(statusIndex({enabled:true,consented:true,online:true,status}),i);
class Node{constructor(tag,d){this.tag=tag;this.ownerDocument=d;this.children=[]}append(...x){this.children.push(...x)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(k,f){this[k]=f}}
const d={createElement:t=>new Node(t,d)},root=d.createElement('section');let selected=[];
const options={lang:'he',enabled:false,consented:false,online:true,status:'idle',valid:()=>true,onConsent:v=>selected.push(v)};
mountPrivacy(root,options);assert.equal(root.dir,'rtl');assert.equal(root.children[3].disabled,true);root.children[3].click();assert.deepEqual(selected,[]);
mountPrivacy(root,{...options,enabled:true,lang:'en'});assert.equal(root.dir,'ltr');root.children[3].click();assert.deepEqual(selected,[true]);
mountPrivacy(root,{...options,enabled:true,consented:true});root.children[3].click();assert.deepEqual(selected,[true,false]);
mountPrivacy(root,{...options,valid:()=>false});assert.equal(root.children.length,0);
console.log('PASS personal privacy UI: eight languages, status, disabled rollout, consent and account gate');
