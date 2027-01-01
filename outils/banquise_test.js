// page Banquise (site/pages/banquise.js) et son calcul (outils/banquise.py) : règles de texte, et AUCUN quadrillage géographique (Raph, 01/01/2027). Lancer : node outils/banquise_test.js
const fs = require('fs'), path = require('path'), R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const page = R('site/pages/banquise.js'), py = R('outils/banquise.py'); let ok_ = 0, ko = 0;
const t = (nom, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok_++; else { ko++; console.log(`ÉCHEC ${nom}\n  obtenu  ${x}\n  attendu ${y}`); } };
const NB = '\u00a0', fr = s => String(s).replace('.', ','), regles = page.slice(page.indexOf('  const ok = v =>'), page.indexOf('  const ic = '));
const X = new Function('NB', 'fr', regles + '; return { france, rangTxt, saison, SAIS, j365, duJour, ecartJ, pc, km, kmM, Ml, deA };')(NB, fr);
// pas de quadrillage : ni dans les images du calcul (rien n'est dessiné dessus), ni dans la page
t('calcul : aucun dessin sur les images', /ImageDraw|\.line\(|graticul/i.test(py), false);
t('calcul : le fond ne reçoit pas le bord', /def rendu\(h, n, a, geo\):/.test(py), true);
t('page : aucun quadrillage', /graticul|parall[eè]les? et|m[ée]ridiens?\b.*stroke/i.test(page), false);
t('page : aucun masque circulaire sur la carte', /radial-gradient\(circle at 50% 50%,#000|smoothstep\(\.41/.test(page), false);
// ordre de grandeur
const F = ' la superficie de la France métropolitaine.';
t('France 2,9', X.france(-1.6), 'C’est presque trois fois' + F); t('France 5,8', X.france(-3.2), 'C’est presque six fois' + F); t('France 2,0', X.france(1.105), 'C’est environ deux fois' + F);
t('France 2,2', X.france(1.21), 'C’est un peu plus de deux fois' + F); t('France 2,5', X.france(1.38), 'C’est environ 2,5 fois' + F); t('France 1', X.france(.56), 'C’est à peu près' + F); t('France moitié', X.france(-.28), 'C’est environ la moitié de' + F); t('France petite', X.france(.05), '');
// rang : record seulement au premier rang
t('record bas', X.rangTxt([1, 47], '2026-12-30'), ['Record bas pour un 30 décembre', 1]); t('4e', X.rangTxt([4, 47], '2026-12-30'), ['4ᵉ étendue la plus faible pour un 30 décembre', 1]); t('record haut', X.rangTxt([48, 48], '2026-01-01'), ['Record haut pour un 1er janvier', -1]); t('3e haut', X.rangTxt([46, 48], '2026-03-01'), ['3ᵉ étendue la plus grande pour un 1er mars', -1]); t('sans rang', X.rangTxt(null, '2026-12-30'), null);
// saisons inversées, calendrier, 29 février
t('saisons', ['N', 'S'].flatMap(h => ['2026-12-30', '2026-04-10', '2026-07-14', '2026-10-01'].map(d => X.SAIS[X.saison(h, d)])), ['Hiver', 'Printemps', 'Été', 'Automne', 'Été', 'Automne', 'Hiver', 'Printemps']);
t('jours', ['2026-01-01', '2026-03-01', '2028-02-29', '2028-03-01', '2026-12-31'].map(X.j365), [0, 59, 58, 59, 364]); t('jour 59', X.duJour(59), '1er mars'); t('écart sur deux ans', X.ecartJ('2026-12-03', '2027-01-01'), 29);
t('pourcentages', [-11.9, 0.2, 7, null].map(X.pc), [`−12${NB}%`, `0${NB}%`, `+7${NB}%`, '—']); t('km²', [X.km(-8000), X.kmM(-.547), X.Ml(1.6), X.Ml(18.046)], [`8${NB}000${NB}km²`, `547${NB}000${NB}km²`, `1,60${NB}million de${NB}km²`, `18,05${NB}millions de${NB}km²`]);
console.log(`${ok_} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
