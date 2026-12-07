// KORHAVEN — Service Worker
const CACHE_NAME = 'korhaven-v5.98';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/variables.css',
  './css/layout.css',
  './css/components.css',
  './css/modules.css',
  './js/utils.js',
  './js/picker.js',
  './js/store.js',
  './js/cloud.js',
  './js/pwa.js',
  './js/app.js',
  './js/dashboard.js',
  './js/habits.js',
  './js/goals.js',
  './js/finances.js',
  './js/timer.js',
  './js/notes.js',
  './js/haven.js',
  './js/logs.js',
  './js/media.js',
  './js/quotes.js',
  './js/evolution.js',
  './js/achievements.js',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/haven-brain.mp4',
  './assets/haven-orb.mp4'
];

// Install: Pre-cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Some assets failed to cache:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate: Cleanup outdated caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network-First with cache fallback
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // If external CDN (like Google Fonts, Chart.js), try network first, then cache
  if (url.origin !== location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.status === 200) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (error) {
          const cachedResponse = await cache.match(event.request);
          if (cachedResponse) return cachedResponse;
          throw error;
        }
      })
    );
    return;
  }

  // Local assets: Network first for always-updated experience, cache fallback for offline
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        // If navigating to an HTML page, return index.html
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      })
  );
});

// Web Push Notifications
self.addEventListener('push', (event) => {
  let data = { title: 'Korhaven', body: 'Lembrete de metas e hábitos!' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || './',
      noteId: data.noteId || null
    }
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Korhaven', options)
  );
});

// Notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const noteId = data.noteId;
  const scopeUrl = self.registration.scope || new URL('./', self.location.href).href;

  let targetUrl = scopeUrl;
  if (noteId) {
    targetUrl = `${scopeUrl}#notes?noteId=${encodeURIComponent(noteId)}`;
  } else if (data.url && data.url !== './') {
    const raw = String(data.url);
    if (raw.startsWith('#')) {
      targetUrl = `${scopeUrl}${raw}`;
    } else if (raw.startsWith('./#')) {
      targetUrl = `${scopeUrl}${raw.slice(2)}`;
    } else {
      targetUrl = new URL(raw, scopeUrl).href;
    }
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(scopeUrl) && !client.url.includes('service-worker.js') && 'focus' in client) {
          client.focus();
          client.postMessage({
            type: 'OPEN_FICHARIO',
            noteId: noteId,
            url: targetUrl
          });
          if ('navigate' in client) {
            return client.navigate(targetUrl).catch(() => { });
          }
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
