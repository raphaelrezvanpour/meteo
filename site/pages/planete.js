// page « Température de la planète » (#planete) : données de la branche planete (d/planete/jour.json)
(window.EMB_PAGES = window.EMB_PAGES || {}).planete = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, SvAnnee, stOrd } = E;
  const ok = v => v != null && isFinite(v);
  const ROUGE = '#C4322B', BLEU = '#2563C9', SV_26 = '#E0700F';
  const OC_STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
  const pal = (P, v) => { v = Math.max(P[0][0], Math.min(P[P.length - 1][0], v)); let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const [a, ca] = P[i], [b, cb] = P[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const grad = (P, lo, hi) => `linear-gradient(90deg,${P.map(([v, c]) => `${c} ${Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)).toFixed(1)}%`).join(',')})`;
  const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + fr(Math.abs(v).toFixed(d));
  const deg = (v, d = 2) => `${sg(v, d)}${NB}°C`;
  const jm = iso => { const p = paris(Date.parse(iso.slice(0, 10) + 'T12:00:00Z')); return `${p.d}${p.d === 1 ? 'er' : ''} ${p.m}`; };
  const jc = iso => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][+m[2] - 1]}` : ''; };
  const useW = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  if (!document.getElementById('pg-planete-css')) { const s = document.createElement('style'); s.id = 'pg-planete-css'; s.textContent = `
