// page de suivi « Cyclones tropicaux » (#cyclones), données de la branche cyclones : d/cyclones/jour.json et ses cartes
(window.EMB_PAGES = window.EMB_PAGES || {}).cyclones = E => {
  const { html, useState, useEffect, NB, fr, paris, useMob, StChiffres, StBloc, StTab, StComp, SvAnnee } = E;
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
  const d1 = v => ok(v) ? fr(Math.round(+v * 10) / 10) : '—';
  const aceF = v => ok(v) && Math.abs(v) < 100 ? d1(v) : ent(v);
  const rang = n => n === 1 ? '1ᵉʳ' : `${n}ᵉ`;
  const ORDRE = ['atl_nord', 'pac_ne', 'pac_no', 'indien_nord', 'indien_so', 'australie', 'pac_sud'];
  const ETAT = e => !e || e === 'calme' ? '#2E8B57' : /surveill|vigil/.test(e) ? '#E8962E' : '#C4322B';
  const CATC = { '-1': '#8FB8E8', 0: '#58C4A4', 1: '#F6D06A', 2: '#F6A54C', 3: '#E5612A', 4: '#C3262F', 5: '#8E1B6E' };
  const coulCat = c => CATC[c] || '#B8C4D6';
  const RAD = Math.PI / 180;
  const distKm = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
  const kmT = d => `${ent(d < 100 ? Math.max(10, Math.round(d / 10) * 10) : d < 1000 ? Math.round(d / 50) * 50 : Math.round(d / 100) * 100)}${NB}km`;
  const M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const jourC = iso => { const p = paris(Date.parse(iso)); return `${p.j.slice(0, 3)}. ${p.d}`; };
  const jourH = iso => { const p = paris(Date.parse(iso)); return `${p.j} ${p.d} ${p.m} à ${p.h}${NB}h`; };
  const NIV = { fort: 3, possible: 2, surveiller: 1 };
  const menMax = a => Math.max(0, ...(a.menaces || []).map(m => NIV[m.niveau] || 0));
  const catLong = a => a.cat >= 1 ? `Catégorie ${a.cat} sur 5` : a.cat === 0 ? 'Tempête tropicale' : a.cat === -1 ? 'Dépression tropicale' : 'Force inconnue';
  const catCourt = a => a.cat >= 1 ? `Cat. ${a.cat}` : a.cat === 0 ? 'Tempête' : a.cat === -1 ? 'Dépression' : '—';
  const vers = v => v ? `vers ${/^[aeiouéèo]/i.test(v) ? 'l’' : 'le '}${v}` : '';
  const proche = (a, TER) => { let r = null; for (const t of TER) if (ok(t.la) && ok(a.la)) { const d = distKm(a.la, a.lo, t.la, t.lo); if (!r || d < r.d) r = { t, d }; } return r; };
  const procheP = (a, TER) => { let r = null; for (const p of a.prevu || []) for (const t of TER) if (ok(p[0]) && ok(t.la)) { const d = distKm(p[0], p[1], t.la, t.lo); if (!r || d < r.d) r = { t, d, iso: p[4] }; } return r; };

  const CSS = `.cy-lg{display:flex;flex-wrap:wrap;gap:3px 9px}.cy-lg span{display:inline-flex;align-items:center;gap:5px}.cy-lg i{display:block;width:9px;height:9px;border-radius:50%}
.cy-lt{color:#D6DEEA}.cy-bar{background:#0E1A33;color:#fff;font-size:12px;padding:8px 14px 9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;border-radius:0 0 14px 14px;margin-top:-1px}.cy-bar .cy-pos{margin-left:auto}.cy-cb .st-cw{border-bottom-left-radius:0;border-bottom-right-radius:0}@media (max-width:899px){.cy-bar{border-radius:0 0 10px 10px}.cy-bar .cy-pos{margin-left:0}}.st-nom.st-terr::before{content:"◆ ";color:#FFD45A}.st-nom.st-sys{background:rgba(14,26,51,.8);border-radius:6px;padding:2px 7px;transform:translate(10px,-50%)}
.cy-ch{display:flex;flex-wrap:wrap;gap:6px}.cy-ch span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.cy-ch i{display:block;width:8px;height:8px;border-radius:50%}.cy-ch em{font-style:normal;color:#5B6680}
.cy-sous{display:block;font-weight:400;color:#5B6680;font-size:12px}.cy-mu{color:#5B6680}.cy-cats{display:block;max-width:420px;margin-top:8px}.cy-cats span{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;color:#13224A;font-size:13px}.cy-cats b{font-weight:400;display:flex;align-items:center;gap:8px}.cy-cats i{display:block;width:10px;height:10px;border-radius:50%}
.cy-a{color:inherit;text-decoration:none}.cy-a:hover{text-decoration:underline}
@media (max-width:899px){.cy-tw .st-tab{min-width:640px}.cy-tw .st-tab th,.cy-tw .st-tab td{padding-right:8px}}
.cy2-hd{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:6px 20px}.cy2-hd h1{margin:0}.cy2-hd p{margin:2px 0 0;font-size:13px}
.cy2-vd{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;background:#fff;border:1px solid #E6E2DA;border-radius:14px;padding:14px 18px}.cy2-vd b{font-size:21px;letter-spacing:-.01em}.cy2-vd .cy2-pl{margin-left:0}.cy2-vd .cy2-qd{margin-left:auto;font-size:12.5px;color:#5B6680}
.cy2-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:600}.cy2-pl i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor}
.cy2-v0{background:#E6F4EC;color:#1D6B43}.cy2-v1{background:#FFF0DB;color:#8A4B00}.cy2-v2{background:#FDE3E0;color:#A5180B}
.cy2-bd{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap;line-height:1.35}
.cy2-ech{display:inline-flex;gap:3px;vertical-align:middle}.cy2-ech i{display:block;width:16px;height:7px;border-radius:2px}
.cy2-hero{display:grid;grid-template-columns:minmax(0,1fr) 370px;background:#fff;border:1px solid #E6E2DA;border-radius:16px;overflow:hidden}
.cy2-hero .cy2-zw{border-radius:0}
.cy2-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.cy2-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.cy2-nm h2{margin:0;font:700 32px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.cy2-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:3px}
.cy2-cat{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px}.cy2-cx{margin:-4px 0 0;font-size:12.5px;color:#5B6680;line-height:1.4}
.cy2-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.cy2-dl div{min-width:0}.cy2-dl dt{font-size:12px;color:#5B6680}.cy2-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.cy2-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}.cy2-dl .cy2-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.cy2-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4}.cy2-mn b{display:flex;align-items:center;gap:7px;font-size:14.5px}.cy2-mn b i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor;flex:none}.cy2-mn span{display:block;color:#13224A;margin-top:2px}
.cy2-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.cy2-src a{color:#13224A}.cy2-vx{color:#8A4B00;font-weight:600}
.cy2-zw{position:relative;overflow:hidden;background:#1F416E;border-radius:14px}.cy2-zw img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}.cy2-zw svg{position:absolute;left:0;top:0;display:block}
.cy2-zl{display:flex;flex-wrap:wrap;gap:4px 16px;background:#0E1A33;color:#D6DEEA;font-size:12px;padding:8px 14px}.cy2-zl span{display:inline-flex;align-items:center;gap:6px}.cy2-zl svg{flex:none}
.cy2-h2{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:6px 0 -4px}.cy2-h2 h2{margin:0;font:700 19px/1.3 Geist,system-ui,sans-serif;color:#13224A}.cy2-h2 p{margin:0;font-size:13px;color:#5B6680}
.cy2-gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.cy2-ca{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:#fff;border:1px solid #E6E2DA;border-radius:14px;padding:0;overflow:hidden;cursor:pointer}.cy2-ca:hover{border-color:#B9B2A4}.cy2-ca[aria-pressed=true]{outline:2px solid #13224A;outline-offset:-1px}
.cy2-cb{padding:11px 14px 13px;display:flex;flex-direction:column;gap:5px}.cy2-ct{display:flex;align-items:center;justify-content:space-between;gap:10px}.cy2-ct b{font-size:17px}.cy2-cs{font-size:13px;color:#5B6680}.cy2-cm{font-size:13px;display:flex;align-items:center;gap:6px}.cy2-cm i{display:block;width:8px;height:8px;border-radius:50%;flex:none}
.cy2-sw{display:flex;flex-wrap:wrap;gap:6px}.cy2-sw button{display:inline-flex;align-items:center;gap:7px;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.cy2-sw button i{display:block;width:9px;height:9px;border-radius:50%}.cy2-sw button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.cy2-calme{background:#fff;border:1px solid #E6E2DA;border-radius:16px;padding:26px 26px 22px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px 34px}.cy2-calme h2{margin:0;font:700 30px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em}.cy2-calme p{margin:6px 0 0;font-size:14.5px;line-height:1.5}
.cy2-sl{margin:0;padding:0;list-style:none;font-size:14px}.cy2-sl li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:8px 0}.cy2-sl li span:last-child{color:#5B6680;text-align:right}.cy2-sl b{font-weight:600}
.cy2-om{display:flex;flex-wrap:wrap;gap:6px}.cy2-om span{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid #E6E2DA;border-radius:999px;padding:4px 10px;font-size:12.5px}.cy2-om i{display:block;width:8px;height:8px;border-radius:50%}.cy2-om em{font-style:normal;color:#5B6680}
/* B : carte plein cadre */
.cy2-bw{position:relative;margin:0 calc(50% - 50vw);background:#0E1A33}.cy2-bm{position:relative;overflow:hidden}
.cy2-ws{position:absolute;inset:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}.cy2-ws::-webkit-scrollbar{display:none}.cy2-wi{position:relative;height:100%}.cy2-wi img{position:absolute;top:0;height:100%;max-width:none}
.cy2-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;display:flex;align-items:center;gap:7px}.cy2-mk i{display:block;width:18px;height:18px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 6px rgba(255,255,255,.18)}.cy2-mk span{position:absolute;left:24px;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:8px;padding:3px 8px;font:600 13px Geist,system-ui,sans-serif}.cy2-mk span em{font-style:normal;font-weight:400;color:#C8D2E2}
.cy2-ov{position:absolute;left:max(16px,calc((100vw - 1240px)/2));top:14px;display:flex;flex-direction:column;gap:8px;align-items:flex-start;z-index:2;max-width:calc(100% - 440px)}
.cy2-ov .cy2-sw button{background:rgba(14,26,51,.82);border-color:rgba(255,255,255,.25);color:#fff}.cy2-ov .cy2-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.cy2-vb{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;background:rgba(14,26,51,.86);color:#fff;border-radius:12px;padding:9px 13px}.cy2-vb b{font-size:17px}
.cy2-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:14px;bottom:54px;width:380px;z-index:2;background:#fff;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.cy2-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.cy2-sb b{color:#fff;font-weight:600}
.cy2-ti{position:relative;background:#fff;border-radius:18px 18px 0 0;margin-top:-18px;z-index:2}.cy2-ti::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.cy2-bsw{padding:10px 14px;overflow-x:auto;scrollbar-width:none}.cy2-bsw .cy2-sw{flex-wrap:nowrap}.cy2-bsw .cy2-sw button{flex:none;background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.25);color:#fff}.cy2-bsw .cy2-sw button[aria-pressed=true]{background:#fff;color:#13224A}
.cy2-bvm{padding:10px 14px 0;color:#fff;display:flex;flex-direction:column;gap:6px}.cy2-bvm b{font-size:18px}
.cy2-pn .cy2-calme{grid-template-columns:1fr;border:0;padding:18px 18px}.cy2-pn .cy2-calme>div+div{display:none}.cy2-pn .cy2-calme h2{font-size:26px}
.cy2-bm .cy2-zw{border-radius:0}.cy2-bw>.cy2-zl{padding-bottom:28px}
/* C */
.cy2-cgr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:start}.cy2-cgr.n1{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}.cy2-cgr.n2{grid-template-columns:repeat(2,minmax(0,1fr))}
.cy2-vc{background:#fff;border:1px solid #E6E2DA;border-radius:16px;overflow:hidden}.cy2-vc .cy2-zw{border-radius:0}.cy2-vc .cy2-fi{padding:14px 16px 16px;gap:10px}.cy2-vc .cy2-nm h2{font-size:24px}
@media (max-width:899px){.cy2-hero{grid-template-columns:1fr;border-radius:12px}.cy2-fi{padding:14px 14px 16px}.cy2-nm h2{font-size:28px}.cy2-vd{padding:12px 14px}.cy2-vd b{font-size:19px;width:100%}.cy2-vd .cy2-qd{margin-left:0}.cy2-calme{grid-template-columns:1fr;padding:18px 16px}.cy2-calme h2{font-size:25px}.cy2-gr{grid-template-columns:1fr}.cy2-cgr,.cy2-cgr.n1,.cy2-cgr.n2{grid-template-columns:1fr}.cy2-zw{border-radius:12px}.cy2-h2{flex-direction:column;gap:2px}}`;
  const css = () => { if (!document.getElementById('css-cyclones')) { const s = document.createElement('style'); s.id = 'css-cyclones'; s.textContent = CSS; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };

  // ---------- petits morceaux communs ----------
  const Badge = ({ a, court }) => html`<span class="cy2-bd" style=${`background:${a.couleur || coulCat(a.cat)};color:${a.cat >= 3 ? '#fff' : '#13224A'}`}>${court ? catCourt(a) : catLong(a)}</span>`;
  const Echelle = ({ a }) => a.cat >= 1 ? html`<span class="cy2-ech" aria-hidden="true">${[1, 2, 3, 4, 5].map(k => html`<i style=${`background:${k <= a.cat ? coulCat(k) : '#E6E2DA'}`}></i>`)}</span>` : null;
  // la menace pour l'outre-mer : la phrase qui répond à « est-ce que ça nous concerne ? »
  const menace = (a, TER) => { const mn = (a.menaces || []).slice().sort((x, y) => (NIV[y.niveau] || 0) - (NIV[x.niveau] || 0) || x.dist_km - y.dist_km), m0 = mn[0], n = m0 ? NIV[m0.niveau] || 0 : 0, pr = proche(a, TER), pp = procheP(a, TER);
    if (m0) return { n: n >= 2 ? 2 : 1, t: n >= 2 ? `Menace pour ${mn.filter(m => NIV[m.niveau] >= 2).map(m => m.territoire).join(', ')}` : `À surveiller : ${mn.map(m => m.territoire).join(', ')}`,
      x: `Passage prévu à ${kmT(m0.dist_km)} de ${m0.territoire}${m0.quand ? ` ${m0.quand} (heure locale)` : ''}${ok(m0.vent_kmh) ? `, vent jusqu’à ${ent(m0.vent_kmh)}${NB}km/h` : ''}.` };
    return { n: 0, t: 'Aucun territoire français menacé', x: pr ? `Le plus proche : ${pr.t.nom}, à ${kmT(pr.d)}${pp && pp.t.nom === pr.t.nom && pp.d < pr.d - 150 ? ` (${kmT(pp.d)} au plus près, ${jourC(pp.iso)})` : ''}.` : '' }; };
  const Menace = ({ a, TER }) => { const m = menace(a, TER); return html`<div class=${'cy2-mn cy2-v' + m.n}><b><i></i>${m.t}</b>${m.x && html`<span>${m.x}</span>`}</div>`; };

  // la fiche d'un système
  function Fiche({ a, J, TER, lab, compact, now, sansTete }) {
    const BAS = J.bassins || {}, b = BAS[a.bassin] || {}, d = a.dep || {}, cat = (J.categories || []).find(c => c.cat === a.cat), vieux = now - Date.parse(a.maj) > 30 * 36e5;
    const pv = (a.prevu || []).filter(p => p[4]), fin = pv.length ? pv[pv.length - 1][4] : null;
    return html`<div class="cy2-fi">
      ${!sansTete && html`${lab && html`<p class="cy2-lab">${lab}</p>`}
      <div class="cy2-nm"><h2>${a.nom}</h2><span>${M1(a.type || 'système')} · ${b.nom || ''}</span></div>`}
      <div class="cy2-cat"><${Badge} a=${a}/><${Echelle} a=${a}/>${/\(([^)]+)\)/.test(a.cat_txt || '') && html`<span class="cy-mu" style="font-size:13px">${a.cat_txt.match(/\(([^)]+)\)/)[1]}</span>`}</div>
      ${!compact && cat && html`<p class="cy2-cx">${a.cat >= 1 ? html`La catégorie, de 1 à 5, mesure le vent moyen. Ici : <b>${cat.kmh}${NB}km/h</b>.` : `Vent moyen de ${cat.kmh} km/h : en dessous de 119 km/h, ce n’est pas encore un cyclone.`}</p>`}
      <dl class="cy2-dl">
        <div class="cy2-big"><dt>Vent moyen</dt><dd>${ok(a.vent_kmh) ? `${ent(a.vent_kmh)}${NB}km/h` : '—'}</dd></div>
        <div><dt>Se déplace</dt><dd>${d.vers ? vers(d.vers) : '—'}${ok(d.kmh) && html`<small>à ${ent(d.kmh)}${NB}km/h</small>`}</dd></div>
        ${ok(a.pression) && html`<div><dt>Pression au centre</dt><dd>${ent(a.pression)}${NB}hPa</dd></div>`}
        ${fin && html`<div><dt>Prévision</dt><dd>jusqu’au ${jourC(fin)}${ok(a.vent_max_prevu_kmh) && a.vent_max_prevu_kmh > (a.vent_kmh || 0) ? html`<small>jusqu’à ${ent(a.vent_max_prevu_kmh)}${NB}km/h</small>` : html`<small>${pv.length} positions prévues</small>`}</dd></div>`}
        ${a.pays && html`<div><dt>Pays proches</dt><dd>${a.pays}</dd></div>`}
      </dl>
      <${Menace} a=${a} TER=${TER}/>
      <p class="cy2-src">${vieux ? html`<span class="cy2-vx">Dernière donnée reçue ${jourH(a.maj)} : pas de nouvelle position depuis.</span>` : `Position du ${jourH(a.maj)} (heure de Paris).`} Source ${a.source || 'GDACS'}${a.lien && html` · <a href=${a.lien} target="_blank" rel="noopener">fiche détaillée ↗</a>`}</p>
    </div>`;
  }

  // la carte zoomée sur un système : image (carte dédiée si le calcul la fournit, sinon carte du bassin recadrée) + trajectoires et noms dessinés par-dessus, nets
  function ZoomCarte({ a, J, url, TER, ratio = 1.6, petit, H: Hf, legende = true, marge = [0, 0, 0, 0] }) {
    const [ref, W] = xk.useW();
    const B = (J.bassins || {})[a.bassin], M = J.monde || {};
    const Z = a.zoom && a.zoom.carte && a.zoom.bbox && a.zoom.taille ? { src: url(a.zoom.carte), b: a.zoom.bbox, t: a.zoom.taille, nu: true }
      : B && B.carte && B.bbox && B.taille ? { src: url(B.carte), b: B.bbox, t: B.taille } : M.carte && M.bbox && M.taille ? { src: url(M.carte_hd || M.carte), b: M.bbox, t: M.taille_hd || M.taille } : null;
    const [mt, mr, mb, ml] = marge, Wd = W || 0, Hh = Hf || Math.round(Wd / ratio), Wf = Math.max(80, Wd - ml - mr), Hb = Math.max(80, Hh - mt - mb), rt = Hf && Wd ? Wf / Hb : ratio;
    let corps = null;
    if (Z && Wd > 0 && ok(a.la)) {
      const b = Z.b, [iw, ih] = Z.t, ppl = iw / (b[2] - b[0]), ppa = ih / (b[3] - b[1]);
      const bc = (b[0] + b[2]) / 2, L = lo => lo + 360 * Math.round((bc - lo) / 360);   // la longitude la plus proche du centre de l'image (passage de 180°)
      const P = (la, lo) => [(L(lo) - b[0]) * ppl, (b[3] - la) * ppa];
      const t0 = Date.parse(a.maj) - 3.5 * 864e5, passe = (a.passe || []).filter(p => ok(p[0])), prevu = (a.prevu || []).filter(p => ok(p[0]));
      const pr = proche(a, TER), cadre = [...passe.filter(p => !p[4] || Date.parse(p[4]) >= t0), [a.la, a.lo], ...prevu, ...(pr && pr.d < 2000 ? [[pr.t.la, pr.t.lo]] : [])].map(p => P(p[0], p[1]));
      let x0 = Math.min(...cadre.map(p => p[0])), x1 = Math.max(...cadre.map(p => p[0])), y0 = Math.min(...cadre.map(p => p[1])), y1 = Math.max(...cadre.map(p => p[1]));
      const pad = (petit ? 2.5 : 3.5) * ppl; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
      const mn = (petit ? 14 : 16) * ppl; if (x1 - x0 < mn) { const c = (x0 + x1) / 2; x0 = c - mn / 2; x1 = c + mn / 2; }
      let w = x1 - x0, h = y1 - y0; if (w / h < rt) { const nw = h * rt; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / rt; y0 -= (nh - h) / 2; h = nh; }
      if (w <= iw) x0 = Math.max(0, Math.min(iw - w, x0)); if (h <= ih) y0 = Math.max(0, Math.min(ih - h, y0));
      const s = Wf / w, X = (la, lo) => { const p = P(la, lo); return [(p[0] - x0) * s + ml, (p[1] - y0) * s + mt]; }, f = n => n.toFixed(1);
      const cur = X(a.la, a.lo), r = petit ? 7 : 10, sud = a.la < 0 ? -1 : 1, cc = a.couleur || coulCat(a.cat);
      const spir = [0, 180].map(s0 => Array.from({ length: 12 }, (_, k) => { const an = (s0 + sud * k * 9) * RAD, rr = r * (1 + k * .09); return `${k ? 'L' : 'M'}${f(cur[0] + rr * Math.cos(an))} ${f(cur[1] - rr * Math.sin(an))}`; }).join(''));
      const prv = [[a.la, a.lo], ...prevu].map(p => X(p[0], p[1])), path = prv.map((p, k) => `${k ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('');
      const seg = passe.concat([[a.la, a.lo, a.vent_kmh, a.cat]]).map(p => [X(p[0], p[1]), p[3]]);
      // étiquettes des jours prévus (une par jour, heure de Paris), territoires, nom du système
      let jv = ''; const jl = prevu.map(p => { const j = p[4] ? jourC(p[4]) : ''; if (!j || j === jv) return null; jv = j; const q = X(p[0], p[1]); return { x: q[0] + 8, y: q[1] + 4, t: j, f: petit ? 11 : 12, ancre: 'start', p: 2, dys: [0, -14, 14], k: 'j' }; }).filter(Boolean);
      const ter = TER.map(t => ({ t, q: ok(t.la) ? X(t.la, t.lo) : null })).filter(o => o.q && o.q[0] > -20 && o.q[0] < Wd + 20 && o.q[1] > -20 && o.q[1] < Hh + 20);
      const tl = ter.map(o => ({ x: o.q[0] + 8, y: o.q[1] + 4, t: o.t.nom, f: petit ? 11 : 12.5, ancre: o.q[0] > Wd - 110 ? 'end' : 'start', p: 3, dys: [0, -13, 13], k: 't', ...(o.q[0] > Wd - 110 ? { x: o.q[0] - 8 } : {}) }));
      const nl = { x: cur[0] + r + 8, y: cur[1] - r - 2, t: `${a.nom}${ok(a.vent_kmh) && !petit ? ` · ${ent(a.vent_kmh)} km/h` : ''}`, f: petit ? 13 : 15, ancre: cur[0] > Wd * .7 ? 'end' : 'start', p: 9, dys: [0, 2 * r + 14, -10], k: 'n', ...(cur[0] > Wd * .7 ? { x: cur[0] - r - 8 } : {}) };
      const eti = E.sansChevauchement([nl, ...tl, ...jl], { W: Wd, haut: 2, bas: Hh - 2 });
      const lien = pr && ter.some(o => o.t === pr.t) && pr.d > 150 && (a.menaces || []).length === 0 ? X(pr.t.la, pr.t.lo) : null;
      const cone = Z.nu && Array.isArray(a.cone_geo) && a.cone_geo.length > 2 ? a.cone_geo.map((p, k) => { const q = X(p[0], p[1]); return `${k ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z' : null;
      corps = html`<img src=${Z.src} alt="" style=${`left:${f(ml - x0 * s)}px;top:${f(mt - y0 * s)}px;width:${f(iw * s)}px;height:${f(ih * s)}px`}/>
        <svg width=${Wd} height=${Hh} viewBox=${`0 0 ${Wd} ${Hh}`} role="img" aria-label=${`Carte zoomée sur ${a.nom_complet || a.nom} : trajectoire passée, prévue et cône d’incertitude`}>
          ${cone && html`<path d=${cone} fill="#fff" fill-opacity=".14" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`}
          ${lien && html`<line x1=${f(cur[0])} y1=${f(cur[1])} x2=${f(lien[0])} y2=${f(lien[1])} stroke="#FFD45A" stroke-opacity=".75" stroke-width="1.2" stroke-dasharray="2 4"/>
            <text x=${f((cur[0] + lien[0]) / 2)} y=${f((cur[1] + lien[1]) / 2 - 6)} text-anchor="middle" font-size=${petit ? 11 : 12.5} font-weight="600" fill="#FFE7A3" paint-order="stroke" stroke="#0E1A33" stroke-width="3">${kmT(pr.d)}</text>`}
          ${seg.slice(1).map((q, k) => html`<line x1=${f(seg[k][0][0])} y1=${f(seg[k][0][1])} x2=${f(q[0][0])} y2=${f(q[0][1])} stroke=${ok(q[1]) ? coulCat(q[1]) : '#B8C4D6'} stroke-width=${petit ? 3 : 4} stroke-linecap="round"/>`)}
          <path d=${path} fill="none" stroke="#fff" stroke-width=${petit ? 1.8 : 2.2} stroke-dasharray="5 5" stroke-opacity=".95"/>
          ${prv.slice(1).map(q => html`<circle cx=${f(q[0])} cy=${f(q[1])} r=${petit ? 2.6 : 3.4} fill="#1F416E" stroke="#fff" stroke-width="1.4"/>`)}
          ${ter.map(o => html`<path d=${`M${f(o.q[0])} ${f(o.q[1] - 5)}l5 5l-5 5l-5 -5z`} fill="#FFD45A" stroke="#0E1A33" stroke-width="1"/>`)}
          <circle cx=${f(cur[0])} cy=${f(cur[1])} r=${r * 1.9} fill="#fff" fill-opacity=".16"/>
          ${spir.map(d => html`<path d=${d} fill="none" stroke=${cc} stroke-width=${petit ? 2.4 : 3} stroke-linecap="round"/>`)}
          <circle cx=${f(cur[0])} cy=${f(cur[1])} r=${r} fill=${cc} stroke="#fff" stroke-width="2"/>
          ${eti.map(l => html`<text x=${f(l.x)} y=${f(l.y)} text-anchor=${l.ancre} font-size=${l.f} font-weight=${l.k === 'n' ? 700 : l.k === 't' ? 600 : 500} fill=${l.k === 't' ? '#FFE7A3' : l.k === 'j' ? '#DCE6F5' : '#fff'} paint-order="stroke" stroke="#0E1A33" stroke-width=${l.k === 'n' ? 4 : 3} stroke-linejoin="round">${l.t}</text>`)}
        </svg>`;
    }
    return html`<div><div class="cy2-zw" ref=${ref} style=${`height:${Hh || (Hf || 260)}px`}>${corps}</div>
      ${legende && html`<div class="cy2-zl"><span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke=${a.couleur || '#F6D06A'} stroke-width="4" stroke-linecap="round"/></svg>déjà parcouru (couleur = force)</span>
        <span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/></svg>prévision, jour par jour</span>
        ${a.cone && html`<span><svg width="16" height="12" aria-hidden="true"><path d="M1 6L15 1V11Z" fill="#fff" fill-opacity=".3" stroke="#fff" stroke-opacity=".6"/></svg>cône : zone où le centre devrait passer</span>`}
        <span><svg width="12" height="12" aria-hidden="true"><path d="M6 1l5 5l-5 5l-5-5z" fill="#FFD45A"/></svg>territoire français</span></div>`}</div>`;
  }

  // une petite carte cliquable par système
  const CarteSys = ({ a, J, url, TER, on, choisir }) => { const m = menace(a, TER); return html`<button type="button" class="cy2-ca" aria-pressed=${on} onClick=${choisir}>
    <${ZoomCarte} a=${a} J=${J} url=${url} TER=${TER} ratio=${1.9} petit=${true} legende=${false}/>
    <div class="cy2-cb"><div class="cy2-ct"><b>${a.nom}</b><${Badge} a=${a} court=${true}/></div>
      <span class="cy2-cs">${ok(a.vent_kmh) ? `${ent(a.vent_kmh)}${NB}km/h` : ''} · ${((J.bassins || {})[a.bassin] || {}).nom || ''}</span>
      <span class="cy2-cm"><i style=${`background:${ETAT(m.n === 2 ? 'menacé' : m.n === 1 ? 'à surveiller' : 'calme')}`}></i>${m.t}</span></div></button>`; };

  return function Cyclones() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [bk, setBk] = useState('monde'), [noms, setNoms] = useState(true), [ter, setTer] = useState(false), [comp, setComp] = useState(null), [sel, setSel] = useState(null), [vue, setVue] = useState(null);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Cyclones tropicaux · Embellie'; document.body.classList.add('ocean'); E.charge('cyclones').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des cyclones ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des cyclones…</p></main>`;
    const VAR = ((new URLSearchParams(location.search).get('v') || 'A').toUpperCase().match(/^[ABC]$/) || ['A'])[0];
    const now = Date.now(), M = J.monde || {}, BAS = J.bassins || {}, ordre = ORDRE.filter(k => BAS[k]).concat(Object.keys(BAS).filter(k => !ORDRE.includes(k)));
    const TER = (J.territoires || []).filter(Boolean), v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('cyclones', f) + v;
    const ACT = (J.actifs || []).filter(a => a && ok(a.la)).slice().sort((a, b) => menMax(b) - menMax(a) || (b.vent_kmh || 0) - (a.vent_kmh || 0));
    const cur = ACT.find(a => a.id === sel) || ACT[0], an = +(M.annee || J.date.slice(0, 4));
    const inconnu = !ACT.length && (J.erreurs || []).some(e => e === 'gdacs' || e === 'actifs');   // source des systèmes en panne : ne pas dire « aucun cyclone »
    const choisir = (id, haut) => { setSel(id); if (haut) { const el = document.getElementById('cy2-haut'); el && el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } };
    // la réponse en une ligne
    const nC = ACT.filter(a => a.cat >= 1).length, nT = ACT.length - nC, menT = TER.filter(t => t.etat === 'menacé'), surT = TER.filter(t => t.etat && t.etat !== 'calme' && t.etat !== 'menacé');
    const quoi = ACT.length ? [nC && `${nC} cyclone${nC > 1 ? 's' : ''}`, nT && `${nT} tempête${nT > 1 ? 's' : ''} tropicale${nT > 1 ? 's' : ''}`].filter(Boolean).join(' et ') + ' en cours dans le monde' : inconnu ? 'Systèmes en cours : données indisponibles' : 'Aucun cyclone en cours dans le monde';
    const om = inconnu ? { n: 1, t: 'Situation de l’outre-mer non vérifiée' } : menT.length ? { n: 2, t: `Menace pour ${menT.map(t => t.nom).join(', ')}` } : surT.length ? { n: 1, t: `À surveiller : ${surT.map(t => t.nom).join(', ')}` } : { n: 0, t: 'Aucun territoire français menacé' };
    const pm = J.maj ? paris(Date.parse(J.maj)) : null, quand = pm ? `Mis à jour ${pm.j} ${pm.d} ${pm.m} à ${J.maj.slice(11, 16).replace(':', NB + 'h' + NB)} UTC · toutes les 3${NB}h` : '';
    const Verdict = () => html`<div class="cy2-vd"><b>${quoi}</b><span class=${'cy2-pl cy2-v' + om.n}><i></i>${om.t}</span><span class="cy2-qd">${quand}</span></div>`;
    const hd = html`<div class="cy2-hd"><div><h1>Cyclones tropicaux</h1><p class="st-mu">Ouragans, typhons et cyclones : le même phénomène · suivi du ${dateL(J.date)}</p></div></div>`;

    // ---------- le monde et la saison (commun aux trois directions) ----------
    const Bk = bk !== 'monde' && BAS[bk] ? BAS[bk] : null, k = Bk ? bk : 'monde', C = Bk || M, taille = C.taille || [2, 1], ratio = taille[1] / taille[0];
    const pX = a => Bk ? a.xb : a.x, pY = a => Bk ? a.yb : a.y, ACTb = ACT.filter(a => !Bk || a.bassin === k);
    const nomsL = [...(noms ? ACTb.filter(a => ok(pX(a)) && ok(pY(a))).map(a => ({ x: pX(a) * 100, y: pY(a) * 100, nom: a.nom, type: 'sys' })) : []), ...(ter ? (Bk ? Bk.territoires || [] : TER).filter(t => ok(t.x) && ok(t.y)).map(t => ({ x: t.x * 100, y: t.y * 100, nom: t.nom, type: 'terr' })) : [])];
    const leg = html`<span class="cy-lg">${(J.categories || []).map(c => html`<span><i style=${`background:${c.couleur}`}></i>${String(c.nom).replace('Catégorie ', 'Cat. ').replace('Dépression tropicale', 'Dépression').replace('Tempête tropicale', 'Tempête')}</span>`)}</span><span class="cy-lt">Pointillés : trajectoire prévue · voile blanc : cône · ◆ territoires français</span>`;
    const posA = ACTb.filter(a => ok(pX(a)) && ok(pY(a))), cxA = posA.length ? pX(posA[0]) : .5;
    const carteMonde = C.carte ? html`<div class="cy-cb"><${xk.CarteM} key=${k} cx=${cxA} sauts=${posA.length > 1 ? posA.map(a => ({ lab: a.nom, x: pX(a) })) : []} src=${url(C.carte)} srcHd=${C.carte_hd ? url(C.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${Bk ? 600 : 520} titre=${`Cyclones tropicaux : ${(Bk ? Bk.nom : 'le monde').toLowerCase()}`}
      alt=${`Carte des cyclones en cours, ${Bk ? Bk.nom : 'monde entier'}, avec trajectoires passées et prévues`} toggles=${[{ lab: mob ? 'Noms' : 'Noms des systèmes', on: noms, set: setNoms }, { lab: mob ? 'Territoires' : 'Territoires français', on: ter, set: setTer }]} noms=${nomsL}/><div class="cy-bar">${leg}</div></div>` : null;
    const bassinsSw = html`<div class="cy2-sw" role="group" aria-label="Bassin">${[['monde', 'Monde']].concat(ordre.map(x => [x, BAS[x].nom])).map(([x, n]) => html`<button type="button" aria-pressed=${k === x} onClick=${() => setBk(x)}>${n}${x !== 'monde' && (BAS[x].actifs || []).length > 0 && html`<i style="background:#E5612A"></i>`}</button>`)}</div>`;
    const cp = M.compte || {}, nd = M.normale_a_date || {}, rg = M.rang_ace;
    const chiffres = [ok(cp.tempetes) && { l: `Tempêtes nommées en ${an}`, v: String(cp.tempetes), s: ok(nd.tempetes) ? `${d1(nd.tempetes)} d’habitude à cette date` : '' },
      ok(cp.forts) && { l: 'dont cyclones (cat. 1 et plus)', v: String(cp.forts), s: ok(nd.forts) ? `${d1(nd.forts)} d’habitude` : '' },
      ok(cp.majeurs) && { l: 'dont majeurs (cat. 3 et plus)', v: String(cp.majeurs), s: ok(nd.majeurs) ? `${d1(nd.majeurs)} d’habitude` : '' },
      ok(cp.ace) && { l: `Énergie cumulée ${an}`, v: aceF(cp.ace), c: ok(nd.ace) && cp.ace > nd.ace * 1.1 ? '#C4322B' : null, s: [ok(nd.ace) ? `${aceF(nd.ace)} d’habitude` : '', rg && rg[0] ? `${rang(rg[0])} sur ${rg[1]} ans` : ''].filter(Boolean).join(' · ') }];
    const cb = M.courbe, cbOk = cb && cb.clim && cb.y && (!cb.debut || cb.debut === '01-01'), s100 = a => (a || []).map(x => ok(x) ? x / 100 : null);
    const c2 = cbOk ? { clim: s100(cb.clim), y: s100(cb.y), pas: cb.pas || 1, ans: Object.fromEntries(Object.entries(cb.ans || {}).map(([y, a]) => [y, s100(a)])) } : null;
    const recA = M.records && M.records.ace ? M.records.ace : cb && cb.record, ys = c2 ? Object.keys(c2.ans).map(Number) : [];
    const cmp = comp || [recA && +recA[0], an - 1].filter((y, i, a) => y && ys.includes(y) && a.indexOf(y) === i);
    const gris = (x, n) => html`<b>${x}</b> <span class="cy-mu">/ ${n}</span>`;
    const lignesB = ordre.map(x => { const b = BAS[x], bc = b.compte || {}, bn = b.normale_a_date || {}, dt = ok(bc.tempetes) && ok(bn.tempetes) ? bc.tempetes - bn.tempetes : 0;
      return [html`<button type="button" class="st-lk" onClick=${() => setBk(x)}>${b.nom}</button><span class="cy-sous">${b.sous || ''}</span>`, `${b.saison || ''}${b.en_saison === false ? ' · terminée' : ''}`,
        ok(bc.tempetes) ? html`<b style=${`color:${dt >= 2 ? '#C4322B' : dt <= -2 ? '#2563C9' : '#13224A'}`}>${bc.tempetes}</b> <span class="cy-mu">/ ${d1(bn.tempetes)}</span>` : '—',
        ok(bc.forts) ? gris(bc.forts, d1(bn.forts)) : '—', ok(bc.majeurs) ? gris(bc.majeurs, d1(bn.majeurs)) : '—', ok(bc.ace) ? gris(d1(bc.ace), d1(bn.ace)) : '—', b.rang_ace && b.rang_ace[0] ? `${rang(b.rang_ace[0])} / ${b.rang_ace[1]}` : '—']; });
    const fichesB = ordre.map((x, n) => { const b = BAS[x], l = lignesB[n]; return { t: html`<button type="button" class="st-lk" onClick=${() => setBk(x)}>${b.nom}</button>`, d: html`<span class="cy-mu" style="font-size:12.5px">${l[1]}</span>`, s: b.sous || '', v: [['Tempêtes', l[2]], ['dont cyclones', l[3]], ['dont majeurs', l[4]], ['Énergie', l[5]], ['Rang', l[6]]] }; });
    const comprendre = [['Comment lit-on la force d’un cyclone ?', html`On utilise l’échelle de Saffir-Simpson, selon le vent moyen le plus fort :<span class="cy-cats">${(J.categories || []).map(c => html`<span><b><i style=${`background:${c.couleur}`}></i>${c.nom}</b><em class="cy-mu" style="font-style:normal">${String(c.kmh).replace(/ et plus$/, '')}${NB}km/h${/ et plus$/.test(c.kmh) ? ' et plus' : ''}</em></span>`)}</span>`],
      ['Que veut dire le cône ?', 'C’est la zone où le centre du cyclone devrait passer dans les prochains jours, en tenant compte de l’erreur habituelle des prévisions. Il s’élargit avec le temps. Attention : les vents forts et les pluies peuvent toucher des zones situées en dehors du cône.'],
      ['Qu’est-ce que l’énergie cumulée ?', 'Elle additionne, toutes les 6 heures, le carré du vent maximal de chaque tempête : une saison avec peu de systèmes mais très puissants peut donc dépasser une saison avec beaucoup de petits systèmes.'],
      ['Cyclone, ouragan, typhon : quelle différence ?', 'C’est le même phénomène. On dit ouragan dans l’Atlantique et le Pacifique nord-est, typhon dans le Pacifique nord-ouest et cyclone dans l’océan Indien et le Pacifique sud.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const terMen = TER.some(t => t.etat && t.etat !== 'calme');
    const blocTer = TER.length > 0 && html`<${StBloc} titre="Outre-mer français" sous=${inconnu ? 'Non vérifié : la liste des systèmes en cours est indisponible' : terMen ? 'Territoires concernés par un système en cours' : 'Aucun territoire menacé par les systèmes en cours'}><div class="cy-ch">${TER.map(t => html`<span title=${t.txt || ''}><i style=${`background:${ETAT(t.etat)}`}></i>${t.nom}<em>${t.etat || '—'}${t.txt ? ` · ${t.txt}` : ''}</em></span>`)}</div></${StBloc}>`;
    const saison = (avecCarte = true) => html`
      ${avecCarte && carteMonde && html`<${StBloc} titre=${Bk ? Bk.nom : 'Le monde'} sous=${Bk ? (Bk.phrase || Bk.sous) : 'Tous les systèmes en cours, avec leur trajectoire'} cls="cy2-mo">${bassinsSw}<div style="margin-top:12px">${carteMonde}</div></${StBloc}>`}
      <${StBloc} titre=${`La saison ${an} dans le monde`} sous=${M.phrase || 'Depuis le 1er janvier, tous les bassins'}><${StChiffres} items=${chiffres}/>
        ${c2 && html`<div style="margin-top:16px"><${SvAnnee} titre="Énergie cumulée, jour par jour" c=${c2} an=${an} fmt=${(x, ax) => ax ? ent(x * 100) : ent(x * 100) + ' (énergie cumulée)'} unite="Énergie cumulée des cyclones" mob=${mob} comp=${cmp} setComp=${setComp} noms=${recA ? { [recA[0]]: 'record' } : {}}
          sous=${`Tous les bassins, depuis le 1er janvier · en pointillés, la moyenne 1991-2020${recA ? ` · record ${recA[0]} (${ent(recA[1])})` : ''}`}/></div>`}</${StBloc}>
      ${lignesB.length > 0 && html`<${StBloc} titre="La saison par bassin" sous="Depuis le début de la saison · en gris, la moyenne 1991-2020 à la même date">${mob ? html`<${xk.Fiches} items=${fichesB}/>` : html`<div class="cy-tw"><${StTab} tetes=${['Bassin', 'Saison', 'Tempêtes', 'dont cyclones', 'dont majeurs', 'Énergie', 'Rang énergie']} al=${['l', 'l', 'r', 'r', 'r', 'r', 'r']} lignes=${lignesB}/></div>`}</${StBloc}>`}
      <${StComp} q=${comprendre}/>`;

    // ---------- aucun système : un état clair ----------
    const dr = J.dernier, enS = ordre.filter(x => BAS[x].en_saison), horsS = ordre.filter(x => BAS[x].en_saison === false && /Antilles|Clipperton|Réunion|Calédonie|Polynésie/.test(BAS[x].sous || ''));
    const bornes = p => { const m = /^(?:du|de)\s+(.+?)\s+(?:au|à)\s+(.+)$/.exec(p || ''); return m ? [m[1], m[2]] : null; }, omS = ordre.filter(x => /Antilles|Réunion|Calédonie/.test(BAS[x].sous || ''));
    const Calme = () => inconnu ? html`<section class="cy2-calme" style="grid-template-columns:1fr"><div><span class="cy2-pl cy2-v1"><i></i>Données manquantes</span><h2 style="margin-top:12px">Liste des cyclones indisponible</h2><p>La source des systèmes en cours (GDACS) n’a pas répondu : on ne peut pas dire s’il y a un cyclone en ce moment. Nouvel essai dans quelques heures. Pour l’outre-mer, suivez Météo-France.</p></div></section>` : html`<section class="cy2-calme"><div><span class="cy2-pl cy2-v0"><i></i>Tout est calme</span><h2 style="margin-top:12px">Aucun cyclone en cours</h2>
        <p>Aucune tempête tropicale ni aucun cyclone n’est actif dans le monde en ce moment. Aucun territoire français n’est menacé.</p>
        
        ${dr && dr.nom && html`<p><b>Dernier système :</b> ${dr.nom_complet || dr.nom}${ok(dr.cat) && dr.cat >= 1 ? ` (catégorie ${dr.cat})` : ''}, ${((BAS[dr.bassin] || {}).nom || '').replace(/^./, c => c.toLowerCase()) && `dans ${/^[AÉEIOU]/.test((BAS[dr.bassin] || {}).nom || '') ? 'l’' : 'le '}${(BAS[dr.bassin] || {}).nom || ''}`}${dr.fin ? `, jusqu’au ${paris(Date.parse(dr.fin)).d} ${paris(Date.parse(dr.fin)).m}` : ''}.</p>`}
        ${omS.length > 0 && html`<p class="cy2-lab" style="margin-top:16px">Pour l’outre-mer</p><ul class="cy2-sl">${omS.map(x => { const b = BAS[x], q = bornes(b.periode), d = q && /^\d/.test(q[0]), f = q && /^\d/.test(q[1]);
          return html`<li><span><b>${b.sous}</b></span><span>${!q ? b.periode : b.en_saison ? html`<b style="color:#8A4B00">saison en cours</b>, jusqu’${f ? 'au ' : 'en '}${q[1]}` : `prochaine saison à partir ${d ? 'du ' : 'de '}${q[0]}`}</span></li>`; })}</ul>`}</div>
      ${!mob && html`<div><p class="cy2-lab">Les saisons des cyclones</p><ul class="cy2-sl">${[...enS, ...horsS].map(x => html`<li><span><b>${BAS[x].nom}</b><br/><span class="cy-mu" style="font-size:12.5px">${BAS[x].sous}</span></span><span>${BAS[x].en_saison ? html`<b style="color:#8A4B00">en saison</b><br/>` : html`<b>saison terminée</b><br/>`}${BAS[x].periode}</span></li>`)}</ul></div>`}</section>`;

    // ---------- direction A : le cyclone du moment ----------
    const labCur = a => menMax(a) >= 1 ? 'À surveiller en priorité' : a === ACT[0] ? (ACT.length > 1 ? 'Le plus fort en ce moment' : 'Le seul système en cours') : 'Système sélectionné';
    const A = () => html`${ACT.length ? html`
      <section class="cy2-hero" id="cy2-haut">${mob && html`<div class="cy2-fi" style="padding-bottom:12px"><p class="cy2-lab">${labCur(cur)}</p><div class="cy2-nm"><h2>${cur.nom}</h2><span>${M1(cur.type || 'système')} · ${(BAS[cur.bassin] || {}).nom || ''}</span></div></div>`}<div style="min-width:0"><${ZoomCarte} key=${cur.id} a=${cur} J=${J} url=${url} TER=${TER} ratio=${mob ? 1.05 : 1.45}/></div><${Fiche} a=${cur} J=${J} TER=${TER} lab=${labCur(cur)} now=${now} sansTete=${mob}/></section>
      ${ACT.length > 1 && html`<div class="cy2-h2"><h2>${ACT.length > 2 ? `Les ${ACT.length - 1} autres systèmes en cours` : 'L’autre système en cours'}</h2><p>Touchez une carte pour l’afficher en grand</p></div>
        <div class="cy2-gr">${ACT.filter(a => a !== cur).map(a => html`<${CarteSys} a=${a} J=${J} url=${url} TER=${TER} on=${a === cur} choisir=${() => choisir(a.id, true)}/>`)}</div>`}` : html`${Calme()}`}
      ${saison(true)}${blocTer}`;

    // ---------- direction B : carte plein cadre ----------
    const B = () => {
      const vb = vue === 'monde' || !ACT.length ? null : ACT.find(a => a.id === vue) || null, Hm = mob ? Math.round(Math.min(470, Math.max(360, innerWidth * 1.08))) : Math.round(Math.min(600, Math.max(500, innerHeight - 200)));
      const Wv = mob ? innerWidth : document.documentElement.clientWidth, rM = (M.taille_hd || M.taille || [2800, 817]), iw = Math.round(Hm * rM[0] / rM[1]);
      // centre de la vue monde : le plus petit arc qui contient tous les systèmes (la carte se répète à 180°)
      const xs = ACT.map(a => a.x).filter(ok).sort((p, q) => p - q); let cx = .55;
      if (xs.length) { let best = null; xs.forEach((x0, i) => { const fin = xs[(i + xs.length - 1) % xs.length] + (i ? 1 : 0), span = fin - x0; if (!best || span < best[0]) best = [span, x0 + span / 2]; }); cx = best[1] % 1; }
      if (mob && cur && ok(cur.x)) cx = cur.x;
      const vis = mob ? Wv : Wv - 420, dec = Math.round(cx * iw + iw - (mob ? Wv / 2 : vis / 2 + 10));
      const monde = html`<div class="cy2-ws" ref=${e => { if (e && e._d !== dec) { e._d = dec; const f = () => { e.scrollLeft = dec; }; f(); requestAnimationFrame(f); setTimeout(f, 150); } }}><div class="cy2-wi" style=${`width:${iw * 3}px`}>${[0, 1, 2].map(n => html`<img src=${url(M.carte_hd || M.carte)} alt=${n ? '' : 'Carte du monde des cyclones en cours'} style=${`left:${n * iw}px;width:${iw}px`}/>`)}
          ${[0, 1, 2].map(n => ACT.filter(a => ok(a.x)).map(a => html`<button type="button" class="cy2-mk" style=${`left:${n * iw + a.x * iw}px;top:${a.y * Hm}px`} onClick=${() => { setSel(a.id); setVue(a.id); }} aria-label=${`${a.nom}, ${catLong(a)}`}><i style=${`background:${a.couleur || coulCat(a.cat)}`}></i><span>${a.nom} <em>${catCourt(a)}</em></span></button>`))}</div></div>`;
      const carte = vb ? html`<${ZoomCarte} key=${vb.id + Hm} a=${vb} J=${J} url=${url} TER=${TER} H=${Hm} legende=${false} marge=${mob ? [10, 10, 10, 10] : [120, 420, 50, 30]}/>` : monde;
      const sw = html`<div class="cy2-sw" role="group" aria-label="Vue">${ACT.length > 0 && html`<button type="button" aria-pressed=${!vb} onClick=${() => setVue('monde')}>Monde</button>`}${ACT.map(a => html`<button type="button" aria-pressed=${vb === a} onClick=${() => { setSel(a.id); setVue(a.id); }}><i style=${`background:${a.couleur || coulCat(a.cat)}`}></i>${a.nom}</button>`)}</div>`;
      const fa = vb || cur, band = html`<div class="cy2-sb"><span>Saison ${an} : <b>${cp.tempetes ?? '—'} tempêtes nommées</b> (${d1(nd.tempetes)} d’habitude)</span><span>Énergie cumulée <b>${aceF(cp.ace)}</b> (${aceF(nd.ace)} d’habitude${rg && rg[0] ? `, ${rang(rg[0])} sur ${rg[1]} ans` : ''})</span>${!mob && html`<span style="margin-left:auto">${vb ? 'Pointillés : prévision · voile : cône · ◆ territoire français' : 'Touchez un système pour zoomer'}</span>`}</div>`;
      const legM = vb && html`<div class="cy2-zl"><span>— déjà parcouru (couleur = force)</span><span>- - prévision</span>${vb.cone && html`<span>voile : cône (où le centre devrait passer)</span>`}<span>◆ territoire français</span></div>`;
      if (mob) return html`<section class="cy2-bw" id="cy2-haut"><div class="cy2-bvm"><b>${quoi}</b><span class=${'cy2-pl cy2-v' + om.n} style="align-self:flex-start"><i></i>${om.t}</span></div>${ACT.length > 0 && html`<div class="cy2-bsw">${sw}</div>`}
        <div class="cy2-bm" style=${`height:${Hm}px`}>${carte}</div>${legM || html`<div class="cy2-zl"><span>Touchez un système pour zoomer · ◆ territoire français</span></div>`}
        ${fa ? html`<div class="cy2-ti"><${Fiche} a=${fa} J=${J} TER=${TER} lab=${vb ? 'Système sélectionné' : labCur(fa)} now=${now}/></div>` : html`<div class="cy2-ti" style="padding:4px 14px 18px">${Calme()}</div>`}</section>`;
      return html`<section class="cy2-bw" id="cy2-haut"><div class="cy2-bm" style=${`height:${Hm}px`}>${carte}
          <div class="cy2-ov"><div class="cy2-vb"><b>${quoi}</b><span class=${'cy2-pl cy2-v' + om.n}><i></i>${om.t}</span></div>${ACT.length > 0 && sw}</div>
          ${fa ? html`<aside class="cy2-pn"><${Fiche} a=${fa} J=${J} TER=${TER} lab=${vb ? 'Système sélectionné' : labCur(fa)} now=${now}/></aside>` : html`<aside class="cy2-pn" style="padding:6px">${Calme()}</aside>`}${band}</div></section>`;
    };

    // ---------- direction C : tous les systèmes côte à côte ----------
    const Cv = () => html`${(ACT.length > 0 || inconnu) && Verdict()}
      ${ACT.length ? html`<div class=${'cy2-cgr n' + Math.min(3, ACT.length)}>${ACT.map((a, i) => html`<article class="cy2-vc"><${ZoomCarte} a=${a} J=${J} url=${url} TER=${TER} ratio=${mob ? 1.15 : ACT.length === 1 ? 1.5 : 1.2} legende=${mob && i === 0}/><${Fiche} a=${a} J=${J} TER=${TER} compact=${ACT.length > 1 && i > 0} now=${now}/></article>`)}</div>
        ${!mob && html`<div class="cy2-zl" style="border-radius:12px;margin-top:-4px"><span>Sur les cartes : trait plein = chemin déjà parcouru (couleur = force) · pointillés = prévision, jour par jour · voile blanc = cône, la zone où le centre devrait passer · ◆ = territoire français</span></div>`}` : html`${Calme()}`}
      ${blocTer}${saison(true)}`;

    return html`<main class="stp"><div class="st-in">${hd}
      ${VAR === 'B' ? B() : VAR === 'C' ? Cv() : html`${(ACT.length > 0 || inconnu) && Verdict()}${A()}`}
      ${VAR === 'B' && html`${saison(false)}${blocTer}`}
      </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
