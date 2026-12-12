// page « Sable du Sahara » (#sable) : données de la branche sable (d/sable/jour.json)
(window.EMB_PAGES = window.EMB_PAGES || {}).sable = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp, SvPlein } = E;
  const ok = v => v != null && isFinite(v);
  const SABLE = '#C77A2B', CLAIR = '#E7D9C6', INK = '#13224A', MU = '#5B6680';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const NIV = { 'pas de sable': ['#EFEAE2', MU], 'un peu de sable': ['#F4D277', INK], 'épisode net': ['#EFB54B', INK], 'épisode marqué': ['#E08A2E', '#fff'], 'épisode fort': ['#C25A22', '#fff'], 'épisode très fort': ['#8E3418', '#fff'] };
  const ent = v => Math.round(v).toLocaleString('fr-FR'), ug = v => `${ent(v)}${NB}µg/m³`;
  const jc = s => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${+m[3]} ${MOIS[+m[2] - 1]}` : ''; };
  const pt = s => Date.parse(String(s).replace(/T(\d\d)Z$/, 'T$1:00:00Z'));
  const heure = ms => { const p = paris(ms); if (p.h === 0) { const q = paris(ms - 36e5); return { j: q.j, d: q.d, m: q.m, h: 24 }; } return p; };
  const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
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
  const ICO = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const niv = n => { const [bg, fg] = NIV[n] || ['#EFEAE2', INK]; return html`<span class="st-niv" style=${`background:${bg};color:${fg}`}>${n}</span>`; };
  if (!document.getElementById('pg-sable-css')) { const s = document.createElement('style'); s.id = 'pg-sable-css'; s.textContent = `
