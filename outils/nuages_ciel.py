"""Nuages des ciels dessinés à plat, comme les montagnes (style C, choix de Raph, 26/12) : peu nuageux, éclaircies / nuageux, très nuageux, couvert et voilé.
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
def trait(m, x, y, l, e, rg):   # voile : grands fuseaux très plats, effilés, par paquets
    for k in range(3):
        xx, ll, yy = x+rg.uniform(-.3, .3)*l, l*rg.uniform(.55, 1), y+k*e*2.1
        for dx in (-W, 0, W): cv2.ellipse(m, (int((xx+dx)*S), int(yy*S)), (int(ll/2*S), int(e*rg.uniform(.7, 1.1)*S)), rg.uniform(-1.6, .4), 0, 360, 255, -1, cv2.LINE_AA)
def plafond(m, y, n, h, d, rg):   # couvert : plafond continu, bosses rondes en dessous
    cv2.rectangle(m, (0, 0), (W*S, int(y*S)), 255, -1)
    for i in range(n):
        x, r, a = (i+.5)*W/n+d+rg.uniform(-30, 30), W/n*rg.uniform(.55, .85), h*rg.uniform(.6, 1.15)
        for dx in (-W, 0, W): cv2.ellipse(m, (int((x+dx)*S), int(y*S)), (int(r*S), int(a*S)), 0, 0, 360, 255, -1, cv2.LINE_AA)
def tex(nom, plans, f=nuage, op=.97):
    rg = np.random.default_rng(11); C = np.zeros((H, W, 3)); A = np.zeros((H, W)); C[:] = plans[0][0]
    for col, L in plans:
        m = np.zeros((H*S, W*S), 'uint8')
        for q in L: f(m, *q, rg)
        m = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA)[..., None]/255.
        C = C*(1-m)+np.array(col, float)*(1.05-.12*YY[..., None])*m; A = A+(1-A)*m[..., 0]*op
    Image.fromarray(np.dstack([C, A*255]).clip(0, 255).astype('uint8'), 'RGBA').save(os.path.join(OUT, nom+'.webp'), quality=82, alpha_quality=90, method=6)
F = {'passages': [[], [(300, 130, 260, 40), (1240, 110, 300, 44)], [(760, 235, 230, 36), (1620, 250, 210, 34)]],
 'eclaircies': [[(120, 120, 420, 60), (640, 70, 380, 52), (1130, 135, 460, 62), (1600, 80, 400, 54)], [(330, 205, 380, 58), (900, 160, 330, 50), (1400, 230, 420, 60), (1770, 185, 260, 42)], [(60, 265, 250, 40), (610, 270, 290, 44), (1120, 290, 230, 36), (1590, 300, 240, 36)]],
 'tres': [[(60, 95, 470, 84), (520, 70, 420, 70), (900, 110, 500, 88), (1340, 74, 430, 72), (1660, 118, 420, 78)], [(270, 185, 440, 70), (720, 160, 380, 60), (1130, 200, 460, 72), (1540, 172, 400, 62)], [(30, 262, 330, 50), (480, 285, 380, 54), (900, 248, 300, 46), (1280, 296, 360, 52), (1690, 258, 290, 44)]],
 'couvert': [[(250, 9, 46, 0)], [(168, 7, 44, 60)], [(82, 8, 40, 20)]],
 'voile': [[(250, 50, 900, 15), (1200, 85, 1000, 16)], [(700, 160, 950, 12), (1600, 190, 800, 12)], [(300, 262, 620, 8), (1180, 280, 700, 8)]]}
COL = {'nuit': {'': [(33, 47, 94), (47, 64, 118), (66, 85, 143)], 'tres': [(38, 47, 80), (52, 63, 101), (70, 82, 122)], 'couvert': [(66, 75, 101), (54, 62, 86), (43, 50, 71)]},
       'jour': {'': [(150, 187, 233), (180, 208, 242), (212, 229, 250)], 'tres': [(132, 160, 196), (156, 181, 211), (184, 203, 226)], 'couvert': [(120, 133, 154), (106, 119, 140), (91, 104, 126)]},
       'aube': {'': [(104, 88, 150), (170, 116, 158), (238, 172, 158)], 'tres': [(84, 78, 124), (128, 100, 142), (186, 140, 148)], 'voile': [(214, 142, 158), (238, 170, 160), (252, 202, 176)]}}
for lum in COL:
    for k, P in F.items():
        if k == 'couvert' and lum == 'aube': continue   # ciel couvert : l'aube ne se voit pas
        c = COL[lum].get(k, COL[lum]['']); tex(f'nuages-{k}-{lum}', [(c[i], P[i]) for i in range(3)], {'voile': trait, 'couvert': plafond}.get(k, nuage), .42 if k == 'voile' else .97)
