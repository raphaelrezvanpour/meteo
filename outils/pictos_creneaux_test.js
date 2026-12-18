// Essai des pictos de « Les prochains jours » et de la pluie dans l'heure (app.js chargé tel quel dans Node, bouchons pour le navigateur,
// comme outils/ich2_site_test.js) :
// 1. ciel d'un créneau de plusieurs pas = moyenne de ses nuages, avec les bornes de la phrase du jour (ciel7, grp7)
// 2. picto de pluie seulement pour une vraie pluie (quantité x probabilité >= 0,5 mm, vrai7) : jamais sur « sec », plus de goutte de risque sous le ciel
// 3. jour ou nuit d'une ligne (teinte et lune ou soleil) : milieu du créneau (nt7)
// 4. pluie et neige mêlées : une règle (typH) pour la bande heure par heure (colH), l'encart « pluie dans l'heure » (pluie1h) et la phrase du haut (phrase)
// Lancer : node outils/pictos_creneaux_test.js
const fs = require('fs'), path = require('path');
const EXP = ['grp7', 'ciel7', 'cat7', 'ico', 'CIEL', 'JN7', 'vrai7', 'rk7', 'nt7', 'pasK', 'typH', 'colH', 'titPH', 'pluie1h', 'phrase', 'prepare', 'IXC', 'ms', 'setP1H: q => { P1H = q; }'];
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const BOU = mk(), WS = {}, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: () => new Promise(() => {}), localStorage: STO, sessionStorage: STO, location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', origin: 'https://x' } };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1;
  globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + `\n;__PF.v = { ${EXP.join(', ')} };\n` + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
// catégorie de ciel d'un picto (0 soleil … 4 couvert), jour ou nuit
const CATI = { soleil: 0, nuit: 0, passages: 1, nuitpassages: 1, voile: 1, nuitvoile: 1, eclaircies: 2, nuitnuages: 2, tresnuageux: 3, nuittresnuageux: 3, nuages: 4 };
// un jour fabriqué : pas de durée dt (1 h AROME, 3 h mélange), nuages c (0-1), pluie r (mm), pictos i
const jourG = (hr, c, r, i, x = {}) => ({ hr, c, r, i, t: hr.map(() => 5), f: hr.map(() => 5), w: hr.map(() => 10), g: hr.map(() => 20), a: hr.map(() => 180), ...x });

