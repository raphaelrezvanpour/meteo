# Contrat de `jour.json` — page « Suivi des vagues »

Publié dans `public/d/vagues/` (branche `vagues`, recalculée toutes les 6 h par `.github/workflows/vagues.yml`, script `outils/vagues.py`).
Toute valeur peut être `null` si la source manque ; les hauteurs sont en mètres (hauteur significative), les périodes en secondes,
les vents en km/h, les directions en degrés **d'où vient** la houle ou le vent (convention météo), les heures en ISO UTC (`AAAA-MM-JJTHH:MMZ`).
Positions sur les cartes : `x`, `y` en fractions (0–1) de l'image, projection équirectangulaire de `bbox` = `[lon0, lat0, lon1, lat1]`.

```jsonc
{
  "date": "2026-12-12",                  // jour (heure de Paris) du calcul
  "jour": "samedi 12 décembre 2026",
  "maj": "2026-12-12T07:20Z",            // heure du calcul
  "run": "2026-12-12T00Z",               // run GFS-Wave utilisé
  "maintenant": "2026-12-12T06:00Z",     // échéance affichée sur les cartes « maintenant »

  "une": {                               // le fait du jour (change chaque jour, choisi par règles)
    "titre": "Grosse mer en Bretagne : jusqu’à 6,5 m dimanche matin",
    "texte": "Deux phrases simples…",
    "carte": "france",                   // "france" ou "atlantique" : carte sur laquelle placer la note
    "la": 48.1, "lo": -5.0, "x": 0.27, "y": 0.36,
    "note": "Jusqu’à 6,5 m dimanche matin"   // texte court de la note jaune sur la carte
  },
  "phrase": "D’ici demain : houle modérée côté Atlantique et Manche (jusqu’à 2 m), mer peu agitée en Méditerranée (jusqu’à 1,4 m).",
  "neuf": [ {"t": "Bretagne : la houle grossit", "x": "Jusqu’à 6,5 m attendus dimanche matin, contre 4 m annoncés hier", "c": "#E0533A"} ],   // 0 à 3 lignes

  "cartes": {
    "france":     {"img": "france.webp", "hd": "france_hd.webp", "bbox": [-11, 40.6, 11.6, 52.4], "taille": [1000, 759], "taille_hd": [2000, 1518],
                   "anim": [{"f": "france_006.webp", "t": "2026-12-12T06:00Z"}, …]},   // toutes les 3 h jusqu'à +120 h (760 px de large)
    "atlantique": {"img": "atlantique.webp", "hd": "atlantique_hd.webp", "bbox": [-75, 22, 25, 70], "taille": [1100, 760], "taille_hd": [2200, 1520],
                   "anim": [ … toutes les 6 h … ]}
  },
  "legende": {"unite": "m", "titre": "Hauteur des vagues", "palette": [[0, "#EAF4F7"], …, [14, "#3D0626"]], "fleches": "…"},
  // les cartes « france » portent des traits blancs : sens où va la houle, longueur selon la période

  "cote_max": {"hs": 6.5, "region": "bretagne", "nom": "Bretagne", "t": "…", "quand": "dimanche matin", "la": 48.1, "lo": -5.0, "x": …, "y": …,
               "habitude": 3.2, "rapport": 2.03},   // plus forte vague prévue près de nos côtes sur 5 jours ; habitude = médiane du max quotidien 1991-2020 (±15 j)

  "tempetes": [   // 0 à 4 creux ≥ 7 m sur 5 jours, un par lieu, du plus fort au moins fort
    {"ou": "au large de l’Irlande", "hs": 11.2, "t": "…", "quand": "jeudi soir", "la": 53.0, "lo": -15.0, "dist_france_km": 900, "mer": "atl|med",
     "x": …, "y": …,             // sur la carte atlantique
     "xf": …, "yf": …}           // seulement si le point est aussi sur la carte france
  ],

  "regions": [    // 7 côtes : manche, bretagne, gascogne, basque, lion, azur, corse (cases de mer à moins de ~30 km de la côte)
    {"id": "bretagne", "nom": "Bretagne", "maintenant": 2.1, "max24": 3.4, "max5j": 6.5, "t_max": "…", "quand": "dimanche matin",
     "la": …, "lo": …, "x": …, "y": …,          // où se produit le max (carte france)
     "serie": [2.1, 2.3, …],                    // max sur la côte toutes les 3 h depuis « maintenant »
     "habitude": 3.2, "p90": 5.1, "n_ans": 30, "rapport": 1.06}   // rapport = max24 / habitude
  ],

  "spots": [      // ~45 spots, du Nord à la Corse
    {"id": "hossegor", "nom": "Hossegor", "ou": "Landes", "type": "surf|plage|port", "la": 43.67, "lo": -1.48, "x": …, "y": …, "region": "basque",
     "maintenant": {"t": "…", "h": 1.7, "p": 11, "dir": 285, "dir_txt": "O", "houle_h": 1.4, "houle_p": 12, "houle_dir": 290,
                    "vent": 22, "vent_dir": 260, "vent_dir_txt": "O", "raf": 35},
     "note": "calme|belle houle|mer agitée|grosse mer|dangereux", "note_niv": 0,   // 0 calme, 1 belle houle ou mer agitée (houle courte, période < 7 s), 2 grosse mer, 3 dangereux
     "meilleur": {"t": "…", "txt": "demain matin", "h": 1.6, "p": 12, "pourquoi": "1,6 m, vagues bien rangées, vent de terre", "genre": "surf|calme"},
                 // surf : meilleur créneau pour surfer (8 h-18 h, 3 jours) ; sinon : mer la plus calme. t/txt null si aucun bon créneau.
     "max24": 3.1, "habitude": 3.5, "rapport": 0.88,      // habitude = celle de la région (point au large), à prendre comme ordre de grandeur
     "prev": [{"t": "…", "h": 1.7, "p": 11, "dir": 285, "vent": 22, "raf": 35}, …]}   // toutes les 3 h sur 72 h
  ],
  "source_spots": "open-meteo|gfs",   // gfs = repli si Open-Meteo ne répond pas (moins précis près des côtes)
  "sources": "…"
}
```
