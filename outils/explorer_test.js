// Essai des règles de la page Explorer (site/pages/explorer.js, bloc EXPLR) et de la barre du bas (site/app.js) : une, filtres, lignes de données. Lancer : node outils/explorer_test.js
const fs = require('fs'), path = require('path'), S = path.join(__dirname, '..', 'site');
const src = fs.readFileSync(path.join(S, 'pages', 'explorer.js'), 'utf8'), app = fs.readFileSync(path.join(S, 'app.js'), 'utf8');
const X = new Function(src.slice(src.indexOf('/* EXPLR:debut */'), src.indexOf('/* EXPLR:fin */')) + '\nreturn { EXPL_GROUPES, EXPL_TITRES, EXPL_PORTEE, EXPL_OUTILS, EXPL_ARTICLES, EXPL_LIRE, EXPL_LIGNES, explGroupes, explUne, explBorne };')();
const lg = d => app.split('\n').find(l => l.startsWith(d));
const B = new Function(`const SUIVI_DE = h => ['cyclones', 'crues', 'alertes', 'marees', 'oceans', 'tempete'].includes(h); let M = null; const mem = (k, d) => M ?? d;
${lg('const BARRE_DEF =')}\n${lg('const barreOk =')}\nconst barreLit = () => barreOk(M) ? M : BARRE_DEF;\n${app.slice(app.indexOf('const barreActif ='), app.indexOf('// raccourcis qui ouvrent une fonction'))}\nreturn { barreOk, barreActif, lit: m => { M = m; return barreLit(); } };`)();
let ok = 0, ko = 0; const eq = (v, a, t) => { if (JSON.stringify(v) === JSON.stringify(a)) ok++; else { ko++; console.log('ÉCHEC', t, ':', JSON.stringify(v), 'au lieu de', JSON.stringify(a)); } };
const now = Date.parse('2027-01-01T02:00+01:00'), jour = '2027-01-01', maj = '2027-01-01T00:30Z', vieux = '2026-12-25T00:00Z';
const dkm = (a, b, c, d) => { const r = Math.PI / 180; return 12742 * Math.asin(Math.sqrt(Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2)); };
const gre = { la: 45.19, lo: 5.72, dep: '38' }, L = (id, J, v = gre, n = now) => X.EXPL_LIGNES[id]({ J, v, now: n, jour, dkm });
// catalogue
const tous = X.EXPL_GROUPES.flatMap(g => g[2]); eq(tous.length, 15, '15 suivis'); eq(new Set(tous).size, 15, 'sans doublon'); eq(Object.keys(X.EXPL_PORTEE).length, 5, '5 lignes de données au plus'); eq(X.EXPL_OUTILS.length, 8, '8 outils');
eq(X.explGroupes(1)[0][2], ['oceans', 'vagues', 'marees'], 'filtre Mer : 3 cartes'); eq(X.explGroupes(4)[0][2].length, 2, 'filtre Climat : 2 cartes'); eq(X.explGroupes(5), [], 'Outils : pas de suivi');
for (const id of tous) { eq(fs.existsSync(path.join(S, 'img', 'explorer', id + '.webp')), true, 'image ' + id); eq(!!X.EXPL_TITRES[id], true, 'titre ' + id); eq(fs.existsSync(path.join(S, 'pages', id + '.js')), true, 'page ' + id); }
const pub = JSON.parse(fs.readFileSync(path.join(S, 'seo', 'articles.json'), 'utf8')).articles.map(a => a.slug); for (const s of Object.values(X.EXPL_LIRE).flat()) { eq(pub.includes(s), true, 'article publié ' + s); eq(fs.existsSync(path.join(S, 'img', 'explorer', X.EXPL_ARTICLES[s][1] + '.webp')), true, 'vignette ' + s); }
// la une : début inclus, fin exclue, priorité, validation, zone
const u = (t, d, f, p, v = true, c = true) => ({ titre: t, debut: d, fin: f, priorite: p, valide: v, concerne: () => c }), T = (L, n) => (X.explUne(L, n) || {}).titre || null;
eq(T([u('a', 10, 20, 1)], 10), 'a', 'début inclus'); eq(T([u('a', 10, 20, 1)], 20), null, 'fin exclue'); eq(T([u('a', 10, 20, 1)], 9), null, 'avant'); eq(T([u('a', 0, 99, 1), u('b', 0, 99, 5)], 50), 'b', 'priorité');
eq(T([u('a', 0, 99, 1, false)], 50), null, 'non validé'); eq(T([u('a', 0, 99, 1, true, false)], 50), null, 'zone non concernée'); eq(T([], 5), null, 'aucun sujet'); eq(X.explBorne([u('a', 10, 20, 1)], 12), 20, 'prochaine échéance');
// cyclones
const cy = (a, x) => ({ cyclones: { maj, actifs: a, erreurs: [], ...x } }), C = (n, c) => Array.from({ length: n }, () => ({ la: 1, cat: c }));
eq(L('cyclones', cy([])), 'Aucun cyclone actif', 'zéro confirmé'); eq(L('cyclones', cy([], { erreurs: ['gdacs'] })), null, 'source en panne'); eq(L('cyclones', cy([], { maj: vieux })), null, 'périmé'); eq(L('cyclones', {}), null, 'absent');
eq(L('cyclones', cy(C(1, 2))), '1 cyclone actif', 'singulier'); eq(L('cyclones', cy(C(3, 1))), '3 cyclones actifs', 'pluriel'); eq(L('cyclones', cy(C(1, 0))), '1 tempête tropicale', 'tempête'); eq(L('cyclones', cy([...C(1, 3), ...C(2, 0)])), '1 cyclone, 2 tempêtes', 'mélange');
// séismes
const se = (n, x) => ({ seismes: { maj, monde: { jour: { n } }, etat_sources: { usgs: 'ok' }, ...x } });
eq(L('seismes', se(8)), '8 séismes M\u00a04,5+ en 24\u00a0h', 'séismes'); eq(L('seismes', se(1)), '1 séisme M\u00a04,5+ en 24\u00a0h', 'un séisme'); eq(L('seismes', se(0)), 'Aucun séisme M\u00a04,5+ en 24\u00a0h', 'zéro'); eq(L('seismes', se(8, { etat_sources: { usgs: 'panne' } })), null, 'panne'); eq(L('seismes', se(undefined)), null, 'sans nombre');
// feux
const bb = [-5.6, 41.2, 10.6, 51.6], fe = (x, j = jour) => ({ feux: { maj, classes: [{ nom: 'très faible' }, { nom: 'faible' }], france: { bbox: bb, jours: [{ date: '2026-12-31' }, { date: j }], deps: [{ code: '38', nom: 'Isère', niv: [0, 1], x: .697, y: .61 }, { code: '73', nom: 'Savoie', niv: [0, 0], x: .74, y: .58 }] }, ...x } });
eq(L('feux', fe()), 'Isère · danger faible', 'danger du jour'); eq(L('feux', fe(), null), null, 'sans ville'); eq(L('feux', fe({}, '2026-12-30')), null, 'jour absent'); eq(L('feux', fe(), { la: 36, lo: -5 }), null, 'hors carte');
// volcans
const vo = l => ({ seismes: { volcans: { liste: l } } }), v = (nom, o) => ({ nom, etat: 'en éruption', semaine: true, rapport: '2026-12-30', ...o });
eq(L('volcans', vo([v('Aira'), v('Kanlaon', { nouveau: true })])), 'Kanlaon en éruption', 'nouveau d’abord'); eq(L('volcans', vo([v('Aira', { rapport: '2026-12-01' })])), null, 'rapport périmé'); eq(L('volcans', vo([v('X', { etat: 'en agitation' })])), null, 'agitation'); eq(L('volcans', {}), null, 'absent');
// crues
const bc = [-5.4, 41.2, 9.8, 51.25], cr = (h, x) => ({ crues: { maj, bbox: bc, rivieres: [{ riviere: 'Isère', ville: 'Grenoble', h24: h, x: (5.72 + 5.4) / 15.2, y: (51.25 - 45.19) / 10.05 }], ...x } });
eq(L('crues', cr(-.03)), 'Isère à Grenoble · −3\u00a0cm en 24\u00a0h', 'baisse'); eq(L('crues', cr(.3)), 'Isère à Grenoble · +30\u00a0cm en 24\u00a0h', 'hausse'); eq(L('crues', cr(0)), 'Isère à Grenoble · 0\u00a0cm en 24\u00a0h', 'zéro'); eq(L('crues', cr(null)), null, 'sans mesure'); eq(L('crues', cr(.3), { la: 48.4, lo: -4.5 }), null, 'trop loin'); eq(L('crues', cr(.3), null), null, 'sans ville');
// barre
eq(B.lit(null), ['modeles', 'montagne'], 'défaut'); eq(B.lit(['favoris', 'favoris']), ['modeles', 'montagne'], 'deux choix distincts'); eq(B.lit(['meteo', 'x']), ['modeles', 'montagne'], 'inconnu'); eq(B.lit(['marees', 'favoris']), ['marees', 'favoris'], 'ordre gardé');
const D = ['modeles', 'montagne']; for (const [h, b, a] of [['', '', 'meteo'], ['ville-grenoble', '', 'meteo'], ['carte', 'carte', 'cartes'], ['modeles', '', 'modeles'], ['montagne', 'montagne', 'montagne'], ['explorer', '', 'explorer'], ['cyclones', '', 'explorer'], ['marees-brest', '', 'explorer'], ['alertes', 'alertes', 'explorer'], ['articles', 'articles', 'explorer']]) eq(B.barreActif(h, b, D), a, 'onglet actif ' + h);
eq(B.barreActif('marees-brest', '', ['marees', 'favoris']), 'marees', 'marées dans la barre'); eq(B.barreActif('modeles', '', ['marees', 'favoris']), 'explorer', 'modèles hors de la barre');
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
