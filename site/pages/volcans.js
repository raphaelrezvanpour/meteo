// page de suivi « Volcans » (#volcans, séparée de Séismes le 16/12 à la demande de Raph : les volcans se regardent à l'échelle du monde, les séismes d'abord autour de soi)
// données : d/seismes/jour.json « volcans » (outils/seismes.py : Smithsonian Global Volcanism Program, éruptions en cours et rapport hebdomadaire Smithsonian/USGS)
// carte plein cadre (disposition B, comme Séismes et Cyclones) : même fond vectoriel img/seismes-fond.json ; panneau d'infos à droite (ordinateur), tiroir (mobile)
(window.EMB_PAGES = window.EMB_PAGES || {}).volcans = E => {
  const { html, useState, useEffect, useRef, NB, fr, useMob, StBloc, StTab, StComp } = E;
  // <kit p3> petit kit mobile commun aux pages pollens, cyclones, séismes, crues (même code dans les quatre fichiers)
  const xk = (() => {
    const { html, useState, useEffect } = E;
    const KCSS = `.xk-bl{margin:0 -10px}.xk-g svg{display:block;touch-action:pan-y;-webkit-user-select:none;user-select:none}
.xk-fi{margin-top:2px}.xk-f{border-top:1px solid #E6E2DA;padding:10px 0 11px}.xk-ft{display:flex;justify-content:space-between;align-items:center;gap:10px;font-weight:700;font-size:14.5px;line-height:1.3;color:#13224A}.xk-fn{min-width:0}.xk-fd{flex:none;font-weight:400}.xk-fs{font-size:12.5px;color:#5B6680;margin-top:3px;line-height:1.4}
.xk-fv{display:flex;flex-wrap:wrap;gap:5px 18px;margin-top:7px;font-size:13.5px;color:#13224A;font-variant-numeric:tabular-nums}.xk-fv>span{display:inline-flex;align-items:baseline;gap:6px}.xk-fv i{font-style:normal;color:#5B6680;font-size:12px}
.xk-fv.xk-gr{display:grid;grid-template-columns:repeat(var(--xk-c,4),minmax(0,1fr));gap:8px 8px}.xk-fv.xk-gr>span{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0}
.xk-more{display:block;width:100%;margin-top:6px;border:1px solid #E6E2DA;background:#fff;border-radius:10px;padding:10px 12px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.xk-cm{position:relative;width:100%}.xk-cmv{position:relative}.xk-cms{width:0;min-width:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}.xk-cms::-webkit-scrollbar{display:none}.xk-cms .st-fs{display:none}.xk-cms .st-cw{border-radius:0}
.xk-sa{display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#0E1A33;color:#D6DEEA;font-size:12px;padding:8px 12px 2px}.xk-sa button{border:1px solid rgba(255,255,255,.28);background:transparent;color:#fff;border-radius:999px;padding:4px 10px;font:600 12px Geist,system-ui,sans-serif;cursor:pointer}.xk-sa .xk-gl{margin-right:2px}`;
    const css = () => { if (!document.getElementById('css-xk')) { const s = document.createElement('style'); s.id = 'css-xk'; s.textContent = KCSS; document.head.appendChild(s); } };
    // largeur réelle d'un bloc (ref de rappel : marche même si le bloc apparaît plus tard)
    // si EMB fournit déjà le kit (useW, useLecture, ticks), on s'en sert ; sinon code local
    const useW = E.useW && E.useRef ? () => { const r = E.useRef(null), w = E.useW(r); return [r, w, r.current]; } : () => { const [el, setEl] = useState(null), [w, setW] = useState(0); useEffect(() => { if (!el) return; setW(Math.round(el.clientWidth)); if (!window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(el); return () => o.disconnect(); }, [el]); return [setEl, w, el]; };
    // lecture au doigt : index du point touché, d'après la position horizontale
    const useLect = E.useLecture ? (n, x0, x1) => { const [x, ev] = E.useLecture(), i = x == null || n < 1 || x1 <= x0 ? null : Math.max(0, Math.min(n - 1, Math.round((x - x0) / (x1 - x0) * (n - 1)))); return [i, ev]; } : (n, x0, x1) => { const [i, setI] = useState(null);
      const at = e => { const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left; if (n < 1 || x1 <= x0) return; setI(Math.max(0, Math.min(n - 1, Math.round((x - x0) / (x1 - x0) * (n - 1))))); };
      return [i, { onPointerDown: at, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) at(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setI(null); } }, setI]; };
    // ligne verticale + bulle (lignes : [texte, {b: gras, c: couleur, t: taille}])
    const Bulle = ({ x, W, y0, y1, lignes, top = 6 }) => { const ls = lignes.filter(l => l && l[0] !== '' && l[0] != null), lh = l => (l[1] && l[1].t) || 13;
      const bw = Math.min(W - 8, Math.max(...ls.map(l => String(l[0]).length * lh(l) * .56)) + 22), bh = ls.reduce((s, l) => s + lh(l) + 5, 0) + 12;
      const bx = x + 10 + bw <= W - 2 ? x + 10 : Math.max(2, x - 10 - bw); let yy = top + 8;
      return html`<g pointer-events="none"><line x1=${x} x2=${x} y1=${y0} y2=${y1} stroke="#13224A" stroke-opacity=".55" stroke-dasharray="3 3"/>
        <rect x=${bx} y=${top} width=${bw} height=${bh} rx="9" fill="#fff" fill-opacity=".97" stroke="#DCD6CA" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.16))"/>
        ${ls.map(l => { const o = l[1] || {}; yy += lh(l) + 5; return html`<text x=${bx + 11} y=${yy - 5} font-size=${lh(l)} font-weight=${o.b ? 700 : 400} fill=${o.c || '#13224A'}>${l[0]}</text>`; })}</g>`; };
    // graduations « rondes » entre lo et hi (environ n)
    const ticks = E.ticks || ((n, lo, hi) => { const brut = (hi - lo) / Math.max(1, n), m = Math.pow(10, Math.floor(Math.log10(brut || 1))), pas = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= brut) || brut, t = []; for (let v = Math.ceil(lo / pas - 1e-9) * pas; v <= hi + 1e-9; v += pas) t.push(+v.toFixed(6)); return t; });
    // étiquettes [{x, w}] : on garde celles qui ne touchent pas la précédente
    const sansChev = (labs, gap = 6) => { let fin = -1e9; return labs.map(l => { const ok = l.x - l.w / 2 >= fin + gap; if (ok) fin = l.x + l.w / 2; return ok; }); };
    // tableau en fiches (mobile) : t nom, d à droite, s sous-titre, v [[libellé, valeur]], grille = nb de colonnes
    function Fiches({ items, max = 8, grille }) { const [tout, setTout] = useState(false); css(); const vis = tout ? items : items.slice(0, max);
      return html`<div class="xk-fi">${vis.map(it => html`<div class="xk-f"><div class="xk-ft"><span class="xk-fn">${it.t}</span>${it.d != null && it.d !== '' && html`<span class="xk-fd">${it.d}</span>`}</div>${it.s && html`<div class="xk-fs">${it.s}</div>`}${it.v && it.v.length > 0 && html`<div class=${'xk-fv' + (grille ? ' xk-gr' : '')} style=${grille ? `--xk-c:${grille}` : ''}>${it.v.filter(Boolean).map(([l, x]) => html`<span><i>${l}</i>${x}</span>`)}</div>`}${it.x}</div>`)}
        ${items.length > max && html`<button type="button" class="xk-more" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; }
    // carte : sur mobile, une carte trop basse est recadrée (hauteur ≈ 0,92 × largeur) et défile à l'horizontale, centrée sur cx
    function CarteM(p) { const { mob, ratio, cx = .5, sauts = [], toggles = [], leg, anim, titre } = p, [ref, W, el] = useW(), [pl, setPl] = useState(false);
      const H = Math.round(Math.max(260, Math.min(W * .92, 520))), iw = Math.round(H / ratio), rec = mob && ratio < .86;
      const va = (c, lisse) => { if (el && W) el.scrollTo({ left: Math.max(0, Math.min(iw - W, c * iw - W / 2)), behavior: lisse && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
      useEffect(() => { if (rec) va(cx, false); }, [el, W, iw, cx, rec]);
      if (!rec) return html`<${E.StCarte} ...${p}/>`;
      css();
      return html`<div class="st-cw xk-cm"><div class="xk-cmv"><div class="xk-cms" ref=${ref} style=${`height:${H}px`}><div style=${`width:${iw}px;height:${H}px`}>${W > 0 && html`<${E.StCarte} ...${p} src=${p.srcHd || p.src} toggles=${[]} leg=${null} anim=${null}/>`}</div></div>
        ${toggles.length > 0 && html`<div class="st-tl">${toggles.map(t => html`<${E.StTog} ...${t}/>`)}</div>`}
        <button type="button" class="st-fs" onClick=${() => setPl(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/></svg>Plein écran</button></div>
        ${(p.glisse !== false || sauts.length > 0) && html`<div class="xk-sa"><span class="xk-gl">↔ Faites glisser la carte</span>${sauts.map(s => html`<button type="button" onClick=${() => va(s.x, true)}>${s.lab}</button>`)}</div>`}
        ${leg && html`<div class="st-legm">${leg}</div>`}
        ${anim && anim.n > 1 && html`<${E.SvLecture} ...${anim}/>`}
        ${pl && (() => { const Hp = Math.round(Math.max(300, Math.min(innerHeight - 150, innerWidth * 1.25, 760))), wp = Math.round(Hp / ratio);
          return html`<${E.SvPlein} titre=${titre} close=${() => setPl(false)}><div class="xk-cms" style=${`height:${Hp}px`} ref=${e => { if (e && !e._xk) { e._xk = 1; const f = () => { e.scrollLeft = Math.max(0, cx * wp - e.clientWidth / 2); }; f(); requestAnimationFrame(f); setTimeout(f, 120); } }}><div style=${`width:${wp}px;height:${Hp}px`}><${E.StCarte} ...${p} src=${p.srcHd || p.src} anim=${null} plein=${true}/></div></div>${leg && html`<div class="st-legm">${leg}</div>`}</${E.SvPlein}>`; })()}</div>`; }
    return { css, useW, useLect, Bulle, ticks, sansChev, Fiches, CarteM };
  })();
  // </kit p3>
  const ok = v => v != null && v !== '' && isFinite(v);
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const d1 = v => ok(v) ? fr((+v).toFixed(1)) : '—';
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const useW = xk.useW, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  // ---------- heures : à l'heure de l'appareil de chacun (la page sert toute la francophonie, pas seulement l'heure de Paris) ----------
  const loc = ms => { const d = new Date(ms); return { j: JOURS[d.getDay()], d: d.getDate(), mo: d.getMonth(), y: d.getFullYear(), h: d.getHours(), mi: d.getMinutes() }; };
  const minuit = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const hm = p => `${p.h}${NB}h${NB}${String(p.mi).padStart(2, '0')}`;
  const dateC = (ms, an) => { const p = loc(ms); return `${p.d === 1 ? '1er' : p.d} ${MOISA[p.mo]}${an ? ` ${p.y}` : ''}`; };
  const dateL = (ms, an = true) => { const p = loc(ms); return `${p.d === 1 ? '1er' : p.d} ${MOIS[p.mo]}${an ? ` ${p.y}` : ''}`; };
  // « ce matin à 8 h 01 », « hier à 23 h 13 », « mercredi à 15 h 49 », « le 2 décembre »
  const quand = (ms, now) => { const p = loc(ms), dj = Math.round((minuit(now) - minuit(ms)) / 864e5);
    if (dj <= 0) return `${p.h < 6 ? 'cette nuit' : p.h < 12 ? 'ce matin' : p.h < 18 ? 'cet après-midi' : 'ce soir'} à ${hm(p)}`;
    if (dj === 1) return `hier à ${hm(p)}`; if (dj < 7) return `${p.j} à ${hm(p)}`; return `le ${dateL(ms, p.y !== loc(now).y)}`; };
  const RAD = Math.PI / 180;
  const km = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
  const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
  const dir = (V, la, lo) => { const y = Math.sin((lo - V.lo) * RAD) * Math.cos(la * RAD), x = Math.cos(V.la * RAD) * Math.sin(la * RAD) - Math.sin(V.la * RAD) * Math.cos(la * RAD) * Math.cos((lo - V.lo) * RAD); return DIRS[Math.round(((Math.atan2(y, x) / RAD + 360) % 360) / 45) % 8]; };
  const kmR = d => d < 10 ? '<' + NB + '10' : String(Math.round(d / (d < 100 ? 5 : 10)) * (d < 100 ? 5 : 10));
  const ouV = (V, e) => { const d = km(V.la, V.lo, e.la, e.lo); return d < 10 ? `à moins de 10${NB}km de ${V.nom}` : `à ${kmR(d)}${NB}km ${dir(V, e.la, e.lo)} de ${V.nom}`; };
  // ---------- le fond de carte vectoriel (site/img/seismes-fond.json) : terres, frontières, limites des plaques ----------
  let FOND = null, FONDP = null;
  const chargeFond = () => FONDP || (FONDP = fetch('img/seismes-fond.json').then(r => { if (!r.ok) throw new Error('fond ' + r.status); return r.json(); }).then(j => (FOND = j)).catch(e => { FONDP = null; throw e; }));
  // chemins SVG dans le repère de base : P(lon, lat) → [x, y] ; coupés là où un tracé saute (passage de 180°)
  let BASEK = null, BASEV = null; const baseDe = (k, f) => BASEK === k ? BASEV : (BASEV = f(), BASEK = k, BASEV);   // chemins gardés tant que la vue ne change pas
  // le fond est peint dans un canevas (bien plus fluide qu'un grand tracé SVG redessiné à chaque image du geste) ; traits d'épaisseur constante à tous les zooms
  function FondC({ B, vw, W, H, n, W1, Hb, rep, mob }) {
    const c = useRef(null), cache = useRef(null);
    useEffect(() => { const cv = c.current; if (!cv || !B) return; const r = Math.min(3, window.devicePixelRatio || 1), cw = Math.round(W * r), ch = Math.round(H * r);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch);
      if (!B.p2) B.p2 = { terre: new Path2D(B.terre), front: new Path2D(B.front), plaq: new Path2D(B.plaq) };
      const peint = (g, s, tx, ty) => { g.setTransform(r * s, 0, 0, r * s, r * tx, r * ty);
        g.fillStyle = '#2B3A5C'; g.fill(B.p2.terre, 'evenodd'); g.lineJoin = 'round'; g.lineWidth = (mob ? .7 : .8) / s; g.strokeStyle = '#7080A0'; g.stroke(B.p2.terre);
        g.lineWidth = .7 / s; g.strokeStyle = 'rgba(111,130,172,.75)'; g.stroke(B.p2.front);
        if (rep) { g.lineWidth = 1.1 / s; g.strokeStyle = 'rgba(231,182,99,.5)'; g.stroke(B.p2.plaq); } };
      // vue monde : une copie de la Terre peinte une fois par niveau de zoom, puis simplement recopiée pendant qu'on fait glisser la carte
      const K = n > 1 ? `${vw.s.toFixed(4)}|${rep}|${W1.toFixed(1)}|${Hb}|${r}|${B.terre.length}` : null, ok2 = K && W1 * r * Hb * vw.s * r < 9e6;
      if (ok2 && (!cache.current || cache.current.k !== K)) { clearTimeout(cache.current && cache.current.t); const t = setTimeout(() => { try {
        const o = document.createElement('canvas'); o.width = Math.ceil(W1 * r); o.height = Math.ceil(Hb * vw.s * r); peint(o.getContext('2d'), vw.s, 0, 0); cache.current = { k: K, o, t: 0 }; } catch (e) { /* mémoire : on peint directement */ } }, 140);
        cache.current = { k: cache.current && cache.current.k, o: cache.current && cache.current.o, t, attente: K }; }
      for (let k = 0; k < n; k++) { if (n > 1 && (vw.x + k * W1 > W || vw.x + (k + 1) * W1 < 0)) continue;   // copie hors de l'écran (vue monde)
        if (ok2 && cache.current && cache.current.k === K && cache.current.o) { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(cache.current.o, Math.round(r * (vw.x + k * W1)), Math.round(r * vw.y)); }
        else peint(x, vw.s, vw.x + k * W1, vw.y); } });
    useEffect(() => () => clearTimeout(cache.current && cache.current.t), []);
    return html`<canvas ref=${c} aria-hidden="true" style=${`position:absolute;left:0;top:0;width:${W}px;height:${H}px`}></canvas>`;
  }
  const chemins = (F, P, saut) => { const u = F.unite || .01, un = (L, ferme) => { let s = ''; for (const a of L) { let x = a[0], y = a[1], q = P(x * u, y * u), prev = q; s += `M${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
        for (let i = 2; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; q = P(x * u, y * u); s += `${Math.abs(q[0] - prev[0]) > saut ? 'M' : 'L'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; prev = q; } if (ferme) s += 'Z'; } return s; };
    return { terre: un(F.terre, true), front: un(F.frontieres, false), plaq: un(F.plaques, false) }; };
  const CSS = `.vo{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.vo-map{position:relative;overflow:hidden;background:#13213F}
.vo-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.vo-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.vo-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.vo-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.vo-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.vo-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.vo-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#58C4A4;flex:none}.vo-p1 i{background:#F6A54C}.vo-p2 i{background:#E5612A}
.vo-top{position:absolute;z-index:2;display:flex;flex-direction:column;align-items:flex-start;pointer-events:none}.vo-top>*{pointer-events:auto}
.vo-d .vo-top{left:max(24px,calc((100vw - 1240px)/2));top:20px;right:470px;gap:12px}
.vo-sw{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.vo-sw button{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.vo-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.vo-sw i{display:block;width:9px;height:9px;border-radius:50%}.vo-sw .vo-sep{width:1px;height:22px;background:rgba(255,255,255,.25);margin:0 2px}
.vo-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:16px;width:384px;max-height:calc(100% - 84px);z-index:3;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.vo-sb{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;align-items:center;gap:6px 18px;padding:7px max(16px,calc((100vw - 1240px)/2));min-height:52px;box-sizing:border-box;background:rgba(9,18,36,.9);color:#C8D2E2;font-size:12.5px}.vo-sb b{color:#fff;font-weight:600}.vo-sbt{display:flex;flex-wrap:wrap;gap:2px 18px;align-items:center;min-width:0;flex:1}
.vo-lg{display:inline-flex;flex-wrap:wrap;align-items:center;gap:3px 10px}.vo-lg span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.vo-lg i{display:block;width:9px;height:9px;border-radius:50%}.vo-lg .vo-tri{width:0;height:0;border-radius:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid #FF6A3D}.vo-lg .vo-pq{width:16px;height:0;border-top:2px solid rgba(231,182,99,.8);border-radius:0}
.vo-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.vo-ge:active{cursor:grabbing}.vo-ge svg{position:absolute;left:0;top:0;display:block}
.vo-ou{display:flex;align-items:center;gap:6px;flex:none}.vo-ob,.vo-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);color:#fff;cursor:pointer;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.vo-ob{width:36px;padding:0}.vo-ens{padding:0 13px}.vo-ob:hover,.vo-ens:hover{background:rgba(25,40,70,.92)}.vo-ob[aria-pressed=true]{background:#fff;color:#13224A}
.vo-rp{padding:0 12px 0 10px}.vo-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}
.vo-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;white-space:nowrap}
.vo-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.vo-vide{position:absolute;z-index:2;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(420px,calc(100% - 40px));padding:14px 18px;border-radius:12px;background:rgba(8,16,33,.88);color:#fff;font-size:14.5px;line-height:1.45;text-align:center}
.vo-bg{position:absolute;left:0;right:0;bottom:0;z-index:1;pointer-events:none;background:linear-gradient(0deg,rgba(8,16,33,.9) 0%,rgba(8,16,33,.72) 55%,rgba(8,16,33,0))}
.vo-m .vo-top{left:14px;right:14px;top:10px;gap:3px}.vo-m .vo-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.vo-m .vo-ti h1{font-size:22px;line-height:1.15;white-space:nowrap}.vo-m .vo-ti p{margin:0;font-size:12.5px;white-space:nowrap}.vo-m .vo-gr{height:120px}
.vo-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.vo-un.vo-unl{white-space:normal}.vo-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.vo-un i.vo-p1{background:#F6A54C}.vo-un i.vo-p2{background:#E5612A}
.vo-bas{position:absolute;left:0;right:0;z-index:3;display:flex;align-items:center;gap:8px;padding:0 12px 0 14px}.vo-rub{flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.vo-rub::-webkit-scrollbar{display:none}.vo-m .vo-sw{flex-wrap:nowrap}.vo-m .vo-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.vo-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.vo-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.vo-lgm{margin:0;padding:0 16px 16px;font-size:12px;color:#5B6680;line-height:1.5}.vo-lgm .vo-lg span{color:#13224A}
.vo-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.vo-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.vo-nm h2{margin:0;font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.vo-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:4px;line-height:1.4}
.vo-mg{display:flex;align-items:center;gap:12px}.vo-mg b{display:inline-flex;align-items:baseline;gap:4px;border-radius:12px;padding:6px 12px;font:700 26px/1 Geist,system-ui,sans-serif}.vo-mg b small{font-size:13px;font-weight:600}.vo-mg span{font-size:13.5px;line-height:1.35;color:#13224A}
.vo-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.vo-dl div{min-width:0}.vo-dl dt{font-size:12px;color:#5B6680}.vo-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.vo-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.vo-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4;background:#EEF3FA;color:#13224A}.vo-mn b{display:block;font-size:14px;color:#2563C9}.vo-mn.vo-av{background:#FFF0DB}.vo-mn.vo-av b{color:#8A4B00}
.vo-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.vo-hi{margin:0;padding:0;list-style:none;font-size:13.5px}.vo-hi li{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #E6E2DA;padding:6px 0}.vo-hi li span:last-child{color:#5B6680;font-variant-numeric:tabular-nums}.vo-ln{display:flex;flex-direction:column;gap:6px;margin-top:12px;font-size:13.5px}.vo-ln a{color:#2563C9;font-weight:600;text-decoration:none}.vo-ln a:hover{text-decoration:underline}.vo-zv{margin-top:12px;align-self:flex-start;height:34px;padding:0 14px;border:1px solid #C9D3E3;border-radius:17px;background:#fff;color:#13224A;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.vo-zv:hover{background:#F1F4F9}.vo-src a{color:#13224A}.vo-x{border:0;background:none;padding:0;font:600 13px Geist,system-ui,sans-serif;color:#2563C9;cursor:pointer;text-align:left}
.vo-ph{margin:0;font:700 21px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.01em;color:#13224A}.vo-ok{color:#1D6B43}.vo-mu{color:#5B6680}
.vo-ry{display:flex;gap:6px;flex-wrap:wrap}.vo-ry button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.vo-ry button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.vo-li{margin:0;padding:0;list-style:none;font-size:13.5px}.vo-li li{display:flex;align-items:center;gap:10px;border-top:1px solid #E6E2DA;padding:8px 0}.vo-li li>span:nth-child(2){flex:1;min-width:0;line-height:1.35}.vo-li li em{font-style:normal;color:#5B6680;font-size:12.5px;display:block}.vo-li button{all:unset;cursor:pointer}
.se-histo svg{display:block}.se-row{display:flex;gap:16px;align-items:stretch}.se-row>*{flex:1;min-width:0}.se-row>.se-l{flex:1.5}.se-row2{align-items:flex-start}.se-row2>.se-l{flex:1.2}
.se-mu{color:#5B6680}.se-p{margin:0;font-size:12.5px;color:#5B6680}.se-h{color:#5B6680;font-size:12.5px;font-weight:400}
.se-ch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.se-ch>span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.se-ch i{display:block;width:8px;height:8px;border-radius:50%}.se-ch em{font-style:normal;color:#5B6680}
.se-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}
.se-ech{display:block;max-width:560px;margin-top:8px}.se-ech>span{display:flex;align-items:center;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;font-size:13px}.se-av{margin:0 0 12px;font-size:13px;color:#8A4B0F;background:#FFF4E0;border:1px solid #F5D9A8;border-radius:10px;padding:8px 12px}
.se-tw .st-tab th:nth-child(3),.se-tw .st-tab td:nth-child(3){padding-left:14px}.se-lk{all:unset;cursor:pointer;text-decoration:underline;text-decoration-color:#C9C2B5;text-underline-offset:3px}
.vo-tg{display:block;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid #FF5A36;border-radius:0!important;background:none!important}.vo-tg.vo-ag{border-bottom-color:#F6C35A}
.vo-nv{display:inline-block;width:9px;height:9px;border-radius:50%!important;border:2px solid #fff;background:none!important;box-sizing:border-box}
.vo-bu{position:absolute;z-index:5;pointer-events:none;background:#fff;color:#13224A;border-radius:10px;padding:8px 11px;font-size:12.5px;line-height:1.35;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:240px}.vo-bu b{display:block;font-size:14px}.vo-bu i{font-style:normal;color:#5B6680}
.vo-et{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:600}.vo-et.vo-e{background:#FFE4DC;color:#A3321B}.vo-et.vo-a{background:#FFF1CC;color:#7A5200}.vo-et.vo-c{background:#E3F3EA;color:#1D6B43}
.vo-chips{display:flex;flex-wrap:wrap;gap:6px}.vo-chips a,.vo-chips span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px;color:#13224A;text-decoration:none;background:#fff}.vo-chips i{display:block;width:8px;height:8px;border-radius:50%}.vo-chips em{font-style:normal;color:#5B6680}
@media (max-width:899px){.se-row{flex-direction:column;gap:14px}.se-row>*{width:100%;box-sizing:border-box}.se-tw .st-tab{min-width:560px}.se-tw .st-tab th,.se-tw .st-tab td{padding-right:8px}.vo-fi{padding:12px 16px 16px}.vo-nm h2{font-size:24px}.vo-ph{font-size:19px}}`;
  const css = () => { if (!document.getElementById('css-volcans')) { const s = document.createElement('style'); s.id = 'css-volcans'; s.textContent = CSS; document.head.appendChild(s); } };
  // ---------- déplacement et zoom de la carte du haut (même code que la page Cyclones) ----------
  // pointeurs suivis dans une Map et capturés, pincement à deux doigts autour du point milieu, fin du pincement = le doigt restant continue de déplacer ;
  // vue v = { s : zoom, x, y : décalage en px } : un point p de la carte de base est dessiné en p × s + (x, y) ; borne(v) garde la carte dans le cadre
  // téléphone : en vue d'ensemble, un doigt déplace à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et + ; double clic ou double toucher : ×2
  const PINCE = 'emb-cy-pince';   // même clé que Cyclones : déjà zoomé une fois sur une carte de suivi, l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, zoomeA = 1 }) {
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
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - zoomeA) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="vo-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="vo-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      ${outils(html`${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="vo-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="vo-ai">Pincez pour zoomer</span>`}`)}
      ${aide && html`<div class="vo-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }
  // étiquettes : à droite, à gauche, dessous ou dessus du point, là où elles ne touchent ni une autre étiquette ni un autre point, et restent dans la zone libre
  // (jamais sous le titre, le ruban, la fiche ou la légende) ; sinon le texte court, sinon rien (le point reste)
  const placeEti = (L, pts, zone) => { const lw = t => t.length * 6.9 + 14, H2 = 11, pris = pts.map(p => [p.x - p.r - 1, p.y - p.r - 1, p.x + p.r + 1, p.y + p.r + 1, p.k]), res = new Map();
    for (const l of L) { let ok2 = null; const g = (l.r || 5) + 5;
      for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t);
        for (const [c, bx] of [['d', [l.x + g, l.y - H2, l.x + g + w, l.y + H2]], ['g', [l.x - g - w, l.y - H2, l.x - g, l.y + H2]], ['b', [l.x - w / 2, l.y + g, l.x + w / 2, l.y + g + 2 * H2]], ['h', [l.x - w / 2, l.y - g - 2 * H2, l.x + w / 2, l.y - g]]]) {
          if (bx[0] < zone[0] + 2 || bx[2] > zone[2] - 2 || bx[1] < zone[1] + 2 || bx[3] > zone[3] - 2) continue;
          if (pris.some(q => q[4] !== l.k && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
          ok2 = { c, t, bx }; pris.push([...bx, l.k]); break; }
        if (ok2) break; }
      res.set(l.k, ok2); }
    return res; };

  // ---------- volcans : état, couleurs, durée ----------
  const agite = x => !!x.agitation || /agit/i.test(x.etat || '');
  const COUL_E = '#FF5A36', COUL_A = '#F6C35A';
  const coulV = x => agite(x) ? COUL_A : COUL_E;
  // volcans des outre-mer français (et Karthala, voisin de Mayotte) : toujours listés, même calmes, avec leur position pour « Près de chez toi »
  const VFR_POS = { 'Piton de la Fournaise': [-21.244, 55.708], 'Soufrière Guadeloupe': [16.044, -61.664], 'Pelée': [14.809, -61.165], 'Fani Maoré': [-12.75, 45.6], 'Karthala': [-11.75, 43.38] };
  // distance à la ville : au-delà de 3 000 km, la direction (cap de départ sur le globe) ne parle plus à personne : seulement la distance
  // fiche : année (mois en clair si l'éruption est récente), observatoire officiel du pays (niveau d'alerte, consignes)
  const anH = d => { if (!d) return '?'; const y = +d.slice(0, 4), m = +d.slice(5, 7); return y >= new Date().getFullYear() - 1 && m ? `${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][m - 1]} ${y}` : String(y); };
  const OBS = { 'Italie': ['Observatoire INGV', 'https://www.ingv.it'], 'Islande': ['Office météo islandais (IMO)', 'https://en.vedur.is'], 'États-Unis': ['Observatoires de l’USGS', 'https://www.usgs.gov/programs/VHP'],
    'Japon': ['Agence météo du Japon (JMA)', 'https://www.jma.go.jp'], 'Indonésie': ['Observatoire MAGMA Indonesia', 'https://magma.esdm.go.id'], 'Philippines': ['PHIVOLCS', 'https://www.phivolcs.dost.gov.ph'],
    'Nouvelle-Zélande': ['GeoNet', 'https://www.geonet.org.nz'], 'Mexique': ['CENAPRED', 'https://www.gob.mx/cenapred'], 'Équateur': ['Institut géophysique (IG-EPN)', 'https://www.igepn.edu.ec'],
    'Chili': ['SERNAGEOMIN', 'https://www.sernageomin.cl'], 'Colombie': ['Service géologique colombien', 'https://www.sgc.gov.co'], 'Pérou': ['Institut géophysique du Pérou', 'https://www.igp.gob.pe'],
    'Guatemala': ['INSIVUMEH', 'https://insivumeh.gob.gt'], 'Vanuatu': ['VMGD', 'https://www.vmgd.gov.vu'] };
  const obsDe = x => x.fr || /Réunion|Guadeloupe|Martinique|Mayotte/.test(x.pays || '') ? ['Observatoires de l’IPGP', 'https://www.ipgp.fr'] : OBS[(x.pays || '').split(',')[0].trim()] || null;
  const ouVo = (V, x) => { const d = km(V.la, V.lo, x.la, x.lo); return d > 3000 ? `à ${(Math.round(d / 100) * 100).toLocaleString('fr-FR')}${NB}km de ${V.nom}` : ouV(V, x); };
  const PROCHE = 300;   // km : un volcan plus loin n'est pas « près de chez toi »
  const dateD = s => s && /^\d{4}-\d\d-\d\d/.test(s) ? Date.parse(s + 'T12:00:00Z') : null;
  const duree = (ms, now) => { const j = Math.max(0, Math.round((now - ms) / 864e5)); if (j < 2) return 'depuis hier';
    if (j < 14) return `depuis ${j} jours`; if (j < 61) return `depuis ${Math.round(j / 7)} semaines`; if (j < 730) return `depuis ${Math.round(j / 30.4)} mois`;
    const a = Math.floor(j / 365.25); return `depuis ${a} ans`; };
  const depuisTxt = (x, now) => { const t = dateD(x.depuis); if (!t) return agite(x) ? 'regain d’activité signalé' : 'éruption en cours'; const p = loc(t);
    return `${agite(x) ? 'activité' : 'éruption'} commencée ${x.depuis.slice(8, 10) === '01' && x.depuis.slice(5, 7) === '01' ? `en ${p.y}` : `le ${dateL(t)}`} (${duree(t, now)})`; };
  const rapportTxt = x => { const t = dateD(x.rapport); return t ? `rapport de la semaine finie le ${dateL(t, false)}` : 'rapport hebdomadaire'; };

  return function Volcans() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [F, setF] = useState(FOND), [errF, setErrF] = useState(false);
    const pnF = E.usePnx ? E.usePnx('volcans', mob) : false;   // panneau d'infos fermé par la croix (ordinateur), s'il existe
    const [V] = useState(() => { try { const v = E.ville ? E.ville() : null; return v && ok(v.la) && ok(v.lo) ? { nom: v.nom || v.n, la: +v.la, lo: +v.lo } : null; } catch (e) { return null; } });
    const [filt, setFilt] = useState('tous'), [sel, setSel] = useState(null), [hov, setHov] = useState(null), [toutV, setToutV] = useState(false), [cen, setCen] = useState(null), [zz, setZz] = useState(1), topRef = useRef(null), [hT, setHT] = useState(0);
    // noms des volcans : masqués par défaut (sauf les nouveaux et celui choisi), activables
    const [rep, setRep] = useState(false);
    useEffect(() => { css(); xk.css(); const t0 = document.title; document.title = 'Volcans en éruption · Embellie'; document.body.classList.add('ocean');
      E.charge('seismes').then(setJ).catch(e => { console.warn(e); setErr(true); });
      if (!FOND) chargeFond().then(setF).catch(e => { console.warn(e); setErrF(true); });
      return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { const e = topRef.current; if (!e || !window.ResizeObserver) return; const o = new ResizeObserver(() => setHT(Math.round(e.offsetHeight))); o.observe(e); setHT(Math.round(e.offsetHeight)); return () => o.disconnect(); }, [!!J, mob]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des volcans ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des volcans…</p></main>`;

    const now = Date.now(), VO = J.volcans || {}, panne = J.volcans === null || (J.etat_sources && J.etat_sources.gvp === 'panne' && !(VO.liste || []).length);
    const VL = (VO.liste || []).filter(x => x && x.nom && ok(x.la) && ok(x.lo));
    const erup = VL.filter(x => !agite(x)), agit = VL.filter(agite), nouv = VL.filter(x => x.nouveau);
    const nE = ok(VO.n_eruption) ? VO.n_eruption : erup.length, nA = ok(VO.n_agitation) ? VO.n_agitation : agit.length;
    const VF = (VO.france || []).filter(x => x && x.nom);
    const montre = x => filt === 'tous' || (filt === 'erup' && !agite(x)) || (filt === 'agit' && agite(x)) || (filt === 'nouv' && x.nouveau);
    const VLc = VL.filter(montre);
    // près de chez toi : volcans actifs, et volcans français même calmes, à moins de PROCHE km
    const proches = !V ? [] : [...VL.map(x => ({ x, d: km(V.la, V.lo, x.la, x.lo) })),
      ...VF.filter(f => VFR_POS[f.nom] && !VL.some(x => x.nom === f.nom)).map(f => ({ x: { nom: f.nom, pays: f.ou, la: VFR_POS[f.nom][0], lo: VFR_POS[f.nom][1], etat: f.etat, calme: f.etat === 'calme' }, d: km(V.la, V.lo, VFR_POS[f.nom][0], VFR_POS[f.nom][1]) }))]
      .filter(o => o.d <= PROCHE).sort((a, b) => a.d - b.d);
    const rap = VL.map(x => x.rapport).filter(Boolean).sort().pop(), rapT = dateD(rap);
    const pj = loc(Date.parse(J.date + 'T12:00:00'));

    // ---------- mise en page (mêmes règles que Séismes) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36, OUT = 44;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const hautT = mob ? 62 : Math.max(150, hT + 26), basM = mob ? TIROIR + 10 + RUB + 8 + OUT : 52, droiteM = mob ? 0 : pnF ? Wv - 16 : Math.min(Wv, Math.max(0, Wv - (Math.max(16, (Wv - 1240) / 2) + 384) - 16));
    const Z = [0, hautT, mob ? Wv : droiteM, Hm - basM], zw = Z[2] - Z[0], zh = Z[3] - Z[1];
    // monde équirectangulaire, latitudes 72 N à 56 S (là où sont les volcans actifs) ; trois copies pour faire le tour de la Terre
    const LA1 = 72, LA0 = -56, ppd = zh / (LA1 - LA0), IW = 360 * ppd;
    const Pm = (lo, la) => [(lo + 180) * ppd, Z[1] + (LA1 - la) * ppd];
    const vfV = f => ({ ...f, nom: f.nom, pays: f.ou, la: VFR_POS[f.nom][0], lo: VFR_POS[f.nom][1], etat: f.etat, calme: true });
    const trouve = n => n && (VL.find(x => x.nom === n) || (VF.find(f => f.nom === n && VFR_POS[f.nom]) && vfV(VF.find(f => f.nom === n)))) || null;
    const selV = trouve(sel), cenV = trouve(cen);
    // centre : la ville choisie (si elle a un volcan proche), sinon le Pacifique ouest et l'Indonésie au milieu de l'Europe et des Amériques… on garde l'Europe-Afrique au centre
    const cxM = cenV ? cenV.lo : V && proches.length ? V.lo : 20, dec = Math.round((cxM + 180) * ppd + IW - (Z[0] + zw / 2));
    const bMonde = n => { const s = cl(n.s, 1, 40), W = IW * s, x = ((n.x % W) + W) % W - W; return { s, x, y: cl(n.y, Z[3] - Z[3] * s, Z[1] - Z[1] * s) }; };
    const base = F ? baseDe(`m${ppd.toFixed(4)},${Z[1]}`, () => chemins(F, Pm, 180 * ppd)) : null;
    const tri = (x, y, r) => `M${(x).toFixed(1)} ${(y - r * 1.1).toFixed(1)}L${(x + r).toFixed(1)} ${(y + r * .75).toFixed(1)}L${(x - r).toFixed(1)} ${(y + r * .75).toFixed(1)}Z`;
    const choisit = (x, p) => { setSel(x.nom); setHov(mob && p ? { v: x, x: p.x, y: p.y } : null); };

    const rendu = Vw => {
      const W1 = IW * Vw.s, dansZ = (x, y, r = 0) => x >= Z[0] - r && x <= Z[2] + r && y >= Z[1] - r && y <= Z[3] + r;
      const ecran = (lo, la) => { const b = Pm(lo, la), out = []; for (let n = 0; n < 3; n++) { const x = b[0] * Vw.s + Vw.x + n * W1; if (x > Z[0] - 30 && x < Z[2] + 30) out.push([x, b[1] * Vw.s + Vw.y]); } return out; };
      const kR = (mob ? 1.1 : 1) * Math.min(1.8, 1 + (Vw.s - 1) * .12);
      const pts = []; for (const x of VLc) for (const [px, py] of ecran(x.lo, x.la)) if (dansZ(px, py, -1)) pts.push({ x: px, y: py, v: x, r: (x.nouveau ? 8 : 6.5) * kR, k: 'V:' + x.nom + '|' + px.toFixed(0) });
      // volcans français calmes : petit triangle gris (pour qu'on les trouve), seulement avec les noms affichés ou de près
      const cal = []; if (filt === 'tous' && (rep || Vw.s >= 3)) for (const f of VF) { const p = VFR_POS[f.nom]; if (!p || VL.some(x => x.nom === f.nom)) continue; for (const [px, py] of ecran(p[1], p[0])) if (dansZ(px, py, -1)) cal.push({ x: px, y: py, v: { nom: f.nom, pays: f.ou, la: p[0], lo: p[1], etat: f.etat, calme: true }, r: 5 * kR, k: 'C:' + f.nom + px.toFixed(0) }); }
      const vc = V ? ecran(V.lo, V.la) : [];
      const lab = [];
      for (const p of pts) { const pr = selV && selV.nom === p.v.nom ? 9 : p.v.nouveau ? 6 : p.v.fr ? 5 : rep || Vw.s >= 3.5 ? 2 : -1; if (pr >= 0) lab.push({ k: p.k, x: p.x, y: p.y, r: p.r, t: p.v.nom, c: p.v.nom.length > 14 ? p.v.nom.split(/[\s-]/)[0] : null, pr }); }
      for (const p of cal) lab.push({ k: p.k, x: p.x, y: p.y, r: p.r, t: p.v.nom, pr: 1 });
      vc.forEach((q, i) => dansZ(q[0], q[1]) && lab.push({ k: 'ville' + i, x: q[0], y: q[1], r: 6, t: V.nom, pr: 8 }));
      lab.sort((a, b) => b.pr - a.pr);
      const pl2 = placeEti(lab, [...pts, ...cal, ...vc.map((q, i) => ({ x: q[0], y: q[1], r: 6, k: 'ville' + i }))], Z);
      const f = n => n.toFixed(1), survol = (p, e) => { if (e.pointerType !== 'mouse') return; setHov({ v: p.v, x: p.x, y: p.y }); };
      return html`<${FondC} B=${base} vw=${Vw} W=${Wv} H=${Hm} n=${3} W1=${W1} Hb=${Z[3]} rep=${rep} mob=${mob}/><svg width=${Wv} height=${Hm} viewBox=${`0 0 ${Wv} ${Hm}`} role="img" aria-label=${`Carte du monde des volcans : ${nE} en éruption, ${nA} en agitation`}>
        <defs><clipPath id="vo-zl"><rect x=${Z[0]} y=${Z[1]} width=${zw} height=${zh}/></clipPath></defs>
        ${Z[2] < Wv && html`<rect x=${Z[2]} y="0" width=${Wv - Z[2]} height=${Hm} fill="#0B1428" fill-opacity=".55"/>`}
        <g clip-path="url(#vo-zl)">
          ${cal.map(p => html`<path key=${p.k} d=${tri(p.x, p.y, p.r)} fill="#8C9AB8" stroke="#0E1A33" stroke-width="1" style="cursor:pointer" onClick=${() => choisit(p.v, p)} onPointerEnter=${e => survol(p, e)} onPointerLeave=${() => setHov(null)}/>`)}
          ${pts.map(p => { const ch = selV && selV.nom === p.v.nom; return html`<g key=${p.k} style="cursor:pointer" onClick=${() => choisit(p.v, p)} onPointerEnter=${e => survol(p, e)} onPointerLeave=${() => setHov(null)}>
            ${p.v.nouveau && html`<circle cx=${f(p.x)} cy=${f(p.y)} r=${f(p.r * 1.75)} fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity=".9"/>`}
            <circle cx=${f(p.x)} cy=${f(p.y)} r=${f(p.r * 1.9)} fill="transparent"/>
            <path d=${tri(p.x, p.y, p.r)} fill=${coulV(p.v)} stroke=${ch ? '#fff' : '#0E1A33'} stroke-width=${ch ? 2.2 : 1}/></g>`; })}
          ${vc.map(q => html`<circle cx=${f(q[0])} cy=${f(q[1])} r="5.5" fill="#fff" stroke="#0E1A33" stroke-width="2"/>`)}
          ${lab.map(l => { const q = pl2.get(l.k); if (!q) return null; const b = q.bx, an = q.c === 'd' ? 'start' : q.c === 'g' ? 'end' : 'middle'; return html`<text x=${f(an === 'start' ? b[0] + 2 : an === 'end' ? b[2] - 2 : (b[0] + b[2]) / 2)} y=${f(b[1] + 15)} text-anchor=${an} font-size=${l.k.startsWith('ville') ? 13.5 : 12.5} font-weight=${l.pr >= 6 ? 700 : 600} fill=${l.k.startsWith('ville') ? '#fff' : l.k.startsWith('C:') ? '#C8D2E2' : '#FFE1D2'} paint-order="stroke" stroke="#0B1428" stroke-width="3.5" stroke-linejoin="round" pointer-events="none">${q.t}</text>`; })}
        </g></svg>`; };

    // ---------- la fiche (panneau à droite, tiroir sur mobile) ----------
    const etatB = x => x.calme ? html`<span class="vo-et vo-c">calme</span>` : agite(x) ? html`<span class="vo-et vo-a">en agitation</span>` : html`<span class="vo-et vo-e">en éruption</span>`;
    const FicheV = ({ x }) => { const dv = V ? km(V.la, V.lo, x.la, x.lo) : null;
      return html`<div class="vo-fi"><button type="button" class="vo-x" onClick=${() => { setSel(null); setHov(null); setZz(1); }}>← Tous les volcans</button><p class="vo-lab">Volcan choisi</p>
        <div class="vo-nm"><h2>${x.nom}</h2><span>${[x.pays, dv != null ? ouVo(V, x) : null].filter(Boolean).join(' · ')}</span></div>
        <div>${etatB(x)}${x.nouveau && html` <span class="vo-et vo-e" style="background:#13224A;color:#fff">nouveau cette semaine</span>`}</div>
        ${!x.calme && html`<dl class="vo-dl"><div><dt>${agite(x) ? 'Activité' : 'Éruption'}</dt><dd>${M1(depuisTxt(x, now))}</dd></div>
          <div><dt>Dernier signalement</dt><dd>${x.semaine ? M1(rapportTxt(x)) : 'pas dans le dernier rapport hebdomadaire'}<small>${x.semaine ? 'Smithsonian et USGS' : 'éruption toujours notée en cours'}</small></dd></div></dl>`}
        ${(x.type || ok(x.alt)) && html`<dl class="vo-dl">${x.type && html`<div><dt>Type</dt><dd>${M1(x.type)}</dd></div>`}${ok(x.alt) && html`<div><dt>${x.alt < 0 ? 'Sommet' : 'Altitude'}</dt><dd>${x.alt < 0 ? html`${ent(-x.alt)}${NB}m<small>sous la mer</small>` : html`${ent(x.alt)}${NB}m`}</dd></div>`}${!x.calme && ok(x.vei) && html`<div><dt>Explosivité</dt><dd>VEI ${x.vei}<small>sur une échelle de 0 à 8</small></dd></div>`}</dl>`}
        ${x.calme && html`<p class="vo-src">Pas d’éruption ni de regain d’activité signalé en ce moment. L’observatoire volcanologique local publie le niveau d’alerte officiel.</p>`}
        ${x.hist && x.hist.length > 0 && html`<div><p class="vo-lab" style="margin:12px 0 6px">Éruptions depuis 1960</p><ul class="vo-hi">${x.hist.slice(0, 5).map(h => html`<li><span>${anH(h[0])}${h[3] ? ' → en cours' : h[1] && h[1].slice(0, 4) !== h[0].slice(0, 4) ? ` → ${anH(h[1])}` : ''}</span><span>${ok(h[2]) ? `VEI ${h[2]}` : ''}</span></li>`)}</ul></div>`}
        <div class="vo-ln">${x.lien && html`<a href=${x.lien} target="_blank" rel="noopener">Rapport de la semaine (en anglais) ↗</a>`}${x.vn && html`<a href=${`https://volcano.si.edu/volcano.cfm?vn=${encodeURIComponent(x.vn)}`} target="_blank" rel="noopener">Fiche du Smithsonian ↗</a>`}${obsDe(x) && html`<a href=${obsDe(x)[1]} target="_blank" rel="noopener">${obsDe(x)[0]} ↗</a>`}</div>
        <button type="button" class="vo-zv" onClick=${() => { setCen(x.nom); setZz(6); if (mob) scrollTo({ top: 0, behavior: 'smooth' }); }}>Zoomer sur le volcan</button>
        ${agite(x) && !x.calme && html`<div class="vo-mn vo-av"><b>Agitation</b>Regain d’activité signalé (séismes, gaz, gonflement, petites explosions) sans éruption confirmée.</div>`}
        <p class="vo-src">Source : Smithsonian Institution, Global Volcanism Program. Pour les consignes et le niveau d’alerte, suivez l’observatoire et les autorités du pays.</p></div>`; };
    const ligneV = x => html`<li><span><svg width="12" height="11" viewBox="0 0 12 11" aria-hidden="true"><path d="M6 1L11 10H1z" fill=${x.calme ? '#8C9AB8' : coulV(x)}/></svg></span><span><button type="button" onClick=${() => { setSel(x.nom); setCen(x.nom); setHov(null); }}>${x.nom}</button><em>${[x.pays, x.calme ? 'calme' : agite(x) ? 'en agitation' : 'en éruption'].filter(Boolean).join(' · ')}</em></span></li>`;
    const ficheG = html`<div class="vo-fi">
      ${proches.length > 0 && html`<div class="vo-mn${proches.some(o => !o.x.calme) ? ' vo-av' : ''}"><b>Près de chez toi</b>${proches.map(o => `${o.x.nom} : ${o.x.calme ? 'calme' : agite(o.x) ? 'en agitation' : 'en éruption'}, à ${kmR(o.d)}${NB}km de ${V.nom}`).join(' ; ')}.</div>`}
      <p class="vo-lab">${rapT ? `Rapport hebdomadaire du ${dateL(rapT, false)}` : 'En ce moment'}</p>
      <p class="vo-ph">${nouv.length ? `${nouv.length} volcan${nouv.length > 1 ? 's' : ''} ${nouv.length > 1 ? 'ont' : 'a'} une nouvelle activité cette semaine` : 'Pas de nouvelle éruption signalée cette semaine'}</p>
      ${nouv.length > 0 && html`<ul class="vo-li">${nouv.slice(0, 6).map(ligneV)}</ul>`}
      <dl class="vo-dl"><div><dt>En éruption</dt><dd>${nE}<small>dans le monde</small></dd></div><div><dt>En agitation</dt><dd>${nA}<small>regain d’activité sans éruption</small></dd></div></dl>
      ${VF.length > 0 && html`<div><p class="vo-lab" style="margin-bottom:6px">Volcans français</p><ul class="vo-li">${VF.map(f => ligneV({ ...(VL.find(x => x.nom === f.nom) || {}), nom: f.nom, pays: f.ou, la: (VFR_POS[f.nom] || [])[0], lo: (VFR_POS[f.nom] || [])[1], calme: f.etat === 'calme', etat: f.etat }))}</ul></div>`}
      <p class="vo-src">${mob ? 'Touchez' : 'Passez la souris sur'} un volcan pour son nom, ${mob ? 'et' : 'cliquez pour'} sa fiche.</p></div>`;
    const fiche = panne ? html`<div class="vo-fi"><p class="vo-ph">Volcans : données indisponibles</p><div class="vo-mn vo-av"><b>Source en panne</b>Le Global Volcanism Program (Smithsonian) ne répond pas. Nouvel essai dans l’heure.</div></div>`
      : selV ? html`<${FicheV} x=${selV}/>` : ficheG;

    // ---------- titre, ruban, légende ----------
    const quoi = panne ? 'Volcans : données indisponibles' : `${nE} volcan${nE > 1 ? 's' : ''} en éruption dans le monde${nA ? `, ${nA} en agitation` : ''}`;
    const quoiC = panne ? 'Données indisponibles' : `${nE} en éruption${nA ? `, ${nA} en agitation` : ''}`;
    const pill = nouv.length ? { n: 1, t: `Nouveau cette semaine : ${nouv.slice(0, 2).map(x => x.nom + (x.pays ? ` (${x.pays})` : '')).join(', ')}${nouv.length > 2 ? '…' : ''}` } : null;
    const titre = html`<div class="vo-ti"><h1>Volcans</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOISA[pj.mo]}` : `Éruptions et regains d’activité dans le monde entier · suivi du ${pj.j} ${dateL(Date.parse(J.date + 'T12:00:00'))}`}</p></div>`;
    const verdict = mob ? html`<p class="vo-un" title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'vo-p' + (pill ? 1 : 0)}></i>${quoiC}${pill ? ` · ${nouv.length} nouveau${nouv.length > 1 ? 'x' : ''}` : ''}</p>`
      : html`<div class="vo-vd"><b>${quoi}</b>${pill && html`<button type="button" class="vo-pl vo-p1" style="cursor:pointer;font:inherit;font-size:13.5px" onClick=${() => { setSel(nouv[0].nom); setCen(nouv[0].nom); setHov(null); }} title="Voir sur la carte"><i></i>${pill.t}</button>`}</div>`;
    const chip = (k, contenu, lab) => html`<button type="button" aria-pressed=${filt === k} onClick=${() => { setFilt(k); setSel(null); }} aria-label=${lab}>${contenu}</button>`;
    const sw = html`<div class="vo-sw" role="group" aria-label="Volcans à montrer">
      ${chip('tous', 'Tous', 'Tous les volcans actifs')}
      ${chip('erup', html`<i class="vo-tg" aria-hidden="true"></i>En éruption`, 'Volcans en éruption')}
      ${nA > 0 && chip('agit', html`<i class="vo-tg vo-ag" aria-hidden="true"></i>En agitation`, 'Volcans en agitation')}
      ${nouv.length > 0 && chip('nouv', 'Nouveaux cette semaine', 'Volcans avec une nouvelle activité cette semaine')}</div>`;
    const leg = html`<span class="vo-lg"><span><i class="vo-tg"></i>en éruption</span><span><i class="vo-tg vo-ag"></i>en agitation</span><span><i class="vo-nv"></i>nouveau cette semaine</span>${(rep || filt === 'tous') && html`<span><i class="vo-tg" style="border-bottom-color:#8C9AB8"></i>volcan français calme (de près)</span>`}${rep && html`<span><i class="vo-pq"></i>plaques</span>`}</span>`;
    const band = html`<span>${rapT ? html`Rapport hebdomadaire Smithsonian et USGS : <b>semaine finie le ${dateL(rapT, false)}</b>` : 'Smithsonian Institution, Global Volcanism Program'}</span>`;
    const btRep = E.BtNoms ? E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'vo-ens', detail: 'les noms de tous les volcans et les plaques' })
      : html`<button type="button" class="vo-ens vo-rp" role="switch" aria-checked=${rep} onClick=${() => setRep(!rep)}>${rep ? 'Masquer les noms' : 'Afficher les noms'}</button>`;
    const vide = errF ? 'Le fond de carte ne se charge pas. Reviens dans un moment.' : panne ? 'Les volcans ne se chargent pas pour l’instant. Reviens dans un moment.' : null;
    const outils = c => html`<div class="vo-ou" style=${mob ? `position:absolute;z-index:4;right:12px;bottom:${TIROIR + 10 + RUB + 8}px` : 'position:absolute;z-index:4;left:max(16px,calc((100vw - 1240px)/2));bottom:8px'}>${c}${btRep}</div>`;
    const vz = zz > 1 && cenV ? (() => { const b = Pm(cenV.lo, cenV.la); return { s: zz, x: Z[0] + zw / 2 - b[0] * zz, y: (Z[1] + Z[3]) / 2 - b[1] * zz }; })() : null;
    const carte = html`<${Geste} key=${`m${dec}|${Hm}|${Wv}|${Z[1]}|${Z[2]}|${vz ? zz + cen : ''}`} v0=${vz || { s: 1, x: -dec, y: 0 }} borne=${bMonde} mob=${mob} outils=${outils} rendu=${rendu}/>`;
    // bulle : à droite du volcan, sinon à gauche, sinon dessous ; jamais sur le panneau d'infos ni sur le volcan lui-même
    const bw = Math.min(240, Wv - 16), bxD = hov && hov.x + 14, bxG = hov && hov.x - 14 - bw;
    const bpos = !hov ? '' : bxD + bw <= Z[2] - 4 ? `left:${bxD}px;top:${Math.max(8, hov.y - 22)}px` : bxG >= 8 ? `left:${bxG}px;top:${Math.max(8, hov.y - 22)}px` : `left:${Math.max(8, Math.min(Wv - bw - 8, hov.x - bw / 2))}px;top:${hov.y + 16}px`;
    const bulle = hov && html`<div class="vo-bu" style=${`${bpos};max-width:${bw}px`}><b>${hov.v.nom}</b>${[hov.v.pays, hov.v.calme ? 'calme' : agite(hov.v) ? 'en agitation' : 'en éruption'].filter(Boolean).join(' · ')}${!hov.v.calme && html`<br/><i>${M1(depuisTxt(hov.v, now))}</i>`}${V && html`<br/><i>${ouVo(V, hov.v)}</i>`}</div>`;
    const haut = mob ? html`<section class="vo vo-m" style="margin-top:-16px">
        <div class="vo-map" style=${`height:${Hm}px`}>${carte}${bulle}<div class="vo-gr" style=${`height:${hautT}px`}></div>${vide && html`<div class="vo-vide" role="status">${vide}</div>`}
          <div class="vo-top">${titre}${verdict}</div>
          <div class="vo-bg" style=${`height:${basM}px`}></div><div class="vo-bas" style=${`bottom:${TIROIR + 10}px`}><div class="vo-rub">${sw}</div></div></div>
        <div class="vo-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}<div class="vo-lgm">${leg}<br/>${band}</div></div></section>`
      : html`<section class="vo vo-d" style="margin-top:-22px">
        <div class="vo-map" style=${`height:${Hm}px`}>${carte}${bulle}<div class="vo-gr" style=${`height:${hautT}px`}></div>${vide && html`<div class="vo-vide" role="status" style=${`left:${Z[0] + zw / 2}px`}>${vide}</div>`}
          <div class="vo-top" ref=${topRef}>${titre}${verdict}${sw}</div>
          <aside class=${'vo-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${E.PnxX && html`<${E.PnxX} id="volcans"/>`}${fiche}</aside>${pnF && E.PnxO && html`<${E.PnxO} id="volcans"/>`}
          <div class="vo-sb"><div style="flex:none;width:300px"></div><div class="vo-sbt">${band}${leg}</div></div></div></section>`;

    // ---------- sous la carte ----------
    const proN = new Set(proches.map(o => o.x.nom));
    const ordV = [...VL.filter(x => proN.has(x.nom)), ...VL.filter(x => !proN.has(x.nom) && x.nouveau), ...erup.filter(x => !proN.has(x.nom) && !x.nouveau), ...agit.filter(x => !proN.has(x.nom) && !x.nouveau)], Vv = toutV ? ordV : ordV.slice(0, 12);
    const depuisC = x => { const t = dateD(x.depuis); return t ? (x.depuis.slice(5) === '01-01' ? `depuis ${x.depuis.slice(0, 4)}` : `depuis ${MOISA[+x.depuis.slice(5, 7) - 1]} ${x.depuis.slice(0, 4)}`) : ''; };
    const voir = x => { setSel(x.nom); setCen(x.nom); setHov(null); scrollTo({ top: 0, behavior: 'smooth' }); };
    const nomB = x => html`<button type="button" class="se-lk" onClick=${() => voir(x)}>${x.nom}</button>`;
    const blocL = panne ? html`<${StBloc} titre="Volcans en éruption"><p class="se-av">Données indisponibles pour l’instant : le Global Volcanism Program (Smithsonian) ne répond pas.</p></${StBloc}>`
      : VL.length > 0 && html`<${StBloc} titre="Volcans actifs dans le monde" sous=${`${nE} en éruption${nA ? ` et ${nA} en agitation` : ''}${proN.size ? ` · en haut, près de ${V.nom}` : ''} · les nouveaux de la semaine d’abord`} droite=${ordV.length > 12 && !mob ? html`<button type="button" class="se-bt" onClick=${() => setToutV(!toutV)}>${toutV ? 'Voir moins' : `Voir les ${ordV.length}`}</button>` : null}>
        ${mob ? html`<${xk.Fiches} max=${10} items=${ordV.map(x => ({ t: nomB(x), d: x.nouveau ? html`<span class="st-niv" style="background:#F08A3C;color:#fff">nouveau</span>` : null, s: [x.pays, agite(x) ? 'en agitation' : depuisC(x) || 'en éruption', proN.has(x.nom) ? `à ${kmR(km(V.la, V.lo, x.la, x.lo))} km de ${V.nom}` : ''].filter(Boolean).join(' · ') }))}/>`
          : html`<div class="se-tw"><${StTab} tetes=${['Volcan', 'Pays', 'État']} al=${['l', 'l', 'r']} lignes=${Vv.map(x => [nomB(x), x.pays || '—', html`${x.nouveau && html`<span class="st-niv" style="background:#F08A3C;color:#fff;margin-right:6px">nouveau</span>`}${agite(x) ? html`<span class="se-mu">en agitation</span>` : depuisC(x) || 'en éruption'}${proN.has(x.nom) ? html` <span class="se-mu">· à ${kmR(km(V.la, V.lo, x.la, x.lo))} km</span>` : ''}`])}/></div>`}
        ${VO.txt && html`<p class="se-p" style="margin-top:10px">${VO.txt}</p>`}</${StBloc}>`;
    const longues = erup.filter(x => dateD(x.depuis)).sort((a, b) => a.depuis.localeCompare(b.depuis)).slice(0, 6);
    const blocLg = longues.length > 2 && html`<${StBloc} titre="Les plus longues éruptions en cours" sous="Certaines éruptions durent des années, voire des décennies : activité presque continue, coulées ou explosions répétées">
      <div class="vo-chips">${longues.map(x => html`<span><i style=${`background:${COUL_E}`}></i>${x.nom} <em>${[x.pays, depuisC(x)].filter(Boolean).join(' · ')}</em></span>`)}</div></${StBloc}>`;
    const blocF = VF.length > 0 && html`<${StBloc} titre="Les volcans français" sous="Outre-mer : La Réunion, Antilles, Mayotte">
      <div class="vo-chips">${VF.map(f => html`<span><i style=${`background:${f.etat === 'calme' ? '#2E8B57' : /agit/.test(f.etat) ? COUL_A : COUL_E}`}></i>${f.nom} <em>${[f.ou, f.etat].filter(Boolean).join(' · ')}</em></span>`)}</div>
      <p class="se-p" style="margin-top:8px">Niveaux d’alerte officiels : observatoires volcanologiques de l’IPGP (Piton de la Fournaise, Soufrière, Montagne Pelée) et REVOSIMA (Mayotte).</p></${StBloc}>`;
    const comprendre = [['Éruption ou agitation ?', 'Un volcan « en éruption » émet de la lave, des cendres ou des explosions, parfois sans arrêt pendant des années. « En agitation » : le rapport de la semaine signale un regain d’activité (séismes sous le volcan, gaz, gonflement du sol, petites explosions) sans éruption confirmée. Les deux sont sur la carte, seules les éruptions sont comptées comme telles.'],
      ['Que veut dire « nouveau cette semaine » ?', 'Le volcan figure dans le rapport hebdomadaire du Smithsonian et de l’USGS comme nouvelle activité : une éruption qui commence, ou un réveil après une pause. Le rapport paraît chaque mercredi pour la semaine finie la veille.'],
      ['Pourquoi pas de niveau d’alerte ?', 'Chaque pays a son échelle d’alerte, publiée par son observatoire. Embellie ne la recopie pas : pour les consignes, suivez l’observatoire et les autorités locales.'],
      ['Et les séismes ?', html`Ils ont leur page : <a href="#seismes">Séismes</a>, autour de chez toi et dans le monde. Beaucoup de volcans se trouvent sur les limites des plaques tectoniques, comme la plupart des séismes : « Afficher les noms » les montre sur la carte.`],
      ['D’où viennent les données ?', 'Smithsonian Institution, Global Volcanism Program : catalogue des volcans et des éruptions (Volcanoes of the World) et rapport hebdomadaire d’activité volcanique, publié avec l’USGS. Relu toutes les heures.']];
    return html`<main class="stp"><div class="st-in">${haut}
      ${blocL}<div class="se-row se-row2">${blocF && html`<div>${blocF}</div>`}${blocLg && html`<div>${blocLg}</div>`}</div>
      <${StComp} q=${comprendre}/></div><footer class="oc-src">Volcans : Smithsonian Institution, Global Volcanism Program (Volcanoes of the World ; Weekly Volcanic Activity Report, avec l’USGS).</footer></main>`;
  };
};
