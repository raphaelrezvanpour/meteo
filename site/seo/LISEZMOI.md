# Textes de référencement (site/seo/pages.json)

Titres, descriptions, h1 et intros de chaque page d'Embellie, lus par le serveur (balises `<title>`, `meta description`, `og:*`, contenu lisible sans JavaScript) et par le site quand on navigue.

- `pages.<id>` : une entrée par page fixe (`chemin`, `titre`, `description`, `h1`, `intro`, `image`). Les entrées `carte-vent`, `carte-temperatures` et `carte-nuages` sont facultatives : à servir seulement si une adresse par couche de la carte est créée.
- Modèles de lieux, variables entre accolades (`{nom}`, `{nom_court}`, `{dep}`, `{dep_nom}`, `{pays}`, `{altitude}`, `{jour}`, `{slug}`, voir `lieu.variables`) :
  - `lieu` : communes de France (+ `jour_*` pour `/meteo/<slug>/jour-<n>`, `jours10_*` pour la page « 10 prochains jours » si elle a une adresse) ;
  - `lieu_etranger` (aucun lieu aujourd'hui), `lieu_sommet`, `lieu_col`, `lieu_station` (ids `p…` de sommets.json, selon leur type) ;
  - `montagne_station` : les 43 fiches `/montagne/<id>` (`{massif}`, `{haut}`, `{bas}` lus dans d/montagne.json).
- Longueurs : prendre `titre` s'il fait au plus 60 caractères une fois rempli, sinon le premier de `titres_repli` qui tient (même règle pour `description` / `description_repli` avec 160 caractères, et `jour_titre` / `jour_titres_repli`). Altitude inconnue (821 communes) : `intro_sans_altitude`.
- Règle des textes : rien d'inventé. Fréquences citées = horaires réels des calculs (prévisions toutes les 3 h, crues 3 h, pollens et sable 6 h, séismes 1 h, marées chaque jour…). Si une fréquence ou une source change, corriger le texte ici.
