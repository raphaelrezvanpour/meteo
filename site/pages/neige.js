// Page Enneigement (#neige) : neige au sol dans les hémisphères Nord (NOAA IMS + Rutgers) et Sud (NOAA GMASI), hauteurs mesurées en montagne
// (Météo-France, SLF, Environnement Canada) et focus sur la ville choisie. Données : d/neige/jour.json (outils/neige.py + outils/neige_monde.py) et d/bra.json.
// Disposition B (comme la page Cyclones) : grande carte plein cadre qu'on déplace et qu'on zoome, titre et réponse posés dessus, fiche à droite
// (tiroir sur mobile), puis des sections : près de chez toi, la saison en chiffres, l'année jour par jour, la neige en montagne, par région, Comprendre.
// Aucun chiffre n'est fabriqué ici : tout vient du calcul ou des bulletins ; une source absente donne « données indisponibles ».
// À ne pas confondre avec la page Montagne et ski (stations, pistes), dans app.js.
(window.EMB_PAGES = window.EMB_PAGES || {}).neige = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, paris, useMob, StChiffres, StBloc, StTab, StBarres, StComp, StCarte, SvPlein, bqDate } = E;
  const ok = v => v != null && v !== '' && isFinite(v);
  // ---- kit des graphiques (copie locale si app.js ne les a pas)
  const kW = E.useW ? () => { const r = useRef(null); return [r, E.useW(r)]; } : () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const f = () => r.current && setW(r.current.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const kLect = E.useLecture || (() => { const [x, setX] = useState(null), go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal; setX((e.clientX - b.left) * (vb && vb.width ? vb.width / b.width : 1)); };
    return [x, { style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; });
  // ---- palette (même que les pages océans / banquise)
  const STR = [[-1, '#123A7A'], [-.7, '#2563C9'], [-.42, '#6EA6E8'], [-.16, '#C4D8EE'], [0, '#E8E1D4'], [.16, '#F6D3AE'], [.42, '#F6A54C'], [.72, '#E5612A'], [1, '#C3262F'], [1.25, '#7E0E2E']];
  const pal = v => { v = cl(v, STR[0][0], STR[STR.length - 1][0]); let i = 0; while (i < STR.length - 2 && v > STR[i + 1][0]) i++; const [a, ca] = STR[i], [b, cb] = STR[i + 1], f = (v - a) / (b - a || 1), x = [1, 3, 5].map(k => parseInt(ca.slice(k, k + 2), 16)), y = [1, 3, 5].map(k => parseInt(cb.slice(k, k + 2), 16)); return `rgb(${x.map((u, k) => Math.round(u + (y[k] - u) * f)).join(',')})`; };
  const coulAn = t => pal((-.42 + .9 * t) / .45);
  const BLEU = '#2563C9', ROUGE = '#C4322B', HAUT = '#1F4E9C', BAS = '#C4322B', GRIS = '#7A7F8C', ORANGE = '#E0700F', INK = '#13224A', MU = '#5D6578';
  const NBm = z => String(Math.round(z)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  const km = n => NBm(Math.round(Math.abs(n) / 100) * 100);
  const kmK = n => NBm(Math.round(Math.abs(n) / 1000) * 1000);
  const sg = (v, k) => (v > 0 ? '+' : v < 0 ? '−' : '') + fr(Math.abs(v).toFixed(k));
  const sgKm = v => Math.round(Math.abs(v) / 100) === 0 ? '0' : (v > 0 ? '+' : '−') + km(v);
  const Mk = (v, k = 2) => ok(v) ? `${fr((+v).toFixed(k))}${NB}M${NB}km²` : '—';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], D0 = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jourDe = d => { let m = 0; while (m < 11 && d >= D0[m + 1]) m++; return `${d - D0[m] + 1}${d - D0[m] === 0 ? 'er' : ''} ${MOIS[m]}`; };
  const dC = iso => { if (!iso) return ''; const [, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; };
  const dL = iso => { if (!iso) return ''; const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOISL[m - 1]} ${a}`; };
  const ico = (p, s = 16) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: p }}/>`;
  const AGR = '<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6"/>', XX = '<path d="M6 6l12 12M18 6L6 18"/>';
  const dkm = (a, b, c, d) => { const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const cmT = v => ok(v) ? `${Math.round(v)}${NB}cm` : '—';
  const mT = v => ok(v) ? `${NBm(v)}${NB}m` : '—';

  // ---- échelle de l'épaisseur (cm → couleur), la même que le calcul (outils/neige_monde.py, EP_STOPS)
  const EPS = [[1, '#2B5C8A'], [5, '#3C86B8'], [10, '#5BB0D6'], [25, '#8FD3E6'], [50, '#CFEFF5'], [100, '#FFFFFF'], [200, '#FFE59A'], [400, '#FFB35C']];
  const coulEp = cm => { const x = Math.log(cl(cm, 1, 400)); let i = 0; while (i < EPS.length - 2 && x > Math.log(EPS[i + 1][0])) i++; const a = Math.log(EPS[i][0]), b = Math.log(EPS[i + 1][0]), f = cl((x - a) / (b - a), 0, 1), A = [1, 3, 5].map(k => parseInt(EPS[i][1].slice(k, k + 2), 16)), Bc = [1, 3, 5].map(k => parseInt(EPS[i + 1][1].slice(k, k + 2), 16)); return `rgb(${A.map((u, k) => Math.round(u + (Bc[k] - u) * f)).join(',')})`; };
  // légende en classes franches, comme la carte nette au zoom (méthode des « cartes nettes ») : une couleur par palier, de sa valeur à la suivante
  const GRAD = `linear-gradient(90deg,${EPS.map(([v, c], k) => `${c} ${(Math.log(v) / Math.log(400) * 100).toFixed(1)}% ${(Math.log(k < EPS.length - 1 ? EPS[k + 1][0] : 400) / Math.log(400) * 100).toFixed(1)}%`).join(',')})`;
  const Barre = () => html`<span class="nv-eb" aria-label="Échelle de l’épaisseur de neige, de 1 cm à 400 cm et plus"><i style=${`background:${GRAD}`}></i><span>${[1, 10, 50, 100, 400].map(v => html`<b style="font-weight:500">${v === 400 ? '400+' : v}</b>`)}<b style="font-weight:500">cm</b></span></span>`;
  // ---- projections des cartes (mêmes réglages que le calcul : outils/neige.py pos() et outils/neige_monde.py pos_sud())
  const rho = la => Math.tan(Math.PI / 4 - Math.abs(la) * Math.PI / 360);
  const posN = (la, lo) => { const hs = rho(20), r = rho(la), t = (lo - 10) * Math.PI / 180; return [(r * Math.sin(t) + hs) / (2 * hs), (hs + r * Math.cos(t)) / (2 * hs)]; };
  const posS = (la, lo) => { const hs = rho(.5), r = rho(la), t = (lo - 120) * Math.PI / 180; return [(r * Math.sin(t) + hs) / (2 * hs), (hs - r * Math.cos(t)) / (2 * hs)]; };
  // case de la grille IMS (outils/neige.py, classe Grille) qui contient un point ; octet : classe du jour (0-4) + 8 × jours enneigés sur 7 + 64 si d'habitude enneigée
  const caseIMS = (Gr, la, lo) => { if (!Gr || !Gr.grille || !Gr.boites) return null; const g = Gr.grille, R = 6371.228 * (1 + Math.sin(Math.PI / 3)) * Math.tan(Math.PI / 4 - la * Math.PI / 360), t = (lo - g.lon0) * Math.PI / 180;
    const x = R * Math.sin(t), y = -R * Math.cos(t), m = (g.n - 1) / 2; let c = x / (g.cell * (g.mi ? -1 : 1)) + m, r = m - y / g.cell; if (g.fl) r = g.n - 1 - r; r = Math.round(r); c = Math.round(c);
    for (const b of Gr.boites) { if (r < b.r0 || r >= b.r0 + b.nr || c < b.c0 || c >= b.c0 + b.nc) continue;
      if (!b._o) { try { const s = atob(b.b); b._o = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) b._o[k] = s.charCodeAt(k); } catch (e) { return null; } }
      const at = (rr, cc) => rr >= b.r0 && rr < b.r0 + b.nr && cc >= b.c0 && cc < b.c0 + b.nc ? b._o[(rr - b.r0) * b.nc + (cc - b.c0)] : null;
      // case de mer (ville sur la côte) : on prend la case de terre voisine la plus proche
      let v = at(r, c); if (v != null && ((v & 7) === 2 || (v & 7) === 4)) return { cls: v & 7, nj: (v >> 3) & 7, hab: (v >> 6) & 1, jours: Gr.jours };
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { v = at(r + dr, c + dc); if (v != null && ((v & 7) === 2 || (v & 7) === 4)) return { cls: v & 7, nj: (v >> 3) & 7, hab: (v >> 6) & 1, jours: Gr.jours, voisin: 1 }; }
      return null; }
    return null; };
  // massif du bulletin d'avalanche qui contient un point (contour), sinon le plus proche à moins de 25 km (même règle que la page Montagne)
  const dansPoly = (lo, la, a) => { let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const [xi, yi] = a[i], [xj, yj] = a[j]; if ((yi > la) !== (yj > la) && lo < (xj - xi) * (la - yi) / (yj - yi) + xi) d = !d; } return d; };
  const massifDe = (B, la, lo) => { if (!B || !Array.isArray(B.massifs)) return null; const m = B.massifs.find(m => (m.p || []).some(a => dansPoly(lo, la, a))); if (m) return { m, d: 0 }; let b = null, bd = 25; for (const x of B.massifs) { if (!ok(x.la)) continue; const d = dkm(la, lo, x.la, x.lo); if (d < bd) { bd = d; b = x; } } return b ? { m: b, d: bd } : null; };

  // ---- zones de montagne de la francophonie (stations mesurées regroupées par massif ; boîtes simples en latitude / longitude)
  const ZONES = [
    { id: 'alpes', nom: 'Alpes françaises', court: 'Alpes (France)', t: s => s.p === 'FR' && s.la < 46.45 && s.la > 43.6 && (s.lo >= 6.2 || (s.la < 46.1 && s.lo > 5.3)) },
    { id: 'pyrenees', nom: 'Pyrénées', court: 'Pyrénées', t: s => s.p === 'FR' && s.la < 43.4 && s.lo < 3.3 },
    { id: 'jura', nom: 'Jura', court: 'Jura', t: s => s.p === 'FR' && s.la >= 46.0 && s.la < 47.6 && s.lo > 5.2 && s.lo < 6.5 },
    { id: 'vosges', nom: 'Vosges', court: 'Vosges', t: s => s.p === 'FR' && s.la >= 47.6 && s.la < 48.8 && s.lo > 6.4 && s.lo < 7.7 },
    { id: 'mc', nom: 'Massif central', court: 'Massif central', t: s => s.p === 'FR' && s.la > 44.2 && s.la < 46.3 && s.lo > 1.8 && s.lo < 4.6 },
    { id: 'corse', nom: 'Corse', court: 'Corse', t: s => s.p === 'FR' && s.lo > 8.4 },
    { id: 'suisse', nom: 'Suisse (Alpes et Jura)', court: 'Suisse', t: s => s.src === 'slf' },
    { id: 'quebec', nom: 'Québec et Nouveau-Brunswick', court: 'Québec', t: s => s.src === 'eccc' }];
  const zoneDe = s => ZONES.find(z => z.t(s)) || null;
  const SRC = { mf: 'Météo-France', slf: 'SLF', eccc: 'Environnement Canada' };

  // ---- CSS de la page (préfixe nv- ; la carte qu'on déplace et qu'on zoome reprend les règles de la page Cyclones)
  const CSS = `.nv{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0B1A33;color:#fff}
.nv-map{position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 55%,#132A50 0%,#0B1A33 60%,#081328 100%)}
.nv-nz{position:absolute;inset:0}.nv-nz canvas{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}.nv-nzb{position:absolute;z-index:4;transform:translate(12px,-50%);pointer-events:none;background:rgba(10,20,40,.88);color:#fff;border-radius:8px;padding:6px 10px;font-size:13px;line-height:1.3;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.25)}.nv-nzb b{display:block;font-weight:600}.nv-nzb small{display:block;color:#C9D3E3;font-size:11.5px}.nv-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.nv-ge:active{cursor:grabbing}.nv-ws{position:absolute;inset:0;overflow:hidden}.nv-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}.nv-ws img.nv-base{-webkit-mask-image:radial-gradient(circle at 50% 50%,#000 64%,transparent 71%);mask-image:radial-gradient(circle at 50% 50%,#000 64%,transparent 71%)}
.nv-gr{position:absolute;left:0;right:0;top:0;height:300px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.8) 36%,rgba(8,16,33,.38) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.nv-top{position:absolute;z-index:2;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start}.nv-top>*{pointer-events:auto}
.nv-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.nv-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.nv-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.nv-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.nv-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.nv-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#7FB2F0}.nv-p1 i{background:#F6A54C}.nv-p2 i{background:#E5483A}
.nv-sw{display:flex;gap:8px;flex-wrap:wrap}.nv-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.nv-sw em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12.5px;font-variant-numeric:tabular-nums}.nv-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.nv-sw button[aria-pressed=true] em{color:#5B6680}.nv-sw i{display:block;width:10px;height:10px;border-radius:50%;background:#FFD45A;box-shadow:0 0 0 2px rgba(255,255,255,.7)}
.nv-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:390px;max-height:calc(100% - 76px);z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
button.nv-lg.nv-bb{border:0;background:none;box-shadow:none;color:inherit;font:inherit;padding:2px 0;margin:0;cursor:pointer;border-radius:0}button.nv-lg.nv-bb[aria-pressed=false]{color:#8E9AB0}.nv-bb[aria-pressed=false] .nv-bord{opacity:.35}
.nv-sw2{display:inline-block;width:26px;height:15px;border-radius:999px;background:#3A4A66;position:relative;flex:none;margin-left:2px}.nv-sw2 b{position:absolute;left:2px;top:2px;width:11px;height:11px;border-radius:50%;background:#fff;transition:left .15s}.nv-bb[aria-pressed=true] .nv-sw2{background:#F5B841}.nv-bb[aria-pressed=true] .nv-sw2 b{left:13px}
.nv-lgm .nv-sw2{background:#C9CFDA}.nv-lgm button.nv-lg.nv-bb{color:#13224A}
.nv-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px;min-height:26px}
.nv-lg{display:inline-flex;align-items:center;gap:7px}.nv-lg i{display:inline-block;width:20px;height:9px;border-radius:2px;outline:1px solid rgba(255,255,255,.3)}.nv-lg i.nv-bord{height:2.5px;outline:0;background:#F5B841}.nv-lg i.nv-moii{width:10px;height:10px;border-radius:50%;background:#FFD45A;outline:0;box-shadow:0 0 0 2px #fff}.nv-cr{color:#8E9AB0;margin-left:auto}
.nv-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.nv-ob,.nv-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.nv-ob{width:36px;padding:0}.nv-ob[aria-pressed=true]{color:#FFD45A}.nv-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.nv-ob:hover,.nv-ens:hover{background:rgba(25,40,70,.92)}
.nv-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.nv-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.nv-lab{position:absolute;white-space:nowrap;pointer-events:none;font:500 11.5px Geist,system-ui,sans-serif;color:#C9D4E6;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 8px rgba(9,23,48,.95);letter-spacing:.02em;z-index:1}
.nv-moi{position:absolute;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:50%;background:#FFD45A;border:2.5px solid #fff;box-shadow:0 0 0 5px rgba(255,212,90,.28);pointer-events:none;z-index:1}
.nv-moil{position:absolute;white-space:nowrap;pointer-events:none;background:rgba(14,26,51,.88);color:#fff;border-radius:7px;padding:2px 8px;font:600 12.5px Geist,system-ui,sans-serif;z-index:1}
.nv-vide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#AEBBD0;font-size:14px;text-align:center;padding:0 30px}
.nv-d .nv-top{left:max(24px,calc((100vw - 1240px)/2));top:22px;width:min(520px,calc(100vw - 540px));gap:14px}
.nv-m .nv-top{left:14px;right:14px;top:10px;gap:3px}.nv-m .nv-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.nv-m .nv-ti h1{font-size:22px;line-height:1.15}.nv-m .nv-ti p{margin:0;font-size:12.5px;white-space:nowrap}.nv-m .nv-gr{height:120px}
.nv-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.nv-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#7FB2F0}.nv-un i.nv-p1{background:#F6A54C}.nv-un i.nv-p2{background:#E5483A}
.nv-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.nv-bas::-webkit-scrollbar{display:none}.nv-m .nv-sw{flex-wrap:nowrap}.nv-m .nv-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}.nv-m .nv-sw em{font-size:12px}
.nv-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.nv-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.nv-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.5;display:flex;flex-wrap:wrap;gap:3px 14px}.nv-lgm .nv-lg i{outline-color:rgba(19,34,74,.25)}
.nv-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.nv-lab2{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.nv-big{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.nv-big b{font:700 34px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A;font-variant-numeric:tabular-nums}.nv-big span{font-size:13px;color:#5B6680}
.nv-ph{margin:0;font-size:14px;line-height:1.45;color:#13224A}
.nv-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.nv-dl div{min-width:0}.nv-dl dt{font-size:12px;color:#5B6680}.nv-dl dd{margin:1px 0 0;font-size:16px;font-weight:650;color:#13224A;line-height:1.3;font-variant-numeric:tabular-nums}.nv-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.nv-bd{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:700;align-self:flex-start}.nv-bd i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}.nv-b2{background:#FDE3E0;color:#A5180B}.nv-b1{background:#FFF0DB;color:#8A4B00}.nv-bb{background:#E3EEFC;color:#1B4FA8}
.nv-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.nv-src a{color:#13224A}
.nv-na{background:#FFF6E8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.45;color:#5C3A00}
.nv-pc{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:8px}.nv-pc h3{margin:0;font-size:15px;line-height:1.3;color:#13224A}.nv-pc p{margin:0;font-size:13.5px;line-height:1.45}
.nv-1l{font-size:14.5px;line-height:1.4;font-weight:600;color:#13224A}.nv-lk{align-self:flex-start;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
.nv-pf{width:100%}.nv-pf svg{display:block;overflow:visible}
.nv-st{margin:0;padding:0;list-style:none;font-size:13.5px}.nv-st li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:4px 12px;border-top:1px solid #EEEAE3;padding:7px 0}.nv-st li>span:first-child{min-width:0}.nv-st b{font-weight:650;font-variant-numeric:tabular-nums}.nv-st small{display:block;color:#5B6680;font-size:12px}.nv-st svg{display:block}
.nv-ims{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;line-height:1.45}.nv-ims i{flex:none;display:block;width:14px;height:14px;border-radius:3px;margin-top:3px;border:1px solid #C9D1DE}
.nv-nf{display:flex;gap:6px;align-items:flex-end}.nv-nf>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}.nv-nf span.nv-nb{display:block;width:100%;max-width:26px;background:#EEF3FA;border-radius:4px 4px 0 0;position:relative;height:44px}.nv-nf span.nv-nb i{position:absolute;left:0;right:0;bottom:0;background:#6EA6E8;border-radius:4px 4px 0 0}.nv-nf .nv-pr i{background:repeating-linear-gradient(135deg,#B8CFEE 0 3px,#DCE7F6 3px 6px)}.nv-nf b{font-size:12px}.nv-nf em{font-style:normal;font-size:11px;color:#5B6680}
.nv-zs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.nv-zs button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.nv-zs button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}.nv-zs em{font-style:normal;font-weight:400;opacity:.75;margin-left:5px}
.nv-g2{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:22px;align-items:start}.nv-mu{color:#5B6680}.nv-cred{margin:10px 0 0;font-size:12px;color:#5B6680;line-height:1.45}
.nv-tb{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}.nv-tb th{font-size:12px;font-weight:500;color:#5B6680;text-align:right;padding:6px 6px;border-bottom:1px solid #E6E2DA;white-space:nowrap}.nv-tb th:first-child,.nv-tb td:first-child{text-align:left;padding-left:0}.nv-tb td{text-align:right;padding:7px 6px;border-bottom:1px solid #EEEAE3;white-space:nowrap}.nv-tb tr.nv-rg td{font-weight:700;color:#5B6680;font-size:12px;letter-spacing:.04em;text-transform:uppercase;padding-top:14px}.nv-tb .nv-ici td{background:#FFF8E1}
.nv-tw{overflow-x:auto}
.nv-pt{position:absolute;transform:translate(-50%,-50%);width:9px;height:9px;border-radius:50%;border:1.5px solid #0B1A33;box-shadow:0 0 0 1px rgba(255,255,255,.7);pointer-events:none}
.nv-ptl{position:absolute;white-space:nowrap;pointer-events:none;font:600 11px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 6px rgba(9,23,48,.95)}
.nv-eb{display:inline-flex;flex-direction:column;gap:2px;min-width:200px}.nv-eb>i{display:block;height:9px;border-radius:2px}.nv-eb>span{display:flex;justify-content:space-between;font-size:11px;color:inherit;opacity:.85}
.nv-ep{display:flex;flex-direction:column;gap:10px}.nv-ep .sv-lec{border-radius:10px}.nv-vt{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.nv-vt td,.nv-vt th{padding:4px 0;border-top:1px solid #EEEAE3;text-align:right}.nv-vt th{font-weight:500;color:#5B6680;font-size:12px}.nv-vt td:first-child,.nv-vt th:first-child{text-align:left}
@media (max-width:899px){.nv-fi{padding:12px 16px 16px}.nv-big b{font-size:30px}.nv-g2{grid-template-columns:1fr}.nv-tb{font-size:13px}}`;
  const css = () => { if (!document.getElementById('css-neige3')) { const s = document.createElement('style'); s.id = 'css-neige3'; s.textContent = CSS; document.head.appendChild(s); } };
  // styles du graphique de l'année (repris de l'ancienne page)
  if (!document.getElementById('st-neige')) { const s = document.createElement('style'); s.id = 'st-neige'; s.textContent = `.nj-leg{display:flex;flex-direction:column;gap:5px}.nj-leg span{display:flex;align-items:center;gap:7px}.nj-leg i{display:inline-block;width:22px;height:9px;border-radius:2px;outline:1px solid rgba(255,255,255,.3)}.nj-leg i.nj-bord{height:2.5px;outline:0;background:#F5B841}.st-legm .nj-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}.st-legm .nj-leg i{outline-color:rgba(19,34,74,.25)}`; document.head.appendChild(s); }

  // ---------- courbe de l'année : SvAnnee d'app.js si elle gère les couleurs et une graduation adaptée, sinon copie locale (ancienne page)
  const AVEC_COUL = /couleurs/.test(String(E.SvCourbe || E.SvAnnee || ''));
  const ORDI_OK = !/sp > 12 \? 3 :/.test(String(E.SvCourbe || ''));
  function CourbeL({ c, an, fmt, comp, setComp, coul, noms, big, mob }) {
    const [r, W0] = kW(), [hv, setHv] = useState(null), [liste, setListe] = useState(false);
    const pas = c.pas || 1, ans = Object.entries(c.ans || {}).filter(([, v]) => v && v.length).sort((a, b) => a[0] - b[0]), A = Object.fromEntries(ans), ys = ans.map(([y]) => +y);
    const W = Math.max(280, W0 || 0), H = big ? Math.max(360, Math.min(560, innerHeight - 260)) : mob ? 240 : 330, L = mob ? 38 : 44, R = mob ? 44 : 64, T = 12, B = 26;
    const tout = [...c.clim, ...c.y, ...ans.flatMap(([, v]) => v)].filter(ok), lo = Math.min(0, ...tout), hi0 = Math.max(...tout), hi = hi0 + (hi0 - lo) * .04;
    const Xd = d => L + d / 364 * (W - L - R), Y = v => T + (hi - v) / ((hi - lo) || 1) * (H - T - B);
    const path = (v, st = 1) => { let d = '', up = true; v.forEach((u, i) => { if (!ok(u)) { up = true; return; } d += (up ? 'M' : 'L') + `${Xd(i * st).toFixed(1)} ${Y(u).toFixed(1)}`; up = false; }); return d || 'M0 0'; };
    const gr = []; for (let v = 0; v <= hi; v += 10) gr.push(v);
    const val = (y, d) => { const v = y === an ? c.y : A[y]; if (!v) return null; const st = y === an ? 1 : pas, k = Math.round(d / st); return ok(v[k]) ? v[k] : null; };
    const ny = c.y.length - 1, ye = c.y[ny], cm = comp.filter(y => A[y] && y !== an), cc = (y, i) => coul[y] || ['#7B3FA0', '#2E7D6B', '#B5487A', GRIS][i % 4];
    const sur = e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; setHv(Math.round(cl((x - L) / (W - L - R) * 364, 0, 364))); };
    const lignes = hv == null ? [] : [[an, ORANGE, val(an, hv)], ...cm.map((y, i) => [y, cc(y, i), val(y, hv)]), ['d’habitude', INK, c.clim[hv]]].filter(l => ok(l[2]));
    const bx = hv == null ? 0 : Xd(hv) > W - 236 ? Xd(hv) - 232 : Xd(hv) + 12;
    const ext = y => { const v = A[y]; let k = 0, best = -1; v.forEach((u, i) => { const d = i * pas, e = Math.abs(u - (c.clim[d] ?? u)); if (ok(u) && (d < 120 || d > 280) && e > best) { best = e; k = i; } }); return [Xd(k * pas), Y(v[k])]; };
    return html`<div class="sv-cbw">
      <div class="sv-cbl"><span><i class="sv-i26"></i><b>${an}</b></span><span><i class="sv-ihab"></i>moyenne 1991-2020</span>
        ${ys.length > 1 && html`<span class="sv-ramp">${ys[0]}<span>${Array.from({ length: 14 }, (_, k) => html`<i style=${`background:${coulAn(k / 13)}`}></i>`)}</span>${ys[ys.length - 1]} · une ligne par année</span>`}</div>
      ${setComp && ys.length > 0 && html`<div class="sv-cmp"><span class="oc-mu">Comparer avec</span>${cm.map((y, i) => html`<button type="button" class="sv-cy" style=${`--c:${cc(y, i)}`} onClick=${() => setComp(comp.filter(z => z !== y))} aria-label=${`Retirer ${y} de la comparaison`}><b>${y}</b>${noms[y] ? html`<span>${noms[y]}</span>` : ''}${ico(XX, 13)}</button>`)}
        ${cm.length < 4 && html`<span class="sv-plus"><button type="button" class="sv-cya" aria-expanded=${liste} onClick=${() => setListe(!liste)}>+ une année</button>${liste && html`<div class="sv-ans" role="listbox">${ys.slice().reverse().filter(y => !cm.includes(y)).map(y => html`<button type="button" role="option" onClick=${() => { setComp([...cm, y]); setListe(false); }}>${y}</button>`)}</div>`}</span>`}</div>`}
      <div class="sv-cbz" ref=${r}><svg viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} class="sv-cb" role="img" aria-label=${`Surface enneigée jour par jour en ${an}, comparée à chaque année depuis ${ys[0] || an}`} onPointerMove=${sur} onPointerLeave=${() => setHv(null)}>
        ${gr.map(v => html`<line x1=${L} x2=${W - R} y1=${Y(v)} y2=${Y(v)} stroke="#E9E4DA"/><text x=${L - 6} y=${Y(v) + 4} text-anchor="end" font-size="11" fill=${MU}>${fmt(v, true)}</text>`)}
        ${MOIS.map((m, i) => html`<text x=${Xd(D0[i] + 15)} y=${H - 7} text-anchor="middle" font-size="11" fill=${MU}>${mob ? m[0].toUpperCase() : m}</text>`)}
        ${ans.map(([y, v], i) => html`<path d=${path(v, pas)} fill="none" stroke=${coulAn(ans.length > 1 ? i / (ans.length - 1) : 1)} stroke-width="1" stroke-opacity=".7"/>`)}
        <path d=${path(c.clim)} fill="none" stroke=${INK} stroke-opacity=".6" stroke-width="1.4" stroke-dasharray="4 3"/>
        ${cm.map((y, i) => { const [x, yy] = ext(y), col = cc(y, i); return html`<path d=${path(A[y], pas)} fill="none" stroke="#fff" stroke-width="4"/><path d=${path(A[y], pas)} fill="none" stroke=${col} stroke-width="2"/><text x=${x} y=${yy + (yy > H / 2 ? 16 : -8)} text-anchor="middle" font-size="11.5" font-weight="700" fill=${col} paint-order="stroke" stroke="#fff" stroke-width="3">${y}</text>`; })}
        <path d=${path(c.y)} fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d=${path(c.y)} fill="none" stroke=${ORANGE} stroke-width="3" stroke-linejoin="round"/>
        ${ok(ye) && html`<circle cx=${Xd(ny)} cy=${Y(ye)} r="5.5" fill=${ORANGE} stroke="#fff" stroke-width="2"/><text x=${Xd(ny) + 9} y=${Y(ye) + 4} font-size="12.5" font-weight="800" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${an}</text>`}
        ${hv != null && html`<line x1=${Xd(hv)} x2=${Xd(hv)} y1=${T} y2=${H - B} stroke=${INK} stroke-opacity=".35" stroke-dasharray="2 3"/>${lignes.map(l => html`<circle cx=${Xd(hv)} cy=${Y(l[2])} r="3.5" fill=${l[1]} stroke="#fff" stroke-width="1.5"/>`)}
          <g transform=${`translate(${bx} ${T + 4})`}><rect width="220" height=${26 + lignes.length * 19} rx="9" fill="#fff" stroke="#E9E4DA"/><text x="12" y="19" font-size="12.5" font-weight="700" fill=${INK}>${jourDe(hv)}</text>
            ${lignes.map((l, k) => html`<g transform=${`translate(12 ${38 + k * 19})`}><rect y="-8" width="10" height="3" rx="1.5" fill=${l[1]}/><text x="16" y="-2" font-size="12" fill=${INK}>${l[0]}</text><text x="196" y="-2" text-anchor="end" font-size="12" font-weight="700" fill=${INK}>${fmt(l[2])}</text></g>`)}</g>`}
      </svg></div></div>`;
  }
  function AnneeL(p) {
    const [pl, setPl] = useState(false);
    return html`<div class="sv-an"><div class="sv-anh"><div><h2>L’année jour par jour</h2><p class="oc-mu">${p.sous}</p></div><button type="button" class="sv-agr" onClick=${() => setPl(true)}>${ico(AGR, 16)}${p.mob ? 'Agrandir' : 'Agrandir le graphique'}</button></div>
      <${CourbeL} ...${p}/>
      ${pl && html`<${SvPlein} titre="L’année jour par jour" close=${() => setPl(false)}><p class="oc-mu sv-pls">${p.sous}</p><${CourbeL} ...${p} big=${true}/></${SvPlein}>`}</div>`;
  }

  // ---------- déplacement et zoom de la carte du haut : même code que la page Cyclones (Geste), avec une vue de départ facultative (v1)
  const REP = 'emb-neige-reperes2';   // « 1 » : repères affichés sur la carte du haut (masqués par défaut ; nouvelle clé : l'ancien choix « affichés » ne compte plus)
  const BORD = 'emb-neige-bord';   // « 0 » : bord habituel de la neige masqué (affiché par défaut : c'est la comparaison à d'habitude)
  const FL = window.EMB_FLUIDE;
  const PINCE = 'emb-cy-pince';   // même clé que Cyclones : déjà zoomé une fois, l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, v1, borne: borneP, mob, rendu, outils, extra }) {
    // bornes du zoom lues à chaque geste (la molette est branchée une fois : elle doit voir le zoom maximum relevé quand la carte nette arrive)
    const bR = useRef(borneP); bR.current = borneP; const borne = n => bR.current(n);
    const [v, setV] = useState(() => borne(v1 || v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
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
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="nv-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="nv-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="nv-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="nv-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="nv-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="nv-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // ---------- carte nette au zoom (16/12, Raph : « même méthode que Montagne ») : au-delà du zoom ×2,5, hémisphère Nord, une toile couvre la carte visible,
  // coloriée par le navigateur pixel par pixel : position → latitude et longitude (projection polaire de la carte, inverse de posN) → valeurs publiées
  // sans perte (N_val.webp : part de neige IMS, glace de mer, terre / mer, bord habituel ; EN_val.webp et EN_d2_val.webp : épaisseur IFS et ICON-D2)
  // et relief des tuiles d'altitude Terrain Tiles (Terrarium, AWS Open Data ; « relief Mapzen » déjà crédité), ombré comme la carte Montagne.
  // Classes franches pour l'épaisseur (méthode des « cartes nettes »), bord de la neige net ; la toile suit la carte pendant un geste et se redessine
  // 0,15 s après (zone visible seulement). Les données gardent leur maille (IMS 24 km, IFS 9 km, ICON-D2 2,2 km) : bords doux, jamais de pixels.
  const TT = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const NZ = { tu: new Map(), att: 0, file: [], val: new Map() };
  const tuileAlt = (z, x, y, pret) => { const k = z + '/' + x + '/' + y; let e = NZ.tu.get(k);
    if (e) { if (e.a) return e.a; if (pret && !e.cb.includes(pret)) e.cb.push(pret); return null; }
    e = { a: null, cb: pret ? [pret] : [] }; NZ.tu.set(k, e);
    if (NZ.tu.size > 160) { for (const [kk, v] of NZ.tu) { if (v.a && NZ.tu.size > 120) NZ.tu.delete(kk); } }
    const go = () => { NZ.att++; const im = new Image(); im.crossOrigin = 'anonymous';
      const fin = ok => { NZ.att--; const n = NZ.file.shift(); if (n) n(); if (!ok) { NZ.tu.delete(k); return; }
        try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
          const D = g.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = D[i * 4] * 256 + D[i * 4 + 1] + D[i * 4 + 2] / 256 - 32768;
          e.a = a; const cb = e.cb; e.cb = []; cb.forEach(f => f()); } catch (x) { NZ.tu.delete(k); } };
      im.onload = () => fin(true); im.onerror = () => fin(false); im.src = TT(z, x, y); };
    if (NZ.att < 6) go(); else NZ.file.push(Object.assign(go, { k })); return null; };
  // valeurs sans perte (image → tableau ; canaux gardés : 'r', 'rgb' ou 'ra') ; une fois par adresse
  const chargeVal = (u, ca) => { let p = NZ.val.get(u); if (p) return p;
    p = new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const D = g.getImageData(0, 0, w, h).data, n = w * h, o = { w, h, r: new Uint8Array(n) };
        if (ca !== 'r') { o.g = new Uint8Array(n); o.b = new Uint8Array(n); } if (ca === 'ra') o.a = new Uint8Array(n);
        for (let i = 0; i < n; i++) { o.r[i] = D[i * 4]; if (o.g) { o.g[i] = D[i * 4 + 1]; o.b[i] = D[i * 4 + 2]; } if (o.a) o.a[i] = D[i * 4 + 3]; }
        c.width = c.height = 1; ok(o); } catch (x) { ko(x); } };
      im.onerror = ko; im.src = u; }); NZ.val.set(u, p); p.catch(() => NZ.val.delete(u)); return p; };
  // position dans la carte polaire du Nord (fractions du carré) → latitude, longitude : inverse de posN
  const invN = (fx, fy, o) => { const hs = rho(20), X = fx * 2 * hs - hs, C = fy * 2 * hs - hs, r = Math.hypot(X, C);
    o[0] = 90 - 2 * Math.atan(r) * 180 / Math.PI; let lo = 10 + Math.atan2(X, C) * 180 / Math.PI; o[1] = ((lo + 540) % 360) - 180; };
  const hex3 = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const C_MER = hex3('#0F2342'), C_TER = hex3('#33415C'), C_NEI = hex3('#F4F8FC'), C_GLA = hex3('#7F9BC2'), C_BRD = hex3('#F5B841'), C_CAL = hex3('#8E9DB4');
  const EPC = EPS.map(e => hex3(e[1])), classeEp = cm => { let i = -1; for (let k = 0; k < EPS.length; k++) if (cm >= EPS[k][0]) i = k; return i; };
  // échantillons : bilinéaire (valeurs continues) dans une grille w × h ; px, py en pixels de la grille (centre des pixels à +0,5)
  const bil = (A, w, h, px, py) => { px -= .5; py -= .5; if (px < 0) px = 0; if (py < 0) py = 0; if (px > w - 1.001) px = w - 1.001; if (py > h - 1.001) py = h - 1.001;
    const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, p = iy * w + ix; return (A[p] * (1 - fx) + A[p + 1] * fx) * (1 - fy) + (A[p + w] * (1 - fx) + A[p + w + 1] * fx) * fy; };
  const pres = (A, w, h, px, py) => A[cl(py | 0, 0, h - 1) * w + cl(px | 0, 0, w - 1)];
  // N_val, canal bleu : 0 hors de la zone IMS, sinon 1 + terre + 2 × (bord habituel, 0-100)
  const terreN = b => b && ((b - 1) & 1), freqN = b => b ? ((b - 1) >> 1) / 100 : 0;
  // altitude en un point (tuiles déjà chargées seulement) ; NaN si absente
  const altEn = (z, la, lo) => { const N = 256 * 2 ** z, X = (lo + 180) / 360 * N, s = Math.sin(la * Math.PI / 180), Y = (1 - Math.log((1 + s) / (1 - s)) / (2 * Math.PI)) / 2 * N;
    const tx = Math.floor(X / 256), ty = Math.floor(Y / 256), e = NZ.tu.get(z + '/' + (((tx % 2 ** z) + 2 ** z) % 2 ** z) + '/' + ty); if (!e || !e.a) return NaN;
    return bil(e.a, 256, 256, X - tx * 256, Y - ty * 256); };
  // valeur sous un point de la carte (fractions fx, fy), pour la bulle
  const valeurEn = (fx, fy, D, ep, z) => { const L = [0, 0]; invN(fx, fy, L); const o = { la: L[0], lo: L[1] }, N = D.n;
    if (N) { const b = pres(N.b, N.w, N.h, fx * N.w, fy * N.h); o.hors = !b; o.terre = !!terreN(b); o.neige = bil(N.r, N.w, N.h, fx * N.w, fy * N.h) / 254; o.glace = bil(N.g, N.w, N.h, fx * N.w, fy * N.h) / 254; }
    if (ep && D.e) { let v = null, src = 'IFS'; const d2 = D.d2;
      if (d2 && d2.v) { const qx = (fx - d2.box[0]) / (d2.box[2] - d2.box[0]) * d2.v.w, qy = (fy - d2.box[1]) / (d2.box[3] - d2.box[1]) * d2.v.h;
        if (qx >= 0 && qy >= 0 && qx < d2.v.w && qy < d2.v.h && pres(d2.v.a, d2.v.w, d2.v.h, qx, qy) > 127) { v = pres(d2.v.r, d2.v.w, d2.v.h, qx, qy) === 255 ? 255 : bil(d2.v.r, d2.v.w, d2.v.h, qx, qy); src = 'ICON-D2'; } }
      if (v == null) { const E_ = D.e, px = fx * E_.w, py = fy * E_.h; v = pres(E_.r, E_.w, E_.h, px, py) === 255 ? 255 : bil(E_.r, E_.w, E_.h, px, py); }
      o.cal = v >= 254.5; o.cm = o.cal ? null : (v / 12) * (v / 12); o.src = src; }
    if (z) { const a = altEn(z, o.la, o.lo); if (isFinite(a)) { o.alt = a; if (a <= 0 && o.terre === undefined) o.terre = false; } }
    return o; };
  function NetZoom({ V, l0, t0, Sz, Wv, Hm, D, ep, bord, mob }) {
    const cv = useRef(null), [Vr, setVr] = useState(null), [n, setN] = useState(0), zR = useRef(0), [bul, setBul] = useState(null);
    const q = mob ? 1 : Math.min(1.25, devicePixelRatio || 1);
    // redessin 0,15 s après le dernier mouvement (et quand une tuile arrive)
    useEffect(() => { const t = setTimeout(() => { const c = cv.current; if (!c) return; const W = Math.round(Wv * q), H = Math.round(Hm * q); c.width = W; c.height = H;
      const g = c.getContext('2d'), I = g.createImageData(W, H), O = I.data, A = new Float32Array(W * H), Nv = D.n, Ev = ep ? D.e : null, d2 = ep ? D.d2 : null, L = [0, 0];
      // échelle : mètres par pixel de la toile au centre ; niveau des tuiles : un pixel de tuile pour 1 à 2 pixels de la toile
      const f2 = (sx, sy) => [((sx / q - V.x) / V.s - l0) / Sz, ((sy / q - V.y) / V.s - t0) / Sz];
      const [ax, ay] = f2(W / 2, H / 2), [bx, by] = f2(W / 2 + 1, H / 2); const La = [0, 0], Lb = [0, 0]; invN(ax, ay, La); invN(bx, by, Lb);
      const R_ = Math.PI / 180, dm = 12742e3 * Math.asin(Math.sqrt(Math.sin((Lb[0] - La[0]) * R_ / 2) ** 2 + Math.cos(La[0] * R_) * Math.cos(Lb[0] * R_) * Math.sin((Lb[1] - La[1]) * R_ / 2) ** 2)) || 1;
      const z = cl(Math.floor(Math.log2(156543.03 * Math.cos(La[0] * R_) / dm)) - 1, 3, 12); zR.current = z;
      const Nz = 256 * 2 ** z, rel = V.s >= 2.5, need = new Set();
      const kE = 2.2 * Math.pow(Math.min(1, dm / 340), .2), az = 315 * R_, al = 42 * R_, sA = Math.sin(al), cA = Math.cos(al);
      const FX = new Float32Array(W * H), FY = new Float32Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * W + i, fx = ((((i + .5) / q - V.x) / V.s) - l0) / Sz, fy = ((((j + .5) / q - V.y) / V.s) - t0) / Sz; FX[p] = fx; FY[p] = fy;
        if (!rel || fx < 0 || fy < 0 || fx > 1 || fy > 1) { A[p] = NaN; continue; }
        invN(fx, fy, L); const X = (L[1] + 180) / 360 * Nz, sn = Math.sin(L[0] * R_), Y = (1 - Math.log((1 + sn) / (1 - sn)) / (2 * Math.PI)) / 2 * Nz;
        const tx = Math.floor(X / 256), ty = Math.floor(Y / 256), kx = ((tx % 2 ** z) + 2 ** z) % 2 ** z, k = z + '/' + kx + '/' + ty, e = NZ.tu.get(k);
        if (e && e.a) A[p] = bil(e.a, 256, 256, X - tx * 256, Y - ty * 256); else { A[p] = NaN; need.add(k); } }
      need.forEach(k => { const [zz, xx, yy] = k.split('/').map(Number); tuileAlt(zz, xx, yy, () => setN(x => x + 1)); });
      // bord habituel : lisse, sur la grille de N_val
      const FR = bord && !ep && Nv ? new Float32Array(W * H) : null;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * W + i, o = p * 4, fx = FX[p], fy = FY[p];
        if (fx < 0 || fy < 0 || fx > 1 || fy > 1) { O[o + 3] = 0; continue; }
        const nx = fx * Nv.w, ny = fy * Nv.h, b = pres(Nv.b, Nv.w, Nv.h, nx, ny), hors = !b;
        // terre ou mer : le relief quand il est là (côtes nettes), sinon la grille
        const h = A[p], terre = isFinite(h) ? h > 0 : !!terreN(b);
        let r, gg, bb, f = 1;
        if (!terre) { const gl = bil(Nv.g, Nv.w, Nv.h, nx, ny) / 254; [r, gg, bb] = C_MER; if (gl > .5) { r = r * .55 + C_GLA[0] * .45; gg = gg * .55 + C_GLA[1] * .45; bb = bb * .55 + C_GLA[2] * .45; } }
        else {
          // ombrage (même lumière que Montagne : nord-ouest de l'écran, 42°)
          if (isFinite(h)) { const hl = A[j * W + Math.max(0, i - 1)], hr = A[j * W + Math.min(W - 1, i + 1)], hu = A[Math.max(0, j - 1) * W + i], hd = A[Math.min(H - 1, j + 1) * W + i];
            if (isFinite(hl) && isFinite(hr) && isFinite(hu) && isFinite(hd)) { const gx = (Math.max(hr, 0) - Math.max(hl, 0)) / (2 * dm / q), gy = (Math.max(hd, 0) - Math.max(hu, 0)) / (2 * dm / q);
              const sl = Math.atan(kE * Math.hypot(gx, gy)), as = Math.atan2(-gx, gy), sh = cl((sA * Math.cos(sl) + cA * Math.sin(sl) * Math.cos(az - as)) / sA, 0, 2); f = cl(.42 + .62 * sh, .3, 1.25); } }
          if (ep) { let v = null;
            if (d2 && d2.v) { const qx = (fx - d2.box[0]) / (d2.box[2] - d2.box[0]) * d2.v.w, qy = (fy - d2.box[1]) / (d2.box[3] - d2.box[1]) * d2.v.h;
              if (qx >= 0 && qy >= 0 && qx < d2.v.w && qy < d2.v.h && pres(d2.v.a, d2.v.w, d2.v.h, qx, qy) > 127) v = pres(d2.v.r, d2.v.w, d2.v.h, qx, qy) === 255 ? 255 : bil(d2.v.r, d2.v.w, d2.v.h, qx, qy); }
            if (v == null) { const px = fx * Ev.w, py = fy * Ev.h; v = pres(Ev.r, Ev.w, Ev.h, px, py) === 255 ? 255 : bil(Ev.r, Ev.w, Ev.h, px, py); }
            if (v >= 254.5) { [r, gg, bb] = C_CAL; f = .7 + .3 * f; }
            else { const k = classeEp((v / 12) * (v / 12)); if (k >= 0) { [r, gg, bb] = EPC[k]; f = .62 + .38 * f; } else [r, gg, bb] = C_TER; } }
          else { const nv = bil(Nv.r, Nv.w, Nv.h, nx, ny) / 254, sN = cl((nv - .42) / .16, 0, 1);
            r = C_TER[0] + (C_NEI[0] - C_TER[0]) * sN; gg = C_TER[1] + (C_NEI[1] - C_TER[1]) * sN; bb = C_TER[2] + (C_NEI[2] - C_TER[2]) * sN; f = f * (1 - sN) + sN * cl(.6 + .4 * f, 0, 1.1);
            if (FR) { const q0 = Nv.b, w = Nv.w, hh = Nv.h, px = nx - .5, py = ny - .5, ix = cl(px | 0, 0, w - 2), iy = cl(py | 0, 0, hh - 2), ux = px - ix, uy = py - iy, P0 = iy * w + ix;
              FR[p] = (freqN(q0[P0]) * (1 - ux) + freqN(q0[P0 + 1]) * ux) * (1 - uy) + (freqN(q0[P0 + w]) * (1 - ux) + freqN(q0[P0 + w + 1]) * ux) * uy; } } }
        if (hors) { r *= .7; gg *= .7; bb *= .7; }
        const m_ = terre ? f : 1; O[o] = Math.min(255, r * m_); O[o + 1] = Math.min(255, gg * m_); O[o + 2] = Math.min(255, bb * m_); O[o + 3] = 255; }
      // trait du bord habituel (neige au moins une année sur deux ce jour-là), sur les terres seulement
      if (FR) { const lw = Math.max(1, Math.round(1.6 * q)); for (let j = lw; j < H - lw; j++) for (let i = lw; i < W - lw; i++) { const p = j * W + i, a = FR[p] - .5; if (!isFinite(a)) continue;
        if ((FR[p + lw] - .5) * a < 0 || (FR[p + lw * W] - .5) * a < 0) { const o = p * 4; if (O[o + 3] && isFinite(A[p]) ? A[p] > 0 : true) { O[o] = C_BRD[0]; O[o + 1] = C_BRD[1]; O[o + 2] = C_BRD[2]; } } } }
      g.putImageData(I, 0, 0); setVr(V); }, Vr ? 150 : 0); return () => clearTimeout(t); }, [V.s, V.x, V.y, Wv, Hm, ep, bord, n, D]);
    // la toile suit la carte pendant un geste : même transformation que l'image, depuis la vue où elle a été dessinée
    const k = Vr ? V.s / Vr.s : 1, tx = Vr ? V.x - Vr.x * k : 0, ty = Vr ? V.y - Vr.y * k : 0;
    // bulle de valeur : survol à la souris, toucher bref sur téléphone
    const quoi = (cx, cy) => { const fx = ((cx - V.x) / V.s - l0) / Sz, fy = ((cy - V.y) / V.s - t0) / Sz; if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return null; return { x: cx, y: cy, v: valeurEn(fx, fy, D, ep, zR.current) }; };
    const surv = e => { if (e.pointerType !== 'mouse' || e.buttons) { if (e.buttons) setBul(null); return; } const r = e.currentTarget.getBoundingClientRect(); setBul(quoi(e.clientX - r.left, e.clientY - r.top)); };
    const tap = e => { if (e.pointerType === 'mouse') return; const r = e.currentTarget.getBoundingClientRect(), b = quoi(e.clientX - r.left, e.clientY - r.top); setBul(b); };
    useEffect(() => { if (!bul || !mob) return; const t = setTimeout(() => setBul(null), 3500); return () => clearTimeout(t); }, [bul]);
    const txt = v => { if (!v) return null; const alt = ok(v.alt) && v.alt > 0 ? ` · ${NBm(Math.round(v.alt / 10) * 10)}${NB}m` : '';
      if (v.terre === false || (v.alt != null && v.alt <= 0)) return [v.glace > .5 ? 'Glace de mer' : 'Mer', ''];
      if (ep) return v.cal ? ['Glacier ou calotte', alt] : v.cm >= 1 ? [`≈ ${cmT(v.cm < 10 ? Math.round(v.cm) : Math.round(v.cm / 5) * 5)} de neige`, `${alt} · ${v.src}`] : ['Pas de neige', alt];
      return [v.hors ? 'Hors de la carte IMS' : v.neige >= .5 ? 'Neige au sol' : 'Pas de neige', `${alt}${v.hors ? '' : ' · IMS 24 km'}`]; };
    const tb = bul && txt(bul.v);
    return html`<div class="nv-nz" onPointerMove=${surv} onPointerLeave=${() => setBul(null)} onPointerUp=${tap}>
      <canvas ref=${cv} aria-hidden="true" style=${`width:${Wv}px;height:${Hm}px;transform:translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${k.toFixed(4)});opacity:${Vr ? 1 : 0}`}></canvas>
      ${tb && html`<span class="nv-nzb" style=${`left:${bul.x.toFixed(0)}px;top:${bul.y.toFixed(0)}px`}><b>${tb[0]}</b>${tb[1] ? html`<small>${tb[1].replace(/^ · /, '')}</small>` : null}</span>`}</div>`;
  }

  // étiquettes sans chevauchement : obstacles {b: [x0, y0, x1, y1]} d'abord, puis étiquettes {x, y (milieu), t, f, ancre, p, alt} de la plus prioritaire à la moins ; celles qui ne tiennent pas ne sont pas posées
  const place = (L, W, H) => { const pris = L.filter(l => l.b).map(l => l.b), out = [];
    L.filter(l => !l.b).sort((a, b) => b.p - a.p).forEach(l => { const w = String(l.t).length * l.f * .58 + (l.pad || 0), h = l.f + (l.padv || 4);
      for (const [x, an, dy] of [[l.x, l.ancre || 'middle', 0], ...(l.alt || [])]) { const y = l.y + dy, x0 = an === 'start' ? x : an === 'end' ? x - w : x - w / 2, b = [x0 - 2, y - h / 2, x0 + w + 2, y + h / 2];
        if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue;
        if (!pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) { pris.push(b); out.push({ ...l, x0, y0: b[1] }); break; } } });
    return out; };

  // ---------- focus sur la ville : bulletin d'avalanche du massif, stations mesurées proches, case de la carte satellite ----------
  function focus(vi, D, B) {
    if (!vi || !ok(vi.la)) return null;
    const M = D && D.montagnes, Gr = D && D.grille;
    const mm = massifDe(B, vi.la, vi.lo), m = mm && mm.m && mm.m.enn && Array.isArray(mm.m.enn.niv) && mm.m.enn.niv.length ? mm.m : null;
    // stations : celles du calcul (Météo-France, SLF, Environnement Canada) ; à défaut, les mesures Météo-France de bra.json
    const ST = M && Array.isArray(M.stations) ? M.stations : B && Array.isArray(B.mesures) ? B.mesures.map(x => ({ n: x[0], la: x[1], lo: x[2], z: x[3], hs: x[4], t: x[5], p: 'FR', src: 'mf', h: [null, null, null, null, null, null, x[6], x[4]] })) : [];
    const now = Date.now(), pres = ST.filter(s => ok(s.hs) && ok(s.la) && (!s.t || now - Date.parse(s.t.length <= 10 ? s.t + 'T12:00:00Z' : s.t) < 4 * 864e5)).map(s => ({ ...s, d: dkm(vi.la, vi.lo, s.la, s.lo) })).filter(s => s.d <= 25).sort((a, b) => a.d - b.d).slice(0, 8).sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
    const ims = caseIMS(Gr, vi.la, vi.lo);
    // la phrase : d'abord le bulletin (limite et épaisseur selon l'altitude), sinon les stations, sinon la carte satellite
    let ligne = null, src = null;
    if (m) { const e = m.enn, lim = [e.nord, e.sud].filter(ok), L = lim.length ? Math.min(...lim) : null, niv = e.niv.filter(r => ok(r[0])).sort((a, b) => a[0] - b[0]);
      const n2 = niv.find(r => L != null && r[0] >= L + 350 && ok(r[1]) && r[1] > 0) || niv.filter(r => ok(r[1]) && r[1] > 0).pop();
      ligne = L != null || n2 ? `neige au sol dès ${L != null ? mT(L) : '—'}${n2 ? `, ${cmT(n2[1])} à ${mT(n2[0])}` : ''}` : 'pas de neige au sol indiquée par le bulletin';
      src = 'bra'; }
    else if (pres.length) { const zs = x => ok(x.z) ? mT(x.z) : x.n, av = pres.filter(s => s.hs >= 1), sans = pres.filter(s => s.hs < 1), hautA = av[av.length - 1], basA = av[0], sansH = sans.filter(s => !basA || (s.z ?? 0) < (basA.z ?? 0)).pop();
      // la station enneigée la plus basse et la plus haute (si leurs altitudes diffèrent d'au moins 200 m), puis la plus haute sans neige en dessous
      ligne = av.length ? [basA !== hautA && ok(basA.z) && ok(hautA.z) && hautA.z - basA.z >= 200 ? `${cmT(basA.hs)} à ${zs(basA)}` : null, `${cmT(hautA.hs)} à ${zs(hautA)}`, sansH ? `pas de neige à ${zs(sansH)}` : null].filter(Boolean).join(', ')
        : `pas de neige mesurée (${pres.length} station${pres.length > 1 ? 's' : ''} à moins de 25${NB}km)`;
      const vieux = pres.filter(s => s.t && now - Date.parse(s.t.length <= 10 ? s.t + 'T12:00:00Z' : s.t) > 36e5 * 36);
      if (vieux.length === pres.length) ligne += ` (relevé${pres.length > 1 ? 's' : ''} du ${dC(pres.map(s => s.t).sort().pop())})`;
      src = 'st'; }
    else if (ims) { ligne = ims.cls === 4 ? 'neige au sol d’après la carte satellite' : 'pas de neige au sol d’après la carte satellite'; src = 'ims'; }
    const panne = B === null || D === null || (D && (!M || !Gr));   // une des sources en panne : on ne dit pas « rien autour de chez toi »
    return { vi, m, md: mm ? mm.d : null, pres, ims, ligne, src, panne, hist: m && M && Array.isArray(M.massifs) ? (M.massifs.find(x => x.c === m.c) || {}).h || [] : [] };
  }
  // profil du bulletin : épaisseur par altitude, versants nord et sud
  function Profil({ m, mob }) {
    const [r, W0] = kW(), e = m.enn, niv = e.niv.filter(x => ok(x[0])).sort((a, b) => b[0] - a[0]); if (!niv.length) return null;
    const W = W0 || 300, rowH = 30, H = niv.length * rowH + 28, Lw = 62, mx = Math.max(20, ...niv.flatMap(x => [x[1], x[2]].filter(ok))), bw = (W - Lw - 10) / 2 - 8, X = v => v / mx * bw;
    return html`<div class="nv-pf" ref=${r}>${W0 > 0 && html`<svg width=${W} height=${H} role="img" aria-label=${`Épaisseur de neige selon l’altitude, massif ${m.n} : ${niv.map(x => `${x[0]} m, nord ${x[1] ?? '?'} cm, sud ${x[2] ?? '?'} cm`).join(' ; ')}`}>
      <text x=${Lw + bw / 2} y="12" text-anchor="middle" font-size="11.5" fill=${MU}>versant nord</text><text x=${Lw + bw + 16 + bw / 2} y="12" text-anchor="middle" font-size="11.5" fill=${MU}>versant sud</text>
      ${niv.map((x, k) => { const y = 22 + k * rowH; return html`<text x=${Lw - 8} y=${y + 15} text-anchor="end" font-size="12.5" font-weight="600" fill=${INK}>${mT(x[0])}</text>
        <rect x=${Lw} y=${y + 3} width=${bw} height="18" rx="4" fill="#F1EEE8"/><rect x=${Lw} y=${y + 3} width=${ok(x[1]) ? Math.max(x[1] > 0 ? 3 : 0, X(x[1])) : 0} height="18" rx="4" fill="#6EA6E8"/>
        <text x=${Lw + 6} y=${y + 16} font-size="12" font-weight="700" fill=${INK}>${ok(x[1]) ? `${x[1]}${NB}cm` : '—'}</text>
        <rect x=${Lw + bw + 16} y=${y + 3} width=${bw} height="18" rx="4" fill="#F1EEE8"/><rect x=${Lw + bw + 16} y=${y + 3} width=${ok(x[2]) ? Math.max(x[2] > 0 ? 3 : 0, X(x[2])) : 0} height="18" rx="4" fill="#F6C08A"/>
        <text x=${Lw + bw + 22} y=${y + 16} font-size="12" font-weight="700" fill=${INK}>${ok(x[2]) ? `${x[2]}${NB}cm` : '—'}</text>`; })}
    </svg>`}</div>`;
  }
  // petite série de 7 jours (stations) : bâtons, aujourd'hui foncé ; rien d'inventé : les jours sans mesure restent vides
  const Mini = ({ h }) => { const v = (h || []).slice(-8), mx = Math.max(5, ...v.filter(ok)); if (v.filter(ok).length < 2) return html`<span></span>`;
    return html`<svg width="64" height="22" aria-hidden="true">${v.map((x, k) => ok(x) ? html`<rect x=${k * 8} y=${22 - Math.max(1.5, x / mx * 20)} width="6" height=${Math.max(1.5, x / mx * 20)} rx="1" fill=${k === v.length - 1 ? '#2563C9' : '#A9C6EE'}/>` : html`<rect x=${k * 8} y="20.5" width="6" height="1.5" fill="#E6E2DA"/>`)}</svg>`; };
  const evo7 = h => { const v = (h || []).slice(-8); if (!ok(v[v.length - 1])) return null; const k = v.findIndex(ok); if (k < 0 || k >= v.length - 1) return null; return { d: v[v.length - 1] - v[k], j: v.length - 1 - k }; };
  const Stations = ({ L, ici }) => html`<ul class="nv-st">${L.map(s => { const e = evo7(s.h); return html`<li><span><b style="font-weight:600">${s.n}</b>${s.man ? html`<span class="nv-mu" style="font-weight:400"> · relevé manuel</span>` : ''}<small>${ok(s.z) ? mT(s.z) : 'altitude inconnue'}${ok(s.d) ? ` · ${s.d < 1 ? 'sur place' : `à ${Math.round(s.d)}${NB}km`}` : ''} · ${SRC[s.src] || ''}${s.t && Date.now() - Date.parse(s.t.length <= 10 ? s.t + 'T12:00:00Z' : s.t) > 36e5 * 36 ? ` · relevé du ${dC(s.t)}` : ''}</small></span>
    <${Mini} h=${s.h}/><span style="text-align:right"><b>${cmT(s.hs)}</b><small>${e ? `${e.d > 0 ? '+' : e.d < 0 ? '−' : '±'}${Math.abs(Math.round(e.d))}${NB}cm en ${e.j}${NB}j` : 'évolution : pas encore'}</small></span></li>`; })}</ul>`;
  // neige fraîche du bulletin (cm en 24 h à l'altitude donnée) : jours relevés, puis jours prévus (hachurés)
  const NeigeFraiche = ({ m }) => { const nf = m.nf, j = nf && Array.isArray(nf.j) ? nf.j.filter(x => x && x[0]) : []; if (!j.length) return null;
    const jb = (m.d || '').slice(0, 10), mx = Math.max(10, ...j.map(x => x[2] || 0));
    return html`<div><p class="nv-lab2" style="margin-bottom:6px">Neige fraîche à ${mT(nf.alt)}, par 24${NB}h</p><div class="nv-nf">${j.map(([d, a, b]) => { const pr = jb && d > jb; return html`<div class=${pr ? 'nv-pr' : ''}><b>${ok(b) ? (ok(a) && a !== b ? `${a}-${b}` : b) : '—'}</b><span class="nv-nb"><i style=${`height:${Math.round((b || 0) / mx * 100)}%`}></i></span><em>${paris(Date.parse(d + 'T12:00:00Z')).j.slice(0, 3)}. ${+d.slice(8, 10)}</em></div>`; })}</div>
      <p class="nv-src" style="margin-top:4px">cm de neige fraîche en 24${NB}h, fourchette du bulletin ; hachuré : jours après le bulletin (prévus)</p></div>`; };
  // les 7 derniers jours du bulletin (gardés par le calcul) : limite d'enneigement
  const HistLim = ({ h }) => { const v = (h || []).filter(x => x && (ok(x[1]) || ok(x[2]))); if (v.length < 2) return html`<p class="nv-src">Évolution de la limite sur 7 jours : pas encore assez de bulletins gardés${v.length ? ` (le calcul les garde chaque jour depuis le ${dC(v[0][0])})` : ''}.</p>`;
    const a = v[0], b = v[v.length - 1], la = Math.min(...[a[1], a[2]].filter(ok)), lb = Math.min(...[b[1], b[2]].filter(ok));
    return html`<p class="nv-ph" style="font-size:13.5px">Limite de la neige : ${mT(la)} le ${dC(a[0])} → <b>${mT(lb)}</b> le ${dC(b[0])} (${lb < la ? 'la neige descend' : lb > la ? 'la neige remonte' : 'stable'}).</p>`; };
  const ImsTexte = ({ ims, vi }) => !ims ? null : html`<div class="nv-ims"><i style=${`background:${ims.cls === 4 ? '#F4F8FC' : '#33415C'}`}></i><span>Carte satellite IMS (cases de 24${NB}km) : <b>${ims.cls === 4 ? 'neige au sol' : 'pas de neige au sol'}</b> autour de ${vi.nom}${ims.voisin ? ' (case voisine, la ville est en bord de mer)' : ''}.
    ${ims.jours >= 7 ? ` Enneigée ${ims.nj} jour${ims.nj > 1 ? 's' : ''} sur les 7 derniers.` : ''} D’habitude à cette date : ${ims.hab ? 'enneigée (au moins une année sur deux depuis 1998)' : 'pas de neige (enneigée moins d’une année sur deux depuis 1998)'}.</span></div>`;

  // ---------- Comprendre ----------
  const comprendre = J => [['Comment mesure-t-on la neige ?', 'Pour la carte de l’hémisphère Nord, des analystes de la NOAA dessinent chaque jour la neige au sol à partir des images satellites et des stations (produit IMS, cases de 24 km). Pour l’hémisphère Sud, la carte GMASI de la NOAA est faite automatiquement à partir de plusieurs satellites, dont des capteurs à micro-ondes qui voient à travers les nuages (cases de 2 km). En montagne, des stations mesurent la hauteur de neige au sol, et les prévisionnistes de Météo-France la résument massif par massif dans les bulletins d’avalanche.'],
    ['Que veut dire « neige au sol dès 1 300 m » ?', 'C’est la limite d’enneigement du bulletin d’avalanche de Météo-France : l’altitude à partir de laquelle la neige couvre le sol de façon continue, différente sur les versants nord (plus froids, à l’ombre) et sud. Les épaisseurs données à 1 500, 2 000 ou 2 500 m sont des valeurs typiques du massif, pas celles d’un point précis.'],
    ['Pourquoi la carte et les stations ne disent pas toujours la même chose ?', 'Une case de la carte satellite fait 24 km de côté : un fond de vallée sans neige et des sommets enneigés peuvent y tenir ensemble. La case est dite enneigée quand la neige en couvre la plus grande partie. Les stations, elles, mesurent un seul point, à une altitude donnée.'],
    ['Que veut dire « d’habitude » ?', 'Pour l’hémisphère Nord, c’est la moyenne 1991-2020 du Rutgers Global Snow Lab pour la même date. Le trait jaune de la carte montre le bord habituel de la neige : là où elle était présente au moins une année sur deux à cette date, de 1998 à l’an dernier. Pour l’hémisphère Sud, la série de la carte GMASI est trop courte pour une moyenne : la page ne compare pas.'],
    ['Pourquoi le Groenland est-il compté ?', 'La série historique de Rutgers, qui remonte à 1966, l’inclut : on fait pareil pour comparer d’une année à l’autre.'],
    ['Et l’Antarctique ?', 'Il est couvert de glace et de neige toute l’année : il n’est pas compté dans la surface enneigée de l’hémisphère Sud, qui ne garde que les terres au nord de 60° S (Andes, Afrique australe, Australie, Nouvelle-Zélande).'],
    ['Quelles montagnes sont couvertes ?', 'Alpes françaises, Pyrénées et Corse : bulletins d’avalanche et stations de Météo-France. Jura, Vosges et Massif central : stations de Météo-France. Suisse : stations du SLF. Québec et Nouveau-Brunswick : relevés d’Environnement Canada. Ardennes, Atlas et les autres montagnes : pas de mesure ouverte pour l’instant, seule la carte satellite dit s’il y a de la neige.'],
    J && J.sources && ['D’où viennent les données ?', J.sources]].filter(Boolean);

  return function Neige() {
    const pnF = E.usePnx('neige', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), topR = useRef(null), [boite, setBoite] = useState(null);
    // repères posés sur la carte (noms des régions, stations mesurées) : masqués par défaut, activables, choix mémorisé ; ta ville reste toujours montrée ;
    // le trait jaune du bord habituel (comparaison à d'habitude, sujet de la carte) est affiché par défaut et masquable depuis la légende
    const [rep, setRep] = useState(() => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } });
    const [bord, setBord0] = useState(() => { try { return localStorage.getItem(BORD) !== '0'; } catch (e) { return true; } }), setBord = x => { setBord0(x); try { localStorage.setItem(BORD, x ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const basculeRep = () => { const n = !rep; setRep(n); try { localStorage.setItem(REP, n ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    const [nzD, setNzD] = useState(null), [nzVeut, setNzVeut] = useState(false);   // valeurs de la carte nette au zoom (hémisphère Nord), chargées au premier zoom
    const [couche, setCouche] = useState('sol'), [zE, setZE] = useState(false), [dE, setDE] = useState(false), [zN, setZN] = useState({}), zReq = useRef({}), [epPret, setEpPret] = useState(null);
    const [J, setJ] = useState(null), [err, setErr] = useState(false), [B, setB] = useState(undefined), [MO, setMO] = useState(undefined), [h, setH] = useState('N'), [comp, setComp] = useState(null), [zone, setZone] = useState(null), [vue, setVue] = useState(0), [, setPolice] = useState(0);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Enneigement · Embellie'; document.body.classList.add('ocean');
      E.charge('neige').then(setJ).catch(e => { console.warn(e); setErr(true); });
      // hauteurs mesurées et grille de la carte satellite : fichier à part (montagnes.json), lu par cette seule page
      fetch(E.img('neige', 'montagnes.json'), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => setMO(o && (o.montagnes || o.grille) ? o : null)).catch(() => setMO(null));
      fetch((window.DATA_BASE || '') + 'd/bra.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => setB(o && Array.isArray(o.massifs) ? o : null)).catch(() => setB(null));
      document.fonts && document.fonts.ready.then(() => setPolice(1)); const f = () => setPolice(x => x + 1); addEventListener('resize', f);
      return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    // rectangles réellement occupés par le titre, la réponse et les boutons posés sur la carte : aucune étiquette ne se pose dessous
    useEffect(() => { const e = topR.current; if (!e) return; const mp = e.parentElement.getBoundingClientRect(), R = [];
      [...e.children].forEach(k => [...(k.children.length ? k.children : [k])].forEach(z => { const g = document.createRange(); g.selectNodeContents(z); const u = z.tagName === 'BUTTON' || z.tagName === 'SPAN' || z.tagName === 'DIV' ? z.getBoundingClientRect() : g.getBoundingClientRect();
        if (u.width > 0) R.push([u.left - mp.left, u.top - mp.top, u.right - mp.left, u.bottom - mp.top].map(Math.round)); }));
      // bord gauche de la fiche et haut du bandeau de légende (ordinateur), mesurés : la fiche n'est pas collée au bord à 1920 px, la légende peut tenir sur deux lignes
      const pn = e.parentElement.querySelector('.nv-pn'), sb = e.parentElement.querySelector('.nv-sb'), xp = pn ? Math.round(pn.getBoundingClientRect().left - mp.left) : null, ys = sb ? Math.round(sb.getBoundingClientRect().top - mp.top) : null;
      const cle = JSON.stringify([R, xp, ys]); if (cle !== JSON.stringify(boite && [boite.R, boite.xp, boite.ys])) setBoite({ R, b: Math.max(0, ...R.map(q => q[3])), xp, ys }); });
    const EPd = J && J.epaisseur ? J.epaisseur : null;
    // valeurs de la carte nette : la neige au sol au premier zoom (≈ 250 Ko), l'épaisseur seulement si la couche Épaisseur est choisie (≈ 300 + 70 Ko)
    useEffect(() => { if (!nzVeut || !J || !J.hemis || !J.hemis.N || !J.hemis.N.val) return; let fini = false; const v = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', u = f => E.img('neige', f) + v;
      const ep = couche === 'ep' && J.epaisseur && J.epaisseur.N && J.epaisseur.N.val, d2 = couche === 'ep' && J.epaisseur && J.epaisseur.detail && J.epaisseur.detail.val ? J.epaisseur.detail : null;
      Promise.all([chargeVal(u(J.hemis.N.val), 'rgb'), ep ? chargeVal(u(ep), 'r').catch(() => null) : null, d2 ? chargeVal(u(d2.val), 'ra').catch(() => null) : null])
        .then(([n, e, dv]) => { if (!fini) setNzD(o => ({ n, e: e || (o && o.e) || null, d2: dv ? { v: dv, box: d2.box } : (o && o.d2) || null })); }).catch(() => { if (!fini) setNzD(null); });
      return () => { fini = true; }; }, [nzVeut, couche, J && J.maj]);
    useEffect(() => { if (couche !== 'ep' || !EPd) return; let fini = false; const ch = (u, f) => { const im = new Image(); im.onload = () => { if (!fini) f(true); }; im.src = E.img('neige', u) + (J.maj ? '?v=' + J.maj.replace(/\D/g, '') : ''); };
      ['N', 'S'].forEach(k => EPd[k] && EPd[k].carte_zoom && ch(EPd[k].carte_zoom, setZE)); EPd.detail && ch(EPd.detail.carte, setDE);
      (EPd.N && EPd.N.anim || []).concat(EPd.S && EPd.S.anim || []).forEach(a => { const im = new Image(); im.src = E.img('neige', a.f); }); return () => { fini = true; }; }, [couche, !!EPd]);
    // couche Épaisseur : jours de prévision mêlés en continu (EMB_FLUIDE.Fondu), de l'analyse (jour 0) au dernier jour
    const H2 = FL.useHorloge(J && J.epaisseur && J.epaisseur[h] && J.epaisseur[h].anim ? J.epaisseur[h].anim.length : 0, 0);
    useEffect(() => { H2.stop(); H2.pose(0); setEpPret(null); }, [h, couche]);
    if (!J && !err) return html`<main class="stp"><p class="oc-err">Chargement de la neige…</p></main>`;
    const now = Date.now(), HE = (J && J.hemis) || {}, N = HE.N || null, S = HE.S || null, P = h === 'S' ? S : N;
    const v = J && J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('neige', f) + v;
    const EP = EPd && EPd[h] && EPd[h].carte_hd ? EPd[h] : null, enEp = couche === 'ep' && !!EP, EA = EP ? EP.anim || [] : [], iEa = cl(Math.round(H2.t), 0, Math.max(0, EA.length - 1));
    const aCarte = enEp || (P && P.carte);
    const dateJ = (P && P.date) || (J && J.date), an = dateJ ? +dateJ.slice(0, 4) : new Date().getFullYear();
    const retard = dateJ && now - Date.parse(dateJ + 'T23:59:00Z') > 3 * 864e5;   // IMS et GMASI paraissent avec un jour de décalage : au-delà de 3 jours, la mise à jour est en retard
    const vi = E.ville ? E.ville() : null, F = J ? focus(vi, MO, B) : null;
    const ligneF = F && F.ligne ? `Autour de ${F.vi.nom} : ${F.ligne}` : null;
    // ---------- la réponse en une ligne ----------
    const hab = a => !ok(a) ? '' : a >= 1 ? 'plus que d’habitude' : a >= .3 ? 'un peu plus que d’habitude' : a <= -1 ? 'moins que d’habitude' : a <= -.3 ? 'un peu moins que d’habitude' : 'comme d’habitude';
    const rg = N && N.rang && N.rang[0] ? N.rang : null, grande = N && N.sens !== 'petite';
    const quoi = !J ? 'Données de la neige indisponibles' : h === 'S' ? (S ? `Hémisphère Sud : ${kmK(S.v)}${NB}km² enneigés hors Antarctique` : 'Hémisphère Sud : données indisponibles')
      : N ? `Hémisphère Nord : ${fr((+N.v).toFixed(1))}${NB}M${NB}km² enneigés${ok(N.a) ? `, ${hab(N.a)}` : ''}` : 'Hémisphère Nord : données indisponibles';
    const pill = !J ? { n: 1, t: 'Source ou calcul en panne : nouvel essai au prochain calcul' } : retard ? { n: 1, t: `Données du ${dL(dateJ)} : mise à jour en retard` } : !P ? { n: 1, t: h === 'S' ? 'La carte GMASI n’a pas pu être lue au dernier calcul' : 'La carte IMS n’a pas pu être lue au dernier calcul' }
      : h === 'N' && rg && rg[0] <= 3 ? { n: 2, t: rg[0] === 1 ? `Record : ${grande ? 'jamais autant' : 'jamais si peu'} de neige un ${dC(dateJ)}` : `${rg[0]}e ${grande ? 'plus grande' : 'plus petite'} surface pour un ${dC(dateJ)}` }
      : ok(P.d) ? { n: 0, t: `${P.d >= 0 ? 'La neige gagne' : 'La neige recule'} : ${sgKm(P.d)}${NB}km² en un jour` } : null;

    // ---------- géométrie du haut de page (mêmes règles que Cyclones) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36, BAND = 44, DROITE = 440;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const hautT = mob ? Math.max(58, boite ? boite.b + 6 : 58) : 0;
    // zone visible (rien de posé dessus) : sur ordinateur, à gauche de la fiche et au-dessus du bandeau ; sur mobile, entre le titre et le ruban
    const xP = !mob && boite && boite.xp ? boite.xp - 12 : Wv - DROITE, yL = !mob && boite && boite.ys ? boite.ys - 4 : Hm - BAND;
    const zv = mob ? [0, hautT, Wv, Hm - TIROIR - RUB - 16] : [0, 0, xP, yL];
    const titreB = !mob && boite ? boite.b : 0;
    // cadrage de départ : tout le disque de la carte (l'hémisphère jusqu'au fondu du bord, rayon 0,46 du côté) dans la zone libre, sans passer sous le titre,
    // la phrase, les boutons ni les outils (rectangles mesurés), à gauche de la fiche et au-dessus de la légende (mesurées) — même règle que Banquise (EMB_FLUIDE.cadrage)
    const Lo = Math.max(24, (Wv - 1240) / 2);
    const occC = [...(boite ? boite.R : [[0, 0, mob ? Wv : 560, mob ? 60 : 200]]), ...(mob ? [[Wv - 230, Hm - TIROIR - RUB - 72, Wv, Hm - TIROIR - RUB - 16]] : [[Lo - 6, yL - 64, Lo + 150, yL]])];
    const cad = FL.cadrage(FL.disque(.46), zv, occC, 10);
    const Sz = Math.round(cad.S), l0 = cad.l, t0 = cad.t, vcx = (zv[0] + zv[2]) / 2, vcy = (zv[1] + zv[3]) / 2;
    // zoom jusqu'au niveau où l'image la plus fine reste nette (≈ 1,3 pixel d'écran par pixel d'image) : 2 800 px (cartes « zoom ») ou 1 400 px ;
    // couche Épaisseur de l'hémisphère Nord avec le détail ICON-D2 (2 km) : jusqu'à ×8 (c'est là qu'on agrandit, sur les Alpes)
    const dpr = Math.min(2, devicePixelRatio || 1), pxMax = enEp ? (EP.carte_zoom ? 2800 : 1400) : P && P.carte_zoom && (bord ? true : P.carte_nu_zoom) ? 2800 : 1400;
    // carte nette au zoom (valeurs + relief des tuiles) : jusqu'à ×32 dans l'hémisphère Nord, comme la page Montagne ; sinon jusqu'au zoom où l'image reste nette
    const nzOk = h === 'N' && nzD && nzD.n && (!enEp || nzD.e), zMax = nzOk ? 32 : enEp && h === 'N' && EPd.detail ? 8 : cl(pxMax / (Sz * dpr) * 1.3, 1.5, 8);
    // bornes : de la vue d'ensemble au zoom net ; le centre de la zone visible reste toujours sur la carte (on peut amener n'importe quel point sous les yeux)
    const borne = n => { const s = cl(n.s, 1, zMax); return { s, x: cl(n.x, vcx - (l0 + Sz) * s, vcx - l0 * s), y: cl(n.y, vcy - (t0 + Sz) * s, vcy - t0 * s) }; };
    const pos = h === 'S' ? posS : posN, moiP = h === 'N' && P && P.carte && vi && ok(vi.la) && vi.la > 15 ? pos(vi.la, vi.lo) : null;
    const v1 = vue && moiP ? (() => { const s = 3, px = l0 + moiP[0] * Sz, py = t0 + moiP[1] * Sz; return { s, x: vcx - px * s, y: vcy - py * s }; })() : null;
    const obst = [...(boite ? boite.R : [[0, 0, mob ? Wv : 560, mob ? 60 : 200]]).map(q => [q[0] - 6, q[1] - 6, q[2] + 6, q[3] + 6]), ...(mob ? [[0, Hm - TIROIR - RUB - 18, Wv, Hm], [Wv - 230, Hm - TIROIR - RUB - 72, Wv, Hm]] : [[xP, 0, Wv, Hm], [0, yL, Wv, Hm], [0, yL - 60, 340, Hm]])];
    const STm = MO && MO.montagnes && Array.isArray(MO.montagnes.stations) ? MO.montagnes.stations : [];
    const rendu = V => { if (!aCarte) return null;
      const X = (fx, fy) => [(l0 + fx * Sz) * V.s + V.x, (t0 + fy * Sz) * V.s + V.y];
      // image : couche Épaisseur (l'analyse ; image de 2 800 px une fois agrandie ; les jours de prévision sont dessinés par-dessus, mêlés en continu)
      // ou neige au sol (sans le trait du bord habituel s'il est masqué) ; image de 2 800 px une fois agrandie, chargée seulement à ce moment-là
      const zs = !enEp && h === 'N' && V.s > 1.2 ? (bord ? P.carte_zoom : P.carte_nu_zoom) : null;
      if (zs && !zReq.current[zs]) { zReq.current[zs] = 1; const im = new Image(); im.onload = () => setZN(z => ({ ...z, [zs]: 1 })); im.src = url(zs); }
      const src = enEp ? (zE && V.s > 1.2 && EP.carte_zoom ? url(EP.carte_zoom) : url(EP.carte_hd)) : zs && zN[zs] ? url(zs) : !bord && h === 'N' && N.carte_nu ? url(N.carte_nu) : url(P.carte_hd || P.carte);
      const det = enEp && h === 'N' && iEa === 0 && dE && EPd.detail && V.s >= 1.8 ? EPd.detail : null;
      if (h === 'N' && V.s > 1.6 && !nzVeut) setTimeout(() => setNzVeut(true), 0);
      const nz = nzOk && V.s >= 2.5 && (!enEp || iEa === 0) ? html`<${NetZoom} V=${V} l0=${l0} t0=${t0} Sz=${Sz} Wv=${Wv} Hm=${Hm} D=${nzD} ep=${enEp} bord=${bord} mob=${mob}/>` : null;
      // couche Épaisseur, carte agrandie : hauteurs mesurées aux stations, même échelle de couleurs (repères masquables)
      const pts = enEp && h === 'N' && rep && iEa === 0 && V.s >= 2.2 ? STm.filter(x => ok(x.hs) && ok(x.la) && (x.src !== 'eccc' || !x.t || Date.now() - Date.parse(x.t + 'T12:00:00Z') < 3 * 864e5)).map(x => { const q = posN(x.la, x.lo), p = X(q[0], q[1]); return { x, p }; }) : [];
      const etq = rep ? (P.etiq || []).filter(e => e.type !== 'pole' && ok(e.x)).map(e => { const [x, y] = X(e.x / 100, e.y / 100); return { k: 't', x, y, t: e.nom, f: 11.5, p: 1, alt: [[x, 'middle', -14], [x, 'middle', 14]] }; }) : [];
      const moi = moiP ? X(moiP[0], moiP[1]) : null, dansZ = p => p && p[0] > 4 && p[0] < (mob ? Wv : xP) - 4 && p[1] > 4 && p[1] < (mob ? Hm - TIROIR - RUB - 18 : yL) && !obst.some(q => p[0] > q[0] && p[0] < q[2] && p[1] > q[1] && p[1] < q[3]);
      // stations : pas de points qui se chevauchent (les plus enneigées d'abord) ; sans neige seulement une fois bien agrandie
      const moiOk = dansZ(moi), ptsV = []; pts.filter(o => dansZ(o.p) && (o.x.hs >= 1 || V.s >= 5)).sort((a, b) => b.x.hs - a.x.hs).forEach(o => { if (!ptsV.some(q => Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]) < 12) && !(moi && moiOk && Math.hypot(moi[0] - o.p[0], moi[1] - o.p[1]) < 14)) ptsV.push(o); });
      const etqP = V.s >= 3.5 ? ptsV.filter(o => o.x.hs >= 1).map(o => ({ k: 'pt', x: o.p[0] + 7, y: o.p[1], t: `${Math.round(o.x.hs)} cm`, f: 11, p: 2 + Math.min(5, o.x.hs / 50), ancre: 'start', alt: [[o.p[0] - 7, 'end', 0]] })) : [];
      const labs = place([...obst.map(b => ({ b })), ...(moiOk ? [{ b: [moi[0] - 10, moi[1] - 10, moi[0] + 10, moi[1] + 10] }] : []),
        ...(moiOk ? [{ k: 'moi', x: moi[0] + 14, y: moi[1], t: vi.nom, f: 12.5, pad: 16, padv: 8, p: 99, ancre: 'start', alt: [[moi[0] - 14, 'end', 0], [moi[0], 'middle', -22], [moi[0], 'middle', 22]] }] : []), ...ptsV.map(o => ({ b: [o.p[0] - 5, o.p[1] - 5, o.p[0] + 5, o.p[1] + 5] })), ...etqP, ...etq], mob ? Wv : Wv - DROITE, Hm - (mob ? 0 : BAND));
      const alt = enEp ? `Carte de l’épaisseur de neige estimée par le modèle IFS du CEPMMT, hémisphère ${h === 'S' ? 'Sud' : 'Nord'}${iEa > 0 && EA[iEa] ? `, prévision pour le ${dL(EA[iEa].t)}` : ''}` : h === 'S' ? `Carte de la neige au sol dans l’hémisphère Sud, ${dL(P.date)}` : `Carte de la neige au sol dans l’hémisphère Nord, ${dL(P.date)}${rep ? ', avec le bord habituel de la neige en trait jaune' : ''}`;
      return html`<div class="nv-ws"><img class="nv-base" src=${src} alt=${alt} draggable="false"
          style=${`left:${(l0 * V.s + V.x).toFixed(1)}px;top:${(t0 * V.s + V.y).toFixed(1)}px;width:${(Sz * V.s).toFixed(1)}px;height:${(Sz * V.s).toFixed(1)}px`}/>
        ${enEp && EA.length > 1 && FL.gl.ok && epPret !== false && html`<${FL.Fondu} key=${'ep' + h} urls=${EA.map(a => url(a.f))} H=${H2} w=${Wv} h=${Hm} masque=${[.4525, .502]} visible=${() => H2.t > .001}
          place=${() => [[l0 * V.s + V.x, t0 * V.s + V.y, Sz * V.s, Sz * V.s]]} onPret=${setEpPret}/>`}
        ${det && html`<img src=${url(det.carte)} alt="" draggable="false" style=${`left:${((l0 + det.box[0] * Sz) * V.s + V.x).toFixed(1)}px;top:${((t0 + det.box[1] * Sz) * V.s + V.y).toFixed(1)}px;width:${((det.box[2] - det.box[0]) * Sz * V.s).toFixed(1)}px;height:${((det.box[3] - det.box[1]) * Sz * V.s).toFixed(1)}px`}/>`}
        ${nz}
        ${ptsV.map(o => html`<span class="nv-pt" style=${`left:${o.p[0].toFixed(1)}px;top:${o.p[1].toFixed(1)}px;background:${o.x.hs >= 1 ? coulEp(o.x.hs) : '#33415C'}`}></span>`)}
        ${moiOk && html`<span class="nv-moi" style=${`left:${moi[0].toFixed(1)}px;top:${moi[1].toFixed(1)}px`}></span>`}
        ${labs.map(e => e.k === 'moi' ? html`<span class="nv-moil" style=${`left:${e.x0.toFixed(0)}px;top:${e.y0.toFixed(0)}px`}>${e.t}</span>` : e.k === 'pt' ? html`<span class="nv-ptl" style=${`left:${e.x0.toFixed(0)}px;top:${(e.y0 + 1).toFixed(0)}px`}>${e.t}</span>` : html`<span class="nv-lab" style=${`left:${e.x0.toFixed(0)}px;top:${(e.y0 + 1).toFixed(0)}px`}>${e.t}</span>`)}</div>`; };
    const oeil = E.BtNoms({ on: rep, tog: basculeRep, cls: 'nv-ens', detail: 'les noms des régions et les stations mesurées' });
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:${BAND + 12}px`;
    const carte = aCarte ? html`<${Geste} key=${h + Hm + Wv + Sz + (v1 ? 'v' + vue : '')} v0=${{ s: 1, x: 0, y: 0 }} v1=${v1} borne=${borne} mob=${mob} outils=${outils} rendu=${rendu} extra=${oeil}/>`
      : html`<div class="nv-vide" style=${`padding-right:${mob ? 30 : DROITE + 30}px;padding-top:${hautT}px`}>${!J ? 'Carte indisponible : les données de la neige ne se chargent pas.' : h === 'S' ? 'Carte de l’hémisphère Sud indisponible au dernier calcul.' : 'Carte du jour indisponible : la carte IMS n’a pas pu être lue au dernier calcul.'}</div>`;
    // ---------- boutons : hémisphère, près de chez toi (le bouton des repères est avec les outils de zoom) ----------
    const sw = html`<div class="nv-sw" role="group" aria-label="Choisir la carte">${[['N', 'Nord', N], ['S', 'Sud', S]].map(([k, t, Q]) => html`<button type="button" aria-pressed=${h === k} onClick=${() => { setH(k); setVue(0); }}>${t}<em>${Q && ok(Q.v) ? (k === 'N' ? Mk(Q.v, 1) : `${kmK(Q.v)}${NB}km²`) : 'indisponible'}</em></button>`)}
      ${EPd && html`<button type="button" aria-pressed=${couche === 'sol'} onClick=${() => setCouche('sol')}>Neige au sol</button><button type="button" aria-pressed=${couche === 'ep'} onClick=${() => setCouche('ep')}>Épaisseur</button>`}
      ${h === 'N' && moiP && html`<button type="button" aria-pressed=${!!vue} onClick=${() => setVue(x => x ? 0 : 1)}><i></i>${mob ? vi.nom : `Zoomer sur ${vi.nom}`}</button>`}</div>`;
    const pj = dateJ ? paris(Date.parse(dateJ + 'T12:00:00Z')) : null;
    const titre = html`<div class="nv-ti"><h1>Enneigement</h1><p>${pj ? (mob ? `${pj.j.slice(0, 3)}. ${dC(dateJ)}` : `Neige au sol, hémisphères Nord et Sud · carte du ${pj.j} ${dL(dateJ)}`) : 'Neige au sol, hémisphères Nord et Sud'}</p></div>`;
    const verdict = mob ? html`<p class="nv-un" title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'nv-p' + (pill ? pill.n : 0)}></i>${quoi.replace(/^Hémisphère (Nord|Sud) : /, (_, x) => `${x} : `).replace(Wv < 400 && h === 'N' ? / enneigés,/ : /$^/, ',')}</p>`
      : html`<div class="nv-vd"><b>${quoi}</b>${pill && html`<span class=${'nv-pl nv-p' + pill.n}><i></i>${pill.t}</span>`}</div>`;
    // ---------- la fiche ----------
    const nonDispo = msg => html`<div class="nv-fi"><p class="nv-lab2">${h === 'S' ? 'Hémisphère Sud' : 'Hémisphère Nord'}</p><div class="nv-big"><b style="font-size:26px">Données indisponibles</b></div><div class="nv-na">${msg}</div></div>`;
    const blocVille = F ? html`<div class="nv-pc"><p class="nv-lab2">Près de chez toi</p>
        ${ligneF ? html`<p class="nv-1l">${ligneF}</p>` : F.panne ? html`<div class="nv-na">Autour de ${F.vi.nom} : données indisponibles pour le moment (bulletins, stations ou carte satellite en panne au dernier calcul).</div>` : html`<p class="nv-ph">Autour de ${F.vi.nom} : pas de bulletin, de station ni de case de la carte satellite dans nos sources.</p>`}
        ${F.src === 'bra' && html`<p class="nv-src">Bulletin d’avalanche Météo-France, massif ${F.m.n}${F.md ? ` (à ${Math.round(F.md)}${NB}km)` : ''}, enneigement du ${dC(F.m.enn.date)} ; versant nord : ${mT(F.m.enn.nord)}, sud : ${mT(F.m.enn.sud)}.</p>`}
        ${F.src === 'st' && html`<p class="nv-src">Hauteurs mesurées aux stations à moins de 25${NB}km (${[...new Set(F.pres.map(s => SRC[s.src]))].join(', ')}).</p>`}
        ${F.src === 'ims' && html`<p class="nv-src">Carte satellite IMS de la NOAA, cases de 24${NB}km : pas de bulletin ni de station de mesure près de chez toi.</p>`}
        <button type="button" class="nv-lk" onClick=${() => { const e = document.getElementById('nv-ici'); e && e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>Voir le détail ↓</button></div>`
      : J ? html`<div class="nv-pc"><p class="nv-lab2">Près de chez toi</p><p class="nv-ph">Choisis ta ville (recherche en haut de page) pour voir la neige autour de chez toi.</p></div>` : null;
    const ficheN = !J ? nonDispo('Les données de la neige ne se chargent pas : la source ou notre calcul est en panne. Nouvel essai dans un moment.') : !N ? nonDispo('La carte IMS de la NOAA n’a pas pu être lue au dernier calcul : nouvel essai dans quelques heures.') : html`<div class="nv-fi">
      <p class="nv-lab2">Hémisphère Nord · ${pj ? pj.j : ''} ${dL(N.date)}</p>
      <div class="nv-big"><b>${Mk(N.v)}</b><span>de terres enneigées${/groenland/i.test(N.base || '') ? ', Groenland compris' : ''}</span></div>
      ${rg && rg[0] <= 5 && html`<span class=${'nv-bd ' + (rg[0] <= 3 ? (grande ? 'nv-bb' : 'nv-b2') : 'nv-b1')}><i></i>${rg[0] === 1 ? `Record pour un ${dC(N.date)}` : `${rg[0]}e plus ${grande ? 'grande' : 'petite'} surface pour un ${dC(N.date)}`}</span>`}
      ${N.phrase && html`<p class="nv-ph">${N.phrase}</p>`}
      <dl class="nv-dl">
        <div><dt>Depuis hier</dt><dd style=${ok(N.d) ? `color:${N.d >= 0 ? BLEU : ROUGE}` : ''}>${ok(N.d) ? `${sgKm(N.d)}${NB}km²` : '—'}</dd></div>
        <div><dt>Sur une semaine</dt><dd style=${ok(N.s) ? `color:${N.s >= 0 ? BLEU : ROUGE}` : ''}>${ok(N.s) ? `${sg(N.s / 1e6, 2)}${NB}M${NB}km²` : '—'}</dd></div>
        <div><dt>Écart à la moyenne 1991-2020</dt><dd style=${ok(N.a) ? `color:${N.a >= 0 ? BLEU : ROUGE}` : ''}>${ok(N.a) ? `${sg(N.a, 2)}${NB}M${NB}km²` : '—'}<small>${ok(N.pct) ? `${sg(N.pct, 1)}${NB}%` : ''}</small></dd></div>
        <div><dt>Rang pour un ${dC(N.date)}</dt><dd>${rg ? html`${E.stOrd(rg[0])} plus ${grande ? 'grande' : 'petite'}<small>sur ${rg[1]} ans</small>` : '—'}</dd></div></dl>
      ${blocVille}
      <p class="nv-src">Carte NOAA/NSIDC IMS (cases de 24${NB}km), parue avec un jour de décalage ; « d’habitude » : Rutgers Global Snow Lab.</p></div>`;
    const ficheS = !J ? nonDispo('Les données de la neige ne se chargent pas : la source ou notre calcul est en panne. Nouvel essai dans un moment.') : !S ? nonDispo(J && J.sud && J.sud.txt ? J.sud.txt : 'La carte GMASI de la NOAA n’a pas pu être lue au dernier calcul : nouvel essai dans quelques heures.') : html`<div class="nv-fi">
      <p class="nv-lab2">Hémisphère Sud · ${pj ? pj.j : ''} ${dL(S.date)}</p>
      <div class="nv-big"><b>${kmK(S.v)}${NB}km²</b><span>de terres enneigées, hors Antarctique</span></div>
      <p class="nv-ph">${(() => { const m = +S.date.slice(5, 7); return m >= 11 || m <= 3 ? 'C’est l’été austral : la neige ne tient plus que sur les plus hauts sommets des Andes et, plus rarement, des Alpes néo-zélandaises.' : m >= 5 && m <= 9 ? 'C’est l’hiver austral : la neige couvre la Patagonie et les Andes, les Alpes néo-zélandaises, les montagnes du sud-est de l’Australie et parfois le Lesotho.' : 'Saison de transition dans l’hémisphère Sud : la neige reste surtout sur les Andes et en Patagonie.'; })()}</p>
      <dl class="nv-dl">
        <div><dt>Depuis hier</dt><dd>${ok(S.d) ? `${sgKm(S.d)}${NB}km²` : '—'}${!ok(S.d) && html`<small>pas encore de série</small>`}</dd></div>
        <div><dt>Sur une semaine</dt><dd>${ok(S.s) ? `${sgKm(S.s)}${NB}km²` : '—'}${!ok(S.s) && html`<small>pas encore de série</small>`}</dd></div>
        ${(S.regions || []).filter(r => ok(r.v)).map(r => html`<div><dt>${r.nom}</dt><dd>${kmK(r.v)}${NB}km²</dd></div>`)}</dl>
      <div class="nv-na" style="background:#EEF3FA;color:#2D4A7A">Pas de moyenne de référence : la carte GMASI est trop récente pour dire si c’est plus ou moins que d’habitude.</div>
      <p class="nv-src">Carte NOAA/NESDIS GMASI (cases de 2${NB}km), d’après les satellites ; surfaces ${S.calcul === 'noaa' ? 'publiées par la NOAA avec la carte' : 'calculées par Embellie sur cette carte'}.</p></div>`;
    // ---------- fiche de la couche Épaisseur : ce que c'est (une estimation de modèle), le jour choisi, et ce que vaut le modèle comparé aux stations ce jour-là
    const tP = t => t ? t.replace(/Z$/, ':00Z') : t, jC = t => { const q = paris(Date.parse(tP(t))); return `${q.j.slice(0, 3)}. ${q.d}`; };
    const VT = ({ v, nom }) => { const L = v ? ['moins de 1 000 m', '1 000 à 2 000 m', '2 000 m et plus'].filter(k => v[k]) : []; return L.length ? html`<table class="nv-vt"><caption style="text-align:left;font-size:12.5px;color:#5B6680;padding-bottom:4px">${nom}</caption><thead><tr><th>Altitude des stations</th><th>Stations</th><th>Mesuré</th><th>Modèle</th><th>Écart moyen</th></tr></thead>
      <tbody>${L.map(k => html`<tr><td>${k}</td><td>${v[k].n}</td><td>${v[k].obs_moy} cm</td><td>${v[k].mod_moy} cm</td><td><b>${v[k].ecart_moyen} cm</b></td></tr>`)}</tbody></table>` : null; };
    const ficheEp = EP && html`<div class="nv-fi"><p class="nv-lab2">Épaisseur de neige · ${h === 'S' ? 'hémisphère Sud' : 'hémisphère Nord'}</p>
      <${JourEp} H=${H2} EA=${EA} run=${EPd.run} jC=${jC}/>
      <div class="nv-na" style="background:#EEF3FA;color:#2D4A7A">Épaisseur <b>estimée par le modèle</b> IFS du CEPMMT (cases de 25${NB}km)${EPd.detail && h === 'N' ? html`, et en détail par le modèle ICON-D2 du DWD (2${NB}km) sur les Alpes, le Jura, les Vosges et le Massif central` : ''} : ce n’est pas une mesure. En montagne, les cases du modèle lissent le relief : les vallées et les sommets s’y confondent.</div>
      ${EA.length > 1 && epPret !== false && FL.gl.ok && html`<div class="nv-ep"><${FL.Lecture} H=${H2} pret=${epPret === true} lab=${k => k === 0 ? 'analyse' : jC(EA[k].t)}/><p class="nv-src">Jour par jour jusqu’au ${dL(EA[EA.length - 1].t.slice(0, 10))} (prévision IFS ; le détail ICON-D2 et les stations ne s’affichent que sur l’analyse).</p></div>`}
      <${VT} v=${EPd.verif && EPd.verif.ifs} nom="Ce que vaut l’analyse IFS ce jour, comparée aux stations de mesure"/>
      ${h === 'N' && html`<${VT} v=${EPd.verif && EPd.verif.icon_d2} nom="Ce que vaut l’analyse ICON-D2 ce jour (dans son domaine)"/>`}
      ${h === 'N' && html`<p class="nv-src">Carte agrandie : les points sont les hauteurs mesurées aux stations (Météo-France, SLF, Environnement Canada), avec les mêmes couleurs.</p>`}
      ${h === 'N' && F && blocVille}
      <p class="nv-src">Modèles : ECMWF IFS (données ouvertes, CC BY 4.0)${EPd.detail ? ` ; DWD ICON-D2 (CC BY 4.0), run du ${dC(EPd.detail.run.slice(0, 10))} à ${+EPd.detail.run.slice(11, 13)}${NB}h UTC` : ''}.</p></div>`;
    const fiche = enEp ? ficheEp : h === 'S' ? ficheS : ficheN;
    const legende = h === 'S' ? html`<span class="nv-lg"><i style="background:#F4F8FC"></i>neige au sol</span><span class="nv-lg"><i style="background:#4A6286"></i>glace de mer</span><span class="nv-lg"><i style="background:#33415C"></i>terre sans neige</span>`
      : html`<span class="nv-lg"><i style="background:#F4F8FC"></i>neige au sol</span><span class="nv-lg"><i style="background:#415A7A"></i>glace de mer</span><span class="nv-lg"><i style="background:#33415C"></i>terre sans neige</span>${P && P.carte_nu ? html`<button type="button" class="nv-lg nv-bb" aria-pressed=${bord} title=${bord ? 'Masquer le bord habituel' : 'Afficher le bord habituel'} onClick=${() => setBord(!bord)}><i class="nv-bord"></i>bord habituel de la neige<span class="nv-sw2"><b></b></span></button>` : html`<span class="nv-lg"><i class="nv-bord"></i>bord habituel de la neige</span>`}${moiP && html`<span class="nv-lg"><i class="nv-moii"></i>${vi.nom}</span>`}`;
    const credit = enEp ? `Crédit : ECMWF (IFS)${EPd.detail && h === 'N' ? ' · DWD (ICON-D2)' : ''}` : h === 'S' ? 'Crédit : NOAA/NESDIS GMASI' : 'Crédit : NOAA/NSIDC IMS';
    const legendeEp = html`<span class="nv-lg">Épaisseur estimée</span><${Barre}/><span class="nv-lg"><i style="background:#33415C"></i>pas de neige</span><span class="nv-lg"><i style="background:#8E9DB4"></i>calottes et glaciers</span>${h === 'N' && rep && html`<span class="nv-lg"><i class="nv-moii" style="background:#8FD3E6;box-shadow:0 0 0 1.5px #0B1A33"></i>station (mesure)</span>`}`;
    const haut = mob ? html`<section class="nv nv-m" style="margin-top:-16px">
        <div class="nv-map" style=${`height:${Hm}px`}>${carte}<div class="nv-gr"></div><div class="nv-top" ref=${topR}>${titre}${verdict}</div>
          <div class="nv-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="nv-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${aCarte && html`<p class="nv-lgm">${enEp ? legendeEp : legende}<span class="nv-lg">${credit}</span></p>`}</div></section>`
      : html`<section class="nv nv-d" style="margin-top:-22px">
        <div class="nv-map" style=${`height:${Hm}px`}>${carte}<div class="nv-gr"></div>
          <div class="nv-top" ref=${topR}>${titre}${verdict}${sw}</div>
          <aside class=${'nv-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="neige"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="neige"/>`}
          <div class="nv-sb">${aCarte ? (enEp ? legendeEp : legende) : html`<span>Carte indisponible</span>`}<span class="nv-cr">${credit}</span></div></div></section>`;
    if (!J) return html`<main class="stp"><div class="st-in">${haut}<${StComp} q=${comprendre(J)}/></div></main>`;

    // ---------- près de chez toi (détail) ----------
    const M = MO && MO.montagnes, ST = M && Array.isArray(M.stations) ? M.stations : [];
    const blocIci = F && html`<div id="nv-ici" style="scroll-margin-top:12px"><${StBloc} titre=${`Près de chez toi : ${F.vi.nom}`} sous=${ligneF ? ligneF.replace(/^Autour de [^:]+: /, '').replace(/^./, c => c.toUpperCase()) : F.panne ? 'Données indisponibles pour le moment' : 'Rien dans nos sources autour de cette ville'}>
      <div class="nv-g2"><div style="display:flex;flex-direction:column;gap:14px">
        ${F.m ? html`<div><p class="nv-lab2" style="margin-bottom:6px">Massif ${F.m.n} · bulletin Météo-France</p><${Profil} m=${F.m} mob=${mob}/>
            <p class="nv-src">Neige au sol dès ${mT(F.m.enn.nord)} au nord et ${mT(F.m.enn.sud)} au sud · enneigement du ${dC(F.m.enn.date)} (bulletin du ${dC(F.m.d)})${F.md ? ` · massif le plus proche, à ${Math.round(F.md)}${NB}km` : ''}.</p></div>
          <${HistLim} h=${F.hist}/><${NeigeFraiche} m=${F.m}/>`
          : B === null ? html`<div class="nv-na">Bulletins d’avalanche Météo-France : données indisponibles pour le moment.</div>`
          : B && Array.isArray(B.massifs) && B.massifs.some(m => ok(m.la) && dkm(F.vi.la, F.vi.lo, m.la, m.lo) < 70) ? html`<p class="nv-ph" style="font-size:13.5px">Pas de massif suivi par un bulletin d’avalanche près de ${F.vi.nom} : les bulletins de Météo-France couvrent les Alpes françaises, les Pyrénées et la Corse.</p>` : null}
        <${ImsTexte} ims=${F.ims} vi=${F.vi}/>
        ${!F.ims && MO && MO.grille && html`<p class="nv-src">Carte satellite : ${F.vi.nom} est hors des zones détaillées (Europe de l’Ouest, Québec et Acadie, Maghreb).</p>`}
        ${MO !== undefined && !(MO && MO.grille) && html`<div class="nv-na">Carte satellite autour de ta ville : données indisponibles au dernier calcul.</div>`}</div>
      <div><p class="nv-lab2" style="margin-bottom:4px">Hauteurs mesurées à moins de 25${NB}km</p>
        ${F.pres.length ? html`<${Stations} L=${F.pres}/><p class="nv-src" style="margin-top:6px">Bâtons : hauteur chaque jour sur les 8 derniers jours (case grise : pas de mesure ce jour-là). ${F.pres.some(s => s.src === 'mf') ? 'Météo-France : le calcul garde une mesure par jour, l’évolution sur 7 jours se complète jour après jour.' : ''}</p>`
          : html`<p class="nv-ph" style="font-size:13.5px">${M ? 'Aucune station de nos sources ne mesure la neige à moins de 25 km.' : MO === undefined ? 'Chargement des stations…' : 'Stations de mesure : données indisponibles au dernier calcul.'}</p>`}</div></div></${StBloc}></div>`;

    // ---------- la saison en chiffres (Nord) et le Sud ----------
    const c = N && N.courbe && N.courbe.clim && N.courbe.y ? N.courbe : null, ys = c && c.ans ? Object.keys(c.ans).map(Number) : [], anN = N ? +N.date.slice(0, 4) : an, court = N ? dC(N.date) : '';
    const col = x => ok(x) ? (x > 0 ? BLEU : x < 0 ? ROUGE : null) : null;
    const chiffres = N ? [{ l: 'Surface enneigée', v: Mk(N.v), s: `terres de l’hémisphère Nord${/groenland/i.test(N.base || '') ? ', Groenland compris' : ''}` },
      ok(N.d) && { l: 'Depuis hier', v: `${sgKm(N.d)}${NB}km²`, c: col(N.d) },
      ok(N.s) && { l: 'Sur une semaine', v: `${sg(N.s / 1e6, 2)}${NB}M${NB}km²`, c: col(N.s) },
      ok(N.a) && { l: 'Par rapport à d’habitude', v: `${sg(N.a, 2)}${NB}M${NB}km²`, c: col(N.a), s: ok(N.pct) ? `${sg(N.pct, 1)}${NB}% · moyenne 1991-2020` : 'moyenne 1991-2020' },
      rg && { l: `Rang pour un ${court}`, v: html`${E.stOrd(rg[0])} plus ${grande ? 'grande' : 'petite'}`, s: `sur ${rg[1]} ans, depuis ${anN - rg[1] + 1}` },
      S && ok(S.v) && { l: 'Hémisphère Sud', v: `${kmK(S.v)}${NB}km²`, s: `hors Antarctique, le ${dC(S.date)} (GMASI)` }].filter(Boolean) : [];
    const coul = {}, nomsAn = {};
    if (c && c.max_an) { coul[c.max_an] = HAUT; nomsAn[c.max_an] = `le plus enneigé un ${court}`; }
    if (c && c.rec_an) { coul[c.rec_an] = BAS; nomsAn[c.rec_an] = `le moins enneigé un ${court}`; }
    if (!coul[anN - 1]) coul[anN - 1] = GRIS;
    const cmp = comp || [c && c.max_an, c && c.rec_an, anN - 1].filter((y, k, a) => y && ys.includes(y) && a.indexOf(y) === k);
    const pc = x => fr((+x).toFixed(1)), sousA = `Surface enneigée de l’hémisphère Nord en millions de km², chaque année depuis ${ys.length ? Math.min(...ys) : 1967} (données hebdomadaires de Rutgers) · en pointillés, la moyenne 1991-2020`;
    // ---------- la neige en montagne ----------
    const parZ = {}; ST.forEach(s => { const z = zoneDe(s); if (z) (parZ[z.id] = parZ[z.id] || []).push(s); });
    const zIci = F && F.pres.length ? (zoneDe(F.pres[0]) || {}).id : F && F.m ? 'alpes' : null;
    const zs = ZONES.filter(z => (parZ[z.id] || []).length), zid = zone && parZ[zone] ? zone : zIci && parZ[zIci] ? zIci : zs.length ? zs[0].id : null, Z = ZONES.find(z => z.id === zid), LZ = zid ? parZ[zid].slice().sort((a, b) => (b.z ?? -1) - (a.z ?? -1)) : [];
    const erreurs = M ? M.erreurs || [] : ['mf', 'slf', 'eccc'];
    const massifs = B && Array.isArray(B.massifs) ? B.massifs.filter(m => m.enn && Array.isArray(m.enn.niv)) : [];
    const REG = ['Alpes du Nord', 'Alpes du Sud', 'Pyrénées', 'Corse'], alts = [...new Set(massifs.flatMap(m => m.enn.niv.map(x => x[0])))].filter(ok).sort((a, b) => a - b);
    const fr3 = m => { const nf = m.nf && Array.isArray(m.nf.j) ? m.nf.j.filter(x => x && x[0] && (!m.d || x[0] <= m.d.slice(0, 10))).slice(-3) : []; return nf.length ? nf.reduce((a, x) => a + (x[2] || 0), 0) : null; };
    const nv = (m, a) => { const r = m.enn.niv.find(x => x[0] === a); return r ? `${r[1] ?? '—'} / ${r[2] ?? '—'}` : ''; };
    const tabMassifs = massifs.length ? (mob
      ? html`<${StTab} fiche=${true} tetes=${['Massif', 'Neige dès (N / S)', ...alts.map(a => mT(a)), 'Fraîche 3 j']} lignes=${REG.flatMap(rgn => massifs.filter(m => m.reg === rgn).map(m => [html`${m.n}<span class="nv-mu" style="font-weight:400"> · ${rgn}</span>`, `${mT(m.enn.nord)} / ${mT(m.enn.sud)}`, ...alts.map(a => nv(m, a) ? `${nv(m, a)} cm` : '—'), ok(fr3(m)) ? `${fr3(m)}${NB}cm` : '—']))}/>`
      : html`<div class="nv-tw"><table class="nv-tb"><thead><tr><th>Massif</th><th>Neige dès (nord / sud)</th>${alts.map(a => html`<th>${mT(a)} (cm)</th>`)}<th>Fraîche, 3 j</th><th>Bulletin</th></tr></thead><tbody>
          ${REG.map(rgn => { const L = massifs.filter(m => m.reg === rgn); return L.length ? html`<tr class="nv-rg"><td colspan=${alts.length + 4}>${rgn}</td></tr>${L.map(m => html`<tr class=${F && F.m && F.m.c === m.c ? 'nv-ici' : ''}><td>${m.n}${F && F.m && F.m.c === m.c ? html` <span class="nv-mu">· près de chez toi</span>` : ''}</td><td>${mT(m.enn.nord)} / ${mT(m.enn.sud)}</td>${alts.map(a => html`<td>${nv(m, a) || html`<span class="nv-mu">—</span>`}</td>`)}<td>${ok(fr3(m)) ? `${fr3(m)}${NB}cm` : '—'}</td><td class="nv-mu">${dC(m.d)}</td></tr>`)}` : null; })}</tbody></table></div>`) : null;
    const blocMont = html`<${StBloc} titre="La neige en montagne" sous=${`Hauteurs de neige mesurées dans les montagnes de la francophonie${M && M.maj ? ` · calcul du ${dC(M.maj)} à ${paris(Date.parse(M.maj)).h}${NB}h` : ''}`}>
      ${zs.length ? html`<div class="nv-zs" role="group" aria-label="Choisir les montagnes">${zs.map(z => html`<button type="button" aria-pressed=${z.id === zid} onClick=${() => setZone(z.id)}>${mob ? z.court : z.nom}<em>${parZ[z.id].length}</em></button>`)}</div>
        <div class="nv-g2"><div><${Nuage} L=${LZ} mob=${mob}/></div><div><p class="nv-lab2" style="margin-bottom:4px">${Z.nom} : ${LZ.length} station${LZ.length > 1 ? 's' : ''}, de la plus haute à la plus basse</p><${StListe} L=${LZ}/></div></div>`
        : html`<div class="nv-na">${MO === undefined ? 'Chargement des hauteurs mesurées…' : 'Hauteurs de neige mesurées : données indisponibles au dernier calcul.'}</div>`}
      ${erreurs.length > 0 && M && html`<div class="nv-na" style="margin-top:12px">Données indisponibles au dernier calcul : ${erreurs.map(e => ({ mf: 'stations Météo-France', slf: 'stations suisses (SLF)', eccc: 'relevés d’Environnement Canada' })[e] || e).join(', ')}.</div>`}
      <p class="nv-cred">Non couverts faute de mesures ouvertes : Ardennes, Atlas et les autres montagnes ; seule la carte satellite dit s’il y a de la neige. Sources : Météo-France ; WSL Institut pour l’étude de la neige et des avalanches <a href="https://www.slf.ch" target="_blank" rel="noopener">SLF</a> (CC BY 4.0) ; Environnement et Changement climatique Canada (Licence du gouvernement ouvert – Canada).</p></${StBloc}>`;
    const blocBRA = html`<${StBloc} titre="Massifs : la neige selon l’altitude" sous="Bulletins d’avalanche de Météo-France : altitude d’où la neige couvre le sol, et épaisseur typique (nord / sud, en cm) aux altitudes de référence">
      ${tabMassifs || html`<div class="nv-na">${B === undefined ? 'Chargement des bulletins…' : 'Bulletins d’avalanche Météo-France : données indisponibles pour le moment.'}</div>`}
      <p class="nv-cred">Source : Météo-France, bulletins d’estimation du risque d’avalanche (Licence Ouverte). « Fraîche, 3 j » : neige fraîche des 3 derniers jours relevés à l’altitude du bulletin (en général 1 800 m), fourchette haute.</p></${StBloc}>`;
    // ---------- par région, maximum de chaque hiver ----------
    const nb = x => fr((+x).toFixed(x < 1 ? 2 : 1)), RGs = N ? (N.regions || []).filter(Boolean) : [];
    const rl = RGs.map(g => { const a = ok(g.a) ? html`<b style=${`color:${g.a > .005 ? BLEU : g.a < -.005 ? ROUGE : '#5B6680'}`}>${sg(g.a, Math.abs(g.a) < 1 ? 2 : 1)}</b>` : '—';
      return [g.nom, ok(g.v) ? nb(g.v) : '—', a, ok(g.d) ? sgKm(g.d) : '—', ok(g.pc) ? `${Math.round(g.pc)}${NB}%` : '—', ok(g.pc_hab) ? `${Math.round(g.pc_hab)}${NB}%` : '—']; });
    const mx = c && c.ans ? Object.entries(c.ans).filter(([, v]) => v && v.filter(ok).length >= 100).map(([y, v]) => [+y, Math.max(...v.filter(ok))]).sort((a, b) => a[0] - b[0]) : [];
    const vmx = mx.map(x => x[1]), hautM = vmx.length ? Math.max(...vmx) : 0, basM = vmx.length ? Math.min(...vmx) : 0, moy = vmx.reduce((a, b) => a + b, 0) / (vmx.length || 1), anH = mx.find(x => x[1] === hautM), anB = mx.find(x => x[1] === basM);
    const anims = N ? (N.anim || []).filter(Boolean) : [], na = anims.length;
    return html`<main class="stp"><div class="st-in">${haut}
      ${blocIci}
      ${N && html`<${StBloc} titre="La saison en chiffres" sous=${`Hémisphère Nord, carte du ${dL(N.date)}`}><${StChiffres} items=${chiffres}/></${StBloc}>`}
      ${c && html`<section class="st-bloc st-an">${AVEC_COUL && (mob || ORDI_OK) ? html`<${E.SvAnnee} c=${{ ...c, rec: null }} an=${anN} unite="Surface enneigée" fmt=${(x, ax) => ax ? String(Math.round(x)) : pc(x) + NB + 'M km²'} sous=${sousA} comp=${cmp} setComp=${setComp} couleurs=${coul} noms=${nomsAn} mob=${mob}/>`
        : html`<${AnneeL} c=${c} an=${anN} fmt=${(x, ax) => ax ? String(Math.round(x)) : pc(x) + NB + 'M km²'} sous=${sousA} comp=${cmp} setComp=${setComp} coul=${coul} noms=${nomsAn} mob=${mob}/>`}</section>`}
      ${blocMont}
      ${blocBRA}
      <div class="st-2">${rl.length ? html`<${StBloc} titre="Par région" sous="Hémisphère Nord, aujourd’hui ; pour les Alpes et la France, la part du territoire enneigé (cases de 24 km)"><${StTab} tetes=${['Région', 'M km²', 'vs habitude', 'depuis hier (km²)', 'sous la neige', 'd’habitude']} lignes=${rl}/></${StBloc}>` : null}
        ${mx.length > 4 && html`<${StBloc} titre="Le maximum de chaque hiver" sous=${`Plus grande surface enneigée de l’année, en millions de km² : bleu = plus de neige que la moyenne, rouge = moins. Record ${anH[0]} (${pc(hautM)}), plus faible ${anB[0]} (${pc(basM)})`}><${StBarres} data=${mx} mob=${mob} lo=${Math.floor(basM / 10) * 10 - 10} hi=${Math.ceil(hautM / 5) * 5} pas=${5} fmt=${(x, ax) => ax ? String(x) : pc(x) + NB + 'M km²'} coul=${(a, x) => x === hautM ? HAUT : x === basM ? BAS : pal(-(x - moy) / 6 / .45)}/></${StBloc}>`}</div>
      ${na > 1 && html`<${StBloc} titre="Les 30 derniers jours" sous="Hémisphère Nord, une carte par jour (NOAA IMS) : lancez l’animation ou faites glisser le curseur"><${Anim30} anims=${anims} url=${url} mob=${mob} an=${anN}/></${StBloc}>`}
      <${StComp} q=${comprendre(J)}/></div>${J.sources && html`<footer class="oc-src">${J.sources}</footer>`}</main>`;
  };
  // nuage de points : altitude (verticale) et hauteur de neige (horizontale), une zone à la fois
  function Nuage({ L, mob }) { const [r, W0] = kW(), [hx, lec] = kLect(); const Q = L.filter(s => ok(s.z) && ok(s.hs)); if (Q.length < 3) return null;
    const W = W0 || 320, H = mob ? 300 : 320, Lm = 52, R = 14, T = 10, Bm = 30, zmin = Math.max(0, Math.floor(Math.min(...Q.map(s => s.z)) / 500) * 500), zmax = Math.ceil(Math.max(...Q.map(s => s.z)) / 500) * 500, hmax = Math.max(20, ...Q.map(s => s.hs)) * 1.08;
    const X = v => Lm + v / hmax * (W - Lm - R), Y = z => T + (zmax - z) / Math.max(1, zmax - zmin) * (H - T - Bm), gz = E.ticks(5, zmin, zmax), gh = E.ticks(mob ? 4 : 6, 0, hmax).filter(v => v <= hmax);
    const sel = hx == null ? null : Q.reduce((b, s) => Math.abs(X(s.hs) - hx) < Math.abs(X(b.hs) - hx) ? s : b, Q[0]);
    return html`<div ref=${r} style="width:100%">${W0 > 0 && html`<svg width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Hauteur de neige selon l’altitude, ${Q.length} stations`} ...${lec}>
      ${gz.map(z => html`<line x1=${Lm} x2=${W - R} y1=${Y(z)} y2=${Y(z)} stroke="#EEEAE3"/><text x=${Lm - 6} y=${Y(z) + 4} text-anchor="end" font-size="11" fill=${MU}>${NBm(z)}${NB}m</text>`)}
      ${gh.map(v => html`<text x=${X(v)} y=${H - 10} text-anchor="middle" font-size="11" fill=${MU}>${v}${NB}cm</text>`)}
      ${Q.map(s => html`<circle cx=${X(s.hs)} cy=${Y(s.z)} r=${sel === s ? 6 : 4} fill=${s.hs >= 1 ? '#2563C9' : '#fff'} fill-opacity=${s.hs >= 1 ? .75 : 1} stroke=${s.hs >= 1 ? '#fff' : '#8A93A6'} stroke-width="1.2"/>`)}
      ${sel && html`<${E.Bulle} x=${X(sel.hs)} W=${W} T=${T} H=${H - Bm} titre=${sel.n} lignes=${[['altitude', null, mT(sel.z)], ['neige', '#2563C9', cmT(sel.hs)]]}/>`}
    </svg>`}<p class="nv-src">Un point par station : plus il est haut, plus la station est en altitude ; plus il est à droite, plus il y a de neige. Point blanc : pas de neige. Touchez le graphique pour lire une station.</p></div>`; }
  // titre du jour de la couche Épaisseur : suit l'animation (10 fois par seconde), sans redessiner toute la page
  function JourEp({ H, EA, run, jC }) { const [, m] = useState(0); useEffect(() => H.subUI(() => m(x => x + 1)), [H]); const i = Math.max(0, Math.min(EA.length - 1, Math.round(H.t)));
    return html`<div class="nv-big"><b style="font-size:24px">${i === 0 ? 'Analyse du modèle' : `Prévision pour ${jC(EA[i].t)}`}</b><span>${i === 0 ? `${dL(run.slice(0, 10))} à ${+run.slice(11, 13)}${NB}h UTC` : `+${EA[i].h}${NB}h`}</span></div>`; }
  // liste des stations d'une zone (12 puis « Voir tout »)
  function StListe({ L }) { const [tout, setTout] = useState(false), V = tout ? L : L.slice(0, 12);
    return html`<${Stations} L=${V}/>${L.length > 12 && html`<button type="button" class="nv-lk" style="margin-top:8px" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${L.length})`}</button>`}`; }
  // animation des 30 derniers jours : la carte StCarte d'app.js, animée sans à-coups (anim.fluide : images mêlées en continu, EMB_FLUIDE) ;
  // les images ne sont chargées qu'au premier clic sur la lecture, la carte reste figée sur le dernier jour tant qu'elles ne sont pas toutes prêtes
  function Anim30({ anims, url, mob, an }) { const H = FL.useHorloge(anims.length), [charge, setCharge] = useState(false), [pret, setPret] = useState(false), [, m] = useState(0);
    const i = Math.max(0, Math.min(anims.length - 1, Math.round(H.t)));
    const fluide = FL.gl.ok ? { H, urls: anims.map(url), charge, pret, onPret: setPret, onDemande: () => setCharge(true) } : null;
    return html`<div style="max-width:760px;margin:0 auto"><${StCarte} src=${url(anims[fluide ? anims.length - 1 : i])} ratio=${1} mob=${mob} maxH=${620} titre="Hémisphère Nord : les 30 derniers jours" alt=${`Carte de la neige au sol, ${bqDate(anims[anims.length - 1])} ${an}`}
      anim=${fluide ? { n: anims.length, lab: k => bqDate(anims[k]), fluide } : null} leg=${html`<div class="nj-leg"><span><i style="background:#fff"></i>Neige au sol</span><span><i style="background:#415A7A"></i>Glace de mer</span><span><i style="background:#33415C"></i>Terre sans neige</span><span><i class="nj-bord"></i>Bord habituel</span></div>`}/></div>`; }
};
