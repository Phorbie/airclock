// Air Clock service worker: the clock keeps working offline.
// Hashed assets are cached forever; pages are network-first with the cache as
// a fallback. Weather, version checks and /api/ always go to the network.
const CACHE = 'air-clock-v2';
const PRECACHE = ['/', '/presets', '/manifest.webmanifest', '/favicon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname === '/version.json') return;
  // Pairing and calendars are live: never from the cache. Place search files
  // keep a day in the browser's own cache.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/places/')) return;

  if (url.pathname.startsWith('/_astro/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: the query and hash carry the design, so cache by path only.
  const key = req.mode === 'navigate' ? url.pathname : req;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit || caches.match('/'))),
  );
});
