// page de suivi « Rivières, crues et sécheresse » (#crues), données de la branche crues : d/crues/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).crues = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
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
  const dn = (v, n = 2) => ok(v) ? fr((+v).toFixed(n)) : '—';
  const sg = (v, n = 2) => ok(v) ? (+v.toFixed(n) > 0 ? '+' : '') + fr((+v).toFixed(n)) : '—';
  const qf = v => ok(v) ? (Math.abs(v) < 10 ? fr((+v).toFixed(1)) : ent(v)) : '—';
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOTC = { 'très peu d’eau pour la saison': '#C4561F', 'moins d’eau que d’habitude': '#F6A54C', 'comme d’habitude': '#CFE3F4', 'plus d’eau que d’habitude': '#6EA6E8', 'beaucoup plus d’eau que d’habitude': '#2563C9' };
  const motC = m => MOTC[m] || (/très peu|beaucoup moins/.test(m) ? '#C4561F' : /moins/.test(m) ? '#F6A54C' : /beaucoup plus/.test(m) ? '#2563C9' : /plus/.test(m) ? '#6EA6E8' : '#CFE3F4');
  const sec = m => /peu d|moins d/.test(m || '');
  const nom = r => `${({ la: 'La ', le: 'Le ', "l'": 'L’', 'l’': 'L’' })[r.art] || ''}${r.riviere} à ${r.ville}`;
  const txt = v => typeof v === 'string' ? v : v && typeof v === 'object' ? (v.txt || v.texte || v.mot || v.phrase || v.niveau || '') : '';
  const useW = xk.useW;
  const CSS = `.cr-lgr{display:flex;align-items:center;gap:8px}.cr-lgr i{display:block;width:22px;height:4px;border-radius:2px}.cr-lgr .cr-st{width:8px;height:8px;border-radius:50%;background:#fff;margin:0 7px}.cr-lgr .cr-sq{width:12px;height:10px}
.cr-sp svg{display:block;margin-left:auto}.cr-tw .st-tab td{vertical-align:middle}.cr-tw .st-tab th:nth-child(5),.cr-tw .st-tab td:nth-child(5){padding-left:22px}.cr-nr{color:#5B6680;font-size:12px}.cr-mm{display:block;margin-top:4px;font-weight:400}.cr-mm .st-niv{font-size:11px;white-space:normal;display:inline-block;line-height:1.3;border-radius:7px}.cr-c svg{display:block}.cr-ref{margin:8px 2px 0;font-size:13px;color:#5B6680;line-height:1.45}.cr-ref b{color:#C4322B}
.cr-parts{display:flex;height:16px;border-radius:5px;overflow:hidden}.cr-parts i{display:block}.cr-pl{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12.5px}.cr-pl span{display:inline-flex;align-items:center;gap:6px}.cr-pl i{display:block;width:10px;height:10px;border-radius:2px}.cr-p{margin:10px 0 0;font-size:13px;color:#5B6680}.cr-fi{margin:6px 0 0;font-size:12.5px;color:#8A4B0F}
.cr-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}.cr-bt[aria-pressed="true"]{background:#13224A;color:#fff;border-color:#13224A}.cr-bts{display:flex;gap:6px;flex:none}
.cr-row{display:flex;gap:16px;align-items:flex-start}.cr-row>.cr-l{flex:1.45;min-width:0}.cr-row>.cr-r{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px}
@media (max-width:899px){.cr-row{flex-direction:column;gap:14px}.cr-row>*{width:100%;box-sizing:border-box}.cr-tw .st-tab{min-width:620px}.cr-tw .st-tab th,.cr-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-crues')) { const s = document.createElement('style'); s.id = 'css-crues'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };

  const Spark = ({ vals, w = 120, h = 28 }) => { pts = (vals || []).map((x, i) => [i, x]).filter(p => ok(p[1])); if (pts.length < 2) return null;
    const v = pts.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v) > lo ? Math.max(...v) : lo + .1, X = i => 2 + (w - 8) * i / (vals.length - 1), Y = x => 3 + (h - 6) * (hi - x) / (hi - lo), [il, xl] = pts[pts.length - 1];
    return html`<span class="cr-sp"><svg width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><path d=${'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L')} fill="none" stroke="#13224A" stroke-width="1.4"/><circle cx=${X(il)} cy=${Y(xl)} r="2.8" fill="#E0703A"/></svg></span>`; };

  // les 30 derniers jours d'une station, avec les crues de référence (hauteur) ou le débit habituel (débit)
  function Courbe({ r, date, deb, mob }) {
    const [ref, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? Math.round(Math.max(240, Math.min(W * .82, 340))) : 280, s = (deb ? r.s30q : r.s30) || [], crues = deb ? [] : (r.crues || []).filter(c => c && ok(c.h)), hab = deb && ok(r.q_hab) ? r.q_hab : null;
    const pts = s.map((x, i) => [i, x]).filter(p => ok(p[1]));
    // échelle zoomée sur les 30 derniers jours ; une crue de référence (ou le débit habituel) trop loin des mesures est donnée en texte sous le graphique
    const dv = pts.map(p => p[1]), dmin = Math.min(...dv), dmax = Math.max(...dv), ds = Math.max(dmax - dmin, deb ? Math.max(1, dmax * .1) : .2), lo0 = dmin - ds * .3, hi0 = dmax + ds * .4;
    const dans = x => x >= lo0 && x <= hi0 + ds * .6, crG = crues.filter(c => dans(c.h)), crT = crues.filter(c => !dans(c.h)), habG = hab != null && dans(hab) ? hab : null;
    const v = dv.concat(crG.map(c => c.h), habG != null ? [habG] : []), top0 = Math.max(...v), bas0 = deb ? Math.max(0, Math.min(lo0, ...v)) : Math.min(lo0, ...v), sp = (top0 - bas0) || 1, top = top0 + sp * (mob ? .12 : .08), bas = bas0;
    const pl = mob ? 4 : 46, pr = mob ? 6 : crG.length ? 120 : habG != null ? 96 : 50, pt = mob ? 14 : 10, pb = 24, fs = mob ? 12 : 11, X = i => pl + (W - pl - pr) * i / Math.max(1, s.length - 1), Y = x => pt + (H - pt - pb) * (top - x) / (top - bas);
    const [hv, ev] = xk.useLect(s.length, X(0), X(s.length - 1));
    if (pts.length < 2) return html`<p class="cr-p">Pas assez de mesures sur 30 jours pour cette station.</p>`;
    const gr = xk.ticks(mob ? 4 : 5, bas, top);
    const pas = gr.length > 1 ? gr[1] - gr[0] : 1;
    const u = deb ? ' m³/s' : ' m', fv = x => deb ? (Number.isInteger(+pas.toFixed(6)) ? ent(x) : qf(x)) : (Number.isInteger(+pas.toFixed(6)) ? ent(x) : dn(x, Math.abs(pas) < .1 ? 2 : 1)), p = 'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L'), [il, xl] = pts[pts.length - 1];
    const d0 = Date.parse(date + 'T12:00:00Z'), n = s.length, jour = k => new Date(d0 - (n - 1 - k) * 864e5), jl = d => `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOISA[d.getUTCMonth()]}`; let ly = -99;
    // mobile : étiquettes de droite (crues, habitude, valeur du jour) posées dans le graphique et écartées verticalement
    const eti = mob ? [...crG.map(c => ({ y: Y(c.h) - 5, t: html`<tspan font-weight="700">${c.an}</tspan> : ${dn(c.h)} m`, c: '#C4322B', x: W - pr - 2 })), ...(habG != null ? [{ y: Y(habG) - 5, t: `d’habitude : ${qf(habG)}`, c: '#5B6680', x: W - pr - 2 }] : []),
      { y: Y(xl) - 10, t: `${deb ? qf(xl) : dn(xl)}${u}`, c: '#13224A', x: X(il) - 9, b: 1, now: 1 }].sort((a, b) => a.y - b.y) : [];
    if (mob) { for (let k = 0; k < eti.length; k++) { eti[k].y = Math.max(eti[k].y, pt + 10, k ? eti[k - 1].y + 16 : -99); } for (let k = eti.length - 1; k >= 0; k--) { eti[k].y = Math.min(eti[k].y, H - pb - 4, k < eti.length - 1 ? eti[k + 1].y - 16 : 9e9); } }
    const refY = [...crG.map(c => Y(c.h)), ...(habG != null ? [Y(habG)] : [])];
    const xt = [0, 7, 14, 21, 28].filter(k => k < n);
    const hi = hv == null ? null : (() => { let k = hv; while (k > 0 && !ok(s[k])) k--; return ok(s[k]) ? k : null; })();
    return html`<div class=${'cr-c xk-g' + (mob ? ' xk-bl' : '')} ref=${ref}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${deb ? 'Débit' : 'Hauteur'} ${nom(r)}, les 30 derniers jours`} ...${ev}>
      ${gr.map(t => html`<line x1=${pl} x2=${W - pr} y1=${Y(t)} y2=${Y(t)} stroke="#EEEAE3"/>${!mob && html`<text x=${pl - 6} y=${Y(t) + 4} text-anchor="end" font-size="11" fill="#5B6680">${fv(t)}${deb ? '' : ' m'}</text>`}`)}
      ${crG.slice().sort((a, b) => b.h - a.h).map(c => { const ty = Math.max(Y(c.h) + 4, ly + 15); ly = ty; return html`<line x1=${pl} x2=${W - pr} y1=${Y(c.h)} y2=${Y(c.h)} stroke="#C4322B" stroke-opacity=".55" stroke-dasharray="5 4"/>${!mob && html`<text x=${W - pr + 6} y=${ty} font-size="11.5" fill="#C4322B"><tspan font-weight="700">${c.an}</tspan> : ${dn(c.h)} m</text>`}`; })}
      ${habG != null && html`<line x1=${pl} x2=${W - pr} y1=${Y(habG)} y2=${Y(habG)} stroke="#13224A" stroke-opacity=".6" stroke-dasharray="4 3"/>${!mob && html`<text x=${W - pr + 6} y=${Y(habG) + 4} font-size="11.5" fill="#5B6680">d’habitude</text>`}`}
      <path d=${`${p} L${X(pts[pts.length - 1][0]).toFixed(1)} ${Y(bas).toFixed(1)} L${X(pts[0][0]).toFixed(1)} ${Y(bas).toFixed(1)}Z`} fill="#6EA6E8" fill-opacity=".25"/><path d=${p} fill="none" stroke="#2563C9" stroke-width=${mob ? 2.6 : 2.4} stroke-linejoin="round"/>
      ${mob && gr.map(t => !refY.some(y => y > Y(t) - 18 && y < Y(t)) && !s.slice(0, 4).some(x => ok(x) && Math.abs(Y(x) - (Y(t) - 8)) < 10) && html`<text x=${pl + 2} y=${Y(t) - 4} font-size=${fs} font-weight="600" fill="#5B6680" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${fv(t)}${deb ? '' : ' m'}</text>`)}
      <circle cx=${X(il)} cy=${Y(xl)} r="4.5" fill="#E0703A" stroke="#fff" stroke-width="2"/>${!mob && html`<text x=${X(il) + 8} y=${Y(xl) - 6} font-size="12.5" font-weight="800" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">${deb ? qf(xl) : dn(xl)}${u}</text>`}
      ${eti.map(e => html`<text x=${e.x} y=${e.y} text-anchor="end" font-size=${e.now ? 14 : 12.5} font-weight=${e.b ? 800 : 400} fill=${e.c} paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${e.t}</text>`)}
      ${xt.map(k => { const x = X(k), t = jl(jour(k)), w = t.length * fs * .56, an = x - w / 2 < 2 ? 'start' : x + w / 2 > W - 2 ? 'end' : 'middle'; return html`<text x=${an === 'start' ? Math.max(x, 2) : an === 'end' ? W - 2 : x} y=${H - 6} text-anchor=${an} font-size=${fs} fill="#5B6680">${t}</text>`; })}
      ${hi != null && html`<circle cx=${X(hi)} cy=${Y(s[hi])} r="4" fill="#2563C9" stroke="#fff" stroke-width="2" pointer-events="none"/><${xk.Bulle} x=${X(hi)} W=${W} y0=${pt} y1=${H - pb} top=${pt} lignes=${[[hi === n - 1 ? 'Aujourd’hui' : jl(jour(hi)), { c: '#5B6680', t: 12 }], [`${deb ? qf(s[hi]) : dn(s[hi])}${u}`, { b: 1, t: 16 }], habG != null && [`d’habitude : ${qf(habG)}${u}`, { t: 12, c: '#5B6680' }]]}/>`}</svg>`}${(crT.length || (hab != null && habG == null)) && html`<p class="cr-ref">${crT.length ? html`Crues de référence, hors de l’échelle du graphique : ${crT.slice().sort((a, b) => b.h - a.h).map((c, i) => html`${i ? ' · ' : ''}<b>${c.an}</b> : ${dn(c.h)} m`)}` : ''}${hab != null && habG == null ? html`${crT.length ? ' · ' : ''}D’habitude : <b>${qf(hab)} m³/s</b>` : ''}</p>`}</div>`;
  }
  const Parts = ({ parts, couleurs, libelles, ordre }) => html`<div class="cr-parts">${ordre.filter(k => parts[k]).map(k => html`<i style=${`flex:${parts[k]};background:${couleurs[k] || '#ccc'}`} title=${`${libelles[k] || k} : ${parts[k]}`}></i>`)}</div>
    <div class="cr-pl">${ordre.map(k => html`<span><i style=${`background:${couleurs[k] || '#ccc'}`}></i>${libelles[k] || k} <b>${parts[k] || 0}</b></span>`)}</div>`;

  return function Crues() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [ck, setCk] = useState('vigilance'), [rid, setRid] = useState('seine-paris'), [deb, setDeb] = useState(false), [noms, setNoms] = useState(false), [rep, setRep] = useState(false);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Rivières, crues et sécheresse · Embellie'; document.body.classList.add('ocean'); E.charge('crues').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des rivières ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des rivières…</p></main>`;
    const VG = J.vigilance || {}, R = (J.rivieres || []).filter(r => r && r.riviere), N = J.nappes || {}, RS = J.restrictions || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('crues', f) + v, mois = +J.date.slice(5, 7) - 1;
    const CK = [['vigilance', 'Vigilance crues', VG], ['nappes', 'Nappes', N], ['restrictions', 'Restrictions d’eau', RS]].filter(x => x[2].carte), cur = CK.find(x => x[0] === ck) || CK[0] || [], C = cur[2] || {}, k = cur[0];
    const fia = o => { if (!o) return ''; const t = txt(o.fiabilite_txt); if (t) return t; const f = txt(o.fiabilite); return !f ? '' : f.length < 25 ? `fiabilité des données : ${f}` : f; };
    const ratio = J.taille ? J.taille[1] / J.taille[0] : 1, hm = J.maj ? J.maj.slice(11, 16).replace(':', ' h ') : '';
    const r0 = R.find(r => r.id === rid) || R.find(r => r.id === 'seine-paris') || R[0];
    const voir = (x, top) => { setCk(x); if (top) scrollTo({ top: 0, behavior: 'smooth' }); };
    const choisir = id => { setRid(id); const el = document.getElementById('cr-courbe'); el && el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    // la carte
    const leg = k === 'nappes' ? html`<span class="st-lgt">Nappes souterraines</span>${['tres_bas', 'bas', 'normal', 'haut', 'tres_haut'].filter(x => (N.couleurs || {})[x]).map(x => html`<span class="cr-lgr"><i class="cr-sq" style=${`background:${N.couleurs[x]}`}></i>${(N.libelles || {})[x] || x}</span>`)}`
      : k === 'restrictions' ? html`<span class="st-lgt">Restriction la plus forte</span>${Object.keys(RS.couleurs || {}).map(x => html`<span class="cr-lgr"><i class="cr-sq" style=${`background:${RS.couleurs[x]}`}></i>${x}</span>`)}`
      : html`${[['Vert : pas de risque', '#5B8FD1'], ['Jaune : montée rapide', '#F6C35A'], ['Orange : crue importante', '#F08A3C'], ['Rouge : crue majeure', '#D9472B']].map(([t, c]) => html`<span class="cr-lgr"><i style=${`background:${c}`}></i>${t}</span>`)}<span class="cr-lgr"><i class="cr-st"></i>station de mesure</span>`;
    const nomsL = noms ? R.filter(r => ok(r.x) && ok(r.y)).map(r => ({ x: r.x * 100, y: r.y * 100, nom: r.riviere })) : [];
    const U = J.une || {}, note = rep && ok(U.x) && ok(U.y) && (U.note || U.titre) ? { x: U.x * 100, y: U.y * 100, txt: U.note || U.titre } : null;
    const ptsL = rep && k === 'vigilance' ? (VG.troncons || []).filter(t => ok(t.x) && ok(t.y) && t.niv >= 2).map(t => ({ x: t.x * 100, y: t.y * 100, nom: t.nom, c: ({ jaune: '#F6C35A', orange: '#F08A3C', rouge: '#D9472B' })[t.couleur] || '#F6C35A' })) : [];
    const carte = C.carte ? html`<${StCarte} key=${k} src=${url(C.carte)} srcHd=${C.carte_hd ? url(C.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${640} titre=${cur[1]}
      alt=${`Carte de France : ${String(cur[1]).toLowerCase()}`} toggles=${[{ lab: mob ? 'Noms' : 'Noms des rivières', on: noms, set: setNoms }, { lab: mob ? 'Repères' : 'Repères du jour', on: rep, set: setRep }]} noms=${nomsL} points=${ptsL} note=${note} leg=${leg}/>` : html`<p class="oc-err">Pas de carte pour l’instant.</p>`;
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Carte', fort: true, items: CK.map(([x, l]) => ({ lab: l, on: x === k, set: () => voir(x) })) },
      { t: 'Rivière', items: [...R.filter(r => r.id === 'seine-paris' || r === r0).map(r => ({ lab: `${r.riviere} à ${r.ville}`, on: r === r0, set: () => choisir(r.id) })), { lab: 'Toutes les rivières', on: false, set: () => { const el = document.getElementById('cr-rivs'); el && el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }] }]}
      date=${html`<${StDate} lab=${`${+J.date.slice(8, 10)} ${MOISA[mois]} ${J.date.slice(0, 4)}`}/>`}/>`;
    // chiffres
    const c = VG.compte || {}, nbv = (c.jaune || 0) + (c.orange || 0) + (c.rouge || 0), monte = R.filter(r => ok(r.h24)).sort((a, b) => b.h24 - a.h24)[0];
    const avecQ = R.filter(r => r.mot), secs = avecQ.filter(r => sec(r.mot)), P = N.parts || {}, basses = (P.tres_bas || 0) + (P.bas || 0), pn = RS.par_niveau || {};
    const vtxt = c.rouge || c.orange ? [c.rouge && `${c.rouge} en rouge`, c.orange && `${c.orange} en orange`].filter(Boolean).join(' · ') : nbv ? `${nbv} en jaune` : 'aucun';
    const chiffres = [VG.compte && { l: 'Tronçons en vigilance', v: vtxt, c: c.rouge ? '#C4322B' : c.orange ? '#E0703A' : nbv ? '#B98A12' : '#2E8B57', s: [ok(c.vert) && `${ent(c.vert)} en vert`, VG.niveau_max && `niveau le plus haut : ${VG.niveau_max}`, fia(VG)].filter(Boolean).join(' · ') },
      monte && { l: 'Rivière qui monte le plus', v: monte.h24 > 0 ? `+${dn(monte.h24)}${NB}m` : 'aucune', c: monte.h24 > 0 ? '#2563C9' : null, s: monte.h24 > 0 ? `${nom(monte)}, en 24 h · ${dn(monte.h)} m en ce moment` : 'pas de hausse sur 24 h aux grandes stations' },
      avecQ.length > 0 && { l: 'Grandes rivières sous la normale', v: `${secs.length} sur ${avecQ.length}`, c: secs.length > avecQ.length / 2 ? '#E0703A' : null, s: `débit des dernières 24 h comparé à d’habitude pour ${MOISL[mois]}` },
      ok(N.n) && { l: 'Nappes plus basses que d’habitude', v: `${basses} sur ${N.n}`, c: basses > N.n / 3 ? '#E0703A' : null, s: [`dont ${P.tres_bas || 0} très basses · une station par département`, fia(N)].filter(Boolean).join(' · ') },
      ok(RS.departements) && { l: 'Restrictions d’eau', v: `${RS.departements} départements`, c: pn.crise ? '#C4322B' : null, s: [`dont ${pn.crise || 0} en crise · arrêtés VigiEau en vigueur`, fia(RS)].filter(Boolean).join(' · ') }];
    // tableau des rivières
    const pillM = r => r.mot ? html`<span class="st-niv" style=${`background:${motC(r.mot)};color:${/^(très|beaucoup)/.test(r.mot) ? '#fff' : '#13224A'}`}>${r.mot}</span>` : html`<span class="cr-nr">pas de référence</span>`;
const lignes = R.filter(r => ok(r.h) || ok(r.q)).map(r => [html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)} aria-pressed=${r === r0}>${nom(r)}</button>`, ok(r.h) ? `${dn(r.h)}${NB}m` : '—',
      ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}${NB}m</b>` : '—', ok(r.q) ? `${qf(r.q)}${NB}m³/s` : html`<span class="cr-nr">—</span>`,
      r.mot ? html`<span class="st-niv" style=${`background:${motC(r.mot)};color:${/^(très|beaucoup)/.test(r.mot) ? '#fff' : '#13224A'}`}>${r.mot}</span>` : html`<span class="cr-nr">pas de référence</span>`, html`<${Spark} vals=${r.s30}/>`]);
    const fichesR = R.filter(r => ok(r.h) || ok(r.q)).map(r => ({ t: html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)} aria-pressed=${r === r0}>${nom(r)}</button>`, d: html`<${Spark} vals=${r.s30} w=${92} h=${30}/>`,
      s: html`<span style="display:inline-block;margin-top:3px">${pillM(r)}</span>`, v: [['Hauteur', html`<b>${ok(r.h) ? `${dn(r.h)}${NB}m` : '—'}</b>`], ['En 24 h', ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}${NB}m</b>` : '—'], ['Débit', html`<b>${ok(r.q) ? `${qf(r.q)}${NB}m³/s` : '—'}</b>`]] }));
    const sousC = r0 ? [deb ? 'Débit de chaque jour à la station' : 'Hauteur de chaque jour à la station', r0.station && `« ${r0.station} »`].filter(Boolean).join(' ') + ((r0.crues || []).length && !deb ? ' · en rouge, les grandes crues de référence' : '') + (ok(r0.q) && ok(r0.q_hab) ? ` · débit ${qf(r0.q)} m³/s contre ${qf(r0.q_hab)} d’habitude en ${MOISL[mois]}` : '') : '';
    const fiR = fia(RS), fiN = fia(N);
    const comprendre = [['Que veulent dire les couleurs de vigilance ?', 'Vert : pas de vigilance particulière. Jaune : montée des eaux rapide, sans dégâts importants attendus. Orange : crue importante, débordements possibles. Rouge : crue majeure, menace directe sur les personnes et les biens.'],
      ['Pourquoi comparer les débits plutôt que les hauteurs ?', 'La hauteur dépend de l’échelle de chaque station (elle peut même être négative) : on ne peut pas comparer deux stations. Le débit, en mètres cubes par seconde, se compare au débit habituel du même mois.'],
      ['Qu’est-ce qu’une nappe basse ?', 'On compare le niveau du jour à celui des mêmes mois depuis 1990, avec une station de longue durée par département : « bas » ou « très bas » veut dire que le niveau fait partie des plus bas observés à cette saison.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Rivières, crues et sécheresse</h1><p class="st-mu">Vigilance crues, débits, nappes et restrictions d’eau · données Vigicrues, Hub’Eau et VigiEau du ${dateL(J.date)}${hm ? `, mises à jour à ${hm} UTC` : ''}</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${lignes.length > 0 && html`<div id="cr-rivs"><${StBloc} titre="Les grandes rivières" sous=${`Hauteur et débit maintenant, évolution sur 24 heures, débit comparé à d’habitude pour ${MOISL[mois]} · touche une rivière pour voir ses 30 derniers jours`}>${mob ? html`<${xk.Fiches} items=${fichesR} grille=${3}/>` : html`<div class="cr-tw"><${StTab} tetes=${['Rivière', 'Hauteur', 'En 24 h', 'Débit', 'Par rapport à d’habitude', '30 jours']} al=${['l', 'r', 'r', 'r', 'l', 'r']} lignes=${lignes}/></div>`}</${StBloc}></div>`}
      <div class="cr-row">${r0 && html`<div class="cr-l" id="cr-courbe"><${StBloc} titre=${`${nom(r0)}, les 30 derniers jours`} sous=${sousC} droite=${(r0.s30q || []).some(ok) ? html`<span class="cr-bts"><button type="button" class="cr-bt" aria-pressed=${!deb} onClick=${() => setDeb(false)}>Hauteur</button><button type="button" class="cr-bt" aria-pressed=${deb} onClick=${() => setDeb(true)}>Débit</button></span>` : null}><${Courbe} r=${r0} date=${J.date} deb=${deb && (r0.s30q || []).some(ok)} mob=${mob}/></${StBloc}></div>`}
        <div class="cr-r">${N.parts && html`<${StBloc} titre="Les nappes" sous="Niveau des nappes souterraines par rapport aux mêmes mois depuis 1990" droite=${N.carte ? html`<button type="button" class="cr-bt" onClick=${() => voir('nappes', true)}>Carte</button>` : null}><${Parts} parts=${N.parts} couleurs=${N.couleurs || {}} libelles=${N.libelles || {}} ordre=${['tres_bas', 'bas', 'normal', 'haut', 'tres_haut']}/>${N.phrase && html`<p class="cr-p">${N.phrase}</p>`}${fiN && html`<p class="cr-fi">${fiN}</p>`}</${StBloc}>`}
          ${RS.par_niveau && html`<${StBloc} titre="Restrictions d’eau" sous="Départements par niveau de restriction le plus élevé" droite=${RS.carte ? html`<button type="button" class="cr-bt" onClick=${() => voir('restrictions', true)}>Carte</button>` : null}><${Parts} parts=${pn} couleurs=${RS.couleurs || {}} libelles=${{}} ordre=${Object.keys(RS.couleurs || pn)}/>${RS.phrase && html`<p class="cr-p">${RS.phrase}</p>`}${fiR && html`<p class="cr-fi">${fiR}</p>`}</${StBloc}>`}</div></div>
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
