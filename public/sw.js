// Offline copy of the site. The server adds VERSION and FILES above this line.
self.addEventListener('install',e=>e.waitUntil(caches.open('dt-'+VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('dt-')&&x!=='dt-'+VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api')||u.pathname.includes('/api/')||u.pathname.endsWith('/healthz'))return; // accounts and results always use the network
  e.respondWith(caches.open('dt-'+VERSION).then(async c=>{const hit=await c.match(e.request.mode==='navigate'?new URL('./',self.location).pathname:u.pathname);return hit||fetch(e.request)}))});
