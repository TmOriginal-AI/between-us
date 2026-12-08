import {validateGeneration} from './personal-sync-generation.mjs';
import {planPersonalSync} from './personal-sync-core.mjs';
const collections=['journal','commitments','sessions','checkins'];
const key=r=>JSON.stringify([r.kind,r.record_id]);
const copy=structuredClone;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
function validId(s){return typeof s==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(s)}
function row(owner,kind,id,payload){if(!validId(id))throw Error('Invalid record ID');return {user_id:owner,kind,record_id:id,payload:copy(payload)}}
export function capture(owner,db,previous){
 if(previous&&previous.owner!==owner)throw Error('Wrong owner');
 const rows=[];
 for(const k of collections)for(const item of db[k]||[])rows.push(row(owner,k,k==='checkins'?item.day:item.id,item));
 for(const [id,done] of Object.entries(db.tasks||{}))rows.push(row(owner,'tasks',id,{done}));
 for(const k of ['name','mode'])if(db[k]!==undefined)rows.push(row(owner,'preferences',k,{value:db[k]}));
 const map=new Map(rows.map(r=>[key(r),r]));if(map.size!==rows.length)throw Error('Duplicate ID');
 for(const old of previous?.local||[])if(!map.has(key(old)))map.set(key(old),row(owner,old.kind,old.record_id,null));
 return {owner,local:[...map.values()],base:copy(previous?.base||[]),conflicts:copy(previous?.conflicts||[])};
}
export function transport({api,apiKey,fetcher=fetch,valid,generation=null}){
 const url=api+'/rest/v1/between_us_personal_records';
 async function request(path,method,token,body,endpoint=url){
  if(!valid())throw Error('Session changed');
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
  try{const response=await fetcher(endpoint+path,{method,headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:c.signal,...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!response.ok)throw Error('HTTP '+response.status);const result=await response.json();
   if(!valid())throw Error('Session changed');if(!Array.isArray(result))throw Error('Invalid response');return result;
  }finally{clearTimeout(timer)}
 }
 const filter=(k,v)=>k+'=eq.'+encodeURIComponent(v);
 return {
  async readGeneration(owner,token){const rows=await request('?'+filter('user_id',owner)+'&select=user_id,generation','GET',token,undefined,api+'/rest/v1/between_us_personal_generations');if(rows.length>1||rows.some(r=>r.user_id!==owner))throw Error('Invalid generation owner');return {owner,generation:validateGeneration(rows[0]?.generation??1)}},
  async read(owner,token){const rows=[];for(let offset=0;;offset+=200){const a=await request('?'+filter('user_id',owner)+'&select=user_id,kind,record_id,payload,revision&order=kind.asc,record_id.asc&limit=200&offset='+offset,'GET',token);for(const r of a){if(r.user_id!==owner||!validId(r.record_id))throw Error('Invalid remote record');rows.push(r)}if(a.length<200)return rows;if(offset>=100000)throw Error('Snapshot too large')}},
  async write(owner,token,w){const r=w.row;if(r.user_id!==owner||!validId(r.record_id))throw Error('Wrong owner or ID');const body={payload:r.payload,revision:r.revision,...(generation===null?{}:{generation:validateGeneration(generation)})};
   if(w.operation!=='insert'&&w.operation!=='update')throw Error('Invalid operation');
   const a=w.operation==='insert'?await request('','POST',token,{...body,user_id:owner,kind:r.kind,record_id:r.record_id}):await request('?'+[filter('user_id',owner),filter('kind',r.kind),filter('record_id',r.record_id),filter('revision',w.expectedRevision)].join('&'),'PATCH',token,body);
   if(a.length!==1||a[0].user_id!==owner||key(a[0])!==key(r)||a[0].revision!==r.revision||canonical(a[0].payload)!==canonical(r.payload)||(generation!==null&&a[0].generation!==generation))throw Error('Unconfirmed write');return a[0];
  }
 };
}
// Persist conflicts before network writes. Never overwrite unacknowledged local edits.
export async function sync({owner,token,readState,replaceState,remote,valid}){
 const before=readState();if(!valid()||before?.owner!==owner)throw Error('Session changed');
 const server=await remote.read(owner,token);if(!valid()||!same(readState(),before))return 'changed';
 const plan=planPersonalSync({owner,local:before.local,remote:server,base:before.base});
 const conflicts=new Map(before.conflicts.map(c=>[key(c),c]));
 for(const c of plan.conflicts)conflicts.set(key(c),c);
 for(const [k,c] of conflicts){
  const l=before.local.find(r=>key(r)===k),r=server.find(r=>key(r)===k);
  if(l&&r)conflicts.set(k,{...c,local:copy(l),remote:copy(r),reason:r.payload===null?'deleted-remotely':'concurrent-edit'});
 }
 let pending={...before,conflicts:[...conflicts.values()]};
 if(!replaceState(before,pending))return 'changed';
 const confirmed=new Map(server.map(r=>[key(r),r]));
 for(const w of plan.writes){if(conflicts.has(key(w.row)))continue;if(!valid()||!same(readState(),pending))return 'changed';const r=await remote.write(owner,token,w);
  confirmed.set(key(r),r);
  if(!valid()||!same(readState(),pending))return 'changed';
  const acknowledged={...pending,base:[...new Map([...pending.base.map(x=>[key(x),x]),[key(r),r]]).values()]};
  if(!replaceState(pending,acknowledged))return 'changed';
  pending=acknowledged;
 }
 if(!valid()||!same(readState(),pending))return 'changed';
 const local=new Map(confirmed);for(const c of conflicts.values()){const r=pending.local.find(r=>key(r)===key(c));if(r)local.set(key(r),r)}
 const after={owner,local:[...local.values()],base:[...confirmed.values()],conflicts:[...conflicts.values()]};
 return replaceState(pending,after)?(conflicts.size?'conflict':'synced'):'changed';
}

// Explicit resolution against the last displayed conflict; never resurrect a tombstone.
export function resolveConflict(state,owner,shown,choice){
 if(state?.owner!==owner||!['local','remote'].includes(choice))throw Error('Invalid resolution');
 const k=key(shown),c=state.conflicts.find(x=>key(x)===k);
 if(!c||!same(c,shown)||c.local.user_id!==owner||c.remote.user_id!==owner)throw Error('Stale conflict');
 const l=state.local.find(x=>key(x)===k),r=state.base.find(x=>key(x)===k);
 if(!l||!r||!same(l,c.local)||!same(r,c.remote))throw Error('Refresh conflict first');
 if(choice==='local'&&r.payload===null&&l.payload!==null)throw Error('Deleted record cannot be restored in place');
 const chosen=choice==='remote'?r:{...l,revision:r.revision};
 return {...copy(state),local:state.local.map(x=>key(x)===k?copy(chosen):copy(x)),conflicts:state.conflicts.filter(x=>key(x)!==k).map(copy)};
}
