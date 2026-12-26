"""Min. et Max. du jour en haut de la page (Raph, 26/12) : températures extrêmes des heures d'AUJOURD'HUI que la nouvelle prévision ne contient plus.
La série heure par heure commence au run AROME + 1 h : le soir, le maxi de l'après-midi n'y est plus. On le garde donc d'une publication à l'autre :
- extremes(...) : pour chaque lieu, mini et maxi depuis minuit (heure de Paris) jusqu'au run, tirés de la publication précédente (dossier precedent/ : ses heures
  jusqu'au nouveau run, déjà recalées sur les stations) et des extrêmes qu'elle gardait elle-même ; deux octets en fin de ligne des fichiers c/ et s/ ;
- mesures(...) : mini et maxi MESURÉS depuis minuit à chaque station Météo-France (obs/dernieres.json.gz, 24 dernières heures), pour stmod.json.
Jamais de valeur partielle : s'il manque des heures depuis minuit, rien n'est donné et le site n'affiche ni Min. ni Max. Aucune erreur ici ne bloque la collecte."""
import datetime as dt, gzip, json, os
from zoneinfo import ZoneInfo
import numpy as np
PARIS, H1 = ZoneInfo('Europe/Paris'), dt.timedelta(hours=1)
iso = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
def minuit(now): return now.astimezone(PARIS).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc)
def date(now): return now.astimezone(PARIS).strftime('%Y-%m-%d')

def extremes(CO, SO, nV, ids, run, NH, now=None, P='precedent', sans_signature=lambda X: X[:-1]):
    """(date, tableau lieux x [mini, maxi]), NaN quand un lieu manque ; (None, None) s'il manque des heures depuis minuit. Lieux : villes, communes, sommets."""
    from PIL import Image
    now = now or dt.datetime.now(dt.timezone.utc); R, M, J = iso(run), minuit(now), date(now); N = nV + len(CO) + len(SO); E = np.full((N, 2), np.nan, 'f4')
    if R + H1 <= M: return J, E   # la nouvelle prévision commence avant minuit : rien à garder (NaN partout, le site a toutes les heures)
    if not os.path.exists(f'{P}/previsions.json'): return None, None
    m = json.load(open(f'{P}/previsions.json')); R0, nh, com = iso(m['run']), m['heures'], m.get('communes') or {}; garde = com.get('tj') == J
    if R0 + H1 > M and not garde: return None, None                 # la précédente commençait après minuit et n'avait rien gardé
    h = [k for k in range(nh) if M <= R0 + (k + 1) * H1 <= R]       # ses heures d'aujourd'hui, jusqu'au nouveau run compris
    if R > R0 and (not h or R0 + (h[-1] + 1) * H1 < R): return None, None   # trop ancienne : un trou avant le nouveau run
    cc = com.get('cles') or []; i = cc.index('t')
    def mm(T, G):   # T : lieux x heures ; G : lieux x 2 (extrêmes gardés par la précédente)
        A = np.concatenate([T[:, h], G], 1) if len(h) else G; ok = np.isfinite(A).any(1); r = np.full((len(A), 2), np.nan, 'f4')
        r[ok, 0], r[ok, 1] = np.nanmin(A[ok], 1), np.nanmax(A[ok], 1); return r
    V = {v['id']: v for v in m.get('villes') or []}
    for k, d in enumerate(ids[:nV]):
        v = V.get(d)
        if v and len(v.get('t') or []) == nh: E[k] = mm(np.array([v['t']], 'f4'), np.array([v.get('tj') or [np.nan, np.nan]], 'f4') if garde else np.full((1, 2), np.nan, 'f4'))[0]
    for dos, a, L, c in (('c', nV, CO, 2), ('s', nV + len(CO), SO, 5)):
        dep = np.array([x[c] for x in L])
        for d in sorted(set(dep)):
            f = f'{P}/{dos}/{d}.webp'
            if not os.path.exists(f): continue
            X = np.array(Image.open(f)); X = sans_signature(X[..., 0] if X.ndim == 3 else X); ix = a + np.nonzero(dep == d)[0]
            if X.shape[0] != len(ix) or X.shape[1] < (i + 1) * nh: continue   # lieux ajoutés ou retirés depuis : rien pour ce fichier cette fois
            G = np.where(X[:, -2:] == 255, np.nan, X[:, -2:].astype('f4') / 3 - 40) if garde else np.full((len(ix), 2), np.nan, 'f4')
            E[ix] = mm(X[:, i * nh:(i + 1) * nh].astype('f4') / 3 - 40, G)
    if not (np.isfinite(E[:, 0]).mean() > .5): return None, None
    return J, E

def octets(E, a, b):
    """Deux colonnes (mini, maxi) au tiers de degré, comme la température ; 255 = inconnu."""
    x = np.asarray(E[a:b], 'f4'); return np.where(np.isfinite(x), np.clip(np.round((np.nan_to_num(x) + 40) * 3), 0, 254), 255).astype('uint8')

def mesures(ids, now=None, f='obs/dernieres.json.gz'):
    """(date, dernière heure commune, liste alignée sur ids de [mini, maxi, dernière heure ISO] ou None) : relevés horaires depuis minuit, sans trou de plus de 2 h."""
    now = now or dt.datetime.now(dt.timezone.utc); M, S = minuit(now), {}
    for x in json.load(gzip.open(f, 'rt')):
        if x.get('t') is None or not x.get('validity_time'): continue
        v = iso(x['validity_time'])
        if v >= M: S.setdefault(str(x['geo_id_insee']), {})[v] = float(x['t']) - 273.15
    def un(k):
        s = S.get(str(k))
        if not s: return None
        T = sorted(s)
        if T[0] - M > 2 * H1 or any(b - a > 2 * H1 for a, b in zip(T, T[1:])): return None
        return [round(min(s.values()), 1), round(max(s.values()), 1), T[-1].strftime('%Y-%m-%dT%H:%MZ')]
    return date(now), [un(k) for k in ids]
