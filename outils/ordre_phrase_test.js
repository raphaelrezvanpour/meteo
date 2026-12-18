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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { lnTx7, resume7, grp7 };\n' + src.slice(p) + '\n}')(G);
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
    const lb = (o.lim || [])[i] == null ? null : o.lim[i];
    return { h, st: 3, ks: [h, h + 1, h + 2], R, ln: ty !== 'n' && lb != null && lb > (o.z || 200) ? lb : null, lb, ne: ty === 'n', me: ty === 'm', vg: false, im: R >= .2 ? (ty === 'n' ? 'neige' : 'pluie2') : 'tresnuageux', t: 4, f: 3, w: v[0], gu: v[1], a: o.dir == null ? 225 : o.dir, cm: ty === 'n' ? R : 0, rq: (o.rq || [])[i] == null ? null : o.rq[i] }; });
  L.forEach(x => { x.vp = x.R * (x.rq == null ? 1 : x.rq / 100) >= .5 - 1e-9; if (!x.vp && x.R >= .2) x.im = 'nuages'; });
  const g = { hr: Array.from({ length: 24 }, (_, k) => k), c: Array(24).fill(o.c == null ? .97 : o.c), r: Array(24).fill(0), dt: Array(24).fill(1) };
  L.forEach(o => o.ks.forEach(k => { g.r[k] = o.R / 3; }));
  const rn = L.filter(o => !o.ne).reduce((s, o) => s + o.R, 0), sn = L.filter(o => o.ne).reduce((s, o) => s + o.R, 0);
  return { d: { v: g, rn, sn, frn: null, fsn: null, br: null, hi: 5, lo: 2 }, L };
};
const phrase = (spec, o = {}) => { const { d, L } = jour(spec, o); return A.resume7(d, L, null, o.z || 200).un; };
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
eq(s, 'Pluie modérée en fin de nuit, faible du matin au soir (14 mm en tout).', 'pluie plus forte en fin de nuit, puis faible tout le jour');
ordre(s, 'd’un seul tenant');
s = phrase([[5], [2], [2], [2]], { vent: calme, c: .97 });
eq(s, 'Pluie modérée en fin de nuit, faible le matin (11 mm en tout), ciel gris l’après-midi.', 'fin de nuit et matin, plus forte la nuit');
// cumul trop incertain pour un adjectif (Grenoble, mardi 22) : « pluie » sans intensité, comme avant ; plus de « plus soutenue en fin de nuit » en fin de phrase
{ const { d, L } = jour([[.5], [5], [3.8], [3], [2], [.8], null, null]); d.frn = [8, 40]; s = A.resume7(d, L, null, 200).un; }
eq(s, 'Pluie jusqu’en fin d’après-midi (15 mm).', 'même mot, plus forte la nuit (Grenoble, mardi 22)');
ordre(s, 'Grenoble mardi 22');
// même pluie la nuit et l'après-midi : « de nouveau »
s = phrase([[2], [1], null, null, [2], [1], null, null], { vent: calme });
eq(s, 'Pluie faible en fin de nuit, puis matinée grise ; de nouveau de la pluie l’après-midi (6 mm en tout).', 'même pluie : de nouveau');
ordre(s, 'de nouveau');
// même pluie la nuit et l'après-midi, mais plus faible le soir (Rennes, samedi 19) : pas de « de nouveau » qui cacherait l'intensité de l'après-midi
s = phrase([[9], [1], null, null, [1], [5], [1.5], [.5]], { vent: calme });
eq(s, 'Pluie modérée en fin de nuit, puis matinée grise ; pluie modérée l’après-midi, faible le soir (18 mm en tout).', 'même pluie puis plus faible le soir');
// le soir seulement après la nuit : ciel de la journée au milieu
s = phrase([[2], [1], null, null, null, null, [2], null], { vent: calme, c: .5 });
eq(s, 'Pluie faible en fin de nuit, puis soleil et nuages en alternance ; de nouveau de la pluie le soir (5 mm en tout).', 'fin de nuit et soir');
ordre(s, 'fin de nuit et soir');
// quelques gouttes la nuit, vraie pluie l'après-midi
s = phrase([[1.2], null, null, null, [3], [2], null, null], { vent: calme, rq: [30, null, null, null, null, null, null, null] });
eq(s, 'Quelques gouttes en fin de nuit, puis matinée grise ; pluie faible l’après-midi (6 mm en tout).', 'quelques gouttes la nuit (1,2 mm à 30 %)');

