// Device-scoped consent, tied to a verified account and notice version.
import {isPersonalResetBlocked} from './personal-sync-retention.mjs';
export const NOTICE_VERSION=1;
export function consentKey(legacyKey){return legacyKey+':sync-consent-v1'}
function check(legacyKey,owner,valid){
 if(typeof owner!=='string'||!owner||legacyKey!=='between-us-local-v1:'+owner||!valid())throw Error('Wrong owner or session');
}
export function hasPersonalConsent({storage,legacyKey,owner,valid}){
 try{
  check(legacyKey,owner,valid);
  if(isPersonalResetBlocked(storage,legacyKey))return false;
  const v=JSON.parse(storage.getItem(consentKey(legacyKey))||'null');
  return v?.owner===owner&&v.notice===NOTICE_VERSION&&v.allowed===true;
 }catch{return false}
}
export function setPersonalConsent({storage,legacyKey,owner,valid,allowed}){
 check(legacyKey,owner,valid);
 if(allowed!==true&&allowed!==false)throw Error('Explicit consent required');
 if(allowed&&isPersonalResetBlocked(storage,legacyKey))throw Error('Local reset requires explicit recovery');
 storage.setItem(consentKey(legacyKey),JSON.stringify({owner,notice:NOTICE_VERSION,allowed}));
 if(!valid())throw Error('Session changed');
 return hasPersonalConsent({storage,legacyKey,owner,valid});
}
