// page « Feux de forêt » (#feux) : données de la branche feux (d/feux/jour.json, zone_danger.json, zones/) ; carte plein cadre comme Cyclones, « près de chez toi » quand une ville est choisie
(window.EMB_PAGES = window.EMB_PAGES || {}).feux = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StMenu, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, SvPlein, stOrd } = E;
  const ok = v => v != null && isFinite(v);
  const ROUGE = '#C4322B', INK = '#13224A', MU = '#5B6680', SV_26 = '#E0700F', HL = ['#7B3FA0', '#2E7D6B', '#B0601C', '#1F6FB2'];
  const OC_STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
  const pal = (P, v) => { v = Math.max(P[0][0], Math.min(P[P.length - 1][0], v)); let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const [a, ca] = P[i], [b, cb] = P[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const coulAn = t => pal(OC_STR, (-.42 + .9 * t) / .45);
  const ent = v => Math.round(v).toLocaleString('fr-FR');
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], D0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const jm = iso => { const p = paris(Date.parse(iso.slice(0, 10) + 'T12:00:00Z')); return `${p.d}${p.d === 1 ? 'er' : ''} ${p.m}`; };
  const jc = iso => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${MOIS[+m[2] - 1]}` : ''; };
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
  const AGR = '<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', XX = '<path d="M6 6l12 12M18 6L6 18"/>';
  if (!document.getElementById('pg-feux-css')) { const s = document.createElement('style'); s.id = 'pg-feux-css'; s.textContent = `
.fx-cw .st-cw{border-radius:12px 12px 0 0}
.fx-js{display:flex;gap:4px;padding:8px;background:#0E1A33;border-radius:0 0 12px 12px;overflow-x:auto;scrollbar-width:none}.fx-js::-webkit-scrollbar{display:none}
.fx-j{flex:1;min-width:64px;border:0;background:none;color:#C9D2E0;padding:8px 6px;border-radius:8px;text-align:center;cursor:pointer;font:600 12px Geist,system-ui,sans-serif}
.fx-j[aria-pressed=true]{background:#fff;color:#13224A}.fx-j i{display:block;height:6px;border-radius:3px;margin:5px 8px 0}
.fx-feux .st-pl{display:none}.fx-feux .st-pd{width:9px;height:9px;left:-4.5px;top:-4.5px;border-width:1.5px}
.fx-lg{display:flex;flex-direction:column;gap:4px}.fx-lg span{display:flex;align-items:center;gap:7px}.fx-lg i{width:18px;height:9px;border-radius:2px;flex:none}
.fx-pt{display:inline-block;width:9px;height:9px;border-radius:50%;background:#F08A3C;border:1.5px solid #fff;margin-right:6px;vertical-align:-1px}
.fx-c{display:inline-block;width:30px;height:14px;border-radius:3px;vertical-align:middle}
.fx-tab .st-tab td,.fx-tab .st-tab th{text-align:center}.fx-tab .st-tab td:first-child,.fx-tab .st-tab th:first-child{text-align:left}
.fx-ou{font-weight:400;color:#5B6680}
.fx-cb svg{display:block;max-width:100%}
.fx-lgd{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:12px;color:#5B6680;margin-bottom:6px}.fx-lgd b{color:#13224A}
.fx-i26{display:inline-block;width:16px;height:3px;border-radius:2px;background:#E0700F;margin-right:5px;vertical-align:middle}
.fx-ihab{display:inline-block;width:16px;border-top:1.5px dashed #13224A;margin-right:5px;vertical-align:middle;opacity:.6}
.fx-ramp{display:inline-flex;align-items:center;gap:5px}.fx-ramp span{display:inline-flex}.fx-ramp i{width:7px;height:6px}
.fx-cmp{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:6px;font-size:12px;color:#5B6680}
.fx-cy{display:inline-flex;align-items:center;gap:4px;border:1.5px solid var(--c);border-radius:999px;background:#fff;padding:2px 8px;font:12px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.fx-cy b{color:var(--c)}
.fx-plus{position:relative}.fx-cya{border:1px dashed #C9C3B8;border-radius:999px;background:#fff;padding:3px 9px;font:12px Geist,system-ui,sans-serif;color:#5B6680;cursor:pointer}
.fx-ans{position:absolute;z-index:5;top:28px;left:0;background:#fff;border:1px solid #E6E2DA;border-radius:8px;padding:4px;display:grid;grid-template-columns:repeat(4,auto);gap:2px;box-shadow:0 6px 18px rgba(19,34,74,.12)}
.fx-ans button{border:0;background:none;padding:4px 8px;border-radius:6px;font:13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.fx-ans button:hover{background:#F1EEE7}
.fx-agr{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;color:#13224A;border-radius:8px;padding:6px 10px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.fx-dg{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:4px}.fx-dh{padding-bottom:6px}.fx-dh span{text-align:center;font-size:12px;color:#5B6680}
.fx-dr{padding:9px 0 10px;border-top:1px solid #E6E2DA}.fx-dr p{margin:0 0 6px;display:flex;justify-content:space-between;align-items:baseline;gap:8px;font:700 14.5px/1.3 Geist,system-ui,sans-serif;color:#13224A}.fx-dn{flex:none;font-size:12.5px;font-weight:500;color:#5B6680}.fx-dg i{display:block;height:16px;border-radius:4px;background:#EFEAE2}
@media (max-width:899px){.fx-lgd,.fx-cmp{font-size:13px}.fx-j{min-width:46px;font-size:11.5px;padding:7px 4px}.fx-j i{margin:5px 4px 0}.fx-c{width:20px}.st-legm .fx-lg{flex-direction:row;flex-wrap:wrap;gap:4px 12px}}`; document.head.append(s); }

  // surface cumulée semaine après semaine : l'année en cours face à chaque année passée ; mobile : haute, pleine largeur, axe dans le graphique, lecture au doigt
  function Cumul({ A, clim, y, an, comp, setComp, noms, mob, big }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), [liste, setListe] = useState(false);
    const ans = Object.entries(A || {}).filter(([, v]) => v && v.length).sort((a, b) => a[0] - b[0]), ys = ans.map(([k]) => +k), AA = Object.fromEntries(ans);
    const n = Math.max(clim.length, ...ans.map(([, v]) => v.length)), W = Math.max(280, W0 || 0), H = big ? Math.max(360, Math.min(560, innerHeight - 260)) : mob ? Math.max(240, Math.round(W * .82)) : 300, L = mob ? 4 : 40, R = mob ? 8 : 64, T = mob ? 22 : 12, B = 26;
    const tout = [...clim, ...y, ...ans.flatMap(([, v]) => v)].filter(ok), G = mob ? grille(0, Math.max(...tout) * 1.04, 5) : null, pas = G ? G.st : 25000, hi = G ? G.hi : Math.max(pas, Math.ceil(Math.max(...tout) * 1.04 / pas) * pas);
    const X = k => L + k / (n - 1) * (W - L - R), Y = v => T + (hi - v) / hi * (H - T - B);
    const path = v => 'M' + v.map((u, k) => ok(u) ? `${X(k).toFixed(1)} ${Y(u).toFixed(1)}` : null).filter(Boolean).join(' L');
    const gr = G ? G.v : []; if (!G) for (let v = 0; v <= hi; v += pas) gr.push(v);
    const cm = comp.filter(k => AA[k] && k !== an), ny = y.length - 1, hv = lecI(hx, L, R, W, n);
    const lignes = hv == null ? [] : [[an, SV_26, y[hv]], ...cm.map((k, i) => [k, HL[i % HL.length], AA[k][hv]]), ['moyenne', INK, clim[hv]]].filter(l => ok(l[2]));
    const sem = k => { const d = new Date(Date.UTC(an, 0, 1 + k * 7 + 3)); return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
    const xl = MOIS.map((m, k) => ({ x: X((D0[k] + 15) / 7), t: m })).filter((_, k) => !mob || k % 3 === 0);
    const fs = mob ? 12 : 11, py = ny >= 0 && ok(y[ny]) ? Y(y[ny]) : 0, finD = mob && X(ny) > W - 50;
    return html`<div class="fx-cb">
      <div class="fx-lgd"><span><i class="fx-i26"></i><b>${an}</b></span><span><i class="fx-ihab"></i>moyenne ${ys[0]}-${ys[ys.length - 1]}</span>${ys.length > 1 && html`<span class="fx-ramp">${ys[0]}<span>${Array.from({ length: 14 }, (_, k) => html`<i style=${`background:${coulAn(k / 13)}`}></i>`)}</span>${ys[ys.length - 1]} · une ligne par année</span>`}</div>
      <div class="fx-cmp"><span>Comparer</span>${cm.map((k, i) => html`<button type="button" class="fx-cy" style=${`--c:${HL[i % HL.length]}`} onClick=${() => setComp(comp.filter(z => z !== k))} aria-label=${`Retirer ${k} de la comparaison`}><b>${k}</b>${noms[k] ? html`<span>${noms[k]}</span>` : ''}${ICO(XX, 12)}</button>`)}
        ${cm.length < 4 && html`<span class="fx-plus"><button type="button" class="fx-cya" aria-expanded=${liste} onClick=${() => setListe(!liste)}>+ année</button>${liste && html`<div class="fx-ans" role="listbox">${ys.slice().reverse().filter(k => !cm.includes(k)).map(k => html`<button type="button" role="option" onClick=${() => { setComp([...cm, k]); setListe(false); }}>${k}</button>`)}</div>`}</span>`}</div>
      <div class=${'p2-g' + (mob ? ' p2-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`Surface brûlée cumulée en ${an}, semaine par semaine, comparée à chaque année depuis ${ys[0]}`} ...${lec}>
        ${gr.map((v, k) => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#E9E4DA"/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${ent(v)}${k === gr.length - 1 ? `${NB}ha` : ''}</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${ent(v / 1000)}</text>`}`)}
        ${xl.map(e => html`<text x=${e.x} y=${H - 7} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
        ${ans.map(([, v], i) => html`<path d=${path(v)} fill="none" stroke=${coulAn(ans.length > 1 ? i / (ans.length - 1) : 1)} stroke-width="1" stroke-opacity=".7"/>`)}
        <path d=${path(clim)} fill="none" stroke=${INK} stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 3"/>
        ${cm.map((k, i) => { const c = HL[i % HL.length]; return html`<path d=${path(AA[k])} fill="none" stroke="#fff" stroke-width="4"/><path d=${path(AA[k])} fill="none" stroke=${c} stroke-width="2"/>`; })}
        <path d=${path(y)} fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d=${path(y)} fill="none" stroke=${SV_26} stroke-width="3" stroke-linejoin="round"/>
        ${ny >= 0 && ok(y[ny]) && html`<circle cx=${X(ny)} cy=${py} r="5" fill=${SV_26} stroke="#fff" stroke-width="2"/><text x=${finD ? X(ny) - 4 : X(ny) + 9} y=${finD ? py - 11 : py + 4} text-anchor=${finD ? 'end' : 'start'} font-size=${mob ? 13.5 : 12.5} font-weight="800" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${an}</text>`}
        ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${`Semaine ${hv + 1} · ${sem(hv)}`} lignes=${lignes.map(l => [String(l[0]), l[1], `${ent(l[2])}${NB}ha`])}/>${lignes.map(l => html`<circle cx=${X(hv)} cy=${Y(l[2])} r="3.5" fill=${l[1]} stroke="#fff" stroke-width="1.5"/>`)}`}
      </svg></div></div>`;
  }
  // une barre par année, haute sur mobile
  function BarresAn(p) { const [r, W] = useW(); return html`<div class=${p.mob ? 'p2-full' : ''} ref=${r}><${StBarres} ...${p} H=${p.mob ? Math.max(220, Math.round((W || 360) * .68)) : 200}/></div>`; }
  // les départements sur mobile : nom en gras, puis les jours en pastilles alignées sous une seule ligne de jours
  const DepsMob = ({ deps, JS, NIV }) => html`<div class="fx-dm" style=${`--n:${JS.length}`}><div class="fx-dg fx-dh">${JS.map((d, k) => html`<span>${k === 0 ? 'Auj.' : k === 1 ? 'Dem.' : d.nom.slice(0, 3) + '.'}</span>`)}</div>
    ${deps.map(d => { const c0 = NIV[d.niv && d.niv[0]]; return html`<div class="fx-dr"><p><span>${d.nom} <span class="fx-ou">(${d.code})</span></span>${c0 ? html`<span class="fx-dn">${MAJ(c0.nom)} auj.</span>` : ''}</p><div class="fx-dg">${JS.map((_, k) => { const c = NIV[d.niv && d.niv[k]]; return html`<i style=${c ? `background:${c.c}` : ''} title=${c ? `${MAJ(c.nom)}${ok(d.fwi[k]) ? ` · FWI ${fr((+d.fwi[k]).toFixed(1))}` : ''}` : ''}></i>`; })}</div></div>`; })}</div>`;


  // ---------------------------------------------------------------- page refondue : carte plein cadre (comme Cyclones), « près de chez toi » si une ville est choisie
  const CSS3 = `.fx3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0F2038;color:#fff}.fx3-map{position:relative;overflow:hidden;background:#0F2038}
.fx3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.fx3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.fx3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.fx3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.fx3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.fx3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22);font-weight:500;line-height:1.3}.fx3-pl i{display:block;width:9px;height:9px;border-radius:50%;flex:none}
.fx3-sw{display:flex;gap:8px;flex-wrap:wrap}.fx3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.fx3-sw button svg{flex:none}.fx3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.fx3-js{display:flex;gap:4px;flex-wrap:wrap}.fx3-js button{border:1px solid rgba(255,255,255,.25);background:rgba(10,20,40,.75);color:#DCE4F0;border-radius:8px;padding:5px 9px 6px;font:600 12px Geist,system-ui,sans-serif;cursor:pointer;text-align:center;min-width:58px}.fx3-js button i{display:block;height:5px;border-radius:3px;margin-top:4px}.fx3-js button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}
.fx3-d .fx3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.fx3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.fx3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.fx3-sb b{color:#fff;font-weight:600}.fx3-sb .fx3-sbl{margin-left:auto;color:#AEB9CB;display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px 12px}
.fx3-m .fx3-top{position:absolute;z-index:2;left:14px;right:14px;top:14px;display:flex;flex-direction:column;gap:9px;align-items:flex-start}.fx3-m .fx3-ti h1{font-size:28px}.fx3-m .fx3-ti p{font-size:12.5px;margin-top:3px}.fx3-m .fx3-vd{gap:7px}.fx3-m .fx3-vd b{font-size:17px;width:100%}.fx3-m .fx3-gr{height:230px}
.fx3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.fx3-bas::-webkit-scrollbar{display:none}.fx3-m .fx3-sw{flex-wrap:nowrap}.fx3-m .fx3-sw button{flex:none;height:42px;font-size:14.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.fx3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.fx3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.fx3-lgm{margin:0;padding:8px 16px 0;font-size:11.5px;color:#5B6680;line-height:1.4;display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px}.fx3-m .fx3-js{padding:10px 16px 0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.fx3-m .fx3-js::-webkit-scrollbar{display:none}.fx3-m .fx3-js button{min-width:46px;flex:none}.fx3-m .fx3-js button{background:#F1EEE7;color:#13224A;border-color:#E6E2DA}.fx3-m .fx3-js button[aria-pressed=true]{background:#13224A;color:#fff;border-color:#13224A}
.fx3-cadre{position:absolute;inset:0;overflow:hidden}.fx3-cadre img{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none}.fx3-cadre svg{position:absolute;left:0;top:0;display:block}
.fx3-cadre img.fx3-fondu{-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 6%,#000 94%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 6%,#000 94%,transparent);mask-composite:intersect}
.fx3-ws{position:absolute;inset:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}.fx3-ws::-webkit-scrollbar{display:none}.fx3-wi{position:relative;height:100%}.fx3-wi img{position:absolute;top:0;height:100%;max-width:none}
.fx3-mk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;pointer-events:none}.fx3-mk i{display:block;width:12px;height:12px;border-radius:50%;background:#FF7A2E;border:2px solid #fff;box-shadow:0 0 0 5px rgba(255,122,46,.25)}.fx3-mk span{position:absolute;left:18px;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:8px;padding:3px 8px;font:600 12.5px Geist,system-ui,sans-serif}.fx3-mk span em{font-style:normal;font-weight:400;color:#C8D2E2}
.fx3-mk.fx3-ici i{background:#fff;border-color:#13224A;box-shadow:0 0 0 6px rgba(255,255,255,.3)}
.fx3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:13px;min-width:0}.fx3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.fx3-nm h2{margin:0;font:700 30px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.fx3-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:3px}
.fx3-et{display:flex;align-items:flex-start;gap:9px;border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.4}.fx3-et i{display:block;width:10px;height:10px;border-radius:50%;background:currentColor;flex:none;margin-top:5px}.fx3-et b{display:block;font-size:14.5px}.fx3-et span{display:block;color:#13224A;margin-top:1px;font-size:13px}
.fx3-v0{background:#E6F4EC;color:#1D6B43}.fx3-v1{background:#FFF0DB;color:#8A4B00}.fx3-v2{background:#FDE3E0;color:#A5180B}.fx3-vx{background:#EEF1F6;color:#4A5875}
.fx3-dg{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:4px}.fx3-dg>span{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;text-align:center}.fx3-dg em{font-style:normal;font-size:11.5px;color:#5B6680;white-space:nowrap}.fx3-dg i{display:block;width:100%;height:22px;border-radius:5px}.fx3-dg b{font-size:10.5px;font-weight:600;color:#13224A;line-height:1.15;min-height:24px}
.fx3-big{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.fx3-big b{font:700 26px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.01em}.fx3-big span{font-size:13px;color:#5B6680}
.fx3-li{margin:0;padding:0;list-style:none;font-size:13.5px}.fx3-li li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #E6E2DA;padding:7px 0}.fx3-li li>span:last-child{color:#5B6680;text-align:right;flex:none}.fx3-li b{font-weight:600}
.fx3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.fx3-mu{color:#5B6680}.fx3-ast{margin:0;font-size:13px;line-height:1.45;background:#F6F5F2;border-radius:10px;padding:9px 11px;color:#13224A}
.fx3-lgi{display:inline-flex;align-items:center;gap:6px}.fx3-lgi i{display:inline-block;width:9px;height:9px;border-radius:50%}.fx3-lgc{display:inline-flex;gap:2px}.fx3-lgc i{display:block;width:14px;height:7px;border-radius:2px}
.fx3-cl{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px 34px;align-items:start}
@media (max-width:899px){.fx3-fi{padding:12px 16px 18px}.fx3-nm h2{font-size:27px}.fx3-cl{grid-template-columns:1fr}}`;
  // interrupteur des repères posé sur la carte (comme les autres pages de suivi)
  const CSS_REP = `.fx3-ou{position:absolute;z-index:3;display:flex;gap:6px}.fx3-rep{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 13px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25)}.fx3-rep[aria-checked=true]{background:#fff;color:#13224A}`;
  // repères (anneaux et noms des plus gros foyers du jour sur la carte du monde) : masqués par défaut, choix mémorisé
  const REP = 'emb-feux-reperes';
  const repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };
  // place vraiment libre sur la carte, mesurée sur les éléments posés dessus (titre et réponse, fiche à droite, outils, ruban, bandeau, tiroir) : [x0, y0, x1, y1] en px de la carte
  const libreDe = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; const q = s => [...el.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
    const top = q(':scope > [class$="-top"]'), cote = q(':scope > aside'), bas = q(':scope > [class$="-ou"], :scope > [class$="-sb"], :scope > [class$="-bas"]'), nx = el.nextElementSibling, sui = nx && nx.getBoundingClientRect();
    const y0 = Math.max(0, ...top.map(b => b.bottom - r.top)) + 10, x1 = Math.min(r.width, ...cote.map(b => b.left - r.left)) - 14, y1 = Math.min(r.height, ...bas.map(b => b.top - r.top), sui && sui.top < r.bottom ? sui.top - r.top : r.height) - 10;
    return [10, Math.round(y0), Math.round(x1), Math.round(y1)]; };
  const css3 = () => { if (!document.getElementById('css-feux3')) { const s = document.createElement('style'); s.id = 'css-feux3'; s.textContent = CSS3 + CSS_REP; document.head.appendChild(s); } };
  const R_PROCHE = 50, R_LISTE = 100;                     // km : « à moins de 50 km » dans la phrase, liste jusqu'à 100 km
  const dkm = (a1, o1, a2, o2) => Math.hypot((o2 - o1) * Math.cos((a1 + a2) * Math.PI / 360), a2 - a1) * 111.2;
  const DIRS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
  const dirV = (a1, o1, a2, o2) => { const k = Math.round(((Math.atan2((o2 - o1) * Math.cos((a1 + a2) * Math.PI / 360), a2 - a1) * 180 / Math.PI) + 360) % 360 / 45) % 8, d = DIRS[k]; return d === 'est' || d === 'ouest' ? `à l’${d}` : `au ${d}`; };
  const il = m => m == null ? '' : m < 60 ? `il y a ${Math.max(1, Math.round(m / 5) * 5)}${NB}min` : `il y a ${Math.round(m / 60)}${NB}h`;
  const dateL = iso => { const p = paris(Date.parse(iso + 'T12:00:00Z')); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m}`; };
  const heureL = iso => { const p = paris(Date.parse(iso)); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m} à ${p.h}${NB}h`; };
  const oj = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(Date.now());
  const s_ = (n, a, b) => n > 1 ? b : a;
  const coulFrp = f => { const t = Math.min(1, Math.log10(1 + (f || 0)) / 3.2); return `rgb(255,${Math.round(228 - 168 * t)},${Math.round(130 - 115 * t)})`; };   // même couleur que les points des cartes
  const ICOP = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>`;
  const ICOM = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>`;

  // près de chez toi : danger au point de grille le plus proche, points chauds des cases de 5° autour de la ville
  function useProche(J, ville) {
    const [P, setP] = useState(null);
    useEffect(() => {
      if (!ville || !J) { setP(null); return; }
      const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', get = f => fetch(E.img('feux', f) + v, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
      const F = J.france, Q = J.proches;
      const dg = F && F.points ? get(F.points).catch(e => { console.warn(e); return null; }) : Promise.resolve(null);
      let fx = Promise.resolve(null);
      if (Q && Q.cases && J.monde) {   // cases de 5° qui touchent le cercle de 100 km ; une case absente de la liste n'a aucun point chaud
        const p = Q.pas || 5, dla = R_LISTE / 111.2 + .05, dlo = R_LISTE / (111.2 * Math.max(.2, Math.cos(ville.la * Math.PI / 180))) + .05, ks = new Set();
        for (let a = Math.floor((ville.la - dla) / p) * p; a <= ville.la + dla; a += p) for (let o = Math.floor((ville.lo - dlo) / p) * p; o <= ville.lo + dlo; o += p) ks.add(`${a}_${((o + 180) % 360 + 360) % 360 - 180}`);
        const lus = [...ks].filter(k => Q.cases.includes(k));
        fx = Promise.all(lus.map(k => get(`${Q.dossier || 'zones'}/${k}.json`))).then(T => ({ p: T.flatMap(t => t.p || []), f: T.flatMap(t => t.f || []) })).catch(e => { console.warn(e); return null; });
      }
      Promise.all([dg, fx]).then(([Z, T]) => setP({ Z, T }));
    }, [J && J.maj, ville && ville.id]);
    return P;
  }
  // tout ce que la page dit de la ville, sans rien inventer : null = la source manque
  function analyse(J, ville, P, now) {
    if (!ville) return null;
    const CL = J.classes || [], niv = x => { for (const c of CL) if (c.fwi_max == null || x < c.fwi_max) return c.niv; return CL.length - 1; };
    const age = J.maj ? (now - Date.parse(J.maj)) / 6e4 : 1e9, retard = age > 18 * 60;
    const F = J.france || {}, Fb = F.bbox, dedans = Fb && ville.lo >= Fb[0] && ville.lo <= Fb[2] && ville.la >= Fb[1] && ville.la <= Fb[3];
    // danger
    let dg;
    if (!J.france) dg = { etat: 'panne' };                       // prévisions muettes au dernier calcul
    else if (!F.points) dg = { etat: 'ancien' };                 // calcul d'avant la version « près de chez toi »
    else if (!P.Z || !P.Z.pts) dg = { etat: dedans ? 'panne' : 'hors' };
    else {
      let b = null, bd = 35; for (const p of P.Z.pts) { const d = dkm(ville.la, ville.lo, p[0], p[1]); if (d < bd) { bd = d; b = p; } }
      const i0 = (P.Z.jours || []).indexOf(oj()), noms = Object.fromEntries([...(F.deps || []), ...(F.voisins || [])].map(d => [d.code, d.nom]));
      if (!b) dg = { etat: dedans ? 'loin' : 'hors' };
      else if (i0 < 0) dg = { etat: 'panne' };
      else dg = { etat: 'ok', km: bd, code: b[2], zone: noms[b[2]] || '', jours: P.Z.jours.slice(i0).map((d, k) => ({ d, nom: k === 0 ? 'Auj.' : k === 1 ? 'Dem.' : MAJ(paris(Date.parse(d + 'T12:00:00Z')).j.slice(0, 3)) + '.', fwi: b[3][i0 + k], niv: ok(b[3][i0 + k]) ? niv(b[3][i0 + k]) : null })) };
    }
    // points chauds
    let fx = { etat: 'panne' };
    if (retard) fx = { etat: 'retard' };
    else if (J.monde && J.proches && P && P.T) {
      const dm = age;   // minutes entre le calcul et maintenant
      const L = P.T.p.map(p => ({ la: p[0], lo: p[1], frp: p[2], m: p[3] == null ? null : p[3] + dm, n: p[4] || 1, d: dkm(ville.la, ville.lo, p[0], p[1]) })).filter(p => p.d <= R_LISTE).sort((a, b) => a.d - b.d);
      const Fx = P.T.f.map(p => ({ la: p[0], lo: p[1], d: dkm(ville.la, ville.lo, p[0], p[1]) })).filter(p => p.d <= R_PROCHE);
      fx = { etat: 'ok', L, n50: L.filter(p => p.d <= R_PROCHE).length, fixes: Fx.length, Fx };
    } else if (J.monde && !J.proches) fx = { etat: 'ancien' };
    // derniers feux cartographiés (EFFIS, France) à moins de 100 km
    const eff = (J.derniers_feux_fr || []).filter(x => ok(x.la) && dkm(ville.la, ville.lo, x.la, x.lo) <= R_LISTE).slice(0, 3);
    return { dg, fx, eff, retard, dedans, d0: dg.etat === 'ok' ? dg.jours[0] : null };
  }
  const nivC = (J, n) => (J.classes || [])[n] || {};
  const phraseVille = (J, ville, A) => {
    const nm = ville.nom, f = A.fx, d = A.d0;
    const a = f.etat === 'ok' ? (f.n50 ? `${f.n50} point${s_(f.n50, '', 's')} chaud${s_(f.n50, '', 's')} à moins de ${R_PROCHE}${NB}km de ${nm}` : `Aucun feu repéré à moins de ${R_PROCHE}${NB}km de ${nm}`)
      : `Feux autour de ${nm} : données ${f.etat === 'retard' ? 'en retard' : 'indisponibles'}`;
    const b = d ? `danger ${nivC(J, d.niv).nom || '—'} aujourd’hui` : A.dg.etat === 'hors' ? 'danger d’incendie non calculé ici' : A.dg.etat === 'loin' ? '' : 'danger : données indisponibles';
    return b ? `${a} · ${b}` : a;
  };

  // une image équirectangulaire (France, Europe) placée dans le cadre : en entier (contain) ou recadrée sur une zone (cover), points dessinés par-dessus
  function Cadre({ src, b, t, vue, H, marge, dessin, alt }) {
    const r = useRef(null), W = E.useW(r), [mt, mr, mb, ml] = marge, bw = Math.max(80, (W || 0) - ml - mr), bh = Math.max(80, H - mt - mb), [iw, ih] = t;
    const ppl = iw / (b[2] - b[0]), ppa = ih / (b[3] - b[1]), P = (la, lo) => [(lo - b[0]) * ppl, (b[3] - la) * ppa];
    let x0 = 0, y0 = 0, w = iw, h = ih; if (vue) { const p0 = P(vue[3], vue[0]), p1 = P(vue[1], vue[2]); x0 = p0[0]; y0 = p0[1]; w = p1[0] - p0[0]; h = p1[1] - p0[1]; }
    const s = vue ? Math.max(bw / w, bh / h) : Math.min(bw / w, bh / h);
    let ox = ml + bw / 2 - (x0 + w / 2) * s, oy = mt + bh / 2 - (y0 + h / 2) * s;
    if (vue && W) { if (iw * s >= W) ox = Math.min(0, Math.max(W - iw * s, ox)); if (ih * s >= H) oy = Math.min(0, Math.max(H - ih * s, oy)); }   // zone près d'un bord : la carte reste pleine, la ville un peu décentrée
    const X = (la, lo) => { const p = P(la, lo); return [p[0] * s + ox, p[1] * s + oy]; }, f = n => n.toFixed(1);
    return html`<div class="fx3-cadre" ref=${r}>${W > 0 && html`<img src=${src} alt=${alt} class=${vue ? '' : 'fx3-fondu'} style=${`left:${f(ox)}px;top:${f(oy)}px;width:${f(iw * s)}px;height:${f(ih * s)}px`}/>
      <svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} aria-hidden="true">${dessin && dessin(X, s * ppa)}</svg>`}</div>`;
  }
  // près de chez toi sans fond de carte (ville hors de la carte du danger) : cercles de 25, 50 et 100 km et points chauds
  function Schema({ ville, A, H, marge }) {
    const r = useRef(null), W = E.useW(r), [mt, mr, mb, ml] = marge, bw = Math.max(80, (W || 0) - ml - mr), bh = Math.max(80, H - mt - mb);
    const cx = ml + bw / 2, cy = mt + bh / 2, R = Math.min(bw, bh) / 2 - 8, k = R / R_LISTE, cos = Math.cos(ville.la * Math.PI / 180);
    const X = (la, lo) => [cx + (lo - ville.lo) * cos * 111.2 * k, cy - (la - ville.la) * 111.2 * k];
    return html`<div class="fx3-cadre" ref=${r} style="background:radial-gradient(circle at 50% 55%,#1C3358,#0F2038 70%)">${W > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Points chauds à moins de 100 km de ${ville.nom}`}>
      ${[25, 50, 100].map(km => html`<circle cx=${cx} cy=${cy} r=${km * k} fill="none" stroke="#fff" stroke-opacity=${km === 50 ? .7 : .28} stroke-dasharray=${km === 50 ? '5 5' : '2 4'}/><text x=${cx + 4} y=${cy - km * k - 5} font-size="11.5" fill="#C8D2E2">${km}${NB}km</text>`)}
      <text x=${cx} y=${cy - R - 16} text-anchor="middle" font-size="12" font-weight="700" fill="#fff">N</text>
      ${A && A.fx.etat === 'ok' && A.fx.L.map(p => { const q = X(p.la, p.lo); return html`<circle cx=${q[0]} cy=${q[1]} r=${4 + Math.min(4, Math.sqrt(p.n))} fill=${coulFrp(p.frp)} stroke="#0F2038" stroke-width="1.5"/>`; })}
      <circle cx=${cx} cy=${cy} r="7" fill="#fff" stroke="#13224A" stroke-width="2.5"/><text x=${cx + 12} y=${cy + 4} font-size="13.5" font-weight="700" fill="#fff" paint-order="stroke" stroke="#0F2038" stroke-width="3">${ville.nom}</text>
    </svg>`}</div>`;
  }

  return function Feux() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [jr, setJr] = useState(0), [comp, setComp] = useState(null), [pl, setPl] = useState(false), [vue, setVue] = useState(null);
    const [ville] = useState(() => (E.ville && E.ville()) || null);
    const [rep, setRep0] = useState(repLu), setRep = v => { setRep0(v); try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const [lib, setLib] = useState(null), refMap = useRef(null);
    useEffect(() => { const L = libreDe(refMap.current); if (L && L[3] - L[1] > 80 && (!lib || L.some((x, i) => Math.abs(x - lib[i]) > 6))) setLib(L); });
    useEffect(() => { css3(); const t0 = document.title; document.title = 'Feux de forêt · Embellie'; document.body.classList.add('ocean'); E.charge('feux').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    const P = useProche(J, ville);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des feux de forêt ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des feux de forêt…</p></main>`;
    const now = Date.now(), F = J.france || {}, Mo = J.monde || {}, Eu = J.europe || {}, S = J.surfaces || {}, sf = S.france || {}, se = S.europe || {}, CL = J.classes || [], NIV = Object.fromEntries(CL.map(c => [c.niv, c]));
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('feux', f) + v, an = +(J.date || '2026').slice(0, 4);
    const retard = J.maj && now - Date.parse(J.maj) > 18 * 36e5;
    const JS = (F.jours || []).filter(Boolean), i0 = Math.max(0, JS.findIndex(j => j.date === oj())), JSv = JS.slice(i0), j0 = JSv[0] || {}, ij = Math.min(jr, Math.max(0, JSv.length - 1));
    const A = ville && P ? analyse(J, ville, P, now) : null, attente = ville && !P;
    // ---------- les vues de la carte
    const vues = [ville && ['zone', ville.nom], J.monde && Mo.carte && ['monde', 'Monde'], J.europe && Eu.carte && ['europe', 'Europe'], J.france && F.carte && ['france', mob ? 'Danger' : 'Danger d’incendie']].filter(Boolean);
    const vu = vues.find(x => x[0] === vue) ? vue : vues.length ? vues[0][0] : null;
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const Hm = mob ? Math.round(Math.min(560, Math.max(440, innerHeight * .58))) : Math.round(Math.min(820, Math.max(540, innerHeight - hh)));
    const TIROIR = 64, hautT = mob ? 150 : 230;
    const margeVue = mob ? [hautT + 6, 12, TIROIR + 58, 12] : [hautT, 440, 50, 40], margePlein = lib ? [lib[1], Wv - lib[2], Hm - lib[3], lib[0]] : mob ? [64, 0, TIROIR + 48, 0] : [20, 440, 46, 40];   // carte entière (Europe, danger) : dans la place vraiment libre, mesurée
    const ici = (X, txt = true) => { const q = X(ville.la, ville.lo); return html`<circle cx=${q[0]} cy=${q[1]} r="7" fill="#fff" stroke="#13224A" stroke-width="2.5"/>${txt && html`<text x=${q[0] + 12} y=${q[1] + 4.5} font-size="13.5" font-weight="700" fill="#fff" paint-order="stroke" stroke="#0F2038" stroke-width="3.5" stroke-linejoin="round">${ville.nom}</text>`}`; };
    const ptsFx = (X, L, ray = 4.5) => L.map(p => { const q = X(p.la, p.lo); return html`<circle cx=${q[0].toFixed(1)} cy=${q[1].toFixed(1)} r=${ray} fill=${coulFrp(p.frp)} stroke="#0F2038" stroke-width="1.4"/>`; });
    let carte = null;
    if (vu === 'zone') {
      const bb = F.bbox, hd = F.carte_hd && F.taille_hd ? [F.carte_hd, F.taille_hd] : [F.carte, F.taille];
      if (A && A.dedans && J.france && bb) {
        const dla = 1.25, dlo = dla / Math.cos(ville.la * Math.PI / 180), vb = [ville.lo - dlo, ville.la - dla, ville.lo + dlo, ville.la + dla];
        carte = html`<${Cadre} key=${'z' + Hm} src=${url(hd[0])} b=${bb} t=${hd[1]} vue=${vb} H=${Hm} marge=${margeVue} alt=${`Danger d’incendie aujourd’hui autour de ${ville.nom}`}
          dessin=${(X, k) => { const q = X(ville.la, ville.lo), ry = R_PROCHE / 111.2 * k, rx = ry * Math.cos((F.lat_ref || 46.5) * Math.PI / 180) / Math.cos(ville.la * Math.PI / 180);
            return html`<ellipse cx=${q[0]} cy=${q[1]} rx=${rx} ry=${ry} fill="rgba(15,32,56,.12)" stroke="#13224A" stroke-width="2" stroke-dasharray="6 5"/><text x=${q[0]} y=${q[1] - ry - 7} text-anchor="middle" font-size="12" font-weight="600" fill="#13224A" paint-order="stroke" stroke="#fff" stroke-width="3">${R_PROCHE}${NB}km</text>
              ${A.fx.etat === 'ok' && A.fx.Fx.map(p => { const z = X(p.la, p.lo); return html`<circle cx=${z[0]} cy=${z[1]} r="4.5" fill="none" stroke="#5B6680" stroke-width="2"/>`; })}
              ${A.fx.etat === 'ok' && ptsFx(X, A.fx.L, 6)}${ici(X)}`; }}/>`;
      } else carte = html`<${Schema} key=${'s' + Hm} ville=${ville} A=${A} H=${Hm} marge=${margeVue}/>`;
    } else if (vu === 'monde') {
      const rM = Mo.taille_hd || Mo.taille || [2800, 1058], iw = Math.round(Hm * rM[0] / rM[1]), vis = mob ? Wv : Wv - 440, b = Mo.bbox || [-180, -58, 180, 78];
      const G = (Mo.grands || []).filter(g => ok(g.x) && ok(g.y)).slice(0, mob ? 3 : 5), xv = ville ? (ville.lo - b[0]) / (b[2] - b[0]) : null, yv = ville ? (b[3] - ville.la) / (b[3] - b[1]) : null;
      const lb = []; G.forEach(g => { const x = g.x * iw, y = g.y * Hm; g._e = !lb.some(q => Math.abs(q[0] - x) < 170 && Math.abs(q[1] - y) < 26); if (g._e) lb.push([x, y]); });   // étiquettes sans chevauchement
      const cx = xv != null ? xv : G.length ? G[0].x : .55, dec = Math.round(cx * iw + iw - (mob ? Wv / 2 : vis / 2 + 20));
      carte = html`<div class="fx3-ws" ref=${e => { if (e && e._d !== dec) { e._d = dec; const f = () => { e.scrollLeft = dec; }; f(); requestAnimationFrame(f); setTimeout(f, 150); } }}><div class="fx3-wi" style=${`width:${iw * 3}px`}>${[0, 1, 2].map(n => html`<img src=${url(Mo.carte_hd || Mo.carte)} alt=${n ? '' : 'Carte du monde des points chauds repérés par satellite ces dernières 24 heures'} style=${`left:${n * iw}px;width:${iw}px`}/>`)}
        ${rep && [0, 1, 2].map(n => G.map((g, k) => html`<span class="fx3-mk" style=${`left:${n * iw + g.x * iw}px;top:${g.y * Hm}px`}><i></i>${g._e && html`<span>${g.pres || g.pays}${ok(g.km2) ? html` <em>${ent(g.km2)}${NB}km²</em>` : ''}</span>`}</span>`))}
        ${xv != null && yv >= 0 && yv <= 1 && [0, 1, 2].map(n => html`<span class="fx3-mk fx3-ici" style=${`left:${n * iw + xv * iw}px;top:${yv * Hm}px`}><i></i><span>${ville.nom}</span></span>`)}</div></div>`;
    } else if (vu === 'europe') {
      carte = html`<${Cadre} key=${'e' + Hm} src=${url(Eu.carte)} b=${Eu.bbox} t=${Eu.taille} H=${Hm} marge=${margePlein} alt="Carte de l’Europe et de la Méditerranée : points chauds repérés par satellite ces dernières 24 heures" dessin=${ville && Eu.bbox && ville.lo > Eu.bbox[0] && ville.lo < Eu.bbox[2] && ville.la > Eu.bbox[1] && ville.la < Eu.bbox[3] ? X => ici(X) : null}/>`;
    } else if (vu === 'france') {
      const d = JSv[ij] || {}, hd = ij === 0 && F.carte_hd && F.taille_hd;
      carte = html`<${Cadre} key=${'f' + Hm} src=${url(hd ? F.carte_hd : d.carte || F.carte)} b=${F.bbox} t=${hd ? F.taille_hd : F.taille} H=${Hm} marge=${margePlein} alt=${`Carte du danger d’incendie, ${(d.nom || '').toLowerCase()} : France, Belgique, Luxembourg et Suisse`}
        dessin=${X => html`${ij === 0 && ptsFx(X, (F.feux || []).filter(e => ok(e.la)), 3.6)}${ville && F.bbox && ville.lo > F.bbox[0] && ville.lo < F.bbox[2] && ville.la > F.bbox[1] && ville.la < F.bbox[3] && ici(X)}`}/>`;
    }
    // ---------- la réponse en une ligne
    const g0 = (Mo.grands || [])[0], n0 = NIV[j0.niv_max] || {};
    const quoi = ville ? (A ? phraseVille(J, ville, A) : `Autour de ${ville.nom} : lecture des données…`) : (J.une && J.une.titre) || 'Suivi des feux de forêt';
    let pill = null;
    if (retard) pill = { c: '#F6A54C', t: `Données du ${heureL(J.maj)} : mise à jour en retard` };
    else if (A && A.fx.etat === 'ok' && A.fx.L.length) { const p = A.fx.L[0]; pill = { c: coulFrp(p.frp), t: `Le plus proche : ${Math.round(p.d)}${NB}km ${dirV(ville.la, ville.lo, p.la, p.lo)}${p.m != null ? `, vu ${il(p.m)}` : ''}` }; }
    else if (A && A.d0) { const su = A.dg.jours.slice(1), m = su.reduce((b, x) => (x.niv || 0) > (b ? b.niv || 0 : -1) ? x : b, null), j = m && m.niv > A.d0.niv ? m : null;
      pill = { c: nivC(J, j ? j.niv : A.d0.niv).c, t: `${A.dg.zone ? A.dg.zone + ' · ' : ''}${!su.length ? '' : j ? `danger ${nivC(J, j.niv).nom} prévu ${j.nom === 'Dem.' ? 'demain' : paris(Date.parse(j.d + 'T12:00:00Z')).j}` : `pas de hausse prévue d’ici ${paris(Date.parse(su[su.length - 1].d + 'T12:00:00Z')).j}`}` }; }
    else if (!ville && J.france && ok(j0.niv_max)) pill = { c: n0.c, t: `France : danger ${n0.nom} au plus fort aujourd’hui${j0.dep_max ? ` (${j0.dep_max})` : ''}` };
    else if (!ville && g0) pill = { c: '#FF7A2E', t: `Plus gros feu du jour : ${g0.pres || g0.pays}${g0.pays && g0.pres ? ` (${g0.pays})` : ''}` };
    if (pill && pill.t.endsWith(' · ')) pill.t = pill.t.slice(0, -3);
    const titre = html`<div class="fx3-ti"><h1>Feux de forêt</h1><p>${mob ? `Feux en cours et danger · ${J.date ? dateL(J.date) : ''}` : `Feux en cours dans le monde et danger d’incendie · calcul du ${J.maj ? heureL(J.maj) : '—'}`}</p></div>`;
    const verdict = html`<div class="fx3-vd"><b>${quoi}</b>${pill && pill.t && html`<span class="fx3-pl"><i style=${`background:${pill.c || '#C8D2E2'}`}></i>${pill.t}</span>`}</div>`;
    const sw = vues.length > 1 && html`<div class="fx3-sw" role="group" aria-label="Choisir la carte">${vues.map(([k, lab]) => html`<button type="button" aria-pressed=${vu === k} onClick=${() => setVue(k)}>${k === 'zone' ? ICOP : k === 'monde' ? ICOM : null}${lab}</button>`)}</div>`;
    const jours = vu === 'france' && JSv.length > 1 && html`<div class="fx3-js" role="group" aria-label="Jour affiché">${JSv.map((d, k) => html`<button type="button" aria-pressed=${k === ij} onClick=${() => setJr(k)}>${k === 0 ? 'Auj.' : k === 1 ? 'Demain' : d.nom.slice(0, 3) + '.'}<i style=${`background:${(NIV[d.niv_max] || {}).c || '#ccc'}`}></i></button>`)}</div>`;
    const legDanger = html`<span class="fx3-lgi"><span class="fx3-lgc">${CL.map(c => html`<i style=${`background:${c.c}`} title=${c.nom}></i>`)}</span>danger : très faible → extrême</span>`;
    const legPts = html`<span class="fx3-lgi"><i style="background:#FFB45A"></i><i style="background:#FF3C0F;margin-left:-3px"></i>points chauds 24${NB}h (couleur = puissance)</span>`;
    const leg = vu === 'zone' ? html`${A && A.dedans ? legDanger : ''}${legPts}<span>cercle : ${R_PROCHE}${NB}km${A && A.fx.etat === 'ok' && A.fx.fixes ? ' · cercle gris : site industriel écarté' : ''}</span>` : vu === 'france' ? html`${legDanger}${ij === 0 && legPts}` : html`${legPts}${vu === 'monde' && rep ? html`<span>anneaux : plus gros foyers du jour</span>` : ''}`;
    // ---------- la fiche (à droite ; tiroir sur mobile)
    const etat = (cls, t, x) => html`<div class=${'fx3-et ' + cls}><i></i><div><b>${t}</b>${x && html`<span>${x}</span>`}</div></div>`;
    const dep0 = J.proches && J.proches.depuis, fen = dep0 ? `depuis ${heureL(dep0)}` : 'ces dernières 24 heures';   // fenêtre réelle des passages satellites
    const srcFx = `Points chauds : NASA FIRMS, satellites VIIRS, passages ${dep0 ? `du ${heureL(dep0)} au` : 'des 24 heures avant le'} calcul du ${J.maj ? heureL(J.maj) : '—'} (heure de Paris).`;
    const ficheVille = () => {
      if (!A) return html`<div class="fx3-fi"><p class="fx3-lab">Près de chez toi</p><div class="fx3-nm"><h2>${ville.nom}</h2></div><p class="fx3-mu">Lecture des données…</p></div>`;
      const f = A.fx, d = A.dg, L5 = f.etat === 'ok' ? f.L.slice(0, 5) : [];
      const fxE = f.etat === 'ok' ? (f.n50 ? etat(f.n50 >= 5 ? 'fx3-v2' : 'fx3-v1', `${f.n50} point${s_(f.n50, '', 's')} chaud${s_(f.n50, '', 's')} à moins de ${R_PROCHE}${NB}km`, `Repérés par satellite ${fen}. Un point chaud n’est pas forcément un incendie : brûlage agricole, feu de jardin… Suivez les consignes des pompiers et des autorités.`)
          : etat('fx3-v0', `Aucun feu repéré à moins de ${R_PROCHE}${NB}km`, f.L.length ? `${MAJ(fen)} ; ${f.L.length} point${s_(f.L.length, '', 's')} chaud${s_(f.L.length, '', 's')} entre ${R_PROCHE} et ${R_LISTE}${NB}km` : `ni à moins de ${R_LISTE}${NB}km, ${fen}`))
        : etat('fx3-vx', 'Feux autour de toi : données indisponibles', f.etat === 'retard' ? `Le dernier calcul date du ${heureL(J.maj)} : trop ancien pour dire s’il y a un feu en ce moment.` : f.etat === 'ancien' ? 'Le calcul en ligne ne donne pas encore les points chauds autour des villes : ils arrivent au prochain passage.' : 'La source des points chauds (NASA FIRMS) n’a pas répondu lors du dernier calcul : on ne peut pas dire s’il y a un feu près de chez toi.');
      const dgB = d.etat === 'ok' ? html`<div><p class="fx3-lab" style="margin-bottom:6px">Danger météo d’incendie</p>
          <div class="fx3-big"><b style=${`color:${A.d0.niv >= 3 ? nivC(J, A.d0.niv).c : '#13224A'}`}>${MAJ(nivC(J, A.d0.niv).nom || '—')}</b><span>aujourd’hui${ok(A.d0.fwi) ? ` · indice ${fr((+A.d0.fwi).toFixed(1))}` : ''}</span></div>
          <div class="fx3-dg" style=${`--n:${d.jours.length};margin-top:9px`}>${d.jours.map(x => { const c = nivC(J, x.niv); return html`<span><em>${x.nom}</em><i style=${`background:${c.c || '#EFEAE2'}`} title=${ok(x.fwi) ? `indice ${fr((+x.fwi).toFixed(1))}` : ''}></i><b>${c.nom || '—'}</b></span>`; })}</div>
          <p class="fx3-src" style="margin-top:6px">Indice forêt-météo (FWI) calculé par Embellie au point de grille le plus proche (à ${Math.max(1, Math.round(d.km))}${NB}km${d.zone ? `, ${d.zone}` : ''}), classes du service européen EFFIS.</p></div>`
        : etat('fx3-vx', 'Danger météo d’incendie', d.etat === 'hors' ? 'Embellie le calcule pour la France, la Belgique, le Luxembourg et la Suisse. Ailleurs, voyez le service météo ou forestier de votre pays (au Québec : SOPFEU).' : d.etat === 'loin' ? 'Aucun point de calcul assez proche de cette ville (en mer ou en bordure de la carte).' : d.etat === 'ancien' ? 'Le danger au plus près de la ville arrive au prochain calcul : en attendant, voyez la carte du danger.' : 'Données indisponibles : les prévisions météo (Open-Meteo) n’ont pas répondu lors du dernier calcul.');
      return html`<div class="fx3-fi"><p class="fx3-lab">Près de chez toi</p><div class="fx3-nm"><h2>${ville.nom}</h2><span>${d.zone ? `${d.zone} · ` : ''}rayon de ${R_PROCHE}${NB}km</span></div>
        ${fxE}${dgB}
        ${L5.length > 0 && html`<div><p class="fx3-lab">Les points chauds les plus proches</p><ul class="fx3-li">${L5.map(p => html`<li><span><b>${Math.round(p.d)}${NB}km</b> ${dirV(ville.la, ville.lo, p.la, p.lo)}</span><span>${p.m != null ? `vu ${il(p.m)}` : ''}${ok(p.frp) ? ` · ${fr(Math.round(p.frp))}${NB}MW` : ''}</span></li>`)}</ul></div>`}
        ${f.etat === 'ok' && f.fixes > 0 && html`<p class="fx3-src">${f.fixes} site${s_(f.fixes, '', 's')} industriel${s_(f.fixes, '', 's')} connu${s_(f.fixes, '', 's')} (usine, torchère) à moins de ${R_PROCHE}${NB}km, écarté${s_(f.fixes, '', 's')} : ce ne sont pas des feux.</p>`}
        ${A.eff.length > 0 && html`<div><p class="fx3-lab">Derniers feux cartographiés à moins de ${R_LISTE}${NB}km</p><ul class="fx3-li">${A.eff.map(x => html`<li><span><b>${x.commune}</b> <span class="fx3-mu">${x.dep}</span></span><span>${x.date ? jc(x.date) : ''}${ok(x.ha) ? ` · ${ent(x.ha)}${NB}ha` : ''}</span></li>`)}</ul></div>`}
        <p class="fx3-src">${f.etat === 'ok' ? srcFx : ''}${A.eff.length ? ' Feux cartographiés : EFFIS (Copernicus).' : ''}</p></div>`;
    };
    const ficheMonde = () => {
      const vs = (F.voisins || []).filter(x => x.niv && ok(x.niv[i0])), vm = vs.length ? vs.reduce((m, x) => x.niv[i0] > m.niv[i0] ? x : m) : null;
      return html`<div class="fx3-fi"><p class="fx3-lab">Aujourd’hui</p>
        ${J.france && ok(j0.niv_max) ? html`<div><p class="fx3-lab" style="margin-bottom:6px;text-transform:none;letter-spacing:0;font-size:13px;font-weight:600">Danger d’incendie en France</p><div class="fx3-big"><b style=${`color:${j0.niv_max >= 3 ? n0.c : '#13224A'}`}>${MAJ(n0.nom || '—')}</b><span>au plus fort${j0.dep_max ? ` · ${j0.dep_max}` : ''}</span></div>
            <p class="fx3-src" style="margin-top:5px">${ok(j0.n_eleve) ? `${j0.n_eleve ? `${j0.n_eleve} département${s_(j0.n_eleve, '', 's')} en danger élevé ou plus` : 'Aucun département en danger élevé'}, ${j0.n_modere || 'aucun'} en modéré ou plus.` : ''}${vm ? ` Belgique, Luxembourg, Suisse : ${(NIV[vm.niv[i0]] || {}).nom} au plus fort (${vm.nom}).` : ''}</p></div>`
          : etat('fx3-vx', 'Danger d’incendie : données indisponibles', 'Les prévisions météo (Open-Meteo) n’ont pas répondu lors du dernier calcul.')}
        ${J.monde ? html`<div><p class="fx3-lab" style="margin-bottom:6px;text-transform:none;letter-spacing:0;font-size:13px;font-weight:600">Dans le monde, en 24${NB}h</p><div class="fx3-big"><b>${ent(Mo.n)}</b><span>points chauds repérés par satellite${ok(Mo.n_sud) && Mo.n ? ` · ${Math.round(100 * Mo.n_sud / Mo.n)}${NB}% dans l’hémisphère Sud` : ''}</span></div>
            ${g0 && html`<p class="fx3-src" style="margin-top:5px">Plus gros foyer : <b style="color:#13224A">${g0.pres || '—'}</b>${g0.pays ? ` (${g0.pays})` : ''}${ok(g0.km2) ? `, environ ${ent(g0.km2)}${NB}km² en feu` : ''}.</p>`}</div>`
          : etat('fx3-vx', 'Points chauds : données indisponibles', 'La source (NASA FIRMS) n’a pas répondu lors du dernier calcul : la carte des feux en cours n’est pas à jour.')}
        ${ok(sf.ha) && html`<div><p class="fx3-lab" style="margin-bottom:6px;text-transform:none;letter-spacing:0;font-size:13px;font-weight:600">Surface brûlée en France en ${sf.annee || an}</p><div class="fx3-big"><b style=${ok(sf.moy_ha) && sf.ha > sf.moy_ha ? 'color:#C4322B' : ''}>${ent(sf.ha)}${NB}ha</b><span>${ok(sf.moy_ha) ? `${ent(sf.moy_ha)} d’habitude à cette date` : ''}</span></div></div>`}
        <p class="fx3-ast">Choisis ta ville (recherche en haut de la page) : la page montrera aussi les feux et le danger autour de chez toi.</p>
        <p class="fx3-src">${J.monde ? srcFx : ''} Danger : indice forêt-météo calculé par Embellie (Open-Meteo), classes EFFIS.</p></div>`;
    };
    const fiche = ville ? ficheVille() : ficheMonde();
    const rg = sf.rang && sf.rang[0] ? sf.rang : null;
    const nG = vu === 'monde' ? (Mo.grands || []).filter(g => ok(g.x) && ok(g.y)).length : 0;
    const btRep = nG > 0 && html`<div class="fx3-ou" style=${mob ? `right:12px;bottom:${TIROIR + 62}px` : 'left:max(24px,calc((100vw - 1240px)/2));bottom:52px'}><button type="button" class="fx3-rep" role="switch" aria-checked=${rep} title=${rep ? 'Masquer les plus gros foyers' : 'Afficher les plus gros foyers du jour'} onClick=${() => setRep(!rep)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${rep ? html`<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>` : html`<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`}</svg>Grands feux</button></div>`;
    const band = html`<div class="fx3-sb">${ok(sf.ha) && html`<span>France ${sf.annee || an} : <b>${ent(sf.ha)}${NB}ha brûlés</b>${ok(sf.moy_ha) ? html` (${ent(sf.moy_ha)} d’habitude${rg ? html`, ${stOrd(rg[0])} sur ${rg[1]} ans` : ''})` : ''}</span>`}${ok(se.ha) && html`<span>Union européenne : <b>${ent(se.ha)}${NB}ha</b></span>`}<span class="fx3-sbl">${leg}</span></div>`;
    const haut = !vu ? html`<section class="fx3 fx3-d" style="margin-top:-22px;padding:30px 24px"><div class="fx3-ti"><h1>Feux de forêt</h1><p>Cartes indisponibles pour le moment.</p></div></section>`
      : mob ? html`<section class="fx3 fx3-m" style="margin-top:-16px">
        <div class="fx3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}<div class="fx3-gr"></div><div class="fx3-top">${titre}${verdict}</div>${btRep}
          <div class="fx3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="fx3-ti2" style=${`margin-top:-${TIROIR}px`}>${jours}<p class="fx3-lgm">${leg}</p>${fiche}</div></section>`
      : html`<section class="fx3 fx3-d" style="margin-top:-22px">
        <div class="fx3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}<div class="fx3-gr"></div>${btRep}
          <div class="fx3-top">${titre}${verdict}${sw}${jours}</div>
          <aside class="fx3-pn">${fiche}</aside>${band}</div></section>`;

    // ---------- dessous : la saison, le danger, les grands feux, la francophonie, comprendre
    const chiffres = [ok(sf.ha) && { l: `Brûlé en France en ${sf.annee || an}`, v: `${ent(sf.ha)}${NB}ha`, c: ok(sf.moy_ha) && sf.ha > sf.moy_ha ? ROUGE : null, s: html`${ok(sf.moy_ha) ? `${ent(sf.moy_ha)} ha d’habitude à cette date` : ''}${rg ? html` · ${stOrd(rg[0])} sur ${rg[1]} ans` : ''}` },
      ok(sf.feux) && { l: 'Feux cartographiés en France', v: ent(sf.feux), s: 'depuis le 1er janvier (EFFIS, Copernicus)' },
      ok(se.ha) && { l: `Union européenne (27 pays)`, v: `${ent(se.ha)}${NB}ha`, c: ok(se.moy_ha) && se.ha > se.moy_ha * 1.1 ? ROUGE : null, s: html`${ok(se.moy_ha) ? `${ent(se.moy_ha)} ha d’habitude` : ''}${se.rang && se.rang[0] ? html` · ${stOrd(se.rang[0])} sur ${se.rang[1]} ans` : ''}` },
      F.secheresse && ok(F.secheresse.dc_moy) && { l: 'Sécheresse des sols en France', v: String(F.secheresse.dc_moy), s: `${F.secheresse.mot || ''} (indice DC moyen)` }];
    const deps = (F.deps || []).filter(d => d.fwi && ok(d.fwi[i0])).slice().sort((a, b) => b.fwi[i0] - a.fwi[i0]).slice(0, 8).concat((F.voisins || []).filter(d => d.fwi && ok(d.fwi[i0])).map(d => ({ ...d, voisin: true })));
    const degs = deps.map(d => ({ ...d, fwi: d.fwi.slice(i0), niv: d.niv.slice(i0) }));
    const tj = ['Département ou pays', ...JSv.map((d, k) => k > 1 ? d.nom.slice(0, 3) + '.' : mob && k === 0 ? 'Auj.' : d.nom)];
    const ld = degs.map(d => [mob ? d.nom : html`${d.voisin ? html`<b>${d.nom}</b>` : d.nom} <span class="fx-ou">${d.voisin ? '· pays' : `(${d.code})`}</span>`, ...JSv.map((_, k) => { const n = d.niv && d.niv[k], c = NIV[n]; return c ? html`<i class="fx-c" style=${`background:${c.c}`} title=${`${MAJ(c.nom)}${ok(d.fwi[k]) ? ` · FWI ${fr((+d.fwi[k]).toFixed(1))}` : ''}`}></i>` : ''; })]);
    const grF = (Mo.grands || []).slice(0, 6).map(x => ({ nom: x.pres, ou: `· ${x.pays}`, vals: [['En feu (env.)', html`<b>${ok(x.km2) ? `${ent(x.km2)}${NB}km²` : '—'}</b>`], ['Points chauds', ok(x.n) ? ent(x.n) : '—']] }));
    const gr = (Mo.grands || []).slice(0, 6).map(x => [html`${x.pres} <span class="fx-ou">· ${x.pays}</span>`, ok(x.km2) ? `${ent(x.km2)}${NB}km²` : '—', ok(x.n) ? ent(x.n) : '—']);
    const ys = sf.ans ? Object.keys(sf.ans).map(Number) : [], tot = sf.total_ans || {}, recA = Object.keys(tot).length ? +Object.entries(tot).reduce((m, x) => x[1] > m[1] ? x : m)[0] : null;
    const cmp = comp || [recA, 2019, an - 1].filter((y, k, t) => y && ys.includes(y) && t.indexOf(y) === k), nomsA = recA ? { [recA]: rg && rg[0] === 1 ? 'ancien record' : 'record' } : {};
    const okC = sf.cumul && sf.moy && sf.ans;
    const cum = b => html`<${Cumul} A=${sf.ans} clim=${sf.moy} y=${sf.cumul} an=${sf.annee || an} comp=${cmp} setComp=${setComp} noms=${nomsA} mob=${mob} big=${b}/>`;
    const souC = mob ? 'Surface brûlée cumulée en France depuis le 1er janvier, en hectares (EFFIS, Copernicus)' : 'Surface brûlée cumulée en France depuis le 1er janvier, en milliers d’hectares (EFFIS, Copernicus)';
    const bars = Object.keys(tot).map(Number).sort((a, b) => a - b).map(a => [a, tot[a]]); if (ok(sf.ha) && !tot[sf.annee || an]) bars.push([sf.annee || an, sf.ha]);
    const hiB = bars.length ? Math.ceil(Math.max(...bars.map(b => b[1])) * 1.05 / 20000) * 20000 : 120000;
    const der = (J.derniers_feux_fr || []).slice(0, 6).map(x => [html`${x.commune} <span class="fx-ou">· ${x.dep}</span>`, x.date ? (mob ? jc(x.date) : jm(x.date)) : '—', ok(x.ha) ? `${ent(x.ha)}${NB}ha` : '—']);
    const derF = (J.derniers_feux_fr || []).slice(0, 6).map(x => ({ nom: x.commune, ou: `· ${x.dep}`, vals: [['Le', x.date ? jm(x.date) : '—'], ['Surface', html`<b>${ok(x.ha) ? `${ent(x.ha)}${NB}ha` : '—'}</b>`]] }));
    const haF = x => !ok(x) ? '—' : x >= 1e6 ? `${fr((x / 1e6).toFixed(1))}${NB}M${NB}ha` : `${ent(x)}${NB}ha`;
    const cmpH = (x, m) => ok(x) && ok(m) && m > 0 ? html`<b style=${`color:${x > m * 1.1 ? ROUGE : x < m * .9 ? '#2563C9' : '#13224A'}`}>${haF(x)}</b>` : haF(x);
    const pays = (S.francophonie || []).filter(x => ok(x.ha)), payF = pays.map(x => ({ nom: x.pays, vals: [[`Brûlé en ${an}`, cmpH(x.ha, x.moy_ha)], ['Moyenne', haF(x.moy_ha)]] })), payT = pays.map(x => [x.pays, cmpH(x.ha, x.moy_ha), haF(x.moy_ha)]);
    const sudF = (S.sud || []).map(x => ({ nom: x.pays, vals: [[`Brûlé en ${an}`, cmpH(x.ha, x.moy_ha)], ['Moyenne', haF(x.moy_ha)]] })), sud = (S.sud || []).map(x => [x.pays, cmpH(x.ha, x.moy_ha), haF(x.moy_ha)]);
    const mois = +(J.date || '').slice(5, 7), mn = J.date ? paris(Date.parse(J.date + 'T12:00:00Z')).m : '';
    const q = [['Qu’est-ce qu’un point chaud ?', 'Un endroit anormalement chaud vu par les satellites VIIRS de la NASA et de la NOAA, qui passent plusieurs fois par jour au-dessus de chaque région. Chaque point couvre environ 375 m de côté. Un même incendie donne souvent plusieurs points ; un point chaud peut aussi être un brûlage agricole ou un feu de jardin. Les sites industriels connus (raffineries, torchères, aciéries) sont écartés en Europe et autour de la Méditerranée. Les nuages et la fumée épaisse peuvent cacher un feu : « aucun point chaud » ne garantit pas qu’il n’y a aucun feu.'],
      ['Comment est calculé le danger ?', 'Avec l’indice forêt-météo canadien (FWI), le même que celui du service européen EFFIS et de la « météo des forêts » de Météo-France : il combine la température, l’humidité de l’air, le vent et la pluie des jours passés et prévus (Open-Meteo), sur une grille de 0,4° (environ 40 km) en France, en Belgique, au Luxembourg et en Suisse, puis il est classé de très faible à extrême avec les seuils d’EFFIS. Sur la carte, chaque département prend la valeur atteinte ou dépassée par un quart de ses points.'],
      ...(j0.niv_max >= 3 && (mois < 6 || mois > 9) ? [[`Pourquoi un danger élevé en ${mn} ?`, 'L’échelle est faite pour l’été méditerranéen : un coup de vent sec sur une végétation sèche suffit à la faire monter, même en hiver.']] : []),
      ['Pourquoi tant de feux en Afrique ?', 'En Afrique au nord de l’équateur, de novembre à mars, c’est la saison sèche : les feux de savane et les brûlis agricoles s’y comptent par dizaines de milliers chaque jour. Au sud de l’équateur, la saison des feux va plutôt de juin à octobre.'],
      ['Que faire en cas de feu ?', 'Appelez les pompiers dès que vous voyez des flammes ou de la fumée : 18 ou 112 en France, 112 en Belgique, au Luxembourg et en Suisse (118 pour les pompiers en Suisse), 911 au Canada. Embellie aide à suivre la situation, mais les consignes officielles des pompiers et des autorités font foi.'],
      ['D’où viennent les données ?', J.sources || 'Prévisions Open-Meteo pour le danger, NASA FIRMS pour les points chauds, EFFIS et GWIS (Copernicus) pour les surfaces brûlées.']];
    const calme = J.saison === 'calme' && !(j0.niv_max >= 3);
    return html`<main class="stp"><div class="st-in">${haut}
      ${okC || chiffres.some(Boolean) ? html`<${StBloc} titre=${`La saison ${sf.annee || an}`} sous=${calme ? `En France, la saison est calme en ce moment : voici le bilan de l’année${sf.semaine ? `, jusqu’à la semaine ${sf.semaine}` : ''}.` : `Depuis le 1er janvier${sf.semaine ? `, jusqu’à la semaine ${sf.semaine}` : ''}`} droite=${okC && html`<button type="button" class="fx-agr" onClick=${() => setPl(true)}>${ICO(AGR, 15)}${mob ? 'Agrandir' : 'Agrandir le graphique'}</button>`}>
          <${StChiffres} items=${chiffres}/>${okC && html`<p class="st-mu" style="margin:16px 0 8px;font-size:13px">${souC}</p>${cum(false)}`}</${StBloc}>` : null}
      ${okC && pl && html`<${SvPlein} titre="La surface brûlée en France, semaine après semaine" close=${() => setPl(false)}><p class="st-mu">${souC}</p>${cum(true)}</${SvPlein}>`}
      <div class="st-2">${degs.length > 0 && html`<${StBloc} titre="Le danger d’incendie, jour par jour" sous=${`Les départements les plus exposés, puis la Belgique, le Luxembourg et la Suisse (indice forêt-météo, ${JSv.length} jours)`}>${mob ? html`<${DepsMob} deps=${degs} JS=${JSv} NIV=${NIV}/>` : html`<div class="fx-tab"><${StTab} tetes=${tj} lignes=${ld}/></div>`}</${StBloc}>`}
        ${gr.length > 0 && html`<${StBloc} titre="Les plus gros foyers du monde" sous=${`Dernières ${Mo.periode || '24 h'}${ok(Mo.n) ? ` · ${ent(Mo.n)} points chauds sur la planète` : ''}`}>${mob ? html`<${Fiches} items=${grF}/>` : html`<${StTab} tetes=${['Près de', 'En feu (env.)', 'Points chauds']} lignes=${gr}/>`}</${StBloc}>`}</div>
      <div class="st-2">${pays.length > 0 && html`<${StBloc} titre="Dans les pays francophones" sous=${`Surface brûlée depuis le 1er janvier, face à la moyenne à la même date (GWIS, Copernicus) · en rouge : plus que d’habitude`}>${mob ? html`<${Fiches} items=${payF}/>` : html`<${StTab} tetes=${['Pays', `Brûlé en ${an}`, 'Moyenne']} lignes=${payT}/>`}</${StBloc}>`}
        ${sud.length > 0 && html`<${StBloc} titre="Hémisphère Sud, la saison des feux" sous="Surface brûlée depuis le 1er janvier, face à la moyenne (GWIS, Copernicus)">${mob ? html`<${Fiches} items=${sudF}/>` : html`<${StTab} tetes=${['Pays', `Brûlé en ${an}`, 'Moyenne']} lignes=${sud}/>`}</${StBloc}>`}</div>
      <div class="st-2">${bars.length > 3 && html`<${StBloc} titre=${`La France, chaque année depuis ${bars[0][0]}`} sous=${`Surface brûlée sur l’année, en milliers d’hectares${sf.semaine ? ` ; ${sf.annee || an} jusqu’à la semaine ${sf.semaine}` : ''}`}>
          <${BarresAn} data=${bars} mob=${mob} lo=${0} hi=${hiB} pas=${20000} fmt=${(x, ax) => ax ? ent(x / 1000) : `${ent(x)}${NB}ha`} coul=${(a, x) => a === (sf.annee || an) ? SV_26 : pal(OC_STR, (-.42 + .9 * (x - 1e4) / 9e4) / .45)}/></${StBloc}>`}
        ${der.length > 0 && html`<${StBloc} titre="Derniers feux cartographiés en France" sous="Feux relevés par EFFIS sur images satellites">${mob ? html`<${Fiches} items=${derF}/>` : html`<${StTab} tetes=${['Commune', 'Date', 'Surface']} lignes=${der}/>`}</${StBloc}>`}</div>
      <${StComp} q=${q}/>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
