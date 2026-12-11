# Contrat de `d/marees/jour.json` (outils/marees.py, branche `marees`, une fois par jour)

Heures : ISO 8601 en heure de Paris (`2026-12-12T06:12+01:00`). Hauteurs en mètres au-dessus de la plus basse mer astronomique (≈ zéro des cartes). Toute valeur peut être `null`.

```json
{
 "date": "2026-12-12",                 // jour local (Paris)
 "maj": "2026-12-12T04:45Z",           // heure du calcul (UTC)
 "titre": "Grande marée vendredi 25 décembre : coefficient 101",
 "texte": "À Saint-Malo, aujourd’hui la mer descend jusqu’à 1,7 m à 3 h 32 et remonte à 6,5 m à 9 h 57. …",
 "phrase": "Les coefficients baissent : 71 aujourd’hui, 48 jeudi.",
 "neuf": [{"t": "Coefficient 71", "x": "−4 par rapport à hier (75)"}],      // 0 à 3 lignes « Quoi de neuf »
 "coef": {
   "ref": "Brest", "unite_m": 3.05,
   "aujourdhui": [71, 69], "demain": [67, 65],
   "jours": [{"date": "2026-12-12", "c": [71, 69], "pm": ["2026-12-12T06:21+01:00", "…"], "max": 71}]   // 32 jours
 },
 "grandes": [{"debut": "2026-12-24", "fin": "2026-12-27", "pic": "2026-12-25", "c": 101, "tres_grande": false, "quand": "vendredi 25 décembre"}],  // coefficient ≥ 95 (très grande ≥ 110)
 "ports": [{
   "id": "brest", "nom": "Brest", "la": 48.383, "lo": -4.495, "dep": "Finistère", "zone": "Bretagne Sud", "src": "<code GESLA du marégraphe>",
   "pm": [{"h": "2026-12-12T06:12+01:00", "z": 6.07, "coef": 71}],       // pleines mers sur 8 jours
   "bm": [{"h": "2026-12-12T00:17+01:00", "z": 1.58}],                   // basses mers sur 8 jours
   "courbe": {"t0": "2026-12-12T00:00+01:00", "pas_min": 10, "z": [/* 145 valeurs, 0 h → 24 h */]},
   "marnage": 4.52,          // écart entre extrêmes du jour (m)
   "zmax": 7.42,             // plus haute mer astronomique (m) : pour l’échelle des courbes
   "surcote": {"cm": 22, "h": "…", "pression": 991, "coef": 98}   // effet estimé de la pression à une pleine mer des 60 h à venir (|effet| ≥ 15 cm), sinon null
 }],
 "precision": "Heures à quelques minutes près …",
 "sources": "…"
}
```

Méthode : constantes harmoniques TICON-3 (40 composantes par marégraphe, CC BY 4.0) ; arguments astronomiques et corrections nodales pyTMD (convention FES) ; extremums à la minute (interpolation parabolique) ; coefficient = 100 × (pleine mer de la marée semi-diurne à Brest) / 3,05 m. Contrôle dans le journal : marées de mars et septembre 2015 (SHOM : 119 et 117).
Ports retirés quand aucun marégraphe TICON n’est à moins de 15 km (voir le journal).
