import json, urllib.request, collections, datetime as dt, math
def lit(u): return json.loads(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Embellie (embelliemeteo.com)'}), timeout=60).read())
F = lit('https://www.data.gouv.fr/api/1/datasets/r/8a9e6a12-03f8-4056-861f-70b84136313e')['features']
B = 'https://raw.githubusercontent.com/raphaelrezvanpour/meteo/'
O = lit(B + 'radar/obs.json')['s']; C = lit(B + 'essai/site/communes.json')
print(type(C).__name__, str(C)[:200])
now = dt.datetime.now(dt.timezone.utc)
def age(f):
    try: return (now - dt.datetime.fromisoformat(f['properties']['last_activity'].replace('Z', '+00:00'))).total_seconds() / 3600
    except Exception: return 1e9
print('dernières activités :', sorted(round(age(f), 1) for f in F)[:12])
for n, h in (('3 h', 3), ('24 h', 24), ('7 j', 168), ('60 j', 1440), ('1 an', 8800)):
    print(n, collections.Counter((f['properties']['license']['code'], f['properties']['country'] in ('FR',)) for f in F if age(f) < h))
def d(a, b, c, e): return math.hypot((a - c) * 111.2, (b - e) * 111.2 * math.cos(math.radians(a)))
met = [o for o in O if 41 < o[1] < 51.5 and -5.5 < o[2] < 10]
print('stations Embellie métropole et voisins :', len(met), '| avec vent :', sum(1 for o in met if len(o) > 10 and o[10] is not None))
m = [f for f in F if f['properties']['license']['code'] in (0, 1) and f['properties']['country'] == 'FR' and 41 < f['geometry']['coordinates'][1] < 51.5]
mm = min((age(f) for f in m), default=0)
ok = [f for f in m if age(f) < mm + 72]
print('utilisables commercialement, France métropole :', len(m), '| actives (72 h avant la plus récente) :', len(ok), '| fraîcheur de la liste h :', round(mm, 1))
D = []
for f in ok:
    x, y = f['geometry']['coordinates'][:2]; D.append((min(d(y, x, o[1], o[2]) for o in met), min((d(y, x, o[1], o[2]) for o in met if len(o) > 10 and o[10] is not None), default=99)))
for s in (1, 3, 5, 10): print('à plus de', s, 'km d une station déjà connue :', sum(a > s for a, _ in D), '| pour le vent :', sum(b > s for _, b in D))
L = C if isinstance(C, list) else C.get('c') or C.get('communes') or next(v for v in C.values() if isinstance(v, list))
print('commune type', L[0])
ex = [f for f in ok if d(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0], 45.34, 5.81) < 40]
for f in sorted(ex, key=lambda f: d(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0], 45.34, 5.81)): print(' ', f['properties']['name'], f['properties']['elevation'], 'm', round(d(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0], 45.34, 5.81), 1), 'km')
json.dump([[f['properties']['name'], f['geometry']['coordinates'][1], f['geometry']['coordinates'][0]] for f in ok], open('ok.json', 'w'))
cs = []
for c in L:
    n = [v for v in c if isinstance(v, (int, float))] if isinstance(c, list) else [c.get('lat'), c.get('lon'), c.get('pop')]
    la = next((v for v in n if 41 < v < 51.5 and v != int(v)), None)
    if la is None: continue
    i = n.index(la); lo = n[i + 1] if i + 1 < len(n) and abs(n[i + 1]) < 11 else None
    if lo is not None: cs.append((la, lo))
print('communes lues', len(cs))
import random; random.seed(1); cs = random.sample(cs, min(6000, len(cs)))
a0 = []; a1 = []; w0 = []; w1 = []
mw = [o for o in met if len(o) > 10 and o[10] is not None]; P = [(f['geometry']['coordinates'][1], f['geometry']['coordinates'][0]) for f in ok]
for la, lo in cs:
    p = min(d(la, lo, *q) for q in P); a = min(d(la, lo, o[1], o[2]) for o in met); w = min(d(la, lo, o[1], o[2]) for o in mw)
    a0.append(a); a1.append(min(a, p)); w0.append(w); w1.append(min(w, p))
for n, v, u in (('température', a0, a1), ('vent', w0, w1)):
    v2, u2 = sorted(v), sorted(u); k = len(v)
    print(n, 'distance médiane', round(v2[k // 2], 1), '->', round(u2[k // 2], 1), 'km | communes à < 10 km :', round(100 * sum(x < 10 for x in v) / k), '->', round(100 * sum(x < 10 for x in u) / k), '% | communes dont la plus proche change :', round(100 * sum(y < x for x, y in zip(v, u)) / k), '%')
