// sw.js - Service Worker for Caching and Offline Support

// Define a versioned cache name. Increment this to force an update.
const CACHE_NAME = 'chat247-cache-v1';

// List of essential files for the application shell to be pre-cached.
const URLS_TO_CACHE = [
  '/',
  '/index.html',
  '/index.tsx',
  'https://cdn.tailwindcss.com'
];

// On install, cache the application shell.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache and caching app shell');
        return cache.addAll(URLS_TO_CACHE);
      })
  );
  // Force the waiting service worker to become the active service worker.
  self.skipWaiting();
});

// On activate, clean up old, unused caches.
self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  // Take control of all clients as soon as the service worker activates.
  self.clients.claim();
});

// On fetch, serve from cache first (Cache-First strategy).
self.addEventListener('fetch', event => {
  // We only want to cache GET requests.
  if (event.request.method !== 'GET') {
    return;
  }
  
  event.respondWith(
    caches.match(event.request)
      .then(cachedResponse => {
        // If we find a match in the cache, return it.
        if (cachedResponse) {
          return cachedResponse;
        }

        // If no match, fetch from the network.
        return fetch(event.request).then(
          networkResponse => {
            // Check if we received a valid response.
            if (!networkResponse || !networkResponse.ok) {
              return networkResponse;
            }
            
            // Clone the response and cache it for future requests.
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME)
              .then(cache => {
                cache.put(event.request, responseToCache);
              });

            return networkResponse;
          }
        ).catch(error => {
          // This catch handles cases where the fetch fails (e.g., user is offline).
          console.warn('Fetch failed; user is likely offline.', event.request.url, error);
          // We don't return a custom offline page, so the browser will show its default error.
        });
      })
  );
});

// Listen for a message from the client to skip waiting and activate the new SW.
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
