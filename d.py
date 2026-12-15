import requests, json, time, datetime as dt, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
UTC = dt.timezone.utc; now = dt.datetime.now(UTC); T0 = time.time()
P = dict(Grenoble=(45.188, 5.724), StPierre=(45.34, 5.81), Lyon=(45.76, 4.84), Paris=(48.857, 2.352), Marseille=(43.30, 5.37), Brest=(48.39, -4.49))
la = np.array([v[0] for v in P.values()]); lo = np.array([v[1] for v in P.values()])
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=40, pool_maxsize=40))
def lit(b):
    g = ec.codes_new_from_message(b); ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj')
    a0, o0, di, dj = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees')
    v = ec.codes_get_values(g).reshape(nj, ni); ec.codes_release(g)
    j = np.round((a0 - la) / dj).astype(int); i = np.round(((lo - o0) % 360) / di).astype(int) % ni
    return v[j, i]
def plage(u, x):
    for e in range(4):
        try:
            q = S.get(u, headers={'Range': f"bytes={x['_offset']}-{x['_offset']+x['_length']-1}"}, timeout=60)
            if q.status_code == 206: return q.content
        except Exception: pass
        time.sleep(2)
    raise RuntimeError(u)
B = 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com'
for i in range(4):
    d = now - dt.timedelta(hours=12*i+8); z = 0 if d.hour < 12 else 12
    base = f'{B}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/enfo/{d:%Y%m%d}{z:02d}0000'
    if S.head(f'{base}-240h-enfo-ep.index', timeout=30).status_code == 200: break
run = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('ENS run', run, flush=True)
# 1) probabilités de pluie > 1 mm sur 24 h
def idxl(u):
    for e in range(5):
        q = S.get(u, timeout=30)
        if q.status_code == 200: return [json.loads(l) for l in q.text.splitlines()]
        print('  ', q.status_code, u[-40:], flush=True); time.sleep(3 * (e + 1))
    raise RuntimeError(u)
EP = base.replace(B, 'https://data.ecmwf.int/forecasts')
L = idxl(f'{EP}-240h-enfo-ep.index')
W = sorted({x['step'] for x in L if x['param'] == 'tpg1'}, key=lambda s: int(s.split('-')[0])); print('fenêtres tpg1', W)
print('autres ep', sorted({x['param'] for x in L}))
t1 = time.time(); PR = {}
for x in [x for x in L if x['param'] == 'tpg1']: PR[x['step']] = lit(plage(f'{EP}-240h-enfo-ep.grib2', x))
print('tpg1 lu en', round(time.time()-t1,1), 's', flush=True)
# 2) 2t des 51 membres à 06 et 12 UTC
pas = [s for s in range(6, 241, 6) if (z + s) % 24 in (6, 12)] ; print('pas 2t', pas)
idx = {s: idxl(f'{base}-{s}h-enfo-ef.index') for s in pas}
job = [(s, x) for s in pas for x in idx[s] if x.get('param') == '2t']
t1 = time.time()
def un(a): s, x = a; return s, lit(plage(f'{base}-{s}h-enfo-ef.grib2', x)) - 273.15
with ThreadPoolExecutor(32) as e: R = list(e.map(un, job))
T = {s: np.array([v for ss, v in R if ss == s]) for s in pas}
print('2t', len(job), 'messages en', round(time.time()-t1,1), 's', flush=True)
# 3) GEFS : écart type de la température (gespr) et pluie
G = 'https://noaa-gefs-pds.s3.amazonaws.com'
for i in range(6):
    d2 = now - dt.timedelta(hours=6*i+6); z2 = d2.hour//6*6; ug = lambda k, s: f'{G}/gefs.{d2:%Y%m%d}/{z2:02d}/atmos/pgrb2ap5/{k}.t{z2:02d}z.pgrb2a.0p50.f{s:03d}'
    if S.head(ug('gespr', 204)+'.idx', timeout=30).status_code == 200: break
print('GEFS run', d2.date(), z2); ix = S.get(ug('gespr', 24)+'.idx').text
print('gespr surface :', [l for l in ix.splitlines() if 'mb' not in l])
print('gep01 surface :', [l.split(':',3)[3] for l in S.get(ug('gep01', 24)+'.idx').text.splitlines() if 'mb' not in l])
for nom, k in zip(P, range(len(la))):
    print('\n==', nom)
    for w in W:
        a, b = map(int, w.split('-')); jour = (run + dt.timedelta(hours=a+1)).strftime('%a %d')
        ts = [s for s in pas if a < s <= b]; sd = [round(float(np.std(T[s][:, k])), 1) for s in ts]
        print(f'  {w:>8} {jour}  pluie>1mm {round(float(PR[w][k])):3d} %  écart 2t {sd}')
print('total', round(time.time()-T0), 's')
