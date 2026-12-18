// Essai de la règle pluie / neige des versions des ensembles (app.js : scPart, scPartM, scenarios, scEnsNe), 18/12.
// Lancer : node outils/scenarios_neige_test.js [dossier ens]   (dossier facultatif : index.json + panache/<i>_<j>.bin de la branche modeles, run du
// 18/12 00 UTC : ajoute le cas réel vu par Raph, Le Grand-Bornand à 1 800 m, mercredi 23/12, « 15 % Pluie le soir » par −4 / −10 °C)
const fs = require('fs'), path = require('path');
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const BOU = mk(), WS = {}, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: () => new Promise(() => {}), localStorage: STO, sessionStorage: STO, location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', origin: 'https://x' } };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1; globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { scenarios, scPart, scPartM, scEnsNe, setT0: v => { T0 = v; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v; };
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
const NOM = ['pluie', 'mêlée', 'neige'], nom = f => f >= .75 ? 'neige' : f >= .25 ? 'mêlée' : 'pluie';

console.log('1. une tranche : la température AU LIEU décide, t850 seulement pour un lieu nettement sous 850 hPa');
const C1 = [   // [z, température au lieu, t850, mm en 6 h, attendu, pourquoi]
  [1800, -4, 2, 6, 'neige', 'cas de Raph : 1 800 m, −4 °C, air doux (+2 °C) à 850 hPa, SOUS le lieu'],
  [2500, -8, 3, 6, 'neige', '2 500 m, −8 °C'],
  [1800, 3.5, 4, 6, 'pluie', '1 800 m, +3,5 °C : pluie (redoux en altitude)'],
  [1800, 1.5, 3, 6, 'neige', '1 800 m, +1,5 °C : iso 0 à ~2 030 m, neige à 70 % dès ~1 650 m (iso 0 − 375 m) : neige, comme Heure par heure'],
  [900, 0, -4, 6, 'neige', '900 m, 0 °C, −4 °C à 850 hPa'],
  [900, 3, 1, 6, 'pluie', '900 m, +3 °C, +1 °C à 850 hPa (iso 0 ~1 600 m)'],
  [200, 5, -3, 6, 'pluie', '200 m, +5 °C'],
  [200, -1, 3, 6, 'pluie', '200 m, −1 °C sous +3 °C à 850 hPa : la neige fond en tombant (pluie, verglaçante), pas de neige'],
  [200, 0, -6, 6, 'neige', '200 m, 0 °C, −6 °C à 850 hPa'],
  [200, 1.5, -5, 2, 'neige', '200 m, +1,5 °C, −5 °C à 850 hPa : iso 0 vers 540 m, neige à 70 % dès ~240 m, le lieu dans la bande ou au-dessus'],
];
for (const [z, tz, t8, p, att, txt] of C1) { const f = A.scPart(tz, t8, p, z); vrai(nom(f) === att, `${txt} → ${nom(f)} (part ${f})`); }

console.log('2. part de neige du modèle (4e champ), ramenée au lieu par l\'écart de température oT');
vrai(A.scPartM(1, 0, 0) === 1, 'isothermie : le modèle voit 100 % de neige à son altitude, lieu à la même température (oT 0), la règle disait pluie → neige');
vrai(A.scPartM(0, 1, -5) === 1, 'lieu 5 °C plus froid que le modèle (1 800 m) : le modèle voit de la pluie chez lui, la règle au lieu (neige) décide');
vrai(A.scPartM(0, 1, 0) === 0, 'même température : pluie chez le modèle → pluie au lieu, même si la règle disait neige');
vrai(nom(A.scPartM(1, 0, 3)) === 'mêlée', 'lieu 3 °C plus doux (vallée sous le relief du modèle) : neige du modèle → au plus mêlée au lieu (' + A.scPartM(1, 0, 3) + ')');
vrai(Math.abs(A.scPartM(.5, 0, -1) - .75) < 1e-9, 'part du modèle 50 %, lieu 1 °C plus froid → 75 %');

// faux ensemble : 40 versions, pluie le soir du jour 4 (mercredi 23/12, T0 = 18/12 13 h UTC)
A.setT0(Date.parse('2026-12-18T13:00:00Z'));
const RUN = Date.parse('2026-12-18T00:00:00Z'), T = Array.from({ length: 60 }, (_, k) => RUN + 6 * (k + 1) * 36e5), J0 = Date.parse('2026-12-23T00:00:00Z');
const faux = ({ t2 = 0, t8 = -3, chaud = 0, sf = null, n = 40 }) => ({ run: RUN, T, M: n, fam: [{ id: 'gefs', nom: 'GEFS', n, debut: 0 }],
  t2: m => T.map(t => { const h = new Date(t).getUTCHours(); return t2 + 3 * Math.sin((h - 9) / 24 * 2 * Math.PI); }),
  t850: m => T.map(t => t8 + (m < n / 2 && t >= J0 + 15 * 36e5 ? chaud : 0)),
  p6: m => T.map(t => m < n / 2 && t >= J0 + 18 * 36e5 && t <= J0 + 24 * 36e5 ? 6 : 0),
  ...(sf != null ? { sf6: m => T.map(t => m < n / 2 && t >= J0 + 18 * 36e5 && t <= J0 + 24 * 36e5 ? 6 * sf : NaN) } : {}) });
