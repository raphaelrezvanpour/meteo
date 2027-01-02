"""Fonds de carte fins, chargés seulement au zoom (Raph, 2/1/2027 : « quand on zoome, le fond de carte est flou »). Une seule fois, par le workflow relief-fin.yml.

Les fonds d'origine (site/img/terrain-24.webp et jour-24.jpg : 4096 x 2560, un point tous les 450 m ; hypso-24.webp : 1600 x 1000) gardent leurs couleurs et leur
ombrage : on leur ajoute seulement le détail qui leur manque, tiré des mêmes sources à un niveau plus fin.
  relief    : Terrain Tiles (Mapzen / AWS Open Data, terrarium), zoom 10 ;
  satellite : Sentinel-2 cloudless 2016 (EOX, CC BY 4.0), zoom 10.
Sortie : fond/<V>/ sur Cloudflare R2, tuiles de 512 px, deux niveaux : 1 = 8192 x 5120 (225 m), 2 = 16384 x 10240 (110 m) ;
  t<n>/<i>-<j>.webp : gris, 512 x 1024 : ombrage en haut (rouge de terrain.webp), altitude fine moins modèle en bas (vert de terrain.webp) ;
  j<n>/<i>-<j>.webp : image de jour ; h<n>/<i>-<j>.webp : altitude / 4 700 m (gris, hypso.webp) ; index.json : tuiles présentes (aucune en pleine mer).
Lu par site/carte.js (Carte.relief). Usage : python outils/relief_fin.py <dossier site/img> <sortie>"""
import io, json, math, os, sys, time
import numpy as np, cv2, requests
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; cv2.setNumThreads(4)
IMG, OUT = sys.argv[1], sys.argv[2]; V = 'r1'; LON0, L, LAT0 = -12.6, 24., 51.5; W, H, T, Z = 16384, 10240, 512, 10
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
N = 2 ** Z * 256 / 360; X0, Y0, E = (LON0 + 180) * N, (180 - my(LAT0)) * N, L * N / W      # coin haut gauche en pixels de la source, pixels de source par pixel de sortie
S = requests.Session(); S.headers['User-Agent'] = 'meteo-raphaelrezvanpour (fond de carte fin, un seul passage)'
S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=16))
TX = range(int(X0 // 256), int((X0 + L * N) // 256) + 1); TY = range(int(Y0 // 256), int((Y0 + L * .625 * N) // 256) + 1)
def mosaique(url, conv, forme, dt, n, garde=None):
    M = np.zeros((len(TY) * 256, len(TX) * 256) + forme, dt); rate = []
    def un(t):
        for e in range(6):
            try: r = S.get(url.format(z=Z, x=t[0], y=t[1]), timeout=40); r.raise_for_status(); return t, conv(np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB')))
            except Exception as ex: time.sleep(1.5 * (e + 1)); err = ex
        rate.append(t); print('manque', t, repr(err)[:120], flush=True); return t, None
    with ThreadPoolExecutor(n) as ex:
        for (x, y), a in ex.map(un, [(x, y) for x in TX for y in TY if garde is None or garde(x, y)]):
            if a is not None: M[(y - TY[0]) * 256:(y - TY[0] + 1) * 256, (x - TX[0]) * 256:(x - TX[0] + 1) * 256] = a
    if len(rate) > 5: raise SystemExit(f'{len(rate)} tuiles introuvables')
    return M
A = np.float64([[E, 0, X0 - TX[0] * 256 + .5 * E - .5], [0, E, Y0 - TY[0] * 256 + .5 * E - .5]])
pose = lambda M: cv2.warpAffine(M, A, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
bas = lambda a, k: cv2.resize(a, (W // k, H // k), interpolation=cv2.INTER_AREA)
haut = lambda a: np.maximum(cv2.resize(a.astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC), 0)
lit = lambda n: np.asarray(Image.open(os.path.join(IMG, n)).convert('RGB'))
t0 = time.time(); dit = lambda *a: print(f'[{time.time() - t0:5.0f} s]', *a, flush=True)
M = mosaique('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', lambda a: a[..., 0].astype('f4') * 256 + a[..., 1] + a[..., 2].astype('f4') / 256 - 32768, (), 'f4', 16)
# altitudes aberrantes (pics isolés de la source) : remplacées par la médiane voisine
md = cv2.medianBlur(M, 5); ab = np.abs(M - md) > 400; print('altitudes aberrantes :', int(ab.sum()), 'max', float(M.max()), flush=True); ab |= M > 4812; M[ab] = np.minimum(md, 4812)[ab]; del md, ab
alt = np.maximum(pose(M), 0); terre_s = {(x, y): bool((M[(y - TY[0]) * 256:(y - TY[0] + 1) * 256, (x - TX[0]) * 256:(x - TX[0] + 1) * 256] > .5).any()) for x in TX for y in TY}; del M; dit('altitude', alt.max())
c = lit('terrain-24.webp'); assert c.shape[:2] == (2560, 4096)
# ombrage : lumière du nord-ouest à 50°, pente x 3,2 (calé sur terrain.webp : pente x 4 à 450 m, r = 110 + 41 x ombrage)
mpp = (L / W * 111320 * np.cos(2 * np.arctan(np.exp(np.radians(my(LAT0) - (np.arange(H) + .5) / H * L * .625))) - np.pi / 2)).astype('f4')[:, None]
def ombre(a, m, k):
    gx = cv2.Sobel(a, cv2.CV_32F, 1, 0, ksize=3, scale=.125) / m; gy = cv2.Sobel(a, cv2.CV_32F, 0, 1, ksize=3, scale=.125) / m; al = math.radians(50); r2 = math.sqrt(.5)
    return (math.sin(al) + math.cos(al) * k * r2 * (gx + gy)) / np.sqrt(1 + k * k * (gx * gx + gy * gy))
o4 = ombre(bas(alt, 4), bas(np.repeat(mpp, W, 1), 4), 4.); m4 = c[..., 2] > 120
# terrain.webp est décalé d'environ une demi-maille (recadrage arrondi à l'époque) : décalage mesuré (parabole sur les corrélations), puis retiré du fond agrandi
K = {(dx, dy): float(np.corrcoef(np.roll(o4, (dy, dx), (0, 1))[m4], c[..., 0][m4])[0, 1]) for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))}
pic = lambda a, b, d: max(-1., min(1., (a - d) / (2 * (a - 2 * b + d)))); DX, DY = pic(K[-1, 0], K[0, 0], K[1, 0]), pic(K[0, -1], K[0, 0], K[0, 1]); print('décalage du relief :', round(DX, 2), round(DY, 2), K, flush=True)
cale = lambda a: cv2.warpAffine(a.astype('f4'), np.float64([[1, 0, DX], [0, 1, DY]]), (4096, 2560), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
c0, c1 = cale(c[..., 0]), cale(c[..., 1]); print('après :', round(float(np.corrcoef(o4[m4], c0[m4])[0, 1]), 4), flush=True)
a_, b_ = np.polyfit(o4[m4], c0[m4], 1); print('ombrage : r =', round(b_, 1), '+', round(a_, 1), 'x ombrage', flush=True)
of = ombre(alt, mpp, 3.2); R = haut(c0) + a_ * (of - haut(bas(of, 4))); del of; R = np.clip(R, 0, 255).astype('u1'); dit('ombrage')
G = np.clip(haut(c1) + (alt - haut(bas(alt, 4))) / 6, 0, 255).astype('u1'); HY = np.clip(alt / 4700 * 255, 0, 255).astype('u1'); dit('altitudes')
T4 = cv2.dilate((c[..., 2] > 40).astype('u1'), np.ones((5, 5), 'u1'))                          # terre, avec une petite marge
terre = T4.reshape(H // T, T // 4, W // T, T // 4).max((1, 3)).astype(bool); del alt
SAT = mosaique('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', lambda a: a, (3,), 'u1', 6, lambda x, y: any(terre_s.get((x + i, y + j)) for i in (-1, 0, 1) for j in (-1, 0, 1))); dit('satellite')
jr = lit('jour-24.jpg'); assert jr.shape[:2] == (2560, 4096); J = np.zeros((H, W, 3), 'u1'); S4 = bas(pose(SAT[..., 1]), 4).astype('f4')
for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)): print('calage satellite', dx, dy, round(float(np.corrcoef(np.roll(S4, (dy, dx), (0, 1))[m4], jr[..., 1][m4])[0, 1]), 4), flush=True)
for k in range(3):   # rapport au fond lissé : mêmes couleurs qu'avant, avec les détails
    f = pose(SAT[..., k]).astype('f4'); J[..., k] = np.clip(haut(jr[..., k]) * np.clip((f + 24) / (haut(bas(f, 4)) + 24), .55, 1.7), 0, 255).astype('u1')
del SAT; dit('image de jour')
I = {}; tot = {}
def ecrit(a):
    p, im, q = a; b = io.BytesIO(); Image.fromarray(im).save(b, 'webp', quality=q, method=5); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(b.getvalue()); return len(b.getvalue())
for n in (2, 1):
    if n == 1: R, G, HY = (cv2.resize(x, (W // 2, H // 2), interpolation=cv2.INTER_AREA) for x in (R, G, HY)); J = cv2.resize(J, (W // 2, H // 2), interpolation=cv2.INTER_AREA); terre = terre.reshape(terre.shape[0] // 2, 2, -1, 2).max((1, 3))
    h, w = terre.shape; I[n] = [''.join('1' if v else '0' for v in l) for l in terre]; Q = []
    for j in range(h):
        for i in range(w):
            if not terre[j, i]: continue
            s = np.s_[j * T:(j + 1) * T, i * T:(i + 1) * T]; b = os.path.join(OUT, 'fond', V)
            Q += [(f'{b}/t{n}/{i}-{j}.webp', np.vstack([R[s], G[s]]), 84), (f'{b}/j{n}/{i}-{j}.webp', J[s], 80), (f'{b}/h{n}/{i}-{j}.webp', HY[s], 88)]
    with ThreadPoolExecutor(4) as ex:
        for q, o in zip(Q, ex.map(ecrit, Q)): k = q[0].split('/')[-2]; a, b = tot.get(k, (0, 0)); tot[k] = a + 1, b + o
    dit('niveau', n, {k: f'{a} tuiles, {b / 1e6:.1f} Mo, {b / a / 1e3:.0f} ko' for k, (a, b) in tot.items()})
json.dump({'v': V, 'emp': L, 't': T, 'n': I}, open(os.path.join(OUT, 'fond', V, 'index.json'), 'w'), separators=(',', ':'))
