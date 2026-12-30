// page d'une tempête suivie (#tempete-eric, adresse /tempete-eric) : où et quand ça va souffler, puis les rafales vraiment mesurées.
// Données : d/evt/jour.json, g.webp (une carte par créneau) et v.json (chaque commune), écrits par evenement.py à la fin de la collecte ;
// d/evt/obs.json (outils/evenement_obs.py) : rafales des stations Météo-France, toutes les 5 à 10 min. Réglage : site/evenement.json et TEV (app.js).
// Un créneau = [début, fin] ; mêmes rafales et mêmes heures que le tableau d'une commune. Rien n'est inventé ici : sans donnée, la page le dit.
(window.EMB_PAGES = window.EMB_PAGES || {})['tempete-eric'] = E => {
  const { html, useState, useEffect, useRef, NB, useMob, paris, fr } = E, V = E.evt;
  const B = f => (window.DATA_BASE || '') + 'd/evt/' + f, H = 36e5;
  const PAL = [[130, '#4A0F4F'], [110, '#861A3C'], [100, '#C2371F'], [90, '#EC7B34'], [80, '#F6B765'], [70, '#FBE3B0'], [0, '#E3E7EE']];
  const PALM = [...PAL.slice(0, 6), [50, '#8FB0DC'], [30, '#BCCDE6'], [0, '#D9DFE9']];
  const coul = (v, P = PAL) => P.find(p => v >= p[0])[1], encre = v => v >= 90 ? '#fff' : '#4A2A05';
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const J1 = d => d === 1 ? '1er' : d, hh = h => h === 0 ? 'minuit' : h + NB + 'h', hm = t => { const p = paris(t), m = new Date(t).getUTCMinutes(); return p.h + NB + 'h' + (m ? NB + String(m).padStart(2, '0') : ''); };
  const jourL = t => { const p = paris(t); return `${p.j} ${J1(p.d)} ${p.m}`; };
  const quand = t => { const k = paris(t).k; return k === paris(Date.now()).k ? 'aujourd’hui' : k === paris(Date.now() + 864e5).k ? 'demain' : k === paris(Date.now() - 864e5).k ? 'hier' : paris(t).j; };
  // créneau en mots : « entre 10 h et 13 h » (le jour seulement si ce n'est pas celui de la tempête)
  const iv = s => { const a = paris(s[0]), b = paris(s[1]), j = a.k === V.jourK ? '' : a.j + ' '; return `${j}entre ${hh(a.h)} et ${hh(b.h)}`; };
  const ivc = s => { const a = paris(s[0]), b = paris(s[1]); return `${a.k === V.jourK ? '' : a.j.slice(0, 3) + '. '}${a.h}–${b.h || 24}${NB}h`; };
  // plage de créneaux [premier, dernier] -> [début, fin]
  const pl = (J, p, q) => p ? [J.t[p[0]][0], J.t[p[1]][1]] : J.t[q];
  const vigDep = d => { const L = ((E.vigi() || {}).dep || {})[d] || []; return Math.max(0, ...L.filter(x => +x[0] === 1 && x[1] >= 2 && Date.parse(x[3]) > V.deb && Date.parse(x[2]) < V.fin).map(x => x[1])); };
  const css = () => { if (document.getElementById('te-css')) return; const s = document.createElement('style'); s.id = 'te-css'; s.textContent = CSS; document.head.appendChild(s); };
  const CSS = `.te{color:#13224A;font-family:Geist,system-ui,sans-serif;background:#F4F1EA}.te *{box-sizing:border-box}
.te-h{background:linear-gradient(#0A1527,#16264A);color:#fff}.te-in{max-width:1180px;margin:0 auto;padding:22px 24px}
.te-ey{margin:0;font-size:12.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#F6B765}.te h1{margin:6px 0 4px;font:700 44px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.025em}
.te-ch{margin:0;font-size:16.5px;line-height:1.45;color:#D5DEED;max-width:44em;text-wrap:pretty}
.te-pt{margin:16px 0 0;font-size:14px;font-weight:650;color:#fff}.te-pk{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:8px;margin:8px 0 0;padding:0;list-style:none}
.te-pk li{background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.17);border-radius:12px;padding:9px 12px;font-size:13px;color:#C8D2E2;line-height:1.35}.te-pk b{display:block;font-size:18px;color:#fff;letter-spacing:-.01em;font-variant-numeric:tabular-nums}.te-pk em{font-style:normal;color:#F6B765;font-weight:650}
.te-mj{margin:14px 0 0;font-size:13px;line-height:1.5;color:#AEB9CB}.te-mj b{color:#fff;font-weight:600}
.te-g{display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:18px;align-items:start;padding-top:18px;padding-bottom:8px}.te-co{display:flex;flex-direction:column;gap:18px;min-width:0}
.te-b{background:#fff;border:1px solid #E6E2DA;border-radius:16px;padding:18px 20px;min-width:0}.te-b h2{margin:0;font:700 19px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.01em}.te-mu{margin:3px 0 0;font-size:13.5px;line-height:1.45;color:#5B6680}
.te-sg{display:flex;gap:4px;padding:4px;border-radius:12px;background:#EEF1F6;margin:12px 0 0}.te-sg button{flex:1;border:0;background:none;border-radius:9px;min-height:40px;font:600 14.5px Geist,system-ui,sans-serif;color:#4A5570;cursor:pointer}.te-sg button[aria-pressed=true]{background:#fff;color:#13224A;box-shadow:0 1px 4px rgba(19,34,74,.18)}
.te-sg.te-s2{display:inline-flex;background:none;padding:0;gap:6px;margin-top:10px;flex-wrap:wrap}.te-s2 button{flex:none;border:1px solid #D3DAE6;padding:0 14px;min-height:36px;font-size:13.5px;border-radius:999px}.te-s2 button[aria-pressed=true]{background:#13224A;color:#fff;border-color:#13224A;box-shadow:none}
.te-ti{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:12px 0 0;min-height:28px;font-size:14px;color:#5B6680}.te-ti b{font-size:20px;letter-spacing:-.01em;color:#13224A}
.te-m{position:relative;margin:4px 0 0;width:100%}.te-m canvas{display:block;width:100%;height:100%;cursor:pointer}
.te-lb{position:absolute;transform:translate(-50%,-50%);pointer-events:none;font:700 11.5px Geist,system-ui,sans-serif;color:#13224A;white-space:nowrap;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 4px #fff,0 0 5px #fff}
.te-lb i{display:block;width:5px;height:5px;margin:0 auto 1px;border-radius:50%;background:#13224A;box-shadow:0 0 0 1.5px #fff}
.te-bu{position:absolute;z-index:3;transform:translate(-50%,calc(-100% - 10px));background:#13224A;color:#fff;border-radius:10px;padding:7px 11px;font-size:12.5px;line-height:1.35;white-space:nowrap;pointer-events:none;box-shadow:0 6px 18px rgba(19,34,74,.3)}.te-bu b{font-size:15px}
.te-ici{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#0B5CF0;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4);pointer-events:none}
.te-le{display:flex;align-items:center;gap:12px;margin-top:10px}.te-pl{flex:none;width:46px;height:46px;border-radius:50%;border:0;background:#13224A;color:#fff;cursor:pointer;display:grid;place-items:center}
.te-le input{flex:1;min-width:0;height:32px;accent-color:#EC7B34;margin:0}.te-le input.te-of{opacity:.45}.te-gr{position:relative;height:17px;margin:0 8px 0 66px;font-size:12px;color:#5B6680;font-variant-numeric:tabular-nums}
.te-gr span{position:absolute;transform:translateX(-50%);white-space:nowrap}.te-lg{display:flex;flex-wrap:wrap;gap:6px 13px;margin-top:12px;font-size:12.5px;color:#5B6680}.te-lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1.5px}
.te-f{margin:12px 0 0;position:relative;z-index:5}.te-v{margin-top:12px;background:#FFF6EA;border-radius:14px;padding:14px 16px}.te-v.te-ok{background:#F0F4FA}.te-v h3{margin:0;font:700 16px/1.3 Geist,system-ui,sans-serif}
.te-gv{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:4px 0 0}.te-gv b{font-size:38px;line-height:1.1;letter-spacing:-.03em;color:#B04A0A}.te-ok .te-gv b{color:#13224A}
.te-pq{margin:4px 0 0;font-size:16px;font-weight:650;line-height:1.35}.te-v p.te-mu{margin-top:6px}.te-hh{display:flex;align-items:flex-end;gap:3px;height:92px;margin:14px 0 2px}.te-hh div{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;font-size:11px;color:#5B6680;font-variant-numeric:tabular-nums}.te-hh i{display:block;width:100%;border-radius:4px 4px 0 0;margin:2px 0 4px}.te-hh .on{color:#13224A;font-weight:700}
.te-ln{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px}.te-ln a{color:#0B5CF0;font-weight:600;font-size:14.5px;text-decoration:none;min-height:28px}
.te-r{margin:16px 0 2px;font:700 14px/1.3 Geist,system-ui,sans-serif;color:#0B5CF0;display:flex;justify-content:space-between;gap:8px}.te-l{display:grid;grid-template-columns:minmax(0,1fr) 78px 66px 52px;align-items:center;gap:6px;border-top:1px solid #ECEFF4;padding:9px 0;font-size:14.5px;font-variant-numeric:tabular-nums}.te-l>span{text-align:right;color:#3D4A66}.te-l>b{font-weight:600}.te-l.te-t{border:0;font-size:12px;padding:10px 0 0}.te-l.te-t>span{color:#5B6680}
.te-l em,.te-ob em{font-style:normal;font-weight:700;border-radius:9px;text-align:center;padding:4px 0;font-size:14px}.te-l u{display:inline-block;width:9px;height:9px;border-radius:50%;margin-left:6px;text-decoration:none;box-shadow:0 0 0 1px rgba(0,0,0,.12)}
.te-ob{display:grid;grid-template-columns:minmax(0,1fr) auto 52px;gap:8px;align-items:center;border-top:1px solid #ECEFF4;padding:8px 0;font-size:14.5px}.te-ob small{display:block;font-size:12px;color:#5B6680}.te-ob span{color:#5B6680;font-size:13px}
.te-pls{border:1px solid #D3DAE6;background:#fff;border-radius:10px;min-height:42px;width:100%;margin-top:10px;font:600 14px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.te-b ul.te-ge{list-style:disc;margin:10px 0 0;padding:0 0 0 18px;font-size:14.5px;line-height:1.55}.te-ge li{list-style:disc;margin:0 0 4px}.te-vg{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;padding:0;list-style:none}.te-vg li{font-size:13px;font-weight:600;padding:4px 10px;border-radius:999px;border:1px solid #E0D9CC}.te-vg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
.te-src{font-size:12.5px;line-height:1.55;color:#5B6680;margin:8px 0 26px}
@media(max-width:900px){.te h1{font-size:34px}.te-in{padding:18px 16px}.te-ch{font-size:15.5px}.te-g{display:flex;flex-direction:column;align-items:stretch;gap:12px;padding:12px 12px 4px}.te-co{display:contents}.te-b{padding:16px 14px;order:var(--o)}.te-pk{grid-template-columns:1fr 1fr}.te-pk li{padding:8px 10px}.te-l{grid-template-columns:minmax(0,1fr) 72px 58px 48px}}`;

  // ---------- fond de carte : contours des départements (les mêmes que la page Feux) ----------
  let GEO = null; const geo = () => GEO || (GEO = fetch((window.DATA_BASE || '') + 'd/feux/geo_fr.json').then(r => r.json()).catch(() => { GEO = null; return null; }));
  const MY = a => Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360)) * 180 / Math.PI, YM = y => (Math.atan(Math.exp(y * Math.PI / 180)) - Math.PI / 4) * 360 / Math.PI;
  const LO0 = -5.35, LO1 = 9.75, Y1 = MY(51.2), Y0 = MY(41.3), RAT = (Y1 - Y0) / (LO1 - LO0);
  const px = (la, lo) => [(lo - LO0) / (LO1 - LO0), (Y1 - MY(la)) / (Y1 - Y0)];
  const chemins = G => { const tout = new Path2D(), D = {}; for (const f of G.features) { const p = new Path2D(), g = f.geometry; (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(po => po.forEach(an => { an.forEach(([lo, la], i) => { const [x, y] = px(la, lo); i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); })); tout.addPath(p); D[f.properties.code] = p; } return { tout, D }; };
  // cartes par créneau : rafale en km/h dans le rouge, empilées
  const lisG = J => new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, i.width, i.height).data, n = J.t.length, w = J.grille.w, h = J.grille.h, F = []; if (i.width !== w || i.height !== h * n) return ko(new Error('carte'));
    const mx = new Uint8Array(w * h); for (let k = 0; k < n; k++) { const f = new Uint8Array(w * h); for (let q = 0; q < w * h; q++) { f[q] = d[(k * w * h + q) * 4]; if (f[q] > mx[q]) mx[q] = f[q]; } F.push(f); } ok({ F, mx }); };
    i.onerror = ko; i.src = B('g.webp?v=' + J.maj.replace(/\D/g, '')); });
  // valeur de la grille à un point (0 à 1), créneau k (réel : entre deux créneaux) ou maximum (null)
  const valG = (J, G, la, lo, k) => { const g = J.grille, x = (lo - g.lon[0]) / (g.lon[1] - g.lon[0]) * g.w - .5, y = (MY(g.lat[1]) - MY(la)) / (MY(g.lat[1]) - MY(g.lat[0])) * g.h - .5, q = Math.max(0, Math.min(g.h - 1, Math.round(y))) * g.w + Math.max(0, Math.min(g.w - 1, Math.round(x))); return (k == null ? G.mx : G.F[Math.round(k)])[q]; };
  // dessin des rafales prévues : interpolation des valeurs, puis couleurs par paliers (bords nets), taille W x H
  const peint = (x, W, Ht, J, G, k) => { const g = J.grille, n = G.F.length, a = k == null ? G.mx : G.F[Math.floor(k)], b = k == null ? null : G.F[Math.min(n - 1, Math.floor(k) + 1)], f = k == null ? 0 : k - Math.floor(k), I = x.createImageData(W, Ht), o = I.data, L = [];
    for (let v = 0; v < 256; v++) L.push(rgb(coul(v)));
    const gx = [], my1 = MY(g.lat[1]), my0 = MY(g.lat[0]); for (let i = 0; i < W; i++) gx.push(Math.max(0, Math.min(g.w - 1.001, (LO0 + (i + .5) / W * (LO1 - LO0) - g.lon[0]) / (g.lon[1] - g.lon[0]) * g.w - .5)));
    for (let j = 0, p = 0; j < Ht; j++) { const yy = Math.max(0, Math.min(g.h - 1.001, (my1 - (Y1 - (j + .5) / Ht * (Y1 - Y0))) / (my1 - my0) * g.h - .5)), y0 = yy | 0, fy = yy - y0, r = y0 * g.w;
      for (let i = 0; i < W; i++, p += 4) { const xx = gx[i], x0 = xx | 0, fx = xx - x0, q = r + x0, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        let v = a[q] * w0 + a[q + 1] * w1 + a[q + g.w] * w2 + a[q + g.w + 1] * w3; if (f) v = v * (1 - f) + f * (b[q] * w0 + b[q + 1] * w1 + b[q + g.w] * w2 + b[q + g.w + 1] * w3);
        const c = L[Math.round(v)]; o[p] = c[0]; o[p + 1] = c[1]; o[p + 2] = c[2]; o[p + 3] = 255; } } return I; };
  const VILLES = ['Brest', 'Rennes', 'Nantes', 'Caen', 'Le Havre', 'Lille', 'Paris', 'Strasbourg', 'Dijon', 'Lyon', 'Bordeaux', 'Toulouse', 'Marseille', 'Clermont-Ferrand', 'Limoges', 'Nice', 'Ajaccio', 'Reims', 'Besançon', 'Cherbourg-en-Cotentin', 'La Rochelle', 'Orléans'];

  function Carte({ J, G, O, mode, sous, k, lieu, mob, vk }) {
    const ref = useRef(null), cv = useRef(null), [W, setW] = useState(0), [C, setC] = useState(null), [bu, setBu] = useState(null);
    useEffect(() => { const f = () => ref.current && setW(Math.round(ref.current.clientWidth)); f(); const o = new ResizeObserver(f); ref.current && o.observe(ref.current); let ok = true; geo().then(g => ok && g && setC(chemins(g))); return () => { ok = false; o.disconnect(); }; }, []);
    useEffect(() => setBu(null), [mode, sous, k]);
    const Ht = Math.round(W * RAT), val = s => sous === 'max' ? (vk ? s[7] : s[5]) : s[4];
    const S = mode === 'mesure' && O ? O.st.filter(s => val(s) != null).sort((a, b) => val(a) - val(b)) : [];
    useEffect(() => { const c = cv.current; if (!c || !W || !C) return; const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(W * dpr), h = Math.round(Ht * dpr); if (c.width !== w) { c.width = w; c.height = h; }
      const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.save(); x.scale(w, h); x.clip(C.tout, 'nonzero'); x.setTransform(1, 0, 0, 1, 0, 0);
      if (mode === 'prevu' && G) { const e = Math.min(1, 620 / W), a = Math.round(W * e), b = Math.round(Ht * e), t = c._t || (c._t = document.createElement('canvas')); if (t.width !== a || t.height !== b) { t.width = a; t.height = b; } t.getContext('2d').putImageData(peint(t.getContext('2d'), a, b, J, G, k), 0, 0); x.imageSmoothingEnabled = true; x.drawImage(t, 0, 0, w, h); }
      else { x.fillStyle = '#EDF0F5'; x.fillRect(0, 0, w, h); }
      x.restore(); x.save(); x.scale(w, h); x.lineWidth = .9 * dpr / w; x.strokeStyle = mode === 'prevu' ? 'rgba(255,255,255,.75)' : 'rgba(120,134,160,.4)'; for (const d in C.D) x.stroke(C.D[d]); x.restore();
      if (mode === 'mesure') for (const s of S) { const [a, b] = px(s[1], s[2]), v = val(s); x.beginPath(); x.arc(a * w, b * h, (v >= 70 ? 5.5 : v >= 50 ? 4.2 : 3.2) * dpr * (mob ? .85 : 1), 0, 7); x.fillStyle = coul(v, PALM); x.fill(); x.lineWidth = dpr * .8; x.strokeStyle = 'rgba(19,34,74,.35)'; x.stroke(); }
    }, [W, C, G, J, O, mode, sous, k, mob]);
    // étiquettes : villes (prévu), rafales les plus fortes (mesuré), sans chevauchement
    const pris = [], libre = (x, y, w) => { const b = [x - w / 2, y - 14, x + w / 2, y + 14]; if (b[0] < 0 || b[2] > W || pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false; pris.push(b); return true; };
    const lab = !W ? [] : mode === 'prevu' ? VILLES.map(n => J.villes.find(v => v[0] === n)).filter(Boolean).map(v => { const [x, y] = px(v[3], v[4]); return { x: x * W, y: y * Ht, t: v[0].replace('-en-Cotentin', '') }; }).filter(e => !(lieu && Math.hypot(px(lieu.la, lieu.lo)[0] * W - e.x, px(lieu.la, lieu.lo)[1] * Ht - e.y) < 16) && libre(e.x, e.y, e.t.length * 6.6 + 10)).slice(0, mob ? 12 : 22)
      : [...S].reverse().filter(s => s[3] < 1200).slice(0, 60).map(s => { const [x, y] = px(s[1], s[2]); return { x: x * W, y: y * Ht - 14, t: String(val(s)), s: 1 }; }).filter(e => libre(e.x, e.y, 26)).slice(0, mob ? 14 : 24);
    const tap = e => { const r = ref.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (mode === 'mesure') { let b = null, d = 30; for (const s of S) { const [a, c] = px(s[1], s[2]), q = Math.hypot(a * W - x, c * Ht - y); if (q < d) { d = q; b = s; } } if (!b) return setBu(null); const [a, c] = px(b[1], b[2]), t = sous === 'max' ? (vk ? b[8] && Date.parse(b[8]) : b[6]) : null; return setBu({ x: a * W, y: c * Ht, v: val(b), n: b[0], s: `${b[3]}${NB}m${sous === 'max' ? t ? ` · à ${typeof t === 'number' ? quand(t) + ' ' + hm(t) : (+t.slice(0, 2)) + NB + 'h' + NB + t.slice(3)}`.replace('à aujourd’hui ', 'à ').replace('à hier', 'hier à') : '' : ` · relevé de ${hm(Date.parse(O.t))}`}` }); }
      if (!G || !C) return; const c = document.createElement('canvas').getContext('2d'), d = Object.keys(C.D).find(q => c.isPointInPath(C.D[q], x / W, y / Ht)); if (!d) return setBu(null);
      const lo = LO0 + x / W * (LO1 - LO0), la = YM(Y1 - y / Ht * (Y1 - Y0)); let q = 0; J.t.forEach((_, i) => { if (valG(J, G, la, lo, i) > valG(J, G, la, lo, q)) q = i; }); const i = k == null ? q : Math.round(k);
      setBu({ x, y, v: valG(J, G, la, lo, k == null ? null : i), n: E.DEPN[d] || d, s: k == null ? 'au plus fort ' + iv(J.t[q]) : iv(J.t[i]) }); };
    const L = lieu && W ? px(lieu.la, lieu.lo) : null;
    return html`<div class="te-m" ref=${ref} style=${`height:${Ht || 300}px`} onClick=${tap} role="img" aria-label=${mode === 'prevu' ? 'Carte des rafales prévues' : 'Carte des rafales mesurées par les stations'}><canvas ref=${cv}/>
      ${lab.map(e => html`<span class="te-lb" style=${`left:${e.x}px;top:${e.y}px`}>${!e.s && html`<i/>`}${e.t}</span>`)}
      ${L && L[0] > 0 && L[0] < 1 && L[1] > 0 && L[1] < 1 && html`<span class="te-ici" style=${`left:${L[0] * W}px;top:${L[1] * Ht}px`}/>`}
      ${bu && html`<div class="te-bu" style=${`left:${Math.max(86, Math.min(W - 86, bu.x))}px;top:${Math.max(56, bu.y)}px`}><b>${bu.v}${NB}km/h</b> ${bu.n}<br/>${bu.s}</div>`}</div>`; }

  // recherche de lieu du site, posée une seule fois ; hors du rendu en cours (setTimeout) : un render() imbriqué pendant qu'un effet est vidé brouille les hooks
  const Cherche = ({ pick }) => { const r = useRef(null), p = useRef(pick); p.current = pick; useEffect(() => { let fin = null; const t = setTimeout(() => { if (r.current) fin = E.rechercheLieu(r.current, v => p.current(v), { rid: 'res-te', ph: 'Ta commune ou ton code postal', depuis: 'recherche' }); }, 0); return () => { clearTimeout(t); if (fin) setTimeout(fin, 0); }; }, []); return html`<div class="te-f" ref=${r}/>`; };

  function ChezToi({ J, VC, mob, lieu, setLieu }) {
    const [r, setR] = useState(null);
    useEffect(() => { let ok = true; setR(null); if (lieu) E.evtLieu(lieu.id).then(x => ok && setR(x || {})).catch(() => ok && setR({})); return () => { ok = false; }; }, [lieu && lieu.id]);
    let F = null; const v = r && VC && r.dep && VC[r.dep]; if (v && r.row != null) { const [m, q, lo, hi] = v.map(s => s.length ? b64(s)[r.row] : null); F = { m, s: J.t[q], lo, hi }; }
    if (!F && r && r.i) F = { m: r.i.m, s: [r.i.p0, r.i.p1] };
    if (F && r && r.i && r.i.m === F.m) F.s = [r.i.p0, r.i.p1];   // heures les plus fortes, pas seulement celle du maximum
    const s = r && r.seuil || 80, fort = F && F.m >= s, passe = F && F.s && F.s[1] < Date.now(), S = r && r.i ? r.i.serie.filter(x => x[0] >= V.deb && x[0] < V.fin) : [], mx = Math.max(60, ...S.map(x => x[2]));
    const barres = []; if (S.length < 14) S.forEach(x => barres.push([x[0], x[2]])); else S.forEach(x => { const b = barres[barres.length - 1]; if (b && x[1] < 3 && x[0] - b[0] < 3 * H) b[1] = Math.max(b[1], x[2]); else barres.push([x[0], x[2]]); });   // au-delà de 14 heures : barres de 3 h
    return html`<section class="te-b" style="--o:2"><h2>Et chez toi${NB}?</h2><${Cherche} pick=${setLieu}/>
      ${lieu && F && html`<div class=${'te-v' + (fort ? '' : ' te-ok')}><h3>${lieu.nom}</h3><p class="te-gv"><b>${F.m}${NB}km/h</b><span class="te-mu">rafale la plus forte prévue</span></p>
        <p class="te-pq">${E.MAJ(jourL(F.s[0]).replace(/^(\S+).*/, '$1'))} ${J1(paris(F.s[0]).d)} ${paris(F.s[0]).m}, ${iv(F.s).replace(/^\S+ entre/, 'entre')}${passe ? ' (passé)' : ''}</p>
        ${J.four && F.hi && F.hi > F.lo + 4 ? html`<p class="te-mu">Selon les modèles, de ${F.lo} à ${F.hi}${NB}km/h.</p>` : ''}
        <p class="te-mu">${fort ? `Au-dessus du seuil de vent fort ici (${s}${NB}km/h) : des branches et des objets peuvent s’envoler.` : `Sous le seuil de vent fort ici (${s}${NB}km/h).`}</p>
        ${S.length > 3 && html`<div class="te-hh" aria-hidden="true">${barres.map(([t, v]) => { const h = paris(t).h; return html`<div class=${v === F.m ? 'on' : ''}>${v}<i style=${`height:${Math.max(3, v / mx * 52)}px;background:${coul(v, PALM)}`}/>${h}${NB}h</div>`; })}</div>`}
        <div class="te-ln"><a href=${'#ville-' + lieu.id}>Heure par heure ›</a><a href="#alertes">Me prévenir ›</a></div></div>`}
      ${lieu && !F && html`<p class="te-mu" style="margin-top:12px">${r ? `Pas de prévision de rafales pour ${lieu.nom} sur cette page.` : 'Chargement…'}</p>`}
      ${!lieu && html`<p class="te-mu" style="margin-top:10px">Tu verras la rafale la plus forte prévue chez toi, avec le jour et l’heure.</p>`}</section>`; }

  const pastille = v => html`<em style=${`background:${coul(v, PALM)};color:${encre(v)}`}>${v}</em>`;
  function Deps({ J }) { const [tout, setTout] = useState(false), R = {};
    for (const [d, x] of Object.entries(J.deps)) if (x.n >= .1 * x.tot) (R[x.r] = R[x.r] || []).push([d, x]);
    const L = Object.entries(R).map(([r, D]) => [r, D.sort((a, b) => b[1].max - a[1].max), Math.max(...D.map(z => z[1].max))]).sort((a, b) => b[2] - a[2]), vus = tout ? L : L.slice(0, 4), nb = L.reduce((a, x) => a + x[1].length, 0);
    const part = x => { const p = Math.round(100 * x.n / x.tot); return p >= 99 ? 'toutes' : p + NB + '%'; };
    return html`<section class="te-b" style="--o:4"><h2>Département par département</h2><p class="te-mu">${E.MAJ(paris(V.midi).j)} ${J1(paris(V.midi).d)} ${paris(V.midi).m} : heures les plus fortes, part des communes en vent fort et rafale maximale</p>
      ${L.length ? html`<div class="te-l te-t"><span/><span>Au plus fort</span><span>Communes</span><span style="text-align:center">km/h</span></div>` : html`<p class="te-mu" style="margin-top:12px">Aucun département touché dans la dernière prévision.</p>`}
      ${vus.map(([r, D]) => html`<h3 class="te-r">${r}</h3>${D.map(([d, x]) => { const v = vigDep(d); return html`<div class="te-l"><b>${E.DEPN[d] || d}${v >= 2 && html`<u style=${`background:${E.VCOL[v]}`} title=${'Vigilance ' + E.COUL[v]}/>`}</b><span>${ivc(pl(J, x.p2, x.q))}</span><span>${part(x)}</span>${pastille(x.max)}</div>`; })}`)}
      ${L.length > 4 && html`<button type="button" class="te-pls" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tous les départements (${nb})`}</button>`}</section>`; }

  function Mesures({ O, vk }) { if (!O) return html`<section class="te-b" style="--o:3"><h2>Rafales mesurées</h2><p class="te-mu">Les relevés des stations ne se chargent pas pour le moment.</p></section>`;
    const L = O.st.filter(s => s[3] < 1000 && (vk ? s[7] : s[5]) != null).sort((a, b) => vk ? b[7] - a[7] : b[5] - a[5]).slice(0, 8);
    return html`<section class="te-b" style="--o:3"><h2>Rafales mesurées les plus fortes</h2><p class="te-mu">${vk ? 'Depuis le début de l’épisode' : `Aujourd’hui, ${jourL(Date.parse(O.t))}`}, stations sous 1${NB}000${NB}m. Relevé de ${hm(Date.parse(O.t))}.</p>
      <div style="margin-top:8px">${L.map(s => { const t = vk ? s[8] && Date.parse(s[8]) : null; return html`<div class="te-ob"><b>${s[0]}<small>actuellement ${s[4] == null ? '—' : s[4] + NB + 'km/h'}</small></b><span>${vk ? t ? `${quand(t)} ${hm(t)}` : '' : s[6] ? `à ${+s[6].slice(0, 2)}${NB}h${NB}${s[6].slice(3)}` : ''}</span>${pastille(vk ? s[7] : s[5])}</div>`; })}</div></section>`; }

  const LECT = html`<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>`, PAUSE = html`<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>`;
  return function TempeteEvt() {
    css(); const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [G, setG] = useState(null), [VC, setVC] = useState(null), [O, setO] = useState(undefined), [mode, setMode] = useState(Date.now() > V.deb + 6 * H ? 'mesure' : 'prevu'), [sous, setSous] = useState('max'), [k, setK] = useState(null), [joue, setJoue] = useState(false), [lieu, setLieu] = useState(() => E.ville()), [, tic] = useState(0);
    const vu = useRef('');
    useEffect(() => { let ok = true; const lit = () => E.charge('evt').then(j => { if (!ok || j.id !== V.id) { ok && setErr(true); return; } setErr(false); if (vu.current === j.maj) return; vu.current = j.maj; j = { ...j, t: j.t.map(x => x.map(y => Date.parse(y))) }; setJ(j); lisG(j).then(g => ok && setG(g)).catch(() => {}); fetch(B('v.json?v=' + j.maj.replace(/\D/g, ''))).then(r => r.json()).then(v => ok && setVC(v)).catch(() => {}); }).catch(() => ok && !vu.current && setErr(true));
      const obs = () => fetch(B('obs.json?r=' + Math.floor(Date.now() / 12e4)), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => ok && setO(x => o && o.st ? o : x || null)).catch(() => ok && setO(x => x || null));
      lit(); obs(); let n = 0; const t = setInterval(() => { if (document.visibilityState !== 'visible') return; n++; tic(n); if (n % 2 === 0) obs(); if (n % 10 === 0) lit(); }, 6e4); return () => { ok = false; clearInterval(t); }; }, []);
    // animation : les cartes se fondent l'une dans l'autre, puis retour au maximum de la journée
    useEffect(() => { if (!joue || !J || !G) return; let id = 0, t0 = 0; const n = J.t.length, dep = k == null || k >= n - 1 ? 0 : k, D = J.t.map(s => (s[1] - s[0]) / H >= 2 ? 1150 : 480);
      const f = t => { if (!t0) t0 = t; let r = t - t0, q = Math.floor(dep), x = dep - q; r += x * D[q]; while (q < n - 1 && r >= D[q]) { r -= D[q]; q++; } if (q >= n - 1) { setK(n - 1); if (r > 1300) { setJoue(false); setK(null); return; } } else { const u = r / D[q], e = u < .35 ? 0 : (u - .35) / .65; setK(q + Math.round(e * e * (3 - 2 * e) * 20) / 20); } id = requestAnimationFrame(f); };
      id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [joue, J, G]);
    const nom = `Tempête ${V.nom}`, date = `${paris(V.midi).j} ${J1(paris(V.midi).d)} ${paris(V.midi).m} ${V.jour.slice(0, 4)}`;
    if (!J) return html`<main class="te"><div class="te-h"><div class="te-in"><p class="te-ey">${date}</p><h1>${nom}</h1><p class="te-ch">${err ? 'Les données de la tempête ne sont pas disponibles pour l’instant. Réessaie dans quelques minutes.' : 'Chargement des rafales…'}</p></div></div></main>`;
    const now = Date.now(), dv = Object.entries(J.deps), tou = dv.filter(([, x]) => x.n >= .3 * x.tot), gm = Math.max(...J.fr.max), kM = k == null ? null : Math.min(J.t.length - 1, Math.round(k)), vk = !!O && now > V.deb && O.st.some(s => s[7] != null);
    // régions les plus touchées et leur heure la plus forte (créneau le plus fréquent de leurs départements), dans l'ordre du passage
    const RG = {}; tou.forEach(([d, x]) => { const r = RG[x.r] = RG[x.r] || { r: x.r, m: 0, n: 0, q: {} }; r.m = Math.max(r.m, x.max); r.n += x.n; r.q[x.q] = (r.q[x.q] || 0) + x.n; });
    const reg = Object.values(RG).map(r => ({ ...r, k: +Object.entries(r.q).sort((a, b) => b[1] - a[1])[0][0] })).map(r => ({ ...r, i: pl(J, J.regs && J.regs[r.r], r.k) })).sort((a, b) => b.m - a.m).slice(0, mob ? 4 : 6).sort((a, b) => a.i[0] - b.i[0] || a.i[1] - b.i[1] || b.m - a.m);
    const pi = pl(J, J.fr.p2, J.fr.n.indexOf(Math.max(...J.fr.n))), fini = now > V.fin, proch = Date.parse(J.maj) + 75 * 6e4, oT = O && Date.parse(O.t);
    const cond = tou.length ? `${tou.length} départements largement touchés. Rafales jusqu’à ${gm}${NB}km/h. Le plus fort est attendu ${paris(pi[0]).k === V.jourK ? paris(V.midi).j + ' ' : ''}${iv(pi)}.` : `Rafales jusqu’à ${gm}${NB}km/h dans la dernière prévision.`;
    const obsM = vk && O.st.filter(s => s[3] < 1000 && s[7] != null).sort((a, b) => b[7] - a[7])[0];
    const vgs = Object.keys((E.vigi() || {}).dep || {}).map(d => [d, vigDep(d)]).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]);
    return html`<main class="te"><header class="te-h"><div class="te-in"><p class="te-ey">${date}</p><h1>${nom}</h1><p class="te-ch">${fini ? `La tempête est passée. Rafale prévue la plus forte : ${gm}${NB}km/h ; les rafales mesurées sont sur la carte.` : cond}${obsM && obsM[7] >= 60 ? html` <b>Déjà mesuré : ${obsM[7]}${NB}km/h à ${obsM[0]}.</b>` : ''}</p>
        ${reg.length > 0 && html`<p class="te-pt">Heures les plus fortes, ${paris(V.midi).j} ${J1(paris(V.midi).d)} ${paris(V.midi).m}</p><ul class="te-pk" aria-label="Heure la plus forte par région">${reg.map(r => html`<li>${r.r}<b>${ivc(r.i)}</b><em>jusqu’à ${r.m}${NB}km/h</em></li>`)}</ul>`}
        <p class="te-mj">Prévision mise à jour <b>${quand(Date.parse(J.maj))} à ${hm(Date.parse(J.maj))}</b>${fini ? '' : now > proch ? ', la prochaine est en cours de calcul' : html`, prochaine vers <b>${hm(Math.ceil(proch / 6e5) * 6e5)}</b>`}.${oT ? html` Vent mesuré à <b>${hm(oT)}</b>, actualisé toutes les 10${NB}min environ.` : ''}</p></div></header>
      <div class="te-in te-g"><div class="te-co">
        <section class="te-b" style="--o:1"><h2>${mode === 'prevu' ? 'Où et quand ça va souffler' : 'Le vent mesuré'}</h2>
          <div class="te-sg" role="group" aria-label="Carte">${[['prevu', 'Prévu'], ['mesure', 'Mesuré']].map(([m, t]) => html`<button type="button" aria-pressed=${mode === m} onClick=${() => { setMode(m); setJoue(false); setK(null); }}>${t}</button>`)}</div>
          ${mode === 'mesure' && html`<div class="te-sg te-s2" role="group" aria-label="Rafales">${[['now', 'Maintenant'], ['max', vk ? 'Maximum de l’épisode' : 'Maximum du jour']].map(([m, t]) => html`<button type="button" aria-pressed=${sous === m} onClick=${() => setSous(m)}>${t}</button>`)}</div>`}
          <p class="te-ti">${mode === 'prevu' ? kM == null ? html`<b>Maximum de la journée</b> ${paris(V.midi).j} ${J1(paris(V.midi).d)} ${paris(V.midi).m}` : html`<b>${E.MAJ(paris(J.t[kM][0]).j)} ${hh(paris(J.t[kM][0]).h)} – ${hh(paris(J.t[kM][1]).h)}</b> jusqu’à ${J.fr.max[kM]}${NB}km/h`
            : !O ? (O === undefined ? 'Chargement des relevés…' : 'Relevés indisponibles pour le moment.') : sous === 'now' ? html`<b>${hm(oT)}</b> rafale des 10 dernières minutes` : vk ? html`<b>Depuis le début</b> jusqu’au relevé de ${hm(oT)}` : html`<b>${E.MAJ(jourL(oT))}</b> depuis minuit, jusqu’à ${hm(oT)}`}</p>
          <${Carte} J=${J} G=${G} O=${O} mode=${mode} sous=${sous} k=${k} lieu=${lieu} mob=${mob} vk=${vk}/>
          ${mode === 'prevu' && html`<div class="te-le"><button type="button" class="te-pl" aria-label=${joue ? 'Pause' : 'Lancer l’animation'} onClick=${() => setJoue(!joue)}>${joue ? PAUSE : LECT}</button><input type="range" class=${kM == null ? 'te-of' : ''} min="0" max=${J.t.length - 1} step="1" value=${kM == null ? 0 : kM} aria-label="Heure affichée" aria-valuetext=${kM == null ? 'maximum de la journée' : iv(J.t[kM])} onInput=${e => { setJoue(false); setK(+e.target.value); }}/></div>
            <div class="te-gr">${J.t.map((s, i) => [s, i]).filter(([, i]) => i % Math.ceil(J.t.length / (mob ? 5 : 9)) === 0).map(([s, i]) => html`<span style=${`left:${i / Math.max(1, J.t.length - 1) * 100}%`}>${paris(s[0]).k === V.jourK ? '' : paris(s[0]).j.slice(0, 3) + '. '}${paris(s[0]).h}${NB}h</span>`)}</div>
            ${kM != null && !joue && html`<button type="button" class="te-pls" onClick=${() => setK(null)}>Revoir le maximum de la journée</button>`}`}
          <div class="te-lg">${(mode === 'prevu' ? PAL : PALM).slice().reverse().filter(p => p[0] !== 130 || gm >= 130).map((p, i, L) => html`<span><i style=${`background:${p[1]}`}/>${i === 0 ? `moins de ${L[1][0]}` : i === L.length - 1 ? `${p[0]}${NB}km/h et plus` : p[0]}</span>`)}</div>
          <p class="te-mu" style="margin-top:8px">Touche la carte pour voir ${mode === 'prevu' ? 'la rafale et l’heure à cet endroit' : 'le relevé d’une station'}.</p></section>
        <${Deps} J=${J}/></div><div class="te-co">
        <${ChezToi} J=${J} VC=${VC} mob=${mob} lieu=${lieu} setLieu=${setLieu}/>
        <${Mesures} O=${O} vk=${vk}/>
        <section class="te-b" style="--o:5"><h2>Vigilance de Météo-France</h2>${vgs.length ? html`<p class="te-mu">Vent violent, pour l’épisode : seule cette vigilance fait foi.</p><ul class="te-vg">${vgs.map(([d, v]) => html`<li><i style=${`background:${E.VCOL[v]}`}/>${E.DEPN[d] || d}</li>`)}</ul>` : html`<p class="te-mu">${now < V.vig ? `La première carte qui couvre ${paris(V.midi).j} paraît ${quand(V.vig)} à 6${NB}h. Les départements en vigilance s’afficheront ici.` : 'Aucun département en vigilance vent pour l’épisode dans le dernier bulletin.'}</p>`}
          <div class="te-ln"><a href="https://vigilance.meteofrance.fr/fr" target="_blank" rel="noopener">Bulletin officiel ↗</a></div></section>
        ${!fini && html`<section class="te-b" style="--o:6"><h2>Ce qui peut encore changer</h2><p class="te-mu">La trajectoire de la dépression n’est pas figée : un décalage de 100${NB}km change les départements touchés. Notre chiffre est une moyenne de plusieurs modèles, elle arrondit les pointes : sur les caps et les côtes exposées, les rafales peuvent être plus fortes.</p></section>`}
        <section class="te-b" style="--o:7"><h2>Les bons gestes</h2><ul class="te-ge"><li>Avant : rentre ou attache ce qui peut s’envoler, gare ta voiture loin des arbres.</li><li>Pendant : reste chez toi si tu peux, évite les forêts et le bord de mer.</li><li>Ne touche jamais un fil électrique tombé au sol, ne monte pas sur un toit.</li><li>En cas d’urgence : 112, 18 ou 114 (par SMS).</li></ul></section></div></div>
      <div class="te-in" style="padding-top:0"><p class="te-src">${V.off ? '' : `Le nom « ${V.nom} » est celui utilisé par la presse ; à notre connaissance, il n’est pas encore officiel. `}Rafales prévues par Embellie, commune par commune (AROME, ARPEGE, ICON, IFS et GFS), les mêmes que dans les prévisions de chaque ville. Rafales mesurées : stations de Météo-France. Vent fort : 80${NB}km/h à l’intérieur, 90 sur le littoral et dans le Sud venté, 110 en montagne. <a class="lk" href="#tempete">Toutes les tempêtes et le vent des 48 prochaines heures</a></p></div></main>`;
  };
};
