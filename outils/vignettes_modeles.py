#!/usr/bin/env python3
"""Vignettes illustrées des cartes des modèles : mini-cartes de France, palettes et habillages des vraies cartes.
python3 outils/vignettes_modeles.py [taille=108]  (depuis la racine du dépôt) -> site/img/mo-th-*.webp
Palettes reprises de site/carte.js (EMB_PAL) et site/pages/modeles.js ; dépend de numpy, opencv, cairocffi, matplotlib, pillow."""
import json, sys, math
import numpy as np, cv2, cairocffi as cairo
import matplotlib
matplotlib.use('Agg')
from matplotlib import contour as _c
import matplotlib.pyplot as plt

import re, os
OUT = 'site/img'; FIN = int(sys.argv[1]) if len(sys.argv) > 1 else 108
S = FIN * 3                      # rendu sur-échantillonné
FD = json.load(open('site/img/modeles-fond.json'))
_cj = open('site/carte.js', encoding='utf8').read()
def _pal(k):
    m = re.search(k + r": \{ a: (-?\d+), pas: (\d+), c: \[([^\]]+)\]", _cj); return {'a': int(m.group(1)), 'pas': int(m.group(2)), 'c': re.findall(r"'(#[0-9A-Fa-f]{6})'", m.group(3))}
PAL = {'t': _pal('t'), 'v': _pal('v')}
X0, Y0, CW = 290, 560, 1040      # cadre : la France métropolitaine et la Corse (coordonnées du fond des modèles)

def hx(c): c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
def step_pal(vals, a, pas, cols):   # palette à paliers (comme les cartes : un palier = une couleur)
    k = np.clip(np.floor((vals - a) / pas).astype(int), 0, len(cols) - 1); C = np.stack([hx(c) for c in cols]); return C[k]
def bins_pal(vals, gr, log=False):  # palette [[seuil, couleur]...] : couleur du dernier seuil franchi ; NaN sous le premier
    th = np.array([g[0] for g in gr], np.float32); C = np.stack([hx(g[1]) for g in gr])
    k = np.searchsorted(th, vals, side='right') - 1; out = C[np.clip(k, 0, len(gr) - 1)]; return out, k >= 0
def lerp_pal(vals, gr):             # palette continue
    th = np.array([g[0] for g in gr], np.float32); C = np.stack([hx(g[1]) for g in gr])
    return np.stack([np.interp(vals, th, C[:, i]) for i in range(3)], -1)

yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S       # 0..1, y vers le bas
rng = np.random.default_rng(7)
def bruit(echelle, amp, seed):
    r = np.random.default_rng(seed).standard_normal((S, S)).astype(np.float32)
    r = cv2.GaussianBlur(r, (0, 0), echelle * S); r /= (r.std() + 1e-6); return r * amp
def g(cx, cy, sx, sy=None, a=1.0): sy = sy or sx; return a * np.exp(-(((xx - cx) / sx) ** 2 + ((yy - cy) / sy) ** 2))
# relief schématique : Alpes, Pyrénées, Massif central, Vosges, Jura, Corse (coordonnées du cadre)
def P(x, y): return ((x - X0) / CW, (y - Y0) / CW)
ax, ay = P(1215, 1180); px_, py_ = P(640, 1585); mcx, mcy = P(870, 1200); vx, vy = P(1225, 860); cx_, cy_ = P(1365, 1590)
RELIEF = (np.maximum(g(ax, ay, .07, .17), g(ax - .02, ay + .1, .05, .08)) * 3200 + g(px_, py_, .2, .028) * 2600 + g(mcx, mcy, .08, .1) * 1200
          + g(vx, vy, .03, .06) * 1000 + g(cx_, cy_, .025, .05) * 1800)
RELIEF = np.maximum(0, RELIEF * (1 + bruit(.012, .35, 3)))

def surf(rgb):   # numpy (S,S,3) 0..255 -> surface cairo
    a = np.dstack([rgb[..., 2], rgb[..., 1], rgb[..., 0], np.full((S, S), 255, np.float32)]).clip(0, 255).astype(np.uint8)
    a = np.ascontiguousarray(a); s = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); s.get_data()[:] = a.tobytes(); s.mark_dirty(); return s

def ctx_from(rgb):
    s = surf(rgb); c = cairo.Context(s); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND); return s, c

