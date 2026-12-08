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
 if(!valid())throw Error('Session changed');
 storage.setItem(k.blocked,JSON.stringify({owner,reason:'local-reset',complete:true}));
}
export function isPersonalResetBlocked(storage,legacyKey){
 return storage.getItem(personalResetKeys(legacyKey).blocked)!==null;
}

 // A separate, explicit choice permits a future sync. Never restore the erased
 // local backup or write to the cloud here. Incomplete resets must be retried.
export function permitPersonalRecovery({storage,legacyKey,owner,valid,confirmed}){
 if(!owner||legacyKey!=='between-us-local-v1:'+owner||!valid()||confirmed!==true)throw Error('Explicit recovery required');
 const k=personalResetKeys(legacyKey),marker=JSON.parse(storage.getItem(k.blocked)||'null');
 if(marker?.owner!==owner||marker.reason!=='local-reset'||marker.complete!==true)throw Error('Reset incomplete');
 if(storage.getItem(k.envelope)!==null||storage.getItem(k.backup)!==null)throw Error('Reset incomplete');
 if(!valid())throw Error('Session changed');
 storage.removeItem(k.blocked);
 if(storage.getItem(k.blocked)!==null)throw Error('Recovery not confirmed');
}
