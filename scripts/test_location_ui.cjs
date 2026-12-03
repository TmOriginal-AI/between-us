const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const read=p=>JSON.parse(zlib.gunzipSync(fs.readFileSync('location-catalogue/'+p)));
(async()=>{
 const countries=read('countries.json.gz'),il=countries.find(c=>c.code==='IL');
 const regions=read(il.region_path);
 const target='294538',region=regions.find(r=>Array.isArray(r.prefix)&&r.prefix.length===0&&read(r.path).some(p=>String(p[0])===target));
 assert(region,'Kfar HaRif region missing');
 const browser=await chromium.launch({headless:true});
 try{
 const ctx=await browser.newContext({timezoneId:'Asia/Jerusalem',viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let signup=null,profile=null,clock=null;
 let metadata={country:'Israel',region:'South',city:'Kfar HaRif',time_mode:'auto',home_zone:'Asia/Jerusalem'};
 const user=()=>({id:'11111111-1111-4111-8111-111111111111',email:'test@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:metadata});
 await ctx.route('https://zzqpzwwpevfwsotsqwyp.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),data=req.postDataJSON()||{};
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'*'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  let body={};
  if(url.pathname==='/auth/v1/signup'){signup=data;body={user:user()}}
  else if(url.pathname==='/auth/v1/user'){if(req.method()==='PUT'){profile=data.data;metadata={...metadata,...profile}}body=user()}
  else if(url.pathname.endsWith('/between_us_pair_status_v2'))body={paired:true,pair_id:'22222222-2222-4222-8222-222222222222',my_name:'Test',partner_name:'Partner',created_at:'2026-01-01T00:00:00Z',couple_zone:clock?.chosen_zone||null,personal_mode:metadata.time_mode,personal_zone:metadata.home_zone,server_now:new Date().toISOString()};
  else if(url.pathname.endsWith('/between_us_pair_clock_set'))clock=data;
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(body)});
 });
 const base='http://127.0.0.1:8765/account.html';
 await page.goto(base);await page.locator('button[data-action="signup"]').click();
 const choose=async(id,query,key)=>{await page.locator('#'+id).fill(query);await page.locator('button[data-loc-field="'+id+'"][data-loc-key="'+key+'"]').click({timeout:30000})};
 await choose('country','ישראל','IL');
 await choose('region',region.name,region.key);
 await choose('city','כפר הרי"ף',target);
 assert.match(await page.locator('#city').inputValue(),/כפר/);
 assert.match(await page.locator('#home-zone').inputValue(),/Jerusalem/);
 for(const lang of ['en','es','fr','ar','pt','ru','de','he']){
  await page.locator('#lang').selectOption(lang);
  await page.waitForFunction(()=>locDraft?.status.city==='ready');
  assert.equal(await page.evaluate(()=>locationValues().locality_key),target);
  assert.equal(await page.evaluate(()=>locationValues().country_code),'IL');
 }
 await page.locator('#zone-mode').selectOption('manual');
 await choose('home-zone','New York','America/New_York');
 assert.ok(!(await page.locator('#home-zone').inputValue()).includes('_'));
 await page.locator('#city').fill('nonexistentzzzzzz');
 assert.equal(await page.evaluate(()=>{try{locationValues();return false}catch(e){return e.message==='LOCATION_REQUIRED'}}),true);
 await choose('city','Kfar HaRif',target);
 await page.locator('#email').fill('test@example.invalid');
 await page.locator('#password').fill('TestPass123!');
 await page.locator('form[data-form="signup"] button:not([type="button"])').click();
 await page.waitForFunction(()=>mode==='login');
 assert.equal(signup.data.locality_key,target);assert.equal(signup.data.home_zone,'America/New_York');
 await page.evaluate(()=>sessionStorage.setItem('between-us-account-session-v1',JSON.stringify({access_token:'mock',refresh_token:'mock',expires_at:Date.now()+3600000})));
 await page.reload();await page.waitForFunction(()=>mode==='account');
 assert.equal(await page.evaluate(()=>locationComplete()),false);
 await choose('country','Israel','IL');await choose('region',region.name,region.key);await choose('city','Kfar HaRif',target);
 await page.locator('form[data-form="location"] button:not([type="button"])').click();
 await page.waitForFunction(()=>locationComplete()&&!busy);
 assert.equal(profile.locality_key,target);
 await page.waitForFunction(()=>locDraft?.status.city==='ready');
 await page.reload();await page.waitForFunction(()=>locDraft?.status.city==='ready');
 assert.equal(await page.evaluate(()=>locationValues().locality_key),target);
 await choose('couple-zone','New York','America/New_York');page.once('dialog',d=>d.accept());
 await page.locator('form[data-form="pairClock"] button:not([type="button"])').click();
 await page.waitForFunction(()=>!busy&&pair?.couple_zone==='America/New_York');
 assert.equal(clock.chosen_zone,'America/New_York');
 assert.deepEqual(errors,[]);
 console.log('PASS: actual catalogue, Hebrew alias, eight languages, strict selection, signup payload, existing account migration, reload, manual and couple time zones; mocked auth/RPC only.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
