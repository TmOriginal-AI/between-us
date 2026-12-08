// Staged only: endpoint is not deployed or callable by production users.
import {validateGeneration} from './personal-sync-generation.mjs';
export async function requestAtomicErase({api,apiKey,owner,token,expectedGeneration,confirmed,valid,fetcher=fetch}){
 const generation=validateGeneration(expectedGeneration);
 if(!owner||!token||confirmed!==true||!valid())throw Error('Explicit deletion required');
 const response=await fetcher(api+'/rest/v1/rpc/between_us_erase_personal_generation',{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({expected_generation:generation,confirmed:true}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('HTTP '+response.status);
 const rows=await response.json();
 if(!valid()||!Array.isArray(rows)||rows.length!==1||rows[0].generation!==generation+1||!Number.isSafeInteger(rows[0].erased_count)||rows[0].erased_count<0)throw Error('Unconfirmed erasure');
 return rows[0];
}
