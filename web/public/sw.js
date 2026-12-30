/* Service worker — cache app shell + réception Web Push. */
const CACHE = 'homeflow-v110';
const SHELL = ['/', '/index.html', '/styles.css?v=2026-12-30-179', '/app.js?v=2026-12-30-179', '/manifest.webmanifest?v=179',
  '/icons/icon-192.png?v=7', '/icons/icon-512.png?v=7'];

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
  if (e.request.destination === 'image' && url.origin !== self.location.origin) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === 'opaque') c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: e.request.mode === 'navigate' ? 'no-store' : 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html')))
  );
});
self.addEventListener('push', (e) => {
  let data = { title: '🏠 HomeFlow', body: 'Petit rappel de la famille.', url: '/' };
  try { data = { ...data, ...e.data.json() }; } catch (_) { if (e.data) data.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    /* Logo couleur en icône et en badge, comme avant : יונתן préfère
       les deux icônes au « F » gris d'Android. */
    icon: '/icons/icon-192.png?v=5',
    badge: '/icons/icon-192.png?v=5',
    tag: data.tag || 'homeflow',
    renotify: true,
    vibrate: [200, 100, 200],
    actions: Array.isArray(data.actions) ? data.actions : [],
    data: { url: data.url || '/', taskId: data.taskId || null,
      occurrenceDueAt: data.occurrenceDueAt || null },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  /* Boutons Android « oui / non » (récupérer לירוי) : réponse directe
     sans ouvrir l'appli, avec le cookie de session. iPhone n'a pas
     ces boutons en web push : le tap ouvre l'écran de réponse. */
  if ((e.action === 'pickup-yes' || e.action === 'pickup-no')
      && e.notification.data && e.notification.data.taskId) {
    e.waitUntil((async () => {
      try {
        const res = await fetch('/api/tasks/' + e.notification.data.taskId + '/pickup-answer', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer: e.action === 'pickup-yes' ? 'yes' : 'no',
            occurrenceDueAt: e.notification.data.occurrenceDueAt }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error('pickup-answer ' + res.status);
        await self.registration.showNotification((data && data.notificationTitle) || '✅ HomeFlow', {
          body: (data && data.message) || 'HomeFlow',
          icon: '/icons/icon-192.png?v=5', badge: '/icons/icon-192.png?v=5',
          tag: 'pickup-answer-' + e.notification.data.taskId, renotify: true,
          data: { url: '/' },
        });
      } catch (_) {
        const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of list) {
          if ('focus' in client) { client.navigate(target); return client.focus(); }
        }
        return clients.openWindow(target);
      }
    })());
    return;
  }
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
    /* Appli fermée aussi : on ré-enregistre directement le nouvel
       abonnement sur le serveur avec le cookie de session, sinon
       l'enfant ne reçoit plus rien jusqu'à la prochaine ouverture. */
    if (sub) {
      try {
        await fetch('/api/push/subscribe', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });
      } catch (_) { /* l'appli resynchronisera à l'ouverture */ }
    }
    const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of list) {
      client.postMessage({ type: 'push-subscription-changed', subscription: sub ? sub.toJSON() : null });
    }
  })());
});
