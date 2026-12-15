import requests, json, time, datetime as dt, numpy as np, eccodes as ec, re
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
def get(u, h=None):
    for e in range(6):
        try:
            q = S.get(u, headers=h or {}, timeout=60)
            if q.status_code in (200, 206): return q
            print('  ', q.status_code, u[-45:], flush=True)
        except Exception as x: print('  err', repr(x)[:80])
        time.sleep(2 * (e + 1))
    raise RuntimeError(u)
rng = lambda a, b: {'Range': f'bytes={a}-{b}'}
E = 'https://data.ecmwf.int/forecasts'
for i in range(4):
    d = now - dt.timedelta(hours=12*i+8); z = 0 if d.hour < 12 else 12
    base = f'{E}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/enfo/{d:%Y%m%d}{z:02d}0000'
    if S.head(f'{base}-240h-enfo-ep.index', timeout=30).status_code == 200: break
run = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('ENS run', run, flush=True)
t1 = time.time(); L = [json.loads(l) for l in get(f'{base}-240h-enfo-ep.index').text.splitlines()]
W = [x for x in L if x['param'] == 'tpg1' and int(x['step'].split('-')[0]) % 24 == (24 - z) % 24]
def un(x): return x['step'], lit(get(f'{base}-240h-enfo-ep.grib2', rng(x['_offset'], x['_offset'] + x['_length'] - 1)).content)
with ThreadPoolExecutor(6) as e: PR = dict(e.map(un, W))
print('tpg1', len(W), 'fenêtres en', round(time.time()-t1,1), 's', flush=True)
G = 'https://noaa-gefs-pds.s3.amazonaws.com'
for i in range(6):
    d2 = now - dt.timedelta(hours=6*i+6); z2 = d2.hour//6*6; ug = lambda k, s: f'{G}/gefs.{d2:%Y%m%d}/{z2:02d}/atmos/pgrb2ap5/{k}.t{z2:02d}z.pgrb2a.0p50.f{s:03d}'
    if S.head(ug('gep30', 240)+'.idx', timeout=30).status_code == 200: break
r2 = dt.datetime(d2.year, d2.month, d2.day, z2, tzinfo=UTC); print('GEFS run', r2)
print('gespr surface :', [l.split(':',3)[3] for l in get(ug('gespr', 24)+'.idx').text.splitlines() if 'mb' not in l])
for s in (3, 6, 9, 12, 234, 240): print('gep01 f', s, [l.split(':',3)[3] for l in get(ug('gep01', s)+'.idx').text.splitlines() if 'APCP' in l])
# pluie des 31 membres : tous les pas de 6 h jusqu'à 240 h (cumul 0-6 ? vérifié ci-dessus)
pas = list(range(6, 241, 6)); mem = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
def ap(a):
    k, s = a; L = get(ug(k, s) + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in L]
    i = next(i for i, l in enumerate(L) if ':APCP:surface:' in l); m = re.search(r'(\d+)-(\d+) hour acc', L[i])
    q = get(ug(k, s), rng(off[i], off[i+1]-1)); return (k, s), (lit(q.content), m.groups() if m else None, len(q.content))
t1 = time.time()
with ThreadPoolExecutor(24) as e: A = dict(e.map(ap, [(k, s) for k in mem for s in pas]))
print('APCP', len(A), 'messages', round(sum(v[2] for v in A.values())/1e6), 'Mo en', round(time.time()-t1,1), 's ; cumuls', A[('gep01', 6)][1], A[('gep01', 12)][1], flush=True)
t1 = time.time()
def sp(s):
    L = get(ug('gespr', s) + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in L]; i = next(i for i, l in enumerate(L) if ':TMP:2 m above ground:' in l)
    return s, lit(get(ug('gespr', s), rng(off[i], off[i+1]-1)).content)
with ThreadPoolExecutor(16) as e: TS = dict(e.map(sp, [s for s in pas if s <= 204]))
print('gespr TMP2m en', round(time.time()-t1,1), 's', flush=True)
for nom, k in zip(P, range(len(la))):
    print('\n==', nom)
    for x in W:
        a, b = map(int, x['step'].split('-')); jour = (run + dt.timedelta(hours=a+1)).strftime('%a %d')
        # GEFS : pluie du même jour (heures UTC du run ENS)
        t_a, t_b = run + dt.timedelta(hours=a), run + dt.timedelta(hours=b)
        ss = [s for s in pas if t_a < r2 + dt.timedelta(hours=s) <= t_b]
        if len(ss) == 4:
            tot = np.array([sum(A[(m, s)][0][k] for s in ss) for m in mem]); pg = round(100 * float(np.mean(tot >= 1)))
        else: pg = None
        sd = [round(float(TS[s][k]), 1) for s in ss if s in TS]
        print(f'  {x["step"]:>8} {jour}  pluie>1mm européen {round(float(PR[x["step"]][k])):3d} %  américain {pg} %   écart temp. américain {sd}')
print('total', round(time.time()-T0), 's')
