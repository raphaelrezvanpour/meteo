// page de suivi « Pollens » (#pollens), données de la branche pollens : d/pollens/jour.json, d/pollens/grille.json (ville choisie) et les cartes de l'Europe
// disposition B (comme Cyclones) : grande carte de l'Europe qu'on déplace et qu'on zoome, titre et réponse en une ligne posés dessus, fiche « chez toi » à droite (tiroir sur mobile)
(window.EMB_PAGES = window.EMB_PAGES || {}).pollens = E => {
  const { html, useState, useEffect, NB, paris, useMob, StChiffres, StBloc, StTab, StComp } = E;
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
  const LI = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—';
  const useW = xk.useW;
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], JS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  const MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const JOURSL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const ALL = { fort: '#E0703A', moyen: '#E8B84A', faible: '#9CC27A' }, ALLT = { fort: 'très allergisant', moyen: 'assez allergisant', faible: 'peu allergisant' };
  const OU = s => String(s || '').replace(/^surtout /, '').replace(/^(dans le|autour de la) /, '').replace('dans le nord, l’est et en montagne', 'Nord, Est, montagne').replace('vallée du Rhône, nord de l’Italie, Europe centrale', 'Rhône, Italie du Nord, Europe centrale');
  const ORDRE_P = ['graminees', 'bouleau', 'ambroisie', 'olivier', 'aulne', 'armoise'];   // les plus allergisantes d'abord
  const M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const isoParis = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const jourD = iso => new Date(Date.parse(iso + 'T12:00:00Z'));
  const dateC = iso => { const d = jourD(iso); return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
  const dateL = iso => { const d = jourD(iso); return `${JOURSL[d.getUTCDay()]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOISL[d.getUTCMonth()]}`; };
  const dkm = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  // niveau d'une valeur (grains/m³, moyenne de la journée) d'après les seuils de la plante : 0 nul … 4 très élevé ; null si pas de valeur
  const niveauDe = (v, s) => !ok(v) || !s ? null : v < s[0] ? 0 : 1 + s.slice(1).filter(x => v >= x).length;
  // valeurs à la ville choisie : moyenne des points de grille les plus proches (pondérée par la distance) ; null si aucun point à moins de 60 km (mer, hors de la zone du modèle)
  const auPoint = (G, PL, la, lo) => {
    const P = G.pts || [], d = P.map((p, i) => [dkm(la, lo, p[0], p[1]), i]).filter(x => x[0] < 95).sort((a, b) => a[0] - b[0]).slice(0, 4);
    if (!d.length || d[0][0] > 60) return null;
    const pl = {};
    Object.keys(PL).forEach(k => { const jours = (G.plantes || {})[k] || [], s = PL[k].seuils;
      const vj = jours.map(arr => { if (!arr) return null; let sw = 0, sv = 0; d.forEach(([km, i]) => { const v = arr[i]; if (ok(v)) { const w = 1 / Math.max(1, km) ** 2; sw += w; sv += w * v; } }); return sw ? sv / sw : null; });
      pl[k] = { vj, j: vj.map(v => niveauDe(v, s)) }; });
    return { plantes: pl, km: d[0][0] };
  };
  // place vraiment libre sur la carte, mesurée sur les éléments posés dessus (titre et réponse, fiche à droite, outils, ruban, bandeau, tiroir) : [x0, y0, x1, y1] en px de la carte
  const libreDe = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; const q = s => [...el.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
    const top = q(':scope > [class$="-top"]'), cote = q(':scope > aside'), bas = q(':scope > [class$="-ou"], :scope > [class$="-sb"], :scope > [class$="-bas"]'), nx = el.parentNode && el.nextElementSibling, sui = nx && nx.getBoundingClientRect();
    const y0 = Math.max(0, ...top.map(b => b.bottom - r.top)) + 10, x1 = Math.min(r.width, ...cote.map(b => b.left - r.left)) - 14, y1 = Math.min(r.height, ...bas.map(b => b.top - r.top), sui && sui.top < r.bottom ? sui.top - r.top : r.height) - 10;
    return [10, Math.round(y0), Math.round(x1), Math.round(y1)]; };
  const REP = 'emb-pollens-reperes2';   // villes repères affichées sur la carte : masquées par défaut (règle des pages de suivi), choix mémorisé ; nouvelle clé : l'ancienne gardait « affichées »
  const repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };
  const repEcrit = v => { try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };

  const CSS = `.pl-cl{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#5B6680;margin-bottom:6px}.pl-cl span{display:flex;align-items:center;gap:6px}.pl-cl i{display:block;width:18px;height:9px;border-radius:3px}.pl-cl .pl-pic{width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #5B6680}
.pl-cal{width:100%;overflow:hidden}.pl-cal svg{display:block}.pl-moreb{margin-top:10px;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:7px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.po-mu{color:#5B6680;font-weight:400}.po-nd{color:#8A93A6;font-weight:600;padding:0 6px}
.po-jt{display:grid;gap:6px 6px;align-items:center;font-size:13.5px}.po-jt em{font-style:normal;font-size:12px;color:#5B6680;white-space:nowrap}.po-jt b{font-weight:600;color:#13224A;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.po-jt .st-niv{font-size:12px;padding:2px 7px;white-space:nowrap}
.po3-mk.po3-ma i{width:16px;height:16px;border:3px solid #FFD45A;box-shadow:0 0 0 2px rgba(14,26,51,.75)}.po3-mk.po3-ma>span{background:#FFD45A;color:#13224A}
.po3-dj{margin-left:8px}.po3-dj .po3-sw button{height:36px}
.po3-un.po3-unl{white-space:normal}
.po3-sep{flex:none;width:1px;align-self:stretch;margin:4px 2px;background:rgba(255,255,255,.35)}
.po3-sbl i{height:9px !important;width:18px !important;border-radius:2px}.po3-lgc{display:flex;flex-wrap:wrap;gap:4px 10px;margin-bottom:6px}.po3-lgc span{display:inline-flex;align-items:center;gap:5px;color:#13224A}.po3-lgc i{display:block;width:16px;height:9px;border-radius:2px}
.po3-ob[aria-pressed=true],.po3-rep[aria-checked=true]{background:#fff;color:#13224A}
@media (max-width:899px){.po-tw .st-tab{min-width:640px}.po-tw .st-tab th,.po-tw .st-tab td{padding-right:8px}}
.po3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0D1B2E;color:#fff}.po3-map{position:relative;overflow:hidden;background:#DCE6EE}
.po3-map>img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}.po3-map>svg{position:absolute;left:0;top:0;display:block}
.po3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.po3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.po3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.po3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.po3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.po3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.po3-pl i{display:block;width:9px;height:9px;border-radius:50%;flex:none}
.po3-sw{display:flex;gap:8px;flex-wrap:wrap}.po3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.po3-sw button i{display:block;width:10px;height:10px;border-radius:50%}.po3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.po3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.po3-sw button[aria-pressed=true] em{color:#5B6680}
.po3-d .po3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.po3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.po3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.po3-sb b{color:#fff;font-weight:600}.po3-sb .po3-sbl{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px 12px;color:#AEB9CB}.po3-sbl span{display:inline-flex;align-items:center;gap:5px}.po3-sbl i{display:block;width:16px;height:3px;border-radius:2px}
.po3-lay{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));bottom:52px;display:flex;gap:6px;flex-wrap:wrap}.po3-lay button{height:32px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(10,20,40,.78);color:#fff;font:600 13px Geist,system-ui,sans-serif;cursor:pointer}.po3-lay button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.po3-m .po3-top{position:absolute;z-index:2;left:14px;right:14px;top:14px;display:flex;flex-direction:column;gap:9px;align-items:flex-start}.po3-m .po3-ti h1{font-size:28px}.po3-m .po3-ti p{font-size:12.5px;margin-top:3px}.po3-m .po3-vd{gap:7px}.po3-m .po3-vd b{font-size:17px;width:100%}.po3-m .po3-gr{height:250px}
.po3-m .po3-lay{left:14px;bottom:auto}
.po3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.po3-bas::-webkit-scrollbar{display:none}.po3-m .po3-sw{flex-wrap:nowrap}.po3-m .po3-sw button{flex:none;height:42px;font-size:14.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.po3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.po3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.po3-mk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;pointer-events:none}.po3-mk i{display:block;width:12px;height:12px;border-radius:50%;border:2px solid #fff}.po3-mk span{position:absolute;left:15px;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:7px;padding:2px 7px;font:600 12px Geist,system-ui,sans-serif}.po3-mk em{font-style:normal;font-weight:400;color:#C8D2E2}
/* la fiche */
.po3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.po3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.po3-nm h2{margin:0;font:700 26px/1.12 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.po3-nm span{display:block;font-size:13px;color:#5B6680;margin-top:3px}
.po3-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.po3-dl div{min-width:0}.po3-dl dt{font-size:12px;color:#5B6680}.po3-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.po3-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}.po3-dl .po3-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.po3-vg{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4}.po3-vg b{display:flex;align-items:center;gap:7px;font-size:14.5px}.po3-vg b i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor;flex:none}.po3-vg span{display:block;color:#13224A;margin-top:2px}
.po3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.po3-src a{color:#13224A}.po3-vx{color:#8A4B00;font-weight:600}
.po3-ls{margin:0;padding:0;list-style:none;font-size:13.5px}.po3-ls li{border-top:1px solid #E6E2DA}.po3-ls button{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;border:0;background:none;padding:8px 2px;font:inherit;color:#13224A;cursor:pointer;text-align:left}.po3-ls button[aria-pressed=true]{font-weight:700}.po3-ls button:hover{background:#F6F3EE}.po3-ls em{font-style:normal;color:#5B6680;font-size:12px;display:block;font-weight:400}.po3-ls b{white-space:nowrap;font-variant-numeric:tabular-nums}
.po3-trl{margin:0;padding:0;list-style:none;font-size:13.5px}.po3-trl li{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #E6E2DA;padding:7px 0}.po3-trl i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px}
.po3-ev{border-top:1px solid #E6E2DA;padding-top:10px}.po3-evh{display:flex;justify-content:space-between;align-items:center;gap:8px}.po3-ev svg{display:block}
.po3-vide{background:#F6F3EE;border-radius:12px;padding:12px 14px;font-size:13.5px;line-height:1.45}.po3-vide b{display:block;font-size:15px;margin-bottom:3px}


@media (max-width:899px){.po3-fi{padding:12px 14px 16px}.po3-nm h2{font-size:23px}}
/* carte qu'on déplace et qu'on zoome (Geste, même code que Cyclones) */
.po3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.po3-ge:active{cursor:grabbing}.po3-ge img{position:absolute;max-width:none;-webkit-user-drag:none}.po3-bul{position:absolute;z-index:4;pointer-events:none;background:rgba(19,34,74,.9);color:#fff;border-radius:8px;padding:6px 10px;font-size:13px;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.25);display:flex;align-items:center;gap:6px}.po3-bul i{width:10px;height:10px;border-radius:50%;flex:none}.po3-bul span{color:#C9D3E6}.po3-bul[hidden]{display:none}.po3-ge svg{position:absolute;left:0;top:0;display:block}
.po3-top{pointer-events:none}.po3-top>*{pointer-events:auto}
.po3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.po3-ob,.po3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.po3-ob{width:36px;padding:0}.po3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.po3-ob:hover,.po3-ens:hover{background:rgba(25,40,70,.92)}
.po3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.po3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.po3-d .po3-lay{position:static;display:flex;gap:6px;flex-wrap:wrap}
/* téléphone : titre et réponse compacts posés sur la carte, ruban plus bas, légende sous la fiche */
.po3-m .po3-top{left:14px;right:14px;top:10px;gap:3px}.po3-m .po3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.po3-m .po3-ti h1{font-size:22px;line-height:1.15}.po3-m .po3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.po3-m .po3-gr{height:120px}
.po3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.po3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px}
.po3-m .po3-sw button{height:36px;padding:0 12px;font-size:13.5px}.po3-m .po3-sw em{font-size:12px}
.po3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.4}`;
  const css = () => { if (!document.getElementById('css-pollens')) { const s = document.createElement('style'); s.id = 'css-pollens'; s.textContent = CSS; document.head.appendChild(s); } };

  // jour de l'année (0 = 1er janvier) pour une date « MM-JJ »
  const jda = (an, md) => { const [m, d] = String(md).split('-').map(Number); return (Date.UTC(an, m - 1, d) - Date.UTC(an, 0, 1)) / 864e5; };

  function Calendrier({ ps, date, mob }) {
    const [r, W0] = useW(), W = Math.max(300, W0 || 0), an = +date.slice(0, 4), nj = (an % 4 === 0 && an % 100) || an % 400 === 0 ? 366 : 365;
    const pl = mob ? 88 : W < 900 ? 150 : 210, pr = mob ? 6 : 10, pt = mob ? 26 : 22, rh = mob ? 30 : 29, pb = mob ? 30 : 26, H = pt + ps.length * rh + pb;
    const X = d => pl + (W - pl - pr) * d / nj, xt = X(jda(an, date.slice(5)));
    const [hv, ev] = xk.useLect(nj, X(0), X(nj - 1));
    const dans = (p, d) => { const d0 = jda(an, p.debut), d1 = jda(an, p.fin); return isFinite(d0) && isFinite(d1) && (d1 >= d0 ? d >= d0 && d <= d1 : d >= d0 || d <= d1); };
    const bulle = hv == null ? null : (() => { const dt = new Date(Date.UTC(an, 0, 1) + hv * 864e5), m = dt.getUTCMonth() + 1, en = ps.filter(p => dans(p, hv));
      return html`<${xk.Bulle} x=${X(hv)} W=${W} y0=${pt - 2} y1=${H - pb + 4} top=${pt + 2} lignes=${[[`${dt.getUTCDate() === 1 ? '1er' : dt.getUTCDate()} ${MOIS[m - 1]}`, { b: 1, t: 14 }],
        en.length ? [`${en.length} plante${en.length > 1 ? 's' : ''} en saison`, { c: '#5B6680', t: 12 }] : ['Aucune plante en saison', { c: '#5B6680', t: 12 }],
        ...en.map(p => [`${p.nom}${ok(p.pic) && +String(p.pic).split('-')[0] === m ? ' · pic' : ''}`, { b: 1, c: ALL[p.allerg] === ALL.moyen ? '#B5841A' : ALL[p.allerg] === ALL.faible ? '#5E8C3A' : ALL[p.allerg] || '#13224A', t: 13 }])]}/>`; })();
    return html`<div class=${'pl-cal xk-g' + (mob ? ' xk-bl' : '')} ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Calendrier des saisons de pollens, plante par plante" ...${ev}>
      ${MOIS.map((m, k) => { const x0 = X(jda(an, `${k + 1}-01`)), x1 = k < 11 ? X(jda(an, `${k + 2}-01`)) : W - pr; return html`${k % 2 === 0 && html`<rect x=${x0} y=${pt} width=${x1 - x0} height=${H - pt - pb} fill="#F7F5F1"/>`}<text x=${(x0 + x1) / 2} y=${pt - 9} text-anchor="middle" font-size=${mob ? 12 : 11} fill="#5B6680">${mob ? m[0].toUpperCase() : m}</text>`; })}
      ${ps.map((p, i) => { const y = pt + i * rh, d0 = jda(an, p.debut), d1 = jda(an, p.fin), pm = ok(p.pic) ? jda(an, `${p.pic}-15`) : null, c = ALL[p.allerg] || '#C9C2B4';
        return html`<text x=${mob ? 4 : 6} y=${y + rh / 2 + 4.5} font-size=${mob ? 13 : 13} font-weight="600" fill="#13224A">${p.nom}</text>${!mob && html`<text x=${W < 900 ? 78 : 92} y=${y + rh / 2 + 4} font-size="11.5" fill="#5B6680">${OU(p.ou)}</text>`}
          ${isFinite(d0) && isFinite(d1) && (d1 >= d0 ? html`<rect x=${X(d0)} y=${y + rh * .22} width=${Math.max(2, X(d1) - X(d0))} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"><title>${p.nom} : ${ALLT[p.allerg] || ''}</title></rect>`
            : html`<rect x=${X(d0)} y=${y + rh * .22} width=${X(nj) - X(d0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/><rect x=${X(0)} y=${y + rh * .22} width=${X(d1) - X(0)} height=${rh * .56} rx="4" fill=${c} fill-opacity=".85"/>`)}
          ${pm != null && ((d1 >= d0 && pm >= d0 && pm <= d1) || (d1 < d0 && (pm >= d0 || pm <= d1))) && html`<circle cx=${X(pm)} cy=${y + rh / 2} r=${mob ? 3.6 : 3.2} fill="#fff"/>`}`; })}
      <line x1=${xt} x2=${xt} y1=${pt - 2} y2=${H - pb + 14} stroke="#13224A" stroke-width="1.6"/><text x=${xt - 5 < 120 ? xt + 5 : xt - 5} y=${H - 7} text-anchor=${xt - 5 < 120 ? 'start' : 'end'} font-size=${mob ? 12.5 : 11.5} font-weight="700" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">aujourd’hui</text>${bulle}</svg>`}</div>`;
  }

  // ---------- déplacement et zoom de la carte du haut : même code et mêmes gestes que la page Cyclones (Geste) ----------
  // vue v = { s : zoom, x, y : décalage en px } : un point p de la carte de base est dessiné en p × s + (x, y) ; borne(v) garde la carte dans le cadre
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  const PINCE = 'emb-cy-pince';   // déjà zoomé une fois : l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra, apres }) {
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
    const bt = (lab, d, f) => html`<button type="button" class="po3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="po3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="po3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="po3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="po3-ai">Pincez pour zoomer</span>`}${apres}</div>
      ${aide && html`<div class="po3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // >>> kit fond vectoriel (copie identique dans pollens et sable) : terres et frontières Natural Earth 1:50 m (img/seismes-fond.json, déjà utilisé par Séismes,
  // Vagues, Ciel, Aurores), dessinées par le navigateur à la densité de l'écran : côtes et frontières nettes à tous les zooms (plus de fond déjà colorié qui floute)
  const FV = window.EMB_FV || (window.EMB_FV = (() => {
    let P = null; const CH = new Map();
    const dec = (a, u) => { const o = new Float32Array(a.length); let x = 0, y = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = x * u; o[i + 1] = y * u; } return o; };
    const charge = () => P || (P = fetch('img/seismes-fond.json').then(r => { if (!r.ok) throw new Error('fond ' + r.status); return r.json(); })
      .then(F => { const u = F.unite || .01; return { T: (F.terre || []).map(a => dec(a, u)), B: (F.frontieres || []).map(a => dec(a, u)) }; }).catch(e => { P = null; throw e; }));
    // contour déroulé au passage de 180° (Russie, Fidji…) puis ramené au plus près de la longitude cen ; null s'il ne touche pas la boîte bb (marge 3°)
    const deroule = (o, cen, bb) => { const n = o.length >> 1, xs = new Float32Array(n); let ac = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < n; i++) { let lo = o[2 * i]; if (i) { const dl = lo - o[2 * i - 2]; if (dl > 180) ac -= 360; else if (dl < -180) ac += 360; } lo += ac; xs[i] = lo; if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; const la = o[2 * i + 1]; if (la < y0) y0 = la; if (la > y1) y1 = la; }
      const k = Math.round((cen - (x0 + x1) / 2) / 360) * 360; if (x1 + k < bb[0] - 3 || x0 + k > bb[2] + 3 || y1 < bb[1] - 3 || y0 > bb[3] + 3) return null; for (let i = 0; i < n; i++) xs[i] += k; return xs; };
    // chemins dans le repère de base de la carte : proj(lo, la) → [x, y] (px de la carte au zoom 1) ; t : terres (fermées), f : frontières (ouvertes)
    const chemins = (D, cle, proj, bb) => { let c = CH.get(cle); if (c) return c; const t = new Path2D(), f = new Path2D(), cen = (bb[0] + bb[2]) / 2;
      const trace = (L, p, ferme) => { for (const o of L) { const xs = deroule(o, cen, bb); if (!xs) continue; for (let i = 0; i < xs.length; i++) { const q = proj(xs[i], o[2 * i + 1]); i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]); } if (ferme) p.closePath(); } };
      trace(D.T, t, true); trace(D.B, f, false); c = { t, f }; if (CH.size > 12) CH.clear(); CH.set(cle, c); return c; };
    // peint mer, terres, côtes et frontières sur le canevas cv (taille css W × H) ; vue : un point p de la carte de base est en p × s + (x, y) ; st : couleurs (mer ou terre nulles : traits seuls, sur un canevas vidé, ou par-dessus ce qu'il contient déjà si garde)
    const peint = (cv, W, H, C, V, st) => { const r = Math.min(3, window.devicePixelRatio || 1), w = Math.max(1, Math.round(W * r)), h = Math.max(1, Math.round(H * r));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); if (st.mer) { g.fillStyle = st.mer; g.fillRect(0, 0, W, H); } else if (!st.garde) g.clearRect(0, 0, W, H);
      if (!C) return g; g.setTransform(r * V.s, 0, 0, r * V.s, r * V.x, r * V.y); g.lineJoin = 'round';
      if (st.terre) { g.fillStyle = st.terre; g.fill(C.t, 'evenodd'); }
      if (st.front) { g.lineWidth = (st.wf || 1) / V.s; g.strokeStyle = st.front; g.stroke(C.f); }
      if (st.cote) { g.lineWidth = (st.wc || 1) / V.s; g.strokeStyle = st.cote; g.stroke(C.t); }
      g.setTransform(r, 0, 0, r, 0, 0); return g; };
    return { charge, chemins, peint };
  })());
  // <<< kit fond vectoriel
  // niveaux de la carte (v_*.webp, outils/pollens.py, valeurs) : 0–250 = niveau continu × 62,5, 255 = sans donnée ; décodés une fois puis coloriés ICI
  // comme le calcul (couleur_niv) : couleurs des 5 niveaux interpolées, opacité nulle sous 0,35 puis jusqu'à 0,88 ; sans donnée (Afrique, terres loin de tout point) : gris
  const NIVC = new Map();
  const chargeNiv = (src, cols) => { let p = NIVC.get(src); if (p) return p;
    p = new Promise((res, rej) => { const im = new Image(); im.decoding = 'async';
      im.onload = () => { try { const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, w, h), D = d.data, a = new Uint8Array(w * h), P = cols.map(x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)));
        for (let i = 0; i < w * h; i++) { const o = i * 4, q = D[o]; a[i] = q;
          if (q === 255) { D[o] = 0xE2; D[o + 1] = 0xE0; D[o + 2] = 0xDC; D[o + 3] = 255; continue; }
          const f = q / 62.5, k = Math.min(3, Math.floor(f)), t = f - k; for (let m = 0; m < 3; m++) D[o + m] = Math.round(P[k][m] * (1 - t) + P[k + 1][m] * t); D[o + 3] = Math.round(255 * .88 * Math.max(0, Math.min(1, f - .35))); }
        g.putImageData(d, 0, 0); res({ w, h, a, cv: c }); } catch (e) { rej(e); } };
      im.onerror = () => rej(new Error('niveaux ' + src)); im.src = src; });
    p.catch(() => NIVC.delete(src)); NIVC.set(src, p); if (NIVC.size > 24) NIVC.delete(NIVC.keys().next().value); return p; };
  // carte nette : mer et terres vectorielles, niveaux coloriés posés sur les terres seulement, frontières et côtes par-dessus, redessinés à chaque vue (net à tous les zooms) ;
  // valeur au survol (souris) ou au toucher : niveau au point ; repli sur l'image toute coloriée (fsrc) si les niveaux ou le fond ne se chargent pas
  const ST_PO = { mer: '#DCE6EE', terre: '#F5F0E6' }, ST_PT = { front: 'rgba(40,50,70,.62)', cote: 'rgba(40,50,70,.5)', wf: 1, wc: 1, garde: true };
  function CarteNiv({ src, fsrc, cols, NV, lab, vv, wi, hi, C, alt }) {
    const c = E.useRef(null), bul = E.useRef(null), Q = E.useRef(null), [FD, setFD] = useState(null), [N, setN] = useState(null), [ko, setKo] = useState(false);
    useEffect(() => { let vif = true; FV.charge().then(d => vif && setFD(d)).catch(e => { console.warn(e); vif && setKo(true); }); return () => { vif = false; }; }, []);
    useEffect(() => { let vif = true; chargeNiv(src, cols).then(n => vif && setN(n)).catch(e => { console.warn(e); vif && setKo(true); }); return () => { vif = false; }; }, [src]);
    window.htmPreact.useLayoutEffect(() => { const cv = c.current; if (!cv || !cv.parentNode || ko) return; const W = cv.parentNode.clientWidth, H = cv.parentNode.clientHeight, r = Math.min(3, window.devicePixelRatio || 1);
      const myf = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), Y0 = myf(C.lat_haut), Y1 = myf(C.lat_bas);
      const P = FD && FV.chemins(FD, `po|${wi}|${hi}|${C.lon0},${C.lon1},${C.lat_bas},${C.lat_haut}`, (lo, la) => [(lo - C.lon0) / (C.lon1 - C.lon0) * wi, (Y0 - myf(la)) / (Y0 - Y1) * hi], [C.lon0, C.lat_bas, C.lon1, C.lat_haut]);
      const g = FV.peint(cv, W, H, P, vv, ST_PO); Q.current = P ? { P, g, r } : null; if (!P) return;
      if (N) { g.setTransform(r * vv.s, 0, 0, r * vv.s, r * vv.x, r * vv.y); g.save(); g.clip(P.t, 'evenodd'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(N.cv, 0, 0, wi, hi); g.restore(); }
      FV.peint(cv, W, H, P, vv, ST_PT); });
    // niveau au point (x, y) du cadre : interpolation bilinéaire des niveaux ; null en mer, -1 sans donnée
    const auPt = (x, y) => { const q = Q.current; if (!q || !N) return null; const { P, g, r } = q;
      g.setTransform(r * vv.s, 0, 0, r * vv.s, r * vv.x, r * vv.y); const terre = g.isPointInPath(P.t, x * r, y * r, 'evenodd'); g.setTransform(r, 0, 0, r, 0, 0); if (!terre) return null;
      const fx = ((x - vv.x) / vv.s / wi) * N.w - .5, fy = ((y - vv.y) / vv.s / hi) * N.h - .5; if (fx < -.5 || fy < -.5 || fx > N.w - .5 || fy > N.h - .5) return null;
      const x0 = Math.max(0, Math.min(N.w - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(N.h - 2, Math.floor(fy))), a = Math.max(0, Math.min(1, fx - x0)), b = Math.max(0, Math.min(1, fy - y0));
      const v = [N.a[y0 * N.w + x0], N.a[y0 * N.w + x0 + 1], N.a[(y0 + 1) * N.w + x0], N.a[(y0 + 1) * N.w + x0 + 1]], w4 = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b];
      let s = 0, sw = 0; v.forEach((q2, i) => { if (q2 !== 255) { s += q2 * w4[i]; sw += w4[i]; } }); return sw < .5 ? -1 : s / sw / 62.5; };
    const survol = e => { const B = bul.current; if (!B) return; const R = e.currentTarget.getBoundingClientRect(), x = e.clientX - R.left, y = e.clientY - R.top, f = auPt(x, y);
      if (f == null) { B.hidden = true; return; }
      const n = Math.max(0, Math.min(4, Math.floor(f + 1e-6))), nv = NV[n] || {};
      B.innerHTML = f < 0 ? 'Pas de prévision ici' : `<i style="background:${nv.c}"></i>Risque ${nv.nom}<span>· ${lab}</span>`;
      B.hidden = false; const bw = B.offsetWidth, bh = B.offsetHeight; B.style.left = Math.max(4, Math.min(R.width - bw - 4, x + 14)) + 'px'; B.style.top = Math.max(4, y - bh - 12) + 'px';
      clearTimeout(B._t); if (e.pointerType !== 'mouse') B._t = setTimeout(() => { B.hidden = true; }, 2600); };
    if (ko) return html`<img src=${fsrc} alt=${alt} draggable="false" style=${`left:${vv.x.toFixed(1)}px;top:${vv.y.toFixed(1)}px;width:${(wi * vv.s).toFixed(1)}px;height:${(hi * vv.s).toFixed(1)}px`}/>`;
    return html`<div style="position:absolute;inset:0" onPointerMove=${e => { if (e.pointerType === 'mouse') survol(e); }} onPointerLeave=${() => { if (bul.current) bul.current.hidden = true; }} onClick=${survol}>
      <canvas ref=${c} role="img" aria-label=${alt} style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas><div class="po3-bul" ref=${bul} hidden></div></div>`; }

  return function Pollens() {
    const pnF = E.usePnx('pollens', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [pk, setPk] = useState('toutes'), [di, setDi] = useState(0), [G, setG] = useState(undefined);
    const [lib, setLib] = useState(null), refMap = E.useRef(null);
    useEffect(() => { const L = libreDe(refMap.current); if (L && L[3] - L[1] > 80 && (!lib || L.some((x, i) => Math.abs(x - lib[i]) > 6))) setLib(L); });
    const [rep, setRep0] = useState(repLu), setRep = v => { setRep0(v); repEcrit(v); }, [q, setQ] = useState(''), [tout, setTout] = useState(false);
    const [V] = useState(() => { try { const v = E.ville ? E.ville() : null; return v && v.la != null ? { ...v, n: v.nom || v.n } : null; } catch (e) { return null; } });
    useEffect(() => { css(); const t0 = document.title; document.title = 'Pollens · Embellie'; document.body.classList.add('ocean'); E.charge('pollens').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    // grille des niveaux autour de la ville choisie (seulement s'il y a une ville)
    useEffect(() => { if (!J || !V) return; if (!J.grille) { setG(false); return; } const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '';
      fetch(E.img('pollens', J.grille.fichier || 'grille.json') + v, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('grille ' + r.status); return r.json(); }).then(setG).catch(e => { console.warn(e); setG(false); }); }, [J]);
    if (err) return html`<main class="stp"><div class="st-in"><div class="po3-vide" style="margin-top:20px"><b>Pollens : données indisponibles</b>Les prévisions de pollens ne se chargent pas pour l’instant (source ou réseau en panne). Reviens dans un moment.</div></div></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des pollens…</p></main>`;
    const now = Date.now(), auj = isoParis(now), PL = J.plantes || {}, ks = ORDRE_P.filter(k => PL[k]).concat(Object.keys(PL).filter(k => !ORDRE_P.includes(k)));
    const NV = J.niveaux || [], niv = n => NV[n] || NV.find(x => x.n === n) || { nom: '—', c: '#E9E4D8' }, CAL = J.calendrier || {}, Z = J.zone || {};
    const VI = (J.villes || []).filter(v => v && v.plantes), VF = VI.filter(v => v.fr !== false);
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('pollens', f) + v;
    // les jours : ceux du calcul à partir d'aujourd'hui (un calcul d'hier sert encore pour aujourd'hui et la suite) ; noms recalculés par rapport à aujourd'hui
    const J0 = (J.jours || ((PL[ks[0]] || {}).cartes || []).map(c => ({ jour: c.jour, prevu: true }))), dec = Math.max(0, J0.findIndex(x => x.jour === auj));
    const perime = !J0.some(x => x.jour === auj);   // le calcul ne couvre pas aujourd'hui : rien à montrer pour aujourd'hui
    const JOURS = perime ? [] : J0.slice(dec), nomJ = iso => { const k = Math.round((Date.parse(iso) - Date.parse(auj)) / 864e5); return k === 0 ? 'aujourd’hui' : k === 1 ? 'demain' : JOURSL[jourD(iso).getUTCDay()]; };
    const retard = !perime && J.maj && now - Date.parse(J.maj) > 14 * 36e5;
    const dispo = !perime && J.dispo !== false && JOURS[0] && JOURS[0].prevu !== false;
    const jv = (vl, k, i) => { const p = (vl.plantes || {})[k] || {}, x = (p.j || [])[dec + i]; return ok(x) ? x : null; };   // niveau d'une ville, plante k, jour i (0 = aujourd'hui)
    const jmax = (vl, i) => { const xs = ks.map(k => jv(vl, k, i)).filter(ok); return xs.length ? Math.max(...xs) : null; };
    const dd = Math.min(di, Math.max(0, JOURS.length - 1)), jourSel = JOURS[dd];
    const P = pk !== 'toutes' && PL[pk] ? PL[pk] : null, src0 = P || J.toutes || {}, carteJ = jourSel && (src0.cartes || []).find(c => c && c.jour === jourSel.jour);
    const pill = n => ok(n) ? html`<span class="st-niv" style=${`background:${niv(n).c};color:${n >= 3 ? '#fff' : '#13224A'}`}>${niv(n).nom}</span>` : html`<span class="po-nd" title="pas encore prévu par le modèle">—</span>`;
    const pjs = paris(Date.parse(auj + 'T12:00:00Z')), mois = +auj.slice(5, 7) - 1;
    // ---------- calendrier : ce qui est en saison mais n'est pas prévu par le modèle (cyprès, noisetier…), ce qui arrive ----------
    const cps = (CAL.plantes || []).filter(p => p && p.nom && p.debut && p.fin), jdaN = jda(+auj.slice(0, 4), auj.slice(5));
    const enSaisonCal = p => { const a = +auj.slice(0, 4), d0 = jda(a, p.debut), d1 = jda(a, p.fin); return d1 >= d0 ? jdaN >= d0 && jdaN <= d1 : jdaN >= d0 || jdaN <= d1; };
    const horsModele = cps.filter(p => !p.mesure && enSaisonCal(p)), enS = cps.filter(enSaisonCal), bientot = (CAL.arrivent || []).filter(a => a && a.nom);
    const nomsL = L => L.length <= 1 ? (L[0] || '') : L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1];

    // ---------- la ville choisie : niveaux au point, d'après la grille (ou, sans grille, la ville suivie la plus proche) ----------
    const bb = Z.bbox || [-11, 35, 32, 62], dansCadre = V && V.lo >= bb[0] && V.lo <= bb[2] && V.la >= bb[1] && V.la <= bb[3];
    const proche = V ? VI.map(x => [dkm(V.la, V.lo, x.la, x.lo), x]).sort((a, b) => a[0] - b[0])[0] : null;
    let F = null;   // { etat: 'charge' | 'hors' | 'panne' | 'ok', pl: {k: {j}}, km, via }
    if (V) {
      if (!dansCadre) F = { etat: 'hors' };
      else if (G === undefined && J.grille) F = { etat: 'charge' };
      else if (G) { const r = auPoint(G, PL, V.la, V.lo); if (r) { const g0 = Math.max(0, (G.jours || []).indexOf(auj)); F = { etat: 'ok', km: r.km, pl: Object.fromEntries(ks.map(k => [k, { j: (r.plantes[k] || { j: [] }).j.slice(g0) }])) }; } else F = { etat: 'hors' }; }
      else if (proche && proche[0] <= 40) F = { etat: 'ok', via: proche[1], km: proche[0], pl: Object.fromEntries(ks.map(k => [k, { j: JOURS.map((_, i) => jv(proche[1], k, i)) }])) };
      else F = { etat: 'panne' };
      if (F.etat === 'ok' && !dispo) F = { etat: 'panne' };
    }
    const fj = (k, i) => F && F.pl && F.pl[k] ? F.pl[k].j[i] ?? null : null, fmax = i => { const xs = ks.map(k => fj(k, i)).filter(ok); return xs.length ? Math.max(...xs) : null; };
    const plDe = (i, n) => ks.filter(k => fj(k, i) === n).map(k => PL[k].nom.toLowerCase());
    // ---------- la réponse en une ligne ----------
    let rep1, pil;
    const f0 = F && F.etat === 'ok' ? fmax(0) : null, f1 = F && F.etat === 'ok' ? fmax(1) : null;
    const suiteCalme = () => horsModele.length ? `${nomsL(horsModele.map(p => p.nom.toLowerCase()))} possible${horsModele.length > 1 ? 's' : ''} (non prévu${horsModele.length > 1 ? 's' : ''} par le modèle)`
      : !enS.length ? `aucun pollen actif en ${MOISL[mois]}` : 'aucun des 6 pollens prévus dans l’air';
    if (perime) { rep1 = V ? `${V.n} : prévision des pollens indisponible` : 'Pollens : prévision indisponible'; pil = { c: '#F6A54C', t: J.maj ? `Dernier calcul du ${dateC(isoParis(Date.parse(J.maj)))} : mise à jour en retard` : 'Mise à jour en retard' }; }
    else if (!dispo) { rep1 = V ? `${V.n} : prévision des pollens indisponible aujourd’hui` : 'Pollens : prévision du jour indisponible'; pil = { c: '#9AA3B5', t: 'Le modèle européen n’a pas fourni la prévision du jour' }; }
    else if (V && F.etat === 'hors') { rep1 = `${V.n} : pas de prévision de pollens (hors Europe)`; pil = { c: '#9AA3B5', t: 'Prévision disponible pour l’Europe seulement' }; }
    else if (V && F.etat === 'panne') { rep1 = `${V.n} : niveaux indisponibles pour l’instant`; pil = { c: '#9AA3B5', t: 'Grille des niveaux non chargée' }; }
    else if (V && F.etat === 'charge') { rep1 = `${V.n} : chargement…`; pil = null; }
    else if (V) {
      const dem = ok(f1) && f1 !== f0 ? ` · ${niv(f1).nom} demain` : '';
      rep1 = ok(f0) ? (f0 === 0 ? `${V.n} : risque nul aujourd’hui · ${suiteCalme()}` : `${V.n} : risque ${niv(f0).nom} aujourd’hui (${nomsL(plDe(0, f0))})${dem}`) : `${V.n} : prévision indisponible aujourd’hui`;
      pil = ok(f0) ? { c: niv(f0).c, t: f0 === 0 && !ok(f1) ? 'Saison au repos' : `${M1(niv(f0).nom)} aujourd’hui${ok(f1) ? `, ${niv(f1).nom} demain` : ''}` } : null;
    } else { const n0 = VF.length ? Math.max(0, ...VF.map(x => jmax(x, 0)).filter(ok)) : null; rep1 = (J.une || {}).titre || 'Pollens en Europe'; pil = ok(n0) ? { c: niv(n0).c, t: n0 ? `Jusqu’à « ${niv(n0).nom} » dans les villes suivies` : 'Niveau nul dans toutes les villes suivies' } : null; }
    if (retard && !perime) pil = { c: '#F6A54C', t: `Mise à jour en retard : calcul du ${dateC(isoParis(Date.parse(J.maj)))} à ${paris(Date.parse(J.maj)).h}${NB}h` };

    // ---------- le haut de page : carte de l'Europe plein cadre qu'on déplace et qu'on zoome, titre posé dessus, fiche à droite (tiroir sur mobile) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0;
    const TIROIR = mob ? 22 : 0, RUB = 36, pan = pnF ? 24 : 440, gx = Math.max(24, (Wv - 1240) / 2);
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(580, innerHeight - hh)));
    const alerte = perime || retard || !dispo;   // alerte sur les données : sur téléphone, la réponse passe sur deux lignes
    const hautT = mob ? (alerte ? 86 : 66) : 226;   // place prise en haut par le titre, la réponse et les boutons
    const mg = mob ? [hautT + 6, 8, TIROIR + RUB + 66, 8] : [hautT + 6, pan + 24, 58, gx];
    const libres = mob ? [[0, hautT + 2, Wv, Hm - TIROIR - RUB - 66], [0, Hm - TIROIR - RUB - 66, Wv - 200, Hm - TIROIR - RUB - 16]]
      : [[0, hautT + 2, Wv - pan - 16, Hm - 112], [gx + 300 + 120 * Math.max(1, (J.jours || []).length), Hm - 112, Wv - pan - 16, Hm - 46]];
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:${gx}px;bottom:62px`;
    // la carte couvre toute la largeur (ordinateur) ou toute la hauteur (téléphone) ; sur ordinateur on peut la réduire jusqu'à voir l'Europe dans la place libre
    const ratio = J.cadre && J.cadre.taille ? J.cadre.taille[1] / J.cadre.taille[0] : .98, Wvis = mob ? Wv : Wv - pan - 16;
    const hi = mob ? Hm : Math.max(Hm, Math.round(Wv * ratio)), wi = Math.round(hi / ratio), sMin = mob ? 1 : Math.min(1, Math.max(Hm / hi, Wvis / wi));
    const C = J.cadre || { lon0: -11, lon1: 32, lat_haut: 62, lat_bas: 35 }, myf = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360));
    const fx = lo => (lo - C.lon0) / (C.lon1 - C.lon0), fy = la => (myf(C.lat_haut) - myf(la)) / (myf(C.lat_haut) - myf(C.lat_bas));
    const focus = V && F && F.etat !== 'hors' ? [fx(V.lo), fy(V.la)] : [fx(4.5), fy(47.3)];
    const visX = mob ? Wv / 2 : (gx + Wv - pan - 16) / 2, visY = mob ? (hautT + Hm - TIROIR - RUB - 30) / 2 : (hautT + Hm - 58) / 2;
    // bornes : en vue de départ, la carte remplit le cadre ; une fois zoomé, on peut amener sous les yeux ce qui était sous le titre, le ruban ou la fiche
    // zoom net de l'ancienne image toute coloriée : jusqu'à 1,25 pixel d'écran par pixel de l'image du calcul (au-delà, l'image serait agrandie et floue)
    // cartes nettes (niveaux v_*.webp coloriés ici, fond vectoriel) : le champ est lisse et côtes et frontières restent nettes, on zoome jusqu'à ×10
    const sMax = carteJ && carteJ.v ? 10 : Math.max(1, Math.min(5, 1.25 * ((J.cadre && J.cadre.taille && J.cadre.taille[0]) || 1400) / wi));
    const bP = n => { const s = E.cl(n.s, Math.min(sMin, s0), sMax), W = wi * s, H = hi * s, k = E.cl((s - 1) * 2, 0, 1);
      const ax = mob ? Wv - W - mg[1] * k : Wv - W - (Wv - Wvis) * k, bx = mob ? mg[3] * k : 0, ay = Hm - H - mg[2] * k, by = mg[0] * k;
      return { s, x: E.cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: E.cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    // cadrage de départ : la ville choisie au centre de la place libre ; sinon toute l'Europe francophone (France, Belgique, Luxembourg, Suisse) dans la place libre, dézoomée s'il le faut
    const FRZ = [-5.2, 41.3, 10.6, 51.6], aVille = V && F && F.etat !== 'hors';
    const s0 = lib && !aVille ? Math.min(1, (lib[2] - lib[0]) / ((fx(FRZ[2]) - fx(FRZ[0])) * wi), (lib[3] - lib[1]) / ((fy(FRZ[1]) - fy(FRZ[3])) * hi)) : 1;
    const fc = aVille ? focus : [(fx(FRZ[0]) + fx(FRZ[2])) / 2, (fy(FRZ[1]) + fy(FRZ[3])) / 2], cX = lib ? (lib[0] + lib[2]) / 2 : visX, cY = lib ? (lib[1] + lib[3]) / 2 : visY;
    const v0 = { s: s0, x: Math.round(cX - fc[0] * wi * s0), y: Math.round(cY - fc[1] * hi * s0) };
    // les repères : villes suivies (couleur = niveau du jour affiché), et la ville choisie ; points et étiquettes seulement dans la place libre, sans chevauchement
    const nivV = vl => P ? jv(vl, pk, dd) : jmax(vl, dd);
    const nivMa = F && F.etat === 'ok' ? (P ? fj(pk, dd) : fmax(dd)) : null;
    const placeEti = (L, pris = [], seul) => { const lw = t => t.length * 6.9 + 18, H2 = 11, res = new Map(), dl = bx => libres.some(z => bx[0] >= z[0] && bx[2] <= z[2] && bx[1] >= z[1] && bx[3] <= z[3]);
      for (const l of L) { let o = null;
        for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t);
          for (const [c, bx] of [['d', [l.x + 12, l.y - H2, l.x + 12 + w, l.y + H2]], ['g', [l.x - 12 - w, l.y - H2, l.x - 12, l.y + H2]], ['b', [l.x - w / 2, l.y + 12, l.x + w / 2, l.y + 12 + 2 * H2]], ['h', [l.x - w / 2, l.y - 12 - 2 * H2, l.x + w / 2, l.y - 12]]]) {
            if (!dl(bx) || pris.some(q2 => bx[0] < q2[2] && bx[2] > q2[0] && bx[1] < q2[3] && bx[3] > q2[1]) || (!seul && L.some(m => m !== l && m.vis && m.x > bx[0] - 6 && m.x < bx[2] + 6 && m.y > bx[1] - 6 && m.y < bx[3] + 6))) continue;
            o = { c, court: t !== l.t }; pris.push(bx); break; }
          if (o) break; }
        res.set(l, o); }
      return res; };
    const posE = c => ({ d: 'left:15px;top:50%;transform:translateY(-50%)', g: 'left:auto;right:15px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:15px;transform:translateX(-50%)', h: 'left:50%;bottom:15px;transform:translateX(-50%)' })[c];
    const dansLibre = (x, y) => libres.some(z => x - 8 >= z[0] && x + 8 <= z[2] && y - 8 >= z[1] && y + 8 <= z[3]);
    const altC = carteJ ? `Carte de l’Europe du risque de pollens, ${P ? P.nom.toLowerCase() : 'toutes plantes'}, ${nomJ(jourSel.jour)}` : '';
    const rendu = vv => { const X = x => vv.x + x * wi * vv.s, Y = y => vv.y + y * hi * vv.s;
      let L = [];
      if (carteJ) {   // la ville choisie reste toujours affichée ; les autres villes suivies seulement si on active « Villes »
        if (V && F && F.etat !== 'hors') L.push({ ma: 1, x: X(fx(V.lo)), y: Y(fy(V.la)), n: nivMa, t: `${V.n}${ok(nivMa) ? ` · ${niv(nivMa).nom}` : ''}`, c: V.n });
        if (rep) { const ordre = VI.filter(x => ok(x.x) && ok(x.y) && !(V && x.nom === V.n)).sort((a, b) => (a.rang || 2) - (b.rang || 2) || (b.fr !== false) - (a.fr !== false));
        ordre.forEach(x => L.push({ x: X(x.x), y: Y(x.y), n: nivV(x), t: `${x.nom}${ok(nivV(x)) ? ` · ${niv(nivV(x)).nom}` : ''}`, c: x.nom })); }
        // points : dans la place libre, pas trop serrés (la ville choisie passe toujours)
        const vus = []; L = L.filter(l => { if (!dansLibre(l.x, l.y)) return false; if (!l.ma && vus.some(p => Math.hypot(p.x - l.x, p.y - l.y) < 15)) return false; vus.push(l); l.vis = 1; return true; });
      }
      let pl = new Map(), pris = [];
      const ma = L.find(l => l.ma);
      if (ma) { const p1 = placeEti([ma], pris, true), o = p1.get(ma); pl.set(ma, o);
        if (o) { const b = pris[0]; L = L.filter(l => l.ma || !(l.x > b[0] - 8 && l.x < b[2] + 8 && l.y > b[1] - 8 && l.y < b[3] + 8)); } }
      placeEti(L.filter(l => !l.ma), pris).forEach((o, l) => pl.set(l, o));
      return html`<div style="position:absolute;inset:0">${carteJ ? (carteJ.v ? html`<${CarteNiv} src=${url(carteJ.v)} fsrc=${url(carteJ.f)} cols=${[0, 1, 2, 3, 4].map(n => niv(n).c)} NV=${[0, 1, 2, 3, 4].map(niv)} lab=${P ? P.nom.toLowerCase() : 'toutes plantes'} vv=${vv} wi=${wi} hi=${hi} C=${C} alt=${altC}/>`
        : html`<img src=${url(carteJ.f)} alt=${altC} draggable="false" style=${`left:${vv.x.toFixed(1)}px;top:${vv.y.toFixed(1)}px;width:${(wi * vv.s).toFixed(1)}px;height:${(hi * vv.s).toFixed(1)}px`}/>`) : null}
        ${L.map(l => { const q2 = pl.get(l), c2 = ok(l.n) ? niv(l.n).c : 'transparent'; return html`<span class=${'po3-mk' + (l.ma ? ' po3-ma' : '')} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}><i style=${`background:${c2}`}></i>${q2 && html`<span style=${posE(q2.c)}>${q2.court ? l.c : l.t}</span>`}</span>`; })}</div>`; };
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'po3-ens', detail: 'les villes suivies et leur niveau' });
    const chJ = (j, i) => html`<button type="button" aria-pressed=${i === dd} onClick=${() => setDi(i)}>${M1(nomJ(j.jour))}${!mob && i > 1 && html`<em>${dateC(j.jour)}</em>`}</button>`;
    const chP = k => html`<button type="button" aria-pressed=${k === 'toutes' ? !P : pk === k} onClick=${() => setPk(k)}>${k === 'toutes' ? 'Toutes les plantes' : PL[k].nom}</button>`;
    const joursOk = JOURS.filter(j => j.prevu !== false);
    const swD = html`<div class="po3-sw" role="group" aria-label="Jour">${joursOk.map((j, i) => chJ(j, i))}</div>`, swP = html`<div class="po3-sw" role="group" aria-label="Plante">${['toutes', ...ks].map(chP)}</div>`;
    const ruban = html`<div class="po3-sw" role="group" aria-label="Jour et plante">${joursOk.map((j, i) => chJ(j, i))}<span class="po3-sep" aria-hidden="true"></span>${['toutes', ...ks].map(chP)}</div>`;
    const carte = html`<${Geste} key=${'p' + Hm + Wv + (V ? V.id : '') + (F ? F.etat : '') + (lib ? lib.join(',') : '')} v0=${v0} borne=${bP} mob=${mob} outils=${outils} extra=${btRep} apres=${mob ? null : html`<span class="po3-dj">${swD}</span>`} rendu=${rendu}/>
      ${!carteJ && html`<div class="po3-aw">${perime || !dispo ? 'Carte indisponible : la prévision du modèle européen n’est pas arrivée' : `Pas de carte pour ${jourSel ? nomJ(jourSel.jour) : 'ce jour'}`}</div>`}`;
    const titre = html`<div class="po3-ti"><h1>Pollens</h1><p>${mob ? `${pjs.j.slice(0, 3)}. ${pjs.d === 1 ? '1er' : pjs.d} ${MOIS[mois]}` : `Risque allergique en Europe, plante par plante · ${dateL(auj)}`}</p></div>`;
    // téléphone : la réponse tient en une ligne ; une alerte sur les données (retard, panne) garde toute sa place
    const verdict = mob ? html`<p class=${'po3-un' + (alerte ? ' po3-unl' : '')} title=${pil ? `${rep1} · ${pil.t}` : rep1}><i style=${`background:${pil ? pil.c : '#9AA3B5'}`}></i>${alerte && pil ? `${rep1} · ${pil.t}` : rep1}</p>`
      : html`<div class="po3-vd"><b>${rep1}</b>${pil && html`<span class="po3-pl"><i style=${`background:${pil.c}`}></i>${pil.t}</span>`}</div>`;

    // ---------- la fiche ----------
    const lignesJ = (fn, jrs) => html`<div class="po-jt" style=${`grid-template-columns:minmax(0,1.3fr) repeat(${jrs.length},minmax(0,1fr))`}><span></span>${jrs.map(j => html`<em>${(i => i === 0 ? 'Auj.' : i === 1 ? 'Demain' : M1(nomJ(j.jour)).slice(0, 3) + '.')(jrs.indexOf(j))}</em>`)}
      ${ks.map(k => html`<b>${PL[k].nom}</b>${jrs.map((_, i) => html`<span>${pill(fn(k, i))}</span>`)}`)}</div>`;
    const manque = JOURS.some(j => j.prevu === false);
    const prochaines = bientot.length > 0 && html`<p class="po3-src">Prochaines plantes, en général : ${bientot.slice(0, 3).map((a, i) => html`${i ? ' · ' : ''}<b>${a.nom}</b> ${a.quand}`)}.</p>`;
    const ficheVille = () => {
      if (F.etat === 'charge') return html`<div class="po3-fi"><p class="po3-lab">Chez toi · ${V.n}</p><p class="po3-src">Chargement des niveaux autour de ${V.n}…</p></div>`;
      if (F.etat === 'hors') return html`<div class="po3-fi"><p class="po3-lab">Chez toi · ${V.n}</p><div class="po3-vide"><b>Pas de prévision de pollens pour ${V.n}</b>${Z.texte || 'La prévision du modèle européen CAMS ne couvre que l’Europe.'}</div>${(CAL.plantes || []).length > 0 && html`<p class="po3-src">Le calendrier plus bas vaut pour l’Europe de l’Ouest : il ne s’applique pas à ${V.n}.</p>`}</div>`;
      if (F.etat === 'panne') return html`<div class="po3-fi"><p class="po3-lab">Chez toi · ${V.n}</p><div class="po3-vide"><b>Niveaux indisponibles</b>${!dispo ? 'Le modèle européen n’a pas fourni la prévision du jour : on ne peut pas dire s’il y a des pollens dans l’air. Nouvel essai à la prochaine mise à jour.' : 'Les niveaux autour de ta ville ne se chargent pas (réseau ou fichier en panne). Reviens dans un moment.'}</div></div>`;
      const sous = f0 === 0 ? (horsModele.length ? `Aucun des 6 pollens prévus par le modèle n’est dans l’air. En ce moment, ${nomsL(horsModele.map(p => p.nom.toLowerCase()))} peu${horsModele.length > 1 ? 'vent' : 't'} être présent${horsModele.length > 1 ? 's' : ''} : le modèle ne ${horsModele.length > 1 ? 'les' : 'le'} prévoit pas.`
          : !enS.length ? `Aucune plante allergisante ne pollinise en ${MOISL[mois]} : c’est la pause de l’hiver.` : 'Aucun des 6 pollens prévus par le modèle n’est dans l’air aujourd’hui.')
        : ok(f0) ? `Plante la plus gênante : ${nomsL(plDe(0, f0))}.` : '';
      return html`<div class="po3-fi"><p class="po3-lab">Chez toi · ${V.n}</p>
        <div class="po3-nm"><h2>${ok(f0) ? `Risque ${niv(f0).nom} aujourd’hui` : 'Prévision indisponible'}</h2><span>${sous}</span></div>
        ${lignesJ(fj, JOURS)}
        ${manque && html`<p class="po3-src">— : jour pas encore prévu par le modèle européen.</p>`}
        ${f0 === 0 && prochaines}
        <p class="po3-src">${F.via ? `D’après ${F.via.nom}, ville suivie à ${ent(F.km)}${NB}km.` : `Prévision du modèle européen CAMS au plus près de ${V.n}.`} Niveaux selon la moyenne de la journée.</p></div>`; };
    const cl = VF.map(x => [jmax(x, 0), x]).filter(x => x[0] >= 1).sort((a, b) => b[0] - a[0]).slice(0, 6);
    const ficheEurope = () => html`<div class="po3-fi"><p class="po3-lab">En Europe francophone aujourd’hui</p>
      ${!dispo ? html`<div class="po3-vide"><b>Prévision du jour indisponible</b>${perime ? `Le dernier calcul date du ${dateL(isoParis(Date.parse(J.maj)))} : la mise à jour a pris du retard. On ne peut pas dire s’il y a des pollens dans l’air aujourd’hui.` : 'Le modèle européen n’a pas fourni la prévision du jour : on ne peut pas dire s’il y a des pollens dans l’air. Nouvel essai dans quelques heures.'}</div>`
        : html`<div class="po3-nm"><h2>${(J.une || {}).titre || ''}</h2><span>${(J.une || {}).texte || ''}</span></div>
        ${cl.length ? html`<ul class="po3-trl">${cl.map(([n, x]) => html`<li><span>${x.nom}<span class="po-mu"> · ${x.pays}</span></span>${pill(n)}</li>`)}</ul>` : prochaines}`}
      <p class="po3-src">Choisis ta ville dans la recherche du site : cette page s’ouvrira sur le risque chez toi, jour par jour.</p></div>`;
    const fiche = V ? ficheVille() : ficheEurope();
    const legNiv = html`${NV.map(x => html`<span><i style=${`background:${x.c}`}></i>${x.nom}</span>`)}<span><i style="background:#E2E0DC;outline:1px solid #B9B4AA"></i>gris : hors zone, sans donnée</span>`;
    const band = html`<div class="po3-sb"><span>${!carteJ ? html`Carte : <b>indisponible</b>` : P ? html`Carte : <b>${P.nom}</b>` : html`Carte : <b>toutes les plantes</b> (la plus forte en chaque lieu)`}${carteJ && jourSel ? ` · ${nomJ(jourSel.jour)}` : ''}</span><span class="po3-sbl">${legNiv}</span></div>`;
    const legM = html`<p class="po3-lgm"><span class="po3-lgc">${legNiv}</span>Sur la carte : ${P ? P.nom.toLowerCase() : 'la plante la plus forte en chaque lieu'}, ${jourSel ? nomJ(jourSel.jour) : ''} · points : villes suivies (couleur = niveau)${V && F && F.etat !== 'hors' ? ' · point cerclé : ta ville' : ''}.</p>`;
    const haut = mob ? html`<section class="po3 po3-m" style="margin-top:-16px">
        <div class="po3-map" ref=${refMap} style=${`height:${Hm}px${carteJ ? '' : ';background:#0D1B2E'}`}>${carte}<div class="po3-gr"></div><div class="po3-top">${titre}${verdict}</div>
          <div class="po3-bas" style=${`bottom:${TIROIR + 10}px`}>${ruban}</div></div>
        <div class="po3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${legM}</div></section>`
      : html`<section class="po3 po3-d" style="margin-top:-22px">
        <div class="po3-map" ref=${refMap} style=${`height:${Hm}px${carteJ ? '' : ';background:#0D1B2E'}`}>${carte}<div class="po3-gr"></div>
          <div class="po3-top">${titre}${verdict}${swP}</div>
          <aside class=${'po3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="pollens"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="pollens"/>`}${band}</div></section>`;

    // ---------- dessous : la saison, le calendrier, les jours à venir, les villes, comprendre ----------
    const S = J.saison || {}, an = S.an || +auj.slice(0, 4), sv = proche && proche[0] <= 60 ? proche[1] : null, SV = sv && sv.saison ? sv.saison : null;
    const depuisT = S.depuis ? dateC(S.depuis) : null, court = !S.rattrapage && S.depuis && S.depuis > `${an}-01-15`;
    const sousS = [V && sv ? `À ${sv.nom}${sv.nom !== V.n ? ` (ville suivie la plus proche de ${V.n})` : ''}` : 'Dans les villes francophones suivies (France, Belgique, Suisse, Luxembourg, Monaco)',
      court ? `suivi depuis le ${depuisT} : la saison se remplit au fil des jours` : depuisT ? `depuis le ${depuisT}` : ''].filter(Boolean).join(' · ');
    const plS = ks.filter(k => (SV ? SV[k] : (S.plantes || {})[k] && (S.plantes[k].debut)));
    const ligS = plS.map(k => { if (SV) { const s = SV[k]; return [PL[k].nom, dateC(s.debut), dateC(s.fin), html`${pill(s.pic_niv)} <span class="po-mu">le ${dateC(s.pic)}</span>`, `${s.j2} j`, html`<b style=${s.j3 ? 'color:#C4322B' : ''}>${s.j3} j</b>`]; }
      const s = S.plantes[k]; return [PL[k].nom, dateC(s.debut), dateC(s.fin), s.record && s.record[0] ? `${s.record[1]} (${s.record[0]} j)` : '—', `${s.villes_eleve} ville${s.villes_eleve > 1 ? 's' : ''}`]; });
    const tetesS = SV ? ['Plante', 'Premier jour', 'Dernier jour', 'Pic', 'Jours moyen ou plus', 'Jours élevé ou plus'] : ['Plante', 'Premier jour', 'Dernier jour', 'Le plus de jours élevés', 'Villes passées à « élevé »'];
    const pk0 = VF.length ? Math.max(0, ...VF.map(x => jmax(x, 0)).filter(ok)) : null, ar = bientot[0];
    const chiffres = [
      V && F && F.etat === 'ok' && { l: `Chez toi aujourd’hui`, v: ok(f0) ? M1(niv(f0).nom) : '—', c: f0 >= 3 ? '#C4322B' : null, s: V.n },
      dispo && { l: 'Le plus haut dans les villes suivies', v: ok(pk0) ? M1(niv(pk0).nom) : '—', c: pk0 >= 3 ? '#C4322B' : null, s: 'France, Belgique, Suisse, Luxembourg, Monaco · aujourd’hui' },
      ok((J.annee || {}).jours_eleve) && { l: `Jours de niveau élevé en ${an}`, v: String(J.annee.jours_eleve), s: `au moins une ville francophone suivie${depuisT ? ` · depuis le ${depuisT}` : ''}` },
      { l: 'En saison en ce moment', v: enS.length ? String(enS.length) : 'Aucune', s: enS.length ? nomsL(enS.map(p => p.nom.toLowerCase())) : 'pause de l’hiver' },
      ar && { l: 'Prochaine plante attendue', v: ar.nom, c: '#E0703A', s: [ar.quand, ((cps.find(p => p.nom === ar.nom) || {}).ou || '')].filter(Boolean).join(' · ') }];
    const blocSaison = html`<${StBloc} titre=${`La saison ${an}`} sous=${sousS}><${StChiffres} items=${chiffres}/>
      <div style="margin-top:14px">${plS.length ? (mob ? html`<${xk.Fiches} items=${ligS.map(l => ({ t: l[0], d: null, s: `du ${l[1]} au ${l[2]}`, v: tetesS.slice(3).map((t, m) => [t, l[3 + m]]) }))}/>` : html`<div class="po-tw"><${StTab} tetes=${tetesS} al=${tetesS.map((_, m) => m ? 'l' : 'l')} lignes=${ligS}/></div>`)
        : html`<p class="po-mu" style="margin:0">${S.jours ? `Aucun des six pollens prévus par le modèle n’a été dans l’air ${SV ? `à ${sv.nom} ` : ''}depuis le ${depuisT}${/\.$/.test(depuisT) ? '' : '.'}` : 'Pas encore de jours suivis cette année.'}${court ? ' Les jours d’avant le début du suivi ne sont pas encore repris : la saison passée n’apparaît pas ici.' : ''}</p>`}</div></${StBloc}>`;
    const sousCal = html`Quand chaque plante pollinise d’habitude en Europe de l’Ouest (France, Belgique, Suisse) : plus tôt au Sud, plus tard au Nord et en montagne · en ce moment : ${enS.length ? enS.map(p => p.nom).join(', ') : 'saison au repos'}${bientot.length ? html`. Bientôt : ${bientot.map((a, k) => html`${k ? ' · ' : ''}<b>${a.nom}</b> ${a.quand || ''}`)}` : ''}`;
    // les jours à venir, plante par plante : niveau le plus haut dans les villes francophones suivies
    const maxJ = (k, i) => { const xs = VF.map(x => jv(x, k, i)).filter(ok); return xs.length ? Math.max(...xs) : null; };
    const prev = ks.map(k => [mob ? PL[k].nom : html`${PL[k].nom} <span class="po-mu">· ${PL[k].type}</span>`, ...JOURS.map((_, i) => pill(maxJ(k, i))), ok(PL[k].villes_moyen_plus) && dispo ? `${PL[k].villes_moyen_plus} sur ${VF.length}` : '—']);
    const prevF = ks.map((k, n) => ({ t: html`${PL[k].nom} <span class="po-mu">· ${PL[k].type}</span>`, s: ok(PL[k].villes_moyen_plus) && dispo ? `${PL[k].villes_moyen_plus}/${VF.length} villes en moyen ou plus aujourd’hui` : '', v: JOURS.map((j, m) => [M1(nomJ(j.jour)), prev[n][1 + m]]) }));
    // par ville
    const sansA = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), nq = sansA(q.trim());
    const vs = VI.slice().sort((a, b) => (b.fr !== false) - (a.fr !== false) || a.nom.localeCompare(b.nom, 'fr')), vf = nq ? vs.filter(x => sansA(x.nom).includes(nq) || sansA(x.pays || '').includes(nq)) : tout ? vs : vs.slice(0, 12);
    const comp = [!enS.length && ['Pourquoi rien en ce moment ?', 'En hiver, les plantes ne fleurissent pas. Les premiers pollens de l’année arrivent en général mi-janvier avec le cyprès autour de la Méditerranée, puis le noisetier et l’aulne. Le modèle européen ne prévoit ni le cyprès ni le noisetier : quand ils sont en saison, la page le signale à part.'],
      ['Comment lire les niveaux ?', `${NV.map(x => x.nom).join(', ').replace(/^./, x => x.toUpperCase())} : des repères indicatifs selon le nombre de grains de pollen par mètre cube d’air, en moyenne sur la journée, plante par plante. Les personnes allergiques réagissent souvent dès « moyen », parfois dès « faible » pour l’ambroisie et les graminées.`],
      ['Pourquoi seulement six plantes sur la carte ?', `Le modèle européen ne prévoit que ${ks.map(k => PL[k].nom.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' et $1')}. Les autres plantes (cyprès, noisetier, frêne, chêne, platane…) figurent seulement dans le calendrier.`],
      ['Quelles régions sont couvertes ?', Z.texte || 'L’Europe.'],
      ['Pourquoi certains jours sont-ils vides ?', 'Le modèle européen publie sa prévision une fois par jour, pour 4 jours. Tôt le matin, le dernier jour n’est pas encore prévu : il reste vide (—) plutôt que d’afficher un faux « nul ».'],
      ['D’où viennent les données ?', 'Prévisions du service européen Copernicus (CAMS), servies par Open-Meteo. Pour les comptages mesurés sur le terrain : RNSA (pollens.fr) en France, MétéoSuisse en Suisse, Sciensano en Belgique. En cas de gêne, demande conseil à un médecin ou un pharmacien.']].filter(Boolean);
    const calc = J.maj ? paris(Date.parse(J.maj)) : null;
    return html`<main class="stp"><div class="st-in">${haut}
      ${blocSaison}
      ${cps.length > 0 && html`<${StBloc} titre="Le calendrier des pollens" sous=${sousCal}><div class="pl-cl">${Object.keys(ALL).map(k => html`<span><i style=${`background:${ALL[k]}`}></i>${ALLT[k]}</span>`)}<span><i class="pl-pic"></i>pic habituel</span></div><${Calendrier} ps=${cps} date=${auj} mob=${mob}/></${StBloc}>`}
      ${ks.length > 0 && JOURS.length > 0 && html`<${StBloc} titre="Les prochains jours, plante par plante" sous=${`Niveau le plus haut parmi les ${VF.length} villes francophones suivies, chaque jour${manque ? ' · — : pas encore prévu' : ''}`}>${mob ? html`<${xk.Fiches} items=${prevF} grille=${Math.min(4, JOURS.length) || 1}/>` : html`<div class="po-tw"><${StTab} tetes=${['Plante', ...JOURS.map(j => M1(nomJ(j.jour))), 'Villes en moyen ou plus aujourd’hui']} al=${['l', ...JOURS.map(() => 'l'), 'r']} lignes=${prev}/></div>`}</${StBloc}>`}
      ${VI.length > 0 && JOURS.length > 0 && html`<${StBloc} titre="Ville par ville" sous=${`Aujourd’hui, niveau de chaque plante · ${VF.length} villes francophones, puis ${VI.length - VF.length} grandes villes d’Europe`} droite=${html`<label class="st-find">${LI('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 16)}<input type="search" placeholder="Ville ou pays" aria-label="Chercher une ville" value=${q} onInput=${e => setQ(e.target.value)}/></label>`}>
        ${mob && vf.length ? html`<${xk.Fiches} key=${nq} items=${(nq ? vf : vs).map(x => { const ns = ks.map(k => jv(x, k, 0)), rien = ns.every(n => n === 0); return { t: html`${x.nom} <span class="po-mu">· ${x.pays}</span>`, d: rien ? pill(0) : null, s: rien ? 'Aucune plante au-dessus de « nul » aujourd’hui' : '', v: rien ? null : ks.map((k, m) => [PL[k].nom, pill(ns[m])]) }; })} grille=${3}/>`
          : vf.length ? html`<div class="po-tw"><${StTab} tetes=${['Ville', 'Pays', ...ks.map(k => PL[k].nom)]} al=${['l', 'l', ...ks.map(() => 'l')]} lignes=${vf.map(x => [x.nom, html`<span class="po-mu">${x.pays || ''}</span>`, ...ks.map(k => pill(jv(x, k, 0)))])}/></div>` : html`<p class="st-mu">Aucune des ${VI.length} villes suivies ne correspond.</p>`}
        ${!mob && !nq && VI.length > 12 && html`<button type="button" class="pl-moreb" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir les ${VI.length} villes`}</button>`}</${StBloc}>`}
      <${StComp} q=${comp}/></div><footer class="oc-src">${J.sources || ''}${calc ? ` Calcul du ${calc.j} ${calc.d} ${calc.m} à ${calc.h}${NB}h (mis à jour toutes les 6${NB}h).` : ''}</footer></main>`;
  };
};
