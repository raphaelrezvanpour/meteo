import re, requests
def ls(u):
    try: r = requests.get(u, timeout=60); L = re.findall(r'href="([^"]+)"', r.text); print(u, r.status_code, len(L), L[:30], L[-6:]); return [x for x in L if x != '../']
    except Exception as e: print(u, repr(e)[:100]); return []
B = 'https://opendata.dwd.de/weather/nwp/v1/'
a = ls(B)
for x in a[:6]:
    b = ls(B + x)
    for y in [y for y in b if 'icon-eu' in y.lower() or 'icon_eu' in y.lower()][:2]:
        c = ls(B + x + y)
        for z in c[:2]:
            d = ls(B + x + y + z)
            for w in d[:2]: ls(B + x + y + z + w)
r = requests.get('https://opendata.dwd.de/weather/nwp/content.log.bz2', timeout=120)
import bz2; t = bz2.decompress(r.content).decode(errors='ignore').splitlines(); print(len(t)); print([l for l in t if 'icon-eu' in l and 't_2m' in l.lower()][:8]); print([l for l in t if 'icon-eu' in l.lower()][:8])
