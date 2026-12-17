#!/usr/bin/env python3
"""ESSAI (jetable) : vérification rétroactive de GEFS, IFS ENS et AIFS ENS contre les mesures Météo-France, sur des runs passés.

  python outils/essai_ens_verif.py prev --sortie S --debut 2026-11-20 --fin 2026-12-14 [--heure 12] [--tranche i/n] [--stations obs/stations.csv]
      runs passés (archives : NOAA noaa-gefs-pds et CEPMMT ecmwf-forecasts sur AWS) -> S/prev-<run>.npz : valeurs des membres aux stations
  python outils/essai_ens_verif.py rapport --sortie S [--stations obs/stations.csv]
      mesures horaires Météo-France (data.gouv : T, RR1, FF) -> scores par échéance, S/scores.json et un tableau dans le journal

Grandeurs comparées (mêmes définitions pour les trois ensembles, aucune correction de biais, sauf l'altitude : -0,65 °C / 100 m
entre le relief du modèle et la station) :
  - température à 2 m aux instants 00, 06, 12, 18 UTC (J+j = échéances de 24(j-1) à 24j h) ; - pluie des jours UTC (00-24 h, J+j = j-ième jour après la date du run) ;
  - vent moyen à 10 m (m/s) à 12 UTC, jusqu'à 120 h.
Scores : CRPS « équitable » (fair CRPS, comparable entre ensembles de tailles différentes), erreur absolue de la moyenne de l'ensemble,
rapport dispersion / erreur (≈ 1 si l'ensemble doute autant qu'il se trompe), score de Brier pour « plus de 1 mm » (pluie du jour).
Combinaisons : GEFS + IFS ENS, IFS + AIFS, les trois (chaque membre compte autant).
Source des prévisions du CEPMMT : ECMWF, données ouvertes CC BY 4.0.
"""
import argparse, csv, datetime as dt, gzip, io, json, os, re, sys, time, random, threading, glob, collections
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import numpy as np, requests

UTC = dt.timezone.utc
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.0f} s]', *a, flush=True)
ECM = ['https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com', 'https://storage.googleapis.com/ecmwf-open-data']
GEFS = 'https://noaa-gefs-pds.s3.amazonaws.com'
HT, HV = 216, 120   # dernière échéance : température et pluie (J+9), vent (J+5, à 12 UTC seulement : les messages de vent sont les plus lourds)
GR = .0065

TLS = threading.local(); SL = threading.Lock(); STAT = collections.Counter()
def ses():
    if not hasattr(TLS, 's'): TLS.s = requests.Session()
    return TLS.s
def get(chemin, rng=None, miroirs=(GEFS,), essais=5):
    for B in miroirs:
        for k in range(essais):
            try:
                r = ses().get(f'{B}/{chemin}', headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=120)
                if r.status_code in (200, 206):
                    with SL: STAT['octets'] += len(r.content); STAT['req'] += 1
                    return r.content, B
                with SL: STAT[f'http{r.status_code}'] += 1
                if r.status_code in (403, 404): break
            except requests.RequestException:
                with SL: STAT['exc'] += 1
            time.sleep(min(30, 1.5 * 2 ** k) * (.5 + random.random()))
    return None, None

def aux_points(b, la, lo):
    """Message GRIB -> valeurs au point de grille le plus proche de chaque station."""
    import eccodes as ec
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); a0, o0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        di, dj = ec.codes_get(g, 'iDirectionIncrementInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'); jp = ec.codes_get(g, 'jScansPositively')
        try: sr = ec.codes_get(g, 'stepRange')
        except Exception: sr = ''
        v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    j = np.clip(np.round(((la - a0) if jp else (a0 - la)) / dj).astype(int), 0, nj - 1); i = np.round(((lo - o0) % 360) / di).astype(int) % ni
    return v[j, i].astype('f4'), sr

def plages(L, maxi=64e6):
    L = sorted(L); out = []
    for o, l, k in L:
        if out and o == out[-1][1] + 1 and o + l - out[-1][0] <= maxi: out[-1][1] = o + l - 1; out[-1][2].append((o, l, k))
        else: out.append([o, o + l - 1, [(o, l, k)]])
    return out

