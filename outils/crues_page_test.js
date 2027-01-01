// Tests des règles de la page « Crues et rivières » (site/pages/crues.js) : node outils/crues_page_test.js
// noms, recherche (accents, espaces, tirets, homonymes), ordre amont → aval, débit de saison, séries à trous ; et les fichiers fixes de site/rivieres/.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'site'), lit = f => JSON.parse(fs.readFileSync(path.join(R, 'rivieres', f), 'utf8'));
let n = 0, ko = 0; const eq = (a, b, t) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('KO', t, '\n  attendu', JSON.stringify(b), '\n  obtenu ', JSON.stringify(a)); } }, vrai = (c, t) => eq(!!c, true, t);
global.window = { EMB_ESSAI: {} }; global.matchMedia = () => ({ matches: true }); global.Path2D = class { moveTo() {} lineTo() {} };
const PZ = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hour12: false });
const paris = ms => { const o = {}; for (const p of PZ.formatToParts(new Date(ms))) o[p.type] = p.value; return { h: +o.hour % 24, j: o.weekday, d: +o.day, m: o.month, k: o.day + o.month }; };
require(path.join(R, 'pages', 'crues.js')); window.EMB_PAGES.crues({ html: () => null, useState: x => [x, () => {}], useEffect() {}, useRef: x => ({ current: x }), NB: '\u00a0', fr: s => String(s).replace('.', ','), paris, useMob: () => false, img: (a, b) => a + '/' + b });
const C = window.EMB_ESSAI.crues, RS = lit('reseau.json'), I = lit('stations.json'), F = lit('france.json');
// noms
const s = (c, nn, r, l) => ({ c, n: nn, r, l, p: 'FR' });
eq(C.nomSt(s('a', "L'Isère à Grenoble [Bastille]")), 'L’Isère à Grenoble', 'crochets retirés'); eq(C.rivSt(s('a', 'Le Guiers Vif à Saint-Christophe-sur-Guiers [Pont Saint-Martin]')), 'Le Guiers Vif', 'rivière'); eq(C.lieuSt(s('a', "L'Isère au Cheylas - DREAL")), 'Le Cheylas', '« au » → « Le »'); eq(C.lieuSt(s('a', 'Le Gelon à la Rochette')), 'La Rochette', 'majuscule');
eq(C.cmT(-.218), '−22\u00a0cm', 'baisse'); eq(C.cmT(.001), '0\u00a0cm', 'zéro sans signe');
// recherche
const V = { la: 45.342, lo: 5.815 }, ch = (q, v) => C.cherche(I, q, v).map(x => x[0]);
vrai(ch('guiers', V).slice(0, 3).includes('V150401002'), 'Guiers'); eq(ch('guiers', V)[0], 'V150401002', 'Guiers : la plus proche d’abord'); ['saint laurent du pont', 'Saint-Laurent-du-Pont', 'st laurent du pont', 'saintlaurentdupont', 'SAINT LAURENT DU PONT'].forEach(q => eq(ch(q, V)[0], 'V150401002', 'recherche « ' + q + ' »')); vrai(ch('isere grenoble').includes('W141001001'), 'sans accent'); eq(ch('a').length, 0, 'une lettre : rien'); eq(ch('zzzzqq').length, 0, 'inconnu : rien');
// amont → aval
const tous = new Set(I.map(x => x[0])), g = C.fil(RS, 'V150401002', tous).map(x => x.c); vrai(g.indexOf('V150401002') < g.indexOf('V151501001') && g.indexOf('V151501001') < g.indexOf('V153402002'), 'Guiers : Saint-Laurent, puis le Guiers Vif, puis Belmont'); eq(C.fil(RS, 'V150401002', tous).find(x => x.c === 'V151501001').br, 'Le Guiers Vif', 'affluent signalé');
const is = C.fil(RS, 'W141001001', tous).filter(x => !x.br && !x.apres).map(x => RS.st[x.c]); vrai(is.length > 2 && is.every((x, i) => x[0] === 'W---0000' && (!i || x[1] >= is[i - 1][1])), 'Isère : même cours d’eau, distances croissantes'); eq(C.fil(RS, 'inconnue', tous), null, 'station sans cours d’eau : rien');
for (const c of Object.keys(RS.st)) { const f = C.fil(RS, c, tous); if (f) { const k = f.filter(x => !x.br && !x.apres).map(x => x.k); if (k.some((x, i) => i && x < k[i - 1]) || !f.some(x => x.c === c)) { eq(c, 'ordre', 'ordre amont aval de ' + c); break; } } } n++;
// débit de saison : classes et curseur
const Q = [1, 2, 3, 5, 9]; eq([.5, 1.5, 2, 5, 7, 12].map(q => C.classeQ(q, Q)), [0, 1, 2, 2, 3, 4], 'classes'); eq(C.classeQ(null, Q), null, 'sans débit'); eq(C.classeQ(3, null), null, 'sans historique'); vrai([.1, 1.5, 3, 7, 50].map(q => C.placeQ(q, Q)).every((x, i, L) => x >= 2 && x <= 98 && (!i || x > L[i - 1])), 'curseur croissant'); vrai(C.placeQ(3, Q) > 40 && C.placeQ(3, Q) < 60, 'médiane dans la case du milieu');
// séries : trous gardés, dernière mesure en bout de courbe
const ser = C.serie48({ p: 'FR', h: 1.5, t: '2027-01-01T13:30Z', h0: '2027-01-01T13:00Z', nh: 4, hs: [1, null, 1.2, 1.3] }, false); eq(ser.map(x => x[1]), [1, 1.2, 1.3, 1.5].filter((x, i) => i !== 2 || ser.length === 4), 'trou non comblé, dernière mesure ajoutée'); vrai(ser.every((x, i) => !i || x[0] > ser[i - 1][0]), 'temps croissants'); eq(C.serie48({ p: 'FR', hs: null, t: null }, false), [], 'station vide');
// marée et éclusées : reconnues ; une crue ou de petites ondulations, non
const sin = (a, n) => Array.from({ length: 50 }, (_, i) => +(3 + a * Math.sin(i / 12.4 * 2 * Math.PI)).toFixed(2)); vrai(C.vaEtVient({ hs: sin(1.5) }), 'marée'); vrai(!C.vaEtVient({ hs: sin(.08) }), 'ondulations'); vrai(!C.vaEtVient({ hs: sin(0).map((x, i) => i < 20 ? x + i * .1 : x + 2 - (i - 20) * .05) }), 'crue'); vrai(C.vaEtVient({ marin: true }), 'marégraphe');
// fichiers fixes
vrai(I.length > 3000, 'index des stations'); vrai(F.tr.length > 300 && F.pose.length > .9 * F.tr.length, 'tronçons posés'); eq(F.dep.length, 96, 'départements'); vrai(lit('villes.json').every((v, i, L) => !i || v[3] <= L[i - 1][3]), 'villes de la plus grande à la plus petite');
for (const d of ['geo', 'saison']) vrai(fs.readdirSync(path.join(R, 'rivieres', d)).length > 90, d); const S = lit('saison/45_5.json').V150401002[0]; vrai(S.slice(0, 5).every((x, i, L) => !i || x >= L[i - 1]) && S[5] >= 8, 'centiles croissants, 8 ans au moins');
// rien de la maquette dans la page livrée
const src = fs.readFileSync(path.join(R, 'pages', 'crues.js'), 'utf8'); vrai(!/simul|Scénario|miniMap|forecastIds|prototype/i.test(src), 'aucune donnée de démonstration'); vrai(!/innerHTML|insertAdjacentHTML|dangerouslySet/.test(src), 'aucune injection de HTML');
console.log(ko ? `${ko} erreur(s) sur ${n}` : `crues_page_test : ${n} vérifications, tout est bon`); process.exit(ko ? 1 : 0);
