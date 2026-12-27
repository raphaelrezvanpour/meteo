// page de suivi « Banquise » (#banquise) : glace de mer de l'Arctique et de l'Antarctique, données de la branche banquise (d/banquise/jour.json et ses cartes)
// Disposition B (comme la page Cyclones) : grande carte plein cadre sous l'en-tête, titre et réponse posés dessus, fiche à droite (tiroir à moitié ouvert sur mobile),
// puis la saison en chiffres, la comparaison aux normales, mer par mer, le maximum et le minimum de chaque année, Comprendre et les sources.
// Aucun chiffre n'est calculé ici sans venir du calcul (outils/banquise.py) : si un champ manque, la page dit « indisponible ».
(window.EMB_PAGES = window.EMB_PAGES || {}).banquise = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StChiffres, StBloc, StTab, StComp, SvAnnee, StBarres, SvLecture, SvPlein, stJourAns, bqDate, EMP } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const M2 = (v, k = 2) => ok(v) ? fr((+v).toFixed(k)) : '—';
  const Mk = (v, k = 2) => ok(v) ? `${M2(v, k)}${NB}M${NB}km²` : '—';   // 10,63 M km²
  const sg = v => v > 0 ? '+' : v < 0 ? '−' : '';
  const ent = n => Math.round(Math.abs(n)).toLocaleString('fr-FR').replace(/\s/g, NB);
  const km = n => !ok(n) ? '—' : Math.abs(n) >= 1e6 ? Mk(Math.abs(n) / 1e6) : `${ent(Math.round(Math.abs(n) / 100) * 100)}${NB}km²`;   // 116 600 km²
  const kmM = v => !ok(v) ? '—' : Math.abs(v) >= 1 ? Mk(Math.abs(v)) : `${ent(Math.round(Math.abs(v) * 1e6 / 1000) * 1000)}${NB}km²`;   // écart en M km² → km²
  const pc = v => ok(v) ? `${sg(Math.round(v))}${Math.abs(Math.round(v))}${NB}%` : '';
  const rangT = (r, n, fem = true) => r === 1 ? (fem ? '1re' : '1er') : `${r}e`;
  const dL = iso => { if (!iso) return ''; const [a, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${a}`; };
  const dC = iso => { if (!iso) return ''; const [, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOISC[m - 1]}`; };
  // source en retard (d'habitude la carte du jour J sort le lendemain vers midi) : on le dit dès que la dernière mesure a plus de 3 jours (27/12, Raph : page restée au 24 décembre)
  const retardB = iso => { const j = iso ? (Date.now() - Date.parse(iso + 'T00:00:00Z')) / 864e5 : 0; return j >= 3 ? 'Dernière mesure publiée : la source (NSIDC) n’a rien publié depuis.' : ''; };
  const jourSem = iso => paris(Date.parse(iso + 'T12:00:00Z')).j;
  const ROUGE = '#C4322B', BLEU = '#2563C9', ORANGE = '#E0700F';
  // couleur d'une mer selon son écart à la moyenne 1981-2010 (en %) : rouge = moins de glace, bleu = plus
  const coulPct = p => !ok(p) ? '#9AA3B5' : p <= -50 ? '#8E1B2E' : p <= -25 ? '#C4322B' : p <= -10 ? '#EE8A5B' : p < 10 ? '#D5DAE3' : p < 25 ? '#86B6EA' : '#2E6FD0';
  const POLE = { N: { nom: 'Arctique', le: 'l’Arctique', Le: 'L’Arctique', autour: 'autour du pôle Nord' }, S: { nom: 'Antarctique', le: 'l’Antarctique', Le: 'L’Antarctique', autour: 'autour de l’Antarctique' } };

  const WBB_D = 135, WBB_M = 134;   // largeur du bouton « Bord habituel » des outils (ordinateur, téléphone), mesurée : réservée aux étiquettes
  const CSS = `.bq3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#091730;color:#fff}
.bq3-map{position:relative;overflow:hidden;background:radial-gradient(ellipse at 45% 55%,#10264A 0%,#0A1A35 55%,#081328 100%)}
.bq3-img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none;-webkit-mask-image:radial-gradient(circle at 50% 50%,#000 58%,transparent 71%);mask-image:radial-gradient(circle at 50% 50%,#000 58%,transparent 71%)}
.bq3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.78) 36%,rgba(8,16,33,.34) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.bq3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.bq3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.bq3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.bq3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.bq3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.bq3-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#58C4A4}.bq3-p1 i{background:#F6A54C}.bq3-p2 i{background:#E5483A}
.bq3-sw{display:flex;gap:8px;flex-wrap:wrap}.bq3-sw button{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 15px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.bq3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:13px;font-variant-numeric:tabular-nums}.bq3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.bq3-sw button[aria-pressed=true] em{color:#5B6680}
.bq3-d .bq3-top{position:absolute;z-index:3;left:max(24px,calc((100vw - 1240px)/2));top:22px;width:min(500px,calc(100vw - 520px));display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.bq3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:380px;max-height:calc(100% - 76px);z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.bq3-sb{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;align-items:center;gap:6px 22px;padding:0 0 0 max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px;min-height:44px}
.bq3-lg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;padding:8px 0;flex:1 1 auto;min-width:0}.bq3-lg span{display:inline-flex;align-items:center;gap:7px}.bq3-lg .bq3-cr{color:#8E9AB0}
.bq3-g1{display:block;width:40px;height:8px;border-radius:2px;background:linear-gradient(90deg,#2F5F93,#86B5DE,#CFE3F4,#fff)}.bq3-g2{display:block;width:30px;height:3px;border-radius:2px;background:#F5B841}.bq3-g3{display:inline-flex;gap:2px}.bq3-g3 i{display:block;width:8px;height:8px;border-radius:50%}
.bq3-sb .sv-lec{margin-left:auto;background:transparent;padding:6px max(16px,calc((100vw - 1240px)/2)) 6px 10px;width:calc(394px + max(16px,calc((100vw - 1240px)/2)));flex:none;border-radius:0;box-sizing:border-box}
.bq3-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;width:22px;height:22px;display:flex;align-items:center;justify-content:center;z-index:2}.bq3-mk i{display:block;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 3px rgba(9,23,48,.55)}.bq3-mk[aria-pressed=true] i{width:16px;height:16px;box-shadow:0 0 0 5px rgba(255,255,255,.35)}
.bq3-lab{position:absolute;white-space:nowrap;pointer-events:none;font:600 12.5px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 8px rgba(9,23,48,.9);z-index:2}.bq3-lab em{font-style:normal;font-weight:700}.bq3-lab.bq3-t{font-weight:500;font-size:11.5px;color:#AEBBD0;letter-spacing:.02em}.bq3-lab.bq3-on{background:rgba(14,26,51,.88);border-radius:7px;padding:2px 7px;text-shadow:none}
.bq3-svg{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}.bq3-alt{position:absolute;width:1px;height:1px;overflow:hidden}
.bq3-bb{display:inline-flex;align-items:center;gap:7px;border:0;background:none;color:inherit;font:inherit;padding:2px 0;cursor:pointer}.bq3-bb[aria-pressed=false]{color:#8E9AB0}.bq3-bb[aria-pressed=false] .bq3-g2{opacity:.35}
.bq3-sw2{display:inline-block;width:26px;height:15px;border-radius:999px;background:#3A4A66;position:relative;flex:none}.bq3-sw2 i{position:absolute;left:2px;top:2px;width:11px;height:11px;border-radius:50%;background:#fff;transition:left .15s}.bq3-bb[aria-pressed=true] .bq3-sw2{background:#F5B841}.bq3-bb[aria-pressed=true] .bq3-sw2 i{left:13px}
.bq3-bbm{display:flex;margin-top:6px;color:#13224A;font-weight:600}.bq3-bbm[aria-pressed=false]{color:#5B6680}.bq3-bbm .bq3-sw2{background:#C9CFDA}
.bq3-vide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#AEBBD0;font-size:14px;text-align:center;padding:0 30px}
.bq3-m .bq3-top{position:absolute;z-index:3;left:14px;right:14px;top:10px;display:flex;flex-direction:column;gap:3px;align-items:flex-start}.bq3-m .bq3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.bq3-m .bq3-ti h1{font-size:22px;line-height:1.15}.bq3-m .bq3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.bq3-m .bq3-gr{height:120px}
.bq3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.bq3-bas::-webkit-scrollbar{display:none}.bq3-m .bq3-sw{flex-wrap:nowrap}.bq3-m .bq3-sw button{flex:none;height:36px;padding:0 13px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}.bq3-m .bq3-sw em{font-size:12px}
.bq3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.bq3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.bq3-sc{display:inline-flex;margin-top:8px;border:1px solid rgba(255,255,255,.3);border-radius:999px;overflow:hidden;background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.bq3-sc button{border:0;background:transparent;color:#DCE6F5;height:34px;padding:0 14px;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.bq3-sc button[aria-pressed=true]{background:#fff;color:#0C1C3A}.bq3-sc button:focus-visible{outline:2px solid #F5B841;outline-offset:-2px}
.bq3-m .bq3-top .bq3-sc{margin-top:6px}.bq3-m .bq3-sc button{height:32px;padding:0 13px}
.bq3-ep{display:inline-flex;align-items:center;gap:8px}.bq3-epb{display:inline-flex;border-radius:3px;overflow:hidden}.bq3-epb i{display:block;width:22px;height:10px}.bq3-epl{display:inline-flex;gap:0;font-size:11px;color:#C9D3E6}.bq3-epl span{width:22px;text-align:left;transform:translateX(-4px)}
.bq-epc{display:block;width:100%;height:auto;margin-top:6px}.bq-epc text{font:11.5px Geist,system-ui,sans-serif;fill:#5B6680}.bq-epk{display:flex;flex-wrap:wrap;gap:4px 14px;margin:8px 0 0;font-size:12.5px;color:#5B6680}.bq-epk span{display:inline-flex;align-items:center;gap:6px}.bq-epk i{display:inline-block;width:16px;height:3px;border-radius:2px}
.bq3-lgep{display:flex;flex-wrap:wrap;gap:4px 12px;padding:10px 16px 0;font-size:12px;color:#5B6680}.bq3-lgep .bq3-epl{color:#5B6680}
.bq3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.45}.bq3-ti2 .sv-lec{margin:8px 12px 0;border-radius:10px}
/* carte qu'on déplace et qu'on zoome (Geste, même code que Cyclones) */
.bq3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.bq3-ge:active{cursor:grabbing}.bq3-ge img{-webkit-user-drag:none}
.bq3-top{pointer-events:none}.bq3-top>*{pointer-events:auto}
.bq3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.bq3-ob,.bq3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.bq3-ob{width:36px;padding:0}.bq3-ob.bq3-off{background:#fff;color:#13224A;border-color:#fff}.bq3-ob.bq3-off:hover{background:#E8EEF7}.bq3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.bq3-ob:hover,.bq3-ens:hover{background:rgba(25,40,70,.92)}
.bq3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.bq3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
/* téléphone : la réponse sur une ligne (une alerte sur les données peut en prendre plusieurs) */
.bq3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.bq3-un.bq3-unl{white-space:normal}.bq3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.bq3-un i.bq3-p1{background:#F6A54C}.bq3-un i.bq3-p2{background:#E5483A}
.bq-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.bq-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.bq-big{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.bq-big b{font:700 36px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A;font-variant-numeric:tabular-nums}.bq-big span{font-size:13px;color:#5B6680}
.bq-ph{margin:0;font-size:14px;line-height:1.45;color:#13224A}
.bq-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.bq-dl div{min-width:0}.bq-dl dt{font-size:12px;color:#5B6680}.bq-dl dd{margin:1px 0 0;font-size:16px;font-weight:650;color:#13224A;line-height:1.3;font-variant-numeric:tabular-nums}.bq-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.bq-bd{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:700;align-self:flex-start}.bq-bd i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}.bq-b2{background:#FDE3E0;color:#A5180B}.bq-b1{background:#FFF0DB;color:#8A4B00}.bq-b0{background:#E8EEF7;color:#2D4A7A}.bq-bb{background:#E3EEFC;color:#1B4FA8}
.bq-ex{border-top:1px solid #E6E2DA;padding-top:10px;display:flex;flex-direction:column;gap:7px}.bq-exl{display:flex;justify-content:space-between;gap:10px;font-size:13.5px;line-height:1.35}.bq-exl span:first-child{color:#5B6680}.bq-exl b{font-weight:650;text-align:right}.bq-exl small{display:block;font-weight:400;font-size:12px;color:#5B6680;text-align:right}
.bq-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.bq-src a{color:#13224A}.bq-ret{align-self:flex-start;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.bq-mini{width:100%}.bq-mini svg{display:block;overflow:visible;touch-action:pan-y}.bq-mil{display:flex;flex-wrap:wrap;gap:3px 12px;font-size:11.5px;color:#5B6680;margin-top:2px}.bq-mil span{display:inline-flex;align-items:center;gap:5px}.bq-mil i{display:block;width:14px;height:0;border-top:2.5px solid}
.bq-na{background:#FFF6E8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.45;color:#5C3A00}
.bq-poles{width:100%;border-collapse:collapse;font-size:14px;margin-top:14px;font-variant-numeric:tabular-nums}.bq-poles th{font-size:12px;font-weight:500;color:#5B6680;text-align:right;padding:6px 8px;border-bottom:1px solid #E6E2DA}.bq-poles th:first-child,.bq-poles td:first-child{text-align:left;padding-left:0}.bq-poles td{text-align:right;padding:9px 8px;border-bottom:1px solid #EEEAE3}.bq-poles tr:last-child td{border-bottom:0;font-weight:650}
.bq-ec{display:inline-flex;align-items:center;gap:8px;justify-content:flex-end}.bq-ec i{display:block;height:8px;border-radius:2px}.bq-ecw{display:inline-block;width:70px;position:relative;height:8px;background:#F1EEE8;border-radius:2px}.bq-ecw i{position:absolute;top:0}.bq-ecw::after{content:"";position:absolute;left:50%;top:-2px;bottom:-2px;border-left:1px solid #9AA1B0}
.bq-tg{display:inline-flex;border:1px solid #DCD6CA;border-radius:999px;overflow:hidden}.bq-tg button{border:0;background:#fff;padding:6px 13px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.bq-tg button[aria-pressed=true]{background:#13224A;color:#fff}
.bq-mu{color:#5B6680}.bq-cred{margin:10px 0 0;font-size:12px;color:#5B6680}
@media (max-width:899px){.bq-fi{padding:12px 16px 18px}.bq-big b{font-size:32px}.bq-poles{font-size:13px}.bq-poles th,.bq-poles td{padding-left:4px;padding-right:4px}.bq-ecw{width:44px}}`;
  const css = () => { if (!document.getElementById('css-banquise')) { const s = document.createElement('style'); s.id = 'css-banquise'; s.textContent = CSS; document.head.appendChild(s); } };
  const useW = () => { const r = useRef(null), w = E.useW(r); return [r, w]; };

  // petite courbe (fiche) : séries [{v, pas, d0, c, w, dash, lab}] sur les jours x0..x1 (0..364), lecture au doigt
  function Mini({ series, x0, x1, H = 118, fmt, lab, jour0 = 0 }) {
    const [r, W] = useW(), [hx, lec] = E.useLecture();
    const pts = series.map(s => ({ ...s, p: (s.v || []).map((v, i) => [(s.d0 || 0) + i * (s.pas || 1), v]).filter(([d, v]) => d >= x0 && d <= x1 && ok(v)) })).filter(s => s.p.length > 1);
    if (!pts.length) return null;
    const all = pts.flatMap(s => s.p.map(q => q[1])), lo0 = Math.min(...all), hi0 = Math.max(...all), m = (hi0 - lo0) * .12 || .1, lo = lo0 - m, hi = hi0 + m;
    const L = 2, R = 40, T = 8, B = 18, Wd = W || 300, X = d => L + (d - x0) / Math.max(1, x1 - x0) * (Wd - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const path = p => p.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const gr = E.ticks(3, lo, hi).filter(v => v > lo && v < hi);
    const hv = hx == null ? null : Math.round(Math.max(x0, Math.min(x1, x0 + (hx - L) / (Wd - L - R) * (x1 - x0))));
    const val = (s, d) => { const k = s.p.reduce((b, q) => Math.abs(q[0] - d) < Math.abs(b[0] - d) ? q : b, s.p[0]); return Math.abs(k[0] - d) <= (s.pas || 1) ? k[1] : null; };
    const mt = []; for (let d = x0; d <= x1; d++) { const jj = (d + jour0) % 365, m_ = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334].indexOf(jj); if (m_ >= 0) mt.push([d, m_]); }
    const mts = mt.length > 6 ? mt.filter((_, i) => i % 2 === 0) : mt;
    return html`<div class="bq-mini" ref=${r}>${W > 0 && html`<svg width=${Wd} height=${H} viewBox=${`0 0 ${Wd} ${H}`} role="img" aria-label=${lab} ...${lec}>
      ${gr.map(v => html`<line x1=${L} x2=${Wd - R} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${Wd - R + 5} y=${Y(v) + 4} font-size="10.5" fill="#8A93A6">${fmt(v, true)}</text>`)}
      ${mts.map(([d, m_]) => html`<line x1=${X(d)} x2=${X(d)} y1=${H - B} y2=${H - B + 4} stroke="#C9C3B8"/><text x=${X(d) + 3} y=${H - 5} font-size="10.5" fill="#8A93A6">${MOISC[m_]}</text>`)}
      ${pts.map(s => html`<path d=${path(s.p)} fill="none" stroke=${s.c} stroke-width=${s.w || 1.5} stroke-dasharray=${s.dash || ''} stroke-linecap="round" stroke-linejoin="round"/>`)}
      ${(() => { const s = pts[pts.length - 1], q = s.p[s.p.length - 1]; return html`<circle cx=${X(q[0])} cy=${Y(q[1])} r="4" fill=${s.c} stroke="#fff" stroke-width="1.5"/>`; })()}
      ${hv != null && html`<${E.Bulle} x=${X(hv)} W=${Wd} T=${T} H=${H - B} titre=${E.svJour((hv + jour0) % 365)} lignes=${pts.map(s => [s.lab, s.c, val(s, hv)]).filter(l => ok(l[2])).map(l => [l[0], l[1], fmt(l[2])])}/>`}
    </svg>`}<div class="bq-mil">${pts.map(s => html`<span><i style=${`border-color:${s.c};${s.dash ? 'border-top-style:dashed' : ''}`}></i>${s.lab}</span>`)}</div></div>`;
  }

  // fiche d'un pôle
  function FichePole({ id, P, J, an, etat }) {
    const c = P.courbe, j = c && c.y ? c.y.length - 1 : -1, rg = P.rang || [], ex = P.extremes || {}, o = P.osisaf, Np = POLE[id], dm = dC(P.date);
    const recBattu = rg[0] === 1 && P.record && ok(P.record.v);
    const badge = rg[0] === 1 ? ['bq-b2', `Record : jamais si peu de glace un ${dm}`] : rg[0] && rg[0] <= 3 ? ['bq-b1', `${rangT(rg[0], rg[1])} plus faible étendue pour un ${dm}`] : rg[0] && rg[1] && rg[0] >= rg[1] - 2 ? ['bq-bb', `Parmi les plus étendues pour un ${dm}`] : rg[0] && rg[0] <= rg[1] / 3 ? ['bq-b0', `Plus faible que la plupart des années pour un ${dm}`] : null;
    const x0 = Math.max(0, j - 75), sr = c && j > 0 ? [{ v: c.rec, lab: 'record bas du jour', c: ROUGE, w: 1.4, dash: '1.5 3.5' }, { v: c.clim, lab: 'moyenne 1981-2010', c: '#13224A', w: 1.4, dash: '4 3' }, { v: c.y, lab: String(an), c: ORANGE, w: 2.6 }] : [];
    const Ext = ({ k, t }) => { const e = ex[k] && ex[k].dernier; if (!e) return html`<div class="bq-exl"><span>${t}</span><b>indisponible</b></div>`;
      return html`<div class="bq-exl"><span>${t}${e.prov ? ' (provisoire)' : ''}<br/><span style="font-size:12px">${dL(e.date)}</span></span><b>${Mk(e.v)}<small>${e.rang ? `${rangT(e.rang[0], e.rang[1], false)} plus ${k === 'max' ? 'faible maximum' : 'faible minimum'} sur ${e.rang[1]} ans` : ''}</small></b></div>`; };
    return html`<div class="bq-fi">
      <p class="bq-lab">${Np.nom} · ${jourSem(P.date)} ${dL(P.date)}</p>
      ${retardB(P.date) && html`<p class="bq-src" style="color:#8A4B00">${retardB(P.date)}</p>`}
      <div class="bq-big"><b>${Mk(P.v)}</b><span>de glace de mer</span></div>
      ${badge && html`<span class=${'bq-bd ' + badge[0]}><i></i>${badge[1]}</span>`}
      ${P.phrase && html`<p class="bq-ph">${EMP(P.phrase)}</p>`}
      <dl class="bq-dl">
        <div><dt>En un jour</dt><dd style=${ok(P.d) ? `color:${P.d >= 0 ? BLEU : ROUGE}` : ''}>${ok(P.d) ? `${sg(P.d)}${km(P.d)}` : '—'}<small>${ok(P.d) ? (P.d >= 0 ? 'la glace grandit' : 'la glace recule') : ''}</small></dd></div>
        <div><dt>Écart à la moyenne 1981-2010</dt><dd style=${ok(P.a) ? `color:${P.a < 0 ? ROUGE : BLEU}` : ''}>${ok(P.a) ? `${sg(P.a)}${kmM(P.a)}` : '—'}<small>${pc(P.pct)}${ok(P.normale) ? ` · moyenne ${M2(P.normale)}` : ''}</small></dd></div>
        <div><dt>Record bas pour la date</dt><dd>${P.record && ok(P.record.v) ? (recBattu ? html`battu<small>ancien : ${M2(P.record.v)} en ${P.record.an}</small>` : html`${M2(P.record.v)}${NB}M<small>en ${P.record.an} (${sg(P.v - P.record.v)}${kmM(P.v - P.record.v)} cette année)</small>`) : '—'}</dd></div>
        <div><dt>Rang pour un ${dm}</dt><dd>${rg[0] ? html`${rangT(rg[0], rg[1])} plus faible<small>sur ${rg[1]} ans de mesures</small>` : '—'}</dd></div>
      </dl>
      ${sr.length > 0 && html`<div><p class="bq-lab" style="margin-bottom:4px">Les ${j - x0} derniers jours</p><${Mini} series=${sr} x0=${x0} x1=${j} fmt=${(v, ax) => ax ? M2(v, 1) : Mk(v)} lab=${`Étendue de la glace ${Np.autour} ces ${j - x0} derniers jours, comparée à la moyenne 1981-2010 et au record bas`}/></div>`}
      <div class="bq-ex"><${Ext} k="max" t="Dernier maximum"/><${Ext} k="min" t="Dernier minimum"/></div>
      <div class="bq-ex">${o && ok(o.v) ? html`<div class="bq-exl"><span>Second avis : OSI SAF (EUMETSAT)<br/><span style="font-size:12px">valeur du ${dL(o.date)}${o.rapide ? ', provisoire' : ''}</span></span><b>${Mk(o.v)}<small>NSIDC le même jour : ${M2(o.nsidc)}</small></b></div>`
        : html`<div class="bq-exl"><span>Second avis : OSI SAF (EUMETSAT)</span><b style="font-weight:500;color:#8A4B00">données indisponibles</b></div>`}</div>
      <p class="bq-src">Étendue moyenne sur 5 jours, données du ${dL(P.date)}${P.carte_date && P.carte_date !== P.date ? ` (carte du ${dL(P.carte_date)})` : ''}. Crédit : Sea Ice Index, National Snow and Ice Data Center (NSIDC).${etat && etat.regions && etat.regions[id] && etat.regions[id] !== 'ok' ? ' Détail par mer : données indisponibles.' : ''}</p>
    </div>`;
  }
  // fiche d'une mer
  function FicheMer({ m, P, an, retour }) {
    const c = m.courbe || {}, rg = m.rang, ny = c.y ? (c.y.length - 1) * (c.pas || 2) : 0;
    const sr = [{ v: c.an1, pas: c.pas || 2, lab: String(an - 1), c: '#7B3FA0', w: 1.3 }, { v: c.clim, pas: c.pas || 2, lab: 'moyenne 1981-2010', c: '#13224A', w: 1.4, dash: '4 3' }, { v: c.y, pas: c.pas || 2, lab: String(an), c: ORANGE, w: 2.6 }];
    return html`<div class="bq-fi">
      <button type="button" class="bq-ret" onClick=${retour}>← ${POLE[P.id].nom} entier</button>
      <p class="bq-lab">Mer · ${dL(P.date)}</p>
      <div class="bq-big"><b style="font-size:28px">${m.nom}</b></div>
      <div class="bq-big"><b>${kmM(m.v)}</b><span>de glace</span></div>
      <dl class="bq-dl">
        <div><dt>Moyenne 1981-2010 à cette date</dt><dd>${kmM(m.n)}</dd></div>
        <div><dt>Écart</dt><dd style=${ok(m.a) ? `color:${m.a < 0 ? ROUGE : BLEU}` : ''}>${ok(m.a) ? `${sg(m.a)}${kmM(m.a)}` : '—'}<small>${ok(m.pct) ? pc(m.pct) : 'peu de glace d’habitude à cette date'}</small></dd></div>
        <div><dt>En un jour</dt><dd>${ok(m.d) ? `${sg(m.d)}${km(m.d)}` : '—'}</dd></div>
        <div><dt>Rang pour la date</dt><dd>${rg ? html`${rangT(rg[0], rg[1])} plus faible<small>sur ${rg[1]} ans${m.rec && rg[0] > 1 ? ` · record ${m.rec.an}` : ''}</small>` : m.plein ? html`—<small>mer entièrement gelée, comme presque chaque année à cette date</small>` : '—'}</dd></div>
      </dl>
      ${c.y && html`<div><p class="bq-lab" style="margin-bottom:4px">L’année ${an}</p><${Mini} series=${sr} x0=${0} x1=${364} fmt=${(v, ax) => ax ? (v >= .1 ? M2(v, 1) + ' M' : v <= 0 ? '0' : ent(v * 1e3) + ' 000') : kmM(v)} lab=${`Étendue de la glace en ${m.nom} en ${an}, comparée à ${an - 1} et à la moyenne 1981-2010`}/></div>`}
      <p class="bq-src">Étendue de la région « ${m.nom} » du NSIDC (moyenne sur 5 jours). Crédit : Sea Ice Index, National Snow and Ice Data Center.</p>
    </div>`;
  }

  // étiquettes sans chevauchement : obstacles {b: [x0, y0, x1, y1]} posés d'abord, puis étiquettes de la plus prioritaire à la moins :
  // {t : texte, tc : texte court (facultatif), f : taille, c : places possibles [[x, ancre, décalage vertical de la ligne de base], …] autour du point (y)} ;
  // chaque place est essayée avec le texte entier, puis avec le texte court ; si rien ne tient, l'étiquette n'est pas posée (le point reste, et le zoom la fait apparaître)
  const place = (L, W, haut, bas) => { const pris = L.filter(l => l.b).map(l => l.b), out = [];
    L.filter(l => !l.b).sort((a, b) => b.p - a.p).forEach(l => {
      for (const t of [l.t, l.tc].filter((x, k, a) => x && a.indexOf(x) === k)) { const w = String(t).length * l.f * .58; let ici = null;
        for (const [x, an, dy] of l.c) { const y = l.y + dy, x0 = an === 'start' ? x : an === 'end' ? x - w : x - w / 2, b = [x0 - 2, y - l.f * .9, x0 + w + 2, y + l.f * .35];
          if (b[0] < 2 || b[2] > W - 2 || b[1] < haut || b[3] > bas) continue;
          if (!pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) { ici = { ...l, x, ancre: an, y, court: t !== l.t }; pris.push(b); break; } }
        if (ici) { out.push(ici); return; } } });
    return out; };
  // nom court d'une mer, quand le nom entier ne tient pas : « Béring », « Hudson », « Bellingshausen-Amundsen », « Océan Indien », « Pacifique ouest »
  const court = n => String(n).replace(/^(Mers? (de la |de |des |du |d’)|Baie (de |d’)|Golfe (du |de la |de ))/, '').replace(/ et d’/, '-').replace(/ austral$/, '');
  // sujet de la carte : cases (fraction de l'image, [x0, y0, x1, y1]) où il y a eu de la glace un des 30 jours ou par où passe le bord habituel (P.sujet, calculé par outils/banquise.py) ;
  // données plus anciennes sans P.sujet : le disque central de l'image (rayon 0,40) ; boîte : celle des cases, et celle des points des mers (pour le déplacement)
  const SUJ = new WeakMap();
  const sujet = P => { if (SUJ.has(P)) return SUJ.get(P); let c = [];
    if (P.sujet && P.sujet.c && P.sujet.c.length) { const n = P.sujet.n; c = P.sujet.c.map(i => [i % n / n, Math.floor(i / n) / n, (i % n + 1) / n, (Math.floor(i / n) + 1) / n]).filter(q => Math.hypot((q[0] + q[2]) / 2 - .5, (q[1] + q[3]) / 2 - .5) < .47); }   // hors du disque visible : estompé, ne compte pas
    else { const n = 24; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.hypot((j + .5) / n - .5, (i + .5) / n - .5) < .4) c.push([j / n, i / n, (j + 1) / n, (i + 1) / n]); }
    const bx = [Math.min(...c.map(q => q[0])), Math.min(...c.map(q => q[1])), Math.max(...c.map(q => q[2])), Math.max(...c.map(q => q[3]))];
    const m = (P.mers || []).filter(q => ok(q.x) && ok(q.y)).map(q => [q.x / 100, q.y / 100]);
    const bm = m.length ? [Math.min(bx[0], ...m.map(q => q[0])), Math.min(bx[1], ...m.map(q => q[1])), Math.max(bx[2], ...m.map(q => q[0])), Math.max(bx[3], ...m.map(q => q[1]))] : bx;
    const o = { c, bx, bm }; SUJ.set(P, o); return o; };
  // cadrage de départ (zoom 1) : la plus grande carte où TOUT le sujet (toute la glace des 30 jours et le bord habituel) tient dans la zone libre [x0, y0, x1, y1]
  // (sous le titre, à gauche de la fiche, au-dessus de la légende) sans passer sous les rectangles occupés (titre, phrase, boutons, outils), avec une marge ;
  // renvoie { l, t, S } : l'image carrée, de côté S, posée en (l, t) ; mémorisé (le calcul essaie beaucoup de places)
  const CAD = new Map();
  const cadre = (P, zone, occ) => { const k = P.id + (P.sujet ? P.sujet.c.length : 0) + JSON.stringify([zone, occ]); if (CAD.has(k)) return CAD.get(k);
    const { c, bx } = sujet(P), [x0, y0, x1, y1] = zone, mg = 14, R = occ.map(q => [q[0] - mg, q[1] - mg, q[2] + mg, q[3] + mg]);
    let res = null;
    for (let S = Math.min((x1 - x0 - 2 * mg) / (bx[2] - bx[0]), (y1 - y0 - 2 * mg) / (bx[3] - bx[1])); S > 120 && !res; S *= .97) {
      const lmin = x0 + mg - bx[0] * S, lmax = x1 - mg - bx[2] * S, tmin = y0 + mg - bx[1] * S, tmax = y1 - mg - bx[3] * S;
      if (lmin > lmax + .5 || tmin > tmax + .5) continue;
      const lp = E.cl((x0 + x1) / 2 - S * (bx[0] + bx[2]) / 2, lmin, lmax), tp = E.cl((y0 + y1) / 2 - S * (bx[1] + bx[3]) / 2, tmin, tmax), cand = [[lp, tp]];
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) cand.push([lmin + (lmax - lmin) * i / 12, tmin + (tmax - tmin) * j / 12]);
      cand.sort((a, b) => Math.hypot(a[0] - lp, a[1] - tp) - Math.hypot(b[0] - lp, b[1] - tp));
      for (const [l, t] of cand) if (!c.some(q => { const a0 = l + q[0] * S, b0 = t + q[1] * S, a1 = l + q[2] * S, b1 = t + q[3] * S; return R.some(r => a0 < r[2] && a1 > r[0] && b0 < r[3] && b1 > r[1]); })) { res = { l, t, S }; break; } }
    if (!res) { const S = Math.max(160, Math.min(x1 - x0, y1 - y0)); res = { l: (x0 + x1 - S) / 2, t: (y0 + y1 - S) / 2, S }; }
    if (CAD.size > 40) CAD.clear(); CAD.set(k, res); return res; };

  // ---------- déplacement et zoom de la carte du haut : même code que la page Cyclones (site/pages/cyclones.js, Geste) ----------
  // pointeurs suivis dans une Map et capturés, pincement à deux doigts autour du point milieu, fin du pincement = le doigt restant continue de déplacer,
  // onLostPointerCapture termine le geste ; vue v = { s : zoom, x, y : décalage en px } : un point p de la carte de base est dessiné en p × s + (x, y) ; borne(v) garde la carte dans le cadre
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; la page défile toujours depuis le titre et la fiche, et « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  // différences avec Cyclones : borne est relue à chaque geste (bR), car le cadrage de la carte change quand le titre a été mesuré ; extra : bouton en plus dans la rangée des outils (repères)
  const PINCE = 'emb-bq-pince';   // déjà zoomé une fois : l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne: borne0, mob, rendu, outils, extra }) {
    const bR = useRef(borne0); bR.current = borne0; const borne = n => bR.current(n);
    const [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    // capture du pointeur seulement quand le geste commence vraiment (déplacement ou 2e doigt) : un simple toucher sur une mer reste un clic (sa fiche)
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY); }
      else { P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }   // bouton relâché sans pointerup
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return;
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }   // fin du pincement : le doigt restant continue de déplacer la carte
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap;
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    // molette : Ctrl (ou ⌘) + molette et pincement du pavé tactile (navigateur : molette avec ctrlKey) zooment autour du pointeur ; glissement horizontal du pavé : déplace ;
    // la molette seule laisse défiler la page (la carte remplit presque l'écran : sinon on ne pourrait plus descendre) et rappelle comment zoomer
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -E.cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="bq3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="bq3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="bq3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="bq3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="bq3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="bq3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // ---------- la glace dessinée par la carte graphique (WebGL), à partir des données du jour (outils/banquise.py, sauve_gl) ----------
  // même principe que la carte radar de l'accueil : la concentration de deux jours voisins est mêlée pixel par pixel (t = 3,4 : 60 % du jour 3, 40 % du jour 4),
  // le bord de la glace (15 %) est retracé à chaque image, net à tous les zooms ; les terres et la côte viennent d'un masque de 2048 px (4096 px une fois zoomé),
  // dont la limite est retracée finement (trait de côte d'un pixel d'écran) ; mêmes couleurs que les images du calcul (rendu() d'outils/banquise.py)
  const F = window.EMB_FLUIDE;
  const FS_GLACE = `#version 300 es
precision highp float;
uniform sampler2D G, M, Rl, Ep; uniform vec4 R; uniform vec2 C, grille; uniform float kA, kB, f, px, ep, epn, epmax; uniform float eb[9]; uniform vec3 ec[9];
out vec4 o;
// épaisseur (m) et part de cases mesurées au point q : interpolation bilinéaire faite à la main sur les valeurs sans perte (codes 0-250 → 0 à epmax, 255 = pas de glace)
vec2 epv(vec2 q){ vec2 p = q * epn - .5, b = floor(p), fr = p - b; ivec2 i0 = ivec2(b); float v = 0., w = 0.;
  for (int j = 0; j < 4; j++){ ivec2 d = ivec2(j % 2, j / 2); float c = floor(texelFetch(Ep, clamp(i0 + d, ivec2(0), ivec2(int(epn) - 1)), 0).r * 255. + .5), wb = (d.x == 1 ? fr.x : 1. - fr.x) * (d.y == 1 ? fr.y : 1. - fr.y);
    if (c < 250.5) { v += wb * c / 250. * epmax; w += wb; } }
  return vec2(w > 0. ? v / w : 0., w); }
vec3 classe(float t){ vec3 c = ec[0]; for (int i = 1; i < 9; i++) if (t >= eb[i]) c = ec[i]; return c; }
vec3 hx(float r, float g, float b){ return vec3(r, g, b) / 255.; }
// concentration (0-1) du jour k au point q (0-1 de la carte) ; lod : niveau de flou (halo)
float conc(float k, vec2 q, float lod){ float tu = floor(k / 3. + .01), ch = k - tu * 3.; vec2 cr = vec2(mod(tu, grille.x), floor(tu / grille.x + .01));
  float m = exp2(lod) * .5 / px; vec4 s = textureLod(G, (cr + clamp(q, vec2(m), vec2(1. - m))) / grille, lod);
  return (ch < .5 ? s.r : ch < 1.5 ? s.g : s.b) * 1.02; }
vec3 degrade(float t){ t = clamp(t, 0., 1.); vec3 c0 = hx(47.,95.,147.), c1 = hx(79.,134.,188.), c2 = hx(134.,181.,222.), c3 = hx(207.,227.,244.), c4 = vec3(1.);
  return t < .25 ? mix(c0, c1, t / .25) : t < .5 ? mix(c1, c2, (t - .25) / .25) : t < .75 ? mix(c2, c3, (t - .5) / .25) : mix(c3, c4, (t - .75) / .25); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), q = (p - R.xy) / R.z;
  float d = length(q - .5), al = 1. - smoothstep(.41, .502, d);
  if (al <= 0.) { o = vec4(0.); return; }
  float r = d * 2.;
  vec3 col = mix(hx(22.,55.,99.), hx(10.,26.,53.), clamp(r / 1.02, 0., 1.));
  if (ep > .5) { vec2 e = epv(q); float fw = max(fwidth(e.y), 1e-4), ice = smoothstep(.5 - fw * .7, .5 + fw * .7, e.y), fv = fwidth(e.x) * .5;   // classes nettes, bord de la glace retracé net
    col = mix(col, .5 * (classe(e.x - fv) + classe(e.x + fv)), ice); }
  else {
  float c = mix(conc(kA, q, 0.), conc(kB, q, 0.), f) * 100., hl = mix(conc(kA, q, 2.5), conc(kB, q, 2.5), f);
  float aa = max(fwidth(c), .01), ice = smoothstep(15. - aa * .6, 15. + aa * .6, c);
  col = mix(col, hx(42.,94.,153.), clamp(smoothstep(.02, .5, hl) * .75, 0., .55) * (1. - ice));
  col = mix(col, degrade((c - 15.) / 85.), ice); }
  float m = texture(M, q).r, fm = max(fwidth(m), 1e-5), la = smoothstep(.5 - fm * .7, .5 + fm * .7, m);
  vec3 rl = texture(Rl, q).rgb, land = hx(50.,59.,77.) + (rl.r - .5) * 2. * .08 + (hx(65.,75.,96.) - hx(50.,59.,77.)) * rl.g * .6;
  col = mix(col, land, la);
  col = mix(col, col * .6 + hx(140.,154.,181.) * .4, (1. - smoothstep(.5, 1.3, abs(m - .5) / fm)) * .85);
  col *= 1. - .18 * clamp((r - .6364) / .3, 0., 1.);
  o = vec4(col * al, al);
}`;
  // P.gl : { glace, terre, terre_z, relief, px, cols, rows, jours } ; H : horloge de lecture (EMB_FLUIDE) ; vue : { l, t, S } (px CSS) ; Wc × Hc : taille du cadre ;
  // zoomZ : la carte est agrandie (masque des terres de 4096 px) ; onPret(true | false) : prête à être animée sans à-coups, ou impossible (la page garde l'image)
  // ep : épaisseur (P.ep.gl : valeurs sans perte, classes P.ep.classes / P.ep.couleurs) à la place de la concentration
  function CarteGlace({ P, url, H, vue, Wc, Hc, zoomZ, onPret, ep }) {
    const epR = useRef(ep); epR.current = ep;
    const cv = useRef(null), st = useRef({}), vr = useRef(vue); vr.current = { ...vue, Wc, Hc };
    const dessine = () => { const s = st.current, c = cv.current; if (!s.pret || !c) return; const g = s.g, v = vr.current, d = F.gl.taille(c, v.Wc, v.Hc), Gp = s.P, U = Gp.U;
      g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(Gp.p);
      const n = P.gl.jours.length, t = E.cl(H.t, 0, n - 1), kA = Math.floor(t), kB = Math.min(n - 1, kA + 1);
      [[s.G, 'G'], [s.Mz || s.M, 'M'], [s.R, 'Rl']].forEach(([x, nm], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(U[nm], i); });
      g.uniform4f(U.R, v.l * d, v.t * d, v.S * d, d); g.uniform2f(U.C, c.width, c.height); g.uniform2f(U.grille, P.gl.cols, P.gl.rows);
      g.uniform1f(U.kA, kA); g.uniform1f(U.kB, kB); g.uniform1f(U.f, t - kA); g.uniform1f(U.px, P.gl.px);
      const eg = epR.current && P.ep && P.ep.gl; g.uniform1f(U.ep, eg ? 1 : 0); g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, (eg && s.E) || s.M); g.uniform1i(U.Ep, 3);
      if (eg) { g.uniform1f(U.epn, s.E ? eg.n : 1); g.uniform1f(U.epmax, s.E ? eg.max : 0); const cb = P.ep.classes, cc = P.ep.couleurs, hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
        g.uniform1fv(U.eb || U['eb[0]'], Array.from({ length: 9 }, (_, i) => i < cb.length ? cb[i] : 1e9)); g.uniform3fv(U.ec || U['ec[0]'], Array.from({ length: 9 }, (_, i) => hx(cc[Math.min(i, cc.length - 1)])).flat()); }
      // seulement le carré du disque visible (le reste du cadre est transparent) : moins de pixels à calculer quand la carte n'est pas agrandie
      const x0 = Math.max(0, Math.floor((v.l - .01 * v.S) * d)), y0 = Math.max(0, Math.floor((v.t - .01 * v.S) * d)), x1 = Math.min(c.width, Math.ceil((v.l + 1.01 * v.S) * d)), y1 = Math.min(c.height, Math.ceil((v.t + 1.01 * v.S) * d));
      if (x1 <= x0 || y1 <= y0) return;
      g.enable(g.SCISSOR_TEST); g.scissor(x0, c.height - y1, x1 - x0, y1 - y0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disable(g.SCISSOR_TEST); window.__embDraw = (window.__embDraw || 0) + 1; };
    useEffect(() => { const c = cv.current, g = c && F && F.gl.ok && F.gl.ctx(c); if (!g) { onPret(false); return; }
      const s = st.current = { g, pret: false }; let fini = false;
      try { s.P = F.gl.prog(g, FS_GLACE); } catch (e) { console.warn('banquise : WebGL', e); onPret(false); return; }
      Promise.all([P.gl.glace, P.gl.terre, P.gl.relief].map(f => F.gl.image(url(f)))).then(([a, m, r]) => { if (fini) return;
        s.G = F.gl.tex(g, a, { mip: true }); s.M = F.gl.tex(g, m, { mip: true }); s.R = F.gl.tex(g, r, { mip: true, brut: false }); s.pret = true; dessine(); onPret(true); })
        .catch(e => { console.warn('banquise : carte', e); if (!fini) onPret(false); });
      const off = H.sub(dessine);
      return () => { fini = true; off(); [s.G, s.M, s.R, s.Mz, s.E].forEach(x => x && g.deleteTexture(x)); s.pret = false; const ex = g.getExtension('WEBGL_lose_context'); ex && ex.loseContext(); }; }, [P.id, P.gl.glace]);
    useEffect(() => { const s = st.current, eg = ep && P.ep && P.ep.gl; if (!eg || !s.pret || s.chE) return; s.chE = 1;
      F.gl.image(url(eg.f)).then(im => { if (st.current !== s || !s.pret) return; s.E = F.gl.tex(s.g, im); dessine(); }).catch(e => console.warn('banquise : épaisseur', e)); });
    useEffect(() => { const s = st.current; if (!zoomZ || !s.pret || s.chZ || !P.gl.terre_z) return; s.chZ = 1;
      F.gl.image(url(P.gl.terre_z)).then(im => { if (st.current !== s || !s.pret) return; s.Mz = F.gl.tex(s.g, im, { mip: true }); dessine(); }).catch(() => {}); });
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class="fl-cv" aria-hidden="true"></canvas>`;
  }
  // projection de la carte (stéréographique polaire sur la sphère, comme AFF d'outils/banquise.py) : lon, lat → fraction de l'image (0-1)
  const proj = (h, lo, la) => { const R = 6371000, D = h === 'N' ? 4000e3 : 3900e3, k0 = (1 + Math.sin((h === 'N' ? 70 : 71) * Math.PI / 180)) / 2, f = la * Math.PI / 180, l = lo * Math.PI / 180;
    const r = 2 * R * k0 * Math.tan(Math.PI / 4 + (h === 'N' ? -f : f) / 2), x = r * Math.sin(l), y = h === 'N' ? -r * Math.cos(l) : r * Math.cos(l); return [.5 + .5 * x / D, .5 - .5 * y / D]; };
  const GRAT = {}; const graticule = h => GRAT[h] || (GRAT[h] = (() => { const sg = h === 'N' ? 1 : -1, L = [], seg = a => 'M' + a.map(q => q.map(v => v.toFixed(4)).join(' ')).join('L');
    [50, 60, 70, 80].forEach(la => L.push(seg(Array.from({ length: 181 }, (_, i) => proj(h, -180 + i * 2, sg * la)))));
    for (let lo = -180; lo < 180; lo += 30) L.push(seg(Array.from({ length: 51 }, (_, i) => proj(h, lo, sg * (40 + i * .99)))));
    return L.join(''); })());
  // bord habituel : celui du jour affiché (P.bords, un par jour de l'animation, médiane 1981-2010 des cartes quotidiennes ; 19/12), sinon P.bord
  const useLE = (window.htmPreact && window.htmPreact.useLayoutEffect) || useEffect;
  const BORD = new WeakMap(); const bordD = (P, k) => { let m = BORD.get(P); if (!m) BORD.set(P, m = new Map()); const c = k != null && P.bords && P.bords[k] ? k : -1;
    if (m.has(c)) return m.get(c); const d = ((c >= 0 ? P.bords[c] : P.bord) || []).map(b => { let x = ''; for (let i = 0; i < b.length; i += 2) x += (i ? 'L' : 'M') + b[i] + ' ' + b[i + 1]; return x; }).join(''); m.set(c, d); return d; };
  // trait jaune qui suit l'animation : fondu entre le bord du jour et celui du lendemain (20/12, Raph : avant, il sautait d'un jour à l'autre alors que la glace
  // est en fondu continu) ; les tracés ne changent qu'au changement de jour, l'opacité des deux suit chaque image (sans redessiner)
  function BordJ({ P, H, mob }) {
    const anim = !!(P.bords && H && P.gl), kOf = () => anim ? Math.min(P.bords.length - 1, Math.floor(H.t + 1e-6)) : null, [k, setK] = useState(kOf), gA = useRef(), gB = useRef();
    const op = t => { const f = Math.max(0, Math.min(1, t - Math.floor(t + 1e-6))); if (gA.current) gA.current.style.opacity = String(1 - f); if (gB.current) gB.current.style.opacity = String(f); };
    useEffect(() => { setK(kOf()); if (!anim) return; let k0 = kOf(); op(H.t); return H.sub(t => { const n = Math.min(P.bords.length - 1, Math.floor(t + 1e-6)); if (n !== k0) { k0 = n; setK(n); } op(t); }); }, [P, H]);
    // opacités posées avant l'affichage (useLE) et tracés gardés par jour (key) : au changement de jour, le tracé du lendemain, déjà visible, devient celui du jour
    // sans repasser par l'opacité 0 (20/12, Raph : le trait clignotait à chaque jour de l'animation)
    useLE(() => { if (anim) op(H.t); });
    const tr = d => html`<path d=${d} stroke="rgba(10,26,53,.55)" stroke-width=${mob ? 5 : 5.5} vector-effect="non-scaling-stroke"/><path d=${d} stroke="#F5B841" stroke-width=${mob ? 2 : 2.3} vector-effect="non-scaling-stroke"/>`;
    const dA = bordD(P, k), dB = anim && k != null && P.bords[k + 1] ? bordD(P, k + 1) : null;
    return dB ? html`<g key=${'j' + k} ref=${gA}>${tr(dA)}</g><g key=${'j' + (k + 1)} ref=${gB}>${tr(dB)}</g>` : tr(dA);
  }

  // la carte du pôle, à la vue V du geste : glace dessinée par WebGL (CarteGlace) — ou, données anciennes ou WebGL absent, l'image du calcul —,
  // trait du bord habituel et parallèles en vectoriel (nets à tous les zooms), mers cliquables par-dessus, étiquettes sans chevauchement ;
  // occ : rectangles déjà occupés (titre, boutons, ruban, outils) où l'on ne pose ni point ni étiquette ; zone [W, haut, bas] : où les étiquettes peuvent aller
  // rep (repères : points et noms des mers, noms des régions, parallèles) : masqués par défaut ; une mer choisie (sel) reste montrée ;
  // bord : trait jaune du bord habituel (sujet de la carte : la comparaison à d'habitude), affiché par défaut, masquable depuis la légende
  function CarteBq({ P, V, url, cad, W, Wc, Hc, haut, bas, occ, mob, sel, setSel, enAnim, rep, bord, H, glOk, setGlOk, ep }) {
    const [zOk, setZOk] = useState(false), avecGl = !!(P.gl && glOk !== false && F && F.gl.ok) && (!ep || !!(P.ep && P.ep.gl)), veut = V.s > 1.5;
    const imgZ = !avecGl && bord && P.carte_zoom;
    useEffect(() => { if (!veut || zOk || !imgZ) return; let fini = false; const im = new Image(); im.onload = () => { if (!fini) setZOk(true); }; im.src = url(P.carte_zoom); return () => { fini = true; }; }, [veut, zOk, imgZ]);
    // image : tant que la carte WebGL n'est pas prête (ou à sa place) ; sans le trait jaune (carte_nu) quand le bord est masqué ou dessiné en vectoriel
    const nu = P.carte_nu && (!bord || P.bord), src = ep ? url(avecGl ? P.ep.carte : P.ep.carte_hd || P.ep.carte) : nu ? url(P.carte_nu) : zOk && V.s > 1.2 ? url(P.carte_zoom) : url(P.carte_hd || P.carte);
    const S = cad.S * V.s, l = cad.l * V.s + V.x, t = cad.t * V.s + V.y, px = e => [l + e.x / 100 * S, t + e.y / 100 * S];
    const sous = ([x, y], m) => occ.some(q => x > q[0] - m && x < q[2] + m && y > q[1] - m && y < q[3] + m);
    const dedans = p => p[0] > 8 && p[0] < W - 8 && p[1] > haut && p[1] < bas - 4 && !sous(p, 4);
    const mers = enAnim ? [] : (P.mers || []).filter(m => ok(m.x) && ok(m.y) && (rep || m.id === sel)).map(m => ({ m, p: px(m) })).filter(o => dedans(o.p));
    const txt = m => m.plein && (!ok(m.pct) || Math.abs(m.pct) < 10) ? 'gelée' : ok(m.pct) ? pc(m.pct) : '';
    const f = mob ? 12 : 12.5;
    const labs = place([
      ...occ.map(q => ({ b: [q[0] - 4, q[1] - 4, q[2] + 4, q[3] + 4] })),
      ...mers.map(({ p }) => ({ b: [p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9] })),
      ...mers.map(({ m, p }) => { const g = p[0] > W * .62, D = [[p[0] + 13, 'start'], [p[0] - 13, 'end']], c = g ? [D[1], D[0]] : D;
        return { k: 'm', m, y: p[1], t: `${m.nom} ${txt(m)}`.trim(), tc: `${court(m.nom)} ${txt(m)}`.trim(), f, p: (sel === m.id ? 99 : 0) + (ok(m.pct) ? Math.min(40, Math.abs(m.pct) / 2.5) : 0) + 5,
          c: [...c.flatMap(([x, an]) => [4, -10, 18].map(dy => [x, an, dy])), ...[-13, 24].flatMap(dy => [[p[0], 'middle', dy], [p[0] + 10, 'end', dy], [p[0] - 10, 'start', dy]])] }; }),
      ...(enAnim || !rep ? [] : (P.etiq || []).filter(e => e.type !== 'pole').map(e => { const p = px(e); return dedans(p) ? { k: 't', y: p[1], t: e.nom, f: 11.5, p: 1, c: [[p[0], 'middle', 4]] } : null; }).filter(Boolean))
    ], W, haut, bas);
    const tr = a => a === 'end' ? ';transform:translateX(-100%)' : a === 'middle' ? ';transform:translateX(-50%)' : '';
    const [pret, setPret] = useState(false);
    useEffect(() => { setPret(false); }, [P.id]);
    const traits = (P.bord && bord) || rep;
    return html`${!(avecGl && pret) && html`<img class="bq3-img" src=${src} draggable="false" alt="" style=${`left:${l.toFixed(1)}px;top:${t.toFixed(1)}px;width:${S.toFixed(1)}px;height:${S.toFixed(1)}px`}/>`}
      ${avecGl && html`<${CarteGlace} key=${P.id} P=${P} url=${url} H=${H} vue=${{ l, t, S }} Wc=${Wc} Hc=${Hc} zoomZ=${V.s > 1.5} ep=${ep} onPret=${x => { setPret(x); setGlOk(x); }}/>`}
      <span class="bq3-alt" role="img" aria-label=${`Carte de la glace de mer ${POLE[P.id].autour}${enAnim && P.gl ? `, le ${dL(P.gl.jours[Math.round(H.t)])}` : ''}${P.bord && bord ? ', avec le bord habituel en trait jaune' : ''}`}></span>
      ${traits && html`<svg class="bq3-svg" width=${Wc} height=${Hc} aria-hidden="true"><defs><radialGradient id=${'bqm' + P.id} cx=".5" cy=".5" r=".502" gradientUnits="userSpaceOnUse"><stop offset=".817" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
          <mask id=${'bqk' + P.id} maskUnits="userSpaceOnUse" x="0" y="0" width="1" height="1"><rect width="1" height="1" fill=${`url(#bqm${P.id})`}/></mask></defs>
        <g transform=${`translate(${l.toFixed(2)} ${t.toFixed(2)}) scale(${S.toFixed(3)})`} mask=${`url(#bqk${P.id})`} fill="none" stroke-linecap="round" stroke-linejoin="round">
          ${rep && html`<path d=${graticule(P.id)} stroke="rgba(255,255,255,.13)" stroke-width="1" vector-effect="non-scaling-stroke"/>`}
          ${P.bord && bord && html`<${BordJ} P=${P} H=${avecGl ? H : null} mob=${mob}/>`}
        </g></svg>`}
      ${labs.map(e => e.k === 't' ? html`<span class="bq3-lab bq3-t" style=${`left:${e.x.toFixed(0)}px;top:${(e.y - 11).toFixed(0)}px${tr(e.ancre)}`}>${e.t}</span>`
        : html`<span class=${'bq3-lab' + (sel === e.m.id ? ' bq3-on' : '')} style=${`left:${e.x.toFixed(0)}px;top:${(e.y - (sel === e.m.id ? 13 : 12)).toFixed(0)}px${tr(e.ancre)}`}>${e.court ? court(e.m.nom) : e.m.nom}${txt(e.m) && html` <em style=${`color:${ok(e.m.pct) && e.m.pct <= -10 ? '#FF9B85' : ok(e.m.pct) && e.m.pct >= 10 ? '#9CC8FF' : '#E6EAF0'}`}>${txt(e.m)}</em>`}</span>`)}
      ${mers.map(({ m, p }) => html`<button type="button" class="bq3-mk" style=${`left:${p[0].toFixed(1)}px;top:${p[1].toFixed(1)}px`} aria-pressed=${sel === m.id} onClick=${() => setSel(sel === m.id ? null : m.id)} aria-label=${`${m.nom} : ${kmM(m.v)} de glace${ok(m.pct) ? `, ${pc(m.pct)} par rapport à la moyenne` : ''}`}><i style=${`background:${coulPct(m.pct)}`}></i></button>`)}`;
  }

  // Comprendre : questions pour toute la francophonie (rien de propre à un pays)
  const comprendre = (id, P, J) => { const m = +(P && P.date ? P.date.slice(5, 7) : 1), gel = id === 'N' ? (m >= 9 || m <= 2) : (m >= 3 && m <= 8), mois = MOIS[m - 1];
    return [['Qu’est-ce que la banquise ?', 'C’est l’eau de mer gelée qui flotte sur les océans polaires, épaisse de quelques dizaines de centimètres à quelques mètres. Elle grandit pendant l’hiver et fond pendant l’été de chaque pôle. À ne pas confondre avec les calottes et les glaciers, posés sur la terre ferme (Groenland, continent antarctique), ni avec les icebergs qui s’en détachent.'],
      ['Comment est-elle mesurée ?', 'Des satellites à micro-ondes « voient » la glace à travers les nuages et la nuit polaire. La surface est découpée en cases de 25 km de côté ; on additionne toutes les cases couvertes de glace à au moins 15 % : c’est l’étendue. La valeur affichée est la moyenne des 5 derniers jours, comme sur les graphiques du NSIDC, qui la publie avec un jour de décalage.'],
      [`Pourquoi la glace ${gel ? 'grandit' : 'recule'} en ${mois} ?`, id === 'N' ? (gel ? 'C’est la saison froide en Arctique : la mer perd sa chaleur et la glace gagne du terrain jusqu’au maximum de l’année, en général en mars.' : 'C’est la saison chaude en Arctique : la glace recule jusqu’au minimum de l’année, en général en septembre, puis regèle.')
        : (gel ? 'C’est l’hiver austral : autour de l’Antarctique, la glace grandit jusqu’au maximum de l’année, en général en septembre.' : 'C’est l’été austral : autour de l’Antarctique, la glace recule jusqu’au minimum de l’année, en général en février, puis regagne du terrain.')],
      ['Que veulent dire « moyenne 1981-2010 » et le trait jaune ?', 'La moyenne est celle du même jour entre 1981 et 2010, la période de référence du NSIDC. Le trait jaune de la carte montre le bord médian de la glace pour le mois sur ces mêmes années : la moitié des années, la glace allait au-delà.'],
      ['Comment sont datés le maximum et le minimum ?', 'Sur la même moyenne de 5 jours. Le maximum et le minimum sont cherchés dans une période fixe : en Arctique, le maximum entre février et avril et le minimum entre août et octobre ; autour de l’Antarctique, le minimum entre mi-janvier et mars et le maximum entre mi-août et octobre. Tant que la période n’est pas finie, la valeur est dite provisoire.'],
      ['Arctique et Antarctique : pourquoi c’est différent ?', 'L’Arctique est un océan presque fermé, entouré de terres : sa glace peut durer plusieurs années et s’épaissir. Autour de l’Antarctique, un continent entouré d’océan, la glace est libre de s’étaler vers le large et fond presque entièrement chaque été. Les deux pôles ne réagissent donc pas de la même façon d’une année à l’autre.'],
      ['Pourquoi deux sources n’ont pas tout à fait le même chiffre ?', 'Le NSIDC (États-Unis) et l’OSI SAF (centre européen d’EUMETSAT) partent de mesures satellites proches mais les traitent différemment (capteurs, corrections, masque des côtes). Les deux valeurs du même jour peuvent différer de plusieurs centaines de milliers de km², davantage quand la glace fond ; ce qui compte, c’est que les deux montrent la même évolution. Ici, les deux valeurs comparées sont celles du jour même, sans moyenne sur 5 jours ; la valeur rapide de l’OSI SAF est remplacée par une valeur définitive environ 16 jours plus tard.'],
      ['La fonte de la banquise fait-elle monter la mer ?', 'Presque pas : la banquise flotte déjà, comme un glaçon dans un verre. Elle compte pourtant beaucoup pour le climat : la glace blanche renvoie la lumière du soleil, alors que l’océan sombre l’absorbe et se réchauffe davantage.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean); };

  return function Banquise() {
    const topR = useRef(null), [boite, setBoite] = useState(null);
    // rectangles occupés par le titre, la réponse, la pastille et les boutons (texte réel, pas la largeur du bloc) : ni mer ni étiquette ne se posent dessous
    useEffect(() => { const e = topR.current; if (!e) return; const mp = e.parentElement.getBoundingClientRect(), R = [];
      [...e.children].flatMap(k => k.matches('.bq3-ti,.bq3-vd,.bq3-sw') ? [...k.children] : [k]).forEach(z => { const g = document.createRange(); g.selectNodeContents(z); const u = z.tagName === 'BUTTON' || z.tagName === 'SPAN' ? z.getBoundingClientRect() : g.getBoundingClientRect();
        if (u.width > 0) R.push([u.left - mp.left, u.top - mp.top, u.right - mp.left, u.bottom - mp.top].map(Math.round)); });
      // bord gauche de la fiche (ordinateur) et haut du bandeau de légende, mesurés aussi : à 1920 px la fiche n'est pas collée au bord, à 1230 px la légende tient sur deux lignes
      const pn = e.parentElement.querySelector('.bq3-pn'), sb = e.parentElement.querySelector('.bq3-sb'), xp = pn ? Math.round(pn.getBoundingClientRect().left - mp.left) : null, ys = sb ? Math.round(sb.getBoundingClientRect().top - mp.top) : null;
      const cle = JSON.stringify([R, xp, ys]); if (cle !== JSON.stringify(boite && [boite.R, boite.xp, boite.ys])) setBoite({ R, b: Math.max(0, ...R.map(q => q[3])), xp, ys }); });
    // repères posés sur la carte (points et noms des mers, noms des régions, parallèles) : MASQUÉS par défaut (nouvelle clé : l'ancien choix « affichés » ne compte plus),
    // activables par le bouton « calques » ; le trait du bord habituel (la comparaison à d'habitude, sujet de la carte) est affiché à chaque arrivée, masquable par le bouton « Bord habituel » (outils de la carte) et depuis la légende
    const lit = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } }, ecrit = (k, x) => { try { localStorage.setItem(k, x ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const [rep, setRepE] = useState(() => lit('embellie-banquise-reperes2', false)), setRep = x => { setRepE(x); ecrit('embellie-banquise-reperes2', x); };
    // bord habituel : TOUJOURS affiché en arrivant (demande du propriétaire) ; le masquer ne vaut que pour la visite de la page, rien n'est retenu.
    // L'ancienne clé (choix « masqué » retenu d'une visite à l'autre) est effacée.
    const [bord, setBord] = useState(true);
    useEffect(() => { try { localStorage.removeItem('embellie-banquise-bord'); } catch (e) { /* navigation privée */ } }, []);
    // carte WebGL prête (true), impossible (false) ou en chargement, pour chaque pôle ; horloge de l'animation (EMB_FLUIDE)
    const [glP, setGlP] = useState({});
    const [, setPolice] = useState(0);
    useEffect(() => { document.fonts && document.fonts.ready.then(() => setPolice(1)); const f = () => setPolice(x => x + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);   // police chargée ou fenêtre changée : on remesure le titre
    const pnF = E.usePnx('banquise', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [h, setH] = useState('N'), [sel, setSel] = useState(null), [comp, setComp] = useState(null), [ext, setExt] = useState('min'), [cou, setCou] = useState('ext'), [epM, setEpM] = useState('moy');
    useEffect(() => { css(); const t0 = document.title; document.title = 'Banquise · Embellie'; document.body.classList.add('ocean'); E.charge('banquise').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    const H = F.useHorloge(J && J.poles && J.poles[h] && J.poles[h].gl ? J.poles[h].gl.jours.length : 0);
    useEffect(() => { setSel(null); H.stop(); H.pose(H.n - 1); setComp(null); setExt(h === 'N' ? 'min' : 'max'); }, [h]);
    if (!J && !err) return html`<main class="stp"><p class="oc-err">Chargement de la banquise…</p></main>`;
    const now = Date.now(), PS = (J && J.poles) || {}, id = h, P0 = PS[id], P = P0 ? { ...P0, id } : null, etat = (J && J.etat) || {};
    const v = J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('banquise', f) + v;
    const dateJ = J && J.date, an = dateJ ? +dateJ.slice(0, 4) : new Date().getFullYear();
    const retard = dateJ && now - Date.parse(dateJ + 'T23:59:00Z') > 4 * 864e5;   // le NSIDC publie avec un jour de décalage : au-delà de 4 jours, la mise à jour est en retard
    // ---------- la réponse en une ligne ----------
    const rg = P && P.rang || [], dm = P ? dC(P.date) : '';
    const exRec = k => { const e = P && P.extremes && P.extremes[k] && P.extremes[k].dernier; return e && e.rang && e.rang[0] === 1 && Date.parse(P.date) - Date.parse(e.date) < 45 * 864e5; };
    const quoi = !J ? 'Données de la banquise indisponibles' : !P ? `${POLE[id].nom} : données indisponibles` : `${POLE[id].nom} : ${Mk(P.v)} de glace${rg[0] === 1 ? `, jamais si peu un ${dm}` : rg[0] && rg[0] <= 3 ? `, ${rangT(rg[0], rg[1])} plus faible étendue pour un ${dm}` : ok(P.pct) ? `, ${pc(P.pct)} par rapport à la moyenne 1981-2010` : ''}`;
    const pill = !J ? { n: 1, t: 'Source NSIDC ou calcul en panne : nouvel essai au prochain calcul' } : retard ? { n: 1, t: `Données du ${dL(dateJ)} : mise à jour en retard` } : !P ? { n: 1, t: 'Le NSIDC n’a pas répondu au dernier calcul' }
      : exRec('max') ? { n: 2, t: `Maximum ${an} le plus faible jamais mesuré` } : exRec('min') ? { n: 2, t: `Minimum ${an} le plus faible jamais mesuré` }
      : ok(P.d) ? { n: 0, t: `${P.d >= 0 ? 'La glace grandit' : 'La glace recule'} : ${sg(P.d)}${km(P.d)} en un jour` } : null;
    // ---------- haut de page : carte plein cadre qu'on déplace et qu'on zoome, titre posé dessus, fiche à droite (tiroir sur mobile) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0;   // barre des rubriques collée en bas de l'écran (téléphone)
    const TIROIR = 22, RUB = 36;   // sur mobile, la fiche remonte un peu sur le bas de la carte (bord arrondi et poignée) ; hauteur du ruban Arctique / Antarctique
    // téléphone : la carte prend tout l'écran sous l'en-tête, moins le haut du tiroir qui dépasse (on voit qu'il y a une fiche à faire remonter), comme sur Cyclones
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const droite = mob ? 0 : boite && boite.xp ? Wv - boite.xp + 16 : 420, W = Wv - droite;   // largeur de carte visible (sur ordinateur, la fiche couvre la droite : jusqu'à son bord gauche mesuré)
    const Lo = mob ? 0 : Math.max(24, (Wv - 1240) / 2);
    // zones occupées par ce qui est posé sur la carte : texte du titre et boutons (mesurés), ruban (mobile), outils de zoom ; bas : limite des étiquettes
    const bas = mob ? Hm - TIROIR - 10 - RUB - 8 : (boite && boite.ys ? boite.ys : Hm - 44) - 4;
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:${Lo}px;bottom:58px`;
    // bouton « Bord habituel » des outils (Étendue seulement, quand le trait existe) : sa place s'ajoute à la zone des outils ;
    // sur téléphone, « Pincez pour zoomer » ou « Vue d'ensemble » passe alors sur une ligne au-dessus (site.css) : on réserve aussi cette ligne
    const avecBB = !!(P && P.bord && !(cou === 'ep' && P.ep && P.ep.carte)), lBB = avecBB ? (mob ? WBB_M : WBB_D) + 6 : 0;
    const rOut = mob ? [Wv - 12 - 192 - lBB, Hm - TIROIR - RUB - 22 - 36 - (avecBB ? 40 : 0), Wv - 12, Hm - TIROIR - RUB - 22] : [Lo, Hm - 58 - 36, Lo + 292 + lBB, Hm - 58];
    // le bloc du titre compte d'un seul tenant (rectangle qui englobe le titre, la réponse et les boutons) : pas de mer glissée entre deux lignes
    const R0 = boite && boite.R.length ? [[Math.min(...boite.R.map(q => q[0])), Math.min(...boite.R.map(q => q[1])), Math.max(...boite.R.map(q => q[2])), boite.b]] : [[0, 0, mob ? Wv : 520, mob ? 64 : 320]], hautL = 4;
    const occ = [...R0, rOut, ...(mob ? [[0, Hm - TIROIR - 10 - RUB, Wv, Hm]] : [])];
    // cadrage de départ : sur mobile, les points restent au-dessus de la rangée des outils de zoom (leurs étiquettes peuvent descendre à côté)
    const cad = P && (P.carte || P.gl) ? cadre(P, [0, mob ? (boite ? boite.b : 64) : 0, W, mob ? rOut[1] - 6 : bas], occ) : null;
    // limites du déplacement : la boîte du sujet et des mers peut aller jusqu'aux bords de la zone libre (sous le titre, au-dessus du ruban) et un peu au-delà, pas plus loin ; zoom de 1 à 5
    const borne = n => { if (!cad) return n; const bm = sujet(P).bm, s = E.cl(n.s, 1, 8), C = [cad.l + bm[0] * cad.S, cad.t + bm[1] * cad.S, cad.l + bm[2] * cad.S, cad.t + bm[3] * cad.S];
      const zh = mob ? (boite ? boite.b : 64) + 8 : 8, zb = bas, zg = 8, zd = W - 8;
      // marge : une mer tout au bord (golfe du Saint-Laurent) peut venir assez loin dans la zone libre pour que son étiquette tienne à côté
      const mx = mob ? 110 : 160, my = 40;
      let x0 = zd - mx - C[2] * s, x1 = zg + mx - C[0] * s, y0 = zb - my - C[3] * s, y1 = zh + my - C[1] * s;
      if (s <= 1.001) { x0 = Math.min(x0, 0); x1 = Math.max(x1, 0); y0 = Math.min(y0, 0); y1 = Math.max(y1, 0); }   // la vue de départ reste toujours permise
      return { s, x: E.cl(n.x, Math.min(x0, x1), Math.max(x0, x1)), y: E.cl(n.y, Math.min(y0, y1), Math.max(y0, y1)) }; };
    // animation des 30 derniers jours : carte WebGL (jours mêlés en continu) ; tant qu'elle n'est pas prête, la carte reste figée sur le dernier jour
    const G = P && P.gl && P.gl.jours && P.gl.jours.length > 1 ? P.gl : null, nj = G ? G.jours.length : 0, glOk = glP[id], enAnim = !!G && glOk === true && H.t < nj - 1 - 1e-3;
    const mers = P ? (P.mers || []) : [], mSel = mers.find(m => m.id === sel);
    const sw = html`<div class="bq3-sw" role="group" aria-label="Choisir le pôle">${['N', 'S'].map(k => html`<button type="button" aria-pressed=${k === id} onClick=${() => setH(k)}>${POLE[k].nom}<em>${PS[k] && ok(PS[k].v) ? Mk(PS[k].v) : 'indisponible'}</em></button>`)}</div>`;
    const titre = html`<div class="bq3-ti"><h1>Banquise</h1><p>${dateJ ? (mob ? `${jourSem(dateJ).slice(0, 3)}. ${dC(dateJ)}` : `Arctique et Antarctique · suivi du ${jourSem(dateJ)} ${dL(dateJ)}`) : mob ? '' : 'Glace de mer de l’Arctique et de l’Antarctique'}</p></div>`;
    // téléphone : la réponse tient en une ligne (le détail est dans la fiche) ; une alerte sur les données garde toute sa place
    const alerte = !J || !P || retard;
    const verdict = mob ? html`<p class=${'bq3-un' + (alerte ? ' bq3-unl' : '')} title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'bq3-p' + (pill ? pill.n : 0)}></i>${alerte && pill ? `${quoi} · ${pill.t}` : quoi.replace(' de glace,', ',').replace(' plus faible étendue pour', ' plus faible pour')}</p>`
      : html`<div class="bq3-vd"><b>${quoi}</b>${pill && html`<span class=${'bq3-pl bq3-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const EP = P && P.ep && P.ep.carte ? P.ep : null, epOn = cou === 'ep' && !!EP;
    const lecture = !epOn && G && glOk !== false ? html`<${F.Lecture} H=${H} pret=${glOk === true} lab=${k => dC(G.jours[k])}/>` : null;
    const swC = EP ? html`<div class="bq3-sc" role="group" aria-label="Ce que montre la carte">${[['ext', 'Étendue'], ['ep', EP.hors ? `Épaisseur au ${dC(EP.fin)}` : 'Épaisseur']].map(([k, t]) => html`<button type="button" aria-pressed=${(k === 'ep') === epOn} onClick=${() => setCou(k)}>${t}</button>`)}</div>` : null;
    const epSem = EP ? `semaine du ${dC(EP.debut)} au ${dC(EP.fin)}` : '';
    const epHors = EP && EP.hors ? ` · hors saison : ${id === 'N' ? 'mesurée d’octobre à avril' : 'mesurée d’avril à octobre'}, dernière mesure` : '';
    const legEp = EP ? html`<span class="bq3-ep">épaisseur<span><span class="bq3-epb">${EP.couleurs.map(c => html`<i style=${`background:${c}`}></i>`)}</span><span class="bq3-epl" aria-hidden="true">${EP.classes.map(v => html`<span>${fr(v)}</span>`)}</span></span>m</span><span>${epSem}${epHors}</span>` : null;
    const MB = P ? (P.bords || P.bord_jour ? 'du jour' : 'en ' + MOIS[(P.bord_mois || +(P.carte_date || P.date || '2000-01').slice(5, 7)) - 1]) : '';   // « du jour » : bord de chaque jour (19/12)
    const btBord = (cls = '') => html`<button type="button" class=${'bq3-bb ' + cls} aria-pressed=${bord} title=${bord ? 'Masquer le bord habituel' : 'Afficher le bord habituel'} onClick=${() => setBord(!bord)}><i class="bq3-g2"></i>bord habituel ${MB} (médiane 1981-2010)<span class="bq3-sw2"><i></i></span></button>`;
    const legende = html`<span><i class="bq3-g1"></i>glace : 15 → 100 % de la surface</span>${P && P.bord_mois !== null && (P.bord ? btBord() : html`<span><i class="bq3-g2"></i>bord habituel ${MB} (médiane 1981-2010)</span>`)}${mers.length > 0 && rep && html`<span><span class="bq3-g3">${[-60, -30, -15, 0, 15, 30].map(p => html`<i style=${`background:${coulPct(p)}`}></i>`)}</span>mers : moins ← → plus de glace que d’habitude</span>`}`;
    const nonDispo = msg => html`<div class="bq-fi"><p class="bq-lab">${J ? POLE[id].nom : 'Banquise'}</p><div class="bq-big"><b style="font-size:26px">Données indisponibles</b></div><div class="bq-na">${msg}</div><p class="bq-src">Source : Sea Ice Index, National Snow and Ice Data Center (NSIDC).</p></div>`;
    const fiche = !J ? nonDispo('Les données de la banquise ne se chargent pas : la source (NSIDC) ou notre calcul est en panne. Nouvel essai dans un moment.')
      : !P ? nonDispo(`Le NSIDC n’a pas fourni l’étendue de ${POLE[id].le} lors du dernier calcul (${J.maj ? `${paris(Date.parse(J.maj)).d} ${paris(Date.parse(J.maj)).m} à ${paris(Date.parse(J.maj)).h}${NB}h` : 'heure inconnue'}). Nouvel essai au prochain calcul.`)
      : mSel ? html`<${FicheMer} m=${mSel} P=${P} an=${an} retour=${() => setSel(null)}/>` : html`<${FichePole} id=${id} P=${P} J=${J} an=${an} etat=${etat}/>`;
    // bouton « calques » rangé avec les outils de zoom : masque ou affiche les repères (barré quand ils sont masqués)
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'bq3-ens', detail: 'les noms des mers et les repères' });
    // bouton « Bord habituel » rangé à côté (Étendue seulement, quand le trait existe) : même état que l'interrupteur de la légende
    const btBB = avecBB && html`<button type="button" class="bq3-ens emb-bd" aria-pressed=${bord} title=${`${bord ? 'Masquer' : 'Afficher'} le trait jaune du bord habituel ${MB} (médiane 1981-2010)`} onClick=${() => setBord(!bord)}><i aria-hidden="true"></i><span>Bord habituel</span></button>`;
    const vide = msg => html`<div class="bq3-vide" style=${`padding-right:${droite + 30}px;padding-top:${boite ? boite.b : 64}px;padding-bottom:${Hm - bas}px`}>${msg}</div>`;
    const carte = !P ? vide('Carte indisponible : pas de données pour le moment.') : !P.carte && !P.gl ? vide('Carte du jour indisponible : l’image de la glace n’a pas pu être lue au dernier calcul.')
      : html`<${Geste} key=${'g' + id + Hm + Wv} v0=${{ s: 1, x: 0, y: 0 }} borne=${borne} mob=${mob} outils=${outils} extra=${[btRep, btBB]}
          rendu=${V => html`<${CarteBq} P=${P} V=${V} url=${url} cad=${cad} W=${W} haut=${hautL} bas=${bas} occ=${occ} mob=${mob} sel=${sel} setSel=${setSel} Wc=${Wv} Hc=${Hm} enAnim=${enAnim} rep=${rep} bord=${bord && !epOn} H=${H} glOk=${glOk} setGlOk=${x => setGlP(o => ({ ...o, [id]: x }))} ep=${epOn}/>`}/>`;
    const haut = mob ? html`<section class="bq3 bq3-m" style="margin-top:-16px">
        <div class="bq3-map" style=${`height:${Hm}px`}>${carte}<div class="bq3-gr"></div><div class="bq3-top" ref=${topR}>${titre}${verdict}${swC}</div>
          <div class="bq3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="bq3-ti2" style=${`margin-top:-${TIROIR}px`}>${lecture}${epOn && html`<div class="bq3-lgep">${legEp}</div>`}${fiche}${P && P.carte && !epOn && html`<p class="bq3-lgm">Sur la carte : glace du bleu (15 %) au blanc (100 %)${bord ? ' · trait jaune, bord habituel du mois (médiane 1981-2010)' : ''}${mers.length && rep ? ' · points, les mers (rouge : moins de glace que d’habitude, bleu : plus) ; touchez-en une pour son détail' : ''}. Crédit : Sea Ice Index, NSIDC.${P.bord && P.bord_mois !== null ? html` ${btBord('bq3-bbm')}` : ''}</p>`}</div></section>`
      : html`<section class="bq3 bq3-d" style="margin-top:-22px">
        <div class="bq3-map" style=${`height:${Hm}px`}>${carte}<div class="bq3-gr"></div>
          <div class="bq3-top" ref=${topR}>${titre}${verdict}${sw}${swC}</div>
          <aside class=${'bq3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="banquise"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="banquise"/>`}
          ${P && P.carte && html`<div class="bq3-sb"><div class="bq3-lg">${epOn ? legEp : legende}<span class="bq3-cr">${epOn ? 'Crédit : CS2SMOS, AWI' : 'Crédit : Sea Ice Index, NSIDC'}</span></div>${lecture}</div>`}</div></section>`;
    if (!J || !P) return html`<main class="stp"><div class="st-in">${haut}${J && html`<${StComp} q=${comprendre(id, P, J)}/>`}</div>${J && J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;

    // ---------- la saison en chiffres ----------
    const ex = P.extremes || {}, eMax = ex.max && ex.max.dernier, eMin = ex.min && ex.min.dernier;
    const chiffres = [{ l: `Étendue du ${dm}`, v: Mk(P.v), s: 'moyenne sur 5 jours' },
      { l: 'Écart à la moyenne 1981-2010', v: ok(P.a) ? `${sg(P.a)}${kmM(P.a)}` : '—', c: ok(P.a) ? (P.a < 0 ? ROUGE : BLEU) : null, s: [pc(P.pct), ok(P.normale) ? `moyenne : ${M2(P.normale)}${NB}M` : ''].filter(Boolean).join(' · ') },
      rg[0] && { l: `Rang pour un ${dm}`, v: html`${rangT(rg[0], rg[1])} plus faible`, c: rg[0] <= 3 ? ROUGE : null, s: `sur ${rg[1]} ans de mesures, depuis 1979` },
      P.record && ok(P.record.v) && { l: rg[0] === 1 ? 'Ancien record bas pour la date' : 'Record bas pour la date', v: Mk(P.record.v), s: rg[0] === 1 ? `en ${P.record.an} : battu cette année` : `en ${P.record.an}` },
      eMax && { l: `Dernier maximum${eMax.prov ? ' (provisoire)' : ''}`, v: Mk(eMax.v), c: eMax.rang && eMax.rang[0] <= 3 ? ROUGE : null, s: `${dL(eMax.date)}${eMax.rang ? ` · ${rangT(eMax.rang[0], eMax.rang[1], false)} plus faible sur ${eMax.rang[1]}` : ''}` },
      eMin && { l: `Dernier minimum${eMin.prov ? ' (provisoire)' : ''}`, v: Mk(eMin.v), c: eMin.rang && eMin.rang[0] <= 3 ? ROUGE : null, s: `${dL(eMin.date)}${eMin.rang ? ` · ${rangT(eMin.rang[0], eMin.rang[1], false)} plus faible sur ${eMin.rang[1]}` : ''}` }].filter(Boolean);
    const T = J.total, Ns = PS.N, Ss = PS.S;
    const ecart = (a, p) => ok(a) ? html`<span class="bq-ec"><b style=${`color:${Math.abs(a) < .005 ? '#5B6680' : a < 0 ? ROUGE : BLEU}`}>${Math.abs(a) < .005 ? '' : sg(a)}${M2(Math.abs(a))}</b>${!mob && ok(p) && html`<span class="bq-ecw"><i style=${`${p < 0 ? `right:50%` : 'left:50%'};width:${Math.min(50, Math.abs(p) * 1.6)}%;background:${p < 0 ? ROUGE : BLEU}`}></i></span>`}<span class="bq-mu">${pc(p)}</span></span>` : '—';
    const lignePole = (nom, q) => q ? html`<tr><td>${nom}</td><td>${M2(q.v)}</td><td>${M2(q.normale)}</td><td>${ecart(q.a, q.pct)}</td><td>${q.rang ? `${rangT(q.rang[0], q.rang[1])}${NB}/${NB}${q.rang[1]}` : '—'}</td></tr>` : html`<tr><td>${nom}</td><td colspan="4" style="text-align:right;color:#8A4B00">données indisponibles</td></tr>`;
    const deuxPoles = html`<table class="bq-poles"><thead><tr><th>Le ${dm}</th><th>${mob ? 'M km²' : 'Étendue (M km²)'}</th><th>${mob ? 'Moy.' : 'Moyenne 1981-2010'}</th><th>Écart</th><th>${mob ? 'Rang' : 'Rang (le plus faible = 1)'}</th></tr></thead><tbody>
      ${lignePole('Arctique', Ns)}${lignePole('Antarctique', Ss)}${T ? lignePole('Les deux pôles', T) : html`<tr><td>Les deux pôles</td><td colspan="4" style="text-align:right;color:#8A4B00">indisponible (il faut les deux pôles au même jour)</td></tr>`}</tbody></table>`;
    // ---------- comparé aux normales : l'année jour par jour ----------
    const c = P.courbe, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [];
    const cmp = comp || [c && c.rec_an, an - 1].filter((y, k, a) => y && ys.includes(y) && a.indexOf(y) === k);
    // ---------- mer par mer ----------
    const tri = mers.slice().sort((a, b) => (ok(a.pct) ? a.pct : 1e9) - (ok(b.pct) ? b.pct : 1e9));
    const choisir = m => { setSel(m.id); const e = document.querySelector('.bq3'); e && e.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const nomMer = m => html`<button type="button" class="st-lk" onClick=${() => choisir(m)}>${m.nom}</button>`;
    const lignesM = tri.map(m => [nomMer(m), kmM(m.v), kmM(m.n), ok(m.pct) ? ecart(m.a, m.pct) : html`<span class="bq-mu">peu de glace d’habitude</span>`, m.rang ? `${rangT(m.rang[0], m.rang[1])} / ${m.rang[1]}` : m.plein ? html`<span class="bq-mu">entièrement gelée</span>` : '—', ok(m.d) ? `${sg(m.d)}${km(m.d)}` : '—']);
    // ---------- maximum et minimum de chaque année (calculés sur la moyenne 5 jours, pas sur la courbe allégée) ----------
    const X = ex[ext], data = X ? X.ans.map(a => [a[0], a[1]]) : [], recA = X && X.bas ? X.bas.an : null, lo = ext === 'min' || !data.length ? 0 : Math.max(0, Math.floor(Math.min(...data.map(d => d[1])) - 1)), hi = data.length ? Math.ceil(Math.max(...data.map(d => d[1])) + .5) : 1;
    const coulAn = (a, val, k) => a === an ? ORANGE : a === recA ? ROUGE : `hsl(${214 - 4 * k / Math.max(1, data.length - 1) * 10},${45 + 20 * k / Math.max(1, data.length)}%,${68 - 30 * k / Math.max(1, data.length)}%)`;
    const blocExt = X && data.length > 4 && html`<${StBloc} titre=${ext === 'min' ? 'Le minimum de chaque année' : 'Le maximum de chaque année'} sous=${`Plus ${ext === 'min' ? 'petite' : 'grande'} étendue de l’année (moyenne 5 jours), en millions de km²${lo > 0 ? ` (axe à partir de ${lo})` : ''} · record bas : ${X.bas.v ? `${M2(X.bas.v)} en ${X.bas.an}` : '—'}${X.dernier && ok(X.dernier.normale) ? ` · en pointillés, la moyenne 1981-2010 (${M2(X.dernier.normale)})` : ''}`}
        droite=${html`<span class="bq-tg" role="group" aria-label="Maximum ou minimum">${[['max', 'Maximum'], ['min', 'Minimum']].map(([k, t]) => html`<button type="button" aria-pressed=${ext === k} onClick=${() => setExt(k)}>${t}</button>`)}</span>`}>
        <${StBarres} data=${data} mob=${mob} lo=${lo} hi=${hi} pas=${hi - lo > 8 ? 2 : 1} fmt=${(v_, ax) => ax ? String(v_) : Mk(v_)} coul=${coulAn} ligne=${X.dernier && ok(X.dernier.normale) ? { v: X.dernier.normale, label: 'moyenne 1981-2010', coul: '#13224A' } : null}/>
        <p class="bq-cred">Calcul Embellie sur les données quotidiennes du NSIDC (Sea Ice Index). ${an} en orange${X.dernier && X.dernier.prov ? ' (provisoire)' : ''}, record bas en rouge.</p></${StBloc}>`;
    // ---------- épaisseur de la glace (prototype CS2SMOS, AWI) : chiffres de la dernière semaine et courbes par saison ----------
    const EPg = P.ep && P.ep.series ? P.ep : null;
    const km3 = v => fr(String(Math.round(+v * 10) * 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);   // milliers de km³ → « 10 700 »
    const blocEp = EPg && (() => {
      const m = epM === 'moy' ? 1 : 2, unit = m === 1 ? 'm' : 'milliers de km³', fmtv = v => m === 1 ? `${fr((+v).toFixed(2))}${NB}m` : `${km3(v)}${NB}km³`;
      const ecartTxt = (v, r) => ok(v) && ok(r) ? `${v - r >= 0 ? '+' : '−'}${fr(Math.abs(v - r).toFixed(2))}${NB}m (${pc((v - r) / r * 100)})` : '—';
      const items = [{ l: `Épaisseur moyenne, ${dC(EPg.debut)} – ${dC(EPg.fin)}`, v: ok(EPg.moy) ? `${fr((+EPg.moy).toFixed(2))}${NB}m` : '—', s: EPg.hors ? 'dernière mesure de la saison' : 'moyenne sur 7 jours, glace d’au moins 15 %' },
        { l: 'Volume de glace', v: ok(EPg.vol) ? `${km3(EPg.vol)}${NB}km³` : '—', s: 'épaisseur × surface couverte' },
        ok(EPg.ref_moy) && { l: 'Écart à 2010-2019, même date', v: ecartTxt(EPg.moy, EPg.ref_moy), c: EPg.moy < EPg.ref_moy ? ROUGE : BLEU, s: `moyenne 2010-2019 : ${fr((+EPg.ref_moy).toFixed(2))}${NB}m` },
        ok(EPg.prec_moy) && { l: `Comparé à la saison ${EPg.prec}`, v: ecartTxt(EPg.moy, EPg.prec_moy), c: EPg.moy < EPg.prec_moy ? ROUGE : BLEU, s: `${fr((+EPg.prec_moy).toFixed(2))}${NB}m à la même date` },
        EPg.rang && (EPg.rang[0] <= EPg.rang[1] / 2 ? { l: 'Rang à cette date', v: html`${rangT(EPg.rang[0], EPg.rang[1])} plus mince`, c: EPg.rang[0] <= 3 ? ROUGE : null, s: `sur ${EPg.rang[1]} saisons mesurées, depuis ${id === 'N' ? '2010' : '2011'}` }
          : { l: 'Rang à cette date', v: html`${rangT(EPg.rang[1] - EPg.rang[0] + 1, EPg.rang[1])} plus épaisse`, c: BLEU, s: `sur ${EPg.rang[1]} saisons mesurées, depuis ${id === 'N' ? '2010' : '2011'}` })].filter(Boolean);
      const libs = Object.keys(EPg.series).sort(), cour = EPg.saison;
      const Wc = mob ? 360 : 760, Hc = mob ? 230 : 280, g = 34, dr = 12, ht = 12, bs = 26, X = j => g + j / 182 * (Wc - g - dr);
      const tous = libs.flatMap(k => EPg.series[k].map(q => q[m])), lo = Math.max(0, Math.floor(Math.min(...tous) * (m === 1 ? 4 : 1)) / (m === 1 ? 4 : 1)), hi = Math.ceil(Math.max(...tous) * (m === 1 ? 4 : 1)) / (m === 1 ? 4 : 1);
      const Y = v => ht + (1 - (v - lo) / Math.max(1e-6, hi - lo)) * (Hc - ht - bs), pas = m === 1 ? (hi - lo > 2 ? .5 : .25) : (hi - lo > 12 ? 4 : 2);
      const ligne = k => EPg.series[k].map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[m]).toFixed(1)}`).join('');
      const MS = Array.from({ length: 7 }, (_, i) => (EPg.deb_mois - 1 + i) % 12);
      const yt = []; for (let v = lo; v <= hi + 1e-9; v += pas) yt.push(v);
      const svg = html`<svg class="bq-epc" viewBox=${`0 0 ${Wc} ${Hc}`} role="img" aria-label=${`${m === 1 ? 'Épaisseur moyenne' : 'Volume'} de la glace ${POLE[id].autour}, saison par saison depuis 2010`}>
        ${yt.map(v => html`<line x1=${g} x2=${Wc - dr} y1=${Y(v)} y2=${Y(v)} stroke="#E8E4DA"/><text x=${g - 6} y=${Y(v) + 4} text-anchor="end">${m === 1 ? fr(v.toFixed(v % 1 ? 2 : 0)) : fr(String(v))}</text>`)}
        ${MS.map((mo, i) => { const j = i === 0 ? 0 : 17 + (i - 1) * 30.4; return html`<text x=${X(Math.min(176, j + (i === 0 ? 4 : 15)))} y=${Hc - 8} text-anchor="middle">${MOISC[mo]}</text>`; })}
        ${libs.filter(k => k !== cour && k !== EPg.prec).map(k => html`<path d=${ligne(k)} fill="none" stroke="#B9C6DA" stroke-width="1.2"/>`)}
        ${EPg.series[EPg.prec] && html`<path d=${ligne(EPg.prec)} fill="none" stroke=${BLEU} stroke-width="1.8"/>`}
        ${EPg.series[cour] && html`<path d=${ligne(cour)} fill="none" stroke=${ORANGE} stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`}
      </svg>`;
      return html`<${StBloc} titre=${`${POLE[id].Le} : l’épaisseur de la glace`} sous=${`Mesurée par satellite ${id === 'N' ? 'd’octobre à avril' : 'd’avril à octobre'} (la fonte fausse la mesure le reste de l’année) · semaine du ${dL(EPg.debut)} au ${dL(EPg.fin)}`}
          droite=${html`<span class="bq-tg" role="group" aria-label="Épaisseur ou volume">${[['moy', 'Épaisseur'], ['vol', 'Volume']].map(([k, t]) => html`<button type="button" aria-pressed=${epM === k} onClick=${() => setEpM(k)}>${t}</button>`)}</span>`}>
        <${StChiffres} items=${items}/>
        <p class="bq-lab" style="margin-top:18px">${m === 1 ? 'Épaisseur moyenne, en mètres' : 'Volume de glace, en milliers de km³'}, saison par saison</p>${svg}
        <p class="bq-epk"><span><i style=${`background:${ORANGE}`}></i>saison ${cour}</span>${EPg.series[EPg.prec] && html`<span><i style=${`background:${BLEU}`}></i>saison ${EPg.prec}</span>`}<span><i style="background:#B9C6DA"></i>saisons depuis ${libs[0] ? libs[0].slice(0, 4) : '2010'} (un point par mois)</span></p>
        <p class="bq-cred">Calcul Embellie sur CS2SMOS (Alfred-Wegener-Institut, données CryoSat-2, Sentinel-3 et SMOS de l’ESA). Unité : ${unit}.</p></${StBloc}>`;
    })();
    const osiTxt = ['N', 'S'].map(k => PS[k] && PS[k].osisaf && ok(PS[k].osisaf.v) ? null : POLE[k].nom).filter(Boolean);

    return html`<main class="stp"><div class="st-in">${haut}
      <${StBloc} titre=${`${POLE[id].Le} : la saison en chiffres`} sous=${`Données du ${dL(P.date)} · étendue de la glace de mer en millions de km²`}><${StChiffres} items=${chiffres}/>
        <p class="bq-lab" style="margin-top:18px">Les deux pôles, le même jour</p>${deuxPoles}</${StBloc}>
      ${blocEp}
      ${c && c.clim && c.y && html`<section class="st-bloc st-an"><${SvAnnee} titre="Comparé aux normales, jour par jour" c=${c} an=${an} fmt=${(x, ax) => ax ? fr(+(+x).toFixed(1)) : Mk(x)} unite="Étendue de la glace" mob=${mob} comp=${cmp} setComp=${setComp} noms=${c.rec_an ? { [c.rec_an]: 'record bas' } : {}}
        sous=${`Étendue de la glace ${POLE[id].autour}, en millions de km², une ligne par année depuis ${ys[0] || 1979} · en pointillés, la moyenne 1981-2010 et le record bas de chaque jour`}/><p class="bq-cred">Crédit : Sea Ice Index, National Snow and Ice Data Center.</p></section>`}
      ${mers.length > 0 ? html`<${StBloc} titre="Mer par mer" sous=${`Les ${mers.length} régions du NSIDC, de la plus en retard à la plus en avance · étendue le ${dm} (moyenne 5 jours) · touchez une mer pour la voir sur la carte`}>
          <${StTab} tetes=${['Mer', `Le ${dC(P.date)}`, 'Moyenne 1981-2010', 'Écart', 'Rang (date)', 'En un jour']} al=${['l', 'r', 'r', 'r', 'r', 'r']} lignes=${lignesM}/></${StBloc}>`
        : html`<${StBloc} titre="Mer par mer" sous="Régions du NSIDC"><div class="bq-na">Détail par mer : données indisponibles (le classeur des régions du NSIDC n’a pas pu être lu au dernier calcul).</div></${StBloc}>`}
      ${blocExt}
      ${osiTxt.length > 0 && html`<${StBloc} titre="Second avis : OSI SAF"><div class="bq-na">OSI SAF (EUMETSAT) : données indisponibles pour ${osiTxt.join(' et ').replace('Arctique', 'l’Arctique').replace('Antarctique', 'l’Antarctique')} au dernier calcul. Les chiffres de la page viennent du NSIDC.</div></${StBloc}>`}
      <${StComp} q=${comprendre(id, P, J)}/>
      </div>${J.sources && html`<footer class="oc-src">${J.sources} Crédit : Sea Ice Index, National Snow and Ice Data Center ; EUMETSAT OSI SAF.${J.ep_sources ? ' ' + J.ep_sources : ''}</footer>`}</main>`;
  };
};
