"""Cartes des modèles : à partir des champs AROME extraits (cartes_modeles_extrait.py), fabrique pour chaque échéance
- un fond raster webp par carte (cumul de précipitations, pluie et neige de l'heure, température 2 m, rafales, nuages, limite pluie-neige,
  neige au sol (si le modèle la donne : champ sd), neige fraîche des 24 dernières heures,
  CAPE, pression, isotherme 0 °C, géopotentiel 500 hPa, température 850 hPa) ;
- les champs lissés des isolignes (iso_<champ>_hXX.bin, 0,2°) : pression, géopotentiel 500, T 850, T 2 m, limite pluie-neige, isotherme 0 °C ;
  le navigateur les interpole entre deux heures et retrace les lignes à chaque image ;
- un petit json (lignes_hXX.json) : centres A/D ; les flèches du vent à 10 m (vent_hXX.json) ;
- les champs de mouvement entre heures consécutives (flux_<carte>.webp : pluie et neige, nuages, rafales), pour faire glisser les images ;
- pour le cumul « depuis maintenant » : la pluie, la neige et le grésil de chaque heure en valeurs (pcum_hXX.webp) et le fond terre/mer (fond_base.webp) ;
- le vent à 10 m sur la grille des isolignes (iso_u10, iso_v10) pour les filets animés ;
- les nuages bas, moyens, hauts et la pluie sur sol gelé en valeurs (ciel_hXX.webp), pour les cartes dessinées par le navigateur comme la carte Prévision ;
- les valeurs au point de chaque carte (val_<carte>_hXX.bin, int16, grille de 0,25° sur la fenêtre) pour la lecture au survol ;
- la température à 2 m et les rafales en valeurs, fines (fin_<carte>_hXX.webp, 8 bits sans perte, ≈ la maille d'AROME) : le navigateur les découpe
  en paliers nets (2 °C, 10 km/h) avec la palette commune du site, sans escalier ; neige au sol, neige fraîche et orages en « coordonnée de classe »
  (fin_<carte>, voir fincl) ; 500 hPa et courant-jet coloriés à partir de leur grille d'isolignes (iso_z500, iso_vj) : plus d'image déjà coloriée
  pour ces cartes — « cartes nettes », nettes à tout zoom.
Les lignes et étiquettes sont dessinées par le navigateur. Usage : python outils/cartes_modeles_rendu.py <dossier des champs> <sortie>
Entrées fixes (versionnées, faites une fois par cartes_modeles_fond.py) : outils/cartes_modeles_terre.png, outils/cartes_modeles_relief_h.npz."""
import json, math, os, sys, time, datetime as dt, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, minimum_filter, maximum_filter, distance_transform_edt
from PIL import Image
import cv2
SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); t0 = time.time(); RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
M = json.load(open(f'{SRC}/mesures.json')); AROME = '0025' in M['grilles']; G = M['grilles']['0025' if AROME else 'fin']   # autres modèles : outils/cartes_modeles_multi.py, une seule grille native
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8; W = 1620   # fenêtre et largeur de la carte : les mêmes que cartes_modeles_fond.py (site/img/modeles-fond.json)
EU = M.get('zone') == 'europe'   # vue Europe-Atlantique (outils/cartes_modeles_multi.py, <champs>/europe/) : pression, 500 hPa et courant-jet seulement
if EU: LO0, LO1, LA0, LA1 = -60., 40., 25., 72.   # le même cadre que site/img/modeles-fond-europe.json (outils/cartes_modeles_fond_europe.py)
SC = W / (LO1 - LO0); H = round((math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA1) / 2))) - math.degrees(math.log(math.tan(math.pi / 4 + math.radians(LA0) / 2)))) * SC)
WI, HI = round(W * 2 / 3), round(H * 2 / 3)   # images : 2/3 de la carte vectorielle (≈ 1,4 pixel par maille AROME), agrandies par le navigateur
TERRE = np.asarray(Image.open(f'{RAC}/outils/cartes_modeles_terre{"_europe" if EU else ""}.png').resize((WI, HI), Image.BOX)).astype('f4') / 255
HA = np.load(f'{RAC}/outils/cartes_modeles_relief_h.npz')['h'].astype('f4'); HA[HA > 9000] = 0   # relief du modèle AROME (m), 0,05°
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
iy = lambda y: np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
LON = LO0 + (np.arange(WI) + .5) / SC * W / WI; LAT = iy(my(LA1) - (np.arange(HI) + .5) / SC * H / HI)
def pasg(Z): return 1 if Z.shape == (G['nj'], G['ni']) else 2   # AROME : champs fins (0,025°) ou à demi-résolution (0,05°)
def res(Z): return G['dlo'] * pasg(Z)   # maille du champ, en degrés
def axes(Z):
    s = pasg(Z)
    return G['la0'] + (1 if G['jpos'] else -1) * G['dla'] * s * np.arange(Z.shape[0]), G['lo0'] + G['dlo'] * s * np.arange(Z.shape[1])
def comble(Z, hors):
    """Remplit les points hors domaine avec la valeur valide la plus proche (évite que le lissage y fasse « couler » des zéros)."""
    Z = np.where(hors | ~np.isfinite(Z), np.nan, Z.astype('f4'))
    if not np.isnan(Z).any(): return Z
    i = distance_transform_edt(np.isnan(Z), return_distances=False, return_indices=True); return Z[tuple(i)]
def ech(Z, pas=1):
    """Champ du modèle → pixels de la carte (Mercator), bilinéaire ; pas = 2 : un pixel sur deux (demi-résolution)."""
    la, lo = axes(Z); R, C = np.meshgrid((LAT[::pas] - la[0]) / (la[1] - la[0]), (LON[::pas] - lo[0]) / (lo[1] - lo[0]), indexing='ij')
    return map_coordinates(np.nan_to_num(Z.astype('f4')), [R, C], order=1, mode='nearest')
def rampe(stops):
    v = np.array([s[0] for s in stops], 'f4'); c = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], 'f4')
    return lambda x: np.stack([np.interp(x, v, c[:, i]) for i in range(3)], -1)
