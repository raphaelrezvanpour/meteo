/* Nouvel An (31/12, Raph) : petit feu d'artifice dans le ciel de la ville, sans texte (retour de Raph : « juste les feux d'artifice »).
   Chargé seulement pendant la fête (app.js, anFete) : aucun poids le reste de l'année. NOUVELAN.pose(ciel, { nuit }) → fonction d'arrêt.
   Un seul canevas derrière les textes ; 30 images/s au plus, en pause hors de l'écran ; animations réduites : rien (app.js). */
(() => {
  const TEINTES = [['#FFC24D', '#FFF0C4'], ['#FF5C7C', '#FFD3DC'], ['#4FB8FF', '#DDF2FF'], ['#A07BFF', '#E9E0FF'], ['#5FE08C', '#DFFFE9'], ['#FF8A3D', '#FFE2C8']], TAU = Math.PI * 2, al = (a, b) => a + Math.random() * (b - a), cl = (x, a, b) => Math.max(a, Math.min(b, x));
  const eclat = {}; const bille = c => { if (eclat[c]) return eclat[c]; const k = eclat[c] = document.createElement('canvas'); k.width = k.height = 32; const g = k.getContext('2d'), d = g.createRadialGradient(16, 16, 0, 16, 16, 16); d.addColorStop(0, '#fff'); d.addColorStop(.18, c); d.addColorStop(.45, c + '55'); d.addColorStop(1, c + '00'); g.fillStyle = d; g.fillRect(0, 0, 32, 32); return k; };
  function pose(hote, o) {
    const cv = document.createElement('canvas'); cv.className = 'an-cv'; cv.setAttribute('aria-hidden', 'true'); hote.appendChild(cv);
    const g = cv.getContext('2d'), jour = !o.nuit; let im = 0, cote = false, lent = 0, W = 0, H = 0, D = 1, P = [], vu = true, fin = false, raf = 0, der = 0, T = 0, tir = .3, F = [];
    const ciel = hote.closest('.vm-ciel') || hote, large = () => ciel.classList.contains('vd-ciel');
    // ordinateur (31/12, retour de Raph : la carte cache le bas du ciel) : ciel libre à gauche de la carte, à droite de « Relevé à… »
    let Z = null; const zone = () => { const e = ciel.querySelector('.vm-rl'), c = ciel.querySelector('.vm-in'), b = hote.getBoundingClientRect(); if (!large() || !e || !c) return null; const R = document.createRange(); R.selectNodeContents(e); const q = [...R.getClientRects()].filter(x => x.width > 1 && x.height > 1 && x.width < c.clientWidth * .9), m = c.getBoundingClientRect(), g0 = Math.max(e.getBoundingClientRect().left, ...q.map(x => x.right), q.length ? 0 : (ciel.querySelector('.vm-t') || e).getBoundingClientRect().right - 10) - b.left + 34, d0 = m.right - b.left - 6, y = (q.length ? (Math.min(...q.map(x => x.top)) + Math.max(...q.map(x => x.bottom))) / 2 : e.getBoundingClientRect().top + 10) - b.top;
      return { g: Math.round(g0), d: Math.round(d0), y: Math.round(y), h: m.top - b.top }; };
    const taille = () => { const r = hote.getBoundingClientRect(); const z = zone(); if (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1 && JSON.stringify(z) === JSON.stringify(Z)) return; W = r.width; H = r.height; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D); cv.style.width = W + 'px'; cv.style.height = H + 'px'; Z = z; };
    const fusee = (x, y, r) => F.push({ x: x + al(-14, 14), y0: H - 62, x1: x, y1: y, t: 0, d: al(.7, .95), r, c: TEINTES[Math.floor(Math.random() * TEINTES.length)] });
    const explose = f => { const n = Math.round((26 + f.r * 1.15) * (lent > 40 ? .5 : 1)), deux = Math.random() < .5 ? TEINTES[Math.floor(Math.random() * TEINTES.length)] : f.c; for (let i = 0; i < n; i++) { const dedans = i % 3 === 0, a = i * 2.39996 + al(-.08, .08), v = f.r * 2.7 * (dedans ? al(.3, .6) : al(.88, 1.05)), c = dedans ? deux : f.c; P.push({ x: f.x1, y: f.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, d: al(1.2, 1.9), c: c[i % 4 ? 0 : 1], s: al(3, 4.8) }); } P.push({ x: f.x1, y: f.y1, vx: 0, vy: 0, t: 0, d: .4, c: f.c[1], s: f.r * 1.3, eclair: 1 }); };
    const image = t => { raf = 0; if (fin) return; if (vu && !document.hidden) raf = requestAnimationFrame(image); const e = (t - der) / 1000; if (e < .03) return; const dt = Math.min(e, .06); der = t; T += dt; lent = cl(lent + (e > .055 ? 1 : -.5), 0, 60);   // appareil lent : moitié moins d'étincelles
      if (!(im++ % 20)) taille(); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = jour ? 'source-over' : 'lighter';
      // programme : 7 s de beaux bouquets, 5 s plus calmes, et ainsi de suite ; après une minute, plus espacé
      if (T > tir) { const beau = T % 12 < 7, L = large(), m = L ? 90 : 34, g0 = (cote = !cote); tir = T + (beau ? al(.45, .85) : al(1.1, 2)) * (T < 60 ? 1 : 1.8);
        // ordinateur : deux fois sur trois dans le ciel libre à gauche de la carte (visible sans défiler), sinon au-dessus du décor
        if (Z && Z.d - Z.g > 80 && Math.random() < .67) fusee(al(Z.g + (Z.d - Z.g) * .4, Z.d - 20), al(Z.h + 30, Z.y + 20), beau ? al(46, 74) : al(28, 42));
        else fusee(beau ? al(m, W - m) : g0 ? al(m, W * .4) : al(W * .6, W - m), H - (L ? al(110, 190) : al(90, 165)), beau ? (L ? al(52, 84) : al(38, 58)) : L ? al(30, 44) : al(22, 32)); }
      for (const f of F) { f.t += dt; const k = cl(f.t / f.d, 0, 1), y = f.y0 + (f.y1 - f.y0) * (1 - (1 - k) * (1 - k)), x = f.x + (f.x1 - f.x) * k; g.globalAlpha = .9 * (1 - k * .4); g.drawImage(bille('#FFD98A'), x - 4, y - 4, 8, 8); g.globalAlpha = .35; g.drawImage(bille('#FFD98A'), x - 2.5, y + 2, 5, 14); if (k >= 1) { f.fini = 1; explose(f); } } F = F.filter(f => !f.fini);
      for (const p of P) { p.t += dt; const k = p.t / p.d; if (k >= 1) continue; if (p.eclair) { const s = p.s * (.6 + k); g.globalAlpha = .5 * (1 - k) * (jour ? .5 : 1); g.drawImage(bille(p.c), p.x - s, p.y - s, s * 2, s * 2); continue; } const fr = Math.exp(-2.6 * dt); p.vx *= fr; p.vy = p.vy * fr + 26 * dt; const ox = p.x, oy = p.y; p.x += p.vx * dt; p.y += p.vy * dt; const a = k < .6 ? 1 : (1 - k) / .4; g.globalAlpha = a * (k > .5 && Math.random() < .3 ? .35 : 1); g.strokeStyle = p.c; g.lineWidth = 1.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(ox - p.vx * .14, oy - p.vy * .14); g.lineTo(p.x, p.y); g.stroke(); const s = p.s * (1 - k * .4); g.drawImage(bille(p.c), p.x - s, p.y - s, s * 2, s * 2); } P = P.filter(p => p.t < p.d);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    const va = () => { if (!fin && vu && !document.hidden && !raf) { der = performance.now(); raf = requestAnimationFrame(image); } };
    const io = new IntersectionObserver(([e]) => { vu = e.isIntersecting; va(); }); const vis = () => va();
    taille(); io.observe(hote); document.addEventListener('visibilitychange', vis);
    return () => { fin = true; if (raf) cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); cv.remove(); };
  }
  window.NOUVELAN = { pose };
})();
