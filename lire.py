import datetime as dt, json, math, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, eccodes as ec
DW = 'https://opendata.dwd.de/weather/nwp/v1/m'; S = requests.Session()
LA, LO = 45.3417, 5.8167
def brut(u):
    for k in range(3):
        try:
            r = S.get(u, timeout=90)
            if r.status_code == 404: return None
            r.raise_for_status(); g = ec.codes_new_from_message(r.content)
            try: ec.codes_set(g, 'missingValue', 9.999e20); v = ec.codes_get_values(g).astype('f4'); v[v > 9e20] = np.nan; return v
            finally: ec.codes_release(g)
        except Exception as e: err = e; time.sleep(4)
    print('echec', u, repr(err)[:150]); return None
url = lambda m, p, run, h: f'{DW}/{m}/p/{p}/r/{run:%Y-%m-%dT%H}%3A00/s/PT{h:03d}H00M.grib2'
D = lambda j, h: dt.datetime(2026, 12, j, h)
out = {}
for mod, runs, champs in (('icon-d2', [D(30, 18), D(31, 0), D(31, 3), D(31, 6), D(31, 9)], ['GRAU_GSP', 'RAIN_GSP', 'SNOW_GSP', 'TOT_PREC', 'T_2M', 'SNOWLMT']),
                          ('icon-d2-ruc', [D(31, h) for h in range(5, 12)], ['GRAU_GSP', 'HAIL_GSP', 'RAIN_GSP', 'SNOW_GSP', 'TOT_PREC', 'T_2M', 'SNOWLMT'])):
    la = lo = hs = None
    for r in runs[::-1]:
        la, lo, hs = (brut(url(mod, p, r, 0)) for p in ('CLAT', 'CLON', 'HSURF'))
        if la is not None and lo is not None: break
    if la is None: out[mod] = 'grille introuvable'; continue
    if np.nanmax(np.abs(la)) < 3.2: la, lo = np.degrees(la), np.degrees(lo)
    d = np.hypot((la - LA) * 111.2, (lo - LO) * 111.2 * math.cos(math.radians(LA)))
    o = np.argsort(d)[:30]; o = o[d[o] <= 6]
    out[mod] = dict(dist=[round(float(x), 1) for x in d[o]], alt=[None if hs is None else round(float(x)) for x in (hs[o] if hs is not None else o * 0)], runs={})
    for run in runs:
        T = [t for t in [D(31, h) for h in list(range(7, 13)) + list(range(15, 23))] if t >= run and (mod == 'icon-d2' or (t - run).seconds <= 14 * 3600)]
        J = [(p, t) for p in champs for t in T]
        with ThreadPoolExecutor(8) as ex: V = list(ex.map(lambda a: brut(url(mod, a[0], run, int((a[1] - run).total_seconds() // 3600))), J))
        R = {}
        for (p, t), v in zip(J, V):
            if v is not None: R.setdefault(p, {})[f'{t:%H}'] = [round(float(x), 3) for x in v[o]]
        out[mod]['runs'][f'{run:%d-%H}'] = R; print(mod, run, {p: len(x) for p, x in R.items()}, flush=True)
json.dump(out, open('res.json', 'w'))