# palettes (les mêmes valeurs que la légende de site/pages/modeles.js)
MER, SOL = np.array([9, 22, 33], 'f4'), np.array([27, 43, 56], 'f4'); FOND = SOL * TERRE[..., None] + MER * (1 - TERRE[..., None])
PL_H = rampe([(.1, '#2F6FE0'), (.5, '#3D8BFF'), (1, '#2FC3E8'), (2, '#3DDC97'), (4, '#F2DE4A'), (8, '#FF9A3C'), (16, '#FF4D4D'), (32, '#E040FB')])
NE_H = rampe([(.1, '#7F50F5'), (.5, '#9C7BFF'), (1, '#B7A2FF'), (2, '#E2D8FF'), (4, '#FFFFFF')])   # neige : violet vif (variante B)
PL_C = rampe([(.5, '#1E4FB8'), (2, '#2F7DF0'), (5, '#2FC3E8'), (10, '#3DDC97'), (20, '#C8E04A'), (40, '#F2B23A'), (70, '#F0643C'), (100, '#D03B8C'), (150, '#9B3BD0')])
NE_C = rampe([(.5, '#5626D8'), (2, '#6A36F2'), (5, '#7E4FFF'), (10, '#9068FF'), (20, '#A283FF'), (40, '#B49DFF'), (80, '#C4B3FF'), (200, '#D2C5FF')])   # même palette que NEIGE_C de site/pages/modeles.js (violette jusqu'au bout, plus de blanc)
GRE = rampe([(.1, '#C87A2E'), (1, '#F0A048'), (5, '#FFC977')]); VERG = np.array([255, 61, 127], 'f4')
# palettes communes du site, une couleur par palier (les mêmes classes que window.EMB_PAL de site/carte.js : accueil et Cartes des modèles)
TCL = ['#40125E', '#461569', '#4C1874', '#521B7F', '#581E8A', '#592193', '#55269B', '#502AA4', '#4C2FAC', '#4834B4', '#433CBC', '#3D46C4', '#3852CC', '#325CD4', '#2F6ADB',
       '#2F78E1', '#2F88E7', '#3A99EC', '#52AEF0', '#83CAF4', '#A9DDF7', '#1FA08A', '#2EAC79', '#3DB868', '#5CC25B', '#7BCB4E', '#9ED246', '#C2DA3E', '#DBDC3C', '#F4DE3A',
       '#F6D036', '#F8C232', '#F8B230', '#F7A22E', '#F4922C', '#F2812B', '#EF732B', '#EB662B', '#E8582B', '#E24E2D', '#DC442F', '#D63A31', '#CE3534', '#C73037', '#C02B3A',
       '#B8263D', '#B12440', '#AA2243', '#A32046', '#9C1E49', '#951C4C', '#8E1B4F', '#861A51', '#7F1854', '#771756', '#701659', '#681558', '#611456', '#591255', '#521153']   # température, −20 à 40 °C par 1 °C (19/12, Raph : couleurs plus franches, bleus et cyan sous 0 °C, vert franc dès 0 °C)
VCL = ['#E6EDF3', '#D0DEEB', '#B6CDE5', '#97B8DD', '#769DD2', '#45B48E', '#8DCB55', '#F6D23E', '#F6AC3A', '#EF8333', '#D8333A', '#B92241', '#9C1B4F', '#83205F', '#6E2774',
       '#8A40A2', '#A75CC2', '#C27BDE']   # vent et rafales, 0 à 180 km/h par 10 km/h (cassures à 50, 70 et 100 km/h)
def paliers(a, pas, cl):
    C = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in cl], 'f4')
    return lambda x: C[np.clip(np.floor((x - a) / pas), 0, len(cl) - 1).astype(int)]
T2 = T8 = paliers(-20, 1, TCL); RAF = paliers(0, 10, VCL)
# isotherme 0 °C : palette et paliers de 200 m de la limite pluie-neige (LPN de site/pages/modeles.js, prolongée au-delà de 3 600 m)
LPN = rampe([(0, '#3A1C7A'), (300, '#3F33B8'), (600, '#2F5FE0'), (900, '#2E8BEA'), (1200, '#2DB7E0'), (1500, '#34CDB0'), (1800, '#5BCF72'), (2100, '#A6D84E'), (2400, '#EAD94A'), (2700, '#F6B13C'), (3000, '#F27A36'), (3300, '#E04436'), (3600, '#B5243F'), (4000, '#8A1A4A'), (4400, '#62164F')])
ISO0 = lambda x: LPN((np.floor(np.clip(x, 0, 4399) / 200) + .5) * 200)
ALT = rampe([(0, '#E8EEF8'), (300, '#B9C8F0'), (600, '#8EA6E8'), (1000, '#6E86D8'), (1500, '#5E9AC8'), (2000, '#6CB89A'), (2500, '#B8C860'), (3000, '#E2B04A'), (3500, '#E07A3A'), (4000, '#C04A4A')])
CMH = {}   # neige fraîche en cm depuis le run, par échéance (pour les 24 h glissantes)
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6])   # cm de neige par mm d'eau selon la température (table d'app.js)
def webp(a, nom, q=74): Image.fromarray(np.clip(a, 0, 255).round().astype('u1')).save(f'{OUT}/{nom}.webp', quality=q, method=6)
def aplat(rgb): return rgb * (0.90 + 0.10 * TERRE[..., None])   # mer un peu plus sombre sous les aplats
def sur(base, rgb, a): a = np.clip(a, 0, 1)[..., None]; return base * (1 - a) + rgb * a
def types(tot, parts, rampes, alpha):
    """Précipitations par type : couleur mélangée selon la part de chaque type, opacité selon la quantité totale."""
    tot = np.maximum(tot, 1e-6); rgb = sum(r(np.clip(tot, .1, None)) * (p / tot)[..., None] for p, r in zip(parts, rampes)); return rgb, alpha(tot)
def relief(la, lo):
    """Relief d'AROME (0,05°, 55,4 → 37,5 N, 12 W → 16 E) aux points (la, lo) d'un autre modèle ; 0 hors de son domaine."""
    R, C = np.meshgrid((55.4 - np.asarray(la)) / .05, (np.asarray(lo) + 12) / .05, indexing='ij')
    return map_coordinates(HA, [R, C], order=1, mode='constant', cval=0)
def centres(P, hors):
    """Anticyclones (A) et dépressions (D) : extremums nets (≥ 3 hPa) de la pression lissée à l'échelle synoptique, hors relief > 600 m ; 3 de chaque au plus."""
    la, lo = axes(P); k = .05 / res(P); n = lambda x: max(3, int(round(x * k)) | 1)
    loin = minimum_filter(~hors, size=n(25)); Z = gaussian_filter(comble(P, hors), 5 * k)
    R = gaussian_filter(HA[:P.shape[0], :P.shape[1]], 3) if AROME else gaussian_filter(relief(la, lo), 3 * k); o = []
    for typ, f in (('D', minimum_filter), ('A', maximum_filter)):
        m = (Z == f(Z, size=n(61), mode='nearest')) & loin; c = []; w = n(81) // 2
        for j, i in zip(*np.nonzero(m)):
            win = Z[max(0, j - w):j + w + 1, max(0, i - w):i + w + 1]; prof = (win.max() - Z[j, i]) if typ == 'D' else (Z[j, i] - win.min())
            x, y = (lo[i] - LO0) * SC, (my(LA1) - my(la[j])) * SC
            if R[j, i] > 600: continue
            if prof >= 3 and -10 < x < W + 10 and -10 < y < H + 10: c.append((prof, [typ, round(float(x)), round(float(y)), int(round(float(P[j, i])))]))
        g = []
        for _, v in sorted(c, key=lambda t: -t[0]):
            if len(g) < 3 and all(math.hypot(v[1] - u[1], v[2] - u[2]) > 120 for u in g): g.append(v)
        o += g
    return o
