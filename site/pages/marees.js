// page de suivi « Marées » (#marees), sur le modèle de Cyclones : grande carte des ports de la francophonie qu'on déplace et qu'on zoome,
// titre et réponse posés dessus, fiche du port à droite (tiroir sur téléphone) ; dessous : chiffres du jour, calendrier des coefficients,
// les 8 jours du port, grandes marées, tous les ports, Comprendre. Données : branche marees (d/marees/jour.json, d/marees/ports/<id>.json),
// côtes : img/marees/cotes-monde.json et cotes-<zone>.json, lus quand on les affiche (Natural Earth, outils/marees_cotes.py)
(window.EMB_PAGES = window.EMB_PAGES || {}).marees = E => {
  const { html, useState, useEffect, useRef, NB, fr, MAJ, paris, useMob, StChiffres, StBloc, StTab, StComp } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  const cl = E.cl || ((v, a, b) => Math.max(a, Math.min(b, v)));
  const INK = '#13224A', MU = '#5B6680', ORANGE = '#E0700F', ROUGE = '#C3262F', BLEU = '#2563C9';
  // coefficient : couleur (mortes-eaux pâles → grandes marées orange, très grandes rouge)
  const CC = c => c >= 110 ? ROUGE : c >= 95 ? ORANGE : c >= 70 ? '#2F6FD6' : c >= 45 ? '#7FA6E0' : '#B9CCEA';
  const TEAL = '#4FC9B8', GRIS = '#9AA6BA';
  const PRINC = { atlantique: 'brest', mediterranee: 'marseille', 'amerique-nord': 'quebec', antilles: 'pointe-a-pitre', afrique: 'abidjan', 'ocean-indien': 'pointe-des-galets', pacifique: 'noumea' };
  const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const hh = s => s ? `${+s.slice(11, 13)}${NB}h${NB}${s.slice(14, 16)}` : '—';
  const m1 = z => ok(z) ? `${fr((+z).toFixed(1))}${NB}m` : '—', m2 = z => ok(z) ? `${fr((+z).toFixed(2))}${NB}m` : '—';
  const pj = d => paris(Date.parse(d + 'T12:00:00Z'));
  const jour = d => { const p = pj(d); return `${p.j} ${p.d === 1 ? '1er' : p.d} ${p.m}`; }, jc = d => { const p = pj(d); return `${p.j.slice(0, 3)}. ${p.d}`; };
  const dCourt = d => { const p = pj(d); return `${p.j.slice(0, 3)}. ${p.d === 1 ? '1er' : p.d} ${MC[+d.slice(5, 7) - 1]}`; };
  // référence des hauteurs : zéro des cartes du SHOM (ports français) ou plus basse mer calculée (ailleurs)
  const refTxt = p => p && p.ref === 'zh' ? 'au-dessus du zéro des cartes, comme dans les annuaires du SHOM' : 'au-dessus de la plus basse mer calculée (le zéro des cartes local peut différer de quelques dizaines de centimètres)';
  const court = n => String(n || '').replace(/\s*\((?:près de )?([^)]*)\)$/, (x, y) => /^(Groix|Noirmoutier|Gambier|Wallis|Futuna|Mahé|Rodrigues|Saint-Martin|Gaspé)$/.test(y) ? ` (${y})` : '').replace(/^Port-Tudy \(Groix\)$/, 'Groix');
  const dkm = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(Math.min(1, x))); };
  // date locale (AAAA-MM-JJ) d'un instant dans un fuseau
  const FMT = {}, dateTz = (ms, tz) => { try { return (FMT[tz] || (FMT[tz] = new Intl.DateTimeFormat('fr-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }))).format(ms); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } };
  const plusJ = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  // écart du fuseau du port avec Paris, en heures (0 : même heure)
  const ecartH = (P, now) => { const s = (P.pm || [])[0] || (P.bm || [])[0]; if (!s) return 0; const o = s.h.slice(16), m = /([+-])(\d\d):(\d\d)/.exec(o); if (!m) return 0; const port = (m[1] === '-' ? -1 : 1) * (+m[2] + +m[3] / 60);
    const pa = -new Date(now).getTimezoneOffset() / 60, par = (() => { try { const x = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' }).formatToParts(now).find(q => q.type === 'timeZoneName').value; const r = /GMT([+-]\d+)?(?::(\d\d))?/.exec(x); return r && r[1] ? +r[1] + (r[2] ? Math.sign(+r[1]) * r[2] / 60 : 0) : 0; } catch (e) { return pa; } })(); return Math.round((port - par) * 2) / 2; };

  const CSS = `.ma3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0E1A33;color:#fff}.ma3-map{position:relative;overflow:hidden;background:#1F416E}
.ma3-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.ma3-ti h1{margin:0;color:#fff;font-size:36px;line-height:1.05;letter-spacing:-.02em}.ma3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.ma3-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.ma3-vd b{font-size:20px;color:#fff;letter-spacing:-.01em}
.ma3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13.5px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.ma3-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#58C4A4}.ma3-p1 i{background:#F6A54C}.ma3-p2 i{background:#E5612A}
.ma3-sw{display:flex;gap:8px;flex-wrap:wrap}.ma3-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.ma3-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px}.ma3-sw button[aria-pressed=true]{background:#fff;color:${INK};border-color:#fff}.ma3-sw button[aria-pressed=true] em{color:${MU}}
.ma3-d .ma3-top{position:absolute;z-index:2;left:max(24px,calc((100vw - 1240px)/2));top:18px;right:470px;display:flex;flex-direction:column;align-items:flex-start;gap:11px}.ma3-d .ma3-sw{gap:6px}.ma3-d .ma3-sw button{height:34px;padding:0 12px;font-size:13.5px}
.ma3-top{pointer-events:none}.ma3-top>*{pointer-events:auto}
.ma3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:${INK};border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.ma3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.82);color:#C8D2E2;font-size:12.5px;min-height:38px;box-sizing:border-box}.ma3-sb b{color:#fff;font-weight:600}.ma3-sb .ma3-sbl{margin-left:auto;color:#AEB9CB;display:inline-flex;flex-wrap:wrap;gap:4px 12px;align-items:center}
.ma3-lg{display:inline-flex;align-items:center;gap:5px}.ma3-lg i{display:block;width:9px;height:9px;border-radius:50%}
.ma3-ti2{position:relative;background:#fff;color:${INK};border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.ma3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.ma3-lgm{margin:0;padding:0 16px 16px;font-size:12px;color:${MU};line-height:1.5}.ma3-lgm .ma3-lg{margin-right:10px}
.ma3-m .ma3-top{position:absolute;z-index:2;left:14px;right:14px;top:10px;display:flex;flex-direction:column;gap:3px;align-items:flex-start}.ma3-m .ma3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.ma3-m .ma3-ti h1{font-size:22px;line-height:1.15}.ma3-m .ma3-ti p{margin:0;font-size:12.5px;white-space:nowrap}.ma3-m .ma3-gr{height:120px}
.ma3-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.ma3-un.ma3-unl{white-space:normal}.ma3-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#58C4A4}.ma3-un i.ma3-i1{background:#F6A54C}.ma3-un i.ma3-i2{background:#E5612A}
.ma3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.ma3-bas::-webkit-scrollbar{display:none}.ma3-m .ma3-sw{flex-wrap:nowrap}.ma3-m .ma3-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
/* carte qu'on déplace et qu'on zoome (Geste, même code que Cyclones) */
.ma3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.ma3-ge:active{cursor:grabbing}
.ma3-ws{position:absolute;inset:0;overflow:hidden}.ma3-ws svg{position:absolute;left:0;top:0;display:block}
.ma3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.ma3-ob,.ma3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.ma3-ob{width:36px;padding:0}.ma3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.ma3-ob:hover,.ma3-ens:hover{background:rgba(25,40,70,.92)}
.ma3-rp{padding:0 12px 0 10px}.ma3-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}.ma3-ob[aria-pressed=true]{background:#fff;color:${INK}}
.ma3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.ma3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.ma3-mk{position:absolute;transform:translate(-50%,-50%);border:0;background:none;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;width:26px;height:26px}.ma3-mk i{display:block;width:13px;height:13px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 4px rgba(255,255,255,.14)}.ma3-mk.ma3-on i{width:18px;height:18px;border-width:3px;box-shadow:0 0 0 6px rgba(255,255,255,.3)}
.ma3-mk.ma3-zn i{width:20px;height:20px;border-width:3px}
.ma3-et{position:absolute;white-space:nowrap;background:rgba(14,26,51,.86);color:#fff;border-radius:8px;padding:3px 8px;font:600 13px Geist,system-ui,sans-serif;line-height:18px}.ma3-vi .ma3-et{pointer-events:none}.ma3-et em{font-style:normal;font-weight:400;color:#C8D2E2}.ma3-on .ma3-et{background:#fff;color:${INK}}.ma3-on .ma3-et em{color:${MU}}
.ma3-vi{position:absolute;transform:translate(-50%,-50%);pointer-events:none;width:12px;height:12px}.ma3-vi i{display:block;width:10px;height:10px;transform:rotate(45deg);background:#FFD45A;border:1.5px solid #0E1A33}
.ma3-pt{position:absolute;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;background:#C8D2E2;opacity:.75;pointer-events:none}
/* fiche du port */
.ma3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.ma3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${MU}}
.ma3-nm h2{margin:0;font:700 30px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:${INK}}.ma3-nm span{display:block;font-size:13.5px;color:${MU};margin-top:3px}
.ma3-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.ma3-dl div{min-width:0}.ma3-dl dt{font-size:12px;color:${MU}}.ma3-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:${INK};line-height:1.3}.ma3-dl dd small{display:block;font-size:12.5px;font-weight:400;color:${MU}}.ma3-dl .ma3-big dd{font-size:26px;letter-spacing:-.01em;line-height:1.15}
.ma3-cf{display:inline-flex;align-items:center;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700;margin-left:6px;vertical-align:3px;color:#fff}
.ma3-mt{margin:0;font-size:13.5px;color:${INK};line-height:1.4}.ma3-mt b{font-weight:700}
.ma3-note{border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.45;background:#EEF3FA;color:${INK}}.ma3-note.ma3-nw{background:#FFF0DB}
.ma3-src{margin:0;font-size:12px;color:${MU};line-height:1.45}
.ma3-jn{display:flex;align-items:center;justify-content:space-between;gap:8px}.ma3-jn b{font-size:14px}.ma3-jn button{border:1px solid #E6E2DA;background:#fff;border-radius:999px;width:32px;height:32px;font:600 16px Geist,system-ui,sans-serif;color:${INK};cursor:pointer}.ma3-jn button:disabled{opacity:.35;cursor:default}
.ma3-cb svg{display:block;font-family:Geist,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.ma3-ls{margin:0;padding:0;list-style:none;font-size:14px}.ma3-ls li{display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid #E6E2DA;padding:8px 0}.ma3-ls li button{border:0;background:none;padding:0;font:600 14px Geist,system-ui,sans-serif;color:${INK};cursor:pointer;text-align:left}.ma3-ls li button:hover{text-decoration:underline}.ma3-ls li span{color:${MU};text-align:right;font-variant-numeric:tabular-nums}
/* calendrier des coefficients */
.ma3-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.ma3-cal>span{min-width:0;border-radius:8px;padding:6px 7px 7px;background:#F4F1EB;display:flex;flex-direction:column;gap:2px;font-variant-numeric:tabular-nums}.ma3-cal>span.ma3-vide{background:none}
.ma3-cal .ma3-ch{background:none;padding:0 2px 2px;font-size:12px;color:${MU};font-weight:600}.ma3-cal small{font-size:11.5px;color:${MU}}.ma3-cal b{font-size:17px;line-height:1.1}.ma3-cal em{font-style:normal;font-size:12px;color:${MU}}.ma3-cal .ma3-auj{outline:2px solid ${INK};outline-offset:-2px}
.ma3-cll{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:10px;font-size:12.5px;color:${MU}}.ma3-cll span{display:inline-flex;align-items:center;gap:6px}.ma3-cll i{display:block;width:12px;height:12px;border-radius:3px}
.ma3-zsw{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.ma3-zsw button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13.5px Geist,system-ui,sans-serif;color:${INK};cursor:pointer}.ma3-zsw button[aria-pressed=true]{background:${INK};border-color:${INK};color:#fff}
.ma3-ev{white-space:nowrap;font-variant-numeric:tabular-nums}.ma3-ev b{color:${INK}}.ma3-epm{color:#1D4FA0}.ma3-ebm{color:${MU}}
.ma3-lk{border:0;background:none;padding:0;font:inherit;font-weight:700;color:${INK};cursor:pointer;text-align:left}.ma3-lk:hover{text-decoration:underline}
.st-2>.ma-l16{flex:1.6}
@media (max-width:899px){.ma3-fi{padding:12px 16px 16px}.ma3-nm h2{font-size:26px}.ma3-cal{gap:3px}.ma3-cal>span{padding:5px 4px 6px}.ma3-cal b{font-size:15px}}`;
  const css = () => { if (!document.getElementById('css-marees3')) { const s = document.createElement('style'); s.id = 'css-marees3'; s.textContent = CSS; document.head.appendChild(s); } };

  // largeur réelle d'un bloc (ref de rappel)
  const useLarg = () => { const [el, setEl] = useState(null), [w, setW] = useState(0); useEffect(() => { if (!el) return; setW(Math.round(el.clientWidth)); if (!window.ResizeObserver) return; const o = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width))); o.observe(el); return () => o.disconnect(); }, [el]); return [setEl, w]; };

  // ---------- déplacement et zoom de la carte (code de Cyclones : pointeurs suivis et capturés, pincement à deux doigts, double toucher ×2,
  // Ctrl + molette ou pavé tactile, boutons − et +, « Vue d'ensemble » ; téléphone : en vue d'ensemble un doigt déplace à l'horizontale et la page défile à la verticale,
  // une fois zoomé un doigt déplace dans tous les sens) ; « outils » : place des boutons ; « plus » : boutons ajoutés (repères)
  const PINCE = 'emb-ma-pince';
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, plus }) {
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
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; const r = el.current.getBoundingClientRect(); zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; }
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1;
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - b0.s) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="ma3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="ma3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="ma3-ou" style=${outils}>${plus}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="ma3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="ma3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="ma3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // étiquettes des repères (code de Cyclones) : à droite, à gauche, dessous ou dessus, là où elles ne touchent ni une autre étiquette, ni un autre repère,
  // ni ce qui est posé sur la carte (zone libre z) ; sinon le texte court ; sinon rien (le point reste)
  // l.ts : textes du plus long au plus court ; l.force : le repère choisi garde son nom même s'il touche un autre point (jamais sous ce qui est posé sur la carte)
  const placeEti = (L, z) => { const pris = L.map(l => [l.x - 11, l.y - 11, l.x + 11, l.y + 11, l]), lw = t => t.length * 7.1 + 18, H2 = 12, res = new Map();
    for (const l of L) { let ok2 = null;
      for (const passe of l.force ? [0, 1] : [0]) {
        for (const t of l.ts) { const w = lw(t);
          for (const [c, bx] of [['d', [l.x + 14, l.y - H2, l.x + 14 + w, l.y + H2]], ['g', [l.x - 14 - w, l.y - H2, l.x - 14, l.y + H2]], ['b', [l.x - w / 2, l.y + 14, l.x + w / 2, l.y + 14 + 2 * H2]], ['h', [l.x - w / 2, l.y - 14 - 2 * H2, l.x + w / 2, l.y - 14]]]) {
            if (bx[0] < z[0] || bx[2] > z[2] || bx[1] < z[1] || bx[3] > z[3]) continue;
            if (z[4] && z[4].some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
            if (pris.some(q => q[4] !== l && (!passe || q[4].ts !== undefined && res.has(q[4])) && bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
            ok2 = { c, t, w }; pris.push([...bx, l]); break; }
          if (ok2) break; }
        if (ok2) break; }
      res.set(l, ok2); }
    return res; };
  const POS = { d: 'left:26px;top:50%;transform:translateY(-50%)', g: 'right:26px;top:50%;transform:translateY(-50%)', b: 'left:50%;top:26px;transform:translateX(-50%)', h: 'left:50%;bottom:26px;transform:translateX(-50%)' };

  // la marée d'un port : prochaines pleine et basse mers, hauteur prévue maintenant
  const proch = (L, now) => (L || []).find(x => x && x.h && Date.parse(x.h) > now) || null;
  const hautMaint = (C, now) => { if (!C || !C.t0 || !(C.z || []).length) return null; const i = (now - Date.parse(C.t0)) / 6e4 / (C.pas_min || 10), k = Math.floor(i); if (k < 0 || k + 1 >= C.z.length) return null;
    const a = C.z[k], b = C.z[k + 1]; if (!ok(a) || !ok(b)) return null; return { z: a + (b - a) * (i - k), monte: b > a }; };

  // courbe de la marée d'un jour au port : la courbe calculée (pas de 10 ou 20 min) ; pleines et basses mers marquées ; trait « maintenant » ; lecture au doigt
  function Courbe({ P, D, j, now, mob }) {
    const [ref, W0] = useLarg(), [hx, lec] = E.useLecture ? E.useLecture() : [null, {}], W = Math.max(260, W0 || 0), H = mob ? 172 : 160, pl = 30, pr = 8, pt = 22, pb = 20;
    const C = D && D.courbe ? D.courbe : P.courbe, pas = (C && C.pas_min) || 10, t0 = C && C.t0 ? C.t0.slice(0, 10) : null, k = t0 ? Math.round((Date.parse(j + 'T12:00:00Z') - Date.parse(t0 + 'T12:00:00Z')) / 864e5) : -1, n = 1440 / pas;
    const z = C && k >= 0 && (C.z || []).length >= (k + 1) * n + 1 ? C.z.slice(k * n, (k + 1) * n + 1) : null;
    const src = D || P, ev = [...(src.pm || []).filter(x => x.h.slice(0, 10) === j).map(x => ({ ...x, pm: 1 })), ...(src.bm || []).filter(x => x.h.slice(0, 10) === j)].filter(x => ok(x.z));
    const vals = [...(z || []).filter(ok), ...ev.map(x => x.z)]; if (!vals.length) return html`<p class="ma3-src">Pas de courbe pour ce jour.</p>`;
    const lo = Math.min(0, ...vals), hi0 = Math.max(...vals), pasY = hi0 - lo > 8 ? 4 : hi0 - lo > 3 ? 2 : hi0 - lo > 1.2 ? 1 : hi0 - lo > .5 ? .2 : .1, hi = Math.ceil((hi0 + pasY * .3) / pasY) * pasY;
    const X = m => pl + (W - pl - pr) * m / 1440, Y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), gr = []; for (let v = Math.ceil(lo / pasY) * pasY; v <= hi + 1e-9; v += pasY) gr.push(+v.toFixed(2));
    let d = ''; (z || []).forEach((u, i) => { if (ok(u)) d += (d ? 'L' : 'M') + `${X(i * pas).toFixed(1)} ${Y(u).toFixed(1)}`; });
    const mn = s => +s.slice(11, 13) * 60 + +s.slice(14, 16), auj = j === dateTz(now, P.tz), mNow = auj && C && C.t0 ? (now - Date.parse(C.t0)) / 6e4 - k * 1440 : null;
    const eti = E.sansChevauchement ? E.sansChevauchement(ev.map(x => ({ x: X(mn(x.h)), y: x.pm ? Y(x.z) - 9 : Y(x.z) + 17, t: hh(x.h), f: 12, ancre: 'middle', p: 1, dys: x.pm ? [0, -12] : [0, 12] })), { W, haut: 2, bas: H - pb + 4 }) : [];
    const iv = hx != null && z ? cl(Math.round((hx - pl) / (W - pl - pr) * 1440 / pas), 0, z.length - 1) : null, zv = iv != null && ok(z[iv]) ? z[iv] : null, mv = iv != null ? iv * pas : 0;
    const hmTxt = m => `${Math.floor(m / 60) % 24}${NB}h${NB}${String(Math.round(m % 60)).padStart(2, '0')}`;
    return html`<div class="ma3-cb" ref=${ref}>${W0 > 0 && html`<svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label=${`Hauteur de la mer à ${P.nom}, ${jour(j)}`} ...${z ? lec : {}}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/><text x=${pl - 5} y=${Y(v) + 4} text-anchor="end" font-size="11" fill=${MU}>${fr(v)}</text>`)}
      ${[0, 6, 12, 18, 24].map(h => html`<text x=${X(h * 60)} y=${H - 5} text-anchor=${h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} font-size="11" fill=${MU}>${h}${NB}h</text>`)}
      ${d && html`<path d=${`${d}L${X(1440).toFixed(1)} ${Y(lo)}L${X(0).toFixed(1)} ${Y(lo)}Z`} fill=${BLEU} opacity=".1"/><path d=${d} fill="none" stroke=${BLEU} stroke-width="2.5" stroke-linejoin="round"/>`}
      ${mNow != null && mNow >= 0 && mNow <= 1440 && html`<line x1=${X(mNow)} x2=${X(mNow)} y1=${pt - 6} y2=${H - pb} stroke=${ORANGE} stroke-width="1.5"/><text x=${cl(X(mNow), pl + 30, W - pr - 30)} y=${pt - 9} text-anchor="middle" font-size="11" font-weight="700" fill="#B0601C">maintenant</text>`}
      ${ev.map(x => html`<circle cx=${X(mn(x.h))} cy=${Y(x.z)} r="4" fill="#fff" stroke=${x.pm ? '#1D4FA0' : MU} stroke-width="2"/>`)}
      ${eti.map(l => html`<text x=${l.x} y=${l.y} text-anchor="middle" font-size="12" font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${l.t}</text>`)}
      ${zv != null && E.Bulle && html`<${E.Bulle} x=${X(mv)} W=${W} T=${pt} H=${H - pb} titre=${hmTxt(mv)} lignes=${[['Hauteur', BLEU, m2(zv)]]}/>`}
    </svg>`}</div>`;
  }

  // textes du référencement d'un port (mêmes variables que le serveur, seo/pages.json « marees_port ») : jour, heures des pleines et basses mers, coefficients
  const seoPort = (P, D, now) => { const src = D || P, auj = dateTz(now, P.tz), du = L => (L || []).filter(x => x && x.h && x.h.slice(0, 10) === auj), pm = du(src.pm), bm = du(src.bm), et = L => L.map(x => hh(x.h)).join(' et ') || null;
    const co = P.coef ? pm.map(x => x.coef).filter(ok) : []; return { nom: court(P.nom), nom_long: P.nom, pays: P.pays, jour: jour(auj), pm: et(pm), bm: et(bm), coef: co.length ? co.join(' puis ') : null, coef_ok: !!P.coef }; };
  return function Marees({ port }) {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [cotes, setCotes] = useState({}), [vue, setVue] = useState(null), [sel, setSel] = useState(port || null), [kj, setKj] = useState(0), [det, setDet] = useState({}), [zt, setZt] = useState(null);
    const litCotes = id => { if (cotes[id] !== undefined) return; setCotes(o => ({ ...o, [id]: null })); fetch('img/marees/cotes-' + id + '.json').then(r => r.ok ? r.json() : false).catch(() => false).then(x => setCotes(o => ({ ...o, [id]: x }))); };
    const [hT, setHT] = useState(null);   // [bas, droite] du titre posé sur la carte (ordinateur)
    const mesT = el => { if (!el || mob) return; const r = [Math.round(el.offsetTop + el.offsetHeight), Math.round(el.offsetLeft + Math.max(...[...el.children].map(c => c.offsetLeft + c.offsetWidth)))]; if (!hT || Math.abs(r[0] - hT[0]) > 4 || Math.abs(r[1] - hT[1]) > 8) setHT(r); };
    // repères de décor (noms des régions et des autres ports, petits points des ports sur le monde, ville) : masqués par défaut, activables ;
    // les régions et les ports restent (points à toucher), avec l'étiquette de la région à coefficient, du port choisi et du port le plus proche
    const [rep, setRep] = useState(() => { try { return localStorage.getItem('embellie-marees-reperes2') === '1'; } catch (e) { return false; } });
    const basc = () => { const n = !rep; setRep(n); try { localStorage.setItem('embellie-marees-reperes2', n ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    useEffect(() => { css(); const t0 = document.title; document.title = 'Marées · Embellie'; document.body.classList.add('ocean');
      E.charge('marees').then(setJ).catch(e => { console.warn(e); setErr(true); });
      litCotes('monde');
      return () => { document.title = t0; document.body.classList.remove('ocean'); }; }, []);
    const now = Date.now();
    const PS = J ? (J.ports || []).filter(p => p && p.id && ok(p.la) && ok(p.lo)) : [], ZS = J ? (J.zones || []).filter(z => z && z.id && (z.ports || []).length) : [];
    const ville = E.ville ? E.ville() : null;
    // le port le plus proche de la ville choisie
    const pv = ville && PS.length ? PS.map(p => [dkm(ville.la, ville.lo, p.la, p.lo), p]).sort((a, b) => a[0] - b[0])[0] : null, dv = pv ? Math.round(pv[0]) : null, Pv = pv ? pv[1] : null;
    const vue0 = vue || (Pv ? Pv.zone : 'monde'), Z = ZS.find(z => z.id === vue0) || null;
    const selId = sel || (Z && Pv && Pv.zone === Z.id ? Pv.id : Z ? (PS.find(p => p.id === PRINC[Z.id] && p.zone === Z.id) || PS.find(p => p.zone === Z.id) || {}).id : Pv && !vue ? Pv.id : null);
    const P = PS.find(p => p.id === selId) || null, D = P ? det[P.id] : null;
    // détail du port (8 jours, courbe complète) : lu à la demande ; en cas d'échec, on garde ce que donne jour.json (aujourd'hui et demain)
    useEffect(() => { if (!P || det[P.id] !== undefined) return; setDet(o => ({ ...o, [P.id]: null }));
      fetch(E.img('marees', 'ports/' + P.id + '.json') + (J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : ''), { cache: 'no-cache' }).then(r => r.ok ? r.json() : false).catch(() => false).then(x => setDet(o => ({ ...o, [P.id]: x || false }))); }, [P && P.id]);
    useEffect(() => setKj(0), [P && P.id]);

    const retard = J && J.maj && now - Date.parse(J.maj) > 36 * 36e5;
    const C = J ? J.coef || {} : {}, CJ = (C.jours || []).filter(c => c && c.date), G = J ? (J.grandes || []).filter(Boolean) : [], g0 = G[0];
    const oj = dateTz(now, 'Europe/Paris'), cAuj = CJ.find(c => c.date === oj), cDem = CJ.find(c => c.date === plusJ(oj, 1));

    // ---------- carte : dimensions et place prise par ce qui est posé dessus (comme Cyclones)
    const hhd = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hhd - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(540, innerHeight - hhd)));
    const hautT = mob ? 66 : hT ? hT[0] + 10 : 250, PNd = Math.max(16, (Wv - 1240) / 2), PN = PNd + 380 + 24;   // hautT : hauteur du titre posé sur la carte (mesurée sur ordinateur, les boutons des régions peuvent tenir sur deux lignes) ; PN : de la fiche (380 px, à max(16 px, (écran − 1240) / 2) du bord droit) au bord droit, avec 24 px d'écart
    const mg = mob ? [hautT + 8, 12, TIROIR + RUB + 24, 12] : [hautT, PN, 56, 30];   // [haut, droite, bas, gauche] : zone libre pour les points
    // ce qui est posé sur la carte (titre, boutons, fiche, bandeau) : ni point ni étiquette dessous
    const OBS = mob ? [[0, 0, Wv, hautT], [0, Hm - TIROIR - RUB - 14, Wv, Hm], [Wv - 250, Hm - TIROIR - RUB - 64, Wv, Hm]]
      : [[0, 0, Math.max(...(hT ? [hT[1]] : [Wv - PN - 30])), hautT - 4], [Wv - PN + 16, 0, Wv, Hm], [0, Hm - 42, Wv, Hm], [0, Hm - 96, Math.max(24, (Wv - 1240) / 2) + 300, Hm]];
    const dessous = (x, y) => OBS.some(o => x > o[0] - 8 && x < o[2] + 8 && y > o[1] - 8 && y < o[3] + 8);
    const zoneLib = [4, 2, Wv - 4, Hm - 2, OBS];
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:52px`;

    // projection d'une vue : zone (cadre des côtes, mis à l'échelle pour faire tenir les ports dans la zone libre) ou monde (bande −30° à 58°, la carte fait le tour de la Terre)
    useEffect(() => { if (Z) litCotes(Z.id); }, [Z && Z.id]);
    const CZ = Z ? cotes[Z.id] || null : null, CM = cotes.monde || null;
    const fx0 = mg[3], fy0 = mg[0], fw = Wv - mg[1] - mg[3], fh = Hm - mg[0] - mg[2];
    let proj = null;
    if (Z) { const bb = Z.bbox, ca = (CZ && CZ.cadre) || bb, l360 = !!Z.lon360, k = Math.cos((bb[1] + bb[3]) / 2 * Math.PI / 180), bw = (bb[2] - bb[0]) * k, bh = bb[3] - bb[1], sx = Math.min(fw / bw, fh / bh);
      const L = lo => l360 ? ((lo % 360) + 360) % 360 : lo, ox = fx0 + (fw - bw * sx) / 2 - (bb[0] - ca[0]) * k * sx, oy = fy0 + (fh - bh * sx) / 2 - (ca[3] - bb[3]) * sx;
      proj = { k, sx, ox, oy, ca, X: lo => ox + (L(lo) - ca[0]) * k * sx, Y: la => oy + (ca[3] - la) * sx, CW: (ca[2] - ca[0]) * k * sx, CH: (ca[3] - ca[1]) * sx, monde: false }; }
    else { // monde : sur ordinateur, toutes les régions tiennent dans la zone libre ; sur téléphone, une centaine de degrés de large (on fait glisser pour le reste)
      const zl = ZS.map(z => { const ps = PS.filter(p => p.zone === z.id); let lo = ps.reduce((s, p) => s + (z.lon360 ? (p.lo + 360) % 360 : p.lo), 0) / Math.max(1, ps.length); return lo > 180 ? lo - 360 : lo; }).sort((a, b) => a - b);
      let arc = zl.length ? [360, -28] : [205, -50]; zl.forEach((a, i) => { const fin = zl[(i + zl.length - 1) % zl.length] + (i ? 360 : 0), sp = fin - a; if (sp < arc[0]) arc = [sp, a + sp / 2]; });
      const la1 = 58, la0 = -30, sx = Math.min(fh / (la1 - la0), mob ? fw / 100 : fw / (arc[0] + 30)), W = 360 * sx, oy = fy0 + (fh - (la1 - la0) * sx) / 2 - (75 - la1) * sx;
      proj = { k: 1, sx, ox: 0, oy, W, ca: [-180, -58, 180, 75], X: lo => (lo + 180) * sx, Y: la => oy + (75 - la) * sx, monde: true, c: mob ? -28 : ((arc[1] + 540) % 360) - 180 }; }
    // vue de départ : la zone tient dans la zone libre ; le monde est centré sur la ville choisie (téléphone), sinon sur l'Atlantique (téléphone) ou sur toutes les régions (ordinateur)
    const cLon = Pv && mob ? Pv.lo : proj.c, dec = proj.monde ? Math.round(proj.X(cLon) - (fx0 + fw / 2)) : 0;
    const v0 = proj.monde ? { s: 1, x: -dec, y: 0 } : { s: 1, x: 0, y: 0 };
    const borne = proj.monde ? n => { const sMin = Math.min(1, Wv / proj.W), s = cl(n.s, sMin, 6), W = proj.W * s; const x = ((n.x % W) + W) % W - W;   // la Terre se répète : même plus étroite que l'écran (grand écran), le cadrage de départ (dec) est gardé
        const y0 = proj.oy + (75 - 58) * proj.sx, y1 = proj.oy + (75 + 30) * proj.sx; return { s, x, y: cl(n.y, Math.min(fy0 - y0 * s, Hm - mg[2] - y1 * s), Math.max(fy0 - y0 * s, Hm - mg[2] - y1 * s)) }; }
      : n => { const s = cl(n.s, 1, 14), a = Wv / 2, b = Hm / 2; return { s, x: cl(n.x, a - (proj.ox + proj.CW) * s, a - proj.ox * s), y: cl(n.y, b - (proj.oy + proj.CH) * s, b - proj.oy * s) }; };

    const coefDe = p => { const x = proch(p.pm, now); return p.coef && x && ok(x.coef) ? x.coef : null; };
    const coulP = p => p.coef ? (ok(coefDe(p)) ? CC(coefDe(p)) : '#7FA6E0') : p.faible ? GRIS : TEAL;
    const etiP = p => { const x = proch(p.pm, now), c = coefDe(p), n = court(p.nom);
    return { ts: p.faible ? [`${n} · marée très faible`, n] : x ? [`${n} · pleine mer ${hh(x.h)}${ok(c) ? ` · coef. ${c}` : ''}`, `${n} · ${hh(x.h)}${ok(c) ? ` · ${c}` : ''}`, n] : [n] }; };
    const choisir = p => { setSel(p.id); if (vue0 !== p.zone) setVue(p.zone); if (p.id !== port && E.port) E.port(p.id); };
    const zoneV = id => { setVue(id); setSel(null); if (port && E.port) E.port(null); };   // région ou monde : on quitte l'adresse du port
    // port donné par l'adresse (/marees/<port>) : choisi, et sa région affichée, dès que la liste des ports est lue
    useEffect(() => { const q = port && PS.find(x => x.id === port); if (!q) return; setSel(q.id); setVue(q.zone); }, [port, !!J]);
    const Padr = port ? PS.find(x => x.id === port) || null : null;
    // titre et description de l'onglet pour le port de l'adresse (le serveur les a déjà posés au chargement ; ici pour la navigation dans le site)
    useEffect(() => { if (!Padr) return; (window.EMB_MAREES = window.EMB_MAREES || {})[Padr.id] = seoPort(Padr, det[Padr.id] || null, Date.now()); if (E.tete) E.tete('marees-' + Padr.id); }, [Padr && Padr.id, !!det[port]]);

    // ---------- rendu de la carte pour une vue V = { s, x, y }
    const carteV = V => {
      const sc = V.s, X = lo => proj.X(lo) * sc + V.x, Y = la => proj.Y(la) * sc + V.y;
      const terreP = proj.monde ? CM && CM.terre : CZ && CZ.terre, lacs = !proj.monde && CZ && CZ.lacs;
      const ca = proj.monde ? CM && CM.bbox : CZ && CZ.cadre, tx = (n = 0) => `translate(${(V.x + (proj.monde ? n * proj.W * sc : (proj.ox))).toFixed(1)} ${(V.y + proj.oy * sc + (proj.monde ? 0 : 0)).toFixed(1)}) scale(${(sc * proj.sx * proj.k / 1000).toFixed(6)} ${(sc * proj.sx / 1000).toFixed(6)})`;
      // monde : le chemin est compté depuis −180° ; zone : depuis le coin du cadre (ox, oy tiennent compte du décalage)
      const tz = () => `translate(${(proj.ox * sc + V.x).toFixed(1)} ${(proj.oy * sc + V.y).toFixed(1)}) scale(${(sc * proj.sx * proj.k / 1000).toFixed(6)} ${(sc * proj.sx / 1000).toFixed(6)})`;
      const copies = proj.monde ? [0, 1, 2].filter(n => { const x0 = V.x + n * proj.W * sc; return x0 < Wv && x0 + proj.W * sc > 0; }) : [null];
      const L = [], pts = [];
      {
        if (proj.monde) {
          copies.forEach(n => { const dx = n * proj.W * sc;
            if (rep) PS.forEach(p => { const x = X(p.lo) + dx, y = Y(p.la); if (!dessous(x, y)) pts.push({ x, y, k: p.id + n }); });
            ZS.forEach(z => { const ps = PS.filter(p => p.zone === z.id); if (!ps.length) return; let lo = ps.reduce((s, p) => s + (z.lon360 ? (p.lo + 360) % 360 : p.lo), 0) / ps.length; if (lo > 180) lo -= 360; const la = ps.reduce((s, p) => s + p.la, 0) / ps.length;
              const c = z.coef && cAuj && (cAuj.c || []).length ? Math.max(...cAuj.c) : null;
              if (dessous(X(lo) + dx, Y(la))) return;
              L.push({ z, x: X(lo) + dx, y: Y(la), n, ts: rep ? [`${z.court}${ok(c) ? ` · coef. ${c}` : ` · ${ps.length} port${ps.length > 1 ? 's' : ''}`}`, z.court] : ok(c) ? [`${z.court} · coef. ${c}`, `coef. ${c}`] : [], col: ok(c) ? CC(c) : TEAL, p: z.id === (Pv && Pv.zone) ? 2 : 1 }); }); });
        } else {
          const vis = PS.filter(p => p.zone === Z.id).map(p => ({ p, x: X(p.lo), y: Y(p.la) })).filter(o => o.x > -30 && o.x < Wv + 30 && o.y > -30 && o.y < Hm + 30 && !dessous(o.x, o.y));
          vis.forEach(o => { const e = etiP(o.p), garde = rep || (P && o.p.id === P.id) || (Pv && o.p.id === Pv.id); L.push({ ...o, ...e, ts: garde ? e.ts : [], col: coulP(o.p), on: P && o.p.id === P.id, force: P && o.p.id === P.id, pr: (P && o.p.id === P.id ? 10 : 0) + (Pv && o.p.id === Pv.id ? 5 : 0) + (o.p.marnage_moy || 0) / 20 }); });
          L.sort((a, b) => b.pr - a.pr);
        }
      }
      const pl = placeEti(L, zoneLib);
      const vx = rep && ville && !proj.monde && !(Pv && dv < 8) ? { x: X(ville.lo), y: Y(ville.la) } : null, vxOk = vx && vx.x > 0 && vx.x < Wv && vx.y > 0 && vx.y < Hm && !dessous(vx.x, vx.y);
      const lv = vxOk ? { x: vx.x, y: vx.y, ts: [ville.nom] } : null;
      const qv = lv ? placeEti([lv], [zoneLib[0], zoneLib[1], zoneLib[2], zoneLib[3], [...(zoneLib[4] || []), ...[...pl.entries()].filter(([, q]) => q).map(([l, q]) => { const w = q.w; return q.c === 'd' ? [l.x + 14, l.y - 12, l.x + 14 + w, l.y + 12] : q.c === 'g' ? [l.x - 14 - w, l.y - 12, l.x - 14, l.y + 12] : q.c === 'b' ? [l.x - w / 2, l.y + 14, l.x + w / 2, l.y + 38] : [l.x - w / 2, l.y - 38, l.x + w / 2, l.y - 14]; }), ...L.map(l => [l.x - 11, l.y - 11, l.x + 11, l.y + 11])]]).get(lv) : null;
      const eTxt = (l, q) => { const a = q.t.split(' · '); return html`${a[0]}${a.length > 1 && html`<em>${' · ' + a.slice(1).join(' · ')}</em>`}`; };
      return html`<div class="ma3-ws">
        <svg width=${Wv} height=${Hm} viewBox=${`0 0 ${Wv} ${Hm}`} aria-hidden="true">
          ${terreP && (proj.monde ? copies.map(n => html`<path d=${terreP} transform=${tx(n)} fill="#1E2A44" stroke="#8A97AE" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`)
            : html`<path d=${terreP} transform=${tz()} fill="#1E2A44" stroke="#8A97AE" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${lacs && html`<path d=${lacs} transform=${tz()} fill="#1F416E" stroke="#8A97AE" stroke-width=".8" vector-effect="non-scaling-stroke"/>`}`)}
        </svg>
        ${pts.map(o => html`<span class="ma3-pt" key=${'p' + o.k} style=${`left:${o.x.toFixed(1)}px;top:${o.y.toFixed(1)}px`}></span>`)}
        ${vxOk && html`<span class="ma3-vi" style=${`left:${vx.x.toFixed(1)}px;top:${vx.y.toFixed(1)}px`}><i></i>${qv && html`<span class="ma3-et" style=${POS[qv.c]}>${ville.nom}</span>`}</span>`}
        ${L.map(l => { const q = pl.get(l); return l.z ? html`<button type="button" class="ma3-mk ma3-zn" key=${'z' + l.z.id + l.n} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${() => zoneV(l.z.id)} aria-label=${`${l.z.nom} : voir les ports`}><i style=${`background:${l.col}`}></i>${q && html`<span class="ma3-et" style=${POS[q.c]}>${eTxt(l, q)}</span>`}</button>`
            : html`<button type="button" class=${'ma3-mk' + (l.on ? ' ma3-on' : '')} key=${'m' + l.p.id} style=${`left:${l.x.toFixed(1)}px;top:${l.y.toFixed(1)}px`} onClick=${() => choisir(l.p)} aria-label=${`${l.p.nom} : voir ses marées`} aria-pressed=${!!l.on}><i style=${`background:${l.col}`}></i>${q && html`<span class="ma3-et" style=${POS[q.c]}>${eTxt(l, q)}</span>`}</button>`; })}
      </div>`; };

    // ---------- la fiche
    const nomV = ville ? ville.nom : '';
    const labF = p => p && Pv && p.id === Pv.id ? (dv <= 50 ? `Près de chez toi · ${dv <= 2 ? nomV : `à ${dv}${NB}km de ${nomV}`}` : `Port le plus proche de ${nomV} · ${dv}${NB}km`) : 'Port sélectionné';
    const Fiche = () => {
      if (err) return html`<div class="ma3-fi"><p class="ma3-lab">Données manquantes</p><div class="ma3-nm"><h2>Marées indisponibles</h2></div><p class="ma3-mt">Le calcul des marées n’a pas pu être chargé : on ne peut pas donner les horaires pour l’instant. Nouvel essai dans quelques minutes.</p><p class="ma3-src">Pour la navigation, utilisez les annuaires officiels (SHOM, Service hydrographique du Canada…).</p></div>`;
      if (!J) return html`<div class="ma3-fi"><p class="ma3-mt">Chargement des marées…</p></div>`;
      if (!P) return html`<div class="ma3-fi"><p class="ma3-lab">Les marées aujourd’hui</p><div class="ma3-nm"><h2>${PS.length} ports</h2><span>${ZS.length} régions de la francophonie · touchez une région, puis un port</span></div>
        ${cAuj && (cAuj.c || []).length > 0 && html`<dl class="ma3-dl"><div class="ma3-big"><dt>Coefficient aujourd’hui</dt><dd style=${`color:${Math.max(...cAuj.c) >= 95 ? CC(Math.max(...cAuj.c)) : INK}`}>${cAuj.c.join(' · ')}</dd></div><div><dt>Demain</dt><dd>${cDem ? (cDem.c || []).join(' · ') : '—'}</dd></div></dl><p class="ma3-src" style="margin-top:-4px">Le coefficient vaut pour la Manche, l’Atlantique et la mer du Nord (France, Belgique), d’après la marée de Brest.</p>`}
        ${g0 && html`<div class="ma3-note ma3-nw"><b>${g0.tres_grande ? 'Très grande' : 'Grande'} marée ${g0.quand || jour(g0.pic)}</b> : coefficient ${g0.c}${g0.debut !== g0.fin ? `, du ${jour(g0.debut)} au ${jour(g0.fin)}` : ''}.</div>`}
        <div><p class="ma3-lab" style="margin-bottom:4px">Plus fortes marées du jour</p><ul class="ma3-ls">${PS.filter(p => ok(p.marnage)).sort((a, b) => b.marnage - a.marnage).slice(0, 5).map(p => html`<li><button type="button" onClick=${() => choisir(p)}>${court(p.nom)}</button><span>${m1(p.marnage)} · ${p.pays}</span></li>`)}</ul></div>
        <p class="ma3-src">Écart entre la basse et la pleine mer aujourd’hui. Prédictions Embellie (constantes TICON-3).</p></div>`;
      const src = D || P, pm = proch(src.pm, now), bm = proch(src.bm, now), auj = dateTz(now, P.tz), hm = hautMaint(D && D.courbe ? D.courbe : P.courbe, now);
      const jours = D && D.courbe ? Array.from({ length: 8 }, (_, i) => plusJ(D.courbe.t0.slice(0, 10), i)).filter(d => d >= auj) : [auj];
      const j = jours[Math.min(kj, jours.length - 1)] || auj, ec = ecartH(P, now), quand = s => { const d = s.slice(0, 10); return d === auj ? '' : d === plusJ(auj, 1) ? 'demain ' : `${jc(d)}, `; }, quandP = s => { const d = s.slice(0, 10); return d === auj ? `de ${hh(s)}` : d === plusJ(auj, 1) ? `de demain, ${hh(s)}` : `du ${pj(d).j} ${pj(d).d} à ${hh(s)}`; };
      const zone = ZS.find(z => z.id === P.zone), marJ = D && D.marnage ? D.marnage[j] : j === auj ? P.marnage : null;
      const cf = x => P.coef && ok(x.coef) ? html`<span class="ma3-cf" style=${`background:${CC(x.coef)};color:${x.coef >= 70 ? '#fff' : INK}`}>coef. ${x.coef}</span>` : null;
      const fort = ok(marJ) && ok(P.marnage_moy) && P.marnage_moy > 0 ? marJ / P.marnage_moy : null;
      return html`<div class="ma3-fi">
        <p class="ma3-lab">${labF(P)}</p>
        <div class="ma3-nm"><h2>${P.nom}</h2><span>${P.pays}${zone ? ` · ${zone.court}` : ''}${ec ? ` · heure locale (${ec > 0 ? '+' : '−'}${fr(Math.abs(ec))}${NB}h sur Paris)` : ''}</span></div>
        ${P.faible ? html`<div class="ma3-note">Ici, la marée est très faible : la mer ne monte et ne descend que d’environ ${Math.max(10, Math.round((P.marnage_moy || .2) * 100 / 5) * 5)}${NB}cm. Le vent et la pression la font souvent varier davantage.</div>` : html`
        <dl class="ma3-dl"><div class="ma3-big"><dt>Prochaine pleine mer</dt><dd>${pm ? `${quand(pm.h)}${hh(pm.h)}` : '—'}</dd>${pm && html`<small style="font-size:13px;color:${MU}">${m1(pm.z)}${cf(pm)}</small>`}</div>
          <div class="ma3-big"><dt>Prochaine basse mer</dt><dd>${bm ? `${quand(bm.h)}${hh(bm.h)}` : '—'}</dd>${bm && html`<small style="font-size:13px;color:${MU}">${m1(bm.z)}</small>`}</div></dl>`}
        ${hm && html`<p class="ma3-mt">${hm.monte ? 'La mer monte' : 'La mer descend'} : <b>${m1(hm.z)}</b> prévus en ce moment.</p>`}
        <div><div class="ma3-jn"><button type="button" aria-label="Jour précédent" disabled=${kj <= 0} onClick=${() => setKj(Math.max(0, kj - 1))}>‹</button><b>${j === auj ? 'Aujourd’hui' : j === plusJ(auj, 1) ? 'Demain' : MAJ(jour(j))}</b><button type="button" aria-label="Jour suivant" disabled=${kj >= jours.length - 1} onClick=${() => setKj(Math.min(jours.length - 1, kj + 1))}>›</button></div>
          <${Courbe} P=${P} D=${D} j=${j} now=${now} mob=${mob}/></div>
        <dl class="ma3-dl">
          <div><dt>Marnage ${j === auj ? 'du jour' : 'ce jour-là'}</dt><dd>${m1(marJ)}<small>${ok(P.marnage_moy) ? `moyenne du port : ${m1(P.marnage_moy)}` : ''}${fort != null && !P.faible ? (fort >= 1.15 ? ' · marée forte' : fort <= .8 ? ' · marée faible' : '') : ''}</small></dd></div>
          ${P.coef && j && CJ.find(c => c.date === j) ? html`<div><dt>Coefficient${(CJ.find(c => c.date === j).c || []).length > 1 ? 's' : ''}</dt><dd>${(CJ.find(c => c.date === j).c || []).join(' · ') || '—'}<small>référence Brest</small></dd></div>`
            : html`<div><dt>Plus haute mer possible</dt><dd>${m1(P.zmax)}<small>${P.ref === 'zh' ? 'au-dessus du zéro des cartes' : 'au-dessus de la plus basse mer calculée'}</small></dd></div>`}
        </dl>
        ${P.surcote && ok(P.surcote.cm) && html`<div class=${'ma3-note' + (P.surcote.cm > 0 ? ' ma3-nw' : '')}><b>${P.surcote.cm > 0 ? 'Mer plus haute que prévu possible' : 'Mer plus basse que prévu possible'}</b> : environ ${P.surcote.cm > 0 ? '+' : '−'}${Math.abs(P.surcote.cm)}${NB}cm à la pleine mer ${quandP(P.surcote.h)}, à cause de la pression (${P.surcote.pression}${NB}hPa).</div>`}
        <p class="ma3-src">${retard ? html`<span style="color:#8A4B00;font-weight:600">Calcul du ${jour(J.date)} : mise à jour en retard (les horaires restent valables, la marée se calcule à l’avance). </span>` : ''}Prédiction Embellie d’après les constantes TICON-3, heures locales du port. Hauteurs ${refTxt(P)}. Pas pour la navigation.</p>
      </div>`; };

    // ---------- titre, réponse en une ligne, boutons des régions
    const pjd = paris(now), titreT = html`<div class="ma3-ti"><h1>${Padr ? `Marées ${court(Padr.nom)}` : 'Marées'}</h1><p>${mob ? `${pjd.j.slice(0, 3)}. ${pjd.d === 1 ? '1er' : pjd.d} ${MC[+oj.slice(5, 7) - 1]}` : `Horaires et coefficients dans les ports de la francophonie · ${jour(oj)} ${oj.slice(0, 4)}`}</p></div>`;
    const pmV = Pv ? proch((det[Pv.id] || Pv).pm, now) : null;
    const rep1 = err ? 'Horaires des marées : données indisponibles'
      : !J ? 'Chargement…'
      : Padr && !(Pv && Pv.id === Padr.id && dv <= 50) ? (pmA => Padr.faible ? `${court(Padr.nom)} : marée très faible` : `${court(Padr.nom)} : ${pmA ? `pleine mer ${pmA.h.slice(0, 10) === dateTz(now, Padr.tz) ? '' : 'demain '}${mob ? '' : 'à '}${hh(pmA.h)}${mob ? '' : ` (${m1(pmA.z)})`}${Padr.coef && ok(pmA.coef) ? ` · coef. ${pmA.coef}` : ''}` : 'horaires dans la fiche'}`)(proch((det[Padr.id] || Padr).pm, now))   // port de l'adresse
      : Pv && dv <= 50 ? (Pv.faible ? `${mob ? '' : 'Près de chez toi, à '}${court(Pv.nom)} : marée très faible` : `${mob ? '' : 'Près de chez toi, à '}${court(Pv.nom)} : ${pmV ? `pleine mer ${pmV.h.slice(0, 10) === dateTz(now, Pv.tz) ? '' : 'demain '}${mob ? '' : 'à '}${hh(pmV.h)}${mob ? '' : ` (${m1(pmV.z)})`}${Pv.coef && ok(pmV.coef) ? ` · coef. ${pmV.coef}` : ''}` : 'horaires dans la fiche'}`)
      : Pv ? (mob ? `Port le plus proche : ${court(Pv.nom)}, à ${dv}${NB}km` : `${nomV} est à ${dv}${NB}km de la mer · port le plus proche : ${court(Pv.nom)}`)
      : J.titre || 'Marées du jour';
    const pill = err ? { n: 1, t: 'Nouvel essai dans quelques minutes' } : retard ? { n: 1, t: `Calcul du ${jour(J.date)} : mise à jour en retard` } : g0 && J && !(J.titre || '').startsWith('Grande') && !(J.titre || '').startsWith('Très') ? { n: g0.c >= 110 ? 2 : 1, t: `${g0.tres_grande ? 'Très grande' : 'Grande'} marée ${g0.quand} · coef. ${g0.c}` } : null;
    const verdict = mob ? html`<p class=${'ma3-un' + (err || retard ? ' ma3-unl' : '')} title=${pill ? `${rep1} · ${pill.t}` : rep1}><i class=${'ma3-i' + (err ? 1 : pill ? pill.n : 0)}></i>${rep1}</p>`
      : html`<div class="ma3-vd"><b>${rep1}</b>${pill && html`<span class=${'ma3-pl ma3-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    const sw = ZS.length > 0 && html`<div class="ma3-sw" role="group" aria-label="Choisir la région"><button type="button" aria-pressed=${!Z} onClick=${() => zoneV('monde')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>Monde</button>
      ${ZS.map(z => html`<button type="button" aria-pressed=${Z === z} onClick=${() => zoneV(z.id)}>${z.court}${z.coef && cAuj && (cAuj.c || []).length > 0 && html`<em>coef. ${Math.max(...cAuj.c)}</em>`}</button>`)}</div>`;
    const plus = html`<button type="button" class="ma3-ens ma3-rp" role="switch" aria-checked=${rep} aria-label=${rep ? 'Masquer les repères (noms des régions et des ports, ville)' : 'Afficher les repères (noms des régions et des ports, ville)'} title=${rep ? 'Masquer les repères' : 'Afficher les repères : noms des régions et des ports, ville'} onClick=${basc}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${rep ? html`<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>` : html`<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`}</svg>Repères</button>`;
    const carte = html`<${Geste} key=${(Z ? Z.id : 'monde') + Hm + Wv + hautT + (CZ && CZ.cadre ? 1 : 0)} v0=${v0} borne=${borne} mob=${mob} outils=${outils} plus=${plus} rendu=${carteV}/>`;
    const LG = [P && !P.coef && !(Z && Z.coef) ? null : ['coefficient 95 et plus', ORANGE], P && !P.coef && !(Z && Z.coef) ? null : ['70 à 94', '#2F6FD6'], P && !P.coef && !(Z && Z.coef) ? null : ['moins de 70', '#7FA6E0'], ['sans coefficient', TEAL], ['marée très faible', GRIS]].filter(Boolean);
    const leg = html`${LG.map(([t, c]) => html`<span class="ma3-lg"><i style=${`background:${c}`}></i>${t}</span>`)}`;
    const band = html`<div class="ma3-sb">${cAuj && (cAuj.c || []).length > 0 && html`<span>Coefficient aujourd’hui <b>${cAuj.c.join(' · ')}</b>${cDem && (cDem.c || []).length ? ` · demain ${cDem.c.join(' · ')}` : ''}</span>`}${g0 && html`<span>Prochaine grande marée <b>${dCourt(g0.pic)}</b> (${g0.c})</span>`}<span class="ma3-sbl">${!J ? '' : rep ? html`${Z ? 'Touchez un port · heure : prochaine pleine mer · ' : 'Touchez une région · '}${leg}` : html`${Z ? 'Touchez un port · ' : 'Touchez une région · '}${leg}`}</span></div>`;
    const haut = mob ? html`<section class="ma3 ma3-m" style="margin-top:-16px">
        <div class="ma3-map" style=${`height:${Hm}px`}>${carte}<div class="ma3-gr"></div><div class="ma3-top">${titreT}${verdict}</div>
          <div class="ma3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="ma3-ti2" style=${`margin-top:-${TIROIR}px`}>${Fiche()}${J && html`<p class="ma3-lgm">${Z ? 'Sur la carte : touchez un port pour voir ses marées · ' : 'Sur la carte : touchez une région pour voir ses ports · '}${leg}</p>`}</div></section>`
      : html`<section class="ma3 ma3-d" style="margin-top:-22px">
        <div class="ma3-map" style=${`height:${Hm}px`}>${carte}<div class="ma3-gr"></div>
          <div class="ma3-top" ref=${mesT}>${titreT}${verdict}${sw}</div>
          <aside class="ma3-pn">${Fiche()}</aside>${band}</div></section>`;
    if (err || !J) return html`<main class="stp"><div class="st-in">${haut}${err && html`<${StComp} q=${[['D’où viennent les données ?', 'Les horaires sont calculés chaque jour par Embellie à partir des constantes harmoniques TICON-3 (mesures des marégraphes). Quand le calcul ne peut pas être chargé, la page le dit plutôt que de montrer de vieux horaires.']]}/>`}</div></main>`;

    // ---------- dessous : chiffres du jour, calendrier des coefficients, les 8 jours du port, grandes marées, tous les ports, Comprendre
    const pMax = PS.filter(p => ok(p.marnage)).sort((a, b) => b.marnage - a.marnage)[0];
    const chiffres = [cAuj && (cAuj.c || []).length && { l: 'Coefficient aujourd’hui', v: cAuj.c.join(' · '), c: Math.max(...cAuj.c) >= 95 ? CC(Math.max(...cAuj.c)) : null, s: cDem && (cDem.c || []).length ? `demain ${cDem.c.join(' · ')}` : '' },
      g0 && { l: 'Prochaine grande marée', v: MAJ(dCourt(g0.pic)), c: CC(g0.c), s: `coefficient ${g0.c}${g0.debut !== g0.fin ? ` · du ${+g0.debut.slice(8)} au ${+g0.fin.slice(8)} ${pj(g0.fin).m}` : ''}` },
      pMax && { l: 'Plus forte marée du jour', v: m1(pMax.marnage), s: `${court(pMax.nom)} (${pMax.pays})` },
      { l: 'Ports suivis', v: String(PS.length), s: `dans ${ZS.length} régions de la francophonie` }].filter(Boolean);
    // calendrier : semaines du lundi au dimanche, à partir d'aujourd'hui (heure de Paris)
    const C32 = CJ.filter(c => c.date >= oj).slice(0, 35), lun = C32.length ? (new Date(Date.parse(C32[0].date + 'T12:00:00Z')).getUTCDay() + 6) % 7 : 0;
    const cal = html`<div class="ma3-cal" role="table" aria-label="Coefficients de marée, jour par jour">${['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map(t => html`<span class="ma3-ch" role="columnheader">${t}</span>`)}
      ${Array.from({ length: lun }, () => html`<span class="ma3-vide"></span>`)}
      ${C32.map((c, i) => { const mx = c.max, d = +c.date.slice(8), mo = i === 0 || d === 1; return html`<span role="cell" class=${c.date === oj ? 'ma3-auj' : ''} style=${ok(mx) ? `background:${CC(mx)}${mx >= 95 ? '2E' : '22'}` : ''} title=${`${MAJ(jour(c.date))} : ${(c.c || []).join(' · ') || '—'}`}>
        <small>${d}${mo ? ` ${MC[+c.date.slice(5, 7) - 1]}` : ''}</small><b style=${ok(mx) && mx >= 95 ? `color:${mx >= 110 ? ROUGE : '#B0560A'}` : `color:${INK}`}>${ok(mx) ? mx : '—'}</b>${!mob && (c.c || []).length > 1 && html`<em>${c.c.join(' · ')}</em>`}</span>`; })}</div>
      <div class="ma3-cll">${[['mortes-eaux (moins de 45)', '#B9CCEA'], ['45 à 69', '#7FA6E0'], ['70 à 94', '#2F6FD6'], ['grande marée (95 et plus)', ORANGE], ['très grande (110 et plus)', ROUGE]].map(([t, c]) => html`<span><i style=${`background:${c}`}></i>${t}</span>`)}</div>`;
    const ev = (x, pm) => html`<span class=${'ma3-ev ' + (pm ? 'ma3-epm' : 'ma3-ebm')}>${pm ? '▲' : '▼'} ${hh(x.h)} <b>${m1(x.z)}</b></span>`;
    const srcP = P ? (D || P) : null, joursP = srcP ? [...new Set([...(srcP.pm || []), ...(srcP.bm || [])].map(x => x.h.slice(0, 10)))].sort().filter(d => d >= dateTz(now, P.tz)).slice(0, 8) : [];
    const lignes8 = joursP.map(d => { const e = [...(srcP.pm || []).filter(x => x.h.slice(0, 10) === d).map(x => [x, 1]), ...(srcP.bm || []).filter(x => x.h.slice(0, 10) === d).map(x => [x, 0])].filter(([x]) => ok(x.z)).sort((a, b) => a[0].h < b[0].h ? -1 : 1);
      const cs = P.coef ? (srcP.pm || []).filter(x => x.h.slice(0, 10) === d && ok(x.coef)).map(x => x.coef) : [];
      return { d, e, cs }; });
    const t8 = mob ? html`<div class="st-fis">${lignes8.map(l => html`<div class="st-fi"><div class="st-fn" style="display:flex;justify-content:space-between;gap:10px"><span>${MAJ(jour(l.d))}</span>${l.cs.length > 0 && html`<span style=${`color:${Math.max(...l.cs) >= 95 ? CC(Math.max(...l.cs)) : INK}`}>coef. ${l.cs.join(' · ')}</span>`}</div><div class="st-fv" style="display:flex;flex-wrap:wrap;gap:4px 14px">${l.e.map(([x, p]) => ev(x, p))}</div></div>`)}</div>`
      : html`<${StTab} tetes=${['Jour', '', '', '', '', ...(P && P.coef ? ['Coefficient'] : [])]} al=${['l', 'l', 'l', 'l', 'l', 'r']} lignes=${lignes8.map(l => { const e = l.e.map(([x, p]) => ev(x, p)); while (e.length < 4) e.push(''); return [MAJ(jour(l.d)), ...e.slice(0, 4), ...(P.coef ? [l.cs.join(' · ') || '—'] : [])]; })}/>`;
    const zT = ZS.find(z => z.id === (zt || (Z ? Z.id : P ? P.zone : Pv ? Pv.zone : 'atlantique'))) || ZS[0];
    const PZ = zT ? PS.filter(p => p.zone === zT.id) : [];
    const lignesT = PZ.map(p => { const a = (p.pm || []).filter(x => x.h.slice(0, 10) === dateTz(now, p.tz)), b = (p.bm || []).filter(x => x.h.slice(0, 10) === dateTz(now, p.tz)), f = L => L.length ? L.map(x => hh(x.h)).join(' · ') : '—';
      const n = html`<button type="button" class="ma3-lk" onClick=${() => { choisir(p); scrollTo({ top: 0, behavior: 'smooth' }); }}>${p.nom}</button>`;
      return [n, p.pays, p.faible ? 'marée très faible' : f(a), p.faible ? '—' : f(b), m1(p.marnage)]; });
    const comprendre = [['Qu’est-ce que le coefficient de marée ?', 'Un chiffre de 20 à 120 qui dit l’ampleur de la marée sur les côtes de la Manche, de l’Atlantique et de la mer du Nord (France, Belgique). Vers 45, la mer bouge peu (mortes-eaux) ; à partir de 95, c’est une grande marée : la mer monte très haut et descend très bas. Il est calculé d’après la marée de Brest et vaut pour toute cette côte, même si les hauteurs changent beaucoup d’un port à l’autre.'],
      ['Pourquoi pas de coefficient au Québec, aux Antilles ou à La Réunion ?', 'Le coefficient est une mesure propre aux côtes françaises et belges de l’Atlantique. Ailleurs, on compare simplement l’écart du jour entre la basse et la pleine mer (le marnage) à sa moyenne dans le port : « marée forte » au-dessus, « marée faible » en dessous. Au Québec, les marées du Saint-Laurent dépassent souvent 5 mètres ; dans le bassin des Mines, au fond de la baie de Fundy, elles sont parmi les plus grandes du monde.'],
      ['Pourquoi la marée est-elle si faible en Méditerranée et aux Antilles ?', 'La mer y est trop fermée ou trop petite pour que l’attraction de la Lune et du Soleil la fasse beaucoup monter : quelques dizaines de centimètres au plus. Le vent et la pression de l’air y font souvent varier le niveau davantage que la marée.'],
      ['À quelle heure sont donnés les horaires ?', 'À l’heure locale de chaque port : celle de Québec pour Québec, celle de Nouméa pour Nouméa. La fiche du port indique l’écart avec Paris.'],
      J.precision && ['Ces horaires sont-ils fiables ?', J.precision],
      ['D’où viennent les données ?', J.sources || 'Calculs d’Embellie à partir des constantes harmoniques TICON-3.']].filter(Boolean);
    return html`<main class="stp"><div class="st-in">${haut}
      <${StBloc} titre="Les marées aujourd’hui" sous="Coefficient : côtes de la Manche, de l’Atlantique et de la mer du Nord, référence Brest · marée : écart entre la basse et la pleine mer"><${StChiffres} items=${chiffres}/></${StBloc}>
      ${C32.length > 0 && html`<${StBloc} titre="Calendrier des coefficients" sous=${`${J.phrase ? J.phrase + ' ' : ''}Coefficient le plus fort de chaque jour (Manche, Atlantique, mer du Nord).`}>${cal}</${StBloc}>`}
      <div class="st-2">${P && lignes8.length > 0 && html`<${StBloc} cls="ma-l16" titre=${`${P.nom}, les ${lignes8.length} prochains jours`} sous=${`▲ pleine mer · ▼ basse mer · heure locale · hauteurs ${refTxt(P)}${P.faible ? ' · marée très faible : seules les variations de plus de 12 cm sont notées' : ''}${D === false || (D == null && lignes8.length < 3) ? ' · détail des jours suivants indisponible' : ''}`}>${t8}</${StBloc}>`}
        ${G.length > 0 && html`<${StBloc} titre="Grandes marées à venir" sous="Coefficient de 95 ou plus (Manche, Atlantique, mer du Nord)"><${StTab} fiche=${mob} tetes=${['Période', 'Pic', 'Coefficient']} al=${['l', 'l', 'r']} lignes=${G.map(x => [x.debut !== x.fin ? `du ${jour(x.debut)} au ${jour(x.fin)}` : jour(x.debut), MAJ(x.quand || jour(x.pic)), html`<b style=${`color:${CC(x.c)}`}>${x.c}</b>${x.tres_grande ? ' · très grande' : ''}`])}/></${StBloc}>`}</div>
      ${zT && html`<${StBloc} titre=${`Tous les ports aujourd’hui : ${zT.nom}`} sous="Heures locales de chaque port · marée : écart entre la basse et la pleine mer du jour">
        <div class="ma3-zsw" role="group" aria-label="Région">${ZS.map(z => html`<button type="button" aria-pressed=${z === zT} onClick=${() => setZt(z.id)}>${z.court}</button>`)}</div>
        <${StTab} tetes=${['Port', 'Où', 'Pleines mers', 'Basses mers', 'Marée']} al=${['l', 'l', 'l', 'l', 'r']} lignes=${lignesT}/></${StBloc}>`}
      <${StComp} q=${comprendre}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
};
