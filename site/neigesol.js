/* Neige au sol dans les stations : point de départ observé, puis évolution heure par heure sur la prévision.
   Départ : enneigement du bulletin d'avalanche Météo-France (bra.json, hauteurs de neige naturelle par altitude, versants nord et sud),
   ramené à l'altitude voulue ; à défaut, hauteurs déclarées par la station (SkiRadar).
   Évolution (prévision montagne.json, par niveau) :
   - neige fraîche : celle de la prévision (cm), en couche à part, densité d'origine = 100 / (cm par mm d'eau) ;
   - tassement de la neige récente : métamorphose destructive d'Anderson (1976), telle que dans les modèles de surface (CLM) :
     la couche perd 2,8e-6 de son épaisseur par seconde (24 % par jour) à 0 °C, ×exp(−0,04 × froid), freiné au-delà de 150 kg/m³
     par exp(−0,046 × (ρ − 150)), doublé si la neige est mouillée (pluie, redoux). Neige fraîche ordinaire (100 kg/m³) :
     environ 15-20 % perdus le 1er jour, 30-35 % à 2 jours, 40 % à 3 jours. Seuil de 150 retenu sur mesures : après la chute des
     10-11 déc. 2026, 28 stations de montagne Météo-France (hauteur de neige horaire) : écart moyen 2,0 cm sur les 2 jours suivants,
     contre 2,8 cm avec le seuil de 100 (CLM 4.5) et 4,0 cm sans tassement ;
   - vieux manteau : densité 250 kg/m³ ; à cette densité la formule ne le tasse presque plus (poids des couches négligé) ;
   - fonte : degrés-jours, 3 mm d'eau par jour et par degré au-dessus de 0 °C (bas de la fourchette 2,5-6 des études sur la neige),
     plus la chaleur apportée par la pluie (pluie × température / 80, eau à T °C qui fond la glace) ; la fonte part du haut.
   Utilisable dans le navigateur (window.NeigeSol) et sous Node (module.exports) pour les essais. */
(function (G) {
  const P = { rhoVieux: 250, ddf: 3, ccr: 2.777e-6, c4: .04, rhoD: 150, c1: .046, kVieux: 0 };
  const cmmm = t => { const X = [-15, -8, -3, 0, 1], Y = [1.5, 1.25, 1, .75, .6]; if (t <= X[0]) return Y[0]; if (t >= X[4]) return Y[4]; for (let k = 1; k < 5; k++) if (t <= X[k]) return Y[k - 1] + (Y[k] - Y[k - 1]) * (t - X[k - 1]) / (X[k] - X[k - 1]); return Y[4]; };
  // profil d'un versant : 0 sous la limite d'enneigement, interpolé entre les niveaux, constant au-dessus du plus haut niveau (pas d'extrapolation)
  const profil = (pts, z) => { const q = pts.filter(p => p[0] != null && p[1] != null).sort((a, b) => a[0] - b[0]); if (!q.length) return null;
    if (z <= q[0][0]) return q[0][1] > 0 ? null : 0; if (z >= q[q.length - 1][0]) return q[q.length - 1][1];
    for (let k = 1; k < q.length; k++) if (z <= q[k][0]) { const [a, va] = q[k - 1], [b, vb] = q[k]; return b === a ? vb : va + (vb - va) * (z - a) / (b - a); } return null; };
  // départ d'après le bulletin : moyenne des versants nord et sud (une station a des pistes des deux côtés)
  function depart(m, z) { const e = m && m.enn; if (!e || !Array.isArray(e.niv) || !e.niv.length) return null;
    const pts = (col, L) => { const q = e.niv.filter(r => r[0] != null && r[col] != null).map(r => [r[0], r[col]]); if (L != null && L > 0 && !q.some(p => p[0] <= L && p[1] > 0)) q.push([L, 0]); return q; };
    const n = profil(pts(1, e.nord), z), s = profil(pts(2, e.sud), z); if (n == null && s == null) return null;
    const v = n != null && s != null ? (n + s) / 2 : n != null ? n : s; return { hs: v, n, s, t: Date.parse(e.date + (/Z|[+-]\d\d:?\d\d$/.test(e.date) ? '' : 'Z')) + 6 * 36e5, src: 'bra' }; }
  // départ d'après la station (SkiRadar) : haut et bas déclarés, interpolés selon l'altitude
  function departStation(k, z) { if (!k || k.nh == null) return null; const zh = k.as, zb = k.ab, h = k.nh, b = k.nb;
    let v; if (b == null || !zh || !zb || zh === zb) v = h; else v = z >= zh ? h : z <= zb ? b : b + (h - b) * (z - zb) / (zh - zb);
    return { hs: v, t: k.rl ? Date.parse(k.rl) : null, src: 'station' }; }
  // évolution heure par heure. t, r, nei : tableaux horaires du niveau (°C, mm d'eau en tout, cm de neige fraîche). i0 : première heure prise en compte.
  // Renvoie hs (cm) à chaque heure (null avant i0), plus le détail des apports et pertes.
  // jeunes : couches récentes déjà au sol au départ, [{cm, rho}] (comptées en plus de hs0, qui est alors le vieux manteau seul)
  function evolue(hs0, t, r, nei, i0 = 0, jeunes = []) { const n = t.length, hs = new Array(n).fill(null); let vieux = { swe: hs0 / 100 * P.rhoVieux, rho: P.rhoVieux };
    const C = jeunes.map(j => ({ swe: j.cm / 100 * j.rho, rho: j.rho })); let ajout = 0, tasse = 0, fondu = 0;
    for (let i = Math.max(0, i0); i < n; i++) { const T = t[i], cm = Math.max(0, nei[i] || 0), w0 = cm > 0 ? cm / cmmm(T) : 0, pluie = Math.max(0, (r[i] || 0) - w0);
      if (cm >= .01) { C.push({ swe: w0, rho: 100 / cmmm(T) }); ajout += cm; }
      const mouille = pluie > .1 || T > .5;
      // tassement des couches fraîches (l'eau ne change pas, l'épaisseur baisse)
      for (const c of C) { const f = (c.rho <= P.rhoD ? 1 : Math.exp(-P.c1 * (c.rho - P.rhoD))) * Math.exp(-P.c4 * Math.max(0, -T)) * (mouille ? 2 : 1), cr = Math.min(.5, P.ccr * 3600 * f), h0 = c.swe / c.rho; c.rho = c.rho / (1 - cr); tasse += (h0 - c.swe / c.rho) * 100; }
      if (P.kVieux) { const k = P.kVieux / 24 * Math.exp(-P.c4 * Math.max(0, -T)) * (mouille ? 2 : 1); tasse += vieux.swe / vieux.rho * 100 * k; vieux.rho = vieux.rho / (1 - k); }
      // fonte : degrés-heures + chaleur de la pluie, prise d'abord sur la neige la plus récente
      let m = P.ddf / 24 * Math.max(0, T) + pluie * Math.max(0, T) / 80;
      for (let k = C.length - 1; k >= -1 && m > 0; k--) { const c = k >= 0 ? C[k] : vieux, d = Math.min(c.swe, m); c.swe -= d; m -= d; fondu += d / c.rho * 100; }
      for (let k = C.length - 1; k >= 0; k--) if (C[k].swe <= 1e-4) C.splice(k, 1);
      hs[i] = vieux.swe / vieux.rho * 100 + C.reduce((a, c) => a + c.swe / c.rho * 100, 0); }
    return { hs, ajout, tasse, fondu }; }
  const api = { P, cmmm, profil, depart, departStation, evolue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.NeigeSol = api;
})(typeof window !== 'undefined' ? window : globalThis);
