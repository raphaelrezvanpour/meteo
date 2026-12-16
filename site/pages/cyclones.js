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
  const CATC = { '-1': '#8FB8E8', 0: '#58C4A4', 1: '#F6D06A', 2: '#F6A54C', 3: '#E5612A', 4: '#C3262F', 5: '#8E1B6E' };
  const coulCat = c => CATC[c] || '#B8C4D6';
  const RAD = Math.PI / 180;
  const M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const jourC = iso => { const p = paris(Date.parse(iso)); return `${p.j.slice(0, 3)}. ${p.d}`; };
  const jourH = iso => { const p = paris(Date.parse(iso)); return `${p.j} ${p.d} ${p.m} à ${p.h}${NB}h`; };
  const catLong = a => a.cat >= 1 ? `Catégorie ${a.cat} sur 5` : a.cat === 0 ? 'Tempête tropicale' : a.cat === -1 ? 'Dépression tropicale' : 'Force inconnue';
  const catCourt = a => a.cat >= 1 ? `Cat. ${a.cat}` : a.cat === 0 ? 'Tempête' : a.cat === -1 ? 'Dépression' : '—';
  const vers = v => v ? `vers ${/^[aeiouéèo]/i.test(v) ? 'l’' : 'le '}${v}` : '';
  const catMot = c => c >= 1 ? `Cat. ${c}` : c === 0 ? 'Tempête' : c === -1 ? 'Dépression' : '—';
  const DANS = { atl_nord: 'dans l’Atlantique Nord', pac_ne: 'dans le Pacifique Nord-Est', pac_no: 'dans le Pacifique Nord-Ouest', indien_nord: 'dans l’océan Indien Nord', indien_so: 'dans le Sud-Ouest de l’océan Indien', australie: 'dans la région australienne', pac_sud: 'dans le Pacifique Sud' };
  const ech = h => h ? `+${h}${NB}h` : 'Avis';
  const MOISC = { janvier: 'janv.', février: 'févr.', avril: 'avr.', juillet: 'juil.', septembre: 'sept.', octobre: 'oct.', novembre: 'nov.', décembre: 'déc.' };

  const CSS = `.cy-lg{display:flex;flex-wrap:wrap;gap:3px 9px}.cy-lg span{display:inline-flex;align-items:center;gap:5px}.cy-lg i{display:block;width:9px;height:9px;border-radius:50%}
.cy-lt{color:#D6DEEA}.cy-bar{background:#0E1A33;color:#fff;font-size:12px;padding:8px 14px 9px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;border-radius:0 0 14px 14px;margin-top:-1px}.cy-bar .cy-pos{margin-left:auto}.cy-cb .st-cw{border-bottom-left-radius:0;border-bottom-right-radius:0}@media (max-width:899px){.cy-bar{border-radius:0 0 10px 10px}.cy-bar .cy-pos{margin-left:0}}.st-nom.st-terr::before{content:"◆ ";color:#FFD45A}.st-nom.st-sys{background:rgba(14,26,51,.8);border-radius:6px;padding:2px 7px;transform:translate(10px,-50%)}
.cy-ch{display:flex;flex-wrap:wrap;gap:6px}.cy-ch span{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E2DA;border-radius:999px;padding:5px 11px;font-size:13px}.cy-ch i{display:block;width:8px;height:8px;border-radius:50%}.cy-ch em{font-style:normal;color:#5B6680}
.cy-sous{display:block;font-weight:400;color:#5B6680;font-size:12px}.cy-mu{color:#5B6680}.cy-cats{display:block;max-width:420px;margin-top:8px}.cy-cats span{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:6px 0;color:#13224A;font-size:13px}.cy-cats b{font-weight:400;display:flex;align-items:center;gap:8px}.cy-cats i{display:block;width:10px;height:10px;border-radius:50%}
.cy-a{color:inherit;text-decoration:none}.cy-a:hover{text-decoration:underline}
@media (max-width:899px){.cy-tw .st-tab{min-width:640px}.cy-tw .st-tab th,.cy-tw .st-tab td{padding-right:8px}}


.cy2-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:600}.cy2-pl i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor}
.cy2-v0{background:#E6F4EC;color:#1D6B43}.cy2-v1{background:#FFF0DB;color:#8A4B00}.cy2-v2{background:#FDE3E0;color:#A5180B}
.cy2-bd{display:inline-flex;align-items:center;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap;line-height:1.35}
.cy2-ech{display:inline-flex;gap:3px;vertical-align:middle}.cy2-ech i{display:block;width:16px;height:7px;border-radius:2px}


.cy2-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.cy2-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.cy2-nm h2{margin:0;font:700 32px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.cy2-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:3px}
.cy2-cat{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px}.cy2-cx{margin:-4px 0 0;font-size:12.5px;color:#5B6680;line-height:1.4}
.cy2-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.cy2-dl div{min-width:0}.cy2-dl dt{font-size:12px;color:#5B6680}.cy2-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.cy2-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}.cy2-dl .cy2-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.cy2-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4}.cy2-mn b{display:flex;align-items:center;gap:7px;font-size:14.5px}.cy2-mn b i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor;flex:none}.cy2-mn span{display:block;color:#13224A;margin-top:2px}
.cy2-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.cy2-src a{color:#13224A}.cy2-vx{color:#8A4B00;font-weight:600}
.cy2-zw{position:relative;overflow:hidden;background:#1F416E;border-radius:14px}.cy2-zw img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}.cy2-zw svg{position:absolute;left:0;top:0;display:block}
.cy2-zl{display:flex;flex-wrap:wrap;gap:4px 16px;background:#0E1A33;color:#D6DEEA;font-size:12px;padding:8px 14px}.cy2-zl span{display:inline-flex;align-items:center;gap:6px}.cy2-zl svg{flex:none}




.cy2-sw{display:flex;flex-wrap:wrap;gap:6px}.cy2-sw button{display:inline-flex;align-items:center;gap:7px;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.cy2-sw button i{display:block;width:9px;height:9px;border-radius:50%}.cy2-sw button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.cy2-calme{background:#fff;border:1px solid #E6E2DA;border-radius:16px;padding:26px 26px 22px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px 34px}.cy2-calme h2{margin:0;font:700 30px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em}.cy2-calme p{margin:6px 0 0;font-size:14.5px;line-height:1.5}
.cy2-sl{margin:0;padding:0;list-style:none;font-size:14px}.cy2-sl li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:8px 0}.cy2-sl li span:last-child{color:#5B6680;text-align:right}.cy2-sl b{font-weight:600}
.cy2-om{display:flex;flex-wrap:wrap;gap:6px}.cy2-om span{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid #E6E2DA;border-radius:999px;padding:4px 10px;font-size:12.5px}.cy2-om i{display:block;width:8px;height:8px;border-radius:50%}.cy2-om em{font-style:normal;color:#5B6680}
/* B : carte plein cadre */

.cy2-ws{position:absolute;inset:0;overflow:hidden}.cy2-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}
.cy2-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;display:flex;align-items:center;gap:7px}.cy2-mk i{display:block;width:18px;height:18px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 6px rgba(255,255,255,.18)}.cy2-mk span{position:absolute;left:24px;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:8px;padding:3px 8px;font:600 13px Geist,system-ui,sans-serif}.cy2-mk span em{font-style:normal;font-weight:400;color:#C8D2E2}



.cy2-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:14px;bottom:54px;width:380px;z-index:2;background:#fff;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.cy2-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.cy2-sb b{color:#fff;font-weight:600}
.cy2-ti{position:relative;background:#fff;border-radius:18px 18px 0 0;margin-top:-18px;z-index:2}.cy2-ti::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}


.cy2-pn .cy2-calme{grid-template-columns:1fr;border:0;padding:18px 18px}.cy2-pn .cy2-calme>div+div{display:none}.cy2-pn .cy2-calme h2{font-size:26px}



@media (max-width:899px){.cy2-fi{padding:14px 14px 16px}.cy2-nm h2{font-size:28px}.cy2-calme{grid-template-columns:1fr;padding:18px 16px}.cy2-calme h2{font-size:25px}.cy2-zw{border-radius:12px}}`;
  const CSS3 = `.cy3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.cy3-map{position:relative;overflow:hidden;background:#1F416E}.cy3-map .cy2-zw{border-radius:0}
.cy3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.cy3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.cy3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.cy3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.cy3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.cy3-sw{display:flex;gap:8px;flex-wrap:wrap}.cy3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.cy3-sw button i{display:block;width:10px;height:10px;border-radius:50%}.cy3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.cy3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.cy3-sw button[aria-pressed=true] em{color:#5B6680}
.cy3-d .cy3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}.cy3-h2.cy3-d .cy3-top{top:16px}
.cy3-d .cy2-pn{top:18px;bottom:auto;max-height:calc(100% - 76px)}.cy3 .cy2-sb .cy3-sbl{margin-left:auto;color:#AEB9CB}
.cy3-d .cy3-bd{display:flex;align-items:center;border-bottom:1px solid rgba(255,255,255,.08)}.cy3-in{width:100%;max-width:1240px;margin:0 auto;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:24px}.cy3-h2 .cy3-ti h1{font-size:34px}.cy3-bdr{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.cy3-m .cy3-top{position:absolute;z-index:2;left:14px;right:14px;top:14px;display:flex;flex-direction:column;gap:9px;align-items:flex-start}.cy3-m .cy3-ti h1{font-size:28px}.cy3-m .cy3-ti p{font-size:12.5px;margin-top:3px}.cy3-m .cy3-vd{gap:7px}.cy3-m .cy3-vd b{font-size:17px;width:100%}.cy3-m .cy3-gr{height:230px}
.cy3-m .cy3-bd{padding:14px 14px 13px;display:flex;flex-direction:column;gap:9px;align-items:flex-start}
.cy3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.cy3-bas::-webkit-scrollbar{display:none}.cy3-m .cy3-sw{flex-wrap:nowrap}.cy3-m .cy3-sw button{flex:none;height:42px;font-size:14.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.cy3-pl{background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22);font-weight:500}.cy3-pl i{background:#58C4A4}.cy3-p1 i{background:#F6A54C}.cy3-p2 i{background:#C3262F}
.cy3-ev{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:6px}.cy3-evt{margin:0;font-size:13.5px;line-height:1.4;color:#13224A}.cy3-evg{width:100%;min-height:82px}.cy3-evg svg{display:block;overflow:visible}
.cy3-evc{display:grid;gap:4px}.cy3-evc>span{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;text-align:center}.cy3-evc em{font-style:normal;font-size:11.5px;color:#5B6680}.cy3-evc b{font-size:15px;color:#13224A;font-variant-numeric:tabular-nums;white-space:nowrap}.cy3-evc b small{font-size:10.5px;font-weight:400;color:#5B6680}.cy3-evc i{font-style:normal;font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 6px;white-space:nowrap}.cy3-evc>span>small{font-size:10.5px;color:#8A93A6}
.cy2-mn.cy2-v1{background:#EEF3FA;color:#2563C9}
.cy3-rc li>span:first-child{min-width:0}.cy3-rk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;pointer-events:none}.cy3-rk i{display:block;width:11px;height:11px;border-radius:50%;border:2px dashed #C8D2E2;background:rgba(14,26,51,.5)}.cy3-rk>span{position:absolute;left:16px;white-space:nowrap;background:rgba(14,26,51,.7);color:#C8D2E2;border-radius:7px;padding:2px 7px;font:500 12px Geist,system-ui,sans-serif}.cy3-rk em{font-style:normal;color:#9AA6BA}
.cy3 .cy2-ti,.cy3 .cy2-pn{color:#13224A}.cy2-ti .cy2-calme{border:0;border-radius:0;padding:10px 16px 18px}.cy3 .cy2-ti{z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.cy3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.4}
/* carte qu'on déplace et qu'on zoome (Geste) */
.cy3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.cy3-ge:active{cursor:grabbing}.cy3-ge img{-webkit-user-drag:none}
.cy3-top{pointer-events:none}.cy3-top>*{pointer-events:auto}
.cy3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.cy3-ob,.cy3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.cy3-ob{width:36px;padding:0}.cy3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.cy3-ob:hover,.cy3-ens:hover{background:rgba(25,40,70,.92)}
.cy3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.cy3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
/* téléphone : titre et réponse compacts posés sur la carte, ruban des systèmes plus bas */
.cy3-m .cy3-top{left:14px;right:14px;top:10px;gap:3px}.cy3-m .cy3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.cy3-m.cy3-h1 .cy3-ti h1{font-size:22px;line-height:1.15}.cy3-m.cy3-h1 .cy3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.cy3-m.cy3-h1 .cy3-gr{height:120px}
.cy3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.cy3-un.cy3-unl{white-space:normal}.cy3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.cy3-un i.cy3-p1{background:#F6A54C}.cy3-un i.cy3-p2{background:#E5612A}
.cy3-m .cy3-sw button{height:36px;padding:0 12px;font-size:13.5px}.cy3-m .cy3-sw button i{width:9px;height:9px}.cy3-m .cy3-sw em{font-size:12px}
`;
  // symbole du cyclone qui tourne (sur la carte du monde et la carte zoomée) : rotation CSS (composée par la carte graphique, 60 i/s, presque rien pour le processeur),
  // sens inverse des aiguilles d'une montre au nord, sens des aiguilles au sud ; plus le système est fort, plus il tourne vite ; rien pour qui demande moins d'animations
  const CSS_ROT = `.cy3-sy{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;pointer-events:none;overflow:visible}
.cy3-rn,.cy3-rs{animation:cy3-tn var(--p,5s) linear infinite;transform-box:view-box}.cy3-sy.cy3-rn,.cy3-sy.cy3-rs{transform-origin:50% 50%}.cy3-rs{animation-name:cy3-ts}
@keyframes cy3-tn{to{transform:rotate(-360deg)}}@keyframes cy3-ts{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.cy3-rn,.cy3-rs{animation:none}}
.cy3-zb{position:absolute;z-index:2;transform:translate(-50%,calc(-100% - 12px));max-width:260px;background:rgba(14,26,51,.92);color:#E6ECF5;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:7px 10px;font:500 12.5px/1.35 Geist,system-ui,sans-serif;pointer-events:none}.cy3-zb b{color:#fff}
.cy3-zn{cursor:pointer}.cy2-mk.cy3-gr2 span{color:#C8D2E2}.cy2-mk.cy3-mv{width:18px;height:18px}.cy2-mk.cy3-mv i{display:none}.cy3-tg[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}`;
  // deux bras enroulés autour du centre ; au nord, en s'éloignant du centre, le bras tourne dans le sens des aiguilles d'une montre (bandes de pluie d'un cyclone qui tourne à l'envers), au sud l'inverse
  const bras = (cx, cy, r, sud) => [0, 180].map(a0 => Array.from({ length: 12 }, (_, k) => { const an = (a0 + (sud ? 1 : -1) * k * 9) * RAD, rr = r * (1 + k * .09); return `${k ? 'L' : 'M'}${(cx + rr * Math.cos(an)).toFixed(1)} ${(cy - rr * Math.sin(an)).toFixed(1)}`; }).join(''));
  const periode = cat => cat >= 5 ? 2.4 : cat >= 4 ? 2.8 : cat >= 3 ? 3.3 : cat >= 2 ? 3.9 : cat >= 1 ? 4.6 : 6.5;   // secondes par tour
  // tempêtes et dépressions tropicales (pas encore des cyclones) : symbole gris, plus petit, qui tourne lentement
  const GRIS = '#A7B1C2', faible = a => !(a.cat >= 1);
  const Symbole = ({ a }) => { const c = faible(a) ? GRIS : a.couleur || coulCat(a.cat), sud = a.la < 0, r = faible(a) ? 6 : 8;
    return html`<svg class=${'cy3-sy ' + (sud ? 'cy3-rs' : 'cy3-rn')} style=${`--p:${faible(a) ? 10 : periode(a.cat)}s`} viewBox="-24 -24 48 48" aria-hidden="true"><circle r=${faible(a) ? 15 : 21} fill="#fff" fill-opacity=${faible(a) ? .08 : .16}/>${bras(0, 0, r, sud).map(d => html`<path d=${d} fill="none" stroke=${c} stroke-width="3" stroke-linecap="round"/>`)}<circle r=${r} fill=${c} stroke="#fff" stroke-width="2"/></svg>`; };
  const css = () => { if (!document.getElementById('css-cyclones')) { const s = document.createElement('style'); s.id = 'css-cyclones'; s.textContent = CSS + CSS3 + CSS_ROT; document.head.appendChild(s); } };
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} ${iso.slice(0, 4)}`; };

  // ---------- petits morceaux communs ----------
  const Badge = ({ a, court }) => html`<span class="cy2-bd" style=${`background:${a.couleur || coulCat(a.cat)};color:${a.cat >= 3 ? '#fff' : '#13224A'}`}>${court ? catCourt(a) : catLong(a)}</span>`;
  const Echelle = ({ a }) => a.cat >= 1 ? html`<span class="cy2-ech" aria-hidden="true">${[1, 2, 3, 4, 5].map(k => html`<i style=${`background:${k <= a.cat ? coulCat(k) : '#E6E2DA'}`}></i>`)}</span>` : null;
  // l'évolution prévue de l'intensité : vents prévus par le centre à chaque échéance (rien d'interpolé ; rien si la source n'en donne pas)
  const SEUILS = [[63, 0], [119, 1], [154, 2], [178, 3], [209, 4], [252, 5]];
  function Evol({ a, now }) {
    const E = (a.evol || []).filter(e => ok(e.kmh)), [ref, W] = xk.useW();
    if (E.length < 2) return null;
    const H = 82, x0 = 10, x1 = Math.max(x0 + 60, (W || 300) - 14), hm = E[E.length - 1].h || 1, vM = Math.max(130, ...E.map(e => e.kmh)) * 1.12;
    const X = h => x0 + (x1 - x0) * h / hm, v0 = Math.max(0, Math.min(40, Math.min(...E.map(e => e.kmh)) - 20)), Y = v => 16 + (H - 24) * (1 - (v - v0) / (vM - v0)), f = n => n.toFixed(1);
    const path = E.map((e, k) => `${k ? 'L' : 'M'}${f(X(e.h))} ${f(Y(e.kmh))}`).join('');
    const chips = E.filter(e => [0, 24, 48, 72, 120].includes(e.h) || (e.h === 96 && !E.some(x => x.h === 120))), recent = now - Date.parse(a.maj) < 9 * 36e5;
    const labs = E.map(e => ({ x: X(e.h), w: String(e.kmh).length * 7 + 4 })), vis = xk.sansChev(labs, 3);
    return html`<div class="cy3-ev"><p class="cy2-lab">Évolution prévue de l’intensité</p>
      ${a.tendance && html`<p class="cy3-evt">${a.tendance}</p>`}
      <div ref=${ref} class="cy3-evg">${W > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Vent maximal prévu : ${E.map(e => `${ech(e.h)} ${e.kmh} km/h`).join(', ')}`}>
        ${SEUILS.filter(([v]) => v < vM && v > v0).map(([v, c]) => html`<line x1=${x0} x2=${x1} y1=${f(Y(v))} y2=${f(Y(v))} stroke=${coulCat(c)} stroke-width="1" stroke-dasharray="2 3" opacity=".9"/><text x=${x1 + 2} y=${f(Y(v) + 3)} font-size="9" fill="#8A93A6">${c ? c : 'T'}</text>`)}
        <path d=${path} fill="none" stroke="#13224A" stroke-width="2" stroke-linejoin="round"/>
        ${E.map((e, k) => html`<circle cx=${f(X(e.h))} cy=${f(Y(e.kmh))} r=${3 + .6 * Math.max(0, e.cat + 1)} fill=${coulCat(e.cat)} stroke="#fff" stroke-width="1.5"/>${vis[k] && html`<text x=${f(X(e.h))} y=${f(Y(e.kmh) - 9)} text-anchor="middle" font-size="11" font-weight="600" fill="#13224A">${e.kmh}</text>`}`)}
      </svg>`}</div>
      <div class="cy3-evc" style=${`grid-template-columns:repeat(${chips.length},minmax(0,1fr))`}>${chips.map(e => html`<span><em>${e.h ? `+${e.h}${NB}h` : recent ? 'Maintenant' : 'Avis'}</em><b>${e.kmh}<small>${NB}km/h</small></b><i style=${`background:${coulCat(e.cat)};color:${e.cat >= 3 ? '#fff' : '#13224A'}`}>${e.nature === 'post-tropical' ? 'post-trop.' : catMot(e.cat)}</i><small>${jourC(e.t)}</small></span>`)}</div>
    </div>`;
  }

  // la fiche d'un système
  function Fiche({ a, J, lab, compact, now, sansTete }) {
    const BAS = J.bassins || {}, b = BAS[a.bassin] || {}, d = a.dep || {}, cat = (J.categories || []).find(c => c.cat === a.cat), vieux = now - Date.parse(a.maj) > 18 * 36e5;
    const pv = (a.prevu || []).filter(p => p[4]), fin = pv.length ? pv[pv.length - 1][4] : null, ev = (a.evol || []).filter(e => ok(e.kmh)).length > 1;
    return html`<div class="cy2-fi">
      ${!sansTete && html`${lab && html`<p class="cy2-lab">${lab}</p>`}
      <div class="cy2-nm"><h2>${a.nom}</h2><span>${M1(a.type || 'système')} · ${b.nom || ''}</span></div>`}
      <div class="cy2-cat"><${Badge} a=${a}/><${Echelle} a=${a}/>${/\(([^)]+)\)/.test(a.cat_txt || '') && html`<span class="cy-mu" style="font-size:13px">${a.cat_txt.match(/\(([^)]+)\)/)[1]}</span>`}</div>
      <dl class="cy2-dl">
        <div class="cy2-big"><dt>Vent moyen</dt><dd>${ok(a.vent_kmh) ? `${ent(a.vent_kmh)}${NB}km/h` : '—'}</dd></div>
        <div><dt>Se déplace</dt><dd>${d.vers ? vers(d.vers) : '—'}${ok(d.kmh) && html`<small>à ${ent(d.kmh)}${NB}km/h</small>`}</dd></div></dl>
      ${a.pays && html`<div class="cy2-mn cy2-v1"><b><i></i>Terres concernées</b><span>${a.pays} <span class="cy-mu">(selon GDACS)</span></span></div>`}
      <${Evol} a=${a} now=${now}/>
      ${!compact && cat && html`<p class="cy2-cx">${a.cat >= 1 ? html`La catégorie, de 1 à 5, mesure le vent moyen. Ici : <b>${cat.kmh}${NB}km/h</b>.` : `Vent moyen de ${cat.kmh} km/h : en dessous de 119 km/h, ce n’est pas encore un cyclone.`}</p>`}
      <dl class="cy2-dl">
        ${ok(a.pression) && html`<div><dt>Pression au centre</dt><dd>${ent(a.pression)}${NB}hPa</dd></div>`}
        ${fin && !ev && html`<div><dt>Trajectoire prévue</dt><dd>jusqu’au ${jourC(fin)}<small>${pv.length} positions prévues</small></dd></div>`}
        ${a.centre && html`<div><dt>Avis et prévision</dt><dd style="font-size:13.5px">${a.centre}</dd></div>`}
      </dl>
      <p class="cy2-src">${vieux ? html`<span class="cy2-vx">Dernier avis ${jourH(a.maj)} : pas de nouvel avis depuis.</span>` : `Avis du ${jourH(a.maj)} (heure de Paris).`} Source ${a.source || 'GDACS'}${a.centre && a.source !== 'NHC' ? `, d’après ${a.centre}` : ''}${a.lien && html` · <a href=${a.lien} target="_blank" rel="noopener">fiche détaillée ↗</a>`}</p>
    </div>`;
  }

  // la carte zoomée sur un système : image (carte dédiée si le calcul la fournit, sinon carte du bassin recadrée) + trajectoires et noms dessinés par-dessus, nets
  // vue (facultative) : { s, x, y }, zoom et décalage posés par les gestes (voir Geste) : un point p de la carte de base est dessiné en p × s + (x, y) ;
  // lim (facultatif) : reçoit la place de l'image dans la carte de base, pour que Geste garde la carte dans le cadre ; zone : [haut, bas] où poser les étiquettes
  function ZoomCarte({ a, J, url, ratio = 1.6, petit, H: Hf, legende = true, marge = [0, 0, 0, 0], vue, lim, zone }) {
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
      const cadre = [...passe.filter(p => !p[4] || Date.parse(p[4]) >= t0), [a.la, a.lo], ...prevu].map(p => P(p[0], p[1]));
      let x0 = Math.min(...cadre.map(p => p[0])), x1 = Math.max(...cadre.map(p => p[0])), y0 = Math.min(...cadre.map(p => p[1])), y1 = Math.max(...cadre.map(p => p[1]));
      const pad = (petit ? 2.5 : 3.5) * ppl; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
      const mn = (petit ? 14 : 16) * ppl; if (x1 - x0 < mn) { const c = (x0 + x1) / 2; x0 = c - mn / 2; x1 = c + mn / 2; }
      let w = x1 - x0, h = y1 - y0; if (w / h < rt) { const nw = h * rt; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / rt; y0 -= (nh - h) / 2; h = nh; }
      if (w <= iw) x0 = Math.max(0, Math.min(iw - w, x0)); if (h <= ih) y0 = Math.max(0, Math.min(ih - h, y0));
      const s = Wf / w, V = vue || { s: 1, x: 0, y: 0 }, X = (la, lo) => { const p = P(la, lo); return [((p[0] - x0) * s + ml) * V.s + V.x, ((p[1] - y0) * s + mt) * V.s + V.y]; }, f = n => n.toFixed(1);
      if (lim) lim.current = { L0: ml - x0 * s, T0: mt - y0 * s, IW: iw * s, IH: ih * s, W: Wd, H: Hh, NW: iw };
      const cur = X(a.la, a.lo), r = petit ? 7 : 10, sud = a.la < 0 ? -1 : 1, cc = a.couleur || coulCat(a.cat);
      const spir = [0, 180].map(s0 => Array.from({ length: 12 }, (_, k) => { const an = (s0 + sud * k * 9) * RAD, rr = r * (1 + k * .09); return `${k ? 'L' : 'M'}${f(cur[0] + rr * Math.cos(an))} ${f(cur[1] - rr * Math.sin(an))}`; }).join(''));
      const prv = [[a.la, a.lo], ...prevu].map(p => X(p[0], p[1])), path = prv.map((p, k) => `${k ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('');
      const seg = passe.concat([[a.la, a.lo, a.vent_kmh, a.cat]]).map(p => [X(p[0], p[1]), p[3]]);
      // étiquettes de la prévision : échéance et vent prévu (+24 h · 160 km/h) quand la source donne l'intensité, sinon un jour par point (heure de Paris)
      const evh = {}; (a.evol || []).forEach(e => { if (e.h && e.h % 24 === 0 && ok(e.kmh)) evh[e.t] = e; });
      let jv = ''; const jl = Object.keys(evh).length ? prevu.map(p => { const e = evh[p[4]]; if (!e) return null; const q = X(p[0], p[1]), dr = q[0] < Wd * .72; return { px: q[0], py: q[1], x: dr ? q[0] + 9 : q[0] - 9, y: q[1] + 4, t: `+${e.h} h · ${e.kmh} km/h`, f: petit ? 11 : 12, ancre: dr ? 'start' : 'end', p: 2, dys: [0, -14, 14, -26, 26], k: 'j' }; }).filter(Boolean)
        : prevu.map(p => { const j = p[4] ? jourC(p[4]) : ''; if (!j || j === jv) return null; jv = j; const q = X(p[0], p[1]); return { px: q[0], py: q[1], x: q[0] + 8, y: q[1] + 4, t: j, f: petit ? 11 : 12, ancre: 'start', p: 2, dys: [0, -14, 14, -26, 26], k: 'j' }; }).filter(Boolean);
      const tl = [];
      const nl = { px: cur[0], py: cur[1], x: cur[0] + r + 8, y: cur[1] - r - 2, t: `${a.nom}${ok(a.vent_kmh) && !petit ? ` · ${ent(a.vent_kmh)} km/h` : ''}`, f: petit ? 13 : 15, ancre: cur[0] > Wd * .7 ? 'end' : 'start', p: 9, dys: [0, 2 * r + 14, -10], k: 'n', ...(cur[0] > Wd * .7 ? { x: cur[0] - r - 8 } : {}) };
      // les points (position actuelle et positions prévues) comptent comme des étiquettes déjà posées : aucune étiquette ne les recouvre
      const obs = [[cur, r + 2], ...prv.slice(1).map(q => [q, petit ? 6 : 7])].map(([q, rr]) => ({ x: q[0], y: q[1] + rr * .7, w: 2 * rr, h: 2 * rr, t: '', ancre: 'middle', p: 99, k: 'o' }));
      // une étiquette dont le point est hors du cadre (carte zoomée ou déplacée) n'est pas posée : elle flotterait loin de son point
      const zh = zone ? zone[0] : 2, zb = zone ? zone[1] : Hh - 2, dedans = l => l.px == null || (l.px > -4 && l.px < Wd + 4 && l.py > zh - 10 && l.py < zb + 10);
      const eti = E.sansChevauchement([...obs, nl, ...tl, ...jl].filter(dedans), { W: Wd, haut: zh, bas: zb }).filter(l => l.k !== 'o');
      const cone = Z.nu && Array.isArray(a.cone_geo) && a.cone_geo.length > 2 ? a.cone_geo.map((p, k) => { const q = X(p[0], p[1]); return `${k ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z' : null;
      corps = html`<img src=${Z.src} alt="" draggable="false" style=${`left:${f((ml - x0 * s) * V.s + V.x)}px;top:${f((mt - y0 * s) * V.s + V.y)}px;width:${f(iw * s * V.s)}px;height:${f(ih * s * V.s)}px`}/>
        <svg width=${Wd} height=${Hh} viewBox=${`0 0 ${Wd} ${Hh}`} role="img" aria-label=${`Carte zoomée sur ${a.nom_complet || a.nom} : trajectoire passée, prévue et cône d’incertitude`}>
          ${cone && html`<path d=${cone} fill="#fff" fill-opacity=".14" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`}
          ${seg.slice(1).map((q, k) => html`<line x1=${f(seg[k][0][0])} y1=${f(seg[k][0][1])} x2=${f(q[0][0])} y2=${f(q[0][1])} stroke=${ok(q[1]) ? coulCat(q[1]) : '#B8C4D6'} stroke-width=${petit ? 3 : 4} stroke-linecap="round"/>`)}
          <path d=${path} fill="none" stroke="#fff" stroke-width=${petit ? 1.8 : 2.2} stroke-dasharray="5 5" stroke-opacity=".95"/>
          ${prevu.map((p, k) => { const q = prv[k + 1], c = ok(p[2]) && p[3] != null; return html`<circle cx=${f(q[0])} cy=${f(q[1])} r=${c ? (petit ? 3.2 : 4) + (petit ? .6 : .8) * Math.max(0, p[3] + 1) : petit ? 2.6 : 3.4} fill=${c ? coulCat(p[3]) : '#1F416E'} stroke="#fff" stroke-width=${c ? 1.3 : 1.4}/>`; })}
          <circle cx=${f(cur[0])} cy=${f(cur[1])} r=${r * 1.9} fill="#fff" fill-opacity=".16"/>
          <g class=${a.la < 0 ? 'cy3-rs' : 'cy3-rn'} style=${`--p:${periode(a.cat)}s;transform-origin:${f(cur[0])}px ${f(cur[1])}px`}>${bras(cur[0], cur[1], r, a.la < 0).map(d => html`<path d=${d} fill="none" stroke=${cc} stroke-width=${petit ? 2.4 : 3} stroke-linecap="round"/>`)}</g>
          <circle cx=${f(cur[0])} cy=${f(cur[1])} r=${r} fill=${cc} stroke="#fff" stroke-width="2"/>
          ${eti.map(l => html`<text x=${f(l.x)} y=${f(l.y)} text-anchor=${l.ancre} font-size=${l.f} font-weight=${l.k === 'n' ? 700 : l.k === 'j' ? 600 : 500} fill=${l.k === 'j' ? '#DCE6F5' : '#fff'} paint-order="stroke" stroke="#0E1A33" stroke-width=${l.k === 'n' ? 4 : 3} stroke-linejoin="round">${l.t}</text>`)}
        </svg>`;
    }
    return html`<div><div class="cy2-zw" ref=${ref} style=${`height:${Hh || (Hf || 260)}px`}>${corps}</div>
      ${legende && html`<div class="cy2-zl"><span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke=${a.couleur || '#F6D06A'} stroke-width="4" stroke-linecap="round"/></svg>déjà parcouru (couleur = force)</span>
        <span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/></svg>trajectoire prévue</span>
        <span><svg width="26" height="12" aria-hidden="true"><circle cx="5" cy="6" r="3.5" fill="#58C4A4" stroke="#fff"/><circle cx="17" cy="6" r="5.2" fill="#E5612A" stroke="#fff"/></svg>force prévue (couleur et taille)</span>
        ${a.cone && html`<span><svg width="16" height="12" aria-hidden="true"><path d="M1 6L15 1V11Z" fill="#fff" fill-opacity=".3" stroke="#fff" stroke-opacity=".6"/></svg>cône : zone où le centre devrait passer</span>`}</div>`}</div>`;
  }

  // ---------- déplacement et zoom de la carte du haut ----------
  // même logique que la carte de l'accueil (app.js, Carte) : pointeurs suivis dans une Map et capturés, pincement à deux doigts autour du point milieu,
  // fin du pincement = le doigt restant continue de déplacer, onLostPointerCapture termine le geste ; ici la vue est un état de ce seul composant (pas de toute la page)
  // vue v = { s : zoom, x, y : décalage en px } : un point p de la carte de base est dessiné en p × s + (x, y) ; borne(v) garde la carte dans le cadre
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; la page défile toujours depuis le titre et la fiche, et « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  // place vraiment libre sur la carte, mesurée sur les éléments posés dessus (titre et réponse, fiche à droite, outils, ruban, bandeau, tiroir) : [x0, y0, x1, y1] en px de la carte
  const libreDe = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; const q = s => [...el.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
    const top = q(':scope > [class$="-top"]'), cote = q(':scope > aside'), bas = q(':scope > [class$="-ou"], :scope > [class$="-sb"], :scope > [class$="-bas"]'), nx = el.nextElementSibling, sui = nx && nx.getBoundingClientRect();
    const y0 = Math.max(0, ...top.map(b => b.bottom - r.top)) + 10, x1 = Math.min(r.width, ...cote.map(b => b.left - r.left)) - 14, y1 = Math.min(r.height, ...bas.map(b => b.top - r.top), sui && sui.top < r.bottom ? sui.top - r.top : r.height) - 10;
    return [10, Math.round(y0), Math.round(x1), Math.round(y1)]; };
  const PINCE = 'emb-cy-pince';   // déjà zoomé une fois : l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra }) {
    const { useRef } = E, [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    // capture du pointeur seulement quand le geste commence vraiment (déplacement ou 2e doigt) : un simple toucher sur un repère reste un clic (zoom sur le système)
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
    const bt = (lab, d, f) => html`<button type="button" class="cy3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="cy3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="cy3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="cy3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="cy3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="cy3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  return function Cyclones() {
    const pnF = E.usePnx('cyclones', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [bk, setBk] = useState(null), [noms, setNoms] = useState(true), [comp, setComp] = useState(null), [sel, setSel] = useState(null), [vue, setVue] = useState(null), limZ = E.useRef(null);
    // noms des systèmes récemment terminés (« Kaani, sans nouvelles depuis… ») : masqués par défaut, choix mémorisé ; les cyclones en cours gardent toujours nom et catégorie
    const [lib, setLib] = useState(null), refMap = E.useRef(null), [zs, setZs] = useState(null);
    useEffect(() => { const L = libreDe(refMap.current); if (L && L[3] - L[1] > 80 && (!lib || L.some((x, i) => Math.abs(x - lib[i]) > 6))) setLib(L); });
    // fond fin du zoom (5 600 px) : chargé et décodé à l'avance, quand la page est prête, pour que le premier zoom ne marque pas d'à-coup
    useEffect(() => { const M0 = J && J.monde; if (!M0 || !M0.carte_nu_z) return; const t = setTimeout(() => { const im = new Image(); im.src = E.img('cyclones', M0.carte_nu_z) + (J.maj ? '?v=' + J.maj.replace(/\D/g, '') : ''); if (im.decode) im.decode().catch(() => {}); window.__cyZ = im; }, 1500); return () => clearTimeout(t); }, [J]);
    const [recN, setRecN0] = useState(() => { try { return localStorage.getItem('emb-cy-recents') === '1'; } catch (e) { return false; } }), setRecN = v => { setRecN0(v); try { localStorage.setItem('emb-cy-recents', v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    useEffect(() => { css(); const t0 = document.title; document.title = 'Cyclones tropicaux · Embellie'; document.body.classList.add('ocean'); E.charge('cyclones').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des cyclones ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des cyclones…</p></main>`;
    const HAUT = new URLSearchParams(location.search).get('haut') === '2' ? 2 : 1;   // provisoire : deux façons de poser le titre, à comparer
    const now = Date.now(), M = J.monde || {}, BAS = J.bassins || {}, ordre = ORDRE.filter(k => BAS[k]).concat(Object.keys(BAS).filter(k => !ORDRE.includes(k)));
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('cyclones', f) + v, RG = J.regles || { silence_h: 24, recents_j: 4 };
    const ACT = (J.actifs || []).filter(a => a && ok(a.la)).slice().sort((a, b) => (b.vent_kmh || 0) - (a.vent_kmh || 0));
    const REC = (J.recents || []).filter(r => r && r.fin);
    const cur = ACT.find(a => a.id === sel) || ACT[0], an = +(M.annee || J.date.slice(0, 4));
    const retard = J.maj && now - Date.parse(J.maj) > 12 * 36e5;   // calcul en retard : on ne sait plus si la liste est juste
    const inconnu = !ACT.length && (retard || (J.erreurs || []).some(e => e === 'gdacs' || e === 'actifs'));   // source des systèmes en panne : ne pas dire « aucun cyclone »
    // la réponse en une ligne : combien de systèmes actifs, le plus intense et où
    const nC = ACT.filter(a => a.cat >= 1).length, nT = ACT.length - nC;
    const quoi = ACT.length ? (nC && nT ? `${nC} cyclone${nC > 1 ? 's' : ''} et ${nT} tempête${nT > 1 ? 's' : ''} tropicale${nT > 1 ? 's' : ''} actifs dans le monde` : nC ? `${nC} cyclone${nC > 1 ? 's' : ''} actif${nC > 1 ? 's' : ''} dans le monde` : `${nT} ${nT > 1 ? 'tempêtes ou dépressions tropicales actives' : 'système tropical actif'} dans le monde`)
      : inconnu ? 'Systèmes en cours : données indisponibles' : 'Aucun cyclone actif dans le monde';
    const fo = ACT[0], pill = retard ? { n: 1, t: `Données du ${jourH(J.maj)} : mise à jour en retard` } : inconnu ? { n: 1, t: 'Liste des systèmes non vérifiée' }
      : fo ? { n: fo.cat >= 3 ? 2 : fo.cat >= 1 ? 1 : 0, t: `${ACT.length > 1 ? 'Le plus intense' : 'En cours'} : ${fo.nom}, ${catCourt(fo).toLowerCase().replace(/^cat\./, 'cat.')}${ok(fo.vent_kmh) ? `, ${ent(fo.vent_kmh)}${NB}km/h` : ''} ${DANS[fo.bassin] || ''}` }
      : REC.length ? { n: 0, t: `Dernier système : ${REC[0].nom}, dernier avis ${jourC(REC[0].fin)}` } : null;

    // ---------- le monde et la saison ----------
    const bk0 = bk && BAS[bk] ? bk : cur && BAS[cur.bassin] ? cur.bassin : ordre.find(x => BAS[x].en_saison) || ordre[0], Bk = BAS[bk0] || null, k = Bk ? bk0 : 'monde', C = Bk || M, taille = C.taille || [2, 1], ratio = taille[1] / taille[0];
    const pX = a => Bk ? a.xb : a.x, pY = a => Bk ? a.yb : a.y, ACTb = ACT.filter(a => !Bk || a.bassin === k);
    const nomsL = noms ? ACTb.filter(a => ok(pX(a)) && ok(pY(a))).map(a => ({ x: pX(a) * 100, y: pY(a) * 100, nom: a.nom, type: 'sys' })) : [];
    const leg = html`<span class="cy-lg">${(J.categories || []).map(c => html`<span><i style=${`background:${c.couleur}`}></i>${String(c.nom).replace('Catégorie ', 'Cat. ').replace('Dépression tropicale', 'Dépression').replace('Tempête tropicale', 'Tempête')}</span>`)}</span><span class="cy-lt">Points prévus : force prévue · pointillés : trajectoire prévue · voile blanc : cône</span>`;
    const posA = ACTb.filter(a => ok(pX(a)) && ok(pY(a))), cxA = posA.length ? pX(posA[0]) : .5;
    const carteMonde = C.carte ? html`<div class="cy-cb"><${xk.CarteM} key=${k} cx=${cxA} sauts=${posA.length > 1 ? posA.map(a => ({ lab: a.nom, x: pX(a) })) : []} src=${url(C.carte)} srcHd=${C.carte_hd ? url(C.carte_hd) : null} ratio=${ratio} mob=${mob} maxH=${Bk ? 600 : 520} titre=${`Cyclones tropicaux : ${(Bk ? Bk.nom : 'le monde').toLowerCase()}`}
      alt=${`Carte des cyclones en cours, ${Bk ? Bk.nom : 'monde entier'}, avec trajectoires passées et prévues`} toggles=${[{ lab: mob ? 'Noms' : 'Noms des systèmes', on: noms, set: setNoms }]} noms=${nomsL}/><div class="cy-bar">${leg}</div></div>` : null;
    const bassinsSw = html`<div class="cy2-sw" role="group" aria-label="Bassin">${ordre.map(x => [x, BAS[x].nom]).map(([x, n]) => html`<button type="button" aria-pressed=${k === x} onClick=${() => setBk(x)}>${n}${x !== 'monde' && (BAS[x].actifs || []).length > 0 && html`<i style="background:#E5612A"></i>`}</button>`)}</div>`;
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
      return [html`<button type="button" class="st-lk" onClick=${() => { setBk(x); const e = document.getElementById('cy3-bassin'); e && e.scrollIntoView({ block: 'start' }); }}>${b.nom}</button><span class="cy-sous">${b.sous || ''}</span>`, `${b.saison || ''}${b.en_saison === false ? ' · terminée' : ''}`,
        ok(bc.tempetes) ? html`<b style=${`color:${dt >= 2 ? '#C4322B' : dt <= -2 ? '#2563C9' : '#13224A'}`}>${bc.tempetes}</b> <span class="cy-mu">/ ${d1(bn.tempetes)}</span>` : '—',
        ok(bc.forts) ? gris(bc.forts, d1(bn.forts)) : '—', ok(bc.majeurs) ? gris(bc.majeurs, d1(bn.majeurs)) : '—', ok(bc.ace) ? gris(d1(bc.ace), d1(bn.ace)) : '—', b.rang_ace && b.rang_ace[0] ? `${rang(b.rang_ace[0])} / ${b.rang_ace[1]}` : '—']; });
    const fichesB = ordre.map((x, n) => { const b = BAS[x], l = lignesB[n]; return { t: html`<button type="button" class="st-lk" onClick=${() => setBk(x)}>${b.nom}</button>`, d: html`<span class="cy-mu" style="font-size:12.5px">${l[1]}</span>`, s: b.sous || '', v: [['Tempêtes', l[2]], ['dont cyclones', l[3]], ['dont majeurs', l[4]], ['Énergie', l[5]], ['Rang', l[6]]] }; });
    const comprendre = [['Comment lit-on la force d’un cyclone ?', html`On utilise l’échelle de Saffir-Simpson, selon le vent moyen le plus fort :<span class="cy-cats">${(J.categories || []).map(c => html`<span><b><i style=${`background:${c.couleur}`}></i>${c.nom}</b><em class="cy-mu" style="font-style:normal">${String(c.kmh).replace(/ et plus$/, '')}${NB}km/h${/ et plus$/.test(c.kmh) ? ' et plus' : ''}</em></span>`)}</span>`],
      ['Comment lire l’évolution prévue ?', 'Pour chaque système, le centre qui le suit publie, avec sa trajectoire, le vent moyen maximal qu’il prévoit à chaque échéance (+12 h, +24 h, +48 h…), compté à partir de l’heure de son dernier avis. Sur la carte, chaque point prévu prend la couleur et la taille de la force prévue. Les prévisions d’intensité sont moins sûres que celles de trajectoire : un cyclone peut se renforcer très vite. Quand la source ne donne pas d’intensité prévue, rien n’est affiché.'],
      ['Que veut dire le cône ?', 'C’est la zone où le centre du cyclone devrait passer dans les prochains jours, en tenant compte de l’erreur habituelle des prévisions. Il s’élargit avec le temps. Attention : les vents forts et les pluies peuvent toucher des zones situées en dehors du cône.'],
      ['Pourquoi un système quitte-t-il la liste ?', `Un système n’est plus compté comme actif dès que sa source le déclare terminé (dernier avis, système dissipé ou devenu post-tropical), ou quand aucun nouvel avis n’est arrivé depuis plus de ${RG.silence_h} heures : les centres en publient normalement toutes les 6 heures (toutes les 12 heures dans le Pacifique Sud). Il reste ensuite ${RG.recents_j} jours dans « Récemment terminés », avec la date de son dernier avis.`],
      ['Qu’est-ce que l’énergie cumulée ?', 'Elle additionne, toutes les 6 heures, le carré du vent maximal de chaque tempête : une saison avec peu de systèmes mais très puissants peut donc dépasser une saison avec beaucoup de petits systèmes.'],
      ['Cyclone, ouragan, typhon : quelle différence ?', 'C’est le même phénomène. On dit ouragan dans l’Atlantique et le Pacifique nord-est, typhon dans le Pacifique nord-ouest et cyclone dans l’océan Indien et le Pacifique sud.'],
      ['Qui fait foi en cas de menace ?', 'Les prévisions officielles et les consignes de sécurité viennent du service météorologique et des autorités du pays concerné. Embellie résume ces avis pour suivre les cyclones du monde entier, sans les remplacer.'],
      J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);
    const centreB = Bk && Bk.centre ? `Centre régional : ${Bk.centre}` : '';
    // récemment terminés : nom, force, bassin, date du dernier avis et raison
    const Recents = () => html`<ul class="cy2-sl cy3-rc">${REC.map(r => html`<li><span><b>${r.nom || 'Sans nom'}</b> <span class="cy-mu">${ok(r.cat_max) && r.cat_max >= 1 ? `· jusqu’à la cat. ${r.cat_max}` : r.cat_max === 0 ? '· tempête tropicale' : ''}</span><br/><span class="cy-mu" style="font-size:12.5px">${(BAS[r.bassin] || {}).nom || ''}${r.pays ? ` · ${r.pays}` : ''}</span></span><span>dernier avis ${jourC(r.fin)} à ${paris(Date.parse(r.fin)).h}${NB}h<br/><span class="cy-mu" style="font-size:12.5px">${M1(r.raison_txt || '')}</span></span></li>`)}</ul>`;
    const blocRec = ACT.length > 0 && REC.length > 0 && html`<${StBloc} titre="Récemment terminés" sous=${`Plus comptés comme actifs : clos par leur source, ou sans nouvel avis depuis plus de ${RG.silence_h} h. Gardés ${RG.recents_j} jours.`}><${Recents}/></${StBloc}>`;
    const saison = () => html`
      <${StBloc} titre=${`La saison ${an} dans le monde`} sous=${M.phrase || 'Depuis le 1er janvier, tous les bassins'}><${StChiffres} items=${chiffres}/>
        ${c2 && html`<div style="margin-top:16px"><${SvAnnee} titre="Énergie cumulée, jour par jour" c=${c2} an=${an} fmt=${(x, ax) => ax ? ent(x * 100) : ent(x * 100) + ' (énergie cumulée)'} unite="Énergie cumulée des cyclones" mob=${mob} comp=${cmp} setComp=${setComp} noms=${recA ? { [recA[0]]: 'record' } : {}}
          sous=${`Tous les bassins, depuis le 1er janvier · en pointillés, la moyenne 1991-2020${recA ? ` · record ${recA[0]} (${ent(recA[1])})` : ''}`}/></div>`}</${StBloc}>
      ${lignesB.length > 0 && html`<${StBloc} titre="La saison par bassin" sous="Les sept bassins où naissent les cyclones · depuis le début de la saison · en gris, la moyenne 1991-2020 à la même date">${mob ? html`<${xk.Fiches} items=${fichesB}/>` : html`<div class="cy-tw"><${StTab} tetes=${['Bassin', 'Saison', 'Tempêtes', 'dont cyclones', 'dont majeurs', 'Énergie', 'Rang énergie']} al=${['l', 'l', 'r', 'r', 'r', 'r', 'r']} lignes=${lignesB}/></div>`}</${StBloc}>`}
      ${carteMonde && html`<div id="cy3-bassin" style="scroll-margin-top:12px"><${StBloc} titre=${`Carte du bassin : ${Bk ? Bk.nom : 'monde'}`} sous=${Bk ? [Bk.phrase || Bk.sous, centreB].filter(Boolean).join(' · ') : ''}>${bassinsSw}<div style="margin-top:12px">${carteMonde}</div></${StBloc}></div>`}
      <${StComp} q=${comprendre}/>`;

    // ---------- aucun système actif : un état clair, à l'échelle du monde ----------
    const enS = ordre.filter(x => BAS[x].en_saison), horsS = ordre.filter(x => BAS[x].en_saison === false);
    const Calme = () => inconnu ? html`<section class="cy2-calme" style="grid-template-columns:1fr"><div><span class="cy2-pl cy2-v1"><i></i>Données manquantes</span><h2 style="margin-top:12px">Liste des cyclones indisponible</h2><p>${retard ? `Les données datent du ${jourH(J.maj)} : la mise à jour a pris du retard, on ne peut pas dire s’il y a un cyclone en ce moment.` : 'La source des systèmes en cours (GDACS) n’a pas répondu : on ne peut pas dire s’il y a un cyclone en ce moment.'} Nouvel essai dans quelques heures. En cas de menace, suivez le service météorologique de votre pays.</p></div></section>`
      : html`<section class="cy2-calme"><div><span class="cy2-pl cy2-v0"><i></i>Tout est calme</span><h2 style="margin-top:12px">Aucun cyclone actif</h2>
        <p>Aucune tempête tropicale ni aucun cyclone n’est actif dans le monde en ce moment, d’après GDACS et le NHC (calcul du ${jourH(J.maj)}).</p>
        ${REC.length > 0 ? html`<p class="cy2-lab" style="margin-top:16px">Récemment terminés</p><${Recents}/>` : J.dernier && J.dernier.nom && html`<p><b>Dernier système :</b> ${J.dernier.nom_complet || J.dernier.nom}${ok(J.dernier.cat) && J.dernier.cat >= 1 ? ` (catégorie ${J.dernier.cat})` : ''} ${DANS[J.dernier.bassin] || ''}${J.dernier.fin ? `, jusqu’au ${paris(Date.parse(J.dernier.fin)).d} ${paris(Date.parse(J.dernier.fin)).m}` : ''}.</p>`}</div>
      ${!mob && html`<div><p class="cy2-lab">Les saisons des cyclones</p><ul class="cy2-sl">${[...enS, ...horsS].map(x => html`<li><span><b>${BAS[x].nom}</b><br/><span class="cy-mu" style="font-size:12.5px">${BAS[x].sous}</span></span><span>${BAS[x].en_saison ? html`<b style="color:#8A4B00">en saison</b><br/>` : html`<b>hors saison</b><br/>`}${BAS[x].periode}</span></li>`)}</ul></div>`}</section>`;

    // ---------- le haut de page : carte plein cadre, titre posé dessus, fiche du système à droite (tiroir sur mobile) ----------
    const labCur = a => a === ACT[0] ? (ACT.length > 1 ? 'Le plus intense en ce moment' : 'Le seul système actif') : 'Système sélectionné';
    const vb = vue === 'monde' || !ACT.length ? null : ACT.find(a => a.id === vue) || null, fa = vb || cur;
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0;   // barre des rubriques collée en bas de l'écran (téléphone)
    const bandeau = HAUT === 2 ? (mob ? 0 : 112) : 0;
    const TIROIR = 22;   // sur mobile, la fiche remonte un peu sur le bas de la carte (bord arrondi et poignée)
    // téléphone : la carte prend tout l'écran sous l'en-tête, moins le haut de la fiche qui dépasse (environ 70 px : on voit qu'il y a une fiche à faire remonter)
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR - (HAUT === 2 ? 96 : 0)))) : Math.round(Math.min(860, Math.max(540, innerHeight - hh - bandeau)));
    const hautT = HAUT === 1 ? (mob ? 66 : 205) : 14;   // place prise en haut par le titre posé sur la carte
    const RUB = 36;   // hauteur du ruban des systèmes (téléphone)
    const mg = mob ? [hautT, 0, TIROIR + RUB + 14, 0] : [HAUT === 1 ? hautT : 70, 440, 54, 0];   // [haut, droite, bas, gauche] : place prise par ce qui est posé sur la carte
    // vue monde : image répétée (la carte fait le tour de la Terre) ; centrée sur tous les systèmes s'ils tiennent, sinon sur celui de la fiche
    const rM = M.taille_hd || M.taille || [2800, 817], iw = Math.round(Hm * rM[0] / rM[1]), vis = mob ? Wv : Wv - 440;
    const xs = ACT.map(a => a.x).filter(ok).sort((p, q) => p - q); let cx = fa && ok(fa.x) ? fa.x : REC[0] && ok(REC[0].x) ? REC[0].x : .6;
    if (xs.length > 1 && !mob) { let best = null; xs.forEach((x0, i) => { const fin = xs[(i + xs.length - 1) % xs.length] + (i ? 1 : 0), sp = fin - x0; if (!best || sp < best[0]) best = [sp, x0 + sp / 2]; }); if (best[0] * iw + 220 <= vis) cx = best[1] % 1; }
    const dec = Math.round(cx * iw + iw - (mob ? Wv / 2 : vis / 2 + 20));
    const zoomer = a => { setSel(a.id); setVue(a.id); };
    // vue monde : la carte fait le tour de la Terre (image répétée, décalage ramené dans [-largeur, 0[) ; zoom de 1 à 4 ; à la verticale, une fois zoomé,
    // on peut amener sous les yeux ce qui était caché par le titre ou le ruban
    // carte du monde sans trajectoires (carte_nu, 2 800 px) et sa version fine pour le zoom (carte_nu_z, 5 600 px) quand le calcul les fournit : trajectoires et symboles redessinés en vecteur ;
    // zoom net : jusqu'à 1,25 px d'écran par px de la plus fine des cartes disponibles
    const NU = !!(M.carte_nu && M.taille_nu), rZ = NU ? (M.taille_nu_z || M.taille_nu) : rM, sMaxM = E.cl(1.25 * rZ[0] / iw, 1, 4);
    // cadrage de départ (ordinateur, vue monde) : tous les systèmes en cours dans la place vraiment libre (mesurée), en dézoomant jusqu'à ×0,5 s'il le faut ;
    // téléphone : trop étroit pour deux bassins, la carte reste centrée sur le système de la fiche (les boutons des systèmes y mènent)
    let fitM = null; const PA = ACT.filter(a => ok(a.x) && ok(a.y));
    if (!mob && lib && PA.length) { const xs2 = PA.map(a => a.x).sort((p, q) => p - q); let best = [0, xs2[0]];
      if (xs2.length > 1) { best = null; xs2.forEach((x0, i) => { const fin2 = xs2[(i + xs2.length - 1) % xs2.length] + (i ? 1 : 0), sp = fin2 - x0; if (!best || sp < best[0]) best = [sp, x0 + sp / 2]; }); }
      const y0s = Math.min(...PA.map(a => a.y)), y1s = Math.max(...PA.map(a => a.y)), fw = lib[2] - lib[0] - 200, fh = lib[3] - lib[1] - 70;
      const s0 = E.cl(Math.min(1, best[0] > 0 ? fw / (best[0] * iw) : 1, y1s > y0s ? fh / ((y1s - y0s) * Hm) : 1), .5, 1);
      fitM = { s: s0, x: Math.round((lib[0] + lib[2]) / 2 - (best[1] % 1) * iw * s0 - iw * s0), y: Math.round((lib[1] + lib[3]) / 2 - (y0s + y1s) / 2 * Hm * s0) }; }
    const sMinM = fitM ? fitM.s : 1;
    const bMonde = n => { const s = E.cl(n.s, sMinM, sMaxM), W = iw * s, k = E.cl((s - 1) * 2, 0, 1), x = ((n.x % W) + W) % W - W;
      return { s, x, y: s < 1 ? E.cl(n.y, Math.min(0, Hm - Hm * s - mg[2]), Math.max(0, Hm - Hm * s)) : E.cl(n.y, Math.min(0, Hm - Hm * s) - mg[2] * k, mg[0] * k) }; };
    // étiquettes des repères : à droite, à gauche, dessous ou dessus, là où elles ne touchent ni une autre étiquette ni un autre repère ; sinon sans le détail, sinon rien (le point reste)
    const placeEti = L => { const pris = L.map(l => [l.x - 10, l.y - 10, l.x + 10, l.y + 10, l]), lw = t => t.length * 7.1 + 18, H2 = 12, res = new Map();
      for (const l of L) { let ok2 = null;
        for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t);
          for (const [c, bx] of [['d', [l.x + 13, l.y - H2, l.x + 13 + w, l.y + H2]], ['g', [l.x - 13 - w, l.y - H2, l.x - 13, l.y + H2]], ['b', [l.x - w / 2, l.y + 13, l.x + w / 2, l.y + 13 + 2 * H2]], ['h', [l.x - w / 2, l.y - 13 - 2 * H2, l.x + w / 2, l.y - 13]]]) {
            if (bx[0] < 4 || bx[2] > Wv - 4 || bx[1] < (mob ? mg[0] : 2) || bx[3] > Hm - (mob ? mg[2] : 56)) continue;   // pas sous le titre, le ruban ou le bandeau
            if (pris.some(q => q[4] !== l && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
            ok2 = { c, court: t !== l.t }; pris.push([...bx, l]); break; }
          if (ok2) break; }
        res.set(l, ok2); }
      return res; };
    // trajectoires sur la carte du monde, en vecteur (nettes à tous les zooms) : chemin parcouru coloré par la force, trajectoire prévue en pointillés, points prévus (force prévue), cône
    const bbM = M.bbox || [-180, -50, 180, 55], fxM = lo => (lo - bbM[0]) / (bbM[2] - bbM[0]), fyM = la => (bbM[3] - la) / (bbM[3] - bbM[1]);
    const traces = (X, Y, n) => ACT.filter(a => ok(a.la) && ok(a.x)).map(a => { let l0 = null; const dr = p => { let lo = p[1]; if (l0 != null) { while (lo - l0 > 180) lo -= 360; while (lo - l0 < -180) lo += 360; } l0 = lo; return [p[0], lo, p[2], p[3]]; };
      const passe = (a.passe || []).filter(p => ok(p[0])), prevu = (a.prevu || []).filter(p => ok(p[0])), tout = [...passe, [a.la, a.lo, a.vent_kmh, a.cat], ...prevu].map(dr), ic = passe.length;
      const dx = a.x - fxM(tout[ic][1]), P = p => [X(n + fxM(p[1]) + dx), Y(fyM(p[0]))], f = v => v.toFixed(1), Q = tout.map(P), cc = a.couleur || coulCat(a.cat);
      let l1 = null; const cone = Array.isArray(a.cone_geo) && a.cone_geo.length > 2 ? a.cone_geo.map((p, k) => { let lo = p[1]; if (l1 == null) { lo = tout[ic][1] + ((lo - tout[ic][1] + 540) % 360 - 180); } else { while (lo - l1 > 180) lo -= 360; while (lo - l1 < -180) lo += 360; } l1 = lo; const q = P([p[0], lo]); return `${k ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z' : null;
      return html`<g key=${n + a.id}>${cone && html`<path d=${cone} fill="#fff" fill-opacity=".14" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`}
        ${Q.slice(1, ic + 1).map((q, k) => html`<line x1=${f(Q[k][0])} y1=${f(Q[k][1])} x2=${f(q[0])} y2=${f(q[1])} stroke=${ok(tout[k + 1][3]) ? coulCat(tout[k + 1][3]) : '#B8C4D6'} stroke-width="3.5" stroke-linecap="round"/>`)}
        ${Q.slice(0, ic).filter((_, k) => k % 2 === 0).map((q, k) => html`<circle cx=${f(q[0])} cy=${f(q[1])} r="2.6" fill=${ok(tout[k * 2][3]) ? coulCat(tout[k * 2][3]) : '#B8C4D6'}/>`)}
        ${prevu.length > 0 && html`<path d=${Q.slice(ic).map((q, k) => `${k ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`).join('')} fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="5 5" stroke-opacity=".9"/>`}
        ${Q.slice(ic + 1).map((q, k) => { const p = tout[ic + 1 + k], c = ok(p[2]) && p[3] != null; return html`<circle cx=${f(q[0])} cy=${f(q[1])} r=${c ? 3.2 + .7 * Math.max(0, p[3] + 1) : 3} fill=${c ? coulCat(p[3]) : 'none'} stroke="#fff" stroke-width="1.3"/>`; })}</g>`; });
    // zones où un cyclone tropical pourrait se former (NHC : zone et probabilité à 2 et 7 jours ; JTWC : perturbation suivie et potentiel sur 24 h), en gris hachuré, discrètes ; texte au survol ou au toucher
    const FORM = (J.formation || []).filter(z => ok(z.la) && ok(z.lo));
    const zTxt = z => z.src === 'NHC' ? html`<b>Zone surveillée</b> : ${ok(z.p7) ? `${Math.round(z.p7)}${NB}% de chances qu’un cyclone tropical (dépression ou tempête) s’y forme d’ici 7 jours` : 'formation possible d’un cyclone tropical'}${ok(z.p2) ? `, ${Math.round(z.p2)}${NB}% d’ici 48${NB}h` : ''} (NHC)`
      : html`<b>Perturbation${z.id ? ' ' + z.id : ''}</b> : potentiel ${z.pot} de devenir un cyclone tropical significatif dans les 24${NB}h (JTWC)`;
    const zones = (X, Y, n) => FORM.map((z, k) => { const lo0 = z.lo, P = (la, lo) => { while (lo - lo0 > 180) lo -= 360; while (lo - lo0 < -180) lo += 360; return [X(n + fxM(lo)), Y(fyM(la))]; }, f = v => v.toFixed(1);
      const ev = { class: 'cy3-zn', 'pointer-events': 'visiblePainted', onClick: e => { e.stopPropagation(); setZs(zs === k ? null : k); }, onPointerEnter: e => { if (e.pointerType === 'mouse') setZs(k); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setZs(null); } };
      if (z.poly && z.poly.length > 2) return html`<path key=${'f' + n + k} d=${z.poly.map((p, i) => { const q = P(p[0], p[1]); return `${i ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`; }).join('') + 'Z'} fill="url(#cy3-hach)" stroke=${GRIS} stroke-width="1.4" stroke-dasharray="5 4" stroke-opacity=".85" ...${ev}/>`;
      const c = P(z.la, z.lo), r = Math.max(9, 2.5 / 360 * iw * (zoomV || 1)); return html`<circle key=${'f' + n + k} cx=${f(c[0])} cy=${f(c[1])} r=${f(r)} fill="url(#cy3-hach)" stroke=${GRIS} stroke-width="1.4" stroke-dasharray="4 4" stroke-opacity=".85" ...${ev}/>`; });
    let zoomV = 1;
    const mondeV = V => { zoomV = V.s; const W = iw * V.s, Hs = Hm * V.s, X = x => V.x + x * W, Y = y => V.y + y * Hs, dans = x => x > -60 && x < Wv + 60;
      const L = [];
      [0, 1, 2].forEach(n => { ACT.filter(a => ok(a.x) && ok(a.y)).forEach(a => { const x = X(n + a.x); if (dans(x)) L.push({ a, x, y: Y(a.y), t: `${a.nom} ${catCourt(a)}`, c: a.nom, n }); });
        REC.filter(r => ok(r.x) && ok(r.y)).forEach(r => { const x = X(n + r.x); if (dans(x)) L.push({ r, x, y: Y(r.y), t: `${r.nom} ${r.raison === 'silence' ? `sans nouvelles depuis ${jourC(r.fin)}` : `terminé · ${jourC(r.fin)}`}`, c: r.nom, n }); }); });
      const pl = placeEti(recN ? L : L.filter(l => !l.r)), pos = c => ({ d: 'left:24px;top:50%;transform:translateY(-50%)', g: 'left:auto;right:24px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:24px;transform:translateX(-50%)', h: 'left:50%;bottom:24px;transform:translateX(-50%)' })[c];
      const eti = (l, nom, det) => { const p2 = pl.get(l); return p2 && html`<span style=${pos(p2.c)}>${nom}${!p2.court && html` <em>${det}</em>`}</span>`; };
      const fin = NU && M.carte_nu_z && W > 1.25 * M.taille_nu[0], vis = n => X(n) < Wv + 40 && X(n + 1) > -40;
      return html`<div class="cy2-ws" onClick=${() => { if (zs != null) setZs(null); }}>${[0, 1, 2].map(n => html`<img src=${url(NU ? M.carte_nu : M.carte_hd || M.carte)} alt=${n ? '' : 'Carte du monde des cyclones en cours'} draggable="false" style=${`left:${(X(n)).toFixed(1)}px;top:${V.y.toFixed(1)}px;width:${W.toFixed(1)}px;height:${Hs.toFixed(1)}px`}/>`)}
        ${fin && [0, 1, 2].filter(vis).map(n => html`<img key=${'z' + n} src=${url(M.carte_nu_z)} alt="" draggable="false" style=${`left:${(X(n)).toFixed(1)}px;top:${V.y.toFixed(1)}px;width:${W.toFixed(1)}px;height:${Hs.toFixed(1)}px`}/>`)}
        ${(NU || FORM.length > 0) && html`<svg width=${Wv} height=${Hm} style="position:absolute;left:0;top:0;pointer-events:none" aria-hidden="true"><defs><pattern id="cy3-hach" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill=${GRIS} fill-opacity=".07"/><line x1="0" y1="0" x2="0" y2="7" stroke=${GRIS} stroke-width="1.6" stroke-opacity=".45"/></pattern></defs>
          ${[0, 1, 2].filter(vis).map(n => zones(X, Y, n))}${NU && [0, 1, 2].filter(vis).map(n => traces(X, Y, n))}</svg>`}
        ${zs != null && FORM[zs] && (() => { const z = FORM[zs]; let best = null; [0, 1, 2].forEach(n => { const x = X(n + fxM(z.lo)); if (x > 0 && x < Wv && (!best || Math.abs(x - Wv / 2) < Math.abs(best - Wv / 2))) best = x; }); return best != null && html`<div class="cy3-zb" role="status" style=${`left:${best.toFixed(1)}px;top:${Y(fyM(z.la)).toFixed(1)}px`}>${zTxt(z)}</div>`; })()}
        ${L.filter(l => l.r).map(l => html`<span class="cy3-rk" key=${'r' + l.n + l.r.nom} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}><i></i>${eti(l, l.r.nom, l.r.raison === 'silence' ? `sans nouvelles depuis ${jourC(l.r.fin)}` : `terminé · ${jourC(l.r.fin)}`)}</span>`)}
        ${L.filter(l => l.a).map(l => html`<button type="button" class=${'cy2-mk' + (NU ? ' cy3-mv' : '') + (faible(l.a) ? ' cy3-gr2' : '')} key=${'a' + l.n + l.a.id} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${() => zoomer(l.a)} aria-label=${`${l.a.nom}, ${catLong(l.a)} : zoomer`}><i style=${`background:${faible(l.a) ? GRIS : l.a.couleur || coulCat(l.a.cat)}`}></i>${NU && html`<${Symbole} a=${l.a}/>`}${eti(l, l.a.nom, catCourt(l.a))}</button>`)}</div>`; };
    // vue d'un système : carte zoomée (ZoomCarte), qu'on peut agrandir, réduire jusqu'à voir toute l'image et déplacer dans les limites de l'image
    // zoom net : jusqu'à 1,25 px d'écran par px de la carte zoomée du calcul (trajectoires et noms, dessinés en vecteur, restent nets)
    const bZoom = n => { const l = limZ.current; if (!l || !l.IW) return n; const sMin = Math.min(1, Math.max(l.W / l.IW, l.H / l.IH, .3)), s = E.cl(n.s, sMin, E.cl(1.25 * (l.NW || l.IW) / l.IW, 1, 6));
      let ax = l.W - (l.L0 + l.IW) * s - mg[1], bx = -l.L0 * s + mg[3], ay = l.H - (l.T0 + l.IH) * s - mg[2], by = -l.T0 * s + mg[0];
      if (s <= 1.001) { ax = Math.min(ax, 0); bx = Math.max(bx, 0); ay = Math.min(ay, 0); by = Math.max(by, 0); }   // la vue de départ reste toujours permise
      return { s, x: E.cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: E.cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:68px`;
    const carte = vb ? html`<${Geste} key=${'z' + vb.id + Hm + Wv} v0=${{ s: 1, x: 0, y: 0 }} borne=${bZoom} mob=${mob} outils=${outils}
        rendu=${V => html`<${ZoomCarte} a=${vb} J=${J} url=${url} H=${Hm} legende=${false} vue=${V} lim=${limZ} zone=${mob ? [hautT + 4, Hm - TIROIR - RUB - 14] : [2, Hm - 58]} marge=${mob ? [hautT + 14, 12, TIROIR + RUB + 26, 12] : [hautT + 10, 440, 56, 40]}/>`}/>`
      : html`<${Geste} key=${'m' + dec + Hm + Wv + (fitM ? [fitM.s.toFixed(3), fitM.x, fitM.y].join(',') : '')} v0=${fitM || { s: 1, x: -dec, y: 0 }} borne=${bMonde} mob=${mob} outils=${outils} rendu=${mondeV}
          extra=${REC.some(r => ok(r.x)) && html`<button type="button" class="cy3-ens cy3-tg" role="switch" aria-checked=${recN} title=${recN ? 'Masquer les noms des systèmes terminés' : 'Afficher les noms des systèmes récemment terminés'} onClick=${() => setRecN(!recN)}>Récents</button>`}/>`;
    const sw = (ACT.length > 0) && html`<div class="cy3-sw" role="group" aria-label="Choisir la vue"><button type="button" aria-pressed=${!vb} onClick=${() => setVue('monde')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>Monde</button>${ACT.map(a => html`<button type="button" aria-pressed=${vb === a} onClick=${() => zoomer(a)}><i style=${`background:${faible(a) ? GRIS : a.couleur || coulCat(a.cat)}`}></i>${a.nom}<em>${catCourt(a)}</em></button>`)}</div>`;
    const pj = paris(Date.parse(J.date + 'T12:00:00Z'));
    const titre = html`<div class="cy3-ti"><h1>Cyclones tropicaux</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOISC[pj.m] || pj.m}` : `Ouragans, typhons et cyclones dans le monde entier · suivi du ${dateL(J.date)}`}</p></div>`;
    // téléphone : la réponse tient en une ligne (le détail est dans la fiche) ; une alerte sur les données garde toute sa place
    const court = fo && !retard && !inconnu ? `${quoi.replace(/ dans le monde$/, '')} · le plus intense : ${fo.nom}, ${catCourt(fo).toLowerCase()}` : pill ? `${quoi.replace(/ dans le monde$/, '')} · ${pill.t}` : quoi;
    const verdict = mob ? html`<p class=${'cy3-un' + (retard || inconnu ? ' cy3-unl' : '')} title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'cy3-p' + (pill ? pill.n : 0)}></i>${court}</p>`
      : html`<div class="cy3-vd"><b>${quoi}</b>${pill && html`<span class=${'cy2-pl cy3-pl cy3-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const legG = (ACT.some(faible) || FORM.length > 0) ? ` · en gris : ${[ACT.some(faible) && 'tempêtes et dépressions tropicales', FORM.length > 0 && 'zones où un cyclone pourrait se former (touchez-les)'].filter(Boolean).join(', ')}` : '';
    const legC = vb ? `Trait plein : chemin parcouru (couleur = force) · points : force prévue (couleur et taille) · pointillés : trajectoire prévue${vb.cone ? ' · voile : cône, où le centre devrait passer' : ''}` : ACT.length ? `Touchez un système pour zoomer · points colorés : force prévue${legG}` : FORM.length ? `En gris : zones où un cyclone pourrait se former (touchez-les)` : '';
    const band = html`<div class="cy2-sb"><span>Saison ${an} : <b>${cp.tempetes ?? '—'} tempêtes nommées</b> (${d1(nd.tempetes)} d’habitude à cette date)</span><span>Énergie cumulée <b>${aceF(cp.ace)}</b> (${aceF(nd.ace)} d’habitude${rg && rg[0] ? `, ${rang(rg[0])} sur ${rg[1]} ans` : ''})</span><span class="cy3-sbl">${legC}</span></div>`;
    const fiche = fa ? html`<${Fiche} a=${fa} J=${J} lab=${vb ? 'Système sélectionné' : labCur(fa)} now=${now}/>` : Calme();
    const haut = mob ? html`<section class=${'cy3 cy3-m cy3-h' + HAUT} style=${`margin-top:-16px`}>
        ${HAUT === 2 && html`<div class="cy3-bd">${titre}${verdict}</div>`}
        <div class="cy3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}
          ${HAUT === 1 && html`<div class="cy3-gr"></div><div class="cy3-top">${titre}${verdict}</div>`}
          <div class="cy3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="cy2-ti" style=${`margin-top:-${TIROIR}px`}>${fiche}${ACT.length > 0 && html`<p class="cy3-lgm">${vb ? `Sur la carte : trait, chemin parcouru (couleur = force) · points, force prévue · pointillés, trajectoire prévue${vb.cone ? ' · voile, cône où le centre devrait passer' : ''}.` : `Sur la carte : touchez un système pour zoomer sur sa trajectoire · points colorés, force prévue${legG}.`}</p>`}</div></section>`
      : html`<section class=${'cy3 cy3-d cy3-h' + HAUT} style="margin-top:-22px">
        ${HAUT === 2 && html`<div class="cy3-bd" style=${`height:${bandeau}px`}><div class="cy3-in">${titre}<div class="cy3-bdr">${verdict}</div></div></div>`}
        <div class="cy3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}
          ${HAUT === 1 && html`<div class="cy3-gr"></div>`}
          <div class="cy3-top">${HAUT === 1 && html`${titre}${verdict}`}${sw}</div>
          <aside class=${'cy2-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="cyclones"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="cyclones"/>`}${band}</div></section>`;

    return html`<main class="stp"><div class="st-in">${haut}
      ${blocRec}${saison()}
      </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
