// Essai des pastilles de température de la carte « En direct », mode Observé (demande de Raph du 18/12, revue à 11 h 29 et 11 h 54) : valeur au dixième, couleur franche
// de la prévision selon la valeur écrite, chiffre sombre ou blanc (le plus contrasté), pastilles sans chevauchement (léger contact), point visible pour chaque autre station
// à tous les zooms, priorités, toutes les stations chiffrées au zoom serré (éventail), temps de calcul.
// Lancer : node outils/obs_pastilles_test.js [obsc.json]   (relevés des stations ; sans fichier, seules les règles de couleur et d'arrondi sont essayées)
// app.js est chargé tel quel dans Node, le navigateur étant remplacé par des bouchons (comme lpn_ecart_test.js) ; on récupère ses fonctions internes.
const fs = require('fs'), path = require('path');
const csrc = fs.readFileSync(path.join(__dirname, '..', 'site', 'carte.js'), 'utf8'), window0 = {};
new Function('window', csrc.slice(csrc.indexOf('window.EMB_PAL = {'), csrc.indexOf('\n', csrc.indexOf('window.EMB_PAL.css'))))(window0); globalThis.EMB_PAL = window0.EMB_PAL;   // palettes du site
const charge = f => {
  const src = fs.readFileSync(f, 'utf8');
  const mk = () => { const g = function () { return P; }; const P = new Proxy(g, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : P, apply: () => P, construct: () => P, has: () => true }); return P; };
  const BOU = mk(), WS = {}, WIN = new Proxy(WS, { get: (t, k) => k in WS ? WS[k] : typeof k === 'string' && /^[A-Z_]/.test(k) ? undefined : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { WS[k] = v; return true; } });
  // largeur du texte : à peu près celle d'un 12 px gras (chiffres et signe moins 7,2 px, virgule 3 px, degré 4,5 px)
  const CV = { getContext: () => ({ font: '', measureText: s => ({ width: [...s].reduce((m, c) => m + (c === '°' ? 4.5 : c === ',' ? 3 : 7.2), 0) }) }) };
  const STO = { getItem: () => null, setItem() {}, removeItem() {} }, SPEC = { window: WIN, self: WIN, document: new Proxy({}, { get: (t, k) => k === 'baseURI' ? 'https://x/' : k === 'title' ? '' : k === 'createElement' ? (n => n === 'canvas' ? CV : BOU) : BOU }),
    navigator: { userAgent: 'node', platform: 'x', maxTouchPoints: 0 }, fetch: () => new Promise(() => {}), localStorage: STO, sessionStorage: STO, location: { search: '', hash: '', href: 'https://x/', pathname: '/', host: 'x', origin: 'https://x' },
    getComputedStyle: () => ({ fontFamily: 'Inter' }), EMB_PAL: globalThis.EMB_PAL };
  const G = new Proxy({}, { has: (t, k) => k !== '__PF', get: (t, k) => k === Symbol.unscopables ? undefined : k in SPEC ? SPEC[k] : k in globalThis ? globalThis[k] : BOU, set: (t, k, v) => { globalThis[k] = v; return true; } });
  const m = '\ndemarre(0);\n}', i = src.indexOf(m); if (i < 0) throw new Error('fin du bloc principal introuvable dans app.js');
  const p = i + m.length - 1;
  globalThis.__PF = {};
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { obPast, obDix, obPTxt, obPCoul, obPTC, obCtr, OBSOMBRE, obPlaceP, obPlace, OBH_P, OBCONT, OBSERRE, larg, my, Y1 };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (v === att) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };
const vrai = (c, txt) => eq(!!c, true, txt);

