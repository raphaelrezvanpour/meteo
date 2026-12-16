// Page Cartes des modèles : groupe « Probabilités » (ensemble GEFS de la NOAA, 31 versions du modèle américain) et panache de la ville choisie.
// Données : d/modeles/gefs/ (outils/cartes_ensembles.py, job gefs de cartes-modeles.yml) — index.json, <carte><seuil>_hXX.webp,
// val_<carte>_hXX.bin (int16, grille 0,25° : P seuil 1, 2, 3 en %, moyenne, maximum), panache/<i>_<j>.bin (int16 [t850, t2m, pluie 6 h][membre][échéance]).
// Branché par pages/modeles.js : window.EMB_ENS({ root, ville, villeAuto, recherche, actif }) -> { ouvre, ferme, actif } ; tout est dessiné dans le calque [data-r="ensl"] posé sur la carte.
// Ville du panache : celle du site, dans l'ordre de l'accueil (EMB.villeAuto : ville courante ou dernière consultée, favoris, position déjà autorisée,
// ville devinée par l'adresse IP), Paris en dernier recours ; suivie quand elle change (événement emb-ville). Le nom, avec un chevron, ouvre la recherche
// de lieu du site (EMB.rechercheLieu) : le lieu choisi devient la ville du site et le panache se redessine, sans changer de page.
// Panaches : grille de 0,5° sur la France et la Corse (index.json panache : nord, ouest, ny, nx), valeurs du lieu interpolées entre les 4 points voisins.
window.EMB_ENS = ({ root, ville, villeAuto, recherche, actif: signale }) => {
  const $ = k => root.querySelector(`[data-r="${k}"]`), NS = 'http://www.w3.org/2000/svg', BASE = (window.DATA_BASE || '') + 'd/modeles/gefs/';
  const KINDS = {
    pluie: { t: 'Pluie', u: 'mm', q: s => `plus de ${s} mm de pluie (ou de neige fondue) en 24 h`, i: 'linear-gradient(135deg,#2E84D6,#2FB2DE 55%,#6ED664)', moy: 'cumul moyen', f: x => fr1(x / 10) + ' mm' },
    neige: { t: 'Neige', u: 'cm', q: s => `plus de ${s} cm de neige en 24 h`, i: 'linear-gradient(135deg,#6A30F0,#B7A2FF 60%,#FFFFFF)', moy: 'neige moyenne', f: x => fr1(x / 10) + ' cm' },
    rafales: { t: 'Rafales', u: 'km/h', q: s => `des rafales de plus de ${s} km/h en 24 h`, i: 'linear-gradient(135deg,#F2C84B,#F09C3C 55%,#EC583C)', moy: 'rafale moyenne', f: x => Math.round(x) + ' km/h' } };
  const PAN = { t: 'Panache', i: 'linear-gradient(180deg,#0C1522,#1D3346)' };
  const fr1 = n => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(/^-/, '−'), sg = n => (n < 0 ? '−' : '') + Math.abs(n);
  const paris = (ms, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(ms));
  // run de l'ensemble, comme la vignette des autres modèles (pages/modeles.js) : « GEFS · run 06 h », « run mer. 06 h » quand il n'est pas du jour ; en entier au survol
  const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], p2 = h => String(h).padStart(2, '0');
  const auj = () => { const o = {}; for (const x of new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now())) o[x.type] = x.value; return `${o.year}-${o.month}-${o.day}`; };
  const runC = ms => { const d = new Date(ms); return `run ${d.toISOString().slice(0, 10) !== auj() ? JS[d.getUTCDay()] + ' ' : ''}${p2(d.getUTCHours())} h`; };
  const runL = ms => `run de ${p2(new Date(ms).getUTCHours())} h UTC (${paris(ms, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris) du ${paris(ms, { weekday: 'long', day: 'numeric', month: 'long' })}`;
  const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI, iy = y => (2 * Math.atan(Math.exp(y * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI;
  const lit = () => { try { return JSON.parse(localStorage.getItem('emb-modeles-ens')) || {}; } catch { return {}; } };
  const garde = () => { try { localStorage.setItem('emb-modeles-ens', JSON.stringify({ k: S.on ? S.k : null, s: S.s })); } catch { } };
  const L0 = lit(), S = { on: false, k: KINDS[L0.k] || L0.k === 'panache' ? L0.k : 'pluie', s: { pluie: 10, neige: 1, rafales: 70, ...(L0.s || {}) }, e: 0, pt: null, play: 0 };
  let IX, FD, VQ = '', fini = false, VB = [0, 0, 1, 1], raf = 0, fermeP = null;
  const PARIS = { id: 'paris', nom: 'Paris', la: 48.857, lo: 2.352, src: 'defaut' }, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const cherche = () => (villeAuto ? villeAuto() : Promise.resolve(ville())).then(v => v && v.la != null ? v : PARIS, () => ville() || PARIS);
  const CHEV = '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const VAL = {}, PANC = {};
  const lay = $('ensl'), grp = $('ensw'), bts = $('ens');
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'click']) lay.addEventListener(t, e => e.stopPropagation());   // la carte du modèle, dessous, ne réagit pas
  const el = (n, a = {}, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const run = () => Date.parse(IX.run), T = () => IX.echeances[S.e];
  const val = (k, h) => { const q = k + h; return VAL[q] || (VAL[q] = fetch(`${BASE}val_${IX.ens.prefixes[k]}_h${String(h).padStart(2, '0')}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(e => { delete VAL[q]; throw e; })); };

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
        <div class="frw"><input class="rng" data-r="ens-rng" type="range" min="0" max="${IX.echeances.length - 1}" step="1" aria-label="Échéance"/><div class="mo-ens-j" data-r="ens-j" aria-hidden="true"></div></div></div>`;
    const svg = $('ens-svg'), g = el('g', {}, svg);
    el('rect', { x: -4000, y: -4000, width: 9000, height: 9000, fill: '#091621' }, g);
    const im = el('image', { x: 0, y: 0, width: IX.W, height: IX.H, preserveAspectRatio: 'none' }, g); im.dataset.r = 'ens-im';
    const pth = c => { let d = ''; for (let i = 0; i < c.length; i += 2) d += (i ? 'L' : 'M') + c[i] + ' ' + c[i + 1]; return d; };
    el('path', { d: (FD.dep || []).map(pth).join(''), fill: 'none', stroke: 'rgba(198,216,228,.22)', 'stroke-width': .9, 'vector-effect': 'non-scaling-stroke' }, g);
    el('path', { d: FD.cotes.concat(FD.lacs).map(pth).join(''), fill: 'none', stroke: 'rgba(214,228,238,.85)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
    el('path', { d: FD.frontieres.map(pth).join(''), fill: 'none', stroke: 'rgba(214,228,238,.75)', 'stroke-width': 1, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }, g);
    const vg = el('g', {}, svg); vg.dataset.r = 'ens-vil';
    const mk = el('g', { visibility: 'hidden' }, svg); el('circle', { r: 5, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, mk); mk.dataset.r = 'ens-mk';
    cadre(); villes();
    const rg = $('ens-rng'); rg.value = S.e; rg.oninput = () => { lecture(false); S.e = +rg.value; maj(); };
    $('ens-play').onclick = () => lecture(!S.play);
    lay.querySelector('.mo-ens-sl').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; S.s[S.k] = +b.dataset.s; garde(); lay.querySelectorAll('.mo-ens-sl button').forEach(x => x.setAttribute('aria-pressed', x === b)); maj(); };
    svg.onpointermove = e => { if (e.pointerType === 'mouse') pointe(e); }; svg.onpointerdown = pointe; svg.onpointerleave = e => { if (e.pointerType === 'mouse') { S.pt = null; lit_(); } };
    jours(); maj();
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
    const j = $('ens-j'); if (!j) return; const n = IX.echeances.length - 1;
    j.innerHTML = IX.echeances.map((h, i) => { const f = run() + h * 36e5, hh = +paris(f, { hour: '2-digit' }).replace(/\D/g, ''); return hh < 12 ? `<span style="left:${(i / n * 100).toFixed(2)}%">${paris(f, { weekday: 'short' }).replace('.', '')} ${paris(f, { day: 'numeric' })}</span>` : ''; }).join('');
  }
  function maj() {
    if (!S.on || S.k === 'panache') return; const K = KINDS[S.k], h = T(), s = S.s[S.k], pre = IX.ens.prefixes[S.k], [jour, per] = quand(h);
    $('ens-im').setAttribute('href', `${BASE}${pre}${s}_h${String(h).padStart(2, '0')}.webp${VQ}`);
    $('ens-t').textContent = `Chance de ${K.q(s)}`; $('ens-d').innerHTML = `${jour[0].toUpperCase() + jour.slice(1)} · ${per} · <span class="mo-ck">GEFS · ${runC(run())}</span>`; $('ens-d').parentNode.title = `Heure de Paris. GEFS : ${runL(run())}.`;
    const rg = $('ens-rng'); rg.value = S.e; rg.style.setProperty('--p', (S.e / (IX.echeances.length - 1) * 100).toFixed(1) + '%');
    const P = IX.ens.paliers, C = IX.ens.couleurs, n = P.length;
    $('ens-lg').innerHTML = `<span class="mo-dp">Chance (part des ${IX.ens.membres} versions)</span><div class="mo-gb"><div><span class="mo-gr" style="background:linear-gradient(90deg,${C.map((c, i) => `${c} ${(i / n * 100).toFixed(1)}% ${((i + 1) / n * 100).toFixed(1)}%`).join(',')})"></span>
      <span class="mo-tk">${[10, 30, 50, 70, 90].map(p => `<span style="left:${((P.indexOf(p)) / n * 100).toFixed(1)}%;transform:translateX(-50%)">${p}</span>`).join('')}</span></div><span class="mo-u">%</span></div>
      <p class="mo-nt">Sous 10 % : rien de coloré. ${S.k === 'neige' ? 'Neige estimée : pluie du modèle quand il la donne en neige, 1 mm ≈ 0,6 à 1,5 cm selon le froid. ' : S.k === 'rafales' ? 'Rafales lues toutes les 6 h : un coup de vent bref entre deux peut manquer. ' : ''}Modèle américain GEFS (NOAA), maille de 50 km : le relief y est lissé.</p>`;
    // préchargement des voisines
    for (const d of [1, 2, -1]) { const e = S.e + d; if (e >= 0 && e < IX.echeances.length) { const i = new Image(); i.src = `${BASE}${pre}${s}_h${String(IX.echeances[e]).padStart(2, '0')}.webp${VQ}`; } }
    lit_();
  }
  function pointe(e) {
    const svg = $('ens-svg'), m = svg.getScreenCTM(); if (!m) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const lo = IX.fenetre[0] + p.x / sc(), la = iy(my(IX.fenetre[3]) - p.y / sc());
    if (lo < IX.fenetre[0] || lo > IX.fenetre[1] || la < IX.fenetre[2] || la > IX.fenetre[3]) { S.pt = null; lit_(); return; }
    S.pt = { lo, la, x: p.x, y: p.y }; lit_();
  }
  function lit_() {
    const b = $('ens-pt'), mk = $('ens-mk'); if (!b) return; if (!S.pt) { b.hidden = true; mk.setAttribute('visibility', 'hidden'); return; }
    const k0 = S.k, h = T(), pt = S.pt;
    val(k0, h).then(V => {
      if (fini || S.pt !== pt || S.k !== k0 || T() !== h) return; const { pas, nlat, nlon } = IX.valeurs, i = Math.round((IX.fenetre[3] - pt.la) / pas), j = Math.round((pt.lo - IX.fenetre[0]) / pas);
      if (i < 0 || j < 0 || i >= nlat || j >= nlon) return; const n = nlat * nlon, q = i * nlon + j, x = r => V[r * n + q], K = KINDS[k0], sl = IX.ens.seuils[k0];
      b.innerHTML = sl.map((s, r) => `<div class="${s === S.s[k0] ? 'on' : ''}"><span>Plus de ${s} ${K.u}</span><b>${x(r)} %</b></div>`).join('') + `<div><span>${K.moy}</span><b>${K.f(x(3))}</b></div><div><span>version la plus forte</span><b>${K.f(x(4))}</b></div>`;
      b.hidden = false; const svg = $('ens-svg'), r = svg.getBoundingClientRect(), m = svg.getScreenCTM(), s = new DOMPoint(pt.x, pt.y).matrixTransform(m), L = s.x - r.left, Tp = s.y - r.top;
      b.style.left = (L + 16 + b.offsetWidth > r.width - 8 ? L - 16 - b.offsetWidth : L + 16) + 'px'; b.style.top = Math.max(8, Math.min(r.height - b.offsetHeight - 60, Tp - b.offsetHeight / 2)) + 'px'; b.style.bottom = 'auto';
      mk.setAttribute('transform', `translate(${pt.x} ${pt.y})`); mk.setAttribute('visibility', 'visible');
    }).catch(() => { b.hidden = true; });
  }
  function lecture(on) {
    S.play = on ? 1 : 0; clearTimeout(raf); const pi = $('ens-pi'); if (pi) pi.setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z');
    if (!on) return; const pas = () => { if (!S.play || fini) return; S.e = (S.e + 1) % IX.echeances.length; maj(); raf = setTimeout(pas, 900); }; raf = setTimeout(pas, 600);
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
      <div class="mo-ens-pop" data-r="ens-pop" role="dialog" aria-label="Choisir un lieu" hidden><div data-r="ens-find"></div></div>` : `<strong class="mo-ens-vn">${esc(v.nom)}</strong>`}</div><span>${IX.ens.membres} versions du modèle américain GEFS jusqu’à ${Math.round(P.echeances[P.echeances.length - 1] / 24)} jours</span>
      <span class="mo-ens-cle"><b class="m"></b>chaque version<b class="c"></b>version de contrôle<b class="a"></b>moyenne</span></div><div class="mo-ens-pc" data-r="ens-pc"><p class="mo-wait">Chargement…</p></div>`;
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
        for (let m = 1; m < M; m++) s_ += `<path d="${ln(m)}" fill="none" stroke="#7FB0E0" stroke-width="1" opacity=".45"/>`;
        s_ += `<path d="${ln(0)}" fill="none" stroke="#fff" stroke-width="1.4"/><path d="${ln(-1)}" fill="none" stroke="#FFD66B" stroke-width="2.6"/>`; }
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
  Promise.all([fetch(BASE + 'index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), fetch('img/modeles-fond.json').then(r => r.json())]).then(([ix, fd]) => {
    if (fini) return; IX = ix; FD = fd; VQ = '?v=' + IX.run.replace(/\D/g, ''); grp.hidden = false; boutons(); ro.observe(lay); if (root.__ensPret) root.__ensPret();
    const src = $('ens-src'); if (src) src.innerHTML = `Probabilités et panaches : ${IX.ens.membres} versions du modèle américain GEFS (NOAA, domaine public), run du ${paris(run(), { day: 'numeric', month: 'long' })} à ${String(new Date(run()).getUTCHours()).padStart(2, '0')} UTC, maille 0,5°.`;
    if (L0.k) ouvre(L0.k);
  }).catch(() => { grp.hidden = true; });
  return { ouvre, ferme, actif: () => S.on, fin: () => { fini = true; if (fermeP) fermeP(); removeEventListener('emb-ville', surVille); lecture(false); ro.disconnect(); } };
};
