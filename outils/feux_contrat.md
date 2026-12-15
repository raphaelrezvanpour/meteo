# Feux de forêt : contrat de `d/feux/jour.json`

Produit par `outils/feux.py`. Le workflow Feux le publie toutes les 6 h sur la branche `feux` ; `outils/assemble.py` le copie dans `public/d/feux/`.
Toute clé peut valoir `null` si sa source est indisponible : le front masque alors la section.
Les positions `x`/`y` sont des fractions (0–1) de la largeur et de la hauteur de l'image indiquée.

## En-tête

- `date` : jour de Paris (`AAAA-MM-JJ`).
- `maj` : heure UTC du calcul (`AAAA-MM-JJTHH:MMZ`).
- `version` : version du format.
- `erreurs` : parties dont la source a manqué au dernier calcul (`danger`, `feux`, `surfaces`, `effis`). La page dit alors « données indisponibles », jamais « aucun feu ».
- `saison` : `"active"` ou `"calme"`. La page peut l'utiliser pour changer d'angle : en hiver, elle montre plutôt le bilan de l'année et l'hémisphère Sud.

## `classes` : légende du danger (classes EFFIS de l'indice FWI)

Une liste de 6 entrées `{niv, nom, fwi_max, c}` :

| niv | nom | FWI | couleur |
|---|---|---|---|
| 0 | très faible | < 5,2 | #B9DDB4 |
| 1 | faible | < 11,2 | #E3E7A0 |
| 2 | modéré | < 21,3 | #F5CF5F |
| 3 | élevé | < 38 | #F1953C |
| 4 | très élevé | < 50 | #D9452B |
| 5 | extrême | ≥ 50 | #8E1B3A |

Pour `extrême`, `fwi_max` vaut `null`.

## `une` : la nouvelle du jour

```json
{"titre": "Danger d’incendie élevé dans 20 départements",
 "texte": "Air sec et vent rendent la végétation très inflammable, surtout dans le Tarn. …",
 "carte": "france",
 "x": 0.496, "y": 0.743,
 "note": "Danger élevé dans le Tarn"}
```

- `carte` vaut `france` ou `monde` : c'est la carte sur laquelle poser la note jaune.
- `x`/`y` donnent la position de la note sur cette carte.

