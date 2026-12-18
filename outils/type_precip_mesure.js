// (servir site/ avec d -> données publiées dans un dossier <dossier servi> sur le port 8939) cohérence type / « Neige dès » / iso 0 des créneaux des prochains jours (code du site) : node mesure.js <dossier servi> <deps> <sortie.json>
const { chromium } = require('/home/claude/creas-build/node_modules/playwright');
const [DIR, DEPS, OUT, CLK] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await ctx.addInitScript(() => { window.DATA_BASE = './'; });
  await ctx.route(/app\.js/, async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('\nfunction serie(c) {', '\nwindow.__X = () => ({ serie, zde, commune, lieu, pasN, lim7, mont7, P37, D, V });\nfunction serie(c) {') }); });
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  await p.clock.install({ time: new Date(CLK || '2026-12-18T12:32:00+01:00') });
  await p.goto(`http://127.0.0.1:8939/${DIR}/index.html?promo=0&evol=0#ville-c38442`, { waitUntil: 'load' }); await p.waitForTimeout(8000);
  const o = await p.evaluate(async (DEPS) => { const { serie, zde, commune, lieu, pasN, lim7, mont7, P37, D } = window.__X();
    const C = await (await fetch('communes.json')).json(), out = [];
    for (const a of C.filter(x => DEPS.split(',').includes(x[2]))) { let c; try { c = await commune(lieu(a, 'c')); } catch (e) { continue; }
      let S; try { S = serie(c); } catch (e) { continue; } const z = zde(c); if (z == null) continue; const W = S.week.slice(0, 7), mo = mont7(c, z);
      W.forEach((d, j) => { let L; try { L = pasN(d, j < P37 ? 3 : 6); } catch (e) { return; }
        for (const o of L) { if (!(o.R >= .2) || o.vg) continue; const lb = lim7(c, S, d, o, z, 1);
          out.push([c.id, a[2], z, j, o.h, +o.R.toFixed(1), o.ne ? 2 : o.me ? 1 : 0, lb, o.z0 == null ? null : Math.round(o.z0), o.t, mo ? 1 : 0, d.src.startsWith('Mélange') ? 'M' : d.src.includes('puis') ? 'AM' : 'A', +o.cm.toFixed(1)]); } }); }
    return out; }, DEPS);
  require('fs').writeFileSync(OUT, JSON.stringify(o)); console.log(o.length, 'créneaux', err.slice(0, 3)); await b.close(); })();
