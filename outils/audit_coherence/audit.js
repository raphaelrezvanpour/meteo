// Audit de cohérence d'Embellie sur une prévision publiée : le code du SITE (site/app.js, chargé tel quel dans Node avec des bouchons pour le
// navigateur, comme outils/pictos_creneaux_test.js) refait pour chaque commune et chaque ville ce que la page affiche (heures AROME, 7 jours +
// jours 8 à 10 du mélange), puis on compte les incohérences.
//
// Usage : node audit.js <app.js> <dossier données publiées> <dossier communes décodées (decode_webp.py)> <communes.json> <dossier complements/recherche> <sortie.json> [heure ISO]
// Limites (rien de tout ça n'est publié dans donnees-essai) : pas de relevés (recalage), pas de satellite, pas d'AROME-PI (pi/lpn.json),
// pas de PE-AROME (pearome.json), pas de pluie dans l'heure : le risque des heures AROME est alors la part des modèles (p3), comme le site sans PE-AROME.
'use strict';
globalThis.fetch = () => new Promise(() => {}); for (const k of ['WebSocket', 'EventSource', 'XMLHttpRequest']) try { globalThis[k] = undefined; } catch (e) {}   // aucun accès réseau depuis le code du site
const fs = require('fs'), path = require('path');
const [APP, DON, BIN, COMJ, RECH, OUT, NOWS] = process.argv.slice(2);
const PREV = JSON.parse(fs.readFileSync(path.join(DON, 'previsions.json'), 'utf8'));
const NOW = NOWS ? Date.parse(NOWS) : Date.parse(PREV.collecte) + 20 * 6e4;   // par défaut : 20 min après la collecte (mise en ligne)
Date.now = () => NOW;

// ---------- chargement de app.js (même méthode que outils/pictos_creneaux_test.js) ----------
const EXP = ['lpnB', 'prepare', 'serie', 'pasN', 'pasK', 'lim7', 'mont7', 'P37', 'zde', 'isoT', 'lpnK', 'typeP', 'twb', 'BRO', 'ico', 'CIEL', 'DEC', 'DEC2', 'iso3B', 'lieu', 'rangs',
  'iso7', 'resume7', 'apres7', 'ms', 'KN', 'b64u', 'hpVal', 'rosee', 'vrai7', 'cat7', 'LNI', 'isoOk', 'intP',
  'get D() { return D; }', 'get N() { return N; }', 'get OFF() { return OFF; }', 'get V() { return V; }', 'get CACHE() { return CACHE; }',
  'setLPN: x => { LPN = x; }', 'setCI: x => { CI = x; }', 'setLC: x => { LC = x; }'];
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const NOFETCH = () => new Promise(() => {}), BOU = mk(), WS = { DATA_BASE: './', fetch: NOFETCH, XMLHttpRequest: undefined, WebSocket: undefined, EventSource: undefined }, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: NOFETCH, localStorage: STO, sessionStorage: STO,
    setTimeout: () => 0, setInterval: () => 0, clearTimeout: () => {}, clearInterval: () => {},
    location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', hostname: 'x', origin: 'https://x' } };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1; globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + `\n;__PF.v = { ${EXP.join(', ')} };\n` + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(APP);
A.prepare(PREV);
const D = A.D;
{ const lp = JSON.parse(fs.readFileSync(path.join(DON, 'lpn.json'), 'utf8')); A.setLPN(lp && lp.m ? { ...lp, t: Date.parse(lp.t0), b: A.b64u(lp.m) } : null); }

// ---------- index des lieux (rang = ligne dans le fichier du département, comme rangs/tranches) ----------
const LC = A.rangs(JSON.parse(fs.readFileSync(COMJ, 'utf8')).map(c => A.lieu(c, 'c')));
const LX = [];
for (const cc of ['be', 'ch', 'lu']) { const f = path.join(RECH, cc + '.json'); if (!fs.existsSync(f)) continue; const o = JSON.parse(fs.readFileSync(f, 'utf8'));
  const L = (o.c || []).map(a => { const x = A.lieu(a, 'c'); x.s = x.n; return x; }); A.rangs(L, {}); LX.push(...L); }
A.setLC(LC); A.setCI([...LC, ...LX]);

