// Essai (node) du suivi du radar de site/carte.js et du suivi de la pluie dans l'heure de site/app.js :
// HEAD toutes les 60 s ; rechargement seulement si la copie en ligne est PLUS RÉCENTE (pas de retour en arrière ni de rechargement pour rien
// quand le cache de Cloudflare sert un instant l'ancienne version) ; pas de requête page cachée ; pas deux rechargements en même temps.
const fs = require('fs'), path = require('path'); let ok = 0, ko = 0; const t = (c, m) => { c ? ok++ : ko++; console.log((c ? 'ok   ' : 'ÉCHEC ') + m); };
const C = fs.readFileSync(path.join(__dirname, '../site/carte.js'), 'utf8');
const bloc = C.slice(C.indexOf('const plusNeuf ='), C.indexOf('// radar image par image'));
t(/setInterval\(voit, 6e4\);/.test(bloc), 'carte.js : intervalle de 60 s');
// bac à sable : setInterval manuel, fetch simulé
const H = { lm: 'Fri, 18 Dec 2026 15:30:40 GMT' }; let tick = null, heads = 0, charges = 0, evts = 0, vis = 'visible';
const sb = { DB: { radarLM: 'Fri, 18 Dec 2026 15:30:40 GMT' }, RAD: {}, VER: '?v=1', document: { get visibilityState() { return vis; } },
  setInterval: (f, ms) => { tick = f; sb.ms = ms; return 1; }, dit: () => {}, dispatchEvent: () => { evts++; }, Event: function (n) { this.n = n; },
  fetch: (u, o) => { heads++; return Promise.resolve({ ok: true, headers: { get: k => k === 'last-modified' ? H.lm : null } }); } };
sb.MOTEUR = { chargeRadar: () => { charges++; sb.DB.radarLM = H.lm; return new Promise(r => setTimeout(() => r({}), 20)); } };
const f = new Function(...Object.keys(sb), bloc + '; return suiviRadar;')(...Object.values(sb));
const pas = () => { tick(); return new Promise(r => setTimeout(r, 50)); };
(async () => {
  f(); t(sb.ms === 6e4, 'suiviRadar : setInterval(…, 60 000)');
  await pas(); t(heads === 1 && charges === 0, 'même last-modified : HEAD seul, rien rechargé');
  H.lm = 'Fri, 18 Dec 2026 15:25:40 GMT'; await pas(); t(charges === 0, 'last-modified plus vieux (cache Cloudflare de 10 s) : pas rechargé');
  H.lm = 'Fri, 18 Dec 2026 15:35:41 GMT'; await pas(); t(charges === 1 && evts === 1, 'nouvelle image : rechargé une fois, événement emb-radar');
  await pas(); t(charges === 1, 'ensuite, même last-modified : pas rechargé');
  vis = 'hidden'; const h0 = heads; await pas(); t(heads === h0, 'page cachée : aucune requête'); vis = 'visible';
  // rechargement lent : pas de deuxième rechargement pendant le premier
  sb.MOTEUR.chargeRadar = () => { charges++; return new Promise(r => setTimeout(() => { sb.DB.radarLM = H.lm; r({}); }, 200)); };
  H.lm = 'Fri, 18 Dec 2026 15:40:41 GMT'; tick(); await new Promise(r => setTimeout(r, 30)); tick(); await new Promise(r => setTimeout(r, 300));
  t(charges === 2, 'deux HEAD pendant un rechargement lent : un seul rechargement');
  // app.js : suivi de la pluie dans l'heure
  const A = fs.readFileSync(path.join(__dirname, '../site/app.js'), 'utf8');
  t(/fetch\('d\/pluie1h\.json', \{ method: 'HEAD', cache: 'no-cache' \}\)/.test(A) && /addEventListener\('emb-radar', neuf\)/.test(A) && /\}, 6e4\);\s*addEventListener\('emb-radar'/.test(A), 'app.js : HEAD de pluie1h.json toutes les 60 s et événement emb-radar');
  console.log(`${ok}/${ok + ko} essais réussis`); process.exit(ko ? 1 : 0);
})();
