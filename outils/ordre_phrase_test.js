// Essai de l'ordre chronologique de la phrase de chaque jour (« Les prochains jours », resume7) : la fin de nuit d'abord.
// Cas signalé par Raph le 18/12 (11 h 38), samedi 19 : « Matinée grise, pluie faible en fin de nuit, l’après-midi et le soir (18 mm), plus soutenue en fin
// de nuit, vent violent de sud-ouest, rafales jusqu’à 100 km/h » (9 mm à 1 h, puis 1 ; 0,3 ; 0,2 ; 0,8 ; 4 ; 2 ; 1 mm) : ce qui se passe en fin de nuit vient
// en premier dans la journée ; dit après « matinée grise » ou en fin de phrase, on croit que c'est la nuit suivante.
// Lancer : node outils/ordre_phrase_test.js   (hors ligne : app.js chargé tel quel dans Node, navigateur remplacé par des bouchons, comme phrase_lpn_test.js)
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
let ok = 0, ko = 0; const sp = s => s.replace(/[\u202f\u00a0]/g, ' ');
const eq = (v, att, txt) => { if (sp(v) === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} :\n   obtenu  « ${sp(v)} »\n   attendu « ${att} »`); } };
const has = (v, att, txt) => { if (sp(v).includes(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : « ${att} » absent de « ${sp(v)} »`); } };
const pas = (v, att, txt) => { if (!sp(v).includes(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : « ${att} » ne devrait pas être dans « ${sp(v)} »`); } };
// la fin de nuit, si elle est dite, l'est avant tout autre moment de la journée (règle du vérificateur outils/textes/verif_jours.py)
const ordre = (v, txt) => { const s = sp(v), i = s.indexOf('en fin de nuit'); if (i < 0) return;
  if (/matin|journée|après-midi|soir|soleil|nuag|ciel|gris|brouillard|éclaircies/i.test(s.slice(0, i)) || /(plus soutenue|forte) en fin de nuit/.test(s)) { ko++; console.log(`ÉCHEC ordre ${txt} : « ${s} »`); } else ok++; };

// créneaux de 3 h (1 h, 4 h, …, 22 h) : spec[i] = [R mm, type n (neige) / m (mêlée) / p (pluie)] ou null (sec) ; vent : [vent moyen, rafales] par créneau
const H = [1, 4, 7, 10, 13, 16, 19, 22];
const jour = (spec, o = {}) => {
  const L = H.map((h, i) => { const x = spec[i] || [0, 'p'], [R, ty] = x, v = (o.vent || [])[i] || [10, 25];
    return { h, st: 3, ks: [h, h + 1, h + 2], R, ln: null, ne: ty === 'n', me: ty === 'm', vg: false, im: R >= .2 ? (ty === 'n' ? 'neige' : 'pluie2') : 'tresnuageux', t: 4, f: 3, w: v[0], gu: v[1], a: o.dir == null ? 225 : o.dir, cm: ty === 'n' ? R : 0, rq: (o.rq || [])[i] == null ? null : o.rq[i] }; });
  const g = { hr: Array.from({ length: 24 }, (_, k) => k), c: Array(24).fill(o.c == null ? .97 : o.c), r: Array(24).fill(0), dt: Array(24).fill(1) };
  L.forEach(o => o.ks.forEach(k => { g.r[k] = o.R / 3; }));
  const rn = L.filter(o => !o.ne).reduce((s, o) => s + o.R, 0), sn = L.filter(o => o.ne).reduce((s, o) => s + o.R, 0);
  return { d: { v: g, rn, sn, frn: null, fsn: null, br: null, hi: 5, lo: 2 }, L };
};
const phrase = (spec, o) => { const { d, L } = jour(spec, o); return A.resume7(d, L, null, 200).un; };
const calme = H.map(() => [10, 25]);

// 1. le cas de Raph : 9 mm à 1 h (modérée), 1 ; 0,3 ; 0,2 ; 0,8 ; 3,7 (affiché 4) ; 2 ; 1 mm. Vent violent l'après-midi (le reste de la journée venté)
const R19 = [[9], [1], [.3], [.2], [.8], [3.7], [2], [1]];
const v19 = [[30, 60], [35, 70], [30, 60], [35, 70], [45, 100], [40, 90], [30, 70], [25, 60]];
let s = phrase(R19, { vent: v19 });
eq(s, 'Pluie modérée en fin de nuit, puis matinée grise ; pluie faible de l’après-midi au soir (18 mm en tout), vent violent de sud-ouest, rafales jusqu’à 100 km/h.', 'samedi 19 de Raph (vent de toute la journée)');
ordre(s, 'samedi 19');
// même jour, vent violent seulement la nuit : dit avec la fin de nuit, en tête
s = phrase(R19, { vent: [[45, 100], [40, 90], [20, 40], [15, 35], [15, 35], [20, 45], [15, 40], [15, 35]] });
eq(s, 'Pluie modérée en fin de nuit, avec un vent violent de sud-ouest et des rafales jusqu’à 100 km/h, puis matinée grise ; pluie faible de l’après-midi au soir (18 mm en tout).', 'samedi 19, vent violent seulement la nuit');
ordre(s, 'samedi 19, vent de nuit');

// 2. pluie surtout en fin de nuit, puis toute la journée d'un seul tenant (avant : « Pluie faible toute la journée (15 mm), plus soutenue en fin de nuit »)
s = phrase([[6], [2], [1], [1], [1], [1], [1], [1]], { vent: calme });
eq(s, 'Pluie modérée en fin de nuit, puis faible du matin au soir (14 mm en tout).', 'pluie plus forte en fin de nuit, puis faible tout le jour');
ordre(s, 'd’un seul tenant');
s = phrase([[5], [2], [2], [2]], { vent: calme, c: .97 });
eq(s, 'Pluie modérée en fin de nuit, puis faible le matin (11 mm en tout), ciel gris l’après-midi.', 'fin de nuit et matin, plus forte la nuit');
// d'un seul tenant, même mot des deux côtés (ici : cumul trop incertain pour un adjectif) : « soutenue », puis « plus faible » (Grenoble, mardi 22)
{ const { d, L } = jour([[.5], [5], [3.8], [3], [2], [.8], null, null]); d.frn = [8, 40]; s = A.resume7(d, L, null, 200).un; }
eq(s, 'Pluie soutenue en fin de nuit, puis plus faible en journée (15 mm en tout).', 'même mot, plus forte la nuit (Grenoble, mardi 22)');
ordre(s, 'Grenoble mardi 22');
// même pluie la nuit et l'après-midi : « de nouveau »
s = phrase([[2], [1], null, null, [2], [1], null, null], { vent: calme });
eq(s, 'Pluie faible en fin de nuit, puis matinée grise ; de nouveau de la pluie l’après-midi (6 mm en tout).', 'même pluie : de nouveau');
ordre(s, 'de nouveau');
// le soir seulement après la nuit : ciel de la journée au milieu
s = phrase([[2], [1], null, null, null, null, [2], null], { vent: calme, c: .5 });
eq(s, 'Pluie faible en fin de nuit, puis soleil et nuages en alternance ; de nouveau de la pluie le soir (5 mm en tout).', 'fin de nuit et soir');
ordre(s, 'fin de nuit et soir');
// quelques gouttes la nuit, vraie pluie l'après-midi
s = phrase([[.4], null, null, null, [3], [2], null, null], { vent: calme });
eq(s, 'Quelques gouttes en fin de nuit, puis matinée grise ; pluie faible l’après-midi (5 mm en tout).', 'quelques gouttes la nuit');

// 3. pluie seulement en fin de nuit : la phrase commence par elle (inchangé)
s = phrase([[3], [1], null, null, null, null, null, null], { vent: calme, c: .97 });
eq(s, 'Pluie faible en fin de nuit (4 mm), puis journée grise.', 'pluie seulement en fin de nuit');
ordre(s, 'seulement la nuit');
s = phrase([[3], [1], null, null, null, null, null, null], { vent: [[35, 70], [30, 60], [15, 30], [10, 25], [10, 25], [10, 25], [10, 25], [10, 25]], c: .97 });
eq(s, 'Pluie faible en fin de nuit (4 mm), avec un vent fort de sud-ouest et des rafales jusqu’à 70 km/h, puis journée grise.', 'pluie et vent fort seulement en fin de nuit');

// 4. pluie soutenue l'après-midi : ordre inchangé
s = phrase([null, null, [2], [2], [5], [2], null, null], { vent: calme });
eq(s, 'Pluie faible en journée (11 mm), plus soutenue l’après-midi.', 'pluie plus soutenue l’après-midi (inchangé)');
s = phrase([null, null, null, null, [12], [3], [1], null], { vent: calme });
eq(s, 'Matinée grise, pluie forte de l’après-midi au soir (16 mm).', 'pluie forte l’après-midi (inchangé)');
// la nuit et le matin, plus soutenue le matin : inchangé (la fin de nuit est déjà en tête)
s = phrase([[2], [3], [5], null, null, null, null, null], { vent: calme });
eq(s, 'Pluie faible en fin de nuit et le matin (10 mm), plus soutenue le matin, ciel gris l’après-midi.', 'plus soutenue le matin (inchangé)');

// 5. neige en fin de nuit
s = phrase([[2, 'n'], [1, 'n'], null, null, null, null, [1, 'n'], null], { vent: calme });
eq(s, 'Neige en fin de nuit, puis journée grise ; de nouveau de la neige le soir (4 cm en tout).', 'neige en fin de nuit, puis le soir');
ordre(s, 'neige');
s = phrase([[3, 'n'], [1, 'n'], null, null, [2], [1], null, null], { vent: calme });
eq(s, 'Neige en fin de nuit (4 cm), puis matinée grise ; pluie faible l’après-midi (3 mm).', 'neige la nuit, pluie l’après-midi : chacune son cumul');
ordre(s, 'neige puis pluie');
s = phrase([[.4, 'n'], null, null, null, null, null, [.3, 'n'], null], { vent: calme });
ordre(s, 'quelques flocons');
has(s, 'Quelques flocons en fin de nuit', 'quelques flocons d’abord');

// 6. vent fort la nuit, journée sèche
s = phrase([], { vent: [[35, 75], [30, 60], [15, 35], [10, 30], [10, 25], [10, 25], [10, 25], [10, 25]], c: .5 });
eq(s, 'Vent fort de sud-ouest en fin de nuit, rafales jusqu’à 75 km/h, puis soleil et nuages en alternance.', 'vent fort la nuit, journée sèche');
ordre(s, 'vent de nuit');
// vent fort la nuit ET l'après-midi : en fin de phrase, sans moment (inchangé)
s = phrase([], { vent: [[35, 75], [30, 60], [15, 35], [10, 30], [30, 60], [10, 25], [10, 25], [10, 25]], c: .5 });
eq(s, 'Soleil et nuages en alternance, vent fort de sud-ouest, rafales jusqu’à 75 km/h.', 'vent fort la nuit et l’après-midi (inchangé)');
// vent fort la nuit et pluie toute la journée : « ; » (pas de « puis » avant une pluie qui a déjà commencé)
s = phrase([[1], [1], [1], [1], [1], [1], [1], [1]], { vent: [[35, 75], [30, 60], [15, 35], [10, 30], [10, 25], [10, 25], [10, 25], [10, 25]] });
eq(s, 'Vent fort de sud-ouest en fin de nuit, rafales jusqu’à 75 km/h ; pluie faible toute la journée (8 mm).', 'vent de nuit, pluie toute la journée');

// 7. risque d'averse en fin de nuit (journée sèche)
s = phrase([], { vent: calme, c: .5, rq: [40, 30, null, null, null, null, null, null] });
eq(s, 'Une averse n’est pas exclue en fin de nuit, puis soleil et nuages en alternance.', 'risque en fin de nuit');
s = phrase([], { vent: calme, c: .5, rq: [40, null, 30, null, null, null, null, null] });
eq(s, 'Une averse n’est pas exclue en fin de nuit et le matin, sinon soleil et nuages en alternance.', 'risque en fin de nuit et le matin');
s = phrase([], { vent: calme, c: .5, rq: [null, null, null, null, 40, null, null, null] });
eq(s, 'Soleil et nuages en alternance, une averse n’est pas exclue l’après-midi.', 'risque l’après-midi (inchangé)');

console.log(`\n${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
