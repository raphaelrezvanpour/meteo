"""Texture des nuages de nuit du ciel « Nuageux » (Raph, 26/12) : bruit fractal périodique en largeur, éclairé par la lune (haut), bords argentés.
  python outils/nuages_nuit.py   -> site/img/nuages-nuit.webp (1800 x 460, transparent, se répète en largeur)"""
import numpy as np, os
from PIL import Image
W, H = 1800, 460
r = np.random.default_rng(23)
def lisse(t): return t*t*t*(t*(t*6-15)+10)
def bruit(nx, ny, X, Y):   # bruit de gradient, périodique en x (nx cases) ; X en largeurs, Y en hauteurs
    a = r.random((ny+3, nx))*2*np.pi; gx, gy = np.cos(a), np.sin(a)
    x, y = (X*nx) % nx, np.clip(Y, -.2, 1.2)*ny+ .3*ny; x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x-x0, y-y0
    g = lambda i, j: gx[(y0+j) % (ny+3), (x0+i) % nx]*(fx-i)+gy[(y0+j) % (ny+3), (x0+i) % nx]*(fy-j)
    u, v = lisse(fx), lisse(fy)
    return (g(0,0)*(1-u)+g(1,0)*u)*(1-v)+(g(0,1)*(1-u)+g(1,1)*u)*v
def fbm(nx, ny, o, X, Y, p=.52):
    s = 0; a = 1
    for i in range(o): s = s+a*bruit(nx*2**i, ny*2**i, X, Y); a *= p
    return s
Y, X = np.mgrid[0:H, 0:W].astype(float); X /= W; Y /= H
wx, wy = fbm(5, 2, 4, X, Y), fbm(5, 2, 4, X, Y)
Xd, Yd = X+.018*wx, Y+.09*wy
base = fbm(5, 4, 3, Xd, Yd)                       # grands bancs et trouées
det = fbm(12, 8, 6, Xd, Yd, .52)                  # masses et volutes
d = base*1.1+det*.85
seuil = -.17+.62*np.clip((Y-.42)/.58, 0, 1)**1.3  # se défait vers le bas (la phrase)
dens = np.clip((d-seuil)/.95, 0, 1)
# lumière : épaisseur traversée vers la lune (haut, un peu à droite)
omb = np.zeros_like(dens); n = 26
for i in range(1, n+1):
    k = i*2.4; omb += np.roll(np.pad(dens, ((int(k), 0), (0, 0)), mode='edge')[:H], -int(k*.45), 1)*np.exp(-i/16)
lum = np.exp(-omb*.34)*.8+np.exp(-dens*6)*.42
lum = np.clip(lum*(.55+.95*np.clip(det*1.1+.42, 0, 1)), 0, 1)
A = 1-np.exp(-(dens*4.2)**1.35); A *= np.clip(Y/.02+.9, 0, 1)*np.clip((.82-Y)/.2, 0, 1)   # rien derrière la phrase
c0, c1, c2 = [np.array(c, float) for c in ((22, 32, 66), (74, 92, 142), (190, 204, 238))]
t = lum[..., None]; C = np.where(t < .5, c0+(c1-c0)*t*2, c1+(c2-c1)*(t-.5)*2)
im = np.dstack([C, A*255]).clip(0, 255).astype('uint8')
f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site', 'img', 'nuages-nuit.webp')
Image.fromarray(im, 'RGBA').save(f, quality=62, alpha_quality=70, method=6); print(f, os.path.getsize(f)//1024, 'Ko, couverture', round(float((A > .4).mean()), 2))
