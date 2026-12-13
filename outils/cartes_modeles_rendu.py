"""Cartes des modèles : à partir des champs AROME extraits (cartes_modeles_extrait.py), fabrique pour chaque échéance
- un fond raster webp par carte (cumul de précipitations, pluie et neige de l'heure, température 2 m, rafales, nuages, limite pluie-neige,
  CAPE, pression, isotherme 0 °C, géopotentiel 500 hPa, température 850 hPa) ;
- un json vectoriel (lignes_hXX.json) : isobares (4 hPa), centres A/D, isohypses (4 dam), isothermes 0 °C (2 m et 850 hPa),
  courbes d'altitude du 0 °C et de la limite pluie-neige (500 m), flèches du vent à 10 m ;
- les valeurs au point de chaque carte (val_<carte>_hXX.bin, int16, grille de 0,25° sur la fenêtre) pour la lecture au survol.
Les lignes et étiquettes sont dessinées par le navigateur (SVG). Usage : python outils/cartes_modeles_rendu.py <dossier des champs> <sortie>
Entrées fixes (versionnées, faites une fois par cartes_modeles_fond.py) : outils/cartes_modeles_terre.png, outils/cartes_modeles_relief_h.npz."""
import json, math, os, sys, time, datetime as dt, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, minimum_filter, maximum_filter, distance_transform_edt
from PIL import Image
import contourpy
from shapely.geometry import LineString
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); t0 = time.time(); RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
M = json.load(open(f'{SRC}/mesures.json')); G = M['grilles']['0025']
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8; W = 1620   # fenêtre et largeur de la carte : les mêmes que cartes_modeles_fond.py (site/img/modeles-fond.json)
SC = W / (LO1 - LO0); H = round((math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA1) / 2))) - math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA0) / 2)))) * SC)
WI, HI = round(W * 2 / 3), round(H * 2 / 3)   # images : 2/3 de la carte vectorielle (≈ 1,4 pixel par maille AROME), agrandies par le navigateur
TERRE = np.asarray(Image.open(f'{RAC}/outils/cartes_modeles_terre.png').resize((WI, HI), Image.BOX)).astype('f4') / 255
HA = np.load(f'{RAC}/outils/cartes_modeles_relief_h.npz')['h'].astype('f4'); HA[HA > 9000] = 0   # relief du modèle AROME (m), 0,05°
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
iy = lambda y: np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
LON = LO0 + (np.arange(WI) + .5) / SC * W / WI; LAT = iy(my(LA1) - (np.arange(HI) + .5) / SC * H / HI)
def axes(Z):
    s = 1 if Z.shape == (G['nj'], G['ni']) else 2
    return G['la0'] + (1 if G['jpos'] else -1) * G['dla'] * s * np.arange(Z.shape[0]), G['lo0'] + G['dlo'] * s * np.arange(Z.shape[1])
def comble(Z, hors):
    """Remplit les points hors domaine avec la valeur valide la plus proche (évite que le lissage y fasse « couler » des zéros)."""
    Z = np.where(hors | ~np.isfinite(Z), np.nan, Z.astype('f4'))
    if not np.isnan(Z).any(): return Z
    i = distance_transform_edt(np.isnan(Z), return_distances=False, return_indices=True); return Z[tuple(i)]
def ech(Z):
    """Champ du modèle → pixels de la carte (Mercator), bilinéaire."""
    la, lo = axes(Z); R, C = np.meshgrid((LAT - la[0]) / (la[1] - la[0]), (LON - lo[0]) / (lo[1] - lo[0]), indexing='ij')
    return map_coordinates(np.nan_to_num(Z.astype('f4')), [R, C], order=1, mode='nearest')
def rampe(stops):
    v = np.array([s[0] for s in stops], 'f4'); c = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], 'f4')
    return lambda x: np.stack([np.interp(x, v, c[:, i]) for i in range(3)], -1)