.sb-col{width:200px;flex:none;display:flex;flex-direction:column;gap:14px}.sb-col .st-menu{width:auto}
.sb-lg{display:flex;flex-direction:column;gap:4px}.sb-lgr{display:flex}.sb-lgr span{display:flex;flex-direction:column;align-items:center;gap:3px;width:30px;font-size:10.5px}.sb-lgr i{display:block;width:100%;height:8px}
.sb-g svg{display:block;max-width:100%}
.sb-agr{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;color:#13224A;border-radius:8px;padding:6px 10px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.sb-ou{font-weight:400;color:#5B6680}
.sb-t .st-tab td.st-l:not(:first-child),.sb-t .st-tab th.st-l:not(:first-child){padding-left:14px}
.sb-2 .sb-a{flex:1.2}.sb-2 .sb-b{flex:1}
@media (max-width:899px){.sb-col{width:100%}.sb-lgr span{width:26px}}`; document.head.append(s); }

  // les jours de sable de suite forment un épisode (début, fin, durée, villes touchées au plus, pic)
  const episodes = H => { const s = H.sable || [], out = []; let i = 0; while (i < s.length) { if (s[i]) { let k = i; while (k + 1 < s.length && s[k + 1]) k++; out.push({ a: H.jours[i], b: H.jours[k], n: k - i + 1, v: Math.max(...(H.villes_40 || []).slice(i, k + 1).filter(ok)), x: Math.max(...H.max.slice(i, k + 1).filter(ok)), k: i + H.max.slice(i, k + 1).indexOf(Math.max(...H.max.slice(i, k + 1).filter(ok))) }); i = k + 1; } else i++; } return out; };

  // les prochains jours en France, heure par heure : moyenne des villes (trait épais) et ville la plus touchée (trait fin) ; mobile : haut, pleine largeur, lecture au doigt
  function Prevision({ C, seuils, fin, mob }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), m0 = C.maintenant || 0, moy = (C.moy || []).slice(m0), mx = (C.max || []).slice(m0), n = moy.length; if (n < 2) return null;
    const W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .78)) : 190, L = mob ? 4 : 40, R = mob ? 8 : 12, T = mob ? 22 : 10, B = 26, fs = mob ? 12 : 11, net = seuils.net || 50, top = Math.max(...mx.filter(ok), 0), hi = Math.max(100, top * 1.2);
    const X = k => L + k / (n - 1) * (W - L - R), Y = v => T + (hi - v) / hi * (H - T - B), ms0 = pt(C.t0) + m0 * (C.pas_h || 1) * 36e5, hv = lecI(hx, L, R, W, n);
    const path = v => 'M' + v.map((u, k) => ok(u) ? `${X(k).toFixed(1)} ${Y(u).toFixed(1)}` : null).filter(Boolean).join(' L');
    const gr = mob && hi > 150 ? grille(0, hi, 5).v.filter(v => v <= hi).concat(hi >= net ? [net] : []).filter((v, k, t) => t.indexOf(v) === k) : [0, 25, 50, 100].filter(v => v <= hi), mq = [], jl = [];
    for (let k = 0; k < n; k++) { const p = paris(ms0 + k * (C.pas_h || 1) * 36e5); if (p.h === 0) mq.push(html`<line x1=${X(k)} x2=${X(k)} y1=${T} y2=${H - B} stroke="#E2DED6" stroke-dasharray="2 3"/>`); if (p.h === 12) jl.push({ x: X(k), t: mob ? p.j.slice(0, 3) + '.' : `${p.j} ${p.d}` }); }
    const jx = mob ? xEti(jl, W, H - 8) : jl, ph = hv == null ? null : paris(ms0 + hv * (C.pas_h || 1) * 36e5);
    return html`<div class=${'sb-g p2-g' + (mob ? ' p2-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Poussières du Sahara prévues en France, heure par heure" ...${lec}>
      ${gr.map((v, k) => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke=${v === net ? '#EBC9A3' : '#EEEAE3'} stroke-dasharray=${v === net ? '5 4' : null}/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${v}${v === Math.max(...gr) ? `${NB}µg/m³` : ''}</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${v}</text>`}`)}
      ${hi >= net && html`<text x=${W - R - (mob ? 2 : 0)} y=${Y(net) - 5} text-anchor="end" font-size=${mob ? 12 : 11} fill=${SABLE} paint-order="stroke" stroke="#fff" stroke-width="3">seuil « net » : ${net}${NB}µg/m³</text>`}
      ${mq}${jx.map(e => html`<text x=${e.x} y=${H - 8} text-anchor="middle" font-size=${mob ? 12 : 11.5} fill="#5D6578">${e.t}</text>`)}
      <path d=${path(mx)} fill="none" stroke="#E7B985" stroke-width="1.6"/><path d=${path(moy)} fill="none" stroke=${SABLE} stroke-width=${mob ? 3 : 2.6}/>
      ${top < (seuils.peu || 20) && html`<text x=${(W + L) / 2} y=${Y(hi * (mob ? .78 : .55))} text-anchor="middle" font-size=${mob ? 14 : 14} font-weight="600" fill=${INK}>${mob ? `Pas de poussière attendue d’ici ${fin} soir` : `Pas de poussière du Sahara attendue sur la France d’ici ${fin} soir`}</text>`}
      ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${`${MAJ(ph.j)} ${ph.d}, ${ph.h}${NB}h`} lignes=${[['moyenne', SABLE, ok(moy[hv]) ? ug(moy[hv]) : '—'], ['ville la plus touchée', '#E7B985', ok(mx[hv]) ? ug(mx[hv]) : '—']]}/>${ok(moy[hv]) && html`<circle cx=${X(hv)} cy=${Y(moy[hv])} r="3.5" fill=${SABLE} stroke="#fff" stroke-width="1.5"/>`}`}
    </svg></div>`;
  }

  // l'année jour par jour : la ville la plus touchée chaque jour ; en couleur, les jours de sable ; mobile : haut, pleine largeur, lecture au doigt
  function Annee({ Hh, big, EP, mob }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), mx = Hh.max || [], n = mx.length; if (!n) return null;
    const W = Math.max(280, W0 || 0), H = big ? Math.max(320, Math.min(520, innerHeight - 240)) : mob ? Math.max(240, Math.round(W * .8)) : 210, L = mob ? 4 : 40, R = mob ? 4 : 8, T = mob ? 22 : 10, B = 24, fs = mob ? 12 : 11;
    const top = Math.max(...mx.filter(ok), 1), G = mob ? grille(0, top * 1.05, 5) : null, hi = G ? G.hi : Math.ceil(top * 1.05 / 100) * 100, pas = hi <= 500 ? 100 : 200, bw = (W - L - R) / n, Y = v => T + (hi - Math.min(v, hi)) / hi * (H - T - B), hv = hx == null ? null : Math.max(0, Math.min(n - 1, Math.floor((hx - L) / bw)));
    const gr = G ? G.v : []; if (!G) for (let v = 0; v <= hi; v += pas) gr.push(v);
    const big1 = EP.length ? EP.reduce((m, e) => e.x > m.x ? e : m) : null, an = (Hh.jours[0] || '').slice(0, 4);
    const xl = MOIS.map((m, i) => { const k = Hh.jours.indexOf(`${an}-${String(i + 1).padStart(2, '0')}-01`); return k >= 0 && k + 15 < n && (!mob || i % 3 === 0) ? { x: L + (k + 15) * bw, t: m } : null; }).filter(Boolean);
    const bxx = big1 ? L + big1.k * bw : 0, bD = mob && bxx > W * .55, bt = big1 ? (mob ? `${ug(big1.x)} le ${jc(Hh.jours[big1.k])}` : `plus gros épisode : ${ug(big1.x)} le ${jc(Hh.jours[big1.k])}`) : '';
    return html`<div class=${'sb-g p2-g' + (mob ? ' p2-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`Poussières du Sahara en France, chaque jour de ${an}`} ...${lec}>
      ${gr.map((v, k) => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${v}${k === gr.length - 1 ? `${NB}µg/m³` : ''}</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${v}</text>`}`)}
      ${mx.map((v, k) => ok(v) && v > 0 ? html`<rect x=${L + k * bw} y=${Y(v)} width=${Math.max(bw - .4, .8)} height=${Y(0) - Y(v)} fill=${(Hh.sable || [])[k] ? SABLE : CLAIR}/>` : null)}
      ${xl.map(e => html`<text x=${e.x} y=${H - 6} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
      ${big1 && html`<text x=${bD ? bxx - 6 : bxx + 6} y=${Y(big1.x) + (mob ? 4 : 10)} text-anchor=${bD ? 'end' : 'start'} font-size=${mob ? 12.5 : 11.5} font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${bt}</text>`}
      ${hv != null && html`<${Bulle} x=${L + (hv + .5) * bw} W=${W} T=${T} H=${H - B} titre=${`${jc(Hh.jours[hv])}${(Hh.sable || [])[hv] ? ' · jour de sable' : ''}`} lignes=${[['au plus fort', (Hh.sable || [])[hv] ? SABLE : CLAIR, ok(mx[hv]) ? ug(mx[hv]) : '—']]}/>`}
    </svg></div>`;
  }

  // jours de sable par mois
  function ParMois({ cnt, mob }) {
    const [r, W0] = useW(), W = Math.max(260, W0 || 0), H = mob ? Math.max(220, Math.round(W * .62)) : 190, L = mob ? 2 : 8, R = mob ? 2 : 8, T = mob ? 20 : 18, B = 22, hi = Math.max(...cnt) + 1, bw = (W - L - R) / 12, Y = v => T + (hi - v) / hi * (H - T - B);
    return html`<div class=${'sb-g' + (mob ? ' p2-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Nombre de jours de sable chaque mois">
      <line x1=${L} x2=${W - R} y1=${Y(0)} y2=${Y(0)} stroke="#D8D2C6"/>
      ${cnt.map((v, m) => { const x = L + m * bw; return html`${v > 0 && html`<rect x=${x + (mob ? 3 : 4)} y=${Y(v)} width=${Math.max(2, bw - (mob ? 6 : 8))} height=${Y(0) - Y(v)} rx="2" fill=${SABLE}/><text x=${x + bw / 2} y=${Y(v) - (mob ? 5 : 4)} text-anchor="middle" font-size=${mob ? 13.5 : 11.5} font-weight="700" fill=${INK}>${v}</text>`}<text x=${x + bw / 2} y=${H - 6} text-anchor="middle" font-size=${mob ? 12 : 11} fill="#5D6578">${mob ? MOIS[m][0].toUpperCase() : MOIS[m]}</text>`; })}
    </svg></div>`;
  }

  return function Sable() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(-1), [auto, setAuto] = useState(0), [pl, setPl] = useState(false), [q, setQ] = useState('');
    useEffect(() => { const t0 = document.title; document.title = 'Sable du Sahara · Embellie'; document.body.classList.add('ocean'); E.charge('sable').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données du sable du Sahara ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement du sable du Sahara…</p></main>`;
    const F = J.france || {}, Hh = J.historique || { jours: [], max: [] }, V = (J.villes || []).filter(Boolean), A = (J.ailleurs || []).filter(Boolean), C = J.carte || {}, S = J.seuils || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('sable', f) + v, an = (J.date || '2026').slice(0, 4);
    // carte : maintenant, ou la prévision toutes les 3 h
    const AN = (J.anim || []).filter(x => x && x.fichier), na = AN.length, msN = J.maintenant ? pt(J.maintenant) : 0;
    const kN = na ? AN.reduce((m, x, k) => Math.abs(pt(x.t) - msN) < Math.abs(pt(AN[m].t) - msN) ? k : m, 0) : 0, ia = i < 0 || i >= na ? kN : i, prev = i >= 0 && na;
    const src = prev ? AN[ia].fichier : C.fichier, hN = msN ? heure(msN) : null, labN = hN ? `${hN.j.slice(0, 3)}. ${hN.h}${NB}h` : '';
    const lab = k => !prev && k === kN && labN ? labN : AN[k] ? (AN[k].txt || '') : '', dateLab = prev ? lab(ia) : labN, ratio = C.taille ? C.taille[1] / C.taille[0] : .9;
    const pc = e => ok(e.x) && ok(e.y);
    const nomsL = noms ? A.filter(pc).map(e => ({ nom: e.nom, x: e.x * 100, y: e.y * 100 })) : [];
    const ptsL = rep && !prev ? A.filter(e => pc(e) && ok(e.maintenant) && e.maintenant >= (S.peu || 20)).map(e => ({ nom: e.nom, x: e.x * 100, y: e.y * 100, txt: ug(e.maintenant), c: SABLE })) : [];
    const u = J.une, nt = rep && !prev && u && u.note && pc(u) ? { x: u.x * 100, y: u.y * 100, txt: u.note } : null;
    const LGv = (C.legende || []).filter(l => ok(l.v));
    const leg = LGv.length ? html`<div class="sb-lg"><span class="st-lgt">Poussières en surface (${C.unite || 'µg/m³'})</span><div class="sb-lgr">${LGv.map(l => html`<span><i style=${`background:${l.c}`}></i>${l.v}</span>`)}</div></div>` : null;
    const date = html`<${StDate} lab=${dateLab} prev=${na > 1 && (prev ? ia > 0 : kN > 0) ? () => setI(Math.max(0, ia - 1)) : null} next=${na > 1 && ia < na - 1 ? () => setI(ia + 1) : null}/>`;
    const groupes = [{ t: 'Carte', fort: true, items: [{ lab: 'Poussières maintenant', on: !prev, set: () => setI(-1) }, ...(na > 1 ? [{ lab: 'Prévision 4 jours', on: !!prev, set: () => setAuto(a => a + 1) }] : [])] }];
    const menu = mob ? html`<${StMenu} mob=${true} groupes=${groupes} date=${date} titre="Moment"/>` : html`<div class="sb-col"><${StMenu} groupes=${groupes} date=${date} titre="Moment"/></div>`;
    const carte = html`<${StCarte} src=${url(src)} srcHd=${!prev && C.hd ? url(C.hd) : null} ratio=${ratio} mob=${mob} maxH=${700} titre="Poussières du Sahara"
      alt=${`Carte des poussières du Sahara au-dessus de l’Europe et de l’Afrique du Nord, ${dateLab}`} toggles=${[...(A.some(pc) ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), { lab: 'Repères du jour', on: rep, set: setRep }]}
      noms=${nomsL} points=${ptsL} note=${nt} leg=${leg} anim=${na > 1 ? { n: na, i: ia, setI, lab, auto } : null}/>`;
    // chiffres
    const EP = Hh.jours && Hh.max ? episodes(Hh) : [], ja = F.jours_annee || {}, nj = ok(ja.n) ? ja.n : (Hh.sable || []).filter(Boolean).length;
    const derJ = (ja.jours || []).length ? ja.jours[ja.jours.length - 1] : EP.length ? EP[EP.length - 1].b : null;
    const ilya = derJ && J.date ? Math.round((Date.parse(J.date) - Date.parse(derJ)) / 864e5) : null;
    const fm = J.prevision_fin ? paris(pt(J.prevision_fin) - 2 * 36e5).j : '', FM = F.maintenant || {}, pf = F.pic || {};
    const loin = A.filter(a => ok(a.maintenant)).reduce((m, a) => !m || a.maintenant > m.maintenant ? a : m, null);
    const chiffres = [ok(FM.moy) && { l: 'En France maintenant', v: ug(FM.moy), c: FM.moy >= (S.peu || 20) ? SABLE : null, s: [FM.niveau, FM.ciel].filter(Boolean).join(' · ') },
      ok(pf.v) && { l: fm ? `Pic attendu d’ici ${fm}` : 'Pic attendu', v: ug(pf.v), c: pf.v >= (S.peu || 20) ? SABLE : null, s: pf.v < (S.peu || 20) ? 'aucune ville touchée' : `${pf.ville}, ${pf.txt}` },
      { l: `Jours de sable en ${ja.an || an}`, v: `${nj} jour${nj > 1 ? 's' : ''}`, c: nj ? SABLE : null, s: `${ok(ja.jours_connus) ? `sur ${ja.jours_connus} jours suivis · ` : ''}au moins 5 villes au-dessus de 40 µg/m³` },
      derJ && { l: 'Dernier jour de sable', v: jc(derJ), s: ok(ilya) ? (ilya === 0 ? 'aujourd’hui' : `il y a ${ilya} jour${ilya > 1 ? 's' : ''}`) : '' },
      loin && { l: 'Le plus de poussière autour de la France', v: ug(loin.maintenant), c: loin.maintenant >= (S.peu || 20) ? SABLE : null, s: `${loin.ou}, en ce moment` }];
    // tableaux
    const la = A.filter(a => (ok(a.pic) && a.pic > 0) || (ok(a.maintenant) && a.maintenant > 0)).slice().sort((a, b) => (b.pic || 0) - (a.pic || 0))
      .map(a => mob ? { nom: a.nom, droite: niv(a.niveau), vals: [['Maintenant', html`<b>${ug(a.maintenant)}</b>`], ok(a.pic) && ['Pic à venir', `${ug(a.pic)}${a.pic_txt ? ` · ${a.pic_txt}` : ''}`]] } : [a.nom, ug(a.maintenant), niv(a.niveau), html`${ug(a.pic)} <span class="sb-ou">· ${a.pic_txt}</span>`]);
    const s = slug(q), vl = (s ? V.filter(x => slug(x.nom).includes(s)) : V.slice().sort((a, b) => ((b.pic && b.pic.v) || 0) - ((a.pic && a.pic.v) || 0) || a.nom.localeCompare(b.nom, 'fr')).slice(0, 8))
      .map(x => mob ? { nom: x.nom, droite: niv(x.niveau), vals: [['Maintenant', html`<b>${ug(x.maintenant)}</b>`], ['Pic à venir', x.pic ? ug(x.pic.v) : '—']] } : [x.nom, ug(x.maintenant), niv(x.niveau), x.pic ? ug(x.pic.v) : '—', x.ciel || '—']);
    const find = html`<label class="st-find">${ICO('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 15)}<input type="search" value=${q} placeholder="Ta ville" aria-label="Chercher une ville" onInput=${e => setQ(e.target.value)}/></label>`;
    const leF = EP.slice().sort((a, b) => b.x - a.x).slice(0, 6).map(e => ({ nom: `${jc(e.a)}${e.a !== e.b ? ` → ${jc(e.b)}` : ''}`, droite: ug(e.x), vals: [['Durée', `${e.n}${NB}j`], ['Villes touchées', `${e.v} sur ${V.length || 49}`]] }));
    const le = EP.slice().sort((a, b) => b.x - a.x).slice(0, 6).map(e => [`${jc(e.a)}${e.a !== e.b ? ` → ${jc(e.b)}` : ''}`, `${e.n}${NB}j`, mob ? `${e.v}/${V.length || 49}` : `${e.v} villes sur ${V.length || 49}`, ug(e.x)]);
    const cnt = Array(12).fill(0); (Hh.jours || []).forEach((d, k) => { if ((Hh.sable || [])[k]) cnt[+d.slice(5, 7) - 1]++; });
    const pm = J.maintenant ? heure(pt(J.maintenant)) : null, calc = pm ? (pm.h === 24 ? `${pm.j} ${pm.d} ${pm.m} à minuit` : `${pm.j} ${pm.d} ${pm.m} à ${pm.h} h`) : '';
    const sousA = `Ville la plus touchée chaque jour, en µg/m³ ; en couleur, les jours de sable (${S.jour_de_sable || 'au moins 5 villes au-dessus de 40 µg/m³'})`;
    const q4 = [['D’où vient ce sable ?', 'Des vents chauds soulèvent la poussière du Sahara et la portent parfois jusqu’à la France, surtout au printemps et en été, quand une dépression se creuse près du Portugal.'],
      ['Que veulent dire ces chiffres ?', 'La quantité de poussière dans l’air près du sol, en microgrammes par mètre cube (µg/m³). Au-delà de 50, le ciel peut jaunir ; au-delà de 100, l’air est chargé et la pluie peut déposer de la boue.'],
      ['Qu’est-ce qu’un « jour de sable » ?', `Une définition maison : ${S.jour_de_sable ? S.jour_de_sable.replace(/^au moins 5 des 49 villes/, 'au moins 5 des 49 grandes villes') : 'au moins 5 des 49 grandes villes au-dessus de 40 µg/m³ sur une heure'}.`],
      ['D’où viennent les données ?', 'Prévisions du service européen Copernicus (CAMS), servies par Open-Meteo. Ce sont des prévisions de modèle, pas des mesures.']];
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Sable du Sahara</h1><p class="st-mu">Poussières désertiques en surface · prévisions Copernicus CAMS via Open-Meteo${calc ? `, calcul du ${calc}` : ''} · mis à jour toutes les 6 h</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${F.courbe && html`<${StBloc} titre=${`Les ${Math.max(1, Math.round(((F.courbe.moy || []).length - (F.courbe.maintenant || 0)) / 24))} prochains jours en France`} sous=${`Moyenne des ${V.length || 49} villes (trait épais) et ville la plus touchée (trait fin), heure par heure, en µg/m³`}><${Prevision} C=${F.courbe} seuils=${S} fin=${fm} mob=${mob}/></${StBloc}>`}
      ${(Hh.max || []).length > 0 && html`<${StBloc} titre=${`${an} jour par jour`} sous=${sousA} droite=${html`<button type="button" class="sb-agr" onClick=${() => setPl(true)}>${ICO('<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', 15)}${mob ? 'Agrandir' : 'Agrandir le graphique'}</button>`}><${Annee} Hh=${Hh} EP=${EP} mob=${mob}/></${StBloc}>`}
      ${pl && html`<${SvPlein} titre=${`${an} jour par jour`} close=${() => setPl(false)}><p class="st-mu">${sousA}</p><${Annee} Hh=${Hh} EP=${EP} mob=${mob} big=${true}/></${SvPlein}>`}
      <div class="st-2">${la.length > 0 && html`<${StBloc} titre="Autour de la France" sous=${`Là où il y a de la poussière en ce moment ou dans les ${Math.max(1, Math.round(na * 3 / 24))} jours`}><div class="sb-t">${mob ? html`<${Fiches} items=${la}/>` : html`<${StTab} tetes=${['Région', 'Maintenant', 'Niveau', 'Pic à venir']} lignes=${la} al=${['l', 'r', 'l', 'r']}/>`}</div></${StBloc}>`}
        ${V.length > 0 && html`<${StBloc} titre="Villes françaises" sous=${s ? 'Villes trouvées' : `Les plus exposées${fm ? ` d’ici ${fm} soir` : ''}`} droite=${find}><div class="sb-t">${vl.length ? (mob ? html`<${Fiches} key=${s} items=${vl}/>` : html`<${StTab} tetes=${['Ville', 'Maintenant', 'Niveau', 'Pic à venir', 'Ciel']} lignes=${vl} al=${['l', 'r', 'l', 'r', 'l']}/>`) : html`<p class="st-mu">Aucune ville ne correspond.</p>`}</div></${StBloc}>`}</div>
      <div class="st-2 sb-2">${EP.length > 0 && html`<div class="sb-a"><${StBloc} titre=${`Les plus gros épisodes de ${an}`} sous=${`${EP.length} épisode${EP.length > 1 ? 's' : ''} depuis le 1er janvier`}>${mob ? html`<${Fiches} items=${leF}/>` : html`<${StTab} tetes=${['Épisode', 'Durée', 'Villes touchées (max)', 'Pic']} lignes=${le}/>`}</${StBloc}></div>`}
        ${nj > 0 && html`<div class="sb-b"><${StBloc} titre="Jours de sable par mois" sous=${`En ${an}, en France`}><${ParMois} cnt=${cnt} mob=${mob}/></${StBloc}></div>`}</div>
      <${StComp} q=${q4}/>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
