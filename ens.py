"""Fiabilité de chaque jour : accord des scénarios des deux ensembles.
- européen (CEPMMT ENS, 51 scénarios, CC BY 4.0) : probabilité de plus de 1 mm de pluie sur 24 h (produit tpg1, fenêtres 00-24 UTC) ;
- américain (NOAA GEFS, 31 scénarios, domaine public) : pluie de chaque scénario sur la journée et écart type de la température à 2 m.
Plus les scénarios divergent (pluie à 50 %, températures éclatées, ensembles en désaccord), plus le pourcentage baisse ; il peut remonter
d'un jour à l'autre si les scénarios se resserrent. Téléchargements partiels (quelques secondes), une fois par nouveau run (cache de la partie)."""
import datetime as dt, json, time, requests, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
UTC = dt.timezone.utc
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=32, pool_maxsize=32))
E = 'https://data.ecmwf.int/forecasts'; G = 'https://noaa-gefs-pds.s3.amazonaws.com'
MEMBRES = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
log = lambda *a: print(*a, flush=True)

def get(u, a=None, b=None):
    h = {'Range': f'bytes={a}-{b}'} if a is not None else {}
    for e in range(6):
        try:
            q = S.get(u, headers=h, timeout=60)
            if q.status_code in (200, 206): return q
        except requests.RequestException: pass
        time.sleep(2 * (e + 1))
    raise RuntimeError('introuvable : ' + u[-90:])
def existe(u):
    for e in range(3):
        try:
            c = S.head(u, timeout=30).status_code
            if c in (200, 404, 403): return c == 200
        except requests.RequestException: pass
        time.sleep(3)
    return False
def champ(b, la, lo):
    """Message GRIB -> valeurs aux points (point de grille le plus proche ; grille régulière en latitude/longitude, du nord au sud)."""
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj')
        a0, o0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        di, dj = ec.codes_get(g, 'iDirectionIncrementInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'); v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    j = np.clip(np.round((a0 - la) / dj).astype(int), 0, nj - 1); i = np.round(((lo - o0) % 360) / di).astype(int) % ni
    return v[j, i].astype('f4')