// 3. pluie seulement en fin de nuit : la phrase commence par elle (inchangé)
s = phrase([[3], [1], null, null, null, null, null, null], { vent: calme, c: .97 });
eq(s, 'Pluie faible en fin de nuit (4 mm), puis journée grise.', 'pluie seulement en fin de nuit');
ordre(s, 'seulement la nuit');
s = phrase([[3], [1], null, null, null, null, null, null], { vent: [[35, 70], [30, 60], [15, 30], [10, 25], [10, 25], [10, 25], [10, 25], [10, 25]], c: .97 });
eq(s, 'Pluie faible en fin de nuit (4 mm), avec un vent fort de sud-ouest et des rafales jusqu’à 70 km/h, puis journée grise.', 'pluie et vent fort seulement en fin de nuit');

// 4. pluie plus forte l'après-midi ou le matin : chaque moment son intensité, dans l'ordre (avant : « Pluie faible en journée (11 mm), plus soutenue l’après-midi »)
s = phrase([null, null, [2], [2], [5], [2], null, null], { vent: calme });
eq(s, 'Pluie faible le matin, modérée l’après-midi (11 mm en tout).', 'pluie plus soutenue l’après-midi');
s = phrase([null, null, null, null, [12], [3], [1], null], { vent: calme });
eq(s, 'Matinée grise, pluie forte l’après-midi, faible le soir (16 mm en tout).', 'pluie forte l’après-midi, faible le soir');
// la nuit et le matin, plus soutenue le matin : inchangé (la fin de nuit est déjà en tête)
s = phrase([[2], [3], [5], null, null, null, null, null], { vent: calme });
eq(s, 'Pluie faible en fin de nuit, modérée le matin (10 mm en tout), ciel gris l’après-midi.', 'plus soutenue le matin');

