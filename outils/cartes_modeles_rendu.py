"""Cartes modèles (essai) : à partir des champs AROME extraits (cartes_modeles_extrait.py), fabrique pour chaque échéance
- des fonds raster webp : pression (terre/mer + pluie de l'heure), géopotentiel 500 hPa (aplats), température 850 hPa (aplats) ;
- un json vectoriel : isobares (4 hPa), isohypses 500 hPa (4 dam), isothermes 850 (4 °C), centres A/D.
Les lignes et étiquettes sont dessinées par le navigateur (SVG) : nettes à toutes les tailles d'écran.
Usage : python outils/cartes_modeles_rendu.py <dossier des champs> <sortie>
Entrées fixes (versionnées, faites une fois par cartes_modeles_fond.py) : outils/cartes_modeles_terre.png, outils/cartes_modeles_relief_h.npz."""
import json, math, os, sys, time, datetime as dt, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, minimum_filter, maximum_filter, distance_transform_edt
from PIL import Image
import contourpy
from shapely.geometry import LineString
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); t0 = time.time(); RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
M = json.load(open(f'{SRC}/mesures.json')); GR, SS = M['grilles'], M['pas_sous_echantillonnage']
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8; W = 1620   # fenêtre et largeur de la carte : les mêmes que cartes_modeles_fond.py (site/img/modeles-fond.json)
SC = W / (LO1 - LO0); H = round((math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA1) / 2))) - math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA0) / 2)))) * SC)
TERRE = np.asarray(Image.open(f'{RAC}/outils/cartes_modeles_terre.png')).astype('f4') / 255; assert TERRE.shape == (H, W), TERRE.shape
HA = np.load(f'{RAC}/outils/cartes_modeles_relief_h.npz')['h'].astype('f4')   # relief du modèle AROME (m), 0,05°, même grille que la pression extraite
HA[HA > 9000] = 0
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
iy = lambda y: np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
LON = LO0 + (np.arange(W) + .5) / SC; LAT = iy(my(LA1) - (np.arange(H) + .5) / SC)
def axes(k):
    g = GR[k]; s = SS[k]; la = g['la0'] + (1 if g['jpos'] else -1) * g['dla'] * s * np.arange(math.ceil(g['nj'] / s)); lo = g['lo0'] + g['dlo'] * s * np.arange(math.ceil(g['ni'] / s)); return la, lo
def domaine(d):
    """Points hors du domaine utile d'AROME (coins du rectangle lat/lon) : manquants dans le GRIB, écrits 0 à l'extraction."""
    return d['z500'] == 0 if 'z500' in d else d['pmer'] == 0
def comble(Z, hors):
    """Remplit les points hors domaine avec la valeur valide la plus proche (évite que le lissage y fasse « couler » des zéros)."""
    Z = np.where(hors, np.nan, Z.astype('f4')); i = distance_transform_edt(np.isnan(Z), return_distances=False, return_indices=True); return Z[tuple(i)]
def vers_ecran(k, Z):
    """Rééchantillonne un champ de la grille du modèle sur les pixels de la carte (Mercator)."""
    la, lo = axes(k); r = (LAT - la[0]) / (la[1] - la[0]); c = (LON - lo[0]) / (lo[1] - lo[0]); R, C = np.meshgrid(r, c, indexing='ij')
    return map_coordinates(np.nan_to_num(Z.astype('f4'), nan=np.nanmean(Z)), [R, C], order=1, mode='nearest')
def rampe(stops):
    v = np.array([s[0] for s in stops], 'f4'); c = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], 'f4')
    return lambda x: np.stack([np.interp(x, v, c[:, i]) for i in range(3)], -1)
