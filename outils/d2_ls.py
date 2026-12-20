import requests, re
for p in ['', '18/', '18/t_2m/', '15/t_2m/']:
    r = requests.get('https://opendata.dwd.de/weather/nwp/icon-d2/grib/' + p, timeout=60); n = re.findall(r'href="([^"]+)"', r.text)
    print(p, r.status_code, len(n), n[:4], n[-3:])
