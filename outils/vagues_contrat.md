# Contrat des fichiers de la page « Vagues et houle » (version 2 : toute la francophonie)

Publiés dans `public/d/vagues/` (branche `vagues`, recalculée toutes les 6 h par `.github/workflows/vagues.yml`, script `outils/vagues.py`) :
`jour.json` (léger : lu aussi par les nouvelles de l'accueil), `spots.json` (prévisions des spots), `fleches_<zone>.json` (sens de la houle),
cartes `.webp`. `outils/assemble.py` copie tous les `.json` et `.webp` de la branche.

Source unique : NOAA GFS-Wave (WAVEWATCH III, grille mondiale 0,25°, toutes les 3 h sur 5 jours), domaine public (usage commercial permis).
« D'habitude » : réanalyse ERA5 (Copernicus), seulement pour les 7 côtes de France métropolitaine (normales déjà dans le cache).
Toute valeur peut être `null` si la source manque ; hauteurs en mètres (hauteur significative), périodes en secondes, vents en km/h,
directions en degrés **d'où viennent** les vagues ou le vent, heures en ISO UTC (`AAAA-MM-JJTHH:MMZ`). Les textes « quand » sont à l'heure du lieu
(`tz`), sauf ceux des tempêtes (heure de Paris).

## jour.json

```jsonc
{
  "version": 2,
  "date": "2026-12-14", "jour": "lundi 14 décembre 2026",
  "maj": "2026-12-14T11:05Z",            // heure du calcul ; la page dit « mise à jour en retard » au-delà de 12 h
  "run": "2026-12-14T06Z", "maintenant": "2026-12-14T12:00Z",
  "erreurs": [],                          // blocs en panne : "houle" (partitions absentes), "cotes", "tempetes", "spots", "cartes" ; la page dit alors « données indisponibles »
  "une": {"titre": "…", "texte": "…", "carte": "atlmed", "la": 48.0, "lo": -5.25, "note": "…"},   // la, lo = où placer la nouvelle ; carte = zone
  "phrase": "D’ici demain : …", "neuf": [{"t": "…", "x": "…", "c": "#E0533A"}],
  "zones": {                              // cartes qu'on déplace et qu'on zoome
    "atlmed":    {"nom": "Atlantique et Méditerranée", "bbox": [-82, -8, 42, 70], "img": "atlmed.webp", "hd": "atlmed_hd.webp", "taille": [1600, 1174], "taille_hd": [3200, 2348],
                  "anim": [{"f": "atlmed_006.webp", "t": "…"}, …], "fleches": "fleches_atlmed.json"},   // anim : toutes les 3 h (atlmed) ou 6 h (indien, pacifique)
    "indien":    {… "bbox": [30, -35, 80, 15] …},
    "pacifique": {… "bbox": [158, -32, 214, 0] …}            // lon1 > 180 : Pacifique d'un seul tenant (une longitude < lon0 se lit + 360)
  },                                      // projection : x linéaire en longitude, y linéaire en latitude, sur bbox = [lon0, lat0, lon1, lat1]
  "groupes": [["europe", "Manche, mer du Nord et Atlantique"], ["med", "Méditerranée"], ["ameriques", "Québec, Antilles et Guyane"],
              ["afrique", "Maroc et Afrique de l’Ouest"], ["indien", "Océan Indien"], ["pacifique", "Pacifique"]],
  "legende": {"unite": "m", "titre": "Hauteur des vagues", "palette": [[0, "#EAF4F7"], …, [14, "#3D0626"]], "fleches": "…"},
  "cote_max": {"hs": 7.2, "region": "bretagne", "nom": "Bretagne", "t": "…", "quand": "samedi matin", "la": …, "lo": …, "habitude": 3.2, "rapport": 2.25},
  "tempetes": [   // 0 à 6 creux ≥ 7 m sur 5 jours dans les zones des cartes, du plus fort au moins fort ; loin de tout nom de mer : « en plein Atlantique », « dans l’océan Indien »…
    {"ou": "au large de l’Islande", "hs": 10.6, "p": 15, "dir": 233, "t": "…", "quand": "cette nuit", "la": 58.5, "lo": -18.75, "zone": "atlmed", "deja": false}
  ],
  "regions": [    // 23 côtes (cases de mer à moins de ~30 km de la côte) : belgique, manche, bretagne, gascogne, basque, lion, azur, corse, maghreb, maroc,
                  // senegal, guinee, gabon, quebec, guadeloupe, martinique, haiti, guyane, reunion, maurice, mayotte, caledonie, tahiti
    {"id": "bretagne", "nom": "Bretagne", "groupe": "europe", "tz": "Europe/Paris", "zone": "atlmed",
     "maintenant": 1.7, "max24": 4.2, "t_max24": "…", "quand24": "demain matin", "max5j": 7.2, "t_max": "…", "quand": "samedi matin",
     "la": …, "lo": …,                     // où se produit le max sur 5 jours
     "serie": [1.7, 1.9, …],               // max sur la côte toutes les 3 h depuis « maintenant »
     "habitude": 3.2, "p90": 5.1, "n_ans": 30, "rapport": 1.3}   // France métropolitaine seulement, sinon null
  ],
  "spots": [      // 117 spots, plages et ports de la francophonie
    {"id": "saint-leu", "nom": "Saint-Leu", "ou": "La Réunion", "type": "surf|plage|port", "groupe": "indien", "tz": "Indian/Reunion", "zone": "indien",
     "la": -21.17, "lo": 55.26, "region": "reunion", "case_km": 8,          // distance à la case de mer GFS-Wave lue
     "maintenant": {"t": "…", "h": 1.4, "p": 12, "dir": 208, "dir_txt": "SO",               // vagues : hauteur, période et direction du pic
                    "houle_h": 1.4, "houle_p": 12, "houle_dir": 205, "houle_dir_txt": "SO", // houle principale (1re partition)
                    "mer_vent_h": null, "vent": 2, "vent_dir": 232, "vent_dir_txt": "SO"},
     "note": "calme|belle houle|mer agitée|grosse mer|dangereux", "note_niv": 0,          // dangereux : ≥ 4,5 m ou vent moyen ≥ 60 km/h
     "meilleur": {"t": "…", "txt": "demain matin", "h": 1.2, "p": 13, "pourquoi": "…", "genre": "surf|calme"},   // 8 h-18 h heure du lieu, 3 jours
     "max24": 1.5, "max5j": 2.0, "t_max": "…", "quand_max": "jeudi soir", "habitude": null, "rapport": null}
  ],
  "spots_fichier": "spots.json",          // null si les spots sont en panne
  "source_spots": "gfs-wave",
  "sources": "…"
}
```

## spots.json

`{"t": ["2026-12-14T12:00Z", …], "s": {"<id>": {"h": […], "p": […], "d": […], "sh": […], "sp": […], "sd": […], "v": […], "vd": […]}}`
— toutes les 3 h depuis « maintenant » (même ordre que `t`) : hauteur, période et direction des vagues, houle principale (sh, sp, sd), vent (v, vd).

## fleches_<zone>.json

`{"pas": 1.5, "lon0": …, "lat0": …, "nx": …, "ny": …, "t": [mêmes heures que zones.<zone>.anim], "d": ["…"], "p": ["…"]}`
— une chaîne par image, `nx × ny` caractères, ligne par ligne du nord (lat0) au sud, d'ouest (lon0) en est, au pas de 1,5° :
`d` = direction d'où viennent les vagues par 10° (`0`-`9`, `a`-`z` ; `.` = terre ou moins de 30 cm), `p` = période (`A` = 0 s … `Z` = 25 s).
La page dessine les flèches (sens où va la houle, longueur selon la période), nettes à tous les zooms.
