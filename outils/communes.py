"""Liste des communes (geo.api.gouv.fr, Licence Ouverte) -> communes.json compact : [nom, insee, département, lat, lon, population]."""
import json, requests
r = requests.get('https://geo.api.gouv.fr/communes', params={'fields': 'nom,code,codeDepartement,centre,population', 'format': 'json', 'geometry': 'centre'}, timeout=120); r.raise_for_status()
L = [[c['nom'], c['code'], c.get('codeDepartement', ''), round(c['centre']['coordinates'][1], 4), round(c['centre']['coordinates'][0], 4), c.get('population') or 0] for c in r.json() if c.get('centre')]
L.sort(key=lambda c: -c[5]); json.dump(L, open('sortie/communes.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(L), 'communes ; plus grandes :', [c[0] for c in L[:5]], '; départements :', len({c[2] for c in L}))
