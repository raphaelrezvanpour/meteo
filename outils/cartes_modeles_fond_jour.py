"""Cartes des modèles : fonds fixes du jour et de la nuit, sur la fenêtre des cartes (-7,8..12,2 E, 38,4..54,8 N, Mercator), faits une fois.
- site/img/modeles-jour.webp : vue du ciel de jour, Sentinel-2 cloudless 2016 par EOX (CC BY 4.0), comme img/jour.jpg de la carte Prévision ;
- modeles-nuit.png : lumières des villes la nuit (NASA Black Marble 2016, domaine public), 1080 px de large ; rangée ensuite dans le canal G
  de site/img/modeles-terrain.webp (R = relief ombré de img/modeles-ombrage.webp, B = terre de outils/cartes_modeles_terre.png).
Usage : python outils/cartes_modeles_fond_jour.py [sortie] (défaut cartes_modeles/). Le site lit les deux images dans img/."""
import io, math, os, sys, time, numpy as np, requests
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
OUT = sys.argv[1] if len(sys.argv) > 1 else 'cartes_modeles'; os.makedirs(OUT, exist_ok=True)
RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8; W = 1620
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
SC = W / (LO1 - LO0); H = int(round((my(LA1) - my(LA0)) * SC))
def grille(wo, ho):
    """lon, lat (degrés) du centre de chaque pixel d'une image wo x ho couvrant la fenêtre."""
    x = (np.arange(wo) + .5) * W / wo; y = (np.arange(ho) + .5) * H / ho
    lon = LO0 + x / SC; m = my(LA1) - y / SC; lat = np.degrees(2 * np.arctan(np.exp(np.radians(m))) - np.pi / 2); return lon, lat, m
def get(u, essais=5):
    for k in range(essais):
        try:
            r = requests.get(u, timeout=120, headers={'User-Agent': 'embellie-cartes/1.0'})
            if r.status_code == 200: return r.content
            print('  ', r.status_code, u[-80:], flush=True)
            if r.status_code == 404: return None
        except requests.RequestException as e: print('  essai', k, repr(e)[:100], flush=True)
        time.sleep(3 * (k + 1))
    return None

# 1. jour : tuiles WMTS EOX (Web Mercator, même projection que la carte), niveau 8 (≈ 600 m / pixel), assemblées puis rééchantillonnées
Z = 8; N = 256 * 2 ** Z; WJ = 2160; HJ = int(round(WJ * H / W))
X0, X1 = (LO0 + 180) / 360 * N, (LO1 + 180) / 360 * N
Y = lambda m: (1 - np.radians(m) / np.pi) / 2 * N
Y0, Y1 = Y(my(LA1)), Y(my(LA0))
tx0, tx1, ty0, ty1 = int(X0 // 256), int(X1 // 256), int(Y0 // 256), int(Y1 // 256)
URLS = ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg']
mos = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, 3), 'u1'); t0 = time.time(); n = 0; modele = None
for ty in range(ty0, ty1 + 1):
    for tx in range(tx0, tx1 + 1):
        b = None
        for u in ([modele] if modele else URLS):
            b = get(u.format(z=Z, x=tx, y=ty))
            if b: modele = u; break
        if b is None: print('tuile absente', tx, ty, flush=True); continue
        mos[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')); n += 1
print('jour :', n, 'tuiles en', round(time.time() - t0), 's', modele, flush=True)
sub = Image.fromarray(mos).crop((int(X0 - tx0 * 256), int(Y0 - ty0 * 256), int(math.ceil(X1 - tx0 * 256)), int(math.ceil(Y1 - ty0 * 256))))
jour = sub.resize((WJ, HJ), Image.LANCZOS)
jour.save(f'{OUT}/modeles-jour.webp', quality=82, method=6); print('modeles-jour.webp', jour.size, os.path.getsize(f'{OUT}/modeles-jour.webp') // 1000, 'ko', flush=True)

# 2. nuit : Black Marble 2016 en gris, tuiles 500 m (B1 : 90 O-0, C1 : 0-90 E, 90 N-0), équirectangulaires -> Mercator de la carte
WT, HT = 1080, int(round(1080 * H / W)); lon, lat, _ = grille(WT, HT); LON, LAT = np.meshgrid(lon, lat)
BM = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_{t}_gray.jpg'
nuit = np.zeros((HT, WT), 'f4')
for t, l0 in (('B1', -90), ('C1', 0)):
    b = get(BM.format(t=t))
    if b is None: print('Black Marble absent', t, flush=True); continue
    im = Image.open(io.BytesIO(b)).convert('L'); w, h = im.size; k = w / 90.; print('Black Marble', t, im.size, flush=True)
    sel = (LON >= l0) & (LON < l0 + 90)
    if not sel.any(): continue
    c0, c1 = int((max(LO0, l0) - l0) * k) - 4, int((min(LO1, l0 + 90) - l0) * k) + 4; r0, r1 = int((90 - LA1) * k) - 4, int((90 - LA0) * k) + 4
    c0, r0 = max(c0, 0), max(r0, 0); c1, r1 = min(c1, w), min(r1, h)
    a = np.asarray(im.crop((c0, r0, c1, r1))).astype('f4'); del im
    # moyenne sur la taille d'un pixel de sortie (≈ 2,3 km) pour éviter le crénelage, puis lecture bilinéaire
    from scipy.ndimage import uniform_filter, map_coordinates
    a = uniform_filter(a, size=max(1, int(round(k * (LO1 - LO0) / WT))))
    R = (90 - LAT[sel]) * k - r0 - .5; C = (LON[sel] - l0) * k - c0 - .5
    nuit[sel] = map_coordinates(a, [R, C], order=1, mode='nearest')
Image.fromarray(np.clip(nuit, 0, 255).round().astype('u1')).save(f'{OUT}/modeles-nuit-brut.png')   # pour régler le seuil
nuit = np.clip((nuit - 18) * 1.25, 0, 255)   # fond du capteur retiré, comme img/lumieres.jpg
Image.fromarray(nuit.round().astype('u1')).save(f'{OUT}/modeles-nuit.png', optimize=True)
print('modeles-nuit.png', (WT, HT), os.path.getsize(f'{OUT}/modeles-nuit.png') // 1000, 'ko', flush=True)
