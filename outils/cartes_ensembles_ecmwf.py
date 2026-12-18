"""Ensembles du CEPMMT (ECMWF) pour outils/cartes_ensembles.py : IFS ENS (51 membres : contrôle + 50) et AIFS ENS (modèle IA, 51 membres).

Données ouvertes du CEPMMT, licence CC BY 4.0 (« Source : ECMWF ») ; un fichier GRIB2 par échéance et son index JSON (une ligne par message,
avec _offset et _length) : seuls les messages utiles sont téléchargés, par requêtes HTTP partielles (Range) regroupées quand ils se suivent.
  IFS ENS : <run>/ifs/0p25/enfo/…-enfo-ef (50 membres « pf ») ; contrôle = IFS « oper » (…/oper/…-oper-fc, même modèle, même résolution depuis 2023)
  AIFS ENS : <run>/aifs-ens/0p25/enfo/…-enfo-cf (contrôle) et …-enfo-pf (50 membres)
Miroirs (essai du 16/12) : AWS (ecmwf-forecasts), Google (ecmwf-open-data), puis data.ecmwf.int ; une réponse 503 ou 429 (limitation)
fait passer tout de suite au miroir suivant.
Champs : 2t, t 850 hPa, tp (cumul depuis le départ) toutes les 6 h jusqu'à +360 h ; jusqu'à +240 h (cartes de probabilité) aussi sf (neige,
équivalent en eau, cumul) et, pour IFS, la rafale (10fg, 10fg3 ou 10fg6 selon l'échéance ; AIFS ENS n'en publie pas).
Unités lues dans chaque message (clé GRIB « units ») : tp et sf en m (IFS) ou en kg/m² = mm (AIFS) -> mm.
Valeurs prises aux points de la boîte des cartes (grille de 0,5°, sous-ensemble exact de la grille de 0,25° du CEPMMT, sans interpolation).
"""
import json, os, random, threading, time, datetime as dt
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed
import numpy as np, requests

