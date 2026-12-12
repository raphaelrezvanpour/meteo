// page de suivi « Rivières, crues et sécheresse » (#crues), données de la branche crues : d/crues/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).crues = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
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
  const useW = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current || !window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const CSS = `.cr-lgr{display:flex;align-items:center;gap:8px}.cr-lgr i{display:block;width:22px;height:4px;border-radius:2px}.cr-lgr .cr-st{width:8px;height:8px;border-radius:50%;background:#fff;margin:0 7px}.cr-lgr .cr-sq{width:12px;height:10px}
.cr-sp svg{display:block;margin-left:auto}.cr-tw .st-tab td{vertical-align:middle}.cr-tw .st-tab th:nth-child(5),.cr-tw .st-tab td:nth-child(5){padding-left:22px}.cr-nr{color:#5B6680;font-size:12px}.cr-mm{display:block;margin-top:4px;font-weight:400}.cr-mm .st-niv{font-size:11px;white-space:normal;display:inline-block;line-height:1.3;border-radius:7px}.cr-c svg{display:block}
.cr-parts{display:flex;height:16px;border-radius:5px;overflow:hidden}.cr-parts i{display:block}.cr-pl{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12.5px}.cr-pl span{display:inline-flex;align-items:center;gap:6px}.cr-pl i{display:block;width:10px;height:10px;border-radius:2px}.cr-p{margin:10px 0 0;font-size:13px;color:#5B6680}.cr-fi{margin:6px 0 0;font-size:12.5px;color:#8A4B0F}
.cr-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}.cr-bt[aria-pressed="true"]{background:#13224A;color:#fff;border-color:#13224A}.cr-bts{display:flex;gap:6px;flex:none}
.cr-row{display:flex;gap:16px;align-items:flex-start}.cr-row>.cr-l{flex:1.45;min-width:0}.cr-row>.cr-r{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px}
@media (max-width:899px){.cr-row{flex-direction:column;gap:14px}.cr-row>*{width:100%;box-sizing:border-box}.cr-tw .st-tab{min-width:620px}.cr-tw .st-tab th,.cr-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-crues')) { const s = document.createElement('style'); s.id = 'css-crues'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };

  const Spark = ({ vals }) => { const w = 120, h = 28, pts = (vals || []).map((x, i) => [i, x]).filter(p => ok(p[1])); if (pts.length < 2) return null;
    const v = pts.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v) > lo ? Math.max(...v) : lo + .1, X = i => 2 + (w - 8) * i / (vals.length - 1), Y = x => 3 + (h - 6) * (hi - x) / (hi - lo), [il, xl] = pts[pts.length - 1];
    return html`<span class="cr-sp"><svg width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><path d=${'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L')} fill="none" stroke="#13224A" stroke-width="1.4"/><circle cx=${X(il)} cy=${Y(xl)} r="2.8" fill="#E0703A"/></svg></span>`; };

  // les 30 derniers jours d'une station, avec les crues de référence (hauteur) ou le débit habituel (débit)
  function Courbe({ r, date, deb, mob }) {
    const [ref, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? 230 : 280, s = (deb ? r.s30q : r.s30) || [], crues = deb ? [] : (r.crues || []).filter(c => c && ok(c.h)), hab = deb && ok(r.q_hab) ? r.q_hab : null;
    const pts = s.map((x, i) => [i, x]).filter(p => ok(p[1])); if (pts.length < 2) return html`<p class="cr-p">Pas assez de mesures sur 30 jours pour cette station.</p>`;
    const v = pts.map(p => p[1]).concat(crues.map(c => c.h), hab != null ? [hab] : []), top0 = Math.max(...v), bas0 = Math.min(0, ...v), sp = (top0 - bas0) || 1, top = top0 + sp * .08, bas = bas0;
    const pl = 46, pr = crues.length ? (mob ? 92 : 120) : hab != null ? (mob ? 70 : 96) : 50, pt = 10, pb = 24, X = i => pl + (W - pl - pr) * i / (s.length - 1), Y = x => pt + (H - pt - pb) * (top - x) / (top - bas);
    const brut = (top - bas) / 5, mag = Math.pow(10, Math.floor(Math.log10(brut))), pas = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= brut) || brut, gr = []; for (let t = Math.ceil(bas / pas) * pas; t <= top; t += pas) gr.push(+t.toFixed(6));
    const u = deb ? ' m³/s' : ' m', fv = x => deb ? qf(x) : (Math.abs(pas) < 1 ? dn(x, 1) : ent(x)), p = 'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L'), [il, xl] = pts[pts.length - 1];
    const d0 = Date.parse(date + 'T12:00:00Z'), n = s.length; let ly = -99;
    return html`<div class="cr-c" ref=${ref}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${deb ? 'Débit' : 'Hauteur'} ${nom(r)}, les 30 derniers jours`}>
      ${gr.map(t => html`<line x1=${pl} x2=${W - pr} y1=${Y(t)} y2=${Y(t)} stroke="#EEEAE3"/><text x=${pl - 6} y=${Y(t) + 4} text-anchor="end" font-size="11" fill="#5B6680">${fv(t)}${deb ? '' : ' m'}</text>`)}
      ${crues.slice().sort((a, b) => b.h - a.h).map(c => { const ty = Math.max(Y(c.h) + 4, ly + 15); ly = ty; return html`<line x1=${pl} x2=${W - pr} y1=${Y(c.h)} y2=${Y(c.h)} stroke="#C4322B" stroke-opacity=".55" stroke-dasharray="5 4"/><text x=${W - pr + 6} y=${ty} font-size="11.5" fill="#C4322B"><tspan font-weight="700">${c.an}</tspan> : ${dn(c.h)} m</text>`; })}
      ${hab != null && html`<line x1=${pl} x2=${W - pr} y1=${Y(hab)} y2=${Y(hab)} stroke="#13224A" stroke-opacity=".6" stroke-dasharray="4 3"/><text x=${W - pr + 6} y=${Y(hab) + 4} font-size="11.5" fill="#5B6680">d’habitude</text>`}
      <path d=${`${p} L${X(pts[pts.length - 1][0]).toFixed(1)} ${Y(bas).toFixed(1)} L${X(pts[0][0]).toFixed(1)} ${Y(bas).toFixed(1)}Z`} fill="#6EA6E8" fill-opacity=".25"/><path d=${p} fill="none" stroke="#2563C9" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx=${X(il)} cy=${Y(xl)} r="4.5" fill="#E0703A" stroke="#fff" stroke-width="2"/><text x=${X(il) + 8} y=${Y(xl) - 6} font-size="12.5" font-weight="800" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">${deb ? qf(xl) : dn(xl)}${u}</text>
      ${s.map((_, k) => { if (k % 7) return null; const d = new Date(d0 - (n - 1 - k) * 864e5); return html`<text x=${X(k)} y=${H - 6} text-anchor="middle" font-size="11" fill="#5B6680">${d.getUTCDate()} ${MOISA[d.getUTCMonth()]}</text>`; })}</svg>`}</div>`;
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
    const lignesM = R.filter(r => ok(r.h) || ok(r.q)).map(r => [html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)}>${nom(r)}</button><span class="cr-mm">${pillM(r)}</span>`, ok(r.h) ? dn(r.h) : '—', ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}</b>` : '—', ok(r.q) ? qf(r.q) : '—']);
const lignes = R.filter(r => ok(r.h) || ok(r.q)).map(r => [html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)} aria-pressed=${r === r0}>${nom(r)}</button>`, ok(r.h) ? `${dn(r.h)}${NB}m` : '—',
      ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}${NB}m</b>` : '—', ok(r.q) ? `${qf(r.q)}${NB}m³/s` : html`<span class="cr-nr">—</span>`,
      r.mot ? html`<span class="st-niv" style=${`background:${motC(r.mot)};color:${/^(très|beaucoup)/.test(r.mot) ? '#fff' : '#13224A'}`}>${r.mot}</span>` : html`<span class="cr-nr">pas de référence</span>`, html`<${Spark} vals=${r.s30}/>`]);
    const sousC = r0 ? [deb ? 'Débit de chaque jour à la station' : 'Hauteur de chaque jour à la station', r0.station && `« ${r0.station} »`].filter(Boolean).join(' ') + ((r0.crues || []).length && !deb ? ' · en rouge, les grandes crues de référence' : '') + (ok(r0.q) && ok(r0.q_hab) ? ` · débit ${qf(r0.q)} m³/s contre ${qf(r0.q_hab)} d’habitude en ${MOISL[mois]}` : '') : '';
    const fiR = fia(RS), fiN = fia(N);
    const comprendre = [['Que veulent dire les couleurs de vigilance ?', 'Vert : pas de vigilance particulière. Jaune : montée des eaux rapide, sans dégâts importants attendus. Orange : crue importante, débordements possibles. Rouge : crue majeure, menace directe sur les personnes et les biens.'],
      ['Pourquoi comparer les débits plutôt que les hauteurs ?', 'La hauteur dépend de l’échelle de chaque station (elle peut même être négative) : on ne peut pas comparer deux stations. Le débit, en mètres cubes par seconde, se compare au débit habituel du même mois.'],
      ['Qu’est-ce qu’une nappe basse ?', 'On compare le niveau du jour à celui des mêmes mois depuis 1990, avec une station de longue durée par département : « bas » ou « très bas » veut dire que le niveau fait partie des plus bas observés à cette saison.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Rivières, crues et sécheresse</h1><p class="st-mu">Vigilance crues, débits, nappes et restrictions d’eau · données Vigicrues, Hub’Eau et VigiEau du ${dateL(J.date)}${hm ? `, mises à jour à ${hm} UTC` : ''}</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${lignes.length > 0 && html`<div id="cr-rivs"><${StBloc} titre="Les grandes rivières" sous=${`Hauteur et débit maintenant, évolution sur 24 heures, débit comparé à d’habitude pour ${MOISL[mois]} · touche une rivière pour voir ses 30 derniers jours`}>${mob ? html`<${StTab} tetes=${['Rivière', 'Haut. (m)', '24 h', 'm³/s']} al=${['l', 'r', 'r', 'r']} lignes=${lignesM}/>` : html`<div class="cr-tw"><${StTab} tetes=${['Rivière', 'Hauteur', 'En 24 h', 'Débit', 'Par rapport à d’habitude', '30 jours']} al=${['l', 'r', 'r', 'r', 'l', 'r']} lignes=${lignes}/></div>`}</${StBloc}></div>`}
      <div class="cr-row">${r0 && html`<div class="cr-l" id="cr-courbe"><${StBloc} titre=${`${nom(r0)}, les 30 derniers jours`} sous=${sousC} droite=${(r0.s30q || []).some(ok) ? html`<span class="cr-bts"><button type="button" class="cr-bt" aria-pressed=${!deb} onClick=${() => setDeb(false)}>Hauteur</button><button type="button" class="cr-bt" aria-pressed=${deb} onClick=${() => setDeb(true)}>Débit</button></span>` : null}><${Courbe} r=${r0} date=${J.date} deb=${deb && (r0.s30q || []).some(ok)} mob=${mob}/></${StBloc}></div>`}
        <div class="cr-r">${N.parts && html`<${StBloc} titre="Les nappes" sous="Niveau des nappes souterraines par rapport aux mêmes mois depuis 1990" droite=${N.carte ? html`<button type="button" class="cr-bt" onClick=${() => voir('nappes', true)}>Carte</button>` : null}><${Parts} parts=${N.parts} couleurs=${N.couleurs || {}} libelles=${N.libelles || {}} ordre=${['tres_bas', 'bas', 'normal', 'haut', 'tres_haut']}/>${N.phrase && html`<p class="cr-p">${N.phrase}</p>`}${fiN && html`<p class="cr-fi">${fiN}</p>`}</${StBloc}>`}
          ${RS.par_niveau && html`<${StBloc} titre="Restrictions d’eau" sous="Départements par niveau de restriction le plus élevé" droite=${RS.carte ? html`<button type="button" class="cr-bt" onClick=${() => voir('restrictions', true)}>Carte</button>` : null}><${Parts} parts=${pn} couleurs=${RS.couleurs || {}} libelles=${{}} ordre=${Object.keys(RS.couleurs || pn)}/>${RS.phrase && html`<p class="cr-p">${RS.phrase}</p>`}${fiR && html`<p class="cr-fi">${fiR}</p>`}</${StBloc}>`}</div></div>
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
