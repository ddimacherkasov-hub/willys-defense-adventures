// sw.js — offline cache for the packed build (pack.py fills FILES and VERSION). Cache-first; a new VERSION replaces the cache.
const VERSION = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))   /* past the browser's HTTP cache (GitHub Pages: 10 min) */).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => { if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url); u.search = '';                                 // index.html loads scripts with ?v= cache-busters
  e.respondWith(caches.match(u.href).then((r) => r || fetch(e.request))); });
