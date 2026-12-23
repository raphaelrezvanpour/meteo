// Page Montagne et ski (#montagne), pour ceux qui veulent skier : où il y a de la neige, quelles stations sont ouvertes et à quel point, où trouver le soleil.
// Disposition B (comme Cyclones, Banquise, Enneigement) : grande carte des massifs français qu'on déplace et qu'on zoome, titre et réponse posés dessus,
// fiche à droite (tiroir sur mobile), puis des sections : la journée en chiffres, où trouver le soleil, trouver une station, risque d'avalanche, Comprendre.
// Données :
//   - d/skiradar.json (outils/skiradar.py) : stations de ski, hauteurs de neige, pistes et remontées ouvertes DÉCLARÉES par les stations, domaine skiable,
//     relayés par skiradar.fr (attribution et lien vers la fiche obligatoires) ;
//   - d/neige/jour.json « carte_fr » (outils/neige_monde.py, carte_france) : épaisseur de neige estimée par les modèles DWD ICON-D2 / ICON-EU sur relief ;
//     « carte_fr.avenir » (neige_fraiche) : neige fraîche prévue, cumulée jusqu'à J+1 … J+7 (ICON-D2, ICON-EU, IFS ramenés au relief), couche « Neige à venir » ;
//     « carte_fr.soleil » (soleil_montagne) : heures de soleil J+1 … J+7 sur le relief (ICON-D2, ICON-EU, IFS ; mer de nuages par massif), couche « Soleil » ;
//   - d/neige/montagnes.json : hauteurs MESURÉES (Météo-France, SLF) ;
//   - d/montagne.json + d/bra.json (app.js, E.mont) : prévisions des 43 stations suivies (AROME, IFS), mer de nuages, bulletins d'avalanche.
// Aucun chiffre n'est fabriqué ici : une donnée absente s'affiche « non publié » ou « données indisponibles ».
// L'ancienne page (MontAccueil, app.js) reste le repli si ce fichier ne se charge pas ; les pages des stations (#montagne-<id>) ne changent pas.
(window.EMB_PAGES = window.EMB_PAGES || {}).montagne = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, paris, useMob, StChiffres, StBloc, StComp } = E, M = E.mont || {};
  const ok = v => v != null && v !== '' && isFinite(v);
  const NBm = z => String(Math.round(z)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  const mT = v => ok(v) ? `${NBm(v)}${NB}m` : '—', cmT = v => ok(v) ? `${Math.round(v)}${NB}cm` : '—';
  const dkm = (a, b, c, d) => { const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dC = iso => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; };
  const hP = t => { const p = paris(t); return `${p.h}${NB}h${String(new Date(t).getUTCMinutes()).padStart(2, '0')}`; };
  const quand = t => { const p = paris(t), a = paris(Date.now()), hier = paris(Date.now() - 864e5); return p.k === a.k ? `aujourd’hui à ${hP(t)}` : p.k === hier.k ? `hier à ${hP(t)}` : `le ${dC(new Date(t).toISOString())} à ${hP(t)}`; };
  const MAJ1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  // ---- échelle de l'épaisseur (cm → couleur) : la même que le calcul (outils/neige_monde.py, EP_STOPS) et la page Enneigement
  // palette « A » (choix de Raph, 16/12) : couleurs de « Neige au sol » des Cartes des modèles, en classes franches (une couleur de sa valeur à la suivante),
  // neige mince en bleus francs (jamais plus claire que les classes du milieu : plus de liseré pâle au bord de la neige), puis violets, roses, orange,
  // jaune, 200 cm crème, 300 cm et plus blanc. Version progressive (choix de Raph, 17/12) : 16 classes, bleus → violets → mauves jusqu'à 100 cm, puis vieux rose, saumon, pêche, crème et blanc pour les grosses couches. Mêmes classes dans le calcul (outils/neige_monde.py, EP_STOPS, vue d'ensemble) et la page Enneigement.
  const EPS = [[1, '#2B6CB8'], [2, '#2E74D0'], [5, '#3A6CEC'], [10, '#4A62E8'], [20, '#5A5CEA'], [30, '#6E5AE8'], [40, '#8556E2'], [50, '#9C54D8'], [60, '#B356C8'], [75, '#C860B4'], [100, '#DB729F'], [125, '#EA8C8C'], [150, '#F3A982'], [200, '#F8CC9E'], [250, '#FCE6C8'], [300, '#FFFFFF']], EPK = true;   // EPK : classes franches
  const coulEp = cm => { if (EPK) { let c = EPS[0][1]; for (const [v, k] of EPS) if (cm >= v) c = k; return c; }
    const x = Math.log(cl(cm, 1, 400)); let i = 0; while (i < EPS.length - 2 && x > Math.log(EPS[i + 1][0])) i++; const a = Math.log(EPS[i][0]), b = Math.log(EPS[i + 1][0]), f = cl((x - a) / (b - a), 0, 1), A = [1, 3, 5].map(k => parseInt(EPS[i][1].slice(k, k + 2), 16)), B = [1, 3, 5].map(k => parseInt(EPS[i + 1][1].slice(k, k + 2), 16)); return `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * f)).join(',')})`; };
  const fgEp = cm => { const c = coulEp(cm), h = k => parseInt(c.slice(k, k + 2), 16) / 255; return .2126 * h(1) + .7152 * h(3) + .0722 * h(5) < .5 ? '#fff' : '#13224A'; };   // texte des pastilles : blanc sur les couleurs sombres
  const GRAD = `linear-gradient(90deg,${EPS.map(([v, c]) => `${c} ${(Math.log(v) / Math.log(400) * 100).toFixed(1)}%`).join(',')})`;
  // légende : l'échelle continue (sans réglage) ; en classes franches, une case égale par classe, la même largeur que l'échelle continue (la barre du bas
  // ne s'allonge pas), les valeurs 1 · 10 · 50 · 100 · 300+ sous leur case (toutes dans la description pour les lecteurs d'écran)
  const Barre = () => EPK ? html`<span class="mt-eb mt-ebk" aria-label=${`Échelle de l’épaisseur de neige, en classes : ${EPS.map(e => e[0]).join(', ')} cm et plus`}><i>${EPS.map(([, c]) => html`<u style=${`background:${c}`}></u>`)}</i><span>${EPS.map(([v], k) => html`<b style="font-weight:500">${k === EPS.length - 1 ? v + '+' : [1, 10, 50, 100].includes(v) ? v : ''}</b>`)}</span></span>`
    : html`<span class="mt-eb" aria-label="Échelle de l’épaisseur de neige, de 1 cm à 400 cm et plus"><i style=${`background:${GRAD}`}></i><span>${[1, 10, 50, 100, 400].map(v => html`<b style="font-weight:500">${v === 400 ? '400+' : v}</b>`)}</span></span>`;
  // neige à venir (cm sur 3 jours) : violets, comme l'ancienne page et les pages des stations
  const ccol = v => v >= 30 ? '#3F249A' : v >= 15 ? '#5B3FC4' : v >= 8 ? '#8B74E0' : v >= 3 ? '#B9AAF0' : v >= 1 ? '#DDD5F8' : '#EEF1F5';
  const clair = c => !['#3F249A', '#5B3FC4', '#8B74E0', '#6F5FC8', '#8E6BE3', '#B072E6'].includes(c);
  // neige fraîche prévue (couche « Neige à venir » quand la carte la donne) : paliers en cm, mêmes couleurs que le calcul (outils/neige_monde.py, NF_STOPS)
  const NFS = [[1, '#6F5FC8'], [5, '#8E6BE3'], [10, '#B072E6'], [20, '#D27AD3'], [30, '#EC86B4'], [50, '#FBAE9F'], [80, '#FFE6CF']];
  const coulNF = v => { let c = null; for (const [x, k] of NFS) if (v >= x) c = k; return c || '#EEF1F5'; };
  // soleil prévu (couche « Soleil » quand la carte la donne) : part du jour au soleil (0 à 1) → couleur, du gris au doré, mêmes paliers que le calcul (outils/neige_monde.py, SOL_STOPS)
  const SOLS = [[0, '#4B5568'], [.2, '#737986'], [.4, '#A89E7E'], [.6, '#D8B85A'], [.8, '#F3C83F'], [1, '#FFE066']];
  const coulSO = f => { f = cl(f, 0, 1); let i = 0; while (i < SOLS.length - 2 && f > SOLS[i + 1][0]) i++; const [a, A] = SOLS[i], [b, B] = SOLS[i + 1], t = (f - a) / (b - a), h = (c, k) => parseInt(c.slice(k, k + 2), 16);
    return '#' + [1, 3, 5].map(k => Math.round(h(A, k) + (h(B, k) - h(A, k)) * t).toString(16).padStart(2, '0')).join(''); };
  const GRADS = `linear-gradient(90deg,${SOLS.map(([v, c]) => `${c} ${v * 100}%`).join(',')})`;
  const JSEM = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  // minuit (heure de Paris) à la fin du jour iso (AAAA-MM-JJ), en ms
  const finJ = iso => { const [y, m, d] = iso.split('-').map(Number), u = Date.UTC(y, m - 1, d + 1); let h = 1; try { h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(u)); } catch (e) { /* vieux navigateur : heure d'hiver */ } return u - (h > 12 ? h - 24 : h) * 36e5; };
  const jSem = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  // pistes par couleur (vertes, bleues, rouges, noires)
  const NIV = [['vertes', '#2FA35B'], ['bleues', '#1E6FD9'], ['rouges', '#E5413A'], ['noires', '#141B24']];
  const MASSIF = { 'alpes-du-nord': 'Alpes du Nord', 'alpes-du-sud': 'Alpes du Sud', pyrenees: 'Pyrénées', 'massif-central': 'Massif central', jura: 'Jura', vosges: 'Vosges', corse: 'Corse' };
  // grandes villes, repères discrets pour se situer : 1 = vue d'ensemble, 2 = carte un peu agrandie, 3 = bien agrandie
  const VILLES = [['Lyon', 45.764, 4.836, 1], ['Grenoble', 45.188, 5.724, 1], ['Genève', 46.204, 6.143, 1], ['Toulouse', 43.605, 1.444, 1], ['Marseille', 43.296, 5.370, 1], ['Nice', 43.710, 7.262, 1], ['Clermont-Ferrand', 45.778, 3.087, 1], ['Strasbourg', 48.573, 7.752, 1], ['Montpellier', 43.611, 3.877, 1], ['Dijon', 47.322, 5.041, 1],
    ['Chambéry', 45.564, 5.918, 2], ['Annecy', 45.899, 6.129, 2], ['Gap', 44.559, 6.079, 2], ['Pau', 43.295, -0.371, 2], ['Perpignan', 42.699, 2.895, 2], ['Besançon', 47.238, 6.024, 2], ['Colmar', 48.079, 7.358, 2], ['Mulhouse', 47.750, 7.336, 2], ['Ajaccio', 41.919, 8.738, 2], ['Bastia', 42.697, 9.451, 2], ['Valence', 44.933, 4.892, 2], ['Lausanne', 46.520, 6.633, 2], ['Tarbes', 43.233, 0.078, 2], ['Bayonne', 43.493, -1.475, 2], ['Turin', 45.070, 7.687, 2], ['Saint-Étienne', 45.440, 4.387, 2], ['Avignon', 43.949, 4.806, 2], ['Sion', 46.233, 7.360, 2],
    ['Albertville', 45.676, 6.392, 3], ['Briançon', 44.897, 6.635, 3], ['Sallanches', 45.936, 6.631, 3], ['Thonon-les-Bains', 46.371, 6.479, 3], ['Annemasse', 46.193, 6.234, 3], ['Le Bourg-d’Oisans', 45.055, 6.030, 3], ['Saint-Jean-de-Maurienne', 45.277, 6.346, 3], ['Moûtiers', 45.485, 6.531, 3], ['Embrun', 44.565, 6.495, 3], ['Barcelonnette', 44.387, 6.652, 3], ['Digne-les-Bains', 44.093, 6.236, 3], ['Voiron', 45.364, 5.589, 3], ['Die', 44.753, 5.370, 3], ['Sisteron', 44.195, 5.944, 3],
    ['Lourdes', 43.095, -0.046, 3], ['Bagnères-de-Bigorre', 43.065, 0.150, 3], ['Oloron-Sainte-Marie', 43.194, -0.607, 3], ['Saint-Gaudens', 43.108, 0.723, 3], ['Foix', 42.965, 1.607, 3], ['Prades', 42.617, 2.422, 3], ['Andorre-la-Vieille', 42.507, 1.522, 3], ['Pontarlier', 46.904, 6.355, 3], ['Saint-Claude', 46.387, 5.864, 3], ['Oyonnax', 46.256, 5.655, 3], ['Belfort', 47.638, 6.863, 3], ['Épinal', 48.172, 6.450, 3], ['Gérardmer', 48.073, 6.878, 3], ['Saint-Dié-des-Vosges', 48.285, 6.949, 3],
    ['Aurillac', 44.926, 2.444, 3], ['Le Puy-en-Velay', 45.043, 3.885, 3], ['Issoire', 45.544, 3.249, 3], ['Martigny', 46.102, 7.073, 3], ['Aoste', 45.737, 7.320, 3], ['Neuchâtel', 46.990, 6.931, 3], ['Fribourg', 46.806, 7.162, 3], ['Corte', 42.306, 9.150, 3], ['Porto-Vecchio', 41.591, 9.279, 3]];
  const REG = [['Alpes du Nord', 45.75, 6.45], ['Alpes du Sud', 44.35, 6.55], ['Pyrénées', 42.75, 0.6], ['Massif central', 45.25, 2.75], ['Jura', 46.75, 6.05], ['Vosges', 48.05, 6.9], ['Corse', 42.15, 9.1]];

  // ---- état d'une station (SkiRadar : compteurs publiés par la station elle-même ; absent = « non relevé », jamais « fermé »)
  const H48 = 48 * 36e5;
  const etat = s => { if (!s.rl || s.st == null && s.po == null) return 'nc'; if (Date.now() - Date.parse(s.rl) > H48) return 'nc';
    if (s.st === 'ferme' || (s.po === 0 && s.pt)) return 'ferme'; if (s.st === 'ouvert') return 'ouvert'; if (s.st === 'partiel' || s.po > 0) return 'partiel'; return 'inconnu'; };
  const pct = s => s.po != null && s.pt ? s.po / s.pt : null;
  const ouv = s => ['ouvert', 'partiel'].includes(etat(s));
  const ETAT = { ouvert: 'Ouverte', partiel: 'Ouverte en partie', ferme: 'Fermée', inconnu: 'État non publié', nc: 'Pas de bulletin récent' };
  const coulEt = s => { const e = etat(s), p = pct(s); return e === 'ferme' ? '#9AA3B2' : e === 'ouvert' || (e === 'partiel' && p != null && p >= .6) ? '#2FA35B' : e === 'partiel' && p != null && p >= .25 ? '#A8CC3A' : e === 'partiel' ? '#F2A33A' : null; };
  const srcH = s => s.src === 'bulletin-station' ? `bulletin de la station${s.ed ? ` (${s.ed})` : ''}` : s.src === 'anmsm' ? `déclaration de la station à l’ANMSM${s.ed ? ` (${String(s.ed).toLowerCase()})` : ''}` : s.src === 'meteo-france-nivo' ? `poste Météo-France ${s.po2 || ''}${ok(s.pz) ? ` (${mT(s.pz)})` : ''}` : 'déclaration de la station';

  // ---- carte : même Mercator que le calcul (outils/neige_monde.py, FR_BOX) ; boîte par défaut si la carte manque (repères seuls)
  const BOX0 = [-2.1, 41.3, 9.9, 49.0], myR = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360));
  const proj = B => { const yN = myR(B[3]), yS = myR(B[1]); return (la, lo) => [(lo - B[0]) / (B[2] - B[0]), (yN - myR(la)) / (yN - yS)]; };
  const ratioB = B => (myR(B[3]) - myR(B[1])) * 180 / Math.PI / (B[2] - B[0]);   // hauteur / largeur

  // ---- relief net au zoom (16/12, Raph : « on devrait pouvoir plus zoomer, à condition que le fond ne devienne pas pixelisé et flou »)
  // Au-delà du zoom ×2, le fond n'est plus l'image unique de 2 800 px (≈ 340 m par pixel, floue dès ×3) : le navigateur charge, pour la seule zone visible,
  // les tuiles d'altitude Terrain Tiles (format Terrarium, AWS Open Data, licence ouverte ; attribution « Mapzen / Terrain Tiles » dans les crédits)
  // au niveau qui correspond au zoom, calcule l'ombrage (même lumière et mêmes couleurs que le calcul, outils/neige_monde.py) et pose dessus l'épaisseur
  // de neige fine (FR_ep_fin.webp, valeurs sans perte, ≈ 340 m) lissée entre ses points. L'image unique reste dessous : fond immédiat, puis net.
  const TT = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const EP_ST = EPS;   // = EP_STOPS du calcul (classes franches)
  const hx = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const EPL = EP_ST.map(s => EPK ? s[0] : Math.log(s[0])), EPC = EP_ST.map(s => hx(s[1])), TERRE = hx('#3A475F'), MER = hx('#0F2342'), HACH = hx('#8E9AB0');
  const coulFin = (cm, o) => { if (EPK) { let c = EPC[0]; for (let k = 1; k < EPL.length; k++) if (cm >= EPL[k]) c = EPC[k]; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; return; }
    const x = Math.log(Math.min(400, Math.max(1, cm))); let i = 0; while (i < EPL.length - 2 && x > EPL[i + 1]) i++;
    const t = Math.max(0, Math.min(1, (x - EPL[i]) / (EPL[i + 1] - EPL[i]))), a = EPC[i], b = EPC[i + 1]; o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
  // neige à venir et soleil sur le relief net : mêmes couleurs que leurs images (NFS en paliers francs, SOLS en dégradé)
  const NFR = NFS.map(([v, c]) => [v, hx(c)]), coulNFr = cm => { let c = NFR[0][1]; for (const [v, k] of NFR) if (cm >= v) c = k; return c; };
  const SOR = SOLS.map(([v, c]) => [v, hx(c)]), coulSOr = f => { f = Math.max(0, Math.min(1, f)); let i = 0; while (i < SOR.length - 2 && f > SOR[i + 1][0]) i++; const [a, A] = SOR[i], [bb, Bc] = SOR[i + 1], t = (f - a) / (bb - a); return [0, 1, 2].map(k => A[k] + (Bc[k] - A[k]) * t); };
  // ---- relief net hors de la page : tuiles d'altitude décodées et ombrées par 1 à 3 Web Workers (la page reste fluide pendant le calcul) ----
  // Même calcul que couleurTuile (version 'rel' : ombrage et relief local), même marge prise dans les 8 voisines ; l'ombrage s'écrit sans fonctions d'angle
  // (cos(atan t) = 1/√(1+t²), cos(az − atan2(−gx, gy)) = (cos az·gy − sin az·gx)/|g|) : mêmes valeurs, 5 fois moins de calcul. Sans Worker ou OffscreenCanvas
  // (vieux navigateurs), le calcul reste dans la page, comme avant.
  const RW = `const MER = [15, 35, 66], TERRE = [58, 71, 95];
onmessage = async e => { const m = e.data; try {
  if (m.op === 'dec') { const bm = await createImageBitmap(new Blob([m.buf], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); if (bm.close) bm.close();
    const D = g.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = D[i * 4] * 256 + D[i * 4 + 1] + D[i * 4 + 2] / 256 - 32768;
    postMessage({ id: m.id, a }, [a.buffer]); return; }
  if (m.op === 'pal') { const im = async b => { const bm = await createImageBitmap(new Blob([b]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, bm.width, bm.height); };
    const F = await im(m.fond), G = await im(m.grille), w = F.width, h = F.height, O = F.data, V = G.data, P = m.pal, lT = .3 * TERRE[0] + .59 * TERRE[1] + .11 * TERRE[2];
    if (G.width !== w || G.height !== h) throw new Error('tailles');
    for (let q = 0; q < w * h; q++) { const v = V[q * 4]; if (v === 0 || v === 255) continue; const cm = (v / 12) * (v / 12); if (cm < .6) continue; const o = q * 4;
      let c = P[0][1]; for (let k = 1; k < P.length; k++) if (cm >= P[k][0]) c = P[k][1];
      const f = Math.max(.3, Math.min(1.25, (.3 * O[o] + .59 * O[o + 1] + .11 * O[o + 2]) / lT)), t = Math.min(1, (cm - .6) / .8);
      for (let k = 0; k < 3; k++) O[o + k] = O[o + k] + (Math.min(255, c[k] * f) - O[o + k]) * t; }
    const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(F, 0, 0); const b = await c.convertToBlob({ type: 'image/webp', quality: .9 }); postMessage({ id: m.id, b }); return; }
  const { z, x, y, a, V } = m, N = 256 * 2 ** z, laC = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) * 256 / N))) * 180 / Math.PI, mpp = 40075016.7 * Math.cos(laC * Math.PI / 180) / N;
  const kE = 2.2 * Math.pow(Math.min(1, mpp / 340), .2), az = 315 * Math.PI / 180, al = 42 * Math.PI / 180, sA = Math.sin(al), cA = Math.cos(al), ca = Math.cos(az), sa = Math.sin(az);
  const rM = Math.min(96, Math.round(170 / mpp)), M = Math.max(1, rM), L = 256 + 2 * M, E = new Float32Array(L * L);
  for (let j = 0; j < L; j++) { const sj = j - M, ty = sj < 0 ? -1 : sj > 255 ? 1 : 0, lj = sj - ty * 256, cj = Math.min(255, Math.max(0, sj));
    for (let i = 0; i < L; i++) { const si = i - M, tx = si < 0 ? -1 : si > 255 ? 1 : 0, li = si - tx * 256;
      let v; if (!tx && !ty) v = a[lj * 256 + li]; else { const t = V[tx + ',' + ty]; v = t && t !== 'hors' ? t[lj * 256 + li] : a[cj * 256 + Math.min(255, Math.max(0, si))]; }
      E[j * L + i] = v; } }
  let Hm = null; if (rM >= 1) { const L1 = L + 1, S = new Float64Array(L1 * L1); for (let j = 0; j < L; j++) { let rs = 0; for (let i = 0; i < L; i++) { rs += Math.max(0, E[j * L + i]); S[(j + 1) * L1 + i + 1] = S[j * L1 + i + 1] + rs; } }
    Hm = new Float32Array(65536); const n = (2 * rM + 1) * (2 * rM + 1); for (let j = 0; j < 256; j++) { const y0 = j + M - rM, y1 = j + M + rM + 1; for (let i = 0; i < 256; i++) { const x0 = i + M - rM, x1 = i + M + rM + 1;
      Hm[j * 256 + i] = (S[y1 * L1 + x1] - S[y0 * L1 + x1] - S[y1 * L1 + x0] + S[y0 * L1 + x0]) / n; } } }
  const O = new Uint8ClampedArray(262144), RL = new Uint8Array(131072), k2 = cA * kE / sA;
  for (let q = 0; q < 65536; q++) { const h = a[q], o = q * 4; O[o + 3] = 255;
    if (h <= .5) { O[o] = MER[0]; O[o + 1] = MER[1]; O[o + 2] = MER[2]; continue; }
    const j = q >> 8, i = q & 255, qe = (j + M) * L + i + M, hl = E[qe - 1], hr = E[qe + 1], hu = E[qe - L], hd = E[qe + L];
    const gx = (Math.max(hr, 0) - Math.max(hl, 0)) / (2 * mpp), gy = (Math.max(hd, 0) - Math.max(hu, 0)) / (2 * mpp), t = kE * Math.sqrt(gx * gx + gy * gy);
    const sh = Math.max(0, Math.min(2, (1 + k2 * (ca * gy - sa * gx)) / Math.sqrt(1 + t * t))), f = Math.max(.3, Math.min(1.25, .42 + .62 * sh));
    O[o] = TERRE[0] * f; O[o + 1] = TERRE[1] * f; O[o + 2] = TERRE[2] * f;
    RL[q * 2] = Math.max(1, Math.round(f / 1.25 * 255)); RL[q * 2 + 1] = Math.round((Hm ? Math.max(0, Math.min(2.4, 1 + (h - Hm[q]) / 400)) : 1) / 2.4 * 255); }
  postMessage({ id: m.id, o: O, rl: RL }, [O.buffer, RL.buffer]);
} catch (x) { postMessage({ id: m.id, err: String(x && x.message || x) }); } };`;
  const RP = { w: [], n: [], id: 0, cb: new Map(), ok: null, dec: true, calc: new Map(), abo: new Set(), veut: null };
  const rpPool = () => { if (RP.ok === false) return null; if (RP.ok) return RP;
    try { if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('sans worker');
      const u = URL.createObjectURL(new Blob([RW], { type: 'text/javascript' })), n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
      for (let i = 0; i < n; i++) { const w = new Worker(u); w.onmessage = e => { const m = e.data, f = RP.cb.get(m.id); RP.cb.delete(m.id); RP.n[i]--; if (f) f(m); }; RP.w.push(w); RP.n.push(0); }
      RP.ok = true; return RP; } catch (x) { RP.ok = false; return null; } };
  const rpEnvoie = (msg, tr, f) => { let i = 0; for (let k = 1; k < RP.w.length; k++) if (RP.n[k] < RP.n[i]) i = k; const id = ++RP.id; RP.cb.set(id, f); RP.n[i]++; RP.w[i].postMessage(Object.assign(msg, { id }), tr || []); };
  const FIN = { tu: new Map(), co: new Map(), att: 0, file: [] };   // tuiles d'altitude décodées, tuiles coloriées (par version des données), file de chargement
  const coPose = (k, c) => { if (FIN.co.size > 260) { let n = 0; for (const kk of FIN.co.keys()) { FIN.co.delete(kk); if (++n > 80) break; } } FIN.co.set(k, c); };
  // file de chargement : 6 téléchargements à la fois, la tuile la plus proche du centre de la vue d'abord (pr), plus de premier arrivé premier servi
  const suite = () => { if (!FIN.file.length) return; let b = 0; for (let i = 1; i < FIN.file.length; i++) if (FIN.file[i].e.pr < FIN.file[b].e.pr) b = i; FIN.file.splice(b, 1)[0](); };
  const altTuile = (z, x, y, pret, pr = 0) => { const k = z + '/' + x + '/' + y; let e = FIN.tu.get(k);
    if (e) { if (e.a) return e.a; if (pret) e.cb.push(pret); if (pr < e.pr) e.pr = pr; return null; }
    e = { a: null, cb: pret ? [pret] : [], pr }; FIN.tu.set(k, e);
    if (FIN.tu.size > 400) { for (const [kk, v] of FIN.tu) { if (v.a && FIN.tu.size > 300) FIN.tu.delete(kk); } }
    const fin = a => { FIN.att--; suite(); if (!a) FIN.tu.delete(k); else { e.a = a; e.cb.forEach(f => f()); e.cb = []; } relArrivee(z, x, y); };
    const parImage = () => { const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
        const D = g.getImageData(0, 0, 256, 256).data, a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = D[i * 4] * 256 + D[i * 4 + 1] + D[i * 4 + 2] / 256 - 32768; fin(a); } catch (x) { fin(null); } };
      im.onerror = () => fin(null); im.src = TT(z, x, y); };
    const go = () => { FIN.att++;
      if (RP.dec && rpPool()) fetch(TT(z, x, y)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))).then(buf => rpEnvoie({ op: 'dec', buf }, [buf], m => { if (m.err) { RP.dec = false; parImage(); } else fin(m.a); })).catch(() => fin(null));
      else parImage(); };
    go.e = e; go.k = k;
    if (FIN.att < 6) go(); else FIN.file.push(go); return null; };
  // vue quittée : les tuiles pas encore demandées qui ne servent plus sortent de la file (pas de données téléchargées pour rien)
  const garde = K => { FIN.file = FIN.file.filter(g => { if (K.has(g.k)) return true; FIN.tu.delete(g.k); return false; }); };
  // tuile coloriée : ombrage (lumière du nord-ouest, 42° de hauteur, pente exagérée comme le calcul mais moins au fort zoom, où le relief fin est déjà marqué)
  // puis terre / neige / mer ; la neige vient de la grille fine, interpolée entre ses points (bords doux, jamais de marches)
  // altitudes de la tuile avec une marge M prise dans ses 8 voisines déjà décodées (à défaut, le bord de la tuile est répété) : l'ombrage (pente)
  // et la moyenne du voisinage (neige qui suit le relief) se calculent alors de part et d'autre d'un bord de tuile comme au milieu, sans couture
  const altK = (z, x, y) => { const n = 2 ** z; if (y < 0 || y >= n) return 'hors'; const e = FIN.tu.get(z + '/' + (((x % n) + n) % n) + '/' + y); return (e && e.a) || null; };   // 'hors' : au-delà du pôle, rien à attendre
  const nbVoisins = (z, x, y) => { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && altK(z, x + dx, y + dy)) n++; return n; };   // voisines connues (8 : tuile complète)
  const etend = (z, x, y, a, M) => { const L = 256 + 2 * M, E = new Float32Array(L * L), V9 = {};
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) V9[dx + ',' + dy] = altK(z, x + dx, y + dy);
    for (let j = 0; j < L; j++) { const sj = j - M, ty = sj < 0 ? -1 : sj > 255 ? 1 : 0, lj = sj - ty * 256, cj = Math.min(255, Math.max(0, sj));
      for (let i = 0; i < L; i++) { const si = i - M, tx = si < 0 ? -1 : si > 255 ? 1 : 0, li = si - tx * 256;
        let v; if (!tx && !ty) v = a[lj * 256 + li]; else { const t = V9[tx + ',' + ty]; v = t && t !== 'hors' ? t[lj * 256 + li] : a[cj * 256 + Math.min(255, Math.max(0, si))]; }
        E[j * L + i] = v; } }
    return E; };
  const couleurTuile = (z, x, y, G, ver) => { const k = ver + '|' + z + '/' + x + '/' + y, c0 = FIN.co.get(k); if (c0 && (c0.nb === 8 || nbVoisins(z, x, y) <= c0.nb)) return c0;   // recalculée seulement si une voisine de plus est arrivée
    const a = altTuile(z, x, y); if (!a) return null; const nbv = nbVoisins(z, x, y);
    if (FIN.co.size > 260) { let n = 0; for (const kk of FIN.co.keys()) { FIN.co.delete(kk); if (++n > 80) break; } }
    const N = 256 * 2 ** z, c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), I = g.createImageData(256, 256), O = I.data, col = [0, 0, 0], RL = G.k === 'rel' ? new Uint8Array(131072) : null;   // rel : ombrage (0 = mer) et écart au relief moyen, lus par CoucheFin
    const laC = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) * 256 / N))) * 180 / Math.PI, mpp = 40075016.7 * Math.cos(laC * Math.PI / 180) / N;
    const kE = 2.2 * Math.pow(Math.min(1, mpp / 340), .2), az = 315 * Math.PI / 180, al = 42 * Math.PI / 180, sA = Math.sin(al), cA = Math.cos(al);
    const B = G.B, yN = myR(B[3]), yS = myR(B[1]), rM = Math.min(96, Math.round(170 / mpp)), M = Math.max(1, rM), L = 256 + 2 * M, E = etend(z, x, y, a, M);
    let Hm = null; if (rM >= 1) { const L1 = L + 1, S = new Float64Array(L1 * L1); for (let j = 0; j < L; j++) { let rs = 0; for (let i = 0; i < L; i++) { rs += Math.max(0, E[j * L + i]); S[(j + 1) * L1 + i + 1] = S[j * L1 + i + 1] + rs; } }
      // fenêtre entière pour chaque pixel de la tuile (la marge la contient) : même moyenne de part et d'autre d'un bord de tuile
      Hm = new Float32Array(65536); const n = (2 * rM + 1) * (2 * rM + 1); for (let j = 0; j < 256; j++) { const y0 = j + M - rM, y1 = j + M + rM + 1; for (let i = 0; i < 256; i++) { const x0 = i + M - rM, x1 = i + M + rM + 1;
        Hm[j * 256 + i] = (S[y1 * L1 + x1] - S[y0 * L1 + x1] - S[y1 * L1 + x0] + S[y0 * L1 + x0]) / n; } } }
    for (let j = 0; j < 256; j++) {
      const ym = Math.PI * (1 - 2 * (y * 256 + j + .5) / N), gy0 = (yN - ym) / (yN - yS) * G.h - .5;   // ligne de la grille fine (Mercator, comme les tuiles)
      for (let i = 0; i < 256; i++) {
        const q = j * 256 + i, h = a[q], o = q * 4;
        if (h <= .5) { O[o] = MER[0]; O[o + 1] = MER[1]; O[o + 2] = MER[2]; O[o + 3] = 255; continue; }
        const qe = (j + M) * L + i + M, hl = E[qe - 1], hr = E[qe + 1], hu = E[qe - L], hd = E[qe + L];   // voisins pris dans la marge : différence centrée partout, y compris au bord de la tuile
        const gx = (Math.max(hr, 0) - Math.max(hl, 0)) / (2 * mpp), gy = (Math.max(hd, 0) - Math.max(hu, 0)) / (2 * mpp);
        const sl = Math.atan(kE * Math.hypot(gx, gy)), as = Math.atan2(-gx, gy), sh = Math.max(0, Math.min(2, (sA * Math.cos(sl) + cA * Math.sin(sl) * Math.cos(az - as)) / sA));
        const f = Math.max(.3, Math.min(1.25, .42 + .62 * sh));
        // épaisseur : bilinéaire dans la grille fine (codage cm = (v / 12)², 255 sans donnée, 0 mer)
        const lo = (x * 256 + i + .5) / N * 360 - 180, gx0 = (lo - B[0]) / (B[2] - B[0]) * G.w - .5;
        let r = TERRE[0], gg = TERRE[1], b = TERRE[2];
        if (gx0 >= 0 && gy0 >= 0 && gx0 < G.w - 1 && gy0 < G.h - 1) {
          const ix = gx0 | 0, iy = gy0 | 0, fx = gx0 - ix, fy = gy0 - iy, p0 = iy * G.w + ix, A = G.a;
          const v00 = A[p0], v10 = A[p0 + 1], v01 = A[p0 + G.w], v11 = A[p0 + G.w + 1];
          if (G.k === 'so') {   // soleil : part du jour au soleil (v / 250 ; 255 inconnu), dégradé du calcul (SOLS), sur tout le relief
            let sw = 0, sv = 0; const ws = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], vs = [v00, v10, v01, v11];
            for (let q2 = 0; q2 < 4; q2++) if (vs[q2] !== 255) { sw += ws[q2]; sv += ws[q2] * vs[q2]; }
            if (sw > .05) { const c2 = coulSOr(sv / sw / 250); r = c2[0]; gg = c2[1]; b = c2[2]; }
          } else if (G.k === 'nf') {   // neige à venir : cm = (v / 16)², paliers francs (NFS), suit le relief fin comme l'épaisseur
            const v = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
            let cm = (v / 16) * (v / 16); if (cm > 0 && Hm) cm *= Math.max(0, Math.min(2.4, 1 + (h - Hm[q]) / 400));
            if (cm >= .7) { const c2 = coulNFr(cm), t = Math.min(1, (cm - .7) / .5); r += (c2[0] - r) * t; gg += (c2[1] - gg) * t; b += (c2[2] - b) * t; }
          } else if (v00 === 255 && v10 === 255 && v01 === 255 && v11 === 255) { if (((x * 256 + i + y * 256 + j) / 6 | 0) % 3 === 0) { r = r * .55 + HACH[0] * .45; gg = gg * .55 + HACH[1] * .45; b = b * .55 + HACH[2] * .45; } }
          else { const vv = t => t === 255 ? 0 : t, v = (vv(v00) * (1 - fx) + vv(v10) * fx) * (1 - fy) + (vv(v01) * (1 - fx) + vv(v11) * fx) * fy;
            // la grille (≈ 340 m) ne voit pas les crêtes ni les fonds de vallée : on fait suivre la neige au relief fin, plus épaisse au-dessus de l'altitude
            // moyenne du voisinage (≈ 340 m, moyenne glissante de la tuile), moins en dessous (≈ +25 % par 100 m, comme les profils des bulletins)
            let cm = (v / 12) * (v / 12); if (cm > 0 && Hm) cm *= Math.max(0, Math.min(2.4, 1 + (h - Hm[q]) / 400));
            if (cm >= .6) { coulFin(cm, col); const t = Math.min(1, (cm - .6) / .8); r += (col[0] - r) * t; gg += (col[1] - gg) * t; b += (col[2] - b) * t; } }
        }
        O[o] = Math.min(255, r * f); O[o + 1] = Math.min(255, gg * f); O[o + 2] = Math.min(255, b * f); O[o + 3] = 255;
        if (RL) { RL[q * 2] = Math.max(1, Math.round(f / 1.25 * 255)); RL[q * 2 + 1] = Math.round((Hm ? Math.max(0, Math.min(2.4, 1 + (h - Hm[q]) / 400)) : 1) / 2.4 * 255); }
      }
    }
    g.putImageData(I, 0, 0); c.nb = nbv; if (RL) c.rel = RL; FIN.co.set(k, c); return c; };
  // relief ombré d'une tuile de la vue (RP.veut) : calculé dès qu'elle arrive (affichage au plus tôt, bords pris dans les voisines déjà là), puis une seule
  // fois encore quand toutes ses voisines demandées sont arrivées (ou ont échoué), au lieu d'un nouveau calcul à chaque voisine qui arrive. RP.abo prévenus.
  const RELG0 = { B: BOX0, w: 0, h: 0, k: 'rel' };
  const relAtt = (z, x, y) => { const n = 2 ** z; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if ((!dx && !dy) || y + dy < 0 || y + dy >= n) continue;
    const e = FIN.tu.get(z + '/' + (((x + dx) % n + n) % n) + '/' + (y + dy)); if (e && !e.a) return true; } return false; };   // une voisine demandée n'est pas encore là
  const relEssai = (z, x, y) => { const k = z + '/' + x + '/' + y; if (!RP.veut || !RP.veut.has(k)) return; const e = FIN.tu.get(k); if (!e || !e.a) return;
    const c = FIN.co.get('rel|' + k), nb = nbVoisins(z, x, y); if (c && (c.nb >= nb || relAtt(z, x, y))) return;
    const q = RP.calc.get(k); if (q) { q.re = true; return; }   // déjà en calcul : refait ensuite avec la voisine de plus
    const prevenir = () => RP.abo.forEach(f => f(z, x, y));
    if (!rpPool()) { couleurTuile(z, x, y, RELG0, 'rel'); prevenir(); return; }
    const V = {}; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) V[dx + ',' + dy] = altK(z, x + dx, y + dy);
    const q2 = { re: false }; RP.calc.set(k, q2);
    rpEnvoie({ op: 'rel', z, x, y, a: e.a, V }, null, m => { RP.calc.delete(k);
      if (m.err) couleurTuile(z, x, y, RELG0, 'rel');
      else { const cv = document.createElement('canvas'); cv.width = cv.height = 256; cv.getContext('2d').putImageData(new ImageData(m.o, 256, 256), 0, 0); cv.nb = nb; cv.rel = m.rl; coPose('rel|' + k, cv); }
      prevenir(); if (q2.re) relEssai(z, x, y); }); };
  const relArrivee = (z, x, y) => { const n = 2 ** z; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (y + dy >= 0 && y + dy < n) relEssai(z, ((x + dx) % n + n) % n, y + dy); };
  // tuile plus grossière déjà ombrée (niveau z − 1 ou z − 2) qui couvre la tuile (x, y) du niveau z : affichée en attendant la tuile nette
  const relParent = (z, x, y) => { for (let d = 1; d <= 2; d++) { const c = FIN.co.get('rel|' + (z - d) + '/' + (x >> d) + '/' + (y >> d)); if (c && c.rel) return { c, d, x: x >> d, y: y >> d }; } return null; };
  // calque net : une toile qui couvre exactement la partie visible de la carte (en coordonnées de la carte, sous la même transformation que l'image),
  // redessinée à chaque fin de geste ou palier de zoom ; pendant un glisser, elle suit la carte et l'image floue reste dessous ailleurs
  // cadre commun du relief net et de sa couche colorée (CoucheFin) : partie visible de la carte (coordonnées de la carte), taille de la toile, niveau et tuiles ;
  // 2 pixels d'écran de plus de chaque côté : le bord de la toile ne tombe jamais au ras d'un bord de l'écran (plus de liseré où l'image floue de dessous transparaît)
  const cadreFin = (V, l0, t0, Sw, Sh, B, Wv, Hm) => { const dpr = Math.min(1.5, devicePixelRatio || 1), mg = 2 / V.s;
    const bx0 = Math.max(l0, -V.x / V.s) - mg, by0 = Math.max(t0, -V.y / V.s) - mg, bx1 = Math.min(l0 + Sw, (Wv - V.x) / V.s) + mg, by1 = Math.min(t0 + Sh, (Hm - V.y) / V.s) + mg;
    const W = Math.max(1, Math.round((bx1 - bx0) * V.s * dpr)), H = Math.max(1, Math.round((by1 - by0) * V.s * dpr));
    // niveau des tuiles : un pixel de tuile pour 1 à 1,7 pixel d'écran (lissé, invisible sur un relief ombré ; 4 fois moins de tuiles qu'un niveau de plus) ;
    // 14 au plus (≈ 7 m) : en Europe, les tuiles reprennent des altitudes de 25 à 30 m, plus fin n'apporte rien
    const ppd = V.s * Sw / (B[2] - B[0]), z = Math.max(6, Math.min(14, Math.ceil(Math.log2(ppd * 360 / 256) - .75)))   /* niveau choisi en pixels CSS, sans la densité de l'écran : sur un téléphone, 2 à 4 fois moins de tuiles pour un relief ombré à peine plus doux */, N = 256 * 2 ** z, yN = myR(B[3]), yS = myR(B[1]);
    const lon = bx => B[0] + (bx - l0) / Sw * (B[2] - B[0]), merc = by => yN - (by - t0) / Sh * (yN - yS);
    const tx = lo => (lo + 180) / 360 * N, ty = ym => (1 - ym / Math.PI) / 2 * N;
    const X0 = tx(lon(bx0)), X1 = tx(lon(bx1)), Y0 = ty(merc(by0)), Y1 = ty(merc(by1)), sx = W / (X1 - X0), sy = H / (Y1 - Y0), tu = [];
    if (bx1 > bx0 && by1 > by0) for (let y = Math.floor(Y0 / 256); y <= Math.floor((Y1 - 1e-6) / 256); y++) for (let x = Math.floor(X0 / 256); x <= Math.floor((X1 - 1e-6) / 256); x++) tu.push([x, y]);
    return { dpr, bx0, by0, bx1, by1, W, H, z, N, X0, X1, Y0, Y1, sx, sy, tu, vide: bx1 <= bx0 || by1 <= by0 }; };
  // Zoom sans « dézoom » (double tampon) : une toile nette garde son cadre ET son image tant que l'image du nouveau cadre n'est pas prête ; le nouveau cadre
  // et sa nouvelle image apparaissent ensemble, dans la même image de l'écran (jamais l'ancienne image étirée dans le nouveau cadre, jamais une toile vidée).
  // Le cadre (transform) est donc posé par le dessin, pas par le rendu de la page. Prête : chaque tuile du relief est là, ou sa tuile parente (niveau
  // inférieur) qui la remplace en attendant ; au plus 1,5 s d'attente.
  const trFin = Q => `translate(${Q.bx0.toFixed(4)}px,${Q.by0.toFixed(4)}px) scale(${(Q.bx1 - Q.bx0).toFixed(4)},${(Q.by1 - Q.by0).toFixed(4)})`;
  const cleFin = Q => Q.vide ? 'vide' : [Q.bx0, Q.by0, Q.bx1, Q.by1, Q.W, Q.H, Q.z].join('|');
  const relPret = (z, x, y, sansPool) => { const k = z + '/' + x + '/' + y; if (FIN.co.get('rel|' + k)) return true; if (sansPool) { const e = FIN.tu.get(k); if (e && e.a) return true; } return !!relParent(z, x, y); };
  const cadrePret = (Q, sansPool) => Q.vide || Q.z < 9 || Q.tu.every(([x, y]) => relPret(Q.z, x, y, sansPool));
  const ATT_FIN = 1500;
  function ReliefFin({ V, l0, t0, Sw, Sh, B, Wv, Hm, G, ver }) {
    const c1 = useRef(null), c2 = useRef(null), A = useRef({ vis: 0 }), [n, setN] = useState(0), Q = cadreFin(V, l0, t0, Sw, Sh, B, Wv, Hm), { bx0, by0, bx1, by1, W, H } = Q;
    useEffect(() => { const T = [c1.current, c2.current]; if (!T[0] || !T[1]) return; const st = A.current;
      if (bx1 <= bx0 || by1 <= by0) { T.forEach(x => { x.style.display = 'none'; }); st.cle = 'vide'; return; }
      // la nouvelle image se dessine dans la toile cachée ; la toile montrée garde son cadre et son image jusqu'à l'échange
      const c = T[1 - st.vis]; let vivant = true, posee = false; c.width = W; c.height = H; c.dataset.img = trFin(Q); /* data-img : cadre de l'image contenue */ const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      const montre = () => { if (!vivant || posee) return; posee = true; clearTimeout(tm); c.style.transform = trFin(Q); c.style.display = ''; T[st.vis].style.display = 'none'; st.vis = 1 - st.vis; st.cle = cleFin(Q); };
      const tm = setTimeout(montre, ATT_FIN);
      const { z, X0, X1, Y0, Y1, sx, sy } = Q;
      if (z < 9) { montre(); return () => { vivant = false; clearTimeout(tm); }; }   // niveaux 8 et moins : un pixel de tuile (≥ 430 m) est plus grossier que l'image unique (≈ 340 m), qui suffit
      if (ver === 'rel') {   // relief seul (carte graphique) : tuiles calculées hors de la page, la plus proche du centre d'abord ; en attendant, le niveau inférieur
        const cx = (X0 + X1) / 512, cy = (Y0 + Y1) / 512, L = [], K = new Set();
        for (let y = Math.floor(Y0 / 256); y <= Math.floor((Y1 - 1e-6) / 256); y++) for (let x = Math.floor(X0 / 256); x <= Math.floor((X1 - 1e-6) / 256); x++) { L.push([x, y, (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2]); K.add(z + '/' + x + '/' + y); }
        L.sort((a, b) => a[2] - b[2]);
        const pose = (t, x, y) => g.drawImage(t, (x * 256 - X0) * sx, (y * 256 - Y0) * sy, 256 * sx + .5, 256 * sy + .5);
        let manque = 0;
        for (const [x, y] of L) { const t = FIN.co.get('rel|' + z + '/' + x + '/' + y); if (t) { pose(t, x, y); continue; } manque++;
          const p = relParent(z, x, y); if (p) { const s = 256 >> p.d; g.drawImage(p.c, (x - (p.x << p.d)) * s, (y - (p.y << p.d)) * s, s, s, (x * 256 - X0) * sx, (y * 256 - Y0) * sy, 256 * sx + .5, 256 * sy + .5); } }
        const f = (zz, x, y) => { if (!vivant || zz !== z || !K.has(z + '/' + x + '/' + y)) return; const t = FIN.co.get('rel|' + z + '/' + x + '/' + y); if (t) pose(t, x, y); if (!posee && cadrePret(Q)) montre(); };
        RP.abo.add(f); if (cadrePret(Q)) montre();
        // les tuiles manquantes ne sont demandées qu'une fois le zoom ou le déplacement posé (0,25 s) : pendant un pincement, les niveaux traversés ne se téléchargent pas
        const tq = setTimeout(() => { if (!vivant) return; RP.veut = K; garde(K);
          L.forEach(([x, y], i) => { const e = FIN.tu.get(z + '/' + x + '/' + y); if (e && e.a) relEssai(z, x, y); else altTuile(z, x, y, null, i); }); }, manque ? 250 : 0);
        return () => { vivant = false; clearTimeout(tq); clearTimeout(tm); RP.abo.delete(f); }; }
      const dispo = (x, y) => { const k = z + '/' + x + '/' + y, e = FIN.tu.get(k); return FIN.co.has(ver + '|' + k) || !!(e && e.a); };   // déjà décodée : on la dessine sans rien télécharger
      const dessine = (x, y) => { const t = couleurTuile(z, x, y, G, ver); if (!t || !vivant) return !!t; g.drawImage(t, (x * 256 - X0) * sx, (y * 256 - Y0) * sy, 256 * sx + .5, 256 * sy + .5); return true; };
      const K = new Set(); for (let y = Math.floor(Y0 / 256); y <= Math.floor((Y1 - 1e-6) / 256); y++) for (let x = Math.floor(X0 / 256); x <= Math.floor((X1 - 1e-6) / 256); x++) K.add(z + '/' + x + '/' + y);
      const manq = [];
      for (let y = Math.floor(Y0 / 256); y <= Math.floor((Y1 - 1e-6) / 256); y++) for (let x = Math.floor(X0 / 256); x <= Math.floor((X1 - 1e-6) / 256); x++)
        if (!(dispo(x, y) && dessine(x, y))) manq.push([x, y]);
      let reste = manq.length; if (!reste) montre();   // (coloriage par tuile, sans carte graphique) : échange quand toutes les tuiles sont dessinées
      // les tuiles manquantes ne sont demandées qu'une fois le zoom ou le déplacement posé (0,35 s) : pendant un pincement, les niveaux traversés
      // ne se téléchargent plus ; la file garde seulement la vue en cours (garde)
      // une tuile qui arrive complète ses voisines déjà dessinées : elles sont recalculées avec la bonne marge (plus de couture entre les deux)
      const voisinesAussi = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy, c = FIN.co.get(ver + '|' + z + '/' + xx + '/' + yy);
        if (c && c.nb < 8 && K.has(z + '/' + xx + '/' + yy)) dessine(xx, yy); } };
      const tq = setTimeout(() => { if (!vivant) return; garde(K); for (const [x, y] of manq) if (!dessine(x, y)) altTuile(z, x, y, () => { if (vivant && dessine(x, y)) { voisinesAussi(x, y); if (--reste <= 0) montre(); } }); else if (--reste <= 0) montre(); }, manq.length ? 350 : 0);
      return () => { vivant = false; clearTimeout(tq); clearTimeout(tm); }; }, [V.s, V.x, V.y, W, H, ver, n]);
    // boîte de 1 × 1 px agrandie par transform : le navigateur arrondit au pixel entier la position et la taille d'un élément AVANT le zoom de la caméra
    // (184,63 px → 185 px, soit 7 pixels d'écran au zoom ×12, davantage au-delà) : la toile se décalait et laissait voir l'image floue au bord ; un transform n'est pas arrondi.
    // Deux toiles (double tampon) : cadre et affichage posés par le dessin (voir trFin)
    return html`<canvas ref=${c1} class="mt-fin" aria-hidden="true" style="display:none"></canvas><canvas ref=${c2} class="mt-fin" aria-hidden="true" style="display:none"></canvas>`;
  }

  // ---- couche colorée du relief net, dessinée par la carte graphique (WebGL 2 ; fluide.js, EMB_FLUIDE.gl) ----
  // Le relief (ReliefFin, ombrage seul) est le même pour les quatre couches : il n'est ni effacé ni rechargé quand on change de couche ; seule cette toile,
  // posée dessus, change. Chaque pixel d'écran lit l'ombrage et le relief local de sa tuile (couleurTuile, tableau rel), puis la grille fine de la couche
  // (épaisseur FR_ep_fin, neige à venir FR_nf_finK, soleil FR_so_finK : valeurs sans perte, ≈ 340 m), lissée entre ses points et, pendant une lecture,
  // mêlée entre deux pas (neige à venir : cumuls interpolés ; soleil : parts du jour au soleil interpolées), coloriée comme le calcul et l'ancien coloriage par tuile
  // (épaisseur et neige à venir modulées par le relief fin, ≈ +25 % par 100 m au-dessus du relief moyen). Redessinée à chaque image pendant une lecture.
  const FS_FIN = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D Rl, GA, GB; uniform vec4 Rt, Bx; uniform vec3 T; uniform vec2 C, Gs; uniform float f, kd, zA;