.pl-col{width:200px;flex:none;display:flex;flex-direction:column;gap:14px}.pl-col .st-menu{width:auto}
.pl-note{margin:0 4px;font-size:12.5px;line-height:1.45;color:#5B6680}
.pl-bw{position:relative}.pl-15{position:absolute;left:34px;right:16px;height:0;border-top:1.5px dashed #C4322B;pointer-events:none}
.pl-15 span{position:absolute;left:4px;top:-17px;font-size:11px;font-weight:700;color:#C4322B;background:rgba(255,255,255,.85);padding:0 3px}
.pl-co svg{display:block;max-width:100%}
.pl-top .st-main{gap:14px}
@media (max-width:899px){.pl-col{width:100%}.pl-note{margin:0}}`; document.head.append(s); }

  // le CO₂ mois par mois : une courbe simple, le dernier mois marqué
  function Co2({ dates, ppm, mob }) {
    const [r, W0] = useW(), [hv, setHv] = useState(null), W = Math.max(260, W0 || 0), H = 190, L = 34, R = mob ? 34 : 44, T = 10, B = 22;
    const pts = dates.map((d, k) => [d, ppm[k]]).filter(p => ok(p[1])), n = pts.length; if (n < 2) return null;
    const v = pts.map(p => p[1]), lo = Math.floor(Math.min(...v) / 4) * 4, hi = Math.ceil(Math.max(...v) / 4) * 4;
    const X = k => L + k / (n - 1) * (W - L - R), Y = u => T + (hi - u) / ((hi - lo) || 1) * (H - T - B), gr = []; for (let u = lo; u <= hi; u += 4) gr.push(u);
    const d = 'M' + pts.map((p, k) => `${X(k).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' L'), der = pts[n - 1], mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    const sur = e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; setHv(Math.max(0, Math.min(n - 1, Math.round((x - L) / (W - L - R) * (n - 1))))); };
    const lab = k => { const [a, m] = pts[k][0].split('-'); return `${mois[+m - 1]} ${a}`; };
    return html`<div class="pl-co" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`CO₂ mois par mois, de ${lab(0)} à ${lab(n - 1)}`} onPointerMove=${sur} onPointerLeave=${() => setHv(null)}>
      ${gr.map(u => html`<line x1=${L} x2=${W - R} y1=${Y(u)} y2=${Y(u)} stroke="#EEEAE3"/><text x=${L - 5} y=${Y(u) + 4} text-anchor="end" font-size="10.5" fill="#5D6578">${u}</text>`)}
      ${pts.map((p, k) => p[0].endsWith('-01') ? html`<text x=${X(k)} y=${H - 6} text-anchor="middle" font-size="10.5" fill="#5D6578">${p[0].slice(0, 4)}</text>` : null)}
      <path d=${d} fill="none" stroke=${SV_26} stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx=${X(n - 1)} cy=${Y(der[1])} r="4.5" fill=${SV_26} stroke="#fff" stroke-width="1.5"/><text x=${X(n - 1) + 7} y=${Y(der[1]) + 4} font-size="11.5" font-weight="700" fill="#13224A">${mois[+der[0].slice(5) - 1]}</text>
      ${hv != null && html`<line x1=${X(hv)} x2=${X(hv)} y1=${T} y2=${H - B} stroke="#13224A" stroke-opacity=".3" stroke-dasharray="2 3"/><circle cx=${X(hv)} cy=${Y(pts[hv][1])} r="3.5" fill=${SV_26} stroke="#fff" stroke-width="1.5"/>
        <g transform=${`translate(${Math.min(X(hv) + 8, W - 130)} ${T})`}><rect width="122" height="40" rx="8" fill="#fff" stroke="#E6E2DA"/><text x="10" y="17" font-size="12" font-weight="700" fill="#13224A">${lab(hv)}</text><text x="10" y="32" font-size="12" fill="#13224A">${fr(pts[hv][1].toFixed(2))} ppm</text></g>`}
    </svg></div>`;
  }

  return function Planete() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(-1), [auto, setAuto] = useState(0), [comp, setComp] = useState(null);
    const ref = useRef(null);
    useEffect(() => { const t0 = document.title; document.title = 'Température de la planète · Embellie'; document.body.classList.add('ocean'); E.charge('planete').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les températures de la planète ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement de la planète…</p></main>`;
    const M = J.monde || {}, A = J.annee || {}, C = J.carte || {}, CO = J.co2 || {}, Fr = J.france || {}, an = +(J.date || '2026').slice(0, 4);
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('planete', f) + v;
    // carte : les jours de l'animation, le dernier par défaut (image du jour en HD au plein écran)
    const anims = (C.anim || []).filter(Boolean), na = anims.length, ia = i < 0 || i >= na ? na - 1 : i, src = na > 1 ? anims[ia] : C.fichier;
    const dates = C.anim_dates || [], dLab = k => jc(dates[k] || '') || E.bqDate(anims[k]), dateLab = na ? `${dLab(ia)} ${an}` : `${jc(C.date || '')} ${an}`;
    const ratio = C.taille ? C.taille[1] / C.taille[0] : .5, P = C.echelle && C.echelle.length > 1 ? C.echelle : null;
    const nomsL = noms ? (C.etiq || []).filter(e => ok(e.x) && ok(e.y)).map(e => ({ nom: e.nom, x: e.x * 100, y: e.y * 100 })) : [];
    const ptsL = rep ? (C.points || []).filter(e => ok(e.x) && ok(e.y)).map(e => ({ nom: MAJ(e.nom), x: e.x * 100, y: e.y * 100, txt: ok(e.a) ? `${sg(e.a)}${NB}°C` : '', c: P && ok(e.a) ? pal(P, e.a) : '#fff' })) : [];
    const u = J.une, nt = rep && u && u.note && ok(u.x) && ok(u.y) && ia === na - 1 ? { x: u.x * 100, y: u.y * 100, txt: u.note } : null;
    const leg = P ? html`<span class="st-lgt">Par rapport à d’habitude</span><span class="st-lgb" style=${`background:${grad(P, P[0][0], P[P.length - 1][0])}`}></span><span class="st-lgs"><span>${sg(P[0][0], 0)}${NB}°C</span><span>${sg(P[P.length - 1][0], 0)}${NB}°C</span></span>` : null;
    const voir = () => ref.current && ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Carte', fort: true, items: [{ lab: 'Écart à d’habitude', on: ia === na - 1, set: () => setI(-1) }, ...(na > 1 ? [{ lab: 'Animation', on: ia < na - 1, set: () => setAuto(a => a + 1) }] : [])] },
      { t: 'Courbes', items: [{ lab: 'Monde', on: true, set: voir }] }]}
      date=${html`<${StDate} lab=${dateLab} prev=${na > 1 && ia > 0 ? () => setI(ia - 1) : null} next=${na > 1 && ia < na - 1 ? () => setI(ia + 1) : null}/>`}/>`;
    const note = 'La carte (modèle GFS) a un jour de décalage, les chiffres mondiaux (ERA5) deux jours.';
    const carte = html`<${StCarte} src=${url(src)} srcHd=${C.hd && ia === na - 1 ? url(C.hd) : null} ratio=${ratio} mob=${mob} maxH=${560} titre="La température par rapport à d’habitude"
      alt=${`Carte du monde de la température de l’air par rapport à d’habitude, ${dateLab}`} toggles=${[...((C.etiq || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), { lab: 'Repères du jour', on: rep, set: setRep }]}
      noms=${nomsL} points=${ptsL} note=${nt} leg=${leg} anim=${na > 1 ? { n: na, i: ia, setI, lab: dLab, auto } : null}/>`;
    // chiffres du jour (ERA5)
    const jd = M.date ? jm(M.date) : '', rg = M.rang && M.rang[0] && M.rang[1] ? M.rang : null, rd = M.record_date;
    const k1 = [ok(M.t) && { l: 'Température mondiale', v: `${fr((+M.t).toFixed(2))}${NB}°C`, s: `le ${jd}${M.statut ? ` (${M.statut})` : ''}` },
      ok(M.a) && { l: 'Par rapport à d’habitude', v: deg(M.a), c: M.a > 0 ? ROUGE : BLEU, s: 'moyenne 1991-2020' },
      ok(M.a_pi) && { l: 'Par rapport au préindustriel', v: deg(M.a_pi), c: M.a_pi > 0 ? ROUGE : BLEU, s: '1850-1900' },
      rg && { l: `Rang pour un ${jd}`, v: html`${stOrd(rg[0])} plus chaude`, c: rg[0] <= 3 ? ROUGE : null, s: `sur ${rg[1]} ans, depuis ${an - rg[1] + 1}` },
      rd && ok(rd.t) && { l: rg && rg[0] === 1 ? 'Ancien record pour la date' : 'Record pour la date', v: `${fr((+rd.t).toFixed(2))}${NB}°C`, s: `en ${rd.an}` }];
    // l'année
    const c = J.courbe, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [], rec = A.record && A.record.an;
    const c2 = c && c.clim && c.y ? { clim: c.clim, y: c.y, ans: c.ans, pas: c.pas } : null; // rec_an est une liste (année par jour) : la courbe record n'est pas tracée
    const cmp = comp || [rec, an - 3, an - 1].filter((y, k, t) => y && ys.includes(y) && t.indexOf(y) === k);
    const k2 = [ok(A.a_pi) && { l: `${A.an || an} depuis le 1er janvier`, v: deg(A.a_pi), c: ROUGE, s: html`vs préindustriel${A.rang && A.rang[0] ? html` · ${stOrd(A.rang[0])} sur ${A.rang[1]} ans` : ''}` },
      A.record && ok(A.record.a_pi) && { l: 'Année record', v: deg(A.record.a_pi), s: `en ${A.record.an}` },
      ok(A.jours_records) && { l: `Jours records en ${A.an || an}`, v: String(A.jours_records), c: A.jours_records ? ROUGE : null, s: 'les plus chauds jamais mesurés pour leur date' },
      ok(A.jours_15) && { l: `Jours au-dessus de +1,5${NB}°C`, v: String(A.jours_15), c: A.jours_15 ? ROUGE : null, s: ok(A.serie_15) && A.serie_15 > 0 ? `dont ${A.serie_15} de suite en ce moment` : '' },
      CO.jour && ok(CO.jour.ppm) && { l: 'CO₂ dans l’air', v: `${fr((+CO.jour.ppm).toFixed(1))}${NB}ppm`, s: `le ${jm(CO.jour.date)}${ok(CO.preindustriel) ? ` · préindustriel ${CO.preindustriel} ppm` : ''}` }];
    // chaque année : écart au préindustriel ; la dernière (partielle) en orange, la plus chaude des années complètes en rouge
    const R = J.ruban || {}, rb = R.ans && R.a_pi ? R.ans.map((y, k) => [y, R.a_pi[k]]).filter(x => ok(x[1])) : [];
    const part = R.dernier_partiel && rb.length ? rb[rb.length - 1][0] : null, plein = rb.filter(x => x[0] !== part), recR = plein.length ? plein.reduce((m, x) => x[1] > m[1] ? x : m)[0] : null;
    const hiB = rb.length ? Math.max(1.8, Math.ceil(Math.max(...rb.map(x => x[1])) / .3) * .3 + .001) : 1.8, loB = rb.length ? Math.min(0, Math.floor(Math.min(...rb.map(x => x[1])) / .3) * .3) : 0, HB = 200;
    const y15 = 10 + (hiB - 1.5) / (hiB - loB) * (HB - 32);
    const co = CO.mensuel || {};
    const pts = (C.points || []).filter(e => ok(e.a)).slice().sort((a, b) => b.a - a.a).map(e => [MAJ(e.nom), html`<b style=${`color:${e.a > 0 ? ROUGE : BLEU}`}>${sg(e.a)}${NB}°C</b>`]);
    if (ok(Fr.a)) pts.push([`La France${Fr.approche ? ' (approché)' : ''}`, html`<b style=${`color:${Fr.a > 0 ? ROUGE : BLEU}`}>${sg(Fr.a)}${NB}°C</b>`]);
    const q = [['Pourquoi deux références ?', '« D’habitude » compare à 1991-2020, pour suivre la météo du jour. Le préindustriel (1850-1900) sert à mesurer le réchauffement depuis le début de l’ère industrielle.'],
      ...(J.seuil_15 && J.seuil_15.txt ? [[`Que veut dire +1,5${NB}°C ?`, J.seuil_15.txt]] : []),
      ['D’où viennent les données ?', 'Copernicus Climate Pulse (réanalyse ERA5) pour la température mondiale, le modèle GFS de la NOAA pour la carte, la NOAA à Mauna Loa pour le CO₂.']];
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Température de la planète</h1><p class="st-mu">Air à la surface de la Terre · Copernicus ERA5 du ${M.date ? paris(Date.parse(M.date + 'T12:00:00Z')).j + ' ' + jm(M.date) + ' ' + M.date.slice(0, 4) : '—'}</p></div>
      <div class="st-top st-topo pl-top">${mob ? menu : html`<div class="pl-col">${menu}<p class="pl-note">${note}</p></div>`}<div class="st-main"><div class="st-cbox">${carte}</div><${StChiffres} items=${k1}/>${mob && html`<p class="pl-note">${note}</p>`}</div></div>
      ${c2 && html`<section class="st-bloc st-an" ref=${ref}><${SvAnnee} c=${c2} an=${an} fmt=${(x, ax) => ax ? fr(Math.round(x)) + '°' : fr((+x).toFixed(2)) + NB + '°C'} unite="Température mondiale" sous=${`Température moyenne de l’air à la surface de la planète, chaque année depuis ${ys[0] || 1940} (°C)`} comp=${cmp} setComp=${setComp} mob=${mob} noms=${rec ? { [rec]: 'année record' } : {}}/></section>`}
      <${StChiffres} items=${k2}/>
      <div class="st-2">${rb.length > 4 && html`<${StBloc} titre=${`Chaque année depuis ${rb[0][0]}`} sous=${`Écart moyen de l’année au préindustriel (1850-1900)${part ? ` ; ${part} jusqu’au ${A.jusqu_au || jd}` : ''}`}>
          <div class="pl-bw"><${StBarres} data=${rb} mob=${mob} H=${HB} lo=${loB} hi=${hiB} pas=${.3} fmt=${(x, ax) => (x > 0 ? '+' : x < 0 ? '−' : '') + fr(Math.abs(x).toFixed(ax ? 1 : 2)) + (ax ? '°' : NB + '°C')} coul=${(a, x) => a === part ? SV_26 : a === recR ? ROUGE : pal(OC_STR, (x - .8) / .8)}/>
          ${hiB > 1.5 && html`<div class="pl-15" style=${`top:${y15.toFixed(1)}px`}><span>+1,5${NB}°C</span></div>`}</div></${StBloc}>`}
        ${co.dates && co.ppm && html`<${StBloc} titre="Le CO₂ mois par mois" sous=${`Concentration mesurée à Mauna Loa (Hawaï), en ppm${CO.mois && ok(CO.mois.hausse) ? ` · ${fr((+CO.mois.hausse).toFixed(2))} ppm de plus qu’il y a un an` : ''}`}><${Co2} dates=${co.dates} ppm=${co.ppm} mob=${mob}/></${StBloc}>`}</div>
      <div class="st-2">${pts.length > 0 && html`<${StBloc} titre="Où l’écart est le plus fort" sous=${C.date ? `Le ${jm(C.date)}, d’après la carte` : 'D’après la carte'}><${StTab} tetes=${['Région', 'vs habitude']} lignes=${pts}/></${StBloc}>`}
        <${StComp} q=${q}/></div>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
