# Contrat de `public/d/skiradar.json` (stations de ski : ouverture, pistes, hauteurs de neige)

Produit par `outils/skiradar.py` dans la collecte (workflow `collecte-parallele.yml`, étape « Hauteurs de neige (SkiRadar) »), d'après le flux ouvert
`https://api.skiradar.fr/api/v1/geo-feed?niche=montagne` (fiche data.gouv.fr « SkiRadar — feed JSON des stations de ski françaises », éditeur Hestia Data).
Licence du flux (champ `licence` de l'enveloppe) : « Données factuelles réutilisables avec attribution « skiradar.fr » et lien vers la fiche ».
Le site cite donc skiradar.fr et met un lien vers la fiche de chaque station (`u`). Lu par la page Montagne (`site/pages/montagne.js`), l'ancienne page
et les pages des stations (`app.js`), et `site/neigesol.js`. Toute valeur peut valoir `null` : « non relevé », jamais « zéro » ni « fermé ».

```json
{"t": "2026-12-14T12:11:06.774Z",      // heure du flux (generatedAt) ; au-delà de 30 h, la page dit « mise à jour en retard »
 "lic": "…",                           // rappel de la licence
 "s": [{"id": "alpe-d-huez", "n": "Alpe d'Huez", "la": 45.09, "lo": 6.07, "m": "alpes-du-nord",   // massif : alpes-du-nord, alpes-du-sud, pyrenees, massif-central, jura, vosges, corse
        "ab": 1860, "as": 3330, "av": 1860,               // altitudes du bas, du haut du domaine, du village (m)
        "co": "Huez",                                     // commune
        // bulletin du jour, publié par la station (null si aucun relevé de moins de 48 h)
        "st": "partiel",                                  // ouvert | partiel | ferme | inconnu
        "nh": 190, "nb": 55,                              // neige en haut / en bas des pistes (cm), déclarée par la station
        "po": 70, "pt": 112, "ro": 54, "rt": 68,          // pistes ouvertes / total, remontées ouvertes / total (le total peut être celui du domaine relié)
        "pv": [[22, 37], [22, 30], [20, 29], [6, 16]],    // [ouvertes, total] pour les vertes, bleues, rouges, noires
        "dc": "2026-11-25",                               // dernière chute de neige
        "rl": "2026-12-13T15:02:13.000Z",                 // heure du relevé : toujours la lire avant de citer un chiffre
        "src": "anmsm", "ed": "Office de Tourisme",       // d'où vient la hauteur : bulletin-station (ed = éditeur), anmsm (ed = déclarant), meteo-france-nivo
        "po2": null, "pz": null,                          // poste nivo Météo-France et son altitude, si la hauteur vient de lui
        // domaine skiable (préséance : site de la station > ANMSM > registre STRMTG > OpenStreetMap)
        "km": 143, "kmr": 250, "dr": "Alpe d'Huez Grand Domaine Ski",   // km de pistes de la station seule, du domaine relié, nom du domaine relié
        "kms": "anmsm",                                   // source des km (« osm » : © contributeurs OpenStreetMap, ODbL)
        "pT": [37, 30, 29, 16], "rT": 68,                 // pistes par couleur et remontées, au total
        "sp": true, "nk": 22,                             // snowpark, km de ski nordique
        "js": 124, "jsp": "L Alpe d Huez (SATA)", "jsz": 1860,   // jours skiables moyens (hivers mesurés au poste Météo-France voisin), poste, altitude
        "w": 11, "u": "https://skiradar.fr/stations/alpe-d-huez", "so": "https://www.alpedhuez.com/"}]}   // webcams, fiche skiradar.fr (lien obligatoire), site officiel
```
Les kilomètres de pistes OUVERTS ne sont pas publiés (ni par les stations, ni par le flux) : la page donne le nombre de pistes ouvertes et la longueur totale du domaine.