uniform float EPv[16]; uniform vec3 EPc[16]; uniform float nEp, eSt; uniform float NFv[7]; uniform vec3 NFc[7]; uniform float SOv[6]; uniform vec3 SOc[6]; uniform vec3 HA;
out vec4 o;
vec4 q4(sampler2D S, ivec2 i){ return floor(vec4(texelFetch(S, i, 0).r, texelFetch(S, i + ivec2(1, 0), 0).r, texelFetch(S, i + ivec2(0, 1), 0).r, texelFetch(S, i + ivec2(1, 1), 0).r) * 255. + .5); }
vec3 cEp(float cm){ if (eSt > .5) { vec3 c = EPc[0]; for (int k = 1; k < 16; k++) if (float(k) < nEp && cm >= EPv[k]) c = EPc[k]; return c; }   // classes franches (maquette)
  float x = log(clamp(cm, 1., 400.)); int i = 0; for (int k = 0; k < 14; k++) if (i == k && float(k) < nEp - 2. && x > EPv[k + 1]) i = k + 1;
  return mix(EPc[i], EPc[i + 1], clamp((x - EPv[i]) / (EPv[i + 1] - EPv[i]), 0., 1.)); }
vec3 cSo(float p){ p = clamp(p, 0., 1.); int i = 0; for (int k = 0; k < 4; k++) if (i == k && p > SOv[k + 1]) i = k + 1;
  return mix(SOc[i], SOc[i + 1], clamp((p - SOv[i]) / (SOv[i + 1] - SOv[i]), 0., 1.)); }
