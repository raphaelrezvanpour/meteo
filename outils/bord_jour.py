# Bord habituel de la banquise JOUR PAR JOUR (essai sur un mois), même méthode que le bord médian mensuel du NSIDC :
# pour un jour de l'année, une case fait partie de l'étendue habituelle si elle avait au moins 15 % de glace une année sur deux ou plus
# de 1981 à 2010 (cartes quotidiennes du Sea Ice Index, G02135). Le trou du pôle compte comme de la glace.
# Vérification : comparaison au bord médian MENSUEL publié par le NSIDC pour le même mois (écart en km).
# Sortie : le journal seulement (ne publie rien). Lignes « MASQUE <pôle> <MM-JJ> <base64 zlib> » (masques 0/1 de la grille NSIDC),
# « TERRE », « GLACE <date> » (carte d'un jour récent) et « NSIDC <lignes en pixels> » pour l'avant/après fait ailleurs.
# Lancer : workflow « Essai brouillard et soleil (agent) », script=bord_jour.py, args="N 12" (pôle, mois).
import subprocess, sys
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'tifffile', 'pyshp'], check=False)
import base64, datetime as dt, io, json, re, time, zipfile, zlib
import numpy as np, requests, tifffile, shapefile
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage

H = sys.argv[1] if len(sys.argv) > 1 else 'N'
MOIS = int(sys.argv[2]) if len(sys.argv) > 2 else 12
BASE = 'https://noaadata.apps.nsidc.org/NOAA/G02135'
HEMI = {'N': 'north', 'S': 'south'}
MOISC = ['01_Jan', '02_Feb', '03_Mar', '04_Apr', '05_May', '06_Jun', '07_Jul', '08_Aug', '09_Sep', '10_Oct', '11_Nov', '12_Dec']
ANS = range(1981, 2011)
T0 = time.time(); SES = requests.Session()
def log(*a): print(f'[{time.time() - T0:6.0f} s]', *a, flush=True)

def get(url, essais=5):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=(20, 120))
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code}'
            if r.status_code == 404: break
        except Exception as e: err = repr(e)[:150]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

LIST = {}
def liste(an, mois):
    k = (an, mois)
    if k not in LIST:
        u = f'{BASE}/{HEMI[H]}/daily/geotiff/{an}/{MOISC[mois - 1]}/'
        try: t = get(u).text; LIST[k] = (u, sorted(set(re.findall(rf'{H}_(\d{{8}})_concentration_v[\d.]+\.tif', t))), t)
        except Exception as e: log('liste', an, mois, e); LIST[k] = (u, [], '')
    return LIST[k]

def fichier(d):
    u, jours, t = liste(d.year, d.month); s = f'{d:%Y%m%d}'
    if s not in jours: return None
    n = sorted(re.findall(rf'{H}_{s}_concentration_v[\d.]+\.tif', t))[-1]
    return u + n

def lit(url):
    with tifffile.TiffFile(io.BytesIO(get(url).content)) as f: return f.pages[0].asarray()

def glace(a):
    """booléen : au moins 15 % de glace (le trou du pôle compte comme glace) ; None pour les cases terre / côte / sans mesure"""
    a = a.astype(np.int32); vmax = 1000 if a[(a <= 1000)].max() > 100 else 100
    pole = a == (251 if vmax == 100 else 2510)
    return ((a <= vmax) & (a >= .15 * vmax)) | pole, (a > vmax) & ~pole

def jour_an(an, mois, j):
    """carte du jour, ou du jour voisin (années 1981-1987 : un jour sur deux), ou None"""
    for dj in (0, -1, 1, -2, 2):
        try: d = dt.date(an, mois, j) + dt.timedelta(dj)
        except ValueError: continue
        u = fichier(d)
        if u: return lit(u)
    return None

def b64(m): return base64.b64encode(zlib.compress(np.packbits(m.astype(np.uint8)).tobytes(), 9)).decode()

log(f'bord habituel jour par jour : pôle {H}, mois {MOIS}, années {ANS.start}-{ANS.stop - 1}')
with ThreadPoolExecutor(8) as ex: list(ex.map(lambda k: liste(*k), [(a, m) for a in ANS for m in {MOIS, (MOIS % 12) + 1, ((MOIS - 2) % 12) + 1}]))
log('listes lues :', sum(len(v[1]) for v in LIST.values()), 'cartes disponibles')
nj = (dt.date(2001 + (MOIS == 12), MOIS % 12 + 1, 1) - dt.date(2001, MOIS, 1)).days
terre = None; masques = {}
for j in range(1, nj + 1):
    with ThreadPoolExecutor(10) as ex: C = [c for c in ex.map(lambda an: jour_an(an, MOIS, j), ANS) if c is not None]
    G = [glace(c) for c in C]; n = len(G)
    frq = np.mean([g for g, _ in G], 0); t_ = np.mean([t for _, t in G], 0) > .5
    terre = t_ if terre is None else terre
    m = (frq >= .5) & ~t_; masques[j] = m
    log(f'{MOIS:02d}-{j:02d} : {n} années, étendue habituelle {m.sum() * 625 / 1e6:.2f} M km² (cases de 25 km)')
    print(f'MASQUE {H} {MOIS:02d}-{j:02d} {m.shape[0]}x{m.shape[1]} {b64(m)}', flush=True)
