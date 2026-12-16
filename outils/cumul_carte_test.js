// Essai des cartes « Cumul de précipitations » et « Cumul de neige » (site/pages/modeles.js) dans un vrai navigateur, sur les vraies données des modèles,
// en comparaison côte à côte (modèle de gauche | modèle de droite), puis en rideau :
//  1. le cumul dessiné ne baisse jamais quand l'heure avance, y compris au passage d'une échéance de 3 ou 6 h (ICON, GFS, IFS, ARPEGE), sur les deux cartes ;
//  2. le cumul lu au point (__cumul : mm sur le cumul, cm sur la neige) ne baisse jamais non plus ;
//  3. le cumul total n'a plus de pixel neige ni grésil : toute couleur dessinée est une classe de la pluie (CUMC) ; le cumul de neige n'a que ses classes (CNC) ;
//  4. le cumul de neige est dessiné sur les deux cartes, côte à côte et en rideau.
// Lancer : servir un dossier qui contient le site et ses données (site/ + d/modeles/<icon|gfs>/ de la branche modeles), puis
//   PLAYWRIGHT=<chemin du module playwright> node outils/cumul_carte_test.js http://127.0.0.1:8761/apres/ [modèle de gauche] [modèle de droite]
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [URL = 'http://127.0.0.1:8761/apres/', M1 = 'icon', M2 = 'gfs'] = process.argv.slice(2);
const src = fs.readFileSync(path.join(__dirname, '..', 'site', 'pages', 'modeles.js'), 'utf8');
const pal = k => JSON.parse(src.match(new RegExp(k + ' = (\\[[^\\]]+\\])'))[1].replace(/'/g, '"')).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
const PAL = { cumul: pal('CUMC'), cumneige: pal('CNC') };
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
  const SEL = ['main.mo [data-r="map"]:not([data-r="map2"] *) canvas[data-r="toile"]', '[data-r="map2"] canvas[data-r="toile"]'];
  const lit = async () => {   // pixels des deux cartes (fond WebGL seul)
    const out = [];
    for (const sel of SEL) {
      const el = await p.$(sel); if (!el) { out.push(null); continue; } const png = (await el.screenshot()).toString('base64');
      out.push(await p.evaluate(async s => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
        const x = cv.getContext('2d'); x.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: Array.from(x.getImageData(0, 0, im.width, im.height).data) }; }, png)); }
    return out; };
  // classe d'un pixel dans la palette C (couleur à 96 % sur le fond sombre) ; -1 : autre couleur
  const classe = (C, d, i) => { let k = -1, m = 1e9; for (let j = 0; j < C.length; j++) { const e = C[j].reduce((s, v, q) => s + Math.abs(v * .96 + 1 - d[i + q]), 0); if (e < m) { m = e; k = j; } } return m <= 30 ? k : -1; };
  const fondP = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) < 90;   // fond sombre uni (terre et mer)
  // pixels dessinés qui ne sont d'aucune classe de la palette, au milieu d'un aplat de la même sorte (pas les bords de classe, où deux couleurs se mêlent à la mise à l'échelle de l'écran)
  const etrangers = (C, im) => { let n = 0, x = 0; for (let y = 2; y < im.h - 2; y += 3) for (let xx = 2; xx < im.w - 2; xx += 3) { const i = 4 * (y * im.w + xx); if (fondP(im.d, i)) continue; n++;
    if (classe(C, im.d, i) >= 0) continue; const v = [-2, 2].flatMap(o => [i + 4 * o, i + 4 * o * im.w]); if (v.every(j => classe(C, im.d, j) < 0 && !fondP(im.d, j))) x++; } return [x, n]; };   // un aplat, pas un bord
  const pts = [[4.84, 45.76], [4.89, 44.93], [7.27, 43.70], [3.08, 45.78], [5.72, 45.19], [6.13, 45.9], [3.88, 45.04], [6.87, 45.92], [6.45, 45.45], [2.04, 42.5]];
  for (const carte of ['cumul', 'cumneige']) {
    const C = PAL[carte], u = carte === 'cumul' ? 'mm' : 'cm';
    if (carte !== 'cumul') { await p.click(`main.mo .mo-pan [data-r="pars"] button[data-p="${carte}"]`); await p.waitForTimeout(1500); }
    console.log(`— ${carte}`); let av = null, avP = null, dessine = [0, 0];
    for (const t of T) {
      await p.evaluate(t => document.querySelector('main.mo').__va(t), t); await p.waitForTimeout(3500);
      const P = await p.evaluate(pts => { const r = document.querySelector('main.mo'); return Promise.all(pts.map(([lo, la]) => r.__cumul(lo, la))); }, pts);   // __cumul : une promesse (calcul dans le fil à part de la page)
      if (avP) P.forEach((v, i) => vrai(v != null && v >= avP[i] - .05, `${carte} ${M1} +${t} h : cumul au point ${pts[i]} ${v && v.toFixed(2)} < ${avP[i].toFixed(2)} ${u} (avant)`)); avP = P;
      const L = await lit();
      L.forEach((im, s) => { if (!im) return vrai(false, `carte ${s + 1} absente`); const [x, n] = etrangers(C, im); dessine[s] = Math.max(dessine[s], n);
        vrai(x <= Math.max(3, n * .002), `${carte} ${[M1, M2][s]} +${t} h : ${x} pixels d'une couleur hors palette sur ${n} dessinés${carte === 'cumul' ? ' (neige ou grésil ?)' : ''}`); });
      if (av) L.forEach((im, s) => { const A = av[s]; if (!im || !A || A.w !== im.w) return; let n = 0, baisse = 0;
        for (let y = 4; y < im.h; y += 6) for (let x = 4; x < im.w; x += 6) { const i = 4 * (y * im.w + x), k1 = classe(C, A.d, i), k2 = classe(C, im.d, i); if (k1 < 0) continue; if (k2 < 0 && !fondP(im.d, i)) continue; n++; if (k2 < k1) baisse++; }
        vrai(n > (carte === 'cumul' ? 200 : 20) && baisse / n < .01, `${carte} ${[M1, M2][s]} ${T[T.indexOf(t) - 1]} → ${t} h : le cumul dessiné baisse sur ${baisse} points sur ${n} (${(100 * baisse / Math.max(n, 1)).toFixed(1)} %)`); });
      av = L; console.log(`  +${t} h vérifié`);
    }
    dessine.forEach((n, s) => vrai(n > 20, `${carte} ${[M1, M2][s]} : rien de dessiné (${n} points)`));
  }
  // rideau : la 2e carte (pleine largeur, bord gauche glissé à 50 %) dessine aussi le cumul de neige
  await p.evaluate(() => document.querySelector('main.mo').__cmp({ vue: 'rideau', x: 50 })); await p.waitForTimeout(6000);
  await p.evaluate(t => document.querySelector('main.mo').__va(t), T[T.length - 1]); await p.waitForTimeout(4000);
  const R = await lit(); vrai(R[1] && etrangers(PAL.cumneige, R[1])[1] > 20, `rideau : cumul de neige de ${M2} non dessiné`);
  await b.close();
  console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
})();
