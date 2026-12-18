// Essai de la neige par modèle dans la fenêtre Scénarios (app.js : s2Jour, s2Phrase, s2MomN ; champ « ne » de m/<dép>.json, collecte.ne_json) :
// « 4 cm » en lavande dans la case du moment et la colonne Pluie, phrase qui nomme les modèles, rien de changé sans neige (critique de Raph du 18/12).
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { s2Jour, s2Phrase, s2MomN, s2cm };\n' + src.slice(p) + '\n}')(G);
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
vrai(p0.includes(`GFS voit de la neige le soir (4${NB}cm), les autres de la pluie : notre prévision reste en pluie.`), 'GFS nommé, moment, chiffre de la case, notre prévision');
vrai(p0.startsWith('Les cinq modèles voient les précipitations') && p1.startsWith('Les cinq modèles voient la pluie'), '« les précipitations » quand un modèle voit de la neige, « la pluie » sinon');
vrai(!/neige/.test(p1), 'sans neige : phrase d’avant');
console.log('3. moments (même règle que fiab_v3._moment_n)');
vrai(JSON.stringify(A.s2MomN([2.3, 6.7, 0, 0])) === '[0,1]' && JSON.stringify(A.s2MomN([.4, .3, 0, 0])) === '[0]' && JSON.stringify(A.s2MomN([0, 0, 0, 0])) === '[]', 'au moins 1 cm, sinon le plus enneigé');
vrai(A.s2cm(.6) === `1${NB}cm` && A.s2cm(4.4) === `4${NB}cm`, 'chiffre des cases : cm entiers, au moins 1');
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok})`); process.exit(ko ? 1 : 0);
