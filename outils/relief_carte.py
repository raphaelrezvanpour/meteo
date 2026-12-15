"""Une seule fois : altitude du terrain (m) sur la grille des cartes de pluie (2250 x 1406, Mercator, long. -12,6 à 9,9, haut = lat. 51,5),
d'après les Terrain Tiles (Mapzen / AWS, terrarium, zoom 8, moyenne des pixels). Sortie : outils/relief_carte.npz (e = int16, m).
Sert à décider pluie ou neige partout (outils/aromepi.py) : on compare l'altitude du terrain à celle des surfaces theta'w 0 et 1,5 °C d'AROME-PI."""
import io, math, time, numpy as np, requests
from PIL import Image
W, H, K, LON0, LAT0 = 2250, 1406, 2250 / 22.5, -12.6, 51.5
Z = 8; N = 2 ** Z
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
lat_bas = math.degrees(2 * math.atan(math.exp(math.radians(my(LAT0) - H / K))) - math.pi / 2)
tx = lambda lo: (lo + 180) / 360 * N
ty = lambda la: (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N
x0, x1, y0, y1 = int(tx(LON0)), int(tx(LON0 + W / K)), int(ty(LAT0)), int(ty(lat_bas))
M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), 'f4')
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        for k in range(4):
            try:
                a = np.asarray(Image.open(io.BytesIO(requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=60).content)).convert('RGB'), 'f4'); break
            except Exception: time.sleep(3)
        else: raise SystemExit(f'tuile {x} {y} introuvable')
        M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
print('tuiles', (x1 - x0 + 1) * (y1 - y0 + 1), flush=True)
# les tuiles web sont aussi en Mercator : passage direct par mise à l'échelle (moyenne), puis recadrage exact
ox, oy = (tx(LON0) - x0) * 256, (ty(LAT0) - y0) * 256          # coin haut gauche de la carte, en pixels de la mosaïque
ex = (tx(LON0 + W / K) - tx(LON0)) * 256 / W                   # pixels de mosaïque par pixel de carte (même facteur en y, Mercator)
im = Image.fromarray(M).transform((W, H), Image.AFFINE, (ex, 0, ox, 0, ex, oy), resample=Image.BILINEAR)
e = np.maximum(np.asarray(im), -50); e[e < 0] = 0   # mer : 0
np.savez_compressed('outils/relief_carte.npz', e=np.round(e).astype('i2'))
la = lambda Y: math.degrees(2 * math.atan(math.exp(math.radians(my(LAT0) - Y / K))) - math.pi / 2)
for n, (lat, lon) in {'Mont Blanc': (45.833, 6.865), 'Grenoble': (45.19, 5.72), 'Paris': (48.85, 2.35), 'Puy de Dôme': (45.772, 2.964), 'Pic du Midi': (42.937, 0.142)}.items():
    X, Y = int((lon - LON0) * K), int((my(LAT0) - my(lat)) * K); print(n, int(e[Y, X]), 'max autour', int(e[max(Y - 3, 0):Y + 4, max(X - 3, 0):X + 4].max()), flush=True)
print('altitude max', int(e.max()), flush=True)
