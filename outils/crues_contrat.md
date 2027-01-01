# Contrat de `d/crues/jour.json` (page « Suivi des rivières, des crues et de la sécheresse »)

Produit par `outils/crues.py` (workflow Crues, toutes les 3 h), publié sur la branche `crues`, copié par `outils/assemble.py` dans `public/d/crues/` (avec le dossier `st/`).
Toute clé peut valoir `null` si la source est indisponible : le front affiche alors « données indisponibles », jamais un faux « tout va bien ».
Essai sans toucher au site : workflow lancé depuis une autre branche que main (`-f code=<branche du code>`), publication sur `essai-crues-<branche>` ; `CRUES_BRUT=1` y garde des extraits des réponses brutes (`brut/`).

## Carte de France (commune aux trois cartes)
- `bbox` : `[lon_min, lat_min, lon_max, lat_max]` = `[-5.4, 41.2, 9.8, 51.25]` (France + Corse).
- Projection : x linéaire en `lon·cos(46,3°)`, y linéaire en latitude. Le front n'a pas besoin de la recalculer : toutes les positions sont données en **fractions de l'image** (`x`, `y` entre 0 et 1, origine en haut à gauche).
- `taille` : `[900, 861]` (cartes normales), `taille_hd` : `[1800, 1722]` (versions `_hd`, pour « Agrandir »).
- Fond bleu nuit (#0D1B2E), départements #1E2A44 bordés de #344466. Aucun texte dans l'image : les étiquettes sont posées par le front.

## Clés
```json
{
 "date": "2026-12-12",                // jour (Paris)
 "maj": "2026-12-12T06:10Z",          // heure du calcul (UTC)
 "une": {"titre": "Vigilance orange crues : Oise aval", "texte": "…", "note": "Vigilance orange", "x": 0.52, "y": 0.20},
                                       // note/x/y peuvent être null (pas de note sur la carte)
 "neuf": [{"t": "Oise aval : passe en vigilance orange", "x": "Nouveau depuis hier", "c": "#F08A3C"}],   // 1 à 4 lignes « Quoi de neuf depuis hier »
 "taille": [900, 861], "taille_hd": [1800, 1722], "bbox": [-5.4, 41.2, 9.8, 51.25],

 "vigilance": {                        // vigilance crues Vigicrues
   "carte": "vigilance.webp", "carte_hd": "vigilance_hd.webp",
   "carte_nu": "vigilance_nu.webp", "carte_nu_hd": "vigilance_nu_hd.webp",   // même carte sans les grandes stations (points blancs) : la page les redessine si on active les repères
   "compte": {"vert": 230, "jaune": 3, "orange": 1, "rouge": 0},      // nombre de tronçons
   "niveau_max": "orange",
   "vert": "#4CC988",                   // couleur des tronçons en vigilance verte sur les cartes (absente : ancienne image, vert dessiné en bleu #5B8FD1)
   "troncons": [{"nom": "Oise aval", "niv": 3, "couleur": "orange", "x": 0.52, "y": 0.20}],   // seulement jaune et plus, du plus grave au moins grave
   "phrase": "1 tronçon en vigilance orange, 3 en jaune."
 },
 // couleurs des tronçons dans l'image : vert #4CC988 (trait fin, comme sur vigicrues.gouv.fr ; avant le 15/12/2026 : bleu #5B8FD1), jaune #F6C35A, orange #F08A3C, rouge #D9472B (trait épais).
 // les stations de « rivieres » sont des points blancs dans l'image.

 "rivieres": [{                        // ~27 stations emblématiques, du nord-ouest au sud (ordre fixe)
   "id": "seine-paris", "riviere": "Seine", "art": "la", "ville": "Paris",
   "station": "La Seine à Paris - Austerlitz", "code": "F700000103",
   "x": 0.51, "y": 0.24,               // position sur la carte
   "h": 2.31,                          // hauteur maintenant (m, à l'échelle de la station)
   "h24": 0.18,                        // évolution en 24 h (m)
   "q": 412.0,                         // débit moyen des dernières 24 h (m³/s), null si la station ne mesure pas le débit
   "q24": 12,                          // évolution du débit en 24 h (%)
   "q_hab": 280.5,                     // débit habituel pour ce mois (médiane des débits mensuels connus, m³/s)
   "ans_hab": 52,                      // nombre d'années derrière q_hab
   "ratio": 1.47, "mot": "plus d’eau que d’habitude",   // très peu d’eau pour la saison / moins d’eau que d’habitude / comme d’habitude / plus d’eau que d’habitude / beaucoup plus d’eau que d’habitude
   "crues": [{"an": 1910, "h": 8.62}, {"an": 2016, "h": 6.10}, {"an": 2018, "h": 5.88}],   // grandes crues connues (seulement quand la valeur est sûre ; souvent vide)
   "s30": [30 hauteurs maximales quotidiennes, du plus ancien à aujourd'hui, null si pas de mesure],
   "s30q": [30 débits moyens quotidiens, idem],
   "maj": "2026-12-12T05:50Z"          // dernière mesure
 }],
 // une station introuvable ou muette garde id/riviere/ville/x/y avec "h": null.

 "nappes": {                           // une station de longue durée par département (Hub'Eau Piézométrie / ADES)
   "n": 88,
   "parts": {"tres_bas": 9, "bas": 12, "normal": 50, "haut": 11, "tres_haut": 6},
   "libelles": {"tres_bas": "très bas", "bas": "bas", "normal": "comme d’habitude", "haut": "haut", "tres_haut": "très haut"},
   "couleurs": {"tres_bas": "#C4561F", "bas": "#F6A54C", "normal": "#CFE3F4", "haut": "#6EA6E8", "tres_haut": "#2563C9"},
   "carte": "nappes.webp", "carte_hd": "nappes_hd.webp",
   "points": [{"dep": "45", "x": 0.43, "y": 0.39, "cl": "bas", "p": 0.18}],   // p = part des années précédentes plus basses pour ce mois (0 à 1)
   "phrase": "21 nappes sur 88 sont plus basses que d’habitude pour la saison, 17 plus hautes."
 },
 // classes : p < 10 % très bas, < 25 % bas, 25-75 % comme d'habitude, ≤ 90 % haut, au-delà très haut.

 "restrictions": {                     // arrêtés de restriction d'eau en vigueur (VigiEau)
   "departements": 6,
   "par_niveau": {"vigilance": 3, "alerte": 2, "alerte renforcée": 1, "crise": 0},
   "liste": {"13": 1, "66": 3},        // département → niveau max (1 vigilance, 2 alerte, 3 alerte renforcée, 4 crise)
   "couleurs": {"vigilance": "#EEDEA0", "alerte": "#F6C35A", "alerte renforcée": "#F08A3C", "crise": "#D9472B"},
   "carte": "restrictions.webp", "carte_hd": "restrictions_hd.webp",
   "categorie": "eau potable et usages des particuliers",   // zones AEP, ou restrictions qui concernent les particuliers
   "fiabilite": "bonne",          // bonne : arrêtés filtrés par dates ; moyenne : zones sans date ; faible : API par département, sans dates
   "fiabilite_txt": null,         // explication affichée quand la fiabilité n'est pas bonne (aussi ajoutée à la phrase)
   "source": "VigiEau, zones et arrêtés en vigueur (data.gouv.fr)", "mise_a_jour": "…",
   "filtrage": {"zones": 0, "expirees": 0, "a_venir": 0, "sans_date": 0, "hors_categorie": 0, "retenues": 0},
   "toutes_categories": 0,        // départements avec un arrêté en vigueur, toutes catégories (agriculture, industrie…)
   "eau_potable_seule": {"departements": 0, "crise": 0},   // comparaison : zones d’eau potable (AEP) seules
   "nappe_haute_et_restriction_forte": [],   // contrôle : départements en alerte renforcée ou crise alors que leur nappe est haute
   "phrase": "6 départements ont des restrictions d’eau en vigueur aujourd’hui (eau potable et usages des particuliers)."
 },

 "sources": "…",                       // texte à afficher en pied de page

 // --- réseau complet (focus sur la zone de la ville choisie), ajouté en décembre 2026 ---
 "vigilance": {…, "maj": "2026-12-14T08:43Z", "reprise": false, "troncons": [{…, "code": "AN12"}]},
                                       // maj = heure de la carte Vigicrues ; reprise = Vigicrues muet, dernière carte lue (moins de 6 h) reprise
 "etat": {"vigicrues": {"ok": true, "maj": "…", "reprise": false}, "hubeau": {"ok": true, "stations": 2951},
          "ofev": {"ok": true, "stations": 232}, "previsions": {"stations": 0, "stations_prevision": 64}},
 "montees": [{"c": "code", "n": "L'Isère à Grenoble [Bastille]", "r": "L'Isère", "l": "Grenoble", "la": 45.19, "lo": 5.72, "x": 0.66, "y": 0.6,
              "h": 2.1, "q": 148, "dh24": 0.42, "dh6": 0.1, "ten": "monte", "niv": 1, "dep": "38",
              "t": "ISO", "hs": [50 hauteurs horaires]}],   // 12 plus fortes hausses en 24 h (France), null sans séries
 "montees6": [ … ],                     // même forme : 12 plus fortes hausses en 6 h
 // et chaque station de « rivieres » porte aussi la, lo, dh6, ten quand sa mesure est récente
 "zones": ["45_5", "48_2", …],          // tuiles st/<lat>_<lon>.json qui existent (carré de 1° : lat ≤ φ < lat+1, lon ≤ λ < lon+1)
 "couverture": {"texte": "…", "pays": ["France", "Suisse"], "vigilance": ["France métropolitaine", "Corse"]}
}
```

## Tuiles des stations `st/<lat>_<lon>.json`
```json
{"maj": "2026-12-14T08:43Z", "h0": "2026-12-14T08:00Z", "nh": 50, "carre": [45, 5],
 "s": [{                               // stations dont la position est dans le carré
   "c": "W141001001", "n": "L'Isère à Grenoble [Bastille]", "r": "L'Isère", "l": "Grenoble", "la": 45.19, "lo": 5.73, "p": "FR", "dep": "38",
   "h": -0.78, "q": 91.8, "t": "2026-12-14T08:00Z",   // dernière hauteur (m, échelle de la station) et dernier débit (m³/s), heure de la dernière mesure
   "muet": null,                       // true : rien depuis plus de 6 h
   "dh6": -0.04, "dh24": -0.12, "ten": "baisse",   // évolution de la hauteur sur 6 h et 24 h ; tendance : monte (≥ +3 cm en 6 h), baisse (≤ −3 cm), stable
   "hs": [50 hauteurs horaires, la dernière = heure h0], "qs": [50 débits horaires],   // null quand pas de mesure (séries complétées d'un passage à l'autre)
   "tr": "AN12", "niv": 1,             // tronçon Vigicrues (station à moins de 1,5 km du tracé ET nom de la rivière dans le nom du tronçon) et son niveau
   "vc": true, "ch": [{"nom": "Crue du 15 novembre 2023", "h": 3.46, "q": 1040}],   // station Vigicrues ; crues historiques (fiche Vigicrues)
   "prev": {"h": [["2026-12-14T12:00Z", min, moy, max]], "q": […], "prod": "…"}   // prévision Vigicrues publiée (stations de prévision, souvent vide)
 }, {                                   // station suisse (OFEV) : la source ne donne que la dernière mesure
   "c": "CH2009", "p": "CH", "alt": true, "h": 374.69, "q": 84.1, "danger": 1, "lac": null,   // h = altitude du plan d'eau ; danger = degré OFEV 1 à 5
   "hp": [["2026-12-14T08:10Z", 374.69], …], "qp": […]   // mesures gardées à chaque passage (environ toutes les 3 h)
 }],
 "tr": [{"c": "AN12", "n": "Isère grenobloise", "v": 1, "p": [[lon, lat], …]}],   // tronçons Vigicrues proches (simplifiés)
 "fond": {"dep": [{"n", "p"}], "pays": […], "riv": […], "lacs": […]}             // départements (france-geojson), pays, rivières et lacs (Natural Earth)
}
```

## Cache (branche `crues`, dossier `cache/`, ne pas publier)
- `stations.json` : station hydrométrique retenue pour chaque rivière (revue tous les 30 jours).
- `debits_mensuels.json` : médianes des débits mensuels par station (revues tous les 30 jours).
- `nappes_stations.json`, `nappes_stats.json` : station piézométrique par département et moyennes mensuelles par année.
- `departements.geojson` : contours.
- `jour_AAAA-MM-JJ.json` : instantanés des 4 derniers jours (pour « depuis hier »).
- `reseau.json` : stations Hub'Eau en service (7 jours) ; `series.json` : séries horaires de 50 h et fenêtres de 3 h déjà lues en entier (`faites`).
- `vigicrues_stations.json` : fiche Vigicrues de chaque station (30 jours) ; `vigilance_ok.json` : dernière vigilance lue (reprise 6 h au plus).
- `suisse_stations.json`, `series_ch.json` : stations OFEV (coordonnées par existenz.ch, relais des métadonnées OFEV) et mesures gardées.
- `ne2_*.json` : couches Natural Earth découpées et simplifiées.