console.log('1. ciel d’un créneau de plusieurs pas : moyenne des nuages (bornes de la phrase du jour)');
{ // Rennes, vendredi 25 (données du 17/12, 15 h UTC) : créneau de 6 h fait des pas de 7 h (26 %) et 10 h (100 %) du mélange de modèles
  const g = jourG([7, 10], [.26, 1], [0, 0], ['nuitpassages', 'nuages'], { dt: [3, 3] }), o = A.grp7(g, [0, 1], 7, 6);
  vrai(o.im === 'eclaircies', `Rennes, ven. 25, 7 h (26 % puis 100 %) : « ${A.CIEL[o.im]} » (moyenne 63 %, la phrase dit « entre soleil et nuages ») ; avant : « Couvert »`);
  vrai(CATI[o.im] === A.cat7((.26 + 1) / 2), 'même catégorie que la phrase du jour (cat7 de la moyenne)'); }
{ // la même moyenne quel que soit l'ordre des pas (avant : le second pas l'emportait toujours à égalité)
  const a = A.grp7(jourG([7, 10], [1, .26], [0, 0], ['nuages', 'passages'], { dt: [3, 3] }), [0, 1], 7, 6).im, b = A.grp7(jourG([7, 10], [.26, 1], [0, 0], ['passages', 'nuages'], { dt: [3, 3] }), [0, 1], 7, 6).im;
  vrai(a === b && a === 'eclaircies', `ordre des pas sans effet : « ${A.CIEL[a]} » / « ${A.CIEL[b]} »`); }
{ // 3 heures AROME : 20 %, 100 %, 100 % -> 73 % « Très nuageux » (avant : l'heure la plus proche de la moyenne, 100 %, « Couvert »)
  const o = A.grp7(jourG([13, 14, 15], [.2, 1, 1], [0, 0, 0], ['passages', 'nuages', 'nuages']), [0, 1, 2], 13, 3);
  vrai(o.im === 'tresnuageux', `3 heures à 20, 100 et 100 % : « ${A.CIEL[o.im]} »`); }
{ // balayage : pour toute paire de pas, le picto a la catégorie de la phrase (cat7 de la moyenne)
  let n = 0, bon = 0; for (let a = 0; a <= 100; a += 3) for (let b = 0; b <= 100; b += 7) { const m = (a + b) / 200, im = A.grp7(jourG([1, 4], [a / 100, b / 100], [0, 0], ['nuit', 'nuit'], { dt: [3, 3] }), [0, 1], 1, 6).im; n++; if (CATI[im] === A.cat7(m)) bon++; }
  vrai(bon === n, `balayage de ${n} paires de nuages : picto de la catégorie de la phrase ${bon}/${n}`); }
{ // brouillard : sur la moitié des pas au moins ; givrant si la plupart le sont
  const b1 = A.grp7(jourG([7, 8, 9], [1, 1, .1], [0, 0, 0], ['brouillard', 'brouillardg', 'soleil']), [0, 1, 2], 7, 3).im,
    b2 = A.grp7(jourG([7, 8, 9], [1, 1, .1], [0, 0, 0], ['brouillardg', 'brouillardg', 'brouillard']), [0, 1, 2], 7, 3).im,
    b3 = A.grp7(jourG([7, 8, 9], [1, .2, .1], [0, 0, 0], ['brouillard', 'passages', 'soleil']), [0, 1, 2], 7, 3).im;
  vrai(b1 === 'brouillard' && b2 === 'brouillardg' && b3 === 'eclaircies', `brouillard 2 pas sur 3 : « ${A.CIEL[b1]} », givrant 3 sur 3 : « ${A.CIEL[b2]} », 1 sur 3 : « ${A.CIEL[b3]} » (moyenne des nuages 43 %)`); }
{ // voile : nuages hauts seuls sur la moitié des pas au moins et moyenne <= 35 %
  const v1 = A.grp7(jourG([10, 11, 12], [.3, .35, .2], [0, 0, 0], ['voile', 'voile', 'passages']), [0, 1, 2], 10, 3).im,
    v2 = A.grp7(jourG([10, 11, 12], [.3, .8, .8], [0, 0, 0], ['voile', 'voile', 'tresnuageux']), [0, 1, 2], 10, 3).im;
  vrai(v1 === 'voile' && v2 === 'eclaircies', `voile : « ${A.CIEL[v1]} » ; voile mais moyenne 63 % : « ${A.CIEL[v2]} »`); }
{ // un seul pas : son picto, inchangé (lune comprise)
  const o = A.grp7(jourG([19], [.6], [0], ['nuitnuages'], { dt: [6] }), [0], 19, 6);
  vrai(o.im === 'nuitnuages', `un seul pas : picto du pas (« ${A.CIEL[o.im]} »)`); }
{ // la nuit : la ligne prend la lune d'après son heure (JN7), le picto de jour du créneau se convertit
  vrai(A.JN7('eclaircies', true) === 'nuitnuages' && A.JN7('nuages', true) === 'nuages', 'nuit : « Éclaircies » devient « Nuageux » (lune), « Couvert » reste « Couvert »'); }

