# Contrat de `d/pollens/jour.json` et `d/pollens/grille.json` (page « Pollens »)

Produits par `outils/pollens.py` (workflow `pollens.yml`, toutes les 6 h, branche `pollens` sans historique),
copiés dans `public/d/pollens/` par `outils/assemble.py` (jour.json, grille.json et les cartes .webp). Toute valeur peut être `null` ; une clé absente = donnée indisponible.

Source : Open-Meteo Air Quality, modèle CAMS Europe de Copernicus (prévisions horaires, hier + 4 jours), sans clé.
Zone couverte : l'Europe (zone du modèle). Pas de prévision pour le Québec, l'Afrique (Maghreb compris, en gris sur les cartes), les Antilles, la Réunion…
En hiver, CAMS publie des zéros (vraie valeur du modèle) : la page dit « risque nul », avec le calendrier pour les plantes que le modèle ne prévoit pas.
**Jour pas encore prévu** : tôt le matin, le dernier des 4 jours n'est pas encore dans la prévision. Une journée n'a un niveau que si la source
donne au moins 18 heures sur 24 ; sinon son niveau vaut `null` (jamais un faux « nul »).

Appels Open-Meteo : villes (82) et grille fine (≈ 740 points, France, Belgique, Luxembourg, Suisse) à chaque calcul ;
grille de toute l'Europe (≈ 1 300 points) relue au plus une fois toutes les 20 h (cache `cache/europe.npz`), ≈ 100 lieux toutes les 11 s.
Rattrapage de l'année (une fois par an, villes seulement) : archive CAMS Europe du 1er janvier à la veille du début de l'historique.

## En-tête
| clé | exemple | sens |
|---|---|---|
| `date` | `"2026-12-14"` | jour du calcul (heure de Paris) |
| `maj` | `"2026-12-14T10:58Z"` | heure du calcul (UTC) |
| `dispo` | `true` | la prévision d'aujourd'hui existe (sinon : « prévision indisponible », pas « rien ») |
| `erreurs` | `["europe"]` | parties manquantes : `europe` (grille Europe), `aujourdhui` (pas de prévision du jour) |
| `jours` | `[{"jour":"2026-12-14","nom_jour":"aujourd’hui","prevu":true}, … 4 jours]` | `prevu: false` = jour pas encore prévu |
| `synthetique` | `false` | `true` seulement pour un essai hors ligne |

## `une`, `neuf`, `classement` : la nouvelle du jour (villes francophones d'Europe)
Comme avant (`une.titre`, `une.texte`, et `note`, `x`, `y`, `plante` s'il y a quelque chose à pointer).

## `niveaux`, `plantes`
`niveaux` : `[{"n":0,"nom":"nul","c":"#E9E4D8"}, … {"n":4,"nom":"très élevé","c":"#D9452F"}]`.
`plantes` (clés `aulne`, `bouleau`, `graminees`, `armoise`, `olivier`, `ambroisie`) : `nom`, `type`, `allerg`, `seuils` (grains/m³, moyenne de la journée),
`max`, `villes_moyen_plus`, `villes_eleve_plus`, `moyenne_villes` (villes francophones, aujourd'hui), `cartes` : `[{"jour","nom_jour","f"}]` (jours prévus seulement).

## `toutes`
`{"cartes": [{"jour","nom_jour","f": "toutes_20261214.webp"}, …]}` : niveau le plus fort toutes plantes, jours prévus seulement.

## `cadre` : géométrie des cartes (Europe, Mercator)
`{"proj":"mercator","lon0":-11,"lon1":32,"lat_haut":62,"lat_bas":35,"taille":[1400,1373]}` ; `x`/`y` des villes = fractions de l'image.
Cartes complètes : mer, terres, frontières (Natural Earth) ; Afrique et terres sans donnée en gris.

## `zone`
`{"texte": "…régions couvertes et non couvertes…", "bbox": [-11, 35, 32, 62]}`.

## `villes` : 82 villes (49 du site, 12 de la francophonie d'Europe, 21 grandes villes d'Europe)
```json
{"id":"grenoble","nom":"Grenoble","pays":"France","fr":true,"rang":2,"la":45.19,"lo":5.72,"x":0.38,"y":0.62,
 "niv":0,"dominante":null,"pic":null,
 "plantes":{"bouleau":{"v":0,"niv":0,"hier":0,"j":[0,0,0,null],"vj":[0,0,0,null]}, …},
 "saison":{"ambroisie":{"j1":53,"j2":40,"j3":22,"debut":"2026-07-31","fin":"2026-09-22","pic":"2026-08-13","pic_niv":3}, …}}
```
- `fr` : ville francophone (France, Belgique, Suisse romande, Luxembourg, Monaco) ; `rang` : 1 grande ville (étiquette prioritaire) … 3 petite.
- `j` / `vj` : niveaux / valeurs d'aujourd'hui puis des 3 jours suivants (`null` : pas encore prévu).
- `saison` : l'année en cours, plantes qui ont dépassé « nul » : jours ≥ faible / ≥ moyen / ≥ élevé, premier et dernier jour, jour et niveau du pic.

## `saison` : l'année pour les villes francophones
`{"an":2026,"depuis":"2026-01-01","jours":346,"rattrapage":true,"plantes":{"graminees":{"villes_eleve":55,"debut":"2026-03-17","fin":"2026-09-24","record":[56,"Limoges"]}, …}}`
(`record` : le plus de jours à « élevé » ou plus, et la ville).

## `annee`, `calendrier`, `sources`
`annee` : `{"jours_eleve": 196, "depuis": "2026-01-01"}` (jours avec au moins une ville francophone à « élevé »).
`calendrier` : comme avant (15 plantes, repères usuels en Europe de l'Ouest ; `mesure` = clé de `plantes` si le modèle la prévoit, sinon null).

## `grille.json` : niveaux autour de la ville choisie (lu seulement par la page, quand une ville est choisie)
```json
{"maj":"…","jours":["2026-12-14", … 4],"pas":[0.45,0.75],"pts":[[45.2,5.85], …],
 "plantes":{"bouleau":[[0,0,1.2, …], [ … ], [ … ], null], …}}
```
Pour chaque plante, un tableau par jour (null : jour pas encore prévu), une valeur (grains/m³, moyenne de la journée) par point de `pts`.
La page fait la moyenne des 4 points les plus proches (pondérée par la distance) ; aucun point à moins de 60 km : hors zone.
