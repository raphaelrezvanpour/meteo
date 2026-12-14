# Contrat de `d/ciel/jour.json` (outils/ciel.py, branche `ciel`, une à deux fois par jour)

Heures : ISO 8601 heure de Paris. Calculs pour Paris (48,857° N, 2,352° E) ; quelques minutes d’écart ailleurs. Toute valeur peut être `null`.

```json
{
 "date": "2026-12-12", "maj": "2026-12-12T13:45Z", "ville_ref": "Paris",
 "titre": "Étoiles filantes : les Géminides culminent lundi",
 "texte": "Jusqu’à 150 par heure sous un ciel parfait, venant de la constellation des Gémeaux. …",
 "phrase": "Lune éclairée à 7 % (premier croissant), à voir : Vénus, Mars, Jupiter, Saturne, nuit noire dès 18 h 49.",
 "neuf": [{"t": "…", "x": "…"}],                                  // 0 à 3 lignes
 "soleil": {"coucher": "…", "nuit_noire": "…", "fin_nuit_noire": "…", "lever": "…"},   // nuit noire = Soleil à −18°
 "lune": {"phase": "Premier croissant", "illum": 0.069, "angle": 30.3, "lever": "…", "coucher": "…", "distance_km": 406300,
          "prochaines": [{"nom": "Premier quartier", "h": "…"}]},          // angle : 0 nouvelle, 90 PQ, 180 pleine, 270 DQ
 "planetes": [{"nom": "Jupiter", "visible": true, "quand": "toute la nuit | en soirée | en première partie de nuit | en seconde partie de nuit | avant l’aube | au milieu de la nuit",
               "debut": "…", "fin": "…", "meilleur": "…", "haut": 54, "dir": "sud", "az": 179, "mag": -2.3, "constellation": "Lion", "elong": 113}],
               // visible = au-dessus de 8° pendant que le Soleil est sous −8° ; {"nom": "Mercure", "visible": false} sinon
 "conjonctions": [{"planete": "Saturne", "sep": 3.2}],            // Lune–planète à moins de 6° à l’heure de la carte
 "essaims": [{"nom": "Géminides", "debut": "2026-12-04", "pic": "2026-12-14", "fin": "2026-12-20", "thz": 150, "radiant": "Gémeaux",
              "actif": true, "jours_avant_pic": 3, "lune_pic": 0.21, "conseil": "Lune absente ou fine : bonnes conditions"}],   // pics des 60 prochains jours (dates IMO approchées)
 "eclipses": [{"type": "Éclipse de Soleil partielle à Paris | Éclipse de Lune partielle | Éclipse de Lune totale", "corps": "soleil|lune", "h": "…",
               "debut": "…", "fin": "…", "visible_france": true, "magnitude": 0.6, "obscuration": 0.51, "hauteur": 43, "note": "…"}],   // 3 ans
 "iss": {"tle_epoque": "…", "passages": [{"debut": "…", "max": "…", "fin": "…", "haut": 62, "de": "ouest", "vers": "est", "mag": -3.1, "duree_min": 6}]},  // passages visibles de Paris, 5 jours
 "nuit_h": {"fichier": "nuit.json", "heures": 18, "debut": "…", "fin": "…"},   // null sans nuages ; voir nuit.json
 "astres": {"fichier": "astres.json", "iss": true, "eclipses": 8, "etoiles": 900},   // voir astres.json
 "villes": [{"nom": "Brest", "la": 48.39, "lo": -4.486, "nuages": 18, "verdict": "dégagé | quelques nuages | nuageux | couvert", "meilleure_heure": "…"}],   // nuages = moyenne de la nuit noire → 5 h (%)
 "carte_ciel": {"fichier": "ciel.webp", "heure": "…", "taille": [1600, 760], "azimut": [90, 270], "hauteur_max": 75, "sol_px": 70,
                "etiquettes": [{"nom": "Jupiter", "x": 0.52, "y": 0.31, "type": "planete | lune"}]},   // x, y en fractions de l’image
 "carte_nuages": {"fichier": "nuages.webp", "bbox": [-5.5, 41.0, 10.0, 51.5], "taille": [900, 940],
                  "etiquettes": [{"nom": "Paris", "x": 0.5, "y": 0.29, "verdict": "…", "nuages": 40}]},  // projection équirectangulaire
 "sources": "…"
}
```

Carte du ciel : vue vers le sud (est à gauche, ouest à droite), à 21 h (ou à la nuit noire si elle est plus tardive), étoiles Hipparcos jusqu’à la magnitude 4,6, lignes des constellations (Stellarium), planètes en jaune, Lune avec sa phase.

## Fichiers pour la page (ville choisie)

`d/ciel/nuit.json` : nébulosité Open-Meteo heure par heure (%, entier, `null` si inconnue), de l'heure pleine avant le coucher du Soleil à celle après son lever (Paris). Mêmes séries que la carte et le tableau des villes :

```json
{"source": "Open-Meteo", "heures": ["2026-12-14T16:00+01:00", "…"],
 "villes": [{"nom": "Grenoble", "la": 45.19, "lo": 5.72, "c": [51, 43, "…"]}],                  // c null si la ville n'a pas de prévision
 "grille": {"la_nord": 51.5, "lo_ouest": -5.5, "pas": 0.75, "ny": 15, "nx": 21, "c": [[[…heures…], …colonnes d'ouest en est], …lignes du nord au sud]}}
```

`d/ciel/astres.json` : de quoi recalculer dans la page, pour la position de la ville choisie, la Station spatiale, les éclipses de Soleil et la carte du ciel :

```json
{"v": 1,
 "iss": {"t0": "2026-12-14T10:37:40Z", "pas": 20, "tle_epoque": "…",
         "segments": [{"t": 1765708660.0, "p": [x, y, z, …], "e": "0111…"}]},   // positions SGP4 (skyfield) toutes les 20 s, repère terrestre ITRS en km/10 ; e : 1 = éclairée par le Soleil
                                                                              // seulement quand le point sous la Station est à moins de 1 700 km du cadre de la carte (5 jours)
 "eclipses_soleil": [{"t": 1801907767.3, "pas": 600, "s": [[ad, dec, km], …], "l": [[ad, dec, km], …]}],   // Soleil (s) et Lune (l) géocentriques apparents du jour,
                                                                              // toutes les 10 min, ±6 h autour des nouvelles lunes où ils passent à moins de 1,7° (3 ans)
 "etoiles": [[hip, ad, dec, mag], …], "lignes": [[hip1, hip2], …]}            // Hipparcos J2000 (mag < 4,6) et lignes Stellarium
```

La page (site/pages/ciel.js, blocs `<astro>` et `<astro2>`) : Soleil, Lune et planètes (Meeus, éléments du JPL) ; passages de la Station au-dessus de 10°, éclairée au plus haut et Soleil sous −6° chez soi ; éclipses de Soleil minute par minute (séparation topocentrique, Soleil au-dessus de −0,5°) ; éclipses de Lune visibles si la Lune est levée au maximum ; carte du ciel à 21 h (ou à la nuit noire si plus tard), même dessin que `carte_ciel`. Sans ville choisie : Paris. Sans ces fichiers : calculs pour Paris de jour.json, et la page le dit. Publication : outils/assemble.py copie `nuit.json` et `astres.json` avec `jour.json`.
