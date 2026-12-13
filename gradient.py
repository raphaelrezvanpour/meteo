"""Gradient vertical de température « vu par le modèle » (AROME), autour de chaque lieu, heure par heure.

Pourquoi : la prévision d'AROME est donnée à l'altitude de son relief (lissé, maille de 1,3 km), alors qu'un village ou un sommet
peut être 100 à 800 m plus haut ou plus bas. On ramenait la température avec un gradient fixe de -0,65 °C / 100 m. C'est faux par
inversion (l'hiver, fond de vallée plus froid que les pentes) : AROME le sait, puisque ses propres points voisins, plus hauts ou plus bas,
ont des températures différentes. On en tire le gradient local par une régression pondérée température / altitude sur les points de la
grille AROME autour du lieu (rayon ~15 km), en donnant plus de poids aux points dont l'altitude est dans la tranche utile (entre le relief
du modèle au lieu et l'altitude vraie du lieu). Peu de relief autour (plaine) : on revient doucement au -0,65 °C / 100 m (secours)."""
import numpy as np

G0 = -.0065                   # secours : -0,65 °C / 100 m
GMIN, GMAX = -.0110, .0300    # bornes raisonnables pour une température à 2 m (fortes inversions d'hiver comprises)

class Voisins:
    """Points de la grille AROME (un sur `pas`) à moins de `rayon` km de chaque lieu, préparés une fois."""
    def __init__(s, grille, forme, la, lo, rayon=15., pas=2):
        from scipy.spatial import cKDTree
        a, b, dj, di, sg = grille; nj, ni = forme; c = np.cos(np.radians(46.5))
        J, I = np.arange(0, nj, pas), np.arange(0, ni, pas); JJ, II = np.meshgrid(J, I, indexing='ij'); s.jj, s.ii = JJ.ravel(), II.ravel()
        s.gla, s.glo = a + sg * dj * s.jj, b + di * s.ii
        X = np.c_[s.gla * 111.2, s.glo * 111.2 * c]; P = np.c_[np.asarray(la, 'f8') * 111.2, np.asarray(lo, 'f8') * 111.2 * c]
        L = cKDTree(X).query_ball_point(P, rayon); m = max(1, max(len(v) for v in L))
        s.idx = np.zeros((len(L), m), 'i4'); s.ok = np.zeros((len(L), m), bool)
        for p, v in enumerate(L):
            if v: s.idx[p, :len(v)] = v; s.ok[p, :len(v)] = True
        d = np.hypot(*(X[s.idx] - P[:, None, :]).transpose(2, 0, 1)); s.wd = np.where(s.ok, np.exp(-.5 * (d / (rayon / 2)) ** 2), 0).astype('f4')
        s.zg = None

    def relief(s, Z):
        """Altitude absolue (m) des points voisins : champ 2D sur la même grille que la température, ou valeurs déjà lues aux points (gla, glo)."""
        Z = np.asarray(Z, 'f4'); s.zg = (Z[s.jj, s.ii] if Z.ndim == 2 else Z)[s.idx]

    def gamma(s, T, za, zt=None, sz=150., lam=100. ** 2, g0=G0, tout=False):
        """Gradient (°C/m) pour chaque lieu. Régression pondérée T ~ z sur les voisins ; poids = distance x proximité de la tranche
        [za, zt] (za : relief du modèle au lieu, zt : altitude vraie). lam (m²) : poids du secours g0 quand le relief voisin varie peu
        (plaine : écart type du relief voisin bien sous sqrt(lam) -> presque g0 ; relief marqué -> presque le gradient du modèle)."""
        t = np.asarray(T, 'f4')[s.jj, s.ii][s.idx]; z = s.zg; ok = s.ok & np.isfinite(t) & np.isfinite(z)
        za = np.asarray(za, 'f4')[:, None]; zt = za if zt is None else np.where(np.isfinite(zt), np.asarray(zt, 'f4'), za[:, 0])[:, None]
        lo_, hi_ = np.minimum(za, zt), np.maximum(za, zt); dz = np.maximum(lo_ - z, 0) + np.maximum(z - hi_, 0)
        w = np.where(ok, s.wd * (np.exp(-.5 * (dz / sz) ** 2) if sz else 1.), 0); t = np.where(ok, t, 0); z = np.where(ok, z, 0)
        sw = w.sum(1) + 1e-9; mz = (w * z).sum(1) / sw; mt = (w * t).sum(1) / sw
        vz = (w * (z - mz[:, None]) ** 2).sum(1) / sw; cz = (w * (z - mz[:, None]) * (t - mt[:, None])).sum(1) / sw
        ne = sw ** 2 / np.maximum((w ** 2).sum(1), 1e-9)   # nombre effectif de voisins (contrôle)
        g = np.clip((cz + lam * g0) / (vz + lam), GMIN, GMAX)
        g = np.where(np.isfinite(g) & (s.ok.sum(1) >= 4), g, g0)
        return (g, mz, mt, vz, ne) if tout else g

    def effectif(s, T, Tp, za, zt, R=None, sz=150., lam=100. ** 2, mix=100., centre='zt'):
        """Gradient « effectif » (°C/m) à appliquer à (zt - za) pour passer de la température du modèle au lieu (Tp, à l'altitude za)
        à celle de l'altitude vraie zt. Deux estimations, mêlées selon l'écart d'altitude :
        - pente : Tp + g (zt - za), g = pente locale T ~ z (garde le détail du modèle au lieu) ;
        - ajustement : valeur de la droite locale à zt (mt + g (zt - mz)), poids centrés sur l'altitude zt : les points voisins du modèle qui sont vraiment à l'altitude zt
          (ex. le fond de vallée à quelques km) ; meilleur quand l'écart d'altitude est grand.
        Part de l'ajustement : |zt - za| / mix (bornée à 1). Sans altitude vraie : pente seule."""
        zt = np.where(np.isfinite(zt), np.asarray(zt, 'f4'), np.asarray(za, 'f4')) if zt is not None else np.asarray(za, 'f4')
        if centre == 'tranche': g, mz, mt, vz, ne = s.gamma(T, za, zt, sz=sz, lam=lam, tout=True)
        else: g, mz, mt, vz, ne = s.gamma(T, zt, zt, sz=sz, lam=lam, tout=True)
        d = zt - np.asarray(za, 'f4'); a = np.clip(np.abs(d) / mix, 0, 1) if mix else np.zeros_like(d); ok = np.abs(d) >= 1
        c = (1 - a) * g * d + a * (mt + g * (zt - mz) - Tp)
        return np.where(ok, np.clip(c / np.where(ok, d, 1), -.05, .08), g)
