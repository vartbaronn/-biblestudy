// يحفظ التطبيق وكل إصحاح فتحته ليعمل بدون إنترنت
const CACHE='bible-v17';
const FILES=['./','index.html','app.js','shapes.js','refs.js','icon-180.png','icon-192.png','icon-512.png','manifest.json','icon.svg','vandyck.js','web.js','luther.js','segond.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET') return;
  const isText=/\/(vandyck|web|luther|segond|refs)\.js$/.test(e.request.url);
  e.respondWith((async()=>{
    const c=await caches.open(CACHE), hit=await c.match(e.request);
    if(isText && hit) return hit;
    try{ const r=await fetch(e.request); if(r.ok||r.type==='opaque') c.put(e.request,r.clone()); return r }
    catch(err){ if(hit) return hit; throw err }
  })());
});
