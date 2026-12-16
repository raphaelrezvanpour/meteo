// Essai des scénarios d'un jour peu sûr (app.js : scenarios, scPourquoi1) : jamais de bouton pour un seul scénario, et l'incertitude expliquée autrement.
// Lancer : node outils/scenarios_test.js [dossier gefs]   (dossier facultatif : index.json + panache/<i>_<j>.bin de la branche modeles,
// ajoute le cas réel de Saint-Pierre-de-Chartreuse, vendredi 25/12/2026, run GEFS du 16/12 06 UTC)
// app.js est chargé tel quel dans Node (bouchons pour le navigateur, comme outils/pluie_forte_test.js).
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { scenarios, scPourquoi1, setT0: v => { T0 = v; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
// jour i = 8 : vendredi 25/12 (premier pas affiché le 16/12 à 13 h UTC, comme la collecte de 16:14)
A.setT0(Date.parse('2026-12-16T13:00:00Z'));
const RUN = Date.parse('2026-12-16T06:00:00Z'), ECH = Array.from({ length: 64 }, (_, k) => 6 * (k + 1)), T = ECH.map(h => RUN + h * 36e5);
// faux ensemble : 31 versions ; t2 : cycle du jour + écart propre à chaque version ; pluie de 6 h sur le jour choisi pour les versions « humides »
const faux = ({ ecart, humides = [], mm = .6, t850 = -3 }) => ({ run: RUN, T, M: 31,
  t2: m => T.map(t => { const h = new Date(t).getUTCHours(); return -1 + 2.5 * Math.sin((h - 9) / 24 * 2 * Math.PI) + ecart * (m / 15 - 1); }),
  t850: () => T.map(() => t850), p6: m => T.map(t => humides.includes(m) && t > Date.parse('2026-12-25T00:00:00Z') && t <= Date.parse('2026-12-26T00:00:00Z') ? mm : 0) });
const d = { hi: 1, lo: -3, rn: 0, sn: 0, p: { j: 'vendredi', d: 25 } };

console.log('1. un seul type de temps, températures très étalées, 5 versions sur 31 avec un peu de neige (cas du 25/12)');
let R = A.scenarios(faux({ ecart: 4, humides: [0, 1, 2, 3, 4] }), d, 8), w = A.scPourquoi1(R);
vrai(R.S.length === 1 && R.S[0].k === 'sec', `un seul scénario « ${R.S[0].t} » (pas de bouton) ; les versions humides, moins de 15 %, sont regroupées`);
vrai(/^L’incertitude porte sur la température : mini de −?\d+ à −?\d+°, maxi de −?\d+ à −?\d+° selon les versions/.test(w), `explication : « ${w} »`);
vrai(/5 versions sur 31 donnent un peu de neige\.$/.test(w), 'les 5 versions neigeuses sont dites');

console.log('2. un seul type de temps, versions serrées : le doute vient de l\'ensemble européen');
R = A.scenarios(faux({ ecart: .4 }), d, 8); w = A.scPourquoi1(R);
vrai(R.S.length === 1 && /ensemble européen/.test(w) && !/température/.test(w), `« ${w} »`);

console.log('3. pluie pour la moitié des versions : deux scénarios, le bouton reste');
R = A.scenarios(faux({ ecart: .4, humides: Array.from({ length: 15 }, (_, k) => k), mm: 3, t850: 3 }), { ...d, hi: 6, lo: 2 }, 8);
vrai(R.S.length === 2 && R.S.some(s => s.k === 'sec') && R.S.some(s => s.k === 'pluie'), `${R.S.length} scénarios : ${R.S.map(s => `${s.t} ${s.pc} %`).join(' / ')}`);

console.log('4. un seul scénario de pluie, 4 versions sèches : « 4 versions sur 31 restent sèches »');
R = A.scenarios(faux({ ecart: .4, humides: Array.from({ length: 27 }, (_, k) => k + 4), mm: 3, t850: 3 }), { ...d, hi: 6, lo: 2, rn: 12 }, 8); w = A.scPourquoi1(R);
vrai(R.S.length === 1 && R.S[0].k === 'pluie' && /^4 versions sur 31 restent sèches\.$/.test(w), `« ${w} »`);

// cas réel, si le dossier des panaches est donné
const dos = process.argv[2];
if (dos && fs.existsSync(path.join(dos, 'index.json'))) {
  console.log('5. cas réel : Saint-Pierre-de-Chartreuse, vendredi 25/12 (fiabilité « incertain · 36 % » sur le site)');
  const IX = JSON.parse(fs.readFileSync(path.join(dos, 'index.json'))), P = IX.panache, la = 45.3418, lo = 5.816;
  const fi = (P.nord - la) / P.pas, fj = (lo - P.ouest) / P.pas, i0 = Math.floor(fi), j0 = Math.floor(fj), a = fi - i0, b = fj - j0;
  const C = [[i0, j0], [i0, j0 + 1], [i0 + 1, j0], [i0 + 1, j0 + 1]].map(([i, j]) => { const x = fs.readFileSync(path.join(dos, 'panache', `${i}_${j}.bin`)); return new Int16Array(x.buffer, x.byteOffset, x.length / 2); });
  const wt = [(1 - a) * (1 - b), (1 - a) * b, a * (1 - b), a * b], E = P.echeances.length, M = P.membres;
  const v = (c, m, e) => { let t = 0, s = 0; for (let k = 0; k < 4; k++) { const x = C[k][(c * M + m) * E + e]; if (x !== P.manquant) { t += x * wt[k]; s += wt[k]; } } return s ? t / s * P.echelle : NaN; };
  const run = Date.parse(IX.run), TT = P.echeances.map(h => run + h * 36e5);
  const G = { run, T: TT, M, t850: m => TT.map((_, e) => v(0, m, e)), t2: m => TT.map((_, e) => v(1, m, e)), p6: m => TT.map((_, e) => v(2, m, e)) };
  R = A.scenarios(G, d, 8); w = A.scPourquoi1(R);
  vrai(R.S.length === 1, `un seul scénario (« ${R.S[0].t} ») : plus de bouton « Scénarios » vide`);
  vrai(/température/.test(w) && /versions sur 31 donnent un peu de neige/.test(w), `« ${w} »`);
  R = A.scenarios(G, { hi: 3, lo: 0, rn: 1.2, sn: .2, p: { j: 'samedi', d: 26 } }, 9);
  vrai(R.S.length === 2, `samedi 26 : ${R.S.length} scénarios (${R.S.map(s => `${s.t} ${s.pc} %`).join(' / ')}), le bouton reste`);
}
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok} vérifications)`); process.exit(ko ? 1 : 0);
