// Page Cartes des modèles : groupe « Probabilités » (133 versions : ensembles GEFS de la NOAA, IFS ENS et AIFS ENS du CEPMMT) et panache de la ville choisie.
// Données : d/modeles/ens/ (outils/cartes_ensembles.py --familles, job ens de cartes-modeles.yml) ; en secours, d/modeles/gefs/ (GEFS seul, job gefs),
// quand la réunion manque ou a plus de 12 h de retard sur GEFS (même règle que outils/essai_site.sh) — index.json, <carte><seuil>_hXX.webp,
// val_<carte>_hXX.bin (int16, grille 0,25° : P seuil 1, 2, 3 en %, moyenne, maximum), panache/<i>_<j>.bin (int16 [t850, t2m, pluie 6 h(, neige 6 h depuis le 18/12 : ignorée ici)][membre][échéance]).
// Branché par pages/modeles.js : window.EMB_ENS({ root, ville, villeAuto, recherche, actif }) -> { ouvre, ferme, actif } ; tout est dessiné dans le calque [data-r="ensl"] posé sur la carte.
// Ville du panache : celle du site, dans l'ordre de l'accueil (EMB.villeAuto : ville courante ou dernière consultée, favoris, position déjà autorisée,
// ville devinée par l'adresse IP), Paris en dernier recours ; suivie quand elle change (événement emb-ville). Le nom, avec un chevron, ouvre la recherche
// de lieu du site (EMB.rechercheLieu) : le lieu choisi devient la ville du site et le panache se redessine, sans changer de page.
// Panaches : grille de 0,5° sur la France et la Corse (index.json panache : nord, ouest, ny, nx), valeurs du lieu interpolées entre les 4 points voisins.
window.EMB_ENS = ({ root, ville, villeAuto, recherche, actif: signale }) => {
  const $ = k => root.querySelector(`[data-r="${k}"]`), NS = 'http://www.w3.org/2000/svg', DM = (window.DATA_BASE || '') + 'd/modeles/'; let BASE = DM + 'gefs/';
  // ensembles réunis (index.json ens.familles) : couleur de chaque famille dans le panache, noms pour les textes
  const FCOL = { gefs: '#7FB0E0', ifs: '#6FD3A8', aifs: '#C7A6FF' }, FNOM = { gefs: 'GEFS (NOAA)', ifs: 'IFS ENS (ECMWF)', aifs: 'AIFS ENS (ECMWF, IA)' };
  const FAMS = () => (IX.ens && IX.ens.familles) || [{ id: 'gefs', nom: 'GEFS', n: IX.ens.membres, debut: 0 }], UNI = () => FAMS().length > 1;
  const EUR = () => { const e = FAMS().filter(f => f.id !== 'gefs').map(f => f.nom); return e.join(' et '); };
  const QUI = () => UNI() ? `${IX.ens.membres} versions des modèles américain et européen${FAMS().filter(f => f.id !== 'gefs').length > 1 ? 's' : ''}` : `${IX.ens.membres} versions du modèle américain GEFS`;
  const KINDS = {
    pluie: { t: 'Pluie', u: 'mm', q: s => `plus de ${s} mm de pluie (ou de neige fondue) en 24 h`, i: 'linear-gradient(135deg,#2E84D6,#2FB2DE 55%,#6ED664)', moy: 'cumul moyen', f: x => fr1(x / 10) + ' mm' },
    neige: { t: 'Neige', u: 'cm', q: s => `plus de ${s} cm de neige en 24 h`, i: 'linear-gradient(135deg,#6A30F0,#B7A2FF 60%,#FFFFFF)', moy: 'neige moyenne', f: x => fr1(x / 10) + ' cm' },
    rafales: { t: 'Rafales', u: 'km/h', q: s => `des rafales de plus de ${s} km/h en 24 h`, i: 'linear-gradient(135deg,#F2C84B,#F09C3C 55%,#EC583C)', moy: 'rafale moyenne', f: x => Math.round(x) + ' km/h' } };
  const PAN = { t: 'Panache', i: 'linear-gradient(180deg,#0C1522,#1D3346)' };
  const fr1 = n => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(/^-/, '−'), sg = n => (n < 0 ? '−' : '') + Math.abs(n);
  const FMT = new Map(), paris = (ms, o) => { const k = JSON.stringify(o); let f = FMT.get(k); if (!f) FMT.set(k, f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o })); return f.format(new Date(ms)); };   // formats gardés (en créer un coûte cher, plusieurs fois par seconde pendant la lecture)
  // run de l'ensemble, comme la vignette des autres modèles (pages/modeles.js) : « GEFS · run 06 h », « run mer. 06 h » quand il n'est pas du jour ; en entier au survol
  const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], p2 = h => String(h).padStart(2, '0');
  const auj = () => { const o = {}; for (const x of new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now())) o[x.type] = x.value; return `${o.year}-${o.month}-${o.day}`; };
  const runC = ms => { const d = new Date(ms); return `run ${d.toISOString().slice(0, 10) !== auj() ? JS[d.getUTCDay()] + ' ' : ''}${p2(d.getUTCHours())} h`; };
  const runL = ms => `run de ${p2(new Date(ms).getUTCHours())} h UTC (${paris(ms, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris) du ${paris(ms, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI, iy = y => (2 * Math.atan(Math.exp(y * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI;
  const lit = () => { try { return JSON.parse(localStorage.getItem('emb-modeles-ens')) || {}; } catch { return {}; } };
  const garde = () => { try { localStorage.setItem('emb-modeles-ens', JSON.stringify({ k: S.on ? S.k : null, s: S.s })); } catch { } };
  const L0 = lit(), S = { on: false, k: KINDS[L0.k] || L0.k === 'panache' ? L0.k : 'pluie', s: { pluie: 10, neige: 1, rafales: 70, ...(L0.s || {}) }, e: 0, pt: null, play: 0 };
  let IX, FD, VQ = '', fini = false, VB = [0, 0, 1, 1], raf = 0, fermeP = null, tPrec = 0, finT = 0, vf = .4, preA = -1, GLX = null;
  const PARIS = { id: 'paris', nom: 'Paris', la: 48.857, lo: 2.352, src: 'defaut' }, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const cherche = () => (villeAuto ? villeAuto() : Promise.resolve(ville())).then(v => v && v.la != null ? v : PARIS, () => ville() || PARIS);
  const CHEV = '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const VAL = {}, VS = {}, PANC = {};
  const lay = $('ensl'), grp = $('ensw'), bts = $('ens');
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'click']) lay.addEventListener(t, e => e.stopPropagation());   // la carte du modèle, dessous, ne réagit pas
  const el = (n, a = {}, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const run = () => Date.parse(IX.run);
  // temps des cartes en heures (S.t), continu comme sur les autres cartes : a = dernière échéance <= t, b = la suivante, u = part de l'intervalle (12 h)
  const AB = t => { const E = IX.echeances, n = E.length; let a = 0; while (a < n - 2 && E[a + 1] <= t + 1e-6) a++; const b = Math.min(n - 1, a + 1); return [a, b, b > a ? Math.max(0, Math.min(1, (t - E[a]) / (E[b] - E[a]))) : 0]; };
  // VS : les mêmes valeurs, gardées sous la main une fois arrivées (lecture image par image sans attente)
  const val = (k, h) => { const q = k + h; return VAL[q] || (VAL[q] = fetch(`${BASE}val_${IX.ens.prefixes[k]}_h${String(h).padStart(2, '0')}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => (VS[q] = new Int16Array(b))).catch(e => { delete VAL[q]; throw e; })); };

  // ---------- boutons du panneau ----------
  function boutons() {
    const v = S.v;
    bts.innerHTML = Object.entries(KINDS).map(([k, K]) => `<button type="button" data-k="${k}" aria-pressed="${S.on && S.k === k}"><i style="background:${K.i}"></i><strong>${K.t}</strong></button>`).join('')
      + `<button type="button" data-k="panache" aria-pressed="${S.on && S.k === 'panache'}"><i class="mo-ens-pi" style="background:${PAN.i}"><svg viewBox="0 0 36 36" aria-hidden="true">${[0, 1, 2, 3, 4].map(j => `<path d="M3 ${18 + j} C10 ${15 + j},14 ${20 - j * 2},20 ${16 + j * 2} S30 ${10 + j * 4},34 ${8 + j * 5}" fill="none" stroke="${j === 2 ? '#FFD66B' : '#7FB0E0'}" stroke-width="${j === 2 ? 1.8 : 1}" opacity="${j === 2 ? 1 : .7}"/>`).join('')}</svg></i><strong>Panache${v ? ' · ' + esc(v.nom) : ''}</strong></button>`;
  }
  bts.onclick = e => { const b = e.target.closest('button[data-k]'); if (b) ouvre(b.dataset.k); };

  // ---------- calque ----------
  function ouvre(k) {
    if (!IX) return; if (k) S.k = k; S.on = true; S.pt = null; garde(); boutons(); signale(true); lay.hidden = false;
    lay.className = 'mo-ens' + (S.k === 'panache' ? ' mo-ens-pan' : ''); S.k === 'panache' ? panache() : carte();
  }
  function ferme() { if (fermeP) fermeP(); if (!S.on) return; S.on = false; lecture(false); garde(); lay.hidden = true; lay.innerHTML = ''; boutons(); }

  // ---------- carte de probabilité ----------
  function carte() {
    const K = KINDS[S.k], seuils = IX.ens.seuils[S.k];
    if (!seuils.includes(S.s[S.k])) S.s[S.k] = seuils[1];
    lay.innerHTML = `<svg data-r="ens-svg" role="img" aria-label="Carte de probabilité"></svg>
      <div class="pn mo-ens-hd"><strong data-r="ens-t"></strong><span data-r="ens-d"></span>
        <div class="mo-ens-sl" role="group" aria-label="Seuil">${seuils.map(s => `<button type="button" data-s="${s}" aria-pressed="${s === S.s[S.k]}">${s} ${K.u}</button>`).join('')}</div></div>
      <div class="pn lg mo-lgd mo-ens-lg" data-r="ens-lg"></div><div class="pn mo-pt" data-r="ens-pt" hidden></div>
      <div class="pn lec mo-lec mo-ens-lec"><button type="button" class="play" data-r="ens-play" aria-label="Lecture"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path data-r="ens-pi" d="M5 3l10 6-10 6z" fill="#fff"/></svg></button>
        <div class="frw"><input class="rng" data-r="ens-rng" type="range" min="${IX.echeances[0]}" max="${IX.echeances[IX.echeances.length - 1]}" step=".25" aria-label="Échéance"/><div class="mo-ens-j" data-r="ens-j" aria-hidden="true"></div></div></div>`;
    const svg = $('ens-svg'), g = el('g', {}, svg);
    el('rect', { x: -4000, y: -4000, width: 9000, height: 9000, fill: '#091621' }, g).dataset.r = 'ens-bg';
    const im = el('image', { x: 0, y: 0, width: IX.W, height: IX.H, preserveAspectRatio: 'none' }, g); im.dataset.r = 'ens-im';   // image toute faite : avant l'arrivée des valeurs, ou sans WebGL 2
    const X = glInit(); if (X) lay.insertBefore(X.cv, svg);   // carte fluide (WebGL) sous les traits de côte et les villes
    const pth = c => { let d = ''; for (let i = 0; i < c.length; i += 2) d += (i ? 'L' : 'M') + c[i] + ' ' + c[i + 1]; return d; };
    el('path', { d: (FD.dep || []).map(pth).join(''), fill: 'none', stroke: 'rgba(198,216,228,.22)', 'stroke-width': .9, 'vector-effect': 'non-scaling-stroke' }, g);
    el('path', { d: FD.cotes.concat(FD.lacs).map(pth).join(''), fill: 'none', stroke: 'rgba(214,228,238,.85)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
    el('path', { d: FD.frontieres.map(pth).join(''), fill: 'none', stroke: 'rgba(214,228,238,.75)', 'stroke-width': 1, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }, g);
    const vg = el('g', {}, svg); vg.dataset.r = 'ens-vil';
    const mk = el('g', { visibility: 'hidden' }, svg); el('circle', { r: 5, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, mk); mk.dataset.r = 'ens-mk';
    cadre(); villes();
    const E = IX.echeances; if (!(S.t >= E[0] && S.t <= E[E.length - 1])) S.t = E[0]; S.tt = null;
    const rg = $('ens-rng'); rg.value = S.t; rg.oninput = () => { const t = +rg.value; if (S.play) lecture(false); S.t = t; precharge(S.t); peint(); };
    $('ens-play').onclick = () => lecture(!S.play); if (S.play) lecture(true);   // autre carte pendant la lecture : elle continue
    lay.querySelector('.mo-ens-sl').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; S.s[S.k] = +b.dataset.s; garde(); lay.querySelectorAll('.mo-ens-sl button').forEach(x => x.setAttribute('aria-pressed', x === b)); maj(); };
    svg.onpointermove = e => { if (e.pointerType === 'mouse') pointe(e); }; svg.onpointerdown = pointe; svg.onpointerleave = e => { if (e.pointerType === 'mouse') { S.pt = null; lit_(); } };
    jours(); maj(); precharge(S.t);
  }
  const sc = () => IX.W / (IX.fenetre[1] - IX.fenetre[0]);
  const px = (lo, la) => [(lo - IX.fenetre[0]) * sc(), (my(IX.fenetre[3]) - my(la)) * sc()];
  function cadre() {
    const svg = $('ens-svg'); if (!svg) return; const w = svg.clientWidth || lay.clientWidth || 1, h = svg.clientHeight || lay.clientHeight || 1, r = w / h;   // la taille du dessin (la carte moins la barre de lecture), pas celle du calque
    const [x0, y0] = px(-5.4, 51.4), [x1, y1] = px(9.9, 41.2), mob = matchMedia('(max-width: 900px)').matches;
    let bw = (x1 - x0) * (mob ? 1.08 : 1), bh = (y1 - y0) * (mob ? 1.12 : 1.1); const cx = (x0 + x1) / 2 + (mob ? 0 : -bw * .02), cy = (y0 + y1) / 2 + (mob ? (y1 - y0) * .02 : 0);
    if (bw / bh < r) bw = bh * r; else bh = bw / r;
    if (bw > IX.W) { bw = IX.W; bh = bw / r; } if (bh > IX.H) { bh = IX.H; bw = bh * r; }   // jamais au-delà de l'image : pas de bande vide au bord ouest sur écran large
    const cl = (c, d, D) => d >= D ? D / 2 : Math.max(d / 2, Math.min(D - d / 2, c));   // la vue reste dans l'image quand elle y tient
    VB = [cl(cx, bw, IX.W) - bw / 2, cl(cy, bh, IX.H) - bh / 2, bw, bh]; svg.setAttribute('viewBox', VB.map(v => v.toFixed(1)).join(' ')); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    dessine();
  }
  function villes() {
    const g = $('ens-vil'); if (!g) return; g.innerHTML = ''; const k = VB[2] / Math.max(1, ($('ens-svg') || lay).clientWidth), v = ville(), fs = 12.5 * k;
    for (const [nom, X, Y, r] of FD.villes || []) { if (r > 1 || (v && nom === v.nom)) continue; el('circle', { cx: X, cy: Y, r: 2.2 * k, fill: '#fff' }, g);
      const t = el('text', { x: X + 5 * k, y: Y + 4 * k, 'font-size': fs, fill: '#fff', stroke: 'rgba(4,18,27,.85)', 'stroke-width': 3 * k, class: 'mo-t' }, g); t.textContent = nom; }
    if (v) { const [X, Y] = px(v.lo, v.la); el('circle', { cx: X, cy: Y, r: 4 * k, fill: '#FFD66B', stroke: '#04121B', 'stroke-width': 1.5 * k }, g);
      const t = el('text', { x: X + 7 * k, y: Y + 4.5 * k, 'font-size': fs * 1.08, 'font-weight': 600, fill: '#FFD66B', stroke: 'rgba(4,18,27,.9)', 'stroke-width': 3 * k, class: 'mo-t' }, g); t.textContent = v.nom; }
  }
  const quand = h => { const f = run() + h * 36e5, d = f - 864e5; return [paris(f, { weekday: 'long', day: 'numeric', month: 'long' }), `du ${paris(d, { weekday: 'short' })} ${paris(d, { hour: '2-digit' }).replace(/\D/g, '')} h au ${paris(f, { weekday: 'short' })} ${paris(f, { hour: '2-digit' }).replace(/\D/g, '')} h`]; };
  function jours() {
    const j = $('ens-j'); if (!j) return; const E = IX.echeances, h0 = E[0], dh = Math.max(1, E[E.length - 1] - h0);
    j.innerHTML = E.map(h => { const f = run() + h * 36e5, hh = +paris(f, { hour: '2-digit' }).replace(/\D/g, ''); return hh < 12 ? `<span style="left:${((h - h0) / dh * 100).toFixed(2)}%">${paris(f, { weekday: 'short' }).replace('.', '')} ${paris(f, { day: 'numeric' })}</span>` : ''; }).join('');
  }
  function maj() {
    if (!S.on || S.k === 'panache') return; const K = KINDS[S.k], s = S.s[S.k];
    $('ens-t').textContent = `Chance de ${K.q(s)}`; S.tt = null;
    const P = IX.ens.paliers, C = IX.ens.couleurs, n = P.length, nk = (IX.ens.membres_carte || {})[S.k] || IX.ens.membres;
    $('ens-lg').innerHTML = `<span class="mo-dp">Chance (part des ${nk} versions)</span><div class="mo-gb"><div><span class="mo-gr" style="background:linear-gradient(90deg,${C.map((c, i) => `${c} ${(i / n * 100).toFixed(1)}% ${((i + 1) / n * 100).toFixed(1)}%`).join(',')})"></span>
      <span class="mo-tk">${[10, 30, 50, 70, 90].map(p => `<span style="left:${((P.indexOf(p)) / n * 100).toFixed(1)}%;transform:translateX(-50%)">${p}</span>`).join('')}</span></div><span class="mo-u">%</span></div>
      <p class="mo-nt">Sous 10 % : rien de coloré. ${S.k === 'neige' ? 'Neige estimée : pluie du modèle quand il la donne en neige, 1 mm ≈ 0,6 à 1,5 cm selon le froid. ' : S.k === 'rafales' ? `Rafales lues toutes les 6 h : un coup de vent bref entre deux peut manquer.${UNI() && nk < IX.ens.membres ? ' AIFS ENS ne donne pas de rafales.' : ''} ` : ''}${UNI() ? `Modèles américain GEFS (NOAA) et européens ${EUR()} (ECMWF)` : 'Modèle américain GEFS (NOAA)'}, maille de 50 km : le relief y est lissé.</p>`;
    peint();
  }
  function pointe(e) {
    const svg = $('ens-svg'), m = svg.getScreenCTM(); if (!m) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const lo = IX.fenetre[0] + p.x / sc(), la = iy(my(IX.fenetre[3]) - p.y / sc());
    if (lo < IX.fenetre[0] || lo > IX.fenetre[1] || la < IX.fenetre[2] || la > IX.fenetre[3]) { S.pt = null; lit_(); return; }
    S.pt = { lo, la, x: p.x, y: p.y }; lit_();
  }
  // valeur au survol : mêmes valeurs que la carte, lissées de la même façon (bilinéaire entre les cases de 0,25°, puis mêlées entre les deux échéances voisines)
  function lit_() {
    const b = $('ens-pt'), mk = $('ens-mk'); if (!b) return; if (!S.pt) { b.hidden = true; mk.setAttribute('visibility', 'hidden'); return; }
    const k0 = S.k, pt = S.pt, E = IX.echeances, [ia, ib, u] = AB(S.t), A = VS[k0 + E[ia]], B = VS[k0 + E[ib]];
    if (!A || !B) { Promise.all([val(k0, E[ia]), val(k0, E[ib])]).then(() => { if (!fini && S.pt === pt && S.k === k0) lit_(); }).catch(() => { b.hidden = true; }); return; }
    const { pas, nlat, nlon } = IX.valeurs, n = nlat * nlon, gi = Math.max(0, Math.min(nlat - 1, (IX.fenetre[3] - pt.la) / pas)), gj = Math.max(0, Math.min(nlon - 1, (pt.lo - IX.fenetre[0]) / pas));
    const i0 = Math.min(nlat - 2, Math.floor(gi)), j0 = Math.min(nlon - 2, Math.floor(gj)), fi = gi - i0, fj = gj - j0, q0 = i0 * nlon + j0;
    const bil = (V, r) => { const o = r * n + q0; return (V[o] * (1 - fj) + V[o + 1] * fj) * (1 - fi) + (V[o + nlon] * (1 - fj) + V[o + nlon + 1] * fj) * fi; };
    const x = r => bil(A, r) * (1 - u) + bil(B, r) * u, K = KINDS[k0], sl = IX.ens.seuils[k0];
    const ht = sl.map((s, r) => `<div class="${s === S.s[k0] ? 'on' : ''}"><span>Plus de ${s} ${K.u}</span><b>${Math.round(x(r))} %</b></div>`).join('') + `<div><span>${K.moy}</span><b>${K.f(x(3))}</b></div><div><span>version la plus forte</span><b>${K.f(x(4))}</b></div>`;
    if (b.innerHTML !== ht) b.innerHTML = ht;
    b.hidden = false; const svg = $('ens-svg'), r = svg.getBoundingClientRect(), m = svg.getScreenCTM(), s = new DOMPoint(pt.x, pt.y).matrixTransform(m), L = s.x - r.left, Tp = s.y - r.top;
    b.style.left = (L + 16 + b.offsetWidth > r.width - 8 ? L - 16 - b.offsetWidth : L + 16) + 'px'; b.style.top = Math.max(8, Math.min(r.height - b.offsetHeight - 60, Tp - b.offsetHeight / 2)) + 'px'; b.style.bottom = 'auto';
    mk.setAttribute('transform', `translate(${pt.x} ${pt.y})`); mk.setAttribute('visibility', 'visible');
  }

  // ---------- lecture : la même horloge que les autres cartes (pages/modeles.js : VIT heures par seconde × vitesse choisie, à chaque image de l'écran) ----------
  const VIT = () => 2 * (root.__vitesse ? root.__vitesse() : 1.6);   // ×2 (choix de Raph, 16/12) : GEFS n'a qu'une échéance toutes les 12 h, un passage dure ainsi autant qu'un passage de 6 h sur les autres cartes
  const pret = i => !!VS[S.k + IX.echeances[i]];
  // chargement des valeurs autour de t (l'échéance d'avant, les deux voisines, les deux d'après) ; à l'arrêt, la carte se redessine quand elles arrivent
  function precharge(t) {
    if (!IX || S.k === 'panache') return; const E = IX.echeances, [a] = AB(t), k0 = S.k;
    for (let i = Math.max(0, a - 1); i <= Math.min(E.length - 1, a + 3); i++) val(k0, E[i]).then(() => { if (!fini && S.on && S.k === k0 && !S.play) { const [x, y] = AB(S.t); if (i === x || i === y) peint(); } }).catch(() => { });
  }
  function boucle(nw) {   // avance au rythme des autres cartes ; si l'échéance suivante n'est pas encore là, on attend au lieu de sauter ; à la fin, petite pause puis retour au début
    if (!S.play || fini || !S.on || S.k === 'panache') return; raf = requestAnimationFrame(boucle); const dt = Math.min(80, nw - (tPrec || nw)) / 1000; tPrec = nw;
    const E = IX.echeances, z = E[E.length - 1];
    if (S.t >= z - 1e-6) { finT += dt; if (finT > 1.1) { finT = 0; S.t = E[0]; precharge(S.t); peint(); } return; }
    const [a, b] = AB(S.t); if (a !== preA) { preA = a; precharge(S.t); }
    const cible = pret(Math.min(E.length - 1, b + 1)) ? 1 : .3; vf += (cible - vf) * Math.min(1, dt * 3);   // ralentit si l'échéance d'après n'est pas encore là
    const nt = Math.min(z, S.t + dt * VIT() * vf), [na, nb] = AB(nt); if (pret(na) && pret(nb)) { S.t = nt; peint(); } else vf = 0;   // attente : repart en douceur
  }
  function lecture(on) {
    S.play = on ? 1 : 0; cancelAnimationFrame(raf); tPrec = 0; finT = 0; vf = .4; preA = -1; const pi = $('ens-pi'); if (pi) pi.setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z');
    if (!IX || S.t == null) return; const E = IX.echeances;
    if (!on) { S.t = Math.round(S.t * 4) / 4; peint(); return; }   // à l'arrêt : au quart d'heure, comme les autres cartes
    if (S.t >= E[E.length - 1] - 1e-6) S.t = E[0]; precharge(S.t); raf = requestAnimationFrame(boucle);
  }

  // ---------- une image : carte (WebGL), date, curseur et valeur au survol ----------
  function peint() {
    if (!S.on || S.k === 'panache' || !IX || !$('ens-svg')) return; const E = IX.echeances, [a, b, u] = AB(S.t), ok = dessine(), im = $('ens-im'), bg = $('ens-bg');
    const vis = ok ? 'hidden' : 'visible'; if (im.getAttribute('visibility') !== vis) { im.setAttribute('visibility', vis); bg.setAttribute('visibility', vis); }
    if (!ok) { const hr = `${BASE}${IX.ens.prefixes[S.k]}${S.s[S.k]}_h${String(E[u < .5 ? a : b]).padStart(2, '0')}.webp${VQ}`; if (im.getAttribute('href') !== hr) im.setAttribute('href', hr); }   // sans WebGL : l'image toute faite la plus proche
    const h = Math.round(S.t); if (S.tt !== h) { S.tt = h; const [jour, per] = quand(h);   // 24 h qui finissent à l'heure affichée (entre deux échéances : mélange des deux fenêtres voisines)
      $('ens-d').innerHTML = `${jour[0].toUpperCase() + jour.slice(1)} · ${per} · <span class="mo-ck">${UNI() ? 'Ensembles' : 'GEFS'} · ${runC(run())}</span>`; $('ens-d').parentNode.title = `Heure de Paris. ${UNI() ? 'Ensembles GEFS et ' + EUR() : 'GEFS'} : ${runL(run())}.`; }
    const rg = $('ens-rng'); if (document.activeElement !== rg || S.play) rg.value = S.t; rg.style.setProperty('--p', ((S.t - E[0]) / Math.max(1, E[E.length - 1] - E[0]) * 100).toFixed(2) + '%');
    lit_();
  }
  // probabilités (0-100 %, valeurs de val_*.bin, grille 0,25°) lues case par case, lissées en bilinéaire, mêlées entre les échéances a et b (u),
  // puis coloriées en paliers de 10 % nets sur le fond terre et mer : le même calcul que les images toutes faites (outils/cartes_ensembles.py), à chaque image de l'écran
  const FS = `#version 300 es
precision highp float; uniform sampler2D A, B, TR; uniform float u, r, k, sc, d; uniform vec2 off, dim, C, gn; uniform vec4 vb, fen; uniform vec3 pal[10]; out vec4 o;
const float PI = 3.14159265;
float P(sampler2D T, ivec2 ij){ ij = clamp(ij, ivec2(0), ivec2(gn) - 1); vec4 s = texelFetch(T, ij, 0); return floor((r < .5 ? s.r : r < 1.5 ? s.g : s.b) * 255. + .5); }
float bil(sampler2D T, vec2 g){ vec2 b = floor(g), f = g - b; ivec2 i = ivec2(b); return mix(mix(P(T, i), P(T, i + ivec2(1, 0)), f.x), mix(P(T, i + ivec2(0, 1)), P(T, i + ivec2(1, 1)), f.x), f.y); }
void main(){ vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y) / d, m = vb.xy + (p - off) / k, q = m / dim;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) { o = vec4(9., 22., 33., 255.) / 255.; return; }
  float lon = fen.x + m.x / sc, lat = (2. * atan(exp((fen.w - m.y / sc) * PI / 180.)) - PI / 2.) * 180. / PI;
  vec2 g = vec2((lon - fen.x) / fen.z, (fen.y - lat) / fen.z);
  float v = mix(bil(A, g), bil(B, g), u), e = max(fwidth(v) * .6, 1e-3);
  vec3 fo = mix(vec3(9., 22., 33.), vec3(27., 43., 56.), texture(TR, q).b) / 255., c = fo;
  for (int i = 0; i < 10; i++) { float s = 10. * float(i + 1); c = mix(c, mix(fo, pal[i], .86), smoothstep(s - e, s + e, v)); }   // paliers nets, bord adouci sur un pixel
  o = vec4(c, 1.); }`;
  function glInit() {
    if (GLX !== null) return GLX; GLX = false;
    const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
    let g = null; try { g = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false }); } catch { } if (!g) return GLX;
    try {
      const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
      const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }')); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS));
      g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); g.useProgram(p);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      const U = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const a = g.getActiveUniform(p, i); U[a.name.replace(/\[0\]$/, '')] = g.getUniformLocation(p, a.name); }
      ['A', 'B', 'TR'].forEach((x, i) => g.uniform1i(U[x], i));
      GLX = { cv, g, U, tex: new Map(), TR: null };
      const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (fini) return; const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); filtre(g, g.LINEAR); GLX.TR = t; peint(); }; im.src = 'img/modeles-terrain.webp';   // canal B : terre (fond des images toutes faites)
    } catch (e) { console.warn('probabilités : WebGL', e); GLX = false; }
    return GLX;
  }
  const filtre = (g, f) => { g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, f); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, f); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); };
  // une échéance → texture (rouge, vert, bleu : probabilités des seuils 1, 2, 3), faite une fois
  function texE(k, h) {
    const X = GLX, q = k + h; if (X.tex.has(q)) return X.tex.get(q); const V = VS[q]; if (!V) return null;
    const { nlat, nlon } = IX.valeurs, n = nlat * nlon, D = new Uint8Array(n * 4), g = X.g;
    for (let i = 0; i < n; i++) { D[i * 4] = Math.max(0, Math.min(100, V[i])); D[i * 4 + 1] = Math.max(0, Math.min(100, V[n + i])); D[i * 4 + 2] = Math.max(0, Math.min(100, V[2 * n + i])); D[i * 4 + 3] = 255; }
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, nlon, nlat, 0, g.RGBA, g.UNSIGNED_BYTE, D); filtre(g, g.NEAREST);
    X.tex.set(q, t); return t;
  }
  function dessine() {
    const X = GLX, svg = $('ens-svg'); if (!X || !X.TR || !S.on || S.k === 'panache' || !svg || !X.cv.isConnected) return false;
    const E = IX.echeances, [a, b, u] = AB(S.t), ta = texE(S.k, E[a]), tb = texE(S.k, E[b]); if (!ta || !tb) return false;
    const w = svg.clientWidth, h = svg.clientHeight; if (!w || !h) return false;
    const g = X.g, U = X.U, cv = X.cv, d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d), k = Math.min(w / VB[2], h / VB[3]);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } if (cv.style.width !== w + 'px' || cv.style.height !== h + 'px') { cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    g.viewport(0, 0, W, H); [ta, tb, X.TR].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
    if (X.pal !== IX.ens.couleurs) { X.pal = IX.ens.couleurs; g.uniform3fv(U.pal, new Float32Array(X.pal.flatMap(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)))); }
    g.uniform1f(U.u, u); g.uniform1f(U.r, Math.max(0, IX.ens.seuils[S.k].indexOf(S.s[S.k]))); g.uniform1f(U.k, k); g.uniform1f(U.sc, sc()); g.uniform1f(U.d, W / w);
    g.uniform2f(U.off, (w - VB[2] * k) / 2, (h - VB[3] * k) / 2); g.uniform2f(U.dim, IX.W, IX.H); g.uniform2f(U.C, W, H); g.uniform2f(U.gn, IX.valeurs.nlon, IX.valeurs.nlat);
    g.uniform4f(U.vb, VB[0], VB[1], VB[2], VB[3]); g.uniform4f(U.fen, IX.fenetre[0], IX.fenetre[3], IX.valeurs.pas, my(IX.fenetre[3]));
    g.drawArrays(g.TRIANGLES, 0, 3); root.__ensImages = (root.__ensImages || 0) + 1; return true;
  }

  // ---------- panache ----------
  const PANP = (la, lo) => { const P = IX.panache, fi = (P.nord - la) / P.pas, fj = (lo - P.ouest) / P.pas; return { fi, fj, ok: fi >= 0 && fj >= 0 && fi <= P.ny - 1 && fj <= P.nx - 1 }; };
  const panF = (i, j) => { const q = i + '_' + j; return PANC[q] || (PANC[q] = fetch(`${BASE}panache/${q}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(() => null)); };
  async function donneesPan(la, lo) {
    const P = IX.panache, { fi, fj } = PANP(la, lo), i0 = Math.max(0, Math.min(P.ny - 2, Math.floor(fi))), j0 = Math.max(0, Math.min(P.nx - 2, Math.floor(fj))), a = Math.max(0, Math.min(1, fi - i0)), b = Math.max(0, Math.min(1, fj - j0));
    const C = [[i0, j0, (1 - a) * (1 - b)], [i0, j0 + 1, (1 - a) * b], [i0 + 1, j0, a * (1 - b)], [i0 + 1, j0 + 1, a * b]], F = await Promise.all(C.map(([i, j]) => panF(i, j)));
    const M = P.membres, Ns = P.echeances.length, out = [0, 1, 2].map(() => Array.from({ length: M }, () => new Float32Array(Ns)));
    for (let c = 0; c < 3; c++) for (let m = 0; m < M; m++) for (let s = 0; s < Ns; s++) { let v = 0, w = 0; C.forEach(([, , ww], k) => { const A = F[k]; if (!A || ww === 0) return; const x = A[(c * M + m) * Ns + s]; if (x !== P.manquant) { v += x * ww; w += ww; } }); out[c][m][s] = w > 0 ? v / w * P.echelle : NaN; }
    return out;
  }
  async function panache() {
    if (fermeP) fermeP(); const v = S.v, P = IX.panache; S.pan = null;   // ville pas encore trouvée (position, adresse IP) : en-tête sans nom, le panache vient avec elle
    lay.innerHTML = `<div class="mo-ens-ph"><div class="mo-ens-lieu"><strong>Panache ·</strong>${!v ? '<strong class="mo-ens-vn">…</strong>' : recherche ? `<button type="button" class="mo-ens-ville" data-r="ens-ville" aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(v.nom)}, changer de lieu" title="Changer de lieu"><span>${esc(v.nom)}</span>${CHEV}</button>
      <div class="mo-ens-pop" data-r="ens-pop" role="dialog" aria-label="Choisir un lieu" hidden><div data-r="ens-find"></div></div>` : `<strong class="mo-ens-vn">${esc(v.nom)}</strong>`}</div><span>${QUI()} jusqu’à ${Math.round(P.echeances[P.echeances.length - 1] / 24)} jours</span>
      <span class="mo-ens-cle">${UNI() ? FAMS().map(f => `<span style="white-space:nowrap;margin-right:6px"><b style="border-top-color:${FCOL[f.id] || '#7FB0E0'};margin-right:6px"></b>${FNOM[f.id] || f.nom}</span>`).join('') + '<span style="white-space:nowrap"><b class="a" style="margin-right:6px"></b>moyenne</span>' : '<b class="m"></b>chaque version<b class="c"></b>version de contrôle<b class="a"></b>moyenne'}</span></div><div class="mo-ens-pc" data-r="ens-pc"><p class="mo-wait">Chargement…</p></div>`;
    if (!v) return; branche();
    if (!PANP(v.la, v.lo).ok) { $('ens-pc').innerHTML = `<p class="mo-wait">${esc(v.nom)} est hors de la zone des panaches (France et Corse).</p>`; return; }
    const D = await donneesPan(v.la, v.lo); if (fini || !S.on || S.k !== 'panache' || S.v !== v) return; S.pan = { v, D }; dessinePan();
  }
  // le nom ouvre la recherche de lieu du site ; ailleurs (clic, Échap sur le champ vide) elle se referme
  function branche() {
    const bt = $('ens-ville'), pop = $('ens-pop'); if (!bt || !pop) return; let off = null;
    const dehors = e => { if (!pop.contains(e.target) && !bt.contains(e.target)) ferme_(); };
    const ferme_ = rend => { if (pop.hidden) return; fermeP = null; document.removeEventListener('pointerdown', dehors, true); if (off) { off(); off = null; } pop.hidden = true; bt.setAttribute('aria-expanded', 'false'); if (rend) bt.focus(); };
    const ouvre_ = () => { pop.hidden = false; bt.setAttribute('aria-expanded', 'true'); fermeP = ferme_; document.addEventListener('pointerdown', dehors, true);
      off = recherche($('ens-find'), w => { S.v = { ...w, src: 'choisie' }; boutons(); panache(); }, { zone: 'modeles', depuis: 'modeles', rid: 'res-ens' });
      const i = pop.querySelector('input'); if (i) i.focus(); };
    bt.onclick = () => pop.hidden ? ouvre_() : ferme_(true);
    pop.onkeydown = e => { if (e.key === 'Escape' && !e.target.value) ferme_(true); };
  }
  function dessinePan() {
    const box = $('ens-pc'); if (!box || !S.pan) return; const { D } = S.pan, P = IX.panache, E = P.echeances, M = P.membres, W = box.clientWidth, Hh = box.clientHeight, mob = W < 600;
    const ml = mob ? 34 : 44, mr = mob ? 10 : 18, x0 = ml, x1 = W - mr, X = s => x0 + (E[s] - E[0]) / (E[E.length - 1] - E[0]) * (x1 - x0);
    const pans = [['T 850 hPa (vers 1 500 m)', 0, .38, '°C'], ['T à 2 m (relief du modèle)', 1, .3, '°C'], ['Pluie par 6 h, moyenne', 2, .22, 'mm']];
    const gap = 30, top0 = 24, haut = Hh - top0 - 22 - gap * 2; let y = top0; const out = [];
    const COLM = [], ORD = []; for (const f of FAMS()) for (let k = 0; k < f.n; k++) COLM[f.debut + k] = FCOL[f.id] || '#7FB0E0';
    FAMS().flatMap(f => Array.from({ length: f.n }, (_, k) => [f.debut + k, (k + .5) / f.n])).sort((a, b) => a[1] - b[1]).forEach(([m]) => { if (m < M) ORD.push(m); });
    const r = run(), moy = (c, s) => { let a = 0, n = 0; for (let m = 0; m < M; m++) { const x = D[c][m][s]; if (!isNaN(x)) { a += x; n++; } } return n ? a / n : NaN; };
    // fonds jour / nuit : bandes des jours alternées et étiquettes
    let jr = ''; const j0 = new Date(r + E[0] * 36e5);
    for (let d = 0; d < 18; d++) { const m0 = Date.parse(paris(j0.getTime() + d * 864e5, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-') + 'T00:00:00+01:00'), a = (m0 - r) / 36e5, b = a + 24;
      const xa = Math.max(x0, x0 + (a - E[0]) / (E[E.length - 1] - E[0]) * (x1 - x0)), xb = Math.min(x1, x0 + (b - E[0]) / (E[E.length - 1] - E[0]) * (x1 - x0)); if (xb <= xa + 2) continue;
      if (d % 2) jr += `<rect x="${xa.toFixed(1)}" y="0" width="${(xb - xa).toFixed(1)}" height="${Hh - 20}" fill="rgba(255,255,255,.035)"/>`;
      if (xb - xa > (mob ? 16 : 26)) jr += `<text x="${((xa + xb) / 2).toFixed(1)}" y="${Hh - 6}" text-anchor="middle" class="mo-ens-ax">${mob ? paris(m0 + 12 * 36e5, { day: 'numeric' }) : paris(m0 + 12 * 36e5, { weekday: 'short', day: 'numeric' }).replace('.', '')}</text>`; }
    for (const [tt, c, f, u] of pans) {
      const h = haut * f / .9, yy = y; y += h + gap; let lo = Infinity, hi = -Infinity;
      for (let m = 0; m < M; m++) for (let s = 0; s < E.length; s++) { const x = c === 2 ? moy(2, s) : D[c][m][s]; if (!isNaN(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }
      if (c === 2) { lo = 0; hi = Math.max(2, Math.ceil(hi + .2)); } else { lo = Math.floor(lo / 5) * 5; hi = Math.ceil(hi / 5) * 5; if (hi - lo < 10) hi = lo + 10; }
      const Y = v => yy + h - (v - lo) / (hi - lo) * h; let s_ = `<text x="${x0}" y="${yy - 7}" class="mo-ens-tt">${tt}</text>`;
      const pasT = c === 2 ? (hi > 8 ? 4 : hi > 4 ? 2 : 1) : (hi - lo > 30 ? 10 : 5);
      for (let t = Math.ceil(lo / pasT) * pasT; t <= hi + 1e-6; t += pasT) s_ += `<line x1="${x0}" x2="${x1}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" stroke="${t === 0 && c < 2 ? 'rgba(130,190,255,.7)' : 'rgba(255,255,255,.1)'}" stroke-width="${t === 0 && c < 2 ? 1.2 : 1}"/><text x="${x0 - 6}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="mo-ens-ax">${sg(t)}</text>`;
      s_ += `<text x="${x0 - 6}" y="${yy - 7}" text-anchor="end" class="mo-ens-ax">${u}</text>`;
      if (c === 2) { const bw = Math.max(1.5, (x1 - x0) / E.length - (mob ? 1 : 2)); for (let s = 0; s < E.length; s++) { const v = moy(2, s); if (!(v > .05)) continue; let n = 0, k = 0; for (let m = 0; m < M; m++) { const x = D[2][m][s]; if (!isNaN(x)) { k++; if (x >= 1) n++; } }
        s_ += `<rect x="${(X(s) - bw).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(0) - Y(v)).toFixed(1)}" fill="#3D8BFF" opacity="${(.35 + .65 * (k ? n / k : 0)).toFixed(2)}"/>`; } }
      else { const ln = m => { let d = '', up = false; for (let s = 0; s < E.length; s++) { const v = m < 0 ? moy(c, s) : D[c][m][s]; if (isNaN(v)) { up = false; continue; } d += (up ? 'L' : 'M') + X(s).toFixed(1) + ' ' + Y(v).toFixed(1); up = true; } return d; };
        if (UNI()) { for (const m of ORD) s_ += `<path d="${ln(m)}" fill="none" stroke="${COLM[m]}" stroke-width="1" opacity=".38"/>`; }   // familles mêlées (pas une couleur par-dessus les autres)
        else { for (let m = 1; m < M; m++) s_ += `<path d="${ln(m)}" fill="none" stroke="#7FB0E0" stroke-width="1" opacity=".45"/>`; s_ += `<path d="${ln(0)}" fill="none" stroke="#fff" stroke-width="1.4"/>`; }
        s_ += `<path d="${ln(-1)}" fill="none" stroke="#FFD66B" stroke-width="2.6"/>`; }
      out.push(s_);
    }
    box.innerHTML = `<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Panache des versions du modèle">${jr}${out.join('')}<line data-r="ens-cur" x1="0" x2="0" y1="0" y2="${Hh - 20}" stroke="rgba(255,255,255,.55)" visibility="hidden"/></svg><div class="pn mo-pt" data-r="ens-ppt" hidden></div>`;
    const sv = box.querySelector('svg'), cur = $('ens-cur'), bt = $('ens-ppt');
    const montre = e => { const rr = sv.getBoundingClientRect(), xx = e.clientX - rr.left; if (xx < x0 - 4 || xx > x1 + 4) return cache(); let s = 0, dm = 1e9; for (let k = 0; k < E.length; k++) { const d = Math.abs(X(k) - xx); if (d < dm) { dm = d; s = k; } }
      const f = r + E[s] * 36e5, st = c => { const v = []; for (let m = 0; m < M; m++) if (!isNaN(D[c][m][s])) v.push(D[c][m][s]); v.sort((a, b) => a - b); return v; }, t8 = st(0), t2 = st(1), pl = st(2);
      const pc = v => v.length ? `${fr1(v.reduce((a, b) => a + b, 0) / v.length)}` : '–', ext = v => v.length ? `${fr1(v[0])} à ${fr1(v[v.length - 1])}` : '–';
      bt.innerHTML = `<strong class="mo-dp">${paris(f, { weekday: 'long', day: 'numeric', month: 'short' })} · ${paris(f, { hour: '2-digit' }).replace(/\D/g, '')} h</strong><div><span>T 850 moyenne</span><b>${pc(t8)} °C</b></div><div><span>de</span><b>${ext(t8)} °C</b></div><div><span>T 2 m moyenne</span><b>${pc(t2)} °C</b></div><div><span>de</span><b>${ext(t2)} °C</b></div><div><span>Pluie 6 h moyenne</span><b>${pc(pl)} mm</b></div><div><span>plus de 1 mm</span><b>${pl.length ? Math.round(pl.filter(x => x >= 1).length / pl.length * 100) : '–'} %</b></div>`;
      bt.hidden = false; cur.setAttribute('x1', X(s)); cur.setAttribute('x2', X(s)); cur.setAttribute('visibility', 'visible');
      const L = X(s); bt.style.left = (L + 14 + bt.offsetWidth > W - 6 ? L - 14 - bt.offsetWidth : L + 14) + 'px'; bt.style.top = '6px'; bt.style.bottom = 'auto'; };
    const cache = () => { bt.hidden = true; cur.setAttribute('visibility', 'hidden'); };
    sv.onpointermove = e => montre(e); sv.onpointerdown = e => montre(e); sv.onpointerleave = e => { if (e.pointerType === 'mouse') cache(); };
    root.__ensPan = x => montre({ clientX: sv.getBoundingClientRect().left + x0 + x * (x1 - x0) });   // essais : curseur à une position (0 à 1)
  }

  // ---------- démarrage ----------
  const ro = new ResizeObserver(() => { if (!S.on) return; if (S.k === 'panache') dessinePan(); else { cadre(); villes(); lit_(); } });
  // ville du site trouvée, ou changée ailleurs (accueil : position arrivée, ville devinée, choix) : le panache la suit
  const prend = v => { if (fini || (S.v && S.v.id === v.id)) return; S.v = v; if (!IX) return; boutons(); if (S.on && S.k === 'panache') panache(); };
  const surVille = () => setTimeout(() => { if (!fini) cherche().then(prend); }, 0);
  addEventListener('emb-ville', surVille); cherche().then(prend);
  // index : la réunion (ens/) si elle n'a pas plus de 12 h de retard sur GEFS seul (gefs/), sinon GEFS seul
  const ixF = m => fetch(DM + m + '/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const ixC = Promise.all([ixF('ens'), ixF('gefs')]).then(([e, g]) => { const ok = x => x && x.run && x.ens && x.panache;
    if (ok(e) && (!ok(g) || Date.parse(g.run) - Date.parse(e.run) <= 12 * 36e5)) { BASE = DM + 'ens/'; return e; } if (ok(g)) { BASE = DM + 'gefs/'; return g; } throw new Error('index'); });
  Promise.all([ixC, fetch('img/modeles-fond.json').then(r => r.json())]).then(([ix, fd]) => {
    if (fini) return; IX = ix; FD = fd; VQ = '?v=' + IX.run.replace(/\D/g, ''); grp.hidden = false;
    root.__ensInfo = UNI() ? { court: 'GEFS + ECMWF', option: 'Ensembles', titre: `Ensembles américain GEFS et européens ${EUR()} : ${IX.ens.membres} versions, pour les probabilités` }
      : { court: 'GEFS', option: 'Ensemble GEFS', titre: `Ensemble américain GEFS : ${IX.ens.membres} versions du même modèle, pour les probabilités` };
    const en = $('ens-n'), ex = $('ens-ex'); if (en) en.textContent = ` · ${IX.ens.membres} versions`;
    if (ex) ex.textContent = UNI() ? `Modèles américain (GEFS) et européens (${EUR()}) : chacun lancé des dizaines de fois avec de petites différences, ${IX.ens.membres} versions en tout. La couleur dit la chance que ça arrive.`
      : `Ensemble américain GEFS : le même modèle lancé ${IX.ens.membres} fois avec de petites différences. La couleur dit la chance que ça arrive.`;
    boutons(); ro.observe(lay); if (root.__ensPret) root.__ensPret();
    const src = $('ens-src'); if (src) src.innerHTML = `Probabilités et panaches : ${UNI() ? `${IX.ens.membres} versions des modèles américain GEFS (NOAA, domaine public) et européens ${EUR()} (Source : ECMWF, licence CC BY 4.0, données modifiées)` : `${IX.ens.membres} versions du modèle américain GEFS (NOAA, domaine public)`}, run du ${paris(run(), { day: 'numeric', month: 'long' })} à ${String(new Date(run()).getUTCHours()).padStart(2, '0')} UTC, maille 0,5°.`;
    if (L0.k) ouvre(L0.k);
  }).catch(() => { grp.hidden = true; });
  return { ouvre, ferme, actif: () => S.on, fin: () => { fini = true; if (fermeP) fermeP(); removeEventListener('emb-ville', surVille); lecture(false); ro.disconnect(); if (GLX) { const x = GLX.g.getExtension('WEBGL_lose_context'); x && x.loseContext(); } } };
};
