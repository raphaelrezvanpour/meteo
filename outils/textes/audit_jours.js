// audit des textes de « Les prochains jours » (phrase de chaque jour, raison de fiabilité de la fenêtre Scénarios, « Depuis ta visite ») :
// node audit_jours.js <sortie.json> <heure ISO> <lieu1,lieu2,…> [1 : ouvrir la fenêtre Scénarios de chaque jour] [demo : « Depuis ta visite » de démonstration]
// Site servi en local (PORT, défaut 8922 ; DOS, dossier servi, défaut x) avec les données publiées dans d/ ; puis python3 verif_jours.py <sortie.json> --ev <sortie.json> --detail
// 2 navigateurs en parallèle au plus sur une machine à 2 cœurs (au-delà, les pages plantent)
const { chromium } = require('/home/claude/creas-build/node_modules/playwright');
const [OUTF, HEURE, LIEUX, SCEN, EVOL] = process.argv.slice(2);
const PORT = process.env.PORT || 8922, DOS = process.env.DOS || 'x';
(async () => {
  const b = await chromium.launch(); const res = [];
  for (const lieu of LIEUX.split(',')) for (let essai = 0; essai < 2; essai++) { let ctx; try {
    ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ctx.addInitScript(() => { window.DATA_BASE = './'; try { sessionStorage.setItem('embellie-t7v', 't'); sessionStorage.setItem('embellie-10ouv', '1'); sessionStorage.setItem('embellie-10vue', 't'); } catch (e) {} });
    const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.clock.install({ time: new Date(HEURE) });
    await p.goto(`http://127.0.0.1:${PORT}/${DOS}/index.html?promo=0&evol=${EVOL || '0'}#ville-${lieu}`, { waitUntil: 'load' }); await p.waitForTimeout(10000);
    await p.addStyleTag({ content: 'section.ck{display:none!important}' });
    await p.evaluate(() => { const bt = document.querySelector('section.t7j .ev .ev-b'); if (bt) bt.click(); }); await p.waitForTimeout(600);
    const J = await p.evaluate(() => {
      const T = e => e ? e.innerText.replace(/\u202f|\u00a0/g, ' ').trim() : null, sec = document.querySelector('section.t7j'); if (!sec) return { err: 'pas de section' };
      const ev = sec.querySelector('.ev');
      const jours = [...sec.querySelectorAll('.t7d:not(.t7td)')].map(D => {
        const h = D.querySelector('.t7jh'), x = h.querySelector('.t7jx'), wy = x && x.querySelector('.t7ji');
        const ph = x ? T(x).replace(wy ? T(wy) : '\u0000', '').trim() : null;
        const rows = {}; D.querySelectorAll('.t7fl').forEach(r => { const c = [...r.classList].find(k => /^t7f[a-z]$/.test(k) && k !== 't7fl' && k !== 't7fg') || (r.classList.contains('t7fn') ? 't7fn' : r.classList.contains('t7fz') ? 't7fz' : r.classList.contains('t7fg') ? 'iso' : '?');
          const lb = T(r.querySelector('[role=rowheader]')); const k = /Iso 0/.test(lb) ? 'iso' : /Neige dès/.test(lb) ? 'nd' : /Pression/.test(lb) ? 'pr' : /Vent/.test(lb) ? 'vent' : /Pluie/.test(lb) ? 'pl' : /Ressenti/.test(lb) ? 'rs' : /Temp/.test(lb) && !/Temps/.test(lb) ? 'tp' : /Temps/.test(lb) ? 'ciel' : /Heure/.test(lb) ? 'h' : lb;
          rows[k] = [...r.querySelectorAll('[role=cell],[role=columnheader]')].map(cl => {
            const o = { t: T(cl), nu: cl.classList.contains('t7nu') };
            if (k === 'ciel') { const im = cl.querySelector('img'); o.ic = im ? im.getAttribute('src').replace(/^img\/|\.svg$/g, '') : null; o.alt = im ? im.alt : null; o.rk = cl.querySelector('.t7rk') ? (cl.querySelector('.t7rk.n') ? 'n' : 'p') : null; }
            if (k === 'pl') { const bb = cl.querySelector('b'); o.v = bb ? T(bb) : null; o.col = bb ? bb.style.color : null; const sm = cl.querySelector(':scope > small'); o.rq = sm ? T(sm).replace('risque', '').trim() : null; o.pq = cl.querySelector('.t7pq') ? T(cl.querySelector('.t7pq')).replace(/.*risque/, '').trim() : null; o.ln = cl.querySelector('.t7ln') ? T(cl.querySelector('.t7ln')) : null; }
            if (k === 'vent') { const w = cl.querySelector('.nw b'); o.w = w ? T(w) : null; const g = cl.querySelector('.t7rb, .t7rf'); o.g = g ? T(g).replace(/raf\.\s*/, '') : null; const f = cl.querySelector('svg.fl'); o.dir = f ? f.getAttribute('aria-label') : null; }
            if (k === 'nd') { const n = cl.querySelector('.t7nb'); o.nd = n ? n.getAttribute('title') : T(cl.querySelector('.vh')); o.cls = cl.className; }
            if (k === 'iso') { o.inv = !!cl.querySelector('.t7iv'); o.v = T(cl.querySelector('span')); }
            if (k === 'tp') o.v = T(cl.querySelector('b'));
            if (k === 'rs') o.v = cl.querySelector('.t7rs') ? T(cl.querySelector('.t7rs')) : null;
            return o; }); });
        return { jour: T(h.querySelector('.t7jd b')), fia: T(h.querySelector('.t7f')), ph, why: wy ? T(wy) : null, sc: !!h.querySelector('.t7jsc button, .t7jsc .sc-bt'), rows };
      });
      const tend = [...sec.querySelectorAll('.t7td .t7jh')].map(h => T(h));
      const evl = ev ? [...ev.querySelectorAll('.ev-r')].map(r => T(r)) : []; return { nom: T(document.querySelector('h1')), jours, tend, ev: ev ? T(ev.querySelector('.ev-t') || ev) : null, evl };
    });
    if (SCEN === '1' && J.jours) for (let k = 0; k < J.jours.length; k++) {
      const ok = await p.evaluate(k => { const h = document.querySelectorAll('section.t7j .t7d:not(.t7td) .t7jh')[k]; const bt = h && h.querySelector('.sc-bt'); if (!bt) return false; bt.click(); return true; }, k);
      if (!ok) continue; const jn = J.jours[k].jour;
      try { await p.waitForFunction(jn => { const t = document.querySelector('.dtp .dtt'), s = document.querySelector('.dtp .dts'); return t && s && t.innerText.replace(/\s+/g, ' ').includes(jn) && s.innerText.length > 5; }, jn, { timeout: 8000 }); } catch (e) { console.log(lieu, jn, 'fenêtre Scénarios pas trouvée'); }
      await p.waitForTimeout(400);
      J.jours[k].scen = await p.evaluate(() => { const F = document.querySelector('.dtp'); if (!F) return null; const t = s => ((F.querySelector(s) || {}).innerText || '').replace(/\u202f|\u00a0/g, ' ');
        const rows = [...F.querySelectorAll('.s2:not(.s2-e) .s2-r:not(.s2-h):not(.s2-pe)')].map(r => ({ n: (r.querySelector('.scm-n b') || {}).innerText, p: ((r.querySelector('.s2-p') || {}).innerText || '').replace(/\u202f|\u00a0/g, ' '), v: [...r.querySelectorAll('.scm-v')].map(x => x.innerText) }));
        return { titre: t('.dtt'), sous: t('.dts'), np: t('.s3-np'), rows }; });
      await p.evaluate(() => { const x = document.querySelector('.dtp .dtx'); if (x) x.click(); }); try { await p.waitForFunction(() => !document.querySelector('.dtp'), null, { timeout: 1500 }); } catch (e) {} await p.waitForTimeout(200);
    }
    res.push({ lieu, heure: HEURE, ...J, err });
    console.log(lieu, J.jours ? J.jours.length : J.err, 'jours', err.slice(0, 2)); await ctx.close();
    require('fs').writeFileSync(OUTF, JSON.stringify(res, null, 1)); break; } catch (e) { console.log(lieu, 'ERREUR', e.message.slice(0, 80)); try { await ctx.close(); } catch (x) {} } }
  require('fs').writeFileSync(OUTF, JSON.stringify(res, null, 1)); await b.close(); })();
