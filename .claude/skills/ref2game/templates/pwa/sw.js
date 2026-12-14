// sw.js — offline cache for the packed build (pack.py fills FILES and VERSION). Cache-first; a new VERSION replaces the cache.
const VERSION = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(VERSION);
  try {
    // Cache every location for offline travel without hundreds of concurrent downloads.
    for (let i = 0; i < FILES.length; i += 12) {
      await cache.addAll(FILES.slice(i, i + 12).map(f => new Request(f, { cache: 'reload' })));
    }
  } catch (error) {
    await caches.delete(VERSION);
    throw error;
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('wda-') && k !== VERSION).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => { if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url); u.search = '';                                 // index.html loads scripts with ?v= cache-busters
  e.respondWith(caches.match(u.href, { cacheName: VERSION }).then((r) => r || fetch(e.request))); });
