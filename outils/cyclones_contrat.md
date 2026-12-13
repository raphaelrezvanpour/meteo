# Contrat de `public/d/cyclones/jour.json` (page « Suivi des cyclones tropicaux »)

Produit par `outils/cyclones.py` (workflow `Cyclones`, toutes les 3 h ; relancé par `assemble.py` si les données ont plus de 6 h), publié sur la branche `cyclones`, copié dans `public/d/cyclones/`.
Toute valeur peut être `null` si la source manque : la page doit alors masquer l'élément.

## Racine
| clé | type | sens |
|---|---|---|
| `date`, `maj` | `"2026-12-12"`, `"2026-12-12T06:10Z"` | date et heure (UTC) du calcul |
| `une` | objet | nouvelle du jour (voir plus bas) |
| `actifs` | liste | systèmes en cours, du plus fort au plus faible (liste vide s'il n'y en a pas) |
| `territoires` | liste | les 16 territoires français suivis, avec leur état |
| `bassins` | objet | 7 bassins : `atl_nord`, `pac_ne`, `pac_no`, `indien_nord`, `indien_so`, `australie`, `pac_sud` |
| `monde` | objet | carte du monde et bilan de l'année civile |
| `neuf` | liste (≤ 4) | « Quoi de neuf depuis hier » : `{t, x, c, id?}` (titre, détail, couleur, système concerné) |
| `categories` | liste | légende : `{cat, nom, couleur, kmh}` de −1 (dépression) à 5 |
| `dernier` | objet ou `null` | dernier système terminé : `{nom, nom_complet, bassin, fin (ISO ou null), cat, vent_kmh}` (état « aucun cyclone ») |
| `ibtracs_jusqua` | `"2026-12-07"` | dernière date de l'archive IBTrACS (au-delà : nos relevés) |
| `erreurs` | liste de textes | blocs en panne pendant ce calcul (diagnostic) |
| `sources` | texte | à afficher en bas de page |

## `une`
`{titre, texte, id, note, la, lo, x, y, bassin, xb, yb}`
- `titre` (une ligne), `texte` (1-2 phrases).
- `id` : système mis en avant (ou `null` si aucun cyclone : alors `bassin` dit de quelle saison on parle).
- `note` : texte court pour l'étiquette jaune sur la carte (« Vers La Réunion », « Le cyclone du jour »).
- `x`, `y` : position sur `monde.webp` en fractions (0-1) ; `xb`, `yb` : sur la carte du bassin `bassin`.

## `actifs[]`
| clé | exemple | sens |
|---|---|---|
| `id` | `"gdacs1001093"` ou `"al052026"` | identifiant stable d'un passage à l'autre |
| `nom`, `nom_complet` | `"Belna"`, `"Cyclone Belna"` | `nom_complet` dépend de la force et du bassin |
| `type` | `"cyclone"` / `"ouragan"` / `"typhon"` / `"tempête tropicale"` / `"dépression tropicale"` | |
| `bassin` | `"indien_so"` | clé de `bassins` |
| `cat`, `cat_txt`, `force`, `couleur` | `2`, `"cyclone de catégorie 2 sur 5"`, `"forte"`, `"#F6A54C"` | échelle de Saffir-Simpson (−1 dépression, 0 tempête) |
| `vent_kmh`, `vent_kt`, `pression` | `175`, `95`, `965` | vent moyen maximal (1 min) ; pression en hPa |
| `vent_max_prevu_kmh` | `220` | plus fort vent prévu |
| `la`, `lo`, `maj` | | position et heure de la dernière observation |
| `dep` | `{vers: "ouest-sud-ouest", kmh: 17}` | déplacement |
| `passe`, `prevu` | `[[la, lo, vent_kmh, cat, "ISO"], …]` | trajectoire passée et prévue |
| `cone` | `true/false` | un cône d'incertitude est dessiné sur les cartes |
| `menaces` | `[{territoire, dist_km, cote, t, quand, niveau, vent_kmh, maintenant}]` | territoires français à moins de 600 km de la trajectoire prévue ; `niveau` : `fort` (< 150 km), `possible` (< 300 km ou dans le cône), `surveiller` ; `quand` en heure locale (« lundi après-midi ») |
| `phrase` | texte | résumé en français simple |
| `alerte` | `"verte"/"orange"/"rouge"` | niveau GDACS (impact humain attendu) |
| `pays` | `"Philippines"` | pays proches selon GDACS (en français quand on connaît la traduction) |
| `source`, `lien` | `"GDACS"`/`"NHC"`, URL | |
| `x`, `y` / `xb`, `yb` | fractions | position sur `monde.webp` / sur la carte du bassin |
| `cone_geo` | `[[la, lo], …]` ou `null` | contour du cône d'incertitude (≤ 90 points), dessiné par la page sur la carte zoomée |
| `zoom` | `{carte: "z_<id>.webp", bbox, taille}` ou `null` | carte zoomée du système, fond seul (mer, terres, graticule), large autour de la trajectoire ; même projection que les cartes de bassin (bbox peut dépasser ±180°) |

