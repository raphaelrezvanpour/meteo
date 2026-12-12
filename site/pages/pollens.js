// page de suivi « Pollens » (#pollens), données de la branche pollens : d/pollens/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).pollens = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const LI = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const useW = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current || !window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], JS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  const ALL = { fort: '#E0703A', moyen: '#E8B84A', faible: '#9CC27A' }, ALLT = { fort: 'très allergisant', moyen: 'assez allergisant', faible: 'peu allergisant' };
  const OU = s => String(s || '').replace(/^surtout /, '').replace('au nord de la Loire et dans l’Est', 'Nord et Est').replace('dans la vallée du Rhône et le Centre', 'Rhône, Centre').replace(/^(dans le|autour de la) /, '').replace(/^Méditerranée$/, 'Méditerranée');
  const CSS = `.pl-lg{display:flex;gap:1px}.pl-lg span{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px}.pl-lg i{display:block;width:44px;height:8px}
.pl-cl{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#5B6680;margin-bottom:6px}.pl-cl span{display:flex;align-items:center;gap:6px}.pl-cl i{display:block;width:18px;height:9px;border-radius:3px}.pl-cl .pl-pic{width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #5B6680}
.pl-vide{font-size:11.5px;color:#FFC07A;max-width:240px}.pl-cal{width:100%;overflow:hidden}.pl-cal svg{display:block}.pl-ty{font-weight:400;color:#5B6680}.pl-moreb{margin-top:10px;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:7px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
@media (max-width:899px){.pl-lg i{width:34px}.pl-tw .st-tab{min-width:640px}.pl-tw .st-tab th,.pl-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-pollens')) { const s = document.createElement('style'); s.id = 'css-pollens'; s.textContent = CSS; document.head.appendChild(s); } };
  // jour de l'année (0 = 1er janvier) pour une date « MM-JJ »
  const jda = (an, md) => { const [m, d] = String(md).split('-').map(Number); return (Date.UTC(an, m - 1, d) - Date.UTC(an, 0, 1)) / 864e5; };

  function Calendrier({ ps, date, mob }) {
    const [r, W0] = useW(), W = Math.max(300, W0 || 0), an = +date.slice(0, 4), nj = (an % 4 === 0 && an % 100) || an % 400 === 0 ? 366 : 365;
    const pl = mob ? 86 : W < 900 ? 150 : 210, pr = 10, pt = 22, rh = mob ? 24 : 29, H = pt + ps.length * rh + 26;
    const X = d => pl + (W - pl - pr) * d / nj, xt = X(jda(an, date.slice(5)));
    return html`<div class="pl-cal" ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Calendrier des saisons de pollens, plante par plante">
      ${MOIS.map((m, k) => { const x0 = X(jda(an, `${k + 1}-01`)), x1 = k < 11 ? X(jda(an, `${k + 2}-01`)) : W - pr; return html`${k % 2 === 0 && html`<rect x=${x0} y=${pt} width=${x1 - x0} height=${H - pt - 26} fill="#F7F5F1"/>`}<text x=${(x0 + x1) / 2} y=${pt - 7} text-anchor="middle" font-size="11" fill="#5B6680">${mob ? m[0].toUpperCase() : m}</text>`; })}
      ${ps.map((p, i) => { const y = pt + i * rh, d0 = jda(an, p.debut), d1 = jda(an, p.fin), pm = ok(p.pic) ? jda(an, `${p.pic}-15`) : null, c = ALL[p.allerg] || '#C9C2B4';
        return html`<text x="6" y=${y + rh / 2 + 4} font-size=${mob ? 12 : 13} font-weight="600" fill="#13224A">${p.nom}</text>${!mob && html`<text x=${W < 900 ? 78 : 92} y=${y + rh / 2 + 4} font-size="11.5" fill="#5B6680">${OU(p.ou)}</text>`}
          ${isFinite(d0) && isFinite(d1) && (d1 >= d0 ? html`<rect x=${X(d0)} y=${y + rh * .22} width=${Math.max(2, X(d1) - X(d0))} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"><title>${p.nom} : ${ALLT[p.allerg] || ''}</title></rect>`
            : html`<rect x=${X(d0)} y=${y + rh * .22} width=${X(nj) - X(d0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/><rect x=${X(0)} y=${y + rh * .22} width=${X(d1) - X(0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/>`)}
          ${pm != null && ((d1 >= d0 && pm >= d0 && pm <= d1) || (d1 < d0 && (pm >= d0 || pm <= d1))) && html`<circle cx=${X(pm)} cy=${y + rh / 2} r="3.2" fill="#fff"/>`}`; })}
      <line x1=${xt} x2=${xt} y1=${pt - 2} y2=${H - 8} stroke="#13224A" stroke-width="1.6"/><text x=${xt - 5 < 120 ? xt + 5 : xt - 5} y=${H - 6} text-anchor=${xt - 5 < 120 ? 'start' : 'end'} font-size="11.5" font-weight="700" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">aujourd’hui</text></svg>`}</div>`;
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
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Plante', items: [{ lab: 'Toutes les plantes', on: !P, set: () => setPk('toutes') }, ...ks.map(k => ({ lab: PL[k].nom, on: pk === k, set: () => setPk(k) }))] },
      { t: 'Carte', fort: true, items: [{ lab: 'Niveau du jour', on: !enAnim, set: () => setAnim(false) }, ...(fr0.length > 1 ? [{ lab: 'Animation 4 jours', on: enAnim, set: () => { setAnim(true); setAuto(a => a + 1); } }] : [])] }]}
      date=${html`<${StDate} lab=${enAnim ? fr0[ia].lab : nomJ(cartes[dd]) || '—'} prev=${enAnim ? (ia > 0 ? () => setI(ia - 1) : null) : dd > 0 ? () => setD(dd - 1) : null} next=${enAnim ? (ia < fr0.length - 1 ? () => setI(ia + 1) : null) : dd < nd - 1 ? () => setD(dd + 1) : null}/>`}/>`;
    const quand = enAnim ? fr0[ia].lab : nomJ(cartes[dd]);
    const carteH = carte ? html`<${StCarte} key=${pk + (enAnim ? 'a' : 'j')} src=${url(carte.f)} srcHd=${!enAnim && dd === 0 && src0.carte_hd ? url(src0.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${620} titre=${`Pollens : ${P ? P.nom.toLowerCase() : 'toutes les plantes'}`}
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
      ${ks.length > 0 && html`<${StBloc} titre="Les 4 prochains jours, plante par plante" sous=${`Niveau le plus haut parmi les ${VI.length} villes, chaque jour`}><div class="pl-tw"><${StTab} tetes=${['Plante', ...jours.map(capJ), mob ? 'Max. auj.' : 'Maximum aujourd’hui', mob ? 'Villes ≥ moyen' : 'Villes en moyen ou plus']} al=${['l', ...jours.map(() => 'l'), 'r', 'r']} lignes=${prev}/></div></${StBloc}>`}
      ${VI.length > 0 && html`<${StBloc} titre="Par ville" sous="Aujourd’hui, niveau de chaque plante" droite=${html`<label class="st-find">${LI('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 16)}<input type="search" placeholder="Ta ville" aria-label="Chercher une ville" value=${q} onInput=${e => setQ(e.target.value)}/></label>`}>
        ${vf.length ? html`<div class="pl-tw"><${StTab} tetes=${['Ville', ...ks.map(k => PL[k].nom)]} al=${['l', ...ks.map(() => 'l')]} lignes=${vf.map(vl => [vl.nom, ...ks.map(k => pill(nivVP(vl, k)))])}/></div>` : html`<p class="st-mu">Aucune des ${VI.length} villes suivies ne correspond.</p>`}
        ${!nq && VI.length > 10 && html`<button type="button" class="pl-moreb" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir les ${VI.length} villes`}</button>`}</${StBloc}>`}
      <${StComp} q=${comp}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
