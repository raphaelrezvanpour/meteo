"""Décor dessiné en bas du ciel de l'accueil (site/ciel.js) : mer, montagne, ville ou campagne, choisi par site/app.js (decorDe) dans cet ordre :
  1. mer : la cellule est dans site/littoral.json ;
  2. montagne : sommet, col, station, ou lieu à 500 m ou plus (altitude de la commune) ;
  3. ville / montagne / campagne : d'après la cellule (grille de 0,04°) de site/decors.json, écrit ici :
       v = cellules des villes de plus de 100 000 habitants (sauf si la montagne domine, voir plus bas),
       m = cellules « montagne », toute autre cellule = campagne.

Règle « montagne » (relief vu depuis la commune, et non plus « à moins de 40 km d'un sommet de 1 500 m ») :
  la montagne doit se voir, haute et proche, depuis la commune. On cherche, dans un rayon de 60 km, le relief
  (outils/relief_carte.npz, grille des cartes, ~800 m) qui monte le plus haut dans le ciel vu depuis le village :
  angle de hauteur = atan((altitude du relief − altitude du village − courbure de la Terre) / distance).
  Montagne si un relief d'au moins 1 000 m se voit à 3° ou plus (une montagne de 1 000 m de haut à moins de 19 km),
  ou un relief d'au moins 800 m à 6° ou plus (versants raides tout proches : vallées des Vosges, Millau),
  ou si le village est à 500 m ou plus (comme dans app.js).
  Annecy (~9°), Grenoble (~9°), Chambéry, Thonon, Gap, Clermont-Ferrand (~5°), Pau (chaîne des Pyrénées, ~3°) : montagne.
  Lyon, Strasbourg, Mulhouse, Colmar, Valence, la Beauce, la plaine d'Avignon : non.
  Les ~50 grandes villes de la liste de base de app.js (V : coordonnées à 2 décimales, sans altitude) tombent parfois dans
  une autre cellule que leur commune (Annecy : 45,90 → cellule 1148_153, commune 45,8993 → 1147_153) : leur cellule
  reçoit le décor de leur commune.

Usage : python3 outils/decors.py            -> écrit site/decors.json
        python3 outils/decors.py --bilan    -> compare avec le site/decors.json actuel, sans rien écrire
"""
import json, math, re, sys, os
import numpy as np

# (relief minimal en m, angle minimal en degrés) : grand relief assez haut dans le ciel, ou relief moyen qui se dresse tout près
# (grille lissée à ~800 m : ses 1 000 m sont des sommets réels de ~1 300 m et plus)
SEUILS = ((1000, 3.0), (800, 6.0))
RAYON = 60.0                           # km
VILLE = 100000
R_EFF = 6371.0 * 7 / 6                 # rayon terrestre apparent (réfraction comprise) pour la courbure
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H, K, LON0, LAT0 = 2250, 1406, 2250 / 22.5, -12.6, 51.5
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
lat_de = lambda Y: math.degrees(2 * math.atan(math.exp(math.radians(my(LAT0) - Y / K))) - math.pi / 2)
cle = lambda la, lo: f'{round(la / .04)}_{round(lo / .04)}'

E = np.load(os.path.join(RACINE, 'outils/relief_carte.npz'))['e'].astype('f4')
# quelques pixels faux dans les tuiles de relief (pic de 1 859 m en Dordogne, près de Ribérac) : un pixel plus haut de 1 000 m que
# la médiane de son voisinage (5 x 5, ~4 km) prend la valeur de cette médiane (les vrais sommets de la grille lissée en restent loin)
from scipy import ndimage
_m = ndimage.median_filter(E, size=5); E = np.where(E - _m > 1000, _m, E); del _m
LATS = np.array([lat_de(y + .5) for y in range(H)], 'f8')
LONS = LON0 + (np.arange(W) + .5) / K


def angle_max(la, lo, z, HMIN):
    """Plus grand angle de hauteur (degrés) d'un relief >= HMIN m dans un rayon de RAYON km, vu d'un village à z m ; et ce relief (altitude, distance)."""
    X, Y = (lo - LON0) * K, (my(LAT0) - my(la)) * K
    km = 111.32 * math.cos(math.radians(la)) / K          # taille d'un pixel (Mercator : même échelle en x et en y)
    r = int(RAYON / km) + 2
    y0, y1, x0, x1 = max(int(Y) - r, 0), min(int(Y) + r + 1, H), max(int(X) - r, 0), min(int(X) + r + 1, W)
    if y0 >= y1 or x0 >= x1: return 0.0, None
    e = E[y0:y1, x0:x1]
    if e.max() < HMIN: return 0.0, None
    yy, xx = np.nonzero(e >= HMIN)
    dla = (LATS[y0 + yy] - la) * 111.32; dlo = (LONS[x0 + xx] - lo) * 111.32 * math.cos(math.radians(la))
    d = np.hypot(dla, dlo); ok = (d <= RAYON)
    if not ok.any(): return 0.0, None
    d = np.maximum(d[ok], 1.0); h = e[yy[ok], xx[ok]] - z - (d * d) / (2 * R_EFF) * 1000
    a = np.degrees(np.arctan2(h, d * 1000)); i = int(a.argmax())
    return float(a[i]), (int(e[yy[ok][i], xx[ok][i]]), round(float(d[i]), 1))


