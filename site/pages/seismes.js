// page de suivi « Séismes et volcans » (#seismes) : d/seismes/jour.json (résumé, partagé avec l'accueil), detail.json (séismes des 30 jours pour la carte, l'année), notables.json (avec une ville choisie)
// carte plein cadre (disposition B, comme Cyclones) dessinée ici : fond vectoriel img/seismes-fond.json, séismes et volcans par-dessus ; focus sur la ville choisie
(window.EMB_PAGES = window.EMB_PAGES || {}).seismes = E => {
  const { html, useState, useEffect, useRef, NB, fr, useMob, StChiffres, StBloc, StTab, StComp, SvAnnee } = E;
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
  const magC = m => m >= 7 ? '#8E1B2E' : m >= 6 ? '#D9472B' : m >= 5 ? '#F08A3C' : m >= 4 ? '#F6C35A' : '#E8E1D4';
  const mag = m => ok(m) ? html`<span class="st-niv" style=${`background:${magC(m)};color:${m >= 6 ? '#fff' : '#13224A'}`}>${d1(m)}</span>` : '—';
  const etatV = x => x.etat ? String(x.etat) : x.agitation ? 'en agitation' : 'en éruption';
  const agite = x => /agit/i.test(etatV(x)), calmeC = e => /calme|normal/i.test(e) ? '#2E8B57' : /agit|vigil|surveill/i.test(e) ? '#E8962E' : '#C4322B';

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

  // ---------- séismes : distance, direction, ressenti probable ----------
  const RAD = Math.PI / 180;
  const km = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
  const DIRS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];
  const dir = (V, la, lo) => { const y = Math.sin((lo - V.lo) * RAD) * Math.cos(la * RAD), x = Math.cos(V.la * RAD) * Math.sin(la * RAD) - Math.sin(V.la * RAD) * Math.cos(la * RAD) * Math.cos((lo - V.lo) * RAD); return DIRS[Math.round(((Math.atan2(y, x) / RAD + 360) % 360) / 45) % 8]; };
  const kmR = d => d < 10 ? '<' + NB + '10' : String(Math.round(d / (d < 100 ? 5 : 10)) * (d < 100 ? 5 : 10));
  const ouV = (V, e) => { const d = km(V.la, V.lo, e.la, e.lo); return d < 10 ? `à moins de 10${NB}km de ${V.nom}` : `à ${kmR(d)}${NB}km ${dir(V, e.la, e.lo)} de ${V.nom}`; };
  // ressenti probable : distance à laquelle on sent en général un séisme de magnitude m (ordre de grandeur des relevés de ressenti) : 25 km pour 3, 70 km pour 4,
  // 200 km pour 5, 560 km pour 6 ; on compte la profondeur (distance au foyer). C'est une estimation : les catalogues ne disent pas qui l'a ressenti.
  const rRessenti = m => Math.pow(10, .45 * m + .05);
  const ressentiA = (V, e) => { const d = km(V.la, V.lo, e.la, e.lo); return Math.hypot(d, e.p || 10) <= rRessenti(e.m); };
  const profMot = p => !ok(p) ? null : p < 20 ? 'très superficiel' : p < 70 ? 'superficiel' : p < 300 ? 'intermédiaire' : 'profond';
  const SRCN = { U: 'USGS', R: 'RéNaSS', E: 'EMSC' };
  const lien = e => e.s === 'U' && e.id ? `https://earthquake.usgs.gov/earthquakes/eventpage/${e.id}` : e.s === 'E' && /^\d{8}_\d+$/.test(e.id || '') ? `https://www.seismicportal.eu/eventdetails.html?unid=${e.id}` : null;
  // une ligne de detail.json → objet
  const evO = a => ({ id: a[0], t: a[1] * 6e4, la: a[2], lo: a[3], p: a[4], m: a[5], s: a[6], l: a[7], c: a[8], mer: !!a[9], tem: a[10] || 0, ts: !!a[11] });
  // les séismes de jour.json (plus_fort_jour…) ont le même sens, en clair
  const jO = s => s && ok(s.m) ? { id: s.id, t: Date.parse(s.t), la: s.la, lo: s.lo, p: s.prof, m: s.m, s: SRCN[s.src] ? s.src : ({ USGS: 'U', 'RéNaSS': 'R', EMSC: 'E' })[s.src] || 'U', l: s.lieu, c: s.court, mer: !!s.mer, tem: s.temoins || 0, ts: !!s.tsunami } : null;

  // couleurs des cercles : selon l'âge (comme les cartes du calcul) ou selon la profondeur
  const AGE = [[24, '#FF5A36', 'moins de 24 h'], [72, '#F6A23C', '1 à 3 jours'], [168, '#F2D9A6', '3 à 7 jours'], [1e9, '#9AA7C0', 'plus de 7 jours']];
  const PROF = [[20, '#FFD45A', 'moins de 20 km'], [70, '#F08A3C', '20 à 70 km'], [300, '#D63C5E', '70 à 300 km'], [1e9, '#8E5BD0', 'plus de 300 km']];
  const coulAge = (e, now) => AGE.find(a => (now - e.t) / 36e5 < a[0])[1], coulProf = e => (PROF.find(a => (e.p ?? 10) < a[0]) || PROF[0])[1];
  const rayon = m => 2 + 2.3 * Math.pow(1.75, m - 4.5);
  const PERIODES = [[24, '24 h', 'en 24 h', 'ces dernières 24 heures'], [168, '7 jours', 'en 7 jours', 'ces 7 derniers jours'], [720, '30 jours', 'en 30 jours', 'ces 30 derniers jours']];
  const RAYONS = [100, 200, 300];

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

  const CSS = `.sq{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.sq-map{position:relative;overflow:hidden;background:#13213F}
.sq-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.sq-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.sq-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.sq-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.sq-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.sq-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.sq-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#58C4A4;flex:none}.sq-p1 i{background:#F6A54C}.sq-p2 i{background:#E5612A}
.sq-top{position:absolute;z-index:2;display:flex;flex-direction:column;align-items:flex-start;pointer-events:none}.sq-top>*{pointer-events:auto}
.sq-d .sq-top{left:max(24px,calc((100vw - 1240px)/2));top:20px;right:470px;gap:12px}
.sq-sw{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sq-sw button{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.sq-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.sq-sw i{display:block;width:9px;height:9px;border-radius:50%}.sq-sw .sq-sep{width:1px;height:22px;background:rgba(255,255,255,.25);margin:0 2px}
.sq-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:16px;width:384px;max-height:calc(100% - 84px);z-index:3;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.sq-sb{position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;align-items:center;gap:6px 18px;padding:7px max(16px,calc((100vw - 1240px)/2));min-height:52px;box-sizing:border-box;background:rgba(9,18,36,.9);color:#C8D2E2;font-size:12.5px}.sq-sb b{color:#fff;font-weight:600}.sq-sbt{display:flex;flex-wrap:wrap;gap:2px 18px;align-items:center;min-width:0;flex:1}
.sq-lg{display:inline-flex;flex-wrap:wrap;align-items:center;gap:3px 10px}.sq-lg span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.sq-lg i{display:block;width:9px;height:9px;border-radius:50%}.sq-lg .sq-tri{width:0;height:0;border-radius:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:9px solid #FF6A3D}.sq-lg .sq-pq{width:16px;height:0;border-top:2px solid rgba(231,182,99,.8);border-radius:0}
.sq-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.sq-ge:active{cursor:grabbing}.sq-ge svg{position:absolute;left:0;top:0;display:block}
.sq-ou{display:flex;align-items:center;gap:6px;flex:none}.sq-ob,.sq-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);color:#fff;cursor:pointer;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.sq-ob{width:36px;padding:0}.sq-ens{padding:0 13px}.sq-ob:hover,.sq-ens:hover{background:rgba(25,40,70,.92)}.sq-ob[aria-pressed=true]{background:#fff;color:#13224A}
.sq-rp{padding:0 12px 0 10px}.sq-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}
.sq-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;white-space:nowrap}
.sq-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.sq-vide{position:absolute;z-index:2;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(420px,calc(100% - 40px));padding:14px 18px;border-radius:12px;background:rgba(8,16,33,.88);color:#fff;font-size:14.5px;line-height:1.45;text-align:center}
.sq-bg{position:absolute;left:0;right:0;bottom:0;z-index:1;pointer-events:none;background:linear-gradient(0deg,rgba(8,16,33,.9) 0%,rgba(8,16,33,.72) 55%,rgba(8,16,33,0))}
.sq-m .sq-top{left:14px;right:14px;top:10px;gap:3px}.sq-m .sq-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.sq-m .sq-ti h1{font-size:22px;line-height:1.15;white-space:nowrap}.sq-m .sq-ti p{margin:0;font-size:12.5px;white-space:nowrap}.sq-m .sq-gr{height:120px}
.sq-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.sq-un.sq-unl{white-space:normal}.sq-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.sq-un i.sq-p1{background:#F6A54C}.sq-un i.sq-p2{background:#E5612A}
.sq-bas{position:absolute;left:0;right:0;z-index:3;display:flex;align-items:center;gap:8px;padding:0 12px 0 14px}.sq-rub{flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.sq-rub::-webkit-scrollbar{display:none}.sq-m .sq-sw{flex-wrap:nowrap}.sq-m .sq-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.sq-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.sq-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.sq-lgm{margin:0;padding:0 16px 16px;font-size:12px;color:#5B6680;line-height:1.5}.sq-lgm .sq-lg span{color:#13224A}
.sq-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.sq-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.sq-nm h2{margin:0;font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.sq-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:4px;line-height:1.4}
.sq-mg{display:flex;align-items:center;gap:12px}.sq-mg b{display:inline-flex;align-items:baseline;gap:4px;border-radius:12px;padding:6px 12px;font:700 26px/1 Geist,system-ui,sans-serif}.sq-mg b small{font-size:13px;font-weight:600}.sq-mg span{font-size:13.5px;line-height:1.35;color:#13224A}
.sq-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.sq-dl div{min-width:0}.sq-dl dt{font-size:12px;color:#5B6680}.sq-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.sq-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.sq-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4;background:#EEF3FA;color:#13224A}.sq-mn b{display:block;font-size:14px;color:#2563C9}.sq-mn.sq-av{background:#FFF0DB}.sq-mn.sq-av b{color:#8A4B00}
.sq-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.sq-src a{color:#13224A}.sq-x{border:0;background:none;padding:0;font:600 13px Geist,system-ui,sans-serif;color:#2563C9;cursor:pointer;text-align:left}
.sq-ph{margin:0;font:700 21px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.01em;color:#13224A}.sq-ok{color:#1D6B43}.sq-mu{color:#5B6680}
.sq-ry{display:flex;gap:6px;flex-wrap:wrap}.sq-ry button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.sq-ry button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.sq-li{margin:0;padding:0;list-style:none;font-size:13.5px}.sq-li li{display:flex;align-items:center;gap:10px;border-top:1px solid #E6E2DA;padding:8px 0}.sq-li li>span:nth-child(2){flex:1;min-width:0;line-height:1.35}.sq-li li em{font-style:normal;color:#5B6680;font-size:12.5px;display:block}.sq-li button{all:unset;cursor:pointer}
.se-histo svg{display:block}.se-row{display:flex;gap:16px;align-items:stretch}.se-row>*{flex:1;min-width:0}.se-row>.se-l{flex:1.5}.se-row2{align-items:flex-start}.se-row2>.se-l{flex:1.2}
.se-mu{color:#5B6680}.se-p{margin:0;font-size:12.5px;color:#5B6680}.se-h{color:#5B6680;font-size:12.5px;font-weight:400}
.se-ch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.se-ch>span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.se-ch i{display:block;width:8px;height:8px;border-radius:50%}.se-ch em{font-style:normal;color:#5B6680}
.se-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}
.se-ech{display:block;max-width:560px;margin-top:8px}.se-ech>span{display:flex;align-items:center;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;font-size:13px}.se-av{margin:0 0 12px;font-size:13px;color:#8A4B0F;background:#FFF4E0;border:1px solid #F5D9A8;border-radius:10px;padding:8px 12px}
.se-tw .st-tab th:nth-child(3),.se-tw .st-tab td:nth-child(3){padding-left:14px}.se-lk{all:unset;cursor:pointer;text-decoration:underline;text-decoration-color:#C9C2B5;text-underline-offset:3px}
@media (max-width:899px){.se-row{flex-direction:column;gap:14px}.se-row>*{width:100%;box-sizing:border-box}.se-tw .st-tab{min-width:560px}.se-tw .st-tab th,.se-tw .st-tab td{padding-right:8px}.sq-fi{padding:12px 16px 16px}.sq-nm h2{font-size:24px}.sq-ph{font-size:19px}}`;
  const css = () => { if (!document.getElementById('css-seismes2')) { const s = document.createElement('style'); s.id = 'css-seismes2'; s.textContent = CSS; document.head.appendChild(s); } };

  // ---------- les 30 derniers jours (inchangé) ----------
  function Histo({ jours, hab, mob }) {
    const [r, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? Math.round(Math.max(240, Math.min(W * .8, 340))) : 200, pl = mob ? 4 : 30, pr = mob ? 4 : 8, pt = mob ? 12 : 8, pb = mob ? 26 : 22, n = jours.length, fs = mob ? 12 : 10.5;
    const top = Math.max(1, ...jours.map(d => d.n || 0), hab || 0) * 1.15, bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (top - v) / top, pas = top > 60 ? 20 : top > 25 ? 10 : 5, gr = [];
    for (let v = 0; v <= top; v += pas) gr.push(v);
    const [hv, ev] = xk.useLect(n, pl + bw / 2, W - pr - bw / 2), dl = d => `${+d.d.slice(8, 10)} ${MOISA[+d.d.slice(5, 7) - 1]}`;
    const cand = jours.map((d, i) => { const der = i === n - 1, st = mob ? 7 : 5; return ((i % st === 0 && n - 1 - i >= st * .6) || der) ? { i, x: pl + i * bw + bw / 2, t: der ? 'auj.' : dl(d), der } : null; }).filter(Boolean);
    const garde = xk.sansChev(cand.map(c => ({ x: c.der ? c.x - c.t.length * fs * .28 : c.x, w: c.t.length * fs * .56 })));
    const hy = ok(hab) ? Y(hab) : null;
    return html`<div class=${'se-histo xk-g' + (mob ? ' xk-bl' : '')} ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Nombre de séismes de magnitude 4,5 ou plus par jour, les 30 derniers jours" ...${ev}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>${!mob && html`<text x=${pl - 5} y=${Y(v) + 4} text-anchor="end" font-size="10.5" fill="#5B6680">${v}</text>`}`)}
      ${jours.map((d, i) => { const x = pl + i * bw, h = (H - pt - pb) * (d.n || 0) / top, der = i === n - 1, m = d.max || 0, c = der ? '#CFC6B5' : m >= 6 ? '#D9472B' : m >= 5.5 ? '#F08A3C' : '#F6C35A', g = mob ? Math.min(3, bw * .22) : 1.5;
        return html`<rect x=${x + g} y=${H - pb - h} width=${Math.max(1, bw - 2 * g)} height=${h} rx="2" fill=${c} opacity=${hv == null || hv === i ? 1 : .45}><title>${d.d} : ${d.n} séisme${d.n > 1 ? 's' : ''}${ok(d.max) ? `, le plus fort ${d1(d.max)}` : ''}</title></rect>`; })}
      ${mob && gr.map(v => v > 0 && html`<text x=${pl + 2} y=${Y(v) - 4} font-size=${fs} font-weight="600" fill="#5B6680" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${v}</text>`)}
      ${cand.map((c, k) => { const w = c.t.length * fs * .56, deb = !c.der && c.x - w / 2 < pl; return garde[k] && html`<text x=${deb ? pl : c.x} y=${H - 7} text-anchor=${c.der ? 'end' : deb ? 'start' : 'middle'} dx=${c.der ? bw / 2 : 0} font-size=${fs} fill="#5B6680">${c.t}</text>`; })}
      ${hy != null && html`<line x1=${pl} x2=${W - pr} y1=${hy} y2=${hy} stroke="#13224A" stroke-opacity=".6" stroke-dasharray="4 3"/><text x=${W - pr - 2} y=${hy - 5} text-anchor="end" font-size=${fs} font-weight=${mob ? 600 : 400} fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">d’habitude : ${d1(hab)} par jour</text>`}
      ${hv != null && html`<${xk.Bulle} x=${pl + hv * bw + bw / 2} W=${W} y0=${pt} y1=${H - pb} top=${pt} lignes=${[[hv === n - 1 ? 'Aujourd’hui (en cours)' : dl(jours[hv]), { c: '#5B6680', t: 12 }], [`${jours[hv].n || 0} séisme${jours[hv].n > 1 ? 's' : ''}`, { b: 1, t: 16 }], ok(jours[hv].max) && [`le plus fort : ${d1(jours[hv].max)}`, { t: 13 }]]}/>`}</svg>`}</div>`;
  }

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
    const bt = (lab, d, f) => html`<button type="button" class="sq-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="sq-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      ${outils(html`${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="sq-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="sq-ai">Pincez pour zoomer</span>`}`)}
      ${aide && html`<div class="sq-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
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

  return function Seismes() {
    const pnF = E.usePnx('seismes', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [D, setD] = useState(null), [errD, setErrD] = useState(false), [N, setN] = useState(null), [errN, setErrN] = useState(false), [F, setF] = useState(FOND), [errF, setErrF] = useState(false);
    const [V] = useState(() => { try { const v = E.ville ? E.ville() : null; return v && ok(v.la) && ok(v.lo) ? { nom: v.nom || v.n, la: +v.la, lo: +v.lo } : null; } catch (e) { return null; } });
    const [per, setPer] = useState(V ? 720 : 168), [coul, setCoul] = useState('age'), [volc, setVolc] = useState(true), [vue, setVue] = useState(V ? 'ville' : 'monde'), [sel, setSel] = useState(null), [rk, setRk] = useState(200);
    // repères de décor (plaques, étiquettes secondaires, noms des volcans) : masqués par défaut, activables ; séismes, volcans, ville et plus fort restent toujours
    const [rep, setRep] = useState(() => { try { return localStorage.getItem('emb-sq-reperes2') === '1'; } catch (e) { return false; } });
    const [toutS, setToutS] = useState(false), [toutV, setToutV] = useState(false), [toutP, setToutP] = useState(false), [comp, setComp] = useState(null), topRef = useRef(null), [hT, setHT] = useState(0), [cen, setCen] = useState(null);
    useEffect(() => { css(); xk.css(); const t0 = document.title; document.title = 'Séismes et volcans · Embellie'; document.body.classList.add('ocean');
      E.charge('seismes').then(setJ).catch(e => { console.warn(e); setErr(true); });
      fetch((window.DATA_BASE || '') + 'd/seismes/detail.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('detail ' + r.status); return r.json(); }).then(setD).catch(e => { console.warn(e); setErrD(true); });
      if (!FOND) chargeFond().then(setF).catch(e => { console.warn(e); setErrF(true); });
      return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { if (V && J && J.notables && !N && !errN) fetch((window.DATA_BASE || '') + 'd/seismes/' + J.notables, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('notables ' + r.status); return r.json(); }).then(setN).catch(e => { console.warn(e); setErrN(true); }); }, [J]);
    // hauteur réelle du titre posé sur la carte (ordinateur) : la zone libre de la carte commence dessous
    useEffect(() => { const e = topRef.current; if (!e || !window.ResizeObserver) return; const o = new ResizeObserver(() => setHT(Math.round(e.offsetHeight))); o.observe(e); setHT(Math.round(e.offsetHeight)); return () => o.disconnect(); }, [!!J, mob]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des séismes ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des séismes…</p></main>`;
    const setRepM = b => { setRep(b); try { localStorage.setItem('emb-sq-reperes2', b ? '1' : '0'); } catch (e) { /* navigation privée */ } };

    const now = Date.now(), M = J.monde || {}, VO = J.volcans || {}, P = J.pedago || {}, ES = { ...(J.etat_sources || {}), ...((D && D.etat_sources) || {}) };
    const retard = J.maj && now - Date.parse(J.maj.replace(/Z?$/, 'Z')) > 3 * 36e5;
    const usgsKO = ES.usgs === 'panne' || (!J.etat_sources && !M.jour);
    const MAGS = (P.mags || []).filter(x => x && x[1]), motM = m => { const x = MAGS.find(x => x[0] == null || m < x[0]); return x ? `${x[1]} : ${x[2]}` : ''; };
    const EV = D && Array.isArray(D.ev) ? (D._ev || (D._ev = D.ev.map(evO).filter(e => ok(e.la) && ok(e.lo) && ok(e.m) && ok(e.t)))) : [];
    const pl = PERIODES.find(p => p[0] === per) || PERIODES[1], tP = now - per * 36e5;
    const forts = EV.filter(e => e.m >= 4.5 && e.t >= tP), fortsTri = forts.slice().sort((a, b) => b.m - a.m || b.t - a.t);
    const pf = fortsTri[0] || (per === 168 ? jO(M.plus_fort_semaine) : per === 24 ? jO(M.plus_fort_jour) : null);
    const VL = (VO.liste || []).filter(x => x && x.nom && ok(x.la) && ok(x.lo));

    // ---------- autour de la ville choisie ----------
    const zoneV = V ? (J.zones || []).find(z => z.boite && V.lo >= z.boite[0] && V.lo <= z.boite[2] && V.la >= z.boite[1] && V.la <= z.boite[3]) : null;
    const srcZ = zoneV ? (zoneV.k === 'europe' ? (ES.renass === 'ok' || ES.emsc === 'ok') : ES.emsc === 'ok') : !usgsKO;
    const indispoV = V && (errD || !D || !srcZ);
    const avecD = V && D ? EV.map(e => ({ e, d: km(V.la, V.lo, e.la, e.lo) })) : [];
    const procheR = avecD.filter(o => o.d <= rk).sort((a, b) => b.e.t - a.e.t), ress = avecD.filter(o => ressentiA(V, o.e)).sort((a, b) => b.e.t - a.e.t);
    const fortR = procheR.slice().sort((a, b) => b.e.m - a.e.m)[0];
    const mminV = zoneV ? zoneV.m : 4.5;
    // le dernier séisme notable de la région : magnitude 4 ou plus à moins de 300 km, dans les archives (depuis 1990) ou les 30 derniers jours
    const notable = (() => { if (!V) return null; let best = null;
      for (const o of avecD) if (o.e.m >= 4 && o.d <= 300 && (!best || o.e.t > best.t)) best = { t: o.e.t, m: o.e.m, d: o.d, la: o.e.la, lo: o.e.lo, c: o.e.c, l: o.e.l };
      for (const a of (N && N.ev) || []) { const t = Date.parse(a[0] + 'T12:00:00Z'); if (best && t <= best.t) continue; const d = km(V.la, V.lo, a[1], a[2]); if (a[3] >= 4 && d <= 300) best = { t, m: a[3], d, la: a[1], lo: a[2], c: a[4], jour: true }; }
      return best; })();
    const volcV = V ? VL.map(x => ({ x, d: km(V.la, V.lo, x.la, x.lo) })).filter(o => o.d <= 300).sort((a, b) => a.d - b.d) : [];
    const nR = ress.length, phraseV = !V ? null : indispoV ? `Séismes autour de ${V.nom} : données indisponibles pour l’instant`
      : nR ? `${nR} séisme${nR > 1 ? 's' : ''} probablement ressenti${nR > 1 ? 's' : ''} autour de ${V.nom} ces 30 derniers jours` : `Aucun séisme ressenti autour de ${V.nom} ces 30 derniers jours`;

    // ---------- la réponse en une ligne ----------
    const jr = M.jour || null, nj = jr && ok(jr.n) ? jr.n : null;
    const quoiM = usgsKO ? 'Séismes dans le monde : données indisponibles' : nj != null ? `${nj} séisme${nj > 1 ? 's' : ''} de magnitude 4,5 ou plus en 24${NB}h dans le monde${jr.mot ? `, ${jr.mot}` : ''}` : 'Séismes dans le monde';
    const pfTxt = pf ? `Le plus fort ${pl[2]} : magnitude ${d1(pf.m)} ${pf.l || ''}` : null;
    const quoi = V ? phraseV : quoiM;
    // téléphone : la réponse tient en une ligne (le détail est dans la fiche)
    const tient = t => t.length * 6.75 <= (document.documentElement.clientWidth || innerWidth) - 46, court1 = (...L) => L.find(tient) || L[L.length - 1];
    const quoiC = V ? (indispoV ? court1(`Autour de ${V.nom} : données indisponibles`, 'Près de chez toi : données indisponibles')
        : nR ? court1(`${nR} séisme${nR > 1 ? 's' : ''} ressenti${nR > 1 ? 's' : ''} autour de ${V.nom} en 30 jours`, `${V.nom} : ${nR} séisme${nR > 1 ? 's' : ''} ressenti${nR > 1 ? 's' : ''} en 30 jours`, `${nR} séisme${nR > 1 ? 's' : ''} ressenti${nR > 1 ? 's' : ''} en 30 jours`)
        : court1(`Aucun séisme ressenti autour de ${V.nom} en 30 jours`, `${V.nom} : aucun séisme ressenti en 30 jours`, 'Aucun séisme ressenti près de chez toi en 30 jours', 'Aucun séisme ressenti en 30 jours'))
      : usgsKO ? 'Monde : données indisponibles' : nj != null ? `${nj} séisme${nj > 1 ? 's' : ''} forts en 24${NB}h${jr.mot ? `, ${jr.mot}` : ''}` : quoiM;
    const pill = retard ? { n: 1, t: `Données du ${dateL(Date.parse(J.maj.replace(/Z?$/, 'Z')), false)} à ${hm(loc(Date.parse(J.maj.replace(/Z?$/, 'Z'))))} : mise à jour en retard` }
      : V ? (usgsKO ? { n: 1, t: 'Dans le monde : données indisponibles' } : { n: 0, t: nj != null ? `Dans le monde : ${nj} séismes forts en 24${NB}h${jr.mot ? `, ${jr.mot}` : ''}` : pfTxt })
      : usgsKO ? { n: 1, t: 'La source mondiale (USGS) ne répond pas : nouvel essai dans l’heure' } : pfTxt ? { n: pf.m >= 6.5 ? 2 : pf.m >= 6 ? 1 : 0, t: pfTxt } : null;

    // ---------- mise en page : carte plein cadre sous l'en-tête, titre posé dessus, fiche à droite (tiroir sur mobile) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const OUT = 44;   // téléphone : la rangée des outils (repères, vue d'ensemble), au-dessus du ruban, hors de la zone libre
    const hautT = mob ? 62 : Math.max(150, hT + 26), basM = mob ? TIROIR + 10 + RUB + 8 + OUT : 52, droiteM = mob ? 0 : pnF ? Wv - 16 : Math.min(Wv, Math.max(0, Wv - (Math.max(16, (Wv - 1240) / 2) + 384) - 16));
    const Z = [0, hautT, mob ? Wv : droiteM, Hm - basM];   // zone libre : aucun point ni étiquette ailleurs (titre, ruban, fiche, légende)
    const zw = Z[2] - Z[0], zh = Z[3] - Z[1];
    const coulE = e => coul === 'prof' ? coulProf(e) : coulAge(e, now), kR = mob ? 1.05 : 1;

    // vue « monde » : équirectangulaire, latitudes 82 N à 66 S dans la hauteur libre, la carte fait le tour de la Terre (trois copies)
    const LA1 = 82, LA0 = -66, ppd = zh / (LA1 - LA0), IW = 360 * ppd;
    const Pm = (lo, la) => [(lo + 180) * ppd, Z[1] + (LA1 - la) * ppd];
    const cenE = cen && EV.find(e => e.id === cen), cxM = cenE ? cenE.lo : pf ? pf.lo : 20, dec = Math.round((cxM + 180) * ppd + IW - (Z[0] + zw / 2));
    const bMonde = n => { const s = cl(n.s, 1, 60), W = IW * s, x = ((n.x % W) + W) % W - W; return { s, x, y: cl(n.y, Z[3] - Z[3] * s, Z[1] - Z[1] * s) }; };
    // vue « autour de la ville » : projection locale (longitudes resserrées par cos(latitude)), le cercle du rayon tient dans la zone libre
    const kV = V ? Math.cos(V.la * RAD) : 1, ppdV = Math.min(zw, zh) / 2 / (rk * 1.16 / 111.2), cxV = Z[0] + zw / 2, cyV = Z[1] + zh / 2;
    const nlo = lo => V ? V.lo + ((lo - V.lo + 540) % 360) - 180 : lo;
    const Pv = (lo, la) => [cxV + (nlo(lo) - V.lo) * kV * ppdV, cyV - (la - V.la) * ppdV];
    const bVille = n => { const s = cl(n.s, .06, 14), bx = (cxV - n.x) / s, by = (cyV - n.y) / s, lo = V.lo + (bx - cxV) / (kV * ppdV), la = V.la - (by - cyV) / ppdV;
      const lo2 = cl(lo, V.lo - 170, V.lo + 170), la2 = cl(la, -75, 84); return { s, x: cxV - (cxV + (lo2 - V.lo) * kV * ppdV) * s, y: cyV - (cyV - (la2 - V.la) * ppdV) * s }; };
    const enVille = vue === 'ville' && V;
    const base = F ? baseDe(enVille ? `v${V.la},${V.lo},${ppdV.toFixed(3)},${Z[0]},${Z[1]},${zw},${zh}` : `m${ppd.toFixed(4)},${Z[1]}`, () => enVille ? chemins(F, Pv, 200 * kV * ppdV) : chemins(F, Pm, 180 * ppd)) : null;

    // ce qu'on pose sur la carte : séismes de la période (les petits seulement de près), volcans, ville et cercle du rayon
    const evCarte = EV.filter(e => e.t >= tP).sort((a, b) => a.m - b.m);
    const rendu = Vw => {
      const pts = [], W1 = IW * Vw.s, dansZ = (x, y, r = 0) => x >= Z[0] - r && x <= Z[2] + r && y >= Z[1] - r && y <= Z[3] + r;
      const ecran = (lo, la) => { if (enVille) { const b = Pv(lo, la); return [[b[0] * Vw.s + Vw.x, b[1] * Vw.s + Vw.y]]; } const b = Pm(lo, la), out = [];
        for (let n = 0; n < 3; n++) { const x = b[0] * Vw.s + Vw.x + n * W1; if (x > Z[0] - 30 && x < Z[2] + 30) out.push([x, b[1] * Vw.s + Vw.y]); } return out; };
      const petits = enVille || Vw.s >= 3.5;
      for (const e of evCarte) { if (e.m < 4.5 && !petits) continue; const r = rayon(e.m) * kR; for (const [x, y] of ecran(e.lo, e.la)) if (dansZ(x, y, -1)) pts.push({ x, y, r, e, k: e.id + '|' + x.toFixed(0) }); }
      const vpts = []; if (volc) for (const x of VL) for (const [px, py] of ecran(x.lo, x.la)) if (dansZ(px, py, -1)) vpts.push({ x: px, y: py, v: x, k: 'V:' + x.nom + px.toFixed(0) });
      const vc = enVille ? ecran(V.lo, V.la)[0] : null, rpx = rk / 111.2 * ppdV * Vw.s;
      // étiquettes : le séisme choisi, la ville, le plus fort de la période, puis les plus forts suivants (dans le monde, ou dans le rayon autour de la ville), s'il y a la place
      const selE = sel && EV.find(e => e.id === sel), lab = [];
      { const parE = new Map(); pts.forEach(p => { if (!parE.has(p.e.id)) parE.set(p.e.id, []); parE.get(p.e.id).push(p); });
        const nomE = e => `${d1(e.m)} · ${e.c || ''}`.replace(/ · $/, ''), ajE = (e, pr) => (parE.get(e.id) || []).forEach(p => lab.push({ k: p.k, x: p.x, y: p.y, r: p.r, t: nomE(e), c: d1(e.m), pr }));
        if (selE) ajE(selE, 9); if (vc && dansZ(vc[0], vc[1])) lab.push({ k: 'ville', x: vc[0], y: vc[1], r: 6, t: V.nom, pr: 8 });
        if (pf && pf !== selE) ajE(pf, 7);
        if (rep) (enVille ? evCarte.filter(e => km(V.la, V.lo, e.la, e.lo) <= rk * 1.6).sort((a, b) => b.m - a.m).slice(0, 8) : evCarte.filter(e => e.m >= 4.5).sort((a, b) => b.m - a.m).slice(0, 8)).forEach(e => e !== pf && e !== selE && ajE(e, 3));
        if (rep && (enVille || Vw.s >= 4)) vpts.forEach(p => lab.push({ k: p.k, x: p.x, y: p.y, r: 6, t: p.v.nom, pr: 2 })); }
      lab.sort((a, b) => b.pr - a.pr);
      const pl2 = placeEti(lab, [...pts, ...vpts.map(p => ({ ...p, r: 7 })), ...(vc ? [{ x: vc[0], y: vc[1], r: 7, k: 'ville' }] : [])], Z);
      const f = n => n.toFixed(1);
      const copies = enVille ? [0] : [0, 1, 2];
      return html`<${FondC} B=${base} vw=${Vw} W=${Wv} H=${Hm} n=${copies.length} W1=${W1} Hb=${Z[3]} rep=${rep} mob=${mob}/><svg width=${Wv} height=${Hm} viewBox=${`0 0 ${Wv} ${Hm}`} role="img" aria-label=${enVille ? `Carte des séismes autour de ${V.nom}, rayon de ${rk} km` : `Carte du monde des séismes ${pl[3]}`}>
        <defs><clipPath id="sq-zl"><rect x=${Z[0]} y=${Z[1]} width=${zw} height=${zh}/></clipPath></defs>
        ${Z[2] < Wv && html`<rect x=${Z[2]} y="0" width=${Wv - Z[2]} height=${Hm} fill="#0B1428" fill-opacity=".55"/>`}
        <g clip-path="url(#sq-zl)">
          ${vc && html`<ellipse cx=${f(vc[0])} cy=${f(vc[1])} rx=${f(rpx)} ry=${f(rpx)} fill="#fff" fill-opacity=".05" stroke="#fff" stroke-opacity=".7" stroke-width="1.3" stroke-dasharray="5 5"/>`}
          ${pts.map(p => { const e = p.e, ch = selE === e, r = p.r; return html`<circle key=${p.k} cx=${f(p.x)} cy=${f(p.y)} r=${f(r)} fill=${coulE(e)} fill-opacity=${now - e.t < 864e5 ? .95 : .82} stroke=${ch ? '#fff' : now - e.t < 2592e5 ? 'rgba(255,255,255,.85)' : 'rgba(30,42,72,.85)'} stroke-width=${ch ? 2.5 : .8} style="cursor:pointer" onClick=${() => { setSel(e.id); }}><title>${`Magnitude ${d1(e.m)} ${e.l || ''}`}</title></circle>${ch && html`<circle cx=${f(p.x)} cy=${f(p.y)} r=${f(r + 6)} fill="none" stroke="#fff" stroke-width="1.5" stroke-opacity=".8"/>`}`; })}
          ${vpts.map(p => html`<path key=${p.k} d=${`M${f(p.x)} ${f(p.y - 6)}L${f(p.x + 5.5)} ${f(p.y + 4)}L${f(p.x - 5.5)} ${f(p.y + 4)}Z`} fill=${agite(p.v) ? '#F6C35A' : '#FF6A3D'} stroke="#0E1A33" stroke-width="1"><title>${`${p.v.nom} (${p.v.pays || ''}) : ${etatV(p.v)}`}</title></path>`)}
          ${vc && html`<circle cx=${f(vc[0])} cy=${f(vc[1])} r="6" fill="#fff" stroke="#0E1A33" stroke-width="2"/>`}
          ${lab.map(l => { const q = pl2.get(l.k); if (!q) return null; const b = q.bx, an = q.c === 'd' ? 'start' : q.c === 'g' ? 'end' : 'middle'; return html`<text x=${f(an === 'start' ? b[0] + 2 : an === 'end' ? b[2] - 2 : (b[0] + b[2]) / 2)} y=${f(b[1] + 15)} text-anchor=${an} font-size=${l.k === 'ville' ? 14 : 12.5} font-weight=${l.k === 'ville' || l.pr >= 7 ? 700 : 600} fill=${l.k.startsWith('V:') ? '#FFD9C8' : '#fff'} paint-order="stroke" stroke="#0E1A33" stroke-width="3.5" stroke-linejoin="round" pointer-events="none">${q.t}</text>`; })}
        </g></svg>`; };

    // ---------- la fiche ----------
    const selE = sel && EV.find(e => e.id === sel);
    const FicheE = ({ e, lab, retour }) => { const lk = lien(e), dv = V ? km(V.la, V.lo, e.la, e.lo) : null, c = magC(e.m);
      return html`<div class="sq-fi">${retour && html`<button type="button" class="sq-x" onClick=${() => setSel(null)}>← ${retour}</button>`}<p class="sq-lab">${lab}</p>
        <div class="sq-mg"><b style=${`background:${c};color:${e.m >= 6 ? '#fff' : '#13224A'}`}><small>M</small>${d1(e.m)}</b><span>${M1(motM(e.m))}</span></div>
        <div class="sq-nm"><h2>${M1(e.l || e.c || 'Lieu inconnu')}</h2><span>${M1(quand(e.t, now))}${dv != null ? ` · ${ouV(V, e)}` : ''}</span></div>
        <dl class="sq-dl"><div><dt>Profondeur</dt><dd>${ok(e.p) ? `${ent(e.p)}${NB}km` : '—'}${ok(e.p) && html`<small>${profMot(e.p)}</small>`}</dd></div>
          <div><dt>Date</dt><dd>${dateL(e.t)}<small>à ${hm(loc(e.t))} (heure de votre appareil)</small></dd></div>
          ${e.tem > 0 && html`<div><dt>Témoignages</dt><dd>${ent(e.tem)}<small>personnes l’ont signalé (USGS)</small></dd></div>`}
          ${V && ressentiA(V, e) && html`<div><dt>À ${V.nom}</dt><dd>probablement ressenti<small>estimation selon la magnitude et la distance</small></dd></div>`}</dl>
        ${e.ts && html`<div class="sq-mn sq-av"><b>Séisme fort en mer</b>Le centre d’alerte aux tsunamis publie des informations (tsunami.gov). En cas d’alerte, suivez les consignes des autorités locales.</div>`}
        <p class="sq-src">Source ${SRCN[e.s] || e.s}${lk && html` · <a href=${lk} target="_blank" rel="noopener">fiche détaillée ↗</a>`}. Les magnitudes des premières heures peuvent encore être corrigées.</p></div>`; };
    const FicheV = () => html`<div class="sq-fi"><p class="sq-lab">Autour de ${V.nom}</p>
      <p class=${'sq-ph' + (!indispoV && !nR ? ' sq-ok' : '')}>${phraseV}</p>
      ${!indispoV && html`<p class="sq-src" style="margin-top:-4px">${nR ? 'Estimation selon la magnitude, la distance et la profondeur : les catalogues ne disent pas qui l’a senti.' : 'Estimation selon la magnitude, la distance et la profondeur de chaque séisme enregistré.'}</p>`}
      <div class="sq-ry" role="group" aria-label="Rayon autour de la ville">${RAYONS.map(r => html`<button type="button" aria-pressed=${rk === r} onClick=${() => setRk(r)}>${r}${NB}km</button>`)}</div>
      ${indispoV ? html`<div class="sq-mn sq-av"><b>Données indisponibles</b>${errD || !D ? 'La liste détaillée des séismes ne se charge pas.' : `La source des petits séismes de cette région (${zoneV && zoneV.k === 'europe' ? 'RéNaSS et EMSC' : zoneV ? 'EMSC' : 'USGS'}) ne répond pas.`} On ne peut pas dire s’il y a eu un séisme. Nouvel essai dans l’heure.</div>`
        : html`<dl class="sq-dl"><div><dt>Enregistrés à moins de ${rk}${NB}km</dt><dd>${procheR.length}<small>en 30 jours, magnitude ${d1(mminV)} et plus</small></dd></div>
          <div><dt>Le plus fort</dt><dd>${fortR ? html`magnitude ${d1(fortR.e.m)}<small>${dateC(fortR.e.t)}, ${ouV(V, fortR.e)}</small>` : '—'}</dd></div></dl>
        ${ress.length > 0 && html`<ul class="sq-li">${ress.slice(0, 4).map(o => html`<li><span>${mag(o.e.m)}</span><span><button type="button" onClick=${() => { setSel(o.e.id); }}>${M1(o.e.l || o.e.c || '')}</button><em>${M1(quand(o.e.t, now))} · ${ouV(V, o.e)}</em></span></li>`)}</ul>`}`}
      <div class="sq-mn"><b>Dernier séisme notable de la région</b>${notable ? html`Magnitude ${d1(notable.m)} ${notable.jour ? `le ${dateL(notable.t)}` : quand(notable.t, now)}, ${ouV(V, notable)}${notable.c ? ` (${notable.c})` : ''}.`
        : errN ? 'Archives indisponibles pour l’instant.' : !N && J.notables ? 'Chargement des archives…' : J.notables ? `Aucun séisme de magnitude 4 ou plus à moins de 300${NB}km depuis 1990 dans les catalogues.` : 'Archives pas encore disponibles.'}
        <span class="sq-mu" style="display:block;font-size:12px;margin-top:3px">Magnitude 4 ou plus, à moins de 300${NB}km.</span></div>
      ${volcV.length > 0 && html`<div class="sq-mn sq-av"><b>Volcan${volcV.length > 1 ? 's' : ''} actif${volcV.length > 1 ? 's' : ''} à moins de 300${NB}km</b>${volcV.map(o => `${o.x.nom} (${etatV(o.x)}, à ${kmR(o.d)} km)`).join(' ; ')}.</div>`}
      <p class="sq-src">${zoneV ? `Petits séismes suivis dans cette région (${zoneV.nom}) dès la magnitude ${d1(zoneV.m)} : ${zoneV.k === 'europe' ? 'RéNaSS et EMSC' : 'EMSC'}.` : 'Ici, seuls les séismes de magnitude 4,5 et plus (USGS) sont connus.'}</p></div>`;
    const ficheMonde = () => !D && !errD ? html`<div class="sq-fi"><p class="sq-mu">Chargement…</p></div>` : usgsKO ? html`<div class="sq-fi"><p class="sq-lab">Dans le monde</p><p class="sq-ph">Séismes dans le monde : données indisponibles</p><div class="sq-mn sq-av"><b>Source en panne</b>L’USGS, qui recense les séismes de magnitude 4,5 et plus dans le monde, ne répond pas. On ne peut pas dire combien il y en a eu. Nouvel essai dans l’heure.</div></div>`
      : pf ? html`<${FicheE} e=${pf} lab=${`Le plus fort ${pl[2]}`}/>` : html`<div class="sq-fi"><p class="sq-lab">Dans le monde</p><p class="sq-ph">Aucun séisme de magnitude 4,5 ou plus ${pl[3]}</p></div>`;
    const fiche = selE ? html`<${FicheE} e=${selE} lab="Séisme choisi" retour=${enVille ? `Autour de ${V.nom}` : `Le plus fort ${pl[2]}`}/>` : enVille ? FicheV() : ficheMonde();

    // ---------- légende, ruban, titre ----------
    const echC = coul === 'prof' ? PROF : AGE.slice(0, per <= 24 ? 1 : per <= 168 ? 3 : 4);
    const leg = html`<span class="sq-lg">${echC.map(a => html`<span><i style=${`background:${a[1]}`}></i>${a[2]}</span>`)}<span>cercle : magnitude</span>${volc && html`<span><i class="sq-tri"></i>volcan en éruption</span>`}${rep && html`<span><i class="sq-pq"></i>plaques</span>`}</span>`;
    const chip = (on, set, contenu, lab) => html`<button type="button" aria-pressed=${on} onClick=${set} aria-label=${lab}>${contenu}</button>`;
    const sw = html`<div class="sq-sw" role="group" aria-label="Choisir la vue">
      ${chip(!enVille, () => { setVue('monde'); setSel(null); }, html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>Monde`)}
      ${V && chip(!!enVille, () => { setVue('ville'); setSel(null); }, html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>Autour de ${V.nom}`)}
      <span class="sq-sep" aria-hidden="true"></span>
      ${PERIODES.map(p => chip(per === p[0], () => setPer(p[0]), p[1], `Séismes ${p[3]}`))}
      <span class="sq-sep" aria-hidden="true"></span>
      ${chip(coul === 'prof', () => setCoul(coul === 'prof' ? 'age' : 'prof'), 'Profondeur', 'Couleur des cercles selon la profondeur')}
      ${chip(volc, () => setVolc(!volc), html`<svg width="13" height="12" viewBox="0 0 13 12" aria-hidden="true"><path d="M6.5 1L12 11H1z" fill="#FF6A3D"/></svg>Volcans`, 'Volcans en éruption')}</div>`;
    // interrupteur des repères : pastille « Repères » (œil barré quand ils sont masqués), en blanc quand ils sont affichés
    const btRep = html`<button type="button" class="sq-ens sq-rp" role="switch" aria-checked=${rep} aria-label=${rep ? 'Masquer les repères (plaques, noms)' : 'Afficher les repères (plaques, noms)'} title=${rep ? 'Masquer les repères' : 'Afficher les repères : plaques, noms des séismes et des volcans'} onClick=${() => setRepM(!rep)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${rep ? html`<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>` : html`<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`}</svg>Repères</button>`;
    const pj = loc(Date.parse(J.date + 'T12:00:00'));
    const titre = html`<div class="sq-ti"><h1>Séismes et volcans</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOISA[pj.mo]}` : `Tremblements de terre et éruptions dans le monde entier · suivi du ${pj.j} ${dateL(Date.parse(J.date + 'T12:00:00'))}`}</p></div>`;
    const alerte = retard || usgsKO || indispoV;
    const verdict = mob ? html`<p class=${'sq-un' + (alerte ? ' sq-unl' : '')} title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'sq-p' + (alerte ? 1 : pill ? pill.n : 0)}></i>${retard ? `${quoiC} · ${pill.t.replace(/^Données/, 'données')}` : quoiC}</p>`
      : html`<div class="sq-vd"><b>${quoi}</b>${pill && html`<span class=${'sq-pl sq-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const A6 = (D && D.annee) || null, MA = M.annee || {};
    const band = html`<span>Depuis le 1er janvier : <b>${A6 ? A6.n : ok(MA.m6) ? MA.m6 : '—'} séismes de magnitude 6 ou plus</b> (${A6 && ok(A6.hab_date) ? `${d1(A6.hab_date)} d’habitude à cette date` : ok(MA.m6_hab) ? `${d1(MA.m6_hab)} par an d’habitude` : '—'})</span>`;
    const vide = errD ? 'La liste des séismes ne se charge pas : carte indisponible pour l’instant. Reviens dans un moment.' : errF ? 'Le fond de carte ne se charge pas. Reviens dans un moment.' : null;
    // outils de la carte (zoom, vue d'ensemble, repères) : hors de la zone libre, dans le bandeau du bas (ordinateur) ou au bout du ruban (téléphone)
    const outils = c => html`<div class="sq-ou" style=${mob ? `position:absolute;z-index:4;right:12px;bottom:${TIROIR + 10 + RUB + 8}px` : 'position:absolute;z-index:4;left:max(16px,calc((100vw - 1240px)/2));bottom:8px'}>${c}${btRep}</div>`;
    const carte = html`<${Geste} key=${enVille ? `v${rk}|${Hm}|${Wv}|${Z[1]}` : `m${dec}|${Hm}|${Wv}|${Z[1]}`} v0=${{ s: 1, x: enVille ? 0 : -dec, y: 0 }} borne=${enVille ? bVille : bMonde} mob=${mob} outils=${outils} rendu=${rendu}/>`;
    const haut = mob ? html`<section class="sq sq-m" style="margin-top:-16px">
        <div class="sq-map" style=${`height:${Hm}px`}>${carte}<div class="sq-gr" style=${`height:${hautT}px`}></div>${vide && html`<div class="sq-vide" role="status">${vide}</div>`}
          <div class="sq-top">${titre}${verdict}</div>
          <div class="sq-bg" style=${`height:${basM}px`}></div><div class="sq-bas" style=${`bottom:${TIROIR + 10}px`}><div class="sq-rub">${sw}</div></div></div>
        <div class="sq-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}<div class="sq-lgm">${leg}<br/>Touchez un cercle pour sa fiche. ${band}</div></div></section>`
      : html`<section class="sq sq-d" style="margin-top:-22px">
        <div class="sq-map" style=${`height:${Hm}px`}>${carte}<div class="sq-gr" style=${`height:${hautT}px`}></div>${vide && html`<div class="sq-vide" role="status" style=${`left:${Z[0] + zw / 2}px`}>${vide}</div>`}
          <div class="sq-top" ref=${topRef}>${titre}${verdict}${sw}</div>
          <aside class=${'sq-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="seismes"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="seismes"/>`}
          <div class="sq-sb"><div style="flex:none;width:300px"></div><div class="sq-sbt">${band}${leg}</div></div></div></section>`;

    // ---------- sous la carte ----------
    const blocVille = V ? html`<${StBloc} titre=${`Autour de ${V.nom}`} sous=${`Séismes des 30 derniers jours à moins de ${rk} km · magnitude ${d1(mminV)} et plus${zoneV ? '' : ' (seuls les séismes forts sont connus dans cette région)'}`}
        droite=${html`<div class="sq-ry" role="group" aria-label="Rayon">${RAYONS.map(r => html`<button type="button" aria-pressed=${rk === r} onClick=${() => setRk(r)}>${r}${NB}km</button>`)}</div>`}>
        ${indispoV ? html`<p class="se-av">Données indisponibles pour l’instant : on ne peut pas dire s’il y a eu un séisme autour de ${V.nom}.</p>`
          : procheR.length ? (mob ? html`<${xk.Fiches} items=${procheR.map(o => ({ t: html`<button type="button" class="se-lk" onClick=${() => { setSel(o.e.id); setVue('ville'); scrollTo({ top: 0, behavior: 'smooth' }); }}>${M1(o.e.l || o.e.c || '—')}</button>`, d: mag(o.e.m), s: `${M1(quand(o.e.t, now))} · ${ouV(V, o.e)}${ressentiA(V, o.e) ? ' · probablement ressenti' : ''}` }))}/>`
            : html`<div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', 'Distance']} al=${['l', 'l', 'l', 'r']} lignes=${(toutP ? procheR : procheR.slice(0, 12)).map(o => [M1(quand(o.e.t, now)), mag(o.e.m), html`<button type="button" class="se-lk" onClick=${() => { setSel(o.e.id); setVue('ville'); scrollTo({ top: 0, behavior: 'smooth' }); }}>${M1(o.e.l || o.e.c || '—')}</button>${ressentiA(V, o.e) ? html` <span class="st-niv" style="background:#F6C35A;color:#13224A">probablement ressenti</span>` : ''}`, `${kmR(o.d)}${NB}km ${dir(V, o.e.la, o.e.lo).replace(/^(au|à l’) ?/, '')}`])}/>${procheR.length > 12 && html`<button type="button" class="xk-more" onClick=${() => setToutP(!toutP)}>${toutP ? 'Voir moins' : `Voir les ${procheR.length}`}</button>`}</div>`)
          : html`<p class="se-p">Aucun séisme de magnitude ${d1(mminV)} ou plus enregistré à moins de ${rk}${NB}km ces 30 derniers jours.</p>`}</${StBloc}>`
      : html`<${StBloc} titre="Près de chez toi" sous="Choisis ta ville dans la recherche du site : cette page te dira si la terre a tremblé autour de chez toi, et quel a été le dernier séisme notable de ta région."/>`;
    // l'année : séismes de magnitude 6 et plus, cumulés
    const an = A6 ? A6.an : +J.date.slice(0, 4), c6 = A6 && A6.clim && A6.y ? { clim: A6.clim, y: A6.y, pas: A6.pas || 1, ans: A6.ans || {} } : null;
    const ys6 = c6 ? Object.keys(c6.ans).map(Number) : [], rec6 = c6 ? ys6.reduce((b, y) => { const a = c6.ans[y]; return a && a.length && (!b || a[a.length - 1] > b[1]) ? [y, a[a.length - 1]] : b; }, null) : null;
    const cmp = comp || [rec6 && rec6[0], an - 1].filter((y, i, a) => y && ys6.includes(y) && a.indexOf(y) === i);
    const top = (A6 && A6.top) || [], t0 = top[0];
    const chiffres = [A6 && { l: `Magnitude 6 ou plus en ${an}`, v: String(A6.n), s: ok(A6.hab_date) ? `${d1(A6.hab_date)} d’habitude à cette date${A6.rang ? ` · ${A6.rang[0] === 1 ? '1ʳᵉ' : A6.rang[0] + 'ᵉ'} année sur ${A6.rang[1]}` : ''}` : '' },
      A6 ? { l: `Magnitude 7 ou plus en ${an}`, v: String(A6.n7), s: ok(MA.m7_hab) ? `${d1(MA.m7_hab)} par an d’habitude` : '' } : ok(MA.m7) && { l: `Magnitude 7 ou plus en ${an}`, v: String(MA.m7), s: ok(MA.m7_hab) ? `${d1(MA.m7_hab)} par an d’habitude` : '' },
      t0 && { l: `Le plus fort de ${an}`, v: `M${NB}${d1(t0.m)}`, c: t0.m >= 7 ? '#C4322B' : null, s: `${t0.lieu || ''}, ${dateL(Date.parse(t0.t))}` },
      M.semaine && ok(M.semaine.n) && { l: 'Séismes forts cette semaine', v: String(M.semaine.n), s: `magnitude 4,5 et plus${ok(M.semaine.hab) ? ` · ${ent(M.semaine.hab)} d’habitude` : ''}` }].filter(Boolean);
    const blocAn = (chiffres.length > 0 || c6) && html`<${StBloc} titre=${`L’année ${an} dans le monde`} sous=${usgsKO ? 'Données mondiales indisponibles pour l’instant (USGS)' : 'Depuis le 1er janvier, comparé aux années 2001 à 2025'}>
      ${chiffres.length > 0 && html`<${StChiffres} items=${chiffres}/>`}
      ${c6 && html`<div style="margin-top:16px"><${SvAnnee} titre="Séismes de magnitude 6 ou plus, cumulés depuis le 1er janvier" c=${c6} an=${an} fmt=${(x, ax) => ax ? ent(x) : `${ent(x)} séismes`} unite="Nombre de séismes de magnitude 6 ou plus" mob=${mob} comp=${cmp} setComp=${setComp} noms=${rec6 ? { [rec6[0]]: 'la plus active' } : {}}
        sous=${`Monde entier · en pointillés, la moyenne 2001-2025${rec6 ? ` · année la plus active : ${rec6[0]} (${rec6[1]})` : ''}`}/></div>`}
      ${top.length > 0 && html`<div style="margin-top:16px"><p class="sq-lab" style="margin-bottom:6px">Les plus forts de l’année</p>${mob ? html`<${xk.Fiches} items=${top.map(s => ({ t: M1(s.lieu || s.court || '—'), d: mag(s.m), s: `${dateL(Date.parse(s.t))} · ${ok(s.prof) ? `${ent(s.prof)} km de profondeur` : ''}` }))}/>`
        : html`<div class="se-tw"><${StTab} tetes=${['Date', 'Magnitude', 'Où', 'Profondeur']} al=${['l', 'l', 'l', 'r']} lignes=${top.map(s => [dateL(Date.parse(s.t)), mag(s.m), M1(s.lieu || s.court || '—'), ok(s.prof) ? html`${ent(s.prof)}${NB}km <span class="se-h">· ${s.prof_mot || ''}</span>` : '—'])}/></div>`}</div>`}</${StBloc}>`;
    // volcans : près de la ville d'abord, puis les nouveaux, les éruptions, l'agitation
    const erup = VL.filter(x => !agite(x)), agit = VL.filter(agite), proV = new Set(volcV.map(o => o.x.nom));
    const ordV = [...VL.filter(x => proV.has(x.nom)), ...VL.filter(x => !proV.has(x.nom) && x.nouveau), ...erup.filter(x => !proV.has(x.nom) && !x.nouveau), ...agit.filter(x => !proV.has(x.nom) && !x.nouveau)], Vv = toutV ? ordV : ordV.slice(0, 9);
    const depuis = x => x.depuis && /^\d{4}-\d\d/.test(x.depuis) ? `depuis ${MOISA[+x.depuis.slice(5, 7) - 1]} ${x.depuis.slice(0, 4)}` : '';
    const VF = (VO.france || []).filter(x => x && x.nom);
    const blocV = J.volcans === null ? html`<${StBloc} titre="Volcans en éruption"><p class="se-av">Données indisponibles pour l’instant : le Global Volcanism Program (Smithsonian) ne répond pas.</p></${StBloc}>`
      : VL.length > 0 && html`<${StBloc} titre="Volcans en éruption" sous=${`${ok(VO.n_eruption) ? VO.n_eruption : erup.length} volcans en éruption${(ok(VO.n_agitation) ? VO.n_agitation : agit.length) ? ` et ${ok(VO.n_agitation) ? VO.n_agitation : agit.length} en agitation` : ''} dans le monde${proV.size ? ` · en haut, près de ${V.nom}` : ''}`} droite=${ordV.length > 9 && !mob ? html`<button type="button" class="se-bt" onClick=${() => setToutV(!toutV)}>${toutV ? 'Voir moins' : `Voir les ${ordV.length}`}</button>` : null}>
      ${VF.length > 0 && html`<div class="se-ch">${VF.map(x => html`<span><i style=${`background:${calmeC(x.etat || '')}`}></i>${x.nom} <em>${[x.ou, x.etat].filter(Boolean).join(' · ')}</em></span>`)}</div>`}
      ${mob ? html`<${xk.Fiches} items=${ordV.map(x => ({ t: x.nom, d: x.nouveau ? html`<span class="st-niv" style="background:#F08A3C;color:#fff">nouveau</span>` : null, s: [x.pays, agite(x) ? etatV(x) : depuis(x) || etatV(x), proV.has(x.nom) ? `à ${kmR(km(V.la, V.lo, x.la, x.lo))} km de ${V.nom}` : ''].filter(Boolean).join(' · ') }))}/>`
        : html`<${StTab} tetes=${['Volcan', 'Pays', 'État']} al=${['l', 'l', 'r']} lignes=${Vv.map(x => [x.nom, x.pays || '—', html`${x.nouveau && html`<span class="st-niv" style="background:#F08A3C;color:#fff;margin-right:6px">nouveau</span>`}${agite(x) ? html`<span class="se-mu">${etatV(x)}</span>` : depuis(x) || (x.nouveau ? '' : etatV(x))}${proV.has(x.nom) ? html` <span class="se-mu">· à ${kmR(km(V.la, V.lo, x.la, x.lo))} km de ${V.nom}</span>` : ''}`])}/>`}
      ${VO.txt && html`<p class="se-p" style="margin-top:10px">${VO.txt}</p>`}</${StBloc}>`;
    // derniers séismes forts (période choisie)
    const S = forts.slice().sort((a, b) => b.t - a.t), Sv = toutS ? S : S.slice(0, 10);
    const voir = e => { setSel(e.id); setCen(e.id); setVue('monde'); scrollTo({ top: 0, behavior: 'smooth' }); };
    const blocS = usgsKO ? html`<${StBloc} titre="Derniers séismes forts dans le monde"><p class="se-av">Données indisponibles pour l’instant : l’USGS ne répond pas. On ne peut pas dire combien de séismes forts il y a eu.</p></${StBloc}>`
      : S.length > 0 && html`<${StBloc} titre="Derniers séismes forts dans le monde" sous=${`Magnitude 4,5 et plus, ${pl[3]}, les plus récents d’abord`} droite=${S.length > 10 && !mob ? html`<button type="button" class="se-bt" onClick=${() => setToutS(!toutS)}>${toutS ? 'Voir moins' : `Voir les ${S.length}`}</button>` : null}>
        ${mob ? html`<${xk.Fiches} items=${S.map(e => ({ t: html`<button type="button" class="se-lk" onClick=${() => voir(e)}>${M1(e.l || e.c || '—')}</button>`, d: mag(e.m), s: [M1(quand(e.t, now)), ok(e.p) ? `${ent(e.p)}${NB}km de profondeur` : ''].filter(Boolean).join(' · ') }))}/>`
          : html`<div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', 'Profondeur']} al=${['l', 'l', 'l', 'r']} lignes=${Sv.map(e => [M1(quand(e.t, now)), mag(e.m), html`<button type="button" class="se-lk" onClick=${() => voir(e)}>${M1(e.l || e.c || '—')}</button>`, ok(e.p) ? html`${ent(e.p)}${NB}km <span class="se-h">· ${profMot(e.p)}</span>` : '—'])}/></div>`}</${StBloc}>`;
    const H = (J.histoire || []).filter(h => h && h.date).sort((a, b) => b.date.localeCompare(a.date));
    const blocH = H.length > 0 && html`<${StBloc} titre="Grands séismes de l’histoire, en France et outre-mer" sous="Métropole, Antilles et océan Indien">${mob ? html`<${xk.Fiches} items=${H.map(h => ({ t: h.lieu || '—', d: mag(h.m), s: h.date.split('-').reverse().join('/'), x: h.txt ? html`<div class="xk-fs" style="color:#13224A">${h.txt}</div>` : null }))}/>` : html`<div class="se-tw"><${StTab} tetes=${['Date', 'Lieu', 'Magnitude', '']} al=${['l', 'l', 'l', 'l']} lignes=${H.map(h => [h.date.split('-').reverse().join('/'), h.lieu || '—', mag(h.m), html`<span class="se-h">${h.txt || ''}</span>`])}/></div>`}</${StBloc}>`;
    const comprendre = [P.magnitude && ['Qu’est-ce que la magnitude ?', html`${P.magnitude}${(P.echelle || []).length > 0 && html`<span class="se-ech">${P.echelle.map(e => html`<span>${mag(e.m)}<span class="se-mu">${e.mot}</span></span>`)}</span>`}`],
      P.profondeur && ['Pourquoi la profondeur compte ?', P.profondeur],
      ['Comment savoir si un séisme a été ressenti chez moi ?', `Les catalogues ne disent pas qui a senti un séisme. Embellie l’estime d’après sa magnitude et sa distance (profondeur comprise) : en général, on sent un séisme de magnitude 3 jusqu’à environ 25 km, de magnitude 4 jusqu’à 70 km, de magnitude 5 jusqu’à 200 km et de magnitude 6 jusqu’à 550 km. Le sol, les bâtiments et l’étage changent beaucoup les choses : c’est un ordre de grandeur. « Notable » veut dire ici magnitude 4 ou plus, à moins de 300 km.`],
      ['Quels séismes sont suivis près de chez moi ?', html`Dans le monde entier, ceux de magnitude 4,5 et plus. Dans les pays et territoires francophones, aussi les plus petits :<span class="se-ech">${(J.zones || []).map(z => html`<span><b style="min-width:42px">${d1(z.m)}+</b><span class="se-mu">${z.nom}</span></span>`)}</span>`],
      ['Que montrent les couleurs ?', 'Par défaut, l’âge du séisme : rouge vif pour les dernières 24 heures, puis orange, beige et gris. Avec « Profondeur », du jaune (près de la surface) au violet (plus de 300 km). La taille du cercle suit la magnitude. Les traits ambre sont les limites des plaques tectoniques : la plupart des séismes et des volcans sont là.'],
      ['À quelle heure ?', 'Les heures sont celles de votre appareil (votre fuseau horaire).'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const av = J.avertissements ? [].concat(J.avertissements).filter(x => typeof x === 'string' && x) : [];

    return html`<main class="stp"><div class="st-in">${haut}
      ${av.length > 0 && html`<p class="se-av" style="margin-top:14px">Certaines données manquent pour l’instant (${av.join(', ')}) : les parties concernées le disent.</p>`}
      ${blocVille}${blocAn}
      <div class="se-row">${(M.jours30 || []).length > 1 && !usgsKO && html`<div class="se-l"><${StBloc} titre="Les 30 derniers jours" sous="Séismes de magnitude 4,5 ou plus par jour dans le monde · couleur : le plus fort du jour (jaune < 5,5, orange ≥ 5,5, rouge ≥ 6) · aujourd’hui en cours"><${Histo} jours=${M.jours30} hab=${M.jour && M.jour.hab} mob=${mob}/></${StBloc}></div>`}
        ${blocV && html`<div>${blocV}</div>`}</div>
      ${blocS}${blocH}
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