# ---------------------------------------------------------------- stations
def points(stations_csv, n_max=80):
    ST = {}
    for r in csv.reader(open(stations_csv, encoding='latin-1'), delimiter=';'):
        try: ST[r[0]] = (float(r[3]), float(r[4]), float(r[5]), r[7] if len(r) > 7 else '')
        except (ValueError, IndexError): pass
    km = lambda a, b, c, d: np.hypot((a - c) * 111.2, (b - d) * 111.2 * np.cos(np.radians(a)))
    P = {}
    f = os.path.join(ICI, 'verif_stations.json')
    if os.path.exists(f):
        for s in json.load(open(f, encoding='utf-8')):
            if s['id'] in ST: P[s['id']] = dict(id=s['id'], nom=s['nom'], la=ST[s['id']][0], lo=ST[s['id']][1], z=ST[s['id']][2])
    for v in json.load(open(os.path.join(RACINE, 'villes.json'), encoding='utf-8')):
        c = sorted((km(v['la'], v['lo'], a[0], a[1]) + (0 if a[3] == 'RADOME' else 2), k) for k, a in ST.items() if abs(a[0] - v['la']) < .2 and abs(a[1] - v['lo']) < .3)
        if c and c[0][0] <= 10 and c[0][1] not in P:
            k = c[0][1]; P[k] = dict(id=k, nom=v['id'], la=ST[k][0], lo=ST[k][1], z=ST[k][2])
    return list(P.values())[:n_max]

# ---------------------------------------------------------------- prévisions passées
def pas_voulus(run):
    sT = list(range(6, HT + 1, 6)); sP = [s for s in sT if (run + dt.timedelta(hours=s)).hour == 0]; sV = [s for s in sT if s <= HV and (run + dt.timedelta(hours=s)).hour == 12]
    return sT, sP, sV

def ecmwf_run(mod, run, la, lo):
    """mod : ifs | aifs -> dict(t=[m][sT][pt] K, tp=[m][sP][pt] m (cumul depuis le départ), u, v=[m][sV][pt], z=[pt] m)."""
    sT, sP, sV = pas_voulus(run); d = f'{run:%Y%m%d}/{run:%H}z'
    def fich(s):
        if mod == 'ifs': return [f'{d}/ifs/0p25/oper/{run:%Y%m%d%H}0000-{s}h-oper-fc', f'{d}/ifs/0p25/enfo/{run:%Y%m%d%H}0000-{s}h-enfo-ef']
        return [f'{d}/aifs-ens/0p25/enfo/{run:%Y%m%d%H}0000-{s}h-enfo-cf', f'{d}/aifs-ens/0p25/enfo/{run:%Y%m%d%H}0000-{s}h-enfo-pf']
    def un(s):
        voulus = {'2t': 't'} if s in sT else {}
        if s in sP: voulus['tp'] = 'tp'
        if s in sV: voulus.update({'10u': 'u', '10v': 'v'})
        o = {}
        for ch in fich(s):
            b, B = get(ch + '.index', miroirs=ECM)
            if b is None: continue
            L = []
            for l in b.decode().splitlines():
                try: e = json.loads(l)
                except Exception: continue
                if e.get('levtype') == 'sfc' and e.get('param') in voulus and e.get('type') in ('cf', 'pf', 'fc'):
                    L.append((e['_offset'], e['_length'], (voulus[e['param']], 0 if e['type'] in ('cf', 'fc') else int(e['number']))))
            mir = [B] + [x for x in ECM if x != B]
            for a0, a1, ms in plages(L):
                q, _ = get(ch + '.grib2', (a0, a1), miroirs=mir)
                if q is None: continue
                for of, ln, k in ms: o[k] = aux_points(q[of - a0:of - a0 + ln], la, lo)[0]
        return s, o
    with ThreadPoolExecutor(12) as ex: R = dict(ex.map(un, sT))
    N = 51; nan = np.full(len(la), np.nan, 'f4')
    A = dict(t=np.array([[R[s].get(('t', m), nan) for s in sT] for m in range(N)]),
             tp=np.array([[R[s].get(('tp', m), nan) for s in sP] for m in range(N)]),
             u=np.array([[R[s].get(('u', m), nan) for s in sV] for m in range(N)]), v=np.array([[R[s].get(('v', m), nan) for s in sV] for m in range(N)]))
    # relief : z au sol à l'échéance 0 (fichier du modèle, sinon IFS oper, même grille 0,25°)
    z = None
    for ch in ([f'{d}/aifs-ens/0p25/enfo/{run:%Y%m%d%H}0000-0h-enfo-cf'] if mod == 'aifs' else []) + [f'{d}/ifs/0p25/oper/{run:%Y%m%d%H}0000-0h-oper-fc']:
        b, B = get(ch + '.index', miroirs=ECM)
        if b is None: continue
        x = next((e for e in map(json.loads, [l for l in b.decode().splitlines() if l.strip()]) if e.get('param') == 'z' and e.get('levtype') == 'sfc'), None)
        if x:
            q, _ = get(ch + '.grib2', (x['_offset'], x['_offset'] + x['_length'] - 1), miroirs=ECM)
            if q is not None: z = aux_points(q, la, lo)[0] / 9.80665; A['z_src'] = ch.split('/')[2]; break
    A['z'] = z if z is not None else np.full(len(la), np.nan, 'f4')
    return A

