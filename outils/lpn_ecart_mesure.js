// Mesure, par le code du site, de l'écart iso 0 − « Neige dès » (Heure par heure, « Plus de données ») sur toutes les communes de départements,
// à chaque heure où il tombe au moins 0,1 mm (18/12, voir lpnR et basI dans app.js).
// Lancer : PLAYWRIGHT=<chemin du module playwright> node outils/lpn_ecart_mesure.js <port> <départements, ex. 38,73,74> <sortie.json>
//   avec un serveur local (python3 -m http.server <port> --bind 127.0.0.1) sur un dossier qui contient site/* et d/ (données d'une prévision),
//   horloge figée au 17/12 23 h 50 (prévision du 17/12 15 h) ; puis python3 outils/lpn_ecart_analyse.py <sortie.json>
//   (un département à la fois si la machine manque de mémoire, puis réunir les listes)
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [PORT, DEPS, OUT] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await ctx.addInitScript(() => { window.DATA_BASE = './'; });
  await ctx.route(/app\.js/, async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('\nfunction serie(c) {', '\nwindow.__X = () => ({ serie, ms, P, zde, commune, lieu, hpVal, lpnR, lpnT, isoT, LNE, D, N, OFF, V, LPN });\nfunction serie(c) {') }); });
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  await p.clock.install({ time: new Date('2026-12-17T23:50:00+01:00') });
  await p.goto(`http://127.0.0.1:${PORT}/index.html?promo=0&evol=0#ville-c38442`, { waitUntil: 'load' }); await p.waitForTimeout(9000);
  const o = await p.evaluate(async (DEPS) => { const X = window.__X(), { serie, ms, P, zde, commune, lieu, hpVal, lpnR, lpnT, isoT, D, N, OFF, LPN } = X;
    const C = await (await fetch('communes.json')).json(), out = [], L = LPN, Pn = L.nj * L.ni;
    const code = (c, k) => { const h = OFF + k; if (h < 0 || h >= L.n) return null; const j = Math.round((L.la0 - c.la) / L.pas), i = Math.round((c.lo - L.lo0) / L.pas); return L.b[(h * 2) * Pn + j * L.ni + i]; };
    for (const a of C.filter(x => DEPS.split(',').includes(x[2]))) { let c; try { c = await commune(lieu(a, 'c')); } catch (e) { continue; } const S = serie(c), z = zde(c);
      for (let k = 0; k < N; k++) { if (!((S.r[k] || 0) >= .1)) continue; const hv = hpVal(S, c, k), R = lpnR(c, S, ms(k)), nb = {}, cd = {};
        for (const d of [-2, -1, 0, 1, 2]) { nb[d] = lpnT(c.la, c.lo, ms(k) + (1 + d) * 36e5); cd[d] = code(c, k + d); }
        out.push({ id: c.id, n: c.n, dep: a[2], z, k, hl: P(k).h, j: P(k).d, t: S.tt[k], hu: S.h[k], r: S.r[k], z0: S.z0 ? S.z0[k] : null, z0n: S.z0 ? S.z0[k + 1] : null, z0p: S.z0 ? S.z0[k - 1] : null, z0m2: S.z0 ? S.z0[k - 2] : null, z0p2: S.z0 ? S.z0[k + 2] : null,
          iso: hv.iso, isoR: hv.r.v, ln: hv.ln, R, nb, cd, z30: lpnT(c.la, c.lo, ms(k) + 36e5, .3) }); } }
    return out; }, DEPS);
  require('fs').writeFileSync(OUT, JSON.stringify(o)); console.log(o.length, 'heures pluvieuses', err.slice(0, 3)); await b.close(); })();
