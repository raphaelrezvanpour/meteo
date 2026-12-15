"""Inventaire des sources de neige fraîche prévue (essai jetable) : champs, échéances, poids."""
import re, json, time, datetime as dt, requests
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-neige-essai'
def g(u, **k):
    try: return S.get(u, timeout=60, **k)
    except Exception as e: print('  ERR', u, repr(e)[:100]); return None
def h(u):
    try: r = S.head(u, timeout=30, allow_redirects=True); return r.status_code, r.headers.get('Content-Length')
    except Exception as e: return 'ERR', repr(e)[:80]
def liste(u):
    r = g(u); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None and r.ok else []

print('==== DWD v1 : paramètres')
for m in ('icon-d2', 'icon-eu', 'icon'):
    base = f'https://opendata.dwd.de/weather/nwp/v1/m/{m}/p'
    P = liste(base + '/')
    print(m, len(P), 'params ; neige/limite :', [p for p in P if re.search(r'SNOW|SNOWLMT|HZEROCL|TOT_PREC|T_2M|HSURF|CLAT|FRESH|RAIN', p)])
    for p in ('TOT_SNOW/', 'TOT_PREC/', 'SNOWLMT/', 'HZEROCL/'):
        if p not in P: continue
        runs = liste(f'{base}/{p}r/')
        if not runs: continue
        run = runs[-1]; f = liste(f'{base}/{p}r/{run}s/')
        print('  ', p, 'runs', runs[-4:], 'dernier', run, len(f), 'échéances', f[:2], f[-2:])
        if f:
            print('     poids', f[-1], h(f'{base}/{p}r/{run}s/{f[-1]}'))
        # échéances max des 4 derniers runs
        for r_ in runs[-4:]:
            ff = liste(f'{base}/{p}r/{r_}s/'); print('     run', r_, 'max', ff[-1] if ff else None, len(ff))
print('==== DWD ancienne arborescence ICON-EU (grille régulière)')
for hh in ('00', '06', '12'):
    for p in ('tot_snow', 'tot_prec', 'snowlmt', 'hzerocl'):
        L = re.findall(r'href="([^"]+)"', (g(f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{hh}/{p}/') or type('x', (), {'text': ''})).text)
        print(hh, p, len(L), L[:1], L[-1:])
        if L: print('   poids', h(f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{hh}/{p}/{L[-1]}'))
print('==== DWD ancienne arborescence ICON-D2')
for p in ('tot_snow', 'tot_prec', 'snowlmt', 'hzerocl'):
    L = re.findall(r'href="([^"]+)"', (g(f'https://opendata.dwd.de/weather/nwp/icon-d2/grib/12/{p}/') or type('x', (), {'text': ''})).text)
    print(p, len(L), L[:2], L[-2:])
    if L: print('   poids', h(f'https://opendata.dwd.de/weather/nwp/icon-d2/grib/12/{p}/{L[-1]}'))

print('==== ECMWF IFS données ouvertes')
U = 'https://data.ecmwf.int/forecasts'; now = dt.datetime.now(dt.timezone.utc)
for k in range(0, 4):
    d = now - dt.timedelta(hours=12 * k + 7); d = d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0)
    r = g(f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-240h-oper-fc.index')
    if r is not None and r.ok: break
print('run', d)
for s in (24, 144, 150, 240):
    r = g(f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.index')
    if r is None or not r.ok: print(s, 'absent'); continue
    idx = [json.loads(l) for l in r.text.splitlines() if l.strip()]
    sfc = sorted({(x['param'], x['_length']) for x in idx if x.get('levtype') == 'sfc'})
    pl = sorted({x['param'] for x in idx if x.get('levtype') == 'pl'}); lv = sorted({x.get('levelist') for x in idx if x.get('levtype') == 'pl'})
    print(s, 'h sfc :', sfc); print('   pl :', pl, lv)
    print('   pl t lengths', [(x['levelist'], x['_length']) for x in idx if x.get('param') == 't'][:4])
print('==== GFS (AWS)')
d = now - dt.timedelta(hours=6); d = d.replace(hour=d.hour // 6 * 6)
for k in range(4):
    dd = d - dt.timedelta(hours=6 * k)
    u = f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{dd:%Y%m%d}/{dd:%H}/atmos/gfs.t{dd:%H}z.pgrb2.0p25.f192.idx'
    r = g(u)
    if r is not None and r.ok:
        print('run', dd); L = [l for l in r.text.splitlines() if re.search(r'SNOW|WEASD|SNOD|APCP|HGT:0C|CRAIN|CPOFP|SNOWC', l)]; print('\n'.join(L)); break
    else: print(u, r.status_code if r is not None else None)
print('==== Météo-France ARPEGE / AROME (data.gouv)')
for u in ('https://files.data.gouv.fr/meteofrance-pnt/pnt/', ):
    r = g(u); print(u, r.status_code if r is not None else None, (r.text[:300] if r is not None else ''))
