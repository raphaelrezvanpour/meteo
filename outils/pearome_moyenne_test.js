// Essai du risque de pluie des heures AROME (app.js chargé tel quel dans Node, bouchons pour le navigateur, comme outils/pictos_creneaux_test.js) :
// 1. DEC2.p3 relit la colonne cles2 de la collecte (octet / 2,5 ; 255 = inconnu)
// 2. serie : s.pr = moyenne du risque PE-AROME de l'heure (s.pp, fenêtre [t − 1 h, t + 2 h]) et de p3 (part des modèles sur la même fenêtre) ;
//    s.pp brut gardé (indice de confiance, fenêtre Scénarios) ; sans p3 (prévision plus ancienne) : s.pr = s.pp
// 3. grp7 (tableau des jours) : risque du créneau = s.pr de la fenêtre [h, h + 3] ; sans PE-AROME : p3, sinon pq (±2 h)
// 4. texte du jour : le « N % de risque de pluie » quand AROME est sec vient de s.pr
// Lancer : node outils/pearome_moyenne_test.js
const fs = require('fs'), path = require('path');
const EXP = ['grp7', 'DEC2', 'serie', 'prepare', 'phrase', 'ms', 'IXC', 'setPEA: q => { PEA = q; }', 'setCACHE: () => { for (const k in CACHE) delete CACHE[k]; }'];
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + `\n;__PF.v = { ${EXP.join(', ')} };\n` + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };

console.log('1. colonne p3 des communes');
vrai(JSON.stringify([0, 82, 125, 168, 250, 255].map(A.DEC2.p3)) === JSON.stringify([0, 33, 50, 67, 100, null]), 'DEC2.p3 : 0, 82, 125, 168, 250, 255 -> 0, 33, 50, 67, 100, inconnu');

console.log('2. serie : risque affiché s.pr');
const NH = 60, h0 = Math.floor(Date.now() / 36e5) * 36e5, run = h0 - 36e5, Z = v => Array(NH).fill(v);
const ville = p3 => ({ id: 'essai', t: Z(5), r: Z(0), n: Z(0), g: Z(20), w: Z(10), a: Z(180), h: Z(80), pq: Z(0), or: Z(0), gl: Z(0), cl: Z(20), cm: Z(20), ch: Z(20), so: Z(50), pm: Z(1015), z0: Z(1500), ...(p3 ? { p3 } : {}) });
// PE-AROME : 80 % partout ; p3 : 0 % sauf 33 % à la ligne 20 et 100 % à la ligne 21
const P3 = Z(0); P3[20] = 33; P3[21] = 100;
const essaiSerie = p3 => { A.setCACHE(); A.prepare({ run: new Date(run).toISOString(), heures: NH, villes: [ville(p3)] });
  A.setPEA({ r: Date.now(), t: run, n: NH, villes: { essai: Z(80) } }); return A.serie({ id: 'essai', i: 0, n: 'Essai', la: 45.2, lo: 5.7, z: 300 }); };
let s = null; try { s = essaiSerie(P3); } catch (e) { console.log('    serie : ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
if (s) {
  const kk = s.pr.map((v, k) => [k, v]).filter(([k, v]) => v != null), k20 = kk.find(([k]) => s.p3[k] === 33), k21 = kk.find(([k]) => s.p3[k] === 100), k0 = kk.find(([k]) => s.p3[k] === 0);
  console.log(`    s.pp ${s.pp.filter(v => v != null).length} heures à ${[...new Set(s.pp.filter(v => v != null))]} % ; s.pr : ${k0 && k0[1]} / ${k20 && k20[1]} / ${k21 && k21[1]} % (p3 0 / 33 / 100 %)`);
  vrai(k0 && k0[1] === 40 && k20 && k20[1] === 57 && k21 && k21[1] === 90, 's.pr = moyenne de PE-AROME (80 %) et de p3 : 40 % (p3 0), 57 % (p3 33), 90 % (p3 100)');
  vrai(s.pp.every(v => v == null || v === 80), 's.pp reste le risque PE-AROME brut (indice de confiance, Scénarios)');
  const jh = (s.week || []).filter(d => d.v && d.v.pr), d1 = jh[0];
  vrai(d1 && d1.v.pr.length === d1.v.hr.length && d1.v.p3 && d1.v.p3.length === d1.v.hr.length && d1.v.pr.some(v => v === 40), `jours heure par heure (S.week, lus par le tableau) : pr et p3 de la longueur du jour (${jh.length} jour(s))`);
  let s0 = null; try { s0 = essaiSerie(null); } catch (e) { console.log('    serie sans p3 : ' + e.message); }
  vrai(s0 && s0.pr.every((v, k) => v === s0.pp[k]), 'prévision sans p3 (collecte plus ancienne) : s.pr = PE-AROME, comme avant');
}

console.log('3. grp7 : risque du créneau de 3 h');
const jour = x => ({ hr: [9, 10, 11], dt: [1, 1, 1], r: [0, 0, 0], n: [0, 0, 0], c: [.5, .5, .5], i: ['eclaircies', 'eclaircies', 'eclaircies'], t: [5, 5, 5], f: [5, 5, 5], w: [10, 10, 10], g: [20, 20, 20], a: [180, 180, 180], ...x });
const rq = x => { const r = A.grp7(jour(x), [0, 1, 2], 9, 3); return r && r.rq; };
vrai(rq({ pp: [90, 90, 90], pr: [70, 45, 70], p3: [50, 0, 50], pq: [67, 67, 67] }) === 45, 'pr de la fenêtre [h, h + 3] (2e heure) : 45 %, pas PE-AROME seul (90 %) ni les heures qui débordent (70 %)');
vrai(rq({ pp: [null, null, null], pr: [null, null, null], p3: [0, 33, 0], pq: [67, 67, 67] }) === 33, 'sans PE-AROME (au-delà de sa portée) : p3 de la fenêtre (33 %), plus pq ±2 h (67 %)');
vrai(rq({ pp: [null, null, null], pq: [67, 67, 67] }) === 67, 'prévision plus ancienne (ni pr ni p3) : pq comme avant');
vrai(rq({ pp: [90, 90, 90], pq: [67, 67, 67] }) === 90, 'page ouverte avant la mise à jour (g sans pr) : PE-AROME comme avant');

console.log('4. texte du jour (AROME sec, ensemble partagé)');
if (s) {
  const k0 = Math.max(0, Math.round((Date.now() - A.ms(0)) / 36e5)); let ph = '';
  const S = { ...s, pr: s.pr.map((v, k) => v == null ? null : 40), pp: s.pp.map(v => v == null ? null : 80) };
  try { ph = A.phrase(S, { id: 'essai', i: 0, n: 'Essai', la: 45.2, lo: 5.7 }, k0); } catch (e) { ph = 'ERREUR ' + e.message; }
  console.log(`    phrase : « ${ph} »`);
  vrai(!/80\s?%/.test(ph), 'la phrase ne cite plus le 80 % brut de PE-AROME quand le risque affiché est de 40 %');
}
console.log(ko ? `${ko} ÉCHEC(S), ${ok} ok` : `tout est bon (${ok})`); process.exit(ko ? 1 : 0);
