// Essai hors ligne du bandeau « vent fort / coup de vent / tempête » (choix de Raph du 18/12 : seulement là où l'on est concerné, pour toutes les communes)
// et de la page Tempête : seuils par type de lieu, au moins 2 heures au seuil, vigilance vent du département, mots, moment, valeur du tableau du lieu.
// Lancer : node outils/tempete_test.js
// app.js est chargé tel quel dans Node (bouchons à la place du navigateur, comme inversion_test.js). Séries témoins : rafales publiées le 18/12
// (branche donnees-essai, calcul de 3 h UTC), lues dans d/c/<dép>.webp ; l'épisode est celui du samedi 19.
const fs = require('fs'), path = require('path');
const MAINT = Date.parse('2026-12-18T11:00:00Z'); Date.now = () => MAINT;   // vendredi 18, midi à Paris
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { TP_SEUIL, TP_SUD, TP_H, tpType, tpNiv, tpRegle, tpVigi, tempeteIci, tpResume, prepare, V, serie, ms, phrase, '
    + 'setVigi: x => { VIGI = x; }, setLitt: x => { LITT = x; }, k0: () => cl(Math.round((Date.now() - ms(0)) / 36e5), 0, N - 1), off: () => OFF };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const RAC = path.join(__dirname, '..'), A = charge(path.join(RAC, 'site', 'app.js'));
let ok = 0, ko = 0; const eq = (v, att, txt) => { if (JSON.stringify(v) === JSON.stringify(att)) ok++; else { ko++; console.log(`ÉCHEC ${txt} : ${JSON.stringify(v)} au lieu de ${JSON.stringify(att)}`); } };

// 1. mêmes seuils que tempete.py (calcul de la page)
const py = fs.readFileSync(path.join(RAC, 'tempete.py'), 'utf8');
eq(JSON.parse(/SEUIL = (\{[^}]*\})/.exec(py)[1].replace(/'/g, '"')), A.TP_SEUIL, 'seuils de app.js = seuils de tempete.py');
eq(JSON.parse('[' + /SUD = \{([^}]*)\}/.exec(py)[1].replace(/'/g, '"') + ']').sort(), [...A.TP_SUD].sort(), 'Sud venté : mêmes départements');
eq(+/H_MIN, FEN, ND, NLIEUX = (\d+)/.exec(py)[1], A.TP_H, 'heures au seuil : même nombre');

// 2. type de lieu
eq(A.tpType('38', 891, false), 'interieur', 'Saint-Pierre-de-Chartreuse (891 m) : intérieur');
eq(A.tpType('44', 13, true), 'littoral', 'Saint-Nazaire : littoral');
eq(A.tpType('13', 6, true), 'littoral', 'Marseille, au bord de la mer : littoral');
eq(A.tpType('13', 200, false), 'sud', 'Aix-en-Provence (hors littoral) : Sud venté');
eq(A.tpType('2B', 300, false), 'sud', 'Corte : Sud venté');
eq(A.tpType('74', 1500, false), 'montagne', 'lieu à 1 500 m : montagne');
eq(A.tpType('74', 1499, false), 'interieur', 'lieu à 1 499 m : intérieur');
eq(A.tpType('06', 2100, true), 'montagne', 'la montagne passe avant le littoral');
eq(A.tpType('38', null, false), 'interieur', 'altitude inconnue : intérieur');

// 3. la règle seule (série des 48 h à venir)
const R = (g, ty, vg) => { const r = A.tpRegle(g, ty, vg); return [r.on, r.niv, r.m, r.vg]; };
const SPDC = [43, 52, 52, 52, 49, 38, 38, 37, 26, 27, 28, 29, 33, 35, 39, 47, 48, 49, 50, 51, 54, 56, 56, 56, 55, 53, 55, 52, 50, 46, 40, 44, 30, 31, 29, 30, 32, 32, 31, 31, 33, 29, 29];   // c38442, dès midi
const STN = [28, 30, 30, 28, 24, 23, 27, 36, 41, 49, 51, 59, 70, 73, 73, 79, 68, 62, 62, 66, 66, 71, 74, 76, 73, 77, 81, 95, 93, 89, 93, 94, 70, 51, 52, 47, 34, 42, 38, 50, 45, 45, 52];   // c44184
const CHA = [60, 63, 66, 64, 63, 57, 59, 53, 59, 55, 56, 60, 64, 69, 63, 76, 83, 86, 80, 78, 81, 82, 80, 73, 69, 69, 66, 60, 72, 73, 75, 71, 82, 92, 103, 109, 113, 114, 108, 110, 102, 100, 93];   // Chambon-sur-Lac c63077
eq(R(SPDC, 'interieur'), [false, 0, 56, 0], 'Saint-Pierre-de-Chartreuse, rafales jusqu’à 56 km/h : pas de bandeau');
eq(R(STN, 'littoral'), [true, 1, 95, 0], 'Saint-Nazaire, 95 km/h, 4 h au moins à 90 : vent fort');
eq(R(STN, 'interieur'), [true, 1, 95, 0], 'les mêmes rafales à l’intérieur : vent fort aussi (seuil 80)');
eq(R(STN, 'montagne'), [false, 0, 95, 0], 'les mêmes rafales en montagne : rien (seuil 110)');
eq(R(CHA, 'interieur'), [true, 2, 114, 0], 'Chambon-sur-Lac, 114 km/h : coup de vent');
eq(R([79, 79, 79], 'interieur'), [false, 0, 79, 0], '79 km/h à l’intérieur : sous le seuil');
eq(R([30, 80, 30], 'interieur'), [false, 0, 80, 0], 'une seule heure à 80 : pas de bandeau (2 h exigées)');
eq(R([80, 30, 81], 'interieur'), [true, 1, 81, 0], 'deux heures au seuil, même séparées : vent fort');
eq(R([99, 99], 'interieur'), [true, 1, 99, 0], '99 km/h : vent fort');
eq(R([100, 80], 'interieur'), [true, 2, 100, 0], '100 km/h à l’intérieur : coup de vent');
eq(R([120, 80], 'interieur'), [true, 3, 120, 0], '120 km/h à l’intérieur : tempête');
eq(R([89, 89, 89], 'littoral'), [false, 0, 89, 0], '89 km/h sur le littoral : rien');
eq(R([130, 95], 'littoral'), [true, 3, 130, 0], '130 km/h sur le littoral : tempête');
eq(R([85, 85, 85], 'sud'), [false, 0, 85, 0], 'mistral à 85 km/h : rien (seuil 90)');
eq(R([115, 112], 'montagne'), [true, 1, 115, 0], '115 km/h à 1 800 m : vent fort');
eq(R(SPDC, 'interieur', 3), [true, 0, 56, 3], 'vigilance orange vent du département : bandeau même à 56 km/h');
eq(R(SPDC, 'interieur', 4), [true, 0, 56, 4], 'vigilance rouge vent');
eq(R(SPDC, 'interieur', 2), [false, 0, 56, 0], 'vigilance jaune seule : pas de bandeau');
eq(A.tpRegle(STN, 'littoral').k, 27, 'Saint-Nazaire : créneau du pic (95 km/h)');

// 4. vigilance du département : vent violent (phénomène 1), orange ou rouge, en cours ou qui commence dans les 48 h
const h = x => new Date(MAINT + x * 36e5).toISOString();
A.setVigi({ maj: h(-1), noms: { 1: 'vent violent', 2: 'pluie-inondation' }, dep: { '44': [[1, 3, h(20), h(40)], [2, 3, h(0), h(30)]], '38': [[2, 4, h(0), h(10)]], '85': [[1, 3, h(50), h(60)]], '29': [[1, 3, h(-10), h(-1)]], '56': [[1, 2, h(0), h(5)], [1, 4, h(3), h(9)]] } });
eq(A.tpVigi('44'), [1, 3, h(20), h(40)], 'Loire-Atlantique : orange vent qui commence dans 20 h');
eq(A.tpVigi('38'), null, 'Isère : rouge pluie, pas de vent : rien');
eq(A.tpVigi('85'), null, 'Vendée : orange vent dans 50 h, hors des 48 h');
eq(A.tpVigi('29'), null, 'Finistère : vigilance terminée');
eq(A.tpVigi('56')[1], 4, 'Morbihan : la plus forte (rouge)');
eq(A.tpVigi('75'), null, 'Paris : rien');
A.setVigi(null);

// 5. de bout en bout, grandes villes du site (série de previsions.json, la même que leur tableau heure par heure)
const DON = process.env.DONNEES || path.join(RAC, '..', 'tempete-donnees');
if (fs.existsSync(path.join(DON, 'previsions.json'))) {
  const P = JSON.parse(fs.readFileSync(path.join(DON, 'previsions.json'), 'utf8'));
  if (P.run === '2026-12-18T03:00:00Z') {
    A.prepare(P); A.setLitt(new Set(JSON.parse(fs.readFileSync(path.join(RAC, 'site', 'littoral.json'), 'utf8'))));
    const vil = id => A.V.find(v => v.id === id), T = id => A.tempeteIci(vil(id));
    const sn = T('saint-nazaire');
    eq(sn && [sn.ty, sn.niv, sn.m, sn.titre, sn.sous], ['littoral', 1, 95, 'Vent fort demain après-midi', 'rafales jusqu’à 95\u00a0km/h à Saint-Nazaire'], 'bandeau de Saint-Nazaire');
    if (sn) { const S = A.serie(vil('saint-nazaire')), k0 = A.k0(), g = S.g.slice(k0, k0 + 48);
      eq(S.g[sn.kp], sn.m, 'la valeur du bandeau est celle du tableau heure par heure, au créneau du pic');
      eq(Math.max(...g), sn.m, 'et c’est la plus forte des 48 h');
      eq(new Date(A.ms(sn.kp)).toISOString(), '2026-12-19T14:00:00.000Z', 'pic : samedi 15 h, heure de Paris (« après-midi »)'); }
    // phrase du haut : le pic des 48 h, même valeur et même moment que le bandeau, quand il dépasse la rafale des 24 h citée
    { const v = vil('saint-nazaire'), S = A.serie(v); eq(A.phrase(S, v, A.k0()), 'Ça va souffler fort cette nuit, rafales jusqu’à 79\u00a0km/h, jusqu’à 95\u00a0km/h demain après-midi', 'phrase du haut de Saint-Nazaire'); }
    { const v = vil('brest'), ph = A.phrase(A.serie(v), v, A.k0()); eq(/, jusqu’à \d+\u00a0km\/h (demain|cette|ce|samedi|dimanche)/.test(ph), false, 'Brest (pas de bandeau) : phrase sans ajout'); }
    { const v = vil('nantes'), ph = A.phrase(A.serie(v), v, A.k0()); eq(ph, 'Ça va souffler fort cette nuit, rafales jusqu’à 83\u00a0km/h', 'Nantes : pic des 48 h à 84, 1 km/h de plus seulement : phrase sans ajout'); }
    { const v = vil('la-rochelle'), ph = A.phrase(A.serie(v), v, A.k0()); eq(ph, 'Ça va souffler fort cette nuit, rafales jusqu’à 83\u00a0km/h, jusqu’à 92\u00a0km/h demain soir', 'La Rochelle : même valeur et même moment que son bandeau'); eq(T('la-rochelle').titre, 'Vent fort demain soir', 'bandeau de La Rochelle'); }
    eq(T('grenoble'), null, 'Grenoble : pas de bandeau');
    eq(T('marseille'), null, 'Marseille : pas de bandeau');
    eq(T('paris'), null, 'Paris : pas de bandeau');
    const lr = T('la-rochelle'); eq(lr && [lr.ty, lr.niv, lr.m], ['littoral', 1, 92], 'La Rochelle : vent fort (92 km/h, littoral)');
    const br = T('brest'); eq(br, null, 'Brest : 83 km/h sur le littoral, sous son seuil de 90');
    // vigilance orange vent en Isère : Grenoble a le bandeau, avec sa vraie valeur
    A.setVigi({ maj: h(-1), noms: { 1: 'vent violent' }, dep: { '38': [[1, 3, h(-2), h(20)]] } });
    const gr = T('grenoble'); eq(gr && [gr.titre, gr.niv, gr.vg], ['Vigilance orange vent', 0, 3], 'Grenoble en vigilance orange vent');
    if (gr) eq(gr.m, Math.max(...A.serie(vil('grenoble')).g.slice(A.k0(), A.k0() + 48)), 'Grenoble : valeur citée = maximum de son tableau');
    A.setVigi(null);
    // 6. page : résumé sur tempete.json (calculé par tempete.py sur les mêmes fichiers)
    const fj = path.join(process.env.TEMPETE_JSON || '/tmp/tpsortie/tempete.json');
    if (fs.existsSync(fj)) { const J = JSON.parse(fs.readFileSync(fj, 'utf8')), Rs = A.tpResume(J);
      eq([Rs.on, Rs.niv, Rs.gm, Rs.gmL && Rs.gmL.n], [true, 2, 114, 'Chambon-sur-Lac'], 'page : coup de vent, rafale la plus forte 114 km/h à Chambon-sur-Lac');
      eq(Rs.conc.every(x => x.m === Math.max(...J.lieux.find(l => l[1] === x.id)[8].slice(Rs.i0, Rs.i1))), true, 'tableau : chaque rafale est le maximum de la série du lieu sur la fenêtre');
      eq(Rs.conc.every(x => x.niv > 0 && x.h >= A.TP_H && x.m >= x.s), true, 'tableau : seulement des lieux au seuil au moins 2 h');
      eq(Rs.gm, Math.max(...Rs.deps.map(d => d.m)), 'rafale la plus forte = maximum des départements');
      eq(Rs.regs.reduce((a, o) => a + o.nc, 0), Rs.nC, 'régions : la somme fait le total des communes concernées');
      console.log(`   page : ${Rs.nC} communes concernées, pic ${new Date(Rs.t(Rs.ipk)).toISOString()} (${Rs.pk} au seuil), régions ${Rs.regs.slice(0, 3).map(o => o.r + ' ' + o.nc).join(', ')}`); }
  } else console.log('(données d’un autre calcul que le 18/12 3 h UTC : essais de bout en bout sautés)');
} else console.log('(previsions.json introuvable : essais de bout en bout sautés ; DONNEES=dossier pour les lancer)');
console.log(`tempête : ${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
