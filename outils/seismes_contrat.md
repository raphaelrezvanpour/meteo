# Séismes et volcans — contrat de `d/seismes/jour.json`

Produit toutes les heures par `outils/seismes.py` (workflow « Séismes », branche `seismes`), copié dans `public/d/seismes/` par `outils/assemble.py` (tous les `.json` et `.webp`).
Toutes les valeurs peuvent être `null` (source en panne) : masquer proprement la section, et dire « données indisponibles », jamais « aucun séisme ». Heures en UTC (`t`), textes prêts à afficher (heure de Paris).
`jour.json` est aussi lu par l'accueil (`une`, `neuf`) : il reste léger. La page seule lit en plus `detail.json` et `notables.json` (plus bas).
Fond de carte de la page : `site/img/seismes-fond.json`, fait une fois par `outils/seismes_fond.py` (Natural Earth 1:50 m, plaques PB2002), dessiné par la page.

## Cartes (webp, projection équirectangulaire)
| fichier | taille | contenu |
|---|---|---|
| `monde.webp` / `monde_hd.webp` | 1860×765 / 2800×1151 | séismes M ≥ 4,5 des 7 derniers jours, limites des plaques (traits ambre) |
| `france.webp` / `france_hd.webp` | 1200×~1150 / 2200×~2110 | France et voisins, 30 derniers jours, M ≥ 2 (≥ 1,5 dans les 24 h), France plus claire, frontières, points des grandes villes |
| `antilles.webp` | 900×~1350 | Guadeloupe, Martinique et alentours, 30 jours, M ≥ 1,5 |
| `reunion.webp` | 800×~860 | La Réunion, 30 jours, M ≥ 1 |

`bbox` = `[lon_min, lat_min, lon_max, lat_max]` ; chaque séisme porte `x`, `y` (fractions 0–1 de **sa** carte) pour placer bulles et étiquettes sans recalcul.
Couleur des cercles = âge (`pedago.couleurs`) : 0 = dernières 24 h `#FF5A36`, 1 = 1 à 3 jours `#F6A23C`, 2 = 3 à 7 jours `#F2D9A6`, 3 = plus de 7 jours `#9AA7C0`. Taille = magnitude.

## Racine
```json
{"date":"2026-12-12", "maj":"2026-12-12T07:40Z",
 "une":{"titre":"Fort séisme de magnitude 6,8 au large du Japon",
        "texte":"Il s’est produit cette nuit à 3 h 22 (heure de Paris), à 24 km de profondeur. Séisme majeur, dégâts importants près de l’épicentre. Séisme fort en mer : le centre d’alerte aux tsunamis publie des informations (tsunami.gov) ; suivez les consignes des autorités locales.",
        "carte":"monde|france|antilles|reunion", "x":0.897, "y":0.295, "note":"Le séisme du jour", "id":"us7000…"},
 "monde":{…}, "france":{…}, "volcans":{…}, "histoire":[…], "pedago":{…}, "sources":"…", "avertissements":null,
 "etat_sources":{"usgs":"ok","renass":"ok","emsc":"ok","gvp":"ok"},   // "panne" : la source n'a pas répondu
 "zones":[{"k":"europe","nom":"France, Belgique, Suisse…","boite":[-6,41,10.6,52],"m":1.5}, …],   // pays francophones suivis en détail (magnitude minimale)
 "detail":"detail.json", "notables":"notables.json"}
```
USGS en panne : `monde.jour`, `monde.semaine`, `monde.seismes`, `monde.phrase` valent `null`. RéNaSS et EMSC en panne : `france.jour`, `france.semaine`, `france.ressentis`, `france.phrase` valent `null`.
`tsunami` (USGS) veut seulement dire « séisme fort en mer, le centre d’alerte publie des informations » : ce n’est pas une alerte.
Choix du titre du jour : séisme M ≥ 6,5 dans le monde (24 h) › séisme probablement ressenti en France › ressenti aux Antilles/à La Réunion › volcan avec activité nouvelle (rapport de moins de 4 jours, ou volcan français) › le plus fort séisme du jour dans le monde.

## Objet « séisme »
```json
{"id":"us7000…", "t":"2026-12-12T02:22:10Z", "quand":"cette nuit à 3 h 22", "m":6.8, "mt":"Mww",
 "la":38.4, "lo":142.9, "prof":24, "prof_mot":"superficiel",
 "lieu":"au large du Japon", "court":"Japon", "mer":true,
 "mot":"majeur : dégâts importants près de l’épicentre", "age":0, "x":0.897, "y":0.295, "src":"USGS",
 "temoins":340, "tsunami":true, "url":"https://earthquake.usgs.gov/…",   // facultatifs (monde)
 "en_france":true, "ressenti":true}                                        // France / outre-mer
```
`prof_mot` : très superficiel (< 20 km), superficiel (< 70), intermédiaire (< 300), profond. `ressenti` (France, outre-mer) = estimation « probablement ressenti » (M ≥ 3, ou ≥ 2,7 très superficiel ; outre-mer M ≥ 3,5 ou ≥ 3 à moins de 20 km) — pas de témoignages dans les flux.
`lieu` France : « à Barcelonnette (Alpes-de-Haute-Provence) », « près de … », « à 20 km de … », « en mer, … » ; outre-mer : « sous le Piton de la Fournaise », « au large de la Martinique »…

