'use strict';
// QA patch: refresh precached modules on update for fresh-device preference restoration.
const CACHE='between-us-shell-0.10.6',PREFIX='between-us-shell-';
const scope=new URL(self.registration.scope);
const shell=new URL('index.html',scope).href;
const assets=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','personal-sync-core.mjs','personal-sync-client.mjs','personal-sync-bridge.mjs','personal-sync-conflicts.mjs','personal-sync-release.mjs','personal-sync-privacy.mjs','personal-sync-coordination.mjs','personal-sync-retention.mjs','personal-sync-consent.mjs','personal-sync-erase.mjs','personal-sync-generation.mjs','personal-sync-atomic-erase.mjs'].map(p=>new URL(p,scope).href);
const allowedAssets=new Set(assets);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(assets.map(u=>new Request(u,{cache:'reload',credentials:'omit'}))))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
function route(request){if(request.method!=='GET')return null;const u=new URL(request.url);if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return null;
 if(request.mode==='navigate'){
  const relative=u.pathname.slice(scope.pathname.length);
  if(relative!==''&&relative!=='index.html'&&relative!=='account.html')return null;
  const allowed=relative==='account.html'?['v','view','day','next']:['v','page','offline'];
  if([...u.searchParams.keys()].some(k=>!allowed.includes(k)))return null;
  return relative==='account.html'?'account':'home';
 }
 return allowedAssets.has(u.href)&&u.href!==shell?'asset':null;
}
// This document never displays account content or reads authentication storage.
// A successful network probe only retries the normal, protected navigation.
function offlineAccountResponse(){
 const page=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Between Us</title>
<style>html{color-scheme:light;background:#f7f4ee;color:#302821;font:16px system-ui,sans-serif}body{min-height:100vh;display:grid;place-items:center;margin:0;padding:24px;box-sizing:border-box}main{background:#fffdf9;border:1px solid #e6ddd1;border-radius:24px;max-width:420px;width:100%;box-sizing:border-box;padding:32px;text-align:center}h1{font-size:24px;margin:0 0 12px}p{line-height:1.65}button{font:inherit;font-weight:600;background:#e9ded3;color:#302821;border:1px solid #d9cabe;border-radius:14px;padding:13px 24px;cursor:pointer}button:disabled{opacity:.65;cursor:wait}#status{min-height:1.5em;color:#665950;font-size:14px}</style></head>
<body><main><h1>Between Us</h1><p id="message">Between Us requires an internet connection to sign in.</p><button id="retry" type="button">Try again</button><p id="status" role="status" aria-live="polite"></p></main>
<script>
(function(){
 const labels={
 he:['Between Us זקוקה לחיבור לאינטרנט כדי לאמת את ההתחברות.','נסה שוב','בודק את החיבור…','החיבור עדיין לא זמין. ננסה שוב כשהרשת תחזור.'],
 en:['Between Us requires an internet connection to sign in.','Try again','Checking the connection…','The connection is not ready. Try again when it is available.'],
 es:['Between Us necesita conexión a Internet para iniciar sesión.','Intentar de nuevo','Comprobando la conexión…','La conexión aún no está disponible.'],
 fr:['Between Us nécessite une connexion Internet pour se connecter.','Réessayer','Vérification de la connexion…','La connexion n’est pas encore disponible.'],
 ar:['يحتاج Between Us إلى اتصال بالإنترنت لتسجيل الدخول.','حاول مجددًا','جارٍ التحقق من الاتصال…','الاتصال غير متاح بعد.'],
 pt:['Between Us precisa de uma ligação à Internet para iniciar sessão.','Tentar novamente','A verificar a ligação…','A ligação ainda não está disponível.'],
 ru:['Для входа в Between Us необходимо подключение к Интернету.','Повторить','Проверяем подключение…','Подключение пока недоступно.'],
 de:['Between Us benötigt eine Internetverbindung zur Anmeldung.','Erneut versuchen','Verbindung wird geprüft…','Die Verbindung ist noch nicht verfügbar.']
 };
 let lang=(navigator.language||'en').split('-')[0].toLowerCase();
 try{const saved=localStorage.getItem('between-us-language-v1');if(Object.hasOwn(labels,saved))lang=saved}catch(e){}
 if(!Object.hasOwn(labels,lang))lang='en';
 const L=labels[lang],button=document.getElementById('retry'),status=document.getElementById('status');
 document.documentElement.lang=lang;document.documentElement.dir=['he','ar'].includes(lang)?'rtl':'ltr';
 document.getElementById('message').textContent=L[0];button.textContent=L[1];
 let busy=false,attempts=0,reloading=false;
 const retryKey='between-us-offline-retry-v1';
 function autoReloadAllowed(){
  try{
   const now=Date.now(),prior=JSON.parse(sessionStorage.getItem(retryKey)||'null');
   const count=prior&&now-prior.at<60000?prior.count:0;
   if(count>=3)return false;
   sessionStorage.setItem(retryKey,JSON.stringify({at:now,count:count+1}));return true;
  }catch(e){return true}
 }
 async function retry(manual=false){
  if(busy||reloading||(!manual&&(!navigator.onLine||document.visibilityState==='hidden')))return;
  busy=true;button.disabled=true;status.textContent=L[2];
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await fetch(location.href,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
   if(response.ok&&(manual||autoReloadAllowed())){reloading=true;location.reload();return}
   status.textContent=L[3];
  }catch(e){status.textContent=L[3]}
  finally{clearTimeout(timer);busy=false;if(!reloading)button.disabled=false}
 }
 button.addEventListener('click',()=>retry(true));
 window.addEventListener('online',()=>retry());
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')return retry()});
 setTimeout(()=>retry(),1200);
 const interval=setInterval(()=>{if(++attempts>6){clearInterval(interval);return}retry()},5000);
})();
</script></body></html>`;
 return new Response(page,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'"}});
}
self.addEventListener('fetch',event=>{const kind=route(event.request);if(!kind)return;
 if(kind==='asset'){event.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(event.request.url)||fetch(event.request)})());return}
 event.respondWith((async()=>{try{return await fetch(event.request)}catch(e){if(kind==='account')return offlineAccountResponse();const c=await caches.open(CACHE);const page=await c.match(shell);if(page)return page;return new Response('Between Us is offline. Connect to the internet and reopen the app.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}})());
});