# palettes (les mêmes valeurs que la légende de site/pages/modeles.js)
MER, SOL = np.array([9, 22, 33], 'f4'), np.array([27, 43, 56], 'f4'); FOND = SOL * TERRE[..., None] + MER * (1 - TERRE[..., None])
PL_H = rampe([(.1, '#2F6FE0'), (.5, '#3D8BFF'), (1, '#2FC3E8'), (2, '#3DDC97'), (4, '#F2DE4A'), (8, '#FF9A3C'), (16, '#FF4D4D'), (32, '#E040FB')])
NE_H = rampe([(.1, '#8F78E0'), (.5, '#B49CFF'), (1, '#D4C2FF'), (2, '#EDE4FF'), (4, '#FFFFFF')])
PL_C = rampe([(.5, '#1E4FB8'), (2, '#2F7DF0'), (5, '#2FC3E8'), (10, '#3DDC97'), (20, '#C8E04A'), (40, '#F2B23A'), (70, '#F0643C'), (100, '#D03B8C'), (150, '#9B3BD0')])
NE_C = rampe([(.5, '#7A62C8'), (2, '#9F86F0'), (5, '#C3ABFF'), (10, '#DCCBFF'), (20, '#F2EBFF'), (40, '#FFFFFF')])
GRE = rampe([(.1, '#C87A2E'), (1, '#F0A048'), (5, '#FFC977')]); VERG = np.array([255, 61, 127], 'f4')
T2 = rampe([(-20, '#3B1E73'), (-10, '#2F4FB0'), (-4, '#2D8FD0'), (0, '#7FD3E6'), (2, '#9ED9A6'), (8, '#D8D85C'), (14, '#F2B23A'), (20, '#F27A3A'), (28, '#D63A3A'), (36, '#8E1E4A'), (42, '#5A0F3A')])
RAF = rampe([(0, '#1E2E4A'), (20, '#24508F'), (40, '#2E92D2'), (60, '#3FC0A0'), (80, '#E2D15C'), (100, '#F29A43'), (120, '#E04A3A'), (150, '#A8234A'), (180, '#E040FB')])
ALT = rampe([(0, '#E8EEF8'), (300, '#B9C8F0'), (600, '#8EA6E8'), (1000, '#6E86D8'), (1500, '#5E9AC8'), (2000, '#6CB89A'), (2500, '#B8C860'), (3000, '#E2B04A'), (3500, '#E07A3A'), (4000, '#C04A4A')])
CAPE = rampe([(50, '#2D5A8C'), (200, '#3FC0A0'), (500, '#E2D15C'), (1000, '#F29A43'), (2000, '#E04A3A'), (3000, '#B0207A')])
Z5 = rampe([(500, '#2A1660'), (516, '#3A2E9C'), (528, '#2F5FC4'), (540, '#2E92D2'), (550, '#36BCC0'), (558, '#76CE96'), (566, '#E2D15C'), (574, '#F29A43'), (582, '#DE5A3C'), (594, '#9C2338')])
T8 = rampe([(-24, '#4A2377'), (-16, '#2F4FB0'), (-8, '#2D8FD0'), (-2, '#63C5D8'), (2, '#8ED7A0'), (8, '#E6D35A'), (14, '#F2953E'), (20, '#DC4B37'), (26, '#9E1E3A')])
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6])   # cm de neige par mm d'eau selon la température (table d'app.js)
def webp(a, nom, q=74): Image.fromarray(np.clip(a, 0, 255).round().astype('u1')).save(f'{OUT}/{nom}.webp', quality=q, method=6)
def aplat(rgb): return rgb * (0.90 + 0.10 * TERRE[..., None])   # mer un peu plus sombre sous les aplats
def sur(base, rgb, a): a = np.clip(a, 0, 1)[..., None]; return base * (1 - a) + rgb * a
def types(tot, parts, rampes, alpha):
    """Précipitations par type : couleur mélangée selon la part de chaque type, opacité selon la quantité totale."""
    tot = np.maximum(tot, 1e-6); rgb = sum(r(np.clip(tot, .1, None)) * (p / tot)[..., None] for p, r in zip(parts, rampes)); return rgb, alpha(tot)
def lignes(Z, hors, pas, sigma, base=0, garde=None):
    """Isolignes en pixels de la carte, orientées pour que les étiquettes se lisent à l'endroit."""
    la, lo = axes(Z); Z = gaussian_filter(comble(Z, hors), sigma); hs = hors
    if la[0] > la[-1]: la, Z, hs = la[::-1], Z[::-1], hs[::-1]
    gen = contourpy.contour_generator((lo - LO0) * SC, (my(LA1) - my(la)) * SC, np.ma.array(Z, mask=hs), line_type='Separate'); Zv = Z[~hs]; out = []
    for v in np.arange(math.floor((Zv.min() - base) / pas) * pas + base, Zv.max() + pas, pas):
        if garde and not garde(v): continue
        for s in gen.lines(v):
            l = LineString(s).simplify(0.9)
            if l.length < 40: continue
            c = np.asarray(l.coords); ferme = np.hypot(*(c[0] - c[-1])) < 2
            if ferme:
                c = c[:-1]; i = int(np.argmin(c[:, 0])); c = np.roll(c, -i, 0)
                if c[1, 1] > c[-1, 1]: c = np.r_[c[:1], c[1:][::-1]]
                c = np.r_[c, c[:1]]
            elif c[-1, 0] < c[0, 0]: c = c[::-1]
            out.append([round(float(v), 1), int(ferme), np.round(c).astype(int).ravel().tolist()])
    return out
