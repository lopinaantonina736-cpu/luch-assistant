const CACHE_NAME = 'luch-shell-v19-diary2';
const SHELL = ['/', '/static/styles.css?v=1.9.0-botanical-diary2', '/static/app.js?v=1.9.0-diary1', '/static/diary-leaf.svg',
  '/static/manifest.webmanifest', '/static/lotus-pond.webp',
  '/static/botanical-corner.svg', '/static/botanical-side.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('luch-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  if (url.origin === self.location.origin) {
    event.respondWith(caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => caches.match('/'));
    }));
  }
});
