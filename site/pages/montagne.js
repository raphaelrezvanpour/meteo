// Page Montagne et ski (#montagne), version 3 (28/12) : la carte d'abord, puis toujours les mêmes blocs dans le même ordre.
//   1. Autour de toi (stations, cols et sommets, favoris)  2. Où aller demain ? (soleil, ski, rando, luge)  3. Prochaines chutes  4. Risque d'avalanche
//   5. Explorer les massifs  6. Comprendre les données. Fiches, comparateur, recherche et annuaire s'ouvrent en volets ; le bouton retour ferme le dernier.
// Téléphone : une colonne. Ordinateur (960 px et plus) : la carte reste visible à gauche, le contenu et les volets sont à droite.
// Un seul jour de prévision pour toute la page (carte, sorties, fiche, comparateur). Aucun chiffre n'est fabriqué : une donnée absente est un tiret, 0 est une vraie mesure.
// Données :
//   - d/skiradar.json (outils/skiradar.py) : stations de ski, hauteurs de neige, pistes et remontées ouvertes DÉCLARÉES par les stations, domaine skiable,
//     relayés par skiradar.fr (attribution et lien vers la fiche obligatoires) ;
//   - d/neige/jour.json « carte_fr » (outils/neige_monde.py) : épaisseur de neige, neige fraîche cumulée (« avenir ») et heures de soleil (« soleil ») sur le relief ;
//     leurs grilles de valeurs servent aussi à lire la neige et le soleil de n'importe quel lieu à SON altitude (fonction sonde) ;
//   - d/neige/montagnes.json : hauteurs MESURÉES (Météo-France, SLF) ; d/bra.json : bulletins d'avalanche et mesures ;
//   - d/montagne.json (E.mont) : prévisions heure par heure des 43 stations suivies, à trois altitudes ; ailleurs, points de prévision du site (E.lieux) ;
//   - temps de route : service public de calcul d'itinéraire de l'IGN (sans clé), gardés dans le navigateur.
// L'ancienne page (MontAccueil, app.js) reste le repli si ce fichier ne se charge pas ; les pages des stations (#montagne-<id>) ne changent pas.
(window.EMB_PAGES = window.EMB_PAGES || {}).montagne = E => {
  const { html, useState, useEffect, useRef, NB, fr, cl, paris, useMob, StChiffres, StBloc, StComp } = E, M = E.mont || {};
  const ok = v => v != null && v !== '' && isFinite(v);
  const NBm = z => String(Math.round(z)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  const mT = v => ok(v) ? `${NBm(v)}${NB}m` : '—', cmT = v => ok(v) ? `${Math.round(v)}${NB}cm` : '—';
  const dkm = (a, b, c, d) => { const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dC = iso => { if (!iso) return ''; const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; };
  const hP = t => { const p = paris(t); return `${p.h}${NB}h${NB}${String(new Date(t).getUTCMinutes()).padStart(2, '0')}`; };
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
/* ===== page Montagne v3 ===== */
body.mtp{background:#FAF9F6}
@media(max-width:900px){body.mtp .top{min-height:54px;height:54px;padding-top:5px;padding-bottom:5px}}
@media(min-width:960px){body.mtp .top{position:sticky;top:0;box-shadow:0 1px 0 #E2E6EE}}
body.mtp .pd-col{min-width:0}body.mtp .pd-avis{white-space:normal;flex-wrap:wrap;max-width:100%;text-align:left}
html.mp-fige,html.mp-fige body{overflow:hidden}
.mp{--ink:#142747;--sub:#526380;--act:#0A57D1;--li:#E2E6EE;--nuit:#101E36;background:#FAF9F6;color:var(--ink);font:400 16px/1.45 Geist,system-ui,sans-serif;display:block;-webkit-tap-highlight-color:transparent}
.mp *{box-sizing:border-box}.mp h2,.mp p,.mp ul,.mp dl,.mp dd{margin:0;padding:0}.mp ul{list-style:none}.mp button,.mp select,.mp input{font:inherit;color:inherit;letter-spacing:inherit}.mp button{background:none;border:0;padding:0;cursor:pointer;text-align:left}.mp button:disabled{cursor:default}
.mp button:focus-visible,.mp a:focus-visible,.mp summary:focus-visible,.mp input:focus-visible{outline:3px solid #F5A400;outline-offset:2px}.mp h2:focus{outline:0}.mp .mp-so:focus-visible,.mp .mp-ca button:focus-visible,.mp .mp-ca summary:focus-visible{outline-offset:-3px;border-radius:16px}.mp-i{flex:none;display:block}
.mp-sr{position:absolute!important;width:1px;height:1px;margin:0;clip-path:inset(50%);overflow:hidden;white-space:nowrap}
.mp small{font-size:13px;line-height:1.4;color:var(--sub);display:block}
.mp-dis{font-family:Fraunces,Georgia,serif!important;font-style:italic;font-weight:700;letter-spacing:-.015em}
/* carte */
.mp-gau{position:relative;background:var(--nuit);color:#fff}
.mp-map{position:relative;overflow:hidden;background:#0F2342;height:clamp(265px,45svh,418px);isolation:isolate}
.mp-att{position:absolute;inset:0;background:#16294A}
.mp-co{position:absolute;z-index:5;top:12px;left:10px;right:10px;display:flex;justify-content:center;gap:6px;pointer-events:none}
.mp-co button{pointer-events:auto;position:relative;flex:1 1 auto;max-width:176px;min-height:40px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:2px 7px;border-radius:22px;border:1px solid rgba(255,255,255,.32);background:rgba(11,25,48,.84);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 2px 6px rgba(0,0,0,.18);color:#fff;font-size:14px;line-height:1.15;font-weight:650;letter-spacing:-.015em;white-space:nowrap}
.mp-co button::before,.mp-ot button::before{content:'';position:absolute;inset:-2px}
.mp-co button[aria-pressed=true]{background:#fff;border-color:#fff;color:var(--ink)}.mp-co button[aria-pressed=true] .mp-i{color:var(--act)}
.mp-ot{position:absolute;z-index:4;display:flex;flex-direction:column;gap:6px;pointer-events:none}.mp-ot-g{left:10px;top:64px}.mp-ot-d{right:10px;bottom:10px}
.mp-ot button{pointer-events:auto;position:relative;width:40px;height:40px;display:grid;place-items:center;border-radius:12px;border:1px solid rgba(255,255,255,.32);background:rgba(11,25,48,.88);color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2)}.mp-ot button[aria-pressed=true]{color:#FFD05C}
.mp-ici{position:absolute;left:0;top:0;height:28px;pointer-events:none;text-align:center!important;background:rgba(17,31,57,.95)!important;color:#fff!important;border-radius:8px;padding:0 6px!important;font:650 13px/28px Geist,system-ui,sans-serif!important;white-space:nowrap;letter-spacing:-.01em;box-shadow:0 1px 6px rgba(0,0,0,.3);z-index:3}
.mp-ko{position:absolute;z-index:4;left:60px;right:60px;bottom:10px;background:rgba(9,18,36,.9);border-radius:10px;padding:7px 11px;font-size:12.5px;line-height:1.35;text-align:center}
.mp-map .mt-n5{font-size:12px;line-height:15px}.mp-map .mt-p5{font-size:11.5px;height:17px;line-height:15px}.mp-map .mt-bul{z-index:6}
.mp-leg{display:flex;align-items:center;gap:12px;min-height:51px;padding:4px 8px 5px 14px;font-size:12.5px;line-height:1.2;color:#DFEBFF}.mp-l1{flex:0 0 46%;min-width:0}.mp-l1 strong{display:block;color:#fff;font-weight:650;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mp-l2{flex:1;min-width:0;display:flex;align-items:center;gap:7px}
.mp-ba{display:block}.mp-ba>i{display:flex;height:6px;border-radius:4px;overflow:hidden;margin:3px 0 2px}.mp-ba>i>u{flex:1}.mp-ba>span{display:flex;justify-content:space-between;font-size:10.5px;line-height:1.1}.mp-ba>span b{font-weight:500}
.mp-ex{flex:none;border-radius:5px;padding:2px 5px;font-size:12px;line-height:15px;font-weight:700;white-space:nowrap}.mp-lb{flex:none;width:44px;height:44px;margin:-2px -2px -2px 0;display:grid!important;place-items:center;border-radius:50%}
.mp-fr{padding:0 10px 9px;background:var(--nuit)}
/* frise */
.mp-jr{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.mp-jrl{grid-template-columns:42px repeat(7,minmax(0,1fr))}
.mp-jr button{min-height:46px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border-radius:11px;font-size:12px;line-height:1.15;color:var(--sub);background:#fff;border:1px solid var(--li);font-variant-numeric:tabular-nums}.mp-jr button b{font-size:16px;font-weight:700;color:var(--ink)}
.mp-jr button[aria-pressed=true]{background:var(--act);border-color:var(--act);color:#fff}.mp-jr button[aria-pressed=true] b{color:#fff}.mp-jr button:disabled{opacity:.42}
.mp-jrs button{background:rgba(255,255,255,.08);border-color:transparent;color:#C9D6EA}.mp-jrs button b{color:#fff}.mp-jrs button[aria-pressed=true]{background:#fff;color:var(--sub)}.mp-jrs button[aria-pressed=true] b{color:var(--ink)}
.mp-jr .mp-lire{background:rgba(255,255,255,.16);color:#fff;border-radius:50%;width:42px;min-height:42px;height:42px;align-self:center}.mp-jrn{font-size:12.5px;color:var(--sub);padding:6px 4px 0!important}.mp-fr .mp-jrn{color:#C9D6EA}
.mp-rg{display:block;width:100%;height:20px;margin:5px 0 -4px;-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer}.mp-rg::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#B072E6 var(--p),rgba(255,255,255,.22) var(--p))}.mp-rg::-moz-range-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#B072E6 var(--p),rgba(255,255,255,.22) var(--p))}.mp-rg::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}.mp-rg::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#fff}
/* contenu */
.mp-flx{display:flex;flex-direction:column;gap:22px;padding:9px 12px 26px}.mp-flx>section{scroll-margin-top:12px}
.mp-ti{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:36px;margin:0 3px 5px}.mp-ti h2{font:700 20.5px/1.2 Geist,system-ui,sans-serif;letter-spacing:-.025em;color:var(--ink);min-width:0}.mp-ti h2.mp-dis{font-size:25px;line-height:1.12}.mp-ti h2.mp-dl2{font-size:21px;letter-spacing:-.025em}
.mp-ti>small{text-align:right}
.mp-lk,.mp-av{display:inline-flex!important;align-items:center;gap:5px;min-height:40px;font-weight:650!important;font-size:14.5px!important;color:var(--act)!important;text-decoration:none;white-space:nowrap}.mp-av{color:#7A4A06!important;font-size:14px!important;position:relative}.mp-av .mp-i{color:#B36B00}.mp-av::before{content:'';position:absolute;inset:-3px -4px}.mp-lk2{padding:0 4px!important}
.mp-c{justify-content:center;width:100%;white-space:normal}
.mp-seg{display:flex;gap:2px;padding:3px;border-radius:14px;background:#E9EDF3}.mp-seg button{flex:1 1 auto;min-height:37px;display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:11px;padding:3px 6px;font-size:14px;font-weight:650;color:var(--sub);text-align:center;position:relative}.mp-seg button::before{content:'';position:absolute;inset:-4px 0}.mp-seg button[aria-pressed=true]{background:#fff;color:var(--act);box-shadow:0 1px 4px rgba(15,44,74,.14)}
.mp-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 5px!important;font-size:13px;line-height:1.35;color:var(--sub)}.mp-meta strong{font-weight:650;color:var(--ink);text-align:right}
.mp-ca{background:#fff;border:1px solid var(--li);border-radius:18px;box-shadow:0 1px 3px rgba(18,38,74,.04);overflow:hidden}.mp-pad{padding:14px}
.mp-li{display:flex;align-items:center;min-height:58px;padding-left:2px}.mp-li+.mp-li{border-top:1px solid var(--li)}.mp-sel{background:#EFF5FF;box-shadow:inset 3px 0 var(--act)}
.mp-fav{flex:none;width:44px;height:44px;display:grid!important;place-items:center;color:#637898!important;border-radius:50%}.mp-fav.on{color:#D92E52!important}.mp-fav.on svg{fill:currentColor}
.mp-lib{flex:1;min-width:0;display:flex!important;align-items:center;gap:8px;padding:7px 9px 7px 0!important;min-height:58px}.mp-col{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0;text-align:left}.mp-col strong{font-weight:650;font-size:16px;line-height:1.25;letter-spacing:-.015em}.mp-col strong em{font-style:normal;font-weight:400;font-size:13px;color:var(--sub);letter-spacing:0}
.mp-lib small{display:flex;flex-wrap:wrap;align-items:center;column-gap:5px}.mp-lib small i{font-style:normal}.mp-ch{color:#7A8BA6}
.mp-pv{flex:none;font-weight:700;font-size:14.5px;line-height:1.25;padding:5px 8px;border-radius:9px;background:#EEF2F8;color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums}.mp-p-rose{background:#FFE8F0;color:#7E2652}.mp-p-vert{background:#DDF5E9;color:#085C41}.mp-p-violet{background:#EEE7FF;color:#54348F}.mp-p-or{background:#FFF1C4;color:#6B3F02}.mp-pn{background:none;color:var(--sub)}
.mp-sq,.mp-sq2{background:linear-gradient(90deg,#fff,#F1F4F9,#fff)}.mp-sq2{height:190px;border-radius:12px;margin-top:10px}
.mp-pl{width:100%;min-height:46px;display:flex!important;align-items:center;justify-content:center;gap:6px;border-top:1px solid var(--li)!important;font-weight:650!important;font-size:14.5px!important;color:var(--act)!important}.mp-up .mp-i{transform:rotate(180deg)}
.mp-no,.mp-sk{margin:7px 5px 0}.mp-sk{font-size:12px!important}.mp-sk a,.mp-no a,.mp-dc a,.mp-nt a{color:inherit;text-decoration:underline;text-underline-offset:2px}.mp-vide{padding:18px 16px!important;font-size:15px;color:var(--sub);line-height:1.45}.mp-g{font-size:14.5px;line-height:1.5;color:var(--sub)}
.mp-bt,.mp-b2{width:100%;min-height:48px;margin-top:10px!important;border-radius:14px;display:flex!important;align-items:center;justify-content:center;gap:8px;font-weight:650!important;font-size:15.5px!important;text-align:center!important}.mp-bt{background:var(--act)!important;color:#fff!important}.mp-bt:disabled{background:#7C8CA7!important}.mp-b2{background:#fff!important;border:1px solid #CFD8E6!important;color:var(--act)!important}
/* sorties */
.mp-tr,.mp-dt{position:relative;display:inline-flex;align-items:center;gap:5px;min-height:40px;font-weight:650;font-size:14px;color:var(--act);white-space:nowrap}.mp-tr{flex:none;padding:0 11px;border-radius:22px;background:#fff;border:1px solid var(--li)}.mp-tr select,.mp-dt select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px}.mp-tr:focus-within,.mp-dt:focus-within{outline:3px solid #F5A400;outline-offset:2px;border-radius:20px}.mp-dt{display:flex;width:max-content;margin:0 auto 2px;font-size:15px}
.mp-ac{display:flex;gap:6px;margin-bottom:9px}.mp-ac button{flex:1 1 auto;min-height:42px;display:inline-flex;align-items:center;justify-content:center;gap:5px;border-radius:22px;padding:0 8px;background:#fff;border:1px solid var(--li);font-weight:650;font-size:14px;white-space:nowrap}.mp-ac button[aria-pressed=true]{background:var(--act);border-color:var(--act);color:#fff}
.mp-sun{position:relative;margin-top:10px;border-radius:18px;padding:13px 15px 6px;border:1px solid #F1E3C3;color:#4A2C05;background:linear-gradient(90deg,#FFFAEB 2%,rgba(255,249,233,.94) 50%,rgba(255,249,233,.72) 70%,rgba(255,249,233,.06) 92%),url(img/montagne/soleil.webp) center/cover #FFF6DF}.mp-sun .mp-dis{font-size:24px;line-height:1.14;margin:3px 0 5px;max-width:82%;color:#2F1D04;text-wrap:balance}.mp-sun p:not(.mp-dis):not(.mp-ey){font-size:14.5px;line-height:1.42;max-width:76%;font-weight:500;text-wrap:pretty}.mp-sun .mp-lk{margin-right:16px;color:#0A4DB8!important}
.mp-ey{font-size:12.5px;font-weight:650;line-height:1.3}
.mp-sos{margin-top:10px}.mp-so{display:block;width:100%;padding:11px 12px 12px!important}.mp-so+.mp-so{border-top:1px solid var(--li)}.mp-be{display:flex;align-items:center;justify-content:space-between;gap:6px 12px;flex-wrap:wrap}.mp-so strong{font-weight:650;font-size:16px;letter-spacing:-.015em}.mp-cr{display:inline-flex;align-items:center;gap:5px;font-weight:700;font-size:14px;color:#7F4602;white-space:nowrap}.mp-cr .mp-i{color:#D98200}.mp-so small{display:flex;align-items:center;gap:5px;margin-top:1px}
.mp-h.pa{opacity:.55}#mp-sorties .mp-jr+.mp-ca,#mp-sorties .mp-dt+.mp-ca{margin-top:10px}.mp-hs{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:2px;margin-top:8px}.mp-h{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 0 4px;border-radius:7px;background:#F0F3F8;color:var(--sub);font-size:11.5px;line-height:1.1;font-weight:600}.mp-h em{font-style:normal;white-space:nowrap}.mp-h.on{background:#FFEFC2;color:#7A4003}.mp-h.nd{background:repeating-linear-gradient(135deg,#F7F9FC 0 4px,#EDF1F7 4px 8px)}.mp-hnd{height:20px;line-height:20px}
/* chutes */
.mp-pan{position:relative;padding:8px 15px 15px;color:#fff;background:linear-gradient(90deg,rgba(0,35,102,.93),rgba(4,44,114,.66) 55%,rgba(4,44,114,.06)),url(img/montagne/panorama.webp) center/cover #0B2E70}.mp-pan .mp-lch{color:#fff}.mp-pan .mp-dis{font-size:24px;line-height:1.15;margin:1px 0 4px}.mp-pan small{color:#fff;font-weight:600;text-shadow:0 1px 5px rgba(4,38,91,.7)}.mp-pan .mp-pz{font-weight:500;color:#E2EEFF}
.mp-lch{display:inline-flex!important;align-items:center;gap:6px;min-height:42px;max-width:100%;font-size:15.5px!important;color:var(--act)}.mp-lch b{font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mp-3j{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:12px 12px 6px}.mp-3j button{display:flex;flex-direction:column;align-items:center;gap:7px;padding:10px 2px 9px;border-radius:13px;background:#F3F6FB;font-size:14px;color:var(--sub)}.mp-3j button[aria-pressed=true]{background:#E8F1FF;box-shadow:inset 0 0 0 1px #A9CBFA}.mp-3j strong{font-size:16.5px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}.mp-br{display:flex;align-items:flex-end;width:28px;height:42px;border-bottom:1px solid #9DB8EC}.mp-br i{display:block;width:100%;border-radius:5px 5px 0 0;background:linear-gradient(#8DBAFE,#457DE3)}
.mp-nv{padding:0 14px}.mp-pad .mp-nv{padding:0}.mp-nt{padding:2px 14px 13px!important;font-size:12.5px;line-height:1.4;color:var(--sub)}.mp-gs{display:block;font-size:17px;font-weight:650;margin-bottom:2px}
/* avalanche */
.mp-avc{display:flex;align-items:center;gap:13px;margin-bottom:8px}.mp-avc .avb{flex:none}.mp-avr{font-weight:650;font-size:15px}.mp-2l{display:flex;flex-wrap:wrap;gap:0 20px}
/* massifs */
.mp-ph{position:relative;padding:14px 16px 15px;color:#fff;background:linear-gradient(90deg,rgba(0,38,105,.93),rgba(7,55,121,.66) 52%,rgba(7,55,121,.06) 96%),url(img/montagne/sommets.webp) center/cover #0D3A7D}.mp-ph .mp-dis{font-size:26px;line-height:1.14;margin:2px 0 4px;max-width:86%;text-shadow:0 1px 6px rgba(0,50,118,.6)}.mp-ph small{color:#EAF2FF;max-width:84%;text-shadow:0 1px 5px rgba(14,45,102,.6)}
.mp-rh{padding:10px 15px!important;font-size:13px;color:var(--sub);background:#F5F8FC}
.mp-de+.mp-de{border-top:1px solid var(--li)}.mp-de summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;min-height:52px;padding:7px 14px;font-size:15.5px;line-height:1.3}.mp-de summary::-webkit-details-marker{display:none}.mp-de summary b{flex:1;font-weight:650}.mp-de summary>span{font-weight:700;color:#085C41;font-variant-numeric:tabular-nums;font-size:14.5px}.mp-de summary>.mp-i{color:#647899}.mp-de summary>.mp-i:last-child{transition:transform .15s}.mp-de[open] summary>.mp-i:last-child{transform:rotate(180deg)}
.mp-dc{padding:0 15px 8px;display:flex;flex-direction:column;gap:7px;font-size:14.5px}.mp-dc .mp-sk{margin:0}.mp-tx{gap:10px}.mp-tx p{font-size:14.5px;line-height:1.55;color:#33466A}.mp-tx p+p{margin-top:9px}.mp-dc.mp-tx{padding-bottom:16px}.mp-tx a{color:var(--act)}.mp-pg{height:7px;border-radius:5px;background:#EAEEF5;overflow:hidden;margin:7px 0 2px}.mp-pg i{display:block;height:100%;border-radius:5px;background:#26976F}
.mp-rgl{display:flex!important;width:100%;align-items:center;gap:8px;min-height:42px;font-size:14.5px!important}.mp-rgl span{flex:1}.mp-rgl b{font-weight:650;font-variant-numeric:tabular-nums}.mp-ulr li+li{border-top:1px solid #EFF2F7}
.mp-fin .mp-b2{margin:0!important}
/* volets */
.mp-vo{position:fixed;inset:auto 0 0;width:100%;max-width:520px;margin:auto auto 0;padding:0;border:0;max-height:94dvh;overflow-y:auto;overscroll-behavior:contain;background:#FAF9F6;color:var(--ink);border-radius:22px 22px 0 0;box-shadow:0 -8px 40px rgba(6,26,61,.3);z-index:60}.mp-vo::backdrop{background:rgba(7,25,54,.52)}.mp-vo[open]{animation:mpv .18s ease-out}@keyframes mpv{from{transform:translateY(14px);opacity:.3}}
.mp-vt{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:8px;padding:8px 10px 8px 16px;background:#FAF9F6;border-bottom:1px solid var(--li)}.mp-vt h2{flex:1;font:700 18px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.02em}.mp-ro2{flex:none;width:42px;height:42px;display:grid!important;place-items:center;border-radius:50%;background:#fff!important;border:1px solid var(--li)!important}.mp-vc{padding:12px 13px calc(26px + env(safe-area-inset-bottom));display:block}.mp-vc>.mp-ti{margin-top:18px}.mp-vc>.mp-jr{margin:10px 0}.mp-vc>.mp-ph{border-radius:18px}.mp-phf{padding-right:58px}.mp-phf .mp-fav{position:absolute;right:9px;top:9px;color:#fff!important;background:rgba(7,28,70,.62)!important}.mp-phf .mp-fav.on{color:#FF7C92!important}
.mp-nivs{margin:0 0 10px}.mp-nivs button{padding:6px 8px;gap:9px;text-align:left;line-height:1.25}.mp-nivs small{color:inherit;font-weight:500}
.mp-gh{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin-top:10px}.mp-gh button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 0;border-radius:9px;font-size:13px;font-weight:600;color:var(--sub);min-height:52px}.mp-gh button[aria-pressed=true]{background:#EAF2FF;color:var(--act)}.mp-gs2{display:block;width:100%;height:auto;overflow:visible}
.mp-ro{display:flex;flex-wrap:wrap;align-items:center;gap:6px 11px;padding:9px 11px!important;border-radius:12px;background:#EFF5FF;font-size:14px}.mp-ro b{font-weight:700}.mp-ro span{display:inline-flex;align-items:center;gap:5px}.mp-vd{display:grid;place-items:center;color:var(--sub)}
.mp-pad>.mp-be{padding:5px 0;font-size:15px}.mp-pad .mp-be strong,.mp-pad .mp-be b{font-weight:700}.mp-ln{border-top:1px solid var(--li);margin-top:8px;padding-top:11px!important}
.mp-cp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:11px 0 2px}.mp-cp small{display:flex;align-items:center;gap:5px}.mp-cp i{width:9px;height:9px;border-radius:50%}.mp-cp b{font-size:15.5px;font-weight:700;font-variant-numeric:tabular-nums}
.mp-dl{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px;margin:12px 0 8px!important}.mp-dl dt{font-size:13px;color:var(--sub)}.mp-dl dd{font-size:16.5px;font-weight:700;line-height:1.3;font-variant-numeric:tabular-nums}.mp-dl dd small{font-weight:400}.mp-al{background:#FFF3DF;color:#6B3F02!important;border-radius:10px;padding:8px 11px;margin:6px 0}.mp-pad .mp-no{margin:7px 0 0}
.mp-q{display:flex;align-items:center;gap:9px;height:50px;padding:0 14px;border-radius:14px;background:#fff;border:1px solid #C5D0E0;color:var(--sub);margin-bottom:10px}.mp-q input{flex:1;min-width:0;height:100%;border:0;background:none;outline:0!important;font-size:16px!important;color:var(--ink)!important;-webkit-appearance:none}.mp-q:focus-within{border-color:var(--act);box-shadow:0 0 0 3px rgba(10,87,209,.16)}
.mp-op{display:flex!important;width:100%;align-items:center;gap:11px;min-height:58px;padding:8px 13px!important}.mp-op+.mp-op{border-top:1px solid var(--li)!important}.mp-op>.mp-i{color:#7A8BA6}.mp-op[aria-pressed=true]{background:#EFF5FF!important}.mp-op[aria-pressed=true]>.mp-i{color:var(--act)}.mp-op:disabled{opacity:.5}.mp-ty{flex:none;width:72px;text-align:center;font-size:12px;font-weight:650;color:#3E5478;background:#EAEFF7;border-radius:7px;padding:4px 0}
.mp-act{position:sticky;bottom:0;padding:8px 0 4px;background:#FAF9F6}.mp-act .mp-bt{margin:0!important}
.mp-fl{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -13px;padding:2px 13px 8px}.mp-fl::-webkit-scrollbar{display:none}.mp-fl button{flex:none;min-height:40px;padding:0 13px;border-radius:21px;background:#fff;border:1px solid var(--li);font-size:14px;font-weight:650}.mp-fl button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}
.mp-tri{display:flex;align-items:center;gap:9px;font-size:14px;color:var(--sub)}.mp-tri select{height:42px;padding:0 10px;border:1px solid #C5D0E0;border-radius:11px;background:#fff;font-weight:650;color:var(--ink);font-size:16px}
.mp-tw{overflow-x:auto}.mp-tb{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;table-layout:fixed}.mp-tb th,.mp-tb td{padding:9px 6px;text-align:center;border-top:1px solid var(--li);vertical-align:middle;overflow-wrap:anywhere;hyphens:auto}.mp-tb tr:first-child>*{border-top:0}.mp-tb th:first-child{width:24%;text-align:left;padding-left:12px;font-weight:500;color:var(--sub);font-size:13px;overflow-wrap:normal;hyphens:none}.mp-tb td{font-weight:650}.mp-tb .mp-lk{white-space:normal;text-align:center!important;justify-content:center;line-height:1.2;font-size:14px!important}
.mp-bra{padding:0!important;margin:0!important;max-width:none!important}.mp-bra .avm{margin:0;border-radius:18px;padding:4px}.mp-bra .zjh{display:block!important;padding:12px 14px 4px!important}
/* plein écran */
.mp-plein .mp-gau{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}.mp-plein .mp-map{flex:1;height:auto}.mp-plein .mp-co{top:calc(12px + env(safe-area-inset-top))}.mp-plein .mp-ot-g{top:calc(64px + env(safe-area-inset-top))}.mp-plein~*{visibility:hidden}
@media(max-width:408px){.mp-co .mp-i{display:none}}
@media(max-width:374px){.mp-ti h2{font-size:18.5px}.mp-ti h2.mp-dis{font-size:21px}.mp-ti h2.mp-dl2{font-size:18px}.mp-flx{padding-inline:9px}.mp-leg{gap:8px;padding-left:10px;font-size:12px}.mp-ac{gap:4px}.mp-ac button{font-size:13px;gap:4px;padding:0 5px}.mp-seg button{font-size:13px}.mp-lib{gap:5px}.mp-lib>.mp-ch{display:none}.mp-tr{padding:0 8px;font-size:13px}.mp-jr{gap:3px}.mp-jrl{grid-template-columns:36px repeat(7,minmax(0,1fr))}.mp-jr .mp-lire{width:36px;height:36px;min-height:36px}.mp-sun p:not(.mp-dis):not(.mp-ey){max-width:84%}.mp-h{font-size:10.5px}.mp-l2 span{font-size:11.5px}.mp-av{font-size:13px!important}}
@media(max-width:374px){body.mtp .nav.navm a{min-width:0;font-size:11.5px;letter-spacing:-.02em}}
@media(max-width:359px){.mp-co{gap:4px;left:6px;right:6px}.mp-co button{font-size:12.6px;padding:2px 4px;letter-spacing:-.025em}}
@media(max-width:315px){.mp-co{justify-content:flex-start;overflow-x:auto;pointer-events:auto;scrollbar-width:none}.mp-co button{flex:none;padding:2px 10px}}
/* ordinateur : carte à gauche, toujours visible ; contenu à droite ; les volets s'ouvrent sur la colonne de droite, la carte reste utilisable */
@media(min-width:960px){.mp{--hd:72px;--col:clamp(430px,36vw,580px);display:grid;grid-template-columns:minmax(0,1fr) var(--col);align-items:start}
.mp-gau{position:sticky;top:var(--hd);height:calc(100dvh - var(--hd));display:flex;flex-direction:column}.mp-map{flex:1;height:auto;min-height:260px}.mp-plein .mp-gau{height:auto}
.mp-co{top:16px;left:18px;right:18px;gap:9px}.mp-co button{min-height:44px;font-size:15px;gap:8px;padding:2px 14px;transition:background .15s}.mp-co button:not([aria-pressed=true]):hover,.mp-ot button:hover{background:rgba(26,46,82,.94)}.mp-co .mp-i{width:18px;height:18px}.mp-ot-g{left:18px;top:76px}.mp-ot-d{right:18px;bottom:18px}
.mp-map .mt-n5{font-size:13px;line-height:16px}.mp-map .mt-p5{font-size:12px}
.mp-leg{padding:9px 14px 9px 20px;gap:30px;font-size:13.5px}.mp-l1{flex:1 1 0;max-width:420px}.mp-l1 strong{font-size:13.5px}.mp-ba>i{height:8px}.mp-ba>span{font-size:11.5px}.mp-l2{flex:1 1 0}.mp-fr{padding:0 18px 13px}.mp-fr .mp-jr{max-width:760px}.mp-rg{max-width:760px}
.mp-flx{padding:18px 22px 40px;gap:28px;min-height:calc(100dvh - var(--hd))}.mp-flx>section{scroll-margin-top:84px}.mp-ti h2{font-size:22px}.mp-ti h2.mp-dis{font-size:29px}.mp-ti h2.mp-dl2{font-size:25px}.mp-lib:hover,.mp-so:hover,.mp-op:hover:not(:disabled),.mp-de summary:hover,.mp-pl:hover{background:#F6F9FE!important}.mp-sel .mp-lib:hover{background:transparent!important}.mp-bt:hover{background:#084AB3!important}
.mp-voo{inset:var(--hd) 0 0 auto;width:var(--col);max-width:none;height:calc(100dvh - var(--hd));max-height:none;margin:0;border-radius:0;border-left:1px solid var(--li);box-shadow:-10px 0 34px rgba(6,26,61,.14);z-index:18}.mp-voo[open]{animation:mpo .16s ease-out}@keyframes mpo{from{transform:translateX(18px);opacity:.3}}.mp-plein .mp-voo{z-index:55;inset:0 0 0 auto;height:100dvh}.mp-voo .mp-vc{padding:16px 22px 34px}.mp-voo .mp-vt{padding-left:22px}.mp-voo .mp-fl{margin-inline:-22px;padding-inline:22px;flex-wrap:wrap}}
@media(min-width:960px) and (max-width:1100px){.mp{--col:clamp(410px,42vw,460px)}.mp-co button{padding:2px 8px;font-size:14px;gap:6px}}
@media(prefers-reduced-motion:reduce){.mp *,.mp-vo[open]{animation:none!important;transition:none!important}}

.mp-eff{margin-bottom:9px}.mp-eff small{display:block;font-size:12px;font-weight:500;line-height:1.2}.mp-eff button{padding-block:5px}.mp-pied{display:flex;align-items:center;gap:5px;margin-top:2px}`;
  const css = () => { if (!document.getElementById('css-montagne3')) { const s = document.createElement('style'); s.id = 'css-montagne3'; s.textContent = CSS; document.head.appendChild(s); } };

  // ---------- déplacement et zoom de la carte du haut : même code que la page Cyclones (Geste), avec une vue de départ facultative (v1, ta ville)
  // repères (stations, chiffres, noms, frontières, ta ville) masqués d'un toucher sur l'œil : plus retenu d'une visite à l'autre (16/12, Raph : un œil touché
  // par mégarde laissait la carte « sans rien » à chaque retour) ; l'ancien réglage gardé dans le navigateur est effacé
  const REP = 'emb-montagne-reperes';
  // réglages gardés tant que l'onglet reste ouvert : au retour d'une page de station, on retrouve sa couche, son jour, son cadrage, ses filtres et sa position de lecture
  const MEMO = { rep: true, vue: null, y: 0, et: null, pile: [] };
  try { localStorage.removeItem(REP); } catch (e) { /* navigation privée */ }
  const PINCE = 'emb-cy-pince';         // même clé que Cyclones : déjà zoomé une fois, l'aide « Pincez pour zoomer » ne revient plus
  const vu = () => { try { return localStorage.getItem(PINCE) === '1'; } catch (e) { return true; } };
  function Geste({ v0, v1, borne: borneP, mob, rendu, onTap, onSurvol, api, surVue, libre }) {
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
    const pose = (n, net) => { const b = borne(n), g = G.current; vr.current = b; if (net) { cancelAnimationFrame(g.raf); g.raf = 0; vars(b, true); g.pal = PAL(b.s); setV(b); if (surVue) surVue(b); return; }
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
    const r0 = () => { const r = el.current.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
    if (api) api.current = { zoom: f => zoomA(f, ...r0(), true), pose: q => pose(q, true), v: () => vr.current };
    return html`<div class="mt-ge" ref=${el} style=${`touch-action:${libre ? 'none' : 'pan-y'};--k:${vc.s};--tx:${vc.x}px;--ty:${vc.y}px`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onLostPointerCapture=${up} onPointerLeave=${e => { if (e.pointerType === 'mouse' && !G.current.p.size) survol(null); }}>${rendu(vc)}</div>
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
  // ====================================================================== données partagées de la page (lues une fois, gardées d'une visite à l'autre)
  const DS = { SK: undefined, NJ: undefined, MO: undefined, CT: null, mg: undefined, bra: undefined, BU: undefined, t: 0, n: 0, ix: false }, ABO = new Set();
  let disR = 0; const dis = () => { DS.n++; if (!disR) disR = requestAnimationFrame(() => { disR = 0; ABO.forEach(f => f()); }); };
  const LX = E.lieux || null, SITE_IGN = 'https://data.geopf.fr/navigation/itineraire';
  const chargeTout = () => { if (Date.now() - DS.t < 4 * 6e4) return; DS.t = Date.now();
    const J = u => fetch((window.DATA_BASE || '') + u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null), pose = (k, v) => { DS[k] = v; KD = null; dis(); };
    J('d/skiradar.json').then(o => pose('SK', o && Array.isArray(o.s) && o.s.length ? o : DS.SK || null));
    (E.charge ? E.charge('neige').catch(() => null) : J('d/neige/jour.json')).then(j => { if (j && DS.NJ && j.maj !== DS.NJ.maj) { GRI.clear(); TIR.clear(); } pose('NJ', j || DS.NJ || null); });
    fetch(E.img('neige', 'montagnes.json'), { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(o => pose('MO', o && o.montagnes ? o.montagnes : null)).catch(() => pose('MO', null));
    if (!DS.CT) fetch('img/contours.json').then(r => r.ok ? r.json() : null).then(o => pose('CT', o)).catch(() => {});
    if (M.chargeMG) M.chargeMG().then(() => pose('mg', M.MG())).catch(() => pose('mg', null)); else pose('mg', null);
    if (M.chargeBRA) M.chargeBRA().then(b => pose('bra', b || null)); else pose('bra', null); };
  // sommets, cols et stations du site (sommets.json, ≈ 90 Ko compressés) : lus seulement quand on en a besoin (onglet, rando, recherche, fiche)
  let IXP = null; const index = () => IXP || (IXP = LX ? LX.index().then(() => { DS.ix = true; dis(); }).catch(() => { IXP = null; }) : Promise.resolve());

  // buts de balade et de rando (buts.json : lacs, cascades, refuges, belvédères, cols et sommets qu'un sentier dessert, OpenStreetMap) : lus seulement pour « Rando »
  let BUP = null; const buts = () => BUP || (BUP = fetch('buts.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(o => { DS.BU = Array.isArray(o) ? o : []; dis(); }).catch(() => { DS.BU = null; dis(); setTimeout(() => { BUP = null; }, 2e4); }));

  // ---------- jours ----------
  const isoDe = t => { const o = {}; for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t))) o[p.type] = p.value; return `${o.year}-${o.month}-${o.day}`; };
  const plusJ = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10); };
  const kIso = iso => { const [y, m, d] = iso.split('-').map(Number); return paris(Date.UTC(y, m - 1, d, 12)).k; };
  const auj = () => isoDe(Date.now()), jD = iso => +iso.slice(8), jDt = iso => jD(iso) === 1 ? '1er' : String(jD(iso)), jM = iso => MOIS[+iso.slice(5, 7) - 1];
  // « demain », « mercredi 30 » ; jC3 : « Mer. 30 »
  const jNom = iso => iso === auj() ? 'aujourd’hui' : iso === plusJ(auj(), 1) ? 'demain' : `${JSEM[jSem(iso)]} ${jDt(iso)}`;
  const jLong = iso => `${JSEM[jSem(iso)]} ${jDt(iso)} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][+iso.slice(5, 7) - 1]}`;
  const jC3 = iso => MAJ1(JSEM[jSem(iso)].slice(0, 3)) + '. ' + jDt(iso), jSoir = iso => iso === auj() ? 'ce soir' : iso === plusJ(auj(), 1) ? 'demain soir' : `${JSEM[jSem(iso)]} ${jDt(iso)} au soir`;

  // ---------- grilles de valeurs de la carte (PNG en niveaux de gris) et « sonde » : la valeur de la carte autour d'un lieu, à une altitude donnée ----------
  // Le relief sert de sonde : dans un rayon de 7 km (12 au besoin), on garde les points de la carte dont l'altitude est celle demandée (±200 m, les plus proches
  // comptent le plus). C'est la même valeur que celle de la couche affichée ; vérifié sur les stations suivies (Chamrousse 2 250 m : 7,4 h ici, 7,3 h au calcul).
  // undefined : la grille se charge ; null : pas de point de la carte à cette altitude (tiret à l'écran, jamais une valeur devinée)
  const GRI = new Map(), TIR = new Map();
  const vqN = () => DS.NJ && DS.NJ.maj ? '?v=' + DS.NJ.maj.replace(/\D/g, '') : '', urlN = f => E.img('neige', f) + vqN();
  const grille = f => { if (!f) return null; let e = GRI.get(f); if (!e) { e = { d: null, ko: false }; GRI.set(f, e); const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const D = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = D[i * 4]; e.d = { w: c.width, h: c.height, a }; } catch (x) { e.ko = true; } dis(); };
      im.onerror = () => { e.ko = true; dis(); }; im.src = urlN(f); } return e.d || (e.ko ? null : undefined); };
  const CFR = () => DS.NJ && DS.NJ.carte_fr && DS.NJ.carte_fr.carte ? DS.NJ.carte_fr : null;
  const tirage = (la, lo, z) => { const CF = CFR(), V = CF && (CF.valeurs || (CF.avenir || {}).valeurs || (CF.soleil || {}).valeurs); if (!V || !V.alt || !ok(z)) return null; const A = grille(V.alt); if (!A) return A;
    const cle = `${la}|${lo}|${Math.round(z / 10)}`; if (TIR.has(cle)) return TIR.get(cle);
    const B = CF.box, [fx, fy] = proj(B)(la, lo), x0 = fx * A.w, y0 = fy * A.h, km = (B[2] - B[0]) * 111.32 * Math.cos(la * Math.PI / 180) / A.w; let r = null;
    if (fx > 0 && fx < 1 && fy > 0 && fy < 1) for (const R of [7, 12]) { const n = Math.ceil(R / km), C = []; let hi = 0, lo_ = 1e5;
      for (let y = Math.max(0, Math.floor(y0) - n); y <= Math.min(A.h - 1, Math.floor(y0) + n); y++) for (let x = Math.max(0, Math.floor(x0) - n); x <= Math.min(A.w - 1, Math.floor(x0) + n); x++) {
        const v = A.a[y * A.w + x]; if (!v) continue; const d = Math.hypot(x + .5 - x0, y + .5 - y0) * km; if (d > R) continue; const h = v * 20; C.push([y * A.w + x, d, h]); if (h > hi) hi = h; if (h < lo_) lo_ = h; }
      // sommet plus haut (ou vallée plus basse) que tous les points de la carte : les points les plus proches en altitude, à 400 m au plus
      let zc = z; if (z > hi + 60) zc = z - hi <= 400 ? hi - 30 : null; else if (z < lo_ - 60) zc = lo_ - z <= 250 ? lo_ + 30 : null;
      if (zc == null) continue; const i = [], w = []; for (const [q, d, h] of C) { if (Math.abs(h - zc) > 200) continue; i.push(q); w.push(Math.exp(-((d / 3) ** 2) / 2 - ((h - zc) / 80) ** 2 / 2)); }
      if (i.length >= 2 && w.reduce((a, b) => a + b, 0) > .02) { r = { i, w }; break; } }
    TIR.set(cle, r); return r; };
  const sonde = (f, dec, la, lo, z) => { const t = tirage(la, lo, z); if (!t) return t; const G = grille(f); if (!G) return G; let s = 0, w = 0; for (let k = 0; k < t.i.length; k++) { const v = G.a[t.i[k]]; if (v === 255) continue; s += t.w[k] * dec(v); w += t.w[k]; } return w > .02 ? s / w : null; };

  // ---------- tout ce qui se déduit des données (refait seulement quand elles changent, ou à la minute) ----------
  let KD = null;
  const K = () => { const mn = Math.floor(Date.now() / 6e4); if (KD && KD.mn === mn && KD.n0 === DS.SK && KD.n1 === DS.NJ && KD.n2 === DS.mg && KD.n3 === DS.bra && KD.n4 === DS.MO) return KD;
    const { SK, NJ, MO, mg, bra } = DS, now = Date.now(), CF = CFR(), B = CF ? CF.box : BOX0;
    const jrs = o => o && Array.isArray(o.jours) && o.jours.length ? o : null, AV = jrs(CF && CF.avenir), SO = jrs(CF && CF.soleil);
    const S = SK ? SK.s.filter(s => ok(s.la) && ok(s.lo)) : [], skT = SK ? Date.parse(SK.t || '') : NaN;
    const MGS = mg && mg._ok ? mg.stations : [], fMap = new Map(); MGS.forEach(f => { if (f.sk && f.sk.id) fMap.set(f.sk.id, f); });
    const BR = bra || null, massif = (la, lo) => BR && M.massifDe ? M.massifDe(la, lo) : null;
    // mesures de hauteur de neige et leur contrôle (jamais 0 cm affiché ; mesures douteuses écartées, avec leur raison)
    const STm = MO && Array.isArray(MO.stations) ? MO.stations.filter(x => ok(x.hs) && ok(x.la) && x.src !== 'eccc' && (!x.t || now - Date.parse(x.t.length <= 10 ? x.t + 'T12:00:00Z' : x.t) < 36 * 36e5)) : [];
    const vk = [MO, BR, B], VERIF = VMC && VMC.k.every((x, i) => x === vk[i]) ? VMC.V : verifMes(STm.filter(m => m.lo >= B[0] - .3 && m.lo <= B[2] + .3 && m.la >= B[1] - .3 && m.la <= B[3] + .3), BR, massif); VMC = { k: vk, V: VERIF };
    // villages d'un même domaine qui partagent le même bulletin (Arc 1600, Arc 1800…) : comptés une fois, sous le nom de celui qui publie ses km, sinon le plus court
    const gk = s => s.rl && s.pt && s.po != null ? `b|${s.po}|${s.pt}|${s.ro}|${s.rt}|${s.rl}` : s.dr && s.pt ? `${s.dr}|${s.pt}` : s.id, GRP = new Map(); S.forEach(s => { const k = gk(s); GRP.set(k, (GRP.get(k) || 0) + 1); });
    const prefR = (a, b) => (ok(b.km) - ok(a.km)) || a.n.length - b.n.length, REPG = new Map(); [...S].sort(prefR).forEach(s => { if (!REPG.has(gk(s))) REPG.set(gk(s), s); });
    const uniq = L => { const v = new Set(); return L.filter(s => { const k = gk(s); if (v.has(k)) return false; v.add(k); return true; }).map(s => REPG.get(gk(s)) || s); }, autres = s => (GRP.get(gk(s)) || 1) - 1;
    const avecB = uniq(S.filter(s => etat(s) !== 'nc')), O = uniq(S.filter(ouv)), O100 = O.filter(s => etat(s) === 'ouvert' || pct(s) >= .99), Hs = uniq(S.filter(s => ok(nhH(s))).sort((a, b) => b.nh - a.nh || (b.km || 0) - (a.km || 0)));
    const som = (L, k) => L.reduce((a, s) => a + (s.po != null && s.pt ? s[k] : 0), 0);
    // jours de la frise : sept jours à partir d'aujourd'hui (ou du premier jour de la carte quand elle vient d'être refaite le soir)
    const a0 = auj(), D0 = [...((AV || SO || {}).jours || [])].map(j => j.jour).filter(j => j >= a0)[0] || a0, JOURS = Array.from({ length: 7 }, (_, i) => plusJ(D0, i));
    const iAV = iso => AV ? AV.jours.findIndex(j => j.jour === iso) : -1, iSO = iso => SO ? SO.jours.findIndex(j => j.jour === iso) : -1;
    const runMG = mg && mg.run ? Date.parse(mg.run) : NaN, ieJ = AV ? AV.jours.map(j => Math.round((finJ(j.jour) - runMG) / 36e5)) : [], kMax = AV && mg ? ieJ.reduce((a, ie, i) => ok(ie) && ie <= mg.heures ? i + 1 : a, 0) : 0;
    return (KD = { mn, n0: SK, n1: NJ, n2: mg, n3: bra, n4: MO, CF, B, AV, SO, S, skT, skRetard: !!(SK && ok(skT) && now - skT > 30 * 36e5), MGS, fMap, BR, massif, STm, VERIF, MOK: VERIF.ok, gk, uniq, autres, REPG, avecB, O, O100, Hs, sPo: som(avecB, 'po'), sPt: som(avecB, 'pt'), JOURS, iAV, iSO, runMG, ieJ, kMax, cum: new Map(), sol: new Map() }); };
  // hauteur « en haut des pistes » publiée par la station ; un poste Météo-France (Pralognan : 1 416 m) reste une mesure à SON altitude, pas celle du sommet
  const nhH = s => ok(s.nh) && etat(s) !== 'nc' && !(s.src === 'meteo-france-nivo' && ok(s.pz) && ok(s.as) && s.as - s.pz > 200) ? s.nh : null;
  const nhPoste = s => ok(s.nh) && etat(s) !== 'nc' && nhH(s) == null ? { cm: s.nh, z: s.pz } : null;

  // ---------- lieux : station (bas et haut), commune, village, col ou sommet (une altitude) ----------
  const REGL = new Map(), noteL = L => { REGL.set(L.id, L); return L; }, slg = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lieuS = s => { const k = K(), a = REGL.get(s.id); if (a && a.s === s && a.f === k.fMap.get(s.id)) return a; const f = k.fMap.get(s.id) || null;
    return noteL({ id: s.id, type: 'station', n: s.n, la: s.la, lo: s.lo, s, f, haut: f ? f.z[0] : ok(s.as) ? s.as : null, bas: f ? f.z[2] : ok(s.ab) ? s.ab : null, mass: f ? f.m : null }); };
  const lieuP = o => { if (o.ty === 'station') { const s = stProche(o); if (s) return lieuS(s); }
    return REGL.get(o.id) || noteL({ id: o.id, type: o.k === 'c' ? (o.h ? 'village' : 'commune') : o.ty === 'station' ? 'station' : o.ty || 'sommet', n: o.n, la: o.la, lo: o.lo, z: ok(o.z) ? o.z : null, haut: ok(o.z) ? o.z : null, bas: ok(o.z) ? o.z : null, o }); };
  const stProche = o => { const sl = slg(o.n); let b = null, bd = 9; for (const s of K().S) { const d = dkm(o.la, o.lo, s.la, s.lo); if (d > 9) continue; const t = slg(s.n), m = t === sl || t.includes(sl) || sl.includes(t); if ((m || d < 1.2) && d - (m ? 5 : 0) < bd) { bd = d - (m ? 5 : 0); b = s; } } return b; };
  // page de prévisions du site pour une station hors des 43 suivies (station d'OpenStreetMap de même nom), si elle existe
  const FSI = new Map(), ficheSite = L => { if (!FSI.has(L.id)) { const sl = slg(L.n); FSI.set(L.id, LX.liste().find(o => o.k === 's' && o.ty === 'station' && !o.cache && dkm(o.la, o.lo, L.la, L.lo) < 9 && (o.s === sl || o.s.includes(sl) || sl.includes(o.s))) || null); } return FSI.get(L.id); };
  const lieuV = () => { const v = E.ville ? E.ville() : null; if (!v) return null; const a = REGL.get(v.id); if (a && a.v && a.z != null) return a; const z = LX ? LX.alt(v.id) : null;
    return noteL({ id: v.id, type: /^p/.test(v.id) ? 'sommet' : 'commune', n: v.nom, la: v.la, lo: v.lo, z, haut: z, bas: z, v: true }); };
  const lieu = id => REGL.get(id) || (s => s ? lieuS(s) : null)(K().S.find(s => s.id === id)) || (o => o ? lieuP(o) : null)(LX && LX.liste().find(x => x.id === id)) || null;
  const estSt = L => L.type === 'station' && !!L.s, altL = (L, niv) => estSt(L) ? (niv === 'bas' ? L.bas : L.haut) : L.z;
  const TYPN = { station: 'Station', commune: 'Commune', village: 'Village', col: 'Col', sommet: 'Sommet', lac: 'Lac', cascade: 'Cascade', refuge: 'Refuge', vue: 'Point de vue' };
  // but de rando : un col ou un sommet connu du site garde son lieu (et sa page) ; un lac, une cascade, un refuge ou un belvédère a le sien. L.but : on y va à pied
  const TBU = { l: 'lac', c: 'cascade', r: 'refuge', b: 'vue', s: 'sommet', k: 'col' }, BIX = { l: null, m: null };
  // but : { m: distance à pied (m), up: montée (m), z: altitude du départ, la, lo: le départ, sur une route }, le long des sentiers, à l'aller
  const lieuB = ([n, g, z, la, lo, da, dl, m, up, zd]) => { let L; if (g === 's' || g === 'k') { const A = LX.liste(); if (BIX.l !== A || BIX.n !== A.length) { BIX.l = A; BIX.n = A.length; BIX.m = new Map(); for (const o of A) if (o.k === 's' && o.ty !== 'station') BIX.m.set(`${o.la}|${o.lo}`, o); } const o = BIX.m.get(`${la}|${lo}`); if (o) L = lieuP(o); }
    const id = `but-${Math.round(la * 1e4)}-${Math.round(lo * 1e4)}`; L = L || REGL.get(id) || noteL({ id, type: TBU[g], n: MAJ1(n), la, lo, z, haut: z, bas: z, sansF: true }); L.but = { id: L.id + '-dep', la: da, lo: dl, m, up, dn: Math.max(0, zd + up - z), z: zd }; return L; };
  const typN = L => L.type === 'refuge' && !/refuge|chalet|g[iî]te|auberge/i.test(L.n) ? 'Cabane' : TYPN[L.type];
  const massN = L => { const m = K().massif(L.la, L.lo); return m ? m.n : estSt(L) ? MASSIF[L.s.m] || '' : ''; };

  // ---------- stations en plus des 43 (28/12) : même calcul (AROME puis IFS) en bas et en haut des pistes, un petit fichier par carreau d'un demi-degré (d/ski/), lu quand
  // une station du carreau est montrée (liste, idées de sortie, fiche, comparateur). undefined : en route ; null : pas de prévision propre (carte et point du site à la place) ----------
  const SKI = new Map(), caseS = L => `${Math.floor(L.la * 2)}_${Math.floor(L.lo * 2)}`;
  const skiP = (L, lit) => { if (L.f || !estSt(L) || !ok(L.haut) || !ok(L.bas)) return null; const mg = DS.mg; if (mg === undefined) return undefined; if (!mg) return null; const k = caseS(L); let e = SKI.get(k);
    if (e && e.run !== mg.run && Date.now() - e.t > 12e4) { SKI.delete(k); e = null; }   // prévisions d'un autre passage : relues au plus toutes les 2 min
    if (!e) { if (!lit) return undefined; e = { run: null, t: Date.now(), S: undefined }; SKI.set(k, e);
      fetch(`${window.DATA_BASE || ''}d/ski/${k}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(o => { e.run = o && o.run || null; e.S = o && o.s || null; e.t = Date.now(); KD = null; dis(); }); }
    if (e.S === undefined) return undefined; if (!e.S || e.run !== mg.run) return null; const x = e.S[L.id]; if (!x) return null;
    if (!x._ok) { const d = v => v && [v[0], v[0], v[1]]; x._ok = true; x.id = 'ski-' + L.id; x.la = L.la; x.lo = L.lo; for (const c of ['z', 't', 'g', 'r', 'nei', 'cn', 'hn']) x[c] = d(x[c]); }
    return x; };
  // prévision propre à la station : une des 43 (page à elle), sinon le carreau s'il est déjà là
  const prevS = L => L.f || skiP(L) || null;

  // ---------- neige à venir (cm) : cumul depuis maintenant jusqu'au soir du jour, et chute du jour (différence de deux cumuls, donc le total des jours est exact) ----------
  const cumF = (f, a, k) => { const c = K(), ie = c.ieJ[k], mg = DS.mg; if (!f || !f.nei || !ok(ie) || !mg || ie > mg.heures) return null; let x = 0; for (let i = Math.max(0, mg.i0 || 0); i < ie; i++) x += f.nei[a][i] || 0; return x; };
  const decN = v => (v / 16) ** 2, decS = v => v / 16, decE = v => (v / 12) ** 2;
  const cum = (L, niv, iso) => { const c = K(), k = c.iAV(iso); if (k < 0) return null; const cle = `${L.id}|${estSt(L) ? niv : ''}|${k}`; if (c.cum.has(cle)) return c.cum.get(cle);
    const z = altL(L, niv), so = q => { const st = L.f && niv !== 'bas' && c.AV.stations && c.AV.stations[L.f.id]; return st && ok(st[q]) ? st[q] : sonde((c.AV.jours[q] || {}).val, decN, L.la, L.lo, z); };
    let r; const fx = prevS(L); if (fx) { const a = niv === 'bas' ? 2 : 0; r = cumF(fx, a, k); if (r == null && c.kMax) { const b = cumF(fx, a, c.kMax - 1), m = so(k), m0 = so(c.kMax - 1); r = m === undefined || m0 === undefined ? undefined : b == null || m == null || m0 == null ? null : b + Math.max(0, m - m0); } else if (r == null) r = so(k); }
    else r = so(k);
    if (r === undefined) return r; if (r != null) r = Math.round(r); c.cum.set(cle, r); return r; };
  const chute = (L, niv, iso) => { const k = K().iAV(iso), a = cum(L, niv, iso); if (a == null || k <= 0) return a; const b = cum(L, niv, K().AV.jours[k - 1].jour); return b == null ? b : Math.max(0, a - b); };
  // ---------- heures de soleil du jour, à l'altitude demandée (même calcul que la couche Soleil), jamais plus que la durée du jour possible ----------
  const soleil = (L, niv, iso) => { const c = K(), k = c.iSO(iso); if (k < 0) return null; const cle = `${L.id}|${estSt(L) ? niv : ''}|${k}`; if (c.sol.has(cle)) return c.sol.get(cle);
    const J = c.SO.jours[k], a = L.f && c.SO.stations && c.SO.stations[L.f.id], v = a && a[k]; let r = v && ok(v[niv === 'bas' ? 1 : 0]) ? v[niv === 'bas' ? 1 : 0] : sonde(J.val, decS, L.la, L.lo, altL(L, niv));
    if (r === undefined) return r; if (r != null) r = Math.min(r, J.poss || 8.5); c.sol.set(cle, r); return r; };
  const hSo = (h, iso) => { const k = K().iSO(iso), p = k >= 0 && K().SO.jours[k].poss || 8.5, n = Math.round(Math.min(h, p)); return n > p ? Math.floor(p) : n; };
  // ---------- neige au sol : publiée par la station (haut, bas) ; ailleurs, mesure Météo-France toute proche à la même altitude, sinon estimation de la carte ----------
  // relevé automatique Météo-France dans le domaine ou au col (moins de 3 km, à une altitude du domaine), une fois contrôlé (MOK : capteurs douteux écartés)
  const releve = L => { const z0 = estSt(L) ? (ok(L.bas) ? L.bas - 150 : ok(L.haut) ? L.haut - 500 : null) : ok(L.z) ? L.z - 100 : null, z1 = estSt(L) ? L.haut + 100 : L.z + 100; if (z0 == null) return null; let b = null, bd = 3;
    for (const m of K().MOK) { if (m.src !== 'mf' || !ok(m.z) || m.z < z0 || m.z > z1) continue; const d = dkm(L.la, L.lo, m.la, m.lo); if (d < bd) { bd = d; b = m; } } return b ? { v: b.hs, q: 'mesure', z: b.z, t: Date.parse(b.t), nom: b.n } : null; };
  const auSol = (L, niv) => { if (estSt(L)) { const s = L.s; if (etat(s) === 'nc') return niv === 'publie' ? { v: null } : releve(L) || estime(L, altL(L, niv)); if (niv === 'bas') return { v: ok(s.nb) ? s.nb : null, q: 'station' }; const p = nhPoste(s); return p ? { v: p.cm, q: 'poste', z: p.z } : { v: ok(s.nh) ? s.nh : null, q: 'station' }; }
    const z = L.z; if (ok(z)) { let b = null, bd = 3; for (const m of (DS.bra && DS.bra.mesures) || []) { const d = dkm(L.la, L.lo, m[1], m[2]); if (d < bd && Math.abs(m[3] - z) <= 100 && ok(m[4]) && Date.now() - Date.parse(m[5]) < 12 * 36e5) { bd = d; b = m; } }
      if (b) return { v: b[4], q: 'mesure', z: b[3], t: Date.parse(b[5]), nom: b[0] }; }
    return estime(L, z); };
  const estime = (L, z) => { const c = CFR(), e = c && c.valeurs ? sonde(c.valeurs.ep, decE, L.la, L.lo, z) : null; return e === undefined ? { att: true, v: null } : { v: e == null ? null : e < 1 ? 0 : e < 10 ? Math.round(e) : Math.round(e / 5) * 5, q: 'estime', z }; };

  // ---------- heure par heure ----------
  // 1. station suivie : prévision Embellie à l'altitude du bas ou du haut (montagne.json) ; 2. sinon, le point de prévision du site le plus proche en distance ET en
  // altitude (village, col, sommet ou station : 8 km et 200 m d'écart au plus), nommé à l'écran. Rien trouvé : « heures non disponibles », jamais un point au hasard.
  const PT = new Map();
  const cherchePoint = (L, niv) => { if (!LX) return Promise.resolve(null); if (L.o) return Promise.resolve(L.o); if (L.v) return Promise.resolve({ id: L.id, n: L.n, z: L.z, ville: true });
    const z = altL(L, niv); if (!ok(z)) return Promise.resolve(null);
    return index().then(() => { let b = null, bs = 1e9; for (const o of LX.liste()) { if (o.cache || !ok(o.z) || Math.abs(o.z - z) > 200) continue; const d = dkm(L.la, L.lo, o.la, o.lo); if (d > 8) continue; const sc = d + Math.abs(o.z - z) / 40; if (sc < bs) { bs = sc; b = o; } } return b; }); };
  const point = (L, niv) => { const cle = L.id + '|' + (estSt(L) ? niv : ''); let e = PT.get(cle); if (!e) { e = { v: undefined, o: null }; PT.set(cle, e);
      cherchePoint(L, niv).then(o => { if (!o) return null; e.o = o; return LX.commune(o); }).then(v => { e.v = v || null; dis(); }).catch(() => { e.v = null; e.ko = true; dis(); }); } return e; };
  let IXH = null; const ixH = k => { const mg = DS.mg; if (!mg) return []; if (!IXH || IXH.mg !== mg) { IXH = { mg, m: new Map() }; const r = Date.parse(mg.run); for (let i = 0; i < mg.heures; i++) { const p = paris(r + (i + 1) * 36e5); if (!IXH.m.has(p.k)) IXH.m.set(p.k, []); IXH.m.get(p.k).push([i, p.h]); } } return IXH.m.get(k) || []; };
  const heures = (L, niv, iso) => { const k = kIso(iso), H = Array(24).fill(null);
    const fx = L.f || skiP(L, true); if (fx === undefined) return undefined;
    if (fx && DS.mg) { const f = fx, a = niv === 'bas' ? 2 : 0, I = ixH(k); if (I.filter(x => x[1] >= 8 && x[1] <= 18).length >= 9) { for (const [i, h] of I) H[h] = { t: f.t[a][i], g: f.g[a][i], r: f.r[a][i], nei: f.nei[a][i], so: h >= 7 && h < 18 ? 1 - M.nuA(f, a, i) : 0, ic: M.icoM(f, a, i) };
      return { H, src: 'station', z: f.z[a] }; } }
    const e = point(L, niv); if (e.v === undefined) return undefined; return e.v ? heuresPoint(e, iso) : null; };
  const heuresPoint = (e, iso) => { const k = kIso(iso), H = Array(24).fill(null); let S; try { S = LX.serie(e.v); } catch (x) { return null; }
    const d = [S.auj, ...S.week, ...(S.jx || [])].find(x => x && x.p.k === k); if (!d) return null; const v = d.v;
    v.hr.forEach((h, j) => { const n = Math.max(1, v.dt && v.dt[j] || 1), so = v.so && v.so[j] >= 0 ? cl(v.so[j] / (100 * n), 0, 1) : null; for (let q = h; q < Math.min(24, h + n); q++) H[q] = { t: v.tp ? v.tp[j] : v.t[j], g: v.g[j], r: (v.r[j] || 0) / n, nei: null, so, ic: v.i[j] }; });
    return { H, src: 'point', o: e.o, z: e.o.z, pas: v.dt && Math.max(...v.dt.filter(ok)) > 1 }; };
  // journée d'un lieu (9 h - 17 h) : heures ensoleillées, créneau, température à midi, rafales. Le seuil d'une heure « ensoleillée » (de 35 à 65 % de l'heure)
  // est celui qui colle le mieux à la durée du jour de la carte, pour que les deux disent la même chose
  // part de chaque heure au soleil : toujours celle du rayonnement (point de prévision du site au même endroit et à la même altitude), jamais la nébulosité seule,
  // qui compte aussi les voiles d'altitude que le soleil traverse ; à défaut de point, la nébulosité à l'altitude de la station
  const avecSoleil = (L, niv, iso, h) => { if (!h || h.src !== 'station') return h; const e = point(L, niv); if (e.v === undefined) return undefined; const q = e.v ? heuresPoint(e, iso) : null; if (!q || q.H.slice(9, 17).some(x => !x || x.so == null)) return h; return { ...h, solPoint: true, H: h.H.map((x, i) => x && q.H[i] ? { ...x, so: q.H[i].so } : x) }; };
  // pictogramme d'une heure de jour accordé à sa part de soleil : nuages d'altitude mais plein soleil = soleil voilé
  const icSol = (x, i) => !x || x.so == null || i < 9 || i > 16 ? x : x.so >= .5 && /^(nuages|tresnuageux|eclaircies)$/.test(x.ic) ? { ...x, ic: x.so >= .8 ? 'voile' : 'eclaircies' } : x.so < .15 && /^(soleil|voile|passages)$/.test(x.ic) ? { ...x, ic: 'nuages' } : x;
  // heure de pluie ou de neige (0,2 mm ou plus) : jamais comptée comme ensoleillée, même si une éclaircie est possible (sinon « soleil de 13 h à 16 h » sous des flocons)
  const sousPluie = x => x && x.r >= .2 && x.so > .3 ? { ...x, so: .3 } : x;
  // la prévision heure par heure part-elle d'un calcul plus récent que la carte ? (quatre cartes par jour, huit prévisions) : la plus récente l'emporte
  const plusNeuve = () => { const t = K().SO && Date.parse(String(K().SO.t0).replace(/T(\d\d)Z$/, 'T$1:00Z')), r = K().runMG; return ok(r) && ok(t) && r >= t; };
  const journee = (L, niv, iso) => { const c = K(), cle = `j|${L.id}|${estSt(L) ? niv : ''}|${iso}`; if (c.sol.has(cle)) return c.sol.get(cle); const dur0 = soleil(L, niv, iso), h1 = avecSoleil(L, niv, iso, heures(L, niv, iso)), h = h1 ? { ...h1, H: h1.H.map(sousPluie).map(icSol) } : h1;
    const vals = h ? Array.from({ length: 9 }, (_, i) => h.H[9 + i]) : null, conn = vals && vals.slice(0, 8).some(x => x && x.so != null); let dur = dur0, S = null, cr = null, div = false;
    if (conn) { if (dur == null && dur0 !== undefined) dur = vals.reduce((a, x) => a + (x && x.so || 0), 0);
      // prévision heure par heure (plusieurs calculs par jour) très différente de la carte (quatre calculs par jour) : la plus récente l'emporte, et la fiche le dit
      if (dur != null && (h.src === 'point' || h.solPoint)) { const v = vals.slice(0, 8), t = v.reduce((a, x) => a + (x && x.so || 0), 0); if (v.every(x => x && x.so != null) && Math.abs(t - dur) >= 2.5 && plusNeuve()) { dur = t; div = true; } }
      let b = null; for (const s of [.5, .35, .65]) { const n = vals.slice(0, 8).filter(x => x && x.so != null && x.so >= s).length, e = Math.abs(n - (dur ?? n)); if (!b || e < b.e - .4) b = { s, e }; }
      S = vals.map((x, i) => !x || x.so == null ? null : i < 8 && x.so >= b.s && (dur == null || dur >= .5));
      // encore bien plus d'heures en jaune que d'heures de soleil annoncées : seules les plus ensoleillées restent, pour que l'écran dise une seule chose
      if (dur != null && dur >= .5 && S.filter(Boolean).length > dur + 1.2) { const k = new Set(S.map((x, q) => x ? q : -1).filter(q => q >= 0).sort((x, y) => vals[y].so - vals[x].so || x - y).slice(0, Math.max(1, Math.round(dur)))); S = S.map((x, q) => x == null ? null : k.has(q)); }
      let i = 0; while (i < 8) { if (!S[i]) { i++; continue; } let j = i; while (j < 8 && S[j]) j++; if (!cr || j - i > cr[1] - cr[0]) cr = [9 + i, 9 + j]; i = j; } }
    const g = h ? h.H.slice(9, 18).filter(Boolean).map(x => x.g).filter(ok) : [], mi = h && (h.H[12] || h.H[13]);
    const r = { dur, div, carte: dur0, att: dur0 === undefined || h === undefined, H: h || null, S, cr, t12: mi && ok(mi.t) ? Math.round(mi.t) : null, g: g.length ? Math.round(Math.max(...g)) : null, nei: chute(L, niv, iso) };
    if (!r.att && r.nei !== undefined) c.sol.set(cle, r); return r; };

  // ---------- temps de route : itinéraire réel (service public de calcul d'itinéraire de l'IGN, sans clé, 5 demandes par seconde au plus), gardé dans le navigateur ----------
  // Service muet, lieu hors du réseau : distance à vol d'oiseau, écrite comme telle ; jamais convertie en minutes
  const TRJ = E.mem ? E.mem('mont-trajets', {}) : {}, TRQ = []; let trO = false, trKo = 0, trS = 0;
  const trCle = (a, b) => `${a.la.toFixed(2)},${a.lo.toFixed(2)}>${b.la.toFixed(3)},${b.lo.toFixed(3)}`;
  const trGarde = () => { clearTimeout(trS); trS = setTimeout(() => { const k = Object.keys(TRJ); if (k.length > 900) k.slice(0, k.length - 700).forEach(x => delete TRJ[x]); if (E.keep) E.keep('mont-trajets', TRJ); }, 800); };
  const trTour = () => { if (trO || !TRQ.length) return; trO = true; const { cle, a, b } = TRQ.shift(), ac = new AbortController(), t = setTimeout(() => ac.abort(), 9000), t0 = Date.now();
    fetch(`${SITE_IGN}?resource=bdtopo-osrm&start=${a.lo.toFixed(4)},${a.la.toFixed(4)}&end=${b.lo.toFixed(4)},${b.la.toFixed(4)}&profile=car&optimization=fastest&getSteps=false&getBbox=false&distanceUnit=kilometer&timeUnit=minute&crs=EPSG:4326`, { signal: ac.signal })
      .then(r => { if (r.ok) return r.json(); if (r.status === 404 || r.status === 400) return { ko: 1 }; throw new Error(r.status); })
      .then(o => { trKo = 0; const e = o.end ? String(o.end).split(',').map(Number) : null, ap = e ? dkm(e[1], e[0], b.la, b.lo) : 99; TRJ[cle] = o.ko || !(o.duration > 0) || ap > 6 ? 0 : [Math.round(o.duration), Math.round(o.distance), +ap.toFixed(2), +e[1].toFixed(4), +e[0].toFixed(4)]; trGarde(); })
      .catch(() => { trKo++; TRE.add(cle); }).finally(() => { clearTimeout(t); trO = false; if (trKo >= 3) { TRQ.splice(0).forEach(x => TRE.add(x.cle)); } dis(); setTimeout(trTour, Math.max(0, 230 - (Date.now() - t0))); }); };
  const TRE = new Set();
  const trajet = (L0, brut) => { const L = L0 && L0.but && !brut ? L0.but : L0, a = lieuV(); if (!a || !L) return null; const km = dkm(a.la, a.lo, L.la, L.lo); if (a.id === L.id || km < .4) return { ici: true, km }; const cle = trCle(a, L), c = TRJ[cle];
    if (c) return { min: c[0], kmr: c[1], ap: c[2], la: c[3], lo: c[4], km }; if (c === 0 || TRE.has(cle) || trKo >= 3 || km > 420) return { km }; if (!TRQ.some(x => x.cle === cle) && !(trO && TRQ.enC === cle)) { TRQ.push({ cle, a, b: L }); setTimeout(trTour, 0); } return { km, att: true }; };
  // altitude du bout de la route (carte du relief, au point le plus proche, à 200 m près) : un col peut être tout près d'une route et bien plus haut qu'elle
  const altR = t => { const CF = CFR(), V = CF && (CF.valeurs || (CF.avenir || {}).valeurs || (CF.soleil || {}).valeurs), A = V && V.alt && t && ok(t.la) ? grille(V.alt) : null; if (!A) return null; const [fx, fy] = proj(CF.box)(t.la, t.lo), v = A.a[Math.floor(fy * A.h) * A.w + Math.floor(fx * A.w)]; return v ? v * 20 : null; };
  const m10 = v => Math.round(v / 10) * 10, dPied = m => m < 950 ? `${Math.max(1, Math.round(m / 100)) * 100}${NB}m` : `${fr((m / 1000).toFixed(1).replace('.0', ''))}${NB}km`;
  const txtMont = b => b.up < 30 && b.dn < 30 ? 'presque à plat' : b.up >= 30 ? `${m10(b.up)}${NB}m de montée` : `${m10(b.dn)}${NB}m de descente`;
  // risque d'avalanche du massif ce jour-là : bulletin en cours, puis celui annoncé pour le surlendemain ; plus loin, le plus fort des deux. null : pas de bulletin
  const risqueJ = (L, iso) => { const m = K().massif(L.la, L.lo); if (!m) return null; const v = m.v ? String(m.v).slice(0, 10) : '', a = ok(m.rmax) && m.rmax > 0 ? m.rmax : null, b = ok(m.rj2) && m.rj2 > 0 ? m.rj2 : null; if (a == null && b == null) return null; if (v && iso <= v) return a ?? b; if (m.dj2 && iso === String(m.dj2).slice(0, 10)) return b ?? a; return Math.max(a || 0, b || 0); };
  const dMin = m => { m = m < 20 ? m : Math.round(m / 5) * 5; return m >= 60 ? `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}` : `${m}${NB}min`; };
  const trTxt = (L, long) => { const t = trajet(L); if (!t) return ''; if (t.ici) return 'Ton lieu de départ'; if (t.min) return dMin(t.min) + (long ? ' de route' + (t.ap > .5 ? ' jusqu’au départ' : '') : ''); return `≈${NB}${Math.max(1, Math.round(t.km))}${NB}km${long ? ' à vol d’oiseau' : ''}`; };
  // ====================================================================== petites pièces communes
  const COUCHES = [['neige', 'Neige', 'flocon'], ['ouv', 'Ouverture', 'cabine'], ['avenir', 'Neige à venir', 'chute'], ['soleil', 'Soleil', 'soleil']];
  const TR = { flocon: 'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3', cabine: 'M5 8h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2v-8q0-2 2-2ZM2 6l20-4M12 4v4M3 15h18M9 8v7m6-7v7', chute: 'M4 13a4 4 0 0 1 1-7.9A6 6 0 0 1 16 6a4 4 0 0 1 3 7M12 12v10m-4.4-7.5 8.8 5m0-5-8.8 5', soleil: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5',
    loupe: 'M17 17l5 5M19 10.5A8.5 8.5 0 1 1 2 10.5a8.5 8.5 0 0 1 17 0', bas: 'm6 9 6 6 6-6', dr: 'm9 6 6 6-6 6', x: 'M6 6l12 12M18 6 6 18', info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5.5m0-9.2v.3', mont: 'M1.5 20 10 4l4 7 3-5 5.5 14Z', vent: 'M2 8h9a3 3 0 1 0-3-3M1 12h18a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3', coeur: 'M12 21 3.8 13C-2 6 6 0 12 6.5 18 0 26 6 20.2 13Z',
    auto: 'M3 11l2.4-6q.4-1 2-1h9q1.6 0 2 1L21 11M3 11h18q1 0 1 2v5H2v-5q0-2 1-2ZM4 18v2h2v-2m12 0v2h2v-2M5 14h2m10 0h2', comp: 'M3 7h17m-4-4 4 4-4 4M21 17H4l4 4m-4-4 4-4', loc: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21zM14.4 10a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0', attention: 'M10.5 4Q12 1 13.5 4L22 19Q23 21 20 21H4Q1 21 2 19ZM12 9v5m0 3v.1',
    marche: 'M13 4a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0M5 21l4-7 2-6 4 4h4m-10 2 5 2 1 5m4-12v12M7 7l-2 6', ski: 'M18 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 7l-6 4 6 3-4 4M12 7l3 5 5-1M2 7l18 4M2 16l15 5q3 1 5-1', luge: 'M2 19h16q4 0 4-4M5 19v-5h12v5M4 14h15', oeil: 'M1 12Q12-3 23 12 12 27 1 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', oeilx: 'M1 12Q12-3 23 12 12 27 1 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M4 21 20 3', moins: 'M4 12h16', plus: 'M4 12h16M12 4v16', lire: 'M7 4l12 8-12 8Z', pause: 'M8 5v14m8-14v14', ret: 'M19 12H5M12 5l-7 7 7 7', ok: 'M4 12l5 5L20 6', cal: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18', carte: 'M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3ZM8 3v15m8-12v15', plein: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6', monde: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', livre: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14', sync: 'M21 5v6h-6M21 11a9 9 0 1 0-.8 5', lien: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6' };
  const I = (k, s = 20, c) => html`<svg class=${'mp-i' + (c ? ' ' + c : '')} width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${TR[k]}/></svg>`;
  const Ciel = ({ n, s = 24 }) => n ? html`<img src=${`img/${n}.svg`} width=${s} height=${s} alt=${CIELN[n] || ''} style="display:block"/>` : html`<span class="mp-vd" style=${`width:${s}px;height:${s}px`} aria-label="indisponible">–</span>`;
  const CIELN = { soleil: 'soleil', voile: 'soleil voilé', passages: 'peu nuageux', eclaircies: 'éclaircies', nuages: 'nuageux', tresnuageux: 'très nuageux', brouillard: 'brouillard', brouillardg: 'brouillard givrant', neige: 'neige', neige1: 'neige faible', neige3: 'forte neige', averseneige: 'averses de neige', mele: 'pluie et neige', pluie1: 'pluie faible', pluie2: 'pluie', pluie3: 'forte pluie', averse: 'averses', nuit: 'ciel dégagé', nuitnuages: 'nuit nuageuse', nuitpassages: 'nuit peu nuageuse', nuitvoile: 'nuit voilée', nuittresnuageux: 'nuit très nuageuse', nuitneige: 'neige', nuitpluie: 'pluie' };
  const uneF = L => { const v = new Set(); return L.filter(x => x && !v.has(x.id) && v.add(x.id)); };   // un lieu une seule fois
  const quandC = t => isoDe(t) === auj() ? `à ${hP(t)}` : isoDe(t) === plusJ(auj(), -1) ? `hier à ${hP(t)}` : `le ${dC(isoDe(t))}`;
  const cmV = v => v == null ? '—' : `${v}${NB}cm`, plusV = v => v == null ? '—' : v > 0 ? `+${v}${NB}cm` : `0${NB}cm`;

  // largeur réelle d'un texte de la carte (mesurée, pas estimée) : les noms se collent à leur repère sans jamais le recouvrir
  const LGT = new Map(); let LGC = null; const polOk = () => { try { return document.fonts.check('600 12px Geist') ? 1 : 0; } catch (e) { return 1; } };
  const largT = (t, f) => { const c = `${polOk()}|${f}|${t}`; let w = LGT.get(c); if (w == null) { if (!LGC) LGC = document.createElement('canvas').getContext('2d'); LGC.font = `${f === 11 || f === 12.5 ? 600 : 650} ${f}px Geist,system-ui,sans-serif`; w = LGC.measureText(String(t)).width + 5; if (LGT.size > 3000) LGT.clear(); LGT.set(c, w); } return w; };

  // ---------- favoris : les mêmes que sur les pages de station (« Mes stations ») et sur l'accueil (« Mes villes ») ----------
  const favCle = L => L.f ? L.f.id : L.id, favS = () => E.mem ? E.mem('stations-suivies', []) : [], favV = () => E.favs ? E.favs.l : [];
  const estFav = L => estSt(L) ? favS().includes(favCle(L)) : favV().includes(L.id);
  const FAVA = new Map();   // station hors des 43 suivies : gardée par son identifiant skiradar
  const bascule = async L => { const on = estFav(L);
    if (estSt(L)) { const k = favCle(L), f = favS(), n = on ? f.filter(x => x !== k) : [...f, k]; E.keep('stations-suivies', n); dis(); }
    else if (E.favs && LX) { if (!on && !L.v) { try { const v = await LX.commune(L.o); LX.retiens(v); } catch (e) { LX.message(`${L.n} n’a pas pu être ajouté`, 'La connexion a peut-être coupé. Réessaie.', null, null); return; } } E.favs.set(on ? favV().filter(x => x !== L.id) : [...favV(), L.id]); dis(); }
    if (LX) LX.message(on ? `${L.n} n’est plus dans tes favoris` : `${L.n} est dans tes favoris`, on ? '' : 'Retrouve ce lieu dans « Favoris », page Montagne.', null, !on); };
  const Coeur = ({ L, s = 22, cls = '' }) => { const on = estFav(L); return html`<button type="button" class=${'mp-fav' + (on ? ' on' : '') + ' ' + cls} aria-pressed=${on} aria-label=${`${on ? 'Retirer' : 'Ajouter'} ${L.n} ${on ? 'des' : 'aux'} favoris`} onClick=${e => { e.stopPropagation(); bascule(L); }}>${I('coeur', s)}</button>`; };
  const listeFav = () => { const c = K(), o = []; for (const k of favS()) { const f = c.MGS.find(f => f.id === k), s = f && f.sk ? c.S.find(x => x.id === f.sk.id) : c.S.find(x => x.id === k); if (s) o.push(lieuS(s)); }
    for (const id of favV()) { const L = lieu(id) || (LX && LX.connu(id) ? lieuP(LX.connu(id)) : null); if (L) o.push(L); } return uneF(o); };

  // ---------- frise des sept jours, partagée par la carte, « Où aller », la fiche et le comparateur ----------
  const Jours = ({ jour, choisir, sombre, lec, lire }) => { const c = K(), dispo = j => c.iAV(j) >= 0 || c.iSO(j) >= 0, manq = c.JOURS.filter(j => !dispo(j)), charge = DS.NJ === undefined;
    return html`<div class=${'mp-jr' + (sombre ? ' mp-jrs' : '') + (lire ? ' mp-jrl' : '')} role="group" aria-label="Choisir le jour de la prévision">${lire && html`<button type="button" class="mp-lire" aria-label=${lec ? 'Mettre en pause' : 'Faire défiler les jours'} onClick=${lire}>${I(lec ? 'pause' : 'lire', 18)}</button>`}
      ${c.JOURS.map(j => html`<button type="button" key=${j} aria-pressed=${j === jour} disabled=${!charge && !dispo(j)} aria-label=${jLong(j)} title=${!charge && !dispo(j) ? 'Pas encore de prévision pour ce jour' : undefined} onClick=${() => choisir(j)}>${j === auj() ? 'Auj.' : MAJ1(JSEM[jSem(j)].slice(0, 3)) + '.'}<b>${jD(j)}</b></button>`)}</div>${!charge && manq.length > 0 && html`<p class="mp-jrn">${manq.length === c.JOURS.length ? 'Prévisions indisponibles au dernier calcul.' : `Pas encore de prévision pour ${manq.map(jNom).join(' et ')}.`}</p>`}`; };

  // ---------- valeur d'un lieu selon la couche affichée ----------
  // { v : texte de la pastille, c : couleur, s : complément sous le nom }
  const valC = (L, couche, jour) => { const st = estSt(L), s = L.s, e = st ? etat(s) : null, att = '…';
    if (couche === 'neige') { const a = auSol(L); if (a.att) return { v: att };
      const et = !st ? (a.q === 'mesure' ? `mesurée à ${mT(a.z)}` : a.q === 'estime' ? `estimée à ${mT(L.z)}` : mT(L.z)) : a.q === 'poste' || a.q === 'mesure' ? `mesurée à ${mT(a.z)}` : a.q === 'estime' ? 'Ouverture à confirmer' : ouv(s) && s.po != null && s.pt ? `${s.po}/${s.pt} pistes ouvertes` : e === 'ouvert' ? 'Ouverte' : e === 'ferme' ? 'Fermée' : 'Ouverture à confirmer';
      return { v: a.v == null ? '—' : (a.q === 'estime' && a.v ? '≈' + NB : '') + cmV(a.v), c: a.q === 'estime' && st ? 'gris' : 'rose', s: et }; }
    if (couche === 'ouv') { if (!st) return { v: mT(L.z), c: 'gris', s: TYPN[L.type] }; const p = pct(s);
      return e === 'ferme' ? { v: `0/${s.pt || s.pT && s.pT.reduce((a, b) => a + (b || 0), 0) || '—'}`, c: 'gris', s: `Fermée · ${quandC(Date.parse(s.rl))}` } : ouv(s) && s.po != null && s.pt ? { v: `${s.po}/${s.pt}`, c: 'vert', s: `${Math.round(p * 100)}${NB}% · ${quandC(Date.parse(s.rl))}` } : ouv(s) ? { v: 'ouverte', c: 'vert', s: quandC(Date.parse(s.rl)) } : { v: '—', s: 'Ouverture à confirmer' }; }
    if (couche === 'avenir') { const v = cum(L, 'haut', jour); return { v: v === undefined ? att : plusV(v), c: v ? 'violet' : 'gris', s: `à ${mT(altL(L, 'haut'))}` }; }
    const h = soleil(L, 'haut', jour); return { v: h === undefined ? att : h == null ? '—' : `${hSo(h, jour)}${NB}h`, c: h >= 1 ? 'or' : 'gris', s: `à ${mT(altL(L, 'haut'))}` }; };
  // ligne d'une liste : cœur, nom et valeur, trajet et complément ; toucher la ligne ouvre la fiche, toucher le cœur non
  const Ligne = ({ L, couche, jour, sel, ouvre, plus }) => { const x = valC(L, couche, jour), t = trajet(L), n = estSt(L) ? K().autres(L.s) : 0, inc = x.v === '—';
    return html`<li class=${'mp-li' + (sel === L.id ? ' mp-sel' : '')}><${Coeur} L=${L} s=${21}/><button type="button" class="mp-lib" onClick=${() => ouvre(L.id)}><span class="mp-col"><strong>${L.n}${n > 0 ? html` <em>et ${n} autre${n > 1 ? 's' : ''}</em>` : ''}</strong><small>${t && !t.ici ? html`${t.min ? I('auto', 14) : ''}<span>${trTxt(L)}</span><i>·</i>` : t && t.ici ? html`<span>Ici</span><i>·</i>` : ''}<span>${plus ? plus + ' · ' : ''}${x.s}</span></small></span><span class=${'mp-pv' + (inc ? ' mp-pn' : x.c ? ' mp-p-' + x.c : '')}>${x.v}</span>${I('dr', 16, 'mp-ch')}</button></li>`; };
  const Titre = ({ t, d, disp }) => html`<div class="mp-ti"><h2 class=${disp ? 'mp-dis' + (String(t).length > 20 ? ' mp-dl2' : '') : ''}>${t}</h2>${d}</div>`;
  const skL = L => { L = L.filter(s => s && s.u); return L.length ? html`<small class="mp-sk">Ouvertures et neige sur les pistes : <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a> (${L.map((s, i) => html`${i ? ', ' : ''}<a href=${s.u} target="_blank" rel="noopener">${s.n}</a>`)})</small>` : null; };
  // ====================================================================== la carte (moteur existant : relief net, couches, gestes), sans titre ni fiche
  // Elle occupe la boîte .mp-map (hauteur donnée par la feuille de style), les quatre couches flottent dessus, la légende et la frise des jours sont dessous.
  function Carte({ couche, setCouche, jour, setJour, sel, surLieu, plein, setPlein, api, ordi, ouvre }) {
    const D = DS, { SK, NJ, MO, CT, mg, bra } = D, c0 = K(), { CF, AV, SO, S, MGS, fMap, BR, massif, MOK, gk } = c0;
    const boxR = useRef(null), laR = useRef(null), PX = useRef([]), planC = useRef(new Map()), gApi = useRef(null), [dim, setDim] = useState(null), [obs, setObs] = useState([]), [, setPolice] = useState(0);
    const mob = !ordi, [rep, setRep] = useState(MEMO.rep !== false);
    const [zOk, setZOk] = useState(false), [finG, setFinG] = useState(null), [serG, setSerG] = useState(null), serC = useRef(new Map());
    const [jn, setJn0] = useState(1), [lec, setLec] = useState(false), [nfZ, setNfZ] = useState(0), nfC = useRef(new Map()), nfP = useRef(1), [sv, setSv] = useState(null);
    // neige à venir : moment du curseur en heures depuis le début du calcul (nT, valeur « posée ») et sa valeur vivante (ntR, à chaque image) ; soleil : moment { a, b, f }
    const [nT, setNT] = useState(0), ntR = useRef(0), nfM = useRef({ k: -1, t: 0, maj: 0, raf: 0, att: null }), nxImg = useRef(null), nxRng = useRef(null), nxTxt = useRef(null), jEnv = useRef(jour);
    const soV = useRef({ a: 1, b: 1, f: 0 }), soIm = useRef([]), soA = useRef(0), soJ = useRef(1), grI = useRef(new Map()), finAbo = useRef(new Set()), litR = useRef(null), relVu = useRef(false), relGR = useRef(null), [, setGrZ] = useState(0);
    const finDessin = () => finAbo.current.forEach(f => f()), litF = useRef(c => litR.current ? litR.current(c) : null).current, aboF = useRef(f => { finAbo.current.add(f); return () => finAbo.current.delete(f); }).current;
    // taille réelle de la boîte (rotation, plein écran, fenêtre) et place réelle des boutons posés sur la carte
    useEffect(() => { const e = boxR.current; if (!e) return; const f = () => { const w = e.clientWidth, h = e.clientHeight; setDim(d => d && d[0] === w && d[1] === h ? d : [w, h]); }; f(); const o = new ResizeObserver(f); o.observe(e); document.fonts && document.fonts.ready.then(() => setPolice(1)); return () => o.disconnect(); }, []);
    useEffect(() => { const e = boxR.current; if (!e) return; const m = e.getBoundingClientRect(), R = [...e.querySelectorAll('.mp-co button,.mp-ot button')].map(b => { const r = b.getBoundingClientRect(); return [r.left - m.left - 3, r.top - m.top - 3, r.right - m.left + 3, r.bottom - m.top + 3].map(Math.round); });
      if (JSON.stringify(R) !== JSON.stringify(obs)) setObs(R); });
    const vq = vqN(), url = urlN, fcast0 = couche === 'avenir' || couche === 'soleil';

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
    // le jour choisi est partagé avec toute la page : la carte s'y place (fondu du soleil, curseur de la neige), et le dit quand on le change ici
    const iCo = iso => (nfOn ? c0.iAV : c0.iSO)(iso), setJn = j => { setJn0(j); if (lecR.current && SO && SO.jours[j - 1]) dit(SO.jours[j - 1].jour); }, lecR = useRef(false); lecR.current = lec;
    const dit = iso => { if (iso !== jEnv.current) { jEnv.current = iso; setJour(iso); } };
    useEffect(() => { setLec(false); if (!SER) return; if (!relVu.current) SER.jours.forEach(j => nfCharge(j.img)); if (SER.fond) nfCharge(SER.fond);
      const k = Math.max(0, iCo(jour)); if (nfOn) { const h = ET[k + 1].h; ntR.current = h; setNT(h); nfM.current.k = -1; } else { cancelAnimationFrame(soA.current); soV.current = { a: k + 1, b: k + 1, f: 0 }; soJ.current = k + 1; setJn0(k + 1); } jEnv.current = jour;
      const t = setTimeout(() => { if (SER.fond_zoom && !relVu.current) nfCharge(SER.fond_zoom); }, 1500); return () => clearTimeout(t); }, [couche, !!SER]);
    useEffect(() => { if (!SER || jour === jEnv.current) return; const k = iCo(jour); if (k < 0) return; jEnv.current = jour; setLec(false); if (nfOn) vise(ET[k + 1].h, true); else soVers(k + 1); }, [jour]);
    useEffect(() => { const f = () => { if (document.hidden) setLec(false); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
    const momH = h => { if (!AV) return ''; if (h < .5) return 'maintenant'; const t = t0AV + h * 36e5, k = EJ.findIndex(e => Math.abs(e - t) < 30 * 6e4); if (k >= 0) return jSoir(AV.jours[k].jour);
      const q = paris(t), a = paris(Date.now()); return `${q.k === a.k ? 'aujourd’hui' : q.k === paris(Date.now() + 864e5).k ? 'demain' : q.j + ' ' + q.d}, ${q.h}${NB}h`; };
    // un moment du curseur, à chaque image de l'écran (lecture, curseur tiré) : image du pas suivant (fondu), curseur, heure et couche nette mis à jour directement,
    // sans nouveau rendu de la page ; rendu seulement quand on passe au pas suivant (autres images, pastilles des stations, jour en gras) et à la fin
    const vise = (h, fin) => { const M_ = nfM.current; h = Math.min(HT, Math.max(0, h)); ntR.current = h; const [i, f] = seg(h), im = nxImg.current;
      if (lecR.current && !fin) { const q = jourH(h); if (AV.jours[q - 1]) dit(AV.jours[Math.min(q, AV.jours.length) - 1].jour); }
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
        if (h >= HT) { vise(HT, true); setLec(false); return; } vise(h); raf = requestAnimationFrame(pas); };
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
        setLec(false); };
      raf = requestAnimationFrame(pas); return () => { cancelAnimationFrame(raf); clearTimeout(fin); }; }, [soOn, lec]);
    useEffect(() => { nfP.current = jC; });
    useEffect(() => { setSv(null); }, [couche]);
    const valG = f => grille(f) || null;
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
    if (!dim || dim[0] < 40 || dim[1] < 40) return boite(null);
    const now = Date.now(), B = c0.B, P = proj(B), RAT = ratioB(B), Wv = dim[0], Hm = dim[1];
    const vi = lieuV(), proche = vi ? S.map(s => ({ s, d: dkm(vi.la, vi.lo, s.la, s.lo) })).sort((a, b) => a.d - b.d) : [], dansB = vi && vi.la > B[1] && vi.la < B[3] && vi.lo > B[0] && vi.lo < B[2], viOk = !!(dansB && proche.length && proche[0].d < 150);
    // ---------- géométrie : toute la boîte ; à l'échelle 1, la carte entière tient en hauteur ----------
    const FN = mob ? 12 : 13, FP = mob ? 11.5 : 12, zv = [0, 0, Wv, Hm], Sh = Math.max(Hm, Wv * RAT * (plein || !mob ? .62 : 1)), Sw = Sh / RAT, ctr = (la, lo) => P(la, lo), HB = (obs.length ? Math.max(...obs.filter(q => q[1] < 30).map(q => q[3]), 0) : 56) || 56;
    const [fxA] = ctr(45.3, 6.4), l0 = Sw > Wv ? cl(Wv / 2 - fxA * Sw, Wv - Sw, 0) : (Wv - Sw) / 2, t0 = Sh > Hm ? cl(Hm / 2 - .52 * Sh, Hm - Sh, 0) : 0;
    const sMax = (SER ? !!serF : !!finG) ? 32 : 9,
      borne = n => { const s = cl(n.s, 1, sMax), w = Sw * s, h = Sh * s, ax = zv[2] - (l0 * s + w), bx = -l0 * s, ay = zv[3] - (t0 * s + h), by = -t0 * s;
      return { s, x: cl(n.x, Math.min(ax, bx, 0), Math.max(ax, bx, 0)), y: cl(n.y, Math.min(ay, by, 0), Math.max(ay, by, 0)) }; };
    const largE = q => Math.ceil(largT(q, 13) + 10);
    const vSur = (la, lo, s) => { const [fx, fy] = ctr(la, lo), px = l0 + fx * Sw, py = t0 + fy * Sh; return { s, x: Wv / 2 - px * s, y: (Hm + HB) / 2 - py * s }; };
    // départ : ta commune et les stations proches tiennent dans la zone libre (sous les boutons, à gauche du zoom), avec de la place à droite pour les noms
    const vFit = viOk ? (() => { const L = proche.filter((o, i) => i < 3 || o.d < (mob ? 38 : 55)).slice(0, mob ? 7 : 14), pts = [...L.map(o => ctr(o.s.la, o.s.lo)), ctr(vi.la, vi.lo)].map(([fx, fy]) => [l0 + fx * Sw, t0 + fy * Sh]);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1])), gL = mob ? 34 : 90, gR = Wv - (mob ? 118 : 190), hT = HB + 26, hB = Hm - 34;
      if (hB - hT < 90 || gR - gL < 110) return null; const sc = cl(Math.min((gR - gL) / Math.max(x1 - x0, 1), (hB - hT) / Math.max(y1 - y0, 1)), 1, 7.5);
      let x = (gL + gR) / 2 - (x0 + x1) / 2 * sc; const y = (hT + hB) / 2 - (y0 + y1) / 2 * sc, [mx, my] = pts[pts.length - 1], X = mx * sc + x, Yv = my * sc + y;
      // de la place pour le nom de ta commune, à droite de son point (sur un petit écran, la vue se décale un peu)
      const man = X + largE(vi.n.replace(/\bSainte\b/g, 'Ste').replace(/\bSaint\b/g, 'St')) + 24 + (Yv > Hm - 170 ? 56 : 6) - Wv; if (man > 0) x -= Math.min(man, Math.max(0, X - (Yv < HB + 100 ? 66 : 26)));
      return { s: sc, x, y }; })() : null;
    // sans massif proche : les Alpes, un peu agrandies ; vue gardée d'une visite à l'autre et d'une taille à l'autre (centre et largeur réelle du terrain)
    const vDep = vFit || (vi && dansB && massif(vi.la, vi.lo) ? vSur(vi.la, vi.lo, 4) : vSur(45.35, 6.3, 1)), vMem = MEMO.vue && MEMO.vue.c === (vi && vi.id) ? { s: MEMO.vue.e / Sw, x: 0, y: 0, m: MEMO.vue } : null;
    const v1 = vMem ? (q => { const s = cl(q.e / Sw, 1, 32); return { s, x: Wv / 2 - (l0 + q.fx * Sw) * s, y: Hm / 2 - (t0 + q.fy * Sh) * s }; })(MEMO.vue) : vDep;
    const surVue = V => { MEMO.vue = { c: vi && vi.id, e: Sw * V.s, fx: ((Wv / 2 - V.x) / V.s - l0) / Sw, fy: ((Hm / 2 - V.y) / V.s - t0) / Sh }; };
    api.current = { recentre: () => { MEMO.vue = null; gApi.current && gApi.current.pose(vDep); }, ensemble: () => gApi.current && gApi.current.pose({ s: 1, x: 0, y: 0 }),
      // amène un lieu dans la vue seulement s'il n'y est pas (le cadrage de la personne est gardé sinon)
      montre: L => { const g = gApi.current; if (!g || !L) return; const V = g.v(), [fx, fy] = ctr(L.la, L.lo), x = (l0 + fx * Sw) * V.s + V.x, y = (t0 + fy * Sh) * V.s + V.y; if (x > 60 && x < Wv - 140 && y > HB + 8 && y < Hm - 20) return; g.pose(vSur(L.la, L.lo, Math.max(V.s, vFit ? Math.min(vFit.s, 5) : 3))); } };
    const cumX = o => { const h = nT; if (h <= .01) return 0; const f = prevS(o.L); if (f && f.nei && mg) { const ie = Math.round((t0AV + h * 36e5 - c0.runMG) / 36e5); if (ok(ie) && ie <= mg.heures) { let x = 0; for (let i = Math.max(0, mg.i0 || 0); i < ie; i++) x += f.nei[0][i] || 0; return Math.round(x); } }
      const k = jourH(h) - (EJ.some(e => Math.abs(e - (t0AV + h * 36e5)) < 6e4) ? 0 : 1); return k >= 1 ? cum(o.L, 'haut', AV.jours[k - 1].jour) : 0; };
    // villages d'un même bulletin à moins de 4 km l'un de l'autre : un seul repère, au nom de la station qui publie ses km (sinon le nom le plus court)
    const PTS = (() => { const R = [], pref = (a, b) => (ok(b.km) - ok(a.km)) || a.n.length - b.n.length;
      [...S].sort(pref).forEach(s => { const k = gk(s), g = k !== s.id && R.find(o => gk(o.s) === k && dkm(o.la, o.lo, s.la, s.lo) < 4); if (g) { g.m.push(s); return; } R.push({ id: s.id, n: s.n, la: s.la, lo: s.lo, s, L: lieuS(s), m: [s] }); });
      const L = sel && lieu(sel); if (L && !estSt(L) && !(vi && L.id === vi.id)) R.push({ id: L.id, n: L.n, la: L.la, lo: L.lo, s: {}, L, m: [], seul: true }); return R; })();
    const pres1 = o => { if (!viOk) return 0; const d = dkm(vi.la, vi.lo, o.la, o.lo); return d < 45 ? 600 + (45 - d) * 20 : 0; };
    const estSel = o => o.id === sel || !!(o.m && o.m.some(x => x.id === sel));
    const prio = o => pres1(o) + (estSel(o) ? 1e6 : o.seul ? 1e6 : couche === 'neige' ? (ok(nhH(o.s)) ? 1000 + o.s.nh : (o.s.km || 0) / 10) : couche === 'ouv' ? (ouv(o.s) ? 1000 : etat(o.s) === 'ferme' ? 300 : 0) + (o.s.km || o.s.pt || 0) : (o.L.f ? 700 : 100) + (o.s.km || o.s.pt || 0));
    // nom raccourci, seulement s'il est long : « Les Deux Alpes » reste entier, « Puy-Saint-Vincent » → « Puy-St-Vincent », « Saint-Colomban-des-Villards » → « St-Colomban »
    const GEN = /^(saint|sainte|st|ste|col|val|mont|alpe|pra|pla|super|le|la|les|l’|l'|du|de|des|grand|petit|font|port|pic|haut|bas|notre)$/i;
    const nomCourt = n => { n = n.replace(/\s*\(.*$/, ''); if (n.length <= 15) return n; let t = n.replace(/\bSainte\b/g, 'Ste').replace(/\bSaint\b/g, 'St').replace(/\s+\d{3,4}$/, ''); if (t.length <= 16) return t;
      t = t.replace(/^(Les|Le|La)\s+/, ''); if (t.length <= 16) return t; const m = t.split(/[\s-]+/).filter(Boolean); let r = m[0];
      for (const x of m.slice(1)) { const sep = t.includes(r + '-' + x) ? '-' : ' '; if ((r + sep + x).length > 16) break; r += sep + x; } return r.replace(/[\s-](des|de|du|la|le|les|et|en|sur|sous|aux|au)$/i, '').replace(/\s+\d{3,4}$/, ''); };
    const val = o => { const s = o.s;
      if (couche === 'neige') { const v = o.seul ? auSol(o.L).v : nhH(s); return ok(v) ? { t: `${v}`, c: v >= 1 ? coulEp(v) : '#DCE4F0', fg: v >= 1 ? fgEp(v) : '#13224A' } : null; }
      if (couche === 'ouv') { if (o.seul) return null; const e = etat(s), p = pct(s); return e === 'nc' || e === 'inconnu' ? null : { t: e === 'ferme' ? 'fermée' : p != null ? `${Math.round(p * 100)}${NB}%` : 'ouverte', c: coulEt(s) || '#fff' }; }
      if (couche === 'avenir') return AV ? { t: '+188', c: coulNF(9), nf: true } : null;   // gabarit : même place tous les jours
      if (couche === 'soleil') return SO ? { t: `8${NB}h`, c: '#fff', so: true } : null;
      return null; };
    const valJ = z => { if (z.v.so) { const J = SO.jours[jC - 1]; if (!J) return null; const v = soleil(z.o.L, 'haut', J.jour); if (v == null) return null; const x = cl(v / (J.poss || 8.5), 0, 1); return { t: `${hSo(v, J.jour)}${NB}h`, c: coulSO(x), fg: x >= .4 ? '#13224A' : '#fff' }; }
      const n = cumX(z.o); return n == null ? null : n >= 1 ? { t: `+${n}`, c: coulNF(n) } : { z: 1 }; };
    const vJ = z => z.v && (z.v.nf || z.v.so) ? valJ(z) : z.v;
    const base = (la, lo) => { const [fx, fy] = ctr(la, lo); return [l0 + fx * Sw, t0 + fy * Sh]; };   // position à l'écran au zoom 1, sans décalage
    // placement d'un palier P, en coordonnées de carte (base × P) : il ne dépend ni du cadrage ni de ce qui est posé sur la carte, donc rien n'apparaît ni ne
    // disparaît pendant un déplacement (sauf au bord). Au-delà de P (jusqu'au palier suivant), les repères s'écartent : aucun nouveau chevauchement.
    //  1. ta ville ; 2. les stations : en vue d'ensemble (P < 2), le chiffre dans une petite pastille ; dès P = 2, la pastille et le nom (court, puis complet
    //     dès P = 4) à côté, en texte léger ; si le nom ne tient pas, un simple point, jamais un chiffre sans nom ; 3. grandes villes ; 4. hauteurs mesurées
    //     vraisemblables (P ≥ 2,8) ; 5. noms des régions (P < 2) ou des massifs (P ≥ 2,8).
    const calcule = P => { const pris = [], out = [], tap = [];
      const libre = b => !pris.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      const nomZ = P >= 2, plein = P >= 4, tw = largT;
      // une étiquette de texte à côté d'un repère de demi-largeur r (q : position au palier) ; renvoie le décalage posé, ou null
      const cote = (q, r, t, f, h, force) => { const w = tw(t, f);
        for (const [dx, dy] of [[r + 3, -h / 2], [-r - 3 - w, -h / 2], [-w / 2, -r - 2 - h], [-w / 2, r + 2], [r, -r - h + 2], [r, r - 2], [-r - w, -r - h + 2], [-r - w, r - 2]]) {
          const b = [q[0] + dx, q[1] + dy, q[0] + dx + w, q[1] + dy + h]; if (libre(b)) { pris.push(b); return [dx, dy]; } }
        if (force) { const b = [q[0] + r + 3, q[1] - h / 2, q[0] + r + 3 + w, q[1] + h / 2]; pris.push(b); return [r + 3, -h / 2]; } return null; };
      if (rep && dansB) { const b = base(vi.la, vi.lo), q = [b[0] * P, b[1] * P]; pris.push([q[0] - 11, q[1] - 11, q[0] + 11, q[1] + 11]); out.push({ k: 'moi', b }); }
      const cand = rep ? PTS.map(o => { const b = base(o.la, o.lo); return { o, b, q: [b[0] * P, b[1] * P], k: prio(o), v: val(o) }; }).sort((x, y) => y.k - x.k) : [];
      for (const z of cand) { const sl = estSel(z.o), [x, y] = z.q, v = z.v, nm = sl || plein ? [z.o.n, nomCourt(z.o.n)] : [nomCourt(z.o.n)];
        if (v) { const w = tw(v.t, FP) + 5, h = 17, pb = [x - w / 2 - .5, y - h / 2 - .5, x + w / 2 + .5, y + h / 2 + .5];
          if (!nomZ && !sl) { let fait = false;   // vue d'ensemble : pastille sur la station, sinon juste à côté (avec un petit point sur la station)
            for (const [dx, dy] of [[0, 0], [w / 2 + 6, 0], [-w / 2 - 6, 0], [0, -15], [0, 15]]) { const b = [x + dx - w / 2 - .5, y + dy - h / 2 - .5, x + dx + w / 2 + .5, y + dy + h / 2 + .5], bp = [x - 3, y - 3, x + 3, y + 3];
              if (libre(b) && (!dx && !dy || libre(bp))) { pris.push(b); if (dx || dy) { pris.push(bp); out.push({ k: 'pp', z }); } out.push({ k: 'pill', z, w, d: [dx - w / 2, dy - h / 2] }); tap.push(z); fait = true; break; } }
            if (!fait) { const bp = [x - 4, y - 4, x + 4, y + 4]; if (libre(bp)) { pris.push(bp); out.push({ k: 'dot', z }); tap.push(z); } } continue; }
          // carte agrandie : la pastille sur la station et le nom à côté ; sinon un point seul
          if (sl || libre(pb)) { pris.push(pb); let d = null, t = null; for (const tt of nm) { d = cote(z.q, w / 2, tt, FN, FN + 3, sl && tt === nm[nm.length - 1]); if (d) { t = tt; break; } }
            if (d) { out.push({ k: 'pill', z, w, d: [-w / 2, -h / 2], sl }, { k: 'nom', b: z.b, d, t, sl }); z.lab = [d[0], d[1], tw(t, FN), FN + 3]; tap.push(z); continue; }
            pris.pop(); }
          const bp = [x - 4, y - 4, x + 4, y + 4]; if (libre(bp)) { pris.push(bp); out.push({ k: 'dot', z }); tap.push(z); } continue; }
        // sans bulletin (ou sans neige prévue) : petit point gris, et son nom une fois bien agrandie
        const r = sl ? 8 : 3.5, bp = [x - r - 1, y - r - 1, x + r + 1, y + r + 1]; if (!sl && !libre(bp)) continue; pris.push(bp); out.push({ k: 'dot', z, sl }); tap.push(z);
        if (plein || sl) { for (const t of nm) { const d = cote(z.q, r, t, FN, FN + 3, sl && t === nm[nm.length - 1]); if (d) { out.push({ k: 'nom', b: z.b, d, t, sl, gris: !sl }); break; } } } }
      // grandes villes : un petit carré et le nom, seulement si les deux tiennent
      if (rep) VILLES.filter(([n, , , t]) => t <= (P < 1.4 ? 1 : P < 2.8 ? 2 : 3) && !(vi && n === vi.n)).forEach(([n, la, lo]) => { const b = base(la, lo), q = [b[0] * P, b[1] * P], bx = [q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4];
        if (!libre(bx)) return; pris.push(bx); const d = cote(q, 4, n, 11, 14); if (!d) { pris.pop(); return; } out.push({ k: 'vi', b }, { k: 'vl', b, d, t: n }); });
      // hauteurs MESURÉES vraisemblables (losanges), couche neige, carte agrandie
      if (rep && couche === 'neige' && P >= 2.8) MOK.forEach(m => { const b = base(m.la, m.lo), q = [b[0] * P, b[1] * P], bx = [q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5];
        if (!libre(bx)) return; pris.push(bx); const d = cote(q, 5, `${Math.round(m.hs)} cm`, 10.5, 13); if (!d) { pris.pop(); return; } out.push({ k: 'me', b, m }, { k: 'mel', b, d, t: `${Math.round(m.hs)} cm` }); });
      // noms des régions (vue d'ensemble) ou des massifs (carte bien agrandie), s'il reste de la place
      if (rep) (P < 2 ? REG.map(([n, la, lo]) => [n, la, lo, 'reg']) : P >= 2.8 && BR ? BR.massifs.filter(m => ok(m.la)).map(m => [m.n, m.la, m.lo, 'ms']) : []).forEach(([n, la, lo, k]) => {
        const b = base(la, lo), q = [b[0] * P, b[1] * P], w = tw(n, k === 'reg' ? 12 : 11) + (k === 'reg' ? 10 : 2), bx = [q[0] - w / 2, q[1] - 8, q[0] + w / 2, q[1] + 8]; if (libre(bx)) { pris.push(bx); out.push({ k, b, d: [-w / 2, -8], t: n }); } });
      return { out, tap }; };
    const cleP = [couche, rep, sel, S.length, MOK.length, MGS.length, Math.round(Sw), Math.round(l0), Math.round(t0), dansB ? vi.id : '', (BR && BR.massifs.length) || 0, K().mn, FN, polOk()].join('|');
    const plan = P => { const C = planC.current, k = P + '|' + cleP; let r = C.get(k); if (!r) { if (C.size > 30) C.clear(); r = calcule(P); C.set(k, r); } return r; };
    // position d'un repère : base × zoom + décalage de la vue + décalage en pixels (lu dans les variables CSS posées par Geste)
    const ps = (b, dx = 0, dy = 0) => `transform:translate(calc(${b[0].toFixed(1)}px * var(--k) + var(--tx) + ${dx.toFixed(1)}px),calc(${b[1].toFixed(1)}px * var(--k) + var(--ty) + ${dy.toFixed(1)}px))`;
    const alt = `Carte des massifs français : épaisseur de neige estimée par les modèles${rep ? ', stations de ski' : ''}`;   // (neige fraîche : texte posé sur son calque)
    const Y1 = myR(51.5) * 180 / Math.PI, vb = [(B[0] + 12.6) / 22.5 * 10000, (Y1 - myR(B[3]) * 180 / Math.PI) / 14.0625 * 6250, (B[2] - B[0]) / 22.5 * 10000, (myR(B[3]) - myR(B[1])) * 180 / Math.PI / 14.0625 * 6250];
    // étiquette de ta commune : à droite du point, à gauche si la place manque ; « Saint » abrégé, puis « Ici » en dernier recours (nom complet et altitude pour les lecteurs d'écran)
    const etiq = V => { const p = base(vi.la, vi.lo), x = p[0] * V.s + V.x, y = p[1] * V.s + V.y; if (x < 4 || x > Wv - 4 || y < HB + 6 || y > Hm - 4) return null; const pl = largE, court = vi.n.replace(/\bSainte\b/g, 'Ste').replace(/\bSaint\b/g, 'St'), dr = Wv - x - 16 - (y > Hm - 170 ? 56 : 6), ga = x - 16 - (y > HB && y < HB + 100 ? 54 : 6);
      for (const t of [vi.n, court, 'Ici']) { const w = pl(t); for (const g of [false, true]) if (w <= (g ? ga : dr)) return { t, w, g, p, dx: g ? -16 - w : 16, b: [g ? x - 18 - w : x - 11, y - 15, g ? x + 11 : x + 18 + w, y + 15] }; } return { t: 'Ici', w: pl('Ici'), g: false, p, dx: 16, b: [x - 11, y - 15, x + 60, y + 15] }; };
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
      const CX = obs, M0 = dansB && rep ? etiq(V) : null; if (M0) CX.push && (CX.x = M0.b);
      // sous les boutons et sous l'étiquette de la commune, un repère s'efface (l'étiquette entière, jamais une moitié de nom)
      const cache = (b, dx, dy, w, h, moi, txt) => { const x = b[0] * V.s + V.x + dx, y = b[1] * V.s + V.y + dy; if (txt && (x < 0 || x + w > Wv || y + h > Hm)) return true; for (const q of obs) if (x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1]) return true; const m = M0 && M0.b; return !!(m && !moi && x < m[2] && x + w > m[0] && y < m[3] && y + h > m[1]); };
      const HZ = new Set(); R.out.forEach(e => { if (!e.d) return; const w = e.w || largT(e.t || '', e.k === 'nom' ? FN : 12); if (e.k !== 'moi' && cache(e.b || e.z.b, e.d[0], e.d[1], w, 15, false, e.k !== 'pill')) HZ.add(e.z || e); });
      R.out.forEach(e => { if (e.k === 'nom') { const p = R.out.find(q => q.k === 'pill' && q.z.b === e.b); if (p && HZ.has(e)) HZ.add(p.z); if (p && HZ.has(p.z)) HZ.add(e); } });
      R.out.forEach(e => { if (e.k === 'dot' && cache(e.z.b, -3, -3, 6, 6)) HZ.add(e.z); });
      return html`<div class="mt-ws"><div class="mt-cam" style=${`transform:translate(${V.x}px,${V.y}px) scale(${V.s})`}>${src && html`<img src=${src} alt=${alt} draggable="false" style=${pos}/>`}${nfImg}${reliefE}${ct}</div>
        <div class="mt-rpw"><div class="mt-rp" key=${'p' + P + '|' + couche + '|' + rep}>${R.out.map(e => {
          const z = e.z; if (HZ.has(z || e) && !e.sl) return null;
          if (e.k === 'pill') { const v = vJ(z);
            if (!v || v.z) { const r = e.sl ? 8 : 3; return !v && !e.sl ? null : html`<span class=${'mt-d5 mt-v' + (e.sl ? ' mt-sel' : '')} style=${`${ps(z.b, -r, -r)};width:${2 * r}px;height:${2 * r}px`}></span>`; }
            return html`<span class=${'mt-p5' + (e.sl ? ' mt-sl' : '')} style=${`${ps(z.b, e.d[0], e.d[1])};width:${e.w.toFixed(0)}px;background:${v.c};color:${v.fg || (clair(v.c) ? '#13224A' : '#fff')}`}>${v.t}</span>`; }
          if (e.k === 'pp') { const v = vJ(z); return v && !v.z ? html`<span class="mt-d5 mt-pp5" style=${`${ps(z.b, -3, -3)};background:${v.c}`}></span>` : null; }
          if (e.k === 'dot') { const v0 = vJ(z); if (z.v && (z.v.nf || z.v.so) && !v0) return null; const v = v0 && v0.z ? null : v0, r = e.sl ? 8 : v ? 4 : 3; return html`<span class=${'mt-d5' + (v ? '' : ' mt-v') + (e.sl ? ' mt-sel' : '')} style=${`${ps(z.b, -r, -r)};width:${2 * r}px;height:${2 * r}px;${v ? `background:${v.c}` : ''}`}></span>`; }
          if (e.k === 'nom') return html`<span class=${'mt-n5' + (e.sl ? ' mt-sl' : '') + (e.gris ? ' mt-g5' : '')} style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          if (e.k === 'moi') return html`<span class="mt-moi5" style=${ps(e.b, -9, -9)}></span>`;
          if (e.k === 'vi') return html`<span class="mt-vi5" style=${ps(e.b, -3, -3)}></span>`;
          if (e.k === 'vl') return html`<span class="mt-vl" style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          if (e.k === 'me') return html`<span class="mt-me5" style=${`${ps(e.b, -5, -5)};background:${coulEp(e.m.hs)}`}></span>`;
          if (e.k === 'mel') return html`<span class="mt-ml5" style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`;
          return html`<span class=${'mt-lab' + (e.k === 'ms' ? ' mt-ms' : '')} style=${ps(e.b, e.d[0], e.d[1])}>${e.t}</span>`; })}${M0 && html`<button type="button" class=${'mp-ici' + (M0.g ? ' mp-ici-g' : '')} aria-label=${`${vi.n}${ok(vi.z) ? ` · ${NBm(vi.z)} mètres` : ''} : ouvrir la fiche et l’ajouter aux favoris`} style=${ps(M0.p, M0.dx, -14) + `;width:${M0.w}px`} onClick=${e => { if (e.detail === 0) surLieu(vi.id); }}>${M0.t}</button>`}</div></div></div>`; };
    // grilles du survol de la couche affichée : épaisseur au sol (carte_fr.valeurs : épaisseur, source, altitude), ou neige à venir / soleil (jour par jour)
    const VALS = couche === 'neige' && CF && CF.valeurs && CF.valeurs.ep ? CF.valeurs : SER && SER.valeurs ? SER.valeurs : null;
    // un simple toucher (ou clic) choisit la station la plus proche du doigt, à moins de 24 px ; ailleurs, il ferme la fiche de la station
    const onTap = (x, y, V) => { let b = null, bd = mob ? 26 : 18;
      // toucher le NOM d'une station la choisit aussi (pas seulement son point)
      for (const o of PX.current) { const l = o.lab; if (!l) continue; const px = o.b[0] * V.s + V.x + l[0], py = o.b[1] * V.s + V.y + l[1], m = mob ? 6 : 3; if (x >= px - m && x <= px + l[2] + m && y >= py - m && y <= py + l[3] + m) { surLieu(o.id); return; } }
      for (const o of PX.current) { const d = Math.hypot(o.b[0] * V.s + V.x - x, o.b[1] * V.s + V.y - y); if (d < bd) { bd = d; b = o; } }
      if (dansB && rep) { const e = etiq(V), q = base(vi.la, vi.lo), d = Math.hypot(q[0] * V.s + V.x - x, q[1] * V.s + V.y - y); if ((e && x > e.b[0] - 4 && x < e.b[2] + 4 && y > e.b[1] - 6 && y < e.b[3] + 6 && (!b || bd > 14)) || d < Math.min(bd, 22)) { setSv(null); surLieu(vi.id); return; } }
      if (b) { setSv(null); surLieu(b.id); } else if (mob && VALS) setSv(sv ? null : { x, y, V, t: true }); };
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
        const x = cl(sv.x, 110, Wv - 110); return html`<div class="mt-bul" aria-hidden="true" style=${`left:${x.toFixed(0)}px;top:${Math.max(HB + 44, sv.y).toFixed(0)}px`}>${t}<span> · ${mT(Math.round(za * 20 / 10) * 10)}</span><br/><span class="mt-bso">${so}</span></div>`; }
      if (!SER || !SER.valeurs) return null; const J_ = SER.jours[jC - 1]; if (!J_ || !J_.val) return null;
      const fx = ((sv.x - sv.V.x) / sv.V.s - l0) / Sw, fy = ((sv.y - sv.V.y) / sv.V.s - t0) / Sh; if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return null;
      const A = valG(SER.valeurs.alt), G = valG(J_.val); if (!A || !G) return null;
      const i = Math.min(G.h - 1, Math.floor(fy * G.h)) * G.w + Math.min(G.w - 1, Math.floor(fx * G.w)), za = A.a[i], v = G.a[i]; if (!za) return null;   // 0 : mer
      const alt = mT(Math.round(za * 20 / 10) * 10);
      let t; if (soOn) { if (v === 255) return null; t = html`<b>${hSo(v / 16, J_.jour)}${NB}h</b> de soleil`; }
      else { const c = (v / 16) ** 2; t = c < .5 ? html`pas de neige fraîche d’ici ${jSoir(J_.jour)}` : html`<b>+${Math.max(1, Math.round(c))}${NB}cm</b> d’ici ${jSoir(J_.jour)}`; }
      const x = cl(sv.x, 90, Wv - 90); return html`<div class="mt-bul" aria-hidden="true" style=${`left:${x.toFixed(0)}px;top:${Math.max(HB + 44, sv.y).toFixed(0)}px`}>${t}<span> · ${alt}</span></div>`; })();
    const cle = 'g' + Hm + '|' + Wv + '|' + Math.round(Sw) + '|' + (vi ? vi.id : '') + (viOk ? '+' : '');
    return boite(html`<${Geste} key=${cle} v0=${{ s: 1, x: 0, y: 0 }} v1=${v1} borne=${borne} mob=${mob} rendu=${rendu} api=${gApi} surVue=${surVue} libre=${plein} onTap=${onTap} onSurvol=${VALS ? (x, y, V, t) => setSv(x == null ? null : { x, y, V, t }) : null}/>`, bulle);

    // ---------- la boîte : carte, quatre couches flottantes, outils, légende, frise des jours ----------
    function boite(carte, bulle) {
      const outil = (l, ic, f, p) => html`<button type="button" aria-label=${l} title=${l} aria-pressed=${p} onClick=${f}>${I(ic, 20)}</button>`, g = gApi.current;
      const lire = () => { if (lec) { setLec(false); if (soOn) { const v = soV.current; soVers(v.f < .5 ? v.a : v.b, 300); } return; } if (nfOn && ntR.current >= HT - .01) { ntR.current = 0; setNT(0); } setLec(true); };
      const choisirJ = iso => { setLec(false); setJour(iso); };
      const kO = NJ !== undefined && !CF ? 'Carte de la neige indisponible au dernier calcul : stations et frontières seules.' : fcast0 && !SER && NJ !== undefined ? 'Prévision indisponible au dernier calcul.' : null;
      return html`<div class="mp-map" ref=${boxR}>${carte || html`<div class="mp-att" aria-busy="true"></div>`}${bulle}
          <div class="mp-co" role="group" aria-label="Choisir ce que montre la carte" ref=${laR}>${COUCHES.map(([k, t, ic]) => html`<button type="button" key=${k} aria-pressed=${couche === k} onClick=${() => { setLec(false); setCouche(k); }}>${I(ic, 16)}<span>${t}</span></button>`)}</div>
          <div class="mp-ot mp-ot-g">${outil(plein ? 'Quitter le plein écran' : 'Agrandir la carte', plein ? 'x' : 'plein', () => setPlein(!plein))}${outil(rep ? 'Masquer les repères' : 'Afficher les repères', rep ? 'oeil' : 'oeilx', () => { MEMO.rep = !rep; setRep(!rep); }, !rep)}</div>
          <div class="mp-ot mp-ot-d">${outil('Zoomer', 'plus', () => gApi.current && gApi.current.zoom(1.6))}${outil('Dézoomer', 'moins', () => gApi.current && gApi.current.zoom(1 / 1.6))}${outil('Recentrer sur ton secteur', 'loc', () => api.current && api.current.recentre && api.current.recentre())}${plein || ordi ? outil('Voir tous les massifs', 'mont', () => api.current && api.current.ensemble && api.current.ensemble()) : ''}</div>
          ${kO && html`<p class="mp-ko">${kO}</p>`}</div>
        <div class="mp-leg">${legende()}<button type="button" class="mp-lb" aria-label="Lire la carte" title="Lire la carte" onClick=${() => ouvre({ t: 'legende' })}>${I('info', 22)}</button></div>
        ${fcast0 && html`<div class="mp-fr"><${Jours} jour=${jour} choisir=${choisirJ} sombre=${true} lec=${lec} lire=${SER ? lire : null}/>
          ${nfOn && html`<input ref=${nxRng} class="mp-rg" type="range" min="0" max=${HT} step="0.05" value=${nT} aria-label="Neige à venir : choisir l’heure" aria-valuetext=${momH(nT)} style=${'--p:' + (nT / HT * 100).toFixed(2) + '%'}
            onInput=${e => { if (lec) setLec(false); vise(+e.target.value); }} onChange=${e => { const h = +e.target.value; vise(h, true); const J = AV.jours[jourH(h) - 1]; if (J) dit(J.jour); }}/>`}</div>`}`; }
    function legende() { const ex = (t, c, fg) => html`<b class="mp-ex" style=${`background:${c};color:${fg || '#13224A'}`}>${t}</b>`, bar = (L, V) => html`<span class="mp-ba"><i>${L.map(c => html`<u style=${`background:${c}`}></u>`)}</i><span>${V.map(v => html`<b>${v}</b>`)}</span></span>`;
      if (couche === 'neige') return html`<div class="mp-l1"><strong>Neige au sol (cm)</strong>${bar(EPS.map(e => e[1]), ['1', '10', '50', '100', '300+'])}</div><div class="mp-l2">${ex(121, coulEp(121))}<span>En haut des pistes (cm)</span></div>`;
      if (couche === 'ouv') return html`<div class="mp-l1"><strong>Pistes ouvertes</strong>${bar(['#9AA3B2', '#F2A33A', '#A8CC3A', '#2FA35B'], ['fermée', '25 %', '60 %', '100 %'])}</div><div class="mp-l2">${ex('93 %', '#2FA35B', '#fff')}<span>Dernier bulletin</span></div>`;
      if (couche === 'avenir') return html`<div class="mp-l1"><strong>D’ici <span ref=${nxTxt}>${nfOn ? momH(nT) : jSoir(jour)}</span></strong>${bar(NFS.map(e => e[1]), NFS.map((e, i) => e[0] + (i === NFS.length - 1 ? '+' : '')))}</div><div class="mp-l2">${ex('+12', coulNF(12), '#fff')}<span>Neige à venir en haut (cm)</span></div>`;
      return html`<div class="mp-l1"><strong>Soleil ${jNom(jour)}</strong><span class="mp-ba"><i style=${`background:${GRADS}`}></i><span><b>gris</b><b>éclaircies</b><b>grand soleil</b></span></span></div><div class="mp-l2">${ex(`7${NB}h`, coulSO(.9))}<span>En haut des pistes</span></div>`; }
  }
  // ====================================================================== les blocs, toujours dans le même ordre
  const ACT = [['soleil', 'Soleil', 'soleil'], ['ski', 'Ski', 'ski'], ['rando', 'Rando', 'marche'], ['neige', 'Neige', 'flocon']], DUR = [30, 60, 90, 120, 180], EFF = [['balade', 'Balade', 300], ['rando', 'Rando', 900]];
  const couvert = V => !!V && (() => { const c = K(); if (!c.S.length && !c.BR) return false; const m = c.BR ? c.BR.massifs.some(m => (m.p || []).length) && c.massif(V.la, V.lo) : null; return !!m || c.S.some(s => dkm(V.la, V.lo, s.la, s.lo) < 25); })();
  // stations par distance (une ligne par bulletin partagé), réordonnées par temps de route quand il est connu pour toutes les premières
  const stPres = V => { const c = K(), L = V ? c.S.map(s => ({ s, d: dkm(V.la, V.lo, s.la, s.lo) })).sort((a, b) => a.d - b.d) : [], vu = new Set(), o = []; for (const x of L) { const k = c.gk(x.s); if (vu.has(k)) continue; vu.add(k); const r = c.REPG.get(k), s = r && dkm(r.la, r.lo, x.s.la, x.s.lo) < 12 ? r : x.s; o.push({ L: lieuS(s), d: x.d }); } return o; };
  const parRoute = (o, n) => { const T = o.slice(0, n).map(x => trajet(x.L)); if (T.length && T.every(t => t && (t.min || t.ici))) { const A = o.slice(0, n).map((x, i) => [T[i].min || 0, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]); return [...A, ...o.slice(n)]; } return o; };
  // cols et sommets du secteur : dans 1,3 km, seul le plus haut sommet est gardé (antécimes) ; du plus proche au plus loin
  const PRC = { c: '', L: [] }; const cimes = (V, R) => { if (!V || !DS.ix) return null; const cle = V.id + R; if (PRC.c === cle) return PRC.L; const P = []; for (const o of LX.liste()) { if (o.k !== 's' || o.ty === 'station' || !ok(o.z)) continue; if (Math.abs(o.la - V.la) > R / 110) continue; const d = dkm(V.la, V.lo, o.la, o.lo); if (d <= R) P.push({ o, d }); }
    P.sort((a, b) => b.o.z - a.o.z); const G = []; for (const x of P) { if (G.some(y => y.o.n === x.o.n && dkm(y.o.la, y.o.lo, x.o.la, x.o.lo) < 1) || (x.o.ty !== 'col' && G.some(y => y.o.ty !== 'col' && dkm(y.o.la, y.o.lo, x.o.la, x.o.lo) < 1.3))) continue; G.push(x); }
    PRC.c = cle; PRC.L = G.sort((a, b) => a.d - b.d).map(x => ({ L: lieuP(x.o), d: x.d })); return PRC.L; };

  const Autour = ({ V, couche, jour, sel, ouvre, gr, setGr, tout, setTout, saute }) => { const c = K(); useEffect(() => { if (gr === 1) index(); }, [gr]);
    let L = gr === 0 ? parRoute(stPres(V), 6).slice(0, 30) : gr === 1 ? (cimes(V, 30) || []).slice(0, 40) : listeFav().map(L => ({ L, d: V ? dkm(V.la, V.lo, L.la, L.lo) : 0 })).sort((a, b) => a.d - b.d);
    if (gr === 0 && couche === 'ouv') L = [...L.slice(0, 12)].sort((a, b) => (ouv(b.L.s) || etat(b.L.s) === 'ferme') - (ouv(a.L.s) || etat(a.L.s) === 'ferme')).concat(L.slice(12));
    const A = L.slice(0, tout ? 99 : 3), nom = [gr === 0 ? 'Neige en haut' : gr === 1 ? 'Neige au sol' : 'Neige sur place', gr === 1 ? 'Altitude' : 'Pistes ouvertes', `Cumul d’ici ${jSoir(jour)}`, `Soleil ${jNom(jour)}`][COUCHES.findIndex(x => x[0] === couche)];
    const maj = couche === 'neige' || couche === 'ouv' ? (gr === 1 && couche === 'neige' ? (c.CF && c.CF.src[0] ? `Carte du ${dC(c.CF.src[0].run)}` : '') : DS.SK ? `${c.skRetard ? 'Relevés du ' + dC(DS.SK.t) : MAJ1(quand(c.skT))}` : DS.SK === undefined ? 'Lecture des bulletins…' : 'Bulletins indisponibles') : c.AV || c.SO ? `Calcul du ${dC((c.AV || c.SO).t0)} à ${paris(Date.parse(String((c.AV || c.SO).t0).replace(/T(\d\d)Z$/, 'T$1:00Z'))).h}${NB}h` : '';
    const chg = gr === 0 ? DS.SK === undefined : gr === 1 ? !DS.ix : false, NM = ['Voir toutes les stations', 'Voir tous les cols et sommets', 'Voir tous mes favoris'][gr];
    return html`<section id="mp-autour"><${Titre} t="Autour de toi" d=${html`<button type="button" class="mp-av" onClick=${() => saute('mp-risque')}>${I('attention', 16)}Avalanches</button>`}/>
      <div class="mp-seg" role="group" aria-label="Type de lieux">${['Stations', 'Cols et sommets', 'Favoris'].map((t, i) => html`<button type="button" aria-pressed=${gr === i} onClick=${() => { setGr(i); setTout(false); }}>${i === 2 ? I('coeur', 15) : ''}${t}</button>`)}</div>
      <p class="mp-meta"><span>${maj}</span><strong>${nom}</strong></p>
      <div class="mp-ca">${chg ? html`<ul class="mp-ul" aria-busy="true">${[0, 1, 2].map(() => html`<li class="mp-li mp-sq"></li>`)}</ul>` : A.length ? html`<ul class="mp-ul">${A.map(x => html`<${Ligne} key=${x.L.id} L=${x.L} couche=${couche} jour=${jour} sel=${sel} ouvre=${ouvre} plus=${!estSt(x.L) && couche !== 'ouv' && !slg(x.L.n).startsWith(x.L.type) && (gr !== 1 || couche !== 'neige') ? TYPN[x.L.type] : ''}/>`)}</ul>`
        : html`<p class="mp-vide">${gr === 2 ? 'Touche le cœur d’une station, d’un col ou d’un sommet pour le retrouver ici.' : gr === 0 ? (DS.SK === null ? 'Les bulletins des stations ne se chargent pas : nouvel essai dans un moment.' : 'Aucune station trouvée.') : 'Pas de col ni de sommet à moins de 30 km.'}${gr !== 0 || DS.SK ? html` <button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'cherche' })}>Chercher un lieu</button>` : ''}</p>`}
        ${L.length > 3 && html`<button type="button" class=${'mp-pl' + (tout ? ' mp-up' : '')} aria-expanded=${tout} onClick=${() => { setTout(!tout); if (tout) saute('mp-autour', true); }}>${tout ? 'Réduire' : NM}${I('bas', 18)}</button>`}</div>
      ${gr === 1 && couche === 'ouv' ? html`<small class="mp-no">Les ouvertures concernent uniquement les stations.</small>` : ''}
      ${(n => n.length ? html`<small class="mp-no">${n.join(' · ')}</small>` : '')([couche === 'neige' && gr !== 1 && A.some(x => estSt(x.L) && auSol(x.L).q === 'estime') && '≈ cm : pas de bulletin, épaisseur estimée par la carte en haut des pistes', couche === 'neige' && gr !== 1 && A.some(x => estSt(x.L) && auSol(x.L).q === 'mesure') && '« mesurée » : pas de bulletin de la station, relevé Météo-France sur place, ouverture à confirmer', !(gr === 1 && couche === 'ouv') && A.some(x => valC(x.L, couche, jour).v === '—') && '— donnée non communiquée', A.some(x => { const t = trajet(x.L); return t && !t.min && !t.ici && !t.att; }) && '≈ km : à vol d’oiseau'].filter(Boolean))}
      ${gr === 2 && L.length > 0 && E.mem && E.mem('compte', null) ? html`<small class="mp-no">Gardés dans ton compte : tu les retrouves sur tous tes appareils.</small>` : ''}
      ${V && gr === 0 && !chg && !couvert(V) && html`<button type="button" class="mp-lk mp-lk2" onClick=${() => ouvre(null, { t: 'cherche' })}>${I('loupe', 16)}Chercher un lieu de montagne</button>`}
      ${tout && gr === 0 && html`<button type="button" class="mp-lk mp-lk2" onClick=${() => ouvre(null, { t: 'annuaire' })}>Toutes les stations de France, par massif</button>`}
      ${couche !== 'soleil' && couche !== 'avenir' && gr !== 1 && skL(A.filter(x => estSt(x.L)).map(x => x.L.s))}</section>`; };

  // ---------- 2. Où aller … ? ----------
  // neige là où on arrive en voiture (activité « Neige ») : hauteur du bas des pistes publiée par la station, sinon relevé Météo-France tout proche, sinon estimation
  // de la carte à l'altitude du bas (ou du col). { v: cm, q: 'mesure' | 'station' | 'estime', z } ; v null : on ne sait pas ; att : la carte se charge
  const neigeA = L => { if (estSt(L) && etat(L.s) !== 'nc' && ok(L.s.nb)) return { v: L.s.nb, q: 'station', z: L.bas }; const m = releve(L); if (m) return m; if (estSt(L)) { return estime(L, ok(L.bas) ? L.bas : L.haut); } return auSol(L); };
  const NMIN = 10;   // moins de 10 cm : trop peu pour aller voir la neige
  // idées de sortie. Le temps de route compte vraiment : à conditions proches, le plus près gagne (Raph, 28/12 : « il y a des coins beaucoup plus proches »).
  // Avant d'avoir le vrai temps de l'IGN, il est estimé d'après la distance (en montagne, environ 2 min par km à vol d'oiseau) pour choisir quels trajets demander
  const choixLieux = (act, V, jour, max, eff) => { if (act === 'rando') return choixBut(V, jour, max, eff); const c = K(); if (!V) return { L: [] }; if (act !== 'rando' && DS.SK === undefined) return { L: [], att: true }; let P;
    const hiver = +jour.slice(5, 7) >= 11 || +jour.slice(5, 7) <= 4, bout = act === 'neige' ? .25 : hiver ? 1.5 : 3.5, monte = act === 'neige' ? 250 : hiver ? 450 : 900;   // du bout de la route au lieu : distance (km) et montée (m) ; l'hiver, pas de longue marche d'approche ; « Neige » : cols où passe la route
    if (act === 'rando' || act === 'neige') { index(); const Q = cimes(V, 30); if (!Q) return { L: [], att: true }; P = Q.filter(x => x.L.z >= 700 && (act === 'rando' || x.L.type === 'col')); if (act === 'neige') P = [...stPres(V).filter(x => x.d <= 90), ...P.filter(x => !stProche(x.L))]; }
    else P = stPres(V).filter(x => act === 'ski' ? ouv(x.L.s) || etat(x.L.s) === 'nc' : true);
    P = P.filter(x => x.d <= Math.min(260, max / 60 * 70)); const PM = { soleil: .8, ski: .5, rando: .8, neige: 1.2 }[act], est = d => 3 + d * 2;
    const note = x => { const L = x.L, d = soleil(L, 'haut', jour), n = chute(L, 'haut', jour); if (d === undefined) x.att = true; const j = L.f ? journee(L, 'haut', jour) : null, g = j && j.g || 0;
      if (act === 'neige') { const a = neigeA(L); if (a.att) x.att = true; x.sol = a.v; return a.v == null ? -999 : Math.min(a.v, 35) + (a.q === 'estime' ? 0 : 10) + (d || 0) * 2 - (!estSt(x.L) && x.L.z > 1950 ? 60 : 0); }   // au-delà de 35 cm, plus près vaut mieux que plus épais ; cols au-dessus de 1 950 m : presque tous sans route ou fermés l'hiver, regardés en dernier
      if (act === 'ski' && !ouv(L.s)) { const a = releve(L) || estime(L, L.haut); if (a.att) x.att = true; x.sol = a.v; x.conf = true; return (a.v || 0) >= 20 ? 40 + (d || 0) * 4 : -999; }
      return act === 'soleil' ? hSo(d || 0, jour) * 40 : act === 'ski' ? 30 + (pct(L.s) || .5) * 60 + Math.min(L.s.pt || 0, 60) * .5 + (n || 0) * 2 - Math.max(0, g - 30) * .8 + (d || 0) * 4 : (d || 0) * 20 + (L.type === 'col' ? 8 : 0) - (hiver ? Math.max(0, L.z - 1900) / 20 : 0) - Math.max(0, (n || 0) - 5) * 2; };
    P.forEach(x => { x.n = note(x); }); if (P.some(x => x.att)) return { L: [], att: true };
    P = P.filter(x => x.n > -900 && (act !== 'neige' || x.sol >= NMIN)); P.sort((a, b) => (est(a.d) > max * 1.2) - (est(b.d) > max * 1.2) || (b.n - est(b.d) * PM) - (a.n - est(a.d) * PM));   // d'abord ceux qui ont une vraie chance de tenir dans le temps demandé
    const o = []; let att = false;
    const cherche = (Q, tot, nb) => { let vus = 0, k = 0; for (const x of Q) { if (vus >= tot || (vus >= Math.min(12, tot) && k >= nb)) break; const t = trajet(x.L, act === 'neige'); vus++; if (t.att) { att = true; if (vus >= 12) break; continue; } if (t.ici) { o.push({ ...x, m: 0 }); k++; continue; }
      if (!t.min) { if (trKo >= 3 && x.d <= max / 60 * 35) { o.push({ ...x, m: est(x.d) }); k++; } continue; } if (!estSt(x.L)) { const zr = altR(t); if (t.ap > bout || (zr != null && x.L.z - zr > monte)) continue; } if (t.min <= max) { o.push({ ...x, m: t.min }); k++; } } };
    if (act === 'ski') { cherche(P.filter(x => !x.conf), 45, 3); cherche(P.filter(x => x.conf).sort((a, b) => a.d - b.d), 5, 1); } else cherche(P, act === 'rando' || act === 'neige' ? 60 : 45, 3);
    o.forEach(x => { x.n -= x.m * PM; }); o.sort((a, b) => b.n - a.n);
    // ski : au plus une station sans bulletin (neige mesurée ou estimée, ouverture à confirmer), jamais devant une station ouverte
    let R = o; if (act === 'ski') { const A = o.filter(x => !x.conf), B = o.filter(x => x.conf).sort((a, b) => a.m - b.m); R = [...A.slice(0, B.length ? 2 : 3), ...B.slice(0, A.length ? 1 : 3)]; }
    return { L: R.slice(0, 3).map(x => x.L), att: att && o.length < 3, att2: att, n: P.length }; };
  // rando : un vrai but qu'on atteint par des sentiers depuis une route (lac, cascade, refuge, belvédère, sommet, col), avec la distance et la montée du chemin.
  // « Balade » : 300 m de montée et 5 km au plus à l'aller ; « Rando » : jusqu'à 900 m et 9 km. Risque d'avalanche de 3 ou plus dans le massif : rien au-dessus de 300 m.
  // Trois buts variés : un seul col au plus, pas deux fois le même genre si on peut, à plus de 1,5 km l'un de l'autre
  const BUC = { c: '', P: [] };
  const choixBut = (V, jour, max, eff) => { if (!V) return { L: [] }; index(); buts(); if (DS.BU === null) return { L: [], ko: true }; if (!DS.BU || !DS.ix || DS.bra === undefined) return { L: [], att: true };
    const R = Math.min(130, max / 60 * 45 + 5), cle = `${V.id}|${R}`; if (BUC.c !== cle) { BUC.c = cle; BUC.P = []; for (const x of DS.BU) { if (Math.abs(x[5] - V.la) > R / 110) continue; const d = dkm(V.la, V.lo, x[5], x[6]); if (d <= R) BUC.P.push({ L: lieuB(x), d }); } }
    const hiver = +jour.slice(5, 7) >= 11 || +jour.slice(5, 7) <= 4, est = d => 3 + d * 2, bal = eff !== 'rando', PM = .8, P = []; let att = false, av = 0;
    for (const { L, d: km } of BUC.P) { const b = L.but, fac = b.up <= 300 && b.m <= 5000; if (bal !== fac || b.up > 900) continue; const rq = b.up > 300 ? risqueJ(L, jour) : 0; if (rq >= 3) { av = Math.max(av, rq); continue; }
      const d = soleil(L, 'haut', jour), n = chute(L, 'haut', jour); if (d === undefined) att = true;
      // le soleil d'abord, puis le genre du but, l'effort (une balade de 1,5 à 3 km plutôt que 5) et, l'hiver, l'altitude (neige, route fermée)
      P.push({ L, d: km, n: (d || 0) * 14 - Math.max(0, (n || 0) - 5) * 2 - (hiver ? Math.max(0, L.z - (bal ? 1500 : 1900)) / 15 + Math.max(0, b.z - 1450) / 6 : 0) + (L.type === 'col' ? -6 : L.type === 'sommet' ? 0 : 6) - Math.max(0, b.m - (bal ? 2500 : 5000)) / 400 }); }
    if (att) return { L: [], att: true };
    P.sort((a, b) => (est(a.d) > max * 1.2) - (est(b.d) > max * 1.2) || (b.n - est(b.d) * PM) - (a.n - est(a.d) * PM));
    const o = [], loin = (a, b) => dkm(a.la, a.lo, b.la, b.lo) > 1.5; let vus = 0, enc = 0;
    const trie = () => { o.sort((a, b) => b.s - a.s); const G = []; for (const t of [1, 0]) for (const x of o) { if (G.length >= 3) break; if (G.includes(x) || G.some(y => !loin(x.L, y.L)) || G.some(y => y.L.type === x.L.type && (t || x.L.type === 'col'))) continue; G.push(x); } return G.sort((a, b) => b.s - a.s); };
    // pas plus de quatre trajets demandés pour un même genre, pour en voir de plusieurs sortes
    const gen = {}; for (const x of P) { if (vus >= 45) break; const g = x.L.type; if ((gen[g] || 0) >= 4) continue; const t = trajet(x.L); vus++; if (t.att) { att = true; if (++enc >= 6) break; continue; } if (t.ici) { o.push({ ...x, s: x.n }); gen[g] = (gen[g] || 0) + 1; continue; } if (!t.min && trKo >= 3 && x.d <= max / 60 * 35) { o.push({ ...x, s: x.n - est(x.d) * PM }); gen[g] = (gen[g] || 0) + 1; continue; } if (!t.min || t.min > max) continue;   // service de l'IGN muet : distance à vol d'oiseau, écrite comme telle
      gen[g] = (gen[g] || 0) + 1; o.push({ ...x, s: x.n - t.min * PM }); if (vus >= 14 && Object.keys(gen).length >= 3 && o.length >= 6) break; }
    const G = trie(); return { L: G.map(x => x.L), att: att && G.length < 3, att2: att, n: P.length, av }; };
  const crTxt = j => j.att ? '…' : j.cr ? `${j.cr[0]}${NB}h – ${j.cr[1]}${NB}h` : j.dur != null ? (j.dur < .5 ? 'Couvert' : `${Math.max(1, Math.round(j.dur))}${NB}h de soleil`) : j.S ? 'Couvert' : 'Non disponible';
  const Grille = ({ j, jour }) => { const hN = jour === auj() ? paris(Date.now()).h : -1; return html`<span class="mp-hs">${Array.from({ length: 9 }, (_, i) => { const x = j.H && j.H.H[9 + i], s = j.S && j.S[i]; const pa = 9 + i < hN; return html`<span class=${'mp-h' + (s ? ' on' : x || pa ? '' : ' nd') + (pa ? ' pa' : '')} aria-label=${`${9 + i} h : ${!x ? pa ? 'heure passée' : 'heure non disponible' : s ? 'soleil' : CIELN[x.ic] || 'nuageux'}`}><em>${9 + i}${NB}h</em>${x ? html`<${Ciel} n=${s && !/^(soleil|voile|passages|eclaircies)$/.test(x.ic) ? 'eclaircies' : x.ic} s=${20}/>` : html`<b class="mp-hnd">–</b>`}</span>`; })}</span>`; };
  const cmA = a => a && a.v != null ? `${a.q === 'estime' ? '≈ ' : ''}${Math.round(a.v)}${NB}cm` : '—', srcA = a => a.q === 'mesure' ? `mesurée ${quandC(a.t)}` : a.q === 'station' ? 'bas des pistes' : 'estimée';
  const txtPied = q => `${dPied(q.m)} à pied à l’aller · ${txtMont(q)}`;
  const Sortie = ({ L, act, jour, ouvre }) => { const a = act === 'neige' ? neigeA(L) : null, niv = act === 'neige' && estSt(L) && ok(L.bas) ? 'bas' : 'haut', j = journee(L, niv, jour), n = j.nei, s = L.s, cf = act === 'ski' && !ouv(s), sf = cf ? releve(L) || estime(L, L.haut) : null;
    const [ic, v] = act === 'soleil' ? ['soleil', crTxt(j)] : cf ? ['flocon', cmA(sf)] : act === 'ski' ? (n >= 1 ? ['chute', `+${n}${NB}cm prévus`] : j.t12 != null ? ['soleil', `${fr(j.t12)}° à midi`] : ['cabine', `${s.po}/${s.pt} pistes`]) : act === 'rando' ? (j.g != null ? ['vent', `Rafales ${j.g}${NB}km/h`] : ['soleil', crTxt(j)]) : ['flocon', cmA(a)];
    const cri = act === 'soleil' ? `${j.dur == null ? '' : `${hSo(j.dur, jour)}${NB}h de soleil`}` : cf ? 'ouverture à confirmer' : act === 'ski' ? `${pct(s) != null ? `${s.po}/${s.pt} pistes` : 'ouverte'} ${isoDe(Date.parse(s.rl)) === auj() ? 'aujourd’hui' : isoDe(Date.parse(s.rl)) === plusJ(auj(), -1) ? 'hier' : 'au dernier bulletin'}` : act === 'rando' ? [typN(L), j.dur == null ? '' : `${hSo(j.dur, jour)}${NB}h de soleil`, n >= 1 ? `+${n}${NB}cm de neige` : ''].filter(Boolean).join(' · ') : [srcA(a), n >= 1 ? `+${n}${NB}cm prévus` : ''].filter(Boolean).join(' · ');
    const q = act === 'rando' ? L.but : null; return html`<button type="button" class="mp-so" onClick=${() => ouvre(L.id)}><span class="mp-be"><strong>${L.n}</strong><span class="mp-cr">${I(ic, 16)}${v}</span></span><small>${trajet(L) && trajet(L).min ? I('auto', 14) : ''}<span>${[trTxt(L), mT(a && ok(a.z) ? a.z : altL(L, niv)), cri].filter(Boolean).join(' · ')}</span></small>${q ? html`<small class="mp-pied">${I('marche', 14)}<span>${txtPied(q)}</span></small>` : ''}<${Grille} j=${j} jour=${jour}/></button>`; };
  const resumeSortie = (act, L, jour) => { const c = K(), iS = c.iSO(jour), J = iS >= 0 ? c.SO.jours[iS] : null, d = jNom(jour);
    if (act === 'soleil') { const reg = L && L.s ? MASSIF[L.s.m] : null, m = J && (J.mer || []).find(x => x.r === reg);
      if (m) return [reg, 'Prends de la hauteur !', html`Mer de nuages en vallée. Soleil attendu au-dessus de <b>${mT(m.z)}</b> environ.`, true];
      if (!L) return null; const j = journee(L, 'haut', jour); if (j.dur != null && j.dur < 1) return [massN(L), 'Le ciel reste couvert', `Presque pas de soleil prévu ${d} dans ce rayon. Regarde un autre jour sur la frise.`];
      return [massN(L), L.n, j.cr && j.cr[1] - j.cr[0] >= 2 ? html`Le meilleur créneau ensoleillé est prévu de <b>${j.cr[0]}${NB}h à ${j.cr[1]}${NB}h</b>, à ${mT(altL(L, 'haut'))}.` : j.dur != null ? html`<b>${hSo(j.dur, jour)}${NB}h de soleil</b> prévues, à ${mT(altL(L, 'haut'))}.` : '', false]; }
    if (!L) return null; const j = journee(L, act === 'neige' && estSt(L) && ok(L.bas) ? 'bas' : 'haut', jour), n = j.nei, w = j.g != null ? `Rafales à ${j.g}${NB}km/h${j.g >= 60 ? ', des remontées peuvent fermer' : ''}. ` : '';
    if (act === 'ski') return ['Sur les pistes', L.n, `${n >= 1 ? `${n}${NB}cm de neige fraîche prévus en haut. ` : ''}${w}L’ouverture ${d} dépend de la station : vérifie son bulletin avant de partir.`];
    const RQ = act === 'rando' ? risqueJ(L, jour) : null, qp = L.but; if (act === 'rando') return [`${qp && (qp.up > 300 || qp.m > 5000) ? 'Rando' : 'Balade'} · ${typN(L).toLowerCase()}`, L.n, `${j.cr ? `Éclaircies de ${j.cr[0]}${NB}h à ${j.cr[1]}${NB}h. ` : j.dur != null && j.dur < 1 ? 'Ciel couvert. ' : ''}${w.replace(/, des remontées.*\. /, '. ')}${+jour.slice(5, 7) >= 11 || +jour.slice(5, 7) <= 4 ? `${RQ ? `Risque d’avalanche ${RQ} sur 5 : lis` : 'Lis'} le bulletin du massif avant de partir.` : 'Prépare ton itinéraire avant de partir.'}`];
    const a = neigeA(L), t = trajet(L), q = a.q === 'mesure' ? 'mesurés' : a.q === 'station' ? 'déclarés' : 'estimés';
    return ['Neige la plus proche', L.n, `${cmA(a)} ${q} à ${mT(a.z)}${t && t.min ? `, à ${dMin(t.min)} de route` : ''}. Pour marcher, jouer ou faire de la luge là où c’est permis. Certaines routes de col ferment l’hiver.`]; };
  const Sorties = ({ V, couche, jour, setJour, act, setAct, max, setMax, eff, setEff, ouvre, versCouche }) => { const fini = jour === auj() && paris(Date.now()).h >= 17, R = fini ? { L: [] } : choixLieux(act, V, jour, max, eff), sec = couche === 'neige' || couche === 'ouv', X = !fini && (R.L.length || act === 'soleil' && !R.att) ? resumeSortie(act, R.L[0], jour) : null, ign = R.L.some(L => (trajet(L) || {}).min), hs = trKo >= 3;
    const but = { soleil: ['soleil', 'Carte du soleil'], ski: ['ouv', 'Carte des ouvertures'], rando: ['soleil', 'Carte du soleil'], neige: ['neige', 'Carte de la neige'] }[act], AU = act === 'soleil' && X ? auDessus(jour) : [];
    return html`<section id="mp-sorties"><${Titre} disp=${true} t=${`Où aller ${jNom(jour)}${NB}?`} d=${!hs && html`<label class="mp-tr">${I('auto', 16)}<span>${dMin(max)} max</span>${I('bas', 16)}<select aria-label="Temps de route maximum" value=${max} onChange=${e => setMax(+e.target.value)}>${DUR.map(d => html`<option value=${d} selected=${d === max}>${dMin(d)}</option>`)}</select></label>`}/>
      <div class="mp-ac" role="group" aria-label="Activité">${ACT.map(([k, t, ic]) => html`<button type="button" aria-pressed=${act === k} onClick=${() => setAct(k)}>${I(ic, 17)}${t}</button>`)}</div>
      ${act === 'rando' && html`<div class="mp-seg mp-eff" role="group" aria-label="Effort">${EFF.map(([k, t, m]) => html`<button type="button" aria-pressed=${eff === k} onClick=${() => setEff(k)}><span>${t}<small>jusqu’à ${m}${NB}m de montée</small></span></button>`)}</div>`}
      ${sec ? html`<${Jours} jour=${jour} choisir=${setJour}/>` : html`<label class="mp-dt">${I('cal', 17)}<span>${MAJ1(jLong(jour))}</span>${I('bas', 16)}<select aria-label="Jour de la sortie" value=${jour} onChange=${e => setJour(e.target.value)}>${K().JOURS.map(j => html`<option value=${j} selected=${j === jour} disabled=${K().iSO(j) < 0 && K().iAV(j) < 0}>${MAJ1(jLong(j))}</option>`)}</select></label>`}
      ${X && html`<div class="mp-sun"><p class="mp-ey">${X[0]}</p><p class="mp-dis">${X[1]}</p><p>${X[2]}</p><button type="button" class="mp-lk" onClick=${() => versCouche(but[0])}>${but[1]}</button>${AU.length > 0 && html`<button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'mer' })}>Les stations au-dessus des nuages</button>`}</div>`}
      ${R.L.length ? html`<div class="mp-ca mp-sos">${R.L.map(L => html`<${Sortie} key=${L.id} L=${L} act=${act} jour=${jour} ouvre=${ouvre}/>`)}</div>` : fini ? html`<div class="mp-ca"><p class="mp-vide">La journée en montagne est terminée. <button type="button" class="mp-lk" onClick=${() => setJour(plusJ(auj(), 1))}>Voir demain</button></p></div>` : html`<div class="mp-ca"><p class="mp-vide" aria-live="polite">${!V ? 'Choisis ta commune sur la page Prévisions pour voir les idées de sortie autour de chez toi.' : R.att ? 'Recherche des meilleurs endroits et des temps de route…' : act === 'neige' ? `Pas de neige (${NMIN}${NB}cm au moins) au bord d’une route à moins de ${dMin(max)}.` : act === 'rando' ? R.ko ? 'La liste des lieux de rando n’a pas pu être lue. Réessaie dans un instant.' : R.av ? `Risque d’avalanche ${R.av} sur 5 : pas de sortie de plus de 300${NB}m de montée proposée. Regarde plutôt les balades.` : `Pas de ${eff === 'rando' ? 'rando' : 'balade'} trouvée à moins de ${dMin(max)}.` : act === 'ski' ? `Aucune station ouverte au dernier bulletin à moins de ${dMin(max)}.` : `Aucun résultat à moins de ${dMin(max)}.`}${V && !R.att && max < 180 ? html` <button type="button" class="mp-lk" onClick=${() => setMax(DUR[DUR.indexOf(max) + 1])}>Élargir à ${dMin(DUR[DUR.indexOf(max) + 1])}</button>` : ''}</p></div>`}
      ${R.L.length > 1 ? html`<button type="button" class="mp-bt" onClick=${() => ouvre(null, { t: 'compare', ids: R.L.map(L => L.id) })}>${I('comp', 19)}Comparer les ${R.L.length} ${act === 'rando' || act === 'neige' ? 'lieux' : 'stations'}</button>` : R.L.length ? html`<button type="button" class="mp-bt" onClick=${() => ouvre(R.L[0].id)}>Voir la fiche</button>` : ''}
      ${R.L.length > 0 && html`<small class="mp-no">${act === 'rando' ? 'Un but et sa météo, pas un itinéraire : l’état du sentier, la neige et la durée restent à vérifier. Distance et montée à l’aller, par les sentiers d’OpenStreetMap depuis la route. ' : act === 'neige' ? 'Neige au sol là où on arrive en voiture : mesurée par Météo-France, déclarée par la station ou estimée (≈) par la carte. ' : 'Tri d’après la météo prévue : ce n’est pas une garantie de sécurité ni d’ouverture. '}${ign ? `Temps de route depuis ${V.n} : IGN, sans circulation, neige ni ${act === 'rando' ? 'route fermée l’hiver' : 'fermeture de col'}.` : ''}</small>`}</section>`; };
  // stations suivies au-dessus de la mer de nuages (ou en partie), le jour choisi : AROME, satellite pour l'heure en cours, bulletins d'avalanche
  const auDessus = jour => M.merJours ? K().MGS.map(f => ({ f, e: M.merJours(f).find(e => e.d.p.k === kIso(jour)) })).filter(x => x.e && x.f.sk).sort((a, b) => a.e.z - b.e.z) : [];

  // ---------- 3. Prochaines chutes ----------
  const Chutes = ({ L, niv, jour, dep, setDep, ouvre, versJour }) => { const c = K(), D0 = c.JOURS.filter(j => c.iAV(j) >= 0), T = L ? D0.map(j => chute(L, niv, j)) : [], att = T.some(x => x === undefined) || DS.NJ === undefined, i0 = Math.min(dep, Math.max(0, D0.length - 3)), J = D0.slice(i0, i0 + 3), A = J.map((_, i) => T[i0 + i]);
    const pris = html`<button type="button" class="mp-lch" onClick=${() => ouvre(null, { t: 'cherche', but: 'neige' })}>${I('loc', 17)}<b>${L ? L.n : 'Choisir un lieu'}</b>${I('bas', 16)}</button>`, haut = html`<${Titre} t="Prochaines chutes" d=${html`<button type="button" class="mp-lk" onClick=${() => versJour(null)}>${I('carte', 16)}Carte</button>`}/>`;
    if (!L) return html`<section id="mp-chutes">${haut}<div class="mp-ca mp-pad">${pris}<p class="mp-g">Choisis une station, un col ou un village de montagne pour voir la neige attendue sur trois jours.</p></div></section>`;
    if (DS.NJ !== undefined && !D0.length) return html`<section id="mp-chutes">${haut}<div class="mp-ca mp-pad">${pris}<p class="mp-g">Prévision de neige indisponible au dernier calcul : nouvel essai dans un moment.</p></div></section>`;
    if (att) return html`<section id="mp-chutes">${haut}<div class="mp-ca mp-pad" aria-busy="true">${pris}<p class="mp-g">Lecture de la prévision…</p></div></section>`;
    const conn = A.length === 3 && A.every(x => x != null), tot = conn ? A.reduce((a, b) => a + b, 0) : null, mx = conn ? Math.max(...A) : 0, pj = J[A.indexOf(mx)], ap = D0.findIndex((_, i) => i > i0 + 2 && T[i] >= 1), z = `${massN(L) ? massN(L) + ' · ' : ''}${mT(altL(L, niv))}`, per = J.length === 3 ? `du ${jDt(J[0])} au ${jDt(J[2])} ${jM(J[2])}` : '';
    const nav = html`<div class="mp-nv">${i0 > 0 ? html`<button type="button" class="mp-lk" onClick=${() => setDep(0)}>Revenir aux trois premiers jours</button>` : ap >= 0 ? html`<button type="button" class="mp-lk" onClick=${() => setDep(Math.min(ap, D0.length - 3))}>${tot === 0 ? '' : 'Ensuite : '}${tot === 0 ? 'Prochaine neige' : 'neige'} ${jNom(D0[ap])}, +${T[ap]}${NB}cm</button>` : ''}</div>`;
    if (!conn) return html`<section id="mp-chutes">${haut}<div class="mp-ca mp-pad">${pris}<p class="mp-g">Prévision de neige non disponible pour ce lieu et cette altitude (${mT(altL(L, niv))}).</p></div></section>`;
    if (!tot) return html`<section id="mp-chutes">${haut}<div class="mp-ca mp-pad">${pris}<strong class="mp-gs">Pas de neige prévue sur 3 jours</strong><p class="mp-g">${MAJ1(per)} · ${z}</p>${nav}</div></section>`;
    return html`<section id="mp-chutes">${haut}<div class="mp-ca"><div class="mp-pan">${pris}<p class="mp-dis">${tot}${NB}cm en trois jours</p><small>Surtout ${jNom(pj)} · ${mx}${NB}cm</small><small class="mp-pz">${z}</small></div>
      <div class="mp-3j">${J.map((j, i) => html`<button type="button" aria-pressed=${j === jour} aria-label=${`${jLong(j)} : ${A[i]} cm, voir la carte`} onClick=${() => versJour(j)}>${jC3(j)}<span class="mp-br"><i style=${`height:${Math.max(A[i] ? 4 : 0, Math.round(A[i] / mx * 100))}%`}></i></span><strong>${plusV(A[i])}</strong></button>`)}</div>${nav}
      <p class="mp-nt">Neige fraîche de chaque jour. La carte montre le cumul depuis maintenant.${i0 >= 2 ? ' Au-delà de trois jours, retiens la tendance.' : ''}</p></div></section>`; };

  // ---------- 4. Risque d'avalanche ----------
  const valB = v => v ? `${JSEM[new Date(v.slice(0, 10) + 'T12:00Z').getUTCDay()]} ${+v.slice(8, 10)} à ${+v.slice(11, 13)}${NB}h` : '';
  const CarteAv = ({ m, det }) => html`<div class="mp-avc">${M.Av && html`<${M.Av} r=${m.rmax} s=${46}/>`}<div class="mp-col"><strong>${m.n}</strong><b class="mp-avr">${m.rmax ? `Risque ${m.rmax} sur 5 · ${M.AVN[m.rmax].toLowerCase()}` : 'Pas de bulletin aujourd’hui'}</b>${m.r2 && m.alt ? html`<small>${m.r1} sous ${mT(m.alt)}, ${m.r2} au-dessus</small>` : ''}${m.v ? html`<small>Bulletin valable jusqu’à ${valB(m.v)}</small>` : ''}${det && m.rj2 && m.dj2 ? html`<small>${MAJ1(jNom(m.dj2.slice(0, 10)))} : ${m.rj2} · ${M.AVN[m.rj2].toLowerCase()}${m.rj2 > m.rmax ? ', en hausse' : m.rj2 < m.rmax ? ', en baisse' : ''}</small>` : ''}</div></div>`;
  const lienBra = html`<a class="mp-lk" href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">Bulletin officiel de Météo-France${I('lien', 15)}</a>`;
  const Risque = ({ m, choisi, ouvre }) => { const c = K(); return html`<section id="mp-risque"><${Titre} t="Risque d’avalanche" d=${c.BR && html`<button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'massifs' })}>Par massif</button>`}/>
      <div class="mp-ca mp-pad">${DS.bra === undefined ? html`<p class="mp-g" aria-busy="true">Lecture des bulletins…</p>` : !c.BR ? html`<p class="mp-g">Les bulletins d’avalanche ne se chargent pas. Embellie n’en calcule pas à la place : lis le bulletin officiel avant toute sortie hors piste.</p>` : m ? html`<${CarteAv} m=${m} det=${true}/>${m.titre && html`<p class="mp-g">${m.titre.charAt(0) + m.titre.slice(1).toLowerCase()}</p>`}` : html`<p class="mp-g">${choisi ? 'Pas de bulletin d’avalanche pour ce secteur.' : 'Choisis un massif pour lire son bulletin.'}</p>`}
      <div class="mp-2l">${m && html`<button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'bra', c: m.c })}>Détail du massif</button>`}${lienBra}</div></div></section>`; };

  // ---------- 5. Explorer les massifs ----------
  const Explorer = ({ ouvre }) => { const c = K(), RN = Object.entries(MASSIF), [o, setO] = useState(null); if (DS.SK === null) return html`<section id="mp-massifs"><${Titre} t="Explorer les massifs"/><div class="mp-ca mp-pad"><p class="mp-g">Les bulletins des stations (skiradar.fr) ne se chargent pas : nouvel essai dans un moment.</p></div></section>`;
    const A3 = c.MGS.filter(f => ok(f.a3)).sort((a, b) => b.a3 - a.a3)[0], H = c.Hs[0];
    return html`<section id="mp-massifs"><${Titre} t="Explorer les massifs" d=${html`<button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'annuaire' })}>${I('loupe', 15)}Annuaire</button>`}/><div class="mp-ca">
      <div class="mp-ph"><p class="mp-ey">France · ${DS.SK ? `${dC(DS.SK.t)} · ${hP(c.skT)}` : '…'}</p><p class="mp-dis">${DS.SK ? `${c.O.length} stations ouvertes` : DS.SK === undefined ? 'Lecture des bulletins…' : 'Bulletins indisponibles'}</p>${c.sPt > 0 && html`<small>${NBm(c.sPo)} pistes ouvertes sur ${NBm(c.sPt)}</small>`}${H && html`<small>Le plus de neige en haut : ${H.nh}${NB}cm (${H.n})</small>`}${A3 && A3.a3 >= 1 ? html`<small>À venir en 3 jours : jusqu’à +${A3.a3}${NB}cm (${A3.n})</small>` : ''}</div>
      ${DS.SK ? html`<p class="mp-rh">Stations ouvertes sur ${c.avecB.length} bulletins récents</p>` : ''}
      ${RN.map(([k, n]) => { const B = c.avecB.filter(s => s.m === k), Op = B.filter(ouv), po = B.reduce((a, s) => a + (s.po != null && s.pt ? s.po : 0), 0), pt = B.reduce((a, s) => a + (s.po != null && s.pt ? s.pt : 0), 0), T = c.S.filter(s => s.m === k), sec = c.BR ? c.BR.massifs.filter(m => m.reg === n).map(m => m.n) : [], F = c.MGS.filter(f => f.sk && f.sk.m === k), top = [...Op].sort((a, b) => (b.po || 0) - (a.po || 0)).slice(0, 5);
        return html`<details class="mp-de" key=${k} open=${o === k} onToggle=${e => { if (e.target.open) setO(k); else if (o === k) setO(null); }}><summary><b>${n}</b><span>${B.length ? `${Op.length} / ${B.length}` : DS.SK ? '—' : '…'}</span>${I('bas', 18)}</summary><div class="mp-dc">${pt > 0 ? html`<div class="mp-be"><strong>Pistes ouvertes</strong><b>${NBm(po)} / ${NBm(pt)}</b></div><div class="mp-pg"><i style=${`width:${po / pt * 100}%`}></i></div>` : html`<p class="mp-g">Aucun bulletin de pistes récent.</p>`}
          ${sec.length > 0 && html`<small>Massifs : ${sec.join(', ')}</small>`}
          ${o === k && top.length > 0 && html`<ul class="mp-ul mp-ulr">${top.map(s => html`<li><button type="button" class="mp-rgl" onClick=${() => ouvre(s.id)}><span>${s.n}</span><b>${s.po != null && s.pt ? `${s.po}/${s.pt}` : 'ouverte'}</b>${I('dr', 15)}</button></li>`)}</ul>${skL(top)}`}
          ${F.length > 0 && html`<small>Prévisions détaillées : ${F.map((f, i) => html`${i ? ', ' : ''}<a href=${'#montagne-' + f.id}>${f.n}</a>`)}</small>`}
          <button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'annuaire', m: k })}>Les ${T.length} stations ${k === 'pyrenees' ? 'des Pyrénées' : k === 'vosges' ? 'des Vosges' : k === 'corse' ? 'de Corse' : /^alpes/.test(k) ? 'des ' + n : 'du ' + n}</button></div></details>`; })}</div></section>`; };
  // ====================================================================== les volets (fiche, comparateur, recherche, annuaire…), posés par-dessus la page
  const Graphe = ({ j, jour, hr, setHr, soir, setSoir }) => { const D = soir ? 14 : 8, HH = Array.from({ length: 7 }, (_, i) => D + i), P = HH.map(h => j.H.H[h]), T = P.map(p => p && ok(p.t) ? p.t : null), v = T.filter(x => x != null); if (v.length < 2) return html`<p class="mp-g">Températures heure par heure non disponibles pour ce jour.</p>`;
    const a = Math.min(...v), b = Math.max(...v), y = t => 34 + (b - t) / Math.max(4, b - a) * 40, X = i => 23 + i * 46, pts = T.map((t, i) => t == null ? null : [X(i), y(t)]).filter(Boolean), d = 'M' + pts.map(p => p[0] + ' ' + p[1].toFixed(1)).join('L'), x = j.H.H[hr] || null;
    return html`<div class="mp-gh">${HH.map((h, i) => html`<button type="button" aria-pressed=${h === hr} disabled=${!P[i]} onClick=${() => setHr(h)} aria-label=${`${h} heures`}>${h}${NB}h<${Ciel} n=${P[i] && P[i].ic} s=${25}/></button>`)}</div>
      <svg class="mp-gs2" viewBox="0 0 322 96" role="img" aria-label=${`Températures : ${HH.map((h, i) => T[i] == null ? '' : `${h} h ${Math.round(T[i])} degrés`).filter(Boolean).join(', ')}`}><defs><linearGradient id="mpga" x2="0" y2="1"><stop stop-color="#B5D4FF"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><path d=${`${d}V96H${pts[0][0]}Z`} fill="url(#mpga)"/><path d=${d} stroke="#3383EC" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
        ${HH.map((h, i) => T[i] == null ? '' : html`<circle cx=${X(i)} cy=${y(T[i])} r="4" fill=${h === hr ? '#0A57D1' : '#fff'} stroke="#1465DA" stroke-width="2"/><text x=${X(i)} y=${y(T[i]) - 10} text-anchor="middle" font-size="13.5" font-weight="700" fill="#142747">${fr(Math.round(T[i]))}°</text>`)}</svg>
      ${x ? html`<p class="mp-ro"><b>${hr}${NB}h · ${fr(Math.round(x.t))}°</b><${Ciel} n=${x.ic} s=${24}/><span>${I('vent', 17)}${ok(x.g) ? `Rafales ${Math.round(x.g)}${NB}km/h` : 'Vent non disponible'}</span>${x.nei != null && x.nei >= .1 ? html`<span>${I('flocon', 16)}${x.nei < 1 ? '< 1' : Math.round(x.nei)}${NB}cm dans l’heure</span>` : x.r >= .1 ? html`<span>${/neige/.test(x.ic || '') ? 'Neige' : 'Pluie'} ${fr(x.r.toFixed(1))}${NB}mm</span>` : ''}</p>` : ''}
      ${j.H.pas && html`<small class="mp-no">Prévision par pas de 3 heures ce jour-là.</small>`}<button type="button" class="mp-lk mp-c" onClick=${() => { setSoir(!soir); setHr(soir ? 12 : 16); }}>${soir ? 'Voir le matin' : 'Voir la fin de journée'}</button>`; };
  const Fiche = ({ L, niv, setNiv, jour, setJour, ouvre, versChutes, versCarte }) => { const c = K(), st = estSt(L), s = L.s, [hr, setHr] = useState(12), [soir, setSoir] = useState(false), j = journee(L, niv, jour), m = c.massif(L.la, L.lo), e = st ? etat(s) : null, t = trajet(L), z = altL(L, niv);
    const pg = st && !L.f && DS.ix ? ficheSite(L) : null, lien = L.f ? '#montagne-' + L.f.id : pg ? '#ville-' + pg.id : L.o ? '#ville-' + L.o.id : L.v ? '#ville-' + L.id : null, ouvrePage = ev => { const o = pg || L.o; if (o && !L.v && LX) { ev.preventDefault(); LX.commune(o).then(v => { LX.retiens(v); E.go('ville-' + v.id); }).catch(() => {}); } };
    const nv = st ? [['bas', L.bas], ['haut', L.haut]].map(([k, a]) => ({ k, a, j: ok(a) ? journee(L, k, jour) : null })) : null, ecart = j.H && j.H.src === 'point' && ok(j.H.z) && ok(z) && (st || Math.abs(j.H.z - z) > 60) ? j.H : null, sl = auSol(L, 'haut'), rlv = st ? releve(L) : null, esV = z => { const x = ok(z) ? estime(L, z) : null; if (x && x.v != null && rlv && z >= rlv.z && x.v < rlv.v) return '—'; return x && x.att ? '…' : x && x.v != null ? (x.v ? '≈ ' : '') + cmV(x.v) : '—'; };
    const D = (l, v, x) => html`<div><dt>${l}</dt><dd>${v}${x ? html`<small>${x}</small>` : ''}</dd></div>`;
    return html`<div class="mp-ph mp-phf"><p class="mp-ey">${[!st && typN(L), massN(L)].filter(Boolean).join(' · ')}</p><p class="mp-dis">${L.n}</p><small>${[t && t.ici ? 'Ton lieu de départ' : trTxt(L, true), st ? [s.ab, s.as].filter(ok).map(mT).join(' – ') : mT(L.z)].filter(Boolean).join(' · ')}</small>${L.sansF ? '' : html`<${Coeur} L=${L} s=${24}/>`}</div>
      <${Jours} jour=${jour} choisir=${setJour}/>
      ${nv && nv.some(x => ok(x.a)) ? html`<div class="mp-seg mp-nivs" role="group" aria-label="Altitude de la prévision">${nv.map(x => html`<button type="button" aria-pressed=${niv === x.k} disabled=${!ok(x.a)} onClick=${() => setNiv(x.k)}><${Ciel} n=${x.j && x.j.H && (x.j.H.H[12] || x.j.H.H[13] || {}).ic} s=${28}/><span>${x.k === 'bas' ? 'Bas' : 'Haut'} · ${mT(x.a)}<small>${x.j && x.j.t12 != null ? `${fr(x.j.t12)}° à midi` : '—'}</small></span></button>`)}</div>` : ''}
      <div class="mp-ca mp-pad"><div class="mp-be"><b>${j.att ? 'Lecture de la prévision…' : j.cr && j.cr[1] - j.cr[0] >= 1 ? `Soleil de ${j.cr[0]}${NB}h à ${j.cr[1]}${NB}h` : j.dur != null ? (j.dur < .5 ? 'Ciel couvert' : `${hSo(j.dur, jour)}${NB}h de soleil`) : 'Ensoleillement non disponible'}</b><small>${j.dur != null && j.cr ? `${hSo(j.dur, jour)}${NB}h au total` : ''}</small></div>
        ${j.H ? html`<${Graphe} key=${L.id + jour + niv} j=${j} jour=${jour} hr=${hr} setHr=${setHr} soir=${soir} setSoir=${setSoir}/>` : j.att ? html`<div class="mp-sq2" aria-busy="true"></div>` : html`<p class="mp-g">Prévision heure par heure non disponible pour ce lieu ce jour-là.</p>`}
        ${j.div && html`<small class="mp-no">La carte, calculée ${K().SO ? `le ${dC(K().SO.t0)} à ${paris(Date.parse(String(K().SO.t0).replace(/T(\d\d)Z$/, 'T$1:00Z'))).h}${NB}h` : 'hier'}, donnait ${hSo(j.carte, jour)}${NB}h de soleil. La prévision heure par heure est plus récente.</small>`}
        ${ecart && html`<small class="mp-no">Prévision calculée ${ecart.o.id === L.id ? '' : `à ${ecart.o.n}, `}à ${mT(ecart.z)}${st ? ', le point du site le plus proche de cette altitude' : ''}.</small>`}
        <div class="mp-be mp-ln"><span>Neige sur la journée</span><strong>${j.nei === undefined ? '…' : plusV(j.nei)}</strong></div>${j.g != null && html`<div class="mp-be"><span>Rafales de 9 à 17${NB}h</span><strong>${j.g}${NB}km/h</strong></div>`}
        ${lien && html`<a class="mp-lk mp-c" href=${lien} onClick=${ouvrePage}>Toutes les prévisions de ${L.n}${I('dr', 16)}</a>`}</div>
      ${st ? html`<${Titre} t="Le domaine aujourd’hui" d=${s.rl && e !== 'nc' ? html`<small>${quand(Date.parse(s.rl))}</small>` : ''}/><div class="mp-ca mp-pad"><div class="mp-be"><span>Pistes ouvertes</span><strong>${e === 'ferme' ? 'Station fermée' : ouv(s) && s.po != null && s.pt ? `${s.po} / ${s.pt}` : e === 'ouvert' ? 'Ouverte' : 'À confirmer'}</strong></div>
          ${ouv(s) && pct(s) != null ? html`<div class="mp-pg"><i style=${`width:${pct(s) * 100}%`}></i></div>` : ''}
          ${(() => { const pv = ouv(s) && s.pv && s.pv.some(v => v && v[1]) ? s.pv : null, pT = s.pT && s.pT.some(ok) ? s.pT : null; return pv || pT ? html`<div class="mp-cp">${NIV.map(([n, co], i) => { const o = pv && pv[i] && pv[i][1] ? pv[i][0] ?? 0 : null, tt = pv && pv[i] && pv[i][1] ? pv[i][1] : pT ? pT[i] : null; return html`<div><small><i style=${`background:${co}`}></i>${n}</small><b>${!tt ? '—' : o != null ? `${o}/${tt}` : tt}</b></div>`; })}</div>` : ''; })()}
          <dl class="mp-dl">${rlv && (e === 'nc' || !ok(s.nh)) ? D('Neige mesurée', cmV(rlv.v), `à ${mT(rlv.z)}, ${quandC(rlv.t)}`) : ''}${D('Neige en bas', e !== 'nc' && ok(s.nb) ? cmV(s.nb) : esV(L.bas), ok(s.ab) ? mT(s.ab) : '')}${sl.q === 'poste' ? D('Neige mesurée', cmV(sl.v), `poste à ${mT(sl.z)}`) : D('Neige en haut', e !== 'nc' && ok(s.nh) ? cmV(s.nh) : esV(L.haut), ok(s.as) ? mT(s.as) : '')}${D('Remontées', s.ro != null && s.rt && ouv(s) ? `${s.ro} / ${s.rt}` : ok(s.rT) ? `${s.rT}` : '—', s.ro != null && s.rt && ouv(s) ? 'ouvertes' : ok(s.rT) ? 'au total' : '')}${D('Dernière chute', s.dc && e !== 'nc' ? dC(s.dc) : '—', '')}${ok(s.km) || ok(s.kmr) ? D('Domaine', `${ok(s.km) ? s.km : s.kmr}${NB}km`, ok(s.km) ? (ok(s.kmr) && s.kmr > s.km ? `${s.kmr} km avec le domaine relié` : 'de pistes') : 'domaine relié entier') : ''}</dl>
          ${e === 'nc' ? html`<small class="mp-al">Pas de bulletin de moins de 48${NB}h : on ne sait pas si les remontées tournent, vérifie sur son site. ${rlv ? 'La neige, elle, est mesurée par Météo-France' : 'La neige, elle, est estimée'}${rlv ? ` : ${rlv.v}${NB}cm à ${mT(rlv.z)}` : ' (≈) par la carte'}.</small>` : e === 'inconnu' ? html`<small class="mp-al">La station ne publie pas ses pistes ouvertes : vérifie sur son site.</small>` : ''}
          <small class="mp-no">— Donnée non publiée. ${e !== 'nc' ? MAJ1(srcH(s)) + ', via ' : 'D’après '}<a href=${s.u || 'https://skiradar.fr'} target="_blank" rel="noopener">skiradar.fr</a>. Le bulletin officiel de la station fait foi.</small>
          <div class="mp-2l">${s.so && html`<a class="mp-lk" href=${s.so} target="_blank" rel="noopener">Site de la station${I('lien', 15)}</a>`}<a class="mp-lk" href=${s.u || 'https://skiradar.fr'} target="_blank" rel="noopener">Fiche skiradar.fr${I('lien', 15)}</a></div></div>`
      : html`<${Titre} t="Neige au sol" /><div class="mp-ca mp-pad"><div class="mp-be"><span>${sl.q === 'mesure' ? `Mesurée à ${mT(sl.z)}` : `Estimée à ${mT(L.z)}`}</span><strong>${sl.att ? '…' : (sl.q === 'estime' && sl.v ? '≈ ' : '') + cmV(sl.v)}</strong></div><small class="mp-no">${sl.q === 'mesure' ? `Station Météo-France ${sl.nom}, ${quand(sl.t)}.` : 'D’après la carte de la neige : bulletins Météo-France des massifs et modèles. Pas une mesure sur place.'}</small></div>`}
      ${L.but && html`<${Titre} t="À pied"/><div class="mp-ca mp-pad"><div class="mp-be"><span>Distance à l’aller</span><strong>≈ ${dPied(L.but.m)}</strong></div><div class="mp-be"><span>${L.but.up < 30 && L.but.dn >= 30 ? 'Descente à l’aller' : 'Montée'}</span><strong>${L.but.up < 30 && L.but.dn < 30 ? 'Presque à plat' : `≈ ${m10(L.but.up >= 30 ? L.but.up : L.but.dn)}${NB}m`}</strong></div><div class="mp-be"><span>Départ, sur la route</span><strong>${mT(m10(L.but.z))}</strong></div>
        <small class="mp-no">Calculé par les sentiers d’OpenStreetMap. Ce n’est pas un itinéraire à suivre : l’état du sentier, sa difficulté et la place pour se garer restent à vérifier.${+jour.slice(5, 7) >= 11 || +jour.slice(5, 7) <= 4 ? ' L’hiver, la route du départ peut être fermée et le sentier enneigé.' : ''}${L.type === 'refuge' ? ' Refuge ou cabane : souvent fermé ou non gardé hors saison.' : ''}</small>
        <a class="mp-lk mp-c" href=${`https://cartes.gouv.fr/explorer-les-cartes?c=${L.lo},${L.la}&z=15&l=GEOGRAPHICALGRIDSYSTEMS.MAPS$GEOPORTAIL:OGC:WMTS(1;1;1;0)&permalink=yes`} target="_blank" rel="noopener">Préparer sur la carte IGN${I('lien', 15)}</a></div>`}
      <${Titre} t="Risque d’avalanche"/><div class="mp-ca mp-pad">${m ? html`<${CarteAv} m=${m}/><div class="mp-2l"><button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'bra', c: m.c })}>Détail du massif</button>${lienBra}</div>` : html`<p class="mp-g">Pas de bulletin d’avalanche pour ce secteur.</p>${lienBra}`}</div>
      <button type="button" class="mp-b2" onClick=${versChutes}>${I('chute', 19)}Neige à venir ici</button><button type="button" class="mp-b2" onClick=${versCarte}>${I('carte', 19)}Voir sur la carte</button>`; };

  const Comparer = ({ ids, jour, setJour, ouvre }) => { const A = ids.map(lieu).filter(Boolean), J = A.map(L => journee(L, 'haut', jour)), T = A.map(L => trajet(L) || {}); if (A.length < 2) return html`<p class="mp-vide">Choisis au moins deux lieux.</p>`;
    // la différence la plus parlante, seulement entre des valeurs connues ; à égalité, on le dit
    const [a, b] = [0, 1], ds = J[a].dur != null && J[b].dur != null ? hSo(J[a].dur, jour) - hSo(J[b].dur, jour) : null, dt = T[a].min && T[b].min ? T[a].min - T[b].min : null, dn = J[a].nei != null && J[b].nei != null ? J[a].nei - J[b].nei : null;
    const g = ds ? (ds > 0 ? a : b) : dn && Math.abs(dn) >= 3 ? (dn > 0 ? a : b) : dt ? (dt < 0 ? a : b) : null, r = g === a ? b : a, gros = g == null ? 'Conditions très proches' : ds ? `${Math.abs(ds)}${NB}h de soleil en plus` : dn && Math.abs(dn) >= 3 ? `${Math.abs(dn)}${NB}cm de neige en plus` : `${dMin(Math.abs(dt))} de route en moins`, rte = !ds && !(dn && Math.abs(dn) >= 3);
    const dr = dt == null || g == null ? null : g === a ? dt : -dt, sous = g == null ? `${A[a].n} et ${A[b].n}` : rte ? `${ds === 0 ? 'même durée de soleil, ' : ''}par rapport à ${A[r].n}` : `${dr == null ? '' : dr === 0 ? 'même temps de route' : dr > 0 ? `${dMin(dr)} de route supplémentaire` : `${dMin(-dr)} de route en moins`}${dr == null ? '' : ', '}par rapport à ${A[r].n}`;
    const R = (n, f, th) => html`<tr><th scope="row">${n}</th>${A.map((L, i) => th ? html`<th scope="col">${f(L, i)}</th>` : html`<td>${f(L, i)}</td>`)}</tr>`, st = A.some(estSt);
    return html`<${Jours} jour=${jour} choisir=${setJour}/><div class="mp-ph"><p class="mp-ey">${g == null ? jNom(jour) : A[g].n}</p><p class="mp-dis">${gros}</p><small>${MAJ1(sous)}</small></div>
      <${Titre} t="Les conditions" d=${html`<button type="button" class="mp-lk" onClick=${() => ouvre(null, { t: 'choix' })}>Modifier</button>`}/>
      <div class="mp-ca mp-tw"><table class="mp-tb"><tbody>${R('Lieu', L => html`<button type="button" class="mp-lk" onClick=${() => ouvre(L.id)}>${L.n}</button>`, true)}${R('Altitude', L => mT(altL(L, 'haut')))}${R('Trajet', (L, i) => T[i].min ? dMin(T[i].min) : T[i].ici ? 'sur place' : T[i].att ? '…' : `${Math.round(T[i].km)}${NB}km à vol d’oiseau`)}${R('Soleil', (L, i) => J[i].att ? '…' : J[i].dur == null ? '—' : `${hSo(J[i].dur, jour)}${NB}h`)}${R('Créneau', (L, i) => J[i].cr ? `${J[i].cr[0]} – ${J[i].cr[1]}${NB}h` : '—')}${R('À midi', (L, i) => J[i].t12 == null ? '—' : `${fr(J[i].t12)}°`)}${R('Rafales', (L, i) => J[i].g == null ? '—' : `${J[i].g}${NB}km/h`)}${R('Neige prévue', (L, i) => plusV(J[i].nei))}</tbody></table></div>
      ${st ? html`<${Titre} t="Ouvertures aujourd’hui"/><div class="mp-ca mp-tw"><table class="mp-tb"><tbody>${R('Pistes', L => !estSt(L) ? 'sans objet' : etat(L.s) === 'ferme' ? 'Fermée' : ouv(L.s) && L.s.po != null && L.s.pt ? `${L.s.po}/${L.s.pt}` : 'À confirmer')}${R('Neige haut / bas', L => { if (!estSt(L)) return '—'; const h = nhH(L.s), ab = auSol(L, 'bas'), b2 = ab.v == null ? '—' : `${ab.q === 'estime' && ab.v ? '≈ ' : ''}${ab.v}`; return h == null && b2 === '—' ? '—' : `${h ?? '—'} / ${b2}${NB}cm`; })}${R('Relevé', L => estSt(L) && etat(L.s) !== 'nc' ? quand(Date.parse(L.s.rl)) : '—')}</tbody></table></div><small class="mp-no">Observé au dernier bulletin : l’ouverture peut changer le jour de ta sortie.</small>` : ''}
      ${A.map((L, i) => html`<button type="button" class=${i ? 'mp-b2' : 'mp-bt'} onClick=${() => ouvre(L.id)}>Voir ${L.n}</button>`)}`; };
  const Choix = ({ V, ids, valide }) => { const [S, setS] = useState(ids), [q, setQ] = useState(''), res = useCherche(q), P = q.trim().length >= 2 ? res.L.filter(L => estSt(L) || L.type === 'col' || L.type === 'sommet').slice(0, 12) : uneF([...ids.map(lieu), ...stPres(V).slice(0, 14).map(x => x.L)]);
    return html`<${Champ} q=${q} setQ=${setQ} ph="Ajouter une station, un col…"/><p class="mp-meta"><span>Garde deux ou trois lieux</span><strong>${S.length} / 3</strong></p><div class="mp-ca">${P.map(L => { const on = S.includes(L.id); return html`<button type="button" class="mp-op" aria-pressed=${on} disabled=${!on && S.length >= 3} onClick=${() => setS(on ? S.filter(x => x !== L.id) : [...S, L.id])}><span class="mp-col"><strong>${L.n}</strong><small>${[TYPN[L.type], massN(L), mT(altL(L, 'haut'))].filter(Boolean).join(' · ')}</small></span>${on ? I('ok', 20) : ''}</button>`; })}</div>
      <div class="mp-act"><button type="button" class="mp-bt" disabled=${S.length < 2} onClick=${() => valide(S)}>${S.length < 2 ? 'Choisis au moins deux lieux' : `Comparer les ${S.length} lieux`}</button></div>`; };

  // ---------- recherche : stations d'abord, puis communes, villages, cols et sommets, chacun avec son type et son altitude ----------
  const Champ = ({ q, setQ, ph, fo }) => { return html`<label class="mp-q">${I('loupe', 20)}<input data-f=${fo ? '1' : undefined} type="search" enterkeyhint="search" autocomplete="off" placeholder=${ph} aria-label=${ph} value=${q} onInput=${e => setQ(e.target.value)}/></label>`; };
  const CHM = new Map();
  function useCherche(q) { const [, up] = useState(0), sq = slg(q); useEffect(() => { index(); if (LX && LX.pays) LX.pays(); }, []);
    useEffect(() => { if (!LX || sq.length < 3) return; let v = true; LX.hameaux(sq).then(() => v && up(x => x + 1)).catch(() => {}); return () => { v = false; }; }, [sq]);
    if (sq.length < 2) return { L: [], att: false }; const V = lieuV(), pres = o => V ? dkm(V.la, V.lo, o.la, o.lo) : 0, note = (n, al) => { const t = [n, ...(al || [])].map(slg); let b = 9; for (const x of t) { if (!x) continue; b = Math.min(b, x === sq ? 0 : x.startsWith(sq) ? 1 : ('-' + x).includes('-' + sq) ? 2 : 9); } return b; };
    const o = [], vu = new Set(); for (const s of K().S) { const n = note(s.n, [s.co, s.dr]); if (n > 2) continue; o.push([slg(s.n).includes(sq) ? (n < 2 ? n - 1.2 : 1.5) : n + .6, 0, pres(s), lieuS(s)]); vu.add(s.id); }
    if (LX && DS.ix) for (const x of LX.liste()) { if (x.cache) continue; const e = x.s; if (!e) continue; const n = e === sq ? 0 : e.startsWith(sq) ? 1 : ('-' + e).includes('-' + sq) ? 2 : x.hk && x.hk.startsWith(sq) ? 1 : 9; if (n > 2) continue; o.push([n, x.k === 'c' ? (x.h ? 2 : 1) : x.ty === 'station' ? 1 : x.ty === 'col' ? 3 : 4, pres(x), x]); }
    o.sort((a, b) => a[0] - b[0] || (a[1] === 0 ? 0 : 1) - (b[1] === 0 ? 0 : 1) || a[2] - b[2]); const L = [], ids = new Set(); for (const x of o.slice(0, 60)) { const l = x[3].k ? lieuP(x[3]) : x[3]; if (ids.has(l.id)) continue; ids.add(l.id); L.push(l); if (L.length >= 14) break; }
    return { L, att: !DS.ix }; }
  const Opt = ({ L, f }) => html`<button type="button" class="mp-op" onClick=${() => f(L.id)}><span class="mp-ty">${TYPN[L.type]}</span><span class="mp-col"><strong>${L.n}</strong><small>${[estSt(L) ? [L.s.ab, L.s.as].filter(ok).map(mT).join(' – ') : mT(L.z), massN(L) || (L.o && LX && LX.dep(L.o.dep)) || ''].filter(Boolean).join(' · ')}</small></span>${I('dr', 17)}</button>`;
  const Chercher = ({ V, f, prem }) => { const [q, setQ] = useState(prem.q || ''), R = useCherche(q), P = uneF([...listeFav(), V, ...stPres(V).slice(0, 8).map(x => x.L)]); prem.q = q;
    return html`<${Champ} q=${q} setQ=${setQ} ph="Station, commune, col ou sommet" fo=${true}/>${slg(q).length < 2 ? html`<p class="mp-meta"><span>Près de toi et favoris</span></p><div class="mp-ca">${P.slice(0, 12).map(L => html`<${Opt} key=${L.id} L=${L} f=${f}/>`)}</div>` : html`<div class="mp-ca" aria-live="polite">${R.L.map(L => html`<${Opt} key=${L.id} L=${L} f=${f}/>`)}${!R.L.length && html`<p class="mp-vide">${R.att ? 'Lecture de la liste des lieux…' : 'Aucun lieu de ce nom. Essaie sans article, ou avec le nom de la commune.'}</p>`}</div>`}`; };

  // ---------- annuaire des 315 stations : recherche, région, tris ----------
  const Annuaire = ({ m0, jour, sel, ouvre, V, prem }) => { const c = K(), [m, setM0] = useState(prem.m ?? (m0 || '')), [t, setT0] = useState(prem.tr || (m0 ? 'pistes' : 'pistes')), [q, setQ0] = useState(prem.q || ''), [n, setN] = useState(25), setM = x => { prem.m = x; setM0(x); setN(25); }, setT = x => { prem.tr = x; setT0(x); setN(25); }, setQ = x => { prem.q = x; setQ0(x); }, sq = slg(q);
    let L = c.S.filter(s => !m || s.m === m); if (sq.length >= 2) L = c.S.filter(s => ('-' + slg(`${s.n} ${s.co || ''} ${s.dr || ''} ${MASSIF[s.m] || ''}`)).includes('-' + sq)); else L = c.uniq(L);
    const TRI = [['pistes', 'Pistes ouvertes', 'ouv'], ['neige', 'Neige en haut', 'neige'], ['fraiche', 'Neige à venir', 'avenir'], ['soleil', `Soleil ${jNom(jour)}`, 'soleil'], ...(V ? [['pres', 'Plus proches', 'ouv']] : []), ['nom', 'A à Z', 'ouv']], cc = (TRI.find(x => x[0] === t) || TRI[0])[2];
    const val = { pistes: s => ouv(s) ? 1000 + (s.po || 0) : etat(s) === 'ferme' ? 1 : 0, neige: s => nhH(s) ?? -1, fraiche: s => cum(lieuS(s), 'haut', jour) ?? -1, soleil: s => soleil(lieuS(s), 'haut', jour) ?? -1, pres: s => -dkm(V ? V.la : 0, V ? V.lo : 0, s.la, s.lo), nom: () => 0 }[t] || (() => 0);
    const W = L.map(s => [val(s), s]).sort((a, b) => b[0] - a[0] || a[1].n.localeCompare(b[1].n)).map(x => x[1]);
    return html`<${Champ} q=${q} setQ=${setQ} ph="Chercher une station"/><div class="mp-fl" role="group" aria-label="Massif"><button type="button" aria-pressed=${!m} onClick=${() => setM('')}>France</button>${Object.entries(MASSIF).map(([k, x]) => html`<button type="button" aria-pressed=${m === k} onClick=${() => setM(k)}>${x}</button>`)}</div>
      <label class="mp-tri">Trier par <select value=${t} onChange=${e => setT(e.target.value)}>${TRI.map(([k, x]) => html`<option value=${k} selected=${k === t}>${x}</option>`)}</select></label><p class="mp-meta"><span>${W.length} station${W.length > 1 ? 's' : ''}${sq.length < 2 && c.S.filter(s => !m || s.m === m).length > W.length ? `, domaines reliés comptés une fois (${c.S.filter(s => !m || s.m === m).length} en tout)` : ''}</span></p>
      <div class="mp-ca">${W.length ? html`<ul class="mp-ul">${W.slice(0, n).map(s => html`<${LigneA} key=${s.id} L=${lieuS(s)} couche=${cc} jour=${jour} sel=${sel} ouvre=${ouvre} reg=${!m}/>`)}</ul>` : html`<p class="mp-vide">Aucune station de ce nom parmi les ${c.S.length}.</p>`}${W.length > n && html`<button type="button" class="mp-pl" onClick=${() => setN(n + 50)}>Voir plus (${W.length - n})${I('bas', 18)}</button>`}</div>
      <small class="mp-sk">Bulletins relayés par <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a>, chaque fiche renvoie vers la sienne.</small>`; };
  // dans l'annuaire, pas de temps de route (il faudrait le demander pour chaque station)
  const LigneA = ({ L, couche, jour, sel, ouvre, reg }) => { const x = valC(L, couche, jour), n = K().autres(L.s); return html`<li class=${'mp-li' + (sel === L.id ? ' mp-sel' : '')}><${Coeur} L=${L} s=${21}/><button type="button" class="mp-lib" onClick=${() => ouvre(L.id)}><span class="mp-col"><strong>${L.n}${n > 0 ? html` <em>et ${n} autre${n > 1 ? 's' : ''}</em>` : ''}</strong><small>${reg ? html`<span>${MASSIF[L.s.m] || ''}</span><i>·</i>` : ''}<span>${x.s}</span></small></span><span class=${'mp-pv' + (x.v === '—' ? ' mp-pn' : x.c ? ' mp-p-' + x.c : '')}>${x.v}</span>${I('dr', 16, 'mp-ch')}</button></li>`; };
  const Massifs = ({ choisi, f }) => { const R = {}; for (const m of (K().BR || { massifs: [] }).massifs) (R[m.reg || 'Autres'] = R[m.reg || 'Autres'] || []).push(m);
    return html`${Object.keys(R).sort().map(k => html`<${Titre} t=${k}/><div class="mp-ca">${R[k].sort((a, b) => (b.rmax || 0) - (a.rmax || 0) || a.n.localeCompare(b.n)).map(m => html`<button type="button" class="mp-op" aria-pressed=${choisi === m.c} onClick=${() => f(m.c)}>${M.Av && html`<${M.Av} r=${m.rmax} s=${28}/>`}<span class="mp-col"><strong>${m.n}</strong><small>${m.r2 && m.alt ? `${m.r1} sous ${mT(m.alt)}, ${m.r2} au-dessus` : m.rmax ? M.AVN[m.rmax].toLowerCase() : 'pas de bulletin'}</small></span>${choisi === m.c ? I('ok', 19) : I('dr', 17)}</button>`)}</div>`)}<small class="mp-no">1 faible · 2 limité · 3 marqué · 4 fort · 5 très fort (échelle européenne).</small>${lienBra}`; };
  const Mer = ({ jour, ouvre }) => { const A = auDessus(jour); return html`<p class="mp-g">Grisaille dans les vallées, soleil plus haut. Altitude approchée du dessus des nuages, d’après AROME (Météo-France), le satellite pour l’heure en cours et les bulletins d’avalanche.</p><div class="mp-ca">${A.map(({ f, e }) => html`<button type="button" class="mp-op" onClick=${() => ouvre(f.sk.id)}><span dangerouslySetInnerHTML=${{ __html: M.merSvg(f, e.z, 64, 46) }}/><span class="mp-col"><strong>${f.n}</strong><small>${e.z <= f.z[2] + 50 ? html`soleil sur les pistes, nuages sous <b>${M.m100(e.z)}</b>` : e.z >= f.z[0] - 50 ? html`gris sur le domaine, nuages jusqu’à <b>${M.m100(e.z)}</b>` : html`soleil au-dessus de <b>${M.m100(e.z)}</b>, gris en bas`}</small><small>${M.merQuand(e)}</small></span>${I('dr', 17)}</button>`)}</div>`; };
  const LegendeV = ({ couche }) => { const c = K(), T = { neige: ['Le relief coloré montre l’épaisseur de neige estimée au sol, en centimètres : bulletins Météo-France dans les massifs, modèles ailleurs.', 'Les chiffres posés sur la carte sont les hauteurs que les stations publient, en haut des pistes. Une fois la carte agrandie, les losanges sont des hauteurs mesurées par Météo-France, à l’altitude du capteur.'], ouv: ['Les pourcentages donnent la part des pistes ouvertes au dernier bulletin de chaque station. Le fond reste la neige au sol.', 'Un point gris : pas de bulletin de moins de 48 heures. Ça ne veut pas dire que la station est fermée.'], avenir: ['La couleur montre la neige qui doit tomber, cumulée depuis maintenant jusqu’au soir du jour choisi. Ce n’est pas la hauteur au sol : ni tassement ni fonte.', 'Les chiffres donnent ce cumul en haut des pistes. Au-delà de trois jours, retiens la tendance.'], soleil: ['Du gris au jaune, la couleur montre la part de la journée au soleil, à l’altitude réelle de chaque point du relief. Une vallée grise sous des sommets jaunes : c’est une mer de nuages.', 'Les chiffres donnent les heures de soleil en haut des pistes.'] }[couche];
    return html`<div class="mp-ca mp-pad mp-tx">${T.map(t => html`<p>${t}</p>`)}<p>${matchMedia('(hover:none)').matches ? 'Appuie longuement sur la carte pour lire la valeur d’un point. Pince pour agrandir ; en plein écran, un seul doigt suffit pour te déplacer.' : 'Survole la carte pour lire la valeur d’un point. Ctrl + molette pour agrandir.'}</p></div><small class="mp-no">${credits(couche)}</small>`; };
  const srcMod = L => { const nm = x => x.nom.replace(/^(DWD|ECMWF) /, '').replace(/ [\d,]+ ?(km|°)$/, ''), dw = L.filter(x => /^DWD /.test(x.nom)).map(nm), ec = L.filter(x => /^ECMWF /.test(x.nom)).map(x => nm(x) + ' (ECMWF)'), a = L.filter(x => !/^(DWD|ECMWF) /.test(x.nom)).map(x => x.nom); return [...a, dw.length ? dw.join(', ') + ' (DWD)' : '', ...ec].filter(Boolean).join(' ; '); };
  const credits = couche => { const { CF, AV, SO } = K(), s = couche === 'soleil' && SO ? SO.src : couche === 'avenir' && AV ? AV.src : CF ? CF.src : null; return `Carte : ${s ? srcMod(s) + ' ; ' : ''}relief Mapzen (Terrain Tiles). Stations : skiradar.fr. Prévisions : Météo-France, ECMWF.`; };
  // ====================================================================== 6. Comprendre les données
  const Comprendre = ({ ouvert }) => { const { MOK, VERIF, MGS, CF, AV, S } = K(), MO = DS.MO, [n, setN] = useState(-1);
    const Q = [['D’où viennent l’ouverture des pistes et les hauteurs de neige ?', 'Ce sont les chiffres que chaque station publie elle-même (son bulletin neige, ou sa déclaration à l’Association nationale des maires des stations de montagne), relevés et datés par le site skiradar.fr, qui les partage librement. Le bulletin officiel de la station fait foi : un chiffre peut avoir changé depuis le relevé.'],
      ['Pourquoi « pas de bulletin récent » ?', 'Quand une station n’a rien publié depuis plus de 48 heures (souvent avant son ouverture, ou si elle ne publie pas de bulletin en ligne), on ne sait pas si elle est ouverte : on ne l’écrit pas « fermée ». Vérifie sur son site.'],
      ['Les kilomètres de pistes ouverts ?', 'Les stations publient le nombre de pistes ouvertes, par couleur, mais presque jamais les kilomètres ouverts. On donne donc la longueur totale du domaine (déclarée par la station, ou mesurée sur OpenStreetMap) et le nombre de pistes ouvertes.'],
      ['La couleur de la carte, c’est une mesure ?', 'Non : c’est une estimation. Dans les massifs, elle part de l’enneigement décrit par altitude dans les bulletins d’avalanche de Météo-France ; ailleurs, des modèles météo du service allemand DWD (ICON-D2, mailles de 2 km, et ICON-EU, 6,5 km). Les modèles lissent le relief : un fond de vallée et un sommet se mélangent dans une même maille. Les chiffres posés sur la carte, eux, viennent des stations ; une fois la carte agrandie, les losanges sont des hauteurs mesurées par Météo-France.'],
      ['« Neige à venir » : d’où vient la carte ?', `C’est la neige qui doit TOMBER, cumulée depuis maintenant jusqu’au soir du jour choisi (pas la hauteur au sol : ni tassement ni fonte). Jusqu’à 48${NB}h, le modèle ICON-D2 du service allemand DWD (mailles de 2,2${NB}km), et ICON-EU (6,5${NB}km) pour les Pyrénées et la Corse ; ensuite le modèle européen IFS (ECMWF), celui que prennent aussi les chiffres des stations. Les modèles lissent le relief : on reprend donc leur pluie et leur limite pluie-neige, et on calcule la neige à l’altitude réelle de chaque point de la carte (environ 340${NB}m), avec environ 1${NB}cm de neige par millimètre d’eau vers −3${NB}°C (moins près de 0${NB}°C, plus par grand froid). Au-delà de 3 jours, les quantités et la limite pluie-neige deviennent incertaines : prends-les comme une tendance.`],
      ['Les hauteurs mesurées (losanges) sont-elles fiables ?', `Elles viennent des stations automatiques de Météo-France (et du SLF en Suisse) : un capteur mesure la neige en un seul point, à l’altitude de la station. Elles sont en général justes à quelques centimètres près et concordent avec les bulletins d’avalanche, mais un point ne représente pas toute une pente (vent, ombre, forêt), et à basse altitude un capteur peut afficher quelques centimètres qui n’existent pas. On n’affiche donc jamais 0 cm, et on écarte une mesure invraisemblable plutôt que de montrer un chiffre faux : de la neige en bas alors qu’une station plus haute n’en a pas, une valeur isolée à basse altitude, un saut brutal, ou un chiffre très loin du bulletin du massif. ${MO ? `Aujourd’hui : ${MOK.length} mesures affichées, ${VERIF.zero} à 0 cm non affichées${VERIF.ecart.length ? `, ${VERIF.ecart.length} écartée${VERIF.ecart.length > 1 ? 's' : ''} (${VERIF.ecart.map(x => `${x.m.n} : ${x.r}`).join(' ; ')})` : ', aucune écartée'}.` : 'Mesures indisponibles pour le moment.'}`],
      ['Neige en haut, neige en bas ?', 'Les stations donnent la hauteur de neige sur les pistes en haut et en bas du domaine, damage et neige de culture compris. La neige naturelle hors piste est souvent plus faible en bas : les pages des stations suivies l’estiment à part.'],
      ['« Soleil » : d’où vient la carte ?', `Ce sont les heures de soleil prévues dans la journée, à l’altitude réelle de chaque point de la carte (environ 340${NB}m). Demain : le modèle ICON-D2 du service allemand DWD (mailles de 2,2${NB}km), et ICON-EU (6,5${NB}km) pour les Pyrénées et la Corse ; les trois jours suivants : ICON-EU ; ensuite : le modèle européen IFS (ECMWF). On part du rayonnement solaire prévu au sol, comparé à celui d’un ciel bien clair, comme pour les prévisions des villes. Pour la mer de nuages, le relief sert de sonde : autour de chaque point, les mailles des modèles sont à des altitudes différentes, et on regarde à partir de quelle altitude le soleil revient. Fiabilité : à un ou deux jours, une mer de nuages bien installée est en général bien vue, mais l’altitude de son sommet peut se tromper de 200 à 300${NB}m, et un brouillard peu épais qui se lève plus tôt ou plus tard que prévu change vite le nombre d’heures en vallée. Au-delà de 4 jours, retiens la tendance : le modèle IFS (ECMWF) est trop grossier pour bien voir une mer de nuages. L’ombre des montagnes (versants nord en hiver) n’est pas comptée.`],
      ['Qu’est-ce qu’une mer de nuages ?', 'Par temps calme en hiver, l’air froid et humide reste coincé dans les vallées : une couche de nuages bas (grisaille, brouillard) s’y installe, avec grand soleil au-dessus. Les stations dont le haut dépasse le sommet de cette couche ont du soleil. On le repère avec le modèle AROME de Météo-France, le satellite pour l’heure en cours et les bulletins d’avalanche.'],
      ['Et la Suisse, la Belgique, le Québec ?', 'Cette page couvre d’abord les massifs français. La carte de la neige montre déjà la Suisse romande et le nord de l’Italie ; les stations suisses et québécoises viendront quand on aura une source ouverte et fiable de leurs bulletins. La page Enneigement donne déjà les hauteurs mesurées en Suisse (SLF) et au Québec.'],
      ['Comment lire la météo « en bas » et « en haut » d’une station ?', `Pour toutes les stations dont on connaît l’altitude du bas et du haut des pistes (environ 275 sur ${S.length || 315}), Embellie calcule une prévision à chaque altitude (AROME, puis IFS). Le soleil est lu sur la carte, aux points du relief situés à la même altitude tout autour. Pour les autres stations, la neige à venir est lue sur la carte de la même façon ; les températures et le vent viennent du point de prévision du site le plus proche de cette altitude, toujours nommé. Quand aucun point ne convient, on affiche un tiret.`],
      ['D’où viennent les temps de route ?', 'Du service public de calcul d’itinéraire de l’IGN (BD TOPO®), depuis le centre de ta commune. Ils ne tiennent compte ni de la circulation, ni de la neige, ni des cols fermés l’hiver. Pour un sommet, le trajet s’arrête au bout de la route. Quand l’itinéraire n’est pas connu, on donne la distance à vol d’oiseau, sans la convertir en minutes.']];
    const S0 = html`<p>Stations de ski (ouverture, pistes par couleur, remontées, hauteurs de neige déclarées, domaine skiable) : <a href="https://skiradar.fr" target="_blank" rel="noopener">skiradar.fr</a>, d’après les bulletins publiés par les stations, l’ANMSM, le registre STRMTG des remontées mécaniques et OpenStreetMap (© contributeurs OpenStreetMap, ODbL). Carte de la neige : épaisseur estimée par les modèles ICON-D2 et ICON-EU du Deutscher Wetterdienst (DWD, CC BY 4.0)${CF && CF.src && CF.src[1] ? `, run du ${dC(CF.src[1].run)} à ${+String(CF.src[1].run).slice(11, 13)}${NB}h UTC` : ''} ; relief : Terrain Tiles (Mapzen, AWS). Hauteurs mesurées et bulletins d’estimation du risque d’avalanche : Météo-France (Licence Ouverte) ; SLF (CC BY 4.0). Prévisions des stations suivies : Météo-France (AROME) et IFS (ECMWF). Neige à venir sur la carte : DWD (ICON-D2, ICON-EU, CC BY 4.0) et IFS (ECMWF, données ouvertes CC BY 4.0)${AV ? `, calcul du ${dC(AV.t0.slice(0, 10))} à ${+String(AV.t0).slice(11, 13)}${NB}h UTC` : ''}. Risque d’avalanche : lis toujours le <a href="https://meteofrance.com/meteo-montagne" target="_blank" rel="noopener">bulletin officiel</a> avant une sortie hors piste.</p>`;
    const ico = ['cabine', 'info', 'mont', 'carte', 'chute', 'flocon', 'flocon', 'soleil', 'soleil', 'monde', 'mont', 'auto'], T = [...Q.map((x, i) => [x[0], x[1], ico[i] || 'info']), ['Sources, licences et mises à jour', html`${S0}<p>Bulletins des stations : relus toutes les 10 minutes environ. Prévisions : à chaque nouveau calcul de Météo-France, plusieurs fois par jour. Cartes de neige et de soleil : quatre fois par jour, vers 5${NB}h, 11${NB}h, 17${NB}h et 22${NB}h. Bulletins d’avalanche : une fois par jour, vers 16${NB}h. Temps de route : IGN, BD TOPO® (Licence Ouverte).</p><p><a href="#sources">Toutes les sources du site</a></p>`, 'sync']];
    return html`<section id="mp-aide"><${Titre} t="Comprendre les données"/><div class="mp-ca">${T.map(([t, x, ic], i) => html`<details class="mp-de" key=${i}><summary>${I(ic, 18)}<b>${t.replace(/ ([?:])/g, NB + '$1')}</b>${I('bas', 18)}</summary><div class="mp-dc mp-tx">${typeof x === 'string' ? html`<p>${x}</p>` : x}</div></details>`)}</div></section>`; };
  // ====================================================================== la page
  let RETOUR = 0; addEventListener('popstate', () => { RETOUR = Date.now(); });
  const pousse = n => { try { History.prototype.pushState.call(history, Object.assign({}, history.state, { mp: n }), '', location.href); } catch (e) { /* historique indisponible : le volet reste fermable par sa croix */ } };
  const useOrdi = () => { const q = '(min-width:960px)', [o, setO] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => setO(m.matches); m.addEventListener ? m.addEventListener('change', f) : m.addListener(f); return () => m.removeEventListener ? m.removeEventListener('change', f) : m.removeListener(f); }, []); return o; };

  function Volet({ titre, prof, cle, ordi, retour, ferme, children }) { const r = useRef(null), Y = useRef({}), av = useRef(null), h = useRef(null);
    useEffect(() => { const d = r.current; if (!d) return; av.current = document.activeElement; if (d.open) d.close(); if (ordi) d.show(); else d.showModal(); if (!ordi) document.documentElement.classList.add('mp-fige');
      const k = e => { if (e.key === 'Escape' && ordi && !e.defaultPrevented) { e.preventDefault(); retourR.current(); } }; document.addEventListener('keydown', k);
      return () => { document.removeEventListener('keydown', k); document.documentElement.classList.remove('mp-fige'); if (d.open) d.close(); const a = av.current; if (a && a.isConnected && a.focus) a.focus({ preventScroll: true }); }; }, [ordi]);
    const retourR = useRef(retour); retourR.current = retour;
    // chaque volet garde sa position de lecture : au retour de la fiche, le comparateur est là où on l'avait laissé
    useEffect(() => { const d = r.current; if (!d) return; d.scrollTop = Y.current[prof + cle] || 0; Object.keys(Y.current).forEach(k => { if (parseInt(k) > prof) delete Y.current[k]; }); const q = d.querySelector('input[data-f]') || h.current; if (q) q.focus({ preventScroll: true }); }, [prof, cle]);
    return html`<dialog class=${'mp-vo' + (ordi ? ' mp-voo' : '')} ref=${r} aria-label=${titre} onCancel=${e => { e.preventDefault(); retour(); }} onClick=${e => { if (e.target === r.current && !ordi) ferme(); }} onScroll=${e => { if (e.target === r.current) Y.current[prof + cle] = r.current.scrollTop; }}><div class="mp-vi"><div class="mp-vt">${prof > 1 && html`<button type="button" class="mp-ro2" aria-label="Retour" onClick=${retour}>${I('ret', 19)}</button>`}<h2 tabindex="-1" ref=${h}>${titre}</h2><button type="button" class="mp-ro2" aria-label="Fermer" onClick=${ferme}>${I('x', 19)}</button></div><div class="mp-vc">${children}</div></div></dialog>`; }

  return function Montagne() {
    const [, up] = useState(0), ordi = useOrdi(), e0 = MEMO.et || {}, api = useRef(null), V = lieuV();
    const [couche, setCouche] = useState(e0.couche || 'neige'), [jour0, setJour0] = useState(e0.jour && e0.jour >= auj() ? e0.jour : plusJ(auj(), 1)), [sel, setSel] = useState(e0.sel || null), [cons, setCons] = useState(e0.cons || null), [niv, setNiv] = useState(e0.niv || 'haut');
    const [gr, setGr] = useState(e0.gr || 0), [tout, setTout] = useState(!!e0.tout), [act, setAct] = useState(e0.act || 'soleil'), [max, setMax] = useState(e0.max || 90), [eff, setEff] = useState(e0.eff || 'balade'), [mC, setMC] = useState(e0.mC || null), [dep, setDep] = useState(e0.dep || 0);
    const [pile, setPile0] = useState(() => { const n = history.state && history.state.mp; return n && MEMO.pile.length === n ? MEMO.pile : []; }), pR = useRef(pile), setPile = p => { pR.current = p; MEMO.pile = p; setPile0(p); };
    // jour partagé : s'il n'a plus de prévision (minuit passé, calcul en retard), le jour disponible le plus proche
    const k = K(), dispo = k.JOURS.filter(j => k.iAV(j) >= 0 || k.iSO(j) >= 0), jour = !dispo.length || dispo.includes(jour0) ? jour0 : jour0 < dispo[0] ? dispo[0] : dispo[dispo.length - 1], setJour = j => setJour0(j);
    MEMO.et = { couche, jour, sel, cons, niv, gr, tout, act, max, eff, mC, dep };
    useEffect(() => { css(); const f = () => up(x => x + 1); ABO.add(f); addEventListener('emb-favoris', dis); chargeTout(); document.body.classList.add('mtp'); const sr = history.scrollRestoration; try { history.scrollRestoration = 'manual'; } catch (e) { /* vieux navigateur */ }
      if (Date.now() - RETOUR < 1500 && MEMO.y) { const y = MEMO.y; requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(0, y))); } else scrollTo(0, 0);
      const s = () => { MEMO.y = scrollY; }; setTimeout(() => addEventListener('scroll', s, { passive: true }), 400);
      const mn = setInterval(() => { if (!document.hidden) { chargeTout(); f(); } }, 6e4), vis = () => { if (!document.hidden) { chargeTout(); f(); } }; document.addEventListener('visibilitychange', vis);
      return () => { ABO.delete(f); removeEventListener('emb-favoris', dis); document.body.classList.remove('mtp'); document.documentElement.classList.remove('mp-fige'); removeEventListener('scroll', s); clearInterval(mn); document.removeEventListener('visibilitychange', vis); try { history.scrollRestoration = sr; } catch (e) { /* idem */ } }; }, []);
    // favoris hors des stations suivies : l'index des lieux est lu une fois, seulement s'il y en a
    useEffect(() => { if (favV().some(id => /^p/.test(id)) && gr === 2) index(); }, [gr]);
    // ---------- volets et bouton retour : chaque volet ouvert est un pas dans l'historique, le retour du téléphone ferme le dernier ----------
    useEffect(() => { const f = e => { const n = (e.state && e.state.mp) || 0; if (n < pR.current.length) setPile(pR.current.slice(0, n)); }; addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
    const empile = p => { const n = [...pR.current, p]; setPile(n); pousse(n.length); }, retour = () => { if (!pR.current.length) return; const n = pR.current.length - 1, h = history.state && history.state.mp; setPile(pR.current.slice(0, n)); if (h) history.back(); };
    const fermeTout = garde => { const p = pR.current, n = garde ? p.filter(x => x.t === 'plein').length && p[0].t === 'plein' ? 1 : 0 : 0, d = p.length - n; if (!d) return; setPile(p.slice(0, n)); if (history.state && history.state.mp) history.go(-d); };
    const surLieu = (id, force) => { const L = lieu(id); if (!L) return; setSel(L.id); setCons(L.id); setMC(null); setNiv('haut'); const p = pR.current, h = p[p.length - 1]; if (api.current && api.current.montre) api.current.montre(L);
      if (h && h.t === 'lieu' && (ordi || h.id === L.id) && !force) { setPile([...p.slice(0, -1), { t: 'lieu', id: L.id }]); return; } empile({ t: 'lieu', id: L.id }); };
    const ouvre = (id, p) => { if (id) surLieu(id, true); else empile(p); };
    const plein = pile.some(x => x.t === 'plein'), setPlein = on => { if (on) empile({ t: 'plein' }); else fermeTout(); };
    const saute = (id, doux) => { fermeTout(); setTimeout(() => { const e = document.getElementById(id); if (!e) return; const r = e.getBoundingClientRect(); if (doux && r.top >= 0) return; const calme = matchMedia('(prefers-reduced-motion:reduce)').matches; scrollTo({ top: Math.max(0, r.top + scrollY - (ordi ? 84 : 10)), behavior: calme ? 'auto' : 'smooth' }); }, 60); };
    const versCouche = c => { setCouche(c); if (!ordi) saute('mp-haut'); else fermeTout(); };
    // la loupe de l'en-tête ouvre la recherche de cette page (stations d'abord) ; ailleurs sur le site, rien ne change
    useEffect(() => { const i = document.querySelector('.top .find input'), f = document.querySelector('.top .find'); if (!i || !f) return; const lib = i.getAttribute('aria-label'); i.readOnly = true; i.setAttribute('aria-label', 'Chercher une station, une commune, un col ou un sommet'); let t0 = 0;
      const o = e => { e.preventDefault(); e.stopPropagation(); i.blur(); if (Date.now() - t0 < 500) return; t0 = Date.now(); const p = pR.current; if (!p.length || p[p.length - 1].t !== 'cherche') empile({ t: 'cherche' }); };
      i.addEventListener('focus', o); f.addEventListener('click', o, true); return () => { i.readOnly = false; i.setAttribute('aria-label', lib || ''); i.removeEventListener('focus', o); f.removeEventListener('click', o, true); }; }, []);
    // lieu consulté : le dernier ouvert, sinon ta commune si elle est en montagne ; sinon rien (jamais un lieu choisi à ta place)
    const C = (cons && lieu(cons)) || (V && (DS.SK === undefined || couvert(V)) ? V : null), mas = mC && k.BR ? k.BR.massifs.find(m => m.c === mC) : C ? k.massif(C.la, C.lo) : null;
    const choisit = (id, but) => { const L = lieu(id); if (!L) return; if (but === 'neige') { setCons(L.id); setSel(L.id); setMC(null); setNiv('haut'); setDep(0); if (api.current && api.current.montre) api.current.montre(L); saute('mp-chutes'); } else surLieu(L.id, true); };
    const P = pile[pile.length - 1], vol = P && P.t !== 'plein' ? P : null, prof = pile.filter(x => x.t !== 'plein').length;
    const VT = vol && { lieu: () => { const L = lieu(vol.id); return L ? ['Météo en montagne', html`<${Fiche} key=${L.id} L=${L} niv=${estSt(L) ? niv : 'haut'} setNiv=${setNiv} jour=${jour} setJour=${setJour} ouvre=${ouvre} versChutes=${() => { setCons(L.id); setDep(0); saute('mp-chutes'); }} versCarte=${() => { fermeTout(true); if (!ordi) setTimeout(() => scrollTo({ top: 0, behavior: 'smooth' }), 60); setTimeout(() => api.current && api.current.montre && api.current.montre(L), 80); }}/>`] : ['Lieu', html`<p class="mp-vide">Ce lieu n’est plus disponible.</p>`]; },
      compare: () => ['Comparer les destinations', html`<${Comparer} ids=${vol.ids} jour=${jour} setJour=${setJour} ouvre=${ouvre}/>`],
      choix: () => { const c = pile[pile.length - 2] || { ids: [] }; return ['Choisir 2 ou 3 lieux', html`<${Choix} V=${V} ids=${c.ids || []} valide=${S => { const p = pR.current; setPile([...p.slice(0, -2), { t: 'compare', ids: S }]); if (history.state && history.state.mp) history.back(); }}/>`]; },
      cherche: () => ['Rechercher', html`<${Chercher} V=${V} prem=${vol} f=${id => choisit(id, vol.but)}/>`], annuaire: () => [vol.m ? MASSIF[vol.m] : 'Toutes les stations', html`<${Annuaire} m0=${vol.m} prem=${vol} jour=${jour} sel=${sel} ouvre=${ouvre} V=${V}/>`],
      massifs: () => ['Choisir un massif', html`<${Massifs} choisi=${mas && mas.c} f=${c => { setMC(c); saute('mp-risque'); }}/>`], bra: () => { const m = k.BR && k.BR.massifs.find(m => m.c === vol.c); return [m ? m.n : 'Avalanche', m && M.AvMassif ? html`<div class="mtn mp-bra"><${M.AvMassif} m=${m}/></div>` : html`${m ? html`<${CarteAv} m=${m} det=${true}/>` : ''}${lienBra}`]; },
      mer: () => ['Au-dessus des nuages', html`<${Mer} jour=${jour} ouvre=${ouvre}/>`], legende: () => [COUCHES.find(x => x[0] === couche)[1], html`<${LegendeV} couche=${couche}/>`] }[vol.t]();
    return html`<main class=${'mp' + (plein ? ' mp-plein' : '')} id="mp-haut"><h1 class="mp-sr">Montagne et ski : neige, stations ouvertes et soleil</h1>
      <section class="mp-gau" aria-label="Carte de la montagne"><${Carte} couche=${couche} setCouche=${setCouche} jour=${jour} setJour=${setJour} sel=${sel} surLieu=${surLieu} plein=${plein} setPlein=${setPlein} api=${api} ordi=${ordi} ouvre=${p => empile(p)}/></section>
      <div class="mp-flx">
        <${Autour} V=${V} couche=${couche} jour=${jour} sel=${sel} ouvre=${ouvre} gr=${gr} setGr=${setGr} tout=${tout} setTout=${setTout} saute=${saute}/>
        <${Sorties} V=${V} couche=${couche} jour=${jour} setJour=${setJour} act=${act} setAct=${setAct} max=${max} setMax=${setMax} eff=${eff} setEff=${setEff} ouvre=${ouvre} versCouche=${versCouche}/>
        <${Chutes} L=${C} niv=${C && estSt(C) ? niv : 'haut'} jour=${couche === 'avenir' ? jour : null} dep=${dep} setDep=${setDep} ouvre=${ouvre} versJour=${j => { if (j) setJour(j); versCouche('avenir'); }}/>
        <${Risque} m=${mas} choisi=${!!C} ouvre=${ouvre}/>
        <${Explorer} ouvre=${ouvre}/>
        <${Comprendre}/>
        <div class="mp-fin"><button type="button" class="mp-b2" onClick=${() => saute('mp-haut')}>${I('carte', 19)}Retour à la carte</button></div>
      </div>
      ${VT && html`<${Volet} titre=${VT[0]} prof=${prof} cle=${vol.t + (vol.id || '')} ordi=${ordi} retour=${retour} ferme=${() => fermeTout(true)}>${VT[1]}</${Volet}>`}</main>`; };
};
