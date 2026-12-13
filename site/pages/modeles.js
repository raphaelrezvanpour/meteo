// Page Cartes des modèles (#modeles) : la prévision brute d'AROME (pression au niveau de la mer + pluie, géopotentiel 500 hPa, température 850 hPa),
// toutes les 3 h de +0 à +48 h. Fonds raster webp + isolignes vectorielles (SVG) calculés par outils/cartes_modeles_rendu.py (branche modeles → d/modeles/arome/).
// Fond fixe : img/modeles-fond.json (côtes, frontières, départements, villes) et img/modeles-ombrage.webp (relief ombré).
(window.EMB_PAGES = window.EMB_PAGES || {}).modeles = E => {
  const { html, useEffect, useRef } = E;
  const NS = 'http://www.w3.org/2000/svg', MQ = matchMedia('(max-width: 900px)');
  const MODS = [['AROME', 1], ['ARPEGE', 0], ['IFS', 0], ['GFS', 0], ['ICON', 0]];
  const PARS = {
    pmer: { t: 'Pression au niveau de la mer', c: 'Pression', s: 'Isobares, pluie de l’heure', lignes: [['isobares', 'w']], gr: [[.1, '#2F6FE0'], [.5, '#3D8BFF'], [1, '#2FC3E8'], [2, '#3DDC97'], [4, '#F2DE4A'], [8, '#FF9A3C'], [16, '#FF4D4D'], [32, '#E040FB']], log: 1, u: 'mm/h', tk: [.1, 1, 4, 16, 32], ln: [['w', 'isobares tous les 4 hPa']] },
    z500: { t: 'Géopotentiel 500 hPa', c: 'Géopotentiel 500', s: 'Altitude de la surface 500 hPa et pression au sol', lignes: [['isohypses', 'd'], ['isobares', 'w']], gr: [[500, '#2A1660'], [516, '#3A2E9C'], [528, '#2F5FC4'], [540, '#2E92D2'], [550, '#36BCC0'], [558, '#76CE96'], [566, '#E2D15C'], [574, '#F29A43'], [582, '#DE5A3C'], [594, '#9C2338']], u: 'dam', tk: [500, 520, 540, 560, 580, 594], ln: [['d', 'isohypses 4 dam'], ['w', 'isobares 4 hPa']] },
    t850: { t: 'Température 850 hPa', c: 'Temp. 850 hPa', s: 'Masse d’air vers 1 500 m et pression au sol', lignes: [['iso0', 'b'], ['isobares', 'w']], gr: [[-24, '#4A2377'], [-16, '#2F4FB0'], [-8, '#2D8FD0'], [-2, '#63C5D8'], [2, '#8ED7A0'], [8, '#E6D35A'], [14, '#F2953E'], [20, '#DC4B37'], [26, '#9E1E3A']], u: '°C', tk: [-24, -16, -8, 0, 8, 16, 24], ln: [['b', 'isotherme 0 °C'], ['w', 'isobares 4 hPa']] } };
  const VILLES = [['Aucune', 0], ['Principales', 1], ['Plus', 2], ['Toutes', 3]];
  const lit = (k, d) => { try { const v = localStorage.getItem('emb-modeles-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const garde = (k, v) => { try { localStorage.setItem('emb-modeles-' + k, JSON.stringify(v)); } catch { } };
  const S = { p: lit('carte', 'pmer'), i: null, vil: null, play: 0, pt: null };   // gardé d'une visite de la page à l'autre
  const paris = (iso, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(iso));
  const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI;
  const pad = h => String(h).padStart(2, '0');

  function monte(root) {
    const $ = k => root.querySelector(`[data-r="${k}"]`), el = (n, a = {}, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
    const BASE = (window.DATA_BASE || '') + 'd/modeles/arome/', mob = () => MQ.matches, L = {}, VAL = {}; let IX, FD, VQ = '', fini = false, minut = 0;
    if (!PARS[S.p]) S.p = 'pmer';
    if (S.vil == null) S.vil = lit('villes', 1);
    const img = (p, h) => `${BASE}${p}_h${pad(h)}.webp${VQ}`;
    const grad = p => { const P = PARS[p], f = P.log ? Math.log : x => x, a = f(P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]); return `linear-gradient(90deg,${P.gr.map(g => `${g[1]} ${((f(g[0]) - a) / (b - a) * 100).toFixed(1)}%`).join(',')})`; };
    function legende(p, ad) { const P = PARS[p], f = P.log ? Math.log : x => x, a = f(P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]);
      return `<i class="mo-gr" style="background:${grad(p)}"></i><div class="mo-tk">${P.tk.map(t => { const q = (f(t) - a) / (b - a) * 100; return `<span style="left:${q.toFixed(1)}%;transform:translateX(-${q.toFixed(0)}%)">${String(t).replace('.', ',')}</span>`; }).join('')}<span class="mo-u">${P.u}</span></div>`
        + `<div class="mo-ln">${P.ln.map(l => `<span><b class="${l[0] === 'd' ? 'dk' : l[0] === 'b' ? 'bl' : ''}"></b>${l[1]}</span>`).join('')}</div>`
        + (ad ? `<div class="mo-ln"><span><b class="ad" style="color:#FF8A7A">D</b>dépression</span><span><b class="ad" style="color:#8CC3FF">A</b>anticyclone</span></div>` : ''); }
    function vue() {   // la France remplit la carte (tout le domaine en largeur sur ordinateur, la France seule sur mobile), sans sortir du domaine AROME
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), px = (lo, la) => [(lo - lo0) * sc, (my(la1) - my(la)) * sc], m = $('map'), r = m.clientWidth / Math.max(1, m.clientHeight);
      const [x0, y0] = mob() ? px(-5.4, 51.4) : px(-7.8, 52.6), [x1, y1] = mob() ? px(9.9, 41.3) : px(12.2, 40.8);
      let w = x1 - x0, h = y1 - y0; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (w / h < r) w = h * r; else h = w / r;
      if (w > IX.W) { w = IX.W; h = w / r; } if (h > IX.H) { h = IX.H; w = h * r; }
      return [Math.max(0, Math.min(IX.W - w, cx - w / 2)), Math.max(0, Math.min(IX.H - h, cy - h / 2)), w, h]; }
    // une boîte touche-t-elle un segment ? (pour que les noms de villes évitent les isolignes)
    const coupe = (b, x1, y1, x2, y2) => { if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) return false;
      if ((x1 >= b[0] && x1 <= b[2] && y1 >= b[1] && y1 <= b[3]) || (x2 >= b[0] && x2 <= b[2] && y2 >= b[1] && y2 <= b[3])) return true;
      const s = (x, y) => Math.sign((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)), c = [s(b[0], b[1]), s(b[2], b[1]), s(b[0], b[3]), s(b[2], b[3])]; return Math.min(...c) <= 0 && Math.max(...c) >= 0; };
    function dessine() {
      const svg = $('svg'), h = IX.echeances[S.i], J = L[h], P = PARS[S.p]; if (!J || !svg.clientWidth) return;
      const vb = vue(), k = 1 / Math.max(svg.clientWidth / vb[2], svg.clientHeight / vb[3]), M = mob();
      svg.setAttribute('viewBox', vb.join(' ')); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.textContent = '';
      el('image', { href: img(S.p, h), x: 0, y: 0, width: IX.W, height: IX.H, preserveAspectRatio: 'none' }, svg);
      const fonce = S.p === 'pmer', geo = fonce ? 'rgba(198,216,228,.55)' : 'rgba(12,21,34,.55)';
      el('image', { href: 'img/modeles-ombrage.webp', x: 0, y: 0, width: IX.W, height: IX.H, preserveAspectRatio: 'none', style: 'mix-blend-mode:soft-light', opacity: fonce ? 1 : .9 }, svg);   // relief ombré, éclairé du nord-ouest
      const g = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg), ns = { 'vector-effect': 'non-scaling-stroke' };
      const pth = c => { let s = 'M'; for (let i = 0; i < c.length; i += 2) s += (i ? 'L' : '') + c[i] + ' ' + c[i + 1]; return s; };
      for (const c of FD.dep || []) el('path', { d: pth(c), stroke: fonce ? 'rgba(198,216,228,.2)' : 'rgba(12,21,34,.2)', 'stroke-width': .6, ...ns }, g);
      for (const c of FD.cotes) el('path', { d: pth(c), stroke: geo, 'stroke-width': .9, ...ns }, g);
      for (const c of FD.lacs) el('path', { d: pth(c), stroke: geo, 'stroke-width': .7, ...ns }, g);
      for (const c of FD.frontieres) el('path', { d: pth(c), stroke: fonce ? 'rgba(198,216,228,.7)' : 'rgba(12,21,34,.65)', 'stroke-width': 1, 'stroke-dasharray': '4 3', ...ns }, g);
      const fs = (M ? 11 : 12) * k, boites = [], libre = (x0, y0, x1, y1) => !boites.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]);
      const dansVue = (x, y, m) => x > vb[0] + m && x < vb[0] + vb[2] - m && y > vb[1] + m && y < vb[1] + vb[3] - m;
      { const Mi = svg.getScreenCTM().inverse(), pt = svg.createSVGPoint(), v2 = (x, y) => { pt.x = x; pt.y = y; return pt.matrixTransform(Mi); };   // les encarts posés sur la carte comptent comme occupés
        for (const o of $('map').querySelectorAll('.pn')) { if (o === $('pt') || o.hidden || !o.offsetWidth) continue; const r = o.getBoundingClientRect(), a = v2(r.left - 4, r.top - 4), b = v2(r.right + 4, r.bottom + 4); boites.push([a.x, a.y, b.x, b.y]); } }
      const T = [];   // textes posés en dernier, au-dessus des lignes
      for (const [t, x, y, v] of (J.centres || [])) { boites.push([x - 16 * k, y - 22 * k, x + 18 * k, y + 20 * k]); T.push(['c', t, x, y, v]); }
      // villes (selon le réglage) : nom à droite, à gauche, au-dessus ou au-dessous, d'abord là où il ne touche ni une étiquette ni une isoligne
      const seg = []; for (const [cle] of P.lignes) for (const [, , c] of (J[cle] || [])) for (let i = 2; i < c.length; i += 2) seg.push([c[i - 2], c[i - 1], c[i], c[i + 1]]);
      const fv = (M ? 9 : 11.5) * k, rp = (M ? 1.6 : 2.6) * k;
      for (const [nom, x, y, r] of FD.villes || []) { if (r > S.vil || !dansVue(x, y, 6 * k)) continue;
        if (!libre(x - rp, y - rp, x + rp, y + rp)) continue;
        const w = nom.length * fv * .56, hh = fv * 1.1, e = 4 * k + rp, cand = [[x + e, y - hh / 2, 'start'], [x - e - w, y - hh / 2, 'end'], [x - w / 2, y - e - hh, 'middle'], [x - w / 2, y + e, 'middle']]
          .filter(([cx, cy]) => libre(cx - 2 * k, cy, cx + w + 2 * k, cy + hh) && dansVue(cx, cy, 2 * k) && dansVue(cx + w, cy + hh, 2 * k));
        const c = cand.find(([cx, cy]) => { const b = [cx - 2 * k, cy, cx + w + 2 * k, cy + hh]; return !seg.some(s => coupe(b, ...s)); }) || cand[0];
        boites.push([x - rp - k, y - rp - k, x + rp + k, y + rp + k]); T.push(['p', x, y]);
        if (c) { boites.push([c[0] - 2 * k, c[1], c[0] + w + 2 * k, c[1] + hh]); T.push(['v', nom, c[2] === 'start' ? c[0] : c[2] === 'end' ? c[0] + w : c[0] + w / 2, c[1] + hh * .78, c[2]]); } }
      // isolignes, et leurs étiquettes le long des lignes, à l'endroit, sans chevaucher villes, centres ni autres étiquettes
      for (const [cle, ton] of P.lignes) for (const [v, ferme, c] of (J[cle] || [])) {
        const dk = ton === 'd', bl = ton === 'b', e = el('path', { d: pth(c), stroke: dk ? 'rgba(12,21,34,.62)' : bl ? '#1F3F9E' : 'rgba(255,255,255,.92)', 'stroke-width': bl ? 2 : dk ? 1.1 : (P.lignes.length > 1 ? 1.15 : 1.25), 'stroke-dasharray': bl ? '6 4' : 'none', ...ns }, g);
        const len = e.getTotalLength(), ls = len / k; if (ls < 110) continue;
        const voulu = ferme ? 2 : ls > 700 ? 3 : ls > 380 ? 2 : 1, txt = bl ? '0 °C' : String(Math.round(v)), r = (txt.length * fs * .6 + 6 * k) / 2, pris = [];
        const ordre = [...(ferme ? [.25, .75, .5, 0, .15, .35, .65, .85] : voulu === 3 ? [.2, .5, .8] : voulu === 2 ? [.3, .7] : [.5]), ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)];
        for (const o of ordre) { if (pris.length >= voulu) break; if (pris.some(u => Math.abs(u - o) * ls < 160)) continue;
          const p = e.getPointAtLength(len * o), q = e.getPointAtLength(Math.min(len, len * o + 4 * k)); let a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI; if (a > 90) a -= 180; if (a < -90) a += 180;
          if (!dansVue(p.x, p.y, 20 * k) || !libre(p.x - r, p.y - r * .55, p.x + r, p.y + r * .55)) continue;
          boites.push([p.x - r, p.y - r * .55, p.x + r, p.y + r * .55]); pris.push(o); T.push(['l', txt, p.x, p.y, a, dk, bl]); }
      }
      const halo = fonce ? 'rgba(4,18,27,.85)' : 'rgba(255,255,255,.75)';
      for (const t of T) {
        if (t[0] === 'p') el('circle', { cx: t[1], cy: t[2], r: rp, fill: fonce ? '#fff' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.9)' : 'rgba(255,255,255,.85)', 'stroke-width': (M ? 1 : 1.4) * k }, svg);
        else if (t[0] === 'v') el('text', { class: 'mo-t', x: t[2], y: t[3], 'text-anchor': t[4], 'font-size': fv, 'font-weight': 500, fill: fonce ? '#E9F0F4' : '#0C1522', stroke: halo, 'stroke-width': (M ? 2.4 : 3) * k }, svg).textContent = t[1];
        else if (t[0] === 'l') { const [, txt, x, y, a, dk, bl] = t; el('text', { class: 'mo-t', x, y, dy: .36 * fs, 'text-anchor': 'middle', transform: `rotate(${a.toFixed(1)} ${x} ${y})`, 'font-size': fs, 'font-weight': 600, fill: dk ? '#0C1522' : bl ? '#1F3F9E' : '#fff', stroke: dk || bl ? 'rgba(255,255,255,.75)' : 'rgba(4,18,27,.85)', 'stroke-width': 3.2 * k }, svg).textContent = txt; }
        else { const [, ty, x, y, v] = t;
          el('text', { class: 'mo-t', x, y, 'text-anchor': 'middle', 'font-size': 24 * k, 'font-weight': 700, fill: ty === 'D' ? '#FF8A7A' : '#8CC3FF', stroke: 'rgba(4,18,27,.8)', 'stroke-width': 4 * k }, svg).textContent = ty;
          el('text', { class: 'mo-t', x, y: y + 15 * k, 'text-anchor': 'middle', 'font-size': 11.5 * k, 'font-weight': 600, fill: '#fff', stroke: 'rgba(4,18,27,.85)', 'stroke-width': 3 * k }, svg).textContent = v; }
      }
      const vd = J.valide, hh = paris(vd, { hour: '2-digit' }).replace(/\D/g, '');
      $('cv').textContent = `${paris(vd, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hh} h`; $('cr').textContent = `AROME +${h} h · heure de Paris`;
      $('ech').innerHTML = `${paris(vd, { weekday: 'long', day: 'numeric', month: 'long' })}, <span class="nw">${hh} h<small>+${h} h</small></span>`;
      $('rng').value = S.i; $('rng').style.setProperty('--p', (S.i / (IX.echeances.length - 1) * 100) + '%');
      if (S.pt) point();
    }
    // lecture au point : pression, géopotentiel 500 et T850 sous le curseur ou le doigt (grille de 0,2°) ; suit l'échéance affichée
    const valeurs = h => VAL[h] || (VAL[h] = fetch(`${BASE}valeurs_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(e => { delete VAL[h]; throw e; }));
    async function point() {
      const pt = S.pt, h = IX.echeances[S.i]; let V; try { V = await valeurs(h); } catch { return; } if (fini || pt !== S.pt || h !== IX.echeances[S.i]) return;
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), { pas, nlat, nlon } = IX.valeurs, b = $('pt');
      const lon = lo0 + pt.x / sc, lat = Math.atan(Math.sinh((my(la1) - pt.y / sc) * Math.PI / 180)) * 180 / Math.PI, fj = (la1 - lat) / pas, fi = (lon - lo0) / pas;
      if (fj < 0 || fi < 0 || fj > nlat - 1 || fi > nlon - 1) { b.hidden = true; return; }
      const j = Math.min(nlat - 2, Math.floor(fj)), i = Math.min(nlon - 2, Math.floor(fi)), u = fj - j, w = fi - i;
      const v = c => { const o = c * nlat * nlon, q = (jj, ii) => V[o + jj * nlon + ii]; return (q(j, i) * (1 - u) + q(j + 1, i) * u) * (1 - w) + (q(j, i + 1) * (1 - u) + q(j + 1, i + 1) * u) * w; };
      const f = (n, d) => n.toFixed(d).replace('.', ','), Lg = [['pmer', 'Pression', f(1000 + v(0) / 10, 1) + ' hPa'], ['z500', 'Géopot. 500', f(v(1) / 10, 1) + ' dam'], ['t850', 'T 850 hPa', f(v(2) / 10, 1) + ' °C']];
      b.hidden = false; b.innerHTML = Lg.map(([kk, n, t]) => `<div${kk === S.p ? ' class="on"' : ''}><span>${n}</span><b>${t}</b></div>`).join('');
      const svg = $('svg'), Mx = svg.getScreenCTM(), s = svg.createSVGPoint(); s.x = pt.x; s.y = pt.y; const e = s.matrixTransform(Mx), m = $('map').getBoundingClientRect();   // position recalculée depuis la carte : juste même après un défilement
      let X = e.x - m.left + 14, Y = e.y - m.top + 14; if (X + 190 > m.width) X -= 204; if (Y + 90 > m.height) Y -= 104; b.style.left = X + 'px'; b.style.top = Y + 'px';
      let c = svg.querySelector('.mo-vise'); if (!c) c = el('circle', { class: 'mo-vise', fill: 'none', stroke: '#fff', 'vector-effect': 'non-scaling-stroke', 'stroke-width': 2 }, svg);
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('r', 5 / Mx.a); }
    const vise = e => { const svg = $('svg'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); S.pt = { x: q.x, y: q.y }; point(); };
    const quitte = e => { if (e.pointerType !== 'mouse') return; S.pt = null; $('pt').hidden = true; const c = $('svg').querySelector('.mo-vise'); if (c) c.remove(); };
    function panneau() {
      $('mods').innerHTML = MODS.map(([m, ok]) => `<button type="button" aria-pressed="${m === 'AROME'}" ${ok ? '' : 'disabled'}>${m}${ok ? '' : '<small>bientôt</small>'}</button>`).join('');
      $('pars').innerHTML = Object.entries(PARS).map(([kk, P]) => `<button type="button" data-p="${kk}" aria-pressed="${kk === S.p}"><i style="background-image:url(${img(kk, IX.echeances[S.i])})"></i><span><strong><span class="mo-lg2">${P.t}</span><span class="mo-ct">${P.c}</span></strong><span class="mo-ds">${P.s}</span></span></button>`).join('');
      $('vil').innerHTML = VILLES.map(([t, n]) => `<button type="button" data-v="${n}" aria-pressed="${n === S.vil}">${t}</button>`).join('');
      $('lg').innerHTML = legende(S.p); $('mleg').innerHTML = legende(S.p, 1);
      const run = IX.run; $('src').innerHTML = `Run AROME du ${paris(run, { day: 'numeric', month: 'long' })} à ${pad(new Date(run).getUTCHours())} UTC (${paris(run, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris), résolution 2,5 km.<br>Données Météo-France (Licence Ouverte 2.0) · relief Terrain Tiles · fond Natural Earth.`;
      const e = IX.echeances; $('tq').innerHTML = [0, Math.round((e.length - 1) / 2), e.length - 1].map(i => `<span>+${e[i]} h</span>`).join(''); }
    const charge = h => L[h] ? Promise.resolve(L[h]) : fetch(`${BASE}lignes_h${pad(h)}.json${VQ}`).then(r => r.json()).then(j => (L[h] = j));
    const va = i => { S.i = Math.max(0, Math.min(IX.echeances.length - 1, i)); return charge(IX.echeances[S.i]).then(() => { if (!fini) dessine(); }); };
    const pas = () => { clearTimeout(minut); if (!S.play || fini) return; va((S.i + 1) % IX.echeances.length).then(() => { minut = setTimeout(pas, 750); }); };
    const lecture = on => { S.play = on; $('pi').setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z'); $('play').setAttribute('aria-label', on ? 'Pause' : 'Lecture'); pas(); };
    const clavier = e => { if (e.target.closest && e.target.closest('input:not([type=range]),textarea')) return; if (e.key === 'ArrowRight') va(S.i + 1); if (e.key === 'ArrowLeft') va(S.i - 1); };
    const ro = new ResizeObserver(() => IX && dessine());
    Promise.all([fetch(BASE + 'index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('index ' + r.status); return r.json(); }), fetch('img/modeles-fond.json').then(r => r.json())]).then(([ix, fd]) => {
      if (fini) return; IX = ix; FD = fd; VQ = '?v=' + IX.run.replace(/\D/g, ''); $('wait').hidden = true;
      if (S.i == null || S.i >= IX.echeances.length) { const k = IX.echeances.findIndex(h => Date.parse(IX.run) + h * 36e5 >= Date.now() - 90 * 6e4); S.i = k < 0 ? 0 : k; }   // l'échéance la plus proche de maintenant
      $('rng').max = IX.echeances.length - 1; panneau(); va(S.i);
      IX.echeances.forEach(h => { charge(h); new Image().src = img(S.p, h); });
      $('rng').oninput = e => va(+e.target.value);
      $('pars').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.p = b.dataset.p; garde('carte', S.p); panneau(); dessine(); IX.echeances.forEach(h => { new Image().src = img(S.p, h); }); };
      $('vil').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.vil = +b.dataset.v; garde('villes', S.vil); panneau(); dessine(); };
      $('play').onclick = () => lecture(!S.play);
      $('map').addEventListener('pointermove', e => e.pointerType === 'mouse' && vise(e)); $('map').addEventListener('pointerdown', vise); $('map').addEventListener('pointerleave', quitte);
      addEventListener('keydown', clavier); ro.observe($('map'));
    }).catch(e => { console.warn('modèles', e); const w = $('wait'); w.hidden = false; w.textContent = 'Les cartes des modèles ne sont pas disponibles pour le moment.'; });
    return () => { fini = true; clearTimeout(minut); S.play = 0; S.pt = null; ro.disconnect(); removeEventListener('keydown', clavier); };
  }

  return function Modeles() {
    const ref = useRef(null);
    useEffect(() => monte(ref.current), []);
    return html`<main class="mo" ref=${ref}>
      <div class="mo-pan">
        <div class="mo-head"><h1>Cartes des modèles</h1><p class="mo-lead">La prévision brute d’un modèle numérique, sans retouche : pression, altitude, masses d’air. Pour voir arriver les perturbations.</p></div>
        <div class="mo-mod"><span class="mo-lab">Modèle</span><div class="mo-seg" data-r="mods"></div></div>
        <div class="mo-parw"><span class="mo-lab">Carte</span><div class="mo-par" data-r="pars"></div></div>
        <div class="mo-time"><span class="mo-lab">Échéance</span><p class="mo-ech" data-r="ech"></p>
          <div class="mo-tps"><button type="button" class="play" data-r="play" aria-label="Lecture"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path data-r="pi" d="M5 3l10 6-10 6z" fill="#fff"/></svg></button><input class="rng" data-r="rng" type="range" min="0" step="1" aria-label="Échéance"/></div>
          <div class="mo-tq" data-r="tq"></div></div>
        <div class="mo-vil"><span class="mo-lab">Villes</span><div class="mo-seg mo-segs" data-r="vil" role="group" aria-label="Villes affichées"></div></div>
        <div class="mo-leg pn" data-r="mleg"></div>
        <p class="mo-src" data-r="src"></p>
      </div>
      <div class="mo-map" data-r="map"><svg data-r="svg" role="img" aria-label="Carte du modèle"></svg>
        <div class="pn clk"><strong data-r="cv"></strong><span data-r="cr"></span></div>
        <div class="pn mo-ad"><b style="color:#FF8A7A">D</b>dépression <b style="color:#8CC3FF;margin-left:8px">A</b>anticyclone</div>
        <div class="pn lg mo-lgd" data-r="lg"></div><div class="pn mo-pt" data-r="pt" hidden></div>
        <p class="mo-wait" data-r="wait">Chargement des cartes…</p></div>
    </main>`;
  };
};
