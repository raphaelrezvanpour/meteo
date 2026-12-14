# Sable du Sahara : contrat de `d/sable/jour.json`

Produit par `outils/sable.py` (workflow « Sable », toutes les 6 h) sur la branche `sable`, copié par `outils/assemble.py` dans `public/d/sable/`.
Depuis le 14/12/2026 : toute la francophonie (domaine de -80 à 45° de longitude, de -2 à 62° de latitude : Antilles, Guyane, Haïti, golfe de Guinée,
Afrique centrale, Sahel, Maghreb, Europe, Égypte, Liban), 31 villes repères hors de France, 7 régions, fichiers à part pour la page (voir en bas).
Toutes les valeurs peuvent être `null`. Heures en UTC (`AAAA-MM-JJTHH:MMZ`) ; les textes (`…_txt`, `titre`, etc.) sont déjà en heure de Paris et en français simple.
Unité des poussières : µg/m³ de poussières désertiques dans l'air au niveau du sol (prévision CAMS). « aod » = épaisseur optique des aérosols à 550 nm (sans unité : 0,25 voilé, 0,5 laiteux/jaune, 1 jaune-orangé).

```jsonc
{
  "date": "2026-12-12",                 // jour (Paris) du calcul
  "maj": "2026-12-12T06:41Z",           // heure du calcul
  "maintenant": "2026-12-12T06:00Z",    // heure de la carte « maintenant »
  "prevision_fin": "2026-12-16T23:00Z", // dernière heure prévue
  "etat": "episode",                    // episode | arrive | reparti | calme
  "une": {"titre": "Le sable du Sahara est au-dessus de la France", "texte": "…2-3 phrases…", "note": "Le sable du jour", "x": 0.41, "y": 0.33},
  "phrase": "Sable du Sahara sur la France jusqu’à dimanche soir",   // une ligne
  "neuf": [{"t": "L’épisode a commencé", "x": "…détail…", "c": "#E08A2E"}],  // 1 à 3 lignes « Quoi de neuf depuis hier »
  "france": {
    "maintenant": {"moy": 34, "max": 120, "ville_max": "Perpignan", "villes_50": 7, "niveau": "épisode marqué", "aod_moy": 0.42, "ciel": "ciel voilé"},
    "pic": {"t": "2026-12-13T15:00Z", "txt": "demain après-midi", "v": 180, "ville": "Toulouse", "villes_50": 12},
    "courbe": {"t0": "2026-12-11T00:00Z", "pas_h": 1, "maintenant": 30,   // indice de « maintenant » dans les tableaux
               "moy": [..], "max": [..], "villes_50": [..]},             // France, heure par heure d'hier à la fin de la prévision
    "jours_annee": {"an": 2026, "n": 14, "jours": ["2026-03-14", …], "n_an_prec_meme_date": 9, "jours_connus": 346}
  },
  "carte": {"fichier": "maintenant.webp", "hd": "maintenant_hd.webp", "bbox": [-25, 12, 45, 62],   // [lon_min, lat_min, lon_max, lat_max]
            "taille": [1000, 894], "taille_hd": [2000, 1789], "proj": "equirectangulaire", "unite": "µg/m³",
            "legende": [{"v": 25, "c": "#F4D277"}, {"v": 50, "c": "#EFB54B"}, {"v": 100, "c": "#E08A2E"}, {"v": 200, "c": "#C25A22"}, {"v": 400, "c": "#8E3418"}, {"v": 800, "c": "#5A1E12"}]},
  "anim": [{"fichier": "p_2026121206.webp", "t": "2026-12-12T06:00Z", "txt": "sam. 7 h"}, …],   // toutes les 3 h jusqu'à la fin de la prévision, 720 px
  "villes": [{"id": "perpignan", "nom": "Perpignan", "x": 0.37, "y": 0.39,           // x, y : fractions 0–1 de l'image
              "maintenant": 120, "aod": 0.61, "niveau": "épisode marqué", "ciel": "ciel laiteux, un peu jaune",
              "pic": {"t": "…Z", "txt": "demain après-midi", "v": 180, "niveau": "épisode marqué"},
              "ciel_jaune": {"t": "…Z", "txt": "ce soir", "aod": 0.8},   // ou null : épaisseur optique ≥ 0,5 à venir
              "boue": {"t": "…Z", "txt": "dans la nuit de samedi à dimanche"},   // ou null : pluie ≥ 0,5 mm/h dans un air chargé
              "quart": "sur le pourtour méditerranéen",
              "s3h": [..]}],                                   // poussières toutes les 3 h de maintenant à la fin de la prévision
  "classement": [{"id": "toulouse", "nom": "Toulouse", "pic": 180, "quand": "demain après-midi", "niveau": "épisode marqué"}],   // 10 villes, du pic le plus fort au plus faible
  "episodes": [{"debut": "…Z", "fin": "…Z", "debut_txt": "ce matin", "fin_txt": "dimanche soir", "pic": 180, "pic_txt": "demain après-midi",
                "zone": "dans le Sud-Ouest", "zones": ["dans le Sud-Ouest", …], "villes": ["Toulouse", …], "n_villes": 12,
                "etat": "en cours", "niveau": "épisode marqué"}],   // etat : en cours | à venir | terminé (fini depuis moins de 6 h)
  "ailleurs": [{"nom": "Îles Canaries", "ou": "aux Canaries", "maintenant": 240, "niveau": "épisode fort", "pic": 300, "pic_txt": "ce soir", "aod": 0.9, "x": 0.11, "y": 0.66}],
  "historique": {"jours": ["2025-12-13", …], "moy": [..], "max": [..], "villes_40": [..], "sable": [false, …]},   // 365 derniers jours connus (s'allonge chaque jour)
  "seuils": {"peu": 20, "net": 50, "fort": 100, "tres_fort": 200, "jour_de_sable": "au moins 5 des 49 villes au-dessus de 40 µg/m³ sur une heure"},
  "sources": "…attribution CAMS / Open-Meteo / Natural Earth…",
  // ---- page refondue (14/12/2026) ----
  "zone": {"bbox": [-80, -2, 45, 62], "fond": "fond.webp", "taille_fond": [3000, 1774],        // fond sombre (terre, mer, frontières), sans poussières
           "calques": [{"fichier": "c_2026121412.webp", "t": "…Z"}, …],  // poussières seules, transparentes, 750 px, toutes les 3 h de l'heure ronde avant maintenant à la fin de la grille
           "k_maintenant": 0,                                               // indice du calque de maintenant
           "legende": [{"v": 25, "c": "#F6D06A"}, …],                      // couleurs des calques (fond sombre)
           "grille": {"fichier": "grille.png", "lat0": -2, "lon0": -80, "pas": 1.5, "n_lat": 43, "n_lon": 84, "t0": "…Z", "pas_h": 3, "n_t": 37, "code": "…"},
           "pluie": {"fichier": "pluie.json", "zones": [[lat0, lat1, lon0, lon1], …], "pas": 3},   // ou null (source en panne)
           "pas3": {"t0": "…Z", "pas_h": 3, "n": 37}},                      // axe des séries s3h des villes repères (même départ que les calques)
  "regions": [{"id": "sahel", "nom": "Sahel", "ou": "au Sahel", "seuil": 1000, "seuil_jour": 1000, "etat": "en cours",   // en cours | à venir | calme
               "episodes": [{"debut", "fin", "debut_txt", "fin_txt", "pic", "pic_txt", "pic_ville", "niveau", "etat"}],
               "maintenant": {"v": 223, "ville": "N’Djamena", "niveau": "…"}, "pic": {"v", "t", "txt", "ville", "niveau"},
               "an": {"an": 2026, "jours": 41, "connus": 347, "dernier": "2026-12-13", "prec": 38, "record": {"v": 812, "date": "…", "ville": "…"}}}],   // prec : null si l'an passé est mal connu
  "reperes": [{"id": "dakar", "nom": "Dakar", "pays": "Sénégal", "region": "sahel", "la": 14.72, "lo": -17.47, "x": .., "y": ..,
               "maintenant": 84, "aod": 0.4, "niveau": "…", "ciel": "…", "pic": {"t", "txt", "v", "niveau"}, "boue": {"t", "txt"} ou null,
               "boue_inconnue": true (pluie indisponible), "s3h": [..]}],   // textes à l'heure du lieu
  "erreurs": ["pluie", …]   // sources en panne pendant ce calcul : la page dit « indisponible », jamais « rien à signaler »
}
```

