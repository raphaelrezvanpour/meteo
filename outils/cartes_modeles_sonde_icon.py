"""Sonde (jetable) : arborescences ICON-EU de opendata.dwd.de, pour l'extracteur des Cartes des modèles."""
import requests, re, os, datetime as dt
os.makedirs('cartes_modeles', exist_ok=True); out = open('cartes_modeles/sonde.txt', 'w')
def p(*a): s = ' '.join(map(str, a)); print(s, flush=True); out.write(s + '\n')
def get(u):
    try: r = requests.get(u, timeout=40); return r.status_code, r.text
    except Exception as e: return 0, repr(e)
for u in ['https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/t/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/fi/',
          'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/hzerocl/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/snowlmt/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/vmax_10m/',
          'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/', 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/T/', 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/FI/',
          'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/T_2M/', 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/PMSL/']:
    c, t = get(u); names = re.findall(r'href="([^"?]+)"', t)
    p('==', u, c, len(names)); p('   ', ' '.join(names[:60]))
    if names and u.endswith('/t/') or u.endswith('/fi/'):
        p('    fin :', ' '.join(names[-8:]))
# descente dans l'arborescence v1 de T (niveaux de pression)
def desc(u, prof=0):
    if prof > 6: return
    c, t = get(u); n = [x for x in re.findall(r'href="([^"?]+)"', t) if not x.startswith('..') and not x.startswith('/')]
    p('  ' * prof + u, c, n[:12], '…' if len(n) > 12 else '')
    d = [x for x in n if x.endswith('/')]
    if d: desc(u + d[-1] if 'r/' not in u[-4:] else u + d[0], prof + 1)
desc('https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/T/')
desc('https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/T_2M/')
