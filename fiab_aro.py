"""Fiabilité des jours « heure par heure » (aperçu ?scen=v2 du site) : à ces échéances, notre prévision vient d'AROME, ARPEGE et ICON-EU
(modeles.melange) et non des ensembles mondiaux ; la fiabilité doit donc dire si CES modèles sont d'accord, sur la même échelle de pourcentages
que l'ancienne note (ens.note_133 : 75 % et plus « fiable », 50 à 74 % « moyen », moins de 50 % « incertain »).

Ce qui baisse la note :
  - l'écart de température entre les trois modèles (écart type du maxi et du mini du jour) ;
  - la pluie à pile ou face (une partie des modèles voit au moins 1 mm, l'autre non) ; avec PE-AROME (ensemble de 25 versions d'AROME), sa
    probabilité de pluie entre dans ce terme (site : d/pearome.json, pas dans les fichiers) ;
  - le désaccord sur la quantité (rapport entre le plus arrosé et le moins arrosé, quand l'un d'eux voit au moins 1 mm) ;
  - le désaccord sur les heures de pluie (part de la pluie de chaque modèle qui tombe dans les mêmes tranches de 6 h qu'AROME) ;
  - l'échéance (un peu).
Coefficients calés sur les jours mesurés du 11 au 16/12/2026 (49 villes et 200 stations archivées, apprentissage jusqu'au 13/12, contrôle ensuite) :
même part de jours « fiables » (81 %) qu'avec l'ancienne note à J+1, en séparant mieux les jours réussis des jours ratés. L'accord sur la température
ne dit presque rien de l'erreur à ces échéances (les jours calmes où tous les modèles s'accordent sont souvent ceux des inversions ratées) : il ne
compte que peu."""
import numpy as np
K = dict(st=3., pf=20., q=21., hr=44., ech=1.5, decal=-11.)   # calage du 17/12 (5 035 jours mesurés, 49 villes et 200 stations, 11-16/12)
def entrees(M):
    """M : liste de modèles (AROME d'abord), chacun dict(r : pluie du jour (mm), tx, tn (°C), mo : pluie des 4 tranches de 6 h (nuit, matin,
    après-midi, soir)). Valeurs scalaires ou tableaux (points). Renvoie (st, p, q, hr) : écart type de température, part des modèles qui voient 1 mm,
    désaccord de quantité, désaccord d'heures (0 à 1)."""
    R = np.array([np.asarray(m['r'], 'f8') for m in M]); TX = np.array([np.asarray(m['tx'], 'f8') for m in M]); TN = np.array([np.asarray(m['tn'], 'f8') for m in M])
    st = (TX.std(0) + TN.std(0)) / 2
    p = (R >= 1).mean(0)
    mx, mn = R.max(0), R.min(0); q = np.where(mx >= 1, np.log((mx + 1) / (mn + 1)), 0.)
    MO = np.array([np.asarray(m['mo'], 'f8') for m in M])   # modèles x 4 x (points)
    F = MO / np.maximum(MO.sum(1, keepdims=True), 1e-9)
    ov = [np.minimum(F[0], F[k]).sum(0) for k in range(1, len(M))]   # part de pluie dans les mêmes tranches qu'AROME
    mouill = [(R[0] >= 1) & (R[k] >= 1) for k in range(1, len(M))]
    hr = sum(np.where(w, 1 - o, 0.) for o, w in zip(ov, mouill)) / max(1, len(M) - 1)
    return st, p, q, hr
def note_modeles(st, p, q, hr, ech=1, pe=None, k=None):
    """Pourcentage (15 à 97). pe : probabilité de pluie du jour d'après PE-AROME (0-1) ou None : moyenne avec la part des modèles."""
    k = k or K; p = np.asarray(p, 'f8')
    if pe is not None: pe = np.asarray(pe, 'f8'); p = np.where(np.isfinite(pe), (p + pe) / 2, p)
    f = 100 - k['st'] * st - k['pf'] * 4 * p * (1 - p) - k['q'] * q - k['hr'] * hr - k['ech'] * ech + k['decal']
    return np.clip(f, 15, 97)
