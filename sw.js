// Second LookFx service worker: opens instantly and works offline for the app itself.
// Pages: network first (always the latest version), cached copy if offline. Other files: cached, refreshed in the background.
// Never caches /api (AI reviews, prices, billing) or other websites.
const CACHE = 'slfx-v42';
const CORE = ['/', '/manifest.json', '/icon-192.png?v=3', '/icon-512.png?v=3', '/apple-touch-icon.png?v=3', '/legal.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/_vercel/') || url.pathname.startsWith('/admin')) return;
  if (req.mode === 'navigate') {
    const home = url.pathname === '/' || url.pathname === '/index.html';
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(home ? '/' : url.pathname, copy)); } return r; })
      .catch(() => caches.match(home ? '/' : url.pathname).then(r => r || caches.match('/'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
