// Staged only: endpoint is deployed but not callable by production users.
import {validateGeneration} from './personal-sync-generation.mjs';
export async function requestAtomicErase({api,apiKey,owner,token,expectedGeneration,confirmed,valid,fetcher=fetch}){
 const generation=validateGeneration(expectedGeneration);
 if(!owner||!token||confirmed!==true||!valid())throw Error('Explicit deletion required');
 for(let attempt=0;attempt<2;attempt++){
 if(!valid())throw Error('Session changed');
 const response=await fetcher(api+'/rest/v1/rpc/between_us_erase_personal_generation',{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({expected_generation:generation,confirmed:true}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
 if(!response.ok){
  // Retry only a confirmed PostgreSQL deadlock rollback, never a timeout,
  // stale generation (40001), unknown outcome or permission failure.
  let code=null;
  if(response.status===409||response.status===500){try{code=(await response.json())?.code}catch{}}
  if(code==='40P01'&&attempt===0&&valid())continue;
  throw Error('HTTP '+response.status);
 }
 const rows=await response.json();
 if(!valid()||!Array.isArray(rows)||rows.length!==1||rows[0].generation!==generation+1||!Number.isSafeInteger(rows[0].erased_count)||rows[0].erased_count<0)throw Error('Unconfirmed erasure');
 return rows[0];
 }
 throw Error('Erasure incomplete');
}
