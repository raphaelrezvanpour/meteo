// Essai de l'intensité de la pluie (faible / modérée / forte) : le mot et le picto doivent coller à la quantité affichée.
// Lancer : node outils/pluie_forte_test.js [previsions.json]   (le fichier de prévisions, facultatif, ajoute une vérification sur les vraies données)
// app.js est chargé tel quel dans Node, le navigateur étant remplacé par des bouchons ; on récupère ses fonctions internes.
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { serie, prepare, V, CIEL, intP, ico, pasN };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (v === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
const MOT = ['faible', 'modérée', 'forte'];

// 1. barème : cumul (mm) sur une durée (h)
for (const [r, h, att] of [[2, 1, 0], [3, 1, 1], [7.5, 1, 1], [8, 1, 2], [2, 3, 0], [3, 3, 0], [4, 3, 1], [9.2, 3, 1], [10, 3, 2], [12, 3, 2],
  [5, 6, 0], [12, 6, 1], [16, 6, 2], [9, 24, 0], [12, 24, 1], [24, 24, 1], [26, 24, 2]]) eq(MOT[A.intP(r, h)], MOT[att], `${r} mm en ${h} h`);

// 2. picto d'un pas (ciel couvert, de jour) : heure AROME (1 h), pas de 3 h ou de 6 h du mélange de modèles (f = 3, durée réelle dans du)
eq(A.CIEL[A.ico(2, 0, 1, true)], 'Pluie faible', '2 mm en 1 h');
eq(A.CIEL[A.ico(4, 0, 1, true)], 'Pluie modérée', '4 mm en 1 h');
eq(A.CIEL[A.ico(8, 0, 1, true)], 'Pluie forte', '8 mm en 1 h');
eq(A.CIEL[A.ico(2, 0, 1, true, 3, { du: 3 })], 'Pluie faible', '2 mm en 3 h');
eq(A.CIEL[A.ico(12, 0, 1, true, 3, { du: 3 })], 'Pluie forte', '12 mm en 3 h');
eq(A.CIEL[A.ico(12, 0, 1, true, 3, { du: 6 })], 'Pluie modérée', '12 mm en 6 h (avant : « Pluie forte »)');
eq(A.CIEL[A.ico(12, 0, 1, true, 3)], 'Pluie forte', '12 mm sur un pas de 3 h sans du');

// 3. lignes du tableau des jours (toutes les 3 h) faites d'heures AROME : le mot suit le cumul du créneau et son heure la plus forte
const jourH = r24 => { const hr = Array.from({ length: 24 }, (_, k) => k), r = hr.map(h => r24[h] || 0);
  return { v: { hr, r, i: r.map(x => A.ico(x, 0, 1, true)), c: hr.map(() => 1), t: hr.map(() => 8), w: hr.map(() => 10), g: hr.map(() => 20) } }; };
const ligne = (heures, txt, att) => { const o = A.pasN(jourH(Object.fromEntries(heures.map((v, j) => [13 + j, v]))), 3).find(o => o.h === 13); eq(A.CIEL[o.im], att, `${txt} (${o.R} mm de 13 h à 16 h)`); };
ligne([.7, .7, .6], '2 mm en 3 h', 'Pluie faible');
ligne([1.2, 1, .8], '3 mm en 3 h', 'Pluie faible');
ligne([1, 1.5, 1.5], '4 mm en 3 h, bien réparti', 'Pluie modérée');
ligne([3, 0, 0], '3 mm en une heure', 'Pluie modérée');
ligne([4, 4, 4], '12 mm en 3 h, 4 mm/h (avant : picto horaire « modérée »)', 'Pluie forte');
ligne([8, .5, 0], '8,5 mm dont 8 en une heure', 'Pluie forte');
ligne([5, 4, 0], '9 mm en 3 h, 5 mm/h au plus fort (avant : « Pluie forte » dès 4 mm/h)', 'Pluie modérée');

// 4. vraies prévisions (facultatif) : aucune phrase « Forte pluie » ni picto « Pluie forte » sans quantité qui le justifie
const fp = process.argv[2];
if (fp) { A.prepare(JSON.parse(fs.readFileSync(fp, 'utf8'))); let nj = 0, nl = 0;
  for (const c of A.V) { let S; try { S = A.serie(c); } catch { continue; }
    [...S.week, ...S.jx].forEach((d, i) => { const L = A.pasN(d, i < 6 ? 3 : 6); nj++; nl += L.length;
      const forteL = L.filter(o => o.im === 'pluie3');
      for (const o of forteL) { const ks = d.v.hr.map((x, k) => x >= o.h && x < o.h + o.st ? k : -1).filter(k => k >= 0), pic = Math.max(...ks.map(k => d.v.r[k] || 0)), du = d.v.dt ? d.v.dt[ks[0]] || o.st : 1;
        eq(A.intP(o.R, o.st) === 2 || A.intP(pic, du) === 2, true, `${c.n} ${d.p.j} ${o.h} h : « Pluie forte » avec ${o.R.toFixed(1)} mm en ${o.st} h`); }
      if (/Forte pluie/.test(d.x)) eq(forteL.length > 0 || d.R >= 25, true, `${c.n} ${d.p.j} : « ${d.x} » avec ${d.R} mm et aucun créneau fort`); }); }
  console.log(`vraies prévisions : ${nj} jours, ${nl} créneaux vérifiés`); }

console.log(`${ok} essais réussis, ${ko} en échec`);
process.exit(ko ? 1 : 0);