def tr(xp, yp): return ((xp - X0) / CW * S, (yp - Y0) / CW * S)
def fond(c, coul, lw=1.0, fr=None):
    lw *= 1.35   # côtes, lacs (trait plein) ; frontières (tirets)
    c.set_source_rgba(*coul); c.set_line_width(lw * S / FIN)
    for L in FD['cotes'] + FD['lacs']:
        pts = [tr(L[i], L[i + 1]) for i in range(0, len(L), 2)]
        c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]
    c.stroke()
    if fr:
        c.set_source_rgba(*fr); c.set_line_width(.8 * S / FIN); c.set_dash([2.2 * S / FIN, 1.6 * S / FIN])
        for L in FD['frontieres']:
            pts = [tr(L[i], L[i + 1]) for i in range(0, len(L), 2)]
            c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]
        c.stroke(); c.set_dash([])

def lignes(c, champ, niveaux, coul, lw=1.0, dash=None):
    fig = plt.figure(); cs = plt.contour(np.arange(S), np.arange(S), champ, levels=niveaux); plt.close(fig)
    c.set_source_rgba(*coul); c.set_line_width(lw * 1.5 * S / FIN); c.set_dash(dash and [d * S / FIN for d in dash] or [])
    for segs in cs.allsegs:
        for sg in segs:
            if len(sg) < 2: continue
            c.move_to(*sg[0]); [c.line_to(*p) for p in sg[1:]]
    c.stroke(); c.set_dash([])

def lettre(c, t, x, y, taille, coul=(1, 1, 1, 1), ombre=(.05, .1, .18, .55)):
    c.select_font_face('DejaVu Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(taille * S / FIN)
    xb, yb, ew, eh = c.text_extents(t)[:4]; X = x * S - ew / 2 - xb; Y = y * S - eh / 2 - yb
    c.move_to(X, Y); c.text_path(t); c.set_source_rgba(*ombre); c.set_line_width(2.4 * S / FIN); c.stroke_preserve(); c.set_source_rgba(*coul); c.fill()

def ombrage(rgb, k=.28):   # relief ombré (lumière du nord-ouest), comme les cartes « omb »
    gy, gx = np.gradient(cv2.GaussianBlur(RELIEF, (0, 0), 1.2)); sh = -(gx + gy) / 60.0
    return rgb * (1 + np.clip(sh, -1, 1)[..., None] * k)

def sortie(s, nom):
    a = np.frombuffer(s.get_data(), np.uint8).reshape(S, S, 4)[..., :3].copy()
    a = cv2.resize(a, (FIN, FIN), interpolation=cv2.INTER_AREA)
    from PIL import Image; Image.fromarray(a[..., ::-1]).save(f'{OUT}/mo-th-{nom}.webp', quality=90)

TERRE = (np.zeros((S, S), np.uint8))
def masque_terre():
    m = np.zeros((S, S), np.uint8)
    for L in FD['cotes']:
        pts = np.array([tr(L[i], L[i + 1]) for i in range(0, len(L), 2)], np.int32)
        if len(pts) > 2 and abs(L[0] - L[-2]) + abs(L[1] - L[-1]) < 4: cv2.fillPoly(m, [pts], 1)
    return m
TERRE = np.ones((S, S), np.float32)   # pas de distinction terre/mer (côtes non fermées) : fond uni

SOMBRE = np.array([22, 32, 44], np.float32)     # fond sombre des cartes « fonce »
def mer_sombre(rgb, k=.0):
    return rgb

# ---------- 1. Température (2 m) : doux à l'ouest, froid au nord-est et en montagne ; isotherme 0 °C en tirets
T = 15 - 14 * xx * (1 - .4 * yy) - 4 * (1 - yy) * xx + 2 * yy - RELIEF * .0072 + bruit(.06, 1.3, 11)
rgb = step_pal(T, PAL['t']['a'], PAL['t']['pas'], PAL['t']['c']); rgb = ombrage(rgb)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .55), .9, (.05, .09, .14, .45)); lignes(c, T, [0], (.12, .16, .45, .95), 1.2, [3, 2]); sortie(s, 't2m')

