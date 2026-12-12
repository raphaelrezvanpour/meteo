// page de suivi « Pollens » (#pollens), données de la branche pollens : d/pollens/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).pollens = E => {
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
  const LI = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const useW = xk.useW;
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], JS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  const ALL = { fort: '#E0703A', moyen: '#E8B84A', faible: '#9CC27A' }, ALLT = { fort: 'très allergisant', moyen: 'assez allergisant', faible: 'peu allergisant' };
  const OU = s => String(s || '').replace(/^surtout /, '').replace('au nord de la Loire et dans l’Est', 'Nord et Est').replace('dans la vallée du Rhône et le Centre', 'Rhône, Centre').replace(/^(dans le|autour de la) /, '').replace(/^Méditerranée$/, 'Méditerranée');
  const CSS = `.pl-lg{display:flex;gap:1px}.pl-lg span{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px}.pl-lg i{display:block;width:44px;height:8px}
.pl-cl{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#5B6680;margin-bottom:6px}.pl-cl span{display:flex;align-items:center;gap:6px}.pl-cl i{display:block;width:18px;height:9px;border-radius:3px}.pl-cl .pl-pic{width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #5B6680}
.pl-vide{font-size:11.5px;color:#FFC07A;max-width:240px}.pl-cal{width:100%;overflow:hidden}.pl-cal svg{display:block}.pl-ty{font-weight:400;color:#5B6680}.pl-moreb{margin-top:10px;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:7px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
@media (max-width:899px){.pl-lg{flex-wrap:wrap;gap:2px}.pl-lg span{font-size:12px}.pl-lg i{width:40px}.pl-tw .st-tab{min-width:640px}.pl-tw .st-tab th,.pl-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-pollens')) { const s = document.createElement('style'); s.id = 'css-pollens'; s.textContent = CSS; document.head.appendChild(s); } };
  // jour de l'année (0 = 1er janvier) pour une date « MM-JJ »
  const jda = (an, md) => { const [m, d] = String(md).split('-').map(Number); return (Date.UTC(an, m - 1, d) - Date.UTC(an, 0, 1)) / 864e5; };

  function Calendrier({ ps, date, mob }) {
    const [r, W0] = useW(), W = Math.max(300, W0 || 0), an = +date.slice(0, 4), nj = (an % 4 === 0 && an % 100) || an % 400 === 0 ? 366 : 365;
    const pl = mob ? 88 : W < 900 ? 150 : 210, pr = mob ? 6 : 10, pt = mob ? 26 : 22, rh = mob ? 30 : 29, pb = mob ? 30 : 26, H = pt + ps.length * rh + pb;
    const X = d => pl + (W - pl - pr) * d / nj, xt = X(jda(an, date.slice(5)));
    const [hv, ev] = xk.useLect(nj, X(0), X(nj - 1));
    const dans = (p, d) => { const d0 = jda(an, p.debut), d1 = jda(an, p.fin); return isFinite(d0) && isFinite(d1) && (d1 >= d0 ? d >= d0 && d <= d1 : d >= d0 || d <= d1); };
    const bulle = hv == null ? null : (() => { const dt = new Date(Date.UTC(an, 0, 1) + hv * 864e5), m = dt.getUTCMonth() + 1, en = ps.filter(p => dans(p, hv));
      return html`<${xk.Bulle} x=${X(hv)} W=${W} y0=${pt - 2} y1=${H - pb + 4} top=${pt + 2} lignes=${[[`${dt.getUTCDate() === 1 ? '1er' : dt.getUTCDate()} ${MOIS[m - 1]}`, { b: 1, t: 14 }],
        en.length ? [`${en.length} plante${en.length > 1 ? 's' : ''} en saison`, { c: '#5B6680', t: 12 }] : ['Aucune plante en saison', { c: '#5B6680', t: 12 }],
        ...en.map(p => [`${p.nom}${ok(p.pic) && +String(p.pic).split('-')[0] === m ? ' · pic' : ''}`, { b: 1, c: ALL[p.allerg] === ALL.moyen ? '#B5841A' : ALL[p.allerg] === ALL.faible ? '#5E8C3A' : ALL[p.allerg] || '#13224A', t: 13 }])]}/>`; })();
    return html`<div class=${'pl-cal xk-g' + (mob ? ' xk-bl' : '')} ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Calendrier des saisons de pollens, plante par plante" ...${ev}>
      ${MOIS.map((m, k) => { const x0 = X(jda(an, `${k + 1}-01`)), x1 = k < 11 ? X(jda(an, `${k + 2}-01`)) : W - pr; return html`${k % 2 === 0 && html`<rect x=${x0} y=${pt} width=${x1 - x0} height=${H - pt - pb} fill="#F7F5F1"/>`}<text x=${(x0 + x1) / 2} y=${pt - 9} text-anchor="middle" font-size=${mob ? 12 : 11} fill="#5B6680">${mob ? m[0].toUpperCase() : m}</text>`; })}
      ${ps.map((p, i) => { const y = pt + i * rh, d0 = jda(an, p.debut), d1 = jda(an, p.fin), pm = ok(p.pic) ? jda(an, `${p.pic}-15`) : null, c = ALL[p.allerg] || '#C9C2B4';
        return html`<text x=${mob ? 4 : 6} y=${y + rh / 2 + 4.5} font-size=${mob ? 13 : 13} font-weight="600" fill="#13224A">${p.nom}</text>${!mob && html`<text x=${W < 900 ? 78 : 92} y=${y + rh / 2 + 4} font-size="11.5" fill="#5B6680">${OU(p.ou)}</text>`}
          ${isFinite(d0) && isFinite(d1) && (d1 >= d0 ? html`<rect x=${X(d0)} y=${y + rh * .22} width=${Math.max(2, X(d1) - X(d0))} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"><title>${p.nom} : ${ALLT[p.allerg] || ''}</title></rect>`
            : html`<rect x=${X(d0)} y=${y + rh * .22} width=${X(nj) - X(d0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/><rect x=${X(0)} y=${y + rh * .22} width=${X(d1) - X(0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/>`)}
          ${pm != null && ((d1 >= d0 && pm >= d0 && pm <= d1) || (d1 < d0 && (pm >= d0 || pm <= d1))) && html`<circle cx=${X(pm)} cy=${y + rh / 2} r=${mob ? 3.6 : 3.2} fill="#fff"/>`}`; })}
      <line x1=${xt} x2=${xt} y1=${pt - 2} y2=${H - pb + 14} stroke="#13224A" stroke-width="1.6"/><text x=${xt - 5 < 120 ? xt + 5 : xt - 5} y=${H - 7} text-anchor=${xt - 5 < 120 ? 'start' : 'end'} font-size=${mob ? 12.5 : 11.5} font-weight="700" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">aujourd’hui</text>${bulle}</svg>`}</div>`;
  }

  return function Pollens() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [pk, setPk] = useState('toutes'), [anim, setAnim] = useState(false), [d, setD] = useState(0), [i, setI] = useState(0), [auto, setAuto] = useState(0);
    const [vil, setVil] = useState(false), [rep, setRep] = useState(false), [q, setQ] = useState(''), [tout, setTout] = useState(false);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Pollens · Embellie'; document.body.classList.add('ocean'); E.charge('pollens').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { setI(0); }, [pk, anim]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des pollens ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des pollens…</p></main>`;
    const PL = J.plantes || {}, ks = Object.keys(PL), VI = (J.villes || []).filter(v => v && v.plantes), NV = J.niveaux || [], CAL = J.calendrier || {}, T = J.toutes || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('pollens', f) + v;
    const niv = n => NV[n] || NV.find(x => x.n === n) || { nom: '—', c: '#E9E4D8' };
    const pill = n => ok(n) ? html`<span class="st-niv" style=${`background:${niv(n).c};color:${n >= 3 ? '#fff' : '#13224A'}`}>${niv(n).nom}</span>` : '—';
    const P = pk !== 'toutes' && PL[pk] ? PL[pk] : null, src0 = P || T, cartes = (src0.cartes || []).filter(c => c && c.f), nd = cartes.length, dd = Math.min(d, Math.max(0, nd - 1));
    // animation : toutes les 6 h pour « toutes les plantes », sinon les cartes des 4 jours
    const fr0 = P ? cartes.map(c => ({ f: c.f, lab: c.nom_jour })) : (T.anim || []).filter(a => a && a.f).map(a => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d)/.exec(a.t || ''); return { f: a.f, lab: m ? `${JS[new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).getUTCDay()]}. ${+m[4]}${NB}h` : '' }; });
    const enAnim = anim && fr0.length > 1, ia = Math.min(i, fr0.length - 1), carte = enAnim ? fr0[ia] : cartes[dd];
    const nomJ = c => c && c.nom_jour ? c.nom_jour : '';
    const nivV = vl => ok(vl.niv) ? vl.niv : Math.max(0, ...ks.map(k => (vl.plantes[k] || {}).niv).filter(ok));
    const nivVP = (vl, k, j) => { const x = vl.plantes[k] || {}; return j == null ? x.niv : (x.j || [])[j]; };
    // les repères : une ville par point, à son niveau du jour affiché
    const vNiv = vl => P ? nivVP(vl, pk, enAnim ? null : dd) : (enAnim || dd === 0 ? nivV(vl) : Math.max(0, ...ks.map(k => nivVP(vl, k, dd)).filter(ok)));
    const ptsL = rep ? VI.filter(vl => ok(vl.x) && ok(vl.y) && vNiv(vl) >= 1).map(vl => ({ x: vl.x * 100, y: vl.y * 100, nom: vl.nom, txt: niv(vNiv(vl)).nom, c: niv(vNiv(vl)).c })) : [];
    const n0 = (J.neuf || [])[0], vide = rep && !ptsL.length ? (n0 && n0.t ? `Aucun repère : ${n0.t.replace(/^./, x => x.toLowerCase())}` : 'Aucune ville avec des pollens') : null;
    const nomsL = vil ? VI.filter(vl => ok(vl.x) && ok(vl.y)).map(vl => ({ x: vl.x * 100, y: vl.y * 100, nom: vl.nom })) : [];
    const leg = NV.length ? html`<span class="st-lgt">Niveau de pollens${P ? ` · ${P.nom.toLowerCase()}` : ''}</span><span class="pl-lg">${NV.map(x => html`<span><i style=${`background:${x.c}`}></i>${x.nom}</span>`)}</span>${vide && html`<span class="pl-vide">${vide}</span>`}` : null;
    const ratio = J.cadre && J.cadre.taille ? J.cadre.taille[1] / J.cadre.taille[0] : .625;
    const menu = html`<${StMenu} mob=${mob} titre="Moment" groupes=${[{ t: 'Plante', items: [{ lab: 'Toutes les plantes', on: !P, set: () => setPk('toutes') }, ...ks.map(k => ({ lab: PL[k].nom, on: pk === k, set: () => setPk(k) }))] },
      { t: 'Carte', fort: true, items: [{ lab: 'Niveau du jour', on: !enAnim, set: () => setAnim(false) }, ...(fr0.length > 1 ? [{ lab: 'Animation 4 jours', on: enAnim, set: () => { setAnim(true); setAuto(a => a + 1); } }] : [])] }]}
      date=${html`<${StDate} lab=${enAnim ? fr0[ia].lab : nomJ(cartes[dd]) || '—'} prev=${enAnim ? (ia > 0 ? () => setI(ia - 1) : null) : dd > 0 ? () => setD(dd - 1) : null} next=${enAnim ? (ia < fr0.length - 1 ? () => setI(ia + 1) : null) : dd < nd - 1 ? () => setD(dd + 1) : null}/>`}/>`;
    const quand = enAnim ? fr0[ia].lab : nomJ(cartes[dd]);
    const carteH = carte ? html`<${xk.CarteM} key=${pk + (enAnim ? 'a' : 'j')} cx=${.655} glisse=${false} src=${url(carte.f)} srcHd=${!enAnim && dd === 0 && src0.carte_hd ? url(src0.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${620} titre=${`Pollens : ${P ? P.nom.toLowerCase() : 'toutes les plantes'}`}
      alt=${`Carte de France du niveau de pollens, ${P ? P.nom.toLowerCase() : 'toutes plantes'}, ${quand}`} toggles=${[{ lab: 'Villes', on: vil, set: setVil }, { lab: mob ? 'Repères' : 'Repères du jour', on: rep, set: setRep }]}
      noms=${nomsL} points=${ptsL} leg=${leg} anim=${enAnim ? { n: fr0.length, i: ia, setI, lab: k => fr0[k].lab, auto } : null}/>` : html`<p class="oc-err">Pas de carte pour l’instant.</p>`;
    // chiffres du jour, toutes plantes
    const mx = VI.length ? Math.max(0, ...VI.map(nivV)) : null, nEl = VI.filter(vl => nivV(vl) >= 3).length;
    const dom = ks.map(k => PL[k]).filter(p => ok(p.moyenne_villes)).sort((a, b) => b.moyenne_villes - a.moyenne_villes)[0];
    const ar = (CAL.arrivent || [])[0], arP = ar && (CAL.plantes || []).find(p => p.nom === ar.nom), A = J.annee || {};
    const depuis = A.depuis ? paris(Date.parse(A.depuis + 'T12:00:00Z')) : null;
    const chiffres = [{ l: 'Niveau le plus haut en France', v: ok(mx) ? niv(mx).nom.replace(/^./, x => x.toUpperCase()) : '—', c: mx >= 3 ? '#C4322B' : null, s: 'toutes plantes, aujourd’hui' },
      VI.length && { l: 'Villes en niveau élevé', v: `${nEl} sur ${VI.length}`, c: nEl ? '#C4322B' : null, s: 'élevé ou très élevé, aujourd’hui' },
      dom && { l: 'Plante dominante', v: dom.moyenne_villes > 0 ? dom.nom : 'Aucune', s: dom.moyenne_villes > 0 ? `${fr(dom.moyenne_villes)} ${dom.unite || 'grains/m³'} en moyenne` : 'saison au repos' },
      ar && { l: 'Prochaine plante attendue', v: ar.nom, c: '#E0703A', s: [ar.quand, arP && arP.ou].filter(Boolean).join(' · ') },
      ok(A.jours_eleve) && { l: 'Jours de niveau élevé', v: String(A.jours_eleve), s: depuis ? `depuis le début du suivi, le ${depuis.d === 1 ? '1er' : depuis.d} ${depuis.m}` : 'depuis le début du suivi' }];
    // calendrier
    const cps = (CAL.plantes || []).filter(p => p && p.nom && p.debut && p.fin), enS = (CAL.en_saison || []).map(x => x && (x.nom || x)).filter(Boolean);
    const bientot = (CAL.arrivent || []).filter(a => a && a.nom);
    const sousCal = html`Quand chaque plante pollinise en France · en ce moment : ${enS.length ? enS.join(', ') : 'saison au repos'}${bientot.length ? html`. Bientôt : ${bientot.map((a, k) => html`${k ? ' · ' : ''}<b>${a.nom}</b> ${a.quand || ''}`)}` : ''}`;
    // les 4 jours
    const jours = ((PL[ks[0]] || {}).cartes || []).map(c => nomJ(c));
    const prev = ks.map(k => { const p = PL[k]; return [mob ? p.nom : html`${p.nom} <span class="pl-ty">· ${p.type}</span>`, ...jours.map((_, j) => pill(VI.length ? Math.max(...VI.map(vl => nivVP(vl, k, j)).filter(ok), 0) : null)), ok(p.max) ? `${ent(p.max)}${NB}${p.unite || ''}` : '—', ok(p.villes_moyen_plus) ? `${p.villes_moyen_plus} sur ${VI.length}` : '—']; });
    const capJ = s => s.replace(/^./, x => x.toUpperCase());
    const prevF = ks.map((k, n) => { const p = PL[k], l = prev[n]; return { t: html`${p.nom} <span class="pl-ty">· ${p.type}</span>`, s: [ok(p.max) ? `max. ${ent(p.max)}${NB}${p.unite || ''}` : '', ok(p.villes_moyen_plus) ? `${p.villes_moyen_plus}/${VI.length} villes ≥ moyen` : ''].filter(Boolean).join(' · '), v: jours.map((j, m) => [capJ(j), l[1 + m]]) }; });
    // par ville
    const nq = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), vs = VI.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const vf = nq ? vs.filter(vl => vl.nom.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(nq)) : tout ? vs : vs.slice(0, 10);
    const hiver = mx === 0 && [12, 1, 11].includes(+J.date.slice(5, 7));
    const comp = [hiver && ['Pourquoi rien en ce moment ?', 'En hiver, les plantes ne fleurissent pas. Les premiers pollens arrivent en général mi-janvier avec le cyprès dans le Sud, puis le noisetier et l’aulne.'],
      ['Comment lire les niveaux ?', `${NV.map(x => x.nom).join(', ').replace(/^./, x => x.toUpperCase())} : des repères indicatifs selon le nombre de grains par mètre cube d’air, plante par plante. Les personnes allergiques réagissent souvent dès « moyen ».`],
      ['Pourquoi seulement six plantes sur la carte ?', `Le modèle européen ne prévoit que ${ks.map(k => PL[k].nom.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' et $1')}. Les autres plantes figurent seulement dans le calendrier.`],
      ['D’où viennent les données ?', 'Prévisions du service européen Copernicus (CAMS), via Open-Meteo. Pour les mesures de terrain, voir le Réseau national de surveillance aérobiologique (pollens.fr).']].filter(Boolean);
    const calc = J.maj ? paris(Date.parse(J.maj)) : null;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Pollens</h1><p class="st-mu">Prévisions de pollens dans l’air · modèle européen Copernicus CAMS via Open-Meteo${calc ? `, mis à jour ${calc.j} ${calc.d} ${calc.m} à ${calc.h}${NB}h` : ''} · toutes les 6${NB}h</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carteH}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${cps.length > 0 && html`<${StBloc} titre="L’année des pollens" sous=${sousCal}><div class="pl-cl">${Object.keys(ALL).map(k => html`<span><i style=${`background:${ALL[k]}`}></i>${ALLT[k]}</span>`)}<span><i class="pl-pic"></i>pic habituel</span></div><${Calendrier} ps=${cps} date=${J.date} mob=${mob}/></${StBloc}>`}
      ${ks.length > 0 && html`<${StBloc} titre="Les 4 prochains jours, plante par plante" sous=${`Niveau le plus haut parmi les ${VI.length} villes, chaque jour`}>${mob ? html`<${xk.Fiches} items=${prevF} grille=${Math.min(4, jours.length) || 1}/>` : html`<div class="pl-tw"><${StTab} tetes=${['Plante', ...jours.map(capJ), mob ? 'Max. auj.' : 'Maximum aujourd’hui', mob ? 'Villes ≥ moyen' : 'Villes en moyen ou plus']} al=${['l', ...jours.map(() => 'l'), 'r', 'r']} lignes=${prev}/></div>`}</${StBloc}>`}
      ${VI.length > 0 && html`<${StBloc} titre="Par ville" sous="Aujourd’hui, niveau de chaque plante" droite=${html`<label class="st-find">${LI('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 16)}<input type="search" placeholder="Ta ville" aria-label="Chercher une ville" value=${q} onInput=${e => setQ(e.target.value)}/></label>`}>
        ${mob && vf.length ? html`<${xk.Fiches} key=${nq} items=${(nq ? vf : vs).map(vl => { const ns = ks.map(k => nivVP(vl, k)), rien = !ns.some(x => x >= 1); return { t: vl.nom, d: rien ? pill(0) : null, s: rien ? 'Aucune plante au-dessus de « nul » aujourd’hui' : '', v: rien ? null : ks.map((k, m) => [PL[k].nom, pill(ns[m])]) }; })} grille=${3}/>` : vf.length ? html`<div class="pl-tw"><${StTab} tetes=${['Ville', ...ks.map(k => PL[k].nom)]} al=${['l', ...ks.map(() => 'l')]} lignes=${vf.map(vl => [vl.nom, ...ks.map(k => pill(nivVP(vl, k)))])}/></div>` : html`<p class="st-mu">Aucune des ${VI.length} villes suivies ne correspond.</p>`}
        ${!mob && !nq && VI.length > 10 && html`<button type="button" class="pl-moreb" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir les ${VI.length} villes`}</button>`}</${StBloc}>`}
      <${StComp} q=${comp}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
