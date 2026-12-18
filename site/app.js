{
// animations du ciel : affichées figées, lancées seulement quand la page est chargée et que l'affichage est fluide (sinon saccades au démarrage)
(() => { const h = document.documentElement; let ok = false; const go = () => { if (!ok) { ok = true; h.classList.add('anim-ok'); } };
  const mesure = () => { let n = 0, a = performance.now(); const t0 = a; const f = t => { const dt = t - a; a = t; n = dt < 24 ? n + 1 : 0; if (n >= 24 || t - t0 > 6000) return go(); requestAnimationFrame(f); }; requestAnimationFrame(f); };
  const pret = () => Promise.all([document.fonts ? document.fonts.ready.catch(() => {}) : 0, new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true }))]).then(() => (window.requestIdleCallback ? new Promise(r => requestIdleCallback(r, { timeout: 1500 })) : 0)).then(mesure);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; pret(); setTimeout(go, 12000); })();
const { html: html0, render, useState, useEffect, useRef, useMemo } = htmPreact;
const NB = ' ', fr = n => String(n).replace('.', ',').replace('-', '−'), cl = (v, a, b) => Math.max(a, Math.min(b, v));
const at = (a, t) => { t = cl(t, 0, a.length - 1); const k = Math.min(a.length - 2, Math.floor(t)), f = t - k; return a[k] * (1 - f) + a[k + 1] * f; };
const smooth = a => a.map((v, k) => (a[Math.max(0, k - 1)] + 2 * v + a[Math.min(a.length - 1, k + 1)]) / 4), sum = a => a.reduce((x, y) => x + y, 0);
const curve = pts => pts.map((p, k) => { if (!k) return 'M' + p; const a = pts[Math.max(0, k - 2)], b = pts[k - 1], d = pts[Math.min(pts.length - 1, k + 1)]; return 'C' + [b[0] + (p[0] - a[0]) / 6, b[1] + (p[1] - a[1]) / 6, p[0] - (d[0] - b[0]) / 6, p[1] - (d[1] - b[1]) / 6, p[0], p[1]].map(n => n.toFixed(2)).join(' '); }).join('');
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI, Y1 = my(51.5);
const Ic = ({ n, s = 36, a = '', v = false }) => v ? html`<span class="icv" style=${`position:relative;display:block;flex:none;width:${s}px;height:${s}px`} title="Vent fort"><img src=${'img/' + n + '.svg'} alt=${a} width=${s} height=${s} style="display:block"/><img src="img/vent.svg" alt="vent fort" width=${Math.round(s * .45)} height=${Math.round(s * .45)} style=${`position:absolute;right:${-Math.round(s * .14)}px;bottom:${-Math.round(s * .04)}px`}/></span>` : html`<img src=${'img/' + n + '.svg'} alt=${a} width=${s} height=${s} style="display:block;flex:none"/>`;
const VF = 70;   // rafales à partir desquelles on signale le vent fort (km/h)
const mem = (k, d) => { try { return JSON.parse(localStorage.getItem('embellie-' + k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem('embellie-' + k, JSON.stringify(v)); } catch {} };
/* ---------- Application mobile Embellie (Android, iOS : Capacitor 8, dossier app/ de la branche app) ----------
   L'appli ouvre ce site (embelliemeteo.com) dans sa vue web et y ajoute le natif. Tout ce bloc ne fait RIEN hors de l'appli
   (pas de window.Capacitor natif : NATIF = null) ; ailleurs dans ce fichier, chaque ajout pour l'appli est derrière « NATIF ».
   Les plugins sont appelés directement par le pont de Capacitor (nativePromise, nativeCallback), sans paquet npm dans le site :
     • position : navigator.geolocation et navigator.permissions (géolocalisation) passent par le plugin Geolocation
       (une seule demande d'autorisation, celle du téléphone) ;
     • liens vers d'autres sites et window.open : navigateur intégré (plugin Browser) ; partage : feuille de partage du téléphone ;
     • iPhone : la page va jusqu'en bas de l'écran (viewport-fit=cover) ; bouton retour d'Android : ferme la fenêtre ouverte,
       sinon page précédente, sinon l'appli passe en arrière-plan ;
     • notifications d'alertes (Firebase) : jeton FCM, autorisation demandée seulement quand on active les alertes (page Alertes,
       Neige à Noël), jamais au lancement ; toucher une notification ouvre la ville ;
     • publicité AdMob : consentement RGPD (UMP de Google) puis interstitiels, jamais au lancement, au plus PUB.parJour par jour,
       espacés de PUB.ecart, jamais sur la page Alertes ni par-dessus une fenêtre ouverte. Identifiants de TEST de Google dans la
       version de test Android (et si localStorage « embellie-pub-essai » = true), vrais identifiants sinon.
       Pub à l'ouverture (comme Entre Potes) : au démarrage de l'appli seulement (pas au retour), jamais à la toute première ouverture,
       ni quand on arrive par une notification ou sur Alertes / Neige à Noël ; au plus PUB.ouvParJour par jour ; 3 min d'écart avec
       toute autre pub (même d'un démarrage à l'autre) ; abandonnée si elle n'est pas chargée en PUB.ouvAttente ms. */
const PUB = {
  android: 'ca-app-pub-6047115060954947/5256958735', ios: 'ca-app-pub-6047115060954947/3257481350',
  essai: { android: 'ca-app-pub-3940256099942544/1033173712', ios: 'ca-app-pub-3940256099942544/4411468910' },
  /* pub à l'ouverture de l'appli (blocs « Annonce à l'ouverture » d'AdMob ; identifiants de TEST de Google dans la version de test) */
  ouv: { android: 'ca-app-pub-6047115060954947/8908217103', ios: 'ca-app-pub-6047115060954947/8855091267' },
  ouvEssai: { android: 'ca-app-pub-3940256099942544/9257395921', ios: 'ca-app-pub-3940256099942544/5575463023' },
  ecart: 3 * 60e3, parJour: 2, apresLancement: 3 * 60e3, ouvParJour: 2, ouvAttente: 4000,
};
const NATIF = (() => {
  const C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform() || typeof C.nativePromise !== 'function') return null;
  const OS = C.getPlatform(), appel = (p, m, o) => C.nativePromise(p, m, o || {}),
    ecoute = (p, ev, f) => { try { C.nativeCallback(p, 'addListener', { eventName: ev }, f); } catch (e) { console.warn('appli :', p, ev, e); } },
    lit = (k, d) => { try { const v = JSON.parse(localStorage.getItem('embellie-' + k)); return v == null ? d : v; } catch (e) { return d; } },
    garde = (k, v) => { try { localStorage.setItem('embellie-' + k, JSON.stringify(v)); } catch (e) {} },
    h = document.documentElement, debut = Date.now();
  h.classList.add('emb-app', 'emb-' + OS);
  setTimeout(() => appel('SplashScreen', 'hide', { fadeOutDuration: 250 }).catch(() => {}), 300);
  /* iPhone : la vue web commence sous la barre d'état (StatusBar overlaysWebView: false) ; viewport-fit=cover donne la marge du bas
     (barre d'accueil) à env(safe-area-inset-bottom), déjà utilisée par la barre de navigation du site */
  if (OS === 'ios') { const m = document.querySelector('meta[name="viewport"]'); if (m && !/viewport-fit/.test(m.content)) m.content += ',viewport-fit=cover'; }

  /* ----- position (plugin Geolocation) ----- */
  try {
    const G = navigator.geolocation, P = navigator.permissions;
    const pos = p => ({ coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy, altitude: p.coords.altitude ?? null, altitudeAccuracy: p.coords.altitudeAccuracy ?? null, heading: p.coords.heading ?? null, speed: p.coords.speed ?? null }, timestamp: p.timestamp || Date.now() });
    /* localisation du téléphone coupée (GPS) : OS-PLUG-GLOC-0007 « services not enabled », 0009 activation refusée, 0016 réglages, 0017 GPS et réseau coupés */
    const gpsOff = t => /GLOC-00(07|09|16|17)|not enabled|turned off|location settings/i.test(t);
    const erreur = e => { const t = String(e && e.code || '') + ' ' + String(e && e.message || e || ''), off = gpsOff(t); return { code: !off && /denied|refus|permission|not authorized|disabled/i.test(t) ? 1 : !off && /time/i.test(t) ? 3 : 2, gpsOff: off, message: t, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }; };
    /* Android : si la localisation est coupée, une 2e demande en haute précision fait afficher par le système la fenêtre « Activer la localisation ? » */
    const cur = (ok, ko, o) => { o = o || {}; const dem = hp => appel('Geolocation', 'getCurrentPosition', { enableHighAccuracy: hp, timeout: o.timeout || 15000, maximumAge: o.maximumAge || 0 });
      dem(!!o.enableHighAccuracy).catch(e => OS === 'android' && !o.enableHighAccuracy && erreur(e).gpsOff ? dem(true) : Promise.reject(e)).then(p => ok && ok(pos(p)), e => ko && ko(erreur(e))); };
    if (G) Object.defineProperty(G, 'getCurrentPosition', { value: cur, configurable: true, writable: true });
    if (P && P.query) { const q = P.query.bind(P);
      Object.defineProperty(P, 'query', { configurable: true, writable: true, value: d => d && d.name === 'geolocation'
        ? appel('Geolocation', 'checkPermissions').then(r => ({ state: r.location === 'granted' || r.coarseLocation === 'granted' ? 'granted' : r.location === 'denied' ? 'denied' : 'prompt', onchange: null }), () => ({ state: 'prompt', onchange: null }))
        : q(d) }); }
  } catch (e) { console.warn('appli : position', e); }

  /* ----- liens vers d'autres sites : navigateur intégré ; partage ----- */
  const NOTRE = /^(www\.)?embelliemeteo\.com$/i;
  const externe = u => { try { const x = new URL(u, document.baseURI); return /^https?:$/.test(x.protocol) && !NOTRE.test(x.hostname) && x.hostname !== location.hostname ? x.href : null; } catch (e) { return null; } };
  const ouvre = u => appel('Browser', 'open', { url: u, presentationStyle: 'popover', toolbarColor: '#ffffff' }).catch(() => { location.href = u; });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented) return;
    const hr = a.getAttribute('href') || ''; if (!hr || hr[0] === '#' || /^(javascript|mailto|tel|sms):/i.test(hr)) return;
    const u = externe(a.href); if (u) { e.preventDefault(); e.stopPropagation(); ouvre(u); } }, true);
  const wo = window.open;
  window.open = function (u, t, f) { const x = u && externe(u); if (x) { ouvre(x); return null; } return wo.call(window, u, t, f); };
  try { Object.defineProperty(navigator, 'share', { configurable: true, value: d => appel('Share', 'share', { title: d && d.title, text: d && d.text, url: d && d.url, dialogTitle: 'Partager' }).then(() => undefined) });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); } catch (e) {}

  /* ----- bouton retour (Android) ----- */
  ecoute('App', 'backButton', e => {
    if (document.querySelector('[aria-modal="true"],dialog[open]')) { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    if (e && e.canGoBack) history.back(); else appel('App', 'minimizeApp').catch(() => {});
  });

  /* ----- notifications d'alertes (Firebase Cloud Messaging) -----
     Le jeton FCM tient lieu d'abonnement Web Push : même service des alertes (embelliemeteo.com/api/alertes), adresse « fcm:<jeton> » ;
     outils/alertes.py (branche main) envoie à ces adresses par FCM HTTP v1. */
  let jeton = lit('alertes-fcm', null), infos = null, touche = 0;
  const attente = [], suivis = [];
  const recu = t => { if (!t || typeof t !== 'string') return; const ancien = lit('alertes-fcm', null); jeton = t; garde('alertes-fcm', t);
    attente.splice(0).forEach(f => f[0](t)); if (ancien && ancien !== t) suivis.forEach(f => { try { f(t, ancien); } catch (e) {} }); };
  ecoute('PushNotifications', 'registration', x => { if (OS === 'android') recu(x && x.value); });
  ecoute('PushNotifications', 'registrationError', x => attente.splice(0).forEach(f => f[1](new Error('notifications : ' + (x && x.error || 'refus')))));
  addEventListener('native-fcm-token', e => recu(e.detail && e.detail.token));
  if (window.__embFcm) recu(window.__embFcm);
  ecoute('PushNotifications', 'pushNotificationActionPerformed', a => { touche = Date.now(); const d = (a && a.notification && a.notification.data) || {};
    if (d.ville && /^[a-z0-9-]{1,60}$/.test(d.ville)) location.hash = 'ville-' + d.ville; });
  const firebase = () => infos || (infos = OS === 'android' ? appel('Embellie', 'infos').catch(() => ({ firebase: false })) : Promise.resolve({ firebase: true }));
  const etatPerm = () => appel('PushNotifications', 'checkPermissions').then(r => r.receive === 'granted' ? 'granted' : r.receive === 'denied' ? 'denied' : 'default');
  const attend = ms => new Promise((ok, ko) => { if (jeton && ms === 0) return ok(jeton); const f = [ok, ko]; attente.push(f);
    setTimeout(() => { const i = attente.indexOf(f); if (i >= 0) { attente.splice(i, 1); jeton ? ok(jeton) : ko(new Error('notifications : pas de jeton')); } }, ms || 20000); });
  const enregistre = () => firebase().then(i => { if (!i.firebase) throw Object.assign(new Error('notifications pas encore prêtes dans cette version de l’appli'), { st: 503 }); return appel('PushNotifications', 'register'); });
  const sub = t => ({ endpoint: 'fcm:' + t, options: null, toJSON: () => ({ endpoint: 'fcm:' + t, fcm: t, plateforme: OS }), unsubscribe: () => Promise.resolve(true) });
  /* même forme que l'abonnement Web Push du navigateur (registration.pushManager), pour que la page Alertes marche telle quelle */
  const pushManager = {
    getSubscription: () => etatPerm().then(p => p !== 'granted' ? null : jeton ? sub(jeton) : enregistre().then(() => attend(8000)).then(sub)).catch(() => null),
    subscribe: () => enregistre().then(() => attend(20000)).then(sub),
  };
  if (OS === 'android') appel('PushNotifications', 'createChannel', { id: 'alertes', name: 'Alertes météo', description: 'Pluie, neige, gel, vent et vigilances pour ta ville', importance: 4, visibility: 1, vibration: true, lights: true, lightColor: '#0B5CF0' }).catch(() => {});
  /* déjà autorisé : jeton rafraîchi à chaque lancement (un jeton changé est signalé au service, voir NATIF.surJeton) */
  setTimeout(() => etatPerm().then(p => p === 'granted' && enregistre()).catch(() => {}), 1500);

  /* ----- fenêtres de l'appli (mise à jour, note) : HTML simple, styles posés ici seulement dans l'appli ----- */
  const st = document.createElement('style');
  st.textContent = '.emb-n{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(12,21,34,.45);font:inherit}'
    + '.emb-n.plein{background:#fff}.emb-n-b{background:#fff;border-radius:22px;max-width:360px;width:100%;padding:26px 22px 20px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.2)}'
    + '.emb-n.plein .emb-n-b{box-shadow:none}.emb-n-b svg{width:64px;height:64px}.emb-n-b h2{font-size:20px;line-height:1.25;margin:10px 0 8px;color:#0C1522}'
    + '.emb-n-b p{margin:0 0 18px;color:#5B6675;font-size:15px;line-height:1.45}.emb-n-b button,.emb-n-b a.bt{display:block;width:100%;box-sizing:border-box;border:0;border-radius:999px;padding:14px;font:600 16px/1.2 inherit;margin-top:10px;cursor:pointer;text-decoration:none}'
    + '.emb-n-b .p{background:#0B5CF0;color:#fff}.emb-n-b .s{background:#EEF2F7;color:#0C1522}.emb-n-b .t{background:none;color:#5B6675;font-weight:500;padding:8px}'
    + '.emb-maj-b{position:fixed;left:10px;right:10px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:2147482000;display:flex;gap:10px;align-items:center;background:#0C1522;color:#fff;border-radius:16px;padding:10px 10px 10px 16px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.2)}'
    + '.emb-maj-b span{flex:1}.emb-maj-b button{border:0;border-radius:999px;font:600 14px inherit;padding:9px 14px;background:#F2A81D;color:#0C1522}.emb-maj-b .x{background:none;color:#fff;padding:6px 8px;font-size:18px}';
  document.head.appendChild(st);
  const LOGO_N = '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M1 13a12 12 0 0 1 24 0z" fill="#F5A400"/><path d="M1 15.5h24M4 19.5h18M9 23.5h8" stroke="#0B5CF0" stroke-width="2.4"/></svg>';
  const fenetre = (id, html, plein) => { const d = document.createElement('div'); d.id = id; d.className = 'emb-n' + (plein ? ' plein' : '');
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.innerHTML = '<div class="emb-n-b">' + LOGO_N + html + '</div>'; document.body.appendChild(d); return d; };

  /* ----- version de l'appli : statistiques, mise à jour obligatoire ou conseillée -----
     site/app-config.json (publié avec le site) : { android: { min, conseil, lien }, ios: { min, conseil, lien } }, versions « aa.mm.jj ».
     Version installée plus ancienne que min : écran bloquant « Mettre à jour » (fiche du store) ; plus ancienne que conseil : bandeau refermable.
     Fichier absent, illisible ou hors connexion : rien n'est bloqué. Versions de test (« test-12 ») : jamais concernées. */
  const info = appel('App', 'getInfo').catch(() => ({}));
  info.then(i => { try { if (i.version && typeof window.gtag === 'function') { window.gtag('set', { appli_version: i.version }); window.gtag('set', 'user_properties', { appli_version: i.version }); } } catch (e) {} });
  const num = v => /^\d+(\.\d+)*$/.test(String(v || '')) ? String(v).split('.').map(Number) : null;
  const plusVieille = (a, b) => { a = num(a); b = num(b); if (!a || !b) return false;
    for (let k = 0; k < Math.max(a.length, b.length); k++) { const x = a[k] || 0, y = b[k] || 0; if (x !== y) return x < y; } return false; };
  const STORE = { android: 'https://play.google.com/store/apps/details?id=com.embelliemeteo.app', ios: 'https://apps.apple.com/fr/search?term=embellie%20m%C3%A9t%C3%A9o' };
  let majVue = 0;
  const majVerifie = () => { if (Date.now() - majVue < 20 * 6e4) return; majVue = Date.now();
    const u = new URL('app-config.json', document.baseURI).href + '?t=' + Math.floor(Date.now() / 6e5);
    Promise.all([info, fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)]).then(([i, c]) => {
      const p = c && c[OS]; if (!p || !i || !i.version) return; const lien = p.lien || STORE[OS];
      if (plusVieille(i.version, p.min)) { if (document.getElementById('emb-maj')) return;
        const d = fenetre('emb-maj', '<h2>Une nouvelle version d’Embellie est disponible</h2><p>Mets l’appli à jour pour continuer à recevoir les prévisions et les alertes.</p><button type="button" class="p">Mettre à jour</button>', true);
        d.querySelector('button').onclick = () => { location.href = lien; }; return; }
      if (plusVieille(i.version, p.conseil) && lit('maj-refus', '') !== p.conseil && !document.querySelector('.emb-maj-b')) {
        const b = document.createElement('div'); b.className = 'emb-maj-b'; b.setAttribute('role', 'status');
        b.innerHTML = '<span>Une nouvelle version d’Embellie est disponible.</span><button type="button">Mettre à jour</button><button type="button" class="x" aria-label="Fermer">×</button>';
        b.querySelector('button').onclick = () => { location.href = lien; }; b.querySelector('.x').onclick = () => { garde('maj-refus', p.conseil); b.remove(); };
        document.body.appendChild(b); } }); };
  setTimeout(majVerifie, 2500);

  /* ----- note dans le store : « Tu aimes Embellie ? » -----
     Après 5 ouvertures de l'appli sur 3 jours différents au moins ; jamais au lancement (2 min d'utilisation d'abord, et un changement de page),
     ni sur la page Alertes, ni juste après une notification ou une pub, ni par-dessus une autre fenêtre. Oui -> fenêtre de note du téléphone
     (plugin InAppReview ; Apple la limite à 3 fois par an) ; Pas vraiment -> email à contact@embelliemeteo.com ; Plus tard -> 30 jours.
     Une réponse (oui ou non) : plus rien pendant 1 an. */
  let pubVue = 0, dernierPlan = Date.now();
  const ouverture = () => { const n = lit('appli-note', {}), j = new Date().toISOString().slice(0, 10);
    n.ouv = (n.ouv || 0) + 1; n.jours = [...new Set([...(n.jours || []), j])].slice(-10); garde('appli-note', n); };
  ouverture();
  ecoute('App', 'appStateChange', s => { if (s && s.isActive) { if (Date.now() - dernierPlan > 30 * 6e4) ouverture(); majVerifie(); } else dernierPlan = Date.now(); });
  const noteTente = () => { const n = lit('appli-note', {}), t = Date.now();
    if ((n.ouv || 0) < 5 || (n.jours || []).length < 3 || t - debut < 120e3 || t - touche < 120e3 || t - pubVue < 120e3) return false;
    if (n.rep && t - n.rep < 365 * 864e5) return false;
    if (n.tard && t - n.tard < 30 * 864e5) return false;
    if (/alertes/.test(location.hash) || document.querySelector('[aria-modal="true"],dialog[open],.avis,#emb-maj') || document.visibilityState !== 'visible') return false;
    const d = fenetre('emb-note', '<h2>Tu aimes Embellie ?</h2><p>Ton avis nous aide beaucoup.</p><button type="button" class="p" data-r="oui">Oui, beaucoup !</button><button type="button" class="s" data-r="non">Pas vraiment</button><button type="button" class="t" data-r="tard">Plus tard</button>');
    const fin = (k) => { const m = lit('appli-note', {}); if (k === 'tard') m.tard = Date.now(); else { m.rep = Date.now(); m.r = k; } garde('appli-note', m); };
    const ferme = () => { d.remove(); removeEventListener('keydown', esc, true); };
    const esc = e => { if (e.key === 'Escape') { fin('tard'); ferme(); } };
    addEventListener('keydown', esc, true);
    d.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const k = b.dataset.r;
      if (k === 'oui') { fin('oui'); ferme(); appel('InAppReview', 'requestReview').catch(() => {}); try { MESURE.ev('appli_note', { reponse: 'oui' }); } catch (x) {} }
      else if (k === 'non') { fin('non'); try { MESURE.ev('appli_note', { reponse: 'non' }); } catch (x) {}
        d.querySelector('.emb-n-b').innerHTML = LOGO_N + '<h2>Dis-nous ce qui cloche</h2><p>Un mot suffit : on lit tous les messages et on corrige ce qu’on peut.</p><a class="bt p" href="mailto:contact@embelliemeteo.com?subject=Appli%20Embellie">Écrire à Embellie</a><button type="button" class="t" data-r="fermer">Fermer</button>'; }
      else { if (k === 'tard') fin('tard'); ferme(); } };
    return true; };

  /* ----- publicité AdMob : consentement (UMP) puis interstitiels ----- */
  let pubPrete = false, pubChargee = false, pubOptions = false, derniere = Date.now(), adresse = location.pathname + location.hash;
  const pubEssai = () => firebase().then(i => !!i.essai || lit('pub-essai', false) === true);
  const prepare = () => pubEssai().then(es => appel('AdMob', 'prepareInterstitial', { adId: es ? PUB.essai[OS] : PUB[OS], isTesting: es }))
    .then(() => { pubChargee = true; }, () => { pubChargee = false; setTimeout(() => pubPrete && !pubChargee && prepare(), 120e3); });
  const jour = () => new Date().toISOString().slice(0, 10);
  const vue = t => { derniere = pubVue = t; garde('pub-derniere', t); };
  /* pub à l'ouverture : tentée une fois, au démarrage, juste après le consentement */
  const ouvTente = () => { const t = Date.now(), j = jour(), c = lit('pub-ouv', {}), n = lit('appli-note', {}), dl = lit('pub-derniere', 0);
    if ((n.ouv || 0) < 2 || touche || /alertes|noel/.test(location.hash) || (c.d === j ? c.n : 0) >= PUB.ouvParJour || t - dl < PUB.ecart) return Promise.resolve(false);
    return pubEssai().then(es => Promise.race([appel('AdMob', 'loadAppOpen', { adId: es ? PUB.ouvEssai[OS] : PUB.ouv[OS] }),
      new Promise((_, ko) => setTimeout(() => ko(new Error('pub à l’ouverture trop lente')), PUB.ouvAttente))]))
      .then(() => { const v = Date.now();
        if (v - debut > PUB.ouvAttente + 6000 || touche || document.visibilityState !== 'visible' || /alertes|noel/.test(location.hash) || document.querySelector('[aria-modal="true"],dialog[open]')) return false;
        garde('pub-ouv', { d: j, n: (c.d === j ? c.n : 0) + 1 }); vue(v);
        return appel('AdMob', 'showAppOpen').then(() => true); })
      .catch(e => { console.warn('appli : pub à l’ouverture', e); return false; }); };
  const consentement = () => appel('AdMob', 'requestConsentInfo', {})
    .then(c => c && c.status === 'REQUIRED' && c.isConsentFormAvailable ? appel('AdMob', 'showConsentForm') : c)
    .then(c => { pubOptions = !!(c && c.privacyOptionsRequirementStatus === 'REQUIRED');
      if (c && c.canRequestAds === false) return;
      return appel('AdMob', 'initialize', { initializeForTesting: false }).then(() => { pubPrete = true; return ouvTente().then(() => prepare()); }); })
    .catch(e => console.warn('appli : publicité', e));
  ecoute('AdMob', 'interstitialAdDismissed', () => { derniere = Date.now(); pubChargee = false; setTimeout(prepare, 5000); });
  ecoute('AdMob', 'interstitialAdFailedToShow', () => { pubChargee = false; setTimeout(prepare, 60e3); });
  ecoute('AdMob', 'appOpenAdClosed', () => { derniere = Date.now(); garde('pub-derniere', derniere); });
  /* première ouverture : le message de consentement attend que la page soit là ; ensuite, tout de suite (pub à l'ouverture) */
  setTimeout(consentement, (lit('appli-note', {}).ouv || 0) < 2 ? 4000 : 600);
  /* à chaque changement de page : interstitiel si tout le permet */
  setInterval(() => { const a = location.pathname + location.hash; if (a === adresse) return; adresse = a;
    if (noteTente()) return;
    const t = Date.now(), j = jour(), c = lit('pub-jour', {});
    if (!pubPrete || !pubChargee || document.visibilityState !== 'visible' || /alertes|noel/.test(location.hash)) return;
    if (t - debut < PUB.apresLancement || t - derniere < PUB.ecart || t - lit('pub-derniere', 0) < PUB.ecart || t - touche < 120e3 || (c.d === j ? c.n : 0) >= PUB.parJour) return;
    if (document.querySelector('[aria-modal="true"],dialog[open]')) return;
    pubChargee = false; vue(t); garde('pub-jour', { d: j, n: (c.d === j ? c.n : 0) + 1 });
    appel('AdMob', 'showInterstitial').catch(() => setTimeout(prepare, 60e3)); }, 1000);

  return {
    os: OS, appel, info,
    /* page Alertes : autorisation, « enregistrement » (comme navigator.serviceWorker), aide pour débloquer */
    perm: etatPerm,
    demande: () => firebase().then(i => { if (!i.firebase) throw Object.assign(new Error('notifications pas encore prêtes'), { st: 503 }); return appel('PushNotifications', 'requestPermissions'); })
      .then(r => r.receive === 'granted' ? 'granted' : r.receive === 'denied' ? 'denied' : 'default'),
    reg: () => Promise.resolve({ pushManager }),
    surJeton: f => suivis.push(f),
    /* pied de page : « Choix publicitaires » (exigé par Google quand le consentement s'applique) */
    choixPub: () => appel('AdMob', 'showPrivacyOptionsForm').catch(() => {}),
    choixPubDispo: () => pubOptions,
    /* fenêtre « Quoi de neuf » : pas juste après le lancement, une notification touchée ou une pub (à l'ouverture ou entre deux pages) */
    calme: () => { const t = Date.now(); return t - debut > 6000 && t - touche > 120e3 && t - pubVue > 90e3 && t - lit('pub-derniere', 0) > 90e3; },
  };
})();
/* ---------- adresses (référencement) : /grenoble-38000, /grenoble-38000/jour-1, /sommet/mont-aiguille-38, /carte, /montagne/chamonix… sur embelliemeteo.com ;
   #ancres ailleurs (GitHub Pages, copie locale), comme avant. L'état interne reste l'« ancre » d'avant (ville-grenoble, jour-c38442-1, carte,
   montagne-chamonix…) : ANCR(). En mode chemin, go() change l'adresse sans recharger (history.pushState) et prévient le site comme avant
   (événement hashchange, écouté aussi par le pixel du chargeur) ; les liens « #… » deviennent de vraies adresses (html ci-dessous) ;
   retour arrière : popstate. Adresse d'un lieu (outils/seo_lieux.py) : commune = nom + code postal, lu dans seo/ids/<dép>.json (chargé à la
   demande) ; grandes villes et homonymes de sommets dans seo/index.json ; sommet, col, station = type/nom-département. ---------- */
const NAVA = window.EMB_NAV || (window.EMB_NAV = { chemin: false, ancre: (h => { try { return decodeURIComponent(h); } catch { return h; } })(location.hash.slice(1)) }), ANCR = () => NAVA.ancre;
// le serveur n'a pas pu dire quel lieu est demandé (données injoignables) : le site le retrouve lui-même (resout), sans toucher à l'adresse d'ici là
if (NAVA.chemin && window.EMB_ADR && EMB_ADR.route == null && !NAVA.ancre && location.pathname !== '/') NAVA.attente = true;
const ESLUG = s => s.replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').replace(/æ/g, 'ae').replace(/Æ/g, 'Ae').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const SLUGS = new Map(), SLUGR = new Map(), ADRS = new Map(), apprend = (id, s) => { if (id && s) { SLUGS.set(id, s); SLUGR.set(s, id); } };
if (window.EMB_ADR && EMB_ADR.lieu) apprend(EMB_ADR.lieu.id, EMB_ADR.lieu.slug);
// identifiant d'un lieu de communes.json ou sommets.json : « c » + code INSEE (c38442), « c » + code étranger (cBE92094 Namur, cCH6621 Genève,
// cLULUXEMBOURG, localités cCHL193600, cBEN…), « p » + position (sommets, cols, stations)
const IDL = /^(?:[cp]\d|c[A-Z]{2})/;
// adresse d'un lieu sans le « / » du début (grenoble-38000, sommet/mont-aiguille-38, belgique/namur-5000), ou null tant qu'elle n'est pas connue
const IDSD = {}, idsDep = d => { d = String(d).toLowerCase(); if (IDSD[d]) return; IDSD[d] = fetch(`seo/ids/${d}.json`).then(r => r.json()).then(o => { for (const k in o) apprend(k, o[k]); NAVA.n = (NAVA.n || 0) + 1; dispatchEvent(new Event('emb-adresses')); }).catch(() => { delete IDSD[d]; }); };
const slugLieu = id => { if (SLUGS.has(id)) return SLUGS.get(id); const v = V.find(x => x.id === id), o = v && v.com || (IDL.test(id) ? DEJA()[id] : null);
  if (o && o.k === 's' && o.n && o.dep) { const s = (o.ty || 'sommet') + '/' + ESLUG(o.n) + '-' + String(o.dep).split('.')[0].toLowerCase(); if (NAVA.index) apprend(id, s); return s; }
  const d = o && o.dep || (/^c(2[AB]|97\d|\d\d)/.exec(id) || [])[1]; if (d) idsDep(d); return null; };
const CHEM = h => { let m; if (!h) return '/';
  if ((m = /^ville-(.+)$/.exec(h))) { const s = slugLieu(m[1]); return s && '/' + s; }
  if ((m = /^jour-(.+)-([0-6])$/.exec(h))) { const s = slugLieu(m[1]); return s && '/' + s + '/jour-' + m[2]; }
  if ((m = /^jours-(.+)$/.exec(h))) { const s = slugLieu(m[1]); return s && '/' + s + '/10-jours'; }
  if ((m = /^montagne-(.+)$/.exec(h))) return '/montagne/' + encodeURIComponent(m[1]);
  if ((m = /^marees-([a-z0-9-]+)$/.exec(h))) return '/marees/' + m[1];   // page d'un port
  return /^[a-z0-9-]+$/.test(h) ? '/' + h : null; };
// adresse d'un lieu : commune (nom-code postal[-INSEE]) ou sommet, col, station (type/nom-département), puis /jour-n ou /10-jours ;
// Belgique, Suisse, Luxembourg (outils/seo_lieux.py) : pays/nom-code postal à 4 chiffres (belgique/namur-5000, suisse/geneve-1201, sans code : luxembourg/nom),
// sommet, col, station : type/nom-province ou canton (sommet/cervin-matterhorn-ch-vs). Le pays en tête : jamais confondu avec une adresse française
const LIEU_RE = /^\/((?:(?:sommet|col|station)\/)?[a-z0-9-]+?(?:-\d{5}(?:-[0-9a-z]{5})?|-(?:\d\d|2a|2b|97\d))|(?:sommet|col|station)\/[a-z0-9-]+?-(?:be-[a-z]{3}|ch-[a-z]{2}|lu)|(?:belgique|suisse|luxembourg)\/[a-z0-9-]+)(?:\/(?:jour-([0-6])|(10-jours)))?$/;
// ancre interne d'une adresse, si on la connaît sans rien charger (sinon null)
const DEPUIS = p => { let m; try { p = decodeURI(p); } catch {} p = p.replace(/\/+$/, '') || '/'; if (p === '/') return '';
  if ((m = LIEU_RE.exec(p))) { const id = SLUGR.get(m[1]); return !id ? null : m[2] ? `jour-${id}-${m[2]}` : m[3] ? 'jours-' + id : 'ville-' + id; }
  if ((m = /^\/montagne\/([^/]+)$/.exec(p))) return 'montagne-' + m[1];
  if ((m = /^\/marees\/([a-z0-9-]+)$/.exec(p))) return 'marees-' + m[1];
  return (m = /^\/([a-z0-9-]+)$/.exec(p)) ? m[1] : null; };
// lien vers une ancre : vraie adresse en mode chemin (complète : avec le <base> du chargeur, « /carte » mènerait vers GitHub), « #… » sinon
const H = h => { if (!NAVA.chemin) return '#' + h; const c = CHEM(h); if (!c) return '#' + h; const u = location.origin + c; ADRS.set(u, h); return u; };
/* ---------- SUIVI:debut — mesure d'audience d'Embellie, à nous (embelliemeteo.com seulement), sans cookie ni consentement ----------
   Exemption CNIL des mesures d'audience : finalité audience seule, données propres (jamais transmises ni croisées : ni Google, ni Meta), identifiant
   anonyme tiré au hasard dans le stockage local (même appareil seulement, renouvelé après 13 mois), adresse IP jamais enregistrée (le serveur ne garde
   que pays et ville approximative, d'après l'IP : en-têtes de l'hébergeur ou GeoJS côté serveur), conservation 13 mois, opposition possible (?suivi=non, bouton de la page
   Confidentialité). Envoi groupé vers /api/suivi (serveur Lovable, même adresse que le site) : toutes les 20 s s'il y a du nouveau, un signe de vie par
   minute tant que la page est visible (le « en direct » de la page Visiteurs), et navigator.sendBeacon quand la page est cachée ou fermée.
   Rien n'est envoyé pour les robots (agent, webdriver, navigateur sans langue ni écran ; un navigateur sans JavaScript n'envoie jamais rien),
   ni pour Raph : ?moi=1 une fois sur chaque appareil (ou connexion à la page /visiteurs) ; ?moi=0 pour annuler.
   Temps par page : « visible » = onglet affiché ; « actif » = visible et utilisé (toucher, clic, touche, défilement, souris) dans la dernière minute.
   Branché sur MESURE : vue() (nouvelle page), titre() (titre posé), ev() (actions : carte, recherche, alerte…), emb-ville (ville de l'accueil),
   et Play (lecture d'une animation). Cartes : carte_vue { surface, mode, couche } (vue à moitié 2 s) et carte_utilisee { surface, action, mode, couche }
   (lecture, temps, couche, mode, zoom, deplacement, station, legende, plein_ecran, filtre), une fois par page affichée ; surface : accueil, ville, france ou
   en_direct, suivi de _ordi ou _mobile (aucune ville ni position). Essai : node outils/suivi_test.js */
// robots (agent, webdriver, navigateur sans langue ni écran, préchargement) et type d'appareil : mêmes règles pour le traceur et pour « Ton avis » (AVIS_FAB)
const SUIVI_ROBOT = W => { const D = W.document || {}, N = W.navigator || {}, ua = N.userAgent || '', sc = W.screen || {};
  return !!N.webdriver || /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|headless|lighthouse|pagespeed|inspectiontool|mediapartners|adsbot|feedfetcher|google-read-aloud|bingpreview|yandex|baidu|petalbot|ahrefs|semrush|mj12|dataforseo|bytespider|gptbot|claudebot|perplexity|python|curl\/|wget|httpclient|okhttp|phantom|puppeteer|playwright|selenium|prerender/i.test(ua)
    || !(N.languages && N.languages.length) || !(sc.width > 0) || D.visibilityState === 'prerender'; };
const SUIVI_APPAREIL = W => { const N = W.navigator || {}, ua = N.userAgent || '';
  const tab = /iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/.test(ua) && N.maxTouchPoints > 1);
  const mob = !tab && (/Mobi|iPhone|iPod|Windows Phone/i.test(ua) || !!(N.userAgentData && N.userAgentData.mobile));
  return tab ? 'tablette' : mob ? 'mobile' : 'ordinateur'; };
const SUIVI_FAB = (W, o = {}) => {
  const D = W.document, N = W.navigator || {}, L = W.location, now = o.now || (() => Date.now()), RIEN = { page() {}, adresse() {}, titre() {}, act() {}, envoie() {}, etat: 'off' };
  let LS = null; try { LS = W.localStorage; } catch (e) {}
  const lit = k => { try { return JSON.parse(LS.getItem('embellie-' + k)); } catch (e) { return null; } }, ecrit = (k, v) => { try { LS.setItem('embellie-' + k, JSON.stringify(v)); } catch (e) {} },
    oublie = k => { try { LS.removeItem('embellie-' + k); } catch (e) {} };
  const q = new URLSearchParams(L.search || ''), hote = (L.hostname || '').replace(/^www\./, '');
  if (q.get('moi') === '1') ecrit('moi', 1); else if (q.get('moi') === '0') oublie('moi');
  if (q.get('suivi') === 'non') ecrit('suivi-non', 1); else if (q.get('suivi') === 'oui') oublie('suivi-non');
  const URL_ = o.url || (/(^|\.)embelliemeteo\.com$/.test(L.hostname || '') ? L.origin + '/api/suivi' : '');
  if (!URL_) return RIEN;
  const poste = (txt, fin) => { if (lit('suivi-non') && txt.indexOf('"moi"') < 0) return; try { if (fin && N.sendBeacon && N.sendBeacon(URL_, new Blob([txt], { type: 'text/plain' }))) return; } catch (e) {}
    try { const f = W.fetch; f(URL_, { method: 'POST', body: txt, keepalive: txt.length < 60000, headers: { 'content-type': 'text/plain' }, credentials: 'omit' }).catch(() => {}); } catch (e) {} };
  const ua = N.userAgent || '', sc = W.screen || {};
  if (SUIVI_ROBOT(W)) return Object.assign({}, RIEN, { etat: 'robot' });
  if (lit('suivi-non')) return Object.assign({}, RIEN, { etat: 'refus' });
  const t0 = now();
  if (lit('moi')) { const m = lit('moi-vu'); if (m == null || !(t0 - m < 30 * 6e4)) { ecrit('moi-vu', t0); poste(JSON.stringify({ v: 1, moi: 1 }), true); } return Object.assign({}, RIEN, { etat: 'moi' }); }
  const alea = () => { const a = new Uint8Array(12); try { W.crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 12; i++) a[i] = Math.random() * 256; } return [...a].map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 20); };
  // visiteur (identifiant anonyme, 13 mois au plus) et visite (30 min sans rien = nouvelle visite ; partagée par les onglets et les rechargements)
  let vi = lit('vid'); if (!vi || !vi.id || !(t0 - vi.t < 395 * 864e5)) vi = { id: alea(), t: t0, n: 0 };
  let s = lit('visite'); if (!s || !s.id || !(t0 - s.d < 30 * 6e4)) {
    vi.n = (vi.n || 0) + 1; ecrit('vid', vi);
    const u = k => (q.get('utm_' + k) || '').slice(0, 100); let r = ''; try { r = D.referrer ? new URL(D.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (r === hote) r = '';
    const so = u('source').toLowerCase(), meta = /^(fb|facebook|ig|instagram|meta|an|audience_network|messenger|msg|threads)$|facebook|instagram/.test(so);
    const prov = meta || (!so && q.has('fbclid')) || /(^|\.)(facebook|instagram|messenger|threads)\.(com|net)$/.test(r) ? 'meta' : q.has('gclid') || q.has('gbraid') || q.has('wbraid') || /(^|\.)google\.[a-z.]+$/.test(r) || so === 'google' ? 'google'
      : /(^|\.)(bing|duckduckgo|qwant|ecosia|yahoo|search\.brave|startpage|lilo)\.[a-z.]+$/.test(r) ? 'moteur' : so || r ? 'site' : 'direct';
    s = { id: alea(), d: t0, nv: vi.n === 1 ? 1 : 0, n: vi.n, i: 0, a: 0, v: 0, al: 0,
      m: { ap: o.ap || SUIVI_APPAREIL(W), ew: Math.round(sc.width) || 0, eh: Math.round(sc.height) || 0, pr: prov,
        us: u('source'), um: u('medium'), uc: u('campaign'), ua: u('content'), ut: u('term'), rf: r.slice(0, 100) } }; }
  // garde aussi la dernière page de la visite (dp) : chemin + ancre (k), temps, onglet caché (h) ou page fermée (f, déjà comptée dans s.a/s.v)
  const garde = () => { if (P) s.dp = { i: P.i, k: P.k, ch: P.ch, ti: P.ti, de: P.de, act: P.act, vis: P.vis, ac: P.ac, h: D.visibilityState !== 'visible' ? 1 : 0 }; ecrit('visite', s); };
  let P = null; s.d = t0; garde();
  // onglet resté ouvert plus de 30 min sans rien : la suite est une nouvelle visite (venue de l'intérieur du site : « direct »)
  const relance = t => { if (t - s.d < 30 * 6e4) return; const l = lit('visite'); if (l && l.id !== s.id && t - l.d < 30 * 6e4) { s = l; return; }
    vi = lit('vid') || vi; vi.n = (vi.n || 0) + 1; ecrit('vid', vi); s = { id: alea(), d: t, nv: 0, n: vi.n, i: 0, a: 0, v: 0, al: 0, m: Object.assign({}, s.m, { pr: 'direct', us: '', um: '', uc: '', ua: '', ut: '', rf: '' }) }; };
  let geste = t0, dern = t0, villeEtat = null, sale = new Map(), E = [], mod = false, envoiDern = t0, actC = 0;   // actC : temps actif depuis le chargement (ms), lu par « Ton avis »
  const pageRow = p => ({ i: p.i, ch: p.ch, ti: p.ti, de: p.de, a: Math.round(p.act / 1000), v: Math.round(p.vis / 1000), ac: p.ac || undefined });
  const compte = () => { const t = now(), dt = Math.min(Math.max(t - dern, 0), 2000); dern = t; if (!P || D.visibilityState !== 'visible') return;
    P.vis += dt; if (t - geste <= 6e4) { P.act += dt; actC += dt; } sale.set(P.i, P); };
  const ferme = () => { if (!P) return; compte(); s.a += Math.round(P.act / 1000); s.v += Math.round(P.vis / 1000); sale.set(P.i, P); P.fin = 1; garde(); s.dp.f = 1; ecrit('visite', s); P = null; };
  /* nouvelle page. Même chemin (et même ancre) que la page en cours, ou que la dernière page de la visite si elle est fermée ou son onglet caché
     (rechargement, retour depuis le cache, navigateur intégré de Facebook/Instagram qui recharge) : on continue cette page, sans en ouvrir une autre.
     Après 30 min sans rien : toujours une nouvelle page (et une nouvelle visite, voir relance). */
  const ouvre = (ch, h) => { const t = now(), c = String(ch || '/').slice(0, 200), k = c + (h != null ? h : L.hash || '').slice(0, 100), suite = t - s.d < 30 * 6e4;
    if (suite && P && P.k === k) { s.d = t; garde(); return; }
    ferme(); if (!suite) envoie(true); relance(t); const l = lit('visite'); if (l && l.id === s.id && l.i > s.i) s.i = l.i; s.d = t;
    const d = suite && ((l && l.id === s.id && l.dp) || s.dp);
    if (d && d.k === k && (d.f || d.h) && d.i < s.i) {   // on reprend la dernière page : son temps continue (retiré des totaux s'il y était déjà)
      if (d.f) { s.a -= Math.round(d.act / 1000); s.v -= Math.round(d.vis / 1000); }
      P = { i: d.i, ch: d.ch, k, ti: d.ti || '', de: d.de, act: d.act || 0, vis: d.vis || 0 }; if (d.ac) P.ac = d.ac; }
    else { P = { i: s.i, ch: c, k, ti: '', de: t, act: 0, vis: 0 }; s.i += 1; }
    geste = t; dern = t; if (P.ch === '/' && villeEtat) P.ac = villeEtat; sale.set(P.i, P); mod = true; garde(); };
  const envoie = fin => { compte(); if (!sale.size && !E.length && !(fin || now() - envoiDern > 55e3)) return; envoiDern = now();
    const pg = [...sale.values()].map(pageRow); sale.clear(); const ev = E.splice(0, 60), cur = P ? pageRow(P) : null;
    const corps = { v: 1, vid: vi.id, sid: s.id, nv: s.nv, n: s.n, m: s.m, pg, ev, tot: { p: s.i, a: s.a + (cur ? cur.a : 0), v: s.v + (cur ? cur.v : 0), al: s.al },
      cur: P ? (P.ti || P.ch).slice(0, 120) : '', va: s.va || undefined, vc: s.vc || undefined };
    if (!s.e) { corps.prem = 1; s.e = 1; }   // premier envoi de la visite (le serveur compte une fois les visites écartées)
    if (P) sale.set(P.i, P);   // la page en cours repart au prochain envoi (son temps continue)
    garde(); mod = false; poste(JSON.stringify(corps), fin); };
  const ACT = { carte_ouverte: ['couche', 'depuis'], recherche_lieu: ['lieu', 'type', 'zone'], alerte_creee: ['type', 'page'], animation: ['quoi'], noel_commune: [], noel_meteo: [],
    ville_devinee: ['mode', 'ville'], ville_choisie: ['depuis', 'ville'], ville_aucune: [], avis: ['note'], plus_donnees: ['action', 'endroit'],
    carte_vue: ['surface', 'mode', 'couche'], carte_utilisee: ['surface', 'action', 'mode', 'couche'], nouveautes: ['action', 'diapo'], scenarios: ['action', 'jour', 'fiabilite', 'endroit'] };   // cartes (MESURE.carteVue / carteUtil) : liste blanche aussi côté serveur (/api/suivi)
  const act = (nom, p) => { if (!(nom in ACT) || E.length > 200) return; const x = {}; for (const k of ACT[nom]) if (p && p[k] != null && p[k] !== '') x[k] = String(p[k]).slice(0, 60);
    E.push({ i: P ? P.i : Math.max(0, s.i - 1), t: now(), n: nom, x }); if (nom === 'alerte_creee') s.al += 1; mod = true; };
  // ville de l'accueil (voir MESURE.ville) : état gardé pour la page d'accueil, première façon de la trouver et premier choix de la visite
  W.addEventListener('emb-ville', e => { const d = e.detail || {}; const nom = d.type === 'aucune' ? 'ville_aucune' : 'ville_' + d.type;
    act(nom, d.type === 'choisie' ? { depuis: d.mode, ville: d.ville } : { mode: d.mode, ville: d.ville });
    if (d.type !== 'choisie') { villeEtat = (d.type === 'aucune' ? 'aucune' : d.mode) + (d.ville ? '|' + String(d.ville).slice(0, 60) : ''); if (!s.va) s.va = villeEtat; if (P && P.ch === '/') { P.ac = villeEtat; sale.set(P.i, P); } }
    else if (!s.vc) s.vc = d.mode + (d.ville ? '|' + String(d.ville).slice(0, 60) : ''); });
  const g = () => { const t = now(); if (t - geste > 1000) { geste = t; if (t - s.d > 5e3) { if (t - s.d >= 30 * 6e4) ouvre(P ? P.ch : (L.pathname || '/')); else { s.d = t; garde(); } } } }; for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll', 'mousemove']) W.addEventListener(ev, g, { passive: true, capture: true });
  D.addEventListener('visibilitychange', () => { compte(); if (D.visibilityState === 'hidden') envoie(true); else { dern = now(); geste = now(); if (P && now() - s.d >= 30 * 6e4) { const ti = P.ti; ouvre(P.ch); S.titre(ti); } } });
  W.addEventListener('pagehide', () => { ferme(); envoie(true); }); W.addEventListener('pageshow', e => { if (e.persisted && !P) { ouvre(L.pathname || '/'); S.titre(D.title); } });
  const it = W.setInterval(() => { compte(); if (D.visibilityState !== 'visible') return; const t = now(); if ((mod && t - envoiDern > 20e3) || (t - envoiDern > 60e3 && t - geste < 5 * 6e4)) envoie(false); }, 1000);
  /* même écran, adresse réécrite (replaceState : « /#carte » devenu « /carte », adresse d'un lieu résolue, port des marées) : la page en cours prend
     la nouvelle adresse, sans en ouvrir une autre ; la ville de l'accueil ne s'attache qu'à « / » */
  const adresse = (ch, h) => { if (!P) return; const c = String(ch || '/').slice(0, 200), k = c + String(h || '').slice(0, 100); if (P.k === k) return;
    P.ch = c; P.k = k; if (c === '/') { if (villeEtat) P.ac = villeEtat; } else delete P.ac; sale.set(P.i, P); mod = true; garde(); };
  const S = { etat: 'on', page: ch => ouvre(ch), adresse, titre: t => { if (P && t && P.ti !== String(t).slice(0, 120)) { P.ti = String(t).slice(0, 120); sale.set(P.i, P); mod = true; } }, act, envoie, ferme, _it: it, _s: () => s,
    actif: () => { compte(); return actC; }, ids: () => ({ vid: vi.id, sid: s.id }) };
  /* page d'arrivée : l'adresse qu'elle aura une fois réécrite par le site (o.arrivee : « /?utm…#carte » d'une pub → « /carte »), sinon l'adresse telle quelle.
     Sans ça, une arrivée sur « /#carte » était comptée comme l'accueil « / » (et la ville devinée s'y attachait : « Accueil · ville devinée »). */
  let ar = null; try { ar = o.arrivee ? o.arrivee() : null; } catch (e) {}
  if (ar && ar.ch) ouvre(ar.ch, ar.h || ''); else ouvre(L.pathname || '/'); S.titre(D.title);
  W.setTimeout(() => envoie(false), 3000);   // première nouvelle de la visite (en direct) après 3 s : un robot qui ne fait que passer n'en envoie souvent aucune
  return S; };
// page d'arrivée en mode chemin avec une ancre (« /?utm…#carte » d'une pub, ancien lien « /#montagne ») : adresse que posa lui donnera (CHEM) ;
// ancre d'un lieu pas encore connue (null, ou V pas encore défini) : adresse telle quelle, corrigée ensuite par SUIVI.adresse (posa)
/* « Quoi de neuf » (fenêtre Nouveautes) : ce que ce navigateur savait AVANT cette page — l'identifiant anonyme du traceur et sa date de première
   visite (embellie-vid, depuis le 16/12), sinon une ville mémorisée (visiteur d'avant le traceur) ; lu avant que SUIVI ne crée l'identifiant */
const NV_AVANT = (() => { try { const v = JSON.parse(localStorage.getItem('embellie-vid')); return { t: v && v.t ? +v.t : null, ville: !!localStorage.getItem('embellie-ville'), ancien: !!localStorage.getItem('embellie-nv-ancien') }; } catch (e) { return { t: null, ville: false, ancien: false }; } })();
const SUIVI = (() => { try { return SUIVI_FAB(window, { ap: NATIF ? 'appli-' + NATIF.os : undefined, arrivee: () => { if (!NAVA.chemin || !location.hash) return null; let c = null; try { c = CHEM(NAVA.ancre); } catch (e) {} return c ? { ch: c, h: '' } : null; } }); } catch (e) { return { page() {}, titre() {}, act() {}, envoie() {}, adresse() {}, etat: 'erreur' }; } })();
/* SUIVI:fin */
/* ---------- AVIS:debut — « Ton avis » : une bulle propose de noter Embellie (pictos météo, de l'orage au grand soleil) et de laisser une idée ----------
   Moteur d'apparition, sans affichage (composant Avis plus bas ; essai : node outils/avis_test.js). La bulle se montre :
   • sur embelliemeteo.com seulement (comme le traceur), jamais pour un robot (SUIVI_ROBOT) ni sur un appareil de Raph (?moi=1, voir SUIVI) ;
   • après 40 s d'utilisation active depuis le chargement (onglet visible et geste dans la minute : le temps « actif » du traceur SUIVI, ou le même
     compte fait ici si le traceur est refusé), ou dès la 2e page vue ; jamais dans les 10 premières secondes ;
   • jamais sur la page d'arrivée d'une pub (utm_* ou fbclid dans l'adresse au chargement) : à une autre page de la même visite, si ;
   • pas tant que le bandeau cookies, le message de Google, une feuille de détail ou un menu plein écran est ouvert (o.bloque) ; sur mobile, elle
     s'efface tant que la frise d'une carte est dans le bas de l'écran (o.cache) ;
   • une fois par appareil (embellie-avis) : la croix, Échap ou l'envoi la ferment pour de bon, et aussi trois visites où elle s'est montrée sans clic.
   Le lien « Donner mon avis » du pied de page ouvre toujours le panneau (ouvre('pied')). */
const AVIS_FAB = (W, o = {}) => {
  const D = W.document, L = W.location, now = o.now || (() => Date.now()), S = o.suivi || {};
  let LS = null; try { LS = W.localStorage; } catch (e) {}
  const lit = k => { try { return JSON.parse(LS.getItem('embellie-' + k)); } catch (e) { return null; } }, ecrit = (k, v) => { try { LS.setItem('embellie-' + k, JSON.stringify(v)); } catch (e) {} };
  const q = new URLSearchParams(L.search || ''), hote = o.hote != null ? o.hote : /(^|\.)embelliemeteo\.com$/.test(L.hostname || '');
  const pub = [...q.keys()].some(k => /^(utm_|fbclid$)/i.test(k)), moi = q.get('moi') === '1' || (q.get('moi') !== '0' && !!lit('moi'));
  const bloque = o.bloque || (() => false), cache = o.cache || (() => false), FN = new Set(), dit = () => FN.forEach(f => f());
  let e = lit('avis') || {}; const t0 = now();
  let fin = !hote || SUIVI_ROBOT(W) || moi || !!e.fin, pages = 1, vue = false, ouvert = false, vis = false;
  // temps actif depuis le chargement : celui du traceur s'il tourne ; sinon même règle ici (onglet visible, geste dans la minute)
  const duTraceur = S.etat === 'on' && typeof S.actif === 'function';
  let actif = 0, geste = t0, dern = t0;
  if (!duTraceur && !fin) for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll', 'mousemove']) W.addEventListener(ev, () => { geste = now(); }, { passive: true, capture: true });
  const tempsActif = () => { if (duTraceur) return S.actif(); const t = now(), dt = Math.min(Math.max(t - dern, 0), 2000); dern = t;
    if (D.visibilityState === 'visible' && t - geste <= 6e4) actif += dt; return actif; };
  const montre = () => vue && !fin && !ouvert && !bloque() && !cache();
  const maj = () => { const v = montre(); if (v !== vis) { vis = v; dit(); } };
  const tick = () => { const ta = fin || vue ? 0 : tempsActif(); if (fin || vue) return maj(); const t = now();
    if (t - t0 < 10e3 || !(ta >= 40e3 || pages >= 2) || (pub && pages === 1) || bloque() || cache()) return;
    // visite : celle du traceur (sid) ; sans traceur, 30 min sans voir la bulle = nouvelle visite
    const sid = typeof S.ids === 'function' ? S.ids().sid : null, nouvelle = sid ? sid !== e.sid : !(e.d && t - e.d < 30 * 6e4);
    if (nouvelle) { if ((e.n || 0) >= 3 && !e.o) { e.fin = 'ignoree'; ecrit('avis', e); fin = true; return; } e.n = (e.n || 0) + 1; if (sid) e.sid = sid; }
    e.d = t; ecrit('avis', e); vue = true; maj(); };
  const it = W.setInterval(tick, 1000);
  const ferme = pourquoi => { e = lit('avis') || e; e.fin = pourquoi === 'envoi' || !e.fin ? pourquoi : e.fin; e.d = now(); ecrit('avis', e); fin = true; ouvert = false; maj(); };
  return { montre: () => vis, abonne: f => { FN.add(f); return () => FN.delete(f); }, maj, _tick: tick, _it: it, _e: () => e, _actif: () => tempsActif(),
    page: () => { pages += 1; if (vue && !fin) { e.d = now(); ecrit('avis', e); } tick(); },
    ouvre: depuis => { ouvert = true; if (depuis === 'bulle') { e.o = 1; ecrit('avis', e); } maj(); },
    ferme: () => ferme('croix'), envoye: () => ferme('envoi'), etat: () => (ouvert ? 'ouvert' : fin ? 'fin' : vis ? 'bulle' : vue ? 'cachee' : 'attente') }; };
// bloque : bandeau cookies, message de consentement de Google, feuille de détail (Air, Fête du jour…), menu ou panneau plein écran (hors « Ton avis »)
const AVIS_BLOQUE = () => { try { return [...document.querySelectorAll('section.ck, .dt-f, .fc-consent-root, [aria-modal]')].some(n => !n.closest('.avis') && n.getClientRects().length > 0); } catch (e) { return false; } };
// cache (téléphone) : la barre de lecture et la frise d'une carte sont dans le bas de l'écran, là où se pose la bulle (au-dessus de la barre d'onglets) ;
// pas celle de la vignette de l'accueil, coupée par son cadre (invisible)
const AVIS_CACHE = () => { try { if (!MQM.matches) return false; const h = innerHeight; return [...document.querySelectorAll('.lec')].some(n => { if (n.closest('.vm-vign')) return false; const r = n.getBoundingClientRect(); return r.height > 0 && r.bottom > h - 200 && r.top < h; }); } catch (e) { return false; } };
const AVIS = (() => { try { return AVIS_FAB(window, { suivi: SUIVI, bloque: AVIS_BLOQUE, cache: AVIS_CACHE }); } catch (e) { return { montre: () => false, abonne: () => () => {}, maj() {}, page() {}, ouvre() {}, ferme() {}, envoye() {}, etat: () => 'erreur' }; } })();
/* AVIS:fin */
/* ---------- mesure du parcours : pages vues et événements (Google Analytics ; pixel Meta s'il est chargé et pas refusé) ----------
   Google ne voit pas seul les changements de page du site (history.pushState puis hashchange) : une page vue part à chaque vraie navigation
   (go() sans remplacement, retour ou avance du navigateur, ancre tapée), dès que TETE a posé le titre de la nouvelle page, au plus tard 2,5 s après.
   Rien à l'arrivée (gtag('config') l'envoie) ni pour un remplacement d'adresse sur le même écran (go(h, true) : port des marées, adresse résolue).
   Aucune donnée personnelle dans les événements (jamais l'email). Le pixel Meta compte lui-même les pages (il surveille l'historique). */
// mesure des cartes (carte_vue, carte_utilisee) : une fois par page affichée, par surface et par type d'action (carte_utilisee) ou par couple
// mode + couche regardé (carte_vue, cle) ; au plus CARTE_VUES carte_vue par page ; n change à chaque nouvelle page (MESURE.vue)
const CARTE_VUES = 12, CARTE_MES = { n: 0, vu: new Set(), nv: 0 }, carteMes = (nom, surface, action, e, cle) => { const k = CARTE_MES.n + '|' + nom + '|' + surface + '|' + (action || '') + '|' + (cle || ''); if (CARTE_MES.vu.has(k)) return;
  if (nom === 'carte_vue') { if (CARTE_MES.nv >= CARTE_VUES) return; CARTE_MES.nv++; } CARTE_MES.vu.add(k);
  try { MESURE.ev(nom, action ? { surface, action, ...e } : { surface, ...e }); } catch (x) {} };
const MESURE = { rempl: false, att: null, prec: location.href,
  ga(...a) { try { if (typeof window.gtag === 'function') window.gtag(...a); } catch (e) {} },
  ev(nom, p) { SUIVI.act(nom, p); MESURE.ga('event', nom, p); try { if (window.fbq && CK.etat() !== 'non') window.fbq('trackCustom', nom, p); } catch (e) {} },
  // nouvelle page : la précédente encore en attente part d'abord (avec son adresse) ; celle-ci attend son titre
  vue() { CARTE_MES.n++; CARTE_MES.vu.clear(); CARTE_MES.nv = 0; MESURE.part(true); const a = { h: ANCR(), u: location.href }; a.t = setTimeout(() => MESURE.part(), 2500); MESURE.att = a; SUIVI.page(location.pathname); AVIS.page(); },
  titre(h) { SUIVI.titre(document.title); const a = MESURE.att; if (a && a.h === h) MESURE.part(); },
  part(vieille) { const a = MESURE.att; if (!a) return; MESURE.att = null; clearTimeout(a.t); const u = vieille ? a.u : location.href;
    MESURE.ga('event', 'page_view', { page_location: u, page_title: document.title, page_path: new URL(u).pathname, page_referrer: MESURE.prec }); MESURE.prec = u;
    if (a.h === 'carte') MESURE.carte(); },
  carte(depuis) { MESURE.ev('carte_ouverte', { couche: mem('couche', 'ciel'), depuis: depuis || 'site' }); },
  /* ville de l'accueil : comment elle a été obtenue. type 'devinee' (mode : ip, position, derniere) → événement Google ville_devinee { mode } ;
     type 'choisie' (depuis : recherche, carte, position, liste, mes-villes, autour, noel, modeles) → ville_choisie { depuis } ; type 'aucune' : carte d'accueil
     « Où veux-tu la météo ? » sans ville (rien chez Google). Jamais le nom de la ville chez Google ni chez Meta ; relayé à la page (événement emb-ville)
     pour la mesure d'audience d'Embellie. */
  ville(type, mode, v) { if (type !== 'aucune') MESURE.ga('event', 'ville_' + type, type === 'devinee' ? { mode } : { depuis: mode });
    try { dispatchEvent(new CustomEvent('emb-ville', { detail: { type, mode, ville: (v && v.n) || '' } })); } catch (e) {} },
  /* utm_* : Google rattache la campagne à la visite dès la page vue d'arrivée. Une fois cette page vue lue par Google (gtag.js chargé : réponse à
     gtag('get')) et par le pixel Meta (fbevents.js chargé, file d'attente vidée : PageView parti avec l'adresse d'arrivée), puis 1,5 s de marge,
     les utm_* quittent l'adresse affichée : les liens partagés n'emportent plus la campagne. replaceState d'origine (History.prototype) : le pixel,
     qui surveille history.replaceState, n'y voit pas une nouvelle page. Si l'un des deux n'est pas prêt en 20 s (bloqueur, réseau lent),
     l'adresse reste telle quelle. fbclid et le reste de l'adresse ne bougent pas. */
  nettoie() { try { if (!/[?&]utm_/.test(location.search)) return; let ga = typeof window.gtag !== 'function', n = 0;
    if (!ga) MESURE.ga('get', 'G-8ZYSDESKW1', 'client_id', () => { ga = true; });
    const fb = () => { const f = window.fbq; return !f || CK.etat() === 'non' || (typeof f.callMethod === 'function' && !(f.queue && f.queue.length)); };
    const pret = () => { if (!(ga && fb())) { if (++n < 80) setTimeout(pret, 250); return; }
      setTimeout(() => { try { const u = new URL(location.href); [...u.searchParams.keys()].filter(k => /^utm_/i.test(k)).forEach(k => u.searchParams.delete(k)); if (u.href !== location.href) { History.prototype.replaceState.call(history, history.state, '', u.href); if (MESURE.prec !== u.href && !MESURE.att) MESURE.prec = u.href; } } catch (e) {} }, 1500); };
    pret(); } catch (e) {} } };
// paramètres propres à une page : ?c= (commune de départ de la page Noël) ne suit pas vers les autres pages ; le reste (utm_*, fbclid…) ne bouge pas
const QPAGE = h => { const q = location.search; if (h === 'noel' || !/[?&]c(=|&|$)/.test(q)) return q; const r = q.slice(1).split('&').filter(x => !/^c(=|$)/.test(x)).join('&'); return r ? '?' + r : ''; };
const posa = (h, rempl) => { if (!NAVA.chemin) return; const c = CHEM(h), u = location.origin + (c || '/') + QPAGE(h) + (c ? '' : h ? '#' + h : '');
  try { if (u !== location.href || !history.state || history.state.emb !== h) { const r = rempl || u === location.href; history[r ? 'replaceState' : 'pushState']({ emb: h }, '', u); if (r) SUIVI.adresse(location.pathname, location.hash); } } catch (e) {} };
const go = (h, rempl) => { if (!NAVA.chemin) { location.hash = h; return; } const avant = NAVA.ancre; NAVA.ancre = h; posa(h, rempl); if (avant !== h) { MESURE.rempl = !!rempl; dispatchEvent(new HashChangeEvent('hashchange')); } };
window.EMB_GO = go; window.EMB_H = H;
// ancre tapée ou ancien lien (« /#ville-… », « #carte » du chargeur) : adresse propre, sans nouvel élément d'historique
addEventListener('hashchange', e => { if (!e.isTrusted) return; let a = location.hash.slice(1); try { a = decodeURIComponent(a); } catch {} if (!NAVA.chemin) { NAVA.ancre = a; return; } if (a) { NAVA.ancre = a; posa(a, true); } });
if (NAVA.chemin) {
  addEventListener('popstate', e => { const s = e.state && e.state.emb; let a = s != null ? s : location.hash ? location.hash.slice(1) : DEPUIS(location.pathname);
    if (a == null) { location.reload(); return; } if (a !== NAVA.ancre) { NAVA.ancre = a; dispatchEvent(new HashChangeEvent('hashchange')); } });
  // clic sur une adresse du site (après les gestionnaires des liens : un preventDefault de leur part est respecté) : sans recharger
  document.addEventListener('click', e => { if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    let u; try { u = new URL(a.href); } catch { return; } if (u.origin !== location.origin) return;
    const h = ADRS.has(u.origin + u.pathname) ? ADRS.get(u.origin + u.pathname) : DEPUIS(u.pathname); if (h == null) return; e.preventDefault(); go(h); });
  history.replaceState(Object.assign({}, history.state, { emb: NAVA.ancre }), '');
}
// page vue de chaque navigation (après les gestionnaires ci-dessus, qui mettent l'ancre à jour) ; un remplacement sur le même écran ne compte pas
addEventListener('hashchange', e => { const r = MESURE.rempl; MESURE.rempl = false; if (e.isTrusted ? !NAVA.chemin || location.hash.length > 1 : !r) MESURE.vue(); });
// index des adresses hors règle simple (grandes villes, homonymes de sommets) ; puis le site met l'adresse et les balises à jour (synchro dans App)
fetch('seo/index.json').then(r => r.json()).then(x => { for (const k in x.villes) apprend(k, x.villes[k]); for (const k in x.exceptions) apprend(k, x.exceptions[k]); NAVA.index = x; dispatchEvent(new Event('emb-adresses')); }).catch(() => {});
// les liens « #ancre » écrits dans le site (app.js, pages/*.js) deviennent de vraies adresses en mode chemin
const html = !NAVA.chemin ? html0 : (...a) => { const r = html0(...a), vu = new Set(), f = n => { if (!n || typeof n !== 'object' || vu.has(n)) return; vu.add(n); if (Array.isArray(n)) { n.forEach(f); return; } const p = n.props; if (!p) return;
  if (n.type === 'a' && typeof p.href === 'string' && p.href[0] === '#' && p.href.length > 1) p.href = H(p.href.slice(1)); f(p.children); }; f(r); return r; };
// adresse d'un lieu qu'on ne connaît pas encore (le serveur n'a pas pu le dire) : fichier de son département, puis le lieu
const resout = () => { let p = location.pathname; try { p = decodeURI(p); } catch {} const m = LIEU_RE.exec(p.replace(/\/+$/, '')); if (!m) return Promise.resolve();
  const s = m[1], pe = /^(belgique|suisse|luxembourg)\//.exec(s), ce = pe && (/-(\d{4})(?:-[0-9a-z]+)*$/.exec(s) || [])[1], cp = !pe && (/-(\d{5})(?:-[0-9a-z]{5})?$/.exec(s) || [])[1],
    dep = pe || cp ? null : (/-(\d\d|2a|2b|97\d|be-[a-z]{3}|ch-[a-z]{2}|lu)$/.exec(s) || [])[1];
  const f = pe ? `seo/lieux/${{ belgique: 'be', suisse: 'ch', luxembourg: 'lu' }[pe[1]]}-${ce ? ce[0] : '0'}.json` : cp ? `seo/lieux/${/^9[78]/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2)}.json` : `seo/lieux/p-${dep}.json`;
  // sommet, col, station : fichier du département, puis (sommets de 1 000 à 1 500 m) p-<dép>.b.json ; lieu déplacé à l'étranger : alias vers sa nouvelle adresse
  const lit = u => fetch(u).then(r => r.json()), cherchant = dep && !/^[a-z]{2}-|^lu$/.test(dep) ? lit(f).then(o => (o.p || []).some(x => x[1] === s) || (o.alias && o.alias[s]) ? o : lit(`seo/lieux/p-${dep}.b.json`).catch(() => o)) : lit(f);
  return cherchant.then(o => { if (o.alias && o.alias[s] && /\//.test(o.alias[s]) && o.p) { try { history.replaceState(history.state, '', '/' + o.alias[s] + (m[2] ? '/jour-' + m[2] : m[3] ? '/10-jours' : '')); } catch {} return resout(); }
    const L = o.c || o.p || [], sl = (o.alias && o.alias[s]) || s, r = L.find(x => x[1] === sl); if (!r) return; apprend(r[0], r[1]);
    return commune({ k: o.p ? 's' : 'c', id: r[0], n: r[2], dep: (o.p ? r[8] : r[7]) || o.dep || r[7] }).catch(() => {}).then(() => go(m[2] ? `jour-${r[0]}-${m[2]}` : m[3] ? 'jours-' + r[0] : 'ville-' + r[0], true)); }).catch(() => {}); };
// balises du référencement (titre, description, adresse canonique, partage) à chaque navigation, d'après seo/pages.json (même règle que le serveur)
let SEOPE = null, SEOPE_P = null; const seoEtr = () => SEOPE_P || (SEOPE_P = fetch('seo/pages-etranger.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { SEOPE = j; NAVA.n = (NAVA.n || 0) + 1; dispatchEvent(new Event('emb-adresses')); }));
let SEOP = null; fetch('seo/pages.json').then(r => r.ok ? r.json() : null).then(j => { if (j && j.pages) { SEOP = j; dispatchEvent(new Event('emb-adresses')); } }).catch(() => {});
const seoRemplit = (t, v) => { if (typeof t !== 'string') return null; let vide = false; const r = t.replace(/\{(\w+)\}/g, (_, k) => { const x = v[k]; if (x == null || x === '') { vide = true; return ''; } return String(x); }); return vide ? null : r; };
const seoChoisit = (L, v, max) => { const ok = L.map(t => seoRemplit(t, v)).filter(Boolean); return ok.find(x => x.length <= max) || ok.sort((a, b) => a.length - b.length)[0] || null; };
const seoTextes = (m, v, pf, max) => { const s = k => m && typeof m[k] === 'string' ? m[k] : undefined, l = k => m && Array.isArray(m[k]) ? m[k] : [];
  const liste = (k, rk, mx) => (pf ? seoChoisit([s(pf + k), ...l(pf + rk)], v, mx) : null) || seoChoisit([s(k), ...l(rk)], v, mx);
  return { titre: liste('titre', 'titres_repli', max), description: liste('description', 'description_repli', 160), image: (pf && seoRemplit(s(pf + 'image'), v)) || seoRemplit(s('image'), v) }; };
// nom du département qui répète celui du lieu (Paris / Paris, Belfort / Territoire de Belfort) : « Météo Paris (75001) » plutôt que « (Paris) » (même règle que le serveur, sansRedite)
const seoNorme = x => ESLUG(x || ''), seoRedite = (t, nom, dn, code) => { if (!t || !nom || !dn || !('-' + seoNorme(dn) + '-').includes('-' + seoNorme(nom) + '-')) return t; const f = x => typeof x === 'string' ? x.split(`(${dn})`).join(`(${code})`).split(`(${dn}, `).join('(') : x; return { ...t, titre: f(t.titre), description: f(t.description) }; };
const seoJour = i => i === 0 ? 'aujourd’hui' : i === 1 ? 'demain' : new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.now() + i * 864e5));
const seoMeta = (k, v, prop) => { if (v == null) return; let m = document.head.querySelector(prop ? `meta[property="${k}"]` : `meta[name="${k}"]`); if (!m) { m = document.createElement('meta'); m.setAttribute(prop ? 'property' : 'name', k); document.head.appendChild(m); } m.setAttribute('content', v); };
const TETE = (h, c) => { const P = SEOP; if (!P) return;
  // page d'arrivée : le serveur a déjà écrit son titre, sa description et sa canonique (année de Noël, enneigement daté, canonique d'une station
  // vers sa fiche /montagne/…) ; on n'y touche qu'après une première navigation dans le site
  if (window.EMB_ADR && EMB_ADR.route != null && !EMB_ADR.introuvable && !TETE.vu) { if (h === EMB_ADR.route) return; TETE.vu = 1; }
  const S = P.site || {}, max = S.longueur_max_titre || 60, CAN = 'https://embelliemeteo.com', mil = z => String(Math.round(z)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); let m, t = null, ch = null;
  if (!h) { t = seoTextes(P.pages.accueil, {}, '', max); ch = '/'; }
  else if ((m = /^(?:ville-(.+)|jour-(.+)-([0-6])|jours-(.+))$/.exec(h))) { const id = m[1] || m[2] || m[4]; if (id !== c.id) return;
    const o = c.com || {}, ty = o.k === 's' ? o.ty || 'sommet' : null, dep = depBase(DEP(c)), s = slugLieu(id), pe = paysDe(dep);
    if (pe && !SEOPE) { seoEtr(); return; }   // modèles des lieux étrangers : seo/pages-etranger.json, lu seulement pour eux
    // hors de France : {pays} (Belgique), {en_pays} (en Belgique, au Luxembourg), {dans} (dans la province de Namur, dans le canton du Valais), {dep_nom} (Valais, Suisse)
    const v = { nom: c.n, nom_court: ty ? c.n.split(' / ')[0].trim() : c.n, dep, dep_nom: pe ? depCourt(dep) : DEPN[dep] || '', pays: pe ? (c.n === pe ? '' : pe) : 'France', en_pays: pe ? EN_PAYS[dep.slice(0, 2)] : 'en France', dans: pe ? (DEPE[dep] || [0, EN_PAYS[dep.slice(0, 2)]])[1] : enDep(DEPN[dep]),
      altitude: o.z != null && isFinite(o.z) ? mil(o.z) : null, jour: m[3] != null ? seoJour(+m[3] + 1) : null, slug: s && s.replace(/^(?:sommet|col|station)\//, ''), cp: s && (/-(\d{5})(?:-[0-9a-z]{5})?$/.exec(s) || [])[1] };
    t = pe ? seoTextes(ty ? SEOPE['lieu_' + ty] || P['lieu_' + ty] : SEOPE.lieu_etranger || P.lieu_etranger, v, m[2] ? 'jour_' : m[4] ? 'jours10_' : '', max)
      : seoRedite(seoTextes(ty ? P['lieu_' + ty] || P.lieu : P.lieu, v, m[2] ? 'jour_' : m[4] ? 'jours10_' : '', max), c.n, v.dep_nom, v.cp || dep); ch = s ? '/' + s : null; }
  else if ((m = /^montagne-(.+)$/.exec(h))) { const st = typeof MG !== 'undefined' && MG && MG.stations ? MG.stations.find(x => x.id === m[1]) : null, n = st ? st.n : NAVA.index && NAVA.index.stations ? NAVA.index.stations[m[1]] : null; if (!n) return;
    t = seoTextes(P.montagne_station, { nom: n, id: m[1], massif: st && st.m, haut: st && st.z && st.z[0] != null ? mil(st.z[0]) : null, bas: st && st.z && st.z[2] != null ? mil(st.z[2]) : null }, '', max); ch = '/montagne/' + m[1]; }
  else if ((m = /^marees-([a-z0-9-]+)$/.exec(h))) { const v = (window.EMB_MAREES || {})[m[1]]; if (!v || !P.marees_port) return; t = seoTextes(P.marees_port, v, v.coef_ok ? '' : 'sans_coef_', max); ch = '/marees/' + m[1]; }
  else { const p = P.pages[h]; if (!p || p.facultatif) return; t = seoTextes(p, {}, '', max); ch = p.chemin || '/' + h; }
  if (!t || !t.titre) return;
  document.title = t.titre; MESURE.titre(h); seoMeta('description', t.description); seoMeta('og:title', t.titre, 1); seoMeta('og:description', t.description, 1); seoMeta('twitter:title', t.titre); seoMeta('twitter:description', t.description);
  if (ch) { seoMeta('og:url', CAN + ch, 1); let l = document.head.querySelector('link[rel="canonical"]'); if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.appendChild(l); } l.href = CAN + ch; }
  // page introuvable (404) : une fois dans le site, l'adresse est celle de l'accueil, le noindex posé par le serveur pour la 404 n'a plus lieu d'être
  if (window.EMB_ADR && EMB_ADR.introuvable) { EMB_ADR.introuvable = 0; document.querySelectorAll('meta[name="robots"][data-emb]').forEach(x => x.remove()); } };

/* ---------- villes : le même front d'exemple, décalé selon la ville ---------- */
const V = [['Nantes',-1.553,47.218,10,5,1,'44000'],['Paris',2.352,48.857,7,3,.8,'75000'],['Lyon',4.835,45.764,7,2,.6,'69000'],['Brest',-4.486,48.39,11,7,1.1,'29200'],['Marseille',5.37,43.297,14,6,0,'13000'],['Rennes',-1.678,48.117,10,4,1.1,'35000'],['Cherbourg',-1.62,49.63,11,7,1,'50100'],['Lille',3.057,50.63,6,3,.9,'59000'],['Strasbourg',7.75,48.573,4,1,.6,'67000'],['Dijon',5.04,47.32,5,2,.6,'21000'],['Limoges',1.26,45.83,8,3,.8,'87000'],['Bordeaux',-.579,44.838,13,5,.9,'33000'],['Toulouse',1.444,43.605,12,4,.6,'31000'],['Nice',7.26,43.70,14,7,0,'06000'],['Ajaccio',8.74,41.92,15,8,0,'20000'],['Angers',-.55,47.47,9,4,1,'49000'],['Tours',.69,47.39,8,3,.9,'37000'],['Le Mans',.2,48,8,3,.9,'72000'],['Caen',-.37,49.18,9,5,1,'14000'],['Rouen',1.1,49.44,8,4,.9,'76000'],['Le Havre',.11,49.49,9,6,1,'76600'],['Amiens',2.3,49.89,6,3,.9,'80000'],['Reims',4.03,49.26,5,2,.7,'51100'],['Metz',6.18,49.12,4,1,.7,'57000'],['Nancy',6.18,48.69,4,1,.7,'54000'],['Mulhouse',7.34,47.75,4,0,.6,'68100'],['Besançon',6.02,47.24,4,1,.7,'25000'],['Orléans',1.9,47.9,7,3,.8,'45000'],['Bourges',2.4,47.08,7,2,.8,'18000'],['Poitiers',.34,46.58,9,4,.9,'86000'],['La Rochelle',-1.15,46.16,11,6,1,'17000'],['Clermont-Ferrand',3.08,45.78,7,1,.6,'63000'],['Saint-Étienne',4.39,45.44,6,1,.6,'42000'],['Grenoble',5.72,45.19,6,0,.6,'38000'],['Chambéry',5.92,45.57,6,0,.7,'73000'],['Annecy',6.13,45.9,5,0,.7,'74000'],['Valence',4.89,44.93,8,3,.4,'26000'],['Avignon',4.81,43.95,12,4,0,'84000'],['Nîmes',4.36,43.84,13,5,0,'30000'],['Montpellier',3.88,43.61,14,6,0,'34000'],['Perpignan',2.9,42.7,14,7,0,'66000'],['Toulon',5.93,43.12,14,8,0,'83000'],['Pau',-.37,43.3,12,4,.8,'64000'],['Biarritz',-1.56,43.48,14,8,1,'64200'],['Vannes',-2.76,47.66,10,6,1,'56000'],['Quimper',-4.1,48,11,7,1.1,'29000'],['Saint-Malo',-2.01,48.65,10,6,1,'35400'],['Saint-Nazaire',-2.21,47.27,11,6,1,'44600'],['Bastia',9.45,42.7,15,8,0,'20200']]
  .map((c, i) => ({ n: c[0], id: slug(c[0]), i, lo: c[1], la: c[2], x: (c[1] + 12.6) * 64 / 1440, y: (Y1 - my(c[2])) * 64 / 900, cp: c[6] }));
const ONMAP = 15, CARD = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
/* ---------- vraies prévisions : AROME (Météo-France) heure par heure, puis IFS (CEPMMT) ---------- */
let D, T0, OFF, N, H0, ANC = false; const CACHE = {};
// modèles de la feuille « scénarios » (clés de previsions.json four.m), dans l'ordre d'affichage
const SC_MOD = [['aro', 'AROME', 'Météo-France, 1,3 km'], ['arp', 'ARPEGE', 'Météo-France'], ['ifs', 'IFS', 'ECMWF, Centre européen'], ['icon', 'ICON', 'Service allemand'], ['ch2', 'ICON-CH2', 'MeteoSwiss, 2 km'], ['gfs', 'GFS', 'NOAA, américain']];
const PZ = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23' }), MAJ = s => s[0].toUpperCase() + s.slice(1);
// heure de Paris d'un instant : formatToParts est lent (des centaines d'appels au premier affichage) -> résultat gardé par instant, rendu en copie (même valeur qu'avant)
const PZC = new Map(), paris = ms => { let r = PZC.get(ms); if (!r) { const o = {}; for (const p of PZ.formatToParts(new Date(ms))) o[p.type] = p.value; r = { h: +o.hour % 24, j: o.weekday, d: +o.day, m: o.month, k: o.day + o.month }; if (PZC.size > 5000) PZC.clear(); PZC.set(ms, r); } return { ...r }; };
const hm = () => { const d = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()), g = n => d.find(x => x.type === n).value; return g('hour') + NB + 'h' + NB + g('minute'); }, ms = k => T0 + k * 36e5, P = k => paris(ms(k)), HN = k => P(k).h, court = p => MAJ(p.j.slice(0, 3)) + '. ' + p.d, NMAP = 14;
// fourchettes d'après l'écart entre modèles (previsions.json « four », montagne.json « f ») : affichées seulement quand elles disent quelque chose
// date de Paris AAAA-MM-JJ : même format que toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }), sans recréer le format à chaque appel
const ISOF = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }), isoP = t => { const d = new Date(t); return isNaN(d) ? 'Invalid Date' : ISOF.format(d); };
const plT = (v, a, b) => { const lo = Math.round(v + a), hi = Math.round(v + b); return hi - lo >= 3 ? [lo, hi] : null; };   // température : 3 °C d'écart au moins
const plQ = (v, ra, rb) => { if (!(v >= .5) || ra == null || rb == null) return null; const lo = v * ra, hi = v * rb, R = x => x < 10 ? Math.round(x) : Math.round(x / 5) * 5; return R(hi) - R(lo) >= 2 && hi >= 1.5 * Math.max(lo, .5) ? [lo < .5 ? 0 : R(lo), R(hi)] : null; };   // quantité : 2 mm (ou cm) et 50 % d'écart au moins
const txQ = (q, u) => q[0] ? `${q[0]} à ${q[1]}${NB}${u}` : `jusqu’à ${q[1]}${NB}${u}`;
function fourV(s, c) { const F = D.four; if (!F || !F.v || !D.villes[c.i] || D.villes[c.i].id !== c.id || !F.v[c.i]) return;
  [...s.week, ...(s.jx || [])].forEach((d, n) => { const j = F.jours.indexOf(isoP(ms(0) + (n + 1) * 864e5)), f = j >= 0 ? F.v[c.i][j] : null; if (!f || f[0] == null) return;
    const ra = f[4] >= .5 ? f[5] / f[4] : null, rb = f[4] >= .5 ? f[6] / f[4] : null; d.f4 = f; d.fm = F.m ? Object.entries(F.m).map(([k, v]) => [k, v[c.i] && v[c.i][j]]).filter(x => x[1] && x[1][0] != null) : null; d.fx = plT(d.hi, f[0], f[1]); if (d.fx) d.fx[0] = Math.max(d.fx[0], Math.round(d.lo)); if (d.fx && d.fx[1] - d.fx[0] < 3) d.fx = null; d.fn = plT(d.lo, f[2], f[3]); d.frn = plQ(d.rn, ra, rb); d.fsn = plQ(d.sn, ra, rb); }); }
// iso 0 et limite pluie-neige (jours) des pas de 3 h ajoutés d'après GFS (jours.pas_gfs, voir modeles.densifie3 et ISO3_MARGE) : au plus 150 m hors de
// l'intervalle de leurs deux voisins. Données publiées avant la borne de la collecte (18/12) : l'iso 0 de GFS sautait de plus de 1 000 m d'un pas à l'autre
// (Saint-Pierre-de-Chartreuse, jeudi 24 : 680, 2 400, 1 460, 2 240, 3 060 m de 1 h à 13 h). Sans effet sur des données déjà bornées.
const ISO3M = 150, iso3B = (J, r) => { if (!r || !J.pas_gfs || !J.pas_gfs.length) return r; const P = J.pas;
  for (const s of J.pas_gfs) { const k = P.indexOf(s), a = r[k - 1], b = r[k + 1]; if (k < 1 || k >= P.length - 1 || r[k] == null || a == null || b == null) continue;
    r[k] = Math.min(Math.max(r[k], Math.min(a, b) - ISO3M), Math.max(a, b) + ISO3M); } return r; };
function prepare(d) { D = d; if (d.jours) for (const k of ['z0', 'l7']) (d.jours[k] || []).forEach(r => iso3B(d.jours, r)); const run = Date.parse(d.run), now = Math.round(Date.now() / 36e5) * 36e5, v = DEMO ? 1 : Math.round((now - run) / 36e5); OFF = cl(v, 1, d.heures - 18); /* prototype (données figées) : toute la prévision AROME, comme juste après sa sortie */ ANC = v > OFF + 1; T0 = run + OFF * 36e5; N = d.heures - OFF; }
const quand = k => { const a = paris(Date.now()), b = P(k), dm = paris(Date.now() + 864e5), h = b.h === 0 ? 'minuit' : b.h + NB + 'h'; return b.k === a.k ? h : b.k === dm.k ? (b.h === 0 ? 'minuit' : b.h < 6 ? h + ' cette nuit' : 'demain ' + h) : b.j + ' ' + h; };
const jour = (c, t) => { const d = new Date(t), n = (t - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, de = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365) * Math.PI / 180, la = c.la * Math.PI / 180, ha = ((d.getUTCHours() + d.getUTCMinutes() / 60 - 12) * 15 + c.lo) * Math.PI / 180; return Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(ha) > -.01; };
// x : risque d'orage (o, %), grésil (gl, mm/h), humidité (h, %), vent (w, km/h), nuages bas (cl, %), température (t, °C), voile de nuages hauts seuls (vo)
// brouillard : air saturé et vent faible. Règle d'origine (h >= 97, vent <= 10, nuages bas >= 90) OU air à 99 % et vent <= 15 km/h (nuages bas non exigés :
// un brouillard de quelques dizaines de mètres échappe souvent aux nuages bas du modèle). Vérifié sur 161 stations qui mesurent la visibilité (8-13/12) :
// brouillards observés repérés 41 % -> 53 %, aucun brouillard de l'ancienne règle n'est perdu. Sous 0 °C : brouillard givrant.
const BRO = x => ((x.h || 0) >= 97 && (x.w ?? 99) <= 10 && (x.cl || 0) >= 90) || ((x.h || 0) >= 99 && (x.w ?? 99) <= 15);
// ---------- intensité de la pluie : d'après la QUANTITÉ et la durée du créneau, la même règle partout (pictos, mots, phrase du jour, pluie dans l'heure) ----------
// Barème OMM / Météo-France en taux horaire : faible < 2,5 mm/h, modérée 2,5 à 7,6 mm/h, forte au-delà. Sur un créneau plus long, la pluie n'est presque
// jamais régulière (un passage d'une heure plutôt que 3 h de pluie égale) : seuils en cumul du créneau, en dessous de 3 ou 6 fois le seuil horaire.
// 3 h : modérée dès 4 mm, forte dès 10 mm ; 6 h : 6 et 15 mm ; journée : 10 et 25 mm. Entre deux durées : interpolation sur le logarithme de la durée.
// Pourquoi (signalé par Raph le 15/12 : « pluie forte l'après-midi » avec 2 ou 3 mm sur 3 h) : la phrase du jour disait « Forte pluie » dès 8 mm sur la
// JOURNÉE (des créneaux de 2-3 mm/3 h), le picto « Pluie forte » venait dès 4 mm/h (l'heure AROME la plus arrosée d'un créneau), et un pas de 6 h du
// mélange de modèles était jugé comme un pas de 3 h (12 mm en 6 h = « forte »). Le site ne lit aucun code temps de modèle (WMO 63/65/81/82…) : tout part des mm.
const SPL = [[1, 2.5, 7.6], [3, 4, 10], [6, 6, 15], [24, 10, 25]];
const seuilP = h => { h = Math.min(24, Math.max(1, h || 1)); const e = SPL.find(x => x[0] === h); if (e) return [e[1], e[2]];
  let i = 1; while (i < SPL.length - 1 && SPL[i][0] < h) i++; const [a, ma, fa] = SPL[i - 1], [b, mb, fb] = SPL[i], q = Math.log(h / a) / Math.log(b / a); return [ma + (mb - ma) * q, fa + (fb - fa) * q]; };
const intP = (r, h = 1) => { const [m, f] = seuilP(h); return r >= f ? 2 : r >= m ? 1 : 0; };   // 0 faible, 1 modérée, 2 forte : r mm tombés en h heures
const MOTP = ['faible', 'modérée', 'forte'];
const relP = (im, l) => /^pluie[123]$/.test(im) ? 'pluie' + (1 + l) : im;   // picto de pluie remis au niveau l (les autres : averse, orage, neige… inchangés)
// niveau d'un créneau de st heures fait des pas ks : le plus fort de son cumul et de chacun de ses pas (heure AROME, ou pas de 3 ou 6 h du mélange, g.dt)
const nivP = (g, ks, st) => Math.max(intP(sum(ks.map(k => g.r[k] || 0)), st), ...ks.map(k => intP(g.r[k] || 0, g.dt ? g.dt[k] || st : 1)));
// f : échelle des seuils de présence (0,1 mm) et de bruine ; d (x.du, sinon f) : durée du pas en heures, pour l'intensité de la pluie et de la neige
// averses (soleil ou lune, nuage et pluie ou flocons) : ciel à moins de 80 % couvert (heure AROME). Mélange de modèles (pas de 3 ou 6 h) : x.ca, nuages
// moyens du pas (début et fin), et x.av = 50 % : sa nébulosité n'est qu'un instant et il ne distingue pas les averses ; un pas de neige à 70 % de nuages
// montrait un soleil sur des flocons (lundi 21/12 à Saint-Pierre-de-Chartreuse, signalé par Raph le 16/12) : nuage et flocons, sauf ciel vraiment dégagé
const ico = (r, n, cc, j, f = 1, x = {}, d = x.du ?? f) => r >= .1 * f ? ((x.o || 0) >= (n >= r * .5 ? 75 : 40) ? ((x.gl || 0) >= 1.5 && x.o >= 60 ? 'grele' : 'orage')
    : x.vg ? (r < .3 * f && (x.cl || 0) >= 85 && (x.h || 0) >= 95 ? 'bruinev' : 'verglas')   // pluie (ou bruine) qui gèle en touchant le sol
    : n >= r * .7 ? ((x.ca ?? cc) < (x.av ?? .8) ? (j ? 'averseneige' : 'nuitneige') : n >= 2 * d ? 'neige3' : n >= .5 * d ? 'neige' : 'neige1')   // la lune seulement si le ciel se découvre (averses)
    : n > r * .3 ? 'mele'
    : r < .3 * f && (x.cl || 0) >= 85 && (x.h || 0) >= 95 ? 'bruine'   // un peu d'eau sous des nuages bas épais, air saturé
    : (x.ca ?? cc) < (x.av ?? .8) ? (j ? 'averse' : 'nuitpluie')   // ciel qui se découvre entre deux passages : averses (x.ca, x.av : voir mel, mélange de modèles)
    : 'pluie' + (1 + intP(r, d)))   // barème ci-dessus (intP) : 1 h faible < 2,5 mm, modérée 2,5 à 7,6, forte au-delà ; 3 h : 4 et 10 mm ; 6 h : 6 et 15 mm
  : BRO(x) ? ((x.t ?? 9) < 0 ? 'brouillardg' : 'brouillard')
  : x.vo && cc <= .35 ? (j ? 'voile' : 'nuitvoile')   // nuages hauts seuls (cirrus) : soleil voilé, jamais « couvert »
  : cc >= .95 ? 'nuages' : cc > .7 ? (j ? 'tresnuageux' : 'nuittresnuageux') : cc > .35 ? (j ? 'eclaircies' : 'nuitnuages') : cc >= .15 ? (j ? 'passages' : 'nuitpassages') : j ? 'soleil' : 'nuit';   // nébulosité (échelle des octas) : < 15 % soleil, 15-35 % peu nuageux, 35-70 % éclaircies, 70-95 % très nuageux, >= 95 % couvert
const CIEL = { soleil: 'Soleil', passages: 'Peu nuageux', nuitpassages: 'Quelques nuages', eclaircies: 'Éclaircies', tresnuageux: 'Très nuageux', nuittresnuageux: 'Très nuageux', nuages: 'Couvert', nuit: 'Ciel dégagé', nuitnuages: 'Nuageux', pluie1: 'Pluie faible', bruine: 'Bruine', pluie2: 'Pluie modérée', pluie3: 'Pluie forte', neige: 'Neige',
  neige1: 'Un peu de neige', neige3: 'Forte neige', nuitneige: 'Averses de neige', averseneige: 'Averses de neige', mele: 'Pluie et neige', averse: 'Averses', nuitpluie: 'Averses', orage: 'Orage', grele: 'Orage, risque de grêle', brouillard: 'Brouillard', verglas: 'Pluie verglaçante', bruinev: 'Bruine verglaçante', brouillardg: 'Brouillard givrant', voile: 'Soleil voilé', nuitvoile: 'Ciel voilé' };
// température du thermomètre mouillé (Stull 2011, °C) : décide pluie ou neige mieux que la seule température (étude sur 6 883 stations : 50/50 vers 1 °C par air humide, bien plus haut par air sec)
const twb = (T, H) => { if (T == null) return 9; if (H == null) return T; const h = Math.max(5, Math.min(100, H)); return T * Math.atan(.151977 * Math.sqrt(h + 8.313659)) + Math.atan(T + h) - Math.atan(h - 1.676331) + .00391838 * Math.pow(h, 1.5) * Math.atan(.023101 * h) - 4.686035; };
// ---------- pluie, pluie et neige mêlées, ou neige : 0, 1, 2 (une seule règle pour les pictos, la phrase du jour et les cumuls) ----------
// Altitude affichée (✱ du tableau, « neige dès … m » des phrases, du haut de page et de la page Montagne) : là où il tombe SURTOUT de la neige, 70 % au moins
// (décision de Raph du 16/12 : en voyant le picto neige et « ✱1 000 », on comprend « neige à 1 000 m » ; avant : la limite 50/50 de Météo-France).
// Pluie et neige mêlées : 30 à 70 % de neige, seulement EN DESSOUS de l'altitude affichée. Sources, de la meilleure à l'estimation :
// - AROME-PI (piLim) : θ'w = 0,8 °C (70 %) et 1,2 °C (30 %), règle de piFr (neige = 1,5 − θ'w) ;
// - AROME (lpn.py → lpnT) : pas un champ du modèle ; la collecte calcule, d'après la neige + grésil d'AROME rapportés à toute la précipitation et le relief
//   du modèle à ~10 km, les altitudes où la neige atteint 30 % (z30) et 80 % (z80) ; z70 interpolé entre les deux. Mesuré le 16/12 aux communes (65 heures
//   pluvieuses) : z70 − z30 = 256 m en médiane (quartiles 240-272 m) ;
// - au-delà (~48 h) ou heure sans donnée : z70 = iso 0 − 300 m (− 375 m dès 1 mm/h, LNE, recalé le 17/12 : voir lpnR) et z30 = z70 − 250 m. Mesuré le 16/12 : iso 0 − z70 = 156 m en médiane (quartiles 64-224 m, heures décalées d'une heure, voir lpnR) ;
//   et la limite 50/50 à 300 m sous l'iso 0 sur 1 311 heures des profils IFS (voir lim7), plus ~125 m de 50 à 70 % chez AROME : ~175 m.
// Lieu au-dessus de z70 : neige ; entre z30 et z70 : mêlée ; sous z30 : pluie. Sans altitude ou sans limite : thermomètre mouillé au lieu (température et
// humidité), même règle qu'AROME-PI : neige sous 0,8 °C, mêlée de 0,8 à 1,2 °C, pluie au-delà. Garde-fous : thermomètre mouillé ≤ 0 °C neige, ≥ 2,5 °C pluie.
// La neige mêlée tient peu : elle compte en mm d'eau, jamais en cm (en-tête, créneaux, phrase).
// 18/12 : avec une bande, c'est elle seule qui décide (elle porte déjà l'air froid au sol, voir bandeF) ; garde-fou gardé : pluie dès un thermomètre
// mouillé de 2,5 °C. Avant, « thermomètre mouillé <= 0 °C : neige » passait avant la bande : neige au lieu sous une limite affichée plus haut.
const PNB = 250, typeP = (t, h, z, B) => { const tw = twb(t, h ?? 90); if (tw >= 2.5) return 0;
  if (z != null && B) return z >= B.hi ? 2 : z >= B.lo ? 1 : 0; if (tw <= 0) return 2; return tw < .8 ? 2 : tw <= 1.2 ? 1 : 0; };
const moy = a => sum(a) / a.length, r1 = x => Math.round(x * 10) / 10, CAT = v => v >= .95 ? 'Gris' : v > .7 ? 'Très nuageux' : v > .35 ? 'Éclaircies' : v >= .15 ? 'Passages nuageux' : 'Dégagé';
function serie(c) {
  if (CACHE[c.id]) return CACHE[c.id];
  const q = D.villes[c.i], w = a => a.slice(OFF - 1, OFF - 1 + N), w2 = a => a.slice(OFF, OFF + N), s = { t: w(q.t).map(Math.round), tt: w(q.t), r: w2(q.r), n: w2(q.n), g: w2(q.g), w: w(q.w), a: w(q.a), h: w(q.h), pq: q.pq ? w2(q.pq) : [], or: q.or ? w2(q.or) : [], gx: q.gl ? w2(q.gl) : [], cl: w(q.cl), so: q.so ? w2(q.so) : null, pm: q.pm ? w(q.pm) : null, z0: q.z0 ? w(q.z0) : null };
  // recalage sur les relevés voisins (recal : plusieurs stations, l'âge des relevés y est déjà pris en compte, d'où o.k sans limite de 90 min)
  { const r0 = typeof releve === 'function' ? releve(c) : null, o = (typeof recal === 'function' && recal(c)) || (r0 && r0.m <= 90 ? r0 : (typeof ecart === 'function' && ecart(c)) || r0), h0 = cl(Math.round((MAINT(OBS && OBS.t, 6e5) - ms(0)) / 36e5), 0, N - 1);
    if (o && (o.m <= 90 || o.k)) { const d = cl(o.tr ? o.d : o.t - s.tt[h0], -6, 6); s.rec = { d, o }; s.tt = s.tt.map((v, k) => k < h0 ? v : v + d * Math.exp(-(k - h0) / 5)); s.t = s.tt.map(Math.round); } }
  // risque d'averse : AROME est sec à ±2 h, mais au moins 2 modèles sur 3 voient de la pluie
  s.ra = s.r.map((_, k) => (s.pq[k] || 0) >= 60 && s.r.slice(Math.max(0, k - 2), k + 3).every(v => v < .1));
  s.c = w(q.cl).map((l, k) => 1 - (1 - l / 100) * (1 - q.cm[OFF - 1 + k] / 100) * (1 - .45 * q.ch[OFF - 1 + k] / 100));
  s.f = s.tt.map((t, k) => { const v = s.w[k]; return Math.round(t <= 10 && v > 4.8 ? Math.min(t, 13.12 + .6215 * t + (.3965 * t - 11.37) * Math.pow(v, .16)) : t); });
  s.sat = typeof satCorr === 'function' ? satCorr(c, s) : null;   // nuages des prochaines heures recalés sur l'image satellite
  // 6 premières heures : la part de neige vient d'AROME-PI (theta'w à l'altitude du village) quand elle est connue
  s.pf = s.r.map((_, k) => typeof piFr === 'function' ? piFr(c, ms(k)) : null); s.n = s.n.map((n, k) => s.pf[k] == null ? n : (s.r[k] || 0) * s.pf[k]);
  s.pp = s.r.map((_, k) => peaP(c, ms(k)));   // risque de pluie (%) de l'ensemble PE-AROME, null au-delà de sa portée
  // l'heure en cours : si le radar ne voit rien tomber ici ni dans l'heure qui vient (pluie dans l'heure), le modèle ne fait pas pleuvoir « maintenant »
  { const hN = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), p1 = typeof pluie1h === 'function' ? pluie1h(c, s, hN) : null;
    // sauf la bruine, que le radar ne voit pas : peu d'eau prévue sous des nuages bas épais et un air saturé (règle du Met Office : nuages bas > 85 %)
    const bru = (s.r[hN] || 0) < .4 && (s.cl[hN] || 0) >= 85 && (s.h[hN] || 0) >= 95;
    if (p1 && p1.sec && (s.r[hN] || 0) > 0 && !bru) { s.r[hN] = 0; s.n[hN] = 0; s.secRadar = true; }
    // l'ensemble PE-AROME a plusieurs heures de retard : quand le radar ne voit rien venir dans l'heure, on ne montre pas son risque pour maintenant et l'heure suivante
    if (p1 && p1.sec && !bru) for (const k of [hN, hN + 1]) if (s.pp[k] != null) s.pp[k] = null; }
  // pluie verglaçante : il pleut (au moins 70 % de liquide) alors que l'air est à 0 °C ou moins au sol. AROME ne fait tomber de la pluie
  // par air gelé au sol que s'il y a une couche douce au-dessus (la neige y fond) : c'est la signature « air doux en altitude, froid au sol ».
  // Les 6 premières heures, AROME-PI le dit aussi directement (types de précipitation 3 et 12, pi/lpn.json plan « vg ») : il suffit alors que le lieu
  // ne soit pas franchement au-dessus de 0 °C (+1 °C au plus : la case AROME-PI couvre ~10 km, pentes froides et ville plus douce mêlées).
  s.vg = s.r.map((r, k) => { if (!(r >= .1) || (s.n[k] || 0) > .3 * r) return false; const pv = typeof piVg === 'function' ? piVg(c, ms(k)) : null; return s.tt[k] <= 0 || (pv != null && pv >= .5 && s.tt[k] <= 1); });
  // « Couvert » seulement si les nuages bas et moyens couvrent le ciel (>= 85 %) ; nuages hauts seuls (cirrus) : au plus « Éclaircies »
  // voile (vo) : presque pas de nuages bas ni moyens (< 15 %) sous un ciel de nuages hauts (>= 50 %) : « Soleil voilé », nébulosité ramenée à « peu nuageux » au plus
  s.vo = s.c.map((_, k) => 1 - (1 - cl((s.cl[k] || 0) / 100, 0, 1)) * (1 - cl((q.cm[OFF - 1 + k] || 0) / 100, 0, 1)) < .15 && (q.ch[OFF - 1 + k] || 0) >= 50);
  s.c = s.c.map((v, k) => { const lm = 1 - (1 - cl((s.cl[k] || 0) / 100, 0, 1)) * (1 - cl((q.cm[OFF - 1 + k] || 0) / 100, 0, 1)); return lm >= .85 ? v : lm >= .35 ? Math.min(v, .94) : s.vo[k] ? Math.min(v, .35) : Math.min(v, .7); });
  // heures AROME : son propre partage (s.n, corrigé à l'altitude du village par la collecte), confronté à la limite pluie-neige du lieu (lpnK, sans la
  // correction « il gèle sur place », voir typeP) : s'ils ne disent pas la même chose, pluie et neige mêlées (sauf garde-fous de typeP et pluie verglaçante)
  { const z = zde(c); s.ty = s.r.map((r, k) => { if (!(r >= .1)) return null; const f = (s.n[k] || 0) / r, ca = f >= .7 ? 2 : f > .3 ? 1 : 0; if (s.vg[k] || z == null) return ca;
      const L = typeof lpnB === 'function' ? lpnB(c, s, ms(k), isoT(c, s, ms(k)), s.tt[k], z, { r, h: s.h[k] }) : null; if (L == null) return ca; const cz = typeP(s.tt[k], s.h[k], z, L), tw = twb(s.tt[k], s.h[k] ?? 90);
      const v = ca === cz || (tw <= 0 && ca === 2) || (tw >= 2.5 && ca === 0) ? ca : 1; if (v === 1 && ca !== 1) s.n[k] = r * .5; return v; }); }
  s.i = s.r.map((r, k) => ico(r, s.n[k], s.c[k], jour(c, ms(k)), 1, { o: s.or[k], gl: s.gx[k], h: s.h[k], w: s.w[k], cl: s.cl[k], t: s.tt[k], vo: s.vo[k], vg: s.vg[k] }));
  // brouillard mesuré : une station proche le voit maintenant (visibilité < 1 000 m, ou air saturé et calme avec du brouillard mesuré dans la région, voir brHum)
  // -> brouillard pour l'heure en cours, quoi que dise le modèle (l'observation prime : avant, un modèle à moins de 95 % d'humidité l'effaçait, soit 146 des
  // 445 heures de brouillard mesurées aux stations de visibilité du 8 au 13/12, et ce 14/12 à 9 h Chambéry, Vannes et Poitiers en « Soleil voilé »).
  // Les 2 heures suivantes : seulement si le modèle garde ici un air très humide (>= 95 %) et un vent faible (<= 15 km/h). Pluie prévue : on n'y touche pas.
  // Pourquoi ce garde-fou pour la suite (stations de visibilité, 8-13/12) : le brouillard est très local (station voisine à moins de 30 km : aussi dans le
  // brouillard 1 fois sur 5, 2 fois sur 5 si le modèle donne >= 97 % d'humidité) et il dure (encore là 1 h après : 69 %, 2 h : 55 %, 3 h : 46 %). N'ajoute que du brouillard.
  { const hB = cl(Math.round((MAINT(OBS && OBS.t, 6e5) - ms(0)) / 36e5), 0, N - 1), bo = (typeof brObs === 'function' ? brObs(c) : null) || (typeof brHum === 'function' ? brHum(c, s.h[hB]) : null);
    // brouillard seulement déduit de l'humidité (brHum : juste moins d'une fois sur deux) : on garde la prévision (ciel, picto, phrase) et on signale
    // un « risque de brouillard » à l'heure en cours (s.brR, affiché sous le ciel) ; seul le brouillard mesuré (visibilité < 1 000 m à moins de 10 km) s'impose.
    // Demande de Raph du 15/12 (Saint-Pierre-de-Chartreuse au soleil et Grenoble en partie dans le brouillard, tous deux affichés « Brouillard »).
    if (bo && bo.u != null) { if ((s.r[hB] || 0) < .1 && !/brouillard/.test(s.i[hB])) s.brR = { k: hB, g: s.tt[hB] < 0, o: bo }; }
    else if (bo) { s.bro = bo; s.broK = []; for (let k = hB; k <= Math.min(N - 1, hB + 2); k++) { if ((s.r[k] || 0) >= .1 || (k > hB && !((s.h[k] || 0) >= 95 && (s.w[k] ?? 99) <= 15))) break; if (!/brouillard/.test(s.i[k])) { s.i[k] = s.tt[k] < 0 ? 'brouillardg' : 'brouillard'; s.broK.push(k); } } } }
  const tp = smooth(s.tt), mn = Math.min(...tp), mx = Math.max(...tp), hh = Math.max(3.5, mx - mn), TY = t => 94 - (t - mn) / hh * 70, gx = Math.max(70, ...s.g), GY = g => 59 - g / gx * 55;
  s.tyG = tp.map(TY); /* hauteur de la courbe des températures (graphique 48 h) : surtout pas s.ty, le type de précipitation (pluie, mêlée, neige) calculé plus haut */ s.tl = curve(tp.map((v, k) => [XU(k + .5) * 10, TY(v)])); s.gl = curve(smooth(s.g).map((v, k) => [XU(k + .5) * 10, GY(v)])); s.g1 = TY(16); s.g2 = TY(-3); s.rx = Math.max(2.5, ...s.r); s.gy1 = GY(90); s.gy2 = GY(20); s.zero = mn < 2.5 && mx > -2.5 ? TY(0) : null;
  // la phrase du jour
  const h0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), wet = s.r.map((r, k) => r >= .2 || (r >= .1 && (s.r[k + 1] >= .2))), a = wet.indexOf(true, h0), nom = k => sum(s.n.slice(k, k + 4)) > sum(s.r.slice(k, k + 4)) * .5 ? 'neige' : sum(s.r.slice(k, k + 4).filter((_, j) => s.vg[k + j])) > sum(s.r.slice(k, k + 4)) * .5 ? 'pluie verglaçante' : 'pluie'; let z = a; while (z >= 0 && z < N && (wet[z] || wet[z + 1] || wet[z + 2])) z++;
  const cc = moy(s.c.slice(h0, h0 + 12)), c0 = moy(s.c.slice(h0, h0 + 2)), adj = CAT(cc), adj0 = adj === 'Dégagé' && c0 > .4 ? 'Nuageux puis dégagé' : adj === 'Gris' && c0 <= .4 ? 'Ciel qui se couvre' : adj;
  const fai = a > h0 && s.r.slice(h0, a).some(r => r >= .05); s.say = fai ? `${nom(h0) === 'neige' ? 'Quelques flocons' : 'Quelques gouttes'}, ${nom(a)} plus marquée à partir de ${quand(a)}`.replace('pluie plus marquée', 'vraie pluie') : a < 0 ? (s.ra.slice(h0, h0 + 12).some(Boolean) ? `${adj0}, une averse n’est pas exclue` : `${adj0}, §SEC§`) : a === h0 ? (z >= N ? `${MAJ(nom(h0))} jusqu’à ${P(N - 1).j}` : `${MAJ(nom(h0))} jusqu’à ${quand(z)}`) : (() => {
    // si la pluie est loin, le ciel peut changer d'ici là : on décrit d'abord maintenant, puis la journée qui suit (9 h–17 h)
    const jd = []; for (let k = h0 + 6; k < a; k++) { const hh = HN(k); if (hh >= 9 && hh <= 17) jd.push(k); }
    const c2 = jd.length >= 4 ? moy(jd.map(k => s.c[k])) : null, adj2 = c2 == null ? adj : CAT(c2);
    if (adj2 !== adj) { const qd = P(jd[0]).k === P(h0).k ? 'ensuite' : P(jd[0]).k === paris(Date.now() + 864e5).k ? 'demain' : P(jd[0]).j;
      let qa = quand(a); if (qd === 'demain' && qa.startsWith('demain ')) qa = 'vers ' + qa.slice(7); else if (qd === 'ensuite' && /^\d/.test(qa)) qa = 'vers ' + qa;
      return `${({ Gris: 'Gris', 'Très nuageux': 'Très nuageux', Dégagé: 'Ciel dégagé', Éclaircies: 'Éclaircies', 'Passages nuageux': 'Peu nuageux' })[adj]} pour l’instant, ${({ Gris: 'gris', 'Très nuageux': 'très nuageux', Dégagé: 'beau temps', Éclaircies: 'éclaircies', 'Passages nuageux': 'quelques nuages' })[adj2]} ${qd}, puis ${nom(a)} ${qa}`; }
    return `${adj === 'Éclaircies' ? 'Sec' : adj === 'Passages nuageux' ? 'Quelques nuages, sec' : adj + ' mais sec'} jusqu’à ${quand(a)}, puis ${nom(a)}`.replace('Dégagé mais sec', 'Beau temps'); })();
  // pluie verglaçante dans les 24 h qui ne mène pas la phrase : on la signale quand même
  { const kv = s.vg.findIndex((v, k) => v && wet[k] && k >= h0 && k < h0 + 24); if (kv >= 0 && !/verglaçante/.test(s.say)) s.say += `, risque de pluie verglaçante ${kv <= h0 ? 'en ce moment' : 'à partir de ' + quand(kv)}`; }
  // « Par période » (lot) : picto de pluie au niveau du cumul de la période (i1 - i0 heures) ou de son heure la plus arrosée (intP), comme les créneaux du tableau
  const lot = (i0, i1, f, jf) => { const r = s.r.slice(i0, i1), R = r1(sum(r)), m = s.c.slice(i0, i1), j = jf ?? jour(c, ms((i0 + i1) / 2)), mx = Math.max(...r), sl = a => a.slice(i0, i1), im = R >= .3 ? relP(ico(mx, sum(sl(s.n)) / Math.max(R, .01) * mx, moy(m), j, 1, { o: Math.max(0, ...sl(s.or)), gl: Math.max(0, ...sl(s.gx)), vg: sum(r.filter((_, k) => s.vg[i0 + k])) >= R * .5 }), Math.max(intP(mx, 1), intP(R, i1 - i0))) : (() => { const ib = sl(s.i).filter(x => /brouillard/.test(x)), ic0 = ico(0, 0, moy(m), j, 1, { h: moy(sl(s.h)), w: moy(sl(s.w)), cl: moy(sl(s.cl)), t: moy(sl(s.tt)), vo: sl(s.vo).filter(Boolean).length * 2 > i1 - i0 }); const g = ib.filter(x => x === 'brouillardg').length * 2 > ib.length ? 'brouillardg' : 'brouillard';
      return /brouillard/.test(ic0) ? (ib.length && g === 'brouillardg' ? g : ic0) : ib.length * 2 >= i1 - i0 ? g : ic0; })(); let u = 0, v = 0; for (let k = i0; k < i1; k++) { const r = (s.a[k] || 0) * Math.PI / 180; u += s.w[k] * Math.sin(r); v += s.w[k] * Math.cos(r); } return { im, d: CIEL[im], R, ne: sum(s.n.slice(i0, i1)) > R * .5, a: (Math.atan2(u, v) * 180 / Math.PI + 360) % 360, w: Math.round(moy(s.w.slice(i0, i1))), g: Math.max(...s.g.slice(i0, i1)), lo: Math.min(...s.t.slice(i0, i1)), hi: Math.max(...s.t.slice(i0, i1)) }; };
  s.per = []; for (let k = 0; s.per.length < 6 && k < N;) { const h = HN(k), e = h < 6 ? 6 : h < 12 ? 12 : h < 18 ? 18 : 24, k1 = Math.min(N, k + e - h), dm = P(k).k !== P(0).k && h >= 6, nm = ['Nuit', 'Matin', 'Après-midi', 'Soirée'][e / 6 - 1]; if (k1 - k > 1 || !s.per.length) { const l = lot(k, k1, 0, e === 12 || e === 18 ? true : e === 6 ? false : undefined); s.per.push({ n: dm ? 'Demain ' + nm.toLowerCase().replace('soirée', 'soir') : nm, ...l, t: e === 6 || e === 24 ? l.lo : l.hi }); } k = k1; }
  // les 7 jours : AROME quand il couvre toute la journée, IFS ensuite
  const J = D.jours || { run: D.run, pas: [], t: [], tp: [], c: [] }, ir = Date.parse(J.run),   /* jours absents (collecte en panne) : seulement les jours couverts heure par heure */ it = J.pas.map(p => ir + p * 36e5), T = J.t[c.i], TP = J.tp[c.i], U = J.u ? J.u[c.i] : null;
  // pas du mélange de modèles (IFS, complété par GFS) d'un jour p, après l'heure t0 (ms) ; mel : la série du jour faite de ces pas
  const melX = (p, t0 = -Infinity) => it.map((t, i) => i).filter(i => i && paris(it[i]).k === p.k && it[i] > t0);
  // ty : pluie, mêlée ou neige de chaque pas (typeP) : altitude du lieu et bande pluie-neige (AROME tant qu'il la donne, sinon z70 = iso 0 − 300 m, − 375 m dès 1 mm/h (LNE),
  // comme le ✱ du tableau, lim7), sinon thermomètre mouillé ; avant : neige sous 0,8 °C, pluie au-dessus, jamais mêlée
  const zM = zde(c), tyM = (i, r) => { if (!(r > 0)) return null; const du = J.pas[i + 1] != null ? J.pas[i + 1] - J.pas[i] : 3, h = J.h && J.h[c.i] ? J.h[c.i][i] : null, z0 = J.z0 && J.z0[c.i] ? J.z0[c.i][i] : null;
    let L = zM != null && typeof lpnB === 'function' ? lpnB(c, s, it[i], z0, T[i], zM, { r: r / du, h }) : null; if (L == null) { const hi = l7J(i, z0, r / du); if (hi != null) L = bandeF({ lo: hi - PNB, hi }, z0, T[i], zM, { r: r / du, h }); } return typeP(T[i], h, zM, L); };
  // neige à 70 % d'un pas du mélange (m) : celle de la collecte (l7, profil IFS : thermomètre mouillé et intensité, voir collecte.limite_neige), sinon
  // l'estimation iso 0 − 300 m (− 375 m dès 1 mm/h, LNE ; avant le 17/12 : − 175 / − 275 m)
  // l7 vient du profil d'IFS seul, l'iso 0 affiché du mélange : gardé entre GXI et LNI sous cet iso 0 (basI, capI)
  const L7 = J.l7 && J.l7[c.i] ? J.l7[c.i] : null, l7J = (i, z0, rh) => L7 && L7[i] != null ? capI(basI(L7[i], z0, T[i], zM, { r: rh, h: J.h && J.h[c.i] ? J.h[c.i][i] : null }), z0, T[i], zM) : z0 != null ? z0 - LNE(rh) : null;
  const mel = x => { const R = x.map(i => r1(Math.max(0, (TP[i + 1] ?? TP[i]) - TP[i]))), cv = x.map(i => J.c[c.i][i] / 100), ty = x.map((i, k) => tyM(i, R[k])); return { ty, sn: R.map((r, k) => ty[k] === 2 ? r : 0), hr: x.map(i => paris(it[i]).h), t: x.map(i => Math.round(T[i])), r: R, w: x.map(i => Math.round(J.w[c.i][i])), g: x.map(i => J.g[c.i][i + 1] ?? J.g[c.i][i]), c: cv, i: x.map((i, k) => ico(R[k], R[k] * [0, .5, 1][ty[k] ?? 0], cv[k], jour(c, it[i]), 3, { du: J.pas[i + 1] != null ? J.pas[i + 1] - J.pas[i] : 3, av: .5, ca: (J.c[c.i][i] + (J.c[c.i][i + 1] ?? J.c[c.i][i])) / 200 })), tp: x.map(i => T[i]), ra: J.pq ? Math.max(0, ...x.map(i => J.pq[c.i][i + 1] ?? 0)) >= 25 : false, pq: J.pq ? x.map(i => J.pq[c.i][i + 1] ?? null) : null,
      l7: x.map(i => { const du = J.pas[i + 1] != null ? J.pas[i + 1] - J.pas[i] : 3, rr = Math.max(0, (TP[i + 1] ?? TP[i]) - TP[i]) / du; return l7J(i, J.z0 && J.z0[c.i] ? J.z0[c.i][i] : null, rr); }),
      // pression, isotherme 0 °C, direction du vent et humidité du mélange de modèles (IFS) : seulement si la série du jour est complète
      ...Object.fromEntries(['pm', 'z0', 'a', 'h'].map(k => [k, J[k] && J[k][c.i] && x.every(i => J[k][c.i][i] != null) ? x.map(i => J[k][c.i][i]) : (k === 'pm' || k === 'z0') && J[k] && J[k][c.i] ? x.map(i => J[k][c.i][i]) : null]).filter(([, v]) => v)),
      so: J.so && J.so[c.i] ? x.map(i => { const v = J.so[c.i][i + 1]; return v == null || v < 0 ? -1 : v * (J.pas[i + 1] - J.pas[i]); }) : null,
      dt: x.map(i => J.pas[i + 1] != null ? J.pas[i + 1] - J.pas[i] : null), ts: x.map(i => it[i]) }; };   // dt : durée réelle de chaque pas (h), jusqu'à l'échéance suivante ; ts : son heure (ms)
  const jourS = (_, n) => { const p = paris(ms(0) + (n + 1) * 864e5), hs = Array.from({ length: N }, (_, k) => k).filter(k => P(k).k === p.k); let g, src;
    if (hs.length >= 18) { const z = a => hs.map(k => a[k]); g = { hr: hs.map(HN), a: z(s.a), t: z(s.t), f: z(s.f), r: z(s.r), n: z(s.n), w: z(s.w), g: z(s.g), h: z(s.h), i: z(s.i), c: z(s.c), vg: z(s.vg), tp: z(s.tt), cl: z(s.cl), cm: hs.map(k => (s.n[k] || 0) * CMM(s.tt[k])), ra: hs.some(k => s.ra[k]), ty: z(s.ty), o: Math.max(0, ...z(s.or).map(v => v || 0)), so: s.so ? z(s.so) : null, pq: z(s.pq), pp: z(s.pp), pm: s.pm ? z(s.pm) : null, z0: s.z0 ? z(s.z0) : null, ts: hs.map(ms) }; src = 'Météo-France, AROME'; }
    // fin de journée que la prévision AROME n'atteint pas encore (signalé par Raph le 16/12 à 5 h 25 : le tableau du lendemain s'arrêtait à 16 h, AROME 00 h
    // finissant à 18 h) : les pas suivants du mélange de modèles (19 h, 22 h) complètent le jour, chacun avec sa durée (g.dt : 1 h pour AROME, 3 h ensuite).
    // Valeurs que le mélange ne donne pas (nuages bas, pluie verglaçante, risque PE-AROME…) : vides. Pluie, mêlée ou neige : règle du mélange (typeP).
    if (hs.length >= 18) { const q = melX(p, ms(hs[hs.length - 1])); if (q.length) { const m = mel(q), nA = g.hr.length, nq = q.length, vide = n => Array(n).fill(null), ajoute = (k, v) => { if (g[k] || v) g[k] = [...(g[k] || vide(nA)), ...(v || vide(nq))]; };
      for (const k of ['hr', 't', 'r', 'w', 'g', 'c', 'i', 'tp', 'ts', 'ty']) g[k] = [...g[k], ...m[k]];
      const mn = m.r.map((r, k) => r * [0, .5, 1][m.ty[k] ?? 0]);
      g.f = [...g.f, ...m.t.map((t, k) => RES7(t, m.w[k]))]; g.n = [...g.n, ...mn]; g.vg = [...g.vg, ...Array(nq).fill(false)];
      ajoute('a', m.a); ajoute('h', m.h); ajoute('cl', null); ajoute('pq', m.pq); ajoute('pp', null); ajoute('pm', m.pm); ajoute('z0', m.z0); ajoute('l7', m.l7);
      if (g.so) g.so = [...g.so, ...(m.so || Array(nq).fill(-1))];
      g.dt = [...Array(nA).fill(1), ...m.dt]; src = `Météo-France, AROME jusqu’à ${g.hr[nA - 1] + 1}${NB}h, puis mélange de modèles`; } }
    else { g = mel(melX(p)); src = 'Mélange de modèles'; }
    // neige comptée (g.sn, mm d'eau) : seulement les heures ou pas de neige (typeP : 2) ; la neige mêlée (1) compte en pluie, jamais en cm (elle tient peu)
    if (!g.ty) g.ty = g.r.map(() => null);
    g.sn = g.r.map((r, k) => g.ty[k] === 2 ? (g.n ? Math.min(r, g.n[k] || 0) : r) : 0);
    g.cm = g.sn.map((v, k) => v * CMM(g.tp ? g.tp[k] : 0));
    const R = r1(sum(g.r)), de = g.c.filter((_, k) => g.hr[k] > 7 && g.hr[k] < 18), m = moy(de.length ? de : g.c), am = sum(g.r.filter((_, k) => g.hr[k] < 12)), gel = Math.min(...g.t) < 0, nei = g.i.filter(x => /neige/.test(x)).length > g.i.filter(x => /pluie|averse/.test(x)).length, ns = g.sn, fn = sum(ns) / Math.max(.1, R), fme = sum(g.r.filter((_, k) => g.ty[k] === 1)) / Math.max(.1, R), mi = ns.findIndex(v => v > .1), ordre = mi > 0 && g.r.slice(0, mi).some(v => v >= .2) ? 'Pluie puis neige' : 'Neige puis pluie';
    // part de neige : l'eau tombée pendant les heures (AROME) ou les pas (mélange de modèles) où il neige, et non plus « tout ou rien » selon le picto le plus fréquent (les jours mêlés perdaient leur neige)
    // brouillard (jours heure par heure seulement) : « le matin » si au moins 2 heures entre 6 h et 11 h, « persistant » si au moins 7 heures entre 8 h et 17 h
    const fb = g.i.map((x, k) => /brouillard/.test(x) ? g.hr[k] : -1).filter(h => h >= 0), fgi = g.i.some(x => x === 'brouillardg'), fm = fb.filter(h => h >= 6 && h <= 11), fj = fb.filter(h => h >= 8 && h <= 17).length;
    const brj = g.hr.length < 20 || R >= 1 ? '' : fj >= 7 ? 'jour' : fm.length >= 2 ? 'matin' : '', bdis = brj === 'matin' ? Math.max(...fb.filter(h => h >= 5 && h <= 13)) + 1 : null, BR = fgi ? 'Brouillard givrant' : 'Brouillard';
    // ensoleillement : heures de soleil estimées du rayonnement (part de l'heure ensoleillée, en %) ; inconnu si une valeur manque
    const soj = g.so && g.so.length && g.so.every(v => v >= 0) ? sum(g.so) / 100 : null;
    // intensité de la pluie du jour (intP) : la plus forte des lignes du tableau du jour (mêmes créneaux de 3 ou 6 h que pasK, et chacun de leurs pas),
    // et le cumul de la journée (forte dès 25 mm). Avant : « Forte pluie » dès 8 mm sur la journée, même en créneaux de 2-3 mm/3 h.
    const lvJ = R >= 1 ? Math.max(intP(R, 24), ...pasK(g, n < P37 ? 3 : 6).map(o => nivP(g, o.ks, o.st))) : 0;
    // jour surtout de pluie et neige mêlées : la moitié de l'eau au moins, ou plus de mêlée que de neige quand les deux font la moitié
    const mlj = fn < .7 && (fme >= .5 || (fn + fme >= .5 && fme >= fn));
    const og = (g.o || 0) >= 50, im = R >= 1 ? (og ? 'orage' : fn >= .7 ? (R >= 10 ? 'neige3' : R >= 3 ? 'neige' : 'neige1') : mlj || fn > .3 ? 'mele' : 'pluie' + (1 + lvJ)) : ico(0, 0, m, true), part = am > R * .75 ? ' le matin' : am < R * .25 ? ' l’après-midi' : '';
    const uu = U ? it.map((x, i) => paris(x).k === p.k ? U[i] : null).filter(v => v !== null) : [], uj = uu.length ? moy(uu) : 0;
    // fiabilité du jour (%) : accord des scénarios des ensembles européen et américain (ens.py) ; à défaut, l'ancien écart entre modèles (uj)
    const FI = J.fi ? J.fi[c.i] : null, fv = FI ? it.map((x, i) => paris(x).k === p.k ? FI[i] : null).filter(v => v != null) : [], fi = fv.length ? Math.round(moy(fv)) : null;
    // eau tombée en neige (mm) puis épaisseur de neige fraîche (cm, table CMM heure par heure ou pas par pas, comme les créneaux du tableau)
    const sw = R >= .2 ? r1(R * cl(fn, 0, 1)) : 0, rn = R >= .2 ? r1(R - sw) : 0;
    // épaisseur du jour = somme de celles des créneaux (g.cm), pour le mélange aussi : avant, eau de neige du jour × CMM(température moyenne), qui ne
    // retombait pas sur les créneaux (lundi 21/12 à Saint-Pierre-de-Chartreuse : « 2 cm » en tête, deux créneaux à « < 1 cm » faisant 1,4 cm)
    const sn = sw <= 0 ? 0 : r1(sum(g.cm));
    const vgw = g.vg ? sum(g.r.filter((_, k) => g.vg[k])) : 0, vgM = vgw >= .2 && vgw >= R * .5, imv = vgM && !og ? 'verglas' : brj === 'jour' ? (fgi ? 'brouillardg' : 'brouillard') : im;
    const APR = { nuages: 'ciel gris', tresnuageux: 'très nuageux', eclaircies: 'éclaircies', passages: 'peu nuageux', soleil: 'soleil', voile: 'soleil voilé' }, av = g.ra ? (Math.max(...g.t) <= 1 ? ', quelques flocons possibles' : ', une averse possible') : '';
    return { p, d: court(p), im: imv, uj, sn, rn, so: soj, br: brj ? { t: brj, h: bdis, g: fgi } : null, fi, conf: fi != null ? (fi < 50 ? 'Incertain' : fi < 75 ? 'Assez incertain' : '') : uj >= 2.6 ? 'Incertain' : uj >= 1.7 ? 'Assez incertain' : '', x: (vgM && !og ? (R >= 1 ? 'Pluie verglaçante' + part : 'Un peu de pluie verglaçante') : R >= 1 ? (og ? 'Orages' + part : fn >= .7 ? 'Neige' + part : mlj ? 'Pluie et neige mêlées' + part : fn > .3 ? ordre : (lvJ === 2 ? 'Forte pluie' : R > 3 || lvJ ? 'Pluie' : 'Un peu de pluie') + part)
      : brj === 'jour' ? BR + ' persistant' + av : brj === 'matin' ? `${BR} le matin, puis ${APR[im] || CIEL[im].toLowerCase()}${av}`
      : (im === 'nuages' ? (g.ra ? 'Gris' : 'Gris mais sec') : CIEL[im]) + (g.ra ? av : gel && im !== 'nuages' ? ', gel le matin' : '')) + (vgw >= .2 && !vgM ? ', pluie verglaçante possible' : ''), lo: Math.min(...g.t), hi: Math.max(...g.t), R, g: Math.max(...g.g), v: g, src }; };
  s.week = Array.from({ length: 7 }, jourS);
  // 8e jour : mélange de modèles toutes les 6 h, seulement s'il couvre toute la journée (une échéance au moins le lendemain, pour la pluie du dernier créneau)
  // jours 8 à 10 : pareil, chacun seulement s'il est couvert en entier ; on s'arrête au premier qui ne l'est pas (la tendance prend le relais)
  s.jx = []; for (let n = 7; n <= 9; n++) { const pn = paris(ms(0) + (n + 2) * 864e5); let d = null; if (it.some(t => paris(t).k === pn.k)) { try { d = jourS(0, n); if (!(d.v.hr.length >= 4 && d.v.t.every(isFinite))) d = null; } catch { d = null; } } if (!d) break; s.jx.push(d); }
  s.j8 = s.jx[0] || null;
  fourV(s, c);
  // tendances au-delà : moyenne de l'ensemble GEFS (30 versions du modèle américain), par jour
  s.tend = []; const E = D.tend;
  if (E && E.t[c.i]) { const er = Date.parse(E.run), et = E.pas.map(p => er + p * 36e5), fin = s.week.length ? s.week[s.week.length - 1].p.k : '';
    for (let n = 1; n <= 15 && s.tend.length < 7; n++) { const p = paris(ms(0) + n * 864e5); if (fin && p.k <= fin) continue; const ix = et.map((x, i) => paris(x).k === p.k ? i : -1).filter(i => i >= 0); if (ix.length < 3) continue;
      // deux vraies prévisions, non lissées : le run de contrôle de l'ensemble (toutes les 6 h) et GFS (toutes les 12 h) ; on fait la moyenne de leurs mini, maxi et pluies
      const tc = ix.map(i => E.t[c.i][i]), to = E.o ? ix.map(i => E.o[c.i][i]).filter(v => v > -39.9) : [], deux = to.length >= 3;   // au moins 3 heures GFS dans la journée, sinon le contrôle seul
      const lo = deux ? (Math.min(...tc) + Math.min(...to)) / 2 : Math.min(...tc), hi = deux ? (Math.max(...tc) + Math.max(...to)) / 2 : Math.max(...tc);
      const R = r1(deux && E.q ? (sum(ix.map(i => E.p[c.i][i])) + sum(ix.map(i => E.q[c.i][i]))) / 2 : sum(ix.map(i => E.p[c.i][i]))), sp = moy(ix.map(i => E.s[c.i][i]));
      s.tend.push({ p, d: court(p), lo: Math.round(lo), hi: Math.round(hi), R, sp: Math.round(sp), ...(() => { // pluie ou neige selon la température du jour (les tendances ne donnent pas le type de précipitation)
        const ph = hi <= 1 ? 'neige' : lo <= 0 && hi <= 4 ? 'mele' : 'pluie', mot = { neige: 'Neige', mele: 'Pluie ou neige', pluie: 'Pluie' }[ph];
        return { ne: ph === 'neige' || (ph === 'mele' && hi <= 2.5), mx: ph === 'mele' && hi <= 2.5, im: R >= 3 ? (ph === 'neige' ? 'neige1' : ph === 'mele' ? 'mele' : 'pluie1') : R >= 1 ? 'nuages' : 'eclaircies', x: R >= 6 ? mot + ' probable' : R >= 3 ? mot + ' possible' : R >= 1 ? (ph === 'neige' ? 'Quelques flocons possibles' : ph === 'mele' ? 'Averses de pluie ou neige possibles' : 'Averses possibles') : 'Plutôt sec' }; })() }); } }
  // « pas de pluie avant … » : on cherche le prochain jour vraiment pluvieux au-delà de l'heure par heure (7 jours puis tendance)
  if (s.say.includes('§SEC§')) { const L = [...s.week, ...s.tend].filter(x => x.p), fin = P(N - 1).k, i0 = L.findIndex(x => x.p.k === fin), i = L.findIndex((x, j) => j > i0 && x.R >= 1);
    s.say = s.say.replace('§SEC§', i < 0 ? 'pas de pluie en vue' : i + 1 <= 4 ? `pas de pluie avant ${L[i].p.j}` : 'sec pour plusieurs jours'); }
  return (CACHE[c.id] = s);
}
// jours 8 à 10 : le mélange de modèles (toutes les 6 h) quand il couvre la journée, sinon la tendance (contrôle de l'ensemble GEFS et GFS) ; jour sans données : null
const apres7 = S => [8, 9, 10].map(n => { const p = paris(ms(0) + n * 864e5), j = (S.jx || [])[n - 8]; if (j) return { n, p, j }; const t = S.tend.find(x => x.p.k === p.k); return { n, p, t: t || null }; });
// TNOW : instant présent sur la frise (au quart d'heure suivant) ; t = 0 est l'heure ronde la plus proche (T0), la carte de prévision démarre donc à l'heure qu'il est vraiment
const TNOW = () => T0 == null ? 0 : cl(Math.ceil((Date.now() - T0) / 9e5 - .02) / 4, -.75, .75);   // quart d'heure suivant (10 h 40 -> 10 h 45 ; choix de Raph)
const clock = t => { const m = RADV(t) ? (RM.k === 'sat' ? satProche(t) - T0 : Math.round(t * 12) * 3e5) : PIQ(t) || t < 1 ? Math.round(t * 4) * 9e5 : Math.round(t * 2) * 18e5, q = new Date(T0 + m), p = paris(+q); return [MAJ(p.j), p.h + NB + 'h' + NB + String(q.getUTCMinutes()).padStart(2, '0')]; };

/* ---------- petits outils ---------- */
const Play = ({ on, go }) => html`<button type="button" class="play" onClick=${e => { if (!on) SUIVI.act('animation', { quoi: 'carte' }); go(e); }} aria-label=${on ? 'Mettre en pause' : 'Lire l’animation'}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d=${on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8l-13 8z'}/></svg></button>`;
const Range = ({ v, min = 0, max, step, set, l, txt }) => html`<input class="rng" type="range" min=${min} max=${max} step=${step} value=${v} aria-label=${l} aria-valuetext=${txt} style=${'--p:' + (v - min) / (max - min) * 100 + '%'} onInput=${e => set(+e.target.value)}/>`;
// frise graduée sous la barre de lecture (carte de l'accueil, page Carte, Cartes des modèles) : a, b : bornes du curseur ; q(x) : instant (ms) de la valeur x ;
// w : largeur de la barre (px) ; obs : mode Observé (le passé). Prévision : jours (trait blanc), une heure toutes les 6 h, petits traits toutes les 3 h, repère orange « maintenant » ;
// barre étroite (téléphone) : seulement les jours et l'heure qu'il est. Observé : minutes et heures écoulées (« −30 min », « −1 h »), « maintenant » au bout.
// Rend [{ k, p, s }] : k = 'j' (jour), 'h' (heure), 't' (petit trait), 'n' (maintenant, calé à gauche) ou 'nr' (calé à droite) ; p en % de la barre ; s le texte
const FRZF = {}, friseM = (a, b, q, w, obs, now = Date.now()) => { const M = [], qa = q(a), qb = q(b); if (!(qb > qa) || !(w > 40)) return M;
  const nb = NB, P = t => (t - qa) / (qb - qa) * 100, X = t => P(t) * w / 100, lw = s => larg(s, `700 10.5px ${FONTE()}`) + 5, pris = [], libre = (x0, x1) => x0 >= -8 && x1 <= w + 17 && pris.every(([u, v]) => x1 + 10 < u || x0 > v + 10), prend = (x0, x1, m) => { pris.push([x0, x1]); M.push(m); }, hors = x => x > 1 && pris.every(([u, v]) => x < u - 4 || x > v + 4);
  const pz = o => { const r = {}; for (const x of (FRZF.f = FRZF.f || new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })).formatToParts(new Date(o))) r[x.type] = x.value; return { h: +r.hour % 24, mi: +r.minute, j: r.weekday.replace('.', '') + '.' + nb + r.day }; };
  const etroit = w < 560, tn = Math.min(qb, Math.max(qa, now)), xn = X(tn);
  if (obs) { const s = 'maintenant', l = lw(s); prend(xn - l, xn, { k: 'nr', p: P(tn), s });
    const pas = [5, 10, 15, 30, 60, 120, 180].find(m => m * 6e4 / (qb - qa) * w >= (etroit ? 48 : 140)) || 180, pt = { 5: 5, 10: 5, 15: 5, 30: 10, 60: 15, 120: 30, 180: 60 }[pas], du = m => m < 60 ? '−' + m + nb + 'min' : '−' + Math.floor(m / 60) + nb + 'h' + (m % 60 ? nb + String(m % 60).padStart(2, '0') : '');
    for (let m = pt; now - m * 6e4 >= qa - 1; m += pt) { const t = now - m * 6e4; if (t > qb) continue; const x = X(t); if (m % pas) { if ((!etroit || pt * 6e4 / (qb - qa) * w >= 9) && hors(x)) M.push({ k: 't', p: P(t) }); continue; } const s = du(m), l = lw(s); if (libre(x - l / 2, x + l / 2)) prend(x - l / 2, x + l / 2, { k: 'h', p: P(t), s }); else if (hors(x)) M.push({ k: 't', p: P(t) }); }
    return M; }
  // les jours d'abord (le soir, « mar. 15 » tombe tout près de maintenant : le jour garde son nom, « maintenant » se réduit à son trait orange)
  const H = []; for (let t = Math.ceil(qa / 36e5) * 36e5; t <= qb; t += 36e5) H.push([t, pz(t)]);
  for (const [t, z] of H) if (!z.h) { const x = X(t), l = lw(z.j); if (libre(x, x + l)) prend(x, x + l, { k: 'j', p: P(t), s: z.j }); }
  { const z = pz(tn), s = etroit ? z.h + nb + 'h' + (z.mi ? nb + String(z.mi).padStart(2, '0') : '') : 'maintenant', l = lw(s), x0 = Math.min(xn, w - l); if (libre(x0, x0 + l)) prend(x0, x0 + l, { k: 'n', p: x0 / w * 100, s }); else prend(xn - 2, xn + 2, { k: 'n', p: P(tn), s: '' }); }
  if (etroit) return M;
  const e6 = 6 * 36e5 / (qb - qa) * w, ph = e6 >= 46 ? 6 : 12;
  for (const [t, z] of H) { if (!z.h || z.h % 3) continue; const x = X(t); if (z.h % ph) { if (hors(x)) M.push({ k: 't', p: P(t) }); continue; } const s = z.h + nb + 'h', l = lw(s); if (libre(x - l / 2, x + l / 2)) prend(x - l / 2, x + l / 2, { k: 'h', p: P(t), s }); else if (hors(x)) M.push({ k: 't', p: P(t) }); }
  return M; };
const Frise = ({ a, b, obs }) => { const r = useRef(null), w = useW(r), mn = Math.floor(Date.now() / 6e4), M = useMemo(() => friseM(a, b, ms, w, obs), [a, b, w, obs, mn]);
  return html`<div class="frz" ref=${r} aria-hidden="true">${M.map(m => html`<span class=${'frz-' + m.k} style=${'left:' + m.p.toFixed(3) + '%'}>${m.s || ''}</span>`)}</div>`; };
// radar : la frise peut remonter jusqu'à la première image observée (au plus 1 h 30 avant)
// mode radar (bascule sur la carte) : la frise couvre les images observées au lieu de la prévision
// RM.k : 'radar' ou 'sat' (calque Satellite, visible seulement avec ?sat=1 tant qu'il n'est pas validé)
// AROME-PI (mode Prévision, couches pluie) : PIQ(t) = t tombe dans la période où la pluie vient (en partie) d'AROME-PI : frise et horloge au quart d'heure ;
// PIV(t) : vitesse de lecture relative (la même partout, choix de Raph)
const PIQ = t => !RM.on && RM.pl && MOTEUR.piPoids(ms(t)) > 0, PIV = t => 1 /* même vitesse partout (choix de Raph) */, piPret = t => RM.on || !RM.pl ? 2 : MOTEUR.piPret(ms(t));
// lecture douce (choix de Raph : ni arrêt net, ni reprise brutale, ni accélération). vitL(L, x) = [facteur de vitesse voulu (0 à 1), position la plus loin possible]
// d'après les images prêtes devant x (téléchargées, décodées et envoyées à la carte graphique ; voir MOTEUR.prevVit) ; avanceDoux : o.s suit ce facteur, tout de suite
// quand il baisse (la lecture ralentit en douceur à l'approche du bord du chargé), progressivement quand il remonte (de 0 à 1 en 0,8 s au plus vite), jamais au-dessus de 1 :
// la vitesse normale reste un plafond. Avant : arrêt net quand l'image suivante manquait, puis reprise d'un coup
const vitL = (L, x) => { if (RM.on) { if (RM.k !== 'radar') return [1, 1e9]; const [f, q] = MOTEUR.radarVit(ms(x)); return [f, (q - T0) / 36e5]; }
  const [f, h] = MOTEUR.prevVit(L, OFF + x), [g, q] = RM.pl ? MOTEUR.piVit(ms(x)) : [1, 1e15]; return [Math.min(f, g), Math.min(h - OFF, (q - T0) / 36e5)]; };
const avanceDoux = (o, L, x, p, dt) => { const [f, lim] = vitL(L, x); o.s = f < o.s ? f : Math.min(f, o.s + dt / .8); return Math.max(x, Math.min(x + p * o.s, lim)); };
// frise : pendant la période AROME-PI, on se cale sur les quarts d'heure (une flèche du clavier fait toujours avancer d'un cran)
const piCale = (x, t) => { if (!PIQ(x)) return x; let s = Math.round(x * 4) / 4; if (s === t && x !== t) s += x > t ? .25 : -.25; s = cl(s, TMIN(), TMAX()); return PIQ(s) ? s : x; };
const SATQ = /[?&]sat=1(&|$)/.test(location.search), RM = { on: false, k: 'radar', pl: false, L: 'ciel' }, RO = () => RM.k === 'sat' ? MOTEUR.sat() : MOTEUR.radar(), RT = k => { const r = RO(); return r ? Math.round((r.t[k < 0 ? r.obs + k : k] - T0) / 3e5) / 12 : 0; }, TMIN = () => RM.on ? RT(0) : TNOW(), TMAX = () => RM.on ? RT(-1) : N - 1, RADV = () => RM.on && !!RO();
// satellite : instant (ms) de l'image la plus proche de t
const satProche = t => { const r = MOTEUR.sat(), q = ms(t); return r ? r.t.reduce((a, b) => Math.abs(b - q) < Math.abs(a - q) ? b : a) : q; };
const scrub = f => { const go = e => { const r = e.currentTarget.getBoundingClientRect(); f(cl((e.clientX - r.left) / r.width, 0, 1)); }; return { onPointerDown: e => { if (e.pointerType === 'mouse' && e.button) return; go(e); }, onPointerMove: e => { if (e.buttons || e.pointerType === 'touch') go(e); } }; };
function usePlay(step, ms) { const [on, set] = useState(false), f = useRef(step); f.current = step; useEffect(() => { if (!on) return; const i = setInterval(() => f.current(), ms); return () => clearInterval(i); }, [on]); return [on, set]; }

/* ---------- la carte ---------- */
// légende de la pluie : intensités en mm/h à leur place réelle sur la palette (log de 0,06 à 60 mm/h, voir carte.js), sous la barre et au-dessus des mots ;
// légende de la couche Nuages : ce que montre la carte (nuages bas et moyens en blanc, voiles d'altitude en filaments)
const LEGMM = [['0,1', 7], ['1', 35], ['4', 57], ['15', 78]], LEGN = [['nbm', 'Nuages bas et moyens'], ['nvo', 'Voiles d’altitude (nuages hauts)']];
// couche Neige retirée le 17/12 (Raph : illisible, voile froid + limite + neige mélangés ; la neige qui tombe se voit déjà dans « Pluie et nuages ») ; une couche mémorisée « neige » revient à « Pluie et nuages »
// couche « Neige » refaite (neigecm) : seulement la neige fraîche en cm d'ici l'heure choisie, comme le Cumul (voir couchePre)
// ordre des couches (Raph, 17/12) : les plus utiles partout d'abord, Neige en dernier (inutile en plaine et sur la Méditerranée)
const LAY = [['ciel', 'Pluie et nuages'], ['temp', 'Température'], ['vent', 'Vent'], ['cumul', 'Cumul'], ['neigecm', 'Neige']];   // couches Neige (variante A choisie par Raph, 17/12) et Cumul ajoutées ; couches « pluie seule » puis « nuages seuls » retirées (peu utiles à côté de pluie + nuages ; demande de Raph, 17/12)
const LEG = { get ciel() { return this.pluie; }, neige: ['#60707e 0% 14%,#8CC7F4 14% 36%,#DCEFFF 36% 64%,#FFFFFF 64% 100%', ['pluie', 'neige faible', 'modérée', 'forte']], pluie: ['rgba(43,111,168,.3),rgba(43,111,168,.38) 8%,#2F93D2 15%,#4DB6EA 24%,#93E3F2 34%,#FFE98F 45%,#FFB25C 56%,#FB6F5C 67%,#D9376E 78%,#9A1F86 91%,#5E1470', ['bruine', 'faible', 'modérée', 'forte', 'très forte']], vent: [EMB_PAL.css(EMB_PAL.v), ['0', '50', '70', '100', '150 km/h'], [0, 27.8, 38.9, 55.6, 83.3]], temp: [EMB_PAL.css(EMB_PAL.t), ['−20', '−10', '0', '10', '20', '30', '40°'], [0, 16.7, 33.3, 50, 66.7, 83.3, 100]], get cumul() { const C = CUMUL.C, n = C.length; return [C.map((c, i) => `rgb(${c}) ${(i * 100 / n).toFixed(2)}%,rgb(${c}) ${((i + 1) * 100 / n).toFixed(2)}%`).join(','), ['1', '4', '10', '20', '50', '200 mm'], [1, 3, 5, 7, 10, 14].map(k => +(k * 100 / n).toFixed(1))]; },
  get neigecm() { const C = NEIGECM.C, n = C.length; return [C.map((c, i) => `rgb(${c}) ${(i * 100 / n).toFixed(2)}%,rgb(${c}) ${((i + 1) * 100 / n).toFixed(2)}%`).join(','), ['1', '5', '10', '20', '50 cm'], [0, 2, 3, 5, 7].map(k => +(k * 100 / n).toFixed(1))]; } };   // palettes communes à paliers (carte.js) ; 3e élément : place des repères (%) sous le dégradé
/* le temps de l'animation vit hors de l'interface : la carte le suit à chaque image, les chiffres 10 fois par seconde */
// GESTE.t : jusqu'à quand la lecture reste en pause (geste sur une carte en cours, plus un petit délai) ; RES : palier de résolution pendant les gestes (abaissé sur un appareil lent)
// APERCU : jusqu'où va la lecture automatique de l'accueil, en heures après maintenant (24 : jusqu'à demain même heure, ou la fin de la prévision si elle est plus proche ;
// avant : 12). Aucun téléchargement en plus : toute la prévision est de toute façon préchargée ; la lecture attend les images qui ne sont pas encore là (prevPret)
const APERCU = 18;
// lecture automatique jusqu'au bout de la prévision (demande de Raph : « elle s'arrête avant la fin, ce n'est pas logique ») : à vitesse normale sur les 24 premières heures,
// puis l'accélération ACC monte en douceur (de 22 h à 26 h après le départ) jusqu'à ACC_MAX : le curseur va jusqu'au bout sans boucle interminable
const ACC = () => 1;   // pas d'accélération (choix de Raph : « ça doit rester tout le temps au même rythme ») : la lecture va jusqu'au bout à vitesse constante
const GESTE = { t: 0 }, RES = { n: 0, f: [1, .8, .64, .5] };
const VFIL = 28;   // filets du vent : au-dessus de ce vent moyen (km/h), le fond devient coloré et les filets passent au blanc
const TM = { t: 0, on: false, v: mem('vitesse', 1) }, VIT = 1.6, RMV = () => RM.k === 'radar' && (MOTEUR.radar() || {}).fl ? .5 : .25; let CT = null;   // RMV : vitesse du mode Observé : 0,8 h de radar par seconde à 1× quand la pluie glisse (champ de mouvement), 0,4 h sinon (fondu) ; la prévision : 1,6 h
// lecture automatique de la page Carte (LA) : bornes propres (TM.lo, TM.hi), arrêt au bout de LA_BOUCLES passages (TM.nb compte les passages finis)
const LO = () => TM.lo != null ? Math.max(TMIN(), TM.lo) : TMIN(), HI = () => TM.hi != null ? Math.min(TMAX(), TM.hi) : TMAX();
function useFilm(t, setT) { const [on, set] = useState(false); TM.t = on ? TM.t : t;
  useEffect(() => { TM.on = on; window.ANIMJEU = on; if (!on) return; let id, a = performance.now(), d = null; TM.s = 1; TM.t = TM.auto ? LO() : t >= HI() - .02 ? LO() : t; TM.nb = 0; const pret = x => RM.on && RM.k === 'radar' ? MOTEUR.radarPret(ms(x)) : RM.on ? 2 : Math.min(piPret(x), MOTEUR.prevPret(RM.L, OFF + x)); if (TM.t !== t && !pret(TM.t)) { TM.t = t; TM.deb = 1; }   // Observé : on ne repart du début qu'une fois ses images prêtes   // Prévision : la lecture attend aussi les images des heures pas encore téléchargées (comme la lecture automatique) ; avant, elle filait jusqu'au bout pendant que la carte restait figée sur la dernière image arrivée
      const f = n => { id = requestAnimationFrame(f); const dt = Math.min(80, n - a) / 1000; a = n; if (n < GESTE.t) return; if (TM.deb) { if (pret(LO())) { TM.t = LO(); TM.deb = 0; } return; } if (!TM.fin) { const p = dt * VIT * TM.v * (RM.on ? RMV() : PIV(TM.t) * (TM.auto ? ACC(TM.t - LO(), 2) : 1)); TM.t = avanceDoux(TM, RM.L, TM.t, p, dt); }   // mode Observé : plus lent (images toutes les 5 min) ; près du bord des images prêtes, la lecture ralentit en douceur (avanceDoux) plutôt que de sauter ou de s'arrêter net
      // fin du film : on s'arrête un instant, fondu au noir, retour au début, fondu d'ouverture
      if (TM.t >= HI()) { TM.t = HI(); if (TM.auto && TM.nb >= LA_BOUCLES - 1 && TM.fini) { const x = RM.on ? HI() : LO(); cancelAnimationFrame(id); TM.fini(x); return; }   // lecture automatique : dernier passage fini, on se pose sur maintenant (dernière image observée, ou début de la prévision)
        TM.fin = (TM.fin || 0) + dt; TM.f = cl((TM.fin - .5) / .45, 0, 1); if (TM.fin >= 1.05 && pret(LO())) { TM.t = LO(); TM.fin = 0; TM.ret = 1e-6; TM.nb = (TM.nb || 0) + 1; } } else if (TM.ret) { TM.ret += dt; TM.f = 1 - cl(TM.ret / .55, 0, 1); if (TM.ret >= .55) TM.ret = 0; } else TM.f = 0;
        // curseur et heure : changés en place à chaque image par la boucle de la carte ; rendu Preact seulement quand l'heure entière change (étiquettes des villes)
        // et à l'arrêt (avant : rendu de toute la page 10 fois par seconde)
        const hh = Math.floor(TM.t); if (hh !== d) { d = hh; setT(TM.t); } }; id = requestAnimationFrame(f); return () => { cancelAnimationFrame(id); TM.on = false; window.ANIMJEU = false; TM.fin = TM.ret = TM.f = TM.deb = 0; setT(TM.t); }; }, [on]); return [on, set]; }
// au : lecture automatique de l'accueil en cours (le bouton l'affiche comme une lecture) ; stopAu : l'arrêter (pause ou curseur du temps déplacé à la main)
// plein : la carte charge toutes les heures (aperçu de l'accueil : seulement celles de la lecture automatique jusque-là) ; demandé dès qu'on lance la lecture soi-même
// curseur : au bout de la barre (à moins d'un cran), on prend exactement la dernière image ; en mode Observé, 3 h 55 de radar ne tombent pas juste sur des crans de 45 s
// et le curseur s'arrêtait 15 s avant la dernière image
// lecture automatique de la page Carte (la : page Carte ; mode : prévision, radar ou satellite) : à l'ouverture (et quand on bascule Prévision / Observé), une fois les premières images prêtes,
// la carte se lance toute seule : en Observé les 2 dernières heures, en Prévision toute la prévision (accélérée après 24 h, ACC) ; LA_BOUCLES passages, puis elle se pose sur maintenant.
// Jamais si le téléphone demande de réduire les animations ou d'économiser les données, ni en rendu logiciel (sauf ?lecture=1, pour les essais) ;
// dès qu'on touche le bouton lecture/pause ou le curseur du temps, on garde la main et elle ne repart plus d'elle-même (choix de Raph)
const LA_BOUCLES = 3, LA_FORCE = /[?&]lecture=1(&|$)/.test(location.search), LA_U = { user: false }, finLA = () => { TM.auto = false; TM.lo = TM.hi = null; TM.fini = null; MOTEUR.boucleRadar(null); };
const laPret = x => RM.on && RM.k === 'radar' ? MOTEUR.radarPret(ms(x)) : RM.on ? 2 : Math.min(piPret(x), MOTEUR.prevPret(RM.L, OFF + x));
const Lecteur = ({ t, setT, au, stopAu, plein, la, mode, act }) => { const [on, setOn] = useFilm(t, setT), [v, setV] = useState(TM.v), ck = clock(t), pasC = RM.on ? .0125 : .05, bout = x => x > TMAX() - pasC ? TMAX() : x < TMIN() + pasC ? TMIN() : x;
  const main = () => { LA_U.user = true; if (TM.auto) finLA(); };   // geste sur le lecteur : la lecture automatique s'efface pour de bon
  useEffect(() => { LA_U.user = false; return () => finLA(); }, []);   // à chaque ouverture de la page Carte, la lecture automatique a de nouveau sa chance
  useEffect(() => { if (!la || LA_U.user) return; if (TM.auto) { finLA(); setOn(false); }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData) || (CARTE_LENTE.v && !LA_FORCE)) return;
    let vivant = true, pose = false; const id = setInterval(() => { if (!vivant || LA_U.user) { clearInterval(id); return; } if (TM.on && !TM.auto) return;   // lecture d'avant en train de s'arrêter (bascule Prévision / Observé) : on attend
      const lo = RM.on ? Math.max(TMIN(), TMAX() - 2) : TNOW(), hi = TMAX();
      if (hi - lo < .5) return; if (RM.on && !pose) { pose = true; setT(lo); return; }   // Observé : on se place au début de la boucle, ce qui lance le décodage de ses premières images
      if (!(LA_FORCE || document.documentElement.classList.contains('anim-ok')) || (RM.on ? [0, .25] : [0, .25, .5, 1]).some(k => !laPret(Math.min(hi, lo + k)))) return;
      clearInterval(id); TM.auto = true; TM.lo = lo; TM.hi = hi; if (RM.on) MOTEUR.boucleRadar(ms(lo)); TM.fini = x => { finLA(); TM.t = x; setOn(false); setT(x); }; setT(lo); setOn(true); }, 250);
    return () => { vivant = false; clearInterval(id); }; }, [la, mode]);
  return html`<div class="pn lec"><${Play} on=${on || au} go=${() => { main(); if (act) act('lecture'); if (au && !on) stopAu(true); else { if (!on && plein) plein(); setOn(!on); } }}/><div class="frw"><${Range} v=${t} min=${TMIN()} max=${TMAX()} step=${pasC} set=${x => { main(); if (act) act('temps'); if (au) stopAu(); setOn(false); setT(piCale(bout(x), t)); }} l="Choisir l’heure" txt=${ck.join(' ')}/><${Frise} a=${TMIN()} b=${TMAX()} obs=${RM.on}/></div><div class="vit" role="group" aria-label="Vitesse de l’animation">${[[.5, '½×', 'Lent'], [1, '1×', 'Normal'], [2, '2×', 'Rapide']].map(x => html`<button type="button" aria-pressed=${v === x[0]} aria-label=${x[2]} title=${x[2]} onClick=${() => { TM.v = x[0]; setV(x[0]); keep('vitesse', x[0]); }}>${x[1]}</button>`)}</div></div>`; };
const Traits = ({ L }) => { const [, up] = useState(0); useEffect(() => { if (!CT) fetch('img/contours.json').then(r => r.json()).then(j => { CT = j; up(1); }); }, []); if (!CT) return null;
  if (L === 'obs') return html`<svg class="tpl" aria-hidden="true" viewBox="0 0 10000 6250" preserveAspectRatio="none">${[['riv', 'rgba(64,134,186,.55)', 1], ['dep', 'rgba(70,58,46,.22)', 1], ['pays', 'rgba(52,40,32,.62)', 1.4]].map(([k, c, w]) => html`<path d=${CT[k]} fill="none" stroke=${c} stroke-width=${w} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`)}</svg>`;
  // pluie (radar, fond sombre) : traits clairs ; cumul et neige (aplats de couleur vifs, jaune, vert, orange) : trait sombre sur un liseré clair, lisible sur
  // le clair comme sur le sombre (Raph, 18/12 : limites des départements invisibles sur le cumul)
  const S = L === 'pluie' ? ['rgba(160,205,228,.34)', 'rgba(205,232,245,.85)', 0] : L === 'cumul' || L === 'neigecm' ? ['rgba(10,22,34,.55)', 'rgba(10,22,34,.9)', 'rgba(255,255,255,.38)'] : L === 'nuages' || L === 'ciel' ? ['rgba(14,28,42,.62)', 'rgba(10,20,32,.9)', 'rgba(255,255,255,.42)'] : ['rgba(8,24,38,.42)', 'rgba(8,24,38,.9)', 0], P = (d, c, w) => html`<path d=${d} fill="none" stroke=${c} stroke-width=${w} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  return html`<svg class="tpl" aria-hidden="true" viewBox="0 0 10000 6250" preserveAspectRatio="none">${L === 'pluie' && P(CT.riv, 'rgba(70,150,190,.6)', 1)}${S[2] && [P(CT.dep, S[2], 2.6), P(CT.pays, S[2], 3.6)]}${P(CT.dep, S[0], 1.1)}${P(CT.pays, S[1], 1.6)}</svg>`; };
// largeur d'un texte à l'écran (étiquettes des villes), mesurée une fois par texte et par police
const LARG = new Map(); let LCV = null; const larg = (s, f) => { const k = f + '|' + s; let x = LARG.get(k); if (x == null) { LCV = LCV || document.createElement('canvas').getContext('2d'); LCV.font = f; x = LCV.measureText(s).width; if (LARG.size > 3000) LARG.clear(); LARG.set(k, x); } return x; }, FONTE = () => FONTE.f || (FONTE.f = getComputedStyle(document.body).fontFamily || 'sans-serif');
// rendu WebGL logiciel (SwiftShader, llvmpipe…) : pas de lecture automatique des cartes (lu une fois, petit canevas jetable)
const CARTE_LENTE = { v: (() => { try { const c = document.createElement('canvas').getContext('webgl'), e = c && c.getExtension('WEBGL_debug_renderer_info'), r = e ? String(c.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '', x = c && c.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r); } catch (e) { return false; } })() };
// ---------- mode Observé (page En direct) : les stations au premier plan, inspiré des cartes d'observation de ROMMA, Infoclimat et Meteociel ----------
// Chaque station : un petit triangle au point exact et une étiquette chiffrée décalée, colorée selon la valeur mesurée ; on n'en garde, à chaque zoom, que ce qui tient
// sans chevauchement (station la plus proche de la ville, extrêmes de la vue et stations principales d'abord). Fond : relief en teintes d'altitude ; l'aplat estimé
// entre les stations est une option. Données : d/obsc.json (outils/obs_carte.py) et d/obsh.json (24 relevés horaires, courbe de la fiche station).
// paramètres (choix de Raph, dans cet ordre) : clé, nom de la puce, titre, unité, couche de la carte (temp ou vent), aplat possible
const OBP = [['t', 'Température', 'Température', '°C', 'temp', 1], ['tn', 'Mini', 'Mini du jour', '°C', 'temp', 1], ['tx', 'Maxi', 'Maxi du jour', '°C', 'temp', 1],
  ['v', 'Vent moyen', 'Vent moyen', 'km/h', 'vent', 1], ['fx', 'Rafales', 'Rafale maxi du jour', 'km/h', 'vent', 0], ['rj', 'Pluie', 'Pluie depuis minuit', 'mm', 'temp', 0]];
const OBK = Object.fromEntries(OBP.map(p => [p[0], p]));
// classes de couleur (fond de l'étiquette) : température comme la prévision (EMB_PAL), vent et rafales comme la prévision, pluie en bleus
const OBC_R = [[.1, '#F3F5F7'], [1, '#DCEFFA'], [5, '#A9D8F3'], [10, '#6BBBEB'], [20, '#2F8FD6'], [40, '#2A62C0'], [80, '#5B3DB2'], [1e9, '#8E1F86']];
const parCl = (C, v) => (C.find(c => v < c[0]) || C[C.length - 1])[1];
const obCoul = (k, v) => k === 'v' || k === 'fx' || k === 'ff' ? EMB_PAL.v.c[cl(Math.floor(v / 10), 0, 17)] : k === 'rj' ? parCl(OBC_R, v) : EMB_PAL.t.c[cl(Math.floor((v + 20) / 2), 0, 29)];
const clairC = c => { const n = parseInt(c.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return .299 * r + .587 * g + .114 * b > 150; };
const obVent = k => k === 'v' || k === 'fx';
// pastilles de température (t, mini, maxi ; demande de Raph du 18/12, revue à 11 h 29) : valeur au dixième (« 4,2° », « −0,3° ») sur la couleur franche de la prévision (EMB_PAL.t,
// paliers de 2 °C) ; chiffre sombre sur les tons clairs (bleus pâles, verts, jaunes, orangés), blanc sur les tons foncés : le plus contrasté des deux (WCAG), 4,4:1 au moins
const obPast = k => k === 't' || k === 'tn' || k === 'tx';
const obDix = v => { const r = Math.round(v * 10) / 10; return r === 0 ? 0 : r; };   // valeur écrite (au dixième, jamais « −0,0 »)
const obPTxt = v => { const r = obDix(v); return (r < 0 ? '−' : '') + fr(Math.abs(r).toFixed(1)) + '°'; };
const obLin = c => { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }, obLum = c => { const [r, g, b] = [1, 3, 5].map(j => obLin(parseInt(c.substr(j, 2), 16))); return .2126 * r + .7152 * g + .0722 * b; };
const OBSOMBRE = '#14202C', obCtr = (a, b) => { const x = obLum(a) + .05, y = obLum(b) + .05; return Math.max(x, y) / Math.min(x, y); };   // contraste WCAG entre deux couleurs
const obPCoul = v => EMB_PAL.t.c[cl(Math.floor((obDix(v) + 20) / 2), 0, 29)];   // la couleur suit la valeur écrite
const OBPT = new Map(), obPTC = c => { let t = OBPT.get(c); if (!t) OBPT.set(c, t = obCtr(c, '#FFFFFF') >= obCtr(c, OBSOMBRE) ? '#FFFFFF' : OBSOMBRE); return t; };   // couleur du chiffre
const obTxt = (k, v) => obVent(k) ? (k === 'v' && v[0] < 2 ? 'calme' : String(v[0])) : k === 'rj' ? fr(v === 0 ? 0 : v < 10 ? v.toFixed(1) : Math.round(v)) : fr(v.toFixed(1));
const obUnit = (k, v) => obVent(k) ? (k === 'v' && v[0] < 2 ? 'calme' : v[0] + NB + 'km/h') : k === 'rj' ? obTxt(k, v) + NB + 'mm' : obTxt(k, v) + NB + '°C';
const DIR16 = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'], dirTxt = d => DIR16[Math.round(d / 22.5) % 16];
// classes d'altitude des stations (filtre, comme ROMMA) : bit 1 < 750 m, 2 : 750 à 1 250 m, 4 : 1 250 à 2 000 m, 8 : 2 000 m et plus
const ALTC = [[750, 'Moins de 750 m'], [1250, '750 à 1 250 m'], [2000, '1 250 à 2 000 m'], [1e9, '2 000 m et plus']], altB = a => 1 << ALTC.findIndex(c => a < c[0]);
// relevés horaires (24 h) de la courbe de la fiche station, lus à la première fiche ouverte
let OBH = null, OBHP = null; const chargeObsH = th => { if (OBH && OBH.th === th) return Promise.resolve(OBH); if (OBHP && OBHP.th === th) return OBHP.p;
  const p = fetch('d/obsh.json?' + encodeURIComponent(th || ''), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (j && j.h && j.h.length) { j.th = th; j.ms = j.h.map(Date.parse); OBH = j; } return OBH; }).catch(() => null); OBHP = { th, p }; return p; };
// rafales : présentes seulement quand l'API en donne (onglet grisé « Bientôt » sinon)
const obRaf = O => !!(O && O.j.c && O.j.c.fx && O.j.rafales > 0);
// valeur d'une station pour un paramètre ; null si non mesuré
const obVal = (O, k, i) => { const c = O.j.c; if (k === 'v') return c.ff[i] == null || c.dd[i] == null ? null : [c.ff[i], c.dd[i]]; if (k === 'fx') return !c.fx || c.fx[i] == null ? null : [c.fx[i], c.dx ? c.dx[i] : null]; const v = c[k]; return v ? v[i] : null; };
// stations des pays voisins (outils/obs_voisins.py) : service qui gère la station (6e valeur de st) et heure de son propre relevé (c.q) ; null : Météo-France, heure du paquet 6 min
const OBSRC = { ch: 'MétéoSuisse', be: 'IRM', lu: 'MeteoLux' }, OBSRCL = { ch: 'MétéoSuisse', be: 'l’IRM (Belgique)', lu: 'MeteoLux (Luxembourg)' };
const obTs = (O, i) => (i != null && O.j.c.q && O.j.c.q[i]) || O.j.t, obEtr = (O, i) => i != null && !!O.j.st[i] && !!O.j.st[i][5];
// heures et dates des relevés (« 22 h 30 », « 19 h » ; hObsM : toujours avec les minutes, « 7 h 00 »)
const hObs = q => { const p = paris(q), m = new Date(q).getUTCMinutes(); return p.h + NB + 'h' + (m ? NB + String(m).padStart(2, '0') : ''); };
const hObsM = q => { const p = paris(q); return p.h + NB + 'h' + NB + String(new Date(q).getUTCMinutes()).padStart(2, '0'); };
const MOISC = { janvier: 'janv.', février: 'févr.', avril: 'avr.', juillet: 'juil.', septembre: 'sept.', octobre: 'oct.', novembre: 'nov.', décembre: 'déc.' }, jObs = q => { const p = paris(q); return p.j.slice(0, 3) + '.' + NB + p.d + NB + (MOISC[p.m] || p.m); };
// journée des mini, maxi, rafales et pluie (obsc.json « jour ») : depuis minuit jusqu'au dernier relevé ; avant 1 h du matin, la veille entière (« hier »)
const obJour = O => O.j.jour || {}, obHier = O => !!obJour(O).hier;
const obFin = (O, k) => { const J = obJour(O), f = k === 'fx' && J.fin_raf ? J.fin_raf : J.fin; if (!f) return ''; const b = Date.parse(f); return obHier(O) ? `de 0${NB}h${NB}00 à ${paris(b).h === 0 ? '24' + NB + 'h' + NB + '00' : hObsM(b)}` : `jusqu’à ${hObsM(b)}`; };
const obPer = (O, k) => { const f = obFin(O, k); return !f ? '' : obHier(O) ? 'hier, ' + f : (k === 'fx' && obJour(O).debut_raf ? 'depuis ' + hObsM(Date.parse(obJour(O).debut_raf)) : 'depuis minuit') + ', ' + f; };   // rafales : suivi commencé après minuit (premier jour)
const obTitre = (O, k) => k === 'tn' ? (obHier(O) ? 'Mini d’hier' : 'Mini depuis minuit') : k === 'tx' ? (obHier(O) ? 'Maxi d’hier' : 'Maxi depuis minuit') : k === 'fx' ? (obHier(O) ? 'Rafale maxi d’hier' : obJour(O).debut_raf ? 'Rafale maxi depuis ' + hObsM(Date.parse(obJour(O).debut_raf)) : 'Rafale maxi depuis minuit') : k === 'rj' ? (obHier(O) ? 'Pluie d’hier' : 'Pluie depuis minuit') : OBK[k][2];
// instant du relevé montré (ms) : 6 min pour la température, dernier relevé avec direction pour le vent, fin de la journée pour les autres
const obQuand = (O, k, i) => k === 't' ? Date.parse(obTs(O, i)) : k === 'v' ? Date.parse(obEtr(O, i) ? obTs(O, i) : O.j.tv) : Date.parse((k === 'fx' && obJour(O).fin_raf) || obJour(O).fin || O.j.th);
// étiquettes : position et taille (px), triangle au point exact ; places essayées : à droite, à gauche, au-dessus, au-dessous
// taille des étiquettes (maquette : ?taille=r, 12 % plus petites ; 1 = taille actuelle)
const OBE = /[?&]taille=r/.test(location.search) ? .88 : 1;
const OBPL = [[5 * OBE, -8 * OBE], [-5 * OBE, -8 * OBE, 1], [-0.5, -22 * OBE], [-0.5, 6 * OBE]];
// placement des étiquettes pour une vue (w, h, px, py) : calculé une fois la vue posée (fin du geste), jamais pendant le geste ; m : marge (px) autour du cadre,
// remplie aussi pour qu'un petit déplacement ne découvre pas un bord vide. Rend { lab : [i, X, Y, x0, y0, lw, tx, al, fl, v], pts : [i, X, Y] } en pixels de l'écran
const obPlace = ({ O, k, alt, w, h, px, py, sz, vil, fort, cache, m }) => {
  const S = O.j.st, ve = obVent(k), ht = 16 * OBE, pris = new Map(), C = 30, out = [], pts = [];
  const libre = (x0, y0, x1, y1) => { for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(y0 / C); b <= Math.floor(y1 / C); b++) { const L = pris.get(a * 4096 + b); if (L) for (const r of L) if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) return false; } return true; };
  const prend = (x0, y0, x1, y1) => { const r = [x0, y0, x1, y1]; for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(y0 / C); b <= Math.floor(y1 / C); b++) { const q = a * 4096 + b; (pris.get(q) || pris.set(q, []).get(q)).push(r); } };
  for (const r of cache || []) prend(r[0] - 2, r[1] - 2, r[2] + 2, r[3] + 2);   // encarts posés sur la carte (heure, légende, boutons) : pas d'étiquette cachée dessous
  const F = `600 ${11.5 * OBE}px ` + FONTE(), FA = `500 ${Math.max(9, 10 * OBE)}px ` + FONTE(), cand = [], vue = [];
  for (let i = 0; i < S.length; i++) { const s = S[i]; if (!(alt & altB(s[3]))) continue; const v = obVal(O, k, i); if (v == null) continue;
    const X = px + (s[2] + 12.6) / 22.5 * w, Y = py + (Y1 - my(s[1])) / 14.0625 * h; if (X < -m[0] - 40 || Y < -m[1] - 10 || X > sz[0] + m[0] + 40 || Y > sz[1] + m[1] - 8) continue; const c = [i, s, v, X, Y]; cand.push(c); if (X >= 0 && Y >= 0 && X <= sz[0] && Y <= sz[1]) vue.push(c); }
  // ordre : station la plus proche de la ville choisie, extrêmes de la vue, stations principales, puis un ordre fixe mêlé (pas de paquets par ordre alphabétique)
  const num = v => ve ? v[0] : v, srt = vue.sort((a, b) => num(b[2]) - num(a[2])), ext = new Set([...srt.slice(0, 3), ...srt.slice(-3)].map(c => c[0]));
  const vx = vil ? px + vil.x * w : -1e9, vy = vil ? py + vil.y * h : -1e9, pres = cand.reduce((m, c) => { const d = Math.hypot(c[3] - vx, c[4] - vy); return d < 60 && (!m || d < m[1]) ? [c[0], d] : m; }, null);
  const rang = c => (pres && c[0] === pres[0] ? -3 : 0) + (ext.has(c[0]) ? -2 : 0) - c[1][4] + (((c[0] + 1) * 2654435761) % 4093) / 4093 * .9;
  for (const c of cand) c[5] = rang(c); cand.sort((a, b) => a[5] - b[5]);
  // nom de la ville choisie : aucune étiquette dessous, sauf celle de la station la plus proche (posée d'abord)
  const nomV = () => { if (vil) prend(vx - 8, vy - 14, vx + larg(vil.n, '500 15px ' + FONTE()) + 18, vy + 14); }; if (!pres) nomV();
  for (const c of cand) { const [i, s, v, X, Y] = c, tx = obTxt(k, v), fl = ve && v[1] != null && !(k === 'v' && v[0] < 2), al = fort ? ' ' + s[3] + NB + 'm' : '', lw = larg(tx, F) + (fl ? 13 * OBE : 0) + (al ? larg(al, FA) + 3 : 0) + 9 * OBE;
    let ok = -1, x0 = 0, y0 = 0; if (libre(X - 4 * OBE, Y - 4 * OBE, X + 4 * OBE, Y + 4 * OBE)) for (const j of pres && c[0] === pres[0] ? [3, 2, 1, 0] : [0, 1, 2, 3]) { const o = OBPL[j]; x0 = o[2] ? X + o[0] - lw : j >= 2 ? X - lw / 2 : X + o[0]; y0 = Y + o[1]; if (libre(x0 - 1, y0 - 1, x0 + lw + 1, y0 + ht + 1)) { ok = j; prend(x0 - 1, y0 - 1, x0 + lw + 1, y0 + ht + 1); break; } }
    if (ok < 0) { if (pts.length < 1400 && libre(X - 2, Y - 2, X + 2, Y + 2)) { prend(X - 2, Y - 2, X + 2, Y + 2); pts.push([i, X, Y]); } continue; }
    prend(X - 4 * OBE, Y - 4 * OBE, X + 4 * OBE, Y + 4 * OBE); out.push([i, X, Y, x0, y0, lw, tx, al, fl, v]); if (pres && c[0] === pres[0]) nomV(); if (out.length >= 1100) break; }
  return { lab: out, pts }; };
// placement des pastilles de température (v3, retours de Raph de 11 h 54) : chaque pastille est centrée sur sa station (pas de triangle ni de décalage) ; dans
// l'ordre de priorité (commune choisie, la plus chaude et la plus froide de la vue, stations principales…), une pastille n'est gardée que si elle ne chevauche
// aucune pastille déjà posée (léger contact permis : OBCONT px), ni un encart, ni le nom de la commune. Toutes les autres stations : un petit point de leur couleur,
// à tous les niveaux de zoom, toujours visible : s'il tomberait sous une pastille (ou le nom de la commune), il est posé juste au bord de celle-ci ; sous un encart
// (heure, boutons, légende), la carte elle-même est cachée : pas de point. Au zoom serré (carte de 6 000 px et plus), une pastille gênée par une voisine s'écarte en
// éventail (15 à 30 px), reliée à sa vraie place par un petit trait : toutes les stations y ont leur chiffre. En zoomant, les stations s'écartent et les points deviennent des pastilles.
// Rend { pil : [i, X, Y, x0, y0, lw, tx, al, coul, v, 1, vraie place [X, Y] si décalée] du dessus vers le dessous, pts : [i, X, Y, coul, décalé (1/0)], hh : hauteur des pastilles }, en pixels de l'écran
const OBH_P = 18, OBCONT = 2, OBSERRE = 6000;   // hauteur d'une pastille (px) ; chevauchement toléré entre deux pastilles (px de chaque côté) ; largeur de carte du zoom serré
const obPlaceP = ({ O, k, alt, w, h, px, py, sz, vil, fort, cache, m, q0 }) => {
  const S = O.j.st, C = 32, corps = new Map(), enc = new Map(), H = OBH_P, out = [], pts = [];
  const grille = (G, r) => { for (let a = Math.floor(r[0] / C); a <= Math.floor(r[2] / C); a++) for (let b = Math.floor(r[1] / C); b <= Math.floor(r[3] / C); b++) { const q = a * 4096 + b; (G.get(q) || G.set(q, []).get(q)).push(r); } };
  const touche = (G, x0, y0, x1, y1) => { for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(y0 / C); b <= Math.floor(y1 / C); b++) { const L = G.get(a * 4096 + b); if (L) for (const r of L) if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) return r; } return null; };
  for (const r of cache || []) grille(enc, [r[0] - 2, r[1] - 2, r[2] + 2, r[3] + 2]);   // encarts posés sur la carte : ni pastille ni point dessous
  const F = `700 12px ` + FONTE(), FA = `600 10px ` + FONTE(), cand = [], vue = [];
  for (let i = 0; i < S.length; i++) { const s = S[i]; if (!(alt & altB(s[3]))) continue; const v = obVal(O, k, i); if (v == null) continue;
    const X = px + (s[2] + 12.6) / 22.5 * w, Y = py + (Y1 - my(s[1])) / 14.0625 * h; if (X < -m[0] - 30 || Y < -m[1] - 12 || X > sz[0] + m[0] + 30 || Y > sz[1] + m[1] + 12) continue; const c = [i, s, v, X, Y]; cand.push(c); if (X >= 0 && Y >= 0 && X <= sz[0] && Y <= sz[1]) vue.push(c); }
  // ordre : station la plus proche de la ville choisie, extrêmes de la vue (la plus chaude et la plus froide, puis les 2e et 3e), stations principales, relevés récents, puis un ordre fixe mêlé
  const srt = vue.sort((a, b) => b[2] - a[2]), ext = new Map([...srt.slice(0, 3).map((c, r) => [c[0], r]), ...srt.slice(-3).reverse().map((c, r) => [c[0], r])]);
  const vx = vil ? px + vil.x * w : -1e9, vy = vil ? py + vil.y * h : -1e9, pres = cand.reduce((r, c) => { const d = Math.hypot(c[3] - vx, c[4] - vy); return d < 60 && (!r || d < r[1]) ? [c[0], d] : r; }, null);
  const vieux = i => { const q = O.j.c.q && O.j.c.q[i]; return q && q0 && q0 - Date.parse(q) > 45 * 6e4 ? 1 : 0; };   // relevé d'un pays voisin en retard de plus de 45 min
  const rang = c => (pres && c[0] === pres[0] ? -7 : 0) + (ext.has(c[0]) ? -4 + ext.get(c[0]) : 0) - c[1][4] + vieux(c[0]) * 1.5 + (((c[0] + 1) * 2654435761) % 4093) / 4093 * .9;
  for (const c of cand) c[5] = rang(c); cand.sort((a, b) => a[5] - b[5]);
  // nom de la ville choisie (bouton posé au-dessus du canevas) : ni pastille ni point dessous ; la pastille de la station la plus proche passe au-dessus du nom si elle le touche
  const nom = vil ? [vx - 9, vy - 11, vx + larg(vil.n, '500 15px ' + FONTE()) + 16, vy + 11] : null; if (nom) grille(corps, nom);
  const serre = w >= OBSERRE, reste = [];
  for (const c of cand) { const [i, s, v, X] = c; let Y = c[4]; const tx = obPTxt(v), tw = larg(tx, F), al = fort ? ' ' + s[3].toLocaleString('fr-FR') + NB + 'm' : '', aw = al ? larg(al, FA) + 2 : 0, lw = Math.max(H + 6, tw + aw + 10);
    if (nom && pres && i === pres[0] && X + lw / 2 > nom[0] && X - lw / 2 < nom[2] && Y + H / 2 > nom[1] && Y - H / 2 < nom[3]) Y = nom[1] - H / 2 - 2;   // au-dessus du nom de la ville
    const essai = (dy, dx) => { const x0 = X + dx - lw / 2, y0 = Y + dy - H / 2; return !touche(enc, x0 - 1, y0 - 1, x0 + lw + 1, y0 + H + 1) && !touche(corps, x0 + OBCONT, y0 + OBCONT, x0 + lw - OBCONT, y0 + H - OBCONT); };
    let ok = out.length < 1500 && essai(0, 0), dy = 0, dx = 0;
    if (!ok && serre && out.length < 1500 && !touche(enc, X - lw / 2 - 1, Y - H / 2 - 1, X + lw / 2 + 1, Y + H / 2 + 1)) {   // zoom serré : éventail (pas pour une station sous un encart)
      const dl = lw * .8; for (const d of [[15, 0], [-15, 0], [0, dl], [0, -dl], [15, dl * .6], [15, -dl * .6], [-15, dl * .6], [-15, -dl * .6], [24, 0], [-24, 0], [0, dl * 1.4], [0, -dl * 1.4]]) if ((ok = essai(d[0], d[1]))) { [dy, dx] = d; break; } }
    if (!ok) { reste.push(c); continue; } const x0 = X + dx - lw / 2, y0 = Y + dy - H / 2;
    grille(corps, [x0, y0, x0 + lw, y0 + H]); out.push([i, X + dx, Y + dy, x0, y0, lw, tx, al, obPCoul(v), v, 1, dy || dx ? [X, Y] : null]); }
  // toutes les autres stations : petit point de leur couleur (rayon 3,6 px avec son liseré). Sous une pastille ou le nom de la commune : posé juste au bord, du côté
  // le plus proche (30 px au plus) ; sous un encart : pas de point (la carte y est cachée). Un point déjà posé à moins de 6 px suffit (vue large : un point pour un petit groupe de
  // stations, pas de chapelets le long des pastilles). rep : [station, indice du point qui la montre]
  const RP = 4.5, PE = 6, ptsG = new Map(), rep = [], libreP = (x, y) => !touche(corps, x - RP + 1, y - RP + 1, x + RP - 1, y + RP - 1) && !touche(enc, x - 3, y - 3, x + 3, y + 3);
  const proche = (x, y, d) => { let b = -1, bd = d; for (let a = Math.floor((x - d) / C); a <= Math.floor((x + d) / C); a++) for (let c = Math.floor((y - d) / C); c <= Math.floor((y + d) / C); c++) { const L = ptsG.get(a * 4096 + c); if (L) for (const r of L) { const e = Math.hypot(r[0] - x, r[1] - y); if (e <= bd) { bd = e; b = r[4]; } } } return b; };   // point déjà posé le plus proche, à d px au plus
  const pose = (i, x, y, v, dec) => { const n = pts.length; pts.push([i, x, y, obPCoul(v), dec]); grille(ptsG, [x, y, x, y, n]); rep.push([i, n]); };
  for (const c of reste) { const [i, , v, X, Y] = c; if (pts.length >= 2500 || touche(enc, X - 1, Y - 1, X + 1, Y + 1)) continue;
    if (libreP(X, Y)) { const q = proche(X, Y, 2.5); if (q >= 0) rep.push([i, q]); else pose(i, X, Y, v, 0); continue; }
    const r = touche(corps, X - .5, Y - .5, X + .5, Y + .5) || touche(corps, X - RP, Y - RP, X + RP, Y + RP) || touche(enc, X - 3, Y - 3, X + 3, Y + 3), cx = cl(X, r[0] + RP, r[2] - RP), cy = cl(Y, r[1], r[3]);
    const pl = [[X, r[1] - RP - .5], [X, r[3] + RP + .5], [r[0] - RP - .5, Y], [r[2] + RP + .5, Y], [cx, r[1] - RP - .5], [cx, r[3] + RP + .5], [r[0] - RP - .5, cy], [r[2] + RP + .5, cy]];
    const tri = L => L.map(q => [q[0], q[1], Math.hypot(q[0] - X, q[1] - Y)]).filter(q => q[2] <= 30).sort((a, b) => a[2] - b[2]);
    let q = tri(pl).find(q => libreP(q[0], q[1]));
    for (let d = 6; !q && d <= 30; d += 4) q = tri([...Array(12)].map((_, a) => [X + d * Math.cos(a * Math.PI / 6), Y + d * Math.sin(a * Math.PI / 6)])).find(q => libreP(q[0], q[1]));   // coin entre plusieurs pastilles : petite spirale
    const n = q ? proche(q[0], q[1], PE) : -1; if (q && n < 0) { pose(i, q[0], q[1], v, 1); continue; }
    if (n >= 0 && Math.hypot(pts[n][1] - X, pts[n][2] - Y) <= 30) { rep.push([i, n]); continue; }
    const m2 = proche(X, Y, 30); if (m2 >= 0) { rep.push([i, m2]); continue; } if (q) { pose(i, q[0], q[1], v, 1); continue; }
    for (let d = 34; !q && d <= 46; d += 4) for (let a = 0; a < 16 && !q; a++) { const z = [X + d * Math.cos(a * Math.PI / 8), Y + d * Math.sin(a * Math.PI / 8)]; if (libreP(z[0], z[1])) q = z; }   // amas de pastilles (rare, vue large)
    if (q) pose(i, q[0], q[1], v, 1); }   // pas de place libre : le point voisin le plus proche la montre
  return { pil: out, lab: [], pts, rep, hh: H }; };
// dessin des étiquettes dans un canevas (au lieu de centaines de boutons : la carte glisse et se pince d'un bloc, comme en mode Prévision) ;
// mêmes formes qu'avant : triangle blanc au point exact, étiquette arrondie colorée selon la valeur, flèche du vent, altitude au zoom fort, petit point pour les autres
const OBFL = typeof Path2D !== 'undefined' ? new Path2D('M5 .6 8.6 8.8 5 6.9 1.4 8.8z') : null;
// dessin fait hors de l'écran (OffscreenCanvas) puis posé d'un coup en image (contexte « bitmaprenderer ») : un canevas 2D ordinaire déplacé à chaque image est recopié
// à chaque image quand le navigateur dessine les canevas sans la carte graphique (vu en mesure : 13 ms par image) ; l'image posée, elle, ne l'est pas
// pastilles : points des stations sans pastille d'abord, puis les pastilles de la moins prioritaire à la plus prioritaire (celle du dessus, dessinée en dernier) ;
// chacune : ombre légère (qui marque la pile), fond coloré, liseré blanc, chiffre gras sombre ou blanc (le blanc avec un fin ombré), s'il est entièrement visible
const obPastilles = (g, P, rr) => { const H = P.hh, R = H / 2;
  const A = new Path2D(); for (const [, X, Y] of P.pts) { A.moveTo(X + 3.6, Y); A.arc(X, Y, 3.6, 0, 6.2832); } g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(A); g.lineWidth = .6; g.strokeStyle = 'rgba(12,21,34,.35)'; g.stroke(A);
  const parC = new Map(); for (const e of P.pts) { const q = parC.get(e[3]) || parC.set(e[3], new Path2D()).get(e[3]); q.moveTo(e[1] + 2.5, e[2]); q.arc(e[1], e[2], 2.5, 0, 6.2832); } for (const [c, p] of parC) { g.fillStyle = c; g.fill(p); }
  const F = '700 12px ' + FONTE(), FA = '600 10px ' + FONTE(); g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
  for (let j = P.pil.length - 1; j >= 0; j--) { const [, X0, Y, x0, y0, lw, tx, al, col, , ch, ys] = P.pil[j], tc = obPTC(col);
    if (ys) { g.beginPath(); g.moveTo(ys[0], ys[1]); g.lineTo(X0, Y); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(); g.lineWidth = 1; g.strokeStyle = col; g.stroke();   // trait vers la vraie place (le bout est sous la pastille)
      g.beginPath(); g.arc(ys[0], ys[1], 3.4, 0, 6.2832); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(ys[0], ys[1], 2.3, 0, 6.2832); g.fillStyle = col; g.fill(); }   // vraie place d'une pastille décalée
    g.beginPath(); rr(g, x0 - .5, y0 + .7, lw + 1, H + 1, R + .5); g.fillStyle = 'rgba(12,21,34,.32)'; g.fill();   // ombre
    g.beginPath(); rr(g, x0, y0, lw, H, R); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); rr(g, x0 + .75, y0 + .75, lw - 1.5, H - 1.5, R - .75); g.stroke();
    if (!ch) continue; g.font = F; const tw = larg(tx, F), aw = al ? larg(al, FA) + 2 : 0, xt = x0 + (lw - tw - aw) / 2;
    if (tc === '#FFFFFF') { g.fillStyle = 'rgba(0,0,0,.32)'; g.fillText(tx, xt, Y + 1.5); } g.fillStyle = tc; g.fillText(tx, xt, Y + .5);
    if (al) { g.font = FA; g.globalAlpha = .8; g.fillText(al, xt + tw + 2, Y + .5); g.globalAlpha = 1; } } };
let OBOFF = null; const obDessine = (cv, P, k, m, sz, dpr) => { const W = sz[0] + 2 * m[0], H = sz[1] + 2 * m[1], cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (cv._br == null) { cv._br = 0; try { if (typeof OffscreenCanvas !== 'undefined' && (OBOFF = OBOFF || new OffscreenCanvas(cw, ch)).getContext('2d') && cv.getContext('bitmaprenderer')) cv._br = 1; } catch (e) { /* ancien navigateur : canevas 2D ordinaire */ } }
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const C = cv._br ? OBOFF : cv; if (C.width !== cw || C.height !== ch) { C.width = cw; C.height = ch; }
  const g = C.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); g.setTransform(dpr, 0, 0, dpr, m[0] * dpr, m[1] * dpr);
  const rr = (p, x, y, w, h, r) => { if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); };
  if (P.pil) { obPastilles(g, P, rr); if (cv._br) cv.getContext('bitmaprenderer').transferFromImageBitmap(OBOFF.transferToImageBitmap()); return; }
  // petits points (stations sans place pour une étiquette)
  let A = new Path2D(), B = new Path2D(); for (const [, X, Y] of P.pts) { A.moveTo(X + 2.5, Y); A.arc(X, Y, 2.5, 0, 6.2832); B.moveTo(X + 1.5, Y); B.arc(X, Y, 1.5, 0, 6.2832); }
  g.fillStyle = 'rgba(20,14,8,.45)'; g.fill(A); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill(B);
  // triangles au point exact (liseré sombre puis blanc), ombres et liserés des étiquettes : un seul tracé chacun
  const T = new Path2D(), O = new Path2D(), L = new Path2D(), parC = new Map();
  for (const e of P.lab) { const [, X, Y, x0, y0, lw] = e; T.moveTo(X, Y - 5 * OBE); T.lineTo(X + 4 * OBE, Y + 2 * OBE); T.lineTo(X - 4 * OBE, Y + 2 * OBE); T.closePath(); rr(O, x0, y0 + 1, lw - 1, 16 * OBE, 4 * OBE); rr(L, x0 - .5, y0 - .5, lw, 16 * OBE + 1, 4 * OBE + .5);
    const bg = obCoul(k, obVent(k) ? e[9][0] : e[9]); (parC.get(bg) || parC.set(bg, []).get(bg)).push(e); }
  g.lineJoin = 'round'; g.lineWidth = 1; g.strokeStyle = 'rgba(20,14,8,.7)'; g.stroke(T); g.fillStyle = '#fff'; g.fill(T);
  g.fillStyle = 'rgba(12,21,34,.22)'; g.fill(O); g.lineWidth = 1; g.strokeStyle = 'rgba(12,21,34,.3)'; g.stroke(L);
  const F = `600 ${11.5 * OBE}px ` + FONTE(), FA = `500 ${Math.max(9, 10 * OBE)}px ` + FONTE(), hm = 8.5 * OBE; g.textBaseline = 'middle';
  for (const [bg, E] of parC) { const p = new Path2D(); for (const e of E) rr(p, e[3], e[4], e[5] - 1, 16 * OBE, 4 * OBE); g.fillStyle = bg; g.fill(p);
    const fc = clairC(bg) ? '#0C1522' : '#fff'; g.fillStyle = fc; g.font = F;
    for (const e of E) { const [, , , x0, y0, , tx, , fl, v] = e; if (fl && OBFL) { g.save(); g.translate(x0 + 9 * OBE, y0 + 8 * OBE); g.rotate((v[1] + 180) * Math.PI / 180); g.scale(OBE, OBE); g.translate(-5, -5); g.fill(OBFL); g.restore(); } g.fillText(tx, x0 + 4 * OBE + (fl ? 12 * OBE : 0), y0 + hm); }
    if (E[0][7]) { g.font = FA; g.globalAlpha = .78; for (const e of E) g.fillText(e[7], e[3] + 4 * OBE + (e[8] ? 12 * OBE : 0) + larg(e[6], F) + 4, e[4] + hm); g.globalAlpha = 1; } }
  if (cv._br) cv.getContext('bitmaprenderer').transferFromImageBitmap(OBOFF.transferToImageBitmap()); };
// texte d'une station (info-bulle au survol de la souris, nom lu de la fiche)
const obTitreSt = (O, k, i) => { const s = O.j.st[i], v = obVal(O, k, i); if (v == null) return s[0]; const fl = obVent(k) && v[1] != null && !(k === 'v' && v[0] < 2), q = obQuand(O, k, i), qT = k === 't' ? 'mesuré à ' + hObs(q) : k === 'v' ? 'relevé de ' + hObs(q) : obPer(O, k);
  return `${s[0]} (${s[3]}${NB}m) : ${obUnit(k, v)}${fl ? ' du ' + dirTxt(v[1]) : ''}${qT ? ', ' + qT : ''}`; };
// courbe des dernières heures (fiche station) : température (trait), pluie de l'heure (barres), dernier relevé 6 min (point à part, pointillé)
const Courbe = ({ H, O, i }) => { const T = H.t[i], R = H.r[i], n = H.h.length, now = O.j.c.t[i], qn = Date.parse(obTs(O, i)), q0 = H.ms[0], q1 = Math.max(H.ms[n - 1], now != null ? qn : 0), X = q => 8 + (q - q0) / (q1 - q0) * 284;
  const vs = (T || []).filter(v => v != null).concat(now != null ? [now] : []); if (!T || vs.length < 3) return html`<p class="ob-fm">Pas assez de relevés horaires pour tracer la courbe.</p>`;
  const a = Math.floor(Math.min(...vs)) - 1, b = Math.ceil(Math.max(...vs)) + 1, Y = v => 10 + (b - v) / (b - a) * 62, rm = Math.max(1, ...(R || []).filter(v => v != null));
  let d = '', up = false; T.forEach((v, j) => { if (v == null) { up = false; return; } d += (up ? 'L' : 'M') + X(H.ms[j]).toFixed(1) + ' ' + Y(v).toFixed(1); up = true; });
  const last = T.map((v, j) => [v, j]).filter(x => x[0] != null).pop(), mi = Math.min(...vs), ma = Math.max(...vs);
  return html`<svg class="ob-cb" viewBox="0 0 300 104" role="img" aria-label=${`Température des dernières heures : de ${fr(mi.toFixed(1))} à ${fr(ma.toFixed(1))} °C`}>
    ${(R || []).map((v, j) => v > 0 && html`<rect x=${X(H.ms[j]) - 4.5} y=${100 - v / rm * 18} width="9" height=${v / rm * 18} fill="#4C9BE0" opacity=".75"/>`)}
    <line x1="8" x2="292" y1="100.5" y2="100.5" stroke="#3B4D59"/>${a < 0 && b > 0 && html`<line x1="8" x2="292" y1=${Y(0)} y2=${Y(0)} stroke="#6E8494" stroke-dasharray="2 3"/>`}
    <path d=${d} fill="none" stroke="#F4B942" stroke-width="2.2" stroke-linejoin="round"/>${now != null && last && html`<path d=${`M${X(H.ms[last[1]])} ${Y(last[0])}L${X(qn)} ${Y(now)}`} stroke="#F4B942" stroke-width="1.4" stroke-dasharray="3 3" fill="none"/><circle cx=${X(qn)} cy=${Y(now)} r="3" fill="#F4B942"/>`}
    <text x="2" y="9" class="ob-ct">${fr(b)}°</text><text x="2" y="80" class="ob-ct">${fr(a)}°</text>${[0, 6, 12, 18].map(j => j < n && html`<text x=${X(H.ms[j])} y="94" class="ob-ct" text-anchor=${j ? 'middle' : 'start'}>${hObs(H.ms[j])}</text>`)}${now != null && html`<text x="296" y="94" class="ob-ct" text-anchor="end">${hObs(qn)}</text>`}</svg>`; };
// fiche d'une station (toucher ou clic sur l'étiquette) : les six paramètres et la courbe des dernières heures
const FicheSt = ({ O, i, ferme }) => { const [H, setH] = useState(OBH && OBH.th === O.j.th ? OBH : null); useEffect(() => { chargeObsH(O.j.th).then(x => x && setH(x)); }, [O.j.th]);
  const row = (n, v, q) => html`<p><span>${n}</span><b>${v == null ? html`<em>non mesuré ici</em>` : v}</b>${q ? html`<small>${q}</small>` : ''}</p>`, s = O.j.st[i], c = O.j.c, v = obVal(O, 'v', i), g = obVal(O, 'fx', i), J = obJour(O);
  const etr = obEtr(O, i), per = obFin(O), deux = etr ? ' de la station' : J.avec6 && J.dernier_horaire ? ` (relevés de chaque heure jusqu’à ${hObs(Date.parse(J.dernier_horaire))}, puis celui de ${hObs(Date.parse(O.j.t))})` : '';
  return html`<div class="pn ob-pan ob-fiche" role="dialog" aria-label=${'Relevés de ' + s[0]}><button type="button" class="ob-x" aria-label="Fermer" onClick=${ferme}>×</button><h3>${s[0]}</h3><p class="ob-fs">Station ${etr ? OBSRC[s[5]] || s[5] : 'Météo-France'} · altitude ${s[3].toLocaleString('fr-FR')}${NB}m</p>
    ${row('Température', c.t[i] == null ? null : fr(c.t[i].toFixed(1)) + NB + '°C', c.t[i] == null ? '' : 'mesurée à ' + hObs(Date.parse(obTs(O, i))))}
    ${row(obTitre(O, 'tn'), c.tn[i] == null ? null : fr(c.tn[i].toFixed(1)) + NB + '°C', per)}${row(obTitre(O, 'tx'), c.tx[i] == null ? null : fr(c.tx[i].toFixed(1)) + NB + '°C', per)}
    ${row('Vent moyen', v ? (v[0] < 2 ? 'calme' : v[0] + NB + 'km/h du ' + dirTxt(v[1])) : null, v ? 'relevé de ' + hObs(Date.parse(etr ? obTs(O, i) : O.j.tv)) : '')}
    ${obRaf(O) ? row(etr && !obHier(O) ? 'Rafale maxi depuis minuit' : obTitre(O, 'fx'), g ? g[0] + NB + 'km/h' + (g[1] != null ? ' du ' + dirTxt(g[1]) : '') : null, g ? obFin(O, 'fx') : '') : html`<p><span>Rafales</span><b><em>bientôt</em></b></p>`}
    ${row(obTitre(O, 'rj'), c.rj[i] == null ? null : obTxt('rj', c.rj[i]) + NB + 'mm', c.rj[i] == null ? '' : per)}
    ${H ? html`<h4>Température et pluie des dernières heures</h4><${Courbe} H=${H} O=${O} i=${i}/>` : html`<p class="ob-fm">Chargement des relevés horaires…</p>`}
    <p class="ob-fm">Mini, maxi et rafale sont lus sur les relevés${deux} : le vrai extrême, entre deux relevés, peut être un peu plus marqué.${etr ? ` Source : ${OBSRC[s[5]] || s[5]}.` : ''}</p></div>`; };
// classement (comme les tops de Meteociel et Infoclimat) : les 10 premières stations, autour du lieu choisi (100 km) ou en France ; le filtre d'altitude s'applique aussi
const CLA = [['chaud', 'Plus chaud', 't', -1], ['froid', 'Plus froid', 't', 1], ['tn', 'Mini le plus bas', 'tn', 1], ['tx', 'Maxi le plus haut', 'tx', -1], ['vent', 'Vent le plus fort', 'ff', -1], ['raf', 'Rafale la plus forte', 'fx', -1], ['pluie', 'Plus pluvieux', 'rj', -1]];
const Classement = ({ O, alt, city, ferme, setFi }) => { const [o, setO] = useState('chaud'), [ou, setOu] = useState(city && city.la != null ? 'pres' : 'fr'), c = O.j.c, x = CLA.find(z => z[0] === o), kc = x[2], raf = obRaf(O);
  const km = (a, b, la, lo) => Math.hypot((lo - b) * 111.2 * Math.cos(a * Math.PI / 180), (la - a) * 111.2);
  const L = !c[kc] ? [] : O.j.st.map((s, i) => [i, s, c[kc][i]]).filter(([i, s, v]) => v != null && (alt & altB(s[3])) && (ou === 'fr' || !city || city.la == null || km(city.la, city.lo, s[1], s[2]) <= 100)).sort((a, b) => (a[2] - b[2]) * x[3]).slice(0, 10);
  const tt = kc === 't' ? 'température à ' + hObs(Date.parse(O.j.t)) : kc === 'ff' ? 'vent moyen à ' + hObs(Date.parse(O.j.tv)) : obTitre(O, kc).toLowerCase() + ' · ' + obFin(O, kc), u = kc === 'ff' || kc === 'fx' ? 'km/h' : kc === 'rj' ? 'mm' : '°C';
  return html`<div class="pn ob-pan ob-cla" role="dialog" aria-label="Classement des stations"><button type="button" class="ob-x" aria-label="Fermer" onClick=${ferme}>×</button><h3>Classement</h3>
    <div class="ob-pl" role="group" aria-label="Classement">${CLA.map(z => html`<button type="button" aria-pressed=${o === z[0]} disabled=${z[0] === 'raf' && !raf} onClick=${() => setO(z[0])}>${z[1]}${z[0] === 'raf' && !raf ? html` <small>bientôt</small>` : ''}</button>`)}</div>
    <div class="ob-seg ob-seg2" role="group" aria-label="Où">${city && city.la != null && html`<button type="button" aria-pressed=${ou === 'pres'} onClick=${() => setOu('pres')}>Autour de moi</button>`}<button type="button" aria-pressed=${ou === 'fr'} onClick=${() => setOu('fr')}>${O.j.voisins ? 'Partout' : 'France'}</button></div>
    <p class="ob-fs">${MAJ(tt)}${alt !== 15 ? ' · stations filtrées par altitude' : ''}${ou === 'pres' ? ` · à moins de 100${NB}km de ${city.n}` : ''}</p>
    <ol>${L.map(([i, s, v], j) => { const bg = obCoul(kc, v); return html`<li><button type="button" onClick=${() => setFi(i)}><b>${j + 1}</b><span>${s[0]}<small>${s[3].toLocaleString('fr-FR')}${NB}m</small></span><em style=${`background:${bg};color:${clairC(bg) ? '#0C1522' : '#fff'}`}>${kc === 'ff' || kc === 'fx' ? Math.round(v) : kc === 'rj' ? obTxt('rj', v) : fr(v.toFixed(1))}${NB}${u}</em></button></li>`; })}</ol>${!L.length && html`<p class="ob-fm">Aucune station ne mesure cela ici.</p>`}</div>`; };
// légende du mode Observé : classes de couleur, ce qui est mesuré et ce qui est estimé
const LegObs = ({ k, apl, on, vo }) => { const srcs = ['Météo-France', ...['ch', 'be', 'lu'].filter(p => vo && vo[p]).map(p => OBSRCL[p])], srcT = srcs.length > 1 ? 'de ' + srcs.slice(0, -1).join(', ') + ' et ' + srcs[srcs.length - 1] : 'Météo-France'; const st = obVent(k) ? [0, 10, 20, 30, 40, 50, 70, 100] : k === 'rj' ? [0, .1, 1, 5, 10, 20, 40, 80] : [-10, -6, -2, 0, 2, 6, 10, 14, 18, 24, 30], ap = apl && OBK[k][5];
  return html`<div class=${'pn lg ob-lg' + (on ? ' on' : '')}><p class="ob-lt">${OBK[k][2]} (${OBK[k][3]})</p><div class="ob-cs">${st.map(v => { const bg = obPast(k) ? obPCoul(v) : obCoul(k, obVent(k) ? v + .01 : v); return html`<span style=${`background:${bg};color:${obPast(k) ? obPTC(bg) : clairC(bg) ? '#0C1522' : '#fff'}`}>${k === 'rj' ? (v === 0 ? '0' : v === .1 ? '0,1' : v) : (v < 0 ? '−' + -v : v)}</span>`; })}</div>
    <p class="lgs">${obPast(k) ? html`<b class="ob-lp" style=${`background:${obPCoul(4.2)};color:${obPTC(obPCoul(4.2))}`} aria-hidden="true">4,2°</b>Pastilles : températures mesurées par les stations ${srcT}. Les plus importantes d’abord (votre commune, la plus chaude, la plus froide). Point coloré : une autre station, zoomez pour lire sa valeur (ou touchez-la). De près, une pastille écartée de sa station y est reliée par un petit trait. Touchez ou cliquez une pastille pour la fiche de la station.` : html`<b class="ob-lm" aria-hidden="true"/>Étiquettes : valeurs mesurées par les stations ${srcT}.`} Fond : relief (vert en plaine, brun en montagne).${ap ? ' Aplat : estimé entre les stations (atténué).' : ''} Gris hachuré : aucune station${ap && k === 'v' ? ' de vent' : ''} à moins de ${ap && k === 'v' ? 40 : 50}${NB}km.</p></div>`; };
// barre du bas en mode Observé : nombre de stations et période
const BarreObs = ({ O, k, n }) => html`<div class="pn lec obsl"><p><b>${n.toLocaleString('fr-FR')} stations</b><span> · ${k === 't' ? 'mesuré à ' + hObs(Date.parse(O.j.t)) : k === 'v' ? 'relevé de ' + hObs(Date.parse(O.j.tv)) + ', flèche : sens où il souffle' : obTitre(O, k).toLowerCase() + ' · ' + obFin(O, k)}</span></p></div>`;
/* ---------- couche « Cumul » de la carte (aperçu, demande de Raph du 17/12) ----------
   Images précalculées d/cumul/cHH.webp (outils/cumul_pluie.py, à chaque nouvelle prévision) : cumul de toute l'eau (pluie, neige en équivalent eau)
   depuis la 1re heure du modèle, toutes les 3 h, en niveaux de gris sur une échelle logarithmique (mm = 2^(n/k) - 1). Chargées seulement quand on
   choisit la couche (environ 35 Ko l'image, 2 à 4 images pour une échéance). Cumul « d'ici l'heure choisie » = cumul à cette heure - cumul maintenant,
   avec passage en douceur entre deux paliers de 3 h. Paliers et couleurs : ceux du Cumul de précipitations des Cartes des modèles (fond sombre uni). */
/* couche « Neige » (neige fraîche en cm, demande de Raph du 17/12, à la place de l'ancienne couche Neige jugée illisible) : même mécanique,
   images d/neigecm/nHH.webp (outils/neige_fraiche.py : neige au-dessus de la limite des 70 % de neige d'AROME-PI puis d'AROME, comme les villes ;
   cm par la table CMM). Sans dossier neigecm (aucune neige prévue nulle part) : rien de dessiné et le message « Pas de neige fraîche prévue ». */
const couchePre = (dos, pre, B, Ch, B0) => {
  const C = Ch.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const LUT = new Float32Array(256), IM = new Map(); let IX = null, ip = null, F = null, cleF = '', cleD = '', sur = null, aucun = false, vu = -1;
  const dit = () => { if (sur) sur(); };
  const index = () => ip || (ip = fetch(`d/${dos}/index.json?v=` + Math.floor(Date.now() / 6e5)).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(o => { const k = o.k || 29.5; for (let v = 0; v < 256; v++) LUT[v] = Math.pow(2, v / k) - 1; IX = o; aucun = false; dit(); return o; }).catch(e => { aucun = e === 404; setTimeout(() => { ip = null; }, 3e4); dit(); return null; }));
  const charge = h => { let o = IM.get(h); if (o) return o; o = { d: null }; IM.set(h, o);
    fetch(`d/${dos}/${pre}${String(h).padStart(2, '0')}.webp`).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' })).then(bm => { const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); bm.close();
      const px = g.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = LUT[px[i * 4]]; o.d = a; o.w = c.width; o.h = c.height; dit(); }).catch(() => { IM.delete(h); });
    return o; };
  // cumul à l'heure H du modèle : [image du palier d'avant (null = 0 mm), image du palier d'après, part du second]
  const a = H => { const S = IX.h; if (H <= 0) return [null, null, 0]; let k = 0; while (k < S.length && S[k] <= H) k++; const h0 = k ? S[k - 1] : 0, h1 = S[Math.min(k, S.length - 1)];
    if (k >= S.length) return [charge(h1), null, 0]; const u = (H - h0) / (h1 - h0); return [h0 ? charge(h0) : null, charge(h1), u]; };
  // champ du cumul entre l'heure xa (maintenant) et xb (heure choisie), à la résolution des images ; null tant qu'il manque une image
  // (heures arrondies au 1/5 d'heure : pendant la lecture automatique, le champ et le dessin ne sont refaits que quelques fois par seconde)
  const champ = (xa, xb) => { if (!IX) { index(); return null; } xa = Math.round(xa * 5) / 5; xb = Math.round(xb * 5) / 5; const cle = xa.toFixed(1) + '/' + xb.toFixed(1); if (cle === cleF) return F; const P = [a(xa), a(xb)];
    for (const [p, q] of P) for (const o of [p, q]) if (o && !o.d) return null; const r = (P[1][1] || P[1][0] || P[0][1] || P[0][0]); if (!r) return null; const n = r.w * r.h, f = new Float32Array(n);
    const vA = P[0], vB = P[1], g = (t, i) => (t[0] && t[0].d ? t[0].d[i] : 0) * (t[1] ? 1 - t[2] : 1) + (t[1] && t[1].d ? t[1].d[i] * t[2] : 0);
    for (let i = 0; i < n; i++) { const v = g(vB, i) - g(vA, i); f[i] = v > 0 ? v : 0; }
    F = { f, w: r.w, h: r.h }; cleF = cle; return F; };
  // bord extérieur des zones adouci : de B0 au premier palier, la première couleur passe du transparent au plein (les paliers suivants restent nets)
  const val = (G, fx, fy) => { const x = Math.min(G.w - 1.001, Math.max(0, fx * G.w - .5)), y = Math.min(G.h - 1.001, Math.max(0, fy * G.h - .5)), i = x | 0, j = y | 0, u = x - i, v = y - j, w = G.w, f = G.f, k = j * w + i;
    return (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + w] * (1 - u) + f[k + w + 1] * u) * v; };
  return {
    B, C, set sur(f) { sur = f; },
    // dessin sur le canevas de la carte (taille de l'écran) : chaque pixel lit le cumul au bon endroit, puis prend la couleur de son palier
    // aucun : pas de dossier (rien de prévu nulle part) ; la carte est alors vide, sans attendre
    dessine(cv, V, W, H, xa, xb) { if (!IX && aucun) { if (cleD !== 'aucun' || cv.width !== W || cv.height !== H) { cleD = 'aucun'; cv.width = W; cv.height = H; } vu = 0; return true; }
      const G = champ(xa, xb); if (!G) return false; const cle = [cleF, Math.round(V.px), Math.round(V.py), Math.round(V.w), W, H].join();
      if (cle === cleD && cv.width === W && cv.height === H) return true; cleD = cle; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data; vu = 0;
      for (let y = 0; y < H; y++) { const fy = (y + .5 - V.py) / V.h; if (fy < 0 || fy > 1) continue; for (let x = 0; x < W; x++) { const fx = (x + .5 - V.px) / V.w; if (fx < 0 || fx > 1) continue; const v = val(G, fx, fy); if (v > vu) vu = v; if (v < B0) continue;
        let k = 0; while (k < B.length - 1 && v >= B[k + 1]) k++; const c = C[k], o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = v >= B[0] ? 255 : 255 * (v - B0) / (B[0] - B0); } }
      g.putImageData(im, 0, 0); return true; },
    valeur(fx, fy, xa, xb) { if (!IX && aucun) return fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1 ? 0 : null; const G = champ(xa, xb); return G && fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1 ? val(G, fx, fy) : null; },
    pret: () => !!IX,
    // plus forte valeur de la partie visible au dernier dessin (-1 : pas encore dessinée)
    vu: () => vu,
    vide() { cleD = ''; vu = -1; },
  };
};
const CUMUL = couchePre('cumul', 'c', [.5, 1, 2, 4, 6, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200], ['#9CCBFF', '#5FA8FF', '#2F7DF0', '#1D55C9', '#2FB3A0', '#46C95A', '#9AD93C', '#E5E03A', '#FFC23A', '#FF9330', '#F2582E', '#D62F4D', '#B2207F', '#8B2BB8', '#E0A6FF'], .3);
// neige fraîche (cm) : du blanc bleuté au violet puis au rose, distinct des bleus-verts-jaunes du Cumul ; fondu au bord de 0,5 à 1 cm
const NEIGECM = couchePre('neigecm', 'n', [1, 2, 5, 10, 15, 20, 30, 50, 75, 100], ['#E4F0FF', '#BBD7FF', '#8DB6FF', '#6C8EF2', '#7A6BE6', '#9150D6', '#A93BC0', '#C42FA3', '#DE4E91', '#FF9FD0'], .5);
const COUCHE_PRE = { cumul: CUMUL, neigecm: NEIGECM };
const quandFr = xx => { const P = {}; for (const o of new Intl.DateTimeFormat('fr-FR', { weekday: 'long', hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).formatToParts(T0 + Math.round(xx * 4) * 9e5)) P[o.type] = o.value;
  return `${P.weekday} ${+P.hour}${NB}h${P.minute !== '00' ? ' ' + P.minute : ''}`; };   // « jeudi 18 h », « jeudi 5 h 45 » (comme l'heure affichée en haut de la carte)
function Carte({ city, setCity, t, setT, L, setL, cls, free, auto, fra }) {   // fra : vue sur la France entière (accueil sans ville choisie)
  const box = useRef(), gl = useRef(), cv = useRef(), cuc = useRef(), nvd = useRef(), obc = useRef(), obP = useRef(null), tap = useRef(null), pts = useRef([]), live = useRef({}), dr = useRef(null), tip = useRef(), gv = useRef(null), GS = useRef({ p: new Map(), fin: 0 }), pin = useRef(null), sv = useRef({}), roue = useRef(), roueT = useRef(), [sz, setSz] = useState([1000, 570]), [z, setZ] = useState(free ? (MQM.matches ? -9 : 1) : fra ? -9 : 0), [pan, setPan] = useState([0, 0]), [mort, setMort] = useState(false), [gen, setGen] = useState(0), [lgo, setLgo] = useState(false), [, rel] = useState(0), [pinceVu, setPinceVu] = useState(() => { try { return localStorage.getItem('emb-carte-pince') === '1'; } catch (e) { return true; } });   // pinceVu : déjà zoomé aux doigts une fois, l'aide « Pincez pour zoomer » ne revient plus   // gen : canevas de la carte (remplacé si le contexte graphique est perdu sans retour)
  useEffect(() => { const m = () => box.current && setSz([box.current.clientWidth, box.current.clientHeight - 48]); m(); const ro = new ResizeObserver(m); ro.observe(box.current); return () => ro.disconnect(); }, []);
  useEffect(() => setPan([0, 0]), [city.id]);
  const zMin = (() => { const fit = Math.max(sz[0] / .815, sz[1] / .625), base = Math.max(1500, sz[0] / .815, sz[1] * 1.6), zf = Math.log(fit / base) / Math.log(1.45); return Math.min(0, fra || (free && MQM.matches) ? zf : Math.ceil(zf - 1e-6)); })();   // dézoom jusqu'à voir toute la carte dans le cadre (France entière, et page Carte sur téléphone : exactement)
  // lecture automatique (aperçu de l'accueil) : toute la prévision en boucle (1 h par seconde puis 3 h par seconde après 24 h, ACC), chargée au fil de la lecture, seulement quand la carte est bien visible,
  // que la page tourne de façon fluide (anim-ok) et sans réglage « réduire les animations » ; en pause pendant un geste (déplacement, zoom), elle reprend toute seule ;
  // elle ne s'arrête que sur le bouton pause ou quand on déplace soi-même le curseur du temps (choix de Raph)
  const AU = useRef({ vis: false, user: false, t: null, fin: 0 }), [, majAuto] = useState(0), GR = useRef(null), rv = useRef(null), reveil = () => rv.current && rv.current();
  // aperçu (lecture automatique, hors page Carte) : chargé léger (les APERCU heures de la lecture automatique) jusqu'au premier geste ou réglage, puis comme la page Carte
  const plein = () => { const G = GR.current; if (G && G.leger) { G.leger = 0; G.neuf = true; } reveil(); };
  // couche Neige : message quand la partie visible n'a pas de neige fraîche (ou que l'heure choisie est maintenant : rien n'est encore tombé)
  const neigeVide = (K, ok, x) => { const e = nvd.current; if (!e) return; const v = K.vu(), m = !ok || v < 0 ? '' : x < .5 ? 'Choisis une heure plus tard pour voir la neige fraîche à venir' : v < .5 ? `Pas de neige fraîche prévue d’ici ${quandFr(x)}` : '';
    if (e._v !== m) { e._v = m; e.textContent = m; e.hidden = !m; } };
  useEffect(() => reveil());   // chaque rendu (heure, couche, ville, données…) relance la boucle de dessin si elle dormait
  useEffect(() => { if (!auto) return; const io = new IntersectionObserver(([e]) => { AU.current.vis = e.intersectionRatio >= .5; if (!AU.current.vis) AU.current.t = null; }, { threshold: [0, .5, 1] }); io.observe(box.current); return () => io.disconnect(); }, [auto]);
  const stopAuto = garde => { const A = AU.current; plein(); if (auto && !A.user) { const x = A.t; A.user = true; A.t = null; majAuto(x => x + 1); if (garde && x != null) setT(x); } };   // garde : on reste sur l'image affichée
  // bascule Prévision / Radar (pluie seulement) : le radar n'est chargé qu'à la première demande
  // rad : false (prévision), 'radar' ou 'sat' ; rok : [type, 'ch' pendant le chargement ou message d'erreur]
  const [rad, setRad] = useState(false), [rok, setRok] = useState(null), radOk = L === 'pluie' || L === 'ciel', satOk = SATQ && (L === 'ciel' || L === 'nuages'), obs = rad === 'sat' ? satOk : rad === 'radar' && radOk; RM.on = !!obs; RM.k = rad === 'sat' ? 'sat' : 'radar'; RM.pl = radOk; RM.L = L;
  // mode Observé des couches Température et Vent (rad = 'st') : carte tirée des relevés des stations (d/obsc.json, outils/obs_carte.py) ; RM.on reste faux (pas de film : un seul relevé)
  const stOk = L === 'temp' || L === 'vent', OC = MOTEUR.obsc(), vSt = rad === 'st' && stOk && !!OC && !!OC.j.st;
  // op : paramètre observé (OBP) ; apl : aplat estimé visible ; alt : classes d'altitude montrées ; fi : fiche ouverte (indice de la station) ; cla : classement ouvert
  const [op, setOp0] = useState('t'), [apl, setApl] = useState(false), [alt, setAlt] = useState(15), [fi, setFi] = useState(null), [cla, setCla] = useState(false), [altO, setAltO] = useState(false);
  // mode Observé (choix de Raph, 17/12) : un seul sélecteur, le radar (pluie et nuages observés) en tête et ouvert d'office, puis les six paramètres des stations ;
  // ouvrir le mode Observé mène toujours au radar (même si un paramètre des stations était choisi avant), les relevés des stations sont chargés en même temps
  const setOp = x => { if (x === 'fx' && !obRaf(OC)) return; setOp0(x); if (OBK[x][4] !== L) setL(OBK[x][4]); if (rad !== 'st') bascule('st', x); };
  // avL : couche de la prévision quand on a ouvert le mode Observé, retrouvée en revenant à la prévision depuis le radar
  const avL = useRef(null), versObs = () => { if (!vSt && !vRad) avL.current = L; if (L !== 'ciel' && L !== 'pluie') setL('ciel'); bascule('radar'); MOTEUR.chargeObsC().then(() => rel(x => x + 1)).catch(() => {}); };
  useEffect(() => { if (vSt && op === 'fx' && !obRaf(OC)) setOp0('v'); });   // rafales disparues des données : retour au vent moyen
  if (vSt) { const V = MOTEUR.obv; V.k = op === 't' || op === 'tn' || op === 'tx' ? op : op === 'v' ? 'v' : ''; V.ap = apl && OBK[op][5] ? 1 : 0; V.h = -1; }
  useEffect(() => { if (rad && !obs && !(rad === 'st' && stOk) && !(rok && rok[1] === 'ch')) { setRad(false); setT(TNOW()); } }, [L]);   // (passage radar ↔ stations en cours : la couche change avant la fin du chargement)
  useEffect(() => () => { RM.on = false; RM.k = 'radar'; RM.pl = false; }, []); useEffect(() => { if (radOk) MOTEUR.chargePi().then(p => p && rel(x => x + 1)); }, [radOk]);
  // radar rechargé en arrière-plan (nouvelle image) : si on regardait la dernière image, on suit la nouvelle
  useEffect(() => MOTEUR.surRadar(() => rel(x => x + 1)), []);
  // nuages observés : comme le radar, on suit les nouvelles images satellite sans recharger la page (sat.json vérifié toutes les minutes)
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState !== 'visible') return; fetch('d/sat.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !j.t || (SATJ && SATJ.t === j.t && SATJ.t_estime === j.t_estime && JSON.stringify(SATJ.nuages) === JSON.stringify(j.nuages))) return; SATJ = j; satCharge(j);
    if (nobsOk()) MOTEUR.chargeNuagesObs(SATJ.nuages, SATJ.nuages_fl).then(() => rel(x => x + 1)); else rel(x => x + 1); }).catch(() => {}); }, 6e4); return () => clearInterval(id); }, []);
  const rg = (MOTEUR.radar() || {}).g, rgR = useRef({ g: rg, fin: 0 }); useEffect(() => { const R0 = rgR.current; if (rg !== R0.g) { const auBout = Math.abs(t - R0.fin) < .02; R0.g = rg; if (RM.on && RM.k === 'radar' && auBout && !TM.on) setT(RT(-1)); } R0.fin = RM.on ? RT(-1) : 0; });
  // chaque demande est numérotée : si on rebascule entre-temps, l'ancien chargement n'écrase plus le choix ; au bout de 40 s ou en cas d'échec, message (nouvel essai au clic)
  const bq = useRef(0), bascule = (v, o) => { const id = ++bq.current; if (!v) { setRok(null); setRad(false); setT(TNOW()); return; } setRok([v, 'ch']);
    Promise.race([(v === 'st' ? MOTEUR.chargeObsC().then(o => o && o.j.st ? o : null) : v === 'sat' ? MOTEUR.chargeSat() : Promise.all([MOTEUR.chargeRadar(), MOTEUR.chargeNuagesObs(nobsOk() ? SATJ.nuages : null, nobsOk() ? SATJ.nuages_fl : null)]).then(x => x[0])), new Promise(r => setTimeout(() => r('lent'), 4e4))]).catch(() => null).then(r => { if (bq.current !== id) return;
      if (!r || r === 'lent') { setRok([v, r === 'lent' ? 'trop lent, réessayer' : 'indisponible']); return; } setRok(null); if (v === 'st') { TM.on = false; window.ANIMJEU = false; setOp0(o || (L === 'vent' ? 'v' : 't')); setRad('st'); return; } RM.on = true; RM.k = v; setRad(v); setT(RT(-1)); }); };
  const vSat = RM.on && RM.k === 'sat', vRad = RM.on && RM.k === 'radar', obsN = L === 'ciel' && nobsOk(), vObs = RM.on && RM.k === 'radar' && L === 'ciel' && !!MOTEUR.nobs();   // « Observé » : radar + nuages observés
  const CW = .185, base = Math.max(1500, sz[0] / (1 - CW), sz[1] * 1.6), vueDe = (Z, P) => { const w = base * Math.pow(1.45, Math.max(Z, zMin)), h = w * .625, xc = sz[0] * (sz[0] < 700 ? .42 : .4), fz = free && MQM.matches ? 1 - cl(Math.max(Z, zMin) - zMin, 0, 1) : 0,
    /* page Carte sur téléphone, vue la plus large : la carte se cale sur le centre de la France tant que la ville choisie reste bien dans le cadre (Brest, Marseille…) ; un cran de zoom plus loin, la ville revient au centre */
    ox = (fz ? xc + (cl(sz[0] / 2 + (city.x - FRC.x) * w, 36, sz[0] - 150) - xc) * fz : xc) - city.x * w, oy = sz[1] * .48 - city.y * h; return { w, h, ox, oy, px: cl(ox + P[0], sz[0] - w, -CW * w), py: cl(oy + P[1], sz[1] - h, 0) }; };
  // gestes (déplacement, pincement, molette) : la vue en cours vit dans gv et la carte la suit à chaque image, sans rendu Preact ; l'état (z, pan) n'est écrit qu'à la fin du geste
  const { w, h, ox, oy, px, py } = vueDe(gv.current ? gv.current.z : z, gv.current ? gv.current.pan : pan);
  live.current = { w, h, px, py, t, L, sz, free, rad: obs ? (rad === 'sat' ? 'sat' : true) : vSt ? 'st' : false, auto, vRad, vSat, vObs };
  // encarts posés sur la carte (heure, outils, légende, couches) : relus après chaque rendu, pour que les noms des villes ne passent pas dessous
  const obR = useRef([]); useEffect(() => { const b = box.current; if (!b) return; const r0 = b.getBoundingClientRect(), o = [...b.children].filter(e => e.matches('.clk,.tools,.lgb,.lg,.lays,.ob-o,.ob-pan') && e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return [r.left - r0.left, r.top - r0.top, r.right - r0.left, r.bottom - r0.top].map(Math.round); }), k = o.join(';'); if (k !== obR.k) { obR.k = k; obR.current = o; rel(x => x + 1); } });
  // mode Observé : étiquettes des stations placées et dessinées dans un canevas une fois la vue posée (pas pendant un geste : le canevas suit alors la carte d'un bloc,
  // déplacé et agrandi par transformation dans la boucle de dessin, comme les contours) ; marge de 20 % autour du cadre pour les petits déplacements
  useEffect(() => { const c = obc.current; if (!vSt || !c) { obP.current = null; return; } if (gv.current) return; const m = [Math.round(sz[0] * .2), Math.round(sz[1] * .2)], dpr = Math.min(devicePixelRatio || 1, 3), vil = towns[0],
    cle = [OC.g, op, alt, w, h, px, py, sz.join(), vil ? vil.id : '', obR.k, dpr, FONTE.ok].join('|'); if (c._cle === cle) return; c._cle = cle;
    const t0 = performance.now(), P = (obPast(op) ? obPlaceP : obPlace)({ O: OC, k: op, alt, w, h, px, py, sz, vil, fort: w >= 9500, cache: obR.current, m, q0: Date.parse(OC.j.t) }); const t1 = performance.now(); obDessine(c, P, op, m, sz, dpr); obP.current = { P, D: { w, px, py }, m }; c._n = [(P.pil || P.lab).length, P.pts.length, Math.round(t1 - t0), Math.round(performance.now() - t1), Math.round(w)]; c._P = P;   // pour les essais (captures, toucher) : étiquettes, points, temps de placement puis de dessin (ms), largeur de la carte
    const l = live.current, s = l.w / w, t = `translate3d(${l.px - s * (px + m[0])}px,${l.py - s * (py + m[1])}px,0) scale(${s})`; c._t = t; c.style.transform = t; reveil(); });
  useEffect(() => { if (document.fonts && !FONTE.ok) document.fonts.ready.then(() => { if (FONTE.ok) return; FONTE.ok = 1; LARG.clear(); rel(x => x + 1); }); }, [vSt]);   // largeurs mesurées avec la vraie police
  useEffect(() => { const G = GR.current = new MOTEUR.Carte(gl.current, { leger: auto && !free ? APERCU + 1 : 0, mob: !free && matchMedia('(max-width: 900px)').matches }), calme = matchMedia('(prefers-reduced-motion: reduce)').matches; if (G.mort) { setMort(true); return; } let id = 0, dirty = false, V = null;
    if (gen) { const b = box.current; b._pret = b._fond = 0; b.classList.remove('pret', 'fond'); }   // nouveau canevas : on refait voir le chargement jusqu'à la première image
    // garde-fou : s, t = avancement du chargement et depuis quand il n'a pas bougé (temps de page visible seulement) ; a : image précédente
    const WD = { s: -1, t: performance.now(), a: performance.now() };
    let a0 = performance.now(), hAff = null; const sobre = navigator.connection && navigator.connection.saveData;
    const ecrit = (a, b) => { const e = box.current.querySelector('.clk strong'), s2 = box.current.querySelector('.clk span'); if (e && e.firstChild && e.firstChild.nodeValue !== a) e.firstChild.nodeValue = a; if (b != null && s2 && s2.firstChild && s2.firstChild.nodeValue !== b) s2.firstChild.nodeValue = b; };   // on change le texte en place (Preact garde ses nœuds)
    // barre de lecture pendant la lecture automatique de l'accueil : le curseur avance avec l'image (changé en place, sans rendu Preact)
    const barre = x => { const r = box.current && box.current.querySelector('.lec .rng'); if (!r) return; r.value = x; r.style.setProperty('--p', cl((x - TMIN()) / (TMAX() - TMIN()), 0, 1) * 100 + '%'); };
    // lecture en cours (bouton lecture, ou lecture automatique de la page Carte) : curseur et heure suivent chaque image, changés en place, mêmes textes que le rendu
    // de la carte (avant : rendu Preact de toute la page 10 fois par seconde, le curseur avançait par à-coups de 0,1 s)
    const hA2 = q => { const p = paris(q); return p.h + NB + 'h' + NB + String(new Date(q).getUTCMinutes()).padStart(2, '0'); };
    const enLecture = (m, x) => { barre(x); const ck = clock(x); ecrit(m.vRad ? 'Pluie observée' + NB + '·' + NB + ck[1] : ck[0] + ' ' + ck[1], m.vRad || m.vSat ? null : x < .6 && !ANC ? 'Maintenant, selon la prévision' : 'Prévision');
      if (m.vObs) { const e = box.current.querySelector('.clkn'), nc = MOTEUR.nobsChoix(ms(x)); if (e && e.firstChild) { const v = !nc ? 'nuages : pas d’image à cette heure' : `nuages${NB}: ${hA2(nc.t)}`, ti = !nc ? '' : nc.estime ? `nuages estimés à ${hA2(nc.t)}${nc.base ? ` d’après l’image satellite de ${hA2(nc.base)}` : ''}` : `image satellite de ${hA2(nc.t)}`;
        if (e.firstChild.nodeValue !== v) e.firstChild.nodeValue = v; if (e.title !== ti) e.title = ti; } } };
    // appareil sans carte graphique (rendu WebGL logiciel, ex. robot de mesure de Google ; choix de Raph) : la carte reste sur l'image de l'heure, comme avec « réduire les animations »
    // (pas de mesure de cadence : le chargement des premières images la faussait et coupait la lecture sur de vrais ordinateurs)
    const enAuto = (m, n, fige) => { const A = AU.current, dt = Math.min(80, n - a0) / 1000; a0 = n;
      if (!m.auto || A.user || !A.vis || TM.on || m.rad || calme || sobre || CARTE_LENTE.v || !document.documentElement.classList.contains('anim-ok')) { if (A.t != null) { A.t = null; A.fin = 0; hAff = null; if (!m.rad && !TM.on) { ecrit(clock(m.t).join(' '), m.t < .6 && !ANC ? 'Maintenant, selon la prévision' : 'Prévision'); barre(m.t); } majAuto(x => x + 1); } return null; }
      if (fige) return A.t;   // geste en cours : la lecture automatique attend, à la même image (le dessin aussi est figé)
      // départ seulement quand les images du début sont prêtes (comme la lecture automatique de la page Carte) : avant, l'heure partait pendant que la carte attendait encore ses images
      // (et une petite avance prête devant, pour ne pas repartir aussitôt au ralenti)
      if (A.t == null && (!(piPret(m.t) && MOTEUR.prevPret(m.L, OFF + m.t)) || vitL(m.L, m.t)[0] < .5)) return null;
      const t0 = m.t, t1 = TMAX(); if (A.t == null) majAuto(x => x + 1); if (A.t == null || A.t < t0) { A.t = t0; A.fin = 0; A.s = 1; }
      // fin de la boucle : fondu au noir, retour au début une fois ses images prêtes (préparées pendant le fondu ; au plus 3 s d'attente de plus)
      if (A.fin) { A.fin += dt; A.f = cl((A.fin - .9) / .35, 0, 1); const r0 = Math.min(piPret(t0), MOTEUR.prevPret(m.L, OFF + t0)); if (A.fin >= 1.25 && (r0 || A.fin > 4.25)) { A.t = t0; A.fin = 0; A.ret = 1e-6; } }
      else { const ac = ACC(A.t - t0, 3); A.t = avanceDoux(A, m.L, A.t, dt * PIV(A.t) * ac, dt);   /* animation automatique de l'accueil : 1 h par seconde (2 fois moins vite qu'avant, choix de Raph) ; lecture douce comme la page Carte */ if (A.t >= t1) { A.t = t1; A.fin = 1e-6; } if (A.ret) { A.ret += dt; A.f = 1 - cl(A.ret / .4, 0, 1); if (A.ret >= .4) A.ret = 0; } else A.f = 0; }
      barre(A.t);
      const hh = Math.round(A.t * 4); if (hh !== hAff) { hAff = hh; ecrit(clock(A.t).join(' '), A.t - t0 < .5 ? 'Maintenant, selon la prévision' : 'Prévision'); }
      return A.t; };
    let nV = 0, cV = '', tV = 0;   // nV : image précédente ; cV, tV : vue visée et depuis quand
    /* boucle de dessin : une image par rafraîchissement tant que quelque chose bouge (geste, lecture, vent, chargement) ; quand rien n'a changé pendant 30 images,
       elle ne regarde plus que 2 à 3 fois par seconde (réveillée tout de suite par un rendu, un geste ou des données qui arrivent) ; arrêtée hors de l'écran et onglet caché */
    let tmo = 0, nCalme = 0, vu = true; const reveille = () => { if (G.fini) return; clearTimeout(tmo); tmo = 0; nCalme = 0; if (!id && vu && !document.hidden) id = requestAnimationFrame(loop); };
    rv.current = G.reveil = reveille;
    const io = new IntersectionObserver(([e]) => { vu = e.isIntersecting; if (vu) reveille(); }); io.observe(box.current); const vis = () => { if (!document.hidden) reveille(); }; document.addEventListener('visibilitychange', vis);
    const loop = () => { id = 0; let act = true; try { act = pas(); } finally { if (G.fini || !vu || document.hidden) { /* rien : l'observateur ou le retour sur l'onglet relancent */ } else if (act || ++nCalme < 30) { if (act) nCalme = 0; id = requestAnimationFrame(loop); } else tmo = setTimeout(() => { tmo = 0; if (!id) id = requestAnimationFrame(loop); }, 400); } };
    const pas = () => { const m = live.current, [W, H] = m.sz, n0 = performance.now(), S = GS.current, doigt = S.p.size > 0, dV = Math.min(100, n0 - (nV || n0)); nV = n0;
      // la vue glisse vers sa cible au même rythme quelle que soit la cadence d'images (16 % par image à 60 images/s), et s'y pose au plus tard 0,6 s après le dernier changement :
      // sur un appareil lent (moins d'images par seconde), la glissade ne dure plus des secondes en tenant la lecture en pause
      if (!V || doigt) V = { w: m.w, h: m.h, px: m.px, py: m.py }; else { const c = m.w + ' ' + m.px + ' ' + m.py; if (c !== cV) { cV = c; tV = n0; } const pose = calme || n0 - tV > 600, f = 1 - Math.exp(-dV * .0105);
        for (const k in V) { V[k] = pose ? m[k] : V[k] + (m[k] - V[k]) * f; if (!(Math.abs(m[k] - V[k]) >= .3)) V[k] = m[k]; } }
      // geste en cours : doigt ou bouton posé, molette récente, ou vue qui glisse encore (zoom par les boutons) ; la lecture (manuelle ou automatique) et les animations reprennent 0,22 s après
      const geste = doigt || n0 < S.fin || Math.abs(V.w - m.w) > 0 || Math.abs(V.px - m.px) > 0 || Math.abs(V.py - m.py) > 0; if (geste) GESTE.t = n0 + 220; const fige = n0 < GESTE.t;   // (une vue non numérique ne bloque pas la lecture)
      const xa = enAuto(m, n0, fige), x = TM.on ? TM.t : xa != null ? xa : m.t; if (TM.on) enLecture(m, x);
      // résolution pendant le geste : celle de la lecture (1 pixel par point), abaissée par paliers si les images tardent (appareil lent) ; le palier atteint sert de départ au geste suivant (un cran au-dessus)
      if (geste) { if (!S.on) { S.on = 1; RES.n = Math.max(0, RES.n - 1); S.k = 0; S.e = 16; } else { S.e += (Math.min(100, n0 - S.a) - S.e) * .2; if (++S.k > (S.e > 50 ? 3 : 8) && S.e > 24 && RES.n < RES.f.length - 1) { RES.n++; S.k = 0; } } S.a = n0; } else S.on = 0;
      const dp = Math.min(TM.on || geste ? 1 : 1.5, devicePixelRatio || 1) * (geste ? RES.f[RES.n] : 1);
      const fd = box.current.querySelector('.fondu'), fo = TM.on ? (TM.f || 0).toFixed(3) : xa != null ? (AU.current.f || 0).toFixed(3) : '0'; if (fd && fd._o !== fo) { fd._o = fo; fd.style.opacity = fo; } const tf = `translate3d(${V.px}px,${V.py}px,0)`; box.current.querySelectorAll('.world').forEach(e => {
        // contours (grand SVG, couche will-change) : pendant le geste on les agrandit par transformation au lieu de les retracer à chaque image, taille réelle une fois la vue posée ; position arrondie au pixel de l'écran (tracé net, aucun nouveau tracé quand la carte glisse)
        if (e.classList.contains('wt')) { if (!e._W || (!geste && e._W !== V.w)) { e._W = V.w; e.style.width = V.w + 'px'; e.style.height = V.h + 'px'; } const r = devicePixelRatio || 1, tr = `translate3d(${Math.round(V.px * r) / r}px,${Math.round(V.py * r) / r}px,0)`, t2 = e._W === V.w ? tr : tr + ` scale(${V.w / e._W})`; if (!e._wc) { e._wc = 1; e.style.willChange = 'transform'; } if (e._t !== t2) { e._t = t2; e.style.transform = t2; } return; }
        if (e._t !== tf + V.w) { e._t = tf + V.w; e.style.transform = tf; e.style.width = V.w + 'px'; e.style.height = V.h + 'px'; } });
      { const oc = obc.current, oP = obP.current; if (oc && oP) { const D = oP.D, s = V.w / D.w, t2 = `translate3d(${V.px - s * (D.px + oP.m[0])}px,${V.py - s * (D.py + oP.m[1])}px,0) scale(${s})`; if (oc._t !== t2) { oc._t = t2; oc.style.transform = t2; } } }   // étiquettes des stations : d'un bloc pendant le geste
      const nd0 = G.nd, bx = box.current;
      // contexte graphique perdu et pas rendu par le navigateur au bout de 2,5 s : nouveau canevas (au plus 4 fois, ensuite message)
      if (G.mort && G.perdu && n0 - G.perdu > 2500 && !G.fini) { G.fin(); if (gen < 4) setGen(gen + 1); else setMort(true); return false; }
      // chargement figé (aucun octet ni aucune image depuis 15 s de page visible) : on relance proprement les téléchargements
      if (n0 - WD.a > 1000) WD.t = n0; WD.a = n0; if (!bx._pret) { const sg = Math.round(MOTEUR.progres() * 1e4); if (sg !== WD.s) { WD.s = sg; WD.t = n0; } else if (n0 - WD.t > 15e3) { WD.t = n0; MOTEUR.relance(); } }
      // image ou fond manquant après les essais : la carte montre ce qu'elle a, avec un message
      const mq = bx.querySelector('.manque'); if (mq) { const v = G.manque && bx._pret ? (G.fondManque ? 'Fond de carte manquant, nouvel essai en cours' : 'Image manquante à cette heure, nouvel essai en cours') : ''; if (mq._v !== v) { mq._v = v; mq.textContent = v; mq.hidden = !v; } }
      // classes « pret » et « fond » posées à la main : un nouveau rendu de Preact (changement de couche : la classe « clair » change) réécrit l'attribut class et les efface ;
      // sans elles, le cache « Chargement des prévisions 9x % » revenait par-dessus une carte prête, figé sur le dernier pourcentage (cause principale du « bloqué à 99 % »)
      if (bx._pret && !bx.classList.contains('pret')) bx.classList.add('pret'); if (bx._fond && !bx.classList.contains('fond')) bx.classList.add('fond');
      if (!bx._pret) { if (G.fondPret && !bx._fond) { bx._fond = 1; bx.classList.add('fond'); } if (G.pret) { bx._pret = 1; bx.classList.add('pret'); } else { const q = Math.min(99, Math.round(MOTEUR.progres() * 100)), e = bx.querySelector('.charge b'); if (e && e._q !== q) { e._q = q; e.textContent = q + ' %'; } } } if (COUCHE_PRE[m.L]) { const K = COUCHE_PRE[m.L], ok = cuc.current && K.dessine(cuc.current, V, W, H, OFF, OFF + x); if (ok && !bx._pret) { bx._pret = 1; bx.classList.add('pret'); } if (m.L === 'neigecm') neigeVide(K, ok, x); if (dirty && cv.current) { cv.current.width = cv.current.width; dirty = false; }   /* traits du vent animé laissés par la couche d'avant (Vent, Rafales…) : effacés, ils restaient figés sur Cumul et Neige */
        return geste || xa != null || TM.on || !ok; }   // couches Cumul et Neige : dessinées à part (rien n'est demandé au moteur)
      G.dessine(m.L, OFF + x, [-V.px / V.w, -V.py / V.h, W / V.w, H / V.h], ms(x), Math.round(W * dp), Math.round(H * dp), m.free, m.rad, fige);
      const act = G.nd !== nd0 || geste || xa != null || TM.on || !bx._pret || G.occupe;   // quelque chose a bougé (ou peut bouger) à cette image ; ou des textures restent à envoyer par bandes (temps morts)
      const c = cv.current; if (m.L !== 'vent' || calme || fige || (m.rad === 'st' && !MOTEUR.obv.ap)) { if (dirty) { c.width = c.width; dirty = false; } return act; } const F = m.rad === 'st' ? MOTEUR.champObs() : MOTEUR.champ(OFF + x); if (!F) return act;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } dirty = true; const g = c.getContext('2d'), n = Math.round(W * H / 650); if (pts.current.length !== n) pts.current = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, n: Math.random() * 70 }));
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,.93)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.lineWidth = 1; const P1 = new Path2D(), P2 = new Path2D();   // filets en deux tons : gris-bleu foncé sur le fond clair (vent faible), blancs sur les couleurs vives
      for (const p of pts.current) { const i = cl(Math.floor((p.y - V.py) / V.h * 94), 0, 93) * 150 + cl(Math.floor((p.x - V.px) / V.w * 150), 0, 149), u = F[0][i], v = F[1][i], w = Math.hypot(u, v), q = .35 / (w + 1) + .034, nx = p.x + u * q, ny = p.y - v * q, P = w < VFIL ? P1 : P2; P.moveTo(p.x, p.y); P.lineTo(nx, ny); p.x = nx; p.y = ny; if (++p.n > 80 || nx < 0 || ny < 0 || nx > W || ny > H) { p.x = Math.random() * W; p.y = Math.random() * H; p.n = Math.random() * 40; } }
      g.lineWidth = 1.25; g.strokeStyle = 'rgba(22,40,68,.62)'; g.stroke(P1); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(P2); return true; }; id = requestAnimationFrame(loop); return () => { cancelAnimationFrame(id); clearTimeout(tmo); io.disconnect(); document.removeEventListener('visibilitychange', vis); rv.current = null; G.fin(); }; }, [gen]);
  // mode Observé : l'horloge donne l'heure de la pluie (radar) ; dessous, l'heure de l'image de nuages réellement affichée (souvent plus ancienne, ou estimée)
  const nc = vObs ? MOTEUR.nobsChoix(ms(t)) : null, hA = q => { const p = paris(q); return p.h + NB + 'h' + NB + String(new Date(q).getUTCMinutes()).padStart(2, '0'); };
  const ck = clock(t), towns = useMemo(() => fra || !city ? [] : [city], [city, fra]);
  const nOb = !vSt ? 0 : OC.j.st.reduce((m, s, i) => m + ((alt & altB(s[3])) && obVal(OC, op, i) != null ? 1 : 0), 0);   // stations montrées (filtre d'altitude compris)   // sur les cartes, seulement la ville choisie (aucune en vue France entière, sans ville choisie) : les autres noms n'aident pas à suivre la pluie
  const montre = e => { if (!box.current || !tip.current) return;   /* carte déjà retirée (ville ouverte d'un toucher sur la carte d'accueil) */ const { px, py, w, h } = live.current, b = box.current.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, T = tip.current; if (e.target.closest('.pn,.tools,.lays,.lec')) { T.style.display = 'none'; return; }
    // mode Observé : jamais de valeur de la carte sous le doigt ou la souris (un toucher sert à ouvrir la fiche d'une station) ; à la souris, info-bulle de la station survolée
    if (COUCHE_PRE[L]) { const xx = TM.on ? TM.t : t, v = COUCHE_PRE[L].valeur((x - px) / w, (y - py) / h, OFF, OFF + xx); if (v == null) { T.style.display = 'none'; return; }
      const q = quandFr(xx);
      // chiffre arrondi vers le bas : jamais dans la classe de couleur suivante (9,96 mm s'affichait « 10,0 mm » sur la couleur 6-10 mm) ; bulle placée par bulleCarte (à gauche du pointeur près du bord droit, jamais coupée)
      T.textContent = L === 'neigecm' ? (v < .5 ? `Pas de neige fraîche d’ici ${q}` : v < 1 ? `Moins de 1 cm de neige fraîche d’ici ${q}` : `${Math.floor(v)} cm de neige fraîche d’ici ${q}`)
        : v < .5 ? `Rien d’ici ${q}` : `${v < 10 ? (Math.floor(v * 10) / 10).toFixed(1).replace(".", ",") : Math.floor(v)} mm d’ici ${q}`; T.style.display = 'block'; bulleCarte(T, x, y, b.width); return; }
    if (vSt) { const i = e.pointerType === 'mouse' && !e.target.closest('.ob-pan,.ob-o') ? obTouche(x, y) : null; box.current.style.cursor = i != null ? 'pointer' : ''; if (i == null) { T.style.display = 'none'; return; }
      T.textContent = obTitreSt(OC, op, i); T.style.display = 'block'; bulleCarte(T, x, y, b.width); return; }
    if (vSat) { const fx = (x - px) / w, fy = (y - py) / h, o = SATG && Math.abs(satProche(TM.on ? TM.t : t) - SATG.t0) < 6e5 ? satAt((2 * Math.atan(Math.exp((Y1 - fy * 14.0625) * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI, -12.6 + fx * 22.5) : null; if (!o) { T.style.display = 'none'; return; }
      T.textContent = `${Math.round(o.r * 100)} % de nuages observés`; T.style.display = 'block'; bulleCarte(T, x, y, b.width); return; }
    const hx = OFF + (TM.on ? TM.t : t), q = RM.on ? ms(TM.on ? TM.t : t) : 0, qp = RM.on ? 0 : ms(TM.on ? TM.t : t), v = L === 'ciel' ? MOTEUR.valeur('pluie', hx, (x - px) / w, (y - py) / h, q, qp) : MOTEUR.valeur(L, hx, (x - px) / w, (y - py) / h, q, qp), nv = L === 'ciel' ? (o => o ? 100 * o.r : MOTEUR.valeur('nuages', hx, (x - px) / w, (y - py) / h, q))(q && SATG && Math.abs(q - SATG.t0) <= 9e5 ? satAt((2 * Math.atan(Math.exp((Y1 - (y - py) / h * 14.0625) * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI, -12.6 + (x - px) / w * 22.5) : null) : 0,   /* mode radar : nuages observés ; image satellite complète (toutes couches) si elle est de la même heure */ rk = free && (L === 'ciel' || L === 'pluie') ? MOTEUR.valeur('risque', hx, (x - px) / w, (y - py) / h) || 0 : 0; clearTimeout(T._r); if (v === null || nv === null) { const n = (e._n || 0) + 1; if (n < 8) T._r = setTimeout(() => montre({ clientX: e.clientX, clientY: e.clientY, target: e.target, _n: n }), 250); return; } /* image pas encore décodée (ex. AROME-PI) : on réessaie un peu plus tard */ const orx = rk > .35 ? ', orage probable' : rk > .1 ? ', risque d’orage' : '';
    if (L === 'neige') { const fx = (x - px) / w, fy = (y - py) / h, la = (2 * Math.atan(Math.exp((Y1 - fy * 14.0625) * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI, lo = -12.6 + fx * 22.5, tt = MOTEUR.valeur('temp', hx, fx, fy), lp = lpnT(la, lo, ms(TM.on ? TM.t : t)),
        ph = tt == null ? 'neige' : tt <= .5 ? 'neige' : tt <= 2.5 ? 'mele' : 'pluie', iv = v < 1 ? 'faible' : v < 3 ? 'modérée' : 'forte', lt = lp ? `, limite pluie-neige vers ${fr(Math.round(lp / 100) * 100)} m` : '';
      T.textContent = (v < .1 ? 'Pas de précipitations' : ph === 'neige' ? `Neige ${iv}` : ph === 'mele' ? `Pluie et neige mêlées` : `Pluie ${iv}`) + lt; T.style.display = 'block'; bulleCarte(T, x, y, b.width); return; }
    T.textContent = L === 'temp' ? fr(v.toFixed(1)) + '°' : L === 'vent' ? (g => `Vent ${Math.min(g, Math.round(Math.hypot(v[1], v[2])))}${NB}km/h, rafales ${g}${NB}km/h`)(Math.round(v[0])) : L === 'pluie' || L === 'ciel' ? (v < .1 ? (L === 'ciel' ? `Pas de pluie, ${Math.round(nv)} % de nuages` : 'Pas de pluie') : fr(v < 10 ? v.toFixed(1) : Math.round(v)) + ' mm/h') + orx : `${Math.round(v)} % de nuages`; T.style.display = 'block'; bulleCarte(T, x, y, b.width); };
  // station sous un point (px dans la carte) : étiquette touchée, sinon station (étiquette ou petit point) la plus proche à moins de 22 px ; null si aucune
  const obTouche = (x, y) => { const o = obP.current; if (!o) return null; const l = live.current, s = l.w / o.D.w, X = q => l.px + (q - o.D.px) * s, Y = q => l.py + (q - o.D.py) * s; let b = null, bd = 22;
    const hh = o.P.hh || 16 * OBE; for (const e of o.P.pil || o.P.lab) { const sx = X(e[1]), sy = Y(e[2]), x0 = sx + e[3] - e[1], y0 = sy + e[4] - e[2], dx = Math.max(x0 - x, 0, x - x0 - e[5]), dy = Math.max(y0 - y, 0, y - y0 - hh), d = Math.min(Math.hypot(dx, dy) * 1.5, Math.hypot(x - sx, y - sy)); if (d < bd) { bd = d; b = e[0]; } }
    for (const e of o.P.pts) { const d = Math.hypot(x - X(e[1]), y - Y(e[2])); if (d < bd) { bd = d; b = e[0]; } } return b; };
  const ouvreFi = f => { tip.current.style.display = 'none'; setAltO(false); setFi(f); };
  // bulle pendant un déplacement : la carte suit le doigt, la valeur sous le doigt ne change pas ; on ne fait que déplacer la bulle
  const suit = e => { const T = tip.current; if (!T || !box.current || T.style.display === 'none') return; const b = box.current.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; bulleCarte(T, x, y, b.width); };
  // survol à la souris : une lecture de valeur par image au plus
  const survol = e => { const S = sv.current; S.e = e; if (!S.id) S.id = requestAnimationFrame(() => { S.id = 0; montre(S.e); }); };
  // vue d'un geste : posée dans gv (bornée comme au rendu) et recopiée dans live pour la boucle de dessin
  const pose = (Z, P) => { reveil(); const v = vueDe(Z, P); gv.current = { z: Z, pan: [v.px - v.ox, v.py - v.oy] }; Object.assign(live.current, { w: v.w, h: v.h, px: v.px, py: v.py }); return v; };
  const valide = () => { const g = gv.current; if (!g) return; setZ(g.z); setPan(g.pan); gv.current = null; };
  const vz = () => gv.current ? gv.current.z : z, glisse = (id, x, y) => { dr.current = { id, x, y, px: live.current.px, py: live.current.py }; };
  const pince = () => { const [a, b] = [...GS.current.p.values()], r = box.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
  const down = e => { if (!(fra && e.pointerType === 'touch')) plein(); if (fra && e.pointerType === 'touch') return;   /* France entière (accueil) : au doigt, la page défile et les villes s'ouvrent, la carte ne se déplace pas */ if (e.pointerType === 'mouse' && e.button) return; const P = GS.current.p; if (!P.size) montre(e); if (e.target.closest('button,.lec,input,label,select,.ob-alt')) return;   /* cases à cocher (filtre d'altitude…) : la carte ne capture pas le pointeur, sinon le clic n'arrive jamais à la case */
    if (P.size >= 2 || (P.size === 1 && !free)) return;   // 3e doigt ignoré ; hors page Carte, pas de zoom aux doigts : le 2e doigt ne fait pas sauter la carte
    P.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture(e.pointerId); box.current.style.cursor = '';
    tap.current = P.size === 1 && !e.target.closest('.pn,.lays,.tools,.ob-o') ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;   // toucher court possible (fiche d'une station en mode Observé)
    if (P.size === 1) glisse(e.pointerId, e.clientX, e.clientY);
    else { dr.current = null; tip.current.style.display = 'none'; const q = pince(), l = live.current; pin.current = { ...q, z: Math.max(vz(), zMin), fx: (q.x - l.px) / l.w, fy: (q.y - l.py) / l.h }; } };
  const move = e => { const P = GS.current.p; if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse' && !P.size) survol(e); return; } if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }   // bouton relâché sans pointerup (menu contextuel, Ctrl+clic sur Mac…) : le geste est fini
    P.set(e.pointerId, [e.clientX, e.clientY]); const tp = tap.current; if (tp && (tp.id !== e.pointerId || Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 10)) tap.current = null;
    const q0 = pin.current; if (q0 && P.size === 2) { const q = pince(), Z = cl(q0.z + Math.log(q.d / q0.d) / Math.log(1.45), zMin, 5), v = vueDe(Z, [0, 0]); pose(Z, [q.x - q0.fx * v.w - v.ox, q.y - q0.fy * v.h - v.oy]); if (Math.abs(Z - q0.z) > .15) mesC('zoom'); if (!pinceVu && Math.abs(Z - q0.z) > .15) { setPinceVu(true); try { localStorage.setItem('emb-carte-pince', '1'); } catch (x) { /* navigation privée */ } } return; }
    const d = dr.current; if (!d || d.id !== e.pointerId) return; const Z = vz(), v = vueDe(Z, [0, 0]); pose(Z, [cl(d.px + e.clientX - d.x, sz[0] - v.w, -CW * v.w) - v.ox, cl(d.py + e.clientY - d.y, sz[1] - v.h, 0) - v.oy]); if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) mesC('deplacement'); suit(e); };
  const up = e => { const P = GS.current.p; if (!P.delete(e.pointerId)) return;
    // mode Observé : un toucher court sans déplacement ouvre la fiche de la station touchée ; ailleurs, il ferme la fiche ouverte (rien d'autre ne s'affiche)
    const tp = tap.current; tap.current = null; if (tp && tp.id === e.pointerId && vSt && e.type === 'pointerup' && performance.now() - tp.t < 700 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) <= 10) { const r = box.current.getBoundingClientRect(), i = obTouche(e.clientX - r.left, e.clientY - r.top); if (i != null) ouvreFi(i); else { tip.current.style.display = 'none'; if (fi != null) setFi(null); } }
    if (P.size === 1) { pin.current = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }   // fin du pincement : le doigt restant continue de déplacer la carte
    dr.current = null; pin.current = null; valide(); if (e.pointerType === 'mouse' && e.type === 'pointerup') survol(e); };
  // molette (page Carte) : zoom autour du pointeur, la vue glisse jusqu'au nouveau cran ; l'état est écrit quand la molette s'arrête
  roue.current = e => { if (e.target.closest('.pn,.lays,.lec,.tools')) return; e.preventDefault(); const r = box.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
    const g = gv.current || { z, pan }, Z0 = Math.max(g.z, zMin), Z = cl(Z0 - cl(e.deltaY * k / (e.ctrlKey ? 100 : 250), -.6, .6), zMin, 5); if (Z === Z0) return; const a = vueDe(Z0, g.pan), v = vueDe(Z, [0, 0]);
    pose(Z, [x - (x - a.px) / a.w * v.w - v.ox, y - (y - a.py) / a.h * v.h - v.oy]); mesC('zoom'); tip.current.style.display = 'none'; GS.current.fin = performance.now() + 250; clearTimeout(roueT.current); roueT.current = setTimeout(valide, 250); };
  useEffect(() => { if (!free) return; const el = box.current, f = e => roue.current(e); el.addEventListener('wheel', f, { passive: false }); return () => { el.removeEventListener('wheel', f); clearTimeout(roueT.current); }; }, [free]);
  // carte de l'accueil ordinateur : la barre des couches tient sur une ligne ; si la carte est trop étroite elle glisse, et son bord droit s'estompe tant qu'il reste des pastilles à voir
  const ovd = cls && cls.includes('vd-carte'); useEffect(() => { const l = ovd && box.current && box.current.querySelector('.lays'); if (!l) return; const f = () => l.classList.toggle('dbd', l.scrollLeft + l.clientWidth < l.scrollWidth - 2); f(); l.addEventListener('scroll', f, { passive: true }); return () => l.removeEventListener('scroll', f); }, [ovd, !!(vSt || vRad), sz[0]]);
  // mesure d'audience (Raph, 17/12 : quelles cartes servent vraiment) : surface = où est la carte et sur quel appareil ; carte_vue quand elle est
  // vue (à moitié au moins, 2 s d'affilée, onglet affiché, MÊME couple mode + couche pendant ces 2 s : chaque couche réellement regardée compte une fois),
  // carte_utilisee à la première action de chaque type ; une fois par page affichée (CARTE_MES). Couches : prévision ciel, temp, vent, cumul, neigecm ;
  // observé radar, sat, et stations st_t, st_tn, st_tx, st_v (vent moyen), st_fx (rafales), st_rj (pluie depuis minuit)
  const surf = () => (free ? 'en_direct' : fra ? 'france' : ANCR() ? 'ville' : 'accueil') + (MQM.matches ? '_mobile' : '_ordi'),
    etat = () => ({ mode: obs || rad === 'st' ? 'observe' : 'prevision', couche: rad === 'st' ? 'st_' + op : obs ? RM.k : L }),
    mesC = action => carteMes('carte_utilisee', surf(), action, etat()), MES = useRef({}), gst = useRef(0);
  MES.current = { surf, etat };
  useEffect(() => { const el = box.current; if (!el) return; let vis = 0, dep = 0; const f = () => { gst.current = performance.now(); };
    el.addEventListener('pointerdown', f, true); el.addEventListener('keydown', f, true); el.addEventListener('wheel', f, { capture: true, passive: true });
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(e => { vis = e[e.length - 1].intersectionRatio; }, { threshold: [0, .5, 1] }) : null; if (io) io.observe(el); else vis = 1;
    let cle = '';   // couple mode + couche regardé depuis dep
    const id = setInterval(() => { const m = MES.current, e = m.etat(), c = e.mode + '|' + e.couche; if (c !== cle) { cle = c; dep = 0; }
      if (vis >= .5 && document.visibilityState === 'visible') { if (!dep) dep = performance.now(); else if (performance.now() - dep >= 1900) carteMes('carte_vue', m.surf(), null, e, c); } else dep = 0; }, 500);
    return () => { clearInterval(id); if (io) io.disconnect(); el.removeEventListener('pointerdown', f, true); el.removeEventListener('keydown', f, true); el.removeEventListener('wheel', f, { capture: true }); }; }, []);
  // changements d'état comptés seulement juste après un geste sur la carte (pas les changements automatiques : mémoire, lecture, arrivée des données)
  const MCH = useRef(null), vg = () => performance.now() - gst.current < 4000;
  useEffect(() => { const p = MCH.current, n = { L, rad, op, fi, lgo, apl, alt, altO, cla }; MCH.current = n; if (!p || !vg()) return;
    if (p.rad !== n.rad) mesC('mode');   // Prévision ↔ Observé, radar ↔ paramètres des stations
    if (p.L !== n.L || (n.rad === 'st' && p.op !== n.op)) mesC('couche');
    if (n.fi != null && p.fi !== n.fi) mesC('station');
    if (n.lgo && !p.lgo) mesC('legende');
    if (p.apl !== n.apl || p.alt !== n.alt || (n.altO && !p.altO) || (n.cla && !p.cla)) mesC('filtre'); }, [L, rad, op, fi, lgo, apl, alt, altO, cla]);
  const zoom = d => { const g = gv.current || { z, pan }, z0 = Math.max(g.z, zMin); clearTimeout(roueT.current); gv.current = null; const n = cl(z0 + d, zMin, 5), f = Math.pow(1.45, n - z0); setPan([g.pan[0] * f, g.pan[1] * f]); setZ(n); };
  // carte d'une ville (accueil) : hors « Pluie et nuages » (vent, température, et leurs relevés observés), elle se rapproche de 2 crans,
  // et reprend du recul au retour sur « Pluie et nuages » (demande de Raph, 17/12) ; pas sur la page Carte ni sur la France entière
  const PRES = useRef(null);
  useEffect(() => { if (free || fra) return; const p = L !== 'ciel';
    if (PRES.current === null) { PRES.current = p; if (p) zoom(2); return; }
    if (p !== PRES.current) { PRES.current = p; zoom(p ? 2 : -2); } }, [L]);
  // page Carte et En direct, mode Observé (Raph, 17/12) : les relevés des stations (température, mini, maxi, vent, rafales, pluie) s'ouvrent
  // 2,5 crans plus près que le radar, à l'échelle d'une région ; retour au radar : recul d'autant. Suit le choix (rad, L), pas l'arrivée des données
  const PRSO = useRef(null), stV = rad === 'st' && stOk;
  useEffect(() => { if (!free) return;
    if (PRSO.current === null) { PRSO.current = stV; if (stV) zoom(2.5); return; }
    if (stV !== PRSO.current) { PRSO.current = stV; zoom(stV ? 2.5 : -2.5); } }, [stV]);
  return html`<section ref=${box} class=${`map ${cls} ${free ? 'free' : ''} ${L === 'nuages' || L === 'ciel' ? 'clair' : COUCHE_PRE[L] ? 'cumul' : ''}`} aria-label="Carte météo" onContextMenu=${e => e.preventDefault()} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up} onPointerLeave=${() => { clearTimeout(tip.current._r); cancelAnimationFrame(sv.current.id); sv.current.id = 0; if (!dr.current) tip.current.style.display = 'none'; }}>
    <canvas key=${'g' + gen} ref=${gl} aria-hidden="true"/>${COUCHE_PRE[L] && html`<canvas key=${'cu-' + L} ref=${cuc} class="cu-cv" aria-hidden="true"/>`}${L === 'neigecm' && html`<p ref=${nvd} class="cu-vide" hidden/>`}<canvas ref=${cv} aria-hidden="true"/><div class="fondu" aria-hidden="true"/><div class="charge" role="status"><span>Chargement des prévisions <b>0 %</b></span><i/></div>${mort && html`<p style="position:absolute;inset:40% 10% auto;text-align:center">Ce navigateur ne peut pas afficher la carte.</p>`}<div class="world wt"><${Traits} L=${vSt ? 'obs' : L}/></div>${vSt && html`<canvas ref=${obc} class="ob-cv" aria-hidden="true"/>`}
    <div class="world">${towns.map(c => c.rep ? html`<button type="button" key=${c.id} class="town rp" style=${`left:${c.x * 100}%;top:${c.y * 100}%`} onClick=${() => commune([c.n, c.ins, c.dep, c.la, c.lo]).then(v => setCity(v, false, 'carte')).catch(() => {})}>${c.n}</button>` : html`<button type="button" key=${c.id} class=${'town' + (c === city ? ' on' : '')} aria-pressed=${c === city} style=${`left:${c.x * 100}%;top:${c.y * 100}%`} onClick=${() => setCity(c, false, 'carte')}>${c.n}${vSt ? '' : L === 'temp' ? html` <b>${fr(Math.round(at(serie(c).tt, t)))}°</b>` : L === 'vent' ? html` <b>${Math.round(at(serie(c).g, t))}</b>` : ''}</button>`)}</div>
    <div ref=${tip} class="pn tip" style="display:none"/><div class=${'pn clk' + (satOk || vObs || vRad ? ' clk3' : '')}><strong>${vSt ? html`<span class="oba">${obTitre(OC, op)} · </span>${op === 't' || op === 'v' ? hObs(obQuand(OC, op)) : html`<span class="obb">${OBK[op][1]}${obHier(OC) ? ' d’hier' : ''}</span><span class="obj">${obFin(OC, op)}</span>`}` : vRad ? 'Pluie observée' + NB + '·' + NB + ck[1] : ck[0] + ' ' + ck[1]}${vObs && html`<small class="clkn" title=${!nc ? '' : nc.estime ? `nuages estimés à ${hA(nc.t)}${nc.base ? ` d’après l’image satellite de ${hA(nc.base)}` : ''}` : `image satellite de ${hA(nc.t)}`}>${!nc ? 'nuages : pas d’image à cette heure' : `nuages${NB}: ${hA(nc.t)}`}</small>`}</strong>${!vRad && html`<span>${vSt ? `${jObs(obQuand(OC, op))} · ${nOb.toLocaleString('fr-FR')} stations${OC.j.voisins ? '' : ' Météo-France'}` : vSat ? `Nuages vus par satellite, il y a ${(m => m < 60 ? m + NB + 'min' : Math.floor(m / 60) + NB + 'h' + NB + String(m % 60).padStart(2, '0'))(Math.max(0, Math.round((Date.now() - satProche(t)) / 6e4)))}` : t < .6 && !ANC ? 'Maintenant, selon la prévision' : 'Prévision'}</span>`}<small class="manque" role="status" hidden/>${html`<div class="bas" role="group" aria-label="Type de carte"><button type="button" aria-pressed=${!RM.on && !vSt} onClick=${() => { if (vRad && avL.current && avL.current !== L) setL(avL.current); avL.current = null; bascule(false); }}>Prévision</button><button type="button" aria-pressed=${vSt || vRad} onClick=${() => { if (!vSt && !vRad) versObs(); }}>Observé${rok && rok[0] !== 'sat' && rok[1] !== 'ch' ? ' ' + rok[1] : ''}${rok && rok[0] !== 'sat' && rok[1] === 'ch' ? html`<i class="spin"/>` : ''}</button>${satOk && html`<button type="button" class="bsat" aria-pressed=${vSat} onClick=${() => bascule('sat')}>Satellite${rok && rok[0] === 'sat' && rok[1] !== 'ch' ? ' ' + rok[1] : ''}${rok && rok[0] === 'sat' && rok[1] === 'ch' ? html`<i class="spin"/>` : ''}</button>`}</div>`}</div>${rok && rok[1] === 'ch' && html`<div class="rchg"><i class="spin"/>${rok[0] === 'st' ? 'Chargement des relevés des stations…' : rok[0] === 'sat' ? 'Chargement des images satellite…' : obsN ? 'Chargement des observations…' : 'Chargement du radar…'}</div>`}${vSat && html`<p class="pn satsrc">Images EUMETSAT</p>`}
    ${free && !pinceVu && html`<span class="zai" aria-hidden="true">Pincez pour zoomer</span>`}<div class="tools"><button type="button" aria-label="Dézoomer" disabled=${z <= zMin} style=${z > zMin ? '' : 'opacity:.5'} onClick=${() => { mesC('zoom'); zoom(-1); }}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button><button type="button" aria-label="Zoomer" disabled=${z >= 5} style=${z < 5 ? '' : 'opacity:.5'} onClick=${() => { mesC('zoom'); zoom(1); }}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg></button>${cls !== 'full' && html`<button type="button" class="agr" onClick=${() => { mesC('plein_ecran'); go('carte'); }} aria-label="Ouvrir la carte en grand" title="Ouvrir en grand"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></button>`}</div>
    ${vSt && html`<button type="button" class="pn lgb" aria-expanded=${lgo} onClick=${() => setLgo(!lgo)}>${lgo ? 'Fermer' : 'Légende'}</button><${LegObs} k=${op} apl=${apl} on=${lgo} vo=${OC.j.voisins}/>
      <div class="ob-o">${OBK[op][5] ? html`<button type="button" class="pn" aria-pressed=${apl} title="Couleurs estimées entre les stations" onClick=${() => setApl(!apl)}><i class="ob-ia" aria-hidden="true"/>Aplat</button>` : ''}<button type="button" class="pn" aria-expanded=${altO} onClick=${() => setAltO(!altO)}><i class="ob-ib" aria-hidden="true"/>Altitude${alt !== 15 ? html`<b class="ob-pt" aria-label="filtrée"/>` : ''}</button><button type="button" class="pn" aria-expanded=${cla} onClick=${() => { setCla(!cla); setFi(null); setAltO(false); }}><i class="ob-ic" aria-hidden="true"/>Classement</button>
        ${altO && html`<div class="pn ob-alt" role="group" aria-label="Altitude des stations"><p>Altitude des stations</p>${ALTC.map((c, j) => html`<label><input type="checkbox" checked=${!!(alt & 1 << j)} onChange=${() => setAlt((alt ^ 1 << j) || alt)}/>${c[1]}</label>`)}</div>`}</div>
      ${fi != null ? html`<${FicheSt} key=${fi} O=${OC} i=${fi} ferme=${() => setFi(null)}/>` : cla && html`<${Classement} O=${OC} alt=${alt} city=${fra ? null : city} ferme=${() => setCla(false)} setFi=${setFi}/>`}`}
    ${(LEG[L] || L === 'nuages') && !vSat && !vSt && html`<button type="button" class="pn lgb" aria-expanded=${lgo} onClick=${() => setLgo(!lgo)}>${lgo ? 'Fermer' : 'Légende'}</button>`}${(LEG[L] || L === 'nuages') && !vSat && !vSt && (() => { const pl = L === 'ciel' || L === 'pluie', bx = [-px / w, -py / h, (sz[0] - px) / w, (sz[1] - py) / h], ne = pl && neigeBas(OFF + t, bx), oq = pl && free ? MOTEUR.orage(OFF + t, bx) : false, or = oq === true, vq = pl && free && MOTEUR.verglas ? MOTEUR.verglas(ms(t), bx) : false; if (oq === null || vq === null) setTimeout(() => rel(x => x + 1), 700);
      if (L === 'nuages') return html`<div class=${'pn lg lgn2' + (lgo ? ' on' : '')}>${LEGN.map(([c, t]) => html`<p><b class=${c} aria-hidden="true"/>${t}</p>`)}<p class="lgs">Plus le blanc est dense, plus le ciel est couvert ; là où l’on voit le sol, le ciel est dégagé</p></div>`;
      const ech = LEG[L][2] ? html`<div class="lgx">${LEG[L][1].map((x, i) => html`<span style=${`left:${LEG[L][2][i]}%;transform:translateX(-${LEG[L][2][i]}%)`}>${x}</span>`)}</div>` : html`<div>${LEG[L][1].map(x => html`<span>${x}</span>`)}</div>`, mmS = pl && [...LEGMM.map(([v, q]) => html`<span style=${`left:${q}%`}>${v}</span>`), html`<span class="lmu">mm/h</span>`], mm = pl && html`<p class="lmm">${mmS}</p>`;
      return html`<div class=${'pn lg' + (lgo ? ' on' : '') + (ne ? ' lg2' : '')}>${ne ? html`<div class="lgr"><span>Pluie</span><i style=${`background:linear-gradient(90deg,${LEG[L][0]})`}/><span>Neige</span><i class="nsw"/><span/>${mm}<span/>${ech}</div>` : html`<i class=${pl ? 'lgm' : ''} style=${`background:linear-gradient(90deg,${LEG[L][0]})`}>${mmS}</i>${ech}`}${or && html`<p class="orx"><b aria-hidden="true">×</b>Risque d’orage</p>`}${L === 'vent' && !vSt && html`<p class="lgs">Couleurs : rafales. Animation : direction du vent.</p>`}${vSt && html`<p class="lgs lgo">${L === 'vent' ? 'Vent moyen mesuré sur 10 minutes (la prévision montre les rafales, plus fortes).' : 'Température mesurée sous abri, à 1,5 m du sol.'} Pastilles : mesures. Couleurs : estimées entre les stations. Gris hachuré : pas de station assez proche.</p>`}${vq === true && html`<p class="orx vgl"><b aria-hidden="true"/>Pluie verglaçante possible</p>`}</div>`; })()}
    ${vSt || vRad ? html`<div class="lays ob-ps" role="group" aria-label="Carte observée"><button type="button" aria-pressed=${vRad} title="Pluie du radar et nuages vus par satellite" onClick=${() => { if (!vRad) versObs(); }}><b class="lc">Radar</b></button>${OBP.map(p => { const nr = p[0] === 'fx' && !obRaf(OC); return html`<button type="button" aria-pressed=${vSt && op === p[0]} disabled=${nr} title=${nr ? 'Rafales : bientôt (pas encore dans les relevés reçus)' : p[2]} onClick=${() => setOp(p[0])}><b class="lc">${p[1]}${nr ? html` <small>bientôt</small>` : ''}</b></button>`; })}</div>` : html`<div class="lays">${LAY.map(l => html`<button type="button" aria-pressed=${L === l[0]} onClick=${() => setL(l[0])}><img src=${`img/th_${({ cumul: 'pluie', neigecm: 'neige' })[l[0]] || l[0]}.jpg`} alt=""/><span><em class="ll">${l[1]}</em><em class="ls">${({ ciel: 'Pluie+nuages', temp: 'Temp.' })[l[0]] || l[1]}</em></span><b class="lc">${({ ciel: 'Pluie + nuages' })[l[0]] || l[1]}</b></button>`)}</div>`}${vSt ? html`<${BarreObs} O=${OC} k=${op} n=${nOb}/>` : html`<${Lecteur} t=${t} setT=${setT} au=${!!auto && !AU.current.user && AU.current.t != null && !obs} stopAu=${stopAuto} plein=${plein} la=${!!free} mode=${obs ? RM.k : 'prev'} act=${mesC}/>`}</section>`;
}

/* ---------- courbes 48 h ---------- */
const DH = 99, XU = x => x <= DH ? x * 3 : DH * 3 + (x - DH), XI = u => u <= DH * 3 ? u / 3 : DH + u - DH * 3, XP = x => XU(x) / XU(N) * 100, pc = k => XP(k + .5) + '%', M3 = () => Array.from({ length: N }, (_, k) => k).filter(k => HN(k) % 3 === 0), MH = () => Array.from({ length: N }, (_, k) => k).filter(k => k < DH || (k > DH && HN(k) % 3 === 0)), titre = k => HN(k) ? HN(k) + NB + 'h' : court(P(k));
/* heure par heure sur téléphone : une colonne par heure, température en pastille colorée, pluie ou neige écrite dessous (colonne teintée) */
const HeuresM = ({ S }) => { const ks = MH(), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1);
  const tc = t => t < -5 ? '#DCD9F7' : t < 0 ? '#D6E3FB' : t < 4 ? '#D2EEF5' : t < 8 ? '#D5F0DE' : t < 12 ? '#E2F2C6' : t < 17 ? '#F4EFBF' : t < 22 ? '#FBE2B6' : '#FBCFB4';
  return html`<div class="hm"><div class="hmi">${ks.map(k => { const r = S.r[k] || 0, ne = (S.n[k] || 0) > r * .5, g = ne ? (S.n[k] || 0) * CMM(S.tt[k]) : r, d0 = !HN(k), wet = r >= .1;
      return html`<div class=${'hc' + (d0 ? ' d0' : '') + (k === k0 ? ' now' : '') + (wet ? (ne ? ' wn' : ' wr') : '')}><span class="hh2">${k === k0 ? 'Maint.' : d0 ? court(P(k)) : HN(k) + NB + 'h'}</span>${!VIVE && k - k0 < 7 ? html`<span class="ic-att" style="display:block;width:30px;height:30px;margin:0 auto"/>` : html`<img src=${`img/${S.i[k]}.svg`} alt="" width="30" height="30"/>`}<strong class="ht" style=${`background:${tc(S.tt[k])}`}>${fr(S.t[k])}°</strong>
        <span class=${'hv' + (ne ? ' n' : '')}>${wet ? (g < 1 ? fr(Math.max(.1, Math.round(g * 10) / 10)) : fr(mmh(g))) + NB + (ne ? 'cm' : 'mm') : S.ra[k] ? html`<span class="mu">averse ?</span>` : ''}</span>
        <span class="hw"><svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true" style=${`transform:rotate(${S.a[k] + 180}deg)`}><path d="M7 1.5l4 10-4-2.4-4 2.4z" fill="currentColor"/></svg>${S.w[k]}</span><span class=${'rf' + (S.g[k] >= 70 ? ' r2' : S.g[k] >= 50 ? ' r1' : '')}><i class="rafl">raf.</i>${S.g[k]}</span></div>`; })}
  </div></div><p class="hleg2">Vent et rafales en km/h</p>`; };
const Heures = ({ S, t, setT, c }) => { const ks = MH(), PL = { p: ks.some(k => (S.r[k] || 0) >= .1 && !((S.n[k] || 0) > S.r[k] * .5)), n: ks.some(k => (S.r[k] || 0) >= .1 && (S.n[k] || 0) > S.r[k] * .5) }, nu = [], VW = XU(N) * 10; for (let k = 1, a = 0, j = 0; k <= N; k++) if (k === N || HN(k) === 0) { if (j % 2) nu.push([a, k]); a = k; j++; } return html`<div class="ch"><div class="lab"><span style="top:47px">Ciel</span><span style="top:122px">Temp.</span><span style="top:206px">${PL.p && PL.n ? html`Pluie, neige<i><b class="lp">mm</b> · <b class="ln2">cm</b></i>` : PL.n ? html`Neige<i><b class="ln2">cm</b></i>` : html`Pluie<i><b class="lp">mm</b></i>`}</span><span style="top:268px">Vent<i>km/h, rafales</i></span></div>
  <div class="sx"><div class="plot" style=${`min-width:${N * 54}px`}>
  ${nu.map(([a, b]) => html`<span style=${`top:0;bottom:0;left:${XP(a)}%;width:${XP(b) - XP(a)}%;background:#F0F3F7`}/>`)}${ks.filter(k => !HN(k)).map(x => html`<span style=${`top:24px;bottom:0;left:${pc(x)};width:1px;background:#C3CCD5`}/>`)}
  ${ks.map(k => html`<span class="ctr" style=${`left:${pc(k)};top:4px;line-height:20px;${HN(k) ? 'color:var(--mu)' : 'font-weight:700'}`}>${titre(k)}</span><img src=${`img/${S.i[k]}.svg`} alt="" width="36" height="36" class="ctr" style=${`left:${pc(k)};top:28px`}/>`)}
  <svg aria-hidden="true" viewBox=${'0 0 ' + VW + ' 100'} preserveAspectRatio="none" style="left:0;top:68px;width:100%;height:108px"><defs><linearGradient id="tg" gradientUnits="userSpaceOnUse" x1="0" y1=${S.g1} x2="0" y2=${S.g2}><stop offset="0" stop-color="#F0A818"/><stop offset=".3" stop-color="#7DBB3C"/><stop offset=".58" stop-color="#19B09A"/><stop offset=".85" stop-color="#2686F0"/><stop offset="1" stop-color="#4B62D8"/></linearGradient></defs><path d=${S.tl + 'L' + XU(N - .5) * 10 + ' 100L' + XU(.5) * 10 + ' 100z'} fill="url(#tg)" fill-opacity=".15"/><path d=${S.tl} fill="none" stroke="url(#tg)" stroke-width="3.2" vector-effect="non-scaling-stroke"/></svg>${S.zero !== null && html`<span class="zero" style=${`top:${68 + S.zero * 1.08}px`}><i>0°</i></span>`}
  ${ks.map(k => html`<strong class="ctr" style=${`left:${pc(k)};top:${68 + S.tyG[k] * 1.08 - 30}px;font-size:17px;line-height:22px`}>${fr(S.t[k])}°</strong>`)}
  <span style="left:0;right:0;top:236px;height:1px;background:#B9C4CF"/>${ks.map((k, i) => { /* une barre par colonne : heure par heure au début, puis le total des 3 h qui précèdent ; même largeur partout */
    const J = []; for (let x = i ? ks[i - 1] + 1 : k; x <= k; x++) J.push(x); const v = sum(J.map(x => S.r[x] || 0)), sn = sum(J.map(x => S.n[x] || 0)), ne = sn > v * .5, n3 = J.length,
      g = ne ? sum(J.map(x => (S.n[x] || 0) * CMM(S.tt[x]))) : v, hb = v / n3 / S.rx * 36, rq = J.some(x => S.ra[x]);
    if (rq && v < .1) return html`<span title="Risque d’averse : d’autres modèles en voient une" style=${`left:${pc(k)};bottom:66px;width:6px;height:9px;transform:translateX(-50%);border:1.5px dashed #6FA3F0;border-bottom:0;border-radius:2px 2px 0 0`}/>`;
    return v >= .1 ? html`<span title=${n3 > 1 ? `${fr(mmh(g))} ${ne ? 'cm' : 'mm'} en ${n3} h` : ''} style=${`left:${pc(k)};bottom:66px;width:${3 / XU(N) * 79}%;transform:translateX(-50%);height:${Math.max(2, hb)}px;background:${ne ? '#9B87E8' : '#1F74F0'};border-radius:2px 2px 0 0`}/>${g >= .25 && html`<b class="ctr" style=${`left:${pc(k)};bottom:${67 + hb}px;font-size:13px;font-weight:600;line-height:17px;color:${ne ? '#5B3FC4' : '#0A4BC4'};background:rgba(246,248,250,.85)`}>${fr(mmh(g))}</b>`}` : ''; })}
  ${ks.map(k => html`<span class="ctr vt" style=${`left:${pc(k)};top:246px`}><svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true" style=${`transform:rotate(${S.a[k] + 180}deg)`}><path d="M7 1.5l4 10-4-2.4-4 2.4z" fill="currentColor"/></svg>${S.w[k]}</span><span class=${'ctr rf' + (S.g[k] >= 70 ? ' r2' : S.g[k] >= 50 ? ' r1' : '')} style=${`left:${pc(k)};top:270px`}>${S.g[k]}</span>`)}
  </div></div></div>`; };
const Tableau = ({ ks, g, head, pl = 'Pluie, mm/h' }) => { const R = (l, f, st = () => '') => html`<tr><th scope="row">${l}</th>${ks.map(k => html`<td style=${st(k)}>${f(k)}</td>`)}</tr>`;
  return html`<div class="sx" tabindex="0" role="region" aria-label="Tableau heure par heure"><table class="gt"><tbody>${R('Heure', head, () => 'color:var(--mu);font-size:14px')}${R('Ciel', k => html`<img src=${`img/${g.i[k]}.svg`} alt="" width="32" height="32"/>`)}${R('Température', k => fr(g.t[k]) + '°', k => `font-weight:600;font-size:17px;background:${g.t[k] >= 10 ? '#DFF2C4' : g.t[k] >= 7 ? '#D3F0DC' : g.t[k] >= 4 ? '#CFEFF4' : '#D3E4FC'}`)}${g.f && R('Ressenti', k => fr(g.f[k]) + '°')}${R(pl, k => fr(g.r[k]), k => `background:${g.r[k] > 1 ? '#BBD8FF' : g.r[k] ? '#DFEDFF' : '#fff'}`)}${R('Vent, km/h', k => g.w[k])}${R('Rafales, km/h', k => g.g[k], k => `background:${g.g[k] >= 65 ? '#FFCBB5' : g.g[k] >= 40 ? '#FFE9B5' : '#fff'}`)}${g.h && R('Humidité, %', k => g.h[k])}${g.p && R('Pression, hPa', k => g.p[k])}</tbody></table></div>`; };

/* ---------- toutes les communes : liste chargée à la première recherche, prévisions par département ---------- */
let CI = null, CIp = null, VQ = ''; const CS = {}, TYP = { sommet: 'Sommet', col: 'Col', station: 'Station' }, NBm = z => String(z).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
// lieux cherchables : communes (INSEE) puis sommets, cols et stations (OpenStreetMap), chacun avec son rang dans le fichier de son département
// hors de France (Belgique, Suisse, Luxembourg) : al = autres noms (Antwerpen, Basel), cps = codes postaux, par = commune d'une localité (Verbier -> Val de Bagnes)
const lieu = (c, k) => k === 'c' ? { k, n: c[0], id: 'c' + c[1], dep: c[2], la: c[3], lo: c[4], pop: c[5], z: c[6] ?? null, ...(c[7] && c[7].length ? { al: c[7] } : {}), ...(c[8] && c[8].length ? { cps: c[8] } : {}), ...(c[9] ? { par: 'c' + c[9] } : {}) } : { k, n: c[0], ty: c[1], z: c[2], la: c[3], lo: c[4], dep: c[5], id: 'p' + c[3].toFixed(4).replace('.', '') + c[4].toFixed(4).replace(/\.|-/g, '') };
const rangs = (L, rg = {}) => { L.forEach(o => { const g = o.k + o.dep; o.row = rg[g] = (rg[g] ?? -1) + 1; if (o.s == null) { o.s = slug(o.n); if (o.al) o.sa = o.al.map(slug); } o.cache = o.k === 's' && o.ty === 'station' && /^domaine skiable/i.test(o.n); }); return L; };   /* rang compté avant tout tri : c'est la ligne du lieu dans le fichier du département ; « Domaine skiable X » (doublon de la station X) est seulement caché de la recherche */
// communes seules (pluie dans l'heure, altitude, position) : lues au démarrage ; sommets, cols et stations (sommets.json, 276 Ko) seulement pour la recherche ou un sommet demandé.
// communes.json et sommets.json : repris de index.html (EMB_PRE, preF) quand il les a déjà demandés (lieu affiché hors des grandes villes), sinon lus ici
// CI = communes puis sommets, dans cet ordre : le rang d'une commune dans CI (IXC, fichier pluie1h) ne change pas quand les sommets arrivent
// CI = communes françaises, puis sommets.json, puis les lieux lus à la demande : index de recherche de site/complements/recherche/ (outils/voisins_integrer.py).
// Communes et localités de Belgique, de Suisse et du Luxembourg (be.json, ch.json, lu.json, ~175 ko compressés pour les trois) : lues en arrière-plan à
// l'ouverture de la recherche, ou pour un lieu de ces pays (adresse, ville retenue, adresse IP). Montagne (montagne-fr.json : sommets français de 1 000
// à 1 500 m ; montagne-be, -ch, -lu : sommets, cols, stations) : seulement quand la recherche la demande (voir Find) ou pour un de ses lieux.
// Un visiteur qui ne cherche rien ne télécharge rien de tout cela (décision de Raph, 17/12 : ne pas alourdir le site).
let CIc = null, LC = null, LS = null; const LX = {}, LM = {}, RGS = {}, majCI = () => (CI = [...(LC || []), ...(LS || []), ...Object.values(LM).flat(), ...Object.values(LX).flat()]);
const indexC = () => CIc || (CIc = preF('communes.json').then(r => r.json()).then(C => { LC = rangs(C.map(c => lieu(c, 'c'))); majCI(); return LC; }));
const index = () => CIp || (CIp = Promise.all([indexC(), preF('sommets.json').then(r => r.json()).catch(() => [])]).then(([Lc, P]) => { LS = rangs(P.map(p => lieu(p, 's')), RGS); return majCI(); }));
// complements.json (seo_lieux) : noms des provinces et cantons, adresses hors règle simple, emprise des fichiers étrangers ; lu pour un lieu de ces
// fichiers (page ouverte) ou avec la montagne, jamais pour la seule ouverture de la recherche (les index apportent les noms des provinces et cantons)
let DEPE = {}, CPLS = null; const CPL = {}, cplSeo = () => CPLS || (CPLS = fetch('seo/complements.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))
  .then(o => { if (o.provinces) Object.assign(DEPE, o.provinces); for (const k in o.exceptions || {}) apprend(k, o.exceptions[k]); NAVA.cpl = o; return o; }));
// index lus pendant la frappe, mais décodés (JSON.parse) seulement quand le visiteur marque une pause de 250 ms, puis préparés par tranches de 8 ms :
// la frappe dans la recherche n'attend jamais la fin (plusieurs milliers de lieux par fichier). Chaque fichier garde l'ordre de collecte.py : le rang
// d'un lieu parmi ceux de son « département » (BE-WNA, CH-VS.2, 74.b) est sa ligne dans d/c/<dép>.webp ou d/s/<dép>.webp
let FRAPPE = 0; const auRepos = () => new Promise(ok => { const f = () => performance.now() - FRAPPE > 250 ? ok() : setTimeout(f, 60); f(); }),
  litRepos = (u, vide) => fetch(u).then(r => r.ok ? r.text() : '').catch(() => '').then(t => auRepos().then(() => { try { return t ? JSON.parse(t) : vide; } catch { return vide; } }));
const tranches = (A, k, rg) => new Promise(ok => { const out = []; let i = 0; const pas = () => { const t = performance.now(); while (i < A.length && performance.now() - t < 8) { const o = lieu(A[i++], k); o.s = slug(o.n); if (o.al) o.sa = o.al.map(slug); out.push(o); }
  if (i < A.length) setTimeout(pas, 0); else { rangs(out, rg); ok(out); } }; pas(); });
const prov = o => { if (o && o.pr) Object.assign(DEPE, o.pr); return o || {}; };
// communes et localités d'un pays (BE, CH, LU)
const paysV = cc => CPL[cc] || (CPL[cc] = Promise.all([indexC(), litRepos(`complements/recherche/${cc.toLowerCase()}.json`, {})])
  .then(([, o]) => tranches(prov(o).c || [], 'c', {})).then(L => { LX[cc] = L; majCI(); }));
const tousPays = () => Promise.all(['BE', 'CH', 'LU'].map(paysV));
// montagne d'un pays (fr : sommets français de 1 000 à 1 500 m, après sommets.json ; be, ch, lu) ; avec complements.json (adresses hors règle simple)
const montV = k => CPL['m' + k] || (CPL['m' + k] = Promise.all([index(), litRepos(`complements/recherche/montagne-${k}.json`, {}), cplSeo()])
  .then(([, o]) => tranches(prov(o).s || [], 's', {})).then(L => { LM[k] = L; majCI(); }));
const touteMontagne = () => Promise.all(['fr', 'be', 'ch', 'lu'].map(montV));
// un lieu d'après son identifiant (et son « département », s'il est connu) : index de son pays, ou de la montagne, lu au besoin ; pour un lieu de
// ces fichiers, complements.json aussi (adresse hors règle simple, emprise des fichiers voisins pour « Autour de… »)
const cherche = (id, dep) => { const f = () => (CI || []).find(x => x.id === id), pc = paysDe(dep) ? dep.slice(0, 2) : /^c[A-Z]{2}/.test(id) ? id.slice(1, 3) : null, b = /\.b/.test(dep || '');
  // fichier du lieu demandé tout de suite, en même temps que communes.json ou sommets.json (pas l'un après l'autre)
  const x = id[0] === 'c' ? pc && paysV(pc) : pc ? montV(pc.toLowerCase()) : b ? montV('fr') : null; if (pc || b) cplSeo();
  return (id[0] === 'p' ? index() : indexC()).then(() => f() || (x ? Promise.all([x, cplSeo()]).then(f) : id[0] === 'p' ? touteMontagne().then(f) : null)); };
const enVille = o => o.k === 'c' && V.find(v => slug(v.n) === o.s && DEP(v) === o.dep);
const mmh = v => v < 5 ? Math.round(v * 2) / 2 : Math.round(v);
// cumuls sur une période ou une journée : pas de fausse précision, « moins de 1 » puis des nombres entiers
const cu = v => v < .2 ? '0' : v < 1 ? `<${NB}1` : String(Math.round(v));
// neige (cm) : au dixième sous 2 cm (« 0,8 cm », « 1,5 cm »), comme la pluie sous 1 mm ; avant « < 1 cm » à chaque créneau et « 2 cm » pour le jour (0,8 + 0,7),
// incohérence signalée par Raph le 16/12 (lundi 21 à Saint-Pierre-de-Chartreuse)
const cuN = v => v < .05 ? '0' : v < 2 && Math.abs(v - Math.round(v)) >= .05 ? fr(r1(v)) : String(Math.round(v));
// neige fraîche : cm de neige par mm d'eau selon la température de l'air pendant la chute (même table que la page Montagne, montagne.py « cmmm ») :
// neige mouillée vers 0 °C (0,75 cm/mm, 0,6 au-dessus de +1 °C), neige plus légère par grand froid (1 cm/mm à −3 °C, 1,25 à −8 °C, 1,5 à −15 °C)
const CMM = t => { const X = [-15, -8, -3, 0, 1], Y = [1.5, 1.25, 1, .75, .6]; if (t == null || !isFinite(t)) return .75; if (t <= X[0]) return Y[0]; if (t >= X[4]) return Y[4]; let i = 1; while (t > X[i]) i++; return Y[i - 1] + (Y[i] - Y[i - 1]) * (t - X[i - 1]) / (X[i] - X[i - 1]); };
// part de neige selon la température au sol : tout en neige sous −0,5°, moitié à +1°, plus de neige au-dessus de +2,5°
const NEI = t => Math.min(1, Math.max(0, (2.5 - t) / 3));
const DEC = { t: b => Math.round((b / 3 - 40) * 10) / 10, r: b => Math.round(Math.exp(b / 255 * Math.log(501)) - 1) / 10, tp: b => Math.round(Math.exp(b / 255 * Math.log(2001)) - 1) / 10, h: b => Math.round(b / 2.5), pq: b => Math.round(b / 2.55), or: b => Math.round(b / 2.55), a: b => Math.round(b / 255 * 360), w: b => b, g: b => b };
DEC.so = b => b > 250 ? -1 : Math.round(b / 2.5);   // ensoleillement : part de l'heure (ou du pas) au soleil, en % ; 255 = inconnu
DEC.n = DEC.gl = DEC.r; DEC.cl = DEC.cm = DEC.ch = DEC.c = b => Math.round(b / 2.55); DEC.u = DEC.ts = b => b / 20; DEC.tt = DEC.t; DEC.tq = DEC.tp;
// colonnes ajoutées après les tendances (cles2, jcles2) : pression au niveau de la mer (hPa, par demi-hPa), altitude de l'isotherme 0 °C (m, par 20 m),
// et pour les jours : direction du vent et humidité ; 255 = inconnu (un site plus ancien s'arrête aux tendances et ne les lit pas)
// rp (jcles2, collecte du 16/12 et après) : pluie de chaque pas des jours (mm), de l'échéance i à i + 1, même échelle logarithmique que tp mais pour le pas seul
// (~0,01 mm près sous 0,5 mm, 3 % au-delà). Avant, seul le cumul tp existait : vers 30 à 45 mm de cumul, un octet valait ~1 mm et un pas de 3 h ne pouvait
// valoir que 0 ou ~1 mm (Saint-Pierre-de-Chartreuse, lundi 21/12). Prévision plus ancienne (pas de rp) : tp comme avant.
const DEC2 = { l7: b => b == null || b >= 255 ? null : b * 20, rp: b => b == null || b >= 255 ? null : (Math.exp(b / 255 * Math.log(2001)) - 1) / 10, pm: b => b == null || b >= 255 ? null : 950 + b / 2, z0: b => b == null || b >= 255 ? null : b * 20, a: b => b == null || b >= 255 ? null : Math.round(b / 254 * 360) % 360, h: b => b == null || b >= 255 ? null : Math.round(b / 2.5), fi: b => b == null || b >= 255 ? null : Math.round(b / 2.5) };
// Le fichier d'un département doit venir du MÊME calcul que previsions.json : sinon toutes les colonnes glissent (températures d'une autre heure,
// iso 0 « sol » et pression 997 hPa lus dans les tendances : La Scia, 14/12 vers 20 h, juste après une publication). Dernière ligne du fichier
// (collecte.signature) : runs et nombre de colonnes ; fichier plus ancien sans elle : on vérifie au moins sa largeur.
const SIGJ = s => s ? [+s.slice(2, 4), +s.slice(5, 7), +s.slice(8, 10), +s.slice(11, 13)] : [255, 255, 255, 255];
const SIGD = () => { const J = D.jours, c = D.communes, T = D.tend && (c.tcles || []).length ? D.tend : null;
  return [69, 77, 66, 49, ...SIGJ(D.run), D.heures, J ? 1 : 0, ...SIGJ(J && J.run), J ? J.pas.length : 255, T ? 1 : 0, ...SIGJ(T && T.run), T ? T.pas.length : 255, c.cles.length, J ? c.jcles.length : 0, T ? c.tcles.length : 0, (c.cles2 || []).length, J ? (c.jcles2 || []).length : 0]; };
const LARGD = () => { const J = D.jours, c = D.communes, T = D.tend && (c.tcles || []).length ? D.tend : null, nj = J ? J.pas.length : 0;
  return (c.cles.length + (c.cles2 || []).length) * D.heures + (J ? (c.jcles.length + (c.jcles2 || []).length) * nj : 0) + (T ? c.tcles.length * T.pas.length : 0); };
const accord = im => { const cv = document.createElement('canvas'), n = Math.min(im.width, 32); cv.width = n; cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 1 - im.height);
  const p = g.getImageData(0, 0, n, 1).data, b = k => p[k * 4];
  if (b(0) === 69 && b(1) === 77 && b(2) === 66 && b(3) === 49) return SIGD().every((v, k) => v === b(k));
  return im.width === LARGD(); };
// fichier du département déjà demandé par index.html (EMB_PRE : commune affichée au démarrage) : repris tel quel (même adresse) ; sinon lu par fetch (la garde le prend dans R2 quand il est actif, comme previsions.json : pas de désaccord de version), l'image en dernier recours
const imgDep = (dos, dep, q) => { const f = `d/${dos}/${dep}.webp${q}`, P = window.EMB_PRE, pre = P && P[f], lit = s => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('fichier ' + dos + dep)); i.crossOrigin = 'anonymous'; i.src = s; }), u = (window.DATA_BASE || '') + f, net = () => fetch(u).then(r => r.ok ? r.blob() : null).then(b => b && b.size ? lit(URL.createObjectURL(b)) : lit(u), () => lit(u));
  if (!pre) return net(); delete P[f]; return pre.then(r => r && r.ok ? r.blob() : null).then(b => b && b.size ? lit(URL.createObjectURL(b)) : net(), net); };
// Désaccord (rare depuis que les fichiers portent la version du calcul : seulement un en-tête ancien gardé en cache alors que son fichier ne l'est plus,
// pendant les minutes qui suivent une publication) : nouvel essai sans cache ; toujours en désaccord, c'est l'en-tête qui est en retard. Au démarrage :
// on recommence sans bruit avec un en-tête frais (voir demarre, RELANCE). Après l'affichage (recherche, adresse, position) : la page se recharge
// discrètement, directement sur le lieu demandé. Le message « en cours de mise à jour » ne reste qu'en dernier recours (voir demarre).
let DEM = true, RELANCE = 0, V0 = -1;   // démarrage en cours (l'écran de chargement est encore là) ; relances silencieuses faites ; nombre de lieux de base
const MAJK = 'embellie-maj', majLu = () => { try { return JSON.parse(sessionStorage.getItem(MAJK)) || { t: 0, d: 0, n: 0 }; } catch { return { t: 0, d: 0, n: 0 }; } },
  majRecente = () => Date.now() - majLu().d < 3 * 6e4;
const majPossible = () => { const m = majLu(); return Date.now() - m.t > 10 * 6e4 || m.n < 3; };
const recharge = o => { const m = majLu(), now = Date.now(); if (now - m.t > 10 * 6e4) { m.t = now; m.n = 0; } if (m.n >= 3) return false;
  m.n++; m.d = now; try { sessionStorage.setItem(MAJK, JSON.stringify(m)); } catch { return false; }
  if (o && o.id) { try { const c = DEJA(); c[o.id] = { k: o.k, n: o.n, id: o.id, dep: o.dep, la: o.la, lo: o.lo, ty: o.ty, z: o.z }; localStorage.setItem('embellie-communes', JSON.stringify(c)); } catch {} try { history.replaceState(history.state, '', location.pathname + location.search + '#ville-' + o.id); } catch { location.hash = 'ville-' + o.id; } }
  setTimeout(() => location.reload(), DEM ? 0 : 50); return true; };
function commune(o) { if (Array.isArray(o)) o = lieu(o, 'c'); const v0 = enVille(o) || V.find(v => v.id === o.id); if (v0) return Promise.resolve(v0);
  const dos = o.k === 's' ? 's' : 'c', img = dep => { const ck = dos + dep; return CS[ck] || (CS[ck] = imgDep(dos, dep, VQ).then(i => accord(i) ? i : imgDep(dos, dep, '?r=' + Date.now()))
    .then(i => { if (accord(i)) return i; const e = Object.assign(new Error('fichier et en-tête de deux calculs (' + ck + ')'), { maj: 1 }); if (!DEM) recharge(o); throw e; }).catch(e => { delete CS[ck]; throw e; })); };
  // le fichier du « département » connu est demandé tout de suite ; si le lieu a changé de fichier (lieu déplacé à l'étranger, morceau), on lit le bon
  const im0 = o.dep ? img(o.dep) : null; if (im0) im0.catch(() => {});
  return cherche(o.id, o.dep).then(f => { if (!f) throw new Error('lieu inconnu'); return Promise.all([f.dep === o.dep ? im0 : img(f.dep), f]); }).then(([im, f]) => { const v1 = V.find(v => v.id === o.id); if (v1) return v1; const row = f.row;
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, -row); const px = g.getImageData(0, 0, im.width, 1).data, b = k => px[k * 4];
    const NH = D.heures, CC = D.communes.cles, JC = D.communes.jcles, q = { id: o.id }; let p = 0;
    for (const k of CC) { q[k] = Array.from({ length: NH }, (_, h) => DEC[k](b(p + h))); p += NH; }
    D.villes.push(q); if (D.jours) { const np = D.jours.pas.length; for (const k of JC) { if (D.jours[k]) D.jours[k].push(Array.from({ length: np }, (_, h) => DEC[k](b(p + h)))); p += np; } }
    if (D.tend && (D.communes.tcles || []).length) { const nt = D.tend.pas.length; for (const k of D.communes.tcles) { D.tend[k].push(Array.from({ length: nt }, (_, h) => DEC[({ t: 'tt', o: 'tt', s: 'ts', p: 'tq', q: 'tq' })[k]](b(p + h)))); p += nt; } }
    for (const k of D.communes.cles2 || []) { if (DEC2[k]) q[k] = Array.from({ length: NH }, (_, h) => DEC2[k](b(p + h))); p += NH; }
    if (D.jours) { const np = D.jours.pas.length; for (const k of D.communes.jcles2 || []) { if (D.jours[k] && DEC2[k]) { const r = Array.from({ length: np }, (_, h) => DEC2[k](b(p + h))); D.jours[k].push(k === 'z0' || k === 'l7' ? iso3B(D.jours, r) : r); }
      // rp : pluie de chaque pas (collecte récente) ; le cumul tp de la commune, lu plus haut (~1 mm près vers 30 mm), est refait pas à pas (voir DEC2.rp)
      if (k === 'rp' && D.jours.tp && D.jours.tp.length === D.villes.length) { const r = Array.from({ length: np }, (_, h) => DEC2.rp(b(p + h))), t = D.jours.tp[D.jours.tp.length - 1];
        if (t && r.slice(0, -1).every(v => v != null)) { const u = [t[0]]; for (let h = 1; h < np; h++) u.push(u[h - 1] + r[h - 1]); D.jours.tp[D.jours.tp.length - 1] = u; } }
      p += np; } }
    const v = { n: f.n, id: o.id, i: D.villes.length - 1, lo: f.lo, la: f.la, x: (f.lo + 12.6) * 64 / 1440, y: (Y1 - my(f.la)) * 64 / 900, cp: f.dep, com: { k: f.k, n: f.n, id: f.id, dep: f.dep, la: f.la, lo: f.lo, ty: f.ty, z: f.z } }; V.push(v); return v; }); }
const DEJA = () => { try { return JSON.parse(localStorage.getItem('embellie-communes')) || {}; } catch { return {}; } }, retiens = v => { if (!v.com) return; const o = DEJA(); o[v.id] = v.com; try { localStorage.setItem('embellie-communes', JSON.stringify(o)); } catch {} };

/* ---------- vigilance officielle de Météo-France ---------- */
// préposition juste pour un département ou un pays voisin (même règle que outils/feux.py) : « dans le Var », « dans l’Ain », « dans les Landes », « en Isère », « au Luxembourg »
const EN_LE = new Set(['Bas-Rhin', 'Haut-Rhin', 'Calvados', 'Cantal', 'Cher', 'Doubs', 'Finistère', 'Gard', 'Gers', 'Jura', 'Loir-et-Cher', 'Loiret', 'Lot', 'Lot-et-Garonne', 'Morbihan', 'Nord', 'Pas-de-Calais', 'Puy-de-Dôme', 'Rhône', 'Tarn', 'Tarn-et-Garonne', 'Territoire de Belfort', 'Val-de-Marne', "Val-d'Oise", 'Val-d’Oise', 'Var', 'Vaucluse']),
  EN_L = new Set(['Ain', 'Aisne', 'Allier', 'Aube', 'Aude', 'Aveyron', 'Eure', 'Hérault', 'Indre', 'Oise', 'Orne', 'Yonne']),
  EN_LES = new Set(['Alpes-de-Haute-Provence', 'Hautes-Alpes', 'Alpes-Maritimes', 'Ardennes', 'Bouches-du-Rhône', "Côtes-d'Armor", 'Côtes-d’Armor', 'Deux-Sèvres', 'Landes', 'Pyrénées-Atlantiques', 'Hautes-Pyrénées', 'Pyrénées-Orientales', 'Vosges', 'Yvelines', 'Hauts-de-Seine']);
// Belgique, Suisse, Luxembourg : « département » = code pays + province ou canton (BE-WNA, CH-VS, LU), suivi parfois d'un morceau de fichier (CH-BE.2) ;
// sommets français de 1 000 à 1 500 m : département + « .b » (74.b). Noms des provinces et cantons (DEPE) : seo/complements.json, lu avec ces lieux
const PAYSN = { BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg' }, EN_PAYS = { BE: 'en Belgique', CH: 'en Suisse', LU: 'au Luxembourg' };
const depBase = d => String(d || '').split('.')[0], paysDe = d => PAYSN[String(d || '').slice(0, 2)] || null;   // null : France
// « Valais, Suisse », « Hainaut, Belgique », « Luxembourg » ; long : « Canton du Valais », « Province de Namur », « Hainaut »
const depCourt = d => { d = depBase(d); return d === 'LU' || !DEPE[d] ? paysDe(d) : DEPE[d][0] + ', ' + paysDe(d); }, depLong = d => { d = depBase(d); if (!DEPE[d]) return ''; const x = DEPE[d][1].replace(/^(?:dans (?:le |la |les |l’)|en |au )/, ''); return x[0].toUpperCase() + x.slice(1); };
const enDep = n => !n ? '' : EN_LE.has(n) ? 'dans le ' + n : EN_L.has(n) ? 'dans l’' + n : EN_LES.has(n) ? 'dans les ' + n : n === 'Paris' ? 'à Paris' : n === 'Luxembourg' ? 'au Luxembourg' : 'en ' + n;
let VIGI = null; const COUL = ['', 'verte', 'jaune', 'orange', 'rouge'], DEP = c => c.com ? (Array.isArray(c.com) ? c.com[2] : c.com.dep) : c.cp.startsWith('20') ? (+c.cp < 20200 ? '2A' : '2B') : c.cp.slice(0, 2);
const JH = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', hour: 'numeric', hourCycle: 'h23' });
const moment = iso => { const t = Date.parse(iso), p = paris(t), a = paris(Date.now()), dm = paris(Date.now() + 864e5), h = p.h === 0 ? 'minuit' : p.h + NB + 'h'; return p.k === a.k ? h : p.k === dm.k ? 'demain ' + h : p.j + ' ' + h; };
const vigi = c => { if (!VIGI) return null; const now = Date.now(); return (VIGI.dep[DEP(c)] || []).filter(x => Date.parse(x[3]) > now).sort((x, y) => y[1] - x[1] || Date.parse(x[2]) - Date.parse(y[2])); };
const Vigi = ({ c }) => { const L = vigi(c); if (!L || !L.length) return null; const now = Date.now(), dit = x => `${VIGI.noms[x[0]]}, ${Date.parse(x[2]) > now ? 'à partir de ' + moment(x[2]) : 'jusqu’à ' + moment(x[3])}`, m = L[0][1];
  return html`<a class=${'vig c' + m} href="https://vigilance.meteofrance.fr/fr" target="_blank" rel="noopener"><i aria-hidden="true"/><span><strong>Vigilance ${COUL[m]} ${VIGI.noms[L[0][0]]}</strong> ${Date.parse(L[0][2]) > now ? 'à partir de ' + moment(L[0][2]) : 'jusqu’à ' + moment(L[0][3])}${L.slice(1, 3).map(x => html`<span class="v2"> · puis ${COUL[x[1]]} ${VIGI.noms[x[0]]} ${Date.parse(x[2]) > now ? 'à partir de ' + moment(x[2]) : 'jusqu’à ' + moment(x[3])}</span>`)}</span><span class="vs">Détails</span></a>`; };

const AMB = { soleil: 'a-sol', passages: 'a-sol', nuitpassages: 'a-nuit', eclaircies: 'a-sol', nuages: 'a-gris', nuit: 'a-nuit', nuitnuages: 'a-nuit', bruine: 'a-pluie', tresnuageux: 'a-gris', nuittresnuageux: 'a-nuit', pluie1: 'a-pluie', pluie2: 'a-pluie', pluie3: 'a-pluie', neige: 'a-neige', verglas: 'a-pluie', bruinev: 'a-pluie', voile: 'a-sol', nuitvoile: 'a-nuit', brouillard: 'a-gris', brouillardg: 'a-gris' };
/* ---------- accueil d'une ville ---------- */
// flèche du vent : elle pointe là où va le vent
const Fl = ({ a }) => html`<svg class="fl" width="14" height="14" viewBox="0 0 14 14" aria-label=${'vent de ' + CARD[Math.round(a / 45) % 8]} role="img" style=${`transform:rotate(${a + 180}deg)`}><path d="M7 1.5l4 10-4-2.4-4 2.4z" fill="currentColor"/></svg>`;
const JD = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' });
// la ville et l'heure sur une ligne ; le nom ouvre la liste des villes suivies
function Lieu({ c, favs, setCity, suivie, h1 }) { const [o, setO] = useState(false), [, maj] = useState(0), r = useRef();
  useEffect(() => { if (!CI) indexC().then(() => maj(x => x + 1)).catch(() => {}); }, []);
  // altitude du lieu (village pour une commune, point exact pour un sommet) : plus utile ici que la date, qu'on connaît déjà
  const z = zde(c); const L = favs.map(i => V.find(v => v.id === i)).filter(v => v && v !== c);
  useEffect(() => { if (!o) return; const f = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !r.current.contains(e.target)) setO(false); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [o]);
  // h1 : le nom affiché devient le titre de la page (« Météo Grenoble » pour les robots et les lecteurs d'écran, « Météo » masqué à l'écran)
  const bt = html`<button type="button" class="ln" aria-expanded=${o} aria-haspopup="true" onClick=${() => setO(!o)}><strong>${c.n}</strong>${html`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`}</button>`;
  return html`<div class="lieu" ref=${r}>${h1 ? html`<h1 class="ln-h1"><span class="vh">Météo </span>${bt}</h1>` : bt}${z != null && html`<span class="mu">${NBm(Math.round(z))}${NB}m</span>`}
    ${o && html`<div class="pop">${L.length ? html`<p class="pt">Mes villes</p><ul>${L.map(v => html`<li><button type="button" onClick=${() => { setO(false); setCity(v, false, 'mes-villes'); }}><span>${v.n}</span><span class="mu">${fr(serie(v).t[0])}°</span></button></li>`)}</ul>` : html`<p class="pv"><strong>Aucune autre ville suivie pour l’instant.</strong> Cherchez une ville en haut de la page, puis touchez l’étoile <svg width="14" height="14" viewBox="0 0 24 24" aria-label="étoile" role="img" style="vertical-align:-2px"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg> pour la retrouver ici.</p>`}${!suivie && L.length ? html`<p class="pv">Touchez l’étoile pour ajouter ${c.n}.</p>` : ''}</div>`}</div>`; }
/* ---------- en direct : relevés des stations, UV et air, pluie dans l'heure (fichiers facultatifs : absents = rien d'affiché) ---------- */
let OBS = null, PLUS = null, P1H = null; const IXC = {};
let FETES = null, SM = null, LPN = null, LPI = null, PEA = null, VIVE = false;   // VIVE : relevés chargés (avant, on n'affiche pas une température qui va changer)
// limite pluie-neige : celle de la station de ski la plus proche (page Montagne), quand il pleut ou neige et qu'elle est à moins de 1 000 m du lieu
/* limite pluie-neige du lieu (collecte : modèle AROME autour du lieu, rayon ~10 km)
   affichée : 70 % de neige (voir typeP) ; recalée par l’écart mesuré aux stations proches (75 m par degré, 150 m au plus) */
/* limite pluie-neige (lpn.json) : la neige fait 30 % (a) et 80 % (b) de ce qui tombe ; q : part de neige voulue, interpolée entre les deux.
   Affichée (défaut) : 70 % (z70), décision de Raph du 16/12 : « neige dès 1 000 m » doit vouloir dire qu'à 1 000 m il tombe surtout de la neige ;
   q = 0,3 : bas de la pluie et neige mêlées (z30). Avant : 50 %. */
// bulle de la carte (valeur sous le doigt ou la souris) : à droite du point, sinon à gauche, et toujours entière dans le cadre (sur deux lignes si elle est plus large que la carte, sur mobile)
const bulleCarte = (T, x, y, W) => { T.style.maxWidth = (W - 16) + 'px'; T.style.whiteSpace = ''; if (T.scrollWidth > T.clientWidth + 1) T.style.whiteSpace = 'normal'; const wT = T.offsetWidth, hT = T.offsetHeight, g = x + 16 + wT > W - 8 ? x - 16 - wT : x + 16; T.style.transform = `translate(${Math.max(8, Math.min(W - wT - 8, g))}px,${y > hT + 24 ? y - Math.max(40, hT + 12) : y + 18}px)`; };
const lpnT = (la, lo, t, q = .7) => { const L = LPN; if (!L) return null; const h = Math.round((t - L.t) / 36e5); if (h < 0 || h >= L.n) return null;
  const j = Math.round((L.la0 - la) / L.pas), i = Math.round((lo - L.lo0) / L.pas); if (j < 0 || i < 0 || j >= L.nj || i >= L.ni) return null;
  const P = L.nj * L.ni, o = (h * 2) * P + j * L.ni + i, a = L.b[o]; let b = L.b[o + P]; if (a >= 254) return null;
  // relief local trop bas pour voir la neige seule (sommets lissés par le modèle) : écart a → b des cellules voisines (≈ 30 km), 300 m à défaut
  if (b >= 254) { const g = []; for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const jj = j + dj, ii = i + di; if (jj < 0 || ii < 0 || jj >= L.nj || ii >= L.ni) continue; const q = (h * 2) * P + jj * L.ni + ii, x = L.b[q], y = L.b[q + P]; if (x < 254 && y < 254 && y >= x) g.push(y - x); }
    g.sort((x, y) => x - y); b = Math.min(253, a + (g.length >= 3 ? g[g.length >> 1] : 15)); }
  return (a + (q - .3) / .5 * (b - a)) * 20; };
/* neige sous 1 000 m dans la zone b (fractions de la carte) à l'heure x (lpn.json) : au moins 2 cellules de 0,1° */
const neigeBas = (x, b) => { const L = LPN; if (!L) return false; const h = Math.round((ms(x - OFF) - L.t) / 36e5); if (h < 0 || h >= L.n) return false;
  const lo0 = -12.6 + b[0] * 22.5, lo1 = -12.6 + b[2] * 22.5, la = f => (2 * Math.atan(Math.exp((Y1 - f * 14.0625) * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI, la1 = la(b[1]), la0 = la(b[3]);
  const j0 = Math.max(0, Math.floor((L.la0 - la1) / L.pas)), j1 = Math.min(L.nj - 1, Math.ceil((L.la0 - la0) / L.pas)), i0 = Math.max(0, Math.floor((lo0 - L.lo0) / L.pas)), i1 = Math.min(L.ni - 1, Math.ceil((lo1 - L.lo0) / L.pas)), o = h * 2 * L.nj * L.ni; let n = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (L.b[o + j * L.ni + i] < 50 && ++n >= 2) return true; return false; };
const lpnZ = (c, k) => lpnT(c.la, c.lo, ms(k));
/* part de neige d'après AROME-PI (pi/lpn.json, 6 premières heures) : theta'w à l'altitude du village, interpolé entre les surfaces 0 et 1,5 °C ;
   neige sous 0,5 °C, mélange jusqu'à 1,5 °C (voit les inversions, contrairement à la seule température au sol). null hors de sa portée */
const piFr = (c, t) => { const L = LPI; if (!L || Date.now() - L.t > 108e5) return null; const h = Math.round((t - L.t) / 36e5), x = L.h.indexOf(h); if (x < 0) return null;
  const j = Math.round((L.la0 - c.la) / L.pas), i = Math.round((c.lo - L.lo0) / L.pas); if (j < 0 || i < 0 || j >= L.nj || i >= L.ni) return null; const z = zde(c); if (z == null) return null;
  const P = L.nj * L.ni, o = x * 2 * P + j * L.ni + i, a0 = L.b[o] * 25 - 1000, a15 = L.b[o + P] * 25 - 1000; if (a0 <= -1000) return null;
  const tp = 1.5 * (a0 - z) / Math.max(a0 - a15, 50); return cl(1.5 - tp, 0, 1); };
/* limite pluie-neige d'après AROME-PI (6 premières heures), même règle que piFr (neige = 1,5 − θ'w) : altitude où la neige fait q de ce qui tombe
   (défaut 70 % : θ'w = 0,8 °C ; 30 % : 1,2 °C), null hors de sa portée */
const piLim = (c, t, q = .7) => { const L = LPI; if (!L || Date.now() - L.t > 108e5) return null; const h = Math.round((t - L.t) / 36e5), x = L.h.indexOf(h); if (x < 0) return null;
  const j = Math.round((L.la0 - c.la) / L.pas), i = Math.round((c.lo - L.lo0) / L.pas); if (j < 0 || i < 0 || j >= L.nj || i >= L.ni) return null;
  const P = L.nj * L.ni, o = x * 2 * P + j * L.ni + i, a0 = L.b[o] * 25 - 1000, a15 = L.b[o + P] * 25 - 1000; if (a0 <= -1000) return null;
  return Math.max(0, a0 - (1.5 - q) * Math.max(a0 - a15, 50) / 1.5); };
/* risque de pluie (d/pearome.json, ensemble PE-AROME de Météo-France, outils/pearome.py) : probabilité (%) qu'il tombe au moins 1 mm en 3 h ;
   valeur i = fenêtre de 3 h qui finit à t0 + i h. Pour l'heure qui commence à t : fenêtre [t − 1 h, t + 2 h]. Villes de la liste : série horaire ;
   autres lieux : grille de 0,1° toutes les 3 h, interpolée. null si absent ou si le run a plus de 30 h */
const peaP = (c, t) => { const E = PEA; if (!E || !c || Date.now() - E.r > 108e6) return null; const x = (t + 72e5 - E.t) / 36e5; if (x < 0 || x > E.n - 1) return null;
  const sv = !c.com && E.villes && E.villes[c.id]; if (sv) { const v = sv[Math.round(x)]; return v == null ? null : v; }
  if (c.la == null) return null; const y = (E.la0 - c.la) / E.pas, z = (c.lo - E.lo0) / E.pas, j = Math.floor(y), i = Math.floor(z); if (j < 0 || i < 0 || j >= E.nj - 1 || i >= E.ni - 1) return null;
  const u = x / 3, a = Math.min(Math.floor(u), E.gh.length - 2), f = u - a, P = E.nj * E.ni, fy = y - j, fz = z - i;
  const g = h => { const o = h * P + j * E.ni + i, q = [E.b[o], E.b[o + 1], E.b[o + E.ni], E.b[o + E.ni + 1]]; if (q.some(v => v === 255)) return null; return (q[0] * (1 - fz) + q[1] * fz) * (1 - fy) + (q[2] * (1 - fz) + q[3] * fz) * fy; };
  const p0 = g(a), p1 = g(a + 1); return p0 == null || p1 == null ? null : Math.round(p0 * (1 - f) + p1 * f); };
// indice de confiance sur la pluie des 24 prochaines heures : l'ensemble est-il tranché (près de 0 ou de 100 %), et d'accord avec AROME seul ?
const peaConf = (S, k0) => { const ks = []; for (let k = k0; k < Math.min(N, k0 + 24); k++) if (S.pp[k] != null) ks.push(k); if (ks.length < 12) return null;
  const sc = ks.map(k => { const p = S.pp[k], r3 = (S.r[k - 1] || 0) + (S.r[k] || 0) + (S.r[k + 1] || 0); return (r3 >= 1 && p < 30) || (r3 < .3 && p > 70) ? 0 : Math.abs(p - 50) / 50; }), m = moy(sc);
  return m >= .75 ? ['#2FA866', 'fiable'] : m >= .5 ? ['#E9A21C', 'assez fiable'] : ['#D9653B', 'incertaine']; };
/* pluie verglaçante d'après AROME-PI (pi/lpn.json, plan « vg » ajouté après les plans theta'w) : part (0-1) des alentours (~5 km) où elle est possible
   (types de précipitation 3 et 12 là où il tombe quelque chose, sinon thermomètre mouillé < 0 °C sous une couche douce). null hors de sa portée */
const piVg = (c, t) => { const L = LPI; if (!L || !L.vg || Date.now() - L.t > 108e5) return null; const h = Math.round((t - L.t) / 36e5), x = L.h.indexOf(h); if (x < 0) return null;
  const j = Math.round((L.la0 - c.la) / L.pas), i = Math.round((c.lo - L.lo0) / L.pas); if (j < 0 || i < 0 || j >= L.nj || i >= L.ni) return null; const P = L.nj * L.ni, o = (L.h.length * 2 + x) * P + j * L.ni + i;
  return o < L.b.length ? L.b[o] / 255 : null; };
const lpnMG = (c, S, k0) => { if (!MG || !MG.stations || !((S.r[k0] || 0) >= .1)) return null; let b = null, bd = 30;
  for (const s of MG.stations) { const d = dkm(c.la, c.lo, s.la, s.lo); if (d < bd) { bd = d; b = s; } } if (!b || !b.lim) return null;
  const h = cl(Math.round((Date.now() - Date.parse(MG.run)) / 36e5) - 1, 0, b.lim.length - 1), L = Math.round(b.lim[h] / 50) * 50, z = zde(c) ?? b.z[b.z.length - 1];
  if (z == null || Math.abs(L - z) > 1000) return null; return L > z ? `Neige dès ${NBm(L)}${NB}m` : `Neige jusqu’à ${NBm(L)}${NB}m`; };
// limite pluie-neige du lieu à l'instant t (m, arrondie à 100 m), d'après la vraie donnée seulement : AROME-PI (6 premières heures), sinon AROME
// (lpn.json, 48 h). Hors de leur portée, ou pluie partout autour (limite au-dessus du relief) : null. Sert au haut de page (lpn) ET à la frise des
// prochains jours (lim7), pour que les deux disent la même chose à la même heure.
// sh : écart mesuré aux stations proches (75 m par degré, 150 m au plus), entier jusqu'à l'heure qui vient puis effacé en ~5 h, comme le recalage des températures.
// tl : température prévue au lieu ; s'il gèle presque sur place, la neige tombe ici : la limite est forcément plus bas
// (estimation : altitude où l'air passe à +1 °C, 0,65 °C par 100 m). z : altitude du lieu (null si inconnue).
const lpnSh = (S, t) => S.rec && S.rec.o && S.rec.o.m <= 90 ? cl(S.rec.d * 75, -150, 150) * Math.exp(-Math.max(0, t - Date.now() - 36e5) / 18e6) : 0;
// ---------- limite pluie-neige à chaque heure où il tombe quelque chose (17/12) ----------
// Question de Raph : « pourquoi la limite pluie-neige n'apparaît pas toujours quand il y a des précipitations ? » (Tréminis : pluie à 19 h, 0 h, 1 h, 5 h
// et 6 h sans « neige dès »). Trois causes :
// 1) décalage d'une heure : lpn.json range chaque heure à sa FIN (t0 = run + 1 h : l'entrée h est la pluie de run + h à run + h + 1), alors que la pluie
//    affichée à l'heure k (S.r[k]) est celle de ms(k) à ms(k) + 1 h. Lu à ms(k), lpnT donnait la limite de l'heure PRÉCÉDENTE : à 19 h, celle de 18-19 h,
//    sèche (rien autour), donc pas de limite ; en fin de pluie, une limite affichée sur une heure déjà sèche. Corrigé : lpnT lu à t + 1 h (lpnR) ;
// 2) heures où la grille n'a pas de valeur : rien ne tombe dans le rayon de ~10 km (255, pluie très locale), ou la neige n'atteint 30 % sur aucun relief
//    du modèle autour (254 : il pleut jusqu'aux sommets, limite plus haute que le relief) ; 3) au-delà de la portée de lpn.json (~42 h).
// Règle : AROME-PI à l'heure, sinon AROME à l'heure, sinon AROME à l'heure voisine (1 h, puis 2 h ; la plus proche), sinon estimation par l'iso 0 affiché à
// la même heure : iso 0 − 300 m, − 375 m dès 1 mm/h (LNE). Calage sur les données du 16/12 (Isère, 143 heures pluvieuses où AROME donne la limite,
// lue à la bonne heure) : iso 0 − z70 = 313 m en médiane (391 m dès 1 mm/h) ; écart absolu médian de la règle 66 m (iso 0 − 175 m : 137 m ; thermomètre
// mouillé du lieu : 204 m, l'humidité au sol ne dit pas celle de l'iso 0). Toujours au plus LNI sous l'iso 0 (capI), arrondie à 100 m ; affichée même
// au-dessus des sommets voisins (il pleut jusqu'en haute montagne).
const LNE = r => r >= 1 ? 375 : 300;
// ---------- heure voisine : la limite suit l'iso 0 (18/12) ----------
// Vu par Raph le 18/12 (Saint-Pierre-de-Chartreuse, samedi 19, prévision du 17/12 au soir) : iso 0 de 1 700 m (6 h) à 2 250 m (9 h), « Neige dès »
// resté à 1 500-1 600 m, soit 650 m d'écart à 9 h. Cause : à 8 h et 9 h, la carte AROME (lpn.json) n'a pas de limite à l'heure (8-9 h : 254, il pleut
// jusqu'aux sommets du modèle autour ; 9-10 h : 255, rien autour), et le repli prenait telle quelle la limite de 7 h (1 576 m), alors que l'iso 0 du lieu
// avait monté de 500 m entre-temps. Désormais, la valeur d'une heure voisine est déplacée des trois quarts (LNS) de la variation de l'iso 0 du lieu
// entre les deux heures (s) : l'écart iso 0 − limite dépend de l'humidité et de l'intensité, qui changent lentement ; l'iso 0 lu au lieu, à un instant,
// bouge un peu plus que la limite lue sur ~10-20 km de relief pendant l'heure (pente mesurée 0,6 à 1 h, 0,8 à 2 h).
// Essai en aveugle sur les heures où AROME donne la limite, cachée puis prédite depuis l'heure voisine (38, 73, 74, prévision du 17/12 15 h,
// outils/lpn_ecart_mesure.js et lpn_ecart_analyse.py) : à 1 h, écart absolu médian 72 m telle quelle -> 47 m (124 -> 57 m quand l'iso 0 bouge d'au
// moins 150 m) ; à 2 h, 132 -> 80 m (228 -> 89 m) ; la moitié fait 50 et 92 m, la variation entière 56 et 80 m, l'estimation iso 0 − 300 / 375 m 164 m.
// Heure codée 254 (pluie jusqu'aux sommets autour) : la limite est au-dessus du relief, donc jamais plus bas que celle de l'heure voisine (s >= 0).
// lpnC : code brut de la carte AROME (premier plan, z30) pour la pluie qui commence à t − 1 h (comme lpnT) : 0-253 valeur, 254, 255, null hors portée
const lpnC = (la, lo, t) => { const L = LPN; if (!L) return null; const h = Math.round((t - L.t) / 36e5); if (h < 0 || h >= L.n) return null;
  const j = Math.round((L.la0 - la) / L.pas), i = Math.round((lo - L.lo0) / L.pas); if (j < 0 || i < 0 || j >= L.nj || i >= L.ni) return null; return L.b[(h * 2) * L.nj * L.ni + j * L.ni + i]; };
// valeur d'AROME-PI ou d'AROME (m, neige à q) pour la pluie qui commence à t ; d : heures d'écart (0 : la même heure) ; s : déplacement appliqué
// (LNS x (iso 0 de l'heure − iso 0 de l'heure voisine), 0 à la même heure ou sans iso 0) ; null si aucune à ±2 h
const LNS = .75, lpnR = (c, S, t, q = .7) => { const p = piLim(c, t, q); if (p != null) return { v: p, d: 0, pi: 1, s: 0 };
  for (const d of [0, 1, -1, 2, -2]) { const v = lpnT(c.la, c.lo, t + (1 + d) * 36e5, q); if (v == null) continue; let s = 0;
    if (d) { const i0 = isoT(c, S, t), i1 = isoT(c, S, t + d * 36e5); if (i0 != null && i1 != null && isFinite(i0) && isFinite(i1)) s = LNS * (i0 - i1); if (lpnC(c.la, c.lo, t + 36e5) === 254) s = Math.max(0, s); }
    return { v: v + lpnSh(S, t) + s, d, s }; } return null; };
// iso : iso 0 affiché à la même heure (isoT) ; o : { r: pluie (mm/h), h: humidité (%) } ; la limite reste entre GXI et LNI sous l'iso 0 (basI, capI)
// Arrondie à 100 m sans repasser sous le plancher (rndI). Le plancher ne joue jamais quand il gèle presque sur place (basI), seul cas où la règle
// « il gèle presque sur place » ci-dessous abaisse la limite.
const lpnK = (c, S, t, tl, z, iso, o) => { const R = lpnR(c, S, t), v0 = R ? R.v : isoOk(iso, tl, z) ? iso - LNE(o && o.r) : null; if (v0 == null) return null;
  const f = basI(-Infinity, iso, tl, z, o), v = Math.max(v0, f), vz = capI(gelS(v, z, tl), iso, tl, z);
  return Math.max(0, rndI(vz, f, 100)); };
// ---------- limite pluie-neige toujours sous l'iso 0 (17/12) ----------
// Bug vu par Raph le 17/12 (lieu de montagne) : « Neige dès 1 700 m » à 19 h et 20 h sous un iso 0 de 1 650 m. Cause : les deux ne sont pas calculés de la
// même façon. L'iso 0 est lu dans la colonne d'air au lieu (AROME, niveaux de pression ; sinon le mélange de modèles toutes les 3 h), la limite vient de
// la part de neige d'AROME rapportée au relief du modèle dans un rayon de ~10 km (lpn.py), recalée par les stations proches, et au-delà de 48 h du
// profil d'IFS seul (l7) quand l'iso 0 est celui du mélange. Les écarts de méthode, de lieu et de source la placent parfois au niveau de l'iso 0 ou
// au-dessus (puis l'arrondi à 100 m contre 50 m fait le reste).
// Règle physique : à 70 % de neige, le thermomètre mouillé vaut 0,8 °C (règle de piFr) ; même par air saturé (thermomètre mouillé = température),
// l'air se réchauffe vers le bas d'environ 5,5 °C par km (adiabatique humide) : 0,8 °C est atteint ~145 m sous le 0 °C. Par air plus sec, la neige
// descend plus bas encore. Donc : limite affichée au plus à LNI = 150 m sous l'iso 0 affiché à la même heure, partout où les deux se lisent
// (Heure par heure, haut de page, frise et phrases des jours, détail d'un créneau, pages Montagne), et aussi dans le choix pluie / mêlée / neige (lpnB, tyM).
// Iso 0 « incertain » (il fait au moins 1 °C au lieu mais l'iso 0 serait sous le lieu : modèles en désaccord, voir iso7) : on n'y touche pas.
const LNI = 150, isoOk = (iso, t, z) => iso != null && isFinite(iso) && !(t != null && t >= 1 && (iso < 50 || (z != null && iso < z - 200)));
const capI = (v, iso, t, z) => v == null || !isoOk(iso, t, z) ? v : Math.min(v, iso - LNI);
// ---------- plancher : limite au plus GXI sous l'iso 0 (18/12) ----------
// Écart physique iso 0 − limite (70 % de neige) : ~150 m par air saturé (voir LNI), 200 à 400 m le plus souvent, jusqu'à 500-600 m par forte pluie
// (la fonte refroidit l'air) ou par air sec (évaporation). Mesuré aux heures où AROME donne lui-même la limite (38, 73, 74, prévision du 17/12 15 h,
// 3 391 heures, iso 0 au début de l'heure) : médiane 160 m ; humidité >= 70 % et pluie < 4 mm/h : 95 % sous 388 m, 99 % sous 532 m ; air plus sec
// ou pluie forte : 95 % sous 613 m (médiane 520 m dès 5 mm/h, 276 m sous 60 % d'humidité). Au-delà, ce sont des écarts de lieu (limite lue sur le
// relief du modèle à ~10-20 km, iso 0 au lieu) ou d'heure, pas de la physique. Donc limite au moins iso 0 − 500 m, − 600 m dès 4 mm/h ou sous 70 %
// d'humidité (o : { r: pluie mm/h, h: humidité % }, sans o : 600 m). Pas quand il fait 1 °C ou moins au lieu (air froid en bas, inversion : la neige
// peut tomber bien plus bas que l'iso 0 du haut ; règle « il gèle presque sur place » de lpnK), ni avec un iso 0 incertain (isoOk).
// ---------- air froid au sol : une seule règle pour la limite affichée ET le type pluie / mêlée / neige (18/12) ----------
// Vu par Raph le 18/12 (Saint-Pierre-de-Chartreuse, mardi 22) : « Neige dès 800 m » sous le village (891 m) mais créneau « pluie et neige mêlées » en mm ;
// 0,9 cm de neige au village avec l'iso 0 à 1 600 m. Causes : 1) la règle « il gèle presque sur place » (limite abaissée à l'altitude où l'air passe
// à +1 °C) n'agissait que sur le chiffre affiché, pas sur la bande qui décide du type (tyM, lpnB) ; 2) le garde-fou « thermomètre mouillé <= 0 °C :
// neige » passait avant la limite (et la formule de Stull sous-estime d'environ 0,3 °C le thermomètre mouillé près de 0 °C : -0,2 °C pour 1 °C et 87 %,
// +0,2 °C en vrai) ; 3) dès 1 °C au lieu, plus de plancher sous l'iso 0 (neige 700 m sous l'iso 0).
// Règle : « air froid au sol » (inversion, cuvette froide) = 0,5 °C ou moins au lieu (TFS). Alors seulement la limite peut descendre à plus de
// GXI sous l'iso 0, et la règle « il gèle presque sur place » l'abaisse (gelS). Entre 0,5 et 1 °C, le lieu est au point 50/50 de la règle du thermomètre
// mouillé : c'est la colonne d'air (iso 0, profil du modèle) qui tranche, plancher compris.
const TFS = .5, froidS = t => t != null && t <= TFS;
const gelS = (v, z, t) => v == null || z == null || !froidS(t) ? v : Math.min(v, z + (t - 1) / .0065);
const GXI = o => o && !(o.r >= 4) && !(o.h != null && o.h < 70) ? 500 : 600;
const basI = (v, iso, t, z, o) => v == null || !isoOk(iso, t, z) || froidS(t) ? v : Math.max(v, iso - GXI(o));
// arrondi au pas p (m) qui ne repasse jamais sous le plancher f (iso 0 − GXI, -Infinity sans plancher : voir basI) : l'écart affiché (iso 0 à 50 m près)
// ne dépasse alors jamais GXI ; f = basI(-Infinity, …) donne le plancher seul
const rndI = (v, f, p) => Math.max(Math.round(v / p) * p, Math.ceil(f / p) * p);
// iso 0 du lieu à l'instant t (ms) : celui d'AROME à l'heure (S.z0), sinon interpolé entre les pas du mélange de modèles (comme Heure par heure)
const melI = (c, t, cle) => { const J = D.jours, A = J && J[cle] && J[cle][c.i]; if (!A) return null; const x = (t - Date.parse(J.run)) / 36e5, P = J.pas;
  for (let i = 0; i < P.length - 1; i++) if (P[i] <= x && x <= P[i + 1] && A[i] != null && A[i + 1] != null) return A[i] + (A[i + 1] - A[i]) * (x - P[i]) / (P[i + 1] - P[i]);
  return null; };
const isoT = (c, S, t) => { const k = Math.round((t - ms(0)) / 36e5); return S && S.z0 && k >= 0 && S.z0[k] != null ? S.z0[k] : melI(c, t, 'z0'); };
// bande pluie-neige brute du lieu (m, sans arrondi ni correction « il gèle sur place ») pour typeP : hi = neige à 70 % (altitude affichée), lo = 30 %
// (bas de la pluie et neige mêlées). AROME-PI, sinon AROME (z30 et z70 de lpn.json), null hors de leur portée
// iso, tl, z : iso 0 de la même heure, température et altitude du lieu ; la bande entière descend pour rester au moins LNI sous l'iso 0 (capI),
// et monte pour rester au plus GXI dessous (basI ; o : { r, h } comme lpnK) ; à l'heure voisine, déplacée comme l'iso 0 (R.s, voir lpnR)
// (données d'AROME seulement, même heure ou voisine comme lpnK : sans elles, le type vient de la part de neige d'AROME au lieu ou du thermomètre mouillé)
const lpnB = (c, S, t, iso, tl, z, o) => { const R = lpnR(c, S, t); if (!R) return null; let B;
  if (R.pi) B = { lo: piLim(c, t, .3), hi: R.v }; else { const lo = lpnT(c.la, c.lo, t + (1 + R.d) * 36e5, .3); B = { lo: lo == null ? R.v - PNB : lo + lpnSh(S, t) + (R.s || 0), hi: R.v }; }
  return bandeF(B, iso, tl, z, o); };
// bande finale : plancher (basI), « il gèle presque sur place » (gelS, air froid au sol seulement), plafond (capI) ; la bande entière se déplace.
// Mêmes corrections, dans le même ordre, que le chiffre affiché (lpnK, lim7) : le type et la limite ne peuvent plus se contredire.
const bandeF = (B, iso, tl, z, o) => { const u = basI(B.hi, iso, tl, z, o) - B.hi; if (u > 0) B = { lo: B.lo + u, hi: B.hi + u };
  const g = gelS(B.hi, z, tl); if (g < B.hi) B = { lo: B.lo - (B.hi - g), hi: g };
  const d = B.hi - capI(B.hi, iso, tl, z); return d > 0 ? { lo: B.lo - d, hi: B.hi - d } : B; };
const lpn = (c, S, k0) => { if (!((S.r[k0] || 0) >= .1)) return null;  // seulement quand il tombe quelque chose maintenant
  if (piLim(c, ms(k0)) == null && !LPN) return lpnMG(c, S, k0); const z = zde(c), z30 = lpnK(c, S, ms(k0), S.tt[k0], z, isoT(c, S, ms(k0)), { r: S.r[k0], h: S.h[k0] });   // (nom ancien : c'est l'altitude de la neige à 70 %, voir typeP)
  if (z == null || z30 == null || Math.abs(z30 - z) > 1000) return null; const m = `${NBm(z30)}${NB}m`;   // on n'affiche que l'altitude où il tombe surtout de la neige (70 %, voir typeP)
  return z >= z30 ? (z30 <= 100 ? 'Neige jusqu’en plaine' : `Neige jusqu’à ${m}`) : `Neige dès ${m}`; };
// données déjà demandées par index.html (window.EMB_PRE, en même temps que les scripts) : reprises une seule fois, sinon lues normalement
let CH0 = null;   // première lecture des données en direct (demarre), reprise par App
// base64 -> octets : boucle simple, environ 40 fois plus rapide que Uint8Array.from(atob(s), x => x.charCodeAt(0)) (même résultat) ; lpn.json (1,9 Mo) en ~5 ms au lieu de ~200 ms
const b64u = s => { const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i); return u; };
const preF = (f, o) => { const P = window.EMB_PRE, q = P && P[f]; if (!q) return fetch(f, o); delete P[f]; return q.then(r => r || fetch(f, o), () => fetch(f, o)); };
// l'image satellite (sat.webp) est demandée dès que sat.json est lu, sans attendre les autres fichiers
const charge = () => { let satP; return Promise.all(['d/obs', 'd/plus', 'd/pluie1h', 'fetes', 'd/stmod', 'd/lpn', 'd/sat', 'd/pi/lpn', 'd/pearome'].map(f => preF(`${f}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(j => { if (f === 'd/sat') satP = satCharge(j); return j; }))).then(([o, p, q, fe, sm, lp, st, lpi, pea]) => { try { PEA = pea && pea.v === 1 && pea.m ? { ...pea, t: Date.parse(pea.t0), r: Date.parse(pea.run), b: b64u(pea.m) } : null; } catch { PEA = null; } try { LPI = lpi && lpi.m && Array.isArray(lpi.h) ? { ...lpi, t: Date.parse(lpi.t0), b: b64u(lpi.m) } : null; } catch { LPI = null; } SM = sm && Array.isArray(sm.s) ? sm : null; try { LPN = lp && lp.m ? { ...lp, t: Date.parse(lp.t0), b: b64u(lp.m) } : null; } catch { LPN = null; } FETES = fe && typeof fe === 'object' && !Array.isArray(fe) ? fe : FETES; if (!MG) fetch('d/montagne.json').then(r => r.ok ? r.json() : null).then(m => { if (m && !MG) MG = m; }).catch(() => {});
  OBS = o && Array.isArray(o.s) ? o : null; for (const id in CACHE) delete CACHE[id]; PLUS = p && Array.isArray(p.p) ? p : null; P1H = null;
  if (q && q.b64) { try { const s = atob(q.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); q.u = u; P1H = q; } catch {} } SATJ = st && st.t ? st : null; return satP; }); };
/* nuages observés par satellite (d/sat.json + sat.webp, EUMETSAT) : grille équirectangulaire, R = nuages (toutes couches), G = nuages bas (sommet < 2 500 m), B = 255 si valide
   correction : heure en cours = observé, puis poids exp(−dt / 2 h) jusqu'à +6 h, divisé par 2 la nuit ; rien si l’image a plus de 60 min (le masque nuageux arrive 5 à 17 min après son heure) ;
   si sat.json donne t_estime (nuages avancés jusqu'à l'heure du radar), l'âge se compte depuis t_estime, sinon depuis t ; les heures de pluie prévue ne sont pas touchées */
let SATG = null, SATJ = null;   // SATJ : sat.json (sa liste « nuages » sert au mode Observé de la carte)
// nuages observés utilisables : sat.json de moins de 60 min avec une liste « nuages »
const nobsOk = () => !!(SATJ && Array.isArray(SATJ.nuages) && SATJ.nuages.length && Date.now() - Date.parse(SATJ.t) < 36e5);
const satCharge = j => { if (!j || !j.t || !j.img || !Array.isArray(j.bbox) || j.bbox.length !== 4) { if (!j) SATG = null; return; } const cle = j.t + '|' + (j.t_estime || ''); if (SATG && SATG.cle === cle) return;
  return Promise.race([preF('d/' + j.img + '?v=' + (j.t_estime || j.t).replace(/\W/g, '')).then(r => r.ok ? r.blob() : Promise.reject(r.status)).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(b => {
    const cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0);
    const d = g.getImageData(0, 0, b.width, b.height).data; let gok = false; for (let o = 0; o < d.length && !gok; o += 4) gok = d[o + 2] >= 128 && d[o + 1] > 0;   // canal G vide partout : nuages bas inconnus
    SATG = { cle, t: Date.parse(j.t_estime) || Date.parse(j.t), t0: Date.parse(j.t), bb: j.bbox.map(Number), w: b.width, h: b.height, d, gok }; b.close && b.close(); for (const id in CACHE) delete CACHE[id]; }), new Promise(r => setTimeout(r, 8000))]).catch(() => {}); };
// nuages au point : moyenne des pixels valides sur 3 × 3 (≈ 6 km) ; r = toutes couches, b = bas (0-1)
const satAt = (la, lo) => { const S = SATG; if (!S) return null; const [x0, y0, x1, y1] = S.bb, i = Math.round((lo - x0) / (x1 - x0) * S.w - .5), j = Math.round((y1 - la) / (y1 - y0) * S.h - .5); let n = 0, r = 0, b = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= S.w || y >= S.h) continue; const o = (y * S.w + x) * 4; if (S.d[o + 2] < 128) continue; n++; r += S.d[o]; b += S.d[o + 1]; }
  return n >= 5 ? { r: r / n / 255, b: b / n / 255 } : null; };
const satCorr = (c, s) => { const S = SATG; if (!S) return null; const now = Date.now(), ag = now - S.t; if (!(ag < 36e5 && ag > -6e5)) return null; const o = satAt(c.la, c.lo); if (!o) return null;
  // nébulosité observée, dans la même échelle que la prévision (les voiles d'altitude y comptent moins) : bas + 80 % des autres nuages
  // nuages bas inconnus (canal G vide) : 85 % des nuages vus, et on ne touche pas aux nuages bas de la prévision
  const bas = S.gok ? Math.min(o.b, o.r) : null, co = bas == null ? cl(.85 * o.r, 0, 1) : cl(bas + .8 * (Math.max(o.r, bas) - bas), 0, 1), h0 = cl(Math.round((now - ms(0)) / 36e5), 0, N - 1);
  for (let k = h0; k <= Math.min(N - 1, h0 + 6); k++) { if ((s.r[k] || 0) >= .1) continue;   // pluie prévue : on n'y touche pas
    // la nuit, le satellite rate une bonne partie des nuages bas (vérifié contre la nébulosité des stations) : il peut alors ajouter des nuages, jamais en retirer
    // de jour, l'observation prime sur la prévision (la Chartreuse « claire » du 13/12 au matin venait d'un bug de traitement, corrigé) ; la nuit, le satellite rate des nuages bas : il peut seulement en ajouter
    const jr = jour(c, ms(k)), p = Math.exp(-(k - h0) / 2) * (jr ? 1 : .5), pr = jr ? p : 0; s.c[k] += (co - s.c[k]) * (co > s.c[k] ? p : pr); if (bas != null) s.cl[k] += (bas * 100 - s.cl[k]) * (bas * 100 > s.cl[k] ? p : pr); }
  return { t: S.t, c: co, b: bas }; };
const DEMO = !(window.DATA_BASE || /github\.io$/.test(location.hostname)), MAINT = (src, d) => DEMO && src ? Date.parse(src) + d : Date.now();
const dkm = (a1, o1, a2, o2) => Math.hypot((o2 - o1) * Math.cos((a1 + a2) * Math.PI / 360), a2 - a1) * 111.2;
// commune la plus proche (pop mini, distance maxi en km) ; CI doit être chargé
const proche = (la, lo, pm = 0, dmax = 30, f) => { let b = null, bd = dmax; for (const x of CI || []) { if (x.k !== 'c' || (x.pop || 0) < pm || (f && !f(x))) continue; const d = dkm(la, lo, x.la, x.lo); if (d < bd) { bd = d; b = x; } } return b; };
/* altitude des grandes villes (V) : mêmes valeurs que communes.json, connues d'emblée. Sans elles, tant que communes.json (1,8 Mo) n'était pas arrivé, le premier calcul
   (station de mesure retenue, recalage par les relevés, brouillard observé, neige) se faisait sans altitude et restait en mémoire jusqu'au rafraîchissement suivant ; et le badge d'altitude arrivait plusieurs secondes après le reste.
   Une fois communes.json lu, c'est lui qui fait foi (La Rochelle et Cherbourg n'y ont pas d'altitude : rien, comme avant) */
const ZV = {nantes: 17, paris: 44, lyon: 186, brest: 60, marseille: 6, rennes: 44, lille: 30, strasbourg: 143, dijon: 248, limoges: 265, bordeaux: 13, toulouse: 155, nice: 14, ajaccio: 8, angers: 48, tours: 55, 'le-mans': 77, caen: 16, rouen: 23, 'le-havre': 10, amiens: 35, reims: 91, metz: 189, nancy: 205, mulhouse: 240, besancon: 251, orleans: 116, bourges: 160, poitiers: 121, 'clermont-ferrand': 411, 'saint-etienne': 521, grenoble: 217, chambery: 281, annecy: 451, valence: 135, avignon: 31, nimes: 55, montpellier: 13, perpignan: 41, toulon: 7, pau: 214, biarritz: 21, vannes: 27, quimper: 15, 'saint-malo': 10, 'saint-nazaire': 13, bastia: 13};
const zde = c => c.com && c.com.z != null ? c.com.z : CI ? (CI.find(x => x.k === 'c' && x.s === slug(c.n) && x.dep === DEP(c)) || {}).z ?? null : c.com ? null : ZV[c.id] ?? null;
// noms de stations Météo-France souvent en capitales : « NANTES-BOUGUENAIS » → « Nantes-Bouguenais »
const lieuSt = s => { const m = /^(.+) \(((?:Col|Pic|Mont|Puy|Lac|Pointe|Plateau|Aiguille)\b[^)]*)\)$/i.exec(s); return m ? m[2].replace(/-/g, ' ').replace(/\b(De|Du|Des|La|Le|Les)\b/g, w => w.toLowerCase()) : s; };
const joli = s => /[a-zà-ÿ]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s\-'’])([a-zà-ÿ])/g, (m, p, l) => p + l.toUpperCase()).replace(/([\s\-])(De|Du|Des|La|Le|Les|Sur|Sous|En|Et|Aux|Au)(?=[\s\-])/g, (m, p, w) => p + w.toLowerCase()).replace(/\bSt(e?)(?=[\s\-])/g, (m, e) => e ? 'Sainte' : 'Saint');
// brouillard mesuré : station à moins de 10 km (dénivelé < 150 m si l'altitude est connue) qui voit à moins de 1 000 m, relevé de moins de 90 min
const brObs = c => { if (!OBS) return null; const z = zde(c), now = MAINT(OBS.t, 6e5); let b = null, bd = 10;
  for (const s of OBS.s) { if (!s || s[6] == null || s[1] == null) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d >= bd) continue; if (z != null && s[3] != null && Math.abs(s[3] - z) >= 150) continue; const ag = now - Date.parse(s[5]); if (!(ag > -6e5 && ag < 54e5)) continue; b = s; bd = d; }
  return b && b[6] < 1000 ? { n: b[0], vv: b[6], d: bd, t: b[5] } : null; };
// brouillard d'après l'humidité, là où aucune station proche ne mesure la visibilité (Grenoble : ni Grenoble-CEA ni Le Versoud ne la mesurent) :
// station à moins de 10 km (dénivelé < 150 m) à 99 % d'humidité ou plus, vent <= 2 m/s (7 km/h), relevé de moins de 90 min,
// ET soit du brouillard mesuré dans la région (une station de visibilité à moins de 60 km, dénivelé < 150 m, sous 1 000 m),
// soit de l'air sec plus haut (une station au moins 300 m au-dessus, à moins de 50 km, à 90 % d'humidité ou moins : mer de nuages, soleil au-dessus).
// Vérifié sur les relevés horaires du 5 au 14/12 (137 stations qui mesurent humidité et visibilité, chacune prise comme un lieu sans visibilité à moins de 10 km) :
// air saturé et calme seul -> brouillard 40 % des fois (vv < 5 km : 70 %) ; avec du brouillard mesuré à 10-60 km -> 59 % (vv < 2 km : 71 %, < 5 km : 85 %).
// Là où AROME ne donne pas de brouillard (seul cas où la règle change l'affichage, 8-13/12, peu de cas : 32) : 19 % (comme la règle du modèle, 22 %), vv < 5 km : 34 %.
// Air saturé et calme sous de l'air sec (5-14/12) : 62 % de brouillard (206 cas, 23 stations), contre 38 % quand l'air est saturé aussi plus haut.
// Là où AROME ne donne pas de brouillard, 8-13/12 : brouillard mesuré dans la région 6 fois sur 32, air sec au-dessus 5 fois sur 14 (36 %).
// Pour 10 heures de vrai brouillard : la règle du modèle en montre 5,3 (et 18,8 fausses) ; ces deux ajouts : + 0,2 vraies et + 0,8 fausses.
// Le 14/12 vers 9 h : Grenoble (cuvette sous 1 300 m saturée, Chamrousse 1 730 m à 87 %) et Saint-Pierre-de-Chartreuse (relevé de Raph : brouillard, soleil juste au-dessus).
// Le 14/12 vers 10 h (humidité de 9 h) : 53 communes de 5 000 habitants ou plus en plus des 19 où la visibilité mesurée voit du brouillard (30 par le brouillard
// régional : cuvette grenobloise, Voironnais, Beaujolais, Loire ; 23 par l'air sec au-dessus : Roanne, Issoire, Chamonix, Maurienne, nord de Montpellier…).
// Une station de visibilité à moins de 10 km qui voit à 1 000 m ou plus l'emporte (pas de brouillard d'après l'humidité).
// Relevés : 8e valeur = humidité (%), 9e = vent moyen (m/s), si la station les mesure (outils/obs_frais.py, outils/obs_export.py).
const brHum = (c, hm) => { if (!OBS) return null; const z = zde(c), now = MAINT(OBS.t, 6e5), frais = s => { const ag = now - Date.parse(s[5]); return ag > -6e5 && ag < 54e5; }, dz = (s, zr) => zr == null || s[3] == null || Math.abs(s[3] - zr) < 150;
  let h = null, hd = 10;
  for (const s of OBS.s) { if (!s || s[1] == null) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d >= 10 || !dz(s, z) || !frais(s)) continue;
    if (s[6] != null) return null;   // visibilité mesurée tout près : brObs décide seul
    if (s[7] != null && s[8] != null && d < hd) { h = s; hd = d; } }
  if (!h || !(h[7] >= 99 && h[8] <= 2)) return null; const zr = z ?? h[3];
  // Nuit claire, pas brouillard (vaut pour les deux branches ci-dessous) : de nuit, si les stations au même niveau (± 150 m, à moins de 25 km) qui mesurent
  // l'humidité sont toutes sous 93 % et qu'une station au même niveau est au moins 2 °C plus douce que la station saturée, l'air saturé vient du refroidissement
  // propre au lieu (rosée, givre d'une nuit claire). Sous un vrai brouillard ou une nappe, le fond de vallée est homogène : voisins saturés aussi, mêmes températures.
  // Le 14/12 à 22 h 50, Grenoble (faux brouillard signalé par Raph) : Grenoble-CEA à 100 %, 3,2 °C, mais Coublevie (300 m) à 87 % et Tencin (233 m) à 6,3 °C.
  // Le matin (vrai brouillard, 7 h à 11 h) : Coublevie entre 97 et 100 %, écart de 1 °C au plus : gardé. Relevés horaires du 5 au 14/12 (727 cas où cette règle
  // donnait du brouillard, 405 vrais) : retire 4 faux, aucun vrai (là où AROME ne voit pas de brouillard, 10-14/12 : 4 des 61 faux, 0 des 29 vrais).
  // Pistes écartées parce qu'elles perdaient de vrais brouillards : visibilité lointaine dans la région (Saint-Geoirs voyait à 35-56 km pendant le brouillard
  // du matin à Grenoble : 11 des 29 vrais perdus), air très sec au-dessus ou AROME sec (Chambéry le 14/12 à 18 h : brouillard à 130 m sous un air à 26 %,
  // AROME à 77 %), écart de température seul (Marignane, Salon, Le Luc : brouillards locaux avec un voisin plus doux mais lui aussi saturé, 96 % ou plus).
  // Même garde-fou quand aucune voisine au même niveau ne mesure l'humidité (n = 0, ex. Saint-Pierre-de-Chartreuse) : il suffit d'une station au même niveau
  // à moins de 15 km au moins 2 °C plus douce. Le 15/12 à 7 h 24 (faux brouillard givrant signalé par Raph, ciel clair) : Saint-Pierre-les-Égaux (950 m) à 100 %
  // et -1,1 °C, Petites-Roches (990 m, 7 km) à 1,5 °C ; le 14/12 de 4 h à 8 h (nappe probable, Col de Porte saturé) l'écart restait entre 1,0 et 1,7 °C : gardé par ce garde-fou.
  // Relevés horaires du 5 au 15/12 : ne change aucun cas des stations de visibilité (elles ont presque toutes une voisine qui mesure l'humidité).
  const nuit = !jour(c, now), mat = paris(Math.floor(now / 36e5) * 36e5).h < 12;
  if (nuit && h[4] != null && zr != null) { let n = 0, um = 0, tm = -99, tp = -99;
    for (const s of OBS.s) { if (!s || s === h || s[1] == null || s[3] == null || Math.abs(s[3] - zr) >= 150 || !frais(s)) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d >= 25) continue;
      if (s[7] != null) { n++; um = Math.max(um, s[7]); } if (s[4] != null) { tm = Math.max(tm, s[4]); if (d < 15) tp = Math.max(tp, s[4]); } }
    if (n && um < 93 && tm - h[4] >= 2) return null;
    if (!n && tp - h[4] >= 2) return null; }
  // Brouillard mesuré dans la région : à moins de 60 km, mais 40 km de minuit à midi. Le brouillard du matin naît sur place (refroidissement de la nuit) et
  // reste très local : une station dans le brouillard à 40-60 km ne dit presque rien. Le 15/12 à 7 h 24, Grenoble (ciel clair) prenait le brouillard de
  // Chambéry-Aix (52 km) alors que Saint-Geoirs (39 km, saturée aussi) voyait à 8 km. Stations de visibilité, 5-15/12, de minuit à midi : 62 faux retirés, 15 vrais perdus (de 3 h à 11 h : 51 et 8).
  for (const s of OBS.s) { if (!s || s[6] == null || !(s[6] < 1000) || s[1] == null || !frais(s) || !dz(s, zr)) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d < (mat ? 40 : 60)) return { n: h[0], u: h[7], ff: h[8], d: hd, t: h[5], r: s[0], vv: s[6], dr: d }; }
  // ou « mer de nuages » vue par les stations : air sec (90 % ou moins) dans une station au moins 300 m plus haut à moins de 50 km (inversion : nappe sous un ciel clair)
  // Une mer de nuages remplit les vallées par le bas : si une station au moins 150 m plus bas, à moins de 25 km, a un air franchement sec (moins de 85 %),
  // la nappe ne monte pas jusqu'ici ; l'air saturé du lieu vient alors de son propre refroidissement (rosée, givre d'une nuit claire), pas d'un brouillard.
  // Le 14/12 à 19 h 50 : Saint-Pierre-de-Chartreuse (station à 950 m : 100 %, vent nul) n'avait pas de brouillard (relevé de Raph) ; Coublevie (300 m) à 76 %.
  // Le matin (vrai brouillard, soleil vers 1 000 m) : Coublevie, Grenoble-CEA et Montmélian entre 90 et 100 %, la règle garde le brouillard.
  // Ne change rien là où il n'y a pas de station plus bas (plaines, fonds de vallée : Grenoble, Chambéry…) ni au brouillard mesuré dans la région (ci-dessus).
  if (zr != null) for (const s of OBS.s) { if (!s || s[7] == null || s[3] == null || s[3] > zr - 150 || !(s[7] < 85) || s[1] == null || !frais(s)) continue; if (dkm(c.la, c.lo, s[1], s[2]) < 25) return null; }
  // De minuit au lever du soleil, « air saturé en bas, sec au-dessus » est aussi la signature d'une nuit claire (air refroidi au ras du sol) : la mer de nuages
  // n'est retenue que si AROME est lui-même presque saturé ici (hm : humidité du modèle à l'heure en cours, >= 95 %). Le 15/12 à 7 h 24, Grenoble et
  // Saint-Pierre-de-Chartreuse (ciel clair, AROME à 88-89 %) passaient par ici (Chamrousse 1 730 m à 58 %, Petites-Roches 1 756 m à 64 %).
  // Le soir, la règle reste telle quelle (mer de nuages du soir : 16 vraies sur 19 là où AROME ne voit pas de brouillard).
  // Vérifié avec les deux changements ci-dessus (relevés horaires du 5 au 15/12, 141 stations de visibilité prises chacune comme un lieu sans visibilité
  // à moins de 10 km, AROME 0,025° aux stations), là où AROME ne voit pas de brouillard (seuls cas où brHum change l'affichage) :
  // brouillards affichés de 4 h à 9 h : 35 vrais et 69 faux -> 25 vrais et 20 faux (faux à 5 km de visibilité ou plus : 30 -> 4) ;
  // nuit : 96 vrais, 66 faux -> 84, 45 ; jour : 68, 55 -> 63, 44 ; en tout 199 vrais et 190 faux -> 172 vrais et 109 faux.
  // Pistes écartées : AROME sous 95 % pour les deux branches la nuit (perd plus de vrais qu'il ne retire de faux), plus de mer de nuages de minuit au lever
  // (11 vrais de plus perdus pour 12 faux retirés, surtout des brumes), écart de température entre stations au même niveau (ne sépare pas : Le Luc, Marignane).
  if (zr != null && nuit && mat && hm != null && hm < 95) return null;
  if (zr != null) for (const s of OBS.s) { if (!s || s[7] == null || s[3] == null || s[3] < zr + 300 || !(s[7] <= 90) || s[1] == null || !frais(s)) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d < 50) return { n: h[0], u: h[7], ff: h[8], d: hd, t: h[5], r: s[0], ur: s[7], zr: s[3], dr: d, mer: 1 }; }
  return null; };
// « sur place » en montagne (lieu au-dessus de 800 m) : 3 km au plus (17/12, Raph, après le mail d'un visiteur : Lans-en-Vercors affichait Villard-de-Lans, à 6 km,
// alors que le Vercors a plein de microclimats) ; ailleurs 6-7 km comme avant
const SPKM = z => z != null && z > 800 ? 3 : 6;
const releve = c => { if (!OBS) return null; const z = zde(c), now = MAINT(OBS.t, 6e5), dz = z != null && z > 800 ? 150 : 250; let b = null, bd = z != null && z > 800 ? 3 : 7;
  for (const s of OBS.s) { if (!s || s[4] == null || s[1] == null) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d >= bd) continue; if (z != null && s[3] != null && Math.abs(s[3] - z) >= dz) continue; const ag = now - Date.parse(s[5]); if (!(ag > -6e5 && ag < 108e5)) continue; b = s; bd = d; }
  if (!b) return null; const m = Math.max(0, Math.round((now - Date.parse(b[5])) / 6e4)); return { m, t: b[4], n: lieuSt(joli(b[0])), il: m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}` }; };
const ecart = c => { if (!OBS || !SM) return null; const z = zde(c), now = MAINT(OBS.t, 6e5), t0 = Date.parse(SM.t0); let b = null, bd = 7;
  for (const s of OBS.s) { if (!s || s[4] == null || s[1] == null) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d >= bd) continue; if (z != null && s[3] != null && Math.abs(s[3] - z) >= 600) continue; const ag = now - Date.parse(s[5]); if (!(ag > -6e5 && ag < 54e5)) continue;
    const h = (Date.parse(s[5]) - t0) / 36e5; let m = null, md = .5; for (const x of SM.s) { const e = dkm(s[1], s[2], x[0], x[1]); if (e < md) { md = e; m = x; } } if (!m) continue;
    const k = Math.floor(h); if (k < 0 || k + 1 >= m[3].length) continue; const f = m[3][k] + (m[3][k + 1] - m[3][k]) * (h - k); b = { s, d: s[4] - f }; bd = d; }
  if (!b) return null; const m = Math.max(0, Math.round((now - Date.parse(b.s[5])) / 6e4)); return { m, t: b.s[4], d: b.d, tr: 1, z: b.s[3], n: lieuSt(joli(b.s[0])), il: m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}` }; };
// recalage sur 3 à 5 stations voisines (et plus sur une seule) : écart mesure − prévision de chaque station, la prévision étant celle de la station
// elle-même, à son altitude (d/stmod.json, gradient vertical local d'AROME) ; poids 1/distance² et moindre si l'altitude diffère de celle du lieu ;
// stations à plus de 25 km ou à plus de 400 m d'écart d'altitude écartées, écarts aberrants (à plus de 3 °C de la médiane des voisines) écartés.
// Âge : un relevé de moins d'1 h compte plein, puis de moins en moins (÷e toutes les 2 h), jusqu'à 4 h : une station sur place à la même altitude,
// même relevée il y a 2 ou 3 h, l'emporte sur une station plus fraîche mais en vallée, 300 m plus bas (inversions : ex. Col de Porte / Saint-Pierre-de-Chartreuse).
// On utilise toujours l'écart mesure − prévision à l'heure du relevé, jamais la température brute d'une autre altitude.
// Vérifié en laissant chaque station de côté et en la prédisant par les autres (24 h, 1 524 stations).
const smDe = s => { if (!SM) return null; if (!SM._ix) { SM._ix = new Map(); for (const x of SM.s) { const k = Math.round(x[0] * 10) + ':' + Math.round(x[1] * 10); if (!SM._ix.has(k)) SM._ix.set(k, []); SM._ix.get(k).push(x); } }
  const a = Math.round(s[1] * 10), b = Math.round(s[2] * 10); let m = null, md = .5; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const x of SM._ix.get((a + i) + ':' + (b + j)) || []) { const e = dkm(s[1], s[2], x[0], x[1]); if (e < md) { md = e; m = x; } } return m; };
// température « maintenant » d'une série recalée : entre les deux heures qui encadrent l'instant (l'écart aux stations est mesuré à l'heure du relevé, pas à l'heure pleine)
const tNow = S => { const x = (Date.now() - ms(0)) / 36e5, k = cl(Math.floor(x), 0, N - 2), f = cl(x - k, 0, 1); return S.tt[k] + (S.tt[k + 1] - S.tt[k]) * f; };
// ligne sous la température : « Mesuré à X il y a … » seulement pour une station sur place au relevé récent ; corrigé d'après les stations voisines : rien
const ilDe = m => m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}`, stCourt = n => { const m = /\(([^)]+)\)$/.exec(n); return !m || /^[A-ZÉ0-9 .-]+$/.test(m[1]) || /^[a-zé]/.test(m[1]) ? n : m[1]; };   // « X (Saint-Pierre-les-Egaux) » → le lieu-dit ; sigle ou nom commun (« Grenoble (CEA) », « Paris (jardin du Luxembourg) ») : nom complet
const ObsL = ({ o, cls }) => { if (!o) return null;
  if (!o.tr) return o.m <= 45 ? html`<p class=${cls}><i></i>Mesuré à ${o.n} il y a ${o.il}</p>` : html`<p class=${cls}><i></i>${fr(Math.round(o.t * 10) / 10)}° mesurés à ${o.n} il y a ${o.il}</p>`;
  if (o.sp) return o.m <= 45 ? html`<p class=${cls}><i></i>Mesuré à ${stCourt(o.n)} il y a ${o.il}</p>` : html`<p class=${cls}><i></i>${fr(Math.round(o.t * 10) / 10)}° mesurés à ${stCourt(o.n)} il y a ${o.il}</p>`;
  return null; };   // point vert et nom seulement pour une station SUR PLACE (moins de 6 km, 3 km en montagne, même altitude, relevé de moins de 45 min) ; correction tirée d'une autre station ou de plusieurs : rien (choix de Raph, 14/12)
const recal = c => { if (!OBS || !SM) return null; const z = zde(c), now = MAINT(OBS.t, 6e5), t0 = Date.parse(SM.t0); let L = [];
  for (const s of OBS.s) { if (!s || s[4] == null || s[1] == null || Math.abs(s[1] - c.la) > .25 || Math.abs(s[2] - c.lo) > .36) continue; const d = dkm(c.la, c.lo, s[1], s[2]); if (d > 25) continue;
    const dz = z != null && s[3] != null ? Math.abs(s[3] - z) : 0; if (dz > 400) continue; const ag = now - Date.parse(s[5]); if (!(ag > -6e5 && ag < 15e6)) continue;
    const m = smDe(s), h = (Date.parse(s[5]) - t0) / 36e5, k = Math.floor(h); if (!m || k < 0 || k + 1 >= m[3].length) continue;
    const e = s[4] - (m[3][k] + (m[3][k + 1] - m[3][k]) * (h - k)); if (Math.abs(e) < 8) L.push({ s, d, e, ag, w: 1 / (d * d + 1) / (1 + (dz / 150) ** 2) * Math.exp(-Math.max(0, ag - 36e5) / 72e5) }); }
  if (!L.length) return null; L = L.sort((a, b) => b.w - a.w).slice(0, 5);
  // une station sur place (moins de 6 km, moins de 150 m d'écart d'altitude, relevé de moins de 45 min) : elle seule fait foi, pas besoin des voisines
  // (6 km : la station est souvent à l'écart du centre, ex. Grenoble (CEA) à 5 km du point de Grenoble, Challes-les-Eaux à 3,9 km de Chambéry)
  let sp = 0; { const p = L.find(x => x.d <= SPKM(z) && x.ag <= 27e5 && (z == null || x.s[3] == null || Math.abs(x.s[3] - z) <= 150)); if (p) { L = [p]; sp = 1; } }
  if (L.length >= 3) { const t = [...L].sort((a, b) => a.e - b.e), W = sum(L.map(x => x.w)); let q = 0, med = t[0].e; for (const x of t) { q += x.w; if (q >= W / 2) { med = x.e; break; } } L = L.filter(x => Math.abs(x.e - med) <= 3); }
  const W = sum(L.map(x => x.w)), b = L.reduce((a, x) => x.w > a.w ? x : a), m = Math.max(0, Math.round(b.ag / 6e4));   // b : la station qui compte le plus (nommée sur la page)
  // l'écart mesuré vieillit comme la correction des heures suivantes (÷e toutes les 5 h) : un relevé de 2 h n'en garde que ~73 % (après 30 min de grâce)
  return { m, t: b.s[4], d: sum(L.map(x => x.w * x.e * Math.exp(-Math.max(0, x.ag - 18e5) / 18e6))) / W, tr: 1, k: L.length, sp, L: L.map(x => ({ n: lieuSt(joli(x.s[0])), z: x.s[3], m: Math.max(0, Math.round(x.ag / 6e4)) })), z: b.s[3], n: lieuSt(joli(b.s[0])), il: m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}` }; };
/* lever et coucher du soleil (calcul astronomique simple, à la minute près) */
const HMN = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }), hmn = ms => HMN.format(ms).replace(':00', NB + 'h').replace(':', NB + 'h' + NB);
const soleil = (c, dj = 0) => { const d = new Date(Date.now() + dj * 864e5), j0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), n = Math.round((j0 - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1),
    eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g)), de = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g),
    la = c.la * Math.PI / 180, ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(la) * Math.cos(de)) - Math.tan(la) * Math.tan(de)) * 180 / Math.PI;
  if (isNaN(ha)) return null; const r = [hmn(j0 + (720 - 4 * (c.lo + ha) - eq) * 6e4), hmn(j0 + (720 - 4 * (c.lo - ha) - eq) * 6e4)]; r.duree = 8 * ha; r.ms = [j0 + (720 - 4 * (c.lo + ha) - eq) * 6e4, j0 + (720 - 4 * (c.lo - ha) - eq) * 6e4]; return r; };
// durée du jour comparée à hier
const gain = c => { const a = soleil(c), b = soleil(c, -1); if (!a || !b) return null; const s = Math.round((a.duree - b.duree) * 60); if (Math.abs(s) < 5) return 'comme hier'; return (s > 0 ? '+' : '−') + (Math.abs(s) < 60 ? Math.abs(s) + NB + 's' : Math.abs(Math.round(s / 60)) + NB + 'min'); };
// phase et part éclairée calculées à partir des positions du soleil et de la lune (lunIll), plus justes que le mois synodique moyen
const lune = () => { const q = lunIll(Date.now()), p = q.p, f = q.f,
    n = p < .03 || p > .97 ? 'Nouvelle lune' : p < .22 ? 'Premier croissant' : p < .28 ? 'Premier quartier' : p < .47 ? 'Gibbeuse croissante' : p < .53 ? 'Pleine lune' : p < .72 ? 'Gibbeuse décroissante' : p < .78 ? 'Dernier quartier' : 'Dernier croissant';
  const r = 9, k = Math.cos(2 * Math.PI * p) * r, cr = p < .5, d = `M12 ${12 - r}A${r} ${r} 0 0 ${cr ? 1 : 0} 12 ${12 + r}A${Math.abs(k)} ${r} 0 0 ${(k > 0) === cr ? 0 : 1} 12 ${12 - r}z`;
  return { n, f: Math.round(f * 100), svg: html`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r=${r} fill="#D7DEE6"/><path d=${d} fill="#F2C84B"/><circle cx="12" cy="12" r=${r} fill="none" stroke="#B5C0CC" stroke-width="1"/></svg>` }; };
// fête du jour : fetes.json = { "MM-JJ": "Prénom" } (calendrier des Postes, dépôt gladys-fete-du-jour, Apache-2.0, recoupé)
const FETF = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', month: '2-digit', day: '2-digit' }), fete = (dj = 0) => FETES && FETES[FETF.format(new Date(Date.now() + dj * 864e5))] || null;
// UV et qualité de l'air : point de grille le plus proche
const plus = c => { if (!PLUS) return {}; let b = null, bd = .5; for (const p of PLUS.p) { const d = (p[0] - c.la) ** 2 + ((p[1] - c.lo) * Math.cos(c.la * Math.PI / 180)) ** 2; if (d < bd) { bd = d; b = p; } } if (!b) return {};
  const rm = Date.parse(PLUS.run), now = DEMO ? rm + 36e5 : Date.now(), aj = paris(now), j = paris(rm).k === aj.k ? 0 : paris(rm + 864e5).k === aj.k ? 1 : -1, apm = aj.h >= 16, iu = j < 0 ? -1 : j + (apm ? 1 : 0), uv = iu >= 0 && iu <= 1 ? b[2 + iu] : null, o = {};
  if (uv != null && Math.round(uv) >= 3) { const u = Math.round(uv); o.uv = { v: u, m: u < 3 ? 'faible' : u < 6 ? 'modéré' : u < 8 ? 'élevé' : 'très élevé', dem: apm }; }
  if (b[4] != null && now - rm < 216e5) { const q = b[4]; o.aq = Math.min(100, q); o.air = q <= 20 ? 'bon' : q <= 40 ? 'correct' : q <= 60 ? 'moyen' : q <= 80 ? 'médiocre' : q <= 100 ? 'mauvais' : 'très mauvais'; } return o; };
// rang de la commune dans communes.json (ordre du fichier pluie1h) ; pour une ville de la liste ou un sommet : la commune la plus proche
const ixc = c => { if (c.id in IXC) return IXC[c.id]; if (!CI) return null; let i = -1;
  if (c.com && c.com.k === 'c') i = CI.findIndex(x => x.id === c.com.id); if (i < 0 && !c.com) i = CI.findIndex(x => x.k === 'c' && x.s === slug(c.n) && x.dep === DEP(c)); if (i < 0) { const o = proche(c.la, c.lo, 0, 15, x => !paysDe(x.dep)); i = o ? CI.indexOf(o) : -1; }
  return (IXC[c.id] = i < 0 ? null : i); };
// pluie (0), pluie et neige mêlées (1) ou neige (2) d'une heure : UNE règle pour le picto, la bande heure par heure (neige en violet, mêlée et pluie en
// bleu, en mm d'eau comme les tableaux des jours), la ligne du dessous, l'encart « pluie dans l'heure » et la phrase du haut : s.ty (typeP, voir serie),
// pluie verglaçante comptée en pluie. Avant, la bande mettait en violet toute heure à plus de moitié de neige (mêlée comprise), l'encart et la phrase ne
// connaissaient que pluie ou neige : Font-Romeu, 18/12 à 2 h, picto « Pluie et neige », 0,3 en violet à 3 h, encart « Pluie faible dans 20 min » et
// « La pluie arrive dans 20 min ». Heure sans type (modèle sec, radar qui voit tomber quelque chose) : AROME-PI, sinon neige du modèle ou thermomètre
// mouillé <= 0 °C, comme avant (pas de « mêlée » sans donnée).
const typH = (S, k) => S.vg && S.vg[k] ? 0 : S.ty && S.ty[k] != null ? S.ty[k] : (S.pf && S.pf[k] != null ? S.pf[k] >= .5 : (S.n[k] || 0) > (S.r[k] || 0) * .5 || twb(S.tt[k], S.h[k]) <= 0) ? 2 : 0;
// une colonne de la bande heure par heure (heures a à b) : [mm d'eau, neige ?] ; violet (neige) quand les heures de neige (typH : 2) font plus de la moitié
// de l'eau ; pluie et neige mêlées en bleu, en mm d'eau, comme la pluie (même règle que les tableaux des jours)
const colH = (S, a, b) => { let r = 0, n = 0; for (let x = a; x <= b; x++) { r += S.r[x] || 0; if (typH(S, x) === 2) n += S.r[x] || 0; } return [r, n > r * .5]; };
// titre de l'encart : « Pluie faible », « Neige modérée », « Pluie et neige mêlées » (« … mêlées modérées / fortes » au-delà de faible)
const titPH = p => p.me ? `Pluie et neige mêlées${p.it === 'faible' ? '' : ' ' + p.it + 's'}` : `${p.mot} ${p.it}`;
const pluie1h = (c, S, k0) => { if (!P1H) return null; const t0 = Date.parse(P1H.t), now = MAINT(P1H.t, 9e5), pas = (P1H.pas || 5) * 6e4, n = P1H.n || 12, i = ixc(c); if (!(now - t0 < 3e6 && now - t0 > -6e5) || i == null || (i + 1) * n > P1H.u.length) return null;
  const d0 = (P1H.debut ?? 0) * 6e4, o = Math.max(0, Math.ceil((now - t0 - d0) / pas - .5)), v = Array.from(P1H.u.subarray(i * n + o, i * n + n), x => x / 10), deb = t0 + d0 + o * pas, ty = typH(S, k0), ne = ty === 2, me = ty === 1, mot = ne ? 'Neige' : 'Pluie', w = v.map(x => x >= .2), a = w.indexOf(true);
  if (v.length < 4) return null; if (a < 0) return { sec: true, ne, me, fin: v.length >= 11 ? '' : hmn(deb + (v.length - 1) * pas) };
  const f = w.indexOf(false, a), ep = v.slice(a, f < 0 ? undefined : f), mx = ep.reduce((s, x) => s + x, 0) / ep.length, it = MOTP[intP(mx, 1)];   // même barème horaire que les pictos (intP)
  const tx = titPH({ me, mot, it });
  return { v, ne, me, deb, pas, a, f, it, mot, tx, fin: f < 0 ? null : deb + f * pas, at: deb + a * pas, txt: a === 0 ? html`<strong>${tx}</strong>${f < 0 ? '' : ' '}${f < 0 ? ', sans arrêt en vue' : `jusqu’à ${hmn(deb + f * pas)}`}` : html`<strong>${tx}</strong> dans ${Math.max(5, Math.round((deb + a * pas - now) / 3e5) * 5)}${NB}min` }; };
// la phrase du jour vient du modèle : si le radar voit de la pluie ou de la neige maintenant ou dans l'heure, elle passe en premier
const sayR = (S, c, k0) => { const p = pluie1h(c, S, k0), s = S.say; if (!p || p.sec || /^(Pluie|Neige|Quelques|Averse|Orage)/.test(s)) return s;
  // la suite de la phrase du jour, sans « puis » en double ni « neige… puis neige »
  const reste = (s.includes(', ') ? s.slice(s.indexOf(', ') + 2) : s.charAt(0).toLowerCase() + s.slice(1)).replace(/^puis\s+/i, ''), dbt = p.tx;
  const seul = /^(de la |la )?(neige|pluie|averses?|flocons?|bruine|orages?)$/i.test(reste.trim()), meme = /^(de la |la |quelques )?(neige|pluie|averse|flocon|bruine|orage)/i.test(reste);
  const suite = seul ? '' : meme ? `, ${reste}` : `, puis ${reste}`, duree = p.fin != null && p.f > p.a ? `, pendant ${(p.f - p.a) * p.pas / 6e4}${NB}min` : '';
  if (p.a === 0) return p.fin == null ? `${dbt} en ce moment` : `${dbt} jusqu’à ${hmn(p.fin)}` + (seul ? '' : suite);
  return `${dbt} vers ${hmn(p.at)}` + (seul || p.fin == null ? (seul ? duree : '') : suite); };
// « Actualisé à 13 h 10 · modèle de 6 h UTC » : l'heure de notre collecte, et celle du calcul AROME (en heure universelle, comme Météociel)
// page ville : sur la ligne du titre « Les prochains jours » (Tab7J, Fil10), plus dans l'en-tête « Heure par heure » ; page station : en tête du bloc heures
const majL = run => { const f = D && D.fait, m = D && D.collecte ? Date.parse(D.collecte) : f ? Date.UTC(+f.slice(0, 4), +f.slice(4, 6) - 1, +f.slice(6, 8), +f.slice(8, 10), +f.slice(10, 12)) : null, r = Date.parse(run);
  return m && m >= r ? html`<span class="mj2">Actualisé à ${hmn(m)}<span class="mod"><span class="sep"> · </span>modèle de ${new Date(r).getUTCHours()}${NB}h UTC</span></span>` : html`<span class="mj2">Actualisé à ${paris(r).h}${NB}h</span>`; };
const GOUTTE = 'M12 3c3.5 4.6 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.4 6-11z';
const QS = new URLSearchParams(location.search), DBG = { ciel: QS.get('ciel'), ph: QS.get('ph') };
const fauxPH = ne => ({ v: [1.4, 1.6, 1.8, 2, 1.9, 2.1, 1.5, 1.2, .9, .8, .6, .5], ne, deb: Date.now(), pas: 3e5, a: 0, f: -1, mot: ne ? 'Neige' : 'Pluie', it: 'modérée', tx: ne ? 'Neige modérée' : 'Pluie modérée', txt: html`<strong>${ne ? 'Neige modérée' : 'Pluie modérée'}</strong>, sans arrêt en vue` });
const PH = ({ c, S, k0 }) => { const p = DBG.ph ? fauxPH(DBG.ph === 'neige') : pluie1h(c, S, k0); if (!p) return null;
  if (p.sec) return null;
  const L = p.v.length * 5, c1 = p.ne ? '#6A30F0' : '#1F74F0', c2 = p.ne ? '#B7A2FF' : '#79AEF5';
  return html`<div class=${'ph' + (p.ne ? ' ne' : '')}><p><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d=${GOUTTE} fill=${c1}/></svg>${p.txt}</p>
    <div class="phg"><div class="phb" role="img" aria-label=${`Intensité ${p.ne ? 'de la neige' : 'de la pluie'} par tranches de 5 minutes sur ${L} minutes`}>${p.v.map(x => html`<i style=${`height:${x >= .2 ? Math.max(6, Math.min(100, Math.log(1 + x) / Math.log(11) * 100)) : 0}%;background:${x >= 1 ? c1 : c2}`}/>`)}</div></div>
    <div class="phl"><span>maint.</span><span>${hmn(p.deb + Math.floor((p.v.length - 1) / 2) * p.pas)}</span><span>${hmn(p.deb + (p.v.length - 1) * p.pas)}</span></div></div>`; };
const SVL = { lev: html`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17a7 7 0 0 1 14 0" fill="#F5B53D"/><path d="M2 20h20M12 3v6M9 6l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  cou: html`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17a7 7 0 0 1 14 0" fill="#F08A3C"/><path d="M2 20h20M12 3v6M9 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  uv: html`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="#F5B53D"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="#F5B53D" stroke-width="2" stroke-linecap="round"/></svg>`,
  air: html`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" fill="none" stroke="#3FA66B" stroke-width="2" stroke-linecap="round"/></svg>` };
const JC = ['#3FA66B', '#A5C93E', '#F5C02E', '#F08A3C', '#D8343A'], jauge = n => html`<b class="jg" aria-hidden="true">${JC.map((k, i) => html`<u style=${`background:${k};opacity:${i < n ? 1 : .18}`}/>`)}</b>`;
const Auj = ({ c }) => { const s = soleil(c), x = plus(c), l = lune(), g = gain(c), f = fete(), vg = vigi(c);
  const K = (cl, t, v, sub) => html`<div class=${'aj ' + cl}><span class="ajt">${t}</span><strong>${v}</strong>${sub && html`<span class="ajs">${sub}</span>`}</div>`;
  return html`<div class="auj">${s && K('so', html`${SVL.lev}Soleil`, html`${s[0]} – ${s[1]}`, g && `jour ${g}`)}${K('lu', html`${l.svg}Lune`, l.n, `éclairée à ${l.f} %`)}${x.air && K('ai', html`${SVL.air}Air`, html`${jauge(x.aq <= 20 ? 1 : x.aq <= 40 ? 2 : x.aq <= 60 ? 3 : x.aq <= 80 ? 4 : 5)} ${x.air}`)}${x.uv && K('uv', html`${SVL.uv}UV${x.uv.dem ? ' demain' : ''}`, html`${jauge(x.uv.v < 3 ? 1 : x.uv.v < 6 ? 2 : x.uv.v < 8 ? 3 : x.uv.v < 11 ? 4 : 5)} ${x.uv.v}`, x.uv.m)}${f && K('fe', 'Fête du jour', f, fete(1) && `demain ${fete(1)}`)}</div>`; };
const Plus = ({ c }) => { const s = soleil(c), x = plus(c); return html`<div class="plus2">${s && html`<span title="Lever du soleil">${SVL.lev}<i class="pw0">Lever</i>${s[0]}</span><span title="Coucher du soleil">${SVL.cou}<i class="pw0">Coucher</i>${s[1]}</span>`}${x.uv && html`<span class=${x.uv.dem ? 'uvd' : ''} title=${x.uv.dem ? 'Indice UV maximal demain' : 'Indice UV maximal aujourd’hui'}>${SVL.uv}UV${x.uv.dem ? ' demain' : ''} ${x.uv.v}${jauge(x.uv.v < 3 ? 1 : x.uv.v < 6 ? 2 : x.uv.v < 8 ? 3 : x.uv.v < 11 ? 4 : 5)}<i>${x.uv.m}</i></span>`}${x.air && html`<span title="Qualité de l’air (indice européen)">${SVL.air}Air${jauge(x.aq <= 20 ? 1 : x.aq <= 40 ? 2 : x.aq <= 60 ? 3 : x.aq <= 80 ? 4 : 5)}<i>${x.air}</i></span>`}</div>`; };
/* première visite : la ville n'est devinée d'après l'adresse IP (GeoJS) que sur une box ou un Wi-Fi. Sur un réseau mobile, l'adresse sort chez l'opérateur, parfois à des centaines
   de kilomètres (Saint-Pierre-de-Chartreuse donnait Avignon) : on ne devine rien et on demande « Où veux-tu la météo ? ».
   - Chrome sur Android dit le type de connexion (navigator.connection.type) : « cellular » = mobile, « wifi »/« ethernet » = box. C'est sûr, et GeoJS n'est même pas appelé sur mobile.
   - Sinon (iPhone, Firefox…), le numéro de réseau (ASN) que renvoie GeoJS : Free Mobile (AS51207), Orange Belgium (AS47377), Salt (AS15796) ne font que du mobile.
   - Orange (AS3215), SFR (AS15557), Bouygues Telecom (AS5410), Proximus, Telenet/BASE, Swisscom, Sunrise, POST, Monaco Telecom mettent box et mobile sous le même numéro : impossible de les
     séparer. Règle la plus sûre : sur un téléphone ou une tablette, on les traite comme du mobile (au pire une question de plus) ; sur un ordinateur, comme une box (presque jamais en 4G).
   - Position trop vague (précision ≥ 500 km), hors de France, ou GeoJS muet : même carte d'accueil. */
const ASN_MOB = [51207, 47377, 15796], ASN_MIX = [3215, 15557, 5410, 5432, 6848, 3303, 6730, 6661, 6758];
const TEL = () => matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
const typeCo = () => { const t = navigator.connection && navigator.connection.type; return t === 'cellular' ? 'mob' : t === 'wifi' || t === 'ethernet' ? 'box' : ''; };
const reseau = g => { const t = typeCo(); if (t) return t; const a = +g.asn, o = String(g.organization_name || ''); return ASN_MOB.includes(a) || /mobil/i.test(o) || (ASN_MIX.includes(a) && TEL()) ? 'mob' : 'box'; };
// ville devinée par l'adresse IP (GeoJS) : grande ville (50 000 hab.) à moins de 150 km, jamais sur un réseau mobile ; une seule demande par visite, partagée par l'accueil et le panache (pages/modeles-ens.js)
let VIP = null; const villeIP = () => VIP || (VIP = typeCo() === 'mob' ? Promise.resolve(null) : new Promise(ok => { const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 2500);
  fetch('https://get.geojs.io/v1/ip/geo.json', { signal: ac.signal }).then(r => r.json()).then(g => { clearTimeout(tm); const la = +g.latitude, lo = +g.longitude, pc = g.country_code; if (!/^(FR|BE|CH|LU)$/.test(pc) || !isFinite(la) || !isFinite(lo) || +g.accuracy >= 500 || reseau(g) === 'mob') return null;
    // France : grande ville française (50 000 hab.) à moins de 150 km, comme avant ; Belgique, Suisse, Luxembourg : commune de 20 000 hab. du même pays à moins de 100 km, sinon la plus proche du pays à moins de 30 km
    const fr = x => !paysDe(x.dep), du = x => x.dep.slice(0, 2) === pc;
    return (pc === 'FR' ? indexC() : paysV(pc)).then(() => pc === 'FR' ? proche(la, lo, 5e4, 150, fr) : proche(la, lo, 2e4, 100, du) || proche(la, lo, 1, 30, du)).then(o => o && commune(o)); })
    .then(v => ok(v || null), () => { clearTimeout(tm); ok(null); }); }));
// position déjà autorisée par le navigateur (rien n'est demandé) : commune la plus proche à moins de 30 km, comme l'accueil ; null sinon
let VPOS = null; const villePos = () => VPOS || (VPOS = (navigator.geolocation && navigator.permissions && navigator.permissions.query ? navigator.permissions.query({ name: 'geolocation' }) : Promise.reject(0))
  .then(st => st.state !== 'granted' ? null : new Promise((ok, ko) => navigator.geolocation.getCurrentPosition(ok, ko, { timeout: 10000, maximumAge: 6e5 }))
    .then(p => indexC().then(() => { const la = p.coords.latitude, lo = p.coords.longitude, fr = proche(la, lo, 0, 3), pc = fr ? null : la > 49.4 && la < 51.6 && lo > 2.5 && lo < 6.45 ? ['BE', 'LU'] : la > 45.8 && la < 47.85 && lo > 5.9 && lo < 10.5 ? ['CH'] : [];
      return Promise.all((pc || []).map(paysV)).then(() => { const o = proche(la, lo, 0, 30); return o ? commune(o) : null; }); }))).catch(() => null));
// un lieu retenu (commune « c… », sommet ou station « p… », grande ville) : nom et position, sans charger ses prévisions
const lieuId = id => { const v = id && V.find(x => x.id === id); if (v && v.la != null) return Promise.resolve(v); const o = id && DEJA()[id]; if (o && o.la != null) return Promise.resolve(o);
  return !IDL.test(id || '') ? Promise.resolve(null) : cherche(id, o && o.dep).then(x => x || null).catch(() => null); };
// ville du site, dans l'ordre de l'accueil : ville courante ou dernière consultée, favoris, position déjà autorisée, ville devinée par l'adresse IP ;
// { id, nom, la, lo, src } ou null (la page choisit son repli). Lue sans rien enregistrer : c'est l'accueil qui retient la ville devinée.
const villeAuto = () => { const ids = [mem('ville', ''), ...mem('suivies', [])].filter(x => typeof x === 'string' && x);
  const essai = k => k < ids.length ? lieuId(ids[k]).then(v => v ? [v, k ? 'favori' : 'ville'] : essai(k + 1)) : villePos().then(v => v ? [v, 'position'] : villeIP().then(v => v ? [v, 'ip'] : null));
  return essai(0).then(r => r && { id: r[0].id, nom: r[0].n, la: r[0].la, lo: r[0].lo, src: r[1] }, () => null); };
const VRAP = ['paris', 'lyon', 'marseille', 'toulouse', 'bordeaux', 'lille'];
const ICLOC = html`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/></svg>`;
/* accueil sans ville choisie (réseau mobile, GeoJS muet) : le choix de la ville en haut, et dessous la France entière (carte animée, grandes villes,
   vigilances, cartes et pages de suivi) ; toucher une ville sur la carte ou dans la liste l'ouvre et la retient.
   Trois dispositions à comparer : ?acc=A (bandeau + France), ?acc=B (ciel + carte, comme la page ville ; par défaut), ?acc=C (carte d'abord) */
const ACCV = (q => /^[ABC]$/.test(q) ? q : 'B')((QS.get('acc') || '').toUpperCase());
const FRC = { id: 'fr', n: 'France', x: (2.5 + 12.6) / 22.5, y: (Y1 - my(46.6)) * 64 / 900 };   // centre de la vue France entière
const VFR = ['paris', 'lyon', 'marseille', 'toulouse', 'bordeaux', 'lille', 'nantes', 'strasbourg', 'nice', 'rennes', 'montpellier', 'brest'];
const Choix = ({ pick, geo, cls = '' }) => html`<section class=${'acc-k ' + cls} aria-labelledby="acc-t">
  <div class="acc-r"><button type="button" class="acc-loc" disabled=${geo.busy} onClick=${geo.loc}>${ICLOC}<span>${geo.busy ? 'Recherche de ta position…' : 'Utiliser ma position'}</span></button>
    <${Find} pick=${pick} cls="accf" rid="res-acc" ph="Tape une ville, un col ou un sommet" lab="Ville, col, sommet ou code postal"/></div>
  <p class="acc-msg" role="status">${geo.msg || ''}</p>
  <ul class="acc-v" aria-label="Grandes villes">${VRAP.map(id => V.find(v => v.id === id)).filter(Boolean).map(v => html`<li><button type="button" onClick=${() => pick({ v, dep: 'liste' })}>${v.n}</button></li>`)}</ul></section>`;
// carte sous la ligne de flottaison (vignette de la page ville sur téléphone, juste sous la barre du bas) : moteur WebGL et données démarrés seulement
// quand on commence à faire défiler la page ou qu'elle dépasse franchement au-dessus de la barre (son bord seul peut déjà dépasser au chargement) ; en attendant, un cadre vide de la même classe
// (le bloc qui la contient a une hauteur fixe : rien ne bouge à l'arrivée de la carte)
function CarteVue(p) { const r = useRef(), [go, setGo] = useState(() => !('IntersectionObserver' in window));
  useEffect(() => { if (go) return; const ok = () => setGo(true), io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) ok(); }, { rootMargin: '0px 0px -130px 0px' }), sc = () => { if (scrollY > 8) ok(); };
    io.observe(r.current); addEventListener('scroll', sc, { passive: true }); return () => { io.disconnect(); removeEventListener('scroll', sc); }; }, [go]);
  return go ? html`<${Carte} ...${p}/>` : html`<section ref=${r} class=${'map ' + p.cls + ' clair'} aria-hidden="true"/>`; }
const CarteFR = ({ pick, t, setT, setL, cls = '' }) => html`<${Carte} city=${FRC} fra=${true} setCity=${v => pick({ v, dep: 'carte' })} t=${t} setT=${setT} L="ciel" setL=${setL} auto=${true} cls=${'mapa acc-carte ' + cls}/>`;
// les grandes villes : maintenant, ce soir (21 h ; après 20 h, cette nuit à 3 h) ou demain
function VillesFR({ pick }) {
  const [m, setM] = useState('now'), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), nuit = paris(Date.now()).h >= 20, hS = nuit ? 3 : 21, kS = (() => { for (let k = k0 + 1; k < N; k++) if (P(k).h === hS) return k; return k0; })(), dm = paris(Date.now() + 864e5).k;
  const L = VFR.map(id => V.find(v => v.id === id)).filter(Boolean).map(v => { const S = serie(v);
    if (m === 'dem') { const d = S.week.find(d => d.p.k === dm); return d && { v, i: d.im, g: d.g >= VF, x: d.x, t: html`<b>${fr(d.hi)}°</b><span class="acc-lo">${fr(d.lo)}°</span>` }; }
    const k = m === 'soir' ? kS : k0; return { v, i: S.i[k], g: S.g[k] >= VF, x: CIEL[S.i[k]], t: html`<b>${fr(S.t[k])}°</b>` }; }).filter(Boolean);
  const T = [['now', 'Maintenant'], ['soir', nuit ? 'Cette nuit' : 'Ce soir'], ['dem', 'Demain']];
  return html`<section class="acc-vl" aria-labelledby="acc-vlt"><div class="ba-h"><h2 id="acc-vlt">Dans les grandes villes</h2><div class="acc-tb" role="group" aria-label="Moment">${T.map(([k, l]) => html`<button type="button" aria-pressed=${m === k} onClick=${() => setM(k)}>${l}</button>`)}</div></div>
    <ul class="acc-g">${L.map(o => html`<li><button type="button" onClick=${() => pick({ v: o.v, dep: 'liste' })} aria-label=${`${o.v.n} : ${o.x}`}><span class="acc-gn">${o.v.n}</span><${Ic} n=${o.i} s=${36} v=${o.g}/><span class="acc-gt">${o.t}</span></button></li>`)}</ul></section>`;
}
// vigilances Météo-France en cours, regroupées par couleur et phénomène
const VigiFR = () => { if (!VIGI || !VIGI.dep) return null; const now = Date.now(), grp = {};
  for (const [d, L] of Object.entries(VIGI.dep)) for (const x of L) { if (Date.parse(x[3]) <= now) continue; const k = x[1] + '-' + x[0], g = grp[k] = grp[k] || { n: x[1], p: VIGI.noms[x[0]], d: [], a: x[2], f: x[3] }; g.d.push(d); if (x[3] > g.f) g.f = x[3]; if (x[2] < g.a) g.a = x[2]; }
  const G = Object.values(grp).sort((a, b) => b.n - a.n || b.d.length - a.d.length);
  return html`<section class="acc-vg" aria-labelledby="acc-vgt"><div class="ba-h"><h2 id="acc-vgt">Vigilances en cours</h2><a class="ba-tout" href="https://vigilance.meteofrance.fr/fr" target="_blank" rel="noopener">Bulletin officiel</a></div>
    ${G.length ? html`<ul>${G.slice(0, 4).map(x => { const D = x.d.sort().map(d => DEPN[d] || d); return html`<li><i style=${`background:${VCOL[x.n]}`}/><span><b>${MAJ(COUL[x.n])} ${x.p}</b> ${Date.parse(x.a) > now ? 'à partir de ' + moment(x.a) : 'jusqu’à ' + moment(x.f)}<br/><span class="mu">${D.slice(0, 4).join(', ')}${D.length > 4 ? ` et ${D.length - 4} autre${D.length > 5 ? 's' : ''}` : ''}</span></span></li>`; })}</ul>` : html`<p class="acc-vok">${SVG_I('alerte', 15, '#1B7F45')}Aucune vigilance jaune, orange ou rouge en ce moment.</p>`}</section>`; };
// cartes météo et pages de suivi du jour (chargées quand on approche)
function BasFR({ setL, mob }) { const ref = useRef(null), [u, setU] = useState(null);
  useEffect(() => { const el = ref.current; let fait = false; const go = () => { if (!fait) { fait = true; chargeUnes().then(setU); } };
    if (!el || !('IntersectionObserver' in window)) { go(); return; } const ob = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { go(); ob.disconnect(); } }, { rootMargin: '600px 0px' }); ob.observe(el); return () => ob.disconnect(); }, []);
  return html`<section class=${'bx bx2 acc-bas ' + (mob ? 'bx-m' : 'bx-d')} ref=${ref} aria-label="Cartes météo et pages de suivi"><div class="ba-h bx-h2"><h2>Cartes météo</h2></div>
    <div class="bx-pg">${[['Pluie et radar', 'ciel', 'pluie'], ['Vent', 'vent', 'vent'], ['Températures', 'temp', 'temp']].map(([t, l, n]) => html`<a class="bx-ph" href="#carte" onClick=${() => setL(l)}><${VgImg} n=${n}/><span><b>${t}</b></span></a>`)}<a class="bx-ph" href="#modeles"><${VgImg} n="modeles"/><span><b>Cartes des modèles</b></span></a></div>
    ${u ? html`<${Ailleurs} u=${u} mob=${mob} img ids=${UNE_ORDRE} titre="À suivre" n=${mob ? 4 : 6}/>` : html`<div class="bx-ail acc-att" aria-hidden="true"/>`}</section>`; }
function Accueil({ pick, geo, mob, t, setT, setL }) {
  const v = ACCV, ciel = v !== 'C';
  htmPreact.useLayoutEffect(() => { const k = ciel ? [mob ? 'cielm' : 'cield'] : []; document.body.classList.add(...k, 'accb'); return () => document.body.classList.remove(...k, 'accb'); }, [mob, ciel]);
  const titre = html`<h1 id="acc-t">Où veux-tu la météo${NB}?</h1>`, choix = html`<${Choix} pick=${pick} geo=${geo}/>`, carte = html`<${CarteFR} pick=${pick} t=${t} setT=${setT} setL=${setL}/>`;
  const villes = html`<${VillesFR} pick=${pick}/>`, vg = html`<${VigiFR}/>`, bas = html`<${BasFR} setL=${setL} mob=${mob}/>`, leg = html`<p class="acc-lg">La France en ce moment<span> · ${mob ? 'touche une ville pour l’ouvrir' : 'clique sur une ville pour voir sa météo'}</span></p>`;
  if (v === 'A') return html`<main class="acc acc-A"><div class="acc-ciel"><div class="acc-in">${titre}${choix}</div></div>
    <div class="acc-corps"><div class="acc-duo"><div class="acc-cw">${leg}${carte}</div><div class="acc-cote">${villes}${vg}</div></div>${bas}</div></main>`;
  if (v === 'C') return html`<main class="acc acc-C"><div class="acc-hero">${carte}<div class="acc-flot">${titre}${choix}</div></div>
    <div class="acc-corps">${villes}${vg}${bas}</div></main>`;
  return html`<main class="acc acc-B"><div class="acc-ciel"><div class="acc-in"><div class="acc-g1">${titre}<p class="acc-st">Ta commune, heure par heure.</p>${choix}${!mob && vg}</div><div class="acc-c">${carte}${leg}</div></div></div>
    <div class="acc-corps">${villes}${mob && vg}${bas}</div></main>`;
}
// bandeau de première visite (box) : ville devinée d'après la connexion, ou position exacte sur demande
const Geo = ({ c, geo }) => !geo || !geo.aff ? null : html`<div class="geo"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/></svg><div><strong>Météo à ${c.n}. Pas tout à fait chez toi ?</strong><span>${geo.msg || 'Ou cherche une ville, un col ou un sommet en haut.'}</span></div><button type="button" disabled=${geo.busy} onClick=${geo.loc}>${geo.busy ? 'Un instant…' : 'Me localiser'}</button></div>`;

function Ville({ c, setCity, t, setT, L, setL, favs, setFavs, geo }) {
  const S = serie(c), [tab, setTab] = useState(false), [ong, setOng0] = useState(() => mem('onglet', 'per')), setOng = v => { setOng0(v); try { localStorage.setItem('embellie-onglet', JSON.stringify(v)); } catch {} }, mv = v => { TM.t = v; setT(v); }, ck = clock(t), k = Math.round(t), rr = S.r[Math.min(N - 1, Math.floor(t))], fav = favs.includes(c.id), p0 = P(0), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1);
  const tous = [...S.week, ...S.tend], lo = Math.min(...tous.map(d => d.lo)), hi = Math.max(...tous.map(d => d.hi)), SC = [lo - 1, hi + 1], Q = v => (v - SC[0]) / (SC[1] - SC[0]) * 100, gm = Math.max(...S.g.slice(0, 24)), gk = S.g.indexOf(gm);
  return html`
  <${Vigi} c=${c}/><${Geo} c=${c} geo=${geo}/><div class="hero" data-nosnippet><section class="now"><button type="button" class="star" aria-pressed=${fav} aria-label=${fav ? `Retirer ${c.n} de mes villes` : `Ajouter ${c.n} à mes villes`} onClick=${() => setFavs(fav ? favs.filter(i => i !== c.id) : [...favs, c.id])}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill=${fav ? '#F5A400' : 'none'} stroke=${fav ? '#F5A400' : '#536070'} stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.900-4.300-4.100 5.900-.800z"/></svg></button>
    <${Lieu} c=${c} favs=${favs} setCity=${setCity} suivie=${fav}/><div class="big">${!VIVE ? html`<b class="att" aria-label="Chargement"><i/></b>` : S.rec && S.rec.o.m <= 45 ? (v => html`<b>${v < 0 && v > -1 ? '-' : ''}${Math.trunc(v)}<small>,${Math.abs(Math.round(v * 10)) % 10}</small><sup class="dg">°C</sup></b>`)(Math.round((S.rec.o.tr ? tNow(S) : S.rec.o.t) * 10) / 10) : html`<b>${fr(S.t[k0])}<sup class="dg">°C</sup></b>`}<${Ic} n=${S.i[k0]} s=${80} v=${S.g[k0] >= VF}/><span>${CIEL[S.i[k0]]}${S.g[k0] >= VF ? ', vent fort' : ''}${(t => t && html`<br/><span class="lpn">${t}</span>`)(lpn(c, S, k0))}${Math.abs(S.f[k0] - S.tt[k0]) >= 2 ? html`<br/><span class="mu">Ressenti ${fr(S.f[k0])}°</span>` : ''}</span></div>${html`<${ObsL} o=${S.rec ? S.rec.o : releve(c)} cls="obs"/>`}<h1>${sayR(S, c, k0)}</h1><${PH} c=${c} S=${S} k0=${k0}/><dl class="dt"><div><dt>Vent</dt><dd><${Fl} a=${S.a[k0]}/>${S.w[k0]} <small>km/h</small></dd></div><div><dt>Rafales</dt><dd>${S.g[k0]} <small>km/h</small></dd></div><div><dt>Humidité</dt><dd>${S.h[k0]}<small>${NB}%</small></dd></div></dl></section>
  <${Carte} city=${c} setCity=${setCity} t=${t} setT=${setT} L=${L === 'pluie' || L === 'nuages' ? 'ciel' : L} setL=${setL} cls="mapa"/>
  <section class="per">
    <${Auj} c=${c}/></section><section class=${VIVE ? "ongb" : "ongb att2"}><div class="ong"><div class="ot" role="tablist"><button type="button" role="tab" aria-selected=${ong === "per"} onClick=${() => setOng("per")}>Par période</button><button type="button" role="tab" aria-selected=${ong === "h"} onClick=${() => setOng("h")}>Heure par heure</button></div>${majL(D.run)}</div>${ong === 'per' ? html`<section class="per pt"><div class="pgr">${S.per.map(p => html`<div class="pr"><${Ic} n=${p.im} s=${40} v=${p.g >= VF}/><span class="pl"><strong>${p.n}</strong><span class="mu">${p.d}</span></span><span class="m">${p.R >= .2 ? html`<span style="color:var(--bl);font-weight:600">${cu(p.R)} ${p.ne ? 'cm' : 'mm'}</span><br/>` : ''}<span class="pw"><${Fl} a=${p.a}/>${p.w} km/h</span><br/><span class=${p.g >= 70 ? 'gs g2' : p.g >= 50 ? 'gs g1' : 'gs'}>rafales ${p.g}</span></span><span class="t">${fr(p.t)}°</span></div>`)}</div></section>` : tab ? html`<${Tableau} ks=${MH()} g=${S} head=${titre}/>` : html`<${Heures} S=${S} t=${t} setT=${mv} c=${c}/><${HeuresM} S=${S}/>`}</section></div>
  <main class="wrap"><div class="read">${false && html`<div class="h"><span><span class="sm mu">${ck[0]}</span><strong class="a nw">${ck[1]}</strong></span><${Ic} n=${S.i[k]} s=${44}/><strong class="b">${fr(Math.round(at(S.tt, t)))}°</strong></div>
    <div class="v"><span class="nw"><span class="mu">Ressenti</span> <strong>${fr(S.f[k])}°</strong></span>${rr >= .1 && html`<span class="nw"><span class="mu">Pluie</span> <strong>${fr(rr)}</strong> mm/h</span>`}<span><span class="mu">Vent de</span> <strong>${CARD[Math.round(S.a[k] / 45) % 8]} ${S.w[k]}</strong>, rafales ${S.g[k]} km/h</span><span class="nw"><span class="mu">Humidité</span> <strong>${S.h[k]}</strong> %</span></div>`}
    </div>
    
    <section class="sj" style="margin-top:40px" data-nosnippet><h2 style="margin-bottom:14px">Les 10 prochains jours à ${c.n}</h2>${S.week.map((d, i) => html`<button type="button" class="wk" onClick=${() => go(`jour-${c.id}-${i}`)} aria-label=${`Détail du ${d.p.j} ${d.p.d}`}><strong>${d.d}</strong><${Ic} n=${d.im} s=${38} v=${d.g >= VF}/><span class="x">${d.x}${d.so != null && d.so >= .5 && html`<span class="sol"> · ${Math.round(d.so)}${NB}h de soleil</span>`}${d.rn >= .2 && html`<span class="xm qp"> · ${d.frn ? txQ(d.frn, 'mm') : cu(d.rn) + ' mm'}</span>`}${d.sn >= .2 && html`<span class="xm qn"> · ${d.fsn ? txQ(d.fsn, 'cm') : cuN(d.sn) + ' cm'}</span>`}${d.fx && html`<span class="xm fq"> · max ${fr(d.fx[0])} à ${fr(d.fx[1])}°</span>`}${d.g >= 50 && html`<span class="xm"> · <span class=${d.g >= 70 ? 'gs g2' : 'gs g1'}>rafales ${d.g}</span></span>`}${d.conf && html` <em class="inc">${d.conf}</em>`}</span><span class="r">${fr(d.lo)}°</span><span class="bar"><i style=${`left:${Q(d.lo)}%;width:${Math.max(2, Q(d.hi) - Q(d.lo))}%;background-size:${2800 / Math.max(1, d.hi - d.lo)}% 100%;background-position:${cl((d.lo + 5) / Math.max(1, 28 - d.hi + d.lo) * 100, 0, 100)}% 0`}/></span><strong>${fr(d.hi)}°</strong><span class="r q pq2">${d.rn >= .2 && html`<span class="qp">${cu(d.rn)} mm</span>`}${d.sn >= .2 && html`<span class="qn">${cuN(d.sn)} cm</span>`}</span><span class="r q"><span class=${d.g >= 70 ? 'gs g2' : d.g >= 50 ? 'gs g1' : 'gs'}>rafales ${d.g}</span></span></button>`)}
    ${S.tend.length > 0 && (() => { const T = S.tend, mh = moy(T.map(d => d.hi)), wh = moy(S.week.map(d => d.hi)), nw = T.filter(d => d.R >= 1).length, ne = T.some(d => d.ne && d.R >= 1), te = mh - wh >= 3 ? 'plus doux' : wh - mh >= 3 ? 'plus frais' : 'températures sans grand changement', pl = ne ? 'de la neige par moments' : nw >= 5 ? 'souvent de la pluie' : nw >= 2 ? 'quelques jours de pluie' : 'plutôt sec';
      return html`<p class="tsep"><strong>Ensuite, tendance moins fiable</strong> : ${pl}, ${te}.</p>${T.map(d => html`<div class="wk wt"><strong>${d.d}</strong><${Ic} n=${d.im} s=${32}/><span class="x">${d.R >= 1 ? html`<span class=${d.ne ? 'xm qn' : 'xm qp'}>${d.mx ? 'jusqu’à ' : ''}${cu(d.R)} ${d.ne ? 'cm' : 'mm'}</span>` : ''}</span><span class="r">${fr(d.lo)}°</span><span class="bar"><i style=${`left:${Q(d.lo)}%;width:${Math.max(2, Q(d.hi) - Q(d.lo))}%;background-size:${2800 / Math.max(1, d.hi - d.lo)}% 100%;background-position:${cl((d.lo + 5) / Math.max(1, 28 - d.hi + d.lo) * 100, 0, 100)}% 0`}/></span><strong>${fr(d.hi)}°</strong><span class="r q pq2">${d.R >= 1 ? html`${d.mx ? html`<small class="jq">jusqu’à </small>` : ''}<span class=${d.ne ? 'qn' : 'qp'}>${cu(d.R)} ${d.ne ? 'cm' : 'mm'}</span>` : ''}</span><span class="r q"></span></div>`)}`; })()}
    <details class="src"><summary>D’où viennent ces prévisions ?</summary><p class="sm mu">Deux premiers jours : Météo-France, AROME (un point tous les kilomètres) mélangé à ARPEGE et ICON-EU. Ensuite : mélange du modèle européen IFS (ECMWF), d’ARPEGE, du modèle allemand ICON-EU et du modèle américain GFS, avec, pour après-demain et les deux jours suivants, sur la moitié est de la France, le modèle suisse ICON-CH2 (MeteoSwiss, un point tous les 2 km). « Incertain » signale un jour où les scénarios des modèles américain et européens ne sont pas d’accord. Au-delà de 7 jours : tendance du modèle américain GFS et de son ensemble de 30 versions.</p></details></section>
    <div class="une"><a href="#carte"><span class="im"><img src="img/gt_w.jpg" alt="" style="width:100%;height:100%;object-fit:cover"/></span><strong>La carte en grand</strong><span class="mu">Pluie, vent et températures, heure par heure</span></a><a href="#montagne"><span class="im"><img src="img/th_neige.jpg" alt="" style="width:100%;height:100%;object-fit:cover"/></span><strong>Montagne et ski</strong><span class="mu">La neige par station et par altitude</span></a><a href="#alertes"><span class="im"><img src="img/th_pluie.jpg" alt="" style="width:100%;height:100%;object-fit:cover"/></span><strong>Me prévenir avant la pluie</strong><span class="mu">Pluie, neige, gel ou vent fort chez moi</span></a></div></main>`;
}
const CartePage = p => html`<${Carte} city=${p.c} setCity=${p.setCity} t=${p.t} setT=${p.setT} L=${p.L} setL=${p.setL} cls="full" free=${true}/>`;

/* ---------- détail d'un jour ---------- */
const TC = t => t < -5 ? '#DCD9F7' : t < 0 ? '#D6E3FB' : t < 4 ? '#D2EEF5' : t < 8 ? '#D5F0DE' : t < 12 ? '#E2F2C6' : t < 17 ? '#F4EFBF' : t < 22 ? '#FBE2B6' : '#FBCFB4';
const JourM = ({ c, i, S, d }) => { const g = d.v, nv = j => S.week[j], pj = i > 0 ? nv(i - 1) : null, sj = i < 6 ? nv(i + 1) : null;
  const cols = g.hr.map((h, k) => { const r = g.r[k] || 0, sn = g.sn ? g.sn[k] || 0 : g.n ? (g.n[k] || 0) : (/neige/.test(g.i[k]) ? r : 0), ne = sn > r * .5; return { h, k, r, ne, q: ne ? (g.cm ? g.cm[k] : sn) : r }; });
  return html`<div class="jm"><nav class="jnav" aria-label="Autres jours">${pj ? html`<a href=${`#jour-${c.id}-${i - 1}`}><span aria-hidden="true">‹</span> ${pj.d}</a>` : html`<a href=${'#ville-' + c.id}><span aria-hidden="true">‹</span> Aujourd’hui</a>`}<strong>${MAJ(d.p.j)} ${d.p.d}</strong>${sj ? html`<a href=${`#jour-${c.id}-${i + 1}`}>${sj.d} <span aria-hidden="true">›</span></a>` : html`<span/>`}</nav>
    <p class="jlieu"><a href=${'#ville-' + c.id}>${c.n}</a></p>
    <div class="jsum"><${Ic} n=${d.im} s=${64}/><div><strong class="jx">${d.x}</strong>${d.conf && html` <em class="inc">${d.conf}</em>`}<div class="jch"><span class="nw"><span class="mu">${fr(d.lo)}°</span> à <strong>${fr(d.hi)}°</strong></span>${d.rn >= .2 && html`<span class="nw qp">${cu(d.rn)} mm de pluie</span>`}${d.sn >= .2 && html`<span class="nw qn">${cuN(d.sn)} cm de neige</span>`}${d.R < .2 && html`<span class="nw mu">sec</span>`}${d.so != null && html`<span class="nw sol">${d.so < .5 ? 'pas de soleil' : Math.round(d.so) + NB + 'h de soleil'}</span>`}${d.br && d.br.t === 'matin' && d.br.h && html`<span class="nw mu">${d.br.g ? 'brouillard givrant' : 'brouillard'} jusque vers ${d.br.h}${NB}h</span>`}<span class=${'nw ' + (d.g >= 70 ? 'gs g2' : d.g >= 50 ? 'gs g1' : 'gs')}>rafales ${d.g} km/h</span></div></div></div>
    <h2 class="jh">${g.hr.length < 20 ? 'Toutes les 3 heures' : g.dt ? 'Heure par heure, puis toutes les 3 heures' : 'Heure par heure'}</h2>
    <div class="hm jhm"><div class="hmi">${cols.map(({ h, k, r, ne, q }) => html`<div class=${'hc' + (r >= .1 ? (ne ? ' wn' : ' wr') : '')}><span class="hh2">${h}${NB}h</span><img src=${`img/${g.i[k]}.svg`} alt="" width="30" height="30"/><strong class="ht" style=${`background:${TC(g.t[k])}`}>${fr(g.t[k])}°</strong>
      <span class=${'hv' + (ne ? ' n' : '')}>${q >= .1 ? (q < 1 ? fr(Math.max(.1, Math.round(q * 10) / 10)) : fr(mmh(q))) + NB + (ne ? 'cm' : 'mm') : ''}</span>
      <span class="hw">${g.a && html`<svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true" style=${`transform:rotate(${g.a[k] + 180}deg)`}><path d="M7 1.5l4 10-4-2.4-4 2.4z" fill="currentColor"/></svg>`}${g.w[k]}</span><span class=${'rf' + (g.g[k] >= 70 ? ' r2' : g.g[k] >= 50 ? ' r1' : '')}>${g.g[k]}</span></div>`)}</div></div>
    <p class="hleg2">Vent et rafales en km/h${g.hr.length < 20 ? ' ; pluie sur les 3 heures' : g.dt ? ` ; à partir de ${g.hr[g.dt.indexOf(3)] ?? ''}${NB}h, pluie sur les 3 heures` : ''}</p>
    <p class="sm mu" style="margin-top:14px">Source : ${d.src}.${i > 3 ? ' À cette distance, retiens surtout la tendance : l’heure exacte peut encore changer.' : ''}</p></div>`; };
function Jour({ c, i }) { const S = serie(c), d = S.week[i], g = d.v, ks = g.hr.map((_, k) => k).filter(k => g.hr.length < 20 || k % 2 === 0), b = j => html`<a href=${`#jour-${c.id}-${j}`} class="back">${S.week[j].d}</a>`;
  return html`<main class="pg j"><${JourM} c=${c} i=${i} S=${S} d=${d}/></main>`;
}

/* ---------- montagne : 43 stations (prévision par altitude) et hauteurs de neige, pistes déclarées par les stations (SkiRadar) ---------- */
let MG = null, SKR = null; const cmt = x => x < .5 ? '0' : x < 10 ? String(Math.round(x)) : String(Math.round(x / (x < 30 ? 1 : 5)) * (x < 30 ? 1 : 5)), met = v => { const r = Math.round(v / 50) * 50; return (r >= 1000 ? Math.floor(r / 1000) + NB : '') + String(r % 1000).padStart(r >= 1000 ? 3 : 1, '0') + NB + 'm'; };
const m100 = z => `${NBm(Math.round(z / 100) * 100)}${NB}m`, cmx = x => x < .5 ? '—' : x < 1 ? `<${NB}1` : String(Math.round(x));
// le prototype a des données datées : on se place quelques heures après la prévision
const MNOW = () => DEMO && MG ? Math.min(Date.now(), Date.parse(MG.run) + 5 * 36e5) : Date.now();
function jours(s) { const run = Date.parse(MG.run), now = Math.floor(MNOW() / 36e5) * 36e5, k0 = Math.max(1, Math.round((now - run) / 36e5)), J = []; let c = null;
  for (let k = k0; k <= MG.heures; k++) { const p = paris(run + k * 36e5); if (!c || c.k !== p.k) { c = { k: p.k, p, h: [] }; J.push(c); } c.h.push({ i: k - 1, h: p.h }); } const L = J.filter((d, i) => d.h.length >= 20 || (i === 0 && d.h.length > 2)).slice(0, 6);
  return L.map((d, i) => { const ix = d.h.map(x => x.i), jr = d.h.filter(x => x.h >= 8 && x.h <= 17).map(x => x.i), de = jr.length ? jr : ix, S = a => sum(ix.map(i => a[i])), w = ix.map(i => s.r[2][i]), W = sum(w), nei = s.nei.map(S), r = s.r.map(S);
    const wm = ix.reduce((b, i) => s.r[2][i] > s.r[2][b] ? i : b, ix[0]);   // heure la plus arrosée du jour : limite pluie-neige du jour
    return { ...d, i, ix, i0: ix[0], i1: ix[ix.length - 1], nei, r, lim: W > .5 ? sum(ix.map((i, k) => s.lim[i] * w[k])) / W : moy(ix.map(i => s.lim[i])), ln: s.r[2][wm] >= .1 ? limS(s, wm) : null, lnb: s.r[2][wm] >= .1 ? (b => b.length ? Math.min(...b) : null)(ix.map(i => limB(s, i)).filter(v => v != null)) : null, iso: moy(de.map(i => s.iso[i])), t: Math.round(moy(de.map(i => s.t[0][i]))), tn: s.t.map(a => Math.min(...ix.map(i => a[i]))), tx: s.t.map(a => Math.max(...ix.map(i => a[i]))), g: Math.max(...de.map(i => s.g[0][i])), c: moy(de.map(i => s.c[i])), rj: sum(de.map(i => s.r[1][i])) }; }); }
// note simple et expliquée : soleil, vent en haut, neige qui tombe pendant les pistes, neige fraîche de la veille
const avis = (d, v) => { const f = v ? v.nei[1] : 0; if (d.g >= 80) return [0, 'Vent fort, remontées incertaines']; if (d.rj > 4) return [1, d.nei[1] > 2 ? 'Il neige, visibilité réduite' : 'Temps humide']; if (d.g >= 60) return [1, 'Venté en altitude']; if (d.c < .35) return [3, f > 5 ? 'Soleil et neige fraîche' : 'Grand soleil']; if (d.c < .7) return [2, f > 5 ? 'Éclaircies et neige fraîche' : 'Éclaircies']; return [d.rj > 1 ? 1 : 2, d.rj > 1 ? 'Quelques flocons' : 'Gris mais sec']; };
// limite pluie-neige à la station, à l'heure i de la prévision montagne : neige à 70 % du calcul local (lpn.json, lpnT, comme partout sur le site),
// sinon celle de montagne.json (au-delà d'AROME : thermomètre mouillé 0,7 °C des profils IFS, ~80 % de neige selon la règle de piFr, proche des 70 %)
// Bornée à LNI sous l'iso 0 de la station à la même heure (s.iso, affiché « 0 °C à … ») : lpnT vient d'AROME, s.iso du calcul montagne (voir capI)
const limS = (s, i) => { const v = lpnT(s.la, s.lo, Date.parse(MG.run) + (i + 1) * 36e5); return capI(v != null ? v : s.lim[i], s.iso && s.iso[i], null, null); };
// limite basse sous de fortes chutes par temps calme (montagne.py, « isothermie » : au-delà des 48 h d'AROME seulement) ; null si elle ne descend pas d'au moins 150 m
const limB = (s, i) => { const b = s.lb && s.lb[i]; if (b == null || b < 0) return null; const L = limS(s, i); return L != null && b <= L - 150 ? b : null; };
const MREG = { 'Alpes du Nord': ['Mont-Blanc', 'Chablais', 'Haut-Giffre', 'Aravis', 'Bauges', 'Beaufortain', 'Haute-Tarentaise', 'Vanoise', 'Maurienne', 'Haute-Maurienne', 'Belledonne', 'Chartreuse', 'Vercors', 'Grandes Rousses', 'Oisans'],
  'Alpes du Sud': ['Briançonnais', 'Queyras et Parpaillon', 'Queyras', 'Champsaur', 'Dévoluy', 'Ubaye', 'Mercantour', 'Haut-Var Haut-Verdon'], 'Pyrénées': ['Hautes-Pyrénées', 'Aure et Louron', 'Luchonnais', 'Haute-Ariège', 'Capcir', 'Cerdagne', 'Pays basque', 'Béarn', 'Couserans', 'Orlu-Saint-Barthélemy', 'Andorre'],
  'Massif central': ['Sancy', 'Cantal'], Jura: ['Jura'], Vosges: ['Vosges'] };
const regOf = s => Object.keys(MREG).find(r => MREG[r].includes(s.m)) || (s.lo < 3.5 && s.la < 44 ? 'Pyrénées' : s.la > 47.6 ? 'Vosges' : s.lo < 4 ? 'Massif central' : s.lo < 6.3 && s.la > 46 ? 'Jura' : s.la < 45 ? 'Alpes du Sud' : 'Alpes du Nord');
const nz = s => (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function prepMG() { if (!MG || MG._ok || !SKR) return; const run = Date.parse(MG.run); MG.i0 = cl(Math.round((MNOW() - run) / 36e5) - 1, 0, MG.heures - 1);
  for (const s of MG.stations) { s.r0 = regOf(s);
    // même station chez SkiRadar : même nom ou à moins de 5 km (celle qui donne ses hauteurs d'abord)
    const C = SKR.filter(k => k.la != null && (nz(k.n) === nz(s.n) || dkm(s.la, s.lo, k.la, k.lo) < 5)).sort((a, b) => (nz(a.n) !== nz(s.n) && !nz(a.n).includes(nz(s.n))) - (nz(b.n) !== nz(s.n) && !nz(b.n).includes(nz(s.n))) || (a.nh == null) - (b.nh == null) || dkm(s.la, s.lo, a.la, a.lo) - dkm(s.la, s.lo, b.la, b.lo));
    const k = C[0] || null; s.sk = k; s.h = k && k.nh != null ? (k.nb != null ? Math.max(k.nh, k.nb) : k.nh) : null; s.b = k && k.nh != null && k.nb != null ? Math.min(k.nh, k.nb) : null;
    s.J = jours(s); s.A = s.J.map((d, i) => avis(d, s.J[i - 1])); const Jv = s.J.length > 1 && s.J[0].h.length < 9 ? s.J.slice(1) : s.J; s.Jv = Jv;
    s.best = Jv.reduce((b, d) => s.A[d.i][0] > s.A[b][0] || (s.A[d.i][0] === s.A[b][0] && d.i && s.J[d.i - 1].nei[1] > (b ? s.J[b - 1].nei[1] : 0) + 3) ? d.i : b, Jv[0].i);
    s.a3 = Math.round(sum(s.nei[0].slice(MG.i0, MG.i0 + 72))); s.n0 = s.J[0] ? s.J[0].nei[0] : 0; s.lim0 = (s.J.find(d => d.ln) || {}).ln || null; }
  MG._ok = true; }
// bulletins de risque d'avalanche Météo-France (bra.json, une fois par heure) ; massif d'un point : contour qui le contient, sinon le plus proche (< 25 km)
let BRA = null, BRAP = null, BRAF = false; const chargeBRA = () => BRAP || (BRAP = fetch('d/bra.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => { BRA = o && Array.isArray(o.massifs) ? o : null; return BRA; }).catch(() => null).finally(() => { BRAF = true; }));
const dansPoly = (lo, la, a) => { let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const [xi, yi] = a[i], [xj, yj] = a[j]; if ((yi > la) !== (yj > la) && lo < (xj - xi) * (la - yi) / (yj - yi) + xi) d = !d; } return d; };
const massifDe = (la, lo) => { if (!BRA) return null; const M = BRA.massifs; const m = M.find(m => (m.p || []).some(a => dansPoly(lo, la, a))); if (m) return m; let b = null, bd = 25; for (const x of M) { const d = dkm(la, lo, x.la, x.lo); if (d < bd) { bd = d; b = x; } } return b; };
// neige au sol (naturelle) par niveau : départ du bulletin d'avalanche du massif (sinon hauteurs déclarées par la station), puis neige fraîche, tassement et fonte (neigesol.js)
const solS = s => { if (!window.NeigeSol || !BRAF) return null; if (s._sol !== undefined) return s._sol; const NS = window.NeigeSol, m = massifDe(s.la, s.lo), run = Date.parse(MG.run);
  const lv = s.z.map((z, a) => { const d = mesureDe(s, z) || NS.depart(m, z) || NS.departStation(s.sk, z); if (!d) return null; const i0 = d.t ? cl(Math.ceil((d.t - run) / 36e5) - 1, 0, MG.heures - 1) : 0;
    return { ...d, i0, hs: NS.evolue(d.hs, s.t[a], s.r[a], s.nei[a], i0).hs }; });
  return (s._sol = lv.some(Boolean) ? { lv, src: (lv.find(Boolean) || {}).src, t: (lv.find(Boolean) || {}).t, m } : null); };
// hauteur de neige mesurée par une station Météo-France (bra.json « mesures ») près de la station de ski et à l'altitude du niveau
const mesureDe = (s, z) => { const M = BRA && Array.isArray(BRA.mesures) ? BRA.mesures : []; let b = null, bs = 1e9;
  for (const x of M) { const d = dkm(s.la, s.lo, x[1], x[2]), dz = Math.abs(x[3] - z), t = Date.parse(x[5]); if (d > 15 || dz > 200 || x[4] == null || !(Date.now() - t < 6 * 36e5)) continue; const sc = d + dz / 20; if (sc < bs) { bs = sc; b = x; } }
  return b ? { hs: b[4], t: Date.parse(b[5]), src: 'mesure', nom: b[0], alt: b[3], cm: b[4] } : null; };
const ilya = t => { const h = Math.round((Date.now() - t) / 36e5); return h < 1 ? 'il y a moins d’une heure' : `il y a ${h}${NB}h`; };
const solA = (L, i) => L ? (L.src === 'mesure' && i <= L.i0 + 6 ? L.cm : L.hs[Math.max(i, L.i0)]) : null, cmS = v => v == null ? '—' : v < .5 ? '0' : v < 10 ? String(Math.round(v)) : String(Math.round(v / 5) * 5);
// heure du matin (8 h) d'un jour de la prévision montagne, ou l'heure actuelle pour aujourd'hui
const matin = (d, i0) => d.i === 0 ? i0 : (d.h.find(x => x.h === 8) || d.h[0]).i;
const fourM = (s, d) => { if (!s.f || !MG.fj) return null; const j = MG.fj.indexOf(isoP(Date.parse(MG.run) + (d.i0 + 1) * 36e5)); return j >= 0 && s.f[j] && s.f[j][0] != null ? s.f[j] : null; };
const cmF = (v, f) => { const q = f ? plQ(v, f[4], f[5]) : null; return q ? (q[0] ? `${q[0]} à ${q[1]}` : `jusqu’à ${q[1]}`) : cmx(v); };
const AVN = ['', 'Faible', 'Limité', 'Marqué', 'Fort', 'Très fort'], AVC = ['#C9D1DA', '#5CB85C', '#F2C318', '#F28B1E', '#E5413A', '#7A1E1E'];
const Av = ({ r, s = 34 }) => html`<span class="avb" style=${`width:${s}px;height:${s}px;font-size:${Math.round(s * .55)}px;background:${AVC[r || 0]};color:${r === 2 ? '#3A2E00' : '#fff'}`} aria-label=${r ? `risque ${r} sur 5, ${AVN[r].toLowerCase()}` : 'pas de bulletin'}>${r || '–'}</span>`;
const dJour = x => { if (!x) return ''; const p = paris(Date.parse(x)); return `${p.j} ${p.d}`; };
// rose des 8 orientations : secteurs dangereux en couleur
const Rose = ({ p, r }) => html`<svg viewBox="-50 -50 100 100" width="96" height="96" role="img" aria-label=${'Pentes les plus dangereuses : ' + (p && p.some(Boolean) ? ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].filter((_, i) => p[i]).join(', ') : 'aucune orientation particulière')}>
  ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((o, i) => { const a0 = (i * 45 - 22.5 - 90) * Math.PI / 180, a1 = (i * 45 + 22.5 - 90) * Math.PI / 180, R = 34, r0 = 10; const P = (a, rr) => `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
    return html`<path d=${`M${P(a0, r0)}L${P(a0, R)}A${R},${R} 0 0 1 ${P(a1, R)}L${P(a1, r0)}A${r0},${r0} 0 0 0 ${P(a0, r0)}Z`} fill=${p && p[i] ? AVC[Math.max(2, r || 2)] : '#EEF1F5'} stroke="#fff" stroke-width="1.5"/>`; })}
  ${['N', 'E', 'S', 'O'].map((t, i) => html`<text x=${[0, 44, 0, -44][i]} y=${[-40, 4, 48, 4][i]} text-anchor="middle" font-size="10" fill="#6B7684">${t}</text>`)}</svg>`;
const AvRisque = ({ m }) => m.r2 && m.alt ? html`<span><b>${m.r1}</b> sous ${NBm(m.alt)}${NB}m · <b>${m.r2}</b> au-dessus</span>` : html`<span><b>${AVN[m.rmax] || '—'}</b>${m.rmax ? ` partout` : ''}</span>`;
// encart complet d'un massif (page d'une station)
const AvMassif = ({ m }) => { const [plus, setPlus] = useState(false), nf = (m.nf && m.nf.j) || [], mx = Math.max(10, ...nf.map(x => x[2] || 0));
  return html`<section class="mcard avm"><div class="zjh"><h2>Risque d’avalanche · ${m.n}</h2><span class="mu sm">bulletin Météo-France du ${dJour(m.d)}, valable jusqu’au ${dJour(m.v)} ${m.v ? paris(Date.parse(m.v)).h + NB + 'h' : ''}</span></div>
    <div class="avg"><div class="avr"><${Av} r=${m.rmax} s=${56}/><div><b class="avt">${m.rmax ? `${m.rmax} · ${AVN[m.rmax]}` : 'Pas de bulletin'}</b><br/><span class="mu sm">${m.r2 && m.alt ? html`<b>${m.r1}</b> sous ${NBm(m.alt)}${NB}m, <b>${m.r2}</b> au-dessus` : 'sur tout le massif'}</span>${m.rj2 ? html`<br/><span class="xs mu">${dJour(m.dj2)} : ${m.rj2} · ${AVN[m.rj2].toLowerCase()}${m.rj2 < m.rmax ? ', en baisse' : m.rj2 > m.rmax ? ', en hausse' : ''}</span>` : ''}</div></div>
      <div class="avrose"><${Rose} p=${m.pentes} r=${m.rmax}/><span class="xs mu">${m.pentes && m.pentes.some(Boolean) ? 'pentes les plus exposées' : 'pas d’orientation particulière'}</span></div>
      <div class="avtx">${m.titre && html`<p class="avti">${m.titre.charAt(0) + m.titre.slice(1).toLowerCase()}</p>`}${m.naturel && html`<p class="sm"><b>Départs spontanés</b> · ${m.naturel}</p>`}${m.accidentel && html`<p class="sm"><b>Au passage d’un skieur</b> · ${m.accidentel}</p>`}${m.j2 && html`<p class="sm mu">${m.j2}</p>`}</div></div>
    <div class="avg2">${m.enn && html`<div><h3>Enneigement observé</h3><table class="avtab"><thead><tr><th/><th>Nord</th><th>Sud</th></tr></thead><tbody>${[...m.enn.niv].reverse().map(([a, n, s2]) => html`<tr><td>${NBm(a)}${NB}m</td><td><b>${n ?? '—'}</b>${n != null ? ' cm' : ''}</td><td><b>${s2 ?? '—'}</b>${s2 != null ? ' cm' : ''}</td></tr>`)}</tbody></table><span class="xs mu">neige continue dès ${NBm(m.enn.nord)}${NB}m au nord, ${NBm(m.enn.sud)}${NB}m au sud</span></div>`}
      ${nf.length > 0 && html`<div><h3>Neige fraîche à ${NBm(m.nf.alt)}${NB}m</h3><div class="avnf">${nf.map(([d, a, b]) => html`<div><span class="avbar"><i style=${`height:${Math.round((b || 0) / mx * 100)}%`}/></span><b class="xs">${b ? (a !== b ? `${a}-${b}` : b) : '0'}</b><span class="xs mu">${paris(Date.parse(d + 'T12:00:00Z')).j.slice(0, 3)}</span></div>`)}</div><span class="xs mu">cm en 24 h ; le dernier jour est prévu</span></div>`}
      ${m.qualite && html`<div class="avq"><h3>Qualité de la neige</h3><p class="sm">${plus ? m.qualite : m.qualite.slice(0, 220) + (m.qualite.length > 220 ? '…' : '')}</p>${m.qualite.length > 220 && html`<button type="button" class="lk sm" onClick=${() => setPlus(!plus)}>${plus ? 'Moins' : 'Lire la suite'}</button>`}</div>`}</div>
    <p class="xs mu avsrc">Source : Météo-France, bulletin d’estimation du risque d’avalanche. Lisez le <a class="lk" href=${`https://meteofrance.com/meteo-montagne`} target="_blank" rel="noopener">bulletin officiel complet ↗</a> avant toute sortie hors piste.</p></section>`; };
// accueil Montagne : tous les massifs, par région
const AvListe = () => { if (!BRA) return null; const R = {}; for (const m of BRA.massifs) (R[m.reg || 'Autres'] = R[m.reg || 'Autres'] || []).push(m);
  return html`<section class="mcard avl"><div class="zjh"><h2>Risque d’avalanche aujourd’hui</h2><span class="mu sm">par massif, d’après les bulletins Météo-France</span></div>
    ${Object.keys(R).sort().map(k => html`<div class="avlr"><h3>${k}</h3><div class="avlc">${R[k].sort((a, b) => (b.rmax || 0) - (a.rmax || 0) || a.n.localeCompare(b.n)).map(m => html`<span class="avch" title=${m.r2 && m.alt ? `${m.r1} sous ${m.alt} m, ${m.r2} au-dessus` : ''}><${Av} r=${m.rmax} s=${22}/>${m.n}</span>`)}</div></div>`)}
    <p class="xs mu">1 faible · 2 limité · 3 marqué · 4 fort · 5 très fort (échelle européenne). Lisez le <a class="lk" href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">bulletin officiel ↗</a> avant toute sortie hors piste.</p></section>`; };
const chargeMG = () => MG && MG._ok ? Promise.resolve() : Promise.all([MG ? MG : fetch('d/montagne.json', { cache: 'no-cache' }).then(r => r.json()), SKR ? SKR : fetch('d/skiradar.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { s: [] }).then(o => (o && o.s) || []).catch(() => [])])
  .then(([m, k]) => { if (!MG) MG = m; SKR = k; prepMG(); });
const MFAV = () => mem('stations-suivies', []);
// couleurs : neige au sol en bleus, neige à venir en violets
const ccol = v => v >= 30 ? '#3F249A' : v >= 15 ? '#5B3FC4' : v >= 8 ? '#8B74E0' : v >= 3 ? '#B9AAF0' : v >= 1 ? '#DDD5F8' : '#EEF1F5';
const scol = v => v == null ? '#E3E7EC' : v >= 150 ? '#0A3E91' : v >= 100 ? '#1257C2' : v >= 60 ? '#3B82E3' : v >= 30 ? '#8CB8F2' : v >= 1 ? '#CFE0FA' : '#EEF1F5';
const tcol = c => ['#3F249A', '#5B3FC4', '#8B74E0', '#0A3E91', '#1257C2', '#3B82E3'].includes(c) ? '#fff' : '#0C1522';
const Pas = ({ c, children }) => html`<span class="mq" style=${`background:${c};color:${tcol(c)}`}>${children}</span>`;
const SKL = s => s.sk && s.sk.u ? s.sk.u : 'https://skiradar.fr';
// carte des montagnes : fond relief clair, pastilles par massif écartées pour ne pas se chevaucher
const MB = { n: 48.6, s: 42.25, w: -1.9, e: 8.0 }, MPW = 776, MPH = 776 / 1.0934, myM = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)),
  mpx = (la, lo) => [(lo - MB.w) / (MB.e - MB.w) * MPW, (myM(MB.n) - myM(la)) / (myM(MB.n) - myM(MB.s)) * MPH];
function ecarte(it) { for (let n = 0; n < 400; n++) { for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) { const a = it[i], b = it[j], ox = (a.w + b.w) / 2 + 3 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 3 - Math.abs(a.y - b.y);
      if (ox > 0 && oy > 0) { if (ox < oy * 1.6) { const d = ox / 2 * (a.x >= b.x ? 1 : -1); a.x += d; b.x -= d; } else { const d = oy / 2 * (a.y >= b.y ? 1 : -1); a.y += d; b.y -= d; } } }
    for (const o of it) { o.x += (o.ax - o.x) * .02; o.y += (o.ay - o.y) * .02; o.x = cl(o.x, o.w / 2 + 2, MPW - o.w / 2 - 2); o.y = cl(o.y, o.h / 2 + 2, MPH - o.h / 2 - 2); } } return it; }
const PCT = (x, y) => `left:${(x / MPW * 100).toFixed(2)}%;top:${(y / MPH * 100).toFixed(2)}%`;
function CarteMont({ lay, setLay }) { const ms = {}; for (const s of MG.stations) (ms[s.m] = ms[s.m] || []).push(s);
  const it = MG._it || (MG._it = {}), cou = k => it[k] || (it[k] = ecarte(Object.entries(ms).map(([m, L]) => { const [ax, ay] = mpx(moy(L.map(x => x.la)), moy(L.map(x => x.lo)));
    const H = L.filter(x => x.h != null), top = k === 'sol' ? (H.length ? H.reduce((a, b) => b.h > a.h ? b : a) : null) : L.reduce((a, b) => b.a3 > a.a3 ? b : a), v = k === 'sol' ? (top ? top.h : null) : top.a3, t = v == null ? '—' : k === 'sol' ? String(v) : v ? '+' + v : '0', big = v != null && v >= (k === 'sol' ? 100 : 10);
    return { m, ax, ay, x: ax, y: ay, w: (big ? 16 : 14) + 8 * t.length, h: big ? 32 : 27, t, c: k === 'sol' ? scol(v) : ccol(v), big, nd: v == null, id: (top || L[0]).id }; })));
  const P = cou(lay), R = Object.keys(MREG).map(r => { const L = MG.stations.filter(s => s.r0 === r); if (!L.length) return null; const [x, y] = mpx(moy(L.map(s => s.la)), moy(L.map(s => s.lo))), H = L.filter(s => s.h != null), v = lay === 'sol' ? (H.length ? Math.max(...H.map(s => s.h)) : null) : Math.max(...L.map(s => s.a3)), c = lay === 'sol' ? scol(v) : ccol(v);
    return { r, x: x + MPW * ({ Jura: -.07, 'Alpes du Nord': .03 }[r] || 0), y: y + MPH * ({ 'Alpes du Nord': -.02, 'Alpes du Sud': .04, Jura: -.03 }[r] || 0), t: v == null ? '—' : lay === 'sol' ? v + ' cm' : '+' + v + ' cm', c }; }).filter(Boolean);
  const LAB = [['Alpes du Nord', 45.95, 6.4, -150], ['Alpes du Sud', 44.35, 6.6, -140], ['Pyrénées', 42.55, 0.4, 0], ['Massif central', 45.3, 2.85, -125], ['Jura', 46.5, 6.1, -54], ['Vosges', 48.0, 6.95, -70]];
  const LS = [[10, '1–30'], [40, '30–60'], [80, '60–100'], [120, '100–150'], [160, '150 cm et +'], [null, 'non communiqué']], LA = [[0, '0'], [2, '1–3'], [5, '3–8'], [10, '8–15'], [20, '15–30'], [40, '30 cm et +']];
  return html`<div class="zmc"><div class="mtabs" role="tablist"><button type="button" role="tab" aria-selected=${lay === 'sol'} onClick=${() => setLay('sol')}>Neige au sol</button><button type="button" role="tab" aria-selected=${lay === 'av'} onClick=${() => setLay('av')}><span class="dk">Neige à venir · 3 jours</span><span class="zph">À venir</span></button><button type="button" class="soon" disabled>Avalanche <em>bientôt</em></button></div>
    <div class="mmap"><img src="img/mt_fr.webp" alt="" loading="lazy"/><div class="dA"><svg class="ll" viewBox=${`0 0 ${MPW} ${MPH.toFixed(0)}`} preserveAspectRatio="none">${P.filter(o => Math.hypot(o.x - o.ax, o.y - o.ay) > 9).map(o => html`<line x1=${o.ax} y1=${o.ay} x2=${o.x} y2=${o.y}/>`)}</svg>
      ${P.map(o => html`<span class="dot" style=${PCT(o.ax, o.ay)}/>`)}${P.map(o => html`<a href=${'#montagne-' + o.id} class=${'pm' + (o.big ? ' zbig' : '') + (o.nd ? ' nd' : '')} style=${PCT(o.x, o.y) + `;background:${o.c};color:${o.nd ? '#8A95A3' : tcol(o.c)}`} title=${o.m}>${o.t}</a>`)}
      ${LAB.map(([n, la, lo, dx]) => { const [x, y] = mpx(la, lo); return html`<span class="ml" style=${PCT(x + dx, y)}>${n}</span>`; })}</div>
      <div class="pA">${R.map(o => html`<span class="zpr" style=${PCT(o.x, o.y)}><b style=${`background:${o.c};color:${tcol(o.c)}`}>${o.t}</b><i>${o.r}</i></span>`)}</div></div>
    <div class="leg">${lay === 'sol' ? html`<span class="lt">En haut des pistes<span class="dk"> · la station la plus enneigée de chaque massif</span></span>${LS.map(([v, t]) => html`<span><i style=${'background:' + scol(v)}/>${t}</span>`)}` : html`<span class="lt">Neige fraîche en haut, sur 3 jours<span class="dk"> · le maximum de chaque massif</span></span>${LA.map(([v, t]) => html`<span><i style=${'background:' + ccol(v)}/>${t}</span>`)}`}</div></div>`; }
const Top5 = ({ L, val, unit, col, title, note, sub }) => { const mx = Math.max(1, ...L.map(val)); return html`<section class="mcard t5"><h2>${title}</h2><p class="mu sm">${note}</p><ol>${L.map((s, i) => html`<li><a href=${'#montagne-' + s.id}><span class="zrk">${i + 1}</span><span class="nm"><strong>${s.n}</strong><span class="mu">${sub(s)}</span></span><span class="br"><i style=${`width:${Math.max(4, val(s) / mx * 100).toFixed(0)}%;background:${col}`}/></span><strong class="zv">${unit(val(s))}</strong></a></li>`)}</ol></section>`; };
const NC = html`<span class="nc">non communiqué</span>`;
const Pistes = ({ s }) => { const k = s.sk; if (!k || k.po == null || !k.pt) return NC; if (k.po === 0) return html`<span class="mu">fermé</span>`; return html`<b>${k.po}</b><span class="mu"> / ${k.pt}</span>`; };
const jourCourt = (s, i) => { const d = s.J[i]; return !d ? '' : i === 0 ? 'aujourd’hui' : d.p.j; };
function MontAccueil({ c }) { const [, up] = useState(0), [lay, setLay] = useState('sol'), [q, setQ] = useState(''), [tri, setTri] = useState('reg'), [ouv, setOuv] = useState({ 'Alpes du Nord': 1 }), [tout, setTout] = useState({});
  useEffect(() => { chargeBRA().then(() => up(x => x + 1)); }, []);
  useEffect(() => { chargeMG().then(() => up(x => x + 1)).catch(console.warn); }, []); if (!MG || !MG._ok) return html`<p style="padding:30px 32px">La montagne se charge…</p>`;
  const S = MG.stations, H = S.filter(s => s.h != null).sort((a, b) => b.h - a.h), A = [...S].sort((a, b) => b.a3 - a.a3), T0 = [...S].sort((a, b) => b.n0 - a.n0)[0], fav = MFAV().map(id => S.find(s => s.id === id)).filter(Boolean);
  const pres = c ? S.reduce((b, s) => dkm(c.la, c.lo, s.la, s.lo) < dkm(c.la, c.lo, b.la, b.lo) ? s : b) : null, presOk = pres && dkm(c.la, c.lo, pres.la, pres.lo) < 150;
  // grand soleil : le jour le plus souvent « meilleur » parmi les stations, s'il est ensoleillé
  const cpt = {}; for (const s of S) if (s.best > 0 && s.A[s.best][0] === 3) cpt[s.J[s.best].p.k] = (cpt[s.J[s.best].p.k] || 0) + 1; const kb = Object.keys(cpt).sort((a, b) => cpt[b] - cpt[a])[0], jb = kb && cpt[kb] >= S.length / 3 ? S[0].J.find(d => d.p.k === kb) : null;
  const fin = S[0].J[Math.min(3, S[0].J.length - 1)].p.j, t1 = T0.n0 >= 2 ? 'Encore de la neige aujourd’hui' : A[0].a3 >= 5 ? `De la neige d’ici ${fin}` : 'Pas de neige en vue', h1 = t1 + (jb ? `, puis grand soleil ${jb.p.j}` : '');
  const sub = `${T0.n0 >= 1 ? `Jusqu’à ${Math.round(T0.n0)}${NB}cm en haut à ${T0.n} d’ici ce soir.` : A[0].a3 >= 1 ? `Jusqu’à ${A[0].a3}${NB}cm d’ici ${fin} à ${A[0].n}.` : ''}${H.length ? ` Le plus de neige au sol : ${H[0].h}${NB}cm à ${H[0].n}.` : ''}`;
  const res = q.trim().length >= 2 ? S.filter(s => nz(s.n).includes(nz(q)) || nz(s.m).includes(nz(q))).slice(0, 8) : [];
  const RI = Object.keys(MREG).map(r => { const L = S.filter(s => s.r0 === r); if (!L.length) return null; const Hs = L.filter(s => s.h != null), lims = L.map(s => s.J[0] && s.J[0].ln).filter(Boolean).sort((a, b) => a - b), bj = {}; L.forEach(s => { bj[s.best] = (bj[s.best] || 0) + 1; }); const b = +Object.keys(bj).sort((x, y) => bj[y] - bj[x])[0];
    return { r, L, sol: Hs.length ? Hs.reduce((x, y) => y.h > x.h ? y : x) : null, av: L.reduce((x, y) => y.a3 > x.a3 ? y : x), lim: lims.length ? lims[lims.length >> 1] : null, b, cj: moy(L.map(s => (s.J[b] || s.J[0]).c)) }; }).filter(Boolean);
  const ligne = s => { const k = s.sk || {}; const alt = k.ab && k.as ? `${NBm(k.ab)}–${NBm(k.as)}${NB}m` : `${NBm(s.z[2])}–${NBm(s.z[0])}${NB}m`;
    return html`<tr onClick=${() => go('montagne-' + s.id)}><td><strong>${s.n}</strong><span class="mu sm"> ${s.m}</span></td><td class="mu c2">${alt}</td><td>${s.h == null ? NC : html`<${Pas} c=${scol(s.h)}>${s.h}</${Pas}>${s.b != null ? html` <span class="mu">/ ${s.b}${NB}cm</span>` : html` <span class="mu">cm</span>`}`}</td><td><${Pistes} s=${s}/></td>
      <td class="c5"><${Pas} c=${ccol(s.a3)}>${s.a3 ? '+' + s.a3 : '0'}</${Pas}></td><td class="c6">${s.lim0 ? 'dès ' + m100(s.lim0) : html`<span class="mu">sec</span>`}</td><td class="zgo">›</td></tr>`; };
  const corps = tri === 'pistes' ? html`<tbody>${S.filter(s => s.sk && s.sk.po != null && s.sk.pt).sort((a, b) => b.sk.po / b.sk.pt - a.sk.po / a.sk.pt || b.sk.po - a.sk.po).map(ligne)}</tbody>` : tri === 'fav' ? html`<tbody>${fav.length ? fav.map(ligne) : html`<tr><td colspan="7" class="mu">Pas encore de station suivie : touche l’étoile sur la page d’une station.</td></tr>`}</tbody>`
    : RI.map(o => { const L = [...o.L].sort((a, b) => (a.h == null) - (b.h == null) || (b.h || 0) - (a.h || 0)); return ouv[o.r] ? html`<tbody><tr class="rh" onClick=${() => setOuv({ ...ouv, [o.r]: 0 })}><th colspan="7">${o.r} <span class="zgo">⌃</span></th></tr>${(tout[o.r] ? L : L.slice(0, 9)).map(ligne)}${L.length > 9 && !tout[o.r] ? html`<tr class="rm"><td colspan="7"><button type="button" class="more" onClick=${() => setTout({ ...tout, [o.r]: 1 })}>Voir les ${L.length} stations · ${o.r}</button></td></tr>` : ''}</tbody>`
      : html`<tbody><tr class="rc" onClick=${() => setOuv({ ...ouv, [o.r]: 1 })}><th colspan="7"><span>${o.r}</span><span class="mu sm">${L.length} station${L.length > 1 ? 's' : ''}${o.sol ? ` · jusqu’à ${o.sol.h}${NB}cm au sol` : ''}</span><span class="zgo">›</span></th></tr></tbody>`; });
  const rel = SKR.map(k => k.rl).filter(Boolean).sort().pop();
  // mer de nuages aujourd'hui ou demain (en journée)
  const MER = S.map(s => ({ s, e: merJours(s)[0] })).filter(x => x.e && x.e.d.i <= 1).sort((a, b) => a.e.d.i - b.e.d.i || (a.s.r0 > b.s.r0) - (a.s.r0 < b.s.r0) || a.e.z - b.e.z);
  const merC = (s, z) => z <= s.z[2] + 50 ? html`soleil sur les pistes, nuages sous <b>${m100(z)}</b>` : z >= s.z[0] - 50 ? html`gris sur le domaine, nuages jusqu’à <b>${m100(z)}</b>` : html`soleil au-dessus de <b>${m100(z)}</b>, gris en bas`;
  return html`<main class="mtn wrap"><div class="mhd"><div class="mtt"><h1>${h1}</h1><p class="sub">${sub}</p></div>
    <div class="msr"><label class="srch"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#536070" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input placeholder="Chercher une station" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Chercher une station de ski"/></label>${res.length > 0 && html`<div class="msl">${res.map(s => html`<a href=${'#montagne-' + s.id}><strong>${s.n}</strong><span class="mu sm">${s.m}${s.h != null ? ` · ${s.h}${NB}cm au sol` : ''}</span></a>`)}</div>`}${q.trim().length >= 2 && !res.length && html`<div class="msl"><span class="mu sm" style="padding:10px 14px;display:block">Aucune station de ce nom parmi les ${S.length} suivies.</span></div>`}</div>
    <div class="fav"><span class="mu sm">Mes stations</span>${fav.map(s => html`<a class="chip" href=${'#montagne-' + s.id}>★ ${s.n} ${s.h != null ? html`<b>${s.h}${NB}cm</b>` : s.a3 ? html`<b class="mu" style="font-weight:500">+${s.a3}${NB}cm à venir</b>` : ''}</a>`)}${presOk && !fav.includes(pres) && html`<a class="chip ghost" href=${'#montagne-' + pres.id}>Près de ${c.n} : ${pres.n}</a>`}${!fav.length && !presOk && html`<span class="mu sm">touche l’étoile d’une station pour la retrouver ici</span>`}</div></div>
    <div class="mgrid"><div><${CarteMont} lay=${lay} setLay=${setLay}/></div><aside>
      <${Top5} L=${H.slice(0, 5)} val=${s => s.h} unit=${v => `${v}${NB}cm`} col="#3B82E3" title="Le plus de neige" note="En haut des pistes, d’après les stations" sub=${s => { const k = s.sk; return k && k.po && k.pt ? `${s.m} · ${k.po}/${k.pt} pistes` : s.b != null ? `${s.m} · en bas ${s.b}${NB}cm` : s.m; }}/>
      <${Top5} L=${A.slice(0, 5)} val=${s => s.a3} unit=${v => `+${v}${NB}cm`} col="#5B3FC4" title="Où il va le plus neiger" note="En haut des pistes, sur 3 jours" sub=${s => `${s.m} · ${NBm(s.z[0])}${NB}m`}/></aside></div>
    <section class="msec"><h2>Par région</h2><p class="mu sm">Le plus de neige au sol et à venir, où la pluie se change en neige aujourd’hui, et le meilleur jour pour skier (soleil, peu de vent, neige fraîche).</p>
      <div class="rgs">${RI.map(o => html`<button type="button" class="rg2" onClick=${() => { setTri('reg'); setOuv({ ...ouv, [o.r]: 1 }); setTimeout(() => { const e = document.querySelector('.mall'); e && e.scrollIntoView({ behavior: 'smooth' }); }, 30); }}><div class="rgh"><strong>${o.r}</strong><span class="mu sm">${o.L.length} station${o.L.length > 1 ? 's' : ''}</span></div><dl>
        <div><dt>Au sol</dt><dd>${o.sol ? html`<b class="bl2">${o.sol.h}${NB}cm</b> <span class="mu">à ${o.sol.n}</span>` : NC}</dd></div>
        <div><dt>À venir</dt><dd>${o.av.a3 ? html`<b class="vi2">+${o.av.a3}${NB}cm</b> <span class="mu">à ${o.av.n}</span>` : html`<span class="mu">pas de neige</span>`}</dd></div>
        <div><dt>Pluie-neige</dt><dd>${o.lim ? html`neige dès <b>${m100(o.lim)}</b>` : html`<span class="mu">temps sec</span>`}</dd></div>
        <div><dt>Pour skier</dt><dd><span class="sk"><${Ic} n=${o.cj < .35 ? 'soleil' : 'eclaircies'} s=${20}/><b>${jourCourt(o.L[0], o.b)}</b></span></dd></div></dl></button>`)}</div></section>
    ${MER.length > 0 && html`<section class="msec merl"><h2>Mer de nuages</h2><p class="mu sm">Grisaille dans les vallées, soleil plus haut. D’après AROME (Météo-France), le satellite pour l’heure en cours et les bulletins avalanche.</p>
      <div class="merg">${MER.slice(0, 12).map(({ s, e }) => html`<a class="mcard" href=${'#montagne-' + s.id}><span dangerouslySetInnerHTML=${{ __html: merSvg(s, e.z, 64, 46) }}/><span class="mern"><strong>${s.n}</strong><span class="sm">${merC(s, e.z)}</span><span class="xs mu">${merQuand(e)} · ${s.m}</span></span></a>`)}</div>${MER.length > 12 ? html`<p class="xs mu">et ${MER.length - 12} autre${MER.length > 13 ? 's' : ''} station${MER.length > 13 ? 's' : ''}</p>` : ''}</section>`}
    ${BRA ? html`<${AvListe}/>` : html`<section class="mava"><span class="avi">!</span><div><strong>Risque d’avalanche</strong><p class="mu sm">Bulletins en cours de chargement. Lisez le bulletin officiel avant toute sortie hors piste.</p></div><a class="mbtn" href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">Bulletins Météo-France ↗</a></section>`}
    <section class="mall"><div class="allh"><h2>Toutes les stations</h2><div class="mtabs sm2">${[['reg', 'Par région'], ['pistes', 'Le plus de pistes ouvertes'], ['fav', 'Favoris']].map(([k, t]) => html`<button type="button" aria-selected=${tri === k} onClick=${() => setTri(k)}>${t}</button>`)}</div></div>
      <p class="zph zphl mu sm">Neige au sol en haut / en bas · pistes ouvertes</p><table class="tb"><thead><tr><th>Station</th><th class="c2">Altitudes</th><th>Neige au sol <span class="mu">haut / bas</span></th><th>Pistes ouvertes</th><th class="c5">À venir · 3 j</th><th class="c6">Pluie-neige</th><th></th></tr></thead>${corps}</table>
      <p class="mu sm znt">Hauteurs de neige et pistes : déclarations des stations relayées par <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a>${rel ? `, relevées jusqu’au ${paris(Date.parse(rel)).d} ${paris(Date.parse(rel)).m}` : ''}. Prévisions : Météo-France (AROME) et IFS (ECMWF), ${paris(Date.parse(MG.run)).j} ${paris(Date.parse(MG.run)).d} à ${paris(Date.parse(MG.run)).h}${NB}h. Neige au sol vue par satellite : NASA (VIIRS).</p></section></main>`; }
// petite coupe : pluie en bas, neige au-dessus de la limite, 0 °C en tirets, les trois altitudes de la station
const coupeSvg = (s, w, h, L, iso, mz) => { const z0 = Math.min(s.z[2], L || 9e9, iso, mz ? mz - 200 : 9e9) - 250, z1 = Math.max(s.z[0], iso) + 150, Y = z => 6 + (h - 14) * (z1 - z) / (z1 - z0), xL = 4, xR = w - 4, X = f => xL + (xR - xL) * f;
  const pf = [0, .2, .38, .52, .64, .76, .88, 1], zs = pf.map(f => z0 + 100 + (s.z[0] - z0 - 100) * Math.pow(f, 1.25)), poly = pf.map((f, k) => `${X(f).toFixed(1)},${Y(zs[k]).toFixed(1)}`).join(' '), Ls = L || z1 + 999;
  const at = z => { for (let k = 1; k < zs.length; k++) if (zs[k] >= z) return pf[k - 1] + (pf[k] - pf[k - 1]) * (z - zs[k - 1]) / (zs[k] - zs[k - 1]); return 1; };
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block" role="img" aria-label="${L ? 'Pluie sous ' + Math.round(L / 100) * 100 + ' m, neige au-dessus' : 'Coupe de la station'}">` +
    (L ? `<rect x="${xL}" y="${Y(Math.max(L, z0)).toFixed(1)}" width="${xR - xL}" height="${(Y(z0) - Y(Math.max(L, z0))).toFixed(1)}" fill="#E4EEFC"/><rect x="${xL}" y="${Y(z1).toFixed(1)}" width="${xR - xL}" height="${(Y(Math.min(L, z1)) - Y(z1)).toFixed(1)}" fill="#EFEBFC"/><text x="${xL + 6}" y="${Math.min(h - 6, Y(L) + 15).toFixed(1)}" font-size="11.5" fill="#2A64C4" font-weight="600">pluie</text><text x="${xL + 6}" y="${Math.max(16, Y(L) - 6).toFixed(1)}" font-size="11.5" fill="#5B3FC4" font-weight="600">neige</text><line x1="${xL}" x2="${xR}" y1="${Y(L).toFixed(1)}" y2="${Y(L).toFixed(1)}" stroke="#5B3FC4" stroke-width="1.6"/>` : '') +
    `<line x1="${xL}" x2="${xR}" y1="${Y(iso).toFixed(1)}" y2="${Y(iso).toFixed(1)}" stroke="#F08A1D" stroke-dasharray="4 3" stroke-width="1.3"/><polygon points="${poly} ${X(1).toFixed(1)},${h} ${X(0).toFixed(1)},${h}" fill="#CBD3DC"/><polyline points="${poly}" fill="none" stroke="#8C98A6" stroke-width="1.3"/>` +
    `<polyline points="${pf.map((f, k) => zs[k] >= Ls - 20 ? `${X(f).toFixed(1)},${(Y(zs[k]) - 1).toFixed(1)}` : '').filter(Boolean).join(' ')}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
    (mz && mz > z0 && mz < z1 ? `<rect x="${xL}" y="${Y(mz).toFixed(1)}" width="${xR - xL}" height="${(h - Y(mz)).toFixed(1)}" fill="#D5DBE2" opacity=".78"/><line x1="${xL}" x2="${xR}" y1="${Y(mz).toFixed(1)}" y2="${Y(mz).toFixed(1)}" stroke="#8C98A6" stroke-width="1.2"/><text x="${xR - 4}" y="${Math.min(h - 4, Y(mz) + 13).toFixed(1)}" font-size="11" fill="#536070" text-anchor="end">nuages</text>` : '') +
    s.z.map(z => `<circle cx="${X(at(z)).toFixed(1)}" cy="${Y(z).toFixed(1)}" r="3.6" fill="#0C1522"/>`).join('') + '</svg>'; };
// heure par heure : trois courbes de température (sommet, milieu, bas), neige au sommet, rafales
const grapheMont = (s, i0, w, h, mob) => { const n = Math.min(mob ? 36 : 48, MG.heures - i0), I = Array.from({ length: n }, (_, j) => i0 + j), x0 = mob ? 34 : 118, x1 = w - 10, X = j => x0 + (x1 - x0) * j / (n - 1), run = Date.parse(MG.run);
  const T = s.t.map(a => I.map(i => a[i])), tmin = Math.floor(Math.min(...T.flat())) - 1, tmax = Math.ceil(Math.max(...T.flat())) + 1, Y = t => 26 + (h - 92) * (tmax - t) / (tmax - tmin), col = ['#0B3D91', '#1E6FD9', '#6FA8F2'], nom = ['Sommet', 'Milieu', 'Bas'], o = [`<svg width="100%" viewBox="0 0 ${w} ${h}" style="display:block" role="img" aria-label="Températures et neige heure par heure">`];
  if (tmin < 0 && 0 < tmax) o.push(`<line x1="${x0}" x2="${x1}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="#F08A1D" stroke-dasharray="4 4"/><text x="${x1}" y="${(Y(0) - 5).toFixed(1)}" font-size="11" fill="#C56A10" text-anchor="end">0 °C</text>`);
  T.forEach((a, k) => o.push(`<polyline points="${a.map((t, j) => `${X(j).toFixed(1)},${Y(t).toFixed(1)}`).join(' ')}" fill="none" stroke="${col[k]}" stroke-width="2.4"/>`));
  if (!mob) { const ly = T.map((a, k) => [Y(a[0]) + 4, k]).sort((p, q) => p[0] - q[0]); for (let q = 1; q < 3; q++) if (ly[q][0] - ly[q - 1][0] < 14) ly[q][0] = ly[q - 1][0] + 14; ly.forEach(([y, k]) => o.push(`<text x="${x0 - 8}" y="${y.toFixed(1)}" font-size="12" fill="${col[k]}" text-anchor="end" font-weight="600">${nom[k]} ${fr(Math.round(T[k][0]))}°</text>`)); }
  const yb = h - 40; o.push(`<line x1="${x0}" x2="${x1}" y1="${yb}" y2="${yb}" stroke="#E6EAF0"/>`);
  I.forEach((i, j) => { const v = s.nei[0][i]; if (v >= .05) { const hh = Math.min(34, v * 30); o.push(`<rect x="${(X(j) - 3).toFixed(1)}" y="${(yb - hh).toFixed(1)}" width="6" height="${hh.toFixed(1)}" rx="1.5" fill="#8E7BE0"/>`); } });
  for (let j = 0; j < n; j += mob ? 6 : 3) { const p = paris(run + (I[j] + 1) * 36e5), lab = p.h === 0 ? court(p).split(' ')[0] : `${p.h}${NB}h`; o.push(`<text x="${X(j).toFixed(1)}" y="${h - 20}" font-size="11.5" fill="${p.h === 0 ? '#141B24' : '#536070'}" font-weight="${p.h === 0 ? 600 : 400}" text-anchor="middle">${lab}</text>`); if (j % (mob ? 12 : 6) === 0) o.push(`<text x="${X(j).toFixed(1)}" y="${h - 4}" font-size="11" fill="#141B24" text-anchor="middle" font-weight="600">${Math.round(s.g[0][I[j]])}</text>`); }
  if (!mob) o.push(`<text x="${x0 - 8}" y="${yb - 4}" font-size="11" fill="#5B3FC4" text-anchor="end">neige au sommet</text><text x="${x0 - 8}" y="${h - 4}" font-size="11" fill="#536070" text-anchor="end">rafales km/h</text>`);
  return o.join('') + '</svg>'; };
/* mer de nuages (« soleil au-dessus de ~1 600 m, grisaille dessous »). Trois sources, chacune à sa place :
   - AROME 1 km (montagne.json « mer », 48 h) : les points du modèle autour de la station, classés par altitude, servent de sonde verticale ;
   - le satellite (sat.json « mont », toutes les 5 à 15 min) : nuages bas en bas, clair en haut, pour l'heure en cours ;
   - le bulletin avalanche Météo-France (bra.json, altitude de la mer de nuages par massif et par tranche de 6 h) : garde-fou et relais au-delà.
   Règle : ces sources peuvent griser une altitude, jamais y retirer un nuage bas ou un brouillard. */
const PISOF = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }), PISOC = new Map();
// heure de Paris « AAAA-MM-JJTHH » ; un seul formateur et un cache (avant : toLocaleString créait un formateur à chaque appel)
const PISO = ms => { let r = PISOC.get(ms); if (r === undefined) { const o = {}; for (const p of PISOF.formatToParts(new Date(ms))) o[p.type] = p.value; r = `${o.year}-${o.month}-${o.day}T${o.hour}`; if (PISOC.size > 2000) PISOC.clear(); PISOC.set(ms, r); } return r; };
const msH = i => Date.parse(MG.run) + (i + 1) * 36e5;
// bulletin : chaque échéance (6 h, 12 h, 18 h, 0 h, heure de Paris) vaut pour les 3 heures avant et après ; -1 ou absent = pas de mer de nuages annoncée
let MASB = null, MASC = {}; const massifSt = s => { if (!BRA) return null; if (MASB !== BRA) { MASB = BRA; MASC = {}; } return s.id in MASC ? MASC[s.id] : (MASC[s.id] = massifDe(s.la, s.lo)); };
const merBRA = (s, i) => { const m = massifSt(s); if (!m || !Array.isArray(m.meteo)) return 0; const t = Date.parse(PISO(msH(i)) + ':00Z');   // heures de Paris comparées entre elles
  for (const e of m.meteo) { const te = Date.parse(String(e[0]).slice(0, 13) + ':00Z'); if (Math.abs(t - te) <= 3 * 36e5 - 1) return e[7] > 0 ? e[7] : 0; } return 0; };
// satellite : seulement s'il a moins de 75 min
const merSat = s => { const M = SATJ && SATJ.mont; if (!M || !M.s || !M.t) return null; const ag = Date.now() - Date.parse(M.t); return ag < 75 * 6e4 && ag > -6e5 ? M.s[s.id] || null : null; };
// sommet de la mer de nuages à l'heure i : satellite (heure en cours), sinon AROME, sinon bulletin ; src dit d'où il vient
const merZ = (s, i) => { const o = i <= MG.i0 + 1 ? merSat(s) : null; if (o && o.z) return { z: o.z, src: 'sat' }; const a = s.mer && s.mer[i] > 0 ? s.mer[i] : 0; if (a) return { z: a, src: 'arome' }; const b = merBRA(s, i);
  // bulletin seul (massif entier, tranche de 6 h) : pas retenu pour l'heure en cours si le satellite, récent, voit le bas de la station dégagé
  return b && !(o && o.n && o.n[2] && o.n[2][0] < .3 && s.z[2] < b) ? { z: b, src: 'bra' } : null; };
// nébulosité à l'altitude a (0 sommet, 1 milieu, 2 bas) : AROME par altitude ; sous une mer de nuages ou là où le satellite voit des nuages, au moins gris
const nuA = (s, a, i) => { let c = s.cn && s.cn[a] && s.cn[a][i] != null ? s.cn[a][i] : s.c[i]; const m = merZ(s, i); if (m && s.z[a] < m.z - 50) c = Math.max(c, .95);
  const o = i <= MG.i0 + 1 ? merSat(s) : null, v = o && o.n && o.n[a]; if (v && (v[1] >= .5 || v[0] >= .7)) c = Math.max(c, v[0]); return c; };
const icoM = (s, a, i) => { const p = paris(msH(i)), m = merZ(s, i), sous = m && s.z[a] < m.z - 50, h = s.hn && s.hn[a] ? s.hn[a][i] : null;
  return ico(s.r[a][i], s.nei[a][i], nuA(s, a, i), p.h >= 8 && p.h < 17, 1, sous ? { h: h ?? 0, w: 0, cl: 100 } : {}); };
// épisodes de jour (8 h - 17 h) des deux prochains jours : altitude médiane, moment, sources
// gardé par station tant que rien ne change (prévisions, bulletin, satellite, minute) : la page Montagne le demande pour chaque station à chaque rendu (liste « mer de nuages »,
// pictogrammes de la carte), et chaque appel relit le bulletin heure par heure (fluidité de la lecture)
const MERJC = new WeakMap(), merJours = s => { const m = Math.floor(Date.now() / 6e4), c = MERJC.get(s); if (c && c.mg === MG && c.i0 === MG.i0 && c.bra === BRA && c.sat === SATJ && c.m === m) return c.o;
  const o = merJours0(s); MERJC.set(s, { mg: MG, i0: MG.i0, bra: BRA, sat: SATJ, m, o }); return o; };
function merJours0(s) { const o = []; for (const d of (s.J || []).slice(0, 3)) { const H = d.h.filter(x => x.h >= 8 && x.h <= 17 && x.i >= MG.i0), M = H.map(x => [x, merZ(s, x.i)]).filter(x => x[1]);
    if (!M.length || M.length < Math.min(3, H.length)) continue; const z = M.map(x => x[1].z).sort((a, b) => a - b)[M.length >> 1], hs = M.map(x => x[0].h), src = [...new Set(M.map(x => x[1].src))];
    const b = M.map(x => merBRA(s, x[0].i)).filter(Boolean); o.push({ d, z: Math.round(z / 100) * 100, h0: Math.min(...hs), h1: Math.max(...hs), src, v: moy(M.map(x => nuA(s, 0, x[0].i))), bra: b.length ? Math.round(b.sort((x, y) => x - y)[b.length >> 1] / 100) * 100 : 0 }); } return o; }
const merTitre = (s, z, v) => z <= s.z[2] + 50 ? ['Mer de nuages vers ' + m100(z) + ', sous la station', (v >= .45 ? 'soleil voilé' : 'soleil') + ' sur les pistes, gris dans la vallée'] : z >= s.z[0] - 50 ? ['Mer de nuages jusque vers ' + m100(z), 'gris sur tout le domaine, soleil au-dessus'] : ['Mer de nuages vers ' + m100(z), (v >= .45 ? 'soleil voilé' : 'soleil') + ' au sommet, gris en bas'];
const merQuand = e => { const j = e.d.i === 0 ? 'aujourd’hui' : e.d.i === 1 ? 'demain' : e.d.p.j, m = e.h1 <= 12 ? (e.d.i === 0 ? 'ce matin' : 'le matin') : e.h0 >= 12 ? (e.d.i === 0 ? 'cet après-midi' : 'l’après-midi') : 'toute la journée'; return e.d.i === 0 ? MAJ(m === 'toute la journée' ? 'aujourd’hui, toute la journée' : m) : MAJ(j) + (m === 'toute la journée' ? '' : ', ' + m); };
// petit dessin : ciel bleu et soleil en haut, nappe de nuages à l'altitude du sommet de la mer, pics qui dépassent
const merSvg = (s, z, w = 120, h = 74) => { const z0 = Math.min(s.z[2], z) - 300, z1 = Math.max(s.z[0], z) + 250, Y = v => 4 + (h - 8) * (z1 - v) / (z1 - z0), yz = Y(z), pk = [[0, s.z[2] - 150], [.22, s.z[1] - 200], [.4, s.z[0]], [.55, s.z[1]], [.72, s.z[0] - 120], [.86, s.z[1] - 100], [1, s.z[2]]];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;border-radius:10px" aria-hidden="true"><defs><linearGradient id="mciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5DA9F5"/><stop offset="1" stop-color="#BFE0FF"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#mciel)"/><circle cx="${w - 20}" cy="16" r="8" fill="#FFD43B"/>` +
    `<polygon points="${pk.map(([f, v]) => `${(f * w).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')} ${w},${h} 0,${h}" fill="#8C98A6"/>` +
    `<path d="M0 ${yz.toFixed(1)} ${Array.from({ length: 7 }, (_, k) => `Q${(w / 6 * k + w / 12).toFixed(1)} ${(yz - 5).toFixed(1)} ${(w / 6 * (k + 1)).toFixed(1)} ${yz.toFixed(1)}`).join(' ')} V${h} H0Z" fill="#EEF1F5" opacity=".96"/><rect y="${(yz + 6).toFixed(1)}" width="${w}" height="${(h - yz).toFixed(1)}" fill="#C9D1DA" opacity=".55"/></svg>`; };
const MerBandeau = ({ s }) => { const E = merJours(s); if (!E.length) return null; const e = E[0], [t1, t2] = merTitre(s, e.z, e.v), o = e.d.i === 0 ? merSat(s) : null, ap = E[1] && E[1].d.i === e.d.i + 1 ? E[1] : null;
  const src = [e.src.includes('sat') && o ? `vue par satellite à ${paris(Date.parse(SATJ.mont.t)).h}${NB}h${String(new Date(Date.parse(SATJ.mont.t)).getUTCMinutes()).padStart(2, '0')}` : '', e.src.includes('arome') ? 'prévue par AROME (Météo-France)' : '', e.bra ? `annoncée par le bulletin avalanche Météo-France vers ${m100(e.bra)}` : ''].filter(Boolean);
  return html`<section class="mcard mer"><div dangerouslySetInnerHTML=${{ __html: merSvg(s, e.z) }}/><div><span class="mu sm">${merQuand(e)}${ap ? `, et ${ap.d.i === 1 ? 'demain' : ap.d.p.j} ${ap.z !== e.z ? `vers ${m100(ap.z)}` : 'aussi'}` : ''}</span><b class="mert">${t1} : ${t2}</b><span class="xs mu">${MAJ(src.join(' ; '))}. Altitude approchée du dessus des nuages.</span></div></section>`; };
function MontStation({ id }) { const [, up] = useState(0), [vue, setVue] = useState(() => mem('vue-station', 'h')), [suivi, setSuivi] = useState(() => MFAV().includes(id));
  useEffect(() => { chargeBRA().then(() => up(x => x + 1)); }, []);
  useEffect(() => { chargeMG().then(() => up(x => x + 1)).catch(console.warn); }, []); useEffect(() => { scrollTo(0, 0); setSuivi(MFAV().includes(id)); }, [id]);
  if (!MG || !MG._ok) return html`<p style="padding:30px 32px">La station se charge…</p>`;
  const s = MG.stations.find(x => x.id === id); if (!s) return html`<main class="mtn wrap"><p style="padding:30px 0">Station inconnue. <a href="#montagne">Toutes les stations</a></p></main>`;
  const k = s.sk || {}, i0 = MG.i0, J = s.J, D0 = J[0], mob = innerWidth < 700, Jt = (J.length > 1 && D0.h.length < 6 ? J.slice(1) : J).slice(0, 5), suit = () => { const f = MFAV(), n = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; keep('stations-suivies', n); setSuivi(n.includes(id)); };
  const lbl = d => d.i === 0 ? 'Aujourd’hui' : court(d.p), icj = d => d.rj > 1 ? (d.nei[1] > .5 ? 'neige' : 'pluie2') : ico(0, 0, d.c, true), bj = s.J[s.best];
  const L = s.r[2][i0] >= .1 ? limS(s, i0) : (J.find(d => d.ln) || {}).ln || null, Ld = L && !(s.r[2][i0] >= .1) ? J.find(d => d.ln) : null, Lb = L ? (Ld ? Ld.lnb : limB(s, i0)) : null, iso = s.iso[i0];
  const lead = html`${D0.nei[0] >= 1 ? html`Encore <b class="zne">${Math.round(D0.nei[0])}${NB}cm</b> en haut aujourd’hui` : s.a3 >= 1 ? html`<b class="zne">${s.a3}${NB}cm</b> attendus en haut d’ici ${(J[Math.min(3, J.length - 1)] || D0).p.j}` : 'Pas de neige en vue'}${s.best > 0 && s.A[s.best][0] === 3 ? `, puis grand soleil ${bj.p.j}.` : bj ? `. Meilleur jour pour skier : ${s.best === 0 ? 'aujourd’hui' : bj.p.j}.` : '.'}`;
  const MOIS = { janvier: 'janv.', février: 'févr.', mars: 'mars', avril: 'avr.', mai: 'mai', juin: 'juin', juillet: 'juil.', août: 'août', septembre: 'sept.', octobre: 'oct.', novembre: 'nov.', décembre: 'déc.' }, dd = x => x ? `${paris(Date.parse(x)).d} ${MOIS[paris(Date.parse(x)).m] || paris(Date.parse(x)).m}` : '', ex = D0.g >= 60;
  const NIV = [['vertes', '#3FA34D'], ['bleues', '#1E6FD9'], ['rouges', '#E5413A'], ['noires', '#141B24']];
  const AM = massifDe(s.la, s.lo);
  const SO = solS(s), so = SO && SO.lv, sh = so ? solA(so[0], i0) : null, sb = so ? solA(so[2], i0) : null, decl = s.h != null ? `pistes : ${s.h}${s.b != null ? ` / ${s.b}` : ''}${NB}cm` : '';
  const F3 = J.slice(0, 4).map(d => fourM(s, d)), a3q = (() => { let lo = 0, hi = 0, ok = true, ac = 0; for (let q = MG.i0; q < Math.min(MG.heures, MG.i0 + 72); q++) { const d = J.find(x => x.ix.includes(q)), f = d ? F3[J.indexOf(d)] : null, v = s.nei[0][q]; ac += v; if (f && f[4] != null) { lo += v * f[4]; hi += v * f[5]; } else if (v > .05) ok = false; } return ok ? plQ(ac, ac > 0 ? lo / ac : null, ac > 0 ? hi / ac : null) : null; })();
  const nat = so && [0, 2].map(a => so[a] ? { v: solA(so[a], i0), m: so[a].src === 'mesure' ? so[a] : null } : null), natT = (x, w) => x ? html`<b>${x.m ? Math.round(x.v) : '~' + cmS(x.v)}${NB}cm</b> ${w}` : '';
  const brD = so && so.find(L => L && L.src === 'bra'), mesL = so ? [...new Set(so.filter(L => L && L.src === 'mesure'))].filter((L, j, A) => A.findIndex(q => q.nom === L.nom) === j) : [];
  const natS = [...mesL.map(L => `${L.cm}${NB}cm mesurés à ${L.nom} (${NBm(L.alt)}${NB}m), ${ilya(L.t)}`), brD ? `estimée d’après le bulletin d’avalanche du ${dd(new Date(brD.t).toISOString())}` : ''].filter(Boolean).join(' ; ');
  const natC = [mesL.length ? `mesurée à ${mesL.map(L => NBm(L.alt)).join(' et ')}${NB}m ${ilya(Math.max(...mesL.map(L => L.t)))}` : '', brD ? `${mesL.length ? 'estimée ailleurs' : 'estimée'} (bulletin du ${dd(new Date(brD.t).toISOString())})` : ''].filter(Boolean).join(', ');
  const tiles = [['Neige au sol', s.h != null ? html`Pistes : <b>${s.h}${s.b != null ? ` / ${s.b}` : ''}${NB}cm</b>${nat ? html`<br/><span class="sm">Naturelle : <span class="nw">${nat[0] ? (nat[0].m ? Math.round(nat[0].v) : '~' + cmS(nat[0].v)) : '—'} / ${nat[1] ? (nat[1].m ? Math.round(nat[1].v) : '~' + cmS(nat[1].v)) : '—'}${NB}cm</span></span>` : ''}`
      : nat ? html`${natT(nat[0], 'en haut')}${nat[1] ? html`<br/>${natT(nat[1], 'en bas')}` : ''}` : NC,
      s.h != null ? `pistes : chiffres de la station (damées, neige de culture)${k.rl ? ', ' + dd(k.rl) : ''}${natC ? ' · naturelle : ' + natC : ''}` : natC ? 'naturelle, ' + natC : 'la station ne la publie pas'],
    ['Neige à venir', html`<b class="zne">${(v => /^j/.test(v) ? v : '+' + v)(cmF(D0.nei[0], F3[0]).replace('—', '0'))}${NB}cm</b> ${D0.i === 0 ? 'aujourd’hui' : D0.p.j}<br/><b class="zne">${a3q ? (a3q[0] ? `+${a3q[0]} à ${a3q[1]}` : `jusqu’à ${a3q[1]}`) : '+' + s.a3}${NB}cm</b> sur 3 jours`, a3q || (F3[0] && plQ(D0.nei[0], F3[0][4], F3[0][5])) ? 'au sommet, selon les modèles' : 'au sommet'],
    ['Pistes ouvertes', k.po == null || !k.pt ? NC : html`<b>${k.po}</b> / ${k.pt} pistes${k.ro != null && k.rt ? html`<br/><b>${k.ro}</b> / ${k.rt} remontées` : ''}`, k.pv ? html`<span class="niv">${k.pv.map((v, j) => v && v[1] ? html`<span title=${NIV[j][0]}><i style=${'background:' + NIV[j][1]}/>${v[0] ?? 0}/${v[1]}</span>` : '')}</span>` : ''],
    ['Vent au sommet', html`rafales <b>${D0.g}${NB}km/h</b><br/>${D0.i === 0 ? 'aujourd’hui' : D0.p.j}`, ex ? 'remontées exposées : à surveiller' : 'remontées peu gênées'],
    ['Avalanche', AM && AM.rmax ? html`<span class="avtile"><${Av} r=${AM.rmax} s=${30}/><b>${AVN[AM.rmax]}</b></span>` : html`<span class="soon2">${BRA ? 'pas de bulletin' : '…'}</span>`, AM && AM.rmax ? html`<${AvRisque} m=${AM}/><br/>massif ${AM.n}` : html`<a class="lk" href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">Bulletin Météo-France ↗</a>`]];
  const PER = (() => { const o = []; let i = i0; while (o.length < 4 && i < MG.heures) { const p = paris(Date.parse(MG.run) + (i + 1) * 36e5), h = p.h, e = h < 6 ? 6 : h < 12 ? 12 : h < 18 ? 18 : 24, n = Math.max(1, e - h), ix = []; for (let q = i; q < Math.min(MG.heures, i + n); q++) ix.push(q);
    o.push({ n: (o.length && p.k !== paris(Date.parse(MG.run) + (i0 + 1) * 36e5).k && h >= 6 ? 'Demain ' : '') + ['Nuit', 'Matin', 'Après-midi', 'Soirée'][h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3].replace(/^D/, 'd'), ix }); i += n; } return o.map(x => ({ ...x, n: MAJ(x.n.replace('Demain Après', 'Demain après').replace('Demain M', 'Demain m').replace('Demain S', 'Demain s')) })); })();
  return html`<main class="mtn wrap ms"><p class="crumb"><a href="#montagne">← Toutes les stations</a></p><div class="shd"><h1>${s.n}</h1><span class="mu">${s.m} · ${k.ab && k.as ? `${NBm(k.ab)} – ${NBm(k.as)}${NB}m` : `${NBm(s.z[2])} – ${NBm(s.z[0])}${NB}m`}</span><button type="button" class=${suivi ? 'zstar zon' : 'zstar'} aria-pressed=${suivi} onClick=${suit} title=${suivi ? 'Ne plus suivre' : 'Suivre cette station'}>${suivi ? '★' : '☆'}</button></div>
    <p class="lead">${lead}</p>
    <${MerBandeau} s=${s}/>
    <section class="mcard altg">${['Sommet', 'Milieu', 'Bas'].map((n, a) => html`<div class="zalt"><span class="sm"><b>${n}</b> <span class="mu">${NBm(s.z[a])}${NB}m</span></span><div class="altv"><${Ic} n=${icoM(s, a, i0)} s=${mob ? 32 : 44}/><b class="zt">${fr(Math.round(s.t[a][i0]))}°</b></div><span class="sm nw mu">rafales ${Math.round(s.g[a][i0])}${NB}km/h</span></div>`)}
      <div class="zalt lpnb"><div class="lpt"><span class="mu sm">Limite pluie-neige</span>${L ? html`<b>Neige dès ${m100(L)}</b>${Ld ? html`<span class="sm mu">${Ld.i === 0 ? 'cet après-midi' : Ld.p.j}</span>` : ''}${Lb ? html`<span class="sm">jusqu’à ${m100(Lb)} sous les fortes chutes</span>` : ''}` : html`<b class="zsec">Temps sec</b>`}<span class="sm mu">0${NB}°C à ${m100(iso)}</span></div><div dangerouslySetInnerHTML=${{ __html: coupeSvg(s, mob ? 140 : 160, 104, L, iso, (merZ(s, i0) || {}).z) }}/></div></section>
    <section class="tiles5">${tiles.map(([a, b, c2]) => html`<div class="mcard tile"><span class="mu sm">${a}</span><span class="tv">${b}</span><span class="xs mu">${c2}</span></div>`)}</section>
    ${AM && AM.rmax ? html`<${AvMassif} m=${AM}/>` : ''}
    <section class="mcard jj"><div class="zjh"><h2>La neige jour par jour</h2><span class="mu sm">${mob ? 'en cm ; température max' : 'neige fraîche en cm, températures min / max'}</span></div>
      ${mob ? html`<table class="tm"><thead><tr><th/>${['Sommet', 'Milieu', 'Bas'].map((n, a) => html`<th>${n}<br/><span class="xs mu">${NBm(s.z[a])}${NB}m</span></th>`)}</tr></thead><tbody>${Jt.map(d => html`<tr class=${d.i === s.best ? 'best' : ''}><td class="dl"><${Ic} n=${icj(d)} s=${28}/><span><b>${lbl(d)}</b>${d.i === s.best ? html`<em class="bb2">meilleur jour</em>` : ''}<br/><span class="xs mu">${d.ln ? 'neige dès ' + m100(d.ln) : 'sec'}${d.ln && d.lnb ? html`<br/>${m100(d.lnb)} si fortes chutes` : ''}</span></span></td>${[0, 1, 2].map(a => { const f = fourM(s, d), v = so && solA(so[a], matin(d, i0)); return html`<td><b class="zne">${cmF(d.nei[a], f)}</b><br/><span class="xs mu">${fr(Math.round(d.tx[a]))}°</span>${v != null ? html`<br/><span class="xs nsol">sol ${d.i === 0 && so[a] && so[a].src === 'mesure' ? Math.round(v) + ' mesuré' : cmS(v)}</span>` : ''}</td>`; })}</tr>`)}</tbody></table>${so ? html`<p class="xs mu nsl">« sol » : neige naturelle au sol le matin, en cm (estimation). « 2 à 6 » : écart entre les modèles.</p>` : ''}`
        : html`<div class="scx"><table><thead><tr><th/>${Jt.map(d => html`<th class=${d.i === s.best ? 'best' : ''}>${d.i === s.best ? html`<span class="bb">Meilleur jour</span>` : ''}${lbl(d)}<br/><${Ic} n=${icj(d)} s=${34}/></th>`)}</tr></thead><tbody>
          ${['Sommet', 'Milieu', 'Bas'].map((n, a) => html`<tr><td class="rl">${n}<span class="mu xs"> ${NBm(s.z[a])}${NB}m</span></td>${Jt.map(d => { const f = fourM(s, d), v = so && solA(so[a], matin(d, i0)); return html`<td class=${d.i === s.best ? 'best' : ''}><b class="zne">${cmF(d.nei[a], f)}</b>${d.nei[a] >= .5 ? ' cm' : ''}<br/><span class="xs mu">${fr(Math.round(d.tn[a]))}° / ${fr(Math.round(d.tx[a]))}°</span>${v != null ? html`<br/><span class="xs nsol">au sol ${d.i === 0 && so[a] && so[a].src === 'mesure' ? `${Math.round(v)}${NB}cm mesurés` : `~${cmS(v)}${NB}cm`}</span>` : ''}</td>`; })}</tr>`)}
          <tr class="lim"><td class="rl">Neige dès</td>${Jt.map(d => html`<td class=${d.i === s.best ? 'best' : ''}>${(v => v ? m100(v) : '—')(d.i === 0 && L ? L : d.ln)}${d.ln && d.lnb ? html`<br/><span class="xs mu">${m100(d.lnb)} si fortes chutes</span>` : ''}</td>`)}</tr><tr class="lim"><td class="rl">Rafales au sommet</td>${Jt.map(d => html`<td class=${d.i === s.best ? 'best' : ''}>${d.g}${NB}km/h</td>`)}</tr></tbody></table></div>${so ? html`<p class="xs mu nsl">« Au sol » : neige naturelle le matin (aujourd’hui : maintenant), hors pistes damées et neige de culture. Point de départ : ${natS || 'hauteurs déclarées par la station'} ; ensuite neige fraîche prévue, tassement et fonte. Fourchettes (« 2 à 6 ») : écart entre les modèles.</p>` : ''}`}</section>
    <section class="mcard zhh"><div class="ong"><div class="ot" role="tablist"><button type="button" role="tab" aria-selected=${vue === 'per'} onClick=${() => { setVue('per'); keep('vue-station', 'per'); }}>Par période</button><button type="button" role="tab" aria-selected=${vue === 'h'} onClick=${() => { setVue('h'); keep('vue-station', 'h'); }}>Heure par heure</button></div>${majL(MG.run)}</div>
      ${vue === 'h' ? html`<div class="hhg" dangerouslySetInnerHTML=${{ __html: grapheMont(s, i0, mob ? 340 : 1180, mob ? 200 : 230, mob) }}/>${mob ? html`<p class="xs mu" style="padding:0 14px 10px">Sommet, milieu et bas : bleu foncé à bleu clair. Barres violettes : neige au sommet.</p>` : ''}`
        : html`<div class="mper">${PER.map(p => { const nn = sum(p.ix.map(i => s.nei[0][i])), ic = icoM(s, 0, p.ix[p.ix.length >> 1]); return html`<div><strong>${p.n}</strong><${Ic} n=${ic} s=${34}/><span class="zt">${fr(Math.round(moy(p.ix.map(i => s.t[0][i]))))}°<span class="mu"> en haut</span></span><span class="sm mu">${fr(Math.round(moy(p.ix.map(i => s.t[2][i]))))}° en bas</span>${nn >= .5 ? html`<span class="sm zne"><b>${cmx(nn)}${NB}cm</b> en haut</span>` : ''}<span class="sm mu">rafales ${Math.max(...p.ix.map(i => Math.round(s.g[0][i])))}${NB}km/h</span></div>`; })}</div>`}</section>
    <section class=${"duo" + (k.so && s.sol ? "" : " un")}>${k.so ? html`<div class="mcard info"><h2>Plan des pistes et forfaits</h2><p class="sm mu">Sur le site officiel de la station.</p><a class="mbtn" href=${k.so} target="_blank" rel="noopener">Site de ${s.n} ↗</a></div>` : ''}
      ${s.sol ? html`<div class="mcard info"><h2>Neige vue par satellite</h2><p class="sm">Le sol est blanc à partir de <b>${m100(s.sol.z)}</b> environ</p><span class="xs mu">image du ${paris(Date.parse(s.sol.date + 'T12:00:00Z')).d} ${paris(Date.parse(s.sol.date + 'T12:00:00Z')).m}</span></div>` : ''}</section>
    <p class="xs mu" style="padding:18px 0 24px">Hauteurs de neige et pistes : déclarations de la station relayées par <a href=${SKL(s)} class="lk" target="_blank" rel="noopener">skiradar.fr</a>. Prévisions : Météo-France (AROME) et IFS (ECMWF), ${paris(Date.parse(MG.run)).j} ${paris(Date.parse(MG.run)).d} à ${paris(Date.parse(MG.run)).h}${NB}h. Limite pluie-neige : calcul Embellie d’après AROME.</p></main>`; }

/* ---------- tempête ---------- */
const GC = g => g >= 135 ? '#C22D7A' : g >= 110 ? '#E4465E' : g >= 85 ? '#F08A2C' : g >= 60 ? '#E3C43C' : '#5DB58A';
/* ---------- tempêtes : l'état du jour ---------- */
let CDEP = null;
const VCOL = ['', '#3FAE5B', '#F2D13B', '#F08A2C', '#D7263D'];
const merY = l => Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)), PX = lo => (lo + 12.6) * 444.44, PY = la => (merY(51.5) - merY(la)) * 444.44 * 180 / Math.PI;
function TempeteJour() { const [, up] = useState(0);
  useEffect(() => { if (!CT) fetch('img/contours.json').then(r => r.json()).then(j => { CT = j; up(x => x + 1); }); if (!CDEP) fetch('communes.json').then(r => r.json()).then(L => { const s = {}; for (const x of L) { const k = x[2]; (s[k] = s[k] || [0, 0, 0]); s[k][0] += x[3]; s[k][1] += x[4]; s[k][2]++; } CDEP = Object.fromEntries(Object.entries(s).filter(([k]) => k.length === 2).map(([k, v]) => [k, [v[0] / v[2], v[1] / v[2]]])); up(x => x + 1); }); }, []);
  const now = Date.now(), en = VIGI ? Object.entries(VIGI.dep).map(([d, L]) => [d, L.filter(x => Date.parse(x[3]) > now)]).filter(([, L]) => L.length) : [], niv = Object.fromEntries(en.map(([d, L]) => [d, Math.max(...L.map(x => x[1]))]));
  const grp = {}; for (const [d, L] of en) for (const x of L) { const k = x[1] + '-' + x[0]; (grp[k] = grp[k] || { n: x[1], p: VIGI.noms[x[0]], d: new Set(), f: x[3] }).d.add(d); if (x[3] > grp[k].f) grp[k].f = x[3]; }
  const G = Object.values(grp).sort((x, y) => y.n - x.n || y.d.size - x.d.size);
  const vents = V.filter(v => !v.com).map(v => { const s = serie(v), g = s.g.slice(0, 48), m = Math.max(...g); return [v.n, m, g.indexOf(m)]; }).sort((x, y) => y[1] - x[1]).slice(0, 7);
  const fort = vents[0][1] >= 100 || en.some(([, L]) => L.some(x => +x[0] === 1 && x[1] >= 3));
  return html`<section class="tj"><h1>${fort ? 'Coup de vent attendu' : 'Pas de tempête en vue'}</h1><p class="mu tjs">${fort ? 'Des rafales fortes sont prévues dans les prochaines 48 h.' : 'Ni vigilance orange pour le vent, ni rafales de plus de 100 km/h prévues dans les grandes villes d’ici 48 h.'}</p>
    <h2>Vigilance Météo-France en cours</h2>
    ${CT && CDEP && html`<svg class="vmap" viewBox="3350 1150 6600 5250" role="img" aria-label="Carte des départements en vigilance"><path d=${CT.dep} fill="none" stroke="#D5DCE3" stroke-width="7"/><path d=${CT.pays} fill="none" stroke="#9AA8B6" stroke-width="10"/>${Object.entries(CDEP).map(([d, p]) => html`<circle cx=${PX(p[1])} cy=${PY(p[0])} r=${niv[d] ? 150 : 40} fill=${niv[d] ? VCOL[niv[d]] : '#C9D2DB'} stroke=${niv[d] ? '#fff' : 'none'} stroke-width="22"/>`)}</svg>`}
    <div class="vleg"><span><i style="background:#F2D13B"/>Jaune</span><span><i style="background:#F08A2C"/>Orange</span><span><i style="background:#D7263D"/>Rouge</span></div>
    ${G.length ? G.map(x => html`<div class="vg"><i style=${`background:${VCOL[x.n]}`}/><span><strong>${MAJ(COUL[x.n])} ${x.p}</strong> jusqu’à ${moment(x.f)}<br/><span class="mu">${[...x.d].sort().map(d => DEPN[d] || d).join(', ')}</span></span></div>`) : html`<p>Aucune vigilance en cours.</p>`}
    <p class="sm mu">${VIGI && VIGI.maj ? `Bulletin Météo-France de ${paris(Date.parse(VIGI.maj)).j} ${paris(Date.parse(VIGI.maj)).h}${NB}h.` : 'Bulletin Météo-France indisponible pour le moment.'} <a href="https://vigilance.meteofrance.fr/fr" target="_blank" rel="noopener">Voir le bulletin officiel</a></p>
    <h2>Rafales les plus fortes d’ici 48 h</h2>${vents.map(v => html`<div class="gu"><span>${v[0]}</span><i><u style=${`width:${Math.min(100, v[1] / 1.7)}%;background:${GC(v[1])}`}/></i><strong>${v[1]}</strong></div>`)}
    <h2 class="tjp">Revoir une tempête passée</h2><p class="mu tjs">Goretti, 8 et 9 janvier : rafales à 160 km/h sur le Cotentin.</p></section>`; }
function Tempete({ jourJ }) {
  const [k, setK] = useState(jourJ ? 9 : 6), [w, setW] = useState(!!jourJ), r = useRef(k); r.current = k; const [on, setOn] = usePlay(() => setK((r.current + 1) % 22), 420), mv = v => { setOn(false); setK(v); }, h = (13 + k) % 24, day = k < 11 ? 'Jeudi 8 janvier' : 'Vendredi 9 janvier', mx = VG.map(c => [c[0], Math.max(...c[3])]).sort((a, b) => b[1] - a[1])[0];
  const S = (f, o) => html`<div style=${`position:absolute;inset:0;overflow:hidden;opacity:${o}`}><img src=${'img/' + f} alt="" style=${`position:absolute;width:400%;height:600%;max-width:none;left:${-100 * (k % 4)}%;top:${-100 * Math.floor(k / 4)}%`}/></div>`;
  return html`<div class="mt"><section class="l"><div><h1 style="font-size:42px">Tempête Goretti</h1><p class="mu" style="margin-top:12px">${jourJ ? `Un jour de tempête, l’accueil devient cette page. Rafale la plus forte prévue : ${mx[1]} km/h, ${mx[0]}.` : 'Rejouée heure par heure avec les prévisions de Météo-France. Les fronts sont tracés par le calcul.'}</p></div><p style="line-height:1.1"><span class="mu">${day}</span><strong style="display:block;font-weight:500;font-size:76px;line-height:.98;letter-spacing:-.06em">${h}${NB}h</strong></p>
  <div><h2 style="font-size:17px;margin-bottom:6px">Rafales prévues, km/h</h2>${[0, 1, 2, 4, 3, 8, 6, 7].map(i => html`<div class="gu"><span>${VG[i][0]}</span><i><u style=${`width:${Math.min(100, VG[i][3][k] / 1.7)}%;background:${GC(VG[i][3][k])}`}/></i><strong>${VG[i][3][k]}</strong></div>`)}</div><p class="sm mu">Modèles AROME et ARPEGE, via <a href="https://open-meteo.com/">Open-Meteo.com</a>. Pluie calculée tous les 25 km environ, d’où le flou.</p></section>
  <div class="m1"><section class="map gor" style="cursor:default" aria-label="Carte de la tempête"><div class="go">${S('go_r.webp', w ? 0 : 1)}${S('go_w.webp', w ? 1 : 0)}${VG.filter(c => c[0] !== 'Rouen' && c[0] !== 'Dieppe').map(c => html`<span class="town" style=${`left:${c[1]}%;top:${c[2]}%`}>${c[0]}${w ? html` <b>${c[3][k]}</b>` : ''}</span>`)}</div>
  <div class="pn lg"><i style=${`background:linear-gradient(90deg,${w ? '#1D4F72,#2B8A98 18%,#5FBF86 36%,#EAD45A 52%,#F28C3C 67%,#E4465E 82%,#A32A8E' : '#2A86C4,#4DB6EA 25%,#A5ECF2 45%,#FFE48C 62%,#FF9A57 80%,#F2557A'})`}/><div>${(w ? ['0', '40', '80', '125', '165 km/h'] : ['0,2', '1', '3', '6', '12 mm/h']).map(x => html`<span>${x}</span>`)}</div></div>
  <div class="lays">${[['gt_r', 'Pluie et fronts', false], ['gt_w', 'Vent', true]].map(l => html`<button type="button" style="width:128px" aria-pressed=${w === l[2]} onClick=${() => setW(l[2])}><img src=${`img/${l[0]}.jpg`} alt=""/><span>${l[1]}</span></button>`)}</div></section><div class="bot"><${Play} on=${on} go=${() => setOn(!on)}/><span class="d"><span class="sm mu">${day.split(' ')[0]}</span><strong>${h}${NB}h</strong></span><div><${Range} v=${k} max=${21} step="1" set=${mv} l="Choisir l’heure" txt=${day + ' ' + h + ' h'}/></div></div></div></div>`;
}

/* ---------- alertes et fiabilité ---------- */
const ALR = [['pluie', 'Pluie dans l’heure', 'Juste avant l’averse', ['faible ou plus', 'forte seulement'], c => `Pluie à ${c.n} dans 20 minutes`], ['neige', 'Neige', 'La veille au soir', ['dès les premiers flocons', 'à partir de 5 cm'], c => `Neige demain matin à ${c.n}`], ['gel', 'Gel', 'La veille, pour gratter le pare-brise ou rentrer les plantes', ['sous 0°', 'sous −5°'], c => `Gel cette nuit à ${c.n}`], ['vent', 'Vent fort', '12 heures avant', ['dès 70 km/h', 'dès 100 km/h'], c => `Rafales de 75 km/h ce soir à ${c.n}`], ['vigi', 'Vigilance Météo-France', 'Dès qu’elle change de couleur', ['orange et rouge', 'jaune aussi'], c => `Vigilance orange pour ${c.n}`]];
/* installation sur l'écran d'accueil : Android propose sa fenêtre (beforeinstallprompt), sinon on explique où toucher */
let DIP = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); DIP = e; });
const Installer = () => { const [aide, setAide] = useState(false), [ok, setOk] = useState(false);
  if (ok) return html`<p class="sm" style="margin:12px 0 0;font-weight:600">C’est installé.</p>`;
  return html`<button type="button" class="ibt" onClick=${() => { if (DIP) { DIP.prompt(); DIP.userChoice.then(r => { if (r.outcome === 'accepted') setOk(true); DIP = null; }).catch(() => {}); } else setAide(true); }}>Installer sur Android</button>${aide && html`<p class="sm" style="margin:10px 0 0">Dans Chrome : touche le menu <b>⋮</b> en haut à droite, puis <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</p>`}`; };
/* vraies alertes (Web Push) : le site s'abonne auprès du navigateur, puis envoie l'abonnement, la ville et les réglages au service
   des alertes d'Embellie (embelliemeteo.com/api/alertes, projet Lovable) ; un workflow GitHub (alertes.yml) calcule toutes les
   5 minutes qui prévenir, d'après le radar, les prévisions et la vigilance, et envoie les notifications.
   iPhone : seulement depuis Embellie ajoutée à l'écran d'accueil (iOS 16.4 ou plus). Les réglages restent aussi sur l'appareil (localStorage). */
// adresse de la page sur son propre domaine : avec <base> vers GitHub Pages (embelliemeteo.com), une adresse relative ou vide (getRegistration(),
// scope « / ») serait résolue vers github.io et refusée (« origin … does not match ») ; le service worker vit à la racine du domaine de la page
const SW_ICI = window.ALR_SW ? location.origin + '/' : new URL('.', document.baseURI).href;   // ailleurs (GitHub Pages) : le dossier du site, là où est sw.js
const ALR_API = window.ALR_API || (/(^|\.)embelliemeteo\.com$/.test(location.hostname) ? location.origin : 'https://embelliemeteo.com') + '/api/alertes',
  ALR_SW = window.ALR_SW || 'sw.js', ALR_NUIT = 'Jamais entre 22\u202fh et 7\u202fh, sauf vigilance rouge.',
  IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  APPLI = () => !!NATIF || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  PUSH = () => !!NATIF || ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window),
  alrOct = s => b64u((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')),
  alrPost = o => fetch(ALR_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then(r => { if (!r.ok) throw Object.assign(new Error('alertes ' + r.status), { st: r.status }); return r.json(); }),
  // le service worker de cette page (déjà là, sinon on l'enregistre), prêt à recevoir
  /* dans l'appli mobile : notifications du téléphone (Firebase), mêmes appels que le Web Push du navigateur (bloc NATIF en tête de fichier) */
  alrReg = () => NATIF ? NATIF.reg() : navigator.serviceWorker.getRegistration(SW_ICI),
  alrPerm = () => NATIF ? NATIF.perm() : Promise.resolve(Notification.permission),
  alrDemande = () => NATIF ? NATIF.demande() : Notification.requestPermission(),
  alrSW = () => NATIF ? NATIF.reg() : navigator.serviceWorker.getRegistration(SW_ICI).then(r => r || navigator.serviceWorker.register(ALR_SW, { scope: SW_ICI })).then(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, ko) => setTimeout(() => ko(new Error('service worker')), 1e4))])),
  alrVille = c => ({ id: c.id, n: c.n, la: c.la, lo: c.lo, dep: DEP(c) }), alrRegl = a => Object.fromEntries(ALR.map(x => [x[0], a[x[0]] || 0]));
/* alerte « Neige à Noël » (page #noel) : une ville réservée à cette alerte (t: ['noel']) s'ajoute à l'abonnement de l'appareil, sans changer
   la ville ni les autres alertes choisies sur la page Alertes ; réglage noel : 1 = dès 30 %, 2 = dès 60 %. Gardée sous « alertes-noel ». */
const alrNoel = () => mem('alertes-noel', null),
  alrAvecNoel = v => { const n = alrNoel(); return n && n.v && n.v.id !== v.id ? [v, n.v] : n && n.v && n.v.id === v.id ? [{ ...v, t: undefined }] : [v]; },
  alrReglN = a => { const n = alrNoel(); return { ...alrRegl(a), noel: n ? n.niveau || 0 : 0 }; };
const ALR_PUSH_OUVERT = false;   // service des notifications pas encore en ligne : l'email passe en premier sur la page Alertes
/* appli mobile : jeton FCM renouvelé par le téléphone -> le service garde la ville et les réglages avec la nouvelle adresse */
if (NATIF) NATIF.surJeton((t, ancien) => { if (mem('alertes-actif', null) !== 'fcm:' + ancien) return;
  alrPost({ action: 'remplacer', abonnement: { endpoint: 'fcm:' + t, fcm: t, plateforme: NATIF.os }, ancien: 'fcm:' + ancien }).then(() => keep('alertes-actif', 'fcm:' + t)).catch(() => {}); });
let ALR_CLE = null;   // clé publique VAPID du service (GET /api/alertes)
const alrCle = () => ALR_CLE ? Promise.resolve(ALR_CLE) : fetch(ALR_API, { cache: 'no-store' }).then(r => { if (!r.ok) throw Object.assign(new Error('alertes ' + r.status), { st: r.status }); return r.json(); }).then(j => (ALR_CLE = j.cle));
// marche à suivre pour autoriser les notifications, selon le navigateur (étapes courtes, à afficher en liste)
const alrAide = () => { const u = navigator.userAgent, and = /Android/.test(u);
  if (NATIF && NATIF.os === 'ios') return ['Ouvre les Réglages de l’iPhone, puis « Notifications ».', 'Touche « Embellie » et active « Autoriser les notifications ».', 'Reviens ici et touche de nouveau « Activer ».'];
  if (NATIF) return ['Ouvre les Paramètres du téléphone, puis « Applications ».', 'Touche « Embellie », puis « Notifications », et active-les.', 'Reviens ici et touche de nouveau « Activer ».'];
  if (IOS) return ['Ouvre les Réglages de l’iPhone, puis « Notifications ».', 'Touche « Embellie » et active « Autoriser les notifications ».', 'Reviens ici et touche de nouveau « Activer ».'];
  if (/SamsungBrowser/.test(u)) return ['Touche le menu ≡ en bas de l’écran, puis « Paramètres ».', 'Ouvre « Sites et téléchargements », puis « Notifications ».', 'Autorise embelliemeteo.com, puis reviens ici et touche de nouveau « Activer ».'];
  if (/Firefox|FxiOS/.test(u)) return [and ? 'Touche le cadenas à gauche de l’adresse, en haut de l’écran.' : 'Clique sur l’icône à gauche de l’adresse.', 'Retire le blocage des notifications (ou mets-les sur « Autoriser »).', 'Recharge la page et touche de nouveau « Activer ».'];
  if (and) return ['Touche l’icône à gauche de l’adresse, en haut de l’écran.', 'Touche « Autorisations », puis mets « Notifications » sur « Autoriser ».', 'Reviens ici et touche de nouveau « Activer ».', 'Toujours rien ? Dans les réglages du téléphone : Applications, puis Chrome, puis Notifications : active-les.'];
  if (/Safari/.test(u) && !/Chrome|Chromium|Edg/.test(u)) return ['Menu Safari, puis « Réglages », onglet « Sites web ».', 'Choisis « Notifications » à gauche, puis « Autoriser » pour embelliemeteo.com.', 'Reviens ici et clique de nouveau sur « Activer ».'];
  return ['Clique sur l’icône à gauche de l’adresse du site.', 'Mets « Notifications » sur « Autoriser ».', 'Recharge la page et clique de nouveau sur « Activer ».']; };
const alrRefus = (txt) => Object.assign(new Error(txt), { aide: alrAide() });
// depuis la page #noel : demande l'autorisation, s'abonne si besoin, ajoute la ville de Noël ; renvoie la phrase à afficher (ou lève une erreur lisible)
async function alerteNoel(v, niveau) {
  const e = await alrEtat();
  if (e === 'ios') throw new Error('Sur iPhone : ajoute d’abord Embellie à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »), ouvre-la depuis son icône et reviens ici.');
  if (e === 'vieux' || e === 'non') throw new Error('Ce navigateur ne sait pas recevoir de notifications. Essaie avec Chrome, Firefox, Edge ou Safari à jour.');
  if (e === 'refuse') throw alrRefus('Les notifications d’Embellie sont bloquées sur ce navigateur. Pour les débloquer :');
  const cle = await alrCle().catch(() => { throw new Error('Les alertes ouvrent très bientôt.'); });
  const pm = await alrDemande();
  if (pm === 'denied') throw alrRefus('Les notifications d’Embellie sont bloquées sur ce navigateur. Pour les débloquer :');
  if (pm !== 'granted') throw alrRefus('La demande d’autorisation n’a pas abouti. Touche de nouveau « Activer » puis « Autoriser ». Si rien ne s’affiche :');
  const reg = await alrSW(), k = alrOct(cle); let s = await reg.pushManager.getSubscription();
  if (s && s.options && s.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey).join() !== k.join()) { await s.unsubscribe().catch(() => {}); s = null; }
  if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  const actif = mem('alertes-actif', null) === s.endpoint, vb = actif ? mem('alertes-ville', null) : null, vn = { ...v, t: ['noel'] };
  keep('alertes-noel', { v: vn, niveau });
  const villes = vb ? alrAvecNoel(vb) : [vn], reglages = actif ? alrReglN(mem('alertes', { pluie: 1, vigi: 1 })) : { ...alrRegl({}), noel: niveau };
  await alrPost({ action: 'abonner', abonnement: s.toJSON(), villes, reglages, origine: location.origin });
  MESURE.ev('alerte_creee', { type: 'notification', page: 'noel' });
  return `C’est noté : on te prévient si la neige devient ${niveau === 2 ? 'probable (60 %)' : 'possible (30 %)'} à ${v.n}.`;
}
/* alertes PAR EMAIL (en plus des notifications) : l'adresse, la ville et les réglages vont au même service (actions « email-… ») ;
   actives tout de suite (pas de confirmation), un email de bienvenue part avec « Gérer » et « Me désabonner », puis les alertes
   (Amazon SES) : au plus un email par jour et par alerte.
   Le navigateur garde une clé d'appareil (« alertes-appareil », jamais affichée) : le service reconnaît ainsi cet appareil pour donner
   l'état et changer les réglages sans nouvel email. Adresse et état : « alertes-email » = { a, s: 'actif', base } (base :
   réglages de la page Alertes inclus, sinon seulement Neige à Noël). Canal choisi : « alertes-canal » ('push' ou 'email'). */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/,
  alrApp = () => { let k = mem('alertes-appareil', null); if (!/^[A-Za-z0-9_-]{43}$/.test(k || '')) { k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); keep('alertes-appareil', k); } return k; },
  alrMail = (action, email, o = {}) => fetch(ALR_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, email, appareil: alrApp(), origine: location.origin, ...o }) })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error('alertes ' + r.status), { st: r.status, err: j.erreur }); return j; }),
  // canal proposé d'abord : le choix déjà fait, sinon l'email sur iPhone (les notifications y demandent d'installer Embellie) et sans notifications
  // page Alertes : l'email par défaut tant que le service des notifications n'est pas ouvert (ALR_PUSH_OUVERT à passer à true à son ouverture) ;
  // un choix déjà fait ou une notification déjà active sur l'appareil est gardé. La page Noël garde alrCanal0.
  alrCanalA = () => { const c = mem('alertes-canal', null); if (c === 'email' || c === 'push') return c; if (mem('alertes-actif', null)) return 'push'; return ALR_PUSH_OUVERT || NATIF ? alrCanal0() : 'email'; },
  alrCanal0 = () => { const c = mem('alertes-canal', null); if (c === 'email' || c === 'push') return c; const m = mem('alertes-email', null); if (m && m.s) return 'email'; if (mem('alertes-actif', null)) return 'push'; return (IOS && !APPLI()) || !PUSH() ? 'email' : 'push'; },
  alrErr = x => !x || !x.st ? 'erreur' : x.st === 429 ? (x.err === 'occupe' ? 'occupe' : 'trop') : x.st === 503 || x.err === 'action' ? 'bientot' : x.err === 'email' ? 'adresse' : 'erreur',
  ALR_EMSG = { adresse: 'Cette adresse email ne semble pas valide.', trop: 'Cette adresse a déjà été inscrite plusieurs fois aujourd’hui. Réessaie demain.', occupe: 'Beaucoup de demandes en ce moment : réessaie dans quelques minutes.', bientot: 'Les alertes par email ouvrent très bientôt.', erreur: 'L’envoi n’a pas marché. Vérifie ta connexion et réessaie.' };
// depuis la page #noel, par email : ajoute la ville de Noël à l'abonnement email de cet appareil, ou en crée un (actif tout de suite, email de bienvenue)
async function alerteNoelEmail(v, niveau, email) {
  email = String(email || '').trim();
  if (!EMAIL_RE.test(email)) throw new Error(ALR_EMSG.adresse);
  const vn = { ...v, t: ['noel'] }, m = mem('alertes-email', null), meme = !!(m && m.s && m.a.toLowerCase() === email.toLowerCase()), base = meme && m.base;
  keep('alertes-noel', { v: vn, niveau }); keep('alertes-canal', 'email');
  const corps = { villes: base ? alrAvecNoel(mem('alertes-ville', vn)) : [vn], reglages: base ? alrReglN(mem('alertes', { pluie: 1, vigi: 1 })) : { ...alrRegl({}), noel: niveau } };
  let j; try { j = await alrMail(meme ? 'email-modifier' : 'email-abonner', email, corps); }
  catch (x) { if (!(meme && x.st === 404)) throw new Error(ALR_EMSG[alrErr(x)]); j = await alrMail('email-abonner', email, corps).catch(y => { throw new Error(ALR_EMSG[alrErr(y)]); }); }
  keep('alertes-email', { a: email, s: 'actif', base: !!base });
  MESURE.ev('alerte_creee', { type: 'email', page: 'noel' });   // jamais l'adresse
  return `C’est noté : on t’écrit à ${email} si la neige devient ${niveau === 2 ? 'probable (60 %)' : 'possible (30 %)'} à ${v.n}.`;
}
// « Arrêter » dans le panneau Noël : retire l'alerte Noël de l'abonnement email (ou l'arrête s'il ne servait qu'à elle)
async function arretNoelEmail() {
  const m = mem('alertes-email', null); keep('alertes-noel', null);
  if (!m || !m.s) return;
  if (m.base) await alrMail('email-modifier', m.a, { villes: [mem('alertes-ville', null)].filter(Boolean), reglages: { ...alrRegl(mem('alertes', { pluie: 1, vigi: 1 })), noel: 0 } }).catch(() => {});
  else { await alrMail('email-desabonner', m.a).catch(() => {}); keep('alertes-email', null); }
}
// état de départ : ios (à installer d'abord), vieux (iOS trop ancien), non (navigateur sans push), refuse, pret, actif
async function alrEtat() {
  if (IOS && !APPLI()) return 'ios';
  if (!PUSH()) return IOS ? 'vieux' : 'non';
  const pe = await alrPerm();
  if (pe === 'denied') return 'refuse';
  const r = await alrReg(), s = r && await r.pushManager.getSubscription();
  return s && pe === 'granted' && mem('alertes-actif', null) === s.endpoint ? 'actif' : 'pret';
}
const AlrCase = ({ e, c, a, act, desact, sync, versEmail }) => {
  const nb = ALR.filter(x => a[x[0]]).map(x => x[1].replace(/ dans l’heure| Météo-France/, '').toLowerCase()), liste = nb.length ? nb.slice(0, -1).join(', ') + (nb.length > 1 ? ' et ' : '') + nb[nb.length - 1] : '';
  const T = {
    charge: ['Alertes', 'Un instant…'],
    bientot: ['Les alertes ouvrent très bientôt', 'Le service qui envoie les notifications n’est pas encore en ligne. Tes choix ci-dessous sont gardés : tu pourras activer les alertes dès son ouverture.'],
    pret: ['Alertes désactivées sur cet appareil', (NATIF ? 'Ton téléphone' : 'Ton navigateur') + ' va te demander l’autorisation d’afficher les notifications d’Embellie. ' + ALR_NUIT],
    attente: ['Activation…', 'Accepte la demande de ton navigateur.'],
    actif: ['Alertes activées sur cet appareil', nb.length ? `Pour ${c.n} : ${liste}. ${ALR_NUIT}` : 'Aucune alerte choisie : tu ne recevras rien tant que tu n’en actives pas une ci-dessous.'],
    refuse: ['Notifications bloquées', IOS ? 'Pour les autoriser : Réglages de l’iPhone, puis Notifications, puis Embellie.' : 'Pour les autoriser : ' + alrAide().slice(0, 2).map(x => x.charAt(0).toLowerCase() + x.slice(1).replace(/\.$/, '')).join(', puis ') + ', puis recharge la page.'],
    ios: ['Sur iPhone : installe d’abord Embellie', 'Apple n’envoie les alertes qu’aux sites ajoutés à l’écran d’accueil. Ça prend 10 secondes, sans rien télécharger :'],
    vieux: ['Mets ton iPhone à jour', 'Les alertes demandent iOS 16.4 ou plus récent (Réglages, Général, Mise à jour logicielle).'],
    non: ['Pas d’alertes sur ce navigateur', 'Il ne sait pas recevoir de notifications. Essaie avec Chrome, Firefox, Edge ou Safari à jour.'],
    erreur: ['L’activation n’a pas marché', 'Vérifie ta connexion et réessaie dans un instant.'] }[e] || ['Alertes', ''];
  const ok = e === 'actif', ico = ok ? html`<path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : html`<path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.3 1H5.7zM10.6 19.6h2.8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${e === 'refuse' || e === 'non' || e === 'vieux' ? html`<path d="M5 5l14 14" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : ''}`;
  return html`<section class=${'alst ' + (ok ? 'on' : ['refuse', 'non', 'vieux', 'erreur'].includes(e) ? 'ko' : '')} aria-live="polite"><div class="alt"><span class="alic" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24">${ico}</svg></span><span><strong>${T[0]}</strong><span class="mu">${T[1]}</span></span></div>
    ${e === 'ios' && html`<ol class="alio"><li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B5CF0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M6 11H5v10h14V11h-1"/></svg></span><span>Touche <b>Partager</b> en bas de Safari</span></li><li><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B5CF0" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg></span><span>puis <b>Sur l’écran d’accueil</b></span></li><li><span class="ic"><svg width="22" height="22" viewBox="0 0 26 26" aria-hidden="true"><path d="M1 13a12 12 0 0 1 24 0z" fill="#F5A400"/><path d="M1 15.5h24M4 19.5h18" stroke="#0B5CF0" stroke-width="2.4"/></svg></span><span>ouvre Embellie <b>depuis son icône</b> et reviens ici</span></li></ol>`}
    ${(e === 'pret' || e === 'erreur') && html`<button type="button" class="ibt" onClick=${act}>Activer les alertes</button>`}
    ${versEmail && ['ios', 'refuse', 'non', 'vieux', 'bientot'].includes(e) && html`<p class="alve"><button type="button" class="lnk" onClick=${versEmail}>Recevoir plutôt les alertes par email</button></p>`}
    ${e === 'attente' && html`<button type="button" class="ibt" disabled>Activation…</button>`}
    ${ok && html`<div class="alok"><button type="button" class="ibt ib2" onClick=${desact}>Désactiver</button>${sync > 0 && html`<span class="sm mu">${sync === 1 ? 'Enregistrement…' : sync === 2 ? 'Réglages enregistrés.' : 'Réglages non enregistrés, nouvel essai au prochain changement.'}</span>`}</div>`}</section>`; };
const ICO_NOTIF = html`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.3 1H5.7zM10.6 19.6h2.8"/></svg>`,
  ICO_MAIL = (s = 18, c = 'currentColor', w = 2) => html`<svg aria-hidden="true" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke=${c} stroke-width=${w} stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/></svg>`;
const AlrCanal = ({ cn, set }) => html`<div class="alcw"><span class="alcl" id="alcl">Recevoir les alertes par</span><div class="alcn" role="group" aria-labelledby="alcl">${(ALR_PUSH_OUVERT || NATIF ? [['push', 'Notification', ICO_NOTIF], ['email', 'Email', ICO_MAIL()]] : [['email', 'Email', ICO_MAIL()], ['push', 'Notification', ICO_NOTIF]]).map(([k, t, ic]) => html`<button type="button" aria-pressed=${cn === k} onClick=${() => set(k)}>${ic}${t}${k === 'push' && !ALR_PUSH_OUVERT && !NATIF && html`<small class="albt">bientôt</small>`}</button>`)}</div></div>`;
const AlrMailCase = ({ em, m, c, a, adr, setAdr, msg, inscrire, arreter, sync, hp }) => {
  const nb = ALR.filter(x => a[x[0]]).map(x => x[1].replace(/ dans l’heure| Météo-France/, '').toLowerCase()), liste = nb.length ? nb.slice(0, -1).join(', ') + (nb.length > 1 ? ' et ' : '') + nb[nb.length - 1] : '';
  const T = {
    charge: ['Alertes par email', 'Un instant…'],
    saisie: ['Recevoir les alertes par email', 'Au plus un email par jour et par alerte. ' + ALR_NUIT],
    envoi: ['Recevoir les alertes par email', 'Au plus un email par jour et par alerte. ' + ALR_NUIT],
    actif: ['Alertes par email activées', m && m.base === false ? html`Pour l’instant : neige à Noël, à <b>${m.a}</b>. Les alertes choisies ci-dessous s’ajouteront dès que tu en changes une.` : nb.length ? html`Envoyées à <b>${m && m.a}</b> pour ${c.n} : ${liste}.` : 'Aucune alerte choisie : tu ne recevras rien tant que tu n’en actives pas une ci-dessous.'],
    bientot: ['Les alertes par email ouvrent très bientôt', 'Le service qui envoie les emails n’est pas encore en ligne. Tes choix ci-dessous sont gardés.'] }[em] || ['Alertes par email', ''];
  const ok = em === 'actif', ico = ok ? html`<svg width="24" height="24" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ICO_MAIL(24, '#fff', 1.9);
  const err = msg && ALR_EMSG[msg], info = { bienvenue: 'Un email de bienvenue vient de partir, avec un lien pour gérer ou arrêter tes alertes.', arrete: 'Alertes par email arrêtées. Tu peux les réactiver quand tu veux.' }[msg];
  return html`<section class=${'alst ' + (ok ? 'on' : '')} aria-live="polite"><div class="alt"><span class="alic" aria-hidden="true">${ico}</span><span><strong>${T[0]}</strong><span class="mu">${T[1]}</span></span></div>
    ${(em === 'saisie' || em === 'envoi') && html`<form class="alem" onSubmit=${inscrire} novalidate><label for="alm">Ton adresse email</label>
      <input id="alm" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck=${false} placeholder="prenom@exemple.fr" value=${adr} onInput=${e => setAdr(e.target.value)} aria-invalid=${msg === 'adresse'} aria-describedby="alme"/>
      <input class="hp" type="text" name="site" tabindex="-1" autocomplete="off" aria-hidden="true" ref=${hp}/>
      ${err && html`<p class="aler" id="alme">${err}</p>`}${info && html`<p class="alinf">${info}</p>`}
      <button type="submit" class="ibt" disabled=${em === 'envoi'}>${em === 'envoi' ? 'Envoi…' : 'Recevoir les alertes'}</button>
      <p class="sm mu">${IOS && !APPLI() ? 'Sur iPhone, l’email marche tout de suite, sans rien installer. ' : ''}Ton adresse ne sert qu’aux alertes. Un lien dans chaque email permet d’arrêter.</p></form>`}
    ${ok && html`<div class="alok">${info && html`<p class="alinf" style="flex-basis:100%">${info}</p>`}<button type="button" class="ibt ib2" onClick=${arreter}>Arrêter</button>${sync > 0 && html`<span class="sm mu">${sync === 1 ? 'Enregistrement…' : sync === 2 ? 'Réglages enregistrés.' : 'Réglages non enregistrés, nouvel essai au prochain changement.'}</span>`}</div>`}</section>`; };
// aperçu de l'email (mêmes couleurs que le modèle envoyé : embellie, src/lib/alertes/modeles.server.ts)
const ALR_MCOL = { pluie: '#0B5CF0', neige: '#5E93D6', gel: '#2B8A98', vent: '#5B6680', vigi: '#E8791E' };
const AlrApercuMail = ({ ex, v, txt }) => html`<div class="mlp" aria-hidden="true"><div class="mlh"><img src="img/icone-192.png" alt="" width="36" height="36"/><span><b>Embellie</b><span class="mu">alertes@embelliemeteo.com</span></span><span class="mu">${paris(Date.now()).h}:${String(new Date().getMinutes()).padStart(2, '0')}</span></div>
  <p class="mls">${ex[4](v)}</p><div class="mlb" style=${`border-left-color:${ALR_MCOL[ex[0]]}`}><span style=${`color:${ALR_MCOL[ex[0]]}`}>${ex[0] === 'vigi' ? 'Vigilance orange' : ex[1].replace(' dans l’heure', '')} · ${v.n}</span><strong>${ex[4](v)}</strong><p>${txt}</p><em>Voir la prévision heure par heure →</em></div><p class="mlf">Gérer mes alertes · Me désabonner</p></div>`;
function Alertes({ c }) { const [a, setA] = useState(() => mem('alertes', { pluie: 1, vigi: 1 })), [v, setV] = useState(() => { const o = mem('alertes-ville', null); return o && o.id && o.la ? o : alrVille(c); }), [last, setLast] = useState('pluie'), [e, setE] = useState('charge'), [sync, setSync] = useState(0), prem = useRef(true),
  up = (k, v) => { const n = { ...a, [k]: v }; setA(n); keep('alertes', n); if (v) setLast(k); }, ex = ALR.find(x => x[0] === last && a[last]) || ALR.find(x => a[x[0]]);
  // par email : canal choisi, état (charge, saisie, envoi, attente, actif, bientot), adresse, message (erreur ou info)
  const [cn, setCn0] = useState(alrCanalA), setCn = k => { setCn0(k); keep('alertes-canal', k); },
    [m, setM0] = useState(() => mem('alertes-email', null)), setM = o => { setM0(o); keep('alertes-email', o); },
    [em, setEm] = useState(() => m && m.s ? 'charge' : 'saisie'), [adr, setAdr] = useState(() => m ? m.a : ''), [msg, setMsg] = useState(''), [syncM, setSyncM] = useState(0), premM = useRef(true), hp = useRef(null);
  useEffect(() => { if (!m || !m.s) return; alrMail('email-etat', m.a).then(j => { if (j.statut === 'actif') { setM({ ...m, s: 'actif' }); setEm('actif'); } else { setM(null); setEm('saisie'); } })
    .catch(x => setEm(alrErr(x) === 'bientot' ? 'bientot' : 'actif')); }, []);
  const inscrire = ev => { ev.preventDefault(); const ad = adr.trim(); setMsg(''); if (!EMAIL_RE.test(ad)) return setMsg('adresse'); setEm('envoi');
    alrMail('email-abonner', ad, { villes: alrAvecNoel(v), reglages: alrReglN(a), site: hp.current ? hp.current.value : '' }).then(() => { keep('alertes-ville', v); setM({ a: ad, s: 'actif', base: true }); MESURE.ev('alerte_creee', { type: 'email', page: 'alertes' }); premM.current = true; setSyncM(0); setEm('actif'); setMsg('bienvenue'); })
      .catch(x => { const k = alrErr(x); setEm(k === 'bientot' ? 'bientot' : 'saisie'); setMsg(k); }); },
    arreter = () => { alrMail('email-desabonner', m.a).catch(x => console.warn('alertes :', x)); setM(null); setEm('saisie'); setMsg('arrete'); };
  // email actif : chaque changement de ville ou de réglage est envoyé au service (un instant après le dernier)
  useEffect(() => { if (em !== 'actif') return; if (premM.current) { premM.current = false; return; } setSyncM(1);
    const t = setTimeout(() => alrMail('email-modifier', m.a, { villes: alrAvecNoel(v), reglages: alrReglN(a) }).then(() => { setSyncM(2); setMsg(''); if (!m.base) setM({ ...m, base: true }); keep('alertes-ville', v); })
      .catch(x => { if (x.st === 404) { setM(null); setEm('saisie'); } else setSyncM(3); }), 700);
    return () => clearTimeout(t); }, [em, v.id, JSON.stringify(a)]);
  // état au chargement ; la clé du service est demandée d'avance (le clic « Activer » doit aller droit à la demande d'autorisation, exigence de Safari)
  useEffect(() => { let fini = false; alrEtat().then(s => { if (fini) return; if (s !== 'pret' && s !== 'actif') return setE(s);
    Promise.all([alrCle(), alrSW()]).then(([, reg]) => { if (fini) return; setE(s); if (s === 'actif') reg.pushManager.getSubscription().then(x => x && alrPost({ action: 'abonner', abonnement: x.toJSON(), villes: alrAvecNoel(v), reglages: alrReglN(a), origine: location.origin })).catch(() => {}); }).catch(x => !fini && setE(x && x.st === 503 || x && x.st === 404 || (x instanceof TypeError) ? 'bientot' : s)); }).catch(() => !fini && setE('non')); return () => { fini = true; }; }, []);
  const act = () => { if (!ALR_CLE) return setE('bientot'); setE('attente');
    // demande d'autorisation en tout premier, dans le geste du clic
    alrDemande().then(async p => { if (p !== 'granted') return setE(p === 'denied' ? 'refuse' : 'pret');
      const reg = await alrSW(), cle = alrOct(ALR_CLE); let s = await reg.pushManager.getSubscription();
      // abonnement d'une ancienne clé : on le remplace
      if (s && s.options && s.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey).join() !== cle.join()) { await s.unsubscribe().catch(() => {}); s = null; }
      if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
      await alrPost({ action: 'abonner', abonnement: s.toJSON(), villes: alrAvecNoel(v), reglages: alrReglN(a), origine: location.origin });
      keep('alertes-actif', s.endpoint); keep('alertes-ville', v); prem.current = true; setSync(0); setE('actif'); MESURE.ev('alerte_creee', { type: 'notification', page: 'alertes' }); }).catch(x => { console.warn('alertes :', x); setE(x && x.st === 503 ? 'bientot' : 'erreur'); }); };
  const desact = () => alrReg().then(r => r && r.pushManager.getSubscription()).then(s => { keep('alertes-actif', null); setE('pret'); if (!s) return; const ep = s.endpoint; return s.unsubscribe().catch(() => {}).then(() => alrPost({ action: 'desabonner', endpoint: ep })); }).catch(x => console.warn('alertes :', x));
  // alertes actives : chaque changement de ville ou de réglage est envoyé au service (un instant après le dernier)
  useEffect(() => { if (e !== 'actif') return; if (prem.current) { prem.current = false; return; } setSync(1);
    const t = setTimeout(() => alrReg().then(r => r && r.pushManager.getSubscription()).then(s => { if (!s) { keep('alertes-actif', null); setE('pret'); return; } return alrPost({ action: 'abonner', abonnement: s.toJSON(), villes: alrAvecNoel(v), reglages: alrReglN(a), origine: location.origin }).then(() => setSync(2)); }).catch(() => setSync(3)), 700);
    return () => clearTimeout(t); }, [e, v.id, JSON.stringify(a)]);
  const choisit = x => { if (!x) return; const o = alrVille(x); setV(o); keep('alertes-ville', o); }, andro = /Android/.test(navigator.userAgent) && !APPLI();
  return html`<main class="pg"><h1>Préviens‑moi seulement quand ça compte</h1><p class="in">Choisis ta ville et ce qui t’intéresse. Le reste du temps, silence.</p>
  <${AlrCanal} cn=${cn} set=${setCn}/>
  ${cn === 'email' ? html`<${AlrMailCase} em=${em} m=${m} c=${v} a=${a} adr=${adr} setAdr=${setAdr} msg=${msg} inscrire=${inscrire} arreter=${arreter} sync=${syncM} hp=${hp}/>` : html`<${AlrCase} e=${e} c=${v} a=${a} act=${act} desact=${desact} sync=${sync} versEmail=${() => setCn('email')}/>`}
  ${cn === 'push' && andro && html`<section class="inst"><strong>Installe Embellie sur ton téléphone</strong><p class="mu">Pas obligatoire pour les alertes, mais Embellie s’ouvre alors comme une appli. Aucun téléchargement.</p><${Installer}/></section>`}
  <h2 class="alh">Mes alertes</h2><label for="av" style="font-weight:600;display:block;margin-bottom:6px">Ma ville</label><select id="av" class="pick" style="max-width:340px;margin-bottom:${c.id !== v.id ? 8 : 20}px" value=${v.id} onChange=${e => choisit(V.find(x => x.id === e.target.value))}>${[...V.filter(x => x.id !== v.id), v].sort((x, y) => x.n.localeCompare(y.n)).map(x => html`<option value=${x.id} selected=${x.id === v.id}>${x.n}</option>`)}</select>${c.id !== v.id && html`<p class="sm" style="margin:0 0 20px"><button type="button" class="lnk" onClick=${() => choisit(c)}>Choisir plutôt ${c.n}</button></p>`}
  ${ALR.map(x => html`<div class="sw"><span><strong>${x[1]}</strong><br/><span class="mu">${x[2]}</span></span><select aria-label=${'Seuil, ' + x[1]} disabled=${!a[x[0]]} value=${a[x[0]] || 1} onChange=${e => up(x[0], +e.target.value)}>${x[3].map((o, i) => html`<option value=${i + 1} selected=${a[x[0]] === i + 1}>${o}</option>`)}</select><button type="button" class="tg" role="switch" aria-checked=${!!a[x[0]]} aria-label=${x[1]} onClick=${() => up(x[0], a[x[0]] ? 0 : 1)}/></div>`)}
  <p class="sm mu" style="margin-top:12px">${ALR_NUIT} Une seule alerte par épisode${cn === 'email' ? ', et par email au plus une par jour.' : '.'}</p>
  ${ex && cn === 'email' ? html`<p class="alh2">Ce que tu recevras</p><${AlrApercuMail} ex=${ex} v=${v} txt=${({ pluie: 'Jusqu’à 15 h environ. Prends un parapluie si tu sors.', neige: 'Environ 3 cm à partir de demain 6 h. Prévois un peu plus de temps sur la route.', gel: 'Jusqu’à −3° vers 7 h. Pense à gratter le pare-brise et à rentrer les plantes.', vent: 'À partir de 18 h, jusqu’à demain 2 h environ. Rentre ce qui peut s’envoler sur le balcon.', vigi: 'En cours, jusqu’à demain 6 h. Les détails sont sur le site de Météo-France.' })[ex[0]]}/><p class="sm mu" style="margin-top:10px">Exemple d’email d’alerte.</p>` : ex ? html`<p class="alh2">Ce que tu recevras</p><div class="lock" aria-live="polite"><span class="lh">${paris(Date.now()).h}:${String(new Date().getMinutes()).padStart(2, "0")}</span><span class="ld">${MAJ(paris(Date.now()).j)} ${paris(Date.now()).d} ${paris(Date.now()).m}</span><div class="nt"><span class="na"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 26 26"><path d="M1 13a12 12 0 0 1 24 0z" fill="#F5A400"/><path d="M1 15.5h24M4 19.5h18M9 23.5h8" stroke="#0B5CF0" stroke-width="2.4"/></svg></span><span class="nb"><span class="nhd"><b>EMBELLIE</b><span>maintenant</span></span><strong>${ex[4](v)}</strong><span>${({ pluie: 'Prends un parapluie si tu sors.', neige: 'Prévois un peu plus de temps sur la route.', gel: 'Pense à gratter le pare-brise et à rentrer les plantes.', vent: 'Rentre ce qui peut s’envoler sur le balcon.', vigi: 'Les détails sont sur le site de Météo-France.' })[ex[0]] || ''}</span></span></div></div><p class="sm mu" style="margin-top:10px">Exemple de notification sur l’écran verrouillé.</p>` : html`<p style="margin-top:24px">Aucune alerte choisie. Tu ne recevras rien.</p>`}</main>`; }

/* ---------- recherche et cadre ---------- */
const PicR = ({ t }) => html`<svg class="ri" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${t === 'sommet' || t === 'mont' ? html`<path d="M3 19L10 6l4 7 2-3 5 9z"/>` : t === 'col' ? html`<path d="M3 18c4-1 5-9 9-9s5 8 9 9"/><path d="M9 14h6"/>` : t === 'station' ? html`<path d="M4 20L20 6M8 8l2 2M3 15l6 6"/><circle cx="17" cy="16" r="2"/>` : html`<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>`}</svg>`;
const DEPN = Object.fromEntries('01Ain,02Aisne,03Allier,04Alpes-de-Haute-Provence,05Hautes-Alpes,06Alpes-Maritimes,07Ardèche,08Ardennes,09Ariège,10Aube,11Aude,12Aveyron,13Bouches-du-Rhône,14Calvados,15Cantal,16Charente,17Charente-Maritime,18Cher,19Corrèze,2ACorse-du-Sud,2BHaute-Corse,21Côte-d’Or,22Côtes-d’Armor,23Creuse,24Dordogne,25Doubs,26Drôme,27Eure,28Eure-et-Loir,29Finistère,30Gard,31Haute-Garonne,32Gers,33Gironde,34Hérault,35Ille-et-Vilaine,36Indre,37Indre-et-Loire,38Isère,39Jura,40Landes,41Loir-et-Cher,42Loire,43Haute-Loire,44Loire-Atlantique,45Loiret,46Lot,47Lot-et-Garonne,48Lozère,49Maine-et-Loire,50Manche,51Marne,52Haute-Marne,53Mayenne,54Meurthe-et-Moselle,55Meuse,56Morbihan,57Moselle,58Nièvre,59Nord,60Oise,61Orne,62Pas-de-Calais,63Puy-de-Dôme,64Pyrénées-Atlantiques,65Hautes-Pyrénées,66Pyrénées-Orientales,67Bas-Rhin,68Haut-Rhin,69Rhône,70Haute-Saône,71Saône-et-Loire,72Sarthe,73Savoie,74Haute-Savoie,75Paris,76Seine-Maritime,77Seine-et-Marne,78Yvelines,79Deux-Sèvres,80Somme,81Tarn,82Tarn-et-Garonne,83Var,84Vaucluse,85Vendée,86Vienne,87Haute-Vienne,88Vosges,89Yonne,90Territoire de Belfort,91Essonne,92Hauts-de-Seine,93Seine-Saint-Denis,94Val-de-Marne,95Val-d’Oise'.split(',').map(x => [x.slice(0, 2), x.slice(2)]));
// mots de montagne, sur la recherche normalisée : col, pic, piz, mont, dent, aiguille, pointe… suivis d'un autre mot (« col », « mont » seuls sont aussi
// le début de Colmar, de Montpellier) ; Matterhorn, Urirotstock, Hohspitz, Oberaarjoch : en fin de mot
const MOT_MONT = /(?:^|-)(?:col|colle|passo|pass|pic|piz|pizzo|mont|monte|dent|dents|aiguille|aiguilles|pointe|tete|cret|cime|cima|sommet|signal|glacier)-|(?:horn|stock|spitz|spitze|joch|grat|gipfel)(?:-|$)/;
function Find({ pick, cls = 'find', rid = 'res', ph = 'Ville, col ou sommet', lab = 'Ville, code postal ou station', zone, sansSt }) { const [q, setQ] = useState(''), [i, setI] = useState(0), [open, setOpen] = useState(false), [, up] = useState(0), [att, setAtt] = useState(false), s = slug(q.trim()).replace(/^-|-$/g, '');
  // communes déjà là (démarrage) : sommets, cols et stations ajoutés à la première ouverture ; communes et localités de Belgique, de Suisse et du
  // Luxembourg lues en arrière-plan (résultats complétés dès qu'ils arrivent)
  useEffect(() => { if (open) { index().then(() => up(x => x + 1)).catch(console.warn); tousPays().then(() => up(x => x + 1)).catch(console.warn); } }, [open]);
  // résultats : communes d'abord (les plus peuplées en tête), puis sommets et cols, puis stations de ski ; chaque ligne dit où et à quelle altitude
  const st = !sansSt && 'chamonix'.startsWith(s) ? [{ st: 1, n: 'Chamonix, la neige', d: 'Page Montagne', ic: 'mont', k: 'chamonix' }] : [], rang = x => x.k === 'c' ? 0 : x.ty === 'station' ? 2 : 1,
    // hors de France : autre nom trouvé (Antwerpen -> Anvers), commune d'une localité (Verbier : Val de Bagnes), province ou canton et pays
    autreNom = x => x.sa && !x.s.startsWith(s) && !x.s.includes('-' + s) ? x.al[x.sa.findIndex(y => y.startsWith(s) || y.includes('-' + s))] : null,
    parNom = x => x.par && CI ? (CI.find(y => y.id === x.par) || {}).n : null,
    ligne = x => ({ c: x, n: x.n, ic: x.k === 'c' ? 'pin' : x.ty, d: [x.k === 'c' ? autreNom(x) || parNom(x) : x.ty === 'station' ? 'Station de ski' : TYP[x.ty], x.z != null ? NBm(Math.round(x.z)) + NB + 'm' : null, !paysDe(x.dep) ? DEPN[depBase(x.dep)] || x.dep : depCourt(x.dep)].filter(Boolean).join(' · ') }),
    // rang : nom exact -1, début du nom 0, mot du nom 1 ; chiffres : code INSEE ou département (France), code postal (Belgique, Suisse, Luxembourg : exact 0, début 1)
    ref = (() => { const id = mem('ville', ''), v = V.find(x => x.id === id) || DEJA()[id]; return v && v.la != null ? v : null; })(),   // à égalité : le plus proche de la ville retenue
    sc = x => { if (x.s === s) return -1; if (x.s.startsWith(s)) return 0; if (x.s.includes('-' + s)) return 1;
      if (/^\d/.test(s)) return x.cps ? (x.cps.includes(s) ? 0 : x.cps.some(c => c.startsWith(s)) ? 1 : 9) : x.id.slice(1).startsWith(s) || x.dep === s ? 1 : 9;
      if (x.sa) { const a = x.sa.find(y => y === s) ? -1 : x.sa.some(y => y.startsWith(s)) ? 0 : x.sa.some(y => y.includes('-' + s)) ? 1 : 9; return a; } return 9; },
    R = !s ? [] : CI ? [...st, ...(/^\d/.test(s) ? V.filter(v => !v.com && v.cp.startsWith(s)).map(v => ({ v, n: v.n, d: v.cp, ic: 'pin' })) : []), ...CI.filter(x => !x.cache).map(x => [sc(x), x]).filter(p => p[0] < 9)
      .sort((p, q) => p[0] - q[0] || rang(p[1]) - rang(q[1]) || (q[1].pop || 0) - (p[1].pop || 0) || (ref ? dkm(ref.la, ref.lo, p[1].la, p[1].lo) - dkm(ref.la, ref.lo, q[1].la, q[1].lo) : 0) || (q[1].z || 0) - (p[1].z || 0)).slice(0, 8).map(p => ligne(p[1]))].slice(0, 8) : [...st, ...V.filter(v => slug(v.n).startsWith(s)).map(v => ({ v, n: v.n, d: DEPN[DEP(v)] || v.cp, ic: 'pin' }))].slice(0, 6),
    // montagne (sommets français de 1 000 à 1 500 m, sommets, cols et stations de Belgique, de Suisse, du Luxembourg : ~170 ko) lue seulement si la
    // recherche la demande, après une pause de la frappe : un mot de montagne suivi d'un autre mot (« col de… », « mont Rachais », « dent Blanche »),
    // ou, dès 3 lettres, aucun lieu dont le nom (ou un autre nom, ou un code postal) commence ainsi (Rachais, Grand-Saint-Bernard, Cervin, Säntis).
    // « Grenoble », « Zermatt », « Montpellier » ou « Colmar » ne la font jamais lire.
    veut = CI && LS && LX.BE && LX.CH && LX.LU && s.length >= 3 && !/^\d/.test(s) && !LM.ch && (MOT_MONT.test(s + (/[\s'’-]$/.test(q) ? '-' : '')) || !CI.some(x => !x.cache && sc(x) <= 0)),
    ok = r => { if (!r) return; MESURE.ev('recherche_lieu', { lieu: r.n, type: r.st ? 'station' : r.c && r.c.k !== 'c' ? r.c.ty || 'sommet' : 'commune', zone: zone || (cls === 'find' ? 'haut' : 'accueil') }); if (r.c) { setAtt(true); commune(r.c).then(v => { setAtt(false); pick({ v, dep: 'recherche' }); setQ(''); setOpen(false); document.activeElement.blur(); }).catch(e => { console.warn(e); setAtt(false); }); return; } pick({ ...r, dep: 'recherche' }); setQ(''); setOpen(false); document.activeElement.blur(); };
  useEffect(() => { if (!veut) return; const t = setTimeout(() => touteMontagne().then(() => up(x => x + 1)).catch(console.warn), 300); return () => clearTimeout(t); }, [veut, s]);
  return html`<div class=${cls} onFocusOut=${e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0C1522" stroke-width="2.200" stroke-linecap="round"><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/></svg><input type="text" role="combobox" aria-expanded=${open && !!s} aria-controls=${rid} aria-label=${lab} placeholder=${ph} autocomplete="off" value=${q} onFocus=${() => setOpen(true)} onInput=${e => { FRAPPE = performance.now(); setQ(e.target.value); setI(0); setOpen(true); }} onKeyDown=${e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(R.length - 1, i + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)); } else if (e.key === 'Enter') ok(R[i]); else if (e.key === 'Escape') { setQ(''); setOpen(false); } }}/>
  ${open && s && html`<div class="res" id=${rid} role="listbox">${R.map((r, j) => html`<button type="button" role="option" aria-selected=${j === i} onClick=${() => ok(r)}><${PicR} t=${r.ic}/><span class="rt"><strong>${r.n}</strong><span class="mu">${r.d}</span></span></button>`)}${att && html`<p>Chargement de la commune…</p>`}${!R.length && html`<p>${!CI ? 'Chargement de la liste des communes…' : veut || (CPL.mch && !LM.ch) ? 'Recherche parmi les sommets, cols et stations…' : 'Aucun lieu de ce nom en France, en Belgique, en Suisse ou au Luxembourg.'}</p>`}</div>`}</div>`; }
// tempête en cours ou attendue (même règle que la page Tempêtes) : vigilance vent orange ou rouge en cours, ou rafales d'au moins 100 km/h prévues dans une grande ville d'ici 48 h.
// Hors tempête, l'onglet du bas « Tempêtes » laisse la place à « Suivis » (la page reste dans Suivis). Essai : ?tempete=1 force le mode tempête, ?tempete=0 l'enlève, ?tempete=auto revient à la règle (retenu dans localStorage emb-tempete).
const TEMPETE_F = (() => { try { const m = /[?&]tempete=(0|1|auto)\b/.exec(location.search); if (m) m[1] === 'auto' ? localStorage.removeItem('emb-tempete') : localStorage.setItem('emb-tempete', m[1]); return localStorage.getItem('emb-tempete'); } catch { return null; } })();
let TEMPETE_C = null;
const tempeteEnCours = () => { const now = Date.now(), vg = !!VIGI && Object.values(VIGI.dep).some(L => L.some(x => +x[0] === 1 && x[1] >= 3 && Date.parse(x[3]) > now));
  let d0 = null; try { d0 = D; } catch {} if (!TEMPETE_C || TEMPETE_C.d !== d0) { let r = 0; if (d0) try { r = Math.max(0, ...V.filter(v => !v.com).map(v => Math.max(...serie(v).g.slice(0, 48)))); } catch {} TEMPETE_C = { d: d0, r }; }
  const on = TEMPETE_F ? TEMPETE_F === '1' : vg || TEMPETE_C.r >= 100; return on && { vg, r: TEMPETE_C.r }; };
// barre du bas sur mobile (choix de Raph, 16/12) : Prévisions | En direct | Modèles | Montagne | Suivis ; Alertes en tête du menu ☰.
// La pastille rouge de Suivis s'allume quand quelque chose de notable se passe près de la ville choisie (presChezToi plus bas) ou qu'une tempête est en cours.
// Près de chez toi (pastille rouge sur l'onglet Suivis, bloc en tête de la feuille Suivis) : ce qui concerne vraiment la ville choisie, à une distance qui compte.
// Seuils choisis pour que la pastille reste rare (événement notable, pas l'état normal) :
//  - vigilance Météo-France orange ou rouge du département (en cours ou dans les 24 h) ; vigilance.json absent : rien ;
//  - feu détecté par satellite à 40 km au plus (choix de Raph), depuis moins de 36 h, puissance d'au moins 5 MW (en dessous : brûlages agricoles) ; danger feux « élevé » ou plus dans le département ;
//  - vigilance crues orange ou rouge sur un tronçon à 40 km au plus ; rivière à 35 km au plus qui monte d'au moins 50 cm en 24 h ;
//  - air : indice européen d'au moins 60 (médiocre) dans les 24 prochaines heures ; pollens élevés ou plus à 80 km au plus ;
//  - séisme de magnitude 3 ou plus à 80 km au plus, depuis moins de 48 h ; aurores : chance d'au moins 30 % ce soir sur une région de France (sans ville aussi).
// Données : fichiers du jour des pages de suivi (les mêmes que le bas de la page ville, mis en commun par chargeSuivi) et air.json, lus 3 s après l'ouverture, une fois par session (10 min de cache).
// Essai : ?pres=feu|air|tempete|crue|seisme ajoute un faux événement (maquette, retenu dans sessionStorage emb-pres).
const PRES_F = (() => { try { const m = /[?&]pres=([a-z,]+|0)\b/.exec(location.search); if (m) m[1] === '0' ? sessionStorage.removeItem('emb-pres') : sessionStorage.setItem('emb-pres', m[1]); return (sessionStorage.getItem('emb-pres') || '').split(',').filter(Boolean); } catch { return []; } })();
const presChezToi = (c, J) => { const E = [], now = Date.now();
  if (c && c.la != null) {
    const vg = typeof vigi === 'function' ? vigi(c) : null, vm = vg && vg.find(x => x[1] >= 3 && Date.parse(x[2]) - now < 864e5);
    if (vm) E.push({ k: 'alerte', t: `Vigilance ${COUL[vm[1]]} ${VIGI.noms[vm[0]]}`, s: Date.parse(vm[2]) > now ? 'à partir de ' + moment(vm[2]) : 'en cours', h: 'https://vigilance.meteofrance.fr/fr', col: vm[1] >= 4 ? '#C4322B' : '#E0703A' });
    const fx = J.feux && J.feux.france; if (fx) {
      let fm = null, fd = 40; for (const f of fx.feux || []) { const d = dkm(c.la, c.lo, f.la, f.lo); if (d <= fd && (f.frp || 0) >= 5 && now - Date.parse(f.heure) < 1296e5) { fd = d; fm = f; } }
      if (fm) E.push({ k: 'feu', t: `Feu de forêt détecté à ${Math.max(1, Math.round(fd))}${NB}km`, s: `près de ${fm.pres}, ${moment(fm.heure)}`, h: '#feux', col: '#D9472B' });
      else if (fx.deps && fx.bbox) { const b = fx.bbox, oj = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(now), ij = Math.max(0, (fx.jours || []).findIndex(j => j.date === oj)); let dp = null, md = 90;
        for (const d of fx.deps) { const e = dkm(c.la, c.lo, b[3] - d.y * (b[3] - b[1]), b[0] + d.x * (b[2] - b[0])); if (e < md) { md = e; dp = d; } }
        const nv = dp ? dp.niv[ij] || 0 : 0; if (nv >= 3) E.push({ k: 'feu', t: `Danger de feux ${(J.feux.classes[nv] || {}).nom || 'élevé'}`, s: enDep(dp.nom), h: '#feux', col: '#D9472B' }); } }
    const cr = J.crues; if (cr && cr.bbox) { const b = cr.bbox, pt = r => [b[3] - r.y * (b[3] - b[1]), b[0] + r.x * (b[2] - b[0])];
      let tv = null, td = 40; for (const t of (cr.vigilance && cr.vigilance.troncons) || []) { if ((t.niv || 0) < 3) continue; const [la, lo] = pt(t), d = dkm(c.la, c.lo, la, lo); if (d < td) { td = d; tv = t; } }
      if (tv) E.push({ k: 'crue', t: `Vigilance crues ${tv.niv >= 4 ? 'rouge' : 'orange'}`, s: tv.nom, h: '#crues', col: tv.niv >= 4 ? '#C4322B' : '#E0703A' });
      else { let m = null, md = 35; for (const r of cr.rivieres || []) { const [la, lo] = pt(r), d = dkm(c.la, c.lo, la, lo); if (d < md && (r.h24 || 0) >= .5) { md = d; m = r; } }
        if (m) E.push({ k: 'crue', t: `${MAJ(m.art === 'l’' ? 'l’' : m.art + ' ')}${m.riviere} monte vite`, s: `+${Math.round(m.h24 * 100)}${NB}cm en 24${NB}h à ${m.ville}`, h: '#crues', col: '#2E86C1' }); } }
    if (typeof airDet === 'function' && AIRJ) { const a = airDet(c); if (a) { const i0 = Math.max(0, Math.round((now - a.t0) / 36e5)), H = a.h.slice(i0, i0 + 24).map(v => v == null ? 0 : v), q = Math.max(0, ...H), tq = a.t0 + (i0 + H.indexOf(q)) * 36e5;
      if (q >= 60) E.push({ k: 'air', t: `Air ${['bon', 'correct', 'moyen', 'médiocre', 'très médiocre', 'extrêmement médiocre'][nvAir(q)]} ${paris(tq).k === paris(now).k ? 'aujourd’hui' : 'demain'}`, s: a.dom ? (POLN.find(p => p[0] === a.dom.k) || [])[1] || '' : '', h: '#ville-' + c.id, col: AIR6[nvAir(q)][0] }); } }
    const po = J.pollens; if (po && po.villes) { let v = null, md = 80; for (const x of po.villes) { const d = dkm(c.la, c.lo, x.la, x.lo); if (d < md) { md = d; v = x; } } const n = v ? Math.max(0, ...Object.values(v.plantes).map(p => p.niv || 0)) : 0;
      if (n >= 3) E.push({ k: 'pollen', t: `Pollens ${(po.niveaux[n] || {}).nom || 'élevés'}`, s: 'à ' + v.nom, h: '#pollens', col: '#6E9F2E' }); }
    const se = J.seismes && J.seismes.france; if (se) { let q = null, qd = 80; for (const x of se.seismes || []) { const d = dkm(c.la, c.lo, x.la, x.lo); if (x.m >= 3 && d <= qd && now - Date.parse(x.t) < 1728e5) { qd = d; q = x; } }
      if (q) E.push({ k: 'seisme', t: `Séisme de magnitude ${fr(q.m)} à ${Math.max(1, Math.round(qd))}${NB}km`, s: `${q.lieu}, ${q.quand}`, h: '#seismes', col: '#8A5A2B' }); }
  }
  const au = J.aurores && J.aurores.ce_soir, ar = au && (au.regions || []).filter(r => (r.chance || 0) >= 30).sort((x, y) => y.chance - x.chance)[0];
  if (ar) E.push({ k: 'aurore', t: 'Aurores possibles ce soir', s: `${ar.nom}, ${au.meilleure_heure || ''}`.replace(/, $/, ''), h: '#aurores', col: '#3BA56B' });
  for (const k of PRES_F) { const F = { feu: { k: 'feu', t: 'Feu de forêt détecté à 12 km', s: 'près de Voreppe, ce matin à 9 h', h: '#feux', col: '#D9472B' }, air: { k: 'air', t: 'Air médiocre aujourd’hui', s: 'Particules fines', h: c ? '#ville-' + c.id : '#', col: AIR6[3][0] }, crue: { k: 'crue', t: 'Vigilance crues orange', s: 'Isère grenobloise', h: '#crues', col: '#E0703A' }, seisme: { k: 'seisme', t: 'Séisme de magnitude 3,4 à 25 km', s: 'massif de Belledonne, cette nuit', h: '#seismes', col: '#8A5A2B' } }[k]; if (F) E.push(F); }
  return E; };
let PRESJ = null; const PRES_EV = 'emb-pres';
function usePresChezToi(c) { const [, maj] = useState(0);
  useEffect(() => { const f = () => maj(x => x + 1); window.addEventListener(PRES_EV, f); return () => window.removeEventListener(PRES_EV, f); }, []);
  useEffect(() => { if (PRESJ) return; const go = () => Promise.all([...['feux', 'crues', 'pollens', 'seismes', 'aurores'].map(chargeJS),
      AIRJ ? null : fetch((window.DATA_BASE || '') + 'd/air.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (!AIRJ) AIRJ = j && Array.isArray(j.p) ? j : 0; }).catch(() => {})])
    .then(([feux, crues, pollens, seismes, aurores]) => { PRESJ = { feux, crues, pollens, seismes, aurores }; window.dispatchEvent(new Event(PRES_EV)); });
    const t = setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 4000 }) : go()), 3000); return () => clearTimeout(t); }, []);
  try { return presChezToi(c, PRESJ || {}); } catch (e) { console.warn(e); return []; } }
const NAV_ED = ['carte', 'En direct', 'M12 13.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM8.200 15.800a5.300 5.300 0 0 1 0-7.600M15.800 8.200a5.300 5.300 0 0 1 0 7.600M5.300 18.700a9.400 9.400 0 0 1 0-13.400M18.700 5.300a9.400 9.400 0 0 1 0 13.400'],
  NAV_MO = ['modeles', 'Modèles', 'M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4'];
const navOnglets = () => { const [P, , M] = NAV; return [P, NAV_ED, NAV_MO, M, NAV_SV]; };
const NAV_SV = ['suivis', 'Suivis', 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z'], NAV_TP = ['tempete', 'Tempête', 'M4 9h10a2.500 2.500 0 1 0-2.500-2.500M4 13h14a2.500 2.500 0 1 1-2.500 2.500M4 17h6'];
const NAV = [['', 'Prévisions', 'M12 4v2M5.600 6.600l1.400 1.400M4 13h2M18 13h2M17 8l1.400-1.400M8.500 13a3.500 3.500 0 0 1 7 0M4 18h16'], ['carte', 'Carte', 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14'], ['montagne', 'Montagne', 'M3 19L10 6l4 7 2-3 5 9zM8 10l2 2 2-2'], ['tempete', 'Tempêtes', 'M4 9h10a2.500 2.500 0 1 0-2.500-2.500M4 13h14a2.500 2.500 0 1 1-2.500 2.500M4 17h6'], ['alertes', 'Alertes', 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1h-15zM10.500 20.500h3']];
// adresse #ville-… ou #jour-… : un lien vers une autre ville que la dernière vue est explicite et gagne ; un onglet rouvert sur sa propre ville ne compte pas (le téléphone peut alors retrouver la vraie position)
const URLV = (/^#(?:ville-(.+)|jour-(.+)-[0-6])$/.exec('#' + ANCR()) || []).slice(1).find(Boolean), URL0 = !!URLV && URLV !== mem('ville', '');
const CHO0 = !!mem('choisie', false) || (!!mem('ville', '') && !mem('devinee', false)), ACC0 = !URL0 && !CHO0 && mem('premiere', '') !== 'ville';   // ACC0 : carte d'accueil « Où veux-tu la météo ? » (première visite en attente, ou réseau mobile, ou GeoJS muet)
if (ACC0 && URLV) { NAVA.ancre = ''; if (NAVA.chemin) posa('', true); else try { history.replaceState(null, '', location.origin + location.pathname + location.search); } catch (e) {} }
/* ---------- accueil sur téléphone : ciel vivant (le ciel du moment en haut, puis soleil/lune/air, carte, heure par heure, 7 jours) ---------- */
const MQM = matchMedia('(max-width: 900px)');
const useMob = () => { const [m, set] = useState(MQM.matches); useEffect(() => { const f = () => set(MQM.matches); MQM.addEventListener ? MQM.addEventListener('change', f) : MQM.addListener(f); return () => MQM.removeEventListener ? MQM.removeEventListener('change', f) : MQM.removeListener(f); }, []); return m; };
const Brut = ({ s, cls }) => html`<span class=${cls} dangerouslySetInnerHTML=${{ __html: s }}/>`;
const FLE = html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
const LI = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
const P_VENT = '<path d="M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a2.5 2.5 0 1 1-2.5 2.5M3 16h8"/>', P_RAF = '<path d="M5 21V4M5 4c4-2 7 2 13 0v8c-6 2-9-2-13 0"/>', P_HUM = '<path d="M12 3.5c3.2 4.2 5.5 7.3 5.5 10a5.5 5.5 0 0 1-11 0c0-2.7 2.3-5.8 5.5-10z"/>', P_NEI = '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/>';
const AIR6 = [['#3FBF6B', '#BFE8C9'], ['#9BCB4E', '#DCEDBE'], ['#E9CF3D', '#F5EBB5'], ['#EE9C4A', '#F7D9BB'], ['#E46A7A', '#F3C5CC'], ['#A879C9', '#DFCDEB']];
// la phrase du jour : ce qui suit la première virgule passe en jaune
const Phrase = ({ s }) => { const i = s.indexOf(', '); return i < 0 ? s : html`${s.slice(0, i + 1)} <span class="vm-em">${s.slice(i + 2)}</span>`; };

// pluie dans l'heure, version ciel (validée) : encart vitré, barres claires d'une seule couleur
const PHM = ({ c, S, k0, kind }) => { const p = DBG.ph ? fauxPH(DBG.ph === 'neige') : pluie1h(c, S, k0); if (!p || p.sec) return null;
  const now = Date.now(), fort = Math.max(...p.v) >= 4, col = kind === 'mele' || p.me ? '#D6DCFF' : p.ne ? '#E2D8FF' : fort ? '#FFD27A' : '#C7DEFF', L = p.v.length * p.pas / 6e4;
  const quand = p.a === 0 ? (p.f < 0 ? 'sans arrêt en vue' : `jusqu’à ${hmn(p.fin)}`) : `dans ${Math.max(5, Math.round((p.at - now) / 3e5) * 5)}${NB}min` + (p.f >= 0 && p.f > p.a ? `, pendant ${(p.f - p.a) * p.pas / 6e4}${NB}min` : '');
  const fin = L >= 60 && L % 60 === 0 ? `+ ${L / 60}${NB}h` : `+ ${L}${NB}min`;
  return html`<div class="vm-phm"><p><svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 4.6 6 8 6 11a6 6 0 0 1-12 0c0-3 2.5-6.4 6-11z" fill=${col}/></svg><b>${p.tx}</b> <i>${quand}</i></p>
    <div class="vm-phb" style=${`grid-template-columns:repeat(${p.v.length},minmax(0,1fr))`} role="img" aria-label=${`Intensité ${p.ne ? 'de la neige' : p.me ? 'de la pluie et de la neige mêlées' : 'de la pluie'} par tranches de ${p.pas / 6e4} minutes sur ${L} minutes`}>${p.v.map(x => { const k = x >= .1 ? Math.min(1, Math.log(1 + x) / Math.log(11)) : 0; return html`<span style=${`height:${k ? Math.max(4, Math.round(4 + k * 18)) : 2}px;background:${col};opacity:${k ? 1 : .35}`}/>`; })}</div>
    <div class="vm-phl"><span>Maintenant</span><span>+ ${L / 2}${NB}min</span><span>${fin}</span></div></div>`; };
// communes du littoral (à moins de 5 km de la mer et sous 200 m) : cases de 0,04°, calculées une fois pour toutes
let LITT = null; const LITTP = fetch((window.DATA_BASE || '') + 'littoral.json').then(r => r.ok ? r.json() : []).then(a => (LITT = new Set(a))).catch(() => (LITT = new Set()));
const surMer = c => !!(LITT && c && c.la != null && LITT.has(`${Math.round(c.la / .04)}_${Math.round(c.lo / .04)}`));
// décor du bas du ciel : mer (littoral), montagne (au-dessus de 500 m ou à moins de 40 km d'un sommet), ville (plus de 100 000 habitants), campagne ailleurs
let DECO = null; const DECOP = fetch((window.DATA_BASE || '') + 'decors.json').then(r => r.ok ? r.json() : null).then(o => (DECO = o ? { v: new Set(o.v), m: new Set(o.m) } : { v: new Set(), m: null })).catch(() => (DECO = { v: new Set(), m: null }));
const decorDe = c => { if (surMer(c)) return 'mer'; const o = c && c.com; if (o && (o.k === 's' || (o.z ?? 0) >= 500)) return undefined; /* sommet, col, station, ou lieu au-dessus de 500 m : montagne (decors.json, fait par outils/decors.py, couvre les cellules des communes et celles des grandes villes de V ; ailleurs : campagne) */ if (!DECO || !DECO.m || !c || c.la == null) return undefined; const k = `${Math.round(c.la / .04)}_${Math.round(c.lo / .04)}`; return DECO.v.has(k) ? 'ville' : DECO.m.has(k) ? undefined : 'plaine'; };

// ---------- la phrase du jour, version chaleureuse ----------
// règles : partir du temps actuel (le même que le picto) ; heure exacte seulement dans les 12 h ; au-delà, des moments de la journée.
const MOM = (k, k0) => { const p = P(k), a = paris(Date.now()), dm = paris(Date.now() + 864e5), h = p.h;
  if (k - k0 <= 12) { const vh = h === 0 ? 'vers minuit' : `vers ${h}${NB}h`; return p.k === a.k || h === 0 ? vh : h < 6 ? `cette nuit ${vh}` : `demain ${vh}`; }
  const quoi = h < 6 ? 'nuit' : h < 12 ? 'matin' : h < 18 ? 'après-midi' : 'soir';
  if (p.k === a.k) return quoi === 'soir' ? 'ce soir' : quoi === 'après-midi' ? 'cet après-midi' : 'ce matin';
  // avant 7 h, « cette nuit » est celle qui se termine : la suivante se dit « dans la nuit de vendredi à samedi » ; avant 4 h, « demain » est la journée
  // qui commence (comme dans le reste de la phrase) : le jour d'après se dit par son nom (Brest, 18/12 à 2 h : « cette nuit » pour les rafales de la nuit suivante)
  if (p.k === dm.k) return quoi === 'nuit' ? (a.h < 7 ? `dans la nuit de ${a.j} à ${p.j}` : 'cette nuit') : a.h < 4 ? `${p.j} ${quoi}` : 'demain ' + quoi;
  if (quoi === 'nuit') { const v = paris(ms(k) - 864e5); return v.k === a.k ? 'cette nuit' : `dans la nuit de ${v.j} à ${p.j}`; }
  return `${p.j} ${quoi}`; };
const JOUR = k => { const p = P(k), a = paris(Date.now()), dm = paris(Date.now() + 864e5); return p.k === a.k ? 'ce soir' : p.k === dm.k ? 'demain' : p.j; };
function phrase(S, c, k0) {
  const N2 = Math.min(N, k0 + 120), ks = []; for (let k = k0; k < N2; k++) ks.push(k);
  // neige : même règle que l'encart « dans l'heure » (neige du modèle, ou température prévue <= 0,5 °C)
  // pluie verglaçante (voir serie) : jamais comptée comme de la neige, même par air gelé au sol
  // 17/12 (Raph, Lans-en-Vercors) : même règle que les tableaux et le picto (s.ty : 2 = neige, comparée à la limite pluie-neige du lieu) ; avant,
  // un thermomètre mouillé <= 1 °C suffisait et l'air sec du début de pluie annonçait « la neige arrive » 700 m sous l'iso 0
  // (typH : la règle de la bande heure par heure et de l'encart ; « mêlée » : 1)
  const ne = k => typH(S, k) === 2, wet = k => (S.r[k] || 0) >= .2 || ((S.r[k] || 0) >= .1 && (S.r[k + 1] || 0) >= .2);
  const ic = S.i[k0], nuit = /^nuit|^nuitnuages/.test(ic) || ic === 'nuit', cc = S.c[k0];
  const p1 = typeof pluie1h === 'function' ? pluie1h(c, S, k0) : null, radar = p1 && !p1.sec, rNow = radar && p1.a === 0;
  // pluie faible (>= 0,1 mm, le seuil des pictos) : une heure annoncée avec un picto de pluie ne doit jamais être dite « sèche »
  const gt = k => (S.r[k] || 0) >= .1;
  // début d'un épisode : on remonte les heures affichées juste avant (0,1 mm), sans revenir sur l'heure en cours (la bande montre la pluie dès la première heure)
  const deb = (k, f = gt, lo = k0) => { while (k - 1 > lo && f(k - 1)) k--; return k; }, finP = k => { while (k < N && gt(k)) k++; return k; };
  // ce qu'on voit maintenant (doit coller au picto)
  const maintenant = () => ic === 'mele' ? 'Pluie et neige mêlées pour l’instant' : ic === 'bruine' ? 'Bruine pour l’instant' : ic === 'verglas' || ic === 'bruinev' ? `${CIEL[ic]} pour l’instant, attention au verglas` : /pluie|averse/.test(ic) ? (ne(k0) ? 'Quelques flocons pour l’instant' : 'Quelques gouttes pour l’instant') : /neige/.test(ic) ? 'Quelques flocons pour l’instant' : /brouillard/.test(ic) ? (ic === 'brouillardg' ? 'Brouillard givrant pour l’instant' : 'Brouillard pour l’instant') : /voile/.test(ic) ? (nuit ? 'Ciel voilé' + ' pour l’instant' : 'Soleil voilé pour l’instant') : /orage|grele/.test(ic) ? 'Ciel d’orage' : cc < .15 ? (nuit ? 'Belle nuit étoilée' : 'Beau soleil') : cc <= .35 ? (nuit ? 'Nuit étoilée et quelques nuages' : 'Peu nuageux') : cc <= .7 ? (nuit ? 'Nuit entre nuages et étoiles' : 'Soleil et nuages') : cc < .95 ? (nuit ? 'Nuit très nuageuse' : 'Très nuageux') : (nuit ? 'Nuit grise mais sèche' : 'Temps gris mais sec');
  // le ciel de la prochaine journée (9 h–17 h)
  const jourSuivant = k1 => { const d = []; for (let k = k1; k < Math.min(N, k1 + 30); k++) { const h = HN(k); if (h >= 9 && h <= 17 && P(k).k !== P(k0).k) d.push(S.c[k]); } return d.length ? moy(d) : null; };
  const rafale = Math.max(...S.g.slice(k0, k0 + 24)), kr = k0 + S.g.slice(k0, k0 + 24).indexOf(rafale);
  // en cours : le radar décide quand il est là (pluie maintenant, ou rien dans l'heure : bruine seule, qu'il ne voit pas) ; sinon le modèle
  const A0 = ks.find(wet), A = A0 == null ? null : deb(A0), enCours = p1 ? rNow || (p1.sec && wet(k0)) : wet(k0);
  // risque de pluie de l'ensemble PE-AROME (%) : remplace « possible » ou « la pluie arrive » quand l'ensemble est partagé (20 à 60 %) ; arrondi à 10 %
  const pMax = l => { const v = l.map(k => S.pp && S.pp[k]).filter(x => x != null); return v.length ? Math.max(...v) : null; };
  // AROME sec mais l'ensemble voit de la pluie : la plus forte valeur écrite dans la bande (30 à 80 %) et son heure (avant : « très nuageux mais sec » au-dessus de 80 % affichés,
  // Grenoble 17/12 à 23 h, alors que la liste des jours dit « une averse n’est pas exclue du matin au soir »)
  const pAff = l => { let b = null; for (const k of l) { const v = S.pp && S.pp[k]; if (v != null && v >= 25 && Math.round(v / 10) * 10 <= 80 && (!b || v > b.p)) b = { k, p: v }; } return b; };
  const risque = (p, mom) => `${Math.round(p / 10) * 10}${NB}% de risque de pluie ${mom}`, rOk = p => p != null && p >= 20 && Math.round(p / 10) * 10 <= 80;
  // 1. neige
  const kn = ks.slice(0, 36).find(k => wet(k) && ne(k));
  // 1 bis. pluie verglaçante dans les 24 h : passe avant la neige qui suivrait
  const kv = S.vg ? ks.slice(0, 24).find(k => wet(k) && S.vg[k]) : null;
  if (kv != null && (kn == null || kv <= kn)) return kv === k0 ? 'Pluie verglaçante en ce moment, attention aux routes et aux trottoirs' : `Pluie verglaçante possible ${MOM(kv, k0)}, attention aux routes et aux trottoirs`;
  // 1 ter (avant la neige du modèle : Val-d'Isère, radar « Neige faible sans arrêt en vue » et phrase « La neige arrive demain matin »). Le radar voit tomber quelque chose maintenant alors que le modèle est sec à cette heure : le radar d'abord (mots de l'encart), puis le modèle
  if (rNow && !wet(k0)) { const f = p1.it === 'faible' ? (p1.ne ? 'Quelques flocons' : p1.me ? 'Quelques gouttes et flocons' : 'Quelques gouttes') : p1.tx, k2 = ks.slice(1, 25).find(wet), kg = ks.slice(1, 25).find(gt);
    // vent fort dans les 24 h : dit aussi (avant, la phrase du vent passait devant) ; pluie qui suit de la neige (ou l'inverse) : « puis de la pluie », pas « revient »
    const suite = rafale >= VF ? `ça va souffler fort ${MOM(kr, k0)}, rafales jusqu’à ${rafale}${NB}km/h` : k2 != null ? (kg < deb(k2) ? `encore quelques gouttes possibles ${MOM(kg, k0)}` : !!ne(k2) === !!p1.ne ? `${ne(k2) ? 'la neige' : 'la pluie'} revient ${MOM(deb(k2), k0)}` : `puis ${ne(k2) ? 'de la neige' : 'de la pluie'} ${MOM(deb(k2), k0)}`) : kg != null ? `quelques gouttes possibles ${MOM(kg, k0)}` : 'puis au sec';
    return `${f} ${p1.fin == null ? 'pour l’instant' : `jusqu’à ${hmn(p1.fin)}`}, ${suite}`; }
  // remonte sur les heures de neige de la bande (violet, typH) ; cm : ceux des heures de neige seulement (la mêlée compte en mm d'eau, jamais en cm)
  if (kn != null) { const kd = deb(kn, k => gt(k) && ne(k)); let cm = 0, k = kd; while (k < N && (wet(k) || wet(k + 1) || gt(k))) { if (ne(k)) cm += (S.n[k] || 0) * CMM(S.tt[k]); k++; } cm = Math.round(cm);
    return kd === k0 ? `Il neige${cm >= 1 ? `, ${cm}${NB}cm attendus` : ''}, ça se calme ${MOM(k, k0)}` : `La neige arrive ${MOM(kd, k0)}, ${cm >= 2 ? `environ ${cm}${NB}cm au sol` : 'quelques flocons au programme'}`; }
  // 2. orage
  const ko = ks.slice(0, 24).find(k => (S.or[k] || 0) >= 50 && wet(k));
  if (ko != null) return `${ko === k0 ? 'L’orage gronde' : 'Ambiance orageuse ' + MOM(ko, k0)}, mieux vaut rester à l’abri`;
  // 3. vent fort
  if (rafale >= VF) return `Ça va souffler fort ${MOM(kr, k0)}, rafales jusqu’à ${rafale}${NB}km/h`;
  // 4. la pluie arrive dans l'heure : le radar le voit
  // pluie et neige mêlées : les mots de l'encart (« Pluie et neige mêlées dans 20 min »)
  if (radar && !enCours) { const dn = `dans ${Math.max(5, Math.round((p1.at - Date.now()) / 3e5) * 5)}${NB}min`, q = p1.me ? `pluie et neige mêlées ${dn}` : `la ${p1.ne ? 'neige' : 'pluie'} arrive ${dn}`;
    return gt(k0) || /pluie|averse|bruine|neige|mele|verglas/.test(ic) ? MAJ(q) : `Sec pour l’instant, ${q}`; }
  // 5. sinon : maintenant, puis la journée à venir (le reste d'aujourd'hui avant 16 h, demain ensuite)
  const hNow = paris(Date.now()).h, demain = hNow >= 16 || hNow < 4;
  // « demain » = la prochaine journée : le lendemain si on est le soir, mais la journée qui commence si on est après minuit (avant 4 h)
  const apMin = demain && hNow < 4, kDem = paris(ms(k0) + 864e5).k, jourVise = k => apMin ? P(k).k === P(k0).k : P(k).k === kDem;   // 17/12 23 h, Grenoble : « demain … quelques averses le matin » venait du samedi 7 h
  const kj = ks.filter(k => { const h = HN(k); return demain ? jourVise(k) && h >= 7 && h <= 21 && k - k0 < 40 : P(k).k === P(k0).k && h <= 21; });
  const mn = Math.min(...S.tt.slice(k0, k0 + 12));
  const catC = v => v < .15 ? 0 : v <= .35 ? 1 : v <= .7 ? 2 : v < .95 ? 3 : 4;
  const kNuit = demain ? ks.filter(k => k - k0 < 16 && (apMin ? P(k).k === P(k0).k && HN(k) < 7 : P(k).k === P(k0).k ? HN(k) >= hNow : HN(k) < 7)) : [], nG = kNuit.filter(gt), nMax = nG.length ? Math.max(...nG.map(k => S.r[k] || 0)) : 0;
  // avant 22 h le même jour : « ce soir » (Paris, 18/12 à 16 h : « de la pluie cette nuit » pour 16 h–17 h)
  const soirN = l => apMin || l.every(k => P(k).k !== P(k0).k || HN(k) >= 22) ? 'cette nuit' : l.every(k => P(k).k === P(k0).k && HN(k) < 22) ? 'ce soir' : 'ce soir et cette nuit';
  const pluieMaint = () => rNow && p1.it !== 'faible' ? `${p1.tx} pour l’instant` : ne(k0) || (rNow && p1.ne) ? 'Quelques flocons pour l’instant' : ic === 'mele' ? 'Pluie et neige mêlées pour l’instant' : ic === 'bruine' ? 'Bruine pour l’instant' : ic === 'verglas' || ic === 'bruinev' ? `${CIEL[ic]} pour l’instant` : (S.r[k0] || 0) >= 1 ? 'Il pleut pour l’instant' : 'Quelques gouttes pour l’instant';
  const avant = enCours ? pluieMaint()
    : demain && nG.length && !gt(k0) ? (m => nG.some(ne) ? `Quelques flocons ${m}` : (pn => pn != null && pn >= 20 && pn < 60 ? MAJ(risque(pn, m)) : nMax >= 1 ? `De la pluie ${m}` : `Quelques gouttes ${m}`)(pMax(nG)))(soirN(nG))
    : demain && mn <= -3 ? 'Nuit glaciale' : maintenant();
  if (!kj.length) return `${avant}, ${A == null ? 'pas de pluie en vue' : 'la pluie arrive ' + MOM(A, k0)}`;
  // fin d'un épisode de pluie : première heure sans pluie affichée ; « le soleil revient » seulement de jour (Raph : pas de soleil à 19 h en décembre)
  const calme = (k, l) => moy(l.map(x => S.c[x])) <= .6 && jour(c, ms(k)) ? 'le soleil revient' : 'ça se calme';
  const part = k => { const h = HN(k); return h < 12 ? 'le matin' : h < 18 ? 'l’après-midi' : 'en soirée'; };
  const ciel = v => v < .15 ? 'du soleil' : v <= .35 ? 'du soleil et quelques nuages' : v <= .7 ? 'soleil et nuages' : v < .95 ? 'un ciel très nuageux' : 'un ciel gris';
  const jourC = kj.filter(k => HN(k) >= 9 && HN(k) <= 17), cm = moy((jourC.length ? jourC : kj).map(k => S.c[k]));
  const pl = kj.filter(wet), tx = Math.round(Math.max(...kj.map(k => S.tt[k])));
  // brouillard maintenant : première heure sans brouillard (dans les 10 h) = dissipation
  // (pas d'heure de dissipation quand l'heure d'avant n'est en brouillard que d'après les relevés : le modèle n'en voit pas, on ne sait pas quand il se lèvera)
  const kDis = /brouillard/.test(ic) ? (k => k != null && S.broK && S.broK.includes(k - 1) ? null : k)(ks.slice(1, 11).find(k => !/brouillard/.test(S.i[k])) ?? null) : null;
  // brouillard demain matin (au moins 2 heures entre 6 h et 11 h, sans pluie) : on le dit, avec l'heure de dissipation
  const kbm = kj.filter(k => HN(k) >= 6 && HN(k) <= 11 && /brouillard/.test(S.i[k])), brDem = demain && kbm.length >= 2 ? (() => { const f = kbm[kbm.length - 1] + 1, g = kbm.some(k => S.i[k] === 'brouillardg'); return `${g ? 'brouillard givrant' : 'brouillard'} le matin${HN(f) <= 14 ? ` (dissipation vers ${HN(f)}${NB}h)` : ''}`; })() : '';
  // en journée : on part de maintenant et on dit ce qui change d'ici le soir
  if (!demain && hNow >= 8) { const fin = '', mt = maintenant().replace(' pour l’instant', '').replace(/^(Brouillard( givrant)?)$/, (_, b) => hNow < 12 ? b + ' ce matin' + (kDis != null && HN(kDis) <= 15 ? `, dissipation vers ${HN(kDis)}${NB}h` : '') : b), cat = v => v < .15 ? 0 : v <= .35 ? 1 : v <= .7 ? 2 : v < .95 ? 3 : 4;
    const jG2 = kj.filter(gt);
    const pj = pMax(jG2), pi_ = /Brouillard/.test(mt) ? '' : ' pour l’instant';
    if (!pl.length && jG2.length) return `${mt}${pi_}, ${rOk(pj) ? risque(pj, MOM(jG2[0], k0)) : 'quelques gouttes possibles ' + MOM(jG2[0], k0)}`;
    // AROME sec : on garde la phrase d'AROME (cohérente avec les pictos), le risque de l'ensemble reste visible heure par heure
    const prJ = !pl.length && !jG2.length ? pAff(kj.filter(k => k > k0)) : null;
    if (prJ) return `${mt}${pi_}, ${risque(prJ.p, MOM(prJ.k, k0))}`;
    if (!pl.length) { const tard = kj.filter(k => HN(k) >= Math.max(hNow + 2, 12) && HN(k) <= 17), ct = tard.length ? moy(tard.map(k => S.c[k])) : cc;
      return cat(ct) === cat(cc) && !/Brouillard/.test(mt) ? `${mt} jusqu’au soir${fin}` : `${mt}${/Brouillard/.test(mt) ? '' : ' pour l’instant'}, ${ct < .15 ? 'grand soleil' : ct <= .35 ? 'quelques passages nuageux' : ct <= .7 ? 'des éclaircies' : ct < .95 && cat(cc) >= 4 ? 'quelques éclaircies' : /Brouillard/.test(mt) ? 'un ciel gris' : 'ça se couvre'} ${hNow < 12 ? 'cet après-midi' : 'en fin de journée'}${fin}`; }
    const a1 = deb(pl[0]), pp_ = pl.some(ne) ? null : pMax(pl), hj = !enCours && pp_ != null && pp_ >= 20 && pp_ < 60;   // AROME fait pleuvoir, l'ensemble hésite
    // il pleut maintenant : jusqu'à quand (première heure sans pluie affichée), et si elle revient ensuite (Barcelonnette, 18/12 à 13 h : « ça se calme vers 21 h »
    // alors que la pluie s'arrêtait à 14 h et reprenait à 17 h)
    if (enCours) { const e0 = finP(k0), k2 = kj.find(k => k > e0 && wet(k)), kg2 = kj.find(k => k > e0 && gt(k));
      if (e0 > kj[kj.length - 1]) return `${avant}, ${pl.filter(ne).length >= pl.length * .6 ? 'de la neige' : pl.some(ne) ? 'de la pluie et de la neige' : 'de la pluie'} jusqu’au soir${fin}`;
      if (k2 != null) return `${avant}, ${kg2 < deb(k2, gt, e0) ? `encore quelques gouttes possibles ${MOM(kg2, k0)}` : `${ne(k2) ? 'la neige' : 'la pluie'} revient ${MOM(deb(k2, gt, e0), k0)}`}${fin}`;
      return `${avant}, ${calme(e0, kj.filter(k => k >= e0))} ${MOM(e0, k0)}${fin}`; }
    if (pl.length >= kj.length * .6) return `${mt + (/Brouillard/.test(mt) ? '' : ' pour l’instant')}, ${hj ? risque(pp_, MOM(a1, k0)) : (pl.filter(ne).length >= pl.length * .6 ? 'la neige' : 'la pluie') + ' arrive ' + MOM(a1, k0) + ' et s’installe'}${fin}`;
    return `${mt}, ${hj || (pl.length <= 2 && rOk(pp_)) ? risque(pp_, MOM(a1, k0)) : (pl.length <= 2 ? 'une averse possible' : 'la pluie arrive') + ' ' + MOM(a1, k0)}${fin}`; }
  let d;
  const jG = kj.filter(gt);
  // nuit et demain sous le même ciel gris (ou partagé) : une seule phrase au lieu de deux qui se répètent
  // (seulement si la nuit n'a que des gouttes : pas « quelques gouttes possibles » sur 2 mm)
  const prD = !pl.length && !jG.length ? pAff(kj) : null;
  if (demain && !enCours && !pl.length && !prD && !nG.some(wet) && mn > -3 && catC(cc) >= 2 && catC(cm) === catC(cc)) { const base = catC(cm) === 4 ? 'Ciel gris' : catC(cm) === 3 ? 'Très nuageux' : 'Entre nuages et éclaircies', g = [nG.length && soirN(nG), jG.length && (part(jG[0]) === 'le matin' ? 'demain matin' : part(jG[0]) === 'l’après-midi' ? 'demain après-midi' : 'demain soir')].filter(Boolean);
    return g.length ? `${base} jusqu’à demain soir, quelques gouttes possibles ${g.join(' et ')}` : `${base}, temps sec jusqu’à demain soir`; }
  const pd = pMax(jG);
  if (!pl.length && jG.length) d = `${ciel(cm).replace(/^un /, '')}, ${rOk(pd) ? risque(pd, part(jG[0])) : 'quelques gouttes possibles ' + part(jG[0])}`;
  else if (prD) d = `${ciel(cm).replace(/^un /, '')}, ${risque(prD.p, part(prD.k))}`;
  else if (!pl.length) d = cm < .15 ? 'grand soleil' : cm <= .35 ? 'du soleil et quelques nuages' : cm <= .7 ? 'soleil et nuages, au sec' : cm < .95 ? 'très nuageux mais sec' : 'ciel gris mais sec';
  else if (pl.length >= kj.length * .6) d = pl.some(ne) ? 'de la neige presque toute la journée' : 'de la pluie presque toute la journée';
  else { const a1 = deb(pl[0], gt, kj[0] - 1), b1 = pl[pl.length - 1], av = kj.filter(k => k < a1), ap = kj.filter(k => k >= finP(b1)), mot = pl.some(ne) ? 'de la neige' : pl.length <= 2 && Math.max(...pl.map(k => S.r[k] || 0)) < 1 ? 'quelques averses' : 'de la pluie';
    const pq_ = pl.some(ne) ? null : pMax(pl), hes = pq_ != null && pq_ >= 20 && pq_ < 60, mp = hes ? risque(pq_, part(a1)) : `${mot} ${part(a1)}`;   // l'ensemble hésite : on donne le risque
    if ((av.length < 3 || (demain && HN(a1) < 12)) && ap.length >= 3) d = `${mp}, puis ${moy(ap.map(k => S.c[k])) <= .6 ? 'des éclaircies' : 'ça se calme'}`;
    else if (av.length >= 3 && ap.length < 3 && (!demain || HN(a1) >= 12)) d = `${ciel(moy(av.map(k => S.c[k])))} puis ${mp}`;
    else d = hes ? `${ciel(cm)}, ${mp}` : `${ciel(cm)} avec ${mot === 'de la pluie' ? 'un passage pluvieux' : mot} ${part(a1)}`; }
  const quand = demain ? 'demain' : hNow >= 12 ? 'cet après-midi' : 'aujourd’hui';
  if (brDem && !pl.length) d = `${brDem}, puis ${d}`;
  // brouillard maintenant, tôt le matin : heure de dissipation, puis le reste de la journée
  if (!demain && !enCours && /brouillard/.test(ic) && kDis != null && HN(kDis) <= 15 && hNow < 12) return `${ic === 'brouillardg' ? 'Brouillard givrant' : 'Brouillard'} ce matin, dissipation vers ${HN(kDis)}${NB}h, puis ${d}`;
  return `${avant}, ${quand} ${d}`.replace(' cet après-midi', ' cet après-midi').replace('aujourd’hui de la pluie cet après-midi', 'de la pluie cet après-midi');
}
window.PHRASE_TEST = () => V.map(c => { try { const S = serie(c), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1); return [c.n, CIEL[S.i[k0]], phrase(S, c, k0), S.say]; } catch (e) { return [c.n, 'err', String(e)]; } });

function CielM({ c, S, k0, fav, setFavs, favs, setCity, large, children }) {
  // décor (mer, plaine, ville ou montagne) : attend littoral.json et decors.json (petits, arrivés bien avant d'habitude) plutôt que d'afficher la montagne puis de la remplacer ; 2,5 s au plus
  const [lt, setL] = useState(0); useEffect(() => { if (!LITT || !DECO) { const tm = setTimeout(() => setL(x => x || 1), 2500); Promise.all([LITTP, DECOP]).then(() => { clearTimeout(tm); setL(2); }); } }, []);
  const decoPret = !!(LITT && DECO) || lt > 0;
  const ic = S.i[k0], so = soleil(c), dk = DBG.ciel && DBG.ciel.split('-'), kind = dk ? dk[0] : window.CIELV ? CIELV.kind(ic, S.c[k0]) : 'couvert', lum = dk ? dk[1] : window.CIELV && so && so.ms ? CIELV.lum(Date.now(), so.ms[0], so.ms[1]) : 'jour';
  const pluie = DBG.ph || (() => { const p = pluie1h(c, S, k0); return p && !p.sec; })(), haut = large ? 640 : pluie ? 470 : 415, lw = large ? Math.min(2400, Math.max(1200, Math.ceil(innerWidth / 240) * 240)) : 0;
  const pret = VIVE || !!dk;   // tant que les relevés et les nuages observés ne sont pas chargés, on n'affiche ni ciel, ni picto, ni phrase qui vont changer
  const deco = decorDe(c), fond = useMemo(() => window.CIELV && pret && decoPret ? CIELV.html(kind, lum, { h: haut, w: lw || undefined, decor: deco, t: so && so.ms ? (Date.now() - so.ms[0]) / (so.ms[1] - so.ms[0]) : .5 }) : `<div class="vm-fattente" style="position:absolute;inset:0;background:${lum === 'nuit' ? 'linear-gradient(#141B30,#27304A)' : lum === 'aube' ? 'linear-gradient(#4F5D80,#B98E80)' : 'linear-gradient(#6F8DAE,#AFC0D2)'}"></div>`, [kind, lum, haut, lw, deco, pret, decoPret]);
  // décor posé avant que l'affichage soit fluide (classe anim-ok pas encore là) : affiché d'emblée, sans fondu (le fondu, figé à son début, le laissait invisible jusqu'à anim-ok, plusieurs secondes) ; un décor qui change ensuite garde son fondu
  const fq = useRef({}); if (fq.current.s !== fond) fq.current = { s: fond, f: !document.documentElement.classList.contains('anim-ok') };
  const o = S.rec ? S.rec.o : releve(c), lp = lpn(c, S, k0); const kt = Array.from({ length: N }, (_, k) => k).filter(k => P(k).k === P(k0).k), MM = { tx: Math.max(...kt.map(k => S.t[k])), tn: Math.min(...kt.map(k => S.t[k])), rr: kt.filter(k => k >= k0).reduce((a, k) => a + (S.r[k] || 0), 0) };
  // « Sec d’ici ce soir » seulement si la bande horaire n'affiche aucune pluie d'ici minuit et que le radar ne voit rien (avant : cumul brut >= 0,2 mm, d'où « Sec » sous 0,1 mm à 17 h,
  // ou « Pluie < 1 mm » sans aucune heure affichée) ; neige (heures en cm) : « Neige … cm » quand elle domine
  { const kr = kt.filter(k => k >= k0 && (S.r[k] || 0) >= .1), sn = kr.filter(k => typH(S, k) === 2), p = DBG.ph ? null : pluie1h(c, S, k0), rad = p && !p.sec && !kr.includes(k0) ? p.v.reduce((a, x) => a + x, 0) * p.pas / 36e5 : 0;
    MM.pl = kr.filter(k => !sn.includes(k)).reduce((a, k) => a + S.r[k], 0) + (p && p.ne ? 0 : rad); MM.cm = sn.reduce((a, k) => a + S.n[k] * CMM(S.tt[k]), 0) + (p && p.ne ? rad : 0);
    // pluie et neige mêlées (typH : 1) pour la moitié au moins des mm : « Pluie et neige … mm »
    const mm = kr.filter(k => typH(S, k) === 1).reduce((a, k) => a + S.r[k], 0) + (p && p.me ? rad : 0);
    MM.mot = MM.cm > 0 && (MM.pl < .05 || sn.length >= kr.length - sn.length) ? 'Neige' : MM.pl >= .05 ? (mm >= MM.pl * .5 ? 'Pluie et neige' : 'Pluie') : null; MM.v = MM.mot === 'Neige' ? MM.cm : MM.pl; }
  const temp = !VIVE ? html`<b class="att" aria-label="Chargement"><i/></b>` : S.rec && S.rec.o.m <= 45 ? (v => html`${v < 0 ? html`<span class="vm-moins">−</span>` : ''}${Math.abs(Math.trunc(v))}<small class="vm-dec">,${Math.abs(Math.round(v * 10)) % 10}</small>`)(Math.round((S.rec.o.tr ? tNow(S) : S.rec.o.t) * 10) / 10) : fr(S.t[k0]);
  return html`<div class=${'vm-ciel vm-' + kind + (large ? ' vd-ciel' : '')} data-nosnippet><div class=${'vm-fond' + (fq.current.f ? ' vm-fige' : '')} dangerouslySetInnerHTML=${{ __html: fond }}/>
    <div class=${large ? 'vd-in' : ''}><div class="vm-in">
      <div class=${'vm-lieu' + (c.n.length > 22 ? ' vm-l3' : c.n.length > 14 ? ' vm-l2' : '')}><svg class="vm-pin" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" fill="#fff"/><circle cx="12" cy="10" r="2.6" fill="rgba(40,60,100,.55)"/></svg><${Lieu} c=${c} favs=${favs} setCity=${setCity} suivie=${fav} h1/><button type="button" class="star" aria-pressed=${fav} aria-label=${fav ? `Retirer ${c.n} de mes villes` : `Ajouter ${c.n} à mes villes`} onClick=${() => setFavs(fav ? favs.filter(i => i !== c.id) : [...favs, c.id])}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill=${fav ? '#FFC85A' : 'none'} stroke=${fav ? '#FFC85A' : '#fff'} stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg></button></div>
      <div class="vm-now"><p class="vm-t">${temp}<span class="vm-dg">°C</span></p><div class="vm-c">${!pret ? html`<span class="vm-pic vm-att"/>` : window.CIELV && html`<${Brut} s=${CIELV.picto(kind, lum)} cls="vm-pic"/>`}<p class=${'vm-cl' + (lp && pret ? ' vm-cll' : '')}>${!pret ? html`<b class="att vm-attl" aria-label="Chargement"><i/></b>` : html`<span>${dk ? kind : CIEL[ic]}${S.g[k0] >= VF ? ', vent fort' : ''}</span>${lp ? html`<span class="vm-lpi">${LI(P_NEI)}<span class="lpl">${lp.replace(/^Neige/, 'neige')}</span><span class="lpc">${lp.replace(/^Neige\s*/, '')}</span></span>` : ''}`}</p>${Math.abs(S.f[k0] - S.tt[k0]) >= 1 && html`<p class="vm-res">Ressenti ${fr(S.f[k0])}${NB}°C</p>`}${pret && S.brR && S.brR.k === k0 && !/brouillard/.test(ic) && html`<p class="vm-res vm-brr"><b>Risque de brouillard${S.brR.g ? ' givrant' : ''}</b> par endroits</p>`}</div></div>
      <${ObsL} o=${o} cls="vm-obs"/>
      <p class="vm-h1">${pret ? html`<${Phrase} s=${phrase(S, c, k0)}/>` : html`<span class="vm-skp" aria-label="Chargement"><i/><i/></span>`}</p>
      <${PHM} c=${c} S=${S} k0=${k0} kind=${kind}/>
      <div class="vm-dl"><span>${LI(P_VENT)}Vent <b>${S.w[k0]}</b>${NB}km/h</span><i/><span>${LI(P_RAF)}Rafales <b>${S.g[k0]}</b></span><i/><span>${LI(P_HUM)}${MM.mot ? html`${MM.mot} <b>${MM.v < 1 ? `<${NB}1` : Math.round(MM.v)}</b>${NB}${MM.mot === 'Neige' ? 'cm' : 'mm'}` : html`<b>Sec</b> d’ici ce soir`}</span>${false && html`<i/><span>${LI(P_NEI)}${lp.replace(/\s*(\d[\d\s\u202f\u00a0]*\s*m)$/, '\u00a0')}<b class="vm-lp">${(lp.match(/(\d[\d\s\u202f\u00a0]*\s*m)$/) || [''])[0]}</b></span>`}</div>
    </div>${large && html`<div class="vd-c">${children}</div>`}</div></div>`;
}

// détails des petites cartes de l'accueil (Air, Fête du jour) : la carte entière est un bouton ; feuille qui monte du bas (mobile) ou fenêtre centrée (ordinateur)
const useFeuille = x => useEffect(() => { const k = e => { if (e.key === 'Escape') x(); }; addEventListener('keydown', k); const b = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', k); document.body.style.overflow = b; }; }, []);
const Feuille = ({ ic, t, sous, x, children }) => { useFeuille(x);
  return html`<div class="dt-f" onClick=${e => { if (e.target === e.currentTarget) x(); }}><div class="dt-p" role="dialog" aria-modal="true" aria-label=${t}>
    <div class="dt-h"><div><p class="dt-t">${ic}${t}</p>${sous && html`<p class="dt-s">${sous}</p>`}</div><button type="button" class="dt-x" onClick=${x} aria-label="Fermer">×</button></div>${children}</div></div>`; };
const CHEVK = html`<svg class="vm-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
// indice européen de la qualité de l'air (Agence européenne pour l'environnement) : 6 classes, conseils d'après ses recommandations
const AIRN = [['bon', '0 à 20', 'Bon : profitez des activités en plein air.', 'Rien à signaler.'],
  ['correct', '20 à 40', 'Correct : pas de gêne attendue, activités en plein air possibles pour tous.', 'Les personnes sensibles peuvent réduire les efforts intenses en plein air si elles ressentent une gêne.'],
  ['moyen', '40 à 60', 'Moyen : pas de restriction pour la plupart des gens, mais gare aux efforts intenses et prolongés en cas de gêne (toux, gorge irritée).', 'Les personnes sensibles réduisent les efforts intenses en plein air.'],
  ['médiocre', '60 à 80', 'Médiocre : réduisez les efforts physiques intenses en plein air, surtout si vous ressentez une gêne.', 'Les personnes sensibles réduisent les activités en plein air.'],
  ['mauvais', '80 à 100', 'Mauvais : évitez les efforts physiques intenses en plein air.', 'Les personnes sensibles restent de préférence à l’intérieur.'],
  ['très mauvais', 'plus de 100', 'Très mauvais : évitez les activités physiques en plein air.', 'Les personnes sensibles restent à l’intérieur.']];
let POLJ = null, AIRJ = null;
// détail de l'air (air.json, écrit par outils/plus.py) : polluants du moment et indice heure par heure sur 3 jours, case de 0,5° la plus proche ; null si absent ou trop vieux
const POLN = [['pm2_5', 'Particules fines', 'PM2,5'], ['pm10', 'Particules', 'PM10'], ['ozone', 'Ozone', 'O₃'], ['nitrogen_dioxide', 'Dioxyde d’azote', 'NO₂']];
const airDet = c => { const A = AIRJ; if (!A || !Array.isArray(A.p) || Date.now() - Date.parse(A.run) > 216e5) return null; let b = null, bd = .5;
  for (const q of A.p) { const d = (q[0] - c.la) ** 2 + ((q[1] - c.lo) * Math.cos(c.la * Math.PI / 180)) ** 2; if (d < bd) { bd = d; b = q; } }
  if (!b) return null; const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})/.exec(A.t0 || ''); if (!m) return null;
  const t0 = minuitP(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) + +m[4] * 36e5, pol = (A.pol || []).map((k, i) => ({ k, v: b[2][i], s: b[3][i] })).filter(x => x.v != null);
  const sm = Math.max(-1, ...pol.map(x => x.s == null ? -1 : x.s)), dom = sm >= 0 ? pol.find(x => x.s === sm) : null;
  return { pol, dom, t0, h: b[4] || [] }; };
const nvAir = q => q <= 20 ? 0 : q <= 40 ? 1 : q <= 60 ? 2 : q <= 80 ? 3 : q <= 100 ? 4 : 5;
// courbe de l'indice sur 3 jours : bandes des classes en fond, nuits ombrées, repère sur l'heure actuelle
const AirCourbe = ({ c, d }) => { const H0 = d.h, n = H0.length; if (n < 6) return null; const now = Date.now(), W = 340, H = 132, L = 26, R = 8, T = 8, B = 22;
  const vmax = Math.max(60, Math.ceil(Math.max(...H0.filter(v => v != null)) / 20) * 20), X = i => L + (W - L - R) * i / (n - 1), Y = v => T + (H - T - B) * (1 - Math.min(v, vmax) / vmax);
  const bandes = [0, 20, 40, 60, 80, 100].filter(v => v < vmax).map((v, i) => { const hi = i === 5 ? vmax : Math.min(v + 20, vmax); return html`<rect x=${L} width=${W - L - R} y=${Y(hi)} height=${Y(v) - Y(hi)} fill=${AIR6[i][1]} opacity=".55"/>`; });
  const nd = Math.ceil(n / 24), sj = Array.from({ length: nd }, (_, j) => solZ(c, 90.833, Math.round((d.t0 + j * 864e5 - minuitP(now)) / 864e5))), hr = t => (t - d.t0) / 36e5;
  // nuits : de minuit au lever, du coucher au lever suivant, du dernier coucher à la fin
  const bornes = [0]; sj.forEach(s => { if (s.a && s.b) bornes.push(hr(s.a), hr(s.b)); }); bornes.push(n - 1);
  const ombre = []; for (let k = 0; k + 1 < bornes.length; k += 2) { const x1 = X(Math.max(0, Math.min(n - 1, bornes[k]))), x2 = X(Math.max(0, Math.min(n - 1, bornes[k + 1]))); if (x2 > x1) ombre.push(html`<rect x=${x1} y=${T} width=${x2 - x1} height=${H - T - B} fill="#13224A" opacity=".07"/>`); }
  const JC = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }), jours = sj.map((_, j) => [Math.min(j * 24 + 12, n - 1), j === 0 ? 'auj.' : JC.format(d.t0 + j * 864e5 + 12 * 36e5)]);
  const pts = H0.map((v, i) => v == null ? null : [X(i), Y(v)]), seg = []; let cur = '';
  pts.forEach(q => { if (!q) { if (cur) seg.push(cur); cur = ''; return; } cur += (cur ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }); if (cur) seg.push(cur);
  const ia = (now - d.t0) / 36e5, va = ia >= 0 && ia <= n - 1 ? H0[Math.round(ia)] : null;
  const gr = []; for (let v = 0; v <= vmax; v += vmax > 100 ? 40 : 20) gr.push(v);
  return html`<svg class="dt-gr" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Indice européen de la qualité de l’air à ${c.n}, heure par heure sur 3 jours`}>
    ${bandes}${ombre}
    ${gr.map(v => html`<text x=${L - 5} y=${Y(v) + 3.5} text-anchor="end" class="dt-k">${v}</text>`)}
    ${[1, 2].filter(j => j * 24 < n).map(j => html`<line x1=${X(j * 24)} x2=${X(j * 24)} y1=${T} y2=${H - B} stroke="#13224A" stroke-opacity=".18"/>`)}
    ${jours.map(([i, t]) => html`<text x=${X(i)} y=${H - 6} text-anchor="middle" class="dt-k">${t}</text>`)}
    ${seg.map(dd => html`<path d=${dd} fill="none" stroke="#13224A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`)}
    ${va != null && html`<line x1=${X(ia)} x2=${X(ia)} y1=${T} y2=${H - B} stroke="#13224A" stroke-width="1" stroke-dasharray="3 3"/><circle cx=${X(ia)} cy=${Y(va)} r="4.5" fill=${AIR6[nvAir(va)][0]} stroke="#fff" stroke-width="2"/>
      <text x=${X(ia) + (ia > n * .75 ? -7 : 7)} y=${Y(va) > T + 30 ? T + 11 : Y(va) + 18} text-anchor=${ia > n * .75 ? 'end' : 'start'} class="dt-k dt-k2">maintenant · ${va}</text>`}
  </svg>`; };
const DetAir = ({ c, x }) => { const p = plus(c), nv = p.aq <= 20 ? 0 : p.aq <= 40 ? 1 : p.aq <= 60 ? 2 : p.aq <= 80 ? 3 : p.aq <= 100 ? 4 : 5, a = AIRN[nv], [pol, setPol] = useState(POLJ);
  const [aj, setAj] = useState(AIRJ);
  useEffect(() => { if (AIRJ) return; fetch((window.DATA_BASE || '') + 'd/air.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { AIRJ = j && Array.isArray(j.p) ? j : 0; setAj(AIRJ); }).catch(() => { AIRJ = 0; setAj(0); }); }, []);
  const ad = aj ? airDet(c) : null, nomP = k => POLN.find(z => z[0] === k) || [k, k, ''];
  useEffect(() => { if (POLJ) return; fetch((window.DATA_BASE || '') + 'd/pollens/jour.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { POLJ = j && j.une ? j : 0; setPol(POLJ); }).catch(() => setPol(0)); }, []);
  const quand = PLUS && PLUS.run ? hmn(Date.parse(PLUS.run)) : null, ens = pol && pol.calendrier && pol.calendrier.en_saison || [];
  return html`<${Feuille} ic=${SVL.air} t="Qualité de l’air" sous=${c.n} x=${x}>
    <div class="dt-air"><p class="dt-big" style=${`color:${nv >= 2 ? '#13224A' : AIR6[nv][0]}`}><i style=${`background:${AIR6[nv][0]}`}/>${MAJ(a[0])}</p><p class="dt-mu">indice européen ${Math.round(p.aq)}${quand ? ` · valeur du moment, calcul de ${quand}` : ''}</p></div>
    <div class="dt-ech" role="img" aria-label=${`Échelle de l’indice européen : ${a[0]}`}>${AIR6.map((k, i) => html`<div class=${'dt-e' + (i === nv ? ' on' : '')}><u style=${`background:${i === nv ? k[0] : k[1]};${i === nv ? 'outline-color:' + k[0] : ''}`}/><span>${AIRN[i][0]}</span><small>${AIRN[i][1]}</small></div>`)}</div>
    <div class="dt-bl"><p class="dt-c">${a[2]}</p><p class="dt-c2"><b>Personnes sensibles</b> (asthme, maladies du cœur ou des poumons, enfants, personnes âgées) : ${a[3].replace(/^Les personnes sensibles /, '').replace(/^Rien/, 'rien')}</p></div>
    ${ad && ad.pol.length > 0 && html`<div class="dt-bl"><p class="dt-st">Les polluants en ce moment</p>${ad.dom && html`<p class="dt-tx" style="margin:0 0 8px">C’est ${ad.dom.k === 'ozone' ? 'l’ozone' : ad.dom.k === 'nitrogen_dioxide' ? 'le dioxyde d’azote' : ad.dom.k === 'pm10' ? 'les particules (PM10)' : 'les particules fines (PM2,5)'} qui fixe${ad.dom.k.startsWith('pm1') ? 'nt' : ''} l’indice.</p>`}
      <ul class="dt-pol">${ad.pol.map(q => { const nm = nomP(q.k), cl = q.s == null ? null : nvAir(q.s), dm = ad.dom && ad.dom.k === q.k;
        return html`<li class=${dm ? 'dm' : ''}><span class="dt-pn">${nm[1]} <small>${nm[2]}</small>${dm && html`<em>fixe l’indice</em>`}</span><span class="dt-pv"><b>${q.v}</b> µg/m³</span>
          <span class="dt-pb" aria-hidden="true"><u style=${`width:${q.s == null ? 0 : Math.max(4, Math.min(100, q.s))}%;background:${cl == null ? '#C9D3E1' : AIR6[cl][0]}`}/></span><span class="dt-pc">${cl == null ? '' : AIRN[cl][0]}</span></li>`; })}</ul></div>`}
    ${ad && ad.h.filter(v => v != null).length >= 6 && html`<div class="dt-bl"><p class="dt-st">L’indice sur 3 jours</p><${AirCourbe} c=${c} d=${ad}/><p class="dt-tx" style="font-size:12px;color:#8A93A3;margin-top:4px">Prévision heure par heure · nuits ombrées</p></div>`}
    <div class="dt-bl"><p class="dt-st">Comment se lit l’indice</p><p class="dt-tx">Il retient le plus mauvais des polluants mesurés par le modèle : particules fines (PM2,5 et PM10), ozone, dioxyde d’azote et dioxyde de soufre. Plus il est bas, plus l’air est sain.</p></div>
    <a class="dt-lien" href="#pollens" onClick=${x}><span><b>Pollens</b>${pol === null ? html`<small>chargement…</small>` : pol ? html`<small>${ens.length ? `En ce moment : ${ens.map(e => e.nom || e).join(', ')}. ` : ''}${pol.une.titre}</small>` : html`<small>Prévisions des pollens en Europe</small>`}</span>${CHEVK}</a>
    <p class="dt-src">Indice européen de la qualité de l’air (Agence européenne pour l’environnement), calculé par le service Copernicus (CAMS) et servi par Open-Meteo.</p>
  <//>`; };
// Fête du jour : fetes.json = { "MM-JJ": "Prénom" } (calendrier des Postes, un prénom par jour)
const FJ = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }), FJ2F = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }), FJ2 = { format: d => FJ2F.format(d).replace(/^1 /, '1er ') };
const sansAcc = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const FETEX = { 'Noël': 'Noël', 'Sylvestre': 'Saint-Sylvestre', 'Jour de l’an': 'Jour de l’an' };   // dates remarquables du calendrier
const fjour = (dj, j0) => { const d = new Date(j0 + dj * 864e5); return { d, k: FETF.format(d) }; };
const DetFete = ({ x }) => { const j0 = Date.now(), f = fete(), [q, setQ] = useState(''), sem = Array.from({ length: 7 }, (_, i) => { const o = fjour(i + 1, j0); return { ...o, n: FETES && FETES[o.k] }; }).filter(o => o.n);
  const dj = k => { for (let i = 0; i < 366; i++) if (fjour(i, j0).k === k) return i; return null; };
  const rem = Object.keys(FETEX).map(n => { const k = FETES && Object.keys(FETES).find(k => FETES[k] === n); const i = k ? dj(k) : null; return i != null && i > 0 ? { n: FETEX[n], i, d: fjour(i, j0).d } : null; }).filter(Boolean).sort((a, b) => a.i - b.i);
  const qs = sansAcc(q.trim()), res = qs.length >= 2 && FETES ? Object.keys(FETES).filter(k => sansAcc(FETES[k]).split(/[\s’'-]+/).some(w => w.startsWith(qs))).map(k => ({ k, n: FETES[k], i: dj(k) })).sort((a, b) => a.i - b.i).slice(0, 6) : [];
  const dans = i => i === 0 ? 'aujourd’hui' : i === 1 ? 'demain' : `dans ${i}${NB}jours`;
  return html`<${Feuille} ic=${LI('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', 18)} t="Fête du jour" sous=${MAJ(FJ.format(j0))} x=${x}>
    <div class="dt-air"><p class="dt-big">${f || '—'}</p>${f && !Object.values(FETEX).includes(f) && f !== 'Noël' && html`<p class="dt-mu">Bonne fête à toutes les personnes qui portent ce prénom.</p>`}</div>
    ${sem.length > 0 && html`<div class="dt-bl"><p class="dt-st">Les 7 prochains jours</p><ul class="dt-l">${sem.map((o, i) => html`<li><span>${i === 0 ? 'Demain' : MAJ(FJ.format(o.d).replace(/\s\d+\s\S+$/, ''))}<small>${FJ2.format(o.d)}</small></span><b>${o.n}</b></li>`)}</ul></div>`}
    ${rem.length > 0 && html`<div class="dt-bl"><p class="dt-st">À venir</p><ul class="dt-l">${rem.map(o => html`<li><span>${o.n}<small>${FJ2.format(o.d)}</small></span><b class="dt-in">${dans(o.i)}</b></li>`)}</ul></div>`}
    <div class="dt-bl"><label class="dt-st" for="dt-q">Quand fête-t-on… ?</label><input id="dt-q" class="dt-in2" type="search" placeholder="Un prénom, par exemple Léa" value=${q} onInput=${e => setQ(e.target.value)} autocomplete="off"/>
      ${qs.length >= 2 && html`<ul class="dt-l dt-res">${res.length ? res.map(o => html`<li><span>${o.n}<small>${FJ2.format(fjour(o.i, j0).d)}</small></span><b class="dt-in">${dans(o.i)}</b></li>`) : html`<li class="dt-vide">Ce prénom n’est pas dans le calendrier utilisé (un prénom par jour).</li>`}</ul>`}</div>
    <p class="dt-src">Calendrier des Postes (un prénom par jour), d’après le dépôt gladys-fete-du-jour.</p>
  <//>`; };

// détails des cartes Soleil et Lune de l'accueil : fenêtre qui monte du bas (mobile) ou centrée (ordinateur)
// formules astronomiques usuelles (approximations du soleil de la NOAA, déjà utilisées par soleil(), et lune de basse précision type SunCalc, ~quelques minutes)
const AR = Math.PI / 180, ASTJ = ms => ms / 864e5 - .5 + 2440588 - 2451545, AST_E = AR * 23.4397;
const astRA = (l, b) => Math.atan2(Math.sin(l) * Math.cos(AST_E) - Math.tan(b) * Math.sin(AST_E), Math.cos(l)), astDec = (l, b) => Math.asin(Math.sin(b) * Math.cos(AST_E) + Math.cos(b) * Math.sin(AST_E) * Math.sin(l));
const astSol = d => { const M = AR * (357.5291 + .98560028 * d), L = M + AR * (1.9148 * Math.sin(M) + .02 * Math.sin(2 * M) + .0003 * Math.sin(3 * M)) + AR * 102.9372 + Math.PI; return { dec: astDec(L, 0), ra: astRA(L, 0) }; };
const astLun = d => { const L = AR * (218.316 + 13.176396 * d), M = AR * (134.963 + 13.064993 * d), F = AR * (93.272 + 13.22935 * d), l = L + AR * 6.289 * Math.sin(M), b = AR * 5.128 * Math.sin(F); return { ra: astRA(l, b), dec: astDec(l, b), dist: 385001 - 20905 * Math.cos(M) }; };
// hauteur de la lune (radians) au-dessus de l'horizon
const lunH = (ms, la, lo) => { const d = ASTJ(ms), m = astLun(d), H = AR * (280.16 + 360.9856235 * d) + AR * lo - m.ra, phi = AR * la; const h = Math.asin(Math.sin(phi) * Math.sin(m.dec) + Math.cos(phi) * Math.cos(m.dec) * Math.cos(H)), hr = Math.max(0, h); return h + .0002967 / Math.tan(hr + .00312536 / (hr + .08901179)); };
// part éclairée (0-1) et phase (0 nouvelle lune, 0,5 pleine lune) à un instant
const lunIll = ms => { const d = ASTJ(ms), s = astSol(d), m = astLun(d), sd = 149598000, phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)),
    inc = Math.atan2(sd * Math.sin(phi), m.dist - sd * Math.cos(phi)), an = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { f: (1 + Math.cos(inc)) / 2, p: .5 + .5 * inc * (an < 0 ? -1 : 1) / Math.PI }; };
// minuit (heure de Paris) du jour qui contient ms
const minuitP = ms => { const o = {}; for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) o[p.type] = p.value;
  return ms - ((+o.hour % 24) * 3600 + +o.minute * 60 + +o.second) * 1000 - ms % 1000; };
// lever et coucher de la lune dans la journée (heure de Paris) : recherche par pas de 2 h avec interpolation (méthode de SunCalc)
const lunTemps = (c, t0) => { const hc = .133 * AR, alt = h => lunH(t0 + h * 36e5, c.la, c.lo) - hc; let h0 = alt(0), lev = null, cou = null;
  for (let i = 1; i <= 24; i += 2) { const h1 = alt(i), h2 = alt(i + 1), a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a), ye = (a * xe + b) * xe + h1, d = b * b - 4 * a * h1; let n = 0, x1 = 0, x2 = 0;
    if (d >= 0) { const dx = Math.sqrt(d) / (Math.abs(a) * 2); x1 = xe - dx; x2 = xe + dx; if (Math.abs(x1) <= 1) n++; if (Math.abs(x2) <= 1) n++; if (x1 < -1) x1 = x2; }
    if (n === 1) { if (h0 < 0) lev = i + x1; else cou = i + x1; } else if (n === 2) { lev = i + (ye < 0 ? x2 : x1); cou = i + (ye < 0 ? x1 : x2); }
    if (lev != null && cou != null) break; h0 = h2; }
  return { lev: lev == null ? null : t0 + lev * 36e5, cou: cou == null ? null : t0 + cou * 36e5 }; };
// prochain instant où la phase passe par v (0 = nouvelle lune, 0,5 = pleine lune), à quelques minutes près
const lunProch = (t, v) => { const ec = ms => { const x = lunIll(ms).p - v; return ((x % 1) + 1.5) % 1 - .5; }; let a = t, ea = ec(a);
  for (let k = 0; k < 24 * 32; k += 6) { const b = t + (k + 6) * 36e5, eb = ec(b); if (ea < 0 && eb >= 0 && eb - ea < .5) { let lo = a, hi = b; for (let j = 0; j < 30; j++) { const m = (lo + hi) / 2; if (ec(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; } a = b; ea = eb; } return null; };
const lunNom = p => p < .03 || p > .97 ? 'Nouvelle lune' : p < .22 ? 'Premier croissant' : p < .28 ? 'Premier quartier' : p < .47 ? 'Gibbeuse croissante' : p < .53 ? 'Pleine lune' : p < .72 ? 'Gibbeuse décroissante' : p < .78 ? 'Dernier quartier' : 'Dernier croissant';
// dessin d'une lune (phase p) de rayon r
const LunSvg = ({ p, r = 9, cls = 'pi' }) => { const k = Math.cos(2 * Math.PI * p) * r, cr = p < .5, w = 2 * r + 6, c = w / 2, d = `M${c} ${c - r}A${r} ${r} 0 0 ${cr ? 1 : 0} ${c} ${c + r}A${Math.abs(k)} ${r} 0 0 ${(k > 0) === cr ? 0 : 1} ${c} ${c - r}z`;
  return html`<svg class=${cls} viewBox=${`0 0 ${w} ${w}`} aria-hidden="true"><circle cx=${c} cy=${c} r=${r} fill="#D7DEE6"/><path d=${d} fill="#F2C84B"/><circle cx=${c} cy=${c} r=${r} fill="none" stroke="#B5C0CC" stroke-width=${Math.max(1, r / 9)}/></svg>`; };
// soleil : instants (ms) où le soleil passe à une hauteur donnée (zénith en degrés : 90,833 lever, 96 aube civile, 84 heure dorée), même calcul que soleil()
const solZ = (c, zen, dj = 0) => { const d = new Date(Date.now() + dj * 864e5), j0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), n = Math.round((j0 - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1),
    eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g)), de = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g),
    la = c.la * AR, ha = Math.acos(Math.cos(zen * AR) / (Math.cos(la) * Math.cos(de)) - Math.tan(la) * Math.tan(de)) / AR, midi = j0 + (720 - 4 * c.lo - eq) * 6e4;
  return { de, midi, a: isNaN(ha) ? null : midi - 4 * ha * 6e4, b: isNaN(ha) ? null : midi + 4 * ha * 6e4, duree: isNaN(ha) ? null : 8 * ha }; };
const dureeTx = mn => `${Math.floor(mn / 60)}${NB}h${NB}${String(Math.round(mn % 60)).padStart(2, '0')}`;
const JOURF = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }), jourL = ms => JOURF.format(ms);
const DATEF = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }), dateL = ms => DATEF.format(ms).replace(/^1 /, '1er ');

// la fenêtre (même allure que celle des scénarios)
const FenD = ({ t, sous, x, children }) => { useEffect(() => { const k = e => { if (e.key === 'Escape') x(); }; addEventListener('keydown', k); const b = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', k); document.body.style.overflow = b; }; }, []);
  return html`<div class="dtf" onClick=${e => { if (e.target === e.currentTarget) x(); }}><div class="dtp" role="dialog" aria-modal="true" aria-label=${typeof t === 'string' ? t : 'Détails'}>
    <div class="dth"><div><p class="dtt">${t}</p>${sous && html`<p class="dts">${sous}</p>`}</div><button type="button" class="dtx" onClick=${x} aria-label="Fermer">×</button></div>${children}</div></div>`; };

const SoleilD = ({ c }) => { const z = solZ(c, 90.833), h = solZ(c, 90.833, -1), civ = solZ(c, 96), dor = solZ(c, 84), now = Date.now();
  const dd = z.duree != null && h.duree != null ? Math.round((z.duree - h.duree) * 60) : null, varT = dd == null ? null : Math.abs(dd) < 5 ? 'comme hier' : `${dd > 0 ? '+' : '−'}${Math.abs(dd) < 60 ? Math.abs(dd) + NB + 's' : Math.floor(Math.abs(dd) / 60) + NB + 'min' + NB + String(Math.abs(dd) % 60).padStart(2, '0')} par rapport à hier`;
  const hmax = 90 - Math.abs(c.la - z.de / AR);
  // prochain solstice : jour où la déclinaison change de sens
  let sol = null; { const lg = ms => { const T = ASTJ(ms) / 36525, M = (357.52911 + 35999.05029 * T) * AR, C = (1.914602 - .004817 * T) * Math.sin(M) + .019993 * Math.sin(2 * M) + .000289 * Math.sin(3 * M);   // longitude apparente du soleil (Meeus, chap. 25)
      return ((280.46646 + 36000.76983 * T + C - .00569 - .00478 * Math.sin((125.04 - 1934.136 * T) * AR)) % 360 + 360) % 360; };
    // prochain passage de la longitude du soleil à 90° (solstice de juin) ou 270° (solstice de décembre), à un quart d'heure près
    for (let k = 0, a0 = lg(now); k < 370 && !sol; k++) { const t1 = now + (k + 1) * 864e5, a1 = lg(t1);
      for (const v of [90, 270]) if (((a0 - v + 360) % 360) > 180 && ((a1 - v + 360) % 360) < 180) { let lo = t1 - 864e5, hi = t1; for (let j = 0; j < 24; j++) { const m = (lo + hi) / 2; if (((lg(m) - v + 360) % 360) > 180) lo = m; else hi = m; } sol = { ms: hi, hiver: (v === 270) === (c.la >= 0) }; }
      a0 = a1; } }
  const jSol = sol ? Math.round((minuitP(sol.ms) - minuitP(now)) / 864e5) : null;
  const solTx = !sol ? null : sol.hiver ? (jSol === 0 ? 'Solstice d’hiver aujourd’hui : demain, les jours commencent à rallonger.' : `Les jours raccourcissent encore jusqu’au solstice d’hiver, le ${dateL(sol.ms)}, puis rallongent.`)
    : (jSol === 0 ? 'Solstice d’été aujourd’hui : demain, les jours commencent à raccourcir.' : `Les jours rallongent encore jusqu’au solstice d’été, le ${dateL(sol.ms)}, puis raccourcissent.`);
  // durée du jour sur l'année (du 1er janvier au 31 décembre)
  const an = new Date(now).getUTCFullYear(), j1 = Math.round((Date.UTC(an, 0, 1) - minuitP(now)) / 864e5), nj = (Date.UTC(an + 1, 0, 1) - Date.UTC(an, 0, 1)) / 864e5;
  const D = Array.from({ length: nj }, (_, i) => { const s = solZ(c, 90.833, j1 + i); return s.duree == null ? (s.de * c.la > 0 ? 1440 : 0) : s.duree; }), auj = -j1;
  const W = 340, H = 120, L = 34, R = 8, T = 10, B = 20, mn = Math.floor(Math.min(...D) / 60) * 60, mx = Math.ceil(Math.max(...D) / 60) * 60, X = i => L + (W - L - R) * i / (nj - 1), Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn || 1));
  const pas = mx - mn > 600 ? 240 : 120, gr = []; for (let v = mn; v <= mx; v += pas) gr.push(v);
  const MS = ['janv.', 'avr.', 'juil.', 'oct.'], MJ = [0, 90, 181, 273];
  const L1 = (ic, t, v, s) => html`<div class="dtl"><span class="dti">${ic}</span><span class="dtn">${t}${s && html`<small>${s}</small>`}</span><b>${v}</b></div>`;
  return html`<div class="dtb">
    <div class="dtg"><div><span>Lever</span><b>${z.a ? hmn(z.a) : '—'}</b></div><div><span>Midi solaire</span><b>${hmn(z.midi)}</b></div><div><span>Coucher</span><b>${z.b ? hmn(z.b) : '—'}</b></div></div>
    ${L1(LI('<path d="M5 17a7 7 0 0 1 14 0"/><path d="M2 20h20M12 4v4M9 7l3-3 3 3"/>', 17), 'Aube civile', civ.a ? hmn(civ.a) : '—', 'il fait assez clair pour se passer d’éclairage')}
    ${L1(LI('<path d="M5 17a7 7 0 0 1 14 0"/><path d="M2 20h20M12 4v4M9 5l3 3 3-3"/>', 17), 'Crépuscule civil', civ.b ? hmn(civ.b) : '—')}
    ${dor.b && z.b && L1(LI('<circle cx="12" cy="15" r="4"/><path d="M12 6v2M4 15H2M22 15h-2M6.3 9.3l1.4 1.4M17.7 9.3l-1.4 1.4M2 20h20"/>', 17), 'Heure dorée du soir', `${hmn(dor.b)} – ${hmn(z.b)}`, 'lumière douce et chaude, soleil à moins de 6° de l’horizon')}
    ${L1(LI('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>', 17), 'Durée du jour', z.duree != null ? dureeTx(z.duree) : '—', varT)}
    ${L1(LI('<path d="M3 20h18M3 20L17 6"/><path d="M9 20a6 6 0 0 0-1.8-4.2"/>', 17), 'Hauteur maximale du soleil', `${fr(Math.round(hmax))}°`, `à ${hmn(z.midi)}`)}
    ${solTx && html`<p class="dtp2">${solTx}</p>`}
    <p class="dtu">Durée du jour au fil de l’année ${an}</p>
    <svg class="dtgr" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Durée du jour à ${c.n} au fil de l’année`}>
      ${gr.map(v => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#E6EAF0"/><text x=${L - 5} y=${Y(v) + 3.5} text-anchor="end" class="dtk">${v / 60}${NB}h</text>`)}
      ${MJ.map((j, k) => html`<text x=${X(j)} y=${H - 5} class="dtk">${MS[k]}</text>`)}
      <path d=${'M' + D.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')} fill="none" stroke="#F0A92E" stroke-width="2.4" stroke-linejoin="round"/>
      ${auj >= 0 && auj < nj && html`<line x1=${X(auj)} x2=${X(auj)} y1=${T} y2=${H - B} stroke="#13224A" stroke-width="1" stroke-dasharray="3 3"/><circle cx=${X(auj)} cy=${Y(D[auj])} r="4.5" fill="#F0A92E" stroke="#fff" stroke-width="2"/>
        <text x=${X(auj) + (auj > nj * .8 ? -6 : 6)} y=${Y(D[auj]) - 8} text-anchor=${auj > nj * .8 ? 'end' : 'start'} class="dtk dtk2">aujourd’hui · ${dureeTx(D[auj])}</text>`}
    </svg>
    <p class="dtsrc">Heures calculées pour ${c.n} (formules de la NOAA), à une minute près ; relief non pris en compte.</p></div>`; };

const LuneD = ({ c }) => { const now = Date.now(), m0 = minuitP(now), il = lunIll(now), lt = lunTemps(c, m0), lt2 = lunTemps(c, minuitP(m0 + 30 * 36e5)), pl = lunProch(now, .5), nv = lunProch(now, 0);
  const hd = (a, b) => a ? hmn(a) : b ? html`${hmn(b)}<small> demain</small>` : '—';
  const jours = Array.from({ length: 30 }, (_, i) => { const t = m0 + i * 864e5 + 12 * 36e5; return { t, p: lunIll(t).p }; });
  const ev = [[pl, 'Prochaine pleine lune'], [nv, 'Prochaine nouvelle lune']].filter(e => e[0]).sort((a, b) => a[0] - b[0]);
  const jp = t => { const j = Math.round((minuitP(t) - m0) / 864e5); return j === 0 ? 'aujourd’hui' : j === 1 ? 'demain' : `dans ${j}${NB}jours`; };
  return html`<div class="dtb">
    <div class="dtlh"><${LunSvg} p=${il.p} r=${38} cls="dtlg"/><div><b>${lunNom(il.p)}</b><span>Éclairée à ${Math.round(il.f * 100)}${NB}%</span><span>${il.p < .5 ? 'croissante : elle grossit chaque soir' : 'décroissante : elle diminue chaque nuit'}</span></div></div>
    <div class="dtg dtg2"><div><span>Lever</span><b>${hd(lt.lev, lt2.lev)}</b></div><div><span>Coucher</span><b>${hd(lt.cou, lt2.cou)}</b></div></div>
    ${ev.map(([t, n]) => html`<div class="dtl"><span class="dti"><${LunSvg} p=${n.includes('pleine') ? .5 : 0} r=${8}/></span><span class="dtn">${n}<small>${jp(t)}</small></span><b>${MAJ(jourL(t))}, vers ${hmn(Math.round(t / 9e5) * 9e5)}</b></div>`)}
    <p class="dtu">Les phases des 30 prochains jours</p>
    <div class="dtcal" role="list">${jours.map((j, i) => { const p = paris(j.t), k = pl && minuitP(pl) === minuitP(j.t) ? 'Pleine lune' : nv && minuitP(nv) === minuitP(j.t) ? 'Nouvelle lune' : '';
      return html`<div class=${'dtc' + (i === 0 ? ' on' : '') + (k ? ' ev' : '')} role="listitem" title=${`${MAJ(jourL(j.t))} : ${lunNom(j.p).toLowerCase()}`}><span>${i === 0 ? 'auj.' : p.d}</span><${LunSvg} p=${j.p} r=${8}/>${k && html`<small>${k === 'Pleine lune' ? 'pleine' : 'nouvelle'}</small>`}</div>`; })}</div>
    <a class="dtlien" href="#ciel">Voir le ciel de nuit : planètes, étoiles filantes, nuages cette nuit ›</a>
    <p class="dtsrc">Lever et coucher calculés pour ${c.n} à quelques minutes près ; relief non pris en compte.</p></div>`; };

const hm2 = t => t.replace(/^(\d+)\s*h\s*(\d*)$/, (_, h, m) => `${h}:${m || '00'}`);
// phase de lune en court pour les petites cartes du mobile (le nom entier y était coupé par « … ») ; sur ordinateur (quatre cartes) le nom entier tient ;
// il reste aussi dans la fenêtre de détail et pour les lecteurs d'écran
const LUNC = { 'Premier croissant': '1er croissant', 'Premier quartier': '1er quartier', 'Gibbeuse croissante': 'Gibbeuse', 'Gibbeuse décroissante': 'Gibbeuse', 'Dernier quartier': 'Der. quartier', 'Dernier croissant': 'Der. croissant' };
function TrioM({ c, quatre }) {
  const s = soleil(c), x = plus(c), l = lune(), g = gain(c), f = fete(), f1 = fete(1), [det, setDet] = useState(null), fer = () => setDet(null), ferme = fer;
  const CHV = html`<i class="vm-chv" aria-hidden="true">›</i>`;
  const nv = x.air ? (x.aq <= 20 ? 0 : x.aq <= 40 ? 1 : x.aq <= 60 ? 2 : x.aq <= 80 ? 3 : x.aq <= 100 ? 4 : 5) : -1;
  // mobile : pollen notable du moment (même fichier que la fenêtre Air, chargé une seule fois) ; rien hors saison
  const [pj, setPj] = useState(POLJ); useEffect(() => { if (quatre || POLJ !== undefined && POLJ !== null) return; fetch((window.DATA_BASE || '') + 'd/pollens/jour.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { POLJ = j && j.une ? j : 0; setPj(POLJ); }).catch(() => {}); }, []);
  const pe = pj && pj.calendrier && pj.calendrier.en_saison || [], pol = pe.length ? (pe[0].nom || pe[0]) : '';
  return html`<div class=${'vm-trio' + (quatre ? '' : ' vm-trio-m')}>
    ${s && html`<button type="button" class="vm-k vm-kb" onClick=${() => setDet('soleil')} aria-label=${`Soleil : lever ${s[0]}, coucher ${s[1]}. Voir plus`}>${CHV}<p class="vm-kt">${SVL.lev}Soleil</p><strong class="nw">${quatre ? `${hm2(s[0])} – ${hm2(s[1])}` : html`<span class="vm-sl">${hm2(s[0])}</span><span class="vm-sl vm-slc">${hm2(s[1])}</span>`}</strong>${g && html`<span>${g === 'comme hier' ? (quatre ? 'Jour comme hier' : 'comme hier') : quatre ? `${g} depuis hier` : `${g} vs hier`}</span>`}</button>`}
    <button type="button" class="vm-k vm-kb" onClick=${() => setDet('lune')} aria-label=${`Lune : ${l.n.toLowerCase()}, éclairée à ${l.f} %. Voir plus`}>${CHV}<p class="vm-kt">${l.svg}Lune</p><strong class="nw">${quatre ? l.n : LUNC[l.n] || l.n}</strong><span>Éclairée à ${l.f}${NB}%</span></button>
    ${nv >= 0 ? html`<button type="button" class="vm-k vm-kb" onClick=${() => setDet('air')} aria-label=${`Qualité de l’air : ${x.air}, voir le détail`}>${CHV}<p class="vm-kt">${SVL.air}Air</p><strong style=${quatre ? '' : `color:${nv >= 2 ? '#13224A' : AIR6[nv][0]}`}>${!quatre && html`<i class="vm-aird" style=${`background:${AIR6[nv][0]}`}/>`}${MAJ(x.air)}</strong>${!quatre && pol && html`<span class="vm-pol">Pollen : ${pol}</span>`}<span class="vm-air" aria-hidden="true">${AIR6.map((k, i) => html`<u class=${i === nv ? 'on' : ''} style=${`background:${i === nv ? k[0] : k[1]};${i === nv ? 'outline-color:' + k[0] : ''}`}/>`)}</span></button>`
      : x.uv ? html`<div class="vm-k"><p class="vm-kt">${SVL.uv}UV</p><strong>${x.uv.v}</strong><span>${x.uv.m}</span></div>` : ''}
    ${quatre && html`<button type="button" class="vm-k vm-kb" onClick=${() => setDet('fete')} aria-label=${`Fête du jour : ${f || 'aucune'}, voir les prochaines fêtes`}>${CHV}<p class="vm-kt">${LI('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', 18)}Fête du jour</p><strong>${f || '—'}</strong>${f1 && html`<span>Demain ${f1}</span>`}</button>`}
  </div>${det === 'soleil' && html`<${FenD} t=${html`${SVL.lev}Soleil`} sous=${`${c.n} · ${jourL(Date.now())}`} x=${fer}><${SoleilD} c=${c}/></${FenD}>`}
  ${det === 'lune' && html`<${FenD} t=${html`${l.svg}Lune`} sous=${`${c.n} · ${jourL(Date.now())}`} x=${fer}><${LuneD} c=${c}/></${FenD}>`}${!quatre && f && html`<button type="button" class="vm-fete vm-feteb" onClick=${() => setDet('fete')}>${LI('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', 15)}Fête du jour : <b>${f}</b>${f1 ? ` · demain ${f1}` : ''}${CHEVK}</button>`}
  ${det === 'air' && html`<${DetAir} c=${c} x=${ferme}/>`}${det === 'fete' && html`<${DetFete} x=${ferme}/>`}`;
}

// couleur de la température (même échelle que l'ancien graphique : chaud ambre → vert → turquoise → bleu → froid indigo)
const TST = [[25, '#F0A818'], [16, '#7DBB3C'], [8, '#19B09A'], [0, '#2686F0'], [-5, '#4B62D8']];
// « Plus de données » sous la frise (bouton à droite de la légende, fermé par défaut, choix retenu dans le navigateur) : lignes en plus, alignées sur les mêmes colonnes d'heures,
// rangées par intérêt. Seulement ce que le site a vraiment heure par heure pour le lieu (fichier du département, AROME) ; iso 0 et pression d'AROME,
// sinon (heure manquante dans la collecte) interpolés entre les pas de 3 h du mélange de modèles, comme dans les cartes des jours.
// Lignes « Neige dès » et « Orage » : seulement quand elles disent quelque chose (il tombe quelque chose, risque d'orage d'au moins 20 %).
const HPLUS = (() => { try { return new URLSearchParams(location.search).get('hplus') !== '0'; } catch (e) { return true; } })();   // « Plus de données » pour tous (17/12) ; ?hplus=0 : sans
const rosee = (t, h) => { if (t == null || !(h > 0)) return null; const g = Math.log(Math.min(h, 100) / 100) + 17.62 * t / (243.12 + t); return 243.12 * g / (17.62 - g); };   // point de rosée (formule de Magnus)
// iso 0 et « neige dès » d'une heure k (lignes Iso 0 et Neige dès) : même iso 0 pour l'affichage et pour borner la limite (capI)
const hpVal = (S, c, k) => { const z = zde(c), i0 = isoT(c, S, ms(k)), r = iso7({ t: S.tt[k], z0: i0 }, z);
  return { r, iso: r.v == null ? null : Math.round(r.v / 50) * 50, ln: (S.r[k] || 0) >= .1 ? lpnK(c, S, ms(k), S.tt[k], z, i0, { r: S.r[k], h: S.h[k] }) : null }; };
const hpLignes = (S, c, ks) => {
  const q = D.villes[c.i] || {}, z = zde(c), L = [];
  const val = (a, cle, k) => a && a[k] != null ? a[k] : melI(c, ms(k), cle);
  const cel = f => ks.map(f), HV = ks.map(k => hpVal(S, c, k));
  // iso 0 : valeur arrondie à 50 m, « inversion » dessous quand il fait plus doux en altitude qu'au lieu (iso7 / inv7, même règle que les cartes des jours)
  const z0 = HV.map(o => o.r);
  if (z0.some(r => r.v != null)) L.push({ n: 'Iso 0', u: 'm', c: z0.map(r => html`<span title=${r.inv ? 'Inversion : plus doux en altitude qu’au sol' : undefined}>${r.v == null ? '–' : r.v < 50 ? 'sol' : NBm(Math.round(r.v / 50) * 50)}${r.inv && html`<small class="iv">inversion</small>`}</span>`) });
  // neige dès (altitude où il tombe surtout de la neige, 70 %) : seulement aux heures où il tombe quelque chose, tant qu'AROME ou AROME-PI la donnent ;
  // toujours au moins LNI sous l'iso 0 de la même colonne (hpVal)
  const ln = HV.map(o => o.ln);
  if (ln.some(v => v != null)) L.push({ n: 'Neige dès', u: 'm', c: ln.map(v => html`<span>${v == null ? '' : v <= 100 ? 'plaine' : NBm(v)}</span>`) });
  // risque d'orage (AROME, %) : ligne seulement s'il atteint 20 % sur la frise
  if (ks.some(k => (S.or[k] || 0) >= 20)) L.push({ n: 'Orage', u: 'risque %', c: cel(k => { const v = S.or[k] || 0; return html`<span>${v >= 10 ? html`<b class=${v >= 50 ? 'or2' : 'or1'}>${Math.round(v / 10) * 10}</b>` : ''}</span>`; }) });
  // ressenti (refroidissement éolien) : en bleu quand il est nettement plus froid que la température (3° ou plus)
  L.push({ n: 'Ressenti', u: '°C', c: cel(k => html`<span>${S.tt[k] - S.f[k] >= 3 ? html`<b class="fd">${fr(S.f[k])}°</b>` : fr(S.f[k]) + '°'}</span>`) });
  if (ks.some(k => S.h[k] != null)) {
    L.push({ n: 'Humidité', u: '%', c: cel(k => html`<span>${S.h[k] == null ? '–' : Math.round(S.h[k])}</span>`) });
    L.push({ n: 'Point de rosée', u: '°C', c: cel(k => { const d = rosee(S.tt[k], S.h[k]); return html`<span>${d == null ? '–' : fr(Math.round(d)) + '°'}</span>`; }) }); }
  // pression au niveau de la mer, petite flèche quand elle monte ou baisse d'au moins 1,5 hPa en 3 h (tendance barométrique nette)
  const pm = k => val(S.pm, 'pm', k);
  if (ks.some(k => pm(k) != null)) L.push({ n: 'Pression', u: 'hPa', c: cel(k => { const p = pm(k), p3 = pm(k - 3), d = p != null && p3 != null ? p - p3 : 0;
    return html`<span class="vm-xp">${p == null ? '–' : html`${Math.round(p)}${Math.abs(d) >= 1.5 ? html`<i class="tp" title=${`${d > 0 ? '+' : '−'}${fr(Math.abs(Math.round(d * 2) / 2))} hPa en 3 h`}>${d > 0 ? '↗' : '↘'}</i>` : ''}`}</span>`; }) });
  // nuages : couverture totale du ciel (%), les trois étages réunis ; « voile » dessous quand ce sont surtout des nuages d'altitude (fins, le picto reste clair) (couches supposées indépendantes : 1 − (1 − bas)(1 − moyens)(1 − hauts))
  if (q.cm && q.ch) L.push({ n: 'Nuages', u: '%', c: cel(k => { const f = v => Math.min(1, Math.max(0, (v || 0) / 100)), b = S.cl[k], m = q.cm[OFF - 1 + k], h = q.ch[OFF - 1 + k];
    return html`<span title=${`bas ${Math.round(b||0)} · moyens ${Math.round(m||0)} · hauts ${Math.round(h||0)}`}>${b == null && m == null && h == null ? '–' : Math.round((1 - (1 - f(b)) * (1 - f(m)) * (1 - f(h))) * 100)}${f(h) >= .5 && 1 - (1 - f(b)) * (1 - f(m)) < .3 && html`<small class="iv vo">voile</small>`}</span>`; }) });
  return L; };
// ---------- « Plus de données » v2 (17/12) ----------
// Demande de Raph : déplié, le tableau de huit lignes de chiffres était « indigeste ». Deuxième version, au plus près de la maquette qu'il a préférée :
// - une colonne de gauche étroite et collée (elle reste visible quand on fait défiler les heures) : libellés courts de la frise (Temp., Pluie, Vent) puis,
//   pour chaque famille, un intertitre au-dessus (En altitude, Air, Ciel) et les libellés courts de ses lignes avec une petite icône au trait ; frise et
//   familles commencent à sa droite (une colonne par heure ; sur ordinateur, colonnes un peu plus étroites pour voir autant d'heures qu'avant) ;
// - familles en bandeaux arrondis, fonds à peine teintés, crème et gris-bleu en alternance, de l'air entre eux ;
// - En altitude : iso 0 en courbe fine, valeur au-dessus d'un point rond toutes les 3 h ; dessous, « neige dès » en pointillés avec points et valeurs
//   (toujours sous l'iso 0, voir capI), un tiret discret aux heures sans neige ;
// - Air : ressenti et humidité à chaque heure (point de rosée en infobulle sur l'humidité) ;
// - Ciel : couverture nuageuse en petite jauge à chaque heure, % dessous ; pression en courbe fine bleue avec 4 valeurs et une flèche de tendance
//   colorée à la fin (6 dernières heures) ; risque d'orage s'il y en a.
// Par défaut depuis le 17/12 (Raph l'a approuvée) ; ?hplus=v1 : l'ancien tableau de lignes de chiffres
const HPV2 = (() => { try { return new URLSearchParams(location.search).get('hplus') !== 'v1'; } catch (e) { return true; } })();
const IC2 = { t: '<path d="M8 2.5a1.6 1.6 0 0 1 1.6 1.6v5.7a3 3 0 1 1-3.2 0V4.1A1.6 1.6 0 0 1 8 2.5z"/><path d="M8 7.5v4"/>', p: '<path d="M8 2.2C10 5 12 7.2 12 9.6a4 4 0 0 1-8 0C4 7.2 6 5 8 2.2z"/>',
  v: '<path d="M2 6h7.5a2 2 0 1 0-2-2M2 9.5h10a2 2 0 1 1-2 2M2 13h5"/>', n: '<path d="M4.6 12.5h6.9a2.7 2.7 0 0 0 .3-5.4A3.8 3.8 0 0 0 4.7 8a2.3 2.3 0 0 0-.1 4.5z"/>',
  b: '<path d="M2.5 11.5a5.5 5.5 0 1 1 11 0"/><path d="M8 11.5l2.4-3.2"/>', o: '<path d="M9.2 1.8 4.6 9h3.1l-1 5.2L11.4 7H8.3z"/>',
  i: '<path d="M1.5 8h13" stroke="#E08A2E" stroke-width="1.8"/>', s: '<path d="M1.5 8h13" stroke="#7A5BE0" stroke-width="1.6" stroke-dasharray="3 2.4"/>' };
// MAQUETTE ligne Nuages (17/12, rien en ligne) : ?nuages=a (barre en deux teintes : foncé = bas + moyens, clair = voile d'altitude ; « voile » sous le chiffre),
// ?nuages=b (trois étages à la Météociel : Hauts, Moyens, Bas en %, case grisée d'autant plus foncée que le ciel est couvert) ; sans paramètre : inchangé
// MAQUETTE ?titres=0 (17/12, demande de Raph) : sans les intertitres En altitude, Air, Ciel (bandeaux colorés gardés, nom de la famille pour les lecteurs d'écran), pour gagner de la hauteur
// choix de Raph (17/12) : intertitres retirés et nuages en trois étages par défaut ; ?titres=1 et ?nuages=total pour l'ancien affichage, ?nuages=a pour la barre en deux teintes
// maquettes (17/12) : ?pd=1 à 4 effets du bouton « Plus de données » proposés par ChatGPT (1 bordure orbitale, 2 halo, 3 reflet sur fond bleu, 4 étincelle),
// &rejoue=1 pour les revoir à chaque apparition ; ?hpm=1 : flèches sur mobile, colonne de libellés étroite qui part avec le défilement, famille altitude plus basse ;
// ?hpm=2 : la même chose, et « Plus de données » ouvre des pastilles pour choisir les familles à afficher (Altitude, Humidité, Nuages, Pression), choix retenu
// choix de Raph (17/12) : effet « halo » (2) sur le bouton Plus de données et tableau mobile resserré (1) par défaut ; ?pd=0 / ?hpm=0 : sans ; ?pd=1..4, ?hpm=2 : maquettes
const PDV = (q => /^[0-4]$/.test(q || '') ? +q : 2)(QS.get('pd')), PDR = QS.get('rejoue') === '1', HPM = (q => q === '0' || q === '1' || q === '2' ? +q : 1)(QS.get('hpm')), PDC = ['', 'md-orbit', 'md-halo', 'md-shine', 'md-spark'];
const TIT0 = QS.get('titres') !== '1', NUV = (q => q === 'a' || q === 'b' ? q : q === 'total' ? '' : 'b')(QS.get('nuages')), nuGris = v => { const t = Math.min(1, Math.max(0, (v || 0) / 100)), m = (a, b) => Math.round(a + (b - a) * t); return `rgb(${m(255, 88)},${m(255, 100)},${m(255, 118)})`; };
const HpPlus2 = ({ S, c, ks, CW, LW, grand, SEL }) => {
  const CP = HPM && !grand;   // mobile, maquette ?hpm=1 : famille altitude plus basse
  const z = zde(c), q = D.villes[c.i] || {}, n = ks.length, W = n * CW, X = i => CW * (i + .5), HV = ks.map(k => hpVal(S, c, k)), cols = `grid-template-columns:repeat(${n},${CW}px)`;
  const rep = i => i === 0 || (HN(ks[i]) % 3 === 0 && i > 1 && i < n - 1);   // repères : la première heure, puis toutes les 3 h (pas collées au bord)
  const lb = (ic, t, tc, h) => html`<span class="v2lb" style=${`height:${CP ? ({ 22: 19, 20: 17, 44: 34, 32: 28 })[h] || h : h}px`} title=${t !== tc ? t : undefined}>${ic && html`<svg class="v2ic" viewBox="0 0 16 16" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ic }}/>`}<span>${tc}</span></span>`;
  // bandeau d'une famille : panneau collé à gauche (intertitre + libellés, hauteurs des lignes h) et corps aligné sur les heures
  const fam = (k, nom, L, corps) => html`<div class=${'v2f ' + k + (TIT0 ? ' v2nt' : '')} aria-label=${TIT0 ? nom : undefined} role=${TIT0 ? 'group' : undefined}><div class="v2g v2p">${!TIT0 && html`<b class="v2t">${nom}</b>`}<span class="v2ls">${L.map(l => lb(...l))}</span></div><div class="v2b" style=${`width:${W}px`}>${corps}</div></div>`;
  const m = v => `${NBm(v)}${NB}m`;
  // --- en altitude ---
  const iv = HV.map(o => o.r.v == null ? null : Math.max(0, Math.round(o.r.v / 50) * 50)), ln = HV.map(o => o.ln), neige = ln.some(v => v != null);
  let ALT = null;
  if (iv.some(v => v != null)) {
    const V = iv.filter(v => v != null), hi = Math.max(...V), lo = Math.min(...V), sp = Math.max(300, hi - lo), Y = v => CP ? 17 + 15 * (hi - v) / sp : 22 + 24 * (hi - v) / sp,
      LV = ln.filter(v => v != null), hl = LV.length ? Math.max(...LV) : 0, sl = Math.max(300, hl - (LV.length ? Math.min(...LV) : 0)), Y2 = v => CP ? 45 + 6 * (hl - v) / sl : 60 + 8 * (hl - v) / sl, H = CP ? (neige ? 66 : 40) : neige ? 86 : 54,
      seg = (a, f) => { const P = []; let cur = []; a.forEach((v, i) => { if (v == null) { if (cur.length) P.push(cur); cur = []; } else cur.push([X(i), f(v)]); }); if (cur.length) P.push(cur); return P; },
      chem = P => P.map(p => p.length === 1 ? `M${p[0][0] - 7} ${p[0][1]}h14` : curve(p)).join(''),
      ml = ln.map((v, i) => v != null && (ln[i - 1] == null || v !== ln[i - 1] || (rep(i) && ln.slice(Math.max(0, i - 2), i).every(x => x === v)))), ivT = v => v < 50 ? 'sol' : m(v),
      lnT = v => v <= 100 ? 'plaine' : m(v), lnC = v => v <= 100 ? 'plaine' : CW >= 56 ? m(v) : NBm(v);   // neige dès : écrite au début de la chute et à chaque changement (sans « m » sur colonnes étroites : unité dans l'infobulle)
    ALT = html`<svg class="v2s" width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${'Iso 0' + (neige ? ' et neige dès' : '') + ', heure par heure : ' + ks.map((k, i) => `${HN(k)} h ${iv[i] == null ? '–' : ivT(iv[i])}${ln[i] != null ? ', neige dès ' + lnT(ln[i]) : ''}`).join(' ; ')}>
      <path d=${chem(seg(iv, Y))} class="v2iso"/>${neige && html`<path d=${chem(seg(ln, Y2))} class="v2ne"/>`}
      ${iv.map((v, i) => v != null && html`<g><title>${`${HN(ks[i])} h : iso 0 ${ivT(v)}${HV[i].r.inv ? ' (inversion : plus doux en altitude qu’au sol)' : ''}${ln[i] != null ? ` ; neige dès ${lnT(ln[i])}` : ''}`}</title><rect x=${X(i) - CW / 2} y="0" width=${CW} height=${H} fill="transparent"/>
        ${rep(i) && html`<circle cx=${X(i)} cy=${Y(v)} r="2.6" class="v2isp"/><text x=${X(i)} y=${Y(v) - 7} class=${'v2v' + (HV[i].r.inv ? ' inv' : v < 50 ? ' sol' : '')}>${ivT(v)}</text>`}${HV[i].r.inv && !HV[i - 1]?.r.inv && html`<text x=${X(i)} y=${Y(v) + 12} class="v2v inv sm">inversion</text>`}
        ${neige && (ln[i] == null ? html`<text x=${X(i)} y=${CP ? 55 : 72} class="v2v ti">–</text>` : html`<circle cx=${X(i)} cy=${Y2(ln[i])} r=${ml[i] ? 2.4 : 1.6} class="v2nep"/>${ml[i] && html`<text x=${X(i)} y=${CP ? 63 : 82} class=${'v2v ne' + (z != null && ln[i] <= z ? ' ici' : '')}>${lnC(ln[i])}</text>`}`)}</g>`)}
    </svg>`; }
  // --- air : ressenti et humidité à chaque heure ---
  const hu = ks.map(k => S.h[k] == null ? null : Math.round(S.h[k]));
  const rs = ks.some(k => S.tt[k] - S.f[k] >= 3);   // ressenti écrit seulement quand il s'écarte d'au moins 3° de la température (Raph, 17/12) ; sinon la ligne disparaît
  const AIR = html`${rs && html`<div class="vm-row v2x" style=${cols}>${ks.map(k => html`<span title=${`${HN(k)} h : ressenti ${fr(S.f[k])} °C`}>${S.tt[k] - S.f[k] >= 3 ? html`<b class="fd">${fr(S.f[k])}°</b>` : ''}</span>`)}</div>`}
    ${hu.some(v => v != null) && html`<div class="vm-row v2x" style=${cols}>${hu.map((v, i) => { const d = rosee(S.tt[ks[i]], S.h[ks[i]]); return html`<span title=${v == null ? undefined : `${HN(ks[i])} h : humidité ${v} %${d != null ? `, point de rosée ${fr(Math.round(d))} °C` : ''}`}>${v == null ? '–' : `${v}${NB}%`}</span>`; })}</div>`}`;
  // --- ciel ---
  const f = v => Math.min(1, Math.max(0, (v || 0) / 100)), nu = q.cm && q.ch ? ks.map(k => { const b = S.cl[k], mo = q.cm[OFF - 1 + k], h = q.ch[OFF - 1 + k]; const bm = 1 - (1 - f(b)) * (1 - f(mo)); return b == null && mo == null && h == null ? null : { v: Math.round((1 - (1 - f(b)) * (1 - f(mo)) * (1 - f(h))) * 100), vo: f(h) >= .5 && bm < (NUV === 'a' ? .35 : .3), bm: Math.round(bm * 100), e: [Math.round(h || 0), Math.round(mo || 0), Math.round(b || 0)], t: `bas ${Math.round(b || 0)} · moyens ${Math.round(mo || 0)} · hauts ${Math.round(h || 0)}` }; }) : null;
  const pmv = k => { const a = S.pm; return a && a[k] != null ? a[k] : melI(c, ms(k), 'pm'); }, pm = ks.map(pmv);
  let PR = null;
  if (pm.some(v => v != null)) { const V = pm.filter(v => v != null), lo = Math.min(...V), hi = Math.max(...V), sp = Math.max(4, hi - lo), H = CP ? 34 : 44, Y = v => CP ? 6 + 10 * (hi - v) / sp : 10 + 14 * (hi - v) / sp,
      P = pm.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean), iL = [...new Set([0, Math.round((n - 1) / 3), Math.round(2 * (n - 1) / 3), n - 1])].filter(i => pm[i] != null),
      kN = ks[n - 1], d6 = pm[n - 1] != null && pmv(kN - 6) != null ? pm[n - 1] - pmv(kN - 6) : 0, fl = d6 >= 1 ? ['↗', 'mo'] : d6 <= -1 ? ['↘', 'de'] : ['→', 'st'];
    PR = html`<svg class="v2s" width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${'Pression : ' + ks.map((k, i) => `${HN(k)} h ${pm[i] == null ? '–' : Math.round(pm[i])}`).join(', ') + ' hPa'}>
      <path d=${P.length > 1 ? curve(P) : ''} class="v2pr"/>
      ${pm.map((v, i) => v != null && html`<g><title>${`${HN(ks[i])} h : ${Math.round(v)} hPa`}</title><rect x=${X(i) - CW / 2} y="0" width=${CW} height=${H} fill="transparent"/></g>`)}
      ${iL.map(i => { const fin = i === n - 1, x = fin ? X(i) + CW / 2 - 18 : i === 0 ? X(i) - CW / 2 + 4 : X(i); return html`<circle cx=${X(i)} cy=${Y(pm[i])} r="2.4" class="v2prp"/><text x=${x} y=${Y(pm[i]) + 17} class=${'v2v pr' + (fin ? ' a1' : i === 0 ? ' a0' : '')}>${NBm(Math.round(pm[i]))}${NB}hPa</text>${fin && html`<text x=${X(i) + CW / 2 - 4} y=${Y(pm[i]) + 18} class=${'v2fl a1 ' + fl[1]}><title>${`${d6 > 0 ? '+' : d6 < 0 ? '−' : ''}${fr(Math.abs(Math.round(d6 * 2) / 2))} hPa en 6 h`}</title>${fl[0]}</text>`}`; })}
    </svg>`; }
  const orage = ks.some(k => (S.or[k] || 0) >= 20);
  const nuS = !SEL || SEL.nu ? nu : null, PRS = !SEL || SEL.pr ? PR : null, orS = (!SEL || SEL.nu) && orage;   // ?hpm=2 : familles choisies
  const LA = [[IC2.i, 'Iso 0 (m)', 'Iso 0', CP ? 38 : 50], ...(neige ? [[IC2.s, 'Neige dès (m)', CP ? 'Neige' : 'Neige dès', CP ? 28 : 36]] : [])], LC = [...(nuS ? (NUV === 'b' ? [[IC2.n, 'Nuages hauts (voiles d’altitude), % du ciel', 'Hauts', 20], [null, 'Nuages moyens, % du ciel', 'Moyens', 20], [null, 'Nuages bas, % du ciel', 'Bas', 20]] : [[IC2.n, NUV === 'a' ? 'Couverture nuageuse : foncé, nuages qui cachent le soleil (bas et moyens) ; clair, voile d’altitude' : 'Couverture nuageuse', 'Nuages', 32]]) : []), ...(PRS ? [[IC2.b, 'Pression', 'Pression', 44]] : []), ...(orS ? [[IC2.o, 'Risque d’orS', 'Orage', 22]] : [])];
  return html`<div class="vm-p3" id="vm-plus">
    ${ALT && (!SEL || SEL.alt) && fam('f-alt', 'En altitude', neige ? LA : [[IC2.i, 'Iso 0', 'Iso 0', CP ? 40 : 54]], ALT)}
    ${(!SEL || SEL.air) && (rs || hu.some(v => v != null)) && fam('f-air', 'Air', [...(rs ? [[IC2.t, 'Ressenti', 'Ressenti', 22]] : []), ...(hu.some(v => v != null) ? [[IC2.p, 'Humidité', 'Humidité', 22]] : [])], AIR)}
    ${LC.length > 0 && fam('f-ciel', 'Ciel', LC, html`${nuS && NUV === 'b' ? html`${['hauts', 'moyens', 'bas'].map((et, j) => html`<div class="vm-row v2x v2nb" style=${cols}>${nuS.map((o, i) => { const v = o ? o.e[j] : null; return html`<span title=${o ? `${HN(ks[i])} h : nuages ${et} ${v} % (${o.t})` : undefined}>${o ? html`<b class=${v >= 55 ? 'fo' : ''} style=${`background:${nuGris(v)}`}>${v}</b>` : '–'}</span>`; })}</div>`)}` : nuS && html`<div class=${'vm-row v2x v2nu' + (NUV === 'a' ? ' v2na' : '')} style=${cols}>${nuS.map((o, i) => html`<span title=${o ? `${HN(ks[i])} h : ${o.v} %${NUV === 'a' ? `, dont ${o.bm} % qui cachent le soleil` : ''} (${o.t})` : undefined}>${o && html`<i class="jg">${NUV === 'a' ? html`<i class="bm" style=${`width:${o.bm}%`}/><i class="vh" style=${`width:${Math.max(0, o.v - o.bm)}%`}/>` : html`<i style=${`width:${o.v}%`}/>`}</i><small>${o.v}${NB}%${o.vo ? html` <em>voile</em>` : ''}</small>`}</span>`)}</div>`}${PRS}
      ${orS && html`<div class="vm-row v2x" style=${cols}>${ks.map(k => { const v = S.or[k] || 0; return html`<span>${v >= 10 ? html`<b class=${v >= 50 ? 'or2' : 'or1'}>${Math.round(v / 10) * 10}${NB}%</b>` : ''}</span>`; })}</div>`}`)}
  </div>`; };
function HeuresV({ S, c, t, setT, grand }) {
  const k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), ks = MH().filter(k => k >= k0), ref = useRef(null), [lw, setLw] = useState(0);
  useEffect(() => { const el = ref.current; if (!el || !window.ResizeObserver) return; const ro = new ResizeObserver(() => setLw(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const [hp, setHp] = useState(() => HPLUS && !!mem('hplus', false)), LW = HPV2 && HPLUS && hp ? (HPM && !grand ? 60 : 92) : 0, hpb = useRef(null), [att, setAtt] = useState(false), [fch, setFch] = useState(() => { const m = mem('hplus-sel', null); return m && typeof m === 'object' ? m : {}; });
  const FAMS = [['alt', 'Altitude'], ['air', 'Humidité'], ['nu', 'Nuages'], ['pr', 'Pression']], choix = k => { const v = { ...fch, [k]: !fch[k] }; setFch(v); keep('hplus-sel', v); };
  // maquette ?pd=N : l'effet joue ~400 ms après que le bouton est entièrement à l'écran, une fois par visite, plus jamais après une première ouverture
  useEffect(() => { const b = hpb.current; if (!PDV || !b || !window.IntersectionObserver) return; let to = 0;
    const deja = () => { if (PDR) return false; try { return !!localStorage.getItem('embellie-hplus-vu') || !!sessionStorage.getItem('embellie-hplus-attire'); } catch (e) { return false; } };
    const io = new IntersectionObserver(es => { for (const e of es) { if (e.intersectionRatio >= .99) { if (hp || deja()) continue; clearTimeout(to); to = setTimeout(() => { if (!PDR) try { sessionStorage.setItem('embellie-hplus-attire', '1'); } catch (x) {} setAtt(true); }, 400); } else { clearTimeout(to); if (PDR) setAtt(false); } } }, { threshold: [0, .99] });
    io.observe(b); return () => { io.disconnect(); clearTimeout(to); }; }, [hp]);
  // v2 dépliée : colonnes jusqu'à 44 px pour voir autant d'heures qu'avant malgré la colonne de gauche
  const CW = Math.max(LW ? 44 : grand ? 50 : 46, lw ? Math.floor((lw - 2 - LW) / ks.length * 10) / 10 : 0), W = ks.length * CW, H = 78, ts = ks.map(k => S.tt[k]), lo = Math.min(...ts), hi = Math.max(...ts), sp = Math.max(4, hi - lo), Y = v => 26 + (H - 34) * (hi - v) / sp;
  const pts = ks.map((k, i) => [CW * (i + .5), Y(S.tt[k])]), d = curve(pts);
  // pluie de chaque colonne : l'heure, ou le total des 3 h qui précèdent quand on passe en pas de 3 h
  const pl = ks.map((k, i) => colH(S, i && ks[i - 1] >= k0 ? ks[i - 1] + 1 : k, k)), rmax = Math.max(1.5, ...pl.map(p => p[0]));
  const y25 = Y(25), y5 = Y(-5), sel = t != null && ks.includes(t) ? ks.indexOf(t) : 0, pp = S.pp && ks.some(k => S.pp[k] != null), cf = pp ? peaConf(S, k0) : null;
  const glisse = dx => ref.current && ref.current.scrollBy({ left: dx, behavior: 'smooth' });
  const choisir = k => setT && setT(k);
  const basc = () => { const v = !hp; setHp(v); keep('hplus', v); if (v) try { localStorage.setItem('embellie-hplus-vu', '1'); } catch (e) {} setAtt(false); MESURE.ev('plus_donnees', { action: v ? 'ouvre' : 'ferme', endroit: MQM.matches ? 'mobile' : 'ordi' }); }, XL = HPLUS && hp && !HPV2 ? hpLignes(S, c, ks) : null, V2 = HPV2 && HPLUS && hp;
  // v2 dépliée : colonne de gauche collée (libellés de la frise et des familles), la frise et les familles commencent à sa droite
  const LG = (ic, t, tc) => html`<span class="v2lb">${ic && html`<svg class="v2ic" viewBox="0 0 16 16" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ic }}/>`}<span>${tc || t}</span></span>`;
  const RW = (lb, v) => V2 ? html`<div class="v2l"><div class="v2g">${lb}</div>${v}</div>` : v;
  return html`<section class=${'vm-hh' + (HPM && !grand ? ' hpm' : '')}><div class="vm-sh"><h2>Heure par heure</h2><span class="vm-shr">${(grand || HPM) && html`<button type="button" class=${'vm-fl' + (grand ? '' : ' vm-flm')} aria-label="Heures précédentes" onClick=${() => glisse(grand ? -CW * 12 : -Math.max(CW * 3, Math.round((lw - LW) * .8)))}>‹</button><button type="button" class=${'vm-fl' + (grand ? '' : ' vm-flm')} aria-label="Heures suivantes" onClick=${() => glisse(grand ? CW * 12 : Math.max(CW * 3, Math.round((lw - LW) * .8)))}>›</button>`}</span></div>
    <div class="vm-hw">
    <div class=${'vm-scr' + (LW ? ' v2on' : '')} ref=${ref} onPointerDown=${e => { if (e.pointerType !== 'mouse') return; const el = ref.current, x0 = e.clientX, s0 = el.scrollLeft; let bouge = false; const mv = ev => { const dx = ev.clientX - x0; if (Math.abs(dx) > 4) bouge = true; el.scrollLeft = s0 - dx; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (bouge) addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true }); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }}><div style=${`width:${W + LW}px;position:relative`}><div style="position:relative"><span class="vm-maint" style=${`width:${CW}px;left:${LW + sel * CW}px`}/>
      ${RW(null, html`<div class="vm-row" style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${ks.map((k, i) => { const p = paris(ms(k)); return html`<button type="button" class=${'vm-hr' + (i === sel ? ' on' : '') + (p.h === 0 && i ? ' j' : '')} onClick=${() => choisir(k)} aria-label=${`Voir la carte à ${titre(k)}`}>${i === 0 ? 'Maint.' : p.h === 0 ? P(k).j.slice(0, 3) + '.' : p.h + NB + 'h'}</button>`; })}</div>`)}
      ${RW(null, html`<div class="vm-row" style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${ks.map(k => html`<span class="vm-ic" onClick=${() => choisir(k)}>${!VIVE && k - k0 < 7 ? html`<span class="ic-att" style="display:block;width:28px;height:28px;margin:0 auto"/>` : html`<${Ic} n=${S.i[k]} s=${28} v=${S.g[k] >= VF}/>`}</span>`)}</div>`)}
      ${RW(LG(IC2.t, 'Température', 'Temp.'), html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} aria-hidden="true" class="vm-courbe"><defs><linearGradient id="vmtg" gradientUnits="userSpaceOnUse" x1="0" y1=${y25} x2="0" y2=${y5}>${TST.map(([v, col]) => html`<stop offset=${(Y(v) - y25) / (y5 - y25)} stop-color=${col}/>`)}</linearGradient>
        <linearGradient id="vmfa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="vmfm" maskUnits="userSpaceOnUse" x="0" y="0" width=${W} height=${H}><rect x=${0} y=${Math.min(...pts.map(p => p[1]))} width=${W} height=${H - Math.min(...pts.map(p => p[1]))} fill="url(#vmfa)"/></mask></defs>
        <path d=${d + `L${W} ${pts[pts.length - 1][1]}L${W} ${H}L0 ${H}L0 ${pts[0][1]}Z`} fill="url(#vmtg)" fill-opacity=".22" mask="url(#vmfm)"/><path d=${d} fill="none" stroke="url(#vmtg)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.map((p, i) => html`<circle cx=${p[0]} cy=${p[1]} r="3" fill="#fff" stroke="url(#vmtg)" stroke-width="2"/><text x=${p[0]} y=${p[1] - 9} text-anchor="middle" font-size="14" font-weight="700" fill="#13224A">${fr(S.t[ks[i]])}°</text>`)}</svg>`)}
      ${RW(LG(IC2.p, 'Pluie (mm)', 'Pluie'), html`<div class="vm-row vm-pl" style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${pl.map(([r, ne]) => html`<span>${r >= .1 && html`<b class=${ne ? 'ne' : ''}>${fr(Math.round(r * 10) / 10)}</b>`}<i class=${ne ? 'ne' : ''} style=${`height:${r >= .1 ? Math.max(3, Math.round(4 + 24 * Math.min(1, r / rmax))) : 2}px;${r >= .1 ? '' : 'background:#E3E8EF'}`}/></span>`)}</div>`)}
      ${(x => x && RW(LG(null, 'Risque de pluie', 'Risque'), x))(pp && ks.some(k => S.pp[k] != null && S.pp[k] >= 10 && Math.round(S.pp[k] / 10) * 10 <= 80) && html`<div class="vm-row vm-pp" style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${ks.map(k => { const p = S.pp[k]; return html`<span>${p == null || p < 10 || Math.round(p / 10) * 10 > 80 ? '' : html`<b class=${p >= 60 ? 'p3' : p >= 30 ? 'p2' : 'p1'}>${Math.round(p / 10) * 10}${NB}%</b>`}</span>`; })}</div>`)}
      ${RW(LG(IC2.v, 'Vent et rafales', 'Vent'), html`<div class="vm-row vm-vt" style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${ks.map(k => html`<span><span class="nw"><${Fl} a=${S.a[k]}/>${S.w[k]}</span>${S.g[k] >= 40 ? html`<b class=${S.g[k] >= 70 ? 'g2' : ''}><i class="rafl">raf.</i>${S.g[k]}</b>` : html`<small><i class="rafl">raf.</i>${S.g[k]}</small>`}</span>`)}</div>`)}</div>
      ${HPV2 && HPLUS && hp ? html`<${HpPlus2} S=${S} c=${c} ks=${ks} CW=${CW} LW=${LW} grand=${grand} SEL=${HPM === 2 ? fch : null}/>` : XL && html`<div class="vm-plus" id="vm-plus">${XL.map(l => html`<div class="vm-xl"><span class="vm-xn">${l.n}<small>${l.u}</small></span></div><div class=${'vm-row vm-x' + (l.k ? ' ' + l.k : '')} style=${`grid-template-columns:repeat(${ks.length},${CW}px)`}>${l.c}</div>`)}</div>`}
    </div></div></div>
    ${HPM === 2 && HPLUS && hp && html`<div class="hp-ch" role="group" aria-label="Données à afficher">${FAMS.map(([k, t]) => html`<button type="button" class="hp-c" aria-pressed=${!!fch[k]} onClick=${() => choix(k)}>${fch[k] && html`<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2 4.2 7.4 8 2.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`}${t}</button>`)}</div>`}
    <p class=${'vm-leg' + (HPLUS ? ' vm-leg2' : '')}><span>Pluie (mm)${pp ? ' · risque (%)' : ''} · vent et <b>rafales</b> (km/h)${DH < N ? ` · toutes les 3 h au-delà de ${titre(DH)}` : ''}</span>${HPLUS && (PDV ? html`<button type="button" ref=${hpb} class=${'more-data ' + PDC[PDV] + (att ? ' attire' : '')} aria-expanded=${hp} aria-controls="vm-plus" onClick=${basc}>${PDV === 1 && html`<span class="md-ico" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M2 11.5h10M3.5 9V6.5M7 9V3M10.5 9V5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span>`}<span class="md-label">${hp ? 'Moins de données' : 'Plus de données'}</span><span class="md-chevron" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>` : html`<button type="button" class="vm-hp" aria-expanded=${hp} aria-controls="vm-plus" onClick=${basc}>${hp ? 'Moins de données' : 'Plus de données'}<i aria-hidden="true">${hp ? '▴' : '▾'}</i></button>`)}${!grand && !HPLUS && html`<span>Faites glisser →</span>`}</p>
    </section>`;
}

// fiabilité v3 (aperçu ?fiab=v3, 17/12) : trois mots et une raison, sans pourcentage (fiab_v3.py, m/<dép>.json « f3 », voir f3Charge)
const FIA = d => { if (d.f3) return [F3C[d.f3.n], F3N[d.f3.n], F3N[d.f3.n]]; const f = d.conf === 'Incertain' ? ['#D9653B', 'incertain'] : d.conf ? ['#E9A21C', 'moyen'] : ['#2FA866', 'fiable']; return d.fi != null ? [f[0], `${f[1]} · ${d.fi}${NB}%`, `${d.fi}${NB}%`] : [...f, f[1]]; };
function SeptM({ S, c }) {
  const W7 = S.week.slice(0, 7), lo = Math.min(...W7.map(d => d.lo)) - 1, hi = Math.max(...W7.map(d => d.hi)) + 1, Q = v => (v - lo) / (hi - lo) * 100;
  return html`<section class="vm-7"><h2>Les 7 prochains jours</h2>${W7.map((d, i) => { const f = FIA(d); return html`<button type="button" class="vm-j" onClick=${() => go(`jour-${c.id}-${i}`)} aria-label=${`Détail du ${d.p.j} ${d.p.d}`}>
      <span class="vm-jd"><b class="nw">${d.d}</b><small><i style=${`background:${f[0]}`}/>${f[2]}</small></span><${Ic} n=${d.im} s=${30} v=${d.g >= VF}/>
      <span class="vm-jx">${d.x}${d.so != null && d.so >= .5 && html`<span class="sol"> · ${Math.round(d.so)}${NB}h de soleil</span>`}${d.rn >= .2 && html`<b class="qp"> ${d.frn ? txQ(d.frn, 'mm') : cu(d.rn) + NB + 'mm'}</b>`}${d.sn >= .2 && html`<b class="qn"> ${d.fsn ? txQ(d.fsn, 'cm') : cuN(d.sn) + NB + 'cm'}</b>`}${d.fx && html`<small class="fq">max ${fr(d.fx[0])} à ${fr(d.fx[1])}°</small>`}${d.g >= 50 && html`<small class=${d.g >= 70 ? 'g2' : 'g1'}>rafales ${d.g}</small>`}</span>
      <span class="vm-lo">${fr(d.lo)}°</span><span class="vm-bar"><i style=${`left:${Q(d.lo)}%;width:${Math.max(6, Q(d.hi) - Q(d.lo))}%`}/></span><b class="vm-hi">${fr(d.hi)}°</b></button>`; })}
    <a class="vm-btn" href=${'#jours-' + c.id}>Voir les 10 prochains jours ${FLE}</a></section>`;
}


/* ---------- les 7 prochains jours : un tableau par jour, de haut en bas (toutes les 3 h jusqu’au 7e jour, puis toutes les 6 h) ---------- */
// durée (h) de chaque pas du jour : 1 h (AROME), 3 ou 6 h (mélange de modèles)
const pas7 = g => { const n = g.hr.length, d = (a, b) => ((g.hr[b] - g.hr[a]) + 24) % 24 || 24; return g.hr.map((_, k) => n < 2 ? 1 : k < n - 1 ? d(k, k + 1) : d(k - 1, k)); };
// ressenti (refroidissement éolien, même formule que l'heure par heure) quand le modèle ne le donne pas
const RES7 = (t, v) => Math.round(t <= 10 && v > 4.8 ? Math.min(t, 13.12 + .6215 * t + (.3965 * t - 11.37) * Math.pow(v, .16)) : t);
const val7 = (a, k) => a && a[k] != null && isFinite(a[k]) ? a[k] : null;
// ciel d'un créneau de plusieurs pas (heures AROME, ou pas de 3 h du mélange réunis en 6 h) : la MOYENNE de ses nuages, avec les bornes de la phrase
// du jour (cat7 : < 15 % soleil, 15-35 % peu nuageux, 35-70 % éclaircies, 70-95 % très nuageux, >= 95 % couvert), comme le picto « Par période » (lot).
// Avant : le picto du pas le plus proche de la moyenne, et pour deux pas (créneau de 6 h) le second, toujours à égalité ; Rennes, vendredi 25, 7 h : pas de
// 7 h à 26 %, pas de 10 h à 100 %, picto « Couvert » sous la phrase « Matinée entre soleil et nuages » (moyenne 63 %) ; audit du 18/12.
// Brouillard : seulement s'il couvre la moitié des pas au moins (givrant si la plupart le sont) ; voile de nuages hauts : la moitié des pas au moins et
// moyenne <= 35 %. Toujours un picto de jour : la ligne prend la lune ou le soleil d'après son heure (JN7).
// Un seul pas : son picto, sauf s'il montre de la pluie ou de la neige (créneau sous le seuil de vraie pluie, voir vrai7) : ciel de ses nuages.
const ciel7 = (g, ks) => { if (ks.length < 2 && !/neige|mele|pluie|averse|bruine|orage|grele|verglas/.test(g.i[ks[0]])) return g.i[ks[0]];
  const im = ks.map(k => g.i[k]), br = im.filter(x => /brouillard/.test(x));
  if (br.length * 2 >= ks.length) return br.filter(x => x === 'brouillardg').length * 2 > br.length ? 'brouillardg' : 'brouillard';
  return ico(0, 0, moy(ks.map(k => g.c[k])), true, 1, { vo: im.filter(x => /voile/.test(x)).length * 2 >= ks.length }); };
// vraie pluie (ou neige) d'un créneau : sa quantité (mm d'eau) pondérée par sa probabilité (risque de l'ensemble PE-AROME ou accord des modèles, le « % »
// de la ligne pluie ; inconnue : 100 %) atteint 0,5 mm. 0,5 mm sûr, 0,7 mm à 70 %, 1 mm à 50 %, 2 mm à 25 % ; pas 0,2 mm à 50 % ni 0,4 mm sûr.
// Audit du 18/12 (620 jours, 4 216 créneaux) : 992 pictos de pluie ou de neige au lieu de 1 482 (site du 17/12), plus aucun au-dessus de « sec ».
const PLU7 = .5, vrai7 = (R, rq) => R * (rq == null ? 1 : rq / 100) >= PLU7 - 1e-9;
// une ligne du tableau : les pas ks du jour regroupés ; températures, pression et iso 0 à l'heure de la ligne (comme Météociel), pluie et rafales sur tout le créneau
const grp7 = (g, ks, h, st) => { if (!ks.length) return null;
  // neige (ne) : plus de la moitié de l'eau en neige (g.sn) ; pluie et neige mêlées (me) : sinon, neige et mêlée (typeP : 1) font la moitié au moins
  const R = sum(ks.map(k => g.r[k] || 0)), nw = g.sn ? sum(ks.map(k => g.sn[k] || 0)) : g.n ? sum(ks.map(k => g.n[k] || 0)) : sum(ks.map(k => /neige/.test(g.i[k]) ? g.r[k] || 0 : 0)), ne = R >= .2 && nw > R * .5,
    me = R >= .2 && !ne && !!g.ty && nw + sum(ks.map(k => g.ty[k] === 1 ? g.r[k] || 0 : 0)) >= R * .5,
    c0 = moy(ks.map(k => g.c[k])), kr = ks.reduce((a, k) => (g.r[k] || 0) > (g.r[a] || 0) ? k : a, ks[0]), k0 = ks[0];
  let u = 0, v = 0; const ka = g.a ? ks.filter(k => g.a[k] != null) : []; for (const k of ka) { const r = g.a[k] * Math.PI / 180; u += g.w[k] * Math.sin(r); v += g.w[k] * Math.cos(r); }
  const vu = a => { const x = ks.map(k => a[k]).filter(v => v != null); return x.length ? Math.round(moy(x)) : null; };   // moyenne des valeurs connues (fin de jour complétée par le mélange : nuages bas, humidité parfois vides)
  const rk = ks.map(k => g.pp && g.pp[k] != null ? g.pp[k] : g.pq && g.pq[k] != null ? g.pq[k] : null).filter(x => x != null), t = g.t[k0], w = Math.round(moy(ks.map(k => g.w[k])));
  // picto de pluie remis au niveau du créneau (nivP : son cumul sur st heures, et son heure ou son pas le plus arrosé) : avant, celui de l'heure la plus
  // arrosée, au barème horaire (« Pluie forte » dès 4 mm/h, à côté d'un cumul de 5 mm sur 3 h)
  // VRAIE PLUIE seulement (demande de Raph du 18/12 : « un picto Pluie faible pour 0,2 mm à 50 % de chance n'a aucun sens ») : picto de pluie ou de neige
  // quand la quantité du créneau, pondérée par sa probabilité, atteint 0,5 mm d'eau (vrai7) ; sinon le ciel moyen du créneau (ciel7), sans goutte, même
  // au-dessus d'un « 0,3 mm » (la phrase du jour dit alors « quelques gouttes »). Jamais de picto de pluie au-dessus de « sec » (0,1 mm à Cherbourg,
  // vendredi 18, 13 h : « Averses » avant). Pas le plus arrosé sans picto de pluie (heures toutes sous 0,1 mm, pas du mélange sous 0,3 mm) : neige,
  // mêlée, ou pluie faible du créneau entier (ico : averses si le ciel se découvre, bruine sous des nuages bas épais, pluie verglaçante)
  const rq = rk.length ? Math.max(...rk) : null, vp = vrai7(R, rq), PRE = /neige|mele|pluie|averse|bruine|orage|grele|verglas/;
  const ip = !vp ? ciel7(g, ks) : PRE.test(g.i[kr]) ? relP(g.i[kr], nivP(g, ks, st)) : ne || me ? (ne ? 'neige1' : 'mele')
    : ico(R, 0, c0, true, 1, { cl: g.cl ? vu(g.cl) : null, h: g.h ? vu(g.h) : null, vg: !!g.vg && ks.some(k => g.vg[k]), du: st, av: g.dt && ks.some(k => g.dt[k] > 1) ? .5 : undefined });
  return { h, st, R, ne, me, vp, cm: ne ? sum(ks.map(k => g.cm ? g.cm[k] || 0 : 0)) : 0, im: vp && me && !/orage|grele|verglas/.test(ip) ? 'mele' : ip, t, f: g.f ? g.f[k0] : RES7(t, w), w, gu: Math.max(...ks.map(k => g.g[k])),
    a: ka.length ? (Math.atan2(u, v) * 180 / Math.PI + 360) % 360 : null, rq, hu: g.h ? vu(g.h) : null, vg: !!g.vg && ks.some(k => g.vg[k] && (g.r[k] || 0) >= .1),
    pm: val7(g.pm, k0), z0: val7(g.z0, k0),
    nb: g.cl ? vu(g.cl) : null }; };   // nuages bas (%), jours heure par heure (AROME) seulement : détail du créneau
// lignes toutes les n heures (1 h, 4 h, 7 h… ou 1 h, 7 h, 13 h, 19 h, les heures du mélange de modèles) ; un pas déjà plus long reste tel quel
// n = 3 demandé mais le jour n'est pas couvert en entier au pas de 3 h (mélange de modèles : 3 h jusqu'au 7e jour quand la collecte a pu compléter
// IFS avec GFS, voir modeles.densifie3, sinon 3 h jusqu'à 144 h après le run, puis 6 h ; jour charnière mêlant les deux) : on passe à 6 h,
// en regroupant les pas de 3 h par deux, sans inventer de valeur intermédiaire
// jour AROME complété en fin de journée par le mélange (g.dt : 1 h puis 3 h) : couvert au pas de 3 h aussi
const tr3 = g => !g.dt || (g.hr.length >= 8 && g.dt.every(v => v != null && v <= 3));
// pasK : les créneaux (pas ks du jour, heure h, durée st) ; pasN : les lignes. pasK sert aussi à l'intensité de la pluie du jour (jourS, lvJ)
const pasK = (g, n) => { if (n < 6 && !tr3(g)) n = 6; const st = g.dt && g.dt.every(v => v != null) ? g.dt : pas7(g);
  if (st[0] >= n) return g.hr.map((h, k) => ({ ks: [k], h, st: st[k], m: h + st[k] / 2 }));
  // le 1er créneau prend aussi les heures d'avant 1 h (minuit à 1 h des jours AROME, heure par heure) : avant, la pluie de minuit à 1 h n'était dans
  // aucune case, mais comptée dans le cumul du jour (Marseille, vendredi 18 : 2 mm de 0 à 1 h, « (8 mm) » au-dessus de cases qui font 5,8 mm ; audit du 18/12)
  return Array.from({ length: 24 / n }, (_, j) => 1 + j * n).map((h, j) => { const ks = g.hr.map((x, k) => (j === 0 || x >= h) && x < h + n ? k : -1).filter(k => k >= 0);
    const h0 = Math.min(h, ...ks.map(k => g.hr[k])); return { ks, h, st: n + h - h0, m: (h0 + n + h) / 2 }; }).filter(o => o.ks.length); };   // m : milieu du créneau (heure)
const pasN = (d, n) => pasK(d.v, n).map(o => { const r = grp7(d.v, o.ks, o.h, o.st); if (r) { r.ks = o.ks; r.m = o.m; } return r; }).filter(Boolean);
const mm7 = o => o.ne ? cuN(o.cm) + NB + 'cm' : (o.R < 1 ? fr(r1(Math.max(.2, o.R))) : Math.round(o.R)) + NB + 'mm';
const rq7 = o => o.rq != null && o.rq >= 20 && o.rq <= 80 ? Math.round(o.rq / 10) * 10 : null;   // risque montré seulement quand il est incertain
// créneau sans pluie prévue (moins de 0,2 mm) : risque montré dès 20 %, même au-delà de 80 % (avant : rien sous un risque de 100 %, lundi 21/12 19 h et 22 h)
const rq7s = o => o.rq != null && o.rq >= 20 ? Math.round(o.rq / 10) * 10 : null;
// risque notable (50 % ou plus) sans pluie prévue : petit flocon (moins de 1 °C) ou petite goutte, pâles, sous le picto du ciel (demande de Raph du 16/12 :
// « manque pictos pluie neige ? » devant des créneaux à 50 % sans picto de pluie ni de neige)
// retirée le 18/12 (Raph n'aime pas la goutte sous un soleil ou une lune ; le risque est écrit dans la ligne pluie) : plus aucune goutte sous le picto du ciel
const rk7 = () => null;
const RK7 = { n: html`<svg class="t7rk n" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .8v8.4M1.4 2.9l7.2 4.2M1.4 7.1l7.2-4.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  p: html`<svg class="t7rk p" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5.5C5 2.9 6.6 4.8 6.6 6.7a3.1 3.1 0 0 1-6.2 0C.4 4.8 2 2.9 3.5.5z" fill="currentColor"/></svg>` };
const Fia7 = ({ d }) => { const f = FIA(d); return html`<small class="t7f"><i style=${`background:${f[0]}`}/>${f[1]}</small>`; };
// couleur interpolée sur une échelle [[valeur, couleur], …]
const ech7 = (S, v) => { if (v <= S[0][0]) return S[0][1]; for (let i = 1; i < S.length; i++) if (v <= S[i][0]) { const [a, ca] = S[i - 1], [b, cb] = S[i], f = (v - a) / (b - a), x = ca.match(/\w\w/g).map(h => parseInt(h, 16)), y = cb.match(/\w\w/g).map(h => parseInt(h, 16)); return '#' + x.map((q, j) => Math.round(q + (y[j] - q) * f).toString(16).padStart(2, '0')).join(''); } return S[S.length - 1][1]; };
// iso 0 toujours en mètres, arrondi aux 50 m
const z07 = z => z == null ? '–' : z < 50 ? 'sol' : NBm(Math.round(z / 50) * 50) + NB + 'm';
const DIR7 = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], dir7 = a => DIR7[Math.round(a / 45) % 8];
// pas du jour (indices de d.v) couverts par un créneau de la frise
const ks7 = (g, o) => o.ks || g.hr.map((x, k) => x >= o.h && x < o.h + o.st ? k : -1).filter(k => k >= 0);
// limite pluie-neige d'un créneau (région de montagne seulement, voir Tab7J) : altitude (m, arrondie à 100 m) à partir de laquelle il tombe surtout de
// la neige (70 %, voir typeP), ou null.
// Prise à l'heure la plus arrosée du créneau. 1) La vraie donnée quand elle existe : AROME-PI puis AROME (lpn.json, ~48 h), par lpnK, la même fonction
// que le « Neige dès … » du haut de page (même valeur à la même heure). 2) Au-delà : iso 0 du créneau moins 300 m, 375 m dès 1 mm/h (LNE, voir lpnR ; avant : 175 / 275 m, z70, voir typeP :
// la limite 50/50 plus ~125 m). Pour la limite 50/50 : sur les stations de la page Montagne (profils IFS, 1 311 heures pluvieuses du run du 14/12), la limite est 300 m sous l'iso 0 en médiane (moitié
// des cas entre 220 et 410 m) ; sous une pluie soutenue, la fonte de la neige refroidit l'air et la fait descendre davantage (seuil de 1 mm/h repris
// de montagne.py, « abaisse »). Même correction qu'en haut de page s'il gèle presque sur place.
// Montrée seulement si elle sert : au moins 0,2 mm, pas déjà de la neige (ni pluie verglaçante) au lieu, limite au-dessus du lieu (en dessous, la barre
// bleue dirait le contraire) et au plus LN7M au-dessus : 1 500 m, comme l'iso 0 (Grenoble, 210 m : jusqu'à 1 700 m, stations de Chamrousse et de
// Chartreuse ; Saint-Pierre-de-Chartreuse : jusqu'à ~2 400 m, tous les sommets du massif). Plus haut, elle ne concerne que la haute montagne.
const LN7M = 1500, lim7 = (c, S, d, o, z, b) => { if (z == null || !(o.R >= .2) || (o.ne && !b) || o.vg) return null; const g = d.v, ks = ks7(g, o); if (!ks.length) return null;
  const k = ks.reduce((a, j) => (g.r[j] || 0) > (g.r[a] || 0) ? j : a, ks[0]), tl = g.tp ? g.tp[k] : o.t;
  // iso 0 de référence (capI : limite au moins LNI dessous) : le plus bas de celui de l'heure prise (k) et de celui affiché sur la ligne (o.z0, début du
  // créneau) ; à défaut, celui du lieu à cette heure (isoT)
  const zi = [g.z0 && g.z0[k], o.z0].filter(v => v != null && isFinite(v)), ic = zi.length ? Math.min(...zi) : g.ts && g.ts[k] != null ? isoT(c, S, g.ts[k]) : null;
  const du = (g.dt && g.dt[k]) || pas7(g)[k] || 1, rh = (g.r[k] || 0) / du;
  // heures AROME (pas d'une heure) : lpnK, données d'AROME à l'heure ou voisine, sinon estimation par l'iso 0 ; pas du mélange : IFS (l7) d'abord
  let v = g.ts && g.ts[k] != null && du <= 1 ? lpnK(c, S, g.ts[k], tl, z, ic, { r: rh }) : null;
  if (v == null && g.ts && g.ts[k] != null && !(g.l7 && g.l7[k] != null)) { const R = lpnR(c, S, g.ts[k]); if (R) v = lpnK(c, S, g.ts[k], tl, z, ic, { r: rh }); }
  if (v == null) { const z0 = g.z0 && g.z0[k] != null ? g.z0[k] : o.z0;
    // z70 du pas : celle de la collecte (g.l7, profil IFS), sinon iso 0 − 300 m (− 375 m dès 1 mm/h, LNE)
    // gardée entre GXI et LNI sous l'iso 0 (basI, capI ; arrondi sans repasser sous le plancher, rndI, comme lpnK)
    const i0 = g.l7 && g.l7[k] != null ? g.l7[k] : z0 != null ? z0 - LNE(rh) : null; if (i0 == null) return null; const f = basI(-Infinity, ic, tl, z, { r: rh, h: g.h ? g.h[k] : null }), iz = Math.max(i0, f);
    v = Math.max(0, rndI(capI(gelS(iz, z, tl), ic, tl, z), f, 100)); }
  // arrondi à 100 m du même côté du lieu que le type du créneau (18/12) : neige au lieu -> chiffre au plus à l'altitude du lieu ; pluie ou mêlée -> au-dessus
  // (avant : 880 m arrondi à « 900 » au-dessus d'un village de 891 m enneigé, ou 860 m arrondi à « 900 » sous un créneau de pluie)
  const s7 = o.ne ? 2 : o.me ? 1 : 0; if (s7 === 2 && v > z && v - z < 100) v = Math.floor(z / 100) * 100; else if (s7 < 2 && v <= z && z - v < 100) v = Math.floor(z / 100) * 100 + 100;
  return b ? v : v > z && v - z <= LN7M ? v : null; };   // b (maquette ?lpn=1) : valeur brute, même sous le lieu ou quand il y neige déjà
const FLK7 = html`<svg class="t7fk" width="8" height="8" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .6v8.8M1.2 2.8l7.6 4.4M1.2 7.2l7.6-4.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
// ---------- le résumé d'un jour, en une ou deux phrases (bandeau de chaque tableau jour par jour) ----------
// Construit avec les lignes mêmes du tableau (pasN : créneaux de 3 h, ou 6 h au-delà du 6e jour) et les cumuls du bandeau (d.rn, d.sn, d.frn) :
// la phrase ne peut pas contredire ce qu'on lit dessous. Les briques existantes sont reprises : ks7 (heures d'un créneau), DE7 (direction du vent),
// d.br (brouillard du jour, calculé par jourS), o.ln (limite pluie-neige en montagne, lim7), cu / txQ (cumuls arrondis comme à droite du bandeau).
// Intensité de la pluie : barème commun intP (3 h : modérée dès 4 mm, forte dès 10 mm ; 6 h : 6 et 15 mm ; une heure à 7,6 mm suffit pour « forte »).
const PER7 = ['n', 'm', 'a', 's'], MOM7 = { n: 'en fin de nuit', m: 'le matin', a: 'l’après-midi', s: 'le soir' };
const per7 = o => { const m = (o.h + o.st / 2) % 24; return m < 6 ? 'n' : m < 12 ? 'm' : m < 18 ? 'a' : 's'; };
const int7 = (d, o) => { const g = d.v, hx = g.hr.length >= 18 ? Math.max(0, ...ks7(g, o).filter(k => !g.dt || g.dt[k] === 1).map(k => g.r[k] || 0)) : 0, r3 = o.R * 3 / Math.max(3, o.st); return Math.max(intP(o.R, Math.max(1, o.st)), intP(hx, 1)); };   // même barème que partout ailleurs (intP), r3 gardé pour mémoire
// moments de la journée où il se passe quelque chose, dans l'ordre : « le matin », « en journée », « du matin au soir »…
const quand7 = P => { const i = P.map(p => PER7.indexOf(p)), suite = i.every((x, j) => !j || x === i[j - 1] + 1), k = P.join('');
  if (P.length === 4) return 'toute la journée';
  if (suite && k === 'mas') return 'du matin au soir'; if (suite && k === 'nma') return 'jusqu’en fin d’après-midi';
  if (suite && k === 'ma') return 'en journée'; if (suite && k === 'as') return 'de l’après-midi au soir';
  const m = P.map(p => MOM7[p]); return m.length > 1 ? m.slice(0, -1).join(', ') + ' et ' + m[m.length - 1] : m[0]; };
// ciel de jour : 0 soleil, 1 peu nuageux, 2 soleil et nuages, 3 très nuageux, 4 gris (mêmes bornes que la phrase du jour)
const cat7 = v => v == null ? null : v < .15 ? 0 : v <= .35 ? 1 : v <= .7 ? 2 : v < .95 ? 3 : 4;
const MAT7 = ['matinée ensoleillée', 'matinée assez ensoleillée', 'matinée entre soleil et nuages', 'matinée très nuageuse', 'matinée grise'];
const JOU7 = ['grand soleil toute la journée', 'belle journée, quelques nuages', 'soleil et nuages en alternance', 'ciel très nuageux', 'journée grise'];
// ---------- limite pluie-neige de plusieurs créneaux, dite comme la ligne « Neige dès » la montre (18/12) ----------
// Signalé par Raph le 18/12 (Saint-Pierre-de-Chartreuse, dimanche 20) : « Quelques averses toute la journée (11 mm), neige dès 1 200 m », alors que
// la ligne Neige dès des créneaux de pluie valait 1 600, 1 600, 1 300, 1 500, 1 400, 1 300, 1 200 m (iso 0 de 1 800 à 1 300 m). Avant : le plus bas de
// la journée, qui laissait croire qu'il neigeait dès 1 200 m toute la journée.
// V : les créneaux où il tombe de la pluie (ou de la pluie et neige mêlées) et dont la limite est montrée (o.ln, la valeur même de la ligne Neige dès),
// dans l'ordre du tableau. La limite n'a de sens que là où il tombe quelque chose : les créneaux secs n'en ont pas.
// - Écart de LNT7 au plus (100 m, un cran d'arrondi du tableau) : une seule valeur, celle sous laquelle tombe le plus d'eau (somme des créneaux ; à
//   égalité, la plus basse) : lundi 21, 1 200 m à 1 h puis 1 100 m sur cinq créneaux → « neige dès 1 100 m ».
// - Baisse : début à LNT7 près du plus haut, fin à LNT7 près du plus bas, au moins 2 × LNT7 de moins à la fin qu'au début, et jamais plus de 2 × LNT7
//   au-dessus du plus bas atteint jusque-là (le 1 300 → 1 500 m de Raph passe, un vrai aller-retour non) : « neige dès 1 600 m, s’abaissant à 1 200 m
//   en soirée » (moment du premier créneau au plus bas) ; hausse, de même : « neige dès 1 200 m, remontant à 1 600 m l’après-midi ».
// - Sinon (elle monte et descend sans tendance nette) : « neige entre 1 200 et 1 600 m selon les heures ».
// Les chiffres écrits sont toujours des valeurs de la ligne (plus haut, plus bas, ou celle sous laquelle tombe le plus d'eau), jamais une moyenne.
// court (entre parenthèses, après un cumul : jours de pluie et de neige) : sans le moment, « neige dès 1 600 m puis 1 200 m ».
// Règles étudiées et écartées : le plus bas (le défaut signalé) ; la médiane ou la moyenne (chiffre parfois absent du tableau, évolution cachée) ;
// la limite du créneau le plus arrosé seule (cache aussi l'évolution ; et, pour une limite presque constante, un seul créneau un peu plus arrosé
// l'emportait sur cinq autres) ; une tolérance de 200 m (1 400 → 1 200 m dit « constant », alors que
// l'écart compte en montagne : col de Porte à 1 326 m) ; la première et la dernière valeur seules (fausses quand le plus bas tombe au milieu).
const LNT7 = 100, MLN7 = { n: 'en fin de nuit', m: 'dans la matinée', a: 'l’après-midi', s: 'en soirée' };
const lnTx7 = (V, court) => { if (!V.length) return ''; const v = V.map(o => o.ln), mn = Math.min(...v), mx = Math.max(...v), a = v[0], b = v[v.length - 1], m = x => `${NBm(x)}${NB}m`, q = x => MLN7[per7(V[v.indexOf(x)])];
  if (mx - mn <= LNT7) { const w = {}; V.forEach(o => { w[o.ln] = (w[o.ln] || 0) + o.R; }); return `neige dès ${m(+Object.keys(w).reduce((x, y) => w[y] > w[x] + 1e-9 || (Math.abs(w[y] - w[x]) <= 1e-9 && +y < +x) ? y : x))}`; }
  // r : le plus grand rebond (au-dessus du plus bas atteint jusque-là, pour une baisse ; sous le plus haut, pour une hausse)
  const r = sg => v.reduce((x, y, i) => Math.max(x, sg * (y - (sg > 0 ? Math.min : Math.max)(...v.slice(0, i + 1)))), 0);
  if (a >= mx - LNT7 && b <= mn + LNT7 && a - b >= 2 * LNT7 && r(1) <= 2 * LNT7) return court ? `neige dès ${m(mx)} puis ${m(mn)}` : `neige dès ${m(mx)}, s’abaissant à ${m(mn)} ${q(mn)}`;
  if (a <= mn + LNT7 && b >= mx - LNT7 && b - a >= 2 * LNT7 && r(-1) <= 2 * LNT7) return court ? `neige dès ${m(mn)} puis ${m(mx)}` : `neige dès ${m(mn)}, remontant à ${m(mx)} ${q(mx)}`;
  return `neige entre ${NBm(mn)} et ${m(mx)} selon les heures`; };
// heures d'inversion d'affilée la plus longue d'un jour (créneaux L, voir resume7)
const inv7J = (L, z) => { let du = 0, dx = 0; L.forEach(o => { du = iso7(o, z).inv ? du + Math.max(1, o.st) : 0; dx = Math.max(dx, du); }); return dx; };
function resume7(d, L, pv, z, isoV = true, Lp, Ln) {
  const g = d.v, moyC = (a, b) => { const v = g.c.filter((_, k) => g.hr[k] >= a && g.hr[k] < b); return v.length ? moy(v) : null; };
  const kM = cat7(moyC(7, 12)), kA = cat7(moyC(12, 18)), kJ = cat7(moyC(7, 18)), egal = kM == null || kA == null || Math.abs(kM - kA) <= 1;
  // le ciel, sans la pluie
  const ciel = (() => { if (d.br) { const b = d.br.g ? 'brouillard givrant' : 'brouillard'; if (d.br.t === 'jour') return b + ' presque toute la journée';
      return `${b} le matin${d.br.h != null && d.br.h <= 14 ? ` (levé vers ${d.br.h}${NB}h)` : ''}, puis ${kA <= 1 ? 'soleil' : kA === 2 ? 'éclaircies' : kA === 3 ? 'ciel très nuageux' : 'ciel gris'}`; }
    if (egal) return JOU7[kJ]; return `${MAT7[kM]}, ${kA < kM ? (kA <= 1 ? 'soleil l’après-midi' : 'éclaircies l’après-midi') : kA === 4 ? 'ciel gris l’après-midi' : 'ciel qui se couvre l’après-midi'}`; })();
  // la pluie, la neige : créneaux d'au moins 0,2 mm, comme le tableau
  // pour dire quand : les créneaux qui comptent (un créneau à 0,3 mm ne fait pas dire « en fin de nuit » quand 7 mm tombent le soir)
  // un créneau d'au moins 1 mm compte toujours (avant : 12 % du plus arrosé seulement ; « pluie en fin de nuit et le matin (41 mm) » à Nice, vendredi 18,
  // au-dessus d'un créneau de 2 mm à 19 h, audit du 18/12)
  // vraie pluie (vp, picto de pluie, voir vrai7) : seuls ces créneaux donnent les moments ; s'il n'y en a aucun, « quelques gouttes » (sous des pictos de ciel)
  const W = L.filter(o => o.R >= .2), Wv = W.filter(o => o.vp !== false), W0 = Wv.length ? Wv : W, rx = Math.max(0, ...W0.map(o => o.R)), Wq = W0.filter(o => o.R >= Math.max(.2, Math.min(1, rx * .12))), P = PER7.filter(p => Wq.some(o => per7(o) === p)), VL = W.filter(o => !o.ne && o.ln != null);   // créneaux de pluie (ou mêlée) avec leur limite : voir lnTx7
  let eau = '', sec = true;
  if (W.length) { sec = false;
    const q = quand7(P), nN = W.filter(o => o.ne).length, neige = nN * 2 > W.length, og = W.some(o => /orage|grele/.test(o.im)), vg = W.some(o => o.vg);
    const tot = neige ? d.sn : d.rn, u = neige ? 'cm' : 'mm', fq = neige ? d.fsn : d.frn, chif = tot >= 1 ? (neige ? cuN(tot) : cu(tot)) + NB + u : '';
    // intensité du jour : celle de la moitié de l'eau (médiane pondérée par les mm de chaque créneau). Avant : médiane des créneaux, si bien que des créneaux
    // à 0,3 mm faisaient dire « pluie faible du matin au soir (42 mm), forte l'après-midi » sous des pictos de pluie modérée et forte (audit du 18/12, Cauterets)
    const peu = tot < 1 || !Wv.length, flou = fq && fq[1] > Math.max(1, tot) * 1.5 && fq[1] - tot >= 3, it = W.map(o => int7(d, o)), mx = Math.max(...it),
      ty = (() => { const k = W.map((o, j) => j).sort((a, b) => it[a] - it[b]), h = sum(W.map(o => o.R)) / 2; let c = 0; for (const j of k) { c += W[j].R; if (c >= h) return it[j]; } return mx; })();
    // créneaux pluvieux d'un seul tenant (dans l'ordre du tableau) ou entrecoupés de créneaux secs : pluie ou averses. Entre deux créneaux qui comptent (Wq),
    // il faut un créneau vraiment sec (moins de 0,2 mm, « sec » dans le tableau) : avant, un créneau à 0,5 mm entre deux créneaux à 4 mm faisait un « trou »,
    // et « Averses toute la journée (15 mm) » s'écrivait sous huit créneaux de pluie d'affilée (audit du 18/12, Saint-Pierre-de-Chartreuse, dimanche 20).
    // Pictos d'averse (ciel qui se découvre entre deux passages) sous la moitié de l'eau au moins : « averses » aussi
    const ix = Wq.map(o => L.indexOf(o)), troue = ix.some((x, j) => j && L.slice(ix[j - 1] + 1, x).some(o => !(o.R >= .2)))
      || sum(W.filter(o => /^(averse|nuitpluie)$/.test(o.im)).map(o => o.R)) >= sum(W.map(o => o.R)) * .5;
    // jour de neige ET de pluie : chacune avec ses moments et son cumul (ceux de l'en-tête), dans l'ordre du tableau. Signalé par Raph le 16/12 : lundi 21
    // à Saint-Pierre-de-Chartreuse, « Neige jusqu’en fin d’après-midi (2 cm) » alors que le tableau montrait un peu de neige la nuit et le matin, de la
    // pluie l'après-midi et un soir sec (avant : tout le jour nommé d'après le type le plus fréquent, avec les moments des deux réunis)
    // trois sortes de créneaux : neige (o.ne, cumul en cm), pluie et neige mêlées (o.me, en mm : elle tient peu) et pluie (demande de Raph du 16/12)
    // pluie et mêlée le même jour : une seule partie, « pluie …, mêlée de neige … » (avant : « quelques gouttes l'après-midi, puis quelques gouttes et flocons »)
    const so0 = o => o.ne ? 'n' : o.me ? 'm' : 'p', S0 = new Set(W.map(so0)), pm = S0.has('p') && S0.has('m'), so = o => pm && !o.ne ? 'w' : so0(o), SO = [...new Set(W.map(so))], mM = S0.has('m') && !pm;
    const mix = !vg && !og && (SO.length > 1 || pm) ? (() => {
      const N7 = { n: ['quelques flocons', 'un peu de neige', 'neige'], m: ['quelques gouttes et flocons', 'un peu de pluie et neige mêlées', 'pluie et neige mêlées'], p: ['quelques gouttes', 'un peu de pluie', 'pluie'] },
        A7 = { n: ['quelques flocons', 'un peu de neige', 'de la neige'], m: ['quelques gouttes et flocons', 'un peu de pluie et neige mêlées', 'de la pluie et de la neige mêlées'], p: ['quelques gouttes', 'un peu de pluie', 'de la pluie'] };
      // limite pluie-neige : dite avec la pluie (ou, sans pluie, avec la mêlée) ; la neige, elle, tombe plus haut ou est tombée plus tôt
      const kl = SO.includes('w') ? 'w' : SO.includes('p') ? 'p' : 'm';
      const pt = k => { const w = W.filter(o => so(o) === k), wq = Wq.filter(o => so(o) === k), Pp = PER7.filter(p => (wq.length ? wq : w).some(o => per7(o) === p)), i = w.map(o => L.indexOf(o)),
          // cumuls : neige = celui de l'en-tête (cm) ; pluie seule = celui de l'en-tête (mm) ; pluie et mêlée = somme de leurs créneaux
          t = k === 'n' ? d.sn : (k === 'p' && !mM) || k === 'w' ? d.rn : r1(sum(w.map(o => o.R))), f = k === 'n' ? d.fsn : (k === 'p' && !mM) || k === 'w' ? d.frn : null, u = k === 'n' ? 'cm' : 'mm', n = t < 1 || !Wv.length ? 0 : t < 3 ? 1 : 2;
        // w (pluie et mêlée) : mots de la pluie, puis « mêlée(s) de neige », avec ses moments s'ils ne sont pas tous ceux de la pluie
        // surtout de la mêlée (la moitié de l'eau au moins) : « un peu de pluie et neige mêlées l'après-midi » (demande de Raph du 16/12), sinon la pluie d'abord
        const wM = k === 'w' && sum(w.filter(o => o.me).map(o => o.R)) >= sum(w.map(o => o.R)) * .5, kn = k === 'w' ? (wM ? 'm' : 'p') : k;
        const Pm = k === 'w' && !wM ? PER7.filter(p => w.some(o => o.me && per7(o) === p)) : [], ml = Pm.length ? `, ${n ? 'mêlée' : 'mêlées'} de neige${Pm.length < Pp.length ? ' ' + quand7(Pm) : ''}` : '';
        return { P: Pp, a: Math.min(...i), b: Math.max(...i), k, ml, c: f ? txQ(f, u) : t >= 1 ? (k === 'n' ? cuN(t) : cu(t)) + NB + u : '', n: N7[kn][n], av: A7[kn][n] }; };
      const T7 = SO.map(pt).sort((x, y) => x.a - y.a), fin = o => { const c = [o.c, o.k === kl && VL.length ? lnTx7(VL, 1) : ''].filter(Boolean).join(' ; '); return ` ${quand7(o.P)}${c ? ` (${c})` : ''}${o.ml || ''}`; };
      const dans = (x, P) => x.P.every(p => P.includes(p));
      // deux sortes aux mêmes moments, sans que l'une contienne l'autre : « pluie et neige mêlées » pour la journée
      // avec la limite pluie-neige des créneaux de pluie, comme ailleurs (avant : rien, alors que la ligne « Neige dès » montrait 1 200 m, audit du 18/12)
      if (T7.length === 2 && T7[0].b >= T7[1].a && dans(T7[0], T7[1].P) === dans(T7[1], T7[0].P) && !mM) { const c = [T7.map(o => o.c).filter(Boolean).join(', '), VL.length ? lnTx7(VL, 1) : ''].filter(Boolean).join(' ; ');
        return `pluie et neige mêlées ${q}${c ? ` (${c})` : ''}`; }
      // dans l'ordre du tableau : « avec » quand elle tombe aux moments des précédentes (« pluie toute la journée, avec quelques flocons le soir »),
      // « puis » quand elle les suit, sinon simple virgule
      let x = T7[0].n + fin(T7[0]), b = T7[0].b, Pv = [...T7[0].P];
      for (const o of T7.slice(1)) { x += dans(o, Pv) ? `, avec ${o.av}${fin(o)}` : o.a > b ? `, puis ${o.n}${fin(o)}` : `, ${o.n}${fin(o)}`; b = Math.max(b, o.b); Pv.push(...o.P); }
      return x; })() : null;
    const tm7 = !vg && !og && SO.length === 1 && SO[0] === 'm';   // seulement de la pluie et neige mêlées
    let mot;
    if (vg) mot = 'pluie verglaçante ' + q + ', prudence sur les routes';
    else if (og) mot = 'risque d’orage ' + q;
    else if (mix) mot = mix;
    else if (neige) mot = (peu ? 'quelques flocons ' : W.some(o => o.cm * 3 / Math.max(3, o.st) >= 6) ? 'fortes chutes de neige ' : 'neige ') + q;
    else if (tm7) mot = (peu ? 'quelques gouttes et flocons ' : 'pluie et neige mêlées ') + q;
    // « averses » seulement entre des créneaux secs (avant : « quelques averses possibles le soir » sur deux créneaux de pluie d'affilée, audit du 18/12)
    else if (peu) mot = (fq ? (W.length <= 1 ? 'une averse possible ' : troue ? 'quelques averses possibles ' : 'quelques gouttes possibles ') : 'quelques gouttes ') + q;
    // modèles très partagés sur le cumul (haut de la fourchette > 1,5 fois le cumul central) : pas d'adjectif d'intensité, le chiffre parle
    else mot = (troue ? (flou ? 'averses' : ['quelques averses', 'averses', 'fortes averses'][mx]) : flou ? 'pluie' : ['pluie faible', 'pluie modérée', 'pluie forte'][ty]) + ' ' + q;
    if (chif && !mix && !/prudence/.test(mot)) mot += ` (${chif})`;
    // un créneau plus intense que le reste : on le dit, avec le mot juste (« forte » seulement au seuil de 10 mm sur 3 h)
    // pas quand ce moment est le seul de la pluie (avant : « pluie faible le soir (17 mm), plus soutenue le soir », Brest, audit du 18/12)
    const pmx = per7(W[it.indexOf(mx)]);
    if (!og && !vg && !neige && !tm7 && !mix && !peu && !troue && mx > ty && !(P.length === 1 && P[0] === pmx)) mot += `, ${mx === 2 ? 'forte' : 'plus soutenue'} ${MOM7[pmx]}`;
    // limite pluie-neige : celle des créneaux de pluie ; un jour de neige ET de pluie, elle est dite avec la pluie (« pluie l'après-midi (1 mm ; neige dès 1 000 m) ») :
    // la neige du matin, elle, est tombée plus bas (signalé par Raph le 16/12). Son évolution dans la journée : lnTx7 (18/12)
    if (VL.length && !mix) mot += ', ' + lnTx7(VL);
    // le ciel des moments secs de la journée, quand la pluie ne prend pas toute la journée
    const jM = P.includes('m'), jA = P.includes('a');
    const cj = ciel.replace(' toute la journée', ' en journée');
    eau = jM && jA ? mot : !jA && !jM && !P.includes('s') ? `${mot}, puis ${cj}` : jA ? `${kM != null ? MAT7[kM].replace(', quelques nuages', '') + ', ' : ''}${mot}` : jM ? `${mot}, ${kA != null ? (kA <= 2 ? (kA <= 1 ? 'soleil l’après-midi' : 'éclaircies l’après-midi') : kA === 3 ? 'ciel très nuageux l’après-midi' : 'ciel gris l’après-midi') : ''}`.replace(/, $/, '') : `${cj}, ${mot}`;
  } else {
    // rien de mesurable : risque d'averse de l'ensemble (comme d.x) ; sinon « sec » quand le ciel est chargé
    const rq = L.filter(o => o.rq != null && o.rq >= 30), Pq = PER7.filter(p => rq.some(o => per7(o) === p));
    eau = rq.length ? `${ciel}, une averse n’est pas exclue ${quand7(Pq)}` : g.ra ? `${ciel}, une averse n’est pas exclue` : kJ >= 3 && !d.br ? ciel.replace(/^journée grise$/, 'journée grise mais sèche').replace(/^ciel très nuageux$/, 'ciel très nuageux mais sec') : ciel;
  }
  // le vent : vent moyen le plus fort de la journée (créneaux du tableau) et sa direction ; rafales dès 50 km/h (le tableau les met en gras dès 40)
  const ow = L.reduce((a, o) => o.w > a.w ? o : a, L[0]), wx = ow ? ow.w : 0, gx = Math.max(0, ...L.map(o => o.gu)), dir = ow && ow.a != null && wx >= 15 ? ' ' + DE7[Math.round(ow.a / 45) % 8] : '';
  const vent = (gx >= 90 ? 'vent violent' : gx >= 70 || wx >= 50 ? 'vent fort' : wx >= 30 ? 'vent assez fort' : wx >= 15 ? 'vent modéré' : 'vent faible') + dir + (gx >= 50 ? `, rafales jusqu’à ${gx}${NB}km/h` : '');
  const ventNotable = gx >= 50 || wx >= 30;
  // les températures : gel du matin, journée sans dégel, écart avec la veille (3 °C ou plus sur la maxi), ressenti nettement plus bas
  const tm = L.filter(o => per7(o) === 'n' || per7(o) === 'm'), tmin = tm.length ? Math.min(...tm.map(o => o.t)) : d.lo;
  const fmin = Math.min(...L.filter(o => per7(o) !== 'n' && o.f != null).map(o => o.f)), tj = Math.min(...L.filter(o => per7(o) !== 'n').map(o => o.t)), dv = pv ? Math.round(d.hi - pv.hi) : 0;
  // maxi cité : le plus haut du tableau (avant : d.hi, maxi des heures, parfois 1° au-dessus de toutes les cases ; audit du 18/12)
  const tmx = L.length ? Math.max(...L.map(o => o.t)) : d.hi;
  const temp = [d.hi <= 0 ? `pas de dégel (maxi ${fr(Math.round(tmx))}°)` : tmin <= 0 ? `gel le matin (${fr(Math.round(tmin))}°)` : '',
    Math.abs(dv) >= 3 ? `${Math.abs(dv) >= 5 ? 'nettement ' : ''}${dv > 0 ? (d.hi >= 20 ? 'plus chaud' : 'plus doux') : 'plus frais'} que la veille (${dv > 0 ? '+' : '−'}${Math.abs(dv)}°)` : '',
    isFinite(fmin) && fmin <= 0 && tj - fmin >= 4 ? `ressenti ${fr(Math.round(fmin))}° avec le vent` : ''].filter(Boolean);
  // inversion (iso7 / inv7 : air plus doux en altitude qu'au lieu) pendant au moins 6 h d'affilée dans la journée (deux créneaux de 3 h, ou un de 6 h
  // au-delà du 6e jour) : « air plus doux en altitude le soir (0 °C vers 2 100 m) », iso 0 médian de ces créneaux arrondi à 100 m. Un seul créneau de 3 h :
  // rien dans la phrase (le libellé de la ligne Iso 0 suffit).
  // Seulement le premier jour d'un épisode (demande de Raph du 18/12 : à Saint-Pierre-de-Chartreuse, la même mention revenait du jeudi 24 au lundi 28) :
  // Lp, Ln = créneaux de la veille et du lendemain (undefined : jour absent de la liste). Veille aussi en inversion (au moins 6 h d'affilée, même règle) :
  // rien (le tableau la montre toujours) ; une inversion qui se défait l'après-midi et revient chaque nuit reste un seul épisode. Lendemain aussi : « …, début d'un épisode d'inversion » ; premier jour de la liste (la veille n'est pas connue) : « …, pour plusieurs jours ».
  // Veille ou lendemain dont la ligne Iso 0 est masquée : [] (jour connu, aucune inversion lisible ; voir J7h).
  // Chaque phrase se lit seule (on peut aller directement à un jour) : la mention dit ce qui commence, sans renvoyer à un autre jour.
  const iv = L.map(o => iso7(o, z).inv), Lv = L.filter((o, j) => iv[j]), dx = inv7J(L, z);
  // seulement si la ligne Iso 0 est affichée (isoV : montagne ou iso 0 à moins de 1 500 m au-dessus du lieu, voir Tab7) : sinon « 0 °C vers 2 500 m »
  // ne se lisait nulle part (Toulouse, vendredi 25, audit du 18/12)
  const vInv = Lp != null && inv7J(Lp, z) >= 6, lInv = Ln != null && inv7J(Ln, z) >= 6;
  const inv = dx >= 6 && isoV && !vInv ? `air plus doux en altitude ${quand7(PER7.filter(p => Lv.some(o => per7(o) === p)))} (0${NB}°C vers ${NBm(Math.round(scMed(Lv.map(o => o.z0)) / 100) * 100)}${NB}m)${lInv ? (Lp == null ? ', pour plusieurs jours' : ', début d’un épisode d’inversion') : ''}` : '';
  const un = MAJ(eau) + (ventNotable ? ', ' + vent : '') + (temp.length && /^gel|^pas de dégel/.test(temp[0]) ? ', ' + temp[0] : '') + (inv ? ', ' + inv : '') + '.';
  return { un, p1: MAJ(eau) + '.', p2: MAJ([...temp, vent].join(', ')) + '.', sec, gx, wx };
}
// en-tête d'un jour : le jour en grand, puis une phrase qui résume la journée sur toute la largeur. Plus de bloc « mini / maxi · pluie » à droite (choix de Raph, variante A) :
// les jours de fiabilité moyenne ou basse, le bouton des scénarios prend sa place ; les jours fiables, rien (le graphique et la phrase donnent les valeurs).
// Bouton seulement s'il y a au moins 2 scénarios ; un seul (toutes les versions donnent le même type de temps) : pas de bouton « Scénarios » qui n'ouvrirait
// qu'un scénario, mais une ligne sous la phrase qui dit d'où vient le doute (scPourquoi1) : « incertain » avec un seul scénario semblait absurde
// (Saint-Pierre-de-Chartreuse, vendredi 25/12 : incertain 36 %, maxi de −1 à 3° et mini de −5 à −2° selon les versions, 5 sur 31 avec un peu de neige).
// 17/12 (Raph) : plus de ligne « raison de la fiabilité » sous le jour ; elle reste en sous-titre de la fenêtre Scénarios
const J7h = ({ d, c, i, L, p6, pv, z, Lp, Ln }) => { const vu = l => l && (mont7(c, z) || iso7u(l, z)) ? l : l && [], r = L && L.length ? resume7(d, L, pv, z, mont7(c, z) || iso7u(L, z), vu(Lp), vu(Ln)) : null, R = useSc(d.conf ? c : null, d, i), n = R ? R.S.length : 0, why = !SCB && n === 1 ? scPourquoi1(R) : '';   // avec le bouton « Scénarios » sur tous les jours, l'explication est dans la feuille (Raph, 17/12)
  return html`<div class="t7jh t7ja"><span class="t7jd"><b>${MAJ(d.p.j)} ${d.p.d}</b>${(i < 7 || d.conf) && html`<${Fia7} d=${d}/>`}</span>
  ${(SCB || d.conf && n > 1) && html`<span class="t7jm t7jsc"><${ScBt} d=${d} c=${c} i=${i} n=${n}/></span>`}
  <p class="t7jx">${r ? r.un : d.x}${why && html`<span class="t7ji">${why}</span>`}</p></div>`; };
// ---------- scénarios d'un jour peu sûr (fiabilité moyenne ou basse) ----------
// Les 133 versions des ensembles américain GEFS (NOAA, 31, domaine public) et européens IFS ENS et AIFS ENS (CEPMMT / ECMWF, 2 × 51, CC BY 4.0),
// réunies par le job ens de cartes-modeles.yml (d/modeles/ens/), chaque version comptant autant ; à défaut (réunion absente ou de plus de 12 h plus
// vieille que GEFS : même règle que outils/essai_site.sh), les 31 versions GEFS seules (d/modeles/gefs/). Panaches publiés pour la page Cartes des modèles :
// <dossier>/panache/<i>_<j>.bin, int16 [t850, t2m, pluie 6 h][membre][échéance], grille de 0,5°), interpolées au lieu, puis regroupées par type de temps
// du jour (sec, pluie, neige, mêlée). Les températures sont recalées sur notre prévision (médiane des versions = maxi et mini du tableau) : les ensembles
// sont trop grossiers pour la valeur absolue.
// Les fourchettes « 1 à 3 mm » de l'en-tête (écart entre modèles, D.four) passent dans la partie détaillée.
const SC_D = () => (window.DATA_BASE || '') + 'd/modeles/'; let SC_IX = null; const SC_C = {};
const scIxF = m => fetch(SC_D() + m + '/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
const scIx = () => SC_IX || (SC_IX = Promise.all([scIxF('ens'), scIxF('gefs')]).then(([e, g]) => { const ok = x => x && x.panache && x.run;
  return ok(e) && (!ok(g) || Date.parse(g.run) - Date.parse(e.run) <= 12 * 36e5) ? { ...e, base: 'ens' } : ok(g) ? { ...g, base: 'gefs' } : null; }));
const scCase = (IX, i, j) => { const q = `${IX.base}/panache/${i}_${j}.bin?v=${IX.run.replace(/\D/g, '')}`;
  return SC_C[q] || (SC_C[q] = fetch(SC_D() + q).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && new Int16Array(b)).catch(() => null)); };
async function scLieu(la, lo) {
  const IX = await scIx(), P = IX && IX.panache; if (!P) return null;
  const fi = (P.nord - la) / P.pas, fj = (lo - P.ouest) / P.pas; if (fi < 0 || fj < 0 || fi > P.ny - 1 || fj > P.nx - 1) return null;
  const i0 = Math.min(P.ny - 2, Math.floor(fi)), j0 = Math.min(P.nx - 2, Math.floor(fj)), a = fi - i0, b = fj - j0;
  const C = await Promise.all([[i0, j0], [i0, j0 + 1], [i0 + 1, j0], [i0 + 1, j0 + 1]].map(([i, j]) => scCase(IX, i, j))); if (C.some(x => !x || x.length !== 3 * P.membres * P.echeances.length)) return null;
  const w = [(1 - a) * (1 - b), (1 - a) * b, a * (1 - b), a * b], E = P.echeances.length, M = P.membres;
  const v = (c, m, e) => { let t = 0, ws = 0; for (let k = 0; k < 4; k++) { const x = C[k][(c * M + m) * E + e]; if (x !== P.manquant) { t += x * w[k]; ws += w[k]; } } return ws ? t / ws * P.echelle : NaN; };
  const run = Date.parse(IX.run), T = P.echeances.map(h => run + h * 36e5);
  const fam = (IX.ens && IX.ens.familles) || [{ id: 'gefs', nom: 'GEFS', n: M, debut: 0 }];
  return { run, T, M, fam, t850: m => T.map((_, e) => v(0, m, e)), t2: m => T.map((_, e) => v(1, m, e)), p6: m => T.map((_, e) => v(2, m, e)) };
}
const SC_LC = {}, scLieuM = (la, lo) => SC_LC[la + ',' + lo] || (SC_LC[la + ',' + lo] = scLieu(la, lo).catch(() => null));
// scénarios : 1, 2 ou 3 selon ce que disent vraiment les versions (jamais plus), chacun avec au moins 15 % des versions (20 sur 133, 5 sur 31).
//  1) type de temps de chaque version (sec : moins de 1 mm ; pluie ; neige ; mêlée) ; les petits groupes rejoignent le plus proche ;
//  2) un gros groupe n'est coupé que s'il a une vraie coupure naturelle (classes de Jenks sur la quantité de pluie, ou sur le maxi les jours secs :
//     nettement mieux que des versions régulièrement étalées, ou versions très étalées, et des classes vraiment différentes : au moins deux fois plus de pluie et 4 mm d'écart, ou 3° d'écart) ;
//     plus de partage à la médiane, qui fabriquait des « 50/50 » sur des versions qui se suivaient sans coupure ;
//  3) deux groupes trop proches sont fusionnés (sec et « quelques gouttes » sous 2,5 mm, même pluie à moins du double, même maxi à 3° près) ; au-delà de 3, le plus petit rejoint le plus proche.
const SC_COL = { sec: '#E0A11E', doux: '#E0782E', frais: '#2E7BD6', neige: '#7A5AE0', mele: '#3FA0A8' }, SC_BLEU = ['#8CC4F5', '#3F8FE0', '#12397F'];
const scMed = a => { const b = a.filter(isFinite).sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[b.length >> 1] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : NaN; };
const scQ = (a, q) => { const b = a.filter(isFinite).sort((x, y) => x - y); if (!b.length) return NaN; const p = (b.length - 1) * q, i = Math.floor(p); return b[i] + (b[Math.min(b.length - 1, i + 1)] - b[i]) * (p - i); };
// coupure naturelle d'une liste triée en k classes d'au moins mn éléments (exacte : les listes font au plus 133 valeurs, quelques millions d'opérations au pire)
function scCoupe(x, k, mn) { const n = x.length; if (n < k * mn) return null;
  const ss = (a, b) => { let m = 0; for (let i = a; i < b; i++) m += x[i]; m /= b - a; let s = 0; for (let i = a; i < b; i++) s += (x[i] - m) ** 2; return s; };
  let best = null; if (k === 2) { for (let c = mn; c <= n - mn; c++) { const v = ss(0, c) + ss(c, n); if (!best || v < best.v) best = { v, c: [c] }; } }
  else for (let c1 = mn; c1 <= n - 2 * mn; c1++) for (let c2 = c1 + mn; c2 <= n - mn; c2++) { const v = ss(0, c1) + ss(c1, c2) + ss(c2, n); if (!best || v < best.v) best = { v, c: [c1, c2] }; }
  const t = ss(0, n); return best && t > 1e-9 ? { c: best.c, gvf: 1 - best.v / t } : null; }
const scHumide = g => g.k !== 'sec';
const scDiffP = (a, b) => { const x = Math.min(a, b), y = Math.max(a, b); return y >= Math.max(x * 2, x + 4); };
function scGroupes(V, mn) {
  const med = (g, f) => scMed(g.a.map(f)), gP = g => med(g, v => v.P), gH = g => med(g, v => v.hi);
  const dist = (a, b) => (a.k === b.k ? 0 : scHumide(a) && scHumide(b) ? 1.5 : 3) + Math.abs(Math.log1p(gP(a)) - Math.log1p(gP(b))) + Math.abs(gH(a) - gH(b)) / 3;
  const proches = (a, b) => a.k === b.k ? (scHumide(a) ? !scDiffP(gP(a), gP(b)) && Math.abs(gH(a) - gH(b)) < 3 : Math.abs(gH(a) - gH(b)) < 3)
    : !scHumide(a) && scHumide(b) ? gP(b) < 2.5 : scHumide(a) && !scHumide(b) ? gP(a) < 2.5 : false;
  const fond = (G, i, j) => { G[j].a.push(...G[i].a); if (G[i].a.length > G[j].a.length && G[i].k !== G[j].k && !(scHumide(G[i]) && !scHumide(G[j]))) G[j].k = G[i].k; G.splice(i, 1); };
  // un petit groupe d'un AUTRE type de temps que le groupe principal (ex. 12 versions pluvieuses parmi 133 sèches) reste un scénario à part dès 5 % des
  // versions : sinon il était fondu dans « Temps sec · 133 sur 133 » alors que certaines versions voyaient jusqu'à 40 mm (vu par Raph le 17/12)
  const mnT = Math.max(3, Math.ceil(V.length * .05)), autre = (g, h) => g.k !== h.k && (scHumide(g) !== scHumide(h) || g.k === 'neige' || h.k === 'neige');
  const absorbe = G => { let ch = true; while (ch && G.length > 1) { ch = false; G.sort((a, b) => a.a.length - b.a.length); const gros = G[G.length - 1];
    const i = G.findIndex(g => g !== gros && g.a.length < mn && !(g.a.length >= mnT && autre(g, gros))); if (i < 0) break;
    let j = -1; for (let k = 0; k < G.length; k++) if (k !== i && (j < 0 || dist(G[i], G[k]) < dist(G[i], G[j]))) j = k; fond(G, i, j); ch = true; } };
  let G = ['sec', 'pluie', 'neige', 'mele'].map(k => ({ k, a: V.filter(v => v.k === k) })).filter(g => g.a.length); absorbe(G);
  // coupure naturelle des gros groupes : nettement au-dessus de ce que donnent des versions régulièrement étalées (0,89 en 3 classes, 0,75 en 2),
  // ou versions si étalées qu'un seul chiffre tromperait (de 2 à 40 mm…) : on coupe alors là où elles sont le moins serrées
  G = G.flatMap(g => { if (g.a.length < 2 * mn) return [g]; const f = scHumide(g) ? v => Math.log1p(v.P) : v => v.hi, a = [...g.a].sort((u, w) => f(u) - f(w)), x = a.map(f);
    const Pq = q => scQ(g.a.map(v => v.P), q), large = k => scHumide(g) && (k === 3 ? Pq(.9) >= 8 * Math.max(.5, Pq(.1)) && Pq(.9) - Pq(.1) >= 20 : Pq(.8) >= 3 * Math.max(.5, Pq(.2)) && Pq(.8) - Pq(.2) >= 6);
    for (const k of [3, 2]) { const r = scCoupe(x, k, mn); if (!r || (r.gvf < (k === 3 ? .94 : .86) && !large(k))) continue; const b = [0, ...r.c, a.length], parts = b.slice(1).map((e, j) => ({ k: g.k, a: a.slice(b[j], e) }));
      const ok = parts.slice(1).every((p, j) => scHumide(g) ? scDiffP(gP(parts[j]), gP(p)) : gH(p) - gH(parts[j]) >= 3); if (ok) return parts; }
    return [g]; });
  // fusion des groupes trop proches, puis 3 au plus
  let ch = true; while (ch) { ch = false; for (let i = 0; i < G.length && !ch; i++) for (let j = i + 1; j < G.length && !ch; j++) if (proches(G[i], G[j])) { fond(G, G[i].a.length < G[j].a.length ? i : j, G[i].a.length < G[j].a.length ? j : i); ch = true; } }
  absorbe(G); while (G.length > 3) { G.sort((a, b) => a.a.length - b.a.length); let j = 1; for (let k = 2; k < G.length; k++) if (dist(G[0], G[k]) < dist(G[0], G[j])) j = k; fond(G, 0, j); }
  return G; }
// tranches de 6 h du jour (échéances GEFS toutes les 6 h) : celles dont le milieu tombe dans le jour local
const scTranches = (G, t0, t1) => G.T.map((t, e) => t - 108e5 >= t0 && t - 108e5 < t1 ? e : -1).filter(e => e >= 0);
const scNomT = (G, e) => { const a = paris(G.T[e] - 216e5).h, b = paris(G.T[e]).h, m = (a + 3) % 24; return { n: m < 6 ? 'Nuit' : m < 12 ? 'Matin' : m < 18 ? 'Après-midi' : 'Soir', h: `${a} h–${b} h` }; };
const scMoment = (q, N) => { const t = q.reduce((a, b) => a + b, 0), mx = Math.max(...q), i = q.indexOf(mx); if (t < 1 || mx < t * .45) return 'sur la journée'; const n = N[i].n; return n === 'Nuit' ? 'la nuit' : n === 'Matin' ? 'le matin' : n === 'Après-midi' ? 'l’après-midi' : 'le soir'; };
function scenarios(G, d, i) {
  const t0 = Date.parse(isoP(ms(0) + (i + 1) * 864e5) + 'T00:00:00Z') - (paris(Date.parse(isoP(ms(0) + (i + 1) * 864e5) + 'T12:00:00Z')).h - 12) * 36e5, t1 = t0 + 864e5;
  const kp = scTranches(G, t0, t1), kt = G.T.map((t, e) => t >= t0 && t <= t1 ? e : -1).filter(e => e >= 0);
  if (kp.length < 3 || kt.length < 3) return null;
  const N = kp.map(e => scNomT(G, e)), MM = Array.from({ length: G.M }, (_, m) => m);
  // écart entre la case du modèle (relief lissé) et notre prévision du lieu : appliqué aux températures avant de dire pluie ou neige
  const hiR = m => Math.max(...kt.map(e => G.t2(m)[e])), loR = m => Math.min(...kt.map(e => G.t2(m)[e]));
  const oH = d.hi - scMed(MM.map(hiR)), oL = d.lo - scMed(MM.map(loR)), oT = (oH + oL) / 2;
  let V = MM.map(m => { const t2 = G.t2(m), t8 = G.t850(m), p6 = G.p6(m), q = kp.map(e => Math.max(0, p6[e] || 0)), P = q.reduce((a, b) => a + b, 0);
    const S = kp.reduce((a, e, k) => a + (t8[e] <= -2 && t2[e] + oT <= 1.5 ? q[k] : 0), 0);
    return { m, P, S, q, hi: hiR(m) + oH, lo: loR(m) + oL, t8: kt.reduce((a, e) => a + t8[e], 0) / kt.length, k: P < 1 ? 'sec' : S / P >= .6 ? 'neige' : S / P >= .2 ? 'mele' : 'pluie' }; });
  const mn = Math.max(3, Math.ceil(G.M * .15));
  const Gr = scGroupes(V, mn);
  Gr.sort((a, b) => b.a.length - a.a.length);
  const humides = Gr.filter(g => g.k === 'pluie').sort((a, b) => scMed(a.a.map(v => v.P)) - scMed(b.a.map(v => v.P))), secs = Gr.filter(g => g.k === 'sec').sort((a, b) => scMed(a.a.map(v => v.hi)) - scMed(b.a.map(v => v.hi)));
  const S = Gr.map(g => { const a = g.a, P = scMed(a.map(x => x.P)), Sn = scMed(a.map(x => x.S)), hi = Math.round(scMed(a.map(x => x.hi))), lo = Math.round(scMed(a.map(x => x.lo))), qm = kp.map((_, j) => scMed(a.map(x => x.q[j])));
    const mo = scMoment(qm, N), ih = humides.indexOf(g), is = secs.indexOf(g);
    const col = g.k === 'pluie' ? SC_BLEU[humides.length === 1 ? 1 : humides.length === 2 ? [0, 2][ih] : ih] : g.k === 'sec' && secs.length > 1 ? (is ? SC_COL.doux : SC_COL.frais) : SC_COL[g.k];
    const ic = g.k === 'sec' ? 'eclaircies' : g.k === 'neige' ? 'neige' : g.k === 'mele' ? 'mele' : P >= 10 ? 'pluie3' : 'pluie2';
    let t = g.k === 'sec' ? (secs.length > 1 ? (is ? 'Sec et plus doux' : 'Sec et plus frais') : scQ(a.map(x => x.P), .8) >= 1 ? 'Sec ou quelques gouttes' : 'Temps sec') : g.k === 'neige' ? `Neige ${mo}, environ ${Math.max(1, Math.round(Sn * CMM(lo + 1)))}${NB}cm` : g.k === 'mele' ? `Pluie et neige mêlées ${mo}`
      : `${P >= 10 ? 'Pluie soutenue' : P < 2 ? 'Quelques gouttes' : P < 5 ? 'Pluie faible' : 'Pluie'} ${mo}`;
    return { k: g.k, n: a.length, pc: Math.round(a.length / G.M * 20) * 5, P, Sn, hi, lo, t, col, ic, qm, a, t8: scMed(a.map(x => x.t8)), P20: scQ(a.map(x => x.P), .2), P80: scQ(a.map(x => x.P), .8), mm: P >= 1 ? `${cu(P)}${NB}mm` : '', M: new Set(a.map(x => x.m)) }; });
  // deux scénarios au même nom : on les distingue
  S.forEach(s => { const L = S.filter(x => x.t === s.t); if (L.length > 1) L.sort((a, b) => a.P - b.P).forEach((x, j) => { x.t += j ? ', plus arrosée' : ', moins arrosée'; }); });
  const tot = S.reduce((a, b) => a + b.pc, 0); if (S.length && tot !== 100) S[0].pc += 100 - tot;
  // quantité affichée : la fourchette de la moitié centrale des versions (du 20e au 80e centile), plus parlante qu'une seule valeur
  S.forEach(s => { const a = Math.round(s.P20), b = Math.round(s.P80); s.ra = [a, b]; s.mm = s.P80 < 1 ? '' : s.P20 < 1 ? `jusqu’à ${Math.max(1, b)}${NB}mm` : a === b ? `${a}${NB}mm` : `${a} à ${b}${NB}mm`; });
  const ks = S.map(x => x.k), dt8 = Math.max(...S.map(x => x.t8)) - Math.min(...S.map(x => x.t8));
  const pourquoi = S.length < 2 ? '' : (ks.includes('neige') || ks.includes('mele')) && dt8 >= 1.5 ? 'Tout se joue sur l’arrivée de l’air froid en altitude : plus il arrive tôt, plus la neige l’emporte sur la pluie.'
    : ks.includes('sec') && ks.some(k => k !== 'sec') ? 'Tout dépend de la trajectoire de la perturbation : si elle passe un peu plus loin, la journée reste sèche.'
    : ks.every(k => k === 'sec') ? 'Les versions hésitent sur la masse d’air : douce si le flux du sud-ouest tient, plus fraîche s’il tourne au nord.'
    : 'Les versions sont d’accord sur la pluie, moins sur sa quantité : tout dépend de la vigueur de la perturbation.';
  // notre prévision (celle de l'en-tête et de la phrase) : dans quel scénario tombe-t-elle ? (même type de temps, pluie dans la fourchette des versions du scénario)
  // la même règle d'arrondi que l'affichage : « 7 mm » ne se range jamais dans un scénario « 8 à 20 mm »
  const eau = d.rn + d.sn, ea = Math.round(eau), dedans = s => s.k === 'sec' ? eau < 1 || (s.P80 >= 1 && ea <= s.ra[1]) : eau >= 1 && ea >= (s.P20 < 1 ? 0 : s.ra[0]) && ea <= s.ra[1];
  // et le même type de temps (sec, pluie, neige, mêlée) : sans lui, « 5 mm de pluie, maxi 5° » se rangeait dans un scénario « pluie et neige mêlées, maxi 2° »
  // dont la fourchette de pluie était proche ; parmi les scénarios possibles, le plus proche en quantité et en températures
  const kN = eau < 1 ? 'sec' : (d.sn || 0) >= 1 && (d.rn || 0) < 1 ? 'neige' : (d.sn || 0) >= .5 ? 'mele' : 'pluie';
  const ecart = s => Math.abs(Math.log1p(s.P) - Math.log1p(eau)) + .15 * (Math.abs(s.hi - d.hi) + Math.abs(s.lo - d.lo));
  const In = S.filter(s => s.k === kN && dedans(s)), nous = In.length ? In.reduce((b, s) => ecart(s) < ecart(b) ? s : b, In[0]) : null;
  const Pm = S.map(s => s.P), entre = !nous && S.length > 1 && eau > Math.min(...Pm) && eau < Math.max(...Pm);
  return { S, V, N, kp, pourquoi, nous, entre, eau, oH, t0, i, fam: G.fam }; }
// scénarios d'un jour peu sûr, calculés quand le navigateur a un moment (c : lieu, ou null pour ne rien calculer) : undefined en attendant, null si indisponibles
const useSc = (c, d, i) => { const [R, setR] = useState(undefined);
  useEffect(() => { if (!c) { setR(undefined); return; } let ok = true; setR(undefined);
    const go = () => scLieuM(c.la, c.lo).then(G => { if (!ok) return; let r = null; try { r = G ? scenarios(G, d, i) : null; } catch { r = null; } setR(r); });
    const ri = window.requestIdleCallback, id = ri ? ri(go, { timeout: 2500 }) : setTimeout(go, 1200); return () => { ok = false; ri ? cancelIdleCallback(id) : clearTimeout(id); }; }, [c ? c.id : '', i]);
  return R; };
// un seul scénario (tous les types de temps des versions regroupés) alors que la fiabilité est moyenne ou basse : d'où vient le doute ?
// La fiabilité (ens.py) baisse avec l'écart de température entre les versions, la pluie incertaine, le désaccord entre les ensembles américain et
// européens et l'échéance ; les scénarios ne séparent que des types de temps (et une vraie coupure de 3° au moins). On dit donc :
// 1) l'écart de température quand la moitié centrale des versions (20e au 80e centile) s'étale sur 3° ou plus pour le mini ou le maxi ;
// 2) les versions d'un autre type de temps, trop peu nombreuses pour faire un scénario (moins de 15 %), dès 3 ;
// 3) sinon : avec les 133 versions, l'échéance et de petits écarts entre elles ; avec GEFS seul (secours), l'ensemble européen (51 versions, non affiché) qui hésite.
const scPourquoi1 = R => { const V = R.V, M = V.length, k = R.S[0].k, q = (f, p) => Math.round(scQ(V.map(f), p)) + 0, de = ([a, b]) => a === b ? `${fr(a)}°` : `de ${fr(a)} à ${fr(b)}°`;
  const hi = [q(v => v.hi, .2), q(v => v.hi, .8)], lo = [q(v => v.lo, .2), q(v => v.lo, .8)], P = [];
  if (Math.max(hi[1] - hi[0], lo[1] - lo[0]) >= 3) P.push(`l’incertitude porte sur la température : mini ${de(lo)}, maxi ${de(hi)} selon les versions`);
  const A = V.filter(v => k === 'sec' ? v.k !== 'sec' : v.k === 'sec');
  if (A.length >= 3) { const ne = A.filter(v => v.k === 'neige' || v.k === 'mele').length, pl = A.length - ne, peu = scMed(A.map(v => v.P)) < 5 ? 'un peu de ' : 'de la ';
    P.push(k === 'sec' ? `${A.length} versions sur ${M} donnent ${peu}${ne && !pl ? 'neige' : pl && !ne ? 'pluie' : 'pluie ou neige'}` : `${A.length} versions sur ${M} restent sèches`); }
  return P.length ? MAJ(P.join(' ; ')) + '.' : R.fam && R.fam.length > 1 ? 'Les versions s’accordent sur le type de temps : la note reste prudente à cause de l’échéance et de petits écarts entre elles.'
    : 'Les versions du modèle américain s’accordent : c’est l’ensemble européen (51 versions) qui hésite, sur une averse par exemple.'; };
// bouton à la place du bloc mini / maxi de l'en-tête (jours de fiabilité moyenne ou basse, au moins 2 scénarios) : « 2 scénarios › », couleur de la fiabilité
// Aperçu ?scen=bouton (demande de Raph du 17/12) : bouton « Scénarios › » sur TOUS les jours, pour voir ce que prévoit chaque modèle même quand c'est fiable :
// contour gris-bleu les jours fiables, couleur de la fiabilité sinon, et une petite pastille avec le nombre de scénarios quand il y en a plusieurs.
const SCB = QS.get('scen') !== '0';   // bouton « Scénarios » sur tous les jours (17/12) ; ?scen=0 : ancien affichage
// maquettes du bouton « Scénarios » plus discret (Raph, 17/12) : ?scb=1 à 4 ; sans paramètre, le bouton actuel
// choix de Raph (17/12) : variante 4 (petite pastille neutre, point de la couleur de la fiabilité) par défaut ; ?scb=0 : ancien bouton, ?scb=1..3 : autres maquettes
const SCBV = (q => q === '0' ? '' : /^[1-4]$/.test(q || '') ? ' scv' + q : ' scv4')(QS.get('scb'));
const ScBt = ({ d, c, i, n }) => { const [o, setO] = useState(false), inc = d.conf === 'Incertain', vus = useRef(null);
  // mesure (Raph, 17/12) : scenarios { action : ouvre | avis | detail | donnees | ferme, jour (0 = aujourd'hui), fiabilite, endroit }, une fois par feuille ouverte et par action
  const ev = a => { const V = vus.current; if (!V || V.has(a)) return; V.add(a); MESURE.ev('scenarios', { action: a, jour: i, fiabilite: !d.conf ? 'fiable' : inc ? 'incertain' : 'moyen', endroit: MQM.matches ? 'mobile' : 'ordi' }); };
  const ferme = () => { ev('ferme'); vus.current = null; setO(false); };
  const chev = html`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
  const ouvre = e => { e.stopPropagation(); e.preventDefault(); vus.current = new Set(); ev('ouvre'); setO(true); };
  return html`${SCB ? html`<button type="button" class=${'sc-bt sc-b2' + (!d.conf ? ' sc-btf' : inc ? ' sc-bti' : '') + SCBV} aria-label=${`Fiabilité ${!d.conf ? 'bonne' : inc ? 'incertaine' : 'moyenne'} : voir les scénarios et ce que prévoit chaque modèle pour le ${d.p.j} ${d.p.d}${n > 1 ? ` (${n} scénarios)` : ''}`} onClick=${ouvre}>Scénarios${n > 1 && html`<span class="sc-nb" aria-hidden="true">${n}</span>`}${chev}</button>`
    : html`<button type="button" class=${'sc-bt' + (inc ? ' sc-bti' : '')} aria-label=${`Fiabilité ${inc ? 'incertaine' : 'moyenne'} : voir les ${n} scénarios du ${d.p.j} ${d.p.d}`} onClick=${ouvre}>${n} scénarios${chev}</button>`}
    ${o && html`<span class="sc-fw" onClick=${e => e.stopPropagation()}>${SCV3 ? html`<${ScF3} d=${d} c=${c} i=${i} x=${ferme} ev=${ev}/>` : SCV2 ? html`<${ScF2} d=${d} c=${c} i=${i} x=${ferme} ev=${ev}/>` : html`<${ScF} d=${d} c=${c} i=${i} x=${ferme} ev=${ev}/>`}</span>`}`; };
function ScF({ d, c, i, x, ev }) {
  const [G, setG] = useState(undefined), [plus, setPlus0] = useState(false), setPlus = v => { if (v && ev) ev('donnees'); setPlus0(v); };
  useEffect(() => { let ok = true; scLieuM(c.la, c.lo).then(g => ok && setG(g || null)); return () => { ok = false; }; }, [c.id]);
  const R = G ? scenarios(G, d, i) : null, lab = n => { const s = R.S[n], a = R.S[0]; return n === 0 ? (R.S[1] && R.S[1].pc === a.pc ? 'Aussi probable' : SCB && R.S.length === 1 ? 'Toutes les versions' : 'Le plus probable') : a.pc === s.pc ? 'Aussi probable' : a.pc - s.pc <= 10 ? 'Presque aussi probable' : s.pc >= 25 ? 'Possible' : 'Moins probable'; };
  const titre = `${MAJ(d.p.j)} ${d.p.d} : ${R ? (R.S.length > 1 ? R.S.length + ' scénarios' : 'un seul scénario') : 'scénarios'}`;
  const np = R ? (R.eau < 1 ? 'temps sec' : d.sn >= 1 && d.sn >= d.rn ? `neige, ${cuN(d.sn)}${NB}cm` : `${cu(d.rn)}${NB}mm de pluie`) : '';
  const sous = f3Sous(d) || (!d.conf ? `Fiabilité bonne${d.fi != null ? ` · ${d.fi}${NB}%` : ''}${R && R.S.length === 1 ? ' : les modèles s’accordent sur le temps du jour' : ''}` : `Fiabilité ${FIA(d)[1].replace(/^moyen/, 'moyenne').replace(/^incertain/, 'incertaine')} : les prévisions ne sont pas toutes d’accord`);
  return html`<${FenD} t=${titre} sous=${sous} x=${x}>
    ${G === undefined ? html`<p class="sc-att">Chargement des versions…</p>` : !R ? html`<p class="sc-att">Scénarios indisponibles pour ce jour ou ce lieu.</p>` : html`
    <p class="sc-np">Notre prévision : <b>${np}</b>, maxi ${fr(d.hi)}°, mini ${fr(d.lo)}°${R.nous ? html` · <span>c’est le scénario « ${R.nous.t.toLowerCase()} »</span>${R.nous !== R.S[0] && html`<span class="sc-npe"> : c’est ce que voient nos modèles principaux, les plus précis, même si la plupart des versions des ensembles penchent pour « ${R.S[0].t.toLowerCase()} »</span>`}` : R.entre ? html` · <span class="sc-npe">entre les scénarios ci-dessous</span>` : ''}</p>
    <ul class="sc-l">${R.S.map((s, n) => html`<li class="sc-s" style=${`--sc:${s.col}`}><span class="sc-pc"><b>${s.pc}${NB}%</b><i style=${`width:${s.pc}%`}/></span>
      <${Ic} n=${s.ic} s=${40}/><span class="sc-tx"><small>${lab(n)}${s === R.nous ? html` · <em>notre prévision</em>` : ''}</small><b>${s.t}</b><span>${s.mm && html`${s.mm} · `}maxi ${s.hi}° · mini ${s.lo}°</span></span></li>`)}</ul>
    ${R.S.length === 1 && d.conf && html`<p class="sc-pq"><b>Un seul type de temps pour les ${R.V.length} versions</b>${scPourquoi1(R)}</p>`}
    ${R.pourquoi && html`<p class="sc-pq"><b>Ce qui fera pencher la balance</b>${R.pourquoi}</p>`}
    ${SCB && html`<${ScMod} R=${R} G=${G} d=${d}/>`}
    <button type="button" class="sc-plus" aria-expanded=${plus} onClick=${() => setPlus(!plus)}>${plus ? 'Masquer les données' : 'Voir les données'}<span aria-hidden="true">${plus ? '▴' : '▾'}</span></button>
    ${plus && html`<${ScD} R=${R} G=${G} d=${d}/>`}`}
  </${FenD}>`; }
// source des versions, en clair : « 133 versions des modèles américain (GEFS, NOAA, domaine public) et européens (IFS ENS et AIFS ENS. Source : ECMWF, CC BY 4.0, données modifiées) »
const scSrc = G => { const F = G.fam || [], g = F.find(f => f.id === 'gefs'), e = F.filter(f => f.id !== 'gefs');
  return !e.length ? `Scénarios : ensemble GEFS de la NOAA, ${G.M} versions du modèle américain (0,5°, domaine public)`
    : `Scénarios : ${G.M} versions des modèles ${g ? 'américain (GEFS, NOAA, domaine public) et ' : ''}${e.length > 1 ? 'européens' : 'européen'} (${e.map(f => f.nom).join(' et ')}. Source : ECMWF, CC BY 4.0, données modifiées), maille de 0,5°`; };
// « Ce que voit chaque modèle » (aperçu ?scen=bouton) : notre prévision, puis chaque modèle de notre mélange (previsions.json four.m : maxi, mini
// et pluie du jour au lieu, grandes villes seulement ; « — » quand le modèle n'a pas de valeur ce jour-là, AROME au-delà de son échéance par exemple),
// puis chaque ensemble (fourchette du 20e au 80e centile de ses versions, températures recalées comme pour les scénarios). Pas de vent : les modèles
// et les ensembles publiés pour le site ne le donnent pas jour par jour et modèle par modèle. Rien d'inventé.
function ScMod({ R, G, d }) {
  const fm = d.fm || [], q = (a, p) => Math.round(scQ(a, p)) + 0, rg = ([a, b]) => a === b ? `${fr(a)}°` : `${fr(a)} à ${fr(b)}°`;
  const M = fm.length ? SC_MOD.map(([k, n, sd]) => { const v = (fm.find(x => x[0] === k) || [])[1]; return { n, sd, v: v ? { lo: v[1], hi: v[0], p: v[2] } : null }; }) : [];
  const E = (G.fam || []).map(f => { const a = R.V.filter(v => v.m >= f.debut && v.m < f.debut + f.n); if (a.length < 3) return null; const P = a.map(v => v.P), lo = a.map(v => v.lo), hi = a.map(v => v.hi);
    return { n: f.id === 'gefs' ? 'GEFS' : f.nom, sd: `${f.id === 'gefs' ? 'NOAA' : 'ECMWF'}, ${a.length} versions`, e: { lo: [q(lo, .2), q(lo, .8)], hi: [q(hi, .2), q(hi, .8)], p: [scQ(P, .2), scQ(P, .8)], w: a.filter(v => v.P >= 1).length, sn: a.filter(v => v.k === 'neige' || v.k === 'mele').length, n: a.length } }; }).filter(Boolean);
  const nous = { lo: Math.round(d.lo), hi: Math.round(d.hi), p: d.rn, s: d.sn };
  const T = [nous.lo, nous.hi, ...M.filter(m => m.v).flatMap(m => [m.v.lo, m.v.hi]), ...E.flatMap(m => [m.e.lo[0], m.e.hi[1]])], t0 = Math.min(...T) - .5, t1 = Math.max(...T) + .5, X = v => (v - t0) / (t1 - t0) * 100;
  const pm = Math.max(5, nous.p, ...M.filter(m => m.v).map(m => m.v.p), ...E.map(m => m.e.p[1])), PW = v => Math.min(100, v / pm * 100);
  const pl = v => v >= .5 ? `${cu(v)}${NB}mm` : 'sec', ple = ([a, b]) => b < 1 ? 'sec' : a < 1 ? `jusqu’à ${Math.max(1, Math.round(b))}${NB}mm` : Math.round(a) === Math.round(b) ? `${Math.round(a)}${NB}mm` : `${Math.round(a)} à ${Math.round(b)}${NB}mm`;
  const barre = (a, b) => html`<span class="scm-b"><i style=${`left:${X(a)}%;width:${Math.max(1.5, X(b) - X(a))}%`}/></span>`;
  // la phrase sous le tableau reprend les valeurs du tableau (pas la fourchette de l'en-tête, qui mélange d'autres choses et ne collait pas aux lignes)
  const Mv = M.filter(m => m.v), hx = Mv.map(m => m.v.hi), px = Mv.map(m => m.v.p), eH = Mv.length > 1 && Math.max(...hx) - Math.min(...hx) >= 3, eP = Mv.length > 1 && Math.max(...px) >= 2 && scDiffP(Math.min(...px), Math.max(...px));
  const pr = v => v < .5 ? '0' : cu(v), trou = M.some(m => !m.v);
  return html`<div class="scm">
    <h3>Ce que voit chaque modèle</h3>
    <p class="sc-n">${fm.length ? 'Mini, maxi et pluie du jour selon chaque modèle de notre prévision, puis selon les ensembles (fourchette de la majorité de leurs versions).' : 'Le détail modèle par modèle existe pour les grandes villes ; ici, la fourchette de la majorité des versions de chaque ensemble.'}</p>
    <div class="scm-r scm-h"><span>Modèle</span><span class="scm-v">Mini</span><span/><span class="scm-v">Maxi</span><span class="scm-p">Pluie</span></div>
    <div class="scm-r scm-nous"><span class="scm-n"><b>Notre prévision</b><small>Embellie</small></span><span class="scm-v">${fr(nous.lo)}°</span>${barre(nous.lo, nous.hi)}<span class="scm-v">${fr(nous.hi)}°</span>
      <span class="scm-p"><em><i style=${`width:${PW(nous.p)}%`}/></em>${nous.s >= 1 && nous.s >= nous.p ? `${cuN(nous.s)}${NB}cm de neige` : pl(nous.p)}</span></div>
    ${Mv.map(m => html`<div class=${'scm-r' + (m.v ? '' : ' scm-0')}><span class="scm-n"><b>${m.n}</b><small>${m.sd}</small></span>
      ${m.v ? html`<span class="scm-v">${fr(m.v.lo)}°</span>${barre(m.v.lo, m.v.hi)}<span class="scm-v">${fr(m.v.hi)}°</span><span class="scm-p"><em><i style=${`width:${PW(m.v.p)}%`}/></em>${pl(m.v.p)}</span>`
        : html`<span class="scm-v">—</span><span class="scm-b"/><span class="scm-v">—</span><span class="scm-p">—</span>`}</div>`)}
    ${E.map(m => html`<div class="scm-r scm-e"><span class="scm-n"><b>${m.n}</b><small>${m.sd}</small></span><span class="scm-v">${rg(m.e.lo)}</span>${barre(m.e.lo[0], m.e.hi[1])}<span class="scm-v">${rg(m.e.hi)}</span>
      <span class="scm-p"><em><i style=${`width:${PW(m.e.p[1])}%`}/></em>${ple(m.e.p)}<small>${m.e.sn ? `précipitations pour ${m.e.w} sur ${m.e.n}, dont neige pour ${Math.min(m.e.sn, m.e.w)}` : `pluie pour ${m.e.w} sur ${m.e.n}`}</small></span></div>`)}
    ${trou && Mv.length > 0 && html`<p class="scm-note">${M.filter(m => !m.v).map(m => m.n).join(", ")} : pas de valeur pour ce jour (les modèles les plus fins, comme AROME, ne voient pas aussi loin).</p>`}
    ${Mv.length > 1 && html`<p class="sc-pq"><b>${eH && eP ? 'Des écarts sur le maxi et la pluie' : eH ? 'Un écart sur le maxi' : eP ? 'Un écart sur la pluie' : 'Des modèles proches les uns des autres'}</b>Selon les modèles : maxi de ${fr(Math.min(...hx))} à ${fr(Math.max(...hx))}°, pluie ${Math.max(...px) < .5 ? 'nulle' : `de ${pr(Math.min(...px))} à ${pr(Math.max(...px))}${NB}mm`}.</p>`}
  </div>`; }
// partie détaillée : panache des températures, pluie au fil de la journée (par scénario) ou total version par version, chiffres, accord des modèles
function ScD({ R, G, d }) { const [vp, setVp] = useState('jour');
  const col = m => { const s = R.S.find(s => s.M.has(m)); return s ? s.col : '#9AA6B8'; };
  const W = 520, H = 170, pl = 30, pr = 8, pt = 10, pb = 22, a = R.t0 - 864e5, b = R.t0 + 2 * 864e5, E = G.T.map((t, e) => t >= a && t <= b ? e : -1).filter(e => e >= 0);
  const L = Array.from({ length: G.M }, (_, m) => { const t = G.t2(m); return E.map(e => [G.T[e], t[e] + R.oH]); });
  const all = L.flat().map(p => p[1]).filter(isFinite), y0 = Math.floor(Math.min(...all)) - 1, y1 = Math.ceil(Math.max(...all)) + 1;
  const X = t => pl + (t - a) / (b - a) * (W - pl - pr), Y = v => pt + (y1 - v) / (y1 - y0) * (H - pt - pb), pas = y1 - y0 > 12 ? 5 : 2;
  const P = [...R.V].sort((u, v) => u.P - v.P), pm = Math.max(5, ...P.map(v => v.P)), bw = (W - pl - pr) / P.length, H2 = 130;
  // pluie au fil de la journée : une barre par scénario et par tranche de 6 h (valeur typique), trait = moitié centrale de ses versions
  const nT = R.kp.length, H3 = 170, b3 = 34, gw = (W - pl - pr) / nT, S2 = R.S.filter(s => s.k !== 'sec' || s.P >= .5), nb = Math.max(1, S2.length), bw3 = Math.min(26, (gw - 14) / nb);
  const qv = (s, j, q) => scQ(s.a.map(v => v.q[j]), q), m3 = Math.max(2, ...S2.flatMap(s => R.kp.map((_, j) => qv(s, j, .75)))), Y3 = v => H3 - b3 - v / m3 * (H3 - b3 - 14);
  const f4 = d.f4, fx = f4 ? [Math.round(d.hi + f4[0]), Math.round(d.hi + f4[1])] : null, rn = f4 && f4[4] >= .5 ? [d.rn * f4[5] / f4[4], d.rn * f4[6] / f4[4]] : null, rr = rn && [rn[0] < 1 ? '0' : cu(rn[0]), cu(rn[1])];
  return html`<div class="sc-d">
    <h3>Température, version par version</h3><p class="sc-n">Chaque ligne est l’une des ${G.M} versions ${G.fam.length > 1 ? 'des modèles américain et européens' : 'du modèle américain'}, colorée selon son scénario. La bande claire est le jour choisi.</p>
    <svg class="sc-g" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Panache des températures">
      <rect x=${X(R.t0)} y=${pt} width=${X(R.t0 + 864e5) - X(R.t0)} height=${H - pt - pb} fill="#F2F5FA"/>
      ${Array.from({ length: Math.floor((y1 - y0) / pas) + 1 }, (_, k) => Math.ceil(y0 / pas) * pas + k * pas).filter(v => v <= y1).map(v => html`<g><line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#E4E9F1"/><text x=${pl - 5} y=${Y(v) + 4} text-anchor="end" class="sc-ax">${v}°</text></g>`)}
      ${L.map((p, m) => html`<polyline fill="none" stroke=${col(m)} stroke-width="1.4" stroke-opacity=".75" points=${p.filter(q => isFinite(q[1])).map(q => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ')}/>`)}
      ${[a, R.t0, R.t0 + 864e5].map((t, k) => html`<text x=${X(t + 432e5)} y=${H - 6} text-anchor="middle" class=${'sc-ax' + (k === 1 ? ' sc-axj' : '')}>${k === 0 ? 'la veille' : k === 1 ? court(d.p) : 'le lendemain'}</text>`)}
    </svg>
    <div class="sc-ong"><h3>Pluie</h3><span role="tablist"><button type="button" role="tab" aria-selected=${vp === 'jour'} onClick=${() => setVp('jour')}>Au fil de la journée</button><button type="button" role="tab" aria-selected=${vp === 'tot'} onClick=${() => setVp('tot')}>Total par version</button></span></div>
    ${vp === 'jour' ? html`<p class="sc-n">Pour chaque scénario, la pluie typique de chaque tranche de 6 h ; le trait va de la moins arrosée à la plus arrosée de la moitié centrale de ses versions.</p>
    ${S2.length ? html`<svg class="sc-g" viewBox=${`0 0 ${W} ${H3}`} role="img" aria-label="Pluie de chaque scénario au fil de la journée">
      ${[0, m3 / 2, m3].map(v => html`<g><line x1=${pl} x2=${W - pr} y1=${Y3(v)} y2=${Y3(v)} stroke="#E4E9F1"/><text x=${pl - 5} y=${Y3(v) + 4} text-anchor="end" class="sc-ax">${cu(v)}</text></g>`)}
      ${R.kp.map((_, j) => html`<g>${S2.map((s, k) => { const x0 = pl + j * gw + (gw - nb * bw3 - (nb - 1) * 4) / 2 + k * (bw3 + 4), v = s.qm[j], lo = qv(s, j, .25), hi = qv(s, j, .75);
          return html`<g><rect x=${x0} y=${Y3(v)} width=${bw3} height=${Math.max(v > .05 ? 1.5 : 0, Y3(0) - Y3(v))} rx="2" fill=${s.col}/>${hi - lo > .2 && html`<line x1=${x0 + bw3 / 2} x2=${x0 + bw3 / 2} y1=${Y3(lo)} y2=${Y3(hi)} stroke="#13224A" stroke-width="1.5" stroke-opacity=".55"/>`}${v >= .95 && html`<text x=${x0 + bw3 / 2} y=${Y3(Math.max(v, hi)) - 4} text-anchor="middle" class="sc-ax sc-axv">${Math.round(v)}</text>`}</g>`; })}
        <text x=${pl + j * gw + gw / 2} y=${H3 - b3 + 15} text-anchor="middle" class="sc-ax sc-axj">${R.N[j].n}</text><text x=${pl + j * gw + gw / 2} y=${H3 - b3 + 28} text-anchor="middle" class="sc-ax">${R.N[j].h}</text></g>`)}
      <text x=${W - pr} y=${10} text-anchor="end" class="sc-ax">mm</text>
    </svg>
    <ul class="sc-lg">${S2.map(s => html`<li><i style=${`background:${s.col}`}/>${s.t} · ${s.pc}${NB}%</li>`)}</ul>` : html`<p class="sc-n">Aucun scénario ne donne de pluie ce jour-là.</p>`}`
    : html`<p class="sc-n">Une barre par version, de la plus sèche à la plus arrosée, colorée selon son scénario ; en violet, la part tombée en neige.</p>
    <svg class="sc-g" viewBox=${`0 0 ${W} ${H2}`} role="img" aria-label="Pluie de chaque version">
      ${[0, Math.round(pm / 2), Math.round(pm)].map(v => html`<g><line x1=${pl} x2=${W - pr} y1=${H2 - 18 - v / pm * (H2 - 28)} y2=${H2 - 18 - v / pm * (H2 - 28)} stroke="#E4E9F1"/><text x=${pl - 5} y=${H2 - 14 - v / pm * (H2 - 28)} text-anchor="end" class="sc-ax">${v}</text></g>`)}
      ${P.map((v, k) => { const h = v.P / pm * (H2 - 28), hs = v.S / pm * (H2 - 28), g = bw > 6 ? 2 : .5, x0 = pl + k * bw + g / 2; return html`<g><rect x=${x0} y=${H2 - 18 - h} width=${bw - g} height=${Math.max(1, h)} fill=${col(v.m)} rx=${bw > 6 ? 1.5 : 0}/>${hs > .5 && html`<rect x=${x0} y=${H2 - 18 - hs} width=${bw - g} height=${hs} fill="#7A5AE0" opacity=".85"/>`}</g>`; })}
      <text x=${W - pr} y=${H2 - 4} text-anchor="end" class="sc-ax">mm</text>
    </svg>`}
    <h3>Les scénarios en chiffres</h3>
    <table class="sc-t"><thead><tr><th>Scénario</th><th>Versions</th><th>Pluie</th><th>Maxi</th><th>Mini</th></tr></thead>
      <tbody>${R.S.map(s => html`<tr><td><i style=${`background:${s.col}`}/>${s.t}</td><td>${s.n} sur ${G.M}</td><td>${s.mm || 'sec'}${s.Sn >= 1 ? html`<br/><small>dont ${Math.round(s.Sn)} en neige</small>` : ''}</td><td>${s.hi}°</td><td>${s.lo}°</td></tr>`)}</tbody></table>
    ${!SCB && html`<h3>Ce que disent les modèles</h3>`}
    ${!SCB && (fx || rr ? html`<p class="sc-n">Les modèles de notre prévision donnent ${fx ? html`un maxi de <b>${fx[0]} à ${fx[1]}°</b>` : ''}${fx && rr ? ' et ' : ''}${rr ? html`<b>${rr[0]} à ${rr[1]}${NB}mm</b> de pluie` : ''}.</p>` : html`<p class="sc-n">Les modèles de notre prévision sont proches les uns des autres pour ce jour.</p>`)}
    ${!SCB && (d.fm || []).length > 0 && html`<ul class="sc-m">${SC_MOD.filter(([k]) => d.fm.some(x => x[0] === k)).map(([k, n, sd]) => { const v = d.fm.find(x => x[0] === k)[1], r = v[2]; return html`<li><b>${n}</b><small>${sd}</small><span>${r == null ? '' : r >= .5 ? cu(r) + NB + 'mm · ' : 'sec · '}maxi ${v[0]}° · mini ${v[1]}°</span></li>`; })}</ul>`}
    <p class="sc-src">${scSrc(G)}, run du ${paris(G.run).d} ${paris(G.run).m} à ${paris(G.run).h}${NB}h. Températures recalées sur notre prévision.</p>
  </div>`; }
// ---------- fenêtre « Scénarios » v2 (aperçu ?scen=v2, décision de Raph du 17/12) ----------
// D'abord ce qui fait VRAIMENT notre prévision ce jour-là, d'après d/m/<dép>.json (collecte.par_modele_json, lu seulement à l'ouverture) :
//  - jour « heure par heure » (AROME couvre au moins 18 h) : AROME, ARPEGE, ICON, leurs heures de pluie (4 moments), une phrase qui explique notre chiffre,
//    les chances de pluie de l'ensemble AROME (PE-AROME, d/pearome.json), et la fiabilité d'après l'accord de ces modèles (fiab_aro.py + PE-AROME) ;
//  - jour du mélange des jours : les modèles de ce mélange (IFS, ARPEGE, ICON, GFS, là où ils existent) ;
//  - quand la médiane GEFS entre dans le mélange (au-delà de J+4) : les scénarios des ensembles redeviennent le bloc principal.
// Avant cela, les ensembles mondiaux (133 versions) restent dans un repli fermé « Deuxième avis », présentés comme un autre avis.
const SCV2 = QS.get('scen') !== 'v1';   // fenêtre Scénarios v2 pour tous (17/12) ; ?scen=v1 : ancienne fenêtre
const S2N = { aro: ['AROME', 'Météo-France, maille de 1,3 km'], arp: ['ARPEGE', 'Météo-France'], icon: ['ICON', 'Service météo allemand'], ch2: ['ICON-CH2', 'Service météo suisse, 2 km'], ifs: ['IFS', 'Centre européen (ECMWF)'], gfs: ['GFS', 'NOAA, américain'], ens: ['Ensemble GEFS', 'NOAA, valeur médiane de ses versions'] };
const S2MOM = ['Nuit', 'Matin', 'Après-midi', 'Soir'], S2MOML = ['la nuit', 'le matin', 'l’après-midi', 'le soir'], S2PF = 20;   // S2PF : poids de la pluie à pile ou face (fiab_aro.K['pf'])
const S2C = {}, s2Dep = dep => S2C[dep] || (S2C[dep] = fetch((window.DATA_BASE || '') + `d/m/${dep}.json?v=${String(D.collecte || D.run).replace(/\D/g, '')}`).then(r => r.ok ? r.json() : null)
  .then(o => o && o.v === 1 && o.run === D.run && (!D.jours || o.jrun === D.jours.run) ? o : null).catch(() => null));
// ligne du lieu dans le fichier de son département (même rang que dans c/<dép>.webp) ; grande ville : sa commune
const s2Lieu = async c => { let dep = null, row = null;
  if (c.com) { dep = c.com.dep; const f = await cherche(c.com.id, dep); row = f ? f.row : null; }
  else { const L = await indexC(), o = L.find(o => o.k === 'c' && o.s === slug(c.n) && o.dep === DEP(c)); if (o) { dep = o.dep; row = o.row; } }
  if (dep == null || row == null) return null; const M = await s2Dep(dep); return M ? { M, row, dep } : null; };
// ce que voit chaque modèle le jour D (AAAA-MM-JJ) : { mode, nh, w (poids maxi, mini, pluie de la médiane GEFS, 0 = n'entre pas), mods, fi, k1 }
const s2Jour = (L, D) => { if (!L) return null; const { M, row } = L, j = M.jours.indexOf(D); if (j < 0) return null; const [ut, up] = M.u;
  const mods = M.mods[j].map((k, m) => { const X = M.x[j][m], g = f => X[f] && X[f].length ? X[f][row] : null, det = X[3] && X[3].length;
    const mo = det ? [2, 3, 4, 5].map(f => g(f) == null ? null : g(f) / up) : null, r = det ? (mo.every(v => v == null) ? null : mo.reduce((a, v) => a + (v || 0), 0)) : g(2) == null ? null : g(2) / up;
    // neige du modèle (collecte.ne_json, depuis le 18/12) : par moment les jours détaillés, du jour sinon ; « voit la neige » dès 1 cm dans la
    // journée, comme la fiabilité (fiab_v3) : sinon rien n'est montré (quelques millimètres de neige dans la pluie ne changent rien au tableau)
    const N = M.ne && M.ne[j] && M.ne[j][m], nv = N ? N.map(L => L && L[row] != null ? L[row] / up : 0) : null, cm = nv ? nv.reduce((a, v) => a + v, 0) : 0;
    return { k, dx: g(0) == null ? null : g(0) / ut, dn: g(1) == null ? null : g(1) / ut, mo, r, g: X[6] ? g(6) : null, cm: cm >= 1 ? cm : 0, ne: cm >= 1 && det && nv.length === 4 ? nv : null }; }).filter(m => m.dx != null && m.r != null);
  const F = M.fi[j]; return { mode: M.mode[j], nh: M.nh[j], w: M.ens[j] || [0, 0, 0], mods, fi: F ? F[0][row] : null, k1: F ? F[1][row] : null, c2: M.c2 ? M.c2[row] : null }; };
// ---------- fiabilité v3 (aperçu ?fiab=v3, critique de Raph du 17/12) ----------
// Fondée sur l'impact : écarts entre les modèles qui font notre prévision (J+1, J+2 : AROME, ARPEGE, ICON ; J+3, J+4 : IFS, ARPEGE, ICON, GFS) ou entre
// les versions des ensembles (au-delà), comptés en catégories ressenties (sec, quelques gouttes, faible, modérée, forte), en degrés, en cm de neige,
// en rafales, avec une tolérance de 2 h sur l'heure de la pluie (fiab_v3.py, collecte.fiab3_json). Trois mots (fiable, moyenne, incertaine) et UNE raison,
// sans pourcentage : sur les jours archivés, aucun taux « juste X fois sur 10 » n'est encore assez sûr (outils/fiab_v3_cale.py, relancé chaque semaine).
// Lue dans le même fichier que la fenêtre Scénarios (d/m/<dép>.json) ; posée sur les jours (d.f3, d.conf), si bien que la liste des jours, son bouton
// Scénarios et la fenêtre montrent toujours la même chose. Sans ?fiab=v3 : rien ne change.
const FIAB3 = QS.get('fiab') !== 'v2', F3N = ['fiable', 'moyenne', 'incertaine'], F3C = ['#2FA866', '#E9A21C', '#D9653B'], F3CONF = ['', 'Assez incertain', 'Incertain'], F3L = {};
const f3Charge = (c, S) => !FIAB3 ? Promise.resolve(false) : (F3L[c.id] || (F3L[c.id] = s2Lieu(c).catch(() => null))).then(L => { if (!L || !L.M.f3 || !L.M.f3t) return false; const { M, row } = L; let n = 0;
  [...S.week, ...(S.jx || [])].forEach((d, i) => { if (d.f3) return; const j = (M.f3j || M.jours).indexOf(isoP(s2T0(i) + 432e5)), f = j >= 0 ? M.f3[j] : null, v = f ? f[0][row] : null;
    if (v == null || f[1][row] == null) { if (i >= 7 && d.fi != null) { d.conf = ''; d.fi = null; n++; } return; }   // jour sans fiabilité v3 : pas d'ancien pourcentage à côté des nouveaux mots
    d.f3 = { n: v, r: f3Accorde(M.f3t[f[1][row]], s2Jour(L, isoP(s2T0(i) + 432e5)), d, f[2]), s: f[2] }; d.conf = F3CONF[v]; d.fi = null; n++; }); return n > 0; }).catch(() => false);
// fourchette de pluie de la raison (« seule la quantité varie un peu (0,9 à 2,3 mm) ») reprise des totaux des modèles que montre le tableau de la fenêtre
// Scénarios : le calcul (fiab_v3.py) part des pluies brutes, le tableau de leurs moments arrondis, et peut compter un modèle que le tableau n'a pas
// (ARPEGE au bout de sa portée) ; écrire deux chiffres différents au même endroit ne se justifie pas (vérification du 17/12)
// Jour heure par heure qu'AROME ne couvre pas en entier (J.nh < 24) : la phrase des modèles ne vaut que pour ses heures ; elle commence donc par « Jusqu'à 19 h, »
// (avant : « Fiable : … seule la quantité varie (3 à 9,7 mm) » à côté de nos 21 mm, dont 15 le soir, audit du 18/12). La collecte compare aussi la fin de
// journée (fiab_v3.pire) : quand elle décide, sa phrase commence déjà par « Après 19 h, ».
// Au-delà de J+4 (ensembles), la fourchette de température vient de la collecte en écart (« maxi à ±4° près ») : écrite ici autour du maxi ou du mini
// que montre le jour (« maxi entre 1 et 9° »), si bien que les deux chiffres ne contredisent jamais le tableau (fiab_v3._phrase_ens, critique du 18/12).
const f3Temp = (t, d) => !t || !d ? t : t.replace(/(maxi|mini) à ±(\d+)° près/, (a, k, h) => { const x = k === 'maxi' ? d.hi : d.lo, v = typeof x === 'number' ? Math.round(x) : NaN; return Number.isFinite(v) ? `${k} entre ${fr(v - +h)} et ${fr(v + +h)}°` : a; });
// Jours des ensembles (s = 'e') : la fourchette de pluie est celle des scénarios ; la remplacer par les totaux d'IFS et de GFS donnait
// « pluie pour presque tous les scénarios ; seule la quantité varie (0,2 à 0,3 mm) » ou « un peu de pluie possible (0 à 0,1 mm) » (audit du 18/12)
const f3Accorde = (t, J, d, s) => { t = f3Temp(t, d); if (!t || !J || s === 'e') return t; const L = J.mods.filter(m => m.k !== 'ens' && m.r != null);
  const pre = s => J.mode === 'h' && J.nh < 24 && !/^Après /.test(s) ? `Jusqu’à ${J.nh}${NB}h, ${s.charAt(0).toLowerCase()}${s.slice(1)}` : s;
  if (L.length < 2) return pre(t);
  const x = Math.min(...L.map(m => m.r)), y = Math.max(...L.map(m => m.r));
  return pre(t.replace(/\((\d+(?:,\d+)?) à (\d+(?:,\d+)?)(\s|\u00a0)mm\)/, (a, u, v, sp) => s2mm(x) === s2mm(y) ? a : `(${s2mm(x)} à ${s2mm(y)}${sp}mm)`)); };
// sous-titre de la fenêtre Scénarios : « Fiable : pluie le soir pour tous les modèles… », « Fiabilité moyenne : les modèles hésitent entre 2,5 et 16 mm. »
const f3Sous = d => d.f3 ? `${['Fiable', 'Fiabilité moyenne', 'Incertaine'][d.f3.n]} : ${d.f3.r.charAt(0).toLowerCase() + d.f3.r.slice(1)}` : null;
// début du jour i (minuit, heure de Paris), comme scenarios()
const s2T0 = i => Date.parse(isoP(ms(0) + (i + 1) * 864e5) + 'T00:00:00Z') - (paris(Date.parse(isoP(ms(0) + (i + 1) * 864e5) + 'T12:00:00Z')).h - 12) * 36e5;
// notre prévision par moment (pluie des heures ou des pas du jour, rangés selon leur milieu)
const s2Nous = d => { const g = d.v, q = [0, 0, 0, 0]; if (!g || !g.r) return null; g.r.forEach((r, k) => { const dt = g.dt ? g.dt[k] || 1 : 1, m = Math.min(3, Math.max(0, Math.floor((g.hr[k] + dt / 2 - .5) / 6))); q[m] += r || 0; }); return q; };
// chances de pluie PE-AROME par moment : la plus forte des deux fenêtres de 3 h du moment (probabilité d'au moins 1 mm en 3 h)
const s2Pea = (c, i) => { const t0 = s2T0(i), q = [0, 1, 2, 3].map(m => { const a = peaP(c, t0 + (6 * m + 1) * 36e5), b = peaP(c, t0 + (6 * m + 4) * 36e5); return a == null || b == null ? null : Math.max(a, b); }); return q.some(v => v == null) ? null : q; };
// fiabilité nouvelle (%) : note des trois modèles (collecte) + PE-AROME (probabilité de pluie du jour, ici la plus forte des fenêtres de 3 h)
const s2Fi = (J, pe) => { if (!J || J.fi == null) return null; const pm = (J.k1 || 0) / 3; let f = J.fi;
  if (pe) { const p = (pm + Math.max(...pe) / 100) / 2; f += S2PF * 4 * (pm * (1 - pm) - p * (1 - p)); } return Math.round(cl(f, 15, 97)); };
const s2Conf = f => f == null ? null : f < 50 ? 'incertaine' : f < 75 ? 'moyenne' : 'bonne';
const s2mm = v => v == null ? '—' : v < .05 ? '0' : v < 10 ? fr(Math.round(v * 10) / 10) : String(Math.round(v));
const s2Liste = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];
const s2Noms = L => s2Liste(L.map(m => S2N[m.k][0]));
// phrase qui explique notre chiffre quand les modèles divergent (calculée, rien d'écrit à la main)
function s2Phrase(J, d, nous) {
  // Réécrite le 17/12 (remarque de Raph : « soit 15 mm, la valeur du milieu » alors que les modèles donnaient 16 à 24 mm) : la phrase ne décrit plus
  // la recette, elle constate ce que montre le tableau. Chaque chiffre cité est celui d'une ligne du tableau ; chaque mot (« entre », « moins que »,
  // « ne retient pas ») est vérifié sur ces chiffres avant d'être écrit.
  const L = J.mods.filter(m => m.k !== 'ens'), E = J.mods.find(m => m.k === 'ens'), n = L.length, eau = d.R || 0, P = [];
  const Sn = L.filter(m => m.cm >= 1), pr = d.sn > 0 || Sn.length > 0;   // modèles qui voient de la neige (au moins 1 cm dans la journée, comme le tableau)
  const pl = pr ? 'des précipitations' : 'de la pluie', la = pr ? 'les précipitations' : 'la pluie', nom = m => S2N[m.k][0];
  const W = L.filter(m => m.r >= .3), S = L.filter(m => m.r < .3), tous = `Les ${['', 'un', 'deux', 'trois', 'quatre', 'cinq'][n] || n} modèles`;
  const mm = v => s2mm(v) + NB + 'mm', fourch = a => { const x = Math.min(...a.map(m => m.r)), y = Math.max(...a.map(m => m.r)); return s2mm(x) === s2mm(y) ? mm(x) : `${s2mm(x)} à ${mm(y)}`; };
  const det = L.every(m => m.mo) && nous;
  if (!W.length) P.push(`${tous} voient un temps sec${L.some(m => m.r >= .1) ? ' ou presque' : ''}.`);
  else if (det) {
    // moments où la pluie est vue par tous, par la plupart, par un seul ; et ce qu'en garde notre prévision (sa propre ligne du tableau)
    const vu = q => L.filter(m => (m.mo[q] || 0) >= .2), Tq = [0, 1, 2, 3].filter(q => vu(q).length === n), Mq = [0, 1, 2, 3].filter(q => vu(q).length > n / 2 && vu(q).length < n);
    if (Tq.length) P.push(`${tous} voient ${la} ${s2Liste(Tq.map(q => S2MOML[q]))}${Mq.length ? `, la plupart aussi ${s2Liste(Mq.map(q => S2MOML[q]))}` : ''}.`);
    else if (Mq.length) P.push(`La plupart des modèles voient ${la} ${s2Liste(Mq.map(q => S2MOML[q]))}.`);
    else P.push(`${MAJ(s2Liste(W.map(nom)))} ${W.length > 1 ? 'voient' : 'voit'} ${pl}, mais pas aux mêmes moments.`);
    // moments vus par une minorité, regroupés par modèle (« ICON en voit aussi l'après-midi (0,8 mm) et le soir (0,4 mm) »)
    const Q = [0, 1, 2, 3].filter(q => vu(q).length && vu(q).length <= n / 2 && (Tq.length || Mq.length)), G = {};
    Q.forEach(q => { const c = vu(q).map(m => m.k).join('+'); (G[c] = G[c] || []).push(q); });
    Object.entries(G).forEach(([c, qs]) => { const V_ = vu(qs[0]), g = qs.reduce((a, q) => a + (nous[q] || 0), 0);
      const moy = q => V_.reduce((a, m) => a + m.mo[q], 0) / V_.length;
      P.push(`${s2Liste(V_.map(nom))} en ${V_.length > 1 ? 'voient' : 'voit'} aussi ${s2Liste(qs.map(q => `${S2MOML[q]} (${mm(moy(q))})`))} : ${g < .1 ? `notre prévision ne ${qs.length > 1 ? 'les' : 'le'} retient pas` : `notre prévision en garde ${mm(g)}`}.`); });
  } else if (W.length === n) P.push(`${tous} voient ${pl} (${fourch(L)}).`);
  else if (W.length > n / 2) P.push(`${MAJ(s2Liste(W.map(nom)))} ${W.length > 1 ? 'voient' : 'voit'} ${pl} (${fourch(W)}), ${s2Liste(S.map(nom))} ${S.length > 1 ? 'restent' : 'reste'} au sec.`);
  else P.push(`Seul${W.length > 1 ? 's' : ''} ${s2Liste(W.map(nom))} ${W.length > 1 ? 'voient' : 'voit'} ${pl} (${fourch(W)}).`);
  // neige : qui la voit, quand et combien (mêmes chiffres que les cases lavande du tableau), et ce qu'en garde notre prévision (critique du 18/12 :
  // « les cinq modèles voient la pluie » un jour noté incertain pour « pluie ou neige selon les modèles » ; le tableau ne montrait pas la neige)
  if (Sn.length) { const cx = Math.max(...Sn.map(m => m.cm)), mq = Sn.every(m => m.ne) ? s2MomN([0, 1, 2, 3].map(q => Sn.reduce((a, m) => a + m.ne[q], 0))) : [];
    const Rp = L.filter(m => m.cm < 1 && m.r >= .3), autres = Sn.length < n && Sn.length + Rp.length === n ? ', les autres de la pluie' : Rp.length ? `, ${s2Liste(Rp.map(nom))} de la pluie` : '';
    const nt = eau < .3 ? '' : d.sn >= .5 ? ` : notre prévision en garde ${cuN(d.sn)}${NB}cm` : ' : notre prévision reste en pluie';
    P.push(`${MAJ(s2Liste(Sn.map(nom)))} ${Sn.length > 1 ? 'voient' : 'voit'} de la neige${mq.length >= 3 ? ' toute la journée' : mq.length ? ' ' + s2Liste(mq.map(q => S2MOML[q])) : ''} (${Sn.length > 1 ? 'jusqu’à ' : ''}${s2cm(cx)})${autres}${nt}.`); }
  // la quantité : notre chiffre situé par rapport à ceux des modèles, sans affirmer de recette
  // jour heure par heure que les modèles ne couvrent pas en entier (AROME s'arrête dans la journée) : leurs totaux ne valent que pour les nh premières
  // heures ; on compare à notre prévision sur ces mêmes heures et on donne le total à part (avant : « 21 mm, plus que chacun des modèles » à côté
  // d'un AROME à 3 mm qui ne couvrait que le début de la journée)
  const part = J.mode === 'h' && J.nh < 24 && d.v && d.v.r;
  const eauJ = part ? d.v.r.reduce((a, r, k) => a + (d.v.hr[k] < J.nh ? r || 0 : 0), 0) : eau;
  if (part && (W.length || eau >= .3)) {
    const x = Math.min(...L.map(m => m.r)), y = Math.max(...L.map(m => m.r)), af = v => +s2mm(v).replace(',', '.');
    const pos = eauJ < .3 ? '' : af(eauJ) < af(x) ? ', moins que chacun' : af(eauJ) > af(y) ? ', plus que chacun' : n > 1 && af(x) !== af(y) ? ', entre les modèles' : '';
    P.push(`Les modèles ne couvrent que jusqu’à ${J.nh}${NB}h : sur ces heures, notre prévision donne ${eauJ < .3 ? 'un temps sec' : mm(eauJ)}${pos} ; sur toute la journée, ${eau < .3 ? 'un temps sec' : mm(eau)}.`); }
  else if (W.length || eau >= .3) {
    // tolérance : les chiffres affichés sont arrondis (0,1 mm sous 2 mm, puis 0,5 mm, puis 1 mm) ; « plus » ou « moins que chacun » seulement si ça se voit
    const x = Math.min(...L.map(m => m.r)), y = Math.max(...L.map(m => m.r)), tol = v => Math.max(.15, .08 * v), lab = eau < .3 ? 'temps sec' : mm(eau);
    const af = v => +s2mm(v).replace(',', '.'), E_ = af(eau), X_ = af(x), Y_ = af(y);   // comparaisons sur les chiffres affichés
    const pos = eau < .3 ? (W.length > n / 2 ? 'malgré la plupart des modèles' : '') : E_ < X_ ? (eau < x - tol(x) ? 'moins que chacun des modèles' : 'un peu moins que chacun des modèles')
      : E_ > Y_ ? (eau > y + tol(y) ? 'plus que chacun des modèles' : 'un peu plus que chacun des modèles') : n > 1 && X_ !== Y_ ? 'entre les modèles' : '';
    if (E && J.w[2] > 0) { const md = [...L.map(m => m.r)].sort((a, b) => a - b), mi = md.length % 2 ? md[(md.length - 1) / 2] : (md[md.length / 2 - 1] + md[md.length / 2]) / 2;
      const entre = Math.min(mi, E.r) - tol(Math.min(mi, E.r)) <= eau && eau <= Math.max(mi, E.r) + tol(Math.max(mi, E.r)) && Math.abs(mi - E.r) > tol(Math.max(mi, E.r));
      P.push(`L’ensemble GEFS, qui compte beaucoup pour la pluie à cette échéance, donne ${E.r < .3 ? 'un temps sec' : mm(E.r)} : ${eau < .3 ? 'notre prévision reste sèche' : `notre prévision arrive à ${lab}${entre ? ', entre les modèles et lui' : ''}`}.`); }
    else if (eau >= .3 || W.length) P.push(`Notre prévision : ${lab}${pos ? `, ${pos}` : ''}.`);
  }
  const hx = L.map(m => d.hi + m.dx), lx = L.map(m => d.lo + m.dn), r = a => Math.round(Math.max(...a)) - Math.round(Math.min(...a));
  if (n > 1 && r(hx) >= 3) P.push(`Écart de ${r(hx)}° sur le maxi selon les modèles.`);
  else if (n > 1 && r(lx) >= 3) P.push(`Écart de ${r(lx)}° sur le mini selon les modèles.`);
  return P.join(' '); }
// rôle de chacun, en clair (pas de pourcentages)
// ICON-CH2 (J+2 à J+4, moitié est de la France ; modeles.ICH2_POIDS) : 30 % de la température au cœur de sa zone (autant qu'ICON ou plus, plus qu'IFS),
// moins près du bord de sa zone (part c2 du lieu, m/<dép>.json) ; pour la pluie, un modèle de plus dans le vote, avec la même part
const s2Temp = J => { const ic = J.mods.some(m => m.k === 'icon'), c2 = J.mods.some(m => m.k === 'ch2') ? (J.c2 == null ? 30 : J.c2) : 0;
  if (c2 >= 20) return `${ic ? 'ICON-CH2, ICON et IFS comptent' : 'ICON-CH2 et IFS comptent'} le plus pour la température`;
  return `${ic ? 'ICON et IFS comptent' : 'IFS compte'} le plus pour la température${c2 > 0 ? ', ICON-CH2 un peu (ce lieu est près du bord de sa zone)' : ''}`; };
const s2Role = J => J.mode === 'h' ? 'AROME, le plus précis, compte le plus ; ARPEGE et ICON comptent aussi, pour l’heure et la quantité de pluie comme pour la température.'
  : `Au-delà de la portée d’AROME, notre prévision mélange ces modèles : ${s2Temp(J)} ; pour la pluie, elle suit ce que voit la majorité.${J.w[2] > 0 || J.w[0] > 0 ? ` À cette échéance, elle tient aussi compte de l’ensemble américain GEFS, ${J.w[2] >= Math.max(J.w[0], J.w[1]) ? 'surtout pour la pluie' : 'surtout pour la température'}.` : ''}`;
// frise des 4 moments : une case par moment, teinte selon la pluie
const s2Case = (v, n) => v == null ? html`<span class="s2-c s2-cv">—</span>` : n >= .5 ? s2CaseN(n) : html`<span class="s2-c" style=${`--p:${Math.min(1, Math.sqrt(v / 6)).toFixed(2)}`}>${v >= .1 ? s2mm(v) : ''}</span>`;
// neige d'un modèle dans une case (« 4 cm » en lavande, comme les barres de neige des prochains jours) ; teinte selon la quantité
const s2cm = n => `${Math.max(1, Math.round(n))}${NB}cm`;
// moments de la neige des modèles qui la voient : ceux où elle fait au moins 1 cm, sinon le plus enneigé (même règle que la raison, fiab_v3._moment_n)
const s2MomN = a => { const k = [0, 1, 2, 3].filter(q => a[q] >= 1); return k.length ? k : a.some(v => v > 0) ? [a.indexOf(Math.max(...a))] : []; };
const s2CaseN = n => html`<span class="s2-c s2-cn" style=${`--p:${Math.min(1, Math.sqrt(n / 8)).toFixed(2)}`} title=${`neige, ${s2cm(n)}`}>${s2cm(n)}</span>`;
function S2Mod({ J, d, nous, pea }) {
  const det = J.mods.some(m => m.mo), lig = (n, sd, mo, r, lo, hi, cls = '', ne = null, cm = 0) => html`<div class=${'s2-r' + cls}><span class="scm-n"><b>${n}</b>${sd && html`<small>${sd}</small>`}</span>
    ${det && html`<span class="s2-f">${mo ? mo.map((v, q) => s2Case(v, ne ? ne[q] : 0)) : [0, 1, 2, 3].map(() => s2Case(null))}</span>`}<span class="s2-p">${r < .05 ? 'sec' : s2mm(r) + NB + 'mm'}${cm >= 1 ? html`<small class="s2-pcm">${s2cm(cm)}</small>` : ''}</span><span class="scm-v">${lo == null ? '—' : fr(Math.round(lo)) + '°'}</span><span class="scm-v">${hi == null ? '—' : fr(Math.round(hi)) + '°'}</span></div>`;
  const ord = ['aro', 'ifs', 'arp', 'icon', 'ch2', 'gfs', 'ens'], L = [...J.mods].sort((a, b) => ord.indexOf(a.k) - ord.indexOf(b.k));
  return html`<div class="s2">
    <div class=${'s2-r s2-h' + (det ? '' : ' s2-nd')}><span/>${det && html`<span class="s2-f">${S2MOM.map(m => html`<span>${m}</span>`)}</span>`}<span class="s2-p">${d.sn > 0 || J.mods.some(m => m.cm >= 1) ? 'Pluie, neige' : 'Pluie'}</span><span class="scm-v">Mini</span><span class="scm-v">Maxi</span></div>
    ${lig('Notre prévision', '', det ? nous : null, (d.R || 0), d.lo, d.hi, ' s2-nous' + (det ? '' : ' s2-nd'))}
    ${L.map(m => lig(S2N[m.k][0], S2N[m.k][1] + (m.k === 'ens' ? '' : ''), m.mo, m.r, d.lo + m.dn, d.hi + m.dx, det ? '' : ' s2-nd', m.ne, m.cm))}
    ${pea && html`<div class="s2-r s2-pe"><span class="scm-n"><b>Chances de pluie</b><small>ensemble AROME (PE-AROME)</small></span><span class="s2-f">${pea.map(v => html`<span class="s2-c s2-cp" style=${`--q:${(v / 100).toFixed(2)}`}>${v}${NB}%</span>`)}</span><span class="s2-p s2-pn">au moins 1${NB}mm en 3${NB}h</span></div>`}
  </div>`; }
// tableau des ensembles mondiaux (repris de ScMod : une ligne par ensemble, fourchette de la moitié centrale de ses versions)
function S2Ens({ R, G }) { const q = (a, p) => Math.round(scQ(a, p)) + 0, rg = ([a, b]) => a === b ? `${fr(a)}°` : `${fr(a)} à ${fr(b)}°`;
  const ple = ([a, b]) => b < 1 ? 'sec' : a < 1 ? `jusqu’à ${Math.max(1, Math.round(b))}${NB}mm` : Math.round(a) === Math.round(b) ? `${Math.round(a)}${NB}mm` : `${Math.round(a)} à ${Math.round(b)}${NB}mm`;
  const E = (G.fam || []).map(f => { const a = R.V.filter(v => v.m >= f.debut && v.m < f.debut + f.n); if (a.length < 3) return null; const P = a.map(v => v.P);
    return { n: f.id === 'gefs' ? 'GEFS' : f.nom, sd: `${f.id === 'gefs' ? 'NOAA' : 'ECMWF'}, ${a.length} versions`, lo: rg([q(a.map(v => v.lo), .2), q(a.map(v => v.lo), .8)]), hi: rg([q(a.map(v => v.hi), .2), q(a.map(v => v.hi), .8)]), p: ple([scQ(P, .2), scQ(P, .8)]), w: a.filter(v => v.P >= 1).length, k: a.length }; }).filter(Boolean);
  return html`<div class="s2 s2-e"><div class="s2-r s2-h s2-nd"><span/><span class="s2-p">Pluie</span><span class="scm-v">Mini</span><span class="scm-v">Maxi</span></div>
    ${E.map(m => html`<div class="s2-r s2-nd"><span class="scm-n"><b>${m.n}</b><small>${m.sd}</small></span><span class="s2-p">${m.p}<small>pluie pour ${m.w} sur ${m.k}</small></span><span class="scm-v">${m.lo}</span><span class="scm-v">${m.hi}</span></div>`)}</div>`; }
// le deuxième avis contredit-il nettement notre prévision ? (médiane des versions au moins deux fois plus forte, et même leur 20e centile au-dessus ; ou l'inverse)
const s2Contre = (R, d) => { if (!R || !R.V || !R.V.length) return null; const eau = (d.R || 0), P = R.V.map(v => v.P), m = scMed(P), a = Math.round(scQ(P, .2)), b = Math.round(scQ(P, .8));
  const fo = a === b ? `${a}${NB}mm` : `${a} à ${b}${NB}mm`;   // moitié centrale des versions, comme les scénarios
  if (m >= Math.max(2 * eau, eau + 2) && scQ(P, .2) > eau) return `Les ensembles mondiaux voient plus de pluie : ${fo}.`;
  if (eau >= 2 && m <= eau / 2 && scQ(P, .8) < eau) return `Les ensembles mondiaux voient moins de pluie : ${b < 1 ? 'presque rien' : fo}.`;
  return null; };
function ScF2({ d, c, i, x, ev }) {
  const [G, setG] = useState(undefined), [L, setL] = useState(undefined), [av, setAv0] = useState(false), [plus, setPlus0] = useState(false);
  const setAv = v => { if (v && ev) ev('avis'); setAv0(v); }, setPlus = v => { if (v && ev) ev('donnees'); setPlus0(v); };
  useEffect(() => { let ok = true; scLieuM(c.la, c.lo).then(g => ok && setG(g || null)); s2Lieu(c).then(l => ok && setL(l || null)).catch(() => ok && setL(null)); return () => { ok = false; }; }, [c.id]);
  const D_ = isoP(s2T0(i) + 432e5), J = L ? s2Jour(L, D_) : null, R = G ? scenarios(G, d, i) : null, nous = s2Nous(d), pea = J && J.mode === 'h' ? s2Pea(c, i) : null;
  const ensP = J && J.mode === 'j' && Math.max(...J.w) > 0, fi = null;   // nouvelle fiabilité (s2Fi : accord AROME / ARPEGE / ICON) : à afficher seulement quand la liste des jours l'aura aussi, pour ne jamais montrer deux chiffres différents
  // pas encore de détail par modèle pour ce lieu (fichier m/ absent : avant la première collecte qui l'écrit, ou jour hors du fichier) : l'ancienne fenêtre
  if (L === null || (L && !J)) return html`<${ScF} d=${d} c=${c} i=${i} x=${x} ev=${ev}/>`;
  const titre = `${MAJ(d.p.j)} ${d.p.d}`, np = (d.R || 0) < .3 ? 'temps sec' : d.sn >= 1 && d.sn >= d.rn ? `neige, ${cuN(d.sn)}${NB}cm` : `${s2mm(d.rn)}${NB}mm de pluie`;
  const sous = f3Sous(d) || (fi != null ? `Fiabilité ${s2Conf(fi)} · ${fi}${NB}% : accord d’AROME, ARPEGE et ICON${pea ? ' et de l’ensemble AROME' : ''}` : !d.conf ? `Fiabilité bonne${d.fi != null ? ` · ${d.fi}${NB}%` : ''}` : `Fiabilité ${FIA(d)[1].replace(/^moyen/, 'moyenne').replace(/^incertain/, 'incertaine')}`);
  const lab = n => { const s = R.S[n], a = R.S[0]; return n === 0 ? (R.S[1] && R.S[1].pc === a.pc ? 'Aussi probable' : R.S.length === 1 ? 'Toutes les versions' : 'Le plus probable') : a.pc === s.pc ? 'Aussi probable' : a.pc - s.pc <= 10 ? 'Presque aussi probable' : s.pc >= 25 ? 'Possible' : 'Moins probable'; };
  const liste = () => html`<ul class="sc-l">${R.S.map((s, n) => html`<li class="sc-s" style=${`--sc:${s.col}`}><span class="sc-pc"><b>${s.pc}${NB}%</b><i style=${`width:${s.pc}%`}/></span>
      <${Ic} n=${s.ic} s=${40}/><span class="sc-tx"><small>${lab(n)}${ensP && s === R.nous ? html` · <em>notre prévision</em>` : ''}</small><b>${s.t}</b><span>${s.mm && html`${s.mm} · `}maxi ${fr(s.hi)}° · mini ${fr(s.lo)}°</span></span></li>`)}</ul>`;
  const contre = !ensP ? s2Contre(R, d) : null, nV = G ? G.M : 133;
  const ph = J ? s2Phrase(J, d, nous) : '';
  return html`<${FenD} t=${titre} sous=${sous} x=${x}>
    <p class="sc-np">Notre prévision : <b>${np}</b>, maxi ${fr(Math.round(d.hi))}°, mini ${fr(Math.round(d.lo))}°</p>

    ${L === undefined ? html`<p class="sc-att">Chargement…</p>` : !J ? html`<p class="sc-att">Le détail par modèle n’est pas disponible pour ce jour.</p>` : ensP ? html`
      <h3 class="s2-t">Ce qui fait notre prévision</h3>
      <p class="sc-n">${s2Role(J)} Les scénarios ci-dessous viennent des ${nV} versions des ensembles mondiaux.</p>
      ${G === undefined ? html`<p class="sc-att">Chargement des versions…</p>` : R ? liste() : html`<p class="sc-att">Scénarios indisponibles pour ce jour ou ce lieu.</p>`}
      ${R && R.pourquoi && html`<p class="sc-pq"><b>Ce qui fera pencher la balance</b>${R.pourquoi}</p>`}
      <h3 class="s2-t">Les modèles de notre mélange</h3><${S2Mod} J=${J} d=${d} nous=${nous}/>
      ${ph && html`<p class="sc-pq">${ph}</p>`}
      ${R && html`<h3 class="s2-t">Les ensembles, un par un</h3><${S2Ens} R=${R} G=${G}/>`}
      ${R && html`<button type="button" class="sc-plus" aria-expanded=${plus} onClick=${() => setPlus(!plus)}>${plus ? 'Masquer les données' : 'Voir les données'}<span aria-hidden="true">${plus ? '▴' : '▾'}</span></button>${plus && html`<${ScD} R=${R} G=${G} d=${d}/>`}`}` : html`
      <h3 class="s2-t">Ce qui fait notre prévision</h3>
      <p class="sc-n">${s2Role(J)}</p>
      <${S2Mod} J=${J} d=${d} nous=${nous} pea=${pea}/>
      ${ph && html`<p class="sc-pq">${ph}</p>`}
      ${J.mode === 'h' && J.nh < 24 && html`<p class="scm-note">AROME couvre ${J.nh} heures de cette journée ; la fin de soirée vient du mélange des jours.</p>`}
      <div class="s2-av">
        <button type="button" class="s2-avb" aria-expanded=${av} onClick=${() => setAv(!av)}><span><b>Deuxième avis : les ensembles mondiaux</b>${contre && !av && html`<small>${contre}</small>`}</span><span aria-hidden="true">${av ? '▴' : '▾'}</span></button>
        ${av && html`<div class="s2-avc">
          <p class="sc-n">${nV} versions de modèles mondiaux, à maille plus large (environ 50${NB}km) : elles ne servent pas à notre prévision à cette échéance, mais donnent un autre avis.</p>
          ${contre && html`<p class="s2-contre">${contre}</p>`}
          ${G === undefined ? html`<p class="sc-att">Chargement des versions…</p>` : !R ? html`<p class="sc-att">Scénarios indisponibles pour ce jour ou ce lieu.</p>` : html`${liste()}
            ${R.pourquoi && html`<p class="sc-pq"><b>Ce qui les fait hésiter</b>${R.pourquoi}</p>`}
            <h3 class="s2-t">Les ensembles, un par un</h3><${S2Ens} R=${R} G=${G}/>
            <button type="button" class="sc-plus" aria-expanded=${plus} onClick=${() => setPlus(!plus)}>${plus ? 'Masquer les données' : 'Voir les données'}<span aria-hidden="true">${plus ? '▴' : '▾'}</span></button>${plus && html`<${ScD} R=${R} G=${G} d=${d}/>`}`}
        </div>`}
      </div>`}
  </${FenD}>`; }
// ---------- fenêtre Scénarios v3 (ébauche validée par Raph le 17/12 au soir) ----------
// Par défaut, une version simple qui tient sur un téléphone : notre prévision, la pluie de chaque modèle par moment (« Modèle 1, 2, 3 », sans leurs noms),
// une phrase, les chances de pluie, et une ligne en plus seulement quand elle compte (rafales d'au moins 60 km/h, gel selon certains modèles seulement).
// « Voir le détail des modèles » : leurs noms, puis un petit graphique par donnée, une couleur par modèle (pluie par pas de 3 h, températures, rafales,
// ciel ; pas de 3 h lus dans m/<dép>-h.json à l'ouverture du détail), l'iso 0 de notre prévision, les chances de pluie de l'ensemble AROME, comment on fait.
// ?scen=v2 : fenêtre précédente ; ?scen=v1 : la première.
const SCV3 = !['v1', 'v2'].includes(QS.get('scen'));
// maquette ?scen=v4 (Raph, 17/12, 22 h) : retour au tableau à vrais noms en tête (AROME, ARPEGE, ICON…, mini, maxi, chances de pluie de l'ensemble AROME),
// avec le rôle de chacun et la phrase qui explique notre chiffre ; le détail ne garde que ce que le tableau n'a pas (pluie par 3 h, rafales, ciel, iso 0)
// puis l'avis des ensembles mondiaux ; les graphiques nomment les modèles par leur vrai nom.
const SCV4 = !['v1', 'v2', 'v3'].includes(QS.get('scen'));   // par défaut (Raph, 17/12, 22 h) ; ?scen=v3 : version « Modèle 1, 2, 3 »
const S3COL = { aro: '#185FA5', ifs: '#185FA5', arp: '#7FB2E5', icon: '#1D9E75', ch2: '#C8453C', gfs: '#C98A2B', ens: '#8D6BB8' };
const S3MAIL = { aro: '1,3 km', arp: '10 km', icon: '7 km', ch2: '2 km', ifs: '9 km', gfs: '25 km', ens: 'environ 50 km' };
const S3ORD = ['aro', 'ifs', 'arp', 'icon', 'ch2', 'gfs', 'ens'], S3MOM = ['Nuit', 'Matin', 'Ap.-m.', 'Soir'];
const S3H = {}, s3Dep = dep => S3H[dep] || (S3H[dep] = fetch((window.DATA_BASE || '') + `d/m/${dep}-h.json?v=${String(D.collecte || D.run).replace(/\D/g, '')}`).then(r => r.ok ? r.json() : null)
  .then(o => o && o.v === 1 && o.run === D.run ? o : null).catch(() => null));
// pas de 3 h du lieu pour le jour J (AAAA-MM-JJ) : { k: [pluie mm, écart de température °C, rafale km/h, nuages %] x 8 pas } ; null sans fichier ou sans ce jour
const s3Pas = (H, row, jour) => { if (!H) return null; const j = H.jours.indexOf(jour); if (j < 0) return null; const o = {};
  H.mods[j].forEach((k, m) => { const F = H.h3[j][m], u = [10, 2, 1, .1], v = F.map((L, f) => L.map(q => q[row] == null ? null : q[row] / u[f])); if (v[0].some(x => x != null)) o[k] = v; }); return Object.keys(o).length ? o : null; };
const s3Num = J => { let n = 0; return [...J.mods].sort((a, b) => S3ORD.indexOf(a.k) - S3ORD.indexOf(b.k)).map(m => ({ ...m, num: m.k === 'ens' ? null : ++n })); };
const s3Nom = m => SCV4 ? (m.k === 'ens' ? 'GEFS' : S2N[m.k][0]) : m.num ? `Modèle ${m.num}` : 'Ensemble';
const S3NB = ['', 'un', 'deux', 'trois', 'quatre', 'cinq'];
// phrase de la version simple : accord sur la pluie et son moment, puis les températures (calculée, rien d'écrit à la main)
function s3Phrase(L, d) {
  const M = L, n = M.filter(m => m.num).length, W = M.filter(m => m.r >= .3), S = M.filter(m => m.r < .3), eau = d.R || 0, P = [];   // 0,3 mm : seuil du « temps sec » de notre prévision
  const pl = d.sn > 0 ? 'des précipitations' : 'de la pluie', la = d.sn > 0 ? 'les précipitations' : 'la pluie';
  const qui = a => { const N = a.filter(m => m.num), e = a.some(m => !m.num) ? 'l’ensemble' : '';
    const t = N.length === 0 ? '' : N.length === 1 ? `le modèle ${N[0].num}` : `les modèles ${s2Liste(N.map(m => m.num))}`; return t && e ? `${t} et ${e}` : t || e; };
  const tous = M.length === n ? `Les ${S3NB[n] || n} modèles` : `Les ${S3NB[n] || n} modèles et l’ensemble`, pluriel = a => a.length > 1;
  if (!W.length) P.push(`${tous} voient un temps ${M.some(m => m.r >= .1) ? 'sec ou presque' : 'sec'}.`);
  else if (W.length === M.length) {
    if (M.every(m => m.mo)) {   // moments où la plupart des modèles voient la pluie, puis ceux où un ou deux seulement en voient
      const vu = x => M.filter(m => (m.mo[x] || 0) >= .2).length, Mj = [0, 1, 2, 3].filter(x => vu(x) > M.length / 2), tj = Mj.every(x => vu(x) === M.length);
      if (!Mj.length) P.push(`${tous} voient ${pl}, mais pas aux mêmes moments.`);
      else { P.push(`${tj ? tous : 'La plupart des modèles'} voient ${la} ${s2Liste(Mj.map(x => S2MOML[x]))}.`);
        const ex = M.filter(m => m.mo.some((v, x) => v >= .5 && !Mj.includes(x)));
        if (ex.length && ex.length <= 2) { const mo = [...new Set(ex.flatMap(m => m.mo.map((v, x) => v >= .5 && !Mj.includes(x) ? x : -1).filter(x => x >= 0)))].sort(), fort = ex.some(m => mo.some(x => m.mo[x] >= 1));
          P.push(`${MAJ(qui(ex))} en ${pluriel(ex) ? 'voient' : 'voit'} aussi${fort ? '' : ' un peu'} ${s2Liste(mo.map(x => S2MOML[x]))}.`); } } }
    else P.push(`${tous} voient ${pl}.`); }
  else if (W.length > M.length / 2) P.push(`${MAJ(qui(W))} ${pluriel(W) ? 'voient' : 'voit'} ${pl} ; ${qui(S)} ${pluriel(S) ? 'restent' : 'reste'} au sec.`);
  else P.push(`Seul${pluriel(W) ? 's' : ''} ${qui(W)} ${pluriel(W) ? 'voient' : 'voit'} ${pl}${eau < .3 ? ' : notre prévision reste sèche' : ''}.`);
  const hx = M.map(m => d.hi + m.dx), lx = M.map(m => d.lo + m.dn), e = Math.max(Math.max(...hx) - Math.min(...hx), Math.max(...lx) - Math.min(...lx));
  const rg = a => { const x = Math.round(Math.min(...a)), y = Math.round(Math.max(...a)); return x === y ? `${fr(x)}°` : `${fr(x)} à ${fr(y)}°`; };
  if (M.length > 1) P.push(e < 2 ? `Températures presque identiques (mini ${rg(lx)}, maxi ${rg(hx)}).` : `Les températures varient selon les modèles : mini ${rg(lx)}, maxi ${rg(hx)}.`);
  return P.join(' '); }
// lignes en plus, seulement quand elles comptent ce jour-là
const s3Lignes = (L, d) => { const M = L.filter(m => m.num), o = [], qui = a => a.length === M.length ? (M.length > 1 ? 'tous les modèles' : 'le modèle') : SCV4 ? s2Liste(a.map(m => S2N[m.k][0])) : a.length === 1 ? `le modèle ${a[0].num}` : `les modèles ${s2Liste(a.map(m => m.num))}`;
  const R = M.filter(m => m.g != null && m.g >= 60); if (R.length) o.push(`Rafales jusqu’à ${Math.round(Math.max(...R.map(m => m.g)))}${NB}km/h selon ${qui(R)}`);
  const lx = M.map(m => d.lo + m.dn); if (M.length > 1 && Math.min(...lx) < .5 && Math.max(...lx) >= .5) o.push(`Gel possible : mini de ${fr(Math.round(Math.min(...lx)))} à ${fr(Math.round(Math.max(...lx)))}° selon les modèles`);
  return o; };
// tableau de la version simple : la pluie par moment (ou du jour, au-delà du 4e jour, avec mini et maxi)
function S3Tab({ L, d, nous }) { const det = L.every(m => m.mo), tot = r => r < .05 ? 'sec' : s2mm(r);
  if (det) return html`<div class="s3-g">
    <span/>${S3MOM.map(m => html`<span class="s3-h">${m}</span>`)}<span class="s3-h s3-tt">mm</span>
    <b class="s3-l">Notre prév.</b>${(nous || [null, null, null, null]).map(s2Case)}<b class="s3-tt">${tot(d.R || 0)}</b>
    ${L.map(m => html`<span class="s3-l"><i style=${`background:${S3COL[m.k]}`}/>${s3Nom(m)}</span>${m.mo.map(s2Case)}<span class="s3-tt">${tot(m.r)}</span>`)}</div>`;
  return html`<div class="s3-g s3-gj">
    <span/><span class="s3-h">Pluie</span><span class="s3-h">Mini</span><span class="s3-h">Maxi</span>
    <b class="s3-l">Notre prév.</b><b class="s3-tt">${(d.R || 0) < .05 ? 'sec' : s2mm(d.R) + NB + 'mm'}</b><b class="s3-tt">${fr(Math.round(d.lo))}°</b><b class="s3-tt">${fr(Math.round(d.hi))}°</b>
    ${L.map(m => html`<span class="s3-l"><i style=${`background:${S3COL[m.k]}`}/>${s3Nom(m)}</span><span class="s3-tt">${m.r < .05 ? 'sec' : s2mm(m.r) + NB + 'mm'}</span><span class="s3-tt">${fr(Math.round(d.lo + m.dn))}°</span><span class="s3-tt">${fr(Math.round(d.hi + m.dx))}°</span>`)}</div>`; }
// maquette ?ens=barres (Raph, 17/12 au soir) : chaque version des ensembles en un bâton (pluie du jour, maxi ou mini), rangés du plus petit au plus grand
// dans chaque ensemble (américain, européen, européen IA) ; trait pointillé : le milieu de l'ensemble ; trait plein : notre prévision
const ENSB = QS.get('ens') !== 'v1';   // en bâtons par défaut (Raph, 17/12, 20 h 03) ; ?ens=v1 : tableau « Les ensembles, un par un »
function S3Ver({ R, G, d }) { const [v, setV] = useState('P');
  const F = (G.fam || []).map(f => ({ f, a: R.V.filter(x => x.m >= f.debut && x.m < f.debut + f.n) })).filter(o => o.a.length >= 3);
  const val = x => v === 'P' ? x.P : v === 'hi' ? x.hi : x.lo, nous = v === 'P' ? (d.R || 0) : v === 'hi' ? d.hi : d.lo;
  const all = F.flatMap(o => o.a.map(val)), lo = v === 'P' ? 0 : Math.floor(Math.min(...all, nous)) - 1, hi = v === 'P' ? Math.max(2, Math.ceil(Math.max(...all, nous))) : Math.ceil(Math.max(...all, nous)) + 1;
  const y = t => 100 * (t - lo) / (hi - lo), u = v === 'P' ? NB + 'mm' : '°', fmt = t => v === 'P' ? s2mm(t) : fr(Math.round(t));
  return html`<div class="s3-vt" role="tablist">${[['P', 'Pluie'], ['hi', 'Maxi'], ['lo', 'Mini']].map(([k, t]) => html`<button type="button" role="tab" aria-selected=${v === k} class=${v === k ? 'on' : ''} onClick=${() => setV(k)}>${t}</button>`)}</div>
    <p class="s3-vt2">Milieu des ${all.length} versions : <b>${fmt(scMed(all))}${u}</b> · notre prévision : <b>${fmt(nous)}${u}</b></p>
    <div class="s3-vc"><span class="s3-vy"><b>${fmt(hi)}${u}</b><b>${fmt(lo)}${u}</b></span>
      <div class="s3-vg">${F.map(o => { const a = o.a.map(val).sort((p, q) => p - q), m = scMed(a), col = (S3ENS[o.f.id] || [0, 0, '#7A869E'])[2];
        return html`<div class="s3-vf" style=${`flex:${a.length}`}><div class="s3-vb">${a.map(t => html`<i style=${`height:${Math.max(.8, y(t))}%;background:${col}`}/>`)}
          <span class="s3-vm" style=${`bottom:${y(m)}%`}/></div><small><b>${(S3ENS[o.f.id] || [o.f.nom])[0]}</b>milieu ${fmt(m)}${u}</small></div>`; })}
        <span class="s3-vn" style=${`top:calc(var(--h) * ${(1 - y(nous) / 100).toFixed(3)})`}><em>notre prévision ${fmt(nous)}${u}</em></span></div></div>
    <p class="s3-vl"><span><i class="s3-vl1"/>milieu de chaque ensemble</span><span><i class="s3-vl2"/>notre prévision</span><span>un bâton = une version</span></p>`; }
// avis des ensembles mondiaux, dernière partie du détail (jours où ils n'entrent pas dans notre prévision) : scénarios en barres, puis chaque ensemble
// en deux petits traits (pluie et températures de la moitié centrale de ses versions), comme les modèles plus haut
const S3ENS = { gefs: ['Américain', 'GEFS, NOAA', '#C98A2B'], ifs: ['Européen', 'IFS ENS, ECMWF', '#5C6BC0'], aifs: ['Européen IA', 'AIFS ENS, ECMWF', '#8D6BB8'] };
function S3Ens({ R, G, nV }) {
  if (G === undefined) return html`<p class="sc-att">Chargement des versions…</p>`;
  if (!R) return html`<p class="sc-att">Avis des ensembles indisponible pour ce jour ou ce lieu.</p>`;
  const q = (a, p) => scQ(a, p), E = (G.fam || []).map(f => { const a = R.V.filter(v => v.m >= f.debut && v.m < f.debut + f.n); if (a.length < 3) return null; const P = a.map(v => v.P);
    const N = S3ENS[f.id] || [f.nom, f.centre || '', '#7A869E']; return { n: N[0], sd: `${N[1]}, ${a.length} versions`, col: N[2], p: [q(P, .2), q(P, .8)], lo: q(a.map(v => v.lo), .5), hi: q(a.map(v => v.hi), .5) }; }).filter(Boolean);
  const pmx = Math.max(1, ...E.map(e => e.p[1])), t0 = Math.floor(Math.min(...E.map(e => e.lo))) - 1, t1 = Math.ceil(Math.max(...E.map(e => e.hi))) + 1;
  const mm = ([a, b]) => b < 1 ? 'sec' : a < 1 ? `jusqu’à ${Math.max(1, Math.round(b))}${NB}mm` : Math.round(a) === Math.round(b) ? `${Math.round(a)}${NB}mm` : `${Math.round(a)} à ${Math.round(b)}${NB}mm`;
  const ligne = (e, a, w, txt) => html`<div class="s3-rg s3-rge"><span>${e.n}</span><div class="s3-trk"><span style=${`left:${a}%;width:${Math.max(2, w)}%;background:${e.col}`}/></div><span>${txt}</span></div>`;
  return html`<p class="s3-p s3-pe2">${nV} versions de modèles mondiaux, à maille plus large (environ 50${NB}km). Elles ne servent pas à notre prévision à cette échéance, mais donnent un autre avis.</p>
    <div class="s3-scl">${R.S.map(s => html`<div class="s3-sc2"><span class="s3-sct"><b>${s.t}</b><small>${s.mm ? s.mm + ' · ' : ''}${fr(s.lo)} → ${fr(s.hi)}°${s === R.nous ? ' · le plus proche de notre prévision' : ''}</small></span><div class="s3-trk"><span style=${`left:0;width:${s.pc}%;background:${s.col}`}/></div><b>${s.pc}${NB}%</b></div>`)}</div>
    ${R.pourquoi && html`<p class="s3-p s3-pq2"><b>Ce qui les fait hésiter : </b>${R.pourquoi.charAt(0).toLowerCase() + R.pourquoi.slice(1)}</p>`}
    ${E.length > 1 && html`<p class="s3-sub">Pluie <small>(moitié centrale des versions)</small></p>${E.map(e => ligne(e, 100 * e.p[0] / pmx, 100 * (e.p[1] - e.p[0]) / pmx, mm(e.p)))}
      <p class="s3-sub">Températures <small>(mini → maxi, version du milieu)</small></p>${E.map(e => ligne(e, 100 * (e.lo - t0) / (t1 - t0), 100 * (e.hi - e.lo) / (t1 - t0), `${fr(Math.round(e.lo))} → ${fr(Math.round(e.hi))}°`))}
      <p class="s3-leg2">${E.map(e => html`<span><i style=${`background:${e.col}`}/>${e.n} · ${e.sd}</span>`)}</p>`}`; }
// détail des modèles : un petit graphique par donnée, une couleur par modèle
function S3Det({ L, J, d, pea, P3, ens }) {
  const M = L, leg = html`<p class="s3-leg">${M.map(m => html`<span><i style=${`background:${S3COL[m.k]}`}/>${s3Nom(m)}</span>`)}</p>`;
  const barres = (G, ax) => { const vx = Math.max(1, ...G.flat().filter(v => v != null)); return html`<div class="s3-bars">${G.map(g => html`<div class="s3-bg">${g.map((v, k) => html`<i style=${`height:${v == null ? 0 : v < .05 ? 0 : Math.max(4, 100 * v / vx)}%;background:${S3COL[M[k].k]}`} title=${v == null ? '' : s2mm(v) + ' mm'}/>`)}</div>`)}</div>
    <div class=${'s3-ax' + (ax.length === G.length ? ' s3-axm' : '')}>${ax.map(a => html`<span>${a}</span>`)}</div><p class="s3-sc">hauteur maxi : ${s2mm(vx)}${NB}mm</p>`; };
  // pluie : pas de 3 h si le fichier les donne, sinon les quatre moments, sinon la pluie du jour
  const p3 = P3 && M.every(m => P3[m.k]), pluie = p3 ? barres([0, 1, 2, 3, 4, 5, 6, 7].map(q => M.map(m => P3[m.k][0][q])), ['0 h', '6 h', '12 h', '18 h', '24 h'])
    : !SCV4 && M.every(m => m.mo) ? barres([0, 1, 2, 3].map(q => M.map(m => m.mo[q])), S3MOM) : null;   // v4 : la pluie par moment est déjà dans le tableau
  const hx = M.map(m => d.hi + m.dx), lx = M.map(m => d.lo + m.dn), t0 = Math.floor(Math.min(...lx)) - 1, t1 = Math.ceil(Math.max(...hx)) + 1;
  const trait = (k, a, w, txt) => html`<div class="s3-rg"><span>${s3Nom(k)}</span><div class="s3-trk"><span style=${`left:${a}%;width:${Math.max(2, w)}%;background:${S3COL[k.k]}`}/></div><span>${txt}</span></div>`;
  const G = M.filter(m => m.g != null), gx = Math.max(80, ...G.map(m => m.g));
  const ciel = p3 && M.some(m => P3[m.k][3].some(v => v != null)), gris = v => v == null ? '#F4F6F9' : `color-mix(in srgb,#4E5566 ${Math.round(v * 85 + 5)}%,#EEF1F5)`;
  const z = d.v && d.v.z0 ? d.v.z0.filter(v => v != null) : [], r50 = v => Math.round(v / 50) * 50, za = z.length ? r50(Math.min(...z)) : null, zb = z.length ? r50(Math.max(...z)) : null;
  const sm = v => v.toLocaleString('fr-FR');
  return html`<div class="s3-det">
    ${SCV4 ? (pluie || G.length || ciel) && leg : html`<ul class="s3-id">${M.map(m => html`<li><i style=${`background:${S3COL[m.k]}`}/><b>${s3Nom(m)}</b> · ${S2N[m.k][0]}, ${S2N[m.k][1].replace(/, maille de [\d,]+ km$/, '')}, ${S3MAIL[m.k]}${J.mode === 'h' && m.k === 'aro' ? ', compte le plus' : ''}</li>`)}</ul>`}
    ${pluie && html`<h4 class="s3-t">Pluie ${p3 ? 'toutes les 3 heures' : M.every(m => m.mo) ? 'par moment' : ''}</h4>${pluie}`}
    ${!pluie && !SCV4 && html`<h4 class="s3-t">Pluie du jour</h4>${M.map(m => trait(m, 0, 100 * m.r / Math.max(1, ...M.map(x => x.r)), m.r < .05 ? 'sec' : s2mm(m.r) + NB + 'mm'))}`}
    ${!SCV4 && html`<h4 class="s3-t">Températures (mini → maxi)</h4>`}
    ${!SCV4 && M.map((m, k) => trait(m, 100 * (lx[k] - t0) / (t1 - t0), 100 * (hx[k] - lx[k]) / (t1 - t0), `${fr(Math.round(lx[k]))} → ${fr(Math.round(hx[k]))}°`))}
    ${G.length > 0 && html`<h4 class="s3-t">Rafales les plus fortes</h4>${G.map(m => trait(m, 0, 100 * m.g / gx, `${Math.round(m.g)}${NB}km/h`))}`}
    ${ciel && html`<h4 class="s3-t">Ciel toutes les 3 heures <small>plus foncé = plus couvert</small></h4>${M.map(m => html`<div class="s3-rg s3-cl"><span>${s3Nom(m)}</span><div class="s3-strip">${P3[m.k][3].map(v => html`<i style=${`background:${gris(v == null ? null : v / 100)}`} title=${v == null ? '' : Math.round(v) + ' %'}/>`)}</div></div>`)}<div class="s3-ax s3-axc"><span>0 h</span><span>12 h</span><span>24 h</span></div>`}
    ${za != null && html`<h4 class="s3-t">Iso 0 °C</h4><p class="s3-p">${za === zb ? `Vers ${sm(za)}${NB}m` : `De ${sm(za)} à ${sm(zb)}${NB}m`} dans la journée (notre prévision).</p>`}
    ${pea && !SCV4 && html`<h4 class="s3-t">Chances de pluie <small>ensemble AROME, au moins 1${NB}mm en 3${NB}h</small></h4><div class="s3-pe">${pea.map((v, q) => html`<span class="s2-c s2-cp" style=${`--q:${(v / 100).toFixed(2)}`}>${v}${NB}%</span>`)}</div><div class="s3-ax s3-axm">${S3MOM.map(a => html`<span>${a}</span>`)}</div>`}
    ${!SCV4 && html`<p class="sc-pq"><b>Comment on fait</b>${s2Role(J)}</p>`}
    ${ens && html`<h4 class="s3-t s3-te">L’avis des ensembles mondiaux</h4>${ens}`}
  </div>`; }
function ScF3({ d, c, i, x, ev }) {   // mesure : action « detail » à l'ouverture du détail des modèles (avec l'avis des ensembles), « donnees » pour le tableau brut
  const [G, setG] = useState(undefined), [L, setL] = useState(undefined), [plus, setPlus0] = useState(false), [det, setDet0] = useState(false), [H, setH] = useState(undefined);
  const setPlus = v => { if (v && ev) ev('donnees'); setPlus0(v); }, setDet = v => { if (v && ev) ev('detail'); setDet0(v); };
  useEffect(() => { let ok = true; scLieuM(c.la, c.lo).then(g => ok && setG(g || null)); s2Lieu(c).then(l => ok && setL(l || null)).catch(() => ok && setL(null)); return () => { ok = false; }; }, [c.id]);
  useEffect(() => { if (!det || !L || H !== undefined) return; let ok = true; s3Dep(L.dep).then(h => ok && setH(h)); return () => { ok = false; }; }, [det, L]);
  const jour = isoP(s2T0(i) + 432e5), J = L ? s2Jour(L, jour) : null, R = G ? scenarios(G, d, i) : null, nous = s2Nous(d), pea = J && J.mode === 'h' ? s2Pea(c, i) : null;
  if (L === null || (L && !J)) return html`<${ScF} d=${d} c=${c} i=${i} x=${x}/>`;
  const ensP = J && J.mode === 'j' && Math.max(...J.w) > 0, Ln = J ? s3Num(J) : [], eau = d.R || 0;
  const titre = `${MAJ(d.p.j)} ${d.p.d}`, sous = f3Sous(d) || (!d.conf ? 'Fiabilité bonne' : `Fiabilité ${FIA(d)[1].replace(/^moyen/, 'moyenne').replace(/^incertain/, 'incertaine')}`);
  const qm = nous && eau >= .3 ? nous.indexOf(Math.max(...nous)) : -1, surtout = qm >= 0 && nous[qm] >= .6 * eau ? `, surtout ${S2MOML[qm]}` : '';
  // ce qui tombe, avec les mêmes chiffres que la ligne « Notre prévision » du tableau (eau totale d.R) : pluie et neige nommées chacune quand elles comptent
  // (avant : « 0 mm de pluie » un jour de neige faible, « 2,1 mm de pluie » quand le tableau disait 4,2 mm d'eau, pluie et neige mêlées)
  const rn = d.rn || 0, sn = d.sn || 0, pa = [rn >= .2 && `${s2mm(rn)}${NB}mm de pluie`, sn >= .5 ? `${cuN(sn)}${NB}cm de neige` : sn > 0 && eau - rn >= .2 ? 'quelques flocons' : null].filter(Boolean);
  const np = eau < .3 ? 'temps sec' : (pa.length ? pa.join(' et ') : `${s2mm(eau)}${NB}mm de précipitations`) + (pa.length === 2 ? ` (${s2mm(eau)}${NB}mm d’eau en tout)` : '') + surtout;
  const chance = !pea ? null : qm >= 0 ? `Chances de pluie ${S2MOML[qm]} : ${pea[qm]}${NB}%` : Math.max(...pea) >= 20 ? `Chances de pluie : ${Math.max(...pea)}${NB}% au plus (${S2MOML[pea.indexOf(Math.max(...pea))]})` : null;
  const lab = n => { const s = R.S[n], a = R.S[0]; return n === 0 ? (R.S[1] && R.S[1].pc === a.pc ? 'Aussi probable' : R.S.length === 1 ? 'Toutes les versions' : 'Le plus probable') : a.pc === s.pc ? 'Aussi probable' : a.pc - s.pc <= 10 ? 'Presque aussi probable' : s.pc >= 25 ? 'Possible' : 'Moins probable'; };
  const liste = () => html`<ul class="sc-l">${R.S.map((s, n) => html`<li class="sc-s" style=${`--sc:${s.col}`}><span class="sc-pc"><b>${s.pc}${NB}%</b><i style=${`width:${s.pc}%`}/></span>
      <${Ic} n=${s.ic} s=${40}/><span class="sc-tx"><small>${lab(n)}${ensP && s === R.nous ? html` · <em>notre prévision</em>` : ''}</small><b>${s.t}</b><span>${s.mm && html`${s.mm} · `}maxi ${fr(s.hi)}° · mini ${fr(s.lo)}°</span></span></li>`)}</ul>`;
  const contre = !ensP ? s2Contre(R, d) : null, nV = G ? G.M : 133, P3 = J && det ? s3Pas(H, L.row, jour) : null;
  // avis des ensembles dans le détail : présentation de la fenêtre précédente (préférée par Raph le 17/12 ; S3Ens, en barres, gardé pour une nouvelle version)
  const ensB = html`<p class="sc-n">${nV} versions de modèles mondiaux, à maille plus large (environ 50${NB}km) : elles ne servent pas à notre prévision à cette échéance, mais donnent un autre avis.</p>
    ${G === undefined ? html`<p class="sc-att">Chargement des versions…</p>` : !R ? html`<p class="sc-att">Scénarios indisponibles pour ce jour ou ce lieu.</p>` : html`${liste()}
      ${R.pourquoi && html`<p class="sc-pq"><b>Ce qui les fait hésiter</b>${R.pourquoi}</p>`}
      ${ENSB ? html`<h3 class="s2-t">Chaque version, une par une</h3><${S3Ver} R=${R} G=${G} d=${d}/>` : html`<h3 class="s2-t">Les ensembles, un par un</h3><${S2Ens} R=${R} G=${G}/>
      <button type="button" class="sc-plus" aria-expanded=${plus} onClick=${() => setPlus(!plus)}>${plus ? 'Masquer les données' : 'Voir les données'}<span aria-hidden="true">${plus ? '▴' : '▾'}</span></button>${plus && html`<${ScD} R=${R} G=${G} d=${d}/>`}`}`}`;
  return html`<${FenD} t=${titre} sous=${sous} x=${x}>
    ${L === undefined ? html`<p class="sc-att">Chargement…</p>` : html`
    <p class="s3-np">Notre prévision : <b>${np}</b> · <span class="s3-nw">${fr(Math.round(d.lo))}° → ${fr(Math.round(d.hi))}°</span></p>
    ${SCV4 ? html`<h3 class="s2-t">Ce qui fait notre prévision</h3><p class="sc-n">${s2Role(J)}</p><${S2Mod} J=${J} d=${d} nous=${nous} pea=${pea}/>
      <p class="s3-ph">${s2Phrase(J, d, nous) || s3Phrase(Ln, d)}</p>` : html`<${S3Tab} L=${Ln} d=${d} nous=${nous}/>
    <p class="s3-ph">${s3Phrase(Ln, d)}</p>
    ${chance && html`<p class="s3-li">${chance}</p>`}`}
    ${s3Lignes(Ln, d).map(t => html`<p class="s3-li s3-wa">${t}</p>`)}
    ${contre && html`<p class="s3-li s3-wa">${contre}</p>`}
    ${!SCV4 && J.mode === 'h' && J.nh < 24 && html`<p class="scm-note">Les modèles couvrent ${J.nh} heures de cette journée ; la fin de soirée vient du mélange des jours.</p>`}
    ${ensP && html`<h3 class="s2-t">Les scénarios des ensembles</h3><p class="sc-n">À cette échéance, ${nV} versions des ensembles mondiaux entrent aussi dans notre prévision.</p>
      ${G === undefined ? html`<p class="sc-att">Chargement des versions…</p>` : R ? liste() : html`<p class="sc-att">Scénarios indisponibles pour ce jour ou ce lieu.</p>`}
      ${R && R.pourquoi && html`<p class="sc-pq"><b>Ce qui fera pencher la balance</b>${R.pourquoi}</p>`}`}
    <button type="button" class="s3-lk" aria-expanded=${det} onClick=${() => setDet(!det)}>${det ? 'Masquer le détail des modèles' : 'Voir le détail des modèles'}<span aria-hidden="true">${det ? '▴' : '▾'}</span></button>
    ${det && html`<${S3Det} L=${Ln} J=${J} d=${d} pea=${pea} P3=${P3} ens=${ensP ? null : ensB}/>`}
`}
  </${FenD}>`; }
// la nuit : de l'heure qui suit le coucher du soleil à celle qui précède le lever (lignes légèrement teintées)
// calculés pour la date même de ce jour (celle de jourS ; avant : aujourd'hui + i + 1 jours en date UTC, un jour de décalage entre 23 h 30 et minuit,
// soit une minute ou deux d'écart). Nuit ou jour polaire : 7 h–17 h.
const nuit7 = (c, i) => { const t = Date.parse(isoP(ms(0) + (i + 1) * 864e5) + 'T12:00:00Z'), s = isNaN(t) ? null : soleil(c, (t - Date.now()) / 864e5); if (!s) return [7, 17];
  const hd = t => paris(t).h + new Date(t).getUTCMinutes() / 60; return [hd(s.ms[0]), hd(s.ms[1])]; };
// jour ou nuit d'une ligne : la même règle pour la teinte de la ligne et l'icône (soleil ou lune), identique d'un jour à l'autre (avant le 16/12 :
// 16 h affichait une lune un jour et un soleil le lendemain)
// nuit d'une ligne (teinte de la colonne et lune ou soleil du picto) : d'après le MILIEU du créneau (demande de Raph du 18/12 : Rennes, vendredi 25,
// créneau de 7 h à 13 h, milieu à 10 h, en journée : colonne claire et soleil ; avant : d'après l'heure de la ligne, 7 h, donc nuit et lune).
// nu : [lever, coucher] en heures (nuit7)
const nt7 = (o, nu) => { const m = (o.m ?? o.h + o.st / 2) % 24; return m < nu[0] || m >= nu[1]; };
const JN7D = { nuit: 'soleil', nuitpassages: 'passages', nuitnuages: 'eclaircies', nuittresnuageux: 'tresnuageux', nuitvoile: 'voile', nuitpluie: 'averse', nuitneige: 'averseneige' };
const JN7N = Object.fromEntries(Object.entries(JN7D).map(([a, b]) => [b, a]));
const JN7 = (im, n) => (n ? JN7N[im] : JN7D[im]) || im;
// iso 0 d'une ligne, lu avec l'altitude du lieu (z, m ; null si inconnue) et sa température :
// - il fait au moins 1 °C au lieu mais l'iso 0 serait au sol ou sous le lieu : impossible dans un même profil (désaccord entre modèles : température du
//   mélange, iso 0 d'IFS seul) -> « – » plutôt qu'un « sol » faux ;
// - « inversion » (air plus doux en altitude qu'au lieu, air froid piégé au sol) : voir inv7. L'iso 0 affiché est bien celui du haut (le 0 °C « libre »,
//   celui qui compte pour la neige et le gel en altitude), avec la mention « inversion » (détail du créneau, petit libellé sous la valeur de la ligne
//   Iso 0, « Plus de données » d'Heure par heure ; phrase du jour : voir resume7).
const iso7 = (o, z) => { const t = Math.round(o.t), v = o.z0; if (v == null) return { v: null };
  if (t >= 1 && (v < 50 || (z != null && v < z - 200))) return { v: null, inc: 1 };
  return { v, inv: inv7(o.t, v, z) }; };
// inversion d'après la température au lieu (t, °C) et l'iso 0 (v, m) :
// - il gèle franchement au lieu (−1 °C ou moins, arrondi) et le 0 °C est au moins 200 m au-dessus : forcément plus doux entre les deux (règle d'avant,
//   seuil de 200 m demandé par Raph le 16/12 : Saint-Pierre-de-Chartreuse, 891 m, lundi 21 à 22 h, −1° au lieu et 0 °C vers 1 200 m) ;
// - sinon (au-dessus de −1 °C, demande de Raph du 18/12 : Saint-Pierre, jeudi 24, 1° et 0° au lieu, 0 °C vers 3 050 et 3 000 m, plus rien n'était signalé) :
//   la température ne baisse en moyenne que de INV7L (0,15 °C par 100 m) ou moins entre le lieu et l'iso 0, contre 0,65 en temps normal, et l'iso 0 est
//   au moins INV7H (800 m) au-dessus du lieu. Au-dessus d'une inversion l'air se refroidit d'au moins 0,5 °C par 100 m : une baisse moyenne aussi faible
//   sur toute la hauteur suppose une couche plus douce au-dessus du lieu (ou, au mieux, plus des deux tiers de la hauteur sans aucun refroidissement).
//   Seuil mesuré sur 7 runs d'IFS (profils de l'air libre des 43 stations de montagne, 27 864 cas, aucun plus doux en altitude, outils de
//   l'étude du 18/12) : 1 cas signalé de 0,15 à 0,25 (le même que la règle d'avant), 14 à 0,3 ; une marge fixe au-dessus de l'iso 0 « normal »
//   (lieu + t / 0,0065 + 300, 500 ou 800 m) en signalait 763, 273 ou 93 (elle ne tient pas compte de la hauteur de la couche). 0,15 plutôt que 0,2 :
//   marge de plus contre les couches seulement stables (Strasbourg, jeudi 24 à 10 h : 2 °C et 0 °C vers 1 200 m, 0,19 °C / 100 m, n'est plus signalé).
//   Exemples : 8 °C à 891 m et 0 °C à 2 200 m (0,61 °C / 100 m) : non ; 6 °C à Lyon et 0 °C à 2 900 m (0,22) : non ; 1 °C à 891 m et 0 °C à 3 050 m : oui ;
//   1 °C à Lyon (186 m) et 0 °C à 1 800 m (0,06) : oui (l'iso 0 serait vers 350 m sans air plus doux au-dessus).
//   800 m au moins : sous la neige ou la pluie, l'air peut rester vers 0 °C jusqu'à 700-800 m sous l'iso 0 (couche de fonte), ce n'est pas une inversion.
const INV7L = .0015, INV7H = 800, inv7 = (t, v, z) => z != null && t != null && v != null && (Math.round(t) <= -1 ? v >= z + 200 : v - z >= INV7H && t <= INV7L * (v - z));
// variante « frise » : les créneaux du jour deviennent des colonnes, de gauche à droite (esprit météogramme) ; une vraie courbe de température,
// la pluie et la neige en barres, le vent (en couleur seulement si les rafales sont fortes), puis une ligne discrète : humidité, iso 0, pression.
// Échelle de température plus contrastée entre 0 et 15 °C (bleu, turquoise, vert, ocre, orange) que celle des cases colorées.
const ECF = [[-10, '#6A5BD6'], [-4, '#4B72E0'], [0, '#2C8FE8'], [4, '#16A6BC'], [8, '#34AC6A'], [10, '#97BE36'], [12, '#E2AC22'], [16, '#EB8A2A'], [21, '#E2612E'], [27, '#CB3A43'], [33, '#A3245A']];
const PLF = o => o.vg ? ['#E58AB5', '#A3245A'] : o.ne ? ['#9C7BFF', '#5B3FC4'] : ['#3A86E4', '#1F5FC4'];   // barre, chiffre : pluie bleue, neige lavande, pluie verglaçante rose
const opq7 = o => o.rq == null || o.rq >= 70 ? 1 : o.rq >= 40 ? .62 : .38;   // barre plus pâle quand la pluie est peu probable
// sous la valeur, petit libellé « inversion » quand l'air est plus doux en altitude (voir iso7)
const Iso7 = ({ o, z }) => { const r = iso7(o, z);
  return html`<span title=${r.inc ? 'Iso 0 incertain : les modèles ne s’accordent pas' : r.inv ? 'Inversion : plus doux en altitude qu’au sol' : undefined}>${r.v == null ? '–' : r.v < 50 ? 'sol' : NBm(Math.round(r.v / 50) * 50)}</span>${r.inv && html`<small class="t7iv"><span class="vh">, </span>inversion</small>`}`; };   // en mètres (unité dans l'intitulé de la ligne)
// iso 0 utile ce jour-là ? Masqué quand, sur tout le jour, il reste au moins ISO7M mètres au-dessus du lieu (altitude z, 0 si inconnue) : la neige tombe
// en général 300 à 500 m sous l'iso 0 (jusqu'à 700-800 m sous une forte averse) et l'iso 0 peut baisser de quelques centaines de mètres entre deux
// créneaux ; à 1 500 m au-dessus, ni neige ni gel ne concernent le lieu. Gardé dès qu'il descend, et en montagne (le lieu est plus haut, l'iso 0 plus près).
// Jour sans iso 0 connu : ligne masquée aussi (elle n'aurait que des « – »).
const ISO7M = 1500, iso7u = (L, z) => L.some(o => o.z0 != null && o.z0 < (z || 0) + ISO7M);
// région de montagne (demande de Raph : l'iso 0 n'y est jamais masqué) : lieu à 600 m ou plus, ou une commune à 900 m ou plus à moins de 20 km
// (Grenoble, Chambéry, Annecy, Clermont-Ferrand, Saint-Étienne oui ; Lyon, Valence, Pau, Brest non). Index des communes pas encore chargé : on ne masque pas.
const MONT7 = {}, mont7 = (c, z) => { if ((z ?? 0) >= 600) return true; if (!CI) return true; const k = c.id; if (k in MONT7) return MONT7[k];
  return (MONT7[k] = CI.some(x => x.k === 'c' && x.z != null && x.z >= 900 && Math.abs(x.la - c.la) < .2 && dkm(c.la, c.lo, x.la, x.lo) < 20)); };
const GT7 = html`<svg class="t7gt" width="7" height="10" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5.5C5 2.9 6.6 4.8 6.6 6.7a3.1 3.1 0 0 1-6.2 0C.4 4.8 2 2.9 3.5.5z" fill="currentColor"/></svg>`;
// détail d'un créneau (colonne touchée, cliquée ou survolée) : tout ce que la colonne résume, en mots. b : fourchette [bas, haut] ou null
const hh7 = h => h === 0 ? 'minuit' : h + NB + 'h', DE7 = ['du nord', 'de nord-est', 'd’est', 'de sud-est', 'du sud', 'de sud-ouest', 'd’ouest', 'de nord-ouest'];   // « vent du nord », « vent de sud-ouest »
const Det7 = ({ o, n, z, b, jn }) => { const r = iso7(o, z), q = o.rq != null ? Math.round(o.rq / 10) * 10 : null, y = o.R >= .2, f = (o.h + o.st) % 24, ct = PLF(o)[1];
  const pl = y ? html`<b style=${`color:${ct}`}>${mm7(o)}</b> de ${hh7(o.h)} à ${hh7(f)}${q != null ? html`<br/>probabilité ${q}${NB}%` : ''}` : html`rien de prévu${q != null && q >= 10 ? html`<br/>probabilité ${q}${NB}%` : ''}`;
  const L = [['Température', html`<b>${fr(o.t)}°</b>${o.f != null ? ` · ressenti ${fr(o.f)}°` : ''}${b ? html`<br/><small>entre ${fr(Math.round(b[0]))} et ${fr(Math.round(b[1]))}° selon les modèles</small>` : ''}`],
    [o.vg ? 'Pluie verglaçante' : o.ne ? 'Neige' : 'Pluie', pl],
    ['Vent', html`${o.w < 2 ? 'presque nul' : html`${o.a != null ? `${DE7[Math.round(o.a / 45) % 8]}, ` : ''}<b>${o.w}${NB}km/h</b>`}<br/>rafales ${o.gu}${NB}km/h`],
    r.v != null ? ['Iso 0', html`${z07(r.v)}${r.inv ? html`<br/><small>inversion : plus doux en altitude</small>` : ''}`] : r.inc ? ['Iso 0', 'incertain (les modèles ne s’accordent pas)'] : null,
    o.pm != null ? ['Pression', `${Math.round(o.pm)}${NB}hPa`] : null,
    o.nb != null ? ['Nuages bas', `${o.nb}${NB}%`] : null].filter(Boolean);
  return html`<p class="t7bt">${jn}, ${hh7(o.h)}</p><p class="t7bc"><${Ic} n=${n} s=${22} a=""/>${CIEL[n] || ''}</p><dl>${L.map(([a, v]) => html`<dt>${a}</dt><dd>${v}</dd>`)}</dl>`; };
// tr : fenêtre de température du jour { lo, hi, sp } (sp : hauteur de la courbe, en pas de --t7k, voir Tab7J) ; mt : heure actuelle (heure décimale) si ce jour est aujourd'hui
// bd : fourchette de chaque créneau [bas, haut] (°C) ou null (voir Tab7J) ; jn : nom du jour (titre du détail)
// MAQUETTE ?lpn=1 (demande de Raph) : la limite pluie-neige quitte le dessous des barres pour une ligne « Neige dès », juste au-dessus de « Iso 0 ».
// Seulement quand il tombe quelque chose (comme l'ancien ✱) ; sinon un tiret discret. Située par rapport au lieu, avec la même règle que le picto
// et la quantité du créneau (o.ne : surtout de la neige au lieu ; o.me : pluie et neige mêlées ; sinon de la pluie au lieu) :
// n = il neige au lieu (case lavande, flocon) ; m = mêlée (lavande plus pâle) ; p = pluie au lieu, limite au-dessus (chiffre gris).
// Le chiffre (o.lb, lim7 brute) ne s'écrit que s'il change d'au moins NL7P mètres depuis le dernier écrit du jour, au premier créneau où il tombe
// quelque chose et à chaque passage sous / au-dessus du lieu ; sinon un trait de continuité. Pluie au lieu avec une limite inconnue, sous le lieu
// (contraire au picto) ou à plus de LN7M au-dessus : tiret, comme l'ancien ✱ qui ne s'affichait pas. Aucune valeur estimée en plus de lim7.
// choix de Raph (17/12) : ligne « Neige dès » par défaut ; ?lpn=0 : ancien ✱ sous les barres
// 17/12 (Raph) : le chiffre s'écrit dans chaque case où il tombe quelque chose (le trait de continuité n'était pas compris) : NL7P = 0
const LPN1 = QS.get('lpn') !== '0', NL7P = 0;
const nl7 = (L, z, nm) => { if (z == null) return null; let lw = null, ls = null, ok = false; const lieu = nm ? `${nm} (${NBm(z)}${NB}m)` : `le lieu (${NBm(z)}${NB}m)`;
  const r = L.map(o => { if (!(o.R >= .2) || o.vg) return { k: 'x', t: o.vg ? 'pluie verglaçante' : 'rien ne tombe' };
    const v = o.lb, s = o.ne ? 'n' : o.me ? 'm' : 'p';
    if (s === 'p' && (v == null || v <= z || v - z > LN7M)) return { k: 'x', t: 'pluie, limite non indiquée' };
    const nv = s === 'n' ? (v != null && v <= z ? v : null) : v;   // neige au lieu : chiffre seulement s'il est bien sous le lieu
    const t = s === 'n' ? (nv != null ? `neige dès ${NBm(nv)}${NB}m, sous ${lieu} : il y neige` : `il neige à ${lieu}`)
      : s === 'm' ? `pluie et neige mêlées à ${lieu}${nv != null ? `, neige dès ${NBm(nv)}${NB}m` : ''}` : `neige dès ${NBm(nv)}${NB}m, au-dessus de ${lieu}`;
    ok = true; const w = nv != null && (lw == null || (s === 'p') !== (ls === 'p') || Math.abs(nv - lw) >= NL7P);   // passage sous / au-dessus du lieu : réécrit
    if (w) lw = nv; ls = s; return { k: s, v: nv, w, t }; });
  r.forEach((x, i) => { x.a = !i || r[i - 1].k !== x.k; x.e = i === r.length - 1 || r[i + 1].k !== x.k; });   // début et fin d'une suite de cases de même couleur (bande continue)
  return ok ? r : null; };
const nlC7 = x => x.k === 'x' ? html`<span class="t7nd" aria-hidden="true">–</span><span class="vh">${x.t}</span>`
  : html`<span class="t7nb" title=${x.t}><span aria-hidden="true">${x.k !== 'p' && FLK7}${x.w ? NBm(x.v) : x.v != null && x.k === 'p' && html`<i class="t7nc"/>`}</span><span class="vh">${x.t}</span></span>`;
const Tab7 = ({ L, nu, z, tr, k, al, mt, mo, bd, jn, nm }) => { const N = L.length, { lo, hi, sp } = tr, F = t => cl((hi - t) / (hi - lo), 0, 1);
  // pc : un risque en % sous une barre de pluie ; pq : un risque sans pluie prévue (petite goutte) ; sec : ni l'un ni l'autre
  const nt = L.map(o => nt7(o, nu)), rs = L.some(o => o.f != null && o.t - o.f >= 3), pl = L.some(o => o.R >= .2), pc = L.some(o => o.R >= .2 && rq7(o) != null), pq = L.some(o => o.R < .2 && rq7s(o) != null), sec = !pl && !pq, iso = mo || iso7u(L, z), ln = L.some(o => o.ln != null);
  // créneau en cours (aujourd'hui seulement) : le dernier qui commence avant l'heure actuelle
  const NL = LPN1 && mo ? nl7(L, z, nm) : null;   // maquette ?lpn=1 : ligne « Neige dès » (voir nl7)
  const im = mt == null ? -1 : Math.max(0, L.reduce((a, o, j) => o.h <= mt ? j : a, -1));
  const cc = (i, x = '') => 't7c' + (nt[i] ? ' t7nu' : '') + (i === im ? ' t7mt' : '') + x, C = (i, x, c = '') => html`<span role="cell" class=${cc(i, c)}>${x}</span>`;
  // ressenti (rs) : sa propre ligne sous la courbe, « Ressenti » écrit une fois en haut à gauche, la valeur seule sous chaque créneau, quand elle s'écarte d'au moins 3° de la température
  // (avant : « ress. −24° » sous chaque point, illisible sur mobile : les libellés se chevauchaient dès deux chiffres et le signe moins)
  // intitulé de ligne : toujours lu par les lecteurs d'écran ; à l'écran, seulement une petite légende en haut à gauche quand la ligne a besoin de son unité
  const R = (c, h, x, vu) => html`<div role="row" class=${'t7fl ' + c}><span role="rowheader" class=${vu ? 't7lb' : 'vh'}>${h}</span>${x}</div>`;
  const pts = L.map((o, i) => [(i + .5) * 100, F(o.t) * 100]), d = curve(pts), g = 't7g' + k;
  // bande de fourchette : haut de gauche à droite, puis bas de droite à gauche (mêmes courbes lissées que la température)
  const bp = bd && N > 1 ? curve(bd.map((b, i) => [(i + .5) * 100, F(b[1]) * 100])) + curve(bd.map((b, i) => [(i + .5) * 100, F(b[0]) * 100]).reverse()).replace(/^M/, 'L') + 'Z' : null;
  // détail d'un créneau : sel (colonne montrée), pin (gardé ouvert : touché, cliqué ou clavier ; sinon simple survol à la souris), fo (colonne qui reçoit le clavier)
  const [sel, setSel] = useState(null), [pin, setPin] = useState(false), [fo, setFo] = useState(0), wr = useRef(null), ov = useRef(null), bu = useRef(null), tf = useRef(0), bid = 't7b-' + k;
  // survol à la souris : sur un vrai mouvement (pointermove ; un défilement à la molette fait passer les colonnes sous le pointeur sans en ouvrir le détail) ;
  // fermé à la souris (croix, ou clic sur la colonne ouverte) : la colonne qui se retrouve sous le pointeur ne rouvre pas aussitôt la bulle
  const ferme = s => { setSel(null); setPin(false); if (s) tf.current = Date.now(); };
  useEffect(() => { if (sel == null) return; const pd = e => { if (wr.current && !wr.current.contains(e.target)) ferme(); }, kd = e => { if (e.key === 'Escape') ferme(); };
    document.addEventListener('pointerdown', pd, true); document.addEventListener('keydown', kd); return () => { document.removeEventListener('pointerdown', pd, true); document.removeEventListener('keydown', kd); }; }, [sel]);
  // bulle à côté de la colonne (à droite, sinon à gauche, sinon par-dessus), sous la ligne des icônes, sans sortir du cadre du jour
  htmPreact.useLayoutEffect(() => { const w = wr.current, b = bu.current, bt = ov.current && sel != null ? ov.current.children[sel] : null; if (!w || !b || !bt) return;
    const rw = w.getBoundingClientRect(), rc = bt.getBoundingClientRect(), fi = w.querySelector('.t7fi'), W = w.clientWidth, Hh = w.clientHeight, BW = b.offsetWidth, BH = b.offsetHeight, x0 = rc.left - rw.left, x1 = rc.right - rw.left;
    let x = x1 + 3; if (x + BW > W - 3) { x = x0 - 3 - BW; if (x < 3) x = cl((x0 + x1 - BW) / 2, 3, W - BW - 3); }
    const y = cl(fi ? fi.getBoundingClientRect().bottom - rw.top + 2 : 4, 3, Math.max(3, Hh - BH - 3)); b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px'; }, [sel, pin]);
  const vise = j => { if (sel === j && pin) ferme(1); else { setSel(j); setPin(true); setFo(j); } };
  const clav = (e, j) => { const n = e.key === 'ArrowRight' ? j + 1 : e.key === 'ArrowLeft' ? j - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? N - 1 : null; if (n == null) return; e.preventDefault();
    const q = cl(n, 0, N - 1); setFo(q); if (sel != null) setSel(q); const b = ov.current && ov.current.children[q]; if (b) b.focus(); };
  // dégradé de gauche à droite, à la couleur de chaque point (un dégradé vertical « userSpaceOnUse » se dérègle dans Chrome avec un trait d'épaisseur constante)
  const gr = html`<linearGradient id=${g} x1="0" x2="1" y1="0" y2="0">${L.map((o, i) => html`<stop offset=${N > 1 ? i / (N - 1) : 0} stop-color=${ech7(ECF, o.t)}/>`)}</linearGradient>`;
  return html`<div class="t7fw" ref=${wr}><div class="t7fr" role="table" aria-label=${al} style=${`--n:${N}`}>
    ${R('t7fh', 'Heure', L.map((o, i) => html`<span role="columnheader" class=${cc(i)}>${o.h}${NB}h${i === im && html`<span class="vh"> (en ce moment)</span>`}</span>`))}
    ${R('t7fi', 'Temps', L.map((o, i) => { const n = JN7(o.im, nt[i]), rk = rk7(o), ic = html`<${Ic} n=${n} s=${40} a=${(CIEL[n] || '') + (rk ? `, risque de ${rk === 'n' ? 'neige' : 'pluie'} ${rq7s(o)}${NB}%` : '')} v=${o.gu >= VF}/>`;
      return C(i, rk ? html`<span class="t7ri">${ic}${RK7[rk]}</span>` : ic); }))}
    <div role="row" class="t7fl t7ft" style=${`--sp:${sp.toFixed(2)}`}><span role="rowheader" class="vh">Température${bp ? ', avec la fourchette selon les modèles' : ''}</span>${L.map((o, i) => html`<span role="cell" class=${cc(i)}><span class="t7tp" style=${`--f:${F(o.t).toFixed(3)}`}><b>${fr(o.t)}°</b><i style=${`background:${ech7(ECF, o.t)}`}/></span></span>`)}
      <span class="t7cz" aria-hidden="true">${N > 1 && html`${bp ? html`<svg viewBox=${`0 0 ${N * 100} 100`} preserveAspectRatio="none"><defs>${gr}</defs><path class="t7bd" d=${bp} fill=${`url(#${g})`}/></svg>` : html`<svg class="t7ca" viewBox=${`0 0 ${N * 100} 100`} preserveAspectRatio="none"><defs>${gr}</defs><path d=${d + `L${pts[N - 1][0]} 100L${pts[0][0]} 100Z`} fill=${`url(#${g})`} fill-opacity=".16"/></svg>`}
        <svg viewBox=${`0 0 ${N * 100} 100`} preserveAspectRatio="none"><path d=${d} fill="none" stroke=${`url(#${g})`} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`}</span></div>
    ${rs && R('t7fs', 'Ressenti', L.map((o, i) => C(i, o.f != null && o.t - o.f >= 3 ? html`<span class="t7rs">${fr(o.f)}°</span>` : html`<span class="vh">proche de la température</span>`)), 1)}
    ${R('t7fp' + (pc ? ' pc' : '') + (!pl && pq ? ' pq' : '') + (sec ? ' sec' : '') + (ln && !LPN1 ? ' nl7' : ''), 'Pluie ou neige', html`${L.map((o, i) => { const q = rq7(o), [cb, ct] = PLF(o), y = o.R >= .2, iv = o.R / Math.max(1, o.st);
      return C(i, y ? html`<b style=${`color:${ct}`}>${mm7(o)}</b><i style=${`height:${Math.round(4 + 26 * Math.min(1, Math.sqrt(iv / 3)))}px;background:${cb};opacity:${opq7(o)}`}/>${q != null && html`<small><span class="vh">risque </span>${q}${NB}%</small>`}${o.ln != null && !LPN1 && html`<span class="t7ln" title=${`Neige dès ${NBm(o.ln)} m`}>${FLK7}<span class="vh">neige dès </span>${NBm(o.ln)}<span class="vh"> m</span></span>`}`
        : rq7s(o) != null ? html`<span class="t7pq">${GT7}<span class="vh">pas de pluie prévue, risque </span>${rq7s(o)}${NB}%</span>` : html`<span class="vh">sec</span>`); })}
      ${sec && html`<span class="t7sec" aria-hidden="true">Pas de pluie</span>`}`)}
    ${R('t7fv', html`Vent <small>km/h</small>`, L.map((o, i) => C(i, html`<span class="nw">${o.a != null && html`<${Fl} a=${o.a}/>`}<b>${o.w}</b></span>${o.gu >= 40 ? html`<b class=${'t7rb' + (o.gu >= 70 ? ' g2' : '')}><i class="rafl">raf.</i>${o.gu}</b>` : html`<small class="t7rf">raf. ${o.gu}</small>`}`)), 1)}
    ${NL && R('t7fg t7fn', html`Neige dès <small>m</small>`, NL.map((x, i) => C(i, nlC7(x), (x.k === 'n' ? ' t7ns' : x.k === 'm' ? ' t7nm' : '') + (x.a ? ' t7na' : '') + (x.e ? ' t7ne' : ''))), 1)}
    ${iso && R('t7fg', html`Iso 0 <small>m</small>`, L.map((o, i) => C(i, html`<${Iso7} o=${o} z=${z}/>`)), 1)}
    ${R('t7fg t7fz', html`Pression <small>hPa</small>`, L.map((o, i) => C(i, o.pm == null ? '–' : Math.round(o.pm))), 1)}</div>
    <div class="t7ov" ref=${ov} style=${`--n:${N}`} onPointerLeave=${e => e.pointerType === 'mouse' && !pin && sel != null && ferme()}>${L.map((o, j) => html`<button type="button" class=${'t7ob' + (sel === j ? ' on' : '')} tabindex=${j === (sel ?? fo) ? 0 : -1}
      aria-label=${`Détail de ${o.h}${NB}h`} aria-expanded=${sel === j} aria-controls=${bid} onPointerMove=${e => e.pointerType === 'mouse' && !pin && sel !== j && Date.now() - tf.current > 400 && setSel(j)} onClick=${() => vise(j)} onKeyDown=${e => clav(e, j)}/>`)}</div>
    <div class=${'t7bu' + (pin ? ' pin' : '')} id=${bid} ref=${bu} role="group" aria-label=${sel != null ? `Détail : ${jn}, ${L[sel].h}${NB}h` : undefined} hidden=${sel == null}>${sel != null && html`<${Det7} o=${L[sel]} n=${JN7(L[sel].im, nt[sel])} z=${z} b=${bd && bd[sel]} jn=${jn}/>
      <button type="button" class="t7bx" aria-label="Fermer le détail" onClick=${() => { const j = sel; ferme(1); const b = ov.current && ov.current.children[j]; if (b) b.focus(); }}>×</button>`}</div></div>`; };
// légende du tableau : repliée derrière « Comment lire ce tableau ? » (audit du 16/12 : un paragraphe de 17 lignes sur mobile), en courte liste ; rien n'est retiré
const LEG7SW = c => html`<i class="t7lsw" style=${`background:${c}`} aria-hidden="true"/>`;
const LEG7 = html`<details class="t7leg t7lg"><summary>Comment lire ce tableau ?</summary><ul>
  <li><b>Courbe</b> : température à l’heure indiquée, à la même échelle tous les jours (un degré a partout la même hauteur).</li>
  <li><b>Ressenti</b> (ligne sous la courbe) : température ressentie avec le vent, quand elle est d’au moins 3° plus froide.</li>
  <li>${LEG7SW('#4E8FEA')}${LEG7SW('#B7A2FF')}<b>Barres</b> : pluie sur le créneau (bleu) ou neige en cm (lavande), plus pâles quand elle est peu probable ; risque en % quand il est incertain.</li>
  <li><b>Petite goutte</b> : risque de pluie alors que rien n’est prévu (dès 50${NB}%, écrit dans la ligne pluie).</li>
  ${LPN1 ? html`<li><b>Neige dès</b> (régions de montagne) : altitude à partir de laquelle il tombe surtout de la neige, écrite à chaque créneau où il tombe quelque chose ; <b>case lavande avec un flocon</b> : il neige au niveau du lieu (plus pâle : pluie et neige mêlées).</li>` : html`<li><b>Flocon</b> (régions de montagne) : « neige dès », en mètres, altitude à partir de laquelle il tombe surtout de la neige ; pluie et neige mêlées sur environ 250${NB}m en dessous, pluie plus bas (d’après AROME tant qu’il la donne, environ deux jours, puis estimée 300 à 375${NB}m sous l’iso 0).</li>`}
  <li><b>Vent</b> : moyen et rafales en km/h (flèche : vers où il souffle), en couleur dès 40${NB}km/h de rafales.</li>
  <li><b>Iso 0</b> : altitude où l’air passe sous 0${NB}°C, montrée seulement quand elle passe à moins de 1${NB}500${NB}m au-dessus du lieu ; « inversion » dessous : il fait plus doux en altitude qu’au lieu (air froid piégé au sol), qu’il gèle ou non au lieu.</li>
  <li><b>Pression</b> : au niveau de la mer (hPa).</li>
  ${NUV === 'a' && html`<li>${LEG7SW('#7D8696')}${LEG7SW('#AEBCD3')}<b>Nuages</b> : part du ciel couverte ; foncé, les nuages qui cachent le soleil (bas et moyens), clair, le voile d’altitude qui le laisse passer.</li>`}${NUV === 'b' && html`<li><b>Nuages hauts, moyens, bas</b> : part du ciel couverte par chaque étage, en % ; plus la case est foncée, plus l’étage est couvert. Les nuages hauts (voiles d’altitude) laissent passer le soleil.</li>`}
  <li>${LEG7SW('#F0F2F8')}${LEG7SW('#FFF3DD')}<b>Colonnes</b> : teintées la nuit ; dorée pour le créneau en cours.</li>
  <li><b>Zone pâle autour de la courbe</b> : fourchette selon les modèles, montrée quand ils s’écartent d’au moins 3${NB}°C.</li>
  <li>Touche une colonne (ou passe la souris) pour le détail du créneau.</li></ul></details>`;
// jours 8 à 10 que le mélange de modèles ne couvre pas (collecte ancienne ou échéance manquante) : une ligne par jour, tendance seulement (mini, maxi, cumul, écart entre les scénarios de l'ensemble)
const TendJ = ({ T }) => html`<div class="t7d t7td">${T.map(o => { const t = o.t; return html`<div class="t7jh t7th"><span class="t7jd"><b>${MAJ(o.p.j)} ${o.p.d}</b><small class="t7f"><i style="background:#D9653B"/>tendance</small></span>
  <span class="t7jx">${t ? html`${t.x}${t.sp != null && isFinite(t.sp) && html` <span class="t7sp">· écart entre scénarios ±${NB}${t.sp}°</span>`}` : 'Pas de prévision disponible pour ce jour'}</span>
  <span class="t7ti">${t ? html`<${Ic} n=${t.im} s=${32}/>` : ''}</span><span class="t7jm">${t ? html`<span class="mu">${fr(t.lo)}°</span> / <b>${fr(t.hi)}°</b>${t.R >= 1 ? html`<br/><b class=${t.ne ? 'qn' : 'qp'}>${t.mx ? 'jusqu’à ' : ''}${cu(t.R)}${NB}${t.ne ? 'cm' : 'mm'}</b>` : ''}` : '–'}</span></div>`; })}</div>`;
/* ---------- les prochains jours en graphique (bouton à droite du titre) : panneaux superposés sur le même axe du temps, comme un météogramme ----------
   De maintenant à la fin du 10e jour, avec les mêmes données que le tableau : heure par heure (AROME) tant que le tableau l'utilise, puis le mélange
   de modèles toutes les 3 h et 6 h. Rien au-delà du dernier jour du tableau. Une courbe par série, une échelle par panneau (jamais deux échelles sur un panneau). */
const G10K = 'embellie-graphe10', G10D = ['t', 'r', 'p'];   // séries cochées par défaut : température, pluie, pression
// maquette ?g10=1 (17/12, demandée par Raph) : fourchette des versions d'ensemble (température, cumul), pluie et neige séparées, fond plus calme,
// iso 0 et limite pluie-neige face à l'altitude du lieu. Sans le paramètre, rien ne change.
// choix de Raph (17/12) : nouvelle version du graphique (incertitude, pluie/neige, fond, altitude) et retouches (bulle, pression, une courbe sur mobile) par défaut ; ?g10=0 : ancien graphique
const G10V2 = QS.get('g10') !== '0', G10NG = '#8E6CF0';
const G10S = [   // clé, nom, panneau, couleur, trait pointillé
  ['t', 'Température', 'temp', '#E07A2E'], ['f', 'Ressenti', 'temp', '#9A3412', 1], ['r', 'Pluie', 'pluie', '#3A86E4'], ['q', 'Cumul', 'cumul', '#1F5FC4'],
  ['p', 'Pression', 'pres', '#7A5CC0'], ['w', 'Vent', 'vent', '#2E9E6B'], ['g', 'Rafales', 'vent', '#D9653B', 1], ['c', 'Nuages', 'ciel', '#8D99AE'], ['h', 'Humidité', 'ciel', '#1A8F96', 1], ['z', 'Iso 0 °C', 'iso', '#4F5FD0']];
const G10P = { temp: ['Températures', '°C', 150], pluie: ['Pluie et neige', 'mm/h', 104], cumul: ['Cumul depuis maintenant', 'mm', 92], pres: ['Pression au niveau de la mer', 'hPa', 104],
  vent: ['Vent et rafales', 'km/h', 116], ciel: ['Nuages et humidité', '%', 92], iso: ['Iso 0 °C', 'm', 96] };
const G10L = () => { try { const a = JSON.parse(localStorage.getItem(G10K)); if (Array.isArray(a) && a.every(k => G10S.some(s => s[0] === k))) return a; } catch { } return G10M ? G10D.filter(k => k !== 'p') : G10D; };
// maquette ?g10=6 (Raph, 17/12) : bulle lisible (« Pas de pluie (6 h) », « 2,4 mm en 6 h »), pression décochée par défaut, sur mobile une seule courbe à la fois, plus haute
const G10M = QS.get('g10') !== '0', G10MK = 'embellie-graphe10-m', G10MN = { z: 'Altitude du 0 °C' };
// les points : reste d'aujourd'hui en AROME, puis chaque jour du tableau avec la même source que lui ; dt : durée du pas (h), pluie sur [t, t + dt]
const g10res = (t, v) => t <= 10 && v > 4.8 ? Math.min(t, 13.12 + .6215 * t + (.3965 * t - 11.37) * Math.pow(v, .16)) : t;   // ressenti non arrondi (même formule que le tableau)
const g10pts = (S, c) => { const J = D.jours, s = S, pts = [], h0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), vj = (a, i) => a && a[c.i] && a[c.i][i] != null && isFinite(a[c.i][i]) ? a[c.i][i] : null;
  const va = (a, k) => a && a[k] != null && isFinite(a[k]) ? a[k] : null, it = J ? J.pas.map(p => Date.parse(J.run) + p * 36e5) : [];
  const pA = k => { const t = ms(k); if (pts.length && t <= pts[pts.length - 1].t) return; pts.push({ t, dt: 1, T: va(s.tt, k), F: va(s.tt, k) != null && va(s.w, k) != null ? g10res(s.tt[k], s.w[k]) : null, R: s.r[k] || 0, Sn: Math.min(s.r[k] || 0, s.n[k] || 0), W: va(s.w, k), G: va(s.g, k), A: va(s.a, k), C: s.c[k] != null ? s.c[k] * 100 : null, H: va(s.h, k), P: va(s.pm, k), Z: va(s.z0, k), A1: 1, k, Rq: s.pp && s.pp[k] != null ? s.pp[k] : s.pq && s.pq[k] != null ? s.pq[k] : null }); };
  const pI = i => { const t = it[i]; if (pts.length && t <= pts[pts.length - 1].t) return; const T = vj(J.t, i), W = vj(J.w, i), tp = J.tp[c.i], R = r1(Math.max(0, ((i + 1 < tp.length ? tp[i + 1] : tp[i]) ?? 0) - (tp[i] ?? 0)));
    pts.push({ t, dt: ((it[i + 1] ?? it[i] + (it[i] - it[i - 1])) - t) / 36e5, T, F: T != null && W != null ? g10res(T, W) : null, R, Sn: T != null && T < .8 ? R : 0, W, G: vj(J.g, i + 1) ?? vj(J.g, i), A: vj(J.a, i), C: vj(J.c, i), H: vj(J.h, i), P: vj(J.pm, i), Z: vj(J.z0, i), ji: i }); };
  const auj = P(h0).k; for (let k = h0; k < N && P(k).k === auj; k++) pA(k);
  // jour AROME complété en fin de journée par le mélange (d.v.dt) : ses heures AROME puis les pas suivants du mélange (pI ignore ceux d'avant le dernier point)
  for (const d of [...S.week, ...(S.jx || [])]) { if (/AROME/.test(d.src)) { for (let k = 0; k < N; k++) if (P(k).k === d.p.k) pA(k); } if ((!/AROME/.test(d.src) || d.v.dt) && J) it.forEach((t, i) => { if (i && paris(t).k === d.p.k) pI(i); }); }
  let q = 0; for (const o of pts) { q += o.R; o.Q = r1(q); }
  return pts; };
// graduations « rondes » (1, 2, 2,5, 5 × 10^n) entre lo et hi
const g10tk = (lo, hi, n = 4) => { const r = (hi - lo) / n, m = Math.pow(10, Math.floor(Math.log10(r))), st = [1, 2, 2.5, 5, 10].map(x => x * m).find(x => x >= r) || 10 * m, a = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9; v += st) a.push(Math.round(v * 1000) / 1000); return a; };
const g10f = (v, d = 0) => v == null ? '–' : fr(d ? r1(v) : Math.round(v));
// valeurs d'un point pour l'info-bulle
const G10V = { t: o => g10f(o.T) + NB + '°C', f: o => g10f(o.F) + NB + '°C', r: o => (o.R >= .05 ? fr(r1(o.R)) + NB + 'mm' + (o.Sn > o.R * .5 ? ' (neige)' : '') : 'sec') + (o.dt > 1 ? ` en ${o.dt}${NB}h` : ''), q: o => fr(o.Q) + NB + 'mm', p: o => g10f(o.P) + NB + 'hPa',
  w: o => g10f(o.W) + NB + 'km/h', g: o => g10f(o.G) + NB + 'km/h', c: o => g10f(o.C) + NB + '%', h: o => g10f(o.H) + NB + '%', z: o => o.Z == null || (o.T != null && Math.round(o.T) >= 1 && o.Z < 50) ? '–' : z07(o.Z) };   // jamais « sol » quand il fait au moins 1 °C (voir iso7)
const G10V6 = { ...G10V, r: o => o.R >= .05 ? fr(r1(o.R)) + NB + 'mm' + (o.Sn > o.R * .5 ? ' de neige (en eau)' : '') + (o.dt > 1 ? ` en ${o.dt}${NB}h` : '') : 'Pas de pluie' + (o.dt > 1 ? ` (${o.dt}${NB}h)` : '') };
const G10I = html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M6.5 15.5l4-5 3.5 3 5-7"/></svg>`;
const G10T = html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M3.5 14.8h17M9.5 9.5V20"/></svg>`;
// --- maquette ?g10=1 ---
// fourchette : versions d'ensemble (scLieuM, comme les scénarios) aux échéances de 6 h, seulement après l'heure par heure d'AROME (sinon 24 h) ;
// température : chaque échéance recalée sur notre courbe (médiane des versions = notre valeur, comme les scénarios recalent sur maxi et mini) ;
// cumul : ce que les versions ajoutent à partir de ce moment, posé sur notre cumul à ce moment (jamais de valeur sans versions derrière)
const g10interp = (pts, t, f) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (t >= a.t && t <= b.t) { const u = f(a), v = f(b); return u == null || v == null ? null : u + (v - u) * (t - a.t) / (b.t - a.t); } } return null; };
function g10v2(S, c, pts, E) {
  const t0 = pts[0].t, l = pts[pts.length - 1], tN = l.t + l.dt * 36e5, h1 = pts.find(q => q.dt > 1), tS = h1 ? h1.t : t0 + 24 * 36e5, out = { bt: [], bq: [], M: 0, src: '', qs: [], ln: [], pas: [], z: zde(c) };
  // pluie et neige : cumul de neige (eau) et centimètres, pas à pas
  let qs = 0, qc = 0; out.cm = []; pts.forEach(q => { qs += q.Sn || 0; qc += (q.Sn || 0) * CMM(q.T); out.qs.push(r1(qs)); out.cm.push(qc); });
  // changements de pas de la prévision (1 h → 3 h → 6 h)
  pts.forEach((q, j) => { if (j && Math.round(q.dt) !== Math.round(pts[j - 1].dt) && q.dt > 1 && j < pts.length - 1) out.pas.push([q.t, Math.round(q.dt)]); });
  // limite pluie-neige : même source que « Neige dès » (heures AROME : hpVal ; pas du mélange : l7 de la collecte, sinon iso 0 − 300 / 375 m), quand il tombe quelque chose
  const J = D.jours, L7 = J && J.l7 && J.l7[c.i] ? J.l7[c.i] : null;
  out.ln = pts.map(q => { if (out.z == null) return null; if (q.k != null) { if (!(q.R >= .1)) return null; const v = hpVal(S, c, q.k).ln; return v == null ? null : v; }
    if (!(q.R >= .2)) return null; const rh = q.R / q.dt, f = basI(-Infinity, q.Z, q.T, out.z, { r: rh, h: q.H }), v = L7 && L7[q.ji] != null ? capI(Math.max(L7[q.ji], f), q.Z, q.T, out.z) : q.Z != null ? q.Z - LNE(rh) : null;
    return v == null ? null : Math.max(0, rndI(v, f, 50)); });
  if (!E) return out;
  const M = E.M, T2 = Array.from({ length: M }, (_, m) => E.t2(m)), P6 = Array.from({ length: M }, (_, m) => E.p6(m));
  out.M = M; out.src = E.fam.map(f => f.nom).join(', ');
  E.T.forEach((t, e) => { if (t < tS || t > tN) return; const a = T2.map(x => x[e]).filter(isFinite); if (a.length < M * .6) return; const ours = g10interp(pts, t, q => q.T); if (ours == null) return;
    const off = ours - scMed(a); out.bt.push({ t, q: [.1, .25, .75, .9].map(p => scQ(a, p) + off) }); });
  const e0 = E.T.findIndex(t => t - 6 * 36e5 >= tS - 1); if (e0 >= 0) { const qa = t => { let v = 0; for (const q of pts) if (q.t + q.dt * 36e5 <= t + 1) v = q.Q; return v; }, base = qa(E.T[e0] - 6 * 36e5), cum = Array(M).fill(0);
    for (let e = e0; e < E.T.length && E.T[e] <= tN; e++) { for (let m = 0; m < M; m++) cum[m] = isFinite(P6[m][e]) && isFinite(cum[m]) ? cum[m] + Math.max(0, P6[m][e]) : NaN; const a = cum.filter(isFinite); if (a.length < M * .6) break;
      out.bq.push({ t: E.T[e], q: [.1, .25, .75, .9, .5].map(p => base + scQ(a, p)) }); }
    if (out.bq.length) out.bq.unshift({ t: E.T[e0] - 6 * 36e5, q: [base, base, base, base, base] });
    // v2 (17/12) : fourchette recalée sur notre cumul (écart des versions autour de leur médiane, comme la température), jamais sous ce qui est déjà tombé au départ
    out.bq = out.bq.map(b => { const ours = qa(b.t), off = ours - b.q[4]; return { t: b.t, q: b.q.slice(0, 4).map(v => Math.max(base, v + off)) }; }); }
  return out; }
// deux bandes (10-90 % claire, 25-75 % plus foncée), lissées comme les courbes
const g10bande = (B, X, Y, col) => { if (B.length < 2) return null; const z = (i, j) => { const top = B.map(b => [X(b.t), Y(b.q[j])]), bot = B.map(b => [X(b.t), Y(b.q[i])]).reverse(); return curve(top) + 'L' + curve(bot).slice(1) + 'Z'; };
  return html`<path d=${z(0, 3)} fill=${col} fill-opacity=".13"/><path d=${z(1, 2)} fill=${col} fill-opacity=".20"/>`; };
const g10op = q => q.Rq == null || q.Rq >= 70 ? 1 : q.Rq >= 40 ? .6 : .35;   // barre plus pâle quand la pluie est peu probable (risque PE-AROME, heures AROME seulement)
const g10at = (B, t) => { if (!B.length || t < B[0].t || t > B[B.length - 1].t) return null; for (let i = 0; i < B.length - 1; i++) if (t <= B[i + 1].t) { const a = B[i], b = B[i + 1], u = (t - a.t) / (b.t - a.t || 1); return a.q.map((v, j) => v + (b.q[j] - v) * u); } return B[B.length - 1].q; };
const G10V2V = {
  r: (o, j, V) => { const ps = o.dt > 1 ? ` en ${o.dt}${NB}h` : ''; if (!(o.R >= .05)) return 'pas de pluie' + ps; if (o.Sn > o.R * .5) { const cm = (o.Sn || 0) * CMM(o.T); return `${cm >= 1 ? fr(Math.round(cm)) : fr(r1(cm))}${NB}cm de neige${ps}`; } return fr(r1(o.R)) + NB + 'mm' + ps; },
  q: (o, j, V) => { const cm = V.cm[j]; return fr(o.Q) + NB + 'mm' + (cm >= .5 ? `, dont ${fr(Math.round(cm))}${NB}cm de neige` : ''); },
  z: (o, j, V) => G10V.z(o) + (V.ln[j] != null ? ` · neige dès ${NBm(V.ln[j])}${NB}m` : '') };
const g10bul = (q, j, V) => { const t = q.t + (q.dt > 1 ? q.dt * 18e5 : 0), bt = g10at(V.bt, q.t), bq = g10at(V.bq, q.t + q.dt * 36e5); if (!bt && !bq) return null;
  return html`<small class="g10-ve">Selon les ${V.M} versions${bt ? html`<br/>température : ${fr(Math.round(bt[0]))} à ${fr(Math.round(bt[3]))}${NB}°C` : ''}${bq ? html`<br/>cumul : ${fr(Math.round(bq[0]))} à ${fr(Math.round(bq[3]))}${NB}mm` : ''}</small>`; };
function Graphe10({ S, c }) {
  const pts = useMemo(() => g10pts(S, c), [S, c]), [ens, setEns] = useState(null), [on, setOn] = useState(G10L), [un, setUn] = useState(() => { try { return localStorage.getItem(G10MK) || 't'; } catch { return 't'; } }), [W, setW] = useState(0), [sel, setSel] = useState(null), [yb, setYb] = useState(0), cad = useRef(null), def = useRef(null), typ = useRef('mouse');
  // jour et nuit (pas de 10 min), minuits et heures rondes (heure de Paris)
  const fonds = useMemo(() => { const N1 = [], M = [], Hs = []; if (pts.length < 2) return { N1, M, Hs }; const t0 = pts[0].t, tN = pts[pts.length - 1].t + pts[pts.length - 1].dt * 36e5; let d0 = null;
    for (let t = t0; t <= tN; t += 6e5) { const j = jour(c, t); if (!j && d0 == null) d0 = t; if ((j || t + 6e5 > tN) && d0 != null) { N1.push([d0, j ? t : tN]); d0 = null; } }
    for (let t = Math.ceil(t0 / 36e5) * 36e5; t <= tN; t += 36e5) { const p = paris(t); if (p.h === 0) M.push([t, p]); else if (p.h % 6 === 0) Hs.push([t, p.h]); } return { N1, M, Hs }; }, [pts, c]);
  useEffect(() => { if (!G10V2 || c.la == null) return; let ok = true; scLieuM(c.la, c.lo).then(r => { if (ok) setEns(r); }); return () => { ok = false; }; }, [c.la, c.lo]);
  const V2 = useMemo(() => G10V2 && pts.length > 1 ? g10v2(S, c, pts, ens) : null, [S, c, pts, ens]);
  htmPreact.useLayoutEffect(() => { const e = cad.current; if (!e) return; const m = () => setW(e.clientWidth); m(); if (typeof ResizeObserver !== 'function') return; const o = new ResizeObserver(m); o.observe(e); return () => o.disconnect(); }, []);
  const coche1 = k => { setUn(k); try { localStorage.setItem(G10MK, k); } catch { } };
  const coche = k => { const a = on.includes(k) ? on.filter(x => x !== k) : G10S.map(s => s[0]).filter(x => x === k || on.includes(x)); setOn(a); try { localStorage.setItem(G10K, JSON.stringify(a)); } catch { } };
  if (pts.length < 2) return html`<p class="g10-vide">Pas de données à mettre en graphique pour le moment.</p>`;
  const t0 = pts[0].t, tN = pts[pts.length - 1].t + pts[pts.length - 1].dt * 36e5, nh = (tN - t0) / 36e5, AX = 40, mob = W < 700, vis = Math.max(120, W - AX), one = G10M && mob && QS.get('g10un') === '1';   // une courbe à la fois sur mobile : seulement en maquette ?g10un=1 (Raph, 18/12 : plusieurs courbes à la fois, comme avant)
  const ph = Math.max(mob ? 4.2 : 2.6, vis / nh), PW = Math.round(nh * ph), X = t => (t - t0) / 36e5 * ph;
  // panneaux affichés : ceux dont au moins une série est cochée (et disponible)
  const dispo = k => k === 'p' ? pts.some(o => o.P != null) : k === 'z' ? pts.some(o => o.Z != null) : k === 'h' ? pts.some(o => o.H != null) : true, un1 = dispo(un) && G10S.some(s => s[0] === un) ? un : 't', SV = G10S.filter(s => (one ? s[0] === un1 : on.includes(s[0])) && dispo(s[0]));
  const HD = 30, BT = 22, TB = V2 ? 26 : 22, GAP = V2 ? 18 : 10; let y = HD; const PN = Object.keys(G10P).filter(p => SV.some(s => s[2] === p)).map(p => { const h = (one ? Math.round(G10P[p][2] * 1.9) : G10P[p][2] + (mob ? 6 : 0)) + (V2 && p === 'iso' ? 30 : 0), tb = TB + (V2 && mob && p === 'cumul' ? 20 : 0), o = { p, y0: y + tb, h, tb, S: SV.filter(s => s[2] === p) }; y += tb + h + GAP; return o; });
  const HT = y - GAP + BT;
  // échelle de chaque panneau
  const ech = o => { const v = (k, f) => o.S.some(s => s[0] === k) ? pts.map(f).filter(x => x != null) : [], ex = a => [Math.min(...a), Math.max(...a)];
    if (o.p === 'temp') { const a = [...v('t', q => q.T), ...v('f', q => q.F)]; let [lo, hi] = ex(a); const m = (lo + hi) / 2; if (hi - lo < 6) { lo = m - 3; hi = m + 3; } if (V2 && V2.bt.length && o.S.some(s => s[0] === 't')) { lo = Math.min(lo, ...V2.bt.map(b => b.q[0])); hi = Math.max(hi, ...V2.bt.map(b => b.q[3])); } return [Math.floor(lo - 1), Math.ceil(hi + 1)]; }
    if (o.p === 'pluie') return [0, Math.max(1, ...pts.map(q => q.R / q.dt)) * 1.08];
    if (o.p === 'cumul') return [0, Math.max(2, pts[pts.length - 1].Q, ...(V2 ? V2.bq.map(b => b.q[3]) : [])) * 1.08];
    if (o.p === 'pres') { let [lo, hi] = ex(v('p', q => q.P)); const m = (lo + hi) / 2; if (hi - lo < 12) { lo = m - 6; hi = m + 6; } return [Math.floor(lo - 1), Math.ceil(hi + 1)]; }
    if (o.p === 'vent') return [0, Math.max(30, ...v('w', q => q.W), ...v('g', q => q.G)) * 1.08];
    if (o.p === 'ciel') return [0, 100];
    if (V2) { const a = [...v('z', q => q.Z), ...(V2.z != null ? [V2.z] : []), ...V2.ln.filter(x => x != null)]; if (a.length) { let [lo, hi] = ex(a); const e = Math.max(600, hi - lo); return [Math.max(0, Math.floor((lo - e * .3) / 100) * 100), Math.ceil((hi + e * .2) / 100) * 100]; } }
    return [0, Math.max(1000, ...v('z', q => q.Z), ...(V2 && V2.z != null ? [V2.z + 200, ...V2.ln.filter(x => x != null)] : [])) * 1.08]; };
  PN.forEach(o => { const [lo, hi] = ech(o); o.lo = lo; o.hi = hi; o.Y = v => o.y0 + o.h - (v - lo) / (hi - lo) * o.h; o.tk = g10tk(lo, hi, o.h > 120 ? 5 : o.h >= 100 ? 4 : 3).filter(v => v >= lo && v <= hi); });
  // dessin d'une série : courbe lissée, coupée là où la donnée manque
  const ligne = (o, f, col, pt) => { const seg = []; let a = []; for (const q of pts) { const v = f(q); if (v == null) { if (a.length) seg.push(a); a = []; } else a.push([X(q.t), o.Y(v)]); } if (a.length) seg.push(a);
    return seg.map(sg => html`<path d=${sg.length > 1 ? curve(sg) : `M${sg[0]}h1`} fill="none" stroke=${col} stroke-width=${pt ? 1.8 : 2.2} stroke-dasharray=${pt ? '5 4' : null} stroke-linecap="round" stroke-linejoin="round"/>`); };
  const corps = o => { const k = s => o.S.some(x => x[0] === s), b = o.y0 + o.h, out = [];
    if (o.p === 'temp' && V2 && k('t')) out.push(g10bande(V2.bt, X, o.Y, '#E07A2E'));
    if (o.p === 'temp') { if (o.lo < 0 && o.hi > 0) out.push(html`<line x1="0" x2=${PW} y1=${o.Y(0)} y2=${o.Y(0)} stroke="#5DA2EE" stroke-width="1.2" stroke-dasharray="3 3"/>`); if (k('f')) out.push(ligne(o, q => q.F, '#9A3412', 1)); if (k('t')) out.push(ligne(o, q => q.T, '#E07A2E')); }
    if (o.p === 'pluie') pts.forEach(q => { if (q.R < .05) return; const x = X(q.t), w = Math.max(1, q.dt * ph - (q.dt * ph > 4 ? 1.2 : .4)), yv = o.Y(q.R / q.dt); out.push(html`<rect x=${x + .3} y=${V2 ? Math.min(yv, b - 3) : yv} width=${w} height=${Math.max(V2 ? 3 : 1, b - yv)} rx=${w > 6 ? 2 : 0} fill=${q.Sn > q.R * .5 ? (V2 ? G10NG : '#9C7BFF') : '#3A86E4'} fill-opacity=${V2 ? g10op(q) : null}/>`); });
    if (o.p === 'cumul' && V2) {   // v2 : fourchette légère (8 versions sur 10, recalée sur notre cumul) bordée de deux fins pointillés ; notre cumul en trait net, bleu quand il monte avec la pluie, lavande avec la neige
      const B = V2.bq; if (B.length > 1) { const hi = B.map(b => [X(b.t), o.Y(b.q[3])]), lo = B.map(b => [X(b.t), o.Y(b.q[0])]);
        out.push(html`<path d=${curve(hi) + 'L' + curve(lo.slice().reverse()).slice(1) + 'Z'} fill="#1F5FC4" fill-opacity=".07"/>`, html`<path d=${curve(hi)} fill="none" stroke="#1F5FC4" stroke-opacity=".45" stroke-width="1" stroke-dasharray="2 3"/>`, html`<path d=${curve(lo)} fill="none" stroke="#1F5FC4" stroke-opacity=".45" stroke-width="1" stroke-dasharray="2 3"/>`);
        const d = B[B.length - 1], xd = X(d.t); if (xd > 60) out.push(html`<text x=${xd - 4} y=${o.Y(d.q[3]) - 4} text-anchor="end" class="g10-fo">${fr(Math.round(d.q[0]))} à ${fr(Math.round(d.q[3]))}${NB}mm selon les versions</text>`); }
      const an = [[0, o.Y(0)], ...pts.map(q => [X(q.t + q.dt * 36e5), o.Y(q.Q)])], sn = [[0, o.Y(0)], ...pts.map((q, j) => [X(q.t + q.dt * 36e5), o.Y(V2.qs[j])])];
      const ph = an.map((_, j) => { if (!j) return 0; const dq = pts[j - 1].Q - (j > 1 ? pts[j - 2].Q : 0), ds = V2.qs[j - 1] - (j > 1 ? V2.qs[j - 2] : 0); return dq > .02 ? (ds >= dq * .5 ? 1 : 0) : -1; }); const p1 = ph.slice(1).find(v => v >= 0) || 0; ph.forEach((v, j) => { if (v < 0) ph[j] = j > 1 ? ph[j - 1] : p1; });
      let run = [an[0]], cur = ph[1] || 0; const trace = (r, n) => r.length > 1 && out.push(html`<path d=${'M' + r.map(p => p.map(v => v.toFixed(1)).join(',')).join('L')} fill="none" stroke=${n ? G10NG : '#1F5FC4'} stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`);
      for (let j = 1; j < an.length; j++) { if (ph[j] !== cur) { trace(run, cur); run = [an[j - 1]]; cur = ph[j]; } run.push(an[j]); } trace(run, cur);
      let vu = null, xv = -99; const lab = (t, last) => { const jq = pts.reduce((a, x, n) => x.t + x.dt * 36e5 <= t + 1 ? n : a, -1); if (jq < 0) return; const v = pts[jq].Q, xx = X(pts[jq].t + pts[jq].dt * 36e5), r = Math.round(v); if (v < .5 || xx < 18 || r === vu || (!last && (X(tN) - xx < 40 || r === Math.round(pts[pts.length - 1].Q)))) return; vu = r;
        xv = xx; out.push(html`<circle cx=${xx} cy=${o.Y(v)} r="2.8" fill="#fff" stroke="#0C1522" stroke-width="1.4"/><text x=${xx - (last ? 7 : 5)} y=${o.Y(v) - 8} text-anchor="end" class="g10-et" stroke="#fff" stroke-width="3" paint-order="stroke">${fr(r)}${last ? NB + 'mm' : ''}</text>`); };
      fonds.M.forEach(([t]) => lab(t)); lab(tN, 1); }
    if (o.p === 'cumul' && !V2) { const a = [[0, b], ...pts.map(q => [X(q.t + q.dt * 36e5), o.Y(q.Q)])]; out.push(html`<path d=${'M' + a.map(p => p.map(n => n.toFixed(1)).join(',')).join('L') + `L${a[a.length - 1][0].toFixed(1)},${b}Z`} fill="#1F5FC4" fill-opacity=".10" stroke="#1F5FC4" stroke-width="2" stroke-linejoin="round"/>`);
      fonds.M.forEach(([t]) => { const q = pts.filter(x => x.t + x.dt * 36e5 <= t).pop(); if (q && q.Q >= .5) out.push(html`<text x=${X(t) - 3} y=${o.Y(q.Q) - 5} text-anchor="end" class="g10-et">${fr(Math.round(q.Q))}</text>`); }); }
    if (o.p === 'pres' && k('p')) out.push(ligne(o, q => q.P, '#7A5CC0'));
    if (o.p === 'vent') { if (k('g')) out.push(ligne(o, q => q.G, '#D9653B', 1)); if (k('w')) { out.push(ligne(o, q => q.W, '#2E9E6B')); let xa = -99; pts.forEach(q => { const x = X(q.t + q.dt * 18e5); if (q.A == null || q.W == null || x - xa < 24 || x > PW - 6) return; xa = x; out.push(html`<path d="M0-5l3.6 9-3.6-2.2-3.6 2.2z" fill="#3E4B5A" transform=${`translate(${x.toFixed(1)},${o.y0 + 9}) rotate(${Math.round(q.A + 180)})`}/>`); }); } }
    if (o.p === 'ciel') { if (k('c')) { const a = pts.filter(q => q.C != null).map(q => [X(q.t), o.Y(q.C)]); if (a.length > 1) out.push(html`<path d=${'M' + a.map(p => p.map(n => n.toFixed(1)).join(',')).join('L') + `L${a[a.length - 1][0].toFixed(1)},${b}L${a[0][0].toFixed(1)},${b}Z`} fill="#8D99AE" fill-opacity=".28" stroke="#8D99AE" stroke-width="1.6"/>`); } if (k('h')) out.push(ligne(o, q => q.H, '#1A8F96', 1)); }
    if (o.p === 'iso' && k('z') && V2) {   // v2 : chaque ligne porte son nom ; ruban du bas « neige / pluie chez toi »
      const yz = V2.z != null ? o.Y(V2.z) : null, Z0 = '#0E9BB8', LN = G10NG, zones = [];
      const RB = 15, yr = b - RB;   // ruban du bas : ce qui tombe à l'altitude du lieu, quand il tombe quelque chose
      if (yz != null) { let a = null; pts.forEach((q, j) => { const l = V2.ln[j], x0 = X(q.t), x1 = X(q.t + q.dt * 36e5); if (l == null) { a = null; return; } const n = l <= V2.z ? 1 : 0;
        out.push(html`<rect x=${x0} y=${yr} width=${Math.max(1, x1 - x0)} height=${RB} fill=${n ? LN : '#1F5FC4'} fill-opacity=${n ? .34 : .2}/>`); if (a && a[2] === n && a[1] >= x0 - 1) a[1] = x1; else zones.push(a = [x0, x1, n]); }); }
      out.push(ligne(o, q => q.Z, Z0));
      { let r = []; const st = () => { if (r.length) out.push(html`<path d=${r.join('')} fill="none" stroke=${LN} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`); r = []; };   // limite en paliers : un trait par pas de temps où il tombe quelque chose
        pts.forEach((q, j) => { const l = V2.ln[j]; if (l == null) { st(); return; } const x0 = X(q.t) + .5, x1 = X(q.t + q.dt * 36e5) - .5, yv = o.Y(l).toFixed(1); r.push(r.length ? `L${x0.toFixed(1)},${yv}H${x1.toFixed(1)}` : `M${x0.toFixed(1)},${yv}H${x1.toFixed(1)}`); }); st(); }
      if (yz != null) out.push(html`<line x1="0" x2=${PW} y1=${yz} y2=${yz} stroke="#0C1522" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="5 4"/>`);
      // étiquettes posées sur les lignes (halo blanc) : iso 0 et lieu au bout à droite (au début sur mobile), limite au début de son plus long tronçon
      const eti = (x, yv, txt, col, haut, fin, brut) => html`<text x=${x} y=${brut ? yv : yv + (haut ? -6 : 14)} text-anchor=${fin ? 'end' : 'start'} class="g10-li" fill=${col} stroke="#fff" stroke-width="3.5" paint-order="stroke">${txt}</text>`;
      const xe = mob ? 210 : PW - 8, qz = pts.filter(q => q.Z != null), ql = qz.length ? qz[qz.length - 1] : null, xa = mob ? xe : Math.min(xe, ql ? X(ql.t) - 2 : xe), zz = qz.filter(q => X(q.t) >= xa - 95 && X(q.t) <= xa + 4).map(q => o.Y(q.Z)), ih = yz == null || !zz.length || zz.reduce((a, v) => a + v, 0) / zz.length <= yz;
      // chaque étiquette va du côté (dessus / dessous de sa ligne) le plus dégagé des autres lignes
      const yv = (f, a, b2) => pts.map((q, j) => X(q.t) >= a && X(q.t) <= b2 ? f(q, j) : null).filter(v => v != null).map(o.Y), lib = (yb, ob) => Math.min(99, ...ob.map(v => v < yb - 11 ? yb - 11 - v : v > yb + 3 ? v - yb - 3 : 0)), meil = (c1, c2, ob) => lib(c2, ob) > lib(c1, ob) + 2 ? c2 : c1;
      let bl = null; const wl = (c.n.length + 9) * 6.6; if (yz != null) { const ob = [...yv(q => q.Z, xe - wl, xe), ...yv((q, j) => V2.ln[j], xe - wl, xe)]; bl = meil(yz + 14, yz - 6, ob); out.push(eti(xe, bl, `${c.n} · ${NBm(V2.z)}${NB}m`, '#0C1522', 0, 1, 1)); }
      if (zz.length) { let mx = -1, bi = null, xi = xa; (mob ? [xa, xa + 60, xa + 120, xa + 180, xa + 240] : [xa, xa - 70, xa - 140, xa - 210]).forEach((x1, n) => { const z1 = yv(q => q.Z, x1 - 95, x1 + 4); if (!z1.length) return; const ob = [...(yz != null ? [yz] : []), ...yv((q, j) => V2.ln[j], x1 - 95, x1 + 4), ...(bl != null && x1 - 95 < xe && x1 > xe - wl ? [bl - 11, bl + 3] : [])];
          [Math.min(...z1) - 6, Math.max(...z1) + 14].forEach(c1 => { const l = Math.min(lib(c1, ob), 14) - n * .5; if (l > mx) { mx = l; bi = c1; xi = x1; } }); });
        if (mx < 2) { xi = xa; bi = Math.min(Math.min(...zz) - 6, ...(bl != null ? [bl - 15] : [])); }   // trop serré partout : au-dessus de tout, plutôt que par-dessus une autre ligne
        out.push(eti(xi, Math.max(o.y0 + 12, bi), '0 °C (iso 0)', Z0, 0, 1, 1)); }
      let lg = [-1, 0], d0 = -1; V2.ln.forEach((v, j) => { if (v == null) { d0 = -1; return; } if (d0 < 0) d0 = j; if (j - d0 + 1 > lg[1] && !(mob && lg[1] >= 3)) lg = [d0, j - d0 + 1]; });
      if (lg[0] >= 0) { const xl = X(pts[lg[0]].t) + 2, yl = o.Y(V2.ln[lg[0]]); out.push(eti(Math.max(4, Math.min(xl, PW - 130)), yl, 'limite pluie-neige', '#6A4BD8', yl > yr - 20 ? 1 : 0)); }
      zones.forEach(([a, b2, n]) => { const w = b2 - a, t = w >= 92 ? (n ? 'neige chez toi' : 'pluie chez toi') : w >= 40 ? (n ? 'neige' : 'pluie') : ''; if (t) out.push(html`<text x=${(a + b2) / 2} y=${yr + 11} text-anchor="middle" class="g10-rb" fill=${n ? '#4A2FB0' : '#164A9C'}>${t}</text>`); }); }
    if (o.p === 'iso' && k('z') && !V2) out.push(ligne(o, q => q.Z, '#4F5FD0'));
    return out; };
  // info-bulle : le point le plus proche de l'endroit visé (souris, doigt ou flèches du clavier)
  const vise = (e, garde) => { const r = e.currentTarget.getBoundingClientRect(), t = t0 + (e.clientX - r.left) / ph * 36e5; let i = 0; pts.forEach((q, j) => { if (Math.abs(q.t - t) < Math.abs(pts[i].t - t)) i = j; }); setYb(e.clientY - r.top); setSel(garde && sel === i ? null : i); };
  const clav = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const i = cl((sel == null ? -1 : sel) + (e.key === 'ArrowRight' ? 1 : -1), 0, pts.length - 1); setSel(i); const d = def.current, x = X(pts[i].t); if (d && (x < d.scrollLeft + 20 || x > d.scrollLeft + d.clientWidth - 20)) d.scrollLeft = x - d.clientWidth / 2; } else if (e.key === 'Escape') setSel(null); };
  const q = sel != null ? pts[sel] : null, d = def.current, sl = d ? d.scrollLeft : 0, vw = d ? d.clientWidth : vis, BW = V2 ? 196 : 178, BH = 30 + SV.length * 19 + (V2 ? 46 : 0), by = cl(yb - BH / 2, HD - 4, Math.max(HD - 4, HT - BT - BH)), xq = q ? X(q.t) : 0, bx = q ? (xq + 14 + BW <= sl + vw ? xq + 14 : Math.max(sl + 4, xq - 14 - BW)) : 0;
  const pq = q && paris(q.t), fin = pts[pts.length - 1], lA = pts.filter(o => o.A1).pop();
  return html`<div class="g10">
    <div class="g10-ch" role="group" aria-label=${one ? 'Courbe à afficher (une à la fois)' : 'Courbes à afficher'}>${G10S.map(([k, n, , col, pt]) => html`<label class=${'g10-c' + (dispo(k) ? '' : ' g10-x')}><input type=${one ? 'radio' : 'checkbox'} name=${one ? 'g10un' : null} checked=${(one ? un1 === k : on.includes(k)) && dispo(k)} disabled=${!dispo(k)} onChange=${() => one ? coche1(k) : coche(k)}/><i style=${pt ? `border-top:2.5px dashed ${col};height:0` : `background:${col}`}/>${n}</label>`)}</div>
    <div class="g10-cadre" ref=${cad} style=${`height:${HT}px`}>${W > 0 && html`
      <svg class="g10-ax" width=${AX} height=${HT} aria-hidden="true">${PN.map(o => o.tk.map(v => html`<text x=${AX - 5} y=${o.Y(v) + 3.5} text-anchor="end">${o.p === 'iso' ? NBm(v) : fr(v)}</text>`))}</svg>
      <div class="g10-def" ref=${def} tabindex="0" role="group" aria-label=${`Graphique des prochains jours à ${c.n}, de maintenant au ${fin && paris(fin.t).j} ${fin && paris(fin.t).d} : ${PN.map(o => G10P[o.p][0].toLowerCase()).join(', ')}. Flèches gauche et droite pour lire les valeurs.`} onKeyDown=${clav}>
        <div class="g10-in" style=${`width:${PW}px;height:${HT}px`} onPointerDown=${e => { typ.current = e.pointerType; }} onPointerMove=${e => e.pointerType === 'mouse' && vise(e)} onPointerLeave=${e => e.pointerType === 'mouse' && setSel(null)} onClick=${e => typ.current !== 'mouse' && vise(e, true)}>
          <svg width=${PW} height=${HT} aria-hidden="true">
            ${PN.map(o => html`<rect x="0" y=${o.y0} width=${PW} height=${o.h} fill="#fff"/>${fonds.N1.map(([a, b]) => html`<rect x=${X(a)} y=${o.y0} width=${Math.max(0, X(b) - X(a))} height=${o.h} fill=${V2 ? '#F2F3F5' : '#E9EDF6'}/>`)}
              ${o.tk.map(v => html`<line x1="0" x2=${PW} y1=${o.Y(v)} y2=${o.Y(v)} stroke=${V2 ? '#EFEDE8' : '#E4E0D8'} stroke-width="1"/>`)}${fonds.Hs.map(([t, h]) => h === 12 && !V2 && html`<line x1=${X(t)} x2=${X(t)} y1=${o.y0} y2=${o.y0 + o.h} stroke="#EAE6DE" stroke-width="1"/>`)}`)}
            ${fonds.M.map(([t]) => V2 ? PN.map(o => html`<line x1=${X(t)} x2=${X(t)} y1=${o.y0} y2=${o.y0 + o.h} stroke="#E3DFD7" stroke-width="1"/>`) : html`<line x1=${X(t)} x2=${X(t)} y1=${HD - 4} y2=${HT - BT + 4} stroke="#B9B2A6" stroke-width="1"/>`)}
            ${fonds.M.map(([t, p], j) => { const nx = (fonds.M[j + 1] || [tN])[0], cx = (X(t) + X(nx)) / 2; const lg = X(nx) - X(t) >= 70; return html`<text x=${lg ? cx : X(t) + 4} y="17" text-anchor=${lg ? 'middle' : 'start'} class="g10-j">${MAJ(p.j.slice(0, 3))}. ${p.d}</text>`; })}
            ${X(fonds.M.length ? fonds.M[0][0] : tN) > 52 && html`<text x="4" y="17" class="g10-j">Auj.</text>`}
            ${PN.map(corps)}
            ${ph * 6 >= 22 && fonds.Hs.map(([t, h]) => html`<text x=${X(t)} y=${HT - 7} text-anchor="middle" class="g10-h">${h}${NB}h</text>`)}
            ${V2 && V2.pas.map(([t, h]) => html`<line x1=${X(t)} x2=${X(t)} y1=${HD + 2} y2=${HT - BT} stroke="#A9B1BE" stroke-width="1" stroke-dasharray="2 4"/><text x=${X(t) + 4} y=${HD + 1} class="g10-pas">puis toutes les ${h}${NB}h</text>`)}
            ${!V2 && lA && lA !== fin && html`<line x1=${X(lA.t + 36e5)} x2=${X(lA.t + 36e5)} y1=${HD} y2=${HT - BT} stroke="#8A6A2E" stroke-width="1" stroke-dasharray="2 3" opacity=".6"/>`}
            ${q && html`<line x1=${xq} x2=${xq} y1=${HD - 4} y2=${HT - BT} stroke="#13224A" stroke-width="1.2"/>${PN.map(o => o.S.filter(s => s[2] !== 'pluie').map(s => { const v = { t: q.T, f: q.F, q: q.Q, p: q.P, w: q.W, g: q.G, c: q.C, h: q.H, z: q.Z }[s[0]]; return v != null && html`<circle cx=${s[0] === 'q' ? X(q.t + q.dt * 36e5) : xq} cy=${o.Y(v)} r="4" fill=${s[3]} stroke="#fff" stroke-width="2"/>`; }))}`}
          </svg>
          ${q && html`<div class="g10-bulle" style=${`left:${bx}px;top:${by}px;width:${BW}px`}><b>${MAJ(pq.j)} ${pq.d}, ${pq.h}${NB}h${q.dt > 1 ? `–${paris(q.t + q.dt * 36e5).h}${NB}h` : ''}</b>${SV.map(([k, n, , col, pt]) => html`<span><i style=${pt ? `border-top:2.5px dashed ${col};height:0` : `background:${k === 'r' && q.Sn > q.R * .5 ? (V2 ? G10NG : '#9C7BFF') : col}`}/>${(G10M && G10MN[k]) || n}<em>${V2 && G10V2V[k] ? G10V2V[k](q, sel, V2) : (G10M ? G10V6 : G10V)[k](q)}</em></span>`)}${V2 && g10bul(q, sel, V2)}</div>`}
        </div></div>
      ${PN.map(o => html`<div class=${'g10-tt' + (V2 ? ' g10-tt2' : '')} style=${`top:${o.y0 - (o.tb || TB) + 3}px;left:${AX + 2}px`}><b>${V2 && o.p === 'iso' ? 'Neige ou pluie à ton altitude ?' : G10P[o.p][0]}</b> <span>${V2 && o.p === 'iso' ? 'altitude en m' : G10P[o.p][1]}</span>${o.S.length > 1 && o.S.map(([, n, , col, pt]) => html`<span class="g10-lg"><i style=${pt ? `border-top:2.5px dashed ${col};height:0` : `background:${col}`}/>${n}</span>`)}${V2 && o.p === 'cumul' && html`<span class="g10-lg"><i style="background:#1F5FC4"/>pluie</span>${V2.qs[V2.qs.length - 1] >= .5 && html`<span class="g10-lg"><i style=${`background:${G10NG}`}/>neige (en eau)</span>`}${V2.bq.length > 1 && html`<span class="g10-lg"><i style="border-top:1.5px dotted #1F5FC4;height:0"/>8 versions sur 10</span>`}`}</div>`)}
      ${!PN.length && html`<p class="g10-vide">Coche au moins une courbe ci-dessus.</p>`}`}
    </div>
    ${V2 ? html`<p class="t7leg">${mob ? 'Fais glisser le graphique pour voir la suite ; touche-le pour lire les valeurs. ' : 'Passe la souris sur le graphique pour lire les valeurs. '}Fond gris : la nuit. ${V2.bt.length ? `Bandes autour de la température et pointillés du cumul : ce que donnent 8 versions sur 10 des ${V2.M} versions des modèles d’ensemble (${V2.src}), recalées sur notre prévision. ` : ''}Pluie en bleu, neige en lavande (plus pâles quand elle est peu probable).</p>` : html`<p class="t7leg">${mob ? 'Fais glisser le graphique vers la gauche pour voir la suite ; touche-le pour lire les valeurs. ' : 'Passe la souris sur le graphique pour lire les valeurs. '}Fond bleuté : la nuit.${lA && lA !== fin ? ` Heure par heure (modèle AROME) jusqu’au ${paris(lA.t).j} ${paris(lA.t).h}${NB}h (trait pointillé), puis toutes les 3 h et 6 h (mélange de modèles).` : ''} Pluie en mm par heure (neige en violet, en eau fondue) ; iso 0 : altitude où l’air passe sous 0${NB}°C.</p>`}</div>`;
}
// un tableau par jour : toutes les 3 h jusqu'au 7e jour (heures AROME regroupées par 3, puis mélange de modèles s'il couvre le jour au pas de 3 h), puis toutes les 6 h ; jusqu'au 10e jour.
// Replié par défaut : les 3 premiers jours, puis le haut du 4e qui s'efface vers le fond ; « Voir les 10 prochains jours » déroule la suite sur place (état gardé le temps de la visite).
const T7K = 'embellie-10ouv', T7O = () => { try { return sessionStorage.getItem(T7K) === '1'; } catch { return false; } };
// tableau ou graphique : choix gardé le temps de la visite
const T7V = 'embellie-10vue', T7G = () => { try { return sessionStorage.getItem(T7V) === 'g'; } catch { return false; } };
const CHV = html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
// toutes les 3 h jusqu'au 7e jour (s'il est couvert en entier au pas de 3 h, voir pasN), puis toutes les 6 h : les 3 derniers jours (8 à 10) ;
// demande de Raph du 15/12 (avant : jusqu'au 6e jour, et en pratique 5, IFS n'étant publié que toutes les 6 h au-delà de 144 h)
// jours montrés toutes les 3 h dont certaines heures ont été ajoutées par la collecte d'après GFS (previsions.json jours.pas_gfs, voir modeles.densifie3) :
// une phrase sous la légende pour le dire ; rien si aucun (collecte ancienne, GFS absent)
const gfs7 = (D8, L) => { const J = D && D.jours; if (!J || !J.pas_gfs || !J.pas_gfs.length) return null; const r = Date.parse(J.run), G = new Set(J.pas_gfs.map(p => paris(r + p * 36e5).k));
  const j = D8.filter((d, i) => G.has(d.p.k) && L[i].length && L[i][0].st === 3); if (!j.length) return null;
  const n = j.map(d => `${d.p.j} ${d.p.d}`), t = MAJ(n.length === 1 ? n[0] : n.slice(0, -1).join(', ') + ' et ' + n[n.length - 1]);
  return `${t}${NB}: le modèle européen IFS (ECMWF) n’est publié que toutes les 6${NB}h à cette échéance ; les heures intermédiaires suivent l’évolution du modèle américain GFS, publié toutes les 3${NB}h.`; };
const P37 = 7, T7A = 9, T7m = 2.4;
/* ---------- ce qui a changé dans la prévision depuis la dernière visite (mémoire de ce navigateur, par lieu ; ?evol=0 pour la cacher) ----------
   Sous le titre « Les prochains jours » : une ligne repliée qui résume en une phrase (« plus humide vendredi, un peu plus doux samedi ») et se déroule
   jour par jour (« 6 mm au lieu de 2 mm »). Référence : ce que CE navigateur a vu lors d'une visite précédente du lieu (dernière version de la prévision vue, voir evMemo ; avant : relevé d'au moins EVT,
   comme le fil des 10 jours), mémorisé pour tous les lieux consultés ; à défaut, plus tard peut-être, la prévision précédente calculée côté serveur.
   ?evol=1 : vraie mémoire du navigateur ; ?evol=demo : visite d'hier soir simulée ; ?evol=demo-run : prévision précédente (modèle 3 h plus tôt)
   simulée ; ?evol=demo-rien : rien de notable. Les valeurs « avant » des démonstrations sont fabriquées à partir de la prévision actuelle.
   Seuls les 7 premiers jours sont comparés (au-delà, la prévision bouge trop d'un calcul à l'autre pour que ce soit une information). */
const EVQ = (() => { try { return new URLSearchParams(location.search).get('evol'); } catch (e) { return null; } })(), EVK = 'embellie-evol', EVT = 2 * 36e5;
// par jour : [maxi, mini, pluie mm, neige cm, rafale maxi km/h, maxi et mini du tableau du jour]. Le maxi et le mini cités sont ceux du tableau (créneaux de
// 3 ou 6 h, pasN) : avant, ceux des heures (d.hi, d.lo), parfois 1° au-delà de toutes les cases (« max 12° » au-dessus d'un tableau qui monte à 11°, audit du 18/12)
const evTab = (d, i) => { const L = pasN(d, i < P37 ? 3 : 6); return L.length ? [Math.max(...L.map(o => o.t)), Math.min(...L.map(o => o.t))] : [d.hi, d.lo]; };
const evSnap = K => { const j = {}; K.forEach((d, i) => { j[d.p.k] = [d.hi, d.lo, r1(d.rn || 0), r1(d.sn || 0), d.g ?? null, ...evTab(d, i)]; }); return j; };
// Référence (correction du 17/12, remarque de Raph) : la dernière version de la prévision (D.run) que ce navigateur a montrée pour ce lieu, autre que celle
// affichée. Avant : le dernier relevé d'au moins 2 h, et une visite moins de 2 h après la précédente n'était pas retenue ; un changement déjà montré
// (visite de 18 h -> données de 18 h 30) revenait donc à la visite suivante (20 h), comparé de nouveau à 18 h. Chaque relevé garde sa version (r) ;
// on remplace le relevé de la version affichée, on en ajoute un à chaque nouvelle version. Anciens relevés sans version : référence seulement s'ils ont 2 h.
const evMemo = (id, j) => { let M = {}; try { M = JSON.parse(localStorage.getItem(EVK)) || {}; } catch { M = {}; } if (!M || typeof M !== 'object') M = {};
  const now = Date.now(), run = String(D.run || ''), H = Array.isArray(M[id]) ? M[id].filter(o => o && o.t && o.j && o.t <= now) : [];
  // relevé de la version affichée ? Ancien relevé sans version : oui s'il date d'après la publication de ces données (D.collecte), sinon il a vu une version plus ancienne
  const pub = D.collecte ? Date.parse(D.collecte) : NaN, meme = o => o.r ? o.r === run : isFinite(pub) ? o.t >= pub : now - o.t < EVT;
  const ref = H.filter(o => !meme(o)).pop() || null, der = H[H.length - 1];
  if (der && meme(der)) H[H.length - 1] = { t: der.t, r: run, j: der.j };   // même version revue : on garde l'heure et les valeurs de la première fois
  else H.push({ t: now, r: run, j }); M[id] = H.slice(-3);
  const ks = Object.keys(M).filter(k => Array.isArray(M[k]) && M[k].length).sort((a, b) => M[b][M[b].length - 1].t - M[a][M[a].length - 1].t).slice(0, 20), M2 = {}; ks.forEach(k => { M2[k] = M[k]; });
  try { localStorage.setItem(EVK, JSON.stringify(M2)); } catch { } return ref; };
// démonstration : la prévision actuelle, avec quelques valeurs décalées (un jour de pluie, un jour de douceur, un jour de vent, une nuit)
const evDemo = (K, q) => { const j = evSnap(K); if (q === 'demo-rien') return j;
  const pris = new Set(), libre = f => K.findIndex((d, i) => !pris.has(i) && f(d, i)), mis = (i, x, v) => { j[K[i].p.k][x] = v; pris.add(i); };
  const ip = K.slice(0, 5).reduce((b, d, i) => (d.rn || 0) > (K[b].rn || 0) ? i : b, 0); mis(ip, 2, (K[ip].rn || 0) >= 4 ? r1(K[ip].rn * .35) : r1((K[ip].rn || 0) + 5));
  let i = libre((d, i) => i >= 1); if (i >= 0) mis(i, 5, j[K[i].p.k][5] - 2);
  i = libre(d => d.g != null && d.g >= 45); if (i >= 0) mis(i, 4, K[i].g - 17);
  i = libre(() => true); if (i >= 0) mis(i, 6, j[K[i].p.k][6] + 3);
  return j; };
// tons : bleu plus humide, sable plus sec, orangé plus doux, bleu-vert plus frais, violet neige, ardoise vent
const EVC = { hum: ['plus humide', 'p', 1], sec: ['plus sec', 's', -1], nei: ['plus de neige', 'n', 1], nei0: ['moins de neige', 's', -1], dx: ['plus doux', 'c', 1], dx1: ['un peu plus doux', 'c', 1],
  fr: ['plus frais', 'f', -1], fr1: ['un peu plus frais', 'f', -1], ndx: ['nuit plus douce', 'c', 1], nfr: ['nuit plus froide', 'f', -1], vt: ['plus venté', 'v', 1], vt0: ['moins venté', 's', -1] };
// écarts « notables » : neige ±2 cm et du simple au double, ou qui apparaît / disparaît (1 cm) ; pluie ±3 mm et du simple au double, ou jour sec qui devient
// pluvieux (moins de 0,5 mm contre au moins 2 mm) ; maxi ±2° ; rafales ±15 km/h quand l'une des deux atteint 40 ; mini ±3° (si le maxi n'a pas bougé). Deux au plus par jour.
const evDiff = (K, ref) => { const out = [], net = (a, b, s) => Math.abs(b - a) >= s && Math.abs(b - a) >= .5 * Math.max(a, b);
  const mm = v => v < .2 ? 'pas de pluie' : `${cu(v)}${NB}mm`, cm = v => v < .2 ? 'pas de neige' : `${cu(v)}${NB}cm`, dg = v => `${fr(Math.round(v))}°`;
  // maxi et mini : ceux du tableau (evTab) ; relevé d'avant ce changement (5 valeurs, maxi et mini des heures) : températures non comparées
  K.forEach((d, i) => { const o = ref[d.p.k]; if (!o) return; const [, , p1, n1, g1] = o, tb = o.length >= 7, [h1, l1] = tb ? [o[5], o[6]] : [NaN, NaN], [h2, l2] = evTab(d, i), p2 = r1(d.rn || 0), n2 = r1(d.sn || 0), g2 = d.g ?? null, L = [];
    if (net(n1, n2, 2) || Math.min(n1, n2) < .2 && Math.max(n1, n2) >= 1) L.push({ c: n2 > n1 ? 'nei' : 'nei0', v: `${cm(n2)} au lieu de ${n1 < .2 ? 'rien' : cm(n1)}` });
    if (net(p1, p2, 3) || Math.min(p1, p2) < .5 && Math.max(p1, p2) >= 2) L.push({ c: p2 > p1 ? 'hum' : 'sec', v: `${mm(p2)} au lieu de ${mm(p1)}` });
    const dh = Math.round(h2) - Math.round(h1), dl = Math.round(l2) - Math.round(l1);
    if (Math.abs(dh) >= 2) L.push({ c: dh > 0 ? (dh >= 3 ? 'dx' : 'dx1') : (dh <= -3 ? 'fr' : 'fr1'), v: `max ${dg(h2)} au lieu de ${dg(h1)}` });
    if (g1 != null && g2 != null && Math.abs(g2 - g1) >= 15 && Math.max(g1, g2) >= 40) L.push({ c: g2 > g1 ? 'vt' : 'vt0', v: `rafales à ${g2}${NB}km/h au lieu de ${g1}` });
    if (Math.abs(dh) < 2 && Math.abs(dl) >= 3) L.push({ c: dl > 0 ? 'ndx' : 'nfr', v: `min ${dg(l2)} au lieu de ${dg(l1)}` });
    if (L.length) out.push({ d, i, L: L.slice(0, 2) }); }); return out; };
// le résumé : les deux changements les plus parlants (neige, puis pluie, puis températures, puis vent, puis nuits), remis dans l'ordre des jours ;
// deux jours voisins au même mot sont réunis (« plus humide vendredi et samedi ») ; les autres jours sont comptés
const EVR = { nei: 0, nei0: 0, hum: 1, sec: 1, dx: 2, fr: 2, dx1: 3, fr1: 3, vt: 4, vt0: 5, ndx: 6, nfr: 6 };
const evPhrase = ch => { const top = ch.map((x, k) => ({ ...x, k, r: Math.min(...x.L.map(l => EVR[l.c])) })).sort((a, b) => a.r - b.r || a.k - b.k).slice(0, 2).sort((a, b) => a.k - b.k);
  const G = []; top.forEach(({ d, i, L }) => { const l = L.reduce((a, b) => EVR[b.c] < EVR[a.c] ? b : a), m = EVC[l.c][0], n = i < 6 ? d.p.j : `${d.p.j} ${d.p.d}`, g = G[G.length - 1];
    if (g && g.m === m) g.j.push(n); else G.push({ m, j: [n] }); });
  const s = G.map(g => `${g.m} ${g.j.join(' et ')}`).join(', '), n = ch.length - top.length;
  return s.charAt(0).toUpperCase() + s.slice(1) + (n > 0 ? ` (et ${n}${NB}autre${n > 1 ? 's' : ''} jour${n > 1 ? 's' : ''})` : ''); };
const evQuand = t => { const p = paris(t), a = paris(Date.now()), h = p.h + NB + 'h';
  if (p.k === a.k) return `ta visite de ${h}`;
  if (p.k === paris(Date.now() - 864e5).k) return `ta visite d’hier ${p.h >= 18 ? 'soir' : p.h >= 12 ? 'après-midi' : 'matin'}`;
  return Date.now() - t < 6 * 864e5 ? `ta dernière visite (${p.j} ${h})` : `ta dernière visite (${p.j} ${p.d})`; };
const EVF = { 1: 'M12 19V5M6 11l6-6 6 6', '-1': 'M12 5v14M6 13l6 6 6-6' };
function Evol({ D8, c }) {
  const K = D8.slice(0, 7), run = EVQ === 'demo-run', [ouv, setOuv] = useState(false), id = 'ev-' + String(c.id).replace(/\W/g, '');
  const ref = useMemo(() => { if (/^demo/.test(EVQ)) { const pn = paris(Date.now()); return { t: Date.now() - (pn.h + new Date().getUTCMinutes() / 60 + 3) * 36e5, j: evDemo(K, EVQ) }; }
    return evMemo(c.id, evSnap(K)); }, [c.id]);
  if (!ref) return null;   // première visite de ce lieu sur ce navigateur : rien à comparer
  const ch = evDiff(K, ref.j), hr = (new Date(Date.parse(D.run)).getUTCHours() + 21) % 24, p = paris(ref.t);
  const quoi = run ? html`la prévision précédente <span class="ev-m">(modèle de ${hr}${NB}h UTC)</span>` : evQuand(ref.t);
  if (!ch.length) return html`<p class="ev ev0"><i class="ev-pt" aria-hidden="true"/>Rien de notable depuis ${quoi}${NB}: la prévision tient.</p>`;
  return html`<div class=${'ev' + (ouv ? ' ouv' : '')}>
    <button type="button" class="ev-b" aria-expanded=${ouv} aria-controls=${id} onClick=${() => setOuv(!ouv)}><span class="ev-t"><i class="ev-pt" aria-hidden="true"/><b>Depuis ${quoi}${NB}:</b> ${evPhrase(ch)}</span><span class="ev-v">${ouv ? 'Replier' : 'Détail'}${CHV}</span></button>
    ${ouv && html`<div class="ev-l" id=${id}>${ch.map(({ d, L }) => html`<div class="ev-r"><b class="ev-j">${MAJ(d.p.j)} ${d.p.d}</b><span class="ev-x">${L.map(x => { const [m, t, s] = EVC[x.c]; return html`<span class="ev-c"><span class=${'ev-pl evt-' + t}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${EVF[s]}/></svg>${m}</span><span class="ev-val">${x.v}</span></span>`; })}</span></div>`)}
      <p class="ev-n">${run ? `Comparé à la prévision calculée avec le modèle de ${hr}${NB}h UTC.` : `Comparé à ce que tu as vu ici le ${p.j} ${p.d} à ${p.h}${NB}h, sur cet appareil.`} Seuls les écarts nets sont signalés.</p></div>`}
  </div>`; }
function Tab7J({ S, c }) { const W7 = S.week.slice(0, 7), A = apres7(S), JX = A.filter(o => o.j).map(o => o.j), D8 = [...W7, ...JX], L = D8.map((d, i) => pasN(d, i < P37 ? 3 : 6)), T = A.filter(o => !o.j);
  // échelle de température : un degré a la même hauteur tous les jours (les amplitudes et les pentes se comparent d'un jour à l'autre), mais chaque jour
  // ne réserve que la hauteur de sa propre amplitude (avant : une fenêtre commune à tous les jours laissait du blanc les jours doux et réguliers).
  // Hauteur en pas de --t7k (5 px sur téléphone, 6 px sur ordinateur) : au plus T7A pas pour le jour le plus contrasté du lieu (au-delà, tous les jours
  // sont réduits d'autant), au moins T7m pas (un écart de 1 °C n'est pas grossi : la courbe reste plate au milieu).
  const AM = Math.max(1, ...L.map(l => l.length ? Math.max(...l.map(o => o.t)) - Math.min(...l.map(o => o.t)) : 0)), e7 = Math.min(1, T7A / AM);
  // fourchette de température autour de la courbe : écart entre modèles du jour (previsions.json « four », voir fourV), qui ne donne que l'écart de la max
  // et celui de la min ; chaque créneau prend un écart entre les deux selon sa place entre la min et la max du jour. Montrée seulement quand elle dit
  // quelque chose : quand fourV a retenu une fourchette pour la max (« max 7 à 11° » de la liste des jours) ou pour la min (plT : 3 °C d'écart). Pas de donnée, pas de bande.
  const BD = L.map((l, i) => { const f = D8[i].f4, d = D8[i]; if (!f || !l.length || !(d.fx || d.fn)) return null;
    const a = Math.min(...l.map(o => o.t)), b = Math.max(...l.map(o => o.t)); return l.map(o => { const q = b > a ? (o.t - a) / (b - a) : .5; return [o.t + f[2] + q * (f[0] - f[2]), o.t + f[3] + q * (f[1] - f[3])]; }); });
  // la hauteur de chaque jour couvre aussi sa bande (le pas par degré, lui, reste celui des courbes)
  const tr = L.map((l, i) => { const v = [...l.map(o => o.t), ...(BD[i] || []).flat()], t1 = v.length ? Math.min(...v) : 0, t2 = v.length ? Math.max(...v) : 1, sp = Math.max(T7m, (t2 - t1) * e7), w = sp / e7, m = (t1 + t2) / 2; return { lo: m - w / 2, hi: m + w / 2, sp }; });
  // altitude du lieu (iso 0) : commune ou sommet, sinon la commune de même nom dans l'index (comme l'en-tête) ; aujourd'hui : heure actuelle (frise du jour en cours)
  const [, maj] = useState(0); useEffect(() => { if (!CI && !(c.com && c.com.z != null)) indexC().then(() => maj(x => x + 1)).catch(() => {}); }, [c]);
  useEffect(() => { if (FIAB3) f3Charge(c, S).then(ok => ok && maj(x => x + 1)); }, [c, S]);   // fiabilité v3 (aperçu ?fiab=v3)
  const zl = c.com && c.com.z != null ? c.com.z : CI ? (CI.find(x => x.k === 'c' && x.s === slug(c.n) && x.dep === DEP(c)) || {}).z ?? null : null, pn = paris(Date.now()), hn = pn.h + new Date().getUTCMinutes() / 60;
  // limite pluie-neige de chaque créneau (o.ln, voir lim7) : en région de montagne seulement
  if (mont7(c, zl)) L.forEach((l, i) => l.forEach(o => { o.ln = lim7(c, S, D8[i], o, zl); if (LPN1) o.lb = lim7(c, S, D8[i], o, zl, 1); }));
  const [gr, setGr] = useState(T7G), vue = () => { try { sessionStorage.setItem(T7V, gr ? 't' : 'g'); } catch { } setGr(!gr); };
  const [ouv, setOuv] = useState(T7O), sRef = useRef(null), bRef = useRef(null), av = useRef(null), id = 't7s-' + c.id;
  const jour = (d, i) => html`<div class="t7d"><${J7h} d=${d} c=${c} i=${i} L=${L[i]} p6=${!!(L[i].length && L[i][0].st >= 6)} pv=${D8[i - 1]} z=${zl} Lp=${L[i - 1]} Ln=${L[i + 1]}/><${Tab7} L=${L[i]} tr=${tr[i]} k=${c.id + '-' + i} al=${`Prévisions du ${d.p.j} ${d.p.d}, de gauche à droite`} nu=${nuit7(c, i)} z=${zl} nm=${c.n} mo=${mont7(c, zl)} mt=${d.p.k === pn.k ? hn : null} bd=${BD[i]} jn=${`${MAJ(d.p.j)} ${d.p.d}`}/></div>`;
  const bascule = () => { const s = sRef.current, b = bRef.current; av.current = { h: s ? s.getBoundingClientRect().height : 0, y: b ? b.getBoundingClientRect().top : 0, o: !ouv };
    try { sessionStorage.setItem(T7K, ouv ? '0' : '1'); } catch { } setOuv(!ouv); };
  // ouverture : de la hauteur coupée à la hauteur complète, le fondu se résorbe en même temps ; fermeture : immédiate, le bouton reste sous les yeux
  htmPreact.useLayoutEffect(() => { const a = av.current, s = sRef.current, b = bRef.current; av.current = null; if (!a || !s) return;
    s.classList.remove('t7an'); s.style.maxHeight = ''; s.style.removeProperty('--t7f');
    if (!a.o) { if (b) { const y = b.getBoundingClientRect().top; if (Math.abs(y - a.y) > 1) scrollBy(0, y - a.y); } return; }
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const H = s.scrollHeight; if (H <= a.h + 4) return;
    s.style.maxHeight = a.h + 'px'; s.classList.add('t7an'); void s.offsetHeight; s.style.maxHeight = H + 'px'; s.style.setProperty('--t7f', '0px');
    let t = 0; const fin = e => { if (e && (e.target !== s || e.propertyName !== 'max-height')) return; s.removeEventListener('transitionend', fin); clearTimeout(t); s.classList.remove('t7an'); s.style.maxHeight = ''; s.style.removeProperty('--t7f'); };
    s.addEventListener('transitionend', fin); t = setTimeout(fin, 900); }, [ouv]);
  const nT = T.map(o => o.n), lT = nT.length === 1 ? `Jour ${nT[0]}` : `Jours ${nT.slice(0, -1).join(', ')} et ${nT[nT.length - 1]}`;
  const tete = html`<div class="t7tete"><h2>Les prochains jours</h2><span class="t7maj">${majL(D.run)}</span><button type="button" class=${'t7gb' + (gr ? ' on' : '')} onClick=${vue} aria-label=${gr ? 'Voir en tableau' : 'Voir en graphique'} title=${gr ? 'Voir en tableau' : 'Voir en graphique'}>${gr ? G10T : G10I}<span>${gr ? 'Tableau' : 'Graphique'}</span></button></div>`;
  const evo = EVQ !== '0' && html`<${Evol} D8=${D8} c=${c}/>`;
  if (gr) return html`<section class="vm-7 t7 t7j">${tete}${evo}<${Graphe10} S=${S} c=${c}/></section>`;
  return html`<section class="vm-7 t7 t7j">${tete}${evo}
    <div class="t7jg">${W7.slice(0, 3).map(jour)}</div>
    <div class=${'t7suite' + (ouv ? '' : ' t7cl')} id=${id} ref=${sRef} onClick=${ouv ? undefined : bascule}><div inert=${!ouv}>${W7.slice(3).map((d, k) => jour(d, k + 3))}
      <p class="t7sep">Au-delà d’une semaine, la prévision est moins sûre</p>${JX.map((d, k) => jour(d, 7 + k))}
      ${T.length > 0 && html`<p class="t7tc"><b>${lT}${NB}:</b> simple tendance (modèle américain GFS et son ensemble), sans le détail des heures ni le vent.</p><${TendJ} T=${T}/>`}</div></div>
    <button type="button" class=${'t7plus' + (ouv ? ' ouv' : '')} ref=${bRef} aria-expanded=${ouv} aria-controls=${id} onClick=${bascule}>${ouv ? 'Replier sur 3 jours' : 'Voir les 10 prochains jours'}${CHV}</button>
    ${LEG7}${(() => { const g = gfs7(D8, L); return g && html`<p class="t7leg t7gfs">${g}</p>`; })()}</section>`; }
/* ---------- « le fil des 10 jours » : une seule vue continue qu'on fait glisser du doigt, comme un météogramme grand public ----------
   Au-dessus : un résumé des jours, compact et cliquable (toucher un jour fait glisser le fil jusqu'à lui). Une « tête de lecture » fixe, au tiers
   gauche, lit en clair le créneau visé : on explore en glissant, sans rien ouvrir. Mêmes créneaux que le tableau (pasN : 3 h jusqu'au 7e jour, puis 6 h),
   même fourchette (BD), même iso 0 et même limite pluie-neige (montagne seulement). Le pas s'élargit avec l'échéance : un jour au pas de 3 h prend
   24 × FIL3 px, un jour au pas de 6 h 24 × FIL6 px (moins de détail, moins de place). Jamais deux rangées de grands chiffres : la courbe n'écrit que le
   plus chaud et le plus froid de chaque jour, tout le reste est dans la tête de lecture. */
const FIL3 = 12, FIL6 = 6.5, FILV = 50, FILZ = 1500, FILK = 'embellie-fil', FILT = 2 * 36e5;
// les jours, les créneaux (x : début du créneau sur le fil, en px) et les tendances au-delà
const filPrep = (S, c, zl) => { const W7 = S.week.slice(0, 7), A = apres7(S), JX = A.filter(o => o.j).map(o => o.j), D8 = [...W7, ...JX], T = A.filter(o => !o.j && o.t).map(o => o.t),
    L = D8.map((d, i) => pasN(d, i < P37 ? 3 : 6));
  // fourchette entre modèles (comme Tab7J) : seulement les jours où fourV l'a retenue
  const BD = L.map((l, i) => { const f = D8[i].f4, d = D8[i]; if (!f || !l.length || !(d.fx || d.fn)) return null;
    const a = Math.min(...l.map(o => o.t)), b = Math.max(...l.map(o => o.t)); return l.map(o => { const q = b > a ? (o.t - a) / (b - a) : .5; return [o.t + f[2] + q * (f[0] - f[2]), o.t + f[3] + q * (f[1] - f[3])]; }); });
  const mo = mont7(c, zl); L.forEach((l, i) => l.forEach(o => { o.ln = mo ? lim7(c, S, D8[i], o, zl) : null; }));
  const J = [], SL = []; let x = 0;
  D8.forEach((d, i) => { const l = L[i], six = !!(l.length && l[0].st >= 6), px = six ? FIL6 : FIL3, w = 24 * px, nu = nuit7(c, i);
    J.push({ d, i, x0: x, w, px, nu, six, sur: i >= 7 });
    l.forEach((o, j) => SL.push({ o, i, j, x: x + o.h * px, x1: x + Math.min(25, o.h + o.st) * px, b: BD[i] && BD[i][j], nt: nt7(o, nu) }));
    x += w; });
  T.forEach((t, k) => { const i = D8.length + k, w = 24 * FIL6; J.push({ t, d: t, i, x0: x, w, px: FIL6, tend: 1, sur: 1 }); SL.push({ t, i, j: 0, x: x + 12 * FIL6, x1: x + 12 * FIL6 }); x += w; });
  const tv = [...SL.filter(s => s.o).flatMap(s => [s.o.t, ...(s.b || [])]), ...T.flatMap(t => [t.lo, t.hi])], lo = Math.min(...tv), hi = Math.max(...tv);
  // montagne : la bande iso 0 seulement si l'iso 0 passe au moins une fois à moins de FILZ (1 500 m) au-dessus du lieu, ou s'il y a une limite pluie-neige
  const iso = mo && SL.some(s => s.o && (s.o.ln != null || (iso7(s.o, zl).v != null && iso7(s.o, zl).v - (zl ?? 0) <= FILZ)));
  return { D8, T, J, SL, W: x, mo: iso, lo, hi: Math.max(hi, lo + 6), vent: SL.some(s => s.o && s.o.gu >= FILV) }; };
// géométrie verticale du fil (px) : pictos, courbe, barres de pluie, pastilles de vent (s'il y en a), bande iso 0 (montagne), heures
const filY = (F, big) => { const g = big ? { ic: 6, t0: 54, t1: 150, pb: 200 } : { ic: 5, t0: 50, t1: 112, pb: 160 }; let y = g.pb + 4; if (F.vent) { g.pv = y + 11; y += 24; } if (F.mo) { g.m0 = y + 6; g.m1 = y + 34; y += 40; } g.hx = y + 11; g.H = y + 16;
  g.Y = t => g.t0 + (F.hi - t) / (F.hi - F.lo) * (g.t1 - g.t0); return g; };
// le créneau d'un jour à montrer quand on touche ce jour : celui de 13 h (ou le plus proche)
const filJ = (F, i) => { let a = -1; F.SL.forEach((s, k) => { if (s.i === i && (a < 0 || Math.abs((s.o ? s.o.h : 12) - 13) < Math.abs((F.SL[a].o ? F.SL[a].o.h : 12) - 13))) a = k; }); return Math.max(0, a); };
const filAt = (F, x) => { let a = 0; for (let k = 0; k < F.SL.length; k++) { if (F.SL[k].x <= x + .5) a = k; else break; } return a; };
// flèche du vent (vers où il souffle), sans lettre
const FLF = a => html`<svg class="fl-fl" width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" style=${`transform:rotate(${Math.round(a + 180)}deg)`}><path d="M7 1.5l4 10-4-2.4-4 2.4z" fill="currentColor"/></svg>`;
const GTF = html`<svg width="8" height="10" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5.5C5 2.9 6.6 4.8 6.6 6.7a3.1 3.1 0 0 1-6.2 0C.4 4.8 2 2.9 3.5.5z" fill="currentColor"/></svg>`;

// la trame du fil (dessinée une fois ; la lecture, elle, ne redessine que la tête de lecture et le résumé)
const FilTrame = (F, g) => { const { SL, J, W } = F, P = SL.filter(s => s.o), X7 = J[7] ? J[7].x0 : null;
  // fond : jour blanc, nuit bleutée, passages doux (± 40 min autour du lever et du coucher)
  const st = []; J.forEach(j => { if (j.tend) { st.push([j.x0, '#F4F2ED'], [j.x0 + j.w, '#F4F2ED']); return; } const [a, b] = j.nu, f = h => j.x0 + cl(h, 0, 24) * j.px, e = .7;
    st.push([j.x0, '#E6EBF5'], [f(a - e), '#E6EBF5'], [f(a + e), '#FFFFFF'], [f(b - e), '#FFFFFF'], [f(b + e), '#E6EBF5'], [j.x0 + j.w, '#E6EBF5']); });
  const pts = P.map(s => [s.x, g.Y(s.o.t)]), d = pts.length > 1 ? curve(pts) : '';
  // bande de fourchette, jour par jour (seulement les jours qui en ont une)
  const bandes = []; let run = []; P.forEach(s => { if (s.b) run.push(s); else { if (run.length > 1) bandes.push(run); run = []; } }); if (run.length > 1) bandes.push(run);
  const bp = r => curve(r.map(s => [s.x, g.Y(s.b[1])])) + curve(r.map(s => [s.x, g.Y(s.b[0])]).reverse()).replace(/^M/, 'L') + 'Z';
  // plus chaud et plus froid de chaque jour : les seuls chiffres écrits sur la courbe
  const ext = []; J.forEach(j => { const l = P.filter(s => s.i === j.i); if (l.length < 2) return; const mx = l.reduce((a, s) => s.o.t > a.o.t ? s : a), mn = l.reduce((a, s) => s.o.t < a.o.t ? s : a);
    ext.push([mx, 1]); if (Math.round(mn.o.t) < Math.round(mx.o.t)) ext.push([mn, 0]); });
  // vent fort : une pastille par épisode (créneaux de suite à FILV km/h de rafales ou plus), à la plus forte rafale
  const vt = []; let ep = null; P.forEach((s, k) => { const f = s.o.gu >= FILV, suit = ep && P[k - 1] && P[k - 1].o.gu >= FILV; if (!f) { ep = null; return; } if (!suit) { ep = { s }; vt.push(ep); } else if (s.o.gu > ep.s.o.gu) ep.s = s; });
  // iso 0 (montagne) : bande d'altitude du lieu (en bas) à 1 500 m au-dessus (en haut)
  const zl = F.z ?? 0, Yz = v => g.m1 - cl((v - zl) / FILZ, 0, 1) * (g.m1 - g.m0), iz = F.mo ? P.map(s => { const r = iso7(s.o, F.z); return r.v == null || r.v - zl > FILZ ? null : [s.x, Yz(r.v)]; }) : [], haut = F.mo ? P.filter(s => { const r = iso7(s.o, F.z); return r.v != null && r.v - zl > FILZ; }) : [];
  const isoP = []; let seg = []; iz.forEach(p => { if (!p) { if (seg.length) isoP.push(seg); seg = []; } else seg.push(p); }); if (seg.length) isoP.push(seg);
  const gid = 'flg' + F.id;
  return html`<svg class="fl-svg" width=${W} height=${g.H} viewBox=${`0 0 ${W} ${g.H}`} aria-hidden="true">
    <defs><linearGradient id=${gid + 'f'} gradientUnits="userSpaceOnUse" x1="0" x2=${W} y1="0" y2="0">${st.map(([x, c]) => html`<stop offset=${(x / W).toFixed(5)} stop-color=${c}/>`)}</linearGradient>
      <linearGradient id=${gid + 't'} gradientUnits="userSpaceOnUse" x1="0" x2=${W} y1="0" y2="0">${P.map(s => html`<stop offset=${(s.x / W).toFixed(5)} stop-color=${ech7(ECF, s.o.t)}/>`)}</linearGradient>
      <pattern id=${gid + 'h'} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v7" stroke="#C9BFAE" stroke-width="1" stroke-opacity=".35"/></pattern>
      ${X7 != null && html`<clipPath id=${gid + 'a'}><rect x="0" y="0" width=${X7} height=${g.H}/></clipPath><clipPath id=${gid + 'b'}><rect x=${X7} y="0" width=${W - X7} height=${g.H}/></clipPath>`}</defs>
    <rect x="0" y="0" width=${W} height=${g.hx - 9} fill=${`url(#${gid}f)`}/>
    ${X7 != null && html`<rect x=${X7} y="0" width=${W - X7} height=${g.hx - 9} fill=${`url(#${gid}h)`}/>`}
    ${J.map(j => j.i > 0 && html`<line x1=${j.x0} x2=${j.x0} y1="0" y2=${g.hx - 9} stroke=${j.i === 7 ? '#A98B57' : '#D4CDBF'} stroke-width="1" stroke-dasharray=${j.i === 7 ? '3 3' : null}/>`)}
    ${J.map(j => !j.tend && (j.six ? [12] : [6, 12, 18]).map(h => html`<text x=${j.x0 + h * j.px} y=${g.hx} text-anchor="middle" class="fl-hx">${h}${NB}h</text>`))}
    ${P.map(s => { const n = JN7(s.o.im, s.nt), w = s.x1 - s.x, z = w >= 34 ? 22 : 20; return html`<image href=${'img/' + n + '.svg'} x=${s.x + (w - z) / 2} y=${g.ic} width=${z} height=${z}/>`; })}
    <line x1="0" x2=${W} y1=${g.pb} y2=${g.pb} stroke="#DAD3C6" stroke-width="1"/>
    ${P.map(s => { const o = s.o; if (!(o.R >= .2)) return null; const iv = o.R / Math.max(1, o.st), h = Math.round(4 + 26 * Math.min(1, Math.sqrt(iv / 3))), w = s.x1 - s.x;
      return html`<rect x=${s.x + 2} y=${g.pb - h} width=${Math.max(2, w - 4)} height=${h} rx="2.5" fill=${PLF(o)[0]} fill-opacity=${opq7(o)}/>`; })}
    ${bandes.map(r => html`<path d=${bp(r)} fill=${`url(#${gid}t)`} fill-opacity=".2"/>`)}
    ${d && html`<g clip-path=${X7 != null ? `url(#${gid}a)` : null}><path d=${d} fill="none" stroke=${`url(#${gid}t)`} stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>
      ${X7 != null && html`<g clip-path=${`url(#${gid}b)`}><path d=${d} fill="none" stroke=${`url(#${gid}t)`} stroke-width="2.6" stroke-linecap="round" stroke-dasharray="1 5.5" stroke-opacity=".9"/></g>`}`}
    ${J.filter(j => j.tend).map(j => { const t = j.t, x = j.x0 + j.w / 2, y1 = g.Y(t.hi), y2 = g.Y(t.lo);
      return html`<image href=${'img/' + t.im + '.svg'} x=${x - 11} y=${g.ic} width="22" height="22"/><rect x=${x - 4} y=${y1} width="8" height=${Math.max(8, y2 - y1)} rx="4" fill=${ech7(ECF, (t.lo + t.hi) / 2)} fill-opacity=".45"/>
        <text x=${x} y=${y1 - 6} text-anchor="middle" class="fl-ex">${fr(t.hi)}°</text><text x=${x} y=${y2 + 15} text-anchor="middle" class="fl-ex fl-mn">${fr(t.lo)}°</text>
        ${t.R >= 1 && html`<rect x=${x - 14} y=${g.pb - Math.round(4 + 22 * Math.min(1, Math.sqrt(t.R / 24 / 3)))} width="28" height=${Math.round(4 + 22 * Math.min(1, Math.sqrt(t.R / 24 / 3)))} rx="2.5" fill=${t.ne ? '#9C7BFF' : '#3A86E4'} fill-opacity=".45"/>`}`; })}
    ${ext.map(([s, h]) => html`<text x=${s.x} y=${h ? g.Y(s.o.t) - 9 : g.Y(s.o.t) + 18} text-anchor="middle" class=${'fl-ex' + (h ? '' : ' fl-mn')}>${fr(Math.round(s.o.t))}°</text>`)}
    ${vt.map(({ s }) => { const o = s.o, cx = (s.x + s.x1) / 2, tx = `${o.gu}`, w = 50 + tx.length * 7.4; return html`<g class=${'fl-vp' + (o.gu >= 70 ? ' fort' : '')} transform=${`translate(${cx.toFixed(1)},${g.pv})`}>
      <rect x=${-w / 2} y="-9.5" width=${w} height="19" rx="9.5"/>${o.a != null && html`<path d="M0-5l3.6 9-3.6-2.2-3.6 2.2z" transform=${`translate(${(-w / 2 + 10).toFixed(1)},0) rotate(${Math.round(o.a + 180)})`}/>`}<text x=${-w / 2 + 18} y="4">${tx}<tspan class="u"> km/h</tspan></text></g>`; })}
    ${F.mo && html`<rect x="0" y=${g.m0} width=${W} height=${g.m1 - g.m0} fill="#F5F7FB"/><line x1="0" x2=${W} y1=${g.m1} y2=${g.m1} stroke="#B9B0A0" stroke-width="1"/>
      ${haut.map(s => html`<line x1=${s.x} x2=${s.x1} y1=${g.m0 + 1.5} y2=${g.m0 + 1.5} stroke="#5A6BD6" stroke-width="1.4" stroke-dasharray="1 4" stroke-linecap="round" stroke-opacity=".7"/>`)}
      ${isoP.map(sg => sg.length > 1 ? html`<path d=${curve(sg.map(p => [p[0], p[1]]))} fill="none" stroke="#5A6BD6" stroke-width="1.6" stroke-linecap="round"/>` : html`<circle cx=${sg[0][0]} cy=${sg[0][1]} r="1.6" fill="#5A6BD6"/>`)}
      ${P.map(s => s.o.ln != null && html`<g transform=${`translate(${((s.x + s.x1) / 2).toFixed(1)},${Yz(s.o.ln).toFixed(1)})`} class="fl-ln"><path d="M0-4v8M-3.5-2l7 4M-3.5 2l7-4" stroke-width="1.4" stroke-linecap="round"/></g>`)}`}
  </svg>`; };

// ce qui a changé depuis la dernière visite (mémorisé dans ce navigateur, par lieu) : le dernier relevé d'au moins FILT (2 h) sert de référence
const filSnap = F => { const j = {}; F.D8.forEach(d => { j[d.p.k] = [d.hi, d.lo, r1(d.rn || 0), r1(d.sn || 0)]; }); F.T.forEach(t => { j[t.p.k] = [t.hi, t.lo, t.ne ? 0 : r1(t.R || 0), t.ne ? r1(t.R || 0) : 0]; }); return j; };
const filMemo = (id, j) => { let M = {}; try { M = JSON.parse(localStorage.getItem(FILK)) || {}; } catch { M = {}; } if (!M || typeof M !== 'object') M = {};
  const now = Date.now(), H = Array.isArray(M[id]) ? M[id].filter(o => o && o.t && o.j && o.t <= now) : [], ref = H.filter(o => now - o.t >= FILT).pop() || null;
  if (!H.length || now - H[H.length - 1].t >= FILT) H.push({ t: now, j }); M[id] = H.slice(-3);
  const ks = Object.keys(M).filter(k => Array.isArray(M[k]) && M[k].length).sort((a, b) => M[b][M[b].length - 1].t - M[a][M[a].length - 1].t).slice(0, 12), M2 = {}; ks.forEach(k => { M2[k] = M[k]; });
  try { localStorage.setItem(FILK, JSON.stringify(M2)); } catch { } return ref; };
const filDiff = (F, ref) => { const out = {}; if (!ref) return out; const mmT = v => v < .2 ? 'sec' : cu(v) + NB + 'mm', cmT = v => v < .2 ? '0' + NB + 'cm' : cu(v) + NB + 'cm';
  [...F.D8, ...F.T].forEach(d => { const o = ref.j[d.p.k]; if (!o) return; const [h1, l1, p1, n1] = o, h2 = d.hi, l2 = d.lo, p2 = r1(d.rn != null ? d.rn : d.ne ? 0 : d.R || 0), n2 = r1(d.sn != null ? d.sn : d.ne ? d.R || 0 : 0);
    const net = (a, b, s) => Math.abs(b - a) >= s && Math.abs(b - a) >= .5 * Math.max(a, b);
    let m = null;
    if (net(n1, n2, 2)) m = { u: n2 > n1 ? 1 : -1, t: n2 > n1 ? 'plus de neige' : 'moins de neige', v: `${cmT(n1)} → ${cmT(n2)}` };
    else if (net(p1, p2, 3)) m = { u: p2 > p1 ? 1 : -1, t: p2 > p1 ? 'plus de pluie' : 'moins de pluie', v: `${mmT(p1)} → ${mmT(p2)}` };
    else if (Math.abs(h2 - h1) >= 3) m = { u: h2 > h1 ? 1 : -1, t: h2 > h1 ? 'plus doux' : 'plus frais', v: `max ${fr(h1)} → ${fr(h2)}°` };
    else if (Math.abs(l2 - l1) >= 3) m = { u: l2 > l1 ? 1 : -1, t: l2 > l1 ? 'nuit plus douce' : 'nuit plus froide', v: `min ${fr(l1)} → ${fr(l2)}°` };
    if (m) out[d.p.k] = m; }); return out; };
const filQuand = t => { const p = paris(t), a = paris(Date.now()), h = p.h + NB + 'h'; if (p.k === a.k) return `de ${h}`; if (p.k === paris(Date.now() - 864e5).k) return `d’hier à ${h}`;
  return Date.now() - t < 6 * 864e5 ? `de ${p.j} à ${h}` : `du ${p.j} ${p.d}`; };

// créneau lu par la tête de lecture, partagé sans redessiner le fil : le résumé, la lecture et le trait s'abonnent (bus.k : dernier créneau lu)
const useBus = bus => { const [k, setK] = useState(bus.k ?? -1); useEffect(() => { const f = x => setK(x); bus.add(f); if (bus.k != null) f(bus.k); return () => bus.delete(f); }, [bus]); return k; };
// résumé des jours : jour, picto, maxi, mini, pluie ; le jour lu par la tête de lecture est surligné
function FilJours({ F, bus, va, ch }) { const k = useBus(bus);
  const cur = k >= 0 && F.SL[k] ? F.SL[k].i : -1;
  return html`<div class="fl-js" style=${`--n:${F.J.length}`}>${F.J.map(j => { const d = j.d, m = ch[d.p.k], R = j.tend ? (d.ne ? 0 : d.R) : d.rn, N = j.tend ? (d.ne ? d.R : 0) : d.sn;
    const lab = `${MAJ(d.p.j)} ${d.p.d} : ${j.tend ? 'tendance, ' : ''}${CIEL[d.im] || d.x || ''}, de ${fr(d.lo)} à ${fr(d.hi)}°${N >= .2 ? `, ${cu(N)} cm de neige` : R >= .2 ? `, ${cu(R)} mm de pluie` : ''}${m ? `, a changé depuis ta visite : ${m.t}` : ''}`;
    return html`<button type="button" class=${'fl-j' + (j.i === cur ? ' on' : '') + (j.sur ? ' sur' : '') + (j.i === 7 ? ' s7' : '') + (m ? ' fl-chg' : '')} aria-current=${j.i === cur ? 'true' : undefined} aria-label=${lab} onClick=${() => va(filJ(F, j.i), 1)}>
      <span class="fl-jn">${d.p.j.slice(0, 3)}.</span><b class="fl-jd">${d.p.d}</b>${m && html`<i class="fl-jc" aria-hidden="true"/>`}
      <img src=${'img/' + d.im + '.svg'} alt="" width="26" height="26"/><b class="fl-jh">${fr(d.hi)}°</b><span class="fl-jl">${fr(d.lo)}°</span>
      <span class=${'fl-jp' + (N >= .2 ? ' ne' : '')}>${N >= .2 ? html`${FLK7}${cu(N)}` : R >= .2 ? html`${GTF}${cu(R)}` : ''}</span></button>`; })}</div>`; }

// tête de lecture : le trait fixe et son point sur la courbe, plus la lecture en clair au-dessus du fil
function FilTete({ F, g, bus, PH }) { const k = useBus(bus);
  const s = F.SL[k], y = s ? s.o ? g.Y(s.o.t) : g.Y((s.t.lo + s.t.hi) / 2) : null;
  return html`<span class="fl-tl" style=${`left:${PH}px;height:${g.hx - 9}px`} aria-hidden="true">${y != null && html`<i style=${`top:${y.toFixed(1)}px;border-color:${s.o ? ech7(ECF, s.o.t) : '#8A94A6'}`}/>`}</span>`; }
function FilLect({ F, bus, PH, c }) { const k = useBus(bus);
  const s = F.SL[k]; if (!s) return html`<div class="fl-lc" style=${`--ph:${PH}px`}/>`;
  const J = F.J[s.i], d = J.d, jn = `${MAJ(d.p.j)} ${d.p.d}`, fa = !J.tend && FIA(d);
  const tete = html`<p class="fl-q"><span><b>${jn}</b>${s.o ? `, de ${hh7(s.o.h)} à ${hh7((s.o.h + s.o.st) % 24)}` : ', tendance'}</span>
    ${fa && html`<span class="fl-fi"><i style=${`background:${fa[0]}`}/>${fa[1]}</span>`}${s.i < 7 && !J.tend && html`<a class="fl-dj" href=${`#jour-${c.id}-${s.i}`} onClick=${e => { e.preventDefault(); go(`jour-${c.id}-${s.i}`); }}>Détail du jour</a>`}</p>`;
  if (!s.o) { const t = s.t; return html`<div class="fl-lc" style=${`--ph:${PH}px`}>${tete}<div class="fl-l1"><img src=${'img/' + t.im + '.svg'} alt="" width="40" height="40"/><b class="fl-t">${fr(t.lo)} à ${fr(t.hi)}°</b>
    <span class="fl-c">${t.x}<small>Simple tendance (modèle américain GFS et son ensemble)${t.sp != null && isFinite(t.sp) ? `, écart entre scénarios ±${NB}${t.sp}°` : ''}</small></span></div>
    <dl class="fl-f"><div><dt>${t.ne ? 'Neige' : 'Pluie'}</dt><dd>${t.R >= 1 ? `${t.mx ? 'jusqu’à ' : ''}${cu(t.R)}${NB}${t.ne ? 'cm' : 'mm'}` : 'peu ou pas'}<small>sur la journée</small></dd></div></dl></div>`; }
  const o = s.o, n = JN7(o.im, s.nt), r = iso7(o, F.z), y = o.R >= .2, q = y ? rq7(o) : rq7s(o), rs = o.f != null && o.t - o.f >= 3, b = s.b;
  const fx = [[o.vg ? 'Pluie verglaçante' : o.ne ? 'Neige' : 'Pluie', y ? html`<span style=${`color:${PLF(o)[1]}`}>${mm7(o)}</span>` : o.R >= .05 ? 'gouttes' : 'sec', q != null ? `risque ${q}${NB}%` : ''],
    ['Vent', o.w < 2 ? 'calme' : html`${o.a != null && FLF(o.a)}${o.w}${NB}km/h`, html`<span class=${o.gu >= 70 ? 'g2' : o.gu >= FILV ? 'g1' : ''}>rafales ${o.gu}</span>`],
    ['Iso 0', r.v == null ? '–' : z07(r.v), o.ln != null ? `neige dès ${NBm(o.ln)}${NB}m` : r.inc ? 'incertain' : r.inv ? 'inversion' : ''],
    ['Pression', o.pm == null ? '–' : `${Math.round(o.pm)}${NB}hPa`, '']];
  return html`<div class="fl-lc" style=${`--ph:${PH}px`}>${tete}
    <div class="fl-l1"><img src=${'img/' + n + '.svg'} alt="" width="40" height="40"/><b class="fl-t" style=${`--tc:${ech7(ECF, o.t)}`}>${fr(Math.round(o.t))}°</b>
      <span class="fl-c">${CIEL[n] || ''}${(rs || b) && html`<small>${rs ? `ressenti ${fr(Math.round(o.f))}°` : ''}${rs && b ? ', ' : ''}${b ? `entre ${fr(Math.round(b[0]))} et ${fr(Math.round(b[1]))}° selon les modèles` : ''}</small>`}</span></div>
    <dl class="fl-f">${fx.map(([a, v, w]) => html`<div><dt>${a}</dt><dd>${v}${w ? html`<small>${w}</small>` : ''}</dd></div>`)}</dl></div>`; }

// version lisible par les lecteurs d'écran : un résumé par jour et ses créneaux, en phrases
const FilA11y = ({ F }) => html`<div class="vh">${F.J.map(j => { const d = j.d;
  if (j.tend) return html`<p>${MAJ(d.p.j)} ${d.p.d}, tendance : ${d.x}, de ${fr(d.lo)} à ${fr(d.hi)}°${d.R >= 1 ? `, ${cu(d.R)} ${d.ne ? 'cm de neige' : 'mm de pluie'}` : ''}.</p>`;
  const l = F.SL.filter(s => s.i === j.i && s.o);
  return html`<h3>${MAJ(d.p.j)} ${d.p.d}${j.sur ? ', prévision moins sûre' : ''} : ${d.x}, de ${fr(d.lo)} à ${fr(d.hi)}°</h3><ul>${l.map(s => { const o = s.o, r = iso7(o, F.z), n = JN7(o.im, s.nt);
    return html`<li>${hh7(o.h)} : ${CIEL[n] || ''}, ${fr(Math.round(o.t))}°${o.f != null && o.t - o.f >= 3 ? `, ressenti ${fr(Math.round(o.f))}°` : ''}, ${o.R >= .2 ? `${o.ne ? 'neige' : 'pluie'} ${mm7(o)}` : 'sec'}, vent ${o.w}${NB}km/h${o.a != null ? ' ' + DE7[Math.round(o.a / 45) % 8] : ''}, rafales ${o.gu}${r.v != null ? `, iso 0 ${z07(r.v)}` : ''}${o.ln != null ? `, neige dès ${NBm(o.ln)} m` : ''}${o.pm != null ? `, ${Math.round(o.pm)} hPa` : ''}.</li>`; })}</ul>`; })}</div>`;

function Fil10({ S, c }) {
  const [, maj] = useState(0); useEffect(() => { if (!CI && !(c.com && c.com.z != null)) indexC().then(() => maj(x => x + 1)).catch(() => {}); }, [c]);
  useEffect(() => { if (FIAB3) f3Charge(c, S).then(ok => ok && maj(x => x + 1)); }, [c, S]);   // fiabilité v3 (aperçu ?fiab=v3)
  const zl = c.com && c.com.z != null ? c.com.z : CI ? (CI.find(x => x.k === 'c' && x.s === slug(c.n) && x.dep === DEP(c)) || {}).z ?? null : null;
  const F = useMemo(() => { const f = filPrep(S, c, zl); f.z = zl; f.id = String(c.id).replace(/\W/g, ''); return f; }, [S, c, zl, !!CI]), [vw, setVw] = useState(0), big = vw >= 640, g = useMemo(() => filY(F, big), [F, big]);
  const ref = useMemo(() => filMemo(c.id, filSnap(F)), [c.id]), ch = useMemo(() => filDiff(F, ref), [F, ref]), nch = Object.keys(ch).length;
  const [gr, setGr] = useState(T7G), vue = () => { try { sessionStorage.setItem(T7V, gr ? 't' : 'g'); } catch { } setGr(!gr); };
  const sc = useRef(null), bus = useMemo(() => new Set(), []), cur = useRef(-1), deja = useRef(''), raf = useRef(0), glis = useRef(null);
  htmPreact.useLayoutEffect(() => { const e = sc.current; if (!e) return; const m = () => setVw(e.clientWidth); m(); if (typeof ResizeObserver !== 'function') return; const o = new ResizeObserver(m); o.observe(e); return () => o.disconnect(); }, [gr]);
  const PH = Math.round((vw || 360) * .3);
  const emet = k => { if (k === cur.current) return; cur.current = bus.k = k; bus.forEach(f => f(k)); };
  const lit = () => { raf.current = 0; const e = sc.current; if (e) emet(filAt(F, e.scrollLeft)); };
  const doux = () => !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const va = (k, lisse) => { const e = sc.current, s = F.SL[cl(k, 0, F.SL.length - 1)]; if (!e || !s) return; e.scrollTo({ left: s.x, behavior: lisse && doux() ? 'smooth' : 'auto' }); if (!lisse) emet(F.SL.indexOf(s)); };
  // position de départ : demain vers 13 h (une fois par lieu) ; ensuite la lecture suit le défilement
  htmPreact.useLayoutEffect(() => { if (!vw || gr) return; if (deja.current !== c.id) { deja.current = c.id; cur.current = -1; va(filJ(F, 0)); } else { cur.current = -1; lit(); } }, [vw, c.id, gr, F]);
  const clav = e => { const k = cur.current, i = F.SL[k] ? F.SL[k].i : 0, n = e.key === 'ArrowRight' ? k + 1 : e.key === 'ArrowLeft' ? k - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? F.SL.length - 1
    : e.key === 'PageDown' ? filJ(F, Math.min(F.J.length - 1, i + 1)) : e.key === 'PageUp' ? filJ(F, Math.max(0, i - 1)) : null; if (n == null) return; e.preventDefault(); va(n, /^Page/.test(e.key)); };   // créneau par créneau : tout de suite ; jour par jour : en glissant
  // à la souris : on attrape le fil et on le fait glisser ; un simple clic amène le créneau cliqué sous la tête de lecture
  const vise = cx => { const e = sc.current; if (!e) return; const x = cx - e.getBoundingClientRect().left + e.scrollLeft - PH; let a = 0; F.SL.forEach((s, j) => { if (Math.abs((s.x + s.x1) / 2 - x) < Math.abs((F.SL[a].x + F.SL[a].x1) / 2 - x)) a = j; }); va(a, 1); };
  const down = e => { if (e.pointerType !== 'mouse' || e.button) return; const el = sc.current, x0 = e.clientX, s0 = el.scrollLeft; glis.current = false; el.style.scrollSnapType = 'none';
    const mv = ev => { const dx = ev.clientX - x0; if (Math.abs(dx) > 4) glis.current = true; if (glis.current) el.scrollLeft = s0 - dx; };
    const up = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (glis.current) { va(filAt(F, el.scrollLeft + FIL3 * 1.5), 1); setTimeout(() => { el.style.scrollSnapType = ''; }, 450); } else { el.style.scrollSnapType = ''; vise(ev.clientX); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  const trame = useMemo(() => FilTrame(F, g), [F, g]);
  const pas = d => { const k = cur.current, i = F.SL[k] ? F.SL[k].i : 0; va(filJ(F, cl(i + d, 0, F.J.length - 1)), 1); };
  const tete = html`<div class="t7tete"><h2>Les prochains jours</h2><span class="t7maj">${majL(D.run)}</span><span class="fl-bt">${!gr && html`<button type="button" class="vm-fl fl-pc" aria-label="Jour précédent" onClick=${() => pas(-1)}>‹</button><button type="button" class="vm-fl fl-pc" aria-label="Jour suivant" onClick=${() => pas(1)}>›</button>`}
    <button type="button" class=${'t7gb' + (gr ? ' on' : '')} onClick=${vue} aria-label=${gr ? 'Revenir au fil des jours' : 'Voir en graphique'} title=${gr ? 'Revenir au fil des jours' : 'Voir en graphique'}>${gr ? G10T : G10I}<span>${gr ? 'Le fil' : 'Graphique'}</span></button></span></div>`;
  if (gr) return html`<section class="vm-7 t7 t7j">${tete}<${Graphe10} S=${S} c=${c}/></section>`;
  const sj = Object.entries(ch).map(([k, m]) => { const j = F.J.find(x => x.d.p.k === k); return j && { j, m }; }).filter(Boolean);
  return html`<section class="vm-7 t7 fil" aria-label="Les prochains jours">${tete}
    <div class="fl-cad">
      <${FilJours} F=${F} bus=${bus} va=${va} ch=${ch}/>
      ${ref && html`<p class=${'fl-rv' + (nch ? ' on' : '')}>${nch ? html`<b>Depuis ta visite ${filQuand(ref.t)}${NB}:</b> ${sj.slice(0, 3).map(({ j, m }, x) => html`${x ? ' ; ' : ''}<button type="button" class="fl-rl" onClick=${() => va(filJ(F, j.i), 1)}>${j.d.p.j} ${j.d.p.d}</button> ${m.t} <span class="nw">(${m.v})</span>`)}${sj.length > 3 ? ` ; et ${sj.length - 3} autre${sj.length > 4 ? 's' : ''} jour${sj.length > 4 ? 's' : ''}` : ''}.`
        : `Pas de grand changement depuis ta visite ${filQuand(ref.t)}.`}</p>`}
      <${FilLect} F=${F} bus=${bus} PH=${PH} c=${c}/>
      <div class="fl-w">
        <div class="fl-sc" ref=${sc} tabindex="0" role="group" aria-label=${`Fil des prochains jours à ${c.n}. Flèches gauche et droite : créneau suivant ou précédent ; page suivante ou précédente : jour suivant ou précédent.`}
          style=${`scroll-padding-left:${PH}px`} onScroll=${() => { if (!raf.current) raf.current = requestAnimationFrame(lit); }} onKeyDown=${clav} onPointerDown=${down}
          onClick=${e => { if (e.pointerType === 'mouse' || e.detail === 0) return; vise(e.clientX); }}>
          <div class="fl-in" style=${`width:${F.W + (vw || 360)}px;height:${g.H + 24}px`}><span class="fl-av" style=${`width:${PH}px;height:${g.hx - 9}px`}/>
            <div class="fl-jr" style=${`left:${PH}px`}>${F.J.map(j => html`<span style=${`width:${j.w}px`}><b>${j.d.p.j.slice(0, 3)}. ${j.d.p.d}${j.tend ? html` <em>tendance</em>` : j.i === 7 ? html` <em>moins sûr</em>` : ''}</b></span>`)}</div>
            <div class="fl-tr" style=${`left:${PH}px`}>${trame}</div>
            ${F.SL.map(s => html`<span class="fl-sn" style=${`left:${PH + s.x}px`}/>`)}
          </div>
        </div>
        <${FilTete} F=${F} g=${g} bus=${bus} PH=${PH}/>
        ${F.mo && html`<span class="fl-mt" style=${`top:${g.m0 + 24 + 1}px`} aria-hidden="true">Iso 0</span>`}
      </div>
      <p class="fl-lg">Fais glisser le fil : le trait lit le moment visé. Fond bleuté : la nuit${F.SL.some(s => s.b) ? ' ; zone pâle : écart entre modèles' : ''}${F.vent ? ' ; pastille : fortes rafales (km/h)' : ''}${F.mo ? ' ; en bas, l’iso 0 entre l’altitude du lieu et 1\u00a0500\u00a0m plus haut (pointillé : plus haut encore), flocons : limite pluie-neige' : ''}.${ref ? '' : ' Reviens plus tard : un point orange marquera les jours dont la prévision a nettement changé.'}</p>
      <${FilA11y} F=${F}/>
    </div></section>`;
}
// page ville : le fil (le tableau par jour, Tab7J, reste dans le code pour comparer)
// page de test (demande de Raph) : le « fil des 10 jours » ne s'affiche qu'avec ?fil dans l'adresse (ex. embelliemeteo.com/?fil) ;
// le choix tient pour la visite (sessionStorage) ; ?fil=0 revient au bloc habituel.
const FIL_TEST = (() => { try { const q = new URLSearchParams(location.search); if (q.has('fil')) sessionStorage.setItem('embellie-fil', q.get('fil') === '0' ? '0' : '1');
  return sessionStorage.getItem('embellie-fil') === '1'; } catch (e) { return /[?&]fil(=1)?(&|$)/.test(location.search); } })();
const Sept7 = p => FIL_TEST ? html`<${Fil10} ...${p}/>` : html`<${Tab7J} ...${p}/>`;

// navigation : cartes météo et pages de suivi, rangées par thème (titres seuls dans les menus)
const SVI = { modele: 'M3 7c4-3 8 3 12 0s4-2 6-1M3 12c4-3 8 3 12 0s4-2 6-1M3 17c4-3 8 3 12 0s4-2 6-1', radar: 'M12 3.5c3.2 4.2 5.5 7.3 5.5 10a5.5 5.5 0 0 1-11 0c0-2.7 2.3-5.8 5.5-10z', vent: 'M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a2.5 2.5 0 1 1-2.5 2.5M3 16h8',
  temp: 'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z', sapin: 'M12 2l5 7h-3l5 7h-4l4 5H5l4-5H5l5-7H7zM12 21v2', neige: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9', alerte: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  tempete: 'M4 17a8 8 0 1 1 16 0M12 17l4-5', crue: 'M3 15c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 19c3 0 3-2 6-2s3 2 6 2 3-2 6-2M12 3v7M9 7l3 3 3-3',
  feu: 'M12 21c4 0 6-2.7 6-6 0-4-3-6-4-9-1 3-2 4-3.5 4C9 10 9 8 9 6c-2 2-3 5-3 9 0 3.3 2 6 6 6z', cyclone: 'M12 9.5C12 6 9 4 5 4M14.5 12C18 12 20 9 20 5M12 14.5c0 3.5 3 5.5 7 5.5M9.5 12C6 12 4 15 4 19M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  seisme: 'M2 12h4l2-6 3 12 3-9 2 3h6', volcan: 'M2 20l6-9 3 3.5 2-2.5 9 8zM11.5 8.5c0-2 1.5-2.5 1.5-4.5M15 8.5c.6-1.2 1.7-1.7 3-2', ocean: 'M3 9c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 14c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 19c3 0 3-2 6-2s3 2 6 2 3-2 6-2',
  vague: 'M2 16c2.5 0 3.5-6 8-6 3 0 4 3 2 4.5 4 1 6-2 6-6M2 20h20', maree: 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5', glace: 'M4 18l4-9 4 5 3-3 5 7zM2 20h20',
  aurore: 'M3 17c3-7 6-10 9-10s6 3 9 10M6 17c2-4 4-6 6-6s4 2 6 6', lune: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  pollen: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3', sable: 'M2 18c4-6 8-6 10-3s6 3 10-3M7 8h.01M12 6h.01M17 9h.01',
  planete: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18' };
const SVG_I = (k, s = 18, c = 'currentColor') => html`<svg aria-hidden="true" width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke=${c} stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d=${SVI[k]}/></svg>`;
const CARTES_M = [['radar', 'Pluie et radar', '#carte', 'ciel'], ['vent', 'Vent', '#carte', 'vent'], ['temp', 'Températures', '#carte', 'temp'], ['neige', 'Neige et ski', '#montagne'], ['modele', 'Cartes des modèles', '#modeles']];
// [thème, couleur, [[icône, titre, page]]]
// bouton commun des cartes : afficher ou masquer les noms posés sur la carte. Le texte dit l'action (« Afficher les noms » / « Masquer les noms »),
// le bouton est blanc quand les noms sont affichés. alerte : noms affichés d'habitude (Montagne, Feux) ; masqués, le bouton passe en jaune pour qu'on voie
// tout de suite comment les remettre (audit du 16/12 : une icône seule se touchait par mégarde et l'on ne savait pas revenir).
const OEIL = barre => html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${barre && html`<path d="M4 4l16 16"/>`}</svg>`;
const BtNoms = ({ on, tog, cls = '', mot = 'les noms', detail = '', alerte = false }) => html`<button type="button" class=${`${cls} emb-nm${!on && alerte ? ' emb-nm-x' : ''}`} role="switch" aria-checked=${on} title=${detail ? `${on ? 'Masquer' : 'Afficher'} ${detail}` : undefined} onClick=${tog}>${OEIL(!on)}<span>${on ? 'Masquer' : 'Afficher'} ${mot}</span></button>`;
// panneau d'infos posé à droite des cartes des pages de suivi (ordinateur) : une croix le ferme pour laisser toute la carte, « Infos » le rouvre (demande de Raph, 16/12).
// Le choix est retenu par page le temps de la visite (sessionStorage), jamais d'une visite à l'autre : on retrouve toujours les infos en revenant. Échap ferme.
// Fermé, le panneau reste dans la page mais glisse hors de la carte (invisible, inerte) : les pages qui mesurent sa place voient la carte entière libre.
const pnxK = id => 'embellie-pnx-' + id, pnxLit = id => { try { return sessionStorage.getItem(pnxK(id)) === '1'; } catch (e) { return false; } };
const pnxMet = (id, f) => { try { f ? sessionStorage.setItem(pnxK(id), '1') : sessionStorage.removeItem(pnxK(id)); } catch (e) { /* navigation privée */ }
  window.dispatchEvent(new CustomEvent('emb-pnx', { detail: { id, f } }));
  setTimeout(() => { const b = document.querySelector(f ? '.pnx-o' : '.pnx-x'); b && b.focus({ preventScroll: true }); }, 80); };   // le focus suit : sur « Infos » une fois fermé, sur la croix une fois rouvert
function usePnx(id, mob) {
  const [f, setF] = useState(() => pnxLit(id));
  useEffect(() => { const h = e => e.detail && e.detail.id === id && setF(e.detail.f); window.addEventListener('emb-pnx', h); return () => window.removeEventListener('emb-pnx', h); }, [id]);
  useEffect(() => { if (mob || f) return;
    const k = e => { if (e.key !== 'Escape' || e.defaultPrevented) return; const a = document.activeElement;
      if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return; if (document.querySelector('[aria-modal="true"],dialog[open]')) return; pnxMet(id, true); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [id, mob, f]);
  return !mob && f; }
const PnxX = ({ id }) => html`<button type="button" class="pnx-x" aria-label="Fermer le panneau pour voir toute la carte" title="Fermer (Échap)" onClick=${() => pnxMet(id, true)}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
const PnxO = ({ id }) => html`<button type="button" class="pnx-o" aria-label="Afficher le panneau d’infos" onClick=${() => pnxMet(id, false)}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16M18 8h-1M18 11h-1"/></svg><span>Infos</span></button>`;
const SUIVIS = [['Risques et alertes', '#D9472B', [['alerte', 'Alertes pluie', 'alertes'], ['tempete', 'Tempêtes', 'tempete'], ['crue', 'Crues et rivières', 'crues'], ['feu', 'Feux de forêt', 'feux'], ['cyclone', 'Cyclones', 'cyclones'], ['seisme', 'Séismes', 'seismes'], ['volcan', 'Volcans', 'volcans']]],
  ['Mer', '#0E7C86', [['ocean', 'Température des océans', 'oceans'], ['vague', 'Vagues et houle', 'vagues'], ['maree', 'Marées', 'marees']]],
  ['Glace et neige', '#5B8DC9', [['sapin', 'Neige à Noël', 'noel'], ['glace', 'Banquise', 'banquise'], ['neige', 'Enneigement', 'neige']]],
  ['Ciel et air', '#7B3FA0', [['aurore', 'Aurores', 'aurores'], ['lune', 'Ciel de nuit', 'ciel'], ['pollen', 'Pollens', 'pollens'], ['sable', 'Sable du Sahara', 'sable']]],
  ['Climat', '#C4561F', [['planete', 'Température de la planète', 'planete']]]];
const SUIVI_IDS = SUIVIS.flatMap(g => g[2].map(i => i[2]));
const SUIVI_DE = h => SUIVI_IDS.includes(h) || /^marees-[a-z0-9-]+$/.test(h);   // page de suivi, y compris la page d'un port (/marees/<port>)
const CHEV = html`<svg class="nd-ch" aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SvItem = ({ k, t, h, c, onClick }) => html`<a class="nd-it" href=${h} onClick=${onClick} aria-current=${'#' + ANCR() === h ? 'page' : undefined}><span class="nd-ic" style=${`background:${c}17;color:${c}`}>${SVG_I(k, 18, c)}</span><span>${t}</span></a>`;
// menu ordinateur (même logique que la barre du bas mobile, choix de Raph 16/12) : Prévisions · En direct · Modèles · Montagne · Suivis ▾, cloche « Alertes » à droite près de la recherche.
// Suivis ▾ : pastille rouge quand une tempête est en cours ou qu'il se passe quelque chose près de la ville choisie (même calcul que mobile), bloc « Près de chez toi » et
// « Tempête en cours » en tête, puis les suivis par thème. Ouverture au survol, au clic et au clavier (Échap referme et rend le focus au bouton).
// L'ancien « Cartes ▾ » disparaît : Pluie et radar, Vent, Températures sont dans En direct (choix des couches sur la carte), Neige et ski dans Montagne,
// Cartes des modèles dans Modèles ; Sources et Mentions légales restent dans le pied de page.
const CLOCHE = html`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 1h-15zM10.500 20.500h3"/></svg>`;
const NavAl = ({ base }) => html`<a class="nd-al" href="#alertes" aria-current=${base === 'alertes' ? 'page' : undefined} title="Alertes pluie, orage, neige pour ta ville">${CLOCHE}<span>Alertes</span></a>`;
function NavD({ c, vh = 'ville-' + c.id, base, hash, pres = [] }) {
  const [o, setO] = useState(null), ref = useRef(null), tm = useRef(0);
  useEffect(() => { setO(null); }, [hash]);
  useEffect(() => { if (!o) return; const k = e => { if (e.key === 'Escape') { setO(null); const b = ref.current && ref.current.querySelector(`[data-m="${o}"]`); b && b.focus(); } }, d = e => { if (ref.current && !ref.current.contains(e.target)) setO(null); };
    document.addEventListener('keydown', k); document.addEventListener('mousedown', d); return () => { document.removeEventListener('keydown', k); document.removeEventListener('mousedown', d); }; }, [o]);
  const th = useRef(0), en = k => () => { clearTimeout(tm.current); if (o !== k) th.current = Date.now(); setO(k); }, lv = () => { clearTimeout(tm.current); tm.current = setTimeout(() => setO(null), 200); }, ferme = () => setO(null);
  const suivi = SUIVI_DE(hash) && hash !== 'alertes', cur = v => v ? 'page' : undefined, TP = tempeteEnCours(), pt = !!TP || pres.length > 0;
  const fo = e => { if (!e.currentTarget.contains(e.relatedTarget)) setO(null); };
  return html`<nav class="nav navd" aria-label="Rubriques" ref=${ref}>
    <a href=${'#' + vh} aria-current=${cur((!base || base === 'jour') && !suivi && hash !== 'modeles')}>Prévisions</a>
    <a href="#carte" aria-current=${cur(base === 'carte')}>En direct</a>
    <a href="#modeles" aria-current=${cur(hash === 'modeles')}>Modèles</a>
    <a href="#montagne" aria-current=${cur(base === 'montagne')}>Montagne</a>
    <div class="nd-w nd-ws" onMouseEnter=${en('suivis')} onMouseLeave=${lv} onFocusOut=${fo}>
      <button type="button" class="nd-b" data-m="suivis" aria-expanded=${o === 'suivis'} aria-haspopup="true" aria-controls="nd-suivis" aria-current=${cur(suivi)} onClick=${() => setO(o === 'suivis' && Date.now() - th.current > 600 ? null : 'suivis')}>Suivis${pt && html`<i class="nd-pt" aria-hidden="true"/><span class="vh">${TP ? ' (tempête en cours)' : ' (à signaler près de chez toi)'}</span>`}${CHEV}</button>
      ${o === 'suivis' && html`<div class="nd-p nd-pm" id="nd-suivis">
        ${(pres.length > 0 || TP) && html`<div class="nd-haut">
          ${TP && html`<a class="nd-tpb" href="#tempete" onClick=${ferme}><i aria-hidden="true"/><span><b>Tempête en cours</b>rafales, vigilance et villes touchées heure par heure</span></a>`}
          ${pres.length > 0 && html`<div class="nd-pres"><p>Près de chez toi</p><div>${pres.map(e => html`<a href=${e.h} onClick=${ferme} target=${/^http/.test(e.h) ? '_blank' : undefined} rel=${/^http/.test(e.h) ? 'noopener' : undefined}><i style=${`background:${e.col}`} aria-hidden="true"/><span><b>${e.t}</b>${e.s}</span></a>`)}</div></div>`}</div>`}
        <div class="nd-cols">${SUIVIS.map(([g, col, its]) => html`<div class="nd-col"><p class="nd-g" style=${`color:${col}`}>${g}</p>${its.map(([k, t, id]) => html`<${SvItem} k=${k} t=${t} h=${'#' + id} c=${col} onClick=${ferme}/>`)}</div>`)}</div></div>`}</div></nav>`;
}
// bas de l'accueil : raccourcis des cartes, puis la nouvelle du jour de chaque page de suivi (chargée quand on approche)
// cyclones : la une suit le monde entier (calcul) ; si le calcul a plus de 18 h, on ne la montre pas (une liste périmée pourrait dire « aucun cyclone » à tort) ; de même pour les feux (la page dit alors « mise à jour en retard »)
/* océans, planète, banquise, enneigement : la source publie avec 1 à 2 jours de retard. La date de la donnée est lue dans le fichier et comparée au jour à Paris
   au moment de l'affichage : donnée du jour → le titre tel quel (au présent) ; sinon la phrase au passé écrite par le calcul (« passe » / « une_passe »)
   précédée de « Hier, » ou « Le 12 décembre, » ; un fichier plus ancien, sans phrase au passé, garde son titre suivi de « (données du 12 décembre) ». */
const UNE_DATEE = { oceans: j => [j.date, j.une && j.une.passe], planete: j => [j.date, j.une && j.une.passe], banquise: j => [j.poles.N.date || j.date, j.poles.N.une_passe], neige: j => [j.hemis.N.date || j.date, j.hemis.N.une_passe] };
const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const uneDatee = (t, d, passe, now = Date.now()) => { if (!t || !/^\d{4}-\d\d-\d\d$/.test(d || '')) return t; const oj = isoP(now); if (d >= oj) return t;
  const hier = d === new Date(Date.parse(oj + 'T12:00Z') - 864e5).toISOString().slice(0, 10), jd = (+d.slice(8) === 1 ? '1er' : +d.slice(8)) + ' ' + MOIS_L[+d.slice(5, 7) - 1];
  return passe ? (hier ? 'Hier, ' : 'Le ' + jd + ', ') + passe : t + (hier ? ' (données d’hier)' : ' (données du ' + jd + ')'); };
const UNE_DE = (id, j) => { try { if ((id === 'cyclones' || id === 'feux') && j.maj && Date.now() - Date.parse(j.maj) > 18 * 36e5) return null; const t = id === 'banquise' ? j.poles.N.une : id === 'neige' ? j.hemis.N.une : id === 'marees' || id === 'ciel' ? j.titre : j.une && j.une.titre;
  return t; } catch { return null; } };
// une de la page Séismes qui parle d'un volcan (éruption, regain d'activité) : le lien mène à la page Volcans, séparée depuis le 16/12
const UNE_LIEN = (id, t) => id === 'seismes' && /volcan|éruption|erupt/i.test(t || '') ? 'volcans' : id;
const UNE_ORDRE = ['noel', 'crues', 'feux', 'cyclones', 'seismes', 'oceans', 'vagues', 'marees', 'banquise', 'neige', 'aurores', 'ciel', 'pollens', 'sable', 'planete'];
/* jour.json des pages de suivi : UNE copie par page, partagée par la page elle-même, les nouvelles de l'accueil et le bas de la page ville
   (même fichier, même instant : la une ne peut plus dire « aucun cyclone » quand la page en montre trois). Relu au bout de 10 min, et à chaque
   ouverture d'une page de suivi ; quand le contenu change, l'évènement « emb-suivi » fait relire les nouvelles déjà affichées. */
const JSD = {}; const chargeSuivi = (id, frais) => { const e = JSD[id]; if (e && !frais && Date.now() - e.t < 6e5) return e.p;
  const p = fetch((window.DATA_BASE || '') + 'd/' + id + '/jour.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(id + ' ' + r.status); return r.json(); });
  JSD[id] = { t: Date.now(), p, v: e && e.v };
  p.then(j => { const v = JSON.stringify([j.maj, j.date, UNE_DE(id, j)]), x = JSD[id]; if (x && x.p === p) { const av = x.v; x.v = v; if (av && av !== v) window.dispatchEvent(new CustomEvent('emb-suivi', { detail: id })); } },
         () => { if (JSD[id] && JSD[id].p === p) delete JSD[id]; });
  return p; };
const chargeJS = id => chargeSuivi(id).catch(() => null);
const chargeUnes = () => Promise.all(UNE_ORDRE.map(id => chargeJS(id).then(j => j && UNE_DE(id, j)))).then(t => Object.fromEntries(UNE_ORDRE.map((id, k) => [id, t[k]])));
// relit les nouvelles quand une page de suivi a reçu un jour.json plus récent que celui qui a servi à les écrire
const useUnesFraiches = (pret, maj) => useEffect(() => { if (!pret) return; const f = () => maj(); addEventListener('emb-suivi', f); return () => removeEventListener('emb-suivi', f); }, [pret]);
const SV_INFO = Object.fromEntries(SUIVIS.flatMap(([g, col, its]) => its.map(([k, t, id]) => [id, { k, t, col }])));
// photos (Unsplash, licence libre) : une par carte météo et par page de suivi
const PHOTO_B = { neige:'https://images.unsplash.com/photo-1508456939591-ff69e38c6dcb',planete:'https://images.unsplash.com/photo-1614730321146-b6fa6a46bcb4',feux:'https://images.unsplash.com/photo-1764639568022-e78a62df2851',sable:'https://images.unsplash.com/photo-1761530376307-bf87d053a1c7',pollens:'https://images.unsplash.com/reserve/yra1GBrGTB65qtZpFaly_day%202.jpg',cyclones:'https://images.unsplash.com/photo-1457327289196-f38b88d97147',seismes:'https://images.unsplash.com/photo-1619266465172-02a857c3556d',crues:'https://images.unsplash.com/photo-1612466012988-4f80ea3ea759',pluie:'https://images.unsplash.com/photo-1768984418057-fa55b2ddf4e1',vent:'https://images.unsplash.com/photo-1562519990-50eb51e282b2',temperatures:'https://images.unsplash.com/photo-1689275232185-957a6dbae87b',neigeski:'https://images.unsplash.com/photo-1641109735090-7ec0f42feeb3',aurores:'https://images.unsplash.com/photo-1531366936337-7c912a4589a7',banquise:'https://images.unsplash.com/photo-1770462988029-6950a763b21d',oceans:'https://images.unsplash.com/photo-1524946274118-e7680e33ccc5',vagues:'https://images.unsplash.com/photo-1498330177096-689e3fb901ca',marees:'https://images.unsplash.com/photo-1770738501451-42719fd82213',ciel:'https://images.unsplash.com/photo-1628800439977-80f25db1c1a2',meteores:'https://images.unsplash.com/photo-1628878029448-7bed840d6d22' };
const PHOTO_ALT = { neige:"Forêt de sapins enneigée vue du ciel, en Autriche",planete:"La Terre vue de l'espace par l'équipage d'Apollo 17",feux:"Fumée d'incendie s'élevant entre de grands pins sous un ciel bleu",sable:"Ville sous un ciel orangé chargé de poussière",pollens:"Épi de graminée libérant un nuage de pollen en gros plan",cyclones:"Ouragan vu depuis l'espace",seismes:"Coulée de lave du volcan Fagradalsfjall, en Islande",crues:"Le Rhin en crue sorti de son lit près de Bonn, arbres les pieds dans l'eau",pluie:"Gouttes de pluie sur une vitre devant des fleurs et des collines vertes",vent:"Éolienne blanche dans la campagne en plein jour",temperatures:"Champ de lavande et mas provençal sous le soleil d'été",neigeski:"Piste de ski ensoleillée face aux sommets enneigés",aurores:"Aurore boréale verte dans le ciel nocturne",banquise:"Banquise et glace de mer",oceans:"Surface de l'océan",vagues:"Vague déferlante en mer",marees:"Littoral à marée basse",ciel:"Voie lactée au-dessus de l'Alsace",meteores:"Étoiles filantes des Perséides au-dessus d'une montagne, la nuit" };
const PHOTO_C = { radar: 'pluie', vent: 'vent', temp: 'temperatures', neige: 'neigeski' };
const PHOTO = id => PHOTO_B[id] ? 'img/photos/' + id + '.jpg' : null;
const PHOTO_REPLI = { meteores: 'ciel' };   // photo de repli tant que la nouvelle n'est pas encore téléchargée (workflow Photos)
const Photo = ({ id, cls }) => { const u = PHOTO(id); return u ? html`<img class=${cls} src=${u} alt="" loading="lazy" decoding="async" onError=${e => { const i = e.currentTarget, r = PHOTO_REPLI[id]; if (r && !i.dataset.r) { i.dataset.r = 1; i.src = PHOTO(r); } else i.style.visibility = 'hidden'; }}/>` : null; };
function BasAccueil({ setL, mob }) {
  const [u, setU] = useState(null), ref = useRef(null);
  useUnesFraiches(!!u, () => chargeUnes().then(setU));
  useEffect(() => { const el = ref.current; if (!el) return; let fait = false; const go = () => { if (fait) return; fait = true; chargeUnes().then(setU); };
    if (!('IntersectionObserver' in window)) { go(); return; } const ob = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { go(); ob.disconnect(); } }, { rootMargin: '600px 0px' }); ob.observe(el); return () => ob.disconnect(); }, []);
  const cartes = CARTES_M.filter(c => PHOTO_C[c[0]]).map(([k, t, h, l]) => html`<a class="ba-c" href=${h} onClick=${() => l && setL(l)}><span class="ba-ci"><${Photo} id=${PHOTO_C[k]} w=${mob ? 160 : 260} h=${mob ? 160 : 160} cls="ba-ph"/><i>${SVG_I(k, mob ? 18 : 16, '#fff')}</i></span><span>${t}</span></a>`);
  const items = u ? UNE_ORDRE.filter(id => u[id]).map(id => { const v = SV_INFO[id]; return html`<a class="ba-s" href=${'#' + UNE_LIEN(id, u[id])}><span class="ba-pf"><${Photo} id=${id} w=${mob ? 520 : 440} h=${mob ? 280 : 250} cls="ba-ph"/></span><span class="ba-st" style=${`color:${v.col}`}>${SVG_I(v.k, 17, v.col)}${v.t}</span><span class="ba-sx">${u[id]}</span></a>`; }) : [];
  const suivre = html`<div class="ba-h"><h2>À suivre</h2>${mob ? html`<button type="button" class="ba-tout" onClick=${() => window.dispatchEvent(new CustomEvent('emb-menu', { detail: 'suivis' }))}>Tout voir</button>` : html`<span class="ba-mu">${items.length || ''}${items.length ? ' pages de suivi, mises à jour chaque jour' : ''}</span>`}</div>
    ${items.length ? html`<div class="ba-g">${items}</div>` : html`<div class="ba-g ba-vide" aria-hidden="true"></div>`}`;
  return html`<section class=${'ba' + (mob ? ' ba-m' : ' ba-d')} ref=${ref} aria-label="Cartes météo et pages de suivi">
    ${mob ? html`<h2>Cartes météo</h2><div class="ba-cs">${cartes}</div>${suivre}` : html`${suivre}<div class="ba-cs"><b>Cartes météo</b>${cartes}</div>`}</section>`;
}
/* ---------- bas de la page ville : près de la ville (vraies cartes du jour avec « tu es ici » et l'info locale), cartes météo avec l'info du moment, puis le reste du monde ---------- */
const LOIN = ['cyclones', 'seismes', 'oceans', 'banquise', 'neige', 'aurores', 'planete'];   // pages de suivi « ailleurs » (le monde)
// ce qui se passe près de la ville : pluie, vent, températures (prévisions), rivière la plus proche, risque d'avalanche du massif, ciel de nuit, feux, pollens, sable, mer
function autour(c, S, J) {
  const h0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), W = S.week, A = [], calme = [], pk = paris(Date.now()).k, oj = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(Date.now());
  { let f; if ((S.r[h0] || 0) >= .1) { const k = S.r.findIndex((r, k) => k > h0 && r < .1 && (S.r[k + 1] || 0) < .1); f = 'Il pleut en ce moment' + (k > 0 ? `, jusque vers ${quand(k)}` : ''); }
    else { const k = S.r.findIndex((r, k) => k > h0 && r >= .2), d = W.find(d => d.R >= 1); f = k > 0 ? `Pluie à partir de ${quand(k)}` : d ? `Pas de pluie avant ${d.p.j} (${cu(d.R)}${NB}mm)` : 'Pas de pluie en vue cette semaine'; }
    A.push({ k: 'radar', t: 'Pluie et radar', f, h: '#carte', l: 'ciel', ph: 'pluie' }); }
  { const gh = S.g.slice(h0), kg = gh.indexOf(Math.max(...gh)) + h0, g2 = Math.max(W[0].g, W[1].g), gm = Math.max(S.g[kg] || 0, g2), qd = (S.g[kg] || 0) >= g2 ? quand(kg) : W[0].g >= W[1].g ? W[0].p.j : W[1].p.j;
    A.push({ k: 'vent', t: 'Vent', f: gm < 30 ? 'Peu de vent ces deux jours' : `Rafales jusqu’à ${gm}${NB}km/h ${/^\d/.test(qd) ? 'vers ' + qd : qd.replace(/^demain (\d)/, 'demain vers $1')}`, h: '#carte', l: 'vent', ph: 'vent', n: gm >= 70 ? 2 : gm >= 50 ? 1 : 0 }); }
  { const tn = Math.min(...S.t.slice(h0, h0 + 16)), d = W[0]; A.push({ k: 'temp', t: 'Températures', f: tn <= 0 ? `Gel cette nuit (${fr(tn)}°), ${fr(d.hi)}° demain` : `${fr(tn)}° cette nuit, ${fr(d.hi)}° demain`, h: '#carte', l: 'temp', ph: 'temperatures', n: tn <= 0 ? 1 : 0 }); }
  const cr = J.crues; if (cr && cr.rivieres && cr.bbox) { const b = cr.bbox; let m = null, md = 35; for (const r of cr.rivieres) { const d = dkm(c.la, c.lo, b[3] - r.y * (b[3] - b[1]), b[0] + r.x * (b[2] - b[0])); if (d < md) { md = d; m = r; } }
    const vg = cr.vigilance; if (m) A.push({ k: 'crue', t: 'Rivière', f: `${MAJ(m.art === 'l’' ? 'l’' : m.art + ' ')}${m.riviere} à ${m.ville} ${Math.abs(m.h24) < .05 ? 'stable' : (m.h24 > 0 ? 'monte' : 'baisse') + ` de ${Math.round(Math.abs(m.h24) * 100)}${NB}cm en 24${NB}h`}`, s: m.mot, h: '#crues', img: 'crues/vigilance.webp', b, n: m.h24 >= .5 ? 1 : 0 });
    else calme.push(['crues', 'crues', vg && vg.niveau_max !== 'vert' ? vg.phrase : 'pas de vigilance crues']); }
  const m = typeof massifDe === 'function' && c.la != null ? massifDe(c.la, c.lo) : null, sn = W.find(d => d.sn >= .5);
  if (m && m.rmax) A.push({ k: 'neige', t: 'Montagne', f: `Avalanche ${m.n} : ${m.rmax} sur 5, ${AVN[m.rmax].toLowerCase()}`, s: sn ? `Neige ${sn.p.j} ici (${cu(sn.sn)}${NB}cm)` : 'Enneigement et prévisions des stations', h: '#montagne', ph: 'neigeski', n: m.rmax >= 3 ? 1 : 0 });
  else if (sn) A.push({ k: 'neige', t: 'Neige', f: `Neige ${sn.p.j} (${cu(sn.sn)}${NB}cm)`, h: '#montagne', ph: 'neigeski' });
  const ci = J.ciel; if (ci) { const ks = []; for (let k = h0; k < N; k++) { const p = P(k); if ((p.k === pk && p.h >= 20) || (p.k !== pk && p.h <= 2 && k - h0 < 14)) ks.push(k); } const cc = ks.length ? moy(ks.map(k => S.c[k])) : null, es = (ci.essaims || []).find(e => e.actif && e.jours_avant_pic != null && Math.abs(Math.round((Date.parse(e.pic) - Date.parse(oj)) / 864e5)) <= 2);
    const ici = cc == null ? '' : cc < .35 ? 'ciel dégagé ici' : cc < .75 ? 'ciel partagé ici' : 'ciel couvert ici', jp = es ? Math.round((Date.parse(es.pic) - Date.parse(oj)) / 864e5) : 0;
    A.push({ k: 'lune', t: 'Ciel de nuit', f: es ? `${es.nom} : pic ${jp <= 0 ? 'cette nuit' : jp === 1 ? 'demain soir' : 'dans ' + jp + ' jours'}` : (ci.titre || 'Ciel de nuit'), s: (ici ? MAJ(ici) + ' ce soir' : '') + (es && es.conseil ? (ici ? ' · ' : '') + es.conseil.split(':')[0].toLowerCase() : ''), h: '#ciel', ph: es ? 'meteores' : 'ciel' }); }
  const fx = J.feux && J.feux.france; if (fx && fx.deps) { const b = fx.bbox; let dp = null, md = 1e9; for (const d of fx.deps) { const e = dkm(c.la, c.lo, b[3] - d.y * (b[3] - b[1]), b[0] + d.x * (b[2] - b[0])); if (e < md) { md = e; dp = d; } } if (md > 90) dp = null;   /* centre du département ou du pays à plus de 90 km : la ville est hors de la carte du danger, on n'en attribue pas un au hasard */
    const ij = Math.max(0, (fx.jours || []).findIndex(j => j.date === oj)), nv = dp ? dp.niv[ij] || 0 : 0, nm = J.feux.classes && J.feux.classes[nv] ? J.feux.classes[nv].nom : '';
    if (dp && nv >= 2) A.push({ k: 'feu', t: 'Feux de forêt', f: `Danger ${nm} ${enDep(dp.nom)}`, h: '#feux', img: 'feux/' + ((fx.jours[ij] || {}).carte || 'france_J0.webp'), b, n: nv >= 3 ? 2 : 1 }); else if (dp) calme.push(['feux', 'feux de forêt', `${dp.nom} : ${nm}`]); }
  const po = J.pollens; if (po && po.villes) { let v = null, md = 80; for (const x of po.villes) { const d = dkm(c.la, c.lo, x.la, x.lo); if (d < md) { md = d; v = x; } } const n = v ? Math.max(0, ...Object.values(v.plantes).map(p => p.niv || 0)) : 0;
    if (n >= 2) A.push({ k: 'pollen', t: 'Pollens', f: `Pollens ${(po.niveaux[n] || {}).nom || ''} à ${v.nom}`, h: '#pollens', ph: 'pollens', n: n >= 3 ? 1 : 0 }); else calme.push(['pollens', 'pollens', v ? (po.niveaux[n] || {}).nom || 'nul' : 'hors saison']); }
  const sa = J.sable; if (sa) { if (sa.etat && sa.etat !== 'calme') A.push({ k: 'sable', t: 'Sable du Sahara', f: sa.phrase, h: '#sable', img: 'sable/' + ((sa.carte || {}).fichier || 'maintenant.webp'), b: (sa.carte || {}).bbox }); else calme.push(['sable', 'sable du Sahara', 'pas en vue']); }
  if (typeof surMer === 'function' && surMer(c)) A.push({ k: 'vague', t: 'Vagues et marées', f: 'Hauteur des vagues et horaires des marées', h: '#vagues', ph: 'vagues' });
  return { A, calme };
}
function useAutour(c, ref) { const [J, setJ] = useState(null);
  useUnesFraiches(!!J, () => chargeUnes().then(unes => setJ(J => J && { ...J, unes })));
  useEffect(() => { const el = ref.current; let fait = false; const go = () => { if (fait) return; fait = true; Promise.all([...['crues', 'feux', 'ciel', 'pollens', 'sable'].map(chargeJS), typeof chargeBRA === 'function' ? chargeBRA() : null, chargeUnes()]).then(([crues, feux, ciel, pollens, sable, , unes]) => setJ({ crues, feux, ciel, pollens, sable, unes })); };
    if (!el || !('IntersectionObserver' in window)) { go(); return; } const ob = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { go(); ob.disconnect(); } }, { rootMargin: '600px 0px' }); ob.observe(el); return () => ob.disconnect(); }, [c.id]);
  return J; }
const Calme = ({ L }) => L.length ? html`<p class="bx-calme"><span class="bx-ok">${SVG_I('alerte', 15, '#1B7F45')}Rien à signaler</span>${L.map(([id, t, x], i) => html`${i ? ' · ' : ' '}<a href=${'#' + id}>${t}</a> <span class="mu">(${x})</span>`)}</p>` : null;
// n : nombre de nouvelles montrées (sur ordinateur, la colonne de droite en montre autant que la place le permet)
const Ailleurs = ({ u, mob, img, n, ids = LOIN, titre = 'Ailleurs' }) => { const L = ids.filter(id => u && u[id] && SV_INFO[id]).slice(0, n != null ? n : mob ? 4 : 6); return L.length ? html`<div class="bx-ail"><div class="ba-h"><h2>${titre}</h2><button type="button" class="ba-tout" onClick=${() => window.dispatchEvent(new CustomEvent('emb-menu', { detail: 'suivis' }))}>Toutes les pages de suivi</button></div>
  <div class="bx-al">${L.map(id => { const v = SV_INFO[id]; return html`<a href=${'#' + UNE_LIEN(id, u[id])}>${img ? html`<span class="bx-mi"><${Photo} id=${id} cls="ba-ph"/></span>` : html`<span class="bx-ic" style=${`background:${v.col}17`}>${SVG_I(v.k, 17, v.col)}</span>`}<span><b style=${`color:${v.col}`}>${v.t}</b><span>${u[id]}</span></span></a>`; })}</div></div>` : null; };
// (2) vraies cartes : la carte du jour de chaque suivi, avec un point là où tu es ; photos gardées pour les cartes météo, mais avec l'info du moment
const Vign = ({ src, b, c, r }) => { const p = b && c && c.la != null ? [(c.lo - b[0]) / (b[2] - b[0]), (b[3] - c.la) / (b[3] - b[1])] : null;
  return html`<span class="bx-v"><span class="bx-vi" style=${`aspect-ratio:${r || 1}`}><img src=${(window.DATA_BASE || '') + 'd/' + src} alt="" loading="lazy" decoding="async" onLoad=${e => { const i = e.currentTarget; i.parentNode.style.aspectRatio = i.naturalWidth + '/' + i.naturalHeight; }} onError=${e => { e.currentTarget.style.visibility = 'hidden'; }}/>${p && p[0] > 0 && p[0] < 1 && p[1] > 0 && p[1] < 1 && html`<i class="bx-dot" style=${`left:${p[0] * 100}%;top:${p[1] * 100}%`}/>`}</span></span>`; };
// les trois blocs du bas : près de la ville, cartes météo, ailleurs
const BxPres = ({ c, X }) => html`<div class="ba-h"><h2>Près de ${c.n}</h2></div>
  ${X ? html`<div class="bx-cg">${X.A.filter(a => !a.l).map(a => html`<a class=${'bx-k' + (a.n === 2 ? ' n2' : a.n ? ' n1' : '')} href=${a.h}>${a.img ? html`<${Vign} src=${a.img} b=${a.b} c=${c}/>` : html`<span class="bx-v bx-p"><${Photo} id=${a.ph} cls="ba-ph"/></span>`}<span class="bx-kt">${SVG_I(a.k, 16, '#2563C9')}${a.t}</span><b class="bx-f">${a.f}</b>${a.s && html`<span class="bx-s">${a.s}</span>`}</a>`)}</div><${Calme} L=${X.calme}/>` : html`<div class="bx-cg bx-att" aria-hidden="true"/>`}`;
// cartes météo : une vignette de fond de carte par couche (comme le sélecteur de la carte), juste le titre
const VG_CARTE = { radar: 'pluie', vent: 'vent', temp: 'temp' };
const VgImg = ({ n }) => html`<img class="ba-ph" src=${'img/vg_' + n + '.webp'} alt="" loading="lazy" decoding="async" width="640" height="320" onError=${e => { e.currentTarget.style.visibility = 'hidden'; }}/>`;
const BxCartes = ({ X, setL }) => html`<div class="ba-h bx-h2"><h2>Cartes météo</h2></div>
  <div class="bx-pg">${(X ? X.A.filter(a => a.l) : []).map(a => html`<a class="bx-ph" href=${a.h} onClick=${() => a.l && setL(a.l)}><${VgImg} n=${VG_CARTE[a.k] || a.k}/><span><b>${a.t}</b></span></a>`)}<a class="bx-ph" href="#modeles"><${VgImg} n="modeles"/><span><b>Cartes des modèles</b></span></a></div>`;
// téléphone (et ordinateur étroit) : les trois blocs l'un sous l'autre
function BasV2({ c, S, setL, mob, cote }) { const ref = useRef(null), J = useAutour(c, ref), X = J ? autour(c, S, J) : null;
  return html`<section class=${'bx bx2' + (mob ? ' bx-m' : cote ? ' bx-a' : ' bx-d')} ref=${ref} aria-label="Cartes et pages de suivi près de la ville">
    <${BxPres} c=${c} X=${X}/><${BxCartes} X=${X} setL=${setL}/>${J && html`<${Ailleurs} u=${J.unes} mob=${mob} img/>`}</section>`; }
/* ordinateur : les 7 jours dans la colonne principale, et à droite « Près de la ville », les cartes météo et « ailleurs ».
   Les deux colonnes finissent à la même hauteur : on mesure, puis on garde à droite ce qui tient (les nouvelles « ailleurs » une à une) ;
   ce qui dépasse passe sous les 7 jours (cartes météo) ou en bas de page sur toute la largeur. */
const BXCM = 181, BXET = 50;   // hauteur des cartes météo sous les 7 jours (titre + une rangée de 4 photos de 120 px, voir .bx-dm) ; elles s'allongent au plus de BXET px pour finir avec la colonne de droite
function BasCote({ c, S, setL, sept }) {
  const ref = useRef(null), sRef = useRef(null), aRef = useRef(null), J = useAutour(c, ref), X = J ? autour(c, S, J) : null, nL = J ? LOIN.filter(id => J.unes && J.unes[id]).length : 0;
  const [pl, setPl] = useState(null), [ser, setSer] = useState(() => typeof matchMedia === 'function' && matchMedia('(max-width:1100px)').matches);
  useEffect(() => { setPl(null); }, [c.id]);
  useEffect(() => { let t = 0, w = innerWidth; const f = () => { clearTimeout(t); t = setTimeout(() => { if (innerWidth === w) return; w = innerWidth; setSer(matchMedia('(max-width:1100px)').matches); setPl(null); }, 150); };
    addEventListener('resize', f); let t2 = 0; const ro = 'ResizeObserver' in window && sRef.current ? new ResizeObserver(() => { clearTimeout(t2); t2 = setTimeout(() => setPl(null), 120); }) : null; ro && ro.observe(sRef.current); return () => { removeEventListener('resize', f); clearTimeout(t); clearTimeout(t2); ro && ro.disconnect(); }; }, []);
  // colonne de droite collante dans les deux sens : en descendant elle défile avec la page puis reste calée en bas de l'écran (jamais de blanc),
  // en remontant elle redescend avec la page puis reste calée en haut (sous l'en-tête) ; si elle tient dans l'écran, simplement calée en haut
  useEffect(() => { const a = aRef.current; if (!a || ser) return; let y = scrollY, t = null, raf = 0;
    const hh = () => (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 72) + 16;
    const maj = () => { raf = 0; const H = a.offsetHeight, hi = hh(), lo = Math.min(hi, innerHeight - H - 16), dy = scrollY - y; y = scrollY;
      t = t == null ? hi : Math.max(lo, Math.min(hi, t - dy)); a.style.top = Math.round(t) + 'px'; };
    const f = () => { if (!raf) raf = requestAnimationFrame(maj); };
    maj(); addEventListener('scroll', f, { passive: true }); addEventListener('resize', f);
    return () => { removeEventListener('scroll', f); removeEventListener('resize', f); cancelAnimationFrame(raf); }; }, [ser, c.id]);
  // mesure (tout à droite) puis choix de la disposition dont les deux colonnes finissent le plus près l'une de l'autre
  htmPreact.useLayoutEffect(() => { if (pl || !X || ser || !sRef.current || !aRef.current) return;
    const a = aRef.current, t0 = a.getBoundingClientRect().top, bas = el => el ? el.getBoundingClientRect().bottom - t0 : 0, Hm = sRef.current.getBoundingClientRect().height;
    const hp = bas(a.querySelector('.bx-calme') || a.querySelector('.bx-cg')), hc = bas(a.querySelector('.bx-pg')) - hp, it = [...a.querySelectorAll('.bx-al a')].map(bas);
    const C = [{ c: 'b', l: 'b', d: hp - Hm }, { c: 'm', l: 'b', d: hp - Hm - BXCM }, { c: 'a', l: 'b', d: hp + hc - Hm }];
    it.forEach((y, k) => { if (k >= 1) { C.push({ c: 'a', l: 'a', n: k + 1, d: y - Hm }); C.push({ c: 'm', l: 'a', n: k + 1, d: y - hc - Hm - BXCM }); } });
    // écart restant entre les deux colonnes (les cartes météo sous les 7 jours rattrapent jusqu'à BXET px) ; à écart voisin, on préfère garder les blocs à droite
    const sc = o => (o.c === 'm' && o.d > 0 && o.d <= BXET ? o.d / 4 : Math.abs(o.d)) + (o.c === 'a' ? 0 : 24) + (o.l === 'a' ? 0 : 24);
    setPl(C.reduce((x, o) => sc(o) < sc(x) ? o : x)); }, [pl, J, ser, c.id]);
  const P = ser ? { c: 'b', l: 'b' } : pl || { c: 'a', l: 'a', n: nL };
  return html`<div class="vd-b7" ref=${ref}><div class="vd-b7m vd-bas vd-bas1"><div ref=${sRef}>${sept}</div>${P.c === 'm' && html`<section class="bx bx2 bx-d bx-dm" aria-label="Cartes météo" style=${P.d > 0 && P.d <= BXET ? `--bxh:${120 + Math.round(P.d)}px` : ''}><${BxCartes} X=${X} setL=${setL}/></section>`}</div>
    ${!ser && html`<aside class="vd-b7a" ref=${aRef} aria-label="Autour de la ville"><section class="bx bx2 bx-a" aria-label="Cartes et pages de suivi près de la ville"><${BxPres} c=${c} X=${X}/>${P.c === 'a' && html`<${BxCartes} X=${X} setL=${setL}/>`}${J && P.l === 'a' && html`<${Ailleurs} u=${J.unes} img n=${P.n}/>`}</section></aside>`}</div>
    ${(ser || P.c === 'b' || P.l === 'b') && html`<section class="bx bx2 bx-d" aria-label="Cartes météo et pages de suivi">${ser && html`<${BxPres} c=${c} X=${X}/>`}${P.c === 'b' && html`<${BxCartes} X=${X} setL=${setL}/>`}${J && P.l === 'b' && html`<${Ailleurs} u=${J.unes} img/>`}</section>`}`;
}

function MenuM({ c, pres = [] }) { const [o, set] = useState(false);
  useEffect(() => { const f = e => set(e && e.detail === 'suivis' ? 'suivis' : true); window.addEventListener('emb-menu', f); return () => window.removeEventListener('emb-menu', f); }, []);
  useEffect(() => { if (!o) return; const k = e => { if (e.key === 'Escape') set(false); }; document.addEventListener('keydown', k); document.body.classList.add('vm-mo'); return () => { document.removeEventListener('keydown', k); document.body.classList.remove('vm-mo'); }; }, [o]);
  const f = () => set(false);
  return html`<div class="vm-menu"><button type="button" class="vm-mb" aria-expanded=${o} aria-label="Menu" onClick=${() => set(!o)}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
    ${o && html`<nav class="vm-md" aria-label=${o === 'suivis' ? 'Suivis' : 'Menu'} role="dialog" aria-modal="true"><div class="vm-mh"><b>${o === 'suivis' ? 'Suivis' : 'Menu'}</b><button type="button" class="vm-mx" aria-label="Fermer le menu" onClick=${f} ref=${el => el && setTimeout(() => el.focus(), 0)}>✕</button></div>
      ${o !== 'suivis' && html`<div class="vm-mr">${[['#ville-' + c.id, 'Prévisions'], ['#jours-' + c.id, '10 jours'], ['#montagne', 'Montagne']].map(([h, t]) => html`<a href=${h} onClick=${f}>${t}</a>`)}</div>`}
      ${pres.length > 0 && html`<div class="vm-pres"><p>Près de chez toi</p>${pres.map(e => html`<a href=${e.h} onClick=${f} target=${/^http/.test(e.h) ? '_blank' : undefined} rel=${/^http/.test(e.h) ? 'noopener' : undefined}><i style=${`background:${e.col}`} aria-hidden="true"/><span><b>${e.t}</b>${e.s}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg></a>`)}</div>`}
      ${o !== 'suivis' && html`<a class="vm-al" href="#alertes" onClick=${f}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 1h-15zM10.500 20.500h3"/></svg><span><b>Alertes</b>pluie, orage, neige : reçois une alerte pour ta ville</span></a>`}
      ${tempeteEnCours() && html`<a class="vm-tp" href="#tempete" onClick=${f}><i aria-hidden="true"/><span><b>Tempête en cours</b>rafales, vigilance et villes touchées heure par heure</span></a>`}
      ${noelSaison() && html`<div class="vm-mg"><p style="color:#5B8DC9">En ce moment</p><${SvItem} k="sapin" t=${noelCle() === 'noel' ? 'Neige à Noël' : 'Neige au Nouvel An'} h="#noel" c="#5B8DC9" onClick=${f}/></div>`}
      ${[...(o === 'suivis' ? [] : [['Cartes météo', '#2563C9', CARTES_M.map(([k, t, h]) => [k, t, h.slice(1)])]]), ...SUIVIS].map(([g, col, its]) => html`<div class="vm-mg"><p style=${`color:${col}`}>${g}</p>${its.map(([k, t, id]) => html`<${SvItem} k=${k} t=${t} h=${'#' + id} c=${col} onClick=${f}/>`)}</div>`)}<div class="vm-ml">${o !== 'suivis' && [...CONF, ...LEGAL].map(([id, t]) => html`<a href=${'#' + id} onClick=${f} aria-current=${ANCR() === id ? 'page' : undefined}>${t}</a>`)}</div></nav>`}</div>`; }
/* ---------- autour du lieu (référencement et navigation, en bas des pages ville) : fil d'Ariane Accueil › département › lieu, communes voisines
   (les 12 plus proches, toutes limites de département confondues), sommets, cols et stations proches, page du département (/departement/<nom>-<code>).
   Données : seo/lieux/<préfixe du code postal>.json et p-<dép>.json, les mêmes petits fichiers que le serveur, chargés quand le bloc approche de l'écran ;
   on ne lit que les fichiers dont l'emprise passe près du lieu (bornes lat min, lat max, lon min, lon max de chaque fichier, ci-dessous). ---------- */
const AUT_B = s => Object.fromEntries(s.split(';').map(x => { const [k, v] = x.split(':'); return [k, v.split(',').map(Number)]; }));
const AUT_C = AUT_B('01:45.6,46.5,4.7,6.2;02:48.8,50.1,3,4.3;03:45.9,46.8,2.3,4;04:43.7,44.6,5.5,6.9;05:44.2,45.1,5.4,7;06:43.5,44.3,6.7,7.7;07:44.2,45.4,3.8,4.9;08:49.2,50.2,4,5.4;09:42.5,43.3,0.8,2.2;10:47.9,48.7,3.4,4.9;11:42.7,43.5,1.7,3.2;12:43.7,44.9,1.8,3.4;13:43.1,43.9,4.4,5.8;14:48.8,49.5,-1.2,0.5;15:44.6,45.5,2.1,3.4;16:45.2,46.2,-0.5,0.9;17:45.1,46.4,-1.6,0;18:46.4,47.6,1.8,3.1;19:44.9,45.8,1.2,2.6;20:41.3,43,8.5,9.6;21:46.9,48.1,4,5.5;22:48.1,48.9,-3.7,-1.9;23:45.6,46.5,1.4,2.6;24:44.5,45.7,0,1.5;25:46.5,47.6,5.7,7.1;26:44.1,45.4,4.6,5.8;27:48.6,49.5,0.3,1.8;28:47.9,49,0.8,2;29:47.7,48.8,-5.1,-3.4;30:43.5,44.5,3.2,4.8;31:42.7,43.9,0.4,2.1;32:43.3,44.1,-0.3,1.2;33:44.2,45.6,-1.2,0.3;34:43.2,44,2.6,4.2;35:47.6,48.7,-2.3,-1;36:46.3,47.3,0.9,2.2;37:46.7,47.7,0,1.3;38:44.7,45.9,4.7,6.2;39:46.2,47.3,5.2,6.2;40:43.5,44.5,-1.5,0.1;41:47.2,48.1,0.6,2.2;42:45.2,46.3,3.7,4.8;43:44.7,45.5,3,4.5;44:46.8,47.9,-2.6,-0.9;45:47.5,48.4,1.5,3.1;46:44.2,45.1,1,2.2;47:44,44.8,-0.1,1.1;48:44.1,45,3,4;49:46.9,47.8,-1.3,0.2;50:48.5,49.7,-1.9,-0.7;51:48.5,49.4,3.4,5.1;52:47.6,48.7,4.7,5.9;53:47.7,48.6,-1.3,0;54:48.3,49.6,5.4,7.1;55:48.4,49.6,4.9,5.9;56:47.2,48.2,-3.8,-2.1;57:48.5,49.6,5.9,7.6;58:46.6,47.6,2.8,4.2;59:49.9,51.1,2.1,4.2;60:49,49.8,1.7,3.2;61:48.2,49,-0.9,1;62:50,51,1.5,3.2;63:45.3,46.3,2.4,4;64:42.8,43.6,-1.8,0;65:42.7,43.6,-0.3,0.7;66:42.3,42.9,1.8,3.2;67:48.1,49.1,6.9,8.2;68:47.4,48.3,6.9,7.7;69:45.4,46.3,4.3,5.2;70:47.2,48,5.3,6.8;71:46.1,47.2,3.6,5.5;72:47.6,48.5,-0.4,0.9;73:45.1,46,5.6,7.1;74:45.7,46.5,5.8,7;75:48.8,48.9,2.3,2.4;76:49.2,50.1,0,1.8;77:48.1,49.1,2.4,3.5;78:48.4,49.1,1.4,2.2;79:45.9,47.1,-0.8,0.2;80:49.5,50.4,1.3,3.2;81:43.4,44.2,1.5,2.9;82:43.8,44.4,0.7,2;83:43,43.8,5.7,6.9;84:43.6,44.4,4.6,5.7;85:46.3,47.1,-2.4,-0.5;86:46,47.2,-0.1,1.2;87:45.4,46.4,0.6,1.9;88:47.8,48.6,5.4,7.2;89:47.3,48.4,2.8,4.3;90:47.4,47.8,6.7,7.2;91:48.3,48.8,1.9,2.6;92:48.7,49,2.1,2.4;93:48.8,49,2.3,2.6;94:48.6,48.9,2.3,2.6;95:48.9,49.3,1.6,2.6');
const AUT_P = AUT_B('01:45.6,46.5,5.3,6.2;03:45.9,46.2,3.1,3.8;04:43.7,44.7,5.6,7;05:44.1,45.2,5.4,7.1;06:43.4,44.4,6.6,7.8;07:44.3,45.4,3.9,4.8;08:49.6,50,4.7,5.2;09:42.5,43.1,0.8,2.2;11:42.6,43.5,1.7,2.9;12:43.6,44.7,2.4,3.5;13:43.2,43.6,5.3,5.7;15:44.9,45.4,2.4,3.2;19:44.9,45.7,1.8,2.5;21:47.2,47.3,4.8,4.9;22:48.3,48.5,-3.3,-2.5;23:45.7,46.1,1.5,2.2;25:46.6,47.4,6,7.2;26:44.1,45.3,4.8,5.9;29:48.4,48.5,-3.9,-3.8;2a:41.6,42.4,8.6,9.4;2b:41.8,43,8.7,9.5;30:43.9,44.5,3.3,4.3;31:42.6,43.1,0.4,1;34:43.3,44,2.6,3.9;38:44.7,45.7,4.9,6.4;39:46.2,47,5.5,6.3;42:45.3,46.2,3.7,4.8;43:44.8,45.3,3.6,4.5;46:44.8,44.9,2,2.1;48:44.1,45,2.9,4;52:47.9,48.5,5.1,5.4;54:48.4,48.9,6.2,7.1;57:48.5,49.3,6,7.6;58:47,47.3,4,4.1;61:48.6,48.7,-0.5,-0.4;63:45.3,46,2.7,4;64:42.7,43.4,-1.9,-0.2;65:42.6,43.1,-0.4,0.7;66:42.2,42.9,1.6,3.2;67:48.2,49.1,7.1,7.9;68:47.3,48.3,6.8,7.7;69:45.5,46.3,4.3,4.9;70:47.5,48,6.1,6.8;71:46.2,46.8,4.3,4.9;73:45,46,5.7,7.2;74:45.7,46.4,5.8,7.1;81:43.4,43.8,2,2.9;83:43.1,43.9,5.6,7;84:43.8,44.3,4.9,5.4;87:45.7,46.1,0.9,1.9;88:47.8,48.5,5.8,7.2;90:47.7,47.9,6.7,7');
const AUT_F = {}, autF = f => AUT_F[f] || (AUT_F[f] = fetch('seo/lieux/' + f + '.json').then(r => r.ok ? r.json() : null).catch(() => { delete AUT_F[f]; return null; }));
// fichiers étrangers (Belgique, Suisse, Luxembourg) : leur emprise est dans seo/index.json (« bornes », outils/seo_lieux.py) ; p = lieux de montagne
const autEtr = p => { const b = NAVA.cpl && NAVA.cpl.bornes || {}, o = {}; for (const k in b) if (k.startsWith('p-') === !!p) o[p ? k.slice(2) : k] = b[k]; return o; };
const autPres = (B, la, lo, R) => Object.keys(B).filter(k => { const [a0, a1, o0, o1] = B[k]; return dkm(la, lo, cl(la, a0, a1), cl(lo, o0, o1)) <= R; });
// page du département : vraie adresse sur embelliemeteo.com (ailleurs, copie GitHub ou locale : lien vers le site, la page n'existe que là)
const depUrl = d => (NAVA.chemin ? location.origin : 'https://embelliemeteo.com') + '/departement/' + ESLUG(DEPN[d] || d) + '-' + String(d).toLowerCase();
const AUT_KM = d => (d < 1 ? '< 1' : Math.round(d)) + NB + 'km';
function useAutourDe(c, ref) { const [A, setA] = useState(null);
  useEffect(() => { setA(null); if (c.la == null) return; let fini = false, fait = false;
    const go = () => { if (fait) return; fait = true; if (paysDe(DEP(c)) && !NAVA.cpl) { cplSeo().then(() => { fait = false; go(); }); return; } const d = depBase(DEP(c)), BC = { ...AUT_C, ...autEtr(0) }, BP = { ...AUT_P, ...autEtr(1) }, pre = paysDe(d) ? null : /^2[AB]$/i.test(d) ? '20' : d,
      fc = [...new Set([pre, ...autPres(BC, c.la, c.lo, 20)])].filter(k => BC[k]), fp = autPres(BP, c.la, c.lo, 30);
      Promise.all([...fc.map(autF), ...fp.map(k => autF('p-' + k)), autF('stations')]).then(R => { if (fini) return;
        const moi = SLUGS.get(c.id), dk = (a, o) => dkm(c.la, c.lo, a, o), vu = new Set();
        const com = R.slice(0, fc.length).flatMap(o => o && o.c || []).filter(r => r[0] !== c.id && r[1] !== moi && !vu.has(r[0]) && vu.add(r[0])).map(r => ({ k: 'c', id: r[0], s: r[1], n: r[2], dep: r[7], d: dk(r[5], r[6]) })).sort((a, b) => a.d - b.d).slice(0, 12);
        const P = R.slice(fc.length, fc.length + fp.length).flatMap(o => o && o.p ? o.p.map(r => ({ k: 's', id: r[0], s: r[1], n: r[2], z: r[3], ty: r[4], dep: r[8] || o.dep, d: dk(r[5], r[6]) })) : []).filter(o => o.id !== c.id);
        // sommets et cols : les plus hauts à moins de 15 km (30 km s'il y en a trop peu) ; cols routiers ou connus (« Col … ») seulement, pas les pas et brèches de randonnée
        const pres = (L, n) => { const a = L.filter(o => o.d <= 15); return (a.length >= Math.min(3, n) ? a : L.filter(o => o.d <= 30)).sort((a, b) => b.z - a.z).slice(0, n); };
        const som = [...pres(P.filter(o => o.ty === 'sommet'), 5), ...pres(P.filter(o => o.ty === 'col' && /^col /i.test(o.n)), 3)];
        // stations : fiches complètes (/montagne/<id>) à moins de 40 km, puis petites stations à moins de 15 km
        const ST = R[R.length - 1] || {}, fi = Object.entries(ST).map(([k, v]) => ({ k: 'm', id: k, n: v[0], d: dk(v[4], v[5]) })).filter(o => o.d <= 40).sort((a, b) => a.d - b.d).slice(0, 4);
        const nm = x => ESLUG(x).replace(/^domaine-skiable-/, ''), pt = P.filter(o => o.ty === 'station' && o.d <= 15 && !/^domaine skiable/i.test(o.n) && !fi.some(f => nm(o.n).includes(nm(f.n)) || nm(f.n).includes(nm(o.n)))).sort((a, b) => a.d - b.d);
        // stations retenues (fiches d'abord), puis rangées par distance ; celle qui porte le nom du lieu (« Saint-Pierre-de-Chartreuse », vraie station à 2 km du village) en tête
        const moiN = ESLUG(c.n), sta = [...fi, ...pt].slice(0, 5).map(o => ({ ...o, ici: ESLUG(o.n) === moiN })).sort((a, b) => b.ici - a.ici || a.d - b.d);
        // homonymes parmi les communes voisines (Saint-Pierre-d'Entremont, Isère et Savoie) : le département entre parenthèses
        const nbN = {}; com.forEach(o => { nbN[o.n] = (nbN[o.n] || 0) + 1; }); com.forEach(o => { const dn = DEPN[depBase(o.dep).toUpperCase()] || (DEPE[depBase(o.dep).toUpperCase()] || [])[0]; if (nbN[o.n] > 1 && dn) o.nd = o.n + ' (' + dn + ')'; });
        [...com, ...som, ...sta.filter(o => o.k === 's')].forEach(o => apprend(o.id, o.s));
        setA({ com, som, sta }); }); };
    const el = ref.current; if (!el || !('IntersectionObserver' in window)) { go(); return () => { fini = true; }; }
    const ob = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { go(); ob.disconnect(); } }, { rootMargin: '800px 0px' }); ob.observe(el);
    return () => { fini = true; ob.disconnect(); }; }, [c.id]);
  return A; }
function Autour({ c, setCity, mob }) { const ref = useRef(null), A = useAutourDe(c, ref), d = depBase(DEP(c)), pe = paysDe(d), dn = pe ? null : DEPN[d];
  // clic : on ouvre le lieu dans le site sans recharger (vraie adresse dans href pour les robots, nouvel onglet et clic droit)
  const vers = (e, o) => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); const h = e.currentTarget.href;
    commune({ k: o.k, id: o.id, n: o.n, dep: o.dep }).then(v => { retiens(v); setCity(v, true, 'autour'); go('ville-' + v.id); }).catch(() => { location.href = h; }); };
  const L = (o, x) => html`<li><a href=${'#ville-' + o.id} onClick=${e => vers(e, o)}>${o.nd || o.n}</a> <small>${x}</small></li>`;
  const nomSt = o => o.ici ? 'Station ' + (/^[aeiouyàâéèêîôûh]/i.test(o.n) ? 'd’' : 'de ') + o.n : o.n;
  const G = (t, l) => l.length > 0 && html`<div class="aut-b"><h3>${t}</h3><ul class="aut-l">${l}</ul></div>`;
  // replié par défaut : le visiteur n'a qu'une ligne ; les liens restent dans la page (repliés, pas chargés au clic), Google les lit et les suit
  return html`<section class=${'aut' + (mob ? ' aut-m' : '')} ref=${ref} aria-labelledby="aut-t">
    <nav class="ari" aria-label="Fil d’Ariane"><ol><li><a href=${H('')}>Accueil</a></li>${dn && html`<li><a href=${depUrl(d)}>${dn}</a></li>`}${pe && html`<li><span>${pe}</span></li>${d !== 'LU' && html`<li><span>${depLong(d)}</span></li>`}`}<li><span aria-current="page">${c.n}</span></li></ol></nav>
    <details class="aut-d"><summary><h2 id="aut-t">Autour de ${c.n}</h2><span class="aut-s">communes, sommets, stations</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></summary>
    ${!A ? html`<div class="aut-att" aria-hidden="true"/>` : html`<div class="aut-g">
      ${G('Communes voisines', A.com.map(o => L(o, AUT_KM(o.d))))}
      ${G('Sommets et cols', A.som.map(o => L(o, NBm(o.z) + NB + 'm')))}
      ${G('Stations de ski', A.sta.map(o => o.k === 'm' ? html`<li><a href=${'#montagne-' + o.id}>${nomSt(o)}</a> <small>${AUT_KM(o.d)}</small></li>` : L({ ...o, nd: nomSt(o) }, AUT_KM(o.d))))}
    </div>`}
    ${dn && html`<a class="aut-dep" href=${depUrl(d)}>Toute la météo ${enDep(dn)} ›</a>`}</details>
  </section>`; }

function VilleM({ c, setCity, t, setT, L, setL, favs, setFavs, geo }) {
  const S = serie(c), fav = favs.includes(c.id), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1);
  htmPreact.useLayoutEffect(() => { document.body.classList.add('cielm'); return () => document.body.classList.remove('cielm'); }, []);   // avant l'affichage : pas d'image avec l'en-tête blanc au premier rendu
  return html`<${CielM} c=${c} S=${S} k0=${k0} fav=${fav} favs=${favs} setFavs=${setFavs} setCity=${setCity}/>
    <div class="vm-corps" data-nosnippet><${Vigi} c=${c}/><${Geo} c=${c} geo=${geo}/><${HeuresV} S=${S} c=${c} t=${t} setT=${setT}/><${TrioM} c=${c}/></div>
    <div class="vm-corps" data-nosnippet><div class="vm-vignette"><${CarteVue} city=${c} setCity=${setCity} t=${t} setT=${setT} L=${L === 'pluie' || L === 'nuages' ? 'ciel' : L} setL=${setL} auto=${true} cls="mapa vm-carte vm-vign"/>
    <a href="#carte" class="vm-vlien" onClick=${() => carteMes('carte_utilisee', (ANCR() ? 'ville' : 'accueil') + '_mobile', 'plein_ecran', { mode: 'prevision', couche: L === 'pluie' || L === 'nuages' ? 'ciel' : L })}><span>Pluie et radar autour de toi</span><b>Ouvrir la carte</b></a></div>
    <${Sept7} S=${S} c=${c}/><${BasV2} c=${c} S=${S} setL=${setL} mob/><${Autour} c=${c} setCity=${setCity} mob/></div>`;
}

// accueil sur ordinateur : le même ciel vivant, la carte posée dedans à droite (version A validée)
function VilleD({ c, setCity, t, setT, L, setL, favs, setFavs, geo }) {
  const S = serie(c), fav = favs.includes(c.id), k0 = cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1);
  htmPreact.useLayoutEffect(() => { document.body.classList.add('cield'); return () => document.body.classList.remove('cield'); }, []);   // avant l'affichage : pas d'image avec l'en-tête blanc au premier rendu
  return html`<${CielM} large c=${c} S=${S} k0=${k0} fav=${fav} favs=${favs} setFavs=${setFavs} setCity=${setCity}><${Carte} city=${c} setCity=${setCity} t=${t} setT=${setT} L=${L === 'pluie' || L === 'nuages' ? 'ciel' : L} setL=${setL} auto=${true} cls="mapa vd-carte"/></${CielM}>
    <div class="vd-corps" data-nosnippet><${Vigi} c=${c}/><${Geo} c=${c} geo=${geo}/><div class="vd-duo"><${HeuresV} S=${S} c=${c} t=${t} setT=${setT} grand/>
      <${TrioM} c=${c} quatre/></div>
      <${BasCote} c=${c} S=${S} setL=${setL} sept=${html`<${Sept7} S=${S} c=${c}/>`}/><${Autour} c=${c} setCity=${setCity}/></div>`;
}

// les 10 jours en résumé (page à part, menu et pied de page) ; au-delà de 10 jours, les tendances ne sont plus affichées
function Jours10({ c }) {
  const S = serie(c), A = apres7(S), JX = A.filter(o => o.j).map(o => o.j), TD = A.filter(o => !o.j && o.t).map(o => o.t), tous = [...S.week, ...JX, ...TD], lo = Math.min(...tous.map(d => d.lo)), hi = Math.max(...tous.map(d => d.hi)), SC = [lo - 1, hi + 1], Q = v => (v - SC[0]) / (SC[1] - SC[0]) * 100;
  // contenu d'une ligne : les 7 jours (cliquables, vers le détail du jour) et les jours 8 à 10 du mélange de modèles
  const L = d => html`<strong>${d.d}</strong><${Ic} n=${d.im} s=${38} v=${d.g >= VF}/><span class="x">${d.x}${d.so != null && d.so >= .5 && html`<span class="sol"> · ${Math.round(d.so)}${NB}h de soleil</span>`}${d.rn >= .2 && html`<span class="xm qp"> · ${d.frn ? txQ(d.frn, 'mm') : cu(d.rn) + ' mm'}</span>`}${d.sn >= .2 && html`<span class="xm qn"> · ${d.fsn ? txQ(d.fsn, 'cm') : cuN(d.sn) + ' cm'}</span>`}${d.fx && html`<span class="xm fq"> · max ${fr(d.fx[0])} à ${fr(d.fx[1])}°</span>`}${d.g >= 50 && html`<span class="xm"> · <span class=${d.g >= 70 ? 'gs g2' : 'gs g1'}>rafales ${d.g}</span></span>`}${d.conf && html` <em class="inc">${d.conf}</em>`}</span><span class="r">${fr(d.lo)}°</span><span class="bar"><i style=${`left:${Q(d.lo)}%;width:${Math.max(2, Q(d.hi) - Q(d.lo))}%;background-size:${2800 / Math.max(1, d.hi - d.lo)}% 100%;background-position:${cl((d.lo + 5) / Math.max(1, 28 - d.hi + d.lo) * 100, 0, 100)}% 0`}/></span><strong>${fr(d.hi)}°</strong><span class="r q pq2">${d.rn >= .2 && html`<span class="qp">${cu(d.rn)} mm</span>`}${d.sn >= .2 && html`<span class="qn">${cuN(d.sn)} cm</span>`}</span><span class="r q"><span class=${d.g >= 70 ? 'gs g2' : d.g >= 50 ? 'gs g1' : 'gs'}>rafales ${d.g}</span></span>`;
  return html`<main class="wrap"><section class="sj" style="margin-top:18px" data-nosnippet><p class="jnav2"><a href=${'#ville-' + c.id}>‹ ${c.n}</a></p><h2 style="margin-bottom:14px">Les 10 prochains jours à ${c.n}</h2>${S.week.map((d, i) => html`<button type="button" class="wk" onClick=${() => go(`jour-${c.id}-${i}`)} aria-label=${`Détail du ${d.p.j} ${d.p.d}`}>${L(d)}</button>`)}
    ${JX.length > 0 && html`<p class="tsep"><strong>Au-delà d’une semaine, la prévision est moins sûre</strong></p>${JX.map(d => html`<div class="wk">${L(d)}</div>`)}`}
    ${TD.length > 0 && html`<p class="tsep"><strong>Ensuite, tendance moins fiable</strong></p>${TD.map(d => html`<div class="wk wt"><strong>${d.d}</strong><${Ic} n=${d.im} s=${32}/><span class="x">${d.R >= 1 ? html`<span class=${d.ne ? 'xm qn' : 'xm qp'}>${d.mx ? 'jusqu’à ' : ''}${cu(d.R)} ${d.ne ? 'cm' : 'mm'}</span>` : ''}</span><span class="r">${fr(d.lo)}°</span><span class="bar"><i style=${`left:${Q(d.lo)}%;width:${Math.max(2, Q(d.hi) - Q(d.lo))}%;background-size:${2800 / Math.max(1, d.hi - d.lo)}% 100%;background-position:${cl((d.lo + 5) / Math.max(1, 28 - d.hi + d.lo) * 100, 0, 100)}% 0`}/></span><strong>${fr(d.hi)}°</strong><span class="r q pq2">${d.R >= 1 ? html`<span class=${d.ne ? 'qn' : 'qp'}>${cu(d.R)} ${d.ne ? 'cm' : 'mm'}</span>` : ''}</span><span class="r q"></span></div>`)}`}
  </section></main>`;
}

/* ---------- pages de suivi (océans, banquise) : bandeau dessiné, carte en grand, courbe de l'année, plein écran ---------- */
const SV_AGR = '<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', SV_X = '<path d="M6 6l12 12M18 6L6 18"/>';
const SvAgr = ({ onClick, t = 'Agrandir', cls = '' }) => html`<button type="button" class=${'sv-agr ' + cls} onClick=${onClick}>${LI(SV_AGR, 16)}${t}</button>`;
function SvPlein({ titre, close, children, cls = '' }) {
  const r = useRef(null);
  useEffect(() => { const k = e => { if (e.key === 'Escape') close(); }, o = document.body.style.overflow; addEventListener('keydown', k); document.body.style.overflow = 'hidden'; const b = r.current && r.current.querySelector('.sv-x'); b && b.focus(); return () => { removeEventListener('keydown', k); document.body.style.overflow = o; }; }, []);
  return html`<div class=${'sv-pl ' + cls} ref=${r} role="dialog" aria-modal="true" aria-label=${titre} onClick=${e => { if (e.target === e.currentTarget) close(); }}><div class="sv-plb"><div class="sv-plh"><b>${titre}</b><button type="button" class="sv-x" onClick=${close} aria-label="Fermer">${LI(SV_X, 20)}Fermer</button></div><div class="sv-plc">${children}</div></div></div>`;
}
// lecture des 30 derniers jours (sous la carte seulement)
function SvLecture({ n, i, setI, lab, auto }) {
  const [on, setOn] = useState(false), [v, setV] = useState(1), ri = useRef(i); ri.current = i;
  useEffect(() => { if (auto) { setI(0); setOn(true); } }, [auto]);
  useEffect(() => { if (!on) return; const t = setInterval(() => { const k = ri.current + 1; if (k >= n) { setOn(false); return; } setI(k); }, 420 / v); return () => clearInterval(t); }, [on, v, n]);
  if (n < 2) return null;
  const go = () => { if (!on && i >= n - 1) setI(0); setOn(!on); };
  return html`<div class="sv-lec"><button type="button" class="sv-play" aria-label=${on ? 'Mettre en pause' : `Lancer l’animation des ${n} derniers jours`} onClick=${go}>${on ? html`<svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1h3v10H1zM7 1h3v10H7z" fill="#13224A"/></svg>` : html`<svg width="10" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1l9 5-9 5z" fill="#13224A"/></svg>`}</button>
    <span class="sv-l0">${lab(0)}</span><input type="range" min="0" max=${n - 1} value=${i} aria-label="Jour affiché" onInput=${e => { setOn(false); setI(+e.target.value); }} style=${`--p:${i / (n - 1) * 100}%`}/><b>${lab(i)}</b>
    <span class="sv-vit">${[[.5, '½×'], [1, '1×'], [2, '2×']].map(([k, t]) => html`<button type="button" aria-pressed=${v === k} onClick=${() => setV(k)}>${t}</button>`)}</span></div>`;
}
// classement : une case par année, la nôtre en orange
const SvRang = ({ r, n, g = 'la plus petite', d = 'la plus grande' }) => html`<div class="sv-rgb"><span class="sv-rgc">${Array.from({ length: n }, (_, k) => html`<i class=${k + 1 === r ? 'on' : k > n * .66 ? 'cl' : ''}></i>`)}</span><span class="sv-rgl"><span>${g}</span><span>${d}</span></span></div>`;
// ---------- petit kit des graphiques (exposé aux pages dans EMB) ----------
// largeur réelle d'un élément (le SVG est dessiné à cette largeur : texte à sa vraie taille)
const useW = ref => { const [w, setW] = useState(0), o = useRef(null);
  useEffect(() => { const el = ref.current; if (!el || (o.current && o.current.el === el)) return; o.current && o.current.disconnect(); const ob = new ResizeObserver(() => setW(Math.round(el.clientWidth))); ob.el = el; ob.observe(el); o.current = ob; setW(Math.round(el.clientWidth)); });
  useEffect(() => () => o.current && o.current.disconnect(), []); return w; };
const useLarg = () => { const r = useRef(null); return [r, useW(r)]; };
// graduations « rondes » : environ n intervalles entre lo et hi
const ticks = (n, lo, hi) => { const sp = hi - lo; if (!(sp > 0)) return [lo]; const q = sp / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(q))), m = q / p, st = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p, o = [];
  for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) o.push(+v.toFixed(10)); return o; };
// étiquettes sans chevauchement : {x, y, t (texte) ou w, f (taille), ancre start|middle|end, p (priorité), dys (décalages verticaux à essayer)} → celles qui tiennent, à leur place
const twid = (t, f = 12) => String(t).length * f * .6;
const sansChevauchement = (labels, { gap = 4, W = 1e9, haut = -1e9, bas = 1e9 } = {}) => { const pris = [], ok = new Map();
  labels.map((l, k) => [l, k]).sort((a, b) => (b[0].p || 0) - (a[0].p || 0) || a[1] - b[1]).forEach(([l, k]) => { const f = l.f || 12, w = l.w || twid(l.t, f), h = l.h || f, an = l.ancre || 'middle';
    let x0 = an === 'start' ? l.x : an === 'end' ? l.x - w : l.x - w / 2; x0 = cl(x0, 0, W - w);
    for (const dy of l.dys || [0]) { const y = l.y + dy, bx = [x0 - gap / 2, y - h * .85, x0 + w + gap / 2, y + h * .25]; if (bx[1] < haut || bx[3] > bas) continue;
      if (!pris.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) { pris.push(bx); ok.set(k, { ...l, y, x: an === 'start' ? x0 : an === 'end' ? x0 + w : x0 + w / 2 }); break; } } });
  return labels.map((_, k) => ok.get(k)).filter(Boolean); };
// lecture au doigt (et au survol) : [x en unités du SVG ou null, props à poser sur le <svg>] ; le doigt levé, la bulle reste jusqu'au prochain toucher ailleurs
const useLecture = () => { const [x, setX] = useState(null), r = useRef(null);
  useEffect(() => { if (x == null) return; const f = e => { if (r.current && !r.current.contains(e.target)) setX(null); }; document.addEventListener('pointerdown', f); return () => document.removeEventListener('pointerdown', f); }, [x != null]);
  const go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal, k = vb && vb.width ? vb.width / b.width : 1; setX((e.clientX - b.left) * k); };
  return [x, { ref: r, style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; };
// la bulle (à poser dans le <svg>) : ligne verticale en x, date en titre, puis [libellé, couleur, valeur] en gros chiffres
const Bulle = ({ x, W, T = 4, H, titre, lignes = [], trait = true }) => { const lw = Math.max(twid(titre, 13), ...lignes.map(l => (l[0] ? twid(l[0], 12) + 10 : 0) + twid(typeof l[2] === 'object' ? '00000000' : l[2], 14) + (l[1] ? 18 : 0))),
    bw = Math.min(W - 8, Math.ceil(lw + 26)), bh = 30 + lignes.length * 21, bx = x + 12 + bw > W - 2 ? Math.max(2, x - 12 - bw) : x + 12;
  return html`<g pointer-events="none">${trait && html`<line x1=${x} x2=${x} y1=${T} y2=${H} stroke="#13224A" stroke-opacity=".45" stroke-dasharray="3 3"/>`}<g transform=${`translate(${bx.toFixed(1)} ${T})`}><rect width=${bw} height=${bh} rx="9" fill="#fff" fill-opacity=".97" stroke="#DCD6CA"/><text x="12" y="20" font-size="13" font-weight="700" fill="#13224A">${titre}</text>
    ${lignes.map((l, k) => html`<g transform=${`translate(12 ${41 + k * 21})`}>${l[1] && html`<rect y="-8" width="10" height="4" rx="2" fill=${l[1]}/>`}<text x=${l[1] ? 16 : 0} y="-2" font-size="12" fill="#5D6578">${l[0]}</text><text x=${bw - 24} y="-1" text-anchor="end" font-size="14" font-weight="700" fill="#13224A">${l[2]}</text></g>`)}</g></g>`; };

// courbe de l'année, face à toutes les années précédentes
const SV_MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], SV_D0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
const SV_HL = ['#7B3FA0', '#2E7D6B', '#1F6FB2', '#B5487A'], SV_26 = '#E0700F';
const svJour = d => { let m = 0; while (m < 11 && d >= SV_D0[m + 1]) m++; return `${d - SV_D0[m] + 1}${d - SV_D0[m] === 0 ? 'er' : ''} ${SV_MOIS[m]}`; };
const svCoulAn = (t) => ocPal(OC_STR, (-.42 + .9 * t) / .45);
function SvCourbe({ c, an, fmt, unite, comp = [], setComp, big, mob, noms = {}, couleurs = {} }) {
  const [r, W0] = useLarg(), [hx, lec] = useLecture(), [liste, setListe] = useState(false);
  if (!c || !c.clim || !c.y) return null;
  const pas = c.pas || 1, ans = Object.entries(c.ans || {}).filter(([, v]) => v && v.length).sort((a, b) => a[0] - b[0]), A = Object.fromEntries(ans), ys = ans.map(([y]) => +y);
  // sur mobile : graphique haut (≈ 0,8 × largeur), axe des valeurs posé dans le graphique, peu de graduations
  const W = Math.max(280, W0 || 0), H = big ? Math.max(mob ? 320 : 360, Math.min(560, innerHeight - (mob ? 300 : 260))) : mob ? Math.round(cl(W * .8, 240, 360)) : 330, L = mob ? 4 : 44, R = mob ? 40 : 64, T = 12, B = mob ? 24 : 26;
  const tout = [...c.clim, ...c.y, ...(c.rec || []), ...ans.flatMap(([, v]) => v)].filter(ocOk), lo0 = Math.min(...tout), hi0 = Math.max(...tout), m0 = (hi0 - lo0) * (mob ? .07 : .04), lo = lo0 - m0, hi = hi0 + m0;
  const X = d => L + d / 364 * (W - L - R), Y = v => T + (hi - v) / ((hi - lo) || 1) * (H - T - B);
  // les trous (jours sans donnée) ne sont pas reliés
  const path = (v, st = 1) => { let d = '', up = false; v.forEach((u, i) => { if (ocOk(u)) { d += (up ? 'L' : 'M') + X(i * st).toFixed(1) + ' ' + Y(u).toFixed(1); up = true; } else up = false; }); return d; };
  const sp = hi - lo, pg = sp > 12 ? 3 : sp > 6 ? 2 : sp > 2.5 ? 1 : .5, gr = []; if (mob) gr.push(...ticks(4, lo, hi)); else { for (let v = Math.ceil(lo / pg) * pg; v <= hi; v += pg) gr.push(+v.toFixed(1)); if (gr.length > 9) gr.splice(0, gr.length, ...ticks(6, lo, hi)); }   // grandes valeurs (ex. neige en M km²) : pas plus de ~7 lignes
  const val = (y, d) => { const v = y === an ? c.y : A[y]; if (!v) return null; const st = y === an ? 1 : pas, k = Math.round(d / st); return ocOk(v[k]) ? v[k] : null; };
  const ny = c.y.length - 1, ye = c.y[ny], cm = comp.filter(y => A[y] && y !== an), c26 = couleurs[an] || SV_26, colC = (y, i) => couleurs[y] || SV_HL[i % SV_HL.length];
  const ext = y => { const v = A[y], st = pas; let k = 0, best = -1; v.forEach((u, i) => { const e = Math.abs(u - (c.clim[i * st] ?? u)); if (ocOk(u) && e > best) { best = e; k = i; } }); return [X(k * st), Y(v[k])]; };
  const hv = hx == null ? null : Math.round(cl((hx - L) / (W - L - R) * 364, 0, 364));
  const lignes = hv == null ? [] : [[an, c26, val(an, hv)], ...cm.map((y, i) => [y, colC(y, i), val(y, hv)]), ['d’habitude', '#13224A', c.clim[hv]], ...(c.rec ? [[`record bas (${c.rec_an || '?'})`, '#A4304F', c.rec[hv]]] : [])].filter(l => ocOk(l[2]));
  // étiquettes : axe des valeurs (fixe), année en cours au bout de sa courbe, années comparées ; décalées ou cachées si elles se touchent
  const fy = mob ? 12 : 11, eti = sansChevauchement([...gr.map(v => mob ? { k: 'y', v, x: L, y: Y(v) - 4, t: fmt(v, true), f: fy, ancre: 'start', p: 9 } : null).filter(l => l && l.y > T + 8),
    ocOk(ye) && { k: 'an', x: X(ny) + 9, y: Y(ye) + 4, t: String(an), f: mob ? 13 : 12.5, ancre: 'start', p: 8, dys: [0, -15, 15, -28, 28], col: '#13224A' },
    ...cm.map((y, i) => { const [x, yy] = ext(y), bas = yy > H / 2; return { k: 'c', x, y: yy + (bas ? 17 : -8), t: String(y), f: mob ? 12.5 : 11.5, col: colC(y, i), dys: bas ? [0, 14, -26, 28, -40, 42] : [0, -14, 26, -28, 40, -42] }; })].filter(Boolean), { W, haut: 0, bas: H - B + 4 });
  const mx = mob ? [0, 2, 4, 6, 8, 10] : SV_MOIS.map((_, i) => i);
  return html`<div class="sv-cbw">
    <div class="sv-cbl"><span><i class="sv-i26" style=${`background:${c26}`}></i><b>${an}</b></span><span><i class="sv-ihab"></i>d’habitude</span>${c.rec && html`<span><i class="sv-irec"></i>record bas</span>`}
      ${ys.length > 1 && html`<span class="sv-ramp">${ys[0]}<span>${Array.from({ length: 14 }, (_, k) => html`<i style=${`background:${svCoulAn(k / 13)}`}></i>`)}</span>${ys[ys.length - 1]} · une ligne par année</span>`}</div>
    ${setComp && ys.length > 0 && html`<div class="sv-cmp"><span class="oc-mu">Comparer avec</span>${cm.map((y, i) => html`<button type="button" class="sv-cy" style=${`--c:${colC(y, i)}`} onClick=${() => setComp(comp.filter(z => z !== y))} aria-label=${`Retirer ${y} de la comparaison`}><b>${y}</b>${noms[y] ? html`<span>${noms[y]}</span>` : ''}${LI(SV_X, 13)}</button>`)}
      ${cm.length < 4 && html`<span class="sv-plus"><button type="button" class="sv-cya" aria-expanded=${liste} onClick=${() => setListe(!liste)}>+ une année</button>${liste && html`<div class="sv-ans" role="listbox">${ys.slice().reverse().filter(y => !cm.includes(y)).map(y => html`<button type="button" role="option" onClick=${() => { setComp([...cm, y]); setListe(false); }}>${y}</button>`)}</div>`}</span>`}</div>`}
    <div class="sv-cbz" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} class="sv-cb" role="img" aria-label=${`${unite} jour par jour en ${an}, comparé à chaque année depuis ${ys[0] || an}`} ...${lec}>
      ${gr.map(v => html`<line x1=${mob ? 0 : L} x2=${mob ? W : W - R} y1=${Y(v)} y2=${Y(v)} stroke="#E9E4DA"/>${!mob && html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size="11" fill="#5D6578">${fmt(v, true)}</text>`}`)}
      ${mx.map(i => html`<text x=${X(SV_D0[i] + 15)} y=${H - 7} text-anchor="middle" font-size=${mob ? 12 : 11} fill="#5D6578">${SV_MOIS[i]}</text>`)}
      ${ans.map(([y, v], i) => html`<path d=${path(v, pas)} fill="none" stroke=${svCoulAn(ans.length > 1 ? i / (ans.length - 1) : 1)} stroke-width="1" stroke-opacity=".7"/>`)}
      <path d=${path(c.clim)} fill="none" stroke="#13224A" stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 3"/>
      ${c.rec && html`<path d=${path(c.rec)} fill="none" stroke="#A4304F" stroke-width="1.6" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>`}
      ${cm.map((y, i) => html`<path d=${path(A[y], pas)} fill="none" stroke="#fff" stroke-width="4"/><path d=${path(A[y], pas)} fill="none" stroke=${colC(y, i)} stroke-width=${mob ? 2.2 : 2}/>`)}
      <path d=${path(c.y)} fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d=${path(c.y)} fill="none" stroke=${c26} stroke-width="3" stroke-linejoin="round"/>
      ${ocOk(ye) && html`<circle cx=${X(ny)} cy=${Y(ye)} r="5.5" fill=${c26} stroke="#fff" stroke-width="2"/>`}
      ${eti.map(l => html`<text x=${l.x} y=${l.y} text-anchor=${l.ancre || 'middle'} font-size=${l.f} font-weight=${l.k === 'y' ? 400 : l.k === 'an' ? 800 : 700} fill=${l.col || '#5D6578'} paint-order="stroke" stroke="#fff" stroke-width="3">${l.t}</text>`)}
      ${hv != null && html`${lignes.map(l => html`<circle cx=${X(hv)} cy=${Y(l[2])} r="4" fill=${l[1]} stroke="#fff" stroke-width="1.5"/>`)}<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${svJour(hv)} lignes=${lignes.map(l => [l[0], l[1], fmt(l[2])])}/>`}
    </svg></div></div>`;
}
// le bloc « l'année jour par jour », avec son bouton d'agrandissement
function SvAnnee({ c, an, fmt, unite, sous, comp, setComp, mob, noms, titre = 'L’année jour par jour', couleurs }) {
  const [pl, setPl] = useState(false); if (!c || !c.clim || !c.y) return null;
  const P = { c, an, fmt, unite, comp, setComp, mob, noms, couleurs };
  return html`<div class="sv-an"><div class="sv-anh"><div><h2>${titre}</h2>${sous && html`<p class="oc-mu">${sous}</p>`}</div><${SvAgr} t=${mob ? 'Agrandir' : 'Agrandir le graphique'} onClick=${() => setPl(true)}/></div>
    <${SvCourbe} ...${P}/>
    ${pl && html`<${SvPlein} titre=${titre} close=${() => setPl(false)}>${sous && html`<p class="oc-mu sv-pls">${sous}</p>`}<${SvCourbe} ...${P} big=${true}/></${SvPlein}>`}</div>`;
}

/* ---------- page Océans : outils communs (couleurs, formats, chargement) ---------- */
const OC_ANO = [[-4, '#123A7A'], [-2.5, '#2563C9'], [-1.2, '#6EA6E8'], [-.35, '#D6E4F2'], [0, '#F2EFE8'], [.35, '#F6E2BE'], [1.2, '#F6B24C'], [2.5, '#E5612A'], [4, '#B3172F'], [5, '#6E0B33']];
const OC_STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
const ocPal = (P, v) => { v = cl(v, P[0][0], P[P.length - 1][0]); let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const [a, ca] = P[i], [b, cb] = P[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
const ocA = a => ocPal(OC_ANO, a), ocG = (P, lo, hi) => `linear-gradient(90deg,${P.map(([v, c]) => `${c} ${cl((v - lo) / (hi - lo) * 100, 0, 100).toFixed(1)}%`).join(',')})`;
const oc1 = v => fr((+v).toFixed(1)), ocS = a => (a > 0.049 ? '+' : a < -0.049 ? '−' : '') + fr(Math.abs(+a).toFixed(1));
const ocOk = v => v != null && isFinite(v);
const ocUrl = (J, f) => (window.DATA_BASE || '') + 'd/oceans/' + f + (J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '');
const ocCharge = () => chargeSuivi('oceans', true);   // même copie que la nouvelle « Océans » de l'accueil
const ocJour = J => { const p = paris(Date.parse(J.date + 'T12:00:00Z')); return { long: `${MAJ(p.j)} ${p.d} ${p.m}`, dm: `${p.d} ${p.m}` }; };

// ---------- pages de stats (océans, banquise) : menu à gauche, carte nue (repères à activer), chiffres clés, courbe de l'année, tableaux, puis les explications
const StTog = ({ lab, on, set }) => html`<button type="button" class="st-tog" role="switch" aria-checked=${on} onClick=${() => set(!on)}><span class="st-sw"><i></i></span>${lab}</button>`;
// menu : colonne à gauche sur ordinateur, rangées de puces défilantes sur mobile ; titre : nom du groupe de la date (« Date », « Heure », « Nuit »…)
const StMenu = ({ groupes, date, mob, titre = 'Date' }) => mob
  ? html`<div class="st-mm">${groupes.map(g => html`<div class="st-mr" role="group" aria-label=${g.t}>${g.items.map(it => html`<button type="button" class=${'st-ch' + (g.fort ? ' st-chf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-md" role="group" aria-label=${titre}>${date}</div>`}</div>`
  : html`<aside class="st-menu">${groupes.map(g => html`<div class="st-g" role="group" aria-label=${g.t}><p class="st-gt">${g.t}</p>${g.items.map(it => html`<button type="button" class=${'st-it' + (g.fort ? ' st-itf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-g"><p class="st-gt">${titre}</p>${date}</div>`}</aside>`;
const StDate = ({ lab, prev, next }) => html`<div class="st-date"><button type="button" aria-label="Jour précédent" disabled=${!prev} onClick=${prev}>‹</button><b>${lab}</b><button type="button" aria-label="Jour suivant" disabled=${!next} onClick=${next}>›</button></div>`;
// la carte : image nue ; noms et repères du jour seulement si on les active ; plein écran (avec la lecture et la légende) ; lecture des jours dessous
// recadre (sur demande) : sur mobile, une carte plus large que haute n'est plus un bandeau : cadre presque carré, on fait glisser l'image (recadre = point de départ, 0 à 1, ou true)
// anim.fluide = { H, urls, charge, pret, onPret, onDemande } (facultatif) : animation fluide (site/fluide.js) — images mêlées en continu sur un canevas WebGL, horloge H,
// barre de lecture EMB_FLUIDE.Lecture ; urls chargées seulement quand charge est vrai (onDemande : premier clic sur lecture) ; sans fluide, l'ancienne lecture (SvLecture)
function StCarte({ src, srcHd, ratio, alt, toggles = [], noms = [], points = [], note, leg, anim, titre, mob, maxH = 620, plein, recadre }) {
  const [r, W] = useLarg(), [pl, setPl] = useState(false), sc = useRef(null), x0 = useRef(-1), [vu, setVu] = useState(false);
  const Wc = W || 0, lec = anim && anim.n > 1, gl = mob && recadre != null && recadre !== false && ratio < .9, cx = recadre === true ? .5 : +recadre || 0, hp = innerHeight - (plein && lec ? 200 : 140);
  const h0 = gl ? Math.round(plein ? Math.min(hp, Wc * 1.15) : Wc * .9) : 0, w = gl ? Math.round(h0 / ratio) : Math.min(Wc, (plein ? hp : mob ? 9e9 : maxH) / ratio), h = gl ? h0 : w * ratio;
  useEffect(() => { const s = sc.current; if (gl && s && w > Wc) { s.scrollLeft = (w - Wc) * cl(cx, 0, 1); x0.current = s.scrollLeft; } }, [gl, w > 0, cx]);
  const img = w > 0 && html`<div class="st-ci" style=${`width:${Math.round(w)}px;height:${Math.round(h)}px`}>
      <img src=${plein && srcHd ? srcHd : src} alt=${alt}/>
      ${anim && anim.fluide && anim.fluide.charge && window.EMB_FLUIDE && html`<${EMB_FLUIDE.Fondu} urls=${anim.fluide.urls} H=${anim.fluide.H} w=${Math.round(w)} h=${Math.round(h)} place=${() => [[0, 0, Math.round(w), Math.round(h)]]} onPret=${anim.fluide.onPret}/>`}
      ${noms.map(e => html`<span class=${'st-nom' + (e.type ? ' st-' + e.type : '')} style=${`left:${e.x}%;top:${e.y}%`}>${e.nom}</span>`)}
      ${points.map(e => html`<span class="st-pt" style=${`left:${e.x}%;top:${e.y}%`}><span class="st-pd" style=${`background:${e.c}`}></span>${!(note && Math.hypot(note.x - e.x, note.y - e.y) < 4) && html`<span class=${'st-pl' + (e.x > 62 ? ' st-plg' : '')}>${e.nom}${e.txt && html` <b>${e.txt}</b>`}</span>`}</span>`)}
      ${note && html`<span class="st-no" style=${`left:${note.x}%;top:${note.y}%`}><i></i><span class=${'st-nt' + (note.x > 60 ? ' st-ntg' : '') + (note.y > 70 ? ' st-nth' : '')}>${note.txt}</span></span>`}
    </div>`;
  return html`<div class=${'st-cw' + (plein ? ' st-cwp' : '')}><div class="st-cv" ref=${r} style=${h ? `height:${Math.round(h)}px` : ''}>
    ${gl ? html`<div class="st-cs" ref=${sc} onScroll=${e => vu || x0.current < 0 || Math.abs(e.currentTarget.scrollLeft - x0.current) < 12 || setVu(true)}>${img}</div>` : img}
    ${gl && !vu && w > Wc + 20 && html`<span class="st-gls" aria-hidden="true">‹ Fais glisser la carte ›</span>`}
    ${!plein && toggles.length > 0 && html`<div class="st-tl">${toggles.map(t => html`<${StTog} ...${t}/>`)}</div>`}
    ${!plein && html`<button type="button" class="st-fs" onClick=${() => setPl(true)}>${LI(SV_AGR, 15)}Plein écran</button>`}
    ${leg && !mob && html`<div class="st-leg">${leg}</div>`}
  </div>${leg && mob && html`<div class="st-legm">${leg}</div>`}
  ${!plein && lec && html`<div class=${pl ? 'st-lecpl' : ''}>${anim.fluide && window.EMB_FLUIDE ? html`<${EMB_FLUIDE.Lecture} H=${anim.fluide.H} pret=${anim.fluide.pret} lab=${anim.lab} onDemande=${anim.fluide.onDemande}/>` : html`<${SvLecture} ...${anim}/>`}</div>`}
  ${pl && html`<${SvPlein} titre=${titre} cls=${lec ? 'sv-plan' : ''} close=${() => setPl(false)}><${StCarte} src=${srcHd || src} ratio=${ratio} alt=${alt} noms=${noms} points=${points} note=${note} leg=${leg} mob=${mob} recadre=${recadre} anim=${anim} plein=${true}/></${SvPlein}>`}</div>`;
}
// chiffres clés : en colonne (banquise) ou en bandeau (océans) ; 2 colonnes sur mobile
const StChiffres = ({ items, col }) => html`<div class=${col ? 'st-kc' : 'st-kb'}>${items.filter(Boolean).map(k => html`<div class="st-k"><span class="st-kl">${k.l}</span><b class="st-kv" style=${k.c ? `color:${k.c}` : ''}>${k.v}</b>${k.s && html`<span class="st-ks">${k.s}</span>`}</div>`)}</div>`;
const StBloc = ({ titre, sous, droite, cls = '', children }) => html`<section class=${'st-bloc ' + cls}><div class="st-bh"><div><h2>${titre}</h2>${sous && html`<p class="st-mu">${sous}</p>`}</div>${droite}</div>${children}</section>`;
// tableau ; sur mobile (4 colonnes ou plus, ou fiche=true), chaque ligne devient une fiche : nom en gras, puis libellé gris + valeur ; 8 fiches puis « Voir tout »
function StTab({ tetes, lignes, al, fiche }) { const mob = useMob(), [tout, setTout] = useState(false); al = al || tetes.map((_, k) => k ? 'r' : 'l');
  if (mob && (fiche ?? tetes.length >= 4)) { const vus = tout ? lignes : lignes.slice(0, 8);
    return html`<div class="st-fis">${vus.map(l => html`<div class="st-fi"><div class="st-fn">${l[0]}</div><div class="st-fv">${l.slice(1).map((c, k) => html`<span>${tetes[k + 1] && html`<i>${tetes[k + 1]}</i>`}<b>${c}</b></span>`)}</div></div>`)}
      ${lignes.length > 8 && html`<button type="button" class="st-lk st-voir st-fvt" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${lignes.length})`}</button>`}</div>`; }
  return html`<div class="st-tw"><table class="st-tab"><thead><tr>${tetes.map((t, k) => html`<th class=${'st-' + al[k]}>${t}</th>`)}</tr></thead><tbody>${lignes.map(l => html`<tr>${l.map((c, k) => html`<td class=${'st-' + al[k]}>${c}</td>`)}</tr>`)}</tbody></table></div>`; }
// une barre par année (ou par jour) ; ligne : {v, label, coul} = ligne de référence ; lecture au doigt
function StBarres({ data, fmt, coul, lo, hi, pas, H = 190, mob, ligne }) {
  const [r, W0] = useLarg(), [hx, lec] = useLecture(), n = data.length; if (!n) return null;
  const W = Math.max(260, W0 || 0), Hh = mob ? Math.max(H, Math.round(cl(W * .65, 220, 300))) : H, L = mob ? (lo > 0 ? Math.max(...[lo, hi].map(v => twid(fmt(v, true), 12))) + 10 : 4) : 34, R = mob ? 4 : 16, T = 10, B = 22, f = mob ? 12 : 10.5;
  const bw = (W - L - R) / n, Y = v => T + (hi - v) / (hi - lo) * (Hh - T - B), y0 = Y(Math.max(lo, Math.min(hi, 0))), gr = []; let st = pas; while (mob && (hi - lo) / st > 4.5) st *= 2;
  for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9; v += st) gr.push(+v.toFixed(2));
  const pre = data[0][0], der = data[n - 1][0], num = data.every(d => typeof d[0] === 'number'), sx = [1, 2, 5, 10, 20, 25, 50, 100].find(k => n / k <= (mob ? 5 : 9)) || 100;
  const xl = sansChevauchement(data.map(([a], i) => ({ x: L + i * bw + bw / 2, y: Hh - 6, t: String(a), f, p: i === 0 || i === n - 1 ? 2 : (num ? (mob ? a % Math.max(10, sx) === 0 : a % 10 === 0 && a - pre > 3) : i % sx === 0) ? (num && a % 20 === 0 ? 1.5 : 1) : -1 })).filter(l => l.p >= 0), { gap: 8, W });
  const hv = hx == null ? null : cl(Math.floor((hx - L) / bw), 0, n - 1), yl = ligne && ocOk(ligne.v) && ligne.v >= lo && ligne.v <= hi ? Y(ligne.v) : null, mo = a => moy(a.map(d => Math.abs(d[1] - ligne.v))), lg = yl != null && mo(data.slice(0, 5)) > mo(data.slice(-5));
  return html`<div class="st-bw" ref=${r}><svg viewBox=${`0 0 ${W} ${Hh}`} width=${W} height=${Hh} role="img" aria-label=${`Une barre par année, de ${pre} à ${der}`} ...${lec}>
    ${gr.map(v => html`<line x1=${mob ? 0 : L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke=${v === 0 ? '#9AA1B0' : '#EEEAE3'}/>`)}
    ${data.map(([a, v], i) => { const x = L + i * bw, ya = Y(v), t = Math.min(ya, y0), hh = Math.max(1, Math.abs(ya - y0));
      return html`<rect x=${x + (bw > 6 ? .8 : .3)} y=${t} width=${Math.max(1, bw - (bw > 6 ? 1.6 : .6))} height=${hh} rx="1" fill=${coul(a, v, i)} opacity=${hv == null || hv === i ? 1 : .55}/>`; })}
    ${gr.map(v => mob && lo > 0 ? html`<text x=${L - 5} y=${Y(v) + 4} text-anchor="end" font-size=${f} fill="#5D6578">${fmt(v, true)}</text>` : mob ? (Y(v) - 4 > T + 6 && html`<rect x=${L - 2} y=${Y(v) - 16} width=${twid(fmt(v, true), f) + 6} height="14" rx="3" fill="#fff" fill-opacity=".85"/><text x=${L + 1} y=${Y(v) - 5} font-size=${f} fill="#5D6578">${fmt(v, true)}</text>`) : html`<text x=${L - 5} y=${Y(v) + 4} text-anchor="end" font-size=${f} fill="#5D6578">${fmt(v, true)}</text>`)}
    ${yl != null && html`<line x1=${mob ? 0 : L} x2=${W - R} y1=${yl} y2=${yl} stroke=${ligne.coul || '#C4322B'} stroke-width="1.5" stroke-dasharray="5 4"/>${ligne.label && html`<text x=${lg ? (mob ? L + 2 : L + 6) : W - R - 2} y=${yl - 5} text-anchor=${lg ? 'start' : 'end'} font-size=${mob ? 12.5 : 12} font-weight="700" fill=${ligne.coul || '#C4322B'} paint-order="stroke" stroke="#fff" stroke-width="3">${ligne.label}</text>`}`}
    ${xl.map(l => html`<text x=${l.x} y=${l.y} text-anchor="middle" font-size=${f} fill="#5D6578">${l.t}</text>`)}
    ${hv != null && html`<${Bulle} x=${L + hv * bw + bw / 2} W=${W} T=${T} H=${Hh - B} titre=${String(data[hv][0])} lignes=${[['', coul(data[hv][0], data[hv][1], hv), fmt(data[hv][1])]]}/>`}
  </svg></div>`;
}
const StComp = ({ q }) => html`<${StBloc} titre="Comprendre">${q.map(([t, x], i) => html`<details class="st-q" open=${i === 0}><summary>${t}</summary><p>${x}</p></details>`)}</${StBloc}>`;
// la valeur d'une année pour le jour affiché (les années passées sont gardées un jour sur « pas »)
const stJourAns = c => { if (!c || !c.ans || !c.y) return []; const d = c.y.length - 1, p = c.pas || 1, k = d / p, i = Math.floor(k), f = k - i;
  return Object.entries(c.ans).map(([y, v]) => [+y, v && ocOk(v[i]) ? (ocOk(v[i + 1]) ? v[i] + (v[i + 1] - v[i]) * f : f < .01 ? v[i] : null) : null]).filter(([, v]) => ocOk(v)); };
const stOrd = n => n === 1 ? html`1<sup>re</sup>` : html`${n}<sup>e</sup>`;

/* ---------- page Océans : site/pages/oceans.js (disposition B, comme Cyclones) ---------- */

/* ---------- page Banquise : site/pages/banquise.js (disposition B, comme Cyclones) ; bqDate sert aussi aux pages Océans, Neige et Planète ---------- */
const bqDate = f => { const m = /(\d{4})(\d{2})(\d{2})/.exec(f || ''); return m ? `${+m[3]} ${SV_MOIS[+m[2] - 1]}` : ''; };
// mise en valeur venue des données : seul <em>…</em> est reconnu, le reste reste du texte
const EMP = t => String(t).split(/<em>(.*?)<\/em>/).map((x, i) => i % 2 ? html`<span style="color:#C4561F">${x}</span>` : x);
// pages de suivi branchées depuis site/pages/*.js : chaque fichier enregistre une fabrique window.EMB_PAGES[nom] = E => Composant
const pnxOuvre = id => { if (pnxLit(id)) pnxMet(id, false); };   // rouvre le panneau (clic sur un élément de la carte qui ouvre sa fiche)
const EMB = { friseM, BtNoms, usePnx, PnxX, PnxO, pnxOuvre, html, useState, useEffect, useRef, useMemo, NB, fr, cl, MAJ, paris, useMob, StTog, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, SvAnnee, SvCourbe, SvLecture, SvPlein, useW, useLecture, Bulle, ticks, sansChevauchement, svJour, SV_26, SV_HL, stJourAns, stOrd, bqDate, EMP,
  charge: nom => chargeSuivi(nom, true),   // relu à l'ouverture de la page, et partagé avec les nouvelles de l'accueil et de la page ville
  ville: () => { const id = mem('ville', ''), v = id && V.find(x => x.id === id); return v && v.la != null ? { id: v.id, nom: v.n, la: v.la, lo: v.lo, dep: (v.com && v.com.dep) || (v.cp ? (v.cp.slice(0, 2) === '20' ? (v.la < 42.3 ? '2A' : '2B') : v.cp.slice(0, 2)) : null) } : null; },   // ville courante du site (feux : « près de chez toi » ; crues : « ma zone », dep pour nappes et restrictions), null sans ville
  villeAuto,   // ville du site sans rien faire, dans l'ordre de l'accueil (voir villeAuto) : panache de l'ensemble GEFS (pages/modeles-ens.js)
  // recherche de lieu du site (communes, sommets, cols, stations) posée dans un élément d'une page : le lieu choisi devient la ville du site, comme sur l'accueil
  // (ville courante, retenue), sans changer de page ; pick reçoit { id, nom, la, lo }. Renvoie de quoi la retirer.
  rechercheLieu: (el, pick, o = {}) => { render(html`<${Find} pick=${r => { const v = r && r.v; if (!v) return; retiens(v); if (EMB.villeChoisie) EMB.villeChoisie(v, o.depuis || 'recherche'); pick({ id: v.id, nom: v.n, la: v.la, lo: v.lo }); }} cls=${o.cls || 'accf'} rid=${o.rid || 'res-lieu'} ph=${o.ph || 'Commune, col ou sommet'} lab="Ville, col, sommet ou code postal" zone=${o.zone} sansSt=${true}/>`, el); return () => render(null, el); },
  // nuages vus par satellite au point, image de moins de 60 min (même échelle que satCorr) : { t, c (0-1) } ou null (page Ciel de nuit, heure en cours)
  nuagesObs: (la, lo) => { const S = SATG, ag = S ? Date.now() - S.t : -1e9; if (!S || !(ag < 36e5 && ag > -6e5)) return null; const o = satAt(la, lo); if (!o) return null; const bas = S.gok ? Math.min(o.b, o.r) : null; return { t: S.t, c: bas == null ? cl(.85 * o.r, 0, 1) : cl(bas + .8 * (Math.max(o.r, bas) - bas), 0, 1) }; },
  img: (nom, f) => (window.DATA_BASE || '') + 'd/' + nom + '/' + f,
  // marées : le port choisi devient l'adresse de la page (/marees/<port>), sans nouvel élément d'historique ni retour en haut de page
  port: id => { NAVA.surPlace = true; go(id ? 'marees-' + id : 'marees', true); },
  tete: h => { if (ANCR() === h) TETE(h, {}); },   // balises du référencement d'une page dont les textes dépendent de ses données (port des marées)
  // page Montagne et ski (site/pages/montagne.js) : prévisions des stations suivies (montagne.json), bulletins d'avalanche (bra.json), mer de nuages
  mont: { chargeMG, chargeBRA, MG: () => MG, BRA: () => BRA, BRAF: () => BRAF, massifDe, merJours, merSvg, merQuand, merTitre, merZ, AvListe, Av, AVN, AVC, AvRisque, m100, MFAV, Ic, ico, dkm, nz, mem, keep, go },
  // page Noël : ouvre la page prévisions d'une commune (code INSEE), comme un lien « Autour de » (sans recharger)
  // (on attend l'adresse propre de la commune, /nom-code-postal, au plus 2,5 s : sinon l'adresse resterait « /#ville-c… »)
  // grande ville (Lyon, Grenoble…) : c'est la ville de base du site (id « lyon »), comme dans la recherche (enVille) ; sa commune INSEE
  // (c69123) n'a pas d'adresse propre (absente de seo/ids). Cherbourg-en-Cotentin : nom différent de la ville de base, reconnue par son adresse.
  ouvreCommune: o => { const s = slug(o.n), vb = V.find(v => !v.com && DEP(v) === o.dep && (slug(v.n) === s || new RegExp('^' + s + '-\\d{5}$').test(SLUGS.get(v.id) || '')));
    return (vb ? Promise.resolve(vb) : commune({ k: 'c', id: 'c' + o.id, n: o.n, dep: o.dep })).then(v => new Promise(ok => { if (!NAVA.chemin || slugLieu(v.id)) return ok(v);
    const f = () => { if (slugLieu(v.id)) { removeEventListener('emb-adresses', f); clearTimeout(t); ok(v); } }, t = setTimeout(() => { removeEventListener('emb-adresses', f); ok(v); }, 2500); addEventListener('emb-adresses', f); }))
    .then(v => { retiens(v); if (EMB.villeChoisie) EMB.villeChoisie(v); go('ville-' + v.id); }); },
  alerteNoel, alerteNoelEmail, arretNoelEmail, alrCanal0, mesure: (nom, p) => MESURE.ev(nom, p), alrEmail: () => mem('alertes-email', null) };
// fichiers chargés à la demande (index.html, window.EMB_JS) : 'ch' pendant le chargement (page d'attente), 'ok', ou 'ko' (repli comme avant : page ville, MontAccueil)
const PAGES_JS = ['aurores', 'banquise', 'ciel', 'crues', 'cyclones', 'feux', 'marees', 'modeles', 'montagne', 'neige', 'noel', 'oceans', 'planete', 'pollens', 'sable', 'seismes', 'vagues', 'volcans'], PJS = {};
const pageJS = h => { if (!PAGES_JS.includes(h) || typeof (window.EMB_PAGES || {})[h] === 'function') return 'ok'; if (!window.EMB_JS) return 'ko';
  if (!PJS[h]) { PJS[h] = 'ch'; window.EMB_JS('pages/' + h + '.js').then(ok => { PJS[h] = ok && typeof (window.EMB_PAGES || {})[h] === 'function' ? 'ok' : 'ko'; dispatchEvent(new Event('emb-page')); }); } return PJS[h]; };
const PageAtt = () => html`<main class="pg-att" aria-busy="true" style="min-height:calc(100vh - 60px)"/>`;
const EMBP = {}; const pageExt = h => { const f = (window.EMB_PAGES || {})[h]; if (typeof f !== 'function') return null; try { return EMBP[h] || (EMBP[h] = f(EMB)); } catch (e) { console.warn('page', h, e); return null; } };
/* ---------- bandeau cookies (choix de Raph, comme sur Bande de rêveurs : traceur actif dès l'arrivée, refus possible) ----------
   Seul le chargeur de embelliemeteo.com (dépôt embellie, public/app/index.html) a un traceur : il charge le pixel Meta dès l'arrivée, SAUF si un refus
   encore valable est gardé sous la clé « embellie-cookies » (même clé et même durée ici et dans le chargeur), et définit window.EMB_PIXEL = { charge(), retire() }.
   Ailleurs (GitHub Pages, embellie.lovable.app…) EMB_PIXEL n'existe pas : ni bandeau, ni lien « Gérer les cookies ».
   Choix gardé 6 mois puis redemandé : « non » -> EMB_PIXEL.retire() (plus aucun envoi, cookies _fbp/_fbc effacés, rien aux visites suivantes) ;
   « oui » -> le traceur reste (ou revient) ; ✕ -> le bandeau se ferme pour cette visite et le traceur reste actif.
   window.EMB_CONSENT { etat(), accepte(), refuse(), ouvre() } : la même chose depuis la console ou un autre script. */
const CK_CLE = 'embellie-cookies', CK_DUREE = 182 * 864e5, CK_FN = new Set();
const ckLu = () => { try { const o = JSON.parse(localStorage.getItem(CK_CLE)); return o && (o.v === 'oui' || o.v === 'non') && Date.now() - o.t < CK_DUREE ? o : null; } catch { return null; } };
const CK = { pixel: () => !!(window.EMB_PIXEL && typeof window.EMB_PIXEL.charge === 'function'), etat: () => (ckLu() || {}).v || '', ouvert: false,
  dit: () => CK_FN.forEach(f => f()),
  applique() { const P = window.EMB_PIXEL; if (!P) return; try { if (CK.etat() === 'non') { if (P.retire) P.retire(); } else P.charge(); } catch (e) {} },
  choisit(v) { try { localStorage.setItem(CK_CLE, JSON.stringify({ v, t: Date.now() })); } catch {} CK.ouvert = false; CK.applique(); CK.dit(); },
  ouvre() { CK.ouvert = true; CK.dit(); }, ferme() { CK.ouvert = false; try { sessionStorage.setItem(CK_CLE + '-vu', '1'); } catch {} CK.dit(); },
  vu() { try { return !!sessionStorage.getItem(CK_CLE + '-vu'); } catch { return false; } } };
/* Google AdSense sur embelliemeteo.com (15/12, demande de Raph) : le message de consentement de Google (AdSense > Confidentialité et messages, RGPD/TCF,
   logo et texte d'Embellie) REMPLACE notre bandeau. Son choix pilote aussi le pixel Meta : finalité 1 du TCF (« stocker ou accéder à des informations
   sur un appareil ») refusée -> CK.choisit('non') (pixel coupé, cookies effacés) ; acceptée -> 'oui'. Hors EEE / Royaume-Uni / Suisse (gdprApplies false) :
   pas de message, rien ne change. « Gérer les cookies » rouvre le message de Google (googlefc.showRevocationMessage). Ailleurs (GitHub Pages…) : rien. */
const GFC = (() => { try { return /(^|\.)embelliemeteo\.com$/.test(location.hostname); } catch { return false; } })();
let GFC_OK = false;   // vrai quand le message de consentement de Google est réellement opérationnel (voir plus bas)
if (GFC) { try { window.googlefc = window.googlefc || {}; googlefc.callbackQueue = googlefc.callbackQueue || []; } catch (e) { }
  let lie = false, essais = 0;
  // le message de Google ne s'affiche qu'une fois le site approuvé par AdSense (ping : displayStatus 'disabled' et aucun choix enregistré avant) :
  // tant que ce n'est pas le cas, NOTRE bandeau reste en place (GFC_OK faux). GFC_OK devient vrai dès que le message s'affiche ou qu'un choix existe.
  const gfcPret = () => { if (!GFC_OK) { GFC_OK = true; CK.ouvert = false; CK.dit(); } };
  const lieTcf = () => { if (lie) return; if (typeof window.__tcfapi !== 'function') { if (++essais < 90) setTimeout(lieTcf, 1000); return; } lie = true;
    try { window.__tcfapi('ping', 2, p => { try { if (p && p.gdprApplies !== false && (p.displayStatus === 'visible' || p.displayStatus === 'hidden')) gfcPret(); } catch (e) { } }); } catch (e) { }
    try { window.__tcfapi('addEventListener', 2, (d, ok) => { try { if (ok && d && d.eventStatus === 'cmpuishown') gfcPret();
      if (!ok || !d || (d.eventStatus !== 'tcloaded' && d.eventStatus !== 'useractioncomplete') || d.gdprApplies === false) return; if (!d.tcString) return; gfcPret();
      const v = d.purpose && d.purpose.consents && d.purpose.consents[1] ? 'oui' : 'non'; if (CK.etat() !== v) CK.choisit(v); } catch (e) { } }); } catch (e) { } };
  lieTcf(); }
const ckOuvre = () => { if (GFC && GFC_OK) { try { googlefc.callbackQueue.push(() => googlefc.showRevocationMessage()); return; } catch (e) { } } CK.ouvre(); };
window.EMB_CONSENT = { etat: () => CK.etat() || null, accepte: () => CK.choisit('oui'), refuse: () => CK.choisit('non'), ouvre: ckOuvre };
CK.applique();   // au démarrage : refus encore valable -> le traceur reste coupé ; sinon il est (déjà) chargé par le chargeur
const useCk = () => { const [, maj] = useState(0); useEffect(() => { const f = () => maj(x => x + 1); CK_FN.add(f); return () => CK_FN.delete(f); }, []); };
const CkLien = ({ cls = 'ck-l' }) => CK.pixel() ? html`<button type="button" class=${cls} onClick=${ckOuvre}>Gérer les cookies</button>` : NATIF && NATIF.choixPubDispo() && html`<button type="button" class=${cls} onClick=${() => NATIF.choixPub()}>Choix publicitaires</button>`;
// petit cookie posé sur un nuage, comme le soleil du logo (couleurs du logo)
const CK_ILL = html`<svg class="ck-i" aria-hidden="true" viewBox="0 0 64 56" width="64" height="56"><g class="ck-ray" stroke="#F5A400" stroke-width="3" stroke-linecap="round"><path d="M36 3v5M53 10l-3.500 3.500M60 26h-5M19 10l3.500 3.500M12 26h5"/></g>
  <circle cx="36" cy="28" r="17" fill="#F5B83C"/><circle cx="36" cy="28" r="17" fill="none" stroke="#E09A12" stroke-width="2"/><g fill="#7A4A12"><circle cx="29" cy="21" r="2.600"/><circle cx="41" cy="19" r="2.200"/><circle cx="44" cy="30" r="2.600"/><circle cx="33" cy="31" r="2.200"/></g>
  <path d="M8 52h38a9 9 0 0 0 0-18 12 12 0 0 0-22.500-4A9.500 9.500 0 0 0 8 52z" fill="#fff" stroke="#C9D5E3" stroke-width="2" stroke-linejoin="round"/></svg>`;
/* carte en bas de page (au-dessus de la barre de navigation sur mobile) : ne bloque pas le site ; « Tout refuser » et « Tout accepter » identiques.
   Trois styles à comparer : ?ck=A (cookie-soleil sur carte blanche, par défaut), ?ck=B (ciel de nuit), ?ck=C (barre compacte) */
const CK_V = { A: 'A', B: 'B', C: 'C' }[(QS.get('ck') || '').toUpperCase()] || 'A';
// mesure d'audience Google Analytics (propriété embelliemeteo.com, ID de mesure G-8ZYSDESKW1) : sur embelliemeteo.com seulement, pour tous les visiteurs (choix de Raph, 14/12 : non liée au bandeau)
// les changements de page du site (history.pushState puis hashchange) ne sont PAS vus par la mesure améliorée de Google : MESURE (en haut) envoie leurs pages vues
(() => { try { if (!/(^|\.)embelliemeteo\.com$/.test(location.hostname) || window.EMB_GA) return; window.EMB_GA = 1; window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag('js', new Date());
  /* appli mobile : plateforme (android, ios) sur chaque événement et en propriété d'utilisateur (dimension personnalisée « plateforme » à déclarer dans Google Analytics) ; la version suit (bloc NATIF) */
  if (NATIF) { gtag('set', { plateforme: NATIF.os }); gtag('set', 'user_properties', { plateforme: NATIF.os }); }
  gtag('config', 'G-8ZYSDESKW1');
  const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=G-8ZYSDESKW1'; document.head.appendChild(s); } catch (e) { } })();
// arrivée : utm_* retirés de l'adresse une fois la page vue d'arrivée partie (voir MESURE.nettoie) ; arrivée directe sur la carte en grand
MESURE.nettoie(); if (ANCR() === 'carte') MESURE.carte('arrivee');
const CK_TXT = 'Embellie est gratuit. Ce cookie de Meta nous aide à le faire connaître : il nous dit quelles annonces font venir du monde. Tu peux le refuser, ta météo reste exactement la même.';   // honnête : le seul cookie est celui de Meta (pas « nécessaire au fonctionnement »)
/* ---------- « Ton avis » : bulle repliée, panneau (feuille du bas sur téléphone), merci — maquette validée par Raph (16/12), pictos météo seulement ----------
   Apparition : AVIS (en haut). Envoi : POST /api/avis { v: 1, note (1 à 5, ou null si seulement un commentaire), texte (500 caractères au plus),
   page, vid, sid (identifiants anonymes du traceur SUIVI, sinon null), ecran ('LxH'), appareil } ; réponses : 200 { ok: true } -> merci, refermé seul
   après 4 s ; 422 { refus: 'moderation' } -> message sous le champ, panneau ouvert ; 429 -> trop d'envois ; autre -> envoi impossible.
   Mesure : SUIVI.act('avis', { note }) et l'événement Google avis_envoye { note }. Le lien du pied de page ouvre le panneau (événement emb-avis). */
const AVIS_NOTES = [['orage', 'Orage'], ['pluie2', 'Pluie'], ['nuages', 'Mitigé'], ['eclaircies', 'Éclaircies'], ['soleil', 'Soleil']];
const AVIS_ERR = { moderation: 'Ton message n’a pas pu être envoyé : reformule-le sans propos choquants.', trop: 'Trop d’envois, réessaie plus tard.', autre: 'Envoi impossible pour l’instant, réessaie dans un moment.' };
const AVIS_ICO = html`<span class="avis-i" aria-hidden="true"><img src="img/favicon.svg" alt="" width="30" height="30"/></span>`;
const AVIS_CAD = html`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
// espaces en trop retirés (début, fin, suites d'espaces, lignes vides en série), 500 caractères au plus
const avisTexte = t => String(t || '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 500);
const avisEnvoie = async (note, texte) => {
  const ids = typeof SUIVI.ids === 'function' ? SUIVI.ids() : {}, sc = window.screen || {};
  const corps = { v: 1, note: note || null, texte: avisTexte(texte), page: location.pathname, vid: ids.vid || null, sid: ids.sid || null,
    ecran: `${Math.round(sc.width) || 0}x${Math.round(sc.height) || 0}`, appareil: SUIVI_APPAREIL(window) };
  let r; try { r = await fetch(location.origin + '/api/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) }); } catch (e) { return 'autre'; }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (r.status === 200) return j && j.ok === false ? 'autre' : 'ok';
  if (r.status === 422 && j && j.refus === 'moderation') return 'moderation';
  return r.status === 429 ? 'trop' : 'autre'; };
const AvisPied = () => html`<button type="button" class="pd-avis" onClick=${() => dispatchEvent(new Event('emb-avis'))}>Donner mon avis<b>nouveau</b></button>`;
/* ---------- « Quoi de neuf » : les nouveautés de décembre 2026, une fois, pour les visiteurs déjà venus avant ----------
   Déjà venu : première visite connue du traceur avant NV.depuis (embellie-vid.t), ou ville mémorisée sans identifiant du traceur (visiteur d'avant le
   16/12, ou traceur refusé), ou déjà reconnu ainsi (embellie-nv-ancien, pour les pages suivantes). Jamais à une première visite, une seule fois
   (embellie-nouveautes-2026-12, posé à l'affichage), jusqu'à NV.fin ; pas pour les robots, ni sur Alertes / Noël, ni par-dessus le message de
   consentement, un panneau ou la carte d'accueil « Où veux-tu la météo ? », ni dans l'appli juste après une notification ou une pub ; 2 s après la page.
   ?nouveautes=1 : aperçu forcé (rien n'est retenu). Images chargées seulement à l'ouverture (img/nouveautes/). Mesure : nouveautes { action, diapo }. */
// actif : lancé par Raph le 17/12 (21 h 36) ; ?nouveautes=1 montre l'aperçu
const NV = { actif: true, cle: 'embellie-nouveautes-2026-12', depuis: Date.parse('2026-12-17T00:00:00+01:00'), fin: Date.parse('2027-01-31T23:59:59+01:00'),
  force: (() => { try { return new URLSearchParams(location.search).get('nouveautes') === '1'; } catch (e) { return false; } })() };
const NV_DIAPOS = [
  { img: 'releves', pos: 'center 42%', t: 'Les relevés en direct, station par station', p: 'Près de 1 900 stations : température, mini et maxi du jour, vent moyen, rafales et pluie depuis minuit. Météo-France, MétéoSuisse, l’IRM et MeteoLux.', b: 'Voir les relevés', va: 'obs' },
  { img: 'cumul', pos: 'center 45%', t: 'Cumul de pluie et neige fraîche', p: 'Deux nouvelles couches sur la carte des prévisions : ce qui va tomber d’ici l’heure choisie, en millimètres et en centimètres.', b: 'Voir la carte', va: 'cumul' },
  { img: 'scenarios', pos: 'center 75%', t: 'Quand les modèles hésitent, tous les scénarios', p: 'Chaque scénario avec sa probabilité, et ce qui fera pencher la balance. Touche « Scénarios » sur un jour.', b: 'Voir les prochains jours', va: 'jours' },
  { img: 'depuis', pos: 'center 30%', t: 'Ce qui a changé depuis ta dernière visite', p: 'Plus humide samedi, un peu plus doux dimanche : en une ligne, les écarts nets de la prévision depuis ta dernière visite, puis jour par jour.', b: 'Voir les prochains jours', va: 'jours' },
  { img: 'versions', pos: 'center center', t: '133 versions des modèles', p: 'Les ensembles européens IFS ENS et AIFS ENS rejoignent l’américain GEFS : 133 versions jusqu’à 15 jours, pour les probabilités, les scénarios et les panaches.', b: 'Voir le panache', va: 'panache' }];
const nvDejaVenu = () => { const a = NV_AVANT; return a.ancien || (a.t != null ? a.t < NV.depuis : a.ville); };
const nvClique = (ok, n = 40) => new Promise(res => { const f = k => { const b = [...document.querySelectorAll('button')].find(ok); if (b) { b.click(); res(true); } else if (k > 0) setTimeout(() => f(k - 1), 250); else res(false); }; f(n); });
const nvTxt = b => (b.textContent || '').trim();
const nvTitre = () => [...document.querySelectorAll('h2, h3')].find(x => /prochains jours/i.test(x.textContent || ''));
function Nouveautes({ acc, hash }) {
  const [o, setO] = useState(false), [i, setI] = useState(0), hr = useRef(hash), dlg = useRef(null), avant = useRef(null), gl = useRef(null), ir = useRef(0), N = NV_DIAPOS.length;
  hr.current = hash; ir.current = i;
  useEffect(() => {
    const t0 = Date.now();
    if (!NV.force && !NV.actif) return;
    if (!NV.force) {
      let deja = false; try { deja = !!localStorage.getItem(NV.cle); } catch (e) {}
      if (deja || t0 > NV.fin || SUIVI_ROBOT(window) || !nvDejaVenu()) return;
      try { localStorage.setItem('embellie-nv-ancien', '1'); } catch (e) {}
    }
    let fin = false, id = 0;
    const essai = () => {
      if (fin || Date.now() - t0 > 90e3) return;
      const occupe = !NV.force && (acc || /alertes|noel/.test(hr.current || '') || AVIS_BLOQUE() || document.visibilityState !== 'visible' || CK.ouvert || (NATIF && NATIF.calme && !NATIF.calme()));
      if (occupe) { id = setTimeout(essai, 1500); return; }
      if (!NV.force) try { localStorage.setItem(NV.cle, String(Date.now())); } catch (e) {}
      avant.current = document.activeElement; setO(true); MESURE.ev('nouveautes', { action: 'vue', diapo: 1 });
    };
    id = setTimeout(essai, NV.force ? 600 : 2000);
    return () => { fin = true; clearTimeout(id); };
  }, []);
  const kr = useRef(null);
  useEffect(() => { if (!o) return; const f = () => { if (dlg.current && !dlg.current.contains(document.activeElement)) dlg.current.focus(); }; f(); const t = setTimeout(f, 120);
    // clavier : écouté sur la fenêtre (le focus peut être repris par la page pendant son chargement) ; Échap, flèches gauche / droite
    const k = e => { if (kr.current) kr.current(e); }; addEventListener('keydown', k, true); return () => { clearTimeout(t); removeEventListener('keydown', k, true); }; }, [o]);
  if (!o) return null;
  const rend = () => { try { avant.current && avant.current.focus && avant.current.focus(); } catch (e) {} };
  const ferme = () => { MESURE.ev('nouveautes', { action: 'ferme', diapo: i + 1 }); setO(false); rend(); };
  const va = k => { const j = Math.max(0, Math.min(N - 1, k)); if (j !== ir.current) { ir.current = j; setI(j); MESURE.ev('nouveautes', { action: 'suivant', diapo: j + 1 }); } };
  const voir = d => {
    MESURE.ev('nouveautes', { action: 'voir', diapo: i + 1 }); setO(false);
    if (d.va === 'obs') { go('carte'); nvClique(b => nvTxt(b) === 'Observé').then(ok => ok && nvClique(b => nvTxt(b) === 'Température')); }
    else if (d.va === 'cumul') { go('carte'); nvClique(b => nvTxt(b) === 'Prévision', 20).then(() => nvClique(b => /^Cumul/.test(nvTxt(b)) && !!b.closest('.lays'))); }
    else if (d.va === 'panache') {
      try { localStorage.setItem('emb-modeles-ens', JSON.stringify({ ...(JSON.parse(localStorage.getItem('emb-modeles-ens')) || {}), k: 'panache' })); } catch (e) {}
      go('modeles'); nvClique(b => /^Ensemble/.test(nvTxt(b)), 60).then(ok => ok && nvClique(b => nvTxt(b) === 'Probabilités')).then(ok => ok && nvClique(b => /^Panache/.test(nvTxt(b))));
    } else {
      const desc = () => { const h = nvTitre(); if (h) h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return !!h; };
      if (!desc()) { if (hr.current && !/^ville-/.test(hr.current)) { const v = mem('ville', ''); go(v ? 'ville-' + v : ''); } let n = 0; const f = () => { if (!desc() && ++n < 60) setTimeout(f, 250); }; setTimeout(f, 300); }   // page d'une ville ou accueil : on attend la liste ; ailleurs : l'accueil
    }
  };
  const cle = e => { const k = e.key === 'Escape' ? ferme : e.key === 'ArrowRight' ? () => va(ir.current + 1) : e.key === 'ArrowLeft' ? () => va(ir.current - 1) : null; if (k) { e.preventDefault(); e.stopPropagation(); k(); } };
  kr.current = cle;
  const pd = e => { if (e.pointerType === 'mouse') return; gl.current = { x: e.clientX, y: e.clientY }; };
  const pu = e => { const g = gl.current; gl.current = null; if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) va(ir.current + (dx < 0 ? 1 : -1)); };
  const fl = r => html`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d=${r ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return html`<div class="nv-fond" onClick=${e => { if (e.target === e.currentTarget) ferme(); }}>
    <div class="nv" role="dialog" aria-modal="true" aria-labelledby="nv-t" tabindex="-1" ref=${dlg}>
      <div class="nv-h"><p class="nv-k">Quoi de neuf sur Embellie</p><button type="button" class="nv-x" aria-label="Fermer" onClick=${ferme}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>
      <div class="nv-v" onPointerDown=${pd} onPointerUp=${pu} onPointerCancel=${() => { gl.current = null; }}>
        <div class="nv-pi" style=${`transform: translateX(${-100 * i}%)`}>
          ${NV_DIAPOS.map((x, k) => html`<section class="nv-d" aria-hidden=${k !== i ? 'true' : undefined} aria-roledescription="diapositive" aria-label=${`${k + 1} sur ${N}`}>
            <div class="nv-im"><img src=${'img/nouveautes/' + x.img + '.webp'} alt="" style=${`object-position: ${x.pos}`} draggable="false"/></div>
            <div class="nv-tx"><h2 id=${k === i ? 'nv-t' : undefined}>${x.t}</h2><p>${x.p}</p>
              <button type="button" class="nv-b" tabindex=${k === i ? 0 : -1} onClick=${() => voir(x)}>${x.b}</button></div></section>`)}
        </div></div>
      <div class="nv-n"><button type="button" class="nv-f" aria-label="Nouveauté précédente" disabled=${i === 0} onClick=${() => va(i - 1)}>${fl(false)}</button>
        <div class="nv-pts">${NV_DIAPOS.map((x, k) => html`<button type="button" class=${'nv-pt' + (k === i ? ' on' : '')} aria-label=${`Nouveauté ${k + 1} sur ${N}`} aria-current=${k === i ? 'true' : undefined} onClick=${() => va(k)}><i aria-hidden="true"></i></button>`)}</div>
        ${i < N - 1 ? html`<button type="button" class="nv-f" aria-label="Nouveauté suivante" onClick=${() => va(i + 1)}>${fl(true)}</button>` : html`<button type="button" class="nv-fin" onClick=${ferme}>Terminer</button>`}</div>
      <p class="nv-aussi"><b>Et aussi :</b> Belgique, Suisse et Luxembourg, Montagne en relief net, page Volcans. Et une application mobile en préparation.</p>
    </div></div>`;
}
function Avis() {
  const mob = useMob(), [, maj] = useState(0), [pan, setPan] = useState(null), [note, setNote] = useState(0), [txt, setTxt] = useState(''), [err, setErr] = useState(''), [env, setEnv] = useState(false);
  const r = useRef(null), retour = useRef(null);
  useEffect(() => AVIS.abonne(() => maj(x => x + 1)), []);
  const ouvre = depuis => { retour.current = document.activeElement; AVIS.ouvre(depuis); setErr(''); setPan('ouvert'); };
  useEffect(() => { const f = () => ouvre('pied'); addEventListener('emb-avis', f); return () => removeEventListener('emb-avis', f); }, []);
  // téléphone : la bulle s'efface dès que la frise d'une carte passe dans le bas de l'écran (sans attendre la vérification de chaque seconde)
  useEffect(() => { let a = 0; const f = () => { if (!a) a = requestAnimationFrame(() => { a = 0; AVIS.maj(); }); };
    addEventListener('scroll', f, { passive: true, capture: true }); addEventListener('resize', f); return () => { removeEventListener('scroll', f, { capture: true }); removeEventListener('resize', f); }; }, []);
  const ferme = () => { if (pan === 'ouvert') AVIS.ferme(); setPan(null); const b = retour.current; retour.current = null; if (b && b.focus && b !== document.body && document.contains(b)) b.focus(); };
  // focus dans le panneau à l'ouverture (la note choisie, sinon la première), sur « Fermer » au merci ; Échap ferme ; sur téléphone, Tab reste dans la feuille
  useEffect(() => { const p = r.current; if (!p) return; const c = pan === 'merci' ? p.querySelector('.avis-f') : p.querySelector('[role=radio][tabindex="0"]'); if (c) c.focus(); }, [pan]);
  useEffect(() => { if (!pan) return; const k = e => { if (e.key === 'Escape') { e.preventDefault(); ferme(); return; }
      const p = r.current; if (e.key !== 'Tab' || !mob || pan !== 'ouvert' || !p) return; const f = [...p.querySelectorAll('button:not([disabled]),textarea')].filter(n => n.tabIndex >= 0);
      if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [pan, mob]);
  useEffect(() => { if (pan !== 'merci') return; const t = setTimeout(ferme, 4000); return () => clearTimeout(t); }, [pan]);
  const choisit = k => { setNote(k); if (err && err !== 'moderation') setErr(''); };
  const fleches = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d && e.key !== 'Home' && e.key !== 'End') return; e.preventDefault();
    let k = e.key === 'Home' ? 1 : e.key === 'End' ? 5 : (note || 1) + d; k = k < 1 ? 5 : k > 5 ? 1 : k; choisit(k);
    const b = e.currentTarget.querySelectorAll('[role=radio]')[k - 1]; if (b) b.focus(); };
  const pret = (note > 0 || avisTexte(txt).length > 0) && !env;
  const envoie = async () => { if (!pret) return; setEnv(true); setErr(''); const n = note || null, rep = await avisEnvoie(n, txt); setEnv(false);
    if (rep !== 'ok') { setErr(rep); return; }
    const p = n ? { note: n } : {}; SUIVI.act('avis', p); MESURE.ga('event', 'avis_envoye', p); AVIS.envoye(); setNote(0); setTxt(''); setPan('merci'); };
  const X = (f, lab = 'Fermer') => html`<button type="button" class="avis-x" aria-label=${lab} onClick=${f}>✕</button>`;
  if (pan === 'merci') return html`<section class="avis avis-m" ref=${r} role="status" aria-labelledby="avis-mt">${X(ferme)}
    <div class="avis-h"><span class="avis-i" aria-hidden="true"><img src="img/soleil.svg" alt="" width="30" height="30"/></span><div class="avis-t"><h2 id="avis-mt">Merci${NB}!</h2></div></div>
    <p>Ton avis est bien arrivé. On lit tout, et ça nous aide à faire grandir Embellie.</p>
    <button type="button" class="avis-f" onClick=${ferme}>Fermer</button></section>`;
  if (pan === 'ouvert') return html`${mob && html`<div class="avis-v" onClick=${ferme}/>`}<section class=${'avis avis-o' + (mob ? ' avis-fb' : '')} ref=${r} role="dialog" aria-modal=${mob ? 'true' : undefined} aria-labelledby="avis-t" aria-describedby="avis-d">${X(ferme)}
    <div class="avis-h">${AVIS_ICO}<div class="avis-t"><h2 id="avis-t">Ton avis sur Embellie</h2><span id="avis-d">On lit tous les messages. C’est anonyme${NB}: pas besoin d’adresse e-mail.</span></div></div>
    <p class="avis-l"><span id="avis-nl">Ta note</span><small>de l’orage au grand soleil</small></p>
    <div class=${'avis-n' + (note ? ' avis-choisi' : '')} role="radiogroup" aria-label="Ta note, de l’orage au grand soleil" onKeyDown=${fleches}>${AVIS_NOTES.map(([f, t], i) => html`<button type="button" role="radio" aria-checked=${note === i + 1 ? 'true' : 'false'} aria-label=${`${t}, ${i + 1} sur 5`} tabindex=${(note ? note === i + 1 : i === 0) ? 0 : -1} onClick=${() => choisit(i + 1)}><img src=${'img/' + f + '.svg'} alt="" width="38" height="38"/>${t}</button>`)}</div>
    <p class="avis-l"><label for="avis-c">Une idée, une suggestion${NB}?</label><small>facultatif</small></p>
    <div class="avis-c"><textarea id="avis-c" maxlength="500" placeholder="Ce qui te plaît, ce qui manque, ce qui cloche…" value=${txt} aria-describedby=${err ? 'avis-err' : undefined} aria-invalid=${err === 'moderation' ? 'true' : undefined} onInput=${e => { setTxt(e.currentTarget.value); if (err) setErr(''); }}/><small aria-hidden="true">${txt.length} / 500</small></div>
    ${err && html`<p class="avis-err" id="avis-err" role="alert">${AVIS_ERR[err]}</p>`}
    <button type="button" class="avis-s" disabled=${!pret} onClick=${envoie}>${env ? 'Envoi…' : 'Envoyer'}</button>
    <p class="avis-a">${AVIS_CAD}Anonyme · ni e-mail ni compte</p></section>`;
  if (!AVIS.montre()) return null;
  return html`<aside class="avis avis-r" ref=${r} aria-label="Ton avis sur Embellie">${X(() => AVIS.ferme(), 'Fermer, ne plus proposer')}
    <div class="avis-h">${AVIS_ICO}<div class="avis-t"><strong>Embellie vient d’être lancé</strong><span>Une idée, une suggestion${NB}? <span class="nw">Dis-nous</span> ce que tu en penses.</span></div></div>
    <button type="button" class="avis-go" onClick=${() => ouvre('bulle')}>Donner mon avis</button></aside>`;
}
function Cookies() {
  useCk(); const r = useRef(null);
  const lu = ckLu(), vis = !(GFC && GFC_OK) && CK.pixel() && (CK.ouvert || (!lu && !CK.vu()));   // embelliemeteo.com : le message de Google remplace ce bandeau
  useEffect(() => { if (vis && CK.ouvert && r.current) r.current.focus(); }, [vis]);
  if (!vis) return null;
  const quand = lu && new Date(lu.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const titre = CK_V === 'B' ? 'Un cookie sous les étoiles ?' : 'Un petit cookie avec ta météo ?';
  const x = html`<button type="button" class="ck-x" aria-label=${lu ? 'Fermer sans changer mon choix' : 'Fermer (le traceur reste actif)'} onClick=${() => CK.ferme()}>✕</button>`;
  const btn = html`<div class="ck-b"><button type="button" onClick=${() => CK.choisit('non')}>Tout refuser</button><button type="button" onClick=${() => CK.choisit('oui')}>Tout accepter</button></div>`;
  const plus = html`<a class="ck-p" href="#confidentialite">En savoir plus</a>`, etat = lu && html`<p class="ck-e">Ton choix actuel : <b>${lu.v === 'oui' ? 'accepté' : 'refusé'}</b>, le ${quand}.</p>`;
  return html`<section class=${'ck ck-' + CK_V} ref=${r} tabindex="-1" aria-labelledby="ck-t" aria-describedby="ck-d">${x}
    <div class="ck-h">${CK_ILL}<h2 id="ck-t">${titre}</h2></div>
    <div class="ck-c"><p id="ck-d">${CK_TXT}</p>${etat}${CK_V === 'C' && plus}</div>${btn}${CK_V !== 'C' && plus}</section>`;
}
/* ---------- pied de page et pages légales (mentions légales, sources et crédits, confidentialité) ---------- */
const CONTACT = 'contact@embelliemeteo.com';   // adresse de contact d'Embellie : à changer ici seulement (et dans seo/pages.json, pages Contact et Qui fait Embellie)
const SIEGE = 'Happy Tribe, 1588 chemin du Grand Logis, 38380 Saint-Pierre-de-Chartreuse, France';
const TEL_ED = ['07 68 17 10 35', 'tel:+33768171035'];   // téléphone de l'éditeur (obligatoire, LCEN art. 1-1), donné par Raph ; affiché seulement dans les mentions légales
const LOGO_E = html`<svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26"><path d="M1 13a12 12 0 0 1 24 0z" fill="#F5A400"/><path d="M1 15.500h24M4 19.500h18M9 23.500h8" stroke="currentColor" stroke-width="2.400"/></svg>`;
const LEGAL = [['mentions', 'Mentions légales'], ['sources', 'Sources et crédits'], ['confidentialite', 'Confidentialité et cookies']];
// pages de confiance : texte dans seo/pages.json (« corps », le même que lit le serveur pour le texte sans JavaScript), sauf Fiabilité (chiffres mesurés, voir Fiab)
const CONF = [['a-propos', 'Qui fait Embellie'], ['methode', 'Méthode'], ['contact', 'Contact']];
const LEGAL_IDS = [...CONF, ...LEGAL].map(x => x[0]);
const LK = (h, t) => html`<a href=${h} target="_blank" rel="noopener">${t}</a>`;
// crédits obligatoires (Météo-France, ECMWF, EUMETSAT, EOX) : une ligne discrète, visible sur chaque page qui a un pied
const CREDITS = () => html`Prévisions Météo-France (Licence Ouverte), NOAA et CEPMMT/ECMWF (Source : ECMWF, CC BY 4.0, données modifiées) · Contient des données Meteosat modifiées © EUMETSAT ${new Date().getFullYear()} · Fond Sentinel-2 cloudless 2016 par EOX (CC BY 4.0), Terrain Tiles, NASA · <a href="#sources">Sources et crédits</a>`;
function Pied({ c, vh = 'ville-' + c.id }) {
  const col = (t, its, cls, plus) => html`<nav class=${'pd-col' + (cls ? ' ' + cls : '')} aria-label=${t}><p>${t}</p>${its.map(([h, x]) => html`<a href=${h}>${x}</a>`)}${plus}</nav>`;
  return html`<footer class="pd"><div class="pd-in"><div class="pd-h"><div class="pd-m"><a class="pd-logo" href=${'#' + vh} aria-label="Embellie, accueil">${LOGO_E}<span class="lgt">embellie</span></a><p>La météo de chez toi, du village au sommet.</p><${PiedNoel}/></div>
    ${col('Embellie', [['#' + vh, 'Prévisions'], ['#jours-' + c.id, '10 jours'], ['#carte', 'Carte'], ['#modeles', 'Cartes des modèles'], ['#montagne', 'Montagne et ski']])}
    ${col('Suivis', [['#alertes', 'Alertes pluie'], ['#tempete', 'Tempêtes'], ['#crues', 'Crues et rivières'], ['#oceans', 'Température des océans'], ['#ciel', 'Ciel de nuit']], 'pd-sv')}
    ${col('À propos', CONF.map(([k, t]) => ['#' + k, t]), '', html`<${AvisPied}/>`)}
    ${col('Légal', LEGAL.map(([k, t]) => ['#' + k, t]), '', html`<${CkLien} cls="pd-ck"/>`)}</div>
    ${ANC && html`<p class="pd-anc">Ces prévisions datent du ${paris(Date.parse(D.run)).j} ${paris(Date.parse(D.run)).d} ${paris(Date.parse(D.run)).m} à ${paris(Date.parse(D.run)).h}${NB}h : la mise à jour a du retard.</p>`}
    <p class="pd-cr">${CREDITS()}</p>
    <div class="pd-b"><span>© ${new Date().getFullYear()} Embellie · édité par Happy Tribe</span><span>Les prévisions peuvent se tromper : en cas de danger, suis la <a href="https://vigilance.meteofrance.fr" target="_blank" rel="noopener">vigilance de Météo-France</a>.</span></div></div></footer>`;
}
/* ---------- mise en avant de la page « Neige à Noël » (#noel), du 1er décembre au 1er janvier (heure de Paris) ----------
   Bandeau festif tout en haut de chaque page (choix de Raph, 14 déc.) : « Y aura-t-il de la neige à Noël ? », sans chiffre, un sapin dessiné ici
   (guirlande qui scintille, flocons ; tout s'arrête si l'appareil demande moins d'animations), un bouton « Voir mes chances » (commune connue)
   ou « Voir la carte », une croix. Compte à rebours (J-11) et, à J-5, le badge « Prévisions détaillées » (étape du calcul, d/noel/jour.json).
   Mise en page A validée par Raph (deux sapins à gauche, guirlande le long du haut, neige au sol) ; ?promo=0 le coupe (essais).
   En saison, le pied de page et « En ce moment » en tête du menu mobile permettent de retrouver la page après avoir fermé le bandeau.
   Fermeture gardée sous « promo-noel » avec l'étape (noel, noel-detail, nouvelan) : le bandeau revient une seule fois quand l'étape change ;
   ouvrir la page #noel vaut fermeture. Mesure : sur embelliemeteo.com, si le traceur Meta n'est pas refusé, BandeauNoelVu (une fois par visite),
   BandeauNoel (clic) et BandeauNoelFerme, avec la version du bandeau (variante), le cas (commune connue ou non) et l'étape. */
const PROMO_ON = QS.get('promo') !== '0';
const PROMO_SANS = ['noel', 'carte', 'modeles'];
const noelSaison = (t = Date.now()) => { const d = isoP(t).slice(5); return d >= '12-01' || d === '01-01'; };
const noelCle = (t = Date.now()) => { const d = isoP(t).slice(5); return d >= '12-01' && d <= '12-25' ? 'noel' : 'nouvelan'; };
const jVers = (iso, t = Date.now()) => Math.round((Date.parse(iso + 'T12:00Z') - Date.parse(isoP(t) + 'T12:00Z')) / 864e5);
const pnSuivi = (quoi, P) => { try { if (window.fbq && CK.etat() !== 'non') window.fbq('trackCustom', quoi, { variante: P.v, cas: P.cas, etape: P.etape }); } catch (e) {} };
function usePromoNoel({ c, ville, hash }) {
  const [J, setJ] = useState(null), [, maj] = useState(0), saison = noelSaison(), sur = PROMO_SANS.includes(hash);
  const cle = noelCle(), ev = J && J.evenements && J.evenements[cle], etape = cle === 'noel' ? (ev && ev.phase === 'detail' ? 'noel-detail' : 'noel') : 'nouvelan';
  // étape pas encore connue (calcul en cours de lecture) : un bandeau fermé à l'étape Noël, détaillée ou non, reste fermé (pas d'apparition puis de disparition)
  const f = mem('promo-noel', null), ferme = !!f && (f.e === etape || (!J && cle === 'noel' && /^noel/.test(f.e))), fermer = () => { keep('promo-noel', { e: etape, t: Date.now() }); maj(x => x + 1); };
  useEffect(() => { if (saison && hash === 'noel' && J && !ferme) fermer(); }, [hash, J, etape]);   // la page est vue : plus besoin de la rappeler pour cette étape
  // affiché dès le premier rendu d'après le calendrier (sa place est prise tout de suite : la page ne descend pas après coup) ; l'étape (prévision détaillée ou non) vient du calcul et se met à jour sur place
  useEffect(() => { if (!saison) return; chargeJS('noel').then(j => j && setJ(j)); }, []);
  if (!saison || !PROMO_ON || sur || ferme) return null;
  const oj = isoP(Date.now()), an = +oj.slice(0, 4), nj = jVers(cle === 'noel' ? an + '-12-25' : (oj.slice(5, 7) === '12' ? an + 1 : an) + '-01-01');
  const nom = ville && c && !/^p\d/.test(c.id) ? c.n : null, P = { v: 'A', cas: nom ? 'commune' : 'premiere', etape };
  return { ...P, cle, nom, j: nj <= 0 ? 'Aujourd’hui' : 'J-' + nj, det: etape === 'noel-detail', fermer: () => { pnSuivi('BandeauNoelFerme', P); fermer(); } };
}
const PN_ICO = (s = 18) => SVG_I('sapin', s);   // même icône que dans le menu Suivis (pied de page)
// le sapin du bandeau : trois étages, guirlande dorée, ampoules qui scintillent (décalées), étoile
const PN_LUM = [[22, 27, 0], [29, 29.5, 1], [37, 28.6, 2], [43, 26.8, 3], [17, 41.8, 2], [25, 44.6, 3], [33, 45.4, 0], [41, 44, 1], [47, 41.6, 2], [12, 56.4, 1], [20, 59.6, 0], [29, 61, 3], [38, 60.6, 2], [46, 58.6, 0], [53, 55.6, 3]];
const PN_COUL = ['#FFD27A', '#FF8F6B', '#9FE3C0', '#A9CBFF'];
const PnSapin = ({ h = 60, cls = '' }) => html`<svg class=${'pn-sapin ' + cls} aria-hidden="true" width=${Math.round(h * 64 / 72)} height=${h} viewBox="0 0 64 72">
  <defs><linearGradient id=${'pn-g' + (cls ? 2 : 1)} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3C9A6E"/><stop offset="1" stop-color="#1D5C44"/></linearGradient></defs>
  <rect x="28.500" y="60" width="7" height="9" rx="1.500" fill="#7A5233"/>
  <path d="M32 9C28 15 23 22 17 29.500c5 1.500 25 1.500 30 0C41 22 36 15 32 9z" fill=${`url(#pn-g${cls ? 2 : 1})`}/>
  <path d="M32 19C27 27 20 35 11 45.500c7 2.200 35 2.200 42 0C44 35 37 27 32 19z" fill=${`url(#pn-g${cls ? 2 : 1})`}/>
  <path d="M32 31C26 41 17 51 5 61.500c9 2.800 45 2.800 54 0C47 51 38 41 32 31z" fill=${`url(#pn-g${cls ? 2 : 1})`}/>
  <path d="M32 9C36 15 41 22 47 29.500c-4 1-9 1.400-15 1.500zM32 19c5 8 12 16 21 26.500-6 1.500-13 2-21 2zM32 31c6 10 15 20 27 30.500-8 1.800-17 2.600-27 2.600z" fill="#000" opacity=".16"/>
  <path d="M19 26.500C26 30.500 36 30.500 45 25.500M14 41.500C24 47 38 46.500 50 40.500M9 56C22 63 41 62.500 56 54.500" fill="none" stroke="#F6E3A1" stroke-width="1" opacity=".55"/>
  ${PN_LUM.map(([x, y, k], i) => html`<circle class="pn-lum" cx=${x} cy=${y} r="2.600" fill=${PN_COUL[k]} style=${`color:${PN_COUL[k]};animation-delay:${(i * 0.37) % 2.2}s`}/>`)}
  <path class="pn-etoile" d="M32 1.500l1.900 4 4.300.5-3.200 2.900.9 4.200L32 11l-3.800 2.100.9-4.200-3.200-2.900 4.300-.5z" fill="#FFD27A"/></svg>`;
// flocons : positions fixes (pas de hasard d'un rendu à l'autre), chute lente
const PN_FL = Array.from({ length: 18 }, (_, i) => [(i * 37 + 11) % 100, 2 + (i * 7) % 3, 7 + (i * 5) % 6, -((i * 1.7) % 9)]);
// guirlande lumineuse accrochée le long du haut (ordinateur) : festons de 120 px, trois ampoules chacun
const PN_GU = Array.from({ length: 12 }, (_, k) => k * 120), pnQ = t => (1 - t) * (1 - t) * 2 + 2 * (1 - t) * t * 17 + t * t * 2;
const PnGuirl = () => html`<svg class="pn-gu" viewBox="0 0 1440 24" preserveAspectRatio="xMidYMin slice">${PN_GU.map(x => html`<path d=${`M${x} 2Q${x + 60} 17 ${x + 120} 2`} fill="none" stroke="#C9B98A" stroke-width="1" opacity=".45"/>
  ${[.25, .5, .75].map((t, m) => { const k = (x / 120 * 3 + m) % 4, y = pnQ(t) + 3.500; return html`<circle class="pn-lum" cx=${x + 120 * t} cy=${y} r="3" fill=${PN_COUL[k]} style=${`color:${PN_COUL[k]};animation-delay:${((x / 120 * 3 + m) * .53) % 2.2}s`}/>`; })}`)}</svg>`;
const PnDecor = () => html`<div class="pn-dec" aria-hidden="true"><${PnGuirl}/>${PN_FL.map(([x, s, d, dl], i) => html`<i class=${i % 2 ? 'pn-fl pn-fl2' : 'pn-fl'} style=${`left:${x}%;width:${s}px;height:${s}px;animation-duration:${d}s;animation-delay:${dl}s`}/>`)}
  <svg class="pn-sol" viewBox="0 0 1440 14" preserveAspectRatio="none"><path d="M0 9C120 4 220 5 330 8s240 4 360 0 260-5 380-1 250 5 370 1v6H0z" fill="#E9F1FB" opacity=".92"/></svg></div>`;
// le bandeau, tout en haut de chaque page (au-dessus de l'en-tête, qui descend d'autant sur les pages au ciel)
function NoelBandeau({ P }) {
  htmPreact.useLayoutEffect(() => { document.body.classList.add('pn-on'); return () => document.body.classList.remove('pn-on'); }, []);
  useEffect(() => { const k = 'embellie-pn-vu-' + P.etape; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, 1); } catch (e) {} pnSuivi('BandeauNoelVu', P); }, [P.etape]);
  const N = P.cle === 'noel', titre = `Y aura-t-il de la neige ${N ? 'à Noël' : 'au Nouvel An'}${NB}?`, cta = P.nom ? 'Voir mes chances' : 'Voir la carte';
  const sous = P.nom ? html`Les chances chez toi, à <b>${P.nom}</b>` : 'Les chances commune par commune, chaque jour';
  const sousM = P.det ? html`<span class="pn-det2">Prévision détaillée</span>` : P.nom ? html`Chez toi, à <b>${P.nom}</b>` : 'Commune par commune';
  return html`<div class=${'pn-b' + (N ? '' : ' pn-na') + (P.nom ? '' : ' pn-cc')} role="region" aria-label=${N ? 'Neige à Noël' : 'Neige au Nouvel An'} data-variante=${P.v}><${PnDecor}/>
    <a class="pn-bl" href="#noel" onClick=${() => pnSuivi('BandeauNoel', P)}><span class="pn-ill"><${PnSapin} h=${44} cls="pn-sp2"/><${PnSapin} h=${60}/></span>
      <span class="pn-tx"><span class="pn-t1">${P.j && html`<span class="pn-j">${P.j}</span>`}<strong>${titre}</strong>${P.det && html`<span class="pn-det">Prévisions détaillées</span>`}</span><span class="pn-t2">${QS.get('sous') !== '0' && html`<span class="pn-sl">${sous}</span>`}<span class="pn-sc">${sousM}</span></span></span>
      <span class="pn-bk">${cta}<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></a>
    <button type="button" class="pn-x" aria-label="Fermer ce bandeau" onClick=${P.fermer}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
}
// A : dans le pied de page, en saison, un lien mis en avant (sous le logo) : on retrouve la page même après avoir fermé le bandeau ou la bulle
const PiedNoel = () => !noelSaison() || ANCR() === 'noel' ? null : html`<a class="pd-nl" href="#noel"><span class="pd-nli">${PN_ICO(20)}</span><span><b>${noelCle() === 'noel' ? 'Neige à Noël ?' : 'Neige au Nouvel An ?'}</b><small>Les chances de neige commune par commune, mises à jour deux fois par jour</small></span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></a>`;
// une section : titre + paragraphes (chaînes ou morceaux html) ; « • » en tête = élément de liste
// page « Qui fait Embellie » : l'histoire du fondateur (texte dans seo/pages.json, section « L’histoire »), mise en page « lettre du fondateur » :
// citation d'ouverture, texte, signature, photo de Raph (img/fondateur.webp, copie locale, noir et blanc avec une touche du ciel d'Embellie) et frise des étapes.
// Maquette : ?hist=b pour la variante « ciel » (bandeau bleu, photo ronde) ; sans réglage, variante « lettre ».
const FONDATEUR_IMG = 'img/fondateur.webp', FONDATEUR_IMG2 = 'img/fondateur@2x.webp';
const DAUPHINE_2013 = 'https://www.ledauphine.com/haute-savoie/2013/08/21/une-meteo-exclusivement-chablaisienne';
const HIST_V = /[?&]hist=b(&|$)/.test(location.search) ? 'b' : 'a';
const HIST_ET = [['Enfance', 'Mes premières prévisions, sur papier, pour la famille'], ['2013', html`Météo Léman, dans ${LK(DAUPHINE_2013, 'Le Dauphiné libéré')}`], ['Plus tard', 'Météo Grenobloise'], ['Aujourd’hui', 'Embellie']];
const JurHist = ({ t, p }) => {
  const txt = x => Array.isArray(x) ? x.map(y => typeof y === 'string' ? y : '').join('') : typeof x === 'string' ? x : '';
  const corps = p.filter(x => !txt(x).trim().startsWith('—')), p0 = typeof corps[0] === 'string' ? corps[0] : '', i = p0.indexOf('. ');
  const cit = i > 0 ? p0.slice(0, i + 1) : null, suite = i > 0 ? p0.slice(i + 2) : corps[0], milieu = corps.slice(1, -1), fin = corps.length > 1 ? corps[corps.length - 1] : null;
  const photo = html`<figure class="hi-ph"><img src=${FONDATEUR_IMG} srcset=${`${FONDATEUR_IMG} 1x, ${FONDATEUR_IMG2} 2x`} alt="Raphaël Rezvanpour, fondateur d’Embellie" width="480" height="600" loading="lazy" decoding="async"/></figure>`;
  const sign = html`<p class="hi-sg"><span class="hi-sgn" aria-hidden="true">Raphaël</span><span class="hi-sgt"><b>Raphaël Rezvanpour</b>, fondateur d’Embellie</span></p>`;
  const frise = html`<ol class="hi-fr" aria-label="Les étapes jusqu’à Embellie">${HIST_ET.map(([q, d], k) => html`<li class=${k === HIST_ET.length - 1 ? 'hi-fr-now' : ''}><b>${q}</b><span>${d}</span></li>`)}</ol>`;
  const texte = html`${suite && html`<p>${suite}</p>`}${milieu.map(x => html`<p>${x}</p>`)}${fin && html`<p class="hi-fin">${fin}</p>`}`;
  return HIST_V === 'b'
    ? html`<section class="jur-s hi hi-b" aria-labelledby="hi-t"><div class="hi-ciel"><h2 id="hi-t">${t}</h2>${photo}${cit && html`<p class="hi-q">${cit}</p>`}</div>
        <div class="hi-g"><div class="hi-tx">${texte}${sign}</div>${frise}</div></section>`
    : html`<section class="jur-s hi hi-a" aria-labelledby="hi-t"><div class="hi-g"><div class="hi-tx"><h2 id="hi-t">${t}</h2>${cit && html`<p class="hi-q">${cit}</p>`}${texte}${sign}</div>${photo}</div>${frise}</section>`; };
const JurS = ({ t, p }) => { const out = [], li = []; const vide = () => { if (li.length) { out.push(html`<ul>${li.splice(0).map(x => html`<li>${x}</li>`)}</ul>`); } };
  p.forEach(x => { if (typeof x === 'string' && x.startsWith('• ')) li.push(x.slice(2)); else if (Array.isArray(x) && x[0] === '•') li.push(x.slice(1)); else { vide(); out.push(html`<p>${x}</p>`); } }); vide();
  return html`<section class="jur-s">${t && html`<h2>${t}</h2>`}${out}</section>`; };
const MAIL = html`<a href=${'mailto:' + CONTACT}>${CONTACT}</a>`;
const JUR = {
  mentions: () => [
    ['Éditeur', ['Conformément aux articles 6-III et 19 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l’économie numérique, Embellie (embelliemeteo.com) est édité par :',
      'Happy Tribe, société par actions simplifiée (SAS) au capital de 79 000 €, immatriculée au registre du commerce et des sociétés (RCS) de Grenoble sous le numéro 827 959 115. Siège social : 1588 chemin du Grand Logis, 38380 Saint-Pierre-de-Chartreuse, France. TVA intracommunautaire : FR06827959115.',
      html`Téléphone : <a href=${TEL_ED[1]}>${TEL_ED[0]}</a>. E-mail : ${MAIL}.`, 'Directeur de la publication : Raphaël Rezvanpour.']],
    ['Contact', [html`Par e-mail : ${MAIL}, ou par courrier à l’adresse du siège (${SIEGE}). Voir aussi la page <a href="#contact">Contact</a>.`, html`Pour signaler un contenu ou une activité illicite : la même adresse e-mail, ou un courrier recommandé avec accusé de réception à l’adresse du siège.`]],
    ['Hébergement', ['Le site embelliemeteo.com est hébergé par Lovable Labs Incorporated, 1 Lincoln St, Boston, MA 02111, États-Unis (lovable.dev). Représentant dans l’Union européenne : Lovable Labs AB, Regeringsgatan 25, 111 53 Stockholm, Suède.',
      'Les données météo et une partie des fichiers du site sont servies par GitHub Pages, service de GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis (github.com).']],
    ['Prévisions et responsabilité', [html`Les prévisions d’Embellie sont calculées automatiquement à partir des données publiques de Météo-France et d’autres services météorologiques (voir <a href="#sources">Sources et crédits</a>). Elles sont données à titre indicatif et peuvent se tromper. En cas de phénomène dangereux, seules font foi la <a href="https://vigilance.meteofrance.fr" target="_blank" rel="noopener">vigilance de Météo-France</a> et les consignes des autorités.`,
      'Happy Tribe ne peut être tenu responsable d’une décision prise sur la seule foi de ces prévisions.']],
    ['Accessibilité', ['Le site est accessible 24 h sur 24, 7 jours sur 7, sauf interruption, programmée ou non, pour maintenance ou en cas de force majeure. Happy Tribe fait son maximum pour rétablir l’accès et ne peut être tenu responsable d’une indisponibilité, ni d’un retard dans la mise à jour des données.']],
    ['Propriété intellectuelle', [html`La marque, le logo, les textes, les calculs et le design d’Embellie sont protégés. Toute reproduction sans autorisation est interdite. Les données des sources citées restent soumises à leurs propres licences (voir <a href="#sources">Sources et crédits</a>).`]],
    ['Loi applicable', ['Ces mentions sont régies par la loi française. À défaut d’accord amiable, tout litige sera porté devant les tribunaux français compétents.']]],
  sources: () => [
    ['', ['Embellie calcule ses prévisions et ses pages à partir de données publiques. Voici leurs sources et les mentions que leurs licences demandent. Chaque page de suivi rappelle aussi ses sources en bas de page.']],
    ['Prévisions et observations', [
      ['•', html`<b>Météo-France</b> : modèles AROME, AROME-PI (prévision immédiate), PE-AROME (prévision d’ensemble) et ARPÈGE, observations des stations (dont les mesures corrigent nos prévisions, comme, près des frontières et dans les pays voisins, celles de MétéoSuisse, de l’IRM et de MeteoLux), radar de pluie, vigilance météo et bulletins d’estimation du risque d’avalanche (BRA). Données publiques sous ${LK('https://www.etalab.gouv.fr/licence-ouverte-open-licence/', 'Licence Ouverte Etalab 2.0')}, modifiées par Embellie (mélange de modèles, corrections locales).`],
      ['•', html`<b>CEPMMT / ECMWF</b> (Centre européen pour les prévisions météorologiques à moyen terme) : modèle IFS et prévisions d’ensemble IFS ENS et AIFS ENS (modèle fondé sur l’intelligence artificielle), données ouvertes sous licence ${LK('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}, modifiées par Embellie (valeurs extraites aux lieux, probabilités, panaches, scénarios et indice de fiabilité calculés à partir d’elles). Source : ECMWF (${LK('https://www.ecmwf.int', 'www.ecmwf.int')}). Mentions demandées par l’ECMWF : « © ${new Date().getFullYear()} European Centre for Medium-Range Weather Forecasts (ECMWF) » ; « This data is published under a Creative Commons Attribution 4.0 International (CC BY 4.0) » ; « ECMWF does not accept any liability whatsoever for any error or omission in the data, their availability, or for any loss or damage arising from their use. » Réanalyse ERA5 (Copernicus Climate Change Service) pour les normales.`],
      ['•', html`<b>MétéoSuisse</b> : observations des stations automatiques suisses (SwissMetNet), cartes « Observé » et relevés près de la frontière. Source : MétéoSuisse (données ouvertes, ${LK('https://opendatadocs.meteoswiss.ch/general/terms-of-use', 'conditions d’utilisation')}, ${LK('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}). Embellie n’est ni soutenu ni recommandé par MétéoSuisse.`],
      ['•', html`<b>IRM</b> (Institut royal météorologique de Belgique) : observations des stations automatiques et synoptiques belges, source officielle des données brutes (${LK('https://opendata.meteo.be', 'opendata.meteo.be')}, licence ${LK('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}), modifiées par Embellie (unités converties, pression ramenée au niveau de la mer, valeurs estimées entre les stations).`],
      ['•', html`<b>MeteoLux</b> (Luxembourg) : observation de l’aéroport de Luxembourg-Findel, via ${LK('https://data.public.lu', 'data.public.lu')} (CC0).`],
      ['•', html`<b>Deutscher Wetterdienst (DWD)</b> : modèle ICON-EU. Source : Deutscher Wetterdienst.`],
      ['•', html`<b>MétéoSuisse</b> : modèle ICON-CH2 (maille de 2 km), mélangé à nos prévisions d’après-demain et des deux jours suivants, sur la moitié est de la France. Source : MeteoSwiss, via les données ouvertes d’Open-Meteo (${LK('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}), modifiées par Embellie (valeurs extraites aux lieux, ramenées à leur altitude, mélangées aux autres modèles). Embellie n’est ni soutenu ni recommandé par MétéoSuisse.`],
      ['•', html`<b>NOAA</b> (États-Unis) : modèles GFS, GEFS et GFS-Wave, domaine public.`],
      ['•', html`<b>Open-Meteo.com</b> : données complémentaires (indice UV, qualité de l’air du service Copernicus CAMS, page Tempêtes, pages de suivi) et fichiers ouverts du modèle ICON-CH2 de MeteoSwiss (dépôt public sur AWS), sous licence ${LK('https://creativecommons.org/licenses/by/4.0/deed.fr', 'CC BY 4.0')}.`]]],
    ['Satellite et fonds de carte', [
      ['•', html`<b>EUMETSAT</b> : nuages observés par les satellites Meteosat. Contient des données Meteosat modifiées © EUMETSAT ${new Date().getFullYear()}.`],
      ['•', html`<b>${LK('https://s2maps.eu', 'Sentinel-2 cloudless 2016')}</b> par EOX IT Services GmbH (contient des données Copernicus Sentinel modifiées 2016), licence CC BY 4.0.`],
      ['•', html`<b>Terrain Tiles</b> (relief, Amazon Web Services Open Data), d’après SRTM et autres données de la NASA, GMTED2010 (USGS) et ETOPO1 (NOAA).`],
      ['•', html`<b>NASA</b> : lumières des villes la nuit (Black Marble) et enneigement vu par satellite (VIIRS, via NASA GIBS), domaine public.`],
      ['•', html`<b>Natural Earth</b> : frontières et fond des cartes des modèles, domaine public.`]]],
    ['Montagne', [
      ['•', html`Hauteurs de neige, pistes et remontées déclarées par les stations, relayées par ${LK('https://skiradar.fr', 'skiradar.fr')}.`],
      ['•', html`Sommets et cols : © les contributeurs d’${LK('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}, base de données sous licence ODbL.`],
      ['•', 'Bulletins d’estimation du risque d’avalanche : Météo-France (Licence Ouverte).']]],
    ['Pages de suivi', [
      ['•', 'Crues et rivières : Vigicrues (ministère de la Transition écologique), Hub’Eau (SCHAPI, BRGM), VigiEau ; départements : france-geojson (IGN, Insee).'],
      ['•', 'Feux de forêt : NASA FIRMS (VIIRS), EFFIS et GWIS (Copernicus, Commission européenne), danger calculé avec Open-Meteo.'],
      ['•', 'Cyclones : GDACS (Commission européenne et ONU), JTWC, NHC et IBTrACS (NOAA).'],
      ['•', 'Séismes et volcans : USGS, RéNaSS et BCSF (EOST, Université de Strasbourg, CNRS), EMSC, Smithsonian Institution (Global Volcanism Program).'],
      ['•', 'Océans : NOAA OISST v2.1, Climate Reanalyzer (Université du Maine). Vagues : NOAA GFS-Wave, Open-Meteo (Météo-France MFWAM, ECMWF WAM, DWD). Marées : constantes TICON-3 (DGFI-TUM, CC BY 4.0) d’après GESLA-3 et REFMAR/SHOM.'],
      ['•', 'Banquise : NSIDC Sea Ice Index. Enneigement : NOAA/NSIDC IMS, Rutgers University Global Snow Lab.'],
      ['•', 'Aurores : NOAA Space Weather Prediction Center, GFZ Potsdam (CC BY 4.0). Ciel de nuit : éphémérides JPL (NASA), catalogue Hipparcos (ESA), Stellarium, CelesTrak, International Meteor Organization.'],
      ['•', 'Pollens et sable du Sahara : Copernicus Atmosphere Monitoring Service (CAMS), via Open-Meteo (CC BY 4.0).'],
      ['•', 'Température de la planète : Copernicus Climate Change Service / ECMWF (Climate Pulse, ERA5), NOAA GFS, WeatherBench 2 (Google Research).']]],
    ['Communes, photos et logiciels', [
      ['•', html`Communes : ${LK('https://geo.api.gouv.fr', 'geo.api.gouv.fr')} (Licence Ouverte). Fête du jour : calendrier des Postes (gladys-fete-du-jour, Apache-2.0).`],
      ['•', html`Photos : ${LK('https://unsplash.com', 'Unsplash')} (licence Unsplash).`],
      ['•', 'Polices Geist, Fraunces, Poppins et Outfit (SIL Open Font License), servies par Google Fonts. Site construit avec Preact et htm (licence MIT).']]]],
  confidentialite: () => [
    ['En bref', ['Embellie n’a pas de compte ni d’inscription. Tes réglages restent sur ton appareil. Sur embelliemeteo.com, le site est gratuit grâce à la publicité de Google (AdSense) ; à ta première visite, un message de Google te demande ton accord pour les cookies et la publicité personnalisée.',
      'Sur embelliemeteo.com seulement, un traceur de Meta (le « pixel » de Facebook et Instagram) est chargé dès ton arrivée pour mesurer les visites venues de nos publicités. Tu peux le refuser à tout moment : il s’arrête aussitôt, ses cookies sont effacés et il n’est plus chargé à tes visites suivantes. Pour compter les visites, embelliemeteo.com utilise aussi Google Analytics, pour tous les visiteurs, et sa propre mesure d’audience, anonyme et sans cookie (voir plus bas). Embellie n’utilise aucun autre cookie ni outil de mesure d’audience que ceux décrits sur cette page.',
      html`${CK.pixel() ? html`Ton choix actuel : <b>${{ oui: 'accepté', non: 'refusé (traceur coupé)' }[CK.etat()] || 'pas de refus (traceur actif)'}</b>. <${CkLien} cls="jur-ck"/>` : 'À l’adresse où tu lis cette page, ce traceur n’est pas utilisé.'}`]],
    ['Le traceur de Meta (embelliemeteo.com)', [
      ['•', html`<b>Qui le reçoit</b> : Meta Platforms Ireland Limited, Merrion Road, Dublin 4, D04 X2K5, Irlande. Happy Tribe et Meta sont responsables conjoints de la collecte et de la transmission de ces données ; Meta les traite ensuite sous sa propre responsabilité (${LK('https://www.facebook.com/privacy/policy/', 'politique de confidentialité de Meta')}).`],
      ['•', html`<b>Pourquoi</b> : savoir combien de personnes arrivent sur Embellie depuis nos publicités sur Facebook et Instagram et ce qu’elles y consultent, pour mesurer l’efficacité de ces publicités et les améliorer.`],
      ['•', html`<b>Quand</b> : dès ton arrivée sur embelliemeteo.com, avant même ton choix dans le message de consentement. L’accepter le laisse actif ; refuser le stockage d’informations sur ton appareil (« Gérer les options ») l’arrête.`],
      ['•', html`<b>Ce qui est transmis</b> : l’adresse de la page vue, le nom d’une commune quand tu la choisis dans la recherche, le fait d’ouvrir la carte ou le détail d’un jour (ou de rester 30 secondes sur le site), et en décembre le fait de voir, de toucher ou de fermer le bandeau « Neige à Noël » (avec sa version et le fait qu’une commune soit choisie ou non, jamais laquelle), avec ton adresse IP, des informations techniques sur ton navigateur et l’identifiant du cookie. Si tu es connecté à Facebook ou Instagram dans ce navigateur, Meta peut relier ces informations à ton compte. Ni ta position précise ni tes réglages ne sont transmis.`],
      ['•', html`<b>Cookies déposés sur embelliemeteo.com</b> : _fbp (identifiant de ton navigateur, 3 mois) et, si tu arrives en cliquant sur une de nos publicités, _fbc (identifiant de ce clic, 3 mois). Meta peut aussi lire ses propres cookies, déposés sur ses sites.`],
      ['•', html`<b>Ton refus</b> : dans le message de consentement (ou avec « Gérer les cookies », en bas de chaque page de embelliemeteo.com et en haut de celle-ci, qui le rouvre), le traceur cesse aussitôt d’envoyer des données, ses cookies _fbp et _fbc sont effacés et il n’est plus chargé à tes visites suivantes. Les données envoyées avant ton refus restent chez Meta, selon sa politique. Refuser ne change rien au site.`],
      ['•', html`<b>Ton choix</b>, accepter ou refuser, est gardé sur ton appareil et tu peux le changer à tout moment avec « Gérer les cookies ». Si tu effaces les données du site dans ton navigateur, ton refus est oublié aussi et le traceur se charge de nouveau.`],
      ['•', html`<b>Transferts hors de l’Union européenne</b> : Meta peut transférer ces données aux États-Unis. Ces transferts reposent sur le cadre de protection des données UE–États-Unis (Data Privacy Framework), auquel Meta Platforms, Inc. adhère, et sur des clauses contractuelles types de la Commission européenne.`],
      ['•', html`<b>Conservation</b> : Meta conserve ces données selon sa propre politique. Tu peux aussi régler l’usage que Meta en fait dans les paramètres publicitaires de ton compte Facebook ou Instagram.`]]],
    ['La publicité Google AdSense (embelliemeteo.com)', [
      ['•', html`<b>Qui</b> : Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irlande, et, si tu l’acceptes, les partenaires publicitaires listés dans le message de consentement (« Liste des partenaires »). Ils agissent sous leur propre responsabilité (${LK('https://policies.google.com/technologies/partner-sites', 'comment Google utilise les données des sites partenaires')}).`],
      ['•', html`<b>Pourquoi</b> : afficher des publicités qui financent Embellie, surtout en pleine page entre deux pages, et en mesurer l’efficacité. Elles ne sont personnalisées selon tes centres d’intérêt que si tu l’acceptes ; sinon, les annonces sont non personnalisées ou limitées.`],
      ['•', html`<b>Ton accord</b> : dans l’Union européenne, l’Espace économique européen, au Royaume-Uni et en Suisse, un message de Google (au logo d’Embellie) te demande ton accord à ta première visite. « Autoriser » accepte tout ; « Gérer les options » permet de choisir finalité par finalité et partenaire par partenaire, ou de tout refuser. Tu peux changer d’avis à tout moment avec « Gérer les cookies », en bas de chaque page.`],
      ['•', html`<b>Ce qui est transmis</b> : l’adresse de la page vue, des informations techniques sur ton navigateur et ton appareil, ton adresse IP (qui donne une localisation approximative) et, si tu l’acceptes, des identifiants publicitaires.`],
      ['•', html`<b>Cookies</b> : selon ton choix, Google et ses partenaires déposent ou lisent des cookies publicitaires (par exemple __gads, __gpi, IDE) ; ton choix lui-même est gardé dans des cookies de Google (FCCDCF, FCNEC). Leurs durées sont indiquées dans le message, rubrique « Gérer les options ».`],
      ['•', html`<b>Transferts hors de l’Union européenne</b> : Google peut transférer ces données aux États-Unis, sur la base du cadre de protection des données UE–États-Unis (Data Privacy Framework), auquel Google LLC adhère, et de clauses contractuelles types de la Commission européenne.`]]],
    ['La mesure d’audience Google Analytics (embelliemeteo.com)', [
      ['•', html`<b>Qui la reçoit</b> : Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irlande, qui agit comme sous-traitant de Happy Tribe (${LK('https://business.safety.google/adsprocessorterms/', 'conditions de traitement des données de Google')}).`],
      ['•', html`<b>Pourquoi</b> : savoir combien de personnes viennent sur Embellie, quelles pages elles consultent, d’où elles arrivent (moteur de recherche, réseau social, lien direct) et avec quel type d’appareil, pour améliorer le site. Ces statistiques ne servent pas à te montrer de la publicité.`],
      ['•', html`<b>Quand</b> : dès ton arrivée sur embelliemeteo.com, pour tous les visiteurs. Cette mesure ne dépend pas du message de consentement : refuser arrête le traceur de Meta et la publicité personnalisée, pas Google Analytics.`],
      ['•', html`<b>Ce qui est transmis</b> : l’adresse des pages vues, la page d’où tu viens, la durée de la visite, les défilements et les clics vers d’autres sites, le type d’appareil, de navigateur et la langue, et une localisation approximative (pays, région, ville) déduite de ton adresse IP. Google Analytics n’enregistre pas ton adresse IP. Ni ta position précise ni tes réglages ne sont transmis.`],
      ['•', html`<b>Cookies déposés sur embelliemeteo.com</b> : _ga et _ga_… (identifiants de ton navigateur pour reconnaître une visite suivante, 13 mois).`],
      ['•', html`<b>Pour t’y opposer</b> : un bloqueur de traceurs, la navigation privée ou le ${LK('https://tools.google.com/dlpage/gaoptout', 'module de désactivation de Google Analytics')} empêchent cette mesure. Ça ne change rien au site.`],
      ['•', html`<b>Transferts hors de l’Union européenne</b> : Google peut transférer ces données aux États-Unis, sur la base du cadre de protection des données UE–États-Unis (Data Privacy Framework), auquel Google LLC adhère, et de clauses contractuelles types de la Commission européenne.`],
      ['•', html`<b>Conservation</b> : les données détaillées sont conservées 14 mois au plus dans Google Analytics, puis seules restent des statistiques globales.`]]],
    ['La mesure d’audience d’Embellie (embelliemeteo.com)', [
      ['•', html`<b>Qui</b> : Happy Tribe seulement, pour Embellie. Ces statistiques ne sont transmises à personne, ni recoupées avec d’autres données (ni Google, ni Meta). Hébergement : Supabase, chez notre hébergeur (voir les mentions légales), comme les alertes.`],
      ['•', html`<b>Pourquoi</b> : uniquement compter les visites et comprendre comment le site est utilisé, pour l’améliorer : pages vues et dans quel ordre, temps passé sur chacune, provenance de la visite, type d’appareil. Pas de publicité, pas de profil.`],
      ['•', html`<b>Ce qui est enregistré</b> : les pages vues et le temps passé sur chacune (page affichée, page utilisée) ; d’où vient la visite (le nom du site, jamais l’adresse exacte de la page, et le nom de la campagne si tu arrives par une de nos publicités) ; mobile, tablette ou ordinateur et la taille de l’écran ; le pays et la ville approximative déduits de ton adresse IP au moment de la visite (par notre hébergeur, ou en la soumettant au service GeoJS depuis notre serveur), ton adresse IP elle-même n’étant jamais enregistrée ; la façon dont la ville de l’accueil a été trouvée (devinée, dernière ville, choisie) ; quelques actions (ouvrir la carte, voir une carte et s’en servir — animation, heure, couche, zoom, déplacement, fiche d’une station —, chercher un lieu, créer une alerte, jamais ton adresse e-mail).`],
      ['•', html`<b>Identifiant</b> : un numéro tiré au hasard, gardé dans la mémoire de ton navigateur (stockage local, pas un cookie), seulement pour savoir si tu reviens sur le même appareil. Il est renouvelé au plus tard après 13 mois et ne permet de te reconnaître ni sur un autre appareil ni sur un autre site.`],
      ['•', html`<b>Sans consentement</b> : cette mesure respecte les conditions de la CNIL pour les mesures d’audience dispensées de consentement (finalité limitée à l’audience, données anonymes, ni recoupement ni transfert, conservation limitée).`],
      ['•', html`<b>Conservation</b> : 13 mois au plus, puis effacement automatique.`],
      ['•', html`<b>Tes avis</b> : si tu donnes ton avis sur Embellie (« Donner mon avis »), nous enregistrons ta note, ton texte, la page d’où tu l’envoies et le type d’appareil (avec la taille de l’écran et l’identifiant anonyme décrit ci-dessus). Ces avis sont anonymes, ton adresse IP n’est pas enregistrée, et ils sont gardés 13 mois.`],
      ['•', html`<b>Pour t’y opposer</b> : <${SuiviChoix}/> Un bloqueur de traceurs ou la navigation privée l’empêchent aussi. Ça ne change rien au site.`]]],
    ['Ce qui reste sur ton appareil', ['Le site enregistre dans la mémoire de ton navigateur (stockage local) : la dernière ville choisie ou consultée (c’est elle qui s’ouvre à ta visite suivante), les villes suivies, la couche de carte, les réglages des alertes et des cartes des modèles, les dernières communes consultées et, sur embelliemeteo.com, ton choix pour le traceur de Meta, l’identifiant anonyme de la mesure d’audience d’Embellie, ton éventuel refus de cette mesure et le fait d’avoir déjà donné ou refusé ton avis (pour ne pas te le redemander). Ces informations ne sont pas envoyées à Embellie (sauf pour les alertes, si tu les actives : voir ci-dessous). Elles servent seulement à retrouver tes réglages ; tu peux les effacer en supprimant les données du site dans ton navigateur.',
      'Pour s’afficher plus vite et hors connexion, le site garde aussi une copie de ses fichiers dans le navigateur.']],
    ['Les alertes', ['Par email : seulement si tu saisis ton adresse sur la page Alertes ou dans « M’alerter » de Neige à Noël. Embellie enregistre ton adresse, la ville et les alertes choisies, et les alertes sont actives tout de suite ; un email de bienvenue part aussitôt, avec un lien pour te désabonner (utile si quelqu’un a saisi ton adresse à ta place). Ton navigateur garde une clé tirée au hasard qui permet à cet appareil de voir et changer tes réglages. Chaque email contient un lien pour gérer tes alertes ou te désabonner ; une fois désabonné, ton adresse est effacée sous 30 jours. Envoi des emails : Amazon Web Services (Amazon SES).',
      'Par notification : seulement si tu touches « Activer les alertes » et que tu acceptes les notifications : ton navigateur crée une adresse de notification propre à ton appareil (chez Google, Mozilla, Apple ou Microsoft selon ton navigateur), qu’Embellie enregistre avec la ville et les alertes choisies, pour savoir qui prévenir. Rien d’autre : ni nom, ni adresse e-mail, ni position. Le contenu des notifications est chiffré de bout en bout jusqu’à ton appareil.',
      'Ces données sont gardées tant que les alertes sont actives et effacées dès que tu touches « Désactiver », que tu bloques les notifications ou que ton navigateur supprime l’adresse. Hébergement : Supabase, chez notre hébergeur (voir les mentions légales) ; envoi des notifications depuis GitHub Actions.']],
    ['Ta position', ['À ta première visite seulement, pour te proposer la grande ville la plus proche, ton navigateur demande au service GeoJS (geojs.io) une position approximative déduite de ton adresse IP, avec le nom de ton fournisseur d’accès. Ce nom sert seulement à savoir si tu es sur un réseau mobile : l’adresse IP y est souvent loin de toi, alors aucune ville n’est devinée et le site te demande où tu veux la météo. Si ton navigateur indique déjà une connexion mobile, GeoJS n’est pas appelé. Seule la ville retenue est gardée, sur ton appareil.',
      'Le bouton « Utiliser ma position » (ou « Me localiser ») utilise la position de ton appareil, seulement si tu le touches et que tu l’autorises. Si tu l’as déjà autorisée, Embellie s’en sert à chaque visite pour ouvrir ta commune, sans te redemander ; tu peux retirer cette autorisation à tout moment dans les réglages de ton navigateur. Elle sert, dans ton navigateur, à trouver la commune la plus proche ; elle n’est ni envoyée à Embellie, ni à Meta, ni conservée.']],
    ['Les applications mobiles (Android et iPhone)', [
      'L’appli Embellie affiche le site embelliemeteo.com et y ajoute quelques fonctions du téléphone. Tout ce qui est décrit plus haut pour embelliemeteo.com vaut aussi dans l’appli, sauf les différences ci-dessous. Elle ne demande ni compte ni inscription.',
      ['•', html`<b>Pas de traceur de Meta ni de publicité AdSense</b> dans l’appli : à la place, la publicité vient de Google AdMob (voir ci-dessous). Google Analytics et la mesure d’audience d’Embellie fonctionnent comme sur le site, en notant en plus que la visite vient de l’appli, sur Android ou sur iPhone ; Google Analytics note aussi la version de l’appli.`],
      ['•', html`<b>Publicité Google AdMob</b> : Google Ireland Limited (même adresse que plus haut) affiche des publicités en plein écran, à l’ouverture de l’appli et entre deux pages, et en mesure l’efficacité. Dans l’Union européenne, l’Espace économique européen, au Royaume-Uni et en Suisse, un message de Google te demande ton accord à la première ouverture ; tu peux tout refuser, et changer d’avis à tout moment avec « Choix publicitaires », en bas des pages. Selon ton choix, Google reçoit des informations techniques sur ton téléphone, ton adresse IP et, sur Android, l’identifiant publicitaire du téléphone, que tu peux réinitialiser ou supprimer dans les réglages Google du téléphone. Sur iPhone, l’appli ne demande pas l’autorisation de suivi d’Apple et n’utilise donc pas l’identifiant publicitaire de l’iPhone. Transferts vers les États-Unis : comme pour AdSense, plus haut (${LK('https://policies.google.com/technologies/partner-sites', 'comment Google utilise les données des applis partenaires')}).`],
      ['•', html`<b>Notifications d’alertes</b> : l’autorisation n’est demandée que quand tu actives les alertes par notification (page Alertes ou Neige à Noël), jamais au lancement. Le téléphone crée alors un jeton de notification chez Google (Firebase Cloud Messaging, qui passe par le service d’Apple sur iPhone), qu’Embellie enregistre avec la ville, les alertes choisies et le type de téléphone (Android ou iPhone), dans le même service que les alertes du site. Rien d’autre : ni nom, ni adresse e-mail, ni position. Le texte des alertes transite par Google (et Apple sur iPhone) pour arriver sur ton téléphone. Le jeton est effacé quand tu touches « Désactiver » ; si tu coupes les notifications dans les réglages du téléphone ou désinstalles l’appli, il cesse de marcher et est retiré au plus tard lors d’un envoi suivant. Toucher une notification ouvre la ville concernée.`],
      ['•', html`<b>Ta position</b> : le bouton « Utiliser ma position » passe par la demande d’autorisation du téléphone (sur iPhone : seulement quand l’appli est ouverte). Comme sur le site, la position sert seulement, dans l’appli, à trouver la commune la plus proche ; elle n’est ni envoyée à Embellie, ni conservée, et tu peux retirer l’autorisation dans les réglages du téléphone.`],
      ['•', html`<b>Ton avis</b> : après quelques utilisations, l’appli peut te demander « Tu aimes Embellie ? ». « Oui » ouvre la fenêtre de note de Google Play ou de l’App Store, qui la gèrent sous leur propre responsabilité ; « Pas vraiment » te propose d’écrire à contact@embelliemeteo.com depuis ta messagerie. Ta réponse (oui ou non) est comptée, sans rien d’autre, dans la mesure d’audience d’Embellie.`],
      ['•', html`<b>Sur ton téléphone</b>, en plus des réglages décrits plus haut, l’appli garde le jeton de notification, le nombre d’ouvertures (pour la demande d’avis) et le nombre de publicités vues dans la journée (pour ne pas en montrer trop). Désinstaller l’appli efface tout.`],
      ['•', html`<b>Mise à jour</b> : l’appli lit sur embelliemeteo.com un petit fichier qui indique la version la plus récente, pour te proposer de la mettre à jour. Rien n’est envoyé pour cela.`]]],
    ['Services contactés par ton navigateur', ['Comme pour toute page web, ces services reçoivent ton adresse IP pour te servir leurs fichiers :',
      '• les hébergeurs du site, GitHub Pages (GitHub, Inc.) et Lovable (Lovable Labs), qui peuvent garder des journaux techniques ; sur la page Fiabilité, les chiffres sont aussi lus chez GitHub (raw.githubusercontent.com) ;',
      '• Google Fonts (Google), pour les polices de caractères ;', '• Unsplash, pour les photos ;', '• GeoJS, pour la position approximative de la première visite (et, depuis notre serveur, pour la ville approximative de la mesure d’audience) ;',
      '• Meta (connect.facebook.net et facebook.com), seulement sur embelliemeteo.com, dès ton arrivée, sauf si tu as refusé le traceur ;',
      '• Google Analytics (googletagmanager.com et google-analytics.com), seulement sur embelliemeteo.com, dès ton arrivée (voir plus haut).']],
    ['Tes droits', [html`Responsable : Happy Tribe (voir les <a href="#mentions">mentions légales</a>). Pour toute question sur tes données ou pour exercer tes droits : ${MAIL}, ou par courrier à l’adresse du siège. Pour les données reçues par Meta, tu peux aussi t’adresser à Meta (${LK('https://www.facebook.com/privacy/policy/', 'facebook.com/privacy')}). Tu peux adresser une réclamation à la CNIL (${LK('https://www.cnil.fr', 'cnil.fr')}).`]]]
};
// opposition à la mesure d'audience d'Embellie (bloc SUIVI) : refus gardé sur l'appareil (embellie-suivi-non), effet immédiat (plus aucun envoi)
const SuiviChoix = () => { const [n, setN] = useState(() => { try { return !!localStorage.getItem('embellie-suivi-non'); } catch (e) { return false; } });
  const bascule = () => { try { if (n) localStorage.removeItem('embellie-suivi-non'); else localStorage.setItem('embellie-suivi-non', '1'); } catch (e) {} setN(!n); };
  return html`${n ? html`<b>tes visites ne sont plus comptées</b> sur cet appareil.` : html`touche ce bouton, tes visites ne seront plus comptées sur cet appareil.`} <button type="button" class="jur-ck" onClick=${bascule}>${n ? 'Compter de nouveau mes visites' : 'Ne pas compter mes visites'}</button>`; };
const JUR_MAJ = { confidentialite: '17 décembre 2026', mentions: '14 décembre 2026', 'a-propos': '16 décembre 2026', methode: '17 décembre 2026', sources: '17 décembre 2026', contact: '14 décembre 2026' };
// texte des pages de confiance (seo/pages.json, « corps ») : **gras**, [texte](/page | https://… | mailto:…), « • » en tête = élément de liste (même règle que le serveur)
const jurMd = s => { if (typeof s !== 'string') return s; const out = [], re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g; let i = 0, m;
  while ((m = re.exec(s))) { if (m.index > i) out.push(s.slice(i, m.index)); const h = m[3];
    out.push(m[1] != null ? html`<b>${m[1]}</b>` : /^https?:/.test(h) ? LK(h, m[2]) : /^mailto:/.test(h) ? html`<a href=${h}>${m[2]}</a>` : html`<a href=${'#' + h.replace(/^\//, '')}>${m[2]}</a>`); i = re.lastIndex; }
  if (i < s.length) out.push(s.slice(i)); return out.length === 1 ? out[0] : out; };
const jurCorps = c => (c || []).map(([t, p]) => [t, (p || []).map(x => typeof x === 'string' && x.startsWith('• ') ? ['•', jurMd(x.slice(2))] : jurMd(x))]);
/* page Fiabilité : erreurs mesurées du mélange d'Embellie et de chaque modèle contre les relevés des stations de Météo-France (outils/poids.py, à chaque passage ;
   fichier biais/poids.json de la branche historique). Seulement ces chiffres : rien n'est affiché sans mesure. Le serveur (embellie, confiance.server.ts) fait le même tableau. */
const FIAB_URL = 'https://raw.githubusercontent.com/raphaelrezvanpour/meteo/historique/biais/poids.json';
const FIAB_MOD = { aro: 'AROME', arp: 'ARPEGE', icon: 'ICON-EU', ch2: 'ICON-CH2', ifs: 'IFS (ECMWF)', gfs: 'GFS' };
const fiabEch = (partie, [a, b]) => partie === 'jours' ? (a === 0 ? `jusqu’à ${b / 24} jours` : `${a / 24} à ${b / 24} jours`) : `${a} à ${b}${NB}h`;
const fiabNb = (v, d = 2) => v == null || !isFinite(v) ? '—' : fr(Number(v).toFixed(d));
const fiabMil = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
function FiabT({ q, partie, unite, titre, note }) {
  if (!q || !(q.controle || []).some(c => c && c.n > 0)) return null;
  const mods = q.modeles || [], L = (q.echeances || []).map((e, i) => [e, q.controle[i]]), jmax = Math.max(...L.map(([, c]) => (c && c.jours) || 0)), pmax = Math.max(...L.map(([, c]) => (c && c.points) || 0));
  return html`<section class="jur-s"><h2>${titre}</h2>${note && html`<p>${note}</p>`}<div class="fi-w"><table class="fi-t"><thead><tr><th scope="col">Délai de prévision</th><th scope="col" class="fi-e">Embellie</th>${mods.map(m => html`<th scope="col">${FIAB_MOD[m] || m}</th>`)}<th scope="col">Comparaisons</th></tr></thead>
    <tbody>${L.map(([e, c]) => c && c.n > 0 ? html`<tr><th scope="row">${fiabEch(partie, e)}</th><td class="fi-e">${fiabNb(c.eam_fixes)}${NB}${unite}</td>${mods.map(m => html`<td>${fiabNb((c.eam_modeles || {})[m])}</td>`)}<td>${fiabMil(c.n)}<small>${c.jours}${NB}j · ${c.points}${NB}lieux</small></td></tr>`
      : html`<tr class="fi-0"><th scope="row">${fiabEch(partie, e)}</th><td colspan=${mods.length + 2}>pas encore de mesure</td></tr>`)}</tbody></table></div>
    <p class="fi-n">Erreur moyenne, sans tenir compte du sens (en ${unite}), sur ${jmax} jour${jmax > 1 ? 's' : ''} au plus et ${pmax} lieux. « Embellie » : le mélange des modèles avec ses parts de départ.</p></section>`;
}
function Fiab({ intro }) {
  const [P, setP] = useState(null), [err, setErr] = useState(false);
  useEffect(() => { fetch(FIAB_URL, { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(setP).catch(() => setErr(true)); }, []);
  const H = P && P.horaire || {}, J = P && P.jours || {}, ok = P && [H.t, H.w, J.t].some(q => q && (q.controle || []).some(c => c && c.n > 0));
  const f = P && P.fait ? paris(Date.parse(P.fait)) : null;
  const c0 = ok && H.t && H.t.controle, ph = c0 ? [[0, 'sur les 6 premières heures'], [2, 'entre 12 et 24 heures'], [4, 'entre 36 et 60 heures']].filter(([i]) => c0[i] && c0[i].n > 0).map(([i, t]) => `${fiabNb(c0[i].eam_fixes)}${NB}°C ${t}`) : [];
  return html`${intro && html`<p class="jur-lead">${intro}</p>`}
    ${err ? html`<section class="jur-s"><p>Les chiffres n’ont pas pu être chargés. Réessaie dans quelques minutes.</p></section>` : !P ? html`<section class="jur-s"><p class="mu">Chargement des mesures…</p></section>` : !ok ? html`<section class="jur-s"><p>Pas encore assez de mesures pour publier des chiffres.</p></section>` : html`
    ${ph.length > 0 && html`<section class="jur-s"><h2>En bref</h2><p>La température prévue par Embellie s’écarte en moyenne de la mesure de ${ph.join(', de ')}.${f ? ` Calcul du ${f.j} ${f.d} ${f.m} à ${f.h}${NB}h${NB}${P.fait.slice(14, 16)} (heure de Paris).` : ''}</p></section>`}
    <${FiabT} q=${H.t} partie="horaire" unite="°C" titre="Température, heure par heure (2 premiers jours)" note="Mélange d’AROME, ARPEGE et ICON-EU, comparé heure par heure aux mesures."/>
    <${FiabT} q=${J.t} partie="jours" unite="°C" titre="Température, jours suivants" note="Mélange d’IFS (ECMWF), ARPEGE, ICON-EU et GFS (et, pour après-demain et les deux jours suivants, sur la moitié est de la France, ICON-CH2 de MeteoSwiss), comparé aux mesures aux heures prévues."/>
    <${FiabT} q=${H.w} partie="horaire" unite="km/h" titre="Vent moyen, heure par heure" note="Vitesse du vent moyen à 10 m, comparée aux mesures des stations qui la mesurent."/>`}
    ${jurCorps([['Comment c’est mesuré', ['Chaque prévision d’Embellie est archivée. Quand l’heure prévue est passée, elle est comparée à la mesure de la station de Météo-France la plus proche (à moins de 15 km et 150 m d’altitude d’écart pour une ville), ou à celle de l’une des quelque 200 stations suivies, après avoir ramené la prévision à l’altitude de la station.', 'L’erreur moyenne est la moyenne des écarts, sans tenir compte du sens : 1 °C veut dire que la prévision se trompe en moyenne d’un degré, trop chaud ou trop froid. Les colonnes AROME, ARPEGE, ICON-EU, IFS (ECMWF) et GFS donnent l’erreur de chaque modèle seul, sur les mêmes cas.']],
      ['Ce que ces chiffres ne disent pas encore', ['L’archive a commencé le 10 décembre 2026 : les chiffres portent sur peu de jours et changeront au fil des semaines.', 'Ils mesurent le mélange de modèles avec ses parts de départ, avant la correction de l’erreur habituelle et le recalage sur les relevés, qui s’ajoutent ensuite à la prévision affichée (voir la [méthode](/methode)) : l’effet de ces corrections n’est pas encore mesuré ici. La pluie n’est pas encore évaluée.']]]).map(([st, p]) => html`<${JurS} t=${st} p=${p}/>`)}`;
}
// page « Qui fait Embellie » (v3, demande de Raph : « une belle photo de paysage », rien collé aux bords) : ouverture plein cadre sur un paysage
// de montagne à l'aube (img/apropos-paysage*.webp), puis le récit de Raph à côté de sa photo, la frise des étapes, « Embellie en bref » et « Nous écrire ».
// Le texte vient de seo/pages.json (le même que lit le serveur) : rien n'est réécrit ici, seule la mise en page change.
const AP_PAYS = 'img/apropos-paysage.webp', AP_PAYS_M = 'img/apropos-paysage-m.webp';
function APropos({ sp }) {
  const S = jurCorps(sp.corps), sec = t => (S.find(x => x[0] === t) || [t, []])[1];
  const txt = x => Array.isArray(x) ? x.map(y => typeof y === 'string' ? y : '').join('') : typeof x === 'string' ? x : '';
  const hist = sec('L’histoire').filter(x => !txt(x).trim().startsWith('—')), p0 = typeof hist[0] === 'string' ? hist[0] : '', i = p0.indexOf('. ');
  const cit = i > 0 ? p0.slice(0, i + 1) : 'Je suis passionné de météo depuis tout petit.', debut = i > 0 ? p0.slice(i + 2) : hist[0];
  const milieu = hist.slice(1, -1), fin = hist.length > 1 ? hist[hist.length - 1] : null;
  const ed = sec('L’éditeur'), quoi = sec('Ce que fait Embellie'), pub = sec('Publicité et mesure d’audience');
  useEffect(() => { document.body.classList.add('ap-on'); return () => document.body.classList.remove('ap-on'); }, []);
  return html`<main class="ap">
    <header class="ap-hero">
      <picture><source media="(max-width: 700px)" srcset=${AP_PAYS_M}/><img src=${AP_PAYS} alt="" width="1920" height="1156" fetchpriority="high"/></picture>
      <div class="ap-hero-in">
        <h1>Qui fait Embellie</h1>
        <p class="ap-cit">${cit}</p>
        <p class="ap-sous">${sp.intro}</p>
      </div>
    </header>
    <section class="ap-recit" aria-label="L’histoire">
      <figure class="ap-por"><img src=${FONDATEUR_IMG} srcset=${`${FONDATEUR_IMG} 1x, ${FONDATEUR_IMG2} 2x`} alt="Raphaël Rezvanpour, fondateur d’Embellie" width="480" height="600" decoding="async"/>
        <figcaption><b>Raphaël Rezvanpour</b>fondateur d’Embellie, à Saint-Pierre-de-Chartreuse</figcaption></figure>
      <div class="ap-tx">
        <h2>L’histoire</h2>
        ${debut && html`<p class="ap-lead">${debut}</p>`}
        ${milieu.map(x => html`<p>${x}</p>`)}
        ${fin && html`<p class="ap-fin">${fin}</p>`}
        <p class="ap-sg"><span aria-hidden="true">Raphaël</span></p>
      </div>
    </section>
    <section class="ap-frise" aria-label="Les étapes jusqu’à Embellie"><ol>${HIST_ET.map(([q, d], k) => html`<li class=${k === HIST_ET.length - 1 ? 'ap-now' : ''}><span class="ap-pt" aria-hidden="true"></span><b>${q}</b><span>${d}</span></li>`)}</ol></section>
    <section class="ap-bref">
      <div class="ap-quoi"><h2>Ce que fait Embellie</h2>${quoi.map(x => html`<p>${x}</p>`)}</div>
      <aside class="ap-ed"><h2>L’éditeur</h2>${ed.map(x => html`<p>${x}</p>`)}<h3>Publicité et mesure d’audience</h3>${pub.map(x => html`<p>${x}</p>`)}</aside>
    </section>
    <section class="ap-ecr"><div class="ap-ecr-in"><h2>Nous écrire</h2>${sec('Nous écrire').map(x => html`<p>${x}</p>`)}<a class="ap-mail" href=${'mailto:' + CONTACT}>Écrire à Embellie</a></div></section>
    <nav class="ap-nav" aria-label="À propos d’Embellie et informations légales">${[...CONF, ...LEGAL].filter(x => x[0] !== 'a-propos').map(([id, x]) => html`<a href=${'#' + id}>${x}</a>`)}<span class="ap-maj">Dernière mise à jour : ${JUR_MAJ['a-propos']}</span></nav>
  </main>`;
}
function Legal({ k }) {
  useCk();
  const [lent, setLent] = useState(false); useEffect(() => { const t = setTimeout(() => setLent(true), 4000); return () => clearTimeout(t); }, [k]);
  const TOUT = [...CONF, ...LEGAL], [, t0] = TOUT.find(x => x[0] === k), conf = CONF.some(x => x[0] === k), sp = conf && SEOP && SEOP.pages ? SEOP.pages[k] : null, t = (sp && sp.h1) || t0;
  const corps = !conf ? JUR[k]().map(([st, p]) => html`<${JurS} t=${st} p=${p}/>`) : k === 'fiabilite' ? html`<${Fiab} intro=${sp && sp.intro}/>`
    : sp ? html`${sp.intro && html`<p class="jur-lead">${sp.intro}</p>`}${jurCorps(sp.corps).map(([st, p]) => k === 'a-propos' && st === 'L’histoire' ? html`<${JurHist} t=${st} p=${p}/>` : html`<${JurS} t=${st} p=${p}/>`)}`
    : html`<section class="jur-s"><p class="mu">${lent ? html`Cette page n’a pas pu être chargée. Pour nous écrire : ${MAIL}.` : 'Chargement…'}</p></section>`;
  if (k === 'a-propos' && sp && QS.get('ap') !== 'v2') return html`<${APropos} sp=${sp}/>`;
  return html`<main class="jur"><div class="jur-in"><nav class="jur-t" aria-label="À propos d’Embellie et informations légales">${TOUT.map(([id, x]) => html`<a href=${'#' + id} aria-current=${id === k ? 'page' : undefined}>${x}</a>`)}</nav>
    <h1>${t}</h1>${k === 'sources' && html`<p class="jur-cr">Prévisions Météo-France (Licence Ouverte Etalab 2.0), NOAA (domaine public) et CEPMMT/ECMWF (Source : ECMWF, CC BY 4.0, données modifiées). Contient des données Meteosat modifiées © EUMETSAT ${new Date().getFullYear()}.</p>`}
    ${corps}${k !== 'fiabilite' && html`<p class="jur-maj">Dernière mise à jour : ${JUR_MAJ[k] || '13 décembre 2026'}.</p>`}</div></main>`;
}
function App() {
  const [hash, setHash] = useState(ANCR()), [cid, setCid] = useState(() => mem('ville', 'paris')), [cho, setCho] = useState(CHO0), [acc, setAcc] = useState(ACC0), touche = useRef(false), [gm, setGm] = useState({}), [, bump] = useState(0), [t, setT] = useState(TNOW), [L, setL0] = useState(() => (c => LAY.some(l => l[0] === c) ? c : 'ciel')(mem('couche', 'ciel'))), setL = v => { keep('couche', v); setL0(v); }, [favs, setF] = useState(() => mem('suivies', [])), [mode, setMode] = useState(() => ({ neige: 'neige', tempete: 'tempete' })[QS.get('demo')] || 'pluie');   // accueil un jour de neige ou de tempête : ?demo=neige, ?demo=tempete (tests)
  useEffect(() => { const f = () => { setHash(ANCR()); if (NAVA.surPlace) NAVA.surPlace = false; else scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const mob = useMob(), mj = /^jour-(.+)-([0-6])$/.exec(hash), mjo = /^jours-(.+)$/.exec(hash), mv = /^ville-(.+)$/.exec(hash), c = V.find(v => v.id === (mj ? mj[1] : mjo ? mjo[1] : mv ? mv[1] : cid)) || V[0];
  useEffect(() => { setCid(c.id); if (!acc || mv || mj || mjo) keep('ville', c.id); }, [c.id, acc]);
  // adresse propre (/grenoble-38000…) et balises du référencement à jour : à chaque navigation, et quand l'index des adresses ou pages.json arrivent
  const [, bumpA] = useState(0); useEffect(() => { const f = () => bumpA(x => x + 1); addEventListener('emb-adresses', f); addEventListener('emb-page', f); return () => { removeEventListener('emb-adresses', f); removeEventListener('emb-page', f); }; }, []);
  useEffect(() => { if (NAVA.chemin && !NAVA.attente && (!hash || CHEM(hash))) posa(hash, true); TETE(hash, c); }, [hash, c.id, NAVA.index, NAVA.n, SEOP]);   // carte d'accueil affichée : aucune ville n'est encore la sienne, rien à retenir
  const choisir = () => { touche.current = true; setCho(true); setAcc(false); keep('choisie', true); }, vers = v => { setCid(v.id); keep('ville', v.id); if (/^ville-/.test(ANCR())) go('ville-' + v.id); };
  const setCity = (v, stay, dep) => { MESURE.ville('choisie', dep || 'autre', v); choisir(); setCid(v.id); keep('ville', v.id); if (!stay && mv) go('ville-' + v.id); }, setFavs = f => { setF(f); keep('suivies', f); };
  EMB.villeChoisie = (v, dep) => setCity(v, true, dep || 'noel');   // page Noël : même chemin qu'un lien « Autour de » (ville retenue, puis go) ; panache de l'ensemble (dep 'modeles') : la ville change, la page reste
  const pick = r => { if (r.st) go('montagne-' + r.k); else { MESURE.ville('choisie', r.dep || 'autre', r.v); choisir(); retiens(r.v); setMode('pluie'); setCid(r.v.id); keep('ville', r.v.id); go('ville-' + r.v.id); } };
  // données en direct (relevés, UV et air, pluie dans l'heure) : chargées sans bloquer, puis toutes les 5 min
  useEffect(() => { const f = p => (p || charge()).then(() => { VIVE = true; bump(x => x + 1); }); f(CH0); setTimeout(() => { if (!VIVE) { VIVE = true; bump(x => x + 1); } }, 1000);   /* relevés en retard (réseau lent) : prévision affichée après 1 s, recalée à leur arrivée */ indexC().then(() => bump(x => x + 1)).catch(() => {}); const iv = setInterval(f, 3e5); return () => clearInterval(iv); }, []);
  // à chaque visite, si le navigateur a déjà autorisé la position : la vraie position, sans rien demander ; la page s'affiche tout de suite (dernière ville, ou carte d'accueil) et bascule quand la position arrive
  // sinon, première visite seulement : ville devinée par l'adresse IP sur une box, carte d'accueil sur un réseau mobile (voir reseau) ; ensuite, toujours la dernière ville choisie
  useEffect(() => { let ipFait = false;
    // mesure : l'accueil s'ouvre sur la dernière ville retenue, ou sur la carte « Où veux-tu la météo ? » (réseau mobile ou GeoJS muet à la 1re visite)
    if (!URL0 && !ANCR()) { if (!ACC0) MESURE.ville('devinee', 'derniere', V.find(v => v.id === mem('ville', '')) || null); else if (mem('premiere', '') === 'carte') MESURE.ville('aucune', ''); }
    const ip = () => { if (ipFait || CHO0 || URL0 || mem('premiere', '')) return; ipFait = true;
      const fin = v => { keep('premiere', v ? 'ville' : 'carte'); keep('devinee', true); if (touche.current) return; if (v) { retiens(v); setCid(v.id); keep('ville', v.id); MESURE.ville('devinee', 'ip', v); } else MESURE.ville('aucune', ''); setAcc(!v); };
      if (typeCo() === 'mob') return fin(null);
      villeIP().then(fin); };
    if (URL0 || !navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return ip();
    const t0 = setTimeout(ip, 12000);   // position trop lente : la carte d'accueil ou la dernière ville restent, la position pourra encore arriver
    navigator.permissions.query({ name: 'geolocation' }).then(st => { if (st.state !== 'granted') { clearTimeout(t0); return ip(); }
      navigator.geolocation.getCurrentPosition(p => indexC().then(() => { const o = proche(p.coords.latitude, p.coords.longitude, 0, 30); if (!o) throw 0; return commune(o); }).then(v => { clearTimeout(t0); if (touche.current) return; retiens(v); vers(v); choisir(); keep('premiere', 'ville'); keep('devinee', true); MESURE.ville('devinee', 'position', v); }).catch(() => { clearTimeout(t0); ip(); }),
        () => { clearTimeout(t0); ip(); }, { timeout: 10000, maximumAge: 6e5 }); }, () => { clearTimeout(t0); ip(); });
    return () => clearTimeout(t0); }, []);
  const ou = () => acc && !base ? 'ci-dessous' : 'en haut';
  const loc = () => { if (!navigator.geolocation) return setGm({ msg: `Ton navigateur ne donne pas la position. Cherche ta ville ${ou()}.` }); setGm({ busy: true });
    navigator.geolocation.getCurrentPosition(p => indexC().then(() => { const o = proche(p.coords.latitude, p.coords.longitude, 0, 30); if (!o) throw 0; return commune(o); }).then(v => { MESURE.ville('choisie', 'position', v); retiens(v); choisir(); vers(v); setGm({}); }).catch(() => setGm({ msg: `Aucune commune française trouvée près de toi. Cherche ta ville ${ou()}.` })),
      e => setGm({ msg: e && e.gpsOff ? `La localisation de ton téléphone est désactivée : active-la, puis touche à nouveau le bouton. Ou cherche ta ville ${ou()}.`
        : e && e.code === 1 ? `Position refusée. Cherche ta ville ${ou()}.`
        : `Position introuvable : vérifie que la localisation (GPS) de ton téléphone est activée, puis réessaie. Ou cherche ta ville ${ou()}.` }), { timeout: 12000, maximumAge: 6e5 }); };
  const geo = { aff: !cho && !URL0, loc, ...gm };
  const mst = /^montagne-(.+)$/.exec(hash), base = mj ? 'jour' : mst ? 'montagne' : ['carte', 'montagne', 'tempete', 'alertes', 'oceans', 'banquise', ...LEGAL_IDS].includes(hash) ? hash : '', PR = { c, setCity, t, setT, L, setL, favs, setFavs, geo };
  const vh = acc ? '' : 'ville-' + c.id, page = acc && !hash ? html`<${Accueil} pick=${pick} geo=${geo} mob=${mob} t=${t} setT=${setT} setL=${setL}/>` : mjo ? html`<${Jours10} c=${c}/>` : base === 'jour' ? html`<${Jour} c=${c} i=${+mj[2]}/>` : base === 'carte' ? html`<${CartePage} ...${PR}/>` : mst ? html`<${MontStation} id=${mst[1]}/>` : base === 'montagne' || (!base && mode === 'neige') ? (pageJS('montagne') === 'ch' ? html`<${PageAtt}/>` : pageExt('montagne') ? html`<${pageExt('montagne')} key="montagne"/>` : html`<${MontAccueil} c=${c}/>`) : base === 'tempete' ? html`<${TempeteJour}/><${Tempete} key="r"/>` : !base && mode === 'tempete' ? html`<${Tempete} key="j" jourJ=${true}/>` : base === 'alertes' ? html`<${Alertes} ...${PR}/>` : LEGAL_IDS.includes(base) ? html`<${Legal} k=${base}/>` : /^marees-[a-z0-9-]+$/.test(hash) && pageJS('marees') === 'ch' ? html`<${PageAtt}/>` : /^marees-[a-z0-9-]+$/.test(hash) && pageExt('marees') ? html`<${pageExt('marees')} key="marees" port=${hash.slice(7)}/>` : hash === 'marees' && pageExt('marees') ? html`<${pageExt('marees')} key="marees"/>` : pageJS(hash) === 'ch' ? html`<${PageAtt}/>` : pageExt(hash) ? html`<${pageExt(hash)} key=${hash}/>` : mob ? html`<${VilleM} ...${PR}/>` : html`<${VilleD} ...${PR}/>`;
  const TP = tempeteEnCours(), PCT = usePresChezToi(cho || !acc ? c : null);
  const PN = usePromoNoel({ c, ville: !acc || !!mv || !!mj || !!mjo, hash });
  return html`${PN && html`<${NoelBandeau} P=${PN}/>`}${TP && !base && !SUIVI_DE(hash) && hash !== 'modeles' && html`<a class="tp-bd" href="#tempete"><i aria-hidden="true"/><span><b>${TP.vg ? 'Vigilance orange vent en cours' : 'Coup de vent attendu'}</b> ${TP.r >= 100 ? `rafales jusqu’à ${Math.round(TP.r)}${NB}km/h prévues d’ici 48${NB}h` : 'suis la tempête heure par heure'}</span><em>Voir la tempête ›</em></a>`}<header class="top"><a class="logo" href=${'#' + vh} aria-label="Embellie, accueil"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26"><path d="M1 13a12 12 0 0 1 24 0z" fill="#F5A400"/><path d="M1 15.500h24M4 19.500h18M9 23.500h8" stroke="#0B5CF0" stroke-width="2.400"/></svg><span class="lgt">embellie</span></a><${NavD} c=${c} vh=${vh} base=${base} hash=${hash} pres=${PCT}/><nav class="nav navm" aria-label="Rubriques">${navOnglets().map(n => n[0] === 'suivis' ? html`<a href="#" role="button" aria-haspopup="dialog" aria-current=${SUIVI_DE(hash) && hash !== 'alertes' ? 'page' : undefined} onClick=${e => { e.preventDefault(); window.dispatchEvent(new CustomEvent('emb-menu', { detail: 'suivis' })); }}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d=${n[2]}/></svg>${(TP || PCT.length > 0) && html`<i class="nav-pt" aria-label=${TP ? 'tempête en cours' : 'à signaler près de chez toi'}/>`}${n[1]}</a>` : html`<a href=${'#' + (n[0] || vh)} aria-current=${(n[0] ? (n[0] === 'modeles' ? hash === 'modeles' : base === n[0]) : (!base || base === 'jour') && !SUIVI_DE(hash) && hash !== 'modeles') ? 'page' : undefined}><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d=${n[2]}/></svg>${n[1]}</a>`)}</nav><${NavAl} base=${base}/><${Find} pick=${pick}/><${MenuM} c=${c} pres=${PCT}/></header>${page}
  ${base !== 'carte' && hash !== 'modeles' && html`<${Pied} c=${c} vh=${vh}/>`}<${Cookies}/><${Avis}/><${Nouveautes} acc=${acc} hash=${hash}/>`;
}
const app = document.getElementById('app');
// démarrage ; prévisions indisponibles (fichier vide, réseau…) : message clair et nouvel essai automatique, sans recharger la page
const demarre = (n, frais) => { if (V0 < 0) V0 = V.length; return Promise.all(['previsions', 'vigilance'].map(f => (f === 'previsions' && (frais || majRecente()) ? fetch(`d/${f}.json?r=` + Date.now(), { cache: frais ? 'no-store' : 'no-cache' }) : preF(`d/${f}.json`, { cache: 'no-cache' })).then(r => r.json()).catch(e => { if (f === 'previsions') throw Object.assign(new Error('prévisions indisponibles : ' + e), { prev: 1 }); return null; }))).then(([d, vg]) => { VIGI = vg; prepare(d); VQ = '?v=' + (d.collecte || d.fait || d.run).replace(/\W/g, '');   /* version du calcul (heure de collecte, propre à chaque publication) sur tous les fichiers qui en dépendent (départements, cartes, flux) : un en-tête neuf va chercher des adresses neuves (jamais un fichier périmé d'un cache), un en-tête ancien garde ses fichiers en cache ; sur embelliemeteo.com aussi (fichiers servis par GitHub Pages, via <base>) */ MOTEUR.init(d.heures, VQ); document.documentElement.style.setProperty('--n', N);
  const o = DEJA(), ids = [mem('ville', ''), ...mem('suivies', []), (/ville-((?:[cp]\d|c[A-Z]{2})\w+)|jour-((?:[cp]\d|c[A-Z]{2})\w+)-/.exec('#' + ANCR()) || []).slice(1).find(Boolean)].filter(x => x && IDL.test(x));
  return Promise.all(ids.map(id => (o[id] ? Promise.resolve(o[id]) : cherche(id)).then(c => c && commune(c)).catch(e => { if (e && e.maj && (RELANCE < 2 || majPossible())) throw e; console.warn(e); }))); })
  // accueil et pages ville : relevés, satellite… (demandés par index.html) attendus 1 s au plus avant le premier affichage ; s'ils sont là, titre, température et ciel s'affichent d'emblée, sans squelette ni décalage
  .then(() => { const a = ANCR(); CH0 = charge().then(() => { VIVE = true; }); return !a || /^(ville|jour|jours)-/.test(a) ? Promise.race([CH0, new Promise(r => setTimeout(r, 1000))]) : 0; })
  .then(() => { DEM = false; app.textContent = ''; render(html`<${App}/>`, app); if (NAVA.attente) resout().then(() => { NAVA.attente = false; dispatchEvent(new Event('emb-adresses')); }); const ne = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ne > 36e5) location.reload(); }); }).catch(e => { if (e && e.maj) {   /* fichier d'un autre calcul que l'en-tête : on recommence sans bruit avec un en-tête frais (2 fois), puis, en dernier recours, message et rechargement */
    if (RELANCE < 2) { RELANCE++; V.length = V0; for (const k in CS) delete CS[k]; return demarre(n, true); }
    if (recharge()) { if (window.chKo && document.getElementById('ch')) chKo('Les prévisions sont en cours de mise à jour, un instant…'); return; } }
  console.error(e); const re = e && e.prev && n < 12; if (window.chKo && document.getElementById('ch')) chKo(re ? 'Les prévisions arrivent, nouvel essai dans un instant…' : undefined); else app.innerHTML = '<p style="padding:24px 5vw">Les prévisions ne se chargent pas. Recharge la page dans un instant.</p>';
  if (re) setTimeout(() => { document.documentElement.classList.remove('ch-ko'); demarre(n + 1); }, Math.min(30000, 5000 * (n + 1))); }); };
demarre(0);
}

/* carte : flocons et scintillement en mouvement continu, seulement sur ordinateur et quand la carte est à l'écran (économie de batterie sur téléphone : ils bougent pendant la lecture) */
(() => { const fin = matchMedia('(hover: hover) and (pointer: fine)').matches; if (!fin || !('IntersectionObserver' in window)) return; const vus = new Set();
  const io = new IntersectionObserver(e => { e.forEach(x => x.isIntersecting ? vus.add(x.target) : vus.delete(x.target)); window.ANIM = vus.size > 0 && !document.hidden; });
  document.addEventListener('visibilitychange', () => { window.ANIM = vus.size > 0 && !document.hidden; });
  setInterval(() => document.querySelectorAll('.mapa').forEach(m => { if (!m._io) { m._io = 1; io.observe(m); } }), 1500); })();
