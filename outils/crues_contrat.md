# Contrat de `d/crues/jour.json` (page « Suivi des rivières, des crues et de la sécheresse »)

Produit par `outils/crues.py` (workflow Crues, toutes les 3 h), publié sur la branche `crues`, copié par `outils/assemble.py` dans `public/d/crues/`.
Toute clé peut valoir `null` si la source est indisponible : le front masque alors la section.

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
   "compte": {"vert": 230, "jaune": 3, "orange": 1, "rouge": 0},      // nombre de tronçons
   "niveau_max": "orange",
   "troncons": [{"nom": "Oise aval", "niv": 3, "couleur": "orange", "x": 0.52, "y": 0.20}],   // seulement jaune et plus, du plus grave au moins grave
   "phrase": "1 tronçon en vigilance orange, 3 en jaune."
 },
 // couleurs des tronçons dans l'image : vert dessiné en bleu « rivière » #5B8FD1 (trait fin), jaune #F6C35A, orange #F08A3C, rouge #D9472B (trait épais).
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

 "sources": "…"                        // texte à afficher en pied de page
}
```

## Cache (branche `crues`, dossier `cache/`, ne pas publier)
- `stations.json` : station hydrométrique retenue pour chaque rivière (revue tous les 30 jours).
- `debits_mensuels.json` : médianes des débits mensuels par station (revues tous les 30 jours).
- `nappes_stations.json`, `nappes_stats.json` : station piézométrique par département et moyennes mensuelles par année.
- `departements.geojson` : contours.
- `jour_AAAA-MM-JJ.json` : instantanés des 4 derniers jours (pour « depuis hier »).
