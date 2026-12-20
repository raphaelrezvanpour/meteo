"""Sonde : ICON-D2-RUC sur opendata.dwd.de (présence, runs gardés, paramètres) (ne publie rien)."""
import requests, re
for u in ['https://opendata.dwd.de/weather/nwp/', 'https://opendata.dwd.de/weather/nwp/v1/m/', 'https://opendata.dwd.de/weather/nwp/icon-d2-ruc/grib/', 'https://opendata.dwd.de/weather/nwp/v1/m/icon-d2-ruc/p/']:
    try:
        r = requests.get(u, timeout=30); print('==', u, r.status_code); print(' '.join(re.findall(r'href="([^"?]+)"', r.text))[:1500])
    except Exception as e: print(u, e)
for p in ['T_2M', 'TOT_PREC']:
    u = f'https://opendata.dwd.de/weather/nwp/v1/m/icon-d2-ruc/p/{p}/r/'
    try:
        r = requests.get(u, timeout=30); runs = re.findall(r'href="([^"?]+)/"', r.text); print('==', p, r.status_code, 'runs', len(runs), runs[:3], runs[-3:])
        if runs:
            u2 = u + runs[-1] + '/'; r2 = requests.get(u2, timeout=30); print('  ', u2, re.findall(r'href="([^"?]+)"', r2.text)[:20])
    except Exception as e: print(p, e)