// ---------- décodage d'une ligne de commune : copie de commune() (app.js) avec b = k => octet k de la ligne ----------
const NV = D.villes.length, NJ = {}; if (D.jours) for (const k in D.jours) if (Array.isArray(D.jours[k]) && D.jours[k].length === NV) NJ[k] = true;
const decode = (row, o) => {
  const { DEC, DEC2, iso3B } = A, b = k => row[k], NH = D.heures, CC = D.communes.cles, JC = D.communes.jcles, q = { id: o.id }; let p = 0;
  for (const k of CC) { q[k] = Array.from({ length: NH }, (_, h) => DEC[k](b(p + h))); p += NH; }
  D.villes.push(q); if (D.jours) { const np = D.jours.pas.length; for (const k of JC) { if (D.jours[k]) D.jours[k].push(Array.from({ length: np }, (_, h) => DEC[k](b(p + h)))); p += np; } }
  if (D.tend && (D.communes.tcles || []).length) { const nt = D.tend.pas.length; for (const k of D.communes.tcles) { D.tend[k].push(Array.from({ length: nt }, (_, h) => DEC[({ t: 'tt', o: 'tt', s: 'ts', p: 'tq', q: 'tq' })[k]](b(p + h)))); p += nt; } }
  for (const k of D.communes.cles2 || []) { if (DEC2[k]) q[k] = Array.from({ length: NH }, (_, h) => DEC2[k](b(p + h))); p += NH; }
  if (D.jours) { const np = D.jours.pas.length; for (const k of D.communes.jcles2 || []) { if (D.jours[k] && DEC2[k]) { const r = Array.from({ length: np }, (_, h) => DEC2[k](b(p + h))); D.jours[k].push(k === 'z0' || k === 'l7' ? iso3B(D.jours, r) : r); }
    if (k === 'rp' && D.jours.tp && D.jours.tp.length === D.villes.length) { const r = Array.from({ length: np }, (_, h) => DEC2.rp(b(p + h))), t = D.jours.tp[D.jours.tp.length - 1];
      if (t && r.slice(0, -1).every(v => v != null)) { const u = [t[0]]; for (let h = 1; h < np; h++) u.push(u[h - 1] + r[h - 1]); D.jours.tp[D.jours.tp.length - 1] = u; } }
    p += np; } }
  return D.villes.length - 1; };
const remet = () => { D.villes.length = NV; if (D.jours) for (const k in NJ) D.jours[k].length = NV; if (D.tend) for (const k of D.communes.tcles || []) if (D.tend[k]) D.tend[k].length = NV; for (const id in A.CACHE) delete A.CACHE[id]; };

// ---------- contrôles ----------
const R = {}, tot = { heures: 0, heuresP: 0, creneaux: 0, creneauxP: 0, jours: 0, lieux: 0, erreurs: 0 }, ERR = [];
const NEX = +(process.env.NEX || 3);
const cas = (cle, ex) => { const o = R[cle] || (R[cle] = { n: 0, ex: [], par: {} }); o.n++; const pk = (ex.hor || 'heures AROME') + (ex.src ? ' · ' + ex.src : ''); o.par[pk] = (o.par[pk] || 0) + 1;
  // exemples : les 3 premiers, puis remplacés au hasard (échantillon réservoir) pour ne pas toujours montrer le même département
  if (o.ex.length < NEX) o.ex.push(ex); else { const j = Math.floor(Math.random() * o.n); if (j < NEX) o.ex[j] = ex; } };
const PG = new Set((D.jours && D.jours.pas_gfs) || []), J_PAS = t => t == null || !D.jours ? null : Math.round((t - Date.parse(D.jours.run)) / 36e5);
const PRE = /neige|mele|pluie|averse|bruine|orage|grele|verglas/, NEIGEI = /neige/, PLUIEI = /pluie|averse|bruine/;
const fr1 = x => x == null ? null : Math.round(x * 10) / 10;
const hP = t => { const d = new Date(t), p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).format(d); return p; };

