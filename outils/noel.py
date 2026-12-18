"""Neige à Noël et au Nouvel An : chances de neige par commune et carte (France, Belgique, Suisse, Luxembourg), pour la page #noel d'Embellie.

Définition (affichée sur la page) : un Noël « blanc », c'est de la neige au sol le 25 décembre au matin (7 h),
OU au moins ~1 cm de neige qui tombe entre le 24 au soir (19 h) et la nuit du 25 au 26 (1 h). Même chose au Nouvel An (1er janvier).
Dans les champs des modèles, le seuil « neige au sol » monte avec l'altitude (seuil_sol), réglé sur les relevés des stations Météo-France.
Trois étapes, selon la distance à la date :
  1. climatologie (toujours calculée) : ERA5 (Copernicus / ECMWF, CC BY 4.0, copie ARCO de Google Cloud, sans clé),
     30 dernières années ; « D'habitude, X Noëls sur 30 ont été blancs ici » ; ramenée à l'altitude de chaque commune par une régression
     locale neige / altitude sur les mailles voisines (ERA5 = mailles de 25 km).
  2. ensemble (quand la date est à moins de 16 jours) : NOAA GEFS (31 scénarios, 0,5°, domaine public ; jusqu'à 35 jours pour le run de 0 h)
     et ECMWF ENS (51 scénarios, 0,25°, données ouvertes CC BY 4.0, jusqu'à 15 jours) ; chance = part des scénarios avec neige, ramenée à
     l'altitude de la commune (température corrigée de 6,5 °C/km) ; mélangée à la climatologie au-delà de 5 jours (poids de l'ensemble
     croissant à l'approche de la date), car un ensemble lointain est trop sûr de lui.
  3. détail (à moins de 5 jours) : la chance reste celle des 82 scénarios ; on y ajoute les centimètres et l'heure de la prévision
     du site (AROME / ARPEGE / IFS mélangés, branche donnees-essai) pour chaque commune.
Sortie (NOEL_SORTIE, défaut sortie_noel) : jour.json, cartes .webp, v.json (valeurs par commune), h/<dép>.json (évolution jour après jour),
cache/ (climatologie calculée une fois, historique).
Variables : NOEL_MAINTENANT (AAAA-MM-JJTHH:MMZ, pour rejouer un jour passé), NOEL_DECALAGE (jours : simule une date de Noël plus proche,
pour les maquettes), NOEL_RUNS (liste de runs AAAAMMJJHH à rejouer dans l'ordre, pour remplir l'historique), NOEL_SANS_ECMWF=1."""
import base64, datetime as dt, io, json, math, os, re, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

UTC = dt.timezone.utc
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
SORTIE = os.environ.get('NOEL_SORTIE', 'sortie_noel'); CACHE = os.path.join(SORTIE, 'cache')
os.makedirs(CACHE, exist_ok=True); os.makedirs(os.path.join(SORTIE, 'h'), exist_ok=True)
DECALAGE = int(os.environ.get('NOEL_DECALAGE', '0') or 0)
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-noel (github.com/raphaelrezvanpour/meteo)'
ad = requests.adapters.HTTPAdapter(pool_connections=64, pool_maxsize=64); SES.mount('https://', ad)
def get(url, essais=8, timeout=120, **k):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout, **k)
            if r.status_code in (200, 206): return r
            err = f'HTTP {r.status_code}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:200]
        time.sleep(2 * (i + 1) + (np.random.rand() * 4 if err == 'HTTP 503' else 0))   # 503 : S3 demande de ralentir
    raise RuntimeError(f'{url[:160]} : {err}')
def existe(url):
    try: return SES.head(url, timeout=30).status_code == 200
    except Exception: return False

# ---------------------------------------------------------------- grille de la carte (Mercator, 100 px par degré de longitude)
K, LON0, LON1, LATN, LATS = 100, -5.5, 10.7, 51.65, 41.25
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
iy = lambda m: np.degrees(2 * np.arctan(np.exp(np.radians(m))) - np.pi / 2)
GW, GH = int(round((LON1 - LON0) * K)), int(round((my(LATN) - my(LATS)) * K))
GLO = LON0 + (np.arange(GW) + .5) / K
GLA = iy(my(LATN) - (np.arange(GH) + .5) / K)

# ---------------------------------------------------------------- points : communes françaises, villes et stations voisines
COM = json.load(open('site/communes.json'))          # [nom, insee, dép, lat, lon, population, altitude]
ST3 = json.load(open('site/st/stations3d.json'))
# Belgique, Suisse, Luxembourg : villes et stations (coordonnées du centre ; altitude None = lue sur le relief)
ETR = [
 # Belgique
 ('Bruxelles', 'BE', 50.8467, 4.3525, 60), ('Anvers', 'BE', 51.2194, 4.4025, 10), ('Gand', 'BE', 51.0543, 3.7174, 10), ('Charleroi', 'BE', 50.4108, 4.4446, 130),
 ('Liège', 'BE', 50.6326, 5.5797, 70), ('Bruges', 'BE', 51.2093, 3.2247, 10), ('Namur', 'BE', 50.4674, 4.8720, 90), ('Louvain', 'BE', 50.8798, 4.7005, 25),
 ('Mons', 'BE', 50.4542, 3.9567, 50), ('Ostende', 'BE', 51.2154, 2.9286, 5), ('Tournai', 'BE', 50.6056, 3.3878, 30), ('Wavre', 'BE', 50.7172, 4.6014, 60),
 ('Louvain-la-Neuve', 'BE', 50.6681, 4.6118, 150), ('Arlon', 'BE', 49.6833, 5.8167, 400), ('Bastogne', 'BE', 50.0000, 5.7167, 510), ('Spa', 'BE', 50.4924, 5.8650, 250),
 ('Malmedy', 'BE', 50.4258, 6.0275, 340), ('Verviers', 'BE', 50.5891, 5.8623, 160), ('Dinant', 'BE', 50.2606, 4.9122, 100), ('Bouillon', 'BE', 49.7936, 5.0675, 220),
 ('Saint-Hubert', 'BE', 50.0264, 5.3742, 430), ('Marche-en-Famenne', 'BE', 50.2268, 5.3443, 220), ('Hasselt', 'BE', 50.9307, 5.3378, 40), ('Botrange', 'BE', 50.5014, 6.0928, 690),
 ('Eupen', 'BE', 50.6285, 6.0360, 260), ('Virton', 'BE', 49.5675, 5.5326, 220), ('Chimay', 'BE', 50.0484, 4.3168, 220), ('Libramont', 'BE', 49.9206, 5.3794, 480),
 ('Vielsalm', 'BE', 50.2847, 5.9156, 400), ('La Roche-en-Ardenne', 'BE', 50.1833, 5.5750, 230),
 # Suisse
 ('Genève', 'CH', 46.2044, 6.1432, 375), ('Lausanne', 'CH', 46.5197, 6.6323, 495), ('Neuchâtel', 'CH', 46.9900, 6.9293, 430), ('Fribourg', 'CH', 46.8065, 7.1620, 580),
 ('Sion', 'CH', 46.2331, 7.3606, 500), ('Delémont', 'CH', 47.3649, 7.3445, 435), ('La Chaux-de-Fonds', 'CH', 47.1035, 6.8328, 1000), ('Le Locle', 'CH', 47.0560, 6.7490, 925),
 ('Montreux', 'CH', 46.4312, 6.9107, 400), ('Vevey', 'CH', 46.4628, 6.8419, 385), ('Yverdon-les-Bains', 'CH', 46.7785, 6.6411, 435), ('Nyon', 'CH', 46.3832, 6.2396, 410),
 ('Martigny', 'CH', 46.1028, 7.0727, 470), ('Monthey', 'CH', 46.2549, 6.9542, 420), ('Bulle', 'CH', 46.6193, 7.0570, 770), ('Sierre', 'CH', 46.2919, 7.5356, 535),
 ('Porrentruy', 'CH', 47.4155, 7.0755, 425), ('Berne', 'CH', 46.9480, 7.4474, 540), ('Bienne', 'CH', 47.1368, 7.2468, 435), ('Bâle', 'CH', 47.5596, 7.5886, 260),
 ('Zurich', 'CH', 47.3769, 8.5417, 410), ('Lucerne', 'CH', 47.0502, 8.3093, 435), ('Lugano', 'CH', 46.0037, 8.9511, 275), ('Coire', 'CH', 46.8508, 9.5320, 595),
 ('Saint-Gall', 'CH', 47.4245, 9.3767, 670), ('Sainte-Croix', 'CH', 46.8226, 6.5025, 1070), ('Le Brassus', 'CH', 46.5833, 6.2167, 1025), ('Château-d’Œx', 'CH', 46.4747, 7.1323, 960),
 ('Verbier', 'CH', 46.0964, 7.2286, 1500), ('Zermatt', 'CH', 46.0207, 7.7491, 1610), ('Crans-Montana', 'CH', 46.3094, 7.4805, 1500), ('Villars-sur-Ollon', 'CH', 46.2989, 7.0558, 1250),
 ('Leysin', 'CH', 46.3416, 7.0119, 1260), ('Les Diablerets', 'CH', 46.3500, 7.1597, 1150), ('Champéry', 'CH', 46.1776, 6.8700, 1050), ('Nendaz', 'CH', 46.1870, 7.2930, 1365),
 ('Saas-Fee', 'CH', 46.1081, 7.9277, 1800), ('Grindelwald', 'CH', 46.6242, 8.0414, 1035), ('Gstaad', 'CH', 46.4747, 7.2861, 1050), ('Davos', 'CH', 46.8027, 9.8360, 1560),
 ('Saint-Moritz', 'CH', 46.4908, 9.8355, 1820), ('Engelberg', 'CH', 46.8211, 8.4013, 1000), ('Andermatt', 'CH', 46.6356, 8.5939, 1440), ('Grimentz', 'CH', 46.1797, 7.5750, 1570),
 # Luxembourg
 ('Luxembourg', 'LU', 49.6116, 6.1319, 300), ('Esch-sur-Alzette', 'LU', 49.4958, 5.9806, 300), ('Differdange', 'LU', 49.5242, 5.8914, 320), ('Dudelange', 'LU', 49.4806, 6.0875, 280),
 ('Ettelbruck', 'LU', 49.8475, 6.1042, 200), ('Diekirch', 'LU', 49.8686, 6.1594, 200), ('Wiltz', 'LU', 49.9661, 5.9325, 320), ('Clervaux', 'LU', 50.0547, 6.0314, 360),
 ('Echternach', 'LU', 49.8117, 6.4214, 170), ('Vianden', 'LU', 49.9350, 6.2083, 230), ('Troisvierges', 'LU', 50.1208, 6.0003, 440),
]
def slug(s):
    import unicodedata
    return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')
