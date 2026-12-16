// page « Feux de forêt » (#feux) — « ma région d’abord » : autour de chez toi (danger 7 jours, feux à moins de 50 km, alerte), puis la France, puis la saison et le monde
// données de la branche feux (copiées dans d/feux/) : jour.json, zone_danger.json, zones/ (points chauds 0,01°), points_monde.json (points regroupés),
// geo_fr.json (départements + BE/LU/CH), geo_europe.json (fond de carte), geo_monde.json (pays, pour nommer le pays d’un foyer). Source manquante : « données indisponibles », jamais « aucun feu ».
// Carte vectorielle (canevas, projection de Mercator) : glisser, zoomer à la molette ou aux deux doigts.
(window.EMB_PAGES = window.EMB_PAGES || {}).feux = E => {
  const { html, useState, useEffect, useRef, NB, fr, useMob, StTab, StComp } = E;
  const ok = v => v != null && isFinite(v);
  const ent = v => Math.round(v).toLocaleString('fr-FR');
  const km2 = v => v >= 100 ? ent(v) : v >= 10 ? fr((+v).toFixed(0)) : fr((+v).toFixed(1));
  // âge des points chauds (minutes) : couleur et libellé
  const AGES = [[360, '#FF3B1F', 'moins de 6 h'], [720, '#FF8A1A', '6 à 12 h'], [1440, '#FFC94D', '12 à 24 h'], [1e9, '#9C927F', 'plus de 24 h']];
  const ageI = m => { const i = AGES.findIndex(a => m < a[0]); return i < 0 ? 3 : i; };
  const ilya = m => m < 60 ? `il y a ${Math.max(1, Math.round(m))}${NB}min` : `il y a ${Math.round(m / 60)}${NB}h`;
  const hP = ms => new Date(ms).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', NB + 'h' + NB);
  const jP = ms => new Date(ms).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });
  const ZONES = [['monde', 'Monde', [-130, -46, 160, 72]], ['europe', 'Europe et Méditerranée', [-12, 33, 38, 62]], ['afrique', 'Afrique', [-20, -36, 55, 38]],
    ['ameriques', 'Amériques', [-170, -56, -30, 72]], ['asie', 'Asie et Océanie', [55, -48, 180, 72]]];
  const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
  const dist = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return 6371 * Math.hypot(x, y); };
  const dirV = (a, b, c, d) => DIRS[Math.round(((Math.atan2((d - b) * Math.cos(a * Math.PI / 180), c - a) * 180 / Math.PI + 360) % 360) / 45) % 8];
  const MY = la => { la = Math.max(-82, Math.min(82, la)); return Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI; };   // Mercator, en « degrés »
  const LA = y => (2 * Math.atan(Math.exp(y * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI;
  const rayon = (frp, z) => Math.max(1.5, Math.min(8, 1.1 + Math.sqrt(Math.max(0, frp)) / 3.3)) * (z < 6 ? .62 : z < 20 ? .8 : 1);

  // ---------- incidents : cases de 0,1° voisines réunies, nommées par les « grands » du calcul ou par le pays
  const incidents = (P, grands, pays) => {
    // comme le calcul (outils/feux.py, amas) : fenêtres de 0,75° (3 × 3 cases de 0,25°) les plus puissantes, éloignées les unes des autres :
    // les feux de savane couvrent des régions entières, on suit donc des foyers d'au plus ~80 km, pas des contours
    const pas = .25, M = new Map(), K = (i, j) => i * 4000 + j;
    P.forEach(p => { const i = Math.floor((p[0] + 90) / pas), j = Math.floor((p[1] + 180) / pas), k = K(i, j); let e = M.get(k); if (!e) M.set(k, e = { i, j, n: 0, f: 0, c: [] }); e.n += p[5]; e.f += p[2]; e.c.push(p); });
    const W = []; M.forEach(e => { let n = 0, f = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = M.get(K(e.i + a, e.j + b)); if (x) { n += x.n; f += x.f; } } if (n >= 12) W.push({ i: e.i, j: e.j, n, f }); });
    W.sort((a, b) => b.f - a.f); const L = [];
    for (const w of W) { const cla = (w.i + .5) * pas - 90, clo = (w.j + .5) * pas - 180; if (L.some(o => Math.abs(o.ci - cla) < 1.1 && Math.abs(o.cj - clo) < 1.1)) continue;
      const g = { ci: cla, cj: clo, la: 0, lo: 0, frp: 0, n: 0, mn: 1e9, mx: 0, w: 0, c: [] };
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = M.get(K(w.i + a, w.j + b)); if (x) for (const p of x.c) { const q = Math.max(.1, p[2]); g.la += p[0] * q; g.lo += p[1] * q; g.w += q; g.frp += p[2]; g.n += p[5]; g.mn = Math.min(g.mn, p[3]); g.mx = Math.max(g.mx, p[4]); g.c.push(p); } }
      g.la /= g.w; g.lo /= g.w; g.km2 = g.n * .14; L.push(g); if (L.length >= 400) break; }
    L.forEach(g => { const gr = (grands || []).find(x => dist(x.la, x.lo, g.la, g.lo) < 60); if (gr) { g.nom = gr.pres; g.region = gr.region; g.pays = gr.pays; } else { g.pays = pays(g.la, g.lo); g.nom = null; } });
    return L;
  };
  // pays d'un point (fond vectoriel, point dans polygone)
  const dansPoly = (x, y, R) => { let d = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [xi, yi] = R[i], [xj, yj] = R[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d; } return d; };
  const paysDe = geo => (la, lo) => { if (!geo) return ''; for (const ft of geo.features) { const g = ft.geometry, PP = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; for (const p of PP) if (dansPoly(lo, la, p[0])) return ft.properties.NAME_FR || ft.properties.NAME; } return ''; };
  const nomInc = g => g.nom || (g.pays ? `Feu ${/^(Afghanistan|Angola|Argentine|Australie|Autriche|Algérie|Arabie|Arménie|Albanie|Allemagne|Inde|Indonésie|Irak|Iran|Italie|Espagne|Estonie|Éthiopie|Érythrée|Ouganda|Ouzbékistan|Ukraine|Égypte|Irlande|Islande|Israël|Haïti)/.test(g.pays) ? 'en ' : /^(États-Unis|Pays-Bas|Philippines|Émirats)/.test(g.pays) ? 'aux ' : /^(Bénin|Brésil|Burkina|Burundi|Cameroun|Canada|Chili|Congo|Gabon|Ghana|Guatemala|Honduras|Japon|Kenya|Laos|Liban|Libéria|Malawi|Mali|Maroc|Mexique|Mozambique|Myanmar|Népal|Niger|Nigeria|Pakistan|Panama|Paraguay|Pérou|Portugal|Rwanda|Sénégal|Soudan|Tchad|Togo|Venezuela|Vietnam|Zimbabwe|Botswana|Cambodge|Kazakhstan|Bangladesh|Sri)/.test(g.pays) ? 'au ' : 'en '}${g.pays}` : 'Feu sans nom');

  // ---------- la carte (canevas) : fond vectoriel, danger par département, points chauds colorés selon l'âge, taille selon la puissance
  function Carte({ fond, P, D, dt, cible, inc, sel, onSel, rep, ville, ages, onVue, H, dg, cercle, nomsDep, sombre, zm }) {
    const tel = matchMedia('(max-width: 900px)').matches, [pinceVu, setPinceVu] = useState(() => { try { return localStorage.getItem('emb-fx-pince') === '1'; } catch (e) { return true; } });   // téléphone : aide « Pincez pour zoomer » (règle commune des cartes) au lieu des boutons + et −, jusqu'au premier pincement
    const cv = useRef(null), s = useRef({ cx: 2.5, cy: MY(46.5), z: 40, ok: false }), raf = useRef(0), an = useRef(null), ptr = useRef(new Map()), mv = useRef(0), props = useRef({});
    props.current = { fond, P, D, dt, inc, sel, rep, ville, ages, dg, cercle, nomsDep, sombre };
    const zMin = () => { const c = cv.current; return c ? Math.max(1, c.clientWidth / 350) : 1; };
    // ins = [haut, droite, bas, gauche] en px : zone de la carte cachée par le texte ou la feuille posés dessus ; la boîte est centrée dans ce qui reste
    const fit = (b, mg = .9, ins) => { const c = cv.current; if (!c || !c.clientWidth) return null; const [t, r, bm, l] = ins || [0, 0, 0, 0], W = Math.max(120, c.clientWidth - l - r), Hh = Math.max(120, c.clientHeight - t - bm), y0 = MY(b[1]), y1 = MY(b[3]);
      const z = Math.max(zMin(), Math.min(W / (b[2] - b[0]), Hh / (y1 - y0)) * mg); return { cx: (b[0] + b[2]) / 2 - (l - r) / 2 / z, cy: (y0 + y1) / 2 + (t - bm) / 2 / z, z }; };
    const pose = () => { if (!raf.current) raf.current = requestAnimationFrame(dessine); };
    const borne = () => { const v = s.current, c = cv.current; if (!c) return; v.z = Math.max(zMin(), Math.min(1400, v.z)); v.cy = Math.max(MY(-62), Math.min(MY(80), v.cy)); v.cx = Math.max(-200, Math.min(200, v.cx)); };
    const vers = (t, ms = 650) => { if (!t) return; const a = { cx: s.current.cx, cy: s.current.cy, z: s.current.z }, t0 = performance.now(); an.current = { a, t, t0, ms }; pose(); };
    function dessine(now) {
      raf.current = 0; const c = cv.current; if (!c) return; const p = props.current, v = s.current;
      if (an.current) { const { a, t, t0, ms } = an.current, k = Math.min(1, ((now || performance.now()) - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, lz = Math.log(a.z) + (Math.log(t.z) - Math.log(a.z)) * e;
        v.z = Math.exp(lz); v.cx = a.cx + (t.cx - a.cx) * e; v.cy = a.cy + (t.cy - a.cy) * e; if (k >= 1) an.current = null; else pose(); }
      const dpr = Math.min(2.5, devicePixelRatio || 1), W = c.clientWidth, Hh = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0A1524'; g.fillRect(0, 0, W, Hh);
      const X = lo => W / 2 + (lo - v.cx) * v.z, Y = la => Hh / 2 - (MY(la) - v.cy) * v.z;
      const geoT = () => g.setTransform(dpr * v.z, 0, 0, -dpr * v.z, dpr * (W / 2 - v.cx * v.z), dpr * (Hh / 2 + v.cy * v.z));
      if (p.fond) { g.save(); geoT(); g.fillStyle = '#1A2A3E'; for (const q of p.fond) g.fill(q, 'evenodd'); g.restore(); }
      // danger d'incendie par département (couleurs des classes EFFIS)
      if (p.dg) { g.save(); geoT(); g.globalAlpha = p.sombre ? .4 : .82; for (const d of p.dg) { g.fillStyle = d.c; g.fill(d.p, 'evenodd'); } g.globalAlpha = 1;
        g.strokeStyle = 'rgba(10,21,36,.55)'; g.lineWidth = .9 / v.z; for (const d of p.dg) g.stroke(d.p); g.restore(); }
      if (p.fond) { g.save(); geoT(); g.strokeStyle = p.dg ? 'rgba(10,21,36,.9)' : '#3A4E69'; g.lineWidth = (p.dg ? 1.4 : .7) / v.z; for (const q of p.fond) g.stroke(q); g.restore(); }
      // noms des départements (repères), seulement assez près
      if (p.rep && p.nomsDep && v.z > 170) { g.font = '600 11px Geist, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (const d of p.nomsDep) { const x = X(d.lo), y = Y(d.la); if (x < 0 || x > W || y < 0 || y > Hh) continue; g.lineWidth = 3; g.strokeStyle = p.sombre ? 'rgba(8,16,30,.85)' : 'rgba(255,255,255,.7)'; g.strokeText(d.nom, x, y); g.fillStyle = p.sombre ? '#E6ECF5' : '#13224A'; g.fillText(d.nom, x, y); }
        g.textAlign = 'start'; }
      // cercle autour du lieu (Mercator conforme : rayon en pixels = km / (111 cos φ) × zoom)
      if (p.ville && p.cercle) { const x = X(p.ville.lo), y = Y(p.ville.la), r = p.cercle / (111.32 * Math.cos(p.ville.la * Math.PI / 180)) * v.z;
        g.setLineDash([6, 5]); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke(); g.setLineDash([]);
        g.font = '600 12px Geist, system-ui, sans-serif'; g.textBaseline = 'middle'; const t = p.cercle + ' km', tw = g.measureText(t).width; g.fillStyle = 'rgba(9,18,34,.85)'; g.beginPath(); if (g.roundRect) g.roundRect(x - tw / 2 - 7, y - r - 11, tw + 14, 22, 7); else g.rect(x - tw / 2 - 7, y - r - 11, tw + 14, 22); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(t, x, y - r); g.textAlign = 'start'; }
      // points : détaillés quand on est près, regroupés (0,1°) sinon ; les plus anciens d'abord, les plus récents dessus
      const fin = v.z >= 45 && p.D && p.D.length, L = fin ? p.D : p.P || [], lo0 = v.cx - W / 2 / v.z - .5, lo1 = v.cx + W / 2 / v.z + .5, la0 = LA(v.cy - Hh / 2 / v.z) - .5, la1 = LA(v.cy + Hh / 2 / v.z) + .5;
      for (let ai = 3; ai >= 0; ai--) { if (!p.ages[ai]) continue; g.fillStyle = AGES[ai][1]; g.beginPath(); const glow = [];
        for (const q of L) { if (q[1] < lo0 || q[1] > lo1 || q[0] < la0 || q[0] > la1) continue; const m = q[3] + p.dt; if (ageI(m) !== ai) continue;
          const x = X(q[1]), y = Y(q[0]), r = rayon(fin ? q[2] : q[2] / Math.max(1, Math.sqrt(q[5] || 1)), v.z) * (v.z > 150 ? 1.35 : 1); g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.283); if (ai === 0 && q[2] > 40) glow.push([x, y, r]); }
        if (p.dg) { g.lineWidth = 1.3; g.strokeStyle = '#0A1524'; g.stroke(); }
        g.fill(); if (glow.length) { g.globalAlpha = .22; g.beginPath(); for (const [x, y, r] of glow) { g.moveTo(x + r * 2.6, y); g.arc(x, y, r * 2.6, 0, 6.283); } g.fill(); g.globalAlpha = 1; } }
      // repères des incendies
      g.font = '600 12.5px Geist, system-ui, sans-serif'; g.textBaseline = 'middle';
      const lab = [], rings = []; (p.inc || []).forEach((q, i) => { const x = X(q.lo), y = Y(q.la), on = p.sel && p.sel.la === q.la && p.sel.lo === q.lo; if (x < -30 || x > W + 30 || y < -30 || y > Hh + 30) return; if (!p.rep && !on) return; if (!on && rings.some(b => Math.hypot(b[0] - x, b[1] - y) < 34)) return; rings.push([x, y]);
        const R = on ? 18 : 13; g.lineWidth = on ? 3 : 2; g.strokeStyle = on ? '#FFFFFF' : 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.stroke();
        if ((on || i < 8) && !lab.some(b => Math.abs(b[0] - x) < 170 && Math.abs(b[1] - y) < 24)) { lab.push([x, y]); const t = nomInc(q) + '  ·  ' + surf(q.km2), tw = g.measureText(t).width;
          g.fillStyle = on ? '#FFFFFF' : 'rgba(9,18,34,.9)'; let bx = x + R + 6 + tw + 14 > W - 4 ? x - R - 6 - tw - 14 : x + R + 6, by = y;
          if (bx < 4) { bx = Math.max(4, Math.min(W - tw - 18, x - tw / 2 - 7)); by = y + R + 16 > Hh - 40 ? y - R - 16 : y + R + 16; }
          g.beginPath(); if (g.roundRect) g.roundRect(bx, by - 11, tw + 14, 22, 7); else g.rect(bx, by - 11, tw + 14, 22); g.fill();
          g.fillStyle = on ? '#13224A' : '#FFFFFF'; g.fillText(t, bx + 7, by + .5); } });
      if (p.ville) { const x = X(p.ville.lo), y = Y(p.ville.la); g.fillStyle = '#FFFFFF'; g.strokeStyle = '#13224A'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 6, 0, 6.283); g.fill(); g.stroke();
        g.font = '700 13px Geist, system-ui, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#0A1524'; g.strokeText(p.ville.nom, x + 10, y); g.fillStyle = '#FFFFFF'; g.fillText(p.ville.nom, x + 10, y); }
      clearTimeout(mv.current); mv.current = setTimeout(() => onVue && onVue({ z: v.z, b: [lo0, la0, lo1, la1] }), 180);
    }
    useEffect(() => { pose(); });
    useEffect(() => { const c = cv.current; if (!c) return; const ro = new ResizeObserver(() => { if (!s.current.ok && cible) { const t = fit(cible.b, cible.mg, cible.ins); if (t) { Object.assign(s.current, t); s.current.ok = true; } } borne(); pose(); }); ro.observe(c); return () => ro.disconnect(); }, []);
    useEffect(() => { if (!cible || !s.current.ok) return; if (cible.b) vers(fit(cible.b, cible.mg, cible.ins)); }, [cible && cible.k]);
    useEffect(() => { const c = cv.current; if (!c) return; const w = e => { e.preventDefault(); const r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, v = s.current, f = Math.exp(-e.deltaY * .0016);
      const lo = v.cx + (mx - r.width / 2) / v.z, y = v.cy - (my - r.height / 2) / v.z; an.current = null; v.z *= f; borne(); v.cx = lo - (mx - r.width / 2) / v.z; v.cy = y + (my - r.height / 2) / v.z; borne(); pose(); };
      c.addEventListener('wheel', w, { passive: false }); return () => c.removeEventListener('wheel', w); }, []);
    const down = e => { cv.current.setPointerCapture(e.pointerId); ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); an.current = null; };
    const move = e => { const P0 = ptr.current, a = P0.get(e.pointerId); if (!a) return; const v = s.current, c = cv.current, r = c.getBoundingClientRect();
      if (P0.size === 1) { v.cx -= (e.clientX - a.x) / v.z; v.cy += (e.clientY - a.y) / v.z; }
      else if (P0.size === 2) { const o = [...P0.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a.x - o.x, a.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y), mx = (o.x + e.clientX) / 2 - r.left, my = (o.y + e.clientY) / 2 - r.top;
        const lo = v.cx + (mx - r.width / 2) / v.z, y = v.cy - (my - r.height / 2) / v.z; v.z *= d1 / Math.max(1, d0); borne(); if (!pinceVu && Math.abs(d1 - d0) > 4) { setPinceVu(true); try { localStorage.setItem('emb-fx-pince', '1'); } catch (x) { /* navigation privée */ } } v.cx = lo - (mx - r.width / 2) / v.z; v.cy = y + (my - r.height / 2) / v.z; }
      a.x = e.clientX; a.y = e.clientY; borne(); pose(); };
    const up = e => { const a = ptr.current.get(e.pointerId); ptr.current.delete(e.pointerId); if (!a || Math.hypot(e.clientX - a.x0, e.clientY - a.y0) > 6) return;
      const c = cv.current, r = c.getBoundingClientRect(), v = s.current, X = lo => r.width / 2 + (lo - v.cx) * v.z, Y = la => r.height / 2 - (MY(la) - v.cy) * v.z, mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = null, bd = 24; (props.current.inc || []).forEach(q => { const d = Math.hypot(X(q.lo) - mx, Y(q.la) - my); if (d < bd) { bd = d; best = q; } }); if (best) onSel(best); };
    const zoom = f => { const v = s.current; vers({ cx: v.cx, cy: v.cy, z: Math.max(zMin(), Math.min(1400, v.z * f)) }, 300); };
    return html`<div class="fx1-cv" style=${`height:${H}px`}><canvas ref=${cv} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} aria-label="Carte du danger d’incendie et des points chauds repérés par satellite : faites glisser pour vous déplacer, molette ou deux doigts pour zoomer"></canvas>
      ${tel ? !pinceVu && html`<span class="fx1-ai" style=${zm || ''} aria-hidden="true">Pincez pour zoomer</span>` : html`<div class="fx1-zm" style=${zm || ''}><button type="button" aria-label="Zoomer" onClick=${() => zoom(1.8)}>+</button><button type="button" aria-label="Dézoomer" onClick=${() => zoom(1 / 1.8)}>−</button></div>`}</div>`;
  }

  // petit graphique : surfaces brûlées cumulées depuis janvier (année en cours, moyenne, plus faible à plus forte année)
  const Cumul = ({ c, an, W = 560 }) => {
    if (!c || !c.cumul || !c.moy) return html`<p class="fx1-mu">Surfaces brûlées : données indisponibles.</p>`;
    const n = 53, H = 190, L = 44, R = 10, T = 16, B = 24, hi = Math.max(...(c.max || c.moy).filter(ok), ...c.cumul.filter(ok)) * 1.05 || 1;
    const X = i => L + i / (n - 1) * (W - L - R), Y = v => T + (1 - v / hi) * (H - T - B), ligne = a => a.map((v, i) => ok(v) ? `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}` : '').join(' ');
    const band = c.min && c.max ? 'M' + c.max.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' L') + ' L' + c.min.map((v, i) => [i, v]).reverse().map(([i, v]) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' L') + 'Z' : '';
    const st = hi > 80000 ? 40000 : hi > 40000 ? 20000 : hi > 20000 ? 10000 : hi > 8000 ? 4000 : 1000, gr = []; for (let v = 0; v <= hi; v += st) gr.push(v);
    const mois = ['janv.', 'mars', 'mai', 'juil.', 'sept.', 'nov.'], k = c.cumul.length - 1;
    return html`<svg viewBox=${`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Surfaces brûlées cumulées depuis janvier, comparées aux années passées">
      ${gr.map(v => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#ECE8E0"/><text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size="11" fill="#5B6680">${v >= 1000 ? ent(v / 1000) + NB + 'k' : v}</text>`)}
      ${mois.map((m, i) => html`<text x=${X(i * 53 / 6)} y=${H - 6} font-size="11" fill="#5B6680">${m}</text>`)}
      ${band && html`<path d=${band} fill="#F3E1CF" opacity=".7"/>`}
      <path d=${ligne(c.moy)} fill="none" stroke="#9AA1B0" stroke-width="1.6" stroke-dasharray="5 4"/>
      <path d=${ligne(c.cumul)} fill="none" stroke="#C4322B" stroke-width="2.6" stroke-linejoin="round"/>
      ${ok(c.cumul[k]) && html`<circle cx=${X(k)} cy=${Y(c.cumul[k])} r="4" fill="#C4322B"/><text x=${X(k) + (k > 40 ? -8 : 8)} y=${Y(c.cumul[k]) - 9} text-anchor=${k > 40 ? 'end' : 'start'} font-size="12.5" font-weight="700" fill="#C4322B" paint-order="stroke" stroke="#fff" stroke-width="3">${an} : ${ent(c.cumul[k])}${NB}ha</text>`}
    </svg>`;
  };
  const CSS = `.fx1{background:#F6F5F2;color:#13224A;min-height:70vh}.fx1-in{max-width:1320px;margin:0 auto;padding:18px 22px 30px;display:flex;flex-direction:column;gap:16px}
.fx1-hd h1{margin:0;font:700 34px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em}.fx1-hd p{margin:5px 0 0;color:#5B6680;font-size:14px}
.fx1-g{display:grid;grid-template-columns:196px minmax(0,1fr) 370px;gap:14px;align-items:start}
.fx1-me{display:flex;flex-direction:column;gap:16px}.fx1-gt{margin:0 0 6px;font-size:12px;font-weight:700;color:#5B6680}
.fx1-it{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:0;background:none;border-radius:9px;padding:8px 10px;font:500 14px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.fx1-it:hover{background:#ECE8E0}.fx1-it[aria-pressed=true]{background:#13224A;color:#fff}.fx1-it i{display:block;width:10px;height:10px;border-radius:50%;flex:none}.fx1-it.off{opacity:.4;text-decoration:line-through}
.fx1-cw{position:relative;border-radius:14px;overflow:hidden;background:#0A1524}.fx1-cv{position:relative}.fx1-cv canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}.fx1-cv canvas:active{cursor:grabbing}
.fx1-ai{position:absolute;right:10px;bottom:46px;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}.fx1-zm{position:absolute;right:10px;bottom:46px;display:flex;flex-direction:column;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.35)}.fx1-zm button{width:36px;height:36px;border:0;background:rgba(10,20,40,.88);color:#fff;font:600 20px/1 Geist,system-ui,sans-serif;cursor:pointer}.fx1-zm button+button{border-top:1px solid rgba(255,255,255,.15)}
.fx1-ou{position:absolute;top:10px;right:10px;display:flex;gap:6px}.fx1-tg{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.85);color:#fff;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.fx1-tg[aria-pressed=true]{background:#fff;color:#13224A}
.fx1-lg{position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:8px 12px;background:rgba(8,16,30,.86);color:#C8D2E2;font-size:12px}.fx1-lg span{display:inline-flex;align-items:center;gap:6px}.fx1-lg i{display:block;width:9px;height:9px;border-radius:50%}.fx1-lg b{color:#fff;font-weight:600}
.fx1-pn{background:#fff;border:1px solid #E6E2DA;border-radius:14px;overflow:auto;display:flex;flex-direction:column}
.fx1-sec{padding:14px 16px;border-top:1px solid #EEEAE3}.fx1-sec:first-child{border-top:0}.fx1-st{margin:0 0 8px;font-size:12.5px;font-weight:700;color:#5B6680}
.fx1-k{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px}.fx1-k div{min-width:0}.fx1-k span{display:block;font-size:12px;color:#5B6680}.fx1-k b{display:block;font:700 22px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.01em}.fx1-k em{display:block;font-style:normal;font-size:12px;color:#5B6680}
.fx1-li{list-style:none;margin:0;padding:0}.fx1-li button{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:4px 10px;align-items:start;width:100%;text-align:left;border:0;border-top:1px solid #EEEAE3;background:none;padding:9px 2px;font:inherit;color:#13224A;cursor:pointer}
.fx1-li li:first-child button{border-top:0}.fx1-li button:hover{background:#F8F6F2}.fx1-li i{display:block;width:11px;height:11px;border-radius:50%;margin-top:4px}.fx1-li b{display:block;font-size:14.5px}.fx1-li small{display:block;font-size:12.5px;color:#5B6680}.fx1-li .r{text-align:right}.fx1-li .r b{font-size:14px;white-space:nowrap}
.fx1-fh{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.fx1-fh h2{margin:0;font:700 24px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.01em}.fx1-fh p{margin:3px 0 0;color:#5B6680;font-size:13.5px}
.fx1-x{flex:none;width:34px;height:34px;border-radius:50%;border:0;background:#F1EEE7;color:#13224A;font-size:20px;cursor:pointer}
.fx1-et{display:flex;gap:9px;align-items:flex-start;border-radius:11px;padding:10px 12px;font-size:13.5px;line-height:1.4}.fx1-et i{display:block;width:10px;height:10px;border-radius:50%;margin-top:4px;flex:none;background:currentColor}.fx1-et b{display:block;font-size:14px}.fx1-et span{color:#13224A}
.fx1-act{display:flex;height:12px;border-radius:6px;overflow:hidden;background:#EEEAE3}.fx1-act i{display:block;height:100%}.fx1-al{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;font-size:12px;color:#5B6680}.fx1-al span{display:inline-flex;align-items:center;gap:5px}.fx1-al i{width:9px;height:9px;border-radius:50%;display:block}
.fx1-mu{margin:0;color:#5B6680;font-size:12.5px;line-height:1.45}.fx1-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;height:44px;border-radius:12px;border:0;background:#13224A;color:#fff;font:600 14.5px Geist,system-ui,sans-serif;cursor:pointer}
.fx1-ok{margin:6px 0 0;font-size:12.5px;color:#1D6B43}.fx1-bas{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:14px}
.fx1-b{background:#fff;border:1px solid #E6E2DA;border-radius:14px;padding:16px 18px;min-width:0}.fx1-b h2{margin:0 0 4px;font:700 19px/1.2 Geist,system-ui,sans-serif}.fx1-b>p{margin:0 0 10px;color:#5B6680;font-size:13px}
.fx1-lgg{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:12px;color:#5B6680;margin-top:4px}.fx1-lgg span{display:inline-flex;align-items:center;gap:6px}
.fx1-chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px}.fx1-chips::-webkit-scrollbar{display:none}.fx1-chips button{flex:none;height:38px;padding:0 14px;border-radius:999px;border:1px solid #DCD7CC;background:#fff;color:#13224A;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.fx1-chips button[aria-pressed=true]{background:#13224A;color:#fff;border-color:#13224A}
.fx1-m .fx1-in{padding:12px 14px 24px;gap:12px}.fx1-m .fx1-hd h1{font-size:28px}.fx1-m .fx1-hd p{font-size:13px}.fx1-m .fx1-cw{margin:0 -14px;border-radius:0}.fx1-m .fx1-pn{overflow:visible}.fx1-m .fx1-bas{grid-template-columns:1fr}.fx1-m .fx1-lg{font-size:11.5px;gap:3px 10px;padding:7px 10px}`;
  const css = () => { if (document.getElementById('fx1-css')) return; const st = document.createElement('style'); st.id = 'fx1-css'; st.textContent = CSS; document.head.appendChild(st); };
  const ICO_REP = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>`;
  const ICO_CL = html`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>`;


  // alerte « feu à moins de 20 km » : pas encore de service d'envoi côté serveur → bouton masqué tant qu'il n'est pas branché
  const ALERTE_FEUX = false;
  const surf = v => v < 10 ? ent(v * 100) + NB + 'ha' : km2(v) + NB + 'km²';
  const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], JL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const jourC = (iso, k) => k === 0 ? 'Auj.' : k === 1 ? 'Dem.' : MAJ1(JS[new Date(iso + 'T12:00:00Z').getUTCDay()]) + ' ' + (+iso.slice(8, 10));
  const jourL = (iso, k) => k === 0 ? 'aujourd’hui' : k === 1 ? 'demain' : JL[new Date(iso + 'T12:00:00Z').getUTCDay()];
  const MAJ1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[-'’]/g, ' ');
  const COMM = { p: null }, communes = () => COMM.p || (COMM.p = fetch('communes.json').then(r => r.json()));
  const encre = c => { const x = parseInt(c.slice(1), 16), l = .299 * (x >> 16) + .587 * (x >> 8 & 255) + .114 * (x & 255); return l > 150 ? '#13224A' : '#FFFFFF'; };

  const CSS2 = `.fx2-h2{margin:6px 0 0;font:700 22px/1.2 Geist,system-ui,sans-serif;letter-spacing:-.01em}.fx2-sub{margin:2px 0 0;color:#5B6680;font-size:13.5px}
.fx2-reg{display:grid;grid-template-columns:380px minmax(0,1fr) 340px;gap:14px;align-items:start}
.fx2-c{background:#fff;border:1px solid #E6E2DA;border-radius:14px;padding:16px;min-width:0}.fx2-c h3{margin:0;font:700 16px/1.25 Geist,system-ui,sans-serif}.fx2-c .fx1-st{margin-bottom:6px}
.fx2-auj{display:flex;align-items:center;gap:12px;margin:10px 0 4px}.fx2-nv{display:inline-flex;align-items:center;height:44px;padding:0 16px;border-radius:12px;font:700 22px/1 Geist,system-ui,sans-serif;letter-spacing:-.01em}
.fx2-auj small{display:block;font-size:12.5px;color:#5B6680;line-height:1.35}
.fx2-ph{margin:8px 0 12px;font-size:14.5px;line-height:1.45;color:#13224A}
.fx2-7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.fx2-7 button{display:flex;flex-direction:column;align-items:center;gap:4px;border:1px solid transparent;background:none;border-radius:10px;padding:6px 1px;font:inherit;color:#13224A;cursor:pointer;min-width:0}
.fx2-7 button[aria-pressed=true]{border-color:#13224A;background:#F6F5F2}.fx2-7 span{font-size:11.5px;font-weight:600;white-space:nowrap}.fx2-7 i{display:block;width:100%;max-width:38px;height:22px;border-radius:7px}.fx2-7 small{font-size:10.5px;line-height:1.15;color:#5B6680;text-align:center;max-width:100%;overflow-wrap:anywhere}
.fx2-mapr{border-radius:14px;overflow:hidden;position:relative;background:#0A1524}
.fx2-inv{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:center;background:#13224A;color:#fff;border-radius:16px;padding:20px 22px}.fx2-inv h2{margin:0;font:700 22px/1.2 Geist,system-ui,sans-serif}.fx2-inv p{margin:6px 0 0;color:#C8D2E2;font-size:14px;line-height:1.45}
.fx2-geo{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;height:50px;border:0;border-radius:13px;background:#FFC94D;color:#13224A;font:700 16px Geist,system-ui,sans-serif;cursor:pointer}
.fx2-q{position:relative;margin-top:10px}.fx2-q input{width:100%;box-sizing:border-box;height:48px;border-radius:13px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;font:500 15.5px Geist,system-ui,sans-serif;padding:0 14px 0 42px;outline:none}
.fx2-q input::placeholder{color:#AEBBD0}.fx2-q svg{position:absolute;left:14px;top:14px}.fx2-sug{position:absolute;left:0;right:0;top:52px;z-index:9;background:#fff;color:#13224A;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.3);margin:0;padding:4px 0;list-style:none}
.fx2-sug button{display:flex;justify-content:space-between;width:100%;border:0;background:none;padding:10px 14px;font:500 15px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;text-align:left}.fx2-sug button:hover{background:#F3F1EC}.fx2-sug small{color:#5B6680}
.fx2-chg{border:1px solid #DCD7CC;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.fx2-dl{list-style:none;margin:0;padding:0}.fx2-dl button{display:grid;grid-template-columns:11px minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;border:0;border-top:1px solid #EEEAE3;background:none;padding:8px 2px;font:inherit;font-size:14px;color:#13224A;cursor:pointer;text-align:left}
.fx2-dl li:first-child button{border-top:0}.fx2-dl i{display:block;width:11px;height:11px;border-radius:3px}.fx2-dl small{color:#5B6680;font-size:12.5px;white-space:nowrap}
.fx2-days{display:flex;flex-direction:column;gap:2px}.fx2-days .fx1-it i{border-radius:3px}
.fx2-dc{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -14px;padding:0 14px}.fx2-dc::-webkit-scrollbar{display:none}.fx2-dc button{flex:none;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:52px;padding:6px 8px;border-radius:11px;border:1px solid #DCD7CC;background:#fff;font:600 12.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.fx2-dc button[aria-pressed=true]{border-color:#13224A;box-shadow:inset 0 0 0 1px #13224A}.fx2-dc i{display:block;width:30px;height:7px;border-radius:4px}
.fx2-lgd{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:#5B6680}.fx2-lgd span{display:inline-flex;align-items:center;gap:5px}.fx2-lgd i{display:block;width:12px;height:12px;border-radius:3px}
.fx2-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#FFF4D6;color:#6B4C00;font-size:11px;font-weight:700;vertical-align:2px}
.fx2-mo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.fx2-mo b{display:block;font:700 22px/1.15 Geist,system-ui,sans-serif}.fx2-mo span{display:block;font-size:12px;color:#5B6680}
.fx1-m .fx2-reg{grid-template-columns:1fr;gap:12px}.fx1-m .fx2-mapr{margin:0 -14px;border-radius:0}.fx1-m .fx2-inv{grid-template-columns:1fr;padding:18px 16px;margin:0 -2px}.fx1-m .fx2-h2{font-size:20px}.fx1-m .fx2-mo{grid-template-columns:1fr 1fr}
.fx4-h{position:relative;overflow:hidden;background:#0A1524;color:#fff}.fx4-h .fx1-cv{position:relative}
.fx4-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 38%,rgba(8,16,33,.35) 72%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.fx4-top{position:absolute;z-index:2;display:flex;flex-direction:column;gap:12px;align-items:flex-start;pointer-events:none}.fx4-top *{pointer-events:auto}
.fx4-ti h1{margin:0;color:#fff;font:700 40px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.02em}.fx4-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.fx4-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.fx4-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.28;font-weight:650;text-shadow:0 1px 8px rgba(0,0,0,.45)}
.fx4-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;background:rgba(10,20,40,.74);color:#fff;border:1px solid rgba(255,255,255,.22);font-weight:500;line-height:1.3}.fx4-pl i{display:block;width:9px;height:9px;border-radius:50%;flex:none}
.fx4-ou{position:absolute;z-index:2}
.fx4-pu{display:flex;gap:8px;flex-wrap:nowrap}.fx4-pu button{flex:none;display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.fx4-pu button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.fx4-pn{overflow:hidden;text-overflow:ellipsis;min-width:0}.fx4-m .fx4-pu button:first-child .fx4-pn{max-width:118px}
.fx4-lg{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:12px;line-height:1.4}.fx4-lgc{display:inline-flex;border-radius:3px;overflow:hidden}.fx4-lgc i{display:block;width:13px;height:8px}
.fx4-lga{display:inline-flex;align-items:center;gap:4px;margin-left:6px}.fx4-lga i{display:block;width:8px;height:8px;border-radius:50%}
.fx4-d .fx4-top{left:max(28px,calc((100vw - 1320px)/2 + 22px));top:26px;right:470px}
.fx4-d .fx4-ou{right:450px;top:18px}
.fx4-d .fx4-sb{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;padding:10px max(22px,calc((100vw - 1320px)/2 + 22px));padding-right:440px;background:linear-gradient(0deg,rgba(8,16,30,.9),rgba(8,16,30,.6));color:#C8D2E2}
.fx4-d .fx4-pn{position:absolute;right:max(16px,calc((100vw - 1320px)/2 + 16px));top:18px;bottom:18px;width:400px;z-index:3;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.3)}
.fx4-pn .fx2-c{border:0;border-radius:0}.fx4-pn .fx2-c+.fx2-c{border-top:1px solid #EEEAE2}.fx4-pn .fx2-inv{margin:0;border-radius:16px;display:flex;flex-direction:column;gap:18px;padding:24px}.fx4-d .fx4-pn.fx4-pc{bottom:auto;background:transparent;box-shadow:0 8px 30px rgba(0,0,0,.35)}
.fx4-m .fx4-top{left:16px;right:16px;top:16px;gap:10px}.fx4-m .fx4-ti h1{font-size:30px}.fx4-m .fx4-ti p{font-size:12.5px;margin-top:3px}.fx4-m .fx4-vd b{font-size:18px;width:100%}
.fx4-m .fx4-gr{height:250px}.fx4-m .fx4-ou{right:12px;top:auto;bottom:86px}
.fx4-m .fx4-bas{position:absolute;left:0;right:0;bottom:34px;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.fx4-m .fx4-bas::-webkit-scrollbar{display:none}.fx4-m .fx4-pu button{height:40px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.fx4-sh{position:relative;z-index:3;margin-top:-24px;background:#fff;color:#13224A;border-radius:18px 18px 0 0;box-shadow:0 -6px 18px rgba(0,0,0,.25);padding-bottom:6px}
.fx4-sh::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.fx4-sh .fx4-lg{padding:8px 16px 0;color:#5B6680;font-size:11.5px}.fx4-sh .fx2-c{border:0;border-radius:0;padding:14px 16px}.fx4-sh .fx2-c+.fx2-c{border-top:1px solid #EEEAE2}.fx4-sh .fx2-inv{margin:12px 14px 6px}
.fx4-d .fx4-sb .fx4-lg{color:#C8D2E2;margin-left:auto;flex:1 1 320px;justify-content:flex-end;min-width:0}
.fx4-d.fx4-pnf .fx4-sb{padding-right:max(22px,calc((100vw - 1320px)/2 + 22px))}.fx4-d.fx4-pnf .fx4-ou{right:max(140px,calc((100vw - 1240px)/2 + 124px))}.fx4-d.fx4-pnf .fx4-top{right:max(300px,calc((100vw - 1240px)/2 + 290px))}`;
  const css2 = () => { if (document.getElementById('fx2-css')) return; const st = document.createElement('style'); st.id = 'fx2-css'; st.textContent = CSS2; document.head.appendChild(st); };
  const ICO_LOC = html`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  const ICO_PIN = html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  const ICO_MONDE = html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>`;
  const ICO_Q = html`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#AEBBD0" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>`;
  let CACHE = null, DEPS = null;

  return function Feux() {
    const pnF = E.usePnx('feux', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J0, setJ] = useState(null), [err, setErr] = useState(false), [Pm, setPm] = useState(null), [geo, setGeo] = useState(null), [fond, setFond] = useState(null), [ZD, setZD] = useState(null), [dep, setDep] = useState(DEPS);
    const [lieu, setLieu] = useState(() => (E.ville && E.ville()) || null), [jour, setJour] = useState(0), [selR, setSelR] = useState(null), [selF, setSelF] = useState(null), [cibleR, setCibleR] = useState(null), [cibleF, setCibleF] = useState(null);
    const [rep, setRep] = useState(true);   // noms affichés à chaque visite : masqués, le choix ne revient plus tout seul la fois suivante (audit du 16/12)
    // panneau fermé ou rouvert (ordinateur) : la carte du haut se recadre sur la place libre (marge de droite 40 px au lieu de 440)
    useEffect(() => { if (mob) return; setCibleR(c => c ? { ...c, k: Date.now(), ins: [150, pnF ? 40 : 440, 60, 40] } : c); }, [pnF]);
    useEffect(() => { try { localStorage.removeItem('emb-feux-reperes'); } catch (e) { /* navigation privée */ } }, []);   // ancien choix gardé : effacé
    const [cDanger, setCDanger] = useState(true), [cPts, setCPts] = useState(true), [ages, setAges] = useState([true, true, true, true]), [D, setD] = useState([]), [al, setAl] = useState(false), [q, setQ] = useState(''), [C, setC] = useState(null), [geoMsg, setGeoMsg] = useState(''), [vH, setVH] = useState('v');
    const cases = useRef(new Map()), refR = useRef(null), refF = useRef(null);
    const v = J0 && J0.maj ? '?v=' + J0.maj.replace(/\D/g, '') : '', get = f => fetch(E.img('feux', f) + v, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
    useEffect(() => { css(); css2(); const t0 = document.title; document.title = 'Feux de forêt · Embellie'; E.charge('feux').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; }; }, []);
    const chemins = g => { const L = []; for (const ft of g.features) { const gm = ft.geometry, PP = gm.type === 'Polygon' ? [gm.coordinates] : gm.coordinates; const q2 = new Path2D(); for (const p of PP) for (const r of p) r.forEach(([lo, la], i) => i ? q2.lineTo(lo, MY(la)) : q2.moveTo(lo, MY(la))); L.push({ ft, p: q2 }); } return L; };
    useEffect(() => { if (!J0) return;
      // ordre : petits fichiers utiles en haut de page d'abord (danger autour de la ville, contours), puis les points chauds et le fond du monde
      get('zone_danger.json').then(setZD).catch(e => { console.warn(e); setZD(false); });
      get('geo_europe.json').then(g => setFond(chemins(g).map(x => x.p))).catch(e => console.warn(e));
      get('points_monde.json').then(d => setPm((d.p || []).sort((a, b) => b[3] - a[3]))).catch(e => { console.warn(e); setPm(false); });
      // pays du monde (sert seulement à nommer le pays des foyers) : geo_monde.json, sinon l'ancien chemin du cache ; à défaut, foyers sans pays
      get('geo_monde.json').catch(() => get('cache/geo/pays_monde_110m.json')).then(setGeo).catch(e => { console.warn(e); setGeo(false); });
      if (!DEPS) get('geo_fr.json').then(g => { DEPS = chemins(g).map(({ ft, p }) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9, sx = 0, sy = 0, n = 0; const gm = ft.geometry, PP = gm.type === 'Polygon' ? [gm.coordinates] : gm.coordinates;
        for (const pp of PP) for (const [lo, la] of pp[0]) { a = Math.min(a, lo); c = Math.max(c, lo); b = Math.min(b, la); d = Math.max(d, la); sx += lo; sy += la; n++; } return { code: ft.properties.code, nom: ft.properties.nom, p, b: [a, b, c, d], la: sy / n, lo: sx / n }; }); setDep(DEPS); }).catch(e => console.warn(e)); }, [J0]);
    const onVue = ({ z, b }) => { if (z < 45 || !J0 || !J0.proches) return; const Q = J0.proches, set = new Set(Q.cases || []), want = [];
      for (let la = Math.floor(b[1] / 5) * 5; la <= b[3]; la += 5) for (let lo = Math.floor(b[0] / 5) * 5; lo <= b[2]; lo += 5) { const k = la + '_' + lo; if (set.has(k) && !cases.current.has(k)) want.push(k); }
      if (!want.length) return; want.forEach(k => cases.current.set(k, null));
      Promise.all(want.map(k => get(`${Q.dossier || 'zones'}/${k}.json`).then(t => cases.current.set(k, (t.p || []).map(p => [p[0], p[1], p[2], p[3], p[3], p[4]]))).catch(() => cases.current.delete(k)))).then(() => setD([...cases.current.values()].filter(Boolean).flat().sort((a, b) => b[3] - a[3]))); };
    if (err) return html`<main class="fx1"><div class="fx1-in"><p class="fx1-mu">Les données des feux de forêt ne se chargent pas : données indisponibles pour l’instant. Reviens dans un moment.</p></div></main>`;
    if (!J0) return html`<main class="fx1"><div class="fx1-in"><p class="fx1-mu">Chargement des feux de forêt…</p></div></main>`;
    // ---------- données
    const cent = {}; (dep || []).forEach(d => { cent[d.code] = [d.la, d.lo]; });
    const J = J0;
    const now = Date.now(), dt = J.maj ? Math.max(0, (now - Date.parse(J.maj)) / 6e4) : 0, Mo = J.monde || {}, F = J.france || {}, S = J.surfaces || {}, an = +(J.date || '2026').slice(0, 4), CL = J.classes || [];
    const sansFeux = !J.proches || (J.erreurs || []).includes('feux') || Pm === false, sansDanger = (J.erreurs || []).includes('danger') || !F.deps;
    const P = Pm || [], Dd = D;
    if (Pm && geo !== null && (!CACHE || CACHE.P !== Pm || CACHE.simJ !== J0)) CACHE = { P: Pm, L: incidents(Pm, Mo.grands, paysDe(geo)), simJ: J0 };
    const INC0 = CACHE && CACHE.P === Pm ? CACHE.L : (Mo.grands || []).map(g => ({ ...g, nom: g.pres, mn: null, c: [] })), INC = INC0;
    const majL = J0.maj ? `${jP(Date.parse(J0.maj))}, ${hP(Date.parse(J0.maj))}` : '—';
    const dates = (F.jours || []).map(x => x.date), cl = n => CL[n] || { nom: '—', c: '#DDD' };
    const nivDe = f => { const i = CL.findIndex(c => c.fwi_max == null || f < c.fwi_max); return i < 0 ? CL.length - 1 : i; };
    const depC = {}; (F.deps || []).forEach(d => { depC[d.code] = d; });
    const dg = cDanger && dep && !sansDanger ? dep.filter(d => depC[d.code]).map(d => ({ p: d.p, c: cl(depC[d.code].niv[jour]).c })) : null;
    const nomsDep = dep ? dep.map(d => ({ nom: d.nom, la: d.la, lo: d.lo })) : null;
    const BX_FR = [-5.2, 40.7, 10.3, 51.3];
    // ---------- le lieu : danger sur 7 jours (point de grille le plus proche, sinon le département)
    const serie = (() => { if (!lieu) return null;
      if (ZD && ZD.pts) { let b = null, bd = 1e9; for (const p of ZD.pts) { const d = dist(lieu.la, lieu.lo, p[0], p[1]); if (d < bd) { bd = d; b = p; } } if (b && bd < 45) return b[3]; }
      return lieu.dep && depC[lieu.dep] ? depC[lieu.dep].fwi : null; })();
    const nivL = serie ? serie.map(nivDe) : null;
    const phrase = (() => { if (!nivL) return ''; const n0 = nivL[0], mx = Math.max(...nivL), kx = nivL.indexOf(mx), mn = Math.min(...nivL.slice(1)), sec = F.secheresse && F.secheresse.mot;
      const k1 = nivL.findIndex(x => x !== n0); let t;
      if (k1 < 0) t = `Danger ${cl(n0).nom} toute la semaine`;
      else if (mx > n0) t = `Danger ${cl(n0).nom} aujourd’hui, qui monte à ${cl(mx).nom} ${jourL(dates[kx], kx)}`;
      else t = k1 === 1 ? `Danger ${cl(n0).nom} aujourd’hui, puis ${cl(nivL[1]).nom} dès demain` : `Danger ${cl(n0).nom} jusqu’à ${jourL(dates[k1 - 1], k1 - 1)}, puis ${cl(nivL[k1]).nom}`;
      return t + (sec ? `${NB}: ${sec}.` : '.'); })();
    // près de chez toi : incidents et points chauds à moins de 50 km
    // haut immersif : marges de la carte cachées par le texte (en haut) et la feuille ou le panneau (en bas / à droite)
    const INS = mob ? [214, 14, 92, 14] : [150, pnF ? 40 : 440, 60, 40];   // panneau fermé : plus de marge à droite
    const R50 = 50, incP = lieu ? INC.map(x => ({ ...x, d: dist(lieu.la, lieu.lo, x.la, x.lo) })).filter(x => x.d < R50 + 10).sort((a, b) => a.d - b.d) : [];
    const ptsP = lieu ? P.map(p => ({ p, d: dist(lieu.la, lieu.lo, p[0], p[1]) })).filter(x => x.d < R50 && !incP.some(i => dist(i.la, i.lo, x.p[0], x.p[1]) < 8)).sort((a, b) => a.d - b.d) : [];
    const ptsLoin = lieu && !incP.length && !ptsP.length ? P.reduce((b, p) => { const d = dist(lieu.la, lieu.lo, p[0], p[1]); return !b || d < b.d ? { p, d } : b; }, null) : null;
    const boiteR = lieu ? [lieu.lo - .78 / Math.cos(lieu.la * Math.PI / 180), lieu.la - .62, lieu.lo + .78 / Math.cos(lieu.la * Math.PI / 180), lieu.la + .62] : null;
    const zoomInc = (q2, set, setC2, ref) => { set(q2); const r = Math.max(.16, Math.sqrt(q2.km2 || 1) / 111 * 2.4 + .06); setC2({ k: Date.now(), b: [q2.lo - r / Math.cos(q2.la * Math.PI / 180), q2.la - r, q2.lo + r / Math.cos(q2.la * Math.PI / 180), q2.la + r], mg: .75, ins: ref === refR ? INS : undefined });
      if (mob && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const ages0 = html`<div class="fx1-lg">${AGES.map(a => html`<span><i style=${`background:${a[1]}`}></i>${a[2]}</span>`)}<span>taille : puissance</span></div>`;
    const togRep = html`<div class="fx1-ou">${E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'fx1-tg', detail: 'les noms des villes, des départements et des feux', alerte: true })}</div>`;
    // ---------- fiche d'un incendie (comme V1)
    const fiche = (q2, fermer) => { const Cc = q2.c || [], n = [0, 0, 0, 0]; Cc.forEach(p => { n[ageI(p[3] + dt)] += p[5]; }); const tot = n.reduce((a, b) => a + b, 0) || 1, mn = ok(q2.mn) ? q2.mn + dt : null, mx = ok(q2.mx) ? q2.mx + dt : null;
      const vif = n[0] / tot, etat = mn == null ? null : mn < 360 && vif > .2 ? ['#FDE3E0', '#A5180B', 'Encore actif au dernier passage satellite', `${Math.round(vif * 100)}${NB}% des détections ont moins de 6${NB}h.`]
        : mn < 720 ? ['#FFF0DB', '#8A4B00', 'Actif ces dernières heures', 'Encore vu dans la journée, plus calme depuis.'] : ['#EEF1F6', '#4A5875', 'Plus détecté depuis 12 h ou plus', 'Il peut être éteint, sous les nuages ou entre deux passages de satellite.'];
      const pMax = Cc.reduce((b, p) => !b || p[2] > b[2] ? p : b, null), dg2 = q2.region && depC[(dep || []).find(d => d.nom === q2.region)?.code];
      return html`<div class="fx1-sec"><div class="fx1-fh"><div><p class="fx1-st" style="margin:0 0 3px">Incendie</p><h2>${nomInc(q2)}</h2><p>${[q2.region, q2.pays].filter(Boolean).join(' · ') || '—'}${lieu ? ` · à ${ent(dist(lieu.la, lieu.lo, q2.la, q2.lo))}${NB}km ${dirV(lieu.la, lieu.lo, q2.la, q2.lo)} de ${lieu.nom}` : ''}</p></div>
        <button type="button" class="fx1-x" aria-label="Fermer la fiche" onClick=${fermer}>×</button></div></div>
      ${etat && html`<div class="fx1-sec"><div class="fx1-et" style=${`background:${etat[0]};color:${etat[1]}`}><i></i><div><b>${etat[2]}</b><span>${etat[3]}</span></div></div></div>`}
      <div class="fx1-sec"><div class="fx1-k"><div><span>Surface en feu</span><b>≈${NB}${surf(q2.km2)}</b><em>estimée d’après les détections</em></div><div><span>Puissance</span><b>${ent(q2.frp)}${NB}MW</b><em>chaleur émise (FRP)</em></div>
        <div><span>Dernière détection</span><b style="font-size:18px">${mn != null ? ilya(mn) : '—'}</b><em>${mn != null ? hP(now - mn * 6e4) + ', heure de Paris' : ''}</em></div><div><span>Première détection</span><b style="font-size:18px">${mx != null ? ilya(mx) : '—'}</b><em>${ent(q2.n)} détection${q2.n > 1 ? 's' : ''}</em></div>
        ${dg2 && html`<div style="grid-column:1/-1"><span>Danger d’incendie dans le département</span><b style="font-size:17px"><i style=${`display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:7px;background:${cl(dg2.niv[0]).c}`}></i>${MAJ1(cl(dg2.niv[0]).nom)} aujourd’hui</b><em>${dg2.niv[1] > dg2.niv[0] ? `${cl(dg2.niv[1]).nom} demain` : dg2.niv[1] < dg2.niv[0] ? `en baisse demain (${cl(dg2.niv[1]).nom})` : `toujours ${cl(dg2.niv[1]).nom} demain`}</em></div>`}</div></div>
      ${Cc.length > 0 && html`<div class="fx1-sec"><p class="fx1-st">Détections selon leur âge</p><div class="fx1-act">${n.map((k, i) => k ? html`<i style=${`width:${k / tot * 100}%;background:${AGES[i][1]}`} title=${AGES[i][2]}></i>` : null)}</div>
        <div class="fx1-al">${n.map((k, i) => html`<span><i style=${`background:${AGES[i][1]}`}></i>${AGES[i][2]} : ${ent(k)}</span>`)}</div>
        ${pMax && html`<p class="fx1-mu" style="margin-top:8px">Foyer le plus intense : ${ent(pMax[2])}${NB}MW, vu ${ilya(pMax[3] + dt)}.</p>`}</div>`}
      <div class="fx1-sec"><p class="fx1-mu">Pas encore sur la fiche : nom officiel, contour du feu, évacuations, vent sur place. Surface estimée d’après le nombre de détections (≈${NB}0,14${NB}km² chacune) : un ordre de grandeur. Suivez toujours les consignes des pompiers et de la préfecture.</p></div>`; };
    const ligneInc = (q2, onC, ref) => { const m = ok(q2.mn) ? q2.mn + dt : null; return html`<li><button type="button" onClick=${() => onC(q2)}><i style=${`background:${m != null ? AGES[ageI(m)][1] : '#FF8A1A'}`}></i>
      <span><b>${nomInc(q2)}</b><small>${[q2.d != null && lieu ? `${Math.round(q2.d)}${NB}km ${dirV(lieu.la, lieu.lo, q2.la, q2.lo)}` : null, q2.region].filter(Boolean).join(' · ') || q2.pays || ''}</small></span>
      <span class="r"><b>${surf(q2.km2)}</b><small>${m != null ? `vu ${ilya(m)}` : `${ent(q2.frp)}${NB}MW`}</small></span></button></li>`; };

    // ================= 1. Autour de chez toi =================
    const choisit = l => { setLieu(l); setSelR(null); setCibleR(null); setQ(''); };
    const proche = (L, la, lo) => { let b = null, d0 = 1e9; for (const c of L) { const d = (c[3] - la) ** 2 + ((c[4] - lo) * Math.cos(la * Math.PI / 180)) ** 2; if (d < d0) { d0 = d; b = c; } } return b; };
    const enCommune = c => ({ nom: c[0], id: c[1], dep: c[2], la: c[3], lo: c[4] });
    const parPosition = () => { if (!navigator.geolocation) { setGeoMsg('Ton navigateur ne donne pas ta position : tape ta commune.'); return; } setGeoMsg('Recherche de ta position…');
      navigator.geolocation.getCurrentPosition(pos => communes().then(L => { const b = proche(L, pos.coords.latitude, pos.coords.longitude); if (b) { setGeoMsg(''); choisit(enCommune(b)); } }), () => setGeoMsg('Position refusée ou introuvable : tape ta commune.'), { timeout: 10000, maximumAge: 6e5 }); };
    const sug = C && q.trim().length >= 2 ? (() => { const n = norm(q.trim()); return C.filter(c => norm(c[0]).startsWith(n)).sort((a, b) => (b[5] || 0) - (a[5] || 0)).slice(0, 6); })() : [];
    const invite = html`<section class="fx2-inv" aria-label="Choisir ma commune"><div><h2>Le risque d’incendie près de chez toi</h2><p>Choisis ta commune : danger des 7 prochains jours, feux repérés par satellite à moins de 50${NB}km${ALERTE_FEUX ? ', et une alerte si un feu se déclare près de toi' : ''}.</p></div>
      <div><button type="button" class="fx2-geo" onClick=${parPosition}>${ICO_LOC}Utiliser ma position</button>
        <div class="fx2-q">${ICO_Q}<input type="search" placeholder="Ou tape ta commune" value=${q} onFocus=${() => communes().then(setC).catch(() => {})} onInput=${e => { setQ(e.target.value); if (!C) communes().then(setC).catch(() => {}); }} aria-label="Ta commune"/>
          ${sug.length > 0 && html`<ul class="fx2-sug">${sug.map(c => html`<li><button type="button" onClick=${() => choisit(enCommune(c))}><span>${c[0]}</span><small>${c[2]}</small></button></li>`)}</ul>`}</div>
        ${geoMsg && html`<p style="margin-top:8px;font-size:13px">${geoMsg}</p>`}</div></section>`;
    const n0 = nivL ? nivL[0] : null;
    const carteDanger = lieu && html`<div class="fx2-c"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div><p class="fx1-st" style="margin:0">Risque d’incendie</p><h3>Autour de ${lieu.nom}</h3></div><button type="button" class="fx2-chg" onClick=${() => { setLieu(null); setSelR(null); }}>Changer</button></div>
      ${nivL ? html`<div class="fx2-auj"><span class="fx2-nv" style=${`background:${cl(n0).c};color:${encre(cl(n0).c)}`}>${MAJ1(cl(n0).nom)}</span><small>aujourd’hui<br/>indice forêt-météo ${fr(Math.round(serie[0] * 10) / 10)}</small></div>
        <p class="fx2-ph">${phrase}</p>
        <div class="fx2-7" role="group" aria-label="Danger des 7 jours">${nivL.map((k, i) => html`<button type="button" aria-pressed=${jour === i} onClick=${() => setJour(i)} title=${`${jourL(dates[i], i)} : ${cl(k).nom}`}><span>${jourC(dates[i] || '', i)}</span><i style=${`background:${cl(k).c}`}></i><small>${cl(k).nom}</small></button>`)}</div>`
        : html`<p class="fx2-ph">${sansDanger || ZD === false ? 'Danger d’incendie : données indisponibles pour l’instant.' : ZD === null ? 'Calcul du danger…' : 'Le danger d’incendie n’est calculé qu’en France, en Belgique, au Luxembourg et en Suisse.'}</p>`}
      ${ALERTE_FEUX && html`<div style="margin-top:14px"><button type="button" class="fx1-btn" onClick=${() => setAl(true)}>${ICO_CL}Prévenez-moi d’un feu à moins de 20${NB}km</button>
        ${!al && html`<p class="fx1-mu" style="margin-top:6px">Dès qu’un satellite repère un point chaud près de ${lieu.nom}, et quand le danger devient élevé.</p>`}</div>`}</div>`;
    const Hr = mob ? 330 : 470;
    const carteR = lieu && html`<div class="fx2-mapr" ref=${refR}><${Carte} fond=${fond} P=${cPts ? P : []} D=${cPts ? Dd : []} dt=${dt} cible=${cibleR || { k: 'r' + lieu.la, b: boiteR, mg: .95 }} inc=${incP.slice(0, 6)} sel=${selR} onSel=${x => zoomInc(x, setSelR, setCibleR, refR)} rep=${rep} ville=${lieu} ages=${ages} onVue=${onVue} H=${Hr} dg=${dg} cercle=${R50} nomsDep=${nomsDep}/>
      ${togRep}<div class="fx1-lg"><span>danger ${jourL(dates[jour] || '', jour)}</span>${CL.slice(0, 5).map(c => html`<span><i style=${`background:${c.c};border-radius:2px`}></i>${c.nom}</span>`)}</div></div>`;
    const listeR = lieu && html`<div class="fx2-c" style="padding:0">${selR ? fiche(selR, () => { setSelR(null); setCibleR({ k: Date.now(), b: boiteR, mg: .95 }); }) : html`<div class="fx1-sec"><p class="fx1-st">Près de chez toi · moins de ${R50}${NB}km, dernières 24${NB}h</p>
      ${sansFeux ? html`<div class="fx1-et" style="background:#EEF1F6;color:#4A5875"><i></i><div><b>Points chauds : données indisponibles</b><span>La source satellite (NASA FIRMS) n’a pas répondu au dernier calcul.</span></div></div>`
        : incP.length || ptsP.length ? html`<ul class="fx1-li">${incP.map(x => ligneInc(x, y => zoomInc(y, setSelR, setCibleR, refR)))}${ptsP.slice(0, 4).map(x => { const m = x.p[3] + dt; return html`<li><button type="button" style="cursor:default"><i style=${`background:${AGES[ageI(m)][1]}`}></i><span><b>Point chaud isolé</b><small>${Math.round(x.d)}${NB}km ${dirV(lieu.la, lieu.lo, x.p[0], x.p[1])}</small></span><span class="r"><b>${ent(x.p[2])}${NB}MW</b><small>vu ${ilya(m)}</small></span></button></li>`; })}</ul>`
        : html`<p class="fx1-mu" style="font-size:14px;color:#13224A">Aucun point chaud repéré par satellite à moins de ${R50}${NB}km de ${lieu.nom} ces dernières 24${NB}h.</p>${ptsLoin && html`<p class="fx1-mu" style="margin-top:6px">Le plus proche : à ${ent(ptsLoin.d)}${NB}km ${dirV(lieu.la, lieu.lo, ptsLoin.p[0], ptsLoin.p[1])}, vu ${ilya(ptsLoin.p[3] + dt)}.</p>`}`}</div>
      <div class="fx1-sec"><p class="fx1-mu">Un point chaud n’est pas forcément un incendie : brûlage agricole, feu de jardin, usine. En cas de feu, appelez le 18 ou le 112.</p></div>`}</div>`;

    // ================= 2. En France =================
    const jF = (F.jours || [])[jour] || {}, depsJ = (F.deps || []).slice().sort((a, b) => b.fwi[jour] - a.fwi[jour]);
    const incF = INC.filter(x => x.lo >= -5.5 && x.lo <= 9.8 && x.la >= 41.2 && x.la <= 51.3 && (x.pays || '').startsWith('France')).slice(0, 8);
    const seuleH = !lieu; // sans ville, la carte du haut montre déjà la France : la section n'en refait pas une, elle la pilote
    const zDep = code => { const d = (dep || []).find(x => x.code === code); if (!d) return; if (seuleH) { setSelR(null); setCibleR({ k: Date.now(), b: d.b, mg: .8, ins: INS }); if (refR.current) refR.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } setSelF(null); setCibleF({ k: Date.now(), b: d.b, mg: .8 }); if (mob && refF.current) refF.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const zIncF = y => seuleH ? zoomInc(y, setSelR, setCibleR, refR) : zoomInc(y, setSelF, setCibleF, refF);
    const Hf = mob ? Math.round(Math.min(470, Math.max(380, innerHeight * .52))) : Math.round(Math.min(640, Math.max(520, innerHeight - 220)));
    const carteF = html`<div class="fx1-cw" ref=${refF}><${Carte} fond=${fond} P=${cPts ? P : []} D=${cPts ? Dd : []} dt=${dt} cible=${cibleF || { k: 'f', b: BX_FR, mg: .97 }} inc=${incF} sel=${selF} onSel=${x => zoomInc(x, setSelF, setCibleF, refF)} rep=${rep} ville=${lieu} ages=${ages} onVue=${onVue} H=${Hf} dg=${dg} nomsDep=${nomsDep}/>
      ${togRep}${cPts ? ages0 : html`<div class="fx1-lg"><span>danger d’incendie, ${jourL(dates[jour] || '', jour)}</span></div>`}</div>`;
    const jourItem = (k, i) => html`<button type="button" class="fx1-it" aria-pressed=${jour === i} onClick=${() => setJour(i)}><i style=${`background:${cl(k.niv_max).c}`}></i>${i === 0 ? 'Aujourd’hui' : MAJ1(jourL(k.date, i)) + ' ' + (+k.date.slice(8, 10))}</button>`;
    const menuF = html`<aside class="fx1-me"><div><p class="fx1-gt">Jour (danger prévu)</p><div class="fx2-days">${(F.jours || []).map(jourItem)}</div></div>
      <div><p class="fx1-gt">Sur la carte</p><button type="button" class=${'fx1-it' + (cDanger ? '' : ' off')} aria-pressed="false" onClick=${() => setCDanger(!cDanger)}><i style="background:#F1953C;border-radius:3px"></i>Danger par département</button>
        <button type="button" class=${'fx1-it' + (cPts ? '' : ' off')} aria-pressed="false" onClick=${() => setCPts(!cPts)}><i style="background:#FF3B1F"></i>Points chauds 24 h</button>
        <button type="button" class=${'fx1-it' + (rep ? '' : ' off')} aria-pressed="false" onClick=${() => setRep(!rep)}><i style="background:#fff;border:2px solid #13224A;box-sizing:border-box"></i>Noms et repères</button></div>
      <div><p class="fx1-gt">Âge des points</p>${AGES.map((a, i) => html`<button type="button" class=${'fx1-it' + (ages[i] ? '' : ' off')} aria-pressed="false" onClick=${() => setAges(ages.map((x, k) => k === i ? !x : x))}><i style=${`background:${a[1]}`}></i>${a[2]}</button>`)}</div>
      <div><p class="fx1-gt">Danger</p><div class="fx2-lgd" style="flex-direction:column;gap:5px">${CL.map(c => html`<span><i style=${`background:${c.c}`}></i>${c.nom}</span>`)}</div></div></aside>`;
    const chipsF = html`<div class="fx2-dc" role="group" aria-label="Jour">${(F.jours || []).map((k, i) => html`<button type="button" aria-pressed=${jour === i} onClick=${() => setJour(i)}>${jourC(k.date, i)}<i style=${`background:${cl(k.niv_max).c}`}></i></button>`)}</div>
      <div class="fx1-chips" role="group" aria-label="Couches"><button type="button" aria-pressed=${cDanger} onClick=${() => setCDanger(!cDanger)}>Danger</button><button type="button" aria-pressed=${cPts} onClick=${() => setCPts(!cPts)}>Points chauds</button></div>`;
    const panneauF = html`<div class="fx1-pn" style=${mob || seuleH ? '' : `max-height:${Hf}px`}>${selF && !seuleH ? fiche(selF, () => { setSelF(null); setCibleF({ k: Date.now(), b: BX_FR, mg: .97 }); }) : html`
      <div class="fx1-sec"><p class="fx1-st">En France, ${jourL(jF.date || '', jour)}</p>${sansDanger ? html`<p class="fx1-mu">Danger d’incendie : données indisponibles.</p>` : html`<div class="fx1-k">
        <div style="grid-column:1/-1"><span>Danger au plus fort</span><b><i style=${`display:inline-block;width:13px;height:13px;border-radius:4px;margin-right:8px;background:${cl(jF.niv_max).c}`}></i>${MAJ1(cl(jF.niv_max).nom)}</b><em>${jF.dep_max ? `${/^[AEIOUYÉH]/.test(jF.dep_max) ? 'en ' : 'dans le département '}${jF.dep_max}` : ''}</em></div>
        <div><span>Départements</span><b>${ok(jF.n_eleve) ? jF.n_eleve : '—'}</b><em>en danger élevé ou plus</em></div><div><span>Points chauds 24 h</span><b>${sansFeux ? '—' : ok(F.feux_n) ? ent(F.feux_n) : '—'}</b><em>${sansFeux ? 'données indisponibles' : `hors ${F.sources_fixes || 0} sites industriels`}</em></div>
        <div style="grid-column:1/-1"><span>Sécheresse des sols</span><b style="font-size:16px">${F.secheresse ? MAJ1(F.secheresse.mot) : '—'}</b></div></div>`}</div>
      <div class="fx1-sec"><p class="fx1-st">Départements les plus exposés</p><ul class="fx2-dl">${depsJ.slice(0, 6).map(d => html`<li><button type="button" onClick=${() => zDep(d.code)}><i style=${`background:${cl(d.niv[jour]).c}`}></i><span>${d.nom}</span><small>${cl(d.niv[jour]).nom}</small></button></li>`)}</ul></div>
      <div class="fx1-sec"><p class="fx1-st">Incendies suivis en France</p>${sansFeux ? html`<p class="fx1-mu">Données indisponibles.</p>` : incF.length ? html`<ul class="fx1-li">${incF.map(x => ligneInc(lieu ? { ...x, d: dist(lieu.la, lieu.lo, x.la, x.lo) } : x, zIncF))}</ul>`
        : html`<p class="fx1-mu">Pas d’incendie de 12 détections ou plus en France ces dernières 24${NB}h. Les petits points chauds (${ok(F.feux_n) ? ent(F.feux_n) : '—'}) restent sur la carte.</p>`}</div>`}</div>`;
    const france = html`<section aria-label="En France"><h2 class="fx2-h2">En France</h2><p class="fx2-sub">Danger d’incendie prévu sur 7 jours, par département, et feux repérés par satellite · France, Belgique, Luxembourg, Suisse</p>
      <div style="margin-top:12px">${mob ? html`<div style="display:flex;flex-direction:column;gap:10px">${chipsF}${seuleH ? null : carteF}${panneauF}</div>` : seuleH ? html`<div class="fx1-g" style="grid-template-columns:260px minmax(0,1fr)">${menuF}${panneauF}</div>` : html`<div class="fx1-g">${menuF}${carteF}${panneauF}</div>`}</div></section>`;

    // ================= 3. Saison et monde =================
    const sf = S.france, se = S.europe, df = (J.derniers_feux_fr || []).slice(0, 6), pays3 = (Mo.pays || []).slice(0, 3), g0 = (Mo.grands || [])[0];
    const bas = html`<div class="fx1-bas"><div class="fx1-b"><h2>Bilan de la saison en France</h2><p>${sf ? `${ent(sf.ha)}${NB}ha brûlés en ${sf.annee}, pour ${ent(sf.moy_ha)}${NB}ha en moyenne à cette date${sf.rang ? ` (${sf.rang[0] === 1 ? 'année la plus touchée' : sf.rang[0] + 'e année la plus touchée'} sur ${sf.rang[1]})` : ''}.` : 'Données indisponibles.'}</p>
        ${sf && html`<${Cumul} c=${sf} an=${an} W=${mob ? 380 : 620}/>`}<div class="fx1-lgg"><span><svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke="#C4322B" stroke-width="2.6"/></svg>${an}</span><span><svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke="#9AA1B0" stroke-width="1.6" stroke-dasharray="4 3"/></svg>moyenne</span><span><svg width="14" height="9"><rect width="14" height="9" fill="#F3E1CF"/></svg>de la plus faible à la plus forte année</span></div>
        ${se && html`<p class="fx1-mu" style="margin-top:8px">Union européenne : ${ent(se.ha)}${NB}ha en ${se.annee} (moyenne ${ent(se.moy_ha)}${NB}ha). Source : GWIS / EFFIS (Copernicus).</p>`}
        <p class="fx1-st" style="margin-top:14px">Derniers feux cartographiés (EFFIS)</p>${df.length ? html`<${StTab} tetes=${['Commune', 'Département', 'Date', 'Surface']} al=${['l', 'l', 'r', 'r']} lignes=${df.map(x => [x.commune, x.dep, x.date ? new Date(x.date + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '', ok(x.ha) ? `${ent(x.ha)}${NB}ha` : '—'])}/>` : html`<p class="fx1-mu">Données indisponibles.</p>`}</div>
      <div class="fx1-b" id="fx4-monde"><h2>Dans le monde</h2><p>Points chauds repérés par satellite ces dernières 24${NB}h.</p>${sansFeux || !ok(Mo.n) ? html`<p class="fx1-mu">Données indisponibles.</p>` : html`
        <div class="fx2-mo"><div><b>${ent(Mo.n)}</b><span>points chauds</span></div><div><b>${ok(Mo.n_sud) && Mo.n ? Math.round(Mo.n_sud / Mo.n * 100) + NB + '%' : '—'}</b><span>dans l’hémisphère Sud</span></div>${g0 && html`<div><b>${surf(g0.km2)}</b><span>plus gros foyer, près de ${g0.pres} (${g0.pays})</span></div>`}</div>
        <p class="fx1-st" style="margin-top:14px">Pays les plus touchés</p><ul class="fx2-dl">${pays3.map(p => html`<li><button type="button" style="cursor:default"><i style="background:#FF8A1A;border-radius:50%"></i><span>${p.nom}</span><small>${ent(p.n)} points</small></button></li>`)}</ul>
        <p class="fx1-mu" style="margin-top:8px">${J0.saison === 'calme' ? 'En décembre, la saison des feux est en Afrique au nord de l’équateur (savanes et brûlis) et dans l’hémisphère Sud (été austral).' : ''}</p>`}</div></div>`;
    const comp = html`<${StComp} q=${[['D’où vient le danger d’incendie ?', 'Embellie calcule chaque jour l’indice forêt-météo (FWI, méthode canadienne utilisée par l’Europe) sur une grille de 0,4°, à partir des prévisions de température, d’humidité, de vent et de pluie. Les classes de couleur sont celles du service européen EFFIS. Ce n’est pas la vigilance officielle de Météo-France : suivez toujours les consignes de la préfecture.'],
      ['Qu’est-ce qu’un point chaud ?', 'Un endroit où un satellite (VIIRS) mesure une chaleur anormale, sur une case d’environ 375 m. Plusieurs passages par jour. Ce peut être un incendie, un brûlage agricole ou un site industriel : les usines et torchères connues sont écartées.'],
      ['Comment sont formés les « incendies » ?', 'Embellie réunit les points chauds voisins. À partir de 12 détections, ce foyer est suivi comme un incendie et sa surface en feu est estimée d’après le nombre de détections : un ordre de grandeur, pas un contour officiel.']]}/>`;
    // ---------- haut immersif : la carte de la région (ou de la France) en fond plein cadre, le titre et la réponse en une phrase posés dessus
    const depNom = lieu && lieu.dep && depC[lieu.dep] ? depC[lieu.dep].nom : '';
    const verdict = (() => {
      if (lieu) {
        const fx = sansFeux ? 'Feux repérés par satellite : données indisponibles' : incP.length ? `${incP.length === 1 ? 'Un incendie suivi' : incP.length + ' incendies suivis'} à moins de ${R50}${NB}km de ${lieu.nom}` + (incP[0].d != null ? ` (le plus proche à ${Math.round(incP[0].d)}${NB}km ${dirV(lieu.la, lieu.lo, incP[0].la, incP[0].lo)})` : '')
          : ptsP.length ? `${ptsP.length === 1 ? 'Un point chaud repéré' : ptsP.length + ' points chauds repérés'} à moins de ${R50}${NB}km de ${lieu.nom}` : `Aucun feu repéré à moins de ${R50}${NB}km de ${lieu.nom}`;
        return fx + (nivL ? ` · danger ${cl(nivL[0]).nom} aujourd’hui` : sansDanger || ZD === false ? ' · danger : données indisponibles' : '');
      }
      const j0 = (F.jours || [])[0];
      if (sansDanger || !j0) return 'Feux de forêt en France : le danger d’incendie est indisponible pour l’instant';
      return `France : danger ${cl(j0.niv_max).nom} au plus fort aujourd’hui${j0.dep_max ? ` (${j0.dep_max})` : ''}`;
    })();
    const pastille = (() => {
      if (lieu && nivL && nivL.length > 1) { const su = nivL.slice(1), mx = Math.max(...su), k = su.indexOf(mx) + 1, n0 = nivL[0];
        return { c: cl(mx > n0 ? mx : n0).c, t: `${depNom ? depNom + ' · ' : ''}${mx > n0 ? `danger ${cl(mx).nom} prévu ${jourL(dates[k] || '', k)}` : `pas de hausse prévue d’ici ${jourL(dates[nivL.length - 1] || '', nivL.length - 1)}`}` }; }
      if (!lieu && !sansFeux && ok(F.feux_n)) return { c: '#FF8A1A', t: `${ent(F.feux_n)} point${F.feux_n > 1 ? 's' : ''} chaud${F.feux_n > 1 ? 's' : ''} repéré${F.feux_n > 1 ? 's' : ''} en France en 24${NB}h` };
      return null; })();
    const vers2 = (k, b, mg) => { setVH(k); setSelR(null); setCibleR({ k: Date.now(), b, mg, ins: INS }); };
    const versMonde = () => { const el = document.getElementById('fx4-monde'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const puces = html`<div class="fx4-pu" role="group" aria-label="Carte">
      ${lieu && html`<button type="button" aria-pressed=${vH === 'v'} onClick=${() => vers2('v', boiteR, .95)}>${ICO_PIN}<span class="fx4-pn">${lieu.nom}</span></button>`}
      <button type="button" aria-pressed=${!lieu || vH === 'f'} onClick=${() => vers2('f', BX_FR, .97)}>France</button>
      <button type="button" aria-pressed="false" onClick=${versMonde}>${ICO_MONDE}Monde</button></div>`;
    const legH = html`<p class="fx4-lg"><span class="fx4-lgc">${CL.slice(0, 6).map(c => html`<i style=${`background:${c.c}`} title=${c.nom}></i>`)}</span>danger ${jourL(dates[jour] || '', jour)} : très faible → extrême${cPts && html`<span class="fx4-lga">${AGES.slice(0, 3).map(a => html`<i style=${`background:${a[1]}`}></i>`)}points chauds (rouge : moins de 6${NB}h)</span>`}</p>`;
    const Hh = mob ? Math.round(Math.max(520, Math.min(640, innerHeight * .76))) : Math.round(Math.max(560, Math.min(700, innerHeight - 150)));
    const carteH = html`<${Carte} fond=${fond} P=${cPts ? P : []} D=${cPts ? Dd : []} dt=${dt} cible=${cibleR || (lieu ? { k: 'r' + lieu.la + lieu.lo + (pnF ? 'x' : ''), b: boiteR, mg: .95, ins: INS } : { k: 'f' + (pnF ? 'x' : ''), b: BX_FR, mg: .97, ins: INS })}
      inc=${lieu ? incP.slice(0, 6) : incF} sel=${selR} onSel=${x => zoomInc(x, setSelR, setCibleR, refR)} rep=${rep} ville=${lieu} ages=${ages} onVue=${onVue} H=${Hh} dg=${dg} cercle=${lieu ? R50 : 0} nomsDep=${nomsDep} sombre=${true}
      zm=${mob ? `top:${INS[0] - 4}px;bottom:auto` : pnF ? 'right:max(22px,calc((100vw - 1320px)/2 + 22px));bottom:70px' : 'right:440px;bottom:70px'}/>`;
    const texteH = html`<div class="fx4-top"><div class="fx4-ti"><h1>Feux de forêt</h1><p>${lieu ? `Autour de ${lieu.nom}` : 'En France'} · calcul du ${majL}</p></div>
      <div class="fx4-vd"><b>${verdict}</b>${pastille && html`<span class="fx4-pl"><i style=${`background:${pastille.c}`}></i>${pastille.t}</span>`}</div></div>`;
    const hero = html`<section class=${'fx4-h' + (mob ? ' fx4-m' : ' fx4-d') + (pnF && !mob ? ' fx4-pnf' : '')} ref=${refR} aria-label=${lieu ? `Feux et danger autour de ${lieu.nom}` : 'Feux et danger en France'}>
      ${carteH}<div class="fx4-gr" aria-hidden="true"></div>${texteH}
      <div class="fx4-ou">${E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'fx1-tg', detail: 'les noms des villes, des départements et des feux', alerte: true })}</div>
      ${mob ? html`<div class="fx4-bas">${puces}</div>` : html`<div class="fx4-sb">${puces}${legH}</div>
        <aside class=${'fx4-pn' + (lieu ? '' : ' fx4-pc') + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="feux"/>`}${lieu ? html`${carteDanger}${listeR}` : invite}</aside>${pnF && html`<${E.PnxO} id="feux"/>`}`}</section>`;
    const feuille = mob && html`<div class="fx4-sh">${legH}${lieu ? html`${carteDanger}${listeR}` : invite}</div>`;
    return html`<main class=${'fx1' + (mob ? ' fx1-m' : '')}>${hero}${feuille}<div class="fx1-in">
      ${france}${bas}${comp}</div></main>`;
  };
};
