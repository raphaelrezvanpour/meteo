// Essai des règles d'apparition de « Ton avis » (bloc AVIS de site/app.js), branché sur le vrai traceur SUIVI : horloge et navigateur remplacés par des bouchons.
// Lancer : node outils/avis_test.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');
const bloc = (a, b) => { const i0 = src.indexOf(a), i1 = src.indexOf(b); if (i0 < 0 || i1 < 0) throw new Error('bloc introuvable dans app.js : ' + a); return src.slice(i0, i1); };
const code = bloc('/* ---------- SUIVI:debut', '/* SUIVI:fin */').replace(/const SUIVI = [^\n]*\n/, '') + bloc('/* ---------- AVIS:debut', '/* AVIS:fin */').replace(/const AVIS = [^\n]*\n/, '');
const { SUIVI_FAB, AVIS_FAB } = new Function(code + '\nreturn { SUIVI_FAB, AVIS_FAB };')();

let ok = 0, ko = 0; const eq = (v, att, txt) => { const a = JSON.stringify(v), b = JSON.stringify(att); if (a === b) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${a} au lieu de ${b}`); } };
const UA = { mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  gbot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', pw: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36' };

// un appareil = un stockage local partagé entre les chargements ; un chargement = traceur + moteur de l'avis sur la même fenêtre simulée
const appareil = () => ({ ls: new Map(), t: 0 });
function charge(ap, { url = 'https://embelliemeteo.com/', ua = UA.mobile, webdriver = false, bloque = () => false, cache = () => false, sansTraceur = false, defile } = {}) {
  const u = new URL(url), H = {}, DH = {}, inter = [], minut = [], on = (o, k, f) => { (o[k] = o[k] || []).push(f); };
  const W = {
    document: { visibilityState: 'visible', referrer: '', title: 'Embellie', addEventListener: (k, f) => on(DH, k, f) },
    navigator: { userAgent: ua, languages: ['fr-FR'], maxTouchPoints: 5, webdriver, sendBeacon: () => true },
    location: { search: u.search, hostname: u.hostname, origin: u.origin, pathname: u.pathname, hash: u.hash },
    localStorage: { getItem: k => (ap.ls.has(k) ? ap.ls.get(k) : null), setItem: (k, v) => ap.ls.set(k, String(v)), removeItem: k => ap.ls.delete(k) },
    screen: { width: 390, height: 844 }, crypto: require('crypto').webcrypto, fetch: () => Promise.resolve({}),
    setInterval: f => { inter.push(f); return inter.length; }, setTimeout: (f, ms) => { minut.push([ap.t + ms, f]); return 0; },
    addEventListener: (k, f) => on(H, k, f) };
  const now = () => ap.t;
  const S = sansTraceur ? { etat: 'off' } : SUIVI_FAB(W, { now });
  const A = AVIS_FAB(W, { now, suivi: S, bloque, cache, ...(defile ? { defile } : {}) });
  // avance de s secondes ; gestes : un toucher toutes les « gestes » secondes (0 : aucun)
  const avance = (s, gestes = 5) => { for (let k = 0; k < s; k++) { ap.t += 1000; if (gestes && k % gestes === 0) (H.pointerdown || []).forEach(f => f({}));
    for (const m of minut.splice(0)) { if (m[0] <= ap.t) m[1](); else minut.push(m); } inter.forEach(f => f()); } };
  const cache_ = () => { W.document.visibilityState = 'hidden'; (DH.visibilitychange || []).forEach(f => f()); };
  const montre = () => { W.document.visibilityState = 'visible'; (DH.visibilitychange || []).forEach(f => f()); };
  const quitte = () => (H.pagehide || []).forEach(f => f({}));
  // première seconde où la bulle se montre (ou null), en s'arrêtant à max secondes
  const attend = (max, gestes = 5) => { for (let s = 1; s <= max; s++) { avance(1, gestes); if (A.montre()) return s; } return null; };
  return { S, A, W, avance, attend, cache: cache_, montre, quitte, page: ch => { S.page && S.page(ch); A.page(); } };
}
const lu = ap => JSON.parse(ap.ls.get('embellie-avis') || 'null');

// 0. (19/12) pas de bulle tant que la page n'a pas défilé d'un écran ; elle vient dès que c'est fait (après 40 s actives) ; une 2e page suffit aussi
{ const ap = appareil(); let bas = false; const n = charge(ap, { defile: () => bas });
  eq(n.attend(90), null, 'pas défilé : rien même après 90 s'); bas = true; eq(n.attend(3), 1, 'défilé : bulle tout de suite'); }
{ const ap = appareil(); let bas = true; const n = charge(ap, { defile: () => bas }); n.avance(5); bas = false;
  eq(n.attend(45), 35, 'défilé puis remonté : compte quand même (bulle à 40 s)'); }
{ const ap = appareil(); const n = charge(ap, { defile: () => false }); n.avance(15); n.page('ville'); eq(n.attend(3), 1, '2e page sans défiler : bulle'); }

// 1. visiteur ordinaire (téléphone) : 40 s d'utilisation active, jamais avant
{ const ap = appareil(), n = charge(ap);
  eq(n.S.etat, 'on', 'traceur actif'); eq(n.A.etat(), 'attente', 'bulle en attente au départ');
  eq(n.attend(39), null, 'rien pendant les 39 premières secondes');
  eq(n.attend(5), 1, 'bulle à 40 s d’utilisation active');
  eq(n.A.etat(), 'bulle', 'état bulle'); eq(lu(ap).n, 1, 'une visite comptée'); }

// 2. onglet caché : le temps ne compte pas (temps actif du traceur)
{ const ap = appareil(), n = charge(ap);
  n.avance(20); n.cache(); n.avance(120, 0); n.montre();
  eq(n.A.montre(), false, 'onglet caché : pas de bulle'); eq(Math.round(n.A._actif() / 1000), 20, 'temps actif du traceur réutilisé (20 s)');
  eq(n.attend(25), 20, 'bulle après 20 s de plus'); }

// 3. sans geste depuis plus d'une minute : le temps ne compte plus
{ const ap = appareil(), n = charge(ap);
  n.avance(30); n.avance(90, 0);   // 30 s actives puis 90 s sans toucher (les 60 premières comptent encore comme actives)
  eq(n.A.montre(), true, 'geste dans la minute : actif (comme le traceur)');
  const ap2 = appareil(), m = charge(ap2); m.avance(5); m.avance(70, 0);   // dernier geste à 1 s
  eq(Math.round(m.A._actif() / 1000), 60, 'sans geste : le temps cesse de compter une minute après le dernier geste'); }

// 4. 2e page vue : dès 10 s, jamais avant
{ const ap = appareil(), n = charge(ap);
  n.avance(3); n.page('/carte'); eq(n.A.montre(), false, '2e page à 3 s : pas encore (10 premières secondes)');
  eq(n.attend(10), 7, '2e page : bulle à 10 s'); }

// 5. page d'arrivée d'une pub : jamais ; à une autre page de la visite, si
for (const url of ['https://embelliemeteo.com/carte?utm_source=facebook&utm_medium=paid&utm_campaign=noel', 'https://embelliemeteo.com/grenoble-38000?fbclid=IwAR0abc']) {
  const ap = appareil(), n = charge(ap, { url });
  eq(n.attend(300), null, 'pub (' + url.split('?')[1].slice(0, 10) + ') : jamais sur la page d’arrivée');
  n.page('/'); eq(n.attend(2), 1, 'pub : bulle à la page suivante'); }

// 6. bandeau cookies ou feuille de détail ouverts : on attend ; frise de la carte dans le bas de l'écran (téléphone) : la bulle s'efface
{ const ap = appareil(); let bl = true, ca = false; const n = charge(ap, { bloque: () => bl, cache: () => ca });
  eq(n.attend(80), null, 'bandeau cookies ouvert : pas de bulle'); eq(lu(ap), null, 'aucune visite comptée tant que bloquée');
  bl = false; eq(n.attend(2), 1, 'bandeau fermé : la bulle vient');
  ca = true; n.A.maj(); eq(n.A.montre(), false, 'frise dans le bas : la bulle s’efface');
  ca = false; n.A.maj(); eq(n.A.montre(), true, 'frise partie : la bulle revient');
  bl = true; n.avance(1); eq(n.A.montre(), false, 'feuille de détail ouverte : la bulle s’efface'); bl = false; n.avance(1); eq(n.A.montre(), true, 'feuille fermée : la bulle revient'); }

// 7. la croix ferme pour de bon (même après rechargement) ; le lien du pied de page ouvre toujours le panneau
{ const ap = appareil(), n = charge(ap); n.attend(45); n.A.ferme();
  eq(n.A.montre(), false, 'croix : bulle fermée'); eq(lu(ap).fin, 'croix', 'croix gardée');
  ap.t += 2 * 36e5; const m = charge(ap); m.page('/'); eq(m.attend(120), null, 'croix : plus jamais, même à une autre visite');
  m.A.ouvre('pied'); eq(m.A.etat(), 'ouvert', 'lien du pied : panneau ouvert même après la croix'); m.A.envoye(); eq(lu(ap).fin, 'envoi', 'envoi depuis le pied gardé'); }

// 8. envoi : fermé pour de bon
{ const ap = appareil(), n = charge(ap); n.attend(45); n.A.ouvre('bulle'); eq(n.A.montre(), false, 'panneau ouvert : bulle cachée'); eq(n.A.etat(), 'ouvert', 'état ouvert');
  n.A.envoye(); eq(lu(ap).fin, 'envoi', 'envoi gardé'); ap.t += 36e5; eq(charge(ap).attend(120), null, 'après l’envoi : plus jamais'); }

// 9. trois visites sans clic : fermée pour de bon ; un rechargement dans la même visite ne compte pas deux fois
{ const ap = appareil();
  for (let v = 1; v <= 3; v++) { const n = charge(ap); eq(n.attend(45), 40, `visite ${v} : bulle`); eq(lu(ap).n, v, `visite ${v} comptée`);
    if (v === 2) { n.quitte(); ap.t += 6e4; const r = charge(ap); eq(r.attend(45), 40, 'rechargement, même visite : bulle'); eq(lu(ap).n, 2, 'rechargement : pas compté deux fois'); r.quitte(); }
    else n.quitte(); ap.t += 31 * 6e4; }
  const n4 = charge(ap); eq(n4.attend(120), null, '4e visite sans clic : plus de bulle'); eq(lu(ap).fin, 'ignoree', 'ignorée trois fois : fermée pour de bon'); }

// 10. avec un clic sur « Donner mon avis » (panneau quitté sans fermer ni envoyer), la règle des trois visites ne s'applique plus
{ const ap = appareil();
  for (let v = 1; v <= 4; v++) { const n = charge(ap); eq(n.attend(45), 40, `clic, visite ${v} : bulle`); if (v === 1) n.A.ouvre('bulle'); n.quitte(); ap.t += 31 * 6e4; } }

// 11. robots : jamais
for (const [nom, o] of [['Googlebot', { ua: UA.gbot }], ['navigateur piloté (webdriver)', { ua: UA.pc, webdriver: true }], ['HeadlessChrome', { ua: UA.pw }]]) {
  const ap = appareil(), n = charge(ap, o); n.page('/carte'); eq(n.attend(120), null, nom + ' : jamais'); }

// 12. Raph (?moi=1) : jamais, y compris aux chargements suivants ; ?moi=0 annule
{ const ap = appareil(), n = charge(ap, { url: 'https://embelliemeteo.com/?moi=1' }); n.page('/carte'); eq(n.attend(120), null, '?moi=1 : jamais');
  ap.t += 36e5; const m = charge(ap); m.page('/'); eq(m.attend(120), null, 'appareil de Raph : jamais ensuite');
  ap.t += 36e5; const z = charge(ap, { url: 'https://embelliemeteo.com/?moi=0' }); eq(z.attend(45), 40, '?moi=0 : la bulle revient'); }

// 13. ailleurs qu'embelliemeteo.com (GitHub Pages, copie locale) : jamais
for (const url of ['https://raphaelrezvanpour.github.io/meteo/', 'http://127.0.0.1:8794/index.html']) {
  const ap = appareil(), n = charge(ap, { url }); n.page('/carte'); eq(n.attend(120), null, 'jamais sur ' + new URL(url).hostname); }
{ const ap = appareil(), n = charge(ap, { url: 'https://www.embelliemeteo.com/' }); eq(n.attend(45), 40, 'www.embelliemeteo.com : oui'); }

// 14. traceur refusé (?suivi=non) : même règle, comptée ici ; visites à 30 min sans voir la bulle
{ const ap = appareil(), n = charge(ap, { url: 'https://embelliemeteo.com/?suivi=non' });
  eq(n.S.etat, 'refus', 'traceur refusé');
  n.avance(10); n.cache(); n.avance(200, 0); n.montre(); eq(n.A.montre(), false, 'refus : onglet caché, pas de bulle');
  eq(n.attend(45), 30, 'refus : bulle à 40 s actives (temps compté ici)'); eq(lu(ap).n, 1, 'refus : visite comptée');
  n.quitte(); ap.t += 10 * 6e4; charge(ap).attend(45); eq(lu(ap).n, 1, 'refus : 10 min plus tard, même visite');
  ap.t += 31 * 6e4; charge(ap).attend(45); eq(lu(ap).n, 2, 'refus : 31 min plus tard, nouvelle visite'); }

console.log(`${ok} essais réussis, ${ko} en échec`); process.exit(ko ? 1 : 0);
