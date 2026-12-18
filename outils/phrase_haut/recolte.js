// récolte de la grande phrase du haut et des données affichées autour
// node recolte.js <sortie.json> <lieux,…> <heures ISO,…> [largeurs 390,1280] [port] [dossier]
// app.js est servi avec une ligne en plus à la fin (window.__EMB : accès en lecture aux séries, pour comparer ce qui n'est pas écrit à l'écran : nébulosité, risque PE-AROME)
const { chromium } = require('/home/claude/creas-build/node_modules/playwright');
const fs = require('fs');
const [OUTF, LIEUX, QUANDS, LARG = '390,1280', PORT = '8921', DOS = 'x', NPAR = '6'] = process.argv.slice(2);
const taches = []; for (const q of QUANDS.split(',')) for (const w of LARG.split(',')) taches.push({ lieux: LIEUX.split(','), quand: q, w: +w });
const HOOK = ';window.__EMB={get CACHE(){return CACHE},ms,P,paris,get N(){return N},cl,hpVal,lpn,get V(){return V},serie,phrase,pluie1h,MOM};\n}';
(async () => {
  const b = await chromium.launch(); const res = []; let i = 0;
  const un = async ({ lieux, quand, w }) => {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ctx.route(/\/app\.js(\?.*)?$/, async r => { const resp = await r.fetch(); let t = await resp.text(); const j = t.indexOf('\ndemarre(0);\n}') + 13; t = t.slice(0, j) + HOOK + t.slice(j + 1); r.fulfill({ response: resp, body: t }); });
    await ctx.addInitScript(() => { window.DATA_BASE = './'; });
    if (process.env.LEGER !== '0') await ctx.route(/^(?!.*\/d\/).*\.(webp|jpg|jpeg|png|mp4)(\?.*)?$/, r => r.abort());
    if (process.env.RADAR) {   // encart « pluie dans l'heure » : même motif radar (12 pas de 5 min, en dixièmes de mm/h) sur toutes les cases, daté de l'heure figée - 5 min
      const MOT = { arrive: [0, 0, 0, 0, 5, 10, 15, 10, 5, 5, 0, 0], encours: [10, 12, 10, 8, 5, 3, 0, 0, 0, 0, 0, 0], continu: [8, 8, 9, 10, 10, 9, 8, 8, 9, 10, 10, 9], sec: Array(12).fill(0) }[process.env.RADAR];
      const nc = 46328, u = Buffer.alloc(nc * 12); for (let i = 0; i < nc; i++) for (let j = 0; j < 12; j++) u[i * 12 + j] = MOT[j];
      const t = new Date(Date.parse(quand) - 5 * 6e4).toISOString().slice(0, 16) + 'Z';
      await ctx.route(/\/d\/pluie1h\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ t, pas: 5, n: 12, debut: 5, b64: u.toString('base64') }) })); }
    await ctx.clock.install({ time: new Date(quand) });
    for (const lieu of lieux) for (let essai = 0; essai < 2; essai++) { const err = []; let p;
    try {
    p = await ctx.newPage(); p.on('pageerror', e => err.push(e.message));
    await p.goto(`http://127.0.0.1:${PORT}/${DOS}/index.html?promo=0&evol=0#ville-${lieu}`, { waitUntil: 'domcontentloaded' });
    await p.addStyleTag({ content: 'section.ck{display:none!important}' }).catch(() => {});
    try { await p.waitForFunction(l => { const h = document.querySelector('.vm-h1'); if (!window.__EMB || !__EMB.CACHE[l]) return false; return h && !h.querySelector('.vm-skp') && h.innerText.length > 5 && document.querySelector('.vm-hh .vm-ic img') && document.querySelector('.t7jh'); }, lieu, { timeout: 30000 }); } catch (e) { err.push('attente : ' + e.message.slice(0, 80)); }
    { let av = ''; for (let n = 0; n < 8; n++) { await p.waitForTimeout(n ? 1000 : 300); const ph = await p.evaluate(() => [document.querySelector('.vm-h1').innerText, (document.querySelector('.vm-hh') || {}).innerText, (document.querySelector('.vm-dl') || {}).innerText].join('|')); if (ph === av) break; av = ph; } }
    const o = await p.evaluate(id => {
      const t = (s, r = document) => { const n = r.querySelector(s); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; };
      const sec = document.querySelector('.vm-hh'); let heures = [];
      if (sec) { const rows = [...sec.querySelectorAll('.vm-row')];
        const lab = [...sec.querySelectorAll('.vm-hr')].map(x => x.innerText.trim());
        const ic = [...sec.querySelectorAll('.vm-ic')].map(x => { const im = x.querySelector('img'); return im ? im.getAttribute('src').replace(/^img\/|\.svg$/g, '') : ''; });
        const tp = [...sec.querySelectorAll('svg.vm-courbe text')].map(x => x.textContent.trim());
        const pl = [...sec.querySelectorAll('.vm-pl > span')].map(x => { const bb = x.querySelector('b'); return bb ? (bb.classList.contains('ne') ? 'n' : '') + bb.textContent.trim() : ''; });
        const pq = sec.querySelector('.vm-pp') ? [...sec.querySelectorAll('.vm-pp > span')].map(x => x.innerText.trim()) : null;
        const vt = [...sec.querySelectorAll('.vm-vt > span')].map(x => ({ w: t('.nw', x), g: (x.querySelector('b,small') || {}).innerText }));
        heures = lab.map((l, k) => ({ l, ic: ic[k], t: tp[k], p: pl[k], pp: pq ? pq[k] : null, w: vt[k] && vt[k].w, g: vt[k] && (vt[k].g || '').replace(/raf\.\s*/, '') })); }
      const jours = [...document.querySelectorAll('.t7jh')].map(h => ({ j: t('.t7jd b', h), x: t('.t7jx', h) }));
      let S = null, k0 = null, hk = null, alt = null; const E = window.__EMB;
      try { const key = Object.keys(E.CACHE).find(k => k === id) || null; const s = key && E.CACHE[key]; const N = E.N;
        k0 = E.cl(Math.round((Date.now() - E.ms(0)) / 36e5), 0, N - 1);
        if (s) { const R = a => a ? Array.from(a).map(v => v == null ? null : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v) : null; S = { key, r: R(s.r), n: R(s.n), c: R(s.c), i: s.i, g: s.g, w: s.w, tt: R(s.tt), t: s.t, pp: R(s.pp), ty: s.ty, vg: s.vg, or: s.or, h: R(s.h), ra: s.ra, cl: R(s.cl) };
          hk = Array.from({ length: N }, (_, k) => { const q = E.P(k); return [q.k, q.h, q.j]; });
          const c = (E.V || []).find(v => v.id === id); alt = null; }
      } catch (e) { S = { err: String(e) }; }
      return { phrase: t('.vm-h1'), cl: t('.vm-cl'), temp: t('.vm-t'), obs: t('.vm-obs'), dl: t('.vm-dl'), phm: t('.vm-phm'), brr: t('.vm-brr'), heures, jours, S, k0, hk, now: Date.now() };
    }, lieu);
    res.push({ lieu, quand, w, radar: process.env.RADAR || null, err: err.slice(0, 3), ...o }); await p.close(); break;
    } catch (e) { console.log('échec', lieu, quand, e.message.slice(0, 80)); try { await p.close(); } catch (x) {} } }
    console.log(++i, '/', taches.length, quand, w);
    await ctx.close();
  };
  const file = [...taches]; await Promise.all(Array.from({ length: +NPAR }, async () => { while (file.length) { const x = file.shift(); try { await un(x); } catch (e) { console.log('échec', x, e.message.slice(0, 100)); } } }));
  fs.writeFileSync(OUTF, JSON.stringify(res)); console.log('fini', res.length); await b.close(); })();
