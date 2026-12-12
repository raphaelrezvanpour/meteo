// Page Aurores et tempêtes solaires (#aurores) : météo de l'espace (NOAA SWPC, GFZ Potsdam, SILSO), sur le modèle des pages de stats
(window.EMB_PAGES = window.EMB_PAGES || {}).aurores = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, MAJ, paris, useMob, StDate, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, stOrd } = E;
  const ok = v => v != null && isFinite(v);
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F', BLEU = '#2563C9';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // couleur d'un Kp : barres (fond) et chiffres (texte lisible sur blanc) ; « 4− » (3,67) compte déjà comme 4
  const kpFond = k => k < 3.6 ? '#9AA3B5' : k < 4.6 ? '#F6C35A' : k < 5.6 ? '#F08A3C' : k < 6.6 ? '#D9472B' : '#8E1B2E';
  const kpTxt = k => !ok(k) || k < 3.6 ? INK : k < 4.6 ? '#C98A12' : k < 5.6 ? '#D9631C' : k < 6.6 ? '#C4322B' : '#8E1B2E';
  const useLarg = () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  // heure de Paris d'un instant : « 6 h 32 », « sam. 12 »
  const hm = ms => { const p = paris(ms), mn = new Date(ms).getUTCMinutes(); return { h: p.h, mn, j3: p.j.slice(0, 3) + '.', d: p.d, txt: `${p.h}${NB}h${mn ? NB + String(mn).padStart(2, '0') : ''}` }; };
  const dateCourte = s => `${+s.slice(8, 10)} ${MOISL[+s.slice(5, 7) - 1]}`;
  if (!document.getElementById('st-aurores')) { const s = document.createElement('style'); s.id = 'st-aurores';
    s.textContent = `.au-leg{display:flex;flex-direction:column;gap:5px}.au-leg span{display:flex;align-items:center;gap:7px}.au-leg i{display:inline-block;height:8px;border-radius:2px}
.st-legm .au-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}
.au-2{display:grid;grid-template-columns:1fr 1fr;gap:28px}.au-2 b.au-t{display:block;font-size:13px;color:${INK}}.au-2 .au-s{display:block;font-size:12px;color:${MU};margin-bottom:4px}
.au-ph{margin:0 0 10px;font-size:14px;line-height:1.5;color:${INK}}
.au-er b{font-size:24px;color:${INK};font-variant-numeric:tabular-nums}.au-er span{font-size:13.5px;color:${INK}}.au-er p{margin:8px 0 0;font-size:13px;color:${MU};line-height:1.5}
.st-2>.au-l2{flex:2.2}.st-2>.au-l1{flex:1.3}
.au-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
@media(max-width:900px){.au-2{grid-template-columns:1fr;gap:16px}}`;
    document.head.appendChild(s); }
  // menu (comme StMenu des autres pages, avec un titre « Heure » pour le réglage du temps)
  const Menu = ({ groupes, date, dateT, mob }) => mob
    ? html`<div class="st-mm">${groupes.map(g => html`<div class="st-mr" role="group" aria-label=${g.t}>${g.items.map(it => html`<button type="button" class=${'st-ch' + (g.fort ? ' st-chf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date}</div>`
    : html`<aside class="st-menu">${groupes.map(g => html`<div class="st-g" role="group" aria-label=${g.t}><p class="st-gt">${g.t}</p>${g.items.map(it => html`<button type="button" class=${'st-it' + (g.fort ? ' st-itf' : '')} aria-pressed=${it.on} onClick=${it.set}>${it.lab}</button>`)}</div>`)}${date && html`<div class="st-g"><p class="st-gt">${dateT}</p>${date}</div>`}</aside>`;
  const Leg = () => html`<div class="au-leg"><span><i style="width:60px;background:linear-gradient(90deg,#1E5C46,#3FB880,#9BF2C4)"></i>Chance de voir une aurore : faible → forte</span><span><i style="width:22px;background:#3E527A"></i>Côté jour (soleil levé)</span></div>`;
  // l'indice Kp toutes les 3 heures : observé puis prévu
  function GrapheKp({ L, mob }) {
    const [r, W0] = useLarg(), [hv, setHv] = useState(null), W = Math.max(280, W0 || 0), H = mob ? 200 : 230, pl = 26, pr = 8, pt = 14, pb = 40, n = L.length; if (!n) return null;
    const bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (9 - v) / 9;
    let dObs = -1; L.forEach((x, i) => { if (x.type === 'observé') dObs = i; });
    const jours = []; L.forEach((x, i) => { const p = paris(Date.parse(x.t)); if (i === 0 || paris(Date.parse(L[i - 1].t)).d !== p.d) jours.push([i, `${p.j.slice(0, 3)}. ${p.d}`]); });
    const xn = pl + (dObs + 1) * bw, x0 = hv == null ? 0 : Math.min(pl + hv * bw, W - 150);
    return html`<div ref=${r}><svg class="au-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Indice Kp toutes les 3 heures, observé puis prévu" onPointerLeave=${() => setHv(null)}>
      ${[0, 3, 5, 7, 9].map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke=${v === 5 ? '#E7A88E' : '#EEEAE3'} stroke-dasharray=${v === 5 ? '4 3' : null}/><text x=${pl - 6} y=${Y(v) + 4} text-anchor="end" font-size="10.5" fill=${MU}>${v}</text>`)}
      <text x=${W - pr} y=${Y(5) - 4} text-anchor="end" font-size="10.5" fill="#C4561F">tempête à partir de 5</text>
      ${jours.map(([i, t]) => html`${i > 0 && html`<line x1=${pl + i * bw} x2=${pl + i * bw} y1=${pt} y2=${Y(0) + 4} stroke="#E3DED5"/>`}${pl + i * bw < W - 40 && html`<text x=${pl + i * bw + 4} y=${H - 22} font-size="11" fill=${INK} font-weight="600">${mob && i > 0 && jours.length > 5 ? t.split(' ')[1] : t}</text>`}`)}
      ${L.map((x, i) => html`<rect x=${pl + i * bw + Math.min(1, bw * .1)} y=${Y(x.kp)} width=${Math.max(1, bw - 2 * Math.min(1, bw * .1))} height=${Math.max(1, Y(0) - Y(x.kp))} rx="1.5" fill=${kpFond(x.kp)} opacity=${x.type === 'observé' ? 1 : .55} stroke=${hv === i ? INK : 'none'} onPointerEnter=${() => setHv(i)}/>`)}
      ${dObs >= 0 && html`<line x1=${xn} x2=${xn} y1=${pt - 6} y2=${Y(0)} stroke=${INK} stroke-width="1.5"/><text x=${xn - 5} y=${H - 6} text-anchor="end" font-size="11" fill=${MU}>observé</text><text x=${xn + 5} y=${H - 6} font-size="11" fill=${MU}>prévu</text>`}
      ${hv != null && html`<g transform=${`translate(${x0} ${pt})`} pointer-events="none"><rect width="144" height="40" rx="8" fill="#fff" stroke="#E6E2DA"/><text x="10" y="17" font-size="12" font-weight="700" fill=${INK}>${MAJ(L[hv].jour || '').replace(/ (\d+) .*/, ' $1')} · ${L[hv].heure}</text><text x="10" y="32" font-size="12" fill=${INK}>Kp ${L[hv].kp_txt} · ${L[hv].type}</text></g>`}
    </svg></div>`;
  }
  // petite courbe (vent solaire)
  function Ligne({ S, cle, lo, hi, pas, coul, zero, fmt }) {
    const [r, W0] = useLarg(), W = Math.max(240, W0 || 0), H = 160, pl = 36, pr = 8, pt = 10, pb = 22, n = S.length; if (n < 2) return null;
    const vs = S.map(x => x[cle]).filter(ok); lo = Math.min(lo, Math.floor(Math.min(...vs) / pas) * pas); hi = Math.max(hi, Math.ceil(Math.max(...vs) / pas) * pas);
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), gr = []; for (let v = lo; v <= hi + 1e-9; v += pas) gr.push(v);
    let d = '', up = true; S.forEach((x, i) => { if (!ok(x[cle])) { up = true; return; } d += (up ? 'M' : 'L') + `${X(i).toFixed(1)} ${Y(x[cle]).toFixed(1)}`; up = false; });
    const et = S.map((x, i) => [i, hm(Date.parse(x.t))]).filter(([i, h], k, a) => k === 0 || h.h !== a[k - 1][1].h).filter(([, h]) => h.h % 4 === 3);
    return html`<div ref=${r}><svg class="au-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Dernières 24 heures">
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${pl - 6} y=${Y(v) + 4} text-anchor="end" font-size="10.5" fill=${MU}>${fmt(v)}</text>`)}
      ${zero && lo < 0 && hi > 0 && html`<line x1=${pl} x2=${W - pr} y1=${Y(0)} y2=${Y(0)} stroke=${INK} stroke-opacity=".45"/>`}
      <path d=${d} fill="none" stroke=${coul} stroke-width="1.8" stroke-linejoin="round"/>
      ${et.map(([i, h]) => html`<text x=${X(i)} y=${H - 6} text-anchor="middle" font-size="10.5" fill=${MU}>${h.h}${NB}h</text>`)}
    </svg></div>`;
  }
  // nombre de taches solaires chaque mois, moyenne lissée et prévision
  function Cycle({ C, mob }) {
    const [r, W0] = useLarg(), W = Math.max(280, W0 || 0), H = mob ? 200 : 230, pl = 36, pr = 10, pt = 10, pb = 22;
    const P = (C.prevu || []).filter(p => p && ok(p.ssn)), m = [...C.mois, ...P.map(p => p.mois)], n0 = C.mois.length, n = m.length;
    const hi = Math.ceil(Math.max(...C.taches.filter(ok), ...P.map(p => p.haut).filter(ok)) / 50) * 50 + 10;
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / hi;
    const path = (v, d0 = 0) => { let s = '', up = true; v.forEach((u, i) => { if (!ok(u)) { up = true; return; } s += (up ? 'M' : 'L') + `${X(i + d0).toFixed(1)} ${Y(u).toFixed(1)}`; up = false; }); return s; };
    const band = P.length > 1 && P.every(p => ok(p.haut) && ok(p.bas)) ? 'M' + P.map((p, i) => `${X(n0 + i).toFixed(1)} ${Y(p.haut).toFixed(1)}`).join(' L') + ' L' + P.map((p, i) => [i, p]).reverse().map(([i, p]) => `${X(n0 + i).toFixed(1)} ${Y(p.bas).toFixed(1)}`).join(' L') + 'Z' : null;
    const pk = C.pic_cycle, ip = pk ? C.mois.indexOf(pk.mois) : -1, gr = []; for (let v = 0; v <= hi; v += 50) gr.push(v);
    return html`<div ref=${r}><svg class="au-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Nombre de taches solaires chaque mois">
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${pl - 6} y=${Y(v) + 4} text-anchor="end" font-size="10.5" fill=${MU}>${v}</text>`)}
      <path d=${path(C.taches)} fill="none" stroke="#F0B37E" stroke-width="1"/>
      <path d=${path(C.lisse || [])} fill="none" stroke=${ORANGE} stroke-width="2.6"/>
      ${band && html`<path d=${band} fill=${ORANGE} opacity=".15"/>`}${P.length > 1 && html`<path d=${path(P.map(p => p.ssn), n0)} fill="none" stroke=${ORANGE} stroke-width="2" stroke-dasharray="5 4"/>`}
      ${ip >= 0 && ok(pk.taches) && html`<circle cx=${X(ip)} cy=${Y(pk.taches)} r="4.5" fill=${ORANGE} stroke="#fff" stroke-width="2"/><text x=${X(ip) + (X(ip) > W - 220 ? -8 : 8)} y=${Y(pk.taches) - 6} text-anchor=${X(ip) > W - 220 ? 'end' : 'start'} font-size="11.5" font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">pic du cycle ${C.cycle || ''} : ${MOISL[+pk.mois.slice(5, 7) - 1]} ${pk.mois.slice(0, 4)}</text>`}
      ${m.map((mm, i) => mm.endsWith('-01') && +mm.slice(0, 4) % (mob ? 10 : 5) === 0 ? html`<text x=${X(i)} y=${H - 6} text-anchor="middle" font-size="10.5" fill=${MU}>${mm.slice(0, 4)}</text>` : null)}
    </svg></div>`;
  }
  return function Aurores() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [h, setH] = useState('nord'), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(-1), [auto, setAuto] = useState(0);
    useEffect(() => { const t0 = document.title; document.title = 'Aurores et tempêtes solaires · Embellie'; document.body.classList.add('ocean'); E.charge('aurores').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { setI(-1); }, [h]);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des aurores ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des aurores…</p></main>`;
    const CA = J.cartes || {}, ids = ['nord', 'sud'].filter(k => CA[k] && CA[k].carte), id = CA[h] && CA[h].carte ? h : ids[0];
    const K = J.kp || {}, CS = J.ce_soir || {}, V = J.vent || {}, EC = J.echelles || {}, HI = J.historique || {}, CY = J.cycle || {}, ER = J.eruptions || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('aurores', f) + v;
    // images : les cartes des dernières heures et la carte actuelle, rangées dans l'ordre du temps
    const P = id ? CA[id] : null, tC = P && P.obs ? Date.parse(P.obs) : J.maj ? Date.parse(J.maj) : null;
    const ims = P ? [...(P.anim || []).filter(Boolean).map(f => { const m = /(\d{4})(\d{2})(\d{2})(\d{2})/.exec(f); return m ? { f, t: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) } : null; }).filter(Boolean), { f: P.carte, t: tC, now: true }].filter(x => ok(x.t)).sort((a, b) => a.t - b.t) : [];
    const na = ims.length, iNow = Math.max(0, ims.findIndex(x => x.now)), ia = i < 0 || i >= na ? iNow : i, im = ims[ia] || { f: P && P.carte }, enAnim = !im.now;
    const lab = k => { const x = ims[k], q = hm(x.t); return k === na - 1 || k === iNow ? `${q.txt} · ${q.j3} ${q.d}` : q.txt; };
    const heureLab = na ? (() => { const q = hm(im.t); return `${q.txt}, ${q.j3} ${q.d}`; })() : '';
    const pc = e => ok(e.x) && ok(e.y) ? { ...e, x: e.x * 100, y: e.y * 100 } : null;
    const nomsL = noms && P ? (P.etiq || []).map(pc).filter(e => e && e.x > 2 && e.x < 98 && e.y > 2 && e.y < 98) : [];
    const un = J.une && J.une.note, aNote = un && un.carte === id && ok(un.x), nt = rep && aNote && !enAnim ? { x: un.x * 100, y: un.y * 100, txt: un.txt } : null;
    // chiffres clés
    const RG = (CS.regions || []).filter(Boolean), memes = RG.length && RG.every(r => r.chance_txt === RG[0].chance_txt);
    const chiffres = [RG.length && { l: 'Chance d’aurore en France cette nuit', v: MAJ(memes ? RG[0].chance_txt + (RG.length > 1 ? ' partout' : '') : RG.reduce((m, r) => (r.chance || 0) > (m.chance || 0) ? r : m).chance_txt + ' au mieux'), s: RG[0].kp_requis_txt && CS.kp_max_txt ? `Il faudrait un Kp de ${RG[0].kp_requis_txt} dans le Nord ; au plus fort cette nuit : ${CS.kp_max_txt}` : '' },
      K.actuel_txt && { l: 'Agitation magnétique en ce moment', v: `Kp ${K.actuel_txt}`, c: kpTxt(K.actuel), s: K.etat || '' },
      K.max24_txt && { l: 'Au plus fort ces dernières 24 h', v: `Kp ${K.max24_txt}`, c: kpTxt(K.max24) },
      K.prevu_max_txt && { l: 'Prévu au plus fort', v: `Kp ${K.prevu_max_txt}`, c: kpTxt(K.prevu_max), s: K.prevu_max_quand || '' },
      ok(V.vitesse) && { l: 'Vent solaire', v: `${Math.round(V.vitesse)}${NB}km/s`, s: [V.vitesse_txt, V.bz_txt && 'champ ' + V.bz_txt].filter(Boolean).join(' · ') },
      EC.G && EC.G.txt && { l: 'Tempête magnétique', v: MAJ(EC.G.txt), c: EC.G.niveau >= 3 ? '#C4322B' : EC.G.niveau >= 1 ? '#C98A12' : null, s: 'échelle de G1 (faible) à G5 (extrême)' },
      P && ok(P.p_max) && { l: 'Plus forte chance sur la carte', v: `${P.p_max}${NB}%`, s: `chance d’aurore au plus fort de l’ovale, ${id === 'nord' ? 'hémisphère Nord' : 'hémisphère Sud'}` }];
    const menu = html`<${Menu} mob=${mob} dateT="Heure" groupes=${[{ t: 'Hémisphère', items: ids.map(k => ({ lab: k === 'nord' ? 'Nord' : 'Sud', on: k === id, set: () => setH(k) })) },
      { t: 'Carte', fort: true, items: [{ lab: 'Ovale des aurores', on: !enAnim, set: () => setI(-1) }, ...(na > 1 ? [{ lab: 'Animation des dernières heures', on: enAnim, set: () => setAuto(a => a + 1) }] : [])] }]}
      date=${na ? html`<${StDate} lab=${heureLab} prev=${ia > 0 ? () => setI(ia - 1) : null} next=${ia < na - 1 ? () => setI(ia + 1) : null}/>` : null}/>`;
    const carte = P && html`<${StCarte} key=${id} src=${url(im.f)} srcHd=${P.carte_hd && !enAnim ? url(P.carte_hd) : null} ratio=${P.taille ? P.taille[1] / P.taille[0] : 1} mob=${mob} maxH=${740} titre=${`Hémisphère ${id === 'nord' ? 'Nord' : 'Sud'} : l’ovale des aurores`}
      alt=${`Ovale des aurores au-dessus de l’hémisphère ${id === 'nord' ? 'Nord' : 'Sud'}, ${heureLab}`} toggles=${[...((P.etiq || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), ...(aNote ? [{ lab: 'Repères du jour', on: rep, set: setRep }] : [])]}
      noms=${nomsL} points=${[]} note=${nt} leg=${html`<${Leg}/>`} anim=${na > 1 ? { n: na, i: ia, setI, lab, auto } : null}/>`;
    // Kp : observé (et estimé) puis prévu, sans doublon
    const vus = {}; [...(K.obs || []), ...(K.prev || [])].filter(x => x && x.t && ok(x.kp)).forEach(x => { if (!vus[x.t]) vus[x.t] = x; });
    const LK = Object.values(vus).sort((a, b) => a.t < b.t ? -1 : 1);
    const S = (V.serie || []).filter(x => x && x.t);
    const A = (HI.annees || []).filter(a => a && ok(a.tempete)), an = +J.date.slice(0, 4), m91 = A.filter(a => a.an >= 1991 && a.an <= 2020), moy = m91.length ? Math.round(m91.reduce((s, a) => s + a.tempete, 0) / m91.length) : null;
    const hiA = A.length ? Math.ceil(Math.max(...A.map(a => a.tempete)) * 1.04 / 50) * 50 : 50;
    const FO = (HI.fortes_annee || []).filter(x => x && x.date);
    const JO = (EC.jours || []).filter(Boolean), pct = x => ok(x) ? `${Math.round(x)}${NB}%` : '—';
    const rgA = HI.rang_a_date && HI.rang_a_date[0] ? HI.rang_a_date : null;
    const comp = [J.une && J.une.texte && ['Pourquoi si rarement des aurores en France ?', J.une.texte], K.explication && ['Qu’est-ce que l’indice Kp ?', K.explication],
      ['G', 'S', 'R'].every(k => EC[k] && EC[k].nom) && ['Tempête magnétique, de particules, coupure radio : quelle différence ?', ['G', 'S', 'R'].map(k => `${EC[k].nom} : ${EC[k].explication}.`).join(' ')],
      CY.phrase && ['Le cycle du Soleil', CY.phrase],
      ['D’où viennent les données ?', 'NOAA Space Weather Prediction Center pour le Kp, l’ovale, le vent solaire et les éruptions ; GFZ Potsdam pour l’historique depuis 1932. La chance d’aurore en France est une estimation d’Embellie.']].filter(Boolean);
    const q = J.maj_txt || '';
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Aurores et tempêtes solaires</h1><p class="st-mu">Météo de l’espace${q ? ` · données NOAA du ${q}` : ''}</p></div>
      <div class="st-top st-topb">${menu}${carte ? html`<div class="st-cbox">${carte}</div>` : html`<div class="st-cbox"><p class="oc-err">Pas de carte des aurores pour l’instant.</p></div>`}<aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${RG.length > 0 && html`<${StBloc} titre="Cette nuit en France" sous=${[CS.nuit, CS.meilleure_heure && 'meilleur moment : ' + CS.meilleure_heure].filter(Boolean).join(' · ')}>${CS.phrase && html`<p class="au-ph">${CS.phrase}</p>`}
        <${StTab} tetes=${mob ? ['Région', 'Chance', 'Kp', 'Nuages'] : ['Région', 'Chance', 'Kp nécessaire', 'Nuages', 'Ciel', 'Ciel le plus dégagé']} lignes=${RG.map(r => { const l = [r.nom, html`<b>${r.chance_txt || '—'}</b>`, r.kp_requis_txt ? `Kp ${r.kp_requis_txt}` : '—', ok(r.nuages) ? `${Math.round(r.nuages)}${NB}%` : '—', r.ciel_txt || '—', r.heure_claire || '—']; return mob ? l.slice(0, 4) : l; })}/></${StBloc}>`}
      ${LK.length > 2 && html`<${StBloc} titre="Agitation magnétique, heure par heure" sous="Indice Kp toutes les 3 heures : les derniers jours observés, les prochains prévus par la NOAA"><${GrapheKp} L=${LK} mob=${mob}/></${StBloc}>`}
      <div class="st-2">${JO.length > 0 && html`<${StBloc} cls="au-l1" titre=${`Les ${JO.length} prochains jours`} sous="Prévisions de la NOAA (probabilités)"><${StTab} tetes=${mob ? ['Jour', 'Tempête', 'Éruption forte'] : ['Jour', 'Tempête magnétique', 'Éruption moyenne', 'Éruption forte', 'Tempête de particules']} lignes=${JO.map(x => { const j = MAJ(x.jour_txt || x.jour || ''); return mob ? [j.replace(/ \S+$/, ''), x.G_txt || '—', pct(x.eruption_forte)] : [j, x.G_txt || '—', pct(x.eruption_moyenne), pct(x.eruption_forte), pct(x.particules)]; })}/></${StBloc}>`}
        ${ok(ER.n7) && html`<${StBloc} titre="Éruptions sur le Soleil" sous="Classes M et X, ces 7 derniers jours"><div class="au-er"><b>${ER.n7}</b><span> éruption${ER.n7 > 1 ? 's' : ''} moyenne${ER.n7 > 1 ? 's' : ''} ou forte${ER.n7 > 1 ? 's' : ''} en 7 jours</span>${ER.explication && html`<p>${ER.explication}</p>`}</div></${StBloc}>`}</div>
      ${S.length > 2 && html`<${StBloc} titre="Vent solaire, dernières 24 heures" sous=${V.phrase || ''}><div class="au-2">
        <div><b class="au-t">Vitesse (km/s)</b><span class="au-s">Plus le vent est rapide, plus il secoue le champ magnétique.</span><${Ligne} S=${S} cle="v" lo=${300} hi=${600} pas=${100} coul=${BLEU} fmt=${x => String(x)}/></div>
        <div><b class="au-t">Orientation du champ magnétique, Bz (nT)</b><span class="au-s">Sous zéro (vers le sud), il « ouvre la porte » aux aurores.</span><${Ligne} S=${S} cle="bz" lo=${-6} hi=${6} pas=${3} coul="#7B3FA0" zero=${true} fmt=${x => x > 0 ? '+' + x : fr(x)}/></div></div></${StBloc}>`}
      <div class="st-2">${A.length > 4 && html`<${StBloc} cls="au-l2" titre=${`Jours de tempête magnétique chaque année depuis ${A[0].an}`} sous=${[ok(HI.jours_tempete) && `${HI.annee || an} : ${HI.jours_tempete} jours à ce jour${ok(HI.jours_forte) ? `, dont ${HI.jours_forte} forts` : ''}`, rgA && html`${stOrd(rgA[0])} année sur ${rgA[1]} à cette date`, moy != null && `moyenne 1991-2020 : ${moy} jours par an`].filter(Boolean).reduce((a, x, k) => k ? html`${a} · ${x}` : x, '')}>
          <${StBarres} data=${A.map(a => [a.an, a.tempete])} mob=${mob} lo=${0} hi=${hiA} pas=${50} fmt=${(x, ax) => ax ? String(x) : `${x} jours`} coul=${a => a === an ? ORANGE : BLEU}/></${StBloc}>`}
        ${FO.length > 0 && html`<${StBloc} titre=${`Les fortes tempêtes de ${HI.annee || an}`} sous="G3 ou plus"><${StTab} tetes=${['Date', 'Kp', 'Niveau']} lignes=${FO.map(x => [dateCourte(x.date), x.kp_txt ? `Kp ${x.kp_txt}` : '—', ok(x.g) ? `G${x.g}` : '—'])}/></${StBloc}>`}</div>
      ${CY.mois && CY.taches && CY.mois.length > 12 && html`<${StBloc} titre="Le cycle du Soleil" sous=${`Nombre de taches solaires chaque mois depuis ${CY.mois[0].slice(0, 4)}, moyenne lissée${(CY.prevu || []).length ? ' et prévision NOAA (en pointillé)' : ''}`}><${Cycle} C=${CY} mob=${mob}/></${StBloc}>`}
      <${StComp} q=${comp}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
