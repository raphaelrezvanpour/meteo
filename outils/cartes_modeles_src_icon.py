"""Cartes des modèles : extracteur ICON-EU (DWD, environ 6,5 km, licence CC BY 4.0), interface commune des sources
(voir outils/cartes_modeles_multi.py) : INFO, run_dispo(), echeances(run), champs(run, echs).

Source : arborescence v1 de opendata.dwd.de (https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/<PARAM>/…/r/<run>/s/PT<hhh>H00M.grib2),
un fichier GRIB2 par champ et par échéance, sur la grille native d'ICON (triangles de l'icosaèdre ; l'ancienne arborescence
« grib/HH/<param>/ » en grille régulière n'existe plus : 404 vérifié le 16/12/2026). On interpole ici, une fois pour toutes, de la grille
native vers une grille régulière de 0,0625° (environ la maille du modèle) : interpolation linéaire dans les triangles de Delaunay
des centres des cellules, poids calculés une seule fois et réutilisés pour tous les champs.

Champs : pmer (PMSL), t2 (T_2M), u, v (U_10M, V_10M), raf (VMAX_10M : rafale maximale de l'heure, on prend le maximum des heures
depuis l'échéance précédente), tp (TOT_PREC), sn (SNOW_GSP + SNOW_CON), gr (GRAU_GSP), cl, cm, ch (CLCL, CLCM, CLCH), cape (CAPE_ML),
niveaux de pression (T, FI, RELHUM à 1000, 925, 850, 700, 600 et 500 hPa), et en plus, facultatifs, iso0 (HZEROCL) et lpn (SNOWLMT)
en mètres au-dessus de la mer, NaN là où ICON n'en donne pas (le socle complète alors avec son propre calcul).
Runs complets à 120 h : 00, 06, 12 et 18 UTC (les runs de 03, 09, 15 et 21 UTC s'arrêtent à 30 h). Échéances : toutes les heures jusqu'à 78 h,
puis toutes les 3 h jusqu'à 120 h."""
import os, time, datetime as dt, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor

INFO = {'mod': 'icon', 'nom': 'ICON-EU 0,0625°', 'res': 0.0625, 'source': 'DWD (service météorologique allemand), données ouvertes', 'licence': 'CC BY 4.0'}
DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'
FIN = 120                                                   # dernière échéance visée
NIV = [1000, 925, 850, 700, 600, 500]                       # hPa, de bas en haut
LO0, LO1, LA0, LA1, PAS = -16.0, 22.0, 34.0, 60.0, 0.0625   # grille de sortie (découpe recommandée par le socle)
NI, NJ = int(round((LO1 - LO0) / PAS)) + 1, int(round((LA1 - LA0) / PAS)) + 1
GRILLE = dict(la0=LA1, lo0=LO0, dla=PAS, dlo=PAS, nj=NJ, ni=NI, jpos=0)
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=16))
def log(*a): print('[icon]', *a, flush=True)
def _run_dw(run): return run[:16].replace(':', '%3A')       # '2026-12-15T12:00:00Z' -> '2026-12-15T12%3A00'
def _url(p, run, h, niv=None):
    q = f'{p}/lvt1/100/lv1/{niv * 100}' if niv else p          # niveaux de pression : type 100 (isobare), niveau en Pa
    return f'{DW}/{q}/r/{_run_dw(run)}/s/PT{h:03d}H00M.grib2'
def _existe(u):
    try: return S.head(u, timeout=30).status_code == 200
    except requests.RequestException: return False
def _brut(u):
    """Valeurs (float32) d'un GRIB2 de la grille native ; None si le fichier n'existe pas (404)."""
    err = None
    for essai in range(5):
        try:
            r = S.get(u, timeout=120)
            if r.status_code == 404: return None
            r.raise_for_status(); g = ec.codes_new_from_message(r.content)
            try:
                ec.codes_set(g, 'missingValue', 9.999e20); v = ec.codes_get_values(g).astype('f4'); v[v > 9e20] = np.nan; return v
            finally: ec.codes_release(g)
        except Exception as e: err = e; time.sleep(3 * (essai + 1))
    raise RuntimeError(f'ICON-EU {u[len(DW):]} : {err!r}'[:200])

def run_dispo():
    """Run le plus récent (00, 06, 12, 18 UTC) dont la dernière échéance (pression mer et géopotentiel à 500 hPa) est publiée."""
    now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0)
    for i in range(6):
        run = (t - dt.timedelta(hours=6 * i)).strftime('%Y-%m-%dT%H:00:00Z')
        if _existe(_url('PMSL', run, FIN)) and _existe(_url('FI', run, FIN, 500)): return run
        log('run', run, 'incomplet')
    return None

def echeances(run):
    return list(range(0, 49, 3)) + list(range(54, FIN + 1, 6))

