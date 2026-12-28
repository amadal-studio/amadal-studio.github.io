// Offline copy of the app. Run "node tools/release.mjs" after changing any file, so BUILD and FILES match it.
const BUILD='b6b639d8e2d2';
const FILES=["index.html","manifest.webmanifest","app/arrange.js","app/boot.js","app/catalogue.js","app/charts.js","app/cuts.js","app/deliver.js","app/export.js","app/format.js","app/graph.js","app/media.js","app/motion.js","app/panel.js","app/pwa.js","app/resize.js","app/scrub.js","app/shapes.js","app/simple.js","app/space.js","app/start.js","app/store.js","app/templates.js","app/text.js","app/timeline.js","lib/mediabunny-1.66.8.min.js","lib/mediabunny-aac-encoder-1.66.8.min.js","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png"];
const CACHE='amadal-app-'+BUILD,SHELL=new URL('./',self.location).href;
const urls=()=>FILES.map(f=>new URL(f,SHELL).href);

// The new version is downloaded completely before it can replace the old one.
self.addEventListener('install',e=>e.waitUntil((async()=>{
 let cache=await caches.open(CACHE);
 await cache.addAll(urls().map(u=>new Request(u,{cache:'reload'})))
})()));
// Runs on the first visit, or after the person pressed "Save and update". Project data is not in these caches.
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(let k of await caches.keys())if(k.startsWith('amadal-app-')&&k!==CACHE)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('message',e=>{
 if(e.data==='activate')self.skipWaiting();
 if(e.data==='verify')e.waitUntil((async()=>{
  let cache=await caches.open(CACHE),found=await Promise.all(urls().map(u=>cache.match(u)));
  e.ports[0].postMessage(found.length>0&&found.every(r=>r?.ok))
 })())
});
self.addEventListener('fetch',e=>{
 let url=new URL(e.request.url);
 if(e.request.method!=='GET'||!url.href.startsWith(SHELL))return;
 let page=e.request.mode==='navigate'&&[SHELL,SHELL+'index.html'].includes(url.origin+url.pathname);
 e.respondWith((async()=>{
  let cache=await caches.open(CACHE);
  return await cache.match(page?SHELL+'index.html':e.request,{ignoreSearch:true})||fetch(e.request)
 })())
});
