/*
 * Hardware Explorer's service worker: after one visit with a connection, the pages you opened,
 * and the compiler once it has been used, keep working offline.
 *
 * - The page itself (index.html): from the network when there is one, so a new version arrives
 *   at once; from the cache when offline.
 * - Built files under assets/ have their content's hash in their names, and the compiler's files
 *   are fetched with their hash as ?v=, so a cached copy is always the right one: cache first.
 * - Everything else from this site (sketches, datasheets, the compiler's manifest): network
 *   first, cache when offline.
 * Requests to other sites are left alone.
 */
const CACHE = 'hardware-explorer-v1';

self.addEventListener('install', (event) => {
  // The page, so a reload works offline even before anything else is cached.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(self.registration.scope))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const immutable = (url) =>
  url.pathname.includes('/assets/') ||
  (url.pathname.includes('/compiler/') && url.searchParams.has('v'));

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, key) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put(key, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await caches.match(key, { ignoreSearch: key !== request });
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Range requests (media) are answered by the network only.
  if (request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    // Every route is the same page (hash routing): keep one copy, under the scope's URL.
    event.respondWith(networkFirst(request, self.registration.scope));
    return;
  }
  event.respondWith(immutable(url) ? cacheFirst(request) : networkFirst(request, request));
});
