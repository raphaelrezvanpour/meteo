// Page Ciel de nuit (#ciel), disposition B comme Cyclones : grande carte qu'on déplace et qu'on zoome (nuages de la nuit, ou ciel vers le sud à 21 h),
// titre et réponse en une ligne posés dessus, fiche de la nuit à droite (tiroir sur mobile), puis les sections.
// Focus sur la ville choisie (EMB.ville()) : Soleil, Lune et planètes calculés pour sa position dans la page, nuages heure par heure lus dans d/ciel/nuit.json
// (outils/ciel.py : même prévision que la carte et le tableau des villes ; la source des nuages n'est pas choisie ici), heure en cours : satellite (EMB.nuagesObs).
(window.EMB_PAGES = window.EMB_PAGES || {}).ciel = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StChiffres, StBloc, StTab, StComp } = E;
  const ok = v => v != null && isFinite(v);
  // ---- kit mobile commun (neige, aurores, ciel, marées) : largeur réelle, lecture au doigt, étiquettes sans chevauchement, fiches
  // largeur réelle et lecture au doigt : ceux d'app.js (EMB.useW, EMB.useLecture, EMB.Bulle) quand ils existent, sinon un petit équivalent local
  const kW = E.useW ? () => { const r = useRef(null); return [r, E.useW(r)]; } : () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const f = () => r.current && setW(r.current.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const kTx = (t, fs, g) => String(t).length * fs * (g ? .6 : .56);
  // garde les étiquettes qui ne touchent pas la précédente ; l'ancre « start », « end » ou « middle » ; recadrées dans [0, W]
  const kSans = (L, fs, W, gap = 8) => { let fin = -1e9; return L.map(l => { const w = kTx(l.t, fs), a0 = l.anc === 'start' ? l.x : l.anc === 'end' ? l.x - w : l.x - w / 2, a = Math.max(1, Math.min(W - w - 1, a0)); if (a < fin + gap) return null; fin = a + w; return { ...l, x: a, anc: 'start' }; }).filter(Boolean); };
  // toucher, glisser ou survoler : [x en unités du SVG ou null, props à poser sur le <svg>] ; le doigt peut toujours faire défiler la page verticalement
  const kLect = E.useLecture || (() => { const [x, setX] = useState(null), go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal; setX((e.clientX - b.left) * (vb && vb.width ? vb.width / b.width : 1)); };
    return [x, { style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; });
  // la bulle : titre puis lignes [libellé, valeur, couleur]
  const kBulle = (x, W, y, titre, lignes, mob) => E.Bulle ? html`<${E.Bulle} x=${x} W=${W} T=${y} H=${y} titre=${titre} lignes=${lignes.map(l => [l[0], l[2] || null, l[1]])} trait=${false}/>` : kBulleL(x, W, y, titre, lignes, mob);
  const kBulleL = (x, W, y, titre, lignes, mob) => { const f1 = mob ? 13 : 12, f2 = mob ? 15 : 13, lh = mob ? 22 : 19;
    const w = Math.round(Math.max(kTx(titre, f1, 1) + 22, ...lignes.map(l => kTx(l[0], f1) + kTx(l[1], f2, 1) + (l[2] ? 48 : 36)))), h = 28 + lignes.length * lh;
    const bx = x + 12 + w <= W - 2 ? x + 12 : Math.max(2, x - 12 - w);
    return html`<g transform=${`translate(${bx.toFixed(1)} ${y})`} pointer-events="none"><rect width=${w} height=${h} rx="9" fill="#fff" stroke="#DCD6CB" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.14))"/><text x="11" y="19" font-size=${f1} font-weight="700" fill="#13224A">${titre}</text>
      ${lignes.map((l, k) => html`<g transform=${`translate(11 ${28 + k * lh + lh * .62})`}>${l[2] && html`<rect y="-7" width="10" height="4" rx="2" fill=${l[2]}/>`}<text x=${l[2] ? 16 : 0} font-size=${f1} fill="#5D6578">${l[0]}</text><text x=${w - 22} text-anchor="end" font-size=${f2} font-weight="800" fill="#13224A">${l[1]}</text></g>`)}</g>`; };
  // un tableau devenu fiches (mobile) : nom en gras, puis 2-3 valeurs (libellé gris + valeur) ; 8 lignes puis « Voir tout »
  const Fiches = ({ items, max = 8 }) => { const [tout, setTout] = useState(false), L = tout ? items : items.slice(0, max);
    return html`<div class="p1k-fs">${L.map(it => html`<div class="p1k-f"><div class="p1k-ft"><b>${it.t}</b>${it.d != null && it.d !== '' && html`<span class=${'p1k-fd' + (it.dl ? ' p1k-fdl' : '')} style=${it.c ? `color:${it.c}` : ''}>${it.d}</span>`}</div>${it.v && it.v.filter(Boolean).length > 0 && html`<div class="p1k-fv">${it.v.filter(Boolean).map(([l, x]) => html`<span>${l && html`<i>${l}</i>`}${x}</span>`)}</div>`}</div>`)}
      ${items.length > max && html`<button type="button" class="p1k-voir" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; };
  if (!document.getElementById('st-kit-p1')) { const s = document.createElement('style'); s.id = 'st-kit-p1';
    s.textContent = `.p1k-pl{position:relative;contain:inline-size;min-width:0}.p1k-svg{display:block;font-family:Geist,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
@media(max-width:900px){.st-bloc .p1k-pl,.sv-an .p1k-pl{margin-left:-10px;margin-right:-10px}}
.p1k-fs{display:flex;flex-direction:column}.p1k-f{padding:10px 0;border-top:1px solid #E6E2DA}.p1k-f:first-child{border-top:0;padding-top:2px}
.p1k-ft{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.p1k-ft b{font-size:15px;line-height:1.3;color:#13224A}.p1k-fd{font-size:15px;font-weight:700;color:#13224A;white-space:nowrap;font-variant-numeric:tabular-nums}
.p1k-fdl{font-size:13.5px;font-weight:500;color:#5D6578;white-space:normal;text-align:right}
.p1k-fv{display:flex;flex-wrap:wrap;gap:3px 16px;margin-top:4px;font-size:14px;line-height:1.4;color:#13224A;font-variant-numeric:tabular-nums}.p1k-fv span{white-space:nowrap}.p1k-fv i{font-style:normal;font-size:12.5px;color:#5D6578;margin-right:5px}
.p1k-voir{margin-top:8px;align-self:flex-start;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:8px 14px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.p1k-voir:hover{border-color:#13224A}`;
    document.head.appendChild(s); }
  // ---- fin du kit mobile
  // <astro> la nuit pour un lieu, calculée dans la page : Soleil et Lune (formules de J. Meeus, « Astronomical Algorithms », ch. 25 et 47),
  // planètes (éléments orbitaux approchés du JPL, E. M. Standish, valables 1800-2050) ; vérifié contre skyfield (outils/ciel.py) : voir le rapport de la branche.
  // Mêmes règles que outils/ciel.py : nuit noire = Soleil à −18°, planète visible au-dessus de 8° quand le Soleil est sous −8°, pas de 10 min.
  // Ce qui ne dépend pas du lieu (éclat des planètes, constellation, phase de la Lune) reste celui du calcul publié (jour.json).
  const RD = Math.PI / 180, sn = x => Math.sin(x * RD), cs = x => Math.cos(x * RD), n360 = x => ((x % 360) + 360) % 360;
  const FPZ = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' });
  const isoP = ms => { if (ms == null || !isFinite(ms)) return null; const o = {}; for (const p of FPZ.formatToParts(new Date(ms))) o[p.type] = p.value; const z = (o.timeZoneName || 'GMT').replace('GMT', '') || '+00:00'; return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}${z}`; };
  const BOUS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'], bous = az => BOUS[Math.floor((n360(az) + 22.5) / 45) % 8];
  const jdT = ms => (ms / 864e5 + 2440587.5 - 2451545) / 36525;   // siècles juliens depuis J2000 (temps universel ; l'écart TT-UT, ~70 s, est négligé)
  const obl = T => 23.439291 - .0130042 * T;
  const eqAz = (ra, de, ms, la, lo) => { const d = ms / 864e5 + 2440587.5 - 2451545, H = n360(280.46061837 + 360.98564736629 * d + lo) - ra;
    const alt = Math.asin(sn(la) * sn(de) + cs(la) * cs(de) * cs(H)) / RD, az = n360(Math.atan2(sn(H), cs(H) * sn(la) - Math.tan(de * RD) * cs(la)) / RD + 180); return [alt, az]; };
  const eclEq = (l, b, e) => [n360(Math.atan2(sn(l) * cs(e) - Math.tan(b * RD) * sn(e), cs(l)) / RD), Math.asin(sn(b) * cs(e) + cs(b) * sn(e) * sn(l)) / RD];
  // Soleil apparent (Meeus 25, précision ~0,01°)
  const soleilRD = ms => { const T = jdT(ms), L0 = 280.46646 + 36000.76983 * T, M = 357.52911 + 35999.05029 * T, C = (1.914602 - .004817 * T) * sn(M) + .019993 * sn(2 * M) + .000289 * sn(3 * M), Om = 125.04 - 1934.136 * T;
    return eclEq(L0 + C - .00569 - .00478 * sn(Om), 0, obl(T) + .00256 * cs(Om)); };
  // Lune géocentrique (Meeus 47, principaux termes : ~0,05°) puis parallaxe (jusqu'à 1°, indispensable pour le lever et le coucher)
  const LT = [[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],[0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884]];
  const BT = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],[2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794]];
  const luneRD = ms => { const T = jdT(ms), Lp = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T, E = 1 - .002516 * T;
    let l = 0, r = 0, b = 0; for (const [d, m, mp, f, cl, cr] of LT) { const a = d * D + m * M + mp * Mp + f * F, k = Math.abs(m) === 1 ? E : m ? E * E : 1; l += cl * k * sn(a); r += cr * k * cs(a); }
    for (const [d, m, mp, f, cb] of BT) { const k = Math.abs(m) === 1 ? E : m ? E * E : 1; b += cb * k * sn(d * D + m * M + mp * Mp + f * F); }
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
    l += 3958 * sn(A1) + 1962 * sn(Lp - F) + 318 * sn(A2); b += -2235 * sn(Lp) + 382 * sn(A3) + 175 * sn(A1 - F) + 175 * sn(A1 + F) + 127 * sn(Lp - Mp) - 115 * sn(Lp + Mp);
    const [ra, de] = eclEq(Lp + l / 1e6, b / 1e6, obl(T)); return [ra, de, 385000.56 + r / 1000]; };
  const luneAlt = (ms, la, lo) => { const [ra, de, km] = luneRD(ms), [a, az] = eqAz(ra, de, ms, la, lo), p = Math.asin(6378.14 / km) / RD; return [a - p * cs(a), az, Math.asin(1737.4 / km) / RD]; };
  // planètes : éléments [a, e, I, L, ϖ, Ω] à J2000 et leurs variations par siècle (JPL, table 1)
  const KEP = { Mercure: [[.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [3.7e-7, 1.906e-5, -.00594749, 149472.67411175, .16047689, -.12534081]],
    Vénus: [[.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [3.9e-6, -4.107e-5, -7.889e-4, 58517.81538729, .00268329, -.27769418]],
    Terre: [[1.00000261, .01671123, -1.531e-5, 100.46457166, 102.93768193, 0], [5.62e-6, -4.392e-5, -.01294668, 35999.37244981, .32327364, 0]],
    Mars: [[1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [1.847e-5, 7.882e-5, -.00813131, 19140.30268499, .44441088, -.29257343]],
    Jupiter: [[5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-1.1607e-4, -1.3253e-4, -.00183714, 3034.74612775, .21252668, .20469106]],
    Saturne: [[9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-.0012506, -5.0991e-4, .00193609, 1222.49362201, -.41897216, -.28867794]] };
  const helio = (n, T) => { const [e0, r] = KEP[n], [a, e, I, L, w, O] = e0.map((v, k) => v + r[k] * T), om = w - O; let M = n360(L - w); if (M > 180) M -= 360;
    let E_ = M + e / RD * sn(M); for (let k = 0; k < 6; k++) E_ -= (E_ - e / RD * sn(E_) - M) / (1 - e * cs(E_));
    const x = a * (cs(E_) - e), y = a * Math.sqrt(1 - e * e) * sn(E_);
    return [(cs(om) * cs(O) - sn(om) * sn(O) * cs(I)) * x + (-sn(om) * cs(O) - cs(om) * sn(O) * cs(I)) * y, (cs(om) * sn(O) + sn(om) * cs(O) * cs(I)) * x + (-sn(om) * sn(O) + cs(om) * cs(O) * cs(I)) * y, sn(om) * sn(I) * x + cs(om) * sn(I) * y]; };
  const planeteRD = (n, ms) => { const T = jdT(ms), p = helio(n, T), t = helio('Terre', T), x = p[0] - t[0], y0 = p[1] - t[1], z0 = p[2] - t[2], e = 23.43928, y = y0 * cs(e) - z0 * sn(e), z = y0 * sn(e) + z0 * cs(e);
    const ra = Math.atan2(y, x) / RD, de = Math.atan2(z, Math.hypot(x, y)) / RD;
    // précession J2000 -> date (Meeus 21.2)
    const zt = (2306.2181 * T + .30188 * T * T) / 3600, zz = (2306.2181 * T + 1.09468 * T * T) / 3600, th = (2004.3109 * T - .42665 * T * T) / 3600;
    const A = cs(de) * sn(ra + zt), B = cs(th) * cs(de) * cs(ra + zt) - sn(th) * sn(de), C = sn(th) * cs(de) * cs(ra + zt) + cs(th) * sn(de);
    return [n360(Math.atan2(A, B) / RD + zz), Math.asin(C) / RD]; };
  // instant où f(t) (croissante ou décroissante) passe par 0 entre a et b, échantillonné tous les pas ms puis affiné (à ~15 s)
  const passe = (f, a, b, sens, pas = 6e5) => { let t = a, v = f(t); for (let u = a + pas; u <= b; u += pas) { const w = f(u); if (v != null && w != null && (sens > 0 ? v < 0 && w >= 0 : v > 0 && w <= 0)) { let x = t, y = u, fx = v; for (let k = 0; k < 6; k++) { const m = (x + y) / 2, fm = f(m); if ((fm >= 0) === (fx >= 0)) { x = m; fx = fm; } else y = m; } return (x + y) / 2; } t = u; v = w; } return null; };
  function astroNuit(la, lo, j0, J) {
    const solA = ms => { const [r, d] = soleilRD(ms); return eqAz(r, d, ms, la, lo)[0]; }, luA = ms => { const [a, , sd] = luneAlt(ms, la, lo); return a + .5667 + sd; };
    const midi = j0, fin = midi + 864e5;
    const cou = passe(t => solA(t) + .8333, midi, fin, -1), lev = cou != null ? passe(t => solA(t) + .8333, cou, fin, +1) : null;
    let nn = passe(t => solA(t) + 18, midi, fin, -1), fnn = nn != null ? passe(t => solA(t) + 18, nn, fin, +1) : null; if (fnn == null) nn = null;
    const soleil = { coucher: isoP(cou), nuit_noire: isoP(nn), fin_nuit_noire: isoP(fnn), lever: isoP(lev) };
    const m0 = midi - 12 * 36e5, L0 = (J && J.lune) || {};
    const lune = { ...L0, lever: isoP(passe(luA, m0, m0 + 2 * 864e5, +1)), coucher: isoP(passe(luA, m0, m0 + 2 * 864e5, -1)) };
    const a = cou != null ? cou : midi + 5 * 36e5, b = lev != null ? lev : a + .6 * 864e5, TT = []; for (let t = a; t < b; t += 6e5) TT.push(t);
    const nuit = TT.map(t => solA(t) < -8), on = nuit.map((x, i) => x ? i : -1).filter(i => i >= 0), d0 = on.length ? on[0] : 0, d1 = on.length ? on[on.length - 1] : TT.length - 1;
    const ref = {}; ((J && J.planetes) || []).forEach(p => { if (p && p.nom) ref[p.nom] = p; });
    const planetes = ['Mercure', 'Vénus', 'Mars', 'Jupiter', 'Saturne'].map(nom => { try {
      const H = TT.map(t => { const [r, d] = planeteRD(nom, t); return eqAz(r, d, t, la, lo); }), idx = H.map((h, i) => nuit[i] && h[0] > 8 ? i : -1).filter(i => i >= 0);
      if (!idx.length) return { nom, visible: false };
      let k = idx[0]; for (const i of idx) if (H[i][0] > H[k][0]) k = i;
      const i0 = idx[0], i1 = idx[idx.length - 1], soirV = i0 - d0 <= 6, aube = d1 - i1 <= 6, h2 = +isoP(TT[i1]).slice(11, 13);
      const quand = soirV && aube ? 'toute la nuit' : soirV ? (h2 >= 15 || h2 < 1 ? 'en soirée' : 'en première partie de nuit') : aube ? ((i1 - i0) * 10 / 60 < 3 ? 'avant l’aube' : 'en seconde partie de nuit') : 'au milieu de la nuit';
      const r0 = ref[nom] || {};
      return { nom, visible: true, quand, debut: isoP(TT[i0]), fin: isoP(TT[i1]), meilleur: isoP(TT[k]), haut: Math.round(H[k][0]), dir: bous(H[k][1]), az: Math.round(H[k][1]), mag: r0.mag ?? null, constellation: r0.constellation ?? null };
    } catch (e) { return { nom, visible: null }; } });
    // heure par heure (au milieu de chaque heure) : hauteur du Soleil et de la Lune
    const h0 = Math.floor(a / 36e5) * 36e5, heures = []; for (let t = h0; t <= b; t += 36e5) heures.push({ t, sol: solA(t + 18e5), lune: luA(t + 18e5) });
    return { soleil, lune, planetes, heures };
  }
  // </astro>
  // <astro2> Station spatiale, éclipses et carte du ciel pour la ville choisie, à partir de d/ciel/astres.json (outils/ciel.py, fonction astres)
  const WGS = (la, lo, hm = 0) => { const a = 6378.137, e2 = 6.69437999014e-3, N = a / Math.sqrt(1 - e2 * sn(la) ** 2); return [(N + hm / 1e3) * cs(la) * cs(lo), (N + hm / 1e3) * cs(la) * sn(lo), (N * (1 - e2) + hm / 1e3) * sn(la)]; };
  const gmst = ms => n360(280.46061837 + 360.98564736629 * (ms / 864e5 + 2440587.5 - 2451545));
  // passages visibles de la Station : au-dessus de 10°, éclairée par le Soleil au plus haut, Soleil sous −6° chez soi (mêmes règles que ciel.py, iss())
  function issPassages(I, la, lo, depuis) {
    if (!I || !Array.isArray(I.segments)) return null;
    const O = WGS(la, lo), pas = (I.pas || 20) * 1e3, solA = ms => { const [r, d] = soleilRD(ms); return eqAz(r, d, ms, la, lo)[0]; };
    const enu = (x, y, z) => { const dx = x - O[0], dy = y - O[1], dz = z - O[2], E = -sn(lo) * dx + cs(lo) * dy, Nn = -sn(la) * cs(lo) * dx - sn(la) * sn(lo) * dy + cs(la) * dz, U = cs(la) * cs(lo) * dx + cs(la) * sn(lo) * dy + sn(la) * dz, d = Math.hypot(dx, dy, dz);
      return [Math.asin(U / d) / RD, n360(Math.atan2(E, Nn) / RD), d]; };
    const out = [];
    for (const g of I.segments) {
      const n = g.e.length, t0 = g.t * 1e3, A = []; for (let i = 0; i < n; i++) A.push(enu(g.p[3 * i] / 10, g.p[3 * i + 1] / 10, g.p[3 * i + 2] / 10));
      const cr = (i, h) => t0 + pas * (i + (h - A[i][0]) / (A[i + 1][0] - A[i][0]));   // instant où la hauteur passe par h entre i et i + 1
      for (let i = 0; i + 1 < n; i++) {
        if (!(A[i][0] < 10 && A[i + 1][0] >= 10)) continue;
        const i0 = i; let j = i + 1; while (j + 1 < n && A[j + 1][0] >= 10) j++; if (j + 1 >= n) break;   // passage coupé par le bord de la trace : ignoré
        const tr = cr(i, 10), ts_ = cr(j, 10); let k = i + 1; for (let q = i + 1; q <= j; q++) if (A[q][0] > A[k][0]) k = q;
        // plus haut point : positions interpolées (Lagrange sur 3 échantillons, à la seconde) autour de l'échantillon le plus haut ; près du zénith, 20 s c'est trop grossier
        const P3 = q => [0, 1, 2].map(c => g.p[3 * q + c] / 10), kc = Math.max(1, Math.min(n - 2, k)), a_ = P3(kc - 1), b_ = P3(kc), c_ = P3(kc + 1); let hm = -99, fm = 0, dist = 0;
        for (let u = -1; u <= 1.0001; u += 1 / (pas / 1e3)) { const L0 = u * (u - 1) / 2, L1 = 1 - u * u, L2 = u * (u + 1) / 2, r = enu(...[0, 1, 2].map(c => L0 * a_[c] + L1 * b_[c] + L2 * c_[c])); if (r[0] > hm) { hm = r[0]; fm = u; dist = r[2]; } }
        const tm = t0 + pas * (kc + fm), km = Math.round(kc + fm);
        i = j;
        if (tr < depuis) continue;
        if (!(solA(tm) < -6) || g.e[Math.max(0, Math.min(n - 1, km))] !== '1') continue;
        const azi = (q, h) => { const a = A[q][1], b = A[q + 1][1], f = (h - A[q][0]) / (A[q + 1][0] - A[q][0]), d = ((b - a + 540) % 360) - 180; return n360(a + d * f); };
        out.push({ debut: isoP(tr), max: isoP(tm), fin: isoP(ts_), haut: Math.round(hm), de: bous(azi(i0, 10)), vers: bous(azi(j, 10)), mag: Math.round((-1.8 + 5 * Math.log10(dist / 1000)) * 10) / 10, duree_min: Math.round((ts_ - tr) / 6e4), _tr: tr });
      }
    }
    return out.sort((a, b) => a._tr - b._tr).slice(0, 8);
  }
  // éclipses de Soleil vues du lieu : séparation Soleil-Lune topocentrique minute par minute, ±6 h autour de chaque nouvelle lune (même méthode que ciel.py, eclipses())
  function eclipsesSoleil(W, la, lo) {
    if (!Array.isArray(W)) return null;
    const O = WGS(la, lo), out = [];
    const vec = (r, d, km) => [km * cs(d) * cs(r), km * cs(d) * sn(r), km * sn(d)], ang = (u, v) => { const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / Math.hypot(...u) / Math.hypot(...v); return Math.acos(Math.max(-1, Math.min(1, c))) / RD; };
    const itp = (S, f) => { const k = Math.min(S.length - 2, Math.floor(f)), u = f - k, a = S[k], b = S[k + 1], dr = ((b[0] - a[0] + 540) % 360) - 180; return [a[0] + dr * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
    for (const w of W) {
      const t0 = w.t * 1e3, pas = (w.pas || 600) * 1e3, nm = Math.round((w.s.length - 1) * pas / 6e4); let best = null, d0 = null, d1 = null;
      for (let m = 0; m <= nm; m++) {
        const t = t0 + m * 6e4, f = m * 6e4 / pas, th = gmst(t), c = cs(th), s_ = sn(th), ob = [O[0] * c - O[1] * s_, O[0] * s_ + O[1] * c, O[2]];
        const S = itp(w.s, f), L = itp(w.l, f), vs = vec(S[0], S[1], S[2]).map((v, i) => v - ob[i]), vl = vec(L[0], L[1], L[2]).map((v, i) => v - ob[i]);
        const up = [cs(la) * cs(th + lo), cs(la) * sn(th + lo), sn(la)], alt = Math.asin((vs[0] * up[0] + vs[1] * up[1] + vs[2] * up[2]) / Math.hypot(...vs)) / RD;
        const sep = ang(vs, vl), rs = Math.asin(696000 / Math.hypot(...vs)) / RD, rm = Math.asin(1737.4 / Math.hypot(...vl)) / RD;
        if (!(sep < rs + rm && alt > -.5)) continue;
        if (d0 == null) d0 = t; d1 = t;
        if (!best || sep < best.sep) best = { t, sep, rs, rm, alt };
      }
      if (!best) continue;
      const { sep: d, rs: R, rm: r } = best; let ob;
      if (d <= Math.abs(R - r)) ob = Math.min(1, (r / R) ** 2);
      else { const c1 = (d * d + R * R - r * r) / (2 * d * R), c2 = (d * d + r * r - R * R) / (2 * d * r);
        ob = (R * R * Math.acos(Math.max(-1, Math.min(1, c1))) + r * r * Math.acos(Math.max(-1, Math.min(1, c2))) - .5 * Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)))) / (Math.PI * R * R); }
      out.push({ corps: 'soleil', totale: ob >= .999, h: isoP(best.t), debut: isoP(d0), fin: isoP(d1), visible: true, magnitude: Math.round((R + r - d) / (2 * R) * 100) / 100, obscuration: Math.round(ob * 100) / 100, hauteur: Math.round(best.alt) });
    }
    return out;
  }
  // éclipses de Lune : les mêmes pour toute la Terre ; visibles si la Lune est levée au maximum (comme ciel.py)
  const eclipseLuneVue = (e, la, lo) => { const a = luneAlt(Date.parse(e.h), la, lo)[0]; return { ...e, visible: a > 0, hauteur: Math.round(a) }; };
  // carte du ciel vers le sud (azimut 90° à 270°, hauteur 0 à 75°), même dessin que ciel.py (carte_ciel), pour le lieu et l'instant donnés
  const precJ2000 = (ra, de, T) => { const zt = (2306.2181 * T + .30188 * T * T) / 3600, zz = (2306.2181 * T + 1.09468 * T * T) / 3600, th = (2004.3109 * T - .42665 * T * T) / 3600;
    const A = cs(de) * sn(ra + zt), B = cs(th) * cs(de) * cs(ra + zt) - sn(th) * sn(de), C = sn(th) * cs(de) * cs(ra + zt) + cs(th) * sn(de); return [n360(Math.atan2(A, B) / RD + zz), Math.asin(C) / RD]; };
  // dessin en vectoriel (peint(g, z) dans le repère 1600 × 760, z = zoom de la carte : étoiles et textes grossissent moins vite que la carte) : net à tous les zooms
  function carteCiel(AJ, la, lo, t, planetes, angle) {
    const W = 1600, H = 760, AZ0 = 90, AZ1 = 270, ALT1 = 75, sol = 70, xy = (az, alt) => [(az - AZ0) / (AZ1 - AZ0) * W, (H - sol) - alt / ALT1 * (H - sol)];
    const T = jdT(t), pos = {};
    for (const [h, ra, de, mg] of AJ.etoiles || []) { const [r, d] = precJ2000(ra, de, T); pos[h] = [...eqAz(r, d, t, la, lo).reverse(), mg]; }   // [az, alt, mag]
    const traits = [];
    for (const [a, b] of AJ.lignes || []) { const p = pos[a], q = pos[b]; if (!p || !q || p[1] < 0 || q[1] < 0 || !(AZ0 - 10 < p[0] && p[0] < AZ1 + 10 && AZ0 - 10 < q[0] && q[0] < AZ1 + 10) || Math.abs(p[0] - q[0]) > 60) continue;
      traits.push([...xy(p[0], p[1]), ...xy(q[0], q[1])]); }
    const etoiles = [];
    for (const h in pos) { const [z, a, mg] = pos[h]; if (a < 0 || z < AZ0 || z > AZ1) continue; const [x, y] = xy(z, a), c = Math.round(Math.max(120, Math.min(255, 300 - mg * 35)));
      etoiles.push([x, y, Math.max(1.2, (5.2 - mg) * 1.25) / 2, `rgb(${c},${c},${Math.min(255, c + 10)})`]); }
    const lab = [], pla = [];
    for (const p of planetes || []) { if (!p.visible) continue; const [r, d] = planeteRD(p.nom, t), [a, z] = eqAz(r, d, t, la, lo); if (a < 0 || z < AZ0 || z > AZ1) continue;
      const [x, y] = xy(z, a); pla.push([x, y]); lab.push({ nom: p.nom, x: x / W, y: y / H, type: 'planete' }); }
    const [ma, mz] = luneAlt(t, la, lo); let lune = null;
    if (ma > 0 && mz >= AZ0 && mz <= AZ1) { const [x, y] = xy(mz, ma); lune = [x, y]; lab.push({ nom: 'Lune', x: x / W, y: y / H, type: 'lune' }); }
    const peint = (g, z = 1) => { const k = 1 / Math.sqrt(z), u = 1 / z;   // k : taille des astres (×√zoom à l'écran) ; u : un pixel d'écran
      g.fillStyle = 'rgb(17,26,56)'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgb(70,88,140)'; g.lineWidth = u; g.beginPath(); for (const [a, b, c, d] of traits) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
      for (const [x, y, r, c] of etoiles) { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(r * k, .7 * u), 0, 2 * Math.PI); g.fill(); }
      g.fillStyle = 'rgb(255,214,120)'; for (const [x, y] of pla) { g.beginPath(); g.arc(x, y, 7 * k, 0, 2 * Math.PI); g.fill(); }
      if (lune) { const [x, y] = lune, R = 22 * k, kc = cs(angle || 0), cr = (angle || 0) < 180;
        g.fillStyle = 'rgb(52,62,96)'; g.beginPath(); g.arc(x, y, R, 0, 2 * Math.PI); g.fill();
        const P = []; for (let i = 0; i <= 180; i += 6) { const t_ = (i - 90) * RD, yy = y + R * Math.sin(t_); P.push([x + (cr ? 1 : -1) * R * Math.cos(t_), yy, x + (cr ? 1 : -1) * kc * R * Math.cos(t_)]); }
        g.fillStyle = 'rgb(246,240,214)'; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); P.slice().reverse().forEach(p => g.lineTo(p[2], p[1])); g.closePath(); g.fill(); }
      const y0 = H - sol; g.fillStyle = 'rgb(12,18,36)'; g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= W; x += 20) g.lineTo(x, y0 - (12 + 9 * Math.sin(x / 37) + 6 * Math.sin(x / 13))); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
      g.fillStyle = 'rgb(201,210,224)'; g.font = `bold ${(15 * k).toFixed(2)}px Geist,system-ui,sans-serif`;
      for (const [az, n] of [[90, 'Est'], [135, 'Sud-Est'], [180, 'Sud'], [225, 'Sud-Ouest'], [270, 'Ouest']]) { const w = g.measureText(n).width, x = Math.min(Math.max(xy(az, 0)[0] - w / 2, 8), W - w - 8); g.fillText(n, x, H - 34 + 13); } };
    return { peint, etiquettes: lab, taille: [W, H] };
  }
  // </astro2>
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F';
  const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const PCOUL = { 'Mercure': '#B7AFA3', 'Vénus': '#F2C14E', 'Mars': '#E0663A', 'Jupiter': '#D9A066', 'Saturne': '#BFA36A', 'Uranus': '#8FC9C9', 'Neptune': '#6E8FD6' };
  // heures : les chaînes portent déjà l'heure de Paris (« 2026-12-11T18:49+01:00 »)
  const hh = s => s ? `${+s.slice(11, 13)}${NB}h${NB}${s.slice(14, 16)}` : '—';
  const jour = (s, an) => { if (!s) return '—'; const p = paris(Date.parse(s.length > 10 ? s : s + 'T12:00:00Z')); return `${p.j} ${p.d} ${p.m}${an ? ' ' + s.slice(0, 4) : ''}`; };
  const jourH = s => { const p = paris(Date.parse(s)); return `${p.d} ${p.m} à ${p.h}${NB}h`; };
  const jc = s => `${+s.slice(8, 10)} ${MC[+s.slice(5, 7) - 1]}`;
  const pct = x => ok(x) ? `${Math.round(x * 100)}${NB}%` : '—';
  if (!document.getElementById('st-ciel')) { const s = document.createElement('style'); s.id = 'st-ciel';
    s.textContent = `.ci-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
.ci-lu{display:flex;flex-wrap:wrap;gap:10px 28px;margin-bottom:10px}.ci-lu span{font-size:12.5px;color:${MU}}.ci-lu b{display:block;font-size:22px;color:${INK};font-variant-numeric:tabular-nums}
.st-2>.ci-l14{flex:1.4}.ci-mu{color:${MU}}.ci-pt{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:1px}
@media(max-width:900px){.ci-lu b{font-size:19px}}`;
    document.head.appendChild(s); }
  // la nuit heure par heure : les nuages (si connus pour le lieu), puis quand chaque astre est au-dessus de l'horizon ; sur mobile, le nom au-dessus de sa barre
  function Frise({ S, L, PL, mob, R }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(300, W0 || 0), pl = mob ? 6 : 120, pr = mob ? 6 : 12, rh = mob ? 50 : 30, rb = mob ? 24 : 7;
    const t0 = Math.floor(Date.parse(S.coucher) / 36e5) * 36e5, t1 = Math.ceil(Date.parse(S.lever) / 36e5) * 36e5 + 36e5, X = t => pl + (W - pl - pr) * (cl0((typeof t === 'string' ? Date.parse(t) : t) - t0, 0, t1 - t0)) / (t1 - t0);
    const rows = [...(L && L.lever && L.coucher ? [['Lune', L.lever, L.coucher, '#C9CED8', null]] : []), ...PL.map(p => [p.nom, p.debut, p.fin, PCOUL[p.nom] || '#9AA3B5', p.meilleur])];
    const HN = R ? R.H.filter(h => h.t >= t0 && h.t < t1) : [], rN = HN.length ? rh : 0, top = (mob ? 42 : 34) + rN;
    const H = top + rh * rows.length + 28, hs = []; for (let t = t0; t <= t1; t += 36e5) hs.push(t);
    const nn = S.nuit_noire && S.fin_nuit_noire, fs = mob ? 12 : 10.5, y0 = top - rN;
    const eH = mob ? kSans(hs.filter(t => paris(t).h % 3 === 0).map(t => ({ x: X(t), t: `${paris(t).h}${NB}h`, anc: 'middle' })), fs, W, 10) : hs.map(t => ({ x: X(t), t: `${paris(t).h}${NB}h`, anc: 'middle' }));
    const nnT = nn && `nuit noire, de ${hh(S.nuit_noire)} à ${hh(S.fin_nuit_noire)}`, nnL = nn && (mob ? kSans([{ x: (X(S.nuit_noire) + X(S.fin_nuit_noire)) / 2, t: nnT, anc: 'middle' }], 12, W)[0] : { x: (X(S.nuit_noire) + X(S.fin_nuit_noire)) / 2, anc: 'middle' });
    // lecture : l'heure touchée, les nuages de cette heure et les astres levés à ce moment
    const hv = hx == null ? null : (x => Math.max(pl, Math.min(W - pr, x)))(hx);
    const tv = hv == null ? null : Math.round((t0 + (hv - pl) / (W - pl - pr) * (t1 - t0)) / 6e5) * 6e5, hT = t => { const p = paris(t), m = new Date(t).getUTCMinutes(); return `${p.h}${NB}h${NB}${String(m).padStart(2, '0')}`; };
    const hc = tv == null ? null : HN.find(h => tv >= h.t && tv < h.t + 36e5);
    const up = tv == null ? [] : [...(hc && hc.c != null ? [['Nuages', `${hc.c}${NB}%${hc.obs ? ' (satellite)' : ''}`, coulNu(hc.c)]] : []), ...rows.filter(([, a, b]) => Date.parse(a) <= tv && tv <= Date.parse(b)).map(([n, , b, c]) => [n, `jusqu’à ${hh(b)}`, c])];
    const noire = tv != null && nn && Date.parse(S.nuit_noire) <= tv && tv <= Date.parse(S.fin_nuit_noire), xv = tv == null ? 0 : X(tv), bas = top + rh * rows.length;
    return html`<div class="p1k-pl" ref=${r}><svg class="ci-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Les nuages heure par heure et quand la Lune et les planètes sont au-dessus de l’horizon cette nuit" ...${lec}>
      ${nn && html`<rect x=${X(S.nuit_noire)} y=${y0 - 8} width=${X(S.fin_nuit_noire) - X(S.nuit_noire)} height=${bas - y0 + 8} fill=${INK} opacity=".08" rx="6"/>${nnL && html`<text x=${nnL.x} y=${y0 - (mob ? 16 : 14)} text-anchor=${nnL.anc} font-size=${mob ? 12.5 : 11.5} fill=${MU}>${nnT}</text>`}`}
      ${hs.map(t => html`<line x1=${X(t)} x2=${X(t)} y1=${y0 - 4} y2=${bas} stroke="#EEEAE3"/>`)}
      ${[S.coucher, S.lever].map(k => html`<line x1=${X(k)} x2=${X(k)} y1=${y0 - 4} y2=${bas} stroke=${ORANGE} stroke-width="1.5" stroke-dasharray="3 3"/>`)}
      ${eH.filter(Boolean).map(l => html`<text x=${l.x} y=${H - 8} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${rN > 0 && html`${mob ? html`<text x=${pl} y=${y0 + 15} font-size="13.5" font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="4">Nuages</text>` : html`<text x=${pl - 10} y=${y0 + 19} text-anchor="end" font-size="13" font-weight="600" fill=${INK}>Nuages</text>`}
        ${HN.map(h => h.c == null ? null : html`<rect x=${X(h.t) + .5} y=${y0 + rb} width=${Math.max(1, X(h.t + 36e5) - X(h.t) - 1)} height=${mob ? 18 : 16} rx="2" fill=${coulNu(h.c)}><title>${paris(h.t).h} h : ${h.c} % de nuages${h.obs ? ' (satellite)' : ''}</title></rect>`)}`}
      ${rows.map(([n, a, b, c, m], i) => { const y = top + i * rh, xa = X(a), xb = X(b); return html`${xb > xa && html`<rect x=${xa} y=${y + rb} width=${xb - xa} height=${mob ? 18 : 16} rx=${mob ? 9 : 8} fill=${c}><title>${n} : ${hh(a)} → ${hh(b)}</title></rect>`}${m && html`<circle cx=${X(m)} cy=${y + rb + (mob ? 9 : 8)} r=${mob ? 5.5 : 5} fill="#fff" stroke=${INK} stroke-width="1.5"/>`}${mob ? html`<text x=${pl} y=${y + 15} font-size="13.5" font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="4">${n}</text><text x=${W - pr} y=${y + 15} text-anchor="end" font-size="12.5" fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="4">${hh(a)} → ${hh(b)}</text>` : html`<text x=${pl - 10} y=${y + 19} text-anchor="end" font-size="13" font-weight="600" fill=${INK}>${n}</text>`}`; })}
      ${tv != null && html`<line x1=${xv} x2=${xv} y1=${y0 - 8} y2=${bas} stroke=${INK} stroke-opacity=".55" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(xv, W, y0, `${hT(tv)}${noire ? ' · nuit noire' : ''}`, up.length ? up : [['Ni Lune ni planète', '']], mob)}`}
    </svg></div>`;
  }
  const cl0 = (v, a, b) => Math.max(a, Math.min(b, v));
  const COMP = (b, J, srcN, pourVille) => [['Comment lire la carte des nuages ?', 'Elle montre les nuages prévus heure par heure, du coucher au lever du Soleil : choisis l’heure sur la frise, ou lance la lecture pour voir les nuages avancer. Sur les terres, quatre teintes : sombre pour un ciel dégagé (moins de 25 % de nuages), puis quelques nuages (25 à 50 %), nuageux (50 à 80 %) et blanc pour couvert. Chaque point est une ville, coloré selon son ciel à l’heure choisie : vert dégagé, jaune quelques nuages, orange nuageux, gris couvert. Survole ou touche la carte pour lire la part de nuages ; touche une ville pour voir sa nuit.'],
    ['Comment est choisi le meilleur créneau ?', 'Ce sont les heures de nuit noire qui se suivent avec moins de 25 % de nuages prévus ; s’il n’y en a pas, celles avec moins de 50 %. Pour l’heure en cours, les nuages vus par satellite comptent aussi : la nuit, le satellite voit mal les nuages bas, il peut donc en ajouter mais jamais en retirer.'],
    ['« Éclat » et magnitude, c’est-à-dire ?', `Plus le nombre est petit, plus l’astre est brillant${b ? ` : ${b.nom} (${fr(b.mag.toFixed(1))}) éblouit cette nuit` : ''} ; les étoiles les plus faibles qu’on voit en ville tournent autour de 3.`],
    ['Qu’est-ce que la nuit noire ?', 'Le moment où le Soleil est assez bas sous l’horizon (18°) pour que le ciel ne garde plus aucune lueur : c’est là qu’on voit le plus d’étoiles.'],
    ['Comment voir la Station spatiale ?', 'Pas besoin d’instrument : elle passe comme une étoile très brillante qui avance sans clignoter, en quelques minutes, juste après le coucher ou avant le lever du Soleil.'],
    ['D’où viennent les données ?', `${pourVille ? 'Tout est calculé pour ta ville dans la page : heures du Soleil, de la Lune et des planètes, passages de la Station spatiale (sa position vient de son orbite publiée par CelesTrak, calculée par Embellie), éclipses et carte du ciel (positions JPL, catalogue Hipparcos).' : `Les heures du Soleil, de la Lune et des planètes sont calculées pour ta ville dans la page ; les éclipses, les passages de la Station spatiale et la carte du ciel le sont pour ${J.ville_ref || 'Paris'} (positions JPL, catalogue Hipparcos, orbites CelesTrak).`} Sans ville choisie, les calculs sont faits pour Paris. Nuages : prévision ${srcN || 'du site'}, la même pour la carte, les villes et ta ville.`]];
  // >>> kit carte nette (copie identique dans vagues, ciel, aurores) : terres vectorielles (img/seismes-fond.json, Natural Earth 1:50 m, déjà utilisé par Séismes)
  // et images de la carte peintes dans un canevas à la densité réelle de l'écran : nettes à tous les zooms ; l'animation passe d'une image à la suivante
  // par un fondu continu, redessiné à chaque image de l'écran (~60 i/s, comme la carte radar de l'accueil), et ne part qu'une fois les images chargées
  const KN = window.EMB_KN || (window.EMB_KN = (() => {
    let FP = null, PL = null; const CH = new Map(), IM = new Map();
    // terres : polygones décodés une fois en degrés [lo, la, lo, la…], avec leur cadre b = [lo0, la0, lo1, la1]
    const fond = () => FP || (FP = fetch('img/seismes-fond.json').then(r => { if (!r.ok) throw new Error('fond ' + r.status); return r.json(); }).then(F => { const u = F.unite || .01;
      PL = (F.terre || []).map(a => { const o = new Float32Array(a.length); let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; const lo = x * u, la = y * u; o[i] = lo; o[i + 1] = la; if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; if (la < y0) y0 = la; if (la > y1) y1 = la; }
        o.b = [x0, y0, x1, y1]; return o; }); return PL; }).catch(e => { FP = null; throw e; }));
    // chemin des terres dans le repère de base de la carte (P(lo, la) → [x, y] en pixels de l'image d'origine), gardé en mémoire sous « cle » ;
    // cen (cartes en longitude/latitude) : chaque contour est déroulé au passage de 180° (Russie, Fidji…) puis ramené au plus près de la longitude cen ;
    // garde(b) : le contour de cadre b = [lo0, la0, lo1, la1] (après déroulage) touche-t-il la carte ?
    const chemin = (cle, P, garde, cen) => { if (!PL) return null; let c = CH.get(cle); if (c) return c; c = new Path2D();
      for (const o of PL) { const n = o.length >> 1, xs = new Float32Array(n); let ac = 0, x0 = 1e9, x1 = -1e9;
        for (let i = 0; i < n; i++) { let lo = o[2 * i]; if (cen != null && i) { const dl = lo - o[2 * i - 2]; if (dl > 180) ac -= 360; else if (dl < -180) ac += 360; } lo += ac; xs[i] = lo; if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; }
        const k = cen == null ? 0 : Math.round((cen - (x0 + x1) / 2) / 360) * 360;
        if (garde && !garde([x0 + k, o.b[1], x1 + k, o.b[3]])) continue;
        for (let i = 0; i < n; i++) { const q = P(xs[i] + k, o[2 * i + 1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.closePath(); }
      CH.set(cle, c); return c; };
    // images : chargées et décodées une fois ; e.ok (prête), e.ko (introuvable) ; quand elle arrive, les fonctions de e.cb sont appelées (on redessine)
    const img = u => { let e = IM.get(u); if (e) return e; e = { im: new Image(), ok: false, ko: false, cb: new Set() };
      e.p = new Promise(res => { e.im.onload = () => { const fin = () => { e.ok = true; res(e); e.cb.forEach(f => f()); e.cb.clear(); }; e.im.decode ? e.im.decode().then(fin, fin) : fin(); };
        e.im.onerror = () => { e.ko = true; res(e); e.cb.forEach(f => f()); e.cb.clear(); }; });
      e.im.decoding = 'async'; e.im.src = u; IM.set(u, e); return e; };
    // canevas à la taille W × H (css) et à la densité de l'écran (jusqu'à 3) ; renvoie le contexte, repère en pixels css
    const toile = (cv, W, H) => { const r = Math.min(3, window.devicePixelRatio || 1), w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.r = r; cv._n = (cv._n || 0) + 1; return g; };
    // terres peintes sur la carte (remplissage, trait de côte d'épaisseur constante) ; garder (vue fixe, pendant l'animation) : copie gardée et recollée telle quelle
    const terres = (g, M, PT, sc, x, y, W, H, garder, st) => { const r = g.r, k = `${x.toFixed(2)}|${y.toFixed(2)}|${sc.toFixed(5)}|${W}|${H}|${r}|${st.f}`;
      if (M.tc && M.tc.k === k) { g.drawImage(M.tc.cv, 0, 0, W, H); return; }
      const peint = q => { q.setTransform(r * sc, 0, 0, r * sc, r * x, r * y); if (st.f) { q.fillStyle = st.f; q.fill(PT, 'evenodd'); } if (st.c) { q.lineJoin = 'round'; q.lineWidth = (st.w || 1) / sc; q.strokeStyle = st.c; q.stroke(PT); } q.setTransform(r, 0, 0, r, 0, 0); };
      if (!garder) { peint(g); return; }
      const cv = (M.tc && M.tc.cv) || document.createElement('canvas'); cv.width = Math.round(W * r); cv.height = Math.round(H * r); peint(cv.getContext('2d')); M.tc = { k, cv }; g.drawImage(cv, 0, 0, W, H); };
    return { fond, chemin, img, toile, terres };
  })());
  const useLE = (window.htmPreact && window.htmPreact.useLayoutEffect) || useEffect;
  // le canevas de la carte : M.dessine() est appelé après chaque rendu (déplacement, zoom) ; pendant l'animation, la boucle l'appelle à chaque image de l'écran
  function Toile({ M, W, H }) { const c = useRef(null); M.cv = c; useLE(() => { if (M.dessine) M.dessine(); }); useEffect(() => () => { if (M.cv === c) M.cv = null; }, []);
    return html`<canvas ref=${c} aria-hidden="true" style=${`position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`}></canvas>`; }
  // <<< kit carte nette

  // ---------- déplacement et zoom de la carte du haut : code de la page Cyclones (site/pages/cyclones.js, Geste), classes renommées ci3- ----------
  const PINCE = 'emb-ci-pince';   // déjà zoomé une fois : l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra }) {
    const { useRef } = E, [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    // capture du pointeur seulement quand le geste commence vraiment (déplacement ou 2e doigt) : un simple toucher sur un repère reste un clic (zoom sur le système)
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY); }
      else { P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }   // bouton relâché sans pointerup
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return;
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }   // fin du pincement : le doigt restant continue de déplacer la carte
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap;
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    // molette : Ctrl (ou ⌘) + molette et pincement du pavé tactile (navigateur : molette avec ctrlKey) zooment autour du pointeur ; glissement horizontal du pavé : déplace ;
    // la molette seule laisse défiler la page (la carte remplit presque l'écran : sinon on ne pourrait plus descendre) et rappelle comment zoomer
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -E.cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="ci3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="ci3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="ci3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="ci3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="ci3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="ci3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }
  // ---------- le haut de page (disposition B, comme Cyclones) : styles ----------
  const CSS3 = `.ci3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.ci3-map{position:relative;overflow:hidden;background:#0C1630}
.ci3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.ci3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.ci3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.ci3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.ci3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.ci3-sw{display:flex;gap:8px;flex-wrap:wrap}.ci3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.ci3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.ci3-d .ci3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.ci3-top{pointer-events:none}.ci3-top>*{pointer-events:auto}
.ci3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.ci3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.ci3-sb b{color:#fff;font-weight:600}.ci3-sb .ci3-sbl{margin-left:auto;display:inline-flex;align-items:center;gap:8px;color:#AEB9CB}
.ci3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.ci3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.ci3-m .ci3-top{position:absolute;z-index:2;left:14px;right:14px;top:10px;display:flex;flex-direction:column;gap:3px;align-items:flex-start}.ci3-m .ci3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.ci3-m .ci3-ti h1{font-size:22px;line-height:1.15}.ci3-m .ci3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.ci3-m .ci3-gr{height:120px}
.ci3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.ci3-un.ci3-unl{white-space:normal}.ci3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px}
.ci3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.ci3-bas::-webkit-scrollbar{display:none}.ci3-m .ci3-sw{flex-wrap:nowrap}.ci3-m .ci3-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.ci3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.45}
.ci3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.ci3-ge:active{cursor:grabbing}.ci3-ge img{-webkit-user-drag:none}
.ci3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.ci3-ob,.ci3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.ci3-ob{width:36px;padding:0}.ci3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.ci3-ob:hover,.ci3-ens:hover{background:rgba(25,40,70,.92)}
.ci3-ens.ci3-rp{padding:0 12px 0 10px}.ci3-ens.ci3-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}.ci3-ens.ci3-rp[aria-checked=true]:hover{background:#EEF2F8}
.ci3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.ci3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.ci3-ws{position:absolute;inset:0;overflow:hidden}.ci3-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}
.ci3-ws img.ci3-fo{-webkit-mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 5%,#000 95%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent),linear-gradient(180deg,transparent,#000 5%,#000 95%,transparent);mask-composite:intersect}
.ci3-mk{position:absolute;transform:translate(-50%,-50%);pointer-events:none}.ci3-mk i{display:block;width:10px;height:10px;border-radius:50%;border:1.5px solid rgba(255,255,255,.9)}.ci3-mk.ci3-moi i{width:16px;height:16px;border:3px solid #fff;box-shadow:0 0 0 5px rgba(255,255,255,.22)}
.ci3-mk span{position:absolute;white-space:nowrap;background:rgba(14,26,51,.82);color:#fff;border-radius:7px;padding:2px 7px;font:600 12px Geist,system-ui,sans-serif}.ci3-mk span em{font-style:normal;font-weight:400;color:#C8D2E2}.ci3-mk.ci3-moi span{font-size:13.5px;padding:3px 9px;background:rgba(14,26,51,.92)}
.ci3-as{position:absolute;transform:translate(-50%,-50%);pointer-events:none;white-space:nowrap;color:#fff;font:700 13px Geist,system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.9)}.ci3-as.ci3-lu{color:#F6F0D6}.ci3-as.ci3-pl{color:#FFD88A}
.ci3-vide{position:absolute;z-index:1;left:50%;top:55%;transform:translate(-50%,-50%);max-width:min(420px,calc(100% - 40px));padding:14px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#E6ECF5;font-size:14px;line-height:1.45;text-align:center}
.ci3-lg{display:inline-flex;align-items:center;gap:6px}.ci3-lg i{display:inline-block;width:56px;height:8px;border-radius:2px;background:linear-gradient(90deg,#0E1A33,#4A5F87,#C9D2E2);box-shadow:0 0 0 1px rgba(255,255,255,.25)}.ci3-pts{display:inline-flex;gap:9px}.ci3-pts span{display:inline-flex;align-items:center;gap:4px}.ci3-pts b{display:block;width:8px;height:8px;border-radius:50%}
/* la fiche de la nuit */
.ci2-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.ci2-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.ci2-v h2{margin:0;font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.ci2-v span{display:block;font-size:13.5px;color:#5B6680;margin-top:4px;line-height:1.4}
.ci2-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.ci2-dl div{min-width:0}.ci2-dl dt{font-size:12px;color:#5B6680}.ci2-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.ci2-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.ci2-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4;background:#EEF3FA;color:#13224A}.ci2-mn b{display:block;font-size:14px;color:#2563C9}
.ci2-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.ci2-vx{color:#8A4B00;font-weight:600}
.ci2-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:600}.ci2-pl i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}.ci2-p0{background:#E6F4EC;color:#1D6B43}.ci2-p1{background:#FFF0DB;color:#8A4B00}.ci2-p2{background:#EEF1F6;color:#4A5568}
.ci3 .ci2-pl.ci3-pl{background:rgba(10,20,40,.72);border:1px solid rgba(255,255,255,.22);font-weight:500;color:#fff}
.ci2-bd svg{display:block;font-family:Geist,system-ui,sans-serif}.ci2-bdl{display:flex;flex-wrap:wrap;gap:3px 12px;margin-top:4px;font-size:11.5px;color:#5B6680}.ci2-bdl span{display:inline-flex;align-items:center;gap:5px}.ci2-bdl i{display:inline-block;width:14px;height:6px;border-radius:2px}
@media (max-width:899px){.ci2-fi{padding:12px 16px 16px}.ci2-v h2{font-size:23px}}
/* carte des nuages heure par heure : villes cliquables, bulle, frise, légende des classes */
.cn-pt{pointer-events:auto;cursor:pointer;background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}.cn-pt::before{content:"";position:absolute;left:-11px;top:-11px;right:-11px;bottom:-11px}
.cn-pt i{transition:transform .15s}.cn-pt:hover i,.cn-pt:focus-visible i{transform:scale(1.35);box-shadow:0 0 0 3px rgba(255,255,255,.28)}.cn-pt:focus-visible{outline:none}.cn-pt:focus-visible i{outline:2px solid #FFD45A;outline-offset:2px}
.cn-bul{position:absolute;z-index:3;pointer-events:none;background:rgba(9,18,36,.92);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:7px 11px;font:13px/1.35 Geist,system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.cn-bul b{font-size:16px;font-variant-numeric:tabular-nums}.cn-bul span{display:flex;align-items:center;gap:6px;color:#C8D2E2;font-size:12.5px}.cn-bul i{display:inline-block;width:8px;height:8px;border-radius:50%}
.cn-fr{display:flex;align-items:center;gap:12px;width:min(540px,100%);padding:7px 14px 3px 8px;border-radius:999px;background:rgba(9,18,36,.78);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.14)}.cn-play{flex:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;border:0;background:#FFD45A;color:#13224A;cursor:pointer}.cn-play:hover{background:#FFE08A}.cn-play[aria-pressed=true]{background:#fff}
.cn-hl{flex:none;min-width:44px;color:#fff;font:600 15px Geist,system-ui,sans-serif;font-variant-numeric:tabular-nums}
.cn-rw{position:relative;flex:1;min-width:120px;padding-bottom:14px}.cn-rng{width:100%;margin:0;accent-color:#FFD45A;height:18px;cursor:pointer}
.cn-tk{position:absolute;left:9px;right:9px;bottom:0;height:13px}.cn-tk em{position:absolute;transform:translateX(-50%);font-style:normal;font-size:11px;color:#AEB9CB;white-space:nowrap}
.cn-lg{gap:14px}.cn-lgc{display:inline-flex;gap:10px}.cn-lgc span{display:inline-flex;align-items:center;gap:5px}.cn-lgc b{display:block;width:14px;height:10px;border-radius:3px;box-shadow:0 0 0 1px rgba(255,255,255,.28)}.cn-lgs{color:#8D9AB0}
.cn-frm{position:absolute;left:12px;right:12px;z-index:2;width:auto;gap:10px;padding:6px 12px 2px 8px;border-radius:16px;background:rgba(9,18,36,.84)}.cn-frm .cn-play{width:32px;height:32px}.cn-frm .cn-hl{min-width:38px;font-size:14px}
.cn-retour{align-self:flex-start;display:inline-flex;align-items:center;gap:4px;margin:-4px 0 -4px -6px;padding:5px 10px 5px 6px;border:0;border-radius:999px;background:#EEF3FA;color:#2563C9;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.cn-retour:hover{background:#E1EAF7}
@media (max-width:1180px){.cn-lgs{display:none}}`;
  const css3 = () => { if (!document.getElementById('css-ciel3')) { const s = document.createElement('style'); s.id = 'css-ciel3'; s.textContent = CSS3; document.head.appendChild(s); } };

  // ---------- nuages heure par heure au lieu (nuit.json de outils/ciel.py : même prévision que la carte et le tableau des villes) ----------
  const slugC = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const dKm = (a1, o1, a2, o2) => Math.hypot((o2 - o1) * Math.cos((a1 + a2) * Math.PI / 360), a2 - a1) * 111.2;
  // série de la ville si elle est dans la liste (à moins de 5 km), sinon interpolée entre les 4 points de grille voisins ; {t (ms) : %} ; null hors de la grille
  function nuagesLieu(N, lieu) {
    if (!N || !Array.isArray(N.heures)) return null;
    const T = N.heures.map(h => Date.parse(h)), v = (N.villes || []).find(x => x && x.c && slugC(x.nom) === slugC(lieu.nom) && dKm(x.la, x.lo, lieu.la, lieu.lo) < 5);
    let c = v ? v.c : null;
    const G = N.grille;
    if (!c && G && G.c && G.pas) {
      const fy = (G.la_nord - lieu.la) / G.pas, fx = (lieu.lo - G.lo_ouest) / G.pas;
      if (fy < 0 || fx < 0 || fy > G.ny - 1 || fx > G.nx - 1) return null;
      const y0 = Math.floor(fy), x0 = Math.floor(fx), y1 = Math.min(y0 + 1, G.ny - 1), x1 = Math.min(x0 + 1, G.nx - 1), wy = fy - y0, wx = fx - x0;
      const P = [[y0, x0, (1 - wy) * (1 - wx)], [y0, x1, (1 - wy) * wx], [y1, x0, wy * (1 - wx)], [y1, x1, wy * wx]];
      c = T.map((_, k) => { let s = 0, w = 0; for (const [y, x, p] of P) { const q = G.c[y] && G.c[y][x], a = q ? q[k] : null; if (a != null && p > 0) { s += a * p; w += p; } } return w > .5 ? Math.round(s / w) : null; });
    }
    if (!c) return null;
    const o = {}; T.forEach((t, k) => { if (c[k] != null) o[t] = c[k]; }); return { val: o, ville: !!v };
  }
  // ---------- carte des nuages heure par heure (demande de Raph du 16/12 : « une carte de qualité ») : nuit.json (grille d'outils/ciel.py) ----------
  // chaque heure : la grille est sur-échantillonnée (spline de Catmull-Rom, ×CNF), gardée en niveaux de gris (valeur 0-100 % → 0-255),
  // puis, à chaque dessin, agrandie par le navigateur à la taille de l'écran et classée pixel par pixel (méthode des « cartes nettes » des Cartes des modèles) :
  // les limites entre classes restent nettes à tous les zooms ; entre deux heures, les valeurs (pas les couleurs) sont mélangées, les contours glissent.
  const CN_CL = [[25, [158, 176, 206, .42]], [50, [200, 211, 229, .66]], [80, [236, 240, 247, .9]]];   // quelques nuages, nuageux, couvert ; dégagé : rien (la terre sombre)
  const CN_NOMS = [['dégagé', 'rgba(44,60,96,1)'], ['quelques nuages', 'rgba(158,176,206,.75)'], ['nuageux', 'rgba(200,211,229,.9)'], ['couvert', 'rgba(236,240,247,1)']];
  const CN_LUT = (() => { const t = new Uint8ClampedArray(1024); for (let v = 0; v < 256; v++) { const pc = v / 2.55; let c = null; for (const [sl, q] of CN_CL) if (pc >= sl) c = q;
    if (c) { t[v * 4] = c[0]; t[v * 4 + 1] = c[1]; t[v * 4 + 2] = c[2]; t[v * 4 + 3] = Math.round(c[3] * 255); } } return t; })();
  const CNF = 10, N0 = N => (N && N.heures && N.heures[0]) || '';
  let CNP = null;   // petit contexte pour savoir si un point est sur la terre
  const cnGrille = N => { const G = N && N.grille; return G && G.c && G.pas && G.nx > 1 && G.ny > 1 ? G : null; };
  // valeurs de l'heure k sur la grille (nord → sud, ouest → est), trous comblés par les voisins
  const cnVal = (G, k) => { const { nx, ny } = G, a = new Float32Array(nx * ny), okv = new Uint8Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = G.c[y] && G.c[y][x], v = q ? q[k] : null; if (v != null && isFinite(v)) { a[y * nx + x] = v; okv[y * nx + x] = 1; } }
    for (let pas = 0; pas < 30; pas++) { let reste = 0; const b = okv.slice();
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x; if (okv[i]) continue; let s = 0, n = 0;
        for (const [dy, dx] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < ny && xx >= 0 && xx < nx && okv[yy * nx + xx]) { s += a[yy * nx + xx]; n++; } }
        if (n) { a[i] = s / n; b[i] = 1; } else reste++; }
      okv.set(b); if (!reste) break; }
    return a; };
  const cnCR = (p0, p1, p2, p3, t) => .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  // la grille de l'heure k en image grise (W = (nx − 1)·CNF + 1 points), gardée en mémoire
  const CNC = new Map();
  const cnChamp = (N, k) => { const G = cnGrille(N); if (!G) return null; const cle = `${N.heures && N.heures[0]}|${k}`; let c = CNC.get(cle); if (c) return c;
    const { nx, ny } = G, a = cnVal(G, k), W = (nx - 1) * CNF + 1, H = (ny - 1) * CNF + 1, rx = new Float32Array(W * ny), im = new ImageData(W, H), d = im.data;
    const at = (x, y) => a[Math.max(0, Math.min(ny - 1, y)) * nx + Math.max(0, Math.min(nx - 1, x))];
    for (let y = 0; y < ny; y++) for (let i = 0; i < W; i++) { const u = i / CNF, x = Math.min(nx - 2, Math.floor(u)), t = u - x; rx[y * W + i] = cnCR(at(x - 1, y), at(x, y), at(x + 1, y), at(x + 2, y), t); }
    const ry = (i, y) => rx[Math.max(0, Math.min(ny - 1, y)) * W + i];
    for (let j = 0; j < H; j++) { const u = j / CNF, y = Math.min(ny - 2, Math.floor(u)), t = u - y;
      for (let i = 0; i < W; i++) { const v = Math.max(0, Math.min(100, cnCR(ry(i, y - 1), ry(i, y), ry(i, y + 1), ry(i, y + 2), t))), g = Math.round(v * 2.55), o = (j * W + i) * 4; d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 255; } }
    c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(im, 0, 0);
    if (CNC.size > 40) CNC.clear(); CNC.set(cle, c); return c; };
  // lecture (fluidité) : chaque heure est agrandie à la taille de l'écran UNE fois (même dessin que ci-dessus, lu une seule fois : valeurs grises gardées),
  // puis, à chaque image de l'écran, les deux heures sont mêlées et classées directement dans un tableau gardé (pas de lecture de la toile, pas de déchet) :
  // même méthode (valeurs mélangées, contours qui glissent), même résultat. Les heures suivantes se préparent à l'avance, par bandes, entre deux images.
  // La découpe sur les terres (le tracé des côtes, refait à chaque image) devient un masque calculé une fois pour la vue : chaque point garde la part de terre.
  const CN_L32 = (() => { const b = new Uint8Array(1024); b.set(CN_LUT); return new Uint32Array(b.buffer); })(), CN_LA = (() => { const t = new Uint8Array(256); for (let v = 0; v < 256; v++) t[v] = CN_LUT[v * 4 + 3]; return t; })();
  const CN_BANDE = 160000;   // points préparés par pause (≈ 1/6 d'écran de téléphone)
  const cnLecture = (M, N, O, gk, w, h, dx, dy, dw, dh, k0, f, n, masque) => {
    let Gc = M.cnG; if (!Gc || Gc.k !== gk) Gc = M.cnG = { k: gk, h: new Map(), a: null, p: null, t: 0, m: undefined };
    const m = w * h, S = M.cnS || (M.cnS = document.createElement('canvas')), bh = Math.max(16, Math.floor(CN_BANDE / w));
    // une bande de l'heure kk (lignes y0 à y1) : même agrandissement que le dessin ordinaire, découpé en lignes entières
    const bande = (P, y1) => { const C = cnChamp(N, P.kk); if (!C) return false; if (S.width !== w || S.height !== h) { S.width = w; S.height = h; }
      const q = S.getContext('2d', { willReadFrequently: true }), y0 = P.y; q.save(); q.beginPath(); q.rect(0, y0, w, y1 - y0); q.clip();
      q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.globalAlpha = 1; q.clearRect(0, y0, w, y1 - y0); q.drawImage(C, dx, dy, dw, dh); q.restore();
      const d = q.getImageData(0, y0, w, y1 - y0).data, o = y0 * w, nb = (y1 - y0) * w; for (let i = 0; i < nb; i++) P.v[o + i] = d[i << 2];
      if (P.a) for (let i = 0; i < nb; i++) P.a[o + i] = d[(i << 2) + 3];
      P.y = y1; return true; };
    const fin = P => { if (Gc.p === P) Gc.p = null; if (P.a) Gc.a = P.a; if (Gc.h.size > 48) Gc.h.clear(); Gc.h.set(P.kk, P.v); return P.v; };
    const neuve = kk => ({ kk, y: 0, v: new Uint8Array(m), a: Gc.a ? null : new Uint8Array(m) });
    const gris = kk => { const v = Gc.h.get(kk); if (v) return v; let P = Gc.p && Gc.p.kk === kk ? Gc.p : neuve(kk); if (P.a == null && !Gc.a) P = neuve(kk);
      if (!bande(P, h)) return null; return fin(P); };
    const GA = gris(k0), GB = f > .01 && k0 + 1 < n ? gris(k0 + 1) : null, al = Gc.a;
    // masque des terres (part de terre de chaque point, découpe adoucie comme celle du tracé) : une fois par vue
    if (Gc.m === undefined) { Gc.m = null; if (masque) { const T = M.cnT || (M.cnT = document.createElement('canvas')); if (T.width !== w || T.height !== h) { T.width = w; T.height = h; }
      const q = T.getContext('2d', { willReadFrequently: true }); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, w, h); masque(q); q.fillStyle = '#000'; q.fill(masque.PT, 'evenodd'); q.setTransform(1, 0, 0, 1, 0, 0);
      const d = q.getImageData(0, 0, w, h).data, t = new Uint8Array(m); for (let i = 0; i < m; i++) t[i] = d[(i << 2) + 3]; Gc.m = t; } }
    if (O.width !== w || O.height !== h) { O.width = w; O.height = h; } const q = O.getContext('2d', { willReadFrequently: true });
    // points à recalculer (terre, dans la grille) : listés une fois pour la vue ; les autres restent vides
    let im = M.cnI; if (!im || im.width !== w || im.height !== h || im.g !== Gc) { im = M.cnI = q.createImageData(w, h); im.u = new Uint32Array(im.data.buffer); im.g = Gc; im.L = null; }
    const u = im.u, T = Gc.m;
    if (GA && al) { if (!im.L) { let nL = 0; for (let i = 0; i < m; i++) if ((T ? T[i] : 255) && al[i]) nL++; const L = new Uint32Array(nL); nL = 0; for (let i = 0; i < m; i++) if ((T ? T[i] : 255) && al[i]) L[nL++] = i; im.L = L; }
      const L = im.L, nL = L.length;
      if (GB) { const fi = Math.round(f * 255), fa = 255 - fi;
        for (let j = 0; j < nL; j++) { const i = L[j], a = al[i], t = T ? T[i] : 255;
          if (a < 255 && a + ((fi * a * (255 - a) + 32512) / 65025 | 0) < 128) { u[i] = 0; continue; }
          const x = GA[i] * fa + GB[i] * fi + 127, v = (x + (x >> 8) + 1) >> 8, c = CN_L32[v];   // ≈ x / 255 arrondi
          u[i] = t === 255 || !c ? c : (c & 0xFFFFFF | ((CN_LA[v] * t + 127) / 255 << 24)) >>> 0; } }
      else for (let j = 0; j < nL; j++) { const i = L[j], t = T ? T[i] : 255; if (al[i] < 128) { u[i] = 0; continue; } const v = GA[i], c = CN_L32[v];
        u[i] = t === 255 || !c ? c : (c & 0xFFFFFF | ((CN_LA[v] * t + 127) / 255 << 24)) >>> 0; } }
    else u.fill(0);
    q.putImageData(im, 0, 0);
    // heures suivantes préparées à l'avance, une bande par pause entre deux images
    if (!Gc.t) { const suite = () => { Gc.t = 0; if (M.cnG !== Gc || !M.jeu) return; let P = Gc.p;
        if (!P) { const k1 = (M.cnK != null ? M.cnK : k0); for (const kk of [k1 + 1, k1 + 2, k1 + 3]) if (kk < n && !Gc.h.has(kk)) { P = Gc.p = neuve(kk); break; } }
        if (!P) return; if (!bande(P, Math.min(h, P.y + bh))) { Gc.p = null; return; } if (P.y >= h) fin(P);
        Gc.t = window.requestIdleCallback ? requestIdleCallback(suite, { timeout: 120 }) : setTimeout(suite, 20); };
      Gc.t = window.requestIdleCallback ? requestIdleCallback(suite, { timeout: 120 }) : setTimeout(suite, 20); }
    M.cnK = k0;
    return !!T; };
  // valeur (%) en un point, à l'heure t (fractionnaire : mélange de deux heures) ; null hors de la grille
  const cnPoint = (N, t, la, lo) => { const G = cnGrille(N); if (!G) return null; const fy = (G.la_nord - la) / G.pas, fx = (lo - G.lo_ouest) / G.pas;
    if (fy < 0 || fx < 0 || fy > G.ny - 1 || fx > G.nx - 1) return null;
    const un = k => { const a = cnVal(G, k), x0 = Math.min(G.nx - 2, Math.floor(fx)), y0 = Math.min(G.ny - 2, Math.floor(fy)), wx = fx - x0, wy = fy - y0, A = (y, x) => a[y * G.nx + x];
      return A(y0, x0) * (1 - wx) * (1 - wy) + A(y0, x0 + 1) * wx * (1 - wy) + A(y0 + 1, x0) * (1 - wx) * wy + A(y0 + 1, x0 + 1) * wx * wy; };
    const k0 = Math.floor(t), f = t - k0, n = (N.heures || []).length, v0 = un(Math.max(0, Math.min(n - 1, k0)));
    return f > .01 && k0 + 1 < n ? v0 * (1 - f) + un(k0 + 1) * f : v0; };
  // la nuit heure par heure : nuages (prévision ; heure en cours : satellite), Soleil, Lune ; le meilleur créneau et la phrase
  const VERD = c => c == null ? null : c < 25 ? 'dégagé' : c < 50 ? 'quelques nuages' : c < 80 ? 'nuageux' : 'couvert';   // seuils de outils/ciel.py
  const VCOUL = { 'dégagé': '#58C4A4', 'quelques nuages': '#F6D06A', 'nuageux': '#F6A54C', 'couvert': '#9AA6BA' };
  const hN = t => `${paris(t).h}${NB}h`;
  // calculs de la nuit qui ne dépendent pas de l'heure affichée : refaits seulement si leurs données changent (la lecture redessine la page à chaque heure)
  const memoD = fn => { let k = null, r; return (...a) => { if (k && k.length === a.length && k.every((x, i) => x === a[i])) return r; r = fn(...a); k = a; return r; }; };
  const astroNuitM = memoD(astroNuit), eclipsesSoleilM = memoD(eclipsesSoleil), nuagesLieuM = memoD((N, la, lo, nom, lieu) => nuagesLieu(N, lieu));
  function analyse(AS, NL, obs, now) {
    const H = AS.heures.map(h => ({ ...h, c: NL && NL.val[h.t] != null ? NL.val[h.t] : null, noire: h.sol < -18, sombre: h.sol < -12 }));
    // heure en cours : l'observation prime ; la nuit, le satellite voit mal les nuages bas : il peut ajouter des nuages, jamais en retirer
    const kN = H.findIndex(h => now >= h.t && now < h.t + 36e5);
    if (kN >= 0 && obs) { const h = H[kN], co = Math.round(obs.c * 100); h.c = h.sol > -.8333 || h.c == null ? co : Math.max(h.c, co); h.obs = true; }
    let N = H.filter(h => h.noire); if (!N.length) N = H.filter(h => h.sombre);
    const connus = N.filter(h => h.c != null).length, okN = N.length > 0 && connus >= .8 * N.length;
    const run = lim => { let best = null, cur = null; H.forEach((h, k) => { const bon = N.includes(h) && h.c != null && h.c < lim; if (bon) { cur = cur && cur.b === k - 1 ? { a: cur.a, b: k } : { a: k, b: k }; if (!best || cur.b - cur.a > best.b - best.a) best = { ...cur }; } else cur = null; }); return best; };
    const moyN = okN ? N.filter(h => h.c != null).reduce((s, h) => s + h.c, 0) / connus : null;
    let cr = null, txt, court, niv;
    if (!okN) { txt = 'prévision des nuages indisponible'; court = 'nuages : prévision indisponible'; niv = 2; }
    else {
      const r1 = run(25), r2 = r1 ? null : run(50), r = r1 || r2, tout = r && r.a === H.indexOf(N[0]) && r.b === H.indexOf(N[N.length - 1]);
      if (r) { cr = { a: H[r.a].t, b: H[r.b].t + 36e5, clair: !!r1 };
        const quoi = r1 ? 'ciel dégagé' : 'quelques nuages';
        txt = tout ? `${quoi} toute la nuit` : r.a === r.b ? `${quoi} vers ${hN(cr.a)}` : `${quoi} de ${hN(cr.a)} à ${hN(cr.b)}`;
        if (!r1 && !tout) txt = `quelques nuages, le mieux de ${hN(cr.a)} à ${hN(cr.b)}`;
        court = txt; niv = r1 ? 0 : 1; }
      else { txt = moyN >= 80 ? 'ciel couvert toute la nuit' : 'nuageux toute la nuit'; court = txt; niv = 2; }
    }
    return { H, cr, txt, court, niv, kN, moyN, obs: kN >= 0 && H[kN].obs };
  }

  // la bande de la nuit (fiche) : nuages heure par heure, nuit noire, Lune levée, meilleur créneau, maintenant
  const coulNu = c => { const k = Math.max(0, Math.min(1, c / 100)), A = [[19, 34, 74], [74, 95, 135], [213, 220, 232]], i = k < .5 ? 0 : 1, f = k < .5 ? k * 2 : (k - .5) * 2, q = A[i].map((v, j) => Math.round(v + (A[i + 1][j] - v) * f)); return `rgb(${q.join(',')})`; };
  function Bande({ R, now, mob }) {
    const [r, W0] = kW(), W = Math.max(260, W0 || 0), H = R.H, n = H.length, lx = 46, cw = (W - lx - 2) / n, X = k => lx + k * cw, f = v => v.toFixed(1);
    const yC = 18, hC = 28, yN = yC + hC + 8, yL = yN + 11, yH = yL + 22, Ht = yH + 4;
    const pas = Math.max(1, Math.ceil(34 / cw)), txt = cw >= 21;   // heures : une étiquette toutes les « pas » heures, sans chevauchement ; % écrits seulement s'ils tiennent
    const kN = R.kN, xNow = kN >= 0 ? X(kN) + cw * (now - H[kN].t) / 36e5 : null;
    const a = R.cr ? H.findIndex(h => h.t === R.cr.a) : -1, b = R.cr ? H.findIndex(h => h.t === R.cr.b - 36e5) : -1;
    const lab = a >= 0 ? (R.cr.clair ? 'meilleur créneau' : 'moins nuageux') : '', lw = lab.length * 6.3, lxx = a >= 0 ? Math.max(lx, Math.min(W - lw - 2, (X(a) + X(b + 1)) / 2 - lw / 2)) : 0;
    return html`<div class="ci2-bd" ref=${r}>${W0 > 0 && html`<svg width=${W} height=${Ht} viewBox=${`0 0 ${W} ${Ht}`} role="img" aria-label=${`Nuages heure par heure cette nuit : ${H.map(h => `${hN(h.t)} ${h.c == null ? 'inconnu' : h.c + ' %'}`).join(', ')}`}>
      <text x="0" y=${yC + 18} font-size="11.5" fill="#5D6578">Nuages</text><text x="0" y=${yN + 6} font-size="11.5" fill="#5D6578">Nuit</text><text x="0" y=${yL + 6} font-size="11.5" fill="#5D6578">Lune</text>
      ${a >= 0 && html`<path d=${`M${f(X(a) + 1)} ${yC - 3}V${yC - 7}H${f(X(b + 1) - 1)}V${yC - 3}`} fill="none" stroke=${R.cr.clair ? '#1D6B43' : '#8A4B00'} stroke-width="1.5"/><text x=${f(lxx)} y=${yC - 9} font-size="11" font-weight="600" fill=${R.cr.clair ? '#1D6B43' : '#8A4B00'}>${lab}</text>`}
      ${H.map((h, k) => h.c == null ? html`<rect x=${f(X(k) + .5)} y=${yC} width=${f(cw - 1)} height=${hC} rx="2" fill="#F1EEE8" stroke="#DCD6CB" stroke-dasharray="2 2"/>`
        : html`<rect x=${f(X(k) + .5)} y=${yC} width=${f(cw - 1)} height=${hC} rx="2" fill=${coulNu(h.c)}/>${txt && html`<text x=${f(X(k) + cw / 2)} y=${yC + 18} text-anchor="middle" font-size=${cw >= 24 ? 10.5 : 9.5} font-weight="600" fill=${h.c > 62 ? '#13224A' : '#fff'}>${h.c}</text>`}`)}
      ${H.map((h, k) => html`<rect x=${f(X(k))} y=${yN} width=${f(cw + .3)} height="6" fill=${h.noire ? '#13224A' : h.sol < -.8333 ? '#8D9AB5' : '#F6D06A'}/>`)}
      ${H.map((h, k) => h.lune > 0 && html`<rect x=${f(X(k))} y=${yL} width=${f(cw + .3)} height="6" fill="#C9CED8"/>`)}
      ${H.map((h, k) => k % pas === 0 && X(k) + 14 < W && html`<text x=${f(X(k))} y=${yH} text-anchor="middle" font-size="11" fill="#5D6578">${paris(h.t).h}${NB}h</text>`)}
      ${xNow != null && html`<line x1=${f(xNow)} x2=${f(xNow)} y1=${yC - 2} y2=${yL + 8} stroke="#E0700F" stroke-width="2"/>`}
    </svg>`}
      <div class="ci2-bdl"><span><i style="background:linear-gradient(90deg,#13224A,#4A5F87,#D5DCE8)"></i>nuages (%) : sombre = dégagé</span><span><i style="background:#13224A"></i>nuit noire</span><span><i style="background:#C9CED8"></i>Lune levée</span>${xNow != null && html`<span><i style="background:#E0700F;width:3px"></i>maintenant${R.obs ? ' (satellite)' : ''}</span>`}</div></div>`;
  }

  // ---------- la page ----------
  let CIELC = {};   // la carte du ciel dessinée pour le dernier lieu (clé : lieu et instant)
  const nuitDe = ms => { const p = new Date(ms - 6 * 36e5); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(p); };   // comme ciel.py : après minuit, on parle encore de la nuit en cours
  const plDe = n => /^[AEIOUÉ]/.test(n) ? 'd’' : 'de ';
  function essaimTxt(ES) {
    const e = ES.find(x => x.jours_avant_pic === 0) || ES.find(x => x.jours_avant_pic === 1 && x.thz >= 15) || ES.find(x => x.actif && x.thz >= 15 && Math.abs(x.jours_avant_pic) <= 2);
    if (!e) return null;
    return { e, t: e.jours_avant_pic === 0 ? `les ${e.nom} au pic` : e.jours_avant_pic === 1 ? `pic des ${e.nom} demain` : e.jours_avant_pic < 0 ? `les ${e.nom}, juste après leur pic` : `les ${e.nom}, pic dans ${e.jours_avant_pic} jours` };
  }

  return function Ciel() {
    // repères de décor (noms et % des villes) : masqués par défaut, activables ; les points des villes (couleur = ciel prévu) et le nom du lieu suivi restent
    const [rep, setRep0] = useState(() => { try { return localStorage.getItem('emb-ci-reperes') === '1'; } catch (e) { return false; } }), setRep = v => { setRep0(v); try { localStorage.setItem('emb-ci-reperes', v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const M = useRef({}).current; if (!M.redess) M.redess = () => { if (M.dessine) M.dessine(); };
    useEffect(() => { let mort = false; KN.fond().then(() => { if (!mort) M.redess(); }, e => console.warn('ciel : terres', e)); return () => { mort = true; }; }, []);
    const pnF = E.usePnx('ciel', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const [hi, setHi] = useState(null), [jeu, setJeu] = useState(false), [cib, setCib] = useState(null), bulR = useRef(null);
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [NJ, setNJ] = useState(undefined), [AJ, setAJ] = useState(null), [vue, setVue] = useState(null), lim = useRef(null), [, tic] = useState(0);
    useEffect(() => { css3(); const t0 = document.title; document.title = 'Ciel de nuit · Embellie'; document.body.classList.add('ocean');
      // jour.json, puis nuit.json (nuages heure par heure) et astres.json (Station spatiale, éclipses de Soleil, étoiles) : sans eux, repli sur les calculs pour Paris
      const lit = (j, k, set) => { const f = j && j[k] && j[k].fichier; if (!f) { set(null); return; } fetch(E.img('ciel', f) + (j.maj ? '?v=' + j.maj.replace(/\D/g, '') : '')).then(r => r.ok ? r.json() : null).then(set).catch(() => set(null)); };
      E.charge('ciel').then(j => { setJ(j); lit(j, 'nuit_h', setNJ); lit(j, 'astres', setAJ); }).catch(e => { console.warn(e); setErr(true); });
      const it = setInterval(() => tic(x => x + 1), 5 * 6e4);   // « maintenant » et le satellite de l'heure en cours avancent
      return () => { clearInterval(it); document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { if (!jeu || !NJ || !Array.isArray(NJ.heures)) return; let id, t0 = performance.now(), d0 = M.tf != null ? M.tf : (M.hlo || 0);
      const f = n => { const lo = M.hlo || 0, hi1 = M.hhi != null ? M.hhi : NJ.heures.length - 1; let t = d0 + (n - t0) / 900;
        if (t > hi1) { t0 = n; d0 = lo; t = lo; } M.tf = t; const k = Math.min(hi1, Math.floor(t + 1e-6)); if (k !== M.hk) { M.hk = k; if (bulR.current) bulR.current.hidden = true; setHi(k); } M.redess(); id = requestAnimationFrame(f); };
      id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [jeu, NJ]);
    useEffect(() => { if (!mob || !cib) return; const f = document.querySelector('.ci3-ti2'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [cib]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données du ciel ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement du ciel…</p></main>`;
    const now = Date.now(), v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('ciel', f) + v;
    // le lieu : la ville choisie sur le site, sinon Paris (lieu de référence du calcul)
    const vc = E.ville ? E.ville() : null, lieu0 = vc && ok(vc.la) && ok(vc.lo) ? { nom: vc.nom, la: vc.la, lo: vc.lo, moi: true } : { nom: J.ville_ref || 'Paris', la: 48.857, lo: 2.352, moi: false };
    const lieu = cib ? { nom: cib.nom, la: cib.la, lo: cib.lo, moi: true, cible: true } : lieu0;
    const j0 = Date.parse(J.date + 'T11:00:00Z');
    let AS = null; try { AS = astroNuitM(lieu.la, lieu.lo, j0, J); } catch (e) { console.warn('ciel : calcul de la nuit', e); }
    const S = (AS && AS.soleil) || J.soleil || {}, L = (AS && AS.lune) || J.lune || {}, PA = ((AS && AS.planetes) || J.planetes || []).filter(Boolean), PL = PA.filter(p => p.visible && p.debut && p.fin);
    const HN = NJ && Array.isArray(NJ.heures) ? NJ.heures.map(h => Date.parse(h)) : [], nH = HN.length;
    const hLo = (() => { const c0 = S.coucher ? Date.parse(S.coucher) : null, k = c0 ? HN.findIndex(t => t >= c0 - 18e5) : -1; return k >= 0 ? k : 0; })();
    const hHi = (() => { const l0 = S.lever ? Date.parse(S.lever) : null; if (!l0) return Math.max(0, nH - 1); let k = nH - 1; while (k > hLo && HN[k] > l0 + 18e5) k--; return k; })();
    const hDef = (() => { if (!nH) return 0; const k = HN.findIndex(t => now >= t && now < t + 36e5); if (k >= hLo && k <= hHi) return k;
      const nn = S.nuit_noire ? Date.parse(S.nuit_noire) : null, k2 = nn ? HN.findIndex(t => t >= nn - 18e5) : -1; return k2 >= hLo && k2 <= hHi ? k2 : hLo; })();
    const hIdx = hi != null && hi >= hLo && hi <= hHi ? hi : hDef; M.hlo = hLo; M.hhi = hHi; M.jeu = jeu; if (!jeu) M.tf = hIdx;
    const hLab = k => HN[k] != null ? `${paris(HN[k]).h}${NB}h` : '';
    const VH = new Map(((NJ && NJ.villes) || []).filter(x => x && x.c).map(x => [slugC(x.nom), x]));
    const NL = NJ ? nuagesLieuM(NJ, lieu.la, lieu.lo, lieu.nom, lieu) : null, obs = E.nuagesObs ? E.nuagesObs(lieu.la, lieu.lo) : null;
    const R = AS ? analyse(AS, NL, obs, now) : null;
    const ES = (J.essaims || []).filter(Boolean), et = essaimTxt(ES), EC0 = (J.eclipses || []).filter(x => x && x.h), IS0 = ((J.iss || {}).passages || []).filter(x => x && x.debut);
    // Station spatiale et éclipses vues du lieu (astres.json) ; sans ce fichier : celles de Paris, et la page le dit
    let IS = null, EC = null; try { if (AJ && AJ.iss) IS = issPassages(AJ.iss, lieu.la, lieu.lo, Math.max(now, Date.parse(String(AJ.iss.t0).replace(' UTC', 'Z')) || 0)); } catch (e) { console.warn('ciel : Station spatiale', e); }
    try { if (AJ && AJ.eclipses_soleil) { const NOTE = {}; EC0.forEach(e => { if (e.note) NOTE[e.h.slice(0, 10)] = e.note; });
      EC = [...eclipsesSoleilM(AJ.eclipses_soleil, lieu.la, lieu.lo).map(e => ({ ...e, type: `Éclipse de Soleil ${e.totale ? 'totale' : 'partielle'} à ${lieu.nom}`, note: NOTE[e.h.slice(0, 10)] })),
        ...EC0.filter(e => e.corps === 'lune').map(e => eclipseLuneVue(e, lieu.la, lieu.lo))].sort((a, b) => Date.parse(a.h) - Date.parse(b.h)); } } catch (e) { console.warn('ciel : éclipses', e); EC = null; }
    const issL = IS ? lieu.nom : J.ville_ref || 'Paris', ecL = EC ? lieu.nom : J.ville_ref || 'Paris';
    if (!IS) IS = IS0; if (!EC) EC = EC0.map(e => ({ ...e, visible: e.visible_france }));
    const srcN = (J.nuages && J.nuages.source) || (NJ && NJ.source) || ((/nuages prévus\s*:\s*([^.;(]+)/.exec(J.sources || '') || [])[1] || '').trim();   // la source déclarée par le calcul
    const V = (J.villes || []).filter(x => x && ok(x.nuages)), Vs = V.slice().sort((a, b) => a.nuages - b.nuages), nDeg = V.filter(x => x.verdict === 'dégagé').length;
    const nuOk = J.nuages ? J.nuages.disponible !== false : V.length > 0;
    const enRetard = J.date !== nuitDe(now), ancien = J.maj && now - Date.parse(J.maj) > 30 * 36e5;
    const d1 = J.date, p1 = paris(Date.parse(d1 + 'T12:00:00Z')), p2 = paris(Date.parse(d1 + 'T12:00:00Z') + 864e5);
    const nuitTxt = `nuit du ${p1.j} ${p1.d} au ${p2.j} ${p2.d} ${p2.m}`;
    const illum = ok(L.illum) ? `${Math.round(L.illum * 100)}${NB}%` : null;
    // la réponse en une ligne
    // sans les nuages heure par heure (nuit.json absent ou lieu hors de la carte) : la moyenne de la nuit de la ville si elle est dans la liste
    const vL = V.find(x => slugC(x.nom) === slugC(lieu.nom) && dKm(x.la, x.lo, lieu.la, lieu.lo) < 5), moyL = vL ? `${vL.verdict} (${vL.nuages}${NB}% de nuages en moyenne)` : null;
    const ciel1 = !nuOk ? 'nuages : prévision indisponible' : R && NL ? R.txt : moyL ? `ciel ${moyL}`.replace('ciel quelques', 'quelques').replace('ciel nuageux', 'nuageux').replace('ciel couvert', 'couvert') : lieu.moi ? 'nuages heure par heure indisponibles ici' : `ciel dégagé dans ${nDeg} ville${nDeg > 1 ? 's' : ''} sur ${V.length}`;
    const morceaux = [ciel1, illum && `Lune à ${illum}`, et && et.t].filter(Boolean);
    const quoi = lieu.moi ? `Cette nuit à ${lieu.nom} : ${morceaux.join(', ')}` : `Cette nuit : ${morceaux.join(', ')}`;
    const pill = enRetard || ancien ? { n: 1, t: `Données de la ${nuitTxt} : mise à jour en retard` } : !nuOk ? { n: 1, t: 'Prévision des nuages indisponible pour le moment' } : null;
    const nivU = pill ? 1 : R && NL ? R.niv : vL && lieu.moi ? ({ 'dégagé': 0, 'quelques nuages': 1 })[vL.verdict] ?? 2 : nDeg >= V.length / 2 ? 0 : 2;

    // ---------- dimensions du haut (mêmes règles que Cyclones) ----------
    const hH = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hH - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hH)));
    // ordinateur : la réponse peut prendre 2 lignes, la zone de la carte commence dessous
    const lgD = Math.max(1, Math.ceil(quoi.length * 10.4 / Math.max(300, Wv - 470 - Math.max(24, (Wv - 1240) / 2)))), hautT = mob ? 66 : 176 + 26 * (Math.min(3, lgD) - 1) + (nH > 1 && vue !== 'ciel' ? 52 : 0), pnD = pnF ? 24 : 380 + Math.max(16, (Wv - 1240) / 2) + 24, Lm = mob ? 8 : Math.max(24, (Wv - 1240) / 2);
    const FRm = mob && nH > 1 && vue !== 'ciel' ? 56 : 0;   // mobile : la frise des heures au-dessus des boutons du bas
    const mg = mob ? [hautT, 0, TIROIR + RUB + 18 + FRm, 0] : [hautT, pnD, 54, 0];
    const CN = nuOk && J.carte_nuages && J.carte_nuages.fichier ? J.carte_nuages : null;
    // carte du ciel : dessinée dans la page pour le lieu (étoiles et lignes d'astres.json) à 21 h, ou à la nuit noire si elle est plus tardive ; sinon l'image de Paris
    const soirT = (() => { const t21 = Date.parse(J.date + 'T20:00:00Z') - (paris(Date.parse(J.date + 'T20:00:00Z')).h - 21) * 36e5, nn0 = S.nuit_noire ? Date.parse(S.nuit_noire) : null; return nn0 && nn0 > t21 ? nn0 : t21; })();
    const CK = AJ && AJ.etoiles ? `${lieu.la},${lieu.lo},${soirT}` : null;
    if (CK && (!CIELC.k || CIELC.k !== CK)) { try { const r = carteCiel(AJ, lieu.la, lieu.lo, soirT, PA, J.lune && J.lune.angle); CIELC = { k: CK, peint: r.peint, etiquettes: r.etiquettes, taille: r.taille }; } catch (e) { console.warn('ciel : carte du ciel', e); CIELC = {}; } }
    const CC = CK && CIELC.k === CK ? { fichier: null, src: null, peint: CIELC.peint, taille: CIELC.taille, etiquettes: CIELC.etiquettes, lieu: lieu.nom } : J.carte_ciel && J.carte_ciel.fichier ? { ...J.carte_ciel, lieu: J.ville_ref || 'Paris' } : null;
    const hCiel = CC && CC.lieu === lieu.nom ? paris(soirT).h : 21;
    const vu = vue === 'ciel' && CC ? 'ciel' : vue === 'nuages' || !CC ? 'nuages' : CN ? 'nuages' : 'ciel';
    // place de l'image dans la carte (vue de départ) : toute la carte des nuages dans la zone libre ; le ciel en pleine hauteur, centré sur le sud
    const zx0 = Lm, zx1 = Wv - (mob ? 8 : mg[1]), zy0 = mg[0] + 6, zy1 = Hm - mg[2] - 6, zw = zx1 - zx0, zh = zy1 - zy0;
    const place = (iw, ih, plein) => { const s = plein ? zh / ih : Math.min(zw / iw, zh / ih); return { s, L0: (zx0 + zx1) / 2 - iw * s / 2, T0: zy0 + (zh - ih * s) / 2, IW: iw * s, IH: ih * s, W: Wv, H: Hm }; };
    const IMG = vu === 'nuages' ? (CN ? { src: url(CN.fichier), voile: CN.voile ? url(CN.voile) : null, coul: CN.couleurs, t: CN.taille || [900, 940], plein: false } : null) : { src: CC.peint ? null : CC.src || url(CC.fichier), peint: CC.peint, t: CC.taille || [1600, 760], plein: true };
    const B0 = IMG ? place(IMG.t[0], IMG.t[1], IMG.plein) : null;
    // la vue reste dans les limites de l'image (borne de la carte zoomée de Cyclones), zoom de 1 à 6
    // zoom : jusqu'à ×6 quand la carte est dessinée en vectoriel ; avec une image seule (anciennes données), jusqu'au niveau net (1,25 px d'écran par px de l'image)
    const sMax = !IMG || IMG.peint || IMG.voile || !B0 ? 6 : Math.max(2, Math.min(6, IMG.t[0] * 1.25 / (B0.IW * Math.min(3, window.devicePixelRatio || 1))));
    const borne = n => { const l = B0; if (!l) return { s: 1, x: 0, y: 0 }; const s = E.cl(n.s, 1, sMax);
      let ax = zx1 - (l.L0 + l.IW) * s, bx = zx0 - l.L0 * s, ay = zy1 - (l.T0 + l.IH) * s, by = zy0 - l.T0 * s;
      if (s <= 1.001) { ax = Math.min(ax, 0); bx = Math.max(bx, 0); ay = Math.min(ay, 0); by = Math.max(by, 0); }
      return { s, x: E.cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: E.cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    // étiquettes posées à droite, à gauche, dessous ou dessus, sans toucher une autre étiquette ni un point ; jamais sous le titre, la fiche ou le ruban ; sinon le nom seul, sinon rien
    // zones des boutons posés sur la carte (− + « Vue d'ensemble », aide « Pincez pour zoomer ») : aucune étiquette dessous
    const bO = TIROIR + RUB + 22 + FRm, ZI = mob ? [[Wv - 12 - 180, Hm - bO - 40, Wv, Hm - bO + 4]] : [[Lm - 4, Hm - 68 - 40, Lm + 260, Hm - 64]];
    const placeEti = Ls => { const pris = Ls.map(l => [l.x - 8, l.y - 8, l.x + 8, l.y + 8, l]), lw = t => t.length * 6.6 + 16, H2 = 11, res = new Map(), yMin = mg[0] + 2, yMax = Hm - mg[2], xMax = mob ? Wv - 4 : Wv - mg[1] + 10;
      for (const l of Ls) { let r = null;
        for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t), e = l.moi ? 14 : 10;
          // la ville choisie essaie aussi des places en biais (son étiquette ne doit jamais manquer)
          const cand = [[l.x + e, l.y - H2], [l.x - e - w, l.y - H2], [l.x - w / 2, l.y + e], [l.x - w / 2, l.y - e - 2 * H2], ...(l.moi ? [[l.x + e, l.y - H2 - 26], [l.x + e, l.y - H2 + 26], [l.x - e - w, l.y - H2 - 26], [l.x - e - w, l.y - H2 + 26], [l.x - w / 2, l.y + e + 24], [l.x - w / 2, l.y - e - 2 * H2 - 24]] : [])];
          for (const [x0, y0] of cand) { const b = [x0, y0, x0 + w, y0 + 2 * H2];
            if (b[0] < 4 || b[2] > xMax || b[1] < yMin || b[3] > yMax) continue;
            if (ZI.some(z => b[0] < z[2] && b[2] > z[0] && b[1] < z[3] && b[3] > z[1])) continue;   // pas sous les boutons de zoom ni l'aide
            if (pris.some(q => q[4] !== l && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
            r = { b, court: t !== l.t }; pris.push([...b, l]); break; }
          if (r) break; }
        res.set(l, r); }
      return res; };
    // position de l'étiquette (boîte b en px de la carte) dans le repère du point (son coin haut gauche ; sz = taille du point)
    const posE = (b, m) => { const sz = m.moi ? 22 : 13, t = `top:${(b[1] - m.y + sz / 2 + 1).toFixed(1)}px`; return b[2] <= m.x ? `right:${(m.x + sz / 2 - b[2]).toFixed(1)}px;${t}` : b[0] >= m.x ? `left:${(b[0] - m.x + sz / 2).toFixed(1)}px;${t}` : `left:${(sz / 2).toFixed(1)}px;transform:translateX(-50%);${t}`; };   // à gauche du point : calée par la droite ; dessus ou dessous : centrée
    const verdMoi = R && NL ? (R.cr ? (R.cr.clair ? `dégagé ${hN(R.cr.a)} → ${hN(R.cr.b)}` : `éclaircies ${hN(R.cr.a)} → ${hN(R.cr.b)}`) : R.court.replace(' toute la nuit', '')) : null;
    // le canevas : carte du ciel dessinée en vectoriel, ou carte des nuages = mer, terres et côtes vectorielles (Natural Earth) sous le voile des nuages calculé
    M.dessine = () => { const cv = M.cv && M.cv.current, Vw = M.vue; if (!cv || !Vw || !IMG || !B0) return; const g = KN.toile(cv, Wv, Hm), r = g.r, l = B0, k = l.s * Vw.s, x0 = l.L0 * Vw.s + Vw.x, y0 = l.T0 * Vw.s + Vw.y, iw = IMG.t[0], ih = IMG.t[1];
      if (IMG.peint) { g.save(); g.setTransform(r * k, 0, 0, r * k, r * x0, r * y0); g.beginPath(); g.rect(0, 0, iw, ih); g.clip(); IMG.peint(g, Vw.s); g.restore(); return; }
      if (!CN) return; const C = IMG.coul || {}, [lo0, la0, lo1, la1] = CN.bbox || [-5.5, 41, 10, 51.5];
      g.fillStyle = C.mer || '#0C162E'; g.fillRect(0, 0, Wv, Hm);
      const PT = KN.chemin(`ci|${lo0}|${la0}|${lo1}|${la1}|${iw}|${ih}`, (lo, la) => [(lo - lo0) / (lo1 - lo0) * iw, (la1 - la) / (la1 - la0) * ih], o => o[3] >= la0 - 8 && o[1] <= la1 + 8 && o[2] >= lo0 - 12 && o[0] <= lo1 + 12, (lo0 + lo1) / 2);
      M.PT = PT; if (PT) KN.terres(g, M, PT, k, x0, y0, Wv, Hm, !!M.jeu, { f: C.terre || '#2C3C60' });   // lecture : terres et côtes peintes une fois, recollées à chaque image
      const G = cnGrille(NJ);
      if (G && PT) { const n = NJ.heures.length, tf = E.cl(M.tf != null ? M.tf : 0, 0, n - 1), k0 = Math.floor(tf), f = tf - k0, A = cnChamp(NJ, k0), B = f > .01 && k0 + 1 < n ? cnChamp(NJ, k0 + 1) : null;
        const sx = lo => x0 + (lo - lo0) / (lo1 - lo0) * iw * k, sy = la => y0 + (la1 - la) / (la1 - la0) * ih * k, dg = G.pas / CNF;
        const ex0 = sx(G.lo_ouest - dg / 2), ex1 = sx(G.lo_ouest + (G.nx - 1) * G.pas + dg / 2), ey0 = sy(G.la_nord + dg / 2), ey1 = sy(G.la_nord - (G.ny - 1) * G.pas - dg / 2);
        const rr = Math.min(2, r), cx0 = Math.max(0, Math.floor(ex0)), cy0 = Math.max(0, Math.floor(ey0)), cx1 = Math.min(Wv, Math.ceil(ex1)), cy1 = Math.min(Hm, Math.ceil(ey1));
        if (A && cx1 > cx0 && cy1 > cy0) { const w = Math.round((cx1 - cx0) * rr), h = Math.round((cy1 - cy0) * rr), cle = [cx0, cy0, w, h, ex0.toFixed(1), ey0.toFixed(1), (ex1 - ex0).toFixed(1), tf.toFixed(3), N0(NJ)].join('|');
          let O = M.cnO; if (!O || O.cle !== cle) { O = M.cnO = O || document.createElement('canvas'); const dx = (ex0 - cx0) * rr, dy = (ey0 - cy0) * rr, dw = (ex1 - ex0) * rr, dh = (ey1 - ey0) * rr;
            if (M.jeu) { const ms = rr === r ? Object.assign(q => q.setTransform(rr * k, 0, 0, rr * k, rr * (x0 - cx0), rr * (y0 - cy0)), { PT }) : null;   // masque des terres (même pixel que la toile)
              O.msq = cnLecture(M, NJ, O, [cx0, cy0, w, h, ex0.toFixed(1), ey0.toFixed(1), (ex1 - ex0).toFixed(1), N0(NJ), rr === r].join('|'), w, h, dx, dy, dw, dh, k0, f, n, ms); }
            else { O.msq = false; if (O.width !== w || O.height !== h) { O.width = w; O.height = h; } const q = O.getContext('2d', { willReadFrequently: true });
              q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.clearRect(0, 0, w, h);
              q.globalAlpha = 1; q.drawImage(A, dx, dy, dw, dh); if (B) { q.globalAlpha = f; q.drawImage(B, dx, dy, dw, dh); q.globalAlpha = 1; }
              const im = q.getImageData(0, 0, w, h), d = im.data;
              for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) { d[i + 3] = 0; continue; } const o = d[i] << 2; d[i] = CN_LUT[o]; d[i + 1] = CN_LUT[o + 1]; d[i + 2] = CN_LUT[o + 2]; d[i + 3] = CN_LUT[o + 3]; }
              q.putImageData(im, 0, 0); }
            O.cle = cle; }
          if (O.msq) g.drawImage(O, cx0, cy0, cx1 - cx0, cy1 - cy0);   // lecture : terres déjà découpées par le masque
          else { g.save(); g.setTransform(r * k, 0, 0, r * k, r * x0, r * y0); g.clip(PT, 'evenodd'); g.setTransform(r, 0, 0, r, 0, 0); g.drawImage(O, cx0, cy0, cx1 - cx0, cy1 - cy0); g.restore(); } } }
      else if (IMG.voile) { const e = KN.img(IMG.voile); g.save(); g.beginPath(); g.rect(x0, y0, iw * k, ih * k); g.clip(); if (e.ok) g.drawImage(e.im, x0, y0, iw * k, ih * k); else if (!e.ko) e.cb.add(M.redess); g.restore(); }
      if (PT) KN.terres(g, M.cot || (M.cot = {}), PT, k, x0, y0, Wv, Hm, !!M.jeu, { c: C.cote || '#FFC85A', w: 1 }); };
    const rendu = Vw => { if (!IMG) return null; M.vue = Vw; const l = B0, X = px => (l.L0 + px * l.s) * Vw.s + Vw.x, Y = py => (l.T0 + py * l.s) * Vw.s + Vw.y;
      const altC = vu === 'nuages' ? 'Carte des nuages prévus en moyenne cette nuit, de la nuit noire à 5 h' : `Le ciel vers le sud à ${hCiel} h, vu de ${CC.lieu}`;
      const img = IMG.peint || IMG.voile ? html`<${Toile} M=${M} W=${Wv} H=${Hm}/><span role="img" aria-label=${altC}></span>` : html`<img class=${vu === 'nuages' ? 'ci3-fo' : ''} src=${IMG.src} alt=${vu === 'nuages' ? 'Carte des nuages prévus en moyenne cette nuit, de la nuit noire à 5 h' : `Le ciel vers le sud à ${hCiel} h, vu de ${CC.lieu}`} draggable="false" style=${`left:${X(0).toFixed(1)}px;top:${Y(0).toFixed(1)}px;width:${(IMG.t[0] * l.s * Vw.s).toFixed(1)}px;height:${(IMG.t[1] * l.s * Vw.s).toFixed(1)}px`}/>`;
      if (vu === 'ciel') {
        const et2 = (CC.etiquettes || []).filter(e => ok(e.x) && ok(e.y)).map(e => ({ x: X(e.x * IMG.t[0]), y: Y(e.y * IMG.t[1]), nom: e.nom, type: e.type })).filter(e => e.y > mg[0] + 4 && e.y < Hm - mg[2] && e.x > 4 && e.x < (mob ? Wv - 4 : Wv - mg[1]));
        return html`<div class="ci3-ws">${img}${et2.map(e => html`<span class=${'ci3-as ' + (e.type === 'lune' ? 'ci3-lu' : 'ci3-pl')} style=${`left:${e.x.toFixed(1)}px;top:${(e.y - (e.type === 'lune' ? 30 : 18) * Vw.s ** .5).toFixed(1)}px`}>${e.nom}</span>`)}</div>`; }
      const [lo0, la0, lo1, la1] = CN.bbox || [-5.5, 41, 10, 51.5], P = (la, lo) => [X((lo - lo0) / (lo1 - lo0) * IMG.t[0]), Y((la1 - la) / (la1 - la0) * IMG.t[1])];
      const dans = (x, y) => x > -20 && x < Wv + 20 && y > -20 && y < Hm + 20;
      const Ls = [], nuH = x => { const q = VH.get(slugC(x.nom)), v = q && q.c ? q.c[hIdx] : null; return v != null ? v : x.nuages; };
      if (lieu.moi && lieu.la > la0 && lieu.la < la1 && lieu.lo > lo0 && lieu.lo < lo1) { const [x, y] = P(lieu.la, lieu.lo), vM = NL && NL.val ? NL.val[HN[hIdx]] : null;
        const dM = vM != null ? `${vM}${NB}% à ${hLab(hIdx)}` : verdMoi; Ls.push({ x, y, moi: true, t: dM ? `${lieu.nom} · ${dM}` : lieu.nom, c: lieu.nom, nom: lieu.nom, det: dM, col: vM != null ? VCOUL[VERD(vM)] : null }); }
      V.filter(x => !(lieu.moi && slugC(x.nom) === slugC(lieu.nom))).forEach(x => { const [px, py] = P(x.la, x.lo), gd = rep || slugC(x.nom) === slugC(lieu0.nom), vh = nuH(x);
        if (dans(px, py)) Ls.push({ x: px, y: py, t: gd ? `${x.nom} ${vh}${NB}%` : '', c: gd ? x.nom : '', nom: x.nom, det: `${vh}${NB}%`, col: VCOUL[VERD(vh)] || '#B8C4D6', v: vh, la: x.la, lo: x.lo }); });
      const pl = placeEti(Ls);
      // survol (souris) ou toucher (doigt) sur la carte : la part de nuages à l'heure affichée, à cet endroit (sur la terre, dans la grille)
      const montre = (e, doigt) => { const b = bulR.current; if (!b) return; if (e.target.closest && e.target.closest('.cn-pt')) { b.hidden = true; return; }
        const r = e.currentTarget.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, ix = ((sx - Vw.x) / Vw.s - l.L0) / l.s, iy = ((sy - Vw.y) / Vw.s - l.T0) / l.s;
        const lo = lo0 + ix / IMG.t[0] * (lo1 - lo0), la = la1 - iy / IMG.t[1] * (la1 - la0), v = cnPoint(NJ, M.tf != null ? M.tf : hIdx, la, lo);
        const PT = M.PT; if (!CNP) CNP = document.createElement('canvas').getContext('2d');
        if (v == null || !PT || !CNP.isPointInPath(PT, ix, iy, 'evenodd')) { b.hidden = true; return; }
        const vr = Math.round(v), vd = VERD(vr); b.innerHTML = `<b>${vr}${NB}%</b> de nuages<span><i style="background:${VCOUL[vd]}"></i>${vd} · ${hLab(Math.round(M.tf != null ? M.tf : hIdx))}</span>`;
        b.hidden = false; const bw = b.offsetWidth || 150, bh = b.offsetHeight || 44; let bx = sx + 14, by = sy - bh - 10; if (bx + bw > Wv - 8) bx = sx - bw - 14; if (by < 8) by = sy + 16;
        b.style.left = bx.toFixed(0) + 'px'; b.style.top = by.toFixed(0) + 'px'; if (doigt) { clearTimeout(M.tB); M.tB = setTimeout(() => { b.hidden = true; }, 3500); } };
      const ouvre = m => { if (bulR.current) bulR.current.hidden = true; if (E.pnxOuvre) E.pnxOuvre('ciel'); if (slugC(m.nom) === slugC(lieu0.nom) && lieu0.moi) setCib(null); else setCib({ nom: m.nom, la: m.la, lo: m.lo }); };
      return html`<div class="ci3-ws" onPointerMove=${e => { if (e.pointerType === 'mouse' && !e.buttons) montre(e); }} onPointerLeave=${e => { if (e.pointerType === 'mouse' && bulR.current) bulR.current.hidden = true; }} onClick=${e => { if (!e.target.closest('.cn-pt')) montre(e, e.pointerType !== 'mouse'); }}>${img}${Ls.map(m => { const p = pl.get(m), lab = p && html`<span style=${posE(p.b, m)}>${m.nom}${!p.court && m.det && html` <em>${m.det}</em>`}</span>`;
        if (m.moi) return html`<span class="ci3-mk ci3-moi cn-moi" style=${`left:${m.x.toFixed(1)}px;top:${m.y.toFixed(1)}px`}><i style=${`background:${m.col || VCOUL[R && NL && R.moyN != null ? VERD(R.moyN) : vL ? vL.verdict : ''] || '#2563C9'}`}></i>${lab}</span>`;
        return html`<button type="button" class="ci3-mk cn-pt" style=${`left:${m.x.toFixed(1)}px;top:${m.y.toFixed(1)}px`} aria-label=${`${m.nom} : ${m.det} de nuages à ${hLab(hIdx)}, voir sa nuit`} title=${`${m.nom} · ${m.det} à ${hLab(hIdx)}`} onClick=${() => ouvre(m)}><i style=${`background:${m.col}`}></i>${lab}</button>`; })}<div class="cn-bul" ref=${bulR} hidden></div></div>`; };
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22 + FRm}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:68px`;
    const btRep = vu === 'nuages' && E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'ci3-ens', detail: 'les noms des villes et la part de nuages' });
    const carte = IMG ? html`<${Geste} key=${vu + Hm + Wv} v0=${{ s: 1, x: 0, y: 0 }} borne=${borne} mob=${mob} outils=${outils} rendu=${rendu} extra=${btRep}/>`
      : html`<div class="ci3-vide">La prévision des nuages n’est pas disponible pour le moment : la carte reviendra à la prochaine mise à jour.</div>`;
    const sw = html`<div class="ci3-sw" role="group" aria-label="Choisir la carte"><button type="button" aria-pressed=${vu === 'nuages'} onClick=${() => setVue('nuages')}>Nuages cette nuit</button>${CC && html`<button type="button" aria-pressed=${vu === 'ciel'} onClick=${() => setVue('ciel')}>Ciel vers le sud à ${hCiel}${NB}h</button>`}</div>`;
    const titre = html`<div class="ci3-ti"><h1>Ciel de nuit</h1><p>${mob ? `${p1.j.slice(0, 3)}. ${p1.d} → ${p2.j.slice(0, 3)}. ${p2.d}` : `Nuages, Lune, planètes et étoiles filantes · ${nuitTxt}`}</p></div>`;
    const CPT = ['#58C4A4', '#F6A54C', '#9AA6BA'];
    const verdict = mob ? html`<p class=${'ci3-un' + (pill ? ' ci3-unl' : '')} title=${quoi}><i style=${`background:${CPT[nivU]}`}></i>${pill ? pill.t : (lieu.moi ? `${lieu.nom} : ${morceaux.join(' · ')}` : morceaux.join(' · '))}</p>`
      : html`<div class="ci3-vd"><b>${quoi}</b>${pill && html`<span class="ci2-pl ci3-pl"><i style="background:#F6A54C"></i>${pill.t}</span>`}</div>`;
    // la fiche de la nuit, pour le lieu
    const nn = S.nuit_noire && S.fin_nuit_noire, lc = L.coucher && Date.parse(L.coucher), ll = L.lever && Date.parse(L.lever), nS = Date.parse(S.coucher || 0), nE = Date.parse(S.lever || 0);
    const luneTxt = lc && lc > nS && lc < nE ? `se couche à ${hh(L.coucher)}` : ll && ll > nS && ll < nE ? `se lève à ${hh(L.lever)}` : R && R.H.every(h => h.lune > 0 || h.sol > -.8333) ? 'levée toute la nuit' : R && R.H.every(h => h.lune <= 0 || h.sol > -.8333) ? 'absente de la nuit' : '';
    const luneG = R && R.cr && ok(L.illum) && L.illum >= .4 ? R.H.filter(h => h.t >= R.cr.a && h.t < R.cr.b && h.lune > 0).length : 0;
    const conseil = R && R.cr && R.cr.clair ? (luneG ? `La Lune, éclairée à ${illum}, est levée pendant ${luneG} des ${Math.round((R.cr.b - R.cr.a) / 36e5)} heures de ce créneau : elle pâlit les étoiles faibles.` : ok(L.illum) && L.illum < .4 ? 'Lune fine ou couchée pendant ce créneau : bonnes conditions, loin des lumières de la ville.' : 'Lune couchée pendant ce créneau : bonnes conditions, loin des lumières de la ville.') : null;
    const runT = J.nuages && J.nuages.run ? paris(Date.parse(J.nuages.run)) : null;
    const fiche = html`<div class="ci2-fi">
      ${lieu.cible && html`<button type="button" class="cn-retour" onClick=${() => setCib(null)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>${lieu0.moi ? `Revenir à ${lieu0.nom}` : 'Revenir à la vue d’ensemble'}</button>`}
      <p class="ci2-lab">${lieu.moi ? `Cette nuit à ${lieu.nom}` : `Cette nuit · calculs pour ${lieu.nom}`}</p>
      <div class="ci2-v"><h2>${R && NL ? MAJ(R.txt) : nuOk && moyL ? MAJ(ciel1) : !nuOk || lieu.moi ? 'Prévision des nuages indisponible' : `Ciel dégagé dans ${nDeg} ville${nDeg > 1 ? 's' : ''} sur ${V.length}`}</h2>
        <span>${R && NL ? (R.moyN != null ? `${Math.round(R.moyN)}${NB}% de nuages en moyenne pendant la nuit noire (${VERD(R.moyN)})` : '') : !lieu.moi && nuOk && Vs.length ? `Le plus dégagé : ${Vs.slice(0, 3).map(x => `${x.nom} (${x.nuages}${NB}%)`).join(', ')}` : ''}</span></div>
      ${R && NL && html`<${Bande} R=${R} now=${now} mob=${mob}/>`}
      ${conseil && html`<p class="ci2-src" style="font-size:13px;color:#13224A">${conseil}</p>`}
      <dl class="ci2-dl">
        <div><dt>Nuit noire</dt><dd>${nn ? `${hh(S.nuit_noire)} → ${hh(S.fin_nuit_noire)}` : 'pas cette nuit'}<small>${S.coucher ? `coucher du Soleil ${hh(S.coucher)}` : ''}</small></dd></div>
        <div><dt>Lune</dt><dd>${illum ? `${illum} éclairée` : '—'}<small>${[L.phase && L.phase.toLowerCase(), luneTxt].filter(Boolean).join(', ')}</small></dd></div>
        <div><dt>Planètes à voir</dt><dd>${PL.length ? PL.map(p => p.nom).join(', ') : 'aucune'}<small>${PL.length ? PL.slice(0, 2).map(p => `${p.nom} ${p.quand}`).join(' ; ') : ''}</small></dd></div>
        <div><dt>Étoiles filantes</dt><dd>${et ? et.e.nom : ES[0] ? ES[0].nom : '—'}<small>${et ? (ok(et.e.thz) ? `jusqu’à ${et.e.thz} par heure sous un ciel parfait` : '') : ES[0] ? `pic ${jour(ES[0].pic)}` : 'aucun essaim dans les 60 jours'}</small></dd></div></dl>
      ${IS.length > 0 && html`<p class="ci2-src" style="font-size:13px;color:#13224A"><b>Station spatiale</b> : prochain passage visible ${jour(IS[0].debut).replace(/ \S+$/, '')} à ${hh(IS[0].debut)}, jusqu’à ${IS[0].haut}° de hauteur, ${IS[0].de} → ${IS[0].vers}${issL !== lieu.nom ? ` (vu de ${issL})` : ''}.</p>`}
      ${!lieu.moi && html`<div class="ci2-mn"><b>Les heures de chez toi</b>Choisis ta ville avec la recherche en haut de la page : la nuit, la Lune, les planètes et les nuages seront calculés pour elle.</div>`}
      <p class="ci2-src">${enRetard || ancien ? html`<span class="ci2-vx">Calcul du ${J.maj ? jourH(J.maj) : '—'} : mise à jour en retard. </span>` : ''}${!nuOk ? 'Nuages : prévision indisponible pour le moment' : html`Nuages : prévision ${srcN}${runT ? ` du ${runT.d} ${runT.m} à ${runT.h}${NB}h` : ''}${NL && !NL.ville ? ', interpolée entre les points de la carte' : ''}${R && R.obs ? ' ; heure en cours : satellite (EUMETSAT)' : ''}`}. Heures calculées pour ${lieu.nom}${AS ? '' : ' (calcul de la page indisponible : heures de Paris)'}.</p></div>`;
    const frise = vu === 'nuages' && nH > 1 && html`<div class=${'cn-fr' + (mob ? ' cn-frm' : '')} style=${mob ? `bottom:${TIROIR + 10 + RUB + 8}px` : ''}>
      <button type="button" class="cn-play" aria-pressed=${jeu} aria-label=${jeu ? 'Arrêter la lecture' : 'Faire défiler les heures de la nuit'} title=${jeu ? 'Arrêter' : 'Lecture'} onClick=${() => { if (!jeu) M.tf = hIdx >= hHi ? hLo : hIdx; setJeu(!jeu); }}>${jeu
        ? html`<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`
        : html`<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5z"/></svg>`}</button>
      <span class="cn-hl">${hLab(hIdx)}</span>
      <span class="cn-rw"><input type="range" class="cn-rng" min=${hLo} max=${hHi} step="1" value=${hIdx} aria-label="Heure affichée sur la carte" aria-valuetext=${hLab(hIdx)} onInput=${e => { setJeu(false); M.tf = null; if (bulR.current) bulR.current.hidden = true; setHi(+e.target.value); }}/>
        <span class="cn-tk" aria-hidden="true">${HN.map((t, k) => k >= hLo && k <= hHi && (paris(t).h % 3 === 0) ? html`<em style=${`left:${((k - hLo) / Math.max(1, hHi - hLo) * 100).toFixed(2)}%`}>${paris(t).h}${mob ? '' : NB + 'h'}</em>` : null)}</span></span></div>`;
    const bandTxt = html`<span>Nuit noire <b>${nn ? `${hh(S.nuit_noire)} → ${hh(S.fin_nuit_noire)}` : '—'}</b> à ${lieu.nom}</span><span>Lune <b>${illum || '—'}</b></span>${nuOk && V.length > 0 && html`<span><b>${nDeg} ville${nDeg > 1 ? 's' : ''} sur ${V.length}</b> au ciel dégagé</span>`}`;
    const legC = vu === 'nuages' ? html`<span class="ci3-sbl cn-lg"><span class="cn-lgc">${CN_NOMS.map(([n, c]) => html`<span><b style=${`background:${c}`}></b>${n}</span>`)}</span><span class="cn-lgs">points : ciel à cette heure dans les villes</span></span>`
      : html`<span class="ci3-sbl">Vu de ${CC && CC.lieu} à ${hCiel}${NB}h · planètes en jaune · étoiles visibles à l’œil nu, reliées en constellations</span>`;
    const legM = vu === 'nuages' ? `Sur la carte : les nuages prévus à l’heure choisie sur la frise (${CN_NOMS.map(x => x[0]).join(', ')} : du sombre au blanc) · points : le ciel à cette heure dans les villes ; touche une ville pour voir sa nuit, ou la carte pour la part de nuages${lieu.moi ? ` · gros point : ${lieu.nom}` : ''}.`
      : `Sur la carte : le ciel vers le sud à ${hCiel} h, vu de ${CC && CC.lieu}${CC && CC.lieu !== lieu.nom ? ' (chez toi, décalé de quelques degrés)' : ''} · planètes en jaune · étoiles visibles à l’œil nu, reliées en constellations.`;
    const haut = mob ? html`<section class="ci3 ci3-m" style="margin-top:-16px">
        <div class="ci3-map" style=${`height:${Hm}px`}>${carte}<div class="ci3-gr"></div><div class="ci3-top">${titre}${verdict}</div>
          ${frise}<div class="ci3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="ci3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}<p class="ci3-lgm">${legM}</p></div></section>`
      : html`<section class="ci3 ci3-d" style="margin-top:-22px"><div class="ci3-map" style=${`height:${Hm}px`}>${carte}<div class="ci3-gr"></div>
          <div class="ci3-top">${titre}${verdict}${sw}${frise}</div><aside class=${'ci3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="ciel"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="ciel"/>`}<div class="ci3-sb">${bandTxt}${legC}</div></div></section>`;

    // ---------- dessous : chiffres, la nuit heure par heure, planètes, Lune, étoiles filantes, Station spatiale, éclipses, villes ----------
    const chiffres = [illum && { l: 'Lune', v: illum, s: [L.phase && L.phase.toLowerCase(), luneTxt].filter(Boolean).join(' · ') },
      nn && { l: 'Nuit noire', v: `${hh(S.nuit_noire)} → ${hh(S.fin_nuit_noire)}`, s: S.coucher ? `coucher du Soleil à ${hh(S.coucher)}` : '' },
      { l: 'Planètes visibles', v: String(PL.length), s: PL.map(p => p.nom).join(', ') },
      ES[0] && { l: 'Étoiles filantes', v: (et ? et.e : ES[0]).nom, s: `pic ${jour((et ? et.e : ES[0]).pic)}${ok((et ? et.e : ES[0]).thz) ? `, jusqu’à ${(et ? et.e : ES[0]).thz} par heure` : ''}` },
      nuOk && V.length > 0 && { l: 'Villes au ciel dégagé', v: `${nDeg} sur ${V.length}`, s: Vs[0] ? `le plus dégagé : ${Vs[0].nom} (${Vs[0].nuages}${NB}%)` : '' }].filter(Boolean);
    const plan = PA.map(p => !p.visible ? [p.nom, html`<span class="ci-mu">pas visible cette nuit</span>`, '', '', '', '', ''] : [p.nom, p.quand || '—', `${hh(p.debut)} → ${hh(p.fin)}`, hh(p.meilleur), ok(p.haut) ? `${p.haut}°` : '—', p.dir || '—', p.constellation || '—']);
    const LP = (L.prochaines || []).filter(x => x && x.h);
    return html`<main class="stp"><div class="st-in">${haut}
      ${chiffres.length > 0 && html`<${StBloc} titre=${`La nuit en chiffres${lieu.moi ? ` à ${lieu.nom}` : ''}`} sous=${MAJ(nuitTxt)}><${StChiffres} items=${chiffres}/></${StBloc}>`}
      ${S.coucher && S.lever && html`<${StBloc} titre="La nuit heure par heure" sous=${`Quand chaque astre est au-dessus de l’horizon à ${lieu.nom} · le point blanc marque le meilleur moment pour l’observer`}><${Frise} S=${S} L=${L} PL=${PL} mob=${mob} R=${R && NL ? R : null}/></${StBloc}>`}
      ${PA.length > 0 && html`<${StBloc} titre="Les planètes" sous=${`Vues de ${lieu.nom} · hauteur au-dessus de l’horizon au meilleur moment (90° = juste au-dessus de la tête)`}>${mob ? html`<${Fiches} items=${PA.map(p => !p.visible ? { t: p.nom, v: [['', html`<span class="ci-mu">pas visible cette nuit</span>`]] } : { t: html`<i class="ci-pt" style=${`background:${PCOUL[p.nom] || '#9AA3B5'}`}></i>${p.nom}`, d: p.quand ? MAJ(p.quand) : '', dl: 1, v: [['Visible', `${hh(p.debut)} → ${hh(p.fin)}`], ['Au mieux', `${hh(p.meilleur)}${ok(p.haut) ? `, ${p.haut}°` : ''}${p.dir ? ' ' + p.dir : ''}`]] })}/>` : html`<${StTab} tetes=${['Planète', 'Quand', 'Visible', 'Au mieux', 'Hauteur', 'Direction', 'Constellation']} lignes=${plan}/>`}</${StBloc}>`}
      <div class="st-2">${illum && html`<${StBloc} titre="La Lune" sous=${L.phase || ''}><div class="ci-lu"><div><span>Éclairée ce soir</span><b>${illum}</b></div>${L.lever && L.coucher && html`<div><span>Lever → coucher à ${lieu.nom}</span><b>${hh(L.lever)} → ${hh(L.coucher)}</b></div>`}${ok(L.distance_km) && html`<div><span>Distance</span><b>${String(Math.round(L.distance_km)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)}${NB}km</b></div>`}</div>
          ${LP.length > 0 && (mob ? html`<${Fiches} items=${LP.map(x => ({ t: x.nom, v: [['', `${MAJ(jour(x.h))} à ${hh(x.h)}`]] }))}/>` : html`<${StTab} tetes=${['Prochaine phase', 'Jour', 'Heure (Paris)']} lignes=${LP.map(x => [x.nom, MAJ(jour(x.h)), hh(x.h)])}/>`)}</${StBloc}>`}
        ${ES.length > 0 && html`<${StBloc} cls="ci-l14" titre="Pluies d’étoiles filantes à venir" sous="Nombre par heure dans un ciel parfait, loin des lumières : en ville, bien moins">${mob ? html`<${Fiches} items=${ES.map(e => ({ t: e.nom, d: `pic ${jc(e.pic)}`, v: [ok(e.thz) && ['Par heure', String(e.thz)], ['Lune au pic', pct(e.lune_pic)], e.debut && e.fin && ['Période', `${jc(e.debut)} → ${jc(e.fin)}`]] }))}/>` : html`<${StTab} tetes=${['Essaim', 'Période', 'Pic', 'Par heure (au mieux)', 'Lune au pic', 'Conditions']} al=${['l', 'l', 'l', 'l', 'l', 'l']}
          lignes=${ES.map(e => [e.nom, e.debut && e.fin ? `${jc(e.debut)} → ${jc(e.fin)}` : '—', jour(e.pic), ok(e.thz) ? String(e.thz) : '—', pct(e.lune_pic), e.conseil || '—'])}/>`}</${StBloc}>`}</div>
      <div class="st-2">${IS.length > 0 ? html`<${StBloc} titre="Passages visibles de la Station spatiale" sous=${`Vus de ${issL}${issL !== lieu.nom ? ' (calcul pour ta ville indisponible : ailleurs, quelques minutes d’écart et une autre hauteur)' : ''} · un point brillant qui traverse le ciel sans clignoter`}>${mob ? html`<${Fiches} items=${IS.map(x => ({ t: MAJ(jour(x.debut)).replace(/ \S+$/, ''), d: hh(x.debut), v: [ok(x.duree_min) && ['Durée', `${x.duree_min}${NB}min`], ok(x.haut) && ['Hauteur', `${x.haut}°`], x.de && x.vers && ['', `${x.de} → ${x.vers}`]] }))}/>` : html`<${StTab} tetes=${['Jour', 'Début', 'Durée', 'Hauteur', 'Trajet', 'Éclat']} lignes=${IS.map(x => [MAJ(jour(x.debut)), hh(x.debut), ok(x.duree_min) ? `${x.duree_min}${NB}min` : '—', ok(x.haut) ? `${x.haut}°` : '—', x.de && x.vers ? `${x.de} → ${x.vers}` : '—', ok(x.mag) ? fr(x.mag.toFixed(1)) : '—'])}/>`}</${StBloc}>`
          : AJ && AJ.iss ? html`<${StBloc} titre="Passages visibles de la Station spatiale" sous=${`Vus de ${lieu.nom}`}><p class="ci-mu">Aucun passage visible d’ici dans les jours couverts par le calcul (le Soleil doit être couché chez toi et la Station encore éclairée).</p></${StBloc}>` : ''}
        ${EC.length > 0 && html`<${StBloc} titre="Éclipses à venir" sous=${`Les trois prochaines années, vues de ${ecL} · heures de Paris`}>${mob ? html`<${Fiches} items=${EC.map(e => ({ t: e.type, s: e.note || '', v: [['', MAJ(jour(e.h, true))], [`Visible de ${ecL}`, e.visible ? 'oui' : 'non'], e.corps === 'soleil' && e.debut && e.fin && ['Horaires', `${hh(e.debut)} → ${hh(e.fin)}, max. ${hh(e.h)}`], e.corps === 'soleil' && ok(e.obscuration) && ['Soleil caché', pct(e.obscuration)], e.note && ['', e.note]] }))}/>` : html`<${StTab} tetes=${['Éclipse', 'Date', 'Visible', 'Début → fin (maximum)', 'Soleil caché']} al=${['l', 'l', 'l', 'l', 'r']} lignes=${EC.map(e => [e.note ? html`${e.type}<span class="ci-mu" style="display:block;font-size:12.5px">${e.note}</span>` : e.type, jour(e.h, true), e.visible ? 'oui' : 'non', e.corps === 'soleil' && e.debut && e.fin ? `${hh(e.debut)} → ${hh(e.fin)} (${hh(e.h)})` : e.visible ? `maximum à ${hh(e.h)}` : '—', e.corps === 'soleil' && ok(e.obscuration) ? pct(e.obscuration) : '—'])}/>`}</${StBloc}>`}</div>
      ${nuOk && V.length > 0 ? html`<${StBloc} titre="Les villes cette nuit" sous="Nuages prévus en moyenne de la nuit noire à 5 h · meilleure heure : la moins nuageuse">${mob ? html`<${Fiches} items=${Vs.map(x => ({ t: x.nom, d: `${x.nuages}${NB}% de nuages`, v: [['Ciel', x.verdict || '—'], x.meilleure_heure && ['Meilleure heure', hh(x.meilleure_heure)]] }))}/>` : html`<${StTab} tetes=${['Ville', 'Nuages', 'Ciel', 'Meilleure heure']} lignes=${Vs.slice(0, 12).map(x => [x.nom, `${x.nuages}${NB}%`, x.verdict || '—', hh(x.meilleure_heure)])}/>`}</${StBloc}>`
        : html`<${StBloc} titre="Les villes cette nuit"><p class="ci-mu">La prévision des nuages n’est pas disponible pour le moment : elle reviendra à la prochaine mise à jour.</p></${StBloc}>`}
      <${StComp} q=${COMP(PL.filter(p => ok(p.mag)).sort((a, b) => a.mag - b.mag)[0], J, srcN, !!(AJ && AJ.iss))}/></div>${J.sources && html`<footer class="oc-src">${J.sources} Pour la ville choisie, la page recalcule le Soleil, la Lune et les planètes (formules de J. Meeus, éléments orbitaux du JPL), les passages de la Station spatiale, les éclipses et la carte du ciel (positions calculées par Embellie avec skyfield).${R && R.obs ? ' Nuages de l’heure en cours : satellites Meteosat (© EUMETSAT).' : ''}</footer>`}</main>`;
  };
};
