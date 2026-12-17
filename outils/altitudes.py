"""Ajoute à chaque commune la position et l'altitude de son village (mairie, sinon centre) -> site/communes.json, 7e champ = altitude (m).
La prévision est ensuite ramenée à cette altitude : en montagne, le relief du modèle au point de la commune peut être 150 à 300 m plus haut que le village."""
import io, json, math, os, time, requests
import numpy as np
from PIL import Image
CO = json.load(open('site/communes.json')); DEPS = [d for d in os.environ.get('DEPS', '').split(',') if d] or sorted({c[2] for c in CO if c[2][:1].isdigit()})   # départements français (geo.api.gouv.fr) ; Belgique, Suisse, Luxembourg : outils/voisins.py
Z = 11; T = {}   # zoom 11 : un pixel ≈ 55 m, largement assez pour l'altitude d'un village
def tuile(x, y):
    if (x, y) not in T:
        for k in range(3):
            try: b = requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=60).content; a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), 'f4'); T[(x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768; break
            except Exception: time.sleep(2)
        else: T[(x, y)] = None
    return T[(x, y)]
def alt(la, lo):
    n = 2 ** Z * 256; X = (lo + 180) / 360 * n; Y = (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * n
    a = tuile(int(X) // 256, int(Y) // 256); return None if a is None else float(a[int(Y) % 256, int(X) % 256])
n = 0
from concurrent.futures import ThreadPoolExecutor
def tuiles_de(L):
    o = set()
    for la, lo in L:
        N = 2 ** Z * 256; X = (lo + 180) / 360 * N; Y = (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N; o.add((int(X) // 256, int(Y) // 256))
    return o
for dep in DEPS:
    try: r = requests.get('https://geo.api.gouv.fr/communes', params={'codeDepartement': dep, 'fields': 'code,centre,mairie', 'format': 'json'}, timeout=60); r.raise_for_status(); G = {c['code']: c for c in r.json()}
    except Exception as e: print(dep, repr(e)[:100]); continue
    P = [((g.get('mairie') or {}).get('coordinates') or (g.get('centre') or {}).get('coordinates')) for g in G.values()]
    with ThreadPoolExecutor(16) as ex: list(ex.map(lambda t: tuile(*t), tuiles_de([(p[1], p[0]) for p in P if p]) - set(T)))   # tuiles téléchargées en parallèle
    for c in CO:
        if c[2] != dep or c[1] not in G: continue
        g = G[c[1]]; p = (g.get('mairie') or {}).get('coordinates') or (g.get('centre') or {}).get('coordinates')
        if not p: continue
        c[3], c[4] = round(p[1], 4), round(p[0], 4); z = alt(c[3], c[4])
        if z is not None: c[6:] = [round(z)]; n += 1
    print(dep, 'fait', flush=True)
json.dump(CO, open('site/communes.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(n, 'communes avec altitude du village ;', [c for c in CO if c[0] in ('Saint-Pierre-de-Chartreuse', 'Grenoble', 'Chamrousse')], flush=True)
