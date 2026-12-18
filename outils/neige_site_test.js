// Essai de la neige par modèle dans la fenêtre Scénarios (app.js : s2Jour, s2Phrase, s2MomN ; champ « ne » de m/<dép>.json, collecte.ne_json) :
// neige en lavande dans la case du moment et la colonne Pluie, phrase qui nomme les modèles, rien de changé sans neige (critique de Raph du 18/12).
// 18/12 (soir) : plus de cm affichés, l'eau de la neige en mm (« 5 mm d’eau ») ; « voit la neige » toujours dès 1 cm (champ ne de la collecte).
// Lancer : node outils/neige_site_test.js   (app.js chargé tel quel dans Node, bouchons pour le navigateur, comme outils/scenarios_test.js)
const fs = require('fs'), path = require('path');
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { s2Jour, s2Phrase, s2MomN, s2n, s2nP, s2Sep, s2NousN, s2NeV };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
// Saint-Pierre-de-Chartreuse, dimanche 20 (chiffres publiés) ; commune 0 : GFS voit 4 cm le soir ; commune 1 : personne (champ « ne » à null)
const D = '2026-12-20', u = [2, 10], NB = '\u00a0';
const P5 = { ifs: [.5, 1.8, 3, 4.5], arp: [1.7, 1.1, 2.5, 6], icon: [.6, 4.5, 5.5, 5], ch2: [0, .7, 6, 5.5], gfs: [2.5, 0, 2.5, 5] }, DN = { ifs: [-3, -2], arp: [-2, 1], icon: [0, -1], ch2: [-1, 0], gfs: [0, -3] };
const mods = ['ifs', 'arp', 'icon', 'gfs', 'ch2'];
const x = mods.map(k => [[DN[k][0], DN[k][0]], [DN[k][1], DN[k][1]], ...[0, 1, 2, 3].map(q => [Math.round(P5[k][q] * 10), Math.round(P5[k][q] * 10)])]);
const M = { v: 1, u, jours: [D], mode: ['j'], nh: [0], ens: [[0, 0, 0]], fi: [null], c2: [30, 30], mods: [mods], x: [x],
  ne: [[null, null, null, [[0, null], [0, null], [0, null], [40, null]], null]] };