GM = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
def gefs_run(run, la, lo):
    sT, sP, sV = pas_voulus(run)
    def un(a):
        m, s = a; k = GM[m]; ch = f'gefs.{run:%Y%m%d}/{run:%H}/atmos/pgrb2ap5/{k}.t{run:%H}z.pgrb2a.0p50.f{s:03d}'; o = {}
        b, _ = get(ch + '.idx')
        if b is None: return a, o
        Lx = [l.split(':') for l in b.decode().strip().splitlines()]
        vc = {'TMP:2 m above ground': 't', 'APCP:surface': 'p'}
        if s in sV: vc.update({'UGRD:10 m above ground': 'u', 'VGRD:10 m above ground': 'v'})
        for i, l in enumerate(Lx):
            c = vc.get(':'.join(l[3:5]))
            if c:
                of = int(l[1]); fin = int(Lx[i + 1][1]) - 1 if i + 1 < len(Lx) else of + 20_000_000
                q, _ = get(ch, (of, fin))
                if q is not None: o[c] = aux_points(q, la, lo)[0]; o[c + '_desc'] = l[5]
        return a, o
    with ThreadPoolExecutor(24) as ex: R = dict(ex.map(un, [(m, s) for m in range(31) for s in sT]))
    nan = np.full(len(la), np.nan, 'f4')
    # pluie : APCP de chaque fichier ; cumul de 6 h (« a-b hour acc ») ou depuis le départ -> cumul depuis le départ reconstitué
    CP = np.full((31, len(sT), len(la)), np.nan, 'f4')
    for m in range(31):
        C = {0: np.zeros(len(la), 'f4')}
        for k, s in enumerate(sT):
            o = R[(m, s)]
            if 'p' not in o: continue
            q = re.match(r'(\d+)-(\d+) hour acc', o.get('p_desc', '')); a = int(q.group(1)) if q else s - 6
            if a in C: C[s] = C[a] + o['p']; CP[m, k] = C[s]
    A = dict(t=np.array([[R[(m, s)].get('t', nan) for s in sT] for m in range(31)]),
             tp=CP[:, [sT.index(s) for s in sP]] / 1000.,   # en m, comme le CEPMMT
             u=np.array([[R[(m, s)].get('u', nan) for s in sV] for m in range(31)]), v=np.array([[R[(m, s)].get('v', nan) for s in sV] for m in range(31)]))
    z = np.full(len(la), np.nan, 'f4')
    ch = f'gefs.{run:%Y%m%d}/{run:%H}/atmos/pgrb2bp5/gep01.t{run:%H}z.pgrb2b.0p50.f006'
    b, _ = get(ch + '.idx')
    if b:
        Lx = [l.split(':') for l in b.decode().strip().splitlines()]
        i = next((i for i, l in enumerate(Lx) if ':'.join(l[3:5]) == 'HGT:surface'), None)
        if i is not None:
            q, _ = get(ch, (int(Lx[i][1]), int(Lx[i + 1][1]) - 1)); z = aux_points(q, la, lo)[0] if q else z
    A['z'] = z
    return A

