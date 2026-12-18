// Essai de la limite pluie-neige écrite dans la phrase de chaque jour (« Les prochains jours », 18/12) : lnTx7 et resume7.
// Cas signalé par Raph le 18/12 (Saint-Pierre-de-Chartreuse, dimanche 20) : « neige dès 1 200 m » (le plus bas de la journée) alors que la ligne
// Neige dès valait 1 600, 1 600, —, 1 300, 1 500, 1 400, 1 300, 1 200 m. Attendu : « neige dès 1 600 m, s’abaissant à 1 200 m en soirée ».
// Lancer : node outils/phrase_lpn_test.js   (hors ligne : app.js chargé tel quel dans Node, navigateur remplacé par des bouchons, comme lpn_ecart_test.js)
const fs = require('fs'), path = require('path');
const MAINT = Date.parse('2026-12-17T22:50:00Z'); Date.now = () => MAINT;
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { lnTx7, resume7 };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const NB = '\u202f', sp = s => s.replace(/[\u202f\u00a0]/g, ' ');
const eq = (v, att, txt) => { if (sp(v) === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} :\n   obtenu  « ${sp(v)} »\n   attendu « ${att} »`); } };
const has = (v, att, txt) => { if (sp(v).includes(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : « ${att} » absent de « ${sp(v)} »`); } };
const pas = (v, att, txt) => { if (!sp(v).includes(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : « ${att} » ne devrait pas être dans « ${sp(v)} »`); } };

// créneaux de 3 h (1 h, 4 h, …, 22 h) : R mm, limite ln (null : pas montrée), type n (neige) / m (mêlée) / p (pluie)
const H = [1, 4, 7, 10, 13, 16, 19, 22];
const jour = spec => {   // spec : [[R, ln, type], …] pour les 8 créneaux (null : sec)
  const L = H.map((h, i) => { const x = spec[i] || [0, null, 'p'], [R, ln, ty] = x;
    return { h, st: 3, ks: [h, h + 1, h + 2], R, ln, ne: ty === 'n', me: ty === 'm', vg: false, im: R >= .2 ? 'pluie2' : 'tresnuageux', t: 4, f: 3, w: 10, gu: 25, a: 180, cm: ty === 'n' ? R : 0, rq: null }; });
  const g = { hr: Array.from({ length: 24 }, (_, k) => k), c: Array(24).fill(.9), r: Array(24).fill(0), dt: Array(24).fill(1) };
  L.forEach(o => o.ks.forEach(k => { g.r[k] = o.R / 3; }));
  const rn = L.filter(o => !o.ne).reduce((s, o) => s + o.R, 0), sn = L.filter(o => o.ne).reduce((s, o) => s + o.R, 0);
  return { d: { v: g, rn, sn, frn: null, fsn: null, br: null, hi: 5, lo: 2 }, L };
};
const phrase = spec => { const { d, L } = jour(spec), r = A.resume7(d, L, null, 900); return r.un; };
const V = (ln, R) => ln.map((v, i) => ({ ln: v, R: R ? R[i] : 1, h: H[i], st: 3 }));

// 1. lnTx7 seul
eq(A.lnTx7([]), '', 'aucun créneau');
eq(A.lnTx7(V([1400])), 'neige dès 1 400 m', 'un seul créneau pluvieux');
eq(A.lnTx7(V([1300, 1300, 1300])), 'neige dès 1 300 m', 'constante');
eq(A.lnTx7(V([1300, 1400, 1300], [1, 4, 1])), 'neige dès 1 400 m', 'presque constante (100 m) : celle sous laquelle tombe le plus d’eau');
eq(A.lnTx7(V([1300, 1400, 1300], [4, 1, 1])), 'neige dès 1 300 m', 'presque constante (100 m), autre valeur la plus arrosée');
eq(A.lnTx7(V([1200, 1100, 1100, 1100, 1100, 1100], [2, 1, 1, 1, 1, 1])), 'neige dès 1 100 m', 'lundi 21 : un créneau un peu plus arrosé à 1 200 m, cinq à 1 100 m');
eq(A.lnTx7(V([1300, 1400], [1, 1])), 'neige dès 1 300 m', 'presque constante, égalité : la plus basse');
// dimanche 20 de Raph : 1 h, 4 h, (7 h sec), 10 h … 22 h
const D20 = [1600, 1600, 1300, 1500, 1400, 1300, 1200].map((v, i) => ({ ln: v, R: 1, h: [1, 4, 10, 13, 16, 19, 22][i], st: 3 }));
eq(A.lnTx7(D20), 'neige dès 1 600 m, s’abaissant à 1 200 m en soirée', 'baisse (dimanche 20 de Raph)');
eq(A.lnTx7(D20, 1), 'neige dès 1 600 m puis 1 200 m', 'baisse, forme courte (entre parenthèses)');
eq(A.lnTx7(V([1600, 1400, 1200, 1200, 1200])), 'neige dès 1 600 m, s’abaissant à 1 200 m dans la matinée', 'baisse : moment du premier créneau au plus bas (7 h → matinée)');
eq(A.lnTx7(V([1200, 1200, 1300, 1400, 1600])), 'neige dès 1 200 m, remontant à 1 600 m l’après-midi', 'hausse (13 h → après-midi)');
eq(A.lnTx7(V([1200, 1300, 1600]), 1), 'neige dès 1 200 m puis 1 600 m', 'hausse, forme courte');
eq(A.lnTx7(V([1500, 1500, 1900, 2000, 2100, 1600, 1600])), 'neige entre 1 500 et 2 100 m selon les heures', 'va-et-vient (samedi 19 : monte puis redescend)');
eq(A.lnTx7(V([1600, 1200, 1600])), 'neige entre 1 200 et 1 600 m selon les heures', 'va-et-vient (descend puis remonte)');
eq(A.lnTx7(V([1600, 1200, 1500]), 1), 'neige entre 1 200 et 1 600 m selon les heures', 'va-et-vient, forme courte');
eq(A.lnTx7(V([1500, 1600, 1300, 1200])), 'neige dès 1 600 m, s’abaissant à 1 200 m dans la matinée', 'baisse qui commence 100 m sous le plus haut (plus bas à 10 h)');
eq(A.lnTx7(V([1400, 1200])), 'neige dès 1 400 m, s’abaissant à 1 200 m en fin de nuit', 'baisse de 200 m sur deux créneaux de nuit');
// petits écarts (200 m) sans vraie tendance : Saint-Pierre, dimanche 20 (prévision du 17/12) : 1 500 … 1 400 … 1 600 … 1 400 m
eq(A.lnTx7(V([1500, 1500, 1400, 1400, 1500, 1600, 1500, 1400])), 'neige entre 1 400 et 1 600 m selon les heures', 'fin pas plus basse que le début de 200 m : pas de baisse');
// aller-retour : rebond de plus de 200 m au-dessus du plus bas déjà atteint
eq(A.lnTx7(V([1600, 1200, 1500, 1200])), 'neige entre 1 200 et 1 600 m selon les heures', 'rebond de 300 m : pas de baisse');
eq(A.lnTx7(V([1200, 1100, 1600, 1500, 1300, 1500, 1500])), 'neige entre 1 100 et 1 600 m selon les heures', 'hausse avec une retombée de 300 m : va-et-vient');
eq(A.lnTx7(V([1200, 1200, 1100, 1200, 1400, 1600, 1700, 1900])), 'neige dès 1 100 m, remontant à 1 900 m en soirée', 'hausse franche (Cauterets, lundi 21)');
eq(A.lnTx7(V([1400, 1300, 1400, 1400, 1400, 1300, 1200, 1200])), 'neige dès 1 400 m, s’abaissant à 1 200 m en soirée', 'baisse de 200 m (Mont-Dore, dimanche 20)');
// jamais un chiffre absent de la ligne : chaque nombre écrit est l'une des valeurs
for (const c of [[1600, 1450, 1250, 1350], [1550, 1650, 1250], [1300, 1750, 1500], [900, 1000], [2300, 1100, 1700]]) {
  const t = sp(A.lnTx7(V(c))), n = [...t.matchAll(/(\d[\d ]*\d|\d)/g)].map(x => +x[1].replace(/ /g, ''));
  if (n.every(x => c.includes(x))) ok++; else { ko++; console.log(`ÉCHEC chiffre absent de la ligne : ${t} (${c})`); }
}

// 2. phrase du jour entière (resume7)
const P20 = phrase([[1, 1600], [1, 1600], null, [2, 1300], [1, 1500], [1, 1400], [3, 1300], [2, 1200]]);
has(P20, ', neige dès 1 600 m, s’abaissant à 1 200 m en soirée', 'phrase du jour : baisse');
pas(P20, 'neige dès 1 200 m', 'phrase du jour : plus de « dès 1 200 m » seul');
has(phrase([[1, 1300], [2, 1300], [2, 1400], [1, 1300]]), ', neige dès 1 300 m', 'phrase du jour : constante');
has(phrase([null, null, [1, 1200], [2, 1300], [2, 1500], [1, 1600]]), ', neige dès 1 200 m, remontant à 1 600 m l’après-midi', 'phrase du jour : hausse');
has(phrase([[1, 1500], [1, 1500], [1, 1900], [3, 2000], [3, 2100], [1, 1600], [1, 1600]]), ', neige entre 1 500 et 2 100 m selon les heures', 'phrase du jour : va-et-vient');
has(phrase([null, null, null, null, [2, 1400]]), ', neige dès 1 400 m', 'phrase du jour : un seul créneau pluvieux');
// créneaux secs entre deux : ignorés (pas de limite là où rien ne tombe)
has(phrase([[1, 1500], null, null, null, null, null, null, [1, 1500]]), 'neige dès 1 500 m', 'phrase du jour : créneaux secs ignorés');
// limite au-dessus du lieu sans intérêt (lim7 rend null au-delà de LN7M au-dessus du lieu) : rien, comme avant
pas(phrase([[2, null], [2, null], [2, null]]), 'neige', 'phrase du jour : limite trop haute, rien');
// une partie trop haute (null) et le reste montré : seuls les créneaux montrés comptent
eq(sp(phrase([[2, null], [2, null], [2, 1700], [2, 1500]])).match(/neige[^,.]*(, s’abaissant[^,.]*)?/)[0], 'neige dès 1 700 m, s’abaissant à 1 500 m dans la matinée', 'phrase du jour : seuls les créneaux dont la limite est montrée');
// jour de pluie et de neige : limite avec la pluie, forme courte entre parenthèses
const PM = phrase([[2, null, 'n'], [2, null, 'n'], null, [1, 1600], [2, 1400], [2, 1200], null, null]);
has(PM, 'neige dès 1 600 m puis 1 200 m)', 'jour de neige et de pluie : forme courte entre parenthèses');
pas(PM, 's’abaissant', 'jour de neige et de pluie : pas de forme longue dans la parenthèse');
// jour de pluie et neige mêlées (lundi 21 : 1 200 puis 1 100 m, écart de 100 m : constante)
const P21 = phrase([[1, 1200], [2, 1100, 'm'], [2, 1100, 'm'], [1, 1100, 'm'], [1, 1100, 'm'], [1, 1100, 'm'], null, null]);
has(P21, 'neige dès 1 100 m', 'lundi 21 : 1 200 / 1 100 m, constante (créneau le plus arrosé)');
const P21b = phrase([[1, 1500], [2, 1300, 'm'], [2, 1200, 'm'], [1, 1100, 'm'], null, null, null, null]);
has(P21b, 'neige dès 1 500 m puis 1 100 m', 'pluie puis mêlée, limite qui baisse');
console.log('\nphrases :\n  ' + [P20, P21, P21b, PM].map(sp).join('\n  '));
console.log(`\n${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
