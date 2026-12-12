// Page Marées et coefficients (#marees) : prédictions Embellie (constantes TICON-3), sur le modèle des pages de stats
(window.EMB_PAGES = window.EMB_PAGES || {}).marees = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StMenu, StDate, StChiffres, StBloc, StTab, StComp, SvPlein } = E;
  const ok = v => v != null && isFinite(v);
  // ---- kit mobile commun (neige, aurores, ciel, marées) : largeur réelle, lecture au doigt, étiquettes sans chevauchement, fiches
  // largeur réelle et lecture au doigt : ceux d'app.js (EMB.useW, EMB.useLecture, EMB.Bulle) quand ils existent, sinon un petit équivalent local
  const kW = E.useW ? () => { const r = useRef(null); return [r, E.useW(r)]; } : () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const f = () => r.current && setW(r.current.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const kTx = (t, fs, g) => String(t).length * fs * (g ? .6 : .56);
  // garde les étiquettes qui ne touchent pas la précédente ; l'ancre « start », « end » ou « middle » ; recadrées dans [0, W]
  const kSans = (L, fs, W, gap = 8) => { let fin = -1e9; return L.map(l => { const w = kTx(l.t, fs), a0 = l.anc === 'start' ? l.x : l.anc === 'end' ? l.x - w : l.x - w / 2, a = Math.max(1, Math.min(W - w - 1, a0)); if (a < fin + gap) return null; fin = a + w; return { ...l, x: a, anc: 'start' }; }).filter(Boolean); };
  // toucher, glisser ou survoler : [x en unités du SVG ou null, props à poser sur le <svg>] ; le doigt peut toujours faire défiler la page verticalement
  const kLect = E.useLecture || (() => { const [x, setX] = useState(null), go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal; setX((e.clientX - b.left) * (vb && vb.width ? vb.width / b.width : 1)); };
    return [x, { style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; });
  // la bulle : titre puis lignes [libellé, valeur, couleur]
  const kBulle = (x, W, y, titre, lignes, mob) => E.Bulle ? html`<${E.Bulle} x=${x} W=${W} T=${y} H=${y} titre=${titre} lignes=${lignes.map(l => [l[0], l[2] || null, l[1]])} trait=${false}/>` : kBulleL(x, W, y, titre, lignes, mob);
  const kBulleL = (x, W, y, titre, lignes, mob) => { const f1 = mob ? 13 : 12, f2 = mob ? 15 : 13, lh = mob ? 22 : 19;
    const w = Math.round(Math.max(kTx(titre, f1, 1) + 22, ...lignes.map(l => kTx(l[0], f1) + kTx(l[1], f2, 1) + (l[2] ? 48 : 36)))), h = 28 + lignes.length * lh;
    const bx = x + 12 + w <= W - 2 ? x + 12 : Math.max(2, x - 12 - w);
    return html`<g transform=${`translate(${bx.toFixed(1)} ${y})`} pointer-events="none"><rect width=${w} height=${h} rx="9" fill="#fff" stroke="#DCD6CB" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.14))"/><text x="11" y="19" font-size=${f1} font-weight="700" fill="#13224A">${titre}</text>
      ${lignes.map((l, k) => html`<g transform=${`translate(11 ${28 + k * lh + lh * .62})`}>${l[2] && html`<rect y="-7" width="10" height="4" rx="2" fill=${l[2]}/>`}<text x=${l[2] ? 16 : 0} font-size=${f1} fill="#5D6578">${l[0]}</text><text x=${w - 22} text-anchor="end" font-size=${f2} font-weight="800" fill="#13224A">${l[1]}</text></g>`)}</g>`; };
  // un tableau devenu fiches (mobile) : nom en gras, puis 2-3 valeurs (libellé gris + valeur) ; 8 lignes puis « Voir tout »
  const Fiches = ({ items, max = 8 }) => { const [tout, setTout] = useState(false), L = tout ? items : items.slice(0, max);
    return html`<div class="p1k-fs">${L.map(it => html`<div class="p1k-f"><div class="p1k-ft"><b>${it.t}</b>${it.d != null && it.d !== '' && html`<span class=${'p1k-fd' + (it.dl ? ' p1k-fdl' : '')} style=${it.c ? `color:${it.c}` : ''}>${it.d}</span>`}</div>${it.v && it.v.filter(Boolean).length > 0 && html`<div class="p1k-fv">${it.v.filter(Boolean).map(([l, x]) => html`<span>${l && html`<i>${l}</i>`}${x}</span>`)}</div>`}</div>`)}
      ${items.length > max && html`<button type="button" class="p1k-voir" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; };
  if (!document.getElementById('st-kit-p1')) { const s = document.createElement('style'); s.id = 'st-kit-p1';
    s.textContent = `.p1k-pl{position:relative;contain:inline-size;min-width:0}.p1k-svg{display:block;font-family:Geist,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
@media(max-width:900px){.st-bloc .p1k-pl,.sv-an .p1k-pl{margin-left:-10px;margin-right:-10px}}
.p1k-fs{display:flex;flex-direction:column}.p1k-f{padding:10px 0;border-top:1px solid #E6E2DA}.p1k-f:first-child{border-top:0;padding-top:2px}
.p1k-ft{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.p1k-ft b{font-size:15px;line-height:1.3;color:#13224A}.p1k-fd{font-size:15px;font-weight:700;color:#13224A;white-space:nowrap;font-variant-numeric:tabular-nums}
.p1k-fdl{font-size:13.5px;font-weight:500;color:#5D6578;white-space:normal;text-align:right}
.p1k-fv{display:flex;flex-wrap:wrap;gap:3px 16px;margin-top:4px;font-size:14px;line-height:1.4;color:#13224A;font-variant-numeric:tabular-nums}.p1k-fv span{white-space:nowrap}.p1k-fv i{font-style:normal;font-size:12.5px;color:#5D6578;margin-right:5px}
.p1k-voir{margin-top:8px;align-self:flex-start;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:8px 14px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.p1k-voir:hover{border-color:#13224A}`;
    document.head.appendChild(s); }
  // ---- fin du kit mobile
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F', BLEU = '#2563C9', PMC = '#1D4FA0';
  const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const CC = c => c >= 110 ? '#C3262F' : c >= 95 ? ORANGE : c >= 70 ? BLEU : '#8FB0DD';
  const hh = s => s ? `${+s.slice(11, 13)}${NB}h${NB}${s.slice(14, 16)}` : '—';
  const mn = s => +s.slice(11, 13) * 60 + +s.slice(14, 16);
  const m1 = z => ok(z) ? `${fr((+z).toFixed(1))}${NB}m` : '—', m2 = z => ok(z) ? `${fr((+z).toFixed(2))}${NB}m` : '—';
  const pj = s => paris(Date.parse(s + 'T12:00:00Z'));
  const jour = s => { const p = pj(s); return `${p.j} ${p.d} ${p.m}`; }, jc = s => { const p = pj(s); return `${p.j.slice(0, 3)}. ${p.d}`; };
  const duJour = (L, j) => (L || []).filter(x => x && x.h && x.h.slice(0, 10) === j);
  const ico = (p, s = 15) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  if (!document.getElementById('st-marees')) { const s = document.createElement('style'); s.id = 'st-marees';
    s.textContent = `.ma-box{background:#fff;border:1px solid #E6E2DA;border-radius:14px;overflow:hidden}.ma-bh{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #E6E2DA}.ma-bh b{font-size:16px;color:${INK}}
.ma-fs{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:5px 10px;font:600 12.5px Geist,system-ui,sans-serif;color:${INK};cursor:pointer;white-space:nowrap;flex:none}.ma-fs:hover{border-color:${INK}}
.ma-in{padding:6px 10px 8px}.ma-note{margin:0 16px 12px;font-size:12.5px;color:${MU}}
.ma-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
.ma-ev{white-space:nowrap;font-variant-numeric:tabular-nums}.ma-ev b{color:${INK}}.ma-pm{color:${PMC}}.ma-bm{color:${MU}}
.st-menu .ma-ports .st-it{padding-top:5px;padding-bottom:5px;font-size:13.5px}
.st-2>.ma-l16{flex:1.6}.ma-lk{font:inherit;font-weight:700;padding:0;text-align:left}
@media(max-width:900px){.ma-bh b{font-size:14.5px}.ma-in{padding:4px 4px 6px}}`;
    document.head.appendChild(s); }
  // la marée du jour à un port : la courbe quand elle existe (aujourd'hui), sinon seulement les pleines et basses mers
  function Courbe({ P, j, big, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(280, W0 || 0), H = big ? Math.max(380, Math.min(600, innerHeight - 200)) : mob ? Math.max(260, Math.round(W * .85)) : 420, pl = mob ? 4 : 42, pr = mob ? 4 : 14, pt = 18, pb = 28;
    const z = P.courbe && P.courbe.t0 && P.courbe.t0.slice(0, 10) === j ? (P.courbe.z || []) : null, pas = (P.courbe && P.courbe.pas_min) || 10;
    const ev = [...duJour(P.pm, j).map(x => ({ ...x, pm: true })), ...duJour(P.bm, j)].filter(x => ok(x.z));
    const hiV = Math.max(...(z || []).filter(ok), ...ev.map(x => x.z), ok(P.zmax) ? P.zmax : 0), st = hiV > 8 ? 2 : 1, hi = Math.ceil((hiV + .3) / st) * st;
    const X = m => pl + (W - pl - pr) * m / 1440, Y = v => pt + (H - pt - pb) * (hi - v) / hi, gr = []; for (let v = 0; v <= hi; v += mob && hi > 8 ? 4 : st) gr.push(v);
    let d = '', up = true, x0 = null, x1 = null; (z || []).forEach((u, i) => { if (!ok(u)) { up = true; return; } const x = X(i * pas); if (x0 == null) x0 = x; x1 = x; d += (up ? 'M' : 'L') + `${x.toFixed(1)} ${Y(u).toFixed(1)}`; up = false; });
    const fs = mob ? 12 : 11, fe = mob ? 12.5 : 11.5;
    const lab = x => mob ? `${x.pm ? 'PM' : 'BM'} ${hh(x.h)} · ${m1(x.z)}` : `${x.pm ? 'Pleine' : 'Basse'} mer · ${hh(x.h)} · ${m2(x.z)}${x.pm && ok(x.coef) ? ` · coef. ${x.coef}` : ''}`;
    const eX = [0, 3, 6, 9, 12, 15, 18, 21, 24].filter(h => !mob || h % 6 === 0).map(h => ({ x: X(h * 60), t: `${h}${NB}h`, anc: 'middle' }));
    // lecture au doigt : l'heure et la hauteur de la mer (seulement quand la courbe existe)
    const hv = hx == null ? null : (x => Math.round((x - pl) / (W - pl - pr) * 1440 / pas))(hx);
    const iv = hv != null && z ? Math.max(0, Math.min(z.length - 1, hv)) : null, zv = iv != null && ok(z[iv]) ? z[iv] : null, mv = iv != null ? iv * pas : 0;
    return html`<div class="p1k-pl" ref=${r}><svg class="ma-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`Hauteur de la mer à ${P.nom}, ${jour(j)}`} ...${z ? lec : {}}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>`)}
      ${[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => html`<line x1=${X(h * 60)} x2=${X(h * 60)} y1=${pt} y2=${Y(0)} stroke="#F3F0EA"/>`)}
      ${(mob ? kSans(eX, fs, W, 8) : eX).map(l => html`<text x=${l.x} y=${H - 8} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${d && html`<path d=${`${d} L${x1.toFixed(1)} ${Y(0)} L${x0.toFixed(1)} ${Y(0)}Z`} fill=${BLEU} opacity=".12"/><path d=${d} fill="none" stroke=${BLEU} stroke-width="3" stroke-linejoin="round"/>`}
      ${gr.map(v => mob ? (v > 0 && html`<text x=${pl + 2} y=${Y(v) - 4} font-size=${fs} fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="3">${v}${NB}m</text>`) : html`<text x=${pl - 7} y=${Y(v) + 4} text-anchor="end" font-size="11" fill=${MU}>${v}${NB}m</text>`)}
      ${ok(P.zmax) && html`<line x1=${pl} x2=${W - pr} y1=${Y(P.zmax)} y2=${Y(P.zmax)} stroke=${ORANGE} stroke-dasharray="5 4"/><text x=${W - pr} y=${Y(P.zmax) - 5} text-anchor="end" font-size=${fs} fill="#B0601C" paint-order="stroke" stroke="#fff" stroke-width="3">plus haute mer possible : ${m1(P.zmax)}</text>`}
      ${ev.map(x => { const t = lab(x), tw = t.length * (mob ? 6.9 : 6.6) + 16, cx = X(mn(x.h)), cy = Y(x.z), lx = Math.min(Math.max(cx - tw / 2, pl + 4), W - pr - tw), ly = x.pm ? Math.max(2, cy - 34) : Math.min(H - pb - 24, cy + 14);
        return html`<circle cx=${cx} cy=${cy} r="5.5" fill="#fff" stroke=${BLEU} stroke-width="2.5"/><rect x=${lx} y=${ly} width=${tw} height=${mob ? 24 : 22} rx="6" fill=${INK}/><text x=${lx + tw / 2} y=${ly + (mob ? 16.5 : 15)} text-anchor="middle" font-size=${fe} font-weight="600" fill="#fff">${t}</text>`; })}
      ${zv != null && html`<line x1=${X(mv)} x2=${X(mv)} y1=${pt} y2=${Y(0)} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/><circle cx=${X(mv)} cy=${Y(zv)} r="5" fill=${BLEU} stroke="#fff" stroke-width="2" pointer-events="none"/>${kBulle(X(mv), W, Math.min(H - pb - 60, Math.max(pt, Y(zv) + 14)), `${Math.floor(mv / 60)}${NB}h${NB}${String(mv % 60).padStart(2, '0')}`, [['Hauteur de la mer', m2(zv), BLEU]], mob)}`}
    </svg></div>`;
  }
  // le coefficient le plus fort de chaque jour, à Brest
  function Coefs({ jours, sel, big, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(280, W0 || 0), H = big ? 360 : mob ? Math.max(240, Math.round(W * .75)) : 230, pl = mob ? 28 : 30, pr = mob ? 4 : 8, pt = mob ? 22 : 18, pb = 24, n = jours.length; if (!n) return null;
    const bw = (W - pl - pr) / n, hi = 125, Y = v => pt + (H - pt - pb) * (hi - v) / hi, fs = mob ? 12 : 10.5;
    // valeurs écrites : toutes si les barres sont assez larges, sinon seulement les sommets (vives-eaux) et les creux (mortes-eaux)
    const vx = (c, i) => { const v = c.max; if (!ok(v)) return false; if (bw > 17) return true; const a = jours[i - 1], b = jours[i + 1], va = a && ok(a.max) ? a.max : null, vb = b && ok(b.max) ? b.max : null; return (va == null || v >= va) && (vb == null || v > vb) || (va != null && vb != null && v <= va && v < vb); };
    const eX = jours.map((c, i) => i % (mob ? 7 : 4) === 0 ? { x: pl + i * bw + bw / 2, t: jc(c.date), anc: 'middle' } : null).filter(Boolean);
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.floor((x - pl) / bw))))(hx);
    const s = hv != null ? jours[hv] : null;
    return html`<div class="p1k-pl" ref=${r}><svg class="ma-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Coefficient de marée de chaque jour" ...${lec}>
      ${[20, 45, 70, 95, 120].map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke=${v === 95 ? '#9AA1B0' : '#EEEAE3'} stroke-dasharray=${v === 95 ? '4 3' : null}/>`)}
      ${jours.map((c, i) => { const x = pl + i * bw, v = c.max; return html`${ok(v) && html`<rect x=${x + 1} y=${Y(v)} width=${Math.max(1, bw - 2)} height=${Y(0) - Y(v)} fill=${CC(v)} stroke=${c.date === sel || hv === i ? INK : 'none'} stroke-width="1.5"><title>${MAJ(jour(c.date))} : ${(c.c || []).join(' · ')}</title></rect>`}`; })}
      ${[20, 45, 70, 95, 120].map(v => html`<text x=${pl - 5} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill=${MU}>${v}</text>`)}
      <text x=${W - pr} y=${Y(95) - 4} text-anchor="end" font-size=${fs} fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="3">grande marée à partir de 95</text>
      ${jours.map((c, i) => vx(c, i) && html`<text x=${pl + i * bw + bw / 2} y=${Y(c.max) - 4} text-anchor="middle" font-size=${mob ? 12 : 10.5} font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${c.max}</text>`)}
      ${(mob ? kSans(eX, fs, W, 8) : eX).map(l => html`<text x=${l.x} y=${H - 6} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${s && html`<line x1=${pl + (hv + .5) * bw} x2=${pl + (hv + .5) * bw} y1=${pt} y2=${Y(0)} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(pl + (hv + .5) * bw, W, pt, MAJ(jour(s.date)), [['Coefficient' + ((s.c || []).length > 1 ? 's' : ''), (s.c || []).join(' · ') || '—', ok(s.max) ? CC(s.max) : null]], mob)}`}
    </svg></div>`;
  }
  const ev = (x, pm) => html`<span class=${'ma-ev ' + (pm ? 'ma-pm' : 'ma-bm')}>${pm ? '▲' : '▼'} ${hh(x.h)} <b>${m1(x.z)}</b></span>`;
  return function Marees() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [pid, setPid] = useState('saint-malo'), [vue, setVue] = useState('maree'), [k, setK] = useState(0), [pl, setPl] = useState(false);
    useEffect(() => { const t0 = document.title; document.title = 'Marées et coefficients · Embellie'; document.body.classList.add('ocean'); E.charge('marees').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des marées ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des marées…</p></main>`;
    const PS = (J.ports || []).filter(p => p && p.id), P = PS.find(p => p.id === pid) || PS[0];
    if (!P) return html`<main class="stp"><p class="oc-err">Pas de données de marée pour l’instant.</p></main>`;
    const C = J.coef || {}, CJ = (C.jours || []).filter(c => c && c.date), G = (J.grandes || []).filter(Boolean), g0 = G[0];
    const jours = [...new Set([...(P.pm || []), ...(P.bm || [])].filter(x => x && x.h).map(x => x.h.slice(0, 10)))].sort().filter(x => x >= J.date).slice(0, 8);
    const ki = Math.min(k, Math.max(0, jours.length - 1)), j = jours[ki] || J.date, auj = j === J.date, cj = CJ.find(c => c.date === j);
    const pm = duJour(P.pm, j).filter(x => ok(x.z)), bm = duJour(P.bm, j).filter(x => ok(x.z));
    const marn = auj && ok(P.marnage) ? P.marnage : pm.length && bm.length ? Math.max(...pm.map(x => x.z)) - Math.min(...bm.map(x => x.z)) : null;
    const pjr = pj(j), dCourt = `${pjr.j.slice(0, 3)}. ${pjr.d} ${MC[+j.slice(5, 7) - 1]}`;
    const sc = P.surcote && ok(P.surcote.cm) ? P.surcote : null;
    const chiffres = [cj && (cj.c || []).length && { l: auj ? 'Coefficient aujourd’hui' : `Coefficient ${jc(j)}`, v: cj.c.join(' · '), c: CC(Math.max(...cj.c)) === ORANGE || CC(Math.max(...cj.c)) === '#C3262F' ? CC(Math.max(...cj.c)) : null, s: `référence ${C.ref || 'Brest'}${auj && (C.demain || []).length ? ` · demain ${C.demain.join(' · ')}` : ''}` },
      pm.length && { l: 'Pleines mers', v: html`${pm.map((x, i) => html`${i ? html`<br/>` : ''}${hh(x.h)} · ${m1(x.z)}`)}`, c: PMC },
      bm.length && { l: 'Basses mers', v: html`${bm.map((x, i) => html`${i ? html`<br/>` : ''}${hh(x.h)} · ${m1(x.z)}`)}` },
      ok(marn) && { l: auj ? 'Marnage du jour' : 'Marnage', v: m1(marn), s: 'écart entre basse et pleine mer' },
      sc && { l: 'Effet de la pression', v: `${sc.cm > 0 ? '+' : '−'}${Math.abs(sc.cm)}${NB}cm`, c: sc.cm > 0 ? '#C4322B' : BLEU, s: `${sc.cm > 0 ? 'mer plus haute' : 'mer plus basse'} que prévu à la pleine mer de ${sc.h ? `${jour(sc.h.slice(0, 10))} à ${hh(sc.h)}` : 'bientôt'}${ok(sc.pression) ? ` (pression ${sc.pression}${NB}hPa)` : ''}` },
      g0 && { l: 'Prochaine grande marée', v: MAJ(g0.quand || jour(g0.pic)), c: ORANGE, s: `coefficient ${g0.c}${g0.debut && g0.fin ? ` · du ${+g0.debut.slice(8)} au ${+g0.fin.slice(8)} ${pj(g0.fin).m}` : ''}` }];
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Vue', fort: true, items: [{ lab: 'Marée du jour', on: vue === 'maree', set: () => setVue('maree') }, ...(CJ.length ? [{ lab: `Coefficients sur ${Math.min(30, CJ.length)} jours`, on: vue === 'coef', set: () => setVue('coef') }] : [])] },
      { t: 'Port', items: PS.map(p => ({ lab: p.nom, on: p.id === P.id, set: () => setPid(p.id) })) }]}
      date=${html`<${StDate} lab=${dCourt} prev=${ki > 0 ? () => setK(ki - 1) : null} next=${ki < jours.length - 1 ? () => setK(ki + 1) : null}/>`}/>`;
    const sansCourbe = !(P.courbe && P.courbe.t0 && P.courbe.t0.slice(0, 10) === j && (P.courbe.z || []).length);
    const C30 = CJ.slice(0, 30), titre = vue === 'coef' ? `Coefficients des ${C30.length} prochains jours` : `${P.nom} · ${jour(j)}`;
    const corps = big => vue === 'coef' ? html`<${Coefs} jours=${C30} sel=${j} big=${big} mob=${mob}/>` : html`<${Courbe} P=${P} j=${j} big=${big} mob=${mob}/>`;
    const note = vue === 'maree' && sansCourbe ? html`<p class="ma-note">La courbe heure par heure n’est calculée que pour aujourd’hui : seules les pleines et basses mers de ce jour sont placées.</p>` : null;
    const box = html`<div class="ma-box"><div class="ma-bh"><b>${titre}</b><button type="button" class="ma-fs" onClick=${() => setPl(true)}>${ico('<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>')}Plein écran</button></div><div class="ma-in">${corps(false)}</div>${note}
      ${pl && html`<${SvPlein} titre=${titre} close=${() => setPl(false)}>${corps(true)}${note}</${SvPlein}>`}</div>`;
    // les 8 prochains jours au port choisi
    const sem = jours.map(jj => { const e = [...duJour(P.pm, jj).map(x => [x, true]), ...duJour(P.bm, jj).map(x => [x, false])].filter(([x]) => ok(x.z)).sort((a, b) => a[0].h < b[0].h ? -1 : 1).map(([x, p]) => ev(x, p)), c = CJ.find(q => q.date === jj);
      while (e.length < 4) e.push(''); const cf = c && (c.c || []).length ? c.c.join(' · ') : '—';
      return mob ? [MAJ(jc(jj)), html`${e.slice(0, 2).map((x, i) => html`${i && x ? html`<br/>` : ''}${x}`)}`, html`${e.slice(2, 4).map((x, i) => html`${i && x ? html`<br/>` : ''}${x}`)}`, cf] : [MAJ(jour(jj)), ...e.slice(0, 4), cf]; });
    const tous = PS.map(p => { const a = duJour(p.pm, J.date).filter(x => ok(x.z)), b = duJour(p.bm, J.date).filter(x => ok(x.z)), f = L => L.length ? L.map(x => `${hh(x.h)} (${m1(x.z)})`).join(' · ') : '—';
      const n = html`<button type="button" class="st-lk" onClick=${() => { setPid(p.id); setK(0); scrollTo({ top: 0, behavior: 'smooth' }); }}>${p.nom}</button>`;
      return mob ? [n, a.map(x => hh(x.h)).join(' · ') || '—', b.map(x => hh(x.h)).join(' · ') || '—', m1(p.marnage)] : [n, p.dep || '—', f(a), f(b), m1(p.marnage)]; });
    // fiches (mobile) : les 8 jours au port choisi, puis tous les ports
    const semF = jours.map(jj => { const e = [...duJour(P.pm, jj).map(x => [x, true]), ...duJour(P.bm, jj).map(x => [x, false])].filter(([x]) => ok(x.z)).sort((a, b) => a[0].h < b[0].h ? -1 : 1), c = CJ.find(q => q.date === jj);
      return { t: MAJ(jour(jj)), d: c && (c.c || []).length ? `coef. ${c.c.join(' · ')}` : '', c: c && (c.c || []).length ? (Math.max(...c.c) >= 95 ? CC(Math.max(...c.c)) : null) : null, v: e.map(([x, p]) => ['', ev(x, p)]) }; });
    const tousF = PS.map(p => { const a = duJour(p.pm, J.date).filter(x => ok(x.z)), b = duJour(p.bm, J.date).filter(x => ok(x.z));
      return { t: html`<button type="button" class="st-lk ma-lk" onClick=${() => { setPid(p.id); setK(0); scrollTo({ top: 0, behavior: 'smooth' }); }}>${p.nom}</button>`, d: ok(p.marnage) ? `marnage ${m1(p.marnage)}` : '', dl: 1,
        v: [['Pleines mers', a.map(x => hh(x.h)).join(' · ') || '—'], ['Basses mers', b.map(x => hh(x.h)).join(' · ') || '—']] }; });
    const sm = PS.find(p => p.id === 'saint-malo'), ar = PS.find(p => p.id === 'arcachon');
    const comp = [['Qu’est-ce que le coefficient de marée ?', 'Un chiffre de 20 à 120 qui dit l’ampleur de la marée, le même pour toute la côte. Vers 45, la mer bouge peu (morte-eau) ; au-dessus de 95, c’est une grande marée : la mer monte très haut et descend très bas.'],
      ['Pourquoi Brest sert de référence ?', `Par tradition, le coefficient est calculé à partir de la marée de Brest ; il vaut pour tous les ports, même si les hauteurs changent beaucoup d’un port à l’autre${sm && ar && ok(sm.zmax) && ok(ar.zmax) ? ` (jusqu’à ${fr(Math.round(sm.zmax))}${NB}m à Saint-Malo, ${fr(Math.round(ar.zmax))}${NB}m à Arcachon)` : ''}.`],
      J.precision && ['Ces horaires sont-ils fiables ?', J.precision],
      ['D’où viennent les données ?', 'Calculs d’Embellie à partir des constantes harmoniques TICON-3 (mesures de marégraphes GESLA-3). Ce ne sont pas les prédictions officielles du SHOM.']].filter(Boolean);
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Marées et coefficients</h1><p class="st-mu">Prédictions Embellie · ${jour(J.date)} ${J.date.slice(0, 4)}</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${box}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${C30.length > 0 && html`<${StBloc} titre=${`Coefficients des ${C30.length} prochains jours`} sous=${`${J.phrase ? J.phrase + ' ' : ''}Coefficient le plus fort de chaque jour, à ${C.ref || 'Brest'}`}><${Coefs} jours=${C30} sel=${j} mob=${mob}/></${StBloc}>`}
      <div class="st-2">${sem.length > 0 && html`<${StBloc} cls="ma-l16" titre=${`${P.nom}, les ${sem.length} prochains jours`} sous="▲ pleine mer · ▼ basse mer · hauteurs depuis la plus basse mer possible">${mob ? html`<${Fiches} items=${semF}/>` : html`<${StTab} tetes=${['Jour', '', '', '', '', 'Coefficient']} al=${['l', 'l', 'l', 'l', 'l', 'r']} lignes=${sem}/>`}</${StBloc}>`}
        ${G.length > 0 && html`<${StBloc} titre="Grandes marées à venir" sous="Coefficient de 95 ou plus">${mob ? html`<${Fiches} items=${G.map(x => ({ t: MAJ(x.quand || jour(x.pic)), d: `coef. ${x.c}`, c: CC(x.c), v: [x.debut && x.fin && ['', `du ${jour(x.debut)} au ${jour(x.fin)}`], ['', x.tres_grande ? 'très grande marée' : 'grande marée']] }))}/>` : html`<${StTab} tetes=${['Période', 'Pic', 'Coefficient', '']} al=${['l', 'l', 'r', 'l']} lignes=${G.map(x => [x.debut && x.fin ? `du ${jour(x.debut)} au ${jour(x.fin)}` : '—', MAJ(x.quand || jour(x.pic)), html`<b>${x.c}</b>`, x.tres_grande ? 'très grande marée' : 'grande marée'])}/>`}</${StBloc}>`}</div>
      <${StBloc} titre="Tous les ports aujourd’hui" sous=${`${PS.length} ports de ${PS[0].nom} à ${PS[PS.length - 1].nom}`}>${mob ? html`<${Fiches} items=${tousF}/>` : html`<${StTab} tetes=${['Port', 'Département', 'Pleines mers', 'Basses mers', 'Marnage']} al=${['l', 'l', 'l', 'l', 'r']} lignes=${tous}/>`}</${StBloc}>
      <${StComp} q=${comp}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
