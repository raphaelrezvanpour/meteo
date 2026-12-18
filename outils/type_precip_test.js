// Essai de la règle unique pluie / mêlée / neige, « Neige dès » et iso 0 (18/12).
// Vu par Raph le 18/12 à 12 h 32 (Saint-Pierre-de-Chartreuse, 891 m, mardi 22) : « Neige dès 800 m » sous le village mais créneau « pluie et neige
// mêlées » en mm (10 h) ; 0,9 cm de neige au village avec l'iso 0 à 1 600 m (1 h). Les valeurs des pas sont celles du mélange de modèles de la
// collecte du 18/12 (run 00 h, publiée à 11 h 15 UTC).
// Lancer : node outils/type_precip_test.js   (hors ligne : app.js est chargé dans Node avec des bouchons, comme lpn_ecart_test.js)
const fs = require('fs'), path = require('path');
const MAINT = Date.parse('2026-12-18T11:32:00Z'); Date.now = () => MAINT;   // horloge figée : 17/12 à 23 h 50 (heure de Paris)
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { typeP, bandeF, gelS, froidS, basI, capI, lim7, rndI, PNB, twb };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (JSON.stringify(v) === JSON.stringify(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
const { typeP, bandeF, gelS, froidS, basI, capI, lim7, PNB } = A;
// bande d'un pas du mélange (comme tyM) : l7 de la collecte (déjà gardé entre GXI et LNI sous l'iso 0, l7J), puis bandeF
const bande = (l7, z0, t, z, r, h) => { const hi = capI(basI(l7, z0, t, z, { r, h }), z0, t, z); return bandeF({ lo: hi - PNB, hi }, z0, t, z, { r, h }); };
const Z = 891;
// 1. air froid au sol : 0,5 °C ou moins
eq([froidS(.5), froidS(.6), froidS(1), froidS(null)], [true, false, false, false], 'seuil air froid au sol (0,5 °C)');
eq(gelS(1100, Z, .3), 891 + (.3 - 1) / .0065, 'il gèle presque sur place : altitude de +1 °C');
eq(gelS(1100, Z, .7), 1100, 'à 0,7 °C : la colonne d\'air décide');
// 2. Saint-Pierre, mardi 22 : chaque pas (l7, iso 0, T, humidité, pluie mm/h)
const PAS = [[1, 1100, 1580, 1, 87, .5, 1], [4, 1080, 1400, .3, 95, 2.1, 2], [7, 1040, 1220, 0, 98, 1.4, 2], [10, 910, 1060, .7, 97, 2.1, 1], [13, 770, 920, .7, 98, 1.3, 2], [16, 750, 900, .7, 97, .5, 2], [19, 730, 880, .3, 97, .1, 2]];
for (const [h, l7, z0, t, hu, r, att] of PAS) { const B = bande(l7, z0, t, Z, r, hu), ty = typeP(t, hu, Z, B);
  eq(ty, att, `${h} h : type (0 pluie, 1 mêlée, 2 neige)`);
  // cohérence : neige -> bande à l'altitude du lieu ou dessous ; mêlée -> lieu entre le bas de la bande et la limite
  eq(ty === 2 ? B.hi <= Z : ty === 1 ? B.lo <= Z && Z < B.hi : Z < B.lo, true, `${h} h : type et limite d'accord`);
  // plancher : jamais plus de 600 m sous l'iso 0 sans air froid au sol
  if (!froidS(t)) eq(z0 - B.hi <= 600, true, `${h} h : limite au plus 600 m sous l'iso 0`); }
// 1 h : la limite remonte à 1 100 m (iso 0 − 500 m au plus), plus de neige à 891 m sous un iso 0 à 1 580 m
eq(Math.round(bande(1100, 1580, 1, Z, .5, 87).hi), 1100, '1 h : neige dès 1 100 m');
// 10 h : la bande du type porte la même limite que le chiffre (910 m, au-dessus du village) : mêlée, « Neige dès 900 »
eq(Math.round(bande(910, 1060, .7, Z, 2.1, 97).hi), 910, '10 h : limite 910 m');
// 3. garde-fou du thermomètre mouillé : ne passe plus avant la bande (sauf pluie dès 2,5 °C)
eq(typeP(1, 87, Z, { lo: 850, hi: 1100 }), 1, 'thermomètre mouillé de Stull -0,2 °C, lieu dans la bande : mêlée (avant : neige)');
eq(typeP(4, 95, Z, { lo: 500, hi: 750 }), 0, 'thermomètre mouillé >= 2,5 °C : pluie');
eq(typeP(-1, 90, Z, null), 2, 'sans bande : thermomètre mouillé <= 0 °C, neige');
eq(typeP(1.4, 95, Z, null), 1, 'sans bande : thermomètre mouillé entre 0,8 et 1,2 °C, mêlée');
// 4. air froid au sol : la bande descend avec la règle « il gèle presque sur place », même loin sous l'iso 0 (inversion)
{ const B = bande(1300, 1900, -1, 400, 1, 95); eq(B.hi <= 400 && typeP(-1, 95, 400, B) === 2, true, 'vallée à -1 °C sous un iso 0 à 1 900 m : neige'); }
// 5. Grenoble (217 m), 1 °C, iso 0 1 380 m : avant « pluie » sous « neige dès 200 m » ; maintenant pluie et limite au-dessus du lieu
{ const B = bande(1100, 1380, .8, 217, 2.1, 95); eq(typeP(.8, 95, 217, B) === 0 && B.hi > 217, true, 'Grenoble : pluie, limite au-dessus'); }
// 6. arrondi du chiffre (lim7) du même côté du lieu que le type
const g = { hr: [10], r: [6.4], tp: [.6], z0: [1000], l7: [880], h: [97], dt: [3], ts: [null] };
eq(lim7({}, {}, { v: g }, { R: 6.4, ne: true, me: false, z0: 1000, t: 1, h: 10, st: 3, ks: [0] }, Z, 1) <= Z, true, 'neige au lieu : chiffre arrondi sous le lieu');
const g2 = { hr: [10], r: [6.4], tp: [.7], z0: [1120], l7: [940], h: [97], dt: [3], ts: [null] };
eq(lim7({}, {}, { v: g2 }, { R: 6.4, ne: false, me: true, z0: 1120, t: 1, h: 10, st: 3, ks: [0] }, Z, 1) > Z, true, 'mêlée : chiffre arrondi au-dessus du lieu');
console.log(`${ok} essais réussis, ${ko} en échec`); process.exit(ko ? 1 : 0);