Niveaux (µg/m³ sur une heure, au sol) : < 20 « pas de sable », 20–50 « un peu de sable », 50–100 « sable bien présent », 100–200 « épisode marqué », ≥ 200 « épisode fort ».
Épisode sur la France : au moins 5 villes au-dessus de 50 µg/m³ (trous de moins de 6 h recollés).
Fichiers à côté de `jour.json` : `maintenant.webp`, `maintenant_hd.webp`, `p_AAAAMMJJHH.webp` (ancienne animation, cartes toutes faites ; à retirer quand la page
principale aura la nouvelle page), `fond.webp`, `c_AAAAMMJJHH.webp` (calques), `grille.png`, `pluie.json` et `bilan.json` :
`{"an": 2026, "jours": ["AAAA-MM-JJ" × 365], "regions": {"france": {"max": [..], "ville": [..], "sable": [..]}, …}}` (lus par la seule page Sable).
`villes[]` a aussi `la` et `lo` depuis le 14/12/2026.
Jour de sable : France, au moins 5 des 49 villes au-dessus de 40 µg/m³ sur une heure ; ailleurs, au moins une ville repère de la région au-dessus de `seuil_jour`
(Belgique-Luxembourg-Suisse 40, Antilles 70, golfe de Guinée 200, Maghreb 300, Égypte-Liban 300, Sahel 1 000 : environ un jour sur dix en 2026).
Cache (branche `sable`, dossier `cache/`) : `historique.json` (France), `reperes.json` (maximum de chaque jour UTC par ville repère),
`grille.npz` (grille CAMS gardée tant que 12 points témoins n'ont pas changé : limite d'usage d'Open-Meteo), `pays.json`, `resumes.json`.
Attribution obligatoire (licence CC BY 4.0 d'Open-Meteo, Copernicus) : afficher `sources` en bas de page.