# valeurs fines (température 2 m, rafales) : la moitié de la largeur des images (≈ 0,037°, la maille d'AROME est 0,025° ; ≈ 70 ko par heure et par carte),
# un octet par point, sans perte : 0,25 °C (−24 à 40 °C) et 2 km/h (0 à 510 km/h) ; valeur = (octet + 0,5) / f + o (le milieu de chaque cran :
# une limite de palier, 2 °C ou 10 km/h, ne tombe jamais pile sur une valeur codée)
WF = WI // 2; HF = round(HI * WF / WI); FIN = {'t2m': (4, -24), 'rafales': (.5, 0)}
LONF = LO0 + (np.arange(WF) + .5) / WF * (LO1 - LO0); LATF = iy(my(LA1) - (np.arange(HF) + .5) / HF * H / SC)
# Température 2 m corrigée par le relief (19/12, demande de Raph : « tempé plus précises » sur les cartes des modèles autres qu'AROME, dont les
# montagnes sont des bosses lissées à leur maille). Chaque point prend la température de SON altitude dans le profil vertical du modèle (T 2 m au relief
# du modèle, puis les niveaux 1000 à 500 hPa au-dessus) : en inversion, plus doux en altitude puis de nouveau plus froid au-dessus (le Mont Blanc reste à
# la valeur du modèle vers 4 800 m). Sous le relief du modèle (fond de vallée) : prolongement de la première couche (au moins 300 m), entre −8 et
# +9,8 °C par km. Écart au modèle borné à ±10 °C. Relief réel : outils/relief_carte.npz (0,01°, France et alentours), ailleurs celui d'AROME (0,05°) ;
# relief vu par le modèle : ce relief lissé à sa maille (gaussienne de 0,44 maille, ≈ la boîte de la maille).
RREL = {}
def releve(la, lo, lisse=0.):
    """Relief réel (lisse = 0) ou lissé à l'échelle lisse (degrés) aux points (la, lo) (tableaux de même forme), en m."""
    if lisse not in RREL:
        e = np.load(f'{RAC}/outils/relief_carte.npz')['e'].astype('f4'); e[e < -100] = 0; a = HA.copy()
        RREL[lisse] = (gaussian_filter(e, lisse * 100) if lisse else e, gaussian_filter(a, lisse * 20) if lisse else a)
    e, a = RREL[lisse]; i = (my(51.5) - my(la)) * 100 - .5; j = (lo + 12.6) * 100 - .5
    v = map_coordinates(e, [i, j], order=1, mode='nearest'); dans = (i >= 2) & (i <= e.shape[0] - 3) & (j >= 2) & (j <= e.shape[1] - 3)
    w = map_coordinates(a, [(55.4 - la) / .05, (lo + 12) / .05], order=1, mode='constant', cval=0)
    return np.where(dans, v, w)
def fonte(dz, T):
    """Couche de fonte (20/12, même règle que modeles.rechauffement_neige du site, mesurée sur 311 stations des Alpes et du Jura) : sous le relief du modèle
    (dz > 0, m), quand il précipite et qu'il fait au plus 3 °C au relief, 0,25 °C / 100 m sur les 300 premiers mètres puis 0,6 °C / 100 m.
    Renvoie (réchauffement °C, f) : f = 1 jusqu'à 3 °C, 0 dès 5 °C."""
    d = np.clip(dz, 0, None); return .0025 * np.minimum(d, 300.) + .006 * np.maximum(d - 300., 0.), np.clip((5. - T) / 2., 0., 1.)
def t2_relief(la, lo, t2, NT, NZ, pl=None):
    """T 2 m du modèle (°C, grille native) ramenée à l'altitude réelle des points (la, lo) avec le profil NT (°C) / NZ (m) (niveaux du bas vers le haut).
    pl (mm/h, même grille que t2) : sous le relief du modèle, quand il précipite, réchauffement plafonné par la couche de fonte (voir fonte)."""
    gl, go = axes(t2); R, C = (la - gl[0]) / (gl[1] - gl[0]), (lo - go[0]) / (go[1] - go[0])
    s = lambda Z: map_coordinates(np.nan_to_num(Z.astype('f4')), [R, C], order=1, mode='nearest')
    T0 = s(t2); hr = releve(la, lo); hs = releve(la, lo, .44 * res(t2))
    out = np.full(T0.shape, np.nan, 'f4'); ph, pt = hs.copy(), T0.copy(); Lb = np.full(T0.shape, np.nan, 'f4')
    for k in range(NT.shape[0]):
        zk, tk = s(NZ[k]), s(NT[k]); ok = zk > ph + 50
        m = ok & np.isnan(out) & (hr >= ph) & (hr <= zk); out = np.where(m, pt + (tk - pt) * (hr - ph) / np.maximum(zk - ph, 1), out)
        nb = np.isnan(Lb) & (zk >= hs + 300); Lb = np.where(nb, (T0 - tk) / np.maximum(zk - hs, 1), Lb)
        ph, pt = np.where(ok, zk, ph), np.where(ok, tk, pt)
    out = np.where(np.isnan(out) & (hr > ph), pt, out)
    Lb = np.clip(np.nan_to_num(Lb, nan=.0065), -.008, .0098); out = np.where(hr < hs, T0 + Lb * (hs - hr), out)
    if pl is not None and np.shape(pl) == np.shape(t2):   # 20/12 : couche de fonte
        Rn, fn = fonte(hs - hr, T0); cor = out - T0; out = np.where((s(pl) >= .5) & (hr < hs), T0 + cor - fn * np.maximum(cor - Rn, 0), out)
    return T0 + np.clip(np.nan_to_num(out - T0), -10, 10)
def fin_v(carte, h, v):
    """Comme fin, avec le champ déjà sur la grille fine (LATF × LONF)."""
    f, o = FIN[carte]; Image.fromarray(np.clip(np.floor((v - o) * f), 0, 255).astype('u1'), 'L').save(f'{OUT}/fin_{carte}_h{h:02d}.webp', lossless=True, quality=80, method=4)
