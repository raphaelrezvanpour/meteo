// Calculs du site pour le widget (1/1/2027, Raph : « que ce soit la même information des deux côtés »).
// Le widget est servi par le serveur (dépôt embellie, /api/widget). Plutôt que de recopier à la main les règles du site (stations, limite pluie-neige, AROME-PI, grésil, radar…),
// ce script prend dans site/app.js les fonctions dont serie() a besoin, telles quelles, et en fait un module sans navigateur : src/lib/widget/calcul.site.ts.
// À RELANCER après chaque changement de ces règles dans site/app.js, puis publier le serveur :
//   node outils/calcul_widget.js <dépôt embellie>/src/lib/widget/calcul.site.ts      (--verifie : dit seulement si le fichier est à jour)
const fs = require('fs'), path = require('path'); const ts = require(fs.existsSync('/opt/npm-tools/node_modules/typescript') ? '/opt/npm-tools/node_modules/typescript' : 'typescript');
const src = fs.readFileSync(path.join(__dirname, '../site/app.js'), 'utf8'), sf = ts.createSourceFile('app.js', src, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
const RACINES = ['DEC', 'DEC2', 'slug', 'CIEL', 'serie', 'prepare', 'tNow', 'KN', 'pluie1h', 'CIEL', 'ms', 'jour'];
// remplacés : ce qui touche au navigateur et ne sert pas au calcul
const CALES = { html: 'const html = (..._: any[]) => null;', DEMO: 'const DEMO = false;', H: "const H = (h: string) => '#' + h;" };
const corps = ts.isBlock(sf.statements[0]) ? sf.statements[0].statements : sf.statements, T = new Map(), L = [];
const noms = (n, o) => { if (ts.isIdentifier(n)) o.push(n.text); else n.elements.forEach(e => e.name && noms(e.name, o)); return o; };
for (const s of corps) { if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) { const it = { d, o: noms(d.name, []), k: s.declarationList.flags & ts.NodeFlags.Const ? 'const' : 'let', p: d.getStart() }; L.push(it); it.o.forEach(x => T.set(x, it)); } else if (ts.isFunctionDeclaration(s)) { const it = { d: s, o: [s.name.text], k: 'f', p: s.getStart() }; L.push(it); T.set(s.name.text, it); } }
// compléments posés plus bas sur une table du haut (« DEC.n = DEC.gl = DEC.r; »)
const rac = n => { while (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) n = n.expression; return ts.isIdentifier(n) ? n.text : null; };
const PLUS = corps.filter(s => ts.isExpressionStatement(s) && ts.isBinaryExpression(s.expression) && s.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && !ts.isIdentifier(s.expression.left) && T.has(rac(s.expression.left))).map(s => ({ d: s, o: [rac(s.expression.left)], k: '+', p: s.getStart() }));
const refs = n => { const R = new Set(); (function v(x) { if (ts.isIdentifier(x)) { const p = x.parent; if (!(ts.isPropertyAccessExpression(p) && p.name === x) && !(ts.isPropertyAssignment(p) && p.name === x)) R.add(x.text); } ts.forEachChild(x, v); })(n); return R; };
const vus = new Set(), q = [...RACINES], cales = new Set(); while (q.length) { const n = q.shift(); if (CALES[n]) { cales.add(n); continue; } const it = T.get(n); if (!it || vus.has(it)) continue; vus.add(it); for (const r of refs(it.d)) if (T.has(r)) q.push(r); for (const x of PLUS) if (it.o.includes(x.o[0]) && !vus.has(x)) { vus.add(x); for (const r of refs(x.d)) if (T.has(r)) q.push(r); } }
const ETAT = ['D', 'T0', 'OFF', 'N', 'OBS', 'SM', 'LPN', 'LPI', 'PEA', 'P1H', 'SATG', 'CI'];
for (const n of ETAT) if (!T.has(n) || T.get(n).k !== 'let') throw new Error('site/app.js a changé : ' + n + " n'est plus une variable du haut du fichier");
const interdit = ['document', 'localStorage', 'navigator', 'matchMedia', 'MOTEUR', 'fetch', 'addEventListener', 'dispatchEvent', 'location', 'window']; for (const it of vus) for (const r of refs(it.d)) if (interdit.includes(r) && !T.has(r)) console.warn('attention :', it.o[0], 'utilise', r);
const code = [...vus].sort((a, b) => a.p - b.p).map(it => it.k === 'f' || it.k === '+' ? it.d.getText() : `${it.k} ${it.d.getText()};`).join('\n').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
const sortie = `// @ts-nocheck
/* eslint-disable */
// FICHIER ÉCRIT PAR UN SCRIPT, NE PAS MODIFIER : outils/calcul_widget.js (dépôt meteo). Calculs du site (site/app.js), repris tels quels pour que le widget dise la même chose.
${[...cales].map(n => CALES[n]).join('\n')}
${code}
/** Série horaire du lieu, comme sur le site. Tout est synchrone : aucune autre requête ne peut passer au milieu. d : données ; c : lieu ({ i: 0, id, n, la, lo, com }) ; fiche : { rg, mt, … } ou null. */
export const decode = DEC, decode2 = DEC2, mots = CIEL, abrege = slug;
export function calcul(d: any, c: any, fiche: any): any {
  for (const k in CACHE) delete CACHE[k]; for (const k in IXC) delete IXC[k]; for (const k in FD) delete FD[k];
  OBS = d.obs || null; SM = d.sm || null; LPN = d.lpn || null; LPI = d.lpi || null; PEA = d.pea || null; P1H = d.p1h || null; SATG = d.sat || null; CI = null;
  if (fiche && fiche.dep) FD[fiche.dep] = [fiche];
  if (d.rang != null) IXC[c.id] = d.rang;   // sommet, station, hameau : la commune la plus proche pour la pluie dans l'heure, comme sur le site
  prepare(d.prev);
  const S = serie(c), k0 = KN();
  return { S, k0, t: S.rec && S.rec.o.m <= 45 && !S.rec.o.tr ? S.rec.o.t : tNow(S), p1: pluie1h(c, S, k0), jour: jour(c, Date.now()), ms };
}
`;
const f = process.argv.slice(2).find(a => a[0] !== '-'); if (process.argv.includes('--verifie')) { const ok = f && fs.existsSync(f) && fs.readFileSync(f, 'utf8') === sortie; console.log(ok ? 'calculs du widget : à jour' : 'calculs du widget : À REFAIRE (node outils/calcul_widget.js …)'); process.exit(ok ? 0 : 1); }
if (f) fs.writeFileSync(f, sortie); console.log(vus.size, 'déclarations,', Math.round(sortie.length / 1024), 'ko');