def url_ens(r): return f'{E}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/enfo/{r:%Y%m%d%H}0000-240h-enfo-ep'
def url_gefs(r, k, s): return f'{G}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/{k}.t{r:%H}z.pgrb2a.0p50.f{s:03d}'
def runs(now=None):
    """Derniers runs complets : ENS (00 / 12 UTC, produits à 240 h) et GEFS (toutes les 6 h, dernier scénario à 360 h, pour couvrir tous les jours affichés)."""
    now = now or dt.datetime.now(UTC); re_ = rg = None
    for i in range(6):
        d = now - dt.timedelta(hours=12 * i + 7); r = dt.datetime(d.year, d.month, d.day, d.hour // 12 * 12, tzinfo=UTC)
        if existe(url_ens(r) + '.index'): re_ = r; break
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i + 5); r = dt.datetime(d.year, d.month, d.day, d.hour // 6 * 6, tzinfo=UTC)
        if existe(url_gefs(r, 'gep30', 360) + '.idx'): rg = r; break
    return re_, rg

def note(pe, pa, st, ech):
    """Pourcentage de fiabilité d'un jour. pe, pa : probabilité de pluie (> 1 mm) des ensembles européen et américain (0-1, NaN si absent) ;
    st : écart type de la température entre les scénarios américains (°C) ; ech : échéance (jours).
    Barème de départ (à recaler sur les prévisions passées) : -10 points par degré d'écart, jusqu'à -30 quand la pluie est à pile ou face,
    -20 si les deux ensembles se contredisent complètement, et -1,5 par jour d'échéance (les ensembles sous-estiment un peu le doute lointain)."""
    w = np.where(np.isnan(pe), 0, 51) + np.where(np.isnan(pa), 0, 31)
    p = (np.nan_to_num(pe) * 51 * ~np.isnan(pe) + np.nan_to_num(pa) * 31 * ~np.isnan(pa)) / np.maximum(w, 1)
    dp = np.where(np.isnan(pe) | np.isnan(pa), 0, np.abs(np.nan_to_num(pe) - np.nan_to_num(pa)))
    f = 100 - 10 * st - 30 * 4 * p * (1 - p) - 20 * dp - 1.5 * ech
    return np.where((w > 0) & np.isfinite(st), np.clip(f, 15, 97), np.nan)

def fiabilite(la, lo, now=None):
    t0 = time.time(); now = now or dt.datetime.now(UTC); re_, rg = runs(now)
    if re_ is None and rg is None: log('fiabilité : aucun ensemble disponible'); return None
    PE, PA, TA = {}, {}, {}
    if re_:
        try:
            L = [json.loads(l) for l in get(url_ens(re_) + '.index').text.splitlines()]
            W = [x for x in L if x.get('param') == 'tpg1' and (re_ + dt.timedelta(hours=int(x['step'].split('-')[0]))).hour == 0]
            def un(x): return (re_ + dt.timedelta(hours=int(x['step'].split('-')[0]))).date(), champ(get(url_ens(re_) + '.grib2', x['_offset'], x['_offset'] + x['_length'] - 1).content, la, lo) / 100
            with ThreadPoolExecutor(6) as ex: PE = dict(ex.map(un, W))
            log('fiabilité : ensemble européen', re_.strftime('%d/%m %Hh'), len(PE), 'jours en', round(time.time() - t0), 's')
        except Exception as e: log('fiabilité : ensemble européen indisponible :', repr(e)[:150]); re_ = None
    if rg:
        t1 = time.time()
        try:
            def un(a):
                k, s = a; Lx = get(url_gefs(rg, k, s) + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in Lx]; o = {}
                for c, motif in (('p', ':APCP:surface:'), ('t', ':TMP:2 m above ground:')):
                    i = next((i for i, l in enumerate(Lx) if motif in l), None)
                    if i is not None: o[c] = champ(get(url_gefs(rg, k, s), off[i], off[i + 1] - 1 if i + 1 < len(off) else '').content, la, lo)
                return a, o
            pas = list(range(6, 361, 6))   # 15 jours : tous les jours affichés par le site (au-delà de 10 jours, seul l'ensemble américain)
            with ThreadPoolExecutor(24) as ex: R = dict(ex.map(un, [(k, s) for k in MEMBRES for s in pas]))
            jours = sorted({(rg + dt.timedelta(hours=s - 1)).date() for s in pas})
            for D in jours:   # pas dont la fin tombe dans ]D 00 h, D+1 00 h] (UTC) : 4 cumuls de 6 h
                ss = [s for s in pas if (rg + dt.timedelta(hours=s - 1)).date() == D]
                if len(ss) < 4 or any('p' not in R[(k, s)] or 't' not in R[(k, s)] for k in MEMBRES for s in ss): continue
                P = np.array([sum(R[(k, s)]['p'] for s in ss) for k in MEMBRES]); T = np.array([[R[(k, s)]['t'] for s in ss] for k in MEMBRES])
                PA[D] = (P >= 1).mean(axis=0); TA[D] = T.std(axis=0).mean(axis=0)
            log('fiabilité : ensemble américain', rg.strftime('%d/%m %Hh'), len(PA), 'jours en', round(time.time() - t1), 's')
        except Exception as e: log('fiabilité : ensemble américain indisponible :', repr(e)[:150]); rg = None
    dates = sorted(d for d in set(PE) | set(TA) if d in TA and d > now.date() - dt.timedelta(days=1))
    if not dates: return None
    NN = np.full(len(la), np.nan, 'f4')
    F = np.array([note(PE.get(D, NN), PA.get(D, NN), TA[D], (dt.datetime(D.year, D.month, D.day, 12, tzinfo=UTC) - now).total_seconds() / 86400) for D in dates], 'f4')
    log('fiabilité :', len(dates), 'jours, du', dates[0], 'au', dates[-1], 'en', round(time.time() - t0), 's')
    return dict(run_ens=re_, run_gefs=rg, dates=[d.isoformat() for d in dates], f=F,
                pe=np.array([PE.get(D, NN) for D in dates], 'f4'), pa=np.array([PA.get(D, NN) for D in dates], 'f4'), st=np.array([TA[D] for D in dates], 'f4'))
