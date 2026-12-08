// Serialize synchronization and conflict resolution across tabs in the same origin.
// Fail closed if Web Locks are unavailable; never silently fall back to a racy lock.
export async function withPersonalLock({locks,owner,valid,work}){
 if(!locks||typeof locks.request!=='function'||typeof owner!=='string'||!owner||!valid())return 'unavailable';
 return locks.request('between-us-personal:'+owner,{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return 'busy';
  if(!valid())return 'changed';
  return work();
 });
}
export function canSaveSnapshot({expected,current,valid}){
 return valid()&&expected===current;
}
