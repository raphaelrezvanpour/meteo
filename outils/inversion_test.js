// Essai hors ligne de la règle « inversion » (iso7 / inv7, demande de Raph du 18/12 : mention gardée au-dessus de 0 °C au lieu, tant que l'air est plus
// doux en altitude) et de la borne de l'iso 0 aux pas de 3 h ajoutés d'après GFS (iso3B, mêmes données que modeles.densifie3 / ISO3_MARGE).
// Lancer : node outils/inversion_test.js
// app.js est chargé tel quel dans Node (bouchons à la place du navigateur, comme lpn_ecart_test.js) ; on récupère ses fonctions internes.
const fs = require('fs'), path = require('path');
const MAINT = Date.parse('2026-12-18T09:00:00Z'); Date.now = () => MAINT;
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { iso7, inv7, inv7J, iso3B, prepare };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (JSON.stringify(v) === JSON.stringify(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
const inv = (t, z0, z) => !!A.iso7({ t, z0 }, z).inv;
// 1. Saint-Pierre-de-Chartreuse (891 m), jeudi 24 (cas de Raph)
eq(inv(0.7, 3060, 891), true, 'Saint-Pierre 13 h : 1° au lieu, 0 °C vers 3 050 m');
eq(inv(-0.3, 3020, 891), true, 'Saint-Pierre 16 h : 0° au lieu, 0 °C vers 3 000 m');
eq(inv(-3.7, 3020, 891), true, 'Saint-Pierre 19 h : −4° au lieu (règle d’avant)');
eq(inv(3.3, 3380, 891), true, 'Saint-Pierre vendredi 25, 13 h : 3° au lieu, 0 °C vers 3 400 m');
eq(inv(-1.2, 1200, 891), true, 'Saint-Pierre lundi 21, 22 h : −1° et 0 °C vers 1 200 m (seuil de 200 m du 16/12, inchangé)');
// 2. temps normal : jamais « inversion »
eq(inv(8, 2200, 891), false, '8 °C à 891 m, 0 °C vers 2 200 m (gradient normal, exemple de Raph)');
eq(inv(6, 2900, 186), false, 'Lyon 6 °C, 0 °C vers 2 900 m (0,22 °C / 100 m)');
eq(inv(2, 1200, 140), false, 'Strasbourg 2 °C, 0 °C vers 1 200 m (0,19 °C / 100 m : couche stable, pas forcément une inversion)');
eq(inv(1, 1800, 186), true, 'Lyon 1 °C, 0 °C vers 1 800 m (0,06 °C / 100 m)');
eq(inv(10, 3240, 44), false, 'Paris 10 °C, 0 °C vers 3 240 m (0,31 °C / 100 m)');
eq(inv(8.7, 3300, 13), false, 'Bordeaux 9 °C, 0 °C vers 3 300 m');
eq(inv(25, 4000, 200), false, 'été : 25 °C, 0 °C vers 4 000 m');
eq(inv(3, 1200, 100), false, 'hiver de plaine : 3 °C, 0 °C vers 1 200 m');
// 3. couche de fonte sous la neige ou la pluie (0 °C au lieu, iso 0 jusqu'à 700-800 m plus haut) : pas une inversion
eq(inv(0.2, 891 + 400, 891), false, '0 °C au lieu, iso 0 400 m plus haut');
eq(inv(-0.4, 891 + 750, 891), false, '0 °C au lieu, iso 0 750 m plus haut');
eq(inv(0.4, 891 + 900, 891), true, '0 °C au lieu, iso 0 900 m plus haut (0,04 °C / 100 m)');
// 4. inversion franche en plaine (air froid au sol, air très doux au-dessus) : signalée
eq(inv(2, 3320, 13), true, 'Bordeaux 2 °C, 0 °C vers 3 300 m (0,06 °C / 100 m)');
eq(inv(2.3, 2840, 186), true, 'Lyon 2 °C, 0 °C vers 2 850 m (0,09 °C / 100 m)');
// 5. sans altitude, sans iso 0, iso 0 incertain : jamais
eq(inv(-3, 2000, null), false, 'altitude inconnue');
eq(A.iso7({ t: -3, z0: null }, 891), { v: null }, 'iso 0 inconnu');
eq(A.iso7({ t: 2, z0: 300 }, 891), { v: null, inc: 1 }, 'iso 0 incertain (2 °C au lieu, iso 0 sous le lieu)');
// 6. durée d'affilée (phrase du jour : au moins 6 h)
const L = [[-2.3, 680], [-3, 1220], [-4, 1460], [-2, 2240], [0.7, 3060], [-0.3, 3020], [-3.7, 3020], [-4, 2960]].map(([t, z0]) => ({ t, z0, st: 3 }));
eq(A.inv7J(L, 891), 21, 'Saint-Pierre jeudi 24 (iso 0 borné) : 21 h d’affilée (de 4 h à minuit ; avant, coupée à 13 h et 16 h)');
// 7. borne de l'iso 0 aux pas ajoutés d'après GFS : jeudi 24 à Saint-Pierre (valeurs publiées)
const J = { pas: [150, 153, 156, 159, 162, 165, 168, 171, 174], pas_gfs: [153, 159, 165, 171] };
eq(A.iso3B(J, [640, 600, 680, 2400, 1460, 2240, 3060, 3020, 3020]), [640, 600, 680, 1610, 1460, 2240, 3060, 3020, 3020], 'jeudi 24 : 2 400 m entre 680 et 1 460 -> 1 610 m ; 2 240 m entre 1 460 et 3 060 : gardé');
eq(A.iso3B(J, [1000, 1100, 1200, 1250, 1300, null, 1400, 1420, 1450]), [1000, 1100, 1200, 1250, 1300, null, 1400, 1420, 1450], 'série régulière ou valeur inconnue : inchangée');
eq(A.iso3B(J, [3000, 2950, 3000, 400, 3040, 3060, 3100, 3080, 3060]), [3000, 2950, 3000, 2850, 3040, 3060, 3100, 3080, 3060], 'plongée de GFS (couche douce absente à un pas) : 2 850 m');
eq(A.iso3B({ pas: J.pas }, [0, 5000, 0]), [0, 5000, 0], 'sans pas_gfs : rien ne change');
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
