"""Nuages du ciel « Nuageux » la nuit (choix de Raph, 26/12 : style C, dessiné à plat comme les montagnes) : base plate, bosses rondes, trois plans.
  python outils/nuages_nuit.py   -> site/img/nuages-nuit.webp (1800 x 460, transparent, se répète en largeur sans couture)"""
import numpy as np, cv2, os
from PIL import Image
W, H = 1800, 460; Y = np.mgrid[0:H, 0:W][0]/H
S = 2; rg = np.random.default_rng(11); C = np.zeros((H, W, 3)); A = np.zeros((H, W)); C[:] = (34, 48, 94)
def nuage(m, x, y, l, h):
    n = max(4, int(l/38)); 
    t = np.zeros_like(m)
    for j in range(n):
        u = (j+.5)/n*2-1; r = h*(.42+.58*(1-abs(u)**1.6))*rg.uniform(.78, 1.12); 
        for dx in (-W, 0, W): cv2.ellipse(t, (int((x+u*l*.42+dx)*S), int((y-r*.45)*S)), (int(r*1.05*S), int(r*S)), 0, 0, 360, 255, -1, cv2.LINE_AA)
    t[int(y*S):] = 0
    for dx in (-W, 0, W):
        a, b, e = int((x-l/2+dx)*S), int((x+l/2+dx)*S), int(h*.2*S); yy = int(y*S)-e
        cv2.rectangle(t, (a+e, yy-e), (b-e, yy+e), 255, -1); cv2.circle(t, (a+e, yy), e, 255, -1, cv2.LINE_AA); cv2.circle(t, (b-e, yy), e, 255, -1, cv2.LINE_AA)
    np.maximum(m, t, out=m)
for col, L in [((33, 47, 94), [(120, 120, 420, 60), (640, 70, 380, 52), (1130, 135, 460, 62), (1600, 80, 400, 54)]),
               ((47, 64, 118), [(330, 205, 380, 58), (900, 160, 330, 50), (1400, 230, 420, 60), (1770, 185, 260, 42)]),
               ((66, 85, 143), [(60, 265, 250, 40), (610, 270, 290, 44), (1120, 290, 230, 36), (1590, 300, 240, 36)])]:
    m = np.zeros((H*S, W*S), 'uint8')
    for q in L: nuage(m, *q)
    m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA)[..., None]/255.
    g = np.array(col, float)*(1.1-.22*Y[..., None]/.65); C = C*(1-m)+g*m; A = np.maximum(A, m[..., 0]*.96)


f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site', 'img', 'nuages-nuit.webp')
Image.fromarray(np.dstack([C, A*255]).clip(0, 255).astype('uint8'), 'RGBA').save(f, quality=80, alpha_quality=90, method=6); print(os.path.getsize(f)//1024, 'Ko')