# ---- interpolation grille native -> grille régulière (poids calculés une fois)
_W = {}
def _poids(run):
    if 'i' in _W: return _W
    from scipy.spatial import Delaunay
    t0 = time.time(); la, lo = _brut(_url('CLAT', run, 0)), _brut(_url('CLON', run, 0))
    if la is None or lo is None: raise RuntimeError('ICON-EU : coordonnées CLAT/CLON introuvables')
    if np.nanmax(np.abs(la)) < 3.2: la, lo = np.degrees(la), np.degrees(lo)   # au cas où elles seraient en radians
    lo = np.where(lo > 180, lo - 360, lo); m = 1.0
    sel = np.nonzero((lo > LO0 - m) & (lo < LO1 + m) & (la > LA0 - m) & (la < LA1 + m))[0]
    c = np.cos(np.radians((LA0 + LA1) / 2)); P = np.c_[lo[sel] * c, la[sel]]
    tri = Delaunay(P)
    gla, glo = np.meshgrid(LA1 - PAS * np.arange(NJ), LO0 + PAS * np.arange(NI), indexing='ij'); Q = np.c_[glo.ravel() * c, gla.ravel()]
    s = tri.find_simplex(Q); ok = s >= 0; T = tri.transform[s[ok]]; b = np.einsum('ijk,ik->ij', T[:, :2], Q[ok] - T[:, 2]); B = np.c_[b, 1 - b.sum(1)]
    I = np.zeros((Q.shape[0], 3), np.int64); Wt = np.zeros((Q.shape[0], 3), 'f4'); I[ok] = sel[tri.simplices[s[ok]]]; Wt[ok] = B
    _W.update(i=I, w=Wt, ok=ok)
    log(f'grille native : {len(sel)} cellules dans la fenêtre, interpolation prête en {time.time() - t0:.0f} s')
    return _W
def _reg(v):
    """Champ natif -> grille régulière NJ x NI (NaN hors des triangles, ou si un sommet manque)."""
    if v is None: return None
    W = _W; r = np.full(W['i'].shape[0], np.nan, 'f4'); r[W['ok']] = (v[W['i'][W['ok']]] * W['w'][W['ok']]).sum(1)
    return r.reshape(NJ, NI)

SIMPLES = {'pmer': 'PMSL', 't2': 'T_2M', 'u': 'U_10M', 'v': 'V_10M', 'tp': 'TOT_PREC', 'snowg': 'SNOW_GSP', 'snowc': 'SNOW_CON', 'gr': 'GRAU_GSP',
           'cl': 'CLCL', 'cm': 'CLCM', 'ch': 'CLCH', 'cape': 'CAPE_ML', 'iso0': 'HZEROCL', 'lpn': 'SNOWLMT',
           'sd': 'H_SNOW'}   # sd : épaisseur de neige au sol (m)
NIVX = {'t': 'T', 'z': 'FI', 'r': 'RELHUM'}
def _heures_raf(prec, h):
    """Heures de sortie d'ICON-EU dans ]prec, h] (horaires jusqu'à 78 h, puis toutes les 3 h)."""
    return [x for x in range(prec + 1, h + 1) if x <= 78 or x % 3 == 0]

def champs(run, echs):
    _poids(run); prec = None
    with ThreadPoolExecutor(12) as ex:
        for h in echs:
            t0 = time.time()
            taches = {n: _url(p, run, h) for n, p in SIMPLES.items()}
            taches.update({(k, n): _url(p, run, h, n) for k, p in NIVX.items() for n in NIV})
            taches.update({('jet', k): _url(p, run, h, 300) for k, p in (('u', 'U'), ('v', 'V'), ('z', 'FI'))})   # courant-jet (300 hPa)
            if prec is not None: taches.update({('raf', x): _url('VMAX_10M', run, x) for x in _heures_raf(prec, h)})
            elif h > 0: taches[('raf', h)] = _url('VMAX_10M', run, h)
            cles = list(taches); V = dict(zip(cles, ex.map(lambda k: _reg(_brut(taches[k])), cles)))
            F = {'_grille': dict(GRILLE)}
            for n in ('pmer', 't2', 'u', 'v', 'cl', 'cm', 'ch', 'cape', 'gr', 'tp'):
                if V.get(n) is not None: F[n] = V[n].astype('f4')
            if 'pmer' not in F: raise RuntimeError(f'ICON-EU : pression mer absente à +{h} h')
            sg, sc = V.get('snowg'), V.get('snowc')
            if sg is not None or sc is not None: F['sn'] = (np.nan_to_num(sg) if sg is not None else 0) + (np.nan_to_num(sc) if sc is not None else 0)
            if h == 0:
                for n in ('tp', 'sn', 'gr'): F[n] = np.zeros((NJ, NI), 'f4')
            for n in ('tp', 'sn', 'gr'):
                if n in F: F[n] = np.clip(np.nan_to_num(F[n]), 0, None).astype('f4')
            R = [V[k] for k in V if isinstance(k, tuple) and k[0] == 'raf' and V[k] is not None]
            if R: F['raf'] = np.nanmax(np.stack(R), 0).astype('f4')
            # iso 0 et limite des chutes de neige d'ICON (m au-dessus de la mer) : NaN là où le modèle n'en donne pas
            for n in ('iso0', 'lpn'):
                if V.get(n) is not None: F[n] = np.where((V[n] > -100) & (V[n] < 9000), np.maximum(V[n], 0), np.nan).astype('f4')
            if V.get('sd') is not None: F['sd'] = np.where((V['sd'] >= 0) & (V['sd'] < 60), V['sd'], 0).astype('f4')   # neige au sol (m)
            if all(V.get(('t', n)) is not None and V.get(('z', n)) is not None for n in NIV):
                niv = dict(p=list(NIV), t=np.stack([V['t', n] for n in NIV]).astype('f4'), z=np.stack([V['z', n] for n in NIV]).astype('f4'))
                if all(V.get(('r', n)) is not None for n in NIV): niv['r'] = np.stack([V['r', n] for n in NIV]).astype('f4')
                F['niv'] = niv
            else: log(f'+{h} h : niveaux de pression incomplets')
            if all(V.get(('jet', k)) is not None for k in 'uvz'): F.update({k + '300': V['jet', k].astype('f4') for k in 'uvz'})   # FI : m²/s²
            log(f'+{h} h : {len([k for k in V if V[k] is not None])}/{len(V)} champs en {time.time() - t0:.0f} s')
            prec = h
            yield h, F
