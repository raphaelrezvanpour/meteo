# Contrat des marées (outils/marees.py, branche `marees`, une fois par jour)

Deux sortes de fichiers, copiés dans `public/d/marees/` par `outils/assemble.py` :
- `jour.json` : léger (la carte, l'accueil) ;
- `ports/<id>.json` : le détail d'un port sur 8 jours, lu par la page seulement quand on ouvre ce port.

Heures : ISO 8601 **à l'heure locale du port** (`2026-12-14T09:20-05:00` à Québec, `2026-12-14T07:43+01:00` à Brest) ; les dates des coefficients sont celles de Paris.
Hauteurs en mètres, selon `ref` : `zh` = au-dessus du zéro des cartes du SHOM (ports français : niveau moyen tiré des Références Altimétriques Maritimes, `outils/marees_ram.json`, Licence Ouverte 2.0) ; `pbma` = au-dessus de la plus basse mer astronomique calculée sur 19 ans (autres ports). Toute valeur peut être `null`.

## jour.json

```json
{
 "date": "2026-12-14", "maj": "2026-12-14T10:59Z", "version": 3,
 "titre": "Coefficient 59 aujourd’hui, en baisse",            // une de l'accueil
 "texte": "…", "phrase": "Les coefficients baissent : 59 aujourd’hui, 45 jeudi.", "neuf": [{"t": "…", "x": "…"}],
 "coef": {"ref": "Brest", "unite_m": 3.05, "aujourdhui": [59, 57], "demain": [54, 51],
          "jours": [{"date": "2026-12-14", "c": [59, 57], "pm": ["2026-12-14T07:43+01:00", "…"], "max": 59}]},   // 32 jours, heure de Paris
 "grandes": [{"debut": "2026-12-24", "fin": "2026-12-27", "pic": "2026-12-25", "c": 100, "tres_grande": false, "quand": "vendredi 25 décembre"}],
 "zones": [{"id": "atlantique", "nom": "Manche, Atlantique et mer du Nord", "court": "Manche-Atlantique", "coef": true,
            "ports": ["zeebrugge", "…"], "bbox": [-6.28, 41.9, 4.7, 52.85], "lon360": false}],   // bbox : cadre des ports (lon360 : longitudes 0-360, Pacifique)
 "ports": [{
   "id": "brest", "nom": "Brest", "pays": "Finistère", "zone": "atlantique", "la": 48.383, "lo": -4.495, "tz": "Europe/Paris",
   "coef": true,                      // le coefficient vaut ici (Manche, Atlantique, mer du Nord) : pm[].coef existe
   "pm": [{"h": "2026-12-14T07:43+01:00", "z": 5.73, "coef": 59}],   // aujourd'hui et demain (jour local du port)
   "bm": [{"h": "2026-12-14T01:50+01:00", "z": 1.97}],
   "courbe": {"t0": "2026-12-14T00:00+01:00", "pas_min": 20, "z": [/* 73 valeurs, 0 h → 24 h locales */]},
   "marnage": 3.76,                   // écart entre la plus haute et la plus basse mer du jour (local)
   "marnage_moy": 4.24, "marnage_vives": 6.17,   // moyenne et 95e centile des écarts basse/pleine mer sur l'année 2026
   "faible": false,                   // marée très faible (marnage_vives < 0,6 m : Méditerranée, Antilles…)
   "zmax": 7.93,                      // plus haute mer astronomique (PHMA du SHOM pour ref zh, sinon calculée)
   "ref": "zh",                       // référence des hauteurs : zh (zéro des cartes du SHOM) ou pbma (plus basse mer calculée)
   "surcote": {"cm": 22, "h": "…", "pression": 991, "coef": 98}   // effet estimé de la pression à une pleine mer des 60 h à venir (|effet| ≥ 15 cm), sinon null
 }],
 "retires": [],                       // ports de la liste sans marégraphe TICON à moins de 15 km
 "precision": "…", "sources": "…"
}
```

## ports/&lt;id&gt;.json

```json
{"id": "quebec", "nom": "Québec (Lauzon)", "tz": "America/Toronto", "date": "2026-12-14", "maj": "…",
 "pm": [{"h": "…", "z": 3.96}], "bm": [{"h": "…", "z": 0.6}],              // 8 jours (coef pour les ports où il vaut)
 "marnage": {"2026-12-14": 3.87},                                           // par jour local
 "courbe": {"t0": "2026-12-14T00:00-05:00", "pas_min": 10, "z": [/* 8 × 144 + 1 valeurs */]}}
```

## Méthode
Constantes harmoniques TICON-3 (40 composantes par marégraphe, CC BY 4.0, 3 471 marégraphes du monde) ; arguments astronomiques et corrections nodales pyTMD (convention FES) ;
extremums à la minute (interpolation parabolique) ; coefficient = 100 × (pleine mer de la marée semi-diurne à Brest) / 3,05 m, rattaché à chaque pleine mer d'un port
d'après le retard habituel de sa marée sur celle de Brest (phase de M2). Contrôle dans le journal : marées de mars et septembre 2015 (SHOM : 119 et 117).
Ports retirés quand aucun marégraphe TICON n'est à moins de 15 km (voir le journal). Essai : `MAREES_BRUT=1` écrit `brut/candidats.json` (marégraphes autour de chaque zone).
Côtes de la carte : `site/img/marees/cotes-*.json` (Natural Earth, domaine public), refaites par `outils/marees_cotes.py` si la liste des ports change.
Vérification le 14/12/2026 contre les annuaires du SHOM (4 pleines et basses mers) : écart moyen +0,02 m à Brest, +0,05 m à Dunkerque, +0,07 m à Saint-Malo (au plus 0,25 m), +0,15 m au Havre (heures décalées d'environ 30 min : tenue du plein).
Pas de prédictions du SHOM (licence payante pour un usage commercial) ni du Service hydrographique du Canada (usage commercial interdit).