Ordre de priorité pour choisir la nouvelle :
1. danger élevé ou plus en France aujourd'hui ;
2. danger qui montera dans les 3 jours ;
3. au moins 5 feux repérés en France ;
4. le plus gros feu du monde (de l'hémisphère Sud hors été) ;
5. sinon, le bilan de l'année.

## `neuf` : « Quoi de neuf depuis hier »

2 à 3 entrées `{t, x, c}` : un titre, une précision, une couleur de pastille.

## `france` : danger d'incendie

La grille couvre aussi la Belgique, le Luxembourg et la Suisse (codes `BE`, `LU`, `CH`) : ils sont colorés sur les cartes, donnés dans `voisins`, mais jamais comptés dans `jours` ni `deps` (France seule). `bbox` vaut `[-5.6, 41.2, 10.6, 51.6]`.

```json
{"carte": "france_J0.webp", "carte_hd": "france_hd.webp", "anim": ["france_J0.webp", "…", "france_J6.webp"],
 "taille": [900, 847], "taille_hd": [1800, 1694], "bbox": [-5.6, 41.2, 10.0, 51.3], "proj": "equi", "lat_ref": 46.5,
 "phrase": "Danger d’incendie faible aujourd’hui au plus fort, en Haute-Corse. Sols bien humides en profondeur. Depuis janvier, …",
 "jours": [{"date": "2026-12-12", "nom": "Aujourd’hui", "carte": "france_J0.webp", "niv_max": 1, "dep_max": "Haute-Corse", "code_max": "2B",
            "n_eleve": 0, "n_modere": 0, "pluie_mm": 3.1, "vent_max": 54}],
 "deps": [{"code": "13", "nom": "Bouches-du-Rhône", "fwi": [4.2, "…7 valeurs"], "niv": [0, "…"], "x": 0.69, "y": 0.83}],
 "secheresse": {"dc_moy": 62, "mot": "sols bien humides en profondeur"},
 "feux": [{"la": 43.41, "lo": 5.21, "x": 0.69, "y": 0.79, "frp": 12.4, "heure": "2026-12-11T12:54Z", "pres": "Martigues"}],
 "feux_n": 1, "sources_fixes": 3,
 "voisins": [{"code": "BE", "nom": "Belgique", "fwi": ["…7 valeurs"], "niv": ["…"]}],
 "points": "zone_danger.json"}
```

- **`points`** : fichier à part, lu par la page seulement quand une ville est choisie : `{maj, pas: 0.4, jours: [dates], pts: [[lat, lon, code, [FWI des 7 jours]]]}` (un point par case de 0,4°, et un au centre des petits départements).

- **Cartes.**
  - `anim` contient 7 images : aujourd'hui, puis les 6 jours suivants.
  - La projection est équirectangulaire. La longitude est étirée par cos(46,5°) ; `bbox` vaut `[lon_min, lat_min, lon_max, lat_max]`.
  - Chaque département est coloré selon sa classe de danger.
- **Valeur d'un département.** C'est le 75ᵉ centile du FWI des points de grille (0,4°) qu'il contient. Les petits départements ont un point à leur centre.
- **`jours`.** Pour chaque jour :
  - `niv_max` et `dep_max` : le département le plus exposé ;
  - `n_eleve` et `n_modere` : le nombre de départements en danger élevé ou plus, et modéré ou plus ;
  - `pluie_mm` : la pluie moyenne sur la France ;
  - `vent_max` : le vent à midi le plus fort, en km/h.
- **`secheresse`.** Moyenne de l'indice de sécheresse profonde DC. Il ne dépasse 250 qu'en été sec.
- **`feux`.** Les détections satellites de ces dernières 24 h en France métropolitaine.
  - Au plus 80 points dans la liste ; `feux_n` les compte tous.
  - Les sources fixes sont écartées : usines et torchères, vues au moins 8 jours sur 30. Leur nombre est dans `sources_fixes`.
  - `pres` est la localité la plus proche.

## `monde` : feux actifs des dernières 24 h

```json
{"carte": "monde.webp", "carte_hd": "monde_hd.webp", "taille": [1800, 680], "taille_hd": [2800, 1058],
 "bbox": [-180, -58, 180, 78], "proj": "equi", "periode": "24 h",
 "n": 94000, "n_nord": 38000, "n_sud": 56000,
 "pays": [{"nom": "Brésil", "n": 12000}],
 "grands": [{"pres": "Chapada dos Guimarães", "region": "Mato Grosso", "pays": "Brésil", "la": -15.1, "lo": -55.2, "x": 0.35, "y": 0.68,
             "n": 640, "frp": 9200, "km2": 89.6, "hem": "sud"}]}
```

- Sur la carte, chaque point regroupe les détections de 0,5° (0,25° en HD). La taille vient du nombre de détections, la couleur de la puissance du feu.
- `grands` contient au plus 12 feux, triés par puissance (FRP, en MW). Un grand feu regroupe au moins 25 détections voisines. `km2` est une surface en feu approchée : 0,14 km² par détection VIIRS.

## `europe` : la même chose sur l'Europe et la Méditerranée

`{carte: "europe.webp", taille, bbox: [-11, 34, 35, 61], proj: "equi", lat_ref: 48, n, sources_fixes}`. Les sources fixes ne sont pas dessinées.

## `proches` : points chauds par case de 5° (« près de chez toi »)

`{dossier: "zones", pas: 5, cases: ["45_5", "-15_-60", …], heures: 24, fixes_zone: [-25, 27, 45, 72], depuis: "2026-12-12T23:59Z"}`

- Une case `zones/<lat>_<lon>.json` (coin sud-ouest, multiple de 5) par case qui a au moins un point chaud : `{maj, champs, p: [[lat, lon, frp_mw, minutes_avant_calcul, detections]], f: [[…]]}`.
- Les détections sont réunies au centième de degré (≈ 1 km). `f` : sources fixes connues (usines, torchères), repérées seulement dans `fixes_zone` (Europe et Méditerranée) : à signaler, pas à compter comme des feux.
- Une case absente de `cases` n'a aucun point chaud. `proches` vaut `null` si FIRMS n'a pas répondu.
- `depuis` : le passage satellite le plus ancien du fichier « 24 h » de FIRMS (il remonte parfois à plus de 24 h).

## `surfaces` : surfaces brûlées (GWIS / EFFIS, par semaine, depuis 2012)

```json
{"france": {"annee": 2026, "semaine": 50, "ha": 24611, "feux": 412, "moy_ha": 27782, "rang": [6, 15],
            "cumul": ["…cumul hebdomadaire de 2026 jusqu’à la semaine en cours (ha)"],
            "moy": ["53 valeurs"], "min": ["…"], "max": ["…"],
            "ans": {"2012": ["53 valeurs cumulées"]},
            "total_ans": {"2012": 8600}},
 "europe": {"annee": 2026, "ha": 390000, "moy_ha": 410000, "rang": [7, 15], "cumul": ["…"], "moy": ["…"], "ans": {"…": ["…"]}, "pays_ue": 27},
 "sud": [{"pays": "Australie", "ha": 2100000, "moy_ha": 3400000, "feux": 9000}],
 "francophonie": [{"pays": "Belgique", "iso": "BEL", "ha": 5433, "moy_ha": 412, "feux": 8}]}
```

- `rang[0]` : le rang de l'année en cours parmi les années disponibles, à la même semaine. 1 = la plus touchée.
- `moy`, `min` et `max` sont donnés par GWIS : la moyenne, le minimum et le maximum de la période de référence, en cumul.
- `europe` est la somme des 27 pays de l'Union. Les années passées sont mises en cache petit à petit, sur quelques passages : `ans` peut être incomplet au début.
- `sud` donne l'année en cours jusqu'à la semaine actuelle, pour l'Australie, le Brésil, l'Argentine, la Bolivie et l'Afrique du Sud.
- `francophonie` : la même chose pour la Belgique, le Luxembourg, la Suisse, le Canada, le Maroc, l'Algérie, la Tunisie, le Sénégal, la Côte d'Ivoire, le Cameroun, la RD Congo et Madagascar.

## `derniers_feux_fr`

Les derniers feux cartographiés en France par EFFIS, au plus 40, des plus récents aux plus anciens :

`[{date, commune, dep, ha, la, lo}]`

## Autres clés

- `sources` : texte d'attribution, à afficher.
- `rapport` : diagnostic, à ne pas afficher.
