// ============================================================================
// service-worker.js — offline caching for Daily Activity Tracker
// ============================================================================

const CACHE_VERSION = 'v1';
const CACHE_NAME = `daily-activity-tracker-${CACHE_VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/database/db.js',
  './js/utils/date.js',
  './js/utils/dom.js',
  './js/utils/icons.js',
  './js/utils/pdf.js',
  './js/components/sheet.js',
  './js/components/checklist.js',
  './js/components/activities.js',
  './js/components/reminders.js',
  './js/components/settings.js',
  './js/components/navigation.js',
  './js/vendor/jspdf.umd.min.js',
  './assets/icons/icon-72.png',
  './assets/icons/icon-96.png',
  './assets/icons/icon-128.png',
  './assets/icons/icon-144.png',
  './assets/icons/icon-152.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-192-maskable.png',
  './assets/icons/icon-384.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
  './offline.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('daily-activity-tracker-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Cache-first for app shell assets, falling back to network, then to
// the offline fallback page for navigations.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;

      return fetch(req)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => {
          if (req.mode === 'navigate') {
            return caches.match('./offline.html');
          }
          return caches.match('./index.html');
        });
    })
  );
});
