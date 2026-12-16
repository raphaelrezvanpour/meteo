// Page Aurores et tempêtes solaires (#aurores), disposition B comme Cyclones : grande carte de l'ovale (NOAA OVATION) qu'on déplace et qu'on zoome,
// titre et réponse en une ligne posés dessus, fiche à droite (tiroir sur mobile), puis des sections : la nuit dans la francophonie, l'indice Kp, l'année, le Soleil, le vent solaire, le cycle
// Données : d/aurores/jour.json (outils/aurores.py : NOAA SWPC, NASA CCMC DONKI, GFZ Potsdam) ; nuages de la nuit : d/ciel/jour.json (page Ciel de nuit, villes de France ; « — » si absent ou dans un autre format)
(window.EMB_PAGES = window.EMB_PAGES || {}).aurores = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, MAJ, paris, useMob, StCarte, StChiffres, StBloc, StTab, StBarres, StComp, stOrd } = E;
  const ok = v => v != null && isFinite(v);
  // ---- kit mobile commun (neige, aurores, ciel, marées) : largeur réelle, lecture au doigt, étiquettes sans chevauchement, fiches
  // largeur réelle et lecture au doigt : ceux d'app.js (EMB.useW, EMB.useLecture, EMB.Bulle) quand ils existent, sinon un petit équivalent local
  const kW = E.useW ? () => { const r = useRef(null); return [r, E.useW(r)]; } : () => { const r = useRef(null), [w, setW] = useState(0); useEffect(() => { if (!r.current) return; const f = () => r.current && setW(r.current.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r.current); return () => o.disconnect(); }, []); return [r, w]; };
  const kTx = (t, fs, g) => String(t).length * fs * (g ? .6 : .56);
  // garde les étiquettes qui ne touchent pas la précédente ; l'ancre « start », « end » ou « middle » ; recadrées dans [0, W]
  const kSans = (L, fs, W, gap = 8) => { let fin = -1e9; return L.map(l => { const w = kTx(l.t, fs), a0 = l.anc === 'start' ? l.x : l.anc === 'end' ? l.x - w : l.x - w / 2, a = Math.max(1, Math.min(W - w - 1, a0)); if (a < fin + gap) return null; fin = a + w; return { ...l, x: a, anc: 'start' }; }).filter(Boolean); };
  // toucher, glisser ou survoler : [x en unités du SVG ou null, props à poser sur le <svg>] ; le doigt peut toujours faire défiler la page verticalement
  const kLect = E.useLecture || (() => { const [x, setX] = useState(null), go = e => { const s = e.currentTarget, b = s.getBoundingClientRect(), vb = s.viewBox && s.viewBox.baseVal; setX((e.clientX - b.left) * (vb && vb.width ? vb.width / b.width : 1)); };
    return [x, { style: 'touch-action:pan-y', onPointerDown: go, onPointerMove: e => { if (e.pointerType === 'mouse' || e.buttons) go(e); }, onPointerLeave: e => { if (e.pointerType === 'mouse') setX(null); }, onPointerCancel: () => setX(null) }]; });
  // la bulle : titre puis lignes [libellé, valeur, couleur]
  const kBulle = (x, W, y, titre, lignes, mob) => E.Bulle ? html`<${E.Bulle} x=${x} W=${W} T=${y} H=${y} titre=${titre} lignes=${lignes.map(l => [l[0], l[2] || null, l[1]])} trait=${false}/>` : kBulleL(x, W, y, titre, lignes, mob);
  const kBulleL = (x, W, y, titre, lignes, mob) => { const f1 = mob ? 13 : 12, f2 = mob ? 15 : 13, lh = mob ? 22 : 19;
    const w = Math.round(Math.max(kTx(titre, f1, 1) + 22, ...lignes.map(l => kTx(l[0], f1) + kTx(l[1], f2, 1) + (l[2] ? 48 : 36)))), h = 28 + lignes.length * lh;
    const bx = x + 12 + w <= W - 2 ? x + 12 : Math.max(2, x - 12 - w);
    return html`<g transform=${`translate(${bx.toFixed(1)} ${y})`} pointer-events="none"><rect width=${w} height=${h} rx="9" fill="#fff" stroke="#DCD6CB" style="filter:drop-shadow(0 2px 6px rgba(19,34,74,.14))"/><text x="11" y="19" font-size=${f1} font-weight="700" fill="#13224A">${titre}</text>
      ${lignes.map((l, k) => html`<g transform=${`translate(11 ${28 + k * lh + lh * .62})`}>${l[2] && html`<rect y="-7" width="10" height="4" rx="2" fill=${l[2]}/>`}<text x=${l[2] ? 16 : 0} font-size=${f1} fill="#5D6578">${l[0]}</text><text x=${w - 22} text-anchor="end" font-size=${f2} font-weight="800" fill="#13224A">${l[1]}</text></g>`)}</g>`; };
  // un tableau devenu fiches (mobile) : nom en gras, puis 2-3 valeurs (libellé gris + valeur) ; 8 lignes puis « Voir tout »
  const Fiches = ({ items, max = 8 }) => { const [tout, setTout] = useState(false), L = tout ? items : items.slice(0, max);
    return html`<div class="p1k-fs">${L.map(it => html`<div class="p1k-f"><div class="p1k-ft"><b>${it.t}</b>${it.d != null && it.d !== '' && html`<span class=${'p1k-fd' + (it.dl ? ' p1k-fdl' : '')} style=${it.c ? `color:${it.c}` : ''}>${it.d}</span>`}</div>${it.v && it.v.filter(Boolean).length > 0 && html`<div class="p1k-fv">${it.v.filter(Boolean).map(([l, x]) => html`<span>${l && html`<i>${l}</i>`}${x}</span>`)}</div>`}</div>`)}
      ${items.length > max && html`<button type="button" class="p1k-voir" onClick=${() => setTout(!tout)}>${tout ? 'Voir moins' : `Voir tout (${items.length})`}</button>`}</div>`; };
  if (!document.getElementById('st-kit-p1')) { const s = document.createElement('style'); s.id = 'st-kit-p1';
    s.textContent = `.p1k-pl{position:relative;contain:inline-size;min-width:0}.p1k-svg{display:block;font-family:Geist,system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
@media(max-width:900px){.st-bloc .p1k-pl,.sv-an .p1k-pl{margin-left:-10px;margin-right:-10px}}
.p1k-fs{display:flex;flex-direction:column}.p1k-f{padding:10px 0;border-top:1px solid #E6E2DA}.p1k-f:first-child{border-top:0;padding-top:2px}
.p1k-ft{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.p1k-ft b{font-size:15px;line-height:1.3;color:#13224A}.p1k-fd{font-size:15px;font-weight:700;color:#13224A;white-space:nowrap;font-variant-numeric:tabular-nums}
.p1k-fdl{font-size:13.5px;font-weight:500;color:#5D6578;white-space:normal;text-align:right}
.p1k-fv{display:flex;flex-wrap:wrap;gap:3px 16px;margin-top:4px;font-size:14px;line-height:1.4;color:#13224A;font-variant-numeric:tabular-nums}.p1k-fv span{white-space:nowrap}.p1k-fv i{font-style:normal;font-size:12.5px;color:#5D6578;margin-right:5px}
.p1k-voir{margin-top:8px;align-self:flex-start;border:1px solid #E6E2DA;background:#fff;border-radius:8px;padding:8px 14px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.p1k-voir:hover{border-color:#13224A}`;
    document.head.appendChild(s); }
  // ---- fin du kit mobile
  const INK = '#13224A', MU = '#5D6578', ORANGE = '#E0700F', BLEU = '#2563C9';
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  // couleur d'un Kp : barres (fond) et chiffres (texte lisible sur blanc) ; « 4− » (3,67) compte déjà comme 4
  const kpFond = k => k < 3.6 ? '#9AA3B5' : k < 4.6 ? '#F6C35A' : k < 5.6 ? '#F08A3C' : k < 6.6 ? '#D9472B' : '#8E1B2E';
  const kpTxt = k => !ok(k) || k < 3.6 ? INK : k < 4.6 ? '#C98A12' : k < 5.6 ? '#D9631C' : k < 6.6 ? '#C4322B' : '#8E1B2E';
  const MU2 = '#5B6680', R = Math.PI / 180;
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const dateCourte = s => `${+s.slice(8, 10) === 1 ? '1er' : +s.slice(8, 10)} ${MOISL[+s.slice(5, 7) - 1]}`;
  const dateLongue = s => `${dateCourte(s)} ${s.slice(0, 4)}`;

  // ---------- heures locales : celles du lieu suivi (ville choisie), sinon Paris ----------
  // décalage (heures) d'un fuseau à un instant ; fuseau du navigateur s'il colle à la longitude du lieu, sinon Europe/Paris en Europe, sinon l'heure solaire
  const TZB = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) { return null; } })();
  const decal = (tz, ms) => { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)), g = t => +p.find(x => x.type === t).value;
    return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')) - Math.floor(ms / 6e4) * 6e4) / 36e5; } catch (e) { return null; } };
  const tzDe = (la, lo) => { const ms = Date.now();
    if (TZB) { const o = decal(TZB, ms); if (o != null && Math.abs(o - lo / 15) <= 2.5) return TZB; }
    if (lo > -11 && lo < 25 && la > 35) return 'Europe/Paris';
    if (lo > -80 && lo < -66 && la > 42) return 'America/Toronto';
    if (lo >= -66 && lo < -59 && la > 42) return 'America/Moncton';
    return null; };
  // fuseau → fonction instant (ms) → { h, mn, d, j (jour de la semaine), m (mois), txt « 23 h 05 » }
  const fuseau = (tz, lo = 2.35) => ms => { const o = tz ? decal(tz, ms) : null, t = new Date(ms + 36e5 * (o != null ? o : Math.round(lo / 15)));
    const h = t.getUTCHours(), mn = t.getUTCMinutes(); return { h, mn, d: t.getUTCDate(), j: JOURS[t.getUTCDay()], m: MOISL[t.getUTCMonth()], txt: `${h}${NB}h${mn ? NB + String(mn).padStart(2, '0') : ''}` }; };
  let HZ = fuseau('Europe/Paris');   // heures affichées dans les graphiques : celles de la ville choisie (posé à chaque rendu)
  const hm = ms => { const q = HZ(ms); return { ...q, j3: q.j.slice(0, 3) + '.' }; };
  const hh = (f, ms) => `${f(ms).h}${NB}h`;   // « 23 h »

  // ---------- latitude magnétique et indice Kp nécessaire pour voir une aurore ----------
  // pôle géomagnétique (dipôle IGRF) en 2026 : 80,9° N, 72,8° O (World Data Center for Geomagnetism, Kyoto)
  const POLE = [80.9, -72.8];
  const latMag = (la, lo) => Math.asin(cl(Math.sin(la * R) * Math.sin(POLE[0] * R) + Math.cos(la * R) * Math.cos(POLE[0] * R) * Math.cos((lo - POLE[1]) * R), -1, 1)) / R;
  // bord de l'ovale (latitude magnétique) vers minuit selon le Kp, de 0 à 9 (table NOAA reprise par SpaceWeatherLive)
  const BORD = [66.5, 64.5, 62.4, 60.4, 58.3, 56.3, 54.2, 52.2, 50.1, 48.1];
  // une aurore se voit bas sur l'horizon quand l'ovale passe à quelques degrés au nord (la NOAA dit 4 à 5° pour une aurore bien visible) : on compte 3°, prudent
  const VUE = 3;
  const bord = k => { k = cl(k, 0, 9); const i = Math.min(8, Math.floor(k)); return BORD[i] + (BORD[i + 1] - BORD[i]) * (k - i); };
  const kpRequis = (la, lo) => { const c = Math.abs(latMag(la, lo)) + VUE; if (c >= BORD[0]) return 0; if (c < BORD[9]) return 9.5; for (let i = 0; i < 9; i++) if (c >= BORD[i + 1]) return i + (BORD[i] - c) / (BORD[i] - BORD[i + 1]); return 9.5; };
  // notation usuelle : 4,33 → 4+, 4,67 → 5− ; au-delà de 9 : « plus de 9 »
  const kpAff = k => { if (!ok(k)) return '—'; if (k > 9.05) return 'plus de 9'; const n = Math.round(k * 3), b = Math.floor(n / 3), r = n - 3 * b; return r === 0 ? `${b}` : r === 1 ? `${b}+` : `${b + 1}−`; };
  // un point (latitude magnétique, longitude magnétique) → latitude, longitude géographiques (rotation du repère du dipôle)
  const versGeo = (fm, lm) => { const x = Math.cos(fm * R) * Math.cos(lm * R), y = Math.cos(fm * R) * Math.sin(lm * R), z = Math.sin(fm * R), t = (90 - POLE[0]) * R, p = POLE[1] * R;
    const x1 = x * Math.cos(t) + z * Math.sin(t), z1 = -x * Math.sin(t) + z * Math.cos(t), x2 = x1 * Math.cos(p) - y * Math.sin(p), y2 = x1 * Math.sin(p) + y * Math.cos(p);
    return [Math.asin(cl(z1, -1, 1)) / R, Math.atan2(y2, x2) / R]; };

  // ---------- la nuit noire en un lieu (soleil à plus de 12° sous l'horizon) ----------
  const soleil = ms => { const t = new Date(ms), y = t.getUTCFullYear(), j = (ms - Date.UTC(y, 0, 1)) / 864e5, g = 2 * Math.PI / 365 * (j - 1 + (t.getUTCHours() - 12) / 24);
    const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    const eqt = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g)), mn = t.getUTCHours() * 60 + t.getUTCMinutes();
    return [dec, -(mn + eqt - 720) / 4 * R]; };
  const hauteur = (la, lo, ms) => { const [d, l0] = soleil(ms); return Math.asin(Math.sin(la * R) * Math.sin(d) + Math.cos(la * R) * Math.cos(d) * Math.cos(lo * R - l0)) / R; };
  // la nuit à suivre : la nuit en cours s'il reste au moins 2 h de nuit noire, sinon la suivante (dans les 30 h) ; null s'il ne fait pas nuit (été polaire)
  const nuitDe = (la, lo, now) => { const pas = 6e5, noir = t => hauteur(la, lo, t) < -12; let t = now;
    if (noir(now)) { let f = now; while (noir(f) && f - now < 18 * 36e5) f += pas; if (f - now >= 2 * 36e5) { let d = now; while (noir(d - pas) && now - d < 18 * 36e5) d -= pas; return { deb: d, fin: f, encours: true }; } t = f; }
    while (!noir(t) && t - now < 30 * 36e5) t += pas; if (!noir(t)) return null; let f = t; while (noir(f) && f - t < 24 * 36e5) f += pas; return { deb: t, fin: f, encours: false }; };

  // ---------- chance de voir une aurore (estimation Embellie, comme le calcul de la page) ----------
  const CHANCE = ['nulle', 'très faible', 'faible', 'possible', 'bonne'];
  const CH_PH = ['pas d’aurore visible', 'très peu probable', 'peu probable', 'aurore possible', 'aurore probable'];
  const CH_C = ['#8A93A6', '#8A93A6', '#C98A12', '#1E8C5A', '#127A4B'], CH_F = ['#EEF0F4', '#EEF0F4', '#FFF0DB', '#E3F5EA', '#CFF0DD'];
  const chanceKp = d => d >= 1 ? 4 : d >= 0 ? 3 : d >= -1 ? 2 : d >= -2.3 ? 1 : 0;
  const ciel = n => !ok(n) ? null : n < 25 ? 'dégagé' : n < 50 ? 'quelques nuages' : n < 75 ? 'nuageux' : n < 90 ? 'très nuageux' : 'couvert';

  // lieux de référence de la francophonie : nom, latitude, longitude, fuseau, jusqu'où (phrase), groupe
  const REF = [['Nunavik (Kuujjuaq)', 58.10, -68.40, 'America/Toronto', 'au Nunavik', 'am'], ['Sept-Îles', 50.21, -66.38, 'America/Toronto', 'jusqu’à la Côte-Nord', 'am'],
    ['Saguenay', 48.43, -71.07, 'America/Toronto', 'jusqu’au Saguenay', 'am'], ['Québec', 46.81, -71.21, 'America/Toronto', 'jusqu’à Québec', 'am'],
    ['Moncton (Acadie)', 46.09, -64.77, 'America/Moncton', 'jusqu’en Acadie', 'am'], ['Montréal', 45.50, -73.57, 'America/Toronto', 'jusqu’à Montréal', 'am'],
    ['Saint-Pierre-et-Miquelon', 46.78, -56.18, 'America/Miquelon', 'jusqu’à Saint-Pierre-et-Miquelon', 'am'],
    ['Bruxelles', 50.85, 4.35, 'Europe/Brussels', 'jusqu’en Belgique', 'eu'], ['Lille', 50.63, 3.06, 'Europe/Paris', 'jusqu’au nord de la France', 'eu'],
    ['Luxembourg', 49.61, 6.13, 'Europe/Luxembourg', 'jusqu’au Luxembourg', 'eu'], ['Paris', 48.86, 2.35, 'Europe/Paris', 'jusqu’à Paris', 'eu'],
    ['Brest', 48.39, -4.49, 'Europe/Paris', 'jusqu’en Bretagne', 'eu'], ['Strasbourg', 48.57, 7.75, 'Europe/Paris', 'jusqu’en Alsace', 'eu'],
    ['Genève', 46.20, 6.15, 'Europe/Zurich', 'jusqu’en Suisse', 'eu'], ['Lyon', 45.76, 4.84, 'Europe/Paris', 'jusqu’à Lyon', 'eu'],
    ['Bordeaux', 44.84, -0.58, 'Europe/Paris', 'jusqu’à Bordeaux', 'eu'], ['Marseille', 43.30, 5.37, 'Europe/Paris', 'jusqu’au sud de la France', 'eu'],
    ['Kerguelen', -49.35, 70.22, 'Indian/Kerguelen', 'aux Kerguelen', 'sud']].map(([nom, la, lo, tz, ou, g]) => ({ nom, la, lo, tz, ou, g }));
  const dist = (a, b, c, d) => 6371 * Math.acos(cl(Math.sin(a * R) * Math.sin(c * R) + Math.cos(a * R) * Math.cos(c * R) * Math.cos((b - d) * R), -1, 1));

  // ---------- styles : ceux du haut de la page Cyclones (disposition B), préfixe au3 ----------
  const CSS = `.au-leg{display:flex;flex-direction:column;gap:5px}.au-leg span{display:flex;align-items:center;gap:7px}.au-leg i{display:inline-block;height:8px;border-radius:2px}
.st-legm .au-leg{flex-direction:row;flex-wrap:wrap;gap:6px 14px}
.au-2{display:grid;grid-template-columns:1fr 1fr;gap:28px}.au-2 b.au-t{display:block;font-size:13px;color:${INK}}.au-2 .au-s{display:block;font-size:12px;color:${MU};margin-bottom:4px}
.au-ph{margin:0 0 10px;font-size:14px;line-height:1.5;color:${INK}}.au-na{margin:0;font-size:14px;line-height:1.5;color:#8A4B00;background:#FFF6E8;border-radius:10px;padding:10px 12px}
.st-2>.au-l2{flex:2.2}.st-2>.au-l1{flex:1.3}
.au-svg{display:block;width:100%;height:auto;font-family:Geist,system-ui,sans-serif}
.au-li{margin:0;padding:0;list-style:none}.au-li li{display:flex;justify-content:space-between;align-items:baseline;gap:14px;border-top:1px solid #E6E2DA;padding:9px 0;font-size:14px;line-height:1.4;color:${INK}}.au-li li:first-child{border-top:0;padding-top:2px}.au-li li>span:first-child{min-width:0;flex:1 1 auto}.au-li li>span:last-child{flex:none;color:${MU2};text-align:right;white-space:nowrap;font-size:13px}
.au-li b{font-weight:600}.au-tg{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;margin-right:6px;vertical-align:1px}
.au-ch{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap}.au-ch i{display:block;width:8px;height:8px;border-radius:50%;background:currentColor}
.au-moi{background:#FFF8EC}
@media(max-width:900px){.au-2{grid-template-columns:1fr;gap:16px}}
.au3{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0A1428;color:#fff}.au3-map{position:relative;overflow:hidden;background:#0A1428}
.au3-gr{position:absolute;left:0;right:0;top:0;height:190px;background:linear-gradient(180deg,rgba(8,16,33,.94) 0%,rgba(8,16,33,.78) 45%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.au3-top{position:absolute;z-index:2;display:flex;flex-direction:column;align-items:flex-start;pointer-events:none}.au3-top>*{pointer-events:auto}
.au3-ti h1{margin:0;color:#fff;font-size:34px;line-height:1.05;letter-spacing:-.02em}.au3-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.au3-un{margin:0;max-width:100%;font-size:18px;font-weight:700;line-height:1.3;color:#fff;letter-spacing:-.01em}.au3-un i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;vertical-align:1px}
.au3-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:4px 11px;font-size:12.5px;font-weight:600;background:rgba(10,20,40,.72);border:1px solid rgba(255,255,255,.22);color:#FFD9A8}
.au3-sw{display:flex;gap:8px;flex-wrap:nowrap}.au3-sw button{flex:none;display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 13.5px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.au3-sw button em{font-style:normal;font-weight:500;color:#C8D2E2;font-size:12px}.au3-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.au3-sw button[aria-pressed=true] em{color:#5B6680}
.au3-ws{position:absolute;inset:0;overflow:hidden}.au3-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}.au3-ws svg{position:absolute;left:0;top:0;display:block;overflow:visible;pointer-events:none}
.au3-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;max-height:calc(100% - 76px);width:380px;z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.35)}
.au3-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 22px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px}.au3-sb b{color:#fff;font-weight:600}.au3-sb .au-leg{flex-direction:row;flex-wrap:wrap;gap:4px 16px;margin-left:auto}
.au3-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.au3-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.au3-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.4}.au3-lgm .au-leg{gap:4px}
.au3-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.au3-bas::-webkit-scrollbar{display:none}.au3-bas .au3-sw button{box-shadow:0 2px 8px rgba(0,0,0,.25)}
.au3-m .au3-top{left:14px;right:14px;top:10px;gap:3px}.au3-m .au3-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.au3-m .au3-ti h1{font-size:22px;line-height:1.15;white-space:nowrap}.au3-m .au3-ti p{margin:0;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}@media (max-width:389px){.au3-m .au3-ti h1{font-size:20px}}.au3-m .au3-gr{height:120px}
.au3-m .au3-un{font-size:13px;font-weight:400;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.au3-m .au3-un i{width:8px;height:8px;margin-right:7px}.au3-m .au3-un.au3-unl{white-space:normal}
.au3-d .au3-top{left:max(24px,calc((100vw - 1240px)/2));top:20px;right:450px;gap:10px}
.au3-mk{position:absolute;transform:translate(-50%,-50%);pointer-events:none}
/* fiche */
.au3-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.au3-lab{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.au3-nm h2{margin:0;font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.au3-nm span{display:block;font-size:13.5px;color:#5B6680;margin-top:4px;line-height:1.4}
.au3-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.au3-dl div{min-width:0}.au3-dl dt{font-size:12px;color:#5B6680}.au3-dl dd{margin:1px 0 0;font-size:15px;font-weight:600;color:#13224A;line-height:1.3}.au3-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}.au3-dl .au3-big dd{font-size:24px;letter-spacing:-.01em;line-height:1.15}
.au3-sep{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:10px}
.au3-jg{position:relative;height:34px;margin:2px 0 0}.au3-jg .au3-jb{position:absolute;left:0;right:0;top:12px;height:8px;border-radius:4px;background:linear-gradient(90deg,#9AA3B5 0%,#9AA3B5 33%,#F6C35A 45%,#F08A3C 58%,#D9472B 70%,#8E1B2E 100%)}
.au3-jg .au3-jm{position:absolute;top:4px;width:3px;height:24px;margin-left:-1.5px;border-radius:2px}.au3-jg em{position:absolute;top:-14px;font-style:normal;font-size:11px;font-weight:700;white-space:nowrap;transform:translateX(-50%)}.au3-jg .au3-js{position:absolute;bottom:-14px;font-size:10.5px;color:#8A93A6;transform:translateX(-50%)}
.au3-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.au3-nv{margin:0;font-size:13.5px;line-height:1.45;color:#13224A}
.au3-al{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px}.au3-al li{font-size:13px;line-height:1.4;color:#13224A}.au3-al li span{display:block;font-size:11.5px;color:#5B6680}
@media (max-width:899px){.au3-fi{padding:14px 14px 16px}.au3-nm h2{font-size:24px}}
/* carte qu'on déplace et qu'on zoome (Geste, repris de Cyclones) */
.au3-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;cursor:grab}.au3-ge:active{cursor:grabbing}.au3-ge img{-webkit-user-drag:none}
.au3-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.au3-ob,.au3-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.au3-ob{width:36px;padding:0}.au3-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.au3-ob:hover,.au3-ens:hover{background:rgba(25,40,70,.92)}
.au3-ens.au3-rp{padding:0 12px 0 10px}.au3-ens.au3-rp[aria-checked=true]{background:#fff;color:#13224A;border-color:#fff}.au3-ens.au3-rp[aria-checked=true]:hover{background:#EEF2F8}
.au3-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.au3-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}`;
  const css = () => { if (!document.getElementById('st-aurores3')) { const s = document.createElement('style'); s.id = 'st-aurores3'; s.textContent = CSS; document.head.appendChild(s); } };

  // ---------- déplacement et zoom de la carte du haut : le composant Geste de la page Cyclones, tel quel ----------
  // téléphone : en vue d'ensemble, un doigt déplace la carte à l'horizontale et la page défile à la verticale (touch-action: pan-y), deux doigts zooment ;
  //   une fois zoomé, un doigt déplace la carte dans tous les sens (touch-action: none) ; « Vue d'ensemble » revient au départ
  // ordinateur : glisser à la souris, Ctrl + molette ou pincement du pavé tactile pour zoomer (la molette seule fait défiler la page), boutons − et +
  // double toucher ou double clic : zoom ×2 à cet endroit
  const PINCE = 'emb-au-pince';   // déjà zoomé une fois : l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, borne, mob, rendu, outils, extra }) {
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
    const b0 = borne(v0), libre = Math.abs(v.s - b0.s) > .01 || Math.abs(v.x - b0.x) > 1 || Math.abs(v.y - b0.y) > 1, zoome = Math.abs(v.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="au3-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="au3-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up}>${rendu(v)}</div>
      <div class="au3-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="au3-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>`
          : mob && !deja && html`<span class="au3-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="au3-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  const Leg = ({ ligne }) => html`<div class="au-leg"><span><i style="width:56px;background:linear-gradient(90deg,#0E5A45,#2FE08E,#B8F25A,#FFD23F)"></i>Chance d’aurore au-dessus de la tête (NOAA) : faible → forte</span><span><i style="width:20px;background:#3E5280"></i>Côté jour</span>${ligne && html`<span><svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke="#FFD23F" stroke-width="2" stroke-dasharray="4 3"/></svg>Limite où l’aurore peut se voir à l’horizon cette nuit (estimation)</span>`}</div>`;
  // graduation Y : sur mobile, posée au-dessus de la ligne, à gauche, dans le graphique
  const gradY = (mob, pl, y, t, x0) => mob ? html`<text x=${pl + 2} y=${y - 4} font-size="12" fill=${MU} paint-order="stroke" stroke="#fff" stroke-width="3">${t}</text>` : html`<text x=${x0 - 6} y=${y + 4} text-anchor="end" font-size="10.5" fill=${MU}>${t}</text>`;
  // l'indice Kp toutes les 3 heures : observé puis prévu ; seuil = Kp nécessaire pour la ville choisie (trait pointillé)
  function GrapheKp({ L: L0, mob, seuil }) {
    const [r, W0] = kW(), [hx, lec] = kLect();
    let L = L0; if (mob) { const k = L0.findIndex((x, i) => i > 0 && HZ(Date.parse(x.t)).d !== HZ(Date.parse(L0[i - 1].t)).d); if (k > 0 && k < 8) L = L0.slice(k); }
    const W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .8)) : 230, pl = mob ? 20 : 26, pr = mob ? 4 : 8, pt = mob ? 22 : 14, pb = mob ? 44 : 40, n = L.length; if (!n) return null;
    const bw = (W - pl - pr) / n, Y = v => pt + (H - pt - pb) * (9 - v) / 9, fs = mob ? 12.5 : 11;
    let dObs = -1; L.forEach((x, i) => { if (x.type === 'observé') dObs = i; });
    const jours = []; L.forEach((x, i) => { const p = HZ(Date.parse(x.t)); if (i === 0 || HZ(Date.parse(L[i - 1].t)).d !== p.d) jours.push([i, `${p.j.slice(0, 3)}. ${p.d}`, String(p.d)]); });
    const eJ = kSans(jours.map(([i, t, d], k) => { const fin = k + 1 < jours.length ? jours[k + 1][0] : n, seg = (fin - i) * bw, tt = mob && kTx(t, fs) + 10 > seg ? d : t;
      return (kTx(tt, fs) + 6 > seg && k === 0 && jours.length > 1) || pl + i * bw + 4 + kTx(tt, fs) > W - 2 ? null : { x: pl + i * bw + 4, t: tt, anc: 'start' }; }).filter(Boolean), fs, W, 6);
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.floor((x - pl) / bw))))(hx);
    const xn = pl + (dObs + 1) * bw, sel = hv != null && L[hv] ? L[hv] : null, xs = hv != null ? pl + (hv + .5) * bw : 0, q = sel && hm(Date.parse(sel.t));
    const sv = seuil && ok(seuil.v) && seuil.v <= 9 ? seuil.v : null, sTxt = sv != null ? `il faut ${kpAff(sv)} ${seuil.lab}` : null;
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Indice Kp toutes les 3 heures, observé puis prévu" ...${lec}>
      ${[0, 3, 5, 7, 9].map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke=${v === 5 ? '#E7A88E' : '#EEEAE3'} stroke-dasharray=${v === 5 ? '4 3' : null}/>`)}
      ${jours.map(([i]) => i > 0 && html`<line x1=${pl + i * bw} x2=${pl + i * bw} y1=${pt} y2=${Y(0) + 4} stroke="#E3DED5"/>`)}
      ${eJ.map(l => html`<text x=${l.x} y=${H - (mob ? 24 : 22)} font-size=${fs} fill=${INK} font-weight="600">${l.t}</text>`)}
      ${L.map((x, i) => html`<rect x=${pl + i * bw + Math.min(mob ? 1.2 : 1, bw * .12)} y=${Y(x.kp)} width=${Math.max(1, bw - 2 * Math.min(mob ? 1.2 : 1, bw * .12))} height=${Math.max(1, Y(0) - Y(x.kp))} rx="1.5" fill=${kpFond(x.kp)} opacity=${x.type === 'observé' ? 1 : .55} stroke=${hv === i ? INK : 'none'}/>`)}
      ${[0, 3, 5, 7, 9].map(v => html`<text x=${pl - 6} y=${Y(v) + 4} text-anchor="end" font-size=${mob ? 12 : 10.5} fill=${MU}>${v}</text>`)}
      ${!(sv != null && Math.abs(sv - 5) < .8) && html`<text x=${W - pr} y=${Y(5) - 5} text-anchor="end" font-size=${mob ? 12 : 10.5} fill="#C4561F" paint-order="stroke" stroke="#fff" stroke-width="3">tempête à partir de 5</text>`}
      ${sv != null && html`<line x1=${pl} x2=${W - pr} y1=${Y(sv)} y2=${Y(sv)} stroke="#1E8C5A" stroke-width="1.6" stroke-dasharray="6 4"/><text x=${W - pr} y=${Y(sv) - 5} text-anchor="end" font-size=${mob ? 12 : 11} font-weight="700" fill="#1E8C5A" paint-order="stroke" stroke="#fff" stroke-width="3">${sTxt}</text>`}
      ${dObs >= 0 && html`<line x1=${xn} x2=${xn} y1=${pt - 6} y2=${Y(0)} stroke=${INK} stroke-width="1.5"/><text x=${xn - 5} y=${H - 6} text-anchor="end" font-size=${mob ? 12 : 11} fill=${MU}>observé</text><text x=${xn + 5} y=${H - 6} font-size=${mob ? 12 : 11} fill=${MU}>prévu</text>`}
      ${sel && html`<line x1=${xs} x2=${xs} y1=${pt - 4} y2=${Y(0)} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(xs, W, pt, `${q.j3} ${q.d} · ${q.txt}`, [[sel.type === 'observé' ? 'Kp observé' : 'Kp prévu', sel.kp_txt, kpFond(sel.kp)]], mob)}`}
    </svg></div>`;
  }
  function Ligne({ S, cle, lo, hi, pas, coul, zero, fmt, nom, u, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(240, W0 || 0), H = mob ? Math.max(220, Math.round(W * .62)) : 160, pl = mob ? 4 : 36, pr = mob ? 4 : 8, pt = mob ? 16 : 10, pb = mob ? 24 : 22, n = S.length; if (n < 2) return null;
    const vs = S.map(x => x[cle]).filter(ok); lo = Math.min(lo, Math.floor(Math.min(...vs) / pas) * pas); hi = Math.max(hi, Math.ceil(Math.max(...vs) / pas) * pas);
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), gr = []; for (let v = lo; v <= hi + 1e-9; v += pas) gr.push(v);
    let d = '', up = true; S.forEach((x, i) => { if (!ok(x[cle])) { up = true; return; } d += (up ? 'M' : 'L') + `${X(i).toFixed(1)} ${Y(x[cle]).toFixed(1)}`; up = false; });
    const et = S.map((x, i) => [i, hm(Date.parse(x.t))]).filter(([i, h], k, a) => k === 0 || h.h !== a[k - 1][1].h).filter(([, h]) => h.h % 4 === 3), fs = mob ? 12 : 10.5;
    const eX = mob ? kSans(et.map(([i, h]) => ({ x: X(i), t: `${h.h}${NB}h`, anc: 'middle' })), fs, W, 10) : et.map(([i, h]) => ({ x: X(i), t: `${h.h}${NB}h`, anc: 'middle' }));
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.round((x - pl) / (W - pl - pr) * (n - 1)))))(hx);
    const sel = hv != null && S[hv] && ok(S[hv][cle]) ? S[hv] : null, q = sel && hm(Date.parse(sel.t));
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Dernières 24 heures" ...${lec}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>`)}
      ${zero && lo < 0 && hi > 0 && html`<line x1=${pl} x2=${W - pr} y1=${Y(0)} y2=${Y(0)} stroke=${INK} stroke-opacity=".45"/>`}
      <path d=${d} fill="none" stroke=${coul} stroke-width=${mob ? 2.4 : 1.8} stroke-linejoin="round"/>
      ${gr.map(v => gradY(mob, pl, Y(v), fmt(v), pl))}
      ${eX.map(l => html`<text x=${l.x} y=${H - 6} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${sel && html`<line x1=${X(hv)} x2=${X(hv)} y1=${pt} y2=${H - pb} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/><circle cx=${X(hv)} cy=${Y(sel[cle])} r="4.5" fill=${coul} stroke="#fff" stroke-width="2" pointer-events="none"/>${kBulle(X(hv), W, pt, `${q.txt} · ${q.j3} ${q.d}`, [[nom, `${fmt(Math.round(sel[cle] * 10) / 10)}${NB}${u}`, coul]], mob)}`}
    </svg></div>`;
  }
  // nombre de taches solaires chaque mois, moyenne lissée et prévision
  function Cycle({ C, mob }) {
    const [r, W0] = kW(), [hx, lec] = kLect(), W = Math.max(280, W0 || 0), H = mob ? Math.max(240, Math.round(W * .8)) : 230, pl = mob ? 4 : 36, pr = mob ? 4 : 10, pt = mob ? 16 : 10, pb = mob ? 24 : 22;
    const P = (C.prevu || []).filter(p => p && ok(p.ssn)), m = [...C.mois, ...P.map(p => p.mois)], n0 = C.mois.length, n = m.length;
    const hi = Math.ceil(Math.max(...C.taches.filter(ok), ...P.map(p => p.haut).filter(ok)) / 50) * 50 + 10;
    const X = i => pl + (W - pl - pr) * i / (n - 1), Y = v => pt + (H - pt - pb) * (hi - v) / hi;
    const path = (v, d0 = 0) => { let s = '', up = true; v.forEach((u, i) => { if (!ok(u)) { up = true; return; } s += (up ? 'M' : 'L') + `${X(i + d0).toFixed(1)} ${Y(u).toFixed(1)}`; up = false; }); return s; };
    const band = P.length > 1 && P.every(p => ok(p.haut) && ok(p.bas)) ? 'M' + P.map((p, i) => `${X(n0 + i).toFixed(1)} ${Y(p.haut).toFixed(1)}`).join(' L') + ' L' + P.map((p, i) => [i, p]).reverse().map(([i, p]) => `${X(n0 + i).toFixed(1)} ${Y(p.bas).toFixed(1)}`).join(' L') + 'Z' : null;
    const pk = C.pic_cycle, ip = pk ? C.mois.indexOf(pk.mois) : -1, gr = []; for (let v = 0; v <= hi; v += mob && hi > 260 ? 100 : 50) gr.push(v);
    const fs = mob ? 12 : 10.5, eX = m.map((mm, i) => mm.endsWith('-01') && +mm.slice(0, 4) % (mob ? 5 : 5) === 0 ? { x: X(i), t: mm.slice(0, 4), anc: 'middle' } : null).filter(Boolean);
    const pkT = ip >= 0 && ok(pk.taches) ? `pic du cycle ${C.cycle || ''} : ${MOISL[+pk.mois.slice(5, 7) - 1]} ${pk.mois.slice(0, 4)}` : null, pkG = pkT && X(ip) > W - (mob ? kTx(pkT, 12, 1) + 20 : 220);
    const hv = hx == null ? null : (x => Math.max(0, Math.min(n - 1, Math.round((x - pl) / (W - pl - pr) * (n - 1)))))(hx);
    const s = hv, mo = s != null ? m[s] : null, pv = s != null && s >= n0 ? P[s - n0] : null;
    const lig = s == null ? [] : [ok(C.taches[s]) && ['Taches', String(Math.round(C.taches[s])), '#F0B37E'], C.lisse && ok(C.lisse[s]) && ['Moyenne lissée', String(Math.round(C.lisse[s])), ORANGE], pv && ['Prévision NOAA', String(Math.round(pv.ssn)), ORANGE]].filter(Boolean);
    return html`<div class="p1k-pl" ref=${r}><svg class="au-svg p1k-svg" viewBox=${`0 0 ${W} ${H}`} width=${W} height=${H} role="img" aria-label="Nombre de taches solaires chaque mois" ...${lec}>
      ${gr.map(v => html`<line x1=${pl} x2=${W - pr} y1=${Y(v)} y2=${Y(v)} stroke="#EEEAE3"/>`)}
      <path d=${path(C.taches)} fill="none" stroke="#F0B37E" stroke-width="1"/>
      <path d=${path(C.lisse || [])} fill="none" stroke=${ORANGE} stroke-width="2.6"/>
      ${band && html`<path d=${band} fill=${ORANGE} opacity=".15"/>`}${P.length > 1 && html`<path d=${path(P.map(p => p.ssn), n0)} fill="none" stroke=${ORANGE} stroke-width="2" stroke-dasharray="5 4"/>`}
      ${gr.map(v => !(mob && v === 0) && gradY(mob, pl, Y(v), v, pl))}
      ${pkT && html`<circle cx=${X(ip)} cy=${Y(pk.taches)} r="4.5" fill=${ORANGE} stroke="#fff" stroke-width="2"/><text x=${X(ip) + (pkG ? -8 : 8)} y=${Y(pk.taches) - 6} text-anchor=${pkG ? 'end' : 'start'} font-size=${mob ? 12 : 11.5} font-weight="700" fill=${INK} paint-order="stroke" stroke="#fff" stroke-width="3">${pkT}</text>`}
      ${(mob ? kSans(eX, fs, W, 10) : eX).map(l => html`<text x=${l.x} y=${H - 6} text-anchor=${l.anc} font-size=${fs} fill=${MU}>${l.t}</text>`)}
      ${mo && lig.length > 0 && html`<line x1=${X(s)} x2=${X(s)} y1=${pt} y2=${H - pb} stroke=${INK} stroke-opacity=".5" stroke-dasharray="2 3" pointer-events="none"/>${kBulle(X(s), W, pt, `${MOISL[+mo.slice(5, 7) - 1]} ${mo.slice(0, 4)}`, lig, mob)}`}
    </svg></div>`;
  }

  // ---------- la carte du haut : disque polaire (pôle au centre, jusqu'à 40° de latitude), ville, limite de visibilité, noms ----------
  const LAT_MIN = 40;
  const fracPole = (sud, la, lo) => { const r = (90 - Math.abs(la)) / (90 - LAT_MIN), a = lo * R; return [(r * Math.sin(a) + 1) / 2, ((sud ? -1 : 1) * r * Math.cos(a) + 1) / 2]; };

  // l'ovale ces dernières heures : une image par heure ; lecture fluide avec l'horloge et le fondu WebGL partagés (site/fluide.js, comme Banquise) :
  // les deux heures voisines mêlées à chaque image de l'écran ; tant que tout n'est pas chargé, l'image de l'heure reste affichée et l'animation attend
  function AnimS({ ims, url, mob, sud, id }) { const [i, setI] = useState(-1), na = ims.length, ia = i < 0 || i >= na ? na - 1 : i, im = ims[ia];   // sans site/fluide.js : l'ancienne lecture
    return html`<${StCarte} key=${'anim' + id} src=${url(im.f)} ratio=${1} mob=${mob} maxH=${520} titre=${`L’ovale des aurores, pôle ${sud ? 'Sud' : 'Nord'}, ces dernières heures`} alt=${`Ovale des aurores, pôle ${sud ? 'Sud' : 'Nord'}, ${hm(im.t).txt}`}
      noms=${[]} points=${[]} leg=${html`<${Leg}/>`} anim=${{ n: na, i: ia, setI, lab: k => { const q = hm(ims[k].t); return `${q.txt} · ${q.j3} ${q.d}`; }, auto: 0 }}/>`; }
  const labH = ims => k => { const q = hm(ims[Math.max(0, Math.min(ims.length - 1, k))].t); return `${q.txt} · ${q.j3} ${q.d}`; };
  // barre de lecture (même aspect que SvLecture et la Lecture de site/fluide.js), en heures
  function LectH({ H, lab, pret }) { const [veut, setVeut] = useState(false), [, m] = useState(0);
    useEffect(() => H.subUI(() => m(x => x + 1)), [H]);
    useEffect(() => { if (pret && veut) { setVeut(false); H.joue(); } }, [pret, veut]);
    if (H.n < 2) return null; const n = H.n, k = Math.round(H.t), on = H.on, att = !pret && veut;
    const go = () => { if (!pret) { setVeut(!veut); return; } on ? H.stop() : H.joue(); };
    const lb = att ? 'Préparation de l’animation' : on ? 'Mettre en pause' : `Lancer l’animation des ${n} dernières heures`;
    return html`<div class="sv-lec"><button type="button" class="sv-play" aria-label=${lb} title=${lb} onClick=${go}>${att ? html`<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" class="fl-tourne"><circle cx="12" cy="12" r="9" fill="none" stroke="#13224A" stroke-width="3" stroke-dasharray="40 20" stroke-linecap="round"/></svg>`
      : on ? html`<svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1h3v10H1zM7 1h3v10H7z" fill="#13224A"/></svg>` : html`<svg width="10" height="12" viewBox="0 0 11 12" aria-hidden="true"><path d="M1 1l9 5-9 5z" fill="#13224A"/></svg>`}</button>
      <span class="sv-l0">${lab(0)}</span><input type="range" min="0" max=${n - 1} step="any" value=${H.t} disabled=${!pret} aria-label="Heure affichée" aria-valuetext=${lab(k)}
        onInput=${e => { H.stop(); H.pose(+e.target.value); }} onChange=${e => H.pose(Math.round(+e.target.value))} style=${`--p:${H.t / (n - 1) * 100}%`}/><b>${att ? 'chargement…' : lab(k)}</b>
      <span class="sv-vit">${[[.5, '½×'], [1, '1×'], [2, '2×']].map(([v, t]) => html`<button type="button" aria-pressed=${H.v === v} onClick=${() => H.vitesse(v)}>${t}</button>`)}</span></div>`; }
  // la carte de l'animation (mêmes classes et mêmes tailles que StCarte d'app.js) : image de l'heure, fondu WebGL par-dessus, plein écran avec la même horloge
  function AnimF({ ims, url, mob, sud, H, plein }) { const F = window.EMB_FLUIDE, r = useRef(null), Wc = E.useW(r), [pret, setPret] = useState(false), [pl, setPl] = useState(false), [, m] = useState(0);
    useEffect(() => H.subUI(() => m(x => x + 1)), [H]); useEffect(() => H.sub(() => { if (!H.on) m(x => x + 1); }), [H]);
    const w = Math.max(0, Math.round(plein ? Math.min(Wc || 0, innerHeight - 200) : mob ? Wc || 0 : Math.min(Wc || 0, 520))), im = ims[Math.max(0, Math.min(ims.length - 1, Math.round(H.t)))];
    const urls = ims.map(x => url(x.f)), titre = `L’ovale des aurores, pôle ${sud ? 'Sud' : 'Nord'}, ces dernières heures`;
    return html`<div class=${'st-cw' + (plein ? ' st-cwp' : '')}><div class="st-cv" ref=${r} style=${w ? `height:${w}px` : ''}>
      ${w > 0 && html`<div class="st-ci" style=${`width:${w}px;height:${w}px`}><img src=${url(im.f)} alt=${`Ovale des aurores, pôle ${sud ? 'Sud' : 'Nord'}, ${hm(im.t).txt}`} style="display:block;width:100%;height:100%"/>
        <${F.Fondu} urls=${urls} H=${H} w=${w} h=${w} place=${() => [[0, 0, w, w]]} onPret=${setPret}/></div>`}
      ${!plein && html`<button type="button" class="st-fs" onClick=${() => setPl(true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Plein écran</button>`}
      ${!mob && html`<div class="st-leg"><${Leg}/></div>`}</div>${mob && html`<div class="st-legm"><${Leg}/></div>`}
      <div class=${pl ? 'st-lecpl' : ''}><${LectH} H=${H} lab=${labH(ims)} pret=${pret}/></div>
      ${pl && html`<${E.SvPlein} titre=${titre} cls="sv-plan" close=${() => setPl(false)}><${AnimF} ims=${ims} url=${url} mob=${mob} sud=${sud} H=${H} plein=${true}/></${E.SvPlein}>`}</div>`; }
  function AnimH(p) { const H = window.EMB_FLUIDE.useHorloge(p.ims.length); return html`<${AnimF} ...${p} H=${H}/>`; }
  const AnimO = p => window.EMB_FLUIDE && window.EMB_FLUIDE.Fondu && window.EMB_FLUIDE.gl.ok ? html`<${AnimH} key=${'anim' + p.id} ...${p}/>` : html`<${AnimS} ...${p}/>`;

  // repères de décor (noms des régions, villes de repère Québec et Paris, nom de la limite) : masqués par défaut, activables, choix mémorisé ;
  // l'ovale, la limite de visibilité de la nuit (pointillé jaune) et la ville choisie restent toujours
  const REP = 'emb-au-reperes2', repLu = () => { try { return localStorage.getItem(REP) === '1'; } catch (e) { return false; } };

  return function Aurores() {
    const mob = useMob(), [J, setJ] = useState(null), [err, setErr] = useState(false), [CI, setCI] = useState(null), [hemi, setHemi] = useState(null), [, tic] = useState(0), [rep, setRep0] = useState(repLu);
    const setRep = v => { setRep0(v); try { localStorage.setItem(REP, v ? '1' : '0'); } catch (e) { /* navigation privée */ } };
    useEffect(() => { css(); const t0 = document.title; document.title = 'Aurores et tempêtes solaires · Embellie'; document.body.classList.add('ocean');
      E.charge('aurores').then(setJ).catch(e => { console.warn(e); setErr(true); }); E.charge('ciel').then(setCI).catch(() => setCI(false));
      const f = () => tic(x => x + 1); addEventListener('resize', f);
      return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    if (err) return html`<main class="stp"><p class="oc-err">Les données des aurores ne se chargent pas. Reviens dans un moment.</p></main>`;
    if (!J) return html`<main class="stp"><p class="oc-err">Chargement des aurores…</p></main>`;
    const now = Date.now(), ES = J.etat_sources || {}, enPanne = k => ES[k] != null && ES[k] !== 'ok';
    const K = J.kp || {}, V = J.vent || {}, EC = J.echelles || {}, HI = J.historique || {}, CY = J.cycle || {}, ER = J.eruptions, CM = J.cme, CA = J.cartes || {};
    const vq = J.maj ? '?v=' + J.maj.replace(/\D/g, '') : '', url = f => E.img('aurores', f) + vq;
    const retard = J.maj && now - Date.parse(J.maj) > 3 * 36e5, majTxt = J.maj_txt || '';

    // ---------- la ville choisie et son heure locale ----------
    const v0 = E.ville ? E.ville() : null, VI = v0 && ok(v0.la) && ok(v0.lo) ? { ...v0, tz: tzDe(v0.la, v0.lo) } : null;
    HZ = fuseau(VI ? VI.tz : 'Europe/Paris', VI ? VI.lo : 2.35);
    const tzTxt = !VI || VI.tz === 'Europe/Paris' ? '' : VI.tz ? ` (heure de ${VI.nom})` : ' (heure solaire locale)';

    // ---------- l'indice Kp par tranche de 3 h : observé, puis estimé et prévu (sans doublon) ----------
    const vus = {}; [...(K.obs || []), ...(K.prev || [])].filter(x => x && x.t && ok(x.kp)).forEach(x => { if (!vus[x.t]) vus[x.t] = x; });
    const LK = Object.values(vus).sort((a, b) => a.t < b.t ? -1 : 1), kpOk = LK.length > 0 && !enPanne('kp');
    const kpEntre = (a, b) => { const s = LK.filter(x => { const t = Date.parse(x.t); return t < b && t + 3 * 36e5 > a; }); return s.length ? { max: Math.max(...s.map(x => x.kp)), s } : null; };
    const k24 = kpEntre(now - 36e5, now + 24 * 36e5);

    // ---------- évaluation d'un lieu pour la nuit à venir ----------
    // nuages de la nuit : fichier de la page Ciel de nuit (d/ciel/jour.json, villes[] : nom, la, lo, nuages en %, verdict) ; tout format inattendu → « — », sans erreur
    const CIv = (() => { try { if (!CI || typeof CI !== 'object' || (CI.nuages && CI.nuages.disponible === false) || !Array.isArray(CI.villes)) return null;
      if (CI.date && J.date && CI.date !== J.date) return null;   // pas la même nuit
      if (CI.maj && now - Date.parse(CI.maj) > 30 * 36e5) return null;   // trop ancien
      const V = CI.villes.filter(v => v && ok(+v.la) && ok(+v.lo) && ok(+v.nuages) && +v.nuages >= 0 && +v.nuages <= 100); return V.length ? V : null; } catch (e) { return null; } })();
    const srcN = (() => { try { const t = String((CI && CI.nuages && CI.nuages.source) || (CI && CI.sources) || ''); return /open-meteo/i.test(t) ? 'Open-Meteo' : /m[ée]t[ée]o-france/i.test(t) ? 'Météo-France' : ''; } catch (e) { return ''; } })();
    const nuagesDe = (la, lo) => { if (!CIv) return null; let b = null;
      CIv.forEach(v => { const d = dist(la, lo, +v.la, +v.lo); if (d < 30 && (!b || d < b.d)) { const n = Math.round(+v.nuages); b = { d, n, txt: typeof v.verdict === 'string' && v.verdict ? v.verdict : ciel(n), nom: typeof v.nom === 'string' ? v.nom : '' }; } }); return b; };
    // Kp nécessaire arrondi au tiers (notation de la NOAA : 4−, 4, 4+) : on compare ce qu'on affiche
    const evalue = (p, avecNuages) => { const r0 = kpRequis(p.la, p.lo), req = r0 > 9 ? 9.5 : Math.round(r0 * 3) / 3, mag = latMag(p.la, p.lo), w = nuitDe(p.la, p.lo, now), f = fuseau(p.tz, p.lo);
      const kn = w && kpOk ? kpEntre(w.deb, w.fin) : null, kmax = kn ? kn.max : null;
      const ch0 = !w ? 0 : kmax == null ? null : req > 9 && kmax < 9 ? 0 : chanceKp(kmax - req);
      const nu = avecNuages ? nuagesDe(p.la, p.lo) : null;
      let ch = ch0; if (ch != null && nu && ch > 0) ch = Math.max(ch0 <= 1 ? 0 : 1, ch - (nu.n >= 85 ? 2 : nu.n >= 65 ? 1 : 0));
      // meilleur moment : la tranche au Kp le plus fort pendant la nuit noire, à égalité la plus proche du milieu de la nuit
      let best = null; if (kn && w) { const mil = (w.deb + w.fin) / 2; kn.s.forEach(x => { const t = Date.parse(x.t), sc = Math.round(x.kp * 3) * 1e9 - Math.abs(t + 54e5 - mil); if (!best || sc > best.sc) best = { sc, a: Math.max(t, w.deb, now), b: Math.min(t + 3 * 36e5, w.fin) }; }); }
      return { ...p, req, mag, w, f, kmax, ch0, ch, nu, best }; };
    const REFV = REF.map(p => evalue(p, true)), moi = VI ? evalue(VI, true) : null;

    // ---------- la réponse en une ligne ----------
    const etat = !kpOk ? 'Indice Kp indisponible' : k24 == null ? 'Activité inconnue' : k24.max < 3 ? 'Activité calme' : k24.max < 4 ? 'Activité un peu agitée' : k24.max < 4.67 ? 'Activité agitée'
      : `Tempête magnétique ${['', 'faible', 'modérée', 'forte', 'sévère', 'extrême'][Math.min(5, Math.max(1, Math.floor(k24.max + .34) - 4))]} (G${Math.min(5, Math.max(1, Math.floor(k24.max + .34) - 4))})`;
    const atteint = g => REFV.filter(p => p.g === g && p.ch0 >= 3).sort((a, b) => b.req - a.req)[0];
    const am = atteint('am'), eu = atteint('eu');
    const ou = !kpOk ? 'impossible de dire où les aurores se verront' : eu ? `aurores possibles ${eu.ou} et dans tout le Québec` : am && am.nom !== REF[0].nom ? `aurores possibles ${am.ou}, pas en Europe` : 'aurores seulement dans le Grand Nord, près du cercle polaire';
    const pastille = !kpOk ? '#8A93A6' : k24 && k24.max >= 4.67 ? '#F08A3C' : eu ? '#2FE08E' : '#2FE08E';
    const dTxt = m => m.req > 9 ? 'même un Kp 9 suffit rarement' : m.kmax != null && m.req <= m.kmax ? `Kp ${kpAff(m.kmax)} prévu, il suffit de ${kpAff(m.req)}` : `il faudrait un Kp de ${kpAff(m.req)}`;
    const quand = m => !m.w ? 'cette nuit' : m.w.encours ? 'cette nuit' : HZ(m.w.deb).d === HZ(now).d || m.w.deb - now < 14 * 36e5 ? 'cette nuit' : 'la nuit prochaine';
    const ligneVille = m => !m.w ? `Depuis ${m.nom} : pas de nuit noire en ce moment, pas d’aurore visible` : m.ch == null ? `Depuis ${m.nom} : prévision du Kp indisponible`
      : `Depuis ${m.nom} : ${CH_PH[m.ch]} ${quand(m)} (${dTxt(m)}${m.nu && m.ch < m.ch0 ? `, ciel ${m.nu.txt}` : ''})`;
    const verdict = moi ? ligneVille(moi) : `${etat} · ${ou}`;
    // téléphone : la même réponse en plus court, pour tenir sur une ligne (le détail est dans la fiche)
    const etatC = etat.replace(/^Activité (\S)/, (_, c) => c.toUpperCase()).replace(/^Tempête magnétique /, 'Tempête ');
    const ouC = !kpOk ? 'Kp indisponible' : eu ? `aurores ${eu.ou.replace(/^jusqu’/, 'jusqu’')} et dans tout le Québec` : am && am.nom !== REF[0].nom ? `aurores ${am.ou}, pas en Europe` : 'aurores seulement dans le Grand Nord';
    const court = moi ? (!moi.w || moi.ch == null ? ligneVille(moi).replace(/^Depuis /, '') : `${moi.nom} : ${['pas d’aurore', 'très peu probable', 'peu probable', 'aurore possible', 'aurore probable'][moi.ch]} ${quand(moi)} · ${moi.req > 9 ? 'Kp 9 rarement suffisant' : `il faut Kp ${kpAff(moi.req)}`}`) : `${etatC} · ${ouC}`;
    const pCol = retard ? '#F6A54C' : moi ? (moi.ch == null ? '#8A93A6' : ['#8A93A6', '#8A93A6', '#F6C35A', '#2FE08E', '#2FE08E'][moi.ch]) : pastille;
    const qM = J.maj ? hm(Date.parse(J.maj)) : null, pill = retard && qM ? `Mise à jour en retard : données du ${qM.j} ${qM.d} ${qM.m} à ${qM.txt}${tzTxt}` : null;

    // ---------- la carte ----------
    const ids = ['nord', 'sud'].filter(k => CA[k] && (CA[k].carte_hd || CA[k].carte));
    const id = hemi && ids.includes(hemi) ? hemi : VI && VI.la < 0 && ids.includes('sud') ? 'sud' : ids[0], P = id ? CA[id] : null, sud = id === 'sud';
    const hh0 = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36;
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh0 - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh0)));
    const hautT = mob ? 62 : 168, basT = mob ? TIROIR + RUB + 18 : 54, droiteT = mob ? 0 : Math.max(16, (Wv - 1240) / 2) + 380 + 24;   // fiche : 380 px à max(16 px, (écran − 1240) / 2) du bord droit (son CSS), plus 24 px d'écart
    const zW = Wv - droiteT, zH = Hm - hautT - basT, D = Math.max(200, Math.min(zW - (mob ? 0 : 40), zH)), ox = (zW - D) / 2, oy = hautT + (zH - D) / 2;
    // limite de visibilité de la nuit : latitude magnétique où l'aurore se voit à l'horizon au Kp le plus fort des 24 h à venir
    const mV = k24 && kpOk ? bord(k24.max) - VUE : null;
    const ligneV = mV == null ? [] : Array.from({ length: 145 }, (_, k) => versGeo(sud ? -mV : mV, k * 2.5)).map(([la, lo]) => ({ la, lo, dans: sud ? la <= -LAT_MIN : la >= LAT_MIN }));
    // repères : les noms de la carte (sauf Paris), deux villes de la francophonie, la ville choisie
    const reperes = [...(P && P.etiq || []).filter(e => e && e.nom !== 'Paris' && ok(e.x)).map(e => ({ nom: e.nom, fx: e.x, fy: e.y, type: e.type })),
      ...(sud ? [REF.find(r => r.g === 'sud')] : REF.filter(r => r.nom === 'Québec' || r.nom === 'Paris')).filter(r => !VI || dist(r.la, r.lo, VI.la, VI.lo) > 250).map(r => { const [fx, fy] = fracPole(sud, r.la, r.lo); return { nom: r.nom, fx, fy, type: 'ref' }; })];
    const villeP = VI && (sud ? VI.la <= -LAT_MIN : VI.la >= LAT_MIN) ? fracPole(sud, VI.la, VI.lo) : null;
    const mg = mob ? [hautT, 0, basT, 0] : [hautT, droiteT, basT, 0];
    // zoom jusqu'au niveau net : au plus 1,25 pixel d'écran par pixel de l'image HD (1400 px, puis 2800 px avec le nouveau calcul), et au moins ×2
    const sMax = Math.max(2, Math.min(8, ((P && P.taille_hd && P.taille_hd[0]) || 1400) * 1.25 / (D * Math.min(3, window.devicePixelRatio || 1))));
    const borne = n => { const s = cl(n.s, 1, sMax), IW = D * s; let ax = Wv - mg[1] - (ox * s + IW) , bx = mg[3] - ox * s, ay = Hm - mg[2] - (oy * s + IW), by = mg[0] - oy * s;
      // on peut amener n'importe quel bord du disque au milieu de la zone libre
      ax -= (Wv - mg[1] - mg[3]) / 2; bx += (Wv - mg[1] - mg[3]) / 2; ay -= (Hm - mg[0] - mg[2]) / 2; by += (Hm - mg[0] - mg[2]) / 2;
      if (s <= 1.001) return { s: 1, x: 0, y: 0 };
      return { s, x: cl(n.x, Math.min(ax, bx), Math.max(ax, bx)), y: cl(n.y, Math.min(ay, by), Math.max(ay, by)) }; };
    const rendu = Vw => { const S = D * Vw.s, X0 = ox * Vw.s + Vw.x, Y0 = oy * Vw.s + Vw.y, pt = (fx, fy) => [X0 + fx * S, Y0 + fy * S], f1 = n => n.toFixed(1);
      // ligne de visibilité : segments dans le disque
      let dl = ''; ligneV.forEach((q, k) => { if (!q.dans) return; const [x, y] = pt(...fracPole(sud, q.la, q.lo)); dl += `${k && ligneV[k - 1].dans ? 'L' : 'M'}${f1(x)} ${f1(y)}`; });
      const zone = { W: Wv - (mob ? 0 : droiteT), haut: mg[0] + 2, bas: Hm - mg[2] - 2 }, dedans = (x, y) => x > -4 && x < zone.W + 4 && y > zone.haut - 6 && y < zone.bas + 6;
      // la place des boutons de zoom (et « Vue d'ensemble ») : aucune étiquette dessous
      // image : la carte (760 px) tant qu'elle suffit à l'écran, l'image HD posée par-dessus dès qu'on zoome (la carte reste dessous le temps qu'elle arrive)
      const st = `left:${f1(X0)}px;top:${f1(Y0)}px;width:${f1(S)}px;height:${f1(S)}px`, hd = P && P.carte_hd && (!P.carte || S * Math.min(3, window.devicePixelRatio || 1) > ((P.taille || [760])[0]) * 1.1);
      const img = P && html`${P.carte && html`<img src=${url(P.carte)} alt=${`Ovale des aurores au-dessus du pôle ${sud ? 'Sud' : 'Nord'} prévu par la NOAA`} draggable="false" style=${st}/>`}${hd && html`<img src=${url(P.carte_hd)} alt="" draggable="false" style=${st}/>`}`;
      const L = [mob ? { x: Wv - 12 - 100, y: zone.bas - 10, w: 200, h: 34, t: '', ancre: 'middle', p: 100, k: 'o' } : { x: (Wv > 1288 ? (Wv - 1240) / 2 : 24) - 6, y: Hm - 70, w: 300, h: 48, t: '', ancre: 'start', p: 100, k: 'o' }];   // la boîte d'un repère va de y − 0,85 h à y + 0,25 h
      const vp = villeP && pt(...villeP);
      if (vp && dedans(...vp)) { L.push({ x: vp[0], y: vp[1] + 5, w: 18, h: 18, t: '', ancre: 'middle', p: 99, k: 'o' }); L.push({ x: vp[0] + 13, y: vp[1] + 5, t: VI.nom, f: 14, ancre: 'start', p: 50, dys: [0, -16, 18, -32], k: 'v' }); }
      if (rep) reperes.forEach(r => { const [x, y] = pt(r.fx, r.fy); if (!dedans(x, y)) return; if (r.type === 'ref') L.push({ x, y: y + 4, w: 10, h: 10, t: '', ancre: 'middle', p: 90, k: 'o' });
        L.push({ x: r.type === 'ref' ? x + 9 : x, y: y + 4, t: r.nom, f: r.type === 'ref' ? 12.5 : 12, ancre: r.type === 'ref' ? 'start' : 'middle', p: r.type === 'ref' ? 30 : r.type === 'pole' ? 5 : 10, dys: [0, -14, 14], k: r.type === 'ref' ? 'r' : 'n', px: x, py: y }); });
      // étiquette de la ligne : sur l'Atlantique (longitude la plus proche de 30° O), sinon au premier point visible
      const qv = ligneV.filter(q => q.dans).map(q => [q, pt(...fracPole(sud, q.la, q.lo))]).filter(([, p]) => dedans(...p));
      if (rep && qv.length) { const [, p] = qv.reduce((m, c) => Math.abs(((c[0].lo + 30 + 540) % 360) - 180) < Math.abs(((m[0].lo + 30 + 540) % 360) - 180) ? c : m);
        L.push({ x: p[0], y: p[1] + (sud ? -10 : 18), t: 'limite de visibilité cette nuit', f: 11.5, ancre: 'middle', p: 20, dys: [0, 14, -26, 28], k: 'l' }); }
      let eti = E.sansChevauchement(L, zone);
      // le nom de la ville n'a pas trouvé de place à droite de son point : on l'essaie à gauche
      if (vp && dedans(...vp) && !eti.some(l => l.k === 'v')) eti = E.sansChevauchement(L.map(l => l.k === 'v' ? { ...l, x: vp[0] - 13, ancre: 'end' } : l), zone);
      eti = eti.filter(l => l.k !== 'o');
      return html`<div class="au3-ws">${img}
        <svg width=${Wv} height=${Hm} viewBox=${`0 0 ${Wv} ${Hm}`} aria-hidden="true">
          ${dl && html`<path d=${dl} fill="none" stroke="#FFD23F" stroke-width=${mob ? 1.8 : 2} stroke-dasharray="6 5" stroke-opacity=".95"/>`}
          ${rep && reperes.filter(r => r.type === 'ref').map(r => { const [x, y] = pt(r.fx, r.fy); return dedans(x, y) && html`<circle cx=${f1(x)} cy=${f1(y)} r="3.5" fill="#fff" stroke="#0A1428" stroke-width="1.5"/>`; })}
          ${vp && dedans(...vp) && html`<circle cx=${f1(vp[0])} cy=${f1(vp[1])} r="11" fill="#fff" fill-opacity=".18"/><circle cx=${f1(vp[0])} cy=${f1(vp[1])} r="6" fill=${pCol} stroke="#fff" stroke-width="2.2"/>`}
          ${eti.map(l => html`<text x=${f1(l.x)} y=${f1(l.y)} text-anchor=${l.ancre} font-size=${l.f} font-weight=${l.k === 'v' ? 700 : l.k === 'r' ? 600 : 500} fill=${l.k === 'l' ? '#FFE48A' : l.k === 'n' ? '#C8D2E2' : '#fff'} paint-order="stroke" stroke="#0A1428" stroke-width=${l.k === 'v' ? 4 : 3} stroke-linejoin="round" font-family="Geist,system-ui,sans-serif">${l.t}</text>`)}
        </svg></div>`; };
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:68px`;
    const labRep = rep ? 'Masquer les repères' : 'Afficher les repères';
    const btRep = html`<button type="button" class="au3-ens au3-rp" role="switch" aria-checked=${rep} aria-label=${rep ? 'Masquer les repères (noms des régions, Québec et Paris)' : 'Afficher les repères (noms des régions, Québec et Paris)'} title=${rep ? 'Masquer les repères' : 'Afficher les repères : noms des régions, Québec et Paris'} onClick=${() => setRep(!rep)}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${rep ? html`<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>` : html`<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`}</svg>Repères</button>`;
    const carte = P ? html`<${Geste} key=${id + Hm + Wv + D} v0=${{ s: 1, x: 0, y: 0 }} borne=${borne} mob=${mob} outils=${outils} rendu=${rendu} extra=${btRep}/>`
      : html`<div class="au3-aw" style=${`pointer-events:auto;left:${Math.round(zW / 2)}px`}>Carte de l’ovale indisponible : la NOAA n’a pas répondu${enPanne('ovation') ? '' : ' à temps'}. Nouvel essai dans l’heure.</div>`;
    const sw = ids.length > 1 && html`<div class="au3-sw" role="group" aria-label="Choisir le pôle">${ids.map(k => html`<button type="button" aria-pressed=${k === id} onClick=${() => setHemi(k)}>Pôle ${k === 'nord' ? 'Nord' : 'Sud'}${ok(CA[k].p_max) && html`<em>${CA[k].p_max}${NB}% au plus</em>`}</button>`)}</div>`;
    const pj = paris(Date.parse(J.date + 'T12:00:00Z'));
    const titre = html`<div class="au3-ti"><h1>Aurores et tempêtes solaires</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOIS[MOISL.indexOf(pj.m)] || pj.m}` : `Météo de l’espace · données NOAA du ${qM ? `${qM.j} ${qM.d} ${qM.m} à ${qM.txt}${tzTxt}` : majTxt}`}</p></div>`;
    const ligne1 = mob ? html`<p class=${'au3-un' + (pill ? ' au3-unl' : '')} title=${verdict}><i style=${`background:${pCol}`}></i>${pill ? pill : court}</p>`
      : html`<p class="au3-un"><i style=${`background:${pCol}`}></i>${verdict}</p>${pill && html`<span class="au3-pl">${pill}</span>`}`;
    const tOva = P && P.prevu ? hm(Date.parse(P.prevu)) : null;

    // ---------- la fiche ----------
    const Jauge = ({ m }) => { const X = k => `${cl(k, 0, 9) / 9 * 100}%`, rq = Math.min(9, m.req);
      return html`<div class="au3-jg" role="img" aria-label=${`Kp nécessaire ${kpAff(m.req)}, Kp prévu ${kpAff(m.kmax)}`}><span class="au3-jb"></span>
        <i class="au3-jm" style=${`left:${X(rq)};background:#1E8C5A`}></i><em style=${`left:${X(rq)};color:#1E8C5A`}>il faut ${kpAff(m.req)}</em>
        ${ok(m.kmax) && html`<i class="au3-jm" style=${`left:${X(m.kmax)};background:#13224A`}></i><span class="au3-js" style=${`left:${X(m.kmax)};color:#13224A;font-weight:700`}>prévu ${kpAff(m.kmax)}</span>`}
        ${[0, 9].map(k => html`<span class="au3-js" style=${`left:${k ? 'calc(100% - 4px)' : '4px'}`}>${k}</span>`)}</div>`; };
    const nuitTxt = m => m.w ? `${hh(m.f, m.w.deb)} → ${hh(m.f, m.w.fin)}` : 'pas de nuit noire';
    const Ville = ({ m }) => html`<div class="au3-fi">
      <p class="au3-lab">Depuis ${m.nom}${tzTxt && html` <span style="text-transform:none;letter-spacing:0;font-weight:500">· heures locales</span>`}</p>
      <div class="au3-nm"><h2>${m.ch == null ? 'Prévision indisponible' : MAJ(CH_PH[m.ch])}</h2><span>${m.ch == null ? 'L’indice Kp prévu n’a pas pu être lu : on ne peut pas estimer la chance de voir une aurore.' : !m.w ? 'Il ne fait pas nuit noire ces prochaines heures.' : `${MAJ(quand(m))} : ${dTxt(m)}${m.nu && m.ch < m.ch0 ? ` ; ciel ${m.nu.txt}` : ''}.`}</span></div>
      ${m.ch != null && html`<span class="au-ch" style=${`background:${CH_F[m.ch]};color:${CH_C[m.ch]};align-self:flex-start`}><i></i>Chance estimée : ${CHANCE[m.ch]}</span>`}
      ${m.kmax != null && m.req <= 9 && html`<${Jauge} m=${m}/>`}
      <dl class="au3-dl" style="margin-top:6px">
        <div class="au3-big"><dt>Kp nécessaire</dt><dd>${m.req === 0 ? 'tout Kp' : kpAff(m.req)}<small>latitude magnétique ${fr(Math.round(Math.abs(m.mag) * 10) / 10)}°</small></dd></div>
        <div class="au3-big"><dt>Kp prévu ${quand(m)}</dt><dd style=${ok(m.kmax) ? `color:${kpTxt(m.kmax)}` : ''}>${ok(m.kmax) ? kpAff(m.kmax) : '—'}<small>au plus fort (NOAA)</small></dd></div>
        <div><dt>Nuit noire</dt><dd>${nuitTxt(m)}</dd></div>
        <div><dt>Meilleur moment</dt><dd>${m.best && m.ch0 > 0 ? `${hh(m.f, m.best.a)} → ${hh(m.f, m.best.b)}` : '—'}</dd></div>
        <div style="grid-column:1/-1"><dt>Nuages cette nuit</dt><dd>${m.nu ? `${m.nu.n}${NB}% · ${m.nu.txt}` : '—'}<small>${m.nu ? `prévision${srcN ? ' ' + srcN : ''} de la page Ciel de nuit${m.nu.nom && m.nu.nom !== m.nom ? ` pour ${m.nu.nom}` : ''}` : !CIv ? 'prévision des nuages indisponible' : 'pas de prévision des nuages d’Embellie pour ce lieu'}</small></dd></div></dl>
      <p class="au3-src">Kp nécessaire et chance : estimation d’Embellie d’après la latitude magnétique du lieu et le Kp prévu par la NOAA (voir « Comprendre »). Regardez vers ${m.la >= 0 ? 'le nord' : 'le sud'}, loin des lumières : une aurore faible se voit souvent mieux en photo.</p></div>`;
    const Sans = () => { const L5 = ['Québec', 'Montréal', 'Bruxelles', 'Paris', 'Genève'].map(n => REFV.find(p => p.nom === n)).filter(Boolean);
      return html`<div class="au3-fi"><p class="au3-lab">Cette nuit, d’où peut-on la voir ?</p>
        <ul class="au-li">${L5.map(p => html`<li><span><b>${p.nom}</b> <span style="color:#5B6680;font-size:12.5px">· il faut ${p.req === 0 ? 'tout Kp' : `Kp ${kpAff(p.req)}`}</span></span><span>${p.ch == null ? '—' : html`<span class="au-ch" style=${`background:${CH_F[p.ch]};color:${CH_C[p.ch]}`}><i></i>${CHANCE[p.ch]}</span>`}</span></li>`)}</ul>
        <p class="au3-nv">Choisissez votre ville (recherche en haut de page) pour savoir si l’aurore est visible de chez vous, avec le Kp nécessaire et le meilleur moment.</p></div>`; };
    const alertes = (J.alertes || []).filter(a => a && a.titre).slice(0, 3);
    const cmeT = CM && (CM.vers_terre || []).filter(c => c && c.arrivee)[0];
    const pMax = (K.prev || []).filter(x => x && x.type === 'prévu' && ok(x.kp)).reduce((m, x) => !m || x.kp > m.kp ? x : m, null);   // le plus fort des 3 jours, à l'heure du lieu
    const Moment = () => html`<div class="au3-fi" style=${`padding:12px 0 0;border-top:1px solid #E6E2DA;margin:0 ${mob ? 14 : 20}px`}>
      <p class="au3-lab">En ce moment</p>
      <dl class="au3-dl">
        <div><dt>Agitation (Kp)</dt><dd style=${ok(K.actuel) ? `color:${kpTxt(K.actuel)}` : ''}>${!kpOk ? 'indisponible' : ok(K.actuel) ? kpAff(K.actuel) : '—'}<small>${kpOk ? K.etat || '' : 'NOAA injoignable'}</small></dd></div>
        <div><dt>Vent solaire</dt><dd>${enPanne('vent_solaire') || !ok(V.vitesse) ? 'indisponible' : `${Math.round(V.vitesse)}${NB}km/s`}<small>${ok(V.vitesse) ? [V.vitesse_txt, V.bz_txt && V.bz_txt.split(' : ')[0].replace('tourné ', 'champ ')].filter(Boolean).join(' · ') : ''}</small></dd></div>
        <div><dt>Prévu au plus fort (3 jours)</dt><dd style=${ok(K.prevu_max) ? `color:${kpTxt(K.prevu_max)}` : ''}>${kpOk && ok(K.prevu_max) ? `Kp ${kpAff(K.prevu_max)}` : '—'}<small>${kpOk && pMax ? (q => `${q.j} ${q.d} ${q.m} vers ${q.txt}`)(hm(Date.parse(pMax.t))) : ''}</small></dd></div>
        <div><dt>Éjection vers la Terre</dt><dd>${!CM ? 'indisponible' : cmeT ? `arrivée ${(q => `${q.j} ${q.d} ${q.m} vers ${q.txt}`)(hm(Date.parse(cmeT.arrivee)))}` : 'aucune annoncée'}<small>${!CM ? 'NASA (DONKI) injoignable' : cmeT ? [cmeT.frolement && 'devrait la frôler', cmeT.kp_prevu && `Kp ${kpAff(cmeT.kp_prevu[0])} à ${kpAff(cmeT.kp_prevu[1])}`].filter(Boolean).join(' · ') + ' (NASA)' : 'NASA, 7 derniers jours'}</small></dd></div></dl>
      ${alertes.length > 0 && html`<p class="au3-lab" style="margin-top:4px">Derniers messages de la NOAA</p><ul class="au3-al">${alertes.map(a => html`<li>${a.titre}<span>${MAJ(a.type)} · ${(q => `${q.j3} ${q.d} à ${q.txt}`)(hm(Date.parse(a.t)))}</span></li>`)}</ul>`}
      ${enPanne('alertes') && html`<p class="au3-src">Messages de la NOAA indisponibles.</p>`}</div>`;
    const fiche = html`${moi ? html`<${Ville} m=${moi}/>` : html`<${Sans}/>`}<${Moment}/><div style="height:16px"></div>`;
    const band = html`<div class="au3-sb"><span>Ovale NOAA prévu pour <b>${tOva ? `${tOva.txt}, ${tOva.j3} ${tOva.d}` : '—'}</b>${tzTxt}</span>${ok(K.max24) && kpOk && html`<span>Kp au plus fort sur 24 h : <b>${kpAff(K.max24)}</b></span>`}<${Leg} ligne=${mV != null}/></div>`;

    const haut = mob ? html`<section class="au3 au3-m" style="margin-top:-16px">
        <div class="au3-map" style=${`height:${Hm}px`}>${carte}<div class="au3-gr"></div><div class="au3-top">${titre}${ligne1}</div>
          ${sw && html`<div class="au3-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div>`}</div>
        <div class="au3-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}<div class="au3-lgm"><${Leg} ligne=${mV != null}/>${tOva && html`<p style="margin:6px 0 0">Ovale prévu par la NOAA pour ${tOva.txt}${tzTxt}. Déplacez et zoomez la carte avec les doigts.</p>`}</div></div></section>`
      : html`<section class="au3 au3-d" style="margin-top:-22px"><div class="au3-map" style=${`height:${Hm}px`}>${carte}<div class="au3-gr"></div>
          <div class="au3-top">${titre}${ligne1}${sw}</div><aside class="au3-pn">${fiche}</aside>${band}</div></section>`;

    // ---------- sections ----------
    const indispo = (q, src) => html`<p class="au-na">${q} : données indisponibles${src ? ` (${src} n’a pas répondu)` : ''}. Nouvel essai dans l’heure.</p>`;
    // la nuit dans la francophonie (et la ville choisie)
    const lieux = [...(moi && !REFV.some(p => dist(p.la, p.lo, moi.la, moi.lo) < 15) ? [{ ...moi, moi: true }] : []), ...REFV.map(p => moi && dist(p.la, p.lo, moi.la, moi.lo) < 15 ? { ...p, moi: true } : p)].sort((a, b) => a.req - b.req);
    const chP = p => p.ch == null ? '—' : html`<span class="au-ch" style=${`background:${CH_F[p.ch]};color:${CH_C[p.ch]}`}><i></i>${CHANCE[p.ch]}</span>`;
    const blocNuit = html`<${StBloc} titre="Cette nuit dans la francophonie" sous=${`Kp nécessaire pour voir une aurore bas sur l’horizon, Kp prévu pendant la nuit noire de chaque lieu (heures locales) et chance estimée${CIv ? ` ; nuages : prévisions${srcN ? ' ' + srcN : ''} de la page Ciel de nuit, villes de France` : ''}`}>
      ${!kpOk && indispo('Indice Kp prévu', 'la NOAA')}
      ${mob ? html`<${Fiches} max=${20} items=${lieux.map(p => ({ t: p.moi ? `${p.nom} (votre ville)` : p.nom, d: chP(p), v: [['Il faut', p.req === 0 ? 'tout Kp' : `Kp ${kpAff(p.req)}`], ['Prévu', ok(p.kmax) ? `Kp ${kpAff(p.kmax)}` : '—'], ['Nuit noire', nuitTxt(p)], p.nu && ['Nuages', `${p.nu.n}${NB}%`]] }))}/>`
        : html`<${StTab} tetes=${['Lieu', 'Kp nécessaire', 'Kp prévu la nuit', 'Chance', 'Nuit noire (heure locale)', 'Nuages']} lignes=${lieux.map(p => [p.moi ? html`<b>${p.nom}</b> <span style="color:#5B6680">· votre ville</span>` : p.nom, p.req === 0 ? 'tout Kp' : kpAff(p.req), ok(p.kmax) ? kpAff(p.kmax) : '—', chP(p), nuitTxt(p), p.nu ? `${p.nu.n}${NB}% · ${p.nu.txt}` : '—'])}/>`}
      <p class="au3-src" style="margin-top:10px">Plus on est près du pôle magnétique (dans le nord du Canada), plus les aurores descendent bas : à latitude égale, le Québec en voit bien plus souvent que l’Europe. Sous les tropiques (Antilles, Afrique, Réunion, Polynésie), elles ne se voient pas, sauf tempête historique.</p></${StBloc}>`;
    // Kp heure par heure
    const blocKp = html`<${StBloc} titre="Agitation magnétique, heure par heure" sous=${`Indice Kp toutes les 3 heures : les derniers jours observés, les prochains prévus par la NOAA${tzTxt ? ` · heures de ${VI.nom}` : ' · heures de Paris'}`}>${kpOk && LK.length > 2 ? html`<${GrapheKp} L=${LK} mob=${mob} seuil=${moi ? { v: moi.req, lab: `à ${moi.nom}` } : null}/>` : indispo('Indice Kp', 'la NOAA')}${K.note && html`<p class="au3-src" style="margin-top:8px">${K.note}</p>`}</${StBloc}>`;
    // l'année en chiffres
    const A = (HI.annees || []).filter(a => a && ok(a.tempete)), an = +J.date.slice(0, 4), m91 = A.filter(a => a.an >= 1991 && a.an <= 2020), moy = m91.length ? Math.round(m91.reduce((s, a) => s + a.tempete, 0) / m91.length) : null;
    const hiA = A.length ? Math.ceil(Math.max(...A.map(a => a.tempete)) * 1.04 / 50) * 50 : 50, rgA = HI.rang_a_date && HI.rang_a_date[0] ? HI.rang_a_date : null;
    const FO = (HI.fortes_annee || []).filter(x => x && x.date), DG = HI.derniere_grande, pk = CY.pic_cycle;
    const chiffresAn = [ok(HI.jours_tempete) && { l: `Jours de tempête magnétique en ${HI.annee || an}`, v: String(HI.jours_tempete), s: ok(HI.moyenne_a_date) ? html`${fr(Math.round(HI.moyenne_a_date))} d’habitude à cette date${rgA ? html` · ${stOrd(rgA[0])} année sur ${rgA[1]} (1 = la plus agitée)` : ''}` : '' },
      ok(HI.jours_forte) && { l: 'dont fortes ou plus (G3 et plus)', v: String(HI.jours_forte), c: HI.jours_forte > 0 ? '#C4322B' : null, s: 'Kp de 7− ou plus' },
      DG && DG.date && { l: 'Dernière très grande tempête', v: dateCourte(DG.date), c: '#8E1B2E', s: `${DG.date.slice(0, 4)} · Kp ${DG.kp_txt}, G${DG.g}` },
      pk && pk.mois && { l: `Pic du cycle solaire ${CY.cycle || ''}`, v: `${MOISL[+pk.mois.slice(5, 7) - 1]} ${pk.mois.slice(0, 4)}`, s: ok(pk.taches) ? `${Math.round(pk.taches)} taches en moyenne lissée` : '' }];
    const blocAn = html`<${StBloc} titre=${`L’année ${HI.annee || an} en chiffres`} sous=${HI.phrase || 'Tempêtes magnétiques depuis le 1er janvier (indice Kp, GFZ Potsdam et NOAA)'}>${HI.annees ? html`<${StChiffres} items=${chiffresAn}/>` : indispo('Historique des tempêtes', 'GFZ Potsdam')}</${StBloc}>
      <div class="st-2">${A.length > 4 && html`<${StBloc} cls="au-l2" titre=${`Jours de tempête magnétique chaque année depuis ${A[0].an}`} sous=${[moy != null && `moyenne 1991-2020 : ${moy} jours par an`, `${HI.annee || an} en orange (année en cours)`].filter(Boolean).join(' · ')}>
          <${StBarres} data=${A.map(a => [a.an, a.tempete])} mob=${mob} lo=${0} hi=${hiA} pas=${50} fmt=${(x, ax) => ax ? String(x) : `${x} jours`} coul=${a => a === an ? ORANGE : BLEU}/></${StBloc}>`}
        ${HI.annees && html`<${StBloc} titre="Les dernières grandes tempêtes" sous=${`Jours de forte tempête (G3 ou plus) en ${HI.annee || an}${DG && DG.date && !DG.date.startsWith(String(HI.annee || an)) ? ', et la dernière très grande' : ''}`}>
          ${(() => { const T = [...FO].reverse(); if (DG && DG.date && !FO.some(x => x.date === DG.date)) T.push(DG); return T.length ? (mob ? html`<${Fiches} items=${T.map(x => ({ t: MAJ(dateLongue(x.date)), d: [x.kp_txt && `Kp ${x.kp_txt}`, ok(x.g) && `G${x.g}`].filter(Boolean).join(' · '), c: ok(x.kp) ? kpTxt(x.kp) : null }))}/>`
            : html`<${StTab} tetes=${['Date', 'Kp au plus fort', 'Niveau']} lignes=${T.map(x => [dateLongue(x.date), x.kp_txt ? html`<b style=${`color:${kpTxt(x.kp)}`}>Kp ${x.kp_txt}</b>` : '—', ok(x.g) ? `G${x.g} · ${['', 'faible', 'modérée', 'forte', 'sévère', 'extrême'][x.g]}` : '—'])}/>`) : html`<p class="au-ph">Aucune forte tempête cette année.</p>`; })()}</${StBloc}>`}</div>`;
    // le Soleil : éruptions, éjections (CME), prévisions NOAA sur 3 jours
    const JO = (EC.jours || []).filter(Boolean), pct = x => ok(x) ? `${Math.round(x)}${NB}%` : '—', ERL = ER ? (ER.liste || []).filter(Boolean) : [], CML = CM ? (CM.liste || []).filter(Boolean) : [];
    const blocSoleil = html`<div class="st-2">
      <${StBloc} titre="Éruptions et éjections du Soleil" sous="7 derniers jours : éruptions moyennes et fortes (NOAA), éjections de matière (CME) et arrivée prévue sur Terre (NASA)">
        ${!ER ? indispo('Éruptions', 'la NOAA') : ERL.length ? html`<ul class="au-li">${ERL.slice(0, 6).map(e => html`<li><span><span class="au-tg" style=${`background:${e.classe[0] === 'X' ? '#FDE3E0' : '#FFF0DB'};color:${e.classe[0] === 'X' ? '#A5180B' : '#8A4B00'}`}>${e.classe}</span>Éruption ${e.force}</span><span>${(q => `${q.j3} ${q.d} à ${q.txt}`)(hm(Date.parse(e.t)))}</span></li>`)}</ul>`
          : html`<p class="au-ph">Aucune éruption moyenne ou forte (classes M et X) depuis 7 jours.</p>`}
        <div style="height:10px"></div>
        ${!CM ? indispo('Éjections de matière (CME)', 'la NASA') : CML.length ? html`<ul class="au-li">${CML.slice(0, 6).map(c => html`<li><span><b>Éjection${ok(c.vitesse) ? ` à ${Math.round(c.vitesse)}${NB}km/s` : ''}</b><br/><span style="color:#5B6680;font-size:12.5px">${c.vers_terre ? (c.frolement ? 'devrait frôler la Terre' : 'vise la Terre') + (c.arrivee ? `, arrivée prévue ${(q => `${q.j} ${q.d} vers ${q.txt}`)(hm(Date.parse(c.arrivee)))}` : '') : 'ne vise pas la Terre'}${c.kp_prevu ? ` · Kp ${kpAff(c.kp_prevu[0])} à ${kpAff(c.kp_prevu[1])} possible` : ''}</span></span><span>partie ${(q => `${q.j3} ${q.d}`)(hm(Date.parse(c.t)))}</span></li>`)}</ul>`
          : html`<p class="au-ph">Aucune éjection de matière repérée depuis 7 jours.</p>`}
        ${ER && ER.explication && html`<p class="au3-src" style="margin-top:8px">${ER.explication}${CM && CM.explication ? ' ' + CM.explication : ''}</p>`}</${StBloc}>
      <${StBloc} cls="au-l1" titre=${`Les ${JO.length || 3} prochains jours`} sous="Prévisions de la NOAA (probabilités)">${!JO.length ? indispo('Prévisions sur 3 jours', 'la NOAA') : mob ? html`<${Fiches} items=${JO.map(x => ({ t: MAJ(x.jour_txt || x.jour || '').replace(/ \S+$/, ''), v: [['Tempête', x.G_txt || '—'], ['Éruption moyenne', pct(x.eruption_moyenne)], ['Éruption forte', pct(x.eruption_forte)], ['Particules', pct(x.particules)]] }))}/>`
        : html`<${StTab} tetes=${['Jour', 'Tempête magnétique', 'Éruption moyenne', 'Éruption forte', 'Tempête de particules']} lignes=${JO.map(x => [MAJ(x.jour_txt || x.jour || ''), x.G_txt || '—', pct(x.eruption_moyenne), pct(x.eruption_forte), pct(x.particules)])}/>`}</${StBloc}></div>`;
    // messages de la NOAA (48 h)
    const AL = (J.alertes || []).filter(a => a && a.titre);
    const blocAl = html`<${StBloc} titre="Messages de la NOAA" sous="Alertes, avertissements et veilles du centre de prévision de la météo de l’espace (NOAA SWPC), 48 dernières heures, en français simple">
      ${enPanne('alertes') ? indispo('Messages', 'la NOAA') : AL.length ? html`<ul class="au-li">${AL.map(a => html`<li><span><span class="au-tg" style="background:#EEF3FA;color:#2563C9">${MAJ(a.type)}${a.echelle ? ` · ${a.echelle}` : ''}</span>${a.titre}</span><span>${(q => `${q.j3} ${q.d} à ${q.txt}`)(hm(Date.parse(a.t)))}</span></li>`)}</ul>` : html`<p class="au-ph">Aucun message ces 48 dernières heures.</p>`}</${StBloc}>`;
    // vent solaire
    const S = (V.serie || []).filter(x => x && x.t);
    const blocVent = html`<${StBloc} titre="Vent solaire, dernières 24 heures" sous=${V.phrase || 'Mesuré entre le Soleil et la Terre par la sonde DSCOVR (NOAA)'}>${enPanne('vent_solaire') || S.length < 3 ? indispo('Vent solaire', 'la NOAA') : html`<div class="au-2">
        <div><b class="au-t">Vitesse (km/s)</b><span class="au-s">Plus le vent est rapide, plus il secoue le champ magnétique.</span><${Ligne} S=${S} cle="v" lo=${300} hi=${600} pas=${100} coul=${BLEU} fmt=${x => String(Math.round(x))} nom="Vitesse" u="km/s" mob=${mob}/></div>
        <div><b class="au-t">Orientation du champ magnétique, Bz (nT)</b><span class="au-s">Sous zéro (vers le sud), il « ouvre la porte » aux aurores.</span><${Ligne} S=${S} cle="bz" lo=${-6} hi=${6} pas=${3} coul="#7B3FA0" zero=${true} fmt=${x => x > 0 ? '+' + fr(x) : fr(x)} nom="Bz" u="nT" mob=${mob}/></div></div>`}</${StBloc}>`;
    // cycle solaire
    const blocCycle = html`<${StBloc} titre="Le cycle du Soleil" sous=${CY.mois ? `Nombre de taches solaires chaque mois depuis ${CY.mois[0].slice(0, 4)}, moyenne lissée${(CY.prevu || []).length ? ' et prévision NOAA (en pointillé)' : ''}` : ''}>${CY.mois && CY.taches && CY.mois.length > 12 ? html`<${Cycle} C=${CY} mob=${mob}/>${CY.phrase && html`<p class="au3-src" style="margin-top:8px">${CY.phrase}</p>`}` : indispo('Cycle solaire', 'la NOAA')}</${StBloc}>`;
    // l'ovale ces dernières heures (animation : une image par heure)
    const ims = P ? [...(P.anim || []).filter(Boolean).map(f => { const m = /(\d{4})(\d{2})(\d{2})(\d{2})/.exec(f); return m ? { f, t: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) } : null; }).filter(Boolean)].sort((a, b) => a.t - b.t) : [];
    const blocAnim = ims.length > 2 && html`<${StBloc} titre="L’ovale ces dernières heures" sous=${`Une image par heure, d’après le modèle OVATION de la NOAA${tzTxt ? ` · heures de ${VI.nom}` : ''}`}><${AnimO} ims=${ims} url=${url} mob=${mob} sud=${sud} id=${id}/></${StBloc}>`;

    const comp = [['Comment savoir si je peux voir une aurore de chez moi ?', `Les aurores se forment autour du pôle magnétique, qui est dans le nord du Canada. Plus on en est près, plus on a de chances : c’est la « latitude magnétique » qui compte, pas la latitude du globe. Québec (${fr(Math.round(latMag(46.81, -71.21)))}° de latitude magnétique) en voit souvent ; Paris (${fr(Math.round(latMag(48.86, 2.35)))}°), plus au nord sur la carte mais plus loin du pôle magnétique, rarement. Quand le champ magnétique s’agite (Kp élevé), l’ovale des aurores descend vers le sud. Embellie compare la latitude magnétique de votre ville à la position de l’ovale selon le Kp (table de la NOAA), en comptant qu’une aurore se voit bas sur l’horizon quand l’ovale passe à environ ${VUE}° au nord. C’est une estimation, à un cran de Kp près.`],
      K.explication && ['Qu’est-ce que l’indice Kp ?', K.explication.replace(/ ; vers 7, des aurores peuvent se montrer dans le nord de la France\./, '.')],
      ['Que montre la carte ?', 'Le modèle OVATION de la NOAA : la chance de voir une aurore juste au-dessus de sa tête, pour la demi-heure à venir. La zone éclairée par le Soleil est plus claire : on n’y voit pas d’aurore. Le pointillé jaune, calculé par Embellie, montre jusqu’où une aurore peut se voir bas sur l’horizon au plus fort de la nuit.'],
      ['Tempête magnétique, de particules, coupure radio : quelle différence ?', ['G', 'S', 'R'].every(k => EC[k] && EC[k].nom) ? ['G', 'S', 'R'].map(k => `${EC[k].nom} : ${EC[k].explication}.`).join(' ') : 'La NOAA classe la météo de l’espace en trois échelles de 1 à 5 : G pour les tempêtes magnétiques (celles qui font les aurores), S pour les tempêtes de particules, R pour les coupures radio.'],
      ['Pourquoi les nuages comptent-ils ?', 'Les aurores brillent entre 100 et 300 km d’altitude, bien au-dessus des nuages : un ciel couvert les cache. La chance affichée tient compte des nuages prévus pour les villes de France (ceux de la page Ciel de nuit) ; ailleurs, vérifiez la prévision locale.'],
      CY.phrase && ['Le cycle du Soleil', CY.phrase],
      ['D’où viennent les données ?', `NOAA Space Weather Prediction Center : indice Kp observé et prévu, modèle OVATION, vent solaire, éruptions, échelles et messages ; NASA (CCMC, base DONKI) : éjections de matière et arrivée prévue ; GFZ Potsdam : indice Kp depuis 1932 ; page Ciel de nuit d’Embellie : nuages de la nuit (villes de France). Pôle magnétique : World Data Center de Kyoto. Kp nécessaire et chance de voir une aurore : estimations d’Embellie.`]].filter(Boolean);

    const SRC = 'Indice Kp observé et prévu, modèle d’aurores OVATION, vent solaire, éruptions, échelles, messages et cycle solaire : NOAA Space Weather Prediction Center (domaine public). Éjections de masse coronale et arrivée prévue (modèle WSA-ENLIL) : NASA CCMC, base DONKI (domaine public). Historique de l’indice Kp depuis 1932 : GFZ Potsdam (Matzka et al., 2021, CC BY 4.0). Nuages de la nuit : ceux de la page Ciel de nuit (villes de France). Pôle géomagnétique : World Data Center for Geomagnetism, Kyoto. Kp nécessaire, limite de visibilité et chance de voir une aurore : estimations d’Embellie.';
    return html`<main class="stp"><div class="st-in">${haut}
      ${blocNuit}${blocKp}${blocAn}${blocSoleil}${blocAl}${blocVent}${blocCycle}${blocAnim}
      <${StComp} q=${comp}/></div><footer class="oc-src">${SRC}</footer></main>`;
  };
};
