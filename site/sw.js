// Service Worker: macht die Seite installierbar (Icon, Vollbild) und startet sie auch ohne Netz.
// Immer zuerst das Netz (neue Versionen kommen sofort), der Cache ist nur der Notnagel.
// Neon und GitHub laufen nicht hier durch – nur eigene GET-Anfragen.

const CACHE = 'office-darts';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || caches.match('./')))
  );
});
