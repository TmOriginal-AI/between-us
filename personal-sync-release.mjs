// Explicit activation gate: no upload based on URL, local flag or partner metadata.
export function canSyncPersonal({releaseEnabled,owner,verifiedOwner,consentOwner,online,accessGranted}){
 return releaseEnabled===true&&accessGranted===true&&online===true&&typeof owner==='string'&&owner.length>0&&owner===verifiedOwner&&owner===consentOwner;
}
export function canApplyPersonal({page,busyInput,sharing,unchanged,valid}){
 return (page==='home'||page==='journal')&&!busyInput&&!sharing&&unchanged===true&&valid===true;
}
