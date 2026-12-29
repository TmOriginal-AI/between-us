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

// The protected account document must still fail closed. Only an anonymous
// recovery document is served offline, and a successful probe just reloads
// the normal account route instead of granting access.
const sw=await readFile('sw.js','utf8');
const handlers={};
let networkCalls=0;
vm.runInNewContext(sw,{
 URL,Response,Request,
 self:{registration:{scope:'https://example.invalid/between-us/'},addEventListener:(kind,fn)=>{handlers[kind]=fn}},
 caches:{open:()=>{throw Error('Private account must not be cached')}},
 fetch:async()=>{networkCalls++;throw Error('network temporarily unavailable')}
});
let result;
handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://example.invalid/between-us/account.html?next=home'},respondWith:p=>{result=p}});
const fallback=await result;
assert.equal(fallback.status,503);
assert.match(fallback.headers.get('Content-Type'),/text\/html/);
assert.equal(fallback.headers.get('Cache-Control'),'no-store');
assert.equal(networkCalls,1);
const body=await fallback.text();
assert.match(body,/requires an internet connection to sign in/);
assert.match(body,/id="retry"/);
assert.doesNotMatch(body,/access_token|refresh_token|between-us-account-session-v1/);
const recoveryScript=body.match(/<script>([\s\S]*?)<\/script>/)[1];
function client(language,online=true,values=new Map()){
 let reloads=0,probes=0,ok=false;
 const windowEvents={},documentEvents={},buttonEvents={};
 const button={disabled:false,textContent:'',addEventListener:(n,fn)=>{buttonEvents[n]=fn}};
 const message={textContent:''},status={textContent:''};
 const document={documentElement:{},visibilityState:'visible',getElementById:id=>({retry:button,message,status})[id],addEventListener:(n,fn)=>{documentEvents[n]=fn}};
 const navigator={language:'en-US',onLine:online};
 const location={href:'https://example.invalid/between-us/account.html?next=home',reload:()=>{reloads++}};
 const env={
  document,navigator,location,AbortController,
  localStorage:{getItem:k=>{assert.equal(k,'between-us-language-v1');return language}},
  sessionStorage:{getItem:k=>{assert.equal(k,'between-us-offline-retry-v1');return values.get(k)||null},setItem:(k,v)=>{assert.equal(k,'between-us-offline-retry-v1');values.set(k,v)}},
  window:{addEventListener:(n,fn)=>{windowEvents[n]=fn}},
  setTimeout:()=>1,clearTimeout:()=>{},setInterval:()=>2,clearInterval:()=>{},
  fetch:async(url,opts)=>{
   probes++;assert.equal(url,location.href);assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');
   return {ok};
  }
 };
 vm.runInNewContext(recoveryScript,env);
 return {document,navigator,button,message,status,windowEvents,documentEvents,buttonEvents,setOK:()=>ok=true,get reloads(){return reloads},get probes(){return probes}};
}
const a=client('he',false);
assert.equal(a.document.documentElement.dir,'rtl');
assert.equal(a.button.textContent,'נסה שוב');
await a.windowEvents.online();assert.equal(a.probes,0);assert.equal(a.reloads,0);
a.navigator.onLine=true;await a.windowEvents.online();assert.equal(a.probes,1);assert.equal(a.reloads,0);assert.equal(a.button.disabled,false);
a.setOK();await a.windowEvents.online();assert.equal(a.reloads,1);
await a.windowEvents.online();assert.equal(a.reloads,1);
const b=client('en');
await b.buttonEvents.click();assert.equal(b.reloads,0);assert.equal(b.button.disabled,false);
b.setOK();await b.buttonEvents.click();assert.equal(b.reloads,1);
const resumed=client('en');resumed.setOK();resumed.document.visibilityState='hidden';
await resumed.documentEvents.visibilitychange();assert.equal(resumed.probes,0);
resumed.document.visibilityState='visible';await resumed.documentEvents.visibilitychange();assert.equal(resumed.reloads,1);
const sharedBudget=new Map();
for(let i=0;i<4;i++){
 const retrying=client('en',true,sharedBudget);retrying.setOK();await retrying.windowEvents.online();
 assert.equal(retrying.reloads,i<3?1:0);
 if(i===3){await retrying.buttonEvents.click();assert.equal(retrying.reloads,1);}
}
console.log('PASS background resume retries when visible and automatic reload loop is bounded');
console.log('PASS offline account recovery document is fail-closed; Hebrew RTL, failed probe, automatic and manual retry without authentication access');
