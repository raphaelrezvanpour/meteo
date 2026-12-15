# Contrat de `d/planete/jour.json` (page « Suivi de la température de la planète »)

Produit une fois par jour par `outils/planete.py` (workflow `planete.yml`, branche `planete`), copié dans `public/d/planete/` par `outils/assemble.py`.
Toutes les valeurs peuvent être `null` si une source manque : le front masque la section concernée.
Températures en °C, écarts en °C (« d'habitude » = moyenne du même jour 1991-2020 ; « préindustriel » = 1850-1900).

```jsonc
{
  "date": "2026-12-10",            // jour de la dernière valeur mondiale (ERA5, en général J−2)
  "maj": "2026-12-12T09:31Z",      // heure du calcul (UTC)
  "une": { "titre": "La planète bat un record de chaleur pour un 10 décembre",
           "texte": "Du jamais vu un 10 décembre depuis 1940 : …",
           "note": "le Canada : +13 °C", "x": 0.255, "y": 0.178 },   // note jaune posée sur la carte (fractions 0-1 de l'image)
  "phrase": "…",                    // phrase du jour (même que une.texte)
  "monde": { "date": "2026-12-10", "statut": "préliminaire|définitif",
             "t": 12.32,            // température moyenne mondiale de l'air à 2 m
             "a": 0.48,             // écart à d'habitude (1991-2020)
             "a_pi": 1.36,          // écart au préindustriel
             "d": -0.05,            // variation de l'écart depuis la veille
             "rang": [1, 87],       // rang pour la date (1 = le plus chaud) parmi les années 1940→aujourd'hui
             "record_date": { "an": 2025, "t": 12.23 },   // précédent record pour cette date (hors année en cours)
             "hier": { "t": 12.40, "a": 0.53 } },
  "annee": { "an": 2026, "jusqu_au": "10 décembre",
             "a": 0.39, "a_pi": 1.27,                     // moyenne depuis le 1er janvier
             "rang": [1, 87],                              // rang de cette moyenne parmi les mêmes périodes des autres années
             "record": { "an": 2024, "a": 0.72, "a_pi": 1.60 },   // année complète la plus chaude
             "jours_records": 131,                         // jours de l'année qui ont battu le record de leur date
             "jours_15": 42, "serie_15": 3,               // jours ≥ +1,5 °C (préindustriel) cette année ; série en cours
             "mois": { "nom": "décembre", "a": 0.51, "a_pi": 1.39 } },
  "courbe": { "pas": 3, "unite": "°C",
              "clim": [365 valeurs],                       // normale 1991-2020, jour par jour (29 février fusionné au 28)
              "y": [valeurs de l'année en cours jusqu'à "date", 1 par jour],
              "ans": { "1940": [122 valeurs, 1 jour sur 3], …, "2025": […] },
              "rec": [365], "rec_an": [365] },             // record de chaque date (hors année en cours) et son année
  "ruban": { "ans": [1940, …, 2026], "a": […], "a_pi": […], "dernier_partiel": true },   // moyennes annuelles (dernière = depuis le 1er janvier)
  "france": { "date": "2026-12-11", "a": -1.0, "d": -1.2, "a7": -0.8, "approche": true },  // écart en France (grille 1,5°, indicatif) ; a7 = moyenne 7 jours
  "carte": { "fichier": "monde.webp", "taille": [1800, 900], "hd": "monde_hd.webp", "taille_hd": [2800, 1400],
             "bbox": [-180, -90, 180, 90], "proj": "equirectangulaire",
             "date": "2026-12-11",                         // jour de la carte (la veille, GFS)
             "source": "GFS (NOAA) moins la normale ERA5 1990-2019 (WeatherBench 2)",
             "echelle": [[-12, "#0E2C66"], …, [16, "#6E0B33"]],   // palette (°C → couleur), pour la légende
             "anim": ["monde_20261112.webp", …], "anim_dates": ["2026-11-12", …],   // 30 cartes 900×450 pour la lecture
             "points": [ { "nom": "le Canada", "la": 60.0, "lo": -101.2, "a": 12.8, "x": 0.22, "y": 0.17 } ],  // écarts les plus forts, du plus fort au moins fort
                                                           // nom : région de terre si le point est sur terre, mer sinon (masque global-land-mask)
             "j30": { "fichier": "monde_30j.webp", "hd": "monde_30j_hd.webp", "taille": [1800, 900], "taille_hd": [2800, 1400],
                      "du": "2026-11-14", "au": "2026-12-13", "n": 30,          // moyenne des écarts quotidiens en cache (n ≥ 7 jours, sinon null)
                      "points": [ … ] },                                       // écarts les plus forts sur la période (seuil 1 °C)
             "grille": "grille.json",
             "etiq": [ { "nom": "Europe", "x": 0.54, "y": 0.21 } ] },
  "co2": { "mois": { "nom": "novembre 2026", "ppm": 425.31, "il_y_a_un_an": 422.05, "hausse": 3.26 },
           "jour": { "date": "2026-12-09", "ppm": 427.68 },    // dernière valeur quotidienne de Mauna Loa (peut manquer)
           "hausse_par_an_10ans": 2.45, "preindustriel": 280,
           "annees": { "ans": [1959, …], "ppm": […] },          // moyennes annuelles
           "mensuel": { "dates": ["2021-12", …], "ppm": […] } }, // 60 derniers mois
  "villes": { "fichier": "villes.json", "prets": 12, "total": 49, "maj": "…" },   // ERA5 près de chez toi (voir plus bas), null si le calcul a échoué
  "neuf": [ { "t": "Record pour un 10 décembre", "x": "12,32 °C en moyenne, le précédent datait de 2025", "c": "#C3262F" } ],  // 0 à 3 lignes « Quoi de neuf depuis hier »
  "seuil_15": { "txt": "L’accord de Paris vise à limiter le réchauffement à +1,5 °C … " },
  "sources": "…",
  "journal": ["…"]                 // dernières alertes du calcul (pour le débogage)
}
```

Remarques
- Deux sources : ERA5 (Copernicus) pour les chiffres mondiaux et les courbes ; pour la carte et la France, le modèle GFS de la NOAA (la veille) moins la normale ERA5 1990-2019 de WeatherBench 2. La carte est indicative (biais modèle de quelques dixièmes à 1-2 °C localement, surtout en montagne et aux pôles). Elles ne donnent pas exactement les mêmes valeurs ; la carte sert à voir où il fait plus chaud ou plus froid que d'habitude.
- Les derniers jours d'ERA5 sont « préliminaires » (ils peuvent bouger de quelques centièmes).
- Le CO₂ quotidien de Mauna Loa est ponctuellement absent (maintenance) : utiliser `co2.mois` en priorité.

## `grille.json` (écart près de la ville choisie)
Grille de 1,5° (121 × 240, latitudes de 90 à −90, longitudes de 0 à 358,5) des écarts de la carte, en entiers signés sur 1 octet codés en base64 :
écart (°C) = valeur × `pas` (0,2) ; `vide` (−128) = pas de donnée. `hier` = écart de la carte du jour, `j30` = moyenne de la carte des 30 jours (si elle existe).
La page fait la moyenne des 9 cases autour de la ville (≈ 450 km de côté) : une case seule est trop bruitée (relief, côtes).
```jsonc
{ "lat0": 90, "dlat": -1.5, "lon0": 0, "dlon": 1.5, "nlat": 121, "nlon": 240, "pas": 0.2, "vide": -128,
  "hier": { "date": "2026-12-13", "a": "base64…" }, "j30": { "du": "…", "au": "…", "n": 30, "a": "base64…" } }
```

## `villes.json` (ERA5 près de chez toi)
Pour les 49 villes de la liste du site (`villes.json` à la racine, noms de `site/app.js`), température moyenne quotidienne de l'air à 2 m depuis 1940
au point de la réanalyse ERA5 le plus proche (0,25°), via l'API historique d'Open-Meteo (`models=era5`, CC BY 4.0). ERA5 arrive avec ~5 jours de retard.
Open-Meteo compte ~1 appel par tranche de 14 jours : la série d'une ville (~2 300 appels) se charge par tranches de 10 ans, 2 villes par passage
(`PLANETE_VILLES_MAX`), puis chaque passage n'ajoute que les 20 derniers jours. Séries gardées dans `cache/era5/<id>.npz` ; `PLANETE_VILLES=0` coupe tout.
```jsonc
{ "maj": "…", "source": "…", "reference": "1991-2020", "prets": 2, "total": 49,
  "en_attente": [ { "id": "nantes", "nom": "Nantes", "la": 47.2, "lo": -1.55 } ],
  "villes": { "grenoble": { "nom": "Grenoble", "la": 45.19, "lo": 5.72, "point": { "la": 45.25, "lo": 5.75, "alt": 214 }, "fin": "2026-12-08",
      "normale_9120": 13.3, "normale_6190": 12.1,                 // moyennes annuelles 1991-2020 et 1961-1990
      "an0": 1940, "ans": [10.53, …],                              // moyenne de chaque année complète depuis an0
      "mois": [ { "nom": "novembre 2026", "du": "…", "au": "…", "t": 10.1, "normale": 8.4, "a": 1.8, "rang": [9, 87],   // rang 1 = le plus doux depuis 1940
                  "record": { "an": 1994, "t": 11.2 }, "plus_froid": { "an": 1966, "t": 3.7 } },
                { …mois en cours, "partiel": true } ],             // le mois en cours dès 5 jours de données
      "annee": { …même forme, du 1er janvier à "fin" },
      "decennies": [[1940, -1.74], …],                             // moyenne de chaque décennie complète, écart à 1991-2020
      "dix_ans": { "de": 2016, "a": 2025, "t": 14.2, "vs_6190": 2.2 } } } }
```
