import re, requests
for u in ['https://opendata.dwd.de/', 'https://opendata.dwd.de/weather/', 'https://opendata.dwd.de/weather/nwp/', 'https://opendata.dwd.de/weather/nwp/icon-eu/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/00/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/12/t_2m/']:
    try: r = requests.get(u, timeout=60); print(u, r.status_code, re.findall(r'href="([^"]+)"', r.text)[:40])
    except Exception as e: print(u, repr(e)[:100])
for u in ['https://data.source.coop/dynamical/dwd-icon-grib/', 'https://data.source.coop/dynamical/dwd-icon-grib/icon-eu/', 'https://source.coop/dynamical/dwd-icon-grib/icon-eu']:
    try: r = requests.get(u, timeout=60); print(u, r.status_code, r.text[:600].replace('\n', ' '))
    except Exception as e: print(u, repr(e)[:100])