// 1. valeur au dixième, écriture française (virgule, vrai signe moins), jamais « −0,0 »
for (const [v, t] of [[4.2, '4,2°'], [-0.3, '−0,3°'], [-0.04, '0,0°'], [0, '0,0°'], [9.6, '9,6°'], [-17.1, '−17,1°'], [14.7, '14,7°'], [-10.5, '−10,5°'], [10, '10,0°']]) eq(A.obPTxt(v), t, `écriture de ${v} °C`);
eq(A.obPast('t') && A.obPast('tn') && A.obPast('tx'), true, 'pastilles pour température, mini et maxi');
eq(A.obPast('v') || A.obPast('fx') || A.obPast('rj'), false, 'vent, rafales et pluie gardent leurs étiquettes');
const lw = t => Math.max(A.OBH_P + 6, A.larg(t, 'x') + 10); console.log(`largeur des pastilles : « 4,2° » ${lw('4,2°')} px, « −0,3° » ${lw('−0,3°')} px, « −17,1° » ${lw('−17,1°')} px`);
vrai(lw('−17,1°') <= 52, 'pastille la plus large (« −17,1° ») de 52 px au plus');

// 2. couleurs franches de la prévision (paliers de 2 °C), même valeur écrite ⇒ même couleur ; chiffre sombre ou blanc, le plus contrasté
const P = EMB_PAL.t.c; for (let j = 0; j < P.length; j++) eq(A.obPCoul(-20 + 2 * j + .5), P[j], `palier ${-20 + 2 * j} °C : couleur de la prévision`);
const parTxt = new Map(); let deux = 0; for (let k = -300; k <= 450; k++) { const v = k / 10, t = A.obPTxt(v), c = A.obPCoul(v); if (parTxt.has(t) && parTxt.get(t) !== c) deux++; parTxt.set(t, c); } eq(deux, 0, 'même valeur écrite, même couleur');
eq(A.obPCoul(-0.04), A.obPCoul(0.3), '« 0,0° » (−0,04 °C) a la couleur de 0 à 2 °C');
let pire = 99; for (const c of P) { const t = A.obPTC(c), r = A.obCtr(c, t); pire = Math.min(pire, r); if (A.obCtr(c, t === '#FFFFFF' ? A.OBSOMBRE : '#FFFFFF') > r) { ko++; console.log('ÉCHEC couleur du chiffre moins contrastée que l’autre sur ' + c); } }
vrai(pire >= 4.3, `contraste du chiffre ≥ 4,3:1 sur toutes les couleurs (pire : ${pire.toFixed(2)})`);
eq(A.obPTC(A.obPCoul(10)), A.OBSOMBRE, 'chiffre sombre sur le jaune (10 °C)'); eq(A.obPTC(A.obPCoul(-1)), A.OBSOMBRE, 'chiffre sombre sur le bleu pâle (−1 °C)');
eq(A.obPTC(A.obPCoul(-15)), '#FFFFFF', 'chiffre blanc sur le violet (−15 °C)'); eq(A.obPTC(A.obPCoul(27)), '#FFFFFF', 'chiffre blanc sur le rouge (27 °C)');
console.log('Chiffre selon la couleur : ' + P.map((c, j) => `${-20 + 2 * j}:${A.obPTC(c) === '#FFFFFF' ? 'blanc' : 'sombre'}`).join(' '));

