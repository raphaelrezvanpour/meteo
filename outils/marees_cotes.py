"""Côtes de la carte des marées : site/img/marees/cotes-monde.json et cotes-<zone>.json (un fichier par zone, lu quand on l'affiche), calculés une fois (à relancer si la liste des ports de marees.py change).

Source : Natural Earth (domaine public), terres et petites îles au 1:10 millions pour chaque zone de ports, terres au 1:50 millions pour le monde.
Les tracés sont des chemins SVG en millièmes de degré, comptés depuis le coin haut-gauche du cadre (x vers l'est, y vers le sud),
en coordonnées relatives (« l ») : la page les met à l'échelle elle-même, nets à tous les zooms.
Usage : python outils/marees_cotes.py <dossier des geojson Natural Earth> [site/img/marees]
  (ne_10m_land, ne_10m_minor_islands, ne_10m_lakes, ne_50m_land : github.com/nvkelso/natural-earth-vector, dossier geojson)
"""
import json, os, sys, importlib.util
from shapely.geometry import shape, box, MultiPolygon, Polygon
from shapely.ops import unary_union
from shapely import affinity

ICI = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault('MAREES_SORTIE', '/tmp/marees_cotes_sortie')
spec = importlib.util.spec_from_file_location('marees', os.path.join(ICI, 'marees.py')); M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
NE = sys.argv[1]
SORTIE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ICI, '..', 'site', 'img', 'marees')
os.makedirs(SORTIE, exist_ok=True)

def charge(nom, rang_max=None):
    j = json.load(open(os.path.join(NE, nom + '.geojson'), encoding='utf-8'))
    g = []
    for f in j['features']:
        if rang_max is not None and (f['properties'].get('scalerank') or 0) > rang_max: continue
        try: g.append(shape(f['geometry']))
        except Exception: pass
    return g

def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    if isinstance(g, MultiPolygon): return list(g.geoms)
    return [x for x in getattr(g, 'geoms', []) if isinstance(x, Polygon)]

def coupe(geoms, bb, l360):
    """géométries coupées au cadre (longitudes 0-360 si le cadre passe l'antiméridien)"""
    lo0, la0, lo1, la1 = bb
    if not l360: B = [(box(lo0, la0, lo1, la1), 0)]
    else: B = [(box(lo0, la0, min(lo1, 180), la1), 0)] + ([(box(-180, la0, lo1 - 360, la1), 360)] if lo1 > 180 else [])
    out = []
    for b, dx in B:
        for g in geoms:
            if not g.intersects(b): continue
            x = g.intersection(b)
            if dx: x = affinity.translate(x, dx, 0)
            out += polys(x)
    return out

def chemin(ps, bb, tol, aire_min):
    lo0, la0, lo1, la1 = bb
    d = []
    for p in ps:
        if p.area < aire_min: continue
        p = p.simplify(tol, preserve_topology=True)
        if p.is_empty: continue
        for ring in [p.exterior] + list(p.interiors):
            pts = [(round((x - lo0) * 1000), round((la1 - y) * 1000)) for x, y in ring.coords]
            q = [pts[0]]
            for pt in pts[1:]:
                if pt != q[-1]: q.append(pt)
            if len(q) < 4: continue
            s = f'M{q[0][0]} {q[0][1]}l' + ' '.join(f'{b[0] - a[0]} {b[1] - a[1]}' for a, b in zip(q, q[1:-1])) + 'z'
            d.append(s.replace(' -', '-'))
    return ''.join(d)

terre10 = charge('ne_10m_land') + charge('ne_10m_minor_islands')
lacs10 = charge('ne_10m_lakes', rang_max=4)
terre50 = charge('ne_50m_land')
res = dict(source='Natural Earth (domaine public), 1:10 millions (zones) et 1:50 millions (monde)', unite=0.001, zones={})
BBM = [-180, -58, 180, 75]
res['monde'] = dict(bbox=BBM, terre=chemin(coupe(terre50, BBM, False), BBM, 0.12, 0.08))
import math
for zid, *_ in M.ZONES:
    bb, l360 = M.zone_bbox(zid, 1.5)
    bb = [round(v, 2) for v in bb]
    # cadre dessiné : plus large que celui des ports, pour remplir l'écran sur ordinateur (paysage) comme sur téléphone (portrait)
    k = math.cos(math.radians((bb[1] + bb[3]) / 2)); W, H = (bb[2] - bb[0]) * k, bb[3] - bb[1]
    W2, H2 = max(W, 3.6 * H) * 1.2, max(H, 2.2 * W) * 1.2
    cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    ca = [round(cx - W2 / 2 / k, 2), round(max(-80, cy - H2 / 2), 2), round(cx + W2 / 2 / k, 2), round(min(82, cy + H2 / 2), 2)]
    tol = 0.004 * max(W, H) / 8
    T = coupe(terre10, ca, l360); L = coupe(lacs10, ca, l360)
    res['zones'][zid] = dict(bbox=bb, cadre=ca, lon360=l360, terre=chemin(T, ca, tol, tol * tol), lacs=chemin(L, ca, tol, 0.0005))
    print(zid, bb, ca, round(tol, 4), len(res['zones'][zid]['terre']) // 1024, 'Ko', len(res['zones'][zid]['lacs']) // 1024, 'Ko (lacs)')
SRC = res['source']
json.dump(dict(source=SRC, unite=0.001, **res['monde']), open(os.path.join(SORTIE, 'cotes-monde.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for zid, z in res['zones'].items():
    json.dump(dict(source=SRC, unite=0.001, **z), open(os.path.join(SORTIE, f'cotes-{zid}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for n in sorted(os.listdir(SORTIE)): print(n, os.path.getsize(os.path.join(SORTIE, n)) // 1024, 'Ko')
