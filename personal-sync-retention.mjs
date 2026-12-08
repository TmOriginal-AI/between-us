// Local reset must never silently become a cloud deletion.
// A reset intent blocks sync until a separate, explicit recovery decision.
export function personalResetKeys(legacyKey){
 if(typeof legacyKey!=='string'||!legacyKey)throw Error('Missing storage key');
 return {legacy:legacyKey,envelope:legacyKey+':sync-v2',backup:legacyKey+':migration-backup-v1',blocked:legacyKey+':local-reset-v1'};
}
export function resetLocalPersonal({storage,legacyKey,owner,valid}){
 if(!owner||!valid()||!legacyKey.endsWith(':'+owner))throw Error('Wrong owner or session');
 const k=personalResetKeys(legacyKey);
 // Persist the block before erasing anything. A partial failure stays blocked.
 storage.setItem(k.blocked,JSON.stringify({owner,reason:'local-reset'}));
 for(const name of ['envelope','backup','legacy']){
  if(!valid())throw Error('Session changed');
  storage.removeItem(k[name]);
  if(storage.getItem(k[name])!==null)throw Error('Local erase incomplete');
 }
}
export function isPersonalResetBlocked(storage,legacyKey){
 return storage.getItem(personalResetKeys(legacyKey).blocked)!==null;
}
