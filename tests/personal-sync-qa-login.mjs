import {readFile} from 'node:fs/promises';
const env=process.env;
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const api='https://zzqpzwwpevfwsotsqwyp.supabase.co';
const key=html.match(/pairKey="([^"]+)"/)?.[1];
if(!key?.startsWith('sb_publishable_')||env.PERSONAL_QA_CONFIRM!=='DISPOSABLE_QA_ONLY') throw Error('QA configuration invalid');
const accounts=[['A','qa-a@between-us.example','1edc3511-f855-4bdb-8389-7771cd2f70c0'],['B','qa-b@between-us.example','7a823a2e-490f-421d-b1f4-016b9a07532e']];
const sessions=[];
try {
 for(const [suffix,email,id] of accounts){
  const password=env['PERSONAL_QA_PASSWORD_'+suffix];
  if(!password) throw Error('Missing QA password '+suffix);
  const response=await fetch(api+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw Error('QA login '+suffix+' HTTP '+response.status);
  const session=await response.json();
  if(typeof session.access_token!=='string'||session.user?.id!==id) throw Error('QA identity mismatch '+suffix);
  sessions.push(session.access_token);
  env['PERSONAL_QA_TOKEN_'+suffix]=session.access_token;
  env['PERSONAL_QA_OWNER_'+suffix]=id;
  delete env['PERSONAL_QA_PASSWORD_'+suffix];
 }
 console.log('PASS both dedicated QA identities authenticated');
 await import('./personal-sync-authenticated-acceptance.mjs');
} catch(error) {
 console.error('FAIL authenticated acceptance: '+(error?.message?.match(/^(QA login [AB] HTTP \d+|Missing QA password [AB]|QA identity mismatch [AB]|HTTP \d+|Unconfirmed write|QA account must be empty|Dedicated identity mismatch)$/)?.[0]||'assertion or transport failure'));
 process.exitCode=1;
} finally {
 for(const token of sessions){
  try {const response=await fetch(api+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error();}catch{console.error('QA session logout failed');process.exitCode=1;}
 }
}
