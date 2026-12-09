import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {importLabels,labels} from '../personal-sync-privacy.mjs';
const html=await readFile('index.html','utf8');
assert.ok(html.includes('const PERSONAL_SYNC_ENABLED=false;'));
const browser=await chromium.launch();
try{
 for(const width of [390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  try{
   const page=await ctx.newPage(),rows=new Map();
   let writes=0,language='en',generation=1;
   const owner='qa-user-import',key='between-us-local-v1:'+owner;
   // Never allow real external traffic, even on unexpected routes.
   await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url()),method=r.request().method();
    if(url.hostname==='localhost'){
     if(url.pathname==='/index.html')return r.fulfill({contentType:'text/html',body:html.replace('const PERSONAL_SYNC_ENABLED=false;','const PERSONAL_SYNC_ENABLED=true;')});
     return r.continue();
    }
    if(url.pathname==='/auth/v1/user')return r.fulfill({json:{id:owner,email:'qa@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false,user_metadata:{preferred_language:language}}});
    if(url.pathname.includes('/personal_generations')||url.pathname.endsWith('/between_us_personal_generations'))return r.fulfill({json:[{user_id:owner,generation}]});
    if(url.pathname.endsWith('/between_us_personal_records')){
     if(method==='GET')return r.fulfill({json:[...rows.values()]});
     assert.equal(method,'POST');const body=r.request().postDataJSON();assert.equal(body.user_id,owner);assert.equal(body.generation,1);
     writes++;rows.set(body.kind+':'+body.record_id,body);return r.fulfill({json:[body]});
    }
    if(url.pathname.startsWith('/rest/v1/'))return r.fulfill({json:{paired:false}});
    return r.abort();
   });
   await page.addInitScript(({owner,key})=>{
    if(sessionStorage.getItem('qa-initialized'))return;
    sessionStorage.setItem('qa-initialized','yes');
    sessionStorage.setItem('between-us-account-session-v1',JSON.stringify({access_token:'qa-mock-token',refresh_token:'qa-mock-refresh',expires_at:Date.now()+3600000,user:{id:owner}}));
    localStorage.setItem(key,JSON.stringify({checkins:[],tasks:{},journal:[{id:'qa-journal',text:'Synthetic local data',prompt:'QA',at:1}],commitments:[],sessions:[],name:'',mode:'personal'}));
   },{owner,key});
   await page.goto('http://localhost:8765/index.html?page=settings');
   const root=page.locator('#personal-sync-privacy');
   await root.getByRole('button',{name:labels.en[3],exact:true}).click();
   await root.getByRole('button',{name:importLabels.en[0],exact:true}).waitFor();
   assert.equal(writes,0);
   page.once('dialog',d=>d.dismiss());
   await root.getByRole('button',{name:importLabels.en[0],exact:true}).click();
   await page.waitForFunction(()=>typeof personalBridgeBusy!=='undefined'&&!personalBridgeBusy);
   assert.equal(writes,0);
   for(const lang of Object.keys(importLabels)){
    language=lang;await page.reload();
    await root.getByRole('button',{name:importLabels[lang][0],exact:true}).waitFor();
    assert.equal(await root.getAttribute('dir'),['he','ar'].includes(lang)?'rtl':'ltr');
    assert.equal(writes,0);
   }
   page.once('dialog',d=>d.accept());
   await root.getByRole('button',{name:importLabels[language][0],exact:true}).click();
   await page.waitForFunction(k=>{const e=JSON.parse(localStorage.getItem(k+':sync-v2')||'null');return e?.state?.base?.some(r=>r.record_id==='qa-journal')},key);
   assert.ok(writes>0);assert.equal(rows.get('journal:qa-journal').payload.text,'Synthetic local data');
   console.log('PASS isolated enabled-browser initial import cancel, eight languages and approval',width);
  }finally{await ctx.close()}
 }
}finally{await browser.close()}
