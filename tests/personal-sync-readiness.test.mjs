import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {canSyncPersonal} from '../personal-sync-release.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const html=await read('index.html'),sw=await read('sw.js'),workflow=await read('.github/workflows/qa-auth-navigation.yml');
const modules=['core','client','bridge','conflicts','release','privacy','coordination','retention','consent'];
for(const name of modules){
 const path='personal-sync-'+name+'.mjs';
 assert.ok(sw.includes("'"+path+"'"),path+' not cached');
 await import('../'+path);
}
assert.match(html,/const PERSONAL_SYNC_ENABLED=false;/);
assert.match(html,/if\(!personalSyncEnabled\(\)\|\|!accessGranted/);
assert.match(html,/accessGranted===true&&activeUserId===personalVerifiedOwner&&QA_PERSONAL_SYNC_OWNERS\.includes\(personalVerifiedOwner\)/);
assert.ok(workflow.includes('node tests/personal-sync-qa-gate.test.mjs'));
assert.match(html,/const PERSONAL_ERASE_ENABLED=false;/);
assert.match(html,/consentStillValid\(owner\)/);
assert.match(html,/withPersonalLock\(\{locks:navigator\.locks,owner,valid/);
assert.match(html,/if\(!user\?\.id\|\|!user\.email_confirmed_at\|\|user\.is_anonymous\)throw/);
assert.match(sw,/between-us-shell-0\.10\.6/);
assert.ok(!sw.match(/const assets[^\n]*'account\.html'/));
assert.ok(workflow.includes('node tests/personal-sync-live.test.mjs'));
assert.ok(workflow.includes('node tests/personal-sync-consent.test.mjs'));
assert.equal(canSyncPersonal({releaseEnabled:false,owner:'a',verifiedOwner:'a',consentOwner:'a',online:true,accessGranted:true}),false);
console.log('PASS personal release hold: module graph, cache coverage, authentication and disabled upload invariant');
console.log('INFO release decision HOLD: authenticated live write/read/delete acceptance, physical devices and recovery/cloud deletion UX not verified');
