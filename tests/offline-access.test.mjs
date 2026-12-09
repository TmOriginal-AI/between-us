import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const html=await readFile('index.html','utf8');
const fn=html.match(/function canKeepOfflineAccess\(session\)\{[^\n]+\}/)[0];
const c=vm.createContext({navigator:{onLine:false},accessGranted:true,activeUserId:'a',personalVerifiedOwner:'a',verifiedAccessToken:'token',session:{access_token:'token',refresh_token:'refresh',expires_at:Date.now()+60000}});
vm.runInContext(fn,c);
const check=()=>vm.runInContext('!!canKeepOfflineAccess(session)',c);
assert.equal(check(),true);
for(const [key,bad] of [['accessGranted',false],['activeUserId','b'],['personalVerifiedOwner',null],['verifiedAccessToken',null],['session',null],['session',{...c.session,access_token:'other'}],['session',{...c.session,expires_at:0}],['session',{...c.session,refresh_token:null}],['navigator',{onLine:true}]]){
 const old=c[key];c[key]=bad;assert.equal(check(),false,key);c[key]=old;
}
console.log('PASS offline access requires current in-memory verified identity, matching token and unexpired session');
