// Page Ciel de nuit (#ciel) : calculs Embellie pour Paris (skyfield/JPL, CelesTrak, Open-Meteo), sur le modèle des pages de stats
(window.EMB_PAGES = window.EMB_PAGES || {}).ciel = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
  const ok = v => v != null && isFinite(v);
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F';
  const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const PCOUL = { 'Mercure': '#B7AFA3', 'Vénus': '#F2C14E', 'Mars': '#E0663A', 'Jupiter': '#D9A066', 'Saturne': '#BFA36A', 'Uranus': '#8FC9C9', 'Neptune': '#6E8FD6' };
  // heures : les chaînes portent déjà l'heure de Paris (« 2026-12-11T18:49+01:00 »)
  const hh = s => s ? `${+s.slice(11, 13)}${NB}h${NB}${s.slice(14, 16)}` : '—';
  const jour = (s, an) => { if (!s) return '—'; const p = paris(Date.parse(s.length > 10 ? s : s + 'T12:00:00Z')); return `${p.j} ${p.d} ${p.m}${an ? ' ' + s.slice(0, 4) : ''}`; };
  const jc = s => `${+s.slice(8, 10)} ${MC[+s.slice(5, 7) - 1]}`;
  const pct = x => ok(x) ? `${Math.round(x * 100)}${NB}%` : '—';
  const useLarg = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  if (!document.getElementById('st-ciel')) { const s = document.createElement('style'); s.id = 'st-ciel';
    s.textContent = `.ci-leg{display:flex;flex-direction:column;gap:5px}.ci-leg span{display:flex;align-items:center;gap:7px}.ci-leg i{display:inline-block;border-radius:50%}.ci-leg i.ci-deg{width:60px;height:8px;border-radius:2px;background:linear-gradient(90deg,#0E1A33,#4A5F87,#C9D2E2)}
.st-legm .ci-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}.st-legm .ci-leg i.ci-et{background:#13224A!important}
.ci-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
.ci-lu{display:flex;flex-wrap:wrap;gap:10px 28px;margin-bottom:10px}.ci-lu span{font-size:12.5px;color:${MU}}.ci-lu b{display:block;font-size:22px;color:${INK};font-variant-numeric:tabular-nums}
.ci-nua{display:flex;gap:16px;align-items:flex-start}.ci-nua>.ci-nc{flex:0 0 46%;min-width:0}.ci-nua>.st-bloc{flex:1}.ci-nc .st-cw{border-radius:14px;overflow:hidden}
.ci-sky .st-leg{bottom:12%}
.st-2>.ci-l14{flex:1.4}.ci-mu{color:${MU}}
@media(max-width:900px){.ci-nua{flex-direction:column}.ci-nua>.ci-nc{flex:none;width:100%}.ci-lu b{font-size:19px}}`;
    document.head.appendChild(s); }
  const Menu = ({ groupes, date, dateT, mob }) => mob
    ? html`<div class="st-mm">${groupes.map(g => html`<div class="st-mr" role="group" aria-label=${g.t}>${g.items.map(it => html`<button type="button" class=${'st-ch' + (g.fort ? ' st-chf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date}</div>`
    : html`<aside class="st-menu">${groupes.map(g => html`<div class="st-g" role="group" aria-label=${g.t}><p class="st-gt">${g.t}</p>${g.items.map(it => html`<button type="button" class=${'st-it' + (g.fort ? ' st-itf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-g"><p class="st-gt">${dateT}</p>${date}</div>`}</aside>`;
  const LegCiel = () => html`<div class="ci-leg"><span><i style="width:9px;height:9px;background:#F5D27A"></i>Planète</span><span><i class="ci-et" style="width:5px;height:5px;background:#fff"></i>Étoiles visibles à l’œil nu, reliées en constellations</span></div>`;
  const LegNua = () => html`<div class="ci-leg"><span><i class="ci-deg"></i>dégagé → couvert</span></div>`;
  // la nuit heure par heure : quand chaque astre est au-dessus de l'horizon
  function Frise({ S, L, PL, mob }) {
    const [r, W0] = useLarg(), W = Math.max(300, W0 || 0), pl = mob ? 66 : 120, pr = 12, rh = 30, top = 34;
    const t0 = Math.floor(Date.parse(S.coucher) / 36e5) * 36e5, t1 = Math.ceil(Date.parse(S.lever) / 36e5) * 36e5 + 36e5, X = t => pl + (W - pl - pr) * (cl0((typeof t === 'string' ? Date.parse(t) : t) - t0, 0, t1 - t0)) / (t1 - t0);
    const rows = [...(L && L.lever && L.coucher ? [['Lune', L.lever, L.coucher, '#C9CED8', null]] : []), ...PL.map(p => [p.nom, p.debut, p.fin, PCOUL[p.nom] || '#9AA3B5', p.meilleur])];
    const H = top + rh * rows.length + 28, hs = []; for (let t = t0; t <= t1; t += 36e5) hs.push(t);
    const nn = S.nuit_noire && S.fin_nuit_noire;
    return html`<div ref=${r}><svg class="ci-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Quand la Lune et les planètes sont au-dessus de l’horizon cette nuit">
      ${nn && html`<rect x=${X(S.nuit_noire)} y=${top - 8} width=${X(S.fin_nuit_noire) - X(S.nuit_noire)} height=${rh * rows.length + 8} fill=${INK} opacity=".08" rx="6"/><text x=${(X(S.nuit_noire) + X(S.fin_nuit_noire)) / 2} y=${top - 14} text-anchor="middle" font-size="11.5" fill=${MU}>nuit noire, de ${hh(S.nuit_noire)} à ${hh(S.fin_nuit_noire)}</text>`}
      ${hs.map((t, k) => html`<line x1=${X(t)} x2=${X(t)} y1=${top - 4} y2=${top + rh * rows.length} stroke="#EEEAE3"/>${!mob || k % 2 === 0 ? html`<text x=${X(t)} y=${H - 8} text-anchor="middle" font-size="10.5" fill=${MU}>${paris(t).h}${NB}h</text>` : null}`)}
      ${rows.map(([n, a, b, c, m], i) => { const y = top + i * rh, xa = X(a), xb = X(b); return html`<text x=${pl - 10} y=${y + 19} text-anchor="end" font-size="13" font-weight="600" fill=${INK}>${n}</text>${xb > xa && html`<rect x=${xa} y=${y + 7} width=${xb - xa} height="16" rx="8" fill=${c}><title>${n} : ${hh(a)} → ${hh(b)}</title></rect>`}${m && html`<circle cx=${X(m)} cy=${y + 15} r="5" fill="#fff" stroke=${INK} stroke-width="1.5"/>`}`; })}
      ${[S.coucher, S.lever].map(k => html`<line x1=${X(k)} x2=${X(k)} y1=${top - 4} y2=${top + rh * rows.length} stroke=${ORANGE} stroke-width="1.5" stroke-dasharray="3 3"/>`)}
    </svg></div>`;
  }
  const cl0 = (v, a, b) => Math.max(a, Math.min(b, v));
  const COMP = b => [['« Éclat » et magnitude, c’est-à-dire ?', `Plus le nombre est petit, plus l’astre est brillant${b ? ` : ${b.nom} (${fr(b.mag.toFixed(1))}) éblouit cette nuit` : ''} ; les étoiles les plus faibles qu’on voit en ville tournent autour de 3.`],
    ['Qu’est-ce que la nuit noire ?', 'Le moment où le Soleil est assez bas sous l’horizon (18°) pour que le ciel ne garde plus aucune lueur : c’est là qu’on voit le plus d’étoiles.'],
    ['Comment voir la Station spatiale ?', 'Pas besoin d’instrument : elle passe comme une étoile très brillante qui avance sans clignoter, en quelques minutes, juste après le coucher ou avant le lever du Soleil.'],
    ['D’où viennent les données ?', 'Calculs d’Embellie pour Paris (positions JPL, catalogue Hipparcos), orbite de la Station spatiale de CelesTrak, nuages prévus par Open-Meteo.']];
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
    const carte = vu === 'ciel' ? html`<${StCarte} key="ciel" src=${url(CC.fichier)} ratio=${CC.taille ? CC.taille[1] / CC.taille[0] : .475} mob=${mob} maxH=${560} titre=${`${vueCiel}, vu de ${ville}`}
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
      ${PA.length > 0 && html`<${StBloc} titre="Les planètes" sous="Hauteur au-dessus de l’horizon au meilleur moment (90° = juste au-dessus de la tête)"><${StTab} tetes=${mob ? ['Planète', 'Visible', 'Au mieux', 'Direction'] : ['Planète', 'Quand', 'Visible', 'Au mieux', 'Hauteur', 'Direction', 'Constellation']} lignes=${mob ? plan.map(l => l[2] ? [l[0], l[2], l[3], l[5]] : [l[0], l[1], '', '']) : plan}/></${StBloc}>`}
      <div class="st-2">${ok(L.illum) && html`<${StBloc} titre="La Lune" sous=${L.phase || ''}><div class="ci-lu"><div><span>Éclairée ce soir</span><b>${pct(L.illum)}</b></div>${L.lever && L.coucher && html`<div><span>Lever → coucher</span><b>${hh(L.lever)} → ${hh(L.coucher)}</b></div>`}${ok(L.distance_km) && html`<div><span>Distance</span><b>${String(Math.round(L.distance_km)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)}${NB}km</b></div>`}</div>
          ${LP.length > 0 && html`<${StTab} tetes=${['Prochaine phase', 'Jour', 'Heure']} lignes=${LP.map(x => [x.nom, MAJ(jour(x.h)), hh(x.h)])}/>`}</${StBloc}>`}
        ${ES.length > 0 && html`<${StBloc} cls="ci-l14" titre="Pluies d’étoiles filantes à venir" sous="Nombre par heure dans un ciel parfait, loin des lumières : en ville, bien moins"><${StTab} tetes=${mob ? ['Essaim', 'Pic', 'Par heure', 'Lune'] : ['Essaim', 'Période', 'Pic', 'Par heure (au mieux)', 'Lune au pic', 'Conditions']} al=${mob ? ['l', 'l', 'r', 'r'] : ['l', 'l', 'l', 'r', 'r', 'l']}
          lignes=${ES.map(e => mob ? [e.nom, jc(e.pic), ok(e.thz) ? String(e.thz) : '—', pct(e.lune_pic)] : [e.nom, e.debut && e.fin ? `${jc(e.debut)} → ${jc(e.fin)}` : '—', jour(e.pic), ok(e.thz) ? String(e.thz) : '—', pct(e.lune_pic), e.conseil || '—'])}/></${StBloc}>`}</div>
      <div class="st-2">${IS.length > 0 && html`<${StBloc} titre="Passages visibles de la Station spatiale" sous="Un point brillant qui traverse le ciel sans clignoter"><${StTab} tetes=${mob ? ['Jour', 'Début', 'Durée', 'Trajet'] : ['Jour', 'Début', 'Durée', 'Hauteur', 'Trajet']} lignes=${IS.map(x => { const l = [MAJ(jour(x.debut)), hh(x.debut), ok(x.duree_min) ? `${x.duree_min}${NB}min` : '—', ok(x.haut) ? `${x.haut}°` : '—', x.de && x.vers ? `${x.de} → ${x.vers}` : '—']; return mob ? [l[0].replace(/ \S+$/, ''), l[1], l[2], l[4]] : l; })}/></${StBloc}>`}
        ${EC.length > 0 && html`<${StBloc} titre="Éclipses à venir" sous="Les prochaines, vues de France"><${StTab} tetes=${['Éclipse', 'Date', 'Visible en France', `Soleil caché à ${ville}`]} al=${['l', 'l', 'r', 'r']} lignes=${EC.map(e => [e.type, jour(e.h, true), e.visible_france ? 'oui' : 'non', e.corps === 'soleil' && ok(e.obscuration) ? pct(e.obscuration) : '—'])}/></${StBloc}>`}</div>
      ${V.length > 0 && html`<div class="ci-nua">${CN && html`<div class="ci-nc"><${StCarte} key="nua2" src=${url(CN.fichier)} ratio=${CN.taille ? CN.taille[1] / CN.taille[0] : 1} mob=${mob} maxH=${9e9} titre="Les nuages de la nuit" alt="Carte des nuages prévus cette nuit sur la France" toggles=${(CN.etiquettes || []).length ? [{ lab: 'Noms', on: noms2, set: setNoms2 }] : []} noms=${nomsNua(noms2)} leg=${html`<${LegNua}/>`}/></div>`}
        <${StBloc} titre="Où le ciel sera dégagé cette nuit" sous=${J.texte || ''}><${StTab} tetes=${['Ville', 'Nuages', 'Ciel', 'Meilleure heure']} lignes=${V.slice(0, 8).map(x => [x.nom, `${x.nuages}${NB}%`, x.verdict || '—', hh(x.meilleure_heure)])}/></${StBloc}></div>`}
      <${StComp} q=${COMP(PL.filter(p => ok(p.mag)).sort((a, b) => a.mag - b.mag)[0])}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
