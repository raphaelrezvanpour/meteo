"""Cartes des modèles, vue Europe-Atlantique (60 W - 40 E, 25 - 72 N, Mercator, 1620 px de large) : fonds fixes, faits une fois.
- outils/cartes_modeles_terre_europe.png : masque terre (255) / mer (0), pour cartes_modeles_rendu.py en vue Europe ;
- modeles-fond-europe.json (à copier dans site/img/) : côtes, frontières, grands lacs et quelques villes repères, au format de modeles-fond.json.
Source : Natural Earth 1:50 m (domaine public), via le paquet npm world-atlas@2 (countries-50m.json, land-50m.json, TopoJSON).
Usage : python outils/cartes_modeles_fond_europe.py <dossier de world-atlas> [sortie du json]"""
import json, math, os, sys, numpy as np
from PIL import Image, ImageDraw
WA = sys.argv[1]; OUTJ = sys.argv[2] if len(sys.argv) > 2 else 'modeles-fond-europe.json'
RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LO0, LO1, LA0, LA1 = -60., 40., 25., 72.; W = 1620   # les mêmes que cartes_modeles_rendu.py en vue Europe
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
SC = W / (LO1 - LO0); H = round((my(LA1) - my(LA0)) * SC)
xy = lambda lo, la: ((lo - LO0) * SC, (my(LA1) - my(max(-85, min(85, la)))) * SC)

def arcs(T):
    """Arcs TopoJSON décodés (coordonnées quantifiées → degrés)."""
    sx, sy = T['transform']['scale']; tx, ty = T['transform']['translate']; o = []
    for a in T['arcs']:
        x = y = 0; p = []
        for dx, dy in a: x += dx; y += dy; p.append((x * sx + tx, y * sy + ty))
        o.append(p)
    return o
def anneau(A, ids):
    p = []
    for i in ids:
        s = A[i] if i >= 0 else A[~i][::-1]
        p += s[1:] if p else s
    return p
def suit(r):   # anneau qui passe l'antiméridien (Russie, Tchoukotka) : longitudes rendues continues (sinon une bande traverse toute la carte)
    saut = any(abs(a[0] - b[0]) > 300 for a, b in zip(r, r[1:]))
    return [(lo + 360 if lo < -150 else lo, la) for lo, la in r] if saut else r
def polygones(T, obj):
    A = arcs(T); o = []
    for g in T['objects'][obj]['geometries']:
        ps = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']] if g['type'] == 'Polygon' else []
        for poly in ps: o.append([suit(anneau(A, r)) for r in poly])
    return o, A
def dans(p, m=4): return any(LO0 - m <= lo <= LO1 + m and LA0 - m <= la <= LA1 + m for lo, la in p)
def plat(p, tol=1.2, m=40):
    """Polyligne → morceaux dans la carte (marge de m pixels), en pixels [x, y, x, y…] entiers, points trop proches retirés."""
    o, c, q = [], [], None; dedans = lambda x, y: -m <= x <= W + m and -m <= y <= H + m
    for lo, la in p:
        x, y = xy(lo, la); x, y = round(x), round(y)
        if not dedans(x, y):
            if c: c += [x, y]; o.append(c); c = []
            q = (x, y); continue
        if not c and q: c = [*q]
        if c and abs(c[-2] - x) + abs(c[-1] - y) < tol: continue
        c += [x, y]; q = None
    if c: o.append(c)
    return o

# 1. masque terre / mer (lacs compris dans la terre, comme cartes_modeles_terre.png)
TL = json.load(open(f'{WA}/land-50m.json')); P, _ = polygones(TL, 'land')
im = Image.new('L', (W * 2, H * 2), 0); d = ImageDraw.Draw(im)
for poly in P:
    if not dans(poly[0], 15): continue
    d.polygon([(x * 2, y * 2) for x, y in (xy(lo, la) for lo, la in poly[0])], fill=255)
    for trou in poly[1:]: d.polygon([(x * 2, y * 2) for x, y in (xy(lo, la) for lo, la in trou)], fill=0)
im.resize((W, H), Image.BOX).save(f'{RAC}/outils/cartes_modeles_terre_europe.png', optimize=True)

# 2. fond vectoriel : côtes (contours des terres), frontières (arcs partagés par deux pays), villes repères
cotes = [m for poly in P for r in poly if dans(r) and len(r) > 3 for m in plat(r)]
TC = json.load(open(f'{WA}/countries-50m.json')); A = arcs(TC); n = {}
for g in TC['objects']['countries']['geometries']:
    ps = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']] if g['type'] == 'Polygon' else []
    for poly in ps:
        for r in poly:
            for i in r: n[i if i >= 0 else ~i] = n.get(i if i >= 0 else ~i, 0) + 1
front = [m for i, c in sorted(n.items()) if c >= 2 and dans(A[i]) for m in plat(A[i])]
cotes = [c for c in cotes if len(c) >= 6]; front = [c for c in front if len(c) >= 4]
VILLES = [('Paris', 2.35, 48.86, 1), ('Londres', -.13, 51.51, 1), ('Madrid', -3.7, 40.42, 1), ('Rome', 12.5, 41.9, 1), ('Berlin', 13.4, 52.52, 1), ('Dublin', -6.26, 53.35, 1),
          ('Lisbonne', -9.14, 38.72, 1), ('Reykjavik', -21.9, 64.15, 1), ('Oslo', 10.75, 59.91, 2), ('Stockholm', 18.07, 59.33, 2), ('Varsovie', 21.01, 52.23, 2),
          ('Alger', 3.06, 36.75, 2), ('Casablanca', -7.59, 33.57, 2), ('Açores', -25.67, 37.74, 2), ('Athènes', 23.73, 37.98, 2), ('Kiev', 30.52, 50.45, 2),
          ('Terre-Neuve', -52.71, 47.56, 2), ('Brest', -4.49, 48.39, 3), ('Marseille', 5.37, 43.3, 3), ('Vienne', 16.37, 48.21, 3), ('Copenhague', 12.57, 55.68, 3),
          ('Istanbul', 28.98, 41.01, 3), ('Tunis', 10.18, 36.81, 3), ('Canaries', -15.43, 28.12, 3), ('Nuuk', -51.72, 64.18, 3)]
villes = [[v, *[round(c) for c in xy(lo, la)], r] for v, lo, la, r in VILLES]
F = {'W': W, 'H': H, 'fenetre': [LO0, LO1, LA0, LA1], 'cotes': cotes, 'frontieres': front, 'lacs': [], 'dep': [], 'villes': villes,
     'source': 'Natural Earth 1:50 m (domaine public)'}
json.dump(F, open(OUTJ, 'w'), separators=(',', ':'))
print('Europe-Atlantique', W, 'x', H, ': côtes', len(cotes), 'frontières', len(front), '; json', round(os.path.getsize(OUTJ) / 1e3), 'ko ; masque',
      round(os.path.getsize(f'{RAC}/outils/cartes_modeles_terre_europe.png') / 1e3), 'ko')
