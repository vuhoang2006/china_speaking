const CACHE_NAME = 'cn-speaking-static-v11';
const STATIC_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './stt-engine.js',
  './tts-engine.js',
  './pinyin-analyzer.js',
  './chinese-knowledge.js',
  './firebase-config.js',
  './sync-engine.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only cache same-origin static files; never cache API, audio, or external requests
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;
  if (request.destination === 'audio' || request.destination === 'video') return;

  // Network-first for static assets so updates deploy immediately, falling back to cache offline
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
