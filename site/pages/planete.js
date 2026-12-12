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
  // >>> kit mobile (copie identique dans planete, feux, vagues, sable) : s'appuie sur le kit d'EMB (useW, useLecture, Bulle, sansChevauchement) ; grille ronde, fiches, point de départ du recadrage
  const { useLecture, Bulle, sansChevauchement } = E;
  const useW = () => { const r = useRef(null); return [r, E.useW(r)]; };
  const grille = (a, b, nMax = 5) => { const sp = (b - a) || 1; let p = Math.pow(10, Math.floor(Math.log10(sp / nMax))); for (let t = 0; t < 6; t++, p *= 10) for (const m of [1, 2, 2.5, 5]) { const st = m * p, lo = Math.floor(a / st + 1e-9) * st, hi = Math.ceil(b / st - 1e-9) * st, n = Math.round((hi - lo) / st) + 1; if (n <= nMax) return { lo, hi, st, v: Array.from({ length: n }, (_, k) => +(lo + k * st).toFixed(6)) }; } return { lo: a, hi: b, st: sp, v: [a, b] }; };
  const xEti = (it, W, y, f = 12) => sansChevauchement(it.map(e => ({ ...e, y, f })), { gap: 8, W });
  const lecI = (hx, L, R, W, n) => hx == null ? null : Math.max(0, Math.min(n - 1, Math.round((hx - L) / (W - L - R) * (n - 1))));
  const recadre = (xc, ratio) => { const k = .9 / ratio; return k > 1 ? Math.max(0, Math.min(1, (xc * k - .5) / (k - 1))) : .5; }; // StCarte recadre = part du défilement, xc = point de l'image à mettre au centre
  function Fiches({ items, max = 8 }) {
    const [tout, setTout] = useState(false), vis = tout ? items : items.slice(0, max);
    return html`<div class="st-fis">${vis.map(f => html`<div class="st-fi"><div class="st-fn p2-fn"><span>${f.nom}${f.ou ? html` <span class="p2-fo">${f.ou}</span>` : ''}</span>${f.droite ? html`<span class="p2-fd">${f.droite}</span>` : ''}</div>${f.vals && html`<div class="st-fv">${f.vals.filter(Boolean).map(([l, v]) => html`<span>${l && html`<i>${l}</i>`}<b>${v}</b></span>`)}</div>`}${f.bas ? html`<p class="p2-fb">${f.bas}</p>` : ''}</div>`)}
      ${items.length > max && html`<button type="button" class="st-lk st-voir st-fvt" aria-expanded=${tout} onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`;
  }
  if (!document.getElementById('p2-kit-css')) { const s = document.createElement('style'); s.id = 'p2-kit-css'; s.textContent = `
.p2-g{position:relative}.p2-g svg{display:block;max-width:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.p2-lg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}.p2-lg span{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;border-radius:999px;padding:3px 10px;font-size:13px;color:#13224A;background:#fff}.p2-lg i{width:12px;height:3px;border-radius:2px;flex:none}.p2-lg b{font-weight:700}
.p2-fn{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.p2-fo{font-weight:400;color:#5B6680;font-size:13px}.p2-fd{flex:none;font-size:14.5px}
.p2-fb{margin:3px 0 0;font-size:13px;line-height:1.4;color:#5B6680}
@media (max-width:899px){.p2-full{margin-left:-10px;margin-right:-10px}}`; document.head.append(s); }
  // <<< kit mobile
  if (!document.getElementById('pg-planete-css')) { const s = document.createElement('style'); s.id = 'pg-planete-css'; s.textContent = `
.pl-col{width:200px;flex:none;display:flex;flex-direction:column;gap:14px}.pl-col .st-menu{width:auto}
.pl-note{margin:0 4px;font-size:12.5px;line-height:1.45;color:#5B6680}
.pl-co svg{display:block;max-width:100%}
.pl-top .st-main{gap:14px}
@media (max-width:899px){.pl-col{width:100%}.pl-note{margin:0}}`; document.head.append(s); }

  // le CO₂ mois par mois : une courbe simple, le dernier mois marqué ; mobile : haute, pleine largeur, axe dans le graphique, lecture au doigt
  function Co2({ dates, ppm, mob }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), W = Math.max(260, W0 || 0), H = mob ? Math.max(220, Math.round(W * .72)) : 190, L = mob ? 4 : 34, R = mob ? 38 : 44, T = mob ? 22 : 10, B = mob ? 24 : 22, fs = mob ? 12 : 10.5;
    const pts = dates.map((d, k) => [d, ppm[k]]).filter(p => ok(p[1])), n = pts.length; if (n < 2) return null;
    const v = pts.map(p => p[1]), G = mob ? grille(Math.min(...v), Math.max(...v), 4) : null, lo = G ? G.lo : Math.floor(Math.min(...v) / 4) * 4, hi = G ? G.hi : Math.ceil(Math.max(...v) / 4) * 4;
    const X = k => L + k / (n - 1) * (W - L - R), Y = u => T + (hi - u) / ((hi - lo) || 1) * (H - T - B), gr = G ? G.v : []; if (!G) for (let u = lo; u <= hi; u += 4) gr.push(u);
    const d = 'M' + pts.map((p, k) => `${X(k).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' L'), der = pts[n - 1], mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    const lab = k => { const [a, m] = pts[k][0].split('-'); return `${mois[+m - 1]} ${a}`; }, hv = lecI(hx, L, R, W, n);
    const xl = pts.map((p, k) => p[0].endsWith('-01') ? { x: X(k), t: p[0].slice(0, 4) } : null).filter(Boolean), xs = mob ? xEti(xl, W, H - 6) : xl;
    return html`<div class="pl-co p2-g ${mob ? 'p2-full' : ''}" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`CO₂ mois par mois, de ${lab(0)} à ${lab(n - 1)}`} ...${lec}>
      ${gr.map((u, k) => html`<line x1=${L} x2=${W - R} y1=${Y(u)} y2=${Y(u)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(u) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${u}${k === gr.length - 1 ? ' ppm' : ''}</text>` : html`<text x=${L - 5} y=${Y(u) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${u}</text>`}`)}
      ${xs.map(e => html`<text x=${e.x} y=${H - 6} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
      <path d=${d} fill="none" stroke=${SV_26} stroke-width=${mob ? 2.6 : 2.2} stroke-linejoin="round"/>
      <circle cx=${X(n - 1)} cy=${Y(der[1])} r="4.5" fill=${SV_26} stroke="#fff" stroke-width="1.5"/><text x=${X(n - 1) + 7} y=${Y(der[1]) + 4} font-size=${mob ? 13 : 11.5} font-weight="700" fill="#13224A">${mois[+der[0].slice(5) - 1]}</text>
      ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${lab(hv)} lignes=${[['CO₂', SV_26, `${fr(pts[hv][1].toFixed(2))}${NB}ppm`]]}/><circle cx=${X(hv)} cy=${Y(pts[hv][1])} r="4" fill=${SV_26} stroke="#fff" stroke-width="1.5"/>`}
    </svg></div>`;
  }

  // chaque année : la barre de l'année et la ligne +1,5 °C (tracée par StBarres) ; mobile : haute, pleine largeur
  function Barres({ rb, mob, loB, hiB, coul, fmt }) {
    const [r, W] = useW();
    return html`<div class=${mob ? 'p2-full' : ''} ref=${r}><${StBarres} data=${rb} mob=${mob} H=${mob ? Math.max(220, Math.round((W || 360) * .72)) : 200} lo=${loB} hi=${hiB} pas=${.3} fmt=${fmt} coul=${coul} ligne=${{ v: 1.5, label: `+1,5${NB}°C`, coul: ROUGE }}/></div>`;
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
      noms=${nomsL} points=${ptsL} note=${nt} leg=${leg} anim=${na > 1 ? { n: na, i: ia, setI, lab: dLab, auto } : null} recadre=${recadre(.45, ratio)}/>`;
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
    const hiB = rb.length ? Math.max(1.8, Math.ceil(Math.max(...rb.map(x => x[1])) / .3) * .3 + .001) : 1.8, loB = rb.length ? Math.min(0, Math.floor(Math.min(...rb.map(x => x[1])) / .3) * .3) : 0;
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
          <${Barres} rb=${rb} mob=${mob} loB=${loB} hiB=${hiB} fmt=${(x, ax) => (x > 0 ? '+' : x < 0 ? '−' : '') + fr(Math.abs(x).toFixed(ax ? 1 : 2)) + (ax ? '°' : NB + '°C')} coul=${(a, x) => a === part ? SV_26 : a === recR ? ROUGE : pal(OC_STR, (x - .8) / .8)}/></${StBloc}>`}
        ${co.dates && co.ppm && html`<${StBloc} titre="Le CO₂ mois par mois" sous=${`Concentration mesurée à Mauna Loa (Hawaï), en ppm${CO.mois && ok(CO.mois.hausse) ? ` · ${fr((+CO.mois.hausse).toFixed(2))} ppm de plus qu’il y a un an` : ''}`}><${Co2} dates=${co.dates} ppm=${co.ppm} mob=${mob}/></${StBloc}>`}</div>
      <div class="st-2">${pts.length > 0 && html`<${StBloc} titre="Où l’écart est le plus fort" sous=${C.date ? `Le ${jm(C.date)}, d’après la carte` : 'D’après la carte'}><${StTab} tetes=${['Région', 'vs habitude']} lignes=${pts}/></${StBloc}>`}
        <${StComp} q=${q}/></div>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
