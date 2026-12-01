// AJ NOUN CBT INTELLIGENCE — service worker: static cache + offline page shell
const CACHE = 'ajcbt-v1';
const STATIC = [
  '/public/app.css', '/public/app.js', '/public/icon.svg',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/public/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match('/public/icon.svg'))));
    return;
  }
  if (url.pathname.startsWith('/api/')) return; // API always network — never cache stale exam data
  // pages: network-first with offline fallback
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((hit) => hit || new Response(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><link rel="stylesheet" href="/public/app.css"></head><body><section style="padding:40px 16px;max-width:520px;margin:0 auto"><div class="card pad"><h1>You are offline</h1><p class="muted">Exam answers you have already given are safe on this device and will sync when you reconnect. AI features and this page need a connection.</p><a class="btn" href="/dashboard">Retry</a></div></section></body></html>',
    { headers: { 'content-type': 'text/html; charset=utf-8' } }
  ))));
});