def calcule():
    C = json.load(open(os.path.join(RACINE, 'site/communes.json')))
    z_de = lambda c: c[6] if len(c) > 6 and c[6] is not None else None
    cel = {}
    for c in C: cel.setdefault(cle(c[3], c[4]), []).append(c)
    dec, info = {}, {}
    for k, L in cel.items():
        zs = [z_de(c) for c in L if z_de(c) is not None]
        la, lo = [int(t) * .04 for t in k.split('_')]
        if zs: z = float(np.median(zs))
        else:
            Y, X = int((my(LAT0) - my(la)) * K), int((lo - LON0) * K); z = float(E[min(max(Y, 0), H - 1), min(max(X, 0), W - 1)])
        # angle vu depuis le village le plus peuplé de la cellule (sa position), altitude médiane de la cellule
        c0 = max(L, key=lambda c: c[5] or 0)
        A = [angle_max(c0[3], c0[4], z, h) + (s,) for h, s in SEUILS]
        mont = z >= 500 or any(a >= s for a, _, s in A)
        a, pic, _ = max(A, key=lambda t: t[0] / t[2])
        ville = any((c[5] or 0) >= VILLE for c in L)
        dec[k] = 'montagne' if mont else 'ville' if ville else 'campagne'
        info[k] = (round(a, 1), pic, round(z))
    # grandes villes de la liste de base de app.js : leur cellule reçoit le décor de leur commune
    src = open(os.path.join(RACINE, 'site/app.js'), encoding='utf-8').read()
    base = re.findall(r"\['([^']+)',(-?[\d.]+),(-?[\d.]+),[^\]]*?'(\d\w{4})'\]", src.split('const V = ', 1)[1].split('\n', 1)[0])
    norm = lambda s: s.lower().replace('-', ' ').replace('’', "'")
    ajout = []
    for n, lo, la, cp in base:
        dep = '2A' if cp.startswith('20') and float(la) < 42.3 else '2B' if cp.startswith('20') else cp[:2]
        cs = [c for c in C if norm(c[0]) == norm(n) and (c[2] == dep or cp.startswith('20'))]
        if not cs: print('grande ville sans commune :', n); continue
        c = max(cs, key=lambda c: c[5] or 0); kc, kb = cle(c[3], c[4]), cle(float(la), float(lo))
        if kb != kc:
            if kb in dec and dec[kb] != dec[kc]: print(f'  {n} : cellule {kb} déjà « {dec[kb]} », remplacée par « {dec[kc]} » (commune)')
            dec[kb] = dec[kc]; info[kb] = info[kc]; ajout.append(n)
    return C, cel, dec, info, ajout


def lit_ancien(p):
    o = json.load(open(p)); v, m = set(o['v']), set(o['m'])
    return lambda k: 'ville' if k in v else 'montagne' if k in m else 'campagne'


if __name__ == '__main__':
    C, cel, dec, info, ajout = calcule()
    out = os.path.join(RACINE, 'site/decors.json')
    anc = lit_ancien(out) if os.path.exists(out) else (lambda k: 'campagne')
    # décor par commune, comme app.js (mer et 500 m ou plus d'abord)
    LITT = set(json.load(open(os.path.join(RACINE, 'site/littoral.json'))))
    def par_commune(c, f):
        k = cle(c[3], c[4])
        if k in LITT: return 'mer'
        if len(c) > 6 and c[6] is not None and c[6] >= 500: return 'montagne'
        return f(k)
    from collections import Counter
    av = Counter(); ap = Counter(); chg = Counter(); L = []
    for c in C:
        a, b = par_commune(c, anc), par_commune(c, lambda k: dec.get(k, 'campagne'))
        av[a] += 1; ap[b] += 1
        if a != b: chg[(a, b)] += 1; L.append((c[5] or 0, c[0], c[2], a, b, info.get(cle(c[3], c[4]))))
    print('communes par décor, avant :', dict(av)); print('communes par décor, après :', dict(ap))
    print('communes qui changent :', sum(chg.values()), dict(chg))
    print('grandes villes de la liste de base recalées sur leur commune :', ', '.join(ajout))
    L.sort(reverse=True)
    print('plus peuplées qui changent :'); [print(f'  {n} ({d}, {p} hab.) : {a} -> {b}  angle, relief, altitude : {i}') for p, n, d, a, b, i in L[:40]]
    if '--bilan' not in sys.argv:
        o = {'v': sorted(k for k, d in dec.items() if d == 'ville'), 'm': sorted(k for k, d in dec.items() if d == 'montagne')}
        json.dump(o, open(out, 'w'), separators=(',', ':')); print('écrit', out, len(o['v']), 'cellules ville,', len(o['m']), 'cellules montagne')
