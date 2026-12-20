"""ICON-D2 (DWD, 2,2 km) heure par heure le mardi 22/12 en Chartreuse : relief du modèle, T 2 m, iso 0, précipitations, neige, grésil."""
import os, sys, bz2, tempfile, datetime as dt, zoneinfo, requests, concurrent.futures as cf
import numpy as np, eccodes as E
U = 'https://opendata.dwd.de/weather/nwp/icon-d2/grib'
P = [('Saint-Pierre-de-Chartreuse (village)', 45.3418, 5.816, 891), ('Les Essarts', 45.333, 5.836, 1000), ('Col de Porte', 45.2945, 5.7665, 1326)]
PA = zoneinfo.ZoneInfo('Europe/Paris'); now = dt.datetime.now(dt.timezone.utc)
def url(r, var, step, inv=False):
    k = 'time-invariant' if inv else 'single-level'; s = f'{r:%Y%m%d%H}'
    return f'{U}/{r:%H}/{var}/icon-d2_germany_regular-lat-lon_{k}_{s}_{step:03d}_{0 if inv else "2d"}_{var}.grib2.bz2'
run = None
for k in range(0, 8):
    r = (now - dt.timedelta(hours=3 * k)).replace(minute=0, second=0, microsecond=0); r = r.replace(hour=r.hour - r.hour % 3)
    if requests.head(url(r, 't_2m', 47)).status_code == 200 and requests.head(url(r, 'tot_prec', 47)).status_code == 200: run = r; break
print('RUN', run)
t0 = dt.datetime(2026, 12, 21, 23, tzinfo=dt.timezone.utc); steps = [int((t0 - run).total_seconds() // 3600) + i for i in range(0, 20)]
steps = [s for s in steps if 0 <= s <= 48]; prev = steps[0] - 1
TMP = tempfile.mkdtemp()
def lit(var, step, inv=False):
    rq = requests.get(url(run, var, step, inv), timeout=120)
    if rq.status_code != 200: return var, step, None
    f = f'{TMP}/{var}_{step}.grib2'; open(f, 'wb').write(bz2.decompress(rq.content)); out = []
    with open(f, 'rb') as fh:
        g = E.codes_grib_new_from_file(fh)
        for _, la, lo, _ in P: out.append(E.codes_grib_find_nearest(g, la, lo)[0]['value'])
        E.codes_release(g)
    os.remove(f); return var, step, out
J = [('hsurf', 0, True)] + [(v, s, False) for v in ('t_2m', 'hzerocl') for s in steps] + [(v, s, False) for v in ('tot_prec', 'snow_gsp', 'grau_gsp') for s in [prev] + steps]
R = {}
with cf.ThreadPoolExecutor(12) as ex:
    for var, s, o in ex.map(lambda a: lit(*a), J): R[(var, s)] = o
print('manquants', [k for k, v in R.items() if v is None])
for i, (nom, la, lo, z) in enumerate(P):
    zm = R[('hsurf', 0)][i] if R.get(('hsurf', 0)) else float('nan')
    print(f'\n=== {nom} : altitude réelle {z} m, relief ICON-D2 {zm:.0f} m')
    tot = [0, 0, 0]
    for s in steps:
        g = lambda v, ss: (R.get((v, ss)) or [np.nan] * 3)[i]
        T = g('t_2m', s) - 273.15; z0 = g('hzerocl', s); pr = g('tot_prec', s) - g('tot_prec', s - 1); sn = g('snow_gsp', s) - g('snow_gsp', s - 1); gr = g('grau_gsp', s) - g('grau_gsp', s - 1)
        Tz = T - .0065 * (z - zm); loc = (run + dt.timedelta(hours=s)).astimezone(PA)
        if loc.day == 22: tot = [tot[0] + pr, tot[1] + sn, tot[2] + gr]
        print(f'{loc:%a %Hh} T_modèle {T:5.1f}  T_{z}m {Tz:5.1f}  iso0 {z0:5.0f}  précip {pr:4.1f}  neige {sn:4.1f}  grésil {gr:4.1f}')
    print(f'TOTAL mardi : précip {tot[0]:.1f} mm dont neige {tot[1]:.1f} et grésil {tot[2]:.1f} mm d\'eau')
