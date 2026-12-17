// Essai de l'écart iso 0 − « Neige dès » (18/12) : limite d'une heure voisine déplacée comme l'iso 0 (lpnR), plancher GXI sous l'iso 0 (basI),
// plafond LNI gardé (capI), exceptions (il gèle presque sur place, iso 0 incertain).
// Lancer : node outils/lpn_ecart_test.js [lpn.json]   (la carte AROME de la prévision du 17/12 15 h, branche donnees-essai, facultative :
// rejoue le cas vu par Raph à Saint-Pierre-de-Chartreuse, samedi 19 de 4 h à 9 h, avec les vraies valeurs de la carte)
// app.js est chargé tel quel dans Node, le navigateur étant remplacé par des bouchons (comme pluie_forte_test.js) ; on récupère ses fonctions internes.
const fs = require('fs'), path = require('path');
const MAINT = Date.parse('2026-12-17T22:50:00Z'); Date.now = () => MAINT;   // horloge figée : 17/12 à 23 h 50 (heure de Paris)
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { prepare, hpVal, lpnK, lpnR, lpnB, lpnT, basI, capI, GXI, rndI, LNI, ms, P, N: () => N, setL: x => { LPN = x; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (v === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
A.prepare({ run: '2026-12-17T15:00:00Z', heures: 51 });   // comme la prévision du 17/12 15 h (hors navigateur, le site part de la première heure)
const nh = A.N();

// 1. plancher : 500 m sous l'iso 0, 600 m dès 4 mm/h ou sous 70 % d'humidité (et sans renseignement)
eq(A.GXI({ r: 1, h: 85 }), 500, 'pluie modérée, air humide');
eq(A.GXI({ r: 4, h: 85 }), 600, 'pluie forte (4 mm/h)');
eq(A.GXI({ r: 1, h: 65 }), 600, 'air sec (65 %)');
eq(A.GXI(undefined), 600, 'sans pluie ni humidité');
eq(A.basI(1500, 2200, 5, 900, { r: 1, h: 85 }), 1700, 'limite 700 m sous l’iso 0 remontée à 500 m');
eq(A.basI(1800, 2200, 5, 900, { r: 1, h: 85 }), 1800, 'limite 400 m sous l’iso 0 : inchangée');
eq(A.basI(1500, 2200, 5, 900, { r: 6, h: 85 }), 1600, 'pluie forte : 600 m');
eq(A.basI(1000, 2200, .5, 1400, { r: 1, h: 85 }), 1000, 'il gèle presque sur place (0,5 °C) : pas de plancher');
eq(A.basI(1000, 300, 5, 900, { r: 1, h: 85 }), 1000, 'iso 0 incertain (sous le lieu par 5 °C) : pas de plancher');
eq(A.rndI(1540, 1540, 100), 1600, 'arrondi qui ne repasse pas sous le plancher');
eq(A.rndI(1540, -Infinity, 100), 1500, 'arrondi ordinaire sans plancher');

// 2. lpnK sans carte AROME (estimation iso 0 − 300 / 375 m) : inchangée
const c = { id: 'c38442', n: 'Saint-Pierre-de-Chartreuse', la: 45.3418, lo: 5.816, com: { z: 891 } };
const S0 = { z0: Array(nh).fill(null), r: Array(nh).fill(0), tt: Array(nh).fill(5), h: Array(nh).fill(85) };
A.setL(null);
eq(A.lpnK(c, S0, A.ms(30), 5, 891, 2000, { r: .5, h: 85 }), 1700, 'estimation par l’iso 0, pluie faible');
eq(A.lpnK(c, S0, A.ms(30), 5, 891, 2000, { r: 2, h: 85 }), 1600, 'estimation par l’iso 0, dès 1 mm/h (1 625 m)');
eq(A.lpnK(c, S0, A.ms(30), -2, 1834, 2120, { r: .2, h: 78 }), 1400, 'il gèle sur place (−2 °C à 1 834 m) : limite sous le lieu, plancher sans effet');

// 3. carte AROME artificielle : limite à 6 h et 7 h seulement, 254 à 8 h (pluie jusqu'aux sommets), 255 à 9 h (rien autour)
const LA0 = 51.1, LO0 = -5.1, PAS = .1, NJ = 99, NI = 148, j = Math.round((LA0 - c.la) / PAS), i = Math.round((c.lo - LO0) / PAS);
const carte = (vals) => { const n = 51, b = new Uint8Array(n * 2 * NJ * NI).fill(255); for (const [h, a, z80] of vals) { b[(h * 2) * NJ * NI + j * NI + i] = a; b[(h * 2 + 1) * NJ * NI + j * NI + i] = z80; }
  return { t0: '2026-12-17T16:00:00Z', t: Date.parse('2026-12-17T16:00:00Z'), pas: PAS, la0: LA0, lo0: LO0, ni: NI, nj: NJ, n, b }; };
const kH = h => Math.round((Date.parse(`2026-12-19T${String(h).padStart(2, '0')}:00:00+01:00`) - A.ms(0)) / 36e5);   // heure (Paris) du samedi 19 -> k
const OFF = Math.round((A.ms(0) - Date.parse('2026-12-17T15:00:00Z')) / 36e5), eH = h => kH(h) + OFF;   // entrée de la carte pour la pluie qui commence à cette heure (t0 = run + 1 h)
A.setL(carte([[eH(6), 65, 82], [eH(7), 66, 82], [eH(8), 254, 254]]));
// valeurs du lieu (fichier c/38.webp de la prévision du 17/12 15 h, lues par le site) : iso 0 AROME, pluie, température, humidité de 4 h à 10 h
const VR = { 4: [1660, 0, 4, 81], 5: [1740, .2, 4.3, 76], 6: [1680, 1.2, 4.7, 73], 7: [1740, 1.9, 4.3, 85], 8: [2040, 1.3, 4.7, 85], 9: [2240, .5, 5.3, 82], 10: [2540, 0, 6.7, 72] };
const S = { z0: Array(nh).fill(null), r: Array(nh).fill(0), tt: Array(nh).fill(5), h: Array(nh).fill(85) };
for (const [h, [z0, r, t, hu]] of Object.entries(VR)) { const k = kH(+h); S.z0[k] = z0; S.r[k] = r; S.tt[k] = t; S.h[k] = hu; }
const ln = h => A.hpVal(S, c, kH(h)).ln, iso = h => A.hpVal(S, c, kH(h)).iso;
eq(ln(6), 1500, '6 h : limite d’AROME à l’heure (1 572 m), au plus 150 m sous l’iso 0 de 1 680 m');
eq(ln(7), 1600, '7 h : limite d’AROME à l’heure');
eq(A.lpnR(c, S, A.ms(kH(8))).s, 225, '8 h (254) : limite de 7 h déplacée des 3/4 de la montée de l’iso 0 (1 740 -> 2 040 m)');
eq(ln(8), 1800, '8 h : 1 800 m (avant : 1 600 m sous un iso 0 de 2 050 m)');
eq(ln(9), 2000, '9 h : 2 000 m (avant : 1 600 m sous un iso 0 de 2 250 m, 650 m d’écart)');
eq(iso(9), 2250, '9 h : iso 0 affiché inchangé');
for (const h of [5, 6, 7, 8, 9]) { const g = iso(h) - ln(h); eq(g >= A.LNI && g <= 500, true, `${h} h : écart iso 0 − neige dès entre 150 et 500 m (${g} m)`); }
// heure 254 dont l'iso 0 baisse : la limite ne descend pas sous celle de l'heure voisine
const S2 = JSON.parse(JSON.stringify(S)); S2.z0[kH(8)] = 1640;
eq(A.lpnR(c, S2, A.ms(kH(8))).s, 0, '8 h (254), iso 0 en baisse : déplacement ramené à 0');
// heure 255 (rien autour) : déplacement dans les deux sens
A.setL(carte([[eH(6), 65, 82], [eH(7), 66, 82]]));
const S3 = JSON.parse(JSON.stringify(S)); S3.z0[kH(8)] = 1640;
eq(A.lpnR(c, S3, A.ms(kH(8))).s, -75, '8 h (255), iso 0 en baisse de 100 m : la limite baisse de 75 m');
// bande pluie / mêlée / neige (typeP) : déplacée elle aussi
A.setL(carte([[eH(6), 65, 82], [eH(7), 66, 82], [eH(8), 254, 254]]));
const B = A.lpnB(c, S, A.ms(kH(9)), 2240, 5.3, 891, { r: .5, h: 82 });
eq(Math.round(B.hi), 1951, '9 h : haut de la bande (70 % de neige) déplacé comme la limite affichée (1 576 + 375 m)');
eq(Math.round(B.hi - B.lo), 256, '9 h : bande de même largeur (30 à 70 % de neige)');
// plancher sur une limite d'AROME à l'heure trop basse (forte pluie, iso 0 1 940 m, limite 1 340 m : écart 600 m) -> au plus 500 m si l'air est humide et la pluie < 4 mm/h
A.setL(carte([[eH(9), 55, 254]])); const S4 = JSON.parse(JSON.stringify(S)); S4.z0[kH(9)] = 1940; S4.r[kH(9)] = 2; S4.h[kH(9)] = 90; S4.tt[kH(9)] = 7;
eq(A.hpVal(S4, c, kH(9)).ln, 1500, 'limite d’AROME 600 m sous l’iso 0 (pluie 2 mm/h, 90 %) : remontée à 500 m (1 440 m -> 1 500 m)');
S4.r[kH(9)] = 8; eq(A.hpVal(S4, c, kH(9)).ln, 1400, 'même chose par 8 mm/h : 600 m admis (1 340 m -> 1 400 m, arrondi sans repasser sous le plancher)');

// 4. vraie carte AROME (facultatif) : Saint-Pierre-de-Chartreuse, samedi 19
const fl = process.argv[2];
if (fl) { const L = JSON.parse(fs.readFileSync(fl, 'utf8')); A.setL({ ...L, t: Date.parse(L.t0), b: new Uint8Array(Buffer.from(L.m, 'base64')) });
  const att = { 5: 1600, 6: 1500, 7: 1600, 8: 1800, 9: 2000 };
  for (const h of [5, 6, 7, 8, 9]) { eq(ln(h), att[h], `vraie carte, ${h} h : neige dès`); const g = iso(h) - ln(h); eq(g >= A.LNI && g <= 500, true, `vraie carte, ${h} h : écart ${g} m`); }
  console.log('vraie carte :', [5, 6, 7, 8, 9].map(h => `${h} h iso 0 ${iso(h)} m, neige dès ${ln(h)} m`).join(' ; ')); }

console.log(`${ok} essais réussis, ${ko} en échec`);
process.exit(ko ? 1 : 0);
