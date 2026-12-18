// Essai du site pour la fiabilité des jours des ensembles (au-delà de J+4, critique de Raph du 18/12) : la fourchette de température venue de la
// collecte (« maxi à ±4° près », fiab_v3._phrase_ens) est écrite autour du maxi (ou du mini) du jour (« maxi entre 1 et 9° », f3Temp), et la
// fourchette de pluie des scénarios n'est plus remplacée par les totaux d'IFS et de GFS (f3Accorde). Lancer : node outils/fiab_ens_site_test.js
// app.js est chargé tel quel dans Node (bouchons pour le navigateur, comme outils/scenarios_test.js).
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
  new Function('__G', 'with (__G) {\n' + src.slice(0, p) + '\n;__PF.v = { f3Temp, f3Accorde, f3Sous };\n' + src.slice(p) + '\n}')(G);
  return globalThis.__PF.v;
};
const A = charge(path.join(__dirname, '..', 'site', 'app.js'));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) { ok++; console.log('  ok  ' + txt); } else { ko++; console.log('  ÉCHEC ' + txt); } };
const sp = s => s.replace(/\u00a0/g, ' ');
// Saint-Pierre-de-Chartreuse, samedi 26 : maxi affiché 5° (4,6 avant arrondi), mini −2°
const d = { hi: 4.6, lo: -2.4 };
let t = A.f3Temp('Temps sec pour presque tous les scénarios (maxi à ±4° près), mais à plus d’une semaine, cela peut encore changer.', d);
vrai(t === 'Temps sec pour presque tous les scénarios (maxi entre 1 et 9°), mais à plus d’une semaine, cela peut encore changer.', `maxi écrit autour du maxi affiché : ${t}`);
t = A.f3Temp('Tout au plus quelques gouttes selon les scénarios, mais mini à ±3° près.', d);
vrai(t === 'Tout au plus quelques gouttes selon les scénarios, mais mini entre −5 et 1°.', `mini, signe moins typographique : ${t}`);
t = A.f3Temp('Temps sec pour presque tous les scénarios ; maxi à ±2° près.', { hi: null, lo: null });
vrai(t === 'Temps sec pour presque tous les scénarios ; maxi à ±2° près.', `sans maxi connu, la phrase de la collecte reste lisible : ${t}`);
vrai(A.f3Temp('Écart de 4° sur le maxi selon les modèles.', d) === 'Écart de 4° sur le maxi selon les modèles.', 'phrases des modèles (J+1 à J+4) inchangées');
// fourchette de pluie : jours des modèles (« j ») repris des totaux du tableau ; jours des ensembles (« e ») : celle des scénarios
const J = { mode: 'j', nh: 24, mods: [{ k: 'ifs', r: .2 }, { k: 'gfs', r: .3 }, { k: 'ens', r: 2 }] };
t = sp(A.f3Accorde('Pluie pour presque tous les scénarios ; seule la quantité varie (1 à 6\u00a0mm) ; maxi à ±2° près.', J, { hi: 4, lo: 2 }, 'e'));
vrai(t === 'Pluie pour presque tous les scénarios ; seule la quantité varie (1 à 6 mm) ; maxi entre 2 et 6°.', `ensembles : fourchette des scénarios gardée : ${t}`);
t = sp(A.f3Accorde('Pluie pour tous les modèles ; seule la quantité varie (1 à 6\u00a0mm).', J, { hi: 4, lo: 2 }, 'j'));
vrai(t === 'Pluie pour tous les modèles ; seule la quantité varie (0,2 à 0,3 mm).', `modèles : fourchette reprise du tableau (comme avant) : ${t}`);
vrai(A.f3Sous({ f3: { n: 1, r: 'Temps sec pour presque tous les scénarios (maxi entre 1 et 9°), mais à plus d’une semaine, cela peut encore changer.' } }).startsWith('Fiabilité moyenne : temps sec'), 'sous-titre de la fenêtre Scénarios');
console.log(ko ? `${ko} échec(s) sur ${ok + ko}` : `tout est bon (${ok}/${ok})`); process.exit(ko ? 1 : 0);