## `territoires[]`
`{nom, la, lo, bassin, etat, txt, x, y}` ; `etat` : `calme`, `à surveiller`, `menacé` ; `txt` : phrase quand ce n'est pas calme ; `x`, `y` sur `monde.webp`.

## `bassins.<clé>`
| clé | sens |
|---|---|
| `nom`, `sous`, `periode`, `en_saison` | « Sud-Ouest de l’océan Indien », « La Réunion, Mayotte, Madagascar », « du 15 novembre au 30 avril », booléen |
| `mot`, `mots` | « cyclone » / « cyclones » (ou ouragan(s), typhon(s)) |
| `carte`, `bbox`, `lon360`, `taille` | image du bassin ; `bbox` = `[lon_min, lat_min, lon_max, lat_max]` (équirectangulaire, `lon_max` > 180 pour le Pacifique sud) ; `taille` = `[L, H]` en px |
| `territoires` | `[{nom, la, lo, x, y}]` positions sur la carte du bassin |
| `actifs` | identifiants des systèmes en cours dans ce bassin |
| `phrase` | bilan de saison en une phrase |
| `saison` | `"2026"` (hémisphère nord, année civile) ou `"2026-2027"` (hémisphère sud, du 1er juillet au 30 juin) |
| `compte` | `{tempetes, forts, majeurs, ace}` depuis le début de la saison : tempêtes nommées (≥ 63 km/h), cyclones/ouragans/typhons (≥ 119 km/h), majeurs (≥ 178 km/h), énergie cumulée |
| `normale_a_date`, `normale_saison` | mêmes clés, moyenne 1991-2020 à la même date / sur une saison entière |
| `rang_ace` | `[rang, n]` : rang de l'énergie cumulée à cette date parmi toutes les saisons depuis 1980 (1 = la plus active) |
| `courbe` | `{debut: "01-01"/"07-01", pas: 3, clim: [365], y: [jusqu'à aujourd'hui, pas 1], ans: {"1980": [122 valeurs], …}, record: [année, ace]}` : énergie cumulée jour par jour |
| `records` | `{ace: ["2004-2005", 240.1], tempetes: ["2005", 28]}` |
| `precedente` | bilan de la saison précédente `{tempetes, forts, majeurs, ace, saison}` |

## `monde`
`{carte: "monde.webp", carte_hd: "monde_hd.webp", bbox: [-180, -50, 180, 55], taille, taille_hd, annee, compte, normale_a_date, normale_saison, rang_ace, courbe, records, phrase}` — bilan de l'année civile, tous bassins.

## Cartes
- `monde.webp` (1860 px) et `monde_hd.webp` (2800 px) : équirectangulaire −180…180, −50…55, sans correction d'aspect.
- `<bassin>.webp` (1200 px) : équirectangulaire avec correction d'aspect au centre de la bbox.
- `z_<id>.webp` (1800 px) : une par système en cours, même projection, sans rien de dessiné : la page y découpe sa fenêtre et pose trajectoires, cône, territoires et noms. Sans elle, la page recadre la carte du bassin.
- Dessinés dans l'image : mer, terres, graticule, trajectoires passées (couleur de la catégorie), position actuelle (symbole tournant dans le sens de l'hémisphère), prévision (pointillés blancs), cône (voile blanc), territoires français (losanges jaunes). Les noms (systèmes, territoires) sont à poser par la page avec `x`/`y`.
