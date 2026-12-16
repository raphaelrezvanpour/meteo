// page de suivi « Sable du Sahara » (#sable), sur le modèle de la page Cyclones (disposition B) : données de la branche sable,
// d/sable/jour.json (léger, aussi lu par l'accueil), bilan.json (365 derniers jours par région), grille.png et pluie.json (ville choisie), fond et calques de la carte
(window.EMB_PAGES = window.EMB_PAGES || {}).sable = E => {
  const { html, useState, useEffect, useRef, NB, fr, paris, useMob, StChiffres, StBloc, StTab, StComp, SvPlein, useLecture, Bulle } = E;
  const cl = E.cl || ((v, a, b) => Math.max(a, Math.min(b, v)));
  const ok = v => v != null && v !== '' && isFinite(v);
  const INK = '#13224A', MU = '#5B6680', SABLE = '#C77A2B', CLAIR = '#E7D9C6';
  const ent = v => ok(v) ? Math.round(+v).toLocaleString('fr-FR') : '—', ug = v => ok(v) ? `${ent(v)}${NB}µg/m³` : '—';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOISC = { janvier: 'janv.', février: 'févr.', avril: 'avr.', juillet: 'juil.', septembre: 'sept.', octobre: 'oct.', novembre: 'nov.', décembre: 'déc.' };
  const jc = s => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${+m[3] === 1 ? '1er' : +m[3]} ${MOIS[+m[2] - 1]}` : ''; };
  const pt = s => Date.parse(String(s).replace(/T(\d\d)Z$/, 'T$1:00:00Z'));
  const isoP = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });   // AAAA-MM-JJ, heure de Paris
  const M1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const dkm = (a, b, c, d) => { const R = Math.PI / 180, x = (d - b) * R * Math.cos((a + c) / 2 * R), y = (c - a) * R; return 6371 * Math.hypot(x, y); };
  // niveaux (µg/m³ de poussières près du sol, sur une heure), les mêmes que le calcul (outils/sable.py)
  const NIV = [[200, 'épisode fort', '#C25A22', '#fff'], [100, 'épisode marqué', '#E08A2E', '#fff'], [50, 'sable bien présent', '#EFB54B', INK], [20, 'un peu de sable', '#F4D277', INK], [-1, 'pas de sable', '#E9E5DD', MU]];
  const nivDe = v => ok(v) ? NIV.find(n => v >= n[0]) : null;
  const Niv = ({ v, n }) => { const x = n ? NIV.find(k => k[1] === n) : nivDe(v); return x ? html`<span class="st-niv" style=${`background:${x[2]};color:${x[3]}`}>${x[1]}</span>` : '—'; };
  // couleur des repères sur la carte (fond sombre) : celle des calques (zone.legende), sinon gris
  const coulCarte = (v, L) => { if (!ok(v) || v < 20) return '#8FA3C0'; let c = L[0] ? L[0].c : '#F6D06A'; for (const l of L) if (v >= l.v) c = l.c; return c; };
  // un moment, dit simplement (heure de Paris) : « en ce moment », « ce soir », « demain », « jeudi »
  const quand = (ms, now) => { const dj = Math.round((Date.parse(isoP(ms)) - Date.parse(isoP(now))) / 864e5), h = paris(ms).h;
    if (Math.abs(ms - now) < 1.6 * 36e5) return 'en ce moment';
    if (dj <= 0) return h < 6 ? 'cette nuit' : h < 12 ? 'ce matin' : h < 18 ? 'cet après-midi' : 'ce soir';
    if (dj === 1) return h < 6 ? 'cette nuit' : 'demain'; return paris(ms).j; };
  const labSable = v => v >= 200 ? 'épisode de sable fort' : v >= 100 ? 'épisode de sable marqué' : v >= 50 ? 'sable bien présent' : 'voile de sable';

  const CSS = `.sb3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.sb3-map{position:relative;overflow:hidden;background:#1A2A45}
.sb3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.sb3-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.sb3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.sb3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;max-width:100%}.sb3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.sb3-top{position:absolute;z-index:2;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start}.sb3-top>*{pointer-events:auto}
.sb3-d .sb3-top{left:max(24px,calc((100vw - 1240px)/2));top:22px;right:470px;gap:14px}
.sb3-m .sb3-top{left:14px;right:14px;top:10px;gap:3px}.sb3-m .sb3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.sb3-m .sb3-ti h1{font-size:22px;line-height:1.15}.sb3-m .sb3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.sb3-m .sb3-gr{height:120px}
.sb3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.sb3-un.sb3-unl{white-space:normal}.sb3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}
.sb3-p1{background:#F6A54C!important}.sb3-p2{background:#E5612A!important}.sb3-pg{background:#8FA3C0!important}
.sb3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.sb3-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#58C4A4}
.sb3-sw{display:flex;gap:8px;flex-wrap:wrap}.sb3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.sb3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.sb3-sw button:disabled{opacity:.6;cursor:default}.sb3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.sb3-sw button[aria-pressed=true] em{color:#5B6680}
.sb3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.sb3-bas::-webkit-scrollbar{display:none}.sb3-m .sb3-sw{flex-wrap:nowrap}.sb3-m .sb3-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.sb3-ws{position:absolute;inset:0;overflow:hidden}.sb3-bul{position:absolute;z-index:4;pointer-events:none;background:rgba(10,20,40,.88);color:#fff;border-radius:8px;padding:6px 10px;font-size:13px;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.3)}.sb3-bul span{color:#F4D277;margin-left:4px}.sb3-bul[hidden]{display:none}.sb3-bord{position:absolute;pointer-events:none;box-shadow:0 0 0 400px #1A2A45;background:linear-gradient(90deg,#1A2A45 0,rgba(26,42,69,0) 50px,rgba(26,42,69,0) calc(100% - 70px),#1A2A45 100%)}.sb3-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none;pointer-events:none}.sb3-cq{transition:opacity .45s linear}
.sb3-mk{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;pointer-events:none}.sb3-mk i{display:block;width:10px;height:10px;border-radius:50%;border:1.5px solid rgba(255,255,255,.9);box-shadow:0 0 0 3px rgba(8,16,33,.35)}.sb3-mk>span{position:absolute;white-space:nowrap;background:rgba(14,26,51,.84);color:#fff;border-radius:7px;padding:2px 7px;font:600 12px Geist,system-ui,sans-serif}.sb3-mk em{font-style:normal;font-weight:500;color:#C8D2E2}
.sb3-mk.sb3-moi i{width:16px;height:16px;border:3px solid #fff;box-shadow:0 0 0 5px rgba(255,255,255,.22)}.sb3-mk.sb3-moi>span{font-size:13px;background:#fff;color:#13224A}.sb3-mk.sb3-moi em{color:#5B6680}
.sb3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.sb3-ge:active{cursor:grabbing}
.sb3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.sb3-ob,.sb3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.sb3-ob{width:36px;padding:0}.sb3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.sb3-ob:hover,.sb3-ens:hover{background:rgba(25,40,70,.92)}.sb3-ob[aria-pressed=false]{opacity:.75}
.sb3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.sb3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.sb3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:380px;max-height:calc(100% - 76px);z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.sb3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:6px 22px;align-items:center;min-height:38px;padding:8px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px}.sb3-sb b{color:#fff;font-weight:600}.sb3-sbl{margin-left:auto}
.sb3-sb .sb3-sw{gap:6px}.sb3-sb .sb3-sw button{height:30px;padding:0 11px;font-size:13px;background:rgba(255,255,255,.06)}.sb3-sb .sb3-sw button[aria-pressed=true]{background:#fff}
.sb3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.sb3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.sb3-lg{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sb3-lgr{display:flex}.sb3-lgr span{display:flex;flex-direction:column;align-items:center;gap:2px;width:30px;font-size:10.5px}.sb3-lgr i{display:block;width:100%;height:7px}
.sb3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.4}.sb3-lgm .sb3-lgr span{color:#5B6680}
.sb3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.sb3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.sb3-nm h2{margin:0;font:700 30px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.sb3-nm p{margin:5px 0 0;font-size:15px;line-height:1.4;color:#13224A}
.sb3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.sb3-vx{color:#8A4B00;font-weight:600}
.sb3-ep{margin:0;padding:0;list-style:none}.sb3-ep li{border-top:1px solid #E6E2DA;padding:9px 0}.sb3-ep button{all:unset;cursor:pointer;display:block;width:100%}.sb3-ep b{font-size:14.5px}.sb3-ep span{display:block;font-size:13px;color:#5B6680;line-height:1.4;margin-top:2px}
.sb3-bd{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700;margin-left:7px;vertical-align:1px}.sb3-b1{background:#FDE3E0;color:#A5180B}.sb3-b0{background:#FFF0DB;color:#8A4B00}
.sb3-cm{font-size:13px;color:#5B6680;line-height:1.45;margin:0}.sb3-mn{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.4;background:#EEF3FA;color:#2563C9}.sb3-mn b{display:block}.sb3-mn span{color:#13224A}
.sb3-se svg{display:block;overflow:visible}
.sb3-rg{display:flex;flex-wrap:wrap;gap:6px}.sb3-rg button{display:inline-flex;align-items:center;gap:6px;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.sb3-rg button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}.sb3-rg i{display:block;width:8px;height:8px;border-radius:50%;background:#E5612A}
.sb3-g svg{display:block;max-width:none;-webkit-user-select:none;user-select:none}.sb3-agr{display:inline-flex;align-items:center;gap:6px;border:1px solid #E6E2DA;background:#fff;color:#13224A;border-radius:8px;padding:6px 10px;font:600 12.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.sb3-ou2{color:#5B6680;font-weight:400}.sb3-t .st-tab td.st-l:not(:first-child),.sb3-t .st-tab th.st-l:not(:first-child){padding-left:16px}
@media (max-width:899px){.sb3-fi{padding:12px 16px 14px}.sb3-nm h2{font-size:25px}.sb3-full{margin-left:-10px;margin-right:-10px}}`;
  const css = () => { if (!document.getElementById('css-sable3')) { const s = document.createElement('style'); s.id = 'css-sable3'; s.textContent = CSS; document.head.appendChild(s); } };
  const useW = () => { const r = useRef(null); return [r, E.useW(r)]; };

  // ---------- déplacement et zoom de la carte : même code et mêmes gestes que la page Cyclones (Geste) ----------
  // vue v = { s : zoom, x, y : décalage en px } ; téléphone : un doigt déplace à l'horizontale et la page défile à la verticale tant qu'on n'a pas zoomé,
  // deux doigts zooment ; une fois zoomé, un doigt déplace dans tous les sens ; ordinateur : glisser, Ctrl + molette ou pincement du pavé, boutons − et + ;
  // double toucher ou double clic : zoom ×2 ; « Vue d'ensemble » revient au départ ; extra : boutons ajoutés aux outils (repères)
  const PINCE = 'emb-sb-pince';
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra, maj }) {
    const [v, setV] = useState(() => borne(v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; setV(b); return; } if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; setV(vr.current); }); };
    if (maj) maj.current = () => setV({ ...vr.current });   // redessine la carte seule (lecture de l'animation : repères à l'heure du pas)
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
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="sb3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="sb3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="sb3-ou" style=${outils}>${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}${extra}
        ${libre ? html`<button type="button" class="sb3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="sb3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="sb3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // ---------- la ville choisie : série de poussières là où elle est ----------
  // grille.png (calcul) : une ligne par point de grille, une colonne par pas de 3 h ; rouge = poussières (v = 5 × (2^(c/32) − 1)), vert = épaisseur optique × 100, 255 = rien
  const GRILLES = {};
  const chargeGrille = (src, n_t, n) => GRILLES[src] || (GRILLES[src] = new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = n_t; c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); res(g.getImageData(0, 0, n_t, n).data); } catch (e) { rej(e); } };
    im.onerror = () => { delete GRILLES[src]; rej(new Error('grille.png')); }; im.src = src; }));
  // poussières et épaisseur optique à (la, lo) : moyenne pondérée des 4 points de grille voisins (ceux qui ont une valeur)
  const auPoint = (gr, px, la, lo) => { const fi = (la - gr.lat0) / gr.pas, fj = (lo - gr.lon0) / gr.pas; if (fi < 0 || fj < 0 || fi > gr.n_lat - 1 || fj > gr.n_lon - 1) return null;
    const i0 = Math.min(gr.n_lat - 2, Math.floor(fi)), j0 = Math.min(gr.n_lon - 2, Math.floor(fj)), a = fi - i0, b = fj - j0, W4 = [[i0, j0, (1 - a) * (1 - b)], [i0 + 1, j0, a * (1 - b)], [i0, j0 + 1, (1 - a) * b], [i0 + 1, j0 + 1, a * b]], t0 = pt(gr.t0);
    return Array.from({ length: gr.n_t }, (_, k) => { let sv = 0, wv = 0, sa = 0, wa = 0;
      for (const [i, j, w] of W4) { const o = ((i * gr.n_lon + j) * gr.n_t + k) * 4, r = px[o], g = px[o + 1]; if (r !== 255) { sv += w * 5 * (Math.pow(2, r / 32) - 1); wv += w; } if (g !== 255) { sa += w * g / 100; wa += w; } }
      return { t: t0 + k * gr.pas_h * 36e5, v: wv > .05 ? sv / wv : null, a: wa > .05 ? sa / wa : null }; }); };
  // pluie sur 3 h au point de la grille de pluie le plus proche (moins de 250 km), en mm
  const pluieAu = (P, la, lo) => { if (!P || !P.points) return null; let bi = -1, bd = 250; P.points.forEach(([a, b], i) => { const d = dkm(la, lo, a, b); if (d < bd) { bd = d; bi = i; } });
    if (bi < 0) return null; const t0 = pt(P.t0); return (P.r[bi] || []).map((x, k) => ({ t: t0 + k * P.pas_h * 36e5, r: x == null ? null : x / 10 })); };

  // la phrase de la ville : « Grenoble : pas de sable prévu ces 4 prochains jours » ; « Grenoble : voile de sable jeudi, pluies salissantes possibles »
  function focusVille(c, J, px, P, now) {
    const Z = J.zone || {}, meme = (J.villes || []).find(v => v.id === c.id), ref = meme ? { v: { ...meme, fr: true }, d: 0 }
      : [...(J.villes || []).filter(v => ok(v.la)).map(v => ({ ...v, fr: true })), ...(J.reperes || [])].map(v => ({ v, d: dkm(c.la, c.lo, v.la, v.lo) })).sort((a, b) => a.d - b.d)[0];
    let S = null, src = '', boue = null, boueInc = false;
    if (ref && ref.d <= 30) {   // une ville suivie tout près : sa propre série (point CAMS exact, pluie d'AROME pour les villes de France)
      const v = ref.v, t0 = v.fr ? pt(J.maintenant) : pt((Z.pas3 || {}).t0 || J.maintenant);
      S = (v.s3h || []).map((x, k) => ({ t: t0 + k * 3 * 36e5, v: x }));
      if (v.fr && ok(v.maintenant)) S[0] = { t: pt(J.maintenant), v: v.maintenant };
      boue = v.boue ? pt(v.boue.t) : null; boueInc = !!v.boue_inconnue; src = ref.d < 3 ? `point de ${v.nom}` : `point de ${v.nom}, à ${Math.round(ref.d)} km`;
    } else if (px && Z.grille) {
      S = auPoint(Z.grille, px, c.la, c.lo); src = 'points de grille voisins (tous les 1,5°)';
      const R = pluieAu(P, c.la, c.lo); boueInc = !R || (J.erreurs || []).includes('pluie');
      if (S && R) { const ir = new Map(R.map(x => [x.t, x.r])); const b = S.find(p => p.t >= now - 1.6 * 36e5 && (ir.get(p.t) || 0) >= 1.5 && ((p.v || 0) >= 30 || (p.a || 0) >= .4)); boue = b ? b.t : null; }
    }
    if (!S) return { ok: false, phrase: `${c.nom} : prévision indisponible`, src };
    const fut = S.filter(p => p.t >= now - 1.6 * 36e5 && ok(p.v));
    if (!fut.length) return { ok: false, phrase: `${c.nom} : prévision indisponible`, src, S };
    const nJ = Math.max(1, Math.floor((fut[fut.length - 1].t - now) / 864e5 + .3)), vmax = Math.max(...fut.map(p => p.v));
    let txt;
    if (vmax < 20) txt = nJ > 1 ? `pas de sable prévu ces ${nJ} prochains jours` : 'pas de sable prévu d’ici demain';
    else { const iA = fut.findIndex(p => p.v >= 20), iP = fut.reduce((m, p, k) => p.v > fut[m].v ? k : m, 0), A = fut[iA], Pk = fut[iP], qa = quand(A.t, now), qp = quand(Pk.t, now);
      if (iA === 0) { txt = `${labSable(A.v)} en ce moment`; if (labSable(Pk.v) !== labSable(A.v)) txt += `, ${labSable(Pk.v)} ${qp}`;
        else { const iF = fut.findIndex((p, k) => k > 0 && p.v < 20); if (iF > 0) txt += ` jusqu’à ${quand(fut[iF].t, now).replace(/^en ce moment$/, 'bientôt')}`; } }
      else txt = qa === qp || labSable(Pk.v) === labSable(A.v) ? `${labSable(Pk.v)} ${qa}` : `${labSable(A.v)} ${qa}, ${labSable(Pk.v)} ${qp}`;
      if (boue) { const qb = quand(boue, now); txt += qb === qa ? ', pluies salissantes possibles' : `, pluies salissantes possibles ${qb}`; } }
    return { ok: true, phrase: `${c.nom} : ${txt}`, txt, S, fut, vmax, src, boue, boueInc, nJ };
  }

  // petite série de la ville (fiche) : une barre par pas de 3 h, couleur du niveau ; jours en dessous ; lecture au doigt
  function SerieVille({ S, now }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), D = (S || []).filter(p => p.t >= now - 3 * 36e5); if (D.length < 2) return null;
    const W = Math.max(240, W0 || 0), H = 92, T = 16, B = 18, n = D.length, bw = W / n, top = Math.max(60, ...D.map(p => p.v || 0)) * 1.1, Y = v => T + (H - T - B) * (1 - v / top);
    const hv = hx == null ? null : cl(Math.floor(hx / bw), 0, n - 1), jours = [];
    D.forEach((p, k) => { const q = paris(p.t); if (q.h >= 12 && q.h < 15) jours.push({ x: (k + .5) * bw, t: `${q.j.slice(0, 3)}.` }); });
    const iP = D.reduce((m, p, k) => (p.v || 0) > (D[m].v || 0) ? k : m, 0);
    return html`<div class="sb3-se" ref=${r}><svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Poussières prévues toutes les 3 heures, jusqu’à ${ug(D[iP].v)}`} ...${lec}>
      ${[20, 50, 100].filter(v => v < top).map(v => html`<line x1="0" x2=${W} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3" stroke-dasharray=${v === 50 ? '4 3' : null}/>`)}
      ${D.map((p, k) => ok(p.v) && p.v > 0 && html`<rect x=${k * bw + .5} y=${Y(p.v)} width=${Math.max(1, bw - 1)} height=${Math.max(1, Y(0) - Y(p.v))} rx="1" fill=${(nivDe(p.v) || NIV[4])[2]} opacity=${hv == null || hv === k ? 1 : .6}/>`)}
      <line x1="0" x2=${W} y1=${Y(0)} y2=${Y(0)} stroke="#D8D2C6"/>
      ${jours.map(j => html`<text x=${j.x} y=${H - 4} text-anchor="middle" font-size="11" fill="#5D6578">${j.t}</text>`)}
      ${(D[iP].v || 0) >= 20 && hv == null && html`<text x=${cl((iP + .5) * bw, 24, W - 24)} y=${Y(D[iP].v) - 4} text-anchor="middle" font-size="11" font-weight="700" fill=${INK}>${ent(D[iP].v)}</text>`}
      ${hv != null && html`<${Bulle} x=${(hv + .5) * bw} W=${W} T=${0} H=${H - B} titre=${`${M1(paris(D[hv].t).j)} ${paris(D[hv].t).h}${NB}h`} lignes=${[['', (nivDe(D[hv].v) || NIV[4])[2], ug(D[hv].v)]]}/>`}
    </svg></div>`;
  }

  // les prochains jours d'une région : maximum des villes (trait fin) et moyenne (trait épais), en µg/m³
  function Prevision({ t0, pas, moy, max, seuil, mob, labMoy, labMax }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), n = (moy || max).length; if (n < 2) return null;
    const W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .7)) : 200, L = mob ? 4 : 40, R = mob ? 8 : 12, T = mob ? 22 : 12, B = 26, fs = mob ? 12 : 11;
    const top = Math.max(...max.filter(ok), 0), hi = Math.max(seuil * 1.6, 100, top * 1.15), X = k => L + k / (n - 1) * (W - L - R), Y = v => T + (hi - v) / hi * (H - T - B);
    const path = v => 'M' + v.map((u, k) => ok(u) ? `${X(k).toFixed(1)} ${Y(u).toFixed(1)}` : null).filter(Boolean).join(' L');
    const gr = (E.ticks ? E.ticks(4, 0, hi) : [0, 50, 100]).filter(v => v <= hi), mq = [], jl = [], hv = hx == null ? null : cl(Math.round((hx - L) / (W - L - R) * (n - 1)), 0, n - 1);
    for (let k = 0; k < n; k++) { const p = paris(t0 + k * pas * 36e5); if (p.h < pas) mq.push(X(k)); if (p.h >= 12 && p.h < 12 + pas) jl.push({ x: X(k), t: mob ? p.j.slice(0, 3) + '.' : `${p.j} ${p.d}` }); }
    const ph = hv == null ? null : paris(t0 + hv * pas * 36e5);
    return html`<div class=${'sb3-g' + (mob ? ' sb3-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Poussières prévues, jour par jour" ...${lec}>
      ${gr.map(v => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${v}${v === gr[gr.length - 1] ? `${NB}µg/m³` : ''}</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${v}</text>`}`)}
      <line x1=${L} x2=${W - R} y1=${Y(seuil)} y2=${Y(seuil)} stroke="#EBC9A3" stroke-dasharray="5 4"/><text x=${W - R - 2} y=${Y(seuil) - 5} text-anchor="end" font-size=${fs} fill=${SABLE} paint-order="stroke" stroke="#fff" stroke-width="3">épisode : ${seuil}${NB}µg/m³</text>
      ${mq.map(x => html`<line x1=${x} x2=${x} y1=${T} y2=${H - B} stroke="#E2DED6" stroke-dasharray="2 3"/>`)}${jl.map(e => html`<text x=${cl(e.x, L + e.t.length * fs * .3, W - R - e.t.length * fs * .3)} y=${H - 8} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
      <path d=${path(max)} fill="none" stroke="#E7B985" stroke-width="1.6"/>${moy && html`<path d=${path(moy)} fill="none" stroke=${SABLE} stroke-width=${mob ? 3 : 2.6}/>`}
      ${top < 20 && html`<text x=${(W + L) / 2} y=${Y(hi * .7)} text-anchor="middle" font-size="14" font-weight="600" fill=${INK}>Pas de poussière du Sahara attendue</text>`}
      ${hv != null && html`<${Bulle} x=${X(hv)} W=${W} T=${T} H=${H - B} titre=${`${M1(ph.j)} ${ph.d}, ${ph.h}${NB}h`} lignes=${[moy && [labMoy, SABLE, ug(moy[hv])], [labMax, '#E7B985', ug(max[hv])]].filter(Boolean)}/>`}
    </svg></div>`;
  }

  // l'année jour par jour d'une région : la ville la plus touchée chaque jour ; en couleur, les jours de sable
  function Annee({ jours, max, sable, big, mob }) {
    const [r, W0] = useW(), [hx, lec] = useLecture(), n = jours.length; if (!n || !max.some(ok)) return null;
    const W = Math.max(280, W0 || 0), H = big ? Math.max(320, Math.min(520, innerHeight - 240)) : mob ? Math.max(240, Math.round(W * .8)) : 210, L = mob ? 4 : 40, R = mob ? 4 : 8, T = mob ? 22 : 10, B = 24, fs = mob ? 12 : 11;
    const top = Math.max(...max.filter(ok), 1), gr = (E.ticks ? E.ticks(4, 0, top * 1.05) : [0, top]), hi = Math.max(top * 1.05, gr[gr.length - 1]), bw = (W - L - R) / n, Y = v => T + (hi - Math.min(v, hi)) / hi * (H - T - B);
    const hv = hx == null ? null : cl(Math.floor((hx - L) / bw), 0, n - 1), kM = max.reduce((m, v, k) => (v || 0) > (max[m] || 0) ? k : m, 0), bxx = L + kM * bw, bD = bxx > W * .55;
    const xl = jours.map((d, k) => d.slice(8) === '01' && k + 15 < n ? { x: L + (k + 15) * bw, t: MOIS[+d.slice(5, 7) - 1], m: +d.slice(5, 7) } : null).filter(Boolean).filter(e => !mob || e.m % 3 === 1);
    return html`<div class=${'sb3-g' + (mob ? ' sb3-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Poussières du Sahara, chaque jour des 12 derniers mois" ...${lec}>
      ${gr.map((v, k) => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>${mob ? html`<text x=${L + 2} y=${Y(v) - 5} font-size=${fs} fill="#5D6578" paint-order="stroke" stroke="#fff" stroke-width="3">${v}${k === gr.length - 1 ? `${NB}µg/m³` : ''}</text>` : html`<text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size=${fs} fill="#5D6578">${v}</text>`}`)}
      ${max.map((v, k) => ok(v) && v > 0 ? html`<rect x=${L + k * bw} y=${Y(v)} width=${Math.max(bw - .4, .8)} height=${Y(0) - Y(v)} fill=${sable[k] ? SABLE : CLAIR}/>` : null)}
      ${xl.map(e => html`<text x=${e.x} y=${H - 6} text-anchor="middle" font-size=${fs} fill="#5D6578">${e.t}</text>`)}
      ${ok(max[kM]) && html`<text x=${bD ? bxx - 6 : bxx + 6} y=${Y(max[kM]) + (mob ? 4 : 10)} text-anchor=${bD ? 'end' : 'start'} font-size=${mob ? 12.5 : 11.5} font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${mob ? '' : 'le plus fort : '}${ug(max[kM])} le ${jc(jours[kM])}</text>`}
      ${hv != null && html`<${Bulle} x=${L + (hv + .5) * bw} W=${W} T=${T} H=${H - B} titre=${`${jc(jours[hv])}${sable[hv] ? ' · jour de sable' : ''}`} lignes=${[['au plus fort', sable[hv] ? SABLE : CLAIR, ug(max[hv])]]}/>`}
    </svg></div>`;
  }
  function ParMois({ cnt, mob }) {
    const [r, W0] = useW(), W = Math.max(260, W0 || 0), H = mob ? Math.max(220, Math.round(W * .62)) : 190, L = 4, R = 4, T = 20, B = 22, hi = Math.max(...cnt) + 1, bw = (W - L - R) / 12, Y = v => T + (hi - v) / hi * (H - T - B);
    return html`<div class=${'sb3-g' + (mob ? ' sb3-full' : '')} ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Nombre de jours de sable chaque mois">
      <line x1=${L} x2=${W - R} y1=${Y(0)} y2=${Y(0)} stroke="#D8D2C6"/>
      ${cnt.map((v, m) => { const x = L + m * bw; return html`${v > 0 && html`<rect x=${x + 3} y=${Y(v)} width=${Math.max(2, bw - 6)} height=${Y(0) - Y(v)} rx="2" fill=${SABLE}/><text x=${x + bw / 2} y=${Y(v) - 5} text-anchor="middle" font-size=${mob ? 13 : 11.5} font-weight="700" fill=${INK}>${v}</text>`}<text x=${x + bw / 2} y=${H - 6} text-anchor="middle" font-size=${mob ? 12 : 11} fill="#5D6578">${mob ? MOIS[m][0].toUpperCase() : MOIS[m]}</text>`; })}
    </svg></div>`;
  }

  // étiquettes des repères : à droite, à gauche, dessous ou dessus, là où elles ne touchent ni une autre étiquette ni un autre repère ni ce qui est posé
  // sur la carte (titre, fiche, ruban, outils : zones « interdit ») ; sinon le nom seul ; sinon rien (le point reste, s'il n'est pas lui-même caché)
  const placeEti = (L, Wv, Hm, interdit) => { const pris = L.map(l => [l.x - 8, l.y - 8, l.x + 8, l.y + 8, l]), lw = (t, f) => t.length * f * .58 + 16, res = new Map();
    const libre = bx => !interdit.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]);
    for (const l of L) { let ok2 = null; const f = l.moi ? 13 : 12, H2 = l.moi ? 12 : 11, e = l.moi ? 16 : 11;
      for (const t of [l.t, l.c].filter(Boolean)) { const w = lw(t, f);
        for (const [c, bx] of [['d', [l.x + e, l.y - H2, l.x + e + w, l.y + H2]], ['g', [l.x - e - w, l.y - H2, l.x - e, l.y + H2]], ['b', [l.x - w / 2, l.y + e, l.x + w / 2, l.y + e + 2 * H2]], ['h', [l.x - w / 2, l.y - e - 2 * H2, l.x + w / 2, l.y - e]]]) {
          if (bx[0] < 4 || bx[2] > Wv - 4 || bx[1] < 2 || bx[3] > Hm - 2 || !libre(bx)) continue;
          if (pris.some(q => q[4] !== l && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
          ok2 = { c, court: t !== l.t, e }; pris.push([...bx, l]); break; }
        if (ok2) break; }
      // la ville choisie a toujours son nom : s'il le faut, il passe sur des points voisins, qu'on enlève (cache)
      if (!ok2 && l.moi) { const w = lw(l.c, f); for (const [c, bx] of [['d', [l.x + e, l.y - H2, l.x + e + w, l.y + H2]], ['g', [l.x - e - w, l.y - H2, l.x - e, l.y + H2]], ['b', [l.x - w / 2, l.y + e, l.x + w / 2, l.y + e + 2 * H2]], ['h', [l.x - w / 2, l.y - e - 2 * H2, l.x + w / 2, l.y - e]]]) {
        if (bx[0] < 4 || bx[2] > Wv - 4 || bx[1] < 2 || bx[3] > Hm - 2 || !libre(bx)) continue;
        ok2 = { c, court: true, e }; pris.push([...bx, l]); res.cache = pris.filter(q => q[4] !== l && q[2] - q[0] === 16 && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]).map(q => q[4]); break; } }
      res.set(l, ok2); }
    return res; };
  const POS = (c, e) => ({ d: `left:${e}px;top:50%;transform:translateY(-50%)`, g: `left:auto;right:${e}px;top:50%;transform:translateY(-50%)`, b: `left:50%;top:${e}px;transform:translateX(-50%)`, h: `left:50%;bottom:${e}px;transform:translateX(-50%)` })[c];
  // villes de France montrées sur la carte (les 49 serrées les unes contre les autres se cacheraient) ; les autres restent dans le tableau
  const FR_CARTE = ['paris', 'lyon', 'marseille', 'bordeaux', 'toulouse', 'lille', 'strasbourg', 'nantes', 'nice', 'brest', 'perpignan', 'ajaccio', 'clermont-ferrand', 'dijon'];
  const REP_K = 'emb-sable-reperes2';   // villes repères masquées par défaut (règle des pages de suivi) ; nouvelle clé : l'ancienne gardait « affichées » pour tout le monde
  const repLu = () => { try { return localStorage.getItem(REP_K) === '1'; } catch (e) { return false; } };
  // place vraiment libre sur la carte, mesurée sur les éléments posés dessus (titre et réponse, fiche à droite, outils, ruban, bandeau, tiroir) : [x0, y0, x1, y1] en px de la carte
  const libreDe = el => { if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; const q = s => [...el.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
    const top = q(':scope > [class$="-top"]'), cote = q(':scope > aside'), bas = q(':scope > [class$="-ou"], :scope > [class$="-sb"], :scope > [class$="-bas"]'), nx = el.nextElementSibling, sui = nx && nx.getBoundingClientRect();
    const y0 = Math.max(0, ...top.map(b => b.bottom - r.top)) + 10, x1 = Math.min(r.width, ...cote.map(b => b.left - r.left)) - 14, y1 = Math.min(r.height, ...bas.map(b => b.top - r.top), sui && sui.top < r.bottom ? sui.top - r.top : r.height) - 10;
    return [10, Math.round(y0), Math.round(x1), Math.round(y1)]; };
  // étendue du panache (poussières au-dessus de ~50 µg/m³ : alpha du calque) dans un calque décodé, en fractions de l'image [x0, y0, x1, y1], ou null
  const panache = im => { try { const W = 150, H = Math.round(150 * (im.naturalHeight || im.height) / (im.naturalWidth || im.width)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 110) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : [x0 / W, y0 / H, (x1 + 1) / W, (y1 + 1) / H]; } catch (e) { return null; } };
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
  // calques de poussières fondus l'un dans l'autre à chaque image (≈ 60 i/s, comme le radar de l'accueil) sur un canevas à la taille du cadre (× devicePixelRatio, net au zoom) :
  // entre deux calques A et B, à la fraction f, A × (1 − f) + B × f exactement (composition « lighter » de couleurs prémultipliées sur un canevas vide) ; kr.current : position (fractionnaire)
  function Fondu({ ims, kr, vr, bw, bh, dr, alt }) {
    const c = useRef(null);
    // densité du canevas : celle des calques (champ lisse de 750 px de large) suffit, l'écran agrandit le canevas sans rien perdre ; par paliers (pas de réallocation à chaque image du zoom)
    const draw = () => { const cv = c.current; if (!cv || !cv.parentNode) return; const V0 = vr.current || { s: 1 }, iw = (ims[0] && (ims[0].naturalWidth || ims[0].width)) || 750, d0 = Math.min(2, window.devicePixelRatio || 1, 1.6 * iw / (bw * V0.s)), d = [.35, .5, .75, 1, 1.5, 2].find(x => x >= d0 - .01) || 2;
      const w = cv.parentNode.clientWidth, h = cv.parentNode.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
      const n = ims.length, k = cl(kr.current || 0, 0, Math.max(0, n - 1)), i = Math.floor(k), f = k - i, V = vr.current; if (!V) return;
      g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';   // agrandissement : bilinéaire, comme l'écran
      const put = (im, a) => { if (!im || (im.complete === false) || !(im.naturalWidth || im.width) || a <= .001) return; g.globalAlpha = a; g.drawImage(im, V.x, V.y, bw * V.s, bh * V.s); };
      put(ims[i], 1 - f); if (i + 1 < n) put(ims[i + 1], f); cv.dataset.t = k.toFixed(3); };
    dr.current = draw;
    window.htmPreact.useLayoutEffect(draw);
    useEffect(() => { const f = () => draw(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
    return html`<canvas ref=${c} class="sb3-fondu" role="img" aria-label=${alt} style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>`;
  }

  // calques de poussières fabriqués ICI à partir des valeurs (grille.png, 1,5°, une colonne par pas de 3 h) au lieu des images toutes coloriées c_*.webp (≈ 1 Mo de moins à charger) :
  // même recette que le calcul (outils/sable.py, calque) : logarithme, lissage léger (σ ≈ 0,7 case), interpolation bilinéaire, couleurs et opacité SABLE_S ;
  // 4 pixels par case : le champ CAMS est lisse, le canevas de la carte l'agrandit sans marches à tous les zooms
  const SABLE_S = [[10, '#F7E08F', 0], [25, '#F6D06A', .45], [50, '#F2AE45', .7], [100, '#EA8231', .82], [200, '#D9542A', .88], [400, '#B8322E', .92], [800, '#8A1E3C', .95]];
  const LUT_S = (() => { const xs = SABLE_S.map(p => Math.log10(p[0])), cs = SABLE_S.map(p => [1, 3, 5].map(i => parseInt(p[1].slice(i, i + 2), 16))), out = new Uint8ClampedArray(1024 * 4);
    for (let q = 0; q < 1024; q++) { const lv = q / 1023 * Math.log10(2000); let k = 0; while (k < xs.length - 2 && lv > xs[k + 1]) k++; const u = Math.max(0, Math.min(1, (lv - xs[k]) / (xs[k + 1] - xs[k])));
      for (let c = 0; c < 3; c++) out[q * 4 + c] = Math.round(cs[k][c] + (cs[k + 1][c] - cs[k][c]) * u); out[q * 4 + 3] = Math.round(255 * (lv <= xs[0] ? 0 : SABLE_S[k][2] + (SABLE_S[k + 1][2] - SABLE_S[k][2]) * u)); }
    return out; })();
  const calquesGrille = (gr, px, bb) => { const NL = gr.n_lat, NO = gr.n_lon, NT = gr.n_t, F = 4, W = Math.round((bb[2] - bb[0]) / gr.pas * F), H = Math.round((bb[3] - bb[1]) / gr.pas * F), K = [.2, .6, .2];
    return Array.from({ length: NT }, (_, k) => { const g0 = new Float32Array(NL * NO), g1 = new Float32Array(NL * NO), g = new Float32Array(NL * NO);
      for (let i = 0; i < NL * NO; i++) { const r = px[(i * NT + k) * 4]; g0[i] = r === 255 ? 0 : Math.log1p(5 * (Math.pow(2, r / 32) - 1)); }
      for (let i = 0; i < NL; i++) for (let j = 0; j < NO; j++) { let a = 0; for (let d = -1; d <= 1; d++) a += K[d + 1] * g0[i * NO + Math.max(0, Math.min(NO - 1, j + d))]; g1[i * NO + j] = a; }
      for (let i = 0; i < NL; i++) for (let j = 0; j < NO; j++) { let a = 0; for (let d = -1; d <= 1; d++) a += K[d + 1] * g1[Math.max(0, Math.min(NL - 1, i + d)) * NO + j]; g[i * NO + j] = a; }
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'), im = ctx.createImageData(W, H), d = im.data, L10 = Math.log10(2000);
      for (let y = 0; y < H; y++) { const la = bb[3] - (y + .5) / H * (bb[3] - bb[1]), fi = Math.max(0, Math.min(NL - 1.0001, (la - gr.lat0) / gr.pas)), i0 = Math.floor(fi), a = fi - i0;
        for (let x = 0; x < W; x++) { const lo = bb[0] + (x + .5) / W * (bb[2] - bb[0]), fj = Math.max(0, Math.min(NO - 1.0001, (lo - gr.lon0) / gr.pas)), j0 = Math.floor(fj), b = fj - j0;
          const v = (1 - a) * ((1 - b) * g[i0 * NO + j0] + b * g[i0 * NO + j0 + 1]) + a * ((1 - b) * g[(i0 + 1) * NO + j0] + b * g[(i0 + 1) * NO + j0 + 1]);
          const lv = Math.log10(Math.max(1, Math.min(2000, Math.expm1(v)))), q = Math.round(lv / L10 * 1023) * 4, o = (y * W + x) * 4;
          d[o] = LUT_S[q]; d[o + 1] = LUT_S[q + 1]; d[o + 2] = LUT_S[q + 2]; d[o + 3] = LUT_S[q + 3]; } }
      ctx.putImageData(im, 0, 0); return cv; }); };

  // fond de carte vectoriel (mer, terres, frontières), redessiné à chaque rendu de la vue (déplacement, zoom) : remplace l'image fond.webp (3 000 px, floue au-delà de ×1,25)
  // dessous : mer et terres ; dessus (traits=true, au-dessus des poussières) : frontières et côtes, nettes à tous les zooms et lisibles même sous un panache épais
  const ST_SB = { mer: '#1E426F', terre: '#22324F' }, ST_TR = { front: 'rgba(214,226,244,.5)', cote: 'rgba(214,226,244,.6)', wf: .8, wc: 1 };
  function FondVec({ D, V, bw, bh, bb, traits }) {
    const c = useRef(null);
    window.htmPreact.useLayoutEffect(() => { const cv = c.current; if (!cv || !cv.parentNode) return; const W = cv.parentNode.clientWidth, H = cv.parentNode.clientHeight;
      const C = FV.chemins(D, `sb|${bw.toFixed(2)}|${bh.toFixed(2)}|${bb.join(',')}`, (lo, la) => [(lo - bb[0]) / (bb[2] - bb[0]) * bw, (bb[3] - la) / (bb[3] - bb[1]) * bh], bb);
      FV.peint(cv, W, H, C, V, traits ? ST_TR : ST_SB); });
    return html`<canvas ref=${c} aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>`; }
  // poussières (µg/m³) au point (la, lo) et au pas k : moyenne pondérée des 4 points de grille voisins (grille.png), comme auPoint mais pour un seul pas
  const auPas = (gr, px, la, lo, k) => { if (!gr || !px) return null; const fi = (la - gr.lat0) / gr.pas, fj = (lo - gr.lon0) / gr.pas; if (fi < 0 || fj < 0 || fi > gr.n_lat - 1 || fj > gr.n_lon - 1) return null;
    const i0 = Math.min(gr.n_lat - 2, Math.floor(fi)), j0 = Math.min(gr.n_lon - 2, Math.floor(fj)), a = fi - i0, b = fj - j0; let sv = 0, wv = 0;
    for (const [i, j, w] of [[i0, j0, (1 - a) * (1 - b)], [i0 + 1, j0, a * (1 - b)], [i0, j0 + 1, (1 - a) * b], [i0 + 1, j0 + 1, a * b]]) { const r = px[((i * gr.n_lon + j) * gr.n_t + k) * 4]; if (r !== 255) { sv += w * 5 * (Math.pow(2, r / 32) - 1); wv += w; } }
    return wv > .05 ? sv / wv : null; };

  return function Sable() {
    const pnF = E.usePnx('sable', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [B, setB] = useState(null), [px, setPx] = useState(null), [P, setP] = useState(null), [gErr, setGErr] = useState(false);
    const [lib, setLib] = useState(null), [pan, setPan] = useState(null), refMap = useRef(null), geR = useRef(null), imsR = useRef([]), kRef = useRef(0), vRef = useRef(null), drRef = useRef(null);
    useEffect(() => { const L = libreDe(refMap.current); if (L && L[3] - L[1] > 80 && (!lib || L.some((x, i) => Math.abs(x - lib[i]) > 6))) setLib(L); });
    const [rep, setRep] = useState(repLu), [ia, setIa] = useState(null), [joue, setJoue] = useState(false), [pret, setPret] = useState(0), [cible, setCible] = useState(null), [reg, setReg] = useState(null), [pl, setPl] = useState(false), [q, setQ] = useState(''), [topH, setTopH] = useState(0), refTop = useRef(null);
    const ville = E.ville ? E.ville() : null, [FD, setFD] = useState(null), bulR = useRef(null);
    useEffect(() => { FV.charge().then(setFD, e => { console.warn(e); setFD(false); }); }, []);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Sable du Sahara · Embellie'; document.body.classList.add('ocean');
      E.charge('sable').then(setJ).catch(e => { console.warn(e); setErr(true); }); return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    const v = J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('sable', f) + v, Z = (J && J.zone) || null, CQ = Z ? (Z.calques || []) : [];
    // bilan (bas de page), grille et pluie (ville choisie) : chargés à part, jour.json reste léger pour l'accueil
    useEffect(() => { if (!J || !Z) return; fetch(url('bilan.json')).then(r => r.ok ? r.json() : null).then(setB).catch(() => setB(null));
      if (Z.grille) chargeGrille(url(Z.grille.fichier), Z.grille.n_t, Z.grille.n_lat * Z.grille.n_lon).then(setPx).catch(e => { console.warn(e); setGErr(true); });
      if (ville && Z.pluie) fetch(url(Z.pluie.fichier)).then(r => r.ok ? r.json() : null).then(setP).catch(() => setP(null)); }, [J]);
    // calques de l'animation : tous chargés et décodés avant de pouvoir lancer l'animation (jamais saccadée)
    useEffect(() => { if (!CQ.length || !Z.grille || !px || Z.grille.n_t < CQ.length) return; try { const cvs = calquesGrille(Z.grille, px, Z.bbox || (J.carte || {}).bbox || [-25, 12, 45, 62]).slice(0, CQ.length);
      imsR.current = cvs; setPan(panache(cvs[Z.k_maintenant || 0]) || false); setPret(cvs.length); } catch (e) { console.warn('calques', e); setPret(-1); } }, [px]);
    useEffect(() => { if (!CQ.length || (Z.grille && !gErr)) return; let n = 0, fin = false; const garde = [];
      CQ.forEach((c, i) => { const im = new Image(); garde.push(im); im.src = url(c.fichier); (im.decode ? im.decode() : new Promise((a, b) => { im.onload = a; im.onerror = b; })).then(() => { if (fin) return; if (i === (Z.k_maintenant || 0)) setPan(panache(im) || false); setPret(++n); }, () => { if (!fin) setPret(-1); }); });
      imsR.current = garde; return () => { fin = true; }; }, [J, gErr]);
    const tous = pret === CQ.length && CQ.length > 1;
    // lecture : position continue avancée à chaque image (700 ms par pas de 3 h), calques fondus par Fondu ; l'heure affichée et les valeurs des repères suivent le pas entier ;
    // lancée seulement quand tous les calques sont décodés (sinon le bouton attend : la carte reste figée) ; à la fin, courte pause puis retour au début
    useEffect(() => { if (!joue || !tous) return; let t0 = performance.now(), raf = 0, pause = 0, ki = Math.floor(kRef.current);
      const pas = n => { const dt = Math.min(100, n - t0); t0 = n;
        if (pause > 0) { pause -= dt; if (pause <= 0) kRef.current = 0; } else { let x = kRef.current + dt / 700; if (x >= CQ.length - 1) { x = CQ.length - 1; pause = 900; } kRef.current = x; }
        if (drRef.current) drRef.current(); const k2 = Math.floor(kRef.current + 1e-6);
        if (k2 !== ki) { ki = k2; const t = CQ[k2] && tLab(pt(CQ[k2].t)); document.querySelectorAll('[data-sb-t]').forEach(e => { e.textContent = t; }); if (geR.current) geR.current(); }
        raf = requestAnimationFrame(pas); };
      raf = requestAnimationFrame(pas); return () => { cancelAnimationFrame(raf); setIa(cl(Math.floor(kRef.current + 1e-6), 0, CQ.length - 1)); }; }, [joue, tous]);
    useEffect(() => { try { localStorage.setItem(REP_K, rep ? '1' : '0'); } catch (e) { /* navigation privée */ } }, [rep]);
    // place réellement prise par le titre, la réponse et les boutons posés sur la carte (rien ne doit se cacher dessous)
    useEffect(() => { const e = refTop.current; if (!e) return; const h = Math.round(e.offsetTop + e.offsetHeight); if (Math.abs(h - topH) > 2) setTopH(h); });

    const titreH = html`<h1>Sable du Sahara</h1>`;
    if (err || !J) return html`<main class="stp"><section class="sb3 sb3-d" style="margin-top:-22px"><div class="sb3-map" style="height:340px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;text-align:center;padding:0 20px">
      <div class="sb3-ti">${titreH}</div><p style="margin:0;color:#C8D2E2">${err ? 'Données du sable du Sahara indisponibles : la mise à jour n’a pas répondu. Nouvel essai dans un moment.' : 'Chargement du sable du Sahara…'}</p></div></section></main>`;

    const now = Date.now(), maj = J.maj ? pt(J.maj) : 0, fin = J.prevision_fin ? pt(J.prevision_fin) : 0;
    const retard = maj && now - maj > 12 * 36e5, perime = !maj || now - maj > 48 * 36e5 || (fin && fin - now < 24 * 36e5);   // calcul toutes les 6 h ; prévision CAMS renouvelée toutes les 12 h
    const ERR = J.erreurs || [], REGS = (J.regions || []).filter(Boolean), REP = (J.reperes || []).filter(r => r && ok(r.la));
    const pj = paris(Date.parse(J.date + 'T12:00:00Z')), pm = paris(maj), majTxt = maj ? `${pm.j} ${pm.d} ${pm.m} à ${pm.h}${NB}h` : '';
    const LEG = (Z && Z.legende) || (J.carte || {}).legende || [];
    // la ville choisie
    const F = ville && !perime ? focusVille(ville, J, px, P, now) : null, gAttente = ville && Z && Z.grille && !px && !gErr && !F?.ok;
    // ---------- la réponse en une ligne ----------
    const actifs = REGS.filter(r => r.etat !== 'calme');
    const quoi = perime ? 'Sable du Sahara : données indisponibles' : F ? (gAttente ? `${ville.nom} : calcul en cours…` : F.phrase) : (J.une && J.une.titre) || J.phrase || '';
    const pill = perime ? { n: 'g', t: maj ? `Dernière mise à jour ${majTxt} : prévision trop ancienne` : 'Mise à jour indisponible' } : retard ? { n: 1, t: `Données du ${majTxt} : mise à jour en retard` }
      : actifs.length ? (() => { const nc = actifs.filter(r => r.etat === 'en cours').length, nv = actifs.length - nc; return { n: nc ? 2 : 1, t: [nc && `${nc} épisode${nc > 1 ? 's' : ''} en cours`, nv && `${nv} à venir`].filter(Boolean).join(', ') + ` dans la francophonie` }; })() : REGS.length ? { n: 0, t: 'Aucun épisode en cours ni prévu dans la francophonie' } : null;
    const pc = F && F.ok ? (F.vmax >= 50 ? 2 : F.vmax >= 20 ? 1 : 0) : pill ? pill.n : 0;

    // ---------- la carte ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hh)));
    const hautT = topH ? topH + 8 : mob ? 66 : 170, PNW = 440, BAS = 62, mg = mob ? [hautT, 0, TIROIR + RUB + 14, 0] : [hautT, PNW, BAS, 0];
    const bb = (Z && Z.bbox) || (J.carte || {}).bbox || [-25, 12, 45, 62], tf = (Z && Z.taille_fond) || (J.carte || {}).taille_hd || [2000, 1789], RT = tf[0] / tf[1];
    const fondSrc = Z && Z.fond ? url(Z.fond) : url((J.carte || {}).hd || (J.carte || {}).fichier || 'maintenant_hd.webp');
    let bw = Hm * RT, bh = Hm; if (bw < Wv && mob) { bw = Wv; bh = Wv / RT; }
    const FX = lo => (lo - bb[0]) / (bb[2] - bb[0]), FY = la => (bb[3] - la) / (bb[3] - bb[1]);
    // zoom net : jusqu'à 1,25 pixel d'écran par pixel du fond (3 000 px) ; au-delà le fond serait agrandi et flou (les poussières, champ continu, sont redessinées lissées)
    const sNet = FD ? 12 : cl(1.25 * tf[0] / bw, 1, 5);   // fond vectoriel : net à tous les zooms (les poussières, champ CAMS lisse à 1,5°, restent douces)
    // cadrage de départ (sans ville choisie) : le panache de poussières du moment et la France entiers dans la place libre mesurée
    const FRB = [-5.2, 41.3, 9.6, 51.2];
    let fit = null; if (lib && pan !== null && !cible && !(ville && ok(ville.la) && ville.lo >= bb[0] && ville.lo <= bb[2] && ville.la >= bb[1] && ville.la <= bb[3])) {
      const fx0 = Math.min(pan ? pan[0] : 1, (FRB[0] - bb[0]) / (bb[2] - bb[0])), fx1 = Math.max(pan ? pan[2] : 0, (FRB[2] - bb[0]) / (bb[2] - bb[0])), fy0 = Math.min(pan ? pan[1] : 1, (bb[3] - FRB[3]) / (bb[3] - bb[1])), fy1 = Math.max(pan ? pan[3] : 0, (bb[3] - FRB[1]) / (bb[3] - bb[1]));
      // téléphone : la carte garde au moins la hauteur de la place libre (sinon elle deviendrait minuscule) et se fait glisser à l'horizontale ; le sujet est centré
      const s0 = cl(Math.max(Math.min((lib[2] - lib[0]) / ((fx1 - fx0) * bw), (lib[3] - lib[1]) / ((fy1 - fy0) * bh)), mob ? (lib[3] - lib[1]) / bh : 0), .45, 1.6);
      fit = { s: s0, x: Math.round((lib[0] + lib[2]) / 2 - (fx0 + fx1) / 2 * bw * s0), y: Math.round((lib[1] + lib[3]) / 2 - (fy0 + fy1) / 2 * bh * s0) }; }
    const sBas = fit ? Math.min(1, fit.s) : 1;
    const borne = n => { const s = cl(n.s, sBas, Math.max(sNet, fit ? fit.s : 1)), W = bw * s, Hs = bh * s, k = cl((s - 1) * 2, 0, 1);
      const x = W <= Wv - mg[1] ? (Wv - mg[1] - W) / 2 : cl(n.x, Wv - W - mg[1], 0);
      // ordinateur : la carte peut descendre sous le titre (son haut, la Scandinavie, compte peu) ; téléphone : comme Cyclones
      const y = mob ? (Hs <= Hm ? (Hm - Hs) / 2 : cl(n.y, Hm - Hs - mg[2] * k, mg[0] * k)) : cl(n.y, Math.min(0, Hm - mg[2] - Hs), mg[0]); return { s, x, y }; };
    const cxv = mob ? Wv / 2 : (Wv - PNW) / 2 + 10, cyv = (hautT + Hm - mg[2]) / 2;
    const vue = (la, lo, s, haut) => ({ s, x: cxv - FX(lo) * bw * s, y: haut != null ? hautT + 12 - FY(haut) * bh * s : cyv - FY(la) * bh * s });
    const c0 = cible || (ville && ok(ville.la) && ville.lo >= bb[0] && ville.lo <= bb[2] && ville.la >= bb[1] && ville.la <= bb[3] ? { la: ville.la, lo: ville.lo, s: mob ? 1.35 : 1.6, id: 'v' } : { la: 25, lo: mob ? -5 : -12, s: 1, id: 'o', haut: mob ? null : 52 });
    const v0 = fit || vue(c0.la, c0.lo, c0.s, c0.haut);
    const kN = Z ? (Z.k_maintenant || 0) : 0, k = ia == null ? kN : cl(ia, 0, Math.max(0, CQ.length - 1)), tk = CQ[k] ? pt(CQ[k].t) : pt(J.maintenant);
    if (!joue) kRef.current = k;   // hors lecture, la carte montre exactement le calque choisi
    const tLab = ms => { const p = paris(ms); return `${p.j.slice(0, 3)}. ${p.d} · ${p.h}${NB}h`; };
    // repères : villes repères de la francophonie et grandes villes de France, valeur à l'heure affichée
    const t3 = Z && Z.pas3 ? pt(Z.pas3.t0) : 0, tM = pt(J.maintenant);
    const valRep = (r, t = tk) => { const j = Math.round((t - t3) / 108e5); return r.s3h && ok(r.s3h[j]) ? r.s3h[j] : (t === (CQ[kN] ? pt(CQ[kN].t) : tM) ? r.maintenant : null); };
    const valFr = (c, t = tk) => { const j = Math.round((t - tM) / 108e5); return j <= 0 ? c.maintenant : c.s3h && ok(c.s3h[j]) ? c.s3h[j] : null; };
    const valMoi = (t = tk) => { if (!F || !F.S) return null; const p = F.S.find(x => Math.abs(x.t - t) < 1.6 * 36e5); return p ? p.v : null; };
    const pts = [...REP.map(r => ({ id: r.id, nom: r.nom, la: r.la, lo: r.lo, v: valRep(r), src: r })), ...(J.villes || []).filter(c => ok(c.la) && FR_CARTE.includes(c.id)).map(c => ({ id: c.id, nom: c.nom, la: c.la, lo: c.lo, v: valFr(c), src: c, fr: 1 }))]
      .filter(p => !ville || dkm(p.la, p.lo, ville.la, ville.lo) > 25);
    // zones où rien ne doit être posé : titre et réponse, ruban, fiche, bandeau, outils
    const interdit = mob ? [[0, 0, Wv, hautT + 2], [0, Hm - mg[2], Wv, Hm], [Wv - 210, Hm - mg[2] - 50, Wv, Hm]]
      : [[0, 0, Wv - PNW, hautT], [Wv - PNW - 20, 0, Wv, Hm], [0, Hm - BAS, Wv, Hm], [0, Hm - BAS - 52, 200, Hm]];
    const dans = (x, y) => !interdit.some(q => x > q[0] - 4 && x < q[2] + 4 && y > q[1] - 4 && y < q[3] + 4) && x > 4 && x < Wv - 4 && y > 4 && y < Hm - 4;
    const rendu = V => { const W = bw * V.s, Hs = bh * V.s, X = lo => V.x + FX(lo) * W, Y = la => V.y + FY(la) * Hs;
      // pendant la lecture, la carte seule est redessinée à chaque pas (pas toute la page) : heure lue dans kRef
      const kk = joue && CQ.length ? cl(Math.floor(kRef.current + 1e-6), 0, CQ.length - 1) : k, tt = kk === k ? tk : pt(CQ[kk].t), vm = valMoi(tt);
      // la ville choisie reste toujours affichée ; les villes repères seulement si on les active
      const L = [...(ville ? [{ moi: 1, x: X(ville.lo), y: Y(ville.la), t: `${ville.nom} ${ok(vm) ? ent(vm) : ''}`.trim(), c: ville.nom, v: vm }] : []),
        ...(rep ? pts.map(p0 => { const p = kk === k ? p0 : { ...p0, v: p0.fr ? valFr(p0.src, tt) : valRep(p0.src, tt) }; return { p, x: X(p.lo), y: Y(p.la), t: `${p.nom} ${ok(p.v) ? ent(p.v) : '—'}`, c: p.nom, v: p.v }; }).sort((a, b) => (b.v || 0) - (a.v || 0)) : [])].filter(l => dans(l.x, l.y));
      const pl2 = placeEti(L, Wv, Hm, interdit), cache = new Set(pl2.cache || []), g = `left:${V.x.toFixed(1)}px;top:${V.y.toFixed(1)}px;width:${W.toFixed(1)}px;height:${Hs.toFixed(1)}px`;
      vRef.current = V;
      const survol = e => { const b = bulR.current, gr = Z && Z.grille; if (!b) return; if (!gr || !px) { b.hidden = true; return; } const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, VV = vRef.current || V;
        const lo = bb[0] + (x - VV.x) / (bw * VV.s) * (bb[2] - bb[0]), la = bb[3] - (y - VV.y) / (bh * VV.s) * (bb[3] - bb[1]), kq = joue && CQ.length ? cl(Math.floor(kRef.current + 1e-6), 0, CQ.length - 1) : k, val = auPas(gr, px, la, lo, kq);
        if (!ok(val)) { b.hidden = true; return; } const nv = nivDe(val); b.innerHTML = `<b>${ent(val)}${NB}µg/m³</b> <span>${nv ? nv[1] : ''}</span>`; b.hidden = false;
        b.style.left = Math.min(x + 14, r.width - 190) + 'px'; b.style.top = Math.max(8, y - 38) + 'px'; clearTimeout(b._t); if (e.pointerType !== 'mouse') b._t = setTimeout(() => { b.hidden = true; }, 2600); };
      return html`<div class="sb3-ws" onPointerMove=${e => { if (e.pointerType === 'mouse') survol(e); }} onPointerLeave=${() => { if (bulR.current) bulR.current.hidden = true; }} onClick=${survol}>${FD ? html`<${FondVec} D=${FD} V=${V} bw=${bw} bh=${bh} bb=${bb}/>` : html`<img src=${fondSrc} alt="" draggable="false" style=${g}/>`}
        ${CQ.length > 0 && html`<${Fondu} ims=${imsR.current} kr=${kRef} vr=${vRef} bw=${bw} bh=${bh} dr=${drRef} alt=${`Poussières du Sahara, ${tLab(tt)}`} n=${pret}/>`}${FD && html`<${FondVec} D=${FD} V=${V} bw=${bw} bh=${bh} bb=${bb} traits/>`}<div class="sb3-bord" style=${g}></div><div class="sb3-bul" ref=${bulR} hidden></div>
        ${L.filter(l => !cache.has(l)).map(l => { const p2 = pl2.get(l), [nom, det] = l.moi ? [ville.nom, ok(l.v) ? `${ent(l.v)}${NB}µg/m³` : ''] : [l.p.nom, ok(l.v) ? ent(l.v) : '—'];
          return html`<span class=${'sb3-mk' + (l.moi ? ' sb3-moi' : '')} key=${l.moi ? 'moi' : l.p.id} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`}><i style=${`background:${coulCarte(l.v, LEG)}`}></i>${p2 && html`<span style=${POS(p2.c, p2.e)}>${nom}${!p2.court && det && html` <em>${det}</em>`}</span>`}</span>`; })}</div>`; };
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:${BAS + 12}px`;
    const btRep = E.BtNoms({ on: rep, tog: () => setRep(!rep), cls: 'sb3-ens', detail: 'les noms des villes' });
    const carte = html`<${Geste} key=${[c0.id, c0.la, c0.lo, Hm, Wv, hautT, fit ? [fit.s.toFixed(3), fit.x, fit.y].join(',') : ''].join('|')} v0=${v0} borne=${borne} mob=${mob} outils=${outils} maj=${geR} rendu=${rendu} extra=${btRep}/>`;
    // ruban : animation et jours (midi, heure de Paris)
    const jours = []; CQ.forEach((c, i) => { const p = paris(pt(c.t)); if (i > kN && p.h >= 12 && p.h < 15) jours.push({ i, lab: `${p.j.slice(0, 3)}. ${p.d}` }); });
    const play = CQ.length > 1 && html`<button type="button" aria-pressed=${joue} disabled=${!tous} aria-label=${joue ? 'Mettre l’animation en pause' : 'Lancer l’animation des prochains jours'} onClick=${() => { if (!joue && k >= CQ.length - 1) { setIa(0); kRef.current = 0; } setJoue(!joue); }}>
      ${joue ? html`<svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1h3v10H1zM7 1h3v10H7z" fill="currentColor"/></svg>` : html`<svg width="10" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1l9 5-9 5z" fill="currentColor"/></svg>`}${tous ? (ia == null && !joue ? 'Animer' : html`<span data-sb-t>${tLab(tk)}</span>`) : pret < 0 ? 'Animation indisponible' : 'Chargement…'}</button>`;
    const sw = CQ.length > 0 && html`<div class="sb3-sw" role="group" aria-label="Moment affiché">${play}<button type="button" aria-pressed=${!joue && k === kN} disabled=${!tous && CQ.length > 1} onClick=${() => { setJoue(false); setIa(null); }}>Maintenant</button>${jours.map(j => html`<button type="button" aria-pressed=${!joue && k === j.i} disabled=${!tous} onClick=${() => { setJoue(false); setIa(j.i); }}>${j.lab}<em>midi</em></button>`)}</div>`;
    const legende = LEG.length > 0 && html`<span class="sb3-lg"><span>Poussières près du sol (µg/m³)</span><span class="sb3-lgr">${LEG.map(l => html`<span><i style=${`background:${l.c}`}></i>${l.v}</span>`)}</span></span>`;
    const titre = html`<div class="sb3-ti">${titreH}<p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOISC[pj.m] || pj.m}` : `Poussières du désert, de l’Afrique aux Antilles et à l’Europe · prévision du ${pm.j.slice(0, 3)}. ${pm.d} ${MOISC[pm.m] || pm.m} à ${pm.h}${NB}h`}</p></div>`;
    const verdict = mob ? html`<p class=${'sb3-un' + (retard || perime ? ' sb3-unl' : '')} title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'sb3-p' + pc}></i>${retard || perime ? `${quoi} · ${pill.t}` : quoi}</p>`
      : html`<div class="sb3-vd"><b>${quoi}</b>${pill && html`<span class="sb3-pl"><i class=${'sb3-p' + pill.n}></i>${pill.t}</span>`}</div>`;

    // ---------- la fiche (à droite ; tiroir sur téléphone) ----------
    const vaRegion = r => { const c = REP.find(x => x.nom === (r.episodes.find(e => e.etat !== 'terminé') || {}).pic_ville) || (r.id === 'france' ? { la: 46.5, lo: 2.5 } : REP.find(x => x.region === r.id)); if (c) setCible({ la: c.la, lo: c.lo, s: 2, id: 'r' + r.id }); };
    const epTxt = r => { const e = r.episodes.find(x => x.etat === 'en cours') || r.episodes.find(x => x.etat === 'à venir'); if (!e) return '';
      return `${e.etat === 'en cours' ? (e.fin_txt === 'au-delà de la prévision' ? 'Sans fin en vue' : `Jusqu’à ${e.fin_txt}`) : `À partir de ${e.debut_txt}`} · pic ${ug(e.pic)} ${e.pic_txt}${e.pic_ville ? ` à ${e.pic_ville}` : ''}`; };
    const calmes = REGS.filter(r => r.etat === 'calme');
    const fiche = html`<div class="sb3-fi">
      ${ville && html`<div class="sb3-nm"><p class="sb3-lab">Près de chez toi</p><h2>${ville.nom}</h2>
        <p>${perime ? 'Prévision indisponible : la mise à jour a trop de retard.' : gAttente ? 'Calcul en cours…' : F && F.ok ? M1(F.txt) + '.' : 'Prévision indisponible ici.'}</p></div>
        ${F && F.ok && F.vmax >= 20 && html`<${SerieVille} S=${F.S} now=${now}/>`}
        ${F && F.ok && F.boueInc && F.vmax >= 20 && html`<p class="sb3-cm">Pluie prévue non disponible ici : on ne peut pas dire si la pluie salira les voitures.</p>`}
        ${F && F.src && html`<p class="sb3-src">Poussières près du sol toutes les 3 heures (prévision CAMS, ${F.src}).</p>`}`}
      <div><p class="sb3-lab">${actifs.length ? 'Épisodes en cours et à venir' : 'Épisodes'}</p>
        ${perime ? html`<p class="sb3-cm">Données indisponibles : impossible de dire s’il y a un épisode en ce moment.</p>`
          : !REGS.length ? html`<p class="sb3-cm">${(J.une && J.une.texte) || ''}</p>`
          : actifs.length ? html`<ul class="sb3-ep">${actifs.map(r => html`<li><button type="button" onClick=${() => vaRegion(r)} aria-label=${`${r.nom} : voir sur la carte`}><b>${r.nom}</b><i class=${'sb3-bd ' + (r.etat === 'en cours' ? 'sb3-b1' : 'sb3-b0')} style="font-style:normal">${r.etat}</i><span>${epTxt(r)}</span></button></li>`)}</ul>`
          : html`<p class="sb3-cm">Aucun épisode en cours ni prévu d’ici ${fin ? paris(fin).j : 'la fin de la prévision'} dans la francophonie suivie.</p>`}
        ${!perime && calmes.length > 0 && actifs.length > 0 && html`<p class="sb3-cm" style="margin-top:8px">Calme : ${calmes.map(r => r.nom).join(' · ')}.</p>`}</div>
      ${retard && !perime && html`<div class="sb3-mn" style="background:#FFF0DB;color:#8A4B00"><b>Mise à jour en retard</b><span>Prévision du ${majTxt} : la suivante n’est pas encore arrivée.</span></div>`}
      ${ERR.includes('pluie') && !perime && html`<p class="sb3-cm">Pluie prévue indisponible pour ce calcul : les « pluies salissantes » ne sont pas signalées.</p>`}
      <p class="sb3-src">${retard ? html`<span class="sb3-vx">Prévision du ${majTxt}.</span>` : `Prévision du ${majTxt} (heure de Paris), mise à jour toutes les 6 h.`} Copernicus CAMS, via Open-Meteo.</p></div>`;
    const legM = html`<p class="sb3-lgm">${legende}${rep ? html`<br/>Points : poussières à l’heure affichée, en µg/m³.` : ''}</p>`;
    const band = html`<div class="sb3-sb">${sw}<span>${legende}</span>${CQ[k] && html`<span class="sb3-sbl">Carte : <b data-sb-t>${tLab(tk)}</b>${k === kN && !joue ? ' (maintenant)' : ''}</span>`}</div>`;
    const haut = mob ? html`<section class="sb3 sb3-m" style="margin-top:-16px"><div class="sb3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}<div class="sb3-gr"></div><div class="sb3-top" ref=${refTop}>${titre}${verdict}</div>
        <div class="sb3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="sb3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${legM}</div></section>`
      : html`<section class="sb3 sb3-d" style="margin-top:-22px"><div class="sb3-map" ref=${refMap} style=${`height:${Hm}px`}>${carte}<div class="sb3-gr"></div>
        <div class="sb3-top" ref=${refTop}>${titre}${verdict}</div><aside class=${'sb3-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="sable"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="sable"/>`}${band}</div></section>`;

    // ---------- dessous : bilan, prochains jours, l'année, villes, comprendre ----------
    const an = +(J.date || '2026').slice(0, 4), regsB = REGS.filter(r => r.an);
    const chiffres = regsB.map(r => ({ l: r.nom, v: `${r.an.jours} jour${r.an.jours > 1 ? 's' : ''}`, c: r.an.jours ? SABLE : null,
      s: [ok(r.an.prec) ? `${r.an.prec} l’an dernier à la même date` : r.an.connus < 300 ? `sur ${r.an.connus} jour${r.an.connus > 1 ? 's' : ''} suivi${r.an.connus > 1 ? 's' : ''}` : null, r.an.record && ok(r.an.record.v) ? `le plus fort : ${ug(r.an.record.v)} le ${jc(r.an.record.date)}${r.an.record.ville ? ` (${r.an.record.ville})` : ''}` : null].filter(Boolean).join(' · ') }));
    const R0 = REGS.find(r => r.id === reg) || REGS[0], rid = R0 ? R0.id : 'france';
    const rgSw = REGS.length > 1 && html`<div class="sb3-rg" role="group" aria-label="Région">${REGS.map(r => html`<button type="button" aria-pressed=${r.id === rid} onClick=${() => setReg(r.id)}>${r.nom}${r.etat !== 'calme' && html`<i aria-label=${r.etat}></i>`}</button>`)}</div>`;
    // prochains jours de la région : France, moyenne des 49 villes et ville la plus touchée (heure par heure) ; ailleurs, villes repères (toutes les 3 h)
    let prev = null;
    if (rid === 'france' && J.france && J.france.courbe) { const C = J.france.courbe, m0 = C.maintenant || 0; prev = { t0: pt(C.t0) + m0 * 36e5, pas: C.pas_h || 1, moy: (C.moy || []).slice(m0), max: (C.max || []).slice(m0), labMoy: 'moyenne des 49 villes', labMax: 'ville la plus touchée' }; }
    else if (R0 && Z && Z.pas3) { const RR = REP.filter(x => x.region === rid), j0 = Math.max(0, Math.round((tM - t3) / 108e5)), n = Math.max(0, ...RR.map(x => (x.s3h || []).length));
      const col = j => RR.map(x => (x.s3h || [])[j]).filter(ok), mx = [], my = [];
      for (let j = j0; j < n; j++) { const c = col(j); mx.push(c.length ? Math.max(...c) : null); my.push(c.length ? c.reduce((a, b) => a + b, 0) / c.length : null); }
      prev = { t0: t3 + j0 * 108e5, pas: 3, moy: RR.length > 1 ? my : null, max: mx, labMoy: `moyenne des ${RR.length} villes`, labMax: RR.length > 1 ? 'ville la plus touchée' : RR[0] ? RR[0].nom : '' }; }
    const BR = B && B.regions && B.regions[rid], bj = B ? B.jours : null;
    const hist = BR ? { jours: bj, max: BR.max, sable: BR.sable } : rid === 'france' && J.historique ? { jours: J.historique.jours, max: J.historique.max, sable: J.historique.sable } : null;
    const cnt = Array(12).fill(0); if (hist) hist.jours.forEach((d, i) => { if (d.startsWith(String(an)) && hist.sable[i]) cnt[+d.slice(5, 7) - 1]++; });
    const EP = []; if (hist) { let i = 0; const s = hist.sable; while (i < s.length) { if (s[i] && hist.jours[i].startsWith(String(an))) { let j = i; while (j + 1 < s.length && s[j + 1]) j++; const sub = hist.max.slice(i, j + 1).map(x => x || 0), km = i + sub.indexOf(Math.max(...sub)); EP.push({ a: hist.jours[i], b: hist.jours[j], n: j - i + 1, x: hist.max[km], v: BR ? BR.ville[km] : null }); i = j + 1; } else i++; } }
    const le = EP.slice().sort((a, b) => b.x - a.x).slice(0, 6).map(e => [`${jc(e.a)}${e.a !== e.b ? ` → ${jc(e.b)}` : ''}`, `${e.n}${NB}j`, ...(rid === 'france' ? [] : [e.v || '—']), ug(e.x)]);
    const sousR = R0 ? (rid === 'france' ? 'Jour de sable : au moins 5 des 49 grandes villes au-dessus de 40 µg/m³ sur une heure' : `Jour de sable : au moins une ville (${REP.filter(x => x.region === rid).map(x => x.nom).join(', ')}) au-dessus de ${R0.seuil_jour} µg/m³ sur une heure`) : '';
    // villes : repères de la francophonie et villes de France, du pic à venir le plus fort au plus faible
    const LV = [...REP.map(r => ({ ...r, ou: r.pays })), ...(J.villes || []).map(c => ({ ...c, ou: 'France' }))], s = slug(q);
    const lv = (s ? LV.filter(x => slug(x.nom).includes(s) || slug(x.ou).includes(s)) : LV.slice().sort((a, b) => ((b.pic && b.pic.v) || 0) - ((a.pic && a.pic.v) || 0)).slice(0, 12))
      .map(x => [html`${x.nom} <span class="sb3-ou2">· ${x.ou}</span>`, ug(x.maintenant), html`<${Niv} v=${x.maintenant}/>`, x.pic ? html`${ug(x.pic.v)} <span class="sb3-ou2">· ${x.pic.txt}</span>` : '—', x.boue ? `possible ${x.boue.txt}` : x.boue_inconnue ? 'pluie inconnue' : 'non']);
    const find = html`<label class="st-find"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" value=${q} placeholder="Ville ou pays" aria-label="Chercher une ville ou un pays" onInput=${e => setQ(e.target.value)}/></label>`;
    const comprendre = [['D’où vient ce sable ?', 'Le vent soulève la poussière du Sahara et la porte très loin. Vers l’Afrique de l’Ouest, l’harmattan la souffle surtout de novembre à mars (brume sèche du Sahel jusqu’au golfe de Guinée). Vers l’Europe, elle monte surtout au printemps et en été, quand une dépression se creuse près du Portugal. Au-dessus de l’Atlantique, elle traverse l’océan en 5 à 7 jours et arrive aux Antilles, en Haïti et en Guyane (brume de sable), surtout de mai à septembre.'],
      ['Que veulent dire ces chiffres ?', `La quantité de poussière du désert dans l’air près du sol, en microgrammes par mètre cube (µg/m³) : ${NIV.slice().reverse().slice(1).map(n => `${n[1]} au-dessus de ${n[0]}`).join(', ')}. Au-delà de 50, le ciel blanchit ou jaunit ; au-delà de 100, l’air est chargé et la visibilité baisse.`],
      REGS.length > 1 && ['Pourquoi pas le même seuil partout ?', `Près du désert, l’air est chargé de poussière presque tous les jours. Un « épisode » et un « jour de sable » y comptent donc à partir d’un seuil plus haut, choisi pour ne garder qu’environ un jour sur dix, les plus chargés : ${REGS.filter(r => r.id !== 'france').map(r => `${r.nom} ${ent(r.seuil)}${NB}µg/m³`).join(', ')}. En France : au moins 5 des 49 grandes villes au-dessus de 40${NB}µg/m³ (épisode : 5 villes au-dessus de 50).`],
      ['Qu’est-ce qu’une pluie salissante ?', 'Quand il pleut dans un air chargé de poussière, les gouttes la ramènent au sol : voitures, vitres et terrasses se couvrent d’une fine couche jaune ou orangée (on parle aussi de « pluie de boue »). Embellie la signale quand la pluie prévue tombe dans un air chargé.'],
      ['Et pour la santé ?', 'Un air très chargé en poussière peut gêner les personnes asthmatiques, les enfants et les personnes âgées : mieux vaut alors éviter les efforts dehors. Suivez les consignes des autorités sanitaires de votre pays.'],
      ['D’où viennent les données ?', 'Prévisions du service européen Copernicus (CAMS, ECMWF), servies par Open-Meteo, mises à jour toutes les 6 heures. Ce sont des prévisions de modèle, pas des mesures : un nuage de poussière peut arriver un peu plus tôt ou plus tard, ou être plus ou moins dense.']];
    return html`<main class="stp"><div class="st-in">${haut}
      ${chiffres.length > 0 && html`<${StBloc} titre=${`Le bilan de ${an}`} sous="Jours de sable depuis le 1er janvier, région par région"><${StChiffres} items=${chiffres}/></${StBloc}>`}
      ${prev && html`<${StBloc} titre=${`Les prochains jours : ${R0 ? R0.nom : 'France'}`} sous=${rid === 'france' ? 'Moyenne des 49 villes (trait épais) et ville la plus touchée (trait fin), heure par heure, en µg/m³' : 'Ville la plus touchée (trait fin) et moyenne des villes suivies (trait épais), toutes les 3 heures, en µg/m³'} droite=${!mob && rgSw}>
        ${mob && rgSw && html`<div style="margin:0 0 12px">${rgSw}</div>`}<${Prevision} ...${prev} seuil=${R0 ? R0.seuil : 50} mob=${mob}/></${StBloc}>`}
      ${hist && html`<${StBloc} titre=${`Les 12 derniers mois : ${R0 ? R0.nom : 'France'}`} sous=${`Ville la plus touchée chaque jour, en µg/m³ ; en couleur, les jours de sable. ${sousR}`} droite=${html`<button type="button" class="sb3-agr" onClick=${() => setPl(true)}>${mob ? 'Agrandir' : 'Agrandir le graphique'}</button>`}><${Annee} ...${hist} mob=${mob}/></${StBloc}>`}
      ${pl && hist && html`<${SvPlein} titre=${`Les 12 derniers mois : ${R0 ? R0.nom : 'France'}`} close=${() => setPl(false)}><p class="st-mu">${sousR}</p><${Annee} ...${hist} mob=${mob} big=${true}/></${SvPlein}>`}
      ${hist && html`<div class="st-2"><${StBloc} titre=${`Les plus gros épisodes de ${an}`} sous=${`${R0 ? R0.nom : 'France'} · ${EP.length} épisode${EP.length > 1 ? 's' : ''} depuis le 1er janvier`}>${le.length ? html`<div class="sb3-t">${rid === 'france' ? html`<${StTab} tetes=${['Épisode', 'Durée', 'Pic']} lignes=${le} al=${['l', 'r', 'r']}/>` : html`<${StTab} tetes=${['Épisode', 'Durée', 'Ville (pic)', 'Pic']} lignes=${le} al=${['l', 'r', 'l', 'r']}/>`}</div>` : html`<p class="st-mu">Aucun jour de sable depuis le 1er janvier.</p>`}</${StBloc}>
        <${StBloc} titre="Jours de sable par mois" sous=${`${R0 ? R0.nom : 'France'}, en ${an}`}><${ParMois} cnt=${cnt} mob=${mob}/></${StBloc}></div>`}
      ${LV.length > 0 && html`<${StBloc} titre="Ville par ville" sous=${s ? 'Villes trouvées' : 'Les 12 villes les plus exposées ces prochains jours ; cherchez une ville ou un pays'} droite=${find}>${lv.length ? html`<div class="sb3-t"><${StTab} tetes=${['Ville', 'Maintenant', 'Niveau', 'Pic à venir', 'Pluie salissante']} lignes=${lv} al=${['l', 'r', 'l', 'r', 'l']}/></div>` : html`<p class="st-mu">Aucune ville ne correspond.</p>`}</${StBloc}>`}
      <${StComp} q=${comprendre.filter(Boolean)}/>
    </div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