console.log('3. scénarios d\'un jour : lieu à 200, 900, 1 800, 2 500 m sous la même masse d\'air (grille du modèle vers 1 000 m, 0 °C, t850 −1 °C puis +3 °C le soir)');
for (const [z, att] of [[200, 'pluie'], [900, 'pluie'], [1800, 'neige'], [2500, 'neige']]) {   // 900 m : +0,6 °C sous une couche à +3 °C 550 m plus haut, la neige fond
  const dz = .0065 * (1000 - z), d = { hi: 3 + dz, lo: -3 + dz, rn: 0, sn: 0, p: { j: 'mercredi', d: 23 } }, R = A.scenarios(faux({ t2: 0, t8: -1, chaud: 4 }), d, 4, z);
  const h = R.S.find(s => s.k !== 'sec'); vrai(h && h.k === att, `${z} m (maxi ${d.hi.toFixed(1)}, mini ${d.lo.toFixed(1)}) : « ${h ? h.t : '—'} » (${R.S.map(s => s.pc + ' % ' + s.t).join(' / ')})`); }
console.log('4. 4e champ présent : neige du modèle par isothermie à un lieu bas (règle seule : pluie)');
{ const d = { hi: 4, lo: 1, rn: 0, sn: 0, p: {} }, R0 = A.scenarios(faux({ t2: 2.5, t8: 1.5 }), d, 4, 300), R1 = A.scenarios(faux({ t2: 2.5, t8: 1.5, sf: 1 }), d, 4, 300);
  const k0 = (R0.S.find(s => s.k !== 'sec') || {}).k, k1 = (R1.S.find(s => s.k !== 'sec') || {}).k;
  vrai(k0 === 'pluie' && k1 === 'neige' && R1.mod && !R0.mod, `sans 4e champ : ${k0} ; avec (sf/tp = 100 %) : ${k1}`); }
console.log('5. ligne « Ensemble GEFS » du tableau : neige tirée des versions GEFS');
{ const d = { hi: -4, lo: -10, rn: 0, sn: 0, p: {} }, R = A.scenarios(faux({ t2: 1, t8: -1, chaud: 3 }), d, 4, 1800), e = A.scEnsNe(R, { k: 'ens', r: 6, dn: 0, mo: [0, 0, 0, 6] }, d);
  vrai(e && e.cm >= 6 && e.ne && e.ne[3] >= 6 && e.ne[0] === 0, `6 mm le soir à 1 800 m par −4 °C → ${e ? e.cm.toFixed(1) + ' cm, soir ' + e.ne[3].toFixed(1) + ' cm' : 'rien'}`);
  const R2 = A.scenarios(faux({ t2: 8, t8: 4 }), { hi: 10, lo: 5, rn: 0, sn: 0, p: {} }, 4, 200), e2 = A.scEnsNe(R2, { k: 'ens', r: 6, dn: 0, mo: [0, 0, 0, 6] }, d);
  vrai(e2 === null, 'pluie douce à 200 m : pas de neige sur la ligne'); }

const dos = process.argv[2];
if (dos && fs.existsSync(path.join(dos, 'index.json'))) {
  console.log('6. cas réel : Le Grand-Bornand, mercredi 23/12, run du ' + JSON.parse(fs.readFileSync(path.join(dos, 'index.json'))).run);
  const IX = JSON.parse(fs.readFileSync(path.join(dos, 'index.json'))), P = IX.panache, la = 45.942, lo = 6.428;
  const fi = (P.nord - la) / P.pas, fj = (lo - P.ouest) / P.pas, i0 = Math.floor(fi), j0 = Math.floor(fj), a = fi - i0, b = fj - j0;
  const C = [[i0, j0], [i0, j0 + 1], [i0 + 1, j0], [i0 + 1, j0 + 1]].map(([i, j]) => { const x = fs.readFileSync(path.join(dos, 'panache', `${i}_${j}.bin`)); return new Int16Array(x.buffer, x.byteOffset, x.length / 2); });
  const wt = [(1 - a) * (1 - b), (1 - a) * b, a * (1 - b), a * b], E = P.echeances.length, M = P.membres, NC = C[0].length / (M * E);
  const v = (c, m, e) => { let t = 0, s = 0; for (let k = 0; k < 4; k++) { const x = C[k][(c * M + m) * E + e]; if (x !== P.manquant) { t += x * wt[k]; s += wt[k]; } } return s ? t / s * P.echelle : NaN; };
  const run = Date.parse(IX.run), TT = P.echeances.map(h => run + h * 36e5);
  const G = { run, T: TT, M, fam: IX.ens.familles, t850: m => TT.map((_, e) => v(0, m, e)), t2: m => TT.map((_, e) => v(1, m, e)), p6: m => TT.map((_, e) => v(2, m, e)), ...(NC === 4 ? { sf6: m => TT.map((_, e) => v(3, m, e)) } : {}) };
  for (const z of [1800, 2500]) { const dz = .0065 * (1800 - z), R = A.scenarios(G, { hi: -4 + dz, lo: -10 + dz, rn: 0, sn: 0, p: {} }, 4, z);
    vrai(!R.S.some(s => s.k === 'pluie' || s.k === 'mele') && R.S.some(s => s.k === 'neige'), `${z} m : ${R.S.map(s => `${s.pc} % ${s.t}, maxi ${s.hi}°, mini ${s.lo}°`).join(' / ')}`); }
  const R = A.scenarios(G, { hi: 6.4, lo: .4, rn: 0, sn: 0, p: {} }, 4, 200);
  vrai(R.S.some(s => s.k === 'pluie') && !R.S.some(s => s.k === 'neige'), `200 m (maxi 6, mini 0) : ${R.S.map(s => `${s.pc} % ${s.t}`).join(' / ')}`);
}
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok} vérifications)`); process.exit(ko ? 1 : 0);
