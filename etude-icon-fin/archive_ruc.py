"""Étude ICON-D2-RUC (demande de Raph du 20/12) : archive horaire, sur 2 semaines, des prévisions disponibles à chaque heure aux stations
de l'étude (etude-icon-fin/stations_etude.json), pour les comparer ensuite aux mesures heure par heure, à 1-3 h, 4-6 h et 7-12 h :
  - ICON-D2-RUC (DWD, 2,2 km, run toutes les heures) et ICON-D2 (run toutes les 3 h) : T_2M et TOT_PREC, échéances 0 à 12 h, maille la plus
    proche de la station (grille native, CLAT/CLON), altitude de la maille (HSURF) gardée pour la correction ;
  - AROME : dernier prev/AAAAMMJJHH.npz de la branche historique (tableaux st_aro_t / st_aro_r de la collecte, déjà aux stations) ;
  - AROME-PI : pi.json + images de la branche satpi (pluie au quart d'heure, canal rouge) lues aux stations ;
  - mesures : dernier obs/AAAAMMJJHH.json.gz de la branche historique, réduit aux stations de l'étude (t, rr1).
Chaque prévision est datée « vu » = heure où cette tâche l'a trouvée : on compare ce qui était réellement disponible à chaque heure.
Ne touche ni au site, ni à la collecte, ni à leurs branches ; écrit seulement dans le dossier donné (branche etude-ruc).
  python archive_ruc.py SORTIE        (s'arrête de lui-même après FIN)"""
import datetime as dt, gzip, io, json, math, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, eccodes as ec

UTC = dt.timezone.utc; NOW = dt.datetime.now(UTC); FIN = dt.datetime(2027, 1, 6, tzinfo=UTC)
ICI = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]
DW = 'https://opendata.dwd.de/weather/nwp/v1/m'; H = 12
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=16, pool_maxsize=16))
log = lambda *a: print('[ruc]', *a, flush=True)
ST = json.load(open(os.path.join(ICI, 'stations_etude.json')))
IDS = np.array([s['id'] for s in ST]); LAT = np.array([s['lat'] for s in ST]); LON = np.array([s['lon'] for s in ST])

def git(*a): return subprocess.run(['git', *a], capture_output=True, check=True).stdout
def ecrit(rel, **kw):
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); np.savez_compressed(p, **kw); log('écrit', rel)
def existe(rel): return os.path.exists(os.path.join(OUT, rel))

# ---------------------------------------------------------------- ICON-D2-RUC et ICON-D2 (grille native)
def brut(u):
    for k in range(4):
        try:
            r = S.get(u, timeout=90)
            if r.status_code == 404: return None
            r.raise_for_status(); g = ec.codes_new_from_message(r.content)
            try: ec.codes_set(g, 'missingValue', 9.999e20); v = ec.codes_get_values(g).astype('f4'); v[v > 9e20] = np.nan; return v
            finally: ec.codes_release(g)
        except Exception as e: err = e; time.sleep(5 * (k + 1))
    raise RuntimeError(f'{u} : {err!r}'[:200])
def url(mod, p, run, h, m=0): return f'{DW}/{mod}/p/{p}/r/{run:%Y-%m-%dT%H}%3A00/s/PT{h:03d}H{m:02d}M.grib2'
def ok(u):
    try: return S.head(u, timeout=30).status_code == 200
    except requests.RequestException: return False
_G = {}
def grille(mod, run):
    """Indice de la maille la plus proche de chaque station, et son altitude (HSURF) ; gardé dans SORTIE/grille-<mod>.npz."""
    if mod in _G: return _G[mod]
    rel = f'grille-{mod}.npz'
    if existe(rel): z = np.load(os.path.join(OUT, rel)); _G[mod] = (z['i'], z['z']); return _G[mod]
    from scipy.spatial import cKDTree
    la, lo = brut(url(mod, 'CLAT', run, 0)), brut(url(mod, 'CLON', run, 0))
    if la is None: raise RuntimeError(f'{mod} : CLAT introuvable')
    if np.nanmax(np.abs(la)) < 3.2: la, lo = np.degrees(la), np.degrees(lo)
    c = math.cos(math.radians(46.5)); _, i = cKDTree(np.c_[lo * c, la]).query(np.c_[LON * c, LAT])
    hs = brut(url(mod, 'HSURF', run, 0)); z = hs[i] if hs is not None else np.full(len(i), np.nan, 'f4')
    ecrit(rel, i=i, z=z, ids=IDS); _G[mod] = (i, z); return _G[mod]
