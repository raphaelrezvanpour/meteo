// page de suivi « Cyclones tropicaux » (#cyclones), données de la branche cyclones : d/cyclones/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).cyclones = E => {
  const { html, useState, useEffect, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp, SvAnnee } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const d1 = v => ok(v) ? fr(Math.round(+v * 10) / 10) : '—';
  const aceF = v => ok(v) && Math.abs(v) < 100 ? d1(v) : ent(v);
  const rang = n => n === 1 ? '1ᵉʳ' : `${n}ᵉ`;
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const ORDRE = ['atl_nord', 'pac_ne', 'pac_no', 'indien_nord', 'indien_so', 'australie', 'pac_sud'];
  const ETAT = e => !e || e === 'calme' ? '#2E8B57' : /surveill|vigil/.test(e) ? '#E8962E' : '#C4322B';
  const CSS = `.cy-lg{display:flex;flex-wrap:wrap;gap:3px 9px}.cy-lg span{display:inline-flex;align-items:center;gap:5px}.cy-lg i{display:block;width:9px;height:9px;border-radius:50%}
.cy-lt{color:#D6DEEA}.cy-bar{background:#0E1A33;color:#fff;font-size:12px;padding:8px 14px 9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;border-radius:0 0 14px 14px;margin-top:-1px}.cy-bar .cy-pos{margin-left:auto}.cy-cb .st-cw{border-bottom-left-radius:0;border-bottom-right-radius:0}@media (max-width:899px){.cy-bar{border-radius:0 0 10px 10px}.cy-bar .cy-pos{margin-left:0}}.st-nom.st-terr::before{content:"◆ ";color:#FFD45A}.st-nom.st-sys{background:rgba(14,26,51,.8);border-radius:6px;padding:2px 7px;transform:translate(10px,-50%)}
.cy-ch{display:flex;flex-wrap:wrap;gap:6px}.cy-ch span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.cy-ch i{display:block;width:8px;height:8px;border-radius:50%}.cy-ch em{font-style:normal;color:#5B6680}
.cy-sous{display:block;font-weight:400;color:#5B6680;font-size:12px}.cy-mu{color:#5B6680}.cy-cats{display:block;max-width:420px;margin-top:8px}.cy-cats span{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;color:#13224A;font-size:13px}.cy-cats b{font-weight:400;display:flex;align-items:center;gap:8px}.cy-cats i{display:block;width:10px;height:10px;border-radius:50%}
.cy-a{color:inherit;text-decoration:none}.cy-a:hover{text-decoration:underline}
@media (max-width:899px){.cy-tw .st-tab{min-width:640px}.cy-tw .st-tab th,.cy-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-cyclones')) { const s = document.createElement('style'); s.id = 'css-cyclones'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };
  const vers = v => v ? `vers ${/^[aeiouéèo]/i.test(v) ? 'l’' : 'le '}${v}` : '';

  return function Cyclones() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [bk, setBk] = useState('monde'), [noms, setNoms] = useState(false), [ter, setTer] = useState(false), [comp, setComp] = useState(null);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Cyclones tropicaux · Embellie'; document.body.classList.add('ocean'); E.charge('cyclones').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des cyclones ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des cyclones…</p></main>`;
    const M = J.monde || {}, BAS = J.bassins || {}, ordre = ORDRE.filter(k => BAS[k]).concat(Object.keys(BAS).filter(k => !ORDRE.includes(k)));
    const CAT = Object.fromEntries((J.categories || []).map(c => [c.cat, c])), TER = (J.territoires || []).filter(Boolean);
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('cyclones', f) + v;
    const B = bk !== 'monde' && BAS[bk] ? BAS[bk] : null, k = B ? bk : 'monde';
    const ACT = (J.actifs || []).filter(a => a && (!B || a.bassin === k || (B.actifs || []).includes(a.id))).sort((a, b) => (b.vent_kmh || 0) - (a.vent_kmh || 0));
    const C = B || M, taille = C.taille || [2, 1], ratio = taille[1] / taille[0];
    const pX = a => B ? a.xb : a.x, pY = a => B ? a.yb : a.y;
    const nomsL = [...(noms ? ACT.filter(a => ok(pX(a)) && ok(pY(a)) && (!B || a.bassin === k)).map(a => ({ x: pX(a) * 100, y: pY(a) * 100, nom: a.nom, type: 'sys' })) : []),
      ...(ter ? (B ? B.territoires || [] : TER).filter(t => ok(t.x) && ok(t.y)).map(t => ({ x: t.x * 100, y: t.y * 100, nom: t.nom, type: 'terr' })) : [])];
    const pos = J.maj ? paris(Date.parse(J.maj)) : null, hm = J.maj ? J.maj.slice(11, 16).replace(':', ' h ') : '';
    const leg = html`<span class="cy-lg">${(J.categories || []).map(c => html`<span><i style=${`background:${c.couleur}`}></i>${String(c.nom).replace('Catégorie ', 'Cat. ').replace('Dépression tropicale', 'Dépression').replace('Tempête tropicale', 'Tempête')}</span>`)}</span>
      <span class="cy-lt">Pointillés blancs : trajectoire prévue · voile blanc : cône d’incertitude · ◆ territoires français</span>${pos && html`<span class="cy-lt cy-pos">Positions du ${pos.d} ${pos.m} à ${hm} UTC</span>`}`;
    const titreC = B ? B.nom : 'Le monde';
    const carte = C.carte ? html`<div class="cy-cb"><${StCarte} key=${k} src=${url(C.carte)} srcHd=${C.carte_hd ? url(C.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${B ? 600 : 520} titre=${`Cyclones tropicaux : ${titreC.toLowerCase()}`}
      alt=${`Carte des cyclones en cours, ${B ? B.nom : 'monde entier'}, avec trajectoires passées et prévues`} toggles=${[{ lab: mob ? 'Noms' : 'Noms des systèmes', on: noms, set: setNoms }, { lab: mob ? 'Territoires' : 'Territoires français', on: ter, set: setTer }]} noms=${nomsL}/><div class="cy-bar">${leg}</div></div>` : html`<p class="oc-err">Pas de carte pour l’instant.</p>`;
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Bassin', items: [{ lab: 'Monde', on: !B, set: () => setBk('monde') }, ...ordre.map(x => ({ lab: BAS[x].nom, on: k === x, set: () => setBk(x) }))] },
      { t: 'Carte', fort: true, items: [{ lab: 'Trajectoires et cônes', on: true, set: () => {} }] }]} date=${html`<${StDate} lab=${`${+J.date.slice(8, 10)} ${MOISA[+J.date.slice(5, 7) - 1]} ${J.date.slice(0, 4)}`}/>`}/>`;
    // chiffres
    const f = ACT[0], fc = f && CAT[f.cat], terrs = B ? (B.territoires || []).map(t => TER.find(x => x.nom === t.nom) || t) : TER, men = terrs.filter(t => t.etat && t.etat !== 'calme');
    const cp = C.compte || {}, nd = C.normale_a_date || {}, an = +(M.annee || J.date.slice(0, 4)), rg = C.rang_ace;
    const chiffres = [{ l: 'Systèmes en cours', v: String(ACT.length), s: B ? 'dans ce bassin' : 'dans le monde' },
      { l: 'Le plus fort', v: f ? f.nom : 'aucun', c: f ? (f.couleur || (fc && fc.couleur)) : null, s: f ? [ok(f.vent_kmh) ? `${ent(f.vent_kmh)}${NB}km/h` : '', [fc && fc.nom.toLowerCase(), !B && BAS[f.bassin] && BAS[f.bassin].nom].filter(Boolean).join(', ')].filter(Boolean).join(' · ') : '' },
      { l: 'Outre-mer menacé', v: men.length ? `${men.length} territoire${men.length > 1 ? 's' : ''}` : 'aucun territoire', c: men.length ? '#C4322B' : '#2E8B57', s: men.length ? men.map(t => t.nom).join(', ') : `${terrs.length} territoire${terrs.length > 1 ? 's' : ''} suivi${terrs.length > 1 ? 's' : ''}` },
      ok(cp.tempetes) && { l: B ? `Tempêtes nommées, saison ${B.saison || ''}`.trim() : `Tempêtes nommées en ${an}`, v: String(cp.tempetes), s: ok(nd.tempetes) ? `${d1(nd.tempetes)} d’habitude à cette date` : '' },
      ok(cp.ace) && { l: B ? 'Énergie cumulée de la saison' : `Énergie cumulée ${an}`, v: aceF(cp.ace), c: ok(nd.ace) && cp.ace > nd.ace * 1.1 ? '#C4322B' : null, s: [ok(nd.ace) ? `${aceF(nd.ace)} d’habitude` : '', rg && rg[0] ? `${rang(rg[0])} sur ${rg[1]} ans` : ''].filter(Boolean).join(' · ') }];
    // systèmes en cours
    const pill = a => { const c = CAT[a.cat] || {}, t = a.cat === 0 ? 'Tempête' : a.cat === -1 ? 'Dépression' : ok(a.cat) ? `Cat. ${a.cat}` : '—'; return html`<span class="st-niv" style=${`background:${a.couleur || c.couleur || '#ccc'};color:${a.cat >= 4 ? '#fff' : '#13224A'}`}>${t}</span>`; };
    const lignesA = ACT.map(a => { const d = a.dep || {}, mn = (a.menaces || []).map(m => typeof m === 'string' ? m : [m.territoire || m.nom, m.niveau && `(${m.niveau})`].filter(Boolean).join(' ')).filter(Boolean);
      return [a.lien ? html`<a class="cy-a" href=${a.lien} target="_blank" rel="noopener">${a.nom_complet || a.nom}</a>` : a.nom_complet || a.nom, (BAS[a.bassin] || {}).nom || '—', pill(a), ok(a.vent_kmh) ? `${ent(a.vent_kmh)}${NB}km/h` : '—', ok(d.kmh) || d.vers ? [vers(d.vers), ok(d.kmh) ? `${ent(d.kmh)}${NB}km/h` : ''].filter(Boolean).join(' · ') : '—', mn.length ? mn.join(', ') : 'aucun']; });
    // la courbe de l'énergie (en centaines pour garder une grille lisible ; les valeurs affichées restent exactes)
    const cb = M.courbe, cbOk = cb && cb.clim && cb.y && (!cb.debut || cb.debut === '01-01'), s100 = a => (a || []).map(x => ok(x) ? x / 100 : null);
    const c2 = cbOk ? { clim: s100(cb.clim), y: s100(cb.y), pas: cb.pas || 1, ans: Object.fromEntries(Object.entries(cb.ans || {}).map(([y, a]) => [y, s100(a)])) } : null;
    const recA = M.records && M.records.ace ? M.records.ace : cb && cb.record, ys = c2 ? Object.keys(c2.ans).map(Number) : [];
    const cmp = comp || [recA && +recA[0], an - 1].filter((y, i, a) => y && ys.includes(y) && a.indexOf(y) === i);
    // saison par bassin
    const gris = (x, n) => html`<b>${x}</b> <span class="cy-mu">/ ${n}</span>`;
    const lignesB = ordre.map(x => { const b = BAS[x], bc = b.compte || {}, bn = b.normale_a_date || {}, dt = ok(bc.tempetes) && ok(bn.tempetes) ? bc.tempetes - bn.tempetes : 0;
      return [html`<button type="button" class="st-lk" onClick=${() => { setBk(x); scrollTo({ top: 0, behavior: 'smooth' }); }}>${b.nom}</button><span class="cy-sous">${b.sous || ''}</span>`, `${b.saison || ''}${b.en_saison === false ? ' · terminée' : ''}`,
        ok(bc.tempetes) ? html`<b style=${`color:${dt >= 2 ? '#C4322B' : dt <= -2 ? '#2563C9' : '#13224A'}`}>${bc.tempetes}</b> <span class="cy-mu">/ ${d1(bn.tempetes)}</span>` : '—',
        ok(bc.forts) ? gris(bc.forts, d1(bn.forts)) : '—', ok(bc.majeurs) ? gris(bc.majeurs, d1(bn.majeurs)) : '—', ok(bc.ace) ? gris(d1(bc.ace), d1(bn.ace)) : '—', b.rang_ace && b.rang_ace[0] ? `${rang(b.rang_ace[0])} / ${b.rang_ace[1]}` : '—']; });
    const comprendre = [['Comment lit-on la force d’un cyclone ?', html`On utilise l’échelle de Saffir-Simpson, selon le vent moyen le plus fort :<span class="cy-cats">${(J.categories || []).map(c => html`<span><b><i style=${`background:${c.couleur}`}></i>${c.nom}</b><em class="cy-mu" style="font-style:normal">${String(c.kmh).replace(/ et plus$/, '')}${NB}km/h${/ et plus$/.test(c.kmh) ? ' et plus' : ''}</em></span>`)}</span>`],
      ['Qu’est-ce que l’énergie cumulée ?', 'Elle additionne, toutes les 6 heures, le carré du vent maximal de chaque tempête : une saison avec peu de systèmes mais très puissants peut donc dépasser une saison avec beaucoup de petits systèmes.'],
      ['Cyclone, ouragan, typhon : quelle différence ?', 'C’est le même phénomène. On dit ouragan dans l’Atlantique et le Pacifique nord-est, typhon dans le Pacifique nord-ouest et cyclone dans l’océan Indien et le Pacifique sud.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const terMen = TER.some(t => t.etat && t.etat !== 'calme'), phraseB = B && B.phrase;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Cyclones tropicaux</h1><p class="st-mu">Ouragans, typhons et cyclones · données GDACS, NHC et IBTrACS du ${dateL(J.date)}</p></div>
      <div class="st-top st-topo">${menu}<div class="st-main"><div class="st-cbox">${carte}</div><${StChiffres} items=${chiffres}/></div></div>
      ${phraseB && html`<p class="st-mu" style="margin:-4px 0 0;font-size:13.5px">${phraseB}</p>`}
      <${StBloc} titre="Systèmes en cours" sous=${ACT.length ? `Du plus fort au plus faible · positions du ${dateL(J.date)}` : B ? 'Aucun système dans ce bassin en ce moment' : 'Aucun système en ce moment dans le monde'}>
        ${ACT.length > 0 && html`<div class="cy-tw"><${StTab} tetes=${['Système', 'Bassin', 'Force', 'Vent max', 'Déplacement', 'Outre-mer menacé']} al=${['l', 'l', 'l', 'l', 'l', 'l']} lignes=${lignesA}/></div>`}</${StBloc}>
      ${c2 && html`<section class="st-bloc st-an"><${SvAnnee} c=${c2} an=${an} fmt=${(x, ax) => ax ? ent(x * 100) : ent(x * 100) + ' (énergie cumulée)'} unite="Énergie cumulée des cyclones" mob=${mob} comp=${cmp} setComp=${setComp} noms=${recA ? { [recA[0]]: 'record' } : {}}
        sous=${`Énergie cumulée des cyclones, tous les bassins, jour par jour depuis le 1er janvier, chaque année depuis ${ys[0] || 1980}${recA ? ` · record ${recA[0]} (${ent(recA[1])})` : ''}`}/></section>`}
      ${lignesB.length > 0 && html`<${StBloc} titre="La saison par bassin" sous="Depuis le début de la saison · en gris, la moyenne 1991-2020 à la même date"><div class="cy-tw"><${StTab} tetes=${['Bassin', 'Saison', 'Tempêtes', 'dont cyclones', 'dont majeurs', 'Énergie', 'Rang énergie']} al=${['l', 'l', 'r', 'r', 'r', 'r', 'r']} lignes=${lignesB}/></div></${StBloc}>`}
      ${TER.length > 0 && html`<${StBloc} titre="Territoires français" sous=${terMen ? 'Territoires concernés par un système en cours' : 'Aucun territoire menacé par les systèmes en cours'}><div class="cy-ch">${TER.map(t => html`<span title=${t.txt || ''}><i style=${`background:${ETAT(t.etat)}`}></i>${t.nom}<em>${t.etat || '—'}${t.txt ? ` · ${t.txt}` : ''}</em></span>`)}</div></${StBloc}>`}
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
