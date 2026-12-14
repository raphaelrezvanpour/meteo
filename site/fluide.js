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

  function useHorloge(n) {
    const [, maj] = useState(0), R = useRef(null);
    if (!R.current) {
      const H = R.current = { t: Math.max(0, n - 1), n, v: 1, on: false, subs: new Set(), subsUI: new Set(), raf: 0, der: 0, ui: 0,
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
    if (H.n !== n) { H.n = n; H.t = Math.max(0, n - 1); H.on = false; cancelAnimationFrame(H.raf); }
    useEffect(() => () => { H.on = false; cancelAnimationFrame(H.raf); }, []);
    return H;
  }

  // barre de lecture : pret = la carte peut être animée sans à-coups ; avant, bouton « chargement » et curseur bloqués (la carte reste figée sur le dernier jour)
  // veut : lancement demandé pendant le chargement → l'animation part dès que c'est prêt ; prog : part chargée (0-1), facultatif
  function Lecture({ H, lab, pret, prog }) {
    const [veut, setVeut] = useState(false), [, m] = useState(0);
    useEffect(() => H.subUI(() => m(x => x + 1)), [H]);
    useEffect(() => { if (pret && veut) { setVeut(false); H.joue(); } }, [pret, veut]);
    if (H.n < 2) return null;
    const n = H.n, i = Math.round(H.t), on = H.on, att = !pret && veut;
    const go = () => { if (!pret) { setVeut(!veut); return; } on ? H.stop() : H.joue(); };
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
    // taille du canvas : celle de son cadre × densité de l'écran (plafonnée à 3, et à ~9 Mpx) ; renvoie la densité utilisée
    taille(cv, w, h) { let d = Math.min(3, devicePixelRatio || 1); while (w * h * d * d > 9e6 && d > 1) d -= .25; const W = Math.round(w * d), H = Math.round(h * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } cv.style.width = w + 'px'; cv.style.height = h + 'px'; return d; },
    ok: (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })()
  };

  // ---------- Fondu : images d'une suite (mêmes dimensions) mêlées en continu ----------
  // urls : une image par jour ; H : horloge ; place(d) → [[x, y, w, h], …] rectangles (px CSS) où poser l'image (plusieurs pour une carte du monde répétée) ;
  // onPret(true) quand toutes les images sont en mémoire de la carte graphique ; tant que ce n'est pas prêt, rien n'est dessiné (la page garde son image fixe dessous)
  const FS_FONDU = `#version 300 es
precision highp float; uniform sampler2D A, B; uniform float f; uniform vec4 R; uniform vec2 C; out vec4 o;
void main(){ vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (p - R.xy) / R.zw;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) discard;
  vec4 a = texture(A, q), b = texture(B, q); o = mix(a, b, f); o.rgb *= o.a; }`;
  function Fondu({ urls, H, place, w, h, onPret, cls = '', style = '' }) {
    const cv = useRef(null), S = useRef({}), pl = useRef(place); pl.current = place;
    useEffect(() => { const c = cv.current; if (!c || !urls.length || !gl.ok) return; const g = gl.ctx(c); if (!g) return; let fini = false; const st = S.current = { g, tx: [], pret: false };
      try { st.P = gl.prog(g, FS_FONDU); } catch (e) { console.warn('fondu', e); return; }
      Promise.all(urls.map(u => gl.image(u))).then(ims => { if (fini) return; st.tx = ims.map(im => gl.tex(g, im, { brut: false })); st.pret = true; onPret && onPret(true); dessine(); }).catch(e => console.warn('fondu', e));
      const off = H.sub(() => dessine());
      return () => { fini = true; off(); st.tx.forEach(t => g.deleteTexture(t)); st.pret = false; onPret && onPret(false); }; }, [urls.join('|')]);
    const dessine = () => { const st = S.current, c = cv.current; if (!st.pret || !c) return; const g = st.g, d = gl.taille(c, w, h); g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      g.useProgram(st.P.p); const t = cl(H.t, 0, st.tx.length - 1), a = Math.floor(t), b = Math.min(st.tx.length - 1, a + 1);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, st.tx[a]); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, st.tx[b]);
      g.uniform1i(st.P.U.A, 0); g.uniform1i(st.P.U.B, 1); g.uniform1f(st.P.U.f, t - a); g.uniform2f(st.P.U.C, c.width, c.height);
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      (pl.current(d) || []).forEach(r => { g.uniform4f(st.P.U.R, r[0] * d, r[1] * d, r[2] * d, r[3] * d); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); });
      window.__embDraw = (window.__embDraw || 0) + 1; };
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class=${'fl-cv ' + cls} style=${style} aria-hidden="true"></canvas>`;
  }

  window.EMB_FLUIDE = { useHorloge, Lecture, gl, Fondu, IPS };
})();
