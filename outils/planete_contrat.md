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
             "etiq": [ { "nom": "Europe", "x": 0.54, "y": 0.21 } ] },
  "co2": { "mois": { "nom": "novembre 2026", "ppm": 425.31, "il_y_a_un_an": 422.05, "hausse": 3.26 },
           "jour": { "date": "2026-12-09", "ppm": 427.68 },    // dernière valeur quotidienne de Mauna Loa (peut manquer)
           "hausse_par_an_10ans": 2.45, "preindustriel": 280,
           "annees": { "ans": [1959, …], "ppm": […] },          // moyennes annuelles
           "mensuel": { "dates": ["2021-12", …], "ppm": […] } }, // 60 derniers mois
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
