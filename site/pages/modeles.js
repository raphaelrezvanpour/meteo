// Page Cartes des modèles (#modeles) : la prévision brute d'AROME (pression au niveau de la mer en couleur, limite pluie-neige, pluie et neige au rendu de l'accueil, géopotentiel 500 hPa, température 850 hPa…),
const imgX = () => { const i = new Image(); i.crossOrigin = 'anonymous'; return i; };   // les données peuvent venir d'un autre domaine (miroir embellie.lovable.app) : sans cela WebGL refuse les images
// toutes les 3 h de +0 à +48 h. Fonds raster webp + isolignes vectorielles (SVG) calculés par outils/cartes_modeles_rendu.py (branche modeles → d/modeles/arome/).
// Fond fixe : img/modeles-fond.json (côtes, frontières, départements, villes) et img/modeles-ombrage.webp (relief ombré).
(window.EMB_PAGES = window.EMB_PAGES || {}).modeles = E => {
  const { html, useEffect, useRef } = E;
  // comparaison : la même fabrique, appelée une 2e fois avec E.cmp = { mod, prec, p, tv, z } (2e carte, sans panneau ni lecture, pilotée par la 1re ; rien n'est gardé)
  const CMP = E.cmp || null;
  const NS = 'http://www.w3.org/2000/svg', MQ = matchMedia('(max-width: 900px)');
  // les modèles : dossier d/modeles/<id>/ ; un bouton n'est actif que si son index.json existe (sinon « bientôt »). Tous les modèles partagent la fenêtre,
  // les grilles et les noms de fichiers d'AROME ; leurs échéances peuvent être espacées (3 h, 6 h) ; flux_* (mouvement entre deux échéances) et fin_* facultatifs.
  const MODS = [['arome', 'AROME'], ['arpege', 'ARPEGE'], ['ifs', 'IFS (ECMWF)'], ['gfs', 'GFS'], ['icon', 'ICON']];
  const MODX = { arome: { source: 'Météo-France', licence: 'Données Météo-France (Licence Ouverte 2.0)', resolution: '2,5 km' }, arpege: { source: 'Météo-France', licence: 'Données Météo-France (Licence Ouverte 2.0)', resolution: '0,1°' },
    ifs: { source: 'CEPMMT', licence: 'Données ouvertes du CEPMMT (CC BY 4.0)', resolution: '0,25°' }, gfs: { source: 'NOAA', licence: 'Données NOAA (domaine public)', resolution: '0,25°' }, icon: { source: 'DWD', licence: 'Données DWD (CC BY 4.0)', resolution: '0,0625°' } };
  const DISPO = {};   // index.json de chaque modèle (null : pas de données), lu une fois par visite de la page
  // les cartes, dans l'ordre du menu. fonce : fond sombre (lignes claires) ; lignes : [clé du json, ton, suffixe] ; v : lecture au point (champs de val_<carte>_hXX.bin)
  // Pluie et neige (rendu de l'accueil) en classes franches (« cartes nettes ») : seuils en mm par heure ; chaque classe prend la couleur de la palette au milieu de la classe
  const PRB = [.1, .2, .5, 1, 2.5, 5, 10, 15, 25, 40, 60], PRX = t => Math.log(t / .06) / 6.9078, PRXC = PRB.map((b, i) => PRX(Math.sqrt(b * (PRB[i + 1] || 90))));
  // pluie en paliers nets, une couleur par classe PRB (mm/h) : la palette de l'accueil (carte.js : PL, 19/12 : couleurs d'origine, intensités étalées), prise au milieu de chaque classe.
  // Bleus et cyan jusqu'à 2,5 mm/h, jaune vers 5, orange vers 10, rouge corail vers 25, puis rouge et bordeaux. Avant (17/12) : vert dès 1 mm/h, jaune dès 2, orange dès 4.
  const PLC = ['#2C76B1', '#2E8DCA', '#42A9E1', '#70CCEE', '#C9E6C1', '#FFCD75', '#FEA35C', '#FC825C', '#EE544E', '#BE2A38', '#9B1B30'];
  const clx = (C, B) => { const T = B.slice(0, -1).map((b, i) => (b + B[i + 1]) / 2); return x => { let i = 0; while (i < T.length && x >= T[i]) i++; return C[i]; }; };
  const h3 = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16) / 255);
  const glc = (C, B) => { const T = B.slice(0, -1).map((b, i) => (b + B[i + 1]) / 2), v = c => `vec3(${h3(c).map(x => x.toFixed(4)).join(',')})`; return T.map(t => `if (x < ${t.toFixed(5)}) return ${v(C[T.indexOf(t)])};`).join(' ') + ` return ${v(C[C.length - 1])};`; };
  const PL = PRB.map((b, i) => [[b * (i ? 1.0001 : 1), PLC[i]], [PRB[i + 1] || 90, PLC[i]]]).flat();
  // limite pluie-neige (paliers de 200 m) : du violet (au ras du sol) au rouge (très haut), lisible d'un coup d'œil ; pression : bleus et violets (dépressions) -> jaunes et orangés (anticyclones)
  const LPN = [[0, '#3A1C7A'], [300, '#3F33B8'], [600, '#2F5FE0'], [900, '#2E8BEA'], [1200, '#2DB7E0'], [1500, '#34CDB0'], [1800, '#5BCF72'], [2100, '#A6D84E'], [2400, '#EAD94A'], [2700, '#F6B13C'], [3000, '#F27A36'], [3300, '#E04436'], [3600, '#B5243F']];
  const PMER = [[970, '#3B1E73'], [980, '#4A3AA8'], [990, '#3F67D0'], [1000, '#3E95DA'], [1007, '#5CC0D2'], [1013, '#8ED6B0'], [1018, '#CFE08A'], [1023, '#F2D36A'], [1028, '#F4AE55'], [1034, '#EE8448'], [1041, '#D65A40'], [1048, '#A8344A']];
  // palettes communes du site (window.EMB_PAL de carte.js) : température par 1 °C (−20 à 40 °C, aussi la masse d'air 850 hPa ; 19/12 : avant par 2 °C), vent et rafales par 10 km/h ;
  // isotherme 0 °C : la palette de la limite pluie-neige (mêmes couleurs aux mêmes altitudes), prolongée jusqu'à 4 400 m
  const TPAL = EMB_PAL.pts(EMB_PAL.t), VPAL = EMB_PAL.pts(EMB_PAL.v), ISO0 = LPN.concat([[4000, '#8A1A4A'], [4400, '#62164F']]);
  const ALT = [[0, '#E8EEF8'], [300, '#B9C8F0'], [600, '#8EA6E8'], [1000, '#6E86D8'], [1500, '#5E9AC8'], [2000, '#6CB89A'], [2500, '#B8C860'], [3000, '#E2B04A'], [3500, '#E07A3A'], [4000, '#C04A4A']];
  const f1 = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toFixed(d).replace('.', ','), mm = x => f1(Math.max(0, x)) + ' mm', DIR = d => ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const hPa = x => f1(1000 + x) + ' hPa', m100 = x => (Math.round(x / 10) * 10).toLocaleString('fr-FR') + ' m';
  const sg = n => (n < 0 ? '−' : '') + Math.abs(n), CH10 = [x => sg(Math.round(x / 10)), x => x / 10], CHM = [x => String(Math.max(0, Math.round(x / 100) * 100)), x => x];   // chiffres sur la carte : [texte, valeur dans l'unité de la palette] depuis la 1re valeur au point
  // Nuages : deux rendus calculés ici (initNeb) à partir des champs bruts d'AROME (ciel_hXX : couverture basse, moyenne, haute), sur fond sombre uni.
  // « etages » : chaque étage dans sa couleur ; « total » : couverture totale (recouvrement aléatoire des trois étages) en niveaux de gris, paliers de 10 %, façon Météociel.
  // Rendu retenu : NEBT (l'autre reste disponible pour comparer : localStorage emb-modeles-nebt = "total" ou "etages").
  const NEBC = [['Bas', '#F2F5F8'], ['Moyens', '#4F9BEA'], ['Hauts', '#D77BE0']], tot3 = x => 100 * (1 - (1 - x[0] / 100) * (1 - x[1] / 100) * (1 - x[2] / 100));
  const NEBV = {
    etages: { t: 'Nuages', s: 'Couverture des nuages bas (blanc), moyens (bleu) et hauts (violet) : plus la teinte est franche, plus le ciel est couvert à cet étage', fonce: 1, trait: 1, lignes: [], neb: 0,
      couches: NEBC.map(([t, c]) => [t, `linear-gradient(90deg,#1B2B38,${c})`]), note: 'Bas : jusqu’à 2\u00A0000 m environ · moyens : de 2\u00A0000 à 6\u00A0000 m · hauts : au-delà (cirrus). Les nuages bas sont dessinés par-dessus les autres.',
      v: x => [['Couverture totale', Math.round(tot3(x)) + ' %'], ['nuages bas', Math.round(x[0]) + ' %'], ['moyens', Math.round(x[1]) + ' %'], ['hauts', Math.round(x[2]) + ' %']] },
    total: { t: 'Nuages', s: 'Couverture nuageuse totale (nuages bas, moyens et hauts réunis), par paliers de 10 % : sombre = ciel clair, blanc = ciel couvert', fonce: 1, trait: 1, lignes: [], neb: 1,
      gr: [[0, '#1B2B38'], [100, '#F4F6F8']], pas: 10, u: '%', tk: [0, 25, 50, 75, 100], note: 'Les voiles d’altitude comptent comme des nuages.',
      v: x => [['Couverture totale', Math.round(tot3(x)) + ' %'], ['nuages bas', Math.round(x[0]) + ' %'], ['moyens', Math.round(x[1]) + ' %'], ['hauts', Math.round(x[2]) + ' %']] } };
  const NEBT = (() => { try { const v = JSON.parse(localStorage.getItem('emb-modeles-nebt')); return NEBV[v] ? v : 'etages'; } catch { return 'etages'; } })();
  // neige au sol et neige fraîche : une couleur par palier (0,5 · 1 · 2 · 3 · 5 · 10 · 20 · 50 · 100 · 200 cm), la même que outils/cartes_modeles_rendu.py (NSB, NSC)
  // classes franches des cartes de neige (maquette « cartes nettes ») : une teinte bien distincte par classe, du cyan pâle (1 cm) au blanc (200 cm et plus) ; CLF : fond (pas de neige)
  // cumul en classes franches (maquette « cartes nettes ») : seuils en mm, une couleur bien distincte par classe. Toute l'eau réunie (pluie, neige fondue, grésil),
  // sur la seule échelle de la pluie : la neige a sa carte à part, Cumul de neige (décision de Raph du 16/12 : comme Météociel, au lieu d'un mélange illisible)
  // 20/12 (Raph) : palette de la carte Pluie et neige, adoucie, 11 classes ; bleus de plus en plus clairs jusqu'à 30 mm (quantités ordinaires), couleurs chaudes au-delà
  const CUMB = [.5, 1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200], CUMC = ['#1E4A78', '#245C90', '#2B6FA8', '#2D81BD', '#2F93D2', '#3EA4DE', '#4DB6EA', '#70CCEE', '#93E3F2', '#C9E6C0', '#FFE98F', '#FFCE76', '#FFB25C', '#FB6F5C', '#E0393F', '#9B1B30', '#C77DFF'];
  // cumul de neige (cm) : paliers 1 · 2 · 5 · 10 · 20 · 30 · 50 · 75 · 100 cm, blanc bleuté → bleu ciel → bleu → violet → magenta ; jusqu'à 50 cm, les couleurs
  // de Neige au sol aux mêmes paliers (NCL, classes 1 à 50 cm de cartes_modeles_rendu.py), puis deux magentas. Rien sous 1 cm (le fond).
  // 20/12 (Raph) : adoucie, bleu glacier → bleu → indigo → mauve → presque blanc (fini le magenta et l'orangé vifs)
  const NCL = ['#C6F1FF', '#8FD9FF', '#5BB8F5', '#3E93E6', '#4F74D9', '#6A5FD0', '#8657C4', '#A65BB8', '#C27BC4', '#DDA8DC', '#F4E6F4'];
  const CNB = [1, 2, 5, 10, 20, 30, 50, 75, 100], CNC = NCL.slice(0, 9), NCB = Math.max(CUMB.length, CNB.length);
  // cm de neige par mm d'eau selon la température (table d'app.js, la même que cartes_modeles_rendu.py : CMM)
  const CMM = t => { const X = [-15, -8, -3, 0, 1], Y = [1.5, 1.25, 1, .75, .6]; if (t <= X[0]) return Y[0]; for (let i = 1; i < X.length; i++) if (t <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (t - X[i - 1]) / (X[i] - X[i - 1]); return Y[Y.length - 1]; };
  const CLF = '#1B2B38';
  // orages (CAPE, classes 250 · 500 · 750 · 1 000 · 1 500 · 2 000 · 2 500 · 3 000 · 4 000 J/kg) : une teinte franche par classe, du bleu (air peu instable) au magenta ;
  // couleurs rangées par seuil (les classes viennent de l'index du rendu)
  const ORC = { 100: '#3C6FC0', 250: '#2FA9CF', 500: '#3CC48E', 750: '#9AD84A', 1000: '#EEDD3C', 1500: '#F7A833', 2000: '#EE6A2E', 2500: '#D93445', 3000: '#B0207A', 4000: '#E07BE0' };
  const CLSC = { neigesol: () => NCL, neigefr: () => NCL, orages: B => B.map(b => ORC[b] || '#E07BE0') }, TKS = { orages: [250, 500, 1000, 2000, 3000] };   // TKS : chiffres montrés sous la légende (sinon : un par classe)   // TKS : chiffres montrés sous la légende (sinon : un par classe)
  // courant-jet : paliers de 20 km/h dès 100 km/h (dessous : le fond sombre), couleurs franches du bleu au mauve clair
  const JETC = ['#2B5FC9', '#2C7FD2', '#2E9BD6', '#30B0C4', '#33C2A8', '#5ECB80', '#8BD45A', '#BDD84C', '#F0D43E', '#F2B73A', '#F39A35', '#EB7037', '#E2463A', '#CD3459', '#B8237A', '#D06EBD', '#E9B8FF'];
  const JETG = [[0, CLF], [100, CLF]].concat(JETC.flatMap((c, i) => [[100 + 20 * i + .001, c], [120 + 20 * i, c]]));
  const NSOL = (() => { const b = [.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 300], c = ['#3F86C0', '#5FB4EA', '#8FD6FA', '#C4ECFF', '#FFFFFF', '#ECEFFF', '#DAD3FA', '#C4B6F0', '#A994E0', '#8E76CC'];
    return c.flatMap((x, i) => [[b[i] * (i ? 1.0001 : 1), x], [b[i + 1], x]]); })(), VNEI = 'radial-gradient(ellipse at 70% 75%,#C4B6F0 0 14%,#FFFFFF 24%,#8FD6FA 34%,#3F86C0 44%,#1B2B38 58%)', cmn = x => x < 5 ? '0 cm' : x < 100 ? f1(x / 10) + ' cm' : Math.round(x / 10) + ' cm';
  const cmv = c => c < 1 ? f1(Math.max(.1, c)) + ' cm' : Math.round(c) + ' cm';   // cm de neige du cumul (x en cm)
  const pal = (B, C) => B.flatMap((b, i) => [[b * (i ? 1.0001 : 1), C[i]], [B[i + 1] || b * 1.5, C[i]]]);   // une couleur par classe (paliers nets)
  const PARS0 = {
    // cu : carte cumulée depuis l'heure de départ (1 : toute l'eau, en mm ; 2 : la neige, en cm), dessinée ici à partir des pcum_hXX ; val : fichier des valeurs au point
    cumul: { t: 'Cumul de précipitations', s: 'Toute l’eau qui tombe à partir de maintenant (l’heure de départ du curseur) : pluie, neige fondue et grésil réunis', cu: 1, depuis: 'Cumul', fonce: 1, lignes: [], gr: pal(CUMB, CUMC), log: 1, u: 'mm', tk: [.5, 2, 5, 10, 20, 50, 100, 200],
      note: 'Neige et grésil comptés en eau fondue. La neige en cm : carte Neige à venir.',
      v: x => [['Cumul', mm(x[0] / 10)]].concat(x[2] >= .5 ? [['dont neige', `${mm(x[2] / 10)} ≈ ${cmv(x[3] / 10)}`]] : [], x[4] >= .5 ? [['dont grésil', mm(x[4] / 10)]] : []) },
    cumneige: { t: 'Neige à venir', s: 'Toute la neige qui tombera entre maintenant et l’heure choisie', cu: 2, carte: 'cumul', val: 'cumul', depuis: 'Neige', fonce: 1, lignes: [], u: 'cm',
      gr: [[0, CLF], [1, CLF]].concat(CNC.flatMap((c, i) => [[i + 1.0001, c], [i + 2, c]])), log: 0, lg0: 1, tk: CNB.map((_, i) => i + 1), tkf: i => String(CNB[i - 1]), cls: CNB,   // légende : une case égale par palier, comme Neige au sol
      note: 'Neige en eau des modèles convertie selon la température : de 0,6 cm par mm vers 0 °C à 1,5 cm par mm à −15 °C. Rien de dessiné sous 1 cm.',
      v: x => [['Neige', x[2] < .5 ? '0 cm' : cmv(x[3] / 10)]].concat(x[2] >= .5 ? [['', `(${mm(x[2] / 10)} d’eau)`]] : []) },   // ligne sans nom : suite de la ligne du dessus
    precip: { t: 'Pluie et neige', s: 'Précipitations de l’heure écoulée, par type', fonce: 1, lignes: [], gr: PL, log: 1, u: 'mm/h', tk: [.1, 1, 2.5, 10, 25],
      types: [['Neige', 'linear-gradient(90deg,#7F50F5,#B7A2FF,#FFFFFF)'], ['Grésil', 'linear-gradient(90deg,#C87A2E,#FFC977)'], ['Pluie sur sol gelé', '#FF3D7F']], note: 'Pluie sur sol gelé : pluie par température à 2 m sous 0 °C, risque de verglas.',
      v: x => [['Précip. de l’heure', mm(x[0] / 10)], ['dont neige', mm(x[1] / 10)], ['grésil', mm(x[2] / 10)], ['pluie sur sol gelé', mm(x[3] / 10)]] },
    t2m: { t: 'Température', s: 'Température de l’air à 2 m, par paliers de 1 °C, ramenée au relief réel', lignes: [], champ: { c: 't2m', fin: 1, pas: 1, omb: 1, oa: .45, mer: .95 }, gr: TPAL, u: '°C', tk: [-20, -10, 0, 10, 20, 30, 40], ch: CH10,
      v: x => [['Température 2 m', f1(x[0] / 10) + ' °C']] },
    rafales: { fleches: 1, filD: 1, t: 'Rafales', s: 'Rafale maximale de l’heure, par paliers de 10 km/h ; filets animés : vent moyen à 10 m', lignes: [], champ: { c: 'rafales', fin: 1, pas: 10, omb: 1, flux: 1, mer: .95 }, gr: VPAL, u: 'km/h', tk: [0, 50, 70, 100, 150],
      note: 'Seuils du site : rafales fortes dès 50 km/h, vent fort dès 70 km/h, très fort dès 100 km/h.', ch: [x => String(Math.round(x)), x => x],
      v: x => [['Rafales', Math.round(x[0]) + ' km/h'], ['Vent moyen', Math.round(x[1]) + ' km/h'], ['Venant du', `${DIR(x[2])} (${Math.round(x[2])}°)`]] },
    nuages: NEBV[NEBT],
    neige: { t: 'Limite pluie-neige', s: 'Altitude de la limite pluie-neige, par paliers de 200 m ; hachures : relief au-dessus de la limite', lignes: [], champ: { c: 'lpn', pas: 200, hach: 1 }, gr: LPN, u: 'm', tk: [0, 1000, 2000, 3000], ch: CHM,
      hach: 'Relief au-dessus de la limite : la neige peut tenir au sol', note: 'Limite estimée : altitude où la température humide passe 1 °C (niveaux de pression d’AROME).', v: x => [['Limite pluie-neige', '≈ ' + m100(x[0])], ['Isotherme 0 °C', m100(x[1])], ['Neige de l’heure', mm(x[2] / 10)]] },
    neigesol: { vig: VNEI, t: 'Neige au sol', s: 'L’épaisseur de neige présente au sol, tassement et fonte compris', fonce: 1, lignes: [], gr: NSOL, log: 1, u: 'cm', tk: [1, 2, 5, 10, 20, 50, 100, 200],
      note: 'Neige tassée comprise. IFS (ECMWF) publie un équivalent en eau : épaisseur estimée avec la densité de la neige (300 kg/m³ si elle n’est pas donnée).', v: x => [['Neige au sol', cmn(x[0])], ['Neige en 24 h', cmn(x[1])]] },
    neigefr: { vig: VNEI, t: 'Neige en 24\u00A0h', s: 'La neige tombée dans les 24 h avant l’heure choisie', fonce: 1, lignes: [], gr: NSOL, log: 1, u: 'cm', tk: [1, 2, 5, 10, 20, 50, 100, 200],
      note: 'Neige en eau du modèle convertie selon la température : de 0,6 cm par mm vers 0 °C à 1,5 cm par mm à −15 °C. Avant 24 h d’échéance : depuis le début du run.', v: x => [['Neige en 24 h', cmn(x[0])], ['Neige au sol', cmn(x[1])]] },
    orages: { t: 'Orages', s: 'Énergie disponible pour les orages (CAPE)', fonce: 1, lignes: [], gr: [[50, '#2D5A8C'], [200, '#3FC0A0'], [500, '#E2D15C'], [1000, '#F29A43'], [2000, '#E04A3A'], [3000, '#B0207A']], u: 'J/kg', tk: [50, 500, 1000, 2000, 3000],
      note: 'En couleur dès 250 J/kg. Au-dessus de 500 J/kg, l’air peut nourrir des orages s’il se soulève.', v: x => [['CAPE', Math.round(x[0]) + ' J/kg']] },
    pmer: { t: 'Pression', s: 'Pression au niveau de la mer, isobares tous les 5 hPa', lignes: [['pmer', 'w', 5]], champ: { c: 'pmer' }, gr: PMER, u: 'hPa', tk: [980, 1000, 1020],
      v: x => [['Pression', hPa(x[0] / 10)]] },
    iso0: { t: 'Isotherme 0 °C', s: 'Altitude où la température passe 0 °C, par paliers de 200 m (couleurs de la limite pluie-neige)', lignes: [], champ: { c: 'iso0', pas: 200, omb: 1, mer: .95 }, gr: ISO0, u: 'm', tk: [0, 1000, 2000, 3000, 4000], ch: CHM,
      v: x => [['Isotherme 0 °C', m100(x[0])]] },
    z500: { t: 'Altitude 500 hPa', s: 'Géopotentiel 500 hPa, par paliers de 4 dam, et pression au sol', lignes: [['z500', 'd', 40, '', 0, 10], ['pmer', 'w', 5]], champ: { c: 'z500', pas: 4, omb: 1, mer: .9, div: 10 }, gr: [[500, '#2A1660'], [516, '#3A2E9C'], [528, '#2F5FC4'], [540, '#2E92D2'], [550, '#36BCC0'], [558, '#76CE96'], [566, '#E2D15C'], [574, '#F29A43'], [582, '#DE5A3C'], [594, '#9C2338']], u: 'dam', tk: [500, 520, 540, 560, 580, 594], ch: CH10,
      v: x => [['Géopotentiel 500', f1(x[0] / 10) + ' dam'], ['Pression', hPa(x[1] / 10)]] },
    t850: { t: 'Masse d’air 850 hPa', s: 'Température vers 1 500 m, par paliers de 1 °C, et pression au sol', lignes: [['t850', 'b', 0, '', 1], ['pmer', 'w', 5]], champ: { c: 't850', pas: 1, omb: 1, mer: .95 }, gr: TPAL, u: '°C', tk: [-20, -10, 0, 10, 20, 30, 40], ch: CH10,
      v: x => [['T 850 hPa', f1(x[0] / 10) + ' °C'], ['Pression', hPa(x[1] / 10)]] },
    jet: { vig: 'radial-gradient(120% 90% at 30% 70%,#F6C443 0 12%,#7FD36B 24%,#2F8FE0 46%,#16345E 72%,#0B1526)', t: 'Courant-jet', s: 'Vent vers 9 000 m d’altitude (300 hPa), en couleur dès 100 km/h par paliers de 20 km/h ; lignes : altitude du niveau 300 hPa ; filets : sens du vent', fonce: 1, filets: 1, fil: ['u300', 'v300', .12], filT: 'filets animés : vent à 300 hPa',
      lignes: [['z300', 'j', 8]], filN: 4200, champ: { c: 'vj', pas: 20, omb: 1, z0: 100 }, gr: JETG, lg0: 100, u: 'km/h', tk: [100, 200, 300, 400],
      note: 'Le courant-jet pousse les perturbations d’ouest en est ; les tempêtes se creusent souvent sous sa sortie, côté nord.',
      v: x => [['Vent à 300 hPa', Math.round(x[0]) + ' km/h'], ['Venant du', `${DIR(x[1])} (${Math.round(x[1])}°)`], ['Altitude 300 hPa', Math.round(x[2] / 10) * 10 + ' m']] } };
  // carte « ciel » de Pluie et neige (rendu de la carte Prévision ; la carte Nuages a son propre rendu, initNeb) : légende de la pluie (palette de carte.js, en mm/h), de la neige, du grésil et de la pluie sur sol gelé
  const CIEL = {
    precip: { s: 'Précipitations de l’heure écoulée, sous les nuages : le rendu de la carte de l’accueil', acc: 1, gr: [[.1, '#2B6FA8'], [.4, '#2F93D2'], [1, '#4DB6EA'], [2.5, '#93E3F2'], [5, '#FFE98F'], [10, '#FFB25C'], [25, '#FB6F5C'], [40, '#E0393F'], [60, '#9B1B30']], tk: [.1, 1, 2.5, 10, 25],
      types: [['Neige', 'linear-gradient(90deg,#F3BCD9,#F09ACB,#EA78B8,#DC4A9B,#B81F72)'], ['Grésil', 'radial-gradient(circle,#FFEFC7 .8px,transparent 1.2px) 0 0/4px 4px,linear-gradient(90deg,#C77A2E,#FFCC78)'], ['Pluie sur sol gelé', 'repeating-linear-gradient(135deg,#F5458F 0 2px,rgba(245,69,143,.3) 2px 5px)']],
      note: 'Pluie sur sol gelé : pluie par température à 2 m sous 0 °C, risque de verglas. Nuages et nuit comme sur la carte Prévision.' } };
  const LN = { w: 'isobares 5\u00A0hPa', d: { z500: 'isohypses 4\u00A0dam', lpn: 'limite tous les 500\u00A0m', iso0: 'courbes tous les 500\u00A0m' }, b: 'isotherme 0\u00A0°C', j: 'isohypses 8\u00A0dam' };   // j : isohypses claires sur fond sombre (courant-jet)
  // cartes rangées par familles (comme les rubriques de Météociel ou de Ventusky) : l'ordre des boutons suit cette liste, une étiquette par famille
  const FAM = [['pluie', 'Précipitations', ['precip', 'cumul', 'cumneige', 'neigefr', 'neigesol', 'neige', 'iso0']], ['temp', 'Température', ['t2m', 't850']],
    ['vent', 'Vent', ['rafales', 'jet']], ['ciel', 'Nuages et orages', ['nuages', 'orages']], ['alt', 'Pression et altitude', ['pmer', 'z500']]];
  const FAMDE = k => (FAM.find(f => f[2].includes(k)) || FAM[0])[0];
  try { localStorage.removeItem('emb-modeles-orga'); } catch { }   // ancien réglage des maquettes A/B (Raph a choisi B : famille d'abord)
  const TH = ['cumul', 'cumneige', 'precip', 't2m', 'rafales', 'nuages', 'neige', 'orages', 'pmer', 'iso0', 'z500', 't850'];   // toutes les vignettes sont fixes (outils/vignettes_modeles.py)
  const VILLES = [['Aucune', 0], ['Principales', 1], ['Plus', 2], ['Toutes', 3]];
  const lit = (k, d) => { try { const v = localStorage.getItem('emb-modeles-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const garde = (k, v) => { if (CMP) return; try { localStorage.setItem('emb-modeles-' + k, JSON.stringify(v)); } catch { } };
  const S = { p: lit('carte', 'precip'), t: null, v: lit('vitesse', 1), fil: lit('filets', false), leg: lit('legende', !matchMedia('(max-width: 900px)').matches), z: null, vil: null, play: 0, pt: null, chf: lit('chiffres', false), jn: true, filD: lit('filetsRafales', true), mod: lit('modele', 'arome'), zone: lit('zone', 'france'), fle: lit('fleches', false), tv: null, pv: null };   // gardé d'une visite de la page à l'autre
  if (CMP) Object.assign(S, { mod: CMP.mod, p: CMP.p, tv: CMP.tv, z: CMP.z ? { ...CMP.z } : null, vil: CMP.vil, chf: !!CMP.chf, leg: false, play: 0, fil: !CMP.prec && !!CMP.fil, filD: !CMP.prec && CMP.filD !== false, fle: !CMP.prec && !!CMP.fle, zone: CMP.prec ? 'france' : (CMP.zone || 'france') });   // 2e carte : même zone que la 1re (le run précédent n'existe qu'en vue France)
  const FMT = new Map(), paris = (iso, o) => { const k = JSON.stringify(o); let f = FMT.get(k); if (!f) FMT.set(k, f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o })); return f.format(new Date(iso)); };   // formats gardés : en créer un coûte cher (plusieurs fois par seconde pendant la lecture)
  const my = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI;
  const pad = h => String(h).padStart(2, '0');
  // run du modèle (IX.run, heure UTC) : court dans la vignette, comme les « Run 6h » de Météociel (« run 06 h », « run mer. 06 h » quand le run n'est pas du jour),
  // en entier au survol et sous le menu (« run de 06 h UTC (07 h à Paris) du mercredi 16 décembre »)
  const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], FJ = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }); let AUJ = [-1, ''];
  const auj = () => { const m = Math.floor(Date.now() / 6e4); if (m !== AUJ[0]) { const o = {}; for (const x of FJ.formatToParts(Date.now())) o[x.type] = x.value; AUJ = [m, `${o.year}-${o.month}-${o.day}`]; } return AUJ[1]; };   // date du jour à Paris, revue chaque minute
  const runC = iso => { const d = new Date(iso); return `run ${d.toISOString().slice(0, 10) !== auj() ? JS[d.getUTCDay()] + ' ' : ''}${pad(d.getUTCHours())} h`; };
  const runL = iso => `run de ${pad(new Date(iso).getUTCHours())} h UTC (${paris(iso, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris) du ${paris(iso, { weekday: 'long', day: 'numeric', month: 'long' })}`;

  // lissage (trois passes de moyenne glissante, rayon r) : la part de neige du cumul de neige (voir CUMW)
  function flou(a, nx, ny, r) { const t = new Float32Array(a.length), k = 1 / (2 * r + 1);
    for (let p = 0; p < 3; p++) {
      for (let y = 0; y < ny; y++) { const o = y * nx; let s = 0; for (let x = -r; x <= r; x++) s += a[o + Math.min(nx - 1, Math.max(0, x))];
        for (let x = 0; x < nx; x++) { t[o + x] = s * k; s += a[o + Math.min(nx - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < nx; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(ny - 1, Math.max(0, y)) * nx + x];
        for (let y = 0; y < ny; y++) { a[y * nx + x] = s * k; s += t[Math.min(ny - 1, y + r + 1) * nx + x] - t[Math.max(0, y - r) * nx + x]; } } }
    return a; }
  // ---- fil de calcul (worker) du cumul « depuis maintenant » (cartes Cumul de précipitations et Cumul de neige). Avant, la page additionnait et codait
  // ~350 000 points sur son propre fil à chaque échéance (≈ 130 ms sur mobile toutes les 0,6 s : la lecture sautait). Ici, à part : chargement et décodage
  // des pcum_hXX (et fin_t2m_hXX pour la neige), dans l'ordre des échéances ; cumul(n) = cumul(n-1) + intervalle n ; puis, pour chaque échéance, les deux
  // textures codées (cumul jusqu'à elle, intervalle qui finit à elle), un octet par point, envoyées à la page d'avance. Mêmes calculs qu'avant, au bit près.
  // Reçoit { init }, { mode: { nei, t0 } }, { pt } (lecture d'un point, pour les essais), { dec } (décodage fait par la page si OffscreenCanvas manque).
  // Ce code est envoyé tel quel au worker (avec CMM et flou) : il ne doit rien utiliser d'autre de ce fichier.
  const CUMW = () => {
    const LH = Math.log(401) / 255, DEC = Float32Array.from({ length: 256 }, (_, v) => (Math.exp(v * LH) - 1) / 4), p2 = h => String(h).padStart(2, '0');
    let B = null, M = null, NX = 0, NY = 0, RT2 = null, enV = 0, DMi = 0; const PC = new Map(), TC = new Map(), ATT = new Set(), ESS = new Map(), DM = new Map(), CQ = {};
    const PREC = h => { const i = B.E.indexOf(h); return i > 0 ? B.E[i - 1] : h - 1; };
    const PRE = t => { let r = B.E[0]; for (const h of B.E) { if (h <= t + 1e-6) r = h; else break; } return r; };
    // image -> octets (k par point) : décodée ici (createImageBitmap + OffscreenCanvas) ou, à défaut, par la page
    const litM = (u, k) => new Promise((ok, ko) => { const id = ++DMi; DM.set(id, [ok, ko]); postMessage({ dec: { id, u, k } }); });
    const lit = async (u, k) => { if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return litM(u, k);
      const r = await fetch(u); if (!r.ok) throw new Error(r.status); const bm = await createImageBitmap(await r.blob()), c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(bm, 0, 0); bm.close(); const d = x.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, a = new Uint8Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[k * i + j] = d[4 * i + j]; return { w: c.width, h: c.height, a }; };
    const tPret = h => !B.t2m || (TC.has(h) && (PREC(h) < B.E[0] || TC.has(PREC(h))));
    // fichiers encore à charger, dans l'ordre de la lecture (trois à la fois)
    const besoins = () => { const o = []; for (const h of B.E) { if (h < M.h1) continue; if (!PC.has(h)) o.push(['p' + h, `${B.base}pcum_h${p2(h)}.webp${B.vq}`, 3, r => { PC.set(h, r.a); NX = r.w; NY = r.h; }]);
      if (M.nei && B.t2m) for (const x of [PREC(h), h]) if (x >= B.E[0] && !TC.has(x)) o.push(['t' + x, `${B.base}fin_t2m_h${p2(x)}.webp${B.vq}`, 1, r => TC.set(x, r)]); } return o; };
    function pompe() { if (!M) return; for (const [cle, u, k, fin] of besoins()) { if (enV >= 3) break; if (ATT.has(cle)) continue; ATT.add(cle); enV++;
      lit(u, k).then(r => { if (!r) throw new Error('dec'); fin(r); ATT.delete(cle); enV--; avance(); pompe(); }, () => { enV--;
        if (k === 1) { TC.set(+cle.slice(1), null); ATT.delete(cle); avance(); pompe(); return; }   // pas de température : 1 cm par mm, comme avant
        const e = (ESS.get(cle) || 0) + 1; ESS.set(cle, e); if (e < 6) setTimeout(() => { ATT.delete(cle); pompe(); }, 2000 * e); }); } }   // pcum manquant : nouvel essai un peu plus tard
    const idxT = T => { if (T.w === NX && T.h === NY) return null; if (T.ix && T.ix.length === NX * NY) return T.ix;   // autre grille que pcum : point le plus proche
      const o = T.ix = new Int32Array(NX * NY); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) o[y * NX + x] = Math.min(T.h - 1, Math.floor((y + .5) * T.h / NY)) * T.w + Math.min(T.w - 1, Math.floor((x + .5) * T.w / NX)); return o; };
    // ajoute à v (4 valeurs par point : pluie, neige, grésil en mm d'eau ; neige en cm) la part w de l'intervalle qui finit à l'échéance h ; false si une donnée manque (rien d'ajouté)
    function ajoute(v, h, w) { const H = PC.get(h), n = NX * NY, nei = M.nei; if (!H || (nei && !tPret(h))) return false;
      for (let i = 0; i < n; i++) { v[4 * i] += DEC[H[3 * i]] * w; v[4 * i + 1] += DEC[H[3 * i + 1]] * w; v[4 * i + 2] += DEC[H[3 * i + 2]] * w; }
      if (!nei) return true;
      const Tb = TC.get(h) || null, Ta = PREC(h) < B.E[0] ? Tb : TC.get(PREC(h)) || null, A = Ta || Tb, Bt = Tb || Ta;   // un seul bout connu : sa température
      if (!A) { for (let i = 0; i < n; i++) v[4 * i + 3] += DEC[H[3 * i + 1]] * w; return true; }
      if (!RT2) { const [f, o] = B.t2m; RT2 = Float32Array.from({ length: 511 }, (_, s) => CMM((s / 2 + .5) / f + o)); }   // cm par mm selon la somme des deux octets
      const ia = idxT(A), ib = idxT(Bt), a = A.a, b = Bt.a;
      for (let i = 0; i < n; i++) { const s = DEC[H[3 * i + 1]]; if (s) v[4 * i + 3] += s * w * RT2[a[ia ? ia[i] : i] + b[ib ? ib[i] : i]]; }
      return true; }
    const part = h => { const hp = PREC(h); return Math.max(0, Math.min(1, (h - Math.max(hp, M.t0)) / Math.max(1e-6, h - hp))); };
    // texture du cumul (total ou neige en cm, codage log jusqu'à 1 000). Cumul de neige : sa part du total est lissée (moyenne pondérée par la quantité, rayon ≈ une
    // maille du modèle) puis appliquée au total, qui ne l'est pas : la neige de GFS vient d'un type catégoriel, tout ou rien par maille de 0,25°, ce qui faisait des pavés.
    function code(v, nei) { const n = NX * NY, e = new Uint8Array(n), T = new Float32Array(n); for (let i = 0; i < n; i++) T[i] = v[4 * i] + v[4 * i + 1] + v[4 * i + 2];
      let X = T; if (nei) { X = new Float32Array(n); for (let i = 0; i < n; i++) X[i] = v[4 * i + 3];
        const r = B.rel ? 0 : Math.round(B.res * NX / B.fen * .65); /* 20/12 (Raph : « très lissé ») : hors AROME, la part de neige vient déjà du relief réel (NREL de cartes_modeles_rendu.py) : plus de lissage */ if (r) { const Tl = flou(T.slice(), NX, NY, r); flou(X, NX, NY, r); for (let i = 0; i < n; i++) X[i] = Tl[i] > 1e-4 ? T[i] * X[i] / Tl[i] : 0; } }
      for (let i = 0; i < n; i++) e[i] = Math.min(255, Math.round(255 * Math.log1p(4 * X[i]) / Math.log(4001)));
      return e; }
    // échéance après échéance, dès que ses données sont là : cumul jusqu'à elle (incrémental) et son intervalle, codés et envoyés
    function avance() { if (!M || !NX) return; const n = NX * NY; if (!M.v) M.v = new Float32Array(4 * n);
      while (M.i < B.E.length) { const a = B.E[M.i]; if (a >= M.h1 && !ajoute(M.v, a, part(a))) return;
        let H = null; if (a >= M.h1) { const d = new Float32Array(4 * n); ajoute(d, a, 1); H = code(d, M.nei); }
        const C = code(M.v, M.nei); postMessage({ a, nei: M.nei, nx: NX, ny: NY, C, H }, H ? [C.buffer, H.buffer] : [C.buffer]); M.i++; } }
    // lecture d'un point (essais) : cumul de t0 à a plus la part w de l'intervalle qui finit à hb, avant lissage ; null si une donnée manque
    function point(q, a, hb, w) { if (!M || !NX) return null; const n = NX * NY;
      if (!(CQ.v && CQ.a === a && CQ.m === M)) { const v = new Float32Array(4 * n); for (const h of B.E) if (h >= M.h1 && h <= a && !ajoute(v, h, part(h))) return null; Object.assign(CQ, { v, a, m: M }); }
      if (!(CQ.hm === M && CQ.hb === hb && CQ.h)) { const x = new Float32Array(4 * n); CQ.h = ajoute(x, hb, 1) ? x : null; CQ.hb = hb; CQ.hm = M; }
      const v = CQ.v, H = CQ.h; return (M.nei ? [3] : [0, 1, 2]).reduce((x, k) => x + v[4 * q + k] + w * (H ? H[4 * q + k] : 0), 0); }
    onmessage = ({ data: m }) => {
      if (m.init) B = m.init;
      else if (m.mode) { const { nei, t0 } = m.mode, h1 = B.E.find(h => h > t0 + 1e-6) ?? B.E[B.E.length - 1]; M = { nei, t0, h1, i: Math.max(0, B.E.indexOf(PRE(t0))), v: null }; pompe(); avance(); }
      else if (m.pt) postMessage({ id: m.pt.id, v: point(m.pt.q, m.pt.a, m.pt.hb, m.pt.w) });
      else if (m.dec) { const f = DM.get(m.dec.id); DM.delete(m.dec.id); if (f) m.dec.r ? f[0](m.dec.r) : f[1](new Error('dec')); } };
  };

  function monte(root) {
    const MC = {}, $$ = k => { let e = MC[k]; if (!e || !e.isConnected) e = MC[k] = $(k); return e; }, majT = (e, x) => { if (e.textContent !== x) e.textContent = x; };   // $$ : éléments fixes de la carte, cherchés une fois (lus à chaque image)
    const $ = k => root.querySelector(`[data-r="${k}"]`), el = (n, a = {}, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
    if (!MODS.some(m => m[0] === S.mod)) S.mod = 'arome';
    const MOBL = matchMedia('(max-width: 900px)'), PARS = { ...PARS0 }, MID = S.mod, MNOM = MODS.find(m => m[0] === MID)[1];
    // zone : « france » (toutes les cartes) ou « europe » (vue Europe-Atlantique, 60 W - 40 E : <mod>/europe/, pour les modèles dont l'index l'annonce)
    let BASE = (window.DATA_BASE || '') + `d/modeles/${MID}/${CMP && CMP.prec ? 'prec/' : ''}`, ZE = false; const BASEF = BASE, mob = () => MQ.matches, L = {}, VAL = {}; let IX, FD, VQ = '', fini = false;
    // échéances : a = la dernière échéance <= t, b = la suivante ; u = part de l'intervalle (pas de 1, 3 ou 6 h selon le modèle)
    const PRE = t => { const E = IX.echeances; let r = E[0]; for (const h of E) { if (h <= t + 1e-6) r = h; else break; } return r; };
    const SUIV = a => { const E = IX.echeances, i = E.indexOf(a); return i >= 0 && i < E.length - 1 ? E[i + 1] : a; };
    const PREC = a => { const E = IX.echeances, i = E.indexOf(a); return i > 0 ? E[i - 1] : a - 1; };
    const AB = t => { const a = PRE(t), b = SUIV(a); return [a, b, b > a ? Math.max(0, Math.min(1, (t - a) / (b - a))) : 0]; };
    const PASM = () => { const E = IX.echeances; return E.length > 1 ? E[1] - E[0] : 1; };
    const PASH = h => { const i = IX.echeances.indexOf(h); return IX.pas && i >= 0 && IX.pas[i] ? IX.pas[i] : 1; };   // heures couvertes par la pluie « de l'heure » à l'échéance h (index : pas)
    if (!PARS[S.p]) S.p = 'precip';
    if (S.vil == null) S.vil = lit('villes', 1);
    const img = (p, h) => `${BASE}${(PARS[p] || {}).im || p}_h${pad(h)}.webp${VQ}`;   // im : carte dessinée sur les images d'une autre (ex. pression sur le géopotentiel 500)
    const grad = p => { const P = cielOn() && CIEL[p] ? { ...PARS[p], ...CIEL[p] } : PARS[p], f = P.log ? Math.log : x => x, a = f(P.lg0 != null ? P.lg0 : P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]);
      const pas = P.champ && P.champ.pas || P.pas; if (pas) { const n = Math.round((b - a) / pas), L = [], pc = k => (k / n * 100).toFixed(2) + '%'; for (let k = 0; k < n; k++) { const c = couleur(P.gr, a + (k + .5) * pas); L.push(`${c} ${pc(k)}`, `${c} ${pc(k + 1)}`); } return `linear-gradient(90deg,${L.join(',')})`; }   // paliers nets, comme sur la carte
      return `linear-gradient(90deg,${P.gr.map(g => `${g[1]} ${((f(g[0]) - a) / (b - a) * 100).toFixed(1)}%`).join(',')})`; };
    const couleur = (gr, x) => { let i = 1; while (i < gr.length - 1 && gr[i][0] < x) i++; const f = Math.max(0, Math.min(1, (x - gr[i - 1][0]) / (gr[i][0] - gr[i - 1][0])));
      return '#' + [1, 3, 5].map(k => { const a = parseInt(gr[i - 1][1].slice(k, k + 2), 16), b = parseInt(gr[i][1].slice(k, k + 2), 16); return Math.round(a + (b - a) * f).toString(16).padStart(2, '0'); }).join(''); };
    // légende de la carte « Pluie et neige » : celle de la carte de l'accueil (app.js : LEG.pluie, rangées Pluie / Neige, pluie verglaçante possible)
    // cartes nettes : une case par classe (PRB), dans la couleur exacte de la carte (PLJ et PNJ : les fonctions PL et palN du shader du ciel)
    const mixc = (a, b, f) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, f))), sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const PLJ = x => h3(clx(PLC, PRXC)(x)), PLJ_DEGRADE = x => { const c = [[.169, .435, .659], [.184, .576, .824], [.302, .714, .918], [.576, .89, .949], [1, .914, .561], [1, .698, .361], [.984, .435, .361], [.851, .216, .431], [.604, .122, .525], [.369, .078, .439]];
      return x < .2 ? mixc(c[0], c[1], (x - .085) / .115) : x < .8 ? (k => mixc(c[k], c[k + 1], (x - .1 * k - .1) * 10))(Math.floor(x * 10) - 1) : x < .92 ? mixc(c[7], c[8], (x - .8) / .12) : mixc(c[8], c[9], (x - .92) / .08); };
    const NSP = [[0.085, [0.953, 0.737, 0.851]], [0.307, [0.941, 0.604, 0.796]], [0.407, [0.918, 0.471, 0.722]], [0.508, [0.863, 0.29, 0.608]], [0.64, [0.722, 0.122, 0.447]], [0.799, [0.557, 0.078, 0.341]], [1, [0.369, 0.055, 0.227]]];   // neige : arrêts de palN (carte.js), [x, rgb]
    const PNJ = x => { let i = 1; while (i < NSP.length - 1 && x >= NSP[i][0]) i++; return mixc(NSP[i - 1][1], NSP[i][1], sst(NSP[i - 1][0], NSP[i][0], x)); };
    const rgbc = c => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`, PRP = t => (PRX(t) - PRX(PRB[0])) / (PRX(90) - PRX(PRB[0])) * 100;   // place d'une intensité sur la barre (%)
    const casesL = f => PRB.map((b, i) => `${rgbc(f(PRXC[i]))} ${PRP(b).toFixed(2)}% ${PRP(PRB[i + 1] || 90).toFixed(2)}%`).join(',');
    const LEGACC = casesL(PLJ), LEGNEI = casesL(PNJ);
    // intensités en mm/h sous la barre, à leur place réelle sur la palette
    const MMH = [['0,1', PRP(.1)], ['1', PRP(1)], ['2,5', PRP(2.5)], ['10', PRP(10)]].map(([v, q]) => [v, +q.toFixed(1)]);
    const legAcc = () => `<div class="lgr"><span>Pluie</span><i style="background:linear-gradient(90deg,${LEGACC})"></i><span>Neige</span><i class="nsw" style="background:linear-gradient(90deg,${LEGNEI})"></i><span></span><p class="lmm">${MMH.map(([v, q]) => `<span style="left:${q}%">${v}</span>`).join('')}<span class="lmu">mm/h</span></p><span></span><div>${['bruine', 'faible', 'modérée', 'forte', 'très forte'].map(x => `<span>${x}</span>`).join('')}</div></div><p class="orx vgl" data-r="vgl" hidden><b aria-hidden="true"></b>Pluie verglaçante possible</p>`;
    // période exacte des cartes de cumul et de neige, en vraies dates (heure de Paris) : titre de la légende (l: 1) et 1re ligne de la bulle ; « Neige à venir » de l'heure
    // de départ (maintenant) à l'heure affichée, « Neige en 24 h » sur les 24 h avant l'heure affichée (depuis le début du run avant +24 h), « Neige au sol » à l'heure affichée
    const hP = h => { const q = Date.parse(IX.run) + Math.round(h * 4) * 9e5, hm = paris(q, { hour: '2-digit', minute: '2-digit' }).split(/\D+/); return `${paris(q, { weekday: 'short' })}\u00A0${+hm[0]}\u00A0h${hm[1] !== '00' ? '\u00A0' + hm[1] : ''}`; };   // espaces insécables : « sam. 7 h » jamais coupé
    const periode = (p, l) => { const b = S.t, a = p === 'neigefr' ? Math.max(0, b - 24) : S.t0; if (!IX || b == null || a == null || !['cumul', 'cumneige', 'neigefr', 'neigesol'].includes(p)) return '';
      return p === 'neigesol' ? (l ? 'Neige au sol, ' : 'Le ') + hP(b) : l ? (p === 'neigefr' ? `Neige tombée de ${hP(a)} à ${hP(b)}` : `${p === 'cumul' ? 'Cumul' : 'Neige'} depuis ${hP(a)} jusqu’à ${hP(b)}`) : `De ${hP(a)} à ${hP(b)}`; };
    function legende(p, ad) { const P = cielOn() && CIEL[p] ? { ...PARS[p], ...CIEL[p] } : PARS[p]; if (P.acc) return legAcc(); const pe = periode(p, 1); let o = pe ? `<span class="mo-dp">${pe}</span>` : '';
      if (P.gr) { const f = P.log ? Math.log : x => x, a = f(P.lg0 != null ? P.lg0 : P.gr[0][0]), b = f(P.gr[P.gr.length - 1][0]);
        // barre et graduations de même largeur ; l'unité à droite, sur la ligne des graduations (jamais seule sur une ligne, jamais coupée)
        o += (P.types ? '<span class="mo-ty">Pluie</span>' : '') + `<div class="mo-gb"><div><i class="mo-gr" style="background:${grad(p)}"></i><div class="mo-tk">${P.tk.map(t => { const q = (f(t) - a) / (b - a) * 100; return `<span style="left:${q.toFixed(1)}%;transform:translateX(-${q.toFixed(0)}%)">${(P.tkf ? P.tkf(t) : String(t)).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}</span>`; }).join('')}</div></div><span class="mo-u">${P.u}</span></div>`; }
      if (P.types) o += `<div class="mo-ln">${P.types.map(([t, bg]) => `<span><span class="mo-sw" style="background:${bg}"></span>${t}</span>`).join('')}</div>`;
      if (P.couches) o += `<div class="mo-ln mo-cc">${P.couches.map(([t, c]) => `<span><span class="mo-sw" style="background:${c}"></span>${t}</span>`).join('')}</div>`;
      if (P.hach) o += `<div class="mo-ln"><span><span class="mo-sw mo-hc"></span>${P.hach}</span></div>`;
      // échantillon de chaque trait : le trait réel de la carte (couleur, épaisseur, pointillés, liseré), posé sur la couleur de la carte là où il passe
      const ln = P.lignes.map(([k, t, pas]) => [t, t === 'd' ? LN.d[k] : t === 'w' ? `isobares ${pas}\u00A0hPa` : LN[t]]); if (filOn()) ln.push(['f', P.filT || 'filets animés : vent moyen à 10 m']); if (fleOn()) ln.push(['f', 'flèches : vent moyen à 10 m']);
      const fondL = t => t === 'j' ? '#0B1723' : P.champ || !P.gr ? (P.champ ? couleur(P.gr, (P.gr[0][0] + P.gr[P.gr.length - 1][0]) / 2) : '#04121B') : couleur(P.gr, t === 'b' ? 0 : P.gr[Math.floor(P.gr.length / 2)][0]);
      const ech = t => { const w = t === 'b' ? 2 : t === 'd' ? 1.1 : P.champ ? 1.9 : (P.lignes.length > 1 ? 1.15 : 1.25), c = t === 'd' ? 'rgba(12,21,34,.62)' : t === 'b' ? '#1F3F9E' : 'rgba(255,255,255,.92)', l = (s, wd, da) => `<line x1="1" y1="6" x2="27" y2="6" stroke="${s}" stroke-width="${wd}"${da ? ' stroke-dasharray="6 4"' : ''}/>`;
        return `<b class="mo-lc" style="background:${fondL(t)}"><svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true">${t === 'w' && P.champ ? l('rgba(8,20,34,.38)', 4) : ''}${l(c, w, t === 'b')}</svg></b>`; };
      if (ln.length) o += `<div class="mo-ln">${ln.map(l => `<span>${l[0] === 'f' ? '<b class="fl">➜</b>' : ech(l[0])}${l[1]}</span>`).join('')}</div>`;
      if (ad && P.lignes.some(l => l[0] === 'pmer')) o += `<div class="mo-ln"><span><b class="ad" style="color:#FF8A7A">D</b>dépression</span><span><b class="ad" style="color:#8CC3FF">A</b>anticyclone</span></div>`;
      if (P.note) o += `<p class="mo-nt">${P.note}</p>`;
      return o; }
    function vue() {   // la France remplit la carte (tout le domaine en largeur sur ordinateur, la France seule sur mobile), sans sortir du domaine AROME
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), px = (lo, la) => [(lo - lo0) * sc, (my(la1) - my(la)) * sc], m = $('map'), r = m.clientWidth / Math.max(1, m.clientHeight);
      const [x0, y0] = ZE ? (mob() ? px(-28, 63) : px(-50, 68)) : mob() ? px(-5.4, 51.4) : px(-7.8, 52.6), [x1, y1] = ZE ? (mob() ? px(24, 34) : px(36, 30)) : mob() ? px(9.9, 41.3) : px(12.2, 40.8);   // vue Europe : l'Atlantique nord et l'Europe
      let w = x1 - x0, h = y1 - y0; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (w / h < r) w = h * r; else h = w / r;
      if (w > IX.W) { w = IX.W; h = w / r; } if (h > IX.H) { h = IX.H; w = h * r; }
      return [Math.max(0, Math.min(IX.W - w, cx - w / 2)), Math.max(0, Math.min(IX.H - h, cy - h / 2)), w, h]; }
    // une boîte touche-t-elle un segment ? (pour que les noms de villes évitent les isolignes)
    const coupe = (b, x1, y1, x2, y2) => { if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) return false;
      if ((x1 >= b[0] && x1 <= b[2] && y1 >= b[1] && y1 <= b[3]) || (x2 >= b[0] && x2 <= b[2] && y2 >= b[1] && y2 <= b[3])) return true;
      const s = (x, y) => Math.sign((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)), c = [s(b[0], b[1]), s(b[2], b[1]), s(b[0], b[3]), s(b[2], b[3])]; return Math.min(...c) <= 0 && Math.max(...c) >= 0; };
    // ---- moteur v5 : comme la page Prévision, un vrai mouvement entre deux heures.
    // Fonds : WebGL, les images des heures a et a+1 sont advectées vers l'instant t le long du champ de mouvement (flot optique calculé dans le workflow),
    // puis mêlées ; le relief ombré est appliqué dans le même passage. Lignes : le champ lui-même (grille de 0,2°) est interpolé entre a et a+1 et les
    // isolignes sont retracées à chaque image (marching squares), étiquettes comprises ; centres A/D et flèches du vent interpolés aussi.
    const VIT = 1.6, LP = {}, VENT = {}, VP = {}, ISO = {}, IP = {}, IMG = new Map(), TEX = new Map(), FLX = {}, DEJA = new Set();
    let vf = .4, preA = null, preN = 0, VB = null, K = 1, B0 = [], BV = [], tex = '', hPt = null, raf = 0, tPrec = 0, finT = 0, GL = null, ombOk = false; const stats = root.__stats = { images: 0, s: 0, ms: 0 };
    const OMB = imgX(), chargeOmb = () => { if (OMB.src || ZE) return; OMB.src = 'img/modeles-ombrage.webp'; OMB.decode().then(() => { ombOk = true; if (GL) GL.omb = GL.tex(OMB); peins(); }).catch(() => {}); };   // relief de la France : pas en vue Europe
    const TMAX = () => IX.echeances[IX.echeances.length - 1];
    const TMIN = () => Math.max(IX.echeances[0], Math.min(TMAX(), Math.ceil((Date.now() - Date.parse(IX.run)) / 9e5 - .02) / 4));   // quart d'heure suivant, comme la page Prévision
    const FLC = p => p === 'pmer' ? 'precip' : p, champs = () => [...new Set(PARS[S.p].lignes.map(l => l[0]).concat(PARS[S.p].champ && !PARS[S.p].champ.fin ? [PARS[S.p].champ.c] : []))];
    // une donnée de l'heure affichée arrive après l'image (lignes, centres A/D, flèches) : on repeint, et on replace les villes autour des nouvelles lignes
    let rafF = 0, vilF = 0; const frais = (h, vil) => { if (fini || !IX || cuOn() || Math.abs(h - S.t) >= 2 * PASM()) return; vilF |= vil; if (rafF) return;
      rafF = requestAnimationFrame(() => { rafF = 0; if (vilF && !geste && VB) villes0(); vilF = 0; if (!S.play) peins(); }); };
    const chargeL = h => LP[h] || (LP[h] = fetch(`${BASE}lignes_h${pad(h)}.json${VQ}`).then(r => r.json()).then(j => { L[h] = j; frais(h, 0); return j; }).catch(e => { delete LP[h]; throw e; }));
    const chargeV = h => VP[h] || (VP[h] = fetch(`${BASE}vent_h${pad(h)}.json${VQ}`).then(r => r.ok ? r.json() : []).catch(() => []).then(j => { VENT[h] = j; frais(h, 0); return j; }));
    const chargeI = (c, h) => IP[c + h] || (IP[c + h] = fetch(`${BASE}iso_${c}_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => { const z = ISO[c + h] = new Int16Array(b); if (champs().includes(c)) frais(h, 1); return z; }).catch(e => { delete IP[c + h]; throw e; }));
    function chargeF(p) { const c = FLC(p); if (FLX[c] !== undefined || !(IX.flux && IX.flux.cartes.includes(c))) return; FLX[c] = null;   // un fichier par carte : toutes les paires d'heures
      const im = imgX(); im.src = `${BASE}flux_${c}.webp${VQ}`; im.decode().then(() => prepF(im, c).catch(() => im)).then(x => { FLX[c] = x; peins(); }).catch(() => { delete FLX[c]; }); }
    // mouvement préparé une fois au chargement (prepFluxM), comme sur la carte Prévision (carte.js : sensUnique, lisseHermite), mais avec des échéances espacées
    // de 1, 3 ou 6 h, mouvements ramenés à l'heure : 1. sens inversés gommés (le mouvement de l'intervalle k qui s'oppose à celui des intervalles voisins et
    // au mouvement moyen alentour est ramené à 0, fondu sur place, bord adouci) ; 2. vitesse lissée dans le temps (poids 1-2-3-2-1 sur les pas de 1 h, 1-2-1 sur
    // les pas de 3 et 6 h : fenêtre de 3 h, ou de deux pas) ; 3. vitesse à chaque échéance (moyenne des deux intervalles qui l'entourent, ramenée à 0 si elle ferait
    // reculer l'un d'eux, au plus 3 fois leur vitesse), en vert (début de l'intervalle) et bleu (fin), dans l'unité du rouge : le shader (MVT) en tire une
    // trajectoire sans saut de vitesse d'une échéance à l'autre. px : octets RGBA de n tuiles de 2 nx × ny ; E : échéances (h). Mesuré (19/12, 00 h) : voir le rapport
    const prepMvt = async (px, n, nx, ny, E, pause = () => null, op = {}) => { const N = nx * ny, W = 2 * nx, dt = Array.from({ length: n }, (_, k) => Math.max(1, E[k + 1] - E[k]) || 1),
        sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const boite = (a, r, mn) => { const b = new Float32Array(N), c = new Float32Array(N);   // moyenne (ou minimum) sur un carré de côté 2r + 1, sommes glissantes
        for (let j = 0; j < ny; j++) { const o = j * nx; let s = 0; for (let i = 0; i < Math.min(r, nx); i++) s += a[o + i];
          for (let i = 0; i < nx; i++) { const x0 = Math.max(0, i - r), x1 = Math.min(nx - 1, i + r); if (mn) { let m = 1e9; for (let x = x0; x <= x1; x++) m = Math.min(m, a[o + x]); b[o + i] = m; } else { if (i + r < nx) s += a[o + i + r]; if (i - r - 1 >= 0) s -= a[o + i - r - 1]; b[o + i] = s / (x1 - x0 + 1); } } }
        for (let i = 0; i < nx; i++) { let s = 0; for (let j = 0; j < Math.min(r, ny); j++) s += b[j * nx + i];
          for (let j = 0; j < ny; j++) { const y0 = Math.max(0, j - r), y1 = Math.min(ny - 1, j + r); if (mn) { let m = 1e9; for (let y = y0; y <= y1; y++) m = Math.min(m, b[y * nx + i]); c[j * nx + i] = m; } else { if (j + r < ny) s += b[(j + r) * nx + i]; if (j - r - 1 >= 0) s -= b[(j - r - 1) * nx + i]; c[j * nx + i] = s / (y1 - y0 + 1); } } }
        return c; };
      const X = [], Y = []; for (let k = 0; k < n; k++) { const x = new Float32Array(N), y = new Float32Array(N); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = ((k * ny + j) * W + i) * 4; x[j * nx + i] = px[o] - 128; y[j * nx + i] = px[o + 4 * nx] - 128; } X.push(x); Y.push(y); }
      // 1. sens inversés (vitesses en px/h ; visible : plus de 2 à 5 px sur l'intervalle)
      const VX = [], VY = []; for (let k = 0; k < n; k++) { const x = X[k], y = Y[k], mx = boite(x, 6), my = boite(y, 6), w = new Float32Array(N), d = dt[k]; let bas = false;
        for (let q = 0; q < N; q++) { const rx = ((k > 0 ? X[k - 1][q] / dt[k - 1] : 0) + (k < n - 1 ? X[k + 1][q] / dt[k + 1] : 0)) * d + mx[q], ry = ((k > 0 ? Y[k - 1][q] / dt[k - 1] : 0) + (k < n - 1 ? Y[k + 1][q] / dt[k + 1] : 0)) * d + my[q];
          const a = Math.sqrt(x[q] * x[q] + y[q] * y[q]), b = Math.sqrt(rx * rx + ry * ry); w[q] = 1 - sm(2, 5, a) * sm(2, 5, b) * (1 - sm(-.5, -.1, (x[q] * rx + y[q] * ry) / Math.max(a * b, 1e-6))); if (w[q] < 1) bas = true; }
        const f = bas ? boite(boite(boite(w, 1, true), 1), 1) : null, vx = new Float32Array(N), vy = new Float32Array(N); for (let q = 0; q < N; q++) { const z = f ? Math.min(1, f[q]) : 1; vx[q] = x[q] * z / d; vy[q] = y[q] * z / d; }
        if (op.sp && d >= 3) { const bx = boite(boite(vx, op.sp), op.sp), by = boite(boite(vy, op.sp), op.sp); vx.set(bx); vy.set(by); }   // op.sp : mouvement d'ensemble (moyenne sur 2 carrés de 2 sp + 1 mailles), pas de 3 et 6 h
        VX.push(vx); VY.push(vy); if (k % 2) await pause(); }
      // 2. lissage dans le temps (centres des intervalles ; fenêtre L = 3 h sur les pas de 1 h, deux pas sinon)
      const c = dt.map((d, k) => E[k] + d / 2), SX = [], SY = []; for (let k = 0; k < n; k++) { const L = dt[k] <= 1 ? 3 : 2 * dt[k] * (op.lis || 1), sx = new Float32Array(N), sy = new Float32Array(N); let ws = 0;
        for (let j = Math.max(0, k - 4); j <= Math.min(n - 1, k + 4); j++) { const wj = Math.max(0, 1 - Math.abs(c[j] - c[k]) / L); if (!wj) continue; ws += wj; for (let q = 0; q < N; q++) { sx[q] += wj * VX[j][q]; sy[q] += wj * VY[j][q]; } }
        for (let q = 0; q < N; q++) { sx[q] /= ws; sy[q] /= ws; } SX.push(sx); SY.push(sy); if (k % 2) await pause(); }
      // op.sens (rayon en mailles) : sens imposé par le mouvement d'ensemble (moyenne sur 2 carrés de 2 sens + 1 mailles, pondérée par la vitesse) ; la part
      // d'un mouvement local opposée à ce mouvement d'ensemble est retirée (il ne reste que la part dans le sens d'ensemble ou en travers) : rien ne recule
      if (op.sens) for (let k = 0; k < n; k++) { if (!(dt[k] >= (op.pas || 1))) continue; const gx = boite(boite(SX[k], op.sens), op.sens), gy = boite(boite(SY[k], op.sens), op.sens);
        for (let q = 0; q < N; q++) { const g = Math.sqrt(gx[q] * gx[q] + gy[q] * gy[q]); if (g < .05) { SX[k][q] = SY[k][q] = 0; continue; } const ux = gx[q] / g, uy = gy[q] / g, p = SX[k][q] * ux + SY[k][q] * uy; if (p < 0) { SX[k][q] -= p * ux; SY[k][q] -= p * uy; } } if (k % 2) await pause(); }
      // 3. vitesse à chaque échéance (px/h)
      const TX = [], TY = []; for (let k = 0; k <= n; k++) { const tx = new Float32Array(N), ty = new Float32Array(N); if (k === 0 || k === n) { tx.set(SX[k ? n - 1 : 0]); ty.set(SY[k ? n - 1 : 0]); }
        else for (let q = 0; q < N; q++) { const ax = SX[k - 1][q], ay = SY[k - 1][q], bx = SX[k][q], by = SY[k][q], mx = (ax + bx) / 2, my = (ay + by) / 2;
          const ra = (mx * ax + my * ay) / (ax * ax + ay * ay + .1), rb = (mx * bx + my * by) / (bx * bx + by * by + .1), f = sm(0, .5, Math.min(ra, rb)) * Math.min(1, 3 / Math.max(ra, rb, 1e-6)); tx[q] = mx * f; ty[q] = my * f; }
        TX.push(tx); TY.push(ty); }
      for (let k = 0; k < n; k++) { const d = dt[k] * (dt[k] >= 3 ? (op.fixe ? 0 : op.att ?? 1) : 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, o = ((k * ny + j) * W + i) * 4, o2 = o + 4 * nx;
          px[o] = Math.round(SX[k][q] * d + 128); px[o + 1] = Math.round(TX[k][q] * d + 128); px[o + 2] = Math.round(TX[k + 1][q] * d + 128);
          px[o2] = Math.round(SY[k][q] * d + 128); px[o2 + 1] = Math.round(TY[k][q] * d + 128); px[o2 + 2] = Math.round(TY[k + 1][q] * d + 128); } }
      return px; };
    // réglages du mouvement par carte (voir prepMvt) : {} = méthode de la carte Prévision ; fixe : fondu sans mouvement sur les pas de 3 et 6 h ;
    // att : déplacement réduit sur ces pas ; lis : fenêtre de lissage dans le temps multipliée ; sens : sens imposé par le mouvement d'ensemble (rayon en mailles)
    const MVT_OP = { precip: { sens: 20, lis: 2 }, nuages: { sens: 20, lis: 2 }, rafales: {} };   // variante F : pluie et nuages, sens imposé par le mouvement d'ensemble (rayon 20 mailles, ~200 px) et lissage deux fois plus long sur les pas de 3 et 6 h
    // flux_*.webp -> canevas préparé (he : vert et bleu = vitesses aux échéances, lus par MVT) ; en cas d'échec, l'image brute (vitesse constante, comme avant)
    async function prepF(im, c) { const nx = IX.flux.nx, ny = IX.flux.ny, n = Math.floor(im.naturalHeight / ny); if (im.naturalWidth !== 2 * nx || n < 1) return im;
      const cv = Object.assign(document.createElement('canvas'), { width: 2 * nx, height: n * ny }), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, 2 * nx, n * ny); await prepMvt(d.data, n, nx, ny, IX.echeances, () => new Promise(r => setTimeout(r)), MVT_OP[c] || {}); x.putImageData(d, 0, 0); cv.he = true; return cv; }
    // avec WebGL, l'image est décodée hors du fil principal (createImageBitmap) puis envoyée en texture à l'avance (prepare) : plus de décodage ni d'envoi
    // de 1 300 × 1 100 points au moment où l'heure change, ce qui figeait la lecture une fraction de seconde à chaque heure ; l'image décodée est libérée
    // dès qu'elle est en texture (la texture suffit ; si elle est jetée, l'image est rechargée depuis le cache)
    const BMO = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; const CHAUD = new Set();   // images déjà demandées pour le cache
    function image(p, h) { const q = p + '|' + h; let o = IMG.get(q); if (o) return o;
      o = { im: null, ok: false, h }; IMG.set(q, o); const pret_ = () => { o.ok = true; if (cour().includes(p) && Math.abs(h - S.t) < 2 * PASM() && !S.play) peins();
        if (attPre && !fini && IX && cour().every(p2 => (p2 !== S.p && PRE(S.t) < 1) || (IMG.get(p2 + '|' + PRE(S.t)) || {}).ok)) precharge(S.t); };   // première image là : tout le reste
      const classique = () => { if (IMG.get(q) !== o) return; const im = imgX(); im.decoding = 'async'; o.im = im; im.src = img(p, h); im.decode().then(pret_).catch(() => { if (IMG.get(q) === o) IMG.delete(q); }); };
      if (GL && typeof createImageBitmap === 'function') fetch(img(p, h)).then(r => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then(b => createImageBitmap(b, BMO))
        .then(bm => { if (IMG.get(q) !== o) { bm.close(); return; } o.im = bm; pret_(); }, e => { if (/^\d+$/.test(e && e.message)) { if (IMG.get(q) === o) IMG.delete(q); } else classique(); });
      else classique();
      const cu = k2 => cour().includes(k2.split('|')[0]); if (IMG.size > 32) [...IMG.entries()].filter(([k2]) => !cu(k2)).concat([...IMG.entries()].filter(([k2, v]) => cu(k2) && Math.abs(v.h - S.t) > 6)).slice(0, IMG.size - 28).forEach(([k2, v]) => { IMG.delete(k2); if (v.im && v.im.close) v.im.close(); const t = TEX.get(k2); if (t && GL) { GL.g.deleteTexture(t); TEX.delete(k2); } });
      return o; }
    // cumul « depuis maintenant » : pluie, neige et grésil de chaque échéance (pcum_hXX.webp, codage log), additionnés depuis l'heure de départ S.t0.
    // Cumul de neige : la neige en eau de chaque intervalle convertie en cm par la table CMM, à la température moyenne des deux bouts de l'intervalle
    // (fin_t2m_hXX.webp, même grille que pcum) : le calcul de la bulle (val_cumul, fait par cartes_modeles_rendu.py avec la même table et la même moyenne).
    // Tout ce calcul se fait dans un fil à part (CUMW, plus haut) : la page reçoit, échéance par échéance et d'avance, les deux textures prêtes
    // (cumul jusqu'à l'échéance, et l'intervalle qui finit à l'échéance), un octet par point ; elle n'a plus qu'à les envoyer à la carte graphique.
    const LH = Math.log(401) / 255;
    let NXC = 0, NYC = 0, FBI = null, FBok = false;
    const cuOn = () => !!(PARS[S.p] && PARS[S.p].cu), NEI = () => !!(PARS[S.p] && PARS[S.p].cu === 2);
    const lirePx = (im, k) => { const c = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: im.naturalHeight }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, a = new Uint8Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[k * i + j] = d[4 * i + j]; return { w: c.width, h: c.height, a }; };
    const h1 = () => IX.echeances.find(h => h > S.t0 + 1e-6) ?? TMAX();   // première échéance dont l'intervalle (précédente, h] chevauche le cumul
    const PART = (t, a, b) => b > a ? Math.max(0, Math.min(1, (t - Math.max(a, S.t0)) / (b - a))) : 0;   // part de l'intervalle (a, b] tombée entre le départ et t (l'image de b = tout l'intervalle)
    // CEN : textures reçues du fil de calcul (échéance -> { C : cumul jusqu'à elle, H : son intervalle }) ; CTX : les mêmes, déjà dans la carte graphique (quelques échéances autour de l'instant)
    let CW = null, CWm = null, CWid = 0; const CEN = new Map(), CTX = new Map(), CWQ = new Map();
    function cumW() {
      // le fil de calcul reçoit CMM et flou en texte : une fois le site minifié, CUMW les appelle sous leur nom raccourci (ex. Nn), d'où les alias (19/12 : « Nn is not defined », Neige à venir vide)
      if (!CW) { try { CW = new Worker(URL.createObjectURL(new Blob([`const CMM = ${CMM}, flou = ${flou};${[[CMM, 'CMM'], [flou, 'flou']].map(([f, n]) => f.name && f.name !== n ? ` const ${f.name} = ${n};` : '').join('')}\n(${CUMW})();`], { type: 'text/javascript' }))); } catch (e) { console.warn('cumul', e); return; }
        CW.onmessage = ({ data: m }) => {
          if (m.dec) { const im = imgX(); im.src = m.dec.u; im.decode().then(() => { const r = lirePx(im, m.dec.k); CW.postMessage({ dec: { id: m.dec.id, r } }, [r.a.buffer]); }, () => CW.postMessage({ dec: { id: m.dec.id, r: null } })); return; }   // navigateur sans OffscreenCanvas : décodage ici
          if (m.id != null) { const f = CWQ.get(m.id); CWQ.delete(m.id); if (f) f(m.v); return; }
          if (fini || m.nei !== CWm) return; NXC = m.nx; NYC = m.ny; CEN.set(m.a, m);
          if (cuOn() && !S.play && IX && (m.a === PRE(S.t) || m.a === SUIV(PRE(S.t)))) peins(); };
        CW.postMessage({ init: { base: new URL(BASE, location.href).href, vq: VQ, E: IX.echeances, t2m: ((IX.fin || {}).cartes || {}).t2m || null, res: IX.res || 0, rel: !/arome/i.test(String(IX.modele || IX.mod || '')), fen: IX.fenetre[1] - IX.fenetre[0] } }); }
      if (CWm !== NEI()) { CWm = NEI(); CEN.clear(); if (GL) for (const t of CTX.values()) GL.g.deleteTexture(t); CTX.clear(); CW.postMessage({ mode: { nei: CWm, t0: S.t0 } }); } }
    const pretC = h => FBok && CEN.has(h) && CEN.has(SUIV(h));
    const pret = h => cuOn() ? pretC(h) : !!((!chOn() || VALR[S.p + h]) && L[h] && (!fleOn() || VENT[h]) && champs().every(c => ISO[c + h]) && cour().every(p => (p !== S.p && h < 1) || (IMG.get(p + '|' + h) || {}).ok));
    // images de la carte affichée : Pluie et neige (carte « ciel ») et Nuages (initNeb) se dessinent à partir des champs ciel_hXX (et pcum_hXX pour la pluie)
    // cartes « champ » (limite pluie-neige, pression, isotherme 0 °C, masse d'air) : dessinées ici à partir de la grille de 0,2° (iso_*), sans image ;
    // température et rafales : à partir des valeurs fines (fin_<carte>_hXX.webp, un octet par point, ≈ la maille d'AROME)
    const cour = () => cielOn() ? ['ciel', 'pcum'] : nebOn() ? ['ciel'] : PARS[S.p].champ && GL && GL.champ ? (PARS[S.p].champ.fin ? ['fin_' + S.p] : []) : [S.p];
    // fonds fixes dont la carte affichée se sert (relief ombré, vue du ciel, altitudes) : demandés seulement pour elle
    const fonds = () => { const P = PARS[S.p] || {}; if (cielOn()) GL.ciel.chJ(); if (GL && GL.champ && P.champ && P.champ.hach) GL.champ.chAL(); if ((P.champ && P.champ.omb && GL && GL.champ) || (!P.champ && !cuOn() && !cielOn() && !nebOn())) chargeOmb(); };
    const chF = () => { if (cielOn()) { chargeF('precip'); chargeF('nuages'); } else chargeF(S.p); };   // mouvement entre deux heures (une fois par carte)
    let attPre = false;   // au lancement : rien d'autre tant que la première image n'est pas là (elle arrive plus vite, sans partager le débit)
    function precharge(t) { const a = PRE(t), P = PARS[S.p], EI = IX.echeances.indexOf(a); if (GL) fonds();
      const prem = !cuOn() && !cour().every(p => (p !== S.p && a < 1) || (IMG.get(p + '|' + a) || {}).ok);   // l'échéance affichée n'est pas encore là
      if ((cuOn() || nebOn()) && !FBI) { FBI = imgX(); FBI.src = `${BASE}fond_base.webp${VQ}`; FBI.decode().then(() => { FBok = true; peins(); }).catch(() => { FBI = null; }); }
      if (prem) { attPre = true; for (const h of [a, SUIV(a)]) { chargeL(h); if (fleOn()) chargeV(h); for (const c of champs()) chargeI(c, h); for (const q of cour()) if (!(q !== S.p && h < 1)) image(q, h); } return; }
      attPre = false; if (root.__ensOn) return;   // Probabilités ouvertes : la carte du modèle est cachée dessous, elle ne prend pas le débit de la lecture des probabilités
      if (cuOn()) { cumW(); return; }   // cumul : le fil de calcul charge lui-même tout le run, dans l'ordre des échéances
      // ordre des demandes : petits fichiers de la lecture (lignes, grilles) d'abord, puis les images décodées 4 échéances devant (décodage hors du fil de la page),
      // puis le mouvement, puis 9 échéances de plus téléchargées d'avance dans le cache du navigateur (priorité basse)
      const D = [0, 1, 2, -1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], HD = d => IX.echeances[EI + d];
      for (const d of D) { const h = HD(d); if (h == null) continue; chargeL(h); if (fleOn()) chargeV(h); if (chOn() && d < 4 && h >= 1) valR(h); for (const c of champs()) chargeI(c, h); }
      for (const d of D) { const h = HD(d); if (h == null) continue; for (const q of cour()) if (!(q !== S.p && h < 1)) { if (d <= 4) image(q, h); else if (!IMG.has(q + '|' + h) && !CHAUD.has(q + h)) { CHAUD.add(q + h); fetch(img(q, h), { priority: 'low' }).then(r => r.blob()).catch(() => CHAUD.delete(q + h)); } } if (d === 4) chF(); } chF();
      if (DEJA.has(S.p)) return; DEJA.add(S.p);   // puis tout le reste du run, dans le cache du navigateur : deux fichiers à la fois au plus, en priorité basse, pour ne jamais
      // prendre le débit des images dont la lecture a besoin tout de suite (avant : 4 à 8 demandes toutes les 250 ms, qui saturaient une connexion 4G au démarrage)
      const p = S.p, hs = IX.echeances.filter(h => h >= Math.floor(TMIN())); let i = 0, enV = 0;
      const f = () => { if (fini || p !== S.p) { DEJA.delete(p); return; } while (enV < 2 && i < hs.length) { const h = hs[i++], L2 = [];
          for (const q of cour()) if (!(q !== S.p && h < 1) && !IMG.has(q + '|' + h) && !CHAUD.has(q + h)) { CHAUD.add(q + h); L2.push(fetch(img(q, h), { priority: 'low' }).then(r => r.blob()).catch(() => CHAUD.delete(q + h))); }
          chargeL(h); for (const c of champs()) L2.push(chargeI(c, h).catch(() => {})); enV++; Promise.all(L2).then(() => { enV--; f(); }); } };
      setTimeout(f, 600); }
    // --- WebGL : advection des deux images vers l'instant t (même principe que carte.js : A(q - d·u) mêlé à B(q + d·(1-u)))
    // MVT : déplacements à l'instant u de l'intervalle, xy pour l'image A, zw pour l'image B (d - xy) ; t = point de la tuile (moitié gauche), s = échelle ;
    // h = 1 (tuile préparée par prepMvt) : trajectoire d'Hermite entre les vitesses aux deux échéances (vert, bleu), sans saut de vitesse d'une échéance à l'autre,
    // A retrouvée exactement à u = 0 et B à u = 1 ; h = 0 : vitesse constante dans l'intervalle, comme avant
    const MVT = `vec4 mvt(sampler2D F, vec2 t, vec2 s, float u, float h){ vec3 a = texture2D(F,t).rgb, b = texture2D(F,t+vec2(.5,0.)).rgb; vec2 d = (vec2(a.r,b.r)*255.-128.)*s; if (h < .5) return vec4(d*u, d*(1.-u));
        vec2 v0 = (vec2(a.g,b.g)*255.-128.)*s, v1 = (vec2(a.b,b.b)*255.-128.)*s; float u2 = u*u, u3 = u2*u; vec2 D = (u3-2.*u2+u)*v0 + (3.*u2-2.*u3)*d + (u3-u2)*v1; return vec4(D, d-D); }`;
    function initGL() {
      const cv = $('toile'), g = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false }); if (!g) return null;
      const sh = (t, src) => { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
      const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 q; uniform vec4 vb; void main(){ q = vec2(vb.x + (a.x*.5+.5)*vb.z, vb.y + (.5-a.y*.5)*vb.w); gl_Position = vec4(a, 0., 1.); }'));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, `precision highp float; varying vec2 q; uniform sampler2D A, B, F, O, C, Hh, Fb, Pal; uniform float u, avecF, fh, oa, aOmb, mode, w, jn, CB[${NCB}], NB[${NCB}]; uniform vec2 fx, sol; uniform vec4 dom;
        ${MVT}
        vec4 d(){ vec2 m = vec2(.5/${2 * (IX.flux || {}).nx || 216}., .5/${(IX.flux || {}).ny || 130}.); vec2 t = clamp(vec2(q.x*.5, q.y), m, vec2(.5-m.x, 1.-m.y)); return mvt(F, t, fx, u, fh); }
        float sl(float b, float s){ float D = b <= .25 ? ((16.*b-12.)*b+4.)*b : sqrt(b); return s < .5 ? b - (1.-2.*s)*b*(1.-b) : b + (2.*s-1.)*(D-b); }
        float dl(float v){ return (exp(v*255.*${LH.toFixed(9)})-1.)/4.; }
        // cumul, jour et nuit (n'est plus utilisé : jn = 0, fond sombre uni) : A = img/modeles-jour.webp, B = img/modeles-terrain.webp (G = lumières des villes)
        float jour(){ float lon = radians(dom.x + q.x*(dom.y-dom.x)), lat = 2.*atan(exp(radians(dom.z - q.y*(dom.z-dom.w)))) - 1.5708, ha = radians((sol.x-12.)*15.) + lon;
          return smoothstep(-.15, .06, sin(lat)*sin(sol.y) + cos(lat)*cos(sol.y)*cos(ha)); }
        vec3 fondJN(){ vec3 b = texture2D(A, q).rgb; float lum = pow(texture2D(B, q).g, 1.15); vec3 n = b*vec3(.10,.14,.24)+vec3(.006,.012,.03)+vec3(1.,.78,.46)*lum*1.15; n = mix(n, n*vec3(.85,.95,1.25), .5); return mix(n, b, jour()); }
        // cumul : C = cumul jusqu'à l'échéance a, Hh = quantité de l'intervalle (a, b], même codage log ; mode 1 : toute l'eau (mm), mode 2 : la neige (cm) ;
        // w = part de l'intervalle déjà écoulée (0 à 1), jamais des heures : l'image « h » est la quantité de tout l'intervalle (3 ou 6 h pour ICON, GFS, IFS, ARPEGE)
        float dc(float v){ return (exp(v*log(4001.))-1.)/4.; }
        vec3 cumul(){ float tot = dc(texture2D(C, q).r) + w*dc(texture2D(Hh, q).r), k = -1.; bool nei = mode > 1.5;
          for (int i = 0; i < ${NCB}; i++) if (tot >= (nei ? NB[i] : CB[i])) k = float(i);   // classe (paliers nets, comme sur Météociel) ; sous le 1er seuil : le fond
          vec3 col = texture2D(Pal, vec2((k+.5)/${NCB}., nei ? .75 : .25)).rgb;
          return mix(jn > .5 ? fondJN() : texture2D(Fb, q).rgb, col, k >= 0. ? .96 : 0.); }
        void main(){ vec4 e = avecF > .5 ? d() : vec4(0.); vec3 c = mode > .5 ? cumul() : mix(texture2D(A, q - e.xy).rgb, texture2D(B, q + e.zw).rgb, u);
          if (aOmb > .5) { float s = texture2D(O, q).r; c = mix(c, vec3(sl(c.r,s), sl(c.g,s), sl(c.b,s)), oa); } gl_FragColor = vec4(c, 1.); }`));
      g.bindAttribLocation(pr, 0, 'a'); g.linkProgram(pr); g.useProgram(pr); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      const at = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0); const U = n => g.getUniformLocation(pr, n);
      ['A', 'B', 'F', 'O', 'C', 'Hh', 'Fb', 'Pal'].forEach((n, i) => g.uniform1i(U(n), i));
      const tex = src => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src);
        for (const [k2, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k2, v); return t; };
      const vide = tex(Object.assign(document.createElement('canvas'), { width: 2, height: 2 }));
      const brut = (t, w, h, fmt, data) => { g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, fmt, w, h, 0, fmt, g.UNSIGNED_BYTE, data);
        for (const [k2, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k2, v); return t; };
      // palettes du cumul, une couleur par classe : 1re rangée le cumul (CUMB, CUMC), 2e le cumul de neige (CNB, CNC) ; seuils au-delà des classes : jamais atteints
      const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), pal = new Uint8Array(NCB * 2 * 4), sx = B => Float32Array.from({ length: NCB }, (_, i) => i < B.length ? B[i] : 1e9);
      [CUMC, CNC].forEach((C, r) => C.forEach((c, i) => pal.set([...hx(c), 255], (r * NCB + i) * 4)));
      g.uniform1fv(U('CB'), sx(CUMB)); g.uniform1fv(U('NB'), sx(CNB));
      const palT = brut(g.createTexture(), NCB, 2, g.RGBA, pal);
      const o = { g, pr, U, tex, vide, brut, palT, omb: ombOk ? tex(OMB) : null, fl: {}, fb: null }; try { o.ciel = initCiel(o); } catch (e) { console.warn('ciel', e); } try { o.champ = initChamp(o); } catch (e) { console.warn('champ', e); } try { o.neb = initNeb(o); } catch (e) { console.warn('nuages', e); } return o; }
    // ---- carte « ciel » (Pluie et neige) : le rendu de la carte Prévision (carte.js : nuages blancs en volume, voiles d'altitude, pluie et neige
    // par-dessus, relief, jour et nuit avec les lumières des villes), appliqué aux champs bruts d'AROME (ciel_hXX : nuages bas, moyens, hauts et pluie sur
    // sol gelé ; pcum_hXX : pluie, neige et grésil de l'heure), avec en plus le grésil (ambre pointillé) et la pluie sur sol gelé (hachures roses).
    // Fonds fixes : img/modeles-jour.webp (Sentinel-2 cloudless 2016, EOX) et img/modeles-terrain.webp (R relief ombré, G lumières NASA Black Marble, B terre).
    function initCiel(GL) { const g = GL.g; g.getExtension('OES_standard_derivatives');
      const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
      const pr = g.createProgram(), rWH = (IX.W / IX.H).toFixed(6), nx = (IX.flux || {}).nx || 108, ny = (IX.flux || {}).ny || 130;
      g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 q; uniform vec4 vb; void main(){ q = vec2(vb.x + (a.x*.5+.5)*vb.z, vb.y + (.5-a.y*.5)*vb.w); gl_Position = vec4(a, 0., 1.); }'));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives : enable
        precision highp float; varying vec2 q; uniform sampler2D PA, PB, CA, CB, FP, FN, TR, J; uniform float u, mode, jn, px, acc, nb; uniform vec2 fx, sol, af, fh; uniform vec4 dom;
        const float RWH = ${rWH};
        vec2 cl2(vec2 p){ return clamp(p, vec2(.0008), vec2(.9992)); }
        ${MVT}
        vec4 fl(sampler2D F, float k, float h){ vec2 m = vec2(.5/${2 * nx}., .5/${ny}.); vec2 t = clamp(vec2(q.x*.5, q.y), m, vec2(.5-m.x, 1.-m.y)); return mvt(F, t, fx*k, u, h); }
        float dl(float v){ return (exp(v*255.*${LH.toFixed(9)})-1.)/4.; }
        vec4 EP, EN;
        // précipitations de l'heure (mm) : pluie, neige, grésil, pluie sur sol gelé — images des deux heures glissées vers l'instant
        // ciel_hXX : quatre panneaux l'un sous l'autre (nuages bas, moyens, hauts, pluie sur sol gelé), lus sans déborder d'un panneau sur l'autre
        float pan(sampler2D C, vec2 p, float k){ return texture2D(C, vec2(clamp(p.x,.0014,.9986), (k + clamp(p.y,.0012,.9988))*.25)).r; }
        vec4 P1(sampler2D T, sampler2D C, vec2 p){ vec3 h = texture2D(T, cl2(p)).rgb; return vec4(dl(h.r), dl(h.g), dl(h.b), dl(pan(C, p, 3.))); }
        vec4 pr(vec2 p){ return mix(P1(PA, CA, p - EP.xy), P1(PB, CB, p + EP.zw), u); }
        // types (neige, grésil, verglas) sans le déplacement : liés au relief et au froid, ils restent en place et passent en fondu d'une échéance à l'autre ;
        // sinon, sur les pas de 3 ou 6 h (GFS, IFS…), la neige du Massif central glissait avec la pluie jusqu'à Marseille (Raph, 19/12)
        vec4 prF(vec2 p){ return mix(P1(PA, CA, p), P1(PB, CB, p), u); }
        float xr(vec4 v){ float t = v.r + v.g + v.b; return t < .02 ? 0. : clamp(log(t/.06)/6.9078, 0., 1.); }
        float xp(vec2 p){ return mode > .5 ? xr(pr(p)) : 0.; }
        vec3 N1(sampler2D C, vec2 p){ return vec3(pan(C, p, 0.), pan(C, p, 1.), pan(C, p, 2.)); }
        vec3 nu0(vec2 p){ return mix(N1(CA, p - EN.xy), N1(CB, p + EN.zw), u); }
        vec3 nu(vec2 p){ vec3 c = nu0(p); return acc > .5 ? vec3(c.x, 1.-(1.-c.y)*(1.-.6*c.z), c.z) : c; }
        // jour ou nuit, point par point : hauteur réelle du soleil (même formule que carte.js)
        float jour(vec2 p){ float lon = radians(dom.x + p.x*(dom.y-dom.x)), lat = 2.*atan(exp(radians(dom.z - p.y*(dom.z-dom.w)))) - 1.5708, ha = radians((sol.x-12.)*15.) + lon;
          float e = sin(lat)*sin(sol.y) + cos(lat)*cos(sol.y)*cos(ha); return jn > .5 ? smoothstep(-.15,.06,e) : 1.; }
        float hc(vec2 p){ vec3 r = fract(p.xyx*.1031); r += dot(r, r.yzx+33.33); return fract((r.x+r.y)*r.z); }
        float vn(vec2 p){ vec2 i = floor(p), w = fract(p); w = w*w*(3.-2.*w); return mix(mix(hc(i),hc(i+vec2(1.,0.)),w.x), mix(hc(i+vec2(0.,1.)),hc(i+vec2(1.,1.)),w.x), w.y); }
        float fb(vec2 p){ return vn(p)*.62 + vn(p*2.17+vec2(7.3,1.9))*.38 - .5; }
        vec3 PL(float x){ ${glc(PLC, PRXC)} }   // pluie : paliers nets (PLC)
        float xq(float t){ ${PRB.slice(1).map((b, i) => `if (t < ${b.toFixed(3)}) return ${PRXC[i].toFixed(5)};`).join(' ')} return ${PRXC[PRB.length - 1].toFixed(5)}; }   // classe de l'intensité (paliers nets)
        vec3 palN(float x){ vec3 a = vec3(.953,.737,.851), b = vec3(.941,.604,.796), c = vec3(.918,.471,.722), d = vec3(.863,.29,.608), e = vec3(.722,.122,.447), f = vec3(.557,.078,.341), g = vec3(.369,.055,.227);
          return x < .307 ? mix(a,b,smoothstep(.085,.307,x)) : x < .407 ? mix(b,c,smoothstep(.307,.407,x)) : x < .508 ? mix(c,d,smoothstep(.407,.508,x)) : x < .64 ? mix(d,e,smoothstep(.508,.64,x)) : x < .799 ? mix(e,f,smoothstep(.64,.799,x)) : mix(f,g,smoothstep(.799,1.,x)); }   // neige : même palette que carte.js
        vec3 palG(float x){ return mix(vec3(.78,.48,.18), vec3(1.,.80,.47), smoothstep(.1,.6,x)); }
        // nuages vus de l'espace (carte.js) : bas = R, moyens = G, hauts = B ; la pluie dessinée épaissit les nuages au-dessus d'elle
        vec3 cl3(vec2 p){ vec3 c = nu(p); if (mode > .5) { float z = xp(p); c.x = max(c.x, smoothstep(.0,.12,z)*.9); c.y = max(c.y, smoothstep(.2,.55,z)*.75); } return c; }   // là où il pleut, toujours un nuage épais (averses : AROME n'y met souvent que 50 % de nuages bas)
        float ep(vec3 c){ float cov = 1.-(1.-c.x)*(1.-c.y); return clamp(.45*c.x + .3*c.y + (acc > .5 ? .5*smoothstep(.22,.6,c.z) : .35*smoothstep(.3,.8,c.z))*cov, 0., 1.); }
        vec4 nuage(float jo){ vec2 e = vec2(.0025, .0025*RWH); vec3 c0 = cl3(q), x1 = cl3(q+vec2(e.x,0.)), x2 = cl3(q-vec2(e.x,0.)), y1 = cl3(q+vec2(0.,e.y)), y2 = cl3(q-vec2(0.,e.y)), m3 = (c0*2.+x1+x2+y1+y2)/6.;
          vec2 qn = (q - EN.xy)*vec2(1333., 1333./RWH); float nz = fb(qn*.45), ne = fb(qn*.2)-fb(qn*.2+vec2(.25,.25));
          float E = ep(m3), cov = 1.-(1.-m3.x)*(1.-m3.y), sh = smoothstep(.12,.42, cov+nz*.3), Ex = E+nz*.12, ab = sh*(.15+.42*smoothstep(.05,.4,Ex)+.4*smoothstep(.38,.78,Ex)), body = smoothstep(.12,.6,E), th = smoothstep(.35,.85,E);
          if (acc < .5) ab = max(ab, smoothstep(.25,.75,m3.x)*.62); if (mode > .5) ab = max(ab, smoothstep(.0,.12,xp(q))*.88);   // pas de trou de nuages sous la pluie   // brouillard et nuages bas jamais effacés (carte Nuages)
          float gx = ep(x1)-ep(x2), gy = ep(y1)-ep(y2); vec3 nr = normalize(vec3(-gx*3.5, -gy*3.5, 1.)); float sd = clamp(dot(nr, normalize(vec3(-1.,-1.,1.2)))/.647-1., -.8, .6)*mix(.5,1.8,th)*body*mix(.35,1.,jo);
          vec3 c = mix(vec3(.965,.975,.99), vec3(1.), smoothstep(.1,.45,E)) + (sd > 0. ? vec3(.1)*sd : vec3(.12,.11,.085)*sd*mix(.5,1.,th)) + ne*.15*body*mix(.3,1.,jo);
          c = mix(c, vec3(.85,.88,.93), smoothstep(.75,1.,E)*.3);
          // hauts : voiles en filaments étirés dans le sens du vent, nacrés
          vec2 dr = normalize(EN.xy+EN.zw+vec2(2e-4,6e-5)); float al = dot(qn,dr), ac = dot(qn,vec2(-dr.y,dr.x));
          float fz = vn(vec2(al*.05, ac*.55)+vec2(fb(qn*.12)*1.6, 0.)), ri = pow(1.-abs(fz*2.-1.), 3.), fz2 = vn(vec2(al*.09, ac*1.1)+vec2(3.7,9.1)), ri2 = pow(1.-abs(fz2*2.-1.), 4.), fi = clamp(ri*.85+ri2*.55,0.,1.);
          float vt = smoothstep(.1,.6, m3.z)*(1.-smoothstep(.3,.7,max(m3.x, m3.y))), ah = vt*(.12+.2*fi*smoothstep(.2,.8,vn(qn*.035+7.)))*(1.-.6*body);   // voiles plus discrets que sur la carte Prévision : AROME en met souvent sur de grandes étendues
          if (acc > .5) { vt = smoothstep(.08,.45, m3.y)*smoothstep(.3,.58,m3.z)*(1.-smoothstep(.3,.7,m3.x)); ah = .45*vt*(.2+.8*fi)*(1.-.6*body); }   // voiles de la carte de l'accueil
          float a = 1.-(1.-ab)*(1.-ah); vec3 ch = mix(vec3(.86,.9,.99), vec3(.97,.975,1.), fi); c = mix(ch, c, ab/max(a,.001));
          return vec4(clamp(c,0.,1.), a); }
        vec3 sol_(float jo){ vec3 b = texture2D(J, q).rgb; float lum = pow(texture2D(TR, q).g, 1.15), hb = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; hb += texture2D(TR, q+vec2(cos(an),sin(an)*RWH)*px*9.).g; }
          vec3 n = b*vec3(.10,.14,.24)+vec3(.006,.012,.03)+vec3(1.,.78,.46)*lum*1.15 + vec3(1.,.62,.32)*pow(hb/6.,1.4)*.55; n = mix(n, n*vec3(.85,.95,1.25), .5); vec3 cj = mix(n, b, jo);
          if (acc > .5) { float tb = exp(-pow((jo-.45)/.2,2.)); cj += vec3(.55,.28,.10)*tb*.35*(.4+.6*b.r); cj = mix(cj, cj*vec3(1.05,.92,.85), tb*.5); } return cj; }   // crépuscule de l'accueil (VARIANTE 2)
        // pluie sur sol gelé : voile rose et hachures obliques ; grésil : pointillé clair
        vec3 hach(vec3 c, float v, float a){ v *= a; if (v <= 0.) return c; float s = 1.-smoothstep(.7,1.6,abs(mod(gl_FragCoord.x+gl_FragCoord.y, 7.)-3.5)); return mix(c, vec3(.96,.27,.56), v*(.22+.55*s)); }
        // grain blanc de la neige : celui de la carte de l'accueil (carte.js : grain), points fins posés sur la carte, taille suivant le zoom par paliers ×2
        float grainN(){ float s = exp2(floor(log2(px)+.5))*3.; vec2 c0 = q/(s*vec2(1.,RWH)), c = floor(c0), o = vec2(hc(c), hc(c+17.3))*.5+.25; return step(.62,hc(c+9.))*(1.-smoothstep(.165,.3,length(fract(c0)-o))); }
        float poin(){ vec2 f = mod(gl_FragCoord.xy, 5.)-2.5; return 1.-smoothstep(.6,1.3,length(f)); }
        void main(){ EP = fl(FP, af.x, fh.x); EN = fl(FN, af.y, fh.y); float jo = jour(q);
          // de nuit, nuages gris-bleu sombres, éclairés par-dessous par les villes (halo des lumières) ; passage progressif du jour à la nuit, sans teinte rose ou orangée au coucher du soleil (demande de Raph)
          vec4 cn = nuage(jo); float lu = texture2D(TR, q).g, hl = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; hl += texture2D(TR, q+vec2(cos(an),sin(an)*RWH)*px*14.).g; } hl /= 6.;
          vec3 kn = cn.rgb*vec3(.25,.28,.36) + vec3(.035,.04,.055) + vec3(1.,.70,.42)*(pow(hl,1.1)*.42 + lu*.12)*cn.a;
          vec3 k = mix(kn, cn.rgb, smoothstep(0.,1.,jo));
          if (acc > .5) { k = mix(cn.rgb*vec3(.83,.86,.93), cn.rgb, jo); k = mix(k, k*vec3(.55,.62,.85), (1.-jo)*.35); }   // nuages de l'accueil (ciel())
          vec3 t = texture2D(TR, q).rgb; float tr = smoothstep(.2,.6,t.b); vec3 fo = sol_(jo); fo *= mix(1., .55+.55*pow(clamp(t.r*2.,0.,1.6),1.2), tr*.9);
          { vec2 so = vec2(-.002,-.002*RWH); vec3 a1 = nu(q+so), a0 = nu(q); float co = smoothstep(.1,.7,max(a1.x,a1.y*.85)) - smoothstep(.1,.7,max(a0.x,a0.y*.85))*.8; fo *= 1.-.3*max(co,0.)*jo*vec3(1.,.95,.86); }
          { float ca = min(cn.a*1.4,1.)*jo; fo = mix(fo, mix(fo, vec3(dot(fo,vec3(.3,.59,.11)))*vec3(.95,.98,1.04), .6)*.88, .6*ca); }
          // « Nuages » masqués (nb, 20/12, Raph, comme sur la carte de l'accueil) : ni nuages ni photo jour/nuit, fond bleuté uni avec le relief (couche Pluie de carte.js)
          if (nb > .5) { float te = smoothstep(.2,.35,t.b), f2 = smoothstep(.6,.85,t.b), shd = pow(clamp(t.r*2.,0.,1.6),1.35); fo = mix(vec3(.016,.062,.104), mix(vec3(.070,.120,.150), vec3(.110,.200,.255), f2), te);
            fo *= mix(1., .28+.86*shd, te); fo += vec3(.05,.07,.09)*smoothstep(1.,1.5,t.r*2.)*te; cn.a = 0.; }
          fo = mix(fo, k, cn.a);
          if (mode > .5) { vec2 r1 = vec2(.0005, .0005*RWH); vec4 v0 = pr(q); float x0 = xr(v0), xb = x0*2., xw = 0.;
            for (int i=0;i<4;i++){ float an = float(i)*1.5708+.7854; vec2 o = vec2(cos(an),sin(an))*r1; xb += xp(q+o*1.4); xw += xp(q+o*3.6); } xb /= 6.; xw /= 4.;
            vec4 vt = prF(q); float tt = max(v0.r+v0.g+v0.b, 1e-5), tf = max(vt.r+vt.g+vt.b, 1e-5), x = xq(tt), sf = vt.g/tf, gf = vt.b/tf, vf = vt.a/tf; vec3 r = PL(x);   // couleur de la classe (cartes nettes)
            r = mix(r, palN(x), smoothstep(.25,.75,sf)); if (acc < .5) r = mix(r, palG(x), smoothstep(.25,.75,gf));
            float e0 = max(fwidth(x0), 1e-4), x1 = ${PRX(PRB[0]).toFixed(5)}, a = smoothstep(x1-e0, x1+e0, x0)*mix(mix(.62,.8,sf),.95,smoothstep(.15,.27,x)), rim = 0.;   // bord net dès 0,1 mm/h
            fo *= 1.-.12*smoothstep(.045,.13,max(xw,xb))*(1.-a); fo *= 1.-.1*a; fo = mix(fo, r, a);
            if (acc < .5) { fo = mix(fo, vec3(1.,.93,.78), poin()*smoothstep(.3,.6,gf)*a*.6); fo = hach(fo, smoothstep(.2,.5,vf), a); }
            else { float hv = smoothstep(.2,.5,vf)*a, hs = 1.-smoothstep(.7,1.6,abs(mod(gl_FragCoord.x+gl_FragCoord.y, 7.)-3.5)); fo = mix(fo, vec3(.93,.30,.58), hv*(.16+.5*hs)); }
            fo = mix(fo, mix(vec3(.10,.30,.52), vec3(.56,.08,.34), smoothstep(.25,.75,sf)), rim*.24);
            float ls = 1.-smoothstep(0., fwidth(sf)*1.6+.002, abs(sf-.5)); fo = mix(fo, vec3(1.,.97,1.), ls*a*.75); if (acc > .5 && sf > .5) fo = mix(fo, vec3(1.), grainN()*smoothstep(.5,.9,sf)*min(a*1.3,1.)*.7);
            float gw = 0.; for (int i=0;i<6;i++){ float an = float(i)*1.047; gw += smoothstep(.5,.85, xp(q+vec2(cos(an),sin(an)*RWH)*px*7.)); } gw /= 6.; fo += PL(.72)*gw*.2*(1.-a*.5); }
          gl_FragColor = vec4(clamp(fo,0.,1.), 1.); }`));
      g.bindAttribLocation(pr, 0, 'a'); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr)); g.useProgram(pr); const U = n => g.getUniformLocation(pr, n);
      ['PA', 'PB', 'CA', 'CB', 'FP', 'FN', 'TR', 'J'].forEach((n, i) => g.uniform1i(U(n), i)); g.useProgram(GL.pr);
      const o = { pr, U, J: null, T: null }; const ch = (src, k) => { const im = imgX(); im.src = src; im.decode().then(() => { o[k] = GL.tex(im); peins(); }).catch(() => { if (k === 'J') o.Jd = 0; }); };
      o.chJ = () => { if (!o.Jd) { o.Jd = 1; ch('img/modeles-jour.webp', 'J'); } };   // vue du ciel (700 Ko) : seulement pour Pluie et neige
      ch('img/modeles-terrain.webp', 'T'); return o; }
    // ---- cartes « champ » (limite pluie-neige, pression, isotherme 0 °C, masse d'air) : la grille de 0,2° d'AROME (iso_<c>_hXX.bin, celle des isolignes)
    // est lissée en bicubique dans la carte graphique, interpolée entre deux heures et coloriée (paliers nets) ; hachures fixes à l'écran là où le relief
    // (img/modeles-altitude.png, voir outils/cartes_modeles_altitude.py) dépasse la limite ; mer un peu plus sombre (img/modeles-terrain.webp, canal B).
    // Température et rafales (img = 1) : mêmes paliers, mais à partir des valeurs fines (fin_<c>_hXX.webp, un octet par point sur toute la carte) ;
    // rafales : les deux heures glissent l'une vers l'autre le long du champ de mouvement (flux_rafales), comme les images ; relief ombré si omb.
    function initChamp(GL) { const g = GL.g; g.getExtension('OES_standard_derivatives');
      const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
      // latitude -> ligne de la grille calculée par sommet (bandes horizontales fines), pas par pixel : sur certaines cartes graphiques (Mac),
      // atan/exp par pixel manquent de précision et la ligne lue saute par paliers -> traits horizontaux le long des limites de couleur
      const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, `precision highp float; attribute vec2 a; varying vec2 q; varying float py; uniform vec4 vb, dom, gr;
        void main(){ q = vec2(vb.x + (a.x*.5+.5)*vb.z, vb.y + (.5-a.y*.5)*vb.w); float lat = degrees(2.*atan(exp(radians(dom.z - q.y*(dom.z-dom.w)))) - 1.5707963); py = (gr.y - lat)/gr.z; gl_Position = vec4(a, 0., 1.); }`));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives : enable
        precision highp float; varying vec2 q; varying float py; uniform sampler2D GA, GB, AL, PC, TR, F, O; uniform float u, hach, pas, tr, img, avecF, fh, oa, z0, ter; uniform vec2 gn, cod, rg, fx; uniform vec4 dom, gr;
        // valeur d'un nœud de la grille, dans l'unité de la carte : 16 bits (octet fort en L, faible en A) ou, valeurs fines (img), un octet (milieu du cran)
        float nd(sampler2D T, vec2 ij){ vec4 c = texture2D(T, (clamp(ij, vec2(0.), gn-1.)+.5)/gn); if (img > .5) return (floor(c.r*255.+.5)+.5)/cod.x + cod.y;
          return (floor(c.r*255.+.5)*256. + floor(c.a*255.+.5) - 32768.)/cod.x + cod.y; }
        ${MVT}
        vec4 dep(){ vec2 m = vec2(.5/${2 * (IX.flux || {}).nx || 216}., .5/${(IX.flux || {}).ny || 130}.); vec2 t = clamp(vec2(q.x*.5, q.y), m, vec2(.5-m.x, 1.-m.y)); return mvt(F, t, fx, u, fh); }
        float sl(float b, float s){ float D = b <= .25 ? ((16.*b-12.)*b+4.)*b : sqrt(b); return s < .5 ? b - (1.-2.*s)*b*(1.-b) : b + (2.*s-1.)*(D-b); }   // lumière douce (relief), comme le fond des images
        vec4 cr(float t){ float t2 = t*t, t3 = t2*t; return vec4(-.5*t3+t2-.5*t, 1.5*t3-2.5*t2+1., -1.5*t3+2.*t2+.5*t, .5*t3-.5*t2); }   // Catmull-Rom
        float bic(sampler2D T, vec2 p){ vec2 b = floor(p), f = p-b; vec4 wx = cr(f.x), wy = cr(f.y); float s = 0.;
          for (int j=0;j<4;j++){ float r = nd(T, b+vec2(-1.,float(j)-1.))*wx.x + nd(T, b+vec2(0.,float(j)-1.))*wx.y + nd(T, b+vec2(1.,float(j)-1.))*wx.z + nd(T, b+vec2(2.,float(j)-1.))*wx.w; s += r*(j==0?wy.x:j==1?wy.y:j==2?wy.z:wy.w); } return s; }
        vec3 pal(float v){ return texture2D(PC, vec2(clamp((v-rg.x)/(rg.y-rg.x), 0., 1.)*.996+.002, .5)).rgb; }
        void main(){ float lon = dom.x + q.x*(dom.y-dom.x);
          vec2 p = vec2((lon - gr.x)/gr.z, py); float v; vec3 c;
          if (img > .5) { vec4 e = avecF > .5 ? dep() : vec4(0.); v = mix(bic(GA, (q - e.xy)*gn - .5), bic(GB, (q + e.zw)*gn - .5), u); } else v = mix(bic(GA, p), bic(GB, p), u);
          if (pas > 0.) { float t = (v - rg.x)/pas, k = floor(t), f = t-k, e = max(fwidth(t), 1e-4)*.8; c = pal(rg.x + (k+.5)*pas);
            c = mix(c, pal(rg.x + (k+1.5)*pas), .5*smoothstep(1.-e, 1., f)); c = mix(c, pal(rg.x + (k-.5)*pas), .5*(1.-smoothstep(0., e, f))); }   // paliers nets, bords sans escalier
          else c = pal(v);
          // sous le seuil z0 (pas de neige, CAPE faible, jet sous 100 km/h) : le fond sombre, terre et eau ; l'eau en bleu ardoise (pas noire : le Léman au milieu de la neige), bord net
          if (z0 > -1e8) { float e0 = max(fwidth(v), 1e-4)*.8, b0 = 1.-smoothstep(z0-e0, z0, v); vec3 fo = mix(vec3(.086,.157,.227), vec3(.106,.169,.22), ter > .5 ? smoothstep(.2, .6, texture2D(TR, q).b) : 1.); c = mix(c, fo, b0); }
          if (oa > 0.) { float s = texture2D(O, q).r; c = mix(c, vec3(sl(c.r,s), sl(c.g,s), sl(c.b,s)), oa*(ter > .5 ? smoothstep(.2, .6, texture2D(TR, q).b) : 1.)); }   // pas d'ombre de relief sur l'eau (lacs : le Léman n'est plus noir)
          if (tr > 0. && z0 < -1e8) c *= mix(tr, 1., smoothstep(.2, .6, texture2D(TR, q).b));   // mer un peu plus sombre (tr : facteur sur la mer)
          if (hach > .5) { float z = texture2D(AL, q).r*255.*20., d = z - max(v, 0.), w = fwidth(d)+1.;
            float m = smoothstep(-w, w, d)*step(1., z), s = 1.-smoothstep(.9, 1.9, abs(mod(gl_FragCoord.x + gl_FragCoord.y, 7.) - 3.5));
            c = mix(c, c*.82, m*.5); c = mix(c, vec3(1.), m*s*.9); }
          gl_FragColor = vec4(c, 1.); }`));
      g.bindAttribLocation(pr, 0, 'a'); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr)); g.useProgram(pr); const U = n => g.getUniformLocation(pr, n);
      ['GA', 'GB', 'AL', 'PC', 'TR', 'F', 'O'].forEach((n, i) => g.uniform1i(U(n), i)); g.useProgram(GL.pr);
      const NB = 512, bd = new Float32Array(NB * 12); for (let i = 0; i < NB; i++) { const y0 = 1 - 2 * i / NB, y1 = 1 - 2 * (i + 1) / NB; bd.set([-1, y0, 1, y0, -1, y1, 1, y0, 1, y1, -1, y1], i * 12); }   // bandes : 512 sur la hauteur
      const bandes = g.createBuffer(), b0 = g.getParameter(g.ARRAY_BUFFER_BINDING); g.bindBuffer(g.ARRAY_BUFFER, bandes); g.bufferData(g.ARRAY_BUFFER, bd, g.STATIC_DRAW); g.bindBuffer(g.ARRAY_BUFFER, b0);
      const o = { pr, U, AL: null, G: new Map(), P: {}, bandes, nb: NB * 6 };
      o.chAL = () => { if (o.ALd) return; o.ALd = 1; const im = imgX(); im.src = 'img/modeles-altitude.png'; im.decode().then(() => { o.AL = GL.tex(im); peins(); }).catch(() => { o.ALd = 0; }); };   // relief (290 Ko) : seulement pour les hachures (limite pluie-neige)
      return o; }
    // ---- carte Nuages : couverture des trois étages (ciel_hXX, panneaux 0 à 2), glissée vers l'instant le long du mouvement des nuages, sur le fond sombre uni du cumul.
    // tot = 0 : étages en couleur, mêlés au fond selon leur couverture (hauts, puis moyens, puis bas par-dessus) ; tot = 1 : couverture totale en gris, paliers de 10 %.
    function initNeb(GL) { const g = GL.g; g.getExtension('OES_standard_derivatives');
      const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
      const nx = (IX.flux || {}).nx || 108, ny = (IX.flux || {}).ny || 130, hx = c => `vec3(${[1, 3, 5].map(k => (parseInt(c.slice(k, k + 2), 16) / 255).toFixed(4)).join(',')})`;
      const pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 q; uniform vec4 vb; void main(){ q = vec2(vb.x + (a.x*.5+.5)*vb.z, vb.y + (.5-a.y*.5)*vb.w); gl_Position = vec4(a, 0., 1.); }'));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives : enable
        precision highp float; varying vec2 q; uniform sampler2D CA, CB, FN, FB; uniform float u, tot, fh, rs; uniform vec2 fx, af;
        ${MVT}
        vec4 fl(sampler2D F){ vec2 m = vec2(.5/${2 * nx}., .5/${ny}.); vec2 t = clamp(vec2(q.x*.5, q.y), m, vec2(.5-m.x, 1.-m.y)); return mvt(F, t, fx*af.y, u, fh); }
        float pan(sampler2D C, vec2 p, float k){ return texture2D(C, vec2(clamp(p.x,.0014,.9986), (k + clamp(p.y,.0012,.9988))*.25)).r; }
        vec3 N1(sampler2D C, vec2 p){ return vec3(pan(C, p, 0.), pan(C, p, 1.), pan(C, p, 2.)); }
        vec3 N5(sampler2D C, vec2 p){ vec2 d = vec2(1.3/360., 1.3/435.); return (N1(C, p)*2. + N1(C, p+vec2(d.x,0.)) + N1(C, p-vec2(d.x,0.)) + N1(C, p+vec2(0.,d.y)) + N1(C, p-vec2(0.,d.y)))/6.; }   // gris : champ adouci, sans paliers en escalier
        // 20/12 (Raph) : modèles à maille grossière (GFS, IFS : 0,25°) : moyenne pondérée sur ±rs texels (≈ 0,6 maille), sinon on voit les carreaux du modèle
        vec3 N9(sampler2D C, vec2 p){ vec2 d = rs*vec2(1./360., 1./435.); return (N1(C, p)*4. + (N1(C, p+vec2(d.x,0.)) + N1(C, p-vec2(d.x,0.)) + N1(C, p+vec2(0.,d.y)) + N1(C, p-vec2(0.,d.y)))*2.
          + N1(C, p+d) + N1(C, p-d) + N1(C, p+vec2(d.x,-d.y)) + N1(C, p+vec2(-d.x,d.y)))/16.; }
        vec3 NN(sampler2D C, vec2 p){ return rs > 1.5 ? N9(C, p) : tot > .5 ? N5(C, p) : N1(C, p); }
        float cv(float x){ return smoothstep(.06, .95, x); }
        void main(){ vec4 e = fl(FN); vec3 n = mix(NN(CA, q - e.xy), NN(CB, q + e.zw), u); vec3 f = texture2D(FB, q).rgb, c;
          if (tot > .5) { float t = 1.-(1.-n.x)*(1.-n.y)*(1.-n.z), v = t*10., k = floor(v), r = v-k, w = max(fwidth(v), 1e-4)*.8;
            float s = (k + smoothstep(1.-w, 1., r))/10.; s = clamp(s, 0., 1.);   // paliers nets de 10 %, bords sans escalier
            vec3 gris = mix(vec3(.106,.169,.22), vec3(.957,.965,.973), pow(s, .85)); c = mix(f, gris, smoothstep(.0, .1, s)); }
          else { c = f; c = mix(c, ${hx(NEBC[2][1])}, .78*cv(n.z)); c = mix(c, ${hx(NEBC[1][1])}, .85*cv(n.y)); c = mix(c, ${hx(NEBC[0][1])}, .86*cv(n.x)); }   // nuages bas : .86 (au lieu de .93), un peu moins durs
          gl_FragColor = vec4(c, 1.); }`));
      g.bindAttribLocation(pr, 0, 'a'); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr)); g.useProgram(pr); const U = n => g.getUniformLocation(pr, n);
      ['CA', 'CB', 'FN', 'FB'].forEach((n, i) => g.uniform1i(U(n), i)); g.useProgram(GL.pr); return { pr, U }; }
    function fondNeb(a, b, u) {
      const g = GL.g, C = GL.neb, ok = h => (IMG.get('ciel|' + h) || {}).ok, ha = ok(a) ? a : proche(a, ok); if (ha == null || !FBok) return false;
      const hb = ha === a && u > .002 && ok(b) ? b : ha, uu = hb === ha ? 0 : u, ca = texture('ciel', ha), cb = texture('ciel', hb) || ca, fn = tuileFlux('nuages', Math.min(ha, TMAX() - 1)); if (!ca) return false;
      if (!GL.fb) GL.fb = GL.tex(FBI);
      g.useProgram(C.pr); [ca, cb, fn || GL.vide, GL.fb].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      const U = C.U; g.uniform4f(U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(U('u'), uu); g.uniform2f(U('af'), 0, fn ? 1 : 0); g.uniform1f(U('fh'), fn && fn.he ? 1 : 0); g.uniform2f(U('fx'), 1 / IX.image[0], 1 / IX.image[1]);
      g.uniform1f(U('tot'), PARS.nuages.neb ? 1 : 0); g.uniform1f(U('rs'), Math.max(1.3, .6 * (IX.res || 0) * 360 / Math.max(1e-6, IX.fenetre[1] - IX.fenetre[0]))); g.drawArrays(g.TRIANGLES, 0, 3); g.useProgram(GL.pr); return true; }
    function grilleTex(c, h) { const C = GL.champ, k = c + h; let t = C.G.get(k); if (t) return t; const Z = ISO[k]; if (!Z) return null; const { nlat, nlon } = IX.iso, d = new Uint8Array(nlat * nlon * 2);
      for (let i = 0; i < Z.length; i++) { const v = Z[i] + 32768; d[2 * i] = v >> 8; d[2 * i + 1] = v & 255; }
      const g = GL.g; t = GL.brut(g.createTexture(), nlon, nlat, g.LUMINANCE_ALPHA, d); for (const [k2, v] of [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST]]) g.texParameteri(g.TEXTURE_2D, k2, v);
      C.G.set(k, t); if (C.G.size > 8) for (const [k2, v] of C.G) { if (C.G.size <= 6) break; if (Math.abs(+k2.replace(/\D+/, '') - S.t) > 2 || !k2.startsWith(c)) { g.deleteTexture(v); C.G.delete(k2); } } return t; }
    function palTex(p) { const C = GL.champ; if (C.P[p]) return C.P[p]; const gr = PARS[p].gr, a = gr[0][0], b = gr[gr.length - 1][0], d = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) { const c = couleur(gr, a + (b - a) * i / 255); d.set([1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)).concat(255), 4 * i); }
      return (C.P[p] = GL.brut(GL.g.createTexture(), 256, 1, GL.g.RGBA, d)); }
    function fondChamp(a, b, u) { const g = GL.g, C = GL.champ, P = PARS[S.p], ch = P.champ, fin = ch.fin ? 'fin_' + S.p : null, ok = fin ? h => !!(IMG.get(fin + '|' + h) || {}).ok : h => !!ISO[ch.c + h], ha = ok(a) ? a : proche(a, ok); if (ha == null) return;
      const hb = ha === a && u > .002 && ok(b) ? b : ha, T = !ZE && GL.ciel && GL.ciel.T, nr = t => { if (t && !t.nr) { g.bindTexture(g.TEXTURE_2D, t); for (const k2 of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k2, g.NEAREST); t.nr = 1; } return t; };   // valeurs fines : lues point par point (bicubique dans le shader)
      const ta = fin ? nr(texture(fin, ha)) : grilleTex(ch.c, ha), tb = (fin ? nr(texture(fin, hb)) : grilleTex(ch.c, hb)) || ta; if (!ta) return;
      const tf = fin && ch.flux && hb !== ha ? tuileFlux(S.p, Math.min(ha, TMAX() - 1)) : null, om = ch.omb && GL.omb ? GL.omb : null;
      g.useProgram(C.pr); [ta, tb, C.AL || GL.vide, palTex(S.p), T || GL.vide, tf || GL.vide, om || GL.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      const U = C.U, [lo0, lo1, la0, la1] = IX.fenetre, { pas, nlat, nlon } = IX.iso, [f, o] = fin ? IX.fin.cartes[S.p] : IX.iso.champs[ch.c];
      g.uniform4f(U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(U('u'), hb === ha ? 0 : u); g.uniform4f(U('dom'), lo0, lo1, my(la1), my(la0)); g.uniform4f(U('gr'), lo0, la1, pas, 0);
      if (fin) g.uniform2f(U('gn'), IX.fin.image[0], IX.fin.image[1]); else g.uniform2f(U('gn'), nlon, nlat);
      g.uniform1f(U('img'), fin ? 1 : 0); g.uniform1f(U('avecF'), tf ? 1 : 0); g.uniform1f(U('fh'), tf && tf.he ? 1 : 0); g.uniform2f(U('fx'), 1 / IX.image[0], 1 / IX.image[1]); g.uniform1f(U('oa'), om ? ch.oa ?? .9 : 0);
      const dv = ch.div || 1; g.uniform2f(U('cod'), f * dv, o / dv); g.uniform2f(U('rg'), P.gr[0][0], P.gr[P.gr.length - 1][0]); g.uniform1f(U('z0'), ch.z0 != null ? ch.z0 : -1e9); g.uniform1f(U('ter'), T ? 1 : 0); g.uniform1f(U('pas'), ch.pas || 0); g.uniform1f(U('hach'), ch.hach && C.AL ? 1 : 0); g.uniform1f(U('tr'), T ? ch.mer || .86 : 0);
      const b0 = g.getParameter(g.ARRAY_BUFFER_BINDING); g.bindBuffer(g.ARRAY_BUFFER, C.bandes); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, C.nb);
      g.bindBuffer(g.ARRAY_BUFFER, b0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.useProgram(GL.pr); }
    // instant affiché -> heure UTC décimale et déclinaison du soleil
    const soleil = ms => { const d = new Date(ms), an = (ms - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5; return [d.getUTCHours() + d.getUTCMinutes() / 60, -23.44 * Math.cos(2 * Math.PI * (an + 10) / 365) * Math.PI / 180]; };
    function fondCiel(a, b, u) {
      const g = GL.g, C = GL.ciel, pl = S.p === 'precip', ok = (p, h) => (IMG.get(p + '|' + h) || {}).ok, ha = ok('ciel', a) ? a : proche(a, h => ok('ciel', h)); if (ha == null || !C.J || !C.T) return false;
      const hb = ha === a && u > .002 && ok('ciel', b) ? b : ha, uu = hb === ha ? 0 : u, ca = texture('ciel', ha), cb = texture('ciel', hb) || ca;
      const pa = pl && ok('pcum', ha) ? texture('pcum', ha) : GL.vide, pb = pl && ok('pcum', hb) ? texture('pcum', hb) : pa, hf = Math.min(ha, TMAX() - 1), fp = pl ? tuileFlux('precip', hf) : null, fn = tuileFlux('nuages', hf);   // le mouvement sert aussi à orienter les voiles d'altitude : toujours lu
      g.useProgram(C.pr); [pa, pb, ca, cb, fp || GL.vide, fn || GL.vide, C.T, C.J].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      const U = C.U, [lo0, lo1, la0, la1] = IX.fenetre, [hu, de] = soleil(Date.parse(IX.run) + S.t * 36e5);
      g.uniform4f(U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(U('u'), uu); g.uniform2f(U('af'), fp ? 1 : 0, fn ? 1 : 0); g.uniform2f(U('fh'), fp && fp.he ? 1 : 0, fn && fn.he ? 1 : 0); g.uniform2f(U('fx'), 1 / IX.image[0], 1 / IX.image[1]);
      g.uniform1f(U('mode'), pl ? 1 : 0); g.uniform1f(U('acc'), accOn() ? 1 : 0); g.uniform1f(U('nb'), nuOff() ? 1 : 0); g.uniform1f(U('jn'), S.jn ? 1 : 0); g.uniform1f(U('px'), VB[2] / IX.W / $$('toile').width); g.uniform2f(U('sol'), hu, de); g.uniform4f(U('dom'), lo0, lo1, my(la1), my(la0));
      g.drawArrays(g.TRIANGLES, 0, 3); g.useProgram(GL.pr); return true; }

    const fenT = h => { const E = IX.echeances, i = E.indexOf(PRE(S.t)), j = E.indexOf(h); return j >= i - 1 && j <= i + 3; };   // textures gardées : échéance d'avant à 3 échéances après
    function texture(p, h) { const q = p + '|' + h; let t = TEX.get(q); if (t) return t; const o = IMG.get(q); if (!o || !o.ok || !o.im) return null; t = GL.tex(o.im); TEX.set(q, t);
      if (o.im.close) { o.im.close(); o.im = null; }
      if (TEX.size > 10) for (const [k2, v] of TEX) { if (TEX.size <= 8) break; const [p2, h2] = k2.split('|'); if (!cour().includes(p2) || !fenT(+h2)) { GL.g.deleteTexture(v); TEX.delete(k2); const o2 = IMG.get(k2); if (o2 && !o2.im) IMG.delete(k2); } }
      return t; }
    // pendant la lecture, une texture (ou une tuile de mouvement) d'avance par image : les 3 échéances suivantes sont prêtes avant d'être atteintes
    // cumul : ses textures, reçues du fil de calcul, envoyées à la carte graphique de la même façon, une par image, avant d'être affichées
    function prepare() { if (!GL || !IX) return; const E = IX.echeances, i = E.indexOf(PRE(S.t));
      if (cuOn()) { for (let d = 0; d <= 3; d++) { const h = E[i + d]; if (h == null) break; const c = CEN.get(h), hs = SUIV(h), s = CEN.get(hs);
          if (c && !CTX.has('C' + h)) { texCu('C', h, c.C); return; } if (s && s.H && !CTX.has('H' + hs)) { texCu('H', hs, s.H); return; } } return; }
      for (let d = 0; d <= 3; d++) { const h = E[i + d]; if (h == null) break; for (const p of cour()) { const q = p + '|' + h, o = IMG.get(q); if (o && o.ok && o.im && !TEX.has(q)) { texture(p, h); return; } } }
      const fl = cielOn() ? (S.p === 'precip' ? ['precip', 'nuages'] : ['nuages']) : [S.p];
      for (let d = 1; d <= 2; d++) { const h = E[i + d]; if (h == null || h >= TMAX()) break; for (const c of fl) { const k = FLC(c), j = E.indexOf(h); if (FLX[k] && IX.flux && !GL.fl[k + j]) { tuileFlux(c, h); return; } } } }
    function tuileFlux(p, a0) { const c = FLC(p), im = FLX[c]; if (!im || !IX.flux) return null; const a = IX.echeances.indexOf(a0); if (a < 0) return null; const q = c + a; if (GL.fl[q]) return GL.fl[q];
      const nx = IX.flux.nx, ny = IX.flux.ny; if ((a + 1) * ny > (im.naturalHeight || im.height)) return null; const cv = Object.assign(document.createElement('canvas'), { width: 2 * nx, height: ny });
      cv.getContext('2d').drawImage(im, 0, -a * ny); const keys = Object.keys(GL.fl); if (keys.length > 6) { GL.g.deleteTexture(GL.fl[keys[0]]); delete GL.fl[keys[0]]; } const t = GL.tex(cv); t.he = !!im.he; return (GL.fl[q] = t); }
    // --- isolignes : marching squares sur la grille interpolée, segments raccordés en lignes (coordonnées de la carte vectorielle).
    // Tous les niveaux d'un champ d'un coup : chaque maille n'est visitée que pour les niveaux qui la traversent (avant : toute la grille pour chaque niveau),
    // avec des tableaux gardés d'une image à l'autre (avant : une Map et des tableaux neufs par niveau, à chaque image) ; mêmes lignes, dans le même ordre, au point près.
    let XI = null, YI = null, GI = null, IT = null;
    function grilleXY() { const { pas, nlat, nlon } = IX.iso, [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0); XI = new Float32Array(nlon); YI = new Float32Array(nlat); GI = new Float32Array(nlat * nlon);
      for (let j = 0; j < nlon; j++) XI[j] = j * pas * sc; for (let i = 0; i < nlat; i++) YI[i] = (my(la1) - my(la1 - i * pas)) * sc;
      const nc = (nlat - 1) * (nlon - 1), ne = 2 * nlat * nlon;
      IT = { k0: new Int32Array(nc), k1: new Int32Array(nc), cnt: new Int32Array(1), deb: new Int32Array(1), cel: new Int32Array(1), L1: new Int32Array(ne), L2: new Int32Array(ne), N: new Uint8Array(ne), VU: new Uint8Array(ne), ORD: new Int32Array(ne) }; }
    function isolignes(Z, V) {   // V : niveaux croissants -> pour chaque niveau v, [[polyligne, fermée]] (ce que donnait la version d'avant pour ce niveau)
      const { nlat: ny, nlon: nx } = IX.iso, nv = V.length, { k0, k1, L1, L2, N, VU, ORD } = IT, res = [];
      if (IT.cnt.length < nv + 1) { IT.cnt = new Int32Array(nv + 1); IT.deb = new Int32Array(nv + 1); }
      const cnt = IT.cnt, deb = IT.deb; cnt.fill(0, 0, nv + 1);
      const prem = x => { let lo = 0, hi = nv; while (lo < hi) { const m = (lo + hi) >> 1; if (V[m] < x) lo = m + 1; else hi = m; } return lo; };   // 1er niveau >= x
      // niveaux qui traversent chaque maille : min <= v < max (sinon les quatre coins sont du même côté)
      let tot = 0;
      for (let i = 0, c = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++, c++) {
        const a = Z[i * nx + j], b = Z[i * nx + j + 1], cc = Z[(i + 1) * nx + j + 1], d = Z[(i + 1) * nx + j], mn = Math.min(a, b, cc, d), mx = Math.max(a, b, cc, d);
        const ka = prem(mn), kb = prem(mx); k0[c] = ka; k1[c] = kb; for (let k = ka; k < kb; k++) cnt[k]++; tot += kb - ka; }
      if (IT.cel.length < tot) IT.cel = new Int32Array(tot + 1024); const cel = IT.cel;
      for (let k = 0, s = 0; k < nv; k++) { deb[k] = s; s += cnt[k]; } cnt.fill(0, 0, nv);
      for (let c = 0, nc = (ny - 1) * (nx - 1); c < nc; c++) for (let k = k0[c]; k < k1[c]; k++) cel[deb[k] + cnt[k]++] = c;   // mailles de chaque niveau, dans l'ordre de la grille
      for (let k = 0; k < nv; k++) { const v = V[k], out = []; let no = 0;
        const pt = (e) => { const r = e >> 1, hz = !(e & 1), i = Math.floor(r / nx), j = r % nx; if (hz) { const a = Z[i * nx + j], b = Z[i * nx + j + 1], f = (v - a) / (b - a); return [XI[j] + f * (XI[j + 1] - XI[j]), YI[i]]; }
          const a = Z[i * nx + j], b = Z[(i + 1) * nx + j], f = (v - a) / (b - a); return [XI[j], YI[i] + f * (YI[i + 1] - YI[i])]; };
        const lie1 = (e1, e2) => { if (N[e1] === 0) { ORD[no++] = e1; L1[e1] = e2; } else L2[e1] = e2; N[e1]++; };
        const lie = (e1, e2) => { lie1(e1, e2); lie1(e2, e1); };
        for (let s = deb[k], f = deb[k] + cnt[k]; s < f; s++) { const c = cel[s], i = (c / (nx - 1)) | 0, j = c - i * (nx - 1);
          const a = Z[i * nx + j], b = Z[i * nx + j + 1], cc = Z[(i + 1) * nx + j + 1], d = Z[(i + 1) * nx + j], kk = (a > v) | (b > v) << 1 | (cc > v) << 2 | (d > v) << 3; if (kk === 0 || kk === 15) continue;
          const No = (i * nx + j) * 2, Es = (i * nx + j + 1) * 2 + 1, Sd = ((i + 1) * nx + j) * 2, O = (i * nx + j) * 2 + 1;   // bords haut, droit, bas, gauche de la maille
          switch (kk) { case 1: case 14: lie(O, No); break; case 2: case 13: lie(No, Es); break; case 3: case 12: lie(O, Es); break; case 4: case 11: lie(Es, Sd); break;
            case 6: case 9: lie(No, Sd); break; case 7: case 8: lie(O, Sd); break;
            case 5: case 10: { const m = (a + b + cc + d) / 4 > v; if ((kk === 5) === m) { lie(O, Sd); lie(No, Es); } else { lie(O, No); lie(Es, Sd); } break; } } }
        const suiv = (c, pr) => { if (N[c] > 0 && L1[c] !== pr && !VU[L1[c]]) return L1[c]; if (N[c] > 1 && L2[c] !== pr && !VU[L2[c]]) return L2[c]; return -1; };
        const suit = (e0, c0) => { const ch = [e0]; VU[e0] = 1; let pr = e0, c = c0; while (c >= 0 && !VU[c]) { ch.push(c); VU[c] = 1; const n = suiv(c, pr); pr = c; c = n; } return ch; };
        for (let s = 0; s < no; s++) { const e0 = ORD[s]; if (VU[e0] || N[e0] !== 1) continue; out.push([suit(e0, L1[e0]).map(pt), 0]); }   // lignes ouvertes (qui sortent de la grille)
        for (let s = 0; s < no; s++) { const e0 = ORD[s]; if (VU[e0]) continue; const ch = suit(e0, L1[e0]); ch.push(e0); out.push([ch.map(pt), 1]); }   // lignes fermées
        for (let s = 0; s < no; s++) { const e = ORD[s]; N[e] = 0; VU[e] = 0; }
        res.push(out); }
      return res; }
    function champT(c, a, b, u) { const A = ISO[c + a], Bb = ISO[c + b] || A; if (!A) return null; const f = IX.iso.champs[c][0], o = IX.iso.champs[c][1];
      for (let i = 0; i < GI.length; i++) GI[i] = (A[i] * (1 - u) + Bb[i] * u) / f + o; return GI; }
    function traitsT(t) {   // toutes les lignes de la carte à l'instant t : [[polyligne, fermée, valeur, spec]]
      const [a, b, u] = AB(t), out = [];
      for (const sp of PARS[S.p].lignes) { const [c, , pas, , seul0] = sp, Z = champT(c, a, b, u); if (!Z) continue; let mn = Infinity, mx = -Infinity; for (const x of Z) { if (x < mn) mn = x; if (x > mx) mx = x; }
        const nv = seul0 ? [0] : (() => { const r = []; for (let v = Math.ceil(mn / pas) * pas; v <= mx; v += pas) if (!(sp[3] && v <= 0)) r.push(v); return r; })();
        const R = isolignes(Z, nv.map(v => v + 1e-4)); nv.forEach((v, k) => { for (const [pl, f] of R[k]) out.push([pl, f, v, sp]); }); }
      return out; }
    // --- vue, fond vectoriel, villes
    const pth = c => { let s = 'M'; for (let i = 0; i < c.length; i += 2) s += (i ? 'L' : '') + c[i] + ' ' + c[i + 1]; return s; };
    const ns = { 'vector-effect': 'non-scaling-stroke' }, libre = (B, x0, y0, x1, y1) => !B.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]);
    const ecran = (x, y) => [(x - VB[0]) / K, (y - VB[1]) / K];   // carte vectorielle -> pixels CSS de la carte
    const dansEcran = (x, y, m, W, H) => x > m && x < W - m && y > m && y < H - m;
    // ---- zoom (molette, pincement, boutons) et déplacement (glisser) : S.z = { s : grossissement (1 = vue d'ensemble), cx, cy : centre, en unités de la carte }
    let VB0 = null, geste = 0, finG = 0, rafV = 0, MW = 0, MH = 0, FZW = 0;
    function cadre() { const [x0, y0, w0, h0] = VB0, s = S.z.s, w = w0 / s, h = h0 / s;   // borné au domaine AROME (si la vue est plus grande que le domaine, on la centre)
      const cl = (c, d, D) => d >= D ? D / 2 : Math.max(d / 2, Math.min(D - d / 2, c)); S.z.cx = cl(S.z.cx, w, IX.W); S.z.cy = cl(S.z.cy, h, IX.H); VB = [S.z.cx - w / 2, S.z.cy - h / 2, w, h]; K = w / $('map').clientWidth;
      for (const sv of [$('svg'), $('haut')]) sv.setAttribute('viewBox', VB.join(' ')); }
    const redessine = () => { if (rafV) return; rafV = requestAnimationFrame(() => { rafV = 0; cadre(); tex = ''; if (!S.play) peins(); }); };
    const zoome = (f, x, y) => { const m = $('map'), W = m.clientWidth, H = m.clientHeight; if (x == null) { x = W / 2; y = H / 2; } const ax = VB[0] + x * K, ay = VB[1] + y * K, s = Math.max(1, Math.min(8, S.z.s * f)), k2 = VB0[2] / s / W;
      S.z.s = s; S.z.cx = ax - x * k2 + VB0[2] / s / 2; S.z.cy = ay - y * k2 + VB0[3] / s / 2; bouge(); };
    const bouge = () => { geste = 1; clearTimeout(finG); finG = setTimeout(() => { geste = 0; villes0(); tex = ''; peins(); }, 220); $('zm').disabled = S.z.s <= 1; $('zp').disabled = S.z.s >= 8; redessine(); };
    function rebuild() {
      const svg = $('svg'), hs = $('haut'), m = $('map'); if (!IX || !m.clientWidth) return; MW = m.clientWidth; MH = m.clientHeight;   // taille de la carte, gardée pour les images (relue ici à chaque changement de taille)
      VB0 = vue(); if (!S.z) S.z = { s: 1, cx: VB0[0] + VB0[2] / 2, cy: VB0[1] + VB0[3] / 2 }; cadre(); const P = { ...PARS[S.p], ...(cielOn() ? { trait: 1 } : {}) }, fonce = !!P.fonce;
      for (const s of [svg, hs]) { s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); s.textContent = ''; } tex = ''; hPt = null;
      const dpr = Math.min(2, devicePixelRatio || 1); for (const c of [$('toile'), $('traits'), $('filets')]) { c.width = Math.round(m.clientWidth * dpr); c.height = Math.round(m.clientHeight * dpr); }
      if (GL) GL.g.viewport(0, 0, $('toile').width, $('toile').height);
      // fond vectoriel ; sur les nuages (fond clair), traits sombres fins avec un léger halo, au-dessus des nuages comme sur la page Prévision
      // fond vectoriel ; carte « ciel » : deux jeux de traits, sombres avec un halo clair (jour), clairs et discrets (nuit), mêlés selon le soleil (voir jnTraits)
      // cartes sombres à aplats (cumul, cumul de neige, neige au sol, neige fraîche, orages…) : li = trait sombre fin et liseré clair, comme Pluie et neige, lisible
      // aussi bien sur le fond sombre (le liseré) que sur les bleus clairs, les jaunes et les violets foncés de l'échelle (le trait) ; avant : traits clairs à 20 %, effacés dès que la carte est coloriée
      const dessine = (tr, fo, par, li) => { const g = el('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, par), geo = li ? 'rgba(8,17,28,.8)' : fo && !tr ? 'rgba(198,216,228,.55)' : 'rgba(12,21,34,.6)';
        const trait = (c, st, w, da, h) => { if (tr || h) el('path', { d: pth(c), stroke: h || 'rgba(255,255,255,.55)', 'stroke-width': w + (h ? 1.4 : 1.6), ...ns }, g); el('path', { d: pth(c), stroke: st, 'stroke-width': w, ...(da ? { 'stroke-dasharray': da } : {}), ...ns }, g); };
        for (const c of FD.dep || []) li ? trait(c, 'rgba(10,20,32,.58)', .75, 0, 'rgba(255,255,255,.26)') : trait(c, tr ? 'rgba(12,21,34,.42)' : fo ? 'rgba(198,216,228,.2)' : 'rgba(12,21,34,.2)', .6);
        for (const c of FD.cotes) trait(c, geo, li ? 1.05 : .9, 0, li && 'rgba(255,255,255,.4)'); for (const c of FD.lacs) trait(c, geo, li ? .9 : .7, 0, li && 'rgba(255,255,255,.36)');
        for (const c of FD.frontieres) trait(c, li ? 'rgba(8,17,28,.85)' : tr ? 'rgba(12,21,34,.7)' : fo ? 'rgba(198,216,228,.7)' : 'rgba(12,21,34,.65)', li ? 1.1 : 1, '4 3', li && 'rgba(255,255,255,.4)'); return g; };
      const acc = (pa, w, c, h) => { el('path', { d: pa, stroke: h, 'stroke-width': w + (w > 1.2 ? 2 : 1.5), fill: 'none', 'stroke-linejoin': 'round', ...ns }, gA); el('path', { d: pa, stroke: c, 'stroke-width': w, fill: 'none', 'stroke-linejoin': 'round', ...ns }, gA); }, gA = accOn() ? el('g', {}, hs) : null;
      if (gA) { const dep = (FD.dep || []).map(pth).join(''), pays = FD.cotes.concat(FD.lacs, FD.frontieres).map(pth).join(''); acc(dep, 1.1, 'rgba(14,28,42,.62)', 'rgba(255,255,255,.42)'); acc(pays, 1.6, 'rgba(10,20,32,.9)', 'rgba(255,255,255,.42)'); GJN = null; }
      else GJN = cielOn() ? [dessine(1, 0, hs), dessine(0, 1, hs)] : (dessine(!!P.trait, fonce, P.trait ? hs : svg, fonce && !P.trait), null); jnCle = -1;
      B0 = []; { const r0 = m.getBoundingClientRect(); for (const o of m.querySelectorAll('.pn,.tools,.mo-lgb')) { if (o === $('pt') || o.hidden || !o.offsetWidth) continue; const r = o.getBoundingClientRect(); B0.push([r.left - r0.left - 4, r.top - r0.top - 4, r.right - r0.left + 4, r.bottom - r0.top + 4]); } }
      villes0(); peins(); }
    // jour/nuit des traits de la carte « ciel » : hauteur du soleil au centre de la vue (même formule que le shader), par paliers de 5 %
    let GJN = null, jnCle = -1;
    function jnTraits() { if (!GJN || !VB) return; const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), [hu, de] = soleil(Date.parse(IX.run) + S.t * 36e5);
      const lon = lo0 + (VB[0] + VB[2] / 2) / sc, la = Math.atan(Math.sinh((my(la1) - (VB[1] + VB[3] / 2) / sc) * Math.PI / 180)), ha = ((hu - 12) * 15 + lon) * Math.PI / 180;
      const e = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(ha), x = Math.max(0, Math.min(1, (e + .15) / .21)), jo = nuOff() && cielOn() ? 0 : S.jn ? x * x * (3 - 2 * x) : 1, k = Math.round(jo * 20);   // nuages masqués : fond sombre, traits clairs
      if (k === jnCle) return; jnCle = k; GJN[0].style.opacity = k / 20; GJN[1].style.opacity = 1 - k / 20; }
    let gV0 = null; const villes0 = () => { if (gV0) gV0.remove(); gV0 = villes(); };
    // villes (selon le réglage) : fixes pendant la lecture, au-dessus de tout ; le nom évite les encarts et, si possible, les lignes de l'instant affiché
    function villes() {
      const P = PARS[S.p], fonce = !!P.fonce && !P.trait && !cielOn(), M = mob(), m = $('map'), W = m.clientWidth, H = m.clientHeight, A = accOn(), fv = A ? (M ? 13 : 15) : M ? 9 : 11.5, rp = A ? 4 : M ? 1.6 : 2.6, B = B0.slice(), gV = el('g', {}, $('haut')); BV = []; if (!S.vil) return gV;
      const seg = []; for (const [pl] of traitsT(S.t)) for (let i = 1; i < pl.length; i++) seg.push([...ecran(...pl[i - 1]), ...ecran(...pl[i])]);
      for (const [nom, X, Y, r] of FD.villes || []) { const [x, y] = ecran(X, Y); if (r > S.vil || !dansEcran(x, y, 6, W, H) || !libre(B, x - rp, y - rp, x + rp, y + rp)) continue;
        const w = nom.length * fv * .56, hh = fv * 1.1, e = 4 + rp, cand = [[x + e, y - hh / 2, 'start'], [x - e - w, y - hh / 2, 'end'], [x - w / 2, y - e - hh, 'middle'], [x - w / 2, y + e, 'middle']]
          .filter(([cx, cy]) => libre(B, cx - 2, cy, cx + w + 2, cy + hh) && dansEcran(cx, cy, 2, W, H) && dansEcran(cx + w, cy + hh, 2, W, H));
        const c = cand.find(([cx, cy]) => { const b = [cx - 2, cy, cx + w + 2, cy + hh]; return !seg.some(s => coupe(b, ...s)); }) || cand[0];
        B.push([x - rp - 1, y - rp - 1, x + rp + 1, y + rp + 1]); BV.push(B[B.length - 1]);
        el('circle', { cx: X, cy: Y, r: rp * K, fill: fonce ? '#fff' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.9)' : A ? '#fff' : 'rgba(255,255,255,.85)', 'stroke-width': (A ? 2 : M ? 1 : 1.4) * K }, gV);   // carte « Pluie et neige » : les villes de l'accueil (.clair .town)
        if (c) { B.push([c[0] - 2, c[1], c[0] + w + 2, c[1] + hh]); BV.push(B[B.length - 1]); const tx = c[2] === 'start' ? c[0] : c[2] === 'end' ? c[0] + w : c[0] + w / 2;
          el('text', { class: 'mo-t', x: VB[0] + tx * K, y: VB[1] + (c[1] + hh * .78) * K, 'text-anchor': c[2], 'font-size': fv * K, 'font-weight': A ? 600 : 500, fill: fonce ? '#E9F0F4' : '#0C1522', stroke: fonce ? 'rgba(4,18,27,.85)' : A ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.75)', 'stroke-width': (A ? 4 : M ? 2.4 : 3) * K }, gV).textContent = nom; } } return gV; }
    // --- une image : fond advecté (WebGL), puis lignes, étiquettes, centres et flèches sur le canevas du dessus
    // échéance de remplacement tant que la bonne n'est pas là : seulement une plus ancienne (avant : aussi une plus tardive ; au lancement, l'heure suivante
    // arrivait parfois la première et s'affichait, puis la carte revenait à la bonne heure avant d'avancer : « ça revient en arrière et réavance »)
    const proche = (h, ok) => { for (let d = 0; d <= 8; d++) if (ok(h - d)) return h - d; return null; };
    // textures du cumul dans la carte graphique (un octet par point), gardées de l'échéance d'avant à 4 échéances après
    const texCu = (k, h, d) => { const q = k + h; let t = CTX.get(q); if (t) return t; t = GL.brut(GL.g.createTexture(), NXC, NYC, GL.g.LUMINANCE, d); CTX.set(q, t);
      if (CTX.size > 12) { const i = IX.echeances.indexOf(PRE(S.t)); for (const [k2, v] of CTX) { if (CTX.size <= 10) break; const j = IX.echeances.indexOf(+k2.slice(1)); if (k2 !== q && (j < i - 1 || j > i + 4)) { GL.g.deleteTexture(v); CTX.delete(k2); } } }
      return t; };
    function fondCumul(t, a) {
      const g = GL.g, hb = SUIV(a), nei = NEI(), A = CEN.get(a), Hb = CEN.get(hb); if (!A || !Hb || !FBok) return;
      const cT = texCu('C', a, A.C), hT = Hb.H ? texCu('H', hb, Hb.H) : texCu('Z', -1, new Uint8Array(NXC * NYC));   // cumul jusqu'à a (toute l'eau en mm, ou la neige en cm) ; intervalle (a, hb]
      if (!GL.fb) GL.fb = GL.tex(FBI);
      g.uniform1f(GL.U('jn'), 0);   // cumul : fond sombre uni (fond_base.webp : terre et mer), sans jour/nuit ni relief (demande de Raph : comme la version du 13/12 après-midi, sans le relief)
      [GL.vide, GL.vide, GL.vide, GL.omb || GL.vide, cT, hT, GL.fb, GL.palT].forEach((tx, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tx); });
      g.uniform4f(GL.U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(GL.U('mode'), nei ? 2 : 1); g.uniform1f(GL.U('w'), PART(t, a, hb));
      g.uniform1f(GL.U('avecF'), 0); g.uniform1f(GL.U('aOmb'), 0); g.uniform1f(GL.U('oa'), 1); g.drawArrays(g.TRIANGLES, 0, 3); }   // fond sombre uni : ni relief, ni jour et nuit
    function fond(a, b, u) {
      if (cuOn() && GL) return fondCumul(S.t, a);
      if (PARS[S.p].champ && GL && GL.champ) return fondChamp(a, b, u);
      if (nebOn() && fondNeb(a, b, u)) return;
      if (cielOn() && fondCiel(a, b, u)) return;
      if (GL) GL.g.uniform1f(GL.U('mode'), 0);
      const ok = h => (IMG.get(S.p + '|' + h) || {}).ok, ha = ok(a) ? a : proche(a, ok); if (ha == null) return;
      const P = PARS[S.p], hb = ha === a && u > .002 && ok(b) ? b : ha, uu = hb === ha ? 0 : u;
      if (!GL) { const c = $('toile').getContext('2d'); if (!c) return; const tr = im => { const sx = (im.naturalWidth || im.width) / IX.W, sy = (im.naturalHeight || im.height) / IX.H; c.drawImage(im, VB[0] * sx, VB[1] * sy, VB[2] * sx, VB[3] * sy, 0, 0, c.canvas.width, c.canvas.height); };
        c.globalAlpha = 1; tr(IMG.get(S.p + '|' + ha).im); if (uu) { c.globalAlpha = uu; tr(IMG.get(S.p + '|' + hb).im); } if (ombOk) { c.globalCompositeOperation = 'soft-light'; c.globalAlpha = P.fonce ? 1 : .9; tr(OMB); c.globalCompositeOperation = 'source-over'; } c.globalAlpha = 1; return; }
      const g = GL.g, ta = texture(S.p, ha), tb = texture(S.p, hb) || ta, tf = uu && P.flux !== 0 ? tuileFlux(S.p, ha) : null; if (!ta) return;
      [ta, tb, tf || GL.vide, GL.omb || GL.vide].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); });
      g.uniform4f(GL.U('vb'), VB[0] / IX.W, VB[1] / IX.H, VB[2] / IX.W, VB[3] / IX.H); g.uniform1f(GL.U('u'), uu); g.uniform1f(GL.U('avecF'), tf ? 1 : 0); g.uniform1f(GL.U('fh'), tf && tf.he ? 1 : 0);
      g.uniform2f(GL.U('fx'), 1 / IX.image[0], 1 / IX.image[1]); g.uniform1f(GL.U('aOmb'), GL.omb ? 1 : 0); g.uniform1f(GL.U('oa'), P.fonce ? 1 : .9); g.drawArrays(g.TRIANGLES, 0, 3); }
    // --- étiquettes des isolignes, stables d'une heure à l'autre : posées aux heures pleines en partant de celles de l'heure d'avant (gardées si la même
    // ligne passe encore tout près), puis, entre deux heures, glissées de l'une à l'autre et recollées sur la ligne de l'instant ; celles qui naissent ou
    // disparaissent s'effacent en fondu (une demi-heure). Reposées quand la vue change (après un zoom ou un déplacement).
    const lisse = (S2, ferme) => { if (VB0[2] / VB[2] < 1.4 || S2.length < 3) return S2; let L2 = S2; for (let it = 0; it < 2; it++) { const o = ferme ? [] : [L2[0]]; for (let i = 0; i < L2.length - 1; i++) { const [a, b] = [L2[i], L2[i + 1]]; o.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]); } if (!ferme) o.push(L2[L2.length - 1]); else o.push(o[0]); L2 = o; } return L2; };   // zoomé : lignes adoucies (Chaikin), la grille de 0,2° ne fait plus d'escaliers
    function lignesEcran(t) { return traitsT(t).map(([pl, ferme, v, sp]) => { const S2 = lisse(pl.map(p => ecran(p[0], p[1])), ferme), cum = [0]; let ls = 0;
      for (let i = 1; i < S2.length; i++) { ls += Math.hypot(S2[i][0] - S2[i - 1][0], S2[i][1] - S2[i - 1][1]); cum.push(ls); } return { k: sp[0] + '|' + v, v, sp, S2, ferme, cum, ls }; }); }
    const groupe = LS => { const G = new Map(); for (const o of LS) (G.get(o.k) || G.set(o.k, []).get(o.k)).push(o); return G; };
    const surL = (o, s) => { const { S2, cum } = o; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return [S2[i - 1][0] + f * (S2[i][0] - S2[i - 1][0]), S2[i - 1][1] + f * (S2[i][1] - S2[i - 1][1]), Math.atan2(S2[i][1] - S2[i - 1][1], S2[i][0] - S2[i - 1][0])]; };
    function proj(Ls, x, y) {   // point le plus proche de (x, y) sur des lignes (pixels) : { d, x, y, an, o, s }
      let m = null; for (const o of Ls) { const { S2, cum } = o; for (let i = 1; i < S2.length; i++) { const ax = S2[i - 1][0], ay = S2[i - 1][1], dx = S2[i][0] - ax, dy = S2[i][1] - ay, l2 = dx * dx + dy * dy;
        const f = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0, px = ax + f * dx, py = ay + f * dy, d = Math.hypot(x - px, y - py);
        if (!m || d < m.d) m = { d, x: px, y: py, an: Math.atan2(dy, dx), o, s: cum[i - 1] + f * (cum[i] - cum[i - 1]) }; } } return m; }
    const fsL = () => mob() ? 11 : 12;
    const txtL = (v, sp) => { const [, ton, , suf, , dv] = sp; return ton === 'b' ? '0 °C' : suf ? Math.round(v).toLocaleString('fr-FR') + suf : String(Math.round(v / (dv || 1))); };
    const boiteL = (x, y, txt) => { const r = (txt.length * fsL() * .6 + 6) / 2; return [x - r, y - r * .55, x + r, y + r * .55]; };
    const loinS = (o, s, S) => S.every(w => { const d = Math.abs(w - s); return Math.min(d, o.ferme ? o.ls - d : d) >= 160; });
    const KL = new Map(), KLan = new Map(); let KLcle = '', KLid = 0;
    function pose(h, prev) {   // étiquettes de l'heure pleine h : [{ id, k, X, Y }] en unités de la carte
      const W = MW, H = MH, LS = lignesEcran(h), G = groupe(LS), B = B0.concat(BV), out = [], sur = new Map();
      for (const [, X, Y] of (L[h] || {}).centres || []) { const [x, y] = ecran(X, Y); B.push([x - 16, y - 22, x + 18, y + 20]); }
      const prend = (o, x, y, s, id) => { const bx = boiteL(x, y, txtL(o.v, o.sp)); if (!dansEcran(x, y, 20, W, H) || !libre(B, ...bx)) return false; const S = sur.get(o) || []; if (!loinS(o, s, S)) return false;
        B.push(bx); S.push(s); sur.set(o, S); out.push({ id: id || ++KLid, k: o.k, X: VB[0] + x * K, Y: VB[1] + y * K }); return true; };
      if (prev) for (const e of prev) { const Ls = G.get(e.k); if (!Ls) continue; const [x, y] = ecran(e.X, e.Y), p = proj(Ls.filter(o => o.ls >= 60), x, y); if (p && p.d < 70) prend(p.o, p.x, p.y, p.s, e.id); }
      for (const o of LS) { if (o.ls < 110) continue; const voulu = o.ferme ? 2 : o.ls > 700 ? 3 : o.ls > 380 ? 2 : 1;
        const ordre = [...(o.ferme ? [.25, .75, .5, 0, .15, .35, .65, .85] : voulu === 3 ? [.2, .5, .8] : voulu === 2 ? [.3, .7] : [.5]), ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)];
        for (const f of ordre) { if ((sur.get(o) || []).length >= voulu) break; const [x, y] = surL(o, f * o.ls); prend(o, x, y, f * o.ls); } }
      return out; }
    function cles(h) {   // étiquettes de l'heure h, posées de proche en proche depuis une heure déjà calculée (12 h au plus en arrière)
      const pretL = j => champs().every(c => ISO[c + j]), H0 = Math.floor(TMIN()); if (KL.has(h)) return KL.get(h); if (!pretL(h)) return null;
      let k = h; while (k > H0 && h - k < 12 && !KL.has(k - 1) && pretL(k - 1)) k--;
      for (let j = k; j <= h; j++) KL.set(j, pose(j, KL.get(j - 1) || null)); return KL.get(h); }
    function etiquettes(t, a, b, u, LS) {   // [[texte, x, y, angle, ton, opacité]] à l'instant t
      const cle = S.p + '|' + VB.map(x => Math.round(x)).join() + '|' + BV.map(q => q.map(Math.round).join()).join(';');
      if (cle !== KLcle && !geste) { KL.clear(); KLcle = cle; }
      const A = cles(a), Bk = b > a && u > .002 ? cles(b) || A : A; if (!A) return [];
      const G = groupe(LS), mA = new Map(A.map(e => [e.id, e])), mB = new Map(Bk.map(e => [e.id, e])), out = [], sm = (e0, e1, x) => { const q = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return q * q * (3 - 2 * q); };
      const met = (e, X, Y, al) => { const Ls = G.get(e.k); if (!Ls || al <= .01) return; const [x0, y0] = ecran(X, Y), p = proj(Ls, x0, y0); if (!p) return; al *= 1 - sm(16, 48, p.d); if (al <= .01) return;
        let an = p.an; const pa = KLan.get(e.id); if (pa != null) { while (an - pa > Math.PI / 2) an -= Math.PI; while (pa - an > Math.PI / 2) an += Math.PI; }   // l'angle suit la ligne sans se retourner d'un coup
        if (an > Math.PI * .56) an -= Math.PI; if (an < -Math.PI * .56) an += Math.PI; KLan.set(e.id, an); const sp = Ls[0].sp; out.push([txtL(Ls[0].v, sp), p.x, p.y, an, sp[1], al]); };
      const net = !(S.play || S.pj), fa = net ? +(u < .5) : Math.max(0, 1 - 2 * u), fb = net ? +(u >= .5) : Math.max(0, 2 * u - 1);   // à l'arrêt entre deux échéances (modèle au pas de 3 ou 6 h) : les étiquettes de l'heure la plus proche, nettes, sans fondu
      for (const e of A) { const f = mB.get(e.id); if (f) met(e, e.X + (f.X - e.X) * u, e.Y + (f.Y - e.Y) * u, 1); else met(e, e.X, e.Y, fa); }
      if (Bk !== A) for (const e of Bk) if (!mA.has(e.id)) met(e, e.X, e.Y, fb);
      if (KLan.size > 400) KLan.clear(); return out; }
    // --- chiffres posés sur les cartes en couleur (comme Météociel) : valeurs aux nœuds de la grille de 0,25°, un nœud sur n selon le zoom (grille fixe sur la
    // carte : elle ne glisse pas quand on déplace la carte), interpolées entre deux heures ; s'effacent en douceur près des étiquettes et des centres A/D
    const VALR = {}; const valR = h => { const q = S.p + h; if (VALR[q]) return VALR[q]; if (VALR[q] !== null) { VALR[q] = null; valeurs(h).then(v => { VALR[q] = v; frais(h, 0); }).catch(() => { delete VALR[q]; }); } return null; };
    const chOn = () => !!(S.chf && PARS[S.p] && PARS[S.p].ch);
    const lum = (P, x) => { const g = P.gr; let i = 1; while (i < g.length - 1 && g[i][0] < x) i++; const f = Math.max(0, Math.min(1, (x - g[i - 1][0]) / (g[i][0] - g[i - 1][0]))), c = k => { const a = parseInt(g[i - 1][1].slice(k, k + 2), 16), b = parseInt(g[i][1].slice(k, k + 2), 16); return (a + (b - a) * f) / 255; };
      return .2126 * c(1) + .7152 * c(3) + .0722 * c(5); };
    function chiffres(c, a, b, u, W, H, T, cent) {
      const P = PARS[S.p], A = valR(a), Bv = (u > .002 && valR(b)) || A; if (!A) return; const M = mob(), { pas, nlat, nlon } = IX.valeurs, [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0);
      const yN = i => (my(la1) - my(la1 - i * pas)) * sc, dx = pas * sc / K, im = Math.round(nlat / 2), dy = (yN(im + 1) - yN(im)) / K;
      const mx = Math.max(1, Math.ceil((M ? 38 : 50) / dx)), mz = Math.max(1, Math.ceil((M ? 27 : 32) / dy)), fs = M ? 10.5 : 11.5, BB = B0.concat(BV.map(q => [q[0] - 6, q[1] - 4, q[2] + 6, q[3] + 4])),   /* une marge autour des villes (point et nom) : aucun chiffre collé à un nom */ sm = (e0, e1, x) => { const q = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return q * q * (3 - 2 * q); };
      const j0 = Math.max(0, Math.floor(VB[0] / (pas * sc) / mx) * mx), j1 = Math.min(nlon - 1, Math.ceil((VB[0] + VB[2]) / (pas * sc))), obst = T.map(e => [e[1], e[2], (e[0].length * 6.6 + 14)]).concat(cent.map(e => [...ecran(e[1], e[2]), 30]));
      c.font = `600 ${fs}px Geist, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      for (let i = 0; i < nlat; i += mz) { const Y = yN(i); if (Y < VB[1] - 20 || Y > VB[1] + VB[3] + 20) continue;
        for (let j = j0; j <= j1; j += mx) { const [x, y] = ecran(j * pas * sc, Y); if (!dansEcran(x, y, 12, W, H)) continue; const q = i * nlon + j, raw = A[q] * (1 - u) + Bv[q] * u, txt = P.ch[0](raw), w = txt.length * fs * .3 + 3;
          if (!libre(BB, x - w, y - fs * .6, x + w, y + fs * .6)) continue; let al = 1; for (const [ox, oy, r] of obst) al = Math.min(al, sm(r * .7, r * 1.15, Math.hypot(ox - x, oy - y))); if (al < .02) continue;
          const cl = lum(P, P.ch[1](raw)) > .5; c.globalAlpha = al; c.lineWidth = 2.6; c.strokeStyle = cl ? 'rgba(255,255,255,.55)' : 'rgba(4,18,27,.55)'; c.fillStyle = cl ? '#0C1522' : '#fff'; c.strokeText(txt, x, y); c.fillText(txt, x, y); } }
      c.globalAlpha = 1; }
    function traits(t, a, b, u) {
      const cv = $$('traits'), c = cv.getContext('2d'), dpr = cv.width / Math.max(1, MW), W = cv.width / dpr, H = cv.height / dpr, P = PARS[S.p], fs = fsL(), ciel = cielOn();
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.lineJoin = c.lineCap = 'round';
      // centres A/D : appariés d'une heure à l'autre (même type, à moins de 150 px de carte), position et valeur interpolées ; les autres apparaissent ou s'effacent
      const CA = (L[a] || {}).centres || [], CB = (u > .002 && L[b] || {}).centres || [], cent = [];
      if (P.lignes.some(l => l[0] === 'pmer')) { const pris = new Set();
        for (const x of CA) { let m = null, dm = 150; CB.forEach((y, i) => { const d = Math.hypot(x[1] - y[1], x[2] - y[2]); if (y[0] === x[0] && !pris.has(i) && d < dm) { dm = d; m = i; } });
          if (m != null) { pris.add(m); const y = CB[m]; cent.push([x[0], x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u, Math.round(x[3] + (y[3] - x[3]) * u), 1]); } else cent.push([...x, S.play || S.pj ? 1 - u : +(u < .5)]); }
        CB.forEach((y, i) => { if (!pris.has(i)) cent.push([...y, S.play || S.pj ? u : +(u >= .5)]); }); }   // centres A/D : nets à l'arrêt, comme les étiquettes
      const LS = lignesEcran(t);
      for (const { S2, sp } of LS) { const ton = sp[1], dk = ton === 'd', bl = ton === 'b';
        c.beginPath(); S2.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.setLineDash(bl ? [6, 4] : []);
        if ((ciel || P.champ) && !dk && !bl) { c.lineWidth = P.champ ? 4 : 3.4; c.strokeStyle = P.champ ? 'rgba(8,20,34,.38)' : 'rgba(8,20,34,.5)'; c.stroke(); }   // sur les nuages blancs ou les aplats : liseré sombre sous le trait blanc
        c.lineWidth = bl ? 2 : dk ? 1.1 : P.champ ? 1.9 : (P.lignes.length > 1 ? 1.15 : 1.25); c.strokeStyle = dk ? 'rgba(12,21,34,.62)' : bl ? '#1F3F9E' : 'rgba(255,255,255,.92)'; c.stroke(); }
      c.setLineDash([]); const T = etiquettes(t, a, b, u, LS); root.__T = T.map(e => [e[0], e[1], e[2], e[5]]);   // pour les essais automatiques
      if (chOn()) chiffres(c, a, b, u, W, H, T, cent);
      if (fleOn() && VENT[a]) { const Va = VENT[a], Vb = u > .002 && VENT[b] ? VENT[b] : Va, pas = 40.5 / K, n = Math.max(1, Math.ceil(30 / pas));   // une flèche sur n selon la place ; direction et force interpolées
        for (let i = 0; i < Va.length; i++) { const [X, Y, aa, va, rr, cc] = Va[i]; if (cc % n || rr % n) continue; const [x, y] = ecran(X, Y); if (!dansEcran(x, y, 6, W, H)) continue;
          const vb = Vb[i] && Vb[i][4] === rr && Vb[i][5] === cc ? Vb[i] : Va[i], ra = aa * Math.PI / 180, rb = vb[2] * Math.PI / 180, dx = Math.cos(ra) * va * (1 - u) + Math.cos(rb) * vb[3] * u, dy = Math.sin(ra) * va * (1 - u) + Math.sin(rb) * vb[3] * u;
          const sp = Math.hypot(dx, dy), l = 7 + Math.min(sp, 90) / 90 * 9; c.save(); c.translate(x, y); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.moveTo(l - 5, -4); c.lineTo(l, 0); c.lineTo(l - 5, 4);
          c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#0C1522'; c.lineWidth = 1.5; c.stroke(); c.restore(); } }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const [txt, x, y, an, ton, al] of T) { const dk = ton === 'd', bl = ton === 'b'; c.globalAlpha = al; c.save(); c.translate(x, y); c.rotate(an); c.font = `600 ${fs}px Geist, system-ui, sans-serif`; c.lineWidth = 3.2; c.strokeStyle = dk || bl ? 'rgba(255,255,255,.75)' : 'rgba(4,18,27,.85)'; c.fillStyle = dk ? '#0C1522' : bl ? '#1F3F9E' : '#fff'; c.strokeText(txt, 0, 0); c.fillText(txt, 0, 0); c.restore(); }
      c.globalAlpha = 1;
      for (const [ty, X, Y, v, al] of cent) { const [x, y] = ecran(X, Y); c.globalAlpha = al; c.font = '700 24px Geist, system-ui, sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(4,18,27,.8)'; c.fillStyle = ty === 'D' ? '#FF8A7A' : '#8CC3FF'; c.strokeText(ty, x, y - 8); c.fillText(ty, x, y - 8);
        c.font = '600 11.5px Geist, system-ui, sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(4,18,27,.85)'; c.fillStyle = '#fff'; c.strokeText(v, x, y + 9); c.fillText(v, x, y + 9); c.globalAlpha = 1; } }
    function peins() {
      if (!IX || !VB || fini) return; if (ATT) { const o = ATT; ATT = null; applique(o); } const t0 = performance.now(), t = S.t, [a, b, u] = AB(t);
      fond(a, b, u); traits(t, a, b, u); jnTraits(); stats.images++; stats.ms += performance.now() - t0;
      // heure et vignette : refaites au quart d'heure, et chaque élément seulement si son texte change (la vignette du run : à l'heure pleine)
      const q = Math.round(t * 4) / 4, cle = S.p + q + runC(IX.run);
      if (cle !== tex) { tex = cle; const ms = Date.parse(IX.run) + q * 36e5, rc = runC(IX.run), hm = paris(ms, { hour: '2-digit', minute: '2-digit' }).split(/\D+/), hh = `${hm[0]} h${hm[1] !== '00' ? ' ' + hm[1] : ''}`, e = Math.floor(q);
        // vignette de la carte : nom court du modèle (« IFS » et non « IFS (ECMWF) », qui la faisait passer sur 3 lignes sur téléphone) ; le nom complet est dans le choix du modèle
        majT($$('cv'), `${paris(ms, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hh}`); const ph = S.p === 'precip' ? PASH(PRE(q + PASM() / 2)) : 1, cr = $$('cr'), hc = [MNOM.split(' (')[0], rc, `+${e} h`, ...(ph > 1 ? [`pluie sur ${ph} h`] : [])].map(x => `<span class="mo-ck">${x}</span>`).join(' · ') + '<span class="mo-hp"> · heure de Paris</span>';
        if (hc !== cr.__h) { cr.__h = hc; cr.innerHTML = hc; cr.parentNode.title = `Heure de Paris. ${MNOM} : ${runL(IX.run)}, échéance +${e} h.`; }   // « heure de Paris » : dans la vignette quand il y a la place (ordinateur, carte seule), sinon au survol
        const dp = $('lg').querySelector('.mo-dp'); if (dp) majT(dp, periode(S.p, 1));   // période de la légende : suit l'heure affichée
        const w = $$('wait'), J = L[a]; if (J && (J.manque || []).includes(S.p)) { w.hidden = false; majT(w, `Pas de donnée à +${a} h pour cette carte : elle commence à +1 h.`); } else if (!w.hidden) w.hidden = true;
        const ko = S.p + PRE(t + PASM() / 2); if (ko !== rienK) { rienK = ko; rienOrage(); } }
      frise(); const r = $$('rng'); if ((document.activeElement !== r || S.play) && +r.value !== q) r.value = t; r.style.setProperty('--p', ((t - TMIN()) / Math.max(.25, TMAX() - TMIN()) * 100) + '%'); if (filOn()) FIL.majChamp();
      if (S.pt && hPt !== clePt(t)) point();
      if (accOn() && PRE(t + PASM() / 2) !== vglH) { const h = vglH = PRE(t + PASM() / 2), p0 = S.p; if (h >= 1) vglV(h).then(V => { const n = IX.valeurs.nlat * IX.valeurs.nlon, e = $('vgl'); if (fini || p0 !== S.p || h !== vglH || !e) return; let o = false; for (let i = 3 * n; i < 4 * n && !o; i++) o = V[i - V.d] >= 1; e.hidden = !o; }).catch(() => {}); }
      if (root.__lien) root.__lien(); }   // « Pluie verglaçante possible » ; __lien : la carte comparée suit : comme sur l'accueil, seulement s'il y en a à cette heure
    let vglH = null, rienK = '';
    // ---- comparaison : état à copier (carte, instant réel, cadrage) et application sur l'autre carte, seulement si quelque chose change (pas d'aller-retour sans fin)
    let ATT = CMP ? { p: CMP.p, tv: CMP.tv, z: CMP.z } : null, manq = null, hors = false;
    root.__mid = MID; root.__ix = () => IX; root.__ze = () => ZE; if (!CMP) root.__pan0 = () => panneau();
    root.__etat = () => IX && VB ? { p: S.p, tv: Date.parse(IX.run) + S.t * 36e5, z: { ...S.z }, joue: !!S.play } : null;
    root.__applique = o => applique(o);
    root.__lim = () => { if (!IX || !VB || fini) return null; const Lm = limite(S.t); return Lm >= TMAX() - 1e-6 ? Infinity : Date.parse(IX.run) + Lm * 36e5; };   // bout du chargé (heure réelle) : la carte comparée retient la lecture de la principale
    function applique(o) { if (!IX || !VB || fini) { ATT = { ...ATT, ...o }; return; } let ch = false; if (o.joue != null && !!o.joue !== !!S.pj) { S.pj = !!o.joue; ch = true; }
      if (o.p) { if (o.p === S.p) manq = null; else if (PARS[o.p] && !PARS[o.p].absent) { S.p = o.p; S.pv = null; manq = null; panneau(); precharge(S.t); rebuild(); ch = true; } else manq = o.p; }
      if (o.tv != null) { const t = (o.tv - Date.parse(IX.run)) / 36e5, E0 = IX.echeances[0]; hors = t < E0 - 1e-6 || t > TMAX() + 1e-6; const tt = Math.max(E0, Math.min(TMAX(), t)); if (Math.abs(tt - S.t) > 1e-4) { S.t = tt; if (PRE(tt) !== preA || ++preN > 20) { preA = PRE(tt); preN = 0; precharge(tt); } ch = true; } }   // carte comparée : préchargement à chaque nouvelle échéance (avant : à chaque image)
      const z = o.z; if (z && S.z && (Math.abs(z.s - S.z.s) > 1e-6 || Math.abs(z.cx - S.z.cx) > .01 || Math.abs(z.cy - S.z.cy) > .01)) { S.z = { ...z }; bouge(); }
      if (CMP) avis(); if (ch) { peins(); if (S.pj && preN > 0) prepare(); } }   // et ses textures envoyées d'avance, une par image, comme pour la carte principale
    function avis() { const m = $('map'); let e = $('cmpa'); if (!e) { e = document.createElement('div'); e.className = 'pn mo-rien mo-cmpa'; e.dataset.r = 'cmpa'; e.setAttribute('role', 'status'); m.appendChild(e); }
      const run = `run de ${pad(new Date(IX.run).getUTCHours())} h UTC`;
      e.innerHTML = manq ? `<strong>${(PARS0[manq] || {}).t || 'Cette carte'} : pas pour ${MNOM}${CMP.prec ? ' (run précédent)' : ''}</strong><span>${CMP.prec ? 'Run précédent : pression, pluie, température, 500 et 850 hPa' : `${PARS[S.p].t} affichée`}</span>`
        : hors ? `<strong>Pas de carte ${MNOM} à cette heure</strong><span>Le ${run} s’arrête ${S.t > IX.echeances[0] ? 'avant' : 'après'} : ${S.t > IX.echeances[0] ? 'dernière' : 'première'} carte affichée</span>` : '';
      e.hidden = !manq && !hors; m.classList.toggle('mo-hors', !!(manq || hors)); }
    // Orages : quand aucun point de la carte n'atteint 200 J/kg à l'heure affichée, la carte le dit, avec la prochaine heure du run où la CAPE dépasse
    // 200 J/kg (bouton qui y mène) ou, s'il n'y en a pas, « aucun risque d'orage d'ici » la fin de l'échéance. Maximum de chaque heure lu dans val_orages_hXX.bin.
    const SEUIL_OR = 200, CMAX = {}, capeMax = h => CMAX[h] || (CMAX[h] = fetch(`${BASE}val_orages_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => { const v = new Int16Array(b), n = IX.valeurs.nlat * IX.valeurs.nlon; let m = -1; for (let i = 0; i < Math.min(n, v.length); i++) if (v[i] > m) m = v[i]; return m; }).catch(() => -1));
    const quand = h => { const ms = Date.parse(IX.run) + h * 36e5; return `${paris(ms, { weekday: 'short', day: 'numeric' })} · ${paris(ms, { hour: '2-digit' }).replace(/\D/g, '')} h`; };
    let rienJ = 0;
    async function rienOrage() { const e = $('rien'), j = ++rienJ, p0 = S.p; if (!e) return; if (S.p !== 'orages') { e.hidden = true; return; }
      const h = PRE(S.t + PASM() / 2), m = await capeMax(h); if (j !== rienJ || fini || p0 !== S.p) return;
      if (m >= SEUIL_OR || m < 0) { e.hidden = true; return; }
      let k = null; for (const x of IX.echeances.filter(x2 => x2 > h)) { if (await capeMax(x) >= SEUIL_OR) { k = x; break; } if (j !== rienJ || fini) return; }
      if (j !== rienJ || fini || p0 !== S.p) return;
      e.innerHTML = `<strong>Pas d’orage prévu à cette heure</strong>${k != null ? `<span>Prochain risque : <button type="button" data-h="${k}">${quand(k)}</button></span>` : `<span>Aucun risque d’orage d’ici ${quand(TMAX())}</span>`}`; e.hidden = false; }
    // lecture au point : valeurs de la carte affichée sous le curseur ou le doigt (grille de 0,25°), à l'heure la plus proche ; suit l'échéance
    // température au point : lue dans le champ fin (fin_t2m_hXX.webp, ~4 km, ramené au relief réel hors AROME) au lieu de la grille de 0,25°, pour que la
    // bulle dise la couleur sous le doigt (19/12, Raph). Image sans perte en niveaux de gris, gardée décodée par échéance.
    const FINPX = {}, finPx = h => FINPX[h] || (FINPX[h] = fetch(`${BASE}fin_t2m_h${pad(h)}.webp${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data, g = new Uint8Array(im.width * im.height);
        for (let i = 0; i < g.length; i++) g[i] = d[4 * i]; return { g, w: im.width, h: im.height }; }).catch(e => { delete FINPX[h]; throw e; }));
    const tFin = async (h, pt) => { const fc = IX.fin && IX.fin.cartes && IX.fin.cartes.t2m; if (!fc || !IX.H) return null; const F = await finPx(h), [f, o] = fc, cx = pt.x * F.w / IX.W - .5, cy = pt.y * F.h / IX.H - .5;
      if (!(cx >= 0 && cy >= 0 && cx <= F.w - 1 && cy <= F.h - 1)) return null; const x0 = Math.min(F.w - 2, Math.floor(cx)), y0 = Math.min(F.h - 2, Math.floor(cy)), a = cx - x0, e = cy - y0, q = (xx, yy) => F.g[yy * F.w + xx];
      return ((q(x0, y0) * (1 - a) + q(x0 + 1, y0) * a) * (1 - e) + (q(x0, y0 + 1) * (1 - a) + q(x0 + 1, y0 + 1) * a) * e + .5) / f + o; };
    const valeurs = h => { const vn = PARS[S.p].val || S.p, q = vn + h; return VAL[q] || (VAL[q] = fetch(`${BASE}val_${vn}_h${pad(h)}.bin${VQ}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Int16Array(b)).catch(e => { delete VAL[q]; throw e; })); };
    // « Pluie verglaçante possible » : seule la 4e couche de val_precip sert (pluie sur sol gelé) ; on ne demande que ce quart du fichier (11 Ko au lieu de 43 Ko
    // à chaque heure de la lecture). Si le serveur ne sait pas servir un morceau (ou si le fichier complet est déjà là), le fichier entier, comme avant.
    const VGL = {}, vglV = h => { const q = S.p + h, tout = () => valeurs(h).then(V => Object.assign(V, { d: 0 })); if (VAL[(PARS[S.p].val || S.p) + h]) return tout();
      const n = IX.valeurs.nlat * IX.valeurs.nlon; return VGL[q] || (VGL[q] = fetch(`${BASE}val_${PARS[S.p].val || S.p}_h${pad(h)}.bin${VQ}`, { headers: { Range: `bytes=${6 * n}-${8 * n - 1}` } })
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer().then(b => r.status === 206 && b.byteLength === 2 * n ? Object.assign(new Int16Array(b), { d: 3 * n }) : Object.assign(new Int16Array(b), { d: 0 })); })
        .catch(() => { delete VGL[q]; return tout(); })); };
    const valT = async tt => { const [a, b, u] = AB(tt), A = a >= 1 ? await valeurs(a) : null, B = u > .001 ? await valeurs(b) : A;   // valeurs interpolées à l'instant tt (0 avant +1 h pour le cumul)
      const n = (A || B).length, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (A ? A[i] : 0) * (1 - u) + (B ? B[i] : 0) * u; return o; };
    // la bulle ne change qu'au quart d'heure (cumul : il grossit en continu) ou à l'échéance (les autres cartes : valeurs de l'échéance la plus proche)
    const clePt = t => S.p + (cuOn() ? Math.round(t * 4) / 4 : PRE(t + PASM() / 2));
    async function point() {
      const pt = S.pt, h = clePt(S.t), p0 = S.p, t = S.t; hPt = h; let V;
      try { if (cuOn()) { const [x, y] = await Promise.all([valT(t), valT(S.t0)]); V = x.map((v, i) => Math.max(0, v - y[i])); } else V = await valeurs(PRE(t + PASM() / 2)); } catch { return; }
      let vF = null; if (S.p === 't2m' && !cuOn()) try { vF = await tFin(PRE(t + PASM() / 2), pt); } catch { }
      if (fini || pt !== S.pt || h !== clePt(S.t) || p0 !== S.p) return;
      const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), { pas, nlat, nlon } = IX.valeurs, b = $('pt');
      const lon = lo0 + pt.x / sc, lat = Math.atan(Math.sinh((my(la1) - pt.y / sc) * Math.PI / 180)) * 180 / Math.PI, fj = (la1 - lat) / pas, fi = (lon - lo0) / pas;
      if (fj < 0 || fi < 0 || fj > nlat - 1 || fi > nlon - 1) { b.hidden = true; return; }
      const j = Math.min(nlat - 2, Math.floor(fj)), i = Math.min(nlon - 2, Math.floor(fi)), u = fj - j, w = fi - i;
      const v = c => { const o = c * nlat * nlon, q = (jj, ii) => V[o + jj * nlon + ii]; return (q(j, i) * (1 - u) + q(j + 1, i) * u) * (1 - w) + (q(j, i + 1) * (1 - u) + q(j + 1, i + 1) * u) * w; };
      const Lg = PARS[S.p].v(Array.from({ length: Math.round(V.length / (nlat * nlon)) }, (_, c) => c === 0 && vF != null ? vF * 10 : v(c))), pe = periode(S.p);   // cumuls et neige : la période en tête (« De mer. 21 h à sam. 7 h »)
      b.hidden = false; b.classList.toggle('mo-ptc', !!PARS[S.p].depuis); b.innerHTML = (pe ? `<p class="mo-ph">${pe}</p>` : '') + Lg.map(([n, t], i) => `<div${i ? n ? '' : ' class="mo-ps"' : ' class="on"'}><span>${n}</span><b>${t}</b></div>`).join('');
      const svg = $('haut'), Mx = svg.getScreenCTM(), s = svg.createSVGPoint(); s.x = pt.x; s.y = pt.y; const e = s.matrixTransform(Mx), m = $('map').getBoundingClientRect();   // position recalculée depuis la carte : juste même après un défilement
      let X = e.x - m.left + 14, Y = e.y - m.top + 14; if (X + 190 > m.width) X -= 204; if (Y + 90 > m.height) Y -= 104; b.style.left = X + 'px'; b.style.top = Y + 'px';
      let c = svg.querySelector('.mo-vise'); if (!c) c = el('circle', { class: 'mo-vise', fill: 'none', stroke: '#fff', 'vector-effect': 'non-scaling-stroke', 'stroke-width': 2 }, svg);
      c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('r', 5 / Mx.a); }
    const vise = e => { const svg = $('haut'), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); S.pt = { x: q.x, y: q.y }; point(); };
    const quitte = e => { if (e.pointerType !== 'mouse') return; S.pt = null; $('pt').hidden = true; const c = $('haut').querySelector('.mo-vise'); if (c) c.remove(); };
    // frise graduée sous la barre de lecture (jours, heures, « maintenant ») : la même que sur la carte de l'accueil (E.friseM), refaite seulement quand les bornes, la largeur ou la minute changent
    let friK = ''; const frise = () => { const f = $$('frz'); if (!f || !IX || !E.friseM) return; const w = FZW, a = TMIN(), z = TMAX(), k = [a, z, w, Math.floor(Date.now() / 6e4)].join('|'); if (k === friK) return; friK = k;
      const r0 = Date.parse(IX.run); f.innerHTML = E.friseM(a, z, x => r0 + x * 36e5, w, false).map(m => `<span class="frz-${m.k}" style="left:${m.p.toFixed(3)}%">${m.s || ''}</span>`).join(''); };
    function panneau() {
      const EON = !!root.__ensOn, EOK = !!root.__ensOk; root.classList.toggle('mo-ens-on', EON); if (!S.fam) S.fam = FAMDE(S.p);
      // ordinateur : pas de bouton « Ensemble » parmi les modèles (on y entre par la famille Probabilités) ; quand les probabilités sont ouvertes, « Ensembles » s'affiche à la place du modèle choisi
      // (nom court et bulle donnés par pages/modeles-ens.js selon l'index lu : réunion GEFS + CEPMMT, ou GEFS seul en secours)
      const EI = root.__ensInfo || { court: 'GEFS', option: 'Ensemble GEFS', titre: 'Ensemble américain GEFS : 31 versions du même modèle, pour les probabilités' };
      $('mods').innerHTML = MODS.map(([id, m]) => id === MID || DISPO[id] ? `<button type="button" data-m="${id}" aria-pressed="${id === MID && !EON}"${DISPO[id] ? ` title="${m} · ${MODX[id].source} · ${(DISPO[id].resolution || MODX[id].resolution)}"` : ''}>${m}</button>` : `<button type="button" class="mo-bt" disabled aria-label="${m} : bientôt disponible">${m}<small>${DISPO[id] === undefined ? '…' : 'bientôt'}</small></button>`).join('') + (EOK && EON ? `<button type="button" class="mo-ensb" data-ens="1" aria-pressed="${EON}" title="${EI.titre}">Ensemble<small>${EI.court}</small></button>` : '');
      // vignettes : fixes (img/mo-th-*.webp) : mini-cartes de France dessinées dans le style de chaque carte (palette, paliers, isobares, flèches, hachures) par outils/vignettes_modeles.py
      const btn = ([kk, P]) => P.absent ? `<button type="button" class="mo-abs" disabled title="${P.t} : ${ZE ? 'vue France seulement' : 'pas calculée pour ' + MNOM}" aria-label="${P.t} : ${ZE ? 'vue France seulement' : 'pas calculée pour ' + MNOM}"><i style="${TH.includes(kk) ? `background:url(img/mo-th-${kk}.webp) center/cover` : P.vig ? `background:${P.vig}` : ''}"></i><strong>${P.t}<small>${ZE ? 'France seulement' : 'pas pour ' + MNOM}</small></strong></button>` : `<button type="button" data-p="${kk}" aria-pressed="${kk === S.p && !root.__ensOn}"><i style="${TH.includes(kk) ? `background:url(img/mo-th-${kk}.webp) center/cover` : P.vig ? `background:${P.vig}` : P.champ ? `background:${grad(kk)}` : `background-image:url(${img(kk, Math.round(S.t))})`}"></i><strong>${P.t}</strong></button>`;
      $('pars').innerHTML = FAM.filter(f => f[0] === S.fam).map(([f, t, ks]) => ks.filter(k => PARS[k]).map(k => btn([k, PARS[k]])).join('')).join('') + `<p class="mo-ds">${(cielOn() && CIEL[S.p] || PARS[S.p]).s}</p>`;
      $('fams').innerHTML = FAM.map(([f, t]) => `<button type="button" data-f="${f}" aria-pressed="${f === S.fam && !EON}">${t}</button>`).join('') + (EOK ? `<button type="button" data-ens="1" aria-pressed="${EON}">Probabilités</button>` : '');
        $('msel').innerHTML = MODS.filter(([id]) => id === MID || DISPO[id]).map(([id, m]) => `<option value="${id}"${id === MID && !EON ? ' selected' : ''}>${m}</option>`).join('') + (EOK ? `<option value="ens"${EON ? ' selected' : ''}>${EI.option}</option>` : '');
      if (mob()) { const par = $('pars'), b = par.querySelector('[aria-pressed=true]'); if (b) { const pr = par.getBoundingClientRect(), br = b.getBoundingClientRect(), x = par.scrollLeft + br.left - pr.left - (pr.width - br.width) / 2;   // mobile : le ruban montre la carte choisie
        par.scrollTo({ left: Math.max(0, x), behavior: par.dataset.vu ? 'smooth' : 'auto' }); par.dataset.vu = 1; } }
      const zl = (DISPO[MID] || {}).europe || [], zv = zl.includes(S.p); $('znw').style.display = zv ? '' : 'none';   // choix de la zone : seulement si ce modèle a la vue Europe pour cette carte
      if (zv) $('zn').innerHTML = [['france', 'France'], ['europe', 'Europe-Atlantique']].map(([z, t]) => `<button type="button" data-z="${z}" aria-pressed="${(z === 'europe') === ZE}">${t}</button>`).join('');
      { const b = $('nub'), o = nuOff(); b.hidden = !cielOn(); b.classList.toggle('off', o); b.setAttribute('aria-pressed', String(!o)); b.title = o ? 'Afficher les nuages' : 'Masquer les nuages';
        b.innerHTML = `<svg aria-hidden="true" width="22" height="16" viewBox="0 0 24 16"><path d="M7 15h11a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 7.3 5.2 5 5 0 0 0 7 15z" fill="${o ? 'none' : 'currentColor'}" stroke="currentColor" stroke-width="${o ? 1.8 : 0}"/>${o ? '<path d="M3 1l18 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : ''}</svg>Nuages`; }
      $('fil').checked = filOn(); $('fil').disabled = !!PARS[S.p].filets; $('flw').hidden = !(PARS[S.p].fleches && filOn()); $('fle').checked = fleOn(); $('lgb').setAttribute('aria-expanded', S.leg); $('lgb').textContent = S.leg ? 'Fermer' : 'Légende'; $('lg').hidden = !S.leg && !MOBL.matches;
      root.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === S.v));
      $('chw').hidden = !PARS[S.p].ch; $('chf').innerHTML = [['Couleur seule', 0], ['Couleur + chiffres', 1]].map(([t, n]) => `<button type="button" data-chf="${n}" aria-pressed="${!!n === !!S.chf}">${t}</button>`).join('');
      $('vil').innerHTML = VILLES.map(([t, n]) => `<button type="button" data-vil="${n}" aria-pressed="${n === S.vil}">${t}</button>`).join('');
      $('lg').innerHTML = legende(S.p, 1); $('lg').classList.toggle('mo-acc', accOn()); $('lg').classList.toggle('mo-cls', !!(PARS[S.p].cls || (PARS[S.p].tk || []).length > 7));   // légende plus large quand il y a beaucoup de chiffres (classes, cumul) vglH = null;
      const run = IX.run, MX = MODX[MID]; $('src').innerHTML = `${S.pv ? `<span class="mo-pv">${PARS0[S.pv] ? PARS0[S.pv].t : 'Cette carte'} n’est pas calculée pour ${MNOM} : ${PARS[S.p].t} affichée.</span><br>` : ''}Run ${MNOM} de ${pad(new Date(run).getUTCHours())} h UTC (${paris(run, { hour: '2-digit' }).replace(/\D/g, '')} h à Paris) du ${paris(run, { day: 'numeric', month: 'long' })}, résolution ${IX.res || IX.resolution || MX.resolution}${PASM() > 1 ? `, une carte toutes les ${[...new Set(IX.echeances.slice(1).map((h, i) => h - IX.echeances[i]))].join(' puis ')} h` : ''}.<br>${IX.licence || MX.licence} · relief Terrain Tiles · fond Natural Earth${cielOn() ? ' · vue du ciel Sentinel-2 cloudless 2016 par EOX (CC BY 4.0) · lumières NASA Black Marble' : ''}.`;
      const a = TMIN(), z = TMAX(), r = $('rng'); r.min = a; r.max = z; r.step = .25; frise(); if (root.__pan) root.__pan(); }
    const va = t => { S.t = Math.max(TMIN(), Math.min(TMAX(), t)); precharge(S.t); peins(); };
    // limite du chargé : la dernière échéance jusqu'où tout est prêt d'affilée depuis l'instant affiché (on regarde au plus 8 échéances devant)
    const limite = t => { const E = IX.echeances; let i = E.indexOf(PRE(t)); if (i < 0 || !pret(E[i])) return t; for (let k = 0; k < 8 && i < E.length - 1 && pret(E[i + 1]); k++) i++; return E[i]; };
    const FREIN = .6, REPRISE = 1.5; let att2 = 0;   // freinage : commence à 0,6 s (à l'allure normale) du bout du chargé ; reprise : de l'arrêt à l'allure normale en 0,7 s
    function boucle(n) {   // lecture : avance au rythme VIT ; jamais au-delà de ce qui est chargé (on ralentit en douceur avant, on repart en douceur après) ; à la fin, petite pause puis retour à maintenant
      if (!S.play || fini) return; raf = requestAnimationFrame(boucle); const dt = Math.min(80, n - (tPrec || n)) / 1000; tPrec = n; stats.s += dt;
      if (S.t >= TMAX() - 1e-6) { if (!finT) precharge(TMIN()); finT += dt; if (finT > 1.1) { finT = 0; va(TMIN()); } return; }   // pendant la pause de fin : le début du run se recharge déjà
      if (PRE(S.t) !== preA || ++preN > 20) { preA = PRE(S.t); preN = 0; precharge(S.t); }   // à chaque nouvelle échéance (et de temps en temps), pas à chaque image
      // vitesse : l'allure normale tant que le chargé est loin ; près du bout, en racine de la distance (décélération régulière, sans arrêt net) ;
      // quand la suite arrive, reprise progressive ; jamais plus vite que l'allure normale (pas d'accélération pour rattraper)
      // comparaison : la 2e carte aussi doit avoir ses images (si elle bloque plus de 3 s, une donnée lui manque : on ne l'attend plus pendant cette lecture)
      let Lm = limite(S.t), bout = Lm >= TMAX() - 1e-6, par2 = false; const l2 = att2 < 3 && root.__lim2 && root.__lim2();
      if (l2 != null && l2 !== false && l2 !== Infinity) { const t2 = Math.max(S.t, (l2 - Date.parse(IX.run)) / 36e5); if (bout || t2 < Lm) { Lm = t2; bout = false; par2 = true; } }
      const v0 = VIT * S.v, d = bout ? Infinity : Math.max(0, Lm - S.t - 1e-3), cible = Math.min(1, Math.sqrt(d / (v0 * FREIN))); att2 = par2 && d < 1e-3 ? att2 + dt : att2 < 3 ? 0 : att2;
      vf = cible < vf ? cible : Math.min(cible, vf + dt * REPRISE);
      const nt = Math.min(TMAX(), S.t + d, S.t + dt * v0 * vf); if (nt > S.t && pret(AB(nt)[0]) && pret(AB(nt)[1])) { S.t = nt; peins(); }
      if (preN > 0) prepare(); }   // pas à l'image où l'échéance change : le travail est étalé sur les images suivantes
    const lecture = on => { S.play = on; cancelAnimationFrame(raf); tPrec = 0; finT = 0; vf = .4; att2 = 0; $('pi').setAttribute('d', on ? 'M5 3h3v12H5zM10 3h3v12h-3z' : 'M5 3l10 6-10 6z'); $('play').setAttribute('aria-label', on ? 'Pause' : 'Lecture');
      if (on) { if (S.t >= TMAX()) va(TMIN()); raf = requestAnimationFrame(boucle); } else { S.t = Math.round(S.t * 4) / 4; peins(); } };
    // ---- filets de vent animés, comme la carte Prévision (carte.js) : mêmes particules (une pour 560 px²), même pas, même traînée ;
    // vent à 10 m de la grille 0,2° (iso_u10, iso_v10), interpolé entre deux heures ; arrêtés pendant un geste
    const cielOn = () => !!(IX && GL && GL.ciel && IX.cartes.includes('ciel') && S.p === 'precip');
    // nuages masqués sur Pluie et neige : même réglage que la carte de l'accueil (localStorage embellie-nuages-masques, bouton « Nuages »)
    const nuOff = () => { try { return JSON.parse(localStorage.getItem('embellie-nuages-masques')) === true; } catch { return false; } };
    const nebOn = () => !!(IX && GL && GL.neb && IX.cartes.includes('ciel') && S.p === 'nuages');   // Nuages : rendu initNeb (étages en couleur ou couverture totale en gris)
    const accOn = () => cielOn() && S.p === 'precip';   // « Pluie et neige » : exactement le rendu de la carte de l'accueil (couche Pluie et nuages)
    const filOn = () => !!(PARS[S.p] && (PARS[S.p].filets || (PARS[S.p].filD ? S.filD !== false : S.fil)));   // Rafales : vent animé par défaut (on peut l'arrêter)
    const fleOn = () => !!(PARS[S.p] && PARS[S.p].fleches && (S.fle || !filOn()));   // flèches : en option quand le vent est animé, sinon toujours
    const FIL = { pts: [], U: null, V: null, cle: '', id: 0, sale: false,
      majChamp() { if (!IX || !filOn()) return; const t = S.t, [a, b, u] = AB(t), k = Math.round(t * 12) / 12;
        const [cu, cv, fv] = PARS[S.p].fil || ['u10', 'v10', .36], kc = cu + k;   // courant-jet : vent à 300 hPa, filets ralentis (fv)
        for (const c of [cu, cv]) for (const h of [a, b]) chargeI(c, h); const Ua = ISO[cu + a], Va = ISO[cv + a], Ub = ISO[cu + b] || Ua, Vb = ISO[cv + b] || Va; if (!Ua || !Va) return; if (this.cle === kc && this.U) return;
        const n = Ua.length; if (!this.U || this.U.length !== n) { this.U = new Float32Array(n); this.V = new Float32Array(n); } for (let i = 0; i < n; i++) { this.U[i] = (Ua[i] * (1 - u) + Ub[i] * u) * fv; this.V[i] = (Va[i] * (1 - u) + Vb[i] * u) * fv; } this.cle = kc; },   // km/h (10 m)
      boucle() { this.id = requestAnimationFrame(() => this.boucle()); const c = $$('filets'), W = MW, H = MH, r = c.width / Math.max(1, W), g = c.getContext('2d');
        if (!filOn() || geste || calme || !this.U || !VB) { if (this.sale) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); this.sale = false; } if (filOn() && !this.U) this.majChamp(); return; }
        this.sale = true; stats.fil = (stats.fil || 0) + 1; g.setTransform(r, 0, 0, r, 0, 0); const n = Math.round(W * H / (PARS[S.p].filN ? PARS[S.p].filN * (ZE ? .6 : 1.5) : PARS[S.p].filD ? 650 : 560)); if (this.pts.length !== n) this.pts = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, n: Math.random() * 70 }));   // courant-jet : moins de filets en vue France (le jet y couvre toute la carte)
        g.globalCompositeOperation = 'destination-in'; g.fillStyle = `rgba(0,0,0,${PARS[S.p].filN ? (ZE ? .97 : .97) : .93})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; const deux = !!PARS[S.p].filD; g.lineWidth = PARS[S.p].filN ? (ZE ? 1.15 : 1.25) : deux ? 1 : 1.2; g.strokeStyle = PARS[S.p].filN ? (ZE ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.78)') : PARS[S.p].fonce ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.78)'; g.beginPath(); const P1 = deux ? new Path2D() : g, P2 = deux ? new Path2D() : g;   // Rafales : filets en deux tons (gris-bleu foncé sur le fond clair du vent faible, blancs sur les couleurs vives)   // filets blancs et fins sur la palette vive du vent ; beginPath : sans lui, les traits de toutes les images précédentes étaient redessinés (amas sombres)
        const { pas, nlat, nlon } = IX.iso, [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), Y1 = my(la1);
        for (const p of this.pts) { const lon = lo0 + (VB[0] + p.x * K) / sc, lat = Math.atan(Math.sinh((Y1 - (VB[1] + p.y * K) / sc) * Math.PI / 180)) * 180 / Math.PI, j = Math.max(0, Math.min(nlon - 1, Math.round((lon - lo0) / pas))), i = Math.max(0, Math.min(nlat - 1, Math.round((la1 - lat) / pas))), q = i * nlon + j;
          const uu = this.U[q], vv = this.V[q], w = Math.hypot(uu, vv), f = .35 / (w + 1) + .034, nx = p.x + uu * f, ny = p.y - vv * f, P = w < 28 ? P1 : P2; P.moveTo(p.x, p.y); P.lineTo(nx, ny); p.x = nx; p.y = ny;
          if (++p.n > 80 || nx < 0 || ny < 0 || nx > W || ny > H) { p.x = Math.random() * W; p.y = Math.random() * H; p.n = Math.random() * 40; } }
        if (deux) { g.lineWidth = 1.25; g.strokeStyle = 'rgba(22,40,68,.62)'; g.stroke(P1); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(P2); } else g.stroke(); } };
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ---- gestes sur la carte : glisser = déplacer ; deux doigts = zoomer ; molette = zoomer autour du pointeur ; appui sans bouger = lire la valeur
    const PT = new Map(); let g0 = null;
    const pdown = e => { if (e.target.closest('button,input,.lec,.pn')) return; PT.set(e.pointerId, [e.clientX, e.clientY]); $('map').setPointerCapture(e.pointerId);
      const L2 = [...PT.values()]; g0 = { z: { ...S.z }, vb: VB.slice(), pts: L2.map(p => p.slice()), d: L2.length > 1 ? Math.hypot(L2[0][0] - L2[1][0], L2[0][1] - L2[1][1]) : 0, bouge: false, x: e.clientX, y: e.clientY }; };
    const pmove = e => { if (!PT.has(e.pointerId)) { if (e.pointerType === 'mouse' && !PT.size && !e.target.closest('button,input,.lec,.pn')) vise(e); return; }
      PT.set(e.pointerId, [e.clientX, e.clientY]); const L2 = [...PT.values()], r0 = $('map').getBoundingClientRect();   // la souris sur les boutons (lecture…) ne lit pas la carte dessous (avant : valeurs téléchargées à chaque heure de la lecture)
      if (!g0.bouge && Math.hypot(e.clientX - g0.x, e.clientY - g0.y) < 5 && L2.length === 1) return; g0.bouge = true; $('pt').hidden = true;
      if (L2.length >= 2 && g0.d) { const d = Math.hypot(L2[0][0] - L2[1][0], L2[0][1] - L2[1][1]), mx = (L2[0][0] + L2[1][0]) / 2 - r0.left, my2 = (L2[0][1] + L2[1][1]) / 2 - r0.top, s = Math.max(1, Math.min(8, g0.z.s * d / g0.d)), kk = VB0[2] / s / r0.width;
        const ax = g0.vb[0] + ((g0.pts[0][0] + g0.pts[1][0]) / 2 - r0.left) * (g0.vb[2] / r0.width), ay = g0.vb[1] + ((g0.pts[0][1] + g0.pts[1][1]) / 2 - r0.top) * (g0.vb[2] / r0.width);
        S.z = { s, cx: ax - mx * kk + VB0[2] / s / 2, cy: ay - my2 * kk + VB0[3] / s / 2 }; }
      else { const k0 = g0.vb[2] / r0.width; S.z = { s: g0.z.s, cx: g0.z.cx - (e.clientX - g0.pts[0][0]) * k0, cy: g0.z.cy - (e.clientY - g0.pts[0][1]) * k0 }; } bouge(); };
    const pup = e => { if (!PT.delete(e.pointerId)) return; if (g0 && !g0.bouge && !PT.size) vise(e); if (PT.size) { const L2 = [...PT.values()]; g0 = { z: { ...S.z }, vb: VB.slice(), pts: L2.map(p => p.slice()), d: 0, bouge: true, x: L2[0][0], y: L2[0][1] }; } else g0 = null; };
    const roue = e => { if (e.target.closest('.lec,.pn,button')) return; e.preventDefault(); const r0 = $('map').getBoundingClientRect(), k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1; zoome(Math.exp(-Math.max(-.6, Math.min(.6, e.deltaY * k / (e.ctrlKey ? 100 : 250)))), e.clientX - r0.left, e.clientY - r0.top); };
    const clavier = e => { if (e.target.closest && e.target.closest('input:not([type=range]),textarea')) return; if (e.key === 'ArrowRight') { lecture(false); va(IX.echeances.find(h => h > S.t + 1e-6) ?? TMAX()); } if (e.key === 'ArrowLeft') { lecture(false); va([...IX.echeances].reverse().find(h => h < S.t - 1e-6) ?? IX.echeances[0]); } };
    const ro = new ResizeObserver(() => { if (IX) { rebuild(); frise(); } }), roF = new ResizeObserver(() => { FZW = $('frz').clientWidth; frise(); });   // largeur de la frise : lue quand elle change, pas à chaque image
    const lis = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
    lis(BASE + 'index.json').then(ix => S.zone === 'europe' && (ix.europe || []).includes(S.pv || S.p)   // vue Europe : son index et son fond ; à défaut, la France
      ? Promise.all([lis(BASE + 'europe/index.json'), lis('img/modeles-fond-europe.json')]).then(([e, fd]) => { ZE = true; BASE += 'europe/'; e.fr = ix; return [e, fd]; }).catch(() => [ix, null]) : [ix, null])
    .then(([ix, fd]) => fd ? [ix, fd] : lis('img/modeles-fond.json').then(f => [ix, f])).then(([ix, fd]) => {
      if (fini) return; IX = ix; FD = fd; const zg = ZE ? 'eu' : 'fr'; if (S.zg !== zg) { S.z = null; S.zg = zg; } VQ = '?v=' + IX.run.replace(/\D/g, ''); $('wait').hidden = true; if (!IX.cartes) IX.cartes = ['pmer', 'z500', 't850'];   // rendu d'avant la v4 (le temps que le workflow de main tourne)
      DISPO[MID] = IX.fr || IX; const voulu = S.pv || S.p; S.pv = null;
      // cartes à classes (neige au sol, neige fraîche ; maquette « cartes nettes ») : valeurs sans perte (fin_<carte>_hXX, coordonnée de classe), coloriées
      // pixel par pixel dans la carte graphique, une couleur franche par classe : les limites restent nettes à tout zoom (au lieu d'une image déjà coloriée)
      for (const [k, B] of Object.entries((IX.fin || {}).classes || {})) if (PARS[k] && (IX.fin.cartes || {})[k] && CLSC[k]) { const C = CLSC[k](B), gr = [[0, CLF], [1, CLF]];
        B.forEach((_, i) => gr.push([i + 1.0001, C[i]], [i + 2, C[i]]));
        PARS[k] = { ...PARS[k], champ: { c: k, fin: 1, pas: 1, omb: 1, z0: 1 }, gr, log: 0, tk: B.map((_, i) => i + 1).filter(i => !TKS[k] || TKS[k].includes(B[i - 1])), tkf: i => String(B[i - 1]), cls: B, lg0: 1 }; }
      if (IX.pas && IX.pas.some(x => x > 1)) {   // pluie cumulée depuis l'échéance précédente (3 ou 6 h) : image en intensité moyenne, lecture en cumul
        const ph = () => PASH(PRE(S.t + PASM() / 2)), V0 = PARS.precip.v;
        PARS.precip = { ...PARS.precip, s: 'Précipitations depuis la carte précédente (3 ou 6 h), en intensité moyenne par heure, par type', v: x => V0(x).map((r, i) => i === 0 ? [`Précip. sur ${ph()} h`, r[1]] : r) }; }
      for (const k of Object.keys(PARS)) if (!IX.cartes.includes(PARS[k].carte || k) && !(k === 'precip' && IX.cartes.includes('ciel'))) PARS[k] = { ...PARS[k], absent: 1 };
      if (!PARS[voulu] || PARS[voulu].absent) { S.p = Object.keys(PARS).find(k => !PARS[k].absent) || 'precip'; if (PARS[voulu]) S.pv = voulu; } else S.p = voulu;
      for (const k in PARS) if (PARS[k].champ && PARS[k].champ.fin && !(IX.fin && IX.fin.cartes[k])) PARS[k] = { ...PARS[k], champ: null };
      for (const k in PARS) if (PARS[k].champ && !PARS[k].champ.fin && !((IX.iso || {}).champs || {})[PARS[k].champ.c]) PARS[k] = { ...PARS[k], champ: null };   // rendu sans la grille voulue (courant-jet d'avant les cartes nettes) : les images   // rendu sans valeurs fines (avant la v8) : les images, comme avant
      if (S.tv != null) { S.t = (S.tv - Date.parse(IX.run)) / 36e5; S.tv = null; if (S.t > TMAX()) S.t = TMAX(); }   // changement de modèle : même instant (ou la dernière échéance)
      if (S.t == null || S.t < TMIN() || S.t > TMAX()) S.t = TMIN();   // on commence maintenant : les heures passées ne sont pas proposées
      S.t0 = TMIN();   // départ du cumul : l'instant de départ de la lecture (heures depuis le run)
      try { GL = initGL(); } catch (e) { console.warn('WebGL', e); GL = null; } if (!GL) $('toile').getContext('2d');   // sans WebGL : fondu enchaîné simple
      if (!GL && PARS.cumneige && !PARS.cumneige.absent) { PARS.cumneige = { ...PARS.cumneige, absent: 1 }; if (S.p === 'cumneige') S.p = 'cumul'; }   // sans WebGL : pas de cumul de neige (il n'a pas d'images toutes faites)
      grilleXY(); panneau(); precharge(S.t); rebuild(); root.__stopLecture = () => { if (S.play) lecture(false); }; root.__vitesse = () => VIT * S.v; root.__va = t => { lecture(false); S.t = t; precharge(t); peins(); };
      root.__cumul = (lon, lat) => { const [lo0, lo1, , la1] = IX.fenetre, sc = IX.W / (lo1 - lo0), [a, hb2] = AB(S.t); if (!cuOn() || !CW || !NXC || CWm !== NEI()) return Promise.resolve(null);   // essais : cumul au point (mm ; cm sur Cumul de neige), avant lissage
        const j = Math.round((lon - lo0) * sc / IX.W * NXC - .5), i = Math.round((my(la1) - my(lat)) * sc / IX.H * NYC - .5), q = i * NXC + j, w = PART(S.t, a, hb2), id = ++CWid;
        return new Promise(ok => { CWQ.set(id, ok); CW.postMessage({ pt: { id, q, a, hb: hb2, w } }); }); };   // pour les essais automatiques (réponse du fil de calcul : une promesse)
      $('rng').oninput = e => { if (S.play) lecture(false); va(+e.target.value); };
      $('pars').onclick = e => { const b = e.target.closest('button[data-p]'); if (!b) return; if (root.__ensFerme) root.__ensFerme(); S.p = b.dataset.p; S.fam = FAMDE(S.p); S.pv = null; garde('carte', S.p); panneau(); precharge(S.t); rebuild(); };
      if (!CMP) for (const [id] of MODS) if (DISPO[id] === undefined) fetch((window.DATA_BASE || '') + `d/modeles/${id}/index.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)
        .then(j => { DISPO[id] = j && j.echeances && j.echeances.length && j.cartes ? j : null; if (!fini) panneau(); });
      const choisit = k => { if (root.__ensFerme) root.__ensFerme(); S.p = k; S.fam = FAMDE(k); S.pv = null; garde('carte', S.p); panneau(); precharge(S.t); rebuild(); };
      $('fams').onclick = e => { if (e.target.closest('button[data-ens]')) { if (root.__ensOuvre) root.__ensOuvre(); return; } const b = e.target.closest('button[data-f]'); if (!b) return; S.fam = b.dataset.f;
        const ks = FAM.find(f => f[0] === S.fam)[2]; if (ks.includes(S.p) && !root.__ensOn) return panneau(); const k = ks.find(k => PARS[k] && !PARS[k].absent); if (k) return choisit(k);
        const kf = ZE && ks.find(k => PARS[k]); if (kf && root.__remonte) {   // vue Europe et famille sans carte Europe : on repasse sur la France avec la 1re carte de la famille
          if (root.__ensFerme) root.__ensFerme(); S.tv = Date.parse(IX.run) + S.t * 36e5; S.pv = kf; garde('carte', kf); lecture(false); return root.__remonte(); }
        if (root.__ensFerme) root.__ensFerme(); panneau(); };
      $('msel').onchange = e => { const v = e.target.value; if (v === 'ens') { if (root.__ensOuvre) root.__ensOuvre(); return; } const b = $('mods').querySelector(`button[data-m="${v}"]`); if (b) b.click(); else panneau(); };
      $('nub').onclick = () => { const v = !nuOff(); try { localStorage.setItem('embellie-nuages-masques', JSON.stringify(v)); } catch { } jnCle = null; panneau(); rebuild(); };
      $('cmpb').onclick = () => { root.classList.toggle('mo-cmp-open'); $('cmpb').setAttribute('aria-expanded', root.classList.contains('mo-cmp-open')); };
      $('zn').onclick = e => { const b = e.target.closest('button[data-z]'); if (!b || (b.dataset.z === 'europe') === ZE) return;
        S.zone = b.dataset.z; garde('zone', S.zone); S.tv = Date.parse(IX.run) + S.t * 36e5; S.pv = S.pv || S.p; lecture(false); if (root.__remonte) root.__remonte(); };
      $('mods').onclick = e => { if (e.target.closest('button[data-ens]')) { if (root.__ensOuvre) root.__ensOuvre(); return; } const b = e.target.closest('button[data-m]'); if (b && root.__ensOn && DISPO[b.dataset.m] && root.__ensFerme) { root.__ensFerme(); panneau(); } if (!b || b.dataset.m === MID || !DISPO[b.dataset.m]) return;
        S.tv = Date.parse(IX.run) + S.t * 36e5; S.pv = S.pv || S.p; S.mod = b.dataset.m; garde('modele', S.mod); lecture(false); if (root.__remonte) root.__remonte(); };
      $('vil').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.vil = +b.dataset.vil; garde('villes', S.vil); panneau(); rebuild(); };
      $('chf').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.chf = !!+b.dataset.chf; garde('chiffres', S.chf); panneau(); precharge(S.t); peins(); };
      $('play').onclick = () => lecture(!S.play);
      $('rien').onclick = e => { const b = e.target.closest('button[data-h]'); if (b) { lecture(false); va(+b.dataset.h); } };
      const mp = $('map'); mp.addEventListener('pointerdown', pdown); mp.addEventListener('pointermove', pmove); mp.addEventListener('pointerup', pup); mp.addEventListener('pointercancel', pup); mp.addEventListener('pointerleave', quitte); mp.addEventListener('wheel', roue, { passive: false });
      $('zp').onclick = () => zoome(1.5); $('zm').onclick = () => zoome(1 / 1.5); $('zm').disabled = true;
      $('fil').onchange = e => { if (PARS[S.p].filD) { S.filD = e.target.checked; garde('filetsRafales', S.filD); } else { S.fil = e.target.checked; garde('filets', S.fil); } FIL.cle = ''; FIL.majChamp(); panneau(); precharge(S.t); rebuild(); };
      $('fle').onchange = e => { S.fle = e.target.checked; garde('fleches', S.fle); panneau(); precharge(S.t); rebuild(); };
      // mobile (maquette « cartes nettes ») : légende en barre fine toujours visible ; un toucher déplie le détail (types, traits, note), un autre le replie
      for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchend', 'mousedown', 'mouseup']) $('lg').addEventListener(ev, e => { if (MOBL.matches) e.stopPropagation(); });   // le toucher sur la légende ne vise pas la carte
      $('lg').onclick = e => { e.stopPropagation(); if (!MOBL.matches || e.target.closest('a,button,input')) return; const o = !$('lg').classList.contains('mo-ouv'); $('lg').classList.toggle('mo-ouv', o); $('lg').setAttribute('aria-expanded', o); };
      $('lgb').onclick = () => { S.leg = !S.leg; garde('legende', S.leg); panneau(); rebuild(); };
      root.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { S.v = +b.dataset.v; garde('vitesse', S.v); panneau(); }; });
      FIL.boucle();
      if (!CMP) addEventListener('keydown', clavier); ro.observe($('map')); if ($('frz')) roF.observe($('frz'));
    }).catch(e => { console.warn('modèles', e); const w = $('wait'); w.hidden = false; w.textContent = CMP && CMP.prec ? `Pas encore de run précédent gardé pour ${MNOM}.` : 'Les cartes des modèles ne sont pas disponibles pour le moment.'; });
    return () => { fini = true; cancelAnimationFrame(raf); cancelAnimationFrame(FIL.id); clearTimeout(finG); S.play = 0; S.pt = null; ro.disconnect(); roF.disconnect(); removeEventListener('keydown', clavier); if (CW) { CW.terminate(); CW = null; }
      const mp = $('map'); if (mp) { mp.removeEventListener('pointerdown', pdown); mp.removeEventListener('pointermove', pmove); mp.removeEventListener('pointerup', pup); mp.removeEventListener('pointercancel', pup); mp.removeEventListener('pointerleave', quitte); mp.removeEventListener('wheel', roue); } };
  }

  // ---- comparaison (carte principale seulement) : un 2e modèle, ou le run précédent du même modèle, à la même heure réelle, même carte, même cadrage ;
  // côte à côte (ordinateur) ou rideau (glisser la poignée ; toujours sur mobile). La 2e carte est un 2e montage de cette page (fabrique rappelée avec E.cmp).
  function comparer(root, panG, mapG) {
    const q = k => root.querySelector(`[data-r="${k}"]`), duo = q('duo'), h2 = q('map2'), rid = q('rid'), cleg = q('cleg'), C = { m: 0, mod: null, vue: 'cote', x: 50, stop: null, cur: null, prec: false, ze: false }; let verrou = 0, legK = '';
    const rideau = () => MQ.matches || C.vue === 'rideau';
    const zeOn = () => !!(root.__ze && root.__ze()), pCour = () => { const e = root.__etat && root.__etat(); return e ? e.p : null; };
    const autres = () => MODS.filter(([id]) => id !== root.__mid && DISPO[id] && (!zeOn() || (DISPO[id].europe || []).includes(pCour())));   // vue Europe : seulement les modèles qui l'ont pour cette carte
    const runTxt = (ix, nom) => `<span title="${nom} : ${runL(ix.run)}">${nom} · <span class="mo-rl">run ${paris(ix.run, { weekday: 'short', day: 'numeric' })} à ${pad(new Date(ix.run).getUTCHours())} h UTC</span><span class="mo-rc">${runC(ix.run)}</span></span>`;   // mobile : forme courte de la vignette, pour lire les deux runs en entier
    // deux modèles de runs différents (ex. ICON 06 h, GFS encore 00 h : GFS sort ~1 h après ICON ; IFS n'a que 00 h et 12 h) : l'écart est dit clairement
    const CYC = { ifs: 12 }, ecart = (a, b, ida, idb, na, nb) => { const d = (Date.parse(a.run) - Date.parse(b.run)) / 36e5; if (!d) return '';
      const [nr, nv, idv] = d > 0 ? [na, nb, idb] : [nb, na, ida], r = new Date(d > 0 ? a.run : b.run).getUTCHours(), h = Math.abs(d);
      const pq = r % (CYC[idv] || 6) ? `${nv} n’a pas de run à ${pad(r)} h UTC` : `le run de ${pad(r)} h UTC ${/^[AEIOU]/.test(nv) ? 'd’' : 'de '}${nv} n’est pas encore disponible`;
      return `<span class="mo-cdec">Pas le même run : ${h} h d’écart, ${nr} est plus récent (${pq}).</span>`; };
    function ui() { const m = q('cmpm'); if (!m) return;
      m.innerHTML = [['Non', 0], ['Autre modèle', 'mod'], ['Run précédent', 'prec']].map(([t, v]) => `<button type="button" data-cm="${v}" aria-pressed="${C.m === v}"${(v === 'mod' && !autres().length) || (v === 'prec' && zeOn()) ? ' disabled' : ''}>${t}</button>`).join('');
      const c2 = q('cmp2'); c2.hidden = C.m !== 'mod'; c2.innerHTML = autres().map(([id, n]) => `<button type="button" data-c2="${id}" aria-pressed="${id === C.mod}">${n}</button>`).join('');
      const cv = q('cmpv'); cv.hidden = !C.m || MQ.matches; cv.innerHTML = [['Côte à côte', 'cote'], ['Rideau', 'rideau']].map(([t, v]) => `<button type="button" data-cv="${v}" aria-pressed="${C.vue === v}">${t}</button>`).join('');
      const n = q('cmpn'); n.hidden = C.m !== 'prec'; n.textContent = 'Le run d’avant, à la même heure : pression, pluie et neige, température, 500 et 850 hPa.'; }
    function legende() { const a = root.__ix && root.__ix(), b = h2.__ix && h2.__ix(); if (!a) return; const k = [a.run, b && b.run, C.cur, C.prec, auj()].join('|'); if (k === legK) return; legK = k;
      const n1 = (MODS.find(m => m[0] === root.__mid) || [, ''])[1], n2 = (MODS.find(m => m[0] === C.cur) || [, ''])[1];
      cleg.innerHTML = `<span><b>À gauche</b> ${runTxt(a, n1)}</span><span><b>À droite</b> ${b ? runTxt(b, n2) : `${n2}${C.prec ? ' · run précédent' : ''}`}</span>${b && !C.prec ? ecart(a, b, root.__mid, C.cur, n1, n2) : ''}`; }
    function place() { duo.classList.toggle('rid', !!C.m && rideau()); rid.hidden = !C.m || !rideau(); duo.style.setProperty('--x', C.x + '%'); duo.style.setProperty('--w', duo.clientWidth + 'px'); }   // rideau : la 2e carte garde la largeur entière, seul son bord gauche bouge rid.setAttribute('aria-valuenow', Math.round(C.x));
    function arrete() { if (C.stop) C.stop(); C.stop = null; C.cur = null; h2.textContent = ''; h2.hidden = true; for (const k of ['__lien', '__ix', '__etat', '__applique', '__mid', '__lim']) delete h2[k]; delete root.__lien; delete root.__lim2; duo.classList.remove('cmp', 'rid'); rid.hidden = cleg.hidden = true; legK = ''; }
    function lance() { arrete(); if (C.m === 'prec' && zeOn()) C.m = 0; ui(); if (!C.m) return; const e = root.__etat && root.__etat(); if (!e) return;   // run précédent : vue France seulement
      if (root.__ensOn && root.__ensFerme) { root.__ensFerme(); if (root.__pan0) root.__pan0(); } C.ze = zeOn();   // une seule chose sur la carte : la comparaison ferme les probabilités
      if (C.m === 'mod' && (!C.mod || C.mod === root.__mid || !DISPO[C.mod])) { const a = autres(); if (!a.length) { C.m = 0; return ui(); } C.mod = (a.find(m => m[0] === 'icon') || a[0])[0]; ui(); }
      C.prec = C.m === 'prec'; C.cur = C.prec ? root.__mid : C.mod; h2.hidden = false; cleg.hidden = false; duo.classList.add('cmp'); place();
      const pan = panG.cloneNode(true); pan.classList.add('mo-pan2'); h2.append(pan, mapG.cloneNode(true));
      const P2 = window.EMB_PAGES.modeles({ ...E, cmp: { mod: C.cur, prec: C.prec, p: e.p, tv: e.tv, z: e.z, vil: S.vil, chf: S.chf, fil: S.fil, filD: S.filD, fle: S.fle, zone: C.ze ? 'europe' : 'france' } });
      C.stop = P2.monte(h2);
      root.__lim2 = () => h2.__lim ? h2.__lim() : null;
      root.__lien = () => { if (verrou) return; if (C.m && ((C.prec ? root.__mid !== C.cur : root.__mid === C.cur) || zeOn() !== C.ze)) return lance(); verrou = 1; try { const o = root.__etat(); if (o && h2.__applique) h2.__applique(o); } finally { verrou = 0; } legende(); };
      h2.__lien = () => { legende(); if (verrou || rideau()) return; verrou = 1; try { const o = h2.__etat(); if (o) root.__applique({ z: o.z }); } finally { verrou = 0; } };   // côte à côte : zoom et déplacement sur la 2e carte aussi
      legende(); }
    const clic = e => { const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.cm != null) { const v = b.dataset.cm === '0' ? 0 : b.dataset.cm; if (v !== C.m) { C.m = v; lance(); } }
      else if (b.dataset.c2) { if (b.dataset.c2 !== C.mod) { C.mod = b.dataset.c2; lance(); } }
      else if (b.dataset.cv) { C.vue = b.dataset.cv; ui(); place(); } };
    const pan = root.querySelector('.mo-cmp'); pan.addEventListener('click', clic); root.__pan = ui; ui();
    let gl = null; const glisse = e => { const r = duo.getBoundingClientRect(); C.x = Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)); place(); };
    rid.onpointerdown = e => { gl = e.pointerId; rid.setPointerCapture(e.pointerId); glisse(e); e.preventDefault(); };
    rid.onpointermove = e => { if (gl === e.pointerId) glisse(e); }; rid.onpointerup = rid.onpointercancel = e => { if (gl === e.pointerId) gl = null; };
    rid.onkeydown = e => { const d = e.key === 'ArrowLeft' ? -5 : e.key === 'ArrowRight' ? 5 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); C.x = Math.max(0, Math.min(100, C.x + d)); place(); };
    const mq = () => { ui(); place(); }; MQ.addEventListener('change', mq); const roD = new ResizeObserver(() => place()); roD.observe(duo);   // rideau : la 2e carte garde la largeur des deux (seul son bord gauche bouge)
    root.__cmp = (o = {}) => { Object.assign(C, o); lance(); if (o.x != null) place(); };   // pour les essais automatiques
    return () => { MQ.removeEventListener('change', mq); roD.disconnect(); pan.removeEventListener('click', clic); delete root.__pan; delete root.__cmp; arrete(); };
  }

  if (CMP) return { monte };
  return function Modeles() {
    const ref = useRef(null);
    useEffect(() => { const root = ref.current, panG = root.querySelector('.mo-pan').cloneNode(true), mapG = root.querySelector('[data-r="map"]').cloneNode(true); let stop = monte(root), ens = null, vu = true;
      // groupe « Probabilités » et panache de la ville (ensembles GEFS, IFS ENS et AIFS ENS) : pages/modeles-ens.js, calque posé sur la carte, indépendant du modèle choisi
      if (window.EMB_JS) window.EMB_JS('pages/modeles-ens.js').then(ok => { if (!ok || !window.EMB_ENS || !vu) return;
        ens = window.EMB_ENS({ root, ville: E.ville || (() => null), villeAuto: E.villeAuto, recherche: E.rechercheLieu, actif: () => { root.__ensOn = true; root.classList.remove('mo-cmp-open'); try { if (root.__pan0) root.__pan0(); } catch { } root.querySelectorAll('[data-r="pars"] button[data-p]').forEach(b => b.setAttribute('aria-pressed', 'false')); if (root.__stopLecture) root.__stopLecture(); if (root.__cmp) root.__cmp({ m: 0 }); } });   // les probabilités se lisent sur une seule carte : la comparaison s'arrête
        root.__ensFerme = () => { root.__ensOn = false; ens.ferme(); root.classList.remove('mo-ens-on'); }; root.__ensOuvre = () => ens.ouvre(); });
      root.__ensPret = () => { root.__ensOk = true; try { if (root.__pan0) root.__pan0(); } catch { } };
      const stopC = comparer(root, panG, mapG);
      // changement de modèle : nouveau montage (caches propres), sur une toile neuve (un nouveau contexte WebGL plutôt que les textures de l'ancien modèle)
      root.__remonte = () => { stop(); const t = root.querySelector('[data-r="toile"]'), n = t.cloneNode(false); t.replaceWith(n); const w = root.querySelector('[data-r="wait"]'); w.hidden = false; w.textContent = 'Chargement des cartes…'; stop = monte(root); };
      return () => { vu = false; delete root.__remonte; delete root.__ensFerme; if (ens) ens.fin(); stopC(); stop(); }; }, []);
    return html`<main class="mo" ref=${ref}>
      <div class="mo-pan">
        <h1 class="mo-h1">Cartes des modèles</h1>
        <div class="mo-mod"><span class="mo-lab">Modèle</span><div class="mo-seg" data-r="mods"></div></div>
        <div class="mo-mod mo-zone" data-r="znw" style="display:none"><span class="mo-lab">Zone</span><div class="mo-seg mo-segs" data-r="zn" role="group" aria-label="Zone de la carte"></div></div>
        <div class="mo-cmp"><span class="mo-lab">Comparer</span><div class="mo-seg mo-segs" data-r="cmpm" role="group" aria-label="Comparer"></div>
          <div class="mo-seg" data-r="cmp2" role="group" aria-label="Deuxième modèle" hidden></div><div class="mo-seg mo-segs" data-r="cmpv" role="group" aria-label="Affichage de la comparaison" hidden></div><p class="mo-cnote" data-r="cmpn" hidden></p></div>
        <div class="mo-famw"><label class="mo-msel"><span class="mo-lab">Modèle</span><select data-r="msel" aria-label="Modèle"></select></label><div class="mo-seg mo-fams" data-r="fams" role="group" aria-label="Familles de cartes"></div></div>
        <div class="mo-parw"><span class="mo-lab">Carte</span><div class="mo-par" data-r="pars"></div></div>
        <div class="mo-parw mo-ensw" data-r="ensw" hidden><span class="mo-lab">Probabilités<span class="mo-ens-n" data-r="ens-n"></span></span><p class="mo-ens-ex" data-r="ens-ex">La couleur dit la chance que ça arrive.</p><div class="mo-par" data-r="ens"></div></div>
        <div class="mo-opt"><div class="mo-vil"><span class="mo-lab">Villes</span><div class="mo-seg mo-segs" data-r="vil" role="group" aria-label="Villes affichées"></div></div>
          <div class="mo-vil" data-r="chw"><span class="mo-lab">Valeurs</span><div class="mo-seg mo-segs" data-r="chf" role="group" aria-label="Chiffres sur la carte"></div></div>
          <label class="mo-fil"><input type="checkbox" data-r="fil"/> Vent animé</label><label class="mo-fil" data-r="flw" hidden><input type="checkbox" data-r="fle"/> Flèches du vent</label></div>
        <p class="mo-src" data-r="src"></p><p class="mo-src mo-ens-src" data-r="ens-src"></p>
      </div>
      <div class="mo-maps"><div class="mo-cleg" data-r="cleg" hidden></div><div class="mo-duo" data-r="duo">
      <div class="mo-map" data-r="map"><canvas data-r="toile" aria-hidden="true"></canvas><svg data-r="svg" aria-hidden="true"></svg><canvas data-r="traits" aria-hidden="true"></canvas><canvas data-r="filets" aria-hidden="true"></canvas><svg data-r="haut" role="img" aria-label="Carte du modèle"></svg><div class="mo-ens" data-r="ensl" hidden></div>
        <div class="pn clk"><strong data-r="cv"></strong><span data-r="cr"></span></div>
        <div class="tools"><button type="button" data-r="zm" aria-label="Dézoomer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button><button type="button" data-r="zp" aria-label="Zoomer"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg></button></div>
        <button type="button" class="pn mo-lgb" data-r="lgb" aria-expanded="false">Légende</button><button type="button" class="pn mo-cmpb" data-r="cmpb" aria-expanded="false"><svg width="16" height="14" viewBox="0 0 22 14" aria-hidden="true"><path d="M7 2L2 7l5 5M15 2l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Comparer</button><button type="button" class="pn mo-nub" data-r="nub" hidden></button>
        <div class="pn lg mo-lgd" data-r="lg"></div><div class="pn mo-pt" data-r="pt" hidden></div>
        <p class="mo-wait" data-r="wait">Chargement des cartes…</p><div class="pn mo-rien" data-r="rien" role="status" hidden></div>
        <div class="pn lec mo-lec"><button type="button" class="play" data-r="play" aria-label="Lecture"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path data-r="pi" d="M5 3l10 6-10 6z" fill="#fff"/></svg></button><div class="frw"><input class="rng" data-r="rng" type="range" min="0" step=".25" aria-label="Échéance"/><div class="frz" data-r="frz" aria-hidden="true"></div></div>
          <div class="vit" role="group" aria-label="Vitesse de l’animation"><button type="button" data-v=".5" title="Lent" aria-label="Lent">½×</button><button type="button" data-v="1" title="Normal" aria-label="Normal">1×</button><button type="button" data-v="2" title="Rapide" aria-label="Rapide">2×</button></div></div></div>
        <div class="mo-map2" data-r="map2" hidden></div><div class="mo-rid" data-r="rid" role="slider" tabindex="0" aria-label="Rideau entre les deux cartes" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" hidden><span><svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true"><path d="M7 2L2 7l5 5M15 2l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div></div></div>
    </main>`;
  };
};
