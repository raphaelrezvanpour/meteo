# Contrat de `public/d/neige/jour.json` (page « Suivi de l'enneigement »)

Produit chaque jour par `outils/neige.py` et `outils/neige_monde.py` (workflow `neige.yml`, branche `neige`, copiée dans `public/d/neige/` par `outils/assemble.py` : `jour.json`, `montagnes.json` et les cartes).
Proche du contrat banquise (`poles` → `hemis`). Toute valeur peut valoir `null` : masquer proprement.

```json
{"date": "2026-12-10",                 // jour de la carte IMS (en général la veille)
 "maj": "2026-12-11T11:52Z",           // heure du calcul (UTC)
 "hemis": {
   "N": {
     "nom": "Hémisphère Nord",
     "date": "2026-12-10",
     "v": 37.52,                       // surface enneigée des terres, millions de km² (échelle Rutgers : Groenland compris ; `base` dit lequel)
     "d": 150000,                      // évolution depuis hier, km² (signé)
     "s": 416000,                      // évolution sur 7 jours, km² (signé)
     "a": -0.21,                       // écart à d'habitude (moyenne 1991-2020 de Rutgers pour la date), millions de km² (signé)
     "pct": -0.5,                      // écart à d'habitude en % de la moyenne 1991-2020 (signé)
     "rang": [18, 60],                 // rang pour cette date parmi les années (Rutgers depuis 1967) ; [r, n]
     "sens": "petite",                 // "petite" : r compté depuis la plus faible ; "grande" : depuis la plus forte
     "phrase": "La neige couvre 37,5 millions de km² …",
     "une": "La neige gagne la Scandinavie",          // phrase courte du jour (une ligne)
     "carte": "N.webp", "carte_hd": "N_hd.webp", "carte_nu": "N_nu_hd.webp",   // carré 760 px / 1400 px, projection polaire, Europe en bas ; carte_nu : sans le trait du bord habituel (repères masqués)
     "anim": ["N_20261111.webp", "…", "N_20261210.webp"],   // 30 derniers jours, 400 px, du plus ancien au plus récent
     "note": {"txt": "Nouveau aujourd’hui : la neige gagne la Scandinavie", "x": 55.2, "y": 70.1, "la": 63.0, "lo": 15.0},
     "neuf": [{"t": "Europe : +64 000 km² de neige en un jour", "x": "9,9 millions de km² enneigés", "c": "#2563C9"}],
     "points": [{"nom": "Asie", "x": 83.8, "y": 33.9, "txt": "la neige gagne", "c": "#3BB273"}],
     "etiq": [{"nom": "Sibérie", "x": 80.2, "y": 39.0, "type": "terre|mer|pole"}],
     "regions": [{"id": "europe", "nom": "Europe", "c": "#2563C9",
                  "v": 9.912,                   // millions de km² enneigés
                  "d": 51200, "s": 135100,      // km² depuis hier / sur 7 jours
                  "a": 0.476,                   // écart, millions de km², à la moyenne des mêmes jours 1998 → an dernier (IMS)
                  "pc": 77, "pc_hab": 74,       // % de la région sous la neige, aujourd'hui / d'habitude
                  "zoom": {"x": 56.4, "y": 74.6, "k": 2.0}}],   // centre (% de l'image) et facteur de zoom CSS
     "courbe": {"pas": 3,                       // ans[…] : une valeur tous les 3 jours (jour 0, 3, 6 …)
                "clim": [365], "rec": [365], "rec_an": 2018, "max": [365], "max_an": 1978, "rec_haut_an": 1985, "rec_bas_an": 1980,   // année la plus / la moins enneigée à la date du jour
                "y": [jusqu'à aujourd'hui, une valeur par jour, millions de km²],
                "ans": {"1967": [122 valeurs], "…": []},
                "src": "Rutgers Global Snow Lab (hebdomadaire, interpolé au jour)"},
     "coef": 1.05,                      // coefficient IMS → Rutgers (diagnostic)
     "base": "avec le Groenland"        // ce que couvre `v`
   },
   "S": {                               // NOAA GMASI 2 km (outils/neige_monde.py) ; null si le fichier n'a pas pu être lu
     "nom": "Hémisphère Sud", "date": "2026-12-13",
     "v": 75848, "unite": "km²",        // terres enneigées hors Antarctique, surface publiée par la NOAA dans le fichier
     "base": "terres hors Antarctique", "calcul": "noaa",   // "embellie" si le fichier ne donne pas la surface (calcul sur la carte)
     "d": null, "s": null,              // km² depuis hier / sur 7 jours (série gardée dans cache/serie_sud.json, null tant qu'elle manque)
     "regions": [{"id": "am_sud", "nom": "Amérique du Sud", "v": 68399}, …],   // surfaces publiées par la NOAA
     "calc_embellie": {"v": 76198, "regions": […]},                           // contrôle : même calcul fait par Embellie sur la carte
     "carte": "S.webp", "carte_hd": "S_hd.webp",   // carré polaire, l'Australie en haut, l'Amérique du Sud en bas, bord à l'équateur
     "etiq": [{"nom": "Andes", "x": 30.1, "y": 70.2, "type": "terre"}], "src": "NOAA GMASI 2 km", "fichier": "GMASI-Snowice-2km_….nc"}
 },
 "sud": null,                           // texte d'explication seulement si S est null
 "montagnes": {"fichier": "montagnes.json", "sources": ["eccc", "mf", "slf"], "erreurs": []},   // résumé ; le détail est dans montagnes.json
 "grille": {"fichier": "montagnes.json"},
 "epaisseur": {                          // couche « Épaisseur » : estimations de modèles, jamais des mesures (null si IFS indisponible)
   "src": "ECMWF IFS 0,25°", "run": "2026-12-14T00Z",
   "N": {"carte": "EN_p000.webp", "carte_hd": "EN_hd.webp", "carte_zoom": "EN_zoom.webp",   // 760 / 1 400 / 2 800 px, même projection que N.webp
         "anim": [{"f": "EN_p000.webp", "h": 0, "t": "2026-12-14T00Z"}, …]},                // analyse puis prévision jour par jour jusqu'à +240 h
   "S": {… même chose, projection de S.webp …},
   "detail": {"src": "DWD ICON-D2 2,2 km", "run": "2026-12-14T09:00", "carte": "EN_d2.webp",   // image RGBA, transparente hors du domaine d'ICON-D2
              "box": [x0, y0, x1, y1], "taille": [1485, 1262]},                              // place dans le carré Nord, en fractions (0-1)
   "verif": {"ifs": {"1 000 à 2 000 m": {"n": 151, "ecart_moyen": 32, "biais": 16, "obs_moy": 34, "mod_moy": 50}, …}, "icon_d2": {…}}},   // modèle − stations, le jour même
   // échelle (cm → couleur), log de 1 à 400 cm : EP_STOPS dans outils/neige_monde.py et EPS dans site/pages/neige.js ; gris #8E9DB4 = calottes et glaciers (sd ≥ 9 m d'eau)                                                       // null si la grille n'a pas pu être faite
 "carte_fr": {                           // carte des massifs français (page Montagne et ski, site/pages/montagne.js) ; null si aucun modèle n'a pu être lu
   "src": [{"nom": "DWD ICON-D2 2,2 km", "run": "2026-12-14T09:00"},                                   // épaisseur estimée (CC BY 4.0) là où ICON-D2 couvre
           {"nom": "DWD ICON-EU 6,5 km", "run": "2026-12-14T09:00", "ou": "Pyrénées, Corse et bords de la carte"},   // ailleurs ; "ECMWF IFS 25 km" en dernier repli
   "box": [-2.1, 41.3, 9.9, 49.0],        // ouest, sud, est, nord (degrés), projection de Mercator (même que img/contours.json)
   "taille": [2800, 2553], "taille_vue": [1400, 1277],
   "carte": "FR_ep.webp", "carte_zoom": "FR_ep_zoom.webp",   // vue d'ensemble et image agrandie (chargée au zoom) : épaisseur (même échelle EP_STOPS) sur relief ombré ;
                                                               // mer #0F2342, terre sans neige gris-bleu ombré, hachures grises là où aucun modèle ne donne de valeur
   "sans_donnee": 0.0,                     // part des terres de la carte sans aucun modèle (hachurées)
   "avenir": {                             // neige fraîche prévue (couche « Neige à venir ») ; absent si le calcul a échoué (la page garde alors l'ancienne couche)
     "t0": "2026-12-15T11Z",               // début du cumul (heure du calcul)
     "src": [{"nom": "DWD ICON-D2 2,2 km", "run": "2026-12-15T09Z", "jusqua": "2026-12-17T09Z"},
             {"nom": "DWD ICON-EU 6,5 km", "run": "2026-12-15T06Z", "jusqua": "2026-12-17T09Z"},   // jusqua : dernière heure utilisée ; ICON-EU seulement là où ICON-D2 ne couvre pas (Pyrénées, Corse), jusqu'à +48 h
             {"nom": "ECMWF IFS 0,25°", "run": "2026-12-15T00Z", "jusqua": "2026-12-22T23Z"}],
     "fond": "FR_nf_fond.webp", "fond_zoom": "FR_nf_fond_zoom.webp",   // relief ombré sans neige (mêmes cadrage et tailles que FR_ep*)
     "jours": [{"jour": "2026-12-16",      // cumul depuis t0 jusqu'à la fin de ce jour (minuit, heure de Paris) ; 7 jours, J+1 … J+7
                "img": "FR_nf_J1.webp", "zoom": "FR_nf_J1_zoom.webp",   // calques transparents à poser sur le fond : neige fraîche ≥ 1 cm, couleurs NF_STOPS, ombrées
                "max": 18,                 // cm, maximum sur les terres de la carte (sommets compris)
                "part": 0.037,             // part des terres de la carte avec au moins 1 cm
                "val": "FR_nf_v1.png",     // grille de valeurs du survol (voir « valeurs »)
                "src": ["DWD ICON-D2 2,2 km", "DWD ICON-EU 6,5 km"]}, …],
     "stations": {"chamonix": [0.3, 2.3, 5.1, 21.8, 24.1, 38.3, 38.5], …},   // stations suivies (stations3d.json) : cumul de la carte en haut des pistes (altitude h), cm, par jour ;
                                                                          // la page en prend le relais quand les prévisions des stations (≈ 141 h) s'arrêtent
     "valeurs": {"alt": "FR_alt_v.png", "taille": [700, 638], "code": "cm = (v / 16)² ; altitude = v × 20 m (0 : mer)"},
                                           // grilles du survol : PNG en niveaux de gris 8 bits sans perte, un pixel sur 4 de l'image agrandie (valeur et altitude au même point),
                                           // chargées par la page au premier survol seulement (35 à 105 Ko par jour, 165 Ko pour les altitudes, communes aux deux couches)
     "paliers": [1, 5, 10, 20, 30, 50, 80],   // cm : bas des classes de couleur (NF_STOPS)
     "box": [-2.1, 41.3, 9.9, 49.0], "taille_vue": [1400, 1277]},
   "soleil": {                             // heures de soleil prévues (couche « Soleil ») ; absent si le calcul a échoué (la page garde alors l'ancienne couche « Soleil demain »)
     "t0": "2026-12-16T00Z",               // heure du calcul
     "src": [{"nom": "DWD ICON-D2 2,2 km", "run": "2026-12-15T21Z"}, {"nom": "DWD ICON-EU 6,5 km", "run": "2026-12-15T18Z"}, {"nom": "ECMWF IFS 0,25°", "run": "2026-12-15T12Z"}],
     "jours": [{"jour": "2026-12-17",      // jour de Paris ; 7 jours, J+1 … J+7
                "img": "FR_so_J1.webp", "zoom": "FR_so_J1_zoom.webp",   // cartes complètes (pas de fond à poser dessous) : relief ombré, terres colorées selon la part
                                                                       // du jour au soleil (SOL_STOPS, du gris au doré), mer #0F2342 ; mêmes cadrage et tailles que FR_ep*
                "src": ["DWD ICON-D2 2,2 km", "DWD ICON-EU 6,5 km"],   // J+1 : ICON-D2 (ICON-EU hors de son domaine) ; J+2…J+4 : ICON-EU ; J+5…J+7 : IFS
                "mer": [{"r": "Alpes du Nord", "z": 1700, "bas": 0.24, "haut": 0.78}],   // mer de nuages par massif : soleil au-dessus de z (m), part du jour
                                                                                       // au soleil en dessous et au-dessus ; [] si aucune
                "massifs": [{"r": "Alpes du Nord", "h": 4.8, "p": 0.62}, …],   // au-dessus de 1 000 m : heures de soleil et part du jour au soleil, en moyenne
                "val": "FR_so_v1.png",     // grille de valeurs du survol : heures de soleil = v / 16 (255 : inconnu), plafonnées à la durée possible
                "poss": 7.7}, …],          // heures possibles ce jour-là (soleil à plus de 4° de hauteur), au milieu de la carte
     "stations": {"chamonix": [[6.6, 6.4], …], …},   // stations suivies (stations3d.json) : heures de soleil [en haut, en bas] du domaine, un couple par jour
     "valeurs": {"alt": "FR_alt_v.png", "taille": [700, 638], "code": "heures de soleil = v / 16 (255 : inconnu) ; altitude = v × 20 m (0 : mer)"},
     "paliers": [0, 0.2, 0.4, 0.6, 0.8, 1],          // part du jour au soleil : points de la rampe de couleurs (SOL_STOPS)
     "box": [-2.1, 41.3, 9.9, 49.0], "taille_vue": [1400, 1277]}},
 "sources": "…"}
```
`carte_fr` : estimations de modèles, jamais des mesures. `carte_fr.avenir` : neige TOMBÉE prévue (pas la hauteur au sol : ni tassement ni fonte), précipitations des modèles × part de neige à l'altitude du relief (limite pluie-neige des modèles, sigmoïde de 70 m) × rapport cm/mm selon la température (table CMM) ; méthode détaillée dans `neige_monde.py` (neige_fraiche). `carte_fr.soleil` : heures de soleil tirées du rayonnement solaire prévu au sol (indice de ciel clair, même réglage que les prévisions des villes, collecte.py), ramenées au relief par une régression locale en position et en altitude sur les cellules des modèles (le relief sert de sonde verticale : mer de nuages) ; méthode détaillée dans `neige_monde.py` (soleil_montagne, mer_nuages). Relief : Terrain Tiles (Mapzen / AWS, zoom 9), calculé une fois et gardé dans `cache/relief_fr.png` (canal rouge : ombrage, vert : altitude / 20 m, bleu : terre).

