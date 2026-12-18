"""Étude jetable (18/12) : le serveur de données ouvertes de l'ECMWF répond-il ? et le miroir AWS ?"""
import requests, time
for nom, b in [('ECMWF', 'https://data.ecmwf.int/forecasts'), ('AWS', 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com')]:
    for run in ('20261218/12z', '20261218/00z'):
        d, z = run.split('/')
        u = f'{b}/{d}/{z}/ifs/0p25/oper/{d}{z[:2]}0000-216h-oper-fc.index'
        t = time.time()
        try: r = requests.get(u, timeout=40); print(nom, run, r.status_code, len(r.content), f'{time.time()-t:.1f} s', flush=True)
        except Exception as e: print(nom, run, 'ERREUR', repr(e)[:150], f'{time.time()-t:.1f} s', flush=True)