console.log('2. picto de pluie seulement pour une vraie pluie : quantité x probabilité >= 0,5 mm ; jamais sur « sec », jamais de goutte sous le ciel');
const PRE = /neige|mele|pluie|averse|bruine|orage|grele|verglas/;
{ // Cherbourg, vendredi 18, 13 h (données du 17/12) : 16 %, 6 %, 7 % de nuages, 0,1 mm à 15 h (picto « Averses »), risque 50 %
  const o = A.grp7(jourG([13, 14, 15], [.16, .06, .07], [0, 0, .1], ['passages', 'soleil', 'averse'], { pp: [50, 50, 50] }), [0, 1, 2], 13, 3);
  vrai(o.R < .2 && o.im === 'soleil' && !A.rk7(o), `Cherbourg, ven. 18, 13 h (0,1 mm, « sec », 50 %) : « ${A.CIEL[o.im]} », sans goutte ; avant : « Averses »`); }
{ // Rennes, samedi 26, 13 h : pas de 6 h du mélange, 0,2 mm à 50 % -> ciel (« Couvert »), pas « Pluie faible »
  const o = A.grp7(jourG([13], [1], [.2], ['nuages'], { dt: [6], pq: [50] }), [0], 13, 6);
  vrai(!o.vp && o.im === 'nuages', `Rennes, sam. 26, 13 h (0,2 mm, 50 %) : « ${A.CIEL[o.im]} » (version précédente : « Pluie faible »)`); }
{ // Rennes, dimanche 20, 19 h : un seul pas du mélange, 0,6 mm à 70 % (0,42 mm pondérés) : picto du pas « Pluie faible » remplacé par le ciel
  const o = A.grp7(jourG([19], [.73], [.6], ['pluie1'], { dt: [3], pq: [70] }), [0], 19, 3);
  vrai(!o.vp && o.im === 'tresnuageux', `un seul pas sous le seuil (0,6 mm à 70 %) : « ${A.CIEL[o.im]} » (pas le « Pluie faible » du pas)`); }
{ // le seuil : quantité x probabilité >= 0,5 mm (probabilité inconnue : 100 %)
  const T = [[.4, null, false], [.5, null, true], [.6, 80, false], [.7, 80, true], [.9, 50, false], [1, 50, true], [1.9, 25, false], [2, 25, true], [5, 30, true], [.3, 100, false]];
  vrai(T.every(([R, q, v]) => A.vrai7(R, q) === v), 'seuil : ' + T.map(([R, q, v]) => `${String(R).replace('.', ',')} mm à ${q ?? '?'} % ${v ? 'pluie' : 'ciel'}`).join(' ; '));
  const o = A.grp7(jourG([7, 8, 9], [1, 1, 1], [.3, .5, .4], ['pluie1', 'pluie1', 'pluie1'], { pp: [90, 90, 90] }), [0, 1, 2], 7, 3);
  vrai(o.vp && o.im === 'pluie1', `vraie pluie (1,2 mm à 90 %) : garde son picto « ${A.CIEL[o.im]} »`);
  const f = A.grp7(jourG([16, 17, 18], [1, 1, 1], [4, 5, 3], ['pluie2', 'pluie3', 'pluie2'], { pp: [40, 40, 40] }), [0, 1, 2], 16, 3);
  vrai(f.vp && f.im === 'pluie3', `forte pluie peu probable (12 mm à 40 %) : garde « ${A.CIEL[f.im]} »`); }
{ // sous le seuil : ciel moyen, même avec neige ou mêlée ; au-dessus : neige ou mêlée même si les pas n'ont pas de picto de précipitation
  const n = A.grp7(jourG([10], [.7], [.3], ['tresnuageux'], { dt: [3], sn: [.3], ty: [2], pq: [50] }), [0], 10, 3).im, m = A.grp7(jourG([10], [.9], [.6], ['tresnuageux'], { dt: [3], sn: [0], ty: [1] }), [0], 10, 3).im;
  vrai(n === 'tresnuageux' && m === 'mele', `0,3 mm de neige à 50 % : « ${A.CIEL[n]} » ; 0,6 mm de mêlée (probabilité inconnue) : « ${A.CIEL[m]} »`); }
{ // bruine et averses quand aucun pas n'a de picto de pluie mais que le créneau atteint le seuil
  const b = A.grp7(jourG([7, 8, 9], [1, 1, 1], [.09, .09, .09], ['nuages', 'nuages', 'nuages'], { cl: [95, 95, 95], h: [98, 98, 98] }), [0, 1, 2], 7, 3).im;
  vrai(b === 'nuages', `3 heures à 0,09 mm (0,27 mm) sous des nuages bas : « ${A.CIEL[b]} » (sous le seuil)`);
  const a = A.grp7(jourG([7, 10], [.4, .45], [.25, .3], ['eclaircies', 'eclaircies'], { dt: [3, 3] }), [0, 1], 7, 6).im;
  vrai(a === 'averse', `deux pas de 3 h (0,25 + 0,3 mm, ciel qui se découvre) : « ${A.CIEL[a]} »`); }
{ // balayage : jamais de picto de pluie sur « sec » ; picto de pluie exactement quand quantité x probabilité >= 0,5
  let n = 0, bon = 0; const pl = ['averse', 'pluie1', 'bruine', 'neige1', 'mele'], ic = (r, x, ciel) => r >= .1 ? x : ciel;
  for (let a = 0; a <= 100; a += 5) for (let b = 0; b <= 60; b += 5) for (const q of [null, 20, 50, 80, 100]) for (const ia of pl) {
    const g = jourG([7, 8], [.5, 1], [a / 100, b / 100], [ic(a / 100, ia, 'eclaircies'), ic(b / 100, ia, 'nuages')], { pp: [q, q] }), o = A.grp7(g, [0, 1], 7, 3); n++;
    const att = o.R >= .2 && A.vrai7(o.R, q); if (PRE.test(o.im) === att && !(o.R < .2 && PRE.test(o.im))) bon++; else if (n - bon < 4) console.log('    écart', g.r, q, g.i, o.R, o.im); }
  for (let a = 0; a <= 150; a += 5) for (const q of [null, 30, 50, 70, 90]) for (const ia of pl) {
    const o = A.grp7(jourG([19], [.9], [a / 100], [ic(a / 300, ia, 'nuages')], { dt: [3], pq: [q] }), [0], 19, 3); n++;   // pas de 3 h : picto de pluie dès 0,3 mm (ico, f = 3)
    if (PRE.test(o.im) === (o.R >= .2 && A.vrai7(o.R, q))) bon++; else if (n - bon < 4) console.log('    écart (un pas)', a / 100, q, o.im); }
  vrai(bon === n, `balayage de ${n} créneaux : picto de pluie <=> vraie pluie, jamais sur « sec » ${bon}/${n}`); }
{ // plus de goutte de risque sous le picto du ciel (Rennes, samedi 26 : nuage + goutte à 7 h, lune + goutte à 19 h)
  vrai(A.rk7({ R: 0, rq: 80, t: 5 }) === null && A.rk7({ R: .1, rq: 50, t: 0 }) === null, 'risque sans pluie prévue : plus de petite goutte ni de flocon sous le picto (le % reste écrit dans la ligne pluie)'); }