def fin(carte, h, Z):
    la, lo = axes(Z); R, C = np.meshgrid((LATF - la[0]) / (la[1] - la[0]), (LONF - lo[0]) / (lo[1] - lo[0]), indexing='ij'); f, o = FIN[carte]
    v = gaussian_filter(map_coordinates(np.nan_to_num(Z.astype('f4')), [R, C], order=1, mode='nearest'), .5)
    Image.fromarray(np.clip(np.floor((v - o) * f), 0, 255).astype('u1'), 'L').save(f'{OUT}/fin_{carte}_h{h:02d}.webp', lossless=True, quality=80, method=4)
# cartes à classes (neige au sol, neige fraîche ; maquette « cartes nettes ») : au lieu d'une image déjà coloriée, la « coordonnée de classe » sans perte
# (0 = pas de neige, k = k-ième seuil atteint, la part entre deux seuils en continu, 20 crans par classe) ; le navigateur l'interpole et colorie chaque pixel
# de l'écran par palier net : les limites restent nettes à tout zoom. Rien en mer (comme les images).
# Orages (CAPE, J/kg) : mêmes classes franches, sur terre comme en mer. Courant-jet : vitesse sur la grille des isolignes (iso_vj, 0,2°), paliers de 20 km/h dans la page.
CLS = {'neigesol': [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200], 'neigefr': [1, 2, 5, 10, 15, 20, 30, 40, 50, 75, 100],
       'orages': [250, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000]}
TERF = cv2.resize(TERRE, (WF, HF), interpolation=cv2.INTER_AREA)
def fincl(carte, h, Z, terre=True):
    la, lo = axes(Z); R, C = np.meshgrid((LATF - la[0]) / (la[1] - la[0]), (LONF - lo[0]) / (lo[1] - lo[0]), indexing='ij'); B = CLS[carte]; FIN[carte] = (20, 0)
    # maille grossière (IFS, GFS : 0,25° ≈ 7 points de cette grille) : interpolation cubique et lissage à l'échelle de la maille, sinon les limites
    # de classe suivent les carreaux du modèle (escaliers) ; maille fine (AROME, ARPEGE, ICON) : bilinéaire, presque sans lissage
    k = res(Z) / ((LO1 - LO0) / WF); v = map_coordinates(np.nan_to_num(Z.astype('f4')), [R, C], order=3 if k > 3 else 1, mode='nearest')
    v = np.clip(gaussian_filter(v, max(.5, .3 * k)), 0, None)
    t = np.interp(v, [0] + B + [2 * B[-1]], np.arange(len(B) + 2)) * ((TERF > .45) if terre else 1)
    Image.fromarray(np.clip(np.floor(t * 20), 0, 255).astype('u1'), 'L').save(f'{OUT}/fin_{carte}_h{h:02d}.webp', lossless=True, quality=80, method=4)
def fincl_img(carte, h, v):
    """Comme fincl, pour un champ déjà sur une grille d'image (la part de neige au relief réel, voir NREL) : ramené à la grille fine, mêmes classes."""
    B = CLS[carte]; FIN[carte] = (20, 0); v = np.clip(cv2.resize(v.astype('f4'), (WF, HF), interpolation=cv2.INTER_AREA), 0, None)
    t = np.interp(v, [0] + B + [2 * B[-1]], np.arange(len(B) + 2)) * (TERF > .45)
    Image.fromarray(np.clip(np.floor(t * 20), 0, 255).astype('u1'), 'L').save(f'{OUT}/fin_{carte}_h{h:02d}.webp', lossless=True, quality=80, method=4)
PAS_I = .75 if EU else .2; LI, OI = np.arange(LA1, LA0 - 1e-6, -PAS_I), np.arange(LO0, LO1 + 1e-6, PAS_I)
ISO = {'vj': (1, 0, 1), 'u300': (10, 0, 1), 'v300': (10, 0, 1), 'z300': (10, 0, 4), 'u10': (10, 0, 1), 'v10': (10, 0, 1), 'pmer': (10, 1000, 3), 'z500': (1, 0, 2), 't850': (10, 0, 3), 't2m': (10, 0, 3), 'lpn': (1, 0, 2), 'iso0': (1, 0, 2)}   # facteur, décalage, lissage (mailles de 0,05°)
def iso(nom, h, Z, hors):
    """Champ lissé des isolignes, grille de 0,2° sur la fenêtre (int16) : le navigateur l'interpole entre deux heures et retrace les lignes à chaque image."""
    f, o, sg = ISO[nom]; la, lo = axes(Z); Zs = gaussian_filter(comble(Z, hors), sg * .05 / res(Z))
    R, C = np.meshgrid((LI - la[0]) / (la[1] - la[0]), (OI - lo[0]) / (lo[1] - lo[0]), indexing='ij')
    np.round(np.clip((map_coordinates(Zs, [R, C], order=1, mode='nearest') - o) * f, -32767, 32767)).astype('<i2').tofile(f'{OUT}/iso_{nom}_h{h:02d}.bin')
