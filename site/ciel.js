/* Embellie : « ciel vivant » du haut de page (port JS du générateur Python gen7/gen5).
   window.CIELV = { html(kind, lum, {h}), picto(kind, lum), css(), kind(icon, cc), lum(now, lever, coucher) } */
(function () {
  'use strict';
  var W = 390, MH = 84, AM = '#F2A21C';
  var KINDS = ['soleil', 'eclaircies', 'averses', 'averses_neige', 'couvert', 'brouillard', 'pluie', 'orage', 'neige', 'mele'];

  // couverture nuageuse (0 = ciel bleu, 1 = tout gris)
  var CL = { soleil: 0, eclaircies: .35, averses: .45, averses_neige: .45, couvert: .95, brouillard: .8, pluie: .85, orage: 1, neige: .85, mele: .9 };
  // secondes pour un tour de nuages
  var VIT = { soleil: 150, eclaircies: 130, averses: 95, averses_neige: 110, couvert: 210, brouillard: 260, pluie: 170, orage: 80, neige: 190, mele: 160 };
  // inclinaison (dx par dy), durée d'un cycle (s)
  var VENT = { pluie: [.3, .9], averses: [.5, .8], orage: [.75, .55], mele: [.4, .85], neige: [.35, 3.4], averses_neige: [.3, 3.0] };
  // voile de lisibilité (voile2.json, puis voile.json pour le jour)
  var VOILE2 = { 'soleil/jour': .227, 'pluie/aube': .075, 'neige/aube': .075, 'mele/aube': .073, 'eclaircies/aube': .167, 'soleil/aube': .261, 'averses/jour': .305, 'averses/aube': .167, 'averses_neige/jour': .376, 'averses_neige/aube': .167, 'brouillard/aube': .148 };
  var VOILE = { pluie: .157, averses: .262, orage: 0, neige: .304, mele: .174, couvert: .251, brouillard: .452, eclaircies: .385, soleil: .155, aube: .174, nuit: 0 };

  function pal(sky, far, mid, front, snow, mist, cloud, nc, cr) { return { sky: sky, far: far, mid: mid, front: front, snow: snow, mist: mist, cloud: cloud, nc: nc, cr: cr }; }
  var PAL = {
    pluie: pal(['#465668', '#6F8095', '#A3B0C0'], '#8794A6', '#5D6C80', '#45546A', '#DDE4EC', '#C9D2DD', ['#5B6A7E', '#7A899C', '#9AA7B7'], 30, [22, 48]),
    soleil: pal(['#1456AE', '#3A80D4', '#A6CBF0'], '#8CAED7', '#4D79AE', '#386294', '#FFFFFF', '#D8E8F7', ['#FFFFFF', '#F3F8FD', '#E6EFF9'], 4, [12, 22]),
    eclaircies: pal(['#2462B8', '#5A93D8', '#B2D0F0'], '#93B1D6', '#5A80B0', '#456B98', '#FFFFFF', '#DDEAF7', ['#FFFFFF', '#EEF3F9', '#D9E2EC'], 13, [18, 36]),
    couvert: pal(['#5C6775', '#7F8996', '#ABB3BE'], '#6F7A88', '#4F5A68', '#3C4654', '#E4E8ED', '#C7CDD4', ['#7C8796', '#959FAC', '#ACB4BF'], 34, [26, 52]),
    brouillard: pal(['#929BA6', '#B6BDC5', '#D5D9DE'], '#B9BFC7', '#A4ABB4', '#929AA4', '#EEF0F3', '#EEF1F4', ['#C2C8CF', '#CDD2D8', '#D8DCE0'], 10, [30, 56]),
    averses: pal(['#1456AE', '#3A80D4', '#A6CBF0'], '#8CAED7', '#4D79AE', '#386294', '#EEF3F8', '#C9D6E4', ['#FFFFFF', '#E9EEF5', '#8E9DB2'], 12, [24, 44]),
    averses_neige: pal(['#1456AE', '#3A80D4', '#A6CBF0'], '#8CAED7', '#4D79AE', '#386294', '#FFFFFF', '#DCE7F4', ['#FFFFFF', '#E9EEF5', '#9FAEC2'], 12, [24, 44]),
    orage: pal(['#1C2230', '#363E4F', '#596273'], '#5A6372', '#3D4554', '#2C3341', '#9AA3B1', '#5D6676', ['#272E3C', '#353D4D', '#465062'], 34, [26, 52]),
    neige: pal(['#7A869C', '#9FAABC', '#C9D1DC'], '#C3CBD7', '#9DA8B8', '#8794A7', '#FFFFFF', '#DFE4EB', ['#959FB1', '#ABB4C3', '#C2CAD5'], 30, [24, 48]),
    mele: pal(['#5A6679', '#7F8B9C', '#AEB8C5'], '#99A3B1', '#6C7889', '#566275', '#F1F4F7', '#CDD3DB', ['#6A7688', '#8591A1', '#A2ACB9'], 30, [22, 48])
  };
  var PAL_AUBE = { far: '#6E5B82', mid: '#473D66', front: '#30284C', snow: '#F5C6B2', mist: '#E0A08E' };
  var PAL_NUIT = { far: '#263A66', mid: '#18284C', front: '#0F1B37', snow: '#93A4C4', mist: '#3A5288' };
  var AUBE_C = ['#1F2B5A', '#7E5A86', '#F0A57C'], AUBE_G = ['#3A3A55', '#6E6175', '#A88C86'];
  var NUIT_C = ['#061230', '#102356', '#203B74'], NUIT_G = ['#1B2231', '#283041', '#3B4353'];

  // massifs de Grenoble dans une zone de 390 × 200
  var BELLEDONNE = 'M140 200L140 124L160 112L174 101L186 106L200 80L208 88L220 64L229 76L238 70L247 60L257 78L270 72L282 88L296 80L310 94L326 86L344 100L362 94L378 104L390 100L390 200Z';
  var NEIGE = 'M200 80L208 88L203 92L197 86ZM220 64L229 76L224 79L218 72L214 74ZM247 60L257 78L251 76L246 70L241 73ZM270 72L282 88L276 86L268 79ZM296 80L306 90L300 90Z';
  var CHARTREUSE = 'M0 200L0 120C16 116 30 110 44 106C50 104 54 100 58 94L64 80C66 77 70 76 76 76L108 74C113 74 116 77 118 82L122 96C126 104 136 108 150 112C172 118 196 126 222 134C252 142 290 150 330 154C356 156 376 158 390 160L390 200Z';
  var BASTILLE = 'M0 200L0 162C26 156 52 152 80 156C104 159 124 150 146 148C168 146 186 156 210 156C238 156 262 148 292 150C322 152 350 160 390 156L390 200Z';

  // ---------- outils ----------
  // arrondi « au pair » comme round() de Python, pour retrouver exactement les mêmes couleurs
  function rnd(x) { var f = Math.floor(x); var d = x - f; if (d === .5) return f % 2 === 0 ? f : f + 1; return Math.round(x); }
  function rgb(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }
  function hex2(n) { var s = n.toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }
  function mixA(a, b, t) { var o = '#'; for (var i = 0; i < 3; i++) o += hex2(rnd(a[i] * (1 - t) + b[i] * t)); return o; }
  function mix(a, b, t) { return mixA(rgb(a), rgb(b), t); }
  function f0(x) { return String(rnd(x)); }
  function f1(x) { return x.toFixed(1); }
  function f2(x) { return x.toFixed(2); }
  function f3(x) { return x.toFixed(3); }
  // pseudo-hasard déterministe (mulberry32), seedé par le nom du temps
  function rng(name) {
    var a = 2166136261;
    for (var i = 0; i < name.length; i++) { a ^= name.charCodeAt(i); a = Math.imul(a, 16777619); }
    a >>>= 0;
    var r = function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.u = function (lo, hi) { return lo + (hi - lo) * r(); };
    r.c = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    return r;
  }

  function okKind(k) { return PAL[k] ? k : 'couvert'; }
  function okLum(l) { return l === 'aube' || l === 'nuit' ? l : 'jour'; }
  // ciel entièrement couvert : l'aube ne se voit pas (ciel de jour), mais la nuit si (palette de nuit mélangée selon la couverture)
  var COUVERTS = { couvert: 1, pluie: 1, orage: 1, neige: 1, mele: 1 };
  function cielLum(kind, lum) { return (lum === 'aube' && COUVERTS[kind]) ? 'jour' : lum; }

  function palette(kind, lum) {
    var B = PAL[kind], c = CL[kind], P = {}, k;
    for (k in B) P[k] = B[k];
    if (lum === 'jour') return P;
    var i, sky = [], cloud = [];
    if (lum === 'aube') {
      for (i = 0; i < 3; i++) sky.push(mix(AUBE_C[i], AUBE_G[i], c));
      for (i = 0; i < 3; i++) cloud.push(mix(mix(B.cloud[i], '#E7A493', .55), '#6E5A70', c * .55));
      ['far', 'mid', 'front', 'mist'].forEach(function (x) { P[x] = mix(PAL_AUBE[x], B[x], .25); });
      P.snow = mix(PAL_AUBE.snow, B.snow, .4);
    } else {
      for (i = 0; i < 3; i++) sky.push(mix(NUIT_C[i], NUIT_G[i], c));
      for (i = 0; i < 3; i++) cloud.push(mix(B.cloud[i], '#1E2840', .78));
      ['far', 'mid', 'front', 'mist'].forEach(function (x) { P[x] = mix(PAL_NUIT[x], B[x], .15); });
      P.snow = mix(PAL_NUIT.snow, '#C9D3E6', (kind === 'neige' || kind === 'mele' || kind === 'averses_neige') ? .3 : 0);
    }
    P.sky = sky; P.cloud = cloud;
    return P;
  }

  function voile(kind, lum) {
    lum = cielLum(kind, lum);
    var v = VOILE2[kind + '/' + lum];
    if (v !== undefined) return v;
    return lum === 'jour' ? (VOILE[kind] || 0) : 0;
  }

  // ---------- pluie et neige inclinées par le vent (rangées de 60 px décalées de dx : cycle sans couture) ----------
  function pluieVent(R0, w, h, col, op, n, kind) {
    var sl = (VENT[kind] || [.3, .9])[0], dx = 60 * sl, R = Math.floor(h / 60) + 2, m = n + Math.floor(n * R / 6), band = [], i, k, s = '';
    for (i = 0; i < m; i++) band.push([R0.u(0, w + 40 + dx * R), R0.u(0, 60), R0.u(9, 16)]);
    for (k = -1; k < R; k++) for (i = 0; i < m; i++) {
      var x = band[i][0] - dx * k, y = band[i][1], l = band[i][2];
      if (x > -30 && x < w + 30) s += '<path d="M' + (rnd(band[i][0]) - dx * k) + ' ' + (rnd(y) + k * 60) + 'l-' + f1(sl * l) + ' ' + f0(l) + '"/>';
    }
    return '<g class="pl-' + kind + '" stroke="' + col + '" stroke-width="1" stroke-linecap="round" opacity="' + +op.toFixed(3) + '">' + s + '</g>';
  }
  // neige : un motif haut de 540 px (aucune trame visible), deux plans (proches / lointains, plus lents) et un léger balancement
  function floconsVent(R0, w, h, op, n, big, kind) {
    var sl = (VENT[kind] || [.15, 3.4])[0], dx = 60 * sl, R = Math.floor(h / 60) + 2, m = n + Math.floor(n * R / 6);
    var vis = m * (w + 20) / (w + 30 + dx * R), DX = 540 * sl, W2 = w + 20 + 2 * DX, nb = Math.round(vis / ((w + 20) * 60) * W2 * 540), out = '', p;
    for (p = 0; p < 2; p++) {
      var loin = p === 1, cnt = Math.round(nb * (loin ? .45 : .55)), s = '', i, k;
      for (i = 0; i < cnt; i++) {
        var x = R0.u(-10 - 2 * DX, w + 10), y = R0.u(0, 540), r = R0.u(1.1, big ? 2.6 : 1.9) * (loin ? .65 : 1);
        for (k = 0; k < 2; k++) s += '<circle cx="' + f0(x + DX * k) + '" cy="' + f0(y + 540 * k) + '" r="' + f1(r) + '"/>';
      }
      out += '<g class="' + (loin ? 'sw2' : 'sw') + '"><g class="fl-' + kind + (loin ? ' fl-l' : '') + '" fill="#fff" opacity="' + +(op * (loin ? .65 : 1)).toFixed(3) + '">' + s + '</g></g>';
    }
    return out;
  }

  // ---------- le ciel ----------
  function ciel(kind, lum0, w, h, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), c = CL[kind], B = PAL[kind];
    var R0 = rng(kind === 'averses_neige' ? 'averses' : kind), i, s;
    s = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;display:block"><defs>';
    s += '<linearGradient id="' + gid + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.sky[0] + '"/><stop offset=".55" stop-color="' + P.sky[1] + '"/><stop offset="1" stop-color="' + P.sky[2] + '"/></linearGradient>';
    s += '<filter id="' + gid + 'b" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>';
    s += '<linearGradient id="' + gid + 'r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF6DA" stop-opacity="0"/><stop offset=".5" stop-color="#FFF6DA" stop-opacity="1"/><stop offset="1" stop-color="#FFF6DA" stop-opacity="0"/></linearGradient>';
    s += '<linearGradient id="' + gid + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".45" stop-color="#000" stop-opacity="0"/></linearGradient></defs>';
    s += '<rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'c)"/>';
    // la nuit : étoiles (moins nombreuses quand le ciel se couvre) et parfois une étoile filante
    if (lum === 'nuit' && c < .9) {
      var ns = Math.floor(46 * (w / W) * (w > W ? 1.6 : 1) * Math.pow(1 - c, 1.5)), cls = ['sc', 'sc2', ''];
      for (i = 0; i < ns; i++) {
        var sx = R0.u(0, w), sy = R0.u(0, h * (w > W ? .82 : .62)), sr = R0.c([.5, .7, .9, 1.2]);
        s += '<circle' + (cls[i % 3] ? ' class="' + cls[i % 3] + '"' : '') + ' cx="' + f0(sx) + '" cy="' + f0(sy) + '" r="' + sr + '" fill="#fff" opacity="' + f2(R0.u(.5, .95) * (1 - c * .7)) + '"/>';
      }
      // étoiles filantes : chacune son endroit, sa direction, sa longueur et son rythme (plus nombreuses sur grand écran)
      if (c < .4) [[.2, .08, 62, 17, 13, 3, 1.6], [.66, .05, 92, 28, 19, 9, 1.9], [.45, .18, 38, 8, 23, 15, 1.2], [.82, .12, 72, 152, 29, 6, 1.5], [.1, .22, 115, 34, 41, 22, 2.2]]
        .slice(0, w > W ? 5 : 3).forEach(function (e) {
          var a = e[3] * Math.PI / 180, dx = Math.cos(a) * e[2], dy = Math.sin(a) * e[2];
          s += '<path class="et" style="--tx:' + f0(dx * 1.2) + 'px;--ty:' + f0(dy * 1.2) + 'px;animation-duration:' + e[4] + 's;animation-delay:' + e[5] + 's" d="M' + f0(w * e[0]) + ' ' + f0(h * e[1]) + 'l' + f1(dx) + ' ' + f1(dy) + '" stroke="url(#' + gid + 'r)" stroke-width="' + e[6] + '" stroke-linecap="round"/>';
        });
    }
    // l'aube : une lueur à l'horizon qui respire
    if (lum === 'aube') s += '<ellipse class="lu2" cx="' + f0(w * .68) + '" cy="' + f0(h * .88) + '" rx="' + f0(w * .75) + '" ry="' + f0(h * .25) + '" fill="#FFC88A" opacity="' + f2(.5 * (1 - c * .65)) + '" filter="url(#' + gid + 'b)"/>';
    // le jour, quand le soleil perce : deux rais de lumière
    if (lum === 'jour' && c < .6) {
      [[.62, 24], [.8, 30]].forEach(function (r, j) {
        s += '<rect class="ray' + j + '" x="' + f0(w * r[0]) + '" y="-' + f0(h * .2) + '" width="' + f0(w * .12) + '" height="' + f0(h * 1.3) + '" fill="url(#' + gid + 'r)" opacity="' + f2(.16 * (1 - c)) + '" transform="rotate(' + r[1] + ' ' + f0(w * r[0]) + ' 0)"/>';
      });
    }
    // nuages : dessinés deux fois, décalés d'une largeur, pour tourner en boucle sans saut
    var hautn = (kind === 'couvert' || kind === 'orage' || kind === 'neige' || kind === 'mele' || kind === 'pluie') ? .45 : .3, amas = '';
    for (var k = 0, nc = Math.round(B.nc * w / W); k < nc; k++) {
      var cx = R0.u(0, w), cy = R0.u(-10, h * hautn), col = P.cloud[k % 3];
      var op = R0.u(.45, .85) * (lum === 'nuit' ? .75 : 1), rr = R0.u(B.cr[0], B.cr[1]);
      [0, -w].forEach(function (dx) {
        amas += '<g filter="url(#' + gid + 'b)" opacity="' + f2(op) + '"><circle cx="' + f0(cx + dx) + '" cy="' + f0(cy) + '" r="' + f0(rr) + '" fill="' + col + '"/><circle cx="' + f0(cx + dx + rr * .8) + '" cy="' + f0(cy + 6) + '" r="' + f0(rr * .75) + '" fill="' + col + '"/><circle cx="' + f0(cx + dx - rr * .7) + '" cy="' + f0(cy + 8) + '" r="' + f0(rr * .6) + '" fill="' + col + '"/></g>';
      });
    }
    s += '<g class="nu-' + kind + '"' + (w !== W ? ' style="--cw:' + w + 'px;animation-duration:' + Math.round((VIT[kind] || 120) * w / W) + 's"' : '') + '>' + amas + '</g>';
    var pc = lum !== 'nuit' ? '#E6ECF5' : '#B9C6DA', po = lum !== 'nuit' ? 1 : .8;
    if (kind === 'pluie' || kind === 'mele') s += pluieVent(R0, w, h, pc, .28 * po, 26, kind);
    if (kind === 'averses') s += '<g class="averse">' + pluieVent(R0, w, h, pc, .38 * po, 24, 'averses') + '</g>';
    if (kind === 'averses_neige') s += '<g class="averse">' + floconsVent(R0, w, h, lum === 'jour' ? .6 : .4, 8, false, 'averses_neige') + '</g>';
    if (kind === 'orage') {
      s += pluieVent(R0, w, h, '#C9D3E2', .4 * po, 34, 'orage');
      s += '<path class="ec2" d="M' + f0(w * .66) + ' ' + f0(h * .08) + 'l-14 34h12l-10 30 28-40h-13l10-24z" fill="#FFE9A8"/><rect class="ec" width="' + w + '" height="' + h + '" fill="#DCE6FF"/>';
    }
    if (kind === 'neige' || kind === 'mele') s += floconsVent(R0, w, h, lum === 'nuit' ? .28 : .9, kind === 'neige' ? 26 : 14, kind === 'neige', kind);
    s += '<rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'v)"/>';
    var a = voile(kind, lum);
    if (a > 0) {
      var tc = lum === 'aube' ? '40,22,52' : '10,22,46';
      s += '<defs><linearGradient id="' + gid + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(' + tc + ')" stop-opacity="' + f3(a * .75) + '"/><stop offset="1" stop-color="rgb(' + tc + ')" stop-opacity="' + f3(Math.min(.92, a * 1.15)) + '"/></linearGradient></defs><rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'w)"/>';
    }
    return s + '</svg>';
  }

  // ---------- les massifs, bande fixe en bas (voile fondu dans leurs couleurs) ----------
  function montagnes(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var s = '<svg width="' + w + '" height="' + hp + '" viewBox="0 0 ' + w + ' ' + hp + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + hp + 'px;display:block;overflow:hidden"><defs><filter id="' + gid + 'M" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="7"/></filter></defs>';
    s += '<g transform="translate(0,' + f1(-hp * .25) + ') scale(' + (w / 390).toFixed(4) + ',' + (hp * 1.25 / 200).toFixed(4) + ')"><path d="' + BELLEDONNE + '" fill="' + C.far + '"/><path d="' + NEIGE + '" fill="' + C.snow + '" opacity=".9"/><rect x="-20" y="118" width="430" height="20" fill="' + C.mist + '" opacity=".45" filter="url(#' + gid + 'M)"/><path d="' + CHARTREUSE + '" fill="' + C.mid + '"/><rect x="-20" y="146" width="430" height="16" fill="' + C.mist + '" opacity=".35" filter="url(#' + gid + 'M)"/><path d="' + BASTILLE + '" fill="' + C.front + '"/></g>';
    return s + '</svg>';
  }


  // ---------- grand écran : panorama dessiné (plans successifs, du lointain bleuté au premier plan sombre) ----------
  function panorama(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var sky = rgb(P.sky[2]), R = rng('panorama'), far2 = mixA(rgb(C.far), sky, .45), mid2 = mixA(rgb(C.far), rgb(C.mid), .5);
    // une ligne de crête : ondulations lentes + pics (aigus au loin, arrondis devant) + dentelure
    function crete(base, amp, pics, aigu, dent, pas) {
      var ph = [R.u(0, 6.3), R.u(0, 6.3), R.u(0, 6.3)], pk = [], i, x, pts = [];
      for (i = 0; i < pics; i++) pk.push([R.u(-.05, 1.05) * w, R.u(.45, 1) * amp, R.u(.035, .09) * w * (aigu ? .7 : 1.4)]);
      for (x = -pas; x <= w + pas; x += pas) {
        var y = base - amp * .22 * (Math.sin(x / w * 5.1 + ph[0]) + .6 * Math.sin(x / w * 11.3 + ph[1]) + .35 * Math.sin(x / w * 23 + ph[2]));
        pk.forEach(function (p) { var d = Math.abs(x - p[0]) / p[2]; y -= p[1] * (aigu ? Math.max(0, 1 - d) * Math.max(0, 1 - d) * (1 + .15 * Math.max(0, 1 - d)) : Math.exp(-d * d * 1.6)); });
        y += (R.u(-1, 1) * dent);
        pts.push([x, y]);
      }
      return pts;
    }
    function chemin(pts, doux) {
      var d = 'M' + f1(pts[0][0]) + ' ' + hp + 'L' + f1(pts[0][0]) + ' ' + f1(pts[0][1]), i;
      for (i = 1; i < pts.length; i++) {
        if (doux) { var mx = (pts[i - 1][0] + pts[i][0]) / 2, my = (pts[i - 1][1] + pts[i][1]) / 2; d += 'Q' + f1(pts[i - 1][0]) + ' ' + f1(pts[i - 1][1]) + ' ' + f1(mx) + ' ' + f1(my); }
        else d += 'L' + f1(pts[i][0]) + ' ' + f1(pts[i][1]);
      }
      return d + 'L' + f1(pts[pts.length - 1][0]) + ' ' + hp + 'Z';
    }
    function ligne(pts) { return 'M' + pts.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L'); }
    // neige sur les sommets : tout ce qui dépasse un seuil, avec un bord inférieur dentelé
    function neige(pts, seuil, id, col, op) {
      var d = 'M' + f1(pts[0][0]) + ' 0', i;
      for (i = 0; i < pts.length; i++) d += 'L' + f1(pts[i][0]) + ' ' + f1(seuil + (i % 2 ? 4 : -2) + R.u(-3, 3));
      d += 'L' + f1(pts[pts.length - 1][0]) + ' 0Z';
      return '<clipPath id="' + id + '"><path d="' + chemin(pts, false) + '"/></clipPath><path d="' + d + '" fill="' + col + '" opacity="' + op + '" clip-path="url(#' + id + ')"/>';
    }
    var L1 = crete(hp * .42, hp * .5, Math.round(w / 240), true, 1.6, 7), L2 = crete(hp * .58, hp * .42, Math.round(w / 330), true, 1.2, 8),
      L3 = crete(hp * .74, hp * .2, Math.round(w / 260), false, .5, 12), L4 = crete(hp * .9, hp * .1, Math.round(w / 300), false, .3, 14);
    var s = '<svg width="' + w + '" height="' + hp + '" viewBox="0 0 ' + w + ' ' + hp + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + hp + 'px;display:block;overflow:hidden"><defs>';
    s += '<filter id="' + gid + 'M" x="-5%" y="-200%" width="110%" height="500%"><feGaussianBlur stdDeviation="9"/></filter>';
    [['a', far2], ['b', C.far], ['c', mid2], ['d', C.front]].forEach(function (g, j) {
      var top = g[1]; // aplats unis : pas de dégradé qui ferait des bandes
      s += '<linearGradient id="' + gid + g[0] + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + g[1] + '"/></linearGradient>';
    });
    s += '</defs>';
    // (plus de chaîne lointaine en arrière-plan : seulement la chaîne principale et les collines)
    // (pas de voile de brume entre les plans : il dessinait des bandes)
    s += '<path d="' + chemin(L2, false) + '" fill="url(#' + gid + 'b)"/>' + neige(L2, hp * .44, gid + 'n2', C.snow, .85);
    s += '<path d="' + ligne(L2) + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1"/>';
    s += '<path d="' + chemin(L3, true) + '" fill="url(#' + gid + 'c)"/>';
    // petits sapins dessinés sur les collines de devant
    var arb = '', i;
    for (i = 0; i < w / 26; i++) {
      var x = R.u(0, w), j = Math.max(0, Math.min(L4.length - 1, Math.round((x + 14) / 14))), y = L4[j][1] + 1.5, t = R.u(4, 8);
      arb += 'M' + f1(x) + ' ' + f1(y - t * 1.9) + 'l' + f1(t * .55) + ' ' + f1(t * 1.9) + 'h-' + f1(t * 1.1) + 'z';
    }
    s += '<path d="' + chemin(L4, true) + '" fill="url(#' + gid + 'd)"/><path d="' + arb + '" fill="' + C.front + '"/>';
    s += '<path d="' + ligne(L4) + '" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="1"/>';
    return s + '</svg>';
  }



  // ---------- arbres méditerranéens dessinés ----------
  function pinParasol(R, x, y, sc, col) {
    var h = 20 * sc, lean = R.u(-3, 3) * sc, cx = x + lean, cy = y - h, r = 13 * sc, o = '';
    o += '<path d="M' + f1(x - 1.2 * sc) + ' ' + f1(y) + 'Q' + f1(x + lean * .3) + ' ' + f1(y - h * .55) + ' ' + f1(cx - .8 * sc) + ' ' + f1(cy + 2 * sc) + 'L' + f1(cx + .9 * sc) + ' ' + f1(cy + 2 * sc) + 'Q' + f1(x + lean * .3 + 1.6 * sc) + ' ' + f1(y - h * .55) + ' ' + f1(x + 1.2 * sc) + ' ' + f1(y) + 'Z" fill="' + col + '"/>';
    o += '<path d="M' + f1(cx) + ' ' + f1(cy + 3 * sc) + 'l' + f1(-r * .45) + ' ' + f1(-2.5 * sc) + 'M' + f1(cx) + ' ' + f1(cy + 3 * sc) + 'l' + f1(r * .5) + ' ' + f1(-2.2 * sc) + '" stroke="' + col + '" stroke-width="' + f1(1.1 * sc) + '" stroke-linecap="round"/>';
    var n = 7, i, b = '';
    for (i = 0; i < n; i++) { var t = i / (n - 1), bx = cx + (t - .5) * r * 1.9 + R.u(-1.5, 1.5) * sc, by = cy - Math.sin(t * Math.PI) * r * .32 + R.u(-1, 1) * sc, br = r * R.u(.32, .45) * (1 - Math.abs(t - .5) * .5);
      b += '<ellipse cx="' + f1(bx) + '" cy="' + f1(by) + '" rx="' + f1(br * 1.25) + '" ry="' + f1(br * .78) + '"/>'; }
    return o + '<g fill="' + col + '">' + b + '</g>';
  }
  function cypres(R, x, y, sc, col) {
    var h = 34 * sc, l = 4.2 * sc, pts = [], i, n = 9;
    for (i = 0; i <= n; i++) { var t = i / n, wd = l * Math.sin(Math.pow(t, .8) * Math.PI) * (t < .5 ? 1 : 1.05) + R.u(-.4, .4) * sc; pts.push([x + wd, y - h * (1 - t)]); }
    var d = 'M' + f1(x) + ' ' + f1(y - h); pts.forEach(function (p) { d += 'L' + f1(p[0]) + ' ' + f1(p[1]); });
    for (i = n; i >= 0; i--) { var t2 = i / n, wd2 = l * Math.sin(Math.pow(t2, .8) * Math.PI) + R.u(-.4, .4) * sc; d += 'L' + f1(x - wd2) + ' ' + f1(y - h * (1 - t2)); }
    return '<path d="' + d + 'Z" fill="' + col + '"/>';
  }
  // ---------- bord de mer : cap rocheux en relief, île au loin, pins parasols et cyprès, voilier, reflets qui scintillent ----------
  function panoMer(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var sky = rgb(P.sky[2]), R = rng('mer'), big = w > W, nuit = lum === 'nuit';
    var mer1 = mixA(rgb(nuit ? '#1B2C55' : lum === 'aube' ? '#5D5A86' : '#2F6EA8'), tc, a * .8), mer2 = mixA(rgb(mer1), [8, 16, 36], .28);
    var reflet = lum === 'aube' ? '#FFD3A8' : nuit ? '#C9D6F2' : '#FFFFFF';
    var roc = C.mid, rocL = mixA(rgb(C.mid), [236, 232, 220], nuit ? .12 : lum === 'aube' ? .3 : .42), rocO = mixA(rgb(C.mid), [10, 18, 40], .3), arbre = mixA(rgb(C.front), [6, 12, 24], .25);
    var MT = 48, hz = Math.round(hp * .52), s = '<svg width="' + w + '" height="' + (hp + MT) + '" viewBox="0 0 ' + w + ' ' + (hp + MT) + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + (hp + MT) + 'px;display:block;overflow:hidden"><g transform="translate(0,' + MT + ')">';
    function poly(pts) { return 'M' + pts.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L') + 'Z'; }
    s += '<rect x="0" y="' + hz + '" width="' + w + '" height="' + (hp - hz) + '" fill="' + mer1 + '"/>';
    s += '<rect x="0" y="' + Math.round(hz + (hp - hz) * .45) + '" width="' + w + '" height="' + hp + '" fill="' + mer2 + '"/>';
    // l'île au loin : profil rocheux irrégulier (un sommet, une falaise côté large), face éclairée
    var ix = w * (big ? .56 : .52), iw = w * (big ? .15 : .34), ih = hp * .27, far = mixA(rgb(C.far), sky, .3), farL = mixA(rgb(far), [240, 236, 226], nuit ? .08 : .28);
    var ile = [[ix, hz], [ix + iw * .06, hz - ih * .2], [ix + iw * .14, hz - ih * .3], [ix + iw * .2, hz - ih * .55], [ix + iw * .27, hz - ih * .62], [ix + iw * .33, hz - ih * .95], [ix + iw * .38, hz - ih], [ix + iw * .45, hz - ih * .8], [ix + iw * .52, hz - ih * .74], [ix + iw * .6, hz - ih * .52], [ix + iw * .7, hz - ih * .48], [ix + iw * .78, hz - ih * .3], [ix + iw * .86, hz - ih * .26], [ix + iw * .9, hz - ih * .05], [ix + iw, hz]];
    s += '<path d="' + poly(ile) + '" fill="' + far + '"/>';
    s += '<path d="' + poly([[ix + iw * .38, hz - ih], [ix + iw * .45, hz - ih * .8], [ix + iw * .52, hz - ih * .74], [ix + iw * .6, hz - ih * .52], [ix + iw * .7, hz - ih * .48], [ix + iw * .78, hz - ih * .3], [ix + iw * .86, hz - ih * .26], [ix + iw * .9, hz - ih * .05], [ix + iw * .93, hz], [ix + iw * .7, hz], [ix + iw * .58, hz - ih * .25], [ix + iw * .46, hz - ih * .5]]) + '" fill="' + farL + '"/>';
    // un îlot à côté
    s += '<path d="' + poly([[ix + iw * 1.06, hz], [ix + iw * 1.1, hz - ih * .22], [ix + iw * 1.16, hz - ih * .28], [ix + iw * 1.22, hz - ih * .12], [ix + iw * 1.26, hz]]) + '" fill="' + far + '"/>';
    // phare sur l'île
    var lx = ix + iw * .66, ly = hz - ih * .48;
    s += '<path d="M' + f1(lx - 1.6) + ' ' + f1(ly) + 'l1 -9h1.2l1 9z" fill="' + farL + '"/><circle class="ph1" cx="' + f1(lx) + '" cy="' + f1(ly - 9.5) + '" r="1.6" fill="#FFE3A0" opacity="' + (nuit ? 1 : .6) + '"/>';
    // reflets
    var tr = '', i, n = Math.round(w / (big ? 9 : 7));
    for (i = 0; i < n; i++) { var y = R.u(hz + 3, hp - 4), x = R.u(0, w), l = R.u(6, 22) * (.5 + (y - hz) / (hp - hz)); tr += '<path class="' + ['vg1', 'vg2', 'vg3'][i % 3] + '" d="M' + f1(x) + ' ' + f1(y) + 'h' + f1(l) + '" stroke="' + reflet + '" stroke-opacity="' + f2(R.u(.15, nuit ? .35 : .5)) + '" stroke-width="' + (y > hz + (hp - hz) * .5 ? 1.4 : 1) + '" stroke-linecap="round"/>'; }
    s += tr;
    // voilier
    var bx = w * (big ? .8 : .76), by = hz + 4;
    s += '<g fill="' + mixA(rgb(C.front), sky, .2) + '"><path d="M' + f1(bx) + ' ' + f1(by - 3) + 'h16l-3 3h-11z"/><path d="M' + f1(bx + 7) + ' ' + f1(by - 4) + 'v-15l7 14z"/><path d="M' + f1(bx + 6) + ' ' + f1(by - 5) + 'l-5 0 5-10z" opacity=".85"/></g>';
    // le cap : un massif de calcaire au sommet arrondi, qui tombe dans la mer par une falaise claire
    var cw = w * (big ? .36 : .5), top = [], k;
    var prof = [[0, .3], [.08, .21], [.16, .15], [.24, .12], [.32, .13], [.4, .16], [.48, .21], [.56, .28], [.63, .38], [.7, .5], [.77, .6], [.84, .7], [.9, .85], [.93, 1]];
    prof.forEach(function (p, j) { top.push([p[0] * cw, p[1] * hp + (j > 0 && j < 7 ? R.u(-1.2, 1.2) : 0)]); });
    s += '<path d="M0 ' + hp + 'L' + top.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L') + 'Z" fill="' + roc + '"/>';
    // le versant tourné vers la mer, juste un peu plus sombre (pas de falaise blanche : on ne la comprenait pas)
    s += '<path d="' + poly([top[7], top[8], top[9], top[10], top[11], top[12], top[13], [cw * .62, hp], [cw * .5, hp * .5], [cw * .44, hp * .24]]) + '" fill="' + mixA(rgb(roc), [10, 18, 40], .12) + '"/>';
    // pins parasols et cyprès sur la crête
    function y_sur(x) { for (var j = 1; j < top.length; j++) if (top[j][0] >= x) { var q = (x - top[j - 1][0]) / (top[j][0] - top[j - 1][0]); return top[j - 1][1] + q * (top[j][1] - top[j - 1][1]); } return hp; }
    var ar = '';
    function pin(x, sc) { ar += pinParasol(R, x, y_sur(x) + 2, sc, arbre); }
    function cyp(x, sc) { ar += cypres(R, x, y_sur(x) + 2, sc, arbre); }
    var places = big ? [.05, .13, .2, .28, .36, .44] : [.07, .18, .29, .4];
    places.forEach(function (f, j) { var x = cw * f + R.u(-6, 6); if (j % 3 === 2) cyp(x, R.u(.95, 1.15)); else pin(x, R.u(1, 1.3)); });
    s += ar;
    // colline boisée à droite
    var cx0 = w * (big ? .86 : .8), col = 'M' + f1(cx0) + ' ' + hp + 'C' + f1(cx0 + (w - cx0) * .3) + ' ' + f1(hp * .5) + ' ' + f1(cx0 + (w - cx0) * .65) + ' ' + f1(hp * .36) + ' ' + w + ' ' + f1(hp * .34) + 'V' + hp + 'Z';
    s += '<path d="' + col + '" fill="' + C.front + '"/>';
    ar = ''; top = [[cx0, hp], [cx0 + (w - cx0) * .3, hp * .62], [cx0 + (w - cx0) * .65, hp * .4], [w, hp * .34]];
    [.42, .62, .8].forEach(function (f, j) { var x = cx0 + (w - cx0) * f; if (j === 1) cyp(x, 1); else pin(x, 1.1); });
    s += ar;
    return s + '</g></svg>';
  }


  // ---------- bord de mer, téléphone : cap simple et sa falaise, île, voilier, reflets ; pins et cyprès bien dressés ----------
  function panoMerM(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var sky = rgb(P.sky[2]), R = rng('mer'), nuit = lum === 'nuit', MT = 0;
    var mer1 = mixA(rgb(nuit ? '#1B2C55' : lum === 'aube' ? '#5D5A86' : '#2F6EA8'), tc, a * .8), mer2 = mixA(rgb(mer1), [8, 16, 36], .28);
    var reflet = lum === 'aube' ? '#FFD3A8' : nuit ? '#C9D6F2' : '#FFFFFF', arbre = mixA(rgb(C.front), [6, 12, 24], .25);
    var hz = Math.round(hp * .5), s = '<svg width="' + w + '" height="' + (hp + MT) + '" viewBox="0 0 ' + w + ' ' + (hp + MT) + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + (hp + MT) + 'px;display:block;overflow:hidden"><g transform="translate(0,' + MT + ')">';
    s += '<rect x="0" y="' + hz + '" width="' + w + '" height="' + (hp - hz) + '" fill="' + mer1 + '"/><rect x="0" y="' + Math.round(hz + (hp - hz) * .45) + '" width="' + w + '" height="' + hp + '" fill="' + mer2 + '"/>';
    var ix = w * .58, iw = w * .2;
    s += '<path d="M' + f1(ix) + ' ' + hz + 'c' + f1(iw * .15) + ' -6 ' + f1(iw * .3) + ' -11 ' + f1(iw * .45) + ' -10c' + f1(iw * .2) + ' 1 ' + f1(iw * .3) + ' 6 ' + f1(iw * .55) + ' 10z" fill="' + mixA(rgb(C.far), sky, .35) + '"/>';
    var tr = '', i, n = Math.round(w / 7);
    for (i = 0; i < n; i++) { var y = R.u(hz + 3, hp - 4), x = R.u(0, w), l = R.u(6, 22) * (.5 + (y - hz) / (hp - hz)); tr += '<path class="' + ['vg1', 'vg2', 'vg3'][i % 3] + '" d="M' + f1(x) + ' ' + f1(y) + 'h' + f1(l) + '" stroke="' + reflet + '" stroke-opacity="' + f2(R.u(.15, nuit ? .35 : .5)) + '" stroke-width="' + (y > hz + (hp - hz) * .5 ? 1.4 : 1) + '" stroke-linecap="round"/>'; }
    s += tr;
    var bx = w * .74, by = hz + 4;
    s += '<g fill="' + mixA(rgb(C.front), sky, .2) + '"><path d="M' + f1(bx) + ' ' + f1(by - 3) + 'h16l-3 3h-11z"/><path d="M' + f1(bx + 7) + ' ' + f1(by - 4) + 'v-15l7 14z"/><path d="M' + f1(bx + 6) + ' ' + f1(by - 5) + 'l-5 0 5-10z" opacity=".85"/></g>';
    var cw = w * .42, P2 = [[0, .3], [.08, .22], [.2, .27], [.32, .2], [.45, .3], [.58, .36], [.66, .5], [.78, .62], [.86, .78], [1, .86], [1.05, 1]].map(function (p) { return [p[0] * cw, (.4 + p[1] * .6) * hp]; }); // cap bas : les arbres ne touchent pas la ligne vent / rafales
    s += '<path d="M0 ' + hp + 'L' + P2.map(function (p) { return f1(p[0]) + ' ' + f1(p[1]); }).join('L') + 'Z" fill="' + C.mid + '"/>';
    var Y = function (v) { return f1((.4 + v * .6) * hp); };
    s += '<path d="M' + f1(cw * .58) + ' ' + Y(.36) + 'L' + f1(cw * .66) + ' ' + Y(.5) + 'L' + f1(cw * .78) + ' ' + Y(.62) + 'L' + f1(cw * .86) + ' ' + Y(.78) + 'L' + f1(cw * .7) + ' ' + Y(.8) + 'L' + f1(cw * .6) + ' ' + Y(.55) + 'Z" fill="' + mixA(rgb(C.mid), sky, nuit ? .15 : .35) + '"/>';
    function ys(x) { for (var j = 1; j < P2.length; j++) if (P2[j][0] >= x) { var q = (x - P2[j - 1][0]) / (P2[j][0] - P2[j - 1][0]); return P2[j - 1][1] + q * (P2[j][1] - P2[j - 1][1]); } return hp; }
    var ar = '';
    [[.06, 'p', .85], [.17, 'c', .75], [.27, 'p', .9], [.4, 'p', .8], [.49, 'c', .7]].forEach(function (t) { var x = cw * t[0]; ar += t[1] === 'p' ? pinParasol(R, x, ys(x) + 2, t[2], arbre) : cypres(R, x, ys(x) + 2, t[2], arbre); });
    s += ar;
    var x0 = w * .8;
    s += '<path d="M' + f1(x0) + ' ' + hp + 'C' + f1(w * .9) + ' ' + f1(hp * .66) + ' ' + f1(w * .95) + ' ' + f1(hp * .6) + ' ' + w + ' ' + f1(hp * .58) + 'V' + hp + 'Z" fill="' + C.front + '"/>';
    s += pinParasol(R, w * .93, hp * .61, .75, arbre);
    return s + '</g></svg>';
  }
  // ---------- brume (brouillard) : texture en deux couches qui dérivent ----------
  function brume(kind, lum) {
    if (kind !== 'brouillard') return '';
    var f = 'filter:brightness(' + ({ jour: '1', aube: '.85', nuit: '.45' })[lum] + ')';
    return '<div aria-hidden="true" class="bm1" style="position:absolute;left:0;right:0;bottom:0;height:105px;background:url(\'img/brume.webp\') repeat-x 0 100%/780px 105px;opacity:.95;pointer-events:none;' + f + '"></div>' +
      '<div aria-hidden="true" class="bm2" style="position:absolute;left:0;right:0;bottom:-10px;height:88px;background:url(\'img/brume.webp\') repeat-x 0 100%/620px 88px;opacity:.85;transform:scaleX(-1);pointer-events:none;' + f + '"></div>';
  }

  // ---------- pictos (blancs, pour fond de ciel) ----------
  var NUAGE = '<path d="M6.6 15.2a4 4 0 0 1-.3-8 5.4 5.4 0 0 1 10.2 1.4 3.3 3.3 0 0 1 .6 6.6z" fill="#F4F7FB"/>';
  function svg24(sz, body) { return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>'; }
  function gout(xs) { return xs.map(function (x) { return '<path d="M' + x + ' 17.6l-1.2 3" stroke="#9CC8FF" stroke-width="1.9" stroke-linecap="round"/>'; }).join(''); }
  function floc(xs) { return xs.map(function (x) { return '<g stroke="#fff" stroke-width="1.3" stroke-linecap="round"><path d="M' + x + ' 17.3v3.6M' + +(x - 1.6).toFixed(1) + ' 18.2l3.2 1.8M' + +(x - 1.6).toFixed(1) + ' 20l3.2-1.8"/></g>'; }).join(''); }
  function nb(extra, astre) {
    var lune = astre === 'lune' ? '<path d="M10.6 4.2A4.2 4.2 0 0 1 5 9.8a4.2 4.2 0 1 0 5.6-5.6z" fill="#F4ECD3"/>' : '';
    var sol = astre === 'soleil' ? '<circle cx="8" cy="8" r="3.6" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.5" stroke-linecap="round"><path d="M8 1.8v1.5M1.8 8h1.5M3.6 3.6l1 1M12.4 3.6l-1 1"/></g>' : '';
    return svg24(52, sol + lune + NUAGE + (extra || ''));
  }
  function picto(kind, lum) {
    kind = okKind(kind); lum = okLum(lum);
    var astre = lum === 'nuit' ? 'lune' : 'soleil';
    switch (kind) {
      case 'soleil':
        if (lum === 'nuit') return svg24(44, '<path d="M19 14.8A7.6 7.6 0 0 1 9.2 5a7.6 7.6 0 1 0 9.8 9.8z" fill="#F4ECD3"/>');
        if (lum === 'aube') return svg24(48, '<path d="M5.5 16a6.5 6.5 0 0 1 13 0z" fill="' + AM + '"/><path d="M2.5 19h19M12 4v3.5M5 8.5l1.7 1.7M19 8.5l-1.7 1.7" stroke="' + AM + '" stroke-width="1.7" stroke-linecap="round"/>');
        return svg24(50, '<circle cx="12" cy="12" r="4.4" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.8v2.2M12 19v2.2M2.8 12h2.2M19 12h2.2M5.5 5.5l1.5 1.5M17 17l1.5 1.5M5.5 18.5L7 17M17 7l1.5-1.5"/></g>');
      case 'eclaircies': return nb('', astre);
      case 'averses': return nb(gout([9.6, 14.2]), astre);
      case 'averses_neige': return nb(floc([10, 15]), astre);
      case 'pluie': return svg24(50, NUAGE + '<path d="M8.6 17.6l-1.2 3M12.8 17.6l-1.2 3M17 17.6l-1.2 3" stroke="#9CC8FF" stroke-width="1.9" stroke-linecap="round"/>');
      case 'couvert': return svg24(52, '<path d="M9 11.5a3.4 3.4 0 0 1 .2-6.8 4.6 4.6 0 0 1 8.6 1.2 2.8 2.8 0 0 1 .5 5.6z" fill="#C9D2DE"/><path d="M5.6 18.2a4 4 0 0 1-.3-8 5.4 5.4 0 0 1 10.2 1.4 3.3 3.3 0 0 1 .6 6.6z" fill="#F4F7FB"/>');
      case 'brouillard': return svg24(52, '<g stroke="#F4F7FB" stroke-width="2" stroke-linecap="round"><path d="M4 9h16M6 13h13M3.5 17h14"/></g>');
      case 'orage': return nb('<path d="M12.6 15.5l-2.6 4h2.4l-1.6 3.6 4.2-5h-2.5l1.4-2.6z" fill="' + AM + '"/>', '');
      case 'neige': return nb(floc([8.5, 12.5, 16.5]), '');
      default: return nb(gout([9]) + floc([13.5, 17]), ''); // mele
    }
  }

  // ---------- animations ----------
  var CSS = null;
  function css() {
    if (CSS) return CSS;
    var k, o = '', nu = [], pf = [];
    for (k in VIT) { o += '.nu-' + k + '{animation:cv-nu ' + VIT[k] + 's linear infinite}'; nu.push('.nu-' + k); }
    o += '@keyframes cv-nu{from{transform:translateX(0)}to{transform:translateX(var(--cw,390px))}}';
    // pluie / neige : le déplacement d'un cycle = exactement le décalage entre deux rangées (sinon saut)
    for (k in VENT) {
      var dx = (60 * VENT[k][0]).toFixed(1), d = VENT[k][1], df = (k === 'neige' || k === 'averses_neige') ? d : 3.4;
      o += '.pl-' + k + '{animation:cv-t-' + k + ' ' + d + 's linear infinite}@keyframes cv-t-' + k + '{from{transform:translate(0,-60px)}to{transform:translate(-' + dx + 'px,0)}}';
      o += '.fl-' + k + '{animation:cv-f-' + k + ' ' + +(df * 9).toFixed(1) + 's linear infinite}.fl-' + k + '.fl-l{animation-duration:' + +(df * 9 * 1.7).toFixed(1) + 's}@keyframes cv-f-' + k + '{from{transform:translate(0,-540px)}to{transform:translate(' + (9 * dx).toFixed(1) + 'px,0)}}';
      pf.push('.pl-' + k, '.fl-' + k);
    }
    o += '.sw{animation:cv-sw 5s ease-in-out infinite alternate}.sw2{animation:cv-sw 7s ease-in-out infinite alternate -3s}@keyframes cv-sw{from{transform:translateX(-5px)}to{transform:translateX(5px)}}';pf.push('.sw', '.sw2');
    o += '.vg1{animation:cv-vg 4s ease-in-out infinite}.vg2{animation:cv-vg 5.5s ease-in-out infinite 1.5s}.vg3{animation:cv-vg 7s ease-in-out infinite 3s}@keyframes cv-vg{0%,100%{opacity:1;transform:translateX(0)}50%{opacity:.25;transform:translateX(6px)}}';pf.push('.vg1','.vg2','.vg3');o += '.ph1{animation:cv-phare 3s ease-in-out infinite}@keyframes cv-phare{0%,100%{opacity:.25}50%{opacity:1}}';pf.push('.ph1');
    o += '.ray0{animation:cv-ray 11s ease-in-out infinite}.ray1{animation:cv-ray 14s ease-in-out infinite 4s}@keyframes cv-ray{0%,100%{opacity:.04}50%{opacity:.2}}';
    o += '.lu2{animation:cv-lueur 9s ease-in-out infinite}@keyframes cv-lueur{0%,100%{opacity:.35}50%{opacity:.6}}';
    o += '.averse{opacity:0;animation:cv-averse 20s ease-in-out infinite 1s}@keyframes cv-averse{0%{opacity:0}8%,34%{opacity:1}44%,100%{opacity:0}}';
    o += '.et{opacity:0;animation:cv-filante 13s ease-out infinite 3s}@keyframes cv-filante{0%,92%{opacity:0;transform:translate(0,0)}93.5%{opacity:.95}98%{opacity:0;transform:translate(var(--tx,70px),var(--ty,21px))}100%{opacity:0}}';
    o += '.sc{animation:cv-scint 3.2s ease-in-out infinite}.sc2{animation:cv-scint 4.4s ease-in-out infinite 1.3s}@keyframes cv-scint{0%,100%{opacity:.9}50%{opacity:.25}}';
    o += '.ec,.ec2{opacity:0;animation:cv-eclair 7s infinite}@keyframes cv-eclair{0%,88%,100%{opacity:0}89%{opacity:.5}90%{opacity:.08}91.5%{opacity:.38}93%{opacity:0}}';
    o += '.bm1{animation:cv-brume1 70s linear infinite}.bm2{animation:cv-brume2 48s linear infinite}';
    o += '@keyframes cv-brume1{from{background-position:0 100%}to{background-position:780px 100%}}@keyframes cv-brume2{from{background-position:0 100%}to{background-position:620px 100%}}';
    o += '@media (prefers-reduced-motion:reduce){' + nu.concat(pf).join(',') + ',.ray0,.ray1,.lu2,.et,.sc,.sc2,.ec,.ec2,.bm1,.bm2{animation:none}.averse{opacity:1;animation:none}}';
    return (CSS = o);
  }
  function injecte() {
    if (typeof document === 'undefined' || document.getElementById('cielv-css')) return;
    var st = document.createElement('style'); st.id = 'cielv-css'; st.textContent = css();
    (document.head || document.documentElement).appendChild(st);
  }

  // ---------- API ----------
  function html(kind, lum, opt) {
    injecte();
    kind = okKind(kind); lum = okLum(lum);
    var h = Math.max(120, Math.round((opt && opt.h) || 470));
    var gid = 'cv' + Math.random().toString(36).slice(2, 8), w = Math.max(W, Math.round((opt && opt.w) || W));
    if (w === W) return ciel(kind, lum, W, h, gid) + ((opt && opt.decor) === 'mer' || new URLSearchParams(location.search).get('decor') === 'mer' ? panoMerM(kind, lum, W, 96, gid + 'm') : montagnes(kind, lum, W, MH, gid + 'm')) + brume(kind, lum);
    // grand écran : ciel dessiné à la vraie largeur, massifs répétés (le 2ᵉ retourné) sans étirer leurs silhouettes
    var dec = (opt && opt.decor) || new URLSearchParams(location.search).get('decor');
    return ciel(kind, lum, w, h, gid) + (dec === 'mer' ? panoMer(kind, lum, w, 140, gid + 'p') : panorama(kind, lum, w, Math.round((opt && opt.hp) || 130), gid + 'p')) + brume(kind, lum);
  }
  function kindOf(icon, cc) {
    switch (icon) {
      case 'soleil': case 'nuit': return 'soleil';
      case 'eclaircies': return 'eclaircies';
      case 'nuitnuages': return cc > .68 ? 'couvert' : 'eclaircies';
      case 'nuages': return 'couvert';
      case 'pluie1': case 'pluie2': case 'pluie3': return 'pluie';
      case 'averse': case 'nuitpluie': return 'averses';
      case 'neige1': case 'neige': case 'neige3': return 'neige';
      case 'averseneige': case 'nuitneige': return 'averses_neige';
      case 'mele': return 'mele';
      case 'orage': case 'grele': return 'orage';
      case 'brouillard': return 'brouillard';
      default: return 'couvert';
    }
  }
  function lumOf(now, lever, coucher) {
    var M = 60000;
    if (now < lever - 40 * M || now > coucher + 40 * M) return 'nuit';
    if (Math.abs(now - lever) < 50 * M || Math.abs(now - coucher) < 50 * M) return 'aube';
    return 'jour';
  }

  injecte();
  window.CIELV = { html: html, picto: picto, css: css, kind: kindOf, lum: lumOf, KINDS: KINDS.slice() };
})();