const J0 = A.s2Jour({ M, row: 0 }, D), J1 = A.s2Jour({ M, row: 1 }, D), g = J0.mods.find(m => m.k === 'gfs');
const d = { R: 11, rn: 11, sn: 0, lo: 1, hi: 5, v: null };
console.log('1. lecture du champ « ne »');
vrai(g.cm === 4 && g.ne && g.ne[3] === 4 && g.ne.slice(0, 3).every(v => v === 0), `GFS : 4 cm le soir (${g.ne})`);
vrai(J0.mods.filter(m => m.k !== 'gfs').every(m => m.cm === 0 && m.ne === null), 'les autres modèles : pas de neige');
vrai(J1.mods.every(m => m.cm === 0 && m.ne === null), 'commune sans valeur (null) : pas de neige');
const M2 = { ...M, ne: undefined }; delete M2.ne; const J2 = A.s2Jour({ M: M2, row: 0 }, D);
vrai(J2.mods.every(m => m.cm === 0 && m.ne === null), 'fichier d’avant le 18/12 (sans « ne ») : rien ne change');
const M3 = { ...M, ne: [[null, null, null, [[0], [0], [0], [6]], null]] }; const J3 = A.s2Jour({ M: M3, row: 0 }, D);
vrai(J3.mods.every(m => m.cm === 0), 'GFS à 0,6 cm dans la journée : pas montré (seuil de 1 cm, comme la fiabilité)');
console.log('2. phrase');
const nous = [.7, 1.1, 3.5, 5.2], p0 = A.s2Phrase(J0, d, nous), p1 = A.s2Phrase(J1, d, nous);
console.log('    avec neige : ' + p0); console.log('    sans       : ' + p1);
vrai(p0.includes(`GFS voit de la neige le soir (5${NB}mm${NB}d’eau, et 5${NB}mm de pluie), les autres seulement de la pluie : notre prévision reste en pluie.`), 'GFS nommé, moment, chiffres de sa ligne (5 mm + 5 mm), notre prévision');
vrai(p0.includes(`Notre prévision : 11${NB}mm d’eau en tout, entre les modèles.`) && p1.includes(`Notre prévision : 11${NB}mm, entre les modèles.`), '« d’eau en tout » seulement quand le tableau montre de la neige');
vrai(p0.startsWith('Les cinq modèles voient les précipitations') && p1.startsWith('Les cinq modèles voient la pluie'), '« les précipitations » quand un modèle voit de la neige, « la pluie » sinon');
vrai(!/neige/.test(p1), 'sans neige : phrase d’avant');
console.log('3. moments (même règle que fiab_v3._moment_n)');
vrai(JSON.stringify(A.s2MomN([2.3, 6.7, 0, 0])) === '[0,1]' && JSON.stringify(A.s2MomN([.4, .3, 0, 0])) === '[0]' && JSON.stringify(A.s2MomN([0, 0, 0, 0])) === '[]', 'au moins 1 cm, sinon le plus enneigé');
vrai(A.s2n(.6) === `0,6${NB}mm${NB}d’eau` && A.s2n(4.4) === `4,4${NB}mm${NB}d’eau` && A.s2n(12.4) === `12${NB}mm${NB}d’eau`, 'chiffre de la phrase : mm d’eau, comme la pluie (dixième sous 10 mm)');
vrai(A.s2nP(.6) === `moins de 1${NB}mm${NB}d’eau` && A.s2nP(2.7) === `2,7${NB}mm${NB}d’eau`, '« moins de 1 mm d’eau » sous 1 mm');
console.log('4. pluie et neige séparées (demande de Raph du 18/12)');
// GFS de Saint-Pierre-de-Chartreuse, mardi 22 (données publiées le 18/12) : eau 1 / 6,5 / 3 / 0,8 mm, neige 0,8 / 2,7 / 0,9 / 0,7 cm, mini 2° sous le mélange
const Mg = { ...M, x: [x.map((X, i) => mods[i] === 'gfs' ? [[0, 0], [-4, -4], [10, 10], [65, 65], [30, 30], [8, 8]] : X)], ne: [[null, null, null, [[8, 0], [27, 0], [9, 0], [7, 0]], null]] };
const Jg = A.s2Jour({ M: Mg, row: 0 }, D), gg = Jg.mods.find(m => m.k === 'gfs'), dg = { R: 30, rn: 20, sn: 7, lo: 0, hi: 2, v: null }, Sg = A.s2Sep(gg, dg);
console.log(`    GFS : pluie ${Sg.pl.map(v => v.toFixed(1))}, neige ${Sg.ne.map(v => v.toFixed(1))}, total ${Sg.r.toFixed(1)} mm + ${Sg.sn.toFixed(1)} mm en neige, eau ${Sg.e.toFixed(1)} mm`);
vrai(Sg.pl[0] === 0 && Sg.pl[3] === 0 && Sg.pl[1] > 2.5 && Sg.pl[1] < 4 && Sg.pl[2] > 1 && Sg.pl[2] < 2.5, 'nuit et soir tout en neige, matin et après-midi mélangés (eau 6,5 mm pour 2,7 cm : au plus 3,6 mm de neige)');
vrai(Math.abs(Sg.r - Sg.pl.reduce((a, v) => a + v, 0)) < 1e-9 && Math.abs(Sg.e - 11.3) < 1e-9, 'total de pluie = somme des cases ; eau totale gardée');
vrai(Sg.pl.every((v, q) => Math.abs(v + Sg.ne[q] - [1, 6.5, 3, .8][q]) < 1e-9) && Math.abs(Sg.r + Sg.sn - Sg.e) < 1e-9, 'pluie + neige (mm) = eau du moment, et du jour');
const Mt = { ...M, ne: [[null, null, null, [[0], [0], [0], [6]], null]] };   // 0,6 cm le soir dans 5 mm de pluie : pas montré
vrai(A.s2Jour({ M: Mt, row: 0 }, D).mods.find(m => m.k === 'gfs').cm === 0, 'un peu de neige dans beaucoup de pluie : pas montré');
const Mv = { ...M, x: [x.map((X, i) => mods[i] === 'icon' ? [[0, 0], [0, 0], [4, 4], [3, 3], [1, 1], [0, 0]] : X)], ne: [[null, null, [[4], [3], [1], [0]], null, null]] };   // Val-d'Isère, 21/12 : ICON 0,8 cm pour 0,8 mm
const Iv = A.s2Jour({ M: Mv, row: 0 }, D).mods.find(m => m.k === 'icon');
vrai(Iv.cm > .7 && Iv.cm < .9 && Iv.ne, 'sous 1 cm mais surtout de la neige : montré en neige (ICON à Val-d’Isère, 21/12)');
const Mn = { ...Mg, nw: [[null, null, null, [[10, 0], [35, 0], [12, 0], [8, 0]], null]] }, Sn_ = A.s2Sep(A.s2Jour({ M: Mn, row: 0 }, D).mods.find(m => m.k === 'gfs'), dg);
vrai(Math.abs(Sn_.pl[1] - 3) < 1e-6 && Sn_.pl[0] === 0, 'champ nw de la collecte (eau de la neige) pris tel quel quand il existe');
// notre prévision : mêmes pas que l'en-tête (g.ns : pas des créneaux de neige du tableau, 18/12), rangés par moment, en mm d'eau
const gv = { hr: [1, 4, 7, 10, 13, 16, 19, 22], dt: [3, 3, 3, 3, 3, 3, 3, 3], r: [3, 3, 8, 7, 4, 5, 1, 0], sn: [0, .4, 0, 0, 4, 5, 1, 0], ns: [false, false, false, false, true, true, true, false] };
const NN = A.s2NousN({ v: gv, R: 31, rn: 21, sn: 10 });
vrai(JSON.stringify(NN.pl.map(v => +v.toFixed(1))) === '[6,15,0,0]' && JSON.stringify(NN.ne.map(v => +v.toFixed(1))) === '[0,0,9,1]' && NN.r === 21 && NN.sn === 10, 'notre prévision : pluie et neige (mm) par moment, totaux de l’en-tête, somme des moments = en-tête');
vrai(A.s2NousN({ v: gv, R: 31, rn: 30.6, sn: .4 }) === null, 'notre prévision sous 0,7 mm de neige (0,5 cm avant, « quelques flocons ») : ligne en eau, comme avant');
vrai(A.s2NeV(5, .3) && !A.s2NeV(5, .1) && A.s2NeV(0, .27) && !A.s2NeV(0, .2), 'case : neige montrée dès 0,27 mm d’eau (0,2 cm avant)');
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok})`); process.exit(ko ? 1 : 0);