# ---------- 2. Masse d'air 850 hPa : langue chaude du sud-ouest, air froid au nord ; isobares blanches
T8 = 3 + 15 * np.exp(-(((xx - .15) - (yy - .95) * .55) ** 2) / .09) * (.35 + .75 * yy) - 4 * (1 - yy) * xx + bruit(.07, .9, 21)
rgb = step_pal(T8, PAL['t']['a'], PAL['t']['pas'], PAL['t']['c'])
Pm = 1012 + 14 * np.exp(-((xx - 1.2) ** 2 / .5 + (yy - .8) ** 2 / .3)) - 22 * np.exp(-((xx + .25) ** 2 / .35 + (yy + .2) ** 2 / .2)) + bruit(.1, .8, 22)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .5), .9); lignes(c, Pm, np.arange(985, 1040, 6), (1, 1, 1, .95), 1.1); sortie(s, 't850')

# ---------- 3. Pression : dépression au large de la Bretagne, anticyclone à l'est ; couleurs selon la pression, isobares, A / D
Pm = 1013 + 20 * np.exp(-((xx - .95) ** 2 + (yy - .62) ** 2) / .16) - 32 * np.exp(-((xx - .02) ** 2 + (yy - .2) ** 2) / .07) + bruit(.08, .6, 31)
PMER = [[970, '#3B1E73'], [980, '#4A3AA8'], [990, '#3F67D0'], [1000, '#3E95DA'], [1007, '#5CC0D2'], [1013, '#8ED6B0'], [1018, '#CFE08A'], [1023, '#F2D36A'], [1028, '#F4AE55'], [1034, '#EE8448'], [1041, '#D65A40'], [1048, '#A8344A']]
rgb = lerp_pal(Pm, PMER)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .45), .9); lignes(c, Pm, np.arange(980, 1040, 6), (1, 1, 1, .95), 1.1)
lettre(c, 'D', .17, .26, 22); lettre(c, 'A', .76, .62, 22); sortie(s, 'pmer')

# ---------- 4. Rafales : coup de vent sur le nord-ouest, faiblissant dans les terres ; flèches du vent moyen
VP = [[PAL['v']['a'] + k * PAL['v']['pas'], col] for k, col in enumerate(PAL['v']['c'])]
Gu = 22 + 95 * np.exp(-((xx + .05) ** 2 / .12 + (yy - .2) ** 2 / .16)) + 45 * np.exp(-((xx - .7) ** 2 / .025 + (yy - .95) ** 2 / .03)) + bruit(.04, 6, 41)
Gu = np.where(TERRE > 0, Gu * .8, Gu)
rgb = step_pal(Gu, PAL['v']['a'], PAL['v']['pas'], PAL['v']['c']); rgb = ombrage(rgb, .12)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .5), .9)
c.set_source_rgba(.055, .125, .2, .85); c.set_line_width(1.9 * S / FIN)
for j in range(3):
    for i in range(3):
        x0, y0 = (i + .5) / 3 * S, (j + .5) / 3 * S; ang = math.radians(-35 + 8 * (i - j)); L = (.085 + .03 * (1 - (i + j) / 4)) * S
        dx, dy = math.cos(ang) * L, math.sin(ang) * L; c.move_to(x0 - dx, y0 - dy); c.line_to(x0 + dx, y0 + dy); c.stroke()
        h = .06 * S; a1, a2 = ang + math.pi * .82, ang - math.pi * .82
        c.move_to(x0 + dx + math.cos(a1) * h, y0 + dy + math.sin(a1) * h); c.line_to(x0 + dx, y0 + dy); c.line_to(x0 + dx + math.cos(a2) * h, y0 + dy + math.sin(a2) * h); c.stroke()
sortie(s, 'rafales')

# ---------- 5. Limite pluie-neige : basse au nord-est, haute au sud ; hachures là où le relief dépasse la limite
LPN = [[0, '#3A1C7A'], [300, '#3F33B8'], [600, '#2F5FE0'], [900, '#2E8BEA'], [1200, '#2DB7E0'], [1500, '#34CDB0'], [1800, '#5BCF72'], [2100, '#A6D84E'], [2400, '#EAD94A'], [2700, '#F6B13C'], [3000, '#F27A36'], [3300, '#E04436'], [3600, '#B5243F']]
Ln = 300 + 2100 * yy - 900 * xx + 300 * (1 - xx) * yy + bruit(.07, 100, 51)
Lb = np.round(Ln / 200) * 200
rgb, ok = bins_pal(Lb, LPN); rgb = ombrage(rgb, .18)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .5), .9)
hm = cv2.dilate(((RELIEF * 1.2 > Ln) & (RELIEF > 300)).astype(np.uint8), np.ones((5, 5), np.uint8))
pat = ((np.add.outer(np.arange(S), np.arange(S)) % int(.075 * S)) < .026 * S).astype(np.uint8)
H = (hm * pat).astype(bool)
a = np.frombuffer(s.get_data(), np.uint8).reshape(S, S, 4); a[H] = (255, 255, 255, 255)
sortie(s, 'neige')

