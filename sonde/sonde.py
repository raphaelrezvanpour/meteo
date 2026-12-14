"""Sonde jetable (agent montagne v2) : enveloppe et champs complets du flux SkiRadar, et essai OpenStreetMap (Overpass) pour les pistes."""
import json, os, time, requests
UA = {'User-Agent': 'Embellie (site meteo, github.com/raphaelrezvanpour/meteo)'}
os.makedirs('o', exist_ok=True)
r = requests.get('https://api.skiradar.fr/api/v1/geo-feed', params={'niche': 'montagne', 'limit': 500, 'page': 1}, headers=UA, timeout=90)
print('skiradar', r.status_code, dict((k, v) for k, v in r.headers.items() if k.lower().startswith(('x-', 'cache', 'last', 'etag'))))
j = r.json(); S = j.pop('stations', [])
json.dump(j, open('o/enveloppe.json', 'w'), ensure_ascii=False, indent=1)
pick = [s for s in S if s.get('id') in ('alpe-d-huez', 'chamrousse', 'abondance', 'le-sappey-en-chartreuse', 'saint-pierre-de-chartreuse', 'villard-de-lans', 'font-romeu', 'le-lioran', 'metabief', 'la-bresse')]
json.dump(pick or S[:5], open('o/exemples.json', 'w'), ensure_ascii=False, indent=1)
json.dump(S, open('o/page1_complet.json', 'w'), ensure_ascii=False)
def cles(d, p=''):
    o = set()
    if isinstance(d, dict):
        for k, v in d.items(): o.add(p + k); o |= cles(v, p + k + '.')
    elif isinstance(d, list) and d and isinstance(d[0], dict): o |= cles(d[0], p + '[].')
    return o
from collections import Counter
C = Counter(k for s in S for k in cles(s)); open('o/champs.txt', 'w').write('\n'.join(f'{n}\t{k}' for k, n in sorted(C.items())))
print('stations page 1 :', len(S), 'pages', j.get('totalPages'))
# Overpass : pistes de descente (piste:type=downhill) autour de l'Alpe d'Huez et de Chamrousse, longueur par difficulté
q = '[out:json][timeout:120];(way["piste:type"="downhill"](45.03,5.98,45.16,6.18);way["piste:type"="downhill"](45.08,5.85,45.15,5.91););out tags geom;'
for u in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
    try:
        t = time.time(); r = requests.post(u, data={'data': q}, headers=UA, timeout=180); print('overpass', u, r.status_code, round(time.time() - t), 's', len(r.content))
        if r.status_code == 200: open('o/overpass_essai.json', 'wb').write(r.content); break
    except Exception as e: print('overpass', u, repr(e)[:200])