MER, SOL = np.array([9, 22, 33], 'f4'), np.array([27, 43, 56], 'f4')
PLUIE = rampe([(0.1, '#2F6FE0'), (0.5, '#3D8BFF'), (1, '#2FC3E8'), (2, '#3DDC97'), (4, '#F2DE4A'), (8, '#FF9A3C'), (16, '#FF4D4D'), (32, '#E040FB')])
Z5 = rampe([(500, '#2A1660'), (516, '#3A2E9C'), (528, '#2F5FC4'), (540, '#2E92D2'), (550, '#36BCC0'), (558, '#76CE96'), (566, '#E2D15C'), (574, '#F29A43'), (582, '#DE5A3C'), (594, '#9C2338')])
T8 = rampe([(-24, '#4A2377'), (-16, '#2F4FB0'), (-8, '#2D8FD0'), (-2, '#63C5D8'), (2, '#8ED7A0'), (8, '#E6D35A'), (14, '#F2953E'), (20, '#DC4B37'), (26, '#9E1E3A')])
def webp(a, nom, q=82): Image.fromarray(np.clip(a, 0, 255).round().astype('u1')).save(f'{OUT}/{nom}.webp', quality=q, method=6)
def relief_geo(rgb):   # la géographie reste lisible sous les aplats : mer un peu plus sombre
    return rgb * (0.90 + 0.10 * TERRE[..., None])
def lignes(k, Z, pas, sigma, base=0):
    """Isolignes en pixels de la carte, orientées pour que les étiquettes se lisent à l'endroit."""
    la, lo = axes(k); Z = gaussian_filter(comble(Z, HORS), sigma)
    if la[0] > la[-1]: la, Z, HORS2 = la[::-1], Z[::-1], HORS[::-1]
    else: HORS2 = HORS
    X, Y = (lo - LO0) * SC, (my(LA1) - my(la)) * SC; gen = contourpy.contour_generator(X, Y, np.ma.array(Z, mask=HORS2), line_type='Separate')
    Z = Z[~HORS2]
    out = []
    for v in np.arange(math.floor((Z.min() - base) / pas) * pas + base, Z.max() + pas, pas):
        for s in gen.lines(v):
            l = LineString(s).simplify(0.9)
            if l.length < 40: continue
            c = np.asarray(l.coords); ferme = np.hypot(*(c[0] - c[-1])) < 2
            if ferme:   # boucle : départ au point le plus à gauche, en montant, pour que la moitié haute se lise de gauche à droite
                c = c[:-1]; i = int(np.argmin(c[:, 0])); c = np.roll(c, -i, 0)
                if c[1, 1] > c[-1, 1]: c = np.r_[c[:1], c[1:][::-1]]
                c = np.r_[c, c[:1]]
            elif c[-1, 0] < c[0, 0]: c = c[::-1]
            out.append([round(float(v), 1), int(ferme), np.round(c).astype(int).ravel().tolist()])
    return out
def centres(k, P):
    """Anticyclones (A) et dépressions (D) : extremums nets de la pression lissée, à l'échelle synoptique (≈ 3° autour),
    creusés ou bombés d'au moins 3 hPa par rapport à leur voisinage ; au plus 3 de chaque, les plus marqués."""
    la, lo = axes(k); loin = minimum_filter(~HORS, size=25); Z = gaussian_filter(comble(P, HORS), 5); o = []
    s = SS[k]; RELIEF = gaussian_filter(HA[:P.shape[0], :P.shape[1]], 3)   # altitude moyenne à ±0,15°
    for typ, f in (('D', minimum_filter), ('A', maximum_filter)):
        m = (Z == f(Z, size=61, mode='nearest')) & loin; c = []
        for j, i in zip(*np.nonzero(m)):
            win = Z[max(0, j - 40):j + 41, max(0, i - 40):i + 41]; prof = (win.max() - Z[j, i]) if typ == 'D' else (Z[j, i] - win.min())
            x, y = (lo[i] - LO0) * SC, (my(LA1) - my(la[j])) * SC
            if RELIEF is not None and RELIEF[j, i] > 600: continue   # pression « ramenée au niveau de la mer » sous une montagne : centre artificiel
            if prof >= 3 and -10 < x < W + 10 and -10 < y < H + 10: c.append((prof, [typ, round(float(x)), round(float(y)), int(round(float(P[j, i])))]))
        g = []
        for _, v in sorted(c, key=lambda t: -t[0]):
            if len(g) < 3 and all(math.hypot(v[1] - u[1], v[2] - u[2]) > 120 for u in g): g.append(v)
        o += g
    return o
