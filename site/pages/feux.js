// page « Feux de forêt » (#feux) : données de la branche feux (d/feux/jour.json)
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

  return function Feux() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [zone, setZone] = useState('france'), [feux, setFeux] = useState(false), [rep, setRep] = useState(false), [jr, setJr] = useState(0), [comp, setComp] = useState(null), [pl, setPl] = useState(false);
    useEffect(() => { const t0 = document.title; document.title = 'Feux de forêt · Embellie'; document.body.classList.add('ocean'); E.charge('feux').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des feux de forêt ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des feux de forêt…</p></main>`;
    const F = J.france || {}, Mo = J.monde || {}, Eu = J.europe || {}, S = J.surfaces || {}, sf = S.france || {}, CL = J.classes || [], NIV = Object.fromEntries(CL.map(c => [c.niv, c]));
    const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('feux', f) + v, an = +(J.date || '2026').slice(0, 4);
    const JS = (F.jours || []).filter(Boolean), j0 = JS[0] || {}, ij = Math.min(jr, Math.max(0, JS.length - 1));
    const Z = { france: F.carte ? F : null, europe: Eu.carte ? Eu : null, monde: Mo.carte ? Mo : null }, id = Z[zone] ? zone : 'france', z = Z[id] || {};
    const fr0 = id === 'france', danger = fr0 && !feux;
    const src = fr0 ? (feux ? F.carte : (JS[ij] && JS[ij].carte) || F.carte) : z.carte, hd = fr0 ? (src === F.carte && F.carte_hd ? F.carte_hd : null) : z.carte_hd;
    const ratio = z.taille ? z.taille[1] / z.taille[0] : 1;
    // repères : feux de France (points sans étiquette), grands feux du monde, note du jour
    const pc = e => ok(e.x) && ok(e.y);
    let pts = [];
    if (fr0 && feux) pts = (F.feux || []).filter(pc).map(e => ({ nom: e.pres || '', x: e.x * 100, y: e.y * 100, c: '#F08A3C' }));
    if (id === 'monde' && rep) pts = (Mo.grands || []).filter(pc).slice(0, 4).map(e => ({ nom: e.pres, x: e.x * 100, y: e.y * 100, txt: ok(e.km2) ? `${ent(e.km2)}${NB}km²` : '', c: '#F08A3C' }));
    const u = J.une, nt = rep && fr0 && u && u.note && u.carte === 'france' && pc(u) && (feux || ij === 0) ? { x: u.x * 100, y: u.y * 100, txt: u.note } : null;
    const leg = danger ? html`<div class="fx-lg">${CL.map(c => html`<span><i style=${`background:${c.c}`}></i>${MAJ(c.nom)}</span>`)}</div>`
      : html`<span><i class="fx-pt"></i>${id === 'france' ? `${ent(F.feux_n || 0)} feux repérés en 24 h` : id === 'europe' ? `${ent(Eu.n || 0)} feux repérés en 24 h` : `${ent(Mo.n || 0)} feux repérés en 24 h`}</span>`;
    const toggles = fr0 ? [{ lab: 'Feux repérés', on: feux, set: setFeux }, ...(u && u.carte === 'france' ? [{ lab: 'Repères du jour', on: rep, set: setRep }] : [])] : id === 'monde' && (Mo.grands || []).length ? [{ lab: 'Repères du jour', on: rep, set: setRep }] : [];
    const NZ = { france: 'France', europe: 'Europe', monde: 'Monde' };
    const menu = html`<${StMenu} mob=${mob} groupes=${[{ t: 'Zone', items: Object.keys(Z).filter(k => Z[k]).map(k => ({ lab: NZ[k], on: k === id, set: () => { setZone(k); setRep(false); } })) },
      { t: 'Carte', fort: true, items: fr0 ? [{ lab: 'Danger d’incendie', on: !feux, set: () => setFeux(false) }, { lab: 'Feux repérés (24 h)', on: feux, set: () => setFeux(true) }] : [{ lab: 'Feux repérés (24 h)', on: true, set: () => {} }] }]}/>`;
    const jlab = JS[ij] ? JS[ij].nom.toLowerCase() : '';
    const alt = danger ? `Carte de France du danger d’incendie, ${jlab}` : `Carte des feux repérés par satellite en 24 h, ${NZ[id]}`;
    const x0 = (Mo.grands || []).filter(pc).slice(0, 4).reduce((m, e, k, t) => m + e.x / t.length, 0) || .5; // le monde sur mobile : centré sur les grands feux du jour
    const carte = html`<div class=${(danger && JS.length > 1 ? 'fx-cw' : '') + (fr0 && feux ? ' fx-feux' : '')}><${StCarte} key=${id} recadre=${recadre(id === 'monde' ? x0 : .5, ratio)} src=${url(src)} srcHd=${hd ? url(hd) : null} ratio=${ratio} mob=${mob} maxH=${id === 'monde' ? 520 : 680} titre=${danger ? 'Danger d’incendie' : 'Feux repérés en 24 h'}
        alt=${alt} toggles=${toggles} points=${pts} note=${nt} leg=${leg}/>
      ${danger && JS.length > 1 ? html`<div class="fx-js" role="group" aria-label="Jour affiché">${JS.map((d, k) => html`<button type="button" class="fx-j" aria-pressed=${k === ij} onClick=${() => setJr(k)}>${mob ? (k === 0 ? 'Auj.' : d.nom.slice(0, 3) + '.') : d.nom}<i style=${`background:${(NIV[d.niv_max] || {}).c || '#ccc'}`}></i></button>`)}</div>` : null}</div>`;
    const n0 = NIV[j0.niv_max] || {}, rg = sf.rang && sf.rang[0] ? sf.rang : null;
    const chiffres = [ok(j0.niv_max) && { l: 'Danger le plus fort aujourd’hui', v: MAJ(n0.nom || '—'), c: j0.niv_max >= 3 ? n0.c : null, s: j0.dep_max },
      ok(j0.n_eleve) && { l: 'Départements en danger élevé ou plus', v: String(j0.n_eleve), s: ok(j0.n_modere) ? `et ${j0.n_modere} en danger modéré` : '' },
      ok(F.feux_n) && { l: 'Feux repérés en France', v: String(F.feux_n), s: `par satellite, dernières 24 h${ok(F.sources_fixes) ? ` (${F.sources_fixes} sites industriels écartés)` : ''}` },
      ok(sf.ha) && { l: `Surface brûlée en ${sf.annee || an}`, v: `${ent(sf.ha)}${NB}ha`, c: ok(sf.moy_ha) && sf.ha > sf.moy_ha ? ROUGE : null, s: html`${ok(sf.moy_ha) ? `moyenne ${ent(sf.moy_ha)} ha` : ''}${rg ? html` · ${stOrd(rg[0])} sur ${rg[1]} ans` : ''}` },
      F.secheresse && ok(F.secheresse.dc_moy) && { l: 'Sécheresse des sols', v: String(F.secheresse.dc_moy), s: `${F.secheresse.mot || ''} (indice DC moyen)` }];
    // départements : les plus exposés aujourd'hui, 7 jours
    const deps = (F.deps || []).filter(d => d.fwi && ok(d.fwi[0])).slice().sort((a, b) => b.fwi[0] - a.fwi[0]).slice(0, 8);
    const tj = ['Département', ...JS.map((d, k) => k > 1 ? d.nom.slice(0, 3) + '.' : mob && k === 0 ? 'Auj.' : d.nom)];
    const ld = deps.map(d => [mob ? d.nom : html`${d.nom} <span class="fx-ou">(${d.code})</span>`, ...JS.map((_, k) => { const n = d.niv && d.niv[k], c = NIV[n]; return c ? html`<i class="fx-c" style=${`background:${c.c}`} title=${`${MAJ(c.nom)}${ok(d.fwi[k]) ? ` · FWI ${fr((+d.fwi[k]).toFixed(1))}` : ''}`}></i>` : ''; })]);
    const grF = (Mo.grands || []).slice(0, 6).map(x => ({ nom: x.pres, ou: `· ${x.pays}`, vals: [['En feu (env.)', html`<b>${ok(x.km2) ? `${ent(x.km2)}${NB}km²` : '—'}</b>`], ['Points chauds', ok(x.n) ? ent(x.n) : '—']] }));
    const gr = (Mo.grands || []).slice(0, 6).map(x => [html`${x.pres} <span class="fx-ou">· ${x.pays}</span>`, ok(x.km2) ? `${ent(x.km2)}${NB}km²` : '—', ok(x.n) ? ent(x.n) : '—']);
    // cumul
    const ys = sf.ans ? Object.keys(sf.ans).map(Number) : [], tot = sf.total_ans || {}, recA = Object.keys(tot).length ? +Object.entries(tot).reduce((m, x) => x[1] > m[1] ? x : m)[0] : null;
    const cmp = comp || [recA, 2019, an - 1].filter((y, k, t) => y && ys.includes(y) && t.indexOf(y) === k), nomsA = recA ? { [recA]: rg && rg[0] === 1 ? 'ancien record' : 'record' } : {};
    const okC = sf.cumul && sf.moy && sf.ans;
    const cum = b => html`<${Cumul} A=${sf.ans} clim=${sf.moy} y=${sf.cumul} an=${sf.annee || an} comp=${cmp} setComp=${setComp} noms=${nomsA} mob=${mob} big=${b}/>`;
    const souC = mob ? 'Surface brûlée cumulée depuis le 1er janvier, en hectares (EFFIS, Copernicus)' : 'Surface brûlée cumulée depuis le 1er janvier, en milliers d’hectares (EFFIS, Copernicus)';
    const bars = Object.keys(tot).map(Number).sort((a, b) => a - b).map(a => [a, tot[a]]); if (ok(sf.ha) && !tot[sf.annee || an]) bars.push([sf.annee || an, sf.ha]);
    const hiB = bars.length ? Math.ceil(Math.max(...bars.map(b => b[1])) * 1.05 / 20000) * 20000 : 120000;
    const der = (J.derniers_feux_fr || []).slice(0, 6).map(x => [html`${x.commune} <span class="fx-ou">· ${x.dep}</span>`, x.date ? (mob ? jc(x.date) : jm(x.date)) : '—', ok(x.ha) ? `${ent(x.ha)}${NB}ha` : '—']);
    const derF = (J.derniers_feux_fr || []).slice(0, 6).map(x => ({ nom: x.commune, ou: `· ${x.dep}`, vals: [['Le', x.date ? jm(x.date) : '—'], ['Surface', html`<b>${ok(x.ha) ? `${ent(x.ha)}${NB}ha` : '—'}</b>`]] }));
    const sudF = (S.sud || []).map(x => ({ nom: x.pays, vals: [[`Brûlé en ${an}`, html`<b>${ok(x.ha) ? `${fr((x.ha / 1e6).toFixed(1))}${NB}M${NB}ha` : '—'}</b>`], ['Moyenne', ok(x.moy_ha) ? `${fr((x.moy_ha / 1e6).toFixed(1))}${NB}M${NB}ha` : '—']] }));
    const sud = (S.sud || []).map(x => [x.pays, ok(x.ha) ? `${fr((x.ha / 1e6).toFixed(1))}${NB}M${NB}ha` : '—', ok(x.moy_ha) ? `${fr((x.moy_ha / 1e6).toFixed(1))}${NB}M${NB}ha` : '—']);
    const mois = +(J.date || '').slice(5, 7), mn = J.date ? paris(Date.parse(J.date + 'T12:00:00Z')).m : '';
    const q = [['Comment est calculé le danger ?', 'Avec l’indice forêt-météo canadien (FWI), à partir de la température, de l’humidité, du vent et de la pluie prévus, puis classé comme le fait le service européen EFFIS.'],
      ...(j0.niv_max >= 3 && (mois < 6 || mois > 9) ? [[`Pourquoi un danger élevé en ${mn} ?`, 'L’échelle est faite pour l’été méditerranéen : un coup de tramontane sur une végétation sèche suffit à la faire monter, même en hiver.']] : []),
      ['Qu’est-ce qu’un feu repéré ?', 'Un point anormalement chaud vu par satellite (NASA FIRMS). Les sites industriels connus, comme les raffineries, sont écartés.'],
      ['D’où viennent les données ?', 'Prévisions Open-Meteo pour le danger, NASA FIRMS pour les feux, EFFIS et GWIS (Copernicus) pour les surfaces brûlées.']];
    const jd = J.date ? paris(Date.parse(J.date + 'T12:00:00Z')) : null;
    return html`<main class="stp"><div class="st-in">
      <div class="st-hd"><h1>Feux de forêt</h1><p class="st-mu">Danger d’incendie et feux en cours · calculé le ${jd ? `${jd.j} ${jm(J.date)} ${an}` : '—'}</p></div>
      <div class="st-top st-topb">${menu}<div class="st-cbox">${carte}</div><aside class="st-side"><${StChiffres} col=${!mob} items=${chiffres}/></aside></div>
      <div class="st-2">${deps.length > 0 && html`<${StBloc} titre="Les départements les plus exposés" sous=${`Danger d’incendie prévu sur ${JS.length} jours (indice forêt-météo)`}>${mob ? html`<${DepsMob} deps=${deps} JS=${JS} NIV=${NIV}/>` : html`<div class="fx-tab"><${StTab} tetes=${tj} lignes=${ld}/></div>`}</${StBloc}>`}
        ${gr.length > 0 && html`<${StBloc} titre="Les grands feux du monde" sous=${`Dernières ${Mo.periode || '24 h'}${ok(Mo.n) ? ` · ${ent(Mo.n)} feux repérés sur la planète` : ''}`}>${mob ? html`<${Fiches} items=${grF}/>` : html`<${StTab} tetes=${['Près de', 'Surface en feu (env.)', 'Points chauds']} lignes=${gr}/>`}</${StBloc}>`}</div>
      ${okC && html`<${StBloc} titre="La surface brûlée en France, semaine après semaine" sous=${souC} droite=${html`<button type="button" class="fx-agr" onClick=${() => setPl(true)}>${ICO(AGR, 15)}${mob ? 'Agrandir' : 'Agrandir le graphique'}</button>`}>${cum(false)}</${StBloc}>`}
      ${okC && pl && html`<${SvPlein} titre="La surface brûlée en France, semaine après semaine" close=${() => setPl(false)}><p class="st-mu">${souC}</p>${cum(true)}</${SvPlein}>`}
      <div class="st-2">${bars.length > 3 && html`<${StBloc} titre=${`Chaque année depuis ${bars[0][0]}`} sous=${`Surface brûlée en France sur l’année, en milliers d’hectares${sf.semaine ? ` ; ${sf.annee || an} jusqu’à la semaine ${sf.semaine}` : ''}`}>
          <${BarresAn} data=${bars} mob=${mob} lo=${0} hi=${hiB} pas=${20000} fmt=${(x, ax) => ax ? ent(x / 1000) : `${ent(x)}${NB}ha`} coul=${(a, x) => a === (sf.annee || an) ? SV_26 : pal(OC_STR, (-.42 + .9 * (x - 1e4) / 9e4) / .45)}/></${StBloc}>`}
        ${der.length > 0 && html`<${StBloc} titre="Derniers feux cartographiés en France" sous="Feux d’au moins 1 ha relevés par EFFIS sur images satellites">${mob ? html`<${Fiches} items=${derF}/>` : html`<${StTab} tetes=${['Commune', 'Date', 'Surface']} lignes=${der}/>`}</${StBloc}>`}</div>
      <div class="st-2">${sud.length > 0 && html`<${StBloc} titre="Hémisphère Sud, la saison des feux" sous="Surfaces brûlées de l’année (GWIS, Copernicus)">${mob ? html`<${Fiches} items=${sudF}/>` : html`<${StTab} tetes=${['Pays', `Brûlé en ${an}`, 'Moyenne']} lignes=${sud}/>`}</${StBloc}>`}
        <${StComp} q=${q}/></div>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
