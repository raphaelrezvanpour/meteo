import requests, re
def ls(p):
    r = requests.get('https://opendata.dwd.de/' + p, timeout=60); return re.findall(r'href="([^"]+)"', r.text)
m = ls('weather/nwp/v1/m/'); print('LS m', m[:40])
for x in m:
    if 'd2' in x.lower() and 'eps' not in x.lower():
        a = ls('weather/nwp/v1/m/' + x); print('LS', x, a[:20])
        for y in a[1:3]:
            b = ls('weather/nwp/v1/m/' + x + y); print('LS', x + y, b[:20])
            for z in b[1:2]:
                c = ls('weather/nwp/v1/m/' + x + y + z); print('LS', x + y + z, c[:30])
