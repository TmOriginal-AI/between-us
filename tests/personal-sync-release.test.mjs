import assert from 'node:assert/strict';
import {canSyncPersonal,canApplyPersonal} from '../personal-sync-release.mjs';
const yes={releaseEnabled:true,owner:'a',verifiedOwner:'a',consentOwner:'a',online:true,accessGranted:true};
assert.equal(canSyncPersonal(yes),true);
for(const patch of [{releaseEnabled:false},{accessGranted:false},{online:false},{owner:null},{verifiedOwner:'b'},{consentOwner:'b'},{consentOwner:null},{releaseEnabled:'true'}])assert.equal(canSyncPersonal({...yes,...patch}),false);
const apply={page:'home',busyInput:false,sharing:false,unchanged:true,valid:true};
assert.equal(canApplyPersonal(apply),true);
for(const patch of [{page:'journal'},{busyInput:true},{sharing:true},{unchanged:false},{valid:false}])assert.equal(canApplyPersonal({...apply,...patch}),false);
console.log('PASS personal sync release gates: disabled rollout, verified owner, explicit consent, connectivity and draft protection');
