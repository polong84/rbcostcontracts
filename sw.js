/* RB Cost & Contracts – app service worker.
   Network-first for the (encrypted) report so every launch shows the latest published version;
   cached copy is used only when offline. Nothing unencrypted is ever stored. */
const VERSION = 'rb-app-v1';
const CORE = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
  '/icon-maskable-192.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon-32.png'];
const CDN = 'https://cdnjs.cloudflare.com/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App pages: always try the network first, fall back to the last protected copy when offline
  if (req.mode === 'navigate' || (url.origin === location.origin && (url.pathname === '/' || url.pathname === '/index.html'))) {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('/', copy)); }
        return res;
      }).catch(() => caches.match('/', { ignoreSearch: true }))
    );
    return;
  }

  // Chart library from cdnjs: cache-first so charts also work offline
  if (req.url.startsWith(CDN)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // Icons & manifest: serve from cache, refresh in the background
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
