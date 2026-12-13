"""Essai (jetable) : météo horaire passée (Open-Meteo, prévisions archivées des modèles Météo-France) aux stations de mesure de la neige, 8-13 déc. 2026."""
import json, time, requests
P = json.load(open('outils/neige_sol_points.json')); V = 'temperature_2m,precipitation,rain,snowfall'; o = []
for i in range(0, len(P), 40):
    q = P[i:i + 40]
    for e in range(4):
        r = requests.get('https://historical-forecast-api.open-meteo.com/v1/forecast', params=dict(latitude=','.join(str(p[1]) for p in q), longitude=','.join(str(p[2]) for p in q), elevation=','.join(str(p[3]) for p in q),
                         hourly=V, models='meteofrance_seamless', start_date='2026-12-08', end_date='2026-12-13', timezone='GMT'), timeout=120)
        if r.status_code == 200: break
        print(r.status_code, r.text[:200]); time.sleep(10)
    x = r.json(); x = x if isinstance(x, list) else [x]
    for p, y in zip(q, x): o.append(dict(n=p[0], z=p[3], t0=y['hourly']['time'][0], **{k: y['hourly'][k] for k in V.split(',')}))
json.dump(o, open('neige_sol/meteo_points.json', 'w'), ensure_ascii=False); print(len(o), 'points')
