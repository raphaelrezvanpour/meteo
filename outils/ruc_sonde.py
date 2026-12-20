"""Sonde : structure des fichiers ICON-D2-RUC et ICON-D2 sur opendata.dwd.de (lecture seule)."""
import re, requests, sys, eccodes, tempfile, bz2
B = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-d2-ruc/p/'
def ls(u):
    r = requests.get(u, timeout=60); print('GET', u, r.status_code); return re.findall(r'href="([^"?]+)"', r.text)
p = ls(B); print('params', [x for x in p if not x.startswith('.')][:80])
for par in ('T_2M', 'TOT_PREC'):
    r = [x for x in ls(B + par + '/r/') if x[0].isdigit()]; print(par, 'runs', r[:3], '...', r[-3:], len(r))
    f = [x for x in ls(B + par + '/r/' + r[-1]) if not x.startswith('.')]; print(' fichiers', f[:6], len(f))
    sub = [x for x in f if x.endswith('/')]
    if sub:
        g = [x for x in ls(B + par + '/r/' + r[-1] + sub[0]) if not x.startswith('.')]; print(' sous', sub[:4], g[:6], len(g)); u = B + par + '/r/' + r[-1] + sub[0] + g[0]
    else: u = B + par + '/r/' + r[-1] + f[0]
    d = requests.get(u, timeout=120).content; print(' taille', len(d), u)
    if u.endswith('.bz2'): d = bz2.decompress(d)
    t = tempfile.NamedTemporaryFile(delete=False); t.write(d); t.close()
    with open(t.name, 'rb') as fh:
        h = eccodes.codes_grib_new_from_file(fh)
        for k in ('gridType', 'Ni', 'Nj', 'numberOfDataPoints', 'latitudeOfFirstGridPointInDegrees', 'longitudeOfFirstGridPointInDegrees', 'iDirectionIncrementInDegrees', 'shortName', 'stepRange', 'dataDate', 'dataTime'):
            try: print('  ', k, eccodes.codes_get(h, k))
            except Exception as e: print('  ', k, 'x')
r = ls('https://opendata.dwd.de/weather/nwp/icon-d2/grib/'); print('d2', r[:10])
g = ls('https://opendata.dwd.de/weather/nwp/icon-d2/grib/09/t_2m/'); print('d2 t2m', [x for x in g if 'regular' in x][:3], len(g))
