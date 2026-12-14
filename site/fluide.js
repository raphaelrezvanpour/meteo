// animations fluides des pages de suivi (window.EMB_FLUIDE), même principe que la carte radar de l'accueil (carte.js) :
// le temps avance en continu à chaque image de l'écran (requestAnimationFrame, ~60 i/s) et la carte est dessinée par la carte graphique (WebGL)
// en mêlant deux jours voisins (t = 3,4 : 60 % du jour 3, 40 % du jour 4) ; l'animation ne se lance qu'une fois tout chargé, figée avant.
//  - useHorloge(n) : horloge de lecture { t, on, v, n, joue(), stop(), pose(t), sub(f), subUI(f) } ; la barre de lecture se met à jour 10 fois par seconde, la carte à chaque image ;
//  - Lecture : la barre de lecture (même aspect que SvLecture d'app.js : bouton, curseur, date, vitesses ½× 1× 2×), désactivée tant que la carte n'est pas prête ;
//  - gl : petits outils WebGL (programme, textures, taille du canvas à la densité de l'écran) ;
//  - Fondu : couche d'images (une par jour) mêlées en continu, pour les pages dont la carte est une suite d'images (océans, neige, planète).
(() => {
  const { html, useState, useEffect, useRef } = htmPreact;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const IPS = 1 / .42;   // jours par seconde à 1× (comme l'ancienne lecture : 0,42 s par jour)

  // d0 : position de départ (par défaut le dernier jour ; 0 pour une prévision qui part de l'analyse)
  function useHorloge(n, d0) {
    const [, maj] = useState(0), R = useRef(null);
    if (!R.current) {
      const H = R.current = { t: d0 != null ? d0 : Math.max(0, n - 1), n, v: 1, on: false, subs: new Set(), subsUI: new Set(), raf: 0, der: 0, ui: 0,
        emet() { H.subs.forEach(f => f(H.t)); },
        sub(f) { H.subs.add(f); return () => H.subs.delete(f); },
        // la barre de lecture se redessine seule, 10 fois par seconde ; la page (maj) seulement au départ, à l'arrêt et quand on choisit un jour
        subUI(f) { H.subsUI.add(f); return () => H.subsUI.delete(f); },
        pose(t) { H.t = cl(t, 0, Math.max(0, H.n - 1)); H.emet(); maj(x => x + 1); },
        stop() { H.on = false; cancelAnimationFrame(H.raf); H.raf = 0; maj(x => x + 1); },
        joue() { if (H.n < 2) return; if (H.t >= H.n - 1.001) H.t = 0; H.on = true; H.der = performance.now(); H.ui = 0; cancelAnimationFrame(H.raf);
          const f = now => { if (!H.on) return; const dt = Math.min(.1, (now - H.der) / 1000); H.der = now;   // onglet caché puis revenu : pas de saut
            H.t = Math.min(H.n - 1, H.t + dt * IPS * H.v); H.emet();
            if (H.t >= H.n - 1) { H.on = false; H.raf = 0; maj(x => x + 1); return; }
            if (now - H.ui > 100) { H.ui = now; H.subsUI.forEach(g => g()); }
            H.raf = requestAnimationFrame(f); };
          H.raf = requestAnimationFrame(f); maj(x => x + 1); },
        vitesse(v) { H.v = v; maj(x => x + 1); } };
    }
    const H = R.current;
    if (H.n !== n) { H.n = n; H.t = d0 != null ? Math.min(d0, Math.max(0, n - 1)) : Math.max(0, n - 1); H.on = false; cancelAnimationFrame(H.raf); }
    useEffect(() => () => { H.on = false; cancelAnimationFrame(H.raf); }, []);
    return H;
  }

  // barre de lecture : pret = la carte peut être animée sans à-coups ; avant, bouton « chargement » et curseur bloqués (la carte reste figée sur le dernier jour)
  // veut : lancement demandé pendant le chargement → l'animation part dès que c'est prêt ; prog : part chargée (0-1), facultatif
  // onDemande : appelé au premier clic quand rien n'est encore chargé (la page lance alors le chargement des images)
  function Lecture({ H, lab, pret, prog, onDemande }) {
    const [veut, setVeut] = useState(false), [, m] = useState(0);
    useEffect(() => H.subUI(() => m(x => x + 1)), [H]);
    useEffect(() => { if (pret && veut) { setVeut(false); H.joue(); } }, [pret, veut]);
    if (H.n < 2) return null;
    const n = H.n, i = Math.round(H.t), on = H.on, att = !pret && veut;
    const go = () => { if (!pret) { if (!veut && onDemande) onDemande(); setVeut(!veut); return; } on ? H.stop() : H.joue(); };
    const lb = att ? `Préparation de l’animation${prog != null ? ` (${Math.round(prog * 100)} %)` : ''}` : on ? 'Mettre en pause' : `Lancer l’animation des ${n} derniers jours`;
    return html`<div class="sv-lec"><button type="button" class="sv-play" aria-label=${lb} title=${lb} onClick=${go}>${att ? html`<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" class="fl-tourne"><circle cx="12" cy="12" r="9" fill="none" stroke="#13224A" stroke-width="3" stroke-dasharray="40 20" stroke-linecap="round"/></svg>`
      : on ? html`<svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1h3v10H1zM7 1h3v10H7z" fill="#13224A"/></svg>` : html`<svg width="10" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1l9 5-9 5z" fill="#13224A"/></svg>`}</button>
      <span class="sv-l0">${lab(0)}</span><input type="range" min="0" max=${n - 1} step="any" value=${H.t} disabled=${!pret} aria-label="Jour affiché" aria-valuetext=${lab(i)}
        onInput=${e => { H.stop(); H.pose(+e.target.value); }} onChange=${e => { const k = Math.round(+e.target.value); H.pose(k); }} style=${`--p:${H.t / (n - 1) * 100}%`}/><b>${att ? 'chargement…' : lab(i)}</b>
      <span class="sv-vit">${[[.5, '½×'], [1, '1×'], [2, '2×']].map(([k, t]) => html`<button type="button" aria-pressed=${H.v === k} onClick=${() => H.vitesse(k)}>${t}</button>`)}</span></div>`;
  }
  if (!document.getElementById('css-fluide')) { const s = document.createElement('style'); s.id = 'css-fluide'; s.textContent = '@keyframes fl-t{to{transform:rotate(360deg)}}.fl-tourne{animation:fl-t 1s linear infinite}.sv-lec input[type=range]:disabled{opacity:.45;cursor:default}.fl-cv{position:absolute;left:0;top:0;pointer-events:none}'; document.head.appendChild(s); }

  // ---------- WebGL ----------
  const gl = {
    ctx(cv) { return cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false }); },
    prog(g, fs) {
      const vs = '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
      const sh = (k, src) => { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
      const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, vs)); g.attachShader(p, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      const l = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
      const U = {}; const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = g.getActiveUniform(p, i); U[u.name] = g.getUniformLocation(p, u.name); }
      return { p, U };
    },
    // image → texture ; mip : mipmaps (pour lire un flou : halo) ; brut : valeurs exactes (pas de conversion de couleur)
    tex(g, im, { mip = false, brut = true, rep = false } = {}) {
      const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
      g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, brut ? g.NONE : g.BROWSER_DEFAULT_WEBGL); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
      if (mip) g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, rep ? g.REPEAT : g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return t;
    },
    image(url) { return new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im)); im.onerror = () => ko(new Error('image ' + url)); im.src = url; }); },
    // taille du canvas : celle de son cadre × densité de l'écran (plafonnée à dmax, 3 par défaut, et à ~9 Mpx) ; renvoie la densité utilisée
    taille(cv, w, h, dmax = 3) { let d = Math.min(dmax, devicePixelRatio || 1); while (w * h * d * d > 9e6 && d > 1) d -= .25; const W = Math.round(w * d), H = Math.round(h * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } cv.style.width = w + 'px'; cv.style.height = h + 'px'; return d; },
    ok: (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })()
  };

  // ---------- Fondu : images d'une suite (mêmes dimensions) mêlées en continu ----------
  // urls : une image par jour ; H : horloge ; place(d) → [[x, y, w, h], …] rectangles (px CSS) où poser l'image (plusieurs pour une carte du monde répétée) ;
  // onPret(true) quand toutes les images sont en mémoire de la carte graphique ; tant que ce n'est pas prêt, rien n'est dessiné (la page garde son image fixe dessous)
  const FS_FONDU = `#version 300 es
precision highp float; uniform sampler2D A, B; uniform float f; uniform vec4 R; uniform vec2 C, D; out vec4 o;
void main(){ vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (p - R.xy) / R.zw;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) discard;
  vec4 a = texture(A, q), b = texture(B, q); o = mix(a, b, f); if (D.y > 0.) o.a *= 1. - smoothstep(D.x, D.y, length(q - .5)); o.rgb *= o.a; }`;
  // masque : [r0, r1] fondu circulaire (fraction du côté) comme le masque CSS des cartes polaires ; visible : false (ou fonction lue à chaque image) = rien de dessiné (l'image fixe dessous se voit)
  function Fondu({ urls, H, place, w, h, onPret, cls = '', style = '', masque = null, visible = true }) {
    const vis = useRef(visible); vis.current = visible;
    const cv = useRef(null), S = useRef({}), pl = useRef(place); pl.current = place;
    useEffect(() => { const c = cv.current; if (!c || !urls.length || !gl.ok) return; const g = gl.ctx(c); if (!g) return; let fini = false; const st = S.current = { g, tx: [], pret: false };
      try { st.P = gl.prog(g, FS_FONDU); } catch (e) { console.warn('fondu', e); return; }
      Promise.all(urls.map(u => gl.image(u))).then(ims => { if (fini) return; st.tx = ims.map(im => gl.tex(g, im, { brut: false })); st.pret = true; onPret && onPret(true); dessine(); }).catch(e => console.warn('fondu', e));
      const off = H.sub(() => dessine());
      return () => { fini = true; off(); st.tx.forEach(t => g.deleteTexture(t)); st.pret = false; const ex = g.getExtension('WEBGL_lose_context'); ex && ex.loseContext(); }; }, [urls.join('|')]);
    const dim = useRef([w, h]); dim.current = [w, h];
    const dessine = () => { const st = S.current, c = cv.current; if (!st.pret || !c) return; const g = st.g, d = gl.taille(c, dim.current[0], dim.current[1]); g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      if (!(typeof vis.current === 'function' ? vis.current() : vis.current)) return;
      g.useProgram(st.P.p); const t = cl(H.t, 0, st.tx.length - 1), a = Math.floor(t), b = Math.min(st.tx.length - 1, a + 1);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, st.tx[a]); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, st.tx[b]);
      g.uniform1i(st.P.U.A, 0); g.uniform1i(st.P.U.B, 1); g.uniform1f(st.P.U.f, t - a); g.uniform2f(st.P.U.C, c.width, c.height); g.uniform2f(st.P.U.D, masque ? masque[0] : 0, masque ? masque[1] : 0);
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      (pl.current(d) || []).forEach(r => { g.uniform4f(st.P.U.R, r[0] * d, r[1] * d, r[2] * d, r[3] * d); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); });
      window.__embDraw = (window.__embDraw || 0) + 1; };
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class=${'fl-cv ' + cls} style=${style} aria-hidden="true"></canvas>`;
  }

  // ---------- Champ : une grandeur (écart de température…) sur une grille régulière, jour par jour, coloriée par la carte graphique ----------
  // meta : { cols, rows, w, h (taille d'un jour en cases), min, max (valeurs des codes 0 et 250), jours } ; atlas : 3 jours par image (rouge, vert, bleu),
  // code 255 = glace de mer (blanchie), 251-254 = pas de donnée ; la carte mêle deux jours voisins (t de l'horloge H), interpolation bilinéaire faite à la main
  // (les cases de glace ne se mélangent pas aux valeurs) ; terres d'après un masque (part de terre, bord adouci) retracé net : trait de côte d'un pixel d'écran ;
  // palette : [[valeur, '#rrggbb'], …] (interpolée comme np.interp) ; place(d) → [[x, y, w, h], …] rectangles (px CSS) où poser la grille (carte du monde répétée)
  const FS_CHAMP = `#version 300 es
precision highp float;
uniform sampler2D G, M, Pl; uniform vec4 R; uniform vec2 C, tuile, grille, pal; uniform float kA, kB, f, vmin, vmax, enrouler, sombre;
uniform vec3 cTerre, cCote, cGlace;
out vec4 o;
float code(float k, ivec2 ij){ float tu = floor(k / 3. + .01), ch = k - tu * 3.; ivec2 o0 = ivec2(int(mod(tu, grille.x)) * int(tuile.x), int(floor(tu / grille.x + .01)) * int(tuile.y));
  if (enrouler > .5) ij.x = (ij.x + int(tuile.x) * 4) % int(tuile.x); else ij.x = clamp(ij.x, 0, int(tuile.x) - 1);
  ij.y = clamp(ij.y, 0, int(tuile.y) - 1); vec4 s = texelFetch(G, o0 + ij, 0); return floor((ch < .5 ? s.r : ch < 1.5 ? s.g : s.b) * 255. + .5); }
// valeur (x) et part de glace (y) du jour k au point q (0-1 de la grille)
vec2 jour(float k, vec2 q){ vec2 p = q * tuile - .5, b = floor(p), fr = p - b; ivec2 i0 = ivec2(b);
  float v = 0., w = 0., g = 0.;
  for (int j = 0; j < 4; j++){ ivec2 d = ivec2(j % 2, j / 2); float c = code(k, i0 + d), wb = (d.x == 1 ? fr.x : 1. - fr.x) * (d.y == 1 ? fr.y : 1. - fr.y);
    if (c > 250.5) { if (c > 254.5) g += wb; } else { v += wb * (vmin + c / 250. * (vmax - vmin)); w += wb; } }
  return vec2(w > 0. ? v / w : 0., g); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (px - R.xy) / R.zw;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) discard;
  vec2 a = jour(kA, q), b = jour(kB, q), m = mix(a, b, f);
  vec3 col = texture(Pl, vec2(clamp((m.x - pal.x) / (pal.y - pal.x), 0., 1.), .5)).rgb;
  float fg = max(fwidth(m.y), 1e-4); col = mix(col, col * .3 + cGlace * .7, smoothstep(.5 - fg, .5 + fg, m.y));
  float t = texture(M, q).r, ft = max(fwidth(t), 1e-5), la = smoothstep(.5 - ft * .7, .5 + ft * .7, t), di = textureLod(M, q, 3.).r;
  float tc = 1. - smoothstep(.5, 1.3, abs(t - .5) / ft);
  if (sombre > 0.) { col = mix(col, col * sombre, la); col = mix(col, col * .35 + cCote * .65, tc); }   // terres teintées par la valeur (planète), côte foncée
  else { col = mix(col, cTerre * (1. + .22 * (1. - di)), la); col = mix(col, cCote, tc * .9); }   // terres d'une seule couleur (océans)
  o = vec4(col, 1.);
}`;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const texPal = (g, P) => { const n = 256, a = P[0][0], b = P[P.length - 1][0], d = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const v = a + (b - a) * i / (n - 1); let k = 0; while (k < P.length - 2 && v > P[k + 1][0]) k++; const [x0, c0] = P[k], [x1, c1] = P[k + 1], u = Math.max(0, Math.min(1, (v - x0) / (x1 - x0 || 1))), A = hex(c0), B = hex(c1);
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round((A[c] + (B[c] - A[c]) * u) * 255); d[i * 4 + 3] = 255; }
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, n, 1, 0, g.RGBA, g.UNSIGNED_BYTE, d);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return [t, a, b]; };
  // sombre : 0 = terres d'une couleur (couleurs.terre) ; sinon, la valeur reste visible sur les terres, assombrie de ce facteur (ex. 0,9), côte en couleurs.cote
  function Champ({ atlas, terre, meta, palette, H, place, w, h, onPret, enrouler = true, couleurs = {}, visible = true, sombre = 0 }) {
    const cv = useRef(null), S = useRef({}), pl = useRef(place); pl.current = place; const dim = useRef([w, h]); dim.current = [w, h];
    const dessine = () => { const st = S.current, c = cv.current; if (!st.pret || !c || !vis.current) return; const g = st.g, [W, Hh] = dim.current, d = gl.taille(c, W, Hh, 2), U = st.P.U;   // densité plafonnée à 2 : 8 lectures de la grille par pixel
      g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(st.P.p);
      [[st.G, 'G'], [st.M, 'M'], [st.Pl[0], 'Pl']].forEach(([x, nm], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(U[nm], i); });
      const n = meta.jours.length, t = cl(H.t, 0, n - 1), kA = Math.floor(t), kB = Math.min(n - 1, kA + 1);
      g.uniform2f(U.C, c.width, c.height); g.uniform2f(U.tuile, meta.w, meta.h); g.uniform2f(U.grille, meta.cols, meta.rows); g.uniform2f(U.pal, st.Pl[1], st.Pl[2]);
      g.uniform1f(U.kA, kA); g.uniform1f(U.kB, kB); g.uniform1f(U.f, t - kA); g.uniform1f(U.vmin, meta.min); g.uniform1f(U.vmax, meta.max); g.uniform1f(U.enrouler, enrouler ? 1 : 0); g.uniform1f(U.sombre, sombre);
      g.uniform3fv(U.cTerre, hex(couleurs.terre || '#1E2A44')); g.uniform3fv(U.cCote, hex(couleurs.cote || '#8A97AE')); g.uniform3fv(U.cGlace, hex(couleurs.glace || '#DDE7F1'));
      (pl.current(d) || []).forEach(r => { const x0 = Math.max(0, Math.floor(r[0] * d)), y0 = Math.max(0, Math.floor(r[1] * d)), x1 = Math.min(c.width, Math.ceil((r[0] + r[2]) * d)), y1 = Math.min(c.height, Math.ceil((r[1] + r[3]) * d));
        if (x1 <= x0 || y1 <= y0) return; g.enable(g.SCISSOR_TEST); g.scissor(x0, c.height - y1, x1 - x0, y1 - y0);
        g.uniform4f(U.R, r[0] * d, r[1] * d, r[2] * d, r[3] * d); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.SCISSOR_TEST); });
      window.__embDraw = (window.__embDraw || 0) + 1; };
    const vis = useRef(visible); vis.current = visible;
    useEffect(() => { const c = cv.current, g = c && gl.ok && gl.ctx(c); if (!g) { onPret && onPret(false); return; } let fini = false; const st = S.current = { g, pret: false };
      try { st.P = gl.prog(g, FS_CHAMP); } catch (e) { console.warn('champ', e); onPret && onPret(false); return; }
      Promise.all([gl.image(atlas), gl.image(terre)]).then(([a, m]) => { if (fini) return;
        st.G = gl.tex(g, a); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
        st.M = gl.tex(g, m, { mip: true, rep: enrouler }); st.Pl = texPal(g, palette); st.pret = true; dessine(); onPret && onPret(true); })
        .catch(e => { console.warn('champ', e); if (!fini) onPret && onPret(false); });
      const off = H.sub(dessine);
      return () => { fini = true; off(); [st.G, st.M, st.Pl && st.Pl[0]].forEach(x => x && g.deleteTexture(x)); st.pret = false; const ex = g.getExtension('WEBGL_lose_context'); ex && ex.loseContext(); }; }, [atlas]);
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class="fl-cv" style=${visible ? '' : 'visibility:hidden'} aria-hidden="true"></canvas>`;
  }

  // ---------- cadrage de départ : le plus grand carré (image de côté S posée en l, t) dont TOUTES les cases du sujet (fractions [x0, y0, x1, y1] de l'image)
  // tiennent dans la zone libre [x0, y0, x1, y1] (px) sans passer sous les rectangles occupés (titre, boutons, fiche, légende), avec une marge mg ; même règle que Banquise
  const CADR = new Map();
  function cadrage(cases, zone, occ, mg = 14) { const k = JSON.stringify([cases.length, cases[0], cases[cases.length - 1], zone, occ, mg]); if (CADR.has(k)) return CADR.get(k);
    const bx = [Math.min(...cases.map(q => q[0])), Math.min(...cases.map(q => q[1])), Math.max(...cases.map(q => q[2])), Math.max(...cases.map(q => q[3]))], [x0, y0, x1, y1] = zone, R = occ.map(q => [q[0] - mg, q[1] - mg, q[2] + mg, q[3] + mg]);
    let res = null;
    for (let S = Math.min((x1 - x0 - 2 * mg) / (bx[2] - bx[0]), (y1 - y0 - 2 * mg) / (bx[3] - bx[1])); S > 120 && !res; S *= .97) {
      const lmin = x0 + mg - bx[0] * S, lmax = x1 - mg - bx[2] * S, tmin = y0 + mg - bx[1] * S, tmax = y1 - mg - bx[3] * S;
      if (lmin > lmax + .5 || tmin > tmax + .5) continue;
      const lp = cl((x0 + x1) / 2 - S * (bx[0] + bx[2]) / 2, lmin, lmax), tp = cl((y0 + y1) / 2 - S * (bx[1] + bx[3]) / 2, tmin, tmax), cand = [[lp, tp]];
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) cand.push([lmin + (lmax - lmin) * i / 12, tmin + (tmax - tmin) * j / 12]);
      cand.sort((a, b) => Math.hypot(a[0] - lp, a[1] - tp) - Math.hypot(b[0] - lp, b[1] - tp));
      for (const [l, t] of cand) if (!cases.some(q => { const a0 = l + q[0] * S, b0 = t + q[1] * S, a1 = l + q[2] * S, b1 = t + q[3] * S; return R.some(r => a0 < r[2] && a1 > r[0] && b0 < r[3] && b1 > r[1]); })) { res = { l, t, S }; break; } }
    if (!res) { const S = Math.max(160, Math.min(x1 - x0, y1 - y0)); res = { l: (x0 + x1 - S) / 2, t: (y0 + y1 - S) / 2, S }; }
    if (CADR.size > 60) CADR.clear(); CADR.set(k, res); return res; }
  // cases d'un disque de rayon r (fraction du côté) centré dans l'image, sur une grille n × n
  const disque = (r, n = 24) => { const c = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.hypot((j + .5) / n - .5, (i + .5) / n - .5) < r) c.push([j / n, i / n, (j + 1) / n, (i + 1) / n]); return c; };

  window.EMB_FLUIDE = { useHorloge, Lecture, gl, Fondu, Champ, IPS, cadrage, disque };
})();
