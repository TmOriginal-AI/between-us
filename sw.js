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
self.addEventListener('fetch',event=>{const kind=route(event.request);if(!kind)return;
 if(kind==='asset'){event.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(event.request.url)||fetch(event.request)})());return}
 event.respondWith((async()=>{try{return await fetch(event.request)}catch(e){if(kind==='account')return new Response('Between Us requires an internet connection to sign in.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});const c=await caches.open(CACHE);const page=await c.match(shell);if(page)return page;return new Response('Between Us is offline. Connect to the internet and reopen the app.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}})());
});
