"""Champs de mouvement observés (radar, nuages) au format des tuiles de flux.webp de la prévision (collecte.py, flux()) :
une tuile = 224 x 70 px, moitié gauche = déplacement x, moitié droite = déplacement y, en pixels de la grille pleine résolution (2250 x 1406),
pour l'intervalle entre deux images consécutives, codé round(v + 128). Tuiles déjà calculées gardées en cache (clé = contenu des deux images)."""
import base64, hashlib, io, os
import numpy as np, cv2
from PIL import Image

W, H = 2250, 1406; VERSION = 'v2'

def tuile(a, b, pa, pb):
    """a, b : images 0-1 (toute taille, emprise des cartes) ; pa, pb : poids >= 0 (présence de pluie / de nuages), même emprise.
    Farneback au quart comme collecte.flux(), lissé en moyenne pondérée par les poids (~50 km) ; loin de toute pluie / de tout nuage,
    le mouvement moyen de la carte (plutôt que le bruit du flot optique sur une image vide)."""
    q4 = lambda z: cv2.resize(np.asarray(z, 'f4'), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    q = lambda z: cv2.GaussianBlur((np.clip(q4(z), 0, 1) * 255).astype('uint8'), (0, 0), 2.2)
    f = cv2.calcOpticalFlowFarneback(q(a), q(b), None, .5, 6, 45, 4, 7, 1.5, cv2.OPTFLOW_FARNEBACK_GAUSSIAN)
    pa, pb = (cv2.GaussianBlur(q4(x), (0, 0), 4) for x in (pa, pb)); p = np.sqrt(pa * pb)   # vu sur les deux images (un écho qui disparaît ne compte pas)
    sp = cv2.GaussianBlur(p, (0, 0), 16) + 1e-3; g = (f * p[..., None]).reshape(-1, 2).sum(0) / max(float(p.sum()), 1e-6)
    if p.sum() < 50: g[:] = 0                                                    # presque rien de visible : pas de mouvement d'ensemble
    F = [cv2.resize((cv2.GaussianBlur(f[..., c] * p, (0, 0), 16) + 1e-3 * g[c]) / sp, (112, 70), interpolation=cv2.INTER_AREA) * 4 for c in (0, 1)]
    return np.clip(np.round(np.hstack(F) + 128), 0, 255).astype('uint8')

def cle(*b): return VERSION + ''.join(hashlib.md5(x).hexdigest()[:16] for x in b)

def tuiles(B, champs, fcache, nom='flux', mode=''):
    """B : contenus (octets) des images dans l'ordre ; champs(i) -> (image 0-1, poids) de l'image i.
    -> tuiles empilées (len(B)-1 tuiles) en webp sans perte ; cache dans fcache (seules les paires nouvelles sont calculées)."""
    try: z = np.load(fcache); C = {k: z[k] for k in z.files}
    except Exception: C = {}
    K = [mode + cle(B[i], B[i + 1]) for i in range(len(B) - 1)]; memo = {}
    def ch(i):
        if i not in memo: memo[i] = champs(i)
        return memo[i]
    T, n = [], 0
    for i, k in enumerate(K):
        if k not in C:
            (a, pa), (b, pb) = ch(i), ch(i + 1); C[k] = tuile(a, b, pa, pb); n += 1
            memo.pop(i, None)
        T.append(C[k])
    try: np.savez_compressed(fcache + '.tmp.npz', **{k: C[k] for k in set(K)}); os.replace(fcache + '.tmp.npz', fcache)
    except Exception as e: print(nom, ': cache non écrit', repr(e)[:150], flush=True)
    a = np.vstack(T); o = io.BytesIO(); Image.fromarray(a).convert('RGB').save(o, 'webp', lossless=True, quality=80)
    d = (a.astype('f4') - 128).reshape(len(T), 70, 2, 112); v = np.hypot(d[:, :, 0], d[:, :, 1])
    print(nom, ':', len(T), 'tuiles dont', n, 'calculées ; déplacement moyen', round(float(v.mean()), 1), 'px par intervalle, max', round(float(v.max()), 1), ';', len(o.getvalue()) // 1000, 'ko', flush=True)
    return o.getvalue()

def b64(x): return base64.b64encode(x).decode()