// 4 bis. intensité moment par moment (demande de Raph du 18/12, Saint-Pierre-de-Chartreuse, samedi 19 : « Pluie forte du matin au soir (22 mm) ») :
// 4 h 0,5 mm (30 %), 7 h 1 mm (40 %), 10 h 0,2 mm (40 %), 13 h 0,2 mm (60 %), 16 h 3 mm, 19 h 14 mm, 22 h 2 mm : pas de vraie pluie avant 16 h
s = phrase([null, [.5], [1], [.2], [.2], [3], [14], [2]], { vent: calme, rq: [null, 30, 40, 40, 60, null, null, null] });
eq(s, 'Quelques gouttes le matin, pluie faible l’après-midi, forte le soir (21 mm en tout).', 'samedi 19 à Saint-Pierre : intensité moment par moment');
pas(s, 'du matin au soir', '« du matin au soir » sans vraie pluie le matin');
ordre(s, 'samedi 19 Saint-Pierre');
// picto de pluie en fin de nuit, même petit (0,9 mm sûr, sous le seuil de 12 % du créneau de 17 mm) : dit à ce moment (Raph, 18/12, samedi 19)
s = phrase([null, [.9], [2], [.5], null, [6], [17], [2]], { vent: calme });
has(s, 'en fin de nuit', 'picto de pluie à 4 h (0,9 mm) : la fin de nuit est dite');
ordre(s, 'picto à 4 h');
// même jour, vraie pluie le matin (1 mm sûr) : faible du matin à l'après-midi, forte le soir
s = phrase([null, [.5], [1], [.2], [.2], [3], [14], [2]], { vent: calme, rq: [null, 30, null, 40, 60, null, null, null] });
eq(s, 'Pluie faible en journée, forte le soir (21 mm en tout).', 'samedi 19, vraie pluie le matin');
// une seule intensité : un seul mot, sans « en tout » (inchangé)
s = phrase([[2], [2], [2], [2], [2], [2], [2], [2]], { vent: calme });
eq(s, 'Pluie faible toute la journée (16 mm).', 'même intensité toute la journée (inchangé)');
// averses (créneaux secs entre deux) : leur intensité moment par moment
// « averses » moment par moment (Raph, 18/12, Saint-Pierre, samedi 19, publication de 13 h 18) : un créneau sec entre deux moments ne fait plus dire
// « averses » pour toute la journée ; chaque moment de pluie continue (pictos de pluie) garde « pluie » et son intensité
s = phrase([null, [3], null, [12], null, [2], null, null], { vent: calme });
eq(s, 'Pluie faible en fin de nuit, forte le matin, faible l’après-midi (17 mm en tout).', 'créneaux secs entre les moments : pas d’averses');
// samedi 19 : 1 h sec, 4 h 1 mm (picto nuage, 40 %), 7 h 3 mm (40 %), 10 h 0,4 mm (40 %), 13 h sec, 16 h 4 mm, 19 h 20 mm, 22 h 1 mm
s = phrase([null, [1], [3], [.4], null, [4], [20], [1]], { vent: calme, rq: [null, 40, 40, 40, null, null, null, null] });
eq(s, 'Quelques gouttes en fin de nuit, pluie faible le matin, modérée l’après-midi, forte le soir (29 mm en tout).', 'samedi 19 (13 h 18) : pluie moment par moment, pas d’averses');
pas(s, 'averses', 'samedi 19 : pas d’averses sous des pictos de pluie');
// pictos d'averse sur la moitié de l'eau d'un moment : averses pour ce moment seulement
{ const { d, L } = jour([null, null, [3], [2], [5], [4], null, null], { vent: calme }); L[2].im = L[3].im = 'averse'; s = A.resume7(d, L, null, 200).un; }
eq(s, 'Quelques averses le matin, pluie modérée l’après-midi (14 mm en tout).', 'pictos d’averse le matin seulement');
// pluie plus forte la nuit, vent assez fort seulement la nuit (Bordeaux, dimanche 20) : le vent juste après la fin de nuit, puis la pluie avec son mot entier
s = phrase([[6], [2], [1], [1], [1], [1], [1], [1]], { vent: [[35, 58], [30, 50], [20, 45], [15, 40], [15, 35], [15, 35], [15, 30], [15, 30]] });
eq(s, 'Pluie modérée en fin de nuit, avec un vent assez fort de sud-ouest et des rafales jusqu’à 58 km/h, puis pluie faible du matin au soir (14 mm en tout).', 'vent de nuit, pluie plus forte la nuit');
ordre(s, 'Bordeaux dimanche 20');
// quelques dixièmes sans vraie pluie : rien (pas de « quelques gouttes » pour 0,3 mm)
s = phrase([[3], null, [.4], null, [.3], null, null, null], { vent: calme, rq: [null, null, 50, null, 50, null, null, null], c: .97 });
eq(s, 'Pluie faible en fin de nuit (4 mm), puis journée grise.', 'quelques dixièmes ensuite : rien');
// pluie forte au milieu de la nuit seulement, puis faible : forte d'abord
s = phrase([[12], [1], [1], [1], [1], [1], [1], [1]], { vent: calme });
eq(s, 'Pluie forte en fin de nuit, faible du matin au soir (19 mm en tout).', 'forte la nuit, faible ensuite');

// 5. neige en fin de nuit (18/12 : la neige s'écrit en mm d'eau, « (4 mm d’eau) » ; avant, des cm)
s = phrase([[2, 'n'], [1, 'n'], null, null, null, null, [1, 'n'], null], { vent: calme });
eq(s, 'Neige en fin de nuit, puis journée grise ; de nouveau de la neige le soir (4 mm d’eau en tout).', 'neige en fin de nuit, puis le soir');
ordre(s, 'neige');
s = phrase([[3, 'n'], [1, 'n'], null, null, [2], [1], null, null], { vent: calme });
eq(s, 'Neige en fin de nuit (4 mm d’eau), puis matinée grise ; pluie faible l’après-midi (3 mm).', 'neige la nuit, pluie l’après-midi : chacune son cumul');
ordre(s, 'neige puis pluie');
s = phrase([[.4, 'n'], null, null, null, null, null, [.3, 'n'], null], { vent: calme });
ordre(s, 'quelques flocons');
has(s, 'Quelques flocons en fin de nuit', 'quelques flocons d’abord');

