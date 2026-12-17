// ESSAI (jetable) : fait tourner la vraie fonction scenarios() du site (site/app.js de la branche essai) sur des ensembles fournis.
// node outils/essai_ens_scenarios.js <app.js> <cas.json> <sortie.json>  (même chargement que outils/scenarios_test.js)
const fs = require('fs');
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { scenarios, scPourquoi1, setT0: v => { T0 = v; } };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(process.argv[2]);
const C = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), out = [];
for (const c of C) {
  A.setT0(c.T0);
  const G = { run: c.run, T: c.T, M: c.M, t850: m => c.t850[m], t2: m => c.t2[m], p6: m => c.p6[m] };
  let R = null, err = null;
  try { R = A.scenarios(G, c.d, c.i); } catch (e) { err = String(e).slice(0, 200); }
  out.push({ id: c.id, err, n: R ? R.S.length : null, S: R ? R.S.map(s => ({ t: s.t, pc: s.pc, k: s.k, mm: s.mm, hi: s.hi, lo: s.lo })) : null, pourquoi: R ? (R.S.length > 1 ? R.pourquoi : A.scPourquoi1(R)) : null });
}
fs.writeFileSync(process.argv[4], JSON.stringify(out));
console.log('scénarios calculés :', out.length, 'cas ;', out.filter(x => x.err).length, 'erreurs', out.find(x => x.err) ? out.find(x => x.err).err : '');
process.exit(0);
