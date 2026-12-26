/* Service worker — cache app shell + réception Web Push. */
const CACHE = 'homeflow-v62';
const SHELL = ['/', '/index.html', '/styles.css', '/app.js', '/manifest.webmanifest',
  '/icons/icon-192.png?v=5', '/icons/icon-512.png?v=5', '/icons/badge-192.png?v=1'];

self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/')) return; // toujours le réseau pour les données
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html')))
  );
});
self.addEventListener('push', (e) => {
  let data = { title: 'HomeFlow', body: 'Petit rappel de la famille.', url: '/' };
  try { data = { ...data, ...e.data.json() }; } catch (_) { if (e.data) data.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    /* Badge monochrome (silhouette des trois barres) : Android l'affiche
       à la place du « F » gris, sans grande icône couleur en double. */
    badge: '/icons/badge-192.png?v=1',
    tag: data.tag || 'homeflow',
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url: data.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) { client.navigate(target); return client.focus(); }
      }
      return clients.openWindow(target);
    })
  );
});

/* Le navigateur peut renouveler l'abonnement : on prévient l'appli ouverte
   pour qu'elle ré-enregistre le nouvel abonnement sur le serveur. */
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    let sub = e.newSubscription || null;
    if (!sub && e.oldSubscription) {
      try {
        sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: e.oldSubscription.options.applicationServerKey,
        });
      } catch (_) { /* l'appli réparera au prochain « Activer » */ }
    }
    const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of list) {
      client.postMessage({ type: 'push-subscription-changed', subscription: sub ? sub.toJSON() : null });
    }
  })());
});
