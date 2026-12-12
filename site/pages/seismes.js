// page de suivi « Séismes et volcans » (#seismes), données de la branche seismes : d/seismes/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).seismes = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const d1 = v => ok(v) ? fr((+v).toFixed(1)) : '—';
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const useW = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current || !window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const magC = m => m >= 7 ? '#8E1B2E' : m >= 6 ? '#D9472B' : m >= 5 ? '#F08A3C' : m >= 4 ? '#F6C35A' : '#E8E1D4';
  const mag = m => ok(m) ? html`<span class="st-niv" style=${`background:${magC(m)};color:${m >= 6 ? '#fff' : '#13224A'}`}>${d1(m)}</span>` : '—';
  const etatV = x => x.etat ? String(x.etat) : x.agitation ? 'en agitation' : 'en éruption';
  const agite = x => /agit/i.test(etatV(x)), calmeC = e => /calme|normal/i.test(e) ? '#2E8B57' : /agit|vigil|surveill/i.test(e) ? '#E8962E' : '#C4322B';
  // séisme hors de France : champ explicite si le pipeline le donne, sinon rien
  const horsF = s => s.en_france === false || s.hors_france === true || s.france === false;
  const CSS = `.se-bar{background:#0E1A33;color:#fff;font-size:12px;padding:8px 14px 9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;border-radius:0 0 14px 14px;margin-top:-1px}.se-bar .se-pos{margin-left:auto;color:#D6DEEA}.se-lg{display:inline-flex;flex-wrap:wrap;gap:3px 12px}.se-lg span{display:inline-flex;align-items:center;gap:5px}.se-lg i{display:block;width:9px;height:9px;border-radius:50%}.se-lt{color:#D6DEEA}
.se-tw .st-tab th:nth-child(3),.se-tw .st-tab td:nth-child(3){padding-left:14px}.se-cb .st-cw{border-bottom-left-radius:0;border-bottom-right-radius:0}
.st-nom.st-sq{background:rgba(14,26,51,.8);border-radius:6px;padding:2px 7px;transform:translate(9px,-50%);font-size:12px}
.st-nom.st-vx,.st-nom.st-vxa{font-size:0;width:0;height:0;padding:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid #FF6A3D;filter:drop-shadow(0 0 1.5px rgba(0,0,0,.9))}.st-nom.st-vxa{border-bottom-color:#F6C35A}
.st-nom.st-vn::before,.st-nom.st-vna::before,.se-tri::before{content:"";display:inline-block;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid #FF6A3D;margin-right:5px;vertical-align:-1px}.st-nom.st-vna::before,.se-tri.se-a::before{border-bottom-color:#F6C35A}.st-nom.st-vn,.st-nom.st-vna{transform:translate(-6px,-60%);font-size:11.5px}
.se-histo svg{display:block}.se-row{display:flex;gap:16px;align-items:stretch}.se-row>*{flex:1;min-width:0}.se-row>.se-l{flex:1.5}.se-row2{align-items:flex-start}.se-row2>.se-l{flex:1.2}
.se-ab{margin:10px 0 14px}.se-ab div:first-child{display:flex;justify-content:space-between;gap:10px;font-size:13px}.se-ab .se-tr{position:relative;height:12px;background:#F1EEE8;border-radius:6px;margin-top:6px}.se-ab .se-tr i{position:absolute;left:0;top:0;bottom:0;background:#E0703A;border-radius:6px}.se-ab .se-tr b{position:absolute;top:-3px;bottom:-3px;width:2px;background:#13224A}
.se-mu{color:#5B6680}.se-p{margin:0;font-size:12.5px;color:#5B6680}.se-pf{margin:10px 0 0;font-size:13px}.se-hf{color:#5B6680;font-size:12px;white-space:nowrap}.se-h{color:#5B6680;font-size:12.5px;font-weight:400}
.se-ch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.se-ch>span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.se-ch i{display:block;width:8px;height:8px;border-radius:50%}.se-ch em{font-style:normal;color:#5B6680}
.se-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}
.se-ech{display:block;max-width:560px;margin-top:8px}.se-ech>span{display:flex;align-items:center;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;font-size:13px}.se-av{margin:0;font-size:13px;color:#8A4B0F;background:#FFF4E0;border:1px solid #F5D9A8;border-radius:10px;padding:8px 12px}
@media (max-width:899px){.se-row{flex-direction:column;gap:14px}.se-row>*{width:100%;box-sizing:border-box}.se-bar{border-radius:0 0 10px 10px}.se-bar .se-pos{margin-left:0}.se-tw .st-tab{min-width:560px}.se-tw .st-tab th,.se-tw .st-tab td{padding-right:8px}}`;
  const css = () => { if (!document.getElementById('css-seismes')) { const s = document.createElement('style'); s.id = 'css-seismes'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };
  const txt = v => typeof v === 'string' ? v : v && (v.txt || v.texte || v.mot || v.phrase) || '';

  function Histo({ jours, hab, mob }) {
    const [r, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? 170 : 200, pl = 30, pr = 8, pt = 8, pb = 22, n = jours.length;
    const top = Math.max(1, ...jours.map(d => d.n || 0), hab || 0) * 1.15, bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (top - v) / top, pas = top > 60 ? 20 : top > 25 ? 10 : 5, gr = [];
    for (let v = 0; v <= top; v += pas) gr.push(v);
    return html`<div class="se-histo" ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Nombre de séismes de magnitude 4,5 ou plus par jour, les 30 derniers jours">
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${pl - 5} y=${Y(v) + 4} text-anchor="end" font-size="10.5" fill="#5B6680">${v}</text>`)}
      ${jours.map((d, i) => { const x = pl + i * bw, h = (H - pt - pb) * (d.n || 0) / top, der = i === n - 1, m = d.max || 0, c = der ? '#CFC6B5' : m >= 6 ? '#D9472B' : m >= 5.5 ? '#F08A3C' : '#F6C35A';
        const st = mob ? 7 : 5, lab = ((i % st === 0 && n - 1 - i >= st * .6) || der) && (der ? 'auj.' : `${+d.d.slice(8, 10)} ${MOISA[+d.d.slice(5, 7) - 1]}`);
        return html`<rect x=${x + 1.5} y=${H - pb - h} width=${Math.max(1, bw - 3)} height=${h} rx="2" fill=${c}><title>${d.d} : ${d.n} séisme${d.n > 1 ? 's' : ''}${ok(d.max) ? `, le plus fort ${d1(d.max)}` : ''}</title></rect>${lab && html`<text x=${x + bw / 2} y=${H - 6} text-anchor=${der ? 'end' : 'middle'} font-size="10.5" fill="#5B6680">${lab}</text>`}`; })}
      ${ok(hab) && html`<line x1=${pl} x2=${W - pr} y1=${Y(hab)} y2=${Y(hab)} stroke="#13224A" stroke-opacity=".6" stroke-dasharray="4 3"/><text x=${W - pr} y=${Y(hab) - 4} text-anchor="end" font-size="10.5" fill="#5B6680" paint-order="stroke" stroke="#fff" stroke-width="3">d’habitude : ${d1(hab)} par jour</text>`}</svg>`}</div>`;
  }
  const Barre = ({ lab, v, h }) => { const mx = Math.max(v, h, 1) * 1.15; return html`<div class="se-ab"><div><b>${lab}</b><span><b>${v}</b> <span class="se-mu">· ${d1(h)} par an d’habitude</span></span></div><div class="se-tr"><i style=${`width:${100 * v / mx}%`}></i><b style=${`left:${100 * h / mx}%`}></b></div></div>`; };

  return function Seismes() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [z, setZ] = useState('monde'), [vm, setVm] = useState(false), [noms, setNoms] = useState(false), [volc, setVolc] = useState(false), [toutS, setToutS] = useState(false), [toutV, setToutV] = useState(false);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Séismes et volcans · Embellie'; document.body.classList.add('ocean'); E.charge('seismes').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des séismes ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des séismes…</p></main>`;
    const M = J.monde || {}, F = J.france || {}, V = J.volcans || {}, P = J.pedago || {}, OM = F.outremer || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('seismes', f) + v;
    const zones = [['monde', 'Monde', M], ['france', 'France', F], ...Object.keys(OM).map(k => [k, OM[k].nom || k, OM[k]])].filter(x => x[2] && x[2].carte);
    const Z = (zones.find(x => x[0] === z) || zones[0] || [])[2] || {}, zk = (zones.find(x => x[2] === Z) || ['monde'])[0], vmode = vm && zk === 'monde';
    const VL = (V.liste || []).filter(x => x && x.nom), go = k => { setZ(k); if (k !== 'monde') setVm(false); scrollTo({ top: 0, behavior: 'smooth' }); };
    // ce qu'on pose sur la carte
    const fortsS = (Z.seismes || []).filter(s => ok(s.x) && ok(s.y) && ok(s.m)).sort((a, b) => b.m - a.m).slice(0, 8);
    const nomsL = [...(noms && !vmode ? (Z.etiq ? Z.etiq.filter(e => ok(e.x) && ok(e.y)).map(e => ({ x: e.x * 100, y: e.y * 100, nom: e.nom })) : fortsS.map(s => ({ x: s.x * 100, y: s.y * 100, nom: `${s.court || s.lieu || ''} ${d1(s.m)}`.trim(), type: 'sq' }))) : []),
      ...((vmode || (volc && zk === 'monde')) ? VL.filter(x => ok(x.x) && ok(x.y)).map(x => ({ x: x.x * 100, y: x.y * 100, nom: x.nom, type: (vmode && noms ? 'vn' : 'vx') + (agite(x) ? 'a' : '') })) : [])];
    const hm = J.maj ? J.maj.slice(11, 16).replace(':', ' h ') : '', AGE = (P.couleurs || []).filter(c => c.age < 3);
    const leg = html`${!vmode && AGE.length > 0 && html`<span class="se-lg">${AGE.map(c => html`<span><i style=${`background:${c.c}`}></i>${c.mot}</span>`)}</span>`}
      ${(vmode || (volc && zk === 'monde')) && html`<span class="se-lg"><span class="se-tri">en éruption</span><span class="se-tri se-a">en agitation</span></span>`}
      <span class="se-lt">Taille du cercle : magnitude${zk === 'monde' ? ' · traits ambre : limites des plaques' : ''}</span><span class="se-pos">${zk === 'monde' ? 'Magnitude 4,5 et plus · ' : ''}mis à jour à ${hm} UTC</span>`;
    const taille = Z.taille || [2, 1], ratio = taille[1] / taille[0], zn = (zones.find(x => x[0] === zk) || [])[1] || '';
    const carte = Z.carte ? html`<div class="se-cb"><${StCarte} key=${zk} src=${url(Z.carte)} srcHd=${Z.carte_hd ? url(Z.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${ratio > .8 ? 640 : 560} titre=${`Séismes : ${zn}`}
      alt=${vmode ? 'Carte du monde des volcans en éruption et des séismes des 7 derniers jours' : `Carte des séismes des derniers jours, ${zn}`} toggles=${[{ lab: 'Noms', on: noms, set: setNoms }, ...(zk === 'monde' && !vmode ? [{ lab: 'Volcans', on: volc, set: setVolc }] : [])]} noms=${nomsL}/><div class="se-bar">${leg}</div></div>` : html`<p class="oc-err">Pas de carte pour l’instant.</p>`;
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Zone', items: zones.map(([k, n]) => ({ lab: n, on: zk === k, set: () => { setZ(k); if (k !== 'monde') setVm(false); } })) },
      { t: 'Carte', fort: true, items: [{ lab: 'Séismes des 7 derniers jours', on: !vmode, set: () => setVm(false) }, ...(VL.length && zones.some(x => x[0] === 'monde') ? [{ lab: 'Volcans en éruption', on: vmode, set: () => { setZ('monde'); setVm(true); } }] : [])] }]}
      date=${html`<${StDate} lab=${`${+J.date.slice(8, 10)} ${MOISA[+J.date.slice(5, 7) - 1]} ${J.date.slice(0, 4)}`}/>`}/>`;
    // chiffres
    const pjM = M.plus_fort_jour, psM = M.plus_fort_semaine, pjF = F.plus_fort_jour, psF = F.plus_fort_semaine;
    const pf = (l, s, rougeSi) => s && ok(s.m) && { l, v: `M${NB}${d1(s.m)}`, c: s.m >= rougeSi ? '#C4322B' : null, s: [s.lieu, s.quand].filter(Boolean).join(', ') };
    const peu = (n, h) => ok(h) && n < h * .8 ? '#2563C9' : null;
    const chiffres = zk === 'monde' ? [M.jour && { l: 'Séismes forts en 24 h', v: String(M.jour.n), c: peu(M.jour.n, M.jour.hab), s: `magnitude 4,5 et plus${ok(M.jour.hab) ? ` · ${d1(M.jour.hab)} d’habitude` : ''}` },
      M.semaine && { l: 'Cette semaine', v: String(M.semaine.n), c: peu(M.semaine.n, M.semaine.hab), s: ok(M.semaine.hab) ? `${ent(M.semaine.hab)} d’habitude` : 'magnitude 4,5 et plus' },
      pf('Le plus fort du jour', pjM, 6), pf('Le plus fort de la semaine', psM, 6),
      F.semaine && { l: 'France cette semaine', v: String(F.semaine.n), s: `magnitude 2 et plus${ok(F.semaine.hab) ? ` · ${d1(F.semaine.hab)} d’habitude` : ''}` }]
      : [zk !== 'france' && { l: `Séismes ${zn === 'La Réunion' ? 'à La Réunion' : zn === 'Antilles' ? 'aux Antilles' : zn}`, v: String((Z.seismes || []).length), s: `${(Z.ressentis || []).length} ressenti${(Z.ressentis || []).length > 1 ? 's' : ''} · données EMSC` },
      F.jour && { l: 'France en 24 h', v: String(F.jour.n), s: 'séismes enregistrés' }, F.semaine && { l: 'France cette semaine', v: String(F.semaine.n), s: ok(F.semaine.hab) ? `${d1(F.semaine.hab)} d’habitude` : '' },
      pf('Le plus fort du jour en France', pjF, 4), zk === 'france' && pf('Le plus fort de la semaine en France', psF, 4),
      { l: 'Probablement ressentis', v: String((F.ressentis || []).length), s: 'en France, ces derniers jours' }];
    // tableaux
    const S = (M.seismes || []).slice().sort((a, b) => String(b.t).localeCompare(String(a.t))), Sv = toutS ? S : S.slice(0, 10);
    const lignesM = Sv.map(s => [s.quand || '—', mag(s.m), s.lieu || s.court || '—', ok(s.prof) ? html`${ent(s.prof)}${NB}km <span class="se-h">· ${s.prof_mot || ''}</span>` : '—']);
    const SF = (zk !== 'monde' && zk !== 'france' ? Z.seismes || [] : F.seismes || []).slice(0, 10);
    const lignesF = SF.map(s => [s.quand || '—', mag(s.m), s.lieu || s.court || '—', s.ressenti ? html`<span class="st-niv" style="background:#F6C35A;color:#13224A">probablement ressenti</span>` : horsF(s) ? html`<span class="se-hf">${s.pays || 'hors France'}</span>` : '']);
    const erup = VL.filter(x => !agite(x)), agit = VL.filter(agite), nouv = VL.filter(x => x.nouveau);
    const ordV = [...nouv, ...erup.filter(x => !x.nouveau), ...agit.filter(x => !x.nouveau)], Vv = toutV ? ordV : ordV.slice(0, 9);
    const depuis = x => x.depuis && /^\d{4}-\d\d/.test(x.depuis) ? `depuis ${MOISA[+x.depuis.slice(5, 7) - 1]} ${x.depuis.slice(0, 4)}` : '';
    const lignesV = Vv.map(x => [x.nom, x.pays || '—', html`${x.nouveau && html`<span class="st-niv" style="background:#F08A3C;color:#fff;margin-right:6px">nouveau</span>`}${agite(x) ? html`<span class="se-mu">${etatV(x)}</span>` : depuis(x) || (x.nouveau ? '' : etatV(x))}`]);
    const VF = (V.france || []).filter(x => x && x.nom);
    const H = (J.histoire || []).filter(h => h && h.date).sort((a, b) => b.date.localeCompare(a.date));
    const lignesH = H.map(h => [h.date.split('-').reverse().join('/'), h.lieu || '—', mag(h.m), html`<span class="se-h">${h.txt || ''}</span>`]);
    const A = M.annee || {}, FA = F.annee || {};
    const comprendre = [P.magnitude && ['Qu’est-ce que la magnitude ?', html`${P.magnitude}${(P.echelle || []).length > 0 && html`<span class="se-ech">${P.echelle.map(e => html`<span>${mag(e.m)}<span class="se-mu">${e.mot}</span></span>`)}</span>`}`],
      P.profondeur && ['Pourquoi la profondeur compte ?', P.profondeur], P.ressenti && ['À partir de quand ressent-on un séisme en France ?', P.ressenti], J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const av = J.avertissements ? [].concat(J.avertissements).map(txt).filter(Boolean) : [];
    const blocF = html`<${StBloc} titre=${zk !== 'monde' && zk !== 'france' ? `${zn} : derniers séismes` : 'En France et autour'} sous=${zk !== 'monde' && zk !== 'france' ? 'Les plus récents d’abord · données EMSC' : F.phrase} droite=${zk === 'monde' && zones.some(x => x[0] === 'france') ? html`<button type="button" class="se-bt" onClick=${() => go('france')}>Voir la carte de France</button>` : null}>
      ${lignesF.length ? html`<div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', '']} al=${['l', 'l', 'l', 'r']} lignes=${lignesF}/></div>` : html`<p class="se-p">Aucun séisme récent dans les données.</p>`}</${StBloc}>`;
    const blocV = VL.length > 0 && html`<${StBloc} titre="Volcans" sous=${`${ok(V.n_eruption) ? V.n_eruption : erup.length} volcans en éruption${(ok(V.n_agitation) ? V.n_agitation : agit.length) ? ` et ${ok(V.n_agitation) ? V.n_agitation : agit.length} en agitation` : ''} dans le monde${VF.length ? ' · en haut, les volcans français' : ''}`} droite=${ordV.length > 9 ? html`<button type="button" class="se-bt" onClick=${() => setToutV(!toutV)}>${toutV ? 'Voir moins' : `Voir les ${ordV.length}`}</button>` : null}>
      ${VF.length > 0 && html`<div class="se-ch">${VF.map(x => html`<span><i style=${`background:${calmeC(x.etat || '')}`}></i>${x.nom} <em>${[x.ou, x.etat].filter(Boolean).join(' · ')}</em></span>`)}</div>`}
      <${StTab} tetes=${['Volcan', 'Pays', 'État']} al=${['l', 'l', 'r']} lignes=${lignesV}/></${StBloc}>`;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Séismes et volcans</h1><p class="st-mu">Tremblements de terre et éruptions · données USGS, RéNaSS, EMSC et Smithsonian du ${dateL(J.date)}</p></div>
      ${av.map(a => html`<p class="se-av">${a}</p>`)}
      <div class="st-top st-topo">${menu}<div class="st-main"><div class="st-cbox">${carte}</div><${StChiffres} items=${chiffres}/></div></div>
      <div class="se-row">${(M.jours30 || []).length > 1 && html`<div class="se-l"><${StBloc} titre="Les 30 derniers jours" sous="Séismes de magnitude 4,5 ou plus par jour dans le monde · couleur : le plus fort du jour (jaune < 5,5, orange ≥ 5,5, rouge ≥ 6) · aujourd’hui en cours"><${Histo} jours=${M.jours30} hab=${M.jour && M.jour.hab} mob=${mob}/></${StBloc}></div>`}
        ${ok(A.m6) && html`<div><${StBloc} titre="Depuis le 1er janvier" sous="Dans le monde, comparé à une année habituelle"><${Barre} lab="Séismes de magnitude 6 ou plus" v=${A.m6} h=${A.m6_hab}/>${ok(A.m7) && html`<${Barre} lab="Séismes de magnitude 7 ou plus" v=${A.m7} h=${A.m7_hab}/>`}
          <p class="se-p">Trait foncé : la moyenne 2001-2025 sur une année entière${ok(A.jour_annee) ? ` ; nous sommes au ${A.jour_annee}ᵉ jour de l’année` : ''}.</p>${ok(FA.m3) && html`<p class="se-pf"><b>France :</b> ${FA.m3} séismes de magnitude 3 ou plus cette année${ok(FA.m3_hab) ? html` <span class="se-mu">· ${d1(FA.m3_hab)} par an d’habitude</span>` : ''}</p>`}</${StBloc}></div>`}</div>
      ${S.length > 0 && html`<${StBloc} titre="Derniers séismes forts dans le monde" sous="Magnitude 4,5 et plus, les plus récents d’abord" droite=${S.length > 10 ? html`<button type="button" class="se-bt" onClick=${() => setToutS(!toutS)}>${toutS ? 'Voir moins' : `Voir les ${S.length} de la semaine`}</button>` : null}><div class="se-tw"><${StTab} tetes=${['Quand', 'Magnitude', 'Où', 'Profondeur']} al=${['l', 'l', 'l', 'r']} lignes=${lignesM}/></div></${StBloc}>`}
      <div class="se-row se-row2"><div class="se-l">${blocF}</div>${blocV && html`<div>${blocV}</div>`}</div>
      ${lignesH.length > 0 && html`<${StBloc} titre="Grands séismes en France" sous="Métropole et outre-mer"><div class="se-tw"><${StTab} tetes=${['Date', 'Lieu', 'Magnitude', '']} al=${['l', 'l', 'l', 'l']} lignes=${lignesH}/></div></${StBloc}>`}
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
