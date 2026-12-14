// page de suivi « Crues et rivières » (#crues), données de la branche crues : d/crues/jour.json, ses cartes et les tuiles des stations d/crues/st/<lat>_<lon>.json
(window.EMB_PAGES = window.EMB_PAGES || {}).crues = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StMenu, StDate, StCarte, StChiffres, StBloc, StTab, StComp } = E;
  // <kit p3> petit kit mobile commun aux pages pollens, cyclones, séismes, crues (même code dans les quatre fichiers)
  const xk = (() => {
    const { html, useState, useEffect } = E;
    const KCSS = `.xk-bl{margin:0 -10px}.xk-g svg{display:block;touch-action:pan-y;-webkit-user-select:none;user-select:none}
.xk-fi{margin-top:2px}.xk-f{border-top:1px solid #E6E2DA;padding:10px 0 11px}.xk-ft{display:flex;justify-content:space-between;align-items:center;gap:10px;font-weight:700;font-size:14.5px;line-height:1.3;color:#13224A}.xk-fn{min-width:0}.xk-fd{flex:none;font-weight:400}.xk-fs{font-size:12.5px;color:#5B6680;margin-top:3px;line-height:1.4}
.xk-fv{display:flex;flex-wrap:wrap;gap:5px 18px;margin-top:7px;font-size:13.5px;color:#13224A;font-variant-numeric:tabular-nums}.xk-fv>span{display:inline-flex;align-items:baseline;gap:6px}.xk-fv i{font-style:normal;color:#5B6680;font-size:12px}
.xk-fv.xk-gr{display:grid;grid-template-columns:repeat(var(--xk-c,4),minmax(0,1fr));gap:8px 8px}.xk-fv.xk-gr>span{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0}
.xk-more{display:block;width:100%;margin-top:6px;border:1px solid #E6E2DA;background:#fff;border-radius:10px;padding:10px 12px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.xk-cm{position:relative;width:100%}.xk-cmv{position:relative}.xk-cms{width:0;min-width:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}.xk-cms::-webkit-scrollbar{display:none}.xk-cms .st-fs{display:none}.xk-cms .st-cw{border-radius:0}
.xk-sa{display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#0E1A33;color:#D6DEEA;font-size:12px;padding:8px 12px 2px}.xk-sa button{border:1px solid rgba(255,255,255,.28);background:transparent;color:#fff;border-radius:999px;padding:4px 10px;font:600 12px Geist,system-ui,sans-serif;cursor:pointer}.xk-sa .xk-gl{margin-right:2px}`;
    const css = () => { if (!document.getElementById('css-xk')) { const s = document.createElement('style'); s.id = 'css-xk'; s.textContent = KCSS; document.head.appendChild(s); } };
    // largeur réelle d'un bloc (ref de rappel : marche même si le bloc apparaît plus tard)
    // si EMB fournit déjà le kit (useW, useLecture, ticks), on s'en sert ; sinon code local
    const useW = E.useW && E.useRef ? () => { const r = E.useRef(null), w = E.useW(r); return [r, w, r.current]; } : () => { const [el, setEl] = useState(null), [w, setW] = useState(0); useEffect(() => { if (!el) return; setW(Math.round(el.clientWidth)); if (!window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(el); return () => o.disconnect(); }, [el]); return [setEl, w, el]; };
    // lecture au doigt : index du point touché, d'après la position horizontale
    const useLect = E.useLecture ? (n, x0, x1) => { const [x, ev] = E.useLecture(), i = x == null || n < 1 || x1 <= x0 ? null : Math.max(0, Math.min(n - 1, Math.round((x - x0) / (x1 - x0) * (n - 1)))); return [i, ev]; } : (n, x0, x1) => { const [i, setI] = useState(null);
      const at = e => { const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left; if (n < 1 || x1 <= x0) return; setI(Math.max(0, Math.min(n - 1, Math.round((x - x0) / (x1 - x0) * (n - 1))))); };
      return [i, { onPointerDown: at, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) at(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setI(null); } }, setI]; };
    // ligne verticale + bulle (lignes : [texte, {b: gras, c: couleur, t: taille}])
    const Bulle = ({ x, W, y0, y1, lignes, top = 6 }) => { const ls = lignes.filter(l => l && l[0] !== '' && l[0] != null), lh = l => (l[1] && l[1].t) || 13;
      const bw = Math.min(W - 8, Math.max(...ls.map(l => String(l[0]).length * lh(l) * .56)) + 22), bh = ls.reduce((s, l) => s + lh(l) + 5, 0) + 12;
      const bx = x + 10 + bw <= W - 2 ? x + 10 : Math.max(2, x - 10 - bw); let yy = top + 8;
      return html`<g pointer-events="none"><line x1=${x} x2=${x} y1=${y0} y2=${y1} stroke="#13224A" stroke-opacity=".55" stroke-dasharray="3 3"/>
        <rect x=${bx} y=${top} width=${bw} height=${bh} rx="9" fill="#fff" fill-opacity=".97" stroke="#DCD6CA" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.16))"/>
        ${ls.map(l => { const o = l[1] || {}; yy += lh(l) + 5; return html`<text x=${bx + 11} y=${yy - 5} font-size=${lh(l)} font-weight=${o.b ? 700 : 400} fill=${o.c || '#13224A'}>${l[0]}</text>`; })}</g>`; };
    // graduations « rondes » entre lo et hi (environ n)
    const ticks = E.ticks || ((n, lo, hi) => { const brut = (hi - lo) / Math.max(1, n), m = Math.pow(10, Math.floor(Math.log10(brut || 1))), pas = [1, 2, 2.5, 5, 10].map(k => k * m).find(k => k >= brut) || brut, t = []; for (let v = Math.ceil(lo / pas - 1e-9) * pas; v <= hi + 1e-9; v += pas) t.push(+v.toFixed(6)); return t; });
    // étiquettes [{x, w}] : on garde celles qui ne touchent pas la précédente
    const sansChev = (labs, gap = 6) => { let fin = -1e9; return labs.map(l => { const ok = l.x - l.w / 2 >= fin + gap; if (ok) fin = l.x + l.w / 2; return ok; }); };
    // tableau en fiches (mobile) : t nom, d à droite, s sous-titre, v [[libellé, valeur]], grille = nb de colonnes
    function Fiches({ items, max = 8, grille }) { const [tout, setTout] = useState(false); css(); const vis = tout ? items : items.slice(0, max);
      return html`<div class="xk-fi">${vis.map(it => html`<div class="xk-f"><div class="xk-ft"><span class="xk-fn">${it.t}</span>${it.d != null && it.d !== '' && html`<span class="xk-fd">${it.d}</span>`}</div>${it.s && html`<div class="xk-fs">${it.s}</div>`}${it.v && it.v.length > 0 && html`<div class=${'xk-fv' + (grille ? ' xk-gr' : '')} style=${grille ? `--xk-c:${grille}` : ''}>${it.v.filter(Boolean).map(([l, x]) => html`<span><i>${l}</i>${x}</span>`)}</div>`}${it.x}</div>`)}
        ${items.length > max && html`<button type="button" class="xk-more" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; }
    // carte : sur mobile, une carte trop basse est recadrée (hauteur ≈ 0,92 × largeur) et défile à l'horizontale, centrée sur cx
    function CarteM(p) { const { mob, ratio, cx = .5, sauts = [], toggles = [], leg, anim, titre } = p, [ref, W, el] = useW(), [pl, setPl] = useState(false);
      const H = Math.round(Math.max(260, Math.min(W * .92, 520))), iw = Math.round(H / ratio), rec = mob && ratio < .86;
      const va = (c, lisse) => { if (el && W) el.scrollTo({ left: Math.max(0, Math.min(iw - W, c * iw - W / 2)), behavior: lisse && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
      useEffect(() => { if (rec) va(cx, false); }, [el, W, iw, cx, rec]);
      if (!rec) return html`<${E.StCarte} ...${p}/>`;
      css();
      return html`<div class="st-cw xk-cm"><div class="xk-cmv"><div class="xk-cms" ref=${ref} style=${`height:${H}px`}><div style=${`width:${iw}px;height:${H}px`}>${W > 0 && html`<${E.StCarte} ...${p} src=${p.srcHd || p.src} toggles=${[]} leg=${null} anim=${null}/>`}</div></div>
        ${toggles.length > 0 && html`<div class="st-tl">${toggles.map(t => html`<${E.StTog} ...${t}/>`)}</div>`}
        <button type="button" class="st-fs" onClick=${() => setPl(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/></svg>Plein écran</button></div>
        ${(p.glisse !== false || sauts.length > 0) && html`<div class="xk-sa"><span class="xk-gl">↔ Faites glisser la carte</span>${sauts.map(s => html`<button type="button" onClick=${() => va(s.x, true)}>${s.lab}</button>`)}</div>`}
        ${leg && html`<div class="st-legm">${leg}</div>`}
        ${anim && anim.n > 1 && html`<${E.SvLecture} ...${anim}/>`}
        ${pl && (() => { const Hp = Math.round(Math.max(300, Math.min(innerHeight - 150, innerWidth * 1.25, 760))), wp = Math.round(Hp / ratio);
          return html`<${E.SvPlein} titre=${titre} close=${() => setPl(false)}><div class="xk-cms" style=${`height:${Hp}px`} ref=${e => { if (e && !e._xk) { e._xk = 1; const f = () => { e.scrollLeft = Math.max(0, cx * wp - e.clientWidth / 2); }; f(); requestAnimationFrame(f); setTimeout(f, 120); } }}><div style=${`width:${wp}px;height:${Hp}px`}><${E.StCarte} ...${p} src=${p.srcHd || p.src} anim=${null} plein=${true}/></div></div>${leg && html`<div class="st-legm">${leg}</div>`}</${E.SvPlein}>`; })()}</div>`; }
    return { css, useW, useLect, Bulle, ticks, sansChev, Fiches, CarteM };
  })();
  // </kit p3>
  const ok = v => v != null && v !== '' && isFinite(v);
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const dn = (v, n = 2) => ok(v) ? fr((+v).toFixed(n)) : '—';
  const sg = (v, n = 2) => ok(v) ? (+v.toFixed(n) > 0 ? '+' : '') + fr((+v).toFixed(n)) : '—';
  const qf = v => ok(v) ? (Math.abs(v) < 10 ? fr((+v).toFixed(1)) : ent(v)) : '—';
  const MOISA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOTC = { 'très peu d’eau pour la saison': '#C4561F', 'moins d’eau que d’habitude': '#F6A54C', 'comme d’habitude': '#CFE3F4', 'plus d’eau que d’habitude': '#6EA6E8', 'beaucoup plus d’eau que d’habitude': '#2563C9' };
  const motC = m => MOTC[m] || (/très peu|beaucoup moins/.test(m) ? '#C4561F' : /moins/.test(m) ? '#F6A54C' : /beaucoup plus/.test(m) ? '#2563C9' : /plus/.test(m) ? '#6EA6E8' : '#CFE3F4');
  const sec = m => /peu d|moins d/.test(m || '');
  const nom = r => `${({ la: 'La ', le: 'Le ', "l'": 'L’', 'l’': 'L’' })[r.art] || ''}${r.riviere} à ${r.ville}`;
  const txt = v => typeof v === 'string' ? v : v && typeof v === 'object' ? (v.txt || v.texte || v.mot || v.phrase || v.niveau || '') : '';
  const useW = xk.useW;
  // vigilance crues : couleurs des pastilles (vert en vert) et des tracés sur les cartes (vert dessiné en bleu « rivière », comme sur la carte de France)
  const NIVN = { 1: 'vert', 2: 'jaune', 3: 'orange', 4: 'rouge' }, NIVA = { 1: 'verte', 2: 'jaune', 3: 'orange', 4: 'rouge' }, NIVP = { 1: '#2E8B57', 2: '#E0A800', 3: '#E0703A', 4: '#C4322B' }, NIVF = { 1: '#E6F4EC', 2: '#FFF4CC', 3: '#FFE6D5', 4: '#FDE3E0' }, NIVL = { 1: '#5B8FD1', 2: '#F6C35A', 3: '#F08A3C', 4: '#D9472B' };
  const NIVT = { 1: 'pas de vigilance particulière', 2: 'risque de montée rapide des eaux', 3: 'risque de crue importante', 4: 'risque de crue majeure' };
  // degré de danger de l'OFEV (Suisse), de 1 à 5
  const DGT = { 1: 'faible ou nul', 2: 'limité', 3: 'marqué', 4: 'fort', 5: 'très fort' }, DGC = { 1: '#2E8B57', 2: '#E0A800', 3: '#E0703A', 4: '#C4322B', 5: '#7A1E5C' };
  const TENC = { monte: '#2563C9', baisse: '#2E8B57', stable: '#5B6680' }, TENA = { monte: '↑', baisse: '↓', stable: '→' };
  const dkm = (la1, lo1, la2, lo2) => { const k = Math.cos((la1 + la2) / 2 * Math.PI / 180); return Math.hypot((lo2 - lo1) * k * 111.2, (la2 - la1) * 111.2); };
  // « L'Isère à Grenoble [Bastille] » → « L’Isère à Grenoble » ; station suisse : « le Rhône à Genève »
  const nomSt = s => { if (s.p === 'CH') { const r = s.r || ''; return r ? `${/^(lac|le |la |l')/i.test(r) ? '' : /^[aeiouyéèh]/i.test(r) ? 'L’' : /e$/.test(r) && !/^(Rhône|Rhin|Doubs|Tessin)$/.test(r) ? 'La ' : 'Le '}${r} à ${s.l || s.n}` : s.n; }
    return String(s.n || '').replace(/^\[([^\]]+)\]/, '$1').replace(/\s*-\s+.*$/, '').replace(/\s*\[[^\]]*\]?\s*$/g, '').replace(/(.)\s*\[.*$/, '$1').replace(/'/g, '’').trim() || s.c; };
  const sousSt = s => s.p === 'CH' ? s.n : (/\[([^\]]+)\]/.exec(s.n || '') || [])[1] || '';
  const coursEau = s => (s.r || '').replace(/^(la |le |l['’])/i, '') || nomSt(s).split(' à ')[0].replace(/^(La |Le |L’)/, '');
  const hm = iso => { if (!iso) return ''; const p = paris(Date.parse(iso)); return `${p.h}${NB}h${NB}${String(new Date(Date.parse(iso)).getUTCMinutes()).padStart(2, '0')}`; };
  const quand = iso => { if (!iso) return ''; const t = Date.parse(iso), p = paris(t), a = paris(Date.now()), h = paris(Date.now() - 864e5); return p.k === a.k ? `aujourd’hui à ${hm(iso)}` : p.k === h.k ? `hier à ${hm(iso)}` : `le ${p.d} ${p.m} à ${hm(iso)}`; };
  // la valeur qui parle d'une station : hauteur (France) ; débit, sinon altitude du plan d'eau (Suisse : la hauteur y est une altitude)
  const valSt = s => s.p === 'CH' ? (ok(s.q) ? `${qf(s.q)}${NB}m³/s` : ok(s.h) ? `${dn(s.h)}${NB}m d’altitude` : '—') : ok(s.h) ? `${dn(s.h)}${NB}m` : ok(s.q) ? `${qf(s.q)}${NB}m³/s` : '—';
  const prevOk = s => !!(s.prev && (s.prev.h || s.prev.q)) && !(s.prev.prod && Date.now() - Date.parse(s.prev.prod) > 48 * 36e5);
  const tenTxt = s => s.muet ? 'pas de mesure récente' : s.ten === 'monte' ? 'en hausse' : s.ten === 'baisse' ? 'en baisse' : s.ten === 'stable' ? 'stable' : 'tendance inconnue';

  const CSS = `.cr-lgr{display:flex;align-items:center;gap:8px}.cr-lgr i{display:block;width:22px;height:4px;border-radius:2px}.cr-lgr .cr-st{width:8px;height:8px;border-radius:50%;background:#fff;margin:0 7px}.cr-lgr .cr-sq{width:12px;height:10px}
.cr-sp svg{display:block;margin-left:auto}.cr-tw .st-tab td{vertical-align:middle}.cr-tw .st-tab th:nth-child(5),.cr-tw .st-tab td:nth-child(5){padding-left:22px}.cr-nr{color:#5B6680;font-size:12px}.cr-c svg{display:block}.cr-ref{margin:8px 2px 0;font-size:13px;color:#5B6680;line-height:1.45}.cr-ref b{color:#C4322B}
.cr-parts{display:flex;height:16px;border-radius:5px;overflow:hidden}.cr-parts i{display:block}.cr-pl{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12.5px}.cr-pl span{display:inline-flex;align-items:center;gap:6px}.cr-pl i{display:block;width:10px;height:10px;border-radius:2px}.cr-p{margin:10px 0 0;font-size:13px;color:#5B6680}.cr-fi{margin:6px 0 0;font-size:12.5px;color:#8A4B0F}
.cr-bt{flex:none;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:6px 11px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;white-space:nowrap}.cr-bt[aria-pressed="true"]{background:#13224A;color:#fff;border-color:#13224A}.cr-bts{display:flex;gap:6px;flex:none}
.cr-tz .st-tab th:nth-child(7),.cr-tz .st-tab td:nth-child(7){padding-left:18px}.cr-tz .st-tab th:nth-child(5),.cr-tz .st-tab td:nth-child(5){padding-left:18px}
.cr-row{display:flex;gap:16px;align-items:flex-start}.cr-row>.cr-l{flex:1.45;min-width:0}.cr-row>.cr-r{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px}
@media (max-width:899px){.cr-row{flex-direction:column;gap:14px}.cr-row>*{width:100%;box-sizing:border-box}.cr-tw .st-tab{min-width:620px}.cr-tw .st-tab th,.cr-tw .st-tab td{padding-right:8px}}
/* haut de page immersif : carte plein cadre, titre posé dessus, fiche à droite (tiroir sur mobile) */
.cr3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0D1B2E;color:#fff}.cr3-map{position:relative;overflow:hidden;background:#0D1B2E}
.cr3-map>img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}.cr3-map>svg{position:absolute;left:0;top:0;display:block}
.cr3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.cr3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.cr3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.cr3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.cr3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.cr3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.cr3-pl i{display:block;width:9px;height:9px;border-radius:50%;flex:none}
.cr3-sw{display:flex;gap:8px;flex-wrap:wrap}.cr3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.cr3-sw button i{display:block;width:10px;height:10px;border-radius:50%}.cr3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.cr3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.cr3-sw button[aria-pressed=true] em{color:#5B6680}
.cr3-d .cr3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.cr3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.cr3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.cr3-sb b{color:#fff;font-weight:600}.cr3-sb .cr3-sbl{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px 12px;color:#AEB9CB}.cr3-sbl span{display:inline-flex;align-items:center;gap:5px}.cr3-sbl i{display:block;width:16px;height:3px;border-radius:2px}
.cr3-lay{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));bottom:52px;display:flex;gap:6px;flex-wrap:wrap}.cr3-lay button{height:32px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(10,20,40,.78);color:#fff;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.cr3-lay button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.cr3-m .cr3-top{position:absolute;z-index:2;left:14px;right:14px;top:14px;display:flex;flex-direction:column;gap:9px;align-items:flex-start}.cr3-m .cr3-ti h1{font-size:28px}.cr3-m .cr3-ti p{font-size:12.5px;margin-top:3px}.cr3-m .cr3-vd{gap:7px}.cr3-m .cr3-vd b{font-size:17px;width:100%}.cr3-m .cr3-gr{height:250px}
.cr3-m .cr3-lay{left:14px;bottom:auto}
.cr3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.cr3-bas::-webkit-scrollbar{display:none}.cr3-m .cr3-sw{flex-wrap:nowrap}.cr3-m .cr3-sw button{flex:none;height:42px;font-size:14.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.cr3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.cr3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.cr3-mk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;pointer-events:none}.cr3-mk i{display:block;width:12px;height:12px;border-radius:50%;border:2px solid #fff}.cr3-mk span{position:absolute;left:15px;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:7px;padding:2px 7px;font:600 12px Geist,system-ui,sans-serif}.cr3-mk em{font-style:normal;font-weight:400;color:#C8D2E2}
/* la fiche */
.cr3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.cr3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.cr3-nm h2{margin:0;font:700 26px/1.12 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.cr3-nm span{display:block;font-size:13px;color:#5B6680;margin-top:3px}
.cr3-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.cr3-dl div{min-width:0}.cr3-dl dt{font-size:12px;color:#5B6680}.cr3-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.cr3-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}.cr3-dl .cr3-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.cr3-vg{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4}.cr3-vg b{display:flex;align-items:center;gap:7px;font-size:14.5px}.cr3-vg b i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor;flex:none}.cr3-vg span{display:block;color:#13224A;margin-top:2px}
.cr3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.cr3-src a{color:#13224A}.cr3-vx{color:#8A4B00;font-weight:600}
.cr3-ls{margin:0;padding:0;list-style:none;font-size:13.5px}.cr3-ls li{border-top:1px solid #E6E2DA}.cr3-ls button{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;border:0;background:none;padding:8px 2px;font:inherit;color:#13224A;cursor:pointer;text-align:left}.cr3-ls button[aria-pressed=true]{font-weight:700}.cr3-ls button:hover{background:#F6F3EE}.cr3-ls em{font-style:normal;color:#5B6680;font-size:12px;display:block;font-weight:400}.cr3-ls b{white-space:nowrap;font-variant-numeric:tabular-nums}
.cr3-trl{margin:0;padding:0;list-style:none;font-size:13.5px}.cr3-trl li{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #E6E2DA;padding:7px 0}.cr3-trl i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px}
.cr3-ev{border-top:1px solid #E6E2DA;padding-top:10px}.cr3-evh{display:flex;justify-content:space-between;align-items:center;gap:8px}.cr3-ev svg{display:block}
.cr3-vide{background:#F6F3EE;border-radius:12px;padding:12px 14px;font-size:13.5px;line-height:1.45}.cr3-vide b{display:block;font-size:15px;margin-bottom:3px}
.cr-tn{font-weight:700;white-space:nowrap}.cr-vp{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:2px 9px;font-size:12.5px;font-weight:600;white-space:nowrap}.cr-vp i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}
.cr-cov{margin:0;font-size:13px;color:#5B6680;line-height:1.5}
@media (max-width:899px){.cr3-fi{padding:12px 14px 16px}.cr3-nm h2{font-size:23px}}`;
  const css = () => { if (!document.getElementById('css-crues')) { const s = document.createElement('style'); s.id = 'css-crues'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };

  const Spark = ({ vals, w = 120, h = 28 }) => { const pts = (vals || []).map((x, i) => [i, x]).filter(p => ok(p[1])); if (pts.length < 2) return null;
    const v = pts.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v) > lo ? Math.max(...v) : lo + .1, X = i => 2 + (w - 8) * i / (vals.length - 1), Y = x => 3 + (h - 6) * (hi - x) / (hi - lo), [il, xl] = pts[pts.length - 1];
    return html`<span class="cr-sp"><svg width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><path d=${'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L')} fill="none" stroke="#13224A" stroke-width="1.4"/><circle cx=${X(il)} cy=${Y(xl)} r="2.8" fill="#E0703A"/></svg></span>`; };
  const PillV = ({ n, court }) => ok(n) ? html`<span class="cr-vp" style=${`background:${NIVF[n]};color:${NIVP[n]}`}><i></i>${court ? NIVN[n] : `vigilance ${NIVA[n]}`}</span>` : null;
  const Ten = ({ s }) => s.ten && !s.muet ? html`<span class="cr-tn" style=${`color:${TENC[s.ten]}`}>${TENA[s.ten]} ${tenTxt(s)}</span>` : html`<span class="cr-nr">${tenTxt(s)}</span>`;
  // les 30 derniers jours d'une station, avec les crues de référence (hauteur) ou le débit habituel (débit)
  function Courbe({ r, date, deb, mob }) {
    const [ref, W0] = useW(), W = Math.max(280, W0 || 0), H = mob ? Math.round(Math.max(240, Math.min(W * .82, 340))) : 280, s = (deb ? r.s30q : r.s30) || [], crues = deb ? [] : (r.crues || []).filter(c => c && ok(c.h)), hab = deb && ok(r.q_hab) ? r.q_hab : null;
    const pts = s.map((x, i) => [i, x]).filter(p => ok(p[1]));
    // échelle zoomée sur les 30 derniers jours ; une crue de référence (ou le débit habituel) trop loin des mesures est donnée en texte sous le graphique
    const dv = pts.map(p => p[1]), dmin = Math.min(...dv), dmax = Math.max(...dv), ds = Math.max(dmax - dmin, deb ? Math.max(1, dmax * .1) : .2), lo0 = dmin - ds * .3, hi0 = dmax + ds * .4;
    const dans = x => x >= lo0 && x <= hi0 + ds * .6, crG = crues.filter(c => dans(c.h)), crT = crues.filter(c => !dans(c.h)), habG = hab != null && dans(hab) ? hab : null;
    const v = dv.concat(crG.map(c => c.h), habG != null ? [habG] : []), top0 = Math.max(...v), bas0 = deb ? Math.max(0, Math.min(lo0, ...v)) : Math.min(lo0, ...v), sp = (top0 - bas0) || 1, top = top0 + sp * (mob ? .12 : .08), bas = bas0;
    const pl = mob ? 4 : 46, pr = mob ? 6 : crG.length ? 120 : habG != null ? 96 : 50, pt = mob ? 14 : 10, pb = 24, fs = mob ? 12 : 11, X = i => pl + (W - pl - pr) * i / Math.max(1, s.length - 1), Y = x => pt + (H - pt - pb) * (top - x) / (top - bas);
    const [hv, ev] = xk.useLect(s.length, X(0), X(s.length - 1));
    if (pts.length < 2) return html`<p class="cr-p">Pas assez de mesures sur 30 jours pour cette station.</p>`;
    const gr = xk.ticks(mob ? 4 : 5, bas, top);
    const pas = gr.length > 1 ? gr[1] - gr[0] : 1;
    const u = deb ? ' m³/s' : ' m', fv = x => deb ? (Number.isInteger(+pas.toFixed(6)) ? ent(x) : qf(x)) : (Number.isInteger(+pas.toFixed(6)) ? ent(x) : dn(x, Math.abs(pas) < .1 ? 2 : 1)), p = 'M' + pts.map(([i, x]) => `${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join(' L'), [il, xl] = pts[pts.length - 1];
    const d0 = Date.parse(date + 'T12:00:00Z'), n = s.length, jour = k => new Date(d0 - (n - 1 - k) * 864e5), jl = d => `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOISA[d.getUTCMonth()]}`; let ly = -99;
    // mobile : étiquettes de droite (crues, habitude, valeur du jour) posées dans le graphique et écartées verticalement
    const eti = mob ? [...crG.map(c => ({ y: Y(c.h) - 5, t: html`<tspan font-weight="700">${c.an}</tspan> : ${dn(c.h)} m`, c: '#C4322B', x: W - pr - 2 })), ...(habG != null ? [{ y: Y(habG) - 5, t: `d’habitude : ${qf(habG)}`, c: '#5B6680', x: W - pr - 2 }] : []),
      { y: Y(xl) - 10, t: `${deb ? qf(xl) : dn(xl)}${u}`, c: '#13224A', x: X(il) - 9, b: 1, now: 1 }].sort((a, b) => a.y - b.y) : [];
    if (mob) { for (let k = 0; k < eti.length; k++) { eti[k].y = Math.max(eti[k].y, pt + 10, k ? eti[k - 1].y + 16 : -99); } for (let k = eti.length - 1; k >= 0; k--) { eti[k].y = Math.min(eti[k].y, H - pb - 4, k < eti.length - 1 ? eti[k + 1].y - 16 : 9e9); } }
    const refY = [...crG.map(c => Y(c.h)), ...(habG != null ? [Y(habG)] : [])];
    const xt = [0, 7, 14, 21, 28].filter(k => k < n);
    const hi = hv == null ? null : (() => { let k = hv; while (k > 0 && !ok(s[k])) k--; return ok(s[k]) ? k : null; })();
    return html`<div class=${'cr-c xk-g' + (mob ? ' xk-bl' : '')} ref=${ref}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${deb ? 'Débit' : 'Hauteur'} ${nom(r)}, les 30 derniers jours`} ...${ev}>
      ${gr.map(t => html`<line x1=${pl} x2=${W - pr} y1=${Y(t)} y2=${Y(t)} stroke="#EEEAE3"/>${!mob && html`<text x=${pl - 6} y=${Y(t) + 4} text-anchor="end" font-size="11" fill="#5B6680">${fv(t)}${deb ? '' : ' m'}</text>`}`)}
      ${crG.slice().sort((a, b) => b.h - a.h).map(c => { const ty = Math.max(Y(c.h) + 4, ly + 15); ly = ty; return html`<line x1=${pl} x2=${W - pr} y1=${Y(c.h)} y2=${Y(c.h)} stroke="#C4322B" stroke-opacity=".55" stroke-dasharray="5 4"/>${!mob && html`<text x=${W - pr + 6} y=${ty} font-size="11.5" fill="#C4322B"><tspan font-weight="700">${c.an}</tspan> : ${dn(c.h)} m</text>`}`; })}
      ${habG != null && html`<line x1=${pl} x2=${W - pr} y1=${Y(habG)} y2=${Y(habG)} stroke="#13224A" stroke-opacity=".6" stroke-dasharray="4 3"/>${!mob && html`<text x=${W - pr + 6} y=${Y(habG) + 4} font-size="11.5" fill="#5B6680">d’habitude</text>`}`}
      <path d=${`${p} L${X(pts[pts.length - 1][0]).toFixed(1)} ${Y(bas).toFixed(1)} L${X(pts[0][0]).toFixed(1)} ${Y(bas).toFixed(1)}Z`} fill="#6EA6E8" fill-opacity=".25"/><path d=${p} fill="none" stroke="#2563C9" stroke-width=${mob ? 2.6 : 2.4} stroke-linejoin="round"/>
      ${mob && gr.map(t => !refY.some(y => y > Y(t) - 18 && y < Y(t)) && !s.slice(0, 4).some(x => ok(x) && Math.abs(Y(x) - (Y(t) - 8)) < 10) && html`<text x=${pl + 2} y=${Y(t) - 4} font-size=${fs} font-weight="600" fill="#5B6680" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${fv(t)}${deb ? '' : ' m'}</text>`)}
      <circle cx=${X(il)} cy=${Y(xl)} r="4.5" fill="#E0703A" stroke="#fff" stroke-width="2"/>${!mob && html`<text x=${X(il) + 8} y=${Y(xl) - 6} font-size="12.5" font-weight="800" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">${deb ? qf(xl) : dn(xl)}${u}</text>`}
      ${eti.map(e => html`<text x=${e.x} y=${e.y} text-anchor="end" font-size=${e.now ? 14 : 12.5} font-weight=${e.b ? 800 : 400} fill=${e.c} paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${e.t}</text>`)}
      ${xt.map(k => { const x = X(k), t = jl(jour(k)), w = t.length * fs * .56, an = x - w / 2 < 2 ? 'start' : x + w / 2 > W - 2 ? 'end' : 'middle'; return html`<text x=${an === 'start' ? Math.max(x, 2) : an === 'end' ? W - 2 : x} y=${H - 6} text-anchor=${an} font-size=${fs} fill="#5B6680">${t}</text>`; })}
      ${hi != null && html`<circle cx=${X(hi)} cy=${Y(s[hi])} r="4" fill="#2563C9" stroke="#fff" stroke-width="2" pointer-events="none"/><${xk.Bulle} x=${X(hi)} W=${W} y0=${pt} y1=${H - pb} top=${pt} lignes=${[[hi === n - 1 ? 'Aujourd’hui' : jl(jour(hi)), { c: '#5B6680', t: 12 }], [`${deb ? qf(s[hi]) : dn(s[hi])}${u}`, { b: 1, t: 16 }], habG != null && [`d’habitude : ${qf(habG)}${u}`, { t: 12, c: '#5B6680' }]]}/>`}</svg>`}${(crT.length || (hab != null && habG == null)) && html`<p class="cr-ref">${crT.length ? html`Crues de référence, hors de l’échelle du graphique : ${crT.slice().sort((a, b) => b.h - a.h).map((c, i) => html`${i ? ' · ' : ''}<b>${c.an}</b> : ${dn(c.h)} m`)}` : ''}${hab != null && habG == null ? html`${crT.length ? ' · ' : ''}D’habitude : <b>${qf(hab)} m³/s</b>` : ''}</p>`}</div>`;
  }
  const Parts = ({ parts, couleurs, libelles, ordre }) => html`<div class="cr-parts">${ordre.filter(k => parts[k]).map(k => html`<i style=${`flex:${parts[k]};background:${couleurs[k] || '#ccc'}`} title=${`${libelles[k] || k} : ${parts[k]}`}></i>`)}</div>
    <div class="cr-pl">${ordre.map(k => html`<span><i style=${`background:${couleurs[k] || '#ccc'}`}></i>${libelles[k] || k} <b>${parts[k] || 0}</b></span>`)}</div>`;

  // les dernières 48 heures d'une station (heure par heure), et la prévision Vigicrues quand elle est publiée (trait tireté, fourchette en voile)
  function Courbe48({ s, h0, nh, deb, mob }) {
    const [ref, W0] = useW(), W = Math.max(260, W0 || 0), H = mob ? 178 : 168, [lx, ev] = E.useLecture ? E.useLecture() : [null, {}];
    const ser = s.p === 'CH' ? ((deb ? s.qp : s.hp) || []).map(p => [Date.parse(p[0]), p[1]]) : ((deb ? s.qs : s.hs) || []).map((v, i) => [Date.parse(h0) - (nh - 1 - i) * 36e5 + 18e5, v]);
    const pts = ser.filter(p => ok(p[1])), tn0 = ser.filter(p => ok(p[1])).reduce((m, p) => Math.max(m, p[0]), 0), pv = prevOk(s) ? ((s.prev || {})[deb ? 'q' : 'h'] || []).map(p => [Date.parse(p[0]), p[1], p[2], p[3]]).filter(p => (ok(p[2]) || ok(p[1])) && p[0] > tn0) : [];
    if (pts.length < 2) return html`<p class="cr-p">${s.p === 'CH' ? 'Courbe en cours de constitution : la source suisse ne donne que la dernière mesure, Embellie la garde à chaque mise à jour.' : 'Pas assez de mesures sur les dernières 48 heures pour tracer la courbe.'}</p>`;
    const u = deb ? ' m³/s' : s.p === 'CH' ? ' m' : ' m', f = x => deb ? qf(x) : dn(x);
    const ch = !deb && s.p === 'FR' ? (s.ch || []).filter(c => ok(c.h)) : [];
    const vs = [...pts.map(p => p[1]), ...pv.flatMap(p => [p[1], p[2], p[3]]).filter(ok)], dmin = Math.min(...vs), dmax = Math.max(...vs), sp = Math.max(dmax - dmin, deb ? Math.max(1, dmax * .08) : .1);
    const lo = deb ? Math.max(0, dmin - sp * .25) : dmin - sp * .25, hi = dmax + sp * .35, chG = ch.filter(c => c.h <= hi + sp * 1.2), hi2 = Math.max(hi, ...chG.map(c => c.h + sp * .1));
    const t0 = pts[0][0], tn = pts[pts.length - 1][0], t1 = Math.max(tn, ...pv.map(p => p[0])), pl = mob ? 6 : 44, pr = mob ? 8 : 14, pt = mob ? 12 : 16, pb = 22;
    const X = t => pl + (W - pl - pr) * (t - t0) / Math.max(1, t1 - t0), Y = v => pt + (H - pt - pb) * (hi2 - v) / (hi2 - lo), F = n => n.toFixed(1);
    const gr = xk.ticks(3, lo, hi2), dP = 'M' + pts.map(p => `${F(X(p[0]))} ${F(Y(p[1]))}`).join(' L');
    const pvl = pv.filter(p => ok(p[2])), band = pv.filter(p => ok(p[1]) && ok(p[3]));
    const jours = []; for (let t = Math.ceil((t0 + 36e5) / 864e5) * 864e5 - 36e5; t <= t1; t += 864e5) { const p = paris(t + 36e5); if (p.h === 0 || true) jours.push([t, `${p.j.slice(0, 3)}. ${p.d}`]); }
    const tous = [...pts.map(p => ({ t: p[0], v: p[1] })), ...pvl.map(p => ({ t: p[0], v: p[2], mn: p[1], mx: p[3], prev: 1 }))];
    const hv = lx == null ? null : tous.reduce((b, q) => !b || Math.abs(X(q.t) - lx) < Math.abs(X(b.t) - lx) ? q : b, null);
    return html`<div class="cr-c xk-g" ref=${ref}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${deb ? 'Débit' : 'Hauteur'} ${nomSt(s)}, dernières 48 heures${pv.length ? ' et prévision' : ''}`} ...${ev}>
      ${gr.map(t => html`<line x1=${pl} x2=${W - pr} y1=${F(Y(t))} y2=${F(Y(t))} stroke="#EEEAE3"/><text x=${mob ? pl + 2 : pl - 6} y=${F(Y(t) + (mob ? -4 : 4))} text-anchor=${mob ? 'start' : 'end'} font-size="11" fill="#5B6680" paint-order="stroke" stroke="#fff" stroke-width="3">${deb ? qf(t) : dn(t, Math.abs(gr[1] - gr[0]) < .1 ? 2 : 1)}${mob ? u : ''}</text>`)}${!mob && html`<text x=${pl - 6} y=${pt - 2} text-anchor="end" font-size="10.5" fill="#5B6680">${u.trim()}</text>`}
      ${chG.map(c => html`<line x1=${pl} x2=${W - pr} y1=${F(Y(c.h))} y2=${F(Y(c.h))} stroke="#C4322B" stroke-opacity=".6" stroke-dasharray="5 4"/><text x=${W - pr - 2} y=${F(Y(c.h) - 4)} text-anchor="end" font-size="11" fill="#C4322B" paint-order="stroke" stroke="#fff" stroke-width="3">${c.nom || 'crue'} : ${dn(c.h)} m</text>`)}
      ${band.length > 1 && html`<path d=${'M' + band.map(p => `${F(X(p[0]))} ${F(Y(p[3]))}`).join(' L') + ' L' + band.slice().reverse().map(p => `${F(X(p[0]))} ${F(Y(p[1]))}`).join(' L') + 'Z'} fill="#E0703A" fill-opacity=".14"/>`}
      <path d=${`${dP} L${F(X(tn))} ${F(Y(lo))} L${F(X(t0))} ${F(Y(lo))}Z`} fill="#6EA6E8" fill-opacity=".22"/><path d=${dP} fill="none" stroke="#2563C9" stroke-width="2.2" stroke-linejoin="round"/>
      ${pvl.length > 0 && html`<path d=${`M${F(X(tn))} ${F(Y(pts[pts.length - 1][1]))} L` + pvl.map(p => `${F(X(p[0]))} ${F(Y(p[2]))}`).join(' L')} fill="none" stroke="#E0703A" stroke-width="2.2" stroke-dasharray="5 4"/>`}
      ${pv.length > 0 && html`<line x1=${F(X(tn))} x2=${F(X(tn))} y1=${pt} y2=${H - pb} stroke="#13224A" stroke-opacity=".35"/><text x=${F(X(tn) + 4)} y=${pt + 9} font-size="10.5" fill="#5B6680">prévision</text>`}
      <circle cx=${F(X(tn))} cy=${F(Y(pts[pts.length - 1][1]))} r="4.5" fill="#E0703A" stroke="#fff" stroke-width="2"/>
      ${jours.map(([t, l]) => X(t) > pl + 14 && X(t) < W - pr - 14 && html`<line x1=${F(X(t))} x2=${F(X(t))} y1=${H - pb} y2=${H - pb + 4} stroke="#B9B2A6"/><text x=${F(X(t))} y=${H - 6} text-anchor="middle" font-size="11" fill="#5B6680">${l}</text>`)}
      ${hv && html`<circle cx=${F(X(hv.t))} cy=${F(Y(hv.v))} r="4" fill=${hv.prev ? '#E0703A' : '#2563C9'} stroke="#fff" stroke-width="2" pointer-events="none"/><${xk.Bulle} x=${X(hv.t)} W=${W} y0=${pt} y1=${H - pb} top=${pt} lignes=${[[`${hv.prev ? 'Prévu ' : ''}${paris(hv.t).j.slice(0, 3)}. ${paris(hv.t).h}${NB}h`, { c: '#5B6680', t: 12 }], [`${f(hv.v)}${u}`, { b: 1, t: 15 }], hv.prev && ok(hv.mn) && ok(hv.mx) && [`entre ${f(hv.mn)} et ${f(hv.mx)}`, { t: 12, c: '#5B6680' }]]}/>`}
    </svg>`}</div>`;
  }

  // la carte de la zone : départements, pays voisins, lacs et grandes rivières (Natural Earth), tronçons Vigicrues colorés, stations ; centrée sur la ville
  function ZoneCarte({ Z, V, sel, setSel, W, H, marge, mob, proches, R }) {
    const [mt, mr, mb, ml] = marge, wv = Math.max(120, W - ml - mr), hv = Math.max(120, H - mt - mb), s = Math.min(wv, hv) / (2 * R), kx = Math.cos(V.la * Math.PI / 180);
    const cx = ml + wv / 2, cy = mt + hv / 2, P = (lo, la) => [cx + (lo - V.lo) * kx * 111.2 * s, cy - (la - V.la) * 111.2 * s], F = n => n.toFixed(1);
    const dans = p => p[0] > -200 && p[0] < W + 200 && p[1] > -200 && p[1] < H + 200;
    const chemin = (pts, ferme) => { const q = pts.map(p => P(p[0], p[1])); if (ferme ? (Math.max(...q.map(p => p[0])) < 0 || Math.min(...q.map(p => p[0])) > W || Math.max(...q.map(p => p[1])) < 0 || Math.min(...q.map(p => p[1])) > H) : !q.some(dans)) return null; return 'M' + q.map(p => `${F(p[0])} ${F(p[1])}`).join('L') + (ferme ? 'Z' : ''); };
    const fd = Z.fond || {}, poly = (L, ferme) => (L || []).map(l => chemin(l.p || l, ferme)).filter(Boolean);
    const pays = poly(fd.pays, true), deps = poly(fd.dep, true), lacs = poly(fd.lacs, true), riv = poly(fd.riv, false);
    const tr = (Z.tr || []).map(t => ({ ...t, d: chemin(t.p, false) })).filter(t => t.d).sort((a, b) => a.v - b.v);
    const st = Z.s.map(x => ({ x, q: P(x.lo, x.la) })).filter(o => o.q[0] > 4 && o.q[0] < W - 4 && o.q[1] > 4 && o.q[1] < H - 4);
    const vc = P(V.lo, V.la), nomP = new Set(proches.slice(0, mob ? 5 : 7).map(p => p.c));
    const eti = E.sansChevauchement([{ x: vc[0] + 12, y: vc[1] + 5, t: V.n, f: mob ? 15 : 16, ancre: 'start', p: 10, dys: [0, -16, 18], k: 'v' },
      ...st.filter(o => nomP.has(o.x.c) || o.x.c === sel).map(o => ({ x: o.q[0] + 9, y: o.q[1] + 4, t: `${coursEau(o.x)} ${valSt(o.x)}${o.x.ten && !o.x.muet ? ' ' + TENA[o.x.ten] : ''}`, f: 12.5, ancre: 'start', p: o.x.c === sel ? 9 : 5, dys: [0, -14, 14], k: o.x.c === sel ? 's' : 'n' }))], { W, haut: mt - 6, bas: H - mb + 20 });
    const km = [2, 5, 10, 20].find(k => k * s >= 60) || 20;
    return html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Carte des rivières autour de ${V.n} : tronçons de vigilance et stations de mesure`}>
      <rect width=${W} height=${H} fill="#0D1B2E"/>
      ${pays.map(d => html`<path d=${d} fill="#172338" stroke="#2C3B5E" stroke-width="1"/>`)}
      ${deps.map(d => html`<path d=${d} fill="#1E2A44" stroke="#344466" stroke-width="1"/>`)}
      ${lacs.map(d => html`<path d=${d} fill="#1F416E" stroke="#2D5488" stroke-width=".8"/>`)}
      ${riv.map(d => html`<path d=${d} fill="none" stroke="#35598C" stroke-width="1.3" stroke-linejoin="round"/>`)}
      ${tr.map(t => html`<path d=${t.d} fill="none" stroke=${NIVL[t.v] || '#5B8FD1'} stroke-width=${t.v >= 2 ? 4.2 : 2.6} stroke-linejoin="round" stroke-linecap="round"><title>${t.n} : vigilance ${NIVN[t.v]}</title></path>`)}
      ${st.map(o => { const x = o.x, on = x.c === sel; return html`<g style="cursor:pointer" onClick=${() => setSel(x.c)}><circle cx=${F(o.q[0])} cy=${F(o.q[1])} r=${on ? 9 : 11} fill="transparent"/>${on && html`<circle cx=${F(o.q[0])} cy=${F(o.q[1])} r="10" fill="#fff" fill-opacity=".2"/>`}
        <circle cx=${F(o.q[0])} cy=${F(o.q[1])} r=${on ? 6.5 : nomP.has(x.c) ? 4.8 : 3.4} fill=${x.muet || !x.ten ? '#0D1B2E' : x.ten === 'stable' ? '#C8D2E2' : x.ten === 'monte' ? '#6EA6E8' : '#7BD3A0'} stroke=${on ? '#fff' : x.muet || !x.ten ? '#C8D2E2' : '#0D1B2E'} stroke-width=${on ? 2.5 : 1.5}><title>${nomSt(x)} : ${valSt(x)}, ${tenTxt(x)}</title></circle></g>`; })}
      <g pointer-events="none"><circle cx=${F(vc[0])} cy=${F(vc[1])} r="13" fill="#fff" fill-opacity=".12"/><path d=${`M${F(vc[0])} ${F(vc[1] - 7)}L${F(vc[0] + 7)} ${F(vc[1])}L${F(vc[0])} ${F(vc[1] + 7)}L${F(vc[0] - 7)} ${F(vc[1])}Z`} fill="#FFD45A" stroke="#0D1B2E" stroke-width="1.5"/></g>
      ${eti.map(l => html`<text x=${F(l.x)} y=${F(l.y)} text-anchor=${l.ancre} font-size=${l.f} font-weight=${l.k === 'n' ? 500 : 700} fill=${l.k === 'v' ? '#FFD45A' : '#fff'} paint-order="stroke" stroke="#0D1B2E" stroke-width="4" stroke-linejoin="round" pointer-events="none">${l.t}</text>`)}
      <g transform=${`translate(${ml + 4} ${H - mb - 14})`} pointer-events="none"><line x1="0" x2=${F(km * s)} y1="0" y2="0" stroke="#C8D2E2" stroke-width="2"/><line x1="0" x2="0" y1="-4" y2="4" stroke="#C8D2E2" stroke-width="2"/><line x1=${F(km * s)} x2=${F(km * s)} y1="-4" y2="4" stroke="#C8D2E2" stroke-width="2"/><text x=${F(km * s / 2)} y="-7" text-anchor="middle" font-size="11.5" fill="#C8D2E2">${km} km</text></g>
    </svg>`;
  }

  // la fiche d'une station
  function FicheStation({ s, Z, V, vigOk, vigMaj, mob, deb, setDeb, proches, setSel, lab, trProches, src }) {
    const tr = (Z.tr || []).find(t => t.c === s.tr), d = dkm(V.la, V.lo, s.la, s.lo), aQ = s.p === 'CH' ? (s.qp || []).length > 0 : (s.qs || []).some(ok), aH = s.p === 'CH' ? (s.hp || []).length > 0 : (s.hs || []).some(ok);
    const db = deb && aQ || !aH, ch = (s.ch || []).filter(c => ok(c.h)).map(c => ({ ...c, nom: String(c.nom || 'Crue').replace(/\bd du\b/, 'du') })), vieux = s.muet;
    const pv = prevOk(s), tp = trProches[0];
    const vg = s.p === 'CH' ? (ok(s.danger) ? html`<div class="cr3-vg" style=${`background:${NIVF[Math.min(4, s.danger)]};color:${DGC[s.danger]}`}><b><i></i>Danger de crue : ${s.danger} sur 5 (${DGT[s.danger]})</b><span>Degré de danger de l’Office fédéral de l’environnement (OFEV) pour cette station.</span></div>` : null)
      : !vigOk ? html`<div class="cr3-vg" style="background:#F1EEE8;color:#5B6680"><b><i></i>Vigilance crues : données indisponibles</b><span>La carte de vigilance Vigicrues n’a pas pu être lue. Nouvel essai à la prochaine mise à jour.</span></div>`
      : tr ? html`<div class="cr3-vg" style=${`background:${NIVF[tr.v]};color:${NIVP[tr.v]}`}><b><i></i>Vigilance ${NIVA[tr.v]} · ${tr.n}</b><span>${NIVT[tr.v][0].toUpperCase() + NIVT[tr.v].slice(1)} sur ce tronçon surveillé par Vigicrues${vigMaj ? ` (carte de ${hm(vigMaj)})` : ''}.</span></div>`
      : html`<div class="cr3-vg" style="background:#F1EEE8;color:#5B6680"><b><i></i>Cours d’eau sans vigilance Vigicrues</b><span>${tp ? html`Vigicrues ne surveille pas ce cours d’eau à cet endroit. Tronçon surveillé le plus proche : ${tp.n}, <b style=${`display:inline;color:${NIVP[tp.v]}`}>${NIVN[tp.v]}</b>.` : 'Vigicrues ne surveille pas ce cours d’eau à cet endroit.'}</span></div>`;
    const autres = proches.filter(p => p.c !== s.c).slice(0, 5);
    return html`<div class="cr3-fi">
      <p class="cr3-lab">${lab}</p>
      <div class="cr3-nm"><h2>${nomSt(s)}</h2><span>${[sousSt(s) && `Station ${sousSt(s)}`, `à ${d < 1 ? 'moins de 1' : ent(d)}${NB}km de ${V.n}`, s.p === 'CH' && 'Suisse'].filter(Boolean).join(' · ')}</span></div>
      <dl class="cr3-dl">
        ${s.p === 'CH' ? html`<div class="cr3-big"><dt>Débit</dt><dd>${ok(s.q) ? `${qf(s.q)}${NB}m³/s` : '—'}</dd></div><div><dt>Niveau du plan d’eau</dt><dd>${ok(s.h) ? `${dn(s.h)}${NB}m` : '—'}<small>altitude</small></dd></div>`
          : html`<div class="cr3-big"><dt>Hauteur</dt><dd>${ok(s.h) ? `${dn(s.h)}${NB}m` : '—'}</dd></div><div class="cr3-big"><dt>Débit</dt><dd>${ok(s.q) ? `${qf(s.q)}${NB}m³/s` : '—'}</dd></div>`}
        <div><dt>Tendance</dt><dd><${Ten} s=${s}/>${ok(s.dh6) && html`<small>${sg(s.dh6)}${NB}m en 6${NB}h${ok(s.dh24) ? ` · ${sg(s.dh24)}${NB}m en 24${NB}h` : ''}</small>`}</dd></div>
        <div><dt>Dernière mesure</dt><dd style="font-size:14px">${vieux ? html`<span class="cr3-vx">${quand(s.t)}</span>` : quand(s.t)}</dd></div>
      </dl>
      ${vg}
      <div class="cr3-ev"><div class="cr3-evh"><p class="cr3-lab">${pv ? '48 heures et prévision' : 'Les dernières 48 heures'}</p>${aQ && aH && html`<span class="cr-bts"><button type="button" class="cr-bt" aria-pressed=${!db} onClick=${() => setDeb(false)}>${s.p === 'CH' ? 'Niveau' : 'Hauteur'}</button><button type="button" class="cr-bt" aria-pressed=${db} onClick=${() => setDeb(true)}>Débit</button></span>`}</div>
        <${Courbe48} s=${s} h0=${Z.h0} nh=${Z.nh} deb=${db} mob=${mob}/>
        <p class="cr3-src">${pv ? html`Prévision Vigicrues${s.prev.prod ? ` produite ${quand(s.prev.prod)}` : ''} : trait tireté orange ; le voile est la fourchette où le niveau a 80 % de chances de se trouver.` : s.vc ? 'Vigicrues ne publie pas de prévision pour cette station en ce moment (prévisions publiées seulement pour certaines stations, surtout pendant les épisodes de crue).' : s.p === 'FR' ? 'Pas de prévision publiée pour cette station.' : 'Pas de prévision publiée pour cette station dans les données ouvertes de l’OFEV.'}</p></div>
      ${ch.length > 0 && !db && html`<p class="cr3-src"><b style="color:#13224A">Repères :</b> ${ch.map((c, i) => html`${i ? ' · ' : ''}${c.nom} : <b style="color:#C4322B">${dn(c.h)}${NB}m</b>`)}</p>`}
      ${autres.length > 0 && html`<div><p class="cr3-lab">Autres stations proches</p><ul class="cr3-ls">${autres.map(p => html`<li><button type="button" onClick=${() => setSel(p.c)}><span>${nomSt(p)}<em>à ${ent(p.d)}${NB}km${p.p === 'CH' ? ' · Suisse' : ''}</em></span><b>${valSt(p)} <span style=${`color:${TENC[p.ten] || '#5B6680'}`}>${p.muet ? '' : TENA[p.ten] || ''}</span></b></button></li>`)}</ul></div>`}
      <p class="cr3-src">Mesures : ${s.p === 'CH' ? `Office fédéral de l’environnement (OFEV)${src && /existenz/.test(src) ? ', par le relais existenz.ch' : ', données ouvertes LINDAS'}` : html`Hub’Eau Hydrométrie (SCHAPI)${s.vc ? ', Vigicrues' : ''}`}. Les hauteurs se lisent à l’échelle de chaque station : elles ne se comparent pas d’une station à l’autre.</p>
    </div>`;
  }

  return function Crues() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [ck, setCk] = useState('vigilance'), [rid, setRid] = useState('seine-paris'), [deb, setDeb] = useState(false), [deb2, setDeb2] = useState(false);
    const [V] = useState(() => { try { const v = E.ville ? E.ville() : null; return v && v.la != null ? { ...v, n: v.nom || v.n } : null; } catch { return null; } }), [vue, setVue] = useState(null), [Z, setZ] = useState(null), [sel, setSel] = useState(null);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Crues et rivières · Embellie'; document.body.classList.add('ocean'); E.charge('crues').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    // les tuiles des stations autour de la ville (carrés de 1°) : seulement celles qui existent
    useEffect(() => { if (!J || !V) return; if (!Array.isArray(J.zones)) { setZ({ panne: true, s: [] }); return; } const zs = new Set(J.zones), cles = []; for (let a = Math.floor(V.la - .45); a <= Math.floor(V.la + .45); a++) for (let b = Math.floor(V.lo - .65); b <= Math.floor(V.lo + .65); b++) if (zs.has(`${a}_${b}`)) cles.push(`${a}_${b}`);
      if (!cles.length) { setZ({ vide: true, s: [] }); return; }
      const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '';
      Promise.all(cles.map(k => fetch(E.img('crues', `st/${k}.json`) + v, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null))).then(T => { const t = T.filter(Boolean);
        if (!t.length) { setZ({ panne: true, s: [] }); return; }
        const vu = new Set(), s = [], trs = [], fond = { dep: [], pays: [], riv: [], lacs: [] };
        t.forEach(x => { (x.s || []).forEach(y => { if (!vu.has(y.c)) { vu.add(y.c); s.push(y); } }); trs.push(...(x.tr || [])); Object.keys(fond).forEach(k => fond[k].push(...((x.fond || {})[k] || []))); });
        setZ({ s, tr: trs, fond, h0: t[0].h0, nh: t[0].nh || 50, maj: t[0].maj }); }); }, [J, V && V.id]);
    if (err) return html`<main class="stp"><div class="st-in"><div class="cr3-vide" style="margin-top:20px"><b>Crues et rivières : données indisponibles</b>Les données des rivières ne se chargent pas pour l’instant (source ou réseau en panne). Reviens dans un moment. En cas de crue, suivez vigicrues.gouv.fr et les consignes des autorités.</div></div></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des rivières…</p></main>`;
    const VG = J.vigilance || {}, R = (J.rivieres || []).filter(r => r && r.riviere), N = J.nappes || {}, RS = J.restrictions || {}, ET = J.etat || {};
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('crues', f) + v, mois = +J.date.slice(5, 7) - 1, now = Date.now();
    const retard = J.maj && now - Date.parse(J.maj) > 9 * 36e5, vigOk = !!J.vigilance && !(J.maj && now - Date.parse(J.maj) > 12 * 36e5);
    const fia = o => { if (!o) return ''; const t = txt(o.fiabilite_txt); if (t) return t; const f = txt(o.fiabilite); return !f ? '' : f.length < 25 ? `fiabilité des données : ${f}` : f; };
    const ratio = J.taille ? J.taille[1] / J.taille[0] : 1;
    const r0 = R.find(r => r.id === rid) || R.find(r => r.id === 'seine-paris') || R[0];
    const choisir = id => { setRid(id); const el = document.getElementById('cr-courbe'); el && el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    // ---------- la zone de la ville : stations proches, la station principale, tronçons proches ----------
    const zone = V && (vue ? vue === 'zone' : true), Zp = Z && !Z.vide && !Z.panne ? Z : null;
    const proches = Zp ? Zp.s.map(s => ({ ...s, d: dkm(V.la, V.lo, s.la, s.lo) })).filter(s => s.d <= 30 && (ok(s.h) || ok(s.q))).sort((a, b) => (a.muet ? 1 : 0) - (b.muet ? 1 : 0) || a.d - b.d) : [];
    const frais = proches.filter(s => !s.muet), dmin = frais.length ? frais[0].d : 0;
    const princ = frais.filter(s => s.d <= dmin * 2.5 + 3).map(s => [s.d * (s.tr ? 1 : 1.6) * (ok(s.q) ? 1 : 1.15) * (s.lac ? 1.5 : 1), s]).sort((a, b) => a[0] - b[0]).map(x => x[1])[0] || proches[0];
    const S = proches.find(s => s.c === sel) || princ;
    const ordreP = princ ? [princ, ...proches.filter(s => s !== princ)] : proches;
    const trD = t => Math.min(...t.p.map(p => dkm(V.la, V.lo, p[1], p[0])));
    const trProches = Zp && V ? Object.values((Zp.tr || []).reduce((o, t) => { const d = trD(t); if (d <= 15 && (!o[t.c] || o[t.c].d > d)) o[t.c] = { ...t, d }; return o; }, {})).sort((a, b) => b.v - a.v || a.d - b.d) : [];
    const nivZ = trProches.length ? trProches[0].v : null;
    // ---------- la réponse en une ligne ----------
    const c = VG.compte || {}, nbv = (c.jaune || 0) + (c.orange || 0) + (c.rouge || 0);
    const phraseF = !vigOk ? 'Vigilance crues : données indisponibles' : c.rouge ? `Vigilance rouge crues sur ${c.rouge} tronçon${c.rouge > 1 ? 's' : ''}` : c.orange ? `Vigilance orange crues sur ${c.orange} tronçon${c.orange > 1 ? 's' : ''}` : nbv ? `${nbv} tronçon${nbv > 1 ? 's' : ''} en vigilance jaune crues` : 'Aucune vigilance crues en France';
    const phraseZ = !zone ? null : Z == null ? `Chargement des stations autour de ${V.n}…` : Z.panne ? `Stations autour de ${V.n} : données indisponibles` : !S ? `Aucune station de mesure à moins de 30${NB}km de ${V.n}`
      : `${nomSt(S)} : ${valSt(S)}${S.muet || S.ten ? `, ${tenTxt(S)}` : ''}${S.p === 'CH' ? (ok(S.danger) ? `, danger de crue ${S.danger} sur 5` : '') : !vigOk ? ', vigilance indisponible' : S.tr && ok(S.niv) ? `, vigilance ${NIVA[S.niv]}` : ''}`;
    const pill = retard ? { c: '#F6A54C', t: `Mise à jour en retard : dernier calcul ${quand(J.maj).replace(/^le /, 'du ')}` }
      : zone ? (!vigOk ? { c: '#9AA3B5', t: 'Vigilance crues indisponible' } : nivZ ? { c: NIVL[nivZ], t: nivZ >= 2 ? `Vigilance ${NIVA[nivZ]} : ${trProches.filter(t => t.v === nivZ).map(t => t.n).slice(0, 2).join(', ')}` : `Vigilance verte autour de ${V.n}` } : Zp ? { c: '#9AA3B5', t: `Aucun tronçon Vigicrues à moins de 15${NB}km` } : null)
      : vigOk ? { c: c.rouge ? NIVL[4] : c.orange ? NIVL[3] : nbv ? NIVL[2] : '#3FB37A', t: `Carte Vigicrues de ${hm(VG.maj || J.maj)}${VG.reprise ? ' (Vigicrues ne répond pas, dernière carte lue)' : ''}` } : { c: '#9AA3B5', t: 'Vigicrues ne répond pas' };

    // ---------- le haut de page : carte plein cadre, titre posé dessus, fiche à droite (tiroir sur mobile) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const TIROIR = 64, hautT = mob ? 168 : 200, pan = 440, gx = Math.max(24, (Wv - 1240) / 2);
    const Hm = mob ? Math.round(zone ? Math.min(600, Math.max(480, innerHeight * .64)) : Math.min(640, hautT + Wv * ratio * .9 + TIROIR + 30)) : Math.round(Math.min(860, Math.max(580, innerHeight - hh)));
    const CK = [['vigilance', 'Vigilance crues', VG], ['nappes', 'Nappes', N], ['restrictions', 'Restrictions d’eau', RS]].filter(x => x[2].carte), cur = CK.find(x => x[0] === ck) || CK[0] || [], C = cur[2] || {}, k = cur[0];
    let carte;
    if (zone && Zp) {
      carte = html`<${ZoneCarte} Z=${Zp} V=${V} sel=${S ? S.c : null} setSel=${setSel} W=${Wv} H=${Hm} mob=${mob} proches=${ordreP} R=${mob ? 16 : 20} marge=${mob ? [hautT, 10, TIROIR + 64, 10] : [hautT - 30, pan + 20, 50, gx]}/>`;
    } else if (C.carte) {
      // la carte de France, posée dans la place laissée par le titre et la fiche
      const top = mob ? hautT - 18 : 118, bas = mob ? TIROIR + 14 : 46, wa = mob ? Wv : Wv - pan - gx, ha = Hm - top - bas, wi = Math.round(Math.min(wa, ha / ratio)), hi = Math.round(wi * ratio), li = Math.round(mob ? (Wv - wi) / 2 : gx + Math.max(0, (wa - wi) / 2) - 20);
      const bb = J.bbox || [-5.4, 41.2, 9.8, 51.25], vx = V ? (V.lo - bb[0]) / (bb[2] - bb[0]) : -1, vy = V ? (bb[3] - V.la) / (bb[3] - bb[1]) : -1;
      const mk = zone ? (vx > 0 && vx < 1 && vy > 0 && vy < 1 ? [{ x: vx, y: vy, c: '#FFD45A', t: V.n, e: '' }] : []) : k === 'vigilance' ? [...(VG.troncons || []).filter(t => ok(t.x)).slice(0, 8).map(t => ({ x: t.x, y: t.y, c: NIVL[t.niv] || NIVL[2], t: t.nom, e: NIVN[t.niv] })), ...((J.montees || []).filter(m => m.dh24 >= .2).slice(0, 3).map(m => ({ x: m.x, y: m.y, c: '#6EA6E8', t: coursEau(m), e: `+${dn(m.dh24)} m en 24 h` })))] : [];
      carte = html`<img src=${url(C.carte_hd || C.carte)} alt=${`Carte de France : ${String(cur[1]).toLowerCase()}`} style=${`left:${li}px;top:${top}px;width:${wi}px;height:${hi}px`}/>
        ${mk.map(m => html`<span class="cr3-mk" style=${`left:${li + m.x * wi}px;top:${top + m.y * hi}px`}><i style=${`background:${m.c}`}></i>${!mob && html`<span>${m.t} <em>${m.e}</em></span>`}</span>`)}`;
    } else carte = html`<div style="position:absolute;inset:0;background:#0D1B2E"></div>`;
    const titre = html`<div class="cr3-ti"><h1>Crues et rivières</h1><p>${zone ? `Votre zone : ${V.n} · ${dateL(J.date).replace(/ \d{4}$/, '')}` : mob ? `Vigilance crues, hauteurs et débits · ${dateL(J.date).replace(/ \d{4}$/, '')}` : `Vigilance crues, hauteurs et débits des rivières · suivi du ${dateL(J.date)}`}</p></div>`;
    const verdict = html`<div class="cr3-vd"><b>${zone ? phraseZ : phraseF}</b>${pill && html`<span class="cr3-pl"><i style=${`background:${pill.c}`}></i>${pill.t}</span>`}</div>`;
    const sw = V && html`<div class="cr3-sw" role="group" aria-label="Choisir la vue"><button type="button" aria-pressed=${!!zone} onClick=${() => setVue('zone')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>Ma zone<em>${V.n}</em></button><button type="button" aria-pressed=${!zone} onClick=${() => setVue('france')}>France</button></div>`;
    const lay = !zone && CK.length > 1 && html`<div class="cr3-lay" role="group" aria-label="Carte" style=${mob ? `top:${Hm - TIROIR - 52}px` : ''}>${CK.map(([x, l]) => html`<button type="button" aria-pressed=${x === k} onClick=${() => setCk(x)}>${l}</button>`)}</div>`;
    // la fiche : station de la zone, ou la France
    const ficheZone = () => Z == null ? html`<div class="cr3-fi"><p class="cr3-lab">Votre zone</p><p class="cr-p">Chargement des stations autour de ${V.n}…</p></div>`
      : Z.panne ? html`<div class="cr3-fi"><p class="cr3-lab">Votre zone : ${V.n}</p><div class="cr3-vide"><b>Données indisponibles</b>Les mesures des stations autour de ${V.n} ne se chargent pas pour l’instant (source ou réseau en panne). Nouvel essai à la prochaine mise à jour.</div></div>`
      : !S ? html`<div class="cr3-fi"><p class="cr3-lab">Votre zone : ${V.n}</p><div class="cr3-vide"><b>Pas de station de mesure à moins de 30${NB}km</b>${ET.hubeau && ET.hubeau.ok === false ? 'Le réseau des stations (Hub’Eau) ne répond pas en ce moment : nouvel essai à la prochaine mise à jour.' : `Embellie ne trouve aucune station de rivière en service à moins de 30 km de ${V.n}. Ce n’est pas une absence de risque : en cas de pluies fortes, suivez la vigilance météo et les consignes des autorités.`}</div><p class="cr-cov">${(J.couverture || {}).texte || ''}</p></div>`
      : html`<${FicheStation} s=${S} Z=${Zp} V=${V} vigOk=${vigOk} vigMaj=${VG.maj} mob=${mob} deb=${deb2} setDeb=${setDeb2} proches=${ordreP.map(p => ({ ...p }))} setSel=${setSel} trProches=${trProches} src=${(ET.ofev || {}).source} lab=${S === princ ? 'La station principale de votre zone' : 'Station choisie'}/>`;
    const monte = (J.montees || [])[0];
    const ficheFrance = () => html`<div class="cr3-fi"><p class="cr3-lab">En France en ce moment</p>
      ${vigOk ? html`<div class="cr3-nm"><h2>${phraseF}</h2><span>${VG.phrase || ''}</span></div>` : html`<div class="cr3-vide"><b>Vigilance crues : données indisponibles</b>Vigicrues n’a pas répondu${VG.maj ? '' : ' lors de la dernière mise à jour'}. Nouvel essai dans quelques heures. En cas de crue, suivez vigicrues.gouv.fr et les consignes des autorités.</div>`}
      ${vigOk && (VG.troncons || []).length > 0 && html`<ul class="cr3-trl">${VG.troncons.slice(0, 7).map(t => html`<li><span><i style=${`background:${NIVL[t.niv]}`}></i>${t.nom}</span><${PillV} n=${t.niv} court=${1}/></li>`)}${VG.troncons.length > 7 && html`<li><span class="cr-nr">et ${VG.troncons.length - 7} autres tronçons</span></li>`}</ul>`}
      ${(J.montees || []).length > 0 ? html`<div><p class="cr3-lab">Ce qui monte le plus en 24 h</p><ul class="cr3-trl">${J.montees.slice(0, 4).map(m => html`<li><span>${nomSt(m)}<span class="cr-nr"> · ${m.dep || ''}</span></span><b style="color:#2563C9;white-space:nowrap">+${dn(m.dh24)}${NB}m</b></li>`)}</ul></div>`
        : ET.hubeau && ET.hubeau.ok === false ? html`<div class="cr3-vide"><b>Mesures des stations : données indisponibles</b>Hub’Eau n’a pas répondu lors de la dernière mise à jour.</div>` : null}
      ${V ? html`<button type="button" class="xk-more" onClick=${() => setVue('zone')}>Voir les rivières autour de ${V.n}</button>` : html`<p class="cr3-src">Choisis ta ville dans la recherche du site : cette page s’ouvrira sur les rivières de ta zone.</p>`}
      <p class="cr3-src">Vigilance : Vigicrues${VG.maj ? `, carte de ${hm(VG.maj)}` : ''}. ${ET.hubeau && ET.hubeau.ok === false ? '' : `Mesures : Hub’Eau${ET.hubeau && ET.hubeau.stations ? ` (${ent(ET.hubeau.stations)} stations)` : ''}${ET.ofev && ET.ofev.ok ? ', OFEV (Suisse)' : ''}.`}</p></div>`;
    const fiche = zone ? ficheZone() : ficheFrance();
    const legZ = html`<span class="cr3-sbl">${[[NIVL[1], 'tronçon vert'], [NIVL[2], 'jaune'], [NIVL[3], 'orange'], [NIVL[4], 'rouge']].map(([c, t]) => html`<span><i style=${`background:${c}`}></i>${t}</span>`)}<span><i style="background:#6EA6E8;width:8px;height:8px;border-radius:50%"></i>monte</span><span><i style="background:#7BD3A0;width:8px;height:8px;border-radius:50%"></i>baisse</span><span><i style="background:#C8D2E2;width:8px;height:8px;border-radius:50%"></i>stable</span><span><i style="border:1.5px solid #C8D2E2;width:6px;height:6px;border-radius:50%"></i>sans tendance</span></span>`;
    const legF = k === 'nappes' ? html`<span class="cr3-sbl">${['tres_bas', 'bas', 'normal', 'haut', 'tres_haut'].filter(x => (N.couleurs || {})[x]).map(x => html`<span><i style=${`background:${N.couleurs[x]};height:8px`}></i>${(N.libelles || {})[x] || x}</span>`)}</span>`
      : k === 'restrictions' ? html`<span class="cr3-sbl">${Object.keys(RS.couleurs || {}).map(x => html`<span><i style=${`background:${RS.couleurs[x]};height:8px`}></i>${x}</span>`)}</span>`
      : html`<span class="cr3-sbl">${[[NIVL[1], 'vert : pas de risque'], [NIVL[2], 'jaune'], [NIVL[3], 'orange'], [NIVL[4], 'rouge']].map(([c, t]) => html`<span><i style=${`background:${c}`}></i>${t}</span>`)}</span>`;
    const P = N.parts || {}, basses = (P.tres_bas || 0) + (P.bas || 0);
    const band = html`<div class="cr3-sb">${zone && Zp ? html`<span><b>${proches.length}</b> station${proches.length > 1 ? 's' : ''} à moins de 30${NB}km · mesures de ${hm(Zp.maj)}</span>` : html`<span>Vigilance : <b>${vigOk ? (nbv ? `${nbv} tronçon${nbv > 1 ? 's' : ''} en couleur` : 'tout en vert') : 'indisponible'}</b></span>${ok(N.n) && html`<span>Nappes basses : <b>${basses} sur ${N.n}</b></span>`}${ok(RS.departements) && html`<span>Restrictions d’eau : <b>${RS.departements} départements</b></span>`}`}${zone ? legZ : legF}</div>`;
    const haut = mob ? html`<section class="cr3 cr3-m" style="margin-top:-16px">
        <div class="cr3-map" style=${`height:${Hm}px`}>${carte}<div class="cr3-gr"></div><div class="cr3-top">${titre}${verdict}</div>${lay}
          ${sw && html`<div class="cr3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div>`}</div>
        <div class="cr3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}</div></section>`
      : html`<section class="cr3 cr3-d" style="margin-top:-22px">
        <div class="cr3-map" style=${`height:${Hm}px`}>${carte}<div class="cr3-gr"></div>
          <div class="cr3-top">${titre}${verdict}${sw}</div>${lay}
          <aside class="cr3-pn">${fiche}</aside>${band}</div></section>`;

    // ---------- dessous : sections claires ----------
    const pn = RS.par_niveau || {}, avecQ = R.filter(r => r.mot), secs = avecQ.filter(r => sec(r.mot));
    const vtxt = !vigOk ? 'indisponible' : c.rouge || c.orange ? [c.rouge && `${c.rouge} en rouge`, c.orange && `${c.orange} en orange`].filter(Boolean).join(' · ') : nbv ? `${nbv} en jaune` : 'aucun';
    const depZ = zone && V.dep, napZ = depZ && (N.points || []).find(p => p.dep === depZ), rstZ = depZ && RS.liste ? RS.liste[depZ] : undefined, NOMR = { 1: 'vigilance', 2: 'alerte', 3: 'alerte renforcée', 4: 'crise' };
    const chiffres = [
      zone && S && { l: `Près de ${V.n}`, v: valSt(S), c: S.ten === 'monte' ? '#2563C9' : null, s: `${nomSt(S)} · ${tenTxt(S)}` },
      zone && napZ && { l: `Nappe du département (${depZ})`, v: (N.libelles || {})[napZ.cl] || napZ.cl, c: /bas/.test(napZ.cl) ? '#E0703A' : /haut/.test(napZ.cl) ? '#2563C9' : null, s: 'niveau comparé aux mêmes mois depuis 1990' },
      zone && depZ && RS.liste && { l: `Restrictions d’eau (${depZ})`, v: rstZ ? NOMR[rstZ] : 'aucune', c: rstZ >= 3 ? '#C4322B' : rstZ === 2 ? '#E0703A' : rstZ ? '#B98A12' : '#2E8B57', s: 'arrêtés VigiEau en vigueur aujourd’hui' },
      { l: 'Tronçons en vigilance', v: vtxt, c: !vigOk ? '#5B6680' : c.rouge ? '#C4322B' : c.orange ? '#E0703A' : nbv ? '#B98A12' : '#2E8B57', s: vigOk ? [ok(c.vert) && `${ent(c.vert)} en vert`, VG.reprise && 'Vigicrues muet : dernière carte lue'].filter(Boolean).join(' · ') : 'Vigicrues n’a pas répondu' },
      monte ? { l: 'Station qui monte le plus', v: `+${dn(monte.dh24)}${NB}m`, c: '#2563C9', s: `${nomSt(monte)}, en 24 h` } : ET.hubeau && ET.hubeau.ok === false && { l: 'Stations de mesure', v: 'indisponibles', c: '#5B6680', s: 'Hub’Eau n’a pas répondu' },
      avecQ.length > 0 && { l: 'Grandes rivières sous la normale', v: `${secs.length} sur ${avecQ.length}`, c: secs.length > avecQ.length / 2 ? '#E0703A' : null, s: `débit des dernières 24 h comparé à d’habitude pour ${MOISL[mois]}` },
      !zone && ok(N.n) && { l: 'Nappes plus basses que d’habitude', v: `${basses} sur ${N.n}`, c: basses > N.n / 3 ? '#E0703A' : null, s: [`dont ${P.tres_bas || 0} très basses`, fia(N)].filter(Boolean).join(' · ') },
      !zone && ok(RS.departements) && { l: 'Restrictions d’eau', v: `${RS.departements} départements`, c: pn.crise ? '#C4322B' : null, s: [`dont ${pn.crise || 0} en crise`, fia(RS)].filter(Boolean).join(' · ') }].filter(Boolean);
    // les stations de la zone
    const lgZ = ordreP.slice(0, 12), vigCase = s => s.p === 'CH' ? (ok(s.danger) ? html`<span class="cr-vp" style=${`background:${NIVF[Math.min(4, s.danger)]};color:${DGC[s.danger]}`}><i></i>danger ${s.danger}/5</span>` : '—') : !vigOk ? html`<span class="cr-nr">indisponible</span>` : ok(s.niv) ? html`<${PillV} n=${s.niv} court=${1}/>` : html`<span class="cr-nr">non surveillé</span>`;
    const lignesZ = lgZ.map(s => [html`<button type="button" class="st-lk" onClick=${() => { setSel(s.c); scrollTo({ top: 0, behavior: 'smooth' }); }} aria-pressed=${s === S}>${nomSt(s)}</button>${sousSt(s) && html`<span class="cr-nr" style="display:block">${sousSt(s)}</span>`}`, `${ent(s.d)}${NB}km`, s.p === 'CH' ? (ok(s.h) ? html`<span class="cr-nr">${dn(s.h)} m alt.</span>` : '—') : ok(s.h) ? `${dn(s.h)}${NB}m` : '—', ok(s.q) ? `${qf(s.q)}${NB}m³/s` : '—', html`<${Ten} s=${s}/>`, html`<${Spark} vals=${s.p === 'CH' ? (s.hp || []).map(p => p[1]) : s.hs}/>`, vigCase(s)]);
    const fichesZ = lgZ.map(s => ({ t: html`<button type="button" class="st-lk" onClick=${() => { setSel(s.c); scrollTo({ top: 0, behavior: 'smooth' }); }}>${nomSt(s)}</button>`, d: html`<${Spark} vals=${s.p === 'CH' ? (s.hp || []).map(p => p[1]) : s.hs} w=${84} h=${28}/>`,
      s: html`<span>à ${ent(s.d)}${NB}km · </span>${vigCase(s)}`, v: [['Hauteur', s.p === 'CH' ? (ok(s.h) ? `${dn(s.h)} m alt.` : '—') : html`<b>${ok(s.h) ? `${dn(s.h)}${NB}m` : '—'}</b>`], ['Débit', html`<b>${ok(s.q) ? `${qf(s.q)}${NB}m³/s` : '—'}</b>`], ['Tendance', html`<${Ten} s=${s}/>`]] }));
    // ce qui monte le plus en France
    const lignesM = (J.montees || []).slice(0, 10).map(m => [nomSt(m), m.dep || '—', html`<b style="color:#2563C9">+${dn(m.dh24)}${NB}m</b>`, ok(m.dh6) ? `${sg(m.dh6)}${NB}m` : '—', ok(m.h) ? `${dn(m.h)}${NB}m` : '—', !vigOk ? html`<span class="cr-nr">indisponible</span>` : ok(m.niv) ? html`<${PillV} n=${m.niv} court=${1}/>` : html`<span class="cr-nr">non surveillé</span>`]);
    const fichesM = (J.montees || []).slice(0, 10).map(m => ({ t: nomSt(m), d: html`<b style="color:#2563C9">+${dn(m.dh24)}${NB}m</b>`, s: `${m.dep ? `Département ${m.dep} · ` : ''}${ok(m.h) ? `${dn(m.h)} m en ce moment` : ''}`, v: [] }));
    // les grandes rivières (30 jours)
    const pillM = r => r.mot ? html`<span class="st-niv" style=${`background:${motC(r.mot)};color:${/^(très|beaucoup)/.test(r.mot) ? '#fff' : '#13224A'}`}>${r.mot}</span>` : html`<span class="cr-nr">pas de référence</span>`;
    const lignes = R.filter(r => ok(r.h) || ok(r.q)).map(r => [html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)} aria-pressed=${r === r0}>${nom(r)}</button>`, ok(r.h) ? `${dn(r.h)}${NB}m` : '—',
      ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}${NB}m</b>` : '—', ok(r.q) ? `${qf(r.q)}${NB}m³/s` : html`<span class="cr-nr">—</span>`, pillM(r), html`<${Spark} vals=${r.s30}/>`]);
    const fichesR = R.filter(r => ok(r.h) || ok(r.q)).map(r => ({ t: html`<button type="button" class="st-lk" onClick=${() => choisir(r.id)} aria-pressed=${r === r0}>${nom(r)}</button>`, d: html`<${Spark} vals=${r.s30} w=${92} h=${30}/>`,
      s: html`<span style="display:inline-block;margin-top:3px">${pillM(r)}</span>`, v: [['Hauteur', html`<b>${ok(r.h) ? `${dn(r.h)}${NB}m` : '—'}</b>`], ['En 24 h', ok(r.h24) ? html`<b style=${`color:${r.h24 >= .2 ? '#2563C9' : r.h24 <= -.2 ? '#2E8B57' : '#5B6680'}`}>${sg(r.h24)}${NB}m</b>` : '—'], ['Débit', html`<b>${ok(r.q) ? `${qf(r.q)}${NB}m³/s` : '—'}</b>`]] }));
    const sousC = r0 ? [deb ? 'Débit de chaque jour à la station' : 'Hauteur de chaque jour à la station', r0.station && `« ${r0.station} »`].filter(Boolean).join(' ') + ((r0.crues || []).length && !deb ? ' · en rouge, les grandes crues de référence' : '') + (ok(r0.q) && ok(r0.q_hab) ? ` · débit ${qf(r0.q)} m³/s contre ${qf(r0.q_hab)} d’habitude en ${MOISL[mois]}` : '') : '';
    const fiR = fia(RS), fiN = fia(N);
    const comprendre = [['Que veulent dire les couleurs de vigilance ?', 'Vert : pas de vigilance particulière. Jaune : montée des eaux rapide, sans dégâts importants attendus. Orange : crue importante, débordements possibles. Rouge : crue majeure, menace directe sur les personnes et les biens. La vigilance est donnée par tronçon de rivière : un cours d’eau qui n’a pas de tronçon n’est pas surveillé par Vigicrues, ce qui ne veut pas dire qu’il ne peut pas déborder.'],
      ['Comment est calculée la tendance ?', 'On compare la dernière hauteur mesurée à celle d’il y a 6 heures : « en hausse » à partir de +3 cm, « en baisse » à partir de −3 cm, « stable » entre les deux. Une station qui n’a rien envoyé depuis plus de 6 heures est marquée « pas de mesure récente ».'],
      ['Pourquoi une hauteur peut-elle être négative ?', 'La hauteur se lit à l’échelle propre à chaque station, dont le zéro est fixé localement : elle peut être négative, et on ne compare pas deux stations entre elles. Le débit, en mètres cubes par seconde, se compare au débit habituel du même mois. En Suisse, l’Office fédéral de l’environnement donne le niveau en altitude du plan d’eau.'],
      ['D’où viennent les prévisions ?', 'Vigicrues publie des prévisions de hauteur et de débit pour ses stations de prévision, surtout pendant les épisodes de crue, avec une fourchette où le niveau a 80 % de chances de se trouver. Embellie les montre telles quelles, avec leur heure de production, sans rien calculer ; une prévision de plus de 48 heures n’est plus montrée. Quand il n’y en a pas, rien n’est affiché.'],
      ['Qu’est-ce qu’une nappe basse ?', 'On compare le niveau du jour à celui des mêmes mois depuis 1990, avec une station de longue durée par département : « bas » ou « très bas » veut dire que le niveau fait partie des plus bas observés à cette saison.'],
      ['Quelles zones sont couvertes ?', (J.couverture || {}).texte || 'France métropolitaine (Vigicrues, Hub’Eau).'],
      ['Qui fait foi en cas de crue ?', 'La vigilance officielle est celle de vigicrues.gouv.fr, et les consignes sont celles des préfectures et des mairies. En Suisse, les dangers naturels sont publiés par la Confédération (natural-hazards.ch). Embellie résume ces données sans les remplacer.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    return html`<main class="stp"><div class="st-in">${haut}
      ${zone && proches.length > 0 && html`<${StBloc} titre=${`Les rivières autour de ${V.n}`} sous=${`Stations de mesure à moins de 30 km, de la principale à la plus lointaine · tendance sur 6 heures · touche une station pour l’afficher en haut`}>${mob ? html`<${xk.Fiches} items=${fichesZ} grille=${3}/>` : html`<div class="cr-tw cr-tz"><${StTab} tetes=${['Station', 'Distance', 'Hauteur', 'Débit', 'Tendance', '48 h', 'Vigilance']} al=${['l', 'r', 'r', 'r', 'l', 'r', 'l']} lignes=${lignesZ}/></div>`}</${StBloc}>`}
      <${StBloc} titre=${zone ? `${V.n} et la France en chiffres` : 'La France en chiffres'} sous=${`Dernier calcul : ${quand(J.maj)} (mise à jour toutes les 3 heures)`}><${StChiffres} items=${chiffres}/></${StBloc}>
      ${lignesM.length > 0 && html`<${StBloc} titre="Les stations qui montent le plus" sous="Plus forte hausse de la hauteur en 24 heures parmi toutes les stations françaises en service">${mob ? html`<${xk.Fiches} items=${fichesM} max=${5}/>` : html`<div class="cr-tw"><${StTab} tetes=${['Station', 'Département', 'En 24 h', 'En 6 h', 'Hauteur', 'Vigilance']} al=${['l', 'l', 'r', 'r', 'r', 'l']} lignes=${lignesM}/></div>`}</${StBloc}>`}
      ${lignes.length > 0 && html`<div id="cr-rivs"><${StBloc} titre="Les grandes rivières" sous=${`Hauteur et débit maintenant, évolution sur 24 heures, débit comparé à d’habitude pour ${MOISL[mois]} · touche une rivière pour voir ses 30 derniers jours`}>${mob ? html`<${xk.Fiches} items=${fichesR} grille=${3}/>` : html`<div class="cr-tw"><${StTab} tetes=${['Rivière', 'Hauteur', 'En 24 h', 'Débit', 'Par rapport à d’habitude', '30 jours']} al=${['l', 'r', 'r', 'r', 'l', 'r']} lignes=${lignes}/></div>`}</${StBloc}></div>`}
      ${!lignes.length && html`<${StBloc} titre="Les grandes rivières"><div class="cr3-vide"><b>Données indisponibles</b>Les mesures des grandes rivières n’ont pas pu être lues lors de la dernière mise à jour (Hub’Eau). Nouvel essai dans quelques heures.</div></${StBloc}>`}
      <div class="cr-row">${r0 && html`<div class="cr-l" id="cr-courbe"><${StBloc} titre=${`${nom(r0)}, les 30 derniers jours`} sous=${sousC} droite=${(r0.s30q || []).some(ok) ? html`<span class="cr-bts"><button type="button" class="cr-bt" aria-pressed=${!deb} onClick=${() => setDeb(false)}>Hauteur</button><button type="button" class="cr-bt" aria-pressed=${deb} onClick=${() => setDeb(true)}>Débit</button></span>` : null}><${Courbe} r=${r0} date=${J.date} deb=${deb && (r0.s30q || []).some(ok)} mob=${mob}/></${StBloc}></div>`}
        <div class="cr-r">${N.parts ? html`<${StBloc} titre="Les nappes" sous="Niveau des nappes souterraines par rapport aux mêmes mois depuis 1990"><${Parts} parts=${N.parts} couleurs=${N.couleurs || {}} libelles=${N.libelles || {}} ordre=${['tres_bas', 'bas', 'normal', 'haut', 'tres_haut']}/>${N.phrase && html`<p class="cr-p">${N.phrase}</p>`}${fiN && html`<p class="cr-fi">${fiN}</p>`}</${StBloc}>` : html`<${StBloc} titre="Les nappes"><p class="cr-p">Données indisponibles pour l’instant (Hub’Eau Piézométrie).</p></${StBloc}>`}
          ${RS.par_niveau ? html`<${StBloc} titre="Restrictions d’eau" sous="Départements par niveau de restriction le plus élevé"><${Parts} parts=${pn} couleurs=${RS.couleurs || {}} libelles=${{}} ordre=${Object.keys(RS.couleurs || pn)}/>${RS.phrase && html`<p class="cr-p">${RS.phrase}</p>`}${fiR && html`<p class="cr-fi">${fiR}</p>`}</${StBloc}>` : html`<${StBloc} titre="Restrictions d’eau"><p class="cr-p">Données indisponibles pour l’instant (VigiEau).</p></${StBloc}>`}</div></div>
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
