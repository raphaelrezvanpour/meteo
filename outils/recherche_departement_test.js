// Essai de avecDep (site/app.js, bloc NOMDEP) : commune suivie du nom de son département. Lancer : node outils/recherche_departement_test.js
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'site');
const src = fs.readFileSync(path.join(R, 'app.js'), 'utf8'), ligne = d => src.split('\n').find(l => l.startsWith(d));
const bloc = src.slice(src.indexOf('/* NOMDEP:debut */'), src.indexOf('/* NOMDEP:fin */'));
const { avecDep, slug, DEPN } = new Function(`const PAYSN = {};${ligne('const slug =')}\n${ligne('const depBase =')}\n${ligne('const DEPN =')}\n${bloc}\nreturn { avecDep, slug, DEPN };`)();
const net = s => slug(s).replace(/^-|-$/g, ''), CI = JSON.parse(fs.readFileSync(path.join(R, 'communes.json'), 'utf8')).map(x => ({ n: x[0], id: 'c' + x[1], dep: x[2], pop: x[5] || 0, s: net(x[0]), k: 'c' }));
const cherche = q => { const m = avecDep(net(q), CI); if (!m) return null; const [s, D] = m, sc = x => x.s === s ? -1 : x.s.startsWith(s) ? 0 : x.s.includes('-' + s) ? 1 : 9;
  return CI.filter(x => D.has(x.dep) && sc(x) < 9).sort((a, b) => sc(a) - sc(b) || b.pop - a.pop); };
let ok = 0, ko = 0; const eq = (v, a, t) => { if (v === a) ok++; else { ko++; console.log('ÉCHEC', t, ':', v, 'au lieu de', a); } }, un = q => { const r = cherche(q); return r && r[0] ? r[0].n + ' ' + r[0].dep : null; };
for (const q of ["saint gratien val d'oise", 'saint gratien val d', 'Saint-Gratien (Val-d’Oise)', 'saint gratien v']) eq(un(q), 'Saint-Gratien 95', q);
eq(un('saint gratien somme'), 'Saint-Gratien 80', 'somme'); eq(un('grenoble isère'), 'Grenoble 38', 'isère'); eq(un('ajaccio corse'), 'Ajaccio 2A', 'corse'); eq(un('annecy haute savoie'), 'Annecy 74', 'haute savoie');
for (const q of ['paris', 'saint-pierre-de-chartreuse', 'villeneuve-sur-lot', 'saint-gratien', 'clermont-ferrand', 'saint-pierre-de-c', 'le havre', 'saint gratien 95', 'nimporte quoi']) eq(avecDep(net(q), CI), null, q + ' : recherche inchangée');
let n = 0; for (let i = 0; i < CI.length; i += +process.argv[2] || 23) { const x = CI[i]; if (!DEPN[x.dep]) continue; n++; const r = cherche(x.n + ' ' + DEPN[x.dep]); eq(r && r[0] ? r[0].s + r[0].dep : null, x.s + x.dep, x.n + ' ' + DEPN[x.dep]); }
console.log(`${ok} réussis, ${ko} échecs (${n} communes)`); process.exit(ko ? 1 : 0);
