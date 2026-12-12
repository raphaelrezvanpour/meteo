// page de suivi « Séismes et volcans » (#seismes), données de la branche seismes : d/seismes/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).seismes = E => {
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
  const d1 = v => ok(v) ? fr((+v).toFixed(1)) : '—';
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const useW = xk.useW;
  const magC = m => m >= 7 ? '#8E1B2E' : m >= 6 ? '#D9472B' : m >= 5 ? '#F08A3C' : m >= 4 ? '#F6C35A' : '#E8E1D4';
  const mag = m => ok(m) ? html`<span class="st-niv" style=${`background:${magC(m)};color:${m >= 6 ? '#fff' : '#13224A'}`}>${d1(m)}</span>` : '—';
  const etatV = x => x.etat ? String(x.etat) : x.agitation ? 'en agitation' : 'en éruption';
  const agite = x => /agit/i.test(etatV(x)), calmeC = e => /calme|normal/i.test(e) ? '#2E8B57' : /agit|vigil|surveill/i.test(e) ? '#E8962E' : '#C4322B';
  // séisme hors de France : champ explicite si le pipeline le donne, sinon rien
  const horsF = s => s.en_france === false || s.hors_france === true || s.france === false;
  const CSS = `.se-bar{background:#0E1A33;color:#fff;font-size:12px;padding:8px 14px 9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;border-radius:0 0 14px 14px;margin-top:-1px}.se-bar .se-pos{margin-left:auto;color:#D6DEEA}.se-lg{display:inline-flex;flex-wrap:wrap;gap:3px 12px}.se-lg span{display:inline-flex;align-items:center;gap:5px}.se-lg i{display:block;width:9px;height:9px;border-radius:50%}.se-lt{color:#D6DEEA}
.se-tw .st-tab th:nth-child(3),.se-tw .st-tab td:nth-child(3){padding-left:14px}.se-cb .st-cw{border-bottom-left-radius:0;border-bottom-right-radius:0}
.st-nom.st-sq{background:rgba(14,26,51,.8);border-radius:6px;padding:2px 7px;transform:translate(9px,-50%);font-size:12px}
.st-nom.st-vx,.st-nom.st-vxa{font-size:0;width:0;height:0;padding:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid #FF6A3D;filter:drop-shadow(0 0 1.5px rgba(0,0,0,.9))}.st-nom.st-vxa{border-bottom-color:#F6C35A}
.st-nom.st-vn::before,.st-nom.st-vna::before,.se-tri::before{content:"";display:inline-block;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid #FF6A3D;margin-right:5px;vertical-align:-1px}.st-nom.st-vna::before,.se-tri.se-a::before{border-bottom-color:#F6C35A}.st-nom.st-vn,.st-nom.st-vna{transform:translate(-6px,-60%);font-size:11.5px}
.se-histo svg{display:block}.se-row{display:flex;gap:16px;align-items:stretch}.se-row>*{flex:1;min-width:0}.se-row>.se-l{flex:1.5}.se-row2{align-items:flex-start}.se-row2>.se-l{flex:1.2}
.se-ab{margin:10px 0 14px}.se-ab div:first-child{display:flex;justify-content:space-between;gap:10px;font-size:13px}.se-ab .se-tr{position:relative;height:12px;background:#F1EEE8;border-radius:6px;margin-top:6px}.se-ab .se-tr i{position:absolute;left:0;top:0;bottom:0;background:#E0703A;border-radius:6px}.se-ab .se-tr b{position:absolute;top:-3px;bottom:-3px;width:2px;background:#13224A}
.se-mu{color:#5B6680}.se-p{margin:0;font-size:12.5px;color:#5B6680}.se-pf{margin:10px 0 0;font-size:13px}.se-hf{color:#5B6680;font-size:12px;white-space:nowrap}.se-h{color:#5B6680;font-size:12.5px;font-weight:400}
.se-ch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.se-ch>span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.se-ch i{display:block;width:8px;height:8px;border-radius:50%}.se-ch em{font-style:normal;color:#5B6680}
.se-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}
.se-ech{display:block;max-width:560px;margin-top:8px}.se-ech>span{display:flex;align-items:center;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;font-size:13px}.se-av{margin:0;font-size:13px;color:#8A4B0F;background:#FFF4E0;border:1px solid #F5D9A8;border-radius:10px;padding:8px 12px}
@media (max-width:899px){.se-row{flex-direction:column;gap:14px}.se-row>*{width:100%;box-sizing:border-box}.se-bar{border-radius:0 0 10px 10px}.se-bar .se-pos{margin-left:0}.se-tw .st-tab{min-width:560px}.se-tw .st-tab th,.se-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-seismes')) { const s = document.createElement('style'); s.id = 'css-seismes'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };
  const txt = v => typeof v === 'string' ? v : v && (v.txt || v.texte || v.mot || v.phrase) || '';

  function Histo({ jours, hab, mob }) {
    const [r, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? Math.round(Math.max(240, Math.min(W * .8, 340))) : 200, pl = mob ? 4 : 30, pr = mob ? 4 : 8, pt = mob ? 12 : 8, pb = mob ? 26 : 22, n = jours.length, fs = mob ? 12 : 10.5;
    const top = Math.max(1, ...jours.map(d => d.n || 0), hab || 0) * 1.15, bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (top - v) / top, pas = top > 60 ? 20 : top > 25 ? 10 : 5, gr = [];
    for (let v = 0; v <= top; v += pas) gr.push(v);
    const [hv, ev] = xk.useLect(n, pl + bw / 2, W - pr - bw / 2), dl = d => `${+d.d.slice(8, 10)} ${MOISA[+d.d.slice(5, 7) - 1]}`;
    // étiquettes des jours : une par semaine, « auj. » au bout, sans chevauchement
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
  const Barre = ({ lab, v, h }) => { const mx = Math.max(v, h, 1) * 1.15; return html`<div class="se-ab"><div><b>${lab}</b><span><b>${v}</b> <span class="se-mu">· ${d1(h)} par an d’habitude</span></span></div><div class="se-tr"><i style=${`width:${100 * v / mx}%`}></i><b style=${`left:${100 * h / mx}%`}></b></div></div>`; };

  return function Seismes() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [z, setZ] = useState('monde'), [vm, setVm] = useState(false), [noms, setNoms] = useState(false), [volc, setVolc] = useState(false), [toutS, setToutS] = useState(false), [toutV, setToutV] = useState(false);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Séismes et volcans · Embellie'; document.body.classList.add('ocean'); E.charge('seismes').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des séismes ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des séismes…</p></main>`;
    const M = J.monde || {}, F = J.france || {}, V = J.volcans || {}, P = J.pedago || {}, OM = F.outremer || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('seismes', f) + v;
    const zones = [['monde', 'Monde', M], ['france', 'France', F], ...Object.keys(OM).map(k => [k, OM[k].nom || k, OM[k]])].filter(x => x[2] && x[2].carte);
    const Z = (zones.find(x => x[0] === z) || zones[0] || [])[2] || {}, zk = (zones.find(x => x[2] === Z) || ['monde'])[0], vmode = vm && zk === 'monde';
    const psM = M.plus_fort_semaine, VL = (V.liste || []).filter(x => x && x.nom), go = k => { setZ(k); if (k !== 'monde') setVm(false); scrollTo({ top: 0, behavior: 'smooth' }); };
    // ce qu'on pose sur la carte
    const fortsS = (Z.seismes || []).filter(s => ok(s.x) && ok(s.y) && ok(s.m)).sort((a, b) => b.m - a.m).slice(0, 8);
    const nomsL = [...(noms && !vmode ? (Z.etiq ? Z.etiq.filter(e => ok(e.x) && ok(e.y)).map(e => ({ x: e.x * 100, y: e.y * 100, nom: e.nom })) : fortsS.map(s => ({ x: s.x * 100, y: s.y * 100, nom: `${s.court || s.lieu || ''} ${d1(s.m)}`.trim(), type: 'sq' }))) : []),
      ...((vmode || (volc && zk === 'monde')) ? VL.filter(x => ok(x.x) && ok(x.y)).map(x => ({ x: x.x * 100, y: x.y * 100, nom: x.nom, type: (vmode && noms ? 'vn' : 'vx') + (agite(x) ? 'a' : '') })) : [])];
    const hm = J.maj ? J.maj.slice(11, 16).replace(':', ' h ') : '', AGE = (P.couleurs || []).filter(c => c.age < 3);
    const leg = html`${!vmode && AGE.length > 0 && html`<span class="se-lg">${AGE.map(c => html`<span><i style=${`background:${c.c}`}></i>${c.mot}</span>`)}</span>`}
      ${(vmode || (volc && zk === 'monde')) && html`<span class="se-lg"><span class="se-tri">en éruption</span><span class="se-tri se-a">en agitation</span></span>`}
      <span class="se-lt">Taille du cercle : magnitude${zk === 'monde' ? ' · traits ambre : limites des plaques' : ''}</span><span class="se-pos">${zk === 'monde' ? 'Magnitude 4,5 et plus · ' : ''}mis à jour à ${hm} UTC</span>`;
    const taille = Z.taille || [2, 1], ratio = taille[1] / taille[0], zn = (zones.find(x => x[0] === zk) || [])[1] || '';
    const cxZ = psM && ok(psM.x) ? psM.x : fortsS.length ? fortsS[0].x : .5, sautsZ = zk === 'monde' && Z.carte ? [['Amériques', .25], ['Europe, Afrique', .54], ['Asie', .8], ['Pacifique', .96]].map(([lab, x]) => ({ lab, x })) : [];
    const carte = Z.carte ? html`<div class="se-cb"><${xk.CarteM} key=${zk} cx=${cxZ} sauts=${sautsZ} src=${url(Z.carte)} srcHd=${Z.carte_hd ? url(Z.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${ratio > .8 ? 640 : 560} titre=${`Séismes : ${zn}`}
      alt=${vmode ? 'Carte du monde des volcans en éruption et des séismes des 7 derniers jours' : `Carte des séismes des derniers jours, ${zn}`} toggles=${[{ lab: 'Noms', on: noms, set: setNoms }, ...(zk === 'monde' && !vmode ? [{ lab: 'Volcans', on: volc, set: setVolc }] : [])]} noms=${nomsL}/><div class="se-bar">${leg}</div></div>` : html`<p class="oc-err">Pas de carte pour l’instant.</p>`;
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Zone', items: zones.map(([k, n]) => ({ lab: n, on: zk === k, set: () => { setZ(k); if (k !== 'monde') setVm(false); } })) },
      { t: 'Carte', fort: true, items: [{ lab: 'Séismes des 7 derniers jours', on: !vmode, set: () => setVm(false) }, ...(VL.length && zones.some(x => x[0] === 'monde') ? [{ lab: 'Volcans en éruption', on: vmode, set: () => { setZ('monde'); setVm(true); } }] : [])] }]}
      date=${html`<${StDate} lab=${`${+J.date.slice(8, 10)} ${MOISA[+J.date.slice(5, 7) - 1]} ${J.date.slice(0, 4)}`}/>`}/>`;
    // chiffres
    const pjM = M.plus_fort_jour, pjF = F.plus_fort_jour, psF = F.plus_fort_semaine;
    const pf = (l, s, rougeSi) => s && ok(s.m) && { l, v: `M${NB}${d1(s.m)}`, c: s.m >= rougeSi ? '#C4322B' : null, s: [s.lieu, s.quand].filter(Boolean).join(', ') };
    const peu = (n, h) => ok(h) && n < h * .8 ? '#2563C9' : null;
    const chiffres = zk === 'monde' ? [M.jour && { l: 'Séismes forts en 24 h', v: String(M.jour.n), c: peu(M.jour.n, M.jour.hab), s: `magnitude 4,5 et plus${ok(M.jour.hab) ? ` · ${d1(M.jour.hab)} d’habitude` : ''}` },
      M.semaine && { l: 'Cette semaine', v: String(M.semaine.n), c: peu(M.semaine.n, M.semaine.hab), s: ok(M.semaine.hab) ? `${ent(M.semaine.hab)} d’habitude` : 'magnitude 4,5 et plus' },
      pf('Le plus fort du jour', pjM, 6), pf('Le plus fort de la semaine', psM, 6),
      F.semaine && { l: 'France cette semaine', v: String(F.semaine.n), s: `magnitude 2 et plus${ok(F.semaine.hab) ? ` · ${d1(F.semaine.hab)} d’habitude` : ''}` }]
      : [zk !== 'france' && { l: `Séismes ${zn === 'La Réunion' ? 'à La Réunion' : zn === 'Antilles' ? 'aux Antilles' : zn}`, v: String((Z.seismes || []).length), s: `${(Z.ressentis || []).length} ressenti${(Z.ressentis || []).length > 1 ? 's' : ''} · données EMSC` },
      F.jour && { l: 'France en 24 h', v: String(F.jour.n), s: 'séismes enregistrés' }, F.semaine && { l: 'France cette semaine', v: String(F.semaine.n), s: ok(F.semaine.hab) ? `${d1(F.semaine.hab)} d’habitude` : '' },
      pf('Le plus fort du jour en France', pjF, 4), zk === 'france' && pf('Le plus fort de la semaine en France', psF, 4),
      { l: 'Probablement ressentis', v: String((F.ressentis || []).length), s: 'en France, ces derniers jours' }];
    // tableaux
    const S = (M.seismes || []).slice().sort((a, b) => String(b.t).localeCompare(String(a.t))), Sv = toutS ? S : S.slice(0, 10);
    const lignesM = Sv.map(s => [s.quand || '—', mag(s.m), s.lieu || s.court || '—', ok(s.prof) ? html`${ent(s.prof)}${NB}km <span class="se-h">· ${s.prof_mot || ''}</span>` : '—']);
    const SF = (zk !== 'monde' && zk !== 'france' ? Z.seismes || [] : F.seismes || []).slice(0, 10);
    const lignesF = SF.map(s => [s.quand || '—', mag(s.m), s.lieu || s.court || '—', s.ressenti ? html`<span class="st-niv" style="background:#F6C35A;color:#13224A">probablement ressenti</span>` : horsF(s) ? html`<span class="se-hf">${s.pays || 'hors France'}</span>` : '']);
    const erup = VL.filter(x => !agite(x)), agit = VL.filter(agite), nouv = VL.filter(x => x.nouveau);
    const ordV = [...nouv, ...erup.filter(x => !x.nouveau), ...agit.filter(x => !x.nouveau)], Vv = toutV ? ordV : ordV.slice(0, 9);
    const depuis = x => x.depuis && /^\d{4}-\d\d/.test(x.depuis) ? `depuis ${MOISA[+x.depuis.slice(5, 7) - 1]} ${x.depuis.slice(0, 4)}` : '';
    const lignesV = Vv.map(x => [x.nom, x.pays || '—', html`${x.nouveau && html`<span class="st-niv" style="background:#F08A3C;color:#fff;margin-right:6px">nouveau</span>`}${agite(x) ? html`<span class="se-mu">${etatV(x)}</span>` : depuis(x) || (x.nouveau ? '' : etatV(x))}`]);
    const VF = (V.france || []).filter(x => x && x.nom);
    const H = (J.histoire || []).filter(h => h && h.date).sort((a, b) => b.date.localeCompare(a.date));
    const lignesH = H.map(h => [h.date.split('-').reverse().join('/'), h.lieu || '—', mag(h.m), html`<span class="se-h">${h.txt || ''}</span>`]);
    const A = M.annee || {}, FA = F.annee || {};
    const comprendre = [P.magnitude && ['Qu’est-ce que la magnitude ?', html`${P.magnitude}${(P.echelle || []).length > 0 && html`<span class="se-ech">${P.echelle.map(e => html`<span>${mag(e.m)}<span class="se-mu">${e.mot}</span></span>`)}</span>`}`],
      P.profondeur && ['Pourquoi la profondeur compte ?', P.profondeur], P.ressenti && ['À partir de quand ressent-on un séisme en France ?', P.ressenti], J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const av = J.avertissements ? [].concat(J.avertissements).map(txt).filter(Boolean) : [];
    const blocF = html`<${StBloc} titre=${zk !== 'monde' && zk !== 'france' ? `${zn} : derniers séismes` : 'En France et autour'} sous=${zk !== 'monde' && zk !== 'france' ? 'Les plus récents d’abord · données EMSC' : F.phrase} droite=${zk === 'monde' && zones.some(x => x[0] === 'france') ? html`<button type="button" class="se-bt" onClick=${() => go('france')}>Voir la carte de France</button>` : null}>
      ${lignesF.length && mob ? html`<${xk.Fiches} items=${SF.map((s, n) => ({ t: s.lieu || s.court || '—', d: mag(s.m), s: s.quand || '', x: lignesF[n][3] ? html`<div style="margin-top:6px">${lignesF[n][3]}</div>` : null }))}/>` : lignesF.length ? html`<div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', '']} al=${['l', 'l', 'l', 'r']} lignes=${lignesF}/></div>` : html`<p class="se-p">Aucun séisme récent dans les données.</p>`}</${StBloc}>`;
    const blocV = VL.length > 0 && html`<${StBloc} titre="Volcans" sous=${`${ok(V.n_eruption) ? V.n_eruption : erup.length} volcans en éruption${(ok(V.n_agitation) ? V.n_agitation : agit.length) ? ` et ${ok(V.n_agitation) ? V.n_agitation : agit.length} en agitation` : ''} dans le monde${VF.length ? ' · en haut, les volcans français' : ''}`} droite=${ordV.length > 9 && !mob ? html`<button type="button" class="se-bt" onClick=${() => setToutV(!toutV)}>${toutV ? 'Voir moins' : `Voir les ${ordV.length}`}</button>` : null}>
      ${VF.length > 0 && html`<div class="se-ch">${VF.map(x => html`<span><i style=${`background:${calmeC(x.etat || '')}`}></i>${x.nom} <em>${[x.ou, x.etat].filter(Boolean).join(' · ')}</em></span>`)}</div>`}
      ${mob ? html`<${xk.Fiches} items=${ordV.map(x => ({ t: x.nom, d: x.nouveau ? html`<span class="st-niv" style="background:#F08A3C;color:#fff">nouveau</span>` : null, s: [x.pays, agite(x) ? etatV(x) : depuis(x) || etatV(x)].filter(Boolean).join(' · ') }))}/>` : html`<${StTab} tetes=${['Volcan', 'Pays', 'État']} al=${['l', 'l', 'r']} lignes=${lignesV}/>`}</${StBloc}>`;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Séismes et volcans</h1><p class="st-mu">Tremblements de terre et éruptions · données USGS, RéNaSS, EMSC et Smithsonian du ${dateL(J.date)}</p></div>
      ${av.map(a => html`<p class="se-av">${a}</p>`)}
      <div class="st-top st-topo">${menu}<div class="st-main"><div class="st-cbox">${carte}</div><${StChiffres} items=${chiffres}/></div></div>
      <div class="se-row">${(M.jours30 || []).length > 1 && html`<div class="se-l"><${StBloc} titre="Les 30 derniers jours" sous="Séismes de magnitude 4,5 ou plus par jour dans le monde · couleur : le plus fort du jour (jaune < 5,5, orange ≥ 5,5, rouge ≥ 6) · aujourd’hui en cours"><${Histo} jours=${M.jours30} hab=${M.jour && M.jour.hab} mob=${mob}/></${StBloc}></div>`}
        ${ok(A.m6) && html`<div><${StBloc} titre="Depuis le 1er janvier" sous="Dans le monde, comparé à une année habituelle"><${Barre} lab="Séismes de magnitude 6 ou plus" v=${A.m6} h=${A.m6_hab}/>${ok(A.m7) && html`<${Barre} lab="Séismes de magnitude 7 ou plus" v=${A.m7} h=${A.m7_hab}/>`}
          <p class="se-p">Trait foncé : la moyenne 2001-2025 sur une année entière${ok(A.jour_annee) ? ` ; nous sommes au ${A.jour_annee}ᵉ jour de l’année` : ''}.</p>${ok(FA.m3) && html`<p class="se-pf"><b>France :</b> ${FA.m3} séismes de magnitude 3 ou plus cette année${ok(FA.m3_hab) ? html` <span class="se-mu">· ${d1(FA.m3_hab)} par an d’habitude</span>` : ''}</p>`}</${StBloc}></div>`}</div>
      ${S.length > 0 && html`<${StBloc} titre="Derniers séismes forts dans le monde" sous="Magnitude 4,5 et plus, les plus récents d’abord" droite=${S.length > 10 && !mob ? html`<button type="button" class="se-bt" onClick=${() => setToutS(!toutS)}>${toutS ? 'Voir moins' : `Voir les ${S.length} de la semaine`}</button>` : null}>${mob ? html`<${xk.Fiches} items=${S.map(s => ({ t: s.lieu || s.court || '—', d: mag(s.m), s: [s.quand, ok(s.prof) ? `${ent(s.prof)}${NB}km de profondeur${s.prof_mot ? ` (${s.prof_mot})` : ''}` : ''].filter(Boolean).join(' · ') }))}/>` : html`<div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', 'Profondeur']} al=${['l', 'l', 'l', 'r']} lignes=${lignesM}/></div>`}</${StBloc}>`}
      <div class="se-row se-row2"><div class="se-l">${blocF}</div>${blocV && html`<div>${blocV}</div>`}</div>
      ${lignesH.length > 0 && html`<${StBloc} titre="Grands séismes en France" sous="Métropole et outre-mer">${mob ? html`<${xk.Fiches} items=${H.map(h => ({ t: h.lieu || '—', d: mag(h.m), s: h.date.split('-').reverse().join('/'), x: h.txt ? html`<div class="xk-fs" style="color:#13224A">${h.txt}</div>` : null }))}/>` : html`<div class="se-tw"><${StTab} tetes=${['Date', 'Lieu', 'Magnitude', '']} al=${['l', 'l', 'l', 'l']} lignes=${lignesH}/></div>`}</${StBloc}>`}
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
