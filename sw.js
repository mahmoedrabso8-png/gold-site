// Service worker of the UAE gold site. Pages come from the network, with the last copy as a fallback offline.
// Prices (/api/) always come from the network: an old answer must never look like a new price.
const V = 'uae-gold-v11';
const PRECACHE = ['/', '/en/', '/offline.html', '/manifest.json', '/icons/icon-192x192.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  if (['/assets/', '/fonts/', '/icons/'].some(d => url.pathname.startsWith(d))) e.respondWith(asset(req));
});

async function page(req) {
  const c = await caches.open(V);
  try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
  catch { return await c.match(req) || await c.match('/offline.html'); }
}
async function asset(req) {
  const c = await caches.open(V), hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('notificationclick', e => {
  if (!e.notification.tag.startsWith('gold-target-')) return;
  const path = e.notification.data && e.notification.data.url; e.notification.close();
  if (path !== '/price-alerts/' && path !== '/en/price-alerts/') return;
  const target = new URL(path, self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws.find(x => x.url === target); return w ? w.focus() : clients.openWindow(target); }));
});