print(f'TERRE {H} {terre.shape[0]}x{terre.shape[1]} {b64(terre)}', flush=True)

# carte d'un jour récent (fond de l'avant/après)
for k in range(1, 8):
    d = dt.date.today() - dt.timedelta(k)
    u = None
    try:
        b = f'{BASE}/{HEMI[H]}/daily/geotiff/{d.year}/{MOISC[d.month - 1]}/'; t = get(b).text
        n = sorted(re.findall(rf'{H}_{d:%Y%m%d}_concentration_v[\d.]+\.tif', t)); u = b + n[-1] if n else None
    except Exception: pass
    if u:
        a = lit(u).astype(np.int32); vmax = 1000 if a[a <= 1000].max() > 100 else 100
        c = np.where(a <= vmax, np.round(a / vmax * 100), np.where(a == (251 if vmax == 100 else 2510), 100, 255)).astype(np.uint8)
        print(f'GLACE {H} {d.isoformat()} {c.shape[0]}x{c.shape[1]} {base64.b64encode(zlib.compress(c.tobytes(), 9)).decode()}', flush=True)
        break

# bord médian mensuel du NSIDC (polyligne), en pixels de la grille (géoréférencement d'une carte quotidienne)
url0 = fichier(dt.date(2000, MOIS, 15))
with tifffile.TiffFile(io.BytesIO(get(url0).content)) as f:
    p = f.pages[0]; tags = {x.name: x.value for x in p.tags.values()}
sc, tp = tags['ModelPixelScaleTag'], tags['ModelTiepointTag']; x0, y0 = tp[3] - tp[0] * sc[0], tp[4] + tp[1] * sc[1]
b = f'{BASE}/{HEMI[H]}/monthly/shapefiles/shp_median/'
nz = sorted(re.findall(rf'median_extent_{H}_{MOIS:02d}_1981-2010_polyline_v[\d.]+\.zip', get(b).text))[-1]
z = zipfile.ZipFile(io.BytesIO(get(b + nz).content)); fn = lambda e: next(f for f in z.namelist() if f.lower().endswith(e))
sf = shapefile.Reader(shp=io.BytesIO(z.read(fn('.shp'))), shx=io.BytesIO(z.read(fn('.shx'))), dbf=io.BytesIO(z.read(fn('.dbf'))))
prj = z.read(fn('.prj')).decode('utf-8', 'replace') if any(f.lower().endswith('.prj') for f in z.namelist()) else ''
log('projection du bord NSIDC :', prj[:120])
L = []
for s in sf.shapes():
    pts = np.array(s.points, float); parts = list(s.parts) + [len(pts)]
    for i in range(len(parts) - 1):
        q = pts[parts[i]:parts[i + 1]]
        if len(q) > 1: L.append([[round((x - x0) / sc[0], 2), round((y0 - y) / sc[1], 2)] for x, y in q])
print('NSIDC', json.dumps(L, separators=(',', ':')), flush=True)

# écart entre le bord NSIDC du mois et nos bords quotidiens (distance de chaque point du trait NSIDC au bord de notre masque, km)
P = np.array([p for l in L for p in l]);
def ecart(m):
    bord = m & ~ndimage.binary_erosion(m); d = ndimage.distance_transform_edt(~bord) * 25
    i = np.clip(np.round(P[:, 1] - .5).astype(int), 0, m.shape[0] - 1); jx = np.clip(np.round(P[:, 0] - .5).astype(int), 0, m.shape[1] - 1)
    v = d[i, jx]; return np.median(v), np.percentile(v, 90)
for j in (1, 8, 15, 22, nj):
    me, p9 = ecart(masques[j]); log(f'écart NSIDC mensuel / notre {MOIS:02d}-{j:02d} : médian {me:.0f} km, 90 % sous {p9:.0f} km')
mm = np.mean([masques[j] for j in masques], 0) >= .5
me, p9 = ecart(mm); log(f'écart NSIDC mensuel / notre moyenne du mois : médian {me:.0f} km, 90 % sous {p9:.0f} km (cases de 25 km)')
log('fini')
