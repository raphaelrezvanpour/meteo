// page « Vagues et houle » (#vagues) : données de la branche vagues (d/vagues/jour.json)
(window.EMB_PAGES = window.EMB_PAGES || {}).vagues = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp, SvPlein } = E;
  const ok = v => v != null && isFinite(v);
  const ROUGE = '#C4322B', ORANGE = '#E0700F', INK = '#13224A', MU = '#5B6680';
  const COUL_R = ['#5B6680', '#2F6EB4', '#3E9BB8', '#2E8B57', '#C98A1E', '#E0533A', '#8E2C8A'];
  const NOTE = { 'calme': ['#DCEBF2', INK], 'belle houle': ['#BFE3D0', INK], 'mer agitée': ['#F6E3A1', INK], 'grosse mer': ['#F5B38A', INK], 'dangereux': ['#E0533A', '#fff'] };
  const m1 = v => fr((+v).toFixed(1)), ent = v => Math.round(v).toLocaleString('fr-FR');
  const pt = s => Date.parse(String(s).replace(/T(\d\d)Z$/, 'T$1:00:00Z'));
  const court = t => { const p = paris(pt(t)); return `${p.j.slice(0, 3)}. ${p.h}${NB}h`; };
  const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const court2 = n => n.replace('Vendée, Charentes et Gironde', 'Vendée à Gironde').replace('Provence et Côte d’Azur', 'Provence, Côte d’Azur').replace('Manche et mer du Nord', 'Manche, mer du Nord');
  const useW = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const ICO = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  if (!document.getElementById('pg-vagues-css')) { const s = document.createElement('style'); s.id = 'pg-vagues-css'; s.textContent = `
.vg-col{width:200px;flex:none;display:flex;flex-direction:column;gap:14px}.vg-col .st-menu{width:auto}
.vg-lg{display:flex;flex-direction:column;gap:4px}.vg-lgr{display:flex}.vg-lgr span{display:flex;flex-direction:column;align-items:center;gap:3px;width:24px;font-size:10.5px}.vg-lgr i{display:block;width:100%;height:8px}
.vg-cb svg{display:block;max-width:100%}
.vg-agr{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;color:#13224A;border-radius:8px;padding:6px 10px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.vg-ou{font-weight:400;color:#5B6680}
.vg-sp .st-tab td.st-l:not(:first-child),.vg-sp .st-tab th.st-l:not(:first-child){padding-left:14px}.vg-sp .st-find input{width:230px}
.vg-2 .vg-a{flex:1.6}.vg-2 .vg-b{flex:1}
@media (max-width:899px){.vg-lgr span{width:20px}}`; document.head.append(s); }

  // côte par côte, toutes les 3 heures ; la côte la plus agitée en gras, avec son « d'habitude » en pointillé
  function Cotes({ R, t0, mob, big }) {
    const [r, W0] = useW(), [hv, setHv] = useState(null), n = Math.max(...R.map(x => (x.serie || []).length)); if (n < 2) return null;
    const W = Math.max(280, W0 || 0), H = big ? Math.max(360, Math.min(560, innerHeight - 240)) : mob ? 240 : 300, L = 36, Rr = mob ? 96 : 150, T = 10, B = 26;
    const hi = Math.ceil(Math.max(...R.flatMap(x => (x.serie || []).filter(ok)), ...R.map(x => ok(x.habitude) ? x.habitude : 0)) + .5);
    const X = k => L + k / (n - 1) * (W - L - Rr), Y = v => T + (hi - v) / hi * (H - T - B), ms0 = pt(t0);
    const fort = R.reduce((m, x, k) => Math.max(...(x.serie || [0]).filter(ok)) > Math.max(...(R[m].serie || [0]).filter(ok)) ? k : m, 0);
    const path = v => 'M' + v.map((u, k) => ok(u) ? `${X(k).toFixed(1)} ${Y(u).toFixed(1)}` : null).filter(Boolean).join(' L');
    const marques = []; for (let k = 0; k < n; k++) { const p = paris(ms0 + k * 3 * 36e5); if (p.h < 3 && k > 0) marques.push(html`<line x1=${X(k)} x2=${X(k)} y1=${T} y2=${H - B} stroke="#E2DED6" stroke-dasharray="2 3"/>`); if (p.h >= 12 && p.h < 15) marques.push(html`<text x=${X(k)} y=${H - 8} text-anchor="middle" font-size="11.5" fill="#5D6578">${mob ? p.j.slice(0, 3) + '.' : `${p.j} ${p.d}`}</text>`); }
    const fin = R.map((x, k) => [(x.serie || [])[n - 1], k]).filter(a => ok(a[0])).sort((a, b) => b[0] - a[0]), yy = []; const eti = fin.map(([v, k]) => { let y = Y(v) + 4; if (yy.length && y - yy[yy.length - 1] < 13) y = yy[yy.length - 1] + 13; yy.push(y); return html`<text x=${W - Rr + 8} y=${y} font-size=${mob ? 10.5 : 11.5} font-weight=${k === fort ? 700 : 500} fill=${COUL_R[k % COUL_R.length]}>${mob ? R[k].nom.split(/[ ,]/)[0] : court2(R[k].nom)}</text>`; });
    const hb = R[fort].habitude, cf = COUL_R[fort % COUL_R.length];
    const sur = e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; setHv(Math.max(0, Math.min(n - 1, Math.round((x - L) / (W - L - Rr) * (n - 1))))); };
    const li = hv == null ? [] : R.map((x, k) => [court2(x.nom), COUL_R[k % COUL_R.length], (x.serie || [])[hv]]).filter(l => ok(l[2])).sort((a, b) => b[2] - a[2]);
    const bx = hv == null ? 0 : X(hv) > W - 250 ? X(hv) - 236 : X(hv) + 12, ph = hv == null ? null : paris(ms0 + hv * 3 * 36e5);
    const gr = []; for (let v = 0; v <= hi; v++) gr.push(v);
    return html`<div class="vg-cb" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Hauteur des vagues près de chaque côte, les 5 prochains jours" onPointerMove=${sur} onPointerLeave=${() => setHv(null)}>
      ${gr.map(v => html`<line x1=${L} x2=${W - Rr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size="11" fill="#5D6578">${v}${NB}m</text>`)}
      ${marques}
      ${R.map((x, k) => k).sort((a, b) => (a === fort) - (b === fort)).map(k => { const w = k === fort ? 3 : 1.8, d = path(R[k].serie || []); return html`<path d=${d} fill="none" stroke="#fff" stroke-width=${w + 2.5}/><path d=${d} fill="none" stroke=${COUL_R[k % COUL_R.length]} stroke-width=${w} stroke-linejoin="round"/>`; })}
      ${ok(hb) && html`<line x1=${L} x2=${W - Rr} y1=${Y(hb)} y2=${Y(hb)} stroke=${cf} stroke-dasharray="5 4" stroke-opacity=".8"/><text x=${L + 6} y=${Y(hb) - 5} font-size="11" fill=${cf} paint-order="stroke" stroke="#fff" stroke-width="3">d’habitude en ${R[fort].nom} : ${m1(hb)}${NB}m</text>`}
      ${eti}
      ${hv != null && html`<line x1=${X(hv)} x2=${X(hv)} y1=${T} y2=${H - B} stroke=${INK} stroke-opacity=".35" stroke-dasharray="2 3"/>
        <g transform=${`translate(${bx} ${T + 2})`}><rect width="224" height=${26 + li.length * 18} rx="9" fill="#fff" stroke="#E9E4DA"/><text x="12" y="19" font-size="12.5" font-weight="700" fill=${INK}>${MAJ(ph.j)} ${ph.d}, ${ph.h}${NB}h</text>
          ${li.map((l, k) => html`<g transform=${`translate(12 ${37 + k * 18})`}><rect y="-8" width="10" height="3" rx="1.5" fill=${l[1]}/><text x="16" y="-2" font-size="12" fill=${INK}>${l[0]}</text><text x="200" y="-2" text-anchor="end" font-size="12" font-weight="700" fill=${INK}>${m1(l[2])}${NB}m</text></g>`)}</g>`}
    </svg></div>`;
  }

  return function Vagues() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [zone, setZone] = useState('france'), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(0), [auto, setAuto] = useState(0), [pl, setPl] = useState(false), [q, setQ] = useState('');
    useEffect(() => { const t0 = document.title; document.title = 'Vagues et houle · Embellie'; document.body.classList.add('ocean'); E.charge('vagues').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { setI(0); }, [zone]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des vagues ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des vagues…</p></main>`;
    const CA = J.cartes || {}, R = (J.regions || []).filter(Boolean), SP = (J.spots || []).filter(Boolean), TP = (J.tempetes || []).filter(Boolean), CM = J.cote_max, LG = J.legende || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('vagues', f) + v;
    const NZ = { france: 'France', atlantique: 'Atlantique Nord' }, ids = Object.keys(NZ).filter(k => CA[k]), id = CA[zone] ? zone : ids[0], z = CA[id] || {};
    // la carte : maintenant par défaut, puis toutes les 3 h (France) ou 6 h (Atlantique) sur 5 jours
    const an = (z.anim || []).filter(x => x && x.f), na = an.length, ia = Math.max(0, Math.min(na - 1, i)), src = ia === 0 || !na ? z.img : an[ia].f;
    const lab = k => an[k] ? court(an[k].t) : '', ratio = z.taille ? z.taille[1] / z.taille[0] : .75;
    const pc = e => ok(e.x) && ok(e.y);
    const nomsL = noms && id === 'france' ? R.filter(pc).map(e => ({ nom: e.nom, x: e.x * 100, y: e.y * 100 })) : [];
    let ptsL = [];
    if (rep && id === 'france' && CM && pc(CM)) ptsL = [{ nom: CM.nom, x: CM.x * 100, y: CM.y * 100, txt: `${m1(CM.hs)}${NB}m ${CM.quand || ''}`, c: '#F2C14E' }];
    if (rep && id === 'atlantique') ptsL = TP.filter(pc).map(e => ({ nom: MAJ(e.ou), x: e.x * 100, y: e.y * 100, txt: `${m1(e.hs)}${NB}m ${e.quand || ""}`.trim(), c: "#B3172F" }));
    const u = J.une, nt = rep && id === (u && u.carte) && pc(u) && u.note && ia === 0 ? { x: u.x * 100, y: u.y * 100, txt: u.note } : null;
    const pal = (LG.palette || []).filter(p => [0, 1, 2, 3, 4, 5, 6, 8, 10, 14].includes(p[0]));
    const leg = pal.length ? html`<div class="vg-lg"><span class="st-lgt">${LG.titre || 'Hauteur des vagues'} (${LG.unite || 'm'})</span><div class="vg-lgr">${pal.map(p => html`<span><i style=${`background:${p[1]}`}></i>${fr(p[0])}</span>`)}</div></div>` : null;
    const date = html`<${StDate} lab=${lab(ia)} prev=${na > 1 && ia > 0 ? () => setI(ia - 1) : null} next=${na > 1 && ia < na - 1 ? () => setI(ia + 1) : null}/>`;
    const groupes = [{ t: 'Zone', items: ids.map(k => ({ lab: NZ[k], on: k === id, set: () => { setZone(k); setRep(false); setNoms(false); } })) },
      { t: 'Carte', fort: true, items: [{ lab: 'Hauteur des vagues', on: ia === 0, set: () => setI(0) }, ...(na > 1 ? [{ lab: 'Animation 5 jours', on: ia > 0, set: () => setAuto(a => a + 1) }] : [])] }];
    const menu = mob ? html`<${StMenu} mob=${true} groupes=${groupes} date=${date}/>` : html`<div class="vg-col"><${StMenu} groupes=${groupes}/><div class="st-g"><p class="st-gt">Moment</p>${date}</div></div>`;
    const carte = html`<${StCarte} key=${id} src=${url(src)} srcHd=${ia === 0 && z.hd ? url(z.hd) : null} ratio=${ratio} mob=${mob} titre=${`Hauteur des vagues, ${NZ[id]}`}
      alt=${`Carte de la hauteur des vagues, ${NZ[id]}, ${lab(ia)}`} toggles=${[...(id === 'france' && R.some(pc) ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), { lab: 'Repères du jour', on: rep, set: setRep }]}
      noms=${nomsL} points=${ptsL} note=${nt} leg=${leg} anim=${na > 1 ? { n: na, i: ia, setI, lab, auto } : null}/>`;
    // chiffres clés
    const fort = R.filter(r => ok(r.maintenant)).reduce((m, r) => !m || r.maintenant > m.maintenant ? r : m, null);
    const nHab = R.filter(r => ok(r.max24) && ok(r.habitude) && r.max24 > r.habitude).length, nGros = SP.filter(s => s.note_niv >= 2).length, t1 = TP.length ? TP.reduce((m, t) => t.hs > m.hs ? t : m) : null;
    const chiffres = [fort && { l: 'Plus hautes vagues près de nos côtes', v: `${m1(fort.maintenant)}${NB}m`, c: ok(fort.rapport) && fort.rapport >= 1.5 ? ROUGE : null, s: `${fort.nom}, en ce moment${ok(fort.rapport) ? ` · ${m1(fort.rapport)} fois ${fort.rapport >= 1 ? 'plus' : 'moins'} que d’habitude` : ''}` },
      CM && ok(CM.hs) && { l: 'Le plus fort sur 5 jours', v: `${m1(CM.hs)}${NB}m`, s: `${CM.nom}, ${CM.quand}${ok(CM.habitude) ? ` · d’habitude ${m1(CM.habitude)} m` : ''}` },
      R.length > 0 && { l: 'Côtes au-dessus d’habitude', v: `${nHab} sur ${R.length}`, c: nHab ? ORANGE : null, s: 'sur les prochaines 24 h' },
      SP.length > 0 && { l: 'Spots en grosse mer ou dangereux', v: `${nGros} sur ${SP.length}`, c: nGros ? ROUGE : null, s: 'en ce moment' },
      t1 && { l: 'Plus forte tempête en mer', v: `${m1(t1.hs)}${NB}m`, s: `${t1.ou}, ${t1.quand}` }];
    // spots : ceux de surf par défaut ; la recherche porte sur tous les spots (plages et ports compris)
    const s = slug(q), liste = s ? SP.filter(x => slug(x.nom + ' ' + (x.ou || '')).includes(s)) : SP.filter(x => x.type === 'surf');
    const pas = (t, c) => { const [bg, fg] = NOTE[t] || ['#EFEAE2', INK]; return html`<span class="st-niv" style=${`background:${bg};color:${fg}`}>${t}</span>`; };
    const ls = liste.map(x => { const m = x.maintenant || {}, b = x.meilleur || {}, best = b.txt ? `${b.txt}${ok(b.h) ? ` · ${m1(b.h)} m` : ''}` : html`<span class="vg-ou">pas de bon créneau</span>`;
      const l = [html`${x.nom}${!mob && x.ou ? html` <span class="vg-ou">· ${x.ou}</span>` : ''}`, ok(m.h) ? `${m1(m.h)}${NB}m` : '—', ok(m.p) ? `${Math.round(m.p)}${NB}s` : '—', m.dir_txt || '—', ok(m.vent) ? `${Math.round(m.vent)}${NB}km/h ${m.vent_dir_txt || ''}` : '—', x.note ? pas(x.note) : '—', best];
      return mob ? [l[0], l[1], l[5], best] : l; });
    const tetesS = mob ? ['Spot', 'Vagues', 'État', 'Meilleur moment'] : ['Spot', 'Vagues', 'Période', 'Houle de', 'Vent', 'État', 'Meilleur moment (3 jours)'], alS = mob ? ['l', 'r', 'l', 'l'] : ['l', 'r', 'r', 'r', 'r', 'l', 'l'];
    const find = html`<label class="st-find">${ICO('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 15)}<input type="search" value=${q} placeholder="Ton spot, ta plage ou ton port" aria-label="Chercher un spot, une plage ou un port" onInput=${e => setQ(e.target.value)}/></label>`;
    const lr = R.map(r => { const rp = r.rapport, c = !ok(rp) ? MU : rp >= 1.5 ? ROUGE : rp >= 1 ? ORANGE : MU, rap = ok(rp) ? html`<b style=${`color:${c}`}>${m1(rp)}×</b>` : '—', q5 = (r.quand || '').replace('dans la nuit de ', 'nuit de ');
      return mob ? [r.nom, ok(r.maintenant) ? `${m1(r.maintenant)} m` : '—', ok(r.max5j) ? `${m1(r.max5j)} m` : '—', rap]
        : [r.nom, ok(r.maintenant) ? `${m1(r.maintenant)}${NB}m` : '—', ok(r.max24) ? `${m1(r.max24)}${NB}m` : '—', ok(r.max5j) ? html`${m1(r.max5j)}${NB}m <span class="vg-ou">· ${q5}</span>` : '—', ok(r.habitude) ? `${m1(r.habitude)}${NB}m` : '—', rap]; });
    const lt = TP.map(t => [MAJ(t.ou), html`<b>${m1(t.hs)}${NB}m</b>`, t.quand || '—', ok(t.dist_france_km) ? `${ent(Math.round(t.dist_france_km / 10) * 10)}${NB}km` : '—']);
    const pr = J.run ? paris(pt(J.run)) : null;
    const sousC = 'Plus hautes vagues près de chaque côte, toutes les 3 heures (hauteur significative, en mètres)';
    const t0 = R.length && J.maintenant ? J.maintenant : null;
    const q4 = [['Qu’appelle-t-on « hauteur des vagues » ?', 'La hauteur moyenne du tiers des plus grosses vagues (hauteur significative). Certaines vagues isolées peuvent être deux fois plus hautes.'],
      ['Houle ou mer du vent ?', 'La houle vient de loin, avec des vagues régulières et espacées (longue période, plus de 10 s) : idéale pour surfer. La mer du vent est levée par le vent local : courte, désordonnée.'],
      ['Comment lire l’état d’un spot ?', 'Calme : moins de 0,5 m. Belle houle : vagues rangées, bonne période. Mer agitée : vagues courtes. Grosse mer, dangereux : au-delà de 2,5 à 4 m selon le spot, baignade et sorties déconseillées.'],
      ['D’où viennent les données ?', 'Cartes et tempêtes : modèle NOAA GFS-Wave (WAVEWATCH III). Spots : Open-Meteo (modèles Météo-France, ECMWF, DWD). « D’habitude » : réanalyse ERA5, 1991-2020.']];
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Vagues</h1><p class="st-mu">Hauteur des vagues et houle · modèle NOAA GFS-Wave${pr ? ` du ${pr.d} ${pr.m} à ${pr.h} h` : ''}, spots Open-Meteo · mis à jour toutes les 6 h</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${t0 && html`<${StBloc} titre="Les 5 prochains jours, côte par côte" sous=${sousC} droite=${html`<button type="button" class="vg-agr" onClick=${() => setPl(true)}>${ICO('<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', 15)}${mob ? 'Agrandir' : 'Agrandir le graphique'}</button>`}><${Cotes} R=${R} t0=${t0} mob=${mob}/></${StBloc}>`}
      ${t0 && pl && html`<${SvPlein} titre="Les 5 prochains jours, côte par côte" close=${() => setPl(false)}><p class="st-mu">${sousC}</p><${Cotes} R=${R} t0=${t0} mob=${mob} big=${true}/></${SvPlein}>`}
      ${SP.length > 0 && html`<${StBloc} titre=${s ? 'Spots trouvés' : 'Spots de surf'} sous="En ce moment, et le meilleur créneau des 3 prochains jours (8 h - 18 h)" droite=${html`<div class="vg-sp">${find}</div>`}>${ls.length ? html`<div class="vg-sp"><${StTab} tetes=${tetesS} lignes=${ls} al=${alS}/></div>` : html`<p class="st-mu">Aucun spot ne correspond.</p>`}</${StBloc}>`}
      <div class="st-2 vg-2">${R.length > 0 && html`<div class="vg-a"><${StBloc} titre="Par côte" sous=${`« D’habitude » : plus haute vague d’une journée de ${J.date ? paris(Date.parse(J.date + 'T12:00:00Z')).m : 'ce mois'}, médiane 1991-2020`}><${StTab} tetes=${mob ? ['Côte', 'Maint.', 'Max 5 j', 'Rapport'] : ['Côte', 'Maint.', 'Max 24 h', 'Max 5 jours', 'D’habitude', 'Rapport']} lignes=${lr}/></${StBloc}></div>`}
        ${TP.length > 0 && html`<div class="vg-b"><${StBloc} titre="Tempêtes en mer" sous="Creux de 7 m et plus prévus sur 5 jours dans l’Atlantique Nord"><${StTab} tetes=${['Où', 'Vagues', 'Quand', mob ? 'Distance' : 'Distance de la France']} lignes=${lt}/></${StBloc}></div>`}</div>
      <${StComp} q=${q4}/>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