float part(vec4 v, vec4 w){ vec4 k = vec4(notEqual(v, vec4(255.))); float sw = dot(k, w); return sw > .05 ? dot(v * k, w) / sw / 250. : -1.; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, C.y - gl_FragCoord.y), uv = (p - Rt.xy) / Rt.zw;
  vec2 r = texture(Rl, clamp(uv, 0., 1.)).rg; if (r.x < .1) discard;
  float sh = r.x * 1.25, m = r.y * 2.4, n2 = exp2(T.z);
  float lo = (T.x + uv.x) / n2 * 360. - 180., ym = 3.14159265 * (1. - 2. * (T.y + uv.y) / n2);
  vec2 g = vec2((lo - Bx.x) / (Bx.z - Bx.x) * Gs.x, (Bx.y - ym) / (Bx.y - Bx.w) * Gs.y) - .5;
  if (g.x < 0. || g.y < 0. || g.x >= Gs.x - 1. || g.y >= Gs.y - 1.) discard;
  ivec2 i = ivec2(floor(g)); vec2 e = g - floor(g); vec4 w = vec4((1. - e.x) * (1. - e.y), e.x * (1. - e.y), (1. - e.x) * e.y, e.x * e.y);
  vec4 a = q4(GA, i); vec3 c; float al;
  if (kd < .5) {
    if (all(equal(a, vec4(255.)))) { ivec2 P = ivec2(T.xy) * 256 + ivec2(clamp(uv, 0., .9999) * 256.); if ((P.x + P.y) / 6 % 3 != 0) discard; c = HA; al = .45; }
    else { float v = dot(a * vec4(notEqual(a, vec4(255.))), w), cm = (v / 12.) * (v / 12.) * m; if (cm < .6) discard; c = cEp(cm); al = min(1., (cm - .6) / .8); }
  } else if (kd < 1.5) {
    float va = zA > .5 ? 0. : dot(a, w), vb = dot(q4(GB, i), w), cm = mix(va * va, vb * vb, f) / 256. * m;
    if (cm < .7) discard; c = NFc[0]; for (int k = 1; k < 7; k++) if (cm >= NFv[k]) c = NFc[k]; al = min(1., (cm - .7) / .5);
  } else {
    float pa = part(a, w), pb = part(q4(GB, i), w); if (pa < 0. && pb < 0.) discard;
    c = cSo(pa < 0. ? pb : pb < 0. ? pa : mix(pa, pb, f)); al = 1.;
  }
  o = vec4(clamp(c * sh, 0., 1.) * al, al); }`;
  // lit(chk) → { kd : 0 épaisseur, 1 neige à venir, 2 soleil ; A, B : grilles { id, w, h, src (Uint8Array ou image) } ; f : part de B ; zA : A = « pas encore de neige » } ;
  // abo(f) : la page demande un nouveau dessin (lecture, grille chargée), sans nouveau rendu
  function CoucheFin({ V, l0, t0, Sw, Sh, B, Wv, Hm, relG, lit, abo }) {
    const cv = useRef(null), S = useRef(null), q = useRef(null), dR = useRef(null), Q = q.current = cadreFin(V, l0, t0, Sw, Sh, B, Wv, Hm);
    const dessine = dR.current = () => { const st = S.current, c = cv.current; if (!st || !c || st.perdu) return; const g = st.g, U = st.P.U;
      // double tampon (voir trFin) : le nouveau cadre n'est adopté (taille, place) qu'au moment où son image est prête ; d'ici là, l'image se redessine dans l'ancien cadre
      const Qn = q.current, kn = cleFin(Qn); if (kn !== st.cle) { const t = performance.now(); if (!st.tA || st.kA !== kn) { st.tA = t; st.kA = kn; }
        if (!st.Qa || cadrePret(Qn, !rpPool()) || t - st.tA >= ATT_FIN) { st.Qa = Qn; st.cle = kn; st.tA = 0; c.style.display = Qn.vide ? 'none' : ''; if (!Qn.vide) c.style.transform = trFin(Qn); }
        else { clearTimeout(st.tB); st.tB = setTimeout(() => st.plus(), ATT_FIN - (t - st.tA) + 20); } }
      const Q = st.Qa; if (Q.vide) return;
      if (c.width !== Q.W || c.height !== Q.H) { c.width = Q.W; c.height = Q.H; } c.dataset.img = trFin(Q);   // data-img : cadre de l'image contenue
      g.disable(g.SCISSOR_TEST); g.viewport(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      const L = Q.vide || Q.z < 9 ? null : lit(); if (!L) return;
      const tA = st.grille(L.A), tB = L.B === L.A ? tA : st.grille(L.B);
      g.useProgram(st.P.p); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tA); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, tB);
      g.uniform1f(U.f, L.f); g.uniform1f(U.kd, L.kd); g.uniform1f(U.zA, L.zA ? 1 : 0); g.uniform2f(U.C, c.width, c.height); g.uniform2f(U.Gs, L.A.w, L.A.h);
      g.uniform4f(U.Bx, B[0], myR(B[3]), B[2], myR(B[1])); g.enable(g.SCISSOR_TEST); g.activeTexture(g.TEXTURE0); let manque = 0;
      for (const [x, y] of Q.tu) { const k = Q.z + '/' + x + '/' + y; let rc = FIN.co.get('rel|' + k), tx = x, ty = y, tz = Q.z, tk = k;
        // sans Worker : tuile du relief pas encore ombrée calculée ici (même cache que ReliefFin) si son altitude est là ; sinon on attend qu'elle arrive
        if (!rc && !rpPool()) { const e = FIN.tu.get(k); if (e && e.a) rc = couleurTuile(Q.z, x, y, relG, 'rel'); else { manque++; if (e && !st.cb.has(k)) { st.cb.add(k); altTuile(Q.z, x, y, () => { st.cb.delete(k); st.plus(); }); } continue; } }
        // avec Worker : ReliefFin la demande ; en attendant, la tuile plus grossière déjà ombrée (niveau inférieur), découpée sur la place de la tuile
        if (!rc) { manque++; const p = relParent(Q.z, x, y); if (!p) continue; rc = p.c; tx = p.x; ty = p.y; tz = Q.z - p.d; tk = tz + '/' + tx + '/' + ty; }
        if (!rc || !rc.rel) continue;
        const mz = 2 ** (Q.z - tz), rx = (tx * 256 * mz - Q.X0) * Q.sx, ry = (ty * 256 * mz - Q.Y0) * Q.sy, rw = 256 * mz * Q.sx, rh = 256 * mz * Q.sy, ex = (x * 256 - Q.X0) * Q.sx, ey = (y * 256 - Q.Y0) * Q.sy;
        // bords arrondis pareil des deux côtés : deux tuiles voisines se touchent sans se recouvrir (plus de liseré à la couture)
        const x0 = Math.max(0, Math.round(ex)), y0 = Math.max(0, Math.round(ey)), x1 = Math.min(c.width, Math.round(ex + 256 * Q.sx)), y1 = Math.min(c.height, Math.round(ey + 256 * Q.sy));
        if (x1 <= x0 || y1 <= y0) continue;
        g.bindTexture(g.TEXTURE_2D, st.tuile(tk, rc.rel)); g.uniform4f(U.Rt, rx, ry, rw, rh); g.uniform3f(U.T, tx, ty, tz);
        g.scissor(x0, c.height - y1, x1 - x0, y1 - y0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
      if (manque && !st.tq) st.tq = setTimeout(() => { st.tq = 0; st.plus(); }, 400);
      // lecture : grille d'un pas suivant envoyée à la carte graphique entre deux images, avant qu'elle serve (pas d'envoi de 7 millions de points au moment du pas)
      const G1 = L.pro && L.pro.find(G => G && !st.gr.has(G.id)); if (G1 && !st.pre) { st.pre = 1; const fait = () => { st.pre = 0; if (S.current === st && !st.perdu && !st.gr.has(G1.id)) st.grille(G1); };
        if (window.requestIdleCallback) requestIdleCallback(fait, { timeout: 300 }); else setTimeout(fait, 16); } };
    useEffect(() => { const c = cv.current, F = window.EMB_FLUIDE, g = c && F.gl.ctx(c); if (!g) return; let P;
      try { P = F.gl.prog(g, FS_FIN); } catch (e) { console.warn('relief net', e); return; }
      g.useProgram(P.p); g.uniform1i(P.U.Rl, 0); g.uniform1i(P.U.GA, 1); g.uniform1i(P.U.GB, 2);
      const v3 = L => new Float32Array(L.flatMap(c => c.map(x => x / 255)));
      const p12 = (A, z) => A.concat(Array(16 - A.length).fill(z)); g.uniform1fv(P.U['EPv[0]'], p12(EPL, 1e9)); g.uniform3fv(P.U['EPc[0]'], v3(p12(EPC, EPC[EPC.length - 1]))); g.uniform1f(P.U.nEp, EPL.length); g.uniform1f(P.U.eSt, EPK ? 1 : 0); g.uniform1fv(P.U['NFv[0]'], NFR.map(x => x[0])); g.uniform3fv(P.U['NFc[0]'], v3(NFR.map(x => x[1])));
      g.uniform1fv(P.U['SOv[0]'], SOR.map(x => x[0])); g.uniform3fv(P.U['SOc[0]'], v3(SOR.map(x => x[1]))); g.uniform3fv(P.U.HA, HACH.map(x => x / 255));
      g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      const par = lin => { const k = lin ? g.LINEAR : g.NEAREST; g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, k); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, k); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); };
      const st = S.current = { g, P, tu: new Map(), gr: new Map(), cb: new Set(), tq: 0, raf: 0, perdu: false,
        // tuiles (ombrage et relief local, 256 × 256 × 2 octets) et grilles (2 800 × 2 553, un octet) gardées dans la carte graphique, les plus anciennes rendues
        tuile(k, a) { let t = st.tu.get(k); if (t) { st.tu.delete(k); st.tu.set(k, t); if (t.a !== a) { g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RG8, 256, 256, 0, g.RG, g.UNSIGNED_BYTE, a); t.a = a; } return t; }   // tuile recalculée avec ses voisines (couture) : on recharge sa texture
          if (st.tu.size >= 160) for (const [kk, tt] of st.tu) { g.deleteTexture(tt); st.tu.delete(kk); if (st.tu.size < 120) break; }
          t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RG8, 256, 256, 0, g.RG, g.UNSIGNED_BYTE, a); par(true); t.a = a; st.tu.set(k, t); return t; },
        grille(G) { let t = st.gr.get(G.id); if (t) { st.gr.delete(G.id); st.gr.set(G.id, t); return t; }
          if (st.gr.size >= 9) { const [kk, tt] = st.gr.entries().next().value; g.deleteTexture(tt); st.gr.delete(kk); }
          t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
          if (G.src instanceof Uint8Array) g.texImage2D(g.TEXTURE_2D, 0, g.R8, G.w, G.h, 0, g.RED, g.UNSIGNED_BYTE, G.src); else g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, G.src);
          par(false); st.gr.set(G.id, t); return t; },
        plus() { if (!st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; dR.current(); }); } };
      const perte = e => { e.preventDefault(); st.perdu = true; }; c.addEventListener('webglcontextlost', perte);
      // tuile du relief calculée : nouveau dessin ; si un nouveau cadre attend, tout de suite (même image de l'écran que le relief, qui change de cadre au même appel)
      const off = abo(() => dR.current()), fA = () => { if (st.Qa && cleFin(q.current) !== st.cle) dR.current(); else st.plus(); }; RP.abo.add(fA); dR.current();
      return () => { off(); RP.abo.delete(fA); clearTimeout(st.tq); clearTimeout(st.tB); cancelAnimationFrame(st.raf); c.removeEventListener('webglcontextlost', perte); st.tu.forEach(t => g.deleteTexture(t)); st.gr.forEach(t => g.deleteTexture(t)); S.current = null;
        const ex = g.getExtension('WEBGL_lose_context'); ex && ex.loseContext(); }; }, []);
    useEffect(() => { dessine(); });
    return html`<canvas ref=${cv} class="mt-fin" aria-hidden="true" style="display:none"></canvas>`;
  }

  const CSS = `.mts{position:relative;margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);background:#0B1A33;color:#fff}
