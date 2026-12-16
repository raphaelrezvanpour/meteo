// page « Température de la planète » (#planete), disposition B comme Cyclones : carte du monde plein cadre qu'on déplace et qu'on zoome,
// titre et réponse posés dessus, fiche à droite (tiroir sur mobile), puis l'année en chiffres, les courbes, le réchauffement, « près de chez toi », les régions.
// Données de la branche planete : d/planete/jour.json, grille.json (écarts sur une grille de 1,5° : la valeur près de la ville choisie), villes.json (ERA5 près de chez toi)
(window.EMB_PAGES = window.EMB_PAGES || {}).planete = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StChiffres, StBloc, StTab, StBarres, StComp, SvAnnee, stOrd } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const ROUGE = '#C4322B', BLEU = '#2563C9', SV_26 = '#E0700F';
  const OC_STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
  const ECH0 = [[-12, '#0E2C66'], [-7, '#2563C9'], [-3.5, '#6EA6E8'], [-1, '#D6E4F2'], [0, '#F2EFE8'], [1, '#F6E2BE'], [3.5, '#F6B24C'], [7, '#E5612A'], [12, '#B3172F'], [16, '#6E0B33']];
  const pal = (P, v) => { v = Math.max(P[0][0], Math.min(P[P.length - 1][0], v)); let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const [a, ca] = P[i], [b, cb] = P[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const grad = (P, lo, hi) => `linear-gradient(90deg,${P.map(([v, c]) => `${c} ${Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)).toFixed(1)}%`).join(',')})`;
  const sg = (v, d = 1) => { const r = +(+v).toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + fr(Math.abs(r).toFixed(d)); };
  const deg = (v, d = 2) => `${sg(v, d)}${NB}°C`;
  const MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const jm = iso => { const p = paris(Date.parse(iso.slice(0, 10) + 'T12:00:00Z')); return `${p.d === 1 ? '1er' : p.d} ${p.m}`; };
  const jc = iso => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3] === 1 ? '1er' : +m[3]} ${MOISC[+m[2] - 1]}` : ''; };
  const jourH = iso => { const p = paris(Date.parse(iso)); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} à ${p.h}${NB}h`; };
  const court = nom => { const s = String(nom || '').replace(/^(la |le |les |l’|l')/i, ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };   // « la Sibérie » → « Sibérie » (étiquettes de la carte)
  const km = (a, b) => { const R = Math.PI / 180, x = (b.lo - a.lo) * R * Math.cos((a.la + b.la) / 2 * R), y = (b.la - a.la) * R; return 6371 * Math.hypot(x, y); };
  const ent = v => Math.round(v).toLocaleString('fr-FR');

  // >>> kit mobile (graphiques CO₂ et barres, repris de l'ancienne page)
  const { useLecture, Bulle, sansChevauchement } = E;
  const useW = () => { const r = useRef(null); return [r, E.useW(r)]; };
  const grille = (a, b, nMax = 5) => { const sp = (b - a) || 1; let p = Math.pow(10, Math.floor(Math.log10(sp / nMax))); for (let t = 0; t < 6; t++, p *= 10) for (const m of [1, 2, 2.5, 5]) { const st = m * p, lo = Math.floor(a / st + 1e-9) * st, hi = Math.ceil(b / st - 1e-9) * st, n = Math.round((hi - lo) / st) + 1; if (n <= nMax) return { lo, hi, st, v: Array.from({ length: n }, (_, k) => +(lo + k * st).toFixed(6)) }; } return { lo: a, hi: b, st: sp, v: [a, b] }; };
  const xEti = (it, W, y, f = 12) => sansChevauchement(it.map(e => ({ ...e, y, f })), { gap: 8, W });
  const lecI = (hx, L, R, W, n) => hx == null ? null : Math.max(0, Math.min(n - 1, Math.round((hx - L) / (W - L - R) * (n - 1))));
  // <<< kit mobile

  const CSS = `.p2-g{position:relative}.p2-g svg{display:block;max-width:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.pl-co svg{display:block;max-width:100%}
@media (max-width:899px){.p2-full{margin-left:-10px;margin-right:-10px}}
/* haut de page : carte plein cadre (même principe que Cyclones) */
.pl3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.pl3-map{position:relative;overflow:hidden;background:#0E1A33}
.pl3-gr{position:absolute;left:0;right:0;top:0;height:240px;background:linear-gradient(180deg,rgba(8,16,33,.96) 0%,rgba(8,16,33,.86) 45%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.pl3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.pl3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.pl3-top{position:absolute;z-index:2;display:flex;flex-direction:column;align-items:flex-start;pointer-events:none}.pl3-top>*{pointer-events:auto}
.pl3-d .pl3-top{left:max(24px,calc((100vw - 1240px)/2));top:20px;right:calc(max(16px,calc((100vw - 1240px)/2)) + 410px);gap:12px}
.pl3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.pl3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.pl3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.pl3-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#E5612A}.pl3-pl.pl3-r i{background:#F6A54C}
.pl3-sw{display:flex;gap:8px;flex-wrap:wrap}.pl3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.pl3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.pl3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.pl3-sw button[aria-pressed=true] em{color:#5B6680}
.pl3-ws{position:absolute;inset:0;overflow:hidden}.pl3-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}
.pl3-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer}.pl3-mk>i{display:block;width:16px;height:16px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1.5px rgba(14,26,51,.7),0 2px 6px rgba(0,0,0,.35)}
.pl3-mk>span{position:absolute;white-space:nowrap;background:rgba(14,26,51,.88);color:#fff;border-radius:8px;padding:3px 8px;font:600 13px Geist,system-ui,sans-serif;pointer-events:none}.pl3-mk>span em{font-style:normal;font-weight:700}
.pl3-mk.pl3-vi>i{width:12px;height:12px;background:#13224A;border:3px solid #fff;box-shadow:0 0 0 3px #13224A}.pl3-mk.pl3-vi>span{background:#fff;color:#13224A}
.pl3-ct{position:absolute;transform:translate(-50%,-50%);font:600 12px Geist,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#13224A;opacity:.72;white-space:nowrap;pointer-events:none;text-shadow:0 0 4px rgba(255,255,255,.9)}
.pl3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:380px;max-height:calc(100% - 76px);z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.pl3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.9);color:#C8D2E2;font-size:12.5px;min-height:36px;box-sizing:border-box}.pl3-sb b{color:#fff;font-weight:600}.pl3-sb .pl3-lgd{margin-left:auto}
.pl3-lg{display:flex;align-items:center;gap:8px;font-size:12px;color:#C8D2E2}.pl3-lg i{display:block;width:150px;height:9px;border-radius:5px}.pl3-lgm{display:flex;flex-direction:column;gap:5px;padding:0 16px 16px;font-size:12px;color:#5B6680}.pl3-lgm i{display:block;height:10px;border-radius:5px}.pl3-lgm span{display:flex;justify-content:space-between}
.pl3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.pl3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.pl3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.pl3-ge:active{cursor:grabbing}.pl3-ge img{-webkit-user-drag:none}
.pl3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.pl3-ob,.pl3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.pl3-ob{width:36px;padding:0}.pl3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.pl3-ob:hover,.pl3-ens:hover{background:rgba(25,40,70,.92)}.pl3-ob[aria-pressed=true]{background:#fff;color:#13224A}
.pl3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.pl3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;line-height:1.4;text-align:center;pointer-events:none}
.pl3-m .pl3-top{left:14px;right:14px;top:10px;gap:3px}.pl3-m .pl3-ti{display:flex;align-items:baseline;gap:8px;min-width:0;max-width:100%}.pl3-m .pl3-ti h1{font-size:22px;line-height:1.15;white-space:nowrap}.pl3-m .pl3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.pl3-m .pl3-gr{height:120px}
.pl3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.pl3-un.pl3-unl{white-space:normal}.pl3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#E5612A}.pl3-un i.pl3-r{background:#F6A54C}
.pl3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.pl3-bas::-webkit-scrollbar{display:none}.pl3-m .pl3-sw{flex-wrap:nowrap}.pl3-m .pl3-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}.pl3-m .pl3-sw em{font-size:12px}
/* la fiche */
.pl3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.pl3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.pl3-big{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.pl3-big b{font:700 40px/1 Geist,system-ui,sans-serif;letter-spacing:-.02em}.pl3-big span{font-size:13.5px;color:#5B6680;line-height:1.35}
.pl3-bd{display:inline-flex;align-self:flex-start;align-items:center;gap:7px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:700}.pl3-bd i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}
.pl3-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.pl3-dl div{min-width:0}.pl3-dl dt{font-size:12px;color:#5B6680}.pl3-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.pl3-dl dd small{display:block;font-size:12px;font-weight:400;color:#5B6680}
.pl3-sec{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:8px}
.pl3-ex{margin:0;padding:0;list-style:none}.pl3-ex li{border-top:1px solid #EFEBE4}.pl3-ex li:first-child{border-top:0}.pl3-ex button{display:flex;width:100%;align-items:center;gap:10px;border:0;background:none;padding:7px 0;font:500 14px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;text-align:left}.pl3-ex button:hover span{text-decoration:underline}.pl3-ex i{display:block;width:10px;height:10px;border-radius:50%;flex:none;border:1.5px solid rgba(19,34,74,.25)}.pl3-ex span{flex:1;min-width:0}.pl3-ex b{font-variant-numeric:tabular-nums}
.pl3-ch{border-radius:12px;padding:10px 12px;background:#F3F6FB;font-size:13.5px;line-height:1.45}.pl3-ch b{font-weight:700}.pl3-ch p{margin:0}.pl3-ch p+p{margin-top:4px}
.pl3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.pl3-vx{color:#8A4B00;font-weight:600}.pl3-lk{border:0;background:none;padding:0;font:inherit;color:#13224A;text-decoration:underline;cursor:pointer}
.pl3-ind{background:#FFF0DB;color:#8A4B00}.pl3-rec{background:#FDE3E0;color:#A5180B}.pl3-mod{background:#FFF0DB;color:#8A4B00}.pl3-fro{background:#E4EDFB;color:#1E4FA8}
/* sections */
.pl-dec{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.pl-dec span{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;border-radius:999px;padding:4px 10px;font-size:12.5px;background:#fff}.pl-dec i{display:block;width:10px;height:10px;border-radius:3px}.pl-dec b{font-variant-numeric:tabular-nums}
.pl-note{margin:10px 0 0;font-size:12.5px;line-height:1.45;color:#5B6680}
@media (max-width:899px){.pl3-fi{padding:12px 14px 16px}.pl3-big b{font-size:34px}}`;
  const css = () => { if (!document.getElementById('css-planete3')) { const s = document.createElement('style'); s.id = 'css-planete3'; s.textContent = CSS + BUL_CSS; document.head.appendChild(s); } };
  // bulle de la valeur au survol (souris) ou au toucher bref (téléphone), comme Océans
  const BUL_CSS = `.pl3-bul{position:absolute;z-index:4;pointer-events:none;background:rgba(9,18,36,.92);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:6px 10px;font-size:12.5px;line-height:1.35;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}.pl3-bul b{font-size:15px;font-weight:700}.pl3-bul span{display:block;color:#C8D2E2}`;

  // le CO₂ mois par mois : une courbe simple, le dernier mois marqué ; mobile : haute, pleine largeur, axe dans le graphique, lecture au doigt
  function Co2({ dates, ppm, mob }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), W = Math.max(260, W0 || 0), H = mob ? Math.max(220, Math.round(W * .72)) : 190, L = mob ? 4 : 34, R = mob ? 38 : 44, T = mob ? 22 : 10, B = mob ? 24 : 22, fs = mob ? 12 : 10.5;
    const pts = dates.map((d, k) => [d, ppm[k]]).filter(p => ok(p[1])), n = pts.length; if (n < 2) return null;
    const v = pts.map(p => p[1]), G = mob ? grille(Math.min(...v), Math.max(...v), 4) : null, lo = G ? G.lo : Math.floor(Math.min(...v) / 4) * 4, hi = G ? G.hi : Math.ceil(Math.max(...v) / 4) * 4;
    const X = k => L + k / (n - 1) * (W - L - R), Y = u => T + (hi - u) / ((hi - lo) || 1) * (H - T - B), gr = G ? G.v : []; if (!G) for (let u = lo; u <= hi; u += 4) gr.push(u);
    const d = 'M' + pts.map((p, k) => `${X(k).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(' L'), der = pts[n - 1];
    const lab = k => { const [a, m] = pts[k][0].split('-'); return `${MOISC[+m - 1]} ${a}`; }, hv = lecI(hx, L, R, W, n);
    const xl = pts.map((p, k) => p[0].endsWith('-01') ? { x: X(k), t: p[0].slice(0, 4) } : null).filter(Boolean), xs = mob ? xEti(xl, W, H - 6) : xl;
    return html`<div class="pl-co p2-g ${mob ? 'p2-full' : ''}" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`CO₂ mois par mois, de ${lab(0)} à ${lab(n - 1)}`} ...${lec}>
      ${gr.map((u, k) => html`<line x1=${L} x2=${W - R} y1=${Y(u)} y2=${Y(u)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(u) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${u}${k === gr.length - 1 ? ' ppm' : ''}</text>` : html`<text x=${L - 5} y=${Y(u) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${u}</text>`}`)}
      ${xs.map(e => html`<text x=${e.x} y=${H - 6} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
      <path d=${d} fill="none" stroke=${SV_26} stroke-width=${mob ? 2.6 : 2.2} stroke-linejoin="round"/>
      <circle cx=${X(n - 1)} cy=${Y(der[1])} r="4.5" fill=${SV_26} stroke="#fff" stroke-width="1.5"/><text x=${X(n - 1) + 7} y=${Y(der[1]) + 4} font-size=${mob ? 13 : 11.5} font-weight="700" fill="#13224A">${MOISC[+der[0].slice(5) - 1]}</text>
      ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${lab(hv)} lignes=${[['CO₂', SV_26, `${fr(pts[hv][1].toFixed(2))}${NB}ppm`]]}/><circle cx=${X(hv)} cy=${Y(pts[hv][1])} r="4" fill=${SV_26} stroke="#fff" stroke-width="1.5"/>`}
    </svg></div>`;
  }

  // une barre par année (StBarres) ; mobile : haute, pleine largeur
  function Barres({ rb, mob, loB, hiB, coul, fmt, ligne, pas = .3 }) {
    const [r, W] = useW();
    return html`<div class=${mob ? 'p2-full' : ''} ref=${r}><${StBarres} data=${rb} mob=${mob} H=${mob ? Math.max(220, Math.round((W || 360) * .72)) : 200} lo=${loB} hi=${hiB} pas=${pas} fmt=${fmt} coul=${coul} ligne=${ligne}/></div>`;
  }

  // ---------- déplacement et zoom de la carte du haut : même code que Cyclones (pages/cyclones.js, Geste), plus un bouton en plus dans les outils (extra) ----------
  // vue v = { s : zoom, x, y : décalage en px } : un point p de la carte de base est dessiné en p × s + (x, y) ; borne(v) garde la carte dans le cadre
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  const PINCE = 'emb-pl-pince';
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, depart, borne, mob, rendu, outils, extra }) {   // depart : vue de départ si ce n'est pas la vue d'ensemble (zoom sur une région de la liste)
    const [v, setV] = useState(() => borne(depart || v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY); }
      else { P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return;
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap;
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -E.cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="pl3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="pl3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="pl3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="pl3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="pl3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="pl3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // repères posés sur la carte (points des écarts les plus forts, noms des continents) : masqués par défaut, activables, choix mémorisé (nouvelle clé :
  // l'ancien choix « affichés » ne compte plus) ; ta ville reste toujours montrée
  const REP = 'emb-pl-reperes2', repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };
  // carte dessinée par la carte graphique (EMB_FLUIDE.Champ, site/fluide.js) à partir de la grille des écarts (outils/planete.py, ecarts_gl.webp) : champ interpolé
  // en douceur et côtes retracées d'un trait fin, nets à tous les zooms ; l'image du calcul reste dessous tant que ce n'est pas prêt (ou sans WebGL)
  const FL = window.EMB_FLUIDE, H0 = { t: 0, sub: () => () => {} }, H1 = { t: 1, sub: () => () => {} };
  // grille des écarts (1,5°) : moyenne des 9 cases autour du point (≈ 450 km de côté) ; une case seule est trop bruitée (relief, côtes : écart entre le modèle et la normale)
  const decode = g => { try { const b = atob(g.a), q = new Int8Array(b.length); for (let i = 0; i < b.length; i++) q[i] = (b.charCodeAt(i) << 24) >> 24; return q; } catch (e) { return null; } };
  const valeur = (G, q, la, lo) => { if (!G || !q) return null; const i0 = Math.round((la - G.lat0) / G.dlat), j0 = Math.round((((lo - G.lon0) % 360) + 360) % 360 / G.dlon); let s = 0, n = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const i = i0 + di, j = ((j0 + dj) % G.nlon + G.nlon) % G.nlon; if (i < 0 || i >= G.nlat) continue; const x = q[i * G.nlon + j]; if (x !== G.vide) { s += x * G.pas; n++; } }
    return n >= 5 ? s / n : null; };

  return function Planete() {
    const pnF = E.usePnx('planete', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [GR, setGR] = useState(null), [VI, setVI] = useState(null), [comp, setComp] = useState(null);
    const [mode, setMode] = useState('hier'), [cible, setCible] = useState(null), [rep, setRep0] = useState(repLu), [, tic] = useState(0), refChez = useRef(null);
    const [glPret, setGlPret] = useState(null), topR = useRef(null), [boite, setBoite] = useState(null);
    const VU = useRef(null), [bul, setBul] = useState(null), tap = useRef(null);
    // bas réel du titre, de la phrase et des boutons posés sur la carte, et haut du bandeau du bas (mesurés) : la carte se cadre entre les deux
    useEffect(() => { const e = topR.current; if (!e) return; const mp = e.parentElement.getBoundingClientRect(); let b = 0;
      [...e.querySelectorAll('h1,p,b,span,button')].forEach(x => { const r = x.getBoundingClientRect(); if (r.width > 0) b = Math.max(b, r.bottom - mp.top); });
      const sb = e.parentElement.querySelector('.pl3-sb'), ys = sb ? Math.round(sb.getBoundingClientRect().top - mp.top) : null, k = [Math.round(b), ys];
      if (JSON.stringify(k) !== JSON.stringify(boite)) setBoite(k); });
    const setRep = v => { setRep0(v); try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    useEffect(() => { css(); const t0 = document.title; document.title = 'Température de la planète · Embellie'; document.body.classList.add('ocean');
      E.charge('planete').then(j => { setJ(j); const v = j && j.maj ? '?v=' + j.maj.replace(/\D/g, '') : '';
        if (j && j.carte && j.carte.grille) fetch(E.img('planete', j.carte.grille) + v).then(r => r.ok ? r.json() : null).then(g => setGR(g ? { G: g, h: g.hier ? decode(g.hier) : null, m: g.j30 ? decode(g.j30) : null } : false)).catch(() => setGR(false));
        if (j && j.villes && j.villes.fichier) fetch(E.img('planete', j.villes.fichier) + v).then(r => r.ok ? r.json() : null).then(x => setVI(x || false)).catch(() => setVI(false)); else setVI(false); })
        .catch(e => { console.warn(e); setErr(true); });
      const f = () => tic(x => x + 1); addEventListener('resize', f);
      return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les températures de la planète ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement de la planète…</p></main>`;
    const now = Date.now(), M = J.monde || {}, A = J.annee || {}, C = J.carte || null, CO = J.co2 || {}, an = +((M.date || J.date || J.maj || '2026').slice(0, 4));
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('planete', f) + v;
    const P = C && C.echelle && C.echelle.length > 1 ? C.echelle : ECH0;
    const j30 = C && C.j30 && C.j30.fichier ? C.j30 : null, md = mode === '30j' && j30 ? '30j' : 'hier', IM = md === '30j' ? j30 : C;
    const lab30 = j30 ? (j30.n >= 28 ? '30 derniers jours' : `Depuis le ${jc(j30.du)}`) : '', lab30l = j30 ? (j30.n >= 28 ? 'ces 30 derniers jours' : `du ${jc(j30.du)} au ${jc(j30.au)}`) : '';
    const pts = IM ? (IM.points || []).filter(e => ok(e.x) && ok(e.y) && ok(e.a)) : [];
    const ville = E.ville ? E.ville() : null;
    // fraîcheur : calcul du jour, chiffres mondiaux ERA5 (2 jours de retard d'habitude), carte (la veille)
    const retard = J.maj && now - Date.parse(J.maj) > 36 * 36e5, eraVieux = M.date && now - Date.parse(M.date + 'T12:00:00Z') > 5.5 * 864e5;
    const carteVieille = C && C.date && now - Date.parse(C.date + 'T12:00:00Z') > 3.5 * 864e5;
    // ---------- la réponse en une ligne ----------
    const jd = M.date ? jm(M.date) : '', rg = M.rang && M.rang[0] && M.rang[1] ? M.rang : null;
    const quoi = !ok(M.a_pi) ? 'Température mondiale : données indisponibles'
      : rg && rg[0] === 1 ? `Record de chaleur pour un ${jd}` : rg && rg[0] <= 3 ? `${rg[0]}ᵉ journée la plus chaude pour un ${jd}` : `${deg(M.a_pi)} au-dessus de l’ère préindustrielle`;
    const quoiTxt = quoi;
    const pill = retard ? { r: 1, t: `Données du ${jourH(J.maj)} : mise à jour en retard` } : eraVieux ? { r: 1, t: `Chiffres mondiaux du ${jm(M.date)} : mise à jour en retard` }
      : ok(M.a_pi) && rg && rg[0] <= 3 ? { r: 0, t: `${deg(M.a_pi)} au-dessus de l’ère préindustrielle (1850-1900)` } : ok(M.a) ? { r: 0, t: `${deg(M.a)} par rapport à d’habitude (1991-2020)` } : null;
    const courtM = !ok(M.a_pi) ? quoiTxt : rg && rg[0] <= 3 ? `${rg[0] === 1 ? `Record pour un ${jc(M.date)}` : `${rg[0]}ᵉ plus chaude pour un ${jc(M.date)}`} · ${deg(M.a_pi)} vs préindustriel` : `${deg(M.a_pi)} au-dessus de l’ère préindustrielle`;
    const alerte = retard || eraVieux || !ok(M.a_pi);
    const ligneM = !ok(M.a_pi) ? `Température mondiale indisponible${retard ? ` · mise à jour en retard (${jc(J.maj)})` : ''}` : retard || eraVieux ? `${courtM} · mise à jour en retard (${jc(retard ? J.maj : M.date)})` : courtM;

    // ---------- le haut de page : carte plein cadre ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0;
    const TIROIR = 22, RUB = 36, PANEL = pnF ? 24 : 380 + Math.max(16, (Wv - 1240) / 2) + 16;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hh)));
    const avecSw = !!(C && C.j30 && C.j30.fichier);
    const hautT = mob ? (alerte ? 84 : 62) : avecSw ? 214 : 172;   // place prise en haut par le titre (et les boutons sur ordinateur)
    const mg = mob ? [hautT, 0, TIROIR + (avecSw ? RUB + 16 : 6), 0] : [hautT, 0, 40, 0];   // [haut, droite, bas, gauche] : la carte entière (pôle à pôle) tient entre le titre et le bas
    // ordinateur : le monde entier (une fois) tient dans la zone libre, sous le titre (mesuré), au-dessus du bandeau (mesuré), à gauche de la fiche ; centré en hauteur ;
    // téléphone : la carte va du titre au ruban, on la fait glisser (le monde fait le tour)
    const Tm = !mob && boite && boite[0] > 0 ? boite[0] + 14 : mg[0], Bm = !mob ? Math.min(boite && boite[1] ? boite[1] - 10 : Hm - mg[2], Hm - 52 - 40 - 10) : Hm - mg[2];   // au-dessus des outils de zoom (bas : 52 px) et du bandeau
    // ordinateur : la carte remplit tout le cadre (comme Vagues) ; HiF = hauteur du monde entier dans la zone libre, gardée pour dézoomer jusqu'au monde entier et pour la netteté maximale
    const HiF = mob ? Hm - mg[2] - mg[0] : Math.round(Math.min(Bm - Tm, (Wv - PANEL - 32) / 2)), Hi = mob ? HiF : Hm, T0 = mob ? mg[0] : 0, B0 = T0 + Hi, iw = Hi * 2, visC = mob ? Wv / 2 : (Wv - PANEL) / 2;
    const Tz = mob ? T0 : Tm, Bz = mob ? B0 : Bm, sMin = mob ? 1 : HiF / Hi;   // zone libre (sous le titre, au-dessus du bandeau) ; dézoom minimal : le monde entier dans cette zone
    const cx = ville ? (ville.lo + 180) / 360 : (10 + 180) / 360;   // départ : centré sur la ville choisie, sinon sur l'Europe et l'Afrique
    // la carte fait le tour de la Terre (image répétée, décalage ramené dans [-largeur, 0[) ; zoom de 1 à 4 (grille de 1,5° : au-delà, on ne voit plus que des pavés flous) ; à la verticale, la carte reste entre le titre et le bas
    const zMax = (C && C.gl && FL && FL.gl.ok && glPret !== false ? 6 : 4) * (mob ? 1 : HiF / Hi);   // même netteté maximale qu'avant, la carte de départ étant plus grande sur ordinateur   // carte WebGL : côtes nettes, on peut agrandir davantage ; image du calcul : ×4 au plus
    const borne = n => { const s = E.cl(n.s, sMin, Math.max(1, zMax)), W = iw * s, Hs = Hi * s, x = ((n.x % W) + W) % W - W, y = s < 1 ? Math.round(Tz + (Bz - Tz - Hs) / 2) : Hs <= Hi + .5 ? T0 : E.cl(n.y, B0 - Hs, T0); return { s, x, y }; };
    // départ : téléphone, le monde de haut en bas ; ordinateur, zoomé sur la ville choisie (sinon l'Europe et l'Afrique), centré dans la zone libre, sans bande vide
    const s0 = mob ? 1 : Math.min(2.2, Math.max(1, zMax)), cy = ville ? (90 - ville.la + 6) / 180 : (90 - 38) / 180;
    const v0 = { s: s0, x: (((visC - cx * iw * s0) % (iw * s0)) + iw * s0) % (iw * s0) - iw * s0, y: mob ? T0 : E.cl((Tz + Bz) / 2 - cy * Hi * s0, B0 - Hi * s0, T0) };
    const sC = mob ? 3 : Math.max(1, Math.min(zMax, 3 * HiF / Hi)), depart = cible ? { s: sC, x: visC - cible.x * iw * sC, y: (Tz + Bz) / 2 - cible.y * Hi * sC } : null;
    // zones où rien ne se pose : titre, bas (ruban et tiroir, ou bandeau), fiche (ordinateur), outils de zoom
    const outils = mob ? `right:12px;bottom:${TIROIR + (avecSw ? RUB + 22 : 14)}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:52px`;
    const xo = mob ? Wv - 12 - 120 : Math.max(24, (Wv - 1240) / 2);
    const interdits = mob ? [[0, 0, Wv, T0 - 2], [0, B0 + 2, Wv, Hm], [xo, Hm - TIROIR - (avecSw ? RUB + 22 : 14) - 40, Wv, Hm]] : [[0, 0, Wv, Tz - 2], [0, Bz + 2, Wv, Hm], [Wv - PANEL, 0, Wv, Hm], [xo, Hm - 52 - 40, xo + 270, Hm]];
    const libre = (b) => !interdits.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) && b[0] >= 2 && b[2] <= Wv - 2;
    const gv = GR && GR.G ? (md === '30j' ? GR.m : GR.h) : null, vVille = ville && GR ? valeur(GR.G, gv, ville.la, ville.lo) : null;
    const mondeV = V => { VU.current = V; const W = iw * V.s, Hs = Hi * V.s, X = x => V.x + x * W, Y = y => V.y + y * Hs, dans = x => x > -40 && x < Wv + 40;
      const L = [];   // repères : {x, y, t (texte complet), c (texte court), k : 'p' point, 'v' ville, 'n' continent}
      [0, 1, 2].forEach(n => {
        if (ville) { const x = X(n + (ville.lo + 180) / 360), y = Y((90 - ville.la) / 180); if (dans(x)) L.push({ k: 'v', x, y, n, t: `${ville.nom}${ok(vVille) ? ` ${sg(vVille)}${NB}°C` : ''}`, c: ville.nom, nom: ville.nom, a: vVille }); }
        if (rep) pts.forEach(p => { const x = X(n + p.x), y = Y(p.y); if (dans(x)) L.push({ k: 'p', p, x, y, n, t: `${court(p.nom)} ${sg(p.a)}${NB}°C`, c: `${sg(p.a, 0)}${NB}°C`, nom: court(p.nom), a: p.a }); });
        if (rep) (C && C.etiq || []).forEach(e => { const x = X(n + e.x), y = Y(e.y); if (dans(x) && V.s < 3) L.push({ k: 'n', x, y, n, t: e.nom }); }); });
      // les points d'abord (dans les zones libres), puis leurs étiquettes : à droite, à gauche, dessous ou dessus, sans toucher une autre ni un point ; sinon le texte court, sinon rien
      const pris = [], vis = L.filter(l => l.k === 'n' || libre([l.x - 9, l.y - 9, l.x + 9, l.y + 9]));
      vis.filter(l => l.k !== 'n').forEach(l => pris.push([l.x - 10, l.y - 10, l.x + 10, l.y + 10]));
      const lw = t => t.length * 7.3 + 18, H2 = 12, pl = new Map();
      for (const l of vis.filter(l => l.k === 'v').concat(vis.filter(l => l.k === 'p'), vis.filter(l => l.k === 'n'))) { let r = null;
        for (const t of (l.k === 'n' ? [l.t] : [l.t, l.c])) { const w = l.k === 'n' ? t.length * 8 + 6 : lw(t);
          const cand = l.k === 'n' ? [['c', [l.x - w / 2, l.y - 9, l.x + w / 2, l.y + 9]]] : [['d', [l.x + 12, l.y - H2, l.x + 12 + w, l.y + H2]], ['g', [l.x - 12 - w, l.y - H2, l.x - 12, l.y + H2]], ['b', [l.x - w / 2, l.y + 12, l.x + w / 2, l.y + 12 + 2 * H2]], ['h', [l.x - w / 2, l.y - 12 - 2 * H2, l.x + w / 2, l.y - 12]]];
          for (const [c, bx] of cand) { if (!libre(bx) || pris.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue; r = { c, t }; pris.push(bx); break; }
          if (r) break; }
        pl.set(l, r); }
      const pos = c => ({ d: 'left:20px;top:50%;transform:translateY(-50%)', g: 'right:20px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:20px;transform:translateX(-50%)', h: 'left:50%;bottom:20px;transform:translateX(-50%)' })[c];
      const eti = l => { const r = pl.get(l); if (!r) return null; const det = l.k === 'v' && ok(l.a) ? html` <em>${sg(l.a)}${NB}°C</em>` : l.k === 'p' ? html` <em style=${`color:${l.a > 0 ? '#FFB27A' : '#9CC3FF'}`}>${sg(l.a)}${NB}°C</em>` : '';
        return html`<span style=${pos(r.c)}>${r.t === l.t ? html`${l.k === 'p' || l.k === 'v' ? l.nom : l.t}${det}` : det || l.nom}</span>`; };
      const G = C && C.gl && FL && FL.gl.ok && glPret !== false ? C.gl : null, gb = G && G.bbox ? G.bbox : [-180, -90, 180, 90];
      return html`<div class="pl3-ws">${G && html`<${FL.Champ} atlas=${url(G.ecarts)} terre=${url(G.terre)} meta=${G} palette=${P} H=${md === '30j' ? H1 : H0} w=${Wv} h=${Hm} sombre=${.9} couleurs=${{ cote: '#1E2A44' }} onPret=${setGlPret}
          place=${() => [0, 1, 2].map(n => [X(n) + (gb[0] + 180) / 360 * W, V.y + (90 - gb[3]) / 180 * Hs, W * (gb[2] - gb[0]) / 360, Hs * (gb[3] - gb[1]) / 180])}/>`}
        ${G && glPret && html`<span role="img" style="position:absolute;width:1px;height:1px;overflow:hidden" aria-label=${`Carte du monde de la température de l’air par rapport à d’habitude, ${md === '30j' ? `moyenne ${lab30l}` : `le ${jc(C.date)}`}`}></span>`}
        ${!(G && glPret) && [0, 1, 2].map(n => html`<img src=${url(IM.hd || IM.fichier)} alt=${n ? '' : `Carte du monde de la température de l’air par rapport à d’habitude, ${md === '30j' ? `moyenne ${lab30l}` : `le ${jc(C.date)}`}`} draggable="false" style=${`left:${X(n).toFixed(1)}px;top:${V.y.toFixed(1)}px;width:${W.toFixed(1)}px;height:${Hs.toFixed(1)}px`}/>`)}
        ${vis.filter(l => l.k === 'n' && pl.get(l)).map(l => html`<span class="pl3-ct" key=${'n' + l.n + l.t} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}>${l.t}</span>`)}
        ${vis.filter(l => l.k === 'p').map(l => html`<button type="button" class="pl3-mk" key=${'p' + l.n + l.p.nom} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${() => setCible({ x: l.p.x, y: l.p.y, k: Date.now() })} aria-label=${`${MAJ(l.p.nom)} : ${sg(l.p.a)} °C par rapport à d’habitude, zoomer`}><i style=${`background:${pal(P, l.a)}`}></i>${eti(l)}</button>`)}
        ${vis.filter(l => l.k === 'v').map(l => html`<span class="pl3-mk pl3-vi" key=${'v' + l.n} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}><i></i>${eti(l)}</span>`)}</div>`; };
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'pl3-ens', detail: 'les noms et les repères' });
    const carte = IM ? html`<${Geste} key=${md + Hm + Wv + '-' + Hi + '-' + T0 + (cible ? cible.k : '') + (ville ? ville.id : '')} v0=${v0} depart=${depart} borne=${borne} mob=${mob} outils=${outils} extra=${btRep} rendu=${mondeV}/>`
      : html`<div class="pl3-aw" style="pointer-events:auto">Carte indisponible : le modèle GFS de la NOAA n’a pas répondu.${ok(M.a_pi) ? ' Les chiffres mondiaux restent à jour.' : ''} Nouvel essai au prochain calcul.</div>`;
    const sw = j30 && html`<div class="pl3-sw" role="group" aria-label="Période de la carte"><button type="button" aria-pressed=${md === 'hier'} onClick=${() => { setMode('hier'); setCible(null); }}>Hier<em>${jc(C.date)}</em></button><button type="button" aria-pressed=${md === '30j'} onClick=${() => { setMode('30j'); setCible(null); }}>${lab30}<em>moyenne${j30.n < 28 ? ` de ${j30.n} jours` : ''}</em></button></div>`;
    const pd = paris(Date.parse((M.date || (J.maj || '').slice(0, 10) || '2026-01-01') + 'T12:00:00Z'));
    const titre = html`<div class="pl3-ti"><h1>Température de la planète</h1><p>${mob ? `${pd.d === 1 ? '1er' : pd.d} ${MOISC[MOISL.indexOf(pd.m)] || pd.m}` : `Air à la surface de la Terre · ${M.date ? `Copernicus ERA5 du ${pd.j} ${jm(M.date)} ${M.date.slice(0, 4)}` : 'Copernicus ERA5 : indisponible'}`}</p></div>`;
    const verdict = mob ? html`<p class=${'pl3-un' + (retard || eraVieux || !ok(M.a_pi) ? ' pl3-unl' : '')} title=${ligneM}><i class=${retard || eraVieux || !ok(M.a_pi) ? 'pl3-r' : ''}></i>${ligneM}</p>`
      : html`<div class="pl3-vd"><b>${quoiTxt}</b>${pill && html`<span class=${'pl3-pl' + (pill.r ? ' pl3-r' : '')}><i></i>${pill.t}</span>`}</div>`;
    const leg = html`<span class="pl3-lg">Par rapport à d’habitude <span>${sg(P[0][0], 0)}${NB}°C</span><i style=${`background:${grad(P, P[0][0], P[P.length - 1][0])}`}></i><span>${sg(P[P.length - 1][0], 0)}${NB}°C</span></span>`;
    const legM = html`<div class="pl3-lgm"><b style="color:#13224A;font-size:12.5px">Couleurs de la carte : écart à d’habitude ${md === '30j' ? `(moyenne ${lab30l})` : '(hier)'}</b><i style=${`background:${grad(P, P[0][0], P[P.length - 1][0])}`}></i><span><span>${sg(P[0][0], 0)}${NB}°C · plus froid</span><span>0</span><span>plus chaud · ${sg(P[P.length - 1][0], 0)}${NB}°C</span></span><span style="display:block">Touchez un point pour zoomer dessus. La carte vient d’un modèle (GFS) : elle sert à voir où il fait plus chaud ou plus froid que d’habitude, à quelques degrés près.</span></div>`;

    // ---------- près de chez toi : la ville du site la plus proche qui a sa série ERA5 ----------
    const VL = VI && VI.villes ? Object.entries(VI.villes).map(([id, x]) => ({ id, ...x })) : [];
    const proche = ville && VL.length ? VL.map(x => ({ x, d: km(ville, x) })).sort((a, b) => a.d - b.d)[0] : null, ref = proche && proche.d <= 120 ? proche : null, R5 = ref ? ref.x : null;
    const enAttente = ville && VI && !ref;
    const ou = R5 ? (ref.d < 5 ? R5.nom : `${R5.nom} (à ${ent(ref.d)} km)`) : '';
    const moisV = R5 ? (R5.mois || []).filter(m => m && ok(m.a)) : [];
    const mT = (m, c) => html`<b style=${`color:${m.a > 0 ? ROUGE : m.a < 0 ? BLEU : '#13224A'}`}>${sg(m.a)}${NB}°C</b>`;
    const doux = (m, nb) => m.rang && m.rang[0] <= 10 ? ` · ${m.rang[0] === 1 ? 'le plus doux' : `${m.rang[0]}ᵉ plus doux`} depuis ${R5.an0 || 1940}` : m.rang && m.rang[0] > m.rang[1] - 10 ? ` · ${m.rang[1] - m.rang[0] + 1 === 1 ? 'le plus froid' : `${m.rang[1] - m.rang[0] + 1}ᵉ plus froid`} depuis ${R5.an0 || 1940}` : '';
    const vers = () => refChez.current && refChez.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const chezFiche = ville && html`<div class="pl3-sec"><p class="pl3-lab">Près de chez toi · ${ville.nom}</p>
      <div class="pl3-ch">${ok(vVille) ? html`<p>${md === '30j' ? MAJ(lab30l) : `Hier (${jc(C.date)})`}, dans ta région d’après la carte : ${mT({ a: vVille })} par rapport à d’habitude</p>` : GR === null ? html`<p>Lecture de la carte…</p>` : html`<p>Écart sur la carte : indisponible.</p>`}
        ${moisV.length > 0 && html`${moisV.slice(-1).map(m => html`<p>${MAJ(m.nom)}${m.partiel ? ` (jusqu’au ${jc(m.au)})` : ''} à ${R5.nom} : ${mT(m)} par rapport à 1991-2020${doux(m)}</p>`)}`}
        ${enAttente && html`<p>L’historique ERA5 de ta zone est en cours de chargement (${VI.prets} villes sur ${VI.total} pour l’instant).</p>`}
        ${R5 && html`<p><button type="button" class="pl3-lk" onClick=${vers}>${R5.nom} depuis ${R5.an0 || 1940} ↓</button></p>`}</div></div>`;

    // ---------- la fiche ----------
    const rd = M.record_date;
    const badge = rg ? (rg[0] === 1 ? html`<span class="pl3-bd pl3-rec"><i></i>Record pour un ${jd}</span>` : rg[0] <= 3 ? html`<span class="pl3-bd pl3-mod"><i></i>${stOrd(rg[0])} plus chaude pour un ${jd}</span>` : html`<span class="pl3-bd pl3-ind"><i></i>${stOrd(rg[0])} sur ${rg[1]} pour un ${jd}</span>`) : null;
    const listeEx = pts.slice().sort((a, b) => b.a - a.a);
    const fiche = html`<div class="pl3-fi">
      ${ok(M.a_pi) ? html`<p class="pl3-lab">La planète le ${jd}${M.statut === 'préliminaire' ? ' · provisoire' : ''}</p>
        <div class="pl3-big"><b style=${`color:${M.a_pi > 0 ? ROUGE : BLEU}`}>${deg(M.a_pi)}</b><span>au-dessus de l’ère<br/>préindustrielle (1850-1900)</span></div>${badge}
        <dl class="pl3-dl">
          <div><dt>Température mondiale</dt><dd>${fr((+M.t).toFixed(2))}${NB}°C<small>moyenne de l’air à 2 m</small></dd></div>
          <div><dt>Par rapport à d’habitude</dt><dd style=${`color:${M.a > 0 ? ROUGE : BLEU}`}>${deg(M.a)}<small>moyenne 1991-2020</small></dd></div>
          ${rd && ok(rd.t) && html`<div><dt>${rg && rg[0] === 1 ? 'Ancien record pour la date' : 'Record pour la date'}</dt><dd>${fr((+rd.t).toFixed(2))}${NB}°C<small>en ${rd.an}</small></dd></div>`}
          ${mob && ok(A.a_pi) && html`<div><dt>${A.an || an} depuis le 1er janvier</dt><dd style=${`color:${ROUGE}`}>${deg(A.a_pi)}<small>${A.rang && A.rang[0] ? html`${stOrd(A.rang[0])} sur ${A.rang[1]} ans` : 'vs préindustriel'}</small></dd></div>`}
        </dl>`
      : html`<p class="pl3-lab">La planète</p><div class="pl3-ch" style="background:#FFF0DB"><p><b>Température mondiale indisponible.</b> La source (Copernicus Climate Pulse) n’a pas répondu au dernier calcul : on ne peut pas dire où en est la planète aujourd’hui. Nouvel essai au prochain calcul.</p></div>`}
      ${chezFiche}
      ${IM && html`<div class="pl3-sec"><p class="pl3-lab">${md === '30j' ? `Écarts les plus forts ${lab30l}` : `Écarts les plus forts hier`}</p>
        ${listeEx.length ? html`<ul class="pl3-ex">${listeEx.map(p => html`<li><button type="button" onClick=${() => { setCible({ x: p.x, y: p.y, k: Date.now() }); if (mob) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }}><i style=${`background:${pal(P, p.a)}`}></i><span>${MAJ(p.nom)}</span><b style=${`color:${p.a > 0 ? ROUGE : BLEU}`}>${sg(p.a)}${NB}°C</b></button></li>`)}</ul>`
          : html`<p class="pl3-src">Aucun écart de plus de ${md === '30j' ? 1 : 2}${NB}°C sur une grande région.</p>`}</div>`}
      <p class="pl3-src">${retard ? html`<span class="pl3-vx">Dernier calcul ${jourH(J.maj)} : mise à jour en retard.</span> ` : ''}${carteVieille ? html`<span class="pl3-vx">Carte du ${jc(C.date)} : le modèle n’a pas été relu depuis.</span> ` : ''}Chiffres mondiaux : Copernicus ERA5${M.date ? ` (${jc(M.date)})` : ''} · carte : modèle GFS de la NOAA${C && C.date ? ` (${jc(C.date)})` : ''} comparé à la normale ERA5.</p>
    </div>`;
    const band = html`<div class="pl3-sb">${ok(A.a_pi) && html`<span>${A.an || an} depuis le 1er janvier : <b>${deg(A.a_pi)}</b> vs préindustriel${A.rang && A.rang[0] ? ` (${A.rang[0] === 1 ? '1re' : A.rang[0] + 'e'} sur ${A.rang[1]} ans)` : ''}</span>`}${ok(A.jours_15) && html`<span>Jours au-dessus de +1,5${NB}°C : <b>${A.jours_15}</b></span>`}${IM && html`<span class="pl3-lgd">${leg}</span>`}</div>`;
    // ---------- valeur au survol : écart à la normale à l'endroit visé (grille de 1,5°, moyenne des 9 cases comme pour la ville), rien hors de la carte ----------
    const sonde = (cx, cy, el) => { const V = VU.current; if (!V || !gv || !GR || !GR.G) { setBul(null); return; }
      const r = el.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, W = iw * V.s, Hs = Hi * V.s, fy = (y - V.y) / Hs;
      if (fy < 0 || fy >= 1) { setBul(null); return; }
      const f0 = ((x - V.x) / W) % 1, fx = f0 < 0 ? f0 + 1 : f0, lo = -180 + fx * 360, la = 90 - fy * 180, a = valeur(GR.G, gv, la, lo);
      if (!ok(a)) { setBul(null); return; }
      const lat = `${fr(Math.abs(la).toFixed(1))}°${NB}${la >= 0 ? 'N' : 'S'}`, lon = `${fr(Math.abs(lo).toFixed(1))}°${NB}${lo >= 0 ? 'E' : 'O'}`;
      setBul({ x, y, w: r.width, h: r.height, L: [html`<b style=${`color:${a >= .5 ? '#FFB8A8' : a <= -.5 ? '#A9C8F5' : '#fff'}`}>${deg(a, 1)}</b> par rapport à d’habitude`, html`<span>${md === '30j' ? 'moyenne de la période' : 'hier'} · ${lat}, ${lon}</span>`] }); };
    const horsCarte = t => t && t.closest && t.closest('button,a,input,select,label,.pl3-pn,.pl3-top,.pl3-sb,.pl3-bas,.pl3-ti2');
    const surCarte = {
      onPointerMove: e => { if (e.pointerType !== 'mouse') { if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8) { tap.current = null; setBul(null); } return; }
        if (e.buttons || horsCarte(e.target)) { setBul(null); return; } sonde(e.clientX, e.clientY, e.currentTarget); },
      onPointerLeave: e => { if (e.pointerType === 'mouse') setBul(null); },
      onPointerDown: e => { if (e.pointerType === 'mouse') { setBul(null); return; } tap.current = horsCarte(e.target) ? null : { x: e.clientX, y: e.clientY, t: Date.now() }; },
      onPointerUp: e => { const tp = tap.current; tap.current = null; if (e.pointerType === 'mouse' || !tp || Date.now() - tp.t > 450) return; sonde(e.clientX, e.clientY, e.currentTarget); } };
    const bulle = bul && html`<div class="pl3-bul" role="status" style=${`left:${Math.round(Math.min(bul.x + 14, bul.w - 230))}px;top:${Math.round(bul.y > bul.h - 120 ? bul.y - 64 : bul.y + 16)}px`}>${bul.L}</div>`;
    const haut = mob ? html`<section class="pl3 pl3-m" style="margin-top:-16px">
        <div class="pl3-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="pl3-gr"></div><div class="pl3-top">${titre}${verdict}</div>
          ${sw && html`<div class="pl3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div>`}</div>
        <div class="pl3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${IM && legM}</div></section>`
      : html`<section class="pl3 pl3-d" style="margin-top:-22px">
        <div class="pl3-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="pl3-gr" style=${`height:${Tz + 10}px`}></div>
          <div class="pl3-top" ref=${topR}>${titre}${verdict}${sw}</div>
          <aside class=${'pl3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="planete"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="planete"/>`}${band}</div></section>`;

    // ---------- l'année en chiffres ----------
    const c = J.courbe, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [], rec = A.record && A.record.an;
    const c2 = c && c.clim && c.y ? { clim: c.clim, y: c.y, ans: c.ans, pas: c.pas } : null;
    const cmp = comp || [rec, an - 1].filter((y, k, t) => y && ys.includes(y) && t.indexOf(y) === k);
    const k2 = [ok(A.a_pi) && { l: `${A.an || an} depuis le 1er janvier`, v: deg(A.a_pi), c: ROUGE, s: html`au-dessus du préindustriel${A.rang && A.rang[0] ? html` · ${stOrd(A.rang[0])} sur ${A.rang[1]} ans` : ''}` },
      A.mois && ok(A.mois.a_pi) && { l: `${MAJ(A.mois.nom)} jusqu’ici`, v: deg(A.mois.a_pi), c: ROUGE, s: `au-dessus du préindustriel · ${deg(A.mois.a)} vs 1991-2020` },
      A.record && ok(A.record.a_pi) && { l: 'Année la plus chaude', v: deg(A.record.a_pi), s: `en ${A.record.an} (année complète)` },
      ok(A.jours_records) && { l: `Jours records en ${A.an || an}`, v: String(A.jours_records), c: A.jours_records ? ROUGE : null, s: 'les plus chauds jamais mesurés pour leur date' },
      ok(A.jours_15) && { l: `Jours au-dessus de +1,5${NB}°C`, v: String(A.jours_15), c: A.jours_15 ? ROUGE : null, s: ok(A.serie_15) && A.serie_15 > 0 ? `dont ${A.serie_15} de suite en ce moment` : 'depuis le 1er janvier' },
      CO.jour && ok(CO.jour.ppm) && { l: 'CO₂ dans l’air', v: `${fr((+CO.jour.ppm).toFixed(1))}${NB}ppm`, s: `le ${jm(CO.jour.date)}${ok(CO.preindustriel) ? ` · ${CO.preindustriel} ppm avant l’ère industrielle` : ''}` }];
    // le réchauffement : chaque année au-dessus du préindustriel ; moyennes sur 10 ans calculées à partir des mêmes données
    const R = J.ruban || {}, rb = R.ans && R.a_pi ? R.ans.map((y, k) => [y, R.a_pi[k]]).filter(x => ok(x[1])) : [];
    const part = R.dernier_partiel && rb.length ? rb[rb.length - 1][0] : null, plein = rb.filter(x => x[0] !== part), recR = plein.length ? plein.reduce((m, x) => x[1] > m[1] ? x : m)[0] : null;
    const hiB = rb.length ? Math.max(1.8, Math.ceil(Math.max(...rb.map(x => x[1])) / .3) * .3 + .001) : 1.8, loB = rb.length ? Math.min(0, Math.floor(Math.min(...rb.map(x => x[1])) / .3) * .3) : 0;
    const moyP = (a, b) => { const v = plein.filter(x => x[0] >= a && x[0] <= b).map(x => x[1]); return v.length === b - a + 1 ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    const yF = plein.length ? plein[plein.length - 1][0] : null, m10 = yF ? moyP(yF - 9, yF) : null, m10a = yF ? moyP(yF - 19, yF - 10) : null, m40 = moyP(1940, 1969);
    const k3 = [ok(m10) && { l: `Moyenne ${yF - 9}-${yF}`, v: deg(m10), c: ROUGE, s: 'au-dessus du préindustriel, les 10 dernières années complètes' },
      ok(m10a) && { l: `Moyenne ${yF - 19}-${yF - 10}`, v: deg(m10a), s: `les 10 années d’avant : ${sg(m10 - m10a, 2)}${NB}°C en 10 ans` },
      ok(m40) && { l: 'Moyenne 1940-1969', v: deg(m40), s: 'au début de la série ERA5' },
      recR && { l: 'Année la plus chaude', v: deg(plein.find(x => x[0] === recR)[1]), c: ROUGE, s: `en ${recR}` }];
    const co = CO.mensuel || {};
    // près de chez toi : chaque année par rapport à 1991-2020, au point ERA5 le plus proche
    const rbV = R5 && R5.ans && ok(R5.normale_9120) ? R5.ans.map((t, k) => [R5.an0 + k, ok(t) ? +(t - R5.normale_9120).toFixed(2) : null]).filter(x => ok(x[1])) : [];
    const loV = rbV.length ? Math.floor(Math.min(...rbV.map(x => x[1])) / .5) * .5 : -1, hiV = rbV.length ? Math.ceil(Math.max(...rbV.map(x => x[1])) / .5) * .5 : 1;
    const PV = [[-2, '#123A7A'], [-1.2, '#2563C9'], [-.6, '#6EA6E8'], [-.2, '#C4D8EE'], [0, '#E8E1D4'], [.2, '#F6D3AE'], [.6, '#F6A54C'], [1.2, '#E5612A'], [2, '#C3262F'], [2.6, '#7E0E2E']];
    const k4 = R5 ? [...moisV.map(m => ({ l: `${MAJ(m.nom)}${m.partiel ? ` (au ${jc(m.au)})` : ''}`, v: deg(m.a, 1), c: m.a > 0 ? ROUGE : m.a < 0 ? BLEU : null, s: `${fr((+m.t).toFixed(1))}${NB}°C en moyenne, ${fr((+m.normale).toFixed(1))}${NB}°C d’habitude${doux(m)}` })),
      R5.annee && ok(R5.annee.a) && { l: `${R5.annee.nom} jusqu’au ${jc(R5.annee.au)}`, v: deg(R5.annee.a, 1), c: R5.annee.a > 0 ? ROUGE : BLEU, s: `par rapport à 1991-2020${doux(R5.annee)}` },
      R5.dix_ans && ok(R5.dix_ans.vs_6190) && { l: `${R5.dix_ans.de}-${R5.dix_ans.a} vs 1961-1990`, v: deg(R5.dix_ans.vs_6190, 1), c: ROUGE, s: `${fr((+R5.dix_ans.t).toFixed(1))}${NB}°C par an en moyenne, contre ${fr((+R5.normale_6190).toFixed(1))}${NB}°C` }].filter(Boolean) : [];
    const chez = ville && (R5 || enAttente) && html`<div ref=${refChez} style="scroll-margin-top:12px"><${StBloc} titre=${`Près de chez toi : ${R5 ? R5.nom : ville.nom}`} sous=${R5 ? `Température moyenne de l’air au point de la réanalyse ERA5 le plus proche de ${ou}${ref.d >= 5 ? `, pour ${ville.nom}` : ''} · comparée à 1991-2020` : ''}>
      ${R5 ? html`<${StChiffres} items=${k4}/>
        ${rbV.length > 10 && html`<div style="margin-top:14px"><p class="pl3-lab" style="margin-bottom:8px">Chaque année depuis ${rbV[0][0]}, par rapport à 1991-2020</p><${Barres} rb=${rbV} mob=${mob} loB=${loV} hiB=${hiV} pas=${.5} fmt=${(x, ax) => (x > 0 ? '+' : x < 0 ? '−' : '') + fr(Math.abs(x).toFixed(ax ? 1 : 2)) + (ax ? '°' : NB + '°C')} coul=${(a, x) => pal(PV, x)}/></div>`}
        ${(R5.decennies || []).length > 2 && html`<div class="pl-dec" aria-label="Moyenne de chaque décennie par rapport à 1991-2020">${R5.decennies.map(([d, a]) => html`<span><i style=${`background:${pal(PV, a)}`}></i>Années ${d} <b>${sg(a, 1)}${NB}°C</b></span>`)}</div>`}
        <p class="pl-note">Point ERA5 : ${R5.point && ok(R5.point.la) ? `${fr((+R5.point.la).toFixed(2))}° N, ${fr((+R5.point.lo).toFixed(2))}° E${ok(R5.point.alt) ? `, ${ent(R5.point.alt)} m` : ''}` : '—'} (maille d’environ 25 km). Données jusqu’au ${jc(R5.fin)} ${R5.fin ? R5.fin.slice(0, 4) : ''} : ERA5 arrive avec environ 5 jours de retard. Source : Copernicus ERA5, via Open-Meteo (CC BY 4.0).</p>`
      : html`<p class="pl-note" style="margin:0">L’historique de la température depuis 1940 se charge ville par ville (${VI.prets} sur ${VI.total} pour l’instant) : celui de ta zone arrive dans les prochains jours.</p>`}</${StBloc}></div>`;
    // les régions les plus anormales : hier et sur 30 jours
    const tabEx = (L) => L.slice().sort((a, b) => b.a - a.a).map(e => [MAJ(e.nom), html`<b style=${`color:${e.a > 0 ? ROUGE : BLEU}`}>${sg(e.a)}${NB}°C</b>`]);
    const q = [['Pourquoi deux références ?', '« D’habitude » compare à 1991-2020, pour suivre la météo du jour. L’ère préindustrielle (1850-1900) sert à mesurer le réchauffement depuis le début de l’ère industrielle : Copernicus estime que 1991-2020 était déjà 0,88 °C plus chaud que 1850-1900.'],
      ...(J.seuil_15 && J.seuil_15.txt ? [[`Que veut dire +1,5${NB}°C ?`, J.seuil_15.txt]] : []),
      ['Pourquoi la carte et les chiffres n’ont-ils pas la même date ?', 'Les chiffres mondiaux viennent de la réanalyse ERA5 de Copernicus, qui arrive avec deux jours de retard. La carte vient du modèle GFS de la NOAA, disponible dès le lendemain : elle montre où il fait plus chaud ou plus froid que d’habitude, mais elle peut se tromper de quelques degrés, surtout en montagne et près des pôles.'],
      ['Comment est calculé « près de chez toi » ?', 'Pour la ville du site la plus proche de la tienne, on prend la température moyenne de chaque jour depuis 1940 au point le plus proche de la réanalyse ERA5 (une maille d’environ 25 km). On la compare à la moyenne 1991-2020 de la même période. C’est une estimation à l’échelle d’une maille : une station météo peut donner un peu plus ou un peu moins.'],
      ['D’où viennent les données ?', 'Copernicus Climate Change Service (Climate Pulse, réanalyse ERA5) pour la température mondiale ; modèle GFS de la NOAA comparé à la normale ERA5 (WeatherBench 2) pour la carte ; ERA5 via Open-Meteo pour « près de chez toi » ; NOAA à Mauna Loa pour le CO₂.']];
    return html`<main class="stp"><div class="st-in">${haut}
      ${(k2.some(Boolean) || c2) && html`<${StBloc} titre=${`L’année ${A.an || an} en chiffres`} sous=${`Planète entière · Copernicus ERA5${A.jusqu_au ? `, jusqu’au ${A.jusqu_au}` : ''}`}><${StChiffres} items=${k2}/>
        ${c2 && html`<div style="margin-top:16px"><${SvAnnee} titre="La température mondiale jour par jour" c=${c2} an=${an} fmt=${(x, ax) => ax ? fr(Math.round(x)) + '°' : fr((+x).toFixed(2)) + NB + '°C'} unite="Température mondiale" sous=${`Température moyenne de l’air à la surface de la planète, chaque année depuis ${ys[0] || 1940} (°C)${rd && rd.an ? ` · record pour le ${jd} : ${rd.an === an ? an : rd.an}` : ''}`} comp=${cmp} setComp=${setComp} mob=${mob} noms=${rec ? { [rec]: 'année record' } : {}}/></div>`}</${StBloc}>`}
      ${chez}
      ${rb.length > 4 && html`<${StBloc} titre="Le réchauffement depuis l’ère préindustrielle" sous=${`Écart de chaque année à 1850-1900 (Copernicus ERA5)${part ? ` ; ${part} jusqu’au ${A.jusqu_au || jd}` : ''}`}>
          <${StChiffres} items=${k3}/><div style="margin-top:14px"><${Barres} rb=${rb} mob=${mob} loB=${loB} hiB=${hiB} fmt=${(x, ax) => (x > 0 ? '+' : x < 0 ? '−' : '') + fr(Math.abs(x).toFixed(ax ? 1 : 2)) + (ax ? '°' : NB + '°C')} coul=${(a, x) => a === part ? SV_26 : a === recR ? ROUGE : pal(OC_STR, (x - .8) / .8)} ligne=${{ v: 1.5, label: `+1,5${NB}°C`, coul: ROUGE }}/></div>
          <p class="pl-note">Copernicus calcule l’écart au préindustriel en ajoutant 0,88${NB}°C à l’écart à 1991-2020. Le seuil de +1,5${NB}°C de l’accord de Paris porte sur une moyenne d’une vingtaine d’années, pas sur une année seule.</p></${StBloc}>`}
      <div class="st-2">${C && (C.points || []).length > 0 && html`<${StBloc} titre="Où l’écart est le plus fort hier" sous=${`Le ${jm(C.date)}, par rapport à d’habitude, d’après la carte`}><${StTab} tetes=${['Région', 'Écart']} lignes=${tabEx(C.points)}/></${StBloc}>`}
        ${j30 && (j30.points || []).length > 0 ? html`<${StBloc} titre=${j30.n >= 28 ? 'Sur les 30 derniers jours' : `Depuis le ${jm(j30.du)}`} sous=${`Écart moyen du ${jc(j30.du)} au ${jc(j30.au)} (${j30.n} jours), d’après la carte`}><${StTab} tetes=${['Région', 'Écart']} lignes=${tabEx(j30.points)}/></${StBloc}>`
          : co.dates && co.ppm && html`<${StBloc} titre="Le CO₂ mois par mois" sous=${`Concentration mesurée à Mauna Loa (Hawaï), en ppm${CO.mois && ok(CO.mois.hausse) ? ` · ${fr((+CO.mois.hausse).toFixed(2))} ppm de plus qu’il y a un an` : ''}`}><${Co2} dates=${co.dates} ppm=${co.ppm} mob=${mob}/></${StBloc}>`}</div>
      <div class="st-2">${j30 && (j30.points || []).length > 0 && co.dates && co.ppm && html`<${StBloc} titre="Le CO₂ mois par mois" sous=${`Concentration mesurée à Mauna Loa (Hawaï), en ppm${CO.mois && ok(CO.mois.hausse) ? ` · ${fr((+CO.mois.hausse).toFixed(2))} ppm de plus qu’il y a un an` : ''}`}><${Co2} dates=${co.dates} ppm=${co.ppm} mob=${mob}/></${StBloc}>`}
      <${StComp} q=${q}/></div>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
