"""Lumières de nuit fines, chargées au zoom (Raph, 2/1/2027 : « aucune solution pour que les lumières soient moins floues ? »). Une seule fois, par le workflow lumieres-fin.yml.

site/img/lumieres-24.jpg (NASA Black Marble 2016) n'a qu'un point tous les 900 m. La lumière est reposée là où il y a vraiment du bâti : ESA WorldCover 2021 (10 m, CC BY 4.0), classe 50
« bâti », lue à 20 m. Dans chaque voisinage la quantité de lumière reste celle de l'image d'origine ; seule sa place change. Ce n'est donc pas une photo de nuit plus précise, mais une répartition
plausible de la lumière mesurée.
Sortie : fond/r1/n2 et n1 (mêmes tuiles que outils/relief_fin.py : terre seulement, gris, 512 px). Usage : python outils/lumieres_fin.py <dossier site/img> <sortie>"""
import io, math, os, sys, time
import numpy as np, cv2, rasterio
from rasterio.windows import Window
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
IMG, OUT = sys.argv[1], sys.argv[2]; LON0, L, LAT0 = -12.6, 24., 51.5; W, H, T = 16384, 10240, 512
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='5', GDAL_HTTP_RETRY_DELAY='2', VSI_CACHE='TRUE')
t0 = time.time(); dit = lambda *a: print(f'[{time.time() - t0:5.0f} s]', *a, flush=True)
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2))); Y0, D = float(my(LAT0)), L / W
LAT1 = float(np.degrees(2 * np.arctan(np.exp(np.radians(Y0 - L * .625))) - np.pi / 2)); print('sud', round(LAT1, 2))
S, N = np.zeros((H, W), 'f4'), np.zeros((H, W), 'f4')
def tuile(k):
    la, lo = k; nom = f"{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"; u = f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{nom}_Map.tif'
    for e in range(4):
        try:
            with rasterio.open(u) as d: n = d.width // 2; a = d.read(1, out_shape=(n, n))
            break
        except rasterio.errors.RasterioIOError as ex:
            if '404' in str(ex) or 'does not exist' in str(ex) or 'not recognized' in str(ex): return nom, None
            time.sleep(3 * (e + 1)); err = ex
    else: raise SystemExit(f'{nom} illisible : {err}')
    p = 3 / n; X = np.floor((lo + (np.arange(n) + .5) * p - LON0) / D).astype(int); Y = np.floor((Y0 - my(la + 3 - (np.arange(n) + .5) * p)) / D).astype(int)
    b = (a == 50).astype('f4'); cx = np.flatnonzero(np.r_[True, np.diff(X) > 0]); cy = np.flatnonzero(np.r_[True, np.diff(Y) > 0]); s = np.add.reduceat(np.add.reduceat(b, cx, 1), cy, 0); c = np.outer(np.diff(np.r_[cy, n]), np.diff(np.r_[cx, n])).astype('f4')
    return nom, (Y[cy], X[cx], s, c)
K = [(la, lo) for la in range(int(LAT1 // 3) * 3, 52, 3) for lo in range(-15, 12, 3) if lo + 3 > LON0]
with ThreadPoolExecutor(4) as ex:
    for nom, r in ex.map(tuile, K):
        if r is None: print('mer', nom, flush=True); continue
        y, x, s, c = r; iy, ix = (y >= 0) & (y < H), (x >= 0) & (x < W); q = np.ix_(y[iy], x[ix]); S[q] += s[np.ix_(iy, ix)]; N[q] += c[np.ix_(iy, ix)]; dit(nom, round(float(s.sum() / c.sum()) * 100, 2), '% bâti')
B = S / np.maximum(N, 1); del S, N; B = cv2.GaussianBlur(B, (0, 0), .7)
n0 = np.asarray(Image.open(os.path.join(IMG, 'lumieres-24.jpg')).convert('L')).astype('f4'); print('origine', n0.shape); U = np.clip(cv2.resize(n0, (W, H), interpolation=cv2.INTER_CUBIC), 0, 255)
G = cv2.GaussianBlur(B, (0, 0), 10.); R = np.clip((B + .02) / (G + .02), .05, 3.4); F = U * (.16 + .84 * R); F = np.where(F > 200, 200 + 55 * np.tanh((F - 200) / 90), F); F = np.clip(F, 0, 255).astype('u1'); dit('lumières', 'moyenne avant', round(float(U.mean()), 2), 'après', round(float(F.mean()), 2)); del B, G, R, U
c = np.asarray(Image.open(os.path.join(IMG, 'terrain-24.webp')).convert('RGB'))[..., 2]; terre = cv2.dilate((c > 40).astype('u1'), np.ones((5, 5), 'u1')).reshape(H // T, T // 4, W // T, T // 4).max((1, 3)).astype(bool)   # mêmes tuiles que relief_fin.py
def ecrit(a):
    p, im = a; b = io.BytesIO(); Image.fromarray(im).save(b, 'webp', quality=82, method=5); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(b.getvalue()); return len(b.getvalue())
for n in (2, 1):
    if n == 1: F = cv2.resize(F, (W // 2, H // 2), interpolation=cv2.INTER_AREA); terre = terre.reshape(terre.shape[0] // 2, 2, -1, 2).max((1, 3))
    Q = [(f'{OUT}/fond/r1/n{n}/{i}-{j}.webp', F[j * T:(j + 1) * T, i * T:(i + 1) * T]) for j in range(terre.shape[0]) for i in range(terre.shape[1]) if terre[j, i]]
    with ThreadPoolExecutor(4) as ex: o = list(ex.map(ecrit, Q))
    dit('niveau', n, len(o), 'tuiles', round(sum(o) / 1e6, 1), 'Mo', round(sum(o) / len(o) / 1e3, 1), 'ko')
