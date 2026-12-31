"""Emprise commune des cartes (accueil, En direct, Tempêtes) : une seule valeur à changer, dans emprise.json (racine du dépôt), pour les calculs ET le site
(le site lit « emp » dans previsions.json, radar.json, pi.json, sat.json, obsc.json et choisit ses fonds de carte en conséquence).
  L = 22,5 : longitudes -12,6 à 9,9, bas à 41,89° N (le sud de la Corse manque ; avis Google Play de paul, 30/12/2026)
  L = 24   : longitudes -12,6 à 11,4, bas à 41,19° N (Corse entière) ; prévisions en 2400 x 1500 et 1600 x 1000 (même finesse qu’à 22,5°) ; radar, AROME-PI et satellite calculés en 2250 x 1406, affichés en 1600 x 1000
Deux clés : « L » = prévisions (collecte.py, qui appelle collecte()) ; « direct » = radar, satellite, AROME-PI, stations (tous les autres scripts).
Bascule : « L » d'abord, puis « direct » dès que la nouvelle prévision est publiée (sinon ces couches attendraient la fin de la collecte).
Retour arrière : remettre 22.5. Les images gardées d'un passage à l'autre et faites avec une autre emprise sont refaites ou reprojetées (meme, reprojette)."""
import json, math, os
_R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _lit(cle):
    if os.environ.get('EMPRISE'): return float(os.environ['EMPRISE'])
    try: return float(json.load(open(os.path.join(_R, 'emprise.json')))[cle])
    except Exception: return 22.5
LON0, LAT0 = -12.6, 51.5
def _regle(cle):
    global L, DY, RELIEF
    L = _lit(cle); DY = L * .625   # hauteur en degrés Mercator (images au format 1,6)
    f = os.path.join(_R, 'outils', f'relief_carte_{L:g}.npz')
    RELIEF = f if os.path.exists(f) else os.path.join(_R, 'outils', 'relief_carte.npz')   # altitude du terrain sur la grille des cartes
    if L != 22.5 and RELIEF != f: raise RuntimeError(f'{f} absent : lancer outils/relief_carte.py')
_regle('direct')
def collecte(): _regle('L')   # appelé par collecte.py, juste après l'import
meme = lambda o: abs(float((o or {}).get('emp') or 22.5) - L) < 1e-6   # fichier publié fait avec la même emprise ?


def reprojette_webp(b, de, H=1406):
    """Image radar gardée (webp, octets) : ses H premières lignes à l'emprise courante."""
    import io, numpy as np; from PIL import Image
    a = np.array(Image.open(io.BytesIO(b))); a[:H] = reprojette(a[:H], float(de or 22.5)); o = io.BytesIO()
    Image.fromarray(a).save(o, 'webp', lossless=True, quality=70, method=4); return o.getvalue()


def reprojette(a, de, W=None, H=None):
    """Image (tableau) faite avec l'emprise `de` -> emprise courante, même taille ; 0 hors de l'ancienne (coin haut gauche commun : simple mise à l'échelle)."""
    import cv2, numpy as np
    h, w = a.shape[:2]; k = de / L
    return cv2.warpAffine(a, np.float32([[k, 0, .5 * k - .5], [0, k, .5 * k - .5]]), (w, h), flags=cv2.INTER_NEAREST if k > 1 else cv2.INTER_AREA, borderValue=0)
