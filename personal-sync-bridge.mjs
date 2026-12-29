import {bindGeneration} from './personal-sync-generation.mjs';
import {isPersonalResetBlocked} from './personal-sync-retention.mjs';
import {capture,sync,transport,resolveConflict} from './personal-sync-client.mjs';
export function createPersonalBridge({storage,legacyKey,defaults,api,apiKey,valid,fetcher=fetch,requireGeneration=false}){
 const envelopeKey=legacyKey+':sync-v2';
 const read=()=>JSON.parse(storage.getItem(envelopeKey)||'null');
 const legacy=()=>storage.getItem(legacyKey);
 const guard=()=>{if(isPersonalResetBlocked(storage,legacyKey))throw Error('Local reset requires explicit recovery');};
 function stage(owner,db){
  guard();
  if(!valid())throw Error('Session changed');
  recover(owner);
  const previous=read(),snapshot=structuredClone(db);
  if(legacy()!==null&&JSON.stringify({...structuredClone(defaults),...JSON.parse(legacy())})!==JSON.stringify(snapshot))throw Error('Concurrent local edit');
  if(previous?.owner&&previous.owner!==owner)throw Error('Wrong owner');
  let state;
  if(previous){
   const key=r=>JSON.stringify([r.kind,r.record_id]);
   const before=new Map(capture(owner,previous.snapshot).local.map(r=>[key(r),r]));
   const current=new Map(capture(owner,snapshot).local.map(r=>[key(r),r]));
   const staged=new Map(previous.state.local.map(r=>[key(r),r]));
   for(const k of new Set([...before.keys(),...current.keys()])){
    const a=before.get(k),n=current.get(k);
    if(JSON.stringify(a)===JSON.stringify(n))continue;
    if(n)staged.set(k,n);else staged.set(k,{...a,payload:null});
   }
   state={...previous.state,local:[...staged.values()]};
  }else {
   state=capture(owner,snapshot);
   // A genuinely fresh device has not made a user preference choice.
   // Do not upload implicit defaults or treat them as competing edits.
   if(legacy()===null&&JSON.stringify(snapshot)===JSON.stringify(defaults))
    state={...state,local:state.local.filter(r=>r.kind!=='preferences')};
  }
  const envelope={owner,snapshot,state,legacy:legacy(),...(previous?.generationBinding?{generationBinding:previous.generationBinding}:{})};
  storage.setItem(envelopeKey,JSON.stringify(envelope));return envelope;
 }
 // Review is bound to the exact staged snapshot and initial server generation.
 async function reviewInitial(owner,token){
  guard();const e=read();
  if(!requireGeneration||!valid()||e?.owner!==owner||e.generationBinding||e.state.base.length||e.state.conflicts.length||legacy()!==e.legacy)throw Error('Initial review unavailable');
  const raw=JSON.stringify(e);
  const server=await transport({api,apiKey,fetcher,valid}).readGeneration(owner,token);
  if(!valid()||JSON.stringify(read())!==raw||legacy()!==e.legacy||server.generation!==1)throw Error('Initial review unavailable');
  return {owner,generation:1,snapshot:raw,count:e.state.local.filter(r=>r.payload!==null).length};
 }
 async function approveInitial(owner,token,review,confirmed){
  guard();
  if(confirmed!==true||!valid()||review?.owner!==owner)throw Error('Explicit initial approval required');
  const fresh=await reviewInitial(owner,token);
  if(!valid()||JSON.stringify(fresh)!==JSON.stringify(review)||JSON.stringify(read())!==fresh.snapshot||isPersonalResetBlocked(storage,legacyKey))throw Error('Review changed');
  const e=read();
  storage.setItem(envelopeKey,JSON.stringify({...e,generationBinding:{owner,generation:1}}));
  return 'approved';
 }
 async function run(owner,token){
  guard();
  if(!valid())throw Error('Session changed');
  const before=read();if(before?.owner!==owner)throw Error('Wrong owner');
  const unchanged=()=>valid()&&!isPersonalResetBlocked(storage,legacyKey)&&legacy()===before.legacy;
  let remote=transport({api,apiKey,fetcher,valid:unchanged});
  if(requireGeneration){
   const server=await remote.readGeneration(owner,token);
   if(!unchanged()||JSON.stringify(read())!==JSON.stringify(before))return 'changed';
   const hasPending=before.state.local.length>0||before.state.base.length>0||before.state.conflicts.length>0;
   const binding=bindGeneration({owner,local:before.generationBinding||null,server,hasPending});
   if(binding.status!=='ready')return binding.status;
   const generationBinding={owner,generation:binding.generation};
   storage.setItem(envelopeKey,JSON.stringify({...before,generationBinding}));
   remote=transport({api,apiKey,fetcher,valid:unchanged,generation:binding.generation});
  }
  const result=await sync({owner,token,remote,valid:unchanged,readState:()=>read()?.state,replaceState:(expected,next)=>{
   if(!unchanged())return false;
   const current=read();if(current?.owner!==owner||JSON.stringify(current.state)!==JSON.stringify(expected))return false;
   storage.setItem(envelopeKey,JSON.stringify({...current,state:next}));return true;
  }});
  return result;
 }
 function preview(owner){
  guard();
  if(!valid())throw Error('Session changed');
  const e=read();if(e?.owner!==owner)throw Error('Wrong owner');
  const result=structuredClone(defaults);
  for(const r of e.state.local){
   if(r.user_id!==owner||!/^[a-zA-Z0-9_-]{1,160}$/.test(r.record_id))throw Error('Invalid row');
   if(r.payload===null)continue;
   const v=structuredClone(r.payload);
   if(['journal','commitments','sessions','checkins'].includes(r.kind)){
    if((r.kind==='checkins'?v.day:v.id)!==r.record_id||!Number.isFinite(v.at))throw Error('Invalid record');
    if(r.kind==='journal'&&(typeof v.text!=='string'||typeof v.prompt!=='string'))throw Error('Invalid journal');
    if(r.kind==='commitments'&&(typeof v.text!=='string'||typeof v.done!=='boolean'||typeof v.due!=='string'))throw Error('Invalid commitment');
    if(r.kind==='sessions'&&(typeof v.topic!=='string'||!Array.isArray(v.answers)||v.answers.some(x=>typeof x!=='string')))throw Error('Invalid session');
    if(r.kind==='checkins'&&(!Number.isInteger(v.mood)||v.mood<0||v.mood>4||!Array.isArray(v.needs)||v.needs.some(x=>typeof x!=='string')))throw Error('Invalid checkin');
    result[r.kind].push(v);
   }else if(r.kind==='tasks'&&/^\d{4}-\d{2}-\d{2}$/.test(r.record_id)&&typeof v.done==='boolean')result.tasks[r.record_id]=v.done;
   else if(r.kind==='preferences'&&['name','mode'].includes(r.record_id)&&typeof v.value==='string')result[r.record_id]=v.value;
   else throw Error('Invalid record kind');
  }
  for(const k of ['journal','commitments','sessions','checkins'])result[k].sort((a,b)=>b.at-a.at);
  return result;
 }
 function resolve(owner,shown,choice){
  guard();
  if(!valid())throw Error('Session changed');
  const e=read();if(e?.owner!==owner||legacy()!==e.legacy)throw Error('Local data changed');
  const state=resolveConflict(e.state,owner,shown,choice);
  if(!valid())throw Error('Session changed');
  storage.setItem(envelopeKey,JSON.stringify({...e,state}));return state;
 }
 // Preserve the pre-migration snapshot before changing the legacy store.
 function apply(owner){
  guard();
  if(!valid())throw Error('Session changed');
  const e=read();if(e?.owner!==owner||legacy()!==e.legacy)throw Error('Local data changed');
  if(e.state.conflicts.length)throw Error('Resolve conflicts first');
  const key=r=>JSON.stringify([r.kind,r.record_id]);
  const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
  const base=new Map(e.state.base.map(r=>[key(r),r]));
  if(e.state.local.length!==base.size||e.state.local.some(r=>!base.has(key(r))||canonical(r.payload)!==canonical(base.get(key(r)).payload)))throw Error('Unconfirmed changes');
  const next=preview(owner),before=legacy(),after=JSON.stringify(next);
  if(before===after)return next;
  const backup=legacyKey+':migration-backup-v1';
  if(storage.getItem(backup)===null)storage.setItem(backup,JSON.stringify({owner,original:before}));
  if(!valid()||legacy()!==before)throw Error('Local data changed');
  storage.setItem(envelopeKey,JSON.stringify({...e,pendingApply:{before,after}}));
  if(!valid()||legacy()!==before)throw Error('Local data changed');
  storage.setItem(legacyKey,after);
  recover(owner);return next;
 }
 function recover(owner){
  guard();
  if(!valid())throw Error('Session changed');
  const e=read();if(!e?.pendingApply)return;
  if(e.owner!==owner)throw Error('Wrong owner');
  const current=legacy(),{before,after}=e.pendingApply;
  if(current!==before&&current!==after)throw Error('Concurrent local edit');
  const next={...e};delete next.pendingApply;
  if(current===after){next.legacy=after;next.snapshot=JSON.parse(after)}
  storage.setItem(envelopeKey,JSON.stringify(next));
 }
 return {stage,run,preview,read,resolve,apply,recover,reviewInitial,approveInitial};
}