console.log('3. jour ou nuit d’une ligne : milieu du créneau (teinte et picto)');
{ const nu = [8.9, 17.1];   // Rennes en décembre : lever 8 h 54, coucher 17 h 06
  const L = [{ h: 1, st: 6, m: 4 }, { h: 7, st: 6, m: 10 }, { h: 13, st: 6, m: 16 }, { h: 19, st: 6, m: 22 }], n = L.map(o => A.nt7(o, nu));
  vrai(n.join() === 'true,false,false,true', `créneaux de 6 h (1, 7, 13, 19 h) : ${n.map(x => x ? 'nuit' : 'jour').join(', ')} (7 h–13 h : milieu 10 h, jour)`);
  const L3 = [7, 10, 13, 16].map(h => ({ h, st: 3, m: h + 1.5 })), n3 = L3.map(o => A.nt7(o, nu));
  vrai(n3.join() === 'true,false,false,true', `créneaux de 3 h (7, 10, 13, 16 h) : ${n3.map(x => x ? 'nuit' : 'jour').join(', ')} (7 h–10 h : milieu 8 h 30, avant le lever ; 16 h–19 h : milieu 17 h 30, après le coucher)`);
  vrai(A.JN7('eclaircies', A.nt7({ h: 7, st: 6, m: 10 }, nu)) === 'eclaircies', 'Rennes, ven. 25, 7 h (7 h–13 h) : « Éclaircies » avec le soleil (avant : la lune)');
  const P = A.pasK({ hr: Array.from({ length: 24 }, (_, k) => k), dt: null }, 3);
  vrai(P[0].h === 1 && P[0].m === 2 && P[1].m === 5.5 && P[7].m === 23.5, `milieu des créneaux AROME : 1 h (0 h–4 h) -> ${P[0].m} h, 4 h -> ${P[1].m} h, 22 h -> ${P[7].m} h`); }

