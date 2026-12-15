# Aurores et tempêtes solaires : contrat de `d/aurores/jour.json`

Produit par `outils/aurores.py` (workflow « Aurores », toutes les heures) → branche `aurores` → copié par `outils/assemble.py` dans `public/d/aurores/`.
Toute valeur peut être `null` (source injoignable) : la page masque alors le bloc concerné. Heures en UTC (`…Z`) ; les champs `*_txt`, `jour`, `heure` sont déjà en heure de Paris et en français.

```
{
 "date": "2026-12-12",                 jour (heure de Paris) du calcul
 "maj": "2026-12-12T00:21Z", "maj_txt": "samedi 12 décembre à 1 h",
 "une": {"titre": "Calme sur le Soleil, pas d’aurore en vue en France",
         "texte": "2 phrases",
         "note": {"carte": "nord", "txt": "L’ovale descend jusqu’à 60° de latitude", "x": 0.55, "y": 0.80}},   x/y = fractions de l'image carrée
 "ce_soir": {"nuit": "nuit du vendredi 11 décembre au samedi 12 décembre", "quand": "cette nuit" | "ce soir",
             "kp_max": 4.0, "kp_max_txt": "4", "g": 0,          Kp prévu le plus fort de la nuit (18 h → 7 h, heure de Paris) ; g = niveau de tempête 0-5
             "kp_mesure": 3.67, "kp_mesure_txt": "4−", "mesure_depasse_prevision": false, "note_kp": null,   si le Kp estimé en ce moment dépasse kp_max : note_kp le dit (« le Kp mesuré dépasse la prévision »), reprise en tête de phrase
             "meilleure_heure": "entre 23 h et 2 h",
             "regions": [{"id": "nord|bretagne|centre|sud", "nom": "Nord, Normandie et Île-de-France", "kp_requis": 6.33, "kp_requis_txt": "6+",
                          "chance_aurore": 0-4, "chance": 0-4, "chance_txt": "nulle|très faible|faible|possible|bonne",   chance = chance_aurore diminuée par les nuages
                          "nuages": 80, "ciel_txt": "dégagé|quelques nuages|nuageux|très nuageux|couvert", "heure_claire": "5 h", "villes": 11}],
             "phrase": "…", "bord_ovale_europe": 60.0},    latitude la plus basse de l'ovale (probabilité ≥ 10 %) entre 10° O et 30° E
 "kp": {"actuel": 2.33, "actuel_txt": "2+", "etat": "calme|un peu agité|agité|tempête faible…", "g": 0, "note": "phrase si le Kp mesuré dépasse la prévision, sinon null",
        "max24": 3.67, "max24_txt": "4−", "prevu_max": 4.67, "prevu_max_txt": "5−", "prevu_max_quand": "samedi 12 décembre vers 22 h",
        "obs":  [{"t", "jour", "heure", "kp", "kp_txt", "g", "type": "observé"}],          72 dernières heures, tranches de 3 h
        "prev": [{"t", "jour", "heure", "kp", "kp_txt", "g", "type": "estimé|prévu"}],     3 jours à venir
        "explication": "…"},
 "vent": {"vitesse": 551, "vitesse_txt": "lent|normal|rapide|très rapide", "densite": 4.1, "bz": -5.1, "bz_txt": "tourné vers le sud : favorable aux aurores", "bt": 7.5,
          "maj": "…Z", "serie": [{"t", "v", "bz"}] (24 h, pas de 30 min), "phrase": "…"},
 "echelles": {"G": {"niveau": 0, "txt": "aucune", "nom": "Tempête magnétique", "explication"}, "S": {…}, "R": {…},
              "jours": [{"jour": "2026-12-12", "jour_txt": "samedi 12 décembre", "G": 1, "G_txt": "faible", "eruption_moyenne": 25, "eruption_forte": 5, "particules": 1}]},   prévisions NOAA (probabilités en %)
 "alertes": [{"t", "type": "alerte|avertissement|veille|bilan|…", "titre": "en français simple (motifs connus, sinon résumé générique : jamais d’anglais)", "titre_en", "code", "echelle": "G1|S1|R2|null"}],   48 dernières heures, 8 au plus
 "eruptions": {"liste": [{"t", "classe": "M1.4", "force": "moyenne|forte|très forte|extrême", "jour", "heure"}], "n24": 1, "n7": 2, "explication"},   classes M et X sur 7 jours
 "cme": {"liste": [{"t", "jour", "heure", "vitesse": 820, "type": "C", "vers_terre": true, "frolement": false, "arrivee": "…Z", "arrivee_txt", "kp_prevu": [4, 7]}],   éjections de masse coronale des 7 derniers jours (NASA CCMC, DONKI ;
         "n7": 11, "vers_terre": [ … arrivée prévue dans le futur ou depuis moins de 24 h ], "explication"},                               arrivée et Kp prévus par le modèle WSA-ENLIL ; null si DONKI injoignable)
 "cartes": {"nord": {"carte": "nord.webp", "carte_hd": "nord_hd.webp", "anim": ["nord_2026121123.webp", …],   12 dernières heures, une image par heure (460 px)
                     "taille": [760, 760], "taille_hd": [1400, 1400], "proj": "polaire", "lat_min": 40,
                     "obs": "…Z", "prevu": "…Z", "p_max": 55,                    OVATION : heure des mesures et heure prévue (~30-90 min plus tard), probabilité maxi (%)
                     "etiq": [{"nom": "Paris", "x": 0.52, "y": 0.91, "type": "ville|terre|pole"}]},
            "sud": {…}},
     Images RGBA (coins transparents), disque en projection azimutale équidistante centrée sur le pôle, du pôle à 40° de latitude ;
     Nord : Greenwich en bas (l'Europe en bas) ; Sud : Greenwich en haut. Côté jour plus clair. Couleur de l'aurore = probabilité (vert → jaune → orange).
 "historique": {"annee": 2026, "jours_tempete": 21, "jours_forte": 3,       jours avec Kp ≥ 5− (G1) et ≥ 7− (G3), depuis le 1er janvier
                "rang_a_date": [5, 95], "moyenne_a_date": 18.4,           rang parmi les années depuis 1932 à la même date (1 = le plus de tempêtes), moyenne 1991-2020
                "annees": [{"an", "tempete", "forte", "tempete_a_date", "forte_a_date", "complet"}],   depuis 1932
                "derniere_grande": {"date": "2025-11-12", "kp": 8.67, "kp_txt": "9−", "g": 5},          dernier jour avec Kp ≥ 8−
                "fortes_annee": [{"date", "kp", "kp_txt", "g"}], "kp30": [{"j", "kp", "g"}], "phrase": "…"},
 "cycle": {"mois": ["1996-01", …], "taches": [...], "lisse": [...], "prevu": [{"mois", "ssn", "haut", "bas"}], "cycle": 25, "pic_cycle": {"mois", "taches"}, "phrase"},
 "neuf": [{"t": "Éruption moyenne de classe M1.4", "x": "Vendredi 11 décembre vers 4 h 30", "c": "#FFD23F"}],   2 à 3 lignes « Quoi de neuf depuis hier »
 "etat_sources": {"kp": "ok", "ovation": "ok", …},
 "sources": "…"
}
```

