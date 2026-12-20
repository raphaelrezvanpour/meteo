"""ICON-D2 (DWD, 2,2 km, nouvelle arborescence opendata v1) heure par heure le mardi 22/12 en Chartreuse."""
import os, tempfile, datetime as dt, zoneinfo, requests, re, concurrent.futures as cf
import numpy as np, eccodes as E
B = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-d2/p/'
P = [('Saint-Pierre-de-Chartreuse (village)', 45.3418, 5.816, 891), ('Les Essarts', 45.333, 5.836, 1000), ('Col de Porte', 45.2945, 5.7665, 1326)]
PA = zoneinfo.ZoneInfo('Europe/Paris')
ls = lambda p: re.findall(r'href="([^"]+)"', requests.get(B + p, timeout=60).text)
runs = [x for x in ls('T_2M/r/') if x[0].isdigit()]
run_s = None
for r in reversed(runs):
    if 'PT047H00M.grib2' in ls(f'TOT_PREC/r/{r}s/'): run_s = r; break
run = dt.datetime.fromisoformat(run_s.rstrip('/').replace('%3A', ':')).replace(tzinfo=dt.timezone.utc); print('RUN', run)
TMP = tempfile.mkdtemp(); GR = {}
def get(var, step, r=None):
    u = f'{B}{var}/r/{r or run_s}s/PT{step:03d}H00M.grib2'; q = requests.get(u, timeout=180)
    if q.status_code != 200: return None
    f = f'{TMP}/{var}_{step}.grib2'; open(f, 'wb').write(q.content)
    with open(f, 'rb') as fh:
        g = E.codes_grib_new_from_file(fh); typ = E.codes_get(g, 'gridType')
        if typ == 'regular_ll': o = [E.codes_grib_find_nearest(g, la, lo)[0]['value'] for _, la, lo, _ in P]; E.codes_release(g); os.remove(f); return o
        v = E.codes_get_values(g); E.codes_release(g); os.remove(f); return ('U', typ, v)
t0 = dt.datetime(2026, 12, 21, 23, tzinfo=dt.timezone.utc); steps = [s for s in (int((t0 - run).total_seconds() // 3600) + i for i in range(20)) if 0 <= s <= 48]
J = [('HSURF', 0)] + [(v, s) for v in ('T_2M', 'HZEROCL', 'SNOWLMT') for s in steps] + [(v, s) for v in ('TOT_PREC', 'SNOW_GSP', 'GRAU_GSP') for s in [steps[0] - 1] + steps]
R = {}
with cf.ThreadPoolExecutor(12) as ex:
    for k, o in zip(J, ex.map(lambda a: get(*a), J)): R[k] = o
U = [k for k, v in R.items() if isinstance(v, tuple)]
if U:
    print('grille', R[U[0]][1])
    cl = get('CLAT', 0) or get('CLAT', 0, runs[0]); co = get('CLON', 0) or get('CLON', 0, runs[0])
    la_, lo_ = np.asarray(cl[2]), np.asarray(co[2])
    if np.abs(la_).max() < 3.2: la_, lo_ = np.degrees(la_), np.degrees(lo_)
    idx = [int(np.argmin((la_ - a) ** 2 + ((lo_ - b) * np.cos(np.radians(a))) ** 2)) for _, a, b, _ in P]
    for k in U: R[k] = [float(R[k][2][i]) for i in idx]
print('manquants', [k for k, v in R.items() if v is None])
for i, (nom, la, lo, z) in enumerate(P):
    g = lambda v, s: (R.get((v, s)) or [np.nan] * 3)[i]
    zm = g('HSURF', 0); print(f'\n=== {nom} : altitude réelle {z} m, relief ICON-D2 {zm:.0f} m'); tot = [0, 0, 0]
    for s in steps:
        T = g('T_2M', s) - 273.15; pr = g('TOT_PREC', s) - g('TOT_PREC', s - 1); sn = g('SNOW_GSP', s) - g('SNOW_GSP', s - 1); gr = g('GRAU_GSP', s) - g('GRAU_GSP', s - 1)
        loc = (run + dt.timedelta(hours=s)).astimezone(PA)
        if loc.day == 22: tot = [tot[0] + pr, tot[1] + sn, tot[2] + gr]
        print(f'{loc:%a %Hh} T_modèle {T:5.1f} T_{z}m {T - .0065 * (z - zm):5.1f} iso0 {g("HZEROCL", s):5.0f} limneige {g("SNOWLMT", s):5.0f} précip {pr:4.1f} neige {sn:4.1f} grésil {gr:4.1f}')
    print(f'TOTAL mardi : précip {tot[0]:.1f} mm dont neige {tot[1]:.1f} et grésil {tot[2]:.1f} mm d\'eau')