NC = len(COM)
PNOM = [c[0] for c in COM] + [e[0] for e in ETR] + [s['n'] for s in ST3]
PLA = np.array([c[3] for c in COM] + [e[2] for e in ETR] + [s['la'] for s in ST3], 'f8')
PLO = np.array([c[4] for c in COM] + [e[3] for e in ETR] + [s['lo'] for s in ST3], 'f8')
PZ = np.array([(c[6] if len(c) > 6 and c[6] is not None else np.nan) for c in COM] + [(e[4] if e[4] is not None else np.nan) for e in ETR] + [s['b'] for s in ST3], 'f8')
VERIF = json.load(open(os.environ['NOEL_POINTS_VERIF'])) if os.environ.get('NOEL_POINTS_VERIF') else []   # [[nom, lat, lon, alt], ...]
if VERIF:
    PNOM += [v[0] for v in VERIF]; PLA = np.r_[PLA, [v[1] for v in VERIF]]; PLO = np.r_[PLO, [v[2] for v in VERIF]]; PZ = np.r_[PZ, [v[3] for v in VERIF]]
NP = len(PLA); NE, NS = len(ETR), len(ST3)
log(f'{NC} communes, {NE} villes voisines, {NS} stations ; carte {GW} x {GH}')

# ---------------------------------------------------------------- relief de la carte (Terrain Tiles, AWS, zoom 8) : une fois, en cache
def relief():
    f = os.path.join(CACHE, 'relief.npz')
    if os.path.exists(f):
        z = np.load(f)['e']
        if z.shape == (GH, GW): return z.astype('f4')
    Z = 8; N = 2 ** Z
    tx = lambda lo: (lo + 180) / 360 * N
    ty = lambda la: (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N
    x0, x1, y0, y1 = int(tx(LON0)), int(tx(LON1)), int(ty(LATN)), int(ty(LATS))
    M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), 'f4')
    def tu(xy):
        x, y = xy; a = np.asarray(Image.open(io.BytesIO(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png').content)).convert('RGB'), 'f4')
        M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    with ThreadPoolExecutor(16) as ex: list(ex.map(tu, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))
    ox, oy = (tx(LON0) - x0) * 256, (ty(LATN) - y0) * 256; ex_ = (tx(LON1) - tx(LON0)) * 256 / GW
    im = Image.fromarray(M).transform((GW, GH), Image.AFFINE, (ex_, 0, ox, 0, ex_, oy), resample=Image.BILINEAR)
    e = np.asarray(im, 'f4').copy(); e[e < -50] = -50
    np.savez_compressed(f, e=np.round(e).astype('i2')); log('relief : tuiles', (x1 - x0 + 1) * (y1 - y0 + 1))
    return e
GZ = relief()
GMER = GZ <= 0.5
# altitude manquante d'un point : celle de la carte
ix = np.clip(((PLO - LON0) * K).astype(int), 0, GW - 1); iy_ = np.clip(((my(LATN) - my(PLA)) * K).astype(int), 0, GH - 1)
PZ = np.where(np.isfinite(PZ), PZ, np.maximum(GZ[iy_, ix], 0))
SSG_, SSP_ = None, None   # seuils au sol des scénarios, calculés après la définition de seuil_sol

# ---------------------------------------------------------------- dates
def maintenant():
    s = os.environ.get('NOEL_MAINTENANT')
    return dt.datetime.fromisoformat(s.replace('Z', '+00:00')) if s else dt.datetime.now(UTC)
def saison(now):
    y = now.year if now.month >= 7 else now.year - 1
    return y
def evenements(now, dec=DECALAGE):
    """dates (UTC) de chaque évènement : matin (sol), début et fin de la fenêtre de chute ; dec : décalage en jours (simulation)."""
    y = saison(now); d = dt.timedelta(days=dec)
    E = {}
    for k, nom, jour in (('noel', 'Noël', dt.datetime(y, 12, 25, tzinfo=UTC)), ('nouvelan', 'Nouvel An', dt.datetime(y + 1, 1, 1, tzinfo=UTC))):
        j = jour - d
        E[k] = dict(nom=nom, jour=j, matin=j + dt.timedelta(hours=6), deb=j - dt.timedelta(hours=6), fin=j + dt.timedelta(hours=24))
    return E

# ---------------------------------------------------------------- outils de calcul
def NEI(t): return np.clip((2.5 - t) / 3, 0, 1)           # part de neige selon la température (comme le site)
def CMM(t):                                               # cm de neige par mm d'eau (comme le site)
    return np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6])
class Source:
    """grille régulière (lat décroissante) restreinte à la zone : coordonnées fractionnaires des cibles (carte et points)."""
    def __init__(s, la0, lo0, dla, dlo, ny, nx):
        s.la0, s.lo0, s.dla, s.dlo, s.ny, s.nx = la0, lo0, dla, dlo, ny, nx
        gy, gx = s.idx(GLA, GLO)
        s.g = (np.repeat(gy[:, None], GW, 1), np.repeat(gx[None, :], GH, 0))
        s.p = s.idx(PLA, PLO)
    def idx(s, la, lo): return (s.la0 - la) / s.dla, (lo - s.lo0) / s.dlo
    def grille(s, v): return ndimage.map_coordinates(v, s.g, order=1, mode='nearest')
    def points(s, v): return ndimage.map_coordinates(v, s.p, order=1, mode='nearest')
# zone extraite des champs mondiaux
ZN, ZS, ZO, ZE = 54.0, 39.0, -9.0, 14.0
def zone(v, la_first, lo_first, dla, dlo):
    """v : champ mondial (lat de la_first vers le sud par pas dla, lon de lo_first vers l'est par pas dlo) -> (sous-champ, Source)."""
    ny = int(round((ZN - ZS) / dla)) + 1; r0 = int(round((la_first - ZN) / dla))
    nx = int(round((ZE - ZO) / dlo)) + 1; c0 = int(round(((ZO - lo_first) % 360) / dlo)); W = v.shape[1]
    cols = (c0 + np.arange(nx)) % W
    return v[r0:r0 + ny][:, cols]

# ================================================================ 1. climatologie ERA5 (ARCO, Google Cloud)
ARCO = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3'
H1900 = dt.datetime(1900, 1, 1, tzinfo=UTC)
def era5(var, t):
    import numcodecs
    i = int((t - H1900).total_seconds() // 3600)
    b = get(f'{ARCO}/{var}/{i}.0.0', timeout=180).content
    a = np.frombuffer(numcodecs.Blosc().decode(b), '<f4').reshape(721, 1440)
    return zone(a, 90.0, 0.0, .25, .25)
SE5 = Source(ZN, ZO, .25, .25, int((ZN - ZS) / .25) + 1, int((ZE - ZO) / .25) + 1)
CLIM_V = 5
VE = {}
# Seuils de « neige » dans les champs des modèles, selon l'altitude. Réglés sur 353 stations Météo-France qui mesurent la neige
# (25 décembre 1996-2025, outils/noel_verif.py) : ERA5 garde trop de neige au sol en moyenne montagne ; avec 1 cm partout, il voyait
# 8 Noëls blancs sur 30 entre 300 et 600 m au lieu de 5, et 16 au lieu de 9 entre 600 et 1000 m. Avec ces seuils, l'écart tombe à ~1 Noël.
def seuil_sol(z): return np.clip(1 + np.asarray(z, 'f4') / 100, 1, 12)     # cm au sol (1 cm en plaine, 7 cm à 600 m, 11 cm à 1000 m)
def seuil_chute(z): return np.clip(1 + np.asarray(z, 'f4') / 1000, 1, 2)   # mm d'eau tombés (≈ 1 à 2 cm de neige)
ANS_CLIM = 30   # « d'habitude » : les 30 dernières années disponibles
NIV = np.arange(0, 4201, 200.0)   # paliers d'altitude (m)
def regression(Y, W, Zc, sig=(1.2, 1.7), sz=250.0):
    """Y estimé à chaque palier d'altitude L, sur la grille ERA5 : régression locale (pondérée par la distance, noyau gaussien de ~33 km,
    ET par l'écart d'altitude au palier, noyau de 250 m) de Y sur l'altitude, pente >= 0. Pas d'extrapolation linéaire lointaine :
    un palier sans maille voisine d'altitude proche reprend la valeur du palier le plus proche qui en a (prudent).
    Renvoie un tableau (paliers, lat, lon) à interpoler en 3D à l'altitude de chaque cible."""
    g = lambda a: ndimage.gaussian_filter(a, sig, mode='nearest', truncate=3)
    tot = g(W); R = np.full((len(NIV),) + Y.shape, np.nan, 'f4')
    for k, L in enumerate(NIV):
        w = W * np.exp(-(Zc - L) ** 2 / (2 * sz * sz)); dz = (Zc - L) / 1000
        S0, S1, S2, Sy, S1y = g(w), g(w * dz), g(w * dz * dz), g(w * Y), g(w * dz * Y)
        den = S0 * S2 - S1 * S1
        b = np.clip((S0 * S1y - S1 * Sy) / (den + 1e-3 * S0 * S0 + 1e-12), 0, None)
        a = (Sy - b * S1) / np.maximum(S0, 1e-12)
        R[k] = np.where(S0 / tot > .03, np.maximum(a, 0), np.nan)
    # paliers sans appui : valeur du palier voisin qui en a (vers le haut puis vers le bas)
    for k in range(1, len(NIV)): R[k] = np.where(np.isnan(R[k]), R[k - 1], R[k])
    for k in range(len(NIV) - 2, -1, -1): R[k] = np.where(np.isnan(R[k]), R[k + 1], R[k])
    return np.nan_to_num(R)
def estime(R, src, z, ou):
    c = src.g if ou == 'g' else src.p
    zl = np.clip(np.asarray(z, 'f4') / (NIV[1] - NIV[0]), 0, len(NIV) - 1)
    return ndimage.map_coordinates(R, (zl.ravel(), c[0].ravel(), c[1].ravel()), order=1, mode='nearest').reshape(np.shape(z))
def doux(v, t=1.0): return np.clip((v - t + .5) / 1.0, 0, 1)   # seuil adouci (t ± 0,5) : évite les bords en marches d'escalier
def climatologie(E, now):
    f = os.path.join(CACHE, 'clim.npz'); meta = os.path.join(CACHE, 'clim.json')
    if os.path.exists(f) and os.path.exists(meta):
        m = json.load(open(meta))
        if m.get('v') == CLIM_V and m.get('np') == NP and m.get('saison') == saison(now):
            z = np.load(f); return {k: z[k] for k in z.files}, m
    log('climatologie ERA5 : calcul')
    z0 = era5('geopotential_at_surface', dt.datetime(2000, 1, 1, tzinfo=UTC)) / 9.80665
    lsm = era5('land_sea_mask', dt.datetime(2000, 1, 1, tzinfo=UTC))
    W = np.clip((lsm - .2) / .6, 0.02, 1)
    # dernière année disponible : décembre déjà dans ERA5 (ERA5T a ~5 jours de retard)
    an1 = saison(now) - 1
    ans = list(range(an1 - 44, an1 + 1))       # 45 hivers : les 30 derniers pour « d'habitude », tous pour le dernier Noël blanc
    out, info = {}, {'v': CLIM_V, 'np': NP, 'saison': saison(now), 'dec': DECALAGE, 'ans': ans, 'ans_clim': ans[-ANS_CLIM:]}
    for k in ('noel', 'nouvelan'):
        taches = []
        for y in ans:
            e = evenements(dt.datetime(y, 12, 1, tzinfo=UTC), 0)[k]
            taches.append((y, 'snow_depth', e['matin'])); taches.append((y, 'snow_density', e['matin']))
            t = e['deb'] + dt.timedelta(hours=1)   # cumuls horaires : l'heure qui finit à t
            while t <= e['fin']: taches.append((y, 'snowfall', t)); t += dt.timedelta(hours=1)
        R = {}
        def un(x):
            y, var, t = x
            for i in range(3):
                try: return x, era5(var, t)
                except Exception as er: err = er; time.sleep(3)
            raise err
        with ThreadPoolExecutor(48) as ex:
            for (y, var, t), a in ex.map(un, taches):
                if var == 'snowfall': R[(y, 'sf')] = R.get((y, 'sf'), 0) + np.nan_to_num(a) * 1000   # mm d'eau
                else: R[(y, var)] = np.nan_to_num(a)
        log(f'climatologie {k} : {len(taches)} champs ERA5 lus')
        sol_g, chute_g, sol_p, chute_p, cm_p = [], [], [], [], []; SSG, SCG = seuil_sol(np.maximum(GZ, 0)), seuil_chute(np.maximum(GZ, 0))
        for y in ans:
            d = R[(y, 'snow_depth')] * 1000 / np.maximum(R[(y, 'snow_density')], 50) * 100   # cm
            sf = R[(y, 'sf')]
            md, ms = regression(d, W, z0), regression(sf, W, z0)
            dp, sp = estime(md, SE5, PZ, 'p'), estime(ms, SE5, PZ, 'p')
            if y in ans[-ANS_CLIM:]:
                dg, sg = estime(md, SE5, GZ, 'g'), estime(ms, SE5, GZ, 'g')
                sol_g.append(doux(dg, SSG).astype('f2')); chute_g.append(doux(sg, SCG).astype('f2'))
            sol_p.append(dp >= seuil_sol(PZ)); chute_p.append(sp >= seuil_chute(PZ)); cm_p.append(dp)
            if VERIF: VE.setdefault(k, []).append((dp[-len(VERIF):], sp[-len(VERIF):]))
        n = ANS_CLIM
        sg_, cg_ = np.array(sol_g, 'f4'), np.array(chute_g, 'f4')
        out[k + '_g'] = np.round(np.maximum(sg_, cg_).sum(0) / n * 200).astype('u1')   # part des années blanches (0-200 = 0-100 %), carte
        out[k + '_gsol'] = np.round(sg_.sum(0) / n * 200).astype('u1')
        del sg_, cg_, sol_g, chute_g
        bits = lambda B: np.packbits(np.array(B).T, axis=1)                    # années (45) en bits, par point
        out[k + '_pb'] = bits(np.array(sol_p) | np.array(chute_p)); out[k + '_ps'] = bits(sol_p); out[k + '_pc'] = bits(chute_p)
        out[k + '_pcm'] = np.median(np.array(cm_p)[-n:], 0).astype('f4')
    out['z0'] = z0.astype('f4')
    if VERIF: np.savez_compressed(os.path.join(CACHE, 'verif_est.npz'), ans=np.array(ans), **{f'{k}_{q}': np.array([x[j] for x in V_]) for k, V_ in VE.items() for j, q in ((0, 'sol'), (1, 'chute'))})
    np.savez_compressed(f, **out); json.dump(info, open(meta, 'w'))
    return out, info
def annees(bits, ans, i):
    b = np.unpackbits(bits[i])[:len(ans)]
    return [a for a, x in zip(ans, b) if x]

# ================================================================ 2. ensembles : GEFS (NOAA) et ECMWF ENS
def idx_morceaux(url, voulu):
    """index NOAA (.idx) -> champs demandés {nom: fonction(ligne) -> bool}, par requêtes partielles."""
    import eccodes as ec
    L = get(url + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in L]; o = {}
    for nom, f in voulu.items():
        i = next((i for i, l in enumerate(L) if f(l)), None)
        if i is None: continue
        a, b = off[i], (off[i + 1] - 1 if i + 1 < len(off) else '')
        q = get(url, headers={'Range': f'bytes={a}-{b}'})
        g = ec.codes_new_from_message(q.content); v = ec.codes_get_values(g).reshape(ec.codes_get(g, 'Nj'), ec.codes_get(g, 'Ni'))
        mv = ec.codes_get(g, 'missingValue'); ec.codes_release(g)
        v = np.where((v == mv) | (np.abs(v) > 1e6), np.nan, v)   # valeurs manquantes (neige sur la mer…) : rien
        o[nom] = np.nan_to_num(v)
    return o
GB = 'https://noaa-gefs-pds.s3.amazonaws.com'
SGE = Source(ZN, ZO, .5, .5, int((ZN - ZS) / .5) + 1, int((ZE - ZO) / .5) + 1)
def cycle_gefs(e, now):
    """dernier run GEFS publié qui couvre la fenêtre : (date du run, membres)."""
    for i in range(0, 12):
        r = (now - dt.timedelta(hours=5 + 6 * i)).replace(minute=0, second=0, microsecond=0); r = r.replace(hour=r.hour // 6 * 6)
        f = int((e['fin'] - r).total_seconds() // 3600)
        if f < 6: return None, None
        lim = 840 if r.hour == 0 else 384
        if f > lim: continue
        u = lambda m: f'{GB}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/{m}.t{r:%H}z.pgrb2a.0p50.f{f:03d}'
        if existe(u('gep30') + '.idx'):
            M = [f'gep{k:02d}' for k in range(1, 31)] + (['gec00'] if f <= 384 else [])
            return r, M
    return None, None
def gefs(e, now, oro_cache={}):
    r, M = cycle_gefs(e, now)
    if not r: log('GEFS : pas de run qui couvre', e['nom']); return None
    pas = []; t = e['deb'] + dt.timedelta(hours=6)
    while t <= e['fin']: pas.append(int((t - r).total_seconds() // 3600)); t += dt.timedelta(hours=6)
    fm = int((e['matin'] - r).total_seconds() // 3600)
    u = lambda m, f, b='a': f'{GB}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2{b}p5/{m}.t{r:%H}z.pgrb2{b}.0p50.f{f:03d}'
    if 'z' not in oro_cache:
        o = idx_morceaux(u('gep01', pas[0], 'b'), {'z': lambda l: ':HGT:surface:' in l}); oro_cache['z'] = zone(o['z'], 90, 0, .5, .5)
    V = {'p': lambda l: ':APCP:surface:' in l, 'cs': lambda l: ':CSNOW:surface:' in l, 't': lambda l: ':TMP:2 m above ground:' in l}
    def un(x):
        m, f = x
        v = dict(V);
        if f == fm: v['d'] = lambda l: ':SNOD:surface:' in l
        try: o = idx_morceaux(u(m, f), v)
        except Exception as er: log('GEFS', m, f, str(er)[-90:]); return x, None
        return x, {k: zone(a, 90, 0, .5, .5) for k, a in o.items()}
    T = [(m, f) for m in M for f in pas]
    with ThreadPoolExecutor(24) as ex: R = dict(ex.map(un, T))
    mem = []
    for m in M:
        if any(R.get((m, f)) is None for f in pas): continue
        per = [dict(p=np.clip(R[(m, f)]['p'], 0, None), s=np.clip(R[(m, f)]['p'], 0, None) * np.clip(R[(m, f)].get('cs', 0), 0, 1), t=R[(m, f)]['t'] - 273.15) for f in pas]
        d = R[(m, fm)].get('d');
        if d is None: continue
        mem.append(dict(per=per, d=np.clip(d, 0, None) * 100))       # m -> cm
    log(f'GEFS {r:%Y-%m-%d %H} UTC pour {e["nom"]} : {len(mem)} membres, échéances {pas[0]}-{pas[-1]} h')
    return dict(nom='NOAA GEFS', run=r, src=SGE, z=oro_cache['z'], mem=mem) if mem else None

EB = 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com'
def cycle_ecmwf(e, now):
    for i in range(0, 8):
        r = (now - dt.timedelta(hours=8 + 12 * i)).replace(minute=0, second=0, microsecond=0); r = r.replace(hour=r.hour // 12 * 12)
        f = int((e['fin'] - r).total_seconds() // 3600)
        if f < 6: return None
        if f > 360: return None
        if existe(f'{EB}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/enfo/{r:%Y%m%d%H}0000-{f}h-enfo-ef.index'): return r
    return None
def ecmwf(e, now, z0):
    if os.environ.get('NOEL_SANS_ECMWF'): return None
    r = cycle_ecmwf(e, now)
    if not r: log('ECMWF ENS : pas de run qui couvre', e['nom']); return None
    import eccodes as ec
    pas = []; t = e['deb']
    while t <= e['fin']: pas.append(int((t - r).total_seconds() // 3600)); t += dt.timedelta(hours=6)
    fm = int((e['matin'] - r).total_seconds() // 3600)
    U = lambda f, b=EB: f'{b}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/enfo/{r:%Y%m%d%H}0000-{f}h-enfo-ef'
    def get2(f, ext, **k):   # copie AWS d'abord ; si elle sature (503), le serveur d'ECMWF (qui garde ~4 jours)
        try: return get(U(f) + ext, **k)
        except RuntimeError:
            return get(U(f, 'https://data.ecmwf.int/forecasts') + ext, essais=4, **k)
    IX = {}
    def lit_index(f):
        L = [json.loads(l) for l in get2(f, '.index').text.splitlines()]
        return f, {(x['param'], int(x.get('number', 0) or 0) if x.get('type') == 'pf' else 0): (x['_offset'], x['_length']) for x in L if x.get('levtype') == 'sfc'}
    with ThreadPoolExecutor(2) as ex: IX = dict(ex.map(lit_index, sorted(set(pas + [fm]))))
    nums = sorted({n for (p, n) in IX[pas[-1]] if p == 'tp'})
    T = []
    for n in nums:
        for f in pas: T += [(n, f, 'tp'), (n, f, 'sf'), (n, f, '2t')]
        T += [(n, fm, 'sd'), (n, fm, 'rsn')]
    def un(x):
        n, f, p = x
        o = IX[f].get((p, n))
        if not o: return x, None
        try:
            q = get2(f, '.grib2', headers={'Range': f'bytes={o[0]}-{o[0] + o[1] - 1}'})
            g = ec.codes_new_from_message(q.content)
            v = ec.codes_get_values(g).reshape(ec.codes_get(g, 'Nj'), ec.codes_get(g, 'Ni')); la0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'); lo0 = ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
            mv = ec.codes_get(g, 'missingValue'); ec.codes_release(g)
            v = np.nan_to_num(np.where((v == mv) | (np.abs(v) > 1e6), np.nan, v))
            return x, zone(v, la0, lo0, .25, .25)
        except Exception as er: log('ECMWF', x, str(er)[-90:]); return x, None
    with ThreadPoolExecutor(8) as ex: R = dict(ex.map(un, T))   # S3 d'ECMWF répond 503 au-delà
    mem = []
    for n in nums:
        try:
            per = []
            for a, b in zip(pas[:-1], pas[1:]):
                tp = np.clip(R[(n, b, 'tp')] - R[(n, a, 'tp')], 0, None) * 1000; sf = np.clip(R[(n, b, 'sf')] - R[(n, a, 'sf')], 0, None) * 1000
                per.append(dict(p=tp, s=np.minimum(sf, tp), t=(R[(n, a, '2t')] + R[(n, b, '2t')]) / 2 - 273.15))
            d = R[(n, fm, 'sd')] * 1000 / np.maximum(R[(n, fm, 'rsn')], 50) * 100
            mem.append(dict(per=per, d=np.clip(d, 0, None)))
        except (KeyError, TypeError): continue
    log(f'ECMWF ENS {r:%Y-%m-%d %H} UTC pour {e["nom"]} : {len(mem)} membres, échéances {pas[0]}-{pas[-1]} h')
    return dict(nom='ECMWF ENS', run=r, src=SE5, z=z0, mem=mem) if mem else None

def scenarios(S, grille=True):
    global SSG_, SSP_
    if SSG_ is None: SSG_, SSP_ = seuil_sol(np.maximum(GZ, 0)), seuil_sol(PZ)
    """pour chaque scénario : neige au sol le matin et neige tombée dans la fenêtre, ramenées à l'altitude des cibles (carte et points)."""
    src, zs = S['src'], S['z']
    zp = src.points(zs); dzp = PZ - zp
    if grille: dzg = GZ - src.grille(zs)
    # 18/12 (demande de Raph) : le site n'écrit plus de cm de neige tombée ; eau (mm) de la neige de chaque scénario, à côté de ses cm (les cm
    # décident toujours de « neige qui tombe », dès 1 cm, comme avant ; l'eau est ce que la page affiche)
    nb = dict(g=np.zeros((3, GH, GW), 'u2') if grille else 0, p=np.zeros((3, NP), 'u2')); cmp_ = []; eau_ = []
    for m in S['mem']:
        for ou, f, dz in ((('g', src.grille, dzg),) if grille else ()) + (('p', src.points, dzp),):
            chute = 0; eau = 0
            for q in m['per']:
                P, Sn, Tt = f(q['p']), f(q['s']), f(q['t']) - .0065 * dz
                pn = P * NEI(Tt)
                s = np.where(dz >= 0, np.maximum(Sn, pn), np.minimum(Sn, pn))
                chute = chute + s * CMM(Tt); eau = eau + s
            # hauteur au sol interpolée en log (plafond 2 m) : un glacier du modèle (des mètres de neige) ne déborde pas sur les mailles voisines
            if 'ld' not in m: m['ld'] = np.log1p(np.clip(m['d'], 0, 200))
            sol = np.expm1(f(m['ld'])) * np.clip(1 + dz / 600, 0, 4)
            a, b = sol >= (SSG_ if ou == 'g' else SSP_), chute >= 1   # même seuil au sol que la climatologie (même famille de modèles)
            nb[ou][0] += a | b; nb[ou][1] += a; nb[ou][2] += b
            if ou == 'p': cmp_.append(chute.astype('f4')); eau_.append(eau.astype('f4'))
    return nb, len(S['mem']), np.array(cmp_), np.array(eau_)

# ================================================================ 3. détail : prévision du site (branche donnees-essai)
DEPOT = os.environ.get('GITHUB_REPOSITORY', 'raphaelrezvanpour/meteo')
def gh(branche, chemin):
    h = {'accept': 'application/vnd.github.raw+json'}
    if os.environ.get('GITHUB_TOKEN'): h['authorization'] = 'Bearer ' + os.environ['GITHUB_TOKEN']
    r = SES.get(f'https://api.github.com/repos/{DEPOT}/contents/{chemin}', params={'ref': branche}, headers=h, timeout=90)
    return r.content if r.ok else None
DEC = {'t': lambda b: b / 3 - 40, 'r': lambda b: (np.exp(b / 255 * math.log(501)) - 1) / 10, 'tp': lambda b: (np.exp(b / 255 * math.log(2001)) - 1) / 10}
DEC['n'] = DEC['r']
def detail_site(e):
    """neige prévue (cm, et son eau en mm depuis le 18/12) par commune dans la fenêtre, d'après la prévision du site (mêmes formules que outils/alertes.py) ; None si indisponible."""
    try:
        P = json.loads(gh('donnees-essai', 'previsions.json'))
    except Exception as er: log('détail : previsions.json illisible', repr(er)[:100]); return None
    run = dt.datetime.fromisoformat(P['run'].replace('Z', '+00:00')); NH = P['heures']; J = P.get('jours') or {}
    jt = [dt.datetime.fromisoformat(J['run'].replace('Z', '+00:00')) + dt.timedelta(hours=h) for h in J.get('pas', [])] if J.get('run') else []
    cm = P['communes']; out = np.full(NC, np.nan, 'f4'); outm = np.full(NC, np.nan, 'f4'); deb = np.full(NC, np.nan, 'f4')
    rang = {}; rg = {}
    for i, c in enumerate(COM): r_ = rg[c[2]] = rg.get(c[2], -1) + 1; rang.setdefault(c[2], []).append((i, r_))
    def dep(d):
        b = gh('donnees-essai', f'c/{d}.webp')
        return d, (np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))[:, :, 0].astype('f4') if b else None)
    with ThreadPoolExecutor(12) as ex: IM = dict(ex.map(dep, list(rang)))
    hh = [run + dt.timedelta(hours=j) for j in range(NH)]
    for d, L in rang.items():
        im = IM.get(d)
        if im is None: continue
        for i, row in L:
            if row >= im.shape[0]: continue
            px, p, o = im[row], 0, {}
            for k in cm['cles']:
                if k in ('n', 't'): o[k] = DEC[k](px[p:p + NH])
                p += NH
            np_ = len(jt)
            for k in cm['jcles']:
                if k in ('t', 'tp'): o['j' + k] = DEC[k](px[p:p + np_])
                p += np_
            tot, totm, t1 = 0., 0., None; der = run + dt.timedelta(hours=NH)
            for j, a in enumerate(hh):
                if a < e['deb'] or a >= e['fin']: continue
                w_ = float(o['n'][j]); c_ = w_ * float(CMM(o['t'][j])); tot += c_; totm += w_
                if c_ >= .2 and t1 is None: t1 = a
            for k, tk in enumerate(jt):
                a = tk - dt.timedelta(hours=3)
                if tk <= der or a < e['deb'] or a >= e['fin'] or 'jt' not in o: continue
                t = float(o['jt'][k]); w_ = float(o['jtp'][k]) * float(NEI(t)); c_ = w_ * float(CMM(t)); tot += c_; totm += w_
                if c_ >= .2 and t1 is None: t1 = a
            out[i] = tot; outm[i] = totm; deb[i] = (t1 - e['deb']).total_seconds() / 3600 if t1 else np.nan
    log('détail du site : run', P['run'], ':', int(np.isfinite(out).sum()), 'communes')
    return dict(run=P['run'], cm=out, mm=outm, deb=deb)

# ================================================================ images
PAL = [(0, None), (10, (46, 84, 140, 150)), (25, (78, 134, 205, 200)), (50, (150, 196, 245, 225)), (75, (238, 246, 255, 240))]   # seuils (%) -> couleur
def couleurs(P):
    """chance (%) -> RGBA par classes nettes, sans halo."""
    o = np.zeros(P.shape + (4,), 'u1')
    for s, c in PAL:
        if c: o[P >= s] = c
    return o
def fond():
    for zf, nom in ((1, 'fond.webp'), (ZOOM, 'fond-z.webp')):   # fond-z : pour le zoom (relief agrandi en douceur)
        f = os.path.join(SORTIE, nom)
        if not os.path.exists(f): fond1(f, zf)
def fond1(f, zf):
    z = np.maximum(GZ if zf == 1 else ndimage.zoom(GZ, zf, order=3), 0); mer_ = GMER if zf == 1 else z <= 0.5
    # ombrage doux (lumière du nord-ouest), nuit d'hiver
    gy, gx = np.gradient(ndimage.gaussian_filter(z, 1.2 * zf))
    om = np.clip(.55 + (-gx * .7 - gy * .7) / (90 / zf), 0, 1)
    h = np.clip(z / 2800, 0, 1)
    terre = np.stack([22 + 30 * h, 36 + 34 * h, 64 + 40 * h], -1) * (.75 + .5 * om[..., None])
    mer = np.array([10, 20, 40], 'f4')
    im = np.where(mer_[..., None], mer, terre)
    Image.fromarray(np.clip(im, 0, 255).astype('u1')).save(f, 'WEBP', quality=82, method=6)
ZOOM = 2   # cartes « -z » deux fois plus fines, chargées par la page quand on zoome (au-delà de ×1,6)
GMERZ = None
def couche(P, nom):
    global GMERZ
    a = couleurs(P); a[GMER] = 0
    Image.fromarray(a, 'RGBA').save(os.path.join(SORTIE, nom), 'WEBP', quality=88, method=6)
    # version zoom : la chance (continue) est agrandie avant d'être découpée en classes, pour des bords de classe nets et non des marches de 2 px
    if GMERZ is None: GMERZ = ndimage.zoom(GZ, ZOOM, order=1) <= 0.5
    Pz = np.clip(ndimage.zoom(np.asarray(P, 'f4'), ZOOM, order=1), 0, 100)
    az = couleurs(Pz); az[GMERZ] = 0
    Image.fromarray(az, 'RGBA').save(os.path.join(SORTIE, nom.replace('.webp', '-z.webp')), 'WEBP', quality=85, method=6)
def traits():
    """frontières et côtes (Natural Earth 10 m, domaine public) en coordonnées de la carte, pour le SVG de la page."""
    f = os.path.join(SORTIE, 'traits.json')
    if os.path.exists(f): return
    o = {}
    for k, n in (('pays', 'ne_10m_admin_0_boundary_lines_land'), ('cote', 'ne_10m_coastline'), ('lacs', 'ne_10m_lakes')):
        try: j = get(f'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/{n}.geojson').json()
        except Exception as er: log('traits', n, repr(er)[:100]); continue
        d = []
        for ft in j['features']:
            g = ft['geometry']; L = g['coordinates'] if g['type'] in ('MultiLineString', 'Polygon') else [g['coordinates']] if g['type'] == 'LineString' else [r for p in g['coordinates'] for r in p]
            for ln in L:
                ln = np.array(ln)
                if not len(ln) or ln[:, 0].max() < LON0 - 1 or ln[:, 0].min() > LON1 + 1 or ln[:, 1].max() < LATS - 1 or ln[:, 1].min() > LATN + 1: continue
                x = (ln[:, 0] - LON0) * K; y = (my(LATN) - my(ln[:, 1])) * K
                pts, last = [], None
                for a, b in zip(x, y):
                    q = (round(a, 1), round(b, 1))
                    if last is None or abs(q[0] - last[0]) + abs(q[1] - last[1]) >= 1.5: pts.append(q); last = q
                if len(pts) > 1: d.append('M' + 'L'.join(f'{a:g} {b:g}' for a, b in pts))
        o[k] = ''.join(d)
    o['w'], o['h'] = GW, GH
    json.dump(o, open(f, 'w'), separators=(',', ':'))

# ================================================================ assemblage
def b64(a): return base64.b64encode(np.asarray(a, 'u1').tobytes()).decode()
def pct(x): return np.clip(np.round(x * 100), 0, 100)
def poids_ensemble(avance_j):
    """part de l'ensemble face à la climatologie selon l'échéance (jours) : 1 à 5 jours ou moins, 0,35 à 16 jours, rien au-delà (climatologie seule).
    Réglage de départ, à vérifier sur les hivers passés (rétro-prévisions)."""
    if avance_j <= 5: return 1.0
    if avance_j > 16: return 0.0
    return 1 - .65 * (avance_j - 5) / 11
def confiance(avance_j): return 'fiable' if avance_j <= 3 else 'moyen' if avance_j <= 7 else 'incertain'
JFR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def paris(t): return t.astimezone(dt.timezone(dt.timedelta(hours=1)))

def calcule(now, C, CI, grille=True):
    E = evenements(now); res = {}
    for k, e in E.items():
        av = (e['matin'] - now).total_seconds() / 86400
        r = dict(cle=k, nom=e['nom'], date=e['jour'].date().isoformat(), avance_j=round(av, 2), passe=av < -1)
        cl_g = C[k + '_g'].astype('f4') / 200; cl_p = np.unpackbits(C[k + '_pb'], axis=1)[:, :len(CI['ans'])][:, -ANS_CLIM:].sum(1) / ANS_CLIM
        r['clim_g'], r['clim_p'] = cl_g, cl_p
        S, w = [], poids_ensemble(av)
        if av > -0.5 and w > 0:
            for f in (lambda: gefs(e, now), lambda: ecmwf(e, now, C['z0'])):
                try:
                    s = f()
                    if s: S.append(s)
                except Exception: log('source en échec :'); traceback.print_exc()
        if S:
            nb = dict(g=0, p=0); n = 0; CM = []; MM = []
            for s in S:
                b, m, cm, mm = scenarios(s, grille); nb['g'] = nb['g'] + b['g']; nb['p'] = nb['p'] + b['p']; n += m; CM.append(cm); MM.append(mm)
            CM = np.concatenate(CM); MM = np.concatenate(MM)
            r['ens'] = dict(n=n, sources=[dict(nom=s['nom'], run=s['run'].strftime('%Y-%m-%dT%H:%MZ'), n=len(s['mem'])) for s in S])
            pe_g, pe_p = (nb['g'][0] / n if grille else None), nb['p'][0] / n
            r['ens_g'], r['ens_p'], r['sol_p'], r['chute_p'] = pe_g, pe_p, nb['p'][1] / n, nb['p'][2] / n
            # centimètres tombés : médiane et fourchette (20e-80e centiles) des scénarios avec neige
            q = np.where(CM >= 1, CM, np.nan)
            with np.errstate(all='ignore'):
                r['cm_bas'], r['cm_med'], r['cm_haut'] = np.nanpercentile(q, 20, 0), np.nanmedian(q, 0), np.nanpercentile(q, 80, 0)
                # la même chose en eau (mm), sur les mêmes scénarios (ceux qui voient au moins 1 cm) : ce que la page affiche depuis le 18/12
                q = np.where(CM >= 1, MM, np.nan)
                r['mm_bas'], r['mm_med'], r['mm_haut'] = np.nanpercentile(q, 20, 0), np.nanmedian(q, 0), np.nanpercentile(q, 80, 0)
            r['poids'] = w
            r['phase'] = 'detail' if av <= 5 else 'ensemble'
            r['p_g'] = w * pe_g + (1 - w) * cl_g if grille else cl_g; r['p_p'] = w * pe_p + (1 - w) * cl_p
        else:
            r['phase'] = 'clim'; r['poids'] = 0; r['p_g'], r['p_p'] = cl_g, cl_p
        r['confiance'] = confiance(av) if r['phase'] != 'clim' else 'statistique'
        if r['phase'] == 'detail':
            r['detail'] = detail_site(e)
        res[k] = r
    return E, res

def historique(now, res):
    f = os.path.join(CACHE, 'hist.json')
    H = json.load(open(f)) if os.path.exists(f) else {}
    j = paris(now).date().isoformat()
    for k, r in res.items():
        h = H.setdefault(k + str(saison(now)), {})
        h[j] = dict(p=b64(pct(r['p_p'])), ph=r['phase'])
        for d in sorted(h)[:-40]: del h[d]
    json.dump(H, open(f, 'w'))
    return H

def resume(j, P, Pc):
    """la réponse en une phrase pour toute la carte (communes françaises + villes voisines)."""
    nom = j['nom']; gv = j['grandes']; fort = [x['n'] for x in gv if x['p'] >= 25]; hab = [x['n'] for x in gv if x['c'] >= 25]
    plaine = PZ[:NC] < 500; pp = float((P[:NC][plaine] >= 25).mean() * 100); pm = float((P[:NC][PZ[:NC] >= 1000] >= 50).mean() * 100) if (PZ[:NC] >= 1000).any() else 0
    rc = (f"D'habitude, à {nom}, la neige est surtout une affaire de montagne : en plaine, elle ne vient qu'un hiver sur dix ou moins, sauf dans l'Est" +
          (f" ({', '.join(hab[:3])} : 1 sur 4 au moins)." if hab else "."))
    rc = rc.replace('à Nouvel An', 'au Nouvel An')
    if j['phase'] == 'clim': return rc, rc
    et = lambda L: ', '.join(L[:-1]) + ' et ' + L[-1] if len(L) > 1 else L[0]
    if pp >= 30: t = f"Neige possible jusqu'en plaine : {round(pp)} % des communes de plaine ont au moins 1 chance sur 4" + (f", dont {et(fort[:3])}." if fort else ".")
    elif fort: t = f"Neige possible à {et(fort[:3])} ; ailleurs en plaine, peu de chances pour l'instant."
    else: t = "Pour l'instant, la neige se garde pour la montagne" + (f" (au-dessus de 1 000 m, {round(pm)} % des communes ont plus d'une chance sur deux)" if pm >= 20 else "") + " ; en plaine, peu de chances."
    return t, rc

def ecrit(now, E, res, C, CI, H):
    ans = CI['ans']; jours = {}
    # valeurs par point (v.json) : chance, d'habitude, et pour le détail les centimètres
    V = dict(maj=now.strftime('%Y-%m-%dT%H:%MZ'), nc=NC, etr=[[e[0], e[1], e[2], e[3], int(round(PZ[NC + i]))] for i, e in enumerate(ETR)],
             st=[[s['n'], s['id'], s['la'], s['lo'], s['b']] for s in ST3])
    for k, r in res.items():
        V[k] = b64(pct(r['p_p'])); V[k + '_c'] = b64(pct(r['clim_p']))
        if 'ens_p' in r: V[k + '_e'] = b64(pct(r['ens_p'])); V[k + '_s'] = b64(pct(r['sol_p'])); V[k + '_f'] = b64(pct(r['chute_p']))
        if 'cm_med' in r:
            for q in ('cm_bas', 'cm_med', 'cm_haut', 'mm_bas', 'mm_med', 'mm_haut'):
                if q in r: V[k + '_' + q] = b64(np.where(np.isfinite(r[q]), np.clip(np.round(r[q]), 0, 254), 255))
        if r.get('detail'): V[k + '_d'] = b64(np.where(np.isfinite(r['detail']['cm']), np.clip(np.round(r['detail']['cm'] * 2), 0, 254), 255)); V[k + '_dh'] = b64(np.where(np.isfinite(r['detail']['deb']), np.clip(r['detail']['deb'], 0, 254), 255))
        if r.get('detail') and 'mm' in r['detail']: V[k + '_dmm'] = b64(np.where(np.isfinite(r['detail']['mm']), np.clip(np.round(r['detail']['mm'] * 2), 0, 254), 255))   # eau, demi-mm
        couche(pct(r['p_g']), f'carte-{k}.webp'); couche(pct(r['clim_g']), f'clim-{k}.webp')
    json.dump(V, open(os.path.join(SORTIE, 'v.json'), 'w'), separators=(',', ':'))
    # évolution et années blanches, par département (et « etr » pour les villes voisines et les stations)
    grp = {}
    for i, c in enumerate(COM): grp.setdefault(c[2], []).append(i)
    grp['etr'] = list(range(NC, NC + NE + NS))
    for g, I in grp.items():
        o = dict(i=I[0], n=len(I))
        for k in res:
            h = H.get(k + str(saison(now)), {}); d = sorted(h)[-21:]
            o[k] = dict(dates=d, ph=[h[x]['ph'] for x in d], p=[[int(v) for v in np.frombuffer(base64.b64decode(h[x]['p']), 'u1')[I]] if len(base64.b64decode(h[x]['p'])) == NP else [] for x in d])
            # années blanches : chaîne hexadécimale par point (bit fort = 1re année de « ans » de jour.json)
            o[k]['ans'] = [C[k + '_pb'][i].tobytes().hex() for i in I]
            o[k]['sol'] = [C[k + '_ps'][i].tobytes().hex() for i in I]
        json.dump(o, open(os.path.join(SORTIE, 'h', g + '.json'), 'w'), separators=(',', ':'))
    # jour.json : l'essentiel pour la page et la une de l'accueil
    pop = np.array([c[5] or 0 for c in COM])
    def item(i, k):
        r = res[k]; d = dict(i=int(i), n=PNOM[i], p=int(pct(r['p_p'][i])), c=int(pct(r['clim_p'][i])), z=int(round(PZ[i])), la=round(float(PLA[i]), 4), lo=round(float(PLO[i]), 4))
        if i < NC: d['dep'] = COM[i][2]
        elif i < NC + NE: d['pays'] = ETR[i - NC][1]
        else: d['st'] = ST3[i - NC - NE]['id']
        if 'cm_med' in r and np.isfinite(r['cm_med'][i]): d['cm'] = [int(round(r['cm_bas'][i])), int(round(r['cm_med'][i])), int(round(r['cm_haut'][i]))]
        if 'mm_med' in r and np.isfinite(r['mm_med'][i]): d['mm'] = [int(round(r['mm_bas'][i])), int(round(r['mm_med'][i])), int(round(r['mm_haut'][i]))]
        h = H.get(k + str(saison(now)), {}); dd = sorted(h)
        if len(dd) >= 2:
            b = np.frombuffer(base64.b64decode(h[dd[-2]]['p']), 'u1')
            if len(b) == NP: d['hier'] = int(b[i])
        return d
    for k, r in res.items():
        e = E[k]; P = pct(r['p_p'])
        villes = [i for i in np.argsort(-pop) if pop[i] >= 15000][:400] + list(range(NC, NC + NE))
        villes = [i for i in villes if not (NC <= i < NC + NE and ETR[i - NC][4] and ETR[i - NC][4] >= 900)]   # stations à part
        grandes = [i for i in np.argsort(-pop)[:12]] + [NC + j for j, x in enumerate(ETR) if x[0] in ('Bruxelles', 'Liège', 'Genève', 'Lausanne', 'Luxembourg')]
        stations = list(range(NC + NE, NC + NE + NS)) + [NC + j for j, x in enumerate(ETR) if x[4] and x[4] >= 900]
        top_v = sorted(villes, key=lambda i: (-P[i], -pop[i] if i < NC else 0))[:10]
        top_s = sorted(stations, key=lambda i: (-P[i], PZ[i]))[:10]   # à chance égale, la plus basse d'abord (plus parlant)
        j = dict(cle=k, nom=r['nom'], date=r['date'], jour_fr=f"{JFR[e['jour'].weekday()]} {e['jour'].day if e['jour'].day > 1 else '1er'} {'décembre' if e['jour'].month == 12 else 'janvier'}",
                 avance_j=r['avance_j'], phase=r['phase'], confiance=r['confiance'], poids_ensemble=round(r['poids'], 2),
                 fenetre=[paris(e['deb']).strftime('%Y-%m-%dT%H:%M'), paris(e['fin']).strftime('%Y-%m-%dT%H:%M')], matin=paris(e['matin']).strftime('%Y-%m-%dT%H:%M'),
                 ens=r.get('ens'), detail=dict(run=r['detail']['run']) if r.get('detail') else None,
                 carte=f'carte-{k}.webp', clim=f'clim-{k}.webp', ans_clim=[CI['ans_clim'][0], CI['ans_clim'][-1]] if k == 'noel' else [CI['ans_clim'][0] + 1, CI['ans_clim'][-1] + 1],
                 top_villes=[item(i, k) for i in top_v], top_stations=[item(i, k) for i in top_s], grandes=[item(i, k) for i in grandes],
                 part_communes=dict(p25=round(float((P[:NC] >= 25).mean() * 100), 1), p50=round(float((P[:NC] >= 50).mean() * 100), 1)))
        h = H.get(k + str(saison(now)), {}); j['jours'] = sorted(h)[-21:]
        j['resume'], j['resume_clim'] = resume(j, P, pct(r['clim_p']))
        jours[k] = j
    # une de l'accueil : l'évènement le plus proche qui n'est pas passé
    k = 'noel' if not res['noel']['passe'] else 'nouvelan'; j = jours[k]
    gv = j['grandes'][:6]
    if j['phase'] == 'clim':
        une = f"Neige à {j['nom']} : où a-t-on le plus de chances ? La carte des 30 derniers hivers"
    else:
        tv = j['top_villes'][0]
        une = f"Neige à {j['nom']} : {tv['p']} % de chances à {tv['n']}, la ville la mieux placée" if tv['p'] >= 10 else f"Neige à {j['nom']} : peu de chances en plaine pour l'instant, la montagne reste blanche"
    # la une de l'accueil seulement en saison (du 20 novembre au 1er janvier)
    en_saison = (now.month == 11 and now.day >= 20) or now.month == 12 or (now.month == 1 and now.day <= 1)
    out = dict(maj=now.strftime('%Y-%m-%dT%H:%MZ'), saison=saison(now), ans=ans, simulation=DECALAGE or None, evenements=jours, une=dict(titre=une) if en_saison else None,
               definition="De la neige au sol le matin (7 h), ou au moins 1 cm de neige qui tombe entre la veille au soir (19 h) et la nuit suivante (1 h).",
               carte=dict(w=GW, h=GH, lon=[LON0, LON1], lat=[LATS, LATN], k=K, zoom=ZOOM, fond='fond.webp', traits='traits.json', paliers=[s for s, _ in PAL[1:]]),
               sources=dict(clim='ERA5 (Copernicus Climate Change Service / ECMWF), copie ARCO de Google Cloud, CC BY 4.0', gefs='NOAA GEFS (domaine public)',
                            ecmwf='ECMWF ENS, données ouvertes (CC BY 4.0)', detail='Prévision Embellie (Météo-France AROME et ARPEGE, IFS (ECMWF), NOAA GFS)', relief='Terrain Tiles (Mapzen, AWS)', traits='Natural Earth'))
    json.dump(out, open(os.path.join(SORTIE, 'jour.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    log('une :', une)
    for k in jours: log(k, jours[k]['phase'], 'top villes', [(x['n'], x['p']) for x in jours[k]['top_villes'][:5]], 'grandes', [(x['n'], x['p'], x['c']) for x in jours[k]['grandes'][:8]])

def un_jour(now, grille=True):
    log('maintenant :', now.isoformat(), '— décalage', DECALAGE)
    C, CI = climatologie(evenements(now), now)
    E, res = calcule(now, C, CI, grille)
    H = historique(now, res)
    return E, res, C, CI, H

if __name__ == '__main__':
    if os.environ.get('NOEL_CLIM_SEUL'):   # vérification : la climatologie seule (avec NOEL_POINTS_VERIF)
        climatologie(None, maintenant()); log('climatologie seule : fini'); sys.exit()
    fond(); traits()
    runs = [x for x in os.environ.get('NOEL_RUNS', '').split(',') if x]
    if runs:
        for j, x in enumerate(runs):   # run AAAAMMJJHH : rejoué comme s'il était 10 h plus tard (GEFS et ECMWF de ce run publiés)
            now = dt.datetime.strptime(x, '%Y%m%d%H').replace(tzinfo=UTC) + dt.timedelta(hours=10)
            E, res, C, CI, H = un_jour(now, grille=j == len(runs) - 1)
    else:
        now = maintenant(); E, res, C, CI, H = un_jour(now)
    ecrit(now, E, res, C, CI, H)
    log('fini')