## `monde`
`carte`, `carte_hd`, `taille`, `taille_hd`, `bbox`,
`jour` {`n` M ≥ 4,5 en 24 h, `hier`, `hab` moyenne par jour 2001-2025, `mot` « moins que d’habitude »…},
`semaine` {`n`, `hab`, `mot`}, `plus_fort_jour`, `plus_fort_semaine` (objets séisme), `phrase`,
`seismes` (7 jours, plus récents d’abord, ≤ 400), `jours30` [{`d`, `n`, `max`}] (jours de Paris, le dernier est en cours),
`annee` {`m6`, `m6_hab`, `m7`, `m7_hab`, `jour_annee`} (séismes M ≥ 6 / ≥ 7 depuis le 1er janvier et moyenne annuelle 2001-2025),
`neuf` [{`t`, `x`, `m`}] (« Quoi de neuf depuis hier », 2 à 4 lignes, déjà rédigées).

## `france`
`carte`, `carte_hd`, `taille`, `taille_hd`, `bbox`, `etiq` [{`nom`, `x`, `y`}] (20 grandes villes, points blancs sur la carte),
`jour` {`n`}, `semaine` {`n` M ≥ 2 en France, `hab` moyenne des 3 dernières années}, `plus_fort_jour`, `plus_fort_semaine`, `ressentis`,
`phrase`, `seismes` (7 jours, France et voisins immédiats ; `en_france` distingue : à terre à moins de 6 km du centre d’une commune française, ou en mer à moins de ~25 km des côtes ; à l’étranger, `lieu` nomme le pays voisin : « en Italie, à 30 km de Saint-Véran (Hautes-Alpes) »), `jours30`, `annee` {`m3`, `m3_hab`},
`outremer` {`antilles`, `reunion`} : {`nom`, `carte`, `taille`, `bbox`, `seismes`, `ressentis`}.

## `volcans`
`txt` (phrase), `liste` [{`nom`, `pays` (français), `la`, `lo`, `x`, `y` (sur `monde.webp`), `depuis` (début de l’éruption), `nouveau` (activité nouvelle cette semaine),
`semaine` (cité dans le rapport hebdomadaire), `rapport` (fin de la semaine du rapport, AAAA-MM-JJ), `fr` (volcan français), `agitation` (cité cette semaine mais pas en éruption au catalogue), `etat` « en éruption » | « en agitation »}], `n_eruption` (le nombre annoncé dans `txt`), `n_agitation` — volcans français d’abord, puis nouveaux ;
`france` [{`nom`, `ou`, `etat`: « en éruption » | « en agitation » | « calme »}] (Piton de la Fournaise, Soufrière, Pelée, Fani Maoré).

## `detail.json` (page seule)
`{"maj", "etat_sources", "ev": [...], "annee": {...}}`
`ev` : séismes des 30 derniers jours, plus récents d’abord : monde M ≥ 4,5 (USGS) et zones francophones (`zones`, RéNaSS en France et chez ses voisins, EMSC ailleurs), sans doublon.
Chaque ligne : `[id, minutes depuis 1970 (UTC), lat, lon, profondeur km, magnitude, source "U"|"R"|"E", lieu, nom court, en mer 0|1, témoignages USGS, tsunami 0|1]`.
`annee` : séismes M ≥ 6 cumulés jour après jour (USGS) : `an`, `clim` (moyenne 2001-2025, 365 valeurs), `y` (année en cours jusqu’à aujourd’hui), `pas` (3), `ans` {année: cumul un jour sur 3},
`n`, `n7`, `hab_date` (d’habitude à cette date), `rang` [rang, nombre d’années] (1 = la plus active), `top` (les 6 plus forts de l’année, objets séisme). `null` si l’USGS est en panne.

## `notables.json` (page seule, avec une ville choisie)
`{"maj", "depuis": 1990, "ev": [["AAAA-MM-JJ", lat, lon, magnitude, nom court, source], …]}` : séismes M ≥ 4 depuis 1990 dans les zones francophones (USGS ; RéNaSS en France et chez ses voisins),
complétés par ceux des 30 derniers jours ; le plus récent par case de 0,5° (fichier léger). Sert au « dernier séisme notable de la région » (M ≥ 4 à moins de 300 km).
Refait tous les 30 jours (`cache/notables.json`), comme `cache/m6.json` (séismes M ≥ 6 de 2001 à l’an dernier).

## Contenus fixes
`histoire` [{`date`, `lieu`, `m`, `txt`}] : grands séismes français (Lambesc 1909, Ligure 1887, Arette 1967, Le Teil 2019, Bigorre 1660, Guadeloupe 1843, Martinique 2007, Les Saintes 2004, Mayotte 2018).
`pedago` : `magnitude`, `profondeur`, `ressenti` (textes), `echelle` [{`m`, `mot`}], `couleurs` [{`age`, `mot`, `c`}].

## Cache (branche `seismes`, dossier `cache/`)
`habitude.json` (recalculé tous les 30 jours), `annee.json` (une fois par jour), `historique.json` (nombre et maximum par jour, monde et France, ~800 jours, s’accumule),
`plaques.json` (PB2002), `frontieres.json` (Natural Earth 1:50 m autour de la France et des Antilles).