def un_run(a):
    run, sortie, P = a
    f = os.path.join(sortie, f'prev-{run:%Y%m%d%H}.npz')
    if os.path.exists(f): return f
    la = np.array([p['la'] for p in P]); lo = np.array([p['lo'] for p in P]); out = {}
    for mod in ('gefs', 'ifs', 'aifs'):
        t0 = time.time(); o0 = STAT['octets']; r0 = STAT['req']
        try: A = gefs_run(run, la, lo) if mod == 'gefs' else ecmwf_run(mod, run, la, lo)
        except Exception as e: log(f'  {run:%Y-%m-%d %H} {mod} : échec {e!r:.150}'); continue
        ok = float(np.isfinite(A['t']).mean())
        log(f'  {run:%Y-%m-%d %H} {mod} : {ok:.0%} des températures, pluie {np.isfinite(A["tp"]).mean():.0%}, vent {np.isfinite(A["u"]).mean():.0%}, relief {"oui" if np.isfinite(A["z"]).any() else "non"} ;'
            f' {(STAT["octets"] - o0) / 1e9:.2f} Go, {STAT["req"] - r0} requêtes, {time.time() - t0:.0f} s ; erreurs {dict((k, v) for k, v in STAT.items() if k not in ("octets", "req"))}')
        for k, v in A.items():
            if isinstance(v, np.ndarray): out[f'{mod}_{k}'] = v.astype('f4')
    np.savez_compressed(f, run=f'{run:%Y%m%d%H}', ids=np.array([p['id'] for p in P]), z=np.array([p['z'] for p in P], 'f4'), **out)
    return f

def prev(a):
    P = points(a.stations); log('stations :', len(P))
    d0, d1 = dt.date.fromisoformat(a.debut), dt.date.fromisoformat(a.fin)
    runs = [dt.datetime(d.year, d.month, d.day, a.heure) for d in (d0 + dt.timedelta(days=k) for k in range((d1 - d0).days + 1))]
    i, n = (int(x) for x in a.tranche.split('/')); runs = runs[i::n]
    os.makedirs(a.sortie, exist_ok=True); log('runs :', [f'{r:%m-%d}' for r in runs])
    with ProcessPoolExecutor(a.proc) as ex: list(ex.map(un_run, [(r, a.sortie, P) for r in runs]))
    json.dump(P, open(os.path.join(a.sortie, 'stations.json'), 'w'), ensure_ascii=False)

# ---------------------------------------------------------------- mesures
def mesures_datagouv(ids, d0, d1):
    """{station: {AAAA-MM-JJTHH (UTC): (t, rr1, ff)}} : fichiers horaires Météo-France sur data.gouv."""
    r = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/', timeout=60)
    R = r.json()['resources']; M = collections.defaultdict(dict)
    for dep in sorted({i[:2] for i in ids}):
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])
        if not rs: continue
        x = rs[-1]
        for e in range(4):
            try: b = requests.get(x['url'], timeout=300).content; break
            except requests.RequestException: time.sleep(5)
        else: continue
        f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
        rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T')
        iR = h.index('RR1') if 'RR1' in h else None; iF = h.index('FF') if 'FF' in h else None
        a_, b_ = f'{d0:%Y%m%d}', f'{d1 + dt.timedelta(days=1):%Y%m%d}'; last = ''
        num = lambda s: float(s.replace(',', '.')) if s else None
        for row in rd:
            if row[iN] in ids and a_ <= row[iD][:8] <= b_:
                k = f'{row[iD][:4]}-{row[iD][4:6]}-{row[iD][6:8]}T{row[iD][8:10]}'
                try: M[row[iN]][k] = (num(row[iT]), num(row[iR]) if iR is not None else None, num(row[iF]) if iF is not None else None)
                except ValueError: pass
                last = max(last, row[iD])
        log(f'  mesures {dep} ({x["title"]}) : jusqu’au {last}')
    return M

# ---------------------------------------------------------------- scores
def crps_fair(X, y):
    """X : [membres][cas], y : [cas] -> CRPS équitable par cas (NaN si y absent)."""
    X = np.asarray(X, 'f8'); M = X.shape[0]
    a = np.abs(X - y[None]).mean(0)
    Xs = np.sort(X, 0); k = np.arange(1, M + 1)[:, None]
    b = (2 * (2 * k - M - 1) * Xs).sum(0) / (M * (M - 1)) / 2   # (1 / 2M(M-1)) Σ|xi - xj| via les rangs
    return a - b

