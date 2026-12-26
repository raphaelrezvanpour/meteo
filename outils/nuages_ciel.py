"""Nuages des ciels (choix de Raph, 26/12) : peu nuageux et éclaircies / nuageux dessinés à plat, comme les montagnes ; très nuageux et voilé en flou, comme le couvert.
  python outils/nuages_ciel.py   -> site/img/nuages-<temps>-<moment>.webp (1800 x 460, transparents, se répètent en largeur sans couture ; site/ciel.js, bancs())"""
import numpy as np, cv2, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site', 'img')
W, H, S = 1800, 460, 2
YY = np.mgrid[0:H, 0:W][0]/H
def nuage(m, x, y, l, h, rg):
    n = max(4, int(l/38)); t = np.zeros_like(m)
    for j in range(n):
        u = (j+.5)/n*2-1; r = h*(.42+.58*(1-abs(u)**1.6))*rg.uniform(.78, 1.12)
        for dx in (-W, 0, W): cv2.ellipse(t, (int((x+u*l*.42+dx)*S), int((y-r*.45)*S)), (int(r*1.05*S), int(r*S)), 0, 0, 360, 255, -1, cv2.LINE_AA)
    t[int(y*S):] = 0
    for dx in (-W, 0, W):
        a, b, e = int((x-l/2+dx)*S), int((x+l/2+dx)*S), int(h*.2*S); yy = int(y*S)-e
        cv2.rectangle(t, (a+e, yy-e), (b-e, yy+e), 255, -1); cv2.circle(t, (a+e, yy), e, 255, -1, cv2.LINE_AA); cv2.circle(t, (b-e, yy), e, 255, -1, cv2.LINE_AA)
    np.maximum(m, t, out=m)
def flou(nom, k, cols, op):   # voilé et très nuageux (Raph, 26/12) : ciel pris, nuages flous de la famille du couvert ; trois cercles par nuage, ou de longs fuseaux pour le voile
    rg = np.random.default_rng({'tres': 7, 'voile': 4}[k]); n, r0, r1, sg = {'tres': (50, 40, 67, 11), 'voile': (30, 80, 160, 6)}[k]
    P = np.zeros((H, W, 4), 'float32')   # couleurs prémultipliées
    for i in range(n):
        x, y, r = (i+rg.uniform(.1, .9))*W/n, ((i*5) % 8+rg.uniform(.1, .9))/8*330, rg.uniform(r0, r1); m = np.zeros((H, W), 'uint8')
        def e(cx, cy, a, b, t=0):
            for dx in (-W, 0, W): cv2.ellipse(m, (int(cx+dx), int(cy)), (int(a), int(b)), t, 0, 360, 255, -1, cv2.LINE_AA)
        if k == 'voile': e(x, y, r*1.7, r*.1, -3)
        else: e(x, y, r, r); e(x+r*.95, y+r*.22, r*.75, r*.75); e(x-r*.85, y+r*.28, r*.62, r*.62); e(x, y+r*.5, r*1.7, r*.42)
        a = m[..., None]/255.*rg.uniform(.55, .9)*op; P = P*(1-a)+np.dstack([np.ones((H, W, 3))*cols[i % 3], np.ones((H, W))*255])*a
    b = 4*sg; P = cv2.GaussianBlur(np.pad(P, ((0, 0), (b, b), (0, 0)), 'wrap').astype('float32'), (0, 0), sg)[:, b:-b]
    P = cv2.resize(P, (W//4, H//4), interpolation=cv2.INTER_AREA)   # du flou : un quart de la taille suffit, agrandi par le navigateur
    A = P[..., 3:]; C = P[..., :3]/np.maximum(A, .5)*255
    Image.fromarray(np.dstack([C, A]).clip(0, 255).astype('uint8'), 'RGBA').save(os.path.join(OUT, nom+'.webp'), quality=82, alpha_quality=90, method=6)
def tex(nom, plans):
    rg = np.random.default_rng(11); C = np.zeros((H, W, 3)); A = np.zeros((H, W)); C[:] = plans[0][0]
    for col, L in plans:
        m = np.zeros((H*S, W*S), 'uint8')
        for q in L: nuage(m, *q, rg)
        m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA)[..., None]/255.
        C = C*(1-m)+np.array(col, float)*(1.05-.12*YY[..., None])*m; A = A+(1-A)*m[..., 0]*.97
    Image.fromarray(np.dstack([C, A*255]).clip(0, 255).astype('uint8'), 'RGBA').save(os.path.join(OUT, nom+'.webp'), quality=82, alpha_quality=90, method=6)
F = {'passages': [[], [(300, 130, 260, 40), (1240, 110, 300, 44)], [(760, 235, 230, 36), (1620, 250, 210, 34)]],
 'eclaircies': [[(120, 120, 420, 60), (640, 70, 380, 52), (1130, 135, 460, 62), (1600, 80, 400, 54)], [(330, 205, 380, 58), (900, 160, 330, 50), (1400, 230, 420, 60), (1770, 185, 260, 42)], [(60, 265, 250, 40), (610, 270, 290, 44), (1120, 290, 230, 36), (1590, 300, 240, 36)]]}
COL = {'nuit': [(33, 47, 94), (47, 64, 118), (66, 85, 143)], 'jour': [(150, 187, 233), (180, 208, 242), (212, 229, 250)], 'aube': [(104, 88, 150), (170, 116, 158), (238, 172, 158)]}
FLOU = {'tres': {'nuit': [(51, 62, 96), (67, 80, 116), (82, 95, 134)], 'jour': [(127, 152, 184), (155, 177, 203), (183, 200, 219)], 'aube': [(92, 82, 128), (136, 104, 144), (188, 140, 150)]},
        'voile': {'nuit': [(62, 80, 136), (82, 104, 162), (106, 128, 184)], 'jour': [(255, 255, 255), (238, 244, 251), (211, 225, 241)], 'aube': [(214, 142, 158), (238, 170, 160), (252, 202, 176)]}}
for lum, c in COL.items():
    for k, P in F.items(): tex(f'nuages-{k}-{lum}', [(c[i], P[i]) for i in range(3)])
    for k in FLOU: flou(f'nuages-flou-{k}-{lum}', k, FLOU[k][lum], (.8 if lum == 'nuit' else .85)*(.5 if k == 'voile' else 1))
