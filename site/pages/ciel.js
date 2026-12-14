// Page Ciel de nuit (#ciel) : calculs Embellie pour Paris (skyfield/JPL, CelesTrak), nuages prévus par Météo-France (ceux de la carte et des villes), sur le modèle des pages de stats
(window.EMB_PAGES = window.EMB_PAGES || {}).ciel = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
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
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F';
  const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const PCOUL = { 'Mercure': '#B7AFA3', 'Vénus': '#F2C14E', 'Mars': '#E0663A', 'Jupiter': '#D9A066', 'Saturne': '#BFA36A', 'Uranus': '#8FC9C9', 'Neptune': '#6E8FD6' };
  // heures : les chaînes portent déjà l'heure de Paris (« 2026-12-11T18:49+01:00 »)
  const hh = s => s ? `${+s.slice(11, 13)}${NB}h${NB}${s.slice(14, 16)}` : '—';
  const jour = (s, an) => { if (!s) return '—'; const p = paris(Date.parse(s.length > 10 ? s : s + 'T12:00:00Z')); return `${p.j} ${p.d} ${p.m}${an ? ' ' + s.slice(0, 4) : ''}`; };
  const jc = s => `${+s.slice(8, 10)} ${MC[+s.slice(5, 7) - 1]}`;
  const pct = x => ok(x) ? `${Math.round(x * 100)}${NB}%` : '—';
  if (!document.getElementById('st-ciel')) { const s = document.createElement('style'); s.id = 'st-ciel';
    s.textContent = `.ci-leg{display:flex;flex-direction:column;gap:5px}.ci-leg span{display:flex;align-items:center;gap:7px}.ci-leg i{display:inline-block;border-radius:50%}.ci-leg i.ci-deg{width:60px;height:8px;border-radius:2px;background:linear-gradient(90deg,#0E1A33,#4A5F87,#C9D2E2)}
.st-legm .ci-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}.st-legm .ci-leg i.ci-et{background:#13224A!important}
.ci-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
.ci-lu{display:flex;flex-wrap:wrap;gap:10px 28px;margin-bottom:10px}.ci-lu span{font-size:12.5px;color:${MU}}.ci-lu b{display:block;font-size:22px;color:${INK};font-variant-numeric:tabular-nums}
.ci-nua{display:flex;gap:16px;align-items:flex-start}.ci-nua>.ci-nc{flex:0 0 46%;min-width:0}.ci-nua>.st-bloc{flex:1}.ci-nc .st-cw{border-radius:14px;overflow:hidden}
.ci-sky .st-leg{bottom:12%}
.ci-pw{contain:inline-size;min-width:0;width:100%}.ci-pano{position:relative;background:#0B1A33}.ci-ps{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain}.ci-ps::-webkit-scrollbar{display:none}.ci-pi{position:relative}.ci-pi img{display:block;width:100%;height:100%}
.ci-gl{position:absolute;left:50%;top:12px;transform:translateX(-50%);background:rgba(11,26,51,.72);color:#fff;font:600 12px Geist,system-ui,sans-serif;padding:4px 10px;border-radius:99px;pointer-events:none;white-space:nowrap}.sv-plc .ci-pano{border-radius:10px;overflow:hidden}
.st-2>.ci-l14{flex:1.4}.ci-mu{color:${MU}}.ci-pt{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:1px}
.st-legm .ci-leg i.ci-et{box-shadow:0 0 0 1px #8D9AB5}
@media(max-width:900px){.ci-nua{flex-direction:column;align-items:stretch}.ci-nua>.ci-nc{flex:none;width:100%}.ci-lu b{font-size:19px}}`;
    document.head.appendChild(s); }
  // menu : StMenu de app.js avec son titre « Nuit » (copie locale tant que app.js ne connaît pas « titre »)
  const Menu = /titre/.test(String(E.StMenu)) ? ({ dateT, ...p }) => html`<${E.StMenu} ...${p} titre=${dateT}/>` : ({ groupes, date, dateT, mob }) => mob
    ? html`<div class="st-mm">${groupes.map(g => html`<div class="st-mr" role="group" aria-label=${g.t}>${g.items.map(it => html`<button type="button" class=${'st-ch' + (g.fort ? ' st-chf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date}</div>`
    : html`<aside class="st-menu">${groupes.map(g => html`<div class="st-g" role="group" aria-label=${g.t}><p class="st-gt">${g.t}</p>${g.items.map(it => html`<button type="button" class=${'st-it' + (g.fort ? ' st-itf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-g"><p class="st-gt">${dateT}</p>${date}</div>`}</aside>`;
  const LegCiel = () => html`<div class="ci-leg"><span><i style="width:9px;height:9px;background:#F5D27A"></i>Planète</span><span><i class="ci-et" style="width:5px;height:5px;background:#fff"></i>Étoiles visibles à l’œil nu, reliées en constellations</span></div>`;
  const LegNua = () => html`<div class="ci-leg"><span><i class="ci-deg"></i>dégagé → couvert</span></div>`;
  // mobile : la carte du ciel (panorama est → ouest) en grand, à faire glisser, centrée sur le sud
  function Pano({ CC, src, alt, H, noms }) {
    const sc = useRef(null), ratio = CC.taille ? CC.taille[1] / CC.taille[0] : .475, Wi = Math.round(H / ratio);
    useEffect(() => { const s = sc.current; if (s) s.scrollLeft = Math.max(0, (Wi - s.clientWidth) / 2); }, [Wi]);
    return html`<div class="ci-ps" ref=${sc}><div class="ci-pi" style=${`width:${Wi}px;height:${H}px`}><img src=${src} alt=${alt} width=${Wi} height=${H}/>
      ${noms.map(e => html`<span class=${'st-nom' + (e.type ? ' st-' + e.type : '')} style=${`left:${e.x}%;top:${e.y}%`}>${e.nom}</span>`)}</div></div>`;
  }
  function CielMob({ CC, src, alt, titre, noms, setNoms, et }) {
    const [r, W] = kW(), [pl, setPl] = useState(false), H = Math.round(Math.min(560, Math.max(300, (W || 360) * .95)));
    return html`<div class="st-cw ci-pw" ref=${r}><div class="ci-pano"><${Pano} CC=${CC} src=${src} alt=${alt} H=${H} noms=${noms ? et : []}/>
      ${et.length > 0 && html`<div class="st-tl"><${E.StTog} lab="Noms" on=${noms} set=${setNoms}/></div>`}
      <span class="ci-gl" aria-hidden="true">‹ glisser ›</span>
      <button type="button" class="st-fs" onClick=${() => setPl(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/></svg>Plein écran</button></div>
      <div class="st-legm"><${LegCiel}/></div>
      ${pl && html`<${E.SvPlein} titre=${titre} close=${() => setPl(false)}><div class="ci-pano"><${Pano} CC=${CC} src=${src} alt=${alt} H=${Math.max(300, Math.round(innerHeight - 190))} noms=${noms ? et : []}/></div><div class="st-legm"><${LegCiel}/></div></${E.SvPlein}>`}</div>`;
  }
  // la nuit heure par heure : quand chaque astre est au-dessus de l'horizon ; sur mobile, le nom au-dessus de sa barre, la barre sur toute la largeur
  function Frise({ S, L, PL, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(300, W0 || 0), pl = mob ? 6 : 120, pr = mob ? 6 : 12, rh = mob ? 50 : 30, top = mob ? 42 : 34, rb = mob ? 24 : 7;
    const t0 = Math.floor(Date.parse(S.coucher) / 36e5) * 36e5, t1 = Math.ceil(Date.parse(S.lever) / 36e5) * 36e5 + 36e5, X = t => pl + (W - pl - pr) * (cl0((typeof t === 'string' ? Date.parse(t) : t) - t0, 0, t1 - t0)) / (t1 - t0);
    const rows = [...(L && L.lever && L.coucher ? [['Lune', L.lever, L.coucher, '#C9CED8', null]] : []), ...PL.map(p => [p.nom, p.debut, p.fin, PCOUL[p.nom] || '#9AA3B5', p.meilleur])];
    const H = top + rh * rows.length + 28, hs = []; for (let t = t0; t <= t1; t += 36e5) hs.push(t);
    const nn = S.nuit_noire && S.fin_nuit_noire, fs = mob ? 12 : 10.5;
    const eH = mob ? kSans(hs.filter(t => paris(t).h % 3 === 0).map(t => ({ x: X(t), t: `${paris(t).h}${NB}h`, anc: 'middle' })), fs, W, 10) : hs.map((t, k) => k % 1 === 0 ? { x: X(t), t: `${paris(t).h}${NB}h`, anc: 'middle' } : null).filter(Boolean);
    const nnT = nn && `nuit noire, de ${hh(S.nuit_noire)} à ${hh(S.fin_nuit_noire)}`, nnL = nn && (mob ? kSans([{ x: (X(S.nuit_noire) + X(S.fin_nuit_noire)) / 2, t: nnT, anc: 'middle' }], 12, W)[0] : { x: (X(S.nuit_noire) + X(S.fin_nuit_noire)) / 2, anc: 'middle' });
    // lecture : l'heure touchée et les astres levés à ce moment
    const hv = hx == null ? null : (x => Math.max(pl, Math.min(W - pr, x)))(hx);
    const tv = hv == null ? null : Math.round((t0 + (hv - pl) / (W - pl - pr) * (t1 - t0)) / 6e5) * 6e5, hT = t => { const p = paris(t), m = new Date(t).getUTCMinutes(); return `${p.h}${NB}h${NB}${String(m).padStart(2, '0')}`; };
    const up = tv == null ? [] : rows.filter(([, a, b]) => Date.parse(a) <= tv && tv <= Date.parse(b)).map(([n, , b, c]) => [n, `jusqu’à ${hh(b)}`, c]);
    const noire = tv != null && nn && Date.parse(S.nuit_noire) <= tv && tv <= Date.parse(S.fin_nuit_noire), xv = tv == null ? 0 : X(tv);
    return html`<div class="p1k-pl" ref=${r}><svg class="ci-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Quand la Lune et les planètes sont au-dessus de l’horizon cette nuit" ...${lec}>
      ${nn && html`<rect x=${X(S.nuit_noire)} y=${top - 8} width=${X(S.fin_nuit_noire) - X(S.nuit_noire)} height=${rh * rows.length + 8} fill=${INK} opacity=".08" rx="6"/>${nnL && html`<text x=${nnL.x} y=${top - (mob ? 16 : 14)} text-anchor=${nnL.anc} font-size=${mob ? 12.5 : 11.5} fill=${MU}>${nnT}</text>`}`}
      ${hs.map(t => html`<line x1=${X(t)} x2=${X(t)} y1=${top - 4} y2=${top + rh * rows.length} stroke="#EEEAE3"/>`)}
      ${(mob ? eH : hs.map((t, k) => k % 1 === 0 ? { x: X(t), t: `${paris(t).h}${NB}h`, anc: 'middle' } : null)).filter(Boolean).map(l => html`<text x=${l.x} y=${H - 8} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${rows.map(([n, a, b, c, m], i) => { const y = top + i * rh, xa = X(a), xb = X(b); return html`${mob ? html`<text x=${pl} y=${y + 15} font-size="13.5" font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="4">${n}</text><text x=${W - pr} y=${y + 15} text-anchor="end" font-size="12.5" fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="4">${hh(a)} → ${hh(b)}</text>` : html`<text x=${pl - 10} y=${y + 19} text-anchor="end" font-size="13" font-weight="600" fill=${INK}>${n}</text>`}${xb > xa && html`<rect x=${xa} y=${y + rb} width=${xb - xa} height=${mob ? 18 : 16} rx=${mob ? 9 : 8} fill=${c}><title>${n} : ${hh(a)} → ${hh(b)}</title></rect>`}${m && html`<circle cx=${X(m)} cy=${y + rb + (mob ? 9 : 8)} r=${mob ? 5.5 : 5} fill="#fff" stroke=${INK} stroke-width="1.5"/>`}`; })}
      ${[S.coucher, S.lever].map(k => html`<line x1=${X(k)} x2=${X(k)} y1=${top - 4} y2=${top + rh * rows.length} stroke=${ORANGE} stroke-width="1.5" stroke-dasharray="3 3"/>`)}
      ${tv != null && html`<line x1=${xv} x2=${xv} y1=${top - 8} y2=${top + rh * rows.length} stroke=${INK} stroke-opacity=".55" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(xv, W, top, `${hT(tv)}${noire ? ' · nuit noire' : ''}`, up.length ? up : [['Ni Lune ni planète', '']], mob)}`}
    </svg></div>`;
  }
  const cl0 = (v, a, b) => Math.max(a, Math.min(b, v));
  const COMP = b => [['« Éclat » et magnitude, c’est-à-dire ?', `Plus le nombre est petit, plus l’astre est brillant${b ? ` : ${b.nom} (${fr(b.mag.toFixed(1))}) éblouit cette nuit` : ''} ; les étoiles les plus faibles qu’on voit en ville tournent autour de 3.`],
    ['Qu’est-ce que la nuit noire ?', 'Le moment où le Soleil est assez bas sous l’horizon (18°) pour que le ciel ne garde plus aucune lueur : c’est là qu’on voit le plus d’étoiles.'],
    ['Comment voir la Station spatiale ?', 'Pas besoin d’instrument : elle passe comme une étoile très brillante qui avance sans clignoter, en quelques minutes, juste après le coucher ou avant le lever du Soleil.'],
    ['D’où viennent les données ?', 'Calculs d’Embellie pour Paris (positions JPL, catalogue Hipparcos), orbite de la Station spatiale de CelesTrak, nuages prévus par Météo-France (modèle AROME) : les mêmes que sur la carte et dans les prévisions des villes.']];
  return function Ciel() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [vue, setVue] = useState('ciel'), [noms, setNoms] = useState(false), [noms2, setNoms2] = useState(false);
    useEffect(() => { const t0 = document.title; document.title = 'Ciel de nuit · Embellie'; document.body.classList.add('ocean'); E.charge('ciel').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données du ciel ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement du ciel…</p></main>`;
    const S = J.soleil || {}, L = J.lune || {}, PA = (J.planetes || []).filter(Boolean), PL = PA.filter(p => p.visible && p.debut && p.fin), ville = J.ville_ref || 'Paris';
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('ciel', f) + v;
    const CC = J.carte_ciel && J.carte_ciel.fichier ? J.carte_ciel : null, CN = J.carte_nuages && J.carte_nuages.fichier ? J.carte_nuages : null;
    const vu = vue === 'nuages' && CN ? 'nuages' : CC ? 'ciel' : CN ? 'nuages' : null;
    const d1 = J.date, p1 = paris(Date.parse(d1 + 'T12:00:00Z')), p2 = paris(Date.parse(d1 + 'T12:00:00Z') + 864e5);
    const nuitTxt = `nuit du ${p1.j} ${p1.d} au ${p2.j} ${p2.d} ${p2.m} ${d1.slice(0, 4)}`;
    const hC = CC && CC.heure ? +CC.heure.slice(11, 13) : null, dirC = CC && CC.azimut ? (Math.abs((CC.azimut[0] + CC.azimut[1]) / 2 - 180) < 1 ? 'vers le sud' : '') : 'vers le sud';
    const vueCiel = `Ciel ${dirC}${hC != null ? ` à ${hC}${NB}h` : ''}`.replace('  ', ' ');
    const pc = e => ok(e.x) && ok(e.y) ? { ...e, x: e.x * 100, y: e.y * 100 } : null;
    const nomsNua = (on) => on && CN ? (CN.etiquettes || []).map(pc).filter(Boolean).map(e => ({ ...e, nom: e.nom + (ok(e.nuages) ? ` ${e.nuages}${NB}%` : ''), type: 'ville' })) : [];
    const carte = vu === 'ciel' && mob ? html`<${CielMob} key="cielm" CC=${CC} src=${url(CC.fichier)} titre=${`${vueCiel}, vu de ${ville}`} alt=${`Le ciel ${dirC}${hC != null ? ` à ${hC} h` : ''}, vu de ${ville}, ${jour(J.date)}`} noms=${noms} setNoms=${setNoms} et=${(CC.etiquettes || []).map(pc).filter(Boolean)}/>`
      : vu === 'ciel' ? html`<${StCarte} key="ciel" src=${url(CC.fichier)} ratio=${CC.taille ? CC.taille[1] / CC.taille[0] : .475} mob=${mob} maxH=${560} titre=${`${vueCiel}, vu de ${ville}`}
        alt=${`Le ciel ${dirC}${hC != null ? ` à ${hC} h` : ''}, vu de ${ville}, ${jour(J.date)}`} toggles=${(CC.etiquettes || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []}
        noms=${noms ? (CC.etiquettes || []).map(pc).filter(Boolean) : []} leg=${html`<${LegCiel}/>`}/>`
      : vu === 'nuages' ? html`<${StCarte} key="nua" src=${url(CN.fichier)} ratio=${CN.taille ? CN.taille[1] / CN.taille[0] : 1} mob=${mob} maxH=${640} titre="Les nuages de la nuit"
        alt="Carte des nuages prévus cette nuit sur la France" toggles=${(CN.etiquettes || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []} noms=${nomsNua(noms)} leg=${html`<${LegNua}/>`}/>` : null;
    const menu = html`<${Menu} mob=${mob} dateT="Nuit" groupes=${[{ t: 'Vue', fort: true, items: [...(CC ? [{ lab: vueCiel, on: vu === 'ciel', set: () => setVue('ciel') }] : []), ...(CN ? [{ lab: 'Nuages de la nuit', on: vu === 'nuages', set: () => setVue('nuages') }] : [])] },
      { t: 'Calculs pour', items: [{ lab: ville, on: true, set: () => {} }] }]} date=${html`<${StDate} lab="cette nuit" prev=${null} next=${null}/>`}/>`;
    const V = (J.villes || []).filter(x => x && ok(x.nuages)).slice().sort((a, b) => a.nuages - b.nuages), ES = (J.essaims || []).filter(Boolean), e0 = ES[0];
    const chiffres = [ok(L.illum) && { l: 'Lune', v: pct(L.illum), s: [L.phase && L.phase.toLowerCase(), L.coucher && `couchée à ${hh(L.coucher)}`].filter(Boolean).join(' · ') },
      S.nuit_noire && S.fin_nuit_noire && { l: 'Nuit noire', v: `${hh(S.nuit_noire)} → ${hh(S.fin_nuit_noire)}`, s: S.coucher ? `coucher du Soleil à ${hh(S.coucher)}` : '' },
      { l: 'Planètes visibles', v: String(PL.length), s: PL.map(p => p.nom).join(', ') },
      e0 && { l: 'Étoiles filantes', v: e0.nom, s: `pic ${jour(e0.pic)}${ok(e0.thz) ? `, jusqu’à ${e0.thz} par heure` : ''}` },
      V.length && { l: 'Ciel le plus dégagé', v: V[0].nom, s: `${V[0].nuages}${NB}% de nuages` }];
    const plan = PA.map(p => !p.visible ? [p.nom, html`<span class="ci-mu">pas visible cette nuit</span>`, '', '', '', '', ''] : [p.nom, p.quand || '—', `${hh(p.debut)} → ${hh(p.fin)}`, hh(p.meilleur), ok(p.haut) ? `${p.haut}°` : '—', p.dir || '—', p.constellation || '—']);
    const LP = (L.prochaines || []).filter(x => x && x.h);
    const EC = (J.eclipses || []).filter(x => x && x.h), IS = ((J.iss || {}).passages || []).filter(x => x && x.debut);
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Ciel de nuit</h1><p class="st-mu">Calculs pour ${ville} · ${nuitTxt}</p></div>
      <div class="st-top st-topo">${menu}<div class="st-main">${carte && html`<div class=${'st-cbox' + (vu === 'ciel' ? ' ci-sky' : '')}>${carte}</div>`}<${StChiffres} items=${chiffres}/></div></div>
      ${S.coucher && S.lever && html`<${StBloc} titre="La nuit heure par heure" sous=${`Quand chaque astre est au-dessus de l’horizon à ${ville} · le point blanc marque le meilleur moment pour l’observer`}><${Frise} S=${S} L=${L} PL=${PL} mob=${mob}/></${StBloc}>`}
      ${PA.length > 0 && html`<${StBloc} titre="Les planètes" sous="Hauteur au-dessus de l’horizon au meilleur moment (90° = juste au-dessus de la tête)">${mob ? html`<${Fiches} items=${PA.map(p => !p.visible ? { t: p.nom, v: [['', html`<span class="ci-mu">pas visible cette nuit</span>`]] } : { t: html`<i class="ci-pt" style=${`background:${PCOUL[p.nom] || '#9AA3B5'}`}></i>${p.nom}`, d: p.quand ? MAJ(p.quand) : '', dl: 1, v: [['Visible', `${hh(p.debut)} → ${hh(p.fin)}`], ['Au mieux', `${hh(p.meilleur)}${ok(p.haut) ? `, ${p.haut}°` : ''}${p.dir ? ' ' + p.dir : ''}`]] })}/>` : html`<${StTab} tetes=${['Planète', 'Quand', 'Visible', 'Au mieux', 'Hauteur', 'Direction', 'Constellation']} lignes=${plan}/>`}</${StBloc}>`}
      <div class="st-2">${ok(L.illum) && html`<${StBloc} titre="La Lune" sous=${L.phase || ''}><div class="ci-lu"><div><span>Éclairée ce soir</span><b>${pct(L.illum)}</b></div>${L.lever && L.coucher && html`<div><span>Lever → coucher</span><b>${hh(L.lever)} → ${hh(L.coucher)}</b></div>`}${ok(L.distance_km) && html`<div><span>Distance</span><b>${String(Math.round(L.distance_km)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)}${NB}km</b></div>`}</div>
          ${LP.length > 0 && (mob ? html`<${Fiches} items=${LP.map(x => ({ t: x.nom, v: [['', `${MAJ(jour(x.h))} à ${hh(x.h)}`]] }))}/>` : html`<${StTab} tetes=${['Prochaine phase', 'Jour', 'Heure']} lignes=${LP.map(x => [x.nom, MAJ(jour(x.h)), hh(x.h)])}/>`)}</${StBloc}>`}
        ${ES.length > 0 && html`<${StBloc} cls="ci-l14" titre="Pluies d’étoiles filantes à venir" sous="Nombre par heure dans un ciel parfait, loin des lumières : en ville, bien moins">${mob ? html`<${Fiches} items=${ES.map(e => ({ t: e.nom, d: `pic ${jc(e.pic)}`, v: [ok(e.thz) && ['Par heure', String(e.thz)], ['Lune au pic', pct(e.lune_pic)], e.debut && e.fin && ['Période', `${jc(e.debut)} → ${jc(e.fin)}`]] }))}/>` : html`<${StTab} tetes=${['Essaim', 'Période', 'Pic', 'Par heure (au mieux)', 'Lune au pic', 'Conditions']} al=${['l', 'l', 'l', 'r', 'r', 'l']}
          lignes=${ES.map(e => [e.nom, e.debut && e.fin ? `${jc(e.debut)} → ${jc(e.fin)}` : '—', jour(e.pic), ok(e.thz) ? String(e.thz) : '—', pct(e.lune_pic), e.conseil || '—'])}/>`}</${StBloc}>`}</div>
      <div class="st-2">${IS.length > 0 && html`<${StBloc} titre="Passages visibles de la Station spatiale" sous="Un point brillant qui traverse le ciel sans clignoter">${mob ? html`<${Fiches} items=${IS.map(x => ({ t: MAJ(jour(x.debut)).replace(/ \S+$/, ''), d: hh(x.debut), v: [ok(x.duree_min) && ['Durée', `${x.duree_min}${NB}min`], ok(x.haut) && ['Hauteur', `${x.haut}°`], x.de && x.vers && ['', `${x.de} → ${x.vers}`]] }))}/>` : html`<${StTab} tetes=${['Jour', 'Début', 'Durée', 'Hauteur', 'Trajet']} lignes=${IS.map(x => [MAJ(jour(x.debut)), hh(x.debut), ok(x.duree_min) ? `${x.duree_min}${NB}min` : '—', ok(x.haut) ? `${x.haut}°` : '—', x.de && x.vers ? `${x.de} → ${x.vers}` : '—'])}/>`}</${StBloc}>`}
        ${EC.length > 0 && html`<${StBloc} titre="Éclipses à venir" sous="Les prochaines, vues de France">${mob ? html`<${Fiches} items=${EC.map(e => ({ t: e.type, v: [['', MAJ(jour(e.h, true))], ['Visible en France', e.visible_france ? 'oui' : 'non'], e.corps === 'soleil' && ok(e.obscuration) && [`Soleil caché à ${ville}`, pct(e.obscuration)]] }))}/>` : html`<${StTab} tetes=${['Éclipse', 'Date', 'Visible en France', `Soleil caché à ${ville}`]} al=${['l', 'l', 'r', 'r']} lignes=${EC.map(e => [e.type, jour(e.h, true), e.visible_france ? 'oui' : 'non', e.corps === 'soleil' && ok(e.obscuration) ? pct(e.obscuration) : '—'])}/>`}</${StBloc}>`}</div>
      ${V.length > 0 && html`<div class="ci-nua">${CN && html`<div class="ci-nc"><${StCarte} key="nua2" src=${url(CN.fichier)} ratio=${CN.taille ? CN.taille[1] / CN.taille[0] : 1} mob=${mob} maxH=${9e9} titre="Les nuages de la nuit" alt="Carte des nuages prévus cette nuit sur la France" toggles=${(CN.etiquettes || []).length ? [{ lab: 'Noms', on: noms2, set: setNoms2 }] : []} noms=${nomsNua(noms2)} leg=${html`<${LegNua}/>`}/></div>`}
        <${StBloc} titre="Où le ciel sera dégagé cette nuit" sous=${J.texte || ''}>${mob ? html`<${Fiches} items=${V.map(x => ({ t: x.nom, d: `${x.nuages}${NB}% de nuages`, v: [['Ciel', x.verdict || '—'], x.meilleure_heure && ['Meilleure heure', hh(x.meilleure_heure)]] }))}/>` : html`<${StTab} tetes=${['Ville', 'Nuages', 'Ciel', 'Meilleure heure']} lignes=${V.slice(0, 8).map(x => [x.nom, `${x.nuages}${NB}%`, x.verdict || '—', hh(x.meilleure_heure)])}/>`}</${StBloc}></div>`}
      ${V.length === 0 && html`<${StBloc} titre="Où le ciel sera dégagé cette nuit"><p class="ci-mu">La prévision des nuages de Météo-France n’est pas disponible pour le moment : elle reviendra à la prochaine mise à jour.</p></${StBloc}>`}
      <${StComp} q=${COMP(PL.filter(p => ok(p.mag)).sort((a, b) => a.mag - b.mag)[0])}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
