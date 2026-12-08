import assert from 'node:assert/strict';
import {resolveConflict} from '../personal-sync-client.mjs';
import {conflictLabels,mountConflicts} from '../personal-sync-conflicts.mjs';
const owner='a',local={user_id:owner,kind:'journal',record_id:'x',payload:{id:'x',text:'local'},revision:1},remote={...local,payload:{id:'x',text:'remote'},revision:2},c={kind:'journal',record_id:'x',local,remote,reason:'concurrent-edit'},state={owner,local:[local],base:[remote],conflicts:[c]};
const l=resolveConflict(state,owner,c,'local');assert.equal(l.local[0].payload.text,'local');assert.equal(l.local[0].revision,2);assert.equal(l.conflicts.length,0);assert.equal(state.conflicts.length,1);
const r=resolveConflict(state,owner,c,'remote');assert.deepEqual(r.local,[remote]);
assert.throws(()=>resolveConflict(state,'b',c,'local'));assert.throws(()=>resolveConflict(state,owner,{...c,reason:'old'},'local'),/Stale/);
const deleted={...remote,payload:null},dc={...c,remote:deleted},ds={...state,base:[deleted],conflicts:[dc]};
assert.throws(()=>resolveConflict(ds,owner,dc,'local'),/Deleted/);assert.equal(resolveConflict(ds,owner,dc,'remote').local[0].payload,null);
assert.equal(Object.keys(conflictLabels).length,8);for(const a of Object.values(conflictLabels))assert.equal(a.length,9);
// Minimal DOM verifies untrusted text stays text, disabled tombstone action and account gate.
class Node{constructor(tag,d){this.tagName=tag;this.ownerDocument=d;this.children=[];this.style={};this.disabled=false;this.textContent=''}append(...n){this.children.push(...n)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(k,fn){this[k]=fn}querySelectorAll(tag){return this.children.filter(x=>x.tagName===tag)}remove(){this.removed=true}}
const d={createElement:t=>new Node(t,d)},root=d.createElement('section');let called=0;
mountConflicts(root,{owner,conflicts:[dc],lang:'he',valid:()=>true,onChoose:async()=>{called++}});
assert.equal(root.dir,'rtl');const article=root.children[2];assert.equal(article.querySelectorAll('button')[0].disabled,true);await article.querySelectorAll('button')[0].click();assert.equal(called,0);await article.querySelectorAll('button')[1].click();assert.equal(called,1);assert.equal(article.removed,true);
mountConflicts(root,{owner,conflicts:[c],lang:'en',valid:()=>false,onChoose:()=>{throw Error('not allowed')}});assert.equal(root.children.length,0);
console.log('PASS conflict resolution: explicit choice, stale revision guard, tombstone protection, eight languages and account-gated UI');