FX, FY = 108, 130   # grille des champs de mouvement (une maille ≈ 10 pixels d'image)
FLUX = {k: {} for k in ('precip', 'nuages', 'rafales')}; PREC = {}; AVH = {}   # AVH : échéance précédente de chaque carte
def mouvement(carte, h, champ):
    """Déplacement de l'heure h-1 à h (flot optique DIS d'OpenCV, comme flux2 de collecte.py), en pixels d'image, sur FX x FY mailles."""
    q = cv2.resize((np.clip(champ, 0, 1) * 255).astype('uint8'), (WI // 2, HI // 2), interpolation=cv2.INTER_AREA)
    hp = h - 1 if AROME else AVH.get(carte); AVH[carte] = h
    if (carte, hp) in PREC:
        f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(PREC[carte, hp], q, None) * 2
        p = np.sqrt(np.maximum(PREC[carte, hp], q).astype('f4') / 255) + .02   # lissage pondéré par l'intensité : le fond vide suit le mouvement d'ensemble
        f = np.dstack([cv2.GaussianBlur(f[..., c] * p, (0, 0), 6) / cv2.GaussianBlur(p, (0, 0), 6) for c in (0, 1)])
        FLUX[carte][hp] = cv2.resize(f, (FX, FY), interpolation=cv2.INTER_AREA)
    PREC[carte, h] = q
PAS_V = 1. if EU else .25; LV, OV = np.arange(LA1, LA0 - 1e-6, -PAS_V), np.arange(LO0, LO1 + 1e-6, PAS_V)
def point(Z, hors):
    la, lo = axes(Z); R, C = np.meshgrid((LV - la[0]) / (la[1] - la[0]), (OV - lo[0]) / (lo[1] - lo[0]), indexing='ij')
    return map_coordinates(comble(Z, hors), [R, C], order=1, mode='nearest')
def valeurs(carte, h, champs):
    """champs : [(champ, masque, facteur)] → val_<carte>_hXX.bin (int16, champs à la suite)."""
    np.stack([np.round(np.clip((point(Z, m) if m is not None else Z) * f, -32767, 32767)).astype('<i2') for Z, m, f in champs]).tofile(f'{OUT}/val_{carte}_h{h:02d}.bin')   # m = None : champ déjà sur la grille des valeurs
def fleches(u, v, hors):
    """Vent à 10 m tous les 0,5° : [x, y, direction vers laquelle il souffle (° écran), km/h, ligne, colonne]."""
    o = []; la, lo = axes(u)
    for r, lat in enumerate(np.arange(LA1 - .25, LA0, -.5)):
        for c, lon in enumerate(np.arange(LO0 + .25, LO1, .5)):
            j, i = int(round((lat - la[0]) / (la[1] - la[0]))), int(round((lon - lo[0]) / (lo[1] - lo[0])))
            if hors[j, i]: continue
            uu, vv = float(u[j, i]), float(v[j, i]); o.append([round((lon - LO0) * SC), round(float(my(LA1) - my(lat)) * SC), round(math.degrees(math.atan2(-vv, uu))), round(math.hypot(uu, vv) * 3.6), r, c])
    return o

run = dt.datetime.fromisoformat(M['run'].replace('Z', '+00:00')); ECH, CARTES = [], set(); cm_av = None; sn_av = t2_av = None
# NREL (19/12, Raph) : modèles à maille grossière (ARPEGE, ICON, IFS, GFS) : pluie ou neige décidée au RELIEF RÉEL (AROME, 0,05°) et non sur la case
# du modèle (GFS et IFS : 25 km, relief lissé ; GFS : type « tout ou rien » par case). Part de neige = rampe de 300 m autour de la limite pluie-neige du
# modèle (température humide 1 °C, sur les niveaux) : neige 150 m au-dessus, pluie 150 m en dessous. Couche douce en altitude au-dessus d'air froid :
# la limite est le haut de la couche douce, donc pluie, et pluie verglaçante si T 2 m <= 0 °C. Sans limite (IFS : pas d'humidité en altitude) : la part
# de neige du modèle, décalée de 1/300 par mètre d'écart entre le relief réel et le sien (relief réel lissé à sa maille ; plus haut : plus de neige).
# La neige « catégorielle » de GFS n'est pas suivie quand la limite existe : essai du 19/12, 24 mm sans neige par −12 °C près de Chamonix.
# Le grésil du modèle est gardé tel quel ; pluie verglaçante : pluie par T 2 m <= 0 °C, T 2 m du modèle ramenée au relief réel (6,5 °C par km). Cartes et valeurs : pluie et neige de l'heure,
# pcum (cumul « depuis maintenant » et carte Pluie et neige du navigateur), neige de l'heure de la carte limite pluie-neige, neige fraîche 24 h,
# valeurs du cumul (neige en eau et en cm). AROME (1,3 km) garde sa propre neige.
NREL = not AROME and not EU
if NREL:
    ZI = relief(LAT, LON); ZI2 = ZI[::2, ::2]; ZV = relief(LV, OV); FS = lambda Z, L: np.clip((Z - L + 150) / 300, 0, 1); ZIm = None
    def PART(Zr, Zm, L, liq, sn):
        """Part de neige au relief réel Zr (relief du modèle Zm, limite pluie-neige L ou None, pluie + neige liq et neige sn du modèle, même grille)."""
        fm = np.where(liq > 1e-3, np.clip(sn / np.maximum(liq, 1e-6), 0, 1), 0.); fd = np.clip(fm + (Zr - Zm) / 300, 0, 1)
        return fd if L is None else FS(Zr, L)
    CSV = CMV = None; CMVH, CMIH = {}, {}; CMI = None; t2i_av = t2v_av = None
for f in sorted((x for x in os.listdir(SRC) if x.startswith('h') and x.endswith('.npz')), key=lambda x: int(x[1:-4])):
    h = int(f[1:-4]); d = dict(np.load(f'{SRC}/{f}')); J = {'h': h, 'manque': []}; PAS = 1 if AROME or not ECH else h - ECH[-1]
    if not AROME: J['pas'] = PAS   # pas : heures couvertes par les précipitations « h »
    H2 = d['pmer'] == 0 if 'pmer' in d else d['z500'] == 0               # hors domaine, grille 0,05°
    H1 = ~np.isfinite(d['ctp'].astype('f4')) if 'ctp' in d else np.zeros((G['nj'], G['ni']), bool)   # hors domaine, grille 0,025°
    f32 = lambda k: d[k].astype('f4')
    LM, NR = None, False   # NR : part de neige recalculée au relief réel à cette échéance (NREL) ; LM : limite pluie-neige lissée du modèle
    P = f32('pmer') / 100 + 1000; iso('pmer', h, P, H2); J['centres'] = centres(P, H2)
    t2 = f32('t2') / 100 if 't2' in d else None
    # précipitations de l'heure (pluie, neige, grésil ; pluie par T 2 m <= 0 °C = risque de pluie verglaçante)
    if 'htp' in d:
        tp1, sn1, gr1 = (np.nan_to_num(f32(k)) for k in ('htp', 'hsn', 'hgr')); pl1 = np.clip(tp1 - sn1 - gr1, 0, None); vg1 = pl1 * (t2 <= 0); pl1 = pl1 - vg1
        E = [ech(x) / PAS for x in (pl1, sn1, gr1, vg1)]
        if NREL:   # part de neige au relief réel (voir NREL)
            NR = True; LM = gaussian_filter(comble(f32('lpn'), H2), 1) if 'lpn' in d else None
            if ZIm is None:   # relief vu par le modèle : le relief réel lissé à sa maille ; aux points des valeurs, lu sur cette image
                ZIm = gaussian_filter(ZI, .5 * res(tp1) / ((LO1 - LO0) / WI)); ZIm2 = ZIm[::2, ::2]
                rj, ci = np.interp(LV, LAT[::-1], np.arange(len(LAT))[::-1]), np.interp(OV, LON, np.arange(len(LON))); ZVm = map_coordinates(ZIm, np.meshgrid(rj, ci, indexing='ij'), order=1, mode='nearest')
            Ti, Gi, Ni = (np.clip(ech(x), 0, None) / PAS for x in (tp1, gr1, sn1)); li = np.clip(Ti - Gi, 0, None); Si = li * PART(ZI, ZIm, None if LM is None else ech(LM), li, Ni); Ri = li - Si
            Vi = Ri * (ech(comble(t2, H1)) - .0065 * (ZI - ZIm) <= 0); E = [Ri - Vi, Si, Gi, Vi]   # T 2 m ramenée au relief réel (6,5 °C par km)
            tv, gv, nv_ = (np.clip(point(x, H1), 0, None) for x in (tp1, gr1, sn1)); lv_ = np.clip(tv - gv, 0, None); snv = lv_ * PART(ZV, ZVm, None if LM is None else point(LM, H2), lv_, nv_); t2v = point(t2, H1) - .0065 * (ZV - ZVm)
            rv = np.clip(tv - gv - snv, 0, None); vgv = rv * (t2v <= 0)
        tot = sum(E)
        rgb, a = types(tot, E, [PL_H, NE_H, GRE, lambda x: np.broadcast_to(VERG, x.shape + (3,))], lambda x: np.clip((x - .08) / .35, 0, 1) * .92)
        webp(sur(FOND, rgb, a), f'precip_h{h:02d}'); CARTES.add('precip'); mouvement('precip', h, np.log1p(tot * 4) / np.log1p(64))
        valeurs('precip', h, [(tp1, H1, 10), (sn1, H1, 10), (gr1, H1, 10), (vg1, H1, 10)] if not NR else [(tv, None, 10), (snv, None, 10), (gv, None, 10), (vgv, None, 10)])
        tr = ech(tp1) / PAS; webp(sur(FOND, PL_H(np.clip(tr, .1, 32)), np.clip((tr - .08) / .35, 0, 1) * .92), f'pmer_h{h:02d}')
        valeurs('pmer', h, [(P - 1000, H2, 10), (tp1, H1, 10)])
    else:
        J['manque'].append('precip'); webp(FOND, f'pmer_h{h:02d}'); webp(FOND, f'precip_h{h:02d}'); valeurs('pmer', h, [(P - 1000, H2, 10), (np.zeros_like(P), H2, 1)])
    CARTES.add('pmer')
    # cumul depuis le début du run, par type ; neige aussi en cm (table cm/mm selon la T 2 m, pas de 3 h)
    if 'ctp' in d:
        ct, cs, cg = (np.nan_to_num(f32(k)) for k in ('ctp', 'csn', 'cgr')); cp = np.clip(ct - cs - cg, 0, None)
        cm = np.zeros_like(cs) if cm_av is None else cm_av + np.clip(cs - sn_av, 0, None) * CMM((t2 + t2_av) / 2)
        cm_av, sn_av, t2_av = cm, cs, t2
        E = [ech(x) for x in (cp, cs, cg)]; tot = sum(E)
        rgb, a = types(tot, E, [PL_C, NE_C, GRE], lambda x: np.clip((x - .2) / 1.2, 0, 1) * .95)
        webp(sur(FOND, rgb, a), f'cumul_h{h:02d}'); CARTES.add('cumul')
        if NR:   # neige du cumul au relief réel : somme des neiges de l'heure corrigées (grille des valeurs)
            CSV = snv if CSV is None else CSV + snv; CMV = (np.zeros_like(snv) if CMV is None else CMV + snv * CMM((t2v + t2v_av) / 2)) ; t2v_av = t2v; CMVH[h] = CMV
            ctv, cgv = point(ct, H1), point(cg, H1)
            valeurs('cumul', h, [(ctv, None, 10), (np.clip(ctv - CSV - cgv, 0, None), None, 10), (CSV, None, 10), (CMV, None, 10), (cgv, None, 10)])
        else: valeurs('cumul', h, [(ct, H1, 10), (cp, H1, 10), (cs, H1, 10), (cm, H1, 10), (cg, H1, 10)])
    # pluie, neige et grésil de l'heure en valeurs (pour le cumul « depuis maintenant » calculé par le navigateur) : image sans perte, demi-résolution,
    # un canal par type, codage logarithmique v = 255 · ln(1 + 4 mm) / ln(401) (0 à 100 mm en une heure, pas de 3 % environ)
    if 'htp' in d:
        q = lambda x: ech(x, 2)
        t1, s1, g1 = (np.clip(np.nan_to_num(f32(k)), 0, None) for k in ('htp', 'hsn', 'hgr')); r1 = np.clip(t1 - s1 - g1, 0, None)
        if NR:   # demi-résolution, part de neige au relief réel ; les trois canaux déjà sur la grille (q = identité)
            T2_, G2_, N2_ = (np.clip(q(x), 0, None) for x in (t1, g1, s1)); l2 = np.clip(T2_ - G2_, 0, None); s2 = l2 * PART(ZI2, ZIm2, None if LM is None else q(LM), l2, N2_); r1, s1, g1 = l2 - s2, s2, G2_; q = lambda x: x
            t2b = ech(comble(t2, H1), 2); dzi = ZIm2 - ZI2; Rn, fn = fonte(dzi, t2b)   # neige en cm : sous le relief du modèle, couche de fonte quand il neige (20/12)
            t2i = t2b + np.where((dzi > 0) & (s2 > .1), fn * Rn + (1 - fn) * .0065 * dzi, .0065 * dzi); CMI = np.zeros_like(s2) if CMI is None else CMI + s2 * CMM((t2i + t2i_av) / 2); t2i_av = t2i; CMIH[h] = CMI
        Image.fromarray(np.dstack([np.round(255 * np.log1p(4 * np.clip(q(x), 0, None)) / np.log(401)).clip(0, 255) for x in (r1, s1, g1)]).astype('u1')).save(f'{OUT}/pcum_h{h:02d}.webp', lossless=True, quality=70, method=4)
    else: J['manque'].append('cumul'); webp(FOND, f'cumul_h{h:02d}')
    # température à 2 m, isotherme 0 °C
    if t2 is not None:
        if not AROME and 'nt' in d and 'nz' in d:   # autres modèles : corrigée par le relief (t2_relief) ; image, valeurs au point et champ fin
            NT, NZ, tc = f32('nt') / 100, f32('nz'), comble(t2, H1); LAF, LOF = np.meshgrid(LATF, LONF, indexing='ij'); PLh = np.nan_to_num(f32('htp')) / PAS if 'htp' in d else None; vf = t2_relief(LAF, LOF, tc, NT, NZ, PLh)
            webp(aplat(T2(cv2.resize(vf, (WI, HI), interpolation=cv2.INTER_LINEAR))), f't2m_h{h:02d}'); CARTES.add('t2m'); fin_v('t2m', h, gaussian_filter(vf, .3))
            LVV, OVV = np.meshgrid(LV, OV, indexing='ij'); np.round(np.clip(t2_relief(LVV, OVV, tc, NT, NZ, PLh) * 10, -32767, 32767)).astype('<i2')[None].tofile(f'{OUT}/val_t2m_h{h:02d}.bin')
            iso('t2m', h, t2, H1)
        else:
            webp(aplat(T2(gaussian_filter(ech(comble(t2, H1)), .6))), f't2m_h{h:02d}'); CARTES.add('t2m')
            iso('t2m', h, t2, H1); valeurs('t2m', h, [(t2, H1, 10)]); fin('t2m', h, comble(t2, H1))   # 0 °C lissé : il suit le relief à grande échelle
    # rafales (max de l'heure) et flèches du vent
    if 'raf' in d:
        r = f32('raf') * 3.6; re = gaussian_filter(ech(comble(r, H2)), 1); webp(aplat(RAF(re)), f'rafales_h{h:02d}'); fin('rafales', h, comble(r, H2)); CARTES.add('rafales'); mouvement('rafales', h, re / 150)
        u, v = f32('u'), f32('v'); iso('u10', h, u, H2); iso('v10', h, v, H2); json.dump(fleches(u, v, H2), open(f'{OUT}/vent_h{h:02d}.json', 'w'), separators=(',', ':')); dirn = (np.degrees(np.arctan2(-u, -v)) + 360) % 360
        valeurs('rafales', h, [(r, H2, 1), (np.hypot(u, v) * 3.6, H2, 1), (dirn, H2, 1)])
    else: J['manque'].append('rafales'); webp(FOND, f'rafales_h{h:02d}')
    # nuages bas / moyens / hauts
    if 'cl' in d:
        img = FOND.copy()
        for k, col, a in (('ch', '#B9A3E8', .38), ('cm', '#8DB4EA', .55), ('cl', '#EEF2F5', .74)):   # semi-transparents : le relief et la carte restent visibles dessous, les hauts plus voilés que les bas
            img = sur(img, np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], 'f4'), gaussian_filter(ech(f32(k)), 1.1) / 100 * a)
        webp(img, f'nuages_h{h:02d}'); CARTES.add('nuages'); mouvement('nuages', h, np.maximum.reduce([gaussian_filter(ech(f32(k)), 1.1) / 100 * w for k, w in (('cl', 1), ('cm', .8), ('ch', .6))])); valeurs('nuages', h, [(f32(k), H2, 1) for k in ('cl', 'cm', 'ch')])
    else: J['manque'].append('nuages'); webp(FOND, f'nuages_h{h:02d}')
    # « ciel » en valeurs, pour les cartes Nuages et Pluie et neige dessinées par le navigateur à la manière de la carte Prévision (nuages en volume,
    # pluie et neige par-dessus, jour et nuit) : image en niveaux de gris au tiers de la résolution (≈ 0,055°, la maille des nuages d'AROME est 0,05°),
    # quatre panneaux l'un sous l'autre : nuages bas, moyens, hauts (0-255 = 0-100 %), pluie sur sol gelé de l'heure (même codage log que pcum) ; ≈ 50 ko par heure
    if 'cl' in d:
        nu = [np.clip(gaussian_filter(ech(f32(k), 3), .4) * 2.55, 0, 255) for k in ('cl', 'cm', 'ch')]
        vg = ech(np.clip(np.nan_to_num(vg1), 0, None) / PAS, 3) if 'htp' in d else np.zeros_like(nu[0])
        nu.append(np.round(255 * np.log1p(4 * np.clip(vg, 0, None)) / np.log(401)).clip(0, 255))
        Image.fromarray(np.vstack(nu).round().astype('u1'), 'L').save(f'{OUT}/ciel_h{h:02d}.webp', quality=82, method=6); CARTES.add('ciel')
    # limite pluie-neige (température humide 1 °C) + neige qui tombe dans l'heure ; altitude de l'isotherme 0 °C
    if 'lpn' in d:
        L = f32('lpn'); img = aplat(ALT(gaussian_filter(ech(comble(L, H2)), 1)))
        if 'hsn' in d: s1 = ech(np.nan_to_num(f32('hsn'))) if not NR else E[1] * PAS; img = sur(img, np.array([255, 255, 255], 'f4'), np.clip((s1 - .05) / .5, 0, 1) * .8)
        webp(img, f'neige_h{h:02d}'); CARTES.add('neige'); iso('lpn', h, L, H2)
        valeurs('neige', h, [(L, H2, 1), (f32('iso0'), H2, 1), (np.nan_to_num(f32('hsn')) if 'hsn' in d else np.zeros_like(t2), H1, 10)] if not NR else [(point(L, H2), None, 1), (point(f32('iso0'), H2), None, 1), (snv, None, 10)])
    if 'iso0' in d:
        I0 = f32('iso0'); webp(aplat(ISO0(gaussian_filter(ech(comble(I0, H2)), 1))), f'iso0_h{h:02d}'); CARTES.add('iso0')
        iso('iso0', h, I0, H2); valeurs('iso0', h, [(I0, H2, 1)])
    # neige au sol (champ facultatif sd des modèles, cm) et neige fraîche des 24 dernières heures (cm, depuis le run avant +24 h : la neige en eau
    # convertie par la table cm/mm selon la température, comme le cumul)
    fr = None
    if 'ctp' in d:
        CMH[h] = cm; av = [k for k in CMH if k <= h - 24]; fr = np.clip(cm - (CMH[max(av)] if av else 0), 0, None)
        CARTES.add('neigefr')
        if NREL and h in CMIH and h in CMVH:   # au relief réel (voir NREL) : carte fine et valeurs ; fr reste celle du modèle pour la neige au sol
            ai = [k for k in CMIH if k <= h - 24]; fincl_img('neigefr', h, CMIH[h] - (CMIH[max(ai)] if ai else 0))
            av2 = [k for k in CMVH if k <= h - 24]; frv = np.clip(CMVH[h] - (CMVH[max(av2)] if av2 else 0), 0, None)
            for k in [k for k in CMIH if k < h - 30]: CMIH.pop(k); CMVH.pop(k, None)
        else: fincl('neigefr', h, fr); frv = None   # cartes nettes : seulement les valeurs (fin_neigefr), coloriées par la page
    if 'sd' in d:
        sdc = np.clip(np.nan_to_num(f32('sd')), 0, None); CARTES.add('neigesol'); sdv = None
        # 20/12 (Raph) : neige au sol ramenée au relief réel (modèles à maille grossière, NREL) : l'épaisseur du modèle vaut pour le relief lissé de sa case ;
        # facteur 1 + (relief réel − relief du modèle) / 600 m, entre 0 et 3 : fonds de vallée 600 m sous la case sans neige, sommets jusqu'à 3 fois plus
        if NREL and ZIm is not None:
            fz = lambda a, b: np.clip(1 + (a - b) / 600, 0, 3)
            fincl_img('neigesol', h, ech(comble(sdc, H2), 2) * fz(ZI2, ZIm2)); sdv = point(sdc, H2) * fz(ZV, ZVm)
        else: fincl('neigesol', h, sdc)
        valeurs('neigesol', h, [(sdc, H2, 10) if sdv is None else (sdv, None, 10), (fr if fr is not None and fr.shape == sdc.shape else np.zeros_like(sdc), H2, 10) if not (NREL and fr is not None and frv is not None) else (frv, None, 10)])
    elif 'neigesol' in CARTES: J['manque'].append('neigesol')
    if fr is not None:
        if NREL and frv is not None: valeurs('neigefr', h, [(frv, None, 10), (point(np.clip(np.nan_to_num(f32('sd')), 0, None), H1) if 'sd' in d and d['sd'].shape == fr.shape else np.zeros_like(frv), None, 10)])
        else: valeurs('neigefr', h, [(fr, H1, 10), (np.clip(np.nan_to_num(f32('sd')), 0, None) if 'sd' in d and d['sd'].shape == fr.shape else np.zeros_like(fr), H1, 10)])
    # instabilité (CAPE)
    if 'cape' in d:
        c = np.clip(np.nan_to_num(f32('cape')), 0, None); fincl('orages', h, c, terre=False); CARTES.add('orages')   # cartes nettes : valeurs en classes (fin_orages)
        valeurs('orages', h, [(c, H2, 1)])
    else: J['manque'].append('orages')
    # altitude : géopotentiel 500 hPa, température 850 hPa
    if 'z500' in d:
        Z = f32('z500') / 10; iso('z500', h, Z * 10, H2); CARTES.add('z500')   # isohypses en m : la page trace tous les 40 m (4 dam) et affiche les dam ; cartes nettes : la page colorie aussi la grille iso_z500 (paliers de 4 dam), plus d'image
        valeurs('z500', h, [(Z * 10, H2, 1), (P - 1000, H2, 10)])
    if 't850' in d:
        T = f32('t850') / 100; webp(aplat(T8(gaussian_filter(ech(comble(T, H2)), 1.5))), f't850_h{h:02d}'); iso('t850', h, T, H2); CARTES.add('t850')
        valeurs('t850', h, [(T, H2, 10), (P - 1000, H2, 10)])
    # courant-jet : vent à 300 hPa (≈ 9 000 m), couleur à partir de 100 km/h ; isohypses 300 hPa ; filets sur iso_u300 / iso_v300
    if 'u300' in d and 'z300' in d:
        u3, v3, Z3 = f32('u300'), f32('v300'), f32('z300'); ve = np.hypot(u3, v3) * 3.6
        iso('vj', h, ve, H2); CARTES.add('jet')   # cartes nettes : vitesse (km/h) sur la grille des isolignes, coloriée par la page en paliers de 20 km/h
        iso('u300', h, u3, H2); iso('v300', h, v3, H2); iso('z300', h, Z3 / 10, H2)
        valeurs('jet', h, [(ve, H2, 1), ((np.degrees(np.arctan2(-u3, -v3)) + 360) % 360, H2, 1), (Z3, H2, 1)])
    J['valide'] = (run + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(J, open(f'{OUT}/lignes_h{h:02d}.json', 'w'), separators=(',', ':')); ECH.append(h); print('h', h, round(time.time() - t0, 1), 's', flush=True)
if EU:   # vue Europe-Atlantique : les cartes absentes ne sont pas gardées (le rendu commun les remplace par le fond)
    for f in os.listdir(OUT):
        if f.rsplit('_h', 1)[0] in ('precip', 'cumul', 'rafales', 'nuages', 'orages'): os.remove(f'{OUT}/{f}')
else: webp(FOND, 'fond_base', 90)   # terre et mer seules : fond du cumul dessiné par le navigateur
for k, F in FLUX.items():   # un fichier par carte : les tuiles de mouvement des paires d'heures, empilées (x à gauche, y à droite, v + 128 en pixels d'image)
    if not F: continue
    T = [np.hstack([F[i][..., 0], F[i][..., 1]]) if i in F else np.zeros((FY, 2 * FX), 'f4') for i in (range(ECH[-1]) if AROME else ECH[:-1])]
    Image.fromarray(np.clip(np.round(np.vstack(T)) + 128, 0, 255).astype('u1')).save(f'{OUT}/flux_{k}.webp', lossless=True, quality=80)
poids = {}
for f in os.listdir(OUT): k = f.rsplit('_h', 1)[0]; poids[k] = poids.get(k, 0) + os.path.getsize(f'{OUT}/{f}')
IX = {'modele': 'AROME 0,025°' if AROME else M.get('nom'), 'run': M['run'], 'echeances': ECH, 'cartes': sorted(CARTES), 'W': W, 'H': H, 'image': [WI, HI], 'fenetre': [LO0, LO1, LA0, LA1], 'iso': {'pas': PAS_I, 'nlat': len(LI), 'nlon': len(OI), 'champs': {k: v[:2] for k, v in ISO.items()}}, 'flux': {'nx': FX, 'ny': FY, 'cartes': sorted(k for k, F in FLUX.items() if F)},
           'valeurs': {'pas': PAS_V, 'nlat': len(LV), 'nlon': len(OV)}, 'fin': {'image': [WF, HF], 'cartes': {k: v for k, v in FIN.items() if k in CARTES}, 'classes': {k: v for k, v in CLS.items() if k in CARTES}}}
if not AROME:   # autres modèles : qui, quelle maille, pas des précipitations ; le fichier de mouvement va d'une échéance à la suivante
    IX.update(mod=M.get('mod'), res=M.get('res'), source=M.get('source'), licence=M.get('licence'), pas=[h - p for p, h in zip([ECH[0]] + ECH[:-1], ECH)], flux_paires=True)
    IX['pas'][0] = IX['pas'][1] if len(ECH) > 1 else 1
if EU: IX['zone'] = 'europe'
elif os.path.isfile(f'{SRC}/europe/mesures.json'):   # vue Europe-Atlantique (IFS, GFS) : rendue dans <sortie>/europe/, annoncée dans l'index de la vue France
    import subprocess; subprocess.run([sys.executable, os.path.abspath(__file__), f'{SRC}/europe', f'{OUT}/europe'], check=True)
    IX['europe'] = json.load(open(f'{OUT}/europe/index.json'))['cartes']
json.dump(IX, open(f'{OUT}/index.json', 'w'))
print('rendu', len(ECH), 'échéances en', round(time.time() - t0, 1), 's ; poids (Mo) :', {k: round(v / 1e6, 2) for k, v in sorted(poids.items())}, 'total', round(sum(poids.values()) / 1e6, 1), flush=True)