console.log('4. pluie et neige mêlées : bande, encart et phrase du haut disent la même chose (typH)');
{ // Font-Romeu, 18/12 à 2 h (données du 17/12) : heures de 2 h à 5 h, r = 0,2 / 0,3 / 0,1 / 0,1 mm, neige 0,1 / 0,2 / 0,1 / 0,05, type 1 / 1 / 2 / 1
  const S = { r: [.2, .3, .1, .1, 0, 0], n: [.1, .2, .1, .05, 0, 0], ty: [1, 1, 2, 1, null, null], vg: Array(6).fill(false), pf: Array(6).fill(null), tt: Array(6).fill(.3), h: Array(6).fill(95) };
  vrai([0, 1, 2, 3].map(k => A.typH(S, k)).join() === '1,1,2,1', 'type de chaque heure = s.ty (1 mêlée, 2 neige)');
  const c3 = A.colH(S, 1, 1), c4 = A.colH(S, 2, 2);
  vrai(c3[1] === false && c4[1] === true, `bande : 3 h mêlée (2/3 de neige) en bleu, mm d'eau (avant : violet) ; 4 h neige en violet`);
  const c34 = A.colH(S, 1, 3), c23 = A.colH(S, 2, 3), W = { r: [.3, .1], n: [.3, .05], ty: [2, 1] }, cW = A.colH(W, 0, 1);
  vrai(c34[1] === false && c23[1] === false && cW[1] === true, 'colonnes de plusieurs heures : violet seulement si les heures de neige font plus de la moitié de l’eau (0,1 sur 0,5 : bleu ; moitié : bleu ; 0,3 sur 0,4 : violet)');
  const V = { vg: [true], ty: [1], r: [1], n: [.5] };
  vrai(A.typH(V, 0) === 0, 'pluie verglaçante : comptée en pluie');
  const X = { r: [0], n: [0], ty: [null], pf: [null], tt: [-1], h: [90] }, Y = { r: [0], n: [0], ty: [null], pf: [.8], tt: [3], h: [90] }, Z = { r: [0], n: [0], ty: [null], pf: [null], tt: [4], h: [90] };
  vrai(A.typH(X, 0) === 2 && A.typH(Y, 0) === 2 && A.typH(Z, 0) === 0, 'heure sans type (modèle sec) : thermomètre mouillé ou AROME-PI, comme avant'); }
{ // titres de l'encart
  vrai(A.titPH({ me: true, it: 'faible' }) === 'Pluie et neige mêlées' && A.titPH({ me: true, it: 'modérée' }) === 'Pluie et neige mêlées modérées' && A.titPH({ me: false, mot: 'Pluie', it: 'faible' }) === 'Pluie faible' && A.titPH({ mot: 'Neige', it: 'forte' }) === 'Neige forte',
    'titres : « Pluie et neige mêlées », « … mêlées modérées », « Pluie faible », « Neige forte »'); }
{ // encart et phrase sur une série fabriquée : radar « pluie dans 20 min », heure en cours mêlée, neige ou pluie
  const h0 = Math.floor(Date.now() / 36e5) * 36e5; A.prepare({ run: new Date(h0 - 36e5).toISOString(), heures: 60 });
  const k0 = Math.round((Date.now() - A.ms(0)) / 36e5), M = [0, 0, 0, 0, 5, 10, 15, 10, 5, 5, 0, 0], u = new Uint8Array(12); M.forEach((x, j) => { u[j] = x; });
  A.setP1H({ t: new Date(Date.now() - 15 * 6e4).toISOString(), pas: 5, n: 12, debut: 5, u }); A.IXC.essai = 0;
  const c = { id: 'essai', n: 'Essai', la: 42.5, lo: 2, com: { z: 1800 } }, N0 = 59, Z = v => Array(N0).fill(v);
  const serie = ty => { const S = { r: Z(0), n: Z(0), ty: Z(null), vg: Z(false), pf: Z(null), tt: Z(.3), h: Z(95), c: Z(1), g: Z(20), w: Z(10), or: Z(0), pp: Z(null), i: Z('nuages'), ra: Z(false), t: Z(0) };
    [[0, .2], [1, .3], [2, .1], [3, .1]].forEach(([d, r]) => { const k = k0 + d; S.r[k] = r; S.ty[k] = ty; S.n[k] = r * [0, .5, 1][ty]; S.i[k] = ['pluie1', 'mele', 'neige1'][ty]; }); return S; };
  const res = [0, 1, 2].map(ty => { const S = serie(ty), p = A.pluie1h(c, S, k0); let ph = ''; try { ph = A.phrase(S, c, k0); } catch (e) { ph = 'ERREUR ' + e.message; } return { p, ph, col: A.colH(S, k0 + 1, k0 + 1)[1] }; });
  res.forEach((x, ty) => console.log(`    type ${ty} : encart « ${x.p && x.p.tx} … », phrase « ${x.ph} », bande ${x.col ? 'violet' : 'bleu'}`));
  const [P0, P1, P2] = res;
  vrai(P1.p && P1.p.me && !P1.p.ne && P1.p.tx === 'Pluie et neige mêlées', 'mêlée : encart « Pluie et neige mêlées » (avant : « Pluie faible »)');
  vrai(/^Pluie et neige mêlées dans \d+\s?min/.test(P1.ph.replace(/\u202f/g, ' ')), 'mêlée : phrase « Pluie et neige mêlées dans N min » (avant : « La pluie arrive dans 20 min »)');
  vrai(!P1.col, 'mêlée : bande en bleu (mm d’eau)');
  vrai(P0.p.tx === 'Pluie faible' && /^La pluie arrive dans/.test(P0.ph) && !P0.col, 'pluie : « Pluie faible », « La pluie arrive dans … », bleu (inchangé)');
  vrai(P2.p.tx === 'Neige faible' && P2.p.ne && P2.col, 'neige : encart « Neige faible », bande violette (inchangé)'); }

console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok})`); process.exit(ko ? 1 : 0);
