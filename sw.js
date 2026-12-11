const CACHE_VERSION = 'quina-v1.0.1';
const CACHE_NAME = `quina-static-${CACHE_VERSION}`;

const CORE_ASSETS = [
  './',
  './index.html',
  './cartons.html',
  './styles.css',
  './app.js',
  './cartons.js',
  './manifest.webmanifest',
  './libs/jspdf.umd.min.js',
  './img/icon.png',
  './img/logo%20horitzontal_INS_PLA.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key.startsWith('quina-static-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, fresh.clone());
        return fresh;
      } catch (err) {
        const cachedPage = await caches.match(request);
        if (cachedPage) return cachedPage;
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) {
      event.waitUntil((async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, fresh.clone());
        } catch (err) {
          // Ignora errors de xarxa en background refresh
        }
      })());
      return cached;
    }

    try {
      const fresh = await fetch(request);
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, fresh.clone());
      return fresh;
    } catch (err) {
      return Response.error();
    }
  })());
});