_M = {'aws': 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com', 'google': 'https://storage.googleapis.com/ecmwf-open-data', 'ecmwf': 'https://data.ecmwf.int/forecasts'}
MIROIRS = [_M[x] for x in os.environ.get('MIROIRS_ECMWF', 'aws,google,ecmwf').split(',') if x in _M]
NFIL = int(os.environ.get('ECMWF_FILS', '12'))
RAF = ('10fg', '10fg3', '10fg6', 'max_10fg3', 'max_10fg6', 'i10fg', 'max_i10fg')
FAMILLES = {'ifs': 'IFS ENS', 'aifs': 'AIFS ENS'}
NM = 51   # membres par ensemble du CEPMMT : contrôle (0) + 50

TLS = threading.local(); SL = threading.Lock()
STAT = dict(octets=0, requetes=0, e503=0, erreurs=0)
def ses():
    if not hasattr(TLS, 's'):
        TLS.s = requests.Session(); TLS.s.mount('https://', requests.adapters.HTTPAdapter(pool_connections=4, pool_maxsize=4))
    return TLS.s

def get(chemin, rng=None, miroirs=None, essais=5):
    """chemin relatif à la racine du miroir -> (octets, racine) ou (None, None). 503 / 429 : miroir suivant tout de suite ; autres erreurs :
    nouvel essai avec une attente croissante ; 403 / 404 : ce miroir n'a pas le fichier."""
    mir = list(miroirs or MIROIRS); k = 0; absent = set()
    while k < essais * len(mir) and len(absent) < len(mir):
        B = mir[k % len(mir)]; k += 1
        if B in absent: continue
        try:
            r = ses().get(f'{B}/{chemin}', headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=120)
            if r.status_code in (200, 206):
                with SL: STAT['octets'] += len(r.content); STAT['requetes'] += 1
                return r.content, B
            with SL:
                if r.status_code in (503, 429): STAT['e503'] += 1
                else: STAT['erreurs'] += 1
            if r.status_code in (403, 404): absent.add(B); continue
            time.sleep((.3 if r.status_code in (503, 429) else 1.5) * (1 + k // len(mir)) * (.5 + random.random()))
        except requests.RequestException:
            with SL: STAT['erreurs'] += 1
            time.sleep(1.5 * (1 + k // len(mir)) * (.5 + random.random()))
    return None, None

def existe(chemin):
    for B in MIROIRS:
        try:
            if ses().head(f'{B}/{chemin}', timeout=30).status_code == 200: return True
        except requests.RequestException: pass
    return False

def fichiers(fam, r, s):
    """[(chemin sans extension, type de membres)] d'une échéance : le contrôle d'abord."""
    d = f'{r:%Y%m%d}/{r:%H}z'; x = f'{r:%Y%m%d%H}0000-{s}h'
    if fam == 'ifs': return [f'{d}/ifs/0p25/oper/{x}-oper-fc', f'{d}/ifs/0p25/enfo/{x}-enfo-ef']
    return [f'{d}/aifs-ens/0p25/enfo/{x}-enfo-cf', f'{d}/aifs-ens/0p25/enfo/{x}-enfo-pf']

def run_complet(r, hmax=360):
    """Les deux ensembles du CEPMMT ont-ils publié leur dernière échéance pour ce run ?"""
    return all(existe(c + '.index') for fam in FAMILLES for c in fichiers(fam, r, hmax))

def plages(L, maxi=48e6):
    """[(offset, longueur, clé)] -> requêtes regroupées [(début, fin incluse, [(offset, longueur, clé)])] (messages contigus seulement)."""
    L = sorted(L); out = []
    for o, l, k in L:
        if out and o == out[-1][1] + 1 and o + l - out[-1][0] <= maxi: out[-1][1] = o + l - 1; out[-1][2].append((o, l, k))
        else: out.append([o, o + l - 1, [(o, l, k)]])
    return out

def decode(b, la, lo):
    """Message GRIB -> (valeurs aux points (la, lo) les plus proches, unités, début du cumul en h ou None)."""
    import eccodes as ec
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); a0, o0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        dla, dlo = ec.codes_get(g, 'jDirectionIncrementInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees'); jp = ec.codes_get(g, 'jScansPositively')
        try: u = ec.codes_get(g, 'units')
        except Exception: u = ''
        try: sr = str(ec.codes_get(g, 'stepRange'))
        except Exception: sr = ''
        v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    j = np.clip(np.round(((la - a0) if jp else (a0 - la)) / dla).astype(int), 0, nj - 1); i = np.round(((lo - o0) % 360) / dlo).astype(int) % ni
    deb = int(sr.split('-')[0]) if '-' in sr else None
    return v[np.ix_(j, i)].astype(np.float32), u, deb

def _voulu(e, s, hprob, fam):
    """clé du champ voulu pour une ligne d'index, ou None."""
    p, lt = e.get('param'), e.get('levtype')
    if lt == 'pl': return 't850' if p == 't' and int(e.get('levelist', 0)) == 850 else None
    if lt != 'sfc': return None
    if p == '2t': return 't2m'
    if p == 'tp': return 'tp'
    if s <= hprob and p == 'sf': return 'sf'
    if s <= hprob and fam == 'ifs' and p in RAF: return 'gust'
    return None

def echeance(a):
    """Une échéance d'un ensemble (exécuté dans un processus fils) -> (fam, s, {(champ, membre): valeurs}, {champ: (unités, début du cumul)}, stats)."""
    fam, r, s, hprob, la, lo = a
    av = dict(STAT); out = {}; meta = {}; t0 = time.time(); td = 0.; PAR = set()
    for ch in fichiers(fam, r, s):
        b, B = get(ch + '.index')
        if b is None: continue
        mir = [B] + [x for x in MIROIRS if x != B]; L = []; vu = set()
        for l in b.decode().splitlines():
            try: e = json.loads(l)
            except ValueError: continue
            if s == 24: PAR.add(f"{e.get('param')}:{e.get('levtype')}" + (f":{e.get('levelist')}" if e.get('levelist') else ''))
            c = _voulu(e, s, hprob, fam)
            if c is None or e.get('type') not in ('cf', 'pf', 'fc'): continue
            m = 0 if e['type'] in ('cf', 'fc') else int(e['number'])
            if (c, m) in vu: continue   # rafale : un seul des noms possibles
            vu.add((c, m)); L.append((e['_offset'], e['_length'], (c, m)))
        def un(pl):
            a0, a1, ms = pl; q, _ = get(ch + '.grib2', (a0, a1), miroirs=mir); return pl, q
        with ThreadPoolExecutor(NFIL) as ex:
            for (a0, a1, ms), q in ex.map(un, plages(L)):
                if q is None: continue
                for o, l, k in ms:
                    t1 = time.time()
                    try: z, u, deb = decode(q[o - a0:o - a0 + l], la, lo)
                    except Exception: continue
                    td += time.time() - t1; out[k] = z; meta.setdefault(k[0], (u, deb))
    st = {k: STAT[k] - av[k] for k in STAT}; st.update(t=time.time() - t0, td=td)
    if s == 24: st['params'] = sorted(PAR)   # inventaire des champs publiés à +24 h (journal)
    return fam, s, out, meta, st

def lance(familles, r, pas, hprob, la, lo, nproc=4):
    """Démarre les téléchargements (processus fils) et rend la main tout de suite : à appeler AVANT de lancer d'autres fils d'exécution
    (les processus sont créés ici, par copie du processus courant, pendant qu'aucun autre fil ne tient de verrou)."""
    ex = ProcessPoolExecutor(nproc)
    return dict(ex=ex, F=[ex.submit(echeance, (f, r, s, hprob, la, lo)) for s in pas for f in familles], familles=familles, pas=pas, hprob=hprob, ny=len(la), nx=len(lo), t0=time.time())

def recolte(L, log=print):
    """Attend la fin des téléchargements lancés par lance(). Renvoie {fam: dict(t2m, t850 en °C, p6 (pluie des 6 h, mm), snow (part de la
    pluie des 6 h tombée en neige, 0-1), gust (m/s) : tableaux [membre][échéance][lat][lon] (NaN si absent), manquants : {champ: nombre}, stats)}."""
    familles, pas, hprob, ny, nx, t0, F = L['familles'], L['pas'], L['hprob'], L['ny'], L['nx'], L['t0'], L['F']; n = len(pas)
    A = {f: {c: np.full((NM, n, ny, nx), np.nan, np.float32) for c in ('t2m', 't850', 'tp', 'sf', 'gust')} for f in familles}
    U = {f: {} for f in familles}; DEB = {f: {} for f in familles}; ST = {f: dict(octets=0, requetes=0, e503=0, erreurs=0, td=0.) for f in familles}
    with L['ex']:
        for k, fu in enumerate(as_completed(F), 1):
            try: f, s, out, meta, st = fu.result()
            except Exception as e: log('  échéance en échec :', repr(e)[:150]); continue
            i = pas.index(s)
            for (c, m), z in out.items(): A[f][c][m, i] = z
            for c, (u, deb) in meta.items(): U[f].setdefault(c, u); DEB[f][(c, s)] = deb
            for q in ST[f]: ST[f][q] += st.get(q, 0)
            if st.get('params'): log(f'  {FAMILLES[f]} +24 h, champs publiés ({len(st["params"])}) : ' + ' ; '.join(st['params']))
            if k % 30 == 0 or k == len(F):
                log(f'  CEPMMT : {k}/{len(F)} échéances ; ' + ' ; '.join(f'{FAMILLES[x]} {ST[x]["octets"] / 1e6:.0f} Mo, {ST[x]["requetes"]} requêtes, {ST[x]["e503"]} réponses 503' for x in familles)
                    + f' ; {time.time() - t0:.0f} s')
    R = {}
    for f in familles:
        X = A[f]; mm = lambda c: 1000. if U[f].get(c, 'm').strip() == 'm' else 1.   # m d'eau -> mm ; kg/m² = mm
        def six(c):   # cumul depuis le départ (ou fenêtres) -> quantité des 6 h, en mm
            C = X[c] * mm(c); P = np.full_like(C, np.nan)
            for i, s in enumerate(pas):
                deb = DEB[f].get((c, s))
                if deb is not None and deb == s - 6: P[:, i] = C[:, i]   # fenêtre de 6 h telle quelle
                elif s == 6: P[:, i] = C[:, i]
                elif i > 0 and pas[i - 1] == s - 6: P[:, i] = C[:, i] - C[:, i - 1]
            return np.clip(P, 0, None)
        p6 = six('tp'); s6 = six('sf')
        snow = np.where(p6 > .05, np.clip(s6 / np.maximum(p6, 1e-3), 0, 1), 0.).astype(np.float32)
        snow[np.isnan(s6)] = np.nan
        manq = {c: int(np.isnan(X[c][:, [i for i, s in enumerate(pas) if s <= (hprob if c in ('sf', 'gust') else pas[-1])], 0, 0]).sum()) for c in ('t2m', 't850', 'tp', 'sf', 'gust')}
        R[f] = dict(t2m=X['t2m'] - 273.15, t850=X['t850'] - 273.15, p6=p6, snow=snow, gust=X['gust'], manquants=manq, unites=U[f], stats=ST[f])
        log(f'  {FAMILLES[f]} : manquants (membre × échéance) {manq} ; unités {U[f]} ; {ST[f]["octets"] / 1e6:.0f} Mo, {ST[f]["requetes"]} requêtes, '
            f'{ST[f]["e503"]} réponses 503, {ST[f]["erreurs"]} autres erreurs, décodage {ST[f]["td"]:.0f} s')
    return R
