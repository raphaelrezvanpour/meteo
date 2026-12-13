// Page Cartes des modèles (#modeles) : la prévision brute d'AROME (pression au niveau de la mer + pluie, géopotentiel 500 hPa, température 850 hPa),
const imgX = () => { const i = new Image(); i.crossOrigin = 'anonymous'; return i; };   // les données peuvent venir d'un autre domaine (miroir embellie.lovable.app) : sans cela WebGL refuse les images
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
    cumul: { t: 'Cumul de précipitations', s: 'Tout ce qui tombe à partir de maintenant (l’heure de départ du curseur) : pluie, neige et grésil', depuis: 1, fonce: 1, lignes: [], gr: [[.5, '#1E4FB8'], [2, '#2F7DF0'], [5, '#2FC3E8'], [10, '#3DDC97'], [20, '#C8E04A'], [40, '#F2B23A'], [70, '#F0643C'], [100, '#D03B8C'], [150, '#9B3BD0']], log: 1, u: 'mm', tk: [.5, 2, 10, 40, 150],
      types: [['Neige', 'linear-gradient(90deg,#7A62C8,#C3ABFF,#FFFFFF)'], ['Grésil', 'linear-gradient(90deg,#C87A2E,#FFC977)']], note: 'Neige en eau fondue ; en cm au survol (1 mm ≈ 0,6 à 1,5 cm selon le froid).',
      v: x => [['Cumul total', mm(x[0] / 10)], ['pluie', mm(x[1] / 10)], ['neige', `${mm(x[2] / 10)} ≈ ${f1(Math.max(0, x[3] / 10), 0)} cm`], ['grésil', mm(x[4] / 10)]] },
    precip: { t: 'Pluie et neige', s: 'Précipitations de l’heure écoulée, par type, et isobares', fonce: 1, lignes: [['pmer', 'w', 4]], gr: PL, log: 1, u: 'mm/h', tk: [.1, 1, 4, 16, 32],
      types: [['Neige', 'linear-gradient(90deg,#8F78E0,#D4C2FF,#FFFFFF)'], ['Grésil', 'linear-gradient(90deg,#C87A2E,#FFC977)'], ['Pluie sur sol gelé', '#FF3D7F']], note: 'Pluie sur sol gelé : pluie par température à 2 m sous 0 °C, risque de verglas.',
      v: x => [['Précip. de l’heure', mm(x[0] / 10)], ['dont neige', mm(x[1] / 10)], ['grésil', mm(x[2] / 10)], ['pluie sur sol gelé', mm(x[3] / 10)]] },
    t2m: { t: 'Température', s: 'Température de l’air à 2 m, isotherme 0 °C', lignes: [['t2m', 'b', 0, '', 1]], gr: [[-20, '#3B1E73'], [-10, '#2F4FB0'], [-4, '#2D8FD0'], [0, '#7FD3E6'], [2, '#9ED9A6'], [8, '#D8D85C'], [14, '#F2B23A'], [20, '#F27A3A'], [28, '#D63A3A'], [36, '#8E1E4A'], [42, '#5A0F3A']], u: '°C', tk: [-20, -10, 0, 10, 20, 30, 40],
      v: x => [['Température 2 m', f1(x[0] / 10) + ' °C']] },
    rafales: { filets: 1, t: 'Rafales', s: 'Rafale maximale de l’heure ; les filets suivent le vent moyen à 10 m', lignes: [], gr: [[0, '#1E2E4A'], [20, '#24508F'], [40, '#2E92D2'], [60, '#3FC0A0'], [80, '#E2D15C'], [100, '#F29A43'], [120, '#E04A3A'], [150, '#A8234A'], [180, '#E040FB']], u: 'km/h', tk: [0, 40, 80, 120, 180],
      v: x => [['Rafales', Math.round(x[0]) + ' km/h'], ['Vent moyen', Math.round(x[1]) + ' km/h'], ['Venant du', `${DIR(x[2])} (${Math.round(x[2])}°)`]] },
    nuages: { t: 'Nuages', s: 'Nébulosité basse, moyenne et haute, superposées', fonce: 1, trait: 1, lignes: [], couches: [['Bas', '#EEF2F5'], ['Moyens', '#8DB4EA'], ['Hauts', '#B9A3E8']],
      v: x => [['Nuages bas', Math.round(x[0]) + ' %'], ['moyens', Math.round(x[1]) + ' %'], ['hauts', Math.round(x[2]) + ' %']] },
    neige: { t: 'Neige', s: 'Limite pluie-neige estimée, et neige qui tombe dans l’heure (blanc)', lignes: [['lpn', 'd', 500, ' m']], gr: ALT, u: 'm', tk: [0, 1000, 2000, 3000, 4000],
      note: 'Limite estimée : altitude où la température humide passe 1 °C (niveaux de pression d’AROME).', v: x => [['Limite pluie-neige', '≈ ' + m100(x[0])], ['Isotherme 0 °C', m100(x[1])], ['Neige de l’heure', mm(x[2] / 10)]] },
    orages: { t: 'Orages', s: 'Énergie disponible pour les orages (CAPE)', fonce: 1, lignes: [], gr: [[50, '#2D5A8C'], [200, '#3FC0A0'], [500, '#E2D15C'], [1000, '#F29A43'], [2000, '#E04A3A'], [3000, '#B0207A']], u: 'J/kg', tk: [50, 500, 1000, 2000, 3000],
      note: 'Au-dessus de 500 J/kg, l’air peut nourrir des orages s’il se soulève.', v: x => [['CAPE', Math.round(x[0]) + ' J/kg']] },
    pmer: { t: 'Pression', s: 'Pression au niveau de la mer, pluie de l’heure', fonce: 1, lignes: [['pmer', 'w', 4]], gr: PL, log: 1, u: 'mm/h', tk: [.1, 1, 4, 16, 32],
      v: x => [['Pression', hPa(x[0] / 10)], ['Pluie de l’heure', mm(x[1] / 10)]] },
    iso0: { t: 'Isotherme 0 °C', s: 'Altitude où la température passe 0 °C', lignes: [['iso0', 'd', 500, ' m']], gr: ALT, u: 'm', tk: [0, 1000, 2000, 3000, 4000],
      v: x => [['Isotherme 0 °C', m100(x[0])]] },
    z500: { t: 'Altitude 500 hPa', s: 'Géopotentiel 500 hPa et pression au sol', lignes: [['z500', 'd', 40, '', 0, 10], ['pmer', 'w', 4]], gr: [[500, '#2A1660'], [516, '#3A2E9C'], [528, '#2F5FC4'], [540, '#2E92D2'], [550, '#36BCC0'], [558, '#76CE96'], [566, '#E2D15C'], [574, '#F29A43'], [582, '#DE5A3C'], [594, '#9C2338']], u: 'dam', tk: [500, 520, 540, 560, 580, 594],
      v: x => [['Géopotentiel 500', f1(x[0] / 10) + ' dam'], ['Pression', hPa(x[1] / 10)]] },
    t850: { t: 'Masse d’air 850 hPa', s: 'Température vers 1 500 m et pression au sol', lignes: [['t850', 'b', 0, '', 1], ['pmer', 'w', 4]], gr: [[-24, '#4A2377'], [-16, '#2F4FB0'], [-8, '#2D8FD0'], [-2, '#63C5D8'], [2, '#8ED7A0'], [8, '#E6D35A'], [14, '#F2953E'], [20, '#DC4B37'], [26, '#9E1E3A']], u: '°C', tk: [-24, -16, -8, 0, 8, 16, 24],
      v: x => [['T 850 hPa', f1(x[0] / 10) + ' °C'], ['Pression', hPa(x[1] / 10)]] } };
  const LN = { w: 'isobares 4 hPa', d: { z500: 'isohypses 4 dam', lpn: 'limite tous les 500 m', iso0: 'courbes tous les 500 m' }, b: 'isotherme 0 °C' };
  const VILLES = [['Aucune', 0], ['Principales', 1], ['Plus', 2], ['Toutes', 3]];
  const lit = (k, d) => { try { const v = localStorage.getItem('emb-modeles-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const garde = (k, v) => { try { localStorage.setItem('emb-modeles-' + k, JSON.stringify(v)); } catch { } };
  const S = { p: lit('carte', 'precip'), t: null, v: lit('vitesse', 1), fil: lit('filets', false), leg: lit('legende', !matchMedia('(max-width: 900px)').matches), z: null, vil: null, play: 0, pt: null };   // gardé d'une visite de la page à l'autre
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
    const depuis = long => { const q = Date.parse(IX.run) + S.t0 * 36e5, hm = paris(q, { hour: '2-digit', minute: '2-digit' }).split(/\D+/); return `${long ? '' : paris(q, { weekday: 'short' }) + ' '}${hm[0]} h${hm[1] !== '00' ? ' ' + hm[1] : ''}`; };
    function legende(p, ad) { const P = PARS[p]; let o = P.depuis && S.t0 != null ? `<span class="mo-dp">Cumul depuis ${depuis()}</span>` : '';
      if (P.gr) { const f = P.log ? Math.log : x => x, a = f(P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]);
        o += (P.types ? '<span class="mo-ty">Pluie</span>' : '') + `<i class="mo-gr" style="background:${grad(p)}"></i><div class="mo-tk">${P.tk.map(t => { const q = (f(t) - a) / (b - a) * 100; return `<span style="left:${q.toFixed(1)}%;transform:translateX(-${q.toFixed(0)}%)">${String(t).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}</span>`; }).join('')}<span class="mo-u">${P.u}</span></div>`; }
      if (P.types) o += `<div class="mo-ln">${P.types.map(([t, bg]) => `<span><span class="mo-sw" style="background:${bg}"></span>${t}</span>`).join('')}</div>`;
      if (P.couches) o += `<div class="mo-ln">${P.couches.map(([t, c]) => `<span><span class="mo-sw" style="background:${c}"></span>${t}</span>`).join('')}</div>`;
      const ln = P.lignes.map(([k, t]) => [t, t === 'd' ? LN.d[k] : LN[t]]); if (P.filets || S.fil) ln.push(['f', 'filets : vent à 10 m']);
      if (ln.length) o += `<div class="mo-ln">${ln.map(l => `<span>${l[0] === 'f' ? '<b class="fl">➜</b>' : `<b class="${l[0] === 'd' ? 'dk' : l[0] === 'b' ? 'bl' : ''}"></b>`}${l[1]}</span>`).join('')}</div>`;
      if (ad && P.lignes.some(l => l[0] === 'pmer')) o += `<div class="mo-ln"><span><b class="ad" style="color:#FF8A7A">D</b>dépression</span><span><b class="ad" style="color:#8CC3FF">A</b>anticyclone</span></div>`;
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
    // ---- moteur v5 : comme la page Prévision, un vrai mouvement entre deux heures.
    // Fonds : WebGL, les images des heures a et a+1 sont advectées vers l'instant t le long du champ de mouvement (flot optique calculé dans le workflow),
    // puis mêlées ; le relief ombré est appliqué dans le même passage. Lignes : le champ lui-même (grille de 0,2°) est interpolé entre a et a+1 et les
    // isolignes sont retracées à chaque image (marching squares), étiquettes comprises ; centres A/D et flèches du vent interpolés aussi.
    const VIT = 1.6, PCU = new Map(), PCP = {}, CB = { a: null, v: null }, LP = {}, VENT = {}, VP = {}, ISO = {}, IP = {}, IMG = new Map(), TEX = new Map(), FLX = {}, DEJA = new Set();
    let VB = null, K = 1, B0 = [], BV = [], tex = '', hPt = null, raf = 0, tPrec = 0, finT = 0, GL = null, ombOk = false; const stats = root.__stats = { images: 0, s: 0, ms: 0 };
    const OMB = imgX(); OMB.src = 'img/modeles-ombrage.webp'; OMB.decode().then(() => { ombOk = true; if (GL) GL.omb = GL.tex(OMB); peins(); }).catch(() => {});
    const TMAX = () => IX.echeances[IX.echeances.length - 1];
    const TMIN = () => Math.max(IX.echeances[0], Math.min(TMAX(), Math.ceil((Date.now() - Date.parse(IX.run)) / 9e5 - .02) / 4));   // quart d'heure suivant, comme la page Prévision
    const FLC = p => p === 'pmer' ? 'precip' : p, champs = () => [...new Set(PARS[S.p].lignes.map(l => l[0]))];
    // une donnée de l'heure affichée arrive après l'image (lignes, centres A/D, flèches) : on repeint, et on replace les villes autour des nouvelles lignes
    let rafF = 0, vilF = 0; const frais = (h, vil) => { if (fini || !IX || S.p === 'cumul' || Math.abs(h - S.t) >= 2) return; vilF |= vil; if (rafF) return;
      rafF = requestAnimationFrame(() => { rafF = 0; if (vilF && !geste && VB) villes0(); vilF = 0; if (!S.play) peins(); }); };
    const chargeL = h => LP[h] || (LP[h] = fetch(`${BASE}lignes_h${pad(h)}.json${VQ}`).then(r => r.json()).then(j => { L[h] = j; frais(h, 0); return j; }).catch(e => { delete LP[h]; throw e; }));
    const chargeV = h => VP[h] || (VP[h] = fetch(`${BASE}vent_h${pad(h)}.json${VQ}`).then(r => r.ok ? r.json() : []).catch(() => []).then(j => { VENT[h] = j; frais(h, 0); return j; }));
    const chargeI = (c, h) => IP[c + h] || (IP[c + h] = fetch(`${BASE}iso_${c}_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => { const z = ISO[c + h] = new Int16Array(b); if (champs().includes(c)) frais(h, 1); return z; }).catch(e => { delete IP[c + h]; throw e; }));
    function chargeF(p) { const c = FLC(p); if (FLX[c] !== undefined || !(IX.flux && IX.flux.cartes.includes(c))) return; FLX[c] = null;   // un fichier par carte : toutes les paires d'heures
      const im = imgX(); im.src = `${BASE}flux_${c}.webp${VQ}`; im.decode().then(() => { FLX[c] = im; peins(); }).catch(() => { delete FLX[c]; }); }
    function image(p, h) { const q = p + '|' + h; let o = IMG.get(q); if (o) return o;
      const im = imgX(); im.decoding = 'async'; o = { im, ok: false, h }; IMG.set(q, o); im.src = img(p, h);
      im.decode().then(() => { o.ok = true; if (p === S.p && Math.abs(h - S.t) < 2) peins(); }).catch(() => IMG.delete(q));
      if (IMG.size > 26) [...IMG.entries()].filter(([k2]) => !k2.startsWith(S.p + '|')).concat([...IMG.entries()].filter(([k2, v]) => k2.startsWith(S.p + '|') && Math.abs(v.h - S.t) > 6)).slice(0, IMG.size - 22).forEach(([k2]) => { IMG.delete(k2); const t = TEX.get(k2); if (t && GL) { GL.g.deleteTexture(t); TEX.delete(k2); } });
      return o; }
    // cumul « depuis maintenant » : pluie, neige et grésil de chaque heure (pcum_hXX.webp, codage log), additionnés ici depuis l'heure de départ S.t0
    const LH = Math.log(401) / 255, DEC = Float32Array.from({ length: 256 }, (_, v) => (Math.exp(v * LH) - 1) / 4);
    let NXC = 0, NYC = 0, FBI = null, FBok = false;
    function chargeP(h) { if (PCU.has(h) || PCP[h]) return; const im = imgX(); PCP[h] = im; im.src = `${BASE}pcum_h${pad(h)}.webp${VQ}`;
      im.decode().then(() => { const c = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: im.naturalHeight }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, a = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { a[3 * i] = d[4 * i]; a[3 * i + 1] = d[4 * i + 1]; a[3 * i + 2] = d[4 * i + 2]; }
        NXC = c.width; NYC = c.height; PCU.set(h, a); delete PCP[h]; if (S.p === 'cumul') peins(); }).catch(() => { delete PCP[h]; }); }
    const h1 = () => Math.floor(S.t0) + 1;   // première heure (h-1, h] qui chevauche le cumul
    function base(a) {   // cumul (mm) de S.t0 à l'heure a, par type ; null si une heure manque
      if (CB.a === a && CB.v) return CB.v; const n = NXC * NYC; if (!n) return null;
      const ajoute = (v, h) => { const H = PCU.get(h), w = Math.min(1, h - S.t0); if (!H) return false; for (let i = 0; i < 3 * n; i++) v[i] += DEC[H[i]] * w; return true; };
      if (CB.v && CB.a === a - 1 && a >= h1()) { if (!ajoute(CB.v, a)) return null; CB.a = a; return CB.v; }
      const v = new Float32Array(3 * n); for (let h = h1(); h <= a; h++) if (!ajoute(v, h)) return null; CB.a = a; CB.v = v; return v; }
    const pretC = h => FBok && Array.from({ length: Math.max(0, Math.min(TMAX(), h + 1) - h1() + 1) }, (_, i) => h1() + i).every(x => PCU.has(x));
    const pret = h => S.p === 'cumul' ? pretC(h) : !!(L[h] && (!PARS[S.p].fleches || VENT[h]) && champs().every(c => ISO[c + h]) && (IMG.get(S.p + '|' + h) || {}).ok);
    function precharge(t) { const a = Math.floor(t), P = PARS[S.p]; chargeF(S.p);
      if (S.p === 'cumul') { if (!FBI) { FBI = imgX(); FBI.src = `${BASE}fond_base.webp${VQ}`; FBI.decode().then(() => { FBok = true; peins(); }).catch(() => { FBI = null; }); }
        for (let h = Math.max(h1(), a - 1); h <= TMAX(); h++) chargeP(h); for (let h = h1(); h < a; h++) chargeP(h); return; }
      for (const d of [0, 1, 2, -1, 3, 4, 5, 6, 7, 8, 9, 10]) { const h = a + d; if (h < IX.echeances[0] || h > TMAX()) continue; image(S.p, h); chargeL(h); if (P.fleches) chargeV(h); for (const c of champs()) chargeI(c, h); }
      if (DEJA.has(S.p)) return; DEJA.add(S.p);   // puis tout le reste du run, en douceur, dans le cache du navigateur
      const p = S.p, hs = IX.echeances.filter(h => h >= Math.floor(TMIN())); let i = 0;
      const f = () => { if (fini || p !== S.p) { DEJA.delete(p); return; } for (let n = 0; n < 2 && i < hs.length; n++, i++) { fetch(img(p, hs[i])).catch(() => {}); chargeL(hs[i]); for (const c of champs()) chargeI(c, hs[i]); } if (i < hs.length) setTimeout(f, 250); }; setTimeout(f, 600); }
    // --- WebGL : advection des deux images vers l'instant t (même principe que carte.js : A(q - d·u) mêlé à B(q + d·(1-u)))
    function initGL() {
      const cv = $('toile'), g = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false }); if (!g) return null;
      const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
      const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 q; uniform vec4 vb; void main(){ q = vec2(vb.x + (a.x*.5+.5)*vb.z, vb.y + (.5-a.y*.5)*vb.w); gl_Position = vec4(a, 0., 1.); }'));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, `precision highp float; varying vec2 q; uniform sampler2D A, B, F, O, C, Hh, Fb, Pal; uniform float u, avecF, oa, aOmb, mode, w; uniform vec2 fx;
        vec2 d(){ vec2 m = vec2(.5/${2 * (IX.flux || {}).nx || 216}., .5/${(IX.flux || {}).ny || 130}.); vec2 t = clamp(vec2(q.x*.5, q.y), m, vec2(.5-m.x, 1.-m.y)); return (vec2(texture2D(F,t).r, texture2D(F,t+vec2(.5,0.)).r)*255.-128.)*fx; }
        float sl(float b, float s){ float D = b <= .25 ? ((16.*b-12.)*b+4.)*b : sqrt(b); return s < .5 ? b - (1.-2.*s)*b*(1.-b) : b + (2.*s-1.)*(D-b); }
        float dl(float v){ return (exp(v*255.*${LH.toFixed(9)})-1.)/4.; }
        vec3 cumul(){ vec4 cb = texture2D(C, q); vec3 h = texture2D(Hh, q).rgb; float bt = (exp(cb.r*log(4001.))-1.)/4., hr = dl(h.r), hs = dl(h.g), hg = dl(h.b);
          float tot = bt + w*(hr+hs+hg), sn = bt*cb.g + w*hs, gr = bt*cb.b + w*hg, pl = max(tot-sn-gr, 0.), x = clamp(log(max(tot,.1)/.1)/log(2000.), 0., 1.);
          vec3 col = (texture2D(Pal, vec2(x, 1./6.)).rgb*pl + texture2D(Pal, vec2(x, .5)).rgb*sn + texture2D(Pal, vec2(x, 5./6.)).rgb*gr)/max(tot, 1e-6);
          return mix(texture2D(Fb, q).rgb, col, clamp((tot-.2)/1.2, 0., 1.)*.95); }
        void main(){ vec2 e = avecF > .5 ? d() : vec2(0.); vec3 c = mode > .5 ? cumul() : mix(texture2D(A, q - e*u).rgb, texture2D(B, q + e*(1.-u)).rgb, u);
          if (aOmb > .5) { float s = texture2D(O, q).r; c = mix(c, vec3(sl(c.r,s), sl(c.g,s), sl(c.b,s)), oa); } gl_FragColor = vec4(c, 1.); }`));
      g.linkProgram(pr); g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      const at = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0); const U = n => g.getUniformLocation(pr, n);
      ['A', 'B', 'F', 'O', 'C', 'Hh', 'Fb', 'Pal'].forEach((n, i) => g.uniform1i(U(n), i));
      const tex = src => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src);
        for (const [k2, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k2, v); return t; };
      const vide = tex(Object.assign(document.createElement('canvas'), { width: 2, height: 2 }));
      const brut = (t, w, h, fmt, data) => { g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, fmt, w, h, 0, fmt, g.UNSIGNED_BYTE, data);
        for (const [k2, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k2, v); return t; };
      // palettes du cumul (mêmes points que cartes_modeles_rendu.py), indexées en log de 0,1 à 200 mm : pluie, neige, grésil
      const rp = st => x => { if (x <= st[0][0]) return st[0][1]; for (let i = 1; i < st.length; i++) if (x <= st[i][0]) { const f = (x - st[i - 1][0]) / (st[i][0] - st[i - 1][0]); return st[i - 1][1].map((c, k) => c + f * (st[i][1][k] - c)); } return st[st.length - 1][1]; };
      const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), RA = [[[.5, '#1E4FB8'], [2, '#2F7DF0'], [5, '#2FC3E8'], [10, '#3DDC97'], [20, '#C8E04A'], [40, '#F2B23A'], [70, '#F0643C'], [100, '#D03B8C'], [150, '#9B3BD0']],
        [[.5, '#7A62C8'], [2, '#9F86F0'], [5, '#C3ABFF'], [10, '#DCCBFF'], [20, '#F2EBFF'], [40, '#FFFFFF']], [[.1, '#C87A2E'], [1, '#F0A048'], [5, '#FFC977']]].map(st => rp(st.map(([v, c]) => [v, hx(c)])));
      const pal = new Uint8Array(256 * 3 * 4); RA.forEach((f, r) => { for (let i = 0; i < 256; i++) { const c = f(.1 * Math.pow(2000, i / 255)); pal.set([...c.map(Math.round), 255], (r * 256 + i) * 4); } });
      const palT = brut(g.createTexture(), 256, 3, g.RGBA, pal), cT = g.createTexture(), hT = g.createTexture();
      return { g, U, tex, vide, brut, palT, cT, hT, omb: ombOk ? tex(OMB) : null, fl: {}, fb: null, ca: null, ha: null }; }
    function texture(p, h) { const q = p + '|' + h; let t = TEX.get(q); if (t) return t; const o = IMG.get(q); if (!o || !o.ok) return null; t = GL.tex(o.im); TEX.set(q, t);
      if (TEX.size > 8) for (const [k2, v] of TEX) { if (TEX.size <= 6) break; const hh = +k2.split('|')[1]; if (k2.split('|')[0] !== S.p || Math.abs(hh - S.t) > 2) { GL.g.deleteTexture(v); TEX.delete(k2); } }
      return t; }
    function tuileFlux(p, a) { const c = FLC(p), im = FLX[c]; if (!im) return null; const q = c + a; if (GL.fl[q]) return GL.fl[q];
      const nx = IX.flux.nx, ny = IX.flux.ny; if ((a + 1) * ny > im.naturalHeight) return null; const cv = Object.assign(document.createElement('canvas'), { width: 2 * nx, height: ny });
      cv.getContext('2d').drawImage(im, 0, -a * ny); const keys = Object.keys(GL.fl); if (keys.length > 6) { GL.g.deleteTexture(GL.fl[keys[0]]); delete GL.fl[keys[0]]; } return (GL.fl[q] = GL.tex(cv)); }
    // --- isolignes : marching squares sur la grille interpolée, segments raccordés en lignes (coordonnées de la carte vectorielle)
    let XI = null, YI = null, GI = null;
    function grilleXY() { const { pas, nlat, nlon } = IX.iso, [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0); XI = new Float32Array(nlon); YI = new Float32Array(nlat); GI = new Float32Array(nlat * nlon);
      for (let j = 0; j < nlon; j++) XI[j] = j * pas * sc; for (let i = 0; i < nlat; i++) YI[i] = (my(la1) - my(la1 - i * pas)) * sc; }
    function isolignes(Z, v) { const { nlat: ny, nlon: nx } = IX.iso, P = new Map(), out = [];
      const pt = (e) => { const r = e >> 1, hz = !(e & 1), i = Math.floor(r / nx), j = r % nx; if (hz) { const a = Z[i * nx + j], b = Z[i * nx + j + 1], f = (v - a) / (b - a); return [XI[j] + f * (XI[j + 1] - XI[j]), YI[i]]; }
        const a = Z[i * nx + j], b = Z[(i + 1) * nx + j], f = (v - a) / (b - a); return [XI[j], YI[i] + f * (YI[i + 1] - YI[i])]; };
      const lie = (e1, e2) => { (P.get(e1) || P.set(e1, []).get(e1)).push(e2); (P.get(e2) || P.set(e2, []).get(e2)).push(e1); };
      for (let i = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++) {
        const a = Z[i * nx + j], b = Z[i * nx + j + 1], c = Z[(i + 1) * nx + j + 1], d = Z[(i + 1) * nx + j], k = (a > v) | (b > v) << 1 | (c > v) << 2 | (d > v) << 3; if (k === 0 || k === 15) continue;
        const N = (i * nx + j) * 2, E = (i * nx + j + 1) * 2 + 1, Sd = ((i + 1) * nx + j) * 2, O = (i * nx + j) * 2 + 1;   // bords haut, droit, bas, gauche de la maille
        switch (k) { case 1: case 14: lie(O, N); break; case 2: case 13: lie(N, E); break; case 3: case 12: lie(O, E); break; case 4: case 11: lie(E, Sd); break;
          case 6: case 9: lie(N, Sd); break; case 7: case 8: lie(O, Sd); break;
          case 5: case 10: { const m = (a + b + c + d) / 4 > v; if ((k === 5) === m) { lie(O, Sd); lie(N, E); } else { lie(O, N); lie(E, Sd); } break; } } }
      const vu = new Set();
      for (const [e0, l] of P) { if (vu.has(e0) || l.length !== 1) continue; const ch = [e0]; vu.add(e0); let c = l[0], pr = e0; while (c !== undefined && !vu.has(c)) { ch.push(c); vu.add(c); const n = P.get(c).find(x => x !== pr && !vu.has(x)); pr = c; c = n; } out.push([ch.map(pt), 0]); }
      for (const [e0] of P) { if (vu.has(e0)) continue; const ch = [e0]; vu.add(e0); let pr = e0, c = P.get(e0)[0]; while (c !== undefined && !vu.has(c)) { ch.push(c); vu.add(c); const n = P.get(c).find(x => x !== pr && !vu.has(x)); pr = c; c = n; } ch.push(e0); out.push([ch.map(pt), 1]); }
      return out; }
    function champT(c, a, b, u) { const A = ISO[c + a], Bb = ISO[c + b] || A; if (!A) return null; const f = IX.iso.champs[c][0], o = IX.iso.champs[c][1];
      for (let i = 0; i < GI.length; i++) GI[i] = (A[i] * (1 - u) + Bb[i] * u) / f + o; return GI; }
    function traitsT(t) {   // toutes les lignes de la carte à l'instant t : [[polyligne, fermée, valeur, spec]]
      const a = Math.floor(t + 1e-6), b = Math.min(TMAX(), a + 1), u = b > a ? t - a : 0, out = [];
      for (const sp of PARS[S.p].lignes) { const [c, , pas, , seul0] = sp, Z = champT(c, a, b, u); if (!Z) continue; let mn = Infinity, mx = -Infinity; for (const x of Z) { if (x < mn) mn = x; if (x > mx) mx = x; }
        const nv = seul0 ? [0] : (() => { const r = []; for (let v = Math.ceil(mn / pas) * pas; v <= mx; v += pas) if (!(sp[3] && v <= 0)) r.push(v); return r; })();
        for (const v of nv) for (const [pl, f] of isolignes(Z, v + 1e-4)) out.push([pl, f, v, sp]); }
      return out; }
    // --- vue, fond vectoriel, villes
    const pth = c => { let s = 'M'; for (let i = 0; i < c.length; i += 2) s += (i ? 'L' : '') + c[i] + ' ' + c[i + 1]; return s; };
    const ns = { 'vector-effect': 'non-scaling-stroke' }, libre = (B, x0, y0, x1, y1) => !B.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]);
    const ecran = (x, y) => [(x - VB[0]) / K, (y - VB[1]) / K];   // carte vectorielle -> pixels CSS de la carte
    const dansEcran = (x, y, m, W, H) => x > m && x < W - m && y > m && y < H - m;
    // ---- zoom (molette, pincement, boutons) et déplacement (glisser) : S.z = { s : grossissement (1 = vue d'ensemble), cx, cy : centre, en unités de la carte }
    let VB0 = null, geste = 0, finG = 0, rafV = 0;
    function cadre() { const [x0, y0, w0, h0] = VB0, s = S.z.s, w = w0 / s, h = h0 / s;   // borné au domaine AROME (si la vue est plus grande que le domaine, on la centre)
      const cl = (c, d, D) => d >= D ? D / 2 : Math.max(d / 2, Math.min(D - d / 2, c)); S.z.cx = cl(S.z.cx, w, IX.W); S.z.cy = cl(S.z.cy, h, IX.H); VB = [S.z.cx - w / 2, S.z.cy - h / 2, w, h]; K = w / $('map').clientWidth;
      for (const sv of [$('svg'), $('haut')]) sv.setAttribute('viewBox', VB.join(' ')); }
    const redessine = () => { if (rafV) return; rafV = requestAnimationFrame(() => { rafV = 0; cadre(); tex = ''; if (!S.play) peins(); }); };
    const zoome = (f, x, y) => { const m = $('map'), W = m.clientWidth, H = m.clientHeight; if (x == null) { x = W / 2; y = H / 2; } const ax = VB[0] + x * K, ay = VB[1] + y * K, s = Math.max(1, Math.min(8, S.z.s * f)), k2 = VB0[2] / s / W;
      S.z.s = s; S.z.cx = ax - x * k2 + VB0[2] / s / 2; S.z.cy = ay - y * k2 + VB0[3] / s / 2; bouge(); };
    const bouge = () => { geste = 1; clearTimeout(finG); finG = setTimeout(() => { geste = 0; villes0(); tex = ''; peins(); }, 220); $('zm').disabled = S.z.s <= 1; $('zp').disabled = S.z.s >= 8; redessine(); };
    function rebuild() {
      const svg = $('svg'), hs = $('haut'), m = $('map'); if (!IX || !m.clientWidth) return;
      VB0 = vue(); if (!S.z) S.z = { s: 1, cx: VB0[0] + VB0[2] / 2, cy: VB0[1] + VB0[3] / 2 }; cadre(); const P = PARS[S.p], fonce = !!P.fonce;
      for (const s of [svg, hs]) { s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); s.textContent = ''; } tex = ''; hPt = null;
      const dpr = Math.min(2, devicePixelRatio || 1); for (const c of [$('toile'), $('traits'), $('filets')]) { c.width = Math.round(m.clientWidth * dpr); c.height = Math.round(m.clientHeight * dpr); }
      if (GL) GL.g.viewport(0, 0, $('toile').width, $('toile').height);
      // fond vectoriel ; sur les nuages (fond clair), traits sombres fins avec un léger halo, au-dessus des nuages comme sur la page Prévision
      const g = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, P.trait ? hs : svg), geo = fonce && !P.trait ? 'rgba(198,216,228,.55)' : 'rgba(12,21,34,.6)';
      const trait = (c, st, w, da) => { if (P.trait) el('path', { d: pth(c), stroke: 'rgba(255,255,255,.55)', 'stroke-width': w + 1.6, ...ns }, g); el('path', { d: pth(c), stroke: st, 'stroke-width': w, ...(da ? { 'stroke-dasharray': da } : {}), ...ns }, g); };
      for (const c of FD.dep || []) trait(c, P.trait ? 'rgba(12,21,34,.42)' : fonce ? 'rgba(198,216,228,.2)' : 'rgba(12,21,34,.2)', .6);
      for (const c of FD.cotes) trait(c, geo, .9); for (const c of FD.lacs) trait(c, geo, .7);
      for (const c of FD.frontieres) trait(c, P.trait ? 'rgba(12,21,34,.7)' : fonce ? 'rgba(198,216,228,.7)' : 'rgba(12,21,34,.65)', 1, '4 3');
      B0 = []; { const r0 = m.getBoundingClientRect(); for (const o of m.querySelectorAll('.pn,.tools,.mo-lgb')) { if (o === $('pt') || o.hidden || !o.offsetWidth) continue; const r = o.getBoundingClientRect(); B0.push([r.left - r0.left - 4, r.top - r0.top - 4, r.right - r0.left + 4, r.bottom - r0.top + 4]); } }
      villes0(); peins(); }
    let gV0 = null; const villes0 = () => { if (gV0) gV0.remove(); gV0 = villes(); };
    // villes (selon le réglage) : fixes pendant la lecture, au-dessus de tout ; le nom évite les encarts et, si possible, les lignes de l'instant affiché
    function villes() {
      const P = PARS[S.p], fonce = !!P.fonce && !P.trait, M = mob(), m = $('map'), W = m.clientWidth, H = m.clientHeight, fv = M ? 9 : 11.5, rp = M ? 1.6 : 2.6, B = B0.slice(), gV = el('g', {}, $('haut')); BV = []; if (!S.vil) return gV;
      const seg = []; for (const [pl] of traitsT(S.t)) for (let i = 1; i < pl.length; i++) seg.push([...ecran(...pl[i - 1]), ...ecran(...pl[i])]);
      for (const [nom, X, Y, r] of FD.villes || []) { const [x, y] = ecran(X, Y); if (r > S.vil || !dansEcran(x, y, 6, W, H) || !libre(B, x - rp, y - rp, x + rp, y + rp)) continue;
        const w = nom.length * fv * .56, hh = fv * 1.1, e = 4 + rp, cand = [[x + e, y - hh / 2, 'start'], [x - e - w, y - hh / 2, 'end'], [x - w / 2, y - e - hh, 'middle'], [x - w / 2, y + e, 'middle']]
          .filter(([cx, cy]) => libre(B, cx - 2, cy, cx + w + 2, cy + hh) && dansEcran(cx, cy, 2, W, H) && dansEcran(cx + w, cy + hh, 2, W, H));
        const c = cand.find(([cx, cy]) => { const b = [cx - 2, cy, cx + w + 2, cy + hh]; return !seg.some(s => coupe(b, ...s)); }) || cand[0];
        B.push([x - rp - 1, y - rp - 1, x + rp + 1, y + rp + 1]); BV.push(B[B.length - 1]);
        el('circle', { cx: X, cy: Y, r: rp * K, fill: fonce ? '#fff' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.9)' : 'rgba(255,255,255,.85)', 'stroke-width': (M ? 1 : 1.4) * K }, gV);
        if (c) { B.push([c[0] - 2, c[1], c[0] + w + 2, c[1] + hh]); BV.push(B[B.length - 1]); const tx = c[2] === 'start' ? c[0] : c[2] === 'end' ? c[0] + w : c[0] + w / 2;
          el('text', { class: 'mo-t', x: VB[0] + tx * K, y: VB[1] + (c[1] + hh * .78) * K, 'text-anchor': c[2], 'font-size': fv * K, 'font-weight': 500, fill: fonce ? '#E9F0F4' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.85)' : 'rgba(255,255,255,.75)', 'stroke-width': (M ? 2.4 : 3) * K }, gV).textContent = nom; } } return gV; }
    // --- une image : fond advecté (WebGL), puis lignes, étiquettes, centres et flèches sur le canevas du dessus
    const proche = (h, ok) => { for (let d = 0; d <= 8; d++) for (const x of [h - d, h + d]) if (ok(x)) return x; return null; };
    function fondCumul(t, a) {
      const g = GL.g, v = base(a), hb = Math.min(TMAX(), a + 1), H = PCU.get(hb); if (!v || !FBok) return; const n = NXC * NYC;
      if (GL.ca !== a) { const e = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const r = v[3 * i], sn = v[3 * i + 1], gr = v[3 * i + 2], tt = r + sn + gr;   // total en log, parts de neige et de grésil
          e[4 * i] = Math.round(255 * Math.log1p(4 * tt) / Math.log(4001)); e[4 * i + 1] = tt > 0 ? Math.round(255 * sn / tt) : 0; e[4 * i + 2] = tt > 0 ? Math.round(255 * gr / tt) : 0; e[4 * i + 3] = 255; }
        GL.brut(GL.cT, NXC, NYC, g.RGBA, e); GL.ca = a; }
      if (GL.ha !== hb) { GL.brut(GL.hT, NXC, NYC, g.RGB, H || new Uint8Array(n * 3)); GL.ha = hb; }
      if (!GL.fb) GL.fb = GL.tex(FBI);
      [GL.vide, GL.vide, GL.vide, GL.omb || GL.vide, GL.cT, GL.hT, GL.fb, GL.palT].forEach((tx, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tx); });
      g.uniform4f(GL.U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(GL.U('mode'), 1); g.uniform1f(GL.U('w'), hb > a ? Math.max(0, t - Math.max(a, S.t0)) : 0);
      g.uniform1f(GL.U('avecF'), 0); g.uniform1f(GL.U('aOmb'), GL.omb ? 1 : 0); g.uniform1f(GL.U('oa'), 1); g.drawArrays(g.TRIANGLES, 0, 3); }
    function fond(a, b, u) {
      if (S.p === 'cumul' && GL) return fondCumul(S.t, a);
      if (GL) GL.g.uniform1f(GL.U('mode'), 0);
      const ok = h => (IMG.get(S.p + '|' + h) || {}).ok, ha = ok(a) ? a : proche(a, ok); if (ha == null) return;
      const P = PARS[S.p], hb = ha === a && u > .002 && ok(b) ? b : ha, uu = hb === ha ? 0 : u;
      if (!GL) { const c = $('toile').getContext('2d'); if (!c) return; const tr = im => { const sx = im.naturalWidth / IX.W, sy = im.naturalHeight / IX.H; c.drawImage(im, VB[0] * sx, VB[1] * sy, VB[2] * sx, VB[3] * sy, 0, 0, c.canvas.width, c.canvas.height); };
        c.globalAlpha = 1; tr(IMG.get(S.p + '|' + ha).im); if (uu) { c.globalAlpha = uu; tr(IMG.get(S.p + '|' + hb).im); } if (ombOk) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = P.fonce ? 1 : .9; tr(OMB); c.globalCompositeOperation = 'source-over'; } c.globalAlpha = 1; return; }
      const g = GL.g, ta = texture(S.p, ha), tb = texture(S.p, hb) || ta, tf = uu && P.flux !== 0 ? tuileFlux(S.p, ha) : null; if (!ta) return;
      [ta, tb, tf || GL.vide, GL.omb || GL.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      g.uniform4f(GL.U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(GL.U('u'), uu); g.uniform1f(GL.U('avecF'), tf ? 1 : 0);
      g.uniform2f(GL.U('fx'), 1 / IX.image[0], 1 / IX.image[1]); g.uniform1f(GL.U('aOmb'), GL.omb ? 1 : 0); g.uniform1f(GL.U('oa'), P.fonce ? 1 : .9); g.drawArrays(g.TRIANGLES, 0, 3); }
    function traits(t, a, b, u) {
      const cv = $('traits'), c = cv.getContext('2d'), dpr = cv.width / Math.max(1, $('map').clientWidth), W = cv.width / dpr, H = cv.height / dpr, P = PARS[S.p], M = mob(), fs = M ? 11 : 12, B = B0.concat(BV);
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.lineJoin = c.lineCap = 'round';
      // centres A/D : appariés d'une heure à l'autre (même type, à moins de 150 px de carte), position et valeur interpolées ; les autres apparaissent ou s'effacent
      const CA = (L[a] || {}).centres || [], CB = (u > .002 && L[b] || {}).centres || [], cent = [];
      if (P.lignes.some(l => l[0] === 'pmer')) { const pris = new Set();
        for (const x of CA) { let m = null, dm = 150; CB.forEach((y, i) => { const d = Math.hypot(x[1] - y[1], x[2] - y[2]); if (y[0] === x[0] && !pris.has(i) && d < dm) { dm = d; m = i; } });
          if (m != null) { pris.add(m); const y = CB[m]; cent.push([x[0], x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u, Math.round(x[3] + (y[3] - x[3]) * u), 1]); } else cent.push([...x, 1 - u]); }
        CB.forEach((y, i) => { if (!pris.has(i)) cent.push([...y, u]); }); }
      for (const [, X, Y] of cent) { const [x, y] = ecran(X, Y); B.push([x - 16, y - 22, x + 18, y + 20]); }
      const T = [];
      const lisse = (S2, ferme) => { if (VB0[2] / VB[2] < 1.4 || S2.length < 3) return S2; let L2 = S2; for (let it = 0; it < 2; it++) { const o = ferme ? [] : [L2[0]]; for (let i = 0; i < L2.length - 1; i++) { const [a, b] = [L2[i], L2[i + 1]]; o.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]); } if (!ferme) o.push(L2[L2.length - 1]); else o.push(o[0]); L2 = o; } return L2; };   // zoomé : lignes adoucies (Chaikin), la grille de 0,2° ne fait plus d'escaliers
      for (const [pl, ferme, v, sp] of traitsT(t)) { const [, ton, , suf, , dv] = sp, dk = ton === 'd', bl = ton === 'b', S2 = lisse(pl.map(p => ecran(p[0], p[1])), ferme);
        c.beginPath(); S2.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.setLineDash(bl ? [6, 4] : []); c.lineWidth = bl ? 2 : dk ? 1.1 : (P.lignes.length > 1 ? 1.15 : 1.25);
        c.strokeStyle = dk ? 'rgba(12,21,34,.62)' : bl ? '#1F3F9E' : 'rgba(255,255,255,.92)'; c.stroke();
        let ls = 0; const cum = [0]; for (let i = 1; i < S2.length; i++) { ls += Math.hypot(S2[i][0] - S2[i - 1][0], S2[i][1] - S2[i - 1][1]); cum.push(ls); } if (ls < 110) continue;
        const voulu = ferme ? 2 : ls > 700 ? 3 : ls > 380 ? 2 : 1, txt = bl ? '0 °C' : suf ? Math.round(v).toLocaleString('fr-FR') + suf : String(Math.round(v / (dv || 1))), r = (txt.length * fs * .6 + 6) / 2, pris = [];
        const ordre = [...(ferme ? [.25, .75, .5, 0, .15, .35, .65, .85] : voulu === 3 ? [.2, .5, .8] : voulu === 2 ? [.3, .7] : [.5]), ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)];
        for (const o of ordre) { if (pris.length >= voulu) break; if (pris.some(w => Math.abs(w - o) * ls < 160)) continue;
          const s = o * ls; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), x = S2[i - 1][0] + f * (S2[i][0] - S2[i - 1][0]), y = S2[i - 1][1] + f * (S2[i][1] - S2[i - 1][1]);
          let an = Math.atan2(S2[i][1] - S2[i - 1][1], S2[i][0] - S2[i - 1][0]); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI;
          if (!dansEcran(x, y, 20, W, H) || !libre(B, x - r, y - r * .55, x + r, y + r * .55)) continue; B.push([x - r, y - r * .55, x + r, y + r * .55]); pris.push(o); T.push([txt, x, y, an, dk, bl]); } }
      c.setLineDash([]);
      if (P.fleches && VENT[a]) { const Va = VENT[a], Vb = u > .002 && VENT[b] ? VENT[b] : Va, pas = 40.5 / K, n = Math.max(1, Math.ceil(30 / pas));   // une flèche sur n selon la place ; direction et force interpolées
        for (let i = 0; i < Va.length; i++) { const [X, Y, aa, va, rr, cc] = Va[i]; if (cc % n || rr % n) continue; const [x, y] = ecran(X, Y); if (!dansEcran(x, y, 6, W, H)) continue;
          const vb = Vb[i] && Vb[i][4] === rr && Vb[i][5] === cc ? Vb[i] : Va[i], ra = aa * Math.PI / 180, rb = vb[2] * Math.PI / 180, dx = Math.cos(ra) * va * (1 - u) + Math.cos(rb) * vb[3] * u, dy = Math.sin(ra) * va * (1 - u) + Math.sin(rb) * vb[3] * u;
          const sp = Math.hypot(dx, dy), l = 7 + Math.min(sp, 90) / 90 * 9; c.save(); c.translate(x, y); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.moveTo(l - 5, -4); c.lineTo(l, 0); c.lineTo(l - 5, 4);
          c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#0C1522'; c.lineWidth = 1.5; c.stroke(); c.restore(); } }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const [txt, x, y, an, dk, bl] of T) { c.save(); c.translate(x, y); c.rotate(an); c.font = `600 ${fs}px Geist, system-ui, sans-serif`; c.lineWidth = 3.2; c.strokeStyle = dk || bl ? 'rgba(255,255,255,.75)' : 'rgba(4,18,27,.85)'; c.fillStyle = dk ? '#0C1522' : bl ? '#1F3F9E' : '#fff'; c.strokeText(txt, 0, 0); c.fillText(txt, 0, 0); c.restore(); }
      for (const [ty, X, Y, v, al] of cent) { const [x, y] = ecran(X, Y); c.globalAlpha = al; c.font = '700 24px Geist, system-ui, sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(4,18,27,.8)'; c.fillStyle = ty === 'D' ? '#FF8A7A' : '#8CC3FF'; c.strokeText(ty, x, y - 8); c.fillText(ty, x, y - 8);
        c.font = '600 11.5px Geist, system-ui, sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(4,18,27,.85)'; c.fillStyle = '#fff'; c.strokeText(v, x, y + 9); c.fillText(v, x, y + 9); c.globalAlpha = 1; } }
    function peins() {
      if (!IX || !VB || fini) return; const t0 = performance.now(), t = S.t, a = Math.floor(t + 1e-6), b = Math.min(TMAX(), a + 1), u = b > a ? t - a : 0;
      fond(a, b, u); traits(t, a, b, u); stats.images++; stats.ms += performance.now() - t0;
      const ms = Date.parse(IX.run) + Math.round(t * 4) * 9e5, q = Math.round(t * 4) / 4, cle = S.p + q;
      if (cle !== tex) { tex = cle; const hm = paris(ms, { hour: '2-digit', minute: '2-digit' }).split(/\D+/), hh = `${hm[0]} h${hm[1] !== '00' ? ' ' + hm[1] : ''}`, e = Math.floor(q);
        $('cv').textContent = `${paris(ms, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hh}`; $('cr').textContent = `AROME +${e} h · heure de Paris`;
        const w = $('wait'), J = L[a]; if (J && (J.manque || []).includes(S.p)) { w.hidden = false; w.textContent = `Pas de donnée à +${a} h pour cette carte : elle commence à +1 h.`; } else w.hidden = true; }
      const r = $('rng'); if (document.activeElement !== r || S.play) r.value = t; r.style.setProperty('--p', ((t - TMIN()) / Math.max(.25, TMAX() - TMIN()) * 100) + '%'); if (filOn()) FIL.majChamp();
      if (S.pt && hPt !== Math.round(t * 4)) point(); }
    // lecture au point : valeurs de la carte affichée sous le curseur ou le doigt (grille de 0,25°), à l'heure la plus proche ; suit l'échéance
    const valeurs = h => { const q = S.p + h; return VAL[q] || (VAL[q] = fetch(`${BASE}val_${S.p}_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(e => { delete VAL[q]; throw e; })); };
    const valT = async tt => { const a = Math.floor(tt + 1e-6), u = tt - a, A = a >= 1 ? await valeurs(a) : null, B = u > .001 ? await valeurs(a + 1) : A;   // valeurs interpolées à l'instant tt (0 avant +1 h pour le cumul)
      const n = (A || B).length, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (A ? A[i] : 0) * (1 - u) + (B ? B[i] : 0) * u; return o; };
    async function point() {
      const pt = S.pt, h = Math.round(S.t * 4), p0 = S.p, t = S.t; hPt = h; let V;
      try { if (S.p === 'cumul') { const [x, y] = await Promise.all([valT(t), valT(S.t0)]); V = x.map((v, i) => Math.max(0, v - y[i])); } else V = await valeurs(Math.round(t)); } catch { return; }
      if (fini || pt !== S.pt || h !== Math.round(S.t * 4) || p0 !== S.p) return;
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), { pas, nlat, nlon } = IX.valeurs, b = $('pt');
      const lon = lo0 + pt.x / sc, lat = Math.atan(Math.sinh((my(la1) - pt.y / sc) * Math.PI / 180)) * 180 / Math.PI, fj = (la1 - lat) / pas, fi = (lon - lo0) / pas;
      if (fj < 0 || fi < 0 || fj > nlat - 1 || fi > nlon - 1) { b.hidden = true; return; }
      const j = Math.min(nlat - 2, Math.floor(fj)), i = Math.min(nlon - 2, Math.floor(fi)), u = fj - j, w = fi - i;
      const v = c => { const o = c * nlat * nlon, q = (jj, ii) => V[o + jj * nlon + ii]; return (q(j, i) * (1 - u) + q(j + 1, i) * u) * (1 - w) + (q(j, i + 1) * (1 - u) + q(j + 1, i + 1) * u) * w; };
      const Lg = PARS[S.p].v(Array.from({ length: Math.round(V.length / (nlat * nlon)) }, (_, c) => v(c))); if (PARS[S.p].depuis) Lg[0][0] = `Cumul depuis ${depuis(1)}`;
      b.hidden = false; b.innerHTML = Lg.map(([n, t], i) => `<div${i ? '' : ' class="on"'}><span>${n}</span><b>${t}</b></div>`).join('');
      const svg = $('haut'), Mx = svg.getScreenCTM(), s = svg.createSVGPoint(); s.x = pt.x; s.y = pt.y; const e = s.matrixTransform(Mx), m = $('map').getBoundingClientRect();   // position recalculée depuis la carte : juste même après un défilement
      let X = e.x - m.left + 14, Y = e.y - m.top + 14; if (X + 190 > m.width) X -= 204; if (Y + 90 > m.height) Y -= 104; b.style.left = X + 'px'; b.style.top = Y + 'px';
      let c = svg.querySelector('.mo-vise'); if (!c) c = el('circle', { class: 'mo-vise', fill: 'none', stroke: '#fff', 'vector-effect': 'non-scaling-stroke', 'stroke-width': 2 }, svg);
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('r', 5 / Mx.a); }
    const vise = e => { const svg = $('haut'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); S.pt = { x: q.x, y: q.y }; point(); };
    const quitte = e => { if (e.pointerType !== 'mouse') return; S.pt = null; $('pt').hidden = true; const c = $('haut').querySelector('.mo-vise'); if (c) c.remove(); };
    function panneau() {
      $('mods').innerHTML = MODS.map(([m, ok]) => `<button type="button" aria-pressed="${m === 'AROME'}" ${ok ? '' : 'disabled title="bientôt"'}>${m}</button>`).join('');
      $('pars').innerHTML = Object.entries(PARS).map(([kk, P]) => `<button type="button" data-p="${kk}" aria-pressed="${kk === S.p}"><i style="background-image:url(${img(kk === 'cumul' ? 'precip' : kk, Math.round(S.t))})"></i><strong>${P.t}</strong></button>`).join('') + `<p class="mo-ds">${PARS[S.p].s}</p>`;
      $('fil').checked = filOn(); $('fil').disabled = !!PARS[S.p].filets; $('lgb').setAttribute('aria-expanded', S.leg); $('lgb').textContent = S.leg ? 'Fermer' : 'Légende'; $('lg').hidden = !S.leg;
      root.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === S.v));
      $('vil').innerHTML = VILLES.map(([t, n]) => `<button type="button" data-vil="${n}" aria-pressed="${n === S.vil}">${t}</button>`).join('');
      $('lg').innerHTML = legende(S.p, 1);
      const run = IX.run; $('src').innerHTML = `Run AROME du ${paris(run, { day: 'numeric', month: 'long' })} à ${pad(new Date(run).getUTCHours())} UTC (${paris(run, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris), résolution 2,5 km.<br>Données Météo-France (Licence Ouverte 2.0) · relief Terrain Tiles · fond Natural Earth.`;
      const a = TMIN(), z = TMAX(), r = $('rng'); r.min = a; r.max = z; r.step = .25; }
    const va = t => { S.t = Math.max(TMIN(), Math.min(TMAX(), t)); precharge(S.t); peins(); };
    function boucle(n) {   // lecture : avance au rythme VIT ; si l'image suivante n'est pas prête, on attend au lieu de sauter ; à la fin, petite pause puis retour à maintenant
      if (!S.play || fini) return; raf = requestAnimationFrame(boucle); const dt = Math.min(80, n - (tPrec || n)) / 1000; tPrec = n; stats.s += dt;
      if (S.t >= TMAX() - 1e-6) { finT += dt; if (finT > 1.1) { finT = 0; va(TMIN()); } return; }
      const nt = Math.min(TMAX(), S.t + dt * VIT * S.v); if (pret(Math.floor(nt)) && pret(Math.min(TMAX(), Math.floor(nt) + 1))) { S.t = nt; peins(); } precharge(S.t); }
    const lecture = on => { S.play = on; cancelAnimationFrame(raf); tPrec = 0; finT = 0; $('pi').setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z'); $('play').setAttribute('aria-label', on ? 'Pause' : 'Lecture');
      if (on) { if (S.t >= TMAX()) va(TMIN()); raf = requestAnimationFrame(boucle); } else { S.t = Math.round(S.t * 4) / 4; peins(); } };
    // ---- filets de vent animés, comme la carte Prévision (carte.js) : mêmes particules (une pour 560 px²), même pas, même traînée ;
    // vent à 10 m de la grille 0,2° (iso_u10, iso_v10), interpolé entre deux heures ; arrêtés pendant un geste
    const filOn = () => !!(PARS[S.p] && (PARS[S.p].filets || S.fil));
    const FIL = { pts: [], U: null, V: null, cle: '', id: 0, sale: false,
      majChamp() { if (!IX || !filOn()) return; const t = S.t, a = Math.floor(t + 1e-6), b = Math.min(TMAX(), a + 1), u = b > a ? t - a : 0, k = Math.round(t * 12) / 12;
        for (const c of ['u10', 'v10']) for (const h of [a, b]) chargeI(c, h); const Ua = ISO['u10' + a], Va = ISO['v10' + a], Ub = ISO['u10' + b] || Ua, Vb = ISO['v10' + b] || Va; if (!Ua || !Va) return; if (this.cle === k && this.U) return;
        const n = Ua.length; if (!this.U || this.U.length !== n) { this.U = new Float32Array(n); this.V = new Float32Array(n); } for (let i = 0; i < n; i++) { this.U[i] = (Ua[i] * (1 - u) + Ub[i] * u) * .36; this.V[i] = (Va[i] * (1 - u) + Vb[i] * u) * .36; } this.cle = k; },   // km/h
      boucle() { this.id = requestAnimationFrame(() => this.boucle()); const c = $('filets'), m = $('map'), W = m.clientWidth, H = m.clientHeight, r = c.width / Math.max(1, W), g = c.getContext('2d');
        if (!filOn() || geste || calme || !this.U || !VB) { if (this.sale) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); this.sale = false; } if (filOn() && !this.U) this.majChamp(); return; }
        this.sale = true; stats.fil = (stats.fil || 0) + 1; g.setTransform(r, 0, 0, r, 0, 0); const n = Math.round(W * H / 560); if (this.pts.length !== n) this.pts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, n: Math.random() * 70 }));
        g.globalCompositeOperation = 'destination-in'; g.fillStyle = 'rgba(0,0,0,.93)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.strokeStyle = PARS[S.p].fonce ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.78)'; g.lineWidth = 1.2; g.beginPath();
        const { pas, nlat, nlon } = IX.iso, [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), Y1 = my(la1);
        for (const p of this.pts) { const lon = lo0 + (VB[0] + p.x * K) / sc, lat = Math.atan(Math.sinh((Y1 - (VB[1] + p.y * K) / sc) * Math.PI / 180)) * 180 / Math.PI, j = Math.max(0, Math.min(nlon - 1, Math.round((lon - lo0) / pas))), i = Math.max(0, Math.min(nlat - 1, Math.round((la1 - lat) / pas))), q = i * nlon + j;
          const uu = this.U[q], vv = this.V[q], f = .35 / (Math.hypot(uu, vv) + 1) + .034, nx = p.x + uu * f, ny = p.y - vv * f; g.moveTo(p.x, p.y); g.lineTo(nx, ny); p.x = nx; p.y = ny;
          if (++p.n > 80 || nx < 0 || ny < 0 || nx > W || ny > H) { p.x = Math.random() * W; p.y = Math.random() * H; p.n = Math.random() * 40; } }
        g.stroke(); } };
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ---- gestes sur la carte : glisser = déplacer ; deux doigts = zoomer ; molette = zoomer autour du pointeur ; appui sans bouger = lire la valeur
    const PT = new Map(); let g0 = null;
    const pdown = e => { if (e.target.closest('button,input,.lec,.pn')) return; PT.set(e.pointerId, [e.clientX, e.clientY]); $('map').setPointerCapture(e.pointerId);
      const L2 = [...PT.values()]; g0 = { z: { ...S.z }, vb: VB.slice(), pts: L2.map(p => p.slice()), d: L2.length > 1 ? Math.hypot(L2[0][0] - L2[1][0], L2[0][1] - L2[1][1]) : 0, bouge: false, x: e.clientX, y: e.clientY }; };
    const pmove = e => { if (!PT.has(e.pointerId)) { if (e.pointerType === 'mouse' && !PT.size) vise(e); return; } PT.set(e.pointerId, [e.clientX, e.clientY]); const L2 = [...PT.values()], r0 = $('map').getBoundingClientRect();
      if (!g0.bouge && Math.hypot(e.clientX - g0.x, e.clientY - g0.y) < 5 && L2.length === 1) return; g0.bouge = true; $('pt').hidden = true;
      if (L2.length >= 2 && g0.d) { const d = Math.hypot(L2[0][0] - L2[1][0], L2[0][1] - L2[1][1]), mx = (L2[0][0] + L2[1][0]) / 2 - r0.left, my2 = (L2[0][1] + L2[1][1]) / 2 - r0.top, s = Math.max(1, Math.min(8, g0.z.s * d / g0.d)), kk = VB0[2] / s / r0.width;
        const ax = g0.vb[0] + ((g0.pts[0][0] + g0.pts[1][0]) / 2 - r0.left) * (g0.vb[2] / r0.width), ay = g0.vb[1] + ((g0.pts[0][1] + g0.pts[1][1]) / 2 - r0.top) * (g0.vb[2] / r0.width);
        S.z = { s, cx: ax - mx * kk + VB0[2] / s / 2, cy: ay - my2 * kk + VB0[3] / s / 2 }; }
      else { const k0 = g0.vb[2] / r0.width; S.z = { s: g0.z.s, cx: g0.z.cx - (e.clientX - g0.pts[0][0]) * k0, cy: g0.z.cy - (e.clientY - g0.pts[0][1]) * k0 }; } bouge(); };
    const pup = e => { if (!PT.delete(e.pointerId)) return; if (g0 && !g0.bouge && !PT.size) vise(e); if (PT.size) { const L2 = [...PT.values()]; g0 = { z: { ...S.z }, vb: VB.slice(), pts: L2.map(p => p.slice()), d: 0, bouge: true, x: L2[0][0], y: L2[0][1] }; } else g0 = null; };
    const roue = e => { if (e.target.closest('.lec,.pn,button')) return; e.preventDefault(); const r0 = $('map').getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1; zoome(Math.exp(-Math.max(-.6, Math.min(.6, e.deltaY * k / (e.ctrlKey ? 100 : 250)))), e.clientX - r0.left, e.clientY - r0.top); };
    const clavier = e => { if (e.target.closest && e.target.closest('input:not([type=range]),textarea')) return; if (e.key === 'ArrowRight') { lecture(false); va(Math.floor(S.t) + 1); } if (e.key === 'ArrowLeft') { lecture(false); va(Math.ceil(S.t) - 1); } };
    const ro = new ResizeObserver(() => IX && rebuild());
    Promise.all([fetch(BASE + 'index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('index ' + r.status); return r.json(); }), fetch('img/modeles-fond.json').then(r => r.json())]).then(([ix, fd]) => {
      if (fini) return; IX = ix; FD = fd; VQ = '?v=' + IX.run.replace(/\D/g, ''); $('wait').hidden = true; if (!IX.cartes) IX.cartes = ['pmer', 'z500', 't850'];   // rendu d'avant la v4 (le temps que le workflow de main tourne)
      for (const k of Object.keys(PARS)) if ( IX.cartes.includes(k) || k === S.p) continue; else delete PARS[k]; if (!PARS[S.p]) S.p = Object.keys(PARS)[0];
      if (S.t == null || S.t < TMIN() || S.t > TMAX()) S.t = TMIN();   // on commence maintenant : les heures passées ne sont pas proposées
      S.t0 = TMIN();   // départ du cumul : l'instant de départ de la lecture (heures depuis le run)
      try { GL = initGL(); } catch (e) { console.warn('WebGL', e); GL = null; } if (!GL) $('toile').getContext('2d');   // sans WebGL : fondu enchaîné simple
      grilleXY(); panneau(); precharge(S.t); rebuild(); root.__va = t => { lecture(false); S.t = t; precharge(t); peins(); };
      root.__cumul = (lon, lat) => { const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), a = Math.floor(S.t + 1e-6), v = base(a), H = PCU.get(Math.min(TMAX(), a + 1)); if (!v) return null;   // essais : cumul (mm) au point, tel que dessiné
        const j = Math.round((lon - lo0) * sc / IX.W * NXC - .5), i = Math.round((my(la1) - my(lat)) * sc / IX.H * NYC - .5), q = i * NXC + j, w = Math.max(0, S.t - Math.max(a, S.t0)); return [0, 1, 2].reduce((x, k) => x + v[3 * q + k] + w * (H ? DEC[H[3 * q + k]] : 0), 0); };   // pour les essais automatiques
      $('rng').oninput = e => { if (S.play) lecture(false); va(+e.target.value); };
      $('pars').onclick = e => { const b = e.target.closest('button[data-p]'); if (!b) return; S.p = b.dataset.p; garde('carte', S.p); panneau(); precharge(S.t); rebuild(); };
      $('vil').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.vil = +b.dataset.vil; garde('villes', S.vil); panneau(); rebuild(); };
      $('play').onclick = () => lecture(!S.play);
      const mp = $('map'); mp.addEventListener('pointerdown', pdown); mp.addEventListener('pointermove', pmove); mp.addEventListener('pointerup', pup); mp.addEventListener('pointercancel', pup); mp.addEventListener('pointerleave', quitte); mp.addEventListener('wheel', roue, { passive: false });
      $('zp').onclick = () => zoome(1.5); $('zm').onclick = () => zoome(1 / 1.5); $('zm').disabled = true;
      $('fil').onchange = e => { S.fil = e.target.checked; garde('filets', S.fil); FIL.cle = ''; FIL.majChamp(); };
      $('lgb').onclick = () => { S.leg = !S.leg; garde('legende', S.leg); panneau(); rebuild(); };
      root.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { S.v = +b.dataset.v; garde('vitesse', S.v); panneau(); }; });
      FIL.boucle();
      addEventListener('keydown', clavier); ro.observe($('map'));
    }).catch(e => { console.warn('modèles', e); const w = $('wait'); w.hidden = false; w.textContent = 'Les cartes des modèles ne sont pas disponibles pour le moment.'; });
    return () => { fini = true; cancelAnimationFrame(raf); cancelAnimationFrame(FIL.id); clearTimeout(finG); S.play = 0; S.pt = null; ro.disconnect(); removeEventListener('keydown', clavier); };
  }

  return function Modeles() {
    const ref = useRef(null);
    useEffect(() => monte(ref.current), []);
    return html`<main class="mo" ref=${ref}>
      <div class="mo-pan">
        <h1 class="mo-h1">Cartes des modèles</h1>
        <div class="mo-mod"><span class="mo-lab">Modèle</span><div class="mo-seg" data-r="mods"></div></div>
        <div class="mo-parw"><span class="mo-lab">Carte</span><div class="mo-par" data-r="pars"></div></div>
        <div class="mo-opt"><div class="mo-vil"><span class="mo-lab">Villes</span><div class="mo-seg mo-segs" data-r="vil" role="group" aria-label="Villes affichées"></div></div>
          <label class="mo-fil"><input type="checkbox" data-r="fil"/> Vent animé</label></div>
        <p class="mo-src" data-r="src"></p>
      </div>
      <div class="mo-map" data-r="map"><canvas data-r="toile" aria-hidden="true"></canvas><svg data-r="svg" aria-hidden="true"></svg><canvas data-r="traits" aria-hidden="true"></canvas><canvas data-r="filets" aria-hidden="true"></canvas><svg data-r="haut" role="img" aria-label="Carte du modèle"></svg>
        <div class="pn clk"><strong data-r="cv"></strong><span data-r="cr"></span></div>
        <div class="tools"><button type="button" data-r="zm" aria-label="Dézoomer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button><button type="button" data-r="zp" aria-label="Zoomer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg></button></div>
        <button type="button" class="pn mo-lgb" data-r="lgb" aria-expanded="false">Légende</button>
        <div class="pn lg mo-lgd" data-r="lg"></div><div class="pn mo-pt" data-r="pt" hidden></div>
        <p class="mo-wait" data-r="wait">Chargement des cartes…</p>
        <div class="pn lec mo-lec"><button type="button" class="play" data-r="play" aria-label="Lecture"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path data-r="pi" d="M5 3l10 6-10 6z" fill="#fff"/></svg></button><input class="rng" data-r="rng" type="range" min="0" step=".25" aria-label="Échéance"/>
          <div class="vit" role="group" aria-label="Vitesse de l’animation"><button type="button" data-v=".5" title="Lent" aria-label="Lent">½×</button><button type="button" data-v="1" title="Normal" aria-label="Normal">1×</button><button type="button" data-v="2" title="Rapide" aria-label="Rapide">2×</button></div></div></div>
    </main>`;
  };
};
