// Pure sync planning, no network or browser storage side effects.
export const kinds=['journal','commitments','sessions','checkins','tasks','preferences'];
const key=(kind,id)=>JSON.stringify([kind,id]);
const copy=v=>structuredClone(v);
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const equal=(a,b)=>canonical(a)===canonical(b);
function index(rows,owner,remote=false){
 const m=new Map();
 for(const row of rows){
  if(!row||row.user_id!==owner||!kinds.includes(row.kind)||typeof row.record_id!=='string'||!row.record_id.length||row.record_id.length>160||!(row.payload===null||row.payload&&typeof row.payload==='object'&&!Array.isArray(row.payload))||remote&&(!Number.isSafeInteger(row.revision)||row.revision<1))throw Error('Invalid personal record');
  const k=key(row.kind,row.record_id);if(m.has(k))throw Error('Duplicate personal record');
  m.set(k,copy(row));
 }return m;
}
// Base is the last confirmed server snapshot. Local absence is not deletion.
// A local delete must be an explicit null payload. Conflicting changes are
// retained as separate alternatives and are never sent until resolved.
export function planPersonalSync({owner,local=[],remote=[],base=[]}){
 if(typeof owner!=='string'||!owner)throw Error('Missing owner');
 const l=index(local,owner),r=index(remote,owner,true),b=index(base,owner,true);
 const merged=[],writes=[],conflicts=[];
 for(const k of new Set([...l.keys(),...r.keys(),...b.keys()])){
  const L=l.get(k),R=r.get(k),B=b.get(k);
  if(B&&!R)throw Error('Incomplete remote snapshot');
  if(B&&R&&(R.revision<B.revision||R.revision===B.revision&&!equal(R.payload,B.payload)))throw Error('Stale or inconsistent server snapshot');
  if(!L){if(R)merged.push(R);continue}
  if(!R){if(L.payload!==null){const row={...L,revision:1};merged.push(row);writes.push({operation:'insert',row})}continue}
  if(equal(L.payload,R.payload)){merged.push(R);continue}
  const localChanged=!B||!equal(L.payload,B.payload);
  const remoteChanged=!B||!equal(R.payload,B.payload);
  if(!localChanged){merged.push(R);continue}
  if(R.payload===null||remoteChanged){
   merged.push(R);conflicts.push({kind:L.kind,record_id:L.record_id,local:copy(L),remote:copy(R),reason:R.payload===null?'deleted-remotely':'concurrent-edit'});continue;
  }
  const row={...R,payload:copy(L.payload),revision:R.revision+1};
  merged.push(row);writes.push({operation:'update',expectedRevision:R.revision,row});
 }
 return {merged,writes,conflicts};
}
