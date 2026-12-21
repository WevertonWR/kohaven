// KORHAVEN — Service Worker
const CACHE_NAME = 'korhaven-v7.43';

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
  './js/workouts.js',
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

  // External CDN (Google Fonts, Chart.js): Cache-first with background refresh
  if (url.origin !== location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        const netPromise = fetch(event.request).then((res) => {
          if (res && res.status === 200) cache.put(event.request, res.clone());
          return res;
        }).catch(() => cached);
        return cached || netPromise;
      })
    );
    return;
  }

  // HTML, JS e CSS locais: Network-First (sempre baixa a versão mais nova ao abrir no celular/PC; usa cache só se estiver offline)
  const isCodeAsset = event.request.mode === 'navigate' || /\.(html|js|css)(\?|$)/i.test(url.pathname);
  if (isCodeAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkResponse = await fetch(event.request, { cache: 'no-cache' });
          if (networkResponse && networkResponse.status === 200) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (err) {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          if (event.request.mode === 'navigate') return caches.match('./index.html');
          throw err;
        }
      })
    );
    return;
  }

  // Imagens/mídias locais: Stale-While-Revalidate (instantâneo no mobile)
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);
      const netPromise = fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          cache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      }).catch(() => cached);
      return cached || netPromise;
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

  event.waitUntil((async () => {
    // Deduplicação forte: se já existe notificação com o mesmo título/corpo nos últimos minutos, substitui em vez de empilhar
    let tag = data.tag || '';
    try {
      const existing = await self.registration.getNotifications();
      const same = existing.find(n => n.title === (data.title || 'Korhaven') && (n.body || '') === (data.body || ''));
      if (same && same.tag) tag = same.tag;
    } catch (e) { }
    if (!tag) tag = `kh_${String(data.title || 'alert').slice(0, 32)}`;
    const options = {
      body: data.body,
      icon: 'assets/icon-192.png',
      badge: 'assets/icon-192.png',
      vibrate: [100, 50, 100],
      tag,
      renotify: false,
      data: {
        url: data.url || './',
        noteId: data.noteId || null,
        speakTitle: data.title || 'Korhaven',
        speakBody: data.body || ''
      }
    };
    return self.registration.showNotification(data.title || 'Korhaven', options);
  })());
});

// Notification click
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const noteId = data.noteId;
  const scopeUrl = self.registration.scope || new URL('./', self.location.href).href;

  const speakText = [data.speakTitle, data.speakBody].filter(Boolean).join('. ');
  let targetUrl = scopeUrl;
  if (noteId) {
    targetUrl = `${scopeUrl}#notes?noteId=${encodeURIComponent(noteId)}${speakText ? `&speak=${encodeURIComponent(speakText)}` : ''}`;
  } else if (data.url && data.url !== './') {
    const raw = String(data.url);
    if (raw.startsWith('#')) {
      targetUrl = `${scopeUrl}${raw}`;
    } else if (raw.startsWith('./#')) {
      targetUrl = `${scopeUrl}${raw.slice(2)}`;
    } else {
      targetUrl = new URL(raw, scopeUrl).href;
    }
    if (speakText && targetUrl.includes('#')) {
      targetUrl += (targetUrl.includes('?') ? '&' : '?') + `speak=${encodeURIComponent(speakText)}`;
    }
  } else if (speakText) {
    targetUrl = `${scopeUrl}#haven?speak=${encodeURIComponent(speakText)}`;
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(scopeUrl) && !client.url.includes('service-worker.js') && 'focus' in client) {
          client.focus();
          client.postMessage({
            type: 'OPEN_FICHARIO',
            noteId: noteId,
            url: targetUrl,
            speakTitle: data.speakTitle || '',
            speakBody: data.speakBody || ''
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