// 5 bis. journée qui passe de la mêlée à la neige au village (demande de Raph du 18/12, Saint-Pierre-de-Chartreuse, mardi 22, village à 900 m) :
// 1 h 0,2 cm (neige, 800), 4 h 6 mm, 7 h 8 mm, 10 h 7 mm (mêlée, 1 000), 13 h 4 cm, 16 h 1,8 cm, 19 h 0,5 cm (neige, 800), 22 h sec.
// Avant : « Neige l’après-midi (7 cm), pluie et neige mêlées en fin de nuit et le matin (20 mm ; neige dès 1 000 m) »
const M22 = [[.2, 'n'], [6, 'm'], [8, 'm'], [7, 'm'], [4, 'n'], [1.8, 'n'], [.5, 'n'], null], L22 = [800, 1000, 1000, 1000, 800, 800, 800, null];
s = phrase(M22, { vent: calme, lim: L22, z: 900 });
eq(s, 'Pluie et neige mêlées en fin de nuit et le matin (21 mm), puis neige de l’après-midi au soir (7 mm d’eau), la limite s’abaissant de 1 000 à 800 m.', 'mardi 22 : mêlée puis neige, limite qui s’abaisse');
ordre(s, 'mardi 22');
// l'inverse : neige le matin, pluie l'après-midi, limite qui remonte
s = phrase([null, [2, 'n'], [3, 'n'], null, [3], [4], null, null], { vent: calme, lim: [null, 700, 800, null, 1100, 1200, null, null], z: 900 });
eq(s, 'Neige en fin de nuit et le matin (5 mm d’eau), puis pluie l’après-midi (7 mm), la limite remontant de 700 à 1 200 m.', 'neige puis pluie, limite qui remonte');
// neige la nuit, matin sec, pluie l'après-midi : la limite de la journée à la fin de la seconde partie
s = phrase([[2, 'n'], [3, 'n'], null, null, [3], [4], null, null], { vent: calme, lim: [700, 800, null, null, 1100, 1200, null, null], z: 900 });
eq(s, 'Neige en fin de nuit (5 mm d’eau), puis matinée grise ; pluie modérée l’après-midi (7 mm), la limite remontant de 700 à 1 200 m.', 'neige la nuit, pluie l’après-midi, limite qui remonte');
ordre(s, 'neige nuit pluie après-midi');
// cumul de l'en-tête qui ne retombe pas sur les cases (Chamrousse, samedi 19 : « de la neige le soir (4 cm) » au-dessus d'une case à 1,1 cm) : celui des cases
{ const { d, L } = jour([null, null, [1, 'm'], [.7, 'm'], [2, 'm'], [17, 'm'], [1.1, 'n'], null], { vent: calme }); d.sn = 4; d.rn = 16; s = A.resume7(d, L, null, 200).un; }
has(s, '(1 mm d’eau)', 'cumul de neige : celui des cases (en mm d’eau depuis le 18/12, comme la case : « 1 mm »)');
has(s, '(21 mm)', 'cumul de mêlée : celui des cases');
// même limite (100 m d'écart au plus) : comme avant, avec la pluie
s = phrase([null, [2, 'n'], [3, 'n'], null, [3], [4], null, null], { vent: calme, lim: [null, 900, 900, null, 1000, 1000, null, null], z: 950 });
has(s, '(7 mm ; neige dès 1 000 m)', 'limite presque constante : avec la pluie, comme avant');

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

// 8. type d'un créneau de 6 h fait d'un pas de neige et d'un pas de pluie (audit de cohérence du 18/12, samedi 26 à 7 h, Aussois : 0,1 mm de neige à 7 h à −3 °C,
// 0,2 mm de pluie à 10 h à 1 °C) : mêlée, et non plus « pluie » sous −3 °C
{ const g = { hr: [7, 10], r: [.1, .2], sn: [.1, 0], ty: [2, 0], i: ['nuages', 'nuages'], c: [.9, .9], t: [-3, 1], w: [10, 10], g: [20, 20], a: [180, 180], vg: [false, false], dt: [3, 3], z0: [2000, 2160] };
  const o = A.grp7(g, [0, 1], 7, 6); if (o.me && !o.ne) ok++; else { ko++; console.log('ÉCHEC créneau de 6 h neige puis pluie : mêlée attendue', o.ne, o.me); }
  const g2 = { ...g, r: [.05, .25], sn: [.05, 0] }, o2 = A.grp7(g2, [0, 1], 7, 6); if (!o2.me && !o2.ne) ok++; else { ko++; console.log('ÉCHEC presque toute la pluie au second pas : pluie attendue'); } }

console.log(`\n${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
