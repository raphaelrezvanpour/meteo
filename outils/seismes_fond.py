"""Fond de carte vectoriel de la page « Séismes et volcans » : terres, frontières et limites des plaques, une seule fois → site/img/seismes-fond.json.

La page dessine elle-même ce fond (net à tous les zooms) et pose les séismes par-dessus ; il ne change pas, on ne le refait que si l'on veut plus de détail.
Sources (usage commercial permis) :
- terres et frontières : Natural Earth 1:50 m (domaine public), github.com/nvkelso/natural-earth-vector ;
- limites des plaques : PB2002 (Bird, 2003), version de Hugo Ahlenius et Nordpil, github.com/fraxen/tectonicplates (Open Data Commons Attribution 1.0).
Format : coordonnées en centièmes de degré (entiers), chaque ligne = [lon0, lat0, dlon1, dlat1, dlon2, dlat2…] (écarts au point précédent).
Usage : python outils/seismes_fond.py   (demande shapely, requests)
"""
import json, os, requests
from shapely.geometry import shape

NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
PB = 'https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json'
TOL = 0.02   # simplification (degrés) : environ 2 km, invisible même très zoomé sur une région de 100 km
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'site', 'img', 'seismes-fond.json')


def lignes(js, tol):
    out = []
    for f in js['features']:
        g = shape(f['geometry'])
        g = g.simplify(tol) if tol else g
        for gg in getattr(g, 'geoms', [g]):
            if gg.geom_type == 'Polygon':
                out.append(list(gg.exterior.coords)); out += [list(r.coords) for r in gg.interiors]
            elif gg.geom_type == 'LineString':
                out.append(list(gg.coords))
    return out


def code(L):
    """centièmes de degré, écarts au point précédent ; on saute les points répétés ; une ligne qui traverse la ligne de changement de date est coupée"""
    out = []
    for l in L:
        seg = []
        for x, y in l:
            p = (round(x * 100), round(y * 100))
            if seg and abs(p[0] - seg[-1][0]) > 18000:
                out.append(seg); seg = []
            if not seg or p != seg[-1]: seg.append(p)
        out.append(seg)
    res = []
    for s in out:
        if len(s) < 2: continue
        d = [s[0][0], s[0][1]]
        for a, b in zip(s, s[1:]): d += [b[0] - a[0], b[1] - a[1]]
        res.append(d)
    return res


def main():
    get = lambda u: requests.get(u, timeout=180, headers={'User-Agent': 'Embellie-seismes (fond de carte, un seul passage)'}).json()
    terre = code(lignes(get(NE + 'ne_50m_land.geojson'), TOL))
    front = code(lignes(get(NE + 'ne_50m_admin_0_boundary_lines_land.geojson'), TOL))
    plaq = code(lignes(get(PB), 0.01))
    J = {'source': 'Natural Earth 1:50 m (domaine public) ; limites des plaques PB2002 (Bird, 2003), Hugo Ahlenius et Nordpil (ODC-By 1.0)',
         'unite': 0.01, 'terre': terre, 'frontieres': front, 'plaques': plaq}
    json.dump(J, open(SORTIE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('fond :', len(terre), 'contours de terres,', len(front), 'frontières,', len(plaq), 'limites de plaques,', os.path.getsize(SORTIE) // 1024, 'ko')


if __name__ == '__main__':
    main()
