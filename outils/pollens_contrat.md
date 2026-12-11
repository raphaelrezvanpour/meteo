# Contrat de `d/pollens/jour.json` (page « Suivi des pollens »)

Produit par `outils/pollens.py` (workflow `pollens.yml`, toutes les 6 h, branche `pollens` sans historique),
copié dans `public/d/pollens/` par `outils/assemble.py`. Toute valeur peut être `null` ; une clé absente = donnée indisponible.

Source : Open-Meteo Air Quality, modèle CAMS Europe (prévisions horaires, hier + 4 jours), sans clé.
Hors saison (l'hiver), CAMS ne publie pas de pollens : `dispo` vaut `false` et les cartes restent vides ; la page vit alors du calendrier.

## En-tête
| clé | exemple | sens |
|---|---|---|
| `date` | `"2026-12-12"` | jour (heure de Paris) |
| `maj` | `"2026-12-12T06:10Z"` | heure du calcul (UTC) |
| `dispo` | `true` | CAMS a fourni des valeurs (sinon saison au repos) |
| `synthetique` | `false` | `true` seulement pour un essai hors ligne |

## `une` : la nouvelle du jour
```json
{"titre": "Bouleau : risque élevé dans 12 villes, dont Lille et Metz",
 "texte": "Le bouleau domine aujourd’hui ; les graminées sont aussi présentes. Pic attendu jeudi pour le bouleau à Nancy.",
 "note": "Bouleau : très élevé à Metz", "x": 0.79, "y": 0.27, "plante": "bouleau"}
```
`note`, `x`, `y` (fractions 0–1 de l'image des cartes) et `plante` n'existent que s'il y a quelque chose à pointer.

## `niveaux` : échelle commune
`[{"n":0,"nom":"nul","c":"#E9E4D8"}, {"n":1,"nom":"faible","c":"#BFDDA0"}, {"n":2,"nom":"moyen","c":"#F2D65C"}, {"n":3,"nom":"élevé","c":"#F29A3E"}, {"n":4,"nom":"très élevé","c":"#D9452F"}]`

## `plantes` : les 6 plantes mesurées (clés `aulne`, `bouleau`, `graminees`, `armoise`, `olivier`, `ambroisie`)
```json
"bouleau": {"nom": "Bouleau", "type": "arbre", "allerg": "fort", "couleur": "#3F8F5A",
  "seuils": [1, 10, 50, 200], "unite": "grains/m³",
  "max": 3, "villes_moyen_plus": 14, "villes_eleve_plus": 6, "moyenne_villes": 22.4,
  "cartes": [{"jour": "2026-12-12", "nom_jour": "aujourd’hui", "f": "bouleau_20261212.webp"}, … 4 jours],
  "carte_hd": "bouleau_hd.webp"}
```
- `seuils` : moyenne de la journée en grains/m³ ; nul < s0 ≤ faible < s1 ≤ moyen < s2 ≤ élevé < s3 ≤ très élevé.
  Repères indicatifs : arbres 1/10/50/200 ; graminées 1/5/30/100 ; armoise 1/5/15/50 ; ambroisie 1/3/10/30 (gêne dès quelques grains).
- `max` : niveau le plus fort parmi les villes aujourd'hui.

## `toutes` : toutes plantes confondues (niveau le plus fort en chaque point)
```json
{"cartes": [{"jour": "2026-12-12", "nom_jour": "aujourd’hui", "f": "toutes_20261212.webp"}, …],
 "carte_hd": "toutes_hd.webp",
 "anim": [{"f": "toutes_2026121200.webp", "t": "2026-12-12T00:00"}, … toutes les 6 h sur 4 jours]}
```

## `cadre` : géométrie des cartes
Même cadre que les autres cartes du site (Mercator, lon −12,6 → 9,9, haut 51,5° N, rapport 16:10) :
`{"proj":"mercator","lon0":-12.6,"lon1":9.9,"lat_haut":51.5,"lat_bas":40.8,"taille":[1000,625],"taille_hd":[2000,1250],"taille_anim":[800,500]}`.
Les cartes sont complètes (mer, terres, frontières des pays et départements déjà dessinées) ; `x`/`y` partout = fractions de l'image.

## `villes` : les 49 villes du site
```json
{"id": "lille", "nom": "Lille", "la": 50.63, "lo": 3.06, "x": 0.697, "y": 0.088,
 "niv": 3, "dominante": "bouleau",
 "plantes": {"bouleau": {"v": 64.2, "niv": 3, "hier": 2, "j": [3, 4, 3, 2], "vj": [64.2, 210.0, 80.1, 30.5]}, …},
 "pic": {"jour": "2026-12-14", "nom_jour": "lundi", "plante": "bouleau", "niv": 4}}
```
- `v` : moyenne d'aujourd'hui (grains/m³) ; `niv` : niveau d'aujourd'hui ; `hier` : niveau d'hier ;
  `j` / `vj` : niveaux / valeurs d'aujourd'hui puis des 3 jours suivants.
- `niv` de la ville = niveau le plus fort toutes plantes ; `dominante` = plante qui le donne (null si rien).
- `pic` : le jour à venir où le niveau devient plus fort qu'aujourd'hui (au moins « moyen »), sinon null.

## `classement` : jusqu'à 10 villes les plus touchées aujourd'hui
`[{"id":"metz","nom":"Metz","niv":4,"dominante":"bouleau"}, …]` (vide hors saison)

## `neuf` : « Quoi de neuf depuis hier » (1 à 3 lignes)
`[{"t":"Bouleau : en hausse","x":"Jusqu’au niveau « élevé » (Lille et Metz)","c":"#F29A3E","plante":"bouleau"}]`

## `calendrier` : pour que la page serve aussi en hiver
```json
{"en_saison": ["Graminées", …],
 "arrivent": [{"nom": "Cyprès", "dans_jours": 29, "quand": "dans 4 semaines"}, … 4 au plus],
 "plantes": [{"nom": "Bouleau", "debut": "03-15", "fin": "05-15", "pic": 4, "ou": "surtout au nord de la Loire et dans l’Est",
              "allerg": "fort", "mesure": "bouleau", "en_saison": false, "dans_jours": 93}, … 15 plantes]}
```
`mesure` = clé de `plantes` quand la page a des cartes pour cette plante, sinon null (calendrier seulement).
Dates : repères usuels en France métropolitaine (« début » MM-JJ, « fin » MM-JJ, mois du pic), à titre indicatif.

## `annee`
`{"jours_eleve": 18, "depuis": "2026-12-12"}` : jours de l'année avec au moins une ville à « élevé » ou plus,
comptés depuis `depuis` (l'historique s'accumule dans `cache/historique.json` de la branche, un résumé par jour).

## `sources`
Texte d'attribution à afficher (CAMS / Open-Meteo CC BY 4.0, repères indicatifs, renvoi vers le RNSA).
