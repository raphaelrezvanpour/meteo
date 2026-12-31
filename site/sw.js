/* Embellie : service worker. Réseau d'abord, pour ne jamais figer les prévisions ; la copie gardée sert hors connexion
   et quand GitHub Pages renvoie un fichier vide ou tronqué (200, 0 octet : ça arrive juste après une publication).
   Réponse douteuse -> copie gardée, sinon nouvel essai, sinon copie brute du dépôt (raw.githubusercontent.com). Une réponse vide n'est jamais gardée. */
const CACHE = 'embellie-v2', RAW = 'https://raw.githubusercontent.com/raphaelrezvanpour/meteo/';
const TY = { json: 'application/json', js: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
// dès l'installation, une copie saine de la page (la première visite n'est pas encore servie par ce service worker)
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(fetch(base(), { cache: 'no-cache' }).then(async r => { const b = await r.arrayBuffer(); if (r.ok && sain(b, 'index.html')) await (await caches.open(CACHE)).put(base(), new Response(b, { headers: { 'content-type': TY.html } })); }).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const base = () => self.registration.scope;
// chemin dans le site (« d/sat.json » ; « index.html » pour la page)
const chemin = (u, nav) => { const p = u.href.slice(base().length).split(/[?#]/)[0]; return nav || !p || p.endsWith('/') ? 'index.html' : p; };
// fichiers dont on garde une copie : interface et petites données
const garde = p => /\.(html|js|css|svg|png|webmanifest)$/.test(p) || /^d\/[^/]+\.json$/.test(p);
// copie brute : page, scripts et styles (branche essai, au commit publié si connu) ; données qui changent souvent (branches de données)
const brut = (p, v) => { let m;
  if ((m = /^d\/(sat\.json|bra\.json|pearome\.json|pi\.json)$/.exec(p))) return 'satpi/' + m[1];
  if ((m = /^d\/(radar\.json|pluie1h\.json)$/.exec(p))) return 'radar/' + m[1];
  if ((m = /^d\/(previsions\.json|obs\.json|plus\.json|lpn\.json|stmod\.json|skiradar\.json|montagne\.json)$/.exec(p))) return 'donnees-essai/' + m[1];
  if (!p.startsWith('d/') && /\.(html|js|css|json|svg|png|webmanifest)$/.test(p)) return (v || 'essai') + '/site/' + p;
  return null; };
// contenu acceptable ? non vide ; JSON entier ({…} ou […]) ; page avec #app
const sain = (b, p) => { const u = new Uint8Array(b), n = u.length; if (!n) return false; let i = 0, j = n - 1;
  if (p.endsWith('.json')) { while (i < n && u[i] <= 32) i++; while (j > i && u[j] <= 32) j--; return (u[i] === 123 && u[j] === 125) || (u[i] === 91 && u[j] === 93); }
  if (p.endsWith('.html')) return new TextDecoder().decode(u).includes('id="app"');
  return true; };
// réponse sûre, ou null ; on lit le contenu des fichiers texte, sinon on se fie à la taille annoncée
const verifie = async (res, p, lire) => { if (!res || res.status !== 200) return res; if (res.headers.get('content-length') === '0') return null;
  if (!lire && res.headers.get('content-length')) return res;
  try { const b = await res.clone().arrayBuffer(); return sain(b, p) ? res : null; } catch (e) { return null; } };
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !r.url.startsWith(base())) return;
  const nav = r.mode === 'navigate', p = chemin(u, nav), lire = /\.(html|js|css|json)$/.test(p), v = (/[?&]v=([0-9a-f]{7,40})(&|$)/.exec(u.search) || [])[1];
  const cle = nav ? base() : u.origin + u.pathname;
  e.respondWith((async () => {
    let res = null, err = null;
    try { res = await verifie(await fetch(r), p, lire); } catch (x) { err = x; }
    if (res) {
      if (res.ok && garde(p)) { const c = res.clone(), t = res.headers.get('content-type') || TY[p.split('.').pop()] || '';
        e.waitUntil(c.arrayBuffer().then(b => b.byteLength < 15e5 && caches.open(CACHE).then(k => k.put(cle, new Response(b, { headers: { 'content-type': t } })))).catch(() => {})); }
      return res; }
    console.warn('Embellie (sw) : ' + p + (err ? ' injoignable' : ' vide ou incomplet') + ', copie de secours');
    const k = await caches.match(cle, { ignoreSearch: true }); if (k) return k;
    if (!err) { await new Promise(t => setTimeout(t, 1000)); try { const x = await verifie(await (nav ? fetch(u.origin + u.pathname, { cache: 'reload' }) : fetch(r, { cache: 'reload' })), p, true); if (x) return x; } catch (y) {} }
    const b = brut(p, v);
    if (b) try { const x = await fetch(RAW + b, { cache: 'no-cache' }); if (x.ok) { const a = await x.arrayBuffer(); if (sain(a, p)) return new Response(a, { status: 200, headers: { 'content-type': TY[p.split('.').pop()] || 'application/octet-stream' } }); } } catch (y) {}
    if (nav) return new Response('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="8"><p style="font:16px system-ui;padding:24px 5vw;color:#5B6675">Embellie se recharge dans un instant…</p>', { status: 200, headers: { 'content-type': TY.html, 'cache-control': 'no-store' } });
    if (err) throw err;
    return new Response('', { status: 503, statusText: 'vide' });
  })());
});

/* alertes (notifications push), pour la version servie ici (GitHub Pages) ; même code que le service worker de embelliemeteo.com (public/sw.js du projet Lovable).
   Le service des alertes est toujours celui de embelliemeteo.com. */
const ALR_API = /(^|\.)embelliemeteo\.com$/.test(location.hostname) ? location.origin + '/api/alertes' : 'https://embelliemeteo.com/api/alertes';
const alrLien = d => new URL((d && /^[a-z]{2,10}$/.test(d.type || '') ? '?al=n-' + d.type : '') + (d && d.ville ? '#ville-' + d.ville : ''), base()).href;   // al : ouverture comptée (site/app.js)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { texte: e.data ? e.data.text() : '' }; }
  const o = { body: d.texte || '', icon: new URL('img/icone-192.png', base()).href, badge: 'https://embelliemeteo.com/icones/badge-96.png', lang: 'fr', data: { url: alrLien(d) } };
  if (d.tag) { o.tag = d.tag; o.renotify = true; }
  if (d.t && Date.parse(d.t)) o.timestamp = Date.parse(d.t);
  // toujours une notification visible (obligatoire sur iPhone et dans Chrome, sinon l'abonnement est coupé)
  e.waitUntil(self.registration.showNotification(d.titre || 'Embellie', o));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || alrLien(null);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async L => {
    const c = L.find(w => w.url.startsWith(base()));
    if (c) { try { await c.focus(); if (c.navigate) { await c.navigate(url); return; } } catch (x) {} }
    return self.clients.openWindow(url);
  }));
});
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    const ancien = e.oldSubscription && e.oldSubscription.endpoint;
    let s = e.newSubscription;
    if (!s) { const k = await (await fetch(ALR_API)).json(); s = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k.cle }); }
    if (ancien) await fetch(ALR_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remplacer', ancien, abonnement: s.toJSON() }) });
  })().catch(() => {}));
});
