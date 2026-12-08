import {kinds} from './personal-sync-core.mjs';
// Deliberate erasure of current server payloads, retaining revision tombstones.
// Never insert rows, never operate on another owner, never claim backup erasure.
export async function eraseCloudPayloads({owner,token,remote,valid,confirmed}){
 if(confirmed!==true||!owner||!token||!valid())throw Error('Explicit deletion required');
 const validate=rows=>{
  if(!Array.isArray(rows))throw Error('Invalid snapshot');
  const keys=new Set();
  for(const r of rows){
   const k=JSON.stringify([r.kind,r.record_id]);
   if(r.user_id!==owner||!kinds.includes(r.kind)||!/^[a-zA-Z0-9_-]{1,160}$/.test(r.record_id)||!Number.isSafeInteger(r.revision)||r.revision<1||keys.has(k))throw Error('Invalid snapshot');
   keys.add(k);
  }
  return rows;
 };
 const rows=validate(await remote.read(owner,token));
 let count=0;
 for(const row of rows){
  if(!valid())throw Error('Session changed');
  if(row.payload===null)continue;
  const next={...row,payload:null,revision:row.revision+1};
  const result=await remote.write(owner,token,{operation:'update',expectedRevision:row.revision,row:next});
  if(result?.user_id!==owner||result.kind!==row.kind||result.record_id!==row.record_id||result.payload!==null||result.revision!==next.revision)throw Error('Unconfirmed deletion');
  count++;
 }
 if(!valid())throw Error('Session changed');
 const remaining=validate(await remote.read(owner,token));
 if(!valid()||remaining.some(r=>r.payload!==null))throw Error('Cloud deletion incomplete');
 const final=new Map(remaining.map(r=>[JSON.stringify([r.kind,r.record_id]),r]));
 if(rows.some(r=>!final.has(JSON.stringify([r.kind,r.record_id]))||final.get(JSON.stringify([r.kind,r.record_id])).revision<r.revision))throw Error('Incomplete snapshot');
 return count;
}
