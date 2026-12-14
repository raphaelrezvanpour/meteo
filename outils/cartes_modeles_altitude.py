"""Une seule fois : altitude du terrain (m) sur la grille des images des Cartes des modèles (Mercator, long. -7,8 à 12,2, lat. 38,4 à 54,8, 1080 x 1303),
pour les hachures « relief au-dessus de la limite pluie-neige » de site/pages/modeles.js. Terrain Tiles à ~1 km (outils/relief_carte.npz) là où ils
couvrent la carte, relief du modèle AROME à 0,05° (outils/cartes_modeles_relief_h.npz, branche main) ailleurs (est de 9,9° E, nord de 51,5° N).
Sortie : site/img/modeles-altitude.png (gris 8 bits, altitude = valeur x 20 m, 0 en mer). Usage : python outils/cartes_modeles_altitude.py <relief_h.npz>"""
import math, os, sys, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LO0, LO1, LA0, LA1, W = -7.8, 12.2, 38.4, 54.8, 1620
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
iy = lambda y: np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
SC = W / (LO1 - LO0); H = round((my(LA1) - my(LA0)) * SC); WI, HI = round(W * 2 / 3), round(H * 2 / 3)
LON = LO0 + (np.arange(WI) + .5) / SC * W / WI; LAT = iy(my(LA1) - (np.arange(HI) + .5) / SC * H / HI)
LA, LO = np.meshgrid(LAT, LON, indexing='ij')
# relief du modèle AROME, 0,05° (grille 0,025° de Météo-France sous-échantillonnée : lat. 55,4 -> 37,5, long. -12 -> 16)
HA = np.load(sys.argv[1] if len(sys.argv) > 1 else f'{RAC}/outils/cartes_modeles_relief_h.npz')['h'].astype('f4'); HA[HA > 9000] = 0
A = map_coordinates(HA, [(55.4 - LA) / .05, (LO + 12) / .05], order=1, mode='nearest')
# Terrain Tiles (~1 km) sur la grille des cartes de pluie : 2250 x 1406, 100 px par degré, haut = 51,5° N, long. -12,6
E = np.load(f'{RAC}/outils/relief_carte.npz')['e'].astype('f4'); K = 100
X, Y = (LO + 12.6) * K - .5, (my(51.5) - my(LA)) * K - .5
dedans = (X >= 0) & (X <= E.shape[1] - 1) & (Y >= 0) & (Y <= E.shape[0] - 1)
F = map_coordinates(E, [Y, X], order=1, mode='nearest')
# raccord doux sur 0,3° au bord de la zone fine
from scipy.ndimage import distance_transform_edt
w = np.clip(distance_transform_edt(dedans) / (0.3 * K * 2 / 3 * SC / K), 0, 1) if dedans.any() else np.zeros_like(A)
Z = np.where(dedans, F * w + A * (1 - w), A)
Image.fromarray(np.clip(np.round(Z / 20), 0, 255).astype('u1')).save(f'{RAC}/site/img/modeles-altitude.png', optimize=True)
print('altitude', Z.shape, float(Z.max()), os.path.getsize(f'{RAC}/site/img/modeles-altitude.png'))
