// Service worker for /admin/ only. It keeps the admin *page* (HTML, CSS, JS, fonts) on the device so the
// panel opens instantly even on a slow connection. API answers (your data) are never stored here.
const CACHE = 'sb-admin-shell-v1';
const SHELL = '/admin/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // The page itself: answer from the device at once, and fetch the latest copy for next time.
  if (req.mode === 'navigate' && (url.pathname === '/admin/' || url.pathname === '/admin/index.html')) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(SHELL);
      const net = fetch(req).then((r) => { if (r.ok) { c.put(SHELL, r.clone()); e.waitUntil(r.clone().text().then((html) => prune(c, html))); } return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    }));
    return;
  }
  // Versioned files (their names change on every update): keep them, so an older page still finds its files.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
  }
});

// Drop old versioned CSS/JS that the latest page no longer uses (fonts are kept).
async function prune(c, html) {
  for (const k of await c.keys()) {
    const p = new URL(k.url).pathname;
    if (/^\/assets\/[^/]+\.(js|css)$/.test(p) && !html.includes(p)) await c.delete(k);
  }
}
