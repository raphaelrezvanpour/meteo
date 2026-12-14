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
  const jourSem = iso => paris(Date.parse(iso + 'T12:00:00Z')).j;
  const ROUGE = '#C4322B', BLEU = '#2563C9', ORANGE = '#E0700F';
  // couleur d'une mer selon son écart à la moyenne 1981-2010 (en %) : rouge = moins de glace, bleu = plus
  const coulPct = p => !ok(p) ? '#9AA3B5' : p <= -50 ? '#8E1B2E' : p <= -25 ? '#C4322B' : p <= -10 ? '#EE8A5B' : p < 10 ? '#D5DAE3' : p < 25 ? '#86B6EA' : '#2E6FD0';
  const POLE = { N: { nom: 'Arctique', le: 'l’Arctique', Le: 'L’Arctique', autour: 'autour du pôle Nord' }, S: { nom: 'Antarctique', le: 'l’Antarctique', Le: 'L’Antarctique', autour: 'autour de l’Antarctique' } };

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
.bq3-sb .sv-lec{margin-left:auto;background:transparent;padding:6px max(16px,calc((100vw - 1240px)/2)) 6px 10px;width:400px;flex:none;border-radius:0;box-sizing:border-box}
.bq3-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;width:22px;height:22px;display:flex;align-items:center;justify-content:center;z-index:2}.bq3-mk i{display:block;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 3px rgba(9,23,48,.55)}.bq3-mk[aria-pressed=true] i{width:16px;height:16px;box-shadow:0 0 0 5px rgba(255,255,255,.35)}
.bq3-lab{position:absolute;white-space:nowrap;pointer-events:none;font:600 12.5px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 8px rgba(9,23,48,.9);z-index:2}.bq3-lab em{font-style:normal;font-weight:700}.bq3-lab.bq3-t{font-weight:500;font-size:11.5px;color:#AEBBD0;letter-spacing:.02em}.bq3-lab.bq3-on{background:rgba(14,26,51,.88);border-radius:7px;padding:2px 7px;text-shadow:none}
.bq3-vide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#AEBBD0;font-size:14px;text-align:center;padding:0 30px}
.bq3-m .bq3-top{position:absolute;z-index:3;left:14px;right:14px;top:14px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}.bq3-m .bq3-ti h1{font-size:28px}.bq3-m .bq3-ti p{font-size:12.5px;margin-top:3px}.bq3-m .bq3-vd b{font-size:16.5px}.bq3-m .bq3-gr{height:230px}
.bq3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.bq3-bas::-webkit-scrollbar{display:none}.bq3-m .bq3-sw{flex-wrap:nowrap}.bq3-m .bq3-sw button{flex:none;height:42px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.bq3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.bq3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.bq3-lgm{margin:0;padding:8px 16px 0;font-size:11.5px;color:#5B6680;line-height:1.45}.bq3-ti2 .sv-lec{margin:8px 12px 0;border-radius:10px}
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
      <div class="bq-big"><b>${Mk(P.v)}</b><span>de glace de mer</span></div>
      ${badge && html`<span class=${'bq-bd ' + badge[0]}><i></i>${badge[1]}</span>`}
      ${P.phrase && html`<p class="bq-ph">${EMP(P.phrase)}</p>`}
      <dl class="bq-dl">
        <div><dt>Depuis hier</dt><dd style=${ok(P.d) ? `color:${P.d >= 0 ? BLEU : ROUGE}` : ''}>${ok(P.d) ? `${sg(P.d)}${km(P.d)}` : '—'}<small>${ok(P.d) ? (P.d >= 0 ? 'la glace grandit' : 'la glace recule') : ''}</small></dd></div>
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
        <div><dt>Depuis hier</dt><dd>${ok(m.d) ? `${sg(m.d)}${km(m.d)}` : '—'}</dd></div>
        <div><dt>Rang pour la date</dt><dd>${rg ? html`${rangT(rg[0], rg[1])} plus faible<small>sur ${rg[1]} ans${m.rec && rg[0] > 1 ? ` · record ${m.rec.an}` : ''}</small>` : m.plein ? html`—<small>mer entièrement gelée, comme presque chaque année à cette date</small>` : '—'}</dd></div>
      </dl>
      ${c.y && html`<div><p class="bq-lab" style="margin-bottom:4px">L’année ${an}</p><${Mini} series=${sr} x0=${0} x1=${364} fmt=${(v, ax) => ax ? (v >= .1 ? M2(v, 1) + ' M' : v <= 0 ? '0' : ent(v * 1e3) + ' 000') : kmM(v)} lab=${`Étendue de la glace en ${m.nom} en ${an}, comparée à ${an - 1} et à la moyenne 1981-2010`}/></div>`}
      <p class="bq-src">Étendue de la région « ${m.nom} » du NSIDC (moyenne sur 5 jours). Crédit : Sea Ice Index, National Snow and Ice Data Center.</p>
    </div>`;
  }

  // étiquettes sans chevauchement : obstacles {b: [x0, y0, x1, y1]} posés d'abord, puis étiquettes {x, y (ligne de base), t, f, ancre, p, dys} de la plus prioritaire à la moins
  const place = (L, W, bas) => { const pris = L.filter(l => l.b).map(l => l.b), out = [];
    L.filter(l => !l.b).sort((a, b) => b.p - a.p).forEach(l => { const w = String(l.t).length * l.f * .56;
      // d'abord du côté prévu, puis de l'autre côté du point (l.alt), en montant ou descendant d'une ligne
      const essais = [[l.x, l.ancre || 'middle'], ...(l.alt ? [l.alt] : [])].flatMap(([x, an]) => (l.dys || [0]).map(dy => [x, an, dy]));
      for (const [x, an, dy] of essais) { const y = l.y + dy, x0 = an === 'start' ? x : an === 'end' ? x - w : x - w / 2, b = [x0 - 2, y - l.f * .85, x0 + w + 2, y + l.f * .3];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > bas) continue;
        if (!pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) { pris.push(b); out.push({ ...l, x, ancre: an, y }); break; } } });
    return out; };
  // la carte du pôle : image carrée (projection polaire), mers cliquables par-dessus, étiquettes sans chevauchement
  function Carte({ P, url, Hm, Wv, mob, sel, setSel, ia, na, anims, haut, bas, droite, boite }) {
    if (!P || !P.carte) return html`<div class="bq3-vide" style=${`padding-right:${droite + 30}px;padding-top:${boite ? boite.b : haut}px;padding-bottom:${bas}px`}>${P ? 'Carte du jour indisponible : l’image de la glace n’a pas pu être lue au dernier calcul.' : 'Carte indisponible : pas de données pour le moment.'}</div>`;
    // le titre couvre le haut à gauche : sur ordinateur, carte décalée vers la droite et un peu vers le bas ; sur mobile, centrée entre le titre et le tiroir
    const Wa = Wv - droite, bh = boite ? boite.b : haut, Hv = Hm - bh - bas;
    const S = Math.round(mob ? Math.max(Wv * 1.22, Hv * 1.6) : Math.min(Hm * 1.02, Wa * 1.1));
    const cx = mob ? Wv / 2 : Wa / 2 + 100, cy = mob ? bh + Hv / 2 + 6 : (Hm - bas) / 2 + 40, l = cx - S / 2, t = cy - S / 2;
    const enAnim = na > 1 && ia < na - 1, src = enAnim ? url(anims[ia]) : url(P.carte_hd || P.carte);
    const RB = boite ? boite.R : [[0, 0, mob ? Wv : 600, mob ? haut : 250]];
    const px = e => [l + e.x / 100 * S, t + e.y / 100 * S], dedans = ([x, y]) => x > 8 && x < Wa - 8 && y > 12 && y < Hm - bas - 6 && !RB.some(q => x > q[0] - 10 && x < q[2] + 10 && y > q[1] - 10 && y < q[3] + 10);
    const mers = enAnim ? [] : (P.mers || []).filter(m => ok(m.x)).map(m => ({ m, p: px(m) })).filter(o => dedans(o.p));
    const txt = m => m.plein && (!ok(m.pct) || Math.abs(m.pct) < 10) ? 'gelée' : ok(m.pct) ? pc(m.pct) : '';
    const labs = place([
      ...RB.map(q => ({ k: 'x', b: [q[0] - 6, q[1] - 6, q[2] + 6, q[3] + 6] })),
      ...mers.map(({ p }) => ({ k: 'x', b: [p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9] })),
      ...mers.filter(({ m }) => !mob || sel === m.id || (ok(m.pct) && Math.abs(m.pct) >= 10)).map(({ m, p }) => ({ k: 'm', m, x: p[0] > Wa * .62 ? p[0] - 13 : p[0] + 13, y: p[1] + 4, t: `${m.nom} ${txt(m)}`, f: mob ? 12 : 12.5, ancre: p[0] > Wa * .62 ? 'end' : 'start', alt: p[0] > Wa * .62 ? [p[0] + 13, 'start'] : [p[0] - 13, 'end'], p: (sel === m.id ? 99 : 0) + (ok(m.pct) ? Math.min(40, Math.abs(m.pct) / 2.5) : 0) + 5, dys: [0, -15, 15] })),
      ...(enAnim ? [] : (P.etiq || []).filter(e => e.type !== 'pole').map(e => { const p = px(e); return dedans(p) ? { k: 't', x: p[0], y: p[1], t: e.nom, f: 11.5, p: 1 } : null; }).filter(Boolean))
    ], Wa, Hm - bas - 4);
    return html`<img class="bq3-img" src=${src} alt=${`Carte de la glace de mer ${POLE[P.id].autour}${enAnim ? `, le ${bqDate(anims[ia])}` : ''}, avec le bord habituel en trait jaune`} style=${`left:${l.toFixed(0)}px;top:${t.toFixed(0)}px;width:${S}px;height:${S}px`}/>
      ${labs.map(e => e.k === 't' ? html`<span class="bq3-lab bq3-t" style=${`left:${e.x.toFixed(0)}px;top:${(e.y - 11).toFixed(0)}px;transform:translateX(-50%)`}>${e.t}</span>`
        : html`<span class=${'bq3-lab' + (sel === e.m.id ? ' bq3-on' : '')} style=${`left:${e.x.toFixed(0)}px;top:${(e.y - (sel === e.m.id ? 13 : 12)).toFixed(0)}px${e.ancre === 'end' ? ';transform:translateX(-100%)' : ''}`}>${e.m.nom}${txt(e.m) && html` <em style=${`color:${ok(e.m.pct) && e.m.pct <= -10 ? '#FF9B85' : ok(e.m.pct) && e.m.pct >= 10 ? '#9CC8FF' : '#E6EAF0'}`}>${txt(e.m)}</em>`}</span>`)}
      ${mers.map(({ m, p }) => html`<button type="button" class="bq3-mk" style=${`left:${p[0].toFixed(0)}px;top:${p[1].toFixed(0)}px`} aria-pressed=${sel === m.id} onClick=${() => setSel(sel === m.id ? null : m.id)} aria-label=${`${m.nom} : ${kmM(m.v)} de glace${ok(m.pct) ? `, ${pc(m.pct)} par rapport à la moyenne` : ''}`}><i style=${`background:${coulPct(m.pct)}`}></i></button>`)}`;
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
    // rectangles occupés par le titre, la réponse, la pastille et les boutons (texte réel, pas la largeur du bloc) : les mers ne se posent pas dessous
    useEffect(() => { const e = topR.current; if (!e) return; const mp = e.parentElement.getBoundingClientRect(), R = [];
      [...e.children].forEach(k => [...(k.children.length ? k.children : [k])].forEach(z => { const g = document.createRange(); g.selectNodeContents(z); const u = z.tagName === 'BUTTON' || z.tagName === 'SPAN' ? z.getBoundingClientRect() : g.getBoundingClientRect();
        if (u.width > 0) R.push([u.left - mp.left, u.top - mp.top, u.right - mp.left, u.bottom - mp.top].map(Math.round)); }));
      const cle = JSON.stringify(R); if (cle !== JSON.stringify(boite && boite.R)) setBoite({ R, b: Math.max(0, ...R.map(q => q[3])) }); });
    const [, setPolice] = useState(0);
    useEffect(() => { document.fonts && document.fonts.ready.then(() => setPolice(1)); const f = () => setPolice(x => x + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);   // police chargée ou fenêtre changée : on remesure le titre
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [h, setH] = useState('N'), [sel, setSel] = useState(null), [comp, setComp] = useState(null), [i, setI] = useState(-1), [auto, setAuto] = useState(0), [ext, setExt] = useState('min');
    useEffect(() => { css(); const t0 = document.title; document.title = 'Banquise · Embellie'; document.body.classList.add('ocean'); E.charge('banquise').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    useEffect(() => { setSel(null); setI(-1); setComp(null); setExt(h === 'N' ? 'min' : 'max'); }, [h]);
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
    // ---------- haut de page : carte plein cadre, titre posé dessus, fiche à droite (tiroir sur mobile) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const Hm = mob ? Math.round(Math.min(640, Math.max(500, innerHeight * .7))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const TIROIR = 64, hautT = mob ? 150 : 0, bas = mob ? TIROIR + 58 : 44, droite = mob ? 0 : 420;
    const anims = P ? (P.anim || []).filter(Boolean) : [], na = anims.length, ia = i < 0 || i >= na ? na - 1 : i;
    const mers = P ? (P.mers || []) : [], mSel = mers.find(m => m.id === sel);
    const sw = html`<div class="bq3-sw" role="group" aria-label="Choisir le pôle">${['N', 'S'].map(k => html`<button type="button" aria-pressed=${k === id} onClick=${() => setH(k)}>${POLE[k].nom}<em>${PS[k] && ok(PS[k].v) ? Mk(PS[k].v) : 'indisponible'}</em></button>`)}</div>`;
    const titre = html`<div class="bq3-ti"><h1>Banquise</h1><p>${dateJ ? (mob ? `Arctique et Antarctique · ${dC(dateJ)} ${an}` : `Arctique et Antarctique · suivi du ${jourSem(dateJ)} ${dL(dateJ)}`) : 'Glace de mer de l’Arctique et de l’Antarctique'}</p></div>`;
    const verdict = html`<div class="bq3-vd"><b>${quoi}</b>${pill && html`<span class=${'bq3-pl bq3-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const lecture = P && na > 1 ? html`<${SvLecture} n=${na} i=${ia} setI=${setI} lab=${k => bqDate(anims[k])} auto=${auto}/>` : null;
    const legende = html`<span><i class="bq3-g1"></i>glace : 15 → 100 % de la surface</span>${P && P.bord_mois !== null && html`<span><i class="bq3-g2"></i>bord habituel en ${MOIS[(P.bord_mois || +(P.carte_date || P.date || '2000-01').slice(5, 7)) - 1]} (médiane 1981-2010)</span>`}${mers.length > 0 && html`<span><span class="bq3-g3">${[-60, -30, -15, 0, 15, 30].map(p => html`<i style=${`background:${coulPct(p)}`}></i>`)}</span>mers : moins ← → plus de glace que d’habitude</span>`}`;
    const nonDispo = msg => html`<div class="bq-fi"><p class="bq-lab">${J ? POLE[id].nom : 'Banquise'}</p><div class="bq-big"><b style="font-size:26px">Données indisponibles</b></div><div class="bq-na">${msg}</div><p class="bq-src">Source : Sea Ice Index, National Snow and Ice Data Center (NSIDC).</p></div>`;
    const fiche = !J ? nonDispo('Les données de la banquise ne se chargent pas : la source (NSIDC) ou notre calcul est en panne. Nouvel essai dans un moment.')
      : !P ? nonDispo(`Le NSIDC n’a pas fourni l’étendue de ${POLE[id].le} lors du dernier calcul (${J.maj ? `${paris(Date.parse(J.maj)).d} ${paris(Date.parse(J.maj)).m} à ${paris(Date.parse(J.maj)).h}${NB}h` : 'heure inconnue'}). Nouvel essai au prochain calcul.`)
      : mSel ? html`<${FicheMer} m=${mSel} P=${P} an=${an} retour=${() => setSel(null)}/>` : html`<${FichePole} id=${id} P=${P} J=${J} an=${an} etat=${etat}/>`;
    const carte = html`<${Carte} P=${P} url=${url} Hm=${Hm} Wv=${Wv} mob=${mob} sel=${sel} setSel=${setSel} ia=${ia} na=${na} anims=${anims} haut=${hautT} bas=${bas} droite=${droite} boite=${boite}/>`;
    const haut = mob ? html`<section class="bq3 bq3-m" style="margin-top:-16px">
        <div class="bq3-map" style=${`height:${Hm}px`}>${carte}<div class="bq3-gr"></div><div class="bq3-top" ref=${topR}>${titre}${verdict}</div>
          <div class="bq3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="bq3-ti2" style=${`margin-top:-${TIROIR}px`}>${P && P.carte && html`<p class="bq3-lgm">Glace : du bleu (15 %) au blanc (100 %) · trait jaune : bord habituel${mers.length ? ' · touchez une mer pour son détail' : ''}</p>`}${lecture}${fiche}</div></section>`
      : html`<section class="bq3 bq3-d" style="margin-top:-22px">
        <div class="bq3-map" style=${`height:${Hm}px`}>${carte}<div class="bq3-gr"></div>
          <div class="bq3-top" ref=${topR}>${titre}${verdict}${sw}</div>
          <aside class="bq3-pn">${fiche}</aside>
          ${P && P.carte && html`<div class="bq3-sb"><div class="bq3-lg">${legende}<span class="bq3-cr">Crédit : Sea Ice Index, NSIDC</span></div>${lecture}</div>`}</div></section>`;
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
    const osiTxt = ['N', 'S'].map(k => PS[k] && PS[k].osisaf && ok(PS[k].osisaf.v) ? null : POLE[k].nom).filter(Boolean);

    return html`<main class="stp"><div class="st-in">${haut}
      <${StBloc} titre=${`${POLE[id].Le} : la saison en chiffres`} sous=${`Données du ${dL(P.date)} · étendue de la glace de mer en millions de km²`}><${StChiffres} items=${chiffres}/>
        <p class="bq-lab" style="margin-top:18px">Les deux pôles, le même jour</p>${deuxPoles}</${StBloc}>
      ${c && c.clim && c.y && html`<section class="st-bloc st-an"><${SvAnnee} titre="Comparé aux normales, jour par jour" c=${c} an=${an} fmt=${(x, ax) => ax ? fr(+(+x).toFixed(1)) : Mk(x)} unite="Étendue de la glace" mob=${mob} comp=${cmp} setComp=${setComp} noms=${c.rec_an ? { [c.rec_an]: 'record bas' } : {}}
        sous=${`Étendue de la glace ${POLE[id].autour}, en millions de km², une ligne par année depuis ${ys[0] || 1979} · en pointillés, la moyenne 1981-2010 et le record bas de chaque jour`}/><p class="bq-cred">Crédit : Sea Ice Index, National Snow and Ice Data Center.</p></section>`}
      ${mers.length > 0 ? html`<${StBloc} titre="Mer par mer" sous=${`Les ${mers.length} régions du NSIDC, de la plus en retard à la plus en avance · étendue le ${dm} (moyenne 5 jours) · touchez une mer pour la voir sur la carte`}>
          <${StTab} tetes=${['Mer', 'Aujourd’hui', 'Moyenne 1981-2010', 'Écart', 'Rang (date)', 'Depuis hier']} al=${['l', 'r', 'r', 'r', 'r', 'r']} lignes=${lignesM}/></${StBloc}>`
        : html`<${StBloc} titre="Mer par mer" sous="Régions du NSIDC"><div class="bq-na">Détail par mer : données indisponibles (le classeur des régions du NSIDC n’a pas pu être lu au dernier calcul).</div></${StBloc}>`}
      ${blocExt}
      ${osiTxt.length > 0 && html`<${StBloc} titre="Second avis : OSI SAF"><div class="bq-na">OSI SAF (EUMETSAT) : données indisponibles pour ${osiTxt.join(' et ').replace('Arctique', 'l’Arctique').replace('Antarctique', 'l’Antarctique')} au dernier calcul. Les chiffres de la page viennent du NSIDC.</div></${StBloc}>`}
      <${StComp} q=${comprendre(id, P, J)}/>
      </div>${J.sources && html`<footer class="oc-src">${J.sources} Crédit : Sea Ice Index, National Snow and Ice Data Center ; EUMETSAT OSI SAF.</footer>`}</main>`;
  };
};
