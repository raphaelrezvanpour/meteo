// Page Cartes des modèles (#modeles) : la prévision brute d'AROME (pression au niveau de la mer + pluie, géopotentiel 500 hPa, température 850 hPa),
// toutes les 3 h de +0 à +48 h. Fonds raster webp + isolignes vectorielles (SVG) calculés par outils/cartes_modeles_rendu.py (branche modeles → d/modeles/arome/).
// Fond fixe : img/modeles-fond.json (côtes, frontières, départements, villes) et img/modeles-ombrage.webp (relief ombré).
(window.EMB_PAGES = window.EMB_PAGES || {}).modeles = E => {
  const { html, useEffect, useRef } = E;
  const NS = 'http://www.w3.org/2000/svg', MQ = matchMedia('(max-width: 900px)');
  const MODS = [['AROME', 1], ['ARPEGE', 0], ['IFS', 0], ['GFS', 0], ['ICON', 0]];
  // les cartes, dans l'ordre du menu. fonce : fond sombre (lignes claires) ; lignes : [clé du json, ton, suffixe] ; v : lecture au point (champs de val_<carte>_hXX.bin)
  const PL = [[.1, '#2F6FE0'], [.5, '#3D8BFF'], [1, '#2FC3E8'], [2, '#3DDC97'], [4, '#F2DE4A'], [8, '#FF9A3C'], [16, '#FF4D4D'], [32, '#E040FB']];
  const ALT = [[0, '#E8EEF8'], [300, '#B9C8F0'], [600, '#8EA6E8'], [1000, '#6E86D8'], [1500, '#5E9AC8'], [2000, '#6CB89A'], [2500, '#B8C860'], [3000, '#E2B04A'], [3500, '#E07A3A'], [4000, '#C04A4A']];
  const f1 = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toFixed(d).replace('.', ','), mm = x => f1(Math.max(0, x)) + ' mm', DIR = d => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const hPa = x => f1(1000 + x) + ' hPa', m100 = x => (Math.round(x / 10) * 10).toLocaleString('fr-FR') + ' m';
  const PARS = {
    cumul: { t: 'Cumul de précipitations', s: 'Tout ce qui tombe depuis le début du run, pluie, neige et grésil', fonce: 1, lignes: [], gr: [[.5, '#1E4FB8'], [2, '#2F7DF0'], [5, '#2FC3E8'], [10, '#3DDC97'], [20, '#C8E04A'], [40, '#F2B23A'], [70, '#F0643C'], [100, '#D03B8C'], [150, '#9B3BD0']], log: 1, u: 'mm', tk: [.5, 2, 10, 40, 150],
      types: [['Neige', 'linear-gradient(90deg,#7A62C8,#C3ABFF,#FFFFFF)'], ['Grésil', 'linear-gradient(90deg,#C87A2E,#FFC977)']], note: 'Neige en eau fondue ; en cm au survol (1 mm ≈ 0,6 à 1,5 cm selon le froid).',
      v: x => [['Cumul total', mm(x[0] / 10)], ['pluie', mm(x[1] / 10)], ['neige', `${mm(x[2] / 10)} ≈ ${f1(Math.max(0, x[3] / 10), 0)} cm`], ['grésil', mm(x[4] / 10)]] },
    precip: { t: 'Pluie et neige', s: 'Précipitations de l’heure écoulée, par type, et isobares', fonce: 1, lignes: [['isobares', 'w']], gr: PL, log: 1, u: 'mm/h', tk: [.1, 1, 4, 16, 32],
      types: [['Neige', 'linear-gradient(90deg,#8F78E0,#D4C2FF,#FFFFFF)'], ['Grésil', 'linear-gradient(90deg,#C87A2E,#FFC977)'], ['Pluie sur sol gelé', '#FF3D7F']], note: 'Pluie sur sol gelé : pluie par température à 2 m sous 0 °C, risque de verglas.',
      v: x => [['Précip. de l’heure', mm(x[0] / 10)], ['dont neige', mm(x[1] / 10)], ['grésil', mm(x[2] / 10)], ['pluie sur sol gelé', mm(x[3] / 10)]] },
    t2m: { t: 'Température', s: 'Température de l’air à 2 m, isotherme 0 °C', lignes: [['iso0_2m', 'b']], gr: [[-20, '#3B1E73'], [-10, '#2F4FB0'], [-4, '#2D8FD0'], [0, '#7FD3E6'], [2, '#9ED9A6'], [8, '#D8D85C'], [14, '#F2B23A'], [20, '#F27A3A'], [28, '#D63A3A'], [36, '#8E1E4A'], [42, '#5A0F3A']], u: '°C', tk: [-20, -10, 0, 10, 20, 30, 40],
      v: x => [['Température 2 m', f1(x[0] / 10) + ' °C']] },
    rafales: { t: 'Rafales', s: 'Rafale maximale de l’heure, flèches du vent moyen à 10 m', lignes: [], fleches: 1, gr: [[0, '#1E2E4A'], [20, '#24508F'], [40, '#2E92D2'], [60, '#3FC0A0'], [80, '#E2D15C'], [100, '#F29A43'], [120, '#E04A3A'], [150, '#A8234A'], [180, '#E040FB']], u: 'km/h', tk: [0, 40, 80, 120, 180],
      v: x => [['Rafales', Math.round(x[0]) + ' km/h'], ['Vent moyen', Math.round(x[1]) + ' km/h'], ['Venant du', `${DIR(x[2])} (${Math.round(x[2])}°)`]] },
    nuages: { t: 'Nuages', s: 'Nébulosité basse, moyenne et haute, superposées', fonce: 1, lignes: [], couches: [['Bas', '#EEF2F5'], ['Moyens', '#8DB4EA'], ['Hauts', '#B9A3E8']],
      v: x => [['Nuages bas', Math.round(x[0]) + ' %'], ['moyens', Math.round(x[1]) + ' %'], ['hauts', Math.round(x[2]) + ' %']] },
    neige: { t: 'Neige', s: 'Limite pluie-neige estimée, et neige qui tombe dans l’heure (blanc)', lignes: [['lpn', 'd', ' m']], gr: ALT, u: 'm', tk: [0, 1000, 2000, 3000, 4000],
      note: 'Limite estimée : altitude où la température humide passe 1 °C (niveaux de pression d’AROME).', v: x => [['Limite pluie-neige', '≈ ' + m100(x[0])], ['Isotherme 0 °C', m100(x[1])], ['Neige de l’heure', mm(x[2] / 10)]] },
    orages: { t: 'Orages', s: 'Énergie disponible pour les orages (CAPE)', fonce: 1, lignes: [], gr: [[50, '#2D5A8C'], [200, '#3FC0A0'], [500, '#E2D15C'], [1000, '#F29A43'], [2000, '#E04A3A'], [3000, '#B0207A']], u: 'J/kg', tk: [50, 500, 1000, 2000, 3000],
      note: 'Au-dessus de 500 J/kg, l’air peut nourrir des orages s’il se soulève.', v: x => [['CAPE', Math.round(x[0]) + ' J/kg']] },
    pmer: { t: 'Pression', s: 'Pression au niveau de la mer, pluie de l’heure', fonce: 1, lignes: [['isobares', 'w']], gr: PL, log: 1, u: 'mm/h', tk: [.1, 1, 4, 16, 32],
      v: x => [['Pression', hPa(x[0] / 10)], ['Pluie de l’heure', mm(x[1] / 10)]] },
    iso0: { t: 'Isotherme 0 °C', s: 'Altitude où la température passe 0 °C', lignes: [['iso0_l', 'd', ' m']], gr: ALT, u: 'm', tk: [0, 1000, 2000, 3000, 4000],
      v: x => [['Isotherme 0 °C', m100(x[0])]] },
    z500: { t: 'Altitude 500 hPa', s: 'Géopotentiel 500 hPa et pression au sol', lignes: [['isohypses', 'd'], ['isobares', 'w']], gr: [[500, '#2A1660'], [516, '#3A2E9C'], [528, '#2F5FC4'], [540, '#2E92D2'], [550, '#36BCC0'], [558, '#76CE96'], [566, '#E2D15C'], [574, '#F29A43'], [582, '#DE5A3C'], [594, '#9C2338']], u: 'dam', tk: [500, 520, 540, 560, 580, 594],
      v: x => [['Géopotentiel 500', f1(x[0] / 10) + ' dam'], ['Pression', hPa(x[1] / 10)]] },
    t850: { t: 'Masse d’air 850 hPa', s: 'Température vers 1 500 m et pression au sol', lignes: [['iso0', 'b'], ['isobares', 'w']], gr: [[-24, '#4A2377'], [-16, '#2F4FB0'], [-8, '#2D8FD0'], [-2, '#63C5D8'], [2, '#8ED7A0'], [8, '#E6D35A'], [14, '#F2953E'], [20, '#DC4B37'], [26, '#9E1E3A']], u: '°C', tk: [-24, -16, -8, 0, 8, 16, 24],
      v: x => [['T 850 hPa', f1(x[0] / 10) + ' °C'], ['Pression', hPa(x[1] / 10)]] } };
  const LN = { w: 'isobares 4 hPa', d: { isohypses: 'isohypses 4 dam', lpn: 'limite tous les 500 m', iso0_l: 'courbes tous les 500 m' }, b: 'isotherme 0 °C' };
  const VILLES = [['Aucune', 0], ['Principales', 1], ['Plus', 2], ['Toutes', 3]];
  const lit = (k, d) => { try { const v = localStorage.getItem('emb-modeles-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const garde = (k, v) => { try { localStorage.setItem('emb-modeles-' + k, JSON.stringify(v)); } catch { } };
  const S = { p: lit('carte', 'precip'), t: null, vil: null, play: 0, pt: null };   // gardé d'une visite de la page à l'autre
  const paris = (iso, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(iso));
  const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI;
  const pad = h => String(h).padStart(2, '0');

  function monte(root) {
    const $ = k => root.querySelector(`[data-r="${k}"]`), el = (n, a = {}, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
    const BASE = (window.DATA_BASE || '') + 'd/modeles/arome/', mob = () => MQ.matches, L = {}, VAL = {}; let IX, FD, VQ = '', fini = false;
    if (!PARS[S.p]) S.p = 'precip';
    if (S.vil == null) S.vil = lit('villes', 1);
    const img = (p, h) => `${BASE}${p}_h${pad(h)}.webp${VQ}`;
    const grad = p => { const P = PARS[p], f = P.log ? Math.log : x => x, a = f(P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]); return `linear-gradient(90deg,${P.gr.map(g => `${g[1]} ${((f(g[0]) - a) / (b - a) * 100).toFixed(1)}%`).join(',')})`; };
    function legende(p, ad) { const P = PARS[p]; let o = '';
      if (P.gr) { const f = P.log ? Math.log : x => x, a = f(P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]);
        o += (P.types ? '<span class="mo-ty">Pluie</span>' : '') + `<i class="mo-gr" style="background:${grad(p)}"></i><div class="mo-tk">${P.tk.map(t => { const q = (f(t) - a) / (b - a) * 100; return `<span style="left:${q.toFixed(1)}%;transform:translateX(-${q.toFixed(0)}%)">${String(t).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}</span>`; }).join('')}<span class="mo-u">${P.u}</span></div>`; }
      if (P.types) o += `<div class="mo-ln">${P.types.map(([t, bg]) => `<span><span class="mo-sw" style="background:${bg}"></span>${t}</span>`).join('')}</div>`;
      if (P.couches) o += `<div class="mo-ln">${P.couches.map(([t, c]) => `<span><span class="mo-sw" style="background:${c}"></span>${t}</span>`).join('')}</div>`;
      const ln = P.lignes.map(([k, t]) => [t, t === 'd' ? LN.d[k] : LN[t]]); if (P.fleches) ln.push(['f', 'vent moyen à 10 m']);
      if (ln.length) o += `<div class="mo-ln">${ln.map(l => `<span>${l[0] === 'f' ? '<b class="fl">➜</b>' : `<b class="${l[0] === 'd' ? 'dk' : l[0] === 'b' ? 'bl' : ''}"></b>`}${l[1]}</span>`).join('')}</div>`;
      if (ad && P.lignes.some(l => l[0] === 'isobares')) o += `<div class="mo-ln"><span><b class="ad" style="color:#FF8A7A">D</b>dépression</span><span><b class="ad" style="color:#8CC3FF">A</b>anticyclone</span></div>`;
      if (P.note) o += `<p class="mo-nt">${P.note}</p>`;
      return o; }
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
    // ---- moteur : fonds raster peints sur un canvas (fondu enchaîné entre deux heures), lignes en SVG (un groupe par heure, fondu croisé),
    // lecture continue au rythme de la page Prévision (1,6 h de prévision par seconde), curseur au quart d'heure, images préchargées autour de l'instant affiché
    const VIT = 1.6, IMG = new Map(), GR = new Map(), LP = {}, VENT = {}, VP = {}, DEJA = new Set();
    const OMB = new Image(); let ombOk = false; OMB.src = 'img/modeles-ombrage.webp'; OMB.decode().then(() => { ombOk = true; peins(); }).catch(() => {});
    let VB = null, K = 1, gH = null, gV = null, B0 = [], BV = [], tex = '', hPt = null, raf = 0, tPrec = 0, finT = 0; const stats = root.__stats = { images: 0, s: 0 };
    const TMAX = () => IX.echeances[IX.echeances.length - 1];
    const TMIN = () => Math.max(IX.echeances[0], Math.min(TMAX(), Math.ceil((Date.now() - Date.parse(IX.run)) / 9e5 - .02) / 4));   // quart d'heure suivant, comme la page Prévision
    const chargeL = h => LP[h] || (LP[h] = fetch(`${BASE}lignes_h${pad(h)}.json${VQ}`).then(r => r.json()).then(j => (L[h] = j)).catch(e => { delete LP[h]; throw e; }));
    const chargeV = h => VP[h] || (VP[h] = fetch(`${BASE}vent_h${pad(h)}.json${VQ}`).then(r => r.ok ? r.json() : []).catch(() => []).then(j => (VENT[h] = j)));
    function image(p, h) {   // images décodées gardées en mémoire (une vingtaine au plus, les plus éloignées de l'instant affiché partent d'abord)
      const q = p + '|' + h; let o = IMG.get(q); if (o) return o;
      const im = new Image(); im.decoding = 'async'; o = { im, ok: false, h }; IMG.set(q, o); im.src = img(p, h);
      im.decode().then(() => { o.ok = true; if (p === S.p && Math.abs(h - S.t) < 2) peins(); }).catch(() => IMG.delete(q));
      if (IMG.size > 26) [...IMG.entries()].filter(([k2]) => !k2.startsWith(S.p + '|')).concat([...IMG.entries()].filter(([k2, v]) => k2.startsWith(S.p + '|') && Math.abs(v.h - S.t) > 6)).slice(0, IMG.size - 22).forEach(([k2]) => IMG.delete(k2));
      return o; }
    const pret = h => !!(L[h] && (!PARS[S.p].fleches || VENT[h]) && (IMG.get(S.p + '|' + h) || {}).ok);
    function precharge(t) { const a = Math.floor(t), P = PARS[S.p];   // de l'instant vers l'avant d'abord
      for (const d of [0, 1, 2, -1, 3, 4, 5, 6, 7, 8, 9, 10]) { const h = a + d; if (h < IX.echeances[0] || h > TMAX()) continue; image(S.p, h); chargeL(h); if (P.fleches) chargeV(h); }
      if (DEJA.has(S.p)) return; DEJA.add(S.p);   // puis tout le reste du run, en douceur, dans le cache du navigateur
      const p = S.p, hs = IX.echeances.filter(h => h >= Math.floor(TMIN())); let i = 0;
      const f = () => { if (fini || p !== S.p) { DEJA.delete(p); return; } for (let n = 0; n < 2 && i < hs.length; n++, i++) { fetch(img(p, hs[i])).catch(() => {}); chargeL(hs[i]); } if (i < hs.length) setTimeout(f, 250); }; setTimeout(f, 600); }
    const pth = c => { let s = 'M'; for (let i = 0; i < c.length; i += 2) s += (i ? 'L' : '') + c[i] + ' ' + c[i + 1]; return s; };
    const ns = { 'vector-effect': 'non-scaling-stroke' }, libre = (B, x0, y0, x1, y1) => !B.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]);
    const dansVue = (x, y, m) => x > VB[0] + m && x < VB[0] + VB[2] - m && y > VB[1] + m && y < VB[1] + VB[3] - m;
    function rebuild() {   // nouvelle carte, nouvelle taille ou nouveau réglage des villes : vue, fond vectoriel, villes ; les groupes d'heures sont refaits à la demande
      const svg = $('svg'), m = $('map'); if (!IX || !m.clientWidth) return;
      VB = vue(); K = 1 / Math.max(svg.clientWidth / VB[2], svg.clientHeight / VB[3]); const P = PARS[S.p], fonce = !!P.fonce;
      svg.setAttribute('viewBox', VB.join(' ')); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.textContent = ''; GR.clear(); tex = ''; hPt = null;
      const cv = $('toile'), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(m.clientWidth * dpr); cv.height = Math.round(m.clientHeight * dpr);
      const g = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg), geo = fonce ? 'rgba(198,216,228,.55)' : 'rgba(12,21,34,.55)';
      for (const c of FD.dep || []) el('path', { d: pth(c), stroke: fonce ? 'rgba(198,216,228,.2)' : 'rgba(12,21,34,.2)', 'stroke-width': .6, ...ns }, g);
      for (const c of FD.cotes) el('path', { d: pth(c), stroke: geo, 'stroke-width': .9, ...ns }, g);
      for (const c of FD.lacs) el('path', { d: pth(c), stroke: geo, 'stroke-width': .7, ...ns }, g);
      for (const c of FD.frontieres) el('path', { d: pth(c), stroke: fonce ? 'rgba(198,216,228,.7)' : 'rgba(12,21,34,.65)', 'stroke-width': 1, 'stroke-dasharray': '4 3', ...ns }, g);
      gH = el('g', {}, svg); gV = el('g', {}, svg);
      B0 = []; { const Mi = svg.getScreenCTM().inverse(), pt = svg.createSVGPoint(), v2 = (x, y) => { pt.x = x; pt.y = y; return pt.matrixTransform(Mi); };   // les encarts posés sur la carte comptent comme occupés
        for (const o of m.querySelectorAll('.pn')) { if (o === $('pt') || o.hidden || !o.offsetWidth) continue; const r = o.getBoundingClientRect(), a = v2(r.left - 4, r.top - 4), b = v2(r.right + 4, r.bottom + 4); B0.push([a.x, a.y, b.x, b.y]); } }
      const h = Math.round(S.t); if (L[h]) villes(L[h]); else chargeL(h).then(() => { if (!fini && gV && !gV.childNodes.length) { villes(L[h]); GR.clear(); gH.textContent = ''; peins(); } }).catch(() => {});
      peins(); }
    // villes (selon le réglage) : fixes pendant la lecture ; le nom se met à droite, à gauche, au-dessus ou au-dessous, d'abord là où il ne touche ni encart ni isoligne de l'heure affichée
    function villes(J) {
      const P = PARS[S.p], fonce = !!P.fonce, M = mob(), k = K, fv = (M ? 9 : 11.5) * k, rp = (M ? 1.6 : 2.6) * k, B = B0.slice(); BV = [];
      const seg = []; for (const [cle] of P.lignes) for (const [, , c] of (J[cle] || [])) for (let i = 2; i < c.length; i += 2) seg.push([c[i - 2], c[i - 1], c[i], c[i + 1]]);
      for (const [nom, x, y, r] of FD.villes || []) { if (r > S.vil || !dansVue(x, y, 6 * k) || !libre(B, x - rp, y - rp, x + rp, y + rp)) continue;
        const w = nom.length * fv * .56, hh = fv * 1.1, e = 4 * k + rp, cand = [[x + e, y - hh / 2, 'start'], [x - e - w, y - hh / 2, 'end'], [x - w / 2, y - e - hh, 'middle'], [x - w / 2, y + e, 'middle']]
          .filter(([cx, cy]) => libre(B, cx - 2 * k, cy, cx + w + 2 * k, cy + hh) && dansVue(cx, cy, 2 * k) && dansVue(cx + w, cy + hh, 2 * k));
        const c = cand.find(([cx, cy]) => { const b = [cx - 2 * k, cy, cx + w + 2 * k, cy + hh]; return !seg.some(s => coupe(b, ...s)); }) || cand[0];
        B.push([x - rp - k, y - rp - k, x + rp + k, y + rp + k]); BV.push(B[B.length - 1]);
        el('circle', { cx: x, cy: y, r: rp, fill: fonce ? '#fff' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.9)' : 'rgba(255,255,255,.85)', 'stroke-width': (M ? 1 : 1.4) * k }, gV);
        if (c) { B.push([c[0] - 2 * k, c[1], c[0] + w + 2 * k, c[1] + hh]); BV.push(B[B.length - 1]);
          el('text', { class: 'mo-t', x: c[2] === 'start' ? c[0] : c[2] === 'end' ? c[0] + w : c[0] + w / 2, y: c[1] + hh * .78, 'text-anchor': c[2], 'font-size': fv, 'font-weight': 500, fill: fonce ? '#E9F0F4' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.85)' : 'rgba(255,255,255,.75)', 'stroke-width': (M ? 2.4 : 3) * k }, gV).textContent = nom; } } }
    // un groupe SVG par heure : isolignes, étiquettes (sans chevaucher villes, centres, encarts), centres A/D, flèches du vent
    function groupe(h) {
      let g = GR.get(h); if (g) return g; const J = L[h], P = PARS[S.p]; if (!J || (P.fleches && !VENT[h]) || !gH) return null;
      g = el('g', { style: 'display:none' }, gH); GR.set(h, g); const k = K, fs = (mob() ? 11 : 12) * k, B = B0.concat(BV), T = [];
      const gl = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g);
      if (P.lignes.some(l => l[0] === 'isobares')) for (const [t, x, y, v] of J.centres || []) { B.push([x - 16 * k, y - 22 * k, x + 18 * k, y + 20 * k]); T.push(['c', t, x, y, v]); }
      for (const [cle, ton, suf] of P.lignes) for (const [v, ferme, c] of (J[cle] || [])) {
        const dk = ton === 'd', bl = ton === 'b', e = el('path', { d: pth(c), stroke: dk ? 'rgba(12,21,34,.62)' : bl ? '#1F3F9E' : 'rgba(255,255,255,.92)', 'stroke-width': bl ? 2 : dk ? 1.1 : (P.lignes.length > 1 ? 1.15 : 1.25), 'stroke-dasharray': bl ? '6 4' : 'none', ...ns }, gl);
        const len = e.getTotalLength(), ls = len / k; if (ls < 110) continue;
        const voulu = ferme ? 2 : ls > 700 ? 3 : ls > 380 ? 2 : 1, txt = bl ? '0 °C' : suf ? Math.round(v).toLocaleString('fr-FR') + suf : String(Math.round(v)), r = (txt.length * fs * .6 + 6 * k) / 2, pris = [];
        const ordre = [...(ferme ? [.25, .75, .5, 0, .15, .35, .65, .85] : voulu === 3 ? [.2, .5, .8] : voulu === 2 ? [.3, .7] : [.5]), ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)];
        for (const o of ordre) { if (pris.length >= voulu) break; if (pris.some(u => Math.abs(u - o) * ls < 160)) continue;
          const p = e.getPointAtLength(len * o), q = e.getPointAtLength(Math.min(len, len * o + 4 * k)); let a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI; if (a > 90) a -= 180; if (a < -90) a += 180;
          if (!dansVue(p.x, p.y, 20 * k) || !libre(B, p.x - r, p.y - r * .55, p.x + r, p.y + r * .55)) continue;
          B.push([p.x - r, p.y - r * .55, p.x + r, p.y + r * .55]); pris.push(o); T.push(['l', txt, p.x, p.y, a, dk, bl]); } }
      if (P.fleches) { const pas = 40.5, n = Math.max(1, Math.ceil(30 * k / pas)), gf = el('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, g);   // une flèche sur n selon la place à l'écran
        for (const [x, y, a, v, r, c] of VENT[h] || []) { if (c % n || r % n || !dansVue(x, y, 6 * k)) continue;
          const l = (7 + Math.min(v, 90) / 90 * 9) * k, d = `M${-l} 0L${l} 0M${l - 5 * k} ${-4 * k}L${l} 0L${l - 5 * k} ${4 * k}`, tr = `translate(${x} ${y}) rotate(${a})`;
          el('path', { d, transform: tr, stroke: 'rgba(255,255,255,.75)', 'stroke-width': 3.4 * k }, gf); el('path', { d, transform: tr, stroke: '#0C1522', 'stroke-width': 1.5 * k }, gf); } }
      for (const t of T) {
        if (t[0] === 'l') { const [, txt, x, y, a, dk, bl] = t; el('text', { class: 'mo-t', x, y, dy: .36 * fs, 'text-anchor': 'middle', transform: `rotate(${a.toFixed(1)} ${x} ${y})`, 'font-size': fs, 'font-weight': 600, fill: dk ? '#0C1522' : bl ? '#1F3F9E' : '#fff', stroke: dk || bl ? 'rgba(255,255,255,.75)' : 'rgba(4,18,27,.85)', 'stroke-width': 3.2 * k }, g).textContent = txt; }
        else { const [, ty, x, y, v] = t;
          el('text', { class: 'mo-t', x, y, 'text-anchor': 'middle', 'font-size': 24 * k, 'font-weight': 700, fill: ty === 'D' ? '#FF8A7A' : '#8CC3FF', stroke: 'rgba(4,18,27,.8)', 'stroke-width': 4 * k }, g).textContent = ty;
          el('text', { class: 'mo-t', x, y: y + 15 * k, 'text-anchor': 'middle', 'font-size': 11.5 * k, 'font-weight': 600, fill: '#fff', stroke: 'rgba(4,18,27,.85)', 'stroke-width': 3 * k }, g).textContent = v; } }
      return g; }
    const proche = (h, ok) => { for (let d = 0; d <= 8; d++) for (const x of [h - d, h + d]) if (ok(x)) return x; return null; };
    function trace(c, im) { const sx = im.naturalWidth / IX.W, sy = im.naturalHeight / IX.H; c.drawImage(im, VB[0] * sx, VB[1] * sy, VB[2] * sx, VB[3] * sy, 0, 0, c.canvas.width, c.canvas.height); }
    // l'instant S.t (heures depuis le run, au quart d'heure près ou en continu pendant la lecture)
    function peins() {
      if (!IX || !VB || fini) return; const t = S.t, a = Math.floor(t + 1e-6), b = Math.min(TMAX(), a + 1), u = b > a ? t - a : 0, P = PARS[S.p];
      const ok = h => (IMG.get(S.p + '|' + h) || {}).ok, ha = ok(a) ? a : proche(a, ok), c = $('toile').getContext('2d');
      if (ha != null) { c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; trace(c, IMG.get(S.p + '|' + ha).im);
        if (ha === a && u > .004 && ok(b)) { c.globalAlpha = u; trace(c, IMG.get(S.p + '|' + b).im); }
        if (ombOk) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = P.fonce ? 1 : .9; trace(c, OMB); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; stats.images++; }
      const la = L[a] ? a : proche(a, h => !!L[h]), ga = la != null ? groupe(la) : null, gb = la === a && u > .004 && L[b] ? groupe(b) : null;
      for (const [, g] of GR) { const o = g === ga ? (gb ? 1 - u : 1) : g === gb ? u : 0; if (o > .004) { g.style.display = ''; g.style.opacity = o.toFixed(3); } else if (g.style.display !== 'none') g.style.display = 'none'; }
      const ms = Date.parse(IX.run) + Math.round(t * 4) * 9e5, q = Math.round(t * 4) / 4, cle = S.p + q;
      if (cle !== tex) { tex = cle; const hm = paris(ms, { hour: '2-digit', minute: '2-digit' }).split(/\D+/), hh = `${hm[0]} h${hm[1] !== '00' ? ' ' + hm[1] : ''}`, e = Math.floor(q);
        $('cv').textContent = `${paris(ms, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hh}`; $('cr').textContent = `AROME +${e} h · heure de Paris`;
        $('ech').innerHTML = `${paris(ms, { weekday: 'long', day: 'numeric', month: 'long' })}, <span class="nw">${hh}<small>+${e} h</small></span>`;
        const w = $('wait'), J = L[a]; if (J && (J.manque || []).includes(S.p)) { w.hidden = false; w.textContent = `Pas de donnée à +${a} h pour cette carte : elle commence à +1 h.`; } else w.hidden = true; }
      const r = $('rng'); if (document.activeElement !== r || S.play) r.value = t; r.style.setProperty('--p', ((t - TMIN()) / Math.max(.25, TMAX() - TMIN()) * 100) + '%');
      if (S.pt && hPt !== Math.round(t)) point(); }
    // lecture au point : valeurs de la carte affichée sous le curseur ou le doigt (grille de 0,25°), à l'heure la plus proche ; suit l'échéance
    const valeurs = h => { const q = S.p + h; return VAL[q] || (VAL[q] = fetch(`${BASE}val_${S.p}_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(e => { delete VAL[q]; throw e; })); };
    async function point() {
      const pt = S.pt, h = Math.round(S.t), p0 = S.p; hPt = h; let V; try { V = await valeurs(h); } catch { return; } if (fini || pt !== S.pt || h !== Math.round(S.t) || p0 !== S.p) return;
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), { pas, nlat, nlon } = IX.valeurs, b = $('pt');
      const lon = lo0 + pt.x / sc, lat = Math.atan(Math.sinh((my(la1) - pt.y / sc) * Math.PI / 180)) * 180 / Math.PI, fj = (la1 - lat) / pas, fi = (lon - lo0) / pas;
      if (fj < 0 || fi < 0 || fj > nlat - 1 || fi > nlon - 1) { b.hidden = true; return; }
      const j = Math.min(nlat - 2, Math.floor(fj)), i = Math.min(nlon - 2, Math.floor(fi)), u = fj - j, w = fi - i;
      const v = c => { const o = c * nlat * nlon, q = (jj, ii) => V[o + jj * nlon + ii]; return (q(j, i) * (1 - u) + q(j + 1, i) * u) * (1 - w) + (q(j, i + 1) * (1 - u) + q(j + 1, i + 1) * u) * w; };
      const Lg = PARS[S.p].v(Array.from({ length: Math.round(V.length / (nlat * nlon)) }, (_, c) => v(c)));
      b.hidden = false; b.innerHTML = Lg.map(([n, t], i) => `<div${i ? '' : ' class="on"'}><span>${n}</span><b>${t}</b></div>`).join('');
      const svg = $('svg'), Mx = svg.getScreenCTM(), s = svg.createSVGPoint(); s.x = pt.x; s.y = pt.y; const e = s.matrixTransform(Mx), m = $('map').getBoundingClientRect();   // position recalculée depuis la carte : juste même après un défilement
      let X = e.x - m.left + 14, Y = e.y - m.top + 14; if (X + 190 > m.width) X -= 204; if (Y + 90 > m.height) Y -= 104; b.style.left = X + 'px'; b.style.top = Y + 'px';
      let c = svg.querySelector('.mo-vise'); if (!c) c = el('circle', { class: 'mo-vise', fill: 'none', stroke: '#fff', 'vector-effect': 'non-scaling-stroke', 'stroke-width': 2 }, svg);
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('r', 5 / Mx.a); }
    const vise = e => { const svg = $('svg'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); S.pt = { x: q.x, y: q.y }; point(); };
    const quitte = e => { if (e.pointerType !== 'mouse') return; S.pt = null; $('pt').hidden = true; const c = $('svg').querySelector('.mo-vise'); if (c) c.remove(); };
    function panneau() {
      $('mods').innerHTML = MODS.map(([m, ok]) => `<button type="button" aria-pressed="${m === 'AROME'}" ${ok ? '' : 'disabled'}>${m}${ok ? '' : '<small>bientôt</small>'}</button>`).join('');
      $('pars').innerHTML = Object.entries(PARS).map(([kk, P]) => `<button type="button" data-p="${kk}" aria-pressed="${kk === S.p}"><i style="background-image:url(${img(kk, Math.round(S.t))})"></i><strong>${P.t}</strong></button>`).join('') + `<p class="mo-ds">${PARS[S.p].s}</p>`;
      $('vil').innerHTML = VILLES.map(([t, n]) => `<button type="button" data-v="${n}" aria-pressed="${n === S.vil}">${t}</button>`).join('');
      $('lg').innerHTML = legende(S.p, 1); $('mleg').innerHTML = legende(S.p, 1);
      const run = IX.run; $('src').innerHTML = `Run AROME du ${paris(run, { day: 'numeric', month: 'long' })} à ${pad(new Date(run).getUTCHours())} UTC (${paris(run, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris), résolution 2,5 km.<br>Données Météo-France (Licence Ouverte 2.0) · relief Terrain Tiles · fond Natural Earth.`;
      const a = TMIN(), z = TMAX(), r = $('rng'); r.min = a; r.max = z; r.step = .25;
      $('tq').innerHTML = [a, (a + z) / 2, z].map(x => `<span>${x === a ? 'maintenant' : paris(Date.parse(run) + x * 36e5, { weekday: 'short', hour: '2-digit' }).replace(' ', ' ')}</span>`).join(''); }
    const va = t => { S.t = Math.max(TMIN(), Math.min(TMAX(), t)); precharge(S.t); peins(); };
    function boucle(n) {   // lecture : avance au rythme VIT ; si l'image suivante n'est pas prête, on attend au lieu de sauter ; à la fin, petite pause puis retour à maintenant
      if (!S.play || fini) return; raf = requestAnimationFrame(boucle); const dt = Math.min(80, n - (tPrec || n)) / 1000; tPrec = n; stats.s += dt;
      if (S.t >= TMAX() - 1e-6) { finT += dt; if (finT > 1.1) { finT = 0; va(TMIN()); } return; }
      const nt = Math.min(TMAX(), S.t + dt * VIT); if (pret(Math.floor(nt)) && pret(Math.min(TMAX(), Math.floor(nt) + 1))) { S.t = nt; peins(); } precharge(S.t); }
    const lecture = on => { S.play = on; cancelAnimationFrame(raf); tPrec = 0; finT = 0; $('pi').setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z'); $('play').setAttribute('aria-label', on ? 'Pause' : 'Lecture');
      if (on) { if (S.t >= TMAX()) va(TMIN()); raf = requestAnimationFrame(boucle); } else { S.t = Math.round(S.t * 4) / 4; peins(); } };
    const clavier = e => { if (e.target.closest && e.target.closest('input:not([type=range]),textarea')) return; if (e.key === 'ArrowRight') { lecture(false); va(Math.floor(S.t) + 1); } if (e.key === 'ArrowLeft') { lecture(false); va(Math.ceil(S.t) - 1); } };
    const ro = new ResizeObserver(() => IX && rebuild());
    Promise.all([fetch(BASE + 'index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('index ' + r.status); return r.json(); }), fetch('img/modeles-fond.json').then(r => r.json())]).then(([ix, fd]) => {
      if (fini) return; IX = ix; FD = fd; VQ = '?v=' + IX.run.replace(/\D/g, ''); $('wait').hidden = true; if (!IX.cartes) IX.cartes = ['pmer', 'z500', 't850'];   // rendu d'avant la v4 (le temps que le workflow de main tourne)
      for (const k of Object.keys(PARS)) if ( IX.cartes.includes(k) || k === S.p) continue; else delete PARS[k]; if (!PARS[S.p]) S.p = Object.keys(PARS)[0];
      if (S.t == null || S.t < TMIN() || S.t > TMAX()) S.t = TMIN();   // on commence maintenant : les heures passées ne sont pas proposées
      panneau(); precharge(S.t); rebuild();
      $('rng').oninput = e => { if (S.play) lecture(false); va(+e.target.value); };
      $('pars').onclick = e => { const b = e.target.closest('button[data-p]'); if (!b) return; S.p = b.dataset.p; garde('carte', S.p); panneau(); precharge(S.t); rebuild(); };
      $('vil').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.vil = +b.dataset.v; garde('villes', S.vil); panneau(); rebuild(); };
      $('play').onclick = () => lecture(!S.play);
      $('map').addEventListener('pointermove', e => e.pointerType === 'mouse' && vise(e)); $('map').addEventListener('pointerdown', vise); $('map').addEventListener('pointerleave', quitte);
      addEventListener('keydown', clavier); ro.observe($('map'));
    }).catch(e => { console.warn('modèles', e); const w = $('wait'); w.hidden = false; w.textContent = 'Les cartes des modèles ne sont pas disponibles pour le moment.'; });
    return () => { fini = true; cancelAnimationFrame(raf); S.play = 0; S.pt = null; ro.disconnect(); removeEventListener('keydown', clavier); };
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
          <div class="mo-tps"><button type="button" class="play" data-r="play" aria-label="Lecture"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path data-r="pi" d="M5 3l10 6-10 6z" fill="#fff"/></svg></button><input class="rng" data-r="rng" type="range" min="0" step=".25" aria-label="Échéance"/></div>
          <div class="mo-tq" data-r="tq"></div></div>
        <div class="mo-vil"><span class="mo-lab">Villes</span><div class="mo-seg mo-segs" data-r="vil" role="group" aria-label="Villes affichées"></div></div>
        <div class="mo-leg pn" data-r="mleg"></div>
        <p class="mo-src" data-r="src"></p>
      </div>
      <div class="mo-map" data-r="map"><canvas data-r="toile" aria-hidden="true"></canvas><svg data-r="svg" role="img" aria-label="Carte du modèle"></svg>
        <div class="pn clk"><strong data-r="cv"></strong><span data-r="cr"></span></div>
        
        <div class="pn lg mo-lgd" data-r="lg"></div><div class="pn mo-pt" data-r="pt" hidden></div>
        <p class="mo-wait" data-r="wait">Chargement des cartes…</p></div>
    </main>`;
  };
};