.mt-map{position:relative;overflow:hidden;background:#0F2342}
.mt-ge{position:absolute;inset:0;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:grab}
.mt-bul{position:absolute;z-index:3;pointer-events:none;transform:translate(-50%,calc(-100% - 12px));white-space:nowrap;padding:5px 10px;border-radius:9px;background:rgba(10,20,40,.92);border:1px solid rgba(255,255,255,.22);box-shadow:0 2px 10px rgba(0,0,0,.35);color:#fff;font:500 13px/17px Geist,system-ui,sans-serif;font-variant-numeric:tabular-nums}.mt-bul b{font-weight:700}.mt-bul span{color:#C8D2E2}
.mt-bul .mt-bso{font-size:11.5px;font-weight:500;color:#C9D4E6}.mt-bul::after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:rgba(10,20,40,.92)}.mt-ge:active{cursor:grabbing}.mt-ws{position:absolute;inset:0;overflow:hidden}.mt-ws img{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none}.mt-ws svg.mt-ct{position:absolute;pointer-events:none}
.mt-gr{position:absolute;left:0;right:0;top:0;height:170px;background:linear-gradient(180deg,rgba(8,16,33,.92) 0%,rgba(8,16,33,.72) 36%,rgba(8,16,33,.3) 70%,rgba(8,16,33,0));pointer-events:none;z-index:1}
.mt-top{position:absolute;z-index:2;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start}.mt-top>*{pointer-events:auto}
.mt-ti h1{margin:0;color:#fff;font-size:40px;line-height:1.05;letter-spacing:-.02em}.mt-ti p{margin:6px 0 0;color:#C8D2E2;font-size:13.5px;line-height:1.35}
.mt-vd{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.mt-vd b{font-size:20px;color:#fff;letter-spacing:-.01em;line-height:1.25}
.mt-pl{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 12px;font-size:13px;font-weight:500;background:rgba(10,20,40,.72);color:#fff;border:1px solid rgba(255,255,255,.22)}.mt-pl i{display:block;width:9px;height:9px;border-radius:50%;background:#7FB2F0}.mt-p1 i{background:#F6A54C}.mt-p2 i{background:#E5483A}.mt-p3 i{background:#FFD45A}
.mt-sw{display:flex;gap:8px;flex-wrap:wrap}.mt-sw button{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.8);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;font:600 14px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.mt-sw button[aria-pressed=true]{background:#fff;color:#13224A;border-color:#fff}.mt-sw i{display:block;width:10px;height:10px;border-radius:50%;background:#FFD45A;box-shadow:0 0 0 2px rgba(255,255,255,.7)}
.mt-pn{position:absolute;right:max(16px,calc((100vw - 1240px)/2));top:18px;width:390px;max-height:calc(100% - 76px);z-index:2;background:#fff;color:#13224A;border-radius:16px;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.28)}
.mt-sb{position:absolute;left:0;right:0;bottom:0;z-index:1;display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;padding:9px max(16px,calc((100vw - 1240px)/2));background:rgba(9,18,36,.86);color:#C8D2E2;font-size:12.5px;min-height:26px}
.mt-lg{display:inline-flex;align-items:center;gap:6px}.mt-lg i{display:inline-block;width:10px;height:10px;border-radius:50%;border:1.5px solid #0B1A33;box-shadow:0 0 0 1px rgba(255,255,255,.6)}.mt-lg i.mt-v{width:7px;height:7px;background:rgba(200,210,226,.55);border:1px solid rgba(11,26,51,.8);box-shadow:none}.mt-lg i.mt-dm{border-radius:2px;transform:rotate(45deg);width:8px;height:8px}.mt-cr{color:#8E9AB0;margin-left:auto}
.mt-eb{display:inline-flex;flex-direction:column;gap:2px;min-width:190px}.mt-eb>i{display:block;height:8px;border-radius:2px}.mt-eb>span{display:flex;justify-content:space-between;font-size:10.5px;opacity:.85}
.mt-ebk>i{display:flex;overflow:hidden;box-sizing:border-box;border:1px solid rgba(140,155,180,.5)}.mt-ebk>i>u{flex:1;height:100%}.mt-ebk>span{justify-content:flex-start}.mt-ebk>span>b{flex:1 1 0;min-width:0;text-align:center;white-space:nowrap;overflow:visible;font-variant-numeric:tabular-nums}
.mt-ou{position:absolute;z-index:3;display:flex;align-items:center;gap:6px}.mt-ob,.mt-ens{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.mt-ob{width:36px;padding:0}.mt-ob[aria-pressed=true]{color:#FFD45A}.mt-obx{color:#FFD45A;border-color:rgba(255,212,90,.55)}.mt-ens{padding:0 13px;font:600 13px Geist,system-ui,sans-serif;white-space:nowrap}.mt-ob:hover,.mt-ens:hover{background:rgba(25,40,70,.92)}
.mt-ai2{position:absolute;right:0;bottom:calc(100% + 8px);white-space:nowrap}.mt-ai{display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(10,20,40,.7);color:#DCE6F5;font-size:12px;pointer-events:none}
.mt-aw{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);max-width:calc(100% - 40px);padding:12px 18px;border-radius:12px;background:rgba(8,16,33,.86);color:#fff;font-size:14.5px;text-align:center;pointer-events:none}
.mt-pt{position:absolute;transform:translate(-50%,-50%);width:9px;height:9px;border-radius:50%;border:1.5px solid #0B1A33;box-shadow:0 0 0 1px rgba(255,255,255,.75);pointer-events:none}.mt-pt.mt-v{width:6px;height:6px;background:rgba(200,210,226,.55)!important;border:1px solid rgba(11,26,51,.8);box-shadow:none}.mt-lb.mt-pc{text-align:center;padding:0;box-sizing:border-box;border:1px solid rgba(11,26,51,.55);font-size:11px;line-height:14px;border-radius:5px}
.mt-pt.mt-pp{width:6px;height:6px;border-width:1px}.mt-pt.mt-sel{width:15px;height:15px;border:3px solid #fff;box-shadow:0 0 0 4px rgba(255,212,90,.85)}
.mt-me{position:absolute;transform:translate(-50%,-50%) rotate(45deg);width:7px;height:7px;border:1.5px solid #0B1A33;box-shadow:0 0 0 1px rgba(255,255,255,.7);pointer-events:none}
.mt-lb{position:absolute;white-space:nowrap;pointer-events:none;border-radius:6px;padding:1px 6px;box-sizing:border-box;height:18px;font:700 11.5px/16px Geist,system-ui,sans-serif;color:#13224A;box-shadow:0 1px 3px rgba(0,0,0,.45);font-variant-numeric:tabular-nums}.mt-lb em{font-style:normal;font-weight:500;opacity:.8}
.mt-lb.mt-sl{background:#13224A!important;color:#fff!important;box-shadow:0 0 0 2px #FFD45A}
.mt-lm{position:absolute;white-space:nowrap;pointer-events:none;line-height:14px;padding:0 2px;font:600 10.5px Geist,system-ui,sans-serif;color:#E6ECF5;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 6px rgba(9,23,48,.95)}
.mt-vi{position:absolute;transform:translate(-50%,-50%);width:5px;height:5px;background:#fff;border:1px solid #0B1A33;pointer-events:none}.mt-vl{position:absolute;white-space:nowrap;pointer-events:none;font:italic 500 11px/15px Geist,system-ui,sans-serif;color:#E9EEF6;text-shadow:0 1px 2px rgba(0,0,0,.95),0 0 5px rgba(9,23,48,.95);padding:0 2px}
.mt-cam{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}.mt-cam canvas.mt-fin{position:absolute;left:0;top:0;width:1px;height:1px;transform-origin:0 0;pointer-events:none}.mt-cam img,.mt-cam svg{position:absolute;max-width:none;-webkit-user-drag:none;user-select:none;pointer-events:none}
.mt-rpw{position:absolute;inset:0;pointer-events:none}.mt-rp{position:absolute;inset:0;pointer-events:none;animation:mtf .18s ease-out}@keyframes mtf{from{opacity:0}to{opacity:1}}.mt-rp>*{position:absolute;left:0;top:0}
.mt-d5{box-sizing:border-box;border-radius:50%;border:1.5px solid #0B1A33;box-shadow:0 0 0 1px rgba(255,255,255,.75)}.mt-d5.mt-v{background:rgba(200,210,226,.6);border:1px solid rgba(11,26,51,.8);box-shadow:none}.mt-d5.mt-pp5{width:6px;height:6px;border-width:1px}.mt-d5.mt-sel{border:3px solid #fff;box-shadow:0 0 0 4px rgba(255,212,90,.85)}
.mt-p5{box-sizing:border-box;height:15px;border-radius:4px;border:1px solid rgba(11,26,51,.55);font:700 10.5px/13px Geist,system-ui,sans-serif;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;box-shadow:0 1px 2px rgba(0,0,0,.4)}.mt-p5.mt-sl{box-shadow:0 0 0 2px #FFD45A}
.mt-n5{white-space:nowrap;font:600 11px/14px Geist,system-ui,sans-serif;color:#fff;text-shadow:0 0 2px #06101F,0 0 4px rgba(6,14,30,.95),0 1px 2px rgba(0,0,0,.9),0 0 8px rgba(6,14,30,.85);padding:0 2px}.mt-n5.mt-g5{color:#C9D3E2;font-weight:500}.mt-n5.mt-sl{color:#FFD45A;font-weight:700}
.mt-moi5{box-sizing:border-box;width:18px;height:18px;border-radius:50%;background:#FFD45A;border:2.5px solid #fff;box-shadow:0 0 0 5px rgba(255,212,90,.28)}.mt-vi5{width:6px;height:6px;box-sizing:border-box;background:#fff;border:1px solid #0B1A33}
.mt-me5{width:10px;height:10px;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}.mt-ml5{white-space:nowrap;font:italic 500 10.5px/13px Geist,system-ui,sans-serif;color:#BFE3F2;text-shadow:0 0 3px rgba(6,14,30,.95),0 1px 2px rgba(0,0,0,.9);padding:0 2px}
.mt-lnm{font-size:11px;font-weight:600;color:#fff}
.mt-lab{position:absolute;white-space:nowrap;pointer-events:none;font:600 12px Geist,system-ui,sans-serif;color:#DCE4F0;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 8px rgba(9,23,48,.95);letter-spacing:.03em;text-transform:uppercase}
.mt-lab.mt-ms{text-transform:none;font-weight:500;font-size:11px;color:#AEBBD0;letter-spacing:.01em}
.mt-ic{position:absolute;transform:translate(-50%,-50%);pointer-events:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
.mt-moi{position:absolute;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:50%;background:#FFD45A;border:2.5px solid #fff;box-shadow:0 0 0 5px rgba(255,212,90,.28);pointer-events:none;z-index:1}
.mt-moil{position:absolute;white-space:nowrap;pointer-events:none;background:rgba(14,26,51,.88);color:#fff;border-radius:7px;padding:2px 8px;font:600 12.5px Geist,system-ui,sans-serif;z-index:1}
.mt-vide{position:absolute;left:max(24px,calc((100vw - 1240px)/2));bottom:110px;max-width:340px;padding:10px 14px;border-radius:12px;background:rgba(8,16,33,.82);color:#DCE4F0;font-size:13.5px;line-height:1.4;pointer-events:none;z-index:1}.mt-m .mt-vide{left:14px;right:14px;bottom:auto;top:70px;max-width:none}
.mt-sw button:disabled{opacity:.45;cursor:default}
.mt-nfp{display:flex;flex-direction:column;gap:5px;padding:6px 8px 7px;border-radius:14px;background:rgba(10,20,40,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.18);box-shadow:0 2px 10px rgba(0,0,0,.28);color:#fff;pointer-events:auto}
.mt-nft{margin:0 2px;font-size:12.5px;line-height:16px;color:#DCE4F0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mt-nft b{color:#fff;font-weight:650}.mt-nft em{font-style:normal;color:#F6C177}
.mt-nfr{display:flex;align-items:center;gap:6px}.mt-nfb{flex:none;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;border:0;background:#fff;color:#13224A;cursor:pointer}
.mt-nfd{display:flex;gap:3px}.mt-nfd button{display:flex;flex-direction:column;align-items:center;justify-content:center;width:39px;height:38px;padding:0;border-radius:9px;border:1px solid transparent;background:rgba(255,255,255,.07);color:#DCE4F0;font:500 10.5px/12px Geist,system-ui,sans-serif;cursor:pointer;font-variant-numeric:tabular-nums}
.mt-nfd button b{font-size:14px;line-height:16px;font-weight:700;color:#fff}.mt-nfd button[aria-pressed=true]{background:#fff;color:#5B6680}.mt-nfd button[aria-pressed=true] b{color:#13224A}
.mt-d .mt-nfd button{width:46px}.mt-m .mt-nft.mt-nfs{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:32px}.mt-nfm{position:absolute;left:14px;right:14px;z-index:2;display:flex;justify-content:center;pointer-events:none}.mt-nfm .mt-nfp{max-width:100%}
.mt-nfl{display:inline-flex;align-items:center;gap:3px}.mt-nfl i{display:inline-block;width:22px;height:10px;border-radius:2px}.mt-nfl span{font-size:10.5px;opacity:.9;margin-right:5px}
.mt-cam img.mt-nfi{animation:mtf .3s ease-out}.mt-cam img.mt-soc{transition:opacity .9s ease-in-out}.mt-cam .mt-ct{z-index:3}@media (prefers-reduced-motion:reduce){.mt-cam img.mt-nfi{animation:none}.mt-cam img.mt-soc{transition:none}}
.mt-nfp2{width:100%;max-width:420px}.mt-slw{position:relative;flex:1;min-width:0;height:40px}.mt-slw .rng{position:absolute;left:0;right:0;top:0;width:100%;height:26px}.mt-slw .rng::-webkit-slider-runnable-track{background:linear-gradient(90deg,#4C8DFF var(--p),#3B4D59 var(--p))}.mt-slw .rng::-moz-range-track{background:linear-gradient(90deg,#4C8DFF var(--p),#3B4D59 var(--p))}.mt-slj{position:absolute;left:0;right:0;top:24px;height:16px;pointer-events:none}.mt-slj span{position:absolute;top:0;transform:translateX(-50%);font:500 10px/15px Geist,system-ui,sans-serif;color:#9FB0C6;white-space:nowrap;letter-spacing:-.01em;font-variant-numeric:tabular-nums}.mt-slj span b{margin-left:1px;font-weight:600;color:#C9D5E4}.mt-slj span.on,.mt-slj span.on b{color:#fff;font-weight:700}.mt-slj i{position:absolute;top:-15px;width:1px;height:8px;background:rgba(255,255,255,.5);transform:translateX(-.5px)}
.mt-d .mt-top{left:max(24px,calc((100vw - 1240px)/2));top:22px;width:min(560px,calc(100vw - 540px));gap:14px}
.mt-ti1{display:flex;align-items:baseline;gap:10px}.mt-d .mt-ti1 h1{font-size:30px}.mt-d .mt-ti1 p{margin:0;font-size:13px;white-space:nowrap}
.mt-an{margin:0;font-size:16px;font-weight:600;color:#fff;line-height:1.3;white-space:nowrap}
.mt-va.mt-top{top:16px;gap:6px}.mt-va .mt-seg{margin-top:4px}.mt-va~.mt-gr,.mt-va .mt-gr{height:160px}.mt-va .mt-pl{font-size:12.5px;padding:3px 10px}
.mt-seg{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(10,20,40,.78);border:1px solid rgba(255,255,255,.22);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.mt-seg button{height:28px;padding:0 11px;border:0;border-radius:999px;background:transparent;color:#DCE4F0;font:600 13px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}.mt-seg button[aria-pressed=true]{background:#fff;color:#13224A}.mt-seg button:disabled{opacity:.45;cursor:default}
.mt-d.mt-vb .mt-bar{left:0;top:0;width:auto;right:calc(max(16px,calc((100vw - 1240px)/2)) + 404px);flex-direction:row;align-items:center;gap:12px;padding:10px 16px 10px max(24px,calc((100vw - 1240px)/2));background:rgba(8,16,33,.74);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border-bottom:1px solid rgba(255,255,255,.08);flex-wrap:wrap}
.mt-vb .mt-ti1 h1{font-size:22px}.mt-vb .mt-an{font-size:14.5px}.mt-sep{width:1px;height:18px;background:rgba(255,255,255,.25)}.mt-vb .mt-pl{font-size:12px;padding:2px 9px}
.mt-vb .mt-sb{min-height:48px}.mt-vb .mt-sb .mt-seg{background:rgba(255,255,255,.06);margin-right:6px}.mt-vb .mt-sb .mt-seg button{height:24px;font-size:12.5px;padding:0 10px}
.mt-m .mt-top{left:14px;right:14px;top:10px;gap:3px}.mt-m .mt-ti{display:flex;align-items:baseline;gap:9px;min-width:0}.mt-m .mt-ti h1{font-size:22px;line-height:1.15}.mt-m .mt-ti p{margin:0;font-size:12.5px;white-space:nowrap}.mt-m .mt-gr{height:110px}
.mt-un{margin:0;max-width:100%;font-size:13px;line-height:1.35;color:#E6ECF5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.mt-un i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#7FB2F0}.mt-un i.mt-p1{background:#F6A54C}.mt-un i.mt-p2{background:#E5483A}.mt-un i.mt-p3{background:#FFD45A}
.mt-bas{position:absolute;left:0;right:0;z-index:2;overflow-x:auto;scrollbar-width:none;padding:0 14px}.mt-bas::-webkit-scrollbar{display:none}.mt-m .mt-sw{flex-wrap:nowrap}.mt-m .mt-sw button{flex:none;height:36px;padding:0 12px;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.mt-ti2{position:relative;background:#fff;color:#13224A;border-radius:18px 18px 0 0;z-index:3;box-shadow:0 -6px 18px rgba(0,0,0,.25)}.mt-ti2::before{content:"";display:block;width:42px;height:5px;border-radius:3px;background:#D5D0C6;margin:8px auto 0}
.mt-lgm{margin:0;padding:0 16px 16px;font-size:11.5px;color:#5B6680;line-height:1.5;display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center}.mt-lgm .mt-lg i{border-color:#fff;box-shadow:0 0 0 1px rgba(19,34,74,.35)}.mt-lgm .mt-lg i.mt-v{border-color:#8A93A6}
/* fiche */
.mt-fi{padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-width:0}.mt-lab2{margin:0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5B6680}
.mt-nm{display:flex;align-items:flex-start;gap:10px;justify-content:space-between}.mt-nm h2{margin:0;font:700 28px/1.1 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A}.mt-nm span{display:block;font-size:13px;color:#5B6680;margin-top:3px}
.mt-x{flex:none;border:1px solid #DCD6CA;background:#fff;border-radius:999px;width:32px;height:32px;cursor:pointer;color:#13224A;font-size:17px;line-height:1}
.mt-bd{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:700;align-self:flex-start}.mt-bd i{display:block;width:9px;height:9px;border-radius:50%;background:currentColor}
.mt-b-ouvert{background:#E3F4E8;color:#1D6B3B}.mt-b-partiel{background:#EEF6DA;color:#4B6512}.mt-b-ferme{background:#ECEEF2;color:#4D5566}.mt-b-nc,.mt-b-inconnu{background:#FFF3E0;color:#8A4B00}
.mt-big{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.mt-big b{font:700 32px/1.05 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:#13224A;font-variant-numeric:tabular-nums}.mt-big span{font-size:13px;color:#5B6680}
.mt-niv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.mt-niv>div{display:flex;flex-direction:column;gap:3px;min-width:0}.mt-niv em{font-style:normal;font-size:11.5px;color:#5B6680;display:flex;align-items:center;gap:5px}.mt-niv em i{display:block;width:9px;height:9px;border-radius:50%}.mt-niv b{font-size:15px;font-variant-numeric:tabular-nums}.mt-niv b small{font-weight:400;color:#5B6680;font-size:12px}.mt-niv span{display:block;height:5px;border-radius:3px;background:#EEF1F5;overflow:hidden}.mt-niv span i{display:block;height:100%}
.mt-dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}.mt-dl div{min-width:0}.mt-dl dt{font-size:12px;color:#5B6680}.mt-dl dd{margin:1px 0 0;font-size:15.5px;font-weight:650;color:#13224A;line-height:1.3;font-variant-numeric:tabular-nums}.mt-dl dd small{display:block;font-size:12.5px;font-weight:400;color:#5B6680}
.mt-src{margin:0;font-size:12px;color:#5B6680;line-height:1.45}.mt-src a{color:#13224A}
.mt-na{background:#FFF6E8;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.45;color:#5C3A00}.mt-info{background:#EEF3FA;color:#2D4A7A}
.mt-sec{border-top:1px solid #E6E2DA;padding-top:12px;display:flex;flex-direction:column;gap:8px}.mt-sec h3{margin:0;font-size:14.5px;color:#13224A;display:flex;justify-content:space-between;gap:10px;align-items:baseline}.mt-sec h3 small{font-weight:400;color:#5B6680;font-size:12px}
.mt-jr{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;font-size:13.5px;line-height:1.35}.mt-jr b{font-weight:650}
.mt-av{display:flex;align-items:center;gap:10px;font-size:13.5px;line-height:1.35}
.mt-lk{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer;text-decoration:none}
.mt-lks{display:flex;flex-wrap:wrap;gap:8px}
.mt-ls{margin:0;padding:0;list-style:none;font-size:13.5px}.mt-ls li{border-top:1px solid #EEEAE3}.mt-ls button{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 10px;align-items:center;width:100%;padding:8px 0;background:none;border:0;cursor:pointer;text-align:left;font:inherit;color:#13224A}.mt-ls button>span:nth-child(2){min-width:0}.mt-ls small{display:block;color:#5B6680;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mt-ls b{font-variant-numeric:tabular-nums}.mt-dot{display:block;width:11px;height:11px;border-radius:50%;border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(19,34,74,.35)}.mt-dot.mt-v{background:#fff;box-shadow:0 0 0 1.5px #8A93A6}
/* sections */
.mt-ch{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.mt-ch button{border:1px solid #DCD6CA;background:#fff;border-radius:999px;padding:6px 13px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}.mt-ch button[aria-pressed=true]{background:#13224A;border-color:#13224A;color:#fff}
.mt-q{display:flex;align-items:center;gap:8px;border:1px solid #DCD6CA;border-radius:12px;padding:0 12px;height:42px;max-width:420px;margin-bottom:12px;background:#fff}.mt-q input{flex:1;border:0;outline:0;font:500 15px Geist,system-ui,sans-serif;color:#13224A;background:none;min-width:0}
.mt-tb{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}.mt-tb th{font-size:12px;font-weight:500;color:#5B6680;text-align:left;padding:6px 8px;border-bottom:1px solid #E6E2DA;white-space:nowrap}.mt-tb td{padding:9px 8px;border-bottom:1px solid #F0ECE5;vertical-align:middle}.mt-tb tr.mt-cl{cursor:pointer}.mt-tb tr.mt-cl:hover td{background:#F8F6F1}.mt-tb td small{display:block;color:#5B6680;font-size:12px}.mt-tw{overflow-x:auto}
.mt-pv{display:inline-flex;gap:3px;vertical-align:middle;margin-left:6px}.mt-pv i{display:block;width:16px;height:5px;border-radius:2px;background:#EEF1F5;overflow:hidden;position:relative}.mt-pv i b{position:absolute;left:0;top:0;bottom:0}
.mt-mer{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.mt-mer button{display:flex;gap:10px;align-items:center;border:1px solid #E6E2DA;border-radius:12px;background:#fff;padding:8px;cursor:pointer;text-align:left;font:inherit;color:#13224A}.mt-mer button>span:last-child{display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:1.35;min-width:0}
.mt-g2{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:22px;align-items:start}.mt-mu{color:#5B6680}.mt-h3{margin:0 0 8px;font-size:15px}
.mt-rg{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}.mt-rg>div{border:1px solid #E6E2DA;border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.45}.mt-rg strong{display:block;font-size:14px;margin-bottom:2px}
.mtn.mt-avw{max-width:none;margin:0;padding:0}.mtn.mt-avw .avl{margin-top:0;border-color:#E6E2DA}.mtn.mt-avw .avl h2{margin:0;font-size:20px}
.mt-more{display:block;width:100%;margin-top:8px;border:1px solid #E6E2DA;background:#fff;border-radius:10px;padding:10px 12px;font:600 13.5px Geist,system-ui,sans-serif;color:#13224A;cursor:pointer}
@media (max-width:899px){.mt-fi{padding:12px 16px 16px}.mt-nm h2{font-size:25px}.mt-big b{font-size:28px}.mt-g2{grid-template-columns:1fr}.mt-tb{font-size:13px}.mt-tb .mt-h{display:none}}`;
  const css = () => { if (!document.getElementById('css-montagne2')) { const s = document.createElement('style'); s.id = 'css-montagne2'; s.textContent = CSS; document.head.appendChild(s); } };

  // ---------- déplacement et zoom de la carte du haut : même code que la page Cyclones (Geste), avec une vue de départ facultative (v1, ta ville)
  // repères (stations, chiffres, noms, frontières, ta ville) masqués d'un toucher sur l'œil : plus retenu d'une visite à l'autre (16/12, Raph : un œil touché
  // par mégarde laissait la carte « sans rien » à chaque retour) ; l'ancien réglage gardé dans le navigateur est effacé
  const REP = 'emb-montagne-reperes';
  try { localStorage.removeItem(REP); } catch (e) { /* navigation privée */ }
  const PINCE = 'emb-cy-pince';         // même clé que Cyclones : déjà zoomé une fois, l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, v1, borne: borneP, mob, rendu, outils, extra, onTap, onSurvol }) {
    // bornes du zoom lues à chaque geste (la molette est branchée une fois : elle doit voir le zoom maximum relevé quand le relief net arrive)
    const bR = useRef(borneP); bR.current = borneP; const borne = n => bR.current(n);
    const [v, setV] = useState(() => borne(v1 || v0)), vr = useRef(v), el = useRef(null), G = useRef({ p: new Map(), dr: null, pin: null, raf: 0, tap: null, multi: false, pal: PAL(v.s), k0: v.s, x0: v.x, y0: v.y }), [aide, setAide] = useState(false), [deja, setDeja] = useState(vu);
    // fluidité : pendant un glisser ou un pincement, la vue est écrite directement dans trois variables CSS (--k zoom, --tx, --ty décalage) que lisent
    // l'image et tous les repères ; pas de nouveau rendu Preact à chaque image. Rendu seulement à la fin du geste ou au passage d'un palier de zoom (PAL).
    //  - glisser (zoom inchangé) : seulement deux « transform » posés directement (image, calque des repères), aucun recalcul de style des repères ;
    //  - pincer ou molette (zoom qui change) : la variable --k (et --tx, --ty) change ; chaque repère se replace par calc(), sans rendu Preact.
    const vars = (b, plein) => { const e = el.current; if (!e) return; const g = G.current, cam = e.querySelector('.mt-cam'), rp = e.querySelector('.mt-rp');
      if (cam) cam.style.transform = `translate(${b.x}px,${b.y}px) scale(${b.s})`;
      if (plein || Math.abs(b.s - g.k0) > 1e-6) { g.k0 = b.s; g.x0 = b.x; g.y0 = b.y; e.style.setProperty('--k', b.s); e.style.setProperty('--tx', b.x + 'px'); e.style.setProperty('--ty', b.y + 'px'); if (rp) rp.style.transform = ''; }
      else if (rp) rp.style.transform = `translate(${(b.x - g.x0).toFixed(1)}px,${(b.y - g.y0).toFixed(1)}px)`; };
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; vars(b, true); g.pal = PAL(b.s); setV(b); return; }
      if (!g.raf) g.raf = requestAnimationFrame(() => { g.raf = 0; const c = vr.current; if (PAL(c.s) !== g.pal) { g.pal = PAL(c.s); vars(c, true); setV(c); } else vars(c); }); };
    const zoomA = (f, px, py, net) => { const a = vr.current, s = borne({ ...a, s: a.s * f }).s; pose({ s, x: px - (px - a.x) * s / a.s, y: py - (py - a.y) * s / a.s }, net); };
    const pince = () => { const [a, b] = [...G.current.p.values()], r = el.current.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    const glisse = (id, x, y) => { G.current.dr = { id, x, y, vx: vr.current.x, vy: vr.current.y, bouge: false }; };
    const cap = id => { try { if (el.current && !el.current.hasPointerCapture(id)) el.current.setPointerCapture(id); } catch (x) { /* pointeur déjà parti */ } };
    // survol : la souris sans bouton, ou un appui long (0,45 s sans bouger) du doigt ; l'appui long ne choisit pas de station
    const survol = (x, y, t) => { if (!onSurvol || !el.current) return; if (x == null) { onSurvol(null); return; } const r = el.current.getBoundingClientRect(); onSurvol(x - r.left, y - r.top, vr.current, t); };
    const down = e => { if (e.pointerType === 'mouse' && e.button) return; const g = G.current, P = g.p; if (P.size >= 2) return;
      P.set(e.pointerId, [e.clientX, e.clientY]); clearTimeout(g.lp); g.long = false;
      if (P.size === 1) { g.multi = false; glisse(e.pointerId, e.clientX, e.clientY);
        if (e.pointerType !== 'mouse' && onSurvol) g.lp = setTimeout(() => { const d = g.dr; if (d && !d.bouge && g.p.size === 1) { g.long = true; survol(d.x, d.y, true); } }, 450); }
      else { clearTimeout(g.lp); P.forEach((_, id) => cap(id)); g.dr = null; g.multi = true; const q = pince(), a = vr.current; g.pin = { ...q, s: a.s, fx: (q.x - a.x) / a.s, fy: (q.y - a.y) / a.s }; } };
    const move = e => { const g = G.current, P = g.p; if (e.pointerType === 'mouse' && !e.buttons && !P.size) { survol(e.clientX, e.clientY, false); return; } if (!P.has(e.pointerId)) return; if (e.pointerType === 'mouse' && !e.buttons) { up(e); return; }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      const q0 = g.pin; if (q0 && P.size === 2) { const q = pince(), s = borne({ ...vr.current, s: q0.s * q.d / q0.d }).s; pose({ s, x: q.x - q0.fx * s, y: q.y - q0.fy * s }); if (!deja && Math.abs(s - q0.s) > .05) { setDeja(true); try { localStorage.setItem(PINCE, '1'); } catch (x) { /* navigation privée */ } } return; }
      const d = g.dr; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.bouge && Math.abs(dx) + Math.abs(dy) > 5) { d.bouge = true; cap(e.pointerId); clearTimeout(g.lp); survol(null); } if (!d.bouge) return;
      pose({ s: vr.current.s, x: d.vx + dx, y: d.vy + dy }); };
    const up = e => { const g = G.current, P = g.p; if (!P.delete(e.pointerId)) return; clearTimeout(g.lp);
      if (g.long && !P.size) { g.long = false; g.dr = null; g.pin = null; pose(vr.current, true); return; }   // fin d'un appui long : la bulle reste, aucune station choisie
      if (P.size === 1) { g.pin = null; const [id, q] = [...P.entries()][0]; glisse(id, q[0], q[1]); return; }
      const d = g.dr; g.dr = null; g.pin = null;
      if (d && !d.bouge && !g.multi && e.type === 'pointerup' && el.current) { const n = performance.now(), t = g.tap, r = el.current.getBoundingClientRect();
        if (t && n - t.n < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { g.tap = null; zoomA(2, e.clientX - r.left, e.clientY - r.top, true); return; }
        g.tap = { n, x: e.clientX, y: e.clientY }; onTap && onTap(e.clientX - r.left, e.clientY - r.top, vr.current); }   // simple toucher : choisir la station la plus proche
      pose(vr.current, true); };
    useEffect(() => { const x = el.current; if (!x) return; let tAide = 0;
      const f = e => { const r = x.getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1; if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) survol(null);
        // fin d'un mouvement de molette (0,18 s sans nouvel élan) : vue posée « nette », comme à la fin d'un geste (le relief net se redessine pour la zone visible)
        const fin = () => { clearTimeout(G.current.wq); G.current.wq = setTimeout(() => pose(vr.current, true), 180); };
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomA(Math.pow(1.45, -cl(e.deltaY * k / 100, -.6, .6)), e.clientX - r.left, e.clientY - r.top); fin(); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const a = vr.current; pose({ ...a, x: a.x - e.deltaX * k }); fin(); return; }
        if (!mob) { setAide(true); clearTimeout(tAide); tAide = setTimeout(() => setAide(false), 1800); } };
      x.addEventListener('wheel', f, { passive: false }); return () => { x.removeEventListener('wheel', f); clearTimeout(tAide); cancelAnimationFrame(G.current.raf); }; }, [mob]);
    const vc = vr.current; Object.assign(G.current, { k0: vc.s, x0: vc.x, y0: vc.y });
    const b0 = borne(v0), libre = Math.abs(vc.s - b0.s) > .01 || Math.abs(vc.x - b0.x) > 1 || Math.abs(vc.y - b0.y) > 1, zoome = Math.abs(vc.s - 1) > .01;
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    const bt = (lab, d, f) => html`<button type="button" class="mt-ob" aria-label=${lab} title=${lab} onClick=${f}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d=${d}/></svg></button>`;
    return html`<div class="mt-ge" ref=${el} style=${`touch-action:${zoome ? 'none' : 'pan-y'};--k:${vc.s};--tx:${vc.x}px;--ty:${vc.y}px`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up} onPointerLeave=${e => { if (e.pointerType === 'mouse' && !G.current.p.size) survol(null); }}>${rendu(vc)}</div>
      <div class="mt-ou" style=${outils}>${extra}${!mob && bt('Dézoomer', 'M5 12h14', () => zoomA(1 / 1.6, ...r0(), true))}${!mob && bt('Zoomer', 'M5 12h14M12 5v14', () => zoomA(1.6, ...r0(), true))}
        ${libre ? html`<button type="button" class="mt-ens" onClick=${() => pose(v0, true)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Vue d’ensemble</button>${mob && !deja && html`<span class="mt-ai mt-ai2">Pincez pour zoomer</span>`}`
          : mob && !deja && html`<span class="mt-ai">Pincez pour zoomer</span>`}</div>
      ${aide && html`<div class="mt-aw" role="status">Pour zoomer : Ctrl + molette, ou pincez le pavé tactile</div>`}`;
  }

  // paliers de zoom : le placement des repères est calculé une fois par palier (en coordonnées de carte), puis seulement déplacé ; changer de palier = nouveau placement (fondu court)
  const PALS = [1, 1.4, 2, 2.8, 4, 5.6, 8, 11.3, 16, 22.6, 32],   // au-delà de ×8 : zoom du relief net (tuiles d'altitude), jusqu'à ×32 (un massif ou un domaine ; ×64 chargeait deux fois plus, choix de Raph)
    PAL = s => PALS.reduce((a, p) => s >= p - 1e-3 ? p : a, 1);
  // étiquettes sans chevauchement : obstacles {b: [x0, y0, x1, y1]} d'abord, puis étiquettes {x, y (milieu), t, t2 (texte court de repli), f, ancre, p, alt}, de la plus prioritaire à la moins ;
  // celles qui ne tiennent pas (même raccourcies) ne sont pas posées : le point reste
  const place = (L, W, H) => { const pris = L.filter(l => l.b).map(l => l.b), out = [];
    L.filter(l => !l.b).sort((a, b) => b.p - a.p).forEach(l => {
      for (const t of [l.t, l.t2].filter(Boolean)) { const w = String(t).length * l.f * .6 + (l.pad ?? 12), h = l.f + (l.padv ?? 6); let fait = false;
        for (const [x, an, dy] of [[l.x, l.ancre || 'middle', 0], ...(l.alt || [])]) { const y = l.y + dy, x0 = an === 'start' ? x : an === 'end' ? x - w : x - w / 2, b = [x0 - 1, y - h / 2, x0 + w + 1, y + h / 2];
          if (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2) continue;
          if (!pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) { pris.push(b); out.push({ ...l, t, court: t !== l.t, x0, y0: b[1], w, h }); fait = true; break; } }
        if (fait) break; } });
    return out; };

  // contrôle des hauteurs MESURÉES (montagnes.json : Météo-France, SLF), sur les mesures de moins de 36 h (STm) :
  //  - 0 cm : jamais affiché (pas de neige au point de mesure, rien à montrer) ;
  //  - neige à basse altitude alors qu'une station à moins de 25 km, au moins 300 m plus haut, mesure 0 cm (et 15 cm au plus ici) : capteur douteux ;
  //  - sous 900 m, 10 cm au plus, alors que toutes les stations à moins de 25 km et à ±300 m d'altitude mesurent 0 cm : isolée, douteuse ;
  //  - saut de plus de 80 cm en 24 h dans la série du point : douteux ;
  //  - très loin du bulletin d'avalanche du massif à la même altitude (±300 m) : moins de la moitié moins 10 cm, ou plus de 1,5 fois plus 15 cm.
  // Retour : { ok : mesures affichables (≥ 1 cm, vraisemblables), ecart : [{ m, r : raison }], zero : nombre de 0 cm }
  let VMC = null;   // dernier contrôle des mesures (voir STm dans la page)
  const verifMes = (STm, BR, massif) => { const ok2 = [], ecart = []; let zero = 0;
    const dk = (a, b, c, d) => 111.2 * Math.hypot(a - c, (b - d) * Math.cos((a + c) * Math.PI / 360));
    for (const m of STm) { if (!(m.hs >= 1)) { zero++; continue; } const z = m.z, V = ok(z) ? STm.filter(o => o !== m && ok(o.z) && ok(o.hs) && dk(m.la, m.lo, o.la, o.lo) < 25) : [];
      let r = null;
      const h0 = V.find(o => o.z >= z + 300 && o.hs < 1); if (!ok(z)) r = 'altitude du point inconnue';
      else if (m.hs <= 15 && h0) r = `${Math.round(m.hs)} cm à ${NBm(z)} m alors que ${h0.n}, ${NBm(h0.z)} m, plus haut, mesure 0 cm`;
      else { const P = V.filter(o => Math.abs(o.z - z) <= 300); if (z < 900 && m.hs <= 10 && P.length && P.every(o => o.hs < 1)) r = `${Math.round(m.hs)} cm à ${NBm(z)} m, seule : ${P.slice(0, 2).map(o => o.n).join(' et ')} (même altitude) ${P.length > 1 ? 'mesurent' : 'mesure'} 0 cm`; }
      const h = (m.h || []).filter(ok); if (!r && h.length >= 2 && Math.abs(h[h.length - 1] - h[h.length - 2]) > 80) r = `saut de ${Math.round(h[h.length - 1] - h[h.length - 2])} cm en 24 h`;
      if (!r && BR && ok(z) && m.src === 'mf') { const b = massif(m.la, m.lo), niv = b && b.enn && Array.isArray(b.enn.niv) ? b.enn.niv.filter(x => ok(x[0])).sort((x, y) => Math.abs(x[0] - z) - Math.abs(y[0] - z))[0] : null, v = niv ? [niv[1], niv[2]].filter(ok) : [];
        if (niv && v.length && Math.abs(niv[0] - z) <= 300 && (m.hs < Math.min(...v) * .5 - 10 || m.hs > Math.max(...v) * 1.5 + 15)) r = `${Math.round(m.hs)} cm, loin du bulletin d’avalanche ${b.n} (${Math.min(...v)} à ${Math.max(...v)} cm vers ${NBm(niv[0])} m) : point exposé au vent ou capteur douteux`; }
      if (r) ecart.push({ m, r }); else ok2.push(m); }
    return { ok: ok2, ecart, zero }; };
  // prévision du jour i d'une station suivie (montagne.json) : icône du ciel (même règle que la page de la station)
  const icJ = d => d.rj > 1 ? (d.nei[1] > .5 ? 'neige' : 'pluie2') : M.ico ? M.ico(0, 0, d.c, true) : 'soleil';
  const kDemain = () => paris(Date.now() + 864e5).k;

  // variante A choisie par Raph (14/12) : titre + une ligne + couches compactes (le code de la variante B reste inactif)
  const VAR = 'a';
  return function Montagne() {
    const pnF = E.usePnx('montagne', E.useMob());   // panneau d'infos fermé par la croix (ordinateur ; app.js usePnx)
    const mob = useMob(), topR = useRef(null), ficheR = useRef(null), PX = useRef([]), planC = useRef(new Map()),   // PX : positions à l'écran du dernier dessin (choisir une station d'un simple toucher)
      [boite, setBoite] = useState(null), [, setPolice] = useState(0);
    const [rep, setRep] = useState(true);
    const basculeRep = () => setRep(x => !x);
    const [couche, setCouche] = useState('neige'), [sel, setSel] = useState(null), [vue, setVue] = useState(1), [zOk, setZOk] = useState(false), [finG, setFinG] = useState(null), [serG, setSerG] = useState(null), serC = useRef(new Map()), [filtre, setFiltre] = useState('ouvertes'), [q, setQ] = useState(''), [tout, setTout] = useState(false);
    const [jn, setJn] = useState(1), [lec, setLec] = useState(false), [nfZ, setNfZ] = useState(0), nfC = useRef(new Map()), nfP = useRef(1), nfVu = useRef(new Set()), nfAuto = useRef(false), [sv, setSv] = useState(null), valC = useRef(new Map()), [, setValZ] = useState(0);   // neige fraîche et soleil : jour choisi (1 = demain), lecture, images chargées, couches déjà ouvertes, défilement automatique
    // neige à venir : moment du curseur en heures depuis le début du calcul (nT, valeur « posée », redessin de la page) et sa valeur vivante (ntR, à chaque image) ;
    // soleil : jour précédent gardé dessous pendant le fondu
    const [nT, setNT] = useState(0), ntR = useRef(0), nfM = useRef({ k: -1, t: 0, maj: 0, raf: 0, att: null }), nxImg = useRef(null), nxRng = useRef(null), nxTxt = useRef(null);
    // soleil : moment vivant { a, b, f } (jour a, jour b mêlé à f), images des jours, animation en cours, dernier jour posé ; relief net : grilles fines chargées (images),
    // dessins demandés à la couche colorée, couche nette du moment (lit), relief déjà affiché (gardé tant qu'on reste zoomé, d'une couche à l'autre)
    const soV = useRef({ a: 1, b: 1, f: 0 }), soIm = useRef([]), soA = useRef(0), soJ = useRef(1), grI = useRef(new Map()), finAbo = useRef(new Set()), litR = useRef(null), relVu = useRef(false), relGR = useRef(null), [, setGrZ] = useState(0);
    const finDessin = () => finAbo.current.forEach(f => f()), litF = useRef(c => litR.current ? litR.current(c) : null).current, aboF = useRef(f => { finAbo.current.add(f); return () => finAbo.current.delete(f); }).current;
    const [SK, setSK] = useState(undefined), [NJ, setNJ] = useState(undefined), [MO, setMO] = useState(undefined), [CT, setCT] = useState(null), [mg, setMg] = useState(undefined), [bra, setBra] = useState(undefined);
    useEffect(() => { css(); const t0 = document.title; document.title = 'Montagne et ski · Embellie'; document.body.classList.add('ocean'); scrollTo(0, 0);
      const J = u => fetch((window.DATA_BASE || '') + u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
      J('d/skiradar.json').then(o => setSK(o && Array.isArray(o.s) && o.s.length ? o : null));
      (E.charge ? E.charge('neige').catch(() => null) : J('d/neige/jour.json')).then(j => setNJ(j || null));
      fetch(E.img('neige', 'montagnes.json'), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => setMO(o && o.montagnes ? o.montagnes : null)).catch(() => setMO(null));
      fetch('img/contours.json').then(r => r.ok ? r.json() : null).then(setCT).catch(() => {});
      if (M.chargeMG) M.chargeMG().then(() => setMg(M.MG())).catch(() => setMg(null)); else setMg(null);
      if (M.chargeBRA) M.chargeBRA().then(b => setBra(b || null)); else setBra(null);
      document.fonts && document.fonts.ready.then(() => setPolice(1)); const f = () => setPolice(x => x + 1); addEventListener('resize', f);
      return () => { document.title = t0; document.body.classList.remove('ocean'); removeEventListener('resize', f); }; }, []);
    // rectangles réellement occupés par le titre, la réponse et les boutons posés sur la carte : aucune étiquette ne se pose dessous
    useEffect(() => { const e = topR.current; if (!e) return; const mp = e.parentElement.getBoundingClientRect(), R = [];
      [...e.children].forEach(k => [...(k.children.length ? k.children : [k])].forEach(z => { const g = document.createRange(); g.selectNodeContents(z); const u = z.tagName === 'BUTTON' || z.tagName === 'SPAN' || z.tagName === 'DIV' ? z.getBoundingClientRect() : g.getBoundingClientRect();
        if (u.width > 0) R.push([u.left - mp.left, u.top - mp.top, u.right - mp.left, u.bottom - mp.top].map(Math.round)); }));
      const cle = JSON.stringify(R); if (cle !== JSON.stringify(boite && boite.R)) setBoite({ R, b: Math.max(0, ...R.map(q => q[3])) }); });
    const CF = NJ && NJ.carte_fr && NJ.carte_fr.carte ? NJ.carte_fr : null, vq = NJ && NJ.maj ? '?v=' + NJ.maj.replace(/\D/g, '') : '', url = f => E.img('neige', f) + vq;
    // neige fraîche prévue (carte_fr.avenir) : couche « Neige à venir » ; sans elle, l'ancienne couche (épaisseur au sol et chiffres des stations)
    const AV = NJ && NJ.carte_fr && NJ.carte_fr.avenir && Array.isArray(NJ.carte_fr.avenir.jours) && NJ.carte_fr.avenir.jours.length ? NJ.carte_fr.avenir : null, NAV = AV ? AV.jours.length : 0;
    // soleil prévu (carte_fr.soleil) : couche « Soleil », heures de soleil de chaque jour J+1 … J+7 sur le relief (mer de nuages comprise) ; sans elle, l'ancienne couche (icônes du ciel de demain)
    const SO = NJ && NJ.carte_fr && NJ.carte_fr.soleil && Array.isArray(NJ.carte_fr.soleil.jours) && NJ.carte_fr.soleil.jours.length ? NJ.carte_fr.soleil : null;
    // heures de soleil d'une station suivie pour un jour de sa prévision (d.p.k) : { h : heures en haut des pistes, plafonnées à la durée possible ; p : durée possible ; x : part du jour au soleil }
    const soIdx = k => SO ? SO.jours.findIndex(j => { const [y, m, dd] = j.jour.split('-').map(Number); return paris(Date.UTC(y, m - 1, dd, 12)).k === k; }) : -1;
    const soD = (f, d) => { const i = d && d.p ? soIdx(d.p.k) : -1, a = i >= 0 && f && SO.stations && SO.stations[f.id] && SO.stations[f.id][i]; if (!a || !ok(a[0])) return null;
      const p = SO.jours[i].poss || 8.5, h = Math.min(a[0], p); return { h, p, x: cl(h / p, 0, 1) }; };
    // heures affichées (pastilles, phrases, fiche) : jamais plus que la durée du jour possible (plafond, puis arrondi ; vers le bas si l'arrondi la dépasserait)
    const hS = (h, p) => { h = Math.min(h, p); const n = Math.round(h); return n > p ? Math.floor(p) : n; };
    // ciel d'une journée (fiche des stations, « Grand soleil demain », tri « Soleil demain ») : d'après les MÊMES heures de soleil que la carte quand elles existent,
    // seuils SO_GS / SO_EC de la durée du jour possible : grand soleil ≥ 75 %, éclaircies 30 à 75 %, gris < 30 % ; vent fort, neige ou pluie : l'ancien avis reste.
    // Sans heures de soleil (carte absente, jour au-delà) : l'ancien avis (nébulosité totale, app.js, avis)
    const SO_GS = .75, SO_EC = .3;
    const avisJ = (f, d) => { const a = f && f.A && d ? f.A[d.i] : null, s = soD(f, d); if (!s || !a || a[0] === 0 || d.rj > 4 || d.g >= 60) return a || null;
      const nf = d.i > 0 && f.J[d.i - 1] && f.J[d.i - 1].nei[1] > 5;
      return s.x >= SO_GS ? [3, nf ? 'Soleil et neige fraîche' : 'Grand soleil'] : s.x >= SO_EC ? [2, nf ? 'Éclaircies et neige fraîche' : 'Éclaircies'] : d.rj > 1 ? [1, 'Quelques flocons'] : [2, 'Gris mais sec']; };
    const icS = (f, d) => { const s = d.rj > 1 ? null : soD(f, d); return s && M.ico ? M.ico(0, 0, 1 - s.x, true) : icJ(d); };   // icône du ciel : même règle, nébulosité = 1 - part au soleil
    // neige à venir sur un axe du temps réel (heures depuis t0) : étapes = maintenant (pas encore de neige), puis la fin de chaque jour (cumul) ;
    // entre deux étapes, l'image suivante apparaît en fondu selon le moment. HT : fin du dernier jour.
    const t0AV = AV ? Date.parse(String(AV.t0).replace(/T(\d\d)Z$/, 'T$1:00Z')) : NaN, EJ = AV ? AV.jours.map(j => finJ(j.jour)) : [], HT = AV ? (EJ[EJ.length - 1] - t0AV) / 36e5 : 0;
    const ET = AV ? [{ h: 0, img: null }, ...AV.jours.map((j, k) => ({ h: (EJ[k] - t0AV) / 36e5, img: j.img, zoom: j.zoom, j: k + 1 }))] : [];
    const seg = h => { let i = 0; while (i < ET.length - 2 && h >= ET[i + 1].h - 1e-6) i++; const a = ET[i], b = ET[i + 1]; return [i, b ? Math.min(1, Math.max(0, (h - a.h) / Math.max(1e-6, b.h - a.h))) : 0]; };
    const jourH = h => { const t = t0AV + h * 36e5; const k = EJ.findIndex(e => t <= e + 6e4); return k < 0 ? EJ.length : k + 1; };
    // couche jour par jour affichée (même lecteur pour les deux) : SER ; NS jours ; jC jour choisi
    const nfOn = couche === 'avenir' && !!AV, soOn = couche === 'soleil' && !!SO, SER = nfOn ? AV : soOn ? SO : null, NS = SER ? SER.jours.length : 0, jC = SER ? (nfOn ? Math.min(NS, jourH(nT)) : Math.min(Math.max(jn, 1), NS)) : 1;
    // une image chargée une fois (Image gardée) ; rappel à la fin du chargement (nouveau rendu)
    const nfCharge = f => { const C = nfC.current; let e = C.get(f); if (!e) { e = { ok: false, im: new Image() }; C.set(f, e); e.im.onload = () => { e.ok = true; setNfZ(x => x + 1); }; e.im.src = url(f); } return e.ok; };
    useEffect(() => { if (!SER) { setLec(false); return; } if (!relVu.current) SER.jours.forEach(j => nfCharge(j.img)); if (SER.fond) nfCharge(SER.fond);   // zoomé : seulement l'image du jour montré (rendu)
      // à la première ouverture de chaque couche : les jours défilent une fois (de demain à J+7 ; le soleil revient ensuite à demain), sauf si l'animation est réduite dans les réglages
      // carte déjà zoomée (relief net affiché) : pas de défilement, qui chargerait les sept grilles fines et les sept images (≈ 7 Mo, 10 à 14 s) ;
      // le jour montré d'emblée (demain pour le soleil, le cumul complet pour la neige à venir), seule sa grille se charge
      if (!nfVu.current.has(couche)) { nfVu.current.add(couche); const calme = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || relVu.current; setJn(calme && !soOn ? NS : 1); if (nfOn) { ntR.current = calme ? HT : 0; setNT(ntR.current); } nfAuto.current = !calme; setLec(!calme); }
      else { nfAuto.current = false; setLec(false); setJn(soOn ? 1 : NS); if (nfOn) { ntR.current = HT; setNT(HT); } }   // couche rouverte : demain pour le soleil, le cumul complet pour la neige
      if (soOn) { cancelAnimationFrame(soA.current); soV.current = { a: 1, b: 1, f: 0 }; }
      const t = setTimeout(() => { if (SER.fond_zoom && !relVu.current) nfCharge(SER.fond_zoom); }, 1500); return () => clearTimeout(t); }, [couche, !!SER]);
    const momH = h => { if (!AV) return ''; if (h < .5) return 'maintenant'; const t = t0AV + h * 36e5, k = EJ.findIndex(e => Math.abs(e - t) < 30 * 6e4); if (k >= 0) return jLab(AV.jours[k].jour, true);
      const q = paris(t), a = paris(Date.now()); return `${q.k === a.k ? 'aujourd’hui' : q.k === paris(Date.now() + 864e5).k ? 'demain' : q.j + ' ' + q.d}, ${q.h}${NB}h`; };
    // un moment du curseur, à chaque image de l'écran (lecture, curseur tiré) : image du pas suivant (fondu), curseur, heure et couche nette mis à jour directement,
    // sans nouveau rendu de la page ; rendu seulement quand on passe au pas suivant (autres images, pastilles des stations, jour en gras) et à la fin
    const vise = (h, fin) => { const M_ = nfM.current; h = Math.min(HT, Math.max(0, h)); ntR.current = h; const [i, f] = seg(h), im = nxImg.current;
      if (i !== M_.k || fin) { if (im && i > M_.k) im.style.opacity = 1; M_.k = i; setNT(h); } else if (im) im.style.opacity = f.toFixed(3);   // l'image suivante devient la courante : pleine jusqu'au rendu
      const r = nxRng.current; if (r) { r.value = h; r.style.setProperty('--p', (h / HT * 100).toFixed(2) + '%'); }
      const tx = nxTxt.current; if (tx && tx.firstChild) tx.firstChild.data = momH(h);   // le nœud de texte de Preact lui-même : le rendu suivant le retrouve
      finDessin(); };
    // zoomé (relief net affiché), la lecture attend que les grilles fines du moment soient chargées
    const finPret = () => !finAbo.current.size || !litR.current || litR.current(true);
    // rythme de la lecture (fluidité) : le temps de l'horloge, sans plafond de 100 ms par image (une image lente ne ralentit plus la lecture) ; si la grille fine
    // du pas suivant n'est pas encore là, freinage doux jusqu'au bord du pas (au lieu d'un arrêt net), puis reprise douce ; jamais plus vite que la normale.
    // vit(v, dt, pret, reste) : nouvelle vitesse (0 à 1) ; reste : distance jusqu'au bord bloquant, en ms de lecture à vitesse normale (null : rien ne bloque)
    const vit = (v, dt, pret, reste) => { const vm = !pret ? 0 : reste == null ? 1 : Math.min(1, Math.sqrt(2 * Math.max(0, reste) / 300)); return Math.min(vm, v + dt / 400); };
    // la grille fine qui sera nécessaire au pas suivant (neige à venir : fin du jour i + 2 ; soleil : jour a + 2) est-elle chargée ? (seulement zoomé)
    const finSuiv = fn => !finAbo.current.size || !litR.current || !fn || !!grR(fn);
    useEffect(() => { nfM.current.k = seg(nT)[0]; });
    useEffect(() => { if (!nfOn || !lec) return;   // lecture : un jour en 1,1 s (≈ 22 h par seconde), en continu, à chaque image de l'écran
      let raf = 0, h = ntR.current >= HT - .01 ? 0 : ntR.current, tl = performance.now(), v = 1;
      const pas = now => { const dt = Math.min(250, now - tl); tl = now; const [i] = seg(h), la = e => !e || !e.j || finSuiv(AV.jours[e.j - 1].fin), bord = !la(ET[i + 1]) ? h : !la(ET[i + 2]) ? ET[i + 1].h : null;
        v = vit(v, dt, finPret(), bord == null ? null : (bord - h) / 24 * 1100); h = Math.min(HT, bord == null ? h + v * dt / 1100 * 24 : Math.min(bord, h + v * dt / 1100 * 24));
        if (h >= HT) { vise(HT, true); nfAuto.current = false; setLec(false); return; } vise(h); raf = requestAnimationFrame(pas); };
      raf = requestAnimationFrame(pas); return () => cancelAnimationFrame(raf); }, [nfOn, lec]);
    // soleil : les jours se suivent en fondu continu (un jour en 1,5 s, sans pause sur chaque jour), à chaque image de l'écran ; images des jours a et b
    // et couche nette mêlées directement, sans nouveau rendu ; rendu seulement quand le jour le plus visible change (phrase du jour, bouton)
    const soPeint = () => { const v = soV.current; soIm.current.forEach((e, k) => { if (!e) return; e.style.opacity = k === v.b ? (v.a === v.b ? 1 : v.f) : k === v.a ? 1 : 0; e.style.zIndex = k === v.b ? 1 : 0; });
      const j = v.f < .5 ? v.a : v.b; if (j !== soJ.current) { soJ.current = j; setJn(j); } finDessin(); };
    // un jour choisi (bouton, fin de la lecture) : fondu direct du jour montré vers ce jour
    const soVers = (k, ms = 600) => { cancelAnimationFrame(soA.current); const v = soV.current, a = v.f < .5 ? v.a : v.b, calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (a === k || calme || !ms) { soV.current = { a: k, b: k, f: 0 }; soPeint(); return; }
      const d0 = performance.now(); const st = now => { const x = Math.min(1, (now - d0) / ms); soV.current = x < 1 ? { a, b: k, f: x * x * (3 - 2 * x) } : { a: k, b: k, f: 0 }; soPeint(); if (x < 1) soA.current = requestAnimationFrame(st); };
      soA.current = requestAnimationFrame(st); };
    useEffect(() => { if (!soOn || !lec) return; cancelAnimationFrame(soA.current);
      const v = soV.current; let raf = 0, fin = 0, t = v.f < .5 ? v.a : v.b, tl = performance.now(), vt = 1; if (t >= NS) t = 1;
      const pas = now => { const dt = Math.min(250, now - tl); tl = now; const a0 = Math.floor(t), la = k => k >= NS || finSuiv((SER.jours[k] || {}).fin), bord = !la(a0) ? t : !la(a0 + 1) ? a0 + 1 : null;
        vt = vit(vt, dt, finPret(), bord == null ? null : (bord - t) * 1500); t = Math.min(NS, bord == null ? t + vt * dt / 1500 : Math.min(bord, t + vt * dt / 1500));
        const a = Math.floor(t); soV.current = { a, b: Math.min(NS, a + 1), f: t - a }; soPeint();
        if (t < NS) { raf = requestAnimationFrame(pas); return; }
        if (nfAuto.current) fin = setTimeout(() => { nfAuto.current = false; setLec(false); soVers(1, 900); }, 1500); else setLec(false); };   // première ouverture : retour à demain
      raf = requestAnimationFrame(pas); return () => { cancelAnimationFrame(raf); clearTimeout(fin); }; }, [soOn, lec]);
    useEffect(() => { nfP.current = jC; });
    useEffect(() => { setSv(null); }, [couche]);
    // grilles de valeurs du survol (carte_fr.*.valeurs : PNG en niveaux de gris, un point sur 4 de l'image agrandie), lues une fois dans un canvas ; null tant qu'elles se chargent
    const valG = f => { const C = valC.current; let e = C.get(f); if (!e) { e = { d: null }; C.set(f, e); const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
          const D = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = D[i * 4]; e.d = { w: c.width, h: c.height, a }; setValZ(z => z + 1); } catch (x) { /* image illisible : pas de bulle */ } };
        im.src = url(f); } return e.d; };
    // épaisseur fine (FR_ep_fin.webp) pour le relief net au zoom : chargée après l'image agrandie, une fois
    useEffect(() => { const f = CF && CF.fin && CF.fin.ep; if (!f) return; let fini = false; const t = setTimeout(() => { const im = new Image(); im.crossOrigin = 'anonymous';
      // carte graphique : l'image va telle quelle dans une texture (pas de lecture des 7 millions de points dans la page, ≈ 1 s sur un téléphone)
      im.onload = () => { if (fini) return; if (window.EMB_FLUIDE && EMB_FLUIDE.gl && EMB_FLUIDE.gl.ok) { setFinG({ w: im.naturalWidth, h: im.naturalHeight, a: null, im, B: CF.box }); return; }
        try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const D = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = D[i * 4]; setFinG({ w: c.width, h: c.height, a, B: CF.box }); } catch (x) { /* pas de relief net : l'image reste */ } };
      im.src = url(f); }, 1200); return () => { fini = true; clearTimeout(t); }; }, [CF && CF.fin && CF.fin.ep]);
    // neige à venir et soleil : grille fine du jour affiché (FR_nf_finK / FR_so_finK, valeurs sans perte, ≈ 340 m), chargée seulement une fois la carte zoomée
    // (au-delà de ×1,8), gardée pour les autres jours déjà vus ; sans elle, l'image du jour reste (zoom ×9 au plus)
    const serF = SER && SER.jours[jC - 1] ? SER.jours[jC - 1].fin : null, serK = nfOn ? 'nf' : 'so';
    soJ.current = jn;
    // relief net par la carte graphique (sinon, sans WebGL 2, l'ancien coloriage par tuile, une toile par couche)
    const GLF = !!(window.EMB_FLUIDE && EMB_FLUIDE.gl && EMB_FLUIDE.gl.ok), relG = CF ? (relGR.current && relGR.current.B === CF.box ? relGR.current : (relGR.current = { B: CF.box, w: 0, h: 0, k: 'rel' })) : null;
    // grille fine d'un jour (neige à venir, soleil), chargée une fois et envoyée telle quelle à la carte graphique (pas de lecture des pixels dans la page)
    const grR = f => { if (!f) return null; const C = grI.current; let e = C.get(f);
      if (!e) { e = { im: null }; C.set(f, e); const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { e.im = im; finDessin(); if (!relVu.current) setGrZ(z => z + 1); });
        im.onerror = () => C.delete(f); im.src = url(f); }
      return e.im ? { id: f, w: e.im.naturalWidth, h: e.im.naturalHeight, src: e.im } : null; };
    // couche nette du moment (lue par CoucheFin à chaque dessin) : grilles du pas courant et du suivant, part du suivant ; chk : tout est-il chargé ?
    // Pendant une lecture, la grille du pas d'après se charge à l'avance. Seules les grilles utiles sont demandées (moment posé sur un jour : une seule).
    litR.current = chk => {
      if (!SER) { if (!finG) return chk ? true : null; const A = { id: 'ep' + vq, w: finG.w, h: finG.h, src: finG.im || finG.a }; return chk ? true : { kd: 0, A, B: A, f: 0 }; }
      let a, b, f, z0 = false, pro = null;   // pro : grilles des pas suivants déjà chargées, envoyées à l'avance à la carte graphique (CoucheFin), pas au moment du pas
      if (nfOn) { const [i, ff] = seg(ntR.current), eA = ET[i], eB = ET[i + 1]; f = eB ? ff : 0; z0 = !eA.j && f > .001;
        a = eA.j ? AV.jours[eA.j - 1].fin : null; b = eB && eB.j ? AV.jours[eB.j - 1].fin : a;
        if (lec && ET[i + 2]) pro = [b, AV.jours[ET[i + 2].j - 1].fin]; }
      else { const v = soV.current; a = (SER.jours[v.a - 1] || {}).fin; b = (SER.jours[v.b - 1] || {}).fin; f = v.f; if (lec && v.b < NS) pro = [b, SER.jours[v.b].fin]; }
      if (pro && !chk) pro = pro.map(grR).filter(Boolean); else if (pro) pro.forEach(grR);
      if (f >= .999 && b) { a = b; f = 0; z0 = false; } else if (f <= .001) b = a;
      if (!a && !b) return chk ? !z0 : null;   // pas de grille publiée (ou « maintenant », sans neige) : images seules
      const gA = z0 || !a ? null : grR(a), gB = b === a ? gA : grR(b);
      if (chk) return (z0 || !!gA) && !!gB;
      const kd = nfOn ? 1 : 2;
      if (z0) return gB ? { kd, A: gB, B: gB, f, zA: 1, pro } : null;
      if (gA && gB) return { kd, A: gA, B: gB, f, zA: 0, pro };
      const g1 = gA || gB; return g1 ? { kd, A: g1, B: g1, f: 0, zA: 0, pro } : null; };
    const chargeSer = () => { if (!serF) return; const C = serC.current, e = C.get(serF); if (e) { if (e.d && (!serG || serG.f !== serF)) setTimeout(() => setSerG(e.d), 0); return; }
      const en = { d: null }; C.set(serF, en); const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const D = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = D[i * 4]; en.d = { w: c.width, h: c.height, a, B: CF.box, k: serK, f: serF }; setSerG(en.d); } catch (x) { C.delete(serF); } };
      im.onerror = () => C.delete(serF); im.src = url(serF); };
    const palIm = null;   // (maquette des palettes retirée : la vue d'ensemble est coloriée par le calcul avec la palette définitive)
    useEffect(() => { if (!CF || !CF.carte_zoom) return; let fini = false; const im = new Image(); im.onload = () => { if (!fini) setZOk(true); }; const t = setTimeout(() => { im.src = url(CF.carte_zoom); }, 1500); return () => { fini = true; clearTimeout(t); }; }, [!!CF]);

    const charge = SK === undefined || NJ === undefined;
    if (charge && mg === undefined) return html`<main class="stp"><p class="oc-err">Chargement de la montagne…</p></main>`;
    const now = Date.now(), B = CF ? CF.box : BOX0, P = proj(B), RAT = ratioB(B);
    const S = SK ? SK.s.filter(s => ok(s.la) && ok(s.lo)) : [], skT = SK ? Date.parse(SK.t || '') : NaN, skRetard = SK && ok(skT) && now - skT > 30 * 36e5;
    // prévisions des stations suivies (montagne.json) : la même station chez SkiRadar (app.js, prepMG : même nom ou à moins de 5 km)
    const MGS = mg && mg._ok ? mg.stations : [], fMap = new Map(); MGS.forEach(f => { if (f.sk && f.sk.id) fMap.set(f.sk.id, f); });
    const prev = s => { const f = fMap.get(s.id); if (f) return { f, d: 0 }; let b = null, bd = 12; for (const g of MGS) { const d = dkm(s.la, s.lo, g.la, g.lo); if (d < bd) { bd = d; b = g; } } return b ? { f: b, d: bd < 3 ? 0 : bd } : null; };   // à moins de 3 km : la même station
    const BR = bra || null, massif = (la, lo) => BR && M.massifDe ? M.massifDe(la, lo) : null;
    // mesures et leur contrôle (comparaisons entre toutes les mesures, massif de chaque point) : refaits seulement si les données, la carte ou la minute changent
    // (la lecture redessine la page à chaque jour)
    const vmK = [MO, BR, B, Math.floor(now / 6e4)], vmC = VMC && VMC.k.every((x, i) => x === vmK[i]) ? VMC : null;
    const STm = vmC ? vmC.STm : MO && Array.isArray(MO.stations) ? MO.stations.filter(x => ok(x.hs) && ok(x.la) && x.src !== 'eccc' && (!x.t || now - Date.parse(x.t.length <= 10 ? x.t + 'T12:00:00Z' : x.t) < 36 * 36e5)) : [];
    // hauteurs mesurées : contrôle de vraisemblance (jamais 0 cm affiché ; mesures douteuses écartées, avec leur raison, plutôt qu'un chiffre faux)
    const VERIF = vmC ? vmC.V : verifMes(STm.filter(m => m.lo >= B[0] - .3 && m.lo <= B[2] + .3 && m.la >= B[1] - .3 && m.la <= B[3] + .3), BR, massif), MOK = VERIF.ok;
    if (!vmC) VMC = { k: vmK, STm, V: VERIF };
    const vi = E.ville ? E.ville() : null, proche = vi ? S.map(s => ({ s, d: dkm(vi.la, vi.lo, s.la, s.lo) })).sort((a, b) => a.d - b.d) : [], viOk = !!(vi && proche.length && proche[0].d < 150);
    const selS = sel ? S.find(s => s.id === sel) || null : null;

    // ---------- la réponse en une ligne ----------
    // villages d'un même domaine qui partagent le même bulletin (Arc 1600, Arc 1800… : domaine relié et même nombre de pistes) : comptés une fois
    const gk = s => s.rl && s.pt && s.po != null ? `b|${s.po}|${s.pt}|${s.ro}|${s.rt}|${s.rl}` : s.dr && s.pt ? `${s.dr}|${s.pt}` : s.id,   // même bulletin (mêmes compteurs relevés au même instant), sinon même domaine relié
      GRP = new Map(); S.forEach(s => { const k = gk(s); GRP.set(k, (GRP.get(k) || 0) + 1); });
    // le village qui représente un bulletin partagé : celui qui publie ses km de pistes, sinon le nom le plus court (Chamrousse plutôt que Le Recoin), comme sur la carte
    const prefR = (a, b) => (ok(b.km) - ok(a.km)) || a.n.length - b.n.length, REPG = new Map(); [...S].sort(prefR).forEach(s => { if (!REPG.has(gk(s))) REPG.set(gk(s), s); });
    const uniq = L => { const vu2 = new Set(); return L.filter(s => { const k = gk(s); if (vu2.has(k)) return false; vu2.add(k); return true; }).map(s => REPG.get(gk(s)) || s); }, autres = s => (GRP.get(gk(s)) || 1) - 1;
    const avecB = uniq(S.filter(s => etat(s) !== 'nc')), O = uniq(S.filter(ouv)), O100 = O.filter(s => etat(s) === 'ouvert' || pct(s) >= .99), Hs = uniq(S.filter(s => ok(s.nh) && etat(s) !== 'nc').sort((a, b) => b.nh - a.nh || (b.km || 0) - (a.km || 0)));
    const sPo = avecB.reduce((a, s) => a + (s.po || 0), 0), sPt = avecB.reduce((a, s) => a + (s.po != null && s.pt ? s.pt : 0), 0);
    const A3 = MGS.filter(f => ok(f.a3)).sort((a, b) => b.a3 - a.a3), kD = kDemain(), dem = f => (f.J || []).find(d => d.p && d.p.k === kD), soleilD = MGS.filter(f => { const a = avisJ(f, dem(f)); return a && a[0] === 3; });
    const fJ = MGS[0] && MGS[0].J && MGS[0].J[Math.min(3, MGS[0].J.length - 1)] ? MGS[0].J[Math.min(3, MGS[0].J.length - 1)].p.j : '';
    const quoi = !SK ? 'Ouverture des stations : données indisponibles' : avecB.length === 0 ? 'Aucune station n’a publié de bulletin récent' : `${O.length} station${O.length > 1 ? 's' : ''} ouverte${O.length > 1 ? 's' : ''}${Hs.length ? ` · jusqu’à ${Hs[0].nh}${NB}cm en haut des pistes` : ''}`;
    const pill = !SK ? { n: 1, t: 'Les bulletins des stations ne se chargent pas : nouvel essai dans un moment' } : skRetard ? { n: 1, t: `Bulletins relevés le ${dC(SK.t)} : mise à jour en retard` }
      : A3[0] && A3[0].a3 >= 5 ? { n: 0, t: `Neige à venir : jusqu’à +${A3[0].a3}${NB}cm d’ici ${fJ} (${A3[0].n})` } : soleilD.length >= 5 ? { n: 3, t: `Grand soleil demain sur ${soleilD.length} des ${MGS.length} stations suivies` } : mg === null ? { n: 1, t: 'Prévisions des stations indisponibles' } : null;

    // ---------- géométrie du haut de page (mêmes règles que Cyclones et Enneigement) ----------
    const hh = (document.querySelector('header.top') || {}).offsetHeight || (mob ? 60 : 72), Wv = document.documentElement.clientWidth || innerWidth;
    const nav = mob ? ((document.querySelector('.navm') || {}).offsetHeight || 0) : 0, TIROIR = 22, RUB = 36, BAND = !mob && VAR === 'b' ? 66 : 46, DROITE = pnF ? 24 : 440;   // B : les couches sont dans la barre du bas, avec la légende (deux lignes)
    const Hm = mob ? Math.round(Math.min(760, Math.max(420, innerHeight - hh - nav - 72 + TIROIR))) : Math.round(Math.min(860, Math.max(560, innerHeight - hh)));
    const hautT = mob ? Math.max(58, boite ? boite.b + 6 : 58) : 0;
    // zone visible (rien de posé dessus) : ordinateur, à gauche de la fiche et au-dessus du bandeau ; mobile, entre le titre et le ruban
    const zv = mob ? [0, hautT, Wv, Hm - TIROIR - RUB - 16] : [0, 0, Wv - DROITE, Hm - BAND];
    const zh = zv[3] - zv[1] - (mob ? 4 : 12), Sh = zh, Sw = Sh / RAT;
    const ctr = (la, lo) => P(la, lo);
    // mobile : la carte remplit la hauteur et déborde en largeur ; centrée au départ sur les Alpes
    const [fxA] = ctr(45.3, 6.4), l0 = mob ? cl(Wv / 2 - fxA * Sw, Math.min(0, Wv - Sw), 0) : Math.max(zv[0] + 8, (zv[2] - zv[0] - Sw) / 2 + 30), t0 = zv[1] + (mob ? 2 : 6);
    const sMax = (SER ? !!serF : !!finG) ? 32 : 9,   // relief net jusqu'à ×32 quand la grille fine existe (Neige, Neige à venir, Soleil) ; sinon les images : ×9 au plus
      borne = n => { const s = cl(n.s, 1, sMax), w = Sw * s, h = Sh * s;
      const ax = zv[2] - (l0 * s + w) + 0, bx = zv[0] - l0 * s, ay = zv[3] - (t0 * s + h), by = zv[1] - t0 * s;
      // la carte peut glisser jusqu'à mettre chacun de ses bords contre le bord de la zone visible (rien d'important ne reste caché sous la fiche ou le titre)
      return { s, x: cl(n.x, Math.min(ax, bx, 0) - (mob ? 0 : 0), Math.max(ax, bx, 0)), y: cl(n.y, Math.min(ay, by, 0), Math.max(ay, by, 0)) }; };
    // départ sur ta ville (massif le plus proche) quand une station est à moins de 150 km : centre des stations proches, zoom ×2,2
    const foyer = viOk ? (() => { const L = proche.filter(o => o.d < 70).slice(0, 8), la = L.length ? L.reduce((a, o) => a + o.s.la, 0) / L.length : vi.la, lo = L.length ? L.reduce((a, o) => a + o.s.lo, 0) / L.length : vi.lo; return [la * .7 + vi.la * .3, lo * .7 + vi.lo * .3]; })() : null;
    const vcx = (zv[0] + zv[2]) / 2, vcy = (zv[1] + zv[3]) / 2;
    const vSur = (la, lo, s) => { const [fx, fy] = ctr(la, lo), px = l0 + fx * Sw, py = t0 + fy * Sh; return { s, x: vcx - px * s, y: vcy - py * s }; };
    // téléphone : au départ, les stations proches (et ta ville) tiennent toutes dans la zone libre, avec de la place à droite pour leurs noms ;
    // auparavant le zoom fixe ×2,2 centré sur la ville laissait la moitié de l'écran sans station et coupait les noms au bord (audit du 16/12)
    const vFit = mob && viOk ? (() => { const L = proche.filter((o, i) => i < 3 || o.d < 45).slice(0, 8); if (!L.length) return null;
      const pts = [...L.map(o => ctr(o.s.la, o.s.lo)), ctr(vi.la, vi.lo)].map(([fx, fy]) => [l0 + fx * Sw, t0 + fy * Sh]);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
      const nf = SER ? (soOn ? 92 : 76) : 0, hT = (boite && boite.R.length ? Math.max(...boite.R.map(q => q[3])) : 60) + 24, hB = Hm - TIROIR - RUB - 84 - nf, gL = 26, gR = Wv - 128;
      if (hB - hT < 120 || gR - gL < 120) return null;
      const sc = cl(Math.min((gR - gL) / Math.max(x1 - x0, 1), (hB - hT) / Math.max(y1 - y0, 1)), 1, 4.5);
      return { s: sc, x: (gL + gR) / 2 - (x0 + x1) / 2 * sc, y: (hT + hB) / 2 - (y0 + y1) / 2 * sc }; })() : null;
    const v1 = sel && selS && vue === 2 ? vSur(selS.la, selS.lo, 3.2) : foyer && vue === 1 ? (vFit || vSur(foyer[0], foyer[1], 2.2)) : null;
    // zone interdite : sur ordinateur, tout le rectangle occupé par le titre, la réponse et les couches, du bord gauche, avec une marge dessous (aucune étiquette ne vient s'y coller)
    const blocH = boite && boite.R.length ? [0, 0, Math.max(...boite.R.map(q => q[2])) + 14, Math.max(...boite.R.map(q => q[3])) + (VAR === 'b' ? 10 : 20)] : [0, 0, mob ? Wv : 600, mob ? 60 : 150];
    const NFH = SER && mob ? (soOn ? 92 : 76) : 0;   // hauteur du lecteur de jours (téléphone, posé au-dessus du ruban des couches)
    const obst = [...(mob ? (boite ? boite.R : [[0, 0, Wv, 60]]).map(q => [q[0] - 6, q[1] - 6, q[2] + 6, q[3] + 10]) : [blocH]), ...(mob ? [[0, Hm - TIROIR - RUB - 18 - NFH, Wv, Hm], [Wv - 200, Hm - TIROIR - RUB - 70 - NFH, Wv, Hm]] : [[Wv - DROITE, 0, Wv, Hm], [0, Hm - BAND - 4, Wv, Hm], [0, Hm - BAND - 56, 330, Hm]])];
    const Wz = mob ? Wv : Wv - DROITE, Hz = Hm - (mob ? TIROIR + RUB + 16 : BAND);
    const dansZ = p => p[0] > 3 && p[0] < Wz - 3 && p[1] > 3 && p[1] < Hz - 3 && !obst.some(q => p[0] > q[0] && p[0] < q[2] && p[1] > q[1] && p[1] < q[3]);
    const fcast = couche === 'avenir' || couche === 'soleil';
    // neige fraîche d'une station suivie, cumulée depuis maintenant (même départ que « 3 jours ») jusqu'à la fin du jour k (1 … 7) ; null si la prévision s'arrête avant
    const runMG = mg && mg.run ? Date.parse(mg.run) : NaN, ieJ = AV ? AV.jours.map(j => Math.round((finJ(j.jour) - runMG) / 36e5)) : [];
    const cumJ = (f, k) => { const ie = ieJ[k - 1]; if (!f || !f.nei || !ok(ie) || ie > mg.heures) return null; let x = 0; for (let i = Math.max(0, mg.i0 || 0); i < ie; i++) x += f.nei[0][i] || 0; return Math.round(x); };
    const kMax = AV ? ieJ.reduce((a, ie, i) => ok(ie) && ie <= (mg && mg.heures) ? i + 1 : a, 0) : 0;   // dernier jour couvert par les prévisions des stations
    // au-delà (prévisions des stations : environ 141 h) : la carte de neige fraîche au point de la station, en haut des pistes (carte_fr.avenir.stations, même calcul que
    // la carte), ajoutée au dernier cumul des prévisions de la station : le chiffre continue sans saut et ne baisse jamais d'un jour au suivant
    const nfSt = (f, k) => { const a = AV && AV.stations && f && AV.stations[f.id]; return a && ok(a[k - 1]) ? a[k - 1] : null; };
    // neige fraîche d'une station suivie au moment du curseur (nT) : cumul heure par heure de sa vraie prévision tant qu'elle couvre ce moment ;
    // au-delà, le cumul du dernier jour complet (carte au point de la station) : jamais de chiffre inventé entre deux jours
    const cumX = f => { if (!AV || !f) return null; if (nT <= .01) return 0; const ie = Math.round((t0AV + nT * 36e5 - runMG) / 36e5);
      if (f.nei && ok(ie) && mg && ie <= mg.heures) { let x = 0; for (let i = Math.max(0, mg.i0 || 0); i < ie; i++) x += f.nei[0][i] || 0; return Math.round(x); }
      const k = jourH(nT) - (EJ.some(e => Math.abs(e - (t0AV + nT * 36e5)) < 6e4) ? 0 : 1); return k >= 1 ? cumK(f, k) : null; };
    const cumK = (f, k) => { const c = cumJ(f, k); if (c != null) return c; const m = nfSt(f, k); if (m == null) return null; if (!kMax) return Math.round(m);
      const b = cumJ(f, kMax), m0 = nfSt(f, kMax); return b == null || m0 == null ? null : Math.round(b + Math.max(0, m - m0)); };
    // points affichés selon la couche : stations SkiRadar (neige, ouverture) ou stations suivies (neige à venir, soleil)
    const PTS = fcast ? MGS.map(f => ({ id: f.sk && f.sk.id ? f.sk.id : 'f-' + f.id, n: f.n, la: f.la, lo: f.lo, f, s: f.sk && S.find(x => x.id === f.sk.id) })) : (() => {
      // villages d'un même bulletin à moins de 4 km l'un de l'autre (Chamrousse et Le Recoin, Arc 1600 et Arc 1800…) : un seul repère sur la carte, au nom de la station
      // qui publie ses km (sinon le nom le plus court) ; avant, les deux repères se gênaient et l'un restait sans nom
      const R = [], pref = (a, b) => (ok(b.km) - ok(a.km)) || a.n.length - b.n.length;
      [...S].sort(pref).forEach(s => { const k = gk(s), g = k !== s.id && R.find(o => gk(o.s) === k && dkm(o.la, o.lo, s.la, s.lo) < 4); if (g) { g.m.push(s); return; } R.push({ id: s.id, n: s.n, la: s.la, lo: s.lo, s, m: [s] }); });
      return R; })();
    const pres1 = o => { if (!viOk) return 0; const d = dkm(vi.la, vi.lo, o.la, o.lo); return d < 45 ? 600 + (45 - d) * 20 : 0; };   // vue sur ta ville : les stations les plus proches passent d'abord
    const estSel = o => o.id === sel || !!(o.m && o.m.some(x => x.id === sel));
    const prio = o => pres1(o) + (estSel(o) ? 1e6 : couche === 'neige' ? (ok(o.s.nh) && etat(o.s) !== 'nc' ? 1000 + o.s.nh : (o.s.km || 0) / 10) : couche === 'ouv' ? (ouv(o.s) ? 1000 : etat(o.s) === 'ferme' ? 300 : 0) + (o.s.km || o.s.pt || 0) : couche === 'avenir' ? 100 + (o.f.a3 || 0) : 100);
    // nom raccourci, seulement s'il est long : « Les Deux Alpes » reste entier, « Puy-Saint-Vincent » → « Puy-St-Vincent », « Saint-Colomban-des-Villards » → « St-Colomban »
    const GEN = /^(saint|sainte|st|ste|col|val|mont|alpe|pra|pla|super|le|la|les|l’|l'|du|de|des|grand|petit|font|port|pic|haut|bas|notre)$/i;
    const nomCourt = n => { if (n.length <= 15) return n; let t = n.replace(/\bSainte\b/g, 'Ste').replace(/\bSaint\b/g, 'St').replace(/\s+\d{3,4}$/, ''); if (t.length <= 16) return t;
      t = t.replace(/^(Les|Le|La)\s+/, ''); if (t.length <= 16) return t; const m = t.split(/[\s-]+/).filter(Boolean); let r = m[0];
      for (const x of m.slice(1)) { const sep = t.includes(r + '-' + x) ? '-' : ' '; if ((r + sep + x).length > 16) break; r += sep + x; } return r.replace(/[\s-](des|de|du|la|le|les|et)$/i, '').replace(/\s+\d{3,4}$/, ''); };
    const val = o => { const s = o.s, f = o.f;
      if (couche === 'neige') return ok(s.nh) && etat(s) !== 'nc' ? { t: `${s.nh}`, c: coulEp(s.nh), fg: EPK ? fgEp(s.nh) : undefined } : null;
      if (couche === 'ouv') { const e = etat(s), p = pct(s); return e === 'nc' || e === 'inconnu' ? null : { t: e === 'ferme' ? 'fermée' : p != null ? `${Math.round(p * 100)}${NB}%` : 'ouverte', c: coulEt(s) || '#fff' }; }
      if (couche === 'avenir' && AV) { const n = cumK(f, NAV) ?? (kMax ? cumJ(f, kMax) : null); return n != null && n >= 1 ? { t: `+${n}`, c: coulNF(n), nf: true } : null; }   // gabarit (le plus grand cumul) : même place tous les jours
      if (couche === 'avenir') return f.a3 >= 1 ? { t: `+${f.a3}`, c: ccol(f.a3) } : null;   // pas de neige prévue : petit point gris
      if (couche === 'soleil' && SO) return soH(f, 1) ? { t: `8${NB}h`, c: '#fff', so: true } : null;   // gabarit : même place tous les jours
      return null; };
    // heures de soleil d'une station suivie le jour k (1 … 7) : [en haut, en bas] (carte_fr.soleil.stations), ou null
    const soH = (f, k) => { const a = SO && SO.stations && f && SO.stations[f.id], v = a && a[k - 1]; return v && ok(v[0]) ? v : null; };
    // neige fraîche du jour choisi (pastille posée d'après le gabarit) ; { z: 1 } : pas de neige d'ici là (petit point gris) ; null : au-delà de la prévision de la station (rien)
    // soleil : heures de soleil en haut des pistes le jour choisi, couleur selon la part du jour au soleil
    const valJ = z => { if (z.v.so) { const v = soH(z.o.f, jC); if (!v) return null; const p = (SO.jours[jC - 1] || {}).poss || 8.5, x = cl(v[0] / p, 0, 1);
        return { t: `${hS(v[0], p)}${NB}h`, c: coulSO(x), fg: x >= .4 ? '#13224A' : '#fff' }; }
      const n = nfOn ? cumX(z.o.f) : cumK(z.o.f, jC); return n == null ? null : n >= 1 ? { t: `+${n}`, c: coulNF(n) } : { z: 1 }; };
    const vJ = z => z.v && (z.v.nf || z.v.so) ? valJ(z) : z.v;
    const base = (la, lo) => { const [fx, fy] = ctr(la, lo); return [l0 + fx * Sw, t0 + fy * Sh]; };   // position à l'écran au zoom 1, sans décalage
    // placement d'un palier P, en coordonnées de carte (base × P) : il ne dépend ni du cadrage ni de ce qui est posé sur la carte, donc rien n'apparaît ni ne
    // disparaît pendant un déplacement (sauf au bord). Au-delà de P (jusqu'au palier suivant), les repères s'écartent : aucun nouveau chevauchement.
    //  1. ta ville ; 2. les stations : en vue d'ensemble (P < 2), le chiffre dans une petite pastille ; dès P = 2, la pastille et le nom (court, puis complet
    //     dès P = 4) à côté, en texte léger ; si le nom ne tient pas, un simple point, jamais un chiffre sans nom ; 3. grandes villes ; 4. hauteurs mesurées
    //     vraisemblables (P ≥ 2,8) ; 5. noms des régions (P < 2) ou des massifs (P ≥ 2,8).
    const calcule = P => { const pris = [], out = [], tap = [];
      const libre = b => !pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      const nomZ = P >= 2, plein = P >= 4, tw = (t, f) => String(t).length * f * .58 + 4;
      // une étiquette de texte à côté d'un repère de demi-largeur r (q : position au palier) ; renvoie le décalage posé, ou null
      const cote = (q, r, t, f, h, force) => { const w = tw(t, f);
        for (const [dx, dy] of [[r + 3, -h / 2], [-r - 3 - w, -h / 2], [-w / 2, -r - 2 - h], [-w / 2, r + 2], [r, -r - h + 2], [r, r - 2], [-r - w, -r - h + 2], [-r - w, r - 2]]) {
          const b = [q[0] + dx, q[1] + dy, q[0] + dx + w, q[1] + dy + h]; if (libre(b)) { pris.push(b); return [dx, dy]; } }
        if (force) { const b = [q[0] + r + 3, q[1] - h / 2, q[0] + r + 3 + w, q[1] + h / 2]; pris.push(b); return [r + 3, -h / 2]; } return null; };
      if (rep && viOk) { const b = base(vi.la, vi.lo), q = [b[0] * P, b[1] * P]; pris.push([q[0] - 10, q[1] - 10, q[0] + 10, q[1] + 10]); out.push({ k: 'moi', b });
        const d = cote(q, 10, vi.nom, 12.5, 21, true); out.push({ k: 'moil', b, d, t: vi.nom }); }
      const cand = rep ? PTS.map(o => { const b = base(o.la, o.lo); return { o, b, q: [b[0] * P, b[1] * P], k: prio(o), v: val(o) }; }).sort((x, y) => y.k - x.k) : [];
      for (const z of cand) { const sl = estSel(z.o), [x, y] = z.q, v = z.v, nm = sl || plein ? [z.o.n, nomCourt(z.o.n)] : [nomCourt(z.o.n)];
        if (couche === 'soleil' && !SO) { const r = sl ? 17 : 13, bx = [x - r, y - r, x + r, y + r]; if (!sl && !libre(bx)) continue; pris.push(bx); out.push({ k: 'ic', z, sl, r }); tap.push(z);
          if (nomZ || sl) { for (const t of nm) { const d = cote(z.q, r, t, 11, 14, sl && t === nm[nm.length - 1]); if (d) { out.push({ k: 'nom', b: z.b, d, t, sl }); z.lab = [d[0], d[1], tw(t, 11), 14]; break; } } } continue; }
        if (v) { const w = tw(v.t, 10.5) + 3, h = 15, pb = [x - w / 2 - .5, y - h / 2 - .5, x + w / 2 + .5, y + h / 2 + .5];
          if (!nomZ && !sl) { let fait = false;   // vue d'ensemble : pastille sur la station, sinon juste à côté (avec un petit point sur la station)
            for (const [dx, dy] of [[0, 0], [w / 2 + 6, 0], [-w / 2 - 6, 0], [0, -15], [0, 15]]) { const b = [x + dx - w / 2 - .5, y + dy - h / 2 - .5, x + dx + w / 2 + .5, y + dy + h / 2 + .5], bp = [x - 3, y - 3, x + 3, y + 3];
              if (libre(b) && (!dx && !dy || libre(bp))) { pris.push(b); if (dx || dy) { pris.push(bp); out.push({ k: 'pp', z }); } out.push({ k: 'pill', z, w, d: [dx - w / 2, dy - h / 2] }); tap.push(z); fait = true; break; } }
            if (!fait) { const bp = [x - 4, y - 4, x + 4, y + 4]; if (libre(bp)) { pris.push(bp); out.push({ k: 'dot', z }); tap.push(z); } } continue; }
          // carte agrandie : la pastille sur la station et le nom à côté ; sinon un point seul
          if (sl || libre(pb)) { pris.push(pb); let d = null, t = null; for (const tt of nm) { d = cote(z.q, w / 2, tt, 11, 14, sl && tt === nm[nm.length - 1]); if (d) { t = tt; break; } }
            if (d) { out.push({ k: 'pill', z, w, d: [-w / 2, -h / 2], sl }, { k: 'nom', b: z.b, d, t, sl }); z.lab = [d[0], d[1], tw(t, 11), 14]; tap.push(z); continue; }
            pris.pop(); }
          const bp = [x - 4, y - 4, x + 4, y + 4]; if (libre(bp)) { pris.push(bp); out.push({ k: 'dot', z }); tap.push(z); } continue; }
        // sans bulletin (ou sans neige prévue) : petit point gris, et son nom une fois bien agrandie
        const r = sl ? 8 : 3.5, bp = [x - r - 1, y - r - 1, x + r + 1, y + r + 1]; if (!sl && !libre(bp)) continue; pris.push(bp); out.push({ k: 'dot', z, sl }); tap.push(z);
        if (plein || sl) { for (const t of nm) { const d = cote(z.q, r, t, 11, 14, sl && t === nm[nm.length - 1]); if (d) { out.push({ k: 'nom', b: z.b, d, t, sl, gris: !sl }); break; } } } }
      // grandes villes : un petit carré et le nom, seulement si les deux tiennent
      if (rep) VILLES.filter(([n, , , t]) => t <= (P < 1.4 ? 1 : P < 2.8 ? 2 : 3) && !(vi && n === vi.nom)).forEach(([n, la, lo]) => { const b = base(la, lo), q = [b[0] * P, b[1] * P], bx = [q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4];
        if (!libre(bx)) return; pris.push(bx); const d = cote(q, 4, n, 11, 14); if (!d) { pris.pop(); return; } out.push({ k: 'vi', b }, { k: 'vl', b, d, t: n }); });
      // hauteurs MESURÉES vraisemblables (losanges), couche neige, carte agrandie
      if (rep && couche === 'neige' && P >= 2.8) MOK.forEach(m => { const b = base(m.la, m.lo), q = [b[0] * P, b[1] * P], bx = [q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5];
        if (!libre(bx)) return; pris.push(bx); const d = cote(q, 5, `${Math.round(m.hs)} cm`, 10.5, 13); if (!d) { pris.pop(); return; } out.push({ k: 'me', b, m }, { k: 'mel', b, d, t: `${Math.round(m.hs)} cm` }); });
      // noms des régions (vue d'ensemble) ou des massifs (carte bien agrandie), s'il reste de la place
      if (rep) (P < 2 ? REG.map(([n, la, lo]) => [n, la, lo, 'reg']) : P >= 2.8 && BR ? BR.massifs.filter(m => ok(m.la)).map(m => [m.n, m.la, m.lo, 'ms']) : []).forEach(([n, la, lo, k]) => {
        const b = base(la, lo), q = [b[0] * P, b[1] * P], w = tw(n, k === 'reg' ? 12 : 11) + (k === 'reg' ? 10 : 2), bx = [q[0] - w / 2, q[1] - 8, q[0] + w / 2, q[1] + 8]; if (libre(bx)) { pris.push(bx); out.push({ k, b, d: [-w / 2, -8], t: n }); } });
      return { out, tap }; };
    const cleP = [couche, rep, sel, nfOn ? kMax : soOn ? 'so' : '', vue === 1, S.length, MOK.length, MGS.length, Math.round(Sw), Math.round(l0), Math.round(t0), viOk ? vi.nom : '', (BR && BR.massifs.length) || 0].join('|');
    const plan = P => { const C = planC.current, k = P + '|' + cleP; let r = C.get(k); if (!r) { if (C.size > 30) C.clear(); r = calcule(P); C.set(k, r); } return r; };
    // position d'un repère : base × zoom + décalage de la vue + décalage en pixels (lu dans les variables CSS posées par Geste)
    const ps = (b, dx = 0, dy = 0) => `transform:translate(calc(${b[0].toFixed(1)}px * var(--k) + var(--tx) + ${dx.toFixed(1)}px),calc(${b[1].toFixed(1)}px * var(--k) + var(--ty) + ${dy.toFixed(1)}px))`;
    const alt = `Carte des massifs français : épaisseur de neige estimée par les modèles${rep ? ', stations de ski' : ''}`;   // (neige fraîche : texte posé sur son calque)
    const Y1 = myR(51.5) * 180 / Math.PI, vb = [(B[0] + 12.6) / 22.5 * 10000, (Y1 - myR(B[3]) * 180 / Math.PI) / 14.0625 * 6250, (B[2] - B[0]) / 22.5 * 10000, (myR(B[3]) - myR(B[1])) * 180 / Math.PI / 14.0625 * 6250];
    // sous le bloc du titre (en haut à gauche), les repères s'effacent en fondu au lieu de disparaître : masque fixe, qui ne bouge pas avec la carte,
    // donc rien ne clignote pendant un déplacement, et le coin reste lisible
    const mW = Math.round(blocH[2]), mH = Math.round(blocH[3]);
    const masque = `-webkit-mask-image:linear-gradient(to bottom,rgba(0,0,0,.08) ${mH - 8}px,#000 ${mH + 22}px),linear-gradient(to right,transparent ${mW - 8}px,#000 ${mW + 22}px);mask-image:linear-gradient(to bottom,rgba(0,0,0,.08) ${mH - 8}px,#000 ${mH + 22}px),linear-gradient(to right,transparent ${mW - 8}px,#000 ${mW + 22}px);-webkit-mask-composite:source-over;mask-composite:add`;
    const rendu = V => { const P = PAL(V.s), R = plan(P); if (!GLF && SER && serF && V.s >= 1.8) chargeSer();   // neige à venir, soleil : grille fine du jour seulement une fois zoomé
      PX.current = R.tap.map(z => ({ id: z.o.id, b: z.b, lab: z.lab }));
      const src = SER ? null : CF ? (palIm || (zOk && P >= 1.4 && CF.carte_zoom ? url(CF.carte_zoom) : url(CF.carte))) : null;
      // neige fraîche : fond (relief sans neige) et calque du jour choisi ; soleil : une carte complète par jour (pas de fond) ; carte agrandie : images de 2 800 px
      // dès qu'elles sont chargées. Image précédente gardée dessous pendant le fondu (neige : en avançant seulement, le cumul ne fait que grandir ; soleil : toujours)
      // relief net (zoom ×2 et plus) affiché : les images agrandies des jours ne se voient plus dessous ; on ne les télécharge plus (celles déjà là servent)
      const finK = GLF && relG && P >= 2 && (!SER || SER.jours.some(d => d.fin))   /* grilles fines pas encore publiées pour cette couche : l'ancien dessin (images) */, finV = !!(finK && (relVu.current || litR.current())); relVu.current = finV;
      const pos = `left:${l0.toFixed(1)}px;top:${t0.toFixed(1)}px;width:${Sw.toFixed(1)}px;height:${Sh.toFixed(1)}px`, gros = P >= 1.4;
      const zI = f => gros && f && (finV ? !!(nfC.current.get(f) || {}).ok : nfCharge(f));
      const nfI = j => { const d = SER.jours[j - 1]; if (!d) return null; if (zI(d.zoom)) return url(d.zoom); return url(d.img); };
      const fondI = SER && SER.fond ? html`<img key="nf-fond" src=${url(zI(SER.fond_zoom) ? SER.fond_zoom : SER.fond)} alt="" draggable="false" style=${pos}/>` : null;
      const imE = e => zI(e.zoom) ? url(e.zoom) : url(e.img);
      const [si, sf] = nfOn ? seg(nT) : [0, 0], eA = ET[si], eB = ET[si + 1];
      const jP = nfP.current, nfImg = nfOn ? [fondI,
        eA && eA.img ? html`<img key=${'nf-' + eA.img} src=${imE(eA)} alt=${`Carte des massifs français : neige fraîche prévue, cumul jusqu’au ${new Date(t0AV + eA.h * 36e5).toISOString().slice(0, 13)} h UTC`} draggable="false" style=${pos}/>` : null,
        eB && eB.img ? html`<img key=${'nf-' + eB.img} ref=${nxImg} src=${imE(eB)} alt="" draggable="false" style=${pos + ';opacity:' + sf.toFixed(3)}/>` : null]
      : soOn ? SER.jours.map((d, i) => { const k = i + 1, cur = k === jC, v = soV.current;
          // zoomé (relief net) : seulement les jours montrés (pas les sept images)
          return html`<img key=${'so-' + k} ref=${e => { soIm.current[k] = e; }} class="mt-soi" src=${finV && k !== jC && k !== v.a && k !== v.b ? undefined : nfI(k)} alt=${cur ? `Carte des massifs français : heures de soleil prévues le ${d.jour}` : ''} draggable="false" style=${pos + `;opacity:${k === v.b ? (v.a === v.b ? 1 : v.f) : k === v.a ? 1 : 0};z-index:${k === v.b ? 1 : 0}`}/>`; })
      : SER ? [SER.fond ? html`<img key="nf-fond" src=${url(zI(SER.fond_zoom) ? SER.fond_zoom : SER.fond)} alt="" draggable="false" style=${pos}/>` : null,
        jP >= 1 && jP <= NS && (SER.fond ? jP < jC : jP !== jC) ? html`<img key=${couche + '-p' + jP} src=${nfI(jP)} alt="" draggable="false" style=${pos}/>` : null,
        html`<img key=${couche + '-' + jC} class="mt-nfi" src=${nfI(jC)} alt=${soOn ? `Carte des massifs français : heures de soleil prévues le ${SER.jours[jC - 1].jour}` : `Carte des massifs français : neige fraîche prévue d’ici ${SER.jours[jC - 1].jour}`} draggable="false" style=${pos}/>`] : null;
      // contours des pays (img/contours.json : Mercator long. -12,6 à 9,9, haut à 51,5° N, 10 000 × 6 250) recalés sur la boîte de la carte
      // relief net (zoom ×2 et plus) : un seul fond pour les quatre couches (ombrage des mêmes tuiles, ni effacé ni rechargé quand on change de couche),
      // et par-dessus la couche colorée de la couche choisie (CoucheFin). Il apparaît quand la grille fine de la couche est là, puis reste tant qu'on reste zoomé.
      const reliefE = GLF ? (finV ? [html`<${ReliefFin} key="rf" V=${V} l0=${l0} t0=${t0} Sw=${Sw} Sh=${Sh} B=${B} Wv=${Wv} Hm=${Hm} G=${relG} ver="rel"/>`,
          html`<${CoucheFin} key="cf" V=${V} l0=${l0} t0=${t0} Sw=${Sw} Sh=${Sh} B=${B} Wv=${Wv} Hm=${Hm} relG=${relG} lit=${litF} abo=${aboF}/>`] : null)
        : !SER && finG && P >= 2 ? html`<${ReliefFin} V=${V} l0=${l0} t0=${t0} Sw=${Sw} Sh=${Sh} B=${B} Wv=${Wv} Hm=${Hm} G=${finG} ver=${vq}/>` : SER && serG && serG.f === serF && P >= 2 ? html`<${ReliefFin} V=${V} l0=${l0} t0=${t0} Sw=${Sw} Sh=${Sh} B=${B} Wv=${Wv} Hm=${Hm} G=${serG} ver=${vq + '|' + serF}/>` : null;
      const ct = CT && (rep || !CF) ? html`<svg class="mt-ct" aria-hidden="true" style=${`left:${l0.toFixed(1)}px;top:${t0.toFixed(1)}px;width:${Sw.toFixed(1)}px;height:${Sh.toFixed(1)}px`} viewBox=${vb.map(v => v.toFixed(1)).join(' ')} preserveAspectRatio="none"><path d=${CT.pays} fill="none" stroke="rgba(230,238,250,.55)" stroke-width="1.1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>` : null;
      return html`<div class="mt-ws"><div class="mt-cam" style=${`transform:translate(${V.x}px,${V.y}px) scale(${V.s})`}>${src && html`<img src=${src} alt=${alt} draggable="false" style=${pos}/>`}${nfImg}${reliefE}${ct}</div>
        <div class="mt-rpw" style=${masque}><div class="mt-rp" key=${'p' + P + '|' + couche + '|' + rep}>${R.out.map(e => {
          const z = e.z;
          if (e.k === 'pill') { const v = vJ(z);
            if (!v || v.z) { const r = e.sl ? 8 : 3; return !v && !e.sl ? null : html`<span class=${'mt-d5 mt-v' + (e.sl ? ' mt-sel' : '')} style=${`${ps(z.b, -r, -r)};width:${2 * r}px;height:${2 * r}px`}></span>`; }
            return html`<span class=${'mt-p5' + (e.sl ? ' mt-sl' : '')} style=${`${ps(z.b, e.d[0], e.d[1])};width:${e.w.toFixed(0)}px;background:${v.c};color:${v.fg || (clair(v.c) ? '#13224A' : '#fff')}`}>${v.t}</span>`; }
          if (e.k === 'pp') { const v = vJ(z); return v && !v.z ? html`<span class="mt-d5 mt-pp5" style=${`${ps(z.b, -3, -3)};background:${v.c}`}></span>` : null; }
          if (e.k === 'dot') { const v0 = vJ(z); if (z.v && (z.v.nf || z.v.so) && !v0) return null; const v = v0 && v0.z ? null : v0, r = e.sl ? 8 : v ? 4 : 3; return html`<span class=${'mt-d5' + (v ? '' : ' mt-v') + (e.sl ? ' mt-sel' : '')} style=${`${ps(z.b, -r, -r)};width:${2 * r}px;height:${2 * r}px;${v ? `background:${v.c}` : ''}`}></span>`; }
          if (e.k === 'nom') return html`<span class=${'mt-n5' + (e.sl ? ' mt-sl' : '') + (e.gris ? ' mt-g5' : '')} style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          if (e.k === 'ic') { const f = z.o.f, d = dem(f) || (f.J || [])[0], me = (M.merJours ? M.merJours(f) : []).find(x => d && x.d.i === d.i), w = e.sl ? 34 : 26;
            return d ? html`<img class="mt-ic5" src=${'img/' + (me && me.z <= f.z[0] - 50 ? 'soleil' : icJ(d)) + '.svg'} alt="" width=${w} height=${w} style=${`${ps(z.b, -w / 2, -w / 2)}${e.sl ? ';filter:drop-shadow(0 0 4px #FFD45A)' : ''}`}/>` : null; }
          if (e.k === 'moi') return html`<span class="mt-moi5" style=${ps(e.b, -9, -9)}></span>`;
          if (e.k === 'moil') return html`<span class="mt-moil" style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          if (e.k === 'vi') return html`<span class="mt-vi5" style=${ps(e.b, -3, -3)}></span>`;
          if (e.k === 'vl') return html`<span class="mt-vl" style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          if (e.k === 'me') return html`<span class="mt-me5" style=${`${ps(e.b, -5, -5)};background:${coulEp(e.m.hs)}`}></span>`;
          if (e.k === 'mel') return html`<span class="mt-ml5" style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          return html`<span class=${'mt-lab' + (e.k === 'ms' ? ' mt-ms' : '')} style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`; })}</div></div></div>`; };
    // grilles du survol de la couche affichée : épaisseur au sol (carte_fr.valeurs : épaisseur, source, altitude), ou neige à venir / soleil (jour par jour)
    const VALS = couche === 'neige' && CF && CF.valeurs && CF.valeurs.ep ? CF.valeurs : SER && SER.valeurs ? SER.valeurs : null;
    // un simple toucher (ou clic) choisit la station la plus proche du doigt, à moins de 24 px ; ailleurs, il ferme la fiche de la station
    const onTap = (x, y, V) => { let b = null, bd = mob ? 26 : 18;
      // toucher le NOM d'une station la choisit aussi (pas seulement son point)
      for (const o of PX.current) { const l = o.lab; if (!l) continue; const px = o.b[0] * V.s + V.x + l[0], py = o.b[1] * V.s + V.y + l[1], m = mob ? 6 : 3; if (x >= px - m && x <= px + l[2] + m && y >= py - m && y <= py + l[3] + m) { choisir(o.id, false); return; } }
      for (const o of PX.current) { const d = Math.hypot(o.b[0] * V.s + V.x - x, o.b[1] * V.s + V.y - y); if (d < bd) { bd = d; b = o; } }
      if (b) { setSv(null); choisir(b.id, false); } else { if (sel) setSel(null); if (mob && VALS) setSv({ x, y, V, t: true }); } };
    const choisir = (id, voir) => { setSel(id); if (voir) setVue(2); if (mob) setTimeout(() => { const e = ficheR.current; if (e) { const r = e.getBoundingClientRect(); if (r.top > innerHeight * .62) scrollBy({ top: r.top - innerHeight * .5, behavior: 'smooth' }); } }, 60); };
    // « près de ta ville » : un petit bouton (épingle) avec les outils de zoom, et un bouton dans la fiche
    const versVille = () => { setSel(null); setVue(x => x === 1 ? 0 : 1); };
    const epingle = viOk ? html`<button type="button" class="mt-ob" aria-pressed=${vue === 1 && !sel} aria-label=${`Centrer la carte sur ${vi.nom}`} title=${`Centrer la carte sur ${vi.nom}`} onClick=${versVille}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/></svg></button>` : null;
    const oeil = E.BtNoms({ on: rep, tog: basculeRep, cls: 'mt-ens', mot: 'les stations', detail: 'les stations, les chiffres, les noms, les frontières et ta ville', alerte: true });
    const outils = mob ? `right:12px;bottom:${TIROIR + RUB + 22 + NFH}px` : `left:max(24px,calc((100vw - 1240px)/2));bottom:${BAND + 12}px`;
    const carte = html`<${Geste} key=${'g' + Hm + Wv + Math.round(Sw) + (v1 ? 'v' + vue + (vue === 2 ? sel : '') : '')} v0=${{ s: 1, x: 0, y: 0 }} v1=${v1} borne=${borne} mob=${mob} outils=${outils} rendu=${rendu} extra=${[epingle, oeil]} onTap=${onTap} onSurvol=${VALS ? (x, y, V, t) => setSv(x == null ? null : { x, y, V, t }) : null}/>`;
    // ---------- boutons de la carte ----------
    const CO = [['neige', 'Neige'], ['ouv', mob ? 'Ouverture' : 'Pistes ouvertes'], ['avenir', 'Neige à venir'], ['soleil', SO ? 'Soleil' : 'Soleil demain']];
    // couches : ruban en bas sur mobile ; sur ordinateur, petite commande compacte sur une ligne (A, sous la réponse) ou dans la barre du bas (B, avec la légende)
    const sw = html`<div class=${mob ? 'mt-sw' : 'mt-seg'} role="group" aria-label="Choisir ce que montre la carte">${CO.map(([k, t]) => html`<button type="button" aria-pressed=${couche === k} disabled=${k === 'avenir' ? !MGS.length && !AV : k === 'soleil' && !MGS.length && !SO} onClick=${() => setCouche(k)}>${t}</button>`)}</div>`;
    // lecteur de jours (neige fraîche cumulée) : lecture / pause et un bouton par jour, de demain à J+7
    const kDem = paris(now + 864e5).k, jLab = (iso, long) => { const [y, m, d] = iso.split('-').map(Number), w = jSem(iso);
      return long ? (paris(Date.UTC(y, m - 1, d, 12)).k === kDem ? 'demain soir' : `${JSEM[w]} ${d === 1 ? '1er' : d} au soir`) : JSEM[w].slice(0, 3) + '.'; };
    const lire = () => { nfAuto.current = false; if (lec) { setLec(false); if (soOn) { const v = soV.current; soVers(v.f < .5 ? v.a : v.b, 300); } return; } if (nfOn) { if (ntR.current >= HT - .01) { ntR.current = 0; setNT(0); } } setLec(true); };
    // soleil : nom du jour (« demain », « samedi 20 ») et la phrase du jour : mer de nuages (soleil au-dessus de…), sinon où il y a le plus de soleil
    const DANS = { 'Alpes du Nord': 'dans les Alpes du Nord', 'Alpes du Sud': 'dans les Alpes du Sud', 'Pyrénées': 'dans les Pyrénées', 'Massif central': 'dans le Massif central', Jura: 'dans le Jura', Vosges: 'dans les Vosges', Corse: 'en Corse' };
    const jLabS = iso => { const [y, m, d] = iso.split('-').map(Number); return paris(Date.UTC(y, m - 1, d, 12)).k === kDem ? 'demain' : `${JSEM[jSem(iso)]} ${d === 1 ? '1er' : d}`; };
    const soTxt = k => { const d = SO.jours[k - 1], mer = d.mer || [], P = (d.massifs || []).filter(x => ok(x.p) && ok(x.h)), sur = k >= 4 ? html` · <em>moins sûr</em>` : '', tete = html`<b>${MAJ1(jLabS(d.jour))}</b> : `;
      if (mer.length) { const zs = mer.map(x => x.z), a = Math.min(...zs), b = Math.max(...zs), R = mer.map(x => x.r);
        return html`${tete}soleil au-dessus de ${b - a < 200 ? mT(Math.round((a + b) / 200) * 100) : `${NBm(a)} à ${mT(b)}`}, gris en dessous${R.length <= 2 ? ` (${R.join(', ')})` : ''}${sur}`; }
      if (!P.length) return html`${tete}heures de soleil prévues${sur}`;
      const best = P.reduce((x, y) => y.h > x.h ? y : x);
      const ou = `${DANS[best.r] || 'dans : ' + best.r} (${hS(best.h, d.poss || 8.5)}${NB}h)`;
      return html`${tete}${P.every(x => x.p >= .7) ? 'grand soleil sur tous les massifs' : best.p < .2 ? 'peu de soleil sur les massifs' : best.p < .4 ? `plutôt gris, quelques éclaircies ${ou}` : `le plus de soleil ${ou}`}${sur}`; };
    const lecteur = SER ? html`<div class=${'mt-nfp' + (nfOn ? ' mt-nfp2' : '')} role="group" aria-label=${soOn ? 'Soleil prévu : choisir le jour' : 'Neige fraîche prévue : choisir le jour'}>
        <p class=${'mt-nft' + (soOn ? ' mt-nfs' : '')} aria-live="polite">${soOn ? soTxt(jC) : html`Neige fraîche d’ici <b ref=${nxTxt}>${momH(nT)}</b>${AV.jours[jC - 1].part === 0 ? ' · pas de neige prévue' : jC >= 4 ? html` · <em>moins sûr</em>` : ''}`}</p>
        <div class="mt-nfr"><button type="button" class="mt-nfb" aria-label=${lec ? 'Mettre en pause' : 'Faire défiler les jours'} title=${lec ? 'Pause' : 'Faire défiler les jours'} onClick=${lire}>${lec
          ? html`<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1.5" width="3.6" height="11" rx="1" fill="currentColor"/><rect x="8.4" y="1.5" width="3.6" height="11" rx="1" fill="currentColor"/></svg>`
          : html`<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 1.8v10.4a.6.6 0 0 0 .9.5l8.2-5.2a.6.6 0 0 0 0-1L4.4 1.3a.6.6 0 0 0-.9.5z" fill="currentColor"/></svg>`}</button>
          ${nfOn ? html`<div class="mt-slw"><input ref=${nxRng} class="rng" type="range" min="0" max=${HT} step="0.05" value=${nT} aria-label="Choisir le moment" aria-valuetext=${momH(nT)} style=${'--p:' + (nT / HT * 100).toFixed(2) + '%'}
              onInput=${e => { nfAuto.current = false; if (lec) setLec(false); vise(+e.target.value); }} onChange=${e => vise(+e.target.value, true)}/>
            <div class="mt-slj" aria-hidden="true">${AV.jours.map((d, k) => { const a = Math.max(0, (EJ[k] - 864e5 - t0AV) / 36e5), b = (EJ[k] - t0AV) / 36e5, P_ = h => `left:calc(11px + (100% - 22px) * ${(h / HT).toFixed(4)})`;
              return html`${a > .5 && html`<i style=${P_(a)}></i>`}<span class=${jC === k + 1 ? 'on' : ''} style=${P_((a + b) / 2)}>${jLab(d.jour)}<b>${+d.jour.slice(8)}</b></span>`; })}</div></div>`
          : html`<div class="mt-nfd">${SER.jours.map((d, k) => html`<button type="button" aria-pressed=${jC === k + 1} aria-label=${soOn ? `Soleil ${jLabS(d.jour)}` : `D’ici ${jLab(d.jour, true)}`} onClick=${() => { nfAuto.current = false; setLec(false); soVers(k + 1); }}>${jLab(d.jour)}<b>${+d.jour.slice(8)}</b></button>`)}</div>`}</div></div>` : null;
    // bulle du survol : position à l'écran → carte (même projection que les calques : vue V, puis boîte l0, t0, Sw, Sh) → point de la grille de valeurs
    const bulle = (() => { if (!sv) return null;
      if (couche === 'neige' && VALS && VALS.ep) {   // épaisseur au sol : cm = (v / 12)² (255 : sans donnée), source 1 modèle / 2 bulletin du massif
        const fx = ((sv.x - sv.V.x) / sv.V.s - l0) / Sw, fy = ((sv.y - sv.V.y) / sv.V.s - t0) / Sh; if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return null;
        const A = valG(VALS.alt), G = valG(VALS.ep), Sr = VALS.src ? valG(VALS.src) : null; if (!A || !G) return null;
        const i = Math.min(G.h - 1, Math.floor(fy * G.h)) * G.w + Math.min(G.w - 1, Math.floor(fx * G.w)), za = A.a[i], v = G.a[i]; if (!za || v === 255) return null;
        const c = (v / 12) ** 2, sr = Sr ? Sr.a[i] : 1;
        // point visé → latitude, longitude (même Mercator que la carte), pour nommer le massif du bulletin
        const yN = myR(B[3]), yS = myR(B[1]), laP = Math.atan(Math.sinh(yN - fy * (yN - yS))) * 180 / Math.PI, loP = B[0] + fx * (B[2] - B[0]);
        const ms = sr === 2 && M.massifDe ? M.massifDe(laP, loP) : null;
        const t = c < 1 ? html`pas de neige au sol` : html`<b>${Math.round(c)}${NB}cm</b> de neige au sol`;
        const so = sr === 2 ? `d’après le bulletin Météo-France${ms && ms.n ? ` (${ms.n})` : ' du massif'}` : 'estimation des modèles';
        const x = cl(sv.x, 110, Wv - 110); return html`<div class="mt-bul" aria-hidden="true" style=${`left:${x.toFixed(0)}px;top:${Math.max(48, sv.y).toFixed(0)}px`}>${t}<span> · ${mT(Math.round(za * 20 / 10) * 10)}</span><br/><span class="mt-bso">${so}</span></div>`; }
      if (!SER || !SER.valeurs) return null; const J_ = SER.jours[jC - 1]; if (!J_ || !J_.val) return null;
      const fx = ((sv.x - sv.V.x) / sv.V.s - l0) / Sw, fy = ((sv.y - sv.V.y) / sv.V.s - t0) / Sh; if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return null;
      const A = valG(SER.valeurs.alt), G = valG(J_.val); if (!A || !G) return null;
      const i = Math.min(G.h - 1, Math.floor(fy * G.h)) * G.w + Math.min(G.w - 1, Math.floor(fx * G.w)), za = A.a[i], v = G.a[i]; if (!za) return null;   // 0 : mer
      const alt = mT(Math.round(za * 20 / 10) * 10);
      let t; if (soOn) { if (v === 255) return null; t = html`<b>${hS(v / 16, J_.poss || 8.5)}${NB}h</b> de soleil`; }
      else { const c = (v / 16) ** 2; t = c < .5 ? html`pas de neige fraîche d’ici ${jLab(J_.jour, true)}` : html`<b>+${Math.max(1, Math.round(c))}${NB}cm</b> d’ici ${jLab(J_.jour, true)}`; }
      const x = cl(sv.x, 90, Wv - 90); return html`<div class="mt-bul" aria-hidden="true" style=${`left:${x.toFixed(0)}px;top:${Math.max(48, sv.y).toFixed(0)}px`}>${t}<span> · ${alt}</span></div>`; })();
    const pj = paris(now);
    const titre = html`<div class="mt-ti"><h1>Montagne et ski</h1><p>${mob ? `${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOIS[new Date(now).getMonth()]}` : `Neige, stations ouvertes et soleil dans les massifs · ${pj.j} ${pj.d === 1 ? '1er' : pj.d} ${pj.m}`}</p></div>`;
    const carteKO = NJ !== undefined && !CF ? 'Carte de la neige indisponible au dernier calcul : stations et frontières seules' : null;
    const court = SK && !skRetard && avecB.length ? `${O.length} station${O.length > 1 ? 's' : ''} ouverte${O.length > 1 ? 's' : ''}${Hs.length ? ` · jusqu’à ${Hs[0].nh}${NB}cm` : ''}${pill && pill.n !== 1 ? ` · ${pill.t.replace(/^Neige à venir : /, '').replace(/ \(.*\)$/, '').replace(/^jusqu’à \+/, '+').replace(/ des \d+ stations suivies$/, ' stations')}` : ''}` : pill ? pill.t : quoi;
    // ordinateur : une seule ligne de réponse ; les infos (neige à venir, soleil) vont dans la fiche ; seules les alertes sur les données restent posées sur la carte
    const alerte = [pill && pill.n === 1 ? pill.t : null, carteKO].filter(Boolean);
    const verdict = mob ? html`<p class="mt-un" title=${pill ? `${quoi} · ${pill.t}` : quoi}><i class=${'mt-p' + (alerte.length ? 1 : 0)}></i>${alerte.length ? alerte[0] : SK && avecB.length ? `${O.length} station${O.length > 1 ? 's' : ''} ouverte${O.length > 1 ? 's' : ''}${Hs.length ? ` · jusqu’à ${Hs[0].nh}${NB}cm en haut` : ''}` : quoi}</p>`
      : html`<p class="mt-an">${quoi}</p>${alerte.map(t => html`<span class="mt-pl mt-p1"><i></i>${t}</span>`)}`;
    const titreD = html`<div class="mt-ti mt-ti1"><h1>Montagne et ski</h1><p>${pj.j.slice(0, 3)}. ${pj.d === 1 ? '1er' : pj.d} ${MOIS[new Date(now).getMonth()]}</p></div>`;
    

    // ---------- la fiche ----------
    const Niv = ({ s }) => { const pv = s.pv && s.pv.some(v => v && v[1]) ? s.pv : null, pT = s.pT && s.pT.some(ok) ? s.pT : null; if (!pv && !pT) return null;
      return html`<div class="mt-niv">${NIV.map(([n, c], j) => { const o = pv && pv[j] && pv[j][1] ? pv[j][0] ?? 0 : null, t = pv && pv[j] && pv[j][1] ? pv[j][1] : pT ? pT[j] : null; if (!ok(t) || !t) return html`<div><em><i style=${`background:${c}`}></i>${n}</em><b>—</b></div>`;
        return html`<div><em><i style=${`background:${c}`}></i>${n}</em><b>${o != null && ouv(s) ? html`${o}<small> / ${t}</small>` : html`${t}<small> au total</small>`}</b>${o != null && ouv(s) && html`<span><i style=${`width:${Math.round(o / t * 100)}%;background:${c}`}></i></span>`}</div>`; })}</div>`; };
    const Avalanche = ({ la, lo }) => { const m = massif(la, lo); if (bra === undefined) return null;
      if (!m || !m.rmax) return html`<div class="mt-av"><span class="mt-mu">Risque d’avalanche : ${BR ? 'pas de bulletin pour ce secteur' : 'bulletins indisponibles'}.</span></div>`;
      return html`<div class="mt-av">${M.Av && html`<${M.Av} r=${m.rmax} s=${30}/>`}<span>Risque d’avalanche <b>${m.rmax} sur 5, ${M.AVN[m.rmax].toLowerCase()}</b> · massif ${m.n}${m.r2 && m.alt ? html`<br/><span class="mt-mu" style="font-size:12.5px">${m.r1} sous ${mT(m.alt)}, ${m.r2} au-dessus · hors piste, lis le bulletin</span>` : ''}</span></div>`; };
    const Meteo = ({ s }) => { const pr = prev(s); if (mg === undefined) return null;
      if (!pr) return html`<div class="mt-sec"><h3>Météo</h3><p class="mt-src">${mg === null ? 'Prévisions des stations indisponibles pour le moment.' : 'Pas encore de prévision détaillée pour cette station (Embellie suit 43 stations ; les autres arriveront).'}</p></div>`;
      const f = pr.f, J = f.J || [], d0 = J[0], d1 = dem(f), E3 = M.merJours ? M.merJours(f) : [], mer = E3.find(e => e.d.i <= 1), jl = d => d.i === 0 ? 'Aujourd’hui' : d.p.k === kD ? 'Demain' : MAJ1(d.p.j);
      return html`<div class="mt-sec"><h3>Météo${pr.d ? html` à ${f.n}<small>à ${Math.round(pr.d)}${NB}km</small>` : html`<small>en haut des pistes (${mT(f.z[0])})</small>`}</h3>
        <div class="mt-jr">${[d0, d1].filter((d, k, A) => d && A.indexOf(d) === k).map(d => html`${M.Ic && html`<${M.Ic} n=${icS(f, d)} s=${30}/>`}<span><b>${jl(d)}</b> · ${(avisJ(f, d) || [0, ''])[1].toLowerCase()}${(s_ => s_ ? ` · ${hS(s_.h, s_.p)}${NB}h de soleil` : '')(soD(f, d))}${d.nei[0] >= 1 ? html` · <b>+${Math.round(d.nei[0])}${NB}cm</b> en haut` : ''}<br/><span class="mt-mu" style="font-size:12.5px">${Math.round(d.tn[0])}° / ${Math.round(d.tx[0])}° en haut · rafales ${d.g}${NB}km/h</span></span>`)}</div>
        ${mer && M.merTitre && html`<p class="mt-src" style="color:#13224A"><b>${M.merQuand(mer)}</b> : ${M.merTitre(f, mer.z, mer.v).join(', ')}.</p>`}
        <dl class="mt-dl"><div><dt>Neige à venir (3 jours)</dt><dd>${f.a3 ? `+${f.a3}${NB}cm` : 'pas de neige'}<small>en haut des pistes</small></dd></div>
          <div><dt>Pluie-neige</dt><dd>${f.lim0 ? `neige dès ${M.m100(f.lim0)}` : 'temps sec'}<small>0${NB}°C vers ${M.m100(f.iso[mg.i0] || f.iso[0])}</small></dd></div></dl>
        <a class="mt-lk" href=${'#montagne-' + f.id}>Prévisions heure par heure${pr.d ? ` (${f.n})` : ''} ›</a></div>`; };
    const Mesures = ({ s }) => { const L = MOK.map(m => ({ m, d: dkm(s.la, s.lo, m.la, m.lo) })).filter(o => o.d < 12).sort((a, b) => a.d - b.d).slice(0, 2); if (!L.length) return null;
      return html`<p class="mt-src">Neige naturelle mesurée : ${L.map((o, k) => html`${k ? ' ; ' : ''}<b>${Math.round(o.m.hs)}${NB}cm</b> à ${o.m.n}${ok(o.m.z) ? ` (${mT(o.m.z)})` : ''}`)} (${L.some(o => o.m.src === 'slf') ? 'SLF, ' : ''}Météo-France).</p>`; };
    const FicheS = ({ s }) => { const e = etat(s), p = pct(s), vieux = s.rl && now - Date.parse(s.rl) > 30 * 36e5;
      return html`<div class="mt-fi" ref=${ficheR}><div class="mt-nm"><div><p class="mt-lab2">${MASSIF[s.m] || 'Station de ski'}</p><h2>${s.n}</h2><span>${ok(s.ab) && ok(s.as) ? `${mT(s.ab)} – ${mT(s.as)}` : ''}${s.dr && s.dr !== s.n ? ` · domaine ${s.dr}` : ''}</span></div><button type="button" class="mt-x" aria-label="Fermer la fiche de la station" onClick=${() => { setSel(null); if (vue === 2) setVue(0); }}>×</button></div>
        <span class=${'mt-bd mt-b-' + e}><i></i>${ETAT[e]}${e === 'partiel' && p != null ? ` · ${Math.round(p * 100)}${NB}% des pistes` : ''}</span>
        ${ouv(s) && s.po != null && s.pt ? html`<div class="mt-big"><b>${s.po} / ${s.pt}</b><span>pistes ouvertes${s.ro != null && s.rt ? html` · <b style="font-size:inherit;color:#13224A">${s.ro} / ${s.rt}</b> remontées` : ''}</span></div>` : ''}
        <${Niv} s=${s}/>
        <dl class="mt-dl">
          <div><dt>Neige en haut / en bas</dt><dd>${e !== 'nc' && (ok(s.nh) || ok(s.nb)) ? `${ok(s.nh) ? s.nh : '—'} / ${ok(s.nb) ? s.nb : '—'}${NB}cm` : '—'}<small>${e !== 'nc' && (ok(s.nh) || ok(s.nb)) ? 'pistes, d’après la station' : 'non publié'}</small></dd></div>
          <div><dt>Dernière chute</dt><dd>${s.dc && e !== 'nc' ? dC(s.dc) : '—'}<small>${s.dc && e !== 'nc' ? 'selon la station' : 'non publiée'}</small></dd></div>
          <div><dt>Domaine skiable</dt><dd>${ok(s.km) ? `${s.km}${NB}km` : ok(s.kmr) ? `${s.kmr}${NB}km` : '—'}<small>${ok(s.km) ? (ok(s.kmr) && s.kmr > s.km ? `${s.kmr}${NB}km avec le domaine relié` : 'de pistes au total') : ok(s.kmr) ? 'domaine relié entier' : 'non publié'}${ok(s.km) && s.kms === 'osm' ? ' (OpenStreetMap)' : ''}</small></dd></div>
          <div><dt>Remontées</dt><dd>${s.ro != null && s.rt && ouv(s) ? `${s.ro} / ${s.rt}` : ok(s.rT) ? `${s.rT}` : '—'}<small>${s.ro != null && s.rt && ouv(s) ? 'ouvertes' : ok(s.rT) ? 'au total' : 'non publié'}</small></dd></div></dl>
        ${e === 'nc' && html`<div class="mt-na">Pas de bulletin de moins de 48${NB}h pour cette station : on ne sait pas si elle est ouverte. Vérifie sur son site.</div>`}
        ${e !== 'nc' && s.rl && html`<p class="mt-src">${vieux ? html`<span style="color:#8A4B00;font-weight:600">Relevé ${quand(Date.parse(s.rl))} : pas plus récent.</span>` : `Relevé ${quand(Date.parse(s.rl))}`} · ${srcH(s)}, via <a href=${s.u || 'https://skiradar.fr'} target="_blank" rel="noopener">skiradar.fr</a>. Le bulletin officiel de la station fait foi.</p>`}
        <${Mesures} s=${s}/>
        <${Meteo} s=${s}/>
        <div class="mt-sec"><${Avalanche} la=${s.la} lo=${s.lo}/></div>
        <div class="mt-lks">${s.so && html`<a class="mt-lk" href=${s.so} target="_blank" rel="noopener">Site de la station ↗</a>`}<a class="mt-lk" href=${s.u || 'https://skiradar.fr'} target="_blank" rel="noopener">Fiche skiradar.fr ↗</a></div></div>`; };
    // chaque station affichée renvoie vers SA fiche skiradar.fr, pas vers l'accueil (demande de SkiRadar, 23/12 ; adresse : champ « url » de leur flux)
    const lienSk = s => html`<a href=${s.u || 'https://skiradar.fr'} target="_blank" rel="noopener">${s.n}</a>`;
    const fichesSk = L => { L = L.filter(s => s && s.u); if (!L.length) return null; const T = html`${L.map((s, k) => html`${k ? ', ' : ''}${lienSk(s)}`)}`;
      return L.length <= 15 ? html`<p class="mt-src" style="margin-top:8px">Fiches skiradar.fr : ${T}.</p>` : html`<details class="mt-src" style="margin-top:8px"><summary style="cursor:pointer;padding:6px 0">Fiches skiradar.fr des ${L.length} stations affichées</summary>${T}.</details>`; };
    const ligneS = (s, extra) => { const e = etat(s), c = couche === 'neige' && ok(s.nh) && e !== 'nc' ? coulEp(s.nh) : coulEt(s);
      return html`<li><button type="button" onClick=${() => choisir(s.id, true)}><i class=${'mt-dot' + (c ? '' : ' mt-v')} style=${c ? `background:${c}` : ''}></i><span><b>${s.n}</b>${autres(s) > 0 ? html` <span class="mt-mu" style="font-size:12px">et ${autres(s)} autre${autres(s) > 1 ? 's' : ''}</span>` : ''}<small>${extra || ''}${ETAT[e]}${ouv(s) && s.po != null && s.pt ? ` · ${s.po}/${s.pt} pistes` : ''}</small></span><b>${ok(s.nh) && e !== 'nc' ? `${s.nh}${NB}cm` : '—'}</b></button></li>`; };
    const FicheAcc = () => { if (!SK) return html`<div class="mt-fi" ref=${ficheR}><p class="mt-lab2">Stations de ski</p><div class="mt-big"><b style="font-size:24px">Données indisponibles</b></div><div class="mt-na">Les bulletins des stations (skiradar.fr) ne se chargent pas : la source ou notre copie est en panne. Nouvel essai dans un moment. La carte de la neige et les prévisions restent affichées.</div><div class="mt-sec"><${Avalanche} la=${45.3} lo=${6.3}/></div></div>`;
      const pres = viOk ? (L => { const vu2 = new Set(); return L.filter(o => { const k = gk(o.s); if (vu2.has(k)) return false; vu2.add(k); return true; }).map(o => ({ ...o, s: REPG.get(gk(o.s)) || o.s })); })(proche.filter(o => o.d < 90).sort((a, b) => (etat(a.s) === 'nc' || etat(a.s) === 'inconnu') - (etat(b.s) === 'nc' || etat(b.s) === 'inconnu') || a.d - b.d)).slice(0, 6) : [];
      return html`<div class="mt-fi" ref=${ficheR}>
        <p class="mt-lab2">${pres.length ? `Près de chez toi · ${vi.nom}` : 'Aujourd’hui en montagne'}</p>
        ${pres.length ? html`<ul class="mt-ls">${pres.map(o => ligneS(o.s, `${Math.round(o.d)}${NB}km · `))}</ul>${(() => { const m = massif(pres[0].s.la, pres[0].s.lo); return m && m.rmax ? html`<div class="mt-sec"><${Avalanche} la=${pres[0].s.la} lo=${pres[0].s.lo}/></div>` : null; })()}`
          : html`<div class="mt-big"><b>${O.length}</b><span>stations ouvertes${O100.length ? `, dont ${O100.length} en entier` : ''}, sur ${avecB.length} avec un bulletin récent</span></div>
            ${sPt > 0 && html`<p class="mt-src" style="font-size:13.5px;color:#13224A"><b>${NBm(sPo)}</b> pistes ouvertes sur ${NBm(sPt)} dans ces stations.</p>`}
            <h3 class="mt-h3" style="margin:4px 0 0;font-size:14px">Le plus de neige, stations ouvertes</h3><ul class="mt-ls">${Hs.filter(ouv).slice(0, 5).map(s => ligneS(s, `${MASSIF[s.m] || ''} · `))}</ul>`}
        ${pres.length > 0 && html`<button type="button" class="mt-lk" onClick=${versVille}>${vue === 1 ? 'Voir tous les massifs' : `Centrer la carte sur ${vi.nom}`}</button>`}
        ${pill && pill.n !== 1 && html`<p class="mt-src" style="font-size:13.5px;color:#13224A">${pill.t.includes(' : ') ? html`<b>${pill.t.split(' : ')[0]}</b> : ${pill.t.split(' : ').slice(1).join(' : ')}` : html`<b>${pill.t}</b>.`}</p>`}
        <p class="mt-src">Touche une station sur la carte pour sa fiche : pistes ouvertes par couleur, neige, météo et risque d’avalanche.</p>
        <p class="mt-src">Ouverture et hauteurs : déclarées par les stations, relayées par <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a>${SK.t ? `, flux du ${dC(SK.t)} à ${hP(Date.parse(SK.t))}` : ''}.</p>${fichesSk(pres.length ? pres.map(o => o.s) : Hs.filter(ouv).slice(0, 5))}</div>`; };
    const fiche = selS ? html`<${FicheS} s=${selS}/>` : html`<${FicheAcc}/>`;
    // ---------- légende ----------
    const legC = couche === 'neige' ? html`${CF && html`<${Barre}/><span>${CF && CF.bra ? 'épaisseur au sol (cm) : bulletins Météo-France dans les massifs, modèles ailleurs' : 'épaisseur estimée par les modèles (cm)'}</span>`}${SK && html`<span class="mt-lg"><b style=${`display:inline-block;background:${coulEp(90)};color:${fgEp(90)};border-radius:4px;padding:0 4px;font-size:10.5px;line-height:14px`}>90</b>neige en haut des pistes (cm), d’après la station</span><span class="mt-lg"><i class="mt-v"></i>pas de bulletin récent</span>`}${zOk && html`<span class="mt-lg"><i class="mt-dm" style="background:#CFEFF5"></i>hauteur mesurée (Météo-France, zoom)</span>`}`
      : couche === 'ouv' ? html`<span class="mt-lg"><i style="background:#2FA35B"></i>60 % des pistes et plus</span><span class="mt-lg"><i style="background:#A8CC3A"></i>25 à 60 %</span><span class="mt-lg"><i style="background:#F2A33A"></i>moins de 25 %</span><span class="mt-lg"><i style="background:#9AA3B2"></i>fermée</span><span class="mt-lg"><i class="mt-v"></i>pas de bulletin</span>`
      : nfOn ? html`<span>Neige fraîche prévue d’ici ${jLab(AV.jours[jC - 1].jour, true)} (cm) :</span><span class="mt-nfl">${NFS.map(([v, c], i) => html`<i style=${'background:' + c}></i><span>${i === NFS.length - 1 ? v + '+' : v}</span>`)}</span>${MGS.length > 0 && html`<span class="mt-lg"><b style=${`display:inline-block;background:${NFS[2][1]};color:#fff;border-radius:4px;padding:0 4px;font-size:10.5px;line-height:14px`}>+12</b>en haut des pistes, stations suivies${kMax && kMax < NAV && !AV.stations ? ` (jusqu’à ${jLab(AV.jours[kMax - 1].jour, true).replace(' au soir', '').replace(' soir', '')})` : ''}</span>`}`
      : soOn ? html`<span>Soleil ${jLabS(SO.jours[jC - 1].jour)} :</span><span class="mt-eb" style="min-width:170px" aria-label="Échelle de la part du jour au soleil, du gris au grand soleil"><i style=${`background:${GRADS}`}></i><span><b style="font-weight:500">gris</b><b style="font-weight:500">éclaircies</b><b style="font-weight:500">grand soleil</b></span></span>${MGS.length > 0 && html`<span class="mt-lg"><b style=${`display:inline-block;background:${coulSO(.9)};color:#13224A;border-radius:4px;padding:0 4px;font-size:10.5px;line-height:14px`}>7${NB}h</b>de soleil en haut des pistes, stations suivies</span>`}`
      : couche === 'avenir' ? html`<span>Neige fraîche en haut sur 3 jours :</span><span class="mt-lg"><i class="mt-v"></i>pas de neige</span>${[[2, '1–3'], [5, '3–8'], [10, '8–15'], [20, '15–30'], [40, '30 cm et +']].map(([v, t]) => html`<span class="mt-lg"><i style=${'background:' + ccol(v)}></i>${t}</span>`)}`
      : html`<span>Ciel prévu demain en journée, en haut des pistes ; soleil : au-dessus d’une mer de nuages ou ciel dégagé</span>`;
    // noms des modèles de la carte : « ICON-D2, ICON-EU (DWD) et IFS (ECMWF) » (le modèle IFS du Centre européen s'affiche « IFS (ECMWF) », demande de Raph du 17/12)
    const srcMod = L => { const nm = x => x.nom.replace(/^(DWD|ECMWF) /, '').replace(/ [\d,]+ ?(km|°)$/, ''), dw = L.filter(x => !/^ECMWF /.test(x.nom)).map(nm), ec = L.filter(x => /^ECMWF /.test(x.nom)).map(x => nm(x) === 'IFS' ? 'IFS (ECMWF)' : nm(x) + ' (ECMWF)');
      return [dw.length ? dw.join(', ') + ' (DWD)' : '', ...ec].filter(Boolean).join(' et '); };
    const credit = soOn ? `Carte : soleil ${srcMod(SO.src)}, relief Mapzen · stations : skiradar.fr · prévisions : Météo-France, CEPMMT`
      : nfOn ? `Carte : neige fraîche ${srcMod(AV.src)}, relief Mapzen · stations : skiradar.fr · prévisions : Météo-France, CEPMMT`
      : `Carte : ${CF ? CF.src.map(x => x.nom.replace('DWD ', '')).join(' et ') + ' (DWD), relief Mapzen' : 'contours'} · stations : skiradar.fr${fcast ? ' · prévisions : Météo-France, CEPMMT' : ''}`;
    const haut = mob ? html`<section class="mts mt-m" style="margin-top:-16px">
        <div class="mt-map" style=${`height:${Hm}px`}>${carte}${bulle}<div class="mt-gr"></div><div class="mt-top" ref=${topR}>${titre}${verdict}</div>
          ${lecteur && html`<div class="mt-nfm" style=${`bottom:${TIROIR + RUB + 20}px`}>${lecteur}</div>`}
          <div class="mt-bas" style=${`bottom:${TIROIR + 10}px`}>${sw}</div></div>
        <div class="mt-ti2" style=${`margin-top:-${TIROIR}px`}>${fiche}${carteKO && html`<div class="mt-na" style="margin:0 16px 12px">${carteKO}.</div>`}<p class="mt-lgm">${legC}<span>${credit}</span></p></div></section>`
      : html`<section class=${'mts mt-d mt-v' + VAR} style="margin-top:-22px">
        <div class="mt-map" style=${`height:${Hm}px`}>${carte}${bulle}${VAR === 'a' && html`<div class="mt-gr"></div>`}
          ${VAR === 'b' ? html`<div class="mt-top mt-bar" ref=${topR}>${titreD}<span class="mt-sep"></span>${verdict}</div>` : html`<div class="mt-top mt-va" ref=${topR}>${titreD}${verdict}${sw}${lecteur}</div>`}
          <aside class=${'mt-pn' + (pnF ? ' pnx-ferme' : '')} inert=${pnF}>${!mob && html`<${E.PnxX} id="montagne"/>`}${fiche}</aside>${pnF && html`<${E.PnxO} id="montagne"/>`}<div class="mt-sb">${VAR === 'b' ? sw : ''}${legC}<span class="mt-cr">${credit}</span></div></div></section>`;

    // ---------- sections ----------
    const brM = BR ? BR.massifs.filter(m => m.rmax) : [], rMax = brM.length ? Math.max(...brM.map(m => m.rmax)) : null;
    const chiffres = [SK && { l: 'Stations ouvertes', v: `${O.length}`, s: `${O100.length ? `dont ${O100.length} en entier · ` : ''}${avecB.length} bulletins récents sur ${S.length} stations` },
      SK && sPt > 0 && { l: 'Pistes ouvertes', v: NBm(sPo), s: `sur ${NBm(sPt)} dans ces stations (${Math.round(sPo / sPt * 100)}${NB}%)` },
      Hs[0] && { l: 'Le plus de neige en haut', v: `${Hs[0].nh}${NB}cm`, s: html`${lienSk(Hs[0])} (${MASSIF[Hs[0].m] || ''}), d’après la station` },
      A3[0] && { l: 'Neige à venir (3 jours)', v: A3[0].a3 ? `+${A3[0].a3}${NB}cm` : 'pas de neige', s: A3[0].a3 ? `en haut à ${A3[0].n}` : `sur les ${MGS.length} stations suivies` },
      rMax && { l: 'Risque d’avalanche le plus fort', v: `${rMax} sur 5`, s: `${M.AVN ? M.AVN[rMax].toLowerCase() : ''} : ${brM.filter(m => m.rmax === rMax).map(m => m.n).slice(0, 3).join(', ')}${brM.filter(m => m.rmax === rMax).length > 3 ? '…' : ''}` }].filter(Boolean);
    // où trouver le soleil : mer de nuages (aujourd'hui, demain) et grand soleil demain
    const MER = M.merJours ? MGS.map(f => ({ f, e: M.merJours(f)[0] })).filter(x => x.e && x.e.d.i <= 1).sort((a, b) => a.e.d.i - b.e.d.i || a.e.z - b.e.z) : [];
    const selF = f => { const id = f.sk && f.sk.id; if (id && S.some(s => s.id === id)) { choisir(id, true); scrollTo({ top: 0, behavior: 'smooth' }); } else (window.EMB_GO || (h => { location.hash = h; }))('montagne-' + f.id); };
    const merC = (f, z) => z <= f.z[2] + 50 ? html`soleil sur les pistes, nuages sous <b>${M.m100(z)}</b>` : z >= f.z[0] - 50 ? html`gris sur le domaine, nuages jusqu’à <b>${M.m100(z)}</b>` : html`soleil au-dessus de <b>${M.m100(z)}</b>, gris en bas`;
    const RGS = ['Alpes du Nord', 'Alpes du Sud', 'Pyrénées', 'Massif central', 'Jura', 'Vosges'];
    const regF = f => (f.sk && MASSIF[f.sk.m]) || f.r0 || '';
    const soleilR = RGS.map(r => { const L = MGS.filter(f => regF(f) === r), T = L.filter(f => soleilD.includes(f)); return L.length ? { r, n: L.length, T } : null; }).filter(Boolean);
    // trouver une station : recherche et filtres
    const fav = M.MFAV ? M.MFAV() : [], favS = fav.map(id => MGS.find(f => f.id === id)).map(f => f && f.sk && S.find(s => s.id === f.sk.id)).filter(Boolean);
    const FIL = [['ouvertes', 'Le plus de pistes ouvertes'], ['neige', 'Le plus de neige'], ['fraiche', 'Neige fraîche'], ['soleil', 'Soleil demain'], ...(viOk ? [['pres', `Près de ${vi.nom}`]] : []), ...(favS.length ? [['fav', 'Mes stations']] : [])];
    const fil = FIL.some(x => x[0] === filtre) ? filtre : 'ouvertes', qn = q.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
    const a3S = s => { const f = fMap.get(s.id); return f ? f.a3 : null; }, solS = s => { const f = fMap.get(s.id), d = f && dem(f), a = d && avisJ(f, d), z = a && soD(f, d); return a ? [a[0], z ? z.x : -d.c, f, d, a] : null; };
    const jd = iso => iso ? Date.parse(iso + 'T12:00:00Z') : 0;
    let LST = qn.length >= 2 ? S.filter(s => (s.n + ' ' + (s.co || '') + ' ' + (MASSIF[s.m] || '')).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').includes(qn)).sort((a, b) => a.n.localeCompare(b.n))
      : fil === 'ouvertes' ? S.filter(ouv).sort((a, b) => (b.po || 0) - (a.po || 0) || (pct(b) ?? 0) - (pct(a) ?? 0))
      : fil === 'neige' ? Hs.slice()
      : fil === 'fraiche' ? S.filter(s => (a3S(s) || 0) >= 1 || (s.dc && etat(s) !== 'nc' && now - jd(s.dc) < 5 * 864e5)).sort((a, b) => (a3S(b) || 0) - (a3S(a) || 0) || jd(b.dc) - jd(a.dc))
      : fil === 'soleil' ? S.filter(solS).sort((a, b) => { const x = solS(a), y = solS(b); return y[0] - x[0] || y[1] - x[1]; })
      : fil === 'pres' ? uniq(proche.slice(0, 60).map(o => o.s)).slice(0, 40) : favS;
    if (qn.length < 2 && ['ouvertes', 'fraiche', 'soleil'].includes(fil)) LST = uniq(LST);
    const nL = LST.length; if (!tout) LST = LST.slice(0, mob ? 10 : 15);
    const PV = ({ s }) => s.pv && s.pv.some(v => v && v[1]) && ouv(s) ? html`<span class="mt-pv" aria-hidden="true">${s.pv.map((v, j) => v && v[1] ? html`<i title=${NIV[j][0]}><b style=${`width:${Math.round((v[0] || 0) / v[1] * 100)}%;background:${NIV[j][1]}`}></b></i>` : '')}</span>` : null;
    const ligneT = s => { const e = etat(s), f = fMap.get(s.id), so = solS(s), dP = viOk ? dkm(vi.la, vi.lo, s.la, s.lo) : null;
      return html`<tr class="mt-cl" onClick=${() => { choisir(s.id, true); scrollTo({ top: 0, behavior: 'smooth' }); }}><td><b>${s.n}</b>${autres(s) > 0 && fil !== 'fav' && qn.length < 2 ? html` <span class="mt-mu" style="font-size:12px">et ${autres(s)} autre${autres(s) > 1 ? 's' : ''} du domaine</span>` : ''}<small>${MASSIF[s.m] || ''}${fil === 'pres' && dP != null ? ` · ${Math.round(dP)}${NB}km` : ''}${ok(s.ab) && ok(s.as) ? ` · ${mT(s.ab)}–${mT(s.as)}` : ''}</small></td>
        <td><span class=${'mt-bd mt-b-' + e} style="font-size:12px;padding:2px 8px">${e === 'partiel' ? 'en partie' : ETAT[e].replace('Pas de bulletin récent', 'pas de bulletin').replace('Ouverte', 'ouverte').replace('Fermée', 'fermée').replace('État non publié', 'non publié')}</span></td>
        <td>${ouv(s) && s.po != null && s.pt ? html`<b>${s.po}</b> / ${s.pt}<${PV} s=${s}/>` : '—'}</td>
        <td>${ok(s.nh) && e !== 'nc' ? html`<b>${s.nh}</b>${ok(s.nb) ? ` / ${s.nb}` : ''}${NB}cm` : '—'}</td>
        <td class="mt-h">${ok(s.km) ? `${s.km}${NB}km` : ok(s.kmr) ? html`${s.kmr}${NB}km<small>domaine relié</small>` : '—'}</td>
        <td class="mt-h">${f ? (f.a3 ? `+${f.a3}${NB}cm` : '0') : s.dc && e !== 'nc' ? html`<small>chute le ${dC(s.dc)}</small>` : '—'}</td>
        <td class="mt-h">${so ? html`<span style="display:inline-flex;align-items:center;gap:6px">${M.Ic && html`<${M.Ic} n=${icS(so[2], so[3])} s=${24}/>`}${so[4][1].toLowerCase()}</span>` : '—'}</td></tr>`; };
    // téléphone : une ligne par station (nom, état, pistes, neige), pas de tableau à faire défiler
    const ligneM = s => { const e = etat(s), f = fMap.get(s.id), so = solS(s), dP = viOk ? dkm(vi.la, vi.lo, s.la, s.lo) : null, c = ok(s.nh) && e !== 'nc' ? coulEp(s.nh) : coulEt(s);
      return html`<li><button type="button" onClick=${() => { choisir(s.id, true); scrollTo({ top: 0, behavior: 'smooth' }); }}><i class=${'mt-dot' + (c ? '' : ' mt-v')} style=${c ? `background:${c}` : ''}></i>
        <span><b>${s.n}</b>${autres(s) > 0 && qn.length < 2 ? html` <span class="mt-mu" style="font-size:12px">et ${autres(s)} autre${autres(s) > 1 ? 's' : ''}</span>` : ''}
          <small>${MASSIF[s.m] || ''}${fil === 'pres' && dP != null ? ` · ${Math.round(dP)}${NB}km` : ''} · ${ETAT[e].toLowerCase()}${ouv(s) && s.po != null && s.pt ? ` · ${s.po}/${s.pt} pistes` : ''}</small>
          ${(f || so) && html`<small>${f ? (f.a3 ? `+${f.a3}${NB}cm à venir` : 'pas de neige à venir') : ''}${so ? `${f ? ' · ' : ''}demain : ${so[4][1].toLowerCase()}` : ''}</small>`}</span>
        <b>${ok(s.nh) && e !== 'nc' ? `${s.nh}${ok(s.nb) ? ` / ${s.nb}` : ''}${NB}cm` : '—'}</b></button></li>`; };
    const comprendre = [['D’où viennent l’ouverture des pistes et les hauteurs de neige ?', 'Ce sont les chiffres que chaque station publie elle-même (son bulletin neige, ou sa déclaration à l’Association nationale des maires des stations de montagne), relevés et datés par le site skiradar.fr, qui les partage librement. Le bulletin officiel de la station fait foi : un chiffre peut avoir changé depuis le relevé.'],
      ['Pourquoi « pas de bulletin récent » ?', 'Quand une station n’a rien publié depuis plus de 48 heures (souvent avant son ouverture, ou si elle ne publie pas de bulletin en ligne), on ne sait pas si elle est ouverte : on ne l’écrit pas « fermée ». Vérifie sur son site.'],
      ['Les kilomètres de pistes ouverts ?', 'Les stations publient le nombre de pistes ouvertes, par couleur, mais presque jamais les kilomètres ouverts. On donne donc la longueur totale du domaine (déclarée par la station, ou mesurée sur OpenStreetMap) et le nombre de pistes ouvertes.'],
      ['La couleur de la carte, c’est une mesure ?', 'Non : c’est l’épaisseur de neige estimée par les modèles météo du service allemand DWD (ICON-D2, mailles de 2 km, et ICON-EU, 6,5 km, pour les Pyrénées et la Corse). Les modèles lissent le relief : un fond de vallée et un sommet se mélangent dans une même maille. Les chiffres posés sur la carte, eux, viennent des stations ; une fois la carte agrandie, les losanges sont des hauteurs mesurées par Météo-France.'],
      ['« Neige à venir » : d’où vient la carte ?', `C’est la neige qui doit TOMBER, cumulée depuis maintenant jusqu’au soir du jour choisi (pas la hauteur au sol : ni tassement ni fonte). Jusqu’à 48${NB}h, le modèle ICON-D2 du service allemand DWD (mailles de 2,2${NB}km), et ICON-EU (6,5${NB}km) pour les Pyrénées et la Corse ; ensuite le modèle européen IFS (ECMWF), celui que prennent aussi les chiffres des stations. Les modèles lissent le relief : on reprend donc leur pluie et leur limite pluie-neige, et on calcule la neige à l’altitude réelle de chaque point de la carte (environ 340${NB}m), avec environ 1${NB}cm de neige par millimètre d’eau vers −3${NB}°C (moins près de 0${NB}°C, plus par grand froid). Au-delà de 3 jours, les quantités et la limite pluie-neige deviennent incertaines : prends-les comme une tendance.`],
      ['Les hauteurs mesurées (losanges) sont-elles fiables ?', `Elles viennent des stations automatiques de Météo-France (et du SLF en Suisse) : un capteur mesure la neige en un seul point, à l’altitude de la station. Elles sont en général justes à quelques centimètres près et concordent avec les bulletins d’avalanche, mais un point ne représente pas toute une pente (vent, ombre, forêt), et à basse altitude un capteur peut afficher quelques centimètres qui n’existent pas. On n’affiche donc jamais 0 cm, et on écarte une mesure invraisemblable plutôt que de montrer un chiffre faux : de la neige en bas alors qu’une station plus haute n’en a pas, une valeur isolée à basse altitude, un saut brutal, ou un chiffre très loin du bulletin du massif. ${MO ? `Aujourd’hui : ${MOK.length} mesures affichées, ${VERIF.zero} à 0 cm non affichées${VERIF.ecart.length ? `, ${VERIF.ecart.length} écartée${VERIF.ecart.length > 1 ? 's' : ''} (${VERIF.ecart.map(x => `${x.m.n} : ${x.r}`).join(' ; ')})` : ', aucune écartée'}.` : 'Mesures indisponibles pour le moment.'}`],
      ['Neige en haut, neige en bas ?', 'Les stations donnent la hauteur de neige sur les pistes en haut et en bas du domaine, damage et neige de culture compris. La neige naturelle hors piste est souvent plus faible en bas : les pages des stations suivies l’estiment à part.'],
      ['« Soleil » : d’où vient la carte ?', `Ce sont les heures de soleil prévues dans la journée, à l’altitude réelle de chaque point de la carte (environ 340${NB}m). Demain : le modèle ICON-D2 du service allemand DWD (mailles de 2,2${NB}km), et ICON-EU (6,5${NB}km) pour les Pyrénées et la Corse ; les trois jours suivants : ICON-EU ; ensuite : le modèle européen IFS (ECMWF). On part du rayonnement solaire prévu au sol, comparé à celui d’un ciel bien clair, comme pour les prévisions des villes. Pour la mer de nuages, le relief sert de sonde : autour de chaque point, les mailles des modèles sont à des altitudes différentes, et on regarde à partir de quelle altitude le soleil revient. Fiabilité : à un ou deux jours, une mer de nuages bien installée est en général bien vue, mais l’altitude de son sommet peut se tromper de 200 à 300${NB}m, et un brouillard peu épais qui se lève plus tôt ou plus tard que prévu change vite le nombre d’heures en vallée. Au-delà de 4 jours, retiens la tendance : le modèle IFS (ECMWF) est trop grossier pour bien voir une mer de nuages. L’ombre des montagnes (versants nord en hiver) n’est pas comptée.`],
      ['Qu’est-ce qu’une mer de nuages ?', 'Par temps calme en hiver, l’air froid et humide reste coincé dans les vallées : une couche de nuages bas (grisaille, brouillard) s’y installe, avec grand soleil au-dessus. Les stations dont le haut dépasse le sommet de cette couche ont du soleil. On le repère avec le modèle AROME de Météo-France, le satellite pour l’heure en cours et les bulletins d’avalanche.'],
      ['Et la Suisse, la Belgique, le Québec ?', 'Cette page couvre d’abord les massifs français. La carte de la neige montre déjà la Suisse romande et le nord de l’Italie ; les stations suisses et québécoises viendront quand on aura une source ouverte et fiable de leurs bulletins. La page Enneigement donne déjà les hauteurs mesurées en Suisse (SLF) et au Québec.']];
    const sources = html`<footer class="oc-src"><b>Sources.</b> Stations de ski (ouverture, pistes par couleur, remontées, hauteurs de neige déclarées, domaine skiable) : <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a>, d’après les bulletins publiés par les stations, l’ANMSM, le registre STRMTG des remontées mécaniques et OpenStreetMap (© contributeurs OpenStreetMap, ODbL). Carte de la neige : épaisseur estimée par les modèles ICON-D2 et ICON-EU du Deutscher Wetterdienst (DWD, CC BY 4.0)${CF && CF.src ? `, run du ${dC(CF.src[0].run)} à ${+String(CF.src[0].run).slice(11, 13)}${NB}h UTC` : ''} ; relief : Terrain Tiles (Mapzen, AWS). Hauteurs mesurées et bulletins d’estimation du risque d’avalanche : Météo-France (Licence Ouverte) ; SLF (CC BY 4.0). Prévisions des stations suivies : Météo-France (AROME) et IFS (ECMWF). Neige à venir sur la carte : DWD (ICON-D2, ICON-EU, CC BY 4.0) et IFS (ECMWF, données ouvertes CC BY 4.0)${AV ? `, calcul du ${dC(AV.t0.slice(0, 10))} à ${+String(AV.t0).slice(11, 13)}${NB}h UTC` : ''}. Risque d’avalanche : lis toujours le <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">bulletin officiel</a> avant une sortie hors piste.</footer>`;

    return html`<main class="stp"><div class="st-in">${haut}
      ${chiffres.length > 0 && html`<${StBloc} titre="La montagne aujourd’hui" sous=${SK ? `Bulletins des stations relevés jusqu’au ${dC(SK.t)} à ${hP(skT)}${skRetard ? ' : mise à jour en retard' : ''}` : 'Bulletins des stations indisponibles'}><${StChiffres} items=${chiffres}/></${StBloc}>`}
      <${StBloc} titre="Où trouver le soleil" sous="Mer de nuages : grisaille dans les vallées, soleil plus haut. D’après AROME (Météo-France), le satellite pour l’heure en cours et les bulletins d’avalanche.">
        ${mg === null ? html`<div class="mt-na">Prévisions des stations indisponibles pour le moment : nouvel essai dans un moment.</div>` : html`<div class="mt-g2"><div><h3 class="mt-h3">Mer de nuages aujourd’hui et demain</h3>
          ${MER.length ? html`<div class="mt-mer">${MER.slice(0, mob ? 6 : 8).map(({ f, e }) => html`<button type="button" onClick=${() => selF(f)}><span dangerouslySetInnerHTML=${{ __html: M.merSvg(f, e.z, 64, 46) }}/><span><b>${f.n}</b><span>${merC(f, e.z)}</span><span class="mt-mu" style="font-size:12px">${M.merQuand(e)} · ${regF(f)}</span></span></button>`)}</div>${MER.length > (mob ? 6 : 8) ? html`<p class="mt-src" style="margin-top:8px">et ${MER.length - (mob ? 6 : 8)} autres stations suivies</p>` : ''}` : html`<p class="mt-src" style="font-size:13.5px">Pas de mer de nuages prévue aujourd’hui ni demain sur les ${MGS.length} stations suivies.</p>`}</div>
          <div><h3 class="mt-h3">Grand soleil demain</h3><div class="mt-rg">${soleilR.map(o => html`<div><strong>${o.r}</strong>${o.T.length ? html`<span>${o.T.length} station${o.T.length > 1 ? 's' : ''} sur ${o.n} : ${o.T.slice(0, 4).map(f => f.n).join(', ')}${o.T.length > 4 ? '…' : ''}</span>` : html`<span class="mt-mu">pas de grand soleil prévu sur les ${o.n} station${o.n > 1 ? 's' : ''} suivie${o.n > 1 ? 's' : ''}</span>`}</div>`)}</div>
            <p class="mt-src" style="margin-top:8px">${SO ? `Grand soleil : au moins ${Math.round(SO_GS * 100)}${NB}% de la durée du jour au soleil en haut des pistes, d’après la carte « Soleil », qui montre les heures de soleil jour par jour sur 7 jours.` : 'Sur la carte, la couche « Soleil demain » montre le ciel prévu station par station.'}</p></div></div>`}</${StBloc}>
      <${StBloc} titre="Trouver une station" sous=${SK ? `${S.length} stations de ski en France, d’après skiradar.fr` : 'Bulletins des stations indisponibles'}>
        ${SK ? html`<label class="mt-q"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#536070" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input placeholder="Chercher une station" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Chercher une station de ski"/></label>
          <div class="mt-ch" role="group" aria-label="Trier les stations">${FIL.map(([k, t]) => html`<button type="button" aria-pressed=${fil === k && qn.length < 2} onClick=${() => { setFiltre(k); setQ(''); setTout(false); }}>${t}</button>`)}</div>
          ${LST.length && mob ? html`<ul class="mt-ls mt-lsm">${LST.map(ligneM)}</ul>${nL > LST.length && html`<button type="button" class="mt-more" onClick=${() => setTout(true)}>Voir tout (${nL})</button>`}`
          : LST.length ? html`<div class="mt-tw"><table class="mt-tb"><thead><tr><th>Station</th><th>État</th><th>Pistes ouvertes</th><th>Neige haut / bas</th><th class="mt-h">Domaine</th><th class="mt-h">Neige à venir</th><th class="mt-h">Demain</th></tr></thead><tbody>${LST.map(ligneT)}</tbody></table></div>
            ${nL > LST.length && html`<button type="button" class="mt-more" onClick=${() => setTout(true)}>Voir tout (${nL})</button>`}` : html`<p class="mt-src" style="font-size:13.5px">${qn.length >= 2 ? `Aucune station de ce nom parmi les ${S.length}.` : fil === 'ouvertes' ? 'Aucune station n’a publié d’ouverture récente.' : fil === 'soleil' ? 'Prévisions du soleil indisponibles.' : 'Rien à afficher pour ce tri.'}</p>`}
          ${fichesSk(LST)}
          <p class="mt-src" style="margin-top:8px">« Neige à venir » et « Demain » : seulement pour les ${MGS.length} stations dont Embellie calcule la prévision. Pistes : vertes, bleues, rouges, noires.</p>`
        : html`<div class="mt-na">Les bulletins des stations (skiradar.fr) ne se chargent pas pour le moment : nouvel essai dans un moment.</div>`}</${StBloc}>
      ${BR && M.AvListe ? html`<div class="mtn mt-avw"><${M.AvListe}/></div>` : bra === null ? html`<${StBloc} titre="Risque d’avalanche"><div class="mt-na">Bulletins d’avalanche indisponibles pour le moment. Lis le <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">bulletin officiel de Météo-France</a> avant toute sortie hors piste.</div></${StBloc}>` : ''}
      <${StComp} q=${comprendre}/>
      </div>${sources}</main>`;
  };
};
