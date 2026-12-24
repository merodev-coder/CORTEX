// Only the brochure is deployed. Never intercept API calls or cache user data.
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(files);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const name of await caches.keys()) {
    if (name.startsWith('cortex-preview-') && name!==version) await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  const path=url.pathname==='/'?'/index.html':url.pathname;
  if(url.origin!==location.origin || event.request.method!=='GET' || !files.includes(path))return;
  event.respondWith((async()=>{
    const cached=await (await caches.open(version)).match(path);
    if(path==='/index.html') {
      try {const res=await fetch(event.request);if(res.ok)return res;} catch {}
    }
    return cached || fetch(event.request);
  })());
});
self.addEventListener('message',event=>{
  if (event.data!=='verify')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    const checks=await Promise.all(files.map(file=>cache.match(file)));
    event.ports[0].postMessage(checks.every(Boolean));
  })());
});
