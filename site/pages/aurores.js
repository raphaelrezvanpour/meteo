// Page Aurores et tempêtes solaires (#aurores) : météo de l'espace (NOAA SWPC, GFZ Potsdam, SILSO), sur le modèle des pages de stats
(window.EMB_PAGES = window.EMB_PAGES || {}).aurores = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, MAJ, paris, useMob, StDate, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, stOrd } = E;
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
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F', BLEU = '#2563C9';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // couleur d'un Kp : barres (fond) et chiffres (texte lisible sur blanc) ; « 4− » (3,67) compte déjà comme 4
  const kpFond = k => k < 3.6 ? '#9AA3B5' : k < 4.6 ? '#F6C35A' : k < 5.6 ? '#F08A3C' : k < 6.6 ? '#D9472B' : '#8E1B2E';
  const kpTxt = k => !ok(k) || k < 3.6 ? INK : k < 4.6 ? '#C98A12' : k < 5.6 ? '#D9631C' : k < 6.6 ? '#C4322B' : '#8E1B2E';
  // heure de Paris d'un instant : « 6 h 32 », « sam. 12 »
  const hm = ms => { const p = paris(ms), mn = new Date(ms).getUTCMinutes(); return { h: p.h, mn, j3: p.j.slice(0, 3) + '.', d: p.d, txt: `${p.h}${NB}h${mn ? NB + String(mn).padStart(2, '0') : ''}` }; };
  const dateCourte = s => `${+s.slice(8, 10)} ${MOISL[+s.slice(5, 7) - 1]}`;
  if (!document.getElementById('st-aurores')) { const s = document.createElement('style'); s.id = 'st-aurores';
    s.textContent = `.au-leg{display:flex;flex-direction:column;gap:5px}.au-leg span{display:flex;align-items:center;gap:7px}.au-leg i{display:inline-block;height:8px;border-radius:2px}
.st-legm .au-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}
.au-2{display:grid;grid-template-columns:1fr 1fr;gap:28px}.au-2 b.au-t{display:block;font-size:13px;color:${INK}}.au-2 .au-s{display:block;font-size:12px;color:${MU};margin-bottom:4px}
.au-ph{margin:0 0 10px;font-size:14px;line-height:1.5;color:${INK}}
.au-er b{font-size:24px;color:${INK};font-variant-numeric:tabular-nums}.au-er span{font-size:13.5px;color:${INK}}.au-er p{margin:8px 0 0;font-size:13px;color:${MU};line-height:1.5}
.st-2>.au-l2{flex:2.2}.st-2>.au-l1{flex:1.3}
.au-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
@media(max-width:900px){.au-2{grid-template-columns:1fr;gap:16px}}`;
    document.head.appendChild(s); }
  // menu : StMenu de app.js avec son titre « Heure » (copie locale tant que app.js ne connaît pas « titre »)
  const Menu = /titre/.test(String(E.StMenu)) ? ({ dateT, ...p }) => html`<${E.StMenu} ...${p} titre=${dateT}/>` : ({ groupes, date, dateT, mob }) => mob
    ? html`<div class="st-mm">${groupes.map(g => html`<div class="st-mr" role="group" aria-label=${g.t}>${g.items.map(it => html`<button type="button" class=${'st-ch' + (g.fort ? ' st-chf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date}</div>`
    : html`<aside class="st-menu">${groupes.map(g => html`<div class="st-g" role="group" aria-label=${g.t}><p class="st-gt">${g.t}</p>${g.items.map(it => html`<button type="button" class=${'st-it' + (g.fort ? ' st-itf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-g"><p class="st-gt">${dateT}</p>${date}</div>`}</aside>`;
  const Leg = () => html`<div class="au-leg"><span><i style="width:60px;background:linear-gradient(90deg,#1E5C46,#3FB880,#9BF2C4)"></i>Chance de voir une aurore : faible → forte</span><span><i style="width:22px;background:#3E527A"></i>Côté jour (soleil levé)</span></div>`;
  // graduation Y : sur mobile, posée au-dessus de la ligne, à gauche, dans le graphique
  const gradY = (mob, pl, y, t, x0) => mob ? html`<text x=${pl + 2} y=${y - 4} font-size="12" fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="3">${t}</text>` : html`<text x=${x0 - 6} y=${y + 4} text-anchor="end" font-size="10.5" fill=${MU}>${t}</text>`;
  // l'indice Kp toutes les 3 heures : observé puis prévu
  function GrapheKp({ L: L0, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect();
    // mobile : on part du premier minuit (la journée entamée au début est retirée) pour des barres plus larges
    let L = L0; if (mob) { const k = L0.findIndex((x, i) => i > 0 && paris(Date.parse(x.t)).d !== paris(Date.parse(L0[i - 1].t)).d); if (k > 0 && k < 8) L = L0.slice(k); }
    const W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .8)) : 230, pl = mob ? 20 : 26, pr = mob ? 4 : 8, pt = mob ? 22 : 14, pb = mob ? 44 : 40, n = L.length; if (!n) return null;
    const bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (9 - v) / 9, fs = mob ? 12.5 : 11;
    let dObs = -1; L.forEach((x, i) => { if (x.type === 'observé') dObs = i; });
    const jours = []; L.forEach((x, i) => { const p = paris(Date.parse(x.t)); if (i === 0 || paris(Date.parse(L[i - 1].t)).d !== p.d) jours.push([i, `${p.j.slice(0, 3)}. ${p.d}`, String(p.d)]); });
    // étiquettes des jours : le nom court si la journée a la place, sinon le numéro ; une journée entamée trop courte n'a pas d'étiquette (plus de « mer. 910 »)
    const eJ = kSans(jours.map(([i, t, d], k) => { const fin = k + 1 < jours.length ? jours[k + 1][0] : n, seg = (fin - i) * bw, tt = mob && kTx(t, fs) + 10 > seg ? d : t;
      return (kTx(tt, fs) + 6 > seg && k === 0 && jours.length > 1) || pl + i * bw + 4 + kTx(tt, fs) > W - 2 ? null : { x: pl + i * bw + 4, t: tt, anc: 'start' }; }).filter(Boolean), fs, W, 6);
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.floor((x - pl) / bw))))(hx);
    const xn = pl + (dObs + 1) * bw, sel = hv != null && L[hv] ? L[hv] : null, xs = hv != null ? pl + (hv + .5) * bw : 0;
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Indice Kp toutes les 3 heures, observé puis prévu" ...${lec}>
      ${[0, 3, 5, 7, 9].map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke=${v === 5 ? '#E7A88E' : '#EEEAE3'} stroke-dasharray=${v === 5 ? '4 3' : null}/>`)}
      ${jours.map(([i]) => i > 0 && html`<line x1=${pl + i * bw} x2=${pl + i * bw} y1=${pt} y2=${Y(0) + 4} stroke="#E3DED5"/>`)}
      ${eJ.map(l => html`<text x=${l.x} y=${H - (mob ? 24 : 22)} font-size=${fs} fill=${INK} font-weight="600">${l.t}</text>`)}
      ${L.map((x, i) => html`<rect x=${pl + i * bw + Math.min(mob ? 1.2 : 1, bw * .12)} y=${Y(x.kp)} width=${Math.max(1, bw - 2 * Math.min(mob ? 1.2 : 1, bw * .12))} height=${Math.max(1, Y(0) - Y(x.kp))} rx="1.5" fill=${kpFond(x.kp)} opacity=${x.type === 'observé' ? 1 : .55} stroke=${hv === i ? INK : 'none'}/>`)}
      ${[0, 3, 5, 7, 9].map(v => html`<text x=${pl - 6} y=${Y(v) + 4} text-anchor="end" font-size=${mob ? 12 : 10.5} fill=${MU}>${v}</text>`)}
      <text x=${W - pr} y=${Y(5) - 5} text-anchor="end" font-size=${mob ? 12 : 10.5} fill="#C4561F" paint-order="stroke" stroke="#fff" stroke-width="3">tempête à partir de 5</text>
      ${dObs >= 0 && html`<line x1=${xn} x2=${xn} y1=${pt - 6} y2=${Y(0)} stroke=${INK} stroke-width="1.5"/><text x=${xn - 5} y=${H - 6} text-anchor="end" font-size=${mob ? 12 : 11} fill=${MU}>observé</text><text x=${xn + 5} y=${H - 6} font-size=${mob ? 12 : 11} fill=${MU}>prévu</text>`}
      ${sel && html`<line x1=${xs} x2=${xs} y1=${pt - 4} y2=${Y(0)} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(xs, W, pt, `${MAJ(sel.jour || '').replace(/ (\d+) .*/, ' $1')} · ${sel.heure}`, [[sel.type === 'observé' ? 'Kp observé' : 'Kp prévu', sel.kp_txt, kpFond(sel.kp)]], mob)}`}
    </svg></div>`;
  }
  // petite courbe (vent solaire)
  function Ligne({ S, cle, lo, hi, pas, coul, zero, fmt, nom, u, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(240, W0 || 0), H = mob ? Math.max(220, Math.round(W * .62)) : 160, pl = mob ? 4 : 36, pr = mob ? 4 : 8, pt = mob ? 16 : 10, pb = mob ? 24 : 22, n = S.length; if (n < 2) return null;
    const vs = S.map(x => x[cle]).filter(ok); lo = Math.min(lo, Math.floor(Math.min(...vs) / pas) * pas); hi = Math.max(hi, Math.ceil(Math.max(...vs) / pas) * pas);
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), gr = []; for (let v = lo; v <= hi + 1e-9; v += pas) gr.push(v);
    let d = '', up = true; S.forEach((x, i) => { if (!ok(x[cle])) { up = true; return; } d += (up ? 'M' : 'L') + `${X(i).toFixed(1)} ${Y(x[cle]).toFixed(1)}`; up = false; });
    const et = S.map((x, i) => [i, hm(Date.parse(x.t))]).filter(([i, h], k, a) => k === 0 || h.h !== a[k - 1][1].h).filter(([, h]) => h.h % 4 === 3), fs = mob ? 12 : 10.5;
    const eX = mob ? kSans(et.map(([i, h]) => ({ x: X(i), t: `${h.h}${NB}h`, anc: 'middle' })), fs, W, 10) : et.map(([i, h]) => ({ x: X(i), t: `${h.h}${NB}h`, anc: 'middle' }));
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.round((x - pl) / (W - pl - pr) * (n - 1)))))(hx);
    const sel = hv != null && S[hv] && ok(S[hv][cle]) ? S[hv] : null, q = sel && hm(Date.parse(sel.t));
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Dernières 24 heures" ...${lec}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>`)}
      ${zero && lo < 0 && hi > 0 && html`<line x1=${pl} x2=${W - pr} y1=${Y(0)} y2=${Y(0)} stroke=${INK} stroke-opacity=".45"/>`}
      <path d=${d} fill="none" stroke=${coul} stroke-width=${mob ? 2.4 : 1.8} stroke-linejoin="round"/>
      ${gr.map(v => gradY(mob, pl, Y(v), fmt(v), pl))}
      ${eX.map(l => html`<text x=${l.x} y=${H - 6} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${sel && html`<line x1=${X(hv)} x2=${X(hv)} y1=${pt} y2=${H - pb} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/><circle cx=${X(hv)} cy=${Y(sel[cle])} r="4.5" fill=${coul} stroke="#fff" stroke-width="2" pointer-events="none"/>${kBulle(X(hv), W, pt, `${q.txt} · ${q.j3} ${q.d}`, [[nom, `${fmt(Math.round(sel[cle] * 10) / 10)}${NB}${u}`, coul]], mob)}`}
    </svg></div>`;
  }
  // nombre de taches solaires chaque mois, moyenne lissée et prévision
  function Cycle({ C, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .8)) : 230, pl = mob ? 4 : 36, pr = mob ? 4 : 10, pt = mob ? 16 : 10, pb = mob ? 24 : 22;
    const P = (C.prevu || []).filter(p => p && ok(p.ssn)), m = [...C.mois, ...P.map(p => p.mois)], n0 = C.mois.length, n = m.length;
    const hi = Math.ceil(Math.max(...C.taches.filter(ok), ...P.map(p => p.haut).filter(ok)) / 50) * 50 + 10;
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / hi;
    const path = (v, d0 = 0) => { let s = '', up = true; v.forEach((u, i) => { if (!ok(u)) { up = true; return; } s += (up ? 'M' : 'L') + `${X(i + d0).toFixed(1)} ${Y(u).toFixed(1)}`; up = false; }); return s; };
    const band = P.length > 1 && P.every(p => ok(p.haut) && ok(p.bas)) ? 'M' + P.map((p, i) => `${X(n0 + i).toFixed(1)} ${Y(p.haut).toFixed(1)}`).join(' L') + ' L' + P.map((p, i) => [i, p]).reverse().map(([i, p]) => `${X(n0 + i).toFixed(1)} ${Y(p.bas).toFixed(1)}`).join(' L') + 'Z' : null;
    const pk = C.pic_cycle, ip = pk ? C.mois.indexOf(pk.mois) : -1, gr = []; for (let v = 0; v <= hi; v += mob && hi > 260 ? 100 : 50) gr.push(v);
    const fs = mob ? 12 : 10.5, eX = m.map((mm, i) => mm.endsWith('-01') && +mm.slice(0, 4) % (mob ? 5 : 5) === 0 ? { x: X(i), t: mm.slice(0, 4), anc: 'middle' } : null).filter(Boolean);
    const pkT = ip >= 0 && ok(pk.taches) ? `pic du cycle ${C.cycle || ''} : ${MOISL[+pk.mois.slice(5, 7) - 1]} ${pk.mois.slice(0, 4)}` : null, pkG = pkT && X(ip) > W - (mob ? kTx(pkT, 12, 1) + 20 : 220);
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.round((x - pl) / (W - pl - pr) * (n - 1)))))(hx);
    const s = hv, mo = s != null ? m[s] : null, pv = s != null && s >= n0 ? P[s - n0] : null;
    const lig = s == null ? [] : [ok(C.taches[s]) && ['Taches', String(Math.round(C.taches[s])), '#F0B37E'], C.lisse && ok(C.lisse[s]) && ['Moyenne lissée', String(Math.round(C.lisse[s])), ORANGE], pv && ['Prévision NOAA', String(Math.round(pv.ssn)), ORANGE]].filter(Boolean);
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Nombre de taches solaires chaque mois" ...${lec}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>`)}
      <path d=${path(C.taches)} fill="none" stroke="#F0B37E" stroke-width="1"/>
      <path d=${path(C.lisse || [])} fill="none" stroke=${ORANGE} stroke-width="2.6"/>
      ${band && html`<path d=${band} fill=${ORANGE} opacity=".15"/>`}${P.length > 1 && html`<path d=${path(P.map(p => p.ssn), n0)} fill="none" stroke=${ORANGE} stroke-width="2" stroke-dasharray="5 4"/>`}
      ${gr.map(v => !(mob && v === 0) && gradY(mob, pl, Y(v), v, pl))}
      ${pkT && html`<circle cx=${X(ip)} cy=${Y(pk.taches)} r="4.5" fill=${ORANGE} stroke="#fff" stroke-width="2"/><text x=${X(ip) + (pkG ? -8 : 8)} y=${Y(pk.taches) - 6} text-anchor=${pkG ? 'end' : 'start'} font-size=${mob ? 12 : 11.5} font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${pkT}</text>`}
      ${(mob ? kSans(eX, fs, W, 10) : eX).map(l => html`<text x=${l.x} y=${H - 6} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${mo && lig.length > 0 && html`<line x1=${X(s)} x2=${X(s)} y1=${pt} y2=${H - pb} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(X(s), W, pt, `${MOISL[+mo.slice(5, 7) - 1]} ${mo.slice(0, 4)}`, lig, mob)}`}
    </svg></div>`;
  }
  return function Aurores() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [h, setH] = useState('nord'), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(-1), [auto, setAuto] = useState(0);
    useEffect(() => { const t0 = document.title; document.title = 'Aurores et tempêtes solaires · Embellie'; document.body.classList.add('ocean'); E.charge('aurores').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { setI(-1); }, [h]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des aurores ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des aurores…</p></main>`;
    const CA = J.cartes || {}, ids = ['nord', 'sud'].filter(k => CA[k] && CA[k].carte), id = CA[h] && CA[h].carte ? h : ids[0];
    const K = J.kp || {}, CS = J.ce_soir || {}, V = J.vent || {}, EC = J.echelles || {}, HI = J.historique || {}, CY = J.cycle || {}, ER = J.eruptions || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('aurores', f) + v;
    // images : les cartes des dernières heures et la carte actuelle, rangées dans l'ordre du temps
    const P = id ? CA[id] : null, tC = P && P.obs ? Date.parse(P.obs) : J.maj ? Date.parse(J.maj) : null;
    const ims = P ? [...(P.anim || []).filter(Boolean).map(f => { const m = /(\d{4})(\d{2})(\d{2})(\d{2})/.exec(f); return m ? { f, t: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) } : null; }).filter(Boolean), { f: P.carte, t: tC, now: true }].filter(x => ok(x.t)).sort((a, b) => a.t - b.t) : [];
    const na = ims.length, iNow = Math.max(0, ims.findIndex(x => x.now)), ia = i < 0 || i >= na ? iNow : i, im = ims[ia] || { f: P && P.carte }, enAnim = !im.now;
    const lab = k => { const x = ims[k], q = hm(x.t); return k === na - 1 || k === iNow ? `${q.txt} · ${q.j3} ${q.d}` : q.txt; };
    const heureLab = na ? (() => { const q = hm(im.t); return `${q.txt}, ${q.j3} ${q.d}`; })() : '';
    const pc = e => ok(e.x) && ok(e.y) ? { ...e, x: e.x * 100, y: e.y * 100 } : null;
    const nomsL = noms && P ? (P.etiq || []).map(pc).filter(e => e && e.x > 2 && e.x < 98 && e.y > 2 && e.y < 98) : [];
    const un = J.une && J.une.note, aNote = un && un.carte === id && ok(un.x), nt = rep && aNote && !enAnim ? { x: un.x * 100, y: un.y * 100, txt: un.txt } : null;
    // chiffres clés
    const RG = (CS.regions || []).filter(Boolean), memes = RG.length && RG.every(r => r.chance_txt === RG[0].chance_txt);
    const chiffres = [RG.length && { l: 'Chance d’aurore en France cette nuit', v: MAJ(memes ? RG[0].chance_txt + (RG.length > 1 ? ' partout' : '') : RG.reduce((m, r) => (r.chance || 0) > (m.chance || 0) ? r : m).chance_txt + ' au mieux'), s: RG[0].kp_requis_txt && CS.kp_max_txt ? `Il faudrait un Kp de ${RG[0].kp_requis_txt} dans le Nord ; au plus fort cette nuit : ${CS.kp_max_txt}` : '' },
      K.actuel_txt && { l: 'Agitation magnétique en ce moment', v: `Kp ${K.actuel_txt}`, c: kpTxt(K.actuel), s: K.etat || '' },
      K.max24_txt && { l: 'Au plus fort ces dernières 24 h', v: `Kp ${K.max24_txt}`, c: kpTxt(K.max24) },
      K.prevu_max_txt && { l: 'Prévu au plus fort', v: `Kp ${K.prevu_max_txt}`, c: kpTxt(K.prevu_max), s: K.prevu_max_quand || '' },
      ok(V.vitesse) && { l: 'Vent solaire', v: `${Math.round(V.vitesse)}${NB}km/s`, s: [V.vitesse_txt, V.bz_txt && 'champ ' + V.bz_txt].filter(Boolean).join(' · ') },
      EC.G && EC.G.txt && { l: 'Tempête magnétique', v: MAJ(EC.G.txt), c: EC.G.niveau >= 3 ? '#C4322B' : EC.G.niveau >= 1 ? '#C98A12' : null, s: 'échelle de G1 (faible) à G5 (extrême)' },
      P && ok(P.p_max) && { l: 'Plus forte chance sur la carte', v: `${P.p_max}${NB}%`, s: `chance d’aurore au plus fort de l’ovale, ${id === 'nord' ? 'hémisphère Nord' : 'hémisphère Sud'}` }];
    const menu = html`<${Menu} mob=${mob} dateT="Heure" groupes=${[{ t: 'Hémisphère', items: ids.map(k => ({ lab: k === 'nord' ? 'Nord' : 'Sud', on: k === id, set: () => setH(k) })) },
      { t: 'Carte', fort: true, items: [{ lab: 'Ovale des aurores', on: !enAnim, set: () => setI(-1) }, ...(na > 1 ? [{ lab: 'Animation des dernières heures', on: enAnim, set: () => setAuto(a => a + 1) }] : [])] }]}
      date=${na ? html`<${StDate} lab=${heureLab} prev=${ia > 0 ? () => setI(ia - 1) : null} next=${ia < na - 1 ? () => setI(ia + 1) : null}/>` : null}/>`;
    const carte = P && html`<${StCarte} key=${id} src=${url(im.f)} srcHd=${P.carte_hd && !enAnim ? url(P.carte_hd) : null} ratio=${P.taille ? P.taille[1] / P.taille[0] : 1} mob=${mob} maxH=${740} titre=${`Hémisphère ${id === 'nord' ? 'Nord' : 'Sud'} : l’ovale des aurores`}
      alt=${`Ovale des aurores au-dessus de l’hémisphère ${id === 'nord' ? 'Nord' : 'Sud'}, ${heureLab}`} toggles=${[...((P.etiq || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), ...(aNote ? [{ lab: 'Repères du jour', on: rep, set: setRep }] : [])]}
      noms=${nomsL} points=${[]} note=${nt} leg=${html`<${Leg}/>`} anim=${na > 1 ? { n: na, i: ia, setI, lab, auto } : null}/>`;
    // Kp : observé (et estimé) puis prévu, sans doublon
    const vus = {}; [...(K.obs || []), ...(K.prev || [])].filter(x => x && x.t && ok(x.kp)).forEach(x => { if (!vus[x.t]) vus[x.t] = x; });
    const LK = Object.values(vus).sort((a, b) => a.t < b.t ? -1 : 1);
    const S = (V.serie || []).filter(x => x && x.t);
    const A = (HI.annees || []).filter(a => a && ok(a.tempete)), an = +J.date.slice(0, 4), m91 = A.filter(a => a.an >= 1991 && a.an <= 2020), moy = m91.length ? Math.round(m91.reduce((s, a) => s + a.tempete, 0) / m91.length) : null;
    const hiA = A.length ? Math.ceil(Math.max(...A.map(a => a.tempete)) * 1.04 / 50) * 50 : 50;
    const FO = (HI.fortes_annee || []).filter(x => x && x.date);
    const JO = (EC.jours || []).filter(Boolean), pct = x => ok(x) ? `${Math.round(x)}${NB}%` : '—';
    const rgA = HI.rang_a_date && HI.rang_a_date[0] ? HI.rang_a_date : null;
    const comp = [J.une && J.une.texte && ['Pourquoi si rarement des aurores en France ?', J.une.texte], K.explication && ['Qu’est-ce que l’indice Kp ?', K.explication],
      ['G', 'S', 'R'].every(k => EC[k] && EC[k].nom) && ['Tempête magnétique, de particules, coupure radio : quelle différence ?', ['G', 'S', 'R'].map(k => `${EC[k].nom} : ${EC[k].explication}.`).join(' ')],
      CY.phrase && ['Le cycle du Soleil', CY.phrase],
      ['D’où viennent les données ?', 'NOAA Space Weather Prediction Center pour le Kp, l’ovale, le vent solaire et les éruptions ; GFZ Potsdam pour l’historique depuis 1932. La chance d’aurore en France est une estimation d’Embellie.']].filter(Boolean);
    const q = J.maj_txt || '';
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Aurores et tempêtes solaires</h1><p class="st-mu">Météo de l’espace${q ? ` · données NOAA du ${q}` : ''}</p></div>
      <div class="st-top st-topb">${menu}${carte ? html`<div class="st-cbox">${carte}</div>` : html`<div class="st-cbox"><p class="oc-err">Pas de carte des aurores pour l’instant.</p></div>`}<aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${RG.length > 0 && html`<${StBloc} titre="Cette nuit en France" sous=${[CS.nuit, CS.meilleure_heure && 'meilleur moment : ' + CS.meilleure_heure].filter(Boolean).join(' · ')}>${CS.phrase && html`<p class="au-ph">${CS.phrase}</p>`}
        ${mob ? html`<${Fiches} items=${RG.map(r => ({ t: r.nom, d: MAJ(r.chance_txt || '—'), v: [r.kp_requis_txt && ['Kp nécessaire', r.kp_requis_txt], ok(r.nuages) && ['Nuages', `${Math.round(r.nuages)}${NB}%`], r.heure_claire && ['Plus dégagé', r.heure_claire]] }))}/>`
          : html`<${StTab} tetes=${['Région', 'Chance', 'Kp nécessaire', 'Nuages', 'Ciel', 'Ciel le plus dégagé']} lignes=${RG.map(r => [r.nom, html`<b>${r.chance_txt || '—'}</b>`, r.kp_requis_txt ? `Kp ${r.kp_requis_txt}` : '—', ok(r.nuages) ? `${Math.round(r.nuages)}${NB}%` : '—', r.ciel_txt || '—', r.heure_claire || '—'])}/>`}</${StBloc}>`}
      ${LK.length > 2 && html`<${StBloc} titre="Agitation magnétique, heure par heure" sous="Indice Kp toutes les 3 heures : les derniers jours observés, les prochains prévus par la NOAA"><${GrapheKp} L=${LK} mob=${mob}/></${StBloc}>`}
      <div class="st-2">${JO.length > 0 && html`<${StBloc} cls="au-l1" titre=${`Les ${JO.length} prochains jours`} sous="Prévisions de la NOAA (probabilités)">${mob ? html`<${Fiches} items=${JO.map(x => ({ t: MAJ(x.jour_txt || x.jour || '').replace(/ \S+$/, ''), v: [['Tempête', x.G_txt || '—'], ['Éruption moyenne', pct(x.eruption_moyenne)], ['Éruption forte', pct(x.eruption_forte)]] }))}/>` : html`<${StTab} tetes=${['Jour', 'Tempête magnétique', 'Éruption moyenne', 'Éruption forte', 'Tempête de particules']} lignes=${JO.map(x => [MAJ(x.jour_txt || x.jour || ''), x.G_txt || '—', pct(x.eruption_moyenne), pct(x.eruption_forte), pct(x.particules)])}/>`}</${StBloc}>`}
        ${ok(ER.n7) && html`<${StBloc} titre="Éruptions sur le Soleil" sous="Classes M et X, ces 7 derniers jours"><div class="au-er"><b>${ER.n7}</b><span> éruption${ER.n7 > 1 ? 's' : ''} moyenne${ER.n7 > 1 ? 's' : ''} ou forte${ER.n7 > 1 ? 's' : ''} en 7 jours</span>${ER.explication && html`<p>${ER.explication}</p>`}</div></${StBloc}>`}</div>
      ${S.length > 2 && html`<${StBloc} titre="Vent solaire, dernières 24 heures" sous=${V.phrase || ''}><div class="au-2">
        <div><b class="au-t">Vitesse (km/s)</b><span class="au-s">Plus le vent est rapide, plus il secoue le champ magnétique.</span><${Ligne} S=${S} cle="v" lo=${300} hi=${600} pas=${100} coul=${BLEU} fmt=${x => String(Math.round(x))} nom="Vitesse" u="km/s" mob=${mob}/></div>
        <div><b class="au-t">Orientation du champ magnétique, Bz (nT)</b><span class="au-s">Sous zéro (vers le sud), il « ouvre la porte » aux aurores.</span><${Ligne} S=${S} cle="bz" lo=${-6} hi=${6} pas=${3} coul="#7B3FA0" zero=${true} fmt=${x => x > 0 ? '+' + fr(x) : fr(x)} nom="Bz" u="nT" mob=${mob}/></div></div></${StBloc}>`}
      <div class="st-2">${A.length > 4 && html`<${StBloc} cls="au-l2" titre=${`Jours de tempête magnétique chaque année depuis ${A[0].an}`} sous=${[ok(HI.jours_tempete) && `${HI.annee || an} : ${HI.jours_tempete} jours à ce jour${ok(HI.jours_forte) ? `, dont ${HI.jours_forte} forts` : ''}`, rgA && html`${stOrd(rgA[0])} année sur ${rgA[1]} à cette date`, moy != null && `moyenne 1991-2020 : ${moy} jours par an`].filter(Boolean).reduce((a, x, k) => k ? html`${a} · ${x}` : x, '')}>
          <${StBarres} data=${A.map(a => [a.an, a.tempete])} mob=${mob} lo=${0} hi=${hiA} pas=${50} fmt=${(x, ax) => ax ? String(x) : `${x} jours`} coul=${a => a === an ? ORANGE : BLEU}/></${StBloc}>`}
        ${FO.length > 0 && html`<${StBloc} titre=${`Les fortes tempêtes de ${HI.annee || an}`} sous="G3 ou plus">${mob ? html`<${Fiches} items=${FO.map(x => ({ t: MAJ(dateCourte(x.date)), d: [x.kp_txt && `Kp ${x.kp_txt}`, ok(x.g) && `G${x.g}`].filter(Boolean).join(' · '), c: ok(x.kp) ? kpTxt(x.kp) : null }))}/>` : html`<${StTab} tetes=${['Date', 'Kp', 'Niveau']} lignes=${FO.map(x => [dateCourte(x.date), x.kp_txt ? `Kp ${x.kp_txt}` : '—', ok(x.g) ? `G${x.g}` : '—'])}/>`}</${StBloc}>`}</div>
      ${CY.mois && CY.taches && CY.mois.length > 12 && html`<${StBloc} titre="Le cycle du Soleil" sous=${`Nombre de taches solaires chaque mois depuis ${CY.mois[0].slice(0, 4)}, moyenne lissée${(CY.prevu || []).length ? ' et prévision NOAA (en pointillé)' : ''}`}><${Cycle} C=${CY} mob=${mob}/></${StBloc}>`}
      <${StComp} q=${comp}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