# ---------- 6. Isotherme 0 °C : air doux au sud-ouest (haut), froid au nord-est (bas) ; couleurs de la limite pluie-neige, relief ombré
ISO0 = LPN + [[4000, '#8A1A4A'], [4400, '#62164F']]
Z0 = 700 + 2300 * (yy * .7 + (1 - xx) * .5) - 900 * xx * (1 - yy) + bruit(.07, 120, 61)
Zb = np.floor(Z0 / 200) * 200
rgb, ok = bins_pal(Zb, ISO0); rgb = ombrage(rgb, .3)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .5), .9); sortie(s, 'iso0')

# ---------- 7. Altitude 500 hPa : thalweg sur la France, dorsale à l'est ; lignes sombres (géopotentiel) et isobares blanches
Z5 = 548 + 30 * yy + 14 * (np.sin((xx * 1.6 - .15) * math.pi) ** 2) * (1 - .4 * yy) - 10 * np.exp(-((xx - .35) ** 2) / .03) * (1 - yy) + bruit(.08, .8, 71)
Z5G = [[500, '#2A1660'], [516, '#3A2E9C'], [528, '#2F5FC4'], [540, '#2E92D2'], [550, '#36BCC0'], [558, '#76CE96'], [566, '#E2D15C'], [574, '#F29A43'], [582, '#DE5A3C'], [594, '#9C2338']]
rgb = lerp_pal(np.floor(Z5 / 4) * 4, Z5G)
s, c = ctx_from(rgb); fond(c, (.05, .09, .14, .45), .9); lignes(c, Z5, np.arange(520, 600, 8), (.08, .1, .18, .85), 1.1)
sortie(s, 'z500')

# ---------- 8. Cumul : bande pluvieuse Bretagne -> nord-est, gros cumul sur les Cévennes ; fond sombre uni
CU = [[.5, '#1E4FB8'], [2, '#2F7DF0'], [5, '#2FC3E8'], [10, '#3DDC97'], [20, '#C8E04A'], [40, '#F2B23A'], [70, '#F0643C'], [100, '#D03B8C'], [150, '#9B3BD0']]
d = ((yy - (.25 + .45 * xx)) * math.cos(.4)) ** 2
Cu = 18 * np.exp(-d / .012) * (1 + bruit(.04, .35, 81)) + 90 * np.exp(-((xx - .6) ** 2 / .012 + (yy - .75) ** 2 / .006)) + 30 * np.exp(-((xx - .92) ** 2 / .01 + (yy - .58) ** 2 / .03))
Cu = np.where(Cu > 0, Cu, 0)
col, ok = bins_pal(Cu, CU); rgb = np.where(ok[..., None], col, np.where(TERRE[..., None] > 0, np.array([34, 46, 60], np.float32), np.array([16, 26, 38], np.float32)))
s, c = ctx_from(rgb); fond(c, (.75, .82, .9, .45), .9); sortie(s, 'cumul')

# ---------- 9. Pluie et neige (accueil) : nuages gris, pluie en bleu, neige en blanc sur les Alpes
CI = [[.1, '#2C76B1'], [.2, '#2E8DCA'], [.5, '#42A9E1'], [1, '#70CCEE'], [2.5, '#C9E6C1'], [5, '#FFCD75'], [10, '#FEA35C'], [15, '#FC825C'], [25, '#EE544E'], [40, '#BE2A38'], [60, '#9B1B30']]   # classes et couleurs de la page Modèles (PRB, PLC de site/pages/modeles.js)
base = np.where(TERRE[..., None] > 0, np.array([58, 70, 84], np.float32), np.array([28, 40, 56], np.float32))
neb = np.clip(bruit(.07, .35, 91) + 1.25 * np.exp(-((yy - (.2 + .5 * xx)) ** 2) / .045) - .35, 0, 1)
rgb = base * (1 - neb[..., None] * .7) + np.array([200, 206, 214], np.float32) * neb[..., None] * .7
Pr = 2.2 * np.exp(-((yy - (.24 + .5 * xx)) ** 2) / .006) * np.clip(1 + bruit(.03, .6, 92), 0, 3) + 9 * np.exp(-((xx - .3) ** 2 / .004 + (yy - .38) ** 2 / .004))
col, ok = bins_pal(Pr, CI); rgb = np.where(ok[..., None], col, rgb)
sn = (np.exp(-((yy - (.24 + .5 * xx)) ** 2) / .01) * (RELIEF > 900) * (1 + bruit(.02, .5, 93))) > .55
rgb = np.where(sn[..., None], np.array([246, 248, 252], np.float32), rgb)
s, c = ctx_from(rgb); fond(c, (.85, .9, .95, .45), .9); sortie(s, 'precip')

