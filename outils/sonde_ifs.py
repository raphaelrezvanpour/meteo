# Sonde des sources de l'IFS (données ouvertes du CEPMMT) depuis une machine GitHub (19/12 : collecte de 9 h 26 en mode dégradé,
# data.ecmwf.int coupait les connexions et le miroir AWS répondait 503 ou vide). Ne publie rien.
# Pour chaque source : l'index et un morceau de GRIB (requête Range) d'une échéance, puis une rafale de requêtes en parallèle, comme la collecte.
# Lancer : workflow « Essai brouillard et soleil (agent) », script=sonde_ifs.py ; args facultatif : nombre de fils de la rafale (6 par défaut).
import sys, time, json, datetime as dt, requests
from concurrent.futures import ThreadPoolExecutor
SOURCES = {
    'ecmwf': 'https://data.ecmwf.int/forecasts',
    'aws': 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com',
    'google': 'https://storage.googleapis.com/ecmwf-open-data',
    'azure': 'https://ai4edataeuwest.blob.core.windows.net/ecmwf',
}
FILS = int(sys.argv[1]) if len(sys.argv) > 1 else 6
now = dt.datetime.now(dt.timezone.utc)
runs = []
for i in range(4):
    d = now - dt.timedelta(hours=12 * i); runs.append(d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0))
u = lambda b, d, s, e: f'{b}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'

def essai(b, d, s):
    t = time.time()
    try:
        r = requests.get(u(b, d, s, 'index'), timeout=60)
        if r.status_code != 200: return f'index {r.status_code}', time.time() - t
        idx = [json.loads(l) for l in r.text.splitlines() if l.strip()]
        e = idx[0]; a0, a1 = e['_offset'], e['_offset'] + min(e['_length'], 4 << 20) - 1
        q = requests.get(u(b, d, s, 'grib2'), headers={'Range': f'bytes={a0}-{a1}'}, timeout=90)
        return (f'ok ({len(idx)} champs, {len(q.content) // 1024} Ko)' if q.status_code == 206 else f'grib {q.status_code}'), time.time() - t
    except Exception as x:
        return repr(x)[:110], time.time() - t

print('Sonde IFS', f'{now:%Y-%m-%d %H:%M}', 'UTC ; rafale à', FILS, 'fils', flush=True)
for nom, b in SOURCES.items():
    print(f'\n== {nom} ({b})', flush=True)
    d0 = None
    for d in runs:   # run le plus récent dont l'échéance 216 h est publiée sur cette source
        r, t = essai(b, d, 216); print(f'  run {d:%d/%m %H} h, échéance 216 h : {r} en {t:.1f} s', flush=True)
        if r.startswith('ok'): d0 = d; break
    if not d0: continue
    pas = list(range(3, 145, 3))[:36]
    t = time.time()
    with ThreadPoolExecutor(FILS) as ex: R = list(ex.map(lambda s: essai(b, d0, s), pas))
    ok = sum(r.startswith('ok') for r, _ in R); err = {}
    for r, _ in R:
        if not r.startswith('ok'): err[r[:60]] = err.get(r[:60], 0) + 1
    print(f'  rafale : {ok}/{len(R)} échéances lues en {time.time() - t:.0f} s ; échecs : {err or "aucun"}', flush=True)
