// ServX customer app service worker.
// Caches the app shell and build files so the app opens quickly.
// Never caches API responses or guest/bill data.
const VERSION = 'servx-app-v2';
const SHELL = ['/app', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Other origins (the API) go straight to the network.
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/')) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

// Only the /app entry page is kept for offline use. Other pages hold guest
// data, so they are never stored.
async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  const url = new URL(req.url);
  try {
    const res = await fetch(req);
    if (res.ok && url.pathname === '/app') cache.put('/app', res.clone());
    return res;
  } catch {
    const fallback = await cache.match('/app');
    return fallback || Response.error();
  }
}