def icon(mod, pas):
    h0 = NOW.replace(minute=0, second=0, microsecond=0); h0 -= dt.timedelta(hours=h0.hour % pas)
    for k in range(4):                               # le plus récent d'abord ; rattrape un run manqué
        run = h0 - dt.timedelta(hours=pas * k); rel = f'{mod}/{run:%Y%m%d%H}.npz'
        if existe(rel): continue
        if not (ok(url(mod, 'T_2M', run, H)) and ok(url(mod, 'TOT_PREC', run, H))): log(mod, f'{run:%d %Hh}', 'incomplet'); continue
        i, z = grille(mod, run)
        with ThreadPoolExecutor(8) as ex:
            T = list(ex.map(lambda h: brut(url(mod, 'T_2M', run, h)), range(H + 1)))
            P = list(ex.map(lambda h: brut(url(mod, 'TOT_PREC', run, h)), range(H + 1)))
        nan = np.full(len(i), np.nan, 'f4'); f = lambda L, d: np.array([nan if v is None else v[i] - d for v in L], 'f4')
        ecrit(rel, run=run.isoformat(), vu=NOW.isoformat(), t=f(T, 273.15), tp=f(P, 0), z=z)

# ---------------------------------------------------------------- AROME (archive de la collecte) et mesures (branche historique)
def dernier(ref, motif):
    L = [x for x in git('ls-tree', '--name-only', ref, motif.split('/')[0] + '/').decode().split() if re.fullmatch(motif, x)]
    return max(L) if L else None
def arome():
    f = dernier('origin/historique', r'prev/\d{10}\.npz')
    if not f or existe('aro/' + f[5:]): return
    A = np.load(io.BytesIO(git('show', f'origin/historique:{f}')))
    ecrit('aro/' + f[5:], run=str(A['run']), vu=NOW.isoformat(), ids=A['st_id'], z=A['st_z'], za=A['st_za'],
          t=A['st_aro_t'].astype('f4'), r=A['st_aro_r'].astype('f4'))
def mesures():
    f = dernier('origin/historique', r'obs/\d{10}\.json\.gz')
    if not f or os.path.exists(os.path.join(OUT, f)): return
    J = json.loads(gzip.decompress(git('show', f'origin/historique:{f}'))); E = set(IDS)
    J = [[o['geo_id_insee'], o['validity_time'], o.get('t'), o.get('rr1')] for o in J if o.get('geo_id_insee') in E]
    p = os.path.join(OUT, f); os.makedirs(os.path.dirname(p), exist_ok=True)
    with gzip.open(p, 'wt') as fh: json.dump(J, fh, separators=(',', ':'))
    log('écrit', f, len(J), 'mesures')

# ---------------------------------------------------------------- AROME-PI (branche satpi, format décrit dans outils/aromepi.py)
def aromepi():
    import cv2
    P = json.loads(git('show', 'origin/satpi:pi.json')); run = dt.datetime.fromisoformat(P['run'].replace('Z', '+00:00'))
    rel = f'pi/{run:%Y%m%d%H}.npz'
    if existe(rel) or len(P.get('i', [])) < 24: return
    M = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
    x = np.round((LON + 12.6) * 100).astype(int); y = np.round([(M(51.5) - M(la)) * 180 / math.pi * 100 for la in LAT]).astype(int)
    dedans = (x >= 0) & (x < 2250) & (y >= 0) & (y < 1406); x, y = np.clip(x, 0, 2249), np.clip(y, 0, 1405)
    R = []
    for im in P['i']:
        a = cv2.imdecode(np.frombuffer(git('show', f'origin/satpi:{im}'), np.uint8), cv2.IMREAD_COLOR)   # BGR
        o = a[y, x, 2].astype('f4'); mmh = np.where(o > 0, .06 * 1000 ** (o / 252), 0)
        R.append(np.where(dedans, mmh / 4, np.nan))                                                     # mm dans le quart d'heure
    ecrit(rel, run=run.isoformat(), vu=NOW.isoformat(), t=np.array(P['t']), r=np.array(R, 'f4'))

if __name__ == '__main__':
    if NOW > FIN: log('étude terminée, rien à faire'); sys.exit(0)
    err = 0
    for nom, f in (('ICON-D2-RUC', lambda: icon('icon-d2-ruc', 1)), ('ICON-D2', lambda: icon('icon-d2', 3)),
                   ('AROME', arome), ('AROME-PI', aromepi), ('mesures', mesures)):
        try: f()
        except Exception as e: err += 1; log(nom, 'échec :', repr(e)[:300])
    sys.exit(1 if err == 5 else 0)
