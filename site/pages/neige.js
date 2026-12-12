// Page Enneigement (#neige) : neige au sol dans l'hémisphère Nord (NOAA IMS + Rutgers), sur le modèle de la page Banquise
(window.EMB_PAGES = window.EMB_PAGES || {}).neige = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, MAJ, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, SvPlein, bqDate } = E;
  const ok = v => v != null && isFinite(v);
  // ---- kit mobile commun (neige, aurores, ciel, marées) : largeur réelle, lecture au doigt, étiquettes sans chevauchement, fiches
  // largeur réelle et lecture au doigt : ceux d'app.js (EMB.useW, EMB.useLecture, EMB.Bulle) quand ils existent, sinon un petit équivalent local
  const kW = E.useW ? () => { const r = useRef(null); return [r, E.useW(r)]; } : () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const f = () => r.current && setW(r.current.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const kTx = (t, fs, g) => String(t).length * fs * (g ? .6 : .56);
  // garde les étiquettes qui ne touchent pas la précédente ; l'ancre « start », « end » ou « middle » ; recadrées dans [0, W]
  const kSans = (L, fs, W, gap = 8) => { let fin = -1e9; return L.map(l => { const w = kTx(l.t, fs), a0 = l.anc === 'start' ? l.x : l.anc === 'end' ? l.x - w : l.x - w / 2, a = Math.max(1, Math.min(W - w - 1, a0)); if (a < fin + gap) return null; fin = a + w; return { ...l, x: a, anc: 'start' }; }).filter(Boolean); };
  // toucher, glisser ou survoler : [x en unités du SVG ou null, props à poser sur le <svg>] ; le doigt peut toujours faire défiler la page verticalement
  const kLect = E.useLecture || (() => { const [x, setX] = useState(null), go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal; setX((e.clientX - b.left) * (vb && vb.width ? vb.width / b.width : 1)); };
    return [x, { style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; });
  // la bulle : titre puis lignes [libellé, valeur, couleur]
  const kBulle = (x, W, y, titre, lignes, mob) => E.Bulle ? html`<${E.Bulle} x=${x} W=${W} T=${y} H=${y} titre=${titre} lignes=${lignes.map(l => [l[0], l[2] || null, l[1]])} trait=${false}/>` : kBulleL(x, W, y, titre, lignes, mob);
  const kBulleL = (x, W, y, titre, lignes, mob) => { const f1 = mob ? 13 : 12, f2 = mob ? 15 : 13, lh = mob ? 22 : 19;
    const w = Math.round(Math.max(kTx(titre, f1, 1) + 22, ...lignes.map(l => kTx(l[0], f1) + kTx(l[1], f2, 1) + (l[2] ? 48 : 36)))), h = 28 + lignes.length * lh;
    const bx = x + 12 + w <= W - 2 ? x + 12 : Math.max(2, x - 12 - w);
    return html`<g transform=${`translate(${bx.toFixed(1)} ${y})`} pointer-events="none"><rect width=${w} height=${h} rx="9" fill="#fff" stroke="#DCD6CB" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.14))"/><text x="11" y="19" font-size=${f1} font-weight="700" fill="#13224A">${titre}</text>
      ${lignes.map((l, k) => html`<g transform=${`translate(11 ${28 + k * lh + lh * .62})`}>${l[2] && html`<rect y="-7" width="10" height="4" rx="2" fill=${l[2]}/>`}<text x=${l[2] ? 16 : 0} font-size=${f1} fill="#5D6578">${l[0]}</text><text x=${w - 22} text-anchor="end" font-size=${f2} font-weight="800" fill="#13224A">${l[1]}</text></g>`)}</g>`; };
  // un tableau devenu fiches (mobile) : nom en gras, puis 2-3 valeurs (libellé gris + valeur) ; 8 lignes puis « Voir tout »
  const Fiches = ({ items, max = 8 }) => { const [tout, setTout] = useState(false), L = tout ? items : items.slice(0, max);
    return html`<div class="p1k-fs">${L.map(it => html`<div class="p1k-f"><div class="p1k-ft"><b>${it.t}</b>${it.d != null && it.d !== '' && html`<span class=${'p1k-fd' + (it.dl ? ' p1k-fdl' : '')} style=${it.c ? `color:${it.c}` : ''}>${it.d}</span>`}</div>${it.v && it.v.filter(Boolean).length > 0 && html`<div class="p1k-fv">${it.v.filter(Boolean).map(([l, x]) => html`<span>${l && html`<i>${l}</i>`}${x}</span>`)}</div>`}</div>`)}
      ${items.length > max && html`<button type="button" class="p1k-voir" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; };
  if (!document.getElementById('st-kit-p1')) { const s = document.createElement('style'); s.id = 'st-kit-p1';
    s.textContent = `.p1k-pl{position:relative;contain:inline-size;min-width:0}.p1k-svg{display:block;font-family:Geist,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
@media(max-width:900px){.st-bloc .p1k-pl,.sv-an .p1k-pl{margin-left:-10px;margin-right:-10px}}
.p1k-fs{display:flex;flex-direction:column}.p1k-f{padding:10px 0;border-top:1px solid #E6E2DA}.p1k-f:first-child{border-top:0;padding-top:2px}
.p1k-ft{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.p1k-ft b{font-size:15px;line-height:1.3;color:#13224A}.p1k-fd{font-size:15px;font-weight:700;color:#13224A;white-space:nowrap;font-variant-numeric:tabular-nums}
.p1k-fdl{font-size:13.5px;font-weight:500;color:#5D6578;white-space:normal;text-align:right}
.p1k-fv{display:flex;flex-wrap:wrap;gap:3px 16px;margin-top:4px;font-size:14px;line-height:1.4;color:#13224A;font-variant-numeric:tabular-nums}.p1k-fv span{white-space:nowrap}.p1k-fv i{font-style:normal;font-size:12.5px;color:#5D6578;margin-right:5px}
.p1k-voir{margin-top:8px;align-self:flex-start;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:8px 14px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.p1k-voir:hover{border-color:#13224A}`;
    document.head.appendChild(s); }
  // ---- fin du kit mobile
  // palette bleu → rouge (même que les pages océans / banquise)
  const STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
  const pal = v => { v = cl(v, STR[0][0], STR[STR.length - 1][0]); let i = 0; while (i < STR.length - 2 && v > STR[i + 1][0]) i++; const [a, ca] = STR[i], [b, cb] = STR[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const coulAn = t => pal((-.42 + .9 * t) / .45);
  const BLEU = '#2563C9', ROUGE = '#C4322B', HAUT = '#1F4E9C', BAS = '#C4322B', GRIS = '#7A7F8C', ORANGE = '#E0700F', INK = '#13224A', MU = '#5D6578';
  const NBm = z => String(z).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  const km = n => NBm(Math.round(Math.abs(n) / 100) * 100);
  const sg = (v, k) => (v > 0 ? '+' : v < 0 ? '−' : '') + fr(Math.abs(v).toFixed(k));
  const sgKm = v => Math.round(Math.abs(v) / 100) === 0 ? '0' : (v > 0 ? '+' : '−') + km(v);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], D0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const jourDe = d => { let m = 0; while (m < 11 && d >= D0[m + 1]) m++; return `${d - D0[m] + 1}${d - D0[m] === 0 ? 'er' : ''} ${MOIS[m]}`; };
  const ico = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const AGR = '<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', X = '<path d="M6 6l12 12M18 6L6 18"/>';
  if (!document.getElementById('st-neige')) { const s = document.createElement('style'); s.id = 'st-neige';
    s.textContent = `.nj-sud{margin:2px 4px 0;font-size:12px;line-height:1.45;color:#5D6578}.st-mm .nj-sud{margin:6px 2px 0}.st-md:has(.nj-sud){flex-direction:column;align-items:flex-start}
.nj-leg{display:flex;flex-direction:column;gap:5px}.nj-leg span{display:flex;align-items:center;gap:7px}.nj-leg i{display:inline-block;width:22px;height:9px;border-radius:2px;outline:1px solid rgba(255,255,255,.3)}.nj-leg i.nj-bord{height:2.5px;outline:0;background:#F5B841}
.st-legm .nj-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}.st-legm .nj-leg i{outline-color:rgba(19,34,74,.25)}`;
    document.head.appendChild(s); }
  const Leg = () => html`<div class="nj-leg"><span><i style="background:#fff"></i>Neige au sol</span><span><i style="background:#415A7A"></i>Glace de mer</span><span><i style="background:#33415C"></i>Terre sans neige</span><span><i class="nj-bord"></i>Bord habituel de la neige</span></div>`;
  // courbe de l'année : SvAnnee d'app.js (couleurs propres à chaque année comparée : bleu = la plus enneigée, rouge = la moins enneigée) ;
  // copie locale seulement si app.js ne connaît pas encore « couleurs »
  const AVEC_COUL = /couleurs/.test(String(E.SvCourbe || E.SvAnnee || ''));
  // sur ordinateur, la graduation de SvCourbe (pas de 3 au-delà de 12 d'écart, faite pour des °C) donnerait 18 lignes pour 0-54 M km² : on garde la copie locale (pas de 10) tant que c'est le cas
  const ORDI_OK = !/sp > 12 \? 3 :/.test(String(E.SvCourbe || ''));
  // courbe de l'année : comme celle des pages océans/banquise, mais chaque année comparée garde sa couleur (bleu = la plus enneigée, rouge = la moins enneigée)
  function CourbeL({ c, an, fmt, comp, setComp, coul, noms, big, mob }) {
    const [r, W0] = kW(), [hv, setHv] = useState(null), [liste, setListe] = useState(false);
    const pas = c.pas || 1, ans = Object.entries(c.ans || {}).filter(([, v]) => v && v.length).sort((a, b) => a[0] - b[0]), A = Object.fromEntries(ans), ys = ans.map(([y]) => +y);
    const W = Math.max(280, W0 || 0), H = big ? Math.max(360, Math.min(560, innerHeight - 260)) : mob ? 240 : 330, L = mob ? 38 : 44, R = mob ? 44 : 64, T = 12, B = 26;
    const tout = [...c.clim, ...c.y, ...ans.flatMap(([, v]) => v)].filter(ok), lo0 = Math.min(0, ...tout), hi0 = Math.max(...tout), m0 = (hi0 - lo0) * .04, lo = lo0, hi = hi0 + m0;
    const Xd = d => L + d / 364 * (W - L - R), Y = v => T + (hi - v) / ((hi - lo) || 1) * (H - T - B);
    const path = (v, st = 1) => { let d = '', up = true; v.forEach((u, i) => { if (!ok(u)) { up = true; return; } d += (up ? 'M' : 'L') + `${Xd(i * st).toFixed(1)} ${Y(u).toFixed(1)}`; up = false; }); return d || 'M0 0'; };
    const gr = []; for (let v = 0; v <= hi; v += 10) gr.push(v);
    const val = (y, d) => { const v = y === an ? c.y : A[y]; if (!v) return null; const st = y === an ? 1 : pas, k = Math.round(d / st); return ok(v[k]) ? v[k] : null; };
    const ny = c.y.length - 1, ye = c.y[ny], cm = comp.filter(y => A[y] && y !== an), cc = (y, i) => coul[y] || ['#7B3FA0', '#2E7D6B', '#B5487A', GRIS][i % 4];
    const sur = e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; setHv(Math.round(cl((x - L) / (W - L - R) * 364, 0, 364))); };
    const lignes = hv == null ? [] : [[an, ORANGE, val(an, hv)], ...cm.map((y, i) => [y, cc(y, i), val(y, hv)]), ['d’habitude', INK, c.clim[hv]]].filter(l => ok(l[2]));
    const bx = hv == null ? 0 : Xd(hv) > W - 236 ? Xd(hv) - 232 : Xd(hv) + 12;
    // étiquette d'une année comparée : là où elle s'écarte le plus de la moyenne, mais pas en été (tout est à zéro)
    const ext = y => { const v = A[y]; let k = 0, best = -1; v.forEach((u, i) => { const d = i * pas, e = Math.abs(u - (c.clim[d] ?? u)); if (ok(u) && (d < 120 || d > 280) && e > best) { best = e; k = i; } }); return [Xd(k * pas), Y(v[k])]; };
    return html`<div class="sv-cbw">
      <div class="sv-cbl"><span><i class="sv-i26"></i><b>${an}</b></span><span><i class="sv-ihab"></i>moyenne 1991-2020</span>
        ${ys.length > 1 && html`<span class="sv-ramp">${ys[0]}<span>${Array.from({ length: 14 }, (_, k) => html`<i style=${`background:${coulAn(k / 13)}`}></i>`)}</span>${ys[ys.length - 1]} · une ligne par année</span>`}</div>
      ${setComp && ys.length > 0 && html`<div class="sv-cmp"><span class="oc-mu">Comparer avec</span>${cm.map((y, i) => html`<button type="button" class="sv-cy" style=${`--c:${cc(y, i)}`} onClick=${() => setComp(comp.filter(z => z !== y))} aria-label=${`Retirer ${y} de la comparaison`}><b>${y}</b>${noms[y] ? html`<span>${noms[y]}</span>` : ''}${ico(X, 13)}</button>`)}
        ${cm.length < 4 && html`<span class="sv-plus"><button type="button" class="sv-cya" aria-expanded=${liste} onClick=${() => setListe(!liste)}>+ une année</button>${liste && html`<div class="sv-ans" role="listbox">${ys.slice().reverse().filter(y => !cm.includes(y)).map(y => html`<button type="button" role="option" onClick=${() => { setComp([...cm, y]); setListe(false); }}>${y}</button>`)}</div>`}</span>`}</div>`}
      <div class="sv-cbz" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} class="sv-cb" role="img" aria-label=${`Surface enneigée jour par jour en ${an}, comparée à chaque année depuis ${ys[0] || an}`} onPointerMove=${sur} onPointerLeave=${() => setHv(null)}>
        ${gr.map(v => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#E9E4DA"/><text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size="11" fill=${MU}>${fmt(v, true)}</text>`)}
        ${MOIS.map((m, i) => html`<text x=${Xd(D0[i] + 15)} y=${H - 7} text-anchor="middle" font-size="11" fill=${MU}>${mob ? m[0].toUpperCase() : m}</text>`)}
        ${ans.map(([y, v], i) => html`<path d=${path(v, pas)} fill="none" stroke=${coulAn(ans.length > 1 ? i / (ans.length - 1) : 1)} stroke-width="1" stroke-opacity=".7"/>`)}
        <path d=${path(c.clim)} fill="none" stroke=${INK} stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 3"/>
        ${cm.map((y, i) => { const [x, yy] = ext(y), col = cc(y, i); return html`<path d=${path(A[y], pas)} fill="none" stroke="#fff" stroke-width="4"/><path d=${path(A[y], pas)} fill="none" stroke=${col} stroke-width="2"/><text x=${x} y=${yy + (yy > H / 2 ? 16 : -8)} text-anchor="middle" font-size="11.5" font-weight="700" fill=${col} paint-order="stroke" stroke="#fff" stroke-width="3">${y}</text>`; })}
        <path d=${path(c.y)} fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d=${path(c.y)} fill="none" stroke=${ORANGE} stroke-width="3" stroke-linejoin="round"/>
        ${ok(ye) && html`<circle cx=${Xd(ny)} cy=${Y(ye)} r="5.5" fill=${ORANGE} stroke="#fff" stroke-width="2"/><text x=${Xd(ny) + 9} y=${Y(ye) + 4} font-size="12.5" font-weight="800" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${an}</text>`}
        ${hv != null && html`<line x1=${Xd(hv)} x2=${Xd(hv)} y1=${T} y2=${H - B} stroke=${INK} stroke-opacity=".35" stroke-dasharray="2 3"/>${lignes.map(l => html`<circle cx=${Xd(hv)} cy=${Y(l[2])} r="3.5" fill=${l[1]} stroke="#fff" stroke-width="1.5"/>`)}
          <g transform=${`translate(${bx} ${T + 4})`}><rect width="220" height=${26 + lignes.length * 19} rx="9" fill="#fff" stroke="#E9E4DA"/><text x="12" y="19" font-size="12.5" font-weight="700" fill=${INK}>${jourDe(hv)}</text>
            ${lignes.map((l, k) => html`<g transform=${`translate(12 ${38 + k * 19})`}><rect y="-8" width="10" height="3" rx="1.5" fill=${l[1]}/><text x="16" y="-2" font-size="12" fill=${INK}>${l[0]}</text><text x="196" y="-2" text-anchor="end" font-size="12" font-weight="700" fill=${INK}>${fmt(l[2])}</text></g>`)}</g>`}
      </svg></div></div>`;
  }
  function AnneeL(p) {
    const [pl, setPl] = useState(false);
    return html`<div class="sv-an"><div class="sv-anh"><div><h2>L’année jour par jour</h2><p class="oc-mu">${p.sous}</p></div><button type="button" class="sv-agr" onClick=${() => setPl(true)}>${ico(AGR, 16)}${p.mob ? 'Agrandir' : 'Agrandir le graphique'}</button></div>
      <${CourbeL} ...${p}/>
      ${pl && html`<${SvPlein} titre="L’année jour par jour" close=${() => setPl(false)}><p class="oc-mu sv-pls">${p.sous}</p><${CourbeL} ...${p} big=${true}/></${SvPlein}>`}</div>`;
  }
  const COMP = [['Comment mesure-t-on la neige ?', 'Des analystes de la NOAA dessinent chaque jour la neige au sol à partir des images satellites et des stations (produit IMS, cases de 24 km).'],
    ['Pourquoi le Groenland est-il compté ?', 'La série historique de Rutgers, qui remonte à 1966, l’inclut : on fait pareil pour comparer d’une année à l’autre.'],
    ['Et l’hémisphère Sud ?', 'Hors Antarctique, la neige n’y couvre que quelques montagnes (Andes, Nouvelle-Zélande) : aucune carte quotidienne fiable et libre n’existe.'],
    ['D’où viennent les données ?', 'NOAA/NSIDC IMS pour la carte et les régions, Rutgers Global Snow Lab pour les années passées. Un jour de décalage.']];
  return function Neige() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [comp, setComp] = useState(null), [noms, setNoms] = useState(false), [rep, setRep] = useState(false), [i, setI] = useState(-1), [auto, setAuto] = useState(0);
    useEffect(() => { const t0 = document.title; document.title = 'Enneigement · Embellie'; document.body.classList.add('ocean'); E.charge('neige').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données de la neige ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement de la neige…</p></main>`;
    const N = J.hemis && J.hemis.N; if (!N) return html`<main class="stp"><p class="oc-err">Pas de données de neige pour l’instant.</p></main>`;
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('neige', f) + v;
    const p = paris(Date.parse(J.date + 'T12:00:00Z')), jrLong = `${p.j} ${p.d} ${p.m}`, jrDm = `${p.d} ${p.m}`, an = +J.date.slice(0, 4), court = `${p.d} ${MOIS[+J.date.slice(5, 7) - 1]}`;
    const c = N.courbe && N.courbe.clim && N.courbe.y ? N.courbe : null, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [];
    const anims = (N.anim || []).filter(Boolean), na = anims.length, ia = i < 0 || i >= na ? na - 1 : i, enAnim = na > 1 && ia < na - 1, src = enAnim ? anims[ia] : N.carte, dateLab = enAnim ? bqDate(anims[ia]) + ' ' + an : `${court} ${an}`;
    const nomsL = noms ? (N.etiq || []).filter(e => ok(e.x) && ok(e.y) && e.x > 2 && e.x < 98 && e.y > 2 && e.y < 98) : [];
    const ptsL = rep && !enAnim ? (N.points || []).filter(e => ok(e.x) && ok(e.y)).map(e => ({ ...e, c: e.c || '#F08A3C' })) : [], nt = rep && !enAnim && N.note && ok(N.note.x) ? N.note : null;
    const rg = N.rang && N.rang[0] && N.rang[1] ? N.rang : null, grande = N.sens !== 'petite';
    const col = x => ok(x) ? (x > 0 ? BLEU : x < 0 ? ROUGE : null) : null;
    const chiffres = [{ l: 'Surface enneigée', v: ok(N.v) ? `${fr((+N.v).toFixed(2))}${NB}M${NB}km²` : '—', s: `terres de l’hémisphère Nord${/groenland/i.test(N.base || '') ? ', Groenland compris' : ''}` },
      ok(N.d) && { l: 'Depuis hier', v: `${sgKm(N.d)}${NB}km²`, c: col(N.d) },
      ok(N.s) && { l: 'Sur une semaine', v: `${sg(N.s / 1e6, 2)}${NB}M${NB}km²`, c: col(N.s) },
      ok(N.a) && { l: 'Par rapport à d’habitude', v: `${sg(N.a, 2)}${NB}M${NB}km²`, c: col(N.a), s: ok(N.france) ? `${fr((+N.france).toFixed(1))} fois la France · moyenne 1991-2020` : 'moyenne 1991-2020' },
      rg && { l: `Rang pour un ${jrDm}`, v: html`${E.stOrd(rg[0])} plus ${grande ? 'grande' : 'petite'}`, s: `sur ${rg[1]} ans, depuis ${an - rg[1] + 1}` }];
    // les années à comparer : la plus et la moins enneigée pour la date, puis l'an dernier
    const coul = {}, nomsAn = {};
    if (c && c.max_an) { coul[c.max_an] = HAUT; nomsAn[c.max_an] = `le plus enneigé un ${court}`; }
    if (c && c.rec_an) { coul[c.rec_an] = BAS; nomsAn[c.rec_an] = `le moins enneigé un ${court}`; }
    if (!coul[an - 1]) coul[an - 1] = GRIS;
    const cmp = comp || [c && c.max_an, c && c.rec_an, an - 1].filter((y, k, a) => y && ys.includes(y) && a.indexOf(y) === k);
    const sud = J.sud && J.sud.txt ? 'Hémisphère Sud : pas de carte quotidienne fiable de la neige hors Antarctique.' : null;
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Hémisphère', items: [{ lab: 'Nord', on: true, set: () => {} }] },
      { t: 'Carte', fort: true, items: [{ lab: 'Neige du jour', on: !enAnim, set: () => setI(-1) }, ...(na > 1 ? [{ lab: 'Animation 30 jours', on: enAnim, set: () => setAuto(a => a + 1) }] : [])] }]}
      date=${html`<${StDate} lab=${dateLab} prev=${na > 1 && ia > 0 ? () => setI(ia - 1) : null} next=${enAnim ? () => setI(ia + 1) : null}/>${sud && html`<p class="nj-sud">${sud}</p>`}`}/>`;
    const carte = html`<${StCarte} src=${url(src)} srcHd=${N.carte_hd && !enAnim ? url(N.carte_hd) : null} ratio=${1} mob=${mob} maxH=${760} titre="Hémisphère Nord : la neige au sol"
      alt=${`Carte de la neige au sol dans l’hémisphère Nord, ${dateLab}`} toggles=${[...((N.etiq || []).length ? [{ lab: 'Noms', on: noms, set: setNoms }] : []), ...((N.points || []).length || N.note ? [{ lab: 'Repères du jour', on: rep, set: setRep }] : [])]}
      noms=${nomsL} points=${ptsL} note=${nt} leg=${html`<${Leg}/>`} anim=${na > 1 ? { n: na, i: ia, setI, lab: k => bqDate(anims[k]), auto } : null}/>`;
    const nb = x => fr((+x).toFixed(x < 1 ? 2 : 1)), RG = (N.regions || []).filter(Boolean);
    const rl = RG.map(g => { const a = ok(g.a) ? html`<b style=${`color:${g.a > .005 ? BLEU : g.a < -.005 ? ROUGE : '#5B6680'}`}>${sg(g.a, Math.abs(g.a) < 1 ? 2 : 1)}</b>` : '—';
      return mob ? [g.nom, ok(g.v) ? nb(g.v) : '—', a, ok(g.pc) ? `${Math.round(g.pc)}${NB}%` : '—'] : [g.nom, ok(g.v) ? nb(g.v) : '—', a, ok(g.d) ? sgKm(g.d) : '—', ok(g.pc) ? `${Math.round(g.pc)}${NB}%` : '—', ok(g.pc_hab) ? `${Math.round(g.pc_hab)}${NB}%` : '—']; });
    // le maximum de chaque hiver (années assez complètes), coloré selon l'écart à la moyenne des maxima
    const mx = c && c.ans ? Object.entries(c.ans).filter(([, v]) => v && v.filter(ok).length >= 100).map(([y, v]) => [+y, Math.max(...v.filter(ok))]).sort((a, b) => a[0] - b[0]) : [];
    const vmx = mx.map(x => x[1]), hautM = vmx.length ? Math.max(...vmx) : 0, basM = vmx.length ? Math.min(...vmx) : 0, moy = vmx.reduce((a, b) => a + b, 0) / (vmx.length || 1);
    const anH = mx.find(x => x[1] === hautM), anB = mx.find(x => x[1] === basM);
    const pc = x => fr((+x).toFixed(1)), sousA = `Surface enneigée de l’hémisphère Nord en millions de km², chaque année depuis ${ys.length ? Math.min(...ys) : 1967} (données hebdomadaires de Rutgers)`;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Enneigement</h1><p class="st-mu">Neige au sol dans l’hémisphère Nord · données NOAA IMS du ${jrLong} ${an}</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      ${c && html`<section class="st-bloc st-an">${AVEC_COUL && (mob || ORDI_OK) ? html`<${E.SvAnnee} c=${{ ...c, rec: null }} an=${an} unite="Surface enneigée" fmt=${(x, ax) => ax ? String(Math.round(x)) : pc(x) + NB + 'M km²'} sous=${sousA} comp=${cmp} setComp=${setComp} couleurs=${coul} noms=${nomsAn} mob=${mob}/>`
        : html`<${AnneeL} c=${c} an=${an} fmt=${(x, ax) => ax ? String(Math.round(x)) : pc(x) + NB + 'M km²'} sous=${sousA} comp=${cmp} setComp=${setComp} coul=${coul} noms=${nomsAn} mob=${mob}/>`}</section>`}
      <div class="st-2">${rl.length ? html`<${StBloc} titre="Par région" sous=${RG.some(g => /alpes|france/i.test(g.nom)) ? 'Aujourd’hui ; pour les Alpes et la France, la part du territoire enneigé' : 'Aujourd’hui'}>${mob ? html`<${Fiches} items=${RG.map(g => ({ t: g.nom, d: ok(g.v) ? `${nb(g.v)}${NB}M${NB}km²` : '', v: [ok(g.a) && ['vs habitude', html`<b style=${`color:${g.a > .005 ? BLEU : g.a < -.005 ? ROUGE : '#5B6680'}`}>${sg(g.a, Math.abs(g.a) < 1 ? 2 : 1)}${NB}M${NB}km²</b>`], ok(g.pc) && ['Sous la neige', `${Math.round(g.pc)}${NB}%`], ok(g.pc_hab) && ['d’habitude', `${Math.round(g.pc_hab)}${NB}%`]] }))}/>` : html`<${StTab} tetes=${['Région', 'M km²', 'vs habitude', 'depuis hier (km²)', 'sous la neige', 'd’habitude']} lignes=${rl}/>`}</${StBloc}>` : null}
        ${mx.length > 4 && html`<${StBloc} titre="Le maximum de chaque hiver" sous=${`Plus grande surface enneigée de l’année, en millions de km² : bleu = plus de neige que la moyenne, rouge = moins. Record ${anH[0]} (${pc(hautM)}), plus faible ${anB[0]} (${pc(basM)})`}><${StBarres} data=${mx} mob=${mob} lo=${Math.floor(basM / 10) * 10 - 10} hi=${Math.ceil(hautM / 5) * 5} pas=${5} fmt=${(x, ax) => ax ? String(x) : pc(x) + NB + 'M km²'} coul=${(a, x) => x === hautM ? HAUT : x === basM ? BAS : pal(-(x - moy) / 6 / .45)}/></${StBloc}>`}</div>
      <${StComp} q=${COMP}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
