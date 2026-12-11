/* Embellie : service worker minimal. Réseau d'abord, pour ne jamais figer les prévisions ;
   la copie gardée ne sert que hors connexion. */
const CACHE = 'embellie-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    // on ne garde que les petits fichiers de l'interface, pas les grosses cartes
    if (res.ok && /\.(html|js|css|svg|png|webmanifest)$|\/$/.test(new URL(r.url).pathname)) { const c = res.clone(); caches.open(CACHE).then(k => k.put(r, c)); }
    return res;
  }).catch(() => caches.match(r)));
});