def centres(P, hors):
    """Anticyclones (A) et dépressions (D) : extremums nets (≥ 3 hPa) de la pression lissée à l'échelle synoptique, hors relief > 600 m ; 3 de chaque au plus."""
    la, lo = axes(P); loin = minimum_filter(~hors, size=25); Z = gaussian_filter(comble(P, hors), 5); R = gaussian_filter(HA[:P.shape[0], :P.shape[1]], 3); o = []
    for typ, f in (('D', minimum_filter), ('A', maximum_filter)):
        m = (Z == f(Z, size=61, mode='nearest')) & loin; c = []
        for j, i in zip(*np.nonzero(m)):
            win = Z[max(0, j - 40):j + 41, max(0, i - 40):i + 41]; prof = (win.max() - Z[j, i]) if typ == 'D' else (Z[j, i] - win.min())
            x, y = (lo[i] - LO0) * SC, (my(LA1) - my(la[j])) * SC
            if R[j, i] > 600: continue
            if prof >= 3 and -10 < x < W + 10 and -10 < y < H + 10: c.append((prof, [typ, round(float(x)), round(float(y)), int(round(float(P[j, i])))]))
        g = []
        for _, v in sorted(c, key=lambda t: -t[0]):
            if len(g) < 3 and all(math.hypot(v[1] - u[1], v[2] - u[2]) > 120 for u in g): g.append(v)
        o += g
    return o
PAS_V = .25; LV, OV = np.arange(LA1, LA0 - 1e-6, -PAS_V), np.arange(LO0, LO1 + 1e-6, PAS_V)
def point(Z, hors):
    la, lo = axes(Z); R, C = np.meshgrid((LV - la[0]) / (la[1] - la[0]), (OV - lo[0]) / (lo[1] - lo[0]), indexing='ij')
    return map_coordinates(comble(Z, hors), [R, C], order=1, mode='nearest')
def valeurs(carte, h, champs):
    """champs : [(champ, masque, facteur)] → val_<carte>_hXX.bin (int16, champs à la suite)."""
    np.stack([np.round(np.clip(point(Z, m) * f, -32767, 32767)).astype('<i2') for Z, m, f in champs]).tofile(f'{OUT}/val_{carte}_h{h:02d}.bin')
def fleches(u, v, hors):
    """Vent à 10 m tous les 0,5° : [x, y, direction vers laquelle il souffle (° écran), km/h, ligne, colonne]."""
    o = []; la, lo = axes(u)
    for r, lat in enumerate(np.arange(LA1 - .25, LA0, -.5)):
        for c, lon in enumerate(np.arange(LO0 + .25, LO1, .5)):
            j, i = int(round((lat - la[0]) / (la[1] - la[0]))), int(round((lon - lo[0]) / (lo[1] - lo[0])))
            if hors[j, i]: continue
            uu, vv = float(u[j, i]), float(v[j, i]); o.append([round((lon - LO0) * SC), round(float(my(LA1) - my(lat)) * SC), round(math.degrees(math.atan2(-vv, uu))), round(math.hypot(uu, vv) * 3.6), r, c])
    return o