def rapport(a):
    F = sorted(glob.glob(os.path.join(a.sortie, '**', 'prev-*.npz'), recursive=True))
    P = None
    for f in glob.glob(os.path.join(a.sortie, '**', 'stations.json'), recursive=True): P = json.load(open(f)); break
    D = [dict(np.load(f)) for f in F]; log('runs :', len(D))
    ids = [str(x) for x in D[0]['ids']]; zst = D[0]['z']
    runs = [dt.datetime.strptime(str(d['run']), '%Y%m%d%H') for d in D]
    M = mesures_datagouv(set(ids), min(runs).date(), max(runs).date() + dt.timedelta(days=10))
    obs = lambda s, t, c: (M.get(s, {}).get(t.strftime('%Y-%m-%dT%H')) or (None, None, None))[c]
    MODS = ('gefs', 'ifs', 'aifs'); COMB = {'gefs': ('gefs',), 'ifs': ('ifs',), 'aifs': ('aifs',), 'gefs+ifs': ('gefs', 'ifs'), 'ifs+aifs': ('ifs', 'aifs'), 'les 3': MODS}
    C = collections.defaultdict(lambda: collections.defaultdict(list))   # (grandeur, jour) -> source -> [scores…]
    ZZ = collections.defaultdict(list)   # (grandeur, jour, source) -> [(membres × cas, mesures)] : pour le CRPS après retrait du biais moyen
    for d, run in zip(D, runs):
        if not all(f'{m}_t' in d for m in MODS): log('  run incomplet', run, [m for m in MODS if f'{m}_t' not in d]); continue
        sT, sP, sV = pas_voulus(run)
        # température : instants, altitude corrigée
        for k, s in enumerate(sT):
            t = run + dt.timedelta(hours=s); y = np.array([obs(i, t, 0) if obs(i, t, 0) is not None else np.nan for i in ids])
            X = {m: d[f'{m}_t'][:, k] - 273.15 + GR * (np.nan_to_num(d[f'{m}_z'], nan=0) - zst) * np.isfinite(d[f'{m}_z']) for m in MODS}
            ok = np.isfinite(y) & np.all([np.isfinite(X[m]).sum(0) >= .9 * X[m].shape[0] for m in MODS], 0)
            if not ok.any(): continue
            j = (s - 1) // 24 + 1
            for c, ms in COMB.items():
                Z = np.concatenate([X[m][:, ok] for m in ms]); Z = np.where(np.isfinite(Z), Z, np.nanmean(Z, 0))
                e = Z.mean(0) - y[ok]; ZZ[('t2m', j, c)].append((Z, y[ok]))
                C[('t2m', j)][c] += [(crps, abs(ee), ee, sd) for crps, ee, sd in zip(crps_fair(Z, y[ok]), e, Z.std(0, ddof=1))]
        # vent moyen à 10 m
        for k, s in enumerate(sV):
            t = run + dt.timedelta(hours=s); y = np.array([obs(i, t, 2) if obs(i, t, 2) is not None else np.nan for i in ids])
            X = {m: np.hypot(d[f'{m}_u'][:, k], d[f'{m}_v'][:, k]) for m in MODS}
            ok = np.isfinite(y) & np.all([np.isfinite(X[m]).sum(0) >= .9 * X[m].shape[0] for m in MODS], 0)
            if not ok.any(): continue
            j = (s - 1) // 24 + 1
            for c, ms in COMB.items():
                Z = np.concatenate([X[m][:, ok] for m in ms]); Z = np.where(np.isfinite(Z), Z, np.nanmean(Z, 0)); e = Z.mean(0) - y[ok]; ZZ[('vent', j, c)].append((Z, y[ok]))
                C[('vent', j)][c] += [(crps, abs(ee), ee, sd) for crps, ee, sd in zip(crps_fair(Z, y[ok]), e, Z.std(0, ddof=1))]
        # pluie des jours UTC
        for k in range(1, len(sP)):
            s0, s1 = sP[k - 1], sP[k]; d0 = run + dt.timedelta(hours=s0)
            y = []
            for i in ids:
                R = [obs(i, d0 + dt.timedelta(hours=h), 1) for h in range(1, 25)]; R = [x for x in R if x is not None]
                y.append(sum(R) if len(R) >= 22 else np.nan)
            y = np.array(y)
            X = {m: np.clip((d[f'{m}_tp'][:, k] - d[f'{m}_tp'][:, k - 1]) * (1. if np.nanmax(d[f'{m}_tp']) > 2 else 1000.), 0, None) for m in MODS}   # AIFS ENS : tp en kg/m² (= mm) ; IFS : en m
            ok = np.isfinite(y) & np.all([np.isfinite(X[m]).sum(0) >= .9 * X[m].shape[0] for m in MODS], 0)
            if not ok.any(): continue
            j = (d0.date() - run.date()).days   # jour UTC J+j après la date du run
            for c, ms in COMB.items():
                Z = np.concatenate([X[m][:, ok] for m in ms]); Z = np.where(np.isfinite(Z), Z, np.nanmean(Z, 0)); e = Z.mean(0) - y[ok]
                pr = (Z >= 1).mean(0); o = (y[ok] >= 1).astype(float)
                C[('pluie', j)][c] += [(crps, abs(ee), ee, sd, (p - oo) ** 2, p, oo) for crps, ee, sd, p, oo in zip(crps_fair(Z, y[ok]), e, Z.std(0, ddof=1), pr, o)]
    S = {}
    for (g, j), dd in sorted(C.items()):
        if g == 'pluie': continue
        for c, L in dd.items():
            A = np.array(L); C[(g + '_sans_biais', j)][c] = [(abs(e - A[:, 2].mean()) * 0 + x, ) for x, e in zip(A[:, 0], A[:, 2])]
    for (g, j), dd in sorted(C.items()):
        for c, L in dd.items():
            A = np.array(L); n = len(A)
            if not n: continue
            s = dict(n=n, crps=round(float(A[:, 0].mean()), 3), eam_moy=round(float(A[:, 1].mean()), 3), biais=round(float(A[:, 2].mean()), 3),
                     disp_sur_err=round(float(np.sqrt((A[:, 3] ** 2).mean()) / np.sqrt((A[:, 2] ** 2).mean())), 2))
            if g == 'pluie': s.update(brier1mm=round(float(A[:, 4].mean()), 4), freq_obs=round(float(A[:, 6].mean()), 3))
            if (g, j, c) in ZZ:   # biais moyen retiré (appris sur le même échantillon : indicatif, montre ce que donnerait une correction des biais)
                Z = np.concatenate([z for z, _ in ZZ[(g, j, c)]], 1); y = np.concatenate([y for _, y in ZZ[(g, j, c)]]); bb = float((Z.mean(0) - y).mean())
                s['crps_sans_biais'] = round(float(crps_fair(Z - bb, y).mean()), 3)
            S.setdefault(g, {}).setdefault(str(j), {})[c] = s
    json.dump(dict(runs=[f'{r:%Y-%m-%d %H}' for r in runs], stations=len(ids), scores=S), open(os.path.join(a.sortie, 'scores.json'), 'w'), ensure_ascii=False, indent=1)
    for g in S:
        log(f'\n=== {g} : CRPS (plus bas = mieux) ; entre parenthèses, écart en % par rapport à GEFS seul ; n = cas ; disp/err ; biais')
        for j in sorted(S[g], key=int):
            ref = S[g][j].get('gefs', {}).get('crps')
            ligne = ' | '.join(f"{c} {v['crps']:.3f} ({100 * (v['crps'] / ref - 1):+.0f} %) d/e {v['disp_sur_err']:.2f} b {v['biais']:+.2f}" + (f" Brier {v['brier1mm']:.3f}" if 'brier1mm' in v else '') for c, v in S[g][j].items() if ref)
            log(f'  J+{j} n={S[g][j]["gefs"]["n"]} : {ligne}')
        if any('crps_sans_biais' in v for j in S[g] for v in S[g][j].values()):
            log(f'--- {g} : CRPS après retrait du biais moyen (indicatif)')
            for j in sorted(S[g], key=int):
                ref = S[g][j]['gefs'].get('crps_sans_biais')
                log(f'  J+{j} : ' + ' | '.join(f"{c} {v['crps_sans_biais']:.3f} ({100 * (v['crps_sans_biais'] / ref - 1):+.0f} %)" for c, v in S[g][j].items() if ref and 'crps_sans_biais' in v))
        if g == 'pluie':
            log('--- pluie : score de Brier (> 1 mm) et gain par rapport à GEFS (BSS)')
            for j in sorted(S[g], key=int):
                ref = S[g][j]['gefs']['brier1mm']
                log(f'  J+{j} (fréquence mesurée {S[g][j]["gefs"]["freq_obs"]:.0%}) : ' + ' | '.join(f"{c} {v['brier1mm']:.3f} ({100 * (1 - v['brier1mm'] / ref):+.0f} %)" for c, v in S[g][j].items()))

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('mode', choices=('prev', 'rapport'))
    p.add_argument('--sortie', default='verif'); p.add_argument('--stations', default='obs/stations.csv'); p.add_argument('--debut', default='2026-11-20')
    p.add_argument('--fin', default='2026-12-14'); p.add_argument('--heure', type=int, default=12); p.add_argument('--tranche', default='0/1'); p.add_argument('--proc', type=int, default=3)
    a = p.parse_args()
    dict(prev=prev, rapport=rapport)[a.mode](a)
