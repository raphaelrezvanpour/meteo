// audit des textes de la fenêtre Scénarios : node audit.js <sortie.json> <lieu1,lieu2,…>
const { chromium } = require('/home/claude/creas-build/node_modules/playwright');
const [OUTF, LIEUX] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const res = [];
  for (const lieu of LIEUX.split(',')) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ctx.addInitScript(() => { window.DATA_BASE = './'; try { sessionStorage.setItem('embellie-t7v', 't'); sessionStorage.setItem('embellie-10ouv', '1'); sessionStorage.setItem('embellie-10vue', 't'); } catch (e) {} });
    const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.clock.install({ time: new Date('2026-12-17T23:20:00+01:00') });
    await p.goto(`http://127.0.0.1:8910/txt/index.html?promo=0&evol=0#ville-${lieu}`, { waitUntil: 'load' }); await p.waitForTimeout(9000);
    await p.addStyleTag({ content: 'section.ck{display:none!important}' });
    const jours = await p.evaluate(() => [...document.querySelectorAll('.t7jh')].map(h => (h.querySelector('.t7jd b') || {}).textContent));
    for (let k = 0; k < jours.length; k++) {
      const ok = await p.evaluate(k => { const h = document.querySelectorAll('.t7jh')[k]; const bt = h && h.querySelector('.sc-bt'); if (!bt) return false; bt.click(); return true; }, k);
      if (!ok) continue; await p.waitForTimeout(1800);
      const o = await p.evaluate(() => { const F = document.querySelector('.dtp'); if (!F) return null; const t = s => (F.querySelector(s) || {}).innerText || '';
        const rows = [...F.querySelectorAll('.s2:not(.s2-e) .s2-r:not(.s2-h):not(.s2-pe)')].map(r => ({ n: (r.querySelector('.scm-n b') || {}).innerText, p: (r.querySelector('.s2-p') || {}).innerText, v: [...r.querySelectorAll('.scm-v')].map(x => x.innerText), mo: [...r.querySelectorAll('.s2-f .s2-c')].map(x => x.innerText) }));
        return { titre: t('.dtt'), sous: t('.dts'), np: t('.s3-np'), role: t('.sc-n'), rows, ph: t('.s3-ph'), li: [...F.querySelectorAll('.s3-li')].map(x => x.innerText), pq: t('.sc-pq') }; });
      if (o) res.push({ lieu, jour: jours[k], ...o });
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    }
    console.log(lieu, jours.length, 'jours', err.slice(0, 2)); await ctx.close();
  }
  require('fs').writeFileSync(OUTF, JSON.stringify(res, null, 1)); await b.close(); })();