run = dt.datetime.fromisoformat(M['run'].replace('Z', '+00:00')); ech = []; poids = {}
for f in sorted(x for x in os.listdir(SRC) if x.startswith('h') and x.endswith('.npz')):
    h = int(f[1:3]); d = np.load(f'{SRC}/{f}'); J = {'h': h}; HORS = domaine(d)
    if 'pmer' in d:
        P = d['pmer'].astype('f4') / 100 + 1000   # hPa
        base = SOL * TERRE[..., None] + MER * (1 - TERRE[..., None])
        if 'pluie' in d:
            r = vers_ecran('pluie', d['pluie']); a = np.clip((r - .08) / .35, 0, 1)[..., None] * .92
            base = base * (1 - a) + PLUIE(np.clip(r, .1, 32)) * a
        elif 'vent' in d:
            v = vers_ecran('vent', d['vent']) * 3.6; a = np.clip((v - 30) / 60, 0, .55)[..., None]; base = base * (1 - a) + np.array([120, 170, 210], 'f4') * a
        webp(base, f'pmer_h{h:02d}'); J['isobares'] = lignes('pmer', P, 4, 3); J['centres'] = centres('pmer', P)
    if 'z500' in d:
        Z = d['z500'].astype('f4') / 10   # dam
        webp(relief_geo(Z5(gaussian_filter(vers_ecran('z500', Z), 1.5))), f'z500_h{h:02d}'); J['isohypses'] = lignes('z500', Z, 4, 2)
    if 't850' in d:
        T = d['t850'].astype('f4') / 100
        webp(relief_geo(T8(gaussian_filter(vers_ecran('t850', T), 1.5))), f't850_h{h:02d}'); J['iso0'] = [l for l in lignes('t850', T, 1000, 3) if l[0] == 0]   # isotherme 0 °C à 850 hPa
    V = []
    for kk, Z, f in (('pmer', P if 'pmer' in d else None, 10), ('z500', d['z500'].astype('f4') if 'z500' in d else None, 1), ('t850', d['t850'].astype('f4') / 100 if 't850' in d else None, 10)):
        la, lo = axes(kk); Zc = comble(Z, HORS) - (1000 if kk == 'pmer' else 0); lv = np.arange(LA1, LA0 - 1e-6, -.2); ov = np.arange(LO0, LO1 + 1e-6, .2)
        R, C = np.meshgrid((lv - la[0]) / (la[1] - la[0]), (ov - lo[0]) / (lo[1] - lo[0]), indexing='ij'); V.append(np.round(map_coordinates(Zc, [R, C], order=1, mode='nearest') * f).astype('<i2'))
    np.stack(V).tofile(f'{OUT}/valeurs_h{h:02d}.bin'); NV = V[0].shape
    J['valide'] = (run + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(J, open(f'{OUT}/lignes_h{h:02d}.json', 'w'), separators=(',', ':')); ech.append(h); print('h', h, round(time.time() - t0, 1), 's', flush=True)
for f in os.listdir(OUT): poids.setdefault(f.split('_')[0], 0); poids[f.split('_')[0]] += os.path.getsize(f'{OUT}/{f}')
json.dump({'modele': 'AROME 0,025°', 'run': M['run'], 'echeances': ech, 'W': W, 'H': H, 'fenetre': [LO0, LO1, LA0, LA1], 'valeurs': {'pas': .2, 'nlat': NV[0], 'nlon': NV[1], 'ordre': ['pmer (hPa-1000)x10', 'z500 m', 't850 °Cx10']}}, open(f'{OUT}/index.json', 'w'))
print('rendu', len(ech), 'échéances en', round(time.time() - t0, 1), 's ; poids (octets) :', poids)
