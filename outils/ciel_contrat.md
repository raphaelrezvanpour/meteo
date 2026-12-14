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
 "villes": [{"nom": "Brest", "la": 48.39, "lo": -4.486, "nuages": 18, "verdict": "dégagé | quelques nuages | nuageux | couvert", "meilleure_heure": "…"}],   // nuages = moyenne de la nuit noire → 5 h (%) ; null sans prévision
 "nuages": {"source": "Météo-France", "run": "2026-12-14T03:00:00Z", "disponible": true},   // disponible false : prévision absente, la page l'indique (pas de carte_nuages)
 "nuit_h": {"fichier": "nuit.json", "heures": 18, "debut": "…", "fin": "…"},   // null sans prévision ; voir nuit.json ci-dessous
 "carte_ciel": {"fichier": "ciel.webp", "heure": "…", "taille": [1600, 760], "azimut": [90, 270], "hauteur_max": 75, "sol_px": 70,
                "etiquettes": [{"nom": "Jupiter", "x": 0.52, "y": 0.31, "type": "planete | lune"}]},   // x, y en fractions de l’image
 "carte_nuages": {"fichier": "nuages.webp", "bbox": [-5.5, 41.0, 10.0, 51.5], "taille": [900, 940],
                  "etiquettes": [{"nom": "Paris", "x": 0.5, "y": 0.29, "verdict": "…", "nuages": 40}]},  // projection équirectangulaire
 "sources": "…"
}
```

Carte du ciel : vue vers le sud (est à gauche, ouest à droite), à 21 h (ou à la nuit noire si elle est plus tardive), étoiles Hipparcos jusqu’à la magnitude 4,6, lignes des constellations (Stellarium), planètes en jaune, Lune avec sa phase.

Nuages : les prévisions du site (branche `donnees-essai`, à défaut `donnees`), c'est-à-dire AROME de Météo-France corrigé par les autres modèles. Villes : `previsions.json` (nuages bas `cl`, moyens `cm`, hauts `ch`) ; carte : images `nuages/HH.webp` de la carte du site, au sud de 41,89° N (hors de ces images) AROME 0,025° de la page Cartes des modèles (branche `modeles`). Nébulosité = 100 × (1 − (1 − bas) × (1 − moyens) × (1 − 0,6 × hauts)), le « % de nuages » de la carte. Plus d'Open-Meteo.

`d/ciel/nuit.json` (page Ciel de nuit, ville choisie) : nébulosité heure par heure (%, entier, `null` si inconnue), de l'heure pleine avant le coucher du Soleil à celle après son lever (Paris), mêmes séries que la carte et le tableau des villes :

```json
{"heures": ["2026-12-14T16:00+01:00", "…"],
 "villes": [{"nom": "Grenoble", "la": 45.19, "lo": 5.72, "c": [60, 59, "…"]}],                    // null si la ville n'a pas de prévision
 "grille": {"la_nord": 51.5, "lo_ouest": -5.5, "pas": 0.75, "ny": 15, "nx": 21, "c": [[[…heures…], …colonnes d'ouest en est], …lignes du nord au sud]}}
```

La page prend la série de la ville si elle est dans la liste (même nom, à moins de 5 km), sinon l'interpole entre les 4 points de grille voisins. Elle recalcule elle-même, pour la position de la ville, le Soleil, la Lune et les planètes (site/pages/ciel.js, bloc `<astro>`) ; éclipses, Station spatiale et carte du ciel restent ceux de Paris. Publication : outils/assemble.py copie `nuit.json` avec `jour.json` ; sans lui, la page reprend la moyenne de la nuit de la ville.