# ---------- 10. Nuages (étages) : bas en blanc, moyens en bleu, hauts en violet, sur fond sombre
rgb = np.where(TERRE[..., None] > 0, np.array([30, 42, 56], np.float32), np.array([14, 22, 34], np.float32))
def couche(seed, cx, cy, sx, sy, seuil):
    f = g(cx, cy, sx, sy) + bruit(.035, .28, seed); return np.clip((f - seuil) / .25, 0, 1)
def couche(seed, cx, cy, sx, sy, seuil, ang=0):
    u = (xx - cx) * math.cos(ang) + (yy - cy) * math.sin(ang); v = -(xx - cx) * math.sin(ang) + (yy - cy) * math.cos(ang)
    f = np.exp(-((u / sx) ** 2 + (v / sy) ** 2)) + bruit(.06, .16, seed) + bruit(.018, .12, seed + 7); return np.clip((f - seuil) / .22, 0, 1)
hi = couche(101, .72, .22, .5, .13, .3, -.5); mi = couche(102, .3, .45, .45, .16, .3, .7); lo = couche(103, .55, .78, .5, .14, .3, -.25)
for m, col in ((hi, (176, 120, 226)), (mi, (82, 140, 232)), (lo, (242, 245, 250))):
    rgb = rgb * (1 - m[..., None] * .92) + np.array(col, np.float32) * m[..., None] * .92
s, c = ctx_from(rgb); fond(c, (.8, .86, .92, .4), .9); sortie(s, 'nuages')

# ---------- 11. Orages : énergie (CAPE) sur la Méditerranée et le sud-est
OR = [[50, '#2D5A8C'], [200, '#3FC0A0'], [500, '#E2D15C'], [1000, '#F29A43'], [2000, '#E04A3A'], [3000, '#B0207A']]
Ca = 3400 * np.exp(-((xx - .72) ** 2 / .035 + (yy - .95) ** 2 / .025)) + 1100 * np.exp(-((xx - .42) ** 2 / .03 + (yy - .85) ** 2 / .02)) + 30 * bruit(.05, 1, 111)
col, ok = bins_pal(Ca, OR); rgb = np.where(ok[..., None], col, np.where(TERRE[..., None] > 0, np.array([34, 46, 60], np.float32), np.array([16, 26, 38], np.float32)))
s, c = ctx_from(rgb); fond(c, (.75, .82, .9, .45), .9); sortie(s, 'orages')
# ---------- 12. Cumul de neige : de la neige sur les massifs (Alpes, Pyrénées, Massif central, Vosges, Jura, Corse), un peu en plaine au nord-est ; fond sombre uni.
# Paliers et couleurs : ceux de la page (CNB, CNC de site/pages/modeles.js)
_mj = open('site/pages/modeles.js', encoding='utf8').read()
CNB = [float(x) for x in re.search(r"CNB = \[([^\]]+)\]", _mj).group(1).split(',')]; CNC = re.findall(r"'(#[0-9A-Fa-f]{6})'", re.search(r"CNC = \[([^\]]+)\]", _mj).group(1))
Ne = RELIEF / 2600 * 85 * (1 + bruit(.03, .25, 121)) + 4 * np.exp(-((xx - .85) ** 2 / .05 + (yy - .12) ** 2 / .04)) * (1 + bruit(.05, .4, 122))
col, ok = bins_pal(Ne, list(zip(CNB, CNC))); rgb = np.where(ok[..., None], col, np.where(TERRE[..., None] > 0, np.array([34, 46, 60], np.float32), np.array([16, 26, 38], np.float32)))
s, c = ctx_from(rgb); fond(c, (.75, .82, .9, .45), .9); sortie(s, 'cumneige')
print('ok')