Kp → niveau de tempête (échelle NOAA) : 5− (4,67) = G1 faible, 6− = G2 modérée, 7− = G3 forte, 8− = G4 sévère, 9− = G5 extrême.
Chance d'aurore : Kp requis pour la voir (souvent en photo, bas sur l'horizon nord) : 6+ dans le Nord, 7− en Bretagne, 7+ au Centre et dans l'Est, 8+ dans le Sud.

Kp « du moment » (`kp.actuel`, `ce_soir.kp_mesure`) : l'estimation 1 min de la NOAA repart de 0 au début de chaque tranche de 3 h et monte à mesure que la tranche avance ; le calcul garde la plus forte valeur entre l'estimation en cours et la dernière de la tranche précédente (avant le 14/12/2026 : « Kp 0 » affiché en début de tranche).
CME : DONKI est lu au plus toutes les 3 h (CCMC, sinon api.nasa.gov avec la clé de démonstration), dernier résultat gardé 12 h dans `cache/cme.json`.
Page (site/pages/aurores.js) : la chance pour une ville, le Kp nécessaire et la limite de visibilité sont calculés dans le navigateur (latitude magnétique du dipôle, pôle 80,9° N 72,8° O ; bord de l'ovale selon le Kp, table NOAA ; visible à l'horizon quand l'ovale passe à 3° au nord) ; les nuages de la nuit viennent de `d/ciel/jour.json` (`villes[]` : nom, la, lo, nuages, verdict ; villes de France), « — » si ce fichier manque, date d'une autre nuit ou change de format. `une` (accueil) : francophone, même méthode (Kp le plus fort des 24 h à venir, lieu le plus au sud atteint en Amérique et en Europe). `ce_soir.regions` et `ce_soir.phrase` (France, nuages Open-Meteo) restent dans le fichier mais ne sont plus affichés.

