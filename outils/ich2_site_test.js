// Essai des textes de la fenêtre Scénarios avec ICON-CH2 (app.js : s2Jour, s2Role, s2Phrase) : un modèle de plus de J+2 à J+4, sa part (c2) qui baisse
// près du bord de sa zone, et rien de changé hors de sa zone (ligne absente, mêmes phrases qu'avant).
// Lancer : node outils/ich2_site_test.js   (app.js chargé tel quel dans Node, bouchons pour le navigateur, comme outils/scenarios_test.js)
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { s2Jour, s2Role, s2Phrase, S2N, S3COL, S3MAIL, S3ORD, SC_MOD, FIAB_MOD };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
// fichier m/<dép>.json fabriqué (forme de collecte.par_modele_json) : 3 communes ; jour J+3 au pas des jours (mode « j »)
// commune 0 : cœur de la zone (c2 = 30) ; 1 : près du bord (c2 = 10) ; 2 : hors zone (ICON-CH2 sans valeur)
const D = '2026-12-19', u = [2, 10];
const lig = (dx, dn, mo) => [dx.map(v => v == null ? null : v * 2), dn.map(v => v == null ? null : v * 2), ...[0, 1, 2, 3].map(q => mo.map(x => x == null ? null : Math.round(x[q] * 10)))];
const M = { v: 1, u, jours: [D], mode: ['j'], nh: [0], ens: [[0, 0, 0]], fi: [null], c2: [30, 10, 0],
  mods: [['ifs', 'arp', 'icon', 'gfs', 'ch2']],
  x: [[lig([0, 0, 0], [0, 0, 0], [[0, 0, 2, 0], [0, 0, 2, 0], [0, 0, 2, 0]]), lig([1, 1, 1], [0, 0, 0], [[0, 0, 1.5, 0], [0, 0, 1.5, 0], [0, 0, 1.5, 0]]),
       lig([-1, -1, -1], [0, 0, 0], [[0, 0, 3, 0], [0, 0, 3, 0], [0, 0, 3, 0]]), lig([0, 0, 0], [1, 1, 1], [[0, 0, 2.5, 0], [0, 0, 2.5, 0], [0, 0, 2.5, 0]]),
       lig([2, 2, null], [-1, -1, null], [[0, 0, 4, 0], [0, 0, 4, 0], null])]] };
const J0 = A.s2Jour({ M, row: 0 }, D), J1 = A.s2Jour({ M, row: 1 }, D), J2 = A.s2Jour({ M, row: 2 }, D);
console.log('1. lignes du tableau');
vrai(J0.mods.map(m => m.k).join() === 'ifs,arp,icon,gfs,ch2' && J0.c2 === 30, `cœur de la zone : ICON-CH2 dans le tableau, part ${J0.c2} %`);
vrai(J2.mods.map(m => m.k).join() === 'ifs,arp,icon,gfs', 'hors zone : pas de ligne ICON-CH2 (valeurs absentes)');
vrai(A.S2N.ch2[0] === 'ICON-CH2' && /MeteoSwiss/.test(A.S2N.ch2[1]) && A.S3COL.ch2 && A.S3MAIL.ch2 === '2 km' && A.S3ORD.indexOf('ch2') === A.S3ORD.indexOf('icon') + 1, 'nom, couleur, maille, ordre (après ICON)');
vrai(A.SC_MOD.some(x => x[0] === 'ch2') && A.FIAB_MOD.ch2 === 'ICON-CH2', 'ancienne fenêtre (four.m) et page Fiabilité');
console.log('2. rôle des modèles');
const avant = 'Au-delà de la portée d’AROME, notre prévision mélange ces modèles : ICON et IFS comptent le plus pour la température ; pour la pluie, elle suit ce que voit la majorité.';
console.log('    cœur : ' + A.s2Role(J0)); console.log('    bord : ' + A.s2Role(J1)); console.log('    hors : ' + A.s2Role(J2));
vrai(A.s2Role(J0).includes('ICON-CH2, ICON et IFS comptent le plus pour la température'), 'cœur de la zone : ICON-CH2 parmi ceux qui comptent le plus');
vrai(A.s2Role(J1).includes('ICON et IFS comptent le plus pour la température, ICON-CH2 un peu (ce lieu est près du bord de sa zone)'), 'près du bord : ICON-CH2 compte un peu');
vrai(A.s2Role(J2) === avant, 'hors zone : texte exactement comme avant');
vrai(A.s2Role({ ...J0, mods: J0.mods.filter(m => m.k !== 'icon') }).startsWith('Au-delà de la portée d’AROME, notre prévision mélange ces modèles : ICON-CH2 et IFS comptent le plus'), 'sans ICON-EU : ICON-CH2 et IFS');
vrai(A.s2Role({ mode: 'h', mods: [], w: [0, 0, 0] }).startsWith('AROME, le plus précis'), 'jours heure par heure : inchangé');
console.log('3. phrase');
const d = { hi: 5, lo: 0, R: 2.4, sn: 0, v: null };
const nous = [0, 0, 2.4, 0];
const ph0 = A.s2Phrase(J0, d, nous), ph2 = A.s2Phrase(J2, d, nous); console.log('    cœur : ' + ph0); console.log('    hors : ' + ph2);
vrai(/^Les cinq modèles voient la pluie l’après-midi/.test(ph0), '« Les cinq modèles » quand ICON-CH2 est dans le tableau');
vrai(/^Les quatre modèles voient la pluie l’après-midi/.test(ph2), 'hors zone : « Les quatre modèles », comme avant');
const nb = s => (s.match(/(\d+(?:,\d+)?)\s?(?:\u00a0)?mm/g) || []);
vrai(nb(ph0).every(x => ['2,4', '1,5', '4', '3'].some(v => x.startsWith(v))), `chiffres cités = lignes du tableau ou notre prévision : ${nb(ph0).join(' ; ')}`);
const J0s = { ...J0, mods: J0.mods.map(m => m.k === 'ch2' ? { ...m, mo: [0, 0, 0, 1.2], r: 1.2 } : m) };
const ph3 = A.s2Phrase(J0s, d, nous); console.log('    ICON-CH2 seul le soir : ' + ph3);
vrai(/ICON-CH2 en voit aussi le soir \(1,2\s?mm\)/.test(ph3.replace(/\u00a0/g, ' ')), 'minorité : « ICON-CH2 en voit aussi le soir (1,2 mm) »');
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok})`); process.exit(ko ? 1 : 0);
