import {capture,sync,transport,resolveConflict} from './personal-sync-client.mjs';
export function createPersonalBridge({storage,legacyKey,defaults,api,apiKey,valid,fetcher=fetch}){
 const envelopeKey=legacyKey+':sync-v2';
 const read=()=>JSON.parse(storage.getItem(envelopeKey)||'null');
 const legacy=()=>storage.getItem(legacyKey);
 function stage(owner,db){
  if(!valid())throw Error('Session changed');
  const previous=read(),snapshot=structuredClone(db);
  const state=capture(owner,snapshot,previous?.state);
  const envelope={owner,snapshot,state,legacy:legacy()};
  storage.setItem(envelopeKey,JSON.stringify(envelope));return envelope;
 }
 async function run(owner,token){
  if(!valid())throw Error('Session changed');
  const before=read();if(before?.owner!==owner)throw Error('Wrong owner');
  const remote=transport({api,apiKey,fetcher,valid});
  const unchanged=()=>valid()&&legacy()===before.legacy;
  const result=await sync({owner,token,remote,valid:unchanged,readState:()=>read()?.state,replaceState:(expected,next)=>{
   if(!unchanged())return false;
   const current=read();if(current?.owner!==owner||JSON.stringify(current.state)!==JSON.stringify(expected))return false;
   storage.setItem(envelopeKey,JSON.stringify({...current,state:next}));return true;
  }});
  return result;
 }
 function preview(owner){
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
  if(!valid())throw Error('Session changed');
  const e=read();if(e?.owner!==owner||legacy()!==e.legacy)throw Error('Local data changed');
  const state=resolveConflict(e.state,owner,shown,choice);
  if(!valid())throw Error('Session changed');
  storage.setItem(envelopeKey,JSON.stringify({...e,state}));return state;
 }
 return {stage,run,preview,read,resolve};
}
