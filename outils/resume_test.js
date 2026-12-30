// Résumé du haut (blanc puis jaune) et repère « Pluie » (27/12, cahier des charges de Raph) : cas fabriqués, heure par heure.
// Lancer : node outils/resume_test.js [previsions.json]   (avec un fichier : écrit aussi le résumé de villes réelles à plusieurs heures, pour relecture)
const fs = require('fs'), path = require('path');
let MAINT = Date.parse('2026-12-26T15:45:00Z'); Date.now = () => MAINT;
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const BOU = mk(), WS = {}, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: () => new Promise(() => {}), localStorage: STO, sessionStorage: STO, location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', origin: 'https://x', hostname: 'x.github.io' } };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1;
  globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { prepare, serie, V, ms, HN, P, KN, resume, repPluie, episodes, phrase, paris, CACHE, IXC, setP1: v => { P1H = v; }, get N() { return N; }, get T0() { return T0; }, get OFF() { return OFF; }, get DT0() { return DT0; }, get D() { return D; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};

const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const sp = s => String(s).replace(/[\u202f\u00a0]/g, ' ');
const eq = (v, att, txt) => { if (sp(v) === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} :\n   obtenu  « ${sp(v)} »\n   attendu « ${att} »`); } };
const c = { id: 'essai', i: 0, n: 'Essai', la: 45.2, lo: 5.7 }, H = 36e5, NH = 60;
// t : maintenant (heure de Paris, hiver) ; pl : { 'jj hh': mm } pluie de l'heure qui commence ; o : autres champs { champ: { 'jj hh': valeur } ou valeur }
const cas = (t, pl = {}, o = {}) => { const [d, h] = t.split(' '), T = x => { const [a, b] = x.split(' '); return Date.UTC(2026, 11, +a, +b - 1); }; MAINT = Date.parse(`2026-12-${d}T${h}:00+01:00`);
  const run = Math.floor(MAINT / H) * H - H, Z = v => Array(NH).fill(v), dec = { t: 1, w: 1, a: 1, h: 1, cl: 1, cm: 1, ch: 1 };   // champs instantanés : une case de moins (voir serie)
  const q = { id: 'essai', t: Z(5), r: Z(0), n: Z(0), g: Z(20), w: Z(10), a: Z(180), h: Z(70), or: Z(0), gl: Z(0), cl: Z(60), cm: Z(20), ch: Z(20), so: Z(50), pm: Z(1015), z0: Z(1500) };
  for (const [k, v] of Object.entries(pl)) { const [j, hs] = k.split(' '), [a, b] = hs.split('-').map(Number); for (let x = a; x < (b ?? a + 1); x++) q.r[(T(j + ' ' + x) - run) / H] = v; }
  for (const [ch, v] of Object.entries(o)) { if (ch === 'pr' || ch === 'week') continue; if (typeof v !== 'object') { q[ch] = Z(v); continue; } for (const [k, x] of Object.entries(v)) { const [j, hs] = k.split(' '), [a, b] = hs.split('-').map(Number); for (let y = a; y < (b ?? a + 1); y++) q[ch][(T(j + ' ' + y) - run) / H - (dec[ch] || 0)] = x; } }
  for (const k of Object.keys(A.CACHE)) delete A.CACHE[k]; A.setP1(null); A.prepare({ run: new Date(run).toISOString(), heures: NH, villes: [q] }); const S = A.serie(c); if (o.pr != null) S.pr = S.r.map(() => o.pr); if (o.week) S.week = o.week; return [S, A.KN()]; };
const R = (t, pl, o) => { const [S, k] = cas(t, pl, o); return A.resume(S, c, k).join(' / '); }, I = (t, pl, o) => { const [S, k] = cas(t, pl, o), r = A.repPluie(S, c, k); return [r.m, r.v, r.s].join(' · '); };
const V = (t, pl, o, res, ind, txt) => { eq(R(t, pl, o), res, `${t} ${txt}`); if (ind) eq(I(t, pl, o), ind, `${t} ${txt}, repère`); };

V('26 16:45', { '27 6-10': 1 }, {}, 'Soirée au sec. / Pluie demain de 6 h à 10 h.', 'Pluie · Demain 6 h · Pluie faible', 'pluie demain matin');
V('26 08:10', { '26 8-10': .5 }, {}, 'Encore un peu de pluie. / Accalmie vers 10 h.', 'Accalmie · Vers 10 h · Pluie faible', 'sous la pluie');
V('26 16:45', { '27 7-10': .6 }, { pr: 45 }, 'Soirée au sec. / Averses possibles demain matin.', 'Pluie · Demain matin · Averses possibles', 'horaire incertain');
V('26 08:10', { '26 10-12': .6 }, { pr: 45 }, 'Au sec pour l’instant. / Averses possibles en matinée.', 'Pluie · Matinée · Averses possibles', 'incertain dans la matinée');
V('26 23:10', { '27 2-5': 1 }, {}, 'Au sec pour l’instant. / Pluie cette nuit de 2 h à 5 h.', 'Pluie · Vers 2 h · Pluie faible', 'pluie cette nuit');
V('27 00:20', { '27 2-5': 1 }, {}, 'Au sec pour l’instant. / Pluie cette nuit de 2 h à 5 h.', 'Pluie · Vers 2 h · Pluie faible', 'après minuit, la même pluie');
V('26 14:00', { '26 18-23': 1 }, {}, 'Après-midi au sec. / Pluie ce soir de 18 h à 23 h.', 'Pluie · Vers 18 h · Pluie faible', 'pluie ce soir');
V('26 20:00', { '26 22-24': 1, '27 0-3': 1 }, {}, 'Au sec pour l’instant. / Pluie de 22 h à 3 h.', null, 'à cheval sur minuit');
V('26 21:30', { '26 21-24': 1 }, {}, 'Encore un peu de pluie. / Accalmie vers minuit.', 'Accalmie · Vers minuit · Pluie faible', 'fin à minuit');
V('26 08:10', {}, { cl: { '26 8-12': 100, '26 12-20': 10 }, cm: 0, ch: 0, t: { '26 14': 9 } }, 'Journée au sec. / Grand soleil cet après-midi, jusqu’à 9°.', null, 'éclaircies l’après-midi');
V('26 17:00', {}, { t: { '27 5-8': -3 } }, 'Soirée au sec. / Gel demain matin, −3° au plus froid.', null, 'gel demain');
V('26 23:00', {}, { t: { '27 5-8': -3 } }, 'Nuit au sec. / Gel au réveil, −3° au plus froid.', null, 'gel au réveil');
V('26 16:45', { '26 18': .1 }, {}, 'Soirée presque au sec. / Quelques gouttes possibles en soirée.', null, 'quelques gouttes');
V('26 16:45', {}, {}, 'Soirée au sec. / Beaucoup de nuages demain matin, 5° au réveil.', 'Pluie · Au sec · Jusqu’à lundi soir', 'sec partout');
V('26 12:00', { '26 12-22': 1, '27 0-20': 1 }, {}, 'La pluie continue. / Accalmie vers 22 h, puis retour de la pluie vers minuit.', null, 'longue pluie');
// 31/12 (Raph) : « retour » seulement si c'est la même chose qui tombe avant
V('26 08:10', { '26 8-12': 1, '26 16-22': 2 }, { t: { '26 15-23': -2 }, n: { '26 16-22': 2 } }, 'La pluie continue. / Accalmie vers 12 h, puis de la neige vers 16 h.', null, 'pluie puis neige');
V('26 08:10', { '26 8-12': 1, '26 16-22': 2 }, { t: -2, n: { '26 8-12': 1, '26 16-22': 2 } }, 'La neige continue. / Accalmie vers 12 h, puis retour de la neige vers 16 h.', null, 'neige puis neige');
V('26 08:10', { '26 8-12': 1, '26 16-22': 2 }, { t: { '26 0-14': -2 }, n: { '26 8-12': 1 } }, 'La neige continue. / Accalmie vers 12 h, puis de la pluie vers 16 h.', null, 'neige puis pluie');
console.log('neige :', sp(R('26 16:45', { '27 6-9': 4 }, { t: -2, n: { '27 6-9': 4 } })), '|', sp(I('26 16:45', { '27 6-9': 4 }, { t: -2, n: { '27 6-9': 4 } })));
console.log('vent :', sp(R('26 16:45', {}, { g: { '27 3-6': 95 } })));
// radar (pluie dans l'heure) : fin et arrivée à la minute, avant le modèle
{ const radar = (t, v, pl) => { const [S, k] = cas(t, pl || {}); A.IXC[c.id] = 0; const t0 = Math.floor(MAINT / 3e5) * 3e5; A.setP1({ t: new Date(t0).toISOString(), pas: 5, n: 12, u: Uint8Array.from(v.map(x => x * 10)) }); const r = A.repPluie(S, c, k), z = [A.resume(S, c, k).join(' / '), [r.m, r.v, r.s].join(' · ')]; A.setP1(null); return z; }, Z = n => Array(n).fill(0), P = (n, x = .6) => Array(n).fill(x);
  let z = radar('26 08:10', [...P(7), ...Z(5)], {}); eq(z[0], 'Encore un peu de pluie. / Accalmie vers 8 h 45.', 'radar : fin dans l’heure'); eq(z[1], 'Accalmie · Vers 8 h 45 · Pluie faible', 'radar : fin, repère');
  z = radar('26 08:10', [...Z(4), ...P(8)], {}); eq(z[0], 'Au sec pour l’instant. / Pluie faible dans 20 min.', 'radar : arrivée'); eq(z[1], 'Pluie · Dans 20 min · Pluie faible', 'radar : arrivée, repère');
  z = radar('26 08:10', P(12), { '26 8-13': .8 }); eq(z[0], 'La pluie continue. / Accalmie vers 13 h.', 'radar plein, fin du modèle'); }
// données manquantes : jamais « au sec »
{ const [S, k] = cas('26 16:45'); S.r = S.r.map(() => null); eq(A.repPluie(S, c, k).v, 'Indisponible', 'pluie absente'); eq(A.resume(S, c, k)[0], 'Prévision indisponible.', 'résumé sans données'); }
// vendredi soir : le week-end, sauf si quelque chose arrive avant
{ const J = (k, rn, hi) => ({ p: { k, j: '' }, rn, sn: 0, hi, lo: 1, conf: '' }), W = (a, b) => ({ week: [J('2026-12-19', a, 6), J('2026-12-20', b, 9)] }), f = o => R('18 17:30', {}, o);
  const w = k => A.paris(Date.UTC(2026, 11, k, 12)).k; const X = (a, b) => ({ week: [{ ...J('', a, 6), p: { k: w(19), j: 'samedi' } }, { ...J('', b, 9), p: { k: w(20), j: 'dimanche' } }] });
  eq(f(X(0, 0)), 'Soirée au sec. / Week-end au sec, jusqu’à 9°.', 'vendredi soir sec'); eq(f(X(0, 8)), 'Soirée au sec. / Samedi au sec, pluie dimanche.', 'vendredi soir, pluie dimanche'); eq(f(X(5, 0)), 'Soirée au sec. / Pluie samedi, dimanche au sec.', 'vendredi soir, pluie samedi');
  eq(R('18 17:30', { '18 20-23': 1 }, X(0, 0)), 'Au sec pour l’instant. / Pluie de 20 h à 23 h.', 'vendredi soir, pluie avant le week-end'); }
const F = process.argv[2];
if (F && fs.existsSync(F)) { const D0 = fs.readFileSync(F, 'utf8'), run = Date.parse(JSON.parse(D0).run);
  for (const h of [2, 5, 9, 13, 16, 19, 21]) { MAINT = run + h * H + 13 * 6e4; for (const k of Object.keys(A.CACHE)) delete A.CACHE[k]; A.setP1(null); A.prepare(JSON.parse(D0)); console.log(`\n--- ${A.paris(MAINT).j} ${A.paris(MAINT).h} h`);
    for (const v of A.V.slice(0, 14)) { try { const S = A.serie(v), k = A.KN(), r = A.repPluie(S, v, k); console.log(`${v.n.padEnd(20)} ${sp(A.resume(S, v, k).join('  /  ')).padEnd(95)} | ${sp([r.m, r.v, r.s].join(' · '))}`); } catch (e) { ko++; console.log(v.n, 'ERREUR', e.stack.split('\n').slice(0, 2).join(' ')); } } } }
console.log(`\n${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