run = dt.datetime.fromisoformat(M['run'].replace('Z', '+00:00')); ECH, CARTES = [], set(); cm_av = None; sn_av = t2_av = None
for f in sorted(x for x in os.listdir(SRC) if x.startswith('h') and x.endswith('.npz')):
    h = int(f[1:3]); d = dict(np.load(f'{SRC}/{f}')); J = {'h': h, 'manque': []}
    H2 = d['pmer'] == 0 if 'pmer' in d else d['z500'] == 0               # hors domaine, grille 0,05°
    H1 = ~np.isfinite(d['ctp'].astype('f4')) if 'ctp' in d else np.zeros((G['nj'], G['ni']), bool)   # hors domaine, grille 0,025°
    f32 = lambda k: d[k].astype('f4')
    P = f32('pmer') / 100 + 1000; J['isobares'] = lignes(P, H2, 4, 3); J['centres'] = centres(P, H2)
    t2 = f32('t2') / 100 if 't2' in d else None
    # précipitations de l'heure (pluie, neige, grésil ; pluie par T 2 m <= 0 °C = risque de pluie verglaçante)
    if 'htp' in d:
        tp1, sn1, gr1 = (np.nan_to_num(f32(k)) for k in ('htp', 'hsn', 'hgr')); pl1 = np.clip(tp1 - sn1 - gr1, 0, None); vg1 = pl1 * (t2 <= 0); pl1 = pl1 - vg1
        E = [ech(x) for x in (pl1, sn1, gr1, vg1)]; tot = sum(E)
        rgb, a = types(tot, E, [PL_H, NE_H, GRE, lambda x: np.broadcast_to(VERG, x.shape + (3,))], lambda x: np.clip((x - .08) / .35, 0, 1) * .92)
        webp(sur(FOND, rgb, a), f'precip_h{h:02d}'); CARTES.add('precip')
        valeurs('precip', h, [(tp1, H1, 10), (sn1, H1, 10), (gr1, H1, 10), (vg1, H1, 10)])
        webp(sur(FOND, PL_H(np.clip(ech(tp1), .1, 32)), np.clip((ech(tp1) - .08) / .35, 0, 1) * .92), f'pmer_h{h:02d}')
        valeurs('pmer', h, [(P - 1000, H2, 10), (tp1, H1, 10)])
    else:
        J['manque'].append('precip'); webp(FOND, f'pmer_h{h:02d}'); webp(FOND, f'precip_h{h:02d}'); valeurs('pmer', h, [(P - 1000, H2, 10), (np.zeros_like(P), H2, 1)])
    CARTES.add('pmer')
    # cumul depuis le début du run, par type ; neige aussi en cm (table cm/mm selon la T 2 m, pas de 3 h)
    if 'ctp' in d:
        ct, cs, cg = (np.nan_to_num(f32(k)) for k in ('ctp', 'csn', 'cgr')); cp = np.clip(ct - cs - cg, 0, None)
        cm = np.zeros_like(cs) if cm_av is None else cm_av + np.clip(cs - sn_av, 0, None) * CMM((t2 + t2_av) / 2)
        cm_av, sn_av, t2_av = cm, cs, t2
        E = [ech(x) for x in (cp, cs, cg)]; tot = sum(E)
        rgb, a = types(tot, E, [PL_C, NE_C, GRE], lambda x: np.clip((x - .2) / 1.2, 0, 1) * .95)
        webp(sur(FOND, rgb, a), f'cumul_h{h:02d}'); CARTES.add('cumul')
        valeurs('cumul', h, [(ct, H1, 10), (cp, H1, 10), (cs, H1, 10), (cm, H1, 10), (cg, H1, 10)])
    else: J['manque'].append('cumul'); webp(FOND, f'cumul_h{h:02d}')
    # température à 2 m, isotherme 0 °C
    if t2 is not None:
        webp(aplat(T2(gaussian_filter(ech(comble(t2, H1)), .6))), f't2m_h{h:02d}'); CARTES.add('t2m')
        J['iso0_2m'] = [l for l in lignes(t2[::2, ::2], H2, 1000, 3) if l[0] == 0]; valeurs('t2m', h, [(t2, H1, 10)])   # 0 °C lissé : il suit le relief à grande échelle
    # rafales (max de l'heure) et flèches du vent
    if 'raf' in d:
        r = f32('raf') * 3.6; webp(aplat(RAF(gaussian_filter(ech(comble(r, H2)), 1))), f'rafales_h{h:02d}'); CARTES.add('rafales')
        u, v = f32('u'), f32('v'); json.dump(fleches(u, v, H2), open(f'{OUT}/vent_h{h:02d}.json', 'w'), separators=(',', ':')); dirn = (np.degrees(np.arctan2(-u, -v)) + 360) % 360
        valeurs('rafales', h, [(r, H2, 1), (np.hypot(u, v) * 3.6, H2, 1), (dirn, H2, 1)])
    else: J['manque'].append('rafales'); webp(FOND, f'rafales_h{h:02d}')
    # nuages bas / moyens / hauts
    if 'cl' in d:
        img = FOND.copy()
        for k, col, a in (('ch', '#B9A3E8', .55), ('cm', '#8DB4EA', .65), ('cl', '#EEF2F5', .85)):
            img = sur(img, np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], 'f4'), gaussian_filter(ech(f32(k)), 1.1) / 100 * a)
        webp(img, f'nuages_h{h:02d}'); CARTES.add('nuages'); valeurs('nuages', h, [(f32(k), H2, 1) for k in ('cl', 'cm', 'ch')])
    else: J['manque'].append('nuages'); webp(FOND, f'nuages_h{h:02d}')
    # limite pluie-neige (température humide 1 °C) + neige qui tombe dans l'heure ; altitude de l'isotherme 0 °C
    if 'lpn' in d:
        L = f32('lpn'); img = aplat(ALT(gaussian_filter(ech(comble(L, H2)), 1)))
        if 'hsn' in d: s1 = ech(np.nan_to_num(f32('hsn'))); img = sur(img, np.array([255, 255, 255], 'f4'), np.clip((s1 - .05) / .5, 0, 1) * .8)
        webp(img, f'neige_h{h:02d}'); CARTES.add('neige'); J['lpn'] = lignes(L, H2, 500, 2, garde=lambda v: v > 0)
        valeurs('neige', h, [(L, H2, 1), (f32('iso0'), H2, 1), (np.nan_to_num(f32('hsn')) if 'hsn' in d else np.zeros_like(t2), H1, 10)])
    if 'iso0' in d:
        I0 = f32('iso0'); webp(aplat(ALT(gaussian_filter(ech(comble(I0, H2)), 1))), f'iso0_h{h:02d}'); CARTES.add('iso0')
        J['iso0_l'] = lignes(I0, H2, 500, 2, garde=lambda v: v > 0); valeurs('iso0', h, [(I0, H2, 1)])
    # instabilité (CAPE)
    if 'cape' in d:
        c = np.nan_to_num(f32('cape')); ce = ech(c); webp(sur(FOND, CAPE(np.clip(ce, 50, 3000)), np.clip((ce - 50) / 250, 0, 1) * .9), f'orages_h{h:02d}'); CARTES.add('orages')
        valeurs('orages', h, [(c, H2, 1)])
    else: J['manque'].append('orages'); webp(FOND, f'orages_h{h:02d}')
    # altitude : géopotentiel 500 hPa, température 850 hPa
    if 'z500' in d:
        Z = f32('z500') / 10; webp(aplat(Z5(gaussian_filter(ech(comble(Z, H2)), 1.5))), f'z500_h{h:02d}'); J['isohypses'] = lignes(Z, H2, 4, 2); CARTES.add('z500')
        valeurs('z500', h, [(Z * 10, H2, 1), (P - 1000, H2, 10)])
    if 't850' in d:
        T = f32('t850') / 100; webp(aplat(T8(gaussian_filter(ech(comble(T, H2)), 1.5))), f't850_h{h:02d}'); J['iso0'] = [l for l in lignes(T, H2, 1000, 3) if l[0] == 0]; CARTES.add('t850')
        valeurs('t850', h, [(T, H2, 10), (P - 1000, H2, 10)])
    J['valide'] = (run + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(J, open(f'{OUT}/lignes_h{h:02d}.json', 'w'), separators=(',', ':')); ECH.append(h); print('h', h, round(time.time() - t0, 1), 's', flush=True)
poids = {}
for f in os.listdir(OUT): k = f.rsplit('_h', 1)[0]; poids[k] = poids.get(k, 0) + os.path.getsize(f'{OUT}/{f}')
json.dump({'modele': 'AROME 0,025°', 'run': M['run'], 'echeances': ECH, 'cartes': sorted(CARTES), 'W': W, 'H': H, 'image': [WI, HI], 'fenetre': [LO0, LO1, LA0, LA1],
           'valeurs': {'pas': PAS_V, 'nlat': len(LV), 'nlon': len(OV)}}, open(f'{OUT}/index.json', 'w'))
print('rendu', len(ECH), 'échéances en', round(time.time() - t0, 1), 's ; poids (Mo) :', {k: round(v / 1e6, 2) for k, v in sorted(poids.items())}, 'total', round(sum(poids.values()) / 1e6, 1), flush=True)
