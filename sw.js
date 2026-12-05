/* Nemu service worker. Cache name is versioned: bump V on every release so old files are dropped. */
const V = 'nemu-v4.0.0';
const ASSETS = ['./', './index.html', './style.css', './engine.js', './app.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('nemu-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// App shell: serve from cache, refresh in the background. Pages fall back to the cached shell when offline.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; // never cache the AI server, Supabase, etc.
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const copy = res.clone(); caches.open(V).then(c => c.put('./index.html', copy)); return res; }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    const net = fetch(r).then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'skip') self.skipWaiting(); });
self.addEventListener('push', e => {
  let d = { title: 'Nemu reminder', body: 'A task needs attention' };
  try { d = Object.assign(d, e.data.json()); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, tag: d.tag || 'nemu', icon: './icon-192.png', badge: './icon-192.png', data: d.data || {} }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) { c.postMessage({ type: 'notification-click', id: data.id || null }); return c.focus(); }
    return self.clients.openWindow('./' + (data.id ? '?task=' + encodeURIComponent(data.id) : ''));
  }));
});
