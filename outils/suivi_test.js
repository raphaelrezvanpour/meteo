// Essai du traceur de la mesure d'audience d'Embellie (bloc SUIVI de site/app.js) : parcours simulés, horloge et navigateur remplacés par des bouchons.
// Lancer : node outils/suivi_test.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'app.js'), 'utf8');
const i0 = src.indexOf('/* ---------- SUIVI:debut'), i1 = src.indexOf('/* SUIVI:fin */');
if (i0 < 0 || i1 < 0) throw new Error('bloc SUIVI introuvable dans app.js');
const FAB = new Function(src.slice(i0, i1).replace(/const SUIVI = [^\n]*\n/, '') + '\nreturn SUIVI_FAB;')();

let ok = 0, ko = 0; const eq = (v, att, txt) => { const a = JSON.stringify(v), b = JSON.stringify(att); if (a === b) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${a} au lieu de ${b}`); } };
const vrai = (v, txt) => eq(!!v, true, txt);

const UA = { mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  meta: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  gbot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' };

// navigateur simulé : un stockage local partagé entre « chargements » (même appareil), horloge manuelle, envois capturés
const appareil = () => ({ ls: new Map() });
function charge(ap, { url = 'https://embelliemeteo.com/', ref = '', ua = UA.mobile, ecran = [390, 844], touch = 5, t = 0, webdriver = false, arrivee = null } = {}) {
  const u = new URL(url), H = {}, DH = {}, envois = [], minut = [];
  const on = (o, k, f) => { (o[k] = o[k] || []).push(f); };
  const st = { t, vis: 'visible', inter: null };
  const W = {
    document: { visibilityState: 'visible', referrer: ref, title: 'Embellie', addEventListener: (k, f) => on(DH, k, f) },
    navigator: { userAgent: ua, languages: ['fr-FR'], maxTouchPoints: touch, webdriver, sendBeacon: (u2, b) => { envois.push({ u: u2, b, beacon: true }); return true; } },
    location: { search: u.search, hostname: u.hostname, origin: u.origin, pathname: u.pathname, hash: u.hash },
    localStorage: { getItem: k => (ap.ls.has(k) ? ap.ls.get(k) : null), setItem: (k, v) => ap.ls.set(k, String(v)), removeItem: k => ap.ls.delete(k) },
    screen: { width: ecran[0], height: ecran[1] }, crypto: require('crypto').webcrypto,
    fetch: (u2, o) => { envois.push({ u: u2, b: o.body, beacon: false }); return Promise.resolve({}); },
    setInterval: f => { st.inter = f; return 1; }, setTimeout: (f, ms) => { minut.push([st.t + ms, f]); return 2; },
    addEventListener: (k, f) => on(H, k, f) };
  const S = FAB(W, { now: () => st.t, arrivee: arrivee && (() => arrivee(W.location)) });
  const avance = (s, gestes = 0) => { for (let k = 0; k < s; k++) { st.t += 1000; if (gestes && k % gestes === 0) (H.pointerdown || []).forEach(f => f({}));
      for (const m of minut.splice(0)) { if (m[0] <= st.t) m[1](); else minut.push(m); } if (st.inter) st.inter(); } };
  const cache = () => { W.document.visibilityState = 'hidden'; (DH.visibilitychange || []).forEach(f => f()); };
  const montre = () => { W.document.visibilityState = 'visible'; (DH.visibilitychange || []).forEach(f => f()); };
  const ferme = () => (H.pagehide || []).forEach(f => f({}));
  const revient = () => (H.pageshow || []).forEach(f => f({ persisted: true }));
  const ville = d => (H['emb-ville'] || []).forEach(f => f({ detail: d }));
  const lus = async () => Promise.all(envois.map(async e => JSON.parse(typeof e.b === 'string' ? e.b : await e.b.text())));
  return { S, W, st, avance, cache, montre, ferme, revient, ville, envois, lus };
}
const pages = L => { const m = new Map(); for (const c of L) for (const p of c.pg || []) m.set(p.i, Object.assign(m.get(p.i) || {}, p)); return [...m.values()].sort((a, b) => a.i - b.i); };
const evs = L => L.flatMap(c => c.ev || []);

(async () => {
  // 1. arrivée par une pub Meta sur la carte (téléphone), parcours de 4 pages, alerte créée, onglet caché à la fin
  const A = appareil();
  const n1 = charge(A, { url: 'https://embelliemeteo.com/carte?utm_source=facebook&utm_medium=paid&utm_campaign=Neige%20d%C3%A9c&utm_content=carte-neige-v2&fbclid=abc' });
  eq(n1.S.etat, 'on', 'traceur actif sur embelliemeteo.com');
  n1.S.titre('Carte météo en direct | Embellie');
  n1.avance(3); eq(n1.envois.length, 1, 'premier envoi après 3 s');
  n1.S.act('carte_ouverte', { couche: 'neige', depuis: 'arrivee', email: 'x@y.fr' }); n1.S.act('animation', { quoi: 'carte' }); n1.S.act('animation', { quoi: 'carte' });
  n1.S.act('page_inconnue', { a: 1 });
  n1.avance(122, 10);   // 125 s sur la carte, en touchant l'écran toutes les 10 s
  n1.ville({ type: 'devinee', mode: 'ip', ville: 'Villeurbanne' });
  n1.S.page('/'); n1.S.titre('Embellie : la météo du jour');
  n1.avance(32, 10); n1.S.act('recherche_lieu', { lieu: 'Lyon', type: 'commune', zone: 'haut' }); n1.ville({ type: 'choisie', mode: 'recherche', ville: 'Lyon' });
  n1.S.page('/lyon-69000'); n1.S.titre('Météo Lyon | Embellie');
  n1.avance(120);   // 2 min sans toucher : 60 s actives seulement
  n1.S.page('/alertes'); n1.avance(20, 5); n1.S.act('alerte_creee', { type: 'notification', page: 'alertes' });
  n1.avance(10, 5); n1.cache(); n1.avance(600); n1.montre(); n1.avance(5, 1); n1.cache();
  const L1 = await n1.lus(), P1 = pages(L1), E1 = evs(L1), der = L1[L1.length - 1];
  if (process.env.SUIVI_DUMP) fs.writeFileSync(process.env.SUIVI_DUMP, JSON.stringify(L1));   // envois réels, rejoués contre /api/suivi par les essais du dépôt embellie
  eq(P1.map(p => p.ch), ['/carte', '/', '/lyon-69000', '/alertes'], 'parcours page par page');
  eq(P1.map(p => p.ti), ['Carte météo en direct | Embellie', 'Embellie : la météo du jour', 'Météo Lyon | Embellie', ''], 'titres');
  eq(P1.map(p => [p.a, p.v]), [[125, 125], [32, 32], [60, 120], [35, 35]], 'temps actif / visible par page (onglet caché non compté)');
  eq(P1[1].ac, 'ip|Villeurbanne', 'accueil : ville devinée par IP notée sur la page');
  eq(der.m, { ap: 'mobile', ew: 390, eh: 844, pr: 'meta', us: 'facebook', um: 'paid', uc: 'Neige déc', ua: 'carte-neige-v2', ut: '', rf: '' }, 'appareil, écran et provenance Meta (campagne, pub)');
  eq([der.nv, der.n, der.tot.p, der.tot.al], [1, 1, 4, 1], 'nouveau visiteur, 1re visite, 4 pages, 1 alerte');
  eq([der.va, der.vc], ['ip|Villeurbanne', 'recherche|Lyon'], 'ville de l’accueil : devinée puis choisie');
  eq(E1.map(e => [e.i, e.n]), [[0, 'carte_ouverte'], [0, 'animation'], [0, 'animation'], [0, 'ville_devinee'], [1, 'recherche_lieu'], [1, 'ville_choisie'], [3, 'alerte_creee']], 'actions rattachées à leur page');
  eq(E1[0].x, { couche: 'neige', depuis: 'arrivee' }, 'paramètres filtrés (jamais d’email)');
  vrai(n1.envois.some(e => e.beacon), 'sendBeacon quand la page est cachée');
  eq(L1.map(c => c.prem || 0).join(''), '1' + '0'.repeat(L1.length - 1), 'premier envoi de la visite marqué une seule fois');
  vrai(L1.every(c => c.vid === L1[0].vid && c.sid === L1[0].sid), 'même visiteur, même visite');
  vrai(/^[a-z0-9]{12,20}$/.test(L1[0].vid) && L1[0].vid !== L1[0].sid, 'identifiants aléatoires');
  vrai(!JSON.stringify(L1).includes('abc'), 'fbclid jamais envoyé');
  vrai(![...A.ls.keys()].some(k => /cookie/.test(k)), 'aucun cookie');

  // 2. rechargement 5 min plus tard : même visite, les pages continuent
  const n2 = charge(A, { url: 'https://embelliemeteo.com/lyon-69000', t: n1.st.t + 5 * 6e4, ref: 'https://embelliemeteo.com/' }); n2.avance(4); n2.cache();
  const L2 = await n2.lus(); eq([L2[0].sid, pages(L2)[0].i, L2[0].m.pr], [L1[0].sid, 4, 'meta'], 'rechargement : même visite, page n° 5, provenance d’arrivée gardée');
  // 3. retour le lendemain : même visiteur, nouvelle visite, « revenu », direct
  const n3 = charge(A, { url: 'https://embelliemeteo.com/', t: n1.st.t + 864e5 }); n3.avance(4);
  const L3 = await n3.lus(); eq([L3[0].vid === L1[0].vid, L3[0].sid !== L1[0].sid, L3[0].nv, L3[0].n, L3[0].m.pr], [true, true, 0, 2, 'direct'], 'retour : revenu, 2e visite, direct');
  // 3b. identifiant de plus de 13 mois : renouvelé (nouveau visiteur)
  const n3b = charge(A, { url: 'https://embelliemeteo.com/', t: 400 * 864e5 }); n3b.avance(4);
  const L3b = await n3b.lus(); eq([L3b[0].vid !== L1[0].vid, L3b[0].nv, L3b[0].n], [true, 1, 1], 'identifiant renouvelé après 13 mois');
  // 3c. onglet laissé ouvert 40 min puis réutilisé : nouvelle visite
  const n3c = charge(appareil(), { url: 'https://embelliemeteo.com/' }); n3c.avance(5, 1); n3c.cache(); n3c.st.t += 40 * 6e4; n3c.montre(); n3c.S.page('/carte'); n3c.avance(4); n3c.cache();
  const L3c = await n3c.lus(); eq(new Set(L3c.map(c => c.sid)).size, 2, 'onglet repris après 40 min : nouvelle visite');

  // 3d. même page deux fois (navigateur intégré de Facebook/Instagram) : une seule page, son temps continue
  const d1 = charge(appareil(), { url: 'https://embelliemeteo.com/?utm_source=facebook&fbclid=x' }); d1.avance(5, 1); d1.S.page('/'); d1.avance(5, 1); d1.cache();
  const Ld1 = await d1.lus(); eq([pages(Ld1).map(p => [p.ch, p.a]), Ld1[Ld1.length - 1].tot.p], [[['/', 10]], 1], 'même chemin deux fois : une seule page');
  // rechargement de la même page dans la même visite (même sid) : la page continue, pas de page en plus
  const Ar = appareil(), r0 = charge(Ar, { url: 'https://embelliemeteo.com/?utm_source=facebook' }); r0.avance(5, 1); r0.ferme();
  const r1b = charge(Ar, { url: 'https://embelliemeteo.com/', t: r0.st.t + 38e3 }); r1b.avance(4, 1); r1b.cache();
  const Lr0 = await r0.lus(), Lr1 = await r1b.lus(), Pr = pages([...Lr0, ...Lr1]), dr = Lr1[Lr1.length - 1];
  eq([dr.sid === Lr0[0].sid, Pr.map(p => [p.i, p.ch, p.a]), dr.tot.p, dr.tot.a], [true, [[0, '/', 9]], 1, 9], 'rechargement, même sid : même page, temps cumulé');
  // rechargement après un onglet caché sans pagehide (navigateur intégré tué puis relancé) : la page continue aussi
  const Ak = appareil(), k0 = charge(Ak, {}); k0.avance(3, 1); k0.cache(); const k1 = charge(Ak, { t: k0.st.t + 6e4 }); k1.avance(3, 1); k1.cache();
  eq(pages([...(await k0.lus()), ...(await k1.lus())]).map(p => [p.i, p.a]), [[0, 6]], 'onglet caché puis rechargé : même page');
  // rechargement vers une autre page : nouvelle page (déjà vu en 2) ; retour depuis le cache (pageshow persisted) : la page continue
  const ps = charge(appareil(), { url: 'https://embelliemeteo.com/carte' }); ps.avance(5, 1); ps.ferme(); ps.st.t += 2 * 6e4; ps.revient(); ps.avance(5, 1); ps.cache();
  const Lps = await ps.lus(); eq([pages(Lps).map(p => [p.i, p.ch, p.a]), Lps[Lps.length - 1].tot.p, Lps[Lps.length - 1].tot.a], [[[0, '/carte', 10]], 1, 10], 'pageshow persisted : même page');
  // retour au premier plan avant 30 min : même page
  const vc = charge(appareil(), {}); vc.avance(3, 1); vc.cache(); vc.st.t += 10 * 6e4; vc.montre(); vc.avance(3, 1); vc.cache();
  eq(pages(await vc.lus()).map(p => [p.i, p.a]), [[0, 6]], 'retour au premier plan : même page');
  // vraie navigation A → B → A : trois pages
  const ab = charge(appareil(), {}); ab.avance(3, 1); ab.S.page('/carte'); ab.avance(3, 1); ab.S.page('/'); ab.S.page('/'); ab.avance(3, 1); ab.cache();
  const Lab = await ab.lus(); eq([pages(Lab).map(p => p.ch), Lab[Lab.length - 1].tot.p], [['/', '/carte', '/'], 3], 'A → B → A : trois pages');
  // ancre différente sur le même chemin (lieu dont l'adresse n'est pas encore connue : /#ville-…) : autre page
  const an = charge(appareil(), {}); an.avance(3, 1); an.W.location.hash = '#ville-c38185'; an.S.page('/'); an.avance(3, 1); an.cache();
  eq(pages(await an.lus()).map(p => p.i), [0, 1], 'même chemin, autre ancre : nouvelle page');
  // 3e. pub Meta vers « /?utm…#carte » (première visite, navigateur intégré de Facebook) : comptée comme la carte « /carte », jamais comme l'accueil,
  // même quand la ville est devinée ensuite ; rechargement de l'adresse de la pub ou de l'adresse réécrite : même page
  const CH = l => l.hash ? { ch: '/' + l.hash.slice(1), h: '' } : null, PUB = 'https://embelliemeteo.com/?utm_source=meta&utm_medium=paid&utm_campaign=decouverte&utm_content=photo-carte#carte';
  const Apu = appareil(), pu = charge(Apu, { url: PUB, arrivee: CH }); pu.S.titre('Radar de pluie en direct et carte météo | Embellie'); pu.avance(2, 1);
  pu.ville({ type: 'devinee', mode: 'ip', ville: 'Bayonne' }); pu.W.location.pathname = '/carte'; pu.W.location.hash = ''; pu.S.adresse('/carte', ''); pu.avance(3, 1); pu.ferme();
  const RT = 'Radar de pluie en direct et carte météo | Embellie', pu2 = charge(Apu, { url: PUB, t: pu.st.t + 36e3, arrivee: CH }); pu2.S.titre(RT); pu2.avance(3, 1); pu2.ferme();
  const pu3 = charge(Apu, { url: 'https://embelliemeteo.com/carte?utm_source=meta', t: pu2.st.t + 5e3, arrivee: CH }); pu3.S.titre(RT); pu3.avance(3, 1); pu3.cache();
  const Lpu = [...(await pu.lus()), ...(await pu2.lus()), ...(await pu3.lus())], Ppu = pages(Lpu);
  eq([Ppu.map(p => [p.i, p.ch, p.ti, p.ac || null]), Lpu[Lpu.length - 1].tot.p, Lpu[0].va], [[[0, '/carte', 'Radar de pluie en direct et carte météo | Embellie', null]], 1, 'ip|Bayonne'], 'pub vers /#carte : une seule page, la carte, sans « ville devinée » (gardée pour la visite)');
  // sans o.arrivee (adresse d'un lieu pas encore connue) : « /#ville-… » puis adresse réécrite par le site (SUIVI.adresse) : même page, nouvelle adresse
  const ad = charge(appareil(), { url: 'https://embelliemeteo.com/#ville-c38185' }); ad.avance(2, 1); ad.ville({ type: 'devinee', mode: 'ip', ville: 'Bayonne' });
  ad.S.adresse('/grenoble-38000', ''); ad.avance(2, 1); ad.S.adresse('/grenoble-38000', ''); ad.cache();
  eq(pages(await ad.lus()).map(p => [p.i, p.ch, p.ac || null]), [[0, '/grenoble-38000', null]], 'adresse réécrite sur le même écran : même page, adresse corrigée');
  // accueil : la ville devinée s'y attache toujours
  const ac = charge(appareil(), { url: 'https://embelliemeteo.com/?utm_source=meta', arrivee: CH }); ac.avance(2, 1); ac.ville({ type: 'devinee', mode: 'ip', ville: 'Bayonne' }); ac.cache();
  eq(pages(await ac.lus()).map(p => [p.ch, p.ac]), [['/', 'ip|Bayonne']], 'accueil : ville devinée attachée comme avant');
  // même page reprise après 30 min d'absence : nouvelle visite, nouvelle page
  const tr = charge(appareil(), {}); tr.avance(3, 1); tr.cache(); tr.st.t += 31 * 6e4; tr.montre(); tr.avance(3, 1); tr.cache();
  const Ltr = await tr.lus(); eq([new Set(Ltr.map(c => c.sid)).size, Ltr[Ltr.length - 1].tot.p], [2, 1], 'même page après 30 min : nouvelle visite, nouvelle page');
  const Ar2 = appareil(), q0 = charge(Ar2, {}); q0.avance(3, 1); q0.ferme(); const q1 = charge(Ar2, { t: q0.st.t + 31 * 6e4 }); q1.avance(3, 1); q1.cache();
  eq((await q1.lus())[0].sid !== (await q0.lus())[0].sid, true, 'rechargement après 30 min : nouvelle visite');

  // 4. provenances et appareils
  const prov = async (o) => { const n = charge(appareil(), o); n.avance(4); return (await n.lus())[0].m; };
  eq((await prov({ ref: 'https://www.google.fr/', ua: UA.pc, ecran: [1920, 1080], touch: 0 })).pr, 'google', 'Google (recherche)');
  eq((await prov({ url: 'https://embelliemeteo.com/?gclid=x' })).pr, 'google', 'Google (pub)');
  eq((await prov({ ref: 'https://duckduckgo.com/' })).pr, 'moteur', 'autre moteur');
  const so = await prov({ ref: 'https://www.reddit.com/r/meteo/comments/123' }); eq([so.pr, so.rf], ['site', 'reddit.com'], 'autre site : nom du site seulement, jamais l’adresse de la page');
  eq((await prov({ ref: 'https://l.facebook.com/' })).pr, 'meta', 'lien Facebook sans utm');
  eq((await prov({})).pr, 'direct', 'direct');
  eq((await prov({ ua: UA.ipad, ecran: [820, 1180] })).ap, 'tablette', 'iPad');
  eq((await prov({ ua: UA.pc, touch: 0 })).ap, 'ordinateur', 'ordinateur');

  // 5. robots et exclusions : rien n'est envoyé
  for (const [nom, o] of [['robot de Meta', { ua: UA.meta }], ['Googlebot', { ua: UA.gbot }], ['webdriver', { webdriver: true, ua: UA.pc }], ['sans écran', { ecran: [0, 0] }]]) {
    const n = charge(appareil(), o); n.avance(70, 5); n.cache(); eq([n.S.etat, n.envois.length], ['robot', 0], nom); }
  const B = appareil(), r1 = charge(B, { url: 'https://embelliemeteo.com/?moi=1' }); r1.avance(70, 5); r1.cache();
  eq([r1.S.etat, (await r1.lus())], ['moi', [{ v: 1, moi: 1 }]], 'Raph (?moi=1) : un seul signal « moi », aucune donnée');
  const r2 = charge(B, { url: 'https://embelliemeteo.com/carte', t: 6e4 }); r2.avance(10); eq([r2.S.etat, r2.envois.length], ['moi', 0], 'Raph reconnu ensuite sur cet appareil');
  const r3 = charge(B, { url: 'https://embelliemeteo.com/?moi=0', t: 2 * 6e4 }); eq(r3.S.etat, 'on', '?moi=0 annule');
  const C = appareil(), o1 = charge(C, { url: 'https://embelliemeteo.com/?suivi=non' }); o1.avance(10); eq([o1.S.etat, o1.envois.length], ['refus', 0], 'opposition (?suivi=non)');
  eq(charge(C, {}).S.etat, 'refus', 'opposition gardée');
  const Dp = appareil(), o2 = charge(Dp, {}); o2.avance(4); const avant = o2.envois.length; Dp.ls.set('embellie-suivi-non', '1'); o2.S.act('carte_ouverte', {}); o2.avance(70, 5); o2.cache();
  eq([avant, o2.envois.length], [1, 1], 'refus pendant la visite (bouton de la page Confidentialité) : plus rien n’est envoyé');
  eq(charge(appareil(), { url: 'https://raphaelrezvanpour.github.io/meteo/' }).S.etat, 'off', 'pas de mesure hors embelliemeteo.com');

  // retour à l'accueil après un choix de ville (remarque de Raph du 17/12 : « Où veux-tu la météo ? » affiché alors que l'écran montrait la ville choisie)
  const rv = charge(appareil(), {}); rv.avance(3, 1); rv.ville({ type: 'aucune', mode: '' }); rv.avance(3, 1); rv.ville({ type: 'choisie', mode: 'recherche', ville: 'Saint-Alban-de-Roche' });
  rv.S.page('/saint-alban-de-roche-38080'); rv.avance(3, 1); rv.S.page('/'); rv.avance(3, 1); rv.cache();
  eq(pages(await rv.lus()).map(p => [p.ch, p.ac || null]), [['/', 'aucune'], ['/saint-alban-de-roche-38080', null], ['/', 'derniere|Saint-Alban-de-Roche']], 'retour à l’accueil après un choix : la ville choisie, plus « aucune »');

  // 6. poids : un envoi reste petit
  const tailles = n1.envois.map(e => (typeof e.b === 'string' ? e.b.length : e.b.size)); vrai(Math.max(...tailles) < 4000, `envois légers (max ${Math.max(...tailles)} octets)`);
  console.log(`${ok} essais réussis, ${ko} en échec`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
