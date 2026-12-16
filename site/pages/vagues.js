// page de suivi « Vagues et houle » (#vagues), sur le modèle de Cyclones (disposition B) : données de la branche vagues
// (d/vagues/jour.json, spots.json pour les prévisions des spots, fleches_<zone>.json pour le sens de la houle, cartes .webp)
(window.EMB_PAGES = window.EMB_PAGES || {}).vagues = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, useMob, StChiffres, StBloc, StTab, StComp, SvPlein } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const ROUGE = '#C4322B', ORANGE = '#E0700F', INK = '#13224A', MU = '#5B6680';
  const COUL_R = ['#2F6EB4', '#E0533A', '#2E8B57', '#C98A1E', '#8E2C8A', '#3E9BB8', '#5B6680', '#B3172F'];
  const NOTE = { 'calme': ['#DCEBF2', INK, '#8DCDE0'], 'belle houle': ['#BFE3D0', INK, '#3FB27F'], 'mer agitée': ['#F6E3A1', INK, '#F2C14E'], 'grosse mer': ['#F5B38A', INK, '#F08A3C'], 'dangereux': ['#E0533A', '#fff', '#E0533A'] };
  const m1 = v => fr((+v).toFixed(1)), ent = v => Math.round(v).toLocaleString('fr-FR');
  const mm = v => ok(v) ? `${m1(v)}${NB}m` : '—';
  const pt = s => Date.parse(String(s).replace(/T(\d\d)Z$/, 'T$1:00Z'));
  const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const RAD = Math.PI / 180, B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const DIRS = ['du nord', 'du nord-est', 'd’est', 'du sud-est', 'du sud', 'du sud-ouest', 'd’ouest', 'du nord-ouest'], DIRC = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const dirI = d => Math.floor(((d % 360) + 360 + 22.5) / 45) % 8;
  const dkm = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 12742 * Math.asin(Math.sqrt(Math.min(1, x))); };
  // heure du lieu (les spots de La Réunion, du Québec ou de Tahiti sont à leur heure)
  const FMT = {};
  const loc = (ms, tz) => { let f = FMT[tz || 'Europe/Paris']; if (!f) { try { f = new Intl.DateTimeFormat('fr-FR', { timeZone: tz || 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23' }); } catch (e) { f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23' }); } FMT[tz || 'Europe/Paris'] = f; }
    const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value; return { h: +o.hour % 24, j: o.weekday, d: +o.day, m: o.month, k: o.day + o.month }; };
  const court = (t, tz) => { const p = loc(pt(t), tz); return `${p.j.slice(0, 3)}. ${p.h}${NB}h`; };
  const enLoc = tz => tz && tz !== 'Europe/Paris';
  // la houle (venue de loin) domine-t-elle la mer du vent ?
  const houleDom = n => ok(n.houle_h) && n.houle_h >= .3 && (!ok(n.mer_vent_h) || n.houle_h >= n.mer_vent_h);
  // flèche de direction (vers où va la houle), dessinée en SVG
  const Fl = ({ d, s = 16, c = 'currentColor' }) => ok(d) ? html`<svg width=${s} height=${s} viewBox="0 0 24 24" aria-hidden="true" style="flex:none;vertical-align:-3px"><g transform=${`rotate(${(+d + 180) % 360} 12 12)`}><path d="M12 3v17M6 9l6-6 6 6" fill="none" stroke=${c} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>` : null;

  // >>> kit mobile (copie identique dans planete, feux, vagues, sable) : s'appuie sur le kit d'EMB (useW, useLecture, Bulle, sansChevauchement) ; grille ronde, fiches
  const { useLecture, Bulle, sansChevauchement } = E;
  const useW = () => { const r = useRef(null); return [r, E.useW(r)]; };
  const grille = (a, b, nMax = 5) => { const sp = (b - a) || 1; let p = Math.pow(10, Math.floor(Math.log10(sp / nMax))); for (let t = 0; t < 6; t++, p *= 10) for (const m of [1, 2, 2.5, 5]) { const st = m * p, lo = Math.floor(a / st + 1e-9) * st, hi = Math.ceil(b / st - 1e-9) * st, n = Math.round((hi - lo) / st) + 1; if (n <= nMax) return { lo, hi, st, v: Array.from({ length: n }, (_, k) => +(lo + k * st).toFixed(6)) }; } return { lo: a, hi: b, st: sp, v: [a, b] }; };
  const xEti = (it, W, y, f = 12) => sansChevauchement(it.map(e => ({ ...e, y, f })), { gap: 8, W });
  const lecI = (hx, L, R, W, n) => hx == null ? null : Math.max(0, Math.min(n - 1, Math.round((hx - L) / (W - L - R) * (n - 1))));
  function Fiches({ items, max = 8 }) {
    const [tout, setTout] = useState(false), vis = tout ? items : items.slice(0, max);
    return html`<div class="st-fis">${vis.map(f => html`<div class="st-fi"><div class="st-fn p2-fn"><span>${f.nom}${f.ou ? html` <span class="p2-fo">${f.ou}</span>` : ''}</span>${f.droite ? html`<span class="p2-fd">${f.droite}</span>` : ''}</div>${f.vals && html`<div class="st-fv">${f.vals.filter(Boolean).map(([l, v]) => html`<span>${l && html`<i>${l}</i>`}<b>${v}</b></span>`)}</div>`}${f.bas ? html`<p class="p2-fb">${f.bas}</p>` : ''}</div>`)}
      ${items.length > max && html`<button type="button" class="st-lk st-voir st-fvt" aria-expanded=${tout} onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`;
  }
  if (!document.getElementById('p2-kit-css')) { const s = document.createElement('style'); s.id = 'p2-kit-css'; s.textContent = `
.p2-g{position:relative}.p2-g svg{display:block;max-width:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.p2-lg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}.p2-lg span{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;border-radius:999px;padding:3px 10px;font-size:13px;color:#13224A;background:#fff}.p2-lg i{width:12px;height:3px;border-radius:2px;flex:none}.p2-lg b{font-weight:700}
.p2-fn{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.p2-fo{font-weight:400;color:#5B6680;font-size:13px}.p2-fd{flex:none;font-size:14.5px}
.p2-fb{margin:3px 0 0;font-size:13px;line-height:1.4;color:#5B6680}
@media (max-width:899px){.p2-full{margin-left:-10px;margin-right:-10px}}`; document.head.append(s); }
  // <<< kit mobile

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
  // >>> kit grille nette (vagues ; à recopier tel quel dans une autre page, créé une seule fois sur window.EMB_GRILLE) : une grille de valeurs sans perte (codes 0-250 → min..max, 251-255 = pas de donnée),
  // interpolée et coloriée par la carte graphique à la densité de l'écran : dégradé (palette interpolée) ou paliers nets (classes), lissés d'un pixel ;
  // le bord des cases sans donnée est retracé net (mi-chemin entre deux cases). atlas : 3 images par case de l'atlas (rouge, vert, bleu), cases rangées en cols
  const GR = window.EMB_GRILLE || (window.EMB_GRILLE = (() => {
    const FS = `#version 300 es
precision highp float;
uniform sampler2D G, Pl; uniform vec4 R; uniform vec2 C, tuile; uniform float cols, kA, kB, f, vmin, vmax, p0, p1, bord;
out vec4 o;
float code(float k, ivec2 ij){ float tu = floor(k / 3. + .01), ch = k - tu * 3.; ivec2 o0 = ivec2(int(mod(tu, cols)) * int(tuile.x), int(floor(tu / cols + .01)) * int(tuile.y));
  ij = clamp(ij, ivec2(0), ivec2(tuile) - 1); vec4 s = texelFetch(G, o0 + ij, 0); return floor((ch < .5 ? s.r : ch < 1.5 ? s.g : s.b) * 255. + .5); }
vec2 val(float k, vec2 q){ vec2 p = q * tuile - .5, b = floor(p), fr = p - b; ivec2 i0 = ivec2(b); float v = 0., w = 0.;
  for (int j = 0; j < 4; j++){ ivec2 d = ivec2(j % 2, j / 2); float c = code(k, i0 + d), wb = (d.x == 1 ? fr.x : 1. - fr.x) * (d.y == 1 ? fr.y : 1. - fr.y);
    if (c < 250.5) { v += wb * (vmin + c / 250. * (vmax - vmin)); w += wb; } }
  return vec2(w > 0. ? v / w : 0., w); }
vec3 pal(float v){ return texture(Pl, vec2(clamp((v - p0) / (p1 - p0), 0., 1.) * (1023. / 1024.) + .5 / 1024., .5)).rgb; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (px - R.xy) / R.zw;
  if (bord < .5 && (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.)) { o = vec4(0.); return; }
  vec2 a = val(kA, q), b = f > .002 ? val(kB, q) : a;
  float v = a.y <= 0. ? b.x : b.y <= 0. ? a.x : mix(a.x, b.x, f), w = mix(a.y, b.y, f);
  float fw = max(fwidth(w), 1e-4), al = smoothstep(.5 - fw * .7, .5 + fw * .7, w);
  if (al <= 0.) { o = vec4(0.); return; }
  float fv = fwidth(v) * .5; vec3 col = .5 * (pal(v - fv) + pal(v + fv));
  o = vec4(col * al, al);
}`;
    const VS = `#version 300 es
void main(){ vec2 p = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; gl_Position = vec4(p, 0., 1.); }`;
    const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    // palette : [[valeur, '#rrggbb'], …] ; paliers : chaque couleur vaut de sa valeur à la suivante (classes), sinon interpolée (comme np.interp)
    const palette = (P, paliers) => { const a = P[0][0], b = P[P.length - 1][0] + (paliers ? (P[P.length - 1][0] - P[P.length - 2][0]) : 0), d = new Uint8Array(1024 * 4);
      for (let i = 0; i < 1024; i++) { const v = a + (i + .5) / 1024 * (b - a); let j = 0; while (j < P.length - 2 && v >= P[j + 1][0]) j++;
        let c; if (paliers) { const k = v >= P[P.length - 1][0] ? P.length - 1 : j; c = hx(P[k][1]); }
        else { const u = Math.max(0, Math.min(1, (v - P[j][0]) / (P[j + 1][0] - P[j][0]))), c0 = hx(P[j][1]), c1 = hx(P[j + 1][1]); c = c0.map((x, n) => x + (c1[n] - x) * u); }
        d.set([...c.map(Math.round), 255], i * 4); } return { d, a, b }; };
    // remplit(im, meta, n) : les cases sans donnée (codes > 250) à moins de n cases de la mer prennent la moyenne de leurs voisines déjà remplies (n passes) :
    // le champ déborde un peu sous les terres vectorielles nettes, peintes par-dessus, et la mer touche le vrai trait de côte (plus d'escalier ni de bande vide le long des côtes) ;
    // le résultat (canevas) est gardé pour chaque image de l'atlas
    const RMP = new WeakMap();
    const remplit = (im, m, n) => { const k = RMP.get(im); if (k) return k; let c;
      try { c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, c.width, c.height), d = D.data, W = c.width, tw = m.w, th = m.h, cols = m.cols || 1, nt = Math.floor(W / tw) * Math.floor(c.height / th);
        for (let t = 0; t < nt; t++) { const x0 = (t % cols) * tw, y0 = Math.floor(t / cols) * th;
          for (let ch = 0; ch < 3; ch++) { let A = new Float32Array(tw * th); for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) A[j * tw + i] = d[((y0 + j) * W + x0 + i) * 4 + ch];
            for (let p = 0; p < n; p++) { const B = A.slice(); let ch2 = 0;
              for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { const q = j * tw + i; if (A[q] <= 250) continue; let sm = 0, nb = 0;
                for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= tw || jj >= th) continue; const v = A[jj * tw + ii]; if (v <= 250) { sm += v; nb++; } }
                if (nb) { B[q] = Math.min(250, Math.round(sm / nb)); ch2++; } }
              A = B; if (!ch2) break; }
            for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) d[((y0 + j) * W + x0 + i) * 4 + ch] = A[j * tw + i]; } }
        x.putImageData(D, 0, 0); } catch (e) { c = im; }
      RMP.set(im, c); return c; };
    const ok = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } };
    let OK = null;
    // rend(cv, o) : dessine dans le canevas WebGL cv (taille W × H css, densité r) ; o = { im (image de l'atlas), meta { cols, w, h, min, max }, kA, kB, f,
    // pal, paliers, rect [x, y, w, h] (px css : la grille entière, cases de bord comprises), bord (au-delà de la grille : valeurs du bord prolongées) } ; false si impossible
    const rend = (cv, W, H, r, o) => {
      if (OK === null) OK = ok(); if (!OK) return false;
      let s = cv._gr; if (!s) { const g = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); if (!g) return false;
        const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
        const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p);
        if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
        const U = {}; ['G', 'Pl', 'R', 'C', 'tuile', 'cols', 'kA', 'kB', 'f', 'vmin', 'vmax', 'p0', 'p1', 'bord'].forEach(n => U[n] = g.getUniformLocation(p, n));
        s = cv._gr = { g, p, U, tx: new Map(), pl: new Map() }; }
      const g = s.g, U = s.U, w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const tex = (im, d, n) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); const fl = d ? g.LINEAR : g.NEAREST;
        if (d) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, 1, 0, g.RGBA, g.UNSIGNED_BYTE, d); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
        [[g.TEXTURE_MIN_FILTER, fl], [g.TEXTURE_MAG_FILTER, fl], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
      let ta = s.tx.get(o.im); if (!ta) { if (s.tx.size > 3) { s.tx.forEach(t => g.deleteTexture(t)); s.tx.clear(); } ta = tex(o.remplir ? remplit(o.im, o.meta, o.remplir) : o.im); s.tx.set(o.im, ta); }
      const kp = JSON.stringify(o.pal) + !!o.paliers; let tp = s.pl.get(kp); if (!tp) { const P = palette(o.pal, o.paliers); tp = { t: tex(null, P.d, 1024), a: P.a, b: P.b }; s.pl.set(kp, tp); }
      g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(s.p);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, ta); g.uniform1i(U.G, 0); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tp.t); g.uniform1i(U.Pl, 1);
      const R = o.rect, m = o.meta; g.uniform4f(U.R, R[0] * r, R[1] * r, R[2] * r, R[3] * r); g.uniform2f(U.C, w, h); g.uniform2f(U.tuile, m.w, m.h); g.uniform1f(U.cols, m.cols || 1);
      g.uniform1f(U.kA, o.kA || 0); g.uniform1f(U.kB, o.kB == null ? o.kA || 0 : o.kB); g.uniform1f(U.f, o.f || 0); g.uniform1f(U.vmin, m.min); g.uniform1f(U.vmax, m.max);
      g.uniform1f(U.p0, tp.a); g.uniform1f(U.p1, tp.b); g.uniform1f(U.bord, o.bord ? 1 : 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4); return true; };
    return { rend, palette };
  })());
  // <<< kit grille nette
  // la carte des vagues en calques (fluidité de la lecture) : le champ des hauteurs est dessiné par la carte graphique DIRECTEMENT dans une toile de la page
  // (une seule fois par image, sans recopie dans la toile 2D) ; dessous, le bord prolongé et adouci (rendu au quart, flou de 3 px de la toile, fond bleu nuit) ;
  // dessus, la toile 2D (fondu vers la nuit hors des données, terres, flèches de houle). Sans carte graphique : tout dans la toile 2D, comme avant.
  function ToileV({ M, W, H }) { const c = useRef(null), gc = useRef(null), gp = useRef(null), gw = useRef(null); M.cv = c; M.glC = gc; M.glP = gp; M.glW = gw;
    useLE(() => { if (M.dessine) M.dessine(); });
    useEffect(() => () => { if (M.cv === c) M.cv = null; [gc, gp].forEach(x => { const e = x.current, s = e && e._gr; if (s) { try { const l = s.g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (er) { /* rien */ } } }); }, []);
    const st = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`;
    return html`<div ref=${gw} aria-hidden="true" style=${st + ';display:none;overflow:hidden;background:#13294B'}><canvas ref=${gp} style=${st + ';display:none'}></canvas></div><canvas ref=${gc} aria-hidden="true" style=${st + ';display:none'}></canvas><canvas ref=${c} aria-hidden="true" style=${st}></canvas>`; }
  // couleurs de la hauteur des vagues (m), les mêmes que les images du calcul (PAL d'outils/vagues.py)
  const P_VAG = [[0, '#EAF4F7'], [.5, '#C4E4EE'], [1, '#8DCDE0'], [1.5, '#55B2D3'], [2, '#3194C6'], [3, '#2F6EB4'], [4, '#F2C14E'], [5, '#F08A3C'], [6, '#E0533A'], [8, '#B3172F'], [10, '#7A0E3A'], [14, '#3D0626']];

  const CSS = `
.vgh{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}
.vgh-map{position:relative;overflow:hidden;background:#1E2A44}
.vgh-ws{position:absolute;inset:0;overflow:hidden}.vgh-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none;pointer-events:none}.vgh-ws svg{position:absolute;left:0;top:0;display:block;overflow:visible}
.vgh-fade{animation:vghf .35s ease-out both}@keyframes vghf{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){.vgh-fade{animation:none}}
.vgh-gr{position:absolute;left:0;right:0;top:0;height:260px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.vgh-top{position:absolute;z-index:2;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start}.vgh-top>*{pointer-events:auto}
.vgh-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.vgh-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.vgh-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.vgh-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.vgh-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.vgh-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#F6A54C}
.vgh-sw{display:flex;gap:8px;flex-wrap:wrap}.vgh-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.vgh-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.vgh-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.vgh-sw button[aria-pressed=true] em{color:#5B6680}
.vgh-sw .vgh-tm{font-variant-numeric:tabular-nums}.vgh-sw .vgh-pa{width:38px;padding:0;justify-content:center}.vgh-sw button:disabled{color:rgba(255,255,255,.32);cursor:default}
.vgh-d .vgh-top{left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;gap:12px}
.vgh-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.vgh-sb{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;flex-wrap:nowrap;gap:6px 18px;white-space:nowrap;overflow:hidden;align-items:center;padding:8px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px;min-height:52px;box-sizing:border-box}
.vgh-sb input[type=range]{width:min(360px,30vw);accent-color:#F2C14E}.vgh-sb .vgh-tl{color:#fff;font-weight:600;min-width:82px;font-variant-numeric:tabular-nums}
.vgh-play{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;min-width:32px;padding:0 12px;border-radius:999px;border:0;background:#F2C14E;color:#13224A;font:700 13px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.vgh-play:disabled{opacity:.6;cursor:default}
.vgh-lg{display:flex;align-items:center;gap:8px;flex-wrap:nowrap}.vgh-lgr{display:flex}.vgh-lgr span{display:flex;flex-direction:column;align-items:center;gap:2px;width:22px;font-size:10.5px;color:#C8D2E2}.vgh-lgr i{display:block;width:100%;height:7px}
.vgh-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.vgh-ob,.vgh-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.vgh-ob{width:36px;padding:0}.vgh-rp{padding:0 12px 0 10px}.vgh-ens.vgh-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}.vgh-ens.vgh-rp[aria-checked=true]:hover{background:#EEF2F8}.vgh-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.vgh-ob:hover,.vgh-ens:hover{background:rgba(25,40,70,.92)}.vgh-ob[aria-pressed=true]{background:#fff;color:#13224A}
.vgh-ai2{position:absolute;right:0;bottom:calc(100% + 8px);white-space:nowrap}.vgh-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.vgh-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.vgh-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.vgh-ge:active{cursor:grabbing}
.vgh-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:6px;margin:0;cursor:pointer;display:block;-webkit-tap-highlight-color:transparent}.vgh-mk i{display:block;width:11px;height:11px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.45)}.vgh-mk.vgh-on{z-index:2}.vgh-mk.vgh-on i{width:15px;height:15px;box-shadow:0 0 0 5px rgba(255,255,255,.3)}
.vgh-mk span{position:absolute;white-space:nowrap;background:rgba(14,26,51,.84);color:#fff;border-radius:7px;padding:2px 7px;font:600 12.5px Geist,system-ui,sans-serif;pointer-events:none}.vgh-mk span em{font-style:normal;font-weight:400;color:#C8D2E2}
.vgh-mk.vgh-tp i{width:16px;height:16px;background:transparent!important;border:3px solid #FF6B5B;box-shadow:0 0 0 2px rgba(14,26,51,.7)}.vgh-mk.vgh-vi i{width:12px;height:12px;border-radius:2px;transform:rotate(45deg);background:#FFD45A!important;border-color:#0E1A33}
.vgh-m .vgh-top{left:14px;right:14px;top:10px;gap:3px}.vgh-m .vgh-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.vgh-m .vgh-ti h1{font-size:22px;line-height:1.15}.vgh-m .vgh-ti p{margin:0;font-size:12.5px;white-space:nowrap}.vgh-m .vgh-gr{height:120px}
.vgh-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.vgh-un.vgh-unl{white-space:normal}.vgh-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}
.vgh-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.vgh-bas::-webkit-scrollbar{display:none}.vgh-m .vgh-sw{flex-wrap:nowrap}.vgh-m .vgh-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}.vgh-m .vgh-sw .vgh-pa{width:36px;padding:0}
.vgh-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.vgh-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.vgh-lgm{margin:0;padding:0 16px 16px;font-size:12px;color:#5B6680;line-height:1.45}.vgh-lgm .vgh-lgr span{color:#5B6680}
.vg-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.vg-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.vg-nm h2{margin:0;font:700 28px/1.12 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.vg-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:3px}
.vg-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.vg-dl div{min-width:0}.vg-dl dt{font-size:12px;color:#5B6680}.vg-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3;display:flex;align-items:center;gap:5px;flex-wrap:wrap}.vg-dl dd small{display:block;width:100%;font-size:12.5px;font-weight:400;color:#5B6680}.vg-dl .vg-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.vg-niv{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap;line-height:1.35;align-self:flex-start}
.vg-txt{margin:0;font-size:13.5px;line-height:1.45;color:#13224A}.vg-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.vg-mu{color:#5B6680}
.vg-bt{display:inline-flex;align-items:center;gap:6px;border:1px solid #DCD6CA;background:#fff;color:#13224A;border-radius:999px;padding:6px 12px;font:600 13px Geist,system-ui,sans-serif;cursor:pointer;align-self:flex-start}
.vg-ev{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:6px}.vg-evg{width:100%;position:relative}.vg-evg svg{display:block;overflow:visible;touch-action:pan-y;-webkit-user-select:none;user-select:none}
.vg-cl{margin:0;padding:0;list-style:none;font-size:13.5px}.vg-cl li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:7px 0}.vg-cl button{border:0;background:none;padding:0;font:inherit;color:#13224A;cursor:pointer;text-align:left;font-weight:600}.vg-cl span:last-child{color:#5B6680;text-align:right;white-space:nowrap}
.vg-ch{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.vg-ch button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.vg-ch button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.vg-ou{font-weight:400;color:#5B6680}.vg-lk{border:0;background:none;padding:0;font:inherit;color:#13224A;font-weight:600;cursor:pointer;text-align:left}.vg-lk:hover{text-decoration:underline}
.vg-sp .st-tab td.st-l:not(:first-child),.vg-sp .st-tab th.st-l:not(:first-child){padding-left:14px}.vg-find input{width:230px}
.vg-agr{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;color:#13224A;border-radius:8px;padding:6px 10px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.vg-cb svg{display:block;max-width:100%}.vg-2 .vg-a{flex:1.6}.vg-2 .vg-b{flex:1}
@media (max-width:899px){.vg-fi{padding:12px 16px 14px}.vg-nm h2{font-size:25px}.vg-find input{width:100%}.vg-sp .st-find{width:100%}}`;
  const css = () => { if (!document.getElementById('css-vagues3')) { const s = document.createElement('style'); s.id = 'css-vagues3'; s.textContent = CSS + BUL_CSS; document.head.appendChild(s); } };
  const ICO = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const Niv = ({ t }) => { const [bg, fg] = NOTE[t] || ['#EFEAE2', INK]; return t ? html`<span class="vg-niv" style=${`background:${bg};color:${fg}`}>${t}</span>` : null; };

  // ---------- les 5 prochains jours d'un spot : hauteur (aire), direction de la houle (flèches) et période, toutes les 3 h ; lecture au doigt ----------
  function Prev5({ s, P, tz }) {
    const [r, W0] = useW(), [hx, lec] = useLecture();
    const t = (P && P.t) || [], o = P && P.s && P.s[s.id];
    if (!o || t.length < 3) return html`<div class="vg-ev"><p class="vg-lab">Les 5 prochains jours</p><p class="vg-txt vg-mu">${P === false ? 'Prévision du spot indisponible pour le moment : nouvel essai au prochain chargement.' : 'Chargement de la prévision…'}</p></div>`;
    const n = Math.min(t.length, o.h.length), W = Math.max(260, W0 || 0), H = 150, L = 4, R = 6, T = 30, B = 22;
    const top = Math.max(1, ...o.h.slice(0, n).filter(ok)), G = grille(0, top * 1.1, 4), hi = G.hi;
    const X = k => L + k / (n - 1) * (W - L - R), Y = v => T + (hi - v) / hi * (H - T - B), f = v => v.toFixed(1);
    let d = '', a = ''; o.h.slice(0, n).forEach((v, k) => { if (!ok(v)) return; d += `${d ? 'L' : 'M'}${f(X(k))} ${f(Y(v))}`; });
    const pts = o.h.slice(0, n).map((v, k) => ok(v) ? k : null).filter(x => x != null); if (pts.length) a = `${d}L${f(X(pts[pts.length - 1]))} ${f(Y(0))}L${f(X(pts[0]))} ${f(Y(0))}Z`;
    const jl = [], sep = []; for (let k = 0; k < n; k++) { const p = loc(pt(t[k]), tz); if (p.h < 3 && k > 0) sep.push(X(k)); if (p.h >= 12 && p.h < 15) jl.push({ x: X(k), t: `${p.j.slice(0, 3)}. ${p.d}` }); }
    const jx = xEti(jl, W, H - 6, 11.5);
    const fl = []; for (let k = 0; k < n; k += 2) { const dd = ok(o.d[k]) ? o.d[k] : o.sd[k]; if (ok(dd)) fl.push([k, dd]); }
    const pas = Math.max(1, Math.ceil(fl.length / Math.floor((W - 10) / 22))), flv = fl.filter((_, i) => i % pas === 0);
    const hv = lecI(hx, L, R, W, n), ph = hv == null ? null : loc(pt(t[hv]), tz);
    const li = hv == null ? [] : [['Vagues', '#2F6EB4', mm(o.h[hv])], ['Période', '#13224A', `${ok(o.p[hv]) ? `${o.p[hv]}${NB}s` : '—'}${ok(o.d[hv]) ? ` · ${DIRS[dirI(o.d[hv])]}` : ''}`], ['Houle de fond', '#13224A', ok(o.sh[hv]) ? `${mm(o.sh[hv])}${ok(o.sp[hv]) ? ` · ${o.sp[hv]}${NB}s` : ''}` : '—'], ['Vent', '#5B6680', ok(o.v[hv]) ? `${o.v[hv]}${NB}km/h ${ok(o.vd[hv]) ? DIRC[dirI(o.vd[hv])] : ''}` : '—']];
    const k5 = o.h.slice(0, n).reduce((b, v, k) => ok(v) && (b < 0 || v > o.h[b]) ? k : b, -1);
    return html`<div class="vg-ev"><p class="vg-lab">Les 5 prochains jours${enLoc(tz) ? html` <span style="text-transform:none;letter-spacing:0;font-weight:500">· heure locale</span>` : ''}</p>
      <div class="vg-evg p2-g" ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Hauteur des vagues à ${s.nom}, les 5 prochains jours : jusqu’à ${mm(o.h[k5])}`} ...${lec}>
        ${G.v.map(v => html`<line x1=${L} x2=${W - R} y1=${f(Y(v))} y2=${f(Y(v))} stroke="#EEEAE3"/>${v > 0 && html`<text x=${L + 2} y=${f(Y(v) - 4)} font-size="11" fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${fr(v)}${NB}m</text>`}`)}
        ${sep.map(x => html`<line x1=${f(x)} x2=${f(x)} y1=${T - 4} y2=${H - B} stroke="#E2DED6" stroke-dasharray="2 3"/>`)}
        <path d=${a} fill="#8DCDE0" fill-opacity=".45"/><path d=${d} fill="none" stroke="#2F6EB4" stroke-width="2.2" stroke-linejoin="round"/>
        ${k5 >= 0 && html`<circle cx=${f(X(k5))} cy=${f(Y(o.h[k5]))} r="3.5" fill="#2F6EB4" stroke="#fff" stroke-width="1.5"/>`}
        ${flv.map(([k, dd]) => html`<g transform=${`translate(${f(X(k))} 12) rotate(${(dd + 180) % 360})`}><path d="M0 7V-7M-4-3L0-7L4-3" fill="none" stroke="#13224A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`)}
        ${jx.map(e => html`<text x=${f(e.x)} y=${H - 6} text-anchor="middle" font-size="11.5" fill="#5D6578">${e.t}</text>`)}
        ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${`${MAJ(ph.j)} ${ph.d}, ${ph.h}${NB}h`} lignes=${li}/>`}
      </svg>`}</div>
      <p class="vg-src">Flèches : vers où va la houle. Plus forte vague : <b style="color:#13224A">${mm(o.h[k5])}</b>${k5 >= 0 ? `, ${loc(pt(t[k5]), tz).j} ${loc(pt(t[k5]), tz).h}${NB}h` : ''}.</p></div>`;
  }

  // ---------- la fiche (à droite sur ordinateur, tiroir sur mobile) ----------
  function FicheSpot({ s, P, lab, J, intro, voir }) {
    const n = s.maintenant || {}, b = s.meilleur || {}, tz = s.tz || 'Europe/Paris', TY = { surf: 'Spot de surf', plage: 'Plage', port: 'Port' };
    const hd = ok(n.dir) ? n.dir : n.houle_dir, hp = ok(n.p) ? n.p : n.houle_p, hdom = houleDom(n);
    return html`<div class="vg-fi">
      ${lab && html`<p class="vg-lab">${lab}</p>`}
      <div class="vg-nm"><h2>${s.nom}</h2><span>${[TY[s.type], s.ou].filter(Boolean).join(' · ')}</span></div>
      ${intro && html`<p class="vg-txt">${intro}</p>`}
      <${Niv} t=${s.note}/>
      <dl class="vg-dl">
        <div class="vg-big"><dt>Vagues en ce moment</dt><dd>${mm(n.h)}</dd></div>
        <div class="vg-big"><dt>Période</dt><dd>${ok(hp) ? `${Math.round(hp)}${NB}s` : '—'}</dd></div>
        <div><dt>Les vagues viennent</dt><dd>${ok(hd) ? html`<${Fl} d=${hd}/>${DIRS[dirI(hd)]}` : '—'}<small>${hdom ? `houle de fond : ${mm(n.houle_h)}${ok(n.houle_p) ? `, ${Math.round(n.houle_p)}${NB}s` : ''}` : ok(n.houle_h) ? `surtout de la mer du vent (houle de fond : ${mm(n.houle_h)})` : ''}</small></dd></div>
        <div><dt>Vent</dt><dd>${ok(n.vent) ? `${Math.round(n.vent)}${NB}km/h` : '—'}${n.vent_dir_txt && html`<small>${DIRS[DIRC.indexOf(n.vent_dir_txt)] ? `vent ${DIRS[DIRC.indexOf(n.vent_dir_txt)]}` : ''}</small>`}</dd></div>
      </dl>
      <${Prev5} s=${s} P=${P} tz=${tz}/>
      ${b.genre && html`<p class="vg-txt"><b>${b.genre === 'surf' ? 'Pour surfer' : 'Mer la plus calme'} (3 jours, de 8 h à 18 h) :</b> ${b.txt ? `${b.txt}${ok(b.h) ? `, ${mm(b.h)}` : ''}${ok(b.p) ? `, ${b.p}${NB}s` : ''}` : 'pas de bon créneau'}.</p>`}
      ${voir}
      <p class="vg-src">${ok(s.case_km) && s.case_km >= 12 ? `Valeurs du modèle lues au large, à ${s.case_km} km : près du bord, les vagues peuvent être plus petites (baie, lagon, récif). ` : ''}Modèle NOAA GFS-Wave${J.run ? `, calcul du ${court(J.run.replace(/T(\d\d)Z$/, 'T$1:00Z'), 'Europe/Paris')} (heure de Paris)` : ''}.</p>
    </div>`;
  }
  function FicheTempete({ t, J }) {
    return html`<div class="vg-fi"><p class="vg-lab">Tempête en mer</p><div class="vg-nm"><h2>${mm(t.hs)}</h2><span>${MAJ(t.ou)}, ${t.quand} (heure de Paris)</span></div>
      <dl class="vg-dl">${ok(t.p) && html`<div><dt>Période</dt><dd>${t.p}${NB}s</dd></div>`}${ok(t.dir) && html`<div><dt>Houle</dt><dd><${Fl} d=${t.dir}/>${DIRS[dirI(t.dir)]}</dd></div>`}</dl>
      <p class="vg-txt">Hauteur significative la plus forte de ce creux sur les 5 prochains jours. La houle qui en part peut voyager des milliers de kilomètres et atteindre des côtes lointaines quelques jours plus tard.</p>
      <p class="vg-src">Modèle NOAA GFS-Wave.</p></div>`;
  }

  // ---------- les 5 prochains jours, côte par côte (graphique) ----------
  const nomC = n => n.split(/[ ,(]/)[0];
  function Cotes({ R, t0, mob, big, tz }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), n = Math.max(...R.map(x => (x.serie || []).length)); if (n < 2) return null;
    const W = Math.max(280, W0 || 0), H = big ? Math.max(360, Math.min(560, innerHeight - 240)) : mob ? Math.max(240, Math.round(W * .85)) : 300, L = mob ? 4 : 36, Rr = mob ? 8 : 170, T = mob ? 22 : 10, B = 26, fs = mob ? 12 : 11;
    const top = Math.max(1, ...R.flatMap(x => (x.serie || []).filter(ok)), ...R.map(x => ok(x.habitude) ? x.habitude : 0)), G = grille(0, top + .3, 5), hi = G.hi;
    const X = k => L + k / (n - 1) * (W - L - Rr), Y = v => T + (hi - v) / hi * (H - T - B), ms0 = pt(t0), hv = lecI(hx, L, Rr, W, n);
    const mx = x => Math.max(0, ...(x.serie || []).filter(ok)), fort = R.reduce((m, x, k) => mx(x) > mx(R[m]) ? k : m, 0);
    const path = v => 'M' + v.map((u, k) => ok(u) ? `${X(k).toFixed(1)} ${Y(u).toFixed(1)}` : null).filter(Boolean).join(' L');
    const marques = [], jl = []; for (let k = 0; k < n; k++) { const p = loc(ms0 + k * 3 * 36e5, tz); if (p.h < 3 && k > 0) marques.push(html`<line x1=${X(k)} x2=${X(k)} y1=${T} y2=${H - B} stroke="#E2DED6" stroke-dasharray="2 3"/>`); if (p.h >= 12 && p.h < 15) jl.push({ x: X(k), t: mob ? p.j.slice(0, 3) + '.' : `${p.j} ${p.d}` }); }
    const jx = xEti(jl, W, H - 8);
    const fin = R.map((x, k) => [(x.serie || [])[n - 1], k]).filter(a => ok(a[0])).sort((a, b) => b[0] - a[0]), yy = []; const eti = mob ? [] : fin.map(([v, k]) => { let y = Y(v) + 4; if (yy.length && y - yy[yy.length - 1] < 13) y = yy[yy.length - 1] + 13; yy.push(y); return html`<text x=${W - Rr + 8} y=${y} font-size="11.5" font-weight=${k === fort ? 700 : 500} fill=${COUL_R[k % COUL_R.length]}>${R[k].nom.length > 26 ? nomC(R[k].nom) : R[k].nom}</text>`; });
    const hb = R[fort].habitude, cf = COUL_R[fort % COUL_R.length];
    const li = hv == null ? [] : R.map((x, k) => [mob ? nomC(x.nom) : x.nom, COUL_R[k % COUL_R.length], (x.serie || [])[hv]]).filter(l => ok(l[2])).sort((a, b) => b[2] - a[2]);
    const ph = hv == null ? null : loc(ms0 + hv * 3 * 36e5, tz);
    const lg = mob && html`<div class="p2-lg">${R.map((x, k) => html`<span><i style=${`background:${COUL_R[k % COUL_R.length]};height:${k === fort ? 4 : 3}px`}></i>${k === fort ? html`<b>${x.nom}</b>` : x.nom}</span>`)}</div>`;
    return html`${lg}<div class=${'vg-cb p2-g' + (mob ? ' p2-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Hauteur des vagues près de chaque côte, les 5 prochains jours" ...${lec}>
      ${G.v.map(v => html`<line x1=${L} x2=${W - Rr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${fr(v)}${NB}m</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${fr(v)}${NB}m</text>`}`)}
      ${marques}${jx.map(e => html`<text x=${e.x} y=${H - 8} text-anchor="middle" font-size=${mob ? 12 : 11.5} fill="#5D6578">${e.t}</text>`)}
      ${R.map((x, k) => k).sort((a, b) => (a === fort) - (b === fort)).map(k => { const w = k === fort ? 3 : 1.8, d = path(R[k].serie || []); return html`<path d=${d} fill="none" stroke="#fff" stroke-width=${w + 2.5}/><path d=${d} fill="none" stroke=${COUL_R[k % COUL_R.length]} stroke-width=${w} stroke-linejoin="round"/>`; })}
      ${ok(hb) && html`<line x1=${L} x2=${W - Rr} y1=${Y(hb)} y2=${Y(hb)} stroke=${cf} stroke-dasharray="5 4" stroke-opacity=".8"/><text x=${mob ? W - Rr - 2 : L + 6} y=${Y(hb) - 5} text-anchor=${mob ? 'end' : 'start'} font-size=${mob ? 12 : 11} fill=${cf} paint-order="stroke" stroke="#fff" stroke-width="3">d’habitude en ${mob ? nomC(R[fort].nom) : R[fort].nom} : ${m1(hb)}${NB}m</text>`}
      ${eti}
      ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${`${MAJ(ph.j)} ${ph.d}, ${ph.h}${NB}h`} lignes=${li.map(l => [l[0], l[1], `${m1(l[2])}${NB}m`])}/>${li.map(l => html`<circle cx=${X(hv)} cy=${Y(l[2])} r="3" fill=${l[1]} stroke="#fff" stroke-width="1.2"/>`)}`}
    </svg></div>`;
  }

  // ---------- déplacement et zoom de la carte du haut : le composant Geste de la page Cyclones (avec « extra » comme Aurores) ----------
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  const PINCE = 'emb-vg-pince';
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, ens, borne, mob, rendu, outils, extra }) {
    const [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY); }
      else { P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return;
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap;
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -E.cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(ens || v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="vgh-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="vgh-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="vgh-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="vgh-ens" onClick=${() => pose(ens || v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>${mob && !deja && html`<span class="vgh-ai vgh-ai2">Pincez pour zoomer</span>`}`
          : mob && !deja && html`<span class="vgh-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="vgh-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // repères de décor (noms et hauteurs des spots, heure des tempêtes, ville choisie) : masqués par défaut, activables, choix mémorisé ;
  // restent toujours : la couleur des vagues, les flèches de houle, les points des spots (couleur = état de la mer), les anneaux des tempêtes et l'étiquette du spot suivi
  const REP = 'emb-vg-reperes2', repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };
  // données de l'ancienne version du calcul (avant les zones) : lues quand même, le temps que le nouveau calcul tourne
  const adapte = J => { if (J.zones) return J; const C = J.cartes || {}, Z = {};
    if (C.atlantique) Z.atlantique = { ...C.atlantique, nom: 'Atlantique Nord' }; if (C.france) Z.france = { ...C.france, nom: 'France' };
    return { ...J, zones: Z, groupes: [['europe', 'Manche et Atlantique'], ['med', 'Méditerranée']], spots: (J.spots || []).map(s => ({ ...s, tz: 'Europe/Paris', groupe: s.lo > 2.9 && s.la < 43.8 ? 'med' : 'europe' })),
      regions: (J.regions || []).map(r => ({ ...r, groupe: ['lion', 'azur', 'corse'].includes(r.id) ? 'med' : 'europe', tz: 'Europe/Paris' })) }; };
  const ORDRE_Z = ['atlmed', 'atlantique', 'france', 'indien', 'pacifique'];
  const CENTRE = { atlmed: [42, -18], indien: [-17, 53], pacifique: [-18, 180] };   // centre de la vue de départ sans ville ni nouvelle du jour dans la zone

  // ---------- valeur au survol de la carte (souris sur ordinateur, toucher sur téléphone) ----------
  // lue dans v_<zone>[_<échéance>].webp (outils/vagues.py, grille de 0,5°, sans perte : rouge = hauteur, vert = période, bleu = direction / 2 ; 255 = terre) ;
  // seule l'image de l'heure affichée est chargée, au premier survol, puis gardée
  const VALS = {};
  const lit = u => VALS[u] || (VALS[u] = new Promise((ok_, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0); ok_({ w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }); } catch (e) { ko(e); } };
    im.onerror = ko; im.src = u; }).catch(e => { delete VALS[u]; throw e; }));
  const BUL_CSS = `.vgh-bul{position:absolute;z-index:4;pointer-events:none;background:rgba(9,18,36,.92);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:6px 10px;font-size:12.5px;line-height:1.35;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.vgh-bul b{font-size:15px;font-weight:700}.vgh-bul span{display:block;color:#C8D2E2}`;
  return function Vagues() {
    const pnF = E.usePnx('vagues', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J0, setJ] = useState(null), [err, setErr] = useState(false), [zone, setZone] = useState(null), [i, setI] = useState(0), [jeu, setJeu] = useState(false), [prets, setPrets] = useState(0);
    const [sel, setSel] = useState(null), [cible, setCible] = useState(null), [rep, setRep0] = useState(repLu), [P, setP] = useState(null), [FL, setFL] = useState({}), [LT, setLT] = useState(null), [, tic] = useState(0);
    const [grp, setGrp] = useState(null), [gsp, setGsp] = useState(null), [q, setQ] = useState(''), [pl, setPl] = useState(false), [ko, setKo] = useState(false), haut = useRef(null);
    const [bul, setBul] = useState(null), tap = useRef(null), sonN = useRef(0);
    const setRep = v => { setRep0(v); try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    useEffect(() => { css(); const t0 = document.title; document.title = 'Vagues et houle · Embellie'; document.body.classList.add('ocean');
      E.charge('vagues').then(j => setJ(adapte(j))).catch(e => { console.warn(e); setErr(true); });
      fetch((window.DATA_BASE || '') + 'littoral.json').then(r => r.ok ? r.json() : []).then(a => setLT(a)).catch(() => setLT([]));
      const f = () => tic(x => x + 1); addEventListener('resize', f);
      return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    const J = J0 || {}, ZS = J.zones || {}, ids = ORDRE_Z.filter(k => ZS[k]).concat(Object.keys(ZS).filter(k => !ORDRE_Z.includes(k)));
    const V = E.ville ? E.ville() : null;
    const SP = (J.spots || []).filter(s => s && ok(s.la)), R = (J.regions || []).filter(Boolean), TP = (J.tempetes || []).filter(Boolean), ER = J.erreurs || [];
    const dans = (k, la, lo) => { const b2 = (ZS[k] || {}).bbox; if (!b2) return false; const L = lo < b2[0] ? lo + 360 : lo; return L >= b2[0] && L <= b2[2] && la >= b2[1] && la <= b2[3]; };
    const zDe = (la, lo) => ids.find(k => { const b = ZS[k].bbox; if (!b) return false; const L = lo < b[0] ? lo + 360 : lo; return L >= b[0] && L <= b[2] && la >= b[1] && la <= b[3]; }) || null;
    // la ville choisie : distance à la mer (cases du littoral, 0,04°) et spot le plus proche
    let VI = null;
    if (V && SP.length) { const pr = SP.map(s => [dkm(V.la, V.lo, s.la, s.lo), s]).sort((a, b) => a[0] - b[0])[0];
      let dm = null; if (LT && LT.length) { dm = 1e9; for (const c of LT) { const [a, b] = c.split('_'); const d = dkm(V.la, V.lo, a * .04, b * .04); if (d < dm) dm = d; } }
      VI = { s: pr[1], d: pr[0], dm: dm == null ? pr[0] : dm, loin: (dm == null ? pr[0] : dm) > 40 }; }
    const zone0 = zone && ZS[zone] ? zone : VI ? zDe(VI.s.la, VI.s.lo) || ids[0] : (J.une && J.une.carte && ZS[J.une.carte] ? J.une.carte : ids[0]);
    const Z = ZS[zone0] || {}, b = Z.bbox || [-82, -8, 42, 70];
    const an = (Z.anim || []).filter(x => x && x.f), na = an.length, ia = Math.max(0, Math.min(na - 1, i));
    useEffect(() => { if (!J0 || !J0.spots_fichier) { if (J0) setP(false); return; } fetch(E.img('vagues', J0.spots_fichier) + (J0.maj ? '?v=' + J0.maj.replace(/\D/g, '') : '')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(setP).catch(() => setP(false)); }, [J0]);
    useEffect(() => { if (!J0 || !Z.fleches || FL[zone0] !== undefined) return; fetch(E.img('vagues', Z.fleches) + (J0.maj ? '?v=' + J0.maj.replace(/\D/g, '') : '')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(o => setFL(x => ({ ...x, [zone0]: o }))).catch(() => setFL(x => ({ ...x, [zone0]: false }))); }, [J0, zone0]);
    // animation : toutes les images chargées et décodées avant de lancer (en attendant, la carte reste figée et le bouton montre le pourcentage) ;
    // puis fondu continu d'une image à la suivante (0,6 s par pas), redessiné à chaque image de l'écran dans le canevas (M.dessine)
    const M = useRef({}).current; if (!M.redess) M.redess = () => { if (M.dessine) M.dessine(); };
    const vq = J0 && J0.maj ? '?v=' + J0.maj.replace(/\D/g, '') : '', url0 = f => E.img('vagues', f) + vq;
    useEffect(() => { setI(0); setJeu(false); setPrets(0); setKo(false); M.pos = 0; M.k = null; M.der = null; M.koS = 0; }, [zone0]);
    useEffect(() => { let mort = false; KN.fond().then(() => { if (!mort) M.redess(); }, e => console.warn('vagues : terres', e)); return () => { mort = true; }; }, []);
    // carte graphique : toutes les images de l'animation sont dans une seule image de valeurs (atlas) ; sinon les images coloriées une à une
    const CHv = Z.champ && Z.champ.atlas && Z.champ.n === na && !M.glKo ? Z.champ : null;
    useEffect(() => { if (!jeu || !J0 || !na) return; let mort = false; const L = CHv ? [KN.img(url0(CHv.atlas))] : an.map((a, k) => KN.img(url0(k === 0 ? Z.img : a.f)));
      const compte = () => { if (mort) return; if (L.some(e => e.ko)) setKo(true); setPrets(CHv ? (L[0].ok ? na : 0) : L.filter(e => e.ok).length); };
      L.forEach(e => e.p.then(compte)); compte(); return () => { mort = true; }; }, [jeu, zone0, J0]);
    const charge = jeu && prets < na;
    useEffect(() => { if (!jeu || charge || ko || na < 2) return; let raf = 0; const t0 = performance.now(), p0 = M.pos || 0, PAS = 600;
      // à chaque pas : seulement la carte, le curseur et l'heure (directement, sans nouveau rendu de la page) ; la page reprend le pas montré à l'arrêt
      const f = t => { M.pos = (p0 + Math.max(0, t - t0) / PAS) % na; const k = Math.floor(M.pos); if (k !== M.k) { M.k = k; if (M.montreK) M.montreK(k); } M.redess(); raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [jeu, charge, ko, na]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des vagues ne se chargent pas : données indisponibles pour le moment. Reviens dans un moment.</p></main>`;
    if (!J0) return html`<main class="stp"><p class="oc-err">Chargement des vagues…</p></main>`;

    const now = Date.now(), retard = J.maj && now - Date.parse(J.maj) > 12 * 36e5;
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('vagues', f) + v;
    const tF = k => an[k] ? an[k].t : J.maintenant;
    const selS = sel && sel.k === 's' ? SP.find(s => s.id === sel.id) : null, selT = sel && sel.k === 't' ? TP[sel.n] : null;
    const pj = loc(Date.parse(J.date + 'T12:00:00Z'), 'Europe/Paris');
    // la réponse en une ligne
    const cm = J.cote_max, ville = VI && VI.s, vn = ville && ville.maintenant || {};
    const hdV = ville ? (ok(vn.dir) ? vn.dir : vn.houle_dir) : null, hpV = ville ? (ok(vn.p) ? vn.p : vn.houle_p) : null;
    const repV = ville && `${mm(vn.h)}${ok(hdV) ? `, ${houleDom(vn) ? 'houle' : 'vagues'} ${mob ? DIRC[dirI(hdV)] : DIRS[dirI(hdV)]}` : ''}${ok(hpV) ? `${mob ? ', ' : ' de '}${Math.round(hpV)}${NB}s` : ''}`;
    const quoi = retard ? `Données du ${court(J.maj, 'Europe/Paris')} : mise à jour en retard`
      : ville ? (VI.loin ? `${mob ? `Mer à ${ent(Math.round(VI.dm / 10) * 10)}${NB}km` : `${V.nom} est à ${ent(Math.round(VI.dm / 10) * 10)}${NB}km de la mer`} · ${ville.nom} : ${repV}` : `${mob ? '' : `Près de ${V.nom} : `}${ville.nom}${mob ? ' :' : ','} ${repV}`)
      : J.une && J.une.titre ? J.une.titre : J.phrase || 'Hauteur des vagues et houle';
    const pill = retard ? 1 : ER.length ? 1 : 0;

    // ---------- carte du haut ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0;
    const TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hh)));
    const hautT = mob ? 62 : 252, PANEL = mob ? 0 : pnF ? 24 : Math.max(16, (Wv - 1240) / 2) + 380 + 24,   // fiche : 380 px, à max(16 px, (écran − 1240) / 2) du bord droit (son CSS), plus 24 px d'écart
      BAND = mob ? 0 : 52;
    const mg = mob ? [hautT, 0, TIROIR + RUB + 16, 0] : [hautT, PANEL, BAND + 8, 0];
    const T = Z.taille_hd || Z.taille || [1600, 1174], tb = Z.taille || T, s0 = Math.max(Wv / tb[0], Hm / tb[1]), IW = tb[0] * s0, IH = tb[1] * s0;
    const fx = lo => { const L = lo < b[0] ? lo + 360 : lo; return (L - b[0]) / (b[2] - b[0]); }, fy = la => (b[3] - la) / (b[3] - b[1]);
    // vue de départ : centrée sur la cible (spot choisi ailleurs dans la page), sinon la ville, sinon la nouvelle du jour
    const foc = cible && cible.z === zone0 ? cible : VI && zDe(VI.s.la, VI.s.lo) === zone0 ? { la: VI.s.la, lo: VI.s.lo, s: VI.loin ? 1.6 : 2.2 } : J.une && J.une.carte === zone0 && ok(J.une.la) ? { la: J.une.la, lo: J.une.lo, s: 1 } : Z.centre ? { la: Z.centre[0], lo: Z.centre[1], s: 1 } : CENTRE[zone0] ? { la: CENTRE[zone0][0], lo: CENTRE[zone0][1], s: 1 } : null;
    const vis = [mg[3], Wv - mg[1], mg[0], Hm - mg[2]];
    // ordinateur : la fiche couvre la droite de la carte ; on zoome juste assez pour amener le point suivi au milieu de la partie visible
    const sMin = f => { if (!f) return 1; const cx = (vis[0] + vis[1]) / 2, a = fx(f.lo); return Math.min(2.5, Math.max(1, a < 1 ? (Wv - cx) / (IW * (1 - a)) : 1, a > 0 ? cx / (IW * a) : 1)); };
    const v0 = (() => { const s = foc ? Math.max(foc.s || 1, sMin(foc)) : 1; if (!foc) return { s: 1, x: (Wv - mg[1] - IW) / 2, y: (Hm - IH) / 2 }; const px = fx(foc.lo) * IW * s, py = fy(foc.la) * IH * s; return { s, x: (vis[0] + vis[1]) / 2 - px, y: (vis[2] + vis[3]) / 2 - py }; })();
    const vE = { s: 1, x: foc ? (vis[0] + vis[1]) / 2 - fx(foc.lo) * IW : (Wv - mg[1] - IW) / 2, y: foc ? (vis[2] + vis[3]) / 2 - fy(foc.la) * IH : (Hm - IH) / 2 };   // vue d'ensemble : toute la hauteur de la zone, centrée sur le même point
    const strict = n => { const w = IW * n.s, h = IH * n.s; return { s: n.s, x: E.cl(n.x, Math.min(0, Wv - w), Math.max(0, Wv - w)), y: E.cl(n.y, Math.min(0, Hm - h), Math.max(0, Hm - h)) }; };
    // zone sans point suivi (ville, fait du jour, spot choisi) : la vue de départ fait tenir tous ses spots dans la place libre, quitte à dézoomer (Pacifique Sud : de la
    // Nouvelle-Calédonie à Tahiti) ; autour de l'image, le fond reste sombre
    const generique = !(cible && cible.z === zone0) && !(VI && zDe(VI.s.la, VI.s.lo) === zone0) && !(J.une && J.une.carte === zone0 && ok(J.une.la));
    const spZ = SP.filter(x => x.zone ? x.zone === zone0 : dans(zone0, x.la, x.lo));
    const fit = generique && spZ.length > 1 ? (() => { const xs = spZ.map(x => fx(x.lo) * IW), ys = spZ.map(x => fy(x.la) * IH), x0 = Math.min(...xs) - 50, x1 = Math.max(...xs) + 50, y0 = Math.min(...ys) - 40, y1 = Math.max(...ys) + 40;
      const sf = Math.max(mob ? .35 : .45, Math.min(1, (vis[1] - vis[0]) / (x1 - x0), (vis[3] - vis[2]) / (y1 - y0))); return { s: sf, x: (vis[0] + vis[1]) / 2 - (x0 + x1) / 2 * sf, y: (vis[2] + vis[3]) / 2 - (y0 + y1) / 2 * sf }; })() : null;
    const sBas = fit ? fit.s : 1;
    const borne = n => { const s = E.cl(n.s, sBas, 10), w = IW * s, h = IH * s;
      if (s < .999) return { s, x: E.cl(n.x, Math.min(vis[0], vis[1] - w), Math.max(vis[0], vis[1] - w)), y: E.cl(n.y, Math.min(vis[2], vis[3] - h), Math.max(vis[2], vis[3] - h)) };
      const ax = Math.min(0, Wv - w - mg[1]), bx = Math.max(0, mg[3] + (w < Wv ? Wv - w : 0)), ay = Math.min(0, Hm - h - mg[2]), by = mg[0] * Math.min(1, (s - 1) * 2 + (h > Hm + 4 ? 1 : 0));
      return { s, x: E.cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: E.cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    const FLz = FL[zone0];
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:${BAND + 14}px`;
    const OUT = mob ? [Wv - 12 - 214, Hm - (TIROIR + RUB + 22) - 36, Wv - 12, Hm - (TIROIR + RUB + 22)] : [Math.max(24, (Wv - 1240) / 2), Hm - BAND - 14 - 36, Math.max(24, (Wv - 1240) / 2) + 360, Hm - BAND - 14];
    const libre = (x0, y0, x1, y1) => x0 >= 4 && x1 <= Wv - 4 - mg[1] && y0 >= mg[0] && y1 <= Hm - mg[2] && !(x1 > OUT[0] && x0 < OUT[2] && y1 > OUT[1] && y0 < OUT[3]);
    // étiquettes : à droite, à gauche, dessous ou dessus, là où elles ne touchent ni une autre étiquette ni un autre repère ; sinon le nom seul, sinon rien
    const placeEti = (L, Q = L) => { const pris = Q.map(l => [l.x - 8, l.y - 8, l.x + 8, l.y + 8, l]), lw = t => t.length * 6.9 + 16, H2 = 11, res = new Map();
      for (const l of L) { let r2 = null;
        for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t);
          for (const [c, bx] of [['d', [l.x + 11, l.y - H2, l.x + 11 + w, l.y + H2]], ['g', [l.x - 11 - w, l.y - H2, l.x - 11, l.y + H2]], ['b', [l.x - w / 2, l.y + 11, l.x + w / 2, l.y + 11 + 2 * H2]], ['h', [l.x - w / 2, l.y - 11 - 2 * H2, l.x + w / 2, l.y - 11]]]) {
            if (!libre(...bx)) continue;
            if (pris.some(q2 => q2[4] !== l && bx[0] < q2[2] && bx[2] > q2[0] && bx[1] < q2[3] && bx[3] > q2[1])) continue;
            r2 = { c, court: t !== l.t }; pris.push([...bx, l]); break; }
          if (r2) break; }
        res.set(l, r2); }
      return res; };
    const POS = { d: 'left:22px;top:50%;transform:translateY(-50%)', g: 'right:22px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:22px;transform:translateX(-50%)', h: 'left:50%;bottom:22px;transform:translateX(-50%)' };
    const choisir = (k, id) => setSel(k === 's' ? { k, id } : { k, n: id });
    const rendu = W2 => { M.vue = W2; const w = IW * W2.s, h = IH * W2.s, X = lo => W2.x + fx(lo) * w, Y = la => W2.y + fy(la) * h, f1 = n => n.toFixed(1);
      // repères : tempêtes, ville, spots (un point tous les 13 px au moins ; d'abord le spot choisi, la ville, les surfs et les plus grosses vagues)
      const L = []; let mk = [];
      {
        TP.forEach((t, n) => { if (!dans(zone0, t.la, t.lo)) return; const x = X(t.lo), y = Y(t.la); if (libre(x - 9, y - 9, x + 9, y + 9)) mk.push({ k: 't', n, x, y, t: `${mm(t.hs)} · ${court(t.t, 'Europe/Paris')}`, c: mm(t.hs), p: 100 + t.hs }); });
        if (rep && V && dans(zone0, V.la, V.lo)) { const x = X(V.lo), y = Y(V.la); if (libre(x - 7, y - 7, x + 7, y + 7)) mk.push({ k: 'v', x, y, t: V.nom, p: 90 }); }
        SP.filter(s => s.zone ? s.zone === zone0 : dans(zone0, s.la, s.lo)).forEach(s => { const x = X(s.lo), y = Y(s.la); if (!libre(x - 7, y - 7, x + 7, y + 7)) return; const n = s.maintenant || {};
          mk.push({ k: 's', s, x, y, t: `${s.nom} ${mm(n.h)}`, c: s.nom, p: (fs === s ? 200 : 0) + (ville === s ? 95 : 0) + (s.type === 'surf' ? 3 : 0) + (ok(n.h) ? n.h : 0) }); });
        mk.sort((p1, p2) => p2.p - p1.p); const gard = []; for (const m of mk) if (m.k === 'v' || !gard.some(g => g.k !== 'v' && Math.hypot(g.x - m.x, g.y - m.y) < (m.k === 's' && g.k === 's' ? 13 : 16))) gard.push(m); mk = gard;
        const lab = rep ? mk.filter(m => m.k !== 's' || W2.s >= 1.6 || m.p >= 80 || mk.filter(x => x.k === 's').indexOf(m) < 8) : mk.filter(m => m.k === 's' && fs && m.s === fs);
        lab.forEach(m => L.push(m)); }
      const pl2 = placeEti(L, mk);
      const eti = (m, det) => { const p2 = pl2.get(m); return p2 && html`<span style=${POS[p2.c]}>${p2.court ? m.c : det}</span>`; };
      return html`<div class="vgh-ws">
        <${ToileV} M=${M} W=${Wv} H=${Hm}/><span role="img" aria-label=${`Carte de la hauteur des vagues, ${Z.nom || ''}, ${court(tF(ia), 'Europe/Paris')} (heure de Paris)`}></span>
        <svg width=${Wv} height=${Hm} viewBox=${`0 0 ${Wv} ${Hm}`} aria-hidden="true" style="pointer-events:none">
          ${ville && rep && V && dans(zone0, V.la, V.lo) && VI.loin && html`<line x1=${f1(X(V.lo))} y1=${f1(Y(V.la))} x2=${f1(X(ville.lo))} y2=${f1(Y(ville.la))} stroke="#FFD45A" stroke-width="1.6" stroke-dasharray="4 4" stroke-opacity=".9"/>`}</svg>
        ${mk.map(m => m.k === 's' ? html`<button type="button" key=${'s' + m.s.id} class=${'vgh-mk' + (fs === m.s ? ' vgh-on' : '')} style=${`left:${f1(m.x)}px;top:${f1(m.y)}px`} onClick=${() => choisir('s', m.s.id)} aria-label=${`${m.s.nom}, ${mm((m.s.maintenant || {}).h)} : voir la fiche`}><i style=${`background:${(NOTE[m.s.note] || [])[2] || '#8DCDE0'}`}></i>${eti(m, m.t)}</button>`
          : m.k === 't' ? html`<button type="button" key=${'t' + m.n} class=${'vgh-mk vgh-tp' + (selT === TP[m.n] ? ' vgh-on' : '')} style=${`left:${f1(m.x)}px;top:${f1(m.y)}px`} onClick=${() => choisir('t', m.n)} aria-label=${`Tempête ${TP[m.n].ou}, ${mm(TP[m.n].hs)}`}><i></i>${eti(m, html`${mm(TP[m.n].hs)} <em>${court(TP[m.n].t, 'Europe/Paris')}</em>`)}</button>`
          : html`<span key="v" class="vgh-mk vgh-vi" style=${`left:${f1(m.x)}px;top:${f1(m.y)}px;cursor:default`}><i></i>${eti(m, m.t)}</span>`)}
      </div>`; };
    // le canevas : champ des vagues (fondu entre deux images pendant l'animation ; image HD au zoom), terres vectorielles nettes, flèches de houle
    // (direction et longueur interpolées entre deux images) ; l'image d'avant reste affichée le temps que la suivante arrive
    if (!jeu || charge) M.pos = ia;
    M.dessine = () => { const cv = M.cv && M.cv.current, W2 = M.vue; if (!cv || !W2 || !Z.img) return; const g = KN.toile(cv, Wv, Hm), r = g.r, w = IW * W2.s, h = IH * W2.s;
      const p = M.pos || 0, k0 = na ? Math.floor(p) % na : 0, f = na > 1 ? p - Math.floor(p) : 0, k1 = na ? (k0 + 1) % na : 0;
      const srcs = k => k === 0 || !na ? (W2.s > 1.35 && Z.hd ? [Z.hd, Z.img] : [Z.img]) : [an[k].f];
      const prend = k => { for (const x of srcs(k)) { const e = KN.img(url0(x)); if (e.ok) return e.im; if (!e.ko) e.cb.add(M.redess); } return null; };
      // le champ des hauteurs (valeurs sans perte, 0,25°) colorié par la carte graphique, net à tous les zooms ; à défaut (données anciennes, pas de WebGL2,
      // image des valeurs absente) les images coloriées du calcul ; en attendant l'atlas, une image d'heure choisie à la main reste l'image coloriée
      const CH = Z.champ && Z.champ.f0 && !M.glKo ? Z.champ : null; let GLc = null, GLp = null, att = false;
      const eC = M.glC && M.glC.current, eP = M.glP && M.glP.current, eW = M.glW && M.glW.current, dedans = W2.x <= .5 && W2.y <= .5 && W2.x + w >= Wv - .5 && W2.y + h >= Hm - .5;
      if (CH && eC) { const eA = CH.atlas && CH.n === na && (jeu || k0 !== 0 || f > .002) ? KN.img(url0(CH.atlas)) : null, e0 = k0 === 0 && f <= .002 ? KN.img(url0(CH.f0)) : null;
        const src = eA && eA.ok ? { im: eA.im, meta: { cols: CH.cols, w: CH.nx, h: CH.ny, min: CH.min, max: CH.max }, kA: k0, kB: k1, f }
          : e0 && e0.ok ? { im: e0.im, meta: { cols: 1, w: CH.nx, h: CH.ny, min: CH.min, max: CH.max }, kA: 0, kB: 0, f: 0 } : null;
        if (!src) { if (e0 && !e0.ok && !e0.ko) { e0.cb.add(M.redess); att = true; } if (eA && !eA.ok && !eA.ko) eA.cb.add(M.redess); if (e0 && e0.ko && !M.koS) { M.koS = 1; setKo(CH.f0); } }
        else { const rect = [W2.x + (CH.lon0 - CH.pas / 2 - b[0]) / (b[2] - b[0]) * w, W2.y + (b[3] - CH.lat0 - CH.pas / 2) / (b[3] - b[1]) * h, CH.nx * CH.pas / (b[2] - b[0]) * w, CH.ny * CH.pas / (b[3] - b[1]) * h];
          try { if (GR.rend(eC, Wv, Hm, r, { ...src, pal: P_VAG, rect, bord: true, remplir: 3 })) GLc = eC; else M.glKo = 1;
            if (GLc && !dedans && eP) { if (GR.rend(eP, Wv / 4, Hm / 4, 1, { ...src, pal: P_VAG, rect: rect.map(x => x / 4), bord: true, remplir: 3 })) GLp = eP; }   // bords prolongés : rendu au quart, adouci
          } catch (e) { console.warn('vagues : carte graphique', e); M.glKo = 1; GLc = null; } } }
      // calques de la carte graphique : montrés seulement quand ils servent ; le champ est coupé au bord de l'image (comme la découpe de la toile 2D)
      const affC = (e, v) => { if (e && e.style.display !== (v ? '' : 'none')) e.style.display = v ? '' : 'none'; };
      affC(eC, GLc); affC(eW, GLc && !dedans); affC(eP, GLp);
      if (GLc) { const cp = dedans ? 'none' : `inset(${Math.max(0, W2.y)}px ${Math.max(0, Wv - W2.x - w)}px ${Math.max(0, Hm - W2.y - h)}px ${Math.max(0, W2.x)}px)`; if (eC.style.clipPath !== cp) eC.style.clipPath = cp; }
      if (GLp) { const fl = `blur(${(3 / r).toFixed(3)}px)`; if (eP.style.filter !== fl) eP.style.filter = fl; }
      let A = null, B = null;
      if (!GLc && !att) { const base = KN.img(url0(Z.img)); if (base.ko && !M.koS) { M.koS = 1; setKo(Z.img); }
        A = prend(k0); B = f > .002 ? prend(k1) : null; if (!A) A = M.der; else M.der = A; }
      // hors du domaine des données (vue dézoomée, carte glissée jusqu'au bord) : les données restent entières ; au-delà de leur bord, la dernière rangée
      // de l'image est prolongée puis se fond dans la mer du fond (bleu nuit) sur F px, sans arête ; les terres vectorielles continuent la carte
      const F = 90, NUIT = '#13294B';
      const bord = (im, al) => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, x = W2.x, y = W2.y; g.globalAlpha = al; g.filter = 'blur(10px)';   // prolongement adouci (pas de traînées)
        const E = 30;   // les bandes floues mordent sous l'image (dessinée ensuite) : pas de creux sombre au bord
        g.drawImage(im, 0, 0, 1, ih, x - F, y - E, F + E, h + 2 * E); g.drawImage(im, iw - 1, 0, 1, ih, x + w - E, y - E, F + E, h + 2 * E); g.drawImage(im, 0, 0, iw, 1, x - E, y - F, w + 2 * E, F + E); g.drawImage(im, 0, ih - 1, iw, 1, x - E, y + h - E, w + 2 * E, F + E);
        for (const [sx, sy, dx, dy] of [[0, 0, x - F, y - F], [iw - 1, 0, x + w, y - F], [0, ih - 1, x - F, y + h], [iw - 1, ih - 1, x + w, y + h]]) g.drawImage(im, sx, sy, 1, 1, dx, dy, F, F);
        g.filter = 'none'; g.globalAlpha = 1; };
      if (!dedans && !GLc) { g.fillStyle = NUIT; g.fillRect(0, 0, Wv, Hm); if (A) { bord(A, 1); if (B) bord(B, f); } }   // (carte graphique : fond, bord adouci et champ dans leurs calques, dessous)
      if (!GLc && A) { g.drawImage(A, W2.x, W2.y, w, h); if (B) { g.globalAlpha = f; g.drawImage(B, W2.x, W2.y, w, h); g.globalAlpha = 1; } }
      if (!dedans) { const x = W2.x, y = W2.y, nuit = a => `rgba(19,41,75,${a})`, lin = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, nuit(0)); gr.addColorStop(1, nuit(1)); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); };
        lin(x, 0, x - F, 0, x - F, y, F, h); lin(x + w, 0, x + w + F, 0, x + w, y, F, h); lin(0, y, 0, y - F, x, y - F, w, F); lin(0, y + h, 0, y + h + F, x, y + h, w, F);
        for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, F); gr.addColorStop(0, nuit(0)); gr.addColorStop(1, nuit(1)); g.fillStyle = gr; g.fillRect(cx < x + 1 ? cx - F : cx, cy < y + 1 ? cy - F : cy, F, F); }
        g.beginPath(); g.rect(0, 0, Wv, Hm); g.rect(x - F + 1.5, y - F + 1.5, w + 2 * F - 3, h + 2 * F - 3); g.fillStyle = NUIT; g.fill('evenodd'); }   // recouvre d'un pixel le bout des dégradés (pas de liseré)
      const sc = w / tb[0], PT = KN.chemin(`vg2|${zone0}|${tb[0]}`, (lo, la) => [(lo - b[0]) / (b[2] - b[0]) * tb[0], (b[3] - la) / (b[3] - b[1]) * tb[1]],
        o => o[3] >= b[1] - 25 && o[1] <= b[3] + 25 && o[2] >= b[0] - 40 && o[0] <= b[2] + 40, (b[0] + b[2]) / 2);   // terres aussi autour du domaine (vue dézoomée)
      if (PT) KN.terres(g, M, PT, sc, W2.x, W2.y, Wv, Hm, jeu && !charge, { f: '#1E2A44', c: '#8A97AE' });
      const FZ = FL[zone0]; if (!FZ || !FZ.t) return;
      const j0 = FZ.t.indexOf(tF(k0)), j1 = f > .002 ? FZ.t.indexOf(tF(k1)) : -1; if (j0 < 0) return;
      const ppd = w / (b[2] - b[0]), st = Math.max(1, Math.ceil(44 / (FZ.pas * ppd))), D0 = FZ.d[j0], P0 = FZ.p[j0], D1 = j1 >= 0 ? FZ.d[j1] : null, P1 = j1 >= 0 ? FZ.p[j1] : null;
      const pl = new Path2D(), pa = new Path2D(), pb = new Path2D();   // flèches présentes aux deux moments, qui s'effacent, qui apparaissent
      const fl = (q, x, y, a, Lg) => { const dx = Math.sin(a) * Lg / 2, dy = -Math.cos(a) * Lg / 2, x1 = x + dx, y1 = y + dy, h1 = a + Math.PI + .5, h2 = a + Math.PI - .5;
        q.moveTo(x - dx, y - dy); q.lineTo(x1, y1); q.moveTo(x1 + Math.sin(h1) * 4.5, y1 - Math.cos(h1) * 4.5); q.lineTo(x1, y1); q.lineTo(x1 + Math.sin(h2) * 4.5, y1 - Math.cos(h2) * 4.5); };
      const ang = ch => (B36.indexOf(ch) * 10 + 180) * RAD, lg = (S, n) => 8 + 12 * Math.max(0, Math.min(1, (S.charCodeAt(n) - 65 - 5) / 10));
      for (let rr = 0; rr < FZ.ny; rr += st) for (let c = 0; c < FZ.nx; c += st) { const n = rr * FZ.nx + c, a = D0[n], a2 = D1 ? D1[n] : null, oa = !!a && a !== '.', ob = !!a2 && a2 !== '.';
        if (!oa && !ob) continue; const x = W2.x + ((FZ.lon0 + c * FZ.pas - b[0]) / (b[2] - b[0])) * w, y = W2.y + ((b[3] - (FZ.lat0 - rr * FZ.pas)) / (b[3] - b[1])) * h;
        if (x < -20 || x > Wv + 20 || y < -20 || y > Hm + 20) continue;
        if (oa && ob) { const A0 = ang(a), dA = ((ang(a2) - A0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; fl(pl, x, y, A0 + dA * f, lg(P0, n) * (1 - f) + lg(P1, n) * f); }
        else if (oa) fl(D1 ? pa : pl, x, y, ang(a), lg(P0, n)); else fl(pb, x, y, ang(a2), lg(P1, n)); }
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [q, al] of [[pl, 1], [pa, 1 - f], [pb, f]]) { if (al <= .01) continue; g.globalAlpha = al; g.strokeStyle = 'rgba(14,26,51,.38)'; g.lineWidth = 3.4; g.stroke(q); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 1.5; g.stroke(q); }
      g.globalAlpha = 1; };
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'vgh-ens', detail: 'les noms et hauteurs des spots, l’heure des tempêtes, ta ville' });
    const carte = Z.img ? html`<${Geste} key=${zone0 + Hm + Wv + (cible ? cible.n : '') + (VI ? VI.s.id : '')} v0=${fit ? borne(fit) : strict(v0)} ens=${fit ? borne(fit) : strict(vE)} borne=${borne} mob=${mob} outils=${outils} rendu=${rendu} extra=${btRep}/>${ko && ko !== true && html`<div class="vgh-aw">Carte indisponible pour le moment (image non chargée). Les chiffres plus bas restent valables.</div>`}`
      : html`<div class="vgh-aw">Carte des vagues indisponible pour le moment.</div>`;
    // temps et zones
    const lab = k => court(tF(k), 'Europe/Paris');
    const iaC = () => jeu && !charge && M.k != null && M.k >= 0 && M.k < na ? M.k : ia;   // pas montré (pendant la lecture, la page n'est pas redessinée à chaque pas)
    const jouer = () => { if (jeu) { setI(iaC()); setJeu(false); return; } if (ia >= na - 1) setI(0); setJeu(true); };
    const tlR = M.tlR || (M.tlR = { current: null }), tmR = M.tmR || (M.tmR = { current: null }), rgR = M.rgR || (M.rgR = { current: null });
    M.montreK = k => { const t = lab(k); [tlR.current, tmR.current].forEach(e => { if (e && e.firstChild && e.firstChild.nodeType === 3) e.firstChild.data = t; }); if (rgR.current) rgR.current.value = k; };
    const btJeu = na > 1 && html`<button type="button" class=${mob ? 'vgh-pa' : 'vgh-play'} aria-pressed=${jeu} onClick=${jouer} aria-label=${jeu ? 'Arrêter l’animation' : 'Lancer l’animation des 5 prochains jours'} title=${jeu ? 'Arrêter' : 'Animation des 5 prochains jours'}>${jeu ? (ko === true ? '!' : charge ? html`<span style="font-size:11px">${Math.round(prets / na * 100)}${NB}%</span>` : ICO('<path d="M8 5v14M16 5v14"/>', 15)) : ICO('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', 15)}${!mob && (jeu ? (ko === true ? ' Animation indisponible' : charge ? ' Chargement…' : ' Pause') : ' Animation 5 jours')}</button>`;
    const zonesSw = ids.length > 1 && ids.map(k => html`<button type="button" aria-pressed=${k === zone0} onClick=${() => { setZone(k); setSel(null); setCible(null); }}>${ZS[k].nom}</button>`);
    const pal = ((J.legende || {}).palette || []).filter(p => [0, 1, 2, 3, 4, 5, 6, 8, 10, 14].includes(p[0]));
    const leg = pal.length > 0 && html`<span class="vgh-lg"><span>Vagues (m)</span><span class="vgh-lgr">${pal.map(p => html`<span><i style=${`background:${p[1]}`}></i>${fr(p[0])}</span>`)}</span></span>`;
    const legTxt = `${FLz === false ? 'Sens de la houle indisponible pour le moment' : 'Flèches : vers où va la houle (plus longues = houle plus longue)'} · points : spots (couleur = état de la mer) · anneaux rouges : tempêtes en mer`;
    const legCourt = FLz === false ? 'Sens de la houle indisponible' : 'Flèches : vers où va la houle · points : spots · anneaux rouges : tempêtes';
    const titre = html`<div class="vgh-ti"><h1>Vagues et houle</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${pj.m}` : `Hauteur des vagues et sens de la houle · suivi du ${pj.j} ${pj.d === 1 ? '1er' : pj.d} ${pj.m}, prévisions sur 5 jours`}</p></div>`;
    const verdict = mob ? html`<p class=${'vgh-un' + (retard ? ' vgh-unl' : '')} title=${quoi}><i style=${pill ? 'background:#F6A54C' : ''}></i>${quoi}</p>`
      : html`<div class="vgh-vd"><b>${quoi}</b>${!retard && ER.length > 0 && html`<span class="vgh-pl"><i></i>Une partie des données est indisponible</span>`}</div>`;
    // la fiche
    const voir = s => html`<button type="button" class="vg-bt" onClick=${() => { const z = zDe(s.la, s.lo); if (z) setZone(z); setSel({ k: 's', id: s.id }); setCible({ la: s.la, lo: s.lo, s: 3, z, n: Date.now() }); }}>${ICO('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M11 8v6M8 11h6"/>', 15)}Zoomer sur la carte</button>`;
    const fs = selS || (!selT && ville) || null;
    const introV = !selS && ville && V ? (VI.loin ? `${V.nom} est à environ ${ent(Math.round(VI.dm / 10) * 10)}${NB}km de la mer. Voici la côte la plus proche, à ${ent(Math.round(VI.d / 10) * 10)}${NB}km.` : `Le spot suivi le plus proche de ${V.nom}, à ${ent(Math.max(1, Math.round(VI.d)))}${NB}km.`) : null;
    const top5 = R.filter(r => ok(r.maintenant)).slice().sort((x, y) => (y.max24 || 0) - (x.max24 || 0)).slice(0, 6);
    const spotsKO = !SP.length;
    const Defaut = () => html`<div class="vg-fi"><p class="vg-lab">Le fait du jour</p>
      ${J.une ? html`<div class="vg-nm"><h2 style="font-size:24px">${J.une.titre}</h2></div><p class="vg-txt">${J.une.texte}</p>` : html`<p class="vg-txt">${J.phrase || ''}</p>`}
      ${top5.length > 0 ? html`<p class="vg-lab" style="margin-top:4px">Les côtes les plus agitées d’ici demain</p><ul class="vg-cl">${top5.map(r => html`<li><span>${r.nom}</span><span><b style="color:#13224A">${mm(r.max24)}</b>${r.quand24 ? ` · ${r.quand24}` : ''}</span></li>`)}</ul>` : ER.includes('cotes') && html`<p class="vg-txt">Côtes : données indisponibles pour le moment.</p>`}
      <p class="vg-src">${spotsKO ? 'Spots : données indisponibles pour le moment.' : `Touchez un point de la carte pour voir un spot et ses vagues des 5 prochains jours${V ? '' : ' ; en choisissant ta ville (en France), la page montre la côte la plus proche'}.`}</p></div>`;
    const fiche = selT ? html`<${FicheTempete} t=${selT} J=${J}/>` : fs ? html`<${FicheSpot} s=${fs} P=${P} J=${J} lab=${selS ? 'Spot choisi' : VI.loin ? 'La côte la plus proche' : 'Près de chez toi'} intro=${introV} voir=${voir(fs)}/>` : html`<${Defaut}/>`;
    const retour = (selS || selT) && html`<div style="padding:0 20px 14px"><button type="button" class="vg-bt" onClick=${() => setSel(null)}>${ville ? `Revenir à ${V.nom}` : 'Revenir au fait du jour'}</button></div>`;
    const band = html`<div class="vgh-sb">${btJeu}${na > 1 && html`<input ref=${rgR} type="range" min="0" max=${na - 1} value=${ia} aria-label="Moment affiché sur la carte" onInput=${e => { setJeu(false); setI(+e.target.value); }}/>`}<span ref=${tlR} class="vgh-tl">${lab(ia)}</span>${leg}<span style="margin-left:auto;color:#AEB9CB;overflow:hidden;text-overflow:ellipsis;min-width:0">${legCourt}</span></div>`;
    // ---------- valeur au survol ----------
    const sonde = (cx, cy, el) => { const W2 = M.vue, VA = Z.val; if (!W2 || !VA || !na) { setBul(null); return; }
      const r = el.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, w = IW * W2.s, h = IH * W2.s, fxx = (x - W2.x) / w, fyy = (y - W2.y) / h;
      if (fxx < 0 || fxx > 1 || fyy < 0 || fyy > 1) { setBul(null); return; }
      const lo = b[0] + fxx * (b[2] - b[0]), la = b[3] - fyy * (b[3] - b[1]);
      const k = jeu && !charge ? Math.round(M.pos || 0) % na : ia, f = k === 0 ? VA.f0 : an[k] && an[k].v; if (!f) { setBul(null); return; }
      const n = ++sonN.current;
      lit(url0(f)).then(I => { if (n !== sonN.current) return;
        const gx = (lo - VA.lon0) / VA.pas, gy = (VA.lat0 - la) / VA.pas, i0 = Math.floor(gx), j0 = Math.floor(gy), at = (i, j, c) => i < 0 || j < 0 || i >= I.w || j >= I.h ? 255 : I.d[(j * I.w + i) * 4 + c];
        const ip = Math.round(gx), jp = Math.round(gy); if (at(ip, jp, 0) === 255) { setBul(null); return; }   // terre ou hors des données
        // hauteur : interpolée entre les 4 cases voisines de mer ; période et direction : la case la plus proche
        let sw = 0, sh = 0; for (const [i, j] of [[i0, j0], [i0 + 1, j0], [i0, j0 + 1], [i0 + 1, j0 + 1]]) { const v = at(i, j, 0); if (v === 255) continue; const wt = (1 - Math.abs(gx - i)) * (1 - Math.abs(gy - j)); sw += wt; sh += wt * v * .05; }
        const hs = sw > 0 ? sh / sw : at(ip, jp, 0) * .05, pc = at(ip, jp, 1), dc = at(ip, jp, 2), per = pc === 255 ? null : pc / 10, dir = dc === 255 ? null : dc * 2;
        const L = [html`<b>${mm(hs)}</b>${hs >= .3 && ok(dir) ? html` <span style="display:inline">vagues ${DIRS[dirI(dir)]}${ok(per) ? `, ${Math.round(per)}${NB}s` : ''}</span>` : ''}`, html`<span>${court(tF(k), 'Europe/Paris')} (heure de Paris)</span>`];
        setBul({ x, y, w: r.width, h: r.height, L }); }).catch(() => { if (n === sonN.current) setBul(null); }); };
    const horsCarte = t => t && t.closest && t.closest('button,a,input,select,label,.vgh-pn,.vgh-top,.vgh-sb,.vgh-bas,.vgh-mk,.vgh-ou');
    const surCarte = {
      onPointerMove: e => { if (e.pointerType !== 'mouse') { if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8) { tap.current = null; setBul(null); } return; }
        if (e.buttons || horsCarte(e.target)) { setBul(null); return; } sonde(e.clientX, e.clientY, e.currentTarget); },
      onPointerLeave: e => { if (e.pointerType === 'mouse') { sonN.current++; setBul(null); } },
      onPointerDown: e => { if (e.pointerType === 'mouse') { setBul(null); return; } tap.current = horsCarte(e.target) ? null : { x: e.clientX, y: e.clientY, t: Date.now() }; },
      onPointerUp: e => { const tp = tap.current; tap.current = null; if (e.pointerType === 'mouse' || !tp || Date.now() - tp.t > 450) return; sonde(e.clientX, e.clientY, e.currentTarget); } };
    const bulle = bul && html`<div class="vgh-bul" role="status" style=${`left:${Math.round(Math.min(bul.x + 14, bul.w - 230))}px;top:${Math.round(bul.y > bul.h - 120 ? bul.y - 66 : bul.y + 16)}px`}>${bul.L}</div>`;
    const hautP = mob ? html`<section class="vgh vgh-m" style="margin-top:-16px" ref=${haut}>
        <div class="vgh-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="vgh-gr"></div><div class="vgh-top">${titre}${verdict}</div>
          <div class="vgh-bas" style=${`bottom:${TIROIR + 10}px`}><div class="vgh-sw" role="group" aria-label="Moment et zone">${btJeu}${na > 1 && html`<button type="button" class="vgh-pa" disabled=${ia === 0} aria-label="Moment précédent" onClick=${() => { setJeu(false); setI(Math.max(0, iaC() - 1)); }}>‹</button><button ref=${tmR} type="button" class="vgh-tm" aria-label="Moment affiché" onClick=${jouer}>${lab(ia)}</button><button type="button" class="vgh-pa" disabled=${ia >= na - 1} aria-label="Moment suivant" onClick=${() => { setJeu(false); setI(Math.min(na - 1, iaC() + 1)); }}>›</button>`}${zonesSw}</div></div></div>
        <div class="vgh-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${retour}<div class="vgh-lgm">${leg && html`<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${leg}</div>`}${legTxt}.</div></div></section>`
      : html`<section class="vgh vgh-d" style="margin-top:-22px" ref=${haut}>
        <div class="vgh-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="vgh-gr"></div>
          <div class="vgh-top">${titre}${verdict}${zonesSw && html`<div class="vgh-sw" role="group" aria-label="Zone">${zonesSw}</div>`}</div>
          <aside class=${'vgh-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="vagues"/>`}${fiche}${retour}</aside>${pnF && html`<${E.PnxO} id="vagues"/>`}${band}</div></section>`;

    // ---------- dessous : chiffres, côtes, tempêtes, spots, comprendre ----------
    const vers = s => { const z = zDe(s.la, s.lo); if (z) setZone(z); setSel({ k: 's', id: s.id }); setCible({ la: s.la, lo: s.lo, s: 3, z, n: Date.now() }); if (haut.current) haut.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const versT = (t, n) => { const z = zDe(t.la, t.lo); if (z) setZone(z); setSel({ k: 't', n }); setCible({ la: t.la, lo: t.lo, s: 1.6, z, n: Date.now() }); if (haut.current) haut.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const fort = R.filter(r => ok(r.maintenant)).reduce((a, r) => !a || r.maintenant > a.maintenant ? r : a, null);
    const nGros = SP.filter(s => s.note_niv >= 2).length, t1 = TP.length ? TP.reduce((a, t) => t.hs > a.hs ? t : a) : null, nCalme = R.filter(r => ok(r.max24) && r.max24 < 1).length;
    const tpKO = ER.includes('tempetes');
    const chiffres = [fort && { l: 'Côte la plus agitée en ce moment', v: mm(fort.maintenant), s: fort.nom },
      cm && ok(cm.hs) && { l: 'Le plus fort sur 5 jours', v: mm(cm.hs), c: cm.hs >= 6 ? ROUGE : cm.hs >= 4 ? ORANGE : null, s: `${cm.nom}, ${cm.quand}${ok(cm.habitude) ? ` · d’habitude ${m1(cm.habitude)}${NB}m` : ''}` },
      R.length > 0 && { l: 'Côtes calmes d’ici demain', v: `${nCalme} sur ${R.length}`, s: 'moins d’un mètre de vagues' },
      { l: 'Tempêtes en mer (7 m et plus)', v: tpKO ? '—' : String(TP.length), c: TP.length ? ROUGE : null, s: tpKO ? 'données indisponibles' : t1 ? `la plus forte : ${mm(t1.hs)} ${t1.ou}` : 'sur 5 jours, dans les zones suivies' },
      { l: 'Spots en grosse mer ou dangereux', v: SP.length ? `${nGros} sur ${SP.length}` : '—', c: nGros ? ORANGE : null, s: SP.length ? 'en ce moment' : 'données indisponibles' }];
    const GRPS = (J.groupes || []).filter(g => R.some(r => r.groupe === g[0]) || SP.some(s => s.groupe === g[0]));
    const gDef = (ville && ville.groupe) || (J.une && R.find(r => J.une.titre && J.une.titre.includes(r.nom)) || {}).groupe || (GRPS[0] || [])[0];
    const g1 = grp && GRPS.some(g => g[0] === grp) ? grp : gDef, Rg = R.filter(r => r.groupe === g1), tzg = (Rg[0] || {}).tz || 'Europe/Paris';
    const t0 = J.maintenant, sousC = `Plus hautes vagues près de chaque côte, toutes les 3 heures (hauteur significative, en mètres)${enLoc(tzg) ? ' · heure locale' : ''}`;
    const chips = (cur, set, avecTout) => html`<div class="vg-ch" role="group" aria-label="Région">${avecTout && html`<button type="button" aria-pressed=${!cur} onClick=${() => set('')}>Tous</button>`}${GRPS.map(g => html`<button type="button" aria-pressed=${cur === g[0]} onClick=${() => set(g[0])}>${g[1]}</button>`)}</div>`;
    // spots : recherche sur tous les spots ; sinon le groupe choisi (par défaut celui de la ville), surfs d'abord
    const sq = slug(q), gs = gsp == null ? (ville ? ville.groupe : '') : gsp;
    const liste = (sq ? SP.filter(x => slug(x.nom + ' ' + (x.ou || '')).includes(sq)) : SP.filter(x => !gs || x.groupe === gs)).slice().sort((x, y) => (y.type === 'surf') - (x.type === 'surf'));
    const ls = liste.map(x => { const n = x.maintenant || {}, bm = x.meilleur || {}, best = bm.txt ? `${bm.txt}${ok(bm.h) ? ` · ${m1(bm.h)} m` : ''}` : html`<span class="vg-ou">${bm.genre === 'surf' ? 'pas de bon créneau' : '—'}</span>`, hd = ok(n.dir) ? n.dir : n.houle_dir, hp = ok(n.p) ? n.p : n.houle_p;
      const nom = html`<button type="button" class="vg-lk" onClick=${() => vers(x)}>${x.nom}</button>`;
      return mob ? { nom, ou: x.ou ? `· ${x.ou}` : '', droite: html`<${Niv} t=${x.note}/>`, vals: [['Vagues', html`<b>${mm(n.h)}</b>${ok(hp) ? ` · ${Math.round(hp)}${NB}s` : ''}${ok(hd) ? html` · <${Fl} d=${hd} s=${14}/>${DIRC[dirI(hd)]}` : ''}`], ['Vent', ok(n.vent) ? `${Math.round(n.vent)}${NB}km/h ${n.vent_dir_txt || ''}` : '—']], bas: html`${x.type === 'surf' ? 'Pour surfer' : 'Mer la plus calme'} : <b style="color:#13224A;font-weight:600">${best}</b>` }
        : [html`${nom}${x.ou ? html` <span class="vg-ou">· ${x.ou}</span>` : ''}`, mm(n.h), ok(hp) ? `${Math.round(hp)}${NB}s` : '—', ok(hd) ? html`<span style="display:inline-flex;align-items:center;gap:4px"><${Fl} d=${hd} s=${14}/>${DIRC[dirI(hd)]}</span>` : '—', ok(n.vent) ? `${Math.round(n.vent)}${NB}km/h ${n.vent_dir_txt || ''}` : '—', html`<${Niv} t=${x.note}/>`, best]; });
    const find = html`<label class="st-find vg-find">${ICO('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 15)}<input type="search" value=${q} placeholder="Spot, plage ou port" aria-label="Chercher un spot, une plage ou un port" onInput=${e => setQ(e.target.value)}/></label>`;
    const lr = R.filter(r => !g1 || r.groupe === g1).map(r => { const rp = r.rapport, c = !ok(rp) ? MU : rp >= 1.5 ? ROUGE : rp >= 1 ? ORANGE : MU, rap = ok(rp) ? html`<b style=${`color:${c}`}>${m1(rp)}×</b>` : html`<span class="vg-ou">—</span>`, q5 = (r.quand || '').replace('dans la nuit de ', 'nuit de ');
      return mob ? { nom: r.nom, droite: ok(rp) ? html`<b style=${`color:${c}`}>${m1(rp)}×</b><span class="p2-fo"> l’habitude</span>` : '', vals: [['Maintenant', html`<b>${mm(r.maintenant)}</b>`], ['Max 24 h', mm(r.max24)], ['Max 5 j', mm(r.max5j)], ok(r.habitude) && ['D’habitude', mm(r.habitude)]], bas: ok(r.max5j) && q5 ? `Pic ${q5}${enLoc(r.tz) ? ' (heure locale)' : ''}` : '' }
        : [r.nom, mm(r.maintenant), mm(r.max24), ok(r.max5j) ? html`${mm(r.max5j)} <span class="vg-ou">· ${q5}</span>` : '—', ok(r.habitude) ? mm(r.habitude) : html`<span class="vg-ou">—</span>`, rap]; });
    const lt = TP.map((t, n) => [html`<button type="button" class="vg-lk" onClick=${() => versT(t, n)}>${MAJ(t.ou)}</button>`, html`<b>${mm(t.hs)}</b>`, ok(t.p) ? `${t.p}${NB}s` : '—', t.quand || '—']);
    const nomG = id => (GRPS.find(g => g[0] === id) || [])[1] || '';
    const q4 = [['Qu’appelle-t-on « hauteur des vagues » ?', 'La hauteur moyenne du tiers des plus grosses vagues (hauteur significative). Certaines vagues isolées peuvent être presque deux fois plus hautes.'],
      ['Houle ou mer du vent ?', 'La houle vient de loin, avec des vagues régulières et espacées (longue période, plus de 10 secondes) : idéale pour surfer. La mer du vent est levée par le vent sur place : courte et désordonnée. Les flèches de la carte montrent vers où va la vague principale ; plus elles sont longues, plus la période est longue.'],
      ['Comment lire l’état d’un spot ?', 'Calme : moins de 60 cm. Belle houle : vagues rangées (période de 7 secondes ou plus). Mer agitée : vagues courtes. Grosse mer : 2,5 m et plus. Dangereux : 4,5 m et plus, ou vent moyen de 60 km/h et plus : baignade et sorties déconseillées.'],
      ['Pourquoi les valeurs sont-elles lues au large ?', 'Le modèle découpe la mer en cases d’environ 25 km. Pour chaque spot, on lit la case de mer la plus proche. Dans une baie abritée, derrière un récif ou dans un lagon (Nouvelle-Calédonie, Mayotte, Polynésie), les vagues au bord sont souvent bien plus petites.'],
      ['« D’habitude », c’est quoi ?', 'Pour les côtes de France métropolitaine : la plus haute vague d’une journée à cette période de l’année, en médiane sur 1991-2020 (réanalyse ERA5). Pour les autres côtes, nous n’avons pas encore ces normales : la page ne compare pas.'],
      ['Quelles côtes sont suivies ?', `De la Belgique à la Méditerranée, le Maroc et l’Afrique de l’Ouest jusqu’au Congo, le golfe du Saint-Laurent, Saint-Pierre-et-Miquelon, les Antilles, Haïti, la Guyane, La Réunion, Maurice, Madagascar, Mayotte, les Comores, Djibouti, la Nouvelle-Calédonie, le Vanuatu, Wallis-et-Futuna et la Polynésie : ${SP.length} spots et ${R.length} côtes. Les heures des spots sont à l’heure du lieu.`],
      ['Qui fait foi en cas de danger ?', 'Les avis de vagues-submersion et les consignes de sécurité viennent du service météorologique et des autorités du pays. Embellie résume un modèle de prévision, sans les remplacer.']];
    const blocSpots = html`<${StBloc} titre=${sq ? 'Spots trouvés' : 'Spots, plages et ports'} sous="En ce moment, et le meilleur créneau des 3 prochains jours (de 8 h à 18 h, heure du lieu)" droite=${html`<div class="vg-sp">${find}</div>`}>
      ${!sq && chips(gs, setGsp, true)}
      ${!SP.length ? html`<p class="st-mu">Spots : données indisponibles pour le moment.</p>` : ls.length ? (mob ? html`<${Fiches} key=${sq + gs} items=${ls}/>` : html`<div class="vg-sp"><${StTab} tetes=${['Spot', 'Vagues', 'Période', 'Viennent', 'Vent', 'État', 'Meilleur moment']} lignes=${ls} al=${['l', 'r', 'r', 'r', 'r', 'l', 'l']}/></div>`) : html`<p class="st-mu">Aucun spot ne correspond.</p>`}</${StBloc}>`;
    return html`<main class="stp"><div class="st-in">${hautP}
      <${StBloc} titre="En ce moment" sous=${J.phrase || ''}><${StChiffres} items=${chiffres}/></${StBloc}>
      ${t0 && Rg.length > 0 && html`<${StBloc} titre="Les 5 prochains jours, côte par côte" sous=${sousC} droite=${!mob && html`<button type="button" class="vg-agr" onClick=${() => setPl(true)}>${ICO('<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', 15)}Agrandir le graphique</button>`}>${chips(g1, setGrp)}<${Cotes} key=${g1} R=${Rg} t0=${t0} mob=${mob} tz=${tzg}/></${StBloc}>`}
      ${t0 && pl && html`<${SvPlein} titre=${`Les 5 prochains jours : ${nomG(g1)}`} close=${() => setPl(false)}><p class="st-mu">${sousC}</p><${Cotes} R=${Rg} t0=${t0} mob=${mob} big=${true} tz=${tzg}/></${SvPlein}>`}
      ${blocSpots}
      <div class="st-2 vg-2">${R.length > 0 && html`<div class="vg-a"><${StBloc} titre=${`Par côte : ${nomG(g1)}`} sous="« D’habitude » : plus haute vague d’une journée à cette période, médiane 1991-2020 (France métropolitaine seulement)">${mob ? html`<${Fiches} items=${lr}/>` : html`<${StTab} tetes=${['Côte', 'Maint.', 'Max 24 h', 'Max 5 jours', 'D’habitude', 'Rapport']} lignes=${lr}/>`}</${StBloc}></div>`}
        <div class="vg-b"><${StBloc} titre="Tempêtes en mer" sous="Creux de 7 m et plus prévus sur 5 jours dans les zones des cartes (heure de Paris)">${tpKO ? html`<p class="st-mu">Tempêtes : données indisponibles pour le moment.</p>` : !TP.length ? html`<p class="st-mu">Aucun creux de 7 m ou plus prévu sur 5 jours dans les zones suivies.</p>` : mob ? html`<${Fiches} items=${TP.map((t, n) => ({ nom: html`<button type="button" class="vg-lk" onClick=${() => versT(t, n)}>${MAJ(t.ou)}</button>`, droite: html`<b>${mm(t.hs)}</b>`, vals: [['Quand', t.quand || '—'], ok(t.p) && ['Période', `${t.p}${NB}s`]] }))}/>` : html`<${StTab} tetes=${['Où', 'Vagues', 'Période', 'Quand']} lignes=${lt}/>`}</${StBloc}></div></div>
      <${StComp} q=${q4}/>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
