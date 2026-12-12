# Contrat de `public/d/neige/jour.json` (page « Suivi de l'enneigement »)

Produit chaque jour par `outils/neige.py` (workflow `neige.yml`, branche `neige`, copiée dans `public/d/neige/` par `outils/assemble.py`).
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
     "france": 0.4,                    // |a| exprimé en « fois la France » (551 695 km²)
     "rang": [18, 60],                 // rang pour cette date parmi les années (Rutgers depuis 1967) ; [r, n]
     "sens": "petite",                 // "petite" : r compté depuis la plus faible ; "grande" : depuis la plus forte
     "phrase": "La neige couvre 37,5 millions de km² …",
     "une": "La neige gagne la Scandinavie",          // phrase courte du jour (une ligne)
     "carte": "N.webp", "carte_hd": "N_hd.webp",       // carré 760 px / 1400 px, projection polaire, Europe en bas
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
   "S": null                            // pas de données quotidiennes fiables pour l'hémisphère Sud
 },
 "sud": {"txt": "Pas de carte quotidienne fiable de la neige pour l’hémisphère Sud : …"},
 "sources": "…"}
```

Régions : `europe`, `amerique`, `asie`, `alpes`, `france` (dans cet ordre). Positions `x`/`y` en % de l'image carrée.
Unités : surfaces en millions de km² (`v`, `a`) ou en km² (`d`, `s`) ; les textes sont déjà en français et prêts à afficher.