// 3. placement sur les vrais relevés (vues du téléphone, 390 × 678 px, relevés du 17/12) : vue France, vue Alpes, un cran plus près, zoom serré autour de Grenoble
const f = process.argv[2]; if (f && fs.existsSync(f)) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8')), O = { j }, sz = [390, 678], m = [78, 136], cache = [[12, 12, 230, 46], [266, 12, 378, 152], [0, 636, 390, 678]];
  const VUES = { france: [1085, -648, 0], alpes: [3982, -3096, -1320], alpes_plus: [5774, -4610, -2056], grenoble: [8372, -6650, -2905] };
  const res = {}, iV = j.st.findIndex(s => /Chartreuse/.test(s[0]));
  for (const [nom, [w, px, py]] of Object.entries(VUES)) {
    const h = w * .625, base = { O, k: 't', alt: 15, w, h, px, py, sz, fort: w >= 9500, cache, m, q0: Date.parse(j.t) };
    // temps : meilleur de 15 passages, ancien et nouveau placement en alternance (Node compile au premier passage ; machine partagée)
    let R, ms = 1e9, ma = 1e9, anc; for (let r = 0; r < 15; r++) { let t0 = process.hrtime.bigint(); R = A.obPlaceP({ ...base, vil: null }); ms = Math.min(ms, Number(process.hrtime.bigint() - t0) / 1e6);
      t0 = process.hrtime.bigint(); anc = A.obPlace({ ...base, vil: null }); ma = Math.min(ma, Number(process.hrtime.bigint() - t0) / 1e6); }
    const dedans = e => e[1] >= 0 && e[1] <= sz[0] && e[2] >= 0 && e[2] <= sz[1], H = R.hh;
    const sousEnc = (X, Y) => cache.some(c => X > c[0] - 3 && X < c[2] + 3 && Y > c[1] - 3 && Y < c[3] + 3);   // sous un encart : la carte y est cachée
    const ecran = j.st.map((s, i) => [i, px + (s[2] + 12.6) / 22.5 * w, py + (A.Y1 - A.my(s[1])) / 14.0625 * h]).filter(([i, X, Y]) => j.c.t[i] != null && X >= 0 && X <= sz[0] && Y >= 0 && Y <= sz[1] && !sousEnc(X, Y));
    const nP = R.pil.filter(dedans).length, nA = anc.lab.filter(dedans).length;
    // chevauchement entre pastilles : léger contact au plus
    let pireChev = 0, enc = true; for (let a = 0; a < R.pil.length; a++) { const e = R.pil[a]; for (const c of cache) if (e[3] < c[2] && e[3] + e[5] > c[0] && e[4] < c[3] && e[4] + H > c[1]) enc = false;
      for (let b = 0; b < a; b++) { const d = R.pil[b], ox = Math.min(e[3] + e[5], d[3] + d[5]) - Math.max(e[3], d[3]), oy = Math.min(e[4] + H, d[4] + H) - Math.max(e[4], d[4]); if (ox > 0 && oy > 0) pireChev = Math.max(pireChev, Math.min(ox, oy)); } }
    // chaque station de l'écran (hors encarts) : une pastille, ou un point visible qui la montre (hors de toute pastille, à 30 px au plus de sa station, 46 px dans un amas)
    const parP = new Map(R.rep.map(([i, n]) => [i, R.pts[n]])), parL = new Set(R.pil.map(e => e[0])); let sans = 0, cache_ = 0, loinP = 0, loin30 = 0;
    for (const [i, X, Y] of ecran) { if (parL.has(i)) continue; const p = parP.get(i); if (!p) { sans++; continue; } const dd = Math.hypot(p[1] - X, p[2] - Y); loinP = Math.max(loinP, dd); if (dd > 30) loin30++; }
    for (const p of R.pts) if (R.pil.some(e => p[1] + 3 > e[3] && p[1] - 3 < e[3] + e[5] && p[2] + 3 > e[4] && p[2] - 3 < e[4] + H)) cache_++;
    const nDec = R.pts.filter(p => p[4] && dedans(p)).length, nPts = R.pts.filter(dedans).length;
    res[nom] = { R, part: nP / ecran.length, nP };
    console.log(`${nom} (largeur de carte ${w} px) : ${ecran.length} stations à l'écran (hors encarts), ${nP} pastilles (avant : ${nA} étiquettes), ${nPts} points pour les ${ecran.length - nP} autres stations (dont ${nDec} posés au bord d'une pastille) ; chevauchement maxi ${pireChev.toFixed(1)} px ; temps ${ms.toFixed(1)} ms (ancien ${ma.toFixed(1)} ms)`);
    vrai(nP >= nA * .85, `${nom} : densité de pastilles proche de l'ancienne (${nP} contre ${nA} étiquettes)`);
    vrai(pireChev <= 2 * A.OBCONT + .01, `${nom} : pastilles sans chevauchement (léger contact au plus : ${pireChev.toFixed(1)} px)`);
    eq(sans, 0, `${nom} : toute station sans pastille a son point`); eq(cache_, 0, `${nom} : aucun point sous une pastille`); vrai(loinP <= 46, `${nom} : point à 46 px au plus de sa station, dans un amas de pastilles (${loinP.toFixed(1)} px)`); vrai(loin30 <= 3, `${nom} : 3 stations au plus montrées par un point à plus de 30 px (${loin30})`);
    vrai(enc, `${nom} : aucune pastille sous les encarts`); vrai(ms < 150, `${nom} : placement en moins de 150 ms dans Node (${ms.toFixed(1)} ms)`);
    // la plus chaude et la plus froide de la vue (hors encarts) ont leur pastille, posées parmi les premières
    const vals = ecran.filter(([i, X, Y]) => !cache.some(c => X > c[0] - 30 && X < c[2] + 30 && Y > c[1] - 12 && Y < c[3] + 12)).map(([i]) => [i, j.c.t[i]]);
    const mx = vals.reduce((a, b) => b[1] > a[1] ? b : a), mn = vals.reduce((a, b) => b[1] < a[1] ? b : a), pos = x => R.pil.findIndex(e => e[0] === x[0]);
    vrai(pos(mx) >= 0 && pos(mx) < 3 && pos(mn) >= 0 && pos(mn) < 3, `${nom} : la plus chaude (${mx[1]} °C) et la plus froide (${mn[1]} °C) de la vue ont leur pastille`);
    if (iV >= 0) { const s = j.st[iV], Rv = A.obPlaceP({ ...base, vil: { n: 'Saint-Pierre-de-Chartreuse', x: (s[2] + 12.6) / 22.5, y: (A.Y1 - A.my(s[1])) / 14.0625 } });
      vrai(Rv.pil[0] && Rv.pil[0][0] === iV, `${nom} : la station de la ville choisie (${s[0]}) passe en premier`); }
  }
  console.log(`part des stations de l'écran avec pastille : ${Object.keys(VUES).map(k => k + ' ' + (res[k].part * 100).toFixed(0) + ' %').join(', ')}`);
  vrai(res.france.part < res.alpes.part && res.alpes.part < res.alpes_plus.part && res.alpes_plus.part <= res.grenoble.part, 'en zoomant, de plus en plus de stations ont leur pastille');
  // zoom serré : toutes les stations ont leur pastille, sauf celles collées à un encart (la pastille passerait sous le bouton : point)
  { const [w, px, py] = VUES.grenoble, h = w * .625, R = res.grenoble.R, L = new Set(R.pil.map(e => e[0])); let n = 0, t = 0;
    j.st.forEach((s, i) => { const X = px + (s[2] + 12.6) / 22.5 * w, Y = py + (A.Y1 - A.my(s[1])) / 14.0625 * h; if (j.c.t[i] == null || X < 25 || X > 365 || Y < 12 || Y > 666 || cache.some(c => X > c[0] - 30 && X < c[2] + 30 && Y > c[1] - 12 && Y < c[3] + 12)) return; t++; if (L.has(i)) n++; });
    eq(n, t, `zoom serré autour de Grenoble : toutes les stations (loin des boutons) ont leur pastille (${n} sur ${t})`); }
  const dec = res.grenoble.R.pil.filter(e => e[11]), loin = Math.max(0, ...dec.map(e => Math.hypot(e[1] - e[11][0], e[2] - e[11][1])));
  console.log(`zoom serré : ${dec.length} pastilles décalées en éventail (au plus ${loin.toFixed(0)} px de leur station, reliées par un trait)`); vrai(loin <= 60, 'éventail : pastille à 60 px au plus de sa station');
  eq(res.alpes.R.pil.filter(e => e[11]).length, 0, 'vue Alpes : pas d’éventail (seulement au zoom serré)');
}
console.log(`${ok} essais réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