## `montagnes.json` (lu par la seule page Enneigement ; `jour.json` reste léger car l'accueil le charge aussi)

```json
{"maj": "2026-12-14T10:22Z",
 "montagnes": {
   "jours": ["2026-12-07", …, "2026-12-14"],                 // les 8 jours des séries h (du plus ancien à aujourd'hui)
   "stations": [{"n": "Chamrousse", "la": 45.128, "lo": 5.878, "z": 1730, "p": "FR", "src": "mf",   // mf = Météo-France, slf = SLF (Suisse), eccc = Environnement Canada
                 "t": "2026-12-14T09:00Z",                   // heure (ou jour) de la dernière mesure
                 "hs": 37,                                    // hauteur de neige au sol, cm
                 "hn": 9.9,                                   // SLF seulement : neige fraîche en 24 h, cm
                 "h": [null, …, 39, 37]}],                    // hauteur chaque jour ; Météo-France : copie gardée par le calcul (cache/hist_mf.json), donc complète au bout de 7 jours
   "massifs": [{"c": 7, "n": "Chartreuse", "reg": "Alpes du Nord", "la": 45.356, "lo": 5.82,
                "h": [["2026-12-13", 1300, 1500, [[1000, 0, 0], [1500, 15, 5], [2000, 75, 45]]]]}],   // enneigement des bulletins gardés (date, limite nord, sud, niveaux)
   "sources": {"mf": "…", "slf": "…", "eccc": "…"}, "erreurs": []},   // erreurs : sources en panne au dernier calcul
 "grille": {"grille": {"lon0": 100, "fl": 0, "mi": 1, "cell": 23.684997, "n": 1024},   // géométrie de la grille IMS (comme dans outils/neige.py)
            "jours": 7,                                    // nombre de cartes des 7 derniers jours trouvées
            "boites": [{"id": "europe", "r0": 290, "c0": 470, "nr": 110, "nc": 117, "b": "base64…"}]}}   // un octet par case : classe IMS (0-4) + 8 × jours enneigés sur 7 + 64 si d'habitude enneigée
```
Boîtes : Europe de l'Ouest (35-56° N, 6° O-17,5° E), Québec et Acadie (42,5-60° N, 80-57° O), Maghreb (27,5-38° N, 10° O-12° E).
Bulletins d'avalanche du jour : la page lit aussi `d/bra.json` (outils/bra.py, branche satpi).

Régions : `europe`, `amerique`, `asie`, `alpes`, `france` (dans cet ordre). Positions `x`/`y` en % de l'image carrée.
Unités : surfaces en millions de km² (`v`, `a`) ou en km² (`d`, `s`) ; les textes sont déjà en français et prêts à afficher.
