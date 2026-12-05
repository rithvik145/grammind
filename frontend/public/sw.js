/* GRAMMIND offline shell: network first, saved copy when the network is gone.
   Scheme lists, regions and listings are saved separately by the app itself (localStorage). */
const CACHE = 'grammind-shell-v2'; // bump when public files move, so old copies are dropped

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') { const shell = await caches.match(self.registration.scope); // the site's start page, also under a sub-folder if (shell) return shell; }
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    })
  );
});
