/* Embellie : « ciel vivant » du haut de page (port JS du générateur Python gen7/gen5).
   window.CIELV = { html(kind, lum, {h}), picto(kind, lum, icône), css(), kind(icon, cc), lum(now, lever, coucher) } */
(function () {
  'use strict';
  var W = 390, MH = 84, PMH = 100, AM = '#F2A21C';
  var KINDS = ['soleil', 'passages', 'voile', 'eclaircies', 'tres', 'averses', 'averses_neige', 'couvert', 'brouillard', 'pluie', 'orage', 'neige', 'mele'];

  // couverture nuageuse (0 = ciel bleu, 1 = tout gris)
  var CL = { soleil: 0, passages: .17, voile: .25, eclaircies: .35, tres: .6, averses: .45, averses_neige: .45, couvert: .95, brouillard: .8, pluie: .85, orage: 1, neige: .85, mele: .9 };
  // secondes pour un tour de nuages
  var VIT = { soleil: 150, passages: 140, eclaircies: 130, averses: 95, averses_neige: 110, couvert: 210, brouillard: 260, pluie: 170, orage: 80, neige: 190, mele: 160 };
  // inclinaison (dx par dy), durée d'un cycle (s)
  var VENT = { pluie: [.3, .9], averses: [.5, .8], orage: [.75, .55], mele: [.4, .85], neige: [.35, 3.4], averses_neige: [.3, 3.0] };
  // voile de lisibilité (voile2.json, puis voile.json pour le jour)
  var VOILE2 = { 'soleil/jour': .227, 'passages/jour': .3, 'passages/aube': .2, 'pluie/aube': .075, 'neige/aube': .075, 'mele/aube': .073, 'eclaircies/aube': .167, 'soleil/aube': .261, 'averses/jour': .305, 'averses/aube': .167, 'averses_neige/jour': .376, 'averses_neige/aube': .167, 'brouillard/aube': .148 };
  var VOILE = { pluie: .157, averses: .262, orage: 0, neige: .304, mele: .174, couvert: .251, brouillard: .452, eclaircies: .385, soleil: .155, aube: .174, nuit: 0 };

  function pal(sky, far, mid, front, snow, mist, cloud, nc, cr) { return { sky: sky, far: far, mid: mid, front: front, snow: snow, mist: mist, cloud: cloud, nc: nc, cr: cr }; }
  var PAL = {
    pluie: pal(['#465668', '#6F8095', '#A3B0C0'], '#8794A6', '#5D6C80', '#45546A', '#DDE4EC', '#C9D2DD', ['#5B6A7E', '#7A899C', '#9AA7B7'], 30, [22, 48]),
    soleil: pal(['#1456AE', '#3A80D4', '#A6CBF0'], '#8CAED7', '#4D79AE', '#386294', '#FFFFFF', '#D8E8F7', ['#FFFFFF', '#F3F8FD', '#E6EFF9'], 4, [12, 22]),
    // passages nuageux : ciel du beau temps, quelques petits nuages
    passages: pal(['#1A5CB2', '#4489D6', '#ACCDF0'], '#8FB0D7', '#5079AF', '#3B6596', '#FFFFFF', '#DAE9F7', ['#FFFFFF', '#F1F6FB', '#E1EAF4'], 7, [14, 28]),
    eclaircies: pal(['#2462B8', '#5A93D8', '#B2D0F0'], '#93B1D6', '#5A80B0', '#456B98', '#FFFFFF', '#DDEAF7', ['#FFFFFF', '#EEF3F9', '#D9E2EC'], 13, [18, 36]),
    // soleil (ou ciel) voilé : bleu lavé ; très nuageux : bleu terne, entre les éclaircies et le couvert
    voile: pal(['#3A74BC', '#6BA0D8', '#CBE2F5'], '#93B1D6', '#5A80B0', '#456B98', '#FFFFFF', '#DDEAF7', ['#FFFFFF', '#EEF3F9', '#D9E2EC'], 10, [18, 36]),
    tres: pal(['#2F5C96', '#5A8AC0', '#C4D9EC'], '#869FBF', '#54749C', '#3F5C82', '#F4F7FA', '#D3DEEA', ['#DDE5EE', '#C4D0DE', '#A9B8CA'], 24, [22, 44]),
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
    if (beauOn(kind)) return .07;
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
    // lisibilité de la phrase (16/12, demande de Raph) : par temps gris et clair (neige, brouillard, couvert, pluie), un voile local, seulement derrière la phrase et la ligne du vent,
    // fondu en haut et en bas (pas de voile sur tout le ciel) ; objectif : jaune ≥ 3:1 et blanc ≥ 4,5:1 sur le fond nu. Rien la nuit (déjà sombre) ni par beau temps (cielBeau).
    var vt = lum === 'nuit' ? 0 : (VTX[kind] || 0);
    if (vt > 0) s += '<defs>' + stops(gid + 'vt', [[0, '#0A1630', 0], [.4, '#0A1630', 0], [.52, '#0A1630', f2(vt)], [.8, '#0A1630', f2(vt)], [.92, '#0A1630', 0]]) + '</defs><rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'vt)"/>';
    return s + '</svg>';
  }

  // ---------- ciel du beau temps (choix de Raph, 16/12) : soleil, peu nuageux et éclaircies ----------
  // Azur réaliste (zénith profond, horizon lumineux derrière les massifs, halo du soleil) ; en fin d'après-midi, l'horizon se dore (le haut, derrière le texte, reste azur) ;
  // les autres temps secs (peu nuageux, voilé, éclaircies, très nuageux) : nuages à plat ; le couvert garde son ciel d'origine (choix de Raph, 26/12), voir bancs(). Coucher et nuit de la même famille.
  // Essai : ?cielh=0..1 force la course du soleil (0 lever, 1 coucher) ; ?ciel=soleil-jour|passages-aube|… (DBG d'app.js) force le temps et le moment.
  var QSV = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  var BEAU = { soleil: 1, passages: 1, voile: 1, eclaircies: 1, tres: 1 };
  // voile local derrière la phrase, par temps clair et gris (voir plus haut) : intensité par temps
  var VTX = { neige: .3, brouillard: .22, couvert: .18, pluie: .2, mele: .16, averses: .06, averses_neige: .06 };
  function beauOn(kind) { return !!BEAU[kind]; }
  function stops(id, arr) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + arr.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>'; }
  function halo(id, col, op) { return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + col + '" stop-opacity="' + op + '"/><stop offset=".18" stop-color="' + col + '" stop-opacity="' + f2(op * .55) + '"/><stop offset=".45" stop-color="' + col + '" stop-opacity="' + f2(op * .18) + '"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>'; }
  function etoiles(R, w, h, n) { var s = '', i; for (i = 0; i < n; i++) s += '<circle' + (i % 3 ? '' : ' class="sc"') + ' cx="' + f0(R.u(0, w)) + '" cy="' + f0(R.u(0, h * .62)) + '" r="' + R.c([.5, .7, .9, 1.1]) + '" fill="#fff" opacity="' + f2(R.u(.45, .95)) + '"/>'; return s; }
  // nuages (26/12, choix de Raph) : à plat, comme les montagnes, pour peu nuageux et éclaircies ; flous, comme le couvert, pour voilé et très nuageux : une image par temps et par moment (outils/nuages_ciel.py, 1800 x 460, sans couture),
  // qui défile lentement. or = part de doré en fin d'après-midi : les nuages du couchant se fondent par-dessus ceux du jour.
  // Le jour, les nuages clairs s'estompent derrière la température et le libellé (à gauche), pour que le texte blanc reste lisible.
  var DUREE = { passages: 260, voile: 340, eclaircies: 240, tres: 220 };
  function bancs(kind, lum, w, or) {
    var k = w > W ? 1 : .62, l = Math.round(1800 * k), ht = Math.round(460 * k), mk = lum === 'nuit' ? '' : w > W ? 'linear-gradient(90deg,rgba(0,0,0,.28),rgba(0,0,0,.28) 340px,#000 580px)' : 'linear-gradient(90deg,rgba(0,0,0,.32),rgba(0,0,0,.32) 62%,#000 92%)';
    function b(m, op) { return '<div class="nn" style="--nl:' + l + 'px;animation-duration:' + DUREE[kind] + 's;position:absolute;left:0;top:0;width:calc(100% + ' + l + 'px);height:' + ht + 'px;background:url(\'img/nuages-' + (kind === 'tres' || kind === 'voile' ? 'flou-' : '') + kind + '-' + m + '.webp\') repeat-x 0 0/' + l + 'px ' + ht + 'px;opacity:' + op + '"></div>'; }
    // enveloppe : .vm-fond>* (fondu d'arrivée, site.css) remplace l'animation des enfants directs
    return '<div aria-hidden="true" style="position:absolute;inset:0;overflow:hidden;pointer-events:none' + (mk ? ';-webkit-mask-image:' + mk + ';mask-image:' + mk : '') + '">' + b(lum, 1) + (or > .02 ? b('aube', f2(or * .75)) : '') + '</div>' +
      (lum === 'nuit' ? '' : '<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:84px;background:linear-gradient(rgba(3,16,51,.42),rgba(3,16,51,.36) 45%,rgba(3,16,51,0));pointer-events:none"></div>');   // menu lisible par-dessus les nuages clairs
  }
  // couleurs du ciel propres aux temps ternes ou voilés (nuit, jour) ; les autres gardent l'azur
  var CP = {
    nuit: { voile: ['#0A1230', '#1A2A58', '#2C427B', '#3C5890'], tres: ['#0A1128', '#172345', '#283B69', '#364F80'] },
    jour: { voile: ['#2C64AC', '#3F78BC', '#5A8EC8', '#B4D4F0', '#DCEBF8'], tres: ['#264F84', '#386AA3', '#507FB4', '#ACC9E4', '#D3E3F1'] }
  };
  var ETO = { soleil: 52, passages: 52, eclaircies: 30, voile: 18, tres: 12 };
  function cielBeau(kind, lum, w, h, gid, t) {
    lum = cielLum(kind, lum);
    var R = rng('beau' + kind), s = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;display:block"><defs>', d = '', i;
    var hp = QSV.get('cielh'); t = hp != null && hp !== '' && !isNaN(+hp) ? Math.max(0, Math.min(1, +hp)) : (t == null || isNaN(t) ? .5 : Math.max(0, Math.min(1, t)));
    var nuit = lum === 'nuit', aube = lum === 'aube';
    // doré de fin d'après-midi : de 0 à 1 entre 72 % et 94 % de la journée, plafonné (seul le bas du ciel se teinte, sous la phrase)
    var g = !nuit && !aube ? Math.max(0, Math.min(1, (t - .72) / .22)) * .85 : 0, m = function (a, b) { return mix(a, b, g); };
    var C, q = CP[lum] && CP[lum][kind], gris = kind === 'tres' ? .35 : kind === 'voile' ? .15 : 0;
    if (nuit && q) C = [[0, q[0]], [.5, q[1]], [.82, q[2]], [1, q[3]]];
    else if (q) C = [[0, q[0]], [.45, q[1]], [.74, m(q[2], '#6F86B8')], [.84, m(mix(q[2], q[3], .5), '#DC9F86')], [.92, m(q[3], '#EDB585')], [1, m(q[4], '#F7CF9A')]];
    else if (nuit) C = [[0, '#030A22'], [.5, '#0A1B47'], [.82, '#18326E'], [1, '#2B4A86']];
    else if (aube) C = [[0, '#1B2A6A'], [.4, '#40418A'], [.7, '#7E4A86'], [.86, '#E3866E'], [1, '#FFC98A']].map(function (x) { return [x[0], gris ? mix(x[1], '#77708C', gris) : x[1]]; });
    else C = [[0, '#0A46A6'], [.45, m('#1866CE', '#1A5FC0')], [.74, m('#2C7DDA', '#4F70B8')], [.84, m('#62A6EA', '#E59A78')], [.92, m('#A4D0F4', '#F8B978')], [1, m('#CFE9FC', '#FFD592')]];
    s += stops(gid + 'c', C);
    // halo : en haut à droite le jour (la lumière vient de là), bas sur l'horizon à l'aube et au coucher ; il descend vers l'horizon avec le doré
    var hx = w * .9, hy = h * .02, hc = '#FFF4D6', ho = .7, hr = w * .95;
    if (aube) { hx = w * .74; hy = h * .86; hc = '#FFD08A'; ho = .75; hr = w * .95; }
    else if (g > 0) { hx = w * (.9 - .12 * g); hy = h * (.02 + 1.06 * g); hc = mix('#FFF4D6', '#FFC27A', g); ho = .7; hr = w * (.95 - .4 * g); }   // le soleil descend : halo plus petit, posé sur l'horizon, sous la phrase
    var gd = w > W, vx = w * (gd ? .38 : .72), vy = h * (gd ? .2 : .17), vo = kind === 'voile' && !aube && !g;   // ciel voilé : la lune ou le soleil se devine derrière les voiles
    if (nuit) { hx = w * (gd ? .4 : .8); hy = h * .16; hc = '#A9BCEB'; ho = kind === 'soleil' ? 0 : kind === 'tres' ? .3 : .5; hr = gd ? 460 : 230; }
    else if (kind === 'tres') ho *= .6;
    if (vo) { hx = vx; hy = vy; hc = nuit ? '#E2E6F2' : '#FFF4D6'; ho = nuit ? .55 : .9; hr = gd ? 460 : 250; }
    if (ho) s += halo(gid + 'h', hc, f2(ho));
    // voile léger en haut et derrière le texte seulement (lisibilité), rien sur le bas du ciel
    // en fin d'après-midi et au coucher, l'horizon s'éclaircit : le voile se renforce un peu derrière la phrase et la ligne du vent (jaune ≥ 3:1, blanc ≥ 4,5:1)
    var vb = aube ? 1 : g / .85;
    s += stops(gid + 'tx', [[0, '#031033', .3], [.35, '#031033', .12], [.52, '#031033', f2(.06 + .16 * vb)], [.8, '#031033', f2(.06 + .22 * vb)], [.9, '#031033', 0]]);
    d += '<rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'c)"/>';
    if (nuit) d += etoiles(R, w, h, Math.round(ETO[kind] * w / W));
    if (ho) d += '<ellipse cx="' + f0(hx) + '" cy="' + f0(hy) + '" rx="' + f0(hr) + '" ry="' + f0(hr * (nuit ? .72 : .8)) + '" fill="url(#' + gid + 'h)"/>';
    if (vo) { s += '<filter id="' + gid + 'fl" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>'; d += '<circle cx="' + f0(vx) + '" cy="' + f0(vy) + '" r="' + (gd ? 24 : 17) + '" fill="' + (nuit ? '#EFEAD8' : '#FFF6D8') + '" opacity=".88" filter="url(#' + gid + 'fl)"/>'; }
    return s + '</defs>' + d + '<rect width="' + w + '" height="' + h + '" fill="url(#' + gid + 'tx)"/></svg>' + (DUREE[kind] ? bancs(kind, lum, w, g) : '');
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
  // wv : largeur affichée ; wd : largeur dessinée (petit écran : on dessine le panorama du grand écran et on n'en montre que le centre, pour garder les mêmes silhouettes)
  function panorama(kind, lum0, wv, hp, gid, wd, xa) {
    var w = Math.max(wv, wd || 0), x0 = xa != null ? Math.min(xa, w - wv) : (w - wv) / 2;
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
    var s = '<svg width="' + wv + '" height="' + hp + '" viewBox="' + f1(x0) + ' 0 ' + wv + ' ' + hp + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + hp + 'px;display:block;overflow:hidden"><defs>';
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


  // ---------- petits éléments poétiques communs ----------
  function oiseaux(R, w, y0, n, col) { var o = '', i; for (i = 0; i < n; i++) { var x = R.u(.1, .9) * w, y = y0 + R.u(-14, 14), e = R.u(3.5, 6); o += '<path class="oi' + (i % 2) + '" d="M' + f1(x - e) + ' ' + f1(y - e * .4) + 'q' + f1(e * .5) + ' ' + f1(e * .1) + ' ' + f1(e) + ' ' + f1(e * .4) + 'q' + f1(e * .5) + ' ' + f1(-e * .3) + ' ' + f1(e) + ' ' + f1(-e * .4) + '" stroke="' + col + '" stroke-width="1.3" fill="none" stroke-linecap="round"/>'; } return o; }
  function fumee(x, y, col) { return '<path class="fu" d="M' + f1(x) + ' ' + f1(y) + 'c-4 -6 4 -10 0 -16c-3 -5 3 -9 1 -14" stroke="' + col + '" stroke-width="3" stroke-linecap="round" fill="none" opacity=".45"/>'; }
  function arbreRond(R, x, y, r, col) { var o = '<path d="M' + f1(x - .9) + ' ' + f1(y) + 'l.5 -' + f1(r * 1.1) + 'h.8l.5 ' + f1(r * 1.1) + 'z"/>', i; for (i = 0; i < 5; i++) o += '<circle cx="' + f1(x + R.u(-r * .55, r * .55)) + '" cy="' + f1(y - r * 1.25 + R.u(-r * .3, r * .3)) + '" r="' + f1(r * R.u(.45, .62)) + '"/>'; return '<g fill="' + col + '">' + o + '</g>'; }

  // ---------- plaine : collines à la toscane, champs de blé et de lavande qui ondulent, allée de cyprès, ferme sur la crête, montgolfière ----------
  // (couleurs discrètes, du même poids que la montagne et la ville : les prévisions au-dessus restent ce qu'on regarde)
  function panoPlaine(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var sky = rgb(P.sky[2]), R = rng('toscane'), big = w > W, nuit = lum === 'nuit', aube = lum === 'aube', MT = big ? 60 : 0, sc = big ? 1 : .7;
    // mêmes plans et mêmes valeurs que la montagne : lointain clair et bleuté, plans de plus en plus sombres vers l'avant (pas de voile gris) ;
    // les champs gardent les teintes du plan, en rangs plus clairs et plus sombres, avec juste une pointe de lavande et de blé
    var K = (nuit ? .1 : aube ? .16 : .2) * (COUVERTS[kind] || kind === 'brouillard' ? .7 : 1);
    var loin = mixA(rgb(C.far), sky, .45), colline = C.far, mid2 = mixA(rgb(C.far), rgb(C.mid), .5);
    var vert = mix(mid2, '#5F8C6A', K * .8), vert2 = mix(C.front, '#3F6650', K * .6);
    var clair = function (c, t) { return mixA(rgb(c), [255, 255, 255], t); };
    var lav = mix(clair(mid2, nuit ? .04 : .1), '#8F7CC4', K * 1.3), lav2 = mix(mid2, '#7A68B4', K), ble = mix(clair(mid2, nuit ? .05 : .14), '#D9B868', K * 1.5), ble2 = mix(mid2, '#C49F52', K * 1.1);
    var sombre = mixA(rgb(C.front), [6, 12, 24], .3);
    function m(hex, t) { return mix(C.far, hex, t); }
    var s = '<svg width="' + w + '" height="' + (hp + MT) + '" viewBox="0 0 ' + w + ' ' + (hp + MT) + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + (hp + MT) + 'px;display:block;overflow:hidden"><g transform="translate(0,' + MT + ')">';
    function col(base, bosses) { return function (x) { var y = base; bosses.forEach(function (b) { var d = (x - b[0] * w) / (b[2] * w); y -= b[1] * hp * Math.exp(-d * d); }); return y; }; }
    function rempli(f, c, x0, x1) { x0 = x0 == null ? -10 : x0; x1 = x1 == null ? w + 10 : x1; var d = 'M' + f1(x0) + ' ' + hp, x; for (x = x0; x <= x1; x += 6) d += 'L' + f1(x) + ' ' + f1(f(x)); return '<path d="' + d + 'L' + f1(x1) + ' ' + hp + 'Z" fill="' + c + '"/>'; }
    // montgolfière et oiseaux dans le ciel (de jour et à l'aube)
    if (!nuit && big) { var bx = w * (big ? .4 : .62), by = -MT + (big ? 18 : 8), br = 9 * sc + 3;
      s += '<g class="mg" fill="' + m(aube ? '#E79A6E' : '#E58A5A', .5) + '"><path d="M' + f1(bx) + ' ' + f1(by + br * 2.3) + 'c' + f1(-br * 1.25) + ' ' + f1(-br * .9) + ' ' + f1(-br * 1.15) + ' ' + f1(-br * 2.4) + ' 0 ' + f1(-br * 2.4) + 'c' + f1(br * 1.15) + ' 0 ' + f1(br * 1.25) + ' ' + f1(br * 1.5) + ' 0 ' + f1(br * 2.4) + 'z"/><path d="M' + f1(bx) + ' ' + f1(by + br * 2.3) + 'c' + f1(-br * .4) + ' ' + f1(-br * .9) + ' ' + f1(-br * .4) + ' ' + f1(-br * 2.4) + ' 0 ' + f1(-br * 2.4) + 'c' + f1(br * .4) + ' 0 ' + f1(br * .4) + ' ' + f1(br * 1.5) + ' 0 ' + f1(br * 2.4) + 'z" fill="' + m('#F6D27A', .45) + '"/><rect x="' + f1(bx - br * .22) + '" y="' + f1(by + br * 2.55) + '" width="' + f1(br * .44) + '" height="' + f1(br * .32) + '" fill="' + sombre + '"/></g>'; }
    if (big) s += oiseaux(R, w, -MT * .4 + hp * .06, 5, mixA(rgb(C.front), sky, .2));
    // collines du fond, très douces
    var am = big ? 1 : .7, H1 = col(hp * .58, [[.1, .2 * am, .18], [.38, .14 * am, .2], [.7, .24 * am, .2], [1, .16 * am, .18]]), H2 = col(hp * .68, [[.22, .26 * am, .16], [.55, .2 * am, .2], [.9, .22 * am, .16]]);
    s += rempli(H1, loin) + rempli(H2, colline);
    // la colline des champs : bandes de blé et de lavande qui suivent la pente
    var H3 = col(hp * .82, [[.38, .4 * am, .2], [.75, .16 * am, .22]]), i;
    s += rempli(H3, vert);
    // deux parcelles aux bords arrondis (pas de coupe nette) : rangs de lavande à gauche, blé doré à droite
    function parcelle(x0, x1, id, cols, pas) {
      var d = 'M' + f1(x0) + ' ' + f1(H3(x0) + 6), x;
      for (x = x0; x <= x1; x += 6) d += 'L' + f1(x) + ' ' + f1(H3(x) + 2);
      d += 'C' + f1(x1 + 10) + ' ' + f1(H3(x1) + 10) + ' ' + f1(x1 + 30) + ' ' + f1(hp * .92) + ' ' + f1(x1 + 18) + ' ' + f1(hp + 2) + 'L' + f1(x0 - 26) + ' ' + f1(hp + 2) + 'C' + f1(x0 - 34) + ' ' + f1(hp * .92) + ' ' + f1(x0 - 12) + ' ' + f1(H3(x0) + 14) + ' ' + f1(x0) + ' ' + f1(H3(x0) + 6) + 'Z';
      var o = '<clipPath id="' + gid + id + '"><path d="' + d + '"/></clipPath><path d="' + d + '" fill="' + cols[0] + '"/><g clip-path="url(#' + gid + id + ')">';
      for (var j = 0; j < 14; j++) { var off = 3 + j * pas * (1 + j * .12); o += '<path d="M-10 ' + hp + 'L-10 ' + f1(H3(-10) + off) + (function () { var t = ''; for (var xx = -10; xx <= w + 10; xx += 8) t += 'L' + xx + ' ' + f1(H3(xx) + off); return t; })() + 'L' + (w + 10) + ' ' + hp + 'Z" fill="' + cols[1 + (j % 2)] + '"/>'; }
      return o + '</g>';
    }
    s += parcelle(w * (big ? .2 : .04), w * (big ? .36 : .44), 'l', [vert2, lav, lav2], big ? 3.4 : 3.2);
    s += parcelle(w * (big ? .44 : .56), w * (big ? .66 : .9), 'b', [vert2, ble, ble2], big ? 3.8 : 3.6);
    // allée de cyprès qui monte vers la ferme, ferme sur la crête
    var fx = w * (big ? .38 : .38), fy = H3(fx) + 1, k = sc;
    var cy_ = '';
    for (i = 0; i < (big ? 7 : 4); i++) { var t = i / (big ? 6 : 3), x = fx + (1 - t) * w * (big ? .09 : .16) * -1 + t * 0 - 18 * k, y = H3(x) + (1 - t) * 12 * k; cy_ += cypres(R, x, y + 2, (.55 + t * .2) * k, sombre); }
    s += cy_;
    s += '<g fill="' + mix(sombre, mixA(rgb(ble), [20, 14, 10], .45), .45) + '"><path d="M' + f1(fx - 12 * k) + ' ' + f1(fy) + 'v' + f1(-9 * k) + 'l' + f1(12 * k) + ' ' + f1(-5 * k) + 'l' + f1(12 * k) + ' ' + f1(5 * k) + 'v' + f1(9 * k) + 'z"/><path d="M' + f1(fx + 8 * k) + ' ' + f1(fy) + 'v' + f1(-17 * k) + 'l' + f1(4 * k) + ' ' + f1(-3 * k) + 'l' + f1(4 * k) + ' ' + f1(3 * k) + 'v' + f1(17 * k) + 'z"/></g>';
    s += fumee(fx - 6 * k, fy - 14 * k, nuit ? '#9FB2D8' : '#FFFFFF');
    if (nuit || aube) s += '<rect class="fe0" x="' + f1(fx - 4 * k) + '" y="' + f1(fy - 6 * k) + '" width="' + f1(2.6 * k) + '" height="' + f1(2.6 * k) + '" fill="#FFD98A"/><rect class="fe1" x="' + f1(fx + 10.5 * k) + '" y="' + f1(fy - 12 * k) + '" width="' + f1(2 * k) + '" height="' + f1(2.6 * k) + '" fill="#FFD98A"/>';
    // premier plan : la prairie et un grand arbre seul
    var H4 = col(hp * 1.02, [[.15, .16, .16], [.85, .2, .14]]);
    s += rempli(H4, vert2);
    var ax = w * (big ? .86 : .88);
    s += arbreRond(R, ax, H4(ax) + 2, (big ? 18 : 12), sombre);
    if (big) s += cypres(R, w * .12, H4(w * .12) + 2, 1, sombre) + cypres(R, w * .14, H4(w * .14) + 2, .8, sombre);
    return s + '</g></svg>';
  }

  // ---------- ville : toits de zinc au crépuscule, cheminées et leurs pots, antennes, un chat sur un toit, fenêtres dorées ----------
  function panoVille(kind, lum0, w, hp, gid) {
    var lum = cielLum(kind, lum0), P = palette(kind, lum), a = Math.min(.92, voile(kind, lum) * 1.1);
    var tc = lum === 'aube' ? [40, 22, 52] : [10, 22, 46], C = {};
    ['far', 'mid', 'front', 'snow', 'mist'].forEach(function (x) { C[x] = mixA(rgb(P[x]), tc, a); });
    var sky = rgb(P.sky[2]), R = rng('toits'), big = w > W, nuit = lum === 'nuit', aube = lum === 'aube', MT = big ? 50 : 0, sc = big ? 1 : .75;
    var plans = [mixA(rgb(C.far), sky, .4), mixA(rgb(C.mid), sky, .12), mixA(rgb(C.front), [8, 14, 30], .08)];
    var s = '<svg width="' + w + '" height="' + (hp + MT) + '" viewBox="0 0 ' + w + ' ' + (hp + MT) + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;width:100%;height:' + (hp + MT) + 'px;display:block;overflow:hidden"><g transform="translate(0,' + MT + ')">';
    s += oiseaux(R, w, -MT * .3 + hp * .05, big ? 6 : 3, mixA(rgb(C.front), sky, .25));
    var fen = '', fum = '', chat = null, lit = nuit ? .22 : aube ? .12 : 0;
    function rang(j, base, hmin, hmax, wmin, wmax) {
      var c = plans[j], zinc = mixA(rgb(c), [150, 170, 200], j === 0 ? .05 : .12), o = '', x = -10;
      while (x < w + 10) { var bw = R.u(wmin, wmax) * sc, bh = R.u(hmin, hmax), y = base - bh, mh = Math.min(bh * .35, 14 * sc), pente = Math.min(bw * .14, 6 * sc);
        o += '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(bw + .5) + '" height="' + f1(base - y + 2) + '" fill="' + c + '"/>';
        o += '<path d="M' + f1(x) + ' ' + f1(y) + 'L' + f1(x + pente) + ' ' + f1(y - mh) + 'H' + f1(x + bw - pente) + 'L' + f1(x + bw) + ' ' + f1(y) + 'Z" fill="' + (j ? zinc : c) + '"/>';
        if (j) { for (var lx = x + 7 * sc; lx < x + bw - 9 * sc; lx += 12 * sc) o += '<path d="M' + f1(lx) + ' ' + f1(y - mh * .15) + 'v' + f1(-mh * .5) + 'q' + f1(2.5 * sc) + ' ' + f1(-3 * sc) + ' ' + f1(5 * sc) + ' 0v' + f1(mh * .5) + 'z" fill="' + c + '"/>';
          if (R.u(0, 1) < .7) { var sx = x + bw * R.u(.15, .7), sw = R.u(7, 12) * sc; o += '<rect x="' + f1(sx) + '" y="' + f1(y - mh - 9 * sc) + '" width="' + f1(sw) + '" height="' + f1(10 * sc) + '" fill="' + c + '"/>';
            for (var q = 0; q < 3; q++) o += '<rect x="' + f1(sx + .8 + q * sw / 3) + '" y="' + f1(y - mh - 13 * sc) + '" width="' + f1(sw / 3 - 1.4) + '" height="' + f1(4.5 * sc) + '" fill="' + c + '"/>';
            if (j === 1 && R.u(0, 1) < .4) fum += fumee(sx + sw / 2, y - mh - 14 * sc, nuit ? '#9FB2D8' : '#FFFFFF'); }
          if (R.u(0, 1) < .15) { var ax = x + bw * R.u(.3, .8); o += '<path d="M' + f1(ax) + ' ' + f1(y - mh) + 'v' + f1(-12 * sc) + 'M' + f1(ax - 5 * sc) + ' ' + f1(y - mh - 9 * sc) + 'h' + f1(10 * sc) + 'M' + f1(ax - 3 * sc) + ' ' + f1(y - mh - 12 * sc) + 'h' + f1(6 * sc) + '" stroke="' + c + '" stroke-width="1"/>'; }
          if (j === 2 && !chat && x > w * .55) chat = [x + bw * .5, y - mh]; }
        if (j && lit) for (var fy = y + 5 * sc; fy < base - 4; fy += 8 * sc) for (var fx = x + 4 * sc; fx < x + bw - 5 * sc; fx += 8 * sc) if (R.u(0, 1) < lit) fen += '<rect class="fe' + ((fx | 0) % 2) + '" x="' + f1(fx) + '" y="' + f1(fy) + '" width="' + f1(2.6 * sc) + '" height="' + f1(3.8 * sc) + '" rx=".5" fill="#FFD98A"/>';
        x += bw; }
      return o;
    }
    s += rang(0, hp * .62, hp * .1, hp * .26, 24, 46);
    // un clocher et un dôme, légers, au loin
    var kx = w * (big ? .7 : .72), c0 = plans[0];
    s += '<g fill="' + c0 + '"><rect x="' + f1(kx - 6) + '" y="' + f1(hp * .3) + '" width="12" height="' + f1(hp * .32) + '"/><path d="M' + f1(kx - 7) + ' ' + f1(hp * .31) + 'l7 -' + f1(hp * .2) + 'l7 ' + f1(hp * .2) + 'z"/></g>';
    var dx = w * (big ? .3 : .26);
    s += '<g fill="' + c0 + '"><path d="M' + f1(dx - 18) + ' ' + f1(hp * .48) + 'a18 17 0 0 1 36 0z"/><rect x="' + f1(dx - 2) + '" y="' + f1(hp * .48 - 24) + '" width="4" height="8"/><rect x="' + f1(dx - 21) + '" y="' + f1(hp * .48) + '" width="42" height="' + f1(hp * .16) + '"/></g>';
    s += rang(1, hp * .82, hp * .14, hp * .3, 34, 58);
    s += rang(2, hp * 1.04, hp * .14, hp * .26, 40, 70);
    // le chat, assis sur le toit, la queue enroulée
    if (chat) { var cx = chat[0], cy = chat[1], k = 1.1 * sc, cc = plans[2];
      s += '<path d="M' + f1(cx) + ' ' + f1(cy) + 'c0 -' + f1(5 * k) + ' ' + f1(1 * k) + ' -' + f1(9 * k) + ' ' + f1(3 * k) + ' -' + f1(11 * k) + 'l' + f1(-.6 * k) + ' -' + f1(3 * k) + 'l' + f1(2 * k) + ' ' + f1(1.6 * k) + 'l' + f1(2 * k) + ' -' + f1(1.6 * k) + 'l' + f1(-.4 * k) + ' ' + f1(3 * k) + 'c' + f1(2 * k) + ' ' + f1(2 * k) + ' ' + f1(3 * k) + ' ' + f1(6 * k) + ' ' + f1(2 * k) + ' ' + f1(11 * k) + 'z" fill="' + cc + '"/><path d="M' + f1(cx + 7 * k) + ' ' + f1(cy - 1) + 'c' + f1(5 * k) + ' 0 ' + f1(6 * k) + ' -' + f1(4 * k) + ' ' + f1(3 * k) + ' -' + f1(6 * k) + '" stroke="' + cc + '" stroke-width="' + f1(1.6 * k) + '" fill="none" stroke-linecap="round"/>'; }
    return s + fum + fen + '</g></svg>';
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
    // la nuit (26/12, Raph) : la lune était entièrement cachée derrière le nuage ; plus grande, en haut à gauche, et nuage un peu réduit devant elle
    if (astre === 'lune') return svg24(52, '<path transform="translate(-.6 -2.2) scale(.64)" d="M19 14.8A7.6 7.6 0 0 1 9.2 5a7.6 7.6 0 1 0 9.8 9.8z" fill="#F4ECD3"/><g transform="translate(2.8 3.2) scale(.86)">' + NUAGE + '</g>' + (extra || ''));
    var sol = astre === 'soleil' ? '<circle cx="8" cy="8" r="3.6" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.5" stroke-linecap="round"><path d="M8 1.8v1.5M1.8 8h1.5M3.6 3.6l1 1M12.4 3.6l-1 1"/></g>' : '';
    return svg24(52, sol + NUAGE + (extra || ''));
  }
  // grésil (31/12, Raph) : le nuage du haut montrait de la pluie à côté de « Grésil » ; grains seuls, ou une goutte et des grains (« grésil possible »)
  function grain(ps) { return '<g fill="#fff">' + ps.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="1.25"/>'; }).join('') + '</g>'; }
  function picto(kind, lum, ic) {
    if (kind === 'pluie' && ic === 'gresil') return svg24(50, NUAGE + grain([[7.8, 18], [12.2, 18], [16.6, 18], [10, 21.4], [14.4, 21.4]]));
    if (ic === 'gresiln' && (kind === 'pluie' || kind === 'mele' || kind === 'neige')) return svg24(50, NUAGE + floc([7.4]) + grain([[12.6, 18], [17.2, 18], [14.9, 21.4]]));
    if (kind === 'pluie' && ic === 'gresilp') return svg24(50, NUAGE + '<path d="M8.4 17.6l-1.2 3" stroke="#9CC8FF" stroke-width="1.9" stroke-linecap="round"/>' + grain([[12.4, 18], [17, 18], [14.7, 21.4]]));
    kind = okKind(kind); lum = okLum(lum);
    var astre = lum === 'nuit' ? 'lune' : 'soleil';
    switch (kind) {
      case 'soleil':
        if (lum === 'nuit') return svg24(44, '<path d="M19 14.8A7.6 7.6 0 0 1 9.2 5a7.6 7.6 0 1 0 9.8 9.8z" fill="#F4ECD3"/>');
        if (lum === 'aube') return svg24(48, '<path d="M5.5 16a6.5 6.5 0 0 1 13 0z" fill="' + AM + '"/><path d="M2.5 19h19M12 4v3.5M5 8.5l1.7 1.7M19 8.5l-1.7 1.7" stroke="' + AM + '" stroke-width="1.7" stroke-linecap="round"/>');
        return svg24(50, '<circle cx="12" cy="12" r="4.4" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.8v2.2M12 19v2.2M2.8 12h2.2M19 12h2.2M5.5 5.5l1.5 1.5M17 17l1.5 1.5M5.5 18.5L7 17M17 7l1.5-1.5"/></g>');
      case 'passages': // soleil (ou lune) bien visible, petit nuage devant
        return svg24(52, (lum === 'nuit' ? '<path d="M15.6 12.4A6.4 6.4 0 0 1 7.6 4.4a6.4 6.4 0 1 0 8 8z" fill="#F4ECD3"/>' : '<circle cx="10" cy="9.6" r="4.2" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.6" stroke-linecap="round"><path d="M10 2.4v1.7M10 15.1v1.7M2.8 9.6h1.7M15.5 9.6h1.7M4.9 4.5l1.2 1.2M13.9 4.5l-1.2 1.2M4.9 14.7l1.2-1.2"/></g>') + '<path transform="translate(10.2 9.8) scale(.62)" d="M6.6 15.2a4 4 0 0 1-.3-8 5.4 5.4 0 0 1 10.2 1.4 3.3 3.3 0 0 1 .6 6.6z" fill="#F4F7FB"/>');
      case 'eclaircies': return nb('', astre);
      case 'tres': return svg24(52, (lum === 'nuit' ? '<path transform="translate(-1 -2.6) scale(.56)" d="M19 14.8A7.6 7.6 0 0 1 9.2 5a7.6 7.6 0 1 0 9.8 9.8z" fill="#F4ECD3"/>' : '<circle cx="6.6" cy="6" r="3.2" fill="' + AM + '"/>') +   // deux nuages, l'astre dépasse à peine
        '<path transform="translate(1.4 1)" d="M9 11.5a3.4 3.4 0 0 1 .2-6.8 4.6 4.6 0 0 1 8.6 1.2 2.8 2.8 0 0 1 .5 5.6z" fill="#C9D2DE"/><path transform="translate(1 1.4)" d="M5.6 18.2a4 4 0 0 1-.3-8 5.4 5.4 0 0 1 10.2 1.4 3.3 3.3 0 0 1 .6 6.6z" fill="#F4F7FB"/>');
      case 'voile': return svg24(52, (lum === 'nuit' ? '<path transform="translate(1.6 -2)" d="M19 14.8A7.6 7.6 0 0 1 9.2 5a7.6 7.6 0 1 0 9.8 9.8z" fill="#F4ECD3" opacity=".9"/>' : '<circle cx="12" cy="9.5" r="5" fill="' + AM + '"/><g stroke="' + AM + '" stroke-width="1.7" stroke-linecap="round"><path d="M12 1.2v1.6M3.6 9.5H5M19 9.5h1.4M6 3.5l1.1 1.1M18 3.5l-1.1 1.1"/></g>') +   // l'astre derrière trois voiles
        '<g stroke="#F4F7FB" stroke-width="1.9" stroke-linecap="round"><path d="M4 13h16M6.5 16.6h13M4.5 20.2h11"/></g>');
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

  // ---------- traîneau du père Noël (23 au 25 décembre, demande de Raph) : traverse lentement le ciel, au-dessus du décor ----------
  // Dessiné vers la droite ; quatre rennes (le premier a le nez rouge), chacun galope avec un petit décalage. La nuit, tout est un peu assombri et
  // les lumières ressortent. Rien ne bouge si l'appareil demande moins d'animations : le traîneau n'est alors pas affiché.
  function renne(x, y, i, nez) {
    var c = i % 2 ? '#8A5A35' : '#9A6840', f = i % 2 ? '#6E4527' : '#7C5030';
    function pate(px, py, a, cl) { return '<g class="tn-p ' + cl + '" style="transform-origin:' + px + 'px ' + py + 'px"><path d="M' + px + ' ' + py + 'l' + a + ' 6.5l' + (a < 0 ? -2.6 : 1.6) + ' 5.5" fill="none" stroke="' + f + '" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>'; }
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="tn-r" style="animation-delay:-' + (i * .37).toFixed(2) + 's">' +
      pate(11, 25, -4, 'a') + pate(26, 25, 4, 'b') +
      '<path d="M7.5 19.5c-2.4-.6-3.6-2.6-3.2-4.4 1.8.2 3.6 1.3 4.6 3z" fill="#F3E6D3"/>' +
      '<path d="M7 21.5c0-4 3.6-5.6 8.4-5.4 4.4.2 7.4.2 10-1.6 2.2-1.6 3.4-4.4 4.8-6.6l5 3.4c-1.6 3.6-3 7-4.6 10-1.7 3.3-4.6 5.3-9 5.3h-7c-4.6 0-7.6-1.6-7.6-5.1z" fill="' + c + '"/>' +
      '<path d="M28.4 8.6c1-2.6 3.6-3.8 6.2-3 2.4.7 4.6 2.6 6.4 4.4 1 1.1.6 2.8-.9 3.1-2.3.5-5 .7-7.2.3-2.8-.5-5.2-2.5-4.5-4.8z" fill="' + c + '"/>' +
      '<path d="M29.6 7.6c-2.6-.6-4.4-2-5-3.8 2.4-.4 4.8.6 6.2 2.4z" fill="' + f + '"/>' +
      '<path d="M31.4 5.8c-1.2-3-1.4-5.8-.4-8.8M30.7 1.6c-1.8-.6-3.2-1.8-3.9-3.5M33.4 5.4c.4-2.8 1.7-5 4-6.6M34.6 2.2c.1-1.8-.2-3.2-1-4.6" fill="none" stroke="#E3C9A0" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="34.6" cy="8.7" r=".95" fill="#24160C"/>' +
      (nez ? '<circle class="tn-l" cx="41" cy="10.8" r="4.6" fill="#FF5A4A" opacity=".35"/><circle cx="41" cy="10.8" r="2" fill="#F2362B"/>' : '<circle cx="40.6" cy="10.9" r="1.4" fill="#2B1A10"/>') +
      '<path d="M26.2 13.6c1.6 1.7 3.6 3 6 3.7" fill="none" stroke="#D8332B" stroke-width="2.2" stroke-linecap="round"/><circle cx="29.6" cy="17.4" r="1.5" fill="#FFCB45"/>' +
      '<path d="M17.4 16.2c-.8 3.4-.7 7 .2 10.3" fill="none" stroke="#D8332B" stroke-width="1.8"/>' +
      pate(12.5, 25.4, 3, 'b') + pate(24.5, 25.4, -3, 'a') + '</g></g>';
  }
  function traineau(lum) {
    injecte();
    var nuit = okLum(lum) === 'nuit', x0 = 92, pas = 47, i, r = '', et = '';
    for (i = 0; i < 4; i++) r += renne(x0 + i * pas, 20 - i * 3.2, i, i === 3);
    // rênes, du père Noël au premier renne
    var re = '<path d="M56 27C72 34 84 36 ' + (x0 + 17) + ' 38S190 34 ' + (x0 + 3 * pas + 28) + ' 26" fill="none" stroke="' + (nuit ? '#C9A678' : '#5B3A1E') + '" stroke-width="1.1" opacity=".85"/>';
    // poussière d'étoiles derrière le traîneau
    [[-6, 44, 1.5], [-15, 38, 1.1], [-22, 47, 1.6], [-33, 41, 1.1], [-42, 49, 1.3], [-54, 44, .9], [-66, 50, 1]].forEach(function (q, j) { et += '<circle class="' + (j % 2 ? 'sc' : 'sc2') + '" cx="' + q[0] + '" cy="' + q[1] + '" r="' + q[2] + '" fill="#FFE39A"/>'; });
    var tr = '<g class="tn-t">' +
      // sac de cadeaux
      '<path d="M7 33C3 22 6 12 15 9.6 13.600 7.600 14.600 6 16.400 6.200c1.600-1.300 3.400-1.200 4.200.3 1.800.2 2.300 1.900.9 3.300C31 13.200 33 24 29 34z" fill="#7A4B26"/><path d="M14.200 9.900c2.600 1.100 5 1.100 7.600 0" fill="none" stroke="#FFCB45" stroke-width="1.7" stroke-linecap="round"/>' +
      '<rect x="4.500" y="14.500" width="8.500" height="8.500" rx="1" transform="rotate(-14 8.700 18.700)" fill="#2E9B62"/><path d="M8.700 14.500v8.600M4.400 18.800h8.600" transform="rotate(-14 8.700 18.700)" stroke="#FFE39A" stroke-width="1.500"/>' +
      // père Noël : manteau, bras, barbe, visage, bonnet
      '<path d="M31 37c-1.600-9 1.200-16.500 9.300-17.300 8-.5 11.600 7 11.200 17.300z" fill="#D8332B"/><path d="M42.600 25.500c3.600 2.600 7.700 3.400 12 2.400" fill="none" stroke="#C02A23" stroke-width="5" stroke-linecap="round"/><path d="M52.600 28.200l1.900-.4" stroke="#fff" stroke-width="5.200" stroke-linecap="butt"/><circle cx="56.800" cy="27.200" r="2.500" fill="#2B3A55"/>' +
      '<circle cx="42.600" cy="13.700" r="5.600" fill="#F6CDA9"/><path d="M36.600 14.500c.6 1.500 2.700 1.700 4.600 1 2.300-.8 4.600-.9 7.300.2.500 5.700-2.300 9.900-6.300 9.900-4.300 0-6.600-5.200-5.600-11.100z" fill="#fff"/><circle cx="48.200" cy="14.200" r="1.400" fill="#EFA98A"/><circle cx="45.200" cy="12.700" r=".8" fill="#2B1A10"/>' +
      '<path d="M36.300 11C35.700 4.600 39.300.6 44 2.400c3 1.100 4.400 4.100 4.500 7.300z" fill="#D8332B"/><path d="M38.800 3.700C35.200 1.900 31.200 2.700 28.800 6.200l1.800 1.500c2.300-1.600 4.800-1.600 7.200-.1z" fill="#C02A23"/><circle cx="29.200" cy="7.300" r="2.400" fill="#fff"/><path d="M36.200 11.200c3.900-1.700 8.100-2.100 12.500-1.300" stroke="#fff" stroke-width="3.300" stroke-linecap="round" fill="none"/>' +
      // traîneau
      '<path d="M1.500 27.500c-3-1.200-3.300-5.300-.2-6.300 2.500-.8 4.600 1.200 4 3.600 1.700 5.200 6 7.600 13 7.600h27c7.600 0 11.700-2.900 14.200-8.200 1-2.200 4.200-2.400 5.400-.3 1 1.900-.2 4-2.300 4.100-.7 10.500-6.200 17.500-16.600 17.500H19C8.500 45.500 2.800 38.600 1.500 27.500z" fill="#B3221C"/><path d="M4.600 31.500c3 3.500 7.600 4.900 13.700 4.900h27c6.600 0 11.300-1.700 14.500-5.400" fill="none" stroke="#FFCB45" stroke-width="1.700" stroke-linecap="round"/>' +
      '<path d="M16 45.500v6M46 45.500v6" stroke="#E9B23C" stroke-width="2.200"/><path d="M4 51.500h54c7 0 10.500-3.400 10.500-8" fill="none" stroke="#E9B23C" stroke-width="2.500" stroke-linecap="round"/></g>';
    var W0 = 370, H0 = 74;
    return '<div class="tn" aria-hidden="true"><div class="tn-v"><svg viewBox="-72 -8 ' + W0 + ' ' + H0 + '" style="' + (nuit ? 'filter:brightness(1.12) drop-shadow(0 0 4px rgba(255,226,150,.22))' : '') + '">' + et + re + tr + r + '</svg></div></div>';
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
    o += '.vg1{animation:cv-vg 4s ease-in-out infinite}.vg2{animation:cv-vg 5.5s ease-in-out infinite 1.5s}.vg3{animation:cv-vg 7s ease-in-out infinite 3s}@keyframes cv-vg{0%,100%{opacity:1;transform:translateX(0)}50%{opacity:.25;transform:translateX(6px)}}';pf.push('.vg1','.vg2','.vg3');o += '.ph1{animation:cv-phare 3s ease-in-out infinite}@keyframes cv-phare{0%,100%{opacity:.25}50%{opacity:1}}';pf.push('.ph1');o += '.fe0{animation:cv-fe 9s ease-in-out infinite}.fe1{animation:cv-fe 13s ease-in-out infinite 4s}@keyframes cv-fe{0%,100%{opacity:1}45%{opacity:1}50%{opacity:.2}55%{opacity:1}}';pf.push('.fe0','.fe1');o += '.fu{animation:cv-fu 6s ease-in-out infinite}@keyframes cv-fu{0%{opacity:0;transform:translateY(4px)}30%{opacity:.45}100%{opacity:0;transform:translateY(-8px)}}.oi0{animation:cv-oi 60s linear infinite}.oi1{animation:cv-oi 80s linear infinite -20s}@keyframes cv-oi{from{transform:translateX(-120px)}to{transform:translateX(120px)}}';pf.push('.fu','.oi0','.oi1');o += '.mg{animation:cv-mg 14s ease-in-out infinite alternate}@keyframes cv-mg{from{transform:translate(0,0)}to{transform:translate(30px,-6px)}}';pf.push('.mg');
    o += '.ray0{animation:cv-ray 11s ease-in-out infinite}.ray1{animation:cv-ray 14s ease-in-out infinite 4s}@keyframes cv-ray{0%,100%{opacity:.04}50%{opacity:.2}}';
    o += '.lu2{animation:cv-lueur 9s ease-in-out infinite}@keyframes cv-lueur{0%,100%{opacity:.35}50%{opacity:.6}}';
    o += '.averse{opacity:0;animation:cv-averse 20s ease-in-out infinite 1s}@keyframes cv-averse{0%{opacity:0}8%,34%{opacity:1}44%,100%{opacity:0}}';
    o += '.et{opacity:0;animation:cv-filante 13s ease-out infinite 3s}@keyframes cv-filante{0%,92%{opacity:0;transform:translate(0,0)}93.5%{opacity:.95}98%{opacity:0;transform:translate(var(--tx,70px),var(--ty,21px))}100%{opacity:0}}';
    o += '.sc{animation:cv-scint 3.2s ease-in-out infinite}.sc2{animation:cv-scint 4.4s ease-in-out infinite 1.3s}@keyframes cv-scint{0%,100%{opacity:.9}50%{opacity:.25}}';
    o += '.ec,.ec2{opacity:0;animation:cv-eclair 7s infinite}@keyframes cv-eclair{0%,88%,100%{opacity:0}89%{opacity:.5}90%{opacity:.08}91.5%{opacity:.38}93%{opacity:0}}';
    o += '.nn{animation:cv-nn 240s linear infinite;will-change:transform}@keyframes cv-nn{from{transform:translateX(calc(-1*var(--nl)))}to{transform:translateX(0)}}'; nu.push('.nn');
    o += '.bm1{animation:cv-brume1 70s linear infinite}.bm2{animation:cv-brume2 48s linear infinite}';
    o += '@keyframes cv-brume1{from{background-position:0 100%}to{background-position:780px 100%}}@keyframes cv-brume2{from{background-position:0 100%}to{background-position:620px 100%}}';
    // traîneau : une traversée de 40 s, puis 15 s de ciel vide ; il ondule et monte un peu en avançant
    o += '.tn{position:absolute;left:0;top:0;bottom:0;width:100%;overflow:hidden;z-index:-1;pointer-events:none}.tn-v{position:absolute;left:0;bottom:38px;width:232px;transform:translateX(-240px);animation:tn-v 55s linear infinite 1.5s;will-change:transform}.tn-v svg{display:block;width:100%;overflow:visible;animation:tn-o 7s ease-in-out infinite alternate}';
    o += '@keyframes tn-v{0%{transform:translateX(-240px)}73%,100%{transform:translateX(calc(100vw + 40px))}}@keyframes tn-o{from{transform:translateY(5px) rotate(-3.5deg)}to{transform:translateY(-7px) rotate(.5deg)}}';
    o += '.tn-r{animation:tn-r 1.5s ease-in-out infinite alternate}@keyframes tn-r{from{transform:translateY(1.4px)}to{transform:translateY(-1.6px)}}.tn-t{animation:tn-r 2.6s ease-in-out infinite alternate}';
    o += '.tn-p{animation:tn-a .75s ease-in-out infinite alternate}.tn-p.b{animation-name:tn-b}@keyframes tn-a{from{transform:rotate(-16deg)}to{transform:rotate(20deg)}}@keyframes tn-b{from{transform:rotate(20deg)}to{transform:rotate(-16deg)}}.tn-l{animation:cv-scint 1.6s ease-in-out infinite}';
    o += '.vd-ciel .tn-v{width:300px;bottom:52px;transform:translateX(-310px);animation-name:tn-w;animation-duration:75s}@keyframes tn-w{0%{transform:translateX(-310px)}80%,100%{transform:translateX(calc(100vw + 40px))}}';
    o += 'html:not(.anim-ok) .tn *{animation-play-state:paused!important}@media (prefers-reduced-motion:reduce){.tn{display:none}}';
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
    var CI = function (ww) { return beauOn(kind) ? cielBeau(kind, lum, ww, h, gid, opt && opt.t) : ciel(kind, lum, ww, h, gid); };
    if (w === W) return CI(W) + (function (d) { return d === 'mer' ? panoMerM(kind, lum, W, 96, gid + 'm') : d === 'plaine' ? panoPlaine(kind, lum, W, 92, gid + 'm') : d === 'ville' ? panoVille(kind, lum, W, 92, gid + 'm') : panorama(kind, lum, W, PMH, gid + 'm', 1000, 590); })((opt && opt.decor) || new URLSearchParams(location.search).get('decor')) + brume(kind, lum);
    // grand écran : ciel dessiné à la vraie largeur, massifs répétés (le 2ᵉ retourné) sans étirer leurs silhouettes
    var dec = (opt && opt.decor) || new URLSearchParams(location.search).get('decor');
    return CI(w) + (dec === 'mer' ? panoMer(kind, lum, w, 140, gid + 'p') : dec === 'plaine' ? panoPlaine(kind, lum, w, 130, gid + 'p') : dec === 'ville' ? panoVille(kind, lum, w, 130, gid + 'p') : panorama(kind, lum, w, Math.round((opt && opt.hp) || 130), gid + 'p')) + brume(kind, lum);
  }
  function kindOf(icon, cc) {
    switch (icon) {
      case 'soleil': case 'nuit': return 'soleil';
      case 'passages': case 'nuitpassages': return 'passages';
      case 'voile': case 'nuitvoile': return 'voile';
      case 'eclaircies': return 'eclaircies';
      case 'nuitnuages': return 'eclaircies';
      case 'tresnuageux': case 'nuittresnuageux': return 'tres';
      case 'nuages': return 'couvert';
      case 'pluie1': case 'pluie2': case 'pluie3': case 'bruine': case 'verglas': case 'bruinev': case 'gresil': case 'gresilp': return 'pluie';
      case 'averse': case 'nuitpluie': return 'averses';
      case 'neige1': case 'neige': case 'neige3': return 'neige';
      case 'averseneige': case 'nuitneige': return 'averses_neige';
      case 'mele': return 'mele';
      case 'gresiln': return 'neige';   // surtout de la neige : des flocons dans le ciel, pas de gouttes (1/1/2027)
      case 'orage': case 'grele': return 'orage';
      case 'brouillard': case 'brouillardg': return 'brouillard';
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
  window.CIELV = { html: html, traineau: traineau, picto: picto, css: css, kind: kindOf, lum: lumOf, KINDS: KINDS.slice() };
})();
