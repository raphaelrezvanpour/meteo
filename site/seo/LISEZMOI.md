# Textes de référencement (site/seo/pages.json)

Titres, descriptions, h1 et intros de chaque page d'Embellie, lus par le serveur (balises `<title>`, `meta description`, `og:*`, contenu lisible sans JavaScript) et par le site quand on navigue.

- `pages.<id>` : une entrée par page fixe (`chemin`, `titre`, `description`, `h1`, `intro`, `image`). Les entrées `carte-vent`, `carte-temperatures` et `carte-nuages` sont facultatives : à servir seulement si une adresse par couche de la carte est créée.
- Modèles de lieux, variables entre accolades (`{nom}`, `{nom_court}`, `{dep}`, `{dep_nom}`, `{pays}`, `{altitude}`, `{jour}`, `{slug}`, voir `lieu.variables`) :
  - `lieu` : communes de France (+ `jour_*` pour `/meteo/<slug>/jour-<n>`, `jours10_*` pour la page « 10 prochains jours » si elle a une adresse) ;
  - `lieu_etranger` (aucun lieu aujourd'hui), `lieu_sommet`, `lieu_col`, `lieu_station` (ids `p…` de sommets.json, selon leur type) ;
  - `montagne_station` : les 43 fiches `/montagne/<id>` (`{massif}`, `{haut}`, `{bas}` lus dans d/montagne.json).
- Longueurs : prendre `titre` s'il fait au plus 60 caractères une fois rempli, sinon le premier de `titres_repli` qui tient (même règle pour `description` / `description_repli` avec 160 caractères, et `jour_titre` / `jour_titres_repli`). Altitude inconnue (821 communes) : `intro_sans_altitude`.
- Règle des textes : rien d'inventé. Fréquences citées = horaires réels des calculs (prévisions toutes les 3 h, crues 3 h, pollens et sable 6 h, séismes 1 h, marées chaque jour…). Si une fréquence ou une source change, corriger le texte ici.
- `site.maj` : date de la dernière modification réelle des textes (AAAA-MM-JJ). **À changer avec les textes** : le serveur s'en sert pour les `<lastmod>` des plans du site (avec `plan.json` → `maj`, daté par `outils/seo_lieux.py`, et la date du gabarit du serveur).
- `pages.noel` : `{annee}` et les clés `nouvel_an_*` sont remplies par le serveur (Noël jusqu'au 25/12, Nouvel An du 26/12 au 1/1). `montagne_station.titre_neige` / `description_neige` : servis quand SkiRadar donne une hauteur de neige datée.
- `departement` (pages `/departement/<nom>-<n°>`) et `departements` (page `/departements`) : écrites par le serveur seul, d'après `seo/dep/<dép>.json` et `seo/deps.json` (générés par `outils/seo_lieux.py`).
- `jour_*` : la page `/…/jour-<n>` montre le jour J+n+1 (`jour-0` = demain), `{jour}` suit.

## Articles (`articles.json`, `articles/<adresse>.json`)

- `articles.json` : la liste, dans l'ordre d'affichage (adresse, rubrique, titre, `onglet` = titre de l'onglet, 60 caractères au plus, `description` 160 au plus, `court` = phrase des cartes, photo et crédit, date, `mois` = mois où l'accueil le propose).
- `articles/<adresse>.json` : le texte (`corps`) et les articles liés (`lies`). Format en tête de `site/pages/articles.js`.
- Ajouter un article = une entrée dans la liste et son fichier : le site, le serveur et le plan du site le prennent seuls. Photo : une clé `art-…` dans `outils/photos.json`.

## Fiches des communes (`com/<dép>.json`, `com/grandes.json`)

Tirées de `communes.json` par `outils/fiches_communes.py` (à relancer quand il change ; `--verif` dit si elles sont à jour) : une page de commune lit celle de son département (~10 ko) au lieu de la liste entière (770 ko).