function audite(c, z, dep) {
  let S; try { S = A.serie(c); } catch (e) { tot.erreurs++; if (ERR.length < 5) ERR.push(c.n + ' : ' + e.message); return; }
  tot.lieux++;
  if (process.env.TRACE && c.n === process.env.TRACE) { const q = D.villes[c.i]; console.error(JSON.stringify({ n: c.n, OFF: A.OFF, h: Array.from({ length: A.N }, (_, k) => hP(A.ms(k))), r: S.r, p3: S.p3, pq: S.pq, qr: q.r, qp3: q.p3, z0: S.z0, t: S.tt.map(fr1) })); }
  const nom = `${c.n} (${dep}, ${z == null ? '?' : z} m)`;
  // ===== heures AROME =====
  const N = A.N;
  const hv = []; for (let k = 0; k < N; k++) hv.push(A.hpVal(S, c, k));
  for (let k = 0; k < N; k++) {
    tot.heures++;
    const T = S.tt[k], H = S.h[k], W = S.w[k], G = S.g[k], r = S.r[k] || 0, ty = S.ty[k], im = S.i[k], cc = S.c[k], v = hv[k], z0 = v.r.v, ln = v.ln, t = A.ms(k);
    const ex = (x) => ({ l: nom, q: hP(t), ...x });
    if (r >= .1) tot.heuresP++;
    if (r >= .1 && (ty === 1 || ty === 2) && T >= 3) { const tw = A.twb(T, H ?? 90); cas(tw >= 1.5 ? 'H01a neige ou mêlée par T >= 3 °C et thermomètre mouillé >= 1,5 °C' : 'H01b neige ou mêlée par T >= 3 °C mais air sec (thermomètre mouillé < 1,5 °C : possible)', ex({ T: fr1(T), H, tw: fr1(tw), r, ty, im })); }
    if (r >= .1 && ty === 0 && !S.vg[k] && T <= -2) cas('H02 pluie par T <= -2 °C', ex({ T: fr1(T), H, r, im, z0 }));
    if (ln != null && z0 != null && ln > z0 - A.LNI) cas(ln >= z0 ? 'H03a « neige dès » au niveau de l’iso 0 ou au-dessus' : 'H03b « neige dès » à moins de 150 m sous l’iso 0', ex({ ln, z0, T: fr1(T) }));
    if (ln != null && z0 != null && z0 - ln > 600 && T > .5) cas('H04 limite > 600 m sous l’iso 0 sans air froid au sol', ex({ ln, z0, T: fr1(T), r, H }));
    if (r >= .5 && !PRE.test(im)) cas('H05 picto sans précipitation avec >= 0,5 mm', ex({ r, im, T: fr1(T) }));
    if (r >= 1 && cc < .3) cas('H06 pluie >= 1 mm/h avec nuages < 30 %', ex({ r, nuages: Math.round(cc * 100), im }));
    if (/brouillard/.test(im) && H < 90) cas('H07 brouillard avec humidité < 90 %', ex({ H, im }));
    if (G < W) cas('H08 rafale < vent moyen', ex({ W, G }));
    const rq = S.pr && S.pr[k] != null ? S.pr[k] : S.p3 ? S.p3[k] : null, r3 = (S.r[k - 1] || 0) + r + (S.r[k + 1] || 0);
    if (rq != null && rq < 20 && r3 >= 2) cas('H09 risque < 20 % avec >= 2 mm sur 3 h', ex({ risque: rq, mm3h: fr1(r3) }));
    if (rq != null && rq >= 80 && r3 < .1) cas('H10 risque >= 80 % sans pluie sur 3 h', ex({ risque: rq, mm3h: fr1(r3) }));
    if (k + 3 < N && z0 != null && hv[k + 3].r.v != null && Math.abs(hv[k + 3].r.v - z0) > 600) { const sa = S.z0 && S.z0[k] != null, sb = S.z0 && S.z0[k + 3] != null; cas(sa && sb ? 'H11a iso 0 d’AROME qui bouge de plus de 600 m en 3 h' : 'H11b iso 0 qui bouge de plus de 600 m en 3 h (raccord AROME / mélange)', ex({ z0, z0_3h: hv[k + 3].r.v, src: (sa ? 'AROME' : 'mélange') + '→' + (sb ? 'AROME' : 'mélange'), T: fr1(T), T3h: fr1(S.tt[k + 3]), z0_suite: [0, 1, 2, 3].map(j => hv[k + j] && hv[k + j].r.v) })); }
    if (k + 3 < N && Math.abs(S.tt[k + 3] - T) > 5) cas('H12 température qui varie de plus de 5 °C en 3 h', ex({ T: fr1(T), T3h: fr1(S.tt[k + 3]), vent: W, nuages: Math.round(cc * 100), heure: new Date(t).getUTCHours() + 1 }));
    if (k > 0 && k + 1 < N && Math.abs(T - S.tt[k - 1]) > 2.5 && Math.abs(T - S.tt[k + 1]) > 2.5 && Math.sign(T - S.tt[k - 1]) === Math.sign(T - S.tt[k + 1])) cas('H21 pic de température isolé (une heure à plus de 2,5 °C de ses deux voisines)', ex({ T: [S.tt[k - 1], T, S.tt[k + 1]].map(fr1) }));
    if (r >= .1 && z != null && ln != null && ty === 2 && ln > z + 100) cas('H13 neige au lieu alors que « neige dès » est > 100 m au-dessus', ex({ ln, z, T: fr1(T), H, tw: fr1(A.twb(T, H ?? 90)), z0, bande: (() => { const L = A.lpnB(c, S, t, A.isoT(c, S, t), T, z, { r, h: H }); return L ? [Math.round(L.lo), Math.round(L.hi)] : null; })(), partAROME: fr1((S.n[k] || 0) / r) }));
    if (r >= .1 && z != null && ln != null && ty === 0 && !S.vg[k] && ln < z - 100) cas('H14 pluie au lieu alors que « neige dès » est > 100 m dessous', ex({ ln, z, T: fr1(T), z0 }));
    if (r >= .1 && NEIGEI.test(im) && ty !== 2) cas('H15 picto neige mais type pluie ou mêlée', ex({ im, ty, r, n: fr1(S.n[k]) }));
    if (r >= .1 && PLUIEI.test(im) && !/verglas/.test(im) && ty === 2) cas('H16 picto pluie mais type neige', ex({ im, ty }));
    if (S.pm && k + 3 < N && S.pm[k] != null && S.pm[k + 3] != null && Math.abs(S.pm[k + 3] - S.pm[k]) > 6) cas('H20 pression qui bouge de plus de 6 hPa en 3 h', ex({ pm: S.pm[k], pm3h: S.pm[k + 3] }));
    if (S.f[k] > Math.round(T) + .5) cas('H17 ressenti plus doux que la température', ex({ T: fr1(T), f: S.f[k] }));
    if (z0 != null && z != null && T <= -3 && z0 > z + 1500) cas('H18 iso 0 > 1 500 m au-dessus d’un lieu à <= -3 °C (inversion forte ou désaccord)', ex({ T: fr1(T), z0 }));
    if (v.r.inc) cas('H19 iso 0 masqué « incertain » (>= 1 °C mais iso 0 sous le lieu)', ex({ T: fr1(T), z0brut: Math.round(A.isoT(c, S, t)) }));
  }
  // ===== jours (7 jours + jours 8 à 10 du mélange), comme Tab7J =====
  const W7 = S.week.slice(0, 7), AP = A.apres7(S), JX = AP.filter(o => o.j).map(o => o.j), D8 = [...W7, ...JX];
  const mo = A.mont7(c, z);
  let prev = null;
  D8.forEach((d, i) => {
    tot.jours++;
    let L; try { L = A.pasN(d, i < A.P37 ? 3 : 6); } catch (e) { tot.erreurs++; return; }
    if (mo) L.forEach(o => { o.ln = A.lim7(c, S, d, o, z); });
    const g = d.v, srcJ = d.src.startsWith('Mélange') ? 'mélange' : d.src.includes('puis') ? 'AROME+mélange' : 'AROME', hor = i === 0 ? 'J+1' : i <= 3 ? 'J+2 à J+4' : 'J+5 et au-delà';
    const jx = (o, x) => ({ l: nom, j: `${d.p.j} ${d.p.d}`, h: o ? o.h + ' h' : undefined, src: srcJ, ...x });
    for (const o of L) {
      tot.creneaux++; if (o.R >= .2) tot.creneauxP++;
      const ks = o.ks, kr = ks.reduce((a, k) => (g.r[k] || 0) > (g.r[a] || 0) ? k : a, ks[0]), tr = g.tp ? g.tp[kr] : o.t, c0 = ks.reduce((a, k) => a + g.c[k], 0) / ks.length;
      const src = g.dt && g.dt[ks[0]] > 1 ? 'mélange' : 'AROME', iso = A.iso7(o, z), z0 = iso.v, ty = o.ne ? 'neige' : o.me ? 'mêlée' : 'pluie', x = y => jx(o, { ...y, hor });
      if (o.R >= .2 && (o.ne || o.me) && tr >= 3) { const hu = g.h ? g.h[kr] : null, tw = A.twb(tr, hu ?? 90); cas(tw >= 1.5 ? 'J01a neige ou mêlée par T >= 3 °C et thermomètre mouillé >= 1,5 °C' : 'J01b neige ou mêlée par T >= 3 °C mais air sec (thermomètre mouillé < 1,5 °C : possible)', x({ ty, R: fr1(o.R), T: fr1(tr), hu, tw: fr1(tw), im: o.im })); }
      if (o.ne && o.R >= .2 && tr >= 2) cas('J21 neige par T >= 2 °C (créneau)', x({ T: fr1(tr), cm: fr1(o.cm), R: fr1(o.R), hu: g.h ? g.h[kr] : null }));
      if (o.vp && !o.ne && !o.me && !o.vg && tr <= -2) cas('J02 pluie par T <= -2 °C', x({ R: fr1(o.R), T: fr1(tr), im: o.im, z0 }));
      const dg = () => ({ z: z, type: ty, l7: g.l7 ? g.l7[kr] : null, lb: g.lb ? g.lb[kr] : null, lh: g.lh ? g.lh[kr] : null, z0_k: g.z0 ? g.z0[kr] : null, chemin: (g.dt && g.dt[kr] > 1) ? 'mélange (l7/iso 0)' : 'AROME (lpnK)', pas: ks.length });
      if (o.ln != null && z0 != null && o.ln > z0 - A.LNI) cas(o.ln >= z0 ? 'J03a « neige dès » au niveau de l’iso 0 ou au-dessus' : 'J03b « neige dès » à moins de 150 m sous l’iso 0', x({ ln: o.ln, z0, T: fr1(tr), ...dg() }));
      if (o.ln != null && z0 != null && z0 - o.ln > 600 && (o.tz ?? o.t) > .5) cas(z != null && z0 > z && (o.tz ?? o.t) / (z0 - z) * 100 < .3 ? 'J04b limite > 600 m sous l’iso 0, air presque isotherme (< 0,3 °C / 100 m entre le lieu et l’iso 0 : possible)' : 'J04a limite > 600 m sous l’iso 0 avec une baisse normale de la température (impossible à 70 % de neige)', x({ ln: o.ln, z0, T: fr1(o.tz ?? o.t), R: fr1(o.R), ...dg() }));
      if (o.R >= .5 && !PRE.test(o.im)) cas(o.rq != null && o.rq < 100 && !o.vp ? 'J05b picto de ciel avec >= 0,5 mm (risque faible : voulu, vrai7)' : 'J05a picto de ciel avec >= 0,5 mm (sans raison)', x({ R: fr1(o.R), risque: o.rq, im: o.im }));
      if (o.R >= 2 && c0 < .3) cas('J06 pluie >= 2 mm avec nuages < 30 %', x({ R: fr1(o.R), nuages: Math.round(c0 * 100), im: o.im }));
      if (/brouillard/.test(o.im) && o.hu != null && o.hu < 90) cas('J07 brouillard avec humidité < 90 %', x({ hu: o.hu, im: o.im }));
      const graw = Math.max(...ks.map(k => g.g[k])); if (graw < o.w) cas('J08 rafale brute < vent moyen (corrigée à l’affichage par grp7)', x({ w: o.w, g: graw }));
      if (o.rq != null && o.rq < 20 && o.R >= 2) cas('J09 risque < 20 % avec >= 2 mm', x({ risque: o.rq, R: fr1(o.R) }));
      if (o.rq != null && o.rq >= 80 && o.R < .2) cas('J10 risque >= 80 % sans pluie (< 0,2 mm)', x({ risque: o.rq, R: fr1(o.R) }));
      if (prev) { const dh = ((o.h - prev.h) + 24) % 24 || prev.st; const f = 3 / Math.max(3, dh);
        if (z0 != null && prev.z0v != null && Math.abs(z0 - prev.z0v) * f > 600) { const kk = J_PAS(o.ts), gfs = PG.has(kk) || PG.has(J_PAS(prev.ts)); cas(o.R >= .2 || prev.R >= .2 ? 'J11b iso 0 qui bouge de plus de 600 m en 3 h (créneau pluvieux : iso 0 de l’heure la plus arrosée)' : gfs ? 'J11c iso 0 qui bouge de plus de 600 m en 3 h (pas ajouté d’après GFS)' : 'J11a iso 0 qui bouge de plus de 600 m en 3 h (créneaux voisins)', x({ z0_avant: prev.z0v, z0, dh, T_avant: prev.t, T: o.t, R_avant: fr1(prev.R), R: fr1(o.R) })); }
        const rac = prev.src !== src ? 'raccord ' + prev.src + ' → ' + src : prev.jour !== i ? 'changement de jour' : null;
        if (Math.abs(o.t - prev.t) > (dh <= 3 ? 5 : 8)) cas(rac ? 'J12a température qui saute (> 5 °C en 3 h, > 8 °C en 6 h) à un raccord' : 'J12b température qui varie de plus de 5 °C en 3 h ou 8 °C en 6 h (dans un même jour et une même source : souvent le cycle du jour)', x({ T_avant: prev.t, T: o.t, dh, rac }));
        if (prev.prev && dh <= 3 && prev.dh <= 3 && Math.abs(prev.t - prev.prev.t) > 4 && Math.abs(prev.t - o.t) > 4 && Math.sign(prev.t - prev.prev.t) === Math.sign(prev.t - o.t)) cas('J23 pic de température isolé (pas de 3 h : un créneau à plus de 4 °C de ses deux voisins, même sens)', x({ T: [prev.prev.t, prev.t, o.t], h_pic: prev.h, rac })); }
      if (o.R >= .2 && NEIGEI.test(o.im) && !o.ne) cas('J13 picto neige mais quantité en mm (pas « neige »)', x({ im: o.im, R: fr1(o.R), me: o.me }));
      if (o.ne && PLUIEI.test(o.im) && !/verglas/.test(o.im)) cas('J14 neige (cm) sous un picto de pluie', x({ im: o.im, cm: fr1(o.cm) }));
      if (o.ne && o.R >= .2 && o.cm / o.R > 1.6) cas('J15 plus de 1,6 cm de neige par mm d’eau', x({ cm: fr1(o.cm), R: fr1(o.R) }));
      if (o.ln != null && z != null && o.ln <= z) cas('J16 « neige dès » affiché sous le lieu', x({ ln: o.ln, z, ty }));
      if (o.ln != null && z != null && o.ln > z + 100 && o.ne) cas('J17 neige au lieu sous un « neige dès » plus haut', x({ ln: o.ln, z }));
      if (o.f > o.t) cas('J18 ressenti plus doux que la température', x({ T: o.t, f: o.f }));
      if (iso.inc) cas('J19 iso 0 masqué « incertain » (>= 1 °C mais iso 0 sous le lieu)', x({ T: o.t, z0brut: o.z0 }));
      if (z0 != null && z != null && (o.tz ?? o.t) <= -3 && z0 > z + 1500 && !iso.inv) cas('J20 iso 0 > 1 500 m au-dessus d’un lieu à <= -3 °C sans mention inversion', x({ T: o.tz ?? o.t, z0 }));
      prev = { h: o.h, st: o.st, z0v: z0, t: o.t, R: o.R, ts: g.ts ? g.ts[ks[0]] : null, src: g.dt && g.dt[ks[0]] > 1 ? 'mélange' : 'AROME', jour: i, prev: prev ? { t: prev.t } : null, dh: prev ? ((o.h - prev.h) + 24) % 24 || prev.st : 99 };
    }
    if (srcJ === 'AROME+mélange' && g.dt) { const k1 = g.dt.findIndex(v => v > 1); if (k1 > 0) { const a = k1 - 1, dT = (g.tp ? g.tp[k1] - g.tp[a] : g.t[k1] - g.t[a]), dz = g.z0 && g.z0[k1] != null && g.z0[a] != null ? g.z0[k1] - g.z0[a] : null, dc = (g.c[k1] - g.c[a]) * 100;
      if (Math.abs(dT) > 3) cas('J22a raccord AROME → mélange : température qui saute de plus de 3 °C', jx(null, { hor, h_AROME: g.hr[a], h_mel: g.hr[k1], T_AROME: fr1(g.tp ? g.tp[a] : g.t[a]), T_mel: fr1(g.tp ? g.tp[k1] : g.t[k1]) }));
      if (dz != null && Math.abs(dz) > 400) cas('J22b raccord AROME → mélange : iso 0 qui saute de plus de 400 m', jx(null, { hor, z0_AROME: g.z0[a], z0_mel: g.z0[k1] }));
      if (Math.abs(dc) > 60) cas('J22c raccord AROME → mélange : nébulosité qui saute de plus de 60 points', jx(null, { hor, c_AROME: Math.round(g.c[a] * 100), c_mel: Math.round(g.c[k1] * 100) })); } }
    // ----- jour : phrase de la liste des 7 jours (d.x), bandeau du jour (resume7), cumuls -----
    if (!L.length) return;
    const SR = L.reduce((a, o) => a + o.R, 0), Rn = L.filter(o => o.ne).reduce((a, o) => a + o.R, 0), cmL = L.filter(o => o.ne).reduce((a, o) => a + o.cm, 0);
    const jj = y => jx(null, { ...y, hor });
    if (Math.abs(SR - d.R) > .5) cas('D01 cumul du jour ≠ somme des créneaux (> 0,5 mm)', jj({ jour: d.R, creneaux: fr1(SR) }));
    if (d.sn >= .5 && cmL < .2) cas('D02 neige (cm) annoncée pour le jour, aucun créneau en neige', jj({ sn_cm: d.sn, x: d.x }));
    if (cmL >= 1 && d.sn < .2) cas('D03 créneaux en neige, pas de cm pour le jour', jj({ creneaux_cm: fr1(cmL), x: d.x }));
    if (d.sn >= .2 && Math.abs(d.sn - cmL) > Math.max(1, .25 * d.sn)) cas('D04 cm du jour ≠ somme des cm des créneaux', jj({ jour_cm: d.sn, creneaux_cm: fr1(cmL) }));
    if (d.rn >= .2 && Math.abs(d.rn - (SR - Rn)) > Math.max(1, .25 * d.rn)) cas('D05 mm de pluie du jour ≠ somme des créneaux non neigeux', jj({ jour_mm: d.rn, creneaux_mm: fr1(SR - Rn), x: d.x }));
    if (/^Neige/.test(d.x) && !L.some(o => o.ne)) cas('D06 phrase « Neige » sans aucun créneau de neige', jj({ x: d.x, R: d.R }));
    if (/^(Pluie|Forte pluie|Un peu de pluie)/.test(d.x) && !/neige/i.test(d.x) && Rn > .5 * d.R && d.R >= 1) cas('D07 phrase « pluie » alors que la moitié de l’eau tombe en neige', jj({ x: d.x, R: d.R, neige_mm: fr1(Rn) }));
    if (d.R < 1 && L.some(o => o.vp && o.R >= 1)) cas('D08 phrase sèche (< 1 mm) avec un créneau de vraie pluie >= 1 mm', jj({ x: d.x, R: d.R }));
    const hiL = Math.max(...L.map(o => o.t)), loL = Math.min(...L.map(o => o.t));
    if (d.hi - hiL >= 3) cas('D09 maxi du jour >= 3 °C au-dessus du plus chaud des créneaux', jj({ hi: d.hi, creneaux: hiL }));
    if (loL - d.lo >= 3) cas('D10 mini du jour >= 3 °C sous le plus froid des créneaux', jj({ lo: d.lo, creneaux: loL }));
    if (/neige/.test(d.im) && d.sn < .2 && !(d.x || '').match(/mêlée|neige/i)) cas('D11 picto du jour neige sans neige annoncée', jj({ im: d.im, x: d.x }));
    if (d.so != null && /^(soleil|passages)$/.test(d.im) && d.so < 2) cas('D17 picto du jour soleil ou peu nuageux avec moins de 2 h de soleil', jj({ im: d.im, so: fr1(d.so), x: d.x }));
    if (d.so != null && d.im === 'nuages' && d.so >= 5) cas('D18 picto du jour couvert avec 5 h de soleil ou plus', jj({ im: d.im, so: fr1(d.so), x: d.x }));
    let r7 = null; try { const isoV = mo || L.some(o => o.z0 != null && o.z0 < (z || 0) + 1500); r7 = A.resume7(d, L, D8[i - 1], z, isoV, L, L); } catch (e) { if (ERR.length < 8) ERR.push('resume7 ' + c.n + ' : ' + e.message); }
    if (r7) { const u = (r7.un || '').toLowerCase().replace(/neige (dès|jusqu’à|jusqu'à|entre|au-dessus de|à partir de|vers|sous) [\d\s\u202f\u00a0]+(m\b|et [\d\s\u202f\u00a0]+m\b)/g, '').replace(/neige jusqu’en plaine/g, '').replace(/limite[^,.;]*/g, ''), neigeL = L.some(o => o.ne && o.vp), pluieL = L.some(o => o.vp && !o.ne && !o.me && !o.vg);
      if (/neige/.test(u) && !/sans neige|pas de neige/.test(u) && !L.some(o => (o.ne || o.me) && o.R >= .2) && !/flocon/.test(u)) cas('D12 bandeau du jour parle de neige, aucun créneau en neige ou mêlée', jj({ un: r7.un }));
      if (neigeL && !/neige|flocon/.test(u)) cas('D13 créneau de vraie neige, le bandeau du jour n’en parle pas', jj({ un: r7.un }));
      if (r7.sec && L.some(o => o.vp)) cas('D14 bandeau « sec » avec un créneau de vraie pluie', jj({ un: r7.un }));
      if (pluieL && !r7.sec && !/pluie|averse|goutte|bruine|orage|ondée/.test(u) && !/neige|flocon/.test(u)) cas('D15 créneau de vraie pluie, le bandeau n’en parle pas', jj({ un: r7.un }));
      const mm = [...(r7.un || '').matchAll(/(\d+(?:,\d)?)\s*(?: |\u202f)?mm/g)].map(m => +m[1].replace(',', '.'));
      // 18/12 : depuis la neige en mm d'eau, le bandeau cite aussi l'eau de neige (« (12 mm d’eau) ») : chaque nombre doit être proche de la pluie, de la neige ou du total des créneaux
      const loin = v => [SR - Rn, Rn, SR].every(r => Math.abs(v - r) > Math.max(2, .4 * r));
      if (mm.length && mm.some(v => v > 1 && loin(v))) cas('D16 mm cités dans le bandeau loin des créneaux', jj({ un: r7.un, creneaux_pluie_mm: fr1(SR - Rn), creneaux_neige_mm: fr1(Rn) }));
    }
  });
}

// ---------- villes (previsions.json), puis communes département par département ----------
const t0 = Date.now === undefined ? 0 : process.hrtime.bigint();
for (const v of A.V.slice(0, NV)) { const z = A.zde(v); audite(v, z, 'ville'); }
remet();
const meta = JSON.parse(fs.readFileSync(path.join(BIN, 'meta.json'), 'utf8'));
const parDep = {}; for (const o of [...LC, ...LX]) (parDep[o.dep] || (parDep[o.dep] = [])).push(o);
let nd = 0; const SEUL = process.env.DEPS ? new Set(process.env.DEPS.split(',')) : null;
for (const dep of Object.keys(meta)) {
  if (SEUL && !SEUL.has(dep)) continue;
  const [w, h] = meta[dep], buf = fs.readFileSync(path.join(BIN, dep + '.bin')), L = (parDep[dep] || []).filter(o => o.row < h - 1);
  if (L.length !== h - 1) console.error(`  ${dep} : ${L.length} lieux connus pour ${h - 1} lignes`);
  for (const o of L) {
    const row = buf.subarray(o.row * w, (o.row + 1) * w), i = decode(row, o);
    const c = { n: o.n, id: o.id, i, lo: o.lo, la: o.la, cp: o.dep, com: { k: 'c', n: o.n, id: o.id, dep: o.dep, la: o.la, lo: o.lo, z: o.z } };
    audite(c, o.z, o.dep);
    remet();
  }
  if (++nd % 20 === 0) console.error(`  ${nd} fichiers, ${tot.lieux} lieux`);
}
const sortie = { run: PREV.run, jours_run: PREV.jours && PREV.jours.run, collecte: PREV.collecte, maintenant: new Date(NOW).toISOString(), tot, erreurs: ERR,
  cas: Object.fromEntries(Object.entries(R).sort((a, b) => a[0].localeCompare(b[0]))) };
fs.writeFileSync(OUT, JSON.stringify(sortie, null, 1));
console.error('fini :', JSON.stringify(tot));
process.exit(0);
