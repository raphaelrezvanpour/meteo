"""Sonde jetable : champs disponibles et volumes de GEFS 0,5° (pgrb2a) et de l'ENS du CEPMMT (données ouvertes)."""
import requests, time, datetime as dt
UTC = dt.timezone.utc; now = dt.datetime.now(UTC)
B = 'https://noaa-gefs-pds.s3.amazonaws.com'
for i in range(8):
    d = now - dt.timedelta(hours=6 * i + 5); z = d.hour // 6 * 6
    u = lambda k, s, p='pgrb2ap5', q='pgrb2a.0p50': f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/{p}/{k}.t{z:02d}z.{q}.f{s:03d}'
    if requests.head(u('gep30', 384) + '.idx', timeout=30).status_code == 200: break
print('GEFS run', d.date(), z)
for s in (6, 240, 384):
    L = requests.get(u('gep01', s) + '.idx', timeout=60).text.splitlines()
    print('--- gep01 f%03d : %d messages' % (s, len(L)))
    for l in L: print('  ', l)
# pgrb2b (champs secondaires) : y a-t-il GUST ?
L = requests.get(u('gep01', 24, 'pgrb2bp5', 'pgrb2b.0p50') + '.idx', timeout=60).text.splitlines()
print('--- pgrb2b f024 :', len(L), 'messages ; rafales :', [l for l in L if 'GUST' in l or 'CSNOW' in l or 'WEASD' in l or 'SNOD' in l][:8])
# temps et volume d'un message
L = requests.get(u('gep01', 24) + '.idx', timeout=60).text.splitlines(); off = [int(l.split(':')[1]) for l in L]
t = time.time(); n = 0
for i, l in enumerate(L):
    if ':APCP:surface:' in l or ':TMP:850 mb:' in l or ':TMP:2 m above' in l:
        a, b = off[i], off[i + 1] - 1; q = requests.get(u('gep01', 24), headers={'Range': f'bytes={a}-{b}'}, timeout=60); n += len(q.content); print('   ', l.split(':')[3:5], len(q.content), 'o')
print('3 messages :', n, 'o en', round(time.time() - t, 2), 's')
# ENS du CEPMMT
E2 = 'https://data.ecmwf.int/forecasts'
for i in range(6):
    d2 = now - dt.timedelta(hours=12 * i + 8); z2 = 0 if d2.hour < 12 else 12
    url = f'{E2}/{d2:%Y%m%d}/{z2:02d}z/ifs/0p25/enfo/{d2:%Y%m%d}{z2:02d}0000-24h-enfo-ef.index'
    r = requests.get(url, timeout=60)
    if r.status_code == 200: break
print('ENS', url, r.status_code, len(r.text.splitlines()), 'lignes')
import json
ls = [json.loads(x) for x in r.text.splitlines()]
par = {}
for x in ls: par[(x.get('param'), x.get('levelist', ''))] = par.get((x.get('param'), x.get('levelist', '')), 0) + 1
print('paramètres ENS (nombre de messages) :', par)
tp = [x for x in ls if x.get('param') == 'tp'][:3]; print('exemples tp :', tp)
if tp:
    x = tp[0]; t = time.time(); q = requests.get(url.replace('.index', '.grib2'), headers={'Range': f"bytes={x['_offset']}-{x['_offset'] + x['_length'] - 1}"}, timeout=60); print('1 message ENS tp :', len(q.content), 'o en', round(time.time() - t, 2), 's')
