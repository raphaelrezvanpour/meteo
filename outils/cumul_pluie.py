"""Cumul de précipitations prévu pour la couche « Cumul » de la carte (aperçu).

Lit les images horaires de pluie déjà publiées (d/pluie-XX.json : paquets de 6 heures, images WebP en base64,
panneau du haut = intensité en échelle logarithmique, q = v / 252, mm/h = 0,06 x 1000^q, 0 sous q = 0,08),
additionne les heures (pluie et neige en équivalent eau) et écrit, toutes les PAS heures, le cumul depuis la
première heure du modèle :
  d/cumul/index.json  { "pas": 3, "h": [3, 6, ...], "w": ..., "hh": ..., "run": ... }
  d/cumul/cHH.webp     cumul en niveaux de gris, échelle logarithmique : n = round(K x log2(1 + mm)), K = 29,5
                       (0 à 255 pour 0 à ~400 mm, pas de ~2,4 %) ; WebP qualité 90 (écart invisible sur les paliers)
Un tiers de la résolution de la grille de pluie (moyenne par blocs de 3 x 3, puis léger lissage des bords) : la couche reste légère et ne se charge que si on la choisit.
Le site calcule le cumul « d'ici l'heure choisie » par différence de deux images (cumul à l'heure choisie moins
cumul à maintenant), avec un passage en douceur entre deux paliers.
Usage : python outils/cumul_pluie.py <dossier d>
"""
import base64, io, json, os, sys
import numpy as np
from PIL import Image

PAS = 3
K = 29.5
D = sys.argv[1] if len(sys.argv) > 1 else 'public/d'


def heures():
    k = 0
    while os.path.exists(f'{D}/pluie-{k:02d}.json'):
        lot = json.load(open(f'{D}/pluie-{k:02d}.json'))
        for h in sorted(lot, key=int):
            yield int(h), lot[h]
        k += 1


def mm(b64):
    im = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
    a = np.asarray(im)[:, :, 0].astype(np.float32)
    w = a.shape[1]
    hh = round(w * .625)
    q = a[:hh] / 252
    v = np.where(q < .08, 0, .06 * np.power(1000, q))
    return v


def reduit(a):
    """moyenne par blocs de 3 x 3 (et non un pixel sur 3) : pas de grain dû à l'échantillonnage"""
    a = np.pad(a, ((0, -a.shape[0] % 3), (0, -a.shape[1] % 3)), mode='edge')
    h, w = a.shape
    return a.reshape(h // 3, 3, w // 3, 3).mean(axis=(1, 3))


def lisse(a):
    """léger lissage (noyau 0,2 - 0,6 - 0,2 dans chaque sens, sigma ~0,6 pixel) en échelle logarithmique : adoucit les bords des zones sans changer
    les valeurs au cœur des zones (les paliers de couleurs restent nets à l'affichage)"""
    v = np.log2(1 + a)
    g = np.array([.2, .6, .2])
    p = np.pad(v, 1, mode='edge')
    v = g[0] * p[:-2, 1:-1] + g[1] * p[1:-1, 1:-1] + g[2] * p[2:, 1:-1]
    p = np.pad(v, ((0, 0), (1, 1)), mode='edge')
    return g[0] * p[:, :-2] + g[1] * p[:, 1:-1] + g[2] * p[:, 2:]


def main():
    os.makedirs(f'{D}/cumul', exist_ok=True)
    tot = None
    liste = []
    for h, b in heures():
        v = mm(b)
        if tot is None:
            tot = np.zeros_like(v)
        tot += v
        if h % PAS == 0:
            d = np.clip(np.round(K * lisse(reduit(tot))), 0, 255).astype(np.uint8)
            Image.fromarray(d, 'L').save(f'{D}/cumul/c{h:02d}.webp', quality=90, method=6)
            liste.append(h)
            hh, w = d.shape
    run = None
    try:
        run = json.load(open(f'{D}/previsions.json')).get('run')
    except Exception:
        pass
    json.dump({'pas': PAS, 'k': K, 'h': liste, 'w': int(w), 'hh': int(hh), 'run': run}, open(f'{D}/cumul/index.json', 'w'))
    t = sum(os.path.getsize(f'{D}/cumul/c{h:02d}.webp') for h in liste)
    print(f'cumul : {len(liste)} images, {t / 1024:.0f} Ko au total ({t / len(liste) / 1024:.0f} Ko par image), grille {w} x {hh}')


main()
