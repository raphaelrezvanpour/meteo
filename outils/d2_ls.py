import requests, re
for p in ['weather/nwp/', 'weather/nwp/v1/', 'weather/nwp/icon-d2-eps/grib/']:
    r = requests.get('https://opendata.dwd.de/' + p, timeout=60); n = re.findall(r'href="([^"]+)"', r.text)
    print('LS', p, r.status_code, len(n), n[:40])
