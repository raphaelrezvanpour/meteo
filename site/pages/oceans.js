// page de suivi « Température des océans » (#oceans) : température de la mer en surface dans le monde, données de la branche oceans (d/oceans/jour.json, cotes.json et ses cartes)
// Disposition B (comme la page Cyclones) : grande carte du monde plein cadre sous l'en-tête, qu'on déplace et qu'on zoome (mêmes gestes que Cyclones),
// écart à d'habitude ou température de l'eau, titre et réponse posés dessus, fiche à droite (tiroir sur mobile) ; « près de chez toi » si une ville est choisie ;
// dessous : les chiffres du jour, l'année jour par jour, chaque année depuis 1982, les zones, les vagues de chaleur, les mers de la francophonie, les plages et ports, Comprendre.
// Aucun chiffre n'est inventé ici : tout vient du calcul (outils/oceans.py) ; si un champ manque, la page dit « indisponible ».
(window.EMB_PAGES = window.EMB_PAGES || {}).oceans = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StChiffres, StBloc, StTab, StComp, SvAnnee, StBarres, SvLecture, bqDate } = E;
  const cl = E.cl || ((v, a, b) => Math.max(a, Math.min(b, v)));
  const ok = v => v != null && v !== '' && isFinite(v);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const f1 = v => ok(v) ? fr((+v).toFixed(1)) : '—', f2 = v => ok(v) ? fr((+v).toFixed(2)) : '—';
  const sgn = (v, k = 1) => { const r = +(+v).toFixed(k); return (r > 0 ? '+' : r < 0 ? '−' : '') + fr(Math.abs(r).toFixed(k)); };   // écart nul : sans signe
  const deg = (v, k = 1) => ok(v) ? `${k === 2 ? f2(v) : f1(v)}${NB}°C` : '—';
  const ec = (v, k = 1) => ok(v) ? `${sgn(v, k)}${NB}°C` : '—';
  const ROUGE = '#C4322B', BLEU = '#2563C9', GRIS = '#5B6680';
  const coulA = a => !ok(a) ? GRIS : a >= .25 ? ROUGE : a <= -.25 ? BLEU : GRIS;
  const ordF = n => n === 1 ? '1re' : `${n}e`;
  // rang pour la date : r sur n années, du plus chaud au plus froid
  const rangTxt = rg => { if (!rg || !rg[0] || !rg[1]) return null; const [r, n] = rg, ch = r <= n / 2; return { ch, k: ch ? r : n - r + 1, n, t: `${ordF(ch ? r : n - r + 1)} plus ${ch ? 'chaude' : 'froide'}` }; };
  const dL = iso => { const [a, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${a}`; };
  const dC = iso => { const [, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOISC[m - 1]}`; };
  const dM = iso => { const [, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; };
  const jourSem = iso => paris(Date.parse(iso + 'T12:00:00Z')).j;
  const kmT = d => d < 15 ? 'tout près' : `à environ ${d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10}${NB}km`;
  const LOIN = 250;   // au-delà, la ville est « loin de la mer »
  // palettes : les mêmes que celles du calcul (outils/oceans.py, ANO_P et TEMP_P)
  const P_ANO = [[-4, '#123A7A'], [-2.5, '#2563C9'], [-1.2, '#6EA6E8'], [-.35, '#D6E4F2'], [0, '#F2EFE8'], [.35, '#F6E2BE'], [1.2, '#F6B24C'], [2.5, '#E5612A'], [4, '#B3172F'], [5, '#6E0B33']];
  const P_TEMP = [[-2, '#3B1E6E'], [0, '#24408F'], [5, '#2563C9'], [10, '#3E9FD6'], [14, '#5CC7C0'], [18, '#A3DB8E'], [22, '#F2E27A'], [25, '#F6B24C'], [28, '#E5612A'], [30, '#B3172F'], [32, '#6E0B33']];
  const pal = (P, v) => { v = cl(v, P[0][0], P[P.length - 1][0]); let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const [a, ca] = P[i], [b, cb] = P[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const grad = (P, lo, hi) => `linear-gradient(90deg,${P.map(([v, c]) => `${c} ${cl((v - lo) / (hi - lo) * 100, 0, 100).toFixed(1)}%`).join(',')})`;
  const NIVC = { 'Modérée': '#F6C35A', 'Forte': '#F08A3C', 'Sévère': '#D9472B', 'Extrême': '#8E1B2E' }, NIVN = { 'Modérée': 1, 'Forte': 2, 'Sévère': 3, 'Extrême': 4 };
  const ZCOURT = { monde: 'Monde', natl: 'Atlantique Nord', med: 'Méditerranée', manche: 'Manche et mer du Nord', paci: 'Pacifique', indien: 'Océan Indien', poles: 'Pôles' };
  const ZORDRE = ['monde', 'natl', 'med', 'manche', 'paci', 'indien', 'poles'];
  const REGS = [['', 'Toutes'], ['europe', 'Europe'], ['amerique', 'Amériques'], ['afrique', 'Afrique'], ['indien', 'Océan Indien'], ['pacifique', 'Pacifique']];
  const BB0 = [-180, -70, 180, 75];   // cadre de la carte du monde (lon0, lat0, lon1, lat1)
  const sansArt = t => String(t).replace(/^(La|Le|Les|L’)\s?/, '').replace(/^./, x => x.toUpperCase());   // « Le golfe de Guinée » → « Golfe de Guinée »
  const dist = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };

  const CSS = `.oc3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}
.oc3-map{position:relative;overflow:hidden;background:#0D1B2E}
.oc3-ws{position:absolute;inset:0;overflow:hidden}.oc3-ws img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}
.oc3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.oc3-top{pointer-events:none}.oc3-top>*{pointer-events:auto}
.oc3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.oc3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.oc3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.oc3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.oc3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22);max-width:100%}.oc3-pl i{display:block;flex:none;width:9px;height:9px;border-radius:50%;background:#F6A54C}.oc3-pl.oc3-p0 i{background:#58C4A4}.oc3-pl.oc3-p2 i{background:#E5483A}
.oc3-sw{display:flex;gap:8px;flex-wrap:wrap}.oc3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.oc3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.oc3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.oc3-sw button[aria-pressed=true] em{color:#5B6680}
.oc3-seg{display:inline-flex;border:1px solid rgba(255,255,255,.3);border-radius:999px;overflow:hidden;background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);flex:none}.oc3-seg button{border:0;background:transparent;color:#fff;height:36px;padding:0 14px;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.oc3-seg button[aria-pressed=true]{background:#fff;color:#13224A}
.oc3-d .oc3-top{position:absolute;z-index:3;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:calc(max(16px,calc((100vw - 1240px)/2)) + 410px);display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.oc3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:380px;max-height:calc(100% - 76px);z-index:3;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.oc3-sb{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;align-items:center;gap:6px 22px;padding:0 0 0 max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px;min-height:44px}
.oc3-lg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;padding:7px 0;flex:1 1 auto;min-width:0}.oc3-lg>span{display:inline-flex;align-items:center;gap:7px}.oc3-lgb{display:block;width:150px;height:9px;border-radius:3px}.oc3-lgs{color:#8E9AB0}
.oc3-niv{display:inline-flex;gap:3px}.oc3-niv i{display:block;width:9px;height:9px;border-radius:50%;border:1.5px solid #fff;box-sizing:border-box}
.oc3-sb .sv-lec{margin-left:auto;background:transparent;padding:6px max(16px,calc((100vw - 1240px)/2)) 6px 10px;width:calc(500px + max(16px,calc((100vw - 1240px)/2)));min-width:0;flex:0 1 auto;border-radius:0;box-sizing:border-box;font-size:13px}.oc3-sb .sv-lec input[type=range]{min-width:140px}.oc3-sb .oc3-lg{flex:1 1 0}
.oc3-an{margin-left:auto;margin-right:max(16px,calc((100vw - 1240px)/2));flex:none;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;border-radius:999px;padding:6px 13px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer}.oc3-an[disabled]{opacity:.7;cursor:wait}
.oc3-m .oc3-top{position:absolute;z-index:3;left:14px;right:14px;top:10px;display:flex;flex-direction:column;gap:3px;align-items:flex-start}.oc3-m .oc3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.oc3-m .oc3-ti h1{font-size:22px;line-height:1.15;white-space:nowrap}.oc3-m .oc3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.oc3-m .oc3-gr{height:120px}
.oc3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.oc3-un.oc3-unl{white-space:normal}.oc3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.oc3-un i.oc3-q1{background:#F6A54C}.oc3-un i.oc3-q2{background:#E5483A}
.oc3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.oc3-bas::-webkit-scrollbar{display:none}.oc3-m .oc3-sw{flex-wrap:nowrap;align-items:center}.oc3-m .oc3-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}.oc3-m .oc3-seg button{height:34px;padding:0 11px;font-size:13px}
.oc3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.oc3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.oc3-lgm{margin:0;padding:4px 16px 14px;font-size:11.5px;color:#5B6680;line-height:1.45}.oc3-lgm .oc3-lgb{width:100%;margin:4px 0 3px}.oc3-lgm .oc3-lgx{display:flex;justify-content:space-between}.oc3-ti2 .sv-lec{margin:4px 12px 10px;border-radius:10px}.oc3-ti2 .oc3-an{margin:4px 16px 10px;border-color:#DCD6CA;color:#13224A}
.oc3-vide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#AEBBD0;font-size:14.5px;line-height:1.5;text-align:center;padding:0 30px}
/* repères posés sur la carte */
.oc3-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;width:22px;height:22px;display:flex;align-items:center;justify-content:center}.oc3-mk>i{display:block;width:10px;height:10px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 2px rgba(9,23,48,.55);box-sizing:content-box}
.oc3-mk.oc3-vg>i{width:12px;height:12px;border:2.5px solid #fff;box-shadow:0 0 0 4px rgba(255,255,255,.22),0 0 0 6px rgba(9,23,48,.35)}.oc3-mk.oc3-on>i{box-shadow:0 0 0 5px rgba(255,255,255,.45)}
.oc3-mk.oc3-ville>i{width:12px;height:12px;background:#13224A;border:3px solid #FFD45A}.oc3-mk.oc3-une>i{width:14px;height:14px;background:transparent;border:2.5px solid #FFD45A;box-shadow:0 0 0 4px rgba(255,212,90,.25)}
.oc3-mk>span{position:absolute;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:7px;padding:2px 7px;font:600 12.5px Geist,system-ui,sans-serif;pointer-events:none}.oc3-mk>span em{font-style:normal;font-weight:700}.oc3-mk>span small{font-weight:400;color:#C8D2E2;font-size:12px}
.oc3-zl{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;pointer-events:none;font:600 12.5px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 8px rgba(9,23,48,.9)}.oc3-zl em{font-style:normal;font-weight:700;margin-left:5px}
/* carte qu'on déplace et qu'on zoome (Geste, repris de Cyclones) */
.oc3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.oc3-ge:active{cursor:grabbing}.oc3-ge img{-webkit-user-drag:none}
.oc3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.oc3-ob,.oc3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.oc3-ob{width:36px;padding:0}.oc3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.oc3-ob:hover,.oc3-ens:hover{background:rgba(25,40,70,.92)}.oc3-ob[aria-pressed=true]{background:#fff;color:#13224A}
.oc3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none;white-space:nowrap}
.oc3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
/* fiche */
.oc-fi{padding:16px 20px 18px;display:flex;flex-direction:column;gap:11px;min-width:0}.oc-fi+.oc-fi{border-top:8px solid #F2EFE9}
.oc-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.oc-nm h2{margin:0;font:700 26px/1.12 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.oc-nm span{display:block;font-size:13px;color:#5B6680;margin-top:3px}
.oc-big{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.oc-big b{font:700 36px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A;font-variant-numeric:tabular-nums}.oc-big span{font-size:13px;color:#5B6680}
.oc-ec{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;font-size:13.5px;font-weight:700;white-space:nowrap}
.oc-ph{margin:0;font-size:14px;line-height:1.45;color:#13224A}
.oc-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.oc-dl div{min-width:0}.oc-dl dt{font-size:12px;color:#5B6680}.oc-dl dd{margin:1px 0 0;font-size:15px;font-weight:650;color:#13224A;line-height:1.3;font-variant-numeric:tabular-nums}.oc-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.oc-nf{border-top:1px solid #E6E2DA;padding-top:10px;display:flex;flex-direction:column;gap:8px}.oc-nf p{margin:0;font-size:13.5px;line-height:1.4}.oc-nf p span{display:block;color:#5B6680;font-size:12.5px}
.oc-sr{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.oc-na{background:#FFF6E8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.45;color:#5C3A00}
.oc-bt{align-self:flex-start;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.oc-zs{display:flex;flex-wrap:wrap;gap:6px}.oc-zs button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.oc-zs button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.oc-bd{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap}
.oc-chez{background:#F4F7FB;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:6px}.oc-chez h3{margin:0;font:700 19px/1.2 Geist,system-ui,sans-serif;color:#13224A}.oc-chez p{margin:0;font-size:13.5px;line-height:1.45}
.oc-mu{color:#5B6680}.oc-lk{border:0;background:none;padding:0;font:inherit;font-weight:600;color:#13224A;cursor:pointer;text-align:left;text-decoration:underline;text-decoration-color:#C9C3B8;text-underline-offset:3px}
.oc-reg{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.oc-reg button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.oc-reg button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.oc-find{display:inline-flex;align-items:center;gap:7px;border:1px solid #DCD6CA;border-radius:999px;padding:0 12px;background:#fff;height:34px}.oc-find input{border:0;outline:0;font:14px Geist,system-ui,sans-serif;width:170px;background:transparent;color:#13224A}
@media (max-width:899px){.oc-fi{padding:12px 16px 16px}.oc-big b{font-size:32px}.oc-nm h2{font-size:24px}.oc-find input{width:130px}}`;
  const css = () => { if (!document.getElementById('css-oceans')) { const s = document.createElement('style'); s.id = 'css-oceans'; s.textContent = CSS + BUL_CSS; document.head.appendChild(s); } };

  // ---------- déplacement et zoom de la carte (code de la page Cyclones, site/pages/cyclones.js, Geste) ----------
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens ; « Vue d'ensemble » revient au départ ; aide « Pincez pour zoomer » jusqu'au premier zoom
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile, boutons − et +, double clic ; la molette seule fait défiler la page
  // ajout : « extra », boutons posés avec les outils de zoom (ici : masquer / afficher les repères)
  const PINCE = 'emb-oc-pince';
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra }) {
    const [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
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
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); if (!deja) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="oc3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="oc3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="oc3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="oc3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="oc3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="oc3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // étiquettes des repères (code de Cyclones, placeEti) : à droite, à gauche, dessous ou dessus, là où elles ne touchent ni une autre étiquette ni un autre repère,
  // ni le titre, le ruban, la fiche ou le bandeau (zone libre « lib ») ; sinon le texte court ; sinon rien (le point reste)
  const placeEti = (L, lib) => { const pris = L.map(l => [l.x - 10, l.y - 10, l.x + 10, l.y + 10, l]), lw = t => String(t).length * 7.1 + 18, H2 = 11, res = new Map();
    for (const l of L) { let ok2 = null;
      for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t);
        for (const [c, bx] of [['d', [l.x + 13, l.y - H2, l.x + 13 + w, l.y + H2]], ['g', [l.x - 13 - w, l.y - H2, l.x - 13, l.y + H2]], ['b', [l.x - w / 2, l.y + 13, l.x + w / 2, l.y + 13 + 2 * H2]], ['h', [l.x - w / 2, l.y - 13 - 2 * H2, l.x + w / 2, l.y - 13]]]) {
          if (bx[0] < lib[3] || bx[2] > lib[1] || bx[1] < lib[0] || bx[3] > lib[2]) continue;
          if ((lib[4] || []).some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
          if (pris.some(q => q[4] !== l && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
          ok2 = { c, court: t !== l.t }; pris.push([...bx, l]); break; }
        if (ok2) break; }
      res.set(l, ok2); }
    return res; };
  const POS = { d: 'left:20px;top:50%;transform:translateY(-50%)', g: 'right:20px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:20px;transform:translateX(-50%)', h: 'left:50%;bottom:20px;transform:translateX(-50%)' };

  // la mer la plus proche d'un point, dans cotes.json (cases de 0,5° près des côtes)
  const proche = (C, la, lo) => { if (!C || !C.i) return null; let best = null;
    for (let k = 0; k < C.i.length; k++) { const a = C.la0 + C.i[k] * C.pas, b = C.lo0 + C.j[k] * C.pas; if (Math.abs(a - la) > 12) continue; const d = dist(la, lo, a, b); if (!best || d < best.d) best = { d, k, la: a, lo: b }; }
    if (!best) return null; const m = C.m[best.k], nm = C.mers || [];
    return { km: best.d, la: best.la, lo: best.lo, t: ok(C.t[best.k]) ? C.t[best.k] / 10 : null, a: ok(C.a[best.k]) ? C.a[best.k] / 10 : null, mer: m < nm.length ? nm[m] : null, nom: m >= nm.length ? (C.noms || [])[m - nm.length] : null }; };

  // ---------- les fiches ----------
  const Ecart = ({ a, k = 1 }) => ok(a) ? html`<span class="oc-ec" style=${`background:${a >= .25 ? '#FDE3E0' : a <= -.25 ? '#E3EEFC' : '#EEF0F4'};color:${coulA(a)}`}>${ec(a, k)} par rapport à d’habitude</span>` : html`<span class="oc-mu">écart à d’habitude indisponible</span>`;
  // record pour la date, en écart (même grille que le classement : on ne mélange pas deux calculs différents)
  const recTxt = (o, rg) => { const r = o && o.rec; if (!r || !ok(r.t) || !ok(o.tj)) return null; const df = o.tj - r.t;
    return rg && rg.ch && rg.k === 1 ? { l: 'Ancien record pour la date', v: `${r.an}`, s: Math.abs(df) < .005 ? 'battu de justesse (moins de 0,01 °C)' : `battu de ${f2(Math.abs(df))}${NB}°C` } : { l: 'Record pour la date', v: `${r.an}`, s: `${f2(Math.abs(df))}${NB}°C ${df <= 0 ? 'plus chaud qu’aujourd’hui' : 'de moins qu’aujourd’hui'}` }; };
  function FicheZone({ id, z, J, an, setZone, mob }) {
    const rg = rangTxt(z.rang), rc = recTxt(z, rg), dm = dM(J.date);
    return html`<div class="oc-fi">
      ${!mob && html`<div class="oc-zs" role="group" aria-label="Zone">${ZORDRE.filter(k => J.zones[k]).map(k => html`<button type="button" aria-pressed=${k === id} onClick=${() => setZone(k)}>${ZCOURT[k]}</button>`)}</div>`}
      <p class="oc-lab">${id === 'monde' ? 'Tous les océans' : 'Zone'}</p>
      <div class="oc-nm"><h2>${id === 'monde' ? 'Le monde' : z.nom}</h2><span>${z.sous || ''}</span></div>
      ${id === 'poles' ? html`<div class="oc-big"><b style=${`color:${coulA(z.a)}`}>${z.txt ? `${z.txt}${NB}°C` : ec(z.a)}</b><span>par rapport à d’habitude (Arctique et océan Austral)</span></div>`
        : html`<div class="oc-big"><b>${deg(z.t, id === 'monde' ? 2 : 1)}</b><span>en moyenne en surface</span></div><${Ecart} a=${z.a} k=${id === 'monde' ? 2 : 1}/>`}
      <dl class="oc-dl">
        <div><dt>Depuis la veille</dt><dd>${ok(z.d) ? (Math.abs(z.d) < .005 ? 'stable' : `${sgn(z.d, 2)}${NB}°C`) : '—'}</dd></div>
        <div><dt>Pour un ${dm}</dt><dd>${rg ? html`<span style=${rg.k <= 3 ? `color:${rg.ch ? ROUGE : BLEU}` : ''}>${rg.t}</span><small>sur ${rg.n} ans de mesures</small>` : '—'}</dd></div>
        ${rc && html`<div><dt>${rc.l}</dt><dd>${rc.v}<small>${rc.s}</small></dd></div>`}
      </dl>
      ${z.phrase && html`<p class="oc-ph">${z.phrase}</p>`}
      ${(z.neuf || []).length > 0 && html`<div class="oc-nf"><p class="oc-lab">Quoi de neuf</p>${z.neuf.map(n => html`<p><b>${n.t}</b><span>${n.x}</span></p>`)}</div>`}
      <p class="oc-sr">Données NOAA OISST du ${dL(J.date)} (1 à 2 jours de décalage). « D’habitude » : moyenne du même jour de 1991 à 2020.</p></div>`;
  }
  function FicheMer({ m, J, retour }) {
    const rg = rangTxt(m.rang), rc = recTxt(m, rg);
    return html`<div class="oc-fi"><button type="button" class="oc-bt" onClick=${retour}>‹ Retour</button><p class="oc-lab">Mer de la francophonie</p>
      <div class="oc-nm"><h2>${m.nom}</h2><span>${m.sous || ''}</span></div>
      <div class="oc-big"><b>${deg(m.t)}</b><span>en moyenne en surface</span></div><${Ecart} a=${m.a}/>
      <dl class="oc-dl"><div><dt>Depuis la veille</dt><dd>${ok(m.d) ? (Math.abs(m.d) < .05 ? 'stable' : `${sgn(m.d, 1)}${NB}°C`) : '—'}</dd></div>
        <div><dt>Pour un ${dM(J.date)}</dt><dd>${rg ? html`<span style=${rg.k <= 3 ? `color:${rg.ch ? ROUGE : BLEU}` : ''}>${rg.t}</span><small>sur ${rg.n} ans de mesures</small>` : '—'}</dd></div>
        ${rc && html`<div><dt>${rc.l}</dt><dd>${rc.v}<small>${rc.s}</small></dd></div>`}</dl>
      <p class="oc-sr">Moyenne de toutes les cases de mer de la zone (NOAA OISST, 0,25°).</p></div>`;
  }
  function FichePlage({ p, J, retour }) {
    const m = (J.mers || []).find(x => x.id === p.mer);
    return html`<div class="oc-fi"><button type="button" class="oc-bt" onClick=${retour}>‹ Retour</button><p class="oc-lab">Plage ou port</p>
      <div class="oc-nm"><h2>${p.nom}</h2><span>${p.ou || ''}${m ? ` · ${m.nom.replace(/^./, x => x.toLowerCase())}` : ''}</span></div>
      <div class="oc-big"><b>${deg(p.t)}</b><span>${p.mot || ''}</span></div><${Ecart} a=${p.a}/>
      <dl class="oc-dl"><div><dt>Depuis la veille</dt><dd>${ok(p.d) ? (Math.abs(p.d) < .05 ? 'stable' : `${sgn(p.d)}${NB}°C`) : '—'}</dd></div></dl>
      <p class="oc-sr">Température de surface de la case de mer la plus proche (environ 25 km de côté) : près du bord, l’eau peut être plus chaude ou plus froide de quelques degrés.</p></div>`;
  }
  function FicheVague({ w, retour }) {
    return html`<div class="oc-fi"><button type="button" class="oc-bt" onClick=${retour}>‹ Retour</button><p class="oc-lab">Vague de chaleur marine</p>
      <div class="oc-nm"><h2>${w.nom}</h2><span>${w.ou ? w.ou.replace(/^./, x => x.toUpperCase()) : ''}</span></div>
      ${w.niv && html`<span class="oc-bd" style=${`align-self:flex-start;background:${NIVC[w.niv] || '#ccc'};color:${/Sévère|Extrême/.test(w.niv) ? '#fff' : '#13224A'}`}>Niveau : ${w.niv.toLowerCase()}</span>`}
      <dl class="oc-dl"><div><dt>Depuis</dt><dd>${ok(w.jours) ? `${w.jours}${NB}jours` : '—'}</dd></div><div><dt>Au plus chaud</dt><dd style=${`color:${coulA(w.a)}`}>${ec(w.a)}<small>par rapport à d’habitude</small></dd></div>
        <div><dt>Surface</dt><dd>${ok(w.aire) ? `${(w.aire >= 1e6 ? fr((w.aire / 1e6).toFixed(1)) + `${NB}million${w.aire >= 2e6 ? 's' : ''} de` : Math.round(w.aire / 1000).toLocaleString('fr-FR') + `${NB}000`)}${NB}km²` : '—'}</dd></div><div><dt>Depuis la veille</dt><dd>${w.etat || '—'}</dd></div></dl>
      <p class="oc-sr">Une vague de chaleur marine : la mer reste au-dessus des 10 % des valeurs les plus chaudes de 1991-2020 pour la date pendant au moins cinq jours (méthode de Hobday, 2016, grille de 1°).</p></div>`;
  }
  // près de chez toi : la mer la plus proche de la ville choisie
  function Chez({ V, P, etat, J, voir }) {
    const tete = html`<p class="oc-lab">Près de chez toi · ${V.nom}</p>`;
    if (etat === 'att') return html`<div class="oc-chez">${tete}<p class="oc-mu">Recherche de la mer la plus proche…</p></div>`;
    if (!P) return html`<div class="oc-chez">${tete}<p>Mer la plus proche : données indisponibles pour le moment.</p></div>`;
    const m = P.mer ? (J.mers || []).find(x => x.id === P.mer) : null, nom = m ? m.nom : P.nom || 'la mer', nomMin = nom.replace(/^./, x => x.toLowerCase());
    if (P.km > LOIN) return html`<div class="oc-chez">${tete}<h3>Loin de la mer</h3><p>${V.nom} est à environ ${Math.round(P.km / 10) * 10}${NB}km de la mer la plus proche (${nomMin}), où l’eau est à ${deg(P.t)}${ok(P.a) ? html`, <b style=${`color:${coulA(P.a)}`}>${ec(P.a)}</b> par rapport à d’habitude` : ''}.</p><button type="button" class="oc-bt" onClick=${voir}>Voir sur la carte</button></div>`;
    const rg = m && rangTxt(m.rang);
    return html`<div class="oc-chez">${tete}<h3>${nom}</h3><p class="oc-mu" style="margin-top:-4px">${P.km < 15 ? `Tout près de ${V.nom}` : `${kmT(P.km).replace(/^./, x => x.toUpperCase())} de ${V.nom}`}</p>
      <div class="oc-big"><b>${deg(P.t)}</b><span>au large, le ${dC(J.date)}</span></div>${ok(P.a) && html`<${Ecart} a=${P.a}/>`}
      ${m && html`<p>Toute la zone : ${deg(m.t)}, <b style=${`color:${coulA(m.a)}`}>${ec(m.a)}</b>${rg && rg.k <= 10 ? `, ${rg.t} pour un ${dM(J.date)} sur ${rg.n} ans` : ''}.</p>`}
      <button type="button" class="oc-bt" onClick=${voir}>Voir sur la carte</button></div>`;
  }

  const comprendre = J => [['« Plus chaude que d’habitude », c’est-à-dire ?', 'On compare l’eau du jour à la moyenne du même jour entre 1991 et 2020. Sur la carte « Écart à d’habitude », l’orange et le rouge montrent une mer plus chaude que d’habitude, le bleu une mer plus froide.'],
    ['Écart ou température : quelle carte regarder ?', 'La carte « Température » montre la chaleur réelle de l’eau : plus de 28 °C sous les tropiques, moins de 0 °C près des glaces. La carte « Écart à d’habitude » montre ce qui sort de l’ordinaire pour la saison : c’est elle qui révèle les vagues de chaleur et les records.'],
    ['Qu’est-ce qu’une vague de chaleur marine ?', 'Quand la mer reste plus chaude que 90 % des années 1991-2020 pour la date pendant au moins cinq jours de suite. Le niveau dépend de l’ampleur : modérée, forte (deux fois l’écart habituel au seuil), sévère (trois fois) ou extrême (quatre fois).'],
    ['Pourquoi quelques dixièmes de degré, c’est beaucoup ?', 'À l’échelle de tous les océans, c’est une quantité de chaleur immense. Une mer plus chaude nourrit des pluies plus fortes et des cyclones plus intenses, et fatigue coraux, herbiers et poissons.'],
    ['Comment est trouvée la mer « près de chez toi » ?', `On cherche, à vol d’oiseau, le carré de mer le plus proche de ta ville (environ 50 km de côté) parmi ceux qui touchent une côte. Au-delà de ${LOIN} km, la page dit simplement que ta ville est loin de la mer.`],
    ['La température d’une plage, est-ce celle de la baignade ?', 'C’est la température de surface au large, mesurée surtout par satellite sur des carrés d’environ 25 km. Près du bord, dans une baie peu profonde ou après un coup de vent qui fait remonter l’eau du fond, elle peut différer de quelques degrés.'],
    J && J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);

  // ---------- la page ----------
  // repères (noms et écarts des océans et des mers, vagues de chaleur, plages, « à la une ») : masqués par défaut, activables ; ta ville reste toujours montrée
  // (nouvelle clé : l'ancien choix « affichés », par défaut jusqu'ici, ne compte plus)
  const REP = 'emb-oc-reperes2', repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };
  // animation des 30 jours : carte dessinée par la carte graphique (EMB_FLUIDE.Champ, site/fluide.js) à partir des écarts de chaque jour (outils/oceans.py, ecarts30.webp),
  // deux jours mêlés pixel par pixel à chaque image comme le radar, côtes retracées nettes à tous les zooms ; lancée seulement une fois les données chargées
  const F = window.EMB_FLUIDE;
  // >>> kit carte nette (copie identique dans vagues, ciel, aurores, oceans) : terres vectorielles (img/seismes-fond.json, Natural Earth 1:50 m, déjà utilisé par Séismes)
  // et images de la carte peintes dans un canevas à la densité réelle de l'écran : nettes à tous les zooms ; l'animation passe d'une image à la suivante
  // par un fondu continu, redessiné à chaque image de l'écran (~60 i/s, comme la carte radar de l'accueil), et ne part qu'une fois les images chargées
  const KN = window.EMB_KN || (window.EMB_KN = (() => {
    let FP = null, PL = null; const CH = new Map(), IM = new Map();
    // terres : polygones décodés une fois en degrés [lo, la, lo, la…], avec leur cadre b = [lo0, la0, lo1, la1]
    const fond = () => FP || (FP = fetch('img/seismes-fond.json').then(r => { if (!r.ok) throw new Error('fond ' + r.status); return r.json(); }).then(F => { const u = F.unite || .01;
      PL = (F.terre || []).map(a => { const o = new Float32Array(a.length); let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; const lo = x * u, la = y * u; o[i] = lo; o[i + 1] = la; if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; if (la < y0) y0 = la; if (la > y1) y1 = la; }
        o.b = [x0, y0, x1, y1]; return o; }); return PL; }).catch(e => { FP = null; throw e; }));
    // chemin des terres dans le repère de base de la carte (P(lo, la) → [x, y] en pixels de l'image d'origine), gardé en mémoire sous « cle » ;
    // cen (cartes en longitude/latitude) : chaque contour est déroulé au passage de 180° (Russie, Fidji…) puis ramené au plus près de la longitude cen ;
    // garde(b) : le contour de cadre b = [lo0, la0, lo1, la1] (après déroulage) touche-t-il la carte ?
    const chemin = (cle, P, garde, cen) => { if (!PL) return null; let c = CH.get(cle); if (c) return c; c = new Path2D();
      for (const o of PL) { const n = o.length >> 1, xs = new Float32Array(n); let ac = 0, x0 = 1e9, x1 = -1e9;
        for (let i = 0; i < n; i++) { let lo = o[2 * i]; if (cen != null && i) { const dl = lo - o[2 * i - 2]; if (dl > 180) ac -= 360; else if (dl < -180) ac += 360; } lo += ac; xs[i] = lo; if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; }
        const k = cen == null ? 0 : Math.round((cen - (x0 + x1) / 2) / 360) * 360;
        if (garde && !garde([x0 + k, o.b[1], x1 + k, o.b[3]])) continue;
        for (let i = 0; i < n; i++) { const q = P(xs[i] + k, o[2 * i + 1]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.closePath(); }
      CH.set(cle, c); return c; };
    // images : chargées et décodées une fois ; e.ok (prête), e.ko (introuvable) ; quand elle arrive, les fonctions de e.cb sont appelées (on redessine)
    const img = u => { let e = IM.get(u); if (e) return e; e = { im: new Image(), ok: false, ko: false, cb: new Set() };
      e.p = new Promise(res => { e.im.onload = () => { const fin = () => { e.ok = true; res(e); e.cb.forEach(f => f()); e.cb.clear(); }; e.im.decode ? e.im.decode().then(fin, fin) : fin(); };
        e.im.onerror = () => { e.ko = true; res(e); e.cb.forEach(f => f()); e.cb.clear(); }; });
      e.im.decoding = 'async'; e.im.src = u; IM.set(u, e); return e; };
    // canevas à la taille W × H (css) et à la densité de l'écran (jusqu'à 3) ; renvoie le contexte, repère en pixels css
    const toile = (cv, W, H) => { const r = Math.min(3, window.devicePixelRatio || 1), w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.r = r; cv._n = (cv._n || 0) + 1; return g; };
    // terres peintes sur la carte (remplissage, trait de côte d'épaisseur constante) ; garder (vue fixe, pendant l'animation) : copie gardée et recollée telle quelle
    const terres = (g, M, PT, sc, x, y, W, H, garder, st) => { const r = g.r, k = `${x.toFixed(2)}|${y.toFixed(2)}|${sc.toFixed(5)}|${W}|${H}|${r}|${st.f}`;
      if (M.tc && M.tc.k === k) { g.drawImage(M.tc.cv, 0, 0, W, H); return; }
      const peint = q => { q.setTransform(r * sc, 0, 0, r * sc, r * x, r * y); if (st.f) { q.fillStyle = st.f; q.fill(PT, 'evenodd'); } if (st.c) { q.lineJoin = 'round'; q.lineWidth = (st.w || 1) / sc; q.strokeStyle = st.c; q.stroke(PT); } q.setTransform(r, 0, 0, r, 0, 0); };
      if (!garder) { peint(g); return; }
      const cv = (M.tc && M.tc.cv) || document.createElement('canvas'); cv.width = Math.round(W * r); cv.height = Math.round(H * r); peint(cv.getContext('2d')); M.tc = { k, cv }; g.drawImage(cv, 0, 0, W, H); };
    return { fond, chemin, img, toile, terres };
  })());
  const useLE = (window.htmPreact && window.htmPreact.useLayoutEffect) || useEffect;
  // le canevas de la carte : M.dessine() est appelé après chaque rendu (déplacement, zoom) ; pendant l'animation, la boucle l'appelle à chaque image de l'écran
  function Toile({ M, W, H }) { const c = useRef(null); M.cv = c; useLE(() => { if (M.dessine) M.dessine(); }); useEffect(() => () => { if (M.cv === c) M.cv = null; }, []);
    return html`<canvas ref=${c} aria-hidden="true" style=${`position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none`}></canvas>`; }
  // <<< kit carte nette
  // carte agrandie et animation : le champ est peint sans terres (masque vide), puis les terres vectorielles (Natural Earth 1:50 m) par-dessus,
  // remplissage et trait de côte nets à tous les zooms (le masque de 4096 px faisait des marches sur les côtes)
  const SANS_TERRE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4XmNgAAAAAgAB3p6PvwAAAABJRU5ErkJggg==';
  const P_ANO_GL = P_ANO;   // = ANO_P d'outils/oceans.py
  const HJ = { t: 0, sub: () => () => {} };   // horloge figée : un seul jour (carte agrandie du jour)
  const MODE = 'emb-oc-mode', modeLu = () => { try { return localStorage.getItem(MODE) === 't' ? 't' : 'a'; } catch (e) { return 'a'; } };
  // ---------- valeur au survol de la carte (souris sur ordinateur, toucher sur téléphone) ----------
  // lues dans les fichiers de valeurs déjà publiés, sans perte : temp_jour.webp et ecart_jour.webp (0,25°, le jour le plus récent), ecarts30.webp (0,5°, chaque jour de l'animation),
  // terre_monde.webp (masque des terres) ; chaque fichier n'est chargé qu'au premier survol, puis gardé
  const VALS = {};
  const lit = u => VALS[u] || (VALS[u] = new Promise((ok_, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0); ok_({ w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }); } catch (e) { ko(e); } };
    im.onerror = ko; im.src = u; }).catch(e => { delete VALS[u]; throw e; }));
  const px = (I, x, y, ch = 0) => I.d[(Math.max(0, Math.min(I.h - 1, y)) * I.w + Math.max(0, Math.min(I.w - 1, x))) * 4 + ch];
  const BUL_CSS = `.oc3-bul{position:absolute;z-index:4;pointer-events:none;background:rgba(9,18,36,.92);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:6px 10px;font-size:12.5px;line-height:1.35;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.oc3-bul b{font-size:15px;font-weight:700}.oc3-bul span{display:block;color:#C8D2E2}`;
  return function Oceans() {
    const pnF = E.usePnx('oceans', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [zone, setZone0] = useState('monde'), [sel, setSel] = useState(null), [cadre, setCadre] = useState({ k: 'depart', n: 0 });
    const [mode, setMode0] = useState(modeLu), [rep, setRep0] = useState(repLu), [C, setC] = useState(null), [cEtat, setCEtat] = useState('att'), [comp, setComp] = useState(null);
    const [anOn, setAnOn] = useState(false), [glPret, setGlPret] = useState(null), [jPret, setJPret] = useState({}), veut = useRef(false), [toutV, setToutV] = useState(false), [q, setQ] = useState(''), [reg, setReg] = useState(null);
    const topR = useRef(null), [boite, setBoite] = useState(null), [, setPolice] = useState(0);
    const VU = useRef(null), MK = useRef({}).current, [bul, setBul] = useState(null), tap = useRef(null), sonN = useRef(0);
    const Mz = J && J.zones && J.zones.monde, H = F.useHorloge(Mz && Mz.gl && Mz.gl.jours ? Mz.gl.jours.length : Mz && Mz.anim ? Mz.anim.filter(Boolean).length : 0);
    const V = E.ville ? E.ville() : null;
    useEffect(() => { css(); const t0 = document.title; document.title = 'Température des océans · Embellie'; document.body.classList.add('ocean'); E.charge('oceans').then(setJ).catch(e => { console.warn(e); setErr(true); });
      const f = () => setPolice(x => x + 1); addEventListener('resize', f); document.fonts && document.fonts.ready.then(f); return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    // cases de mer près des côtes : seulement si une ville est choisie
    useEffect(() => { if (!J || !V) return; if (!J.cotes) { setCEtat('err'); return; }
      fetch(E.img('oceans', J.cotes) + (J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '')).then(r => { if (!r.ok) throw new Error('cotes ' + r.status); return r.json(); }).then(c => { setC(c); setCEtat('ok'); }).catch(e => { console.warn(e); setCEtat('err'); }); }, [J, V && V.id]);
    // rectangles occupés par le titre, la réponse, la pastille et les boutons (texte réel, pas la largeur du bloc, comme Banquise) : les repères ne se posent pas dessous
    useEffect(() => { const e = topR.current; if (!e) { if (boite) setBoite(null); return; } const mp = e.parentElement.getBoundingClientRect(), R = [];
      [...e.children].forEach(k => [...(k.children.length ? k.children : [k])].forEach(x => { const g = document.createRange(); g.selectNodeContents(x); const u = x.tagName === 'BUTTON' || x.tagName === 'SPAN' || x.tagName === 'DIV' ? x.getBoundingClientRect() : g.getBoundingClientRect();
        if (u.width > 0) R.push([u.left - mp.left, u.top - mp.top, u.right - mp.left, u.bottom - mp.top].map(Math.round)); }));
      const cle = JSON.stringify(R); if (cle !== JSON.stringify(boite && boite.R)) setBoite({ R, b: Math.max(0, ...R.map(q => q[3])) }); });
    const setMode = m => { setMode0(m); try { localStorage.setItem(MODE, m); } catch (e) { /* navigation privée */ } };
    const setRep = v => { setRep0(v); try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const setZone = k => { setZone0(k); setSel(null); H.stop(); H.pose(H.n - 1); setComp(null); setCadre(c => ({ k: 'zone', n: c.n + 1 })); };

    const now = Date.now(), Z = (J && J.zones) || {}, M = Z.monde || null, an = J && J.date ? +J.date.slice(0, 4) : new Date().getFullYear();
    const vq = J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('oceans', f) + vq;
    const retard = J && J.date && now - Date.parse(J.date + 'T23:59:00Z') > 4 * 864e5;   // NOAA publie avec 1 à 2 jours de décalage : au-delà de 4 jours, la mise à jour est en retard
    const id = Z[zone] ? zone : 'monde', z = Z[id] || null, poles = id === 'poles' && z && z.carte;
    const P = V && C ? proche(C, V.la, V.lo) : null, Pe = !V ? null : cEtat === 'att' && !C ? 'att' : P ? 'ok' : 'err';
    const G = M && M.gl && M.gl.jours && M.gl.jours.length > 1 && F && F.gl.ok && glPret !== false ? M.gl : null;
    // données plus anciennes, sans la carte WebGL : les images des 30 jours (900 px), mêlées en continu elles aussi (EMB_FLUIDE.Fondu)
    const IA = !G && M && F && F.gl.ok && glPret !== false && M.anim && M.anim.filter(Boolean).length > 1 ? M.anim.filter(Boolean) : null;
    const nj = G ? G.jours.length : IA ? IA.length : 0, joursA = G ? G.jours : IA ? IA.map(f => (/(\d{4})(\d{2})(\d{2})/.exec(f) || []).slice(1).join('-')) : [];
    const enAnim = !!(G || IA) && anOn && glPret === true && mode === 'a' && !poles && (H.on || H.t < nj - 1 - 1e-3);
    // ---------- dimensions (comme Cyclones) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hh)));
    const hautT = mob ? 58 : (boite ? boite.b + 10 : 200);
    const mg = mob ? [hautT, 0, TIROIR + RUB + 14, 0] : [hautT, pnF ? 24 : Wv - (Wv - Math.max(16, (Wv - 1240) / 2) - 380) + 12, 118, 0];   // [haut, droite (jusqu'au bord gauche de la fiche), bas (au-dessus des outils de zoom et du bandeau), gauche] : place prise par ce qui est posé sur la carte
    const visG = mg[3], visD = Wv - mg[1], visH = mg[0], visB = Hm - mg[2];
    // ordinateur : au départ, le monde entier (une fois) tient dans la zone libre — sous le titre (mesuré), à gauche de la fiche, au-dessus du bandeau —, centré en hauteur ;
    // téléphone : la carte va du haut au bas du cadre, on la fait glisser (le monde fait le tour)
    const tl = M && (M.taille_hd || M.taille) || [2800, 1128], asp = tl[0] / tl[1], BB = (M && M.bbox) || BB0;
    // la carte remplit tout le cadre, comme Vagues (téléphone et ordinateur) ; sur ordinateur, on peut encore dézoomer jusqu'au monde entier dans la zone libre (sMin)
    const Hc = Hm, Yo = 0, iw = Math.round(Hc * asp), sMin = mob ? 1 : Math.min(1, (visD - visG - 24) / iw, (visB - visH) / Hc);
    const FX = lo => (lo - BB[0]) / (BB[2] - BB[0]), FY = la => (BB[3] - la) / (BB[3] - BB[1]);
    // cadrage d'une boîte [lon0, lat0, lon1, lat1] dans la partie visible de la carte
    const cadreBoite = (b, smax = 6) => { const s = cl(Math.min((visD - visG) / ((b[2] - b[0]) / 360 * iw), (visB - visH) / ((b[3] - b[1]) / (BB[3] - BB[1]) * Hc)), 1, smax), fx = FX((b[0] + b[2]) / 2), fy = FY((b[1] + b[3]) / 2);
      return { s, x: (visG + visD) / 2 - fx * iw * s, y: (visH + visB) / 2 - fy * Hc * s }; };
    const merB = m => m && m.boite ? [m.boite[2], m.boite[0], m.boite[3] < m.boite[2] ? m.boite[3] + 360 : m.boite[3], m.boite[1]] : null;
    const chezB = () => { if (!P) return null; const a = [V.la, P.la], b = [V.lo, P.lo], pad = P.km > LOIN ? 2 : 4; return [Math.min(...b) - pad * 1.6, Math.min(...a) - pad, Math.max(...b) + pad * 1.6, Math.max(...a) + pad]; };
    // vue de départ du monde : l'Atlantique, de l'Amérique à l'océan Indien (toute la francophonie), ou la ville choisie
    // ordinateur : départ zoomé sur l'Atlantique et l'Europe (ou la ville choisie), centré dans la zone libre, sans bande vide en haut ni en bas
    const lonC = V ? (P ? (V.lo + P.lo) / 2 : V.lo) : (mob ? -5 : -10), latC = V ? (P ? (V.la + P.la) / 2 : V.la) - 6 : 38, s0 = mob ? 1 : 2.4,
      dep = { s: s0, x: ((((visG + visD) / 2 - FX(lonC) * iw * s0) % (iw * s0)) + iw * s0) % (iw * s0) - iw * s0, y: mob ? Yo : cl((visH + visB) / 2 - FY(latC) * Hc * s0, Hm - Hc * s0, 0) };
    const vueMer = sel && sel.k === 'm' ? merB((J.mers || []).find(m => m.id === sel.id)) : null;
    const v0 = poles ? { s: 1, x: 0, y: 0 } : cadre.k === 'chez' && chezB() ? cadreBoite(chezB(), 5) : cadre.k === 'mer' && vueMer ? cadreBoite(vueMer, 5) : cadre.k === 'zone' && id !== 'monde' && z && z.bbox ? cadreBoite(z.bbox, 4) : dep;
    // la carte du monde fait le tour de la Terre (image répétée) ; zoom de 1 à 6 ; à la verticale, une fois zoomé, on peut amener sous les yeux ce qui était sous le titre ou le ruban
    const bMonde = n => { const s = cl(n.s, sMin, 10), W = iw * s, k = cl((s - 1) * 2, 0, 1), x = ((n.x % W) + W) % W - W;
      if (s < 1) return { s, x, y: Math.round(visH + (visB - visH - Hc * s) / 2) };   // dézoomé au-delà du plein cadre (ordinateur) : le monde entier, centré dans la zone libre
      return { s, x, y: cl(n.y, Math.min(Yo, Hm - Hc * s - mg[2] * k), Math.max(Yo, mg[0] * k)) }; };
    // pôles : une image (deux disques), posée dans la partie visible, qu'on agrandit jusqu'à ×5 sans la perdre de vue
    const pt = z && z.taille ? z.taille : [1200, 600], pS = Math.min((visD - visG - 24) / pt[0], (visB - visH - 12) / pt[1]), PW = pt[0] * pS, PH = pt[1] * pS, PX0 = (visG + visD - PW) / 2, PY0 = (visH + visB - PH) / 2;
    const bPole = n => { const s = cl(n.s, 1, 5); let ax = Wv - (PX0 + PW) * s - 40, bx = -PX0 * s + 40, ay = Hm - (PY0 + PH) * s - 40, by = -PY0 * s + 40;
      if (s <= 1.001) { ax = Math.min(ax, 0); bx = Math.max(bx, 0); ay = Math.min(ay, 0); by = Math.max(by, 0); }
      return { s, x: cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    // obstacles : rien ne se pose sous le titre, la fiche, le ruban, les outils ou le bandeau
    // ordinateur : le titre (ses vrais rectangles), la fiche à droite, les outils et le bandeau du bas ; téléphone : le titre en haut, les outils, le ruban et le tiroir en bas
    const outilsR = mob ? [Wv - 230, Hm - TIROIR - RUB - 66, Wv, Hm - TIROIR - RUB - 16] : [Math.max(24, (Wv - 1240) / 2) - 6, Hm - 112, Math.max(24, (Wv - 1240) / 2) + 330, Hm - 58];
    const ficheR = pnF ? [Wv, 0, Wv, 0] : [Wv - Math.max(16, (Wv - 1240) / 2) - 388, 10, Wv, Hm - 50];
    const lib = mob ? [hautT + 4, Wv - 4, visB - 4, 4, [outilsR]] : [6, Wv - 4, Hm - 50, 4, [...((boite && boite.R) || [[24, 0, 640, 200]]).map(q => [q[0] - 6, q[1] - 6, q[2] + 6, q[3] + 6]), ficheR, outilsR]];
    const libre = (x, y) => x > lib[3] + 6 && x < lib[1] - 6 && y > lib[0] + 6 && y < lib[2] - 6 && !lib[4].some(q => x > q[0] - 9 && x < q[2] + 9 && y > q[1] - 9 && y < q[3] + 9);

    // ---------- le dessin de la carte ----------
    const nomMer = id_ => { const m = (J.mers || []).find(x => x.id === id_); return m ? m.nom : ''; };
    const mondeV = Vw => { VU.current = Vw;
      const W = iw * Vw.s, Hs = Hc * Vw.s, X = fx => Vw.x + fx * W, Y = fy => Vw.y + fy * Hs, dans = (x, y) => x > -40 && x < Wv + 40 && y > -40 && y < Hm + 40;
      const fond = mode === 't' ? (M.carte_t_hd || null) : (M.carte_hd || M.carte);
      // carte agrandie : le jour même dessiné par la carte graphique (0,25°, champ interpolé, côtes nettes à tous les zooms) ; sinon (données anciennes, pas de WebGL) les tuiles
      const GJ = M.gl && M.gl.jour && F && F.gl.ok && jPret[mode] !== false && Vw.s >= 1.2 && !enAnim ? M.gl.jour : null, gjPret = GJ && jPret[mode] === true;
      const T = M.tuiles, tuiles = [];
      if (T && Vw.s >= 1.6 && !enAnim && !gjPret) for (let n = 0; n < 3; n++) for (let r = 0; r < T.lig; r++) for (let c = 0; c < T.col; c++) {
        const l = X(n + c / T.col), w = W / T.col, t = Vw.y + r / T.lig * Hs, h = Hs / T.lig;
        if (l < Wv && l + w > 0 && t < Hm && t + h > 0) tuiles.push(html`<img key=${`t${mode}${n}${r}${c}`} src=${url(T.nom.replace('{m}', mode).replace('{r}', r).replace('{c}', c))} alt="" draggable="false" style=${`left:${l.toFixed(1)}px;top:${t.toFixed(1)}px;width:${(w + .6).toFixed(1)}px;height:${(h + .6).toFixed(1)}px`} onError=${e => { e.currentTarget.style.display = 'none'; }}/>`); }
      // repères : [genre, lat, lon, texte long, texte court, priorité, données]
      const R = [];
      if (V) R.push(['ville', V.la, V.lo, V.nom, V.nom, 100]);
      if (rep) {
        if (P && P.km > 15) R.push(['cote', P.la, P.lo, `${mode === 't' ? deg(P.t) : ec(P.a)} au large`, mode === 't' ? f1(P.t) + '°' : sgn(P.a) + '°', 95]);
        const u = J.une; if (u && ok(u.la) && Vw.s < 3) R.push(['une', u.la, u.lo, u.note || 'À la une', u.note || 'À la une', 90]);
        ((J.vagues && J.vagues.liste) || []).filter(w => w && ok(w.la)).forEach((w, k) => R.push(['vague', w.la, w.lo, `${w.nom} · vague ${(w.niv || '').toLowerCase()}`, w.nom, 60 - k, w]));
        if (Vw.s < 2.2) (M.etiq || []).forEach(e => R.push(['zone', e.la, e.lo, e.nom, e.nom, 10, e]));
        if (Vw.s >= 1.8) (J.mers || []).forEach(m => { const n = sansArt(m.nom); R.push(['mer', m.la, m.lo, `${n} ${mode === 't' ? f1(m.t) + '°' : sgn(m.a) + '°'}`, n, 40, m]); });
        if (Vw.s >= 3.2) (J.plages || []).forEach(p => R.push(['plage', p.la, p.lo, `${p.nom} ${mode === 't' ? f1(p.t) + '°' : sgn(p.a) + '°'}`, p.nom, 20, p]));
      }
      const L = [];
      R.forEach(r => [0, 1, 2].forEach(n => { const x = X(n + FX(r[2] < BB[0] ? r[2] + 360 : r[2])), y = Y(FY(r[1])); if (dans(x, y) && (r[0] === 'zone' || libre(x, y))) L.push({ r, x, y, t: r[3], c: r[4], n, p: r[5] }); }));
      L.sort((a, b) => b.p - a.p);
      const zl = L.filter(l => l.r[0] === 'zone'), pts = L.filter(l => l.r[0] !== 'zone'), pl = placeEti(pts, lib);
      // noms des zones (sans point) : gardés s'ils ne touchent ni un repère ni le titre
      const zok = zl.filter(l => { const w = l.t.length * 7.4 + 40, b = [l.x - w / 2, l.y - 10, l.x + w / 2, l.y + 10]; return b[0] > lib[3] && b[2] < lib[1] && b[1] > lib[0] && b[3] < lib[2] && !lib[4].some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) && !pts.some(p => Math.abs(p.x - l.x) < w / 2 + 12 && Math.abs(p.y - l.y) < 22); });
      const eti = l => { const p2 = pl.get(l); if (!p2) return null; const t = p2.court ? l.c : l.t; return html`<span style=${POS[p2.c]}>${t}</span>`; };
      const clic = r => r[0] === 'vague' ? () => setSel({ k: 'v', nom: r[6].nom }) : r[0] === 'mer' ? () => setSel({ k: 'm', id: r[6].id }) : r[0] === 'plage' ? () => setSel({ k: 'p', nom: r[6].nom }) : r[0] === 'ville' || r[0] === 'cote' ? () => setSel(null) : r[0] === 'une' ? () => setSel(null) : null;
      const coulR = r => r[0] === 'vague' ? NIVC[r[6].niv] || '#F08A3C' : r[0] === 'mer' ? (mode === 't' ? pal(P_TEMP, r[6].t) : pal(P_ANO, r[6].a)) : r[0] === 'plage' ? (mode === 't' ? pal(P_TEMP, r[6].t) : pal(P_ANO, r[6].a || 0)) : r[0] === 'cote' ? (mode === 't' ? pal(P_TEMP, P.t) : pal(P_ANO, P.a || 0)) : null;
      const actif = r => sel && ((sel.k === 'v' && r[0] === 'vague' && r[6].nom === sel.nom) || (sel.k === 'm' && r[0] === 'mer' && r[6].id === sel.id) || (sel.k === 'p' && r[0] === 'plage' && r[6].nom === sel.nom));
      const lab = r => r[0] === 'vague' ? `Vague de chaleur ${r[6].nom}, niveau ${(r[6].niv || '').toLowerCase()} : voir le détail` : r[0] === 'mer' ? `${r[6].nom} : ${deg(r[6].t)}, ${ec(r[6].a)} par rapport à d’habitude` : r[0] === 'plage' ? `${r[6].nom} : ${deg(r[6].t)}` : r[0] === 'ville' ? `${V.nom}, ta ville` : r[0] === 'cote' ? `Mer la plus proche : ${deg(P.t)}` : r[3];
      MK.dessine = () => { const c = MK.cv && MK.cv.current; if (!c) return; const g = KN.toile(c, Wv, Hm), PT = KN.chemin('oc' + iw + '|' + Hc, (lo, la) => [FX(lo) * iw, FY(la) * Hc], null, 0);
        if (!PT) { KN.fond().then(() => MK.dessine && MK.dessine(), () => {}); return; }
        for (let n = 0; n < 3; n++) { const x = Vw.x + n * W; if (x < Wv && x + W > 0) KN.terres(g, MK, PT, Vw.s, x, Vw.y, Wv, Hm, false, { f: '#1E2A44', c: '#8A97AE', w: 1 }); } };
      return html`<div class="oc3-ws">${fond ? [0, 1, 2].map(n => html`<img key=${'f' + n} src=${url(fond)} alt=${n ? '' : mode === 't' ? `Carte du monde de la température de l’eau en surface, ${dL(J.date)}` : `Carte du monde : la mer plus chaude (orange) ou plus froide (bleu) que d’habitude, ${enAnim ? 'le ' + dL(joursA[Math.round(H.t)]) : dL(J.date)}`} draggable="false" style=${`left:${X(n).toFixed(1)}px;top:${Vw.y.toFixed(1)}px;width:${(W + .6).toFixed(1)}px;height:${Hs.toFixed(1)}px`}/>`)
          : html`<div class="oc3-vide">Carte de la température de l’eau indisponible au dernier calcul : choisis « Écart à d’habitude ».</div>`}
        ${fond && tuiles}
        ${fond && GJ && html`<${F.Champ} key=${'j' + mode} atlas=${url(mode === 't' ? GJ.temp : GJ.ecart)} terre=${SANS_TERRE} meta=${{ cols: 1, rows: 1, w: GJ.w, h: GJ.h, min: mode === 't' ? GJ.tmin : GJ.amin, max: mode === 't' ? GJ.tmax : GJ.amax, jours: ['j'] }}
          palette=${mode === 't' ? P_TEMP : P_ANO_GL} H=${HJ} w=${Wv} h=${Hm} place=${() => [0, 1, 2].map(n => [X(n), Vw.y, W, Hs])} onPret=${x => setJPret(o => ({ ...o, [mode]: x }))}/>`}
        ${IA && anOn && mode === 'a' && html`<${F.Fondu} urls=${IA.map(url)} H=${H} w=${Wv} h=${Hm} visible=${() => H.on || H.t < nj - 1 - 1e-3}
          place=${() => [0, 1, 2].map(n => [X(n), Vw.y, W, Hs])} onPret=${x => { setGlPret(x); if (x && veut.current) { veut.current = false; H.joue(); } }}/>`}
        ${G && anOn && mode === 'a' && html`<${F.Champ} atlas=${url(G.ecarts)} terre=${SANS_TERRE} meta=${G} palette=${P_ANO_GL} H=${H} w=${Wv} h=${Hm} visible=${enAnim}
          place=${() => [0, 1, 2].map(n => [X(n), Vw.y, W, Hs])} onPret=${x => { setGlPret(x); if (x && veut.current) { veut.current = false; H.joue(); } }}/>`}
        ${fond && (GJ || (G && anOn && mode === 'a' && enAnim)) && html`<${Toile} M=${MK} W=${Wv} H=${Hm}/>`}
        ${zok.map(l => html`<span class="oc3-zl" key=${'z' + l.n + l.t} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}>${l.t}${mode === 'a' && ok(l.r[6].a) && html`<em style=${`color:${l.r[6].a >= .25 ? '#FFB38A' : l.r[6].a <= -.25 ? '#9CC8FF' : '#E6EAF0'}`}>${sgn(l.r[6].a)}°</em>`}</span>`)}
        ${pts.map(l => { const r = l.r, f = clic(r), c = coulR(r); return html`<button type="button" key=${r[0] + l.n + r[3]} class=${`oc3-mk oc3-${r[0] === 'vague' ? 'vg' : r[0]}${actif(r) ? ' oc3-on' : ''}`} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${f} aria-label=${lab(r)}><i style=${c ? `background:${c}` : ''}></i>${eti(l)}</button>`; })}
      </div>`; };
    const polesV = Vw => { const s = Vw.s, X = fx => Vw.x + (PX0 + fx * PW) * s, Y = fy => Vw.y + (PY0 + fy * PH) * s, src = mode === 't' && z.carte_t ? z.carte_t : z.carte;
      const L = rep ? (z.points || []).filter(p => ok(p.x) && libre(X(p.x), Y(p.y))).map(p => ({ r: ['mer', 0, 0, `${p.nom} ${mode === 't' ? f1(p.t) + '°' : sgn(p.a) + '°'}`, p.nom, 10, p], x: X(p.x), y: Y(p.y), t: `${p.nom} ${mode === 't' ? f1(p.t) + '°' : sgn(p.a) + '°'}`, c: p.nom, n: 0 })) : [], pl = placeEti(L, lib);
      return html`<div class="oc3-ws"><img src=${url(src)} alt=${`Carte des eaux polaires (Arctique à gauche, océan Austral à droite) : ${mode === 't' && z.carte_t ? 'température de l’eau' : 'écart à d’habitude'}`} draggable="false" style=${`left:${(Vw.x + PX0 * s).toFixed(1)}px;top:${(Vw.y + PY0 * s).toFixed(1)}px;width:${(PW * s).toFixed(1)}px;height:${(PH * s).toFixed(1)}px;border-radius:8px`}/>
        ${L.map(l => { const p2 = pl.get(l), p = l.r[6]; return html`<span class="oc3-mk" key=${l.t} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px;cursor:default`}><i style=${`background:${mode === 't' ? pal(P_TEMP, p.t) : pal(P_ANO, p.a)}`}></i>${p2 && html`<span style=${POS[p2.c]}>${p2.court ? l.c : l.t}</span>`}</span>`; })}</div>`; };

    // ---------- textes du haut ----------
    const rgM = M && rangTxt(M.rang), u = J && J.une;
    const quoi = !J ? 'Températures des océans indisponibles' : !M ? 'Données du jour indisponibles' : `Tous les océans : ${deg(M.t, 2)}, ${ec(M.a, 2)} par rapport à d’habitude`;
    const pill = !J ? { n: 1, t: 'Source NOAA ou calcul en panne : nouvel essai dans un moment' } : retard ? { n: 1, t: `Données du ${dL(J.date)} : mise à jour en retard` }
      : u && u.titre ? { n: /record/i.test(u.note || u.titre) ? 2 : 0, t: `${u.note ? u.note + ' : ' : ''}${u.titre}` } : rgM && rgM.k <= 3 ? { n: 2, t: `${rgM.t} pour un ${dM(J.date)} depuis 1982` } : null;
    const court = !J || !M ? quoi : retard ? `Données du ${dC(J.date)} : mise à jour en retard` : rgM && rgM.ch && rgM.k === 1 ? `Record de chaleur pour un ${dC(J.date)} · ${ec(M.a, 2)}` : rgM && rgM.k <= 3 ? `${rgM.t.replace(/^./, x => x.toUpperCase())} pour un ${dC(J.date)} · ${ec(M.a, 2)}` : `${ec(M.a, 2)} par rapport à d’habitude · ${deg(M.t, 1)}`;
    const titre = html`<div class="oc3-ti"><h1>Température des océans</h1><p>${J && J.date ? (mob ? `${jourSem(J.date).slice(0, 3)}. ${dC(J.date)}` : `Température de la mer en surface dans le monde · données du ${jourSem(J.date)} ${dL(J.date)}`) : 'Température de la mer en surface dans le monde'}</p></div>`;
    const verdict = mob ? html`<p class=${'oc3-un' + (!J || retard ? ' oc3-unl' : '')} title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'oc3-q' + (pill ? pill.n : 0)}></i>${court}</p>`
      : html`<div class="oc3-vd"><b>${quoi}</b>${pill && html`<span class=${'oc3-pl oc3-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const seg = html`<div class="oc3-seg" role="group" aria-label="Ce que montre la carte"><button type="button" aria-pressed=${mode === 'a'} onClick=${() => setMode('a')}>Écart à d’habitude</button><button type="button" aria-pressed=${mode === 't'} onClick=${() => { setMode('t'); H.stop(); H.pose(H.n - 1); }}>Température</button></div>`;
    const zonesSw = J && html`${V && html`<button type="button" aria-pressed=${cadre.k === 'chez' && !sel} onClick=${() => { setSel(null); setZone0('monde'); setCadre(c => ({ k: 'chez', n: c.n + 1 })); }}>Près de chez toi</button>`}${ZORDRE.filter(k => Z[k]).map(k => html`<button type="button" aria-pressed=${k === id && cadre.k !== 'chez'} onClick=${() => setZone(k)}>${ZCOURT[k]}${ok(Z[k].a) && k !== 'poles' && html`<em>${sgn(Z[k].a)}°</em>`}</button>`)}`;
    // légende de la carte
    const legA = html`<span><span>plus froide</span><i class="oc3-lgb" style=${`background:${grad(P_ANO, -4, 4)}`}></i><span>plus chaude que d’habitude</span><span class="oc3-lgs">(−4 à +4${NB}°C)</span></span>`;
    const legT = html`<span><span>0${NB}°C</span><i class="oc3-lgb" style=${`background:${grad(P_TEMP, -2, 32)}`}></i><span>30${NB}°C</span><span class="oc3-lgs">température de l’eau</span></span>`;
    const legV = rep && !poles && ((J && J.vagues && J.vagues.liste) || []).length > 0 && html`<span><span class="oc3-niv">${Object.entries(NIVC).map(([, c]) => html`<i style=${`background:${c}`}></i>`)}</span>vagues de chaleur : modérée → extrême</span>`;
    // animation des 30 derniers jours (écart) : les données ne sont chargées qu'à la demande ; la carte reste figée tant qu'elles ne sont pas prêtes, puis l'animation part d'elle-même
    const lancer = () => { veut.current = true; setAnOn(true); if (glPret === true) { veut.current = false; H.joue(); } };
    const lecture = mode === 'a' && !poles && (G || IA) && (anOn ? html`<${F.Lecture} H=${H} pret=${glPret === true} lab=${k => bqDate((joursA[k] || '').replace(/-/g, ''))}/>`
      : html`<button type="button" class="oc3-an" onClick=${lancer}>▶ Les ${nj} derniers jours</button>`);

    // ---------- fiche ----------
    const VL = ((J && J.vagues && J.vagues.liste) || []).filter(Boolean);
    const selV = sel && sel.k === 'v' && VL.find(w => w.nom === sel.nom), selM = sel && sel.k === 'm' && (J.mers || []).find(m => m.id === sel.id), selP = sel && sel.k === 'p' && (J.plages || []).find(p => p.nom === sel.nom);
    const retour = () => setSel(null);
    const voirChez = () => { setSel(null); setZone0('monde'); setCadre(c => ({ k: 'chez', n: c.n + 1 })); haut(); };
    const haut = () => { const e = document.querySelector('.oc3'); e && e.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const nonDispo = msg => html`<div class="oc-fi"><p class="oc-lab">Température des océans</p><div class="oc-big"><b style="font-size:26px">Données indisponibles</b></div><div class="oc-na">${msg}</div><p class="oc-sr">Source : NOAA OISST v2.1.</p></div>`;
    const fiche = !J ? nonDispo('Les températures des océans ne se chargent pas : la source (NOAA) ou notre calcul est en panne. Nouvel essai dans un moment.')
      : !z ? nonDispo(`Le calcul du ${J.maj ? dL(J.maj.slice(0, 10)) : 'dernier passage'} n’a pas produit les moyennes des océans. Nouvel essai au prochain calcul.`)
      : selV ? html`<${FicheVague} w=${selV} retour=${retour}/>` : selM ? html`<${FicheMer} m=${selM} J=${J} retour=${retour}/>` : selP ? html`<${FichePlage} p=${selP} J=${J} retour=${retour}/>`
      : html`${V && html`<div class="oc-fi" style="padding-bottom:4px"><${Chez} V=${V} P=${P} etat=${Pe} J=${J} voir=${voirChez}/></div>`}<${FicheZone} id=${id} z=${z} J=${J} an=${an} setZone=${setZone} mob=${mob}/>`;

    // ---------- le haut de page : carte plein cadre ----------
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'oc3-ens', detail: 'les noms et les repères' });
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:68px`;
    const carte = !J || !M ? html`<div class="oc3-vide" style=${mob ? `padding-bottom:${TIROIR + 40}px` : 'padding-right:440px'}>${!J ? 'Carte indisponible : les données des océans ne se chargent pas.' : 'Carte indisponible : pas de données pour le moment.'}</div>`
      : poles ? html`<${Geste} key=${'p' + Hm + Wv + cadre.n} v0=${v0} borne=${bPole} mob=${mob} outils=${outils} extra=${btRep} rendu=${polesV}/>`
      : html`<${Geste} key=${'m' + Hm + Wv + Hc + '-' + Yo + cadre.k + cadre.n + (sel && sel.k === 'm' ? sel.id : '') + (P ? 'p' : '')} v0=${v0} borne=${bMonde} mob=${mob} outils=${outils} extra=${btRep} rendu=${mondeV}/>`;
    const lgMob = J && M && html`<div class="oc3-lgm"><i class="oc3-lgb" style=${`display:block;height:9px;border-radius:3px;background:${mode === 't' ? grad(P_TEMP, -2, 32) : grad(P_ANO, -4, 4)}`}></i><span class="oc3-lgx">${mode === 't' ? html`<span>0${NB}°C</span><span>température de l’eau</span><span>30${NB}°C</span>` : html`<span>plus froide</span><span>que d’habitude (−4 à +4${NB}°C)</span><span>plus chaude</span>`}</span>
      ${rep && !poles && html`<span style="display:block;margin-top:4px">Sur la carte : ${VL.length ? 'points cerclés, vagues de chaleur (jaune à rouge sombre selon le niveau) · ' : ''}zoomez pour voir les mers et les plages${V ? ' · point jaune : ta ville' : ''}.</span>`}</div>`;
    // ---------- valeur au survol ----------
    // ordinateur : la souris ; téléphone : un toucher bref (sans glisser) ; rien sur la terre, sur les repères, les boutons et la fiche
    const sonde = (cx, cy, el) => { const Vw = VU.current, Gj = M && M.gl && M.gl.jour; if (!Vw || poles || !Gj) { setBul(null); return; }
      const r = el.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, W = iw * Vw.s, Hs = Hc * Vw.s;
      const fy = (y - Vw.y) / Hs; if (fy < 0 || fy >= 1) { setBul(null); return; }
      const fx0 = ((x - Vw.x) / W) % 1, fx = fx0 < 0 ? fx0 + 1 : fx0, lo = BB[0] + fx * (BB[2] - BB[0]), la = BB[3] - fy * (BB[3] - BB[1]);
      const kj = G ? Math.round(H.t) : nj - 1, jourA = G && (enAnim || kj < nj - 1) ? G.jours[kj] : null;   // jour affiché par l'animation (sinon le jour le plus récent)
      const n = ++sonN.current, jour = Gj.date || J.date;
      Promise.all([lit(url(G ? G.terre : M.gl.terre)), lit(url(Gj.temp)), lit(url(Gj.ecart)), jourA && jourA !== jour ? lit(url(G.ecarts)) : null]).then(([TM, TT, TA, AT]) => {
        if (n !== sonN.current) return;
        if (px(TM, Math.floor(fx * TM.w), Math.floor(fy * TM.h)) > 127) { setBul(null); return; }   // terre
        const i = Math.floor(fx * Gj.w), j = Math.floor(fy * Gj.h), ct = px(TT, i, j), ca = px(TA, i, j);
        let t = ct === 255 ? null : Gj.tmin + ct / 250 * (Gj.tmax - Gj.tmin), a = ca === 255 ? null : Gj.amin + ca / 250 * (Gj.amax - Gj.amin), glace = ct === 255 || ca === 255, quand = jour;
        if (AT) { const k = G.jours.indexOf(jourA), tl = Math.floor(k / 3), i5 = Math.floor(fx * G.w), j5 = Math.floor(fy * G.h);
          const c5 = px(AT, (tl % G.cols) * G.w + i5, Math.floor(tl / G.cols) * G.h + j5, k % 3); t = null; a = c5 === 255 ? null : G.min + c5 / 250 * (G.max - G.min); glace = c5 === 255; quand = jourA; }
        const lat = `${Math.abs(la).toFixed(1).replace('.', ',')}°${NB}${la >= 0 ? 'N' : 'S'}`, lon = `${Math.abs(((lo + 540) % 360) - 180).toFixed(1).replace('.', ',')}°${NB}${((lo + 540) % 360) - 180 >= 0 ? 'E' : 'O'}`;
        const L = glace ? [html`<b>Glace de mer</b>`] : mode === 't' && !AT ? [html`<b>${deg(t)}</b>`, ok(a) && html`<span style=${`color:${a >= .25 ? '#FFB8A8' : a <= -.25 ? '#A9C8F5' : '#C8D2E2'}`}>${ec(a)} par rapport à d’habitude</span>`]
          : [html`<b style=${`color:${a >= .25 ? '#FFB8A8' : a <= -.25 ? '#A9C8F5' : '#fff'}`}>${ec(a)}</b> <span style="display:inline">par rapport à d’habitude</span>`, ok(t) && html`<span>eau à ${deg(t)}</span>`];
        setBul({ x, y, w: r.width, h: r.height, L: [...L.filter(Boolean), html`<span>${dC(quand)} · ${lat}, ${lon}</span>`] }); }).catch(() => { if (n === sonN.current) setBul(null); }); };
    const horsCarte = t => t && t.closest && t.closest('button,a,input,select,label,.oc3-pn,.oc3-top,.oc3-sb,.oc3-bas,.oc3-mk');
    const surCarte = {
      onPointerMove: e => { if (e.pointerType !== 'mouse') { if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8) { tap.current = null; setBul(null); } return; }
        if (e.buttons || horsCarte(e.target)) { setBul(null); return; } sonde(e.clientX, e.clientY, e.currentTarget); },
      onPointerLeave: e => { if (e.pointerType === 'mouse') { sonN.current++; setBul(null); } },
      onPointerDown: e => { if (e.pointerType === 'mouse') { setBul(null); return; } tap.current = horsCarte(e.target) ? null : { x: e.clientX, y: e.clientY, t: Date.now() }; },
      onPointerUp: e => { const tp = tap.current; tap.current = null; if (e.pointerType === 'mouse' || !tp || Date.now() - tp.t > 450) return; sonde(e.clientX, e.clientY, e.currentTarget); } };
    const bulle = bul && html`<div class="oc3-bul" role="status" style=${`left:${Math.round(Math.min(bul.x + 14, bul.w - 190))}px;top:${Math.round(bul.y > bul.h - 120 ? bul.y - 78 : bul.y + 16)}px`}>${bul.L}</div>`;
    const hautP = mob ? html`<section class="oc3 oc3-m" style="margin-top:-16px">
        <div class="oc3-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="oc3-gr"></div><div class="oc3-top">${titre}${verdict}</div>
          ${J && html`<div class="oc3-bas" style=${`bottom:${TIROIR + 10}px`}><div class="oc3-sw" role="group" aria-label="Carte et zone">${seg}${zonesSw}</div></div>`}</div>
        <div class="oc3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${lecture && html`<div>${lecture}</div>`}${lgMob}</div></section>`
      : html`<section class="oc3 oc3-d" style="margin-top:-22px">
        <div class="oc3-map" style=${`height:${Hm}px`} ...${surCarte}>${carte}${bulle}<div class="oc3-gr"></div>
          <div class="oc3-top" ref=${topR}>${titre}${verdict}${J && M && seg}</div>
          <aside class=${'oc3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="oceans"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="oceans"/>`}
          ${J && M && html`<div class="oc3-sb"><div class="oc3-lg">${mode === 't' ? legT : legA}${legV}</div>${lecture}</div>`}</div></section>`;
    if (!J || !M) return html`<main class="stp"><div class="st-in">${hautP}<${StComp} q=${comprendre(J)}/></div>${J && J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;

    // ---------- les sections ----------
    const rg = rangTxt(z.rang), rc = recTxt(z, rg), dm = dM(J.date), nV = (/(\d+)\s+en cours/.exec((J.vagues && J.vagues.txt) || '') || [])[1];
    const chiffres = [id === 'poles' ? { l: 'Par rapport à d’habitude', v: z.txt ? `${z.txt}${NB}°C` : ec(z.a), c: coulA(z.a), s: 'Arctique et océan Austral' } : { l: 'Température moyenne', v: deg(z.t, id === 'monde' ? 2 : 1), s: z.sous },
      id !== 'poles' && { l: 'Par rapport à d’habitude', v: ec(z.a, id === 'monde' ? 2 : 1), c: coulA(z.a), s: 'moyenne 1991-2020 du même jour' },
      { l: 'Depuis la veille', v: ok(z.d) ? (Math.abs(z.d) < .005 ? 'stable' : `${sgn(z.d, 2)}${NB}°C`) : '—' },
      rg && { l: `Rang pour un ${dm}`, v: rg.t, c: rg.k <= 3 ? (rg.ch ? ROUGE : BLEU) : null, s: `sur ${rg.n} ans de mesures, depuis 1982` },
      rc && { l: rc.l, v: rc.v, s: rc.s },
      id === 'monde' && { l: 'Vagues de chaleur marines', v: nV ? `${nV} en cours` : VL.length ? `${VL.length} en cours` : 'aucune', s: 'dans le monde' }].filter(Boolean);
    const c = z.courbe, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [], recAn = z.rec && z.rec.an;
    const cmp = comp || [rg && rg.k === 1 && rg.ch ? recAn : recAn, an - 1].filter((y, k, a) => y && ys.includes(y) && a.indexOf(y) === k);
    const r = J.ruban, rb = r && r.ans && r.a ? r.ans.map((y, k) => [y, r.a[k]]).filter(([, v]) => ok(v)) : [];
    const zl = ZORDRE.filter(k => Z[k]).map(k => { const y = Z[k], rr = rangTxt(y.rang);
      return [html`<button type="button" class="oc-lk" onClick=${() => { setZone(k); haut(); }}>${ZCOURT[k]}</button>`, ok(y.t) && k !== 'poles' ? deg(y.t) : '—', y.txt ? html`<b>${y.txt}${NB}°C</b>` : html`<b style=${`color:${coulA(y.a)}`}>${ec(y.a)}</b>`, ok(y.d) ? (Math.abs(y.d) < .005 ? 'stable' : sgn(y.d, 2)) : '—', rr && rr.k <= 10 ? rr.t : rr ? `${ordF(rr.k)} sur ${rr.n}` : '—']; });
    const VLt = VL.slice().sort((a, b) => ((b.jours != null) - (a.jours != null)) || (NIVN[b.niv] || 0) - (NIVN[a.niv] || 0) || (b.aire || 0) - (a.aire || 0)), vv = toutV ? VLt : VLt.slice(0, mob ? 4 : 6);
    const lignesV = vv.map(w => [html`<button type="button" class="oc-lk" onClick=${() => { setSel({ k: 'v', nom: w.nom }); setCadre(c2 => ({ k: 'depart', n: c2.n + 1 })); haut(); }}>${w.nom}</button>${w.ou && html`<span class="oc-mu" style="display:block;font-size:12.5px;font-weight:400">${w.ou}</span>`}`,
      w.niv ? html`<span class="oc-bd" style=${`background:${NIVC[w.niv] || '#ccc'};color:${/Sévère|Extrême/.test(w.niv) ? '#fff' : '#13224A'}`}>${w.niv}</span>` : '—', ok(w.jours) ? `${w.jours}${NB}j` : '—', ec(w.a), w.etat || '—']);
    const MR = (J.mers || []).filter(m => m && ok(m.t));
    const lignesM = MR.map(m => { const rr = rangTxt(m.rang); return [html`<button type="button" class="oc-lk" onClick=${() => { setSel({ k: 'm', id: m.id }); setZone0('monde'); setCadre(c2 => ({ k: 'mer', n: c2.n + 1 })); haut(); }}>${m.nom}</button><span class="oc-mu" style="display:block;font-size:12.5px">${m.sous}</span>`,
      deg(m.t), html`<b style=${`color:${coulA(m.a)}`}>${ec(m.a)}</b>`, ok(m.d) ? (Math.abs(m.d) < .05 ? 'stable' : sgn(m.d)) : '—', rr ? (rr.k <= 10 ? html`<span style=${rr.k <= 3 ? `color:${rr.ch ? ROUGE : BLEU};font-weight:650` : ''}>${rr.t}</span>` : `${ordF(rr.k)} sur ${rr.n}`) : '—']; });
    // plages : celles de la région choisie, ou les plus proches de la ville
    const PL = (J.plages || []).filter(p => p && ok(p.t)).map(p => ({ ...p, km: V ? dist(V.la, V.lo, p.la, p.lo) : null }));
    const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const reg0 = reg != null ? reg : '', s = slug(q);
    let pr = PL.filter(p => (!reg0 || p.reg === reg0) && (!s || slug(p.nom + ' ' + (p.ou || '')).includes(s)));
    if (V && !reg0 && !s) pr = pr.slice().sort((a, b) => a.km - b.km).slice(0, 10);
    const lignesP = pr.map(p => [html`<button type="button" class="oc-lk" onClick=${() => { setSel({ k: 'p', nom: p.nom }); setZone0('monde'); setCadre(c2 => ({ k: 'depart', n: c2.n + 1 })); haut(); }}>${p.nom}</button><span class="oc-mu" style="display:block;font-size:12.5px">${p.ou}${V && ok(p.km) ? ` · à ${Math.round(p.km / 10) * 10}${NB}km de ${V.nom}` : ''}</span>`, deg(p.t), html`<b style=${`color:${coulA(p.a)}`}>${ec(p.a)}</b>`, p.mot || '—']);
    return html`<main class="stp"><div class="st-in">${hautP}
      <${StBloc} titre=${`${id === 'monde' ? 'Les océans' : z.nom} : les chiffres du jour`} sous=${`Données NOAA OISST du ${dL(J.date)} · température de la mer en surface`}><${StChiffres} items=${chiffres}/></${StBloc}>
      ${c && c.clim && c.y && html`<section class="st-bloc st-an"><${SvAnnee} titre="L’année jour par jour" c=${c} an=${an} fmt=${(v, ax) => ax ? fr(+(+v).toFixed(1)) + '°' : f2(v) + NB + '°C'} unite="Température de l’eau" mob=${mob} comp=${cmp} setComp=${setComp} noms=${recAn ? { [recAn]: `record du ${dC(J.date)}` } : {}}
        sous=${`Température moyenne de la mer en surface, ${id === 'monde' ? 'tous les océans (60° S - 60° N)' : z.nom.replace(/^./, x => x.toLowerCase())}, une ligne par année depuis ${ys[0] || 1982} · en pointillés, la moyenne 1991-2020`}/></section>`}
      <div class="st-2">${rb.length > 4 && html`<${StBloc} titre=${`Chaque année depuis ${rb[0][0]}`} sous=${`Écart moyen de l’année à 1991-2020, tous les océans (${an} : jusqu’au ${dm})`}><${StBarres} data=${rb} mob=${mob} lo=${Math.min(-.5, ...rb.map(x => x[1]))} hi=${Math.max(.7, ...rb.map(x => x[1]))} pas=${.4} fmt=${(v, ax) => (v > 0 ? '+' : v < 0 ? '−' : '') + fr(Math.abs(v).toFixed(ax ? 1 : 2)) + (ax ? '°' : NB + '°C')} coul=${(a, v) => a === an ? E.SV_26 || '#E0700F' : pal(P_ANO, v * 2.6)}/></${StBloc}>`}
        <${StBloc} titre="Par zone" sous=${`Température moyenne de la mer en surface le ${dm}`}><${StTab} tetes=${['Zone', 'Eau', 'Écart', 'Depuis la veille (°C)', `Rang pour un ${dm}`]} al=${['l', 'r', 'r', 'r', 'r']} lignes=${zl}/></${StBloc}></div>
      ${VL.length > 0 ? html`<${StBloc} titre="Vagues de chaleur marines" sous=${`${J.vagues.txt || ''} Touchez une vague pour la voir sur la carte.`} droite=${VLt.length > vv.length || toutV ? html`<button type="button" class="oc-bt" onClick=${() => setToutV(!toutV)}>${toutV ? 'Voir moins' : `Voir les ${VLt.length}`}</button>` : null}>
          <${StTab} tetes=${['Vague', 'Niveau', 'Durée', 'Au plus chaud', 'Depuis la veille']} al=${['l', 'l', 'r', 'r', 'r']} lignes=${lignesV}/></${StBloc}>`
        : html`<${StBloc} titre="Vagues de chaleur marines" sous="Quand la mer reste nettement plus chaude que d’habitude pendant au moins cinq jours."><p class="oc-mu" style="margin:0">${J.vagues && J.vagues.txt ? J.vagues.txt.replace(/^Quand[^.]*\.\s*/, '') : 'Données des vagues de chaleur indisponibles au dernier calcul.'}</p></${StBloc}>`}
      ${MR.length > 0 ? html`<${StBloc} titre="Les mers de la francophonie" sous=${`Du golfe du Saint-Laurent au golfe de Guinée, des Antilles à La Réunion et à Tahiti · moyenne de chaque mer le ${dm} · touchez une mer pour la voir sur la carte`}>
          <${StTab} tetes=${['Mer', 'Eau', 'Écart', 'Depuis la veille (°C)', `Rang pour un ${dm}`]} al=${['l', 'r', 'r', 'r', 'r']} lignes=${lignesM}/></${StBloc}>`
        : html`<${StBloc} titre="Les mers de la francophonie"><div class="oc-na">Détail par mer : données indisponibles au dernier calcul.</div></${StBloc}>`}
      ${PL.length > 0 && html`<${StBloc} titre="L’eau sur les plages et dans les ports" sous=${V && !reg0 && !s ? `Les plus proches de ${V.nom} · au large, le ${dm}` : `Au large de la plage ou du port, le ${dm} · ${PL.length} lieux de la francophonie`} droite=${html`<label class="oc-find"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" placeholder="Ta plage ou ton port" aria-label="Chercher une plage ou un port" value=${q} onInput=${e => setQ(e.target.value)}/></label>`}>
          <div class="oc-reg" role="group" aria-label="Région du monde">${REGS.map(([k, t]) => html`<button type="button" aria-pressed=${reg0 === k} onClick=${() => setReg(k)}>${k === '' && V ? 'Près de chez toi' : t}</button>`)}</div>
          ${pr.length ? html`<${StTab} tetes=${['Plage ou port', 'Eau', 'Écart', 'Ressenti']} al=${['l', 'r', 'r', 'r']} lignes=${lignesP}/>` : html`<p class="oc-mu">Aucune plage ni aucun port de ce nom dans notre liste pour l’instant.</p>`}</${StBloc}>`}
      <${StComp} q=${comprendre(J)}/>
      </div>${J.sources && html`<footer class="oc-src">${J.sources} Crédit : NOAA OISST v2.1 (domaine public).</footer>`}</main>`;
  };
};
