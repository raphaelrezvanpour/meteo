// Essai de la carte « Cumul de précipitations » (site/pages/modeles.js) dans un vrai navigateur, sur les vraies données des modèles :
//  1. le cumul dessiné ne baisse jamais quand l'heure avance, y compris au passage d'une échéance de 3 ou 6 h (ICON, GFS, IFS, ARPEGE) ;
//  2. aucun pixel blanc (hors légende) : la neige reste violette ;
//  3. le cumul lu au point (__cumul, survol) ne baisse jamais non plus.
// Lancer : servir un dossier qui contient le site et ses données (site/ + d/modeles/<icon|gfs>/ de la branche modeles), puis
//   PLAYWRIGHT=<chemin du module playwright> node outils/cumul_carte_test.js http://127.0.0.1:8761/apres/ [modèle de gauche] [modèle de droite]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [URL = 'http://127.0.0.1:8761/apres/', M1 = 'icon', M2 = 'gfs'] = process.argv.slice(2);
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'pages', 'modeles.js'), 'utf8');
const CUMC = JSON.parse(src.match(/CUMC = (\[[^\]]+\])/)[1].replace(/'/g, '"')).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
let ok = 0, ko = 0; const vrai = (c, txt) => { if (c) ok++; else { ko++; console.log('ÉCHEC ' + txt); } };

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 860 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.addInitScript(([m]) => { window.DATA_BASE = './'; localStorage.clear(); for (const [k, v] of [['modele', m], ['carte', 'cumul'], ['legende', false]]) localStorage.setItem('emb-modeles-' + k, JSON.stringify(v)); }, [M1]);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => { ko++; console.log('ERREUR JS', e.message); });
  const ix = await (await ctx.request.get(URL + `d/modeles/${M1}/index.json`)).json();
  const run = Date.parse(ix.run), E = ix.echeances, i90 = E.findIndex(h => h >= 84 && (ix.pas || [])[E.indexOf(h)] > 1);
  const t0 = run + (E[Math.max(1, i90 - 13)] - .25) * 36e5;   // départ du cumul : un peu avant une échéance, une dizaine d'échéances avant la zone essayée
  await p.clock.install({ time: new Date(t0 - 10 * 6e4) });
  await p.goto(URL + 'index.html?promo=0#modeles', { waitUntil: 'load' });
  await p.waitForFunction(() => { const r = document.querySelector('main.mo'); return r && r.__va && r.__ix && r.__ix(); }, null, { timeout: 60000 });
  for (let k = 0; k < 30; k++) { const c = await p.evaluate(m => { const r = document.querySelector('main.mo'), h = r.querySelector('[data-r="map2"]'); if (h && h.__ix && h.__ix()) return 1; r.__cmp({ m: 'mod', mod: m, vue: 'cote' }); return 0; }, M2); if (c) break; await p.waitForTimeout(1000); }
  await p.addStyleTag({ content: 'section.ck{display:none!important} main.mo .mo-map *{visibility:hidden!important} main.mo .mo-map canvas[data-r="toile"]{visibility:visible!important}' });
  // instants : autour de deux échéances de 6 h du modèle de gauche (juste avant, juste après, à mi-intervalle)
  const a = E[i90 + 1], c = E[i90 + 2], T = [a - 3, a - 1, a - .25, a, a + .25, a + 3, c - 1, c - .25, c, c + .25];
  const lit = async () => {   // pixels des deux cartes (fond WebGL seul)
    const out = [];
    for (const sel of ['main.mo [data-r="map"]:not([data-r="map2"] *) canvas[data-r="toile"]', '[data-r="map2"] canvas[data-r="toile"]']) {
      const el = await p.$(sel); if (!el) { out.push(null); continue; } const png = (await el.screenshot()).toString('base64');
      out.push(await p.evaluate(async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
        const x = cv.getContext('2d'); x.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: Array.from(x.getImageData(0, 0, im.width, im.height).data) }; }, png)); }
    return out; };
  const classe = (d, i) => { let k = -1, m = 1e9; for (let j = 0; j < CUMC.length; j++) { const e = CUMC[j].reduce((s, v, q) => s + Math.abs(v * .96 + 1 - d[i + q]), 0); if (e < m) { m = e; k = j; } } return m <= 30 ? k : -1; };   // classe de pluie (-1 : autre couleur)
  const pts = [[4.84, 45.76], [4.89, 44.93], [7.27, 43.70], [3.08, 45.78], [5.72, 45.19], [6.13, 45.9], [3.88, 45.04]];
  let av = null, avP = null;
  for (const t of T) {
    await p.evaluate(t => document.querySelector('main.mo').__va(t), t); await p.waitForTimeout(3500);
    const P = await p.evaluate(pts => { const r = document.querySelector('main.mo'); return pts.map(([lo, la]) => r.__cumul(lo, la)); }, pts);
    if (avP) P.forEach((v, i) => vrai(v != null && v >= avP[i] - .05, `${M1} +${t} h : cumul au point ${pts[i]} ${v && v.toFixed(2)} < ${avP[i].toFixed(2)} mm (avant)`)); avP = P;
    const L = await lit();
    L.forEach((im, s) => { if (!im) return vrai(false, `carte ${s + 1} absente`); let bl = 0; for (let i = 0; i < im.d.length; i += 4) if (im.d[i] >= 225 && im.d[i + 1] >= 225 && im.d[i + 2] >= 225) bl++;
      vrai(bl / (im.d.length / 4) < .001, `${[M1, M2][s]} +${t} h : ${bl} pixels blancs (${(100 * bl / (im.d.length / 4)).toFixed(1)} %)`); });
    if (av) L.forEach((im, s) => { const A = av[s]; if (!im || !A || A.w !== im.w) return; let n = 0, baisse = 0;
      for (let y = 4; y < im.h; y += 6) for (let x = 4; x < im.w; x += 6) { const i = 4 * (y * im.w + x), k1 = classe(A.d, i), k2 = classe(im.d, i); if (k1 < 0 || k2 < 0) continue; n++; if (k2 < k1) baisse++; }
      vrai(n > 200 && baisse / n < .01, `${[M1, M2][s]} ${T[T.indexOf(t) - 1]} → ${t} h : le cumul dessiné baisse sur ${baisse} points sur ${n} (${(100 * baisse / Math.max(n, 1)).toFixed(1)} %)`); });
    av = L; console.log(`  +${t} h vérifié`);
  }
  await b.close();
  console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
})();
