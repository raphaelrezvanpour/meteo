"""Essai (agent brouillard-soleil), 2e partie : champs du paquet 6 min (visibilité ?) et rayonnement IFS aux stations qui mesurent l'ensoleillement.
Sortie : journal (lignes « DONNEES2 »). Ne publie rien."""
import base64, datetime as dt, gzip, json, os, time, requests, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
K = os.environ.get('METEOFRANCE_CLE', ''); H = {'apikey': K, 'accept': '*/*'}; B = 'https://public-api.meteofrance.fr/public/DPPaquetObs'
now = dt.datetime.now(dt.timezone.utc); m = now.replace(second=0, microsecond=0); m -= dt.timedelta(minutes=m.minute % 6 + 12)
r = requests.get(f'{B}/v2/paquet/stations/infrahoraire-6m', params={'date': m.strftime('%Y-%m-%dT%H:%M:00Z'), 'format': 'json'}, headers=H, timeout=60)
print('6 min', r.status_code)
if r.status_code == 200:
    L = r.json(); cles = sorted({k for x in L for k in x}); print('cles 6 min :', cles, len(L), 'stations')
    for k in ('vv', 'n', 'ww', 'u', 'td'): print('  ', k, sum(x.get(k) is not None for x in L))
ST = {}
for d in [f'{i:02d}' for i in range(1, 96) if i != 20] + ['2A', '2B']:
    for e in range(3):
        try: q = requests.get(f'{B}/v2/paquet/horaire', params={'id-departement': d, 'format': 'json'}, headers=H, timeout=60)
        except requests.RequestException: time.sleep(5); continue
        if q.status_code == 429: time.sleep(15); continue
        if q.status_code == 200:
            for x in q.json():
                if x.get('insolh') is not None: ST[x['geo_id_insee']] = (x['lat'], x['lon'])
        break
    time.sleep(.65)
ids = sorted(ST); la = np.array([ST[i][0] for i in ids]); lo = np.array([ST[i][1] for i in ids]); print('stations ensoleillement', len(ids), flush=True)
U = 'https://data.ecmwf.int/forecasts'
def un(t):
    d, s = t; u = lambda e: f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'; o = {}
    for e in range(4):
        try:
            idx = [json.loads(l) for l in requests.get(u('index'), timeout=60).text.splitlines() if l.strip()]
            for x in idx:
                if x['levtype'] == 'sfc' and x['param'] in ('ssrd', 'ssr', 'tcc', 'lcc', 'mcc', 'hcc'):
                    q = requests.get(u('grib2'), headers={'Range': f"bytes={x['_offset']}-{x['_offset'] + x['_length'] - 1}"}, timeout=60); assert q.status_code == 206
                    g = ec.codes_new_from_message(q.content); v = ec.codes_get_values(g).reshape(721, 1440); ec.codes_release(g)
                    o[x['param']] = [round(float(y), 1) for y in map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')]
            return f'{d:%Y-%m-%dT%H}', s, o
        except Exception as x: print('  IFS', d, s, repr(x)[:80], flush=True); time.sleep(4)
    return f'{d:%Y-%m-%dT%H}', s, {}
runs = []; d = (now - dt.timedelta(days=4, hours=12)).replace(hour=0, minute=0, second=0, microsecond=0)
while d + dt.timedelta(hours=9) < now: runs.append(d); d += dt.timedelta(hours=12)
T = [(d, s) for d in runs for s in range(0, 25, 3)]
with ThreadPoolExecutor(8) as ex: R = list(ex.map(un, T))
print('IFS', len(R), 'pas,', sum(1 for _, _, o in R if o), 'lus', flush=True)
out = dict(ids=ids, la=la.tolist(), lo=lo.tolist(), ifs=[[a, b, o] for a, b, o in R])
b = base64.b64encode(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9)).decode()
for i in range(0, len(b), 60000): print(f'DONNEES2 {i // 60000:04d} {b[i:i + 60000]}')
