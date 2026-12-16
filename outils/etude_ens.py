"""Étude : à partir de J+4 ou J+5, faut-il faire glisser notre prévision vers la moyenne ou la médiane des ensembles ?

Mesures : erreur absolue moyenne (EAM) du maxi et du mini du jour, pluie oui / non (seuil 1 mm, % de bonnes réponses), EAM du cumul,
par échéance, sur les MÊMES cas pour toutes les options (une option présente dans moins de la moitié des cas est mise à part).
Options : notre mélange, chaque modèle seul, moyenne / médiane des ensembles (GEFS, ENS, les deux réunis), mélanges progressifs
(100 % déterministes jusqu'à J+a, puis bascule linéaire vers l'ensemble jusqu'à J+b, poids final w), et le meilleur poids par échéance
(appris sur les autres jours : validation croisée, pour ne pas se flatter).

Trois modes :
  python outils/etude_ens.py archive --hist H --sortie S        d'après la branche historique extraite dans H (prev/*.npz, prev/gefs-*.npz
                                                               écrits par la collecte depuis l'ajout de l'archive GEFS, obs/*.json.gz)
  python outils/etude_ens.py retro --sortie S [--jours 35] [--tranche i/n] [--sans-ens]
                                                               rétroactif, sans attendre : prévisions passées téléchargées
                                                               - modèles déterministes : Open-Meteo « Single Runs » (un run précis, archivé
                                                                 depuis avril 2026), à défaut « Previous Runs » (décalage fixe de N jours) ;
                                                               - GEFS : 31 scénarios, archive NOAA sur AWS (noaa-gefs-pds, tous les runs) ;
                                                               - ENS : 51 scénarios, archive ECMWF open data sur AWS (ecmwf-forecasts).
                                                               Écrit S/prev-<tranche>.json (prévisions seules).
  python outils/etude_ens.py rapport --sortie S [--stations obs/stations.csv]
                                                               mesures Météo-France (data.gouv, horaires : T, RR1) pour les jours prévus,
                                                               puis S/resultats.md, S/erreurs.png, S/scores.json, S/lignes.json

Jours : jours UTC (0 h - 24 h) pour tout le monde (modèles, ensembles, mesures) : les pas de 6 h des ensembles tombent à 0, 6, 12, 18 h UTC.
Mélange « Embellie » du mode rétroactif : reconstitué comme modeles.py (jours) : température = moyenne pondérée IFS 0,30, ARPEGE 0,15
(jusqu'à 102 h), ICON-EU 0,40 (jusqu'à 120 h), GFS 0,15, poids renormalisés sur les modèles présents ; pluie = règle de la majorité
(médiane des modèles qui voient la pluie si plus de la moitié la voient). Pas d'AROME ni de correction des biais : J+1 et J+2 ne sont
donc pas exactement le site ; à partir de J+3 c'est la même recette.
"""
import argparse, collections, csv, datetime as dt, gzip, io, json, math, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np

UTC = dt.timezone.utc
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
log = lambda *a: print(*a, flush=True)
heure = lambda s: dt.datetime.fromisoformat(str(s).replace('Z', '+00:00').replace(' ', 'T'))
GR = .0065
KMAX = 9
POIDS_J = dict(ifs=.3, arp=.15, icon=.4, gfs=.15)          # modeles.POIDS_FIXES['j_t']
FIN = dict(ifs=360, arp=102, icon=120, gfs=384)            # échéance maximale (h) de chaque modèle dans le mélange des jours
MODELES = ('ifs', 'arp', 'icon', 'gfs')
NOMS = dict(mix='Notre mélange', ifs='IFS', arp='ARPEGE', icon='ICON-EU', gfs='GFS', aro='AROME',
            gefs_moy='GEFS moyenne', gefs_med='GEFS médiane', ens_moy='ENS moyenne', ens_med='ENS médiane',
            tous_moy='GEFS+ENS moyenne', tous_med='GEFS+ENS médiane')

def km(a, b, c, d): return math.hypot((a - c) * 111.2, (b - d) * 111.2 * math.cos(math.radians(a)))

# ============================================================== points : une station Météo-France par grande ville (≤ 10 km) + stations de la vérification
def points(stations_csv, n_max=80):
    ST = {}
    for r in csv.reader(open(stations_csv, encoding='latin-1'), delimiter=';'):
        try: ST[r[0]] = (float(r[3]), float(r[4]), float(r[5]), r[7] if len(r) > 7 else '')
        except (ValueError, IndexError): pass
    P = {}
    for s in json.load(open(os.path.join(ICI, 'verif_stations.json'), encoding='utf-8')):
        if s['id'] in ST: P[s['id']] = dict(id=s['id'], nom=s['nom'], la=ST[s['id']][0], lo=ST[s['id']][1], z=ST[s['id']][2])
    for v in json.load(open(os.path.join(RACINE, 'villes.json'), encoding='utf-8')):
        c = sorted((km(v['la'], v['lo'], a[0], a[1]) + (0 if a[3] == 'RADOME' else 2), k) for k, a in ST.items() if abs(a[0] - v['la']) < .2 and abs(a[1] - v['lo']) < .3)
        if c and c[0][0] <= 10 and c[0][1] not in P:
            k = c[0][1]; P[k] = dict(id=k, nom=v['id'], la=ST[k][0], lo=ST[k][1], z=ST[k][2])
    return list(P.values())[:n_max]

# ============================================================== valeurs journalières (jours UTC)
def jour_de_series(T0, h, t, p, d):
    """T0 : début de la série ; h : heures (depuis T0) des valeurs ; t : températures instantanées ; p : pluie de l'intervalle qui finit à h.
    Jour UTC d : maxi / mini des instants de [d 0 h, d+1 0 h[, pluie des intervalles finissant dans ]d 0 h, d+1 0 h]. None si incomplet."""
    a = dt.datetime(d.year, d.month, d.day, tzinfo=UTC); b = a + dt.timedelta(days=1)
    V = [(T0 + dt.timedelta(hours=int(x)), i) for i, x in enumerate(h)]
    it = [i for tt, i in V if a <= tt < b]; ip = [i for tt, i in V if a < tt <= b]
    if len(it) < 4 or not any(tt >= b for tt, _ in V): return None
    tt = np.array([t[i] for i in it], 'f8'); pp = np.array([p[i] for i in ip], 'f8') if p is not None else None
    if not np.isfinite(tt).all(): return None
    rr = float(np.clip(pp, 0, None).sum()) if pp is not None and len(pp) and np.isfinite(pp).all() else None
    return float(tt.max()), float(tt.min()), rr

def melange_pluie(X):
    """X : modèles x pas (pluie de chaque pas, NaN si absent) -> pluie du mélange par pas (modeles.py : règle de la majorité, fenêtre ±1 pas)."""
    dispo = ~np.isnan(X); Wf = np.stack([np.nansum(X[:, max(0, j - 1): j + 2], axis=1) for j in range(X.shape[1])], axis=1)
    vu = (Wf >= .3) & dispo; part = vu.sum(axis=0) / np.maximum(dispo.sum(axis=0), 1); Xv = np.where(vu, X, np.nan)
    with np.errstate(all='ignore'), __import__('warnings').catch_warnings():
        __import__('warnings').simplefilter('ignore'); med = np.nan_to_num(np.nanmedian(Xv, axis=0)); med_t = np.nan_to_num(np.nanmedian(X, axis=0))
    return np.where(part > .5, med, np.where(part == .5, med_t, 0))

# ============================================================== mode rétroactif : téléchargements
_S = None
def session():
    global _S
    if _S is None:
        import requests; _S = requests.Session(); _S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=48, pool_maxsize=48))
    return _S
def get(u, a=None, b=None, essais=5, **kw):
    h = {'Range': f'bytes={a}-{b}'} if a is not None else {}
    for e in range(essais):
        try:
            q = session().get(u, headers=h, timeout=90, **kw)
            if q.status_code in (200, 206): return q
            if q.status_code in (400, 403, 404): return q
            if q.status_code == 429: time.sleep(65); continue
        except Exception: pass
        time.sleep(2 * (e + 1))
    return None

def deterministes(run, P):
    """{modèle: {point: (heures depuis run, t, p)}} : Open-Meteo Single Runs (run précis), à défaut None."""
    M = dict(ifs='ecmwf_ifs025', arp='meteofrance_arpege_europe', icon='icon_eu', gfs='gfs_global')
    out = {m: {} for m in M}
    for i in range(0, len(P), 25):
        lot = P[i:i + 25]
        q = dict(latitude=','.join(f"{p['la']:.4f}" for p in lot), longitude=','.join(f"{p['lo']:.4f}" for p in lot),
                 elevation=','.join(f"{p['z']:.0f}" for p in lot), hourly='temperature_2m,precipitation', models=','.join(M.values()),
                 run=f'{run:%Y-%m-%dT%H:%M}', forecast_days=11, timezone='GMT')
        r = get('https://single-runs-api.open-meteo.com/v1/forecast', params=q)
        if r is not None and r.status_code == 400 and 'forecast_days' in r.text: q.pop('forecast_days'); r = get('https://single-runs-api.open-meteo.com/v1/forecast', params=q)
        if r is None or r.status_code != 200: log('  Single Runs indisponible :', None if r is None else r.status_code, '' if r is None else r.text[:200]); return None
        J = r.json(); J = J if isinstance(J, list) else [J]
        for p, j in zip(lot, J):
            H = j['hourly']; tps = [heure(x + ':00+00:00') for x in H['time']]; hh = [(x - run).total_seconds() / 3600 for x in tps]
            for m, om in M.items():
                t = H.get(f'temperature_2m_{om}'); pr = H.get(f'precipitation_{om}')
                if t is None: continue
                k = [n for n, x in enumerate(hh) if x > 0 and x <= FIN[m] and t[n] is not None]
                if k: out[m][p['id']] = ([hh[n] for n in k], [t[n] for n in k], [pr[n] if pr and pr[n] is not None else np.nan for n in k])
        time.sleep(1)
    return out

def precedents(jours_cibles, P):
    """Repli : Open-Meteo Previous Runs (valeur prévue N x 24 h avant l'heure visée, N = 1..7) -> {N: {modèle: {point: {jour: (tx, tn, rr)}}}}."""
    M = dict(ifs='ecmwf_ifs025', arp='meteofrance_arpege_europe', icon='icon_eu', gfs='gfs_global'); R = {}
    d0, d1 = min(jours_cibles), max(jours_cibles) + dt.timedelta(days=1)
    for i in range(0, len(P), 10):
        lot = P[i:i + 10]
        q = dict(latitude=','.join(f"{p['la']:.4f}" for p in lot), longitude=','.join(f"{p['lo']:.4f}" for p in lot), elevation=','.join(f"{p['z']:.0f}" for p in lot),
                 hourly=','.join(f'{v}_previous_day{n}' for v in ('temperature_2m', 'precipitation') for n in range(1, 8)), models=','.join(M.values()),
                 start_date=f'{d0}', end_date=f'{d1}', timezone='GMT')
        r = get('https://previous-runs-api.open-meteo.com/v1/forecast', params=q)
        if r is None or r.status_code != 200: log('  Previous Runs indisponible :', None if r is None else r.text[:200]); continue
        J = r.json(); J = J if isinstance(J, list) else [J]
        for p, j in zip(lot, J):
            H = j['hourly']; T0 = heure(H['time'][0] + ':00+00:00'); hh = list(range(len(H['time'])))
            for n in range(1, 8):
                for m, om in M.items():
                    t = H.get(f'temperature_2m_previous_day{n}_{om}'); pr = H.get(f'precipitation_previous_day{n}_{om}')
                    if not t: continue
                    t = [np.nan if x is None else x for x in t]; pr = [np.nan if x is None else x for x in (pr or [None] * len(t))]
                    for d in jours_cibles:
                        v = jour_de_series(T0, hh, t, pr, d)
                        if v: R.setdefault(n, {}).setdefault(m, {}).setdefault(p['id'], {})[d] = v
        time.sleep(1)
    return R

def champ(b, la, lo):
    import eccodes as ec
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); a0, o0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        di, dj = ec.codes_get(g, 'iDirectionIncrementInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'); v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    j = np.clip(np.round((a0 - la) / dj).astype(int), 0, nj - 1); i = np.round(((lo - o0) % 360) / di).astype(int) % ni
    return v[j, i].astype('f8')

GEFS = 'https://noaa-gefs-pds.s3.amazonaws.com'
def gefs(run, P, pas=range(6, 24 * KMAX + 18, 6)):
    """31 scénarios GEFS : {'h': pas, 't','x','n','p': membres x pas x points, 'z': relief}. TMAX / TMIN sur 6 h si présents."""
    la = np.array([p['la'] for p in P]); lo = np.array([p['lo'] for p in P]); M = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
    u = lambda k, s, b='a': f'{GEFS}/gefs.{run:%Y%m%d}/{run:%H}/atmos/pgrb2{b}p5/{k}.t{run:%H}z.pgrb2{b}.0p50.f{s:03d}'
    def un(a):
        k, s = a; r = get(u(k, s) + '.idx')
        if r is None or r.status_code != 200: return a, {}
        L = r.text.splitlines(); off = [int(l.split(':')[1]) for l in L]; o = {}
        for c, mo in (('p', ':APCP:surface:'), ('t', ':TMP:2 m above ground:'), ('x', ':TMAX:2 m above ground:'), ('n', ':TMIN:2 m above ground:')):
            i = next((i for i, l in enumerate(L) if mo in l), None)
            if i is not None:
                q = get(u(k, s), off[i], off[i + 1] - 1 if i + 1 < len(off) else '')
                if q is not None and q.status_code in (200, 206): o[c] = champ(q.content, la, lo)
        return a, o
    pas = list(pas)
    with ThreadPoolExecutor(32) as ex: R = dict(ex.map(un, [(k, s) for k in M for s in pas]))
    A = {c: np.array([[R[(k, s)].get(c, np.full(len(P), np.nan)) for s in pas] for k in M]) for c in 'ptxn'}
    for c in 'txn': A[c] = A[c] - 273.15
    z = None
    try:
        r = get(u('gep01', 6, 'b') + '.idx'); L = r.text.splitlines(); off = [int(l.split(':')[1]) for l in L]
        i = next(i for i, l in enumerate(L) if ':HGT:surface:' in l); z = champ(get(u('gep01', 6, 'b'), off[i], off[i + 1] - 1 if i + 1 < len(off) else '').content, la, lo)
    except Exception as e: log('  GEFS : relief indisponible', repr(e)[:100])
    ok = np.isfinite(A['t']).mean(); log(f'  GEFS {run:%Y-%m-%d %H} UTC : {ok:.0%} des valeurs ; TMAX/TMIN {"oui" if np.isfinite(A["x"]).any() else "non"} ; relief {"oui" if z is not None else "non"}')
    return dict(h=pas, z=z, **A) if ok > .5 else None

ENSB = ('https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com', 'https://storage.googleapis.com/ecmwf-open-data', 'https://data.ecmwf.int/forecasts')   # miroirs d'ecmwf-opendata (urls.py)
def ens(run, P):
    """51 scénarios ENS (archive ECMWF open data sur AWS ; data.ecmwf.int pour les derniers jours) : 2t (ou mx2t / mn2t si publiés) et tp."""
    la = np.array([p['la'] for p in P]); lo = np.array([p['lo'] for p in P])
    def url(B, s, typ='enfo', suf='ef'): return f'{B}/{run:%Y%m%d}/{run:%H}z/ifs/0p25/{typ}/{run:%Y%m%d%H}0000-{s}h-{typ}-{suf}'
    B = next((B for B in ENSB if (r := get(url(B, 24) + '.index', essais=2)) is not None and r.status_code == 200), None)
    if B is None: log(f'  ENS {run:%Y-%m-%d %H} : introuvable'); return None
    L0 = [json.loads(l) for l in get(url(B, 24) + '.index').text.splitlines()]; params = {x.get('param') for x in L0}
    paire = next((p for p in (('mx2t6', 'mn2t6'), ('mx2t3', 'mn2t3')) if set(p) <= params), None)
    fin = 24 * KMAX + 12
    pe = 3 if paire and paire[0].endswith('3') else 6   # durée (h) des extrêmes publiés
    pas_t = list(range(pe, fin + 1, pe)) if paire else [s for s in range(3, fin + 1, 3) if s <= 144 or s % 6 == 0]
    pas_p = sorted({s for s in range(0, fin + 1, 6) if (run + dt.timedelta(hours=s)).hour == 0} | ({0} if run.hour == 0 else set()))
    memb = lambda x: 0 if x.get('type') == 'cf' else int(x.get('number', -1))
    def un(s):
        r = get(url(B, s) + '.index')
        if r is None or r.status_code != 200: return s, {}
        L = [json.loads(l) for l in r.text.splitlines()]; o = {}
        voulus = (list(paire) if paire and s in pas_t else ['2t'] if s in pas_t else []) + (['tp'] if s in pas_p else [])
        for x in L:
            if x.get('param') in voulus and x.get('type') in ('cf', 'pf'):
                q = get(url(B, s) + '.grib2', x['_offset'], x['_offset'] + x['_length'] - 1)
                if q is not None and q.status_code in (200, 206): o[(x['param'], memb(x))] = champ(q.content, la, lo)
        return s, o
    with ThreadPoolExecutor(12) as ex: R = dict(ex.map(un, sorted(set(pas_t) | set(pas_p) - {0})))
    if 0 in pas_p: R[0] = {('tp', m): np.zeros(len(P)) for m in range(51)}
    N = 51; nan = np.full(len(P), np.nan)
    o = dict(paire=paire, pe=pe, ht=pas_t, hp=pas_p)
    if paire:
        o['x'] = np.array([[R.get(s, {}).get((paire[0], m), nan) for s in pas_t] for m in range(N)]) - 273.15
        o['n'] = np.array([[R.get(s, {}).get((paire[1], m), nan) for s in pas_t] for m in range(N)]) - 273.15
    else: o['t'] = np.array([[R.get(s, {}).get(('2t', m), nan) for s in pas_t] for m in range(N)]) - 273.15
    o['tp'] = np.array([[R.get(s, {}).get(('tp', m), nan) for s in pas_p] for m in range(N)]) * 1000   # m -> mm, cumul depuis le départ
    z = None
    try:   # relief : celui de l'ensemble s'il est publié (z au sol, échéance 0), sinon celui d'IFS (même grille 0,25°)
        for typ, suf in (('enfo', 'ef'), ('oper', 'fc')):
            r = get(url(B, 0, typ, suf) + '.index')
            if r is None or r.status_code != 200: continue
            x = next((json.loads(l) for l in r.text.splitlines() if json.loads(l).get('param') == 'z' and json.loads(l).get('levtype') == 'sfc'), None)
            if x: z = champ(get(url(B, 0, typ, suf) + '.grib2', x['_offset'], x['_offset'] + x['_length'] - 1).content, la, lo) / 9.80665; break
    except Exception as e: log('  ENS : relief indisponible', repr(e)[:100])
    ok = np.isfinite(o.get('x', o.get('t'))).mean()
    log(f'  ENS {run:%Y-%m-%d %H} UTC ({B.split("/")[2]}) : {ok:.0%} des valeurs ; extrêmes {"/".join(paire) if paire else "instants 2t"} ; relief {"oui" if z is not None else "non"}')
    o['z'] = z
    return o if ok > .5 else None

def stats_membres(X):
    """X : membres x points -> (moyenne, médiane)"""
    with np.errstate(all='ignore'), __import__('warnings').catch_warnings():
        __import__('warnings').simplefilter('ignore'); return np.nanmean(X, axis=0), np.nanmedian(X, axis=0)

def retro(a):
    P = points(a.stations); log('points :', len(P))
    auj = dt.datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    runs = [auj - dt.timedelta(days=n) + dt.timedelta(hours=a.heure) for n in range(3, 3 + a.jours)]
    i, n = (int(x) for x in a.tranche.split('/')); runs = runs[i::n]
    out = []; f = os.path.join(a.sortie, f'prev-{i}.json'); os.makedirs(a.sortie, exist_ok=True)
    zP = np.array([p['z'] for p in P])
    for run in runs:
        t0 = time.time(); log(f'run {run:%Y-%m-%d %H} UTC')
        jours = [(run + dt.timedelta(days=k)).date() for k in range(1, KMAX + 1)]
        L = {}   # (point, k) -> {src: (tx, tn, rr)}
        D = deterministes(run, P)
        if D:
            for p in P:
                S = {m: D[m].get(p['id']) for m in MODELES}
                # chaque modèle et le mélange : mêmes pas de 3 h (comme le site), pour que les maxi / mini soient pris de la même façon : pas de 3 h (comme le site jusqu'à 144 h, densifié en 3 h au-delà), poids renormalisés sur les modèles présents
                hh = list(range(3, 24 * KMAX + 24, 3)); T = {}; PR = {}
                for m, s in S.items():
                    if not s: continue
                    ix = {int(round(x)): j for j, x in enumerate(s[0])}
                    T[m] = np.array([s[1][ix[h]] if h in ix and h <= FIN[m] else np.nan for h in hh], 'f8')
                    PR[m] = np.array([np.nansum([s[2][ix[x]] for x in range(h - 2, h + 1) if x in ix]) if h in ix and h <= FIN[m] else np.nan for h in hh], 'f8')
                for k, d in enumerate(jours, 1):
                    for m in T:
                        v = jour_de_series(run, hh, T[m], PR[m], d)
                        if v: L.setdefault((p['id'], k), {})[m] = v
                if 'ifs' in T:
                    w = np.array([[POIDS_J[m] * np.isfinite(T[m][j]) if m in T else 0 for j in range(len(hh))] for m in MODELES])
                    v = np.array([np.nan_to_num(T[m]) if m in T else np.zeros(len(hh)) for m in MODELES])
                    tm = np.where(w.sum(0) > 0, (w * v).sum(0) / np.maximum(w.sum(0), 1e-9), np.nan); tm[~np.isfinite(T['ifs'])] = np.nan
                    pm = melange_pluie(np.array([PR.get(m, np.full(len(hh), np.nan)) for m in MODELES]))
                    for k, d in enumerate(jours, 1):
                        v = jour_de_series(run, hh, tm, pm, d)
                        if v: L.setdefault((p['id'], k), {})['mix'] = v
        else:
            log('  modèles déterministes : repli sur Previous Runs (décalage fixe, pas exactement ce run)')
            R = precedents(jours, P)
            for k, d in enumerate(jours, 1):
                for m in MODELES:
                    for pid, J in R.get(min(k, 7), {}).get(m, {}).items():
                        if d in J and k <= 7: L.setdefault((pid, k), {})[m] = J[d]
        ens_src = {}
        try: G = gefs(run, P)
        except Exception as e: log('  GEFS en échec', repr(e)[:150]); G = None
        try: E = None if a.sans_ens else ens(run, P)
        except Exception as e: log('  ENS en échec', repr(e)[:150]); E = None
        for k, d in enumerate(jours, 1):
            a0 = dt.datetime(d.year, d.month, d.day, tzinfo=UTC); b0 = a0 + dt.timedelta(days=1); M_ = {}
            if G is not None:
                h = [run + dt.timedelta(hours=s) for s in G['h']]
                ip = [j for j, x in enumerate(h) if a0 < x <= b0]; it = [j for j, x in enumerate(h) if a0 <= x < b0]
                if len(ip) == 4:
                    dz = GR * (G['z'] - zP) if G['z'] is not None else 0
                    if np.isfinite(G['x'][:, ip]).all() and np.isfinite(G['n'][:, ip]).all(): tx, tn = G['x'][:, ip].max(1), G['n'][:, ip].min(1)
                    else: tx, tn = G['t'][:, it].max(1), G['t'][:, it].min(1)
                    M_['gefs'] = (tx + dz, tn + dz, G['p'][:, ip].sum(1))
            if E is not None:
                dz = GR * (E['z'] - zP) if E['z'] is not None else 0
                if E['paire']:
                    ip = [j for j, s in enumerate(E['ht']) if a0 < run + dt.timedelta(hours=s) <= b0]
                    tx, tn = (E['x'][:, ip].max(1), E['n'][:, ip].min(1)) if len(ip) * E['pe'] == 24 else (None, None)
                else:
                    it = [j for j, s in enumerate(E['ht']) if a0 <= run + dt.timedelta(hours=s) < b0]
                    tx, tn = (E['t'][:, it].max(1), E['t'][:, it].min(1)) if len(it) >= 4 else (None, None)
                jp = [E['hp'].index(s) for s in E['hp'] if run + dt.timedelta(hours=s) in (a0, b0)]
                if tx is not None and len(jp) == 2: M_['ens'] = (tx + dz, tn + dz, np.clip(E['tp'][:, jp[1]] - E['tp'][:, jp[0]], 0, None))
            if 'gefs' in M_ and 'ens' in M_: M_['tous'] = tuple(np.concatenate([M_['gefs'][g], M_['ens'][g]]) for g in range(3))
            for nom, X in M_.items():
                st = [stats_membres(x) for x in X]
                for j, p in enumerate(P):
                    for q, suf in ((0, 'moy'), (1, 'med')):
                        v = tuple(float(st[g][q][j]) for g in range(3))
                        if all(np.isfinite(v)): L.setdefault((p['id'], k), {})[f'{nom}_{suf}'] = v
        for (pid, k), S in L.items():
            d = (run + dt.timedelta(days=k)).date().isoformat()
            for src, v in S.items(): out.append(dict(run=f'{run:%Y-%m-%dT%H}', k=k, v=pid, d=d, src=src, tx=round(v[0], 2), tn=round(v[1], 2), rr=None if v[2] is None else round(v[2], 2)))
        json.dump(out, open(f, 'w'), separators=(',', ':')); log(f'  {len(L)} cas point x échéance, {round(time.time() - t0)} s')

# ============================================================== mode archive (collecte : prev/*.npz + prev/gefs-*.npz)
def archive(a):
    H = a.hist; import glob
    F = {}
    for f in sorted(glob.glob(f'{H}/prev/20*.npz')):
        A = np.load(f)
        if 'j_run' in A.files and 'st_id' in A.files and 'j_st_mix_t' in A.files: F[str(A['j_run'])] = f   # la dernière collecte de chaque run IFS
    G = {os.path.basename(f)[5:15]: f for f in glob.glob(f'{H}/prev/gefs-*.npz')}
    ST = {}
    for r in csv.reader(open(f'{H}/obs/stations.csv', encoding='latin-1'), delimiter=';'):
        try: ST[r[0]] = (float(r[3]), float(r[4]), float(r[5]))
        except (ValueError, IndexError): pass
    villes = json.load(open(os.path.join(RACINE, 'villes.json'), encoding='utf-8')); out = []
    def ville(sid):
        if sid not in ST: return None
        c = min((km(ST[sid][0], ST[sid][1], v['la'], v['lo']), i) for i, v in enumerate(villes)); return c[1] if c[0] <= 10 else None
    for jr, f in sorted(F.items()):
        A = np.load(f); R0 = heure(jr); pas = [int(x) for x in A['j_pas']]; ids = [str(x) for x in A['st_id']]
        dz = (np.asarray(A['st_za'], 'f8') - np.asarray(A['st_z'], 'f8')) * GR
        g = G.get(f'{R0:%Y%m%d%H}'); g = np.load(g) if g else None
        gi = {str(x): n for n, x in enumerate(g['ids'])} if g is not None else {}; gd = [str(x) for x in g['dates']] if g is not None else []
        for k in range(1, KMAX + 1):
            d = (R0 + dt.timedelta(days=k)).date()
            for j, sid in enumerate(ids):
                S = {}
                iv = ville(sid)   # pluie des jours : seulement aux grandes villes (la ville à moins de 10 km, s'il y en a une)
                for m in ('mix',) + MODELES:
                    t = np.asarray(A[f'j_st_{m}_t'], 'f8')[:, j] + dz[j]
                    pp = np.asarray(A[f'j_{m}_p'], 'f8')[:, iv] if iv is not None and f'j_{m}_p' in A.files else None
                    v = jour_de_series(R0, pas, t, pp, d)
                    if v: S[m] = v
                if g is not None and sid in gi and d.isoformat() in gd:
                    n, di = gi[sid], gd.index(d.isoformat()); V = g['v'][di, :, :, n].astype('f8'); V[V == -32768] = np.nan; V /= 10
                    z = float(g['zg'][n]) if len(g['zg']) else np.nan; c = GR * (z - ST[sid][2]) if sid in ST and np.isfinite(z) and z > -9000 else 0
                    S['gefs_moy'] = (V[0, 0] + c, V[1, 0] + c, V[2, 0]); S['gefs_med'] = (V[0, 3] + c, V[1, 3] + c, V[2, 3])
                for src, v in S.items():
                    out.append(dict(run=f'{R0:%Y-%m-%dT%H}', k=k, v=sid, d=d.isoformat(), src=src, tx=round(v[0], 2), tn=round(v[1], 2), rr=None if v[2] is None or not np.isfinite(v[2]) else round(float(v[2]), 2)))
    os.makedirs(a.sortie, exist_ok=True); json.dump(out, open(os.path.join(a.sortie, 'prev-archive.json'), 'w'), separators=(',', ':'))
    log('archive :', len(F), 'runs IFS avec stations,', len(G), 'fichiers GEFS,', len(out), 'lignes')
    M = mesures_archive(H, {x['v'] for x in out}); rapport_commun(a, out, M)

def mesures_archive(H, ids):
    import glob; M = collections.defaultdict(dict)
    for f in sorted(glob.glob(f'{H}/obs/*.json.gz')):
        for r in json.load(gzip.open(f)):
            s, vt = r.get('geo_id_insee'), r.get('validity_time')
            if s in ids and vt:
                o = M[s].get(vt[:13], [None, None]); t, rr = r.get('t'), r.get('rr1')
                M[s][vt[:13]] = [t - 273.15 if t is not None else o[0], rr if rr is not None else o[1]]
    return M

# ============================================================== mesures data.gouv (mode rétroactif)
def mesures_datagouv(ids, d0, d1):
    """{station: {AAAA-MM-JJTHH (UTC): [t, rr1]}} d'après les fichiers horaires de Météo-France sur data.gouv (comme outils/apprendre.py)."""
    q = get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/')
    R = q.json()['resources']; M = collections.defaultdict(dict); deps = sorted({i[:2] for i in ids})
    for dep in deps:
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])
        if not rs: continue
        an = int(re.search(r'periode_(\d{4})', rs[-1]['title']).group(1)) if re.search(r'periode_(\d{4})', rs[-1]['title']) else 0
        for x in [rs[-1]] + ([rs[-2]] if len(rs) > 1 and d0.year < an else []):
            r = get(x['url'])
            if r is None or r.status_code != 200: log('  mesures', dep, 'indisponibles'); continue
            b = r.content; f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
            rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T'); iR = h.index('RR1') if 'RR1' in h else None
            a_, b_ = f'{d0:%Y%m%d}', f'{d1 + dt.timedelta(days=1):%Y%m%d}'
            for row in rd:
                if row[iN] in ids and a_ <= row[iD][:8] <= b_:
                    k = f'{row[iD][:4]}-{row[iD][4:6]}-{row[iD][6:8]}T{row[iD][8:10]}'
                    try: t = float(row[iT].replace(',', '.')) if row[iT] else None
                    except ValueError: t = None
                    try: rr = float(row[iR].replace(',', '.')) if iR is not None and row[iR] else None
                    except ValueError: rr = None
                    M[row[iN]][k] = [t, rr]
        log(f'  mesures {dep} : {sum(len(M[i]) for i in ids if i[:2] == dep)} heures')
    return M

def mesure_jour(M, s, d):
    """Jour UTC : mini / maxi des 24 heures (au moins 20), pluie des heures 1 h .. 24 h (au moins 22)."""
    X = M.get(s, {}); a = dt.datetime(d.year, d.month, d.day, tzinfo=UTC)
    v = lambda k: X.get((a + dt.timedelta(hours=k)).strftime('%Y-%m-%dT%H'))
    T = [v(k)[0] for k in range(24) if v(k) and v(k)[0] is not None]; R = [v(k)[1] for k in range(1, 25) if v(k) and v(k)[1] is not None]
    return (max(T) if len(T) >= 20 else None, min(T) if len(T) >= 20 else None, round(sum(R), 1) if len(R) >= 22 else None)

# ============================================================== scores et rapport
ENS_SRC = ('tous_med', 'tous_moy', 'ens_med', 'ens_moy', 'gefs_med', 'gefs_moy')
BASCULES = ((3, 6, 1.), (3, 6, .5), (4, 6, 1.), (4, 7, .5), (2, 5, 1.), (5, 7, 1.))
def w_bascule(k, a, b, w): return 0. if k <= a else w * min(1., (k - a) / (b - a))

def derive(L):
    G = collections.defaultdict(dict)
    for x in L: G[(x['run'], x['k'], x['v'])][x['src']] = x
    out = list(L)
    ref = next((s for s in ENS_SRC if any(s in S for S in G.values())), None)
    for (run, k, v), S in G.items():
        if 'mix' not in S: continue
        m = S['mix']
        M4 = [S[s] for s in MODELES if s in S]
        if len(M4) >= 2:
            for nom, f in (('modeles_moy', np.mean), ('modeles_med', np.median)):
                rr = [x['rr'] for x in M4 if x['rr'] is not None]
                out.append(dict(m, src=nom, tx=float(f([x['tx'] for x in M4])), tn=float(f([x['tn'] for x in M4])), rr=float(f(rr)) if len(rr) >= 2 else None))
        if ref and ref in S:
            e = S[ref]
            for a, b, w in BASCULES:
                c = w_bascule(k, a, b, w); bl = lambda x, y: None if x is None or y is None else (1 - c) * x + c * y
                out.append(dict(m, src=f'bascule_{a}_{b}_{int(w * 100)}', tx=bl(m['tx'], e['tx']), tn=bl(m['tn'], e['tn']), rr=bl(m['rr'], e['rr'])))
    return out, ref

def scores(L, sources, K):
    G = collections.defaultdict(dict)
    for x in L:
        if x.get('otx') is not None or x.get('orr') is not None: G[(x['k'], x['run'], x['v'])][x['src']] = x
    R = {}
    for k in K:
        cas = [S for (kk, *_), S in G.items() if kk == k]
        if not cas: continue
        R[k] = {}
        for g, og in (('tx', 'otx'), ('tn', 'otn'), ('rr', 'orr')):
            ok = lambda S, s: s in S and S[s][g] is not None and S[s][og] is not None
            nb = {s: sum(ok(S, s) for S in cas) for s in sources}; tot = max(nb.values(), default=0)
            Ls = [s for s in sources if nb[s] and nb[s] * 2 >= tot]
            com = [S for S in cas if all(ok(S, s) for s in Ls)]
            for s in sources:
                o = R[k].setdefault(s, {}); C = com if s in Ls else [S for S in cas if ok(S, s)]
                o[f'n_{g}'] = len(C); o[f'commun_{g}'] = s in Ls
                if not C: continue
                e = np.array([S[s][g] - S[s][og] for S in C])
                o[f'eam_{g}'] = round(float(np.abs(e).mean()), 3); o[f'biais_{g}'] = round(float(e.mean()), 3)
                o[f'jours_{g}'] = len({S[s]['d'] for S in C}); o[f'runs_{g}'] = len({S[s]['run'] for S in C})
                if g == 'rr':
                    o['pluie_ok'] = round(100 * float(np.mean([(S[s]['rr'] >= 1) == (S[s]['orr'] >= 1) for S in C])), 1)
                    o['n_pluie_mesuree'] = int(sum(S[s]['orr'] >= 1 for S in C))
    return R

def poids_optimal(L, ref, K):
    """Meilleur poids de l'ensemble (0 à 1 par 0,1) par échéance, sur maxi + mini ; validation croisée : poids appris sans le jour visé."""
    G = collections.defaultdict(dict)
    for x in L:
        if x['src'] in ('mix', ref) and x.get('otx') is not None: G[(x['k'], x['run'], x['v'])][x['src']] = x
    W = np.round(np.arange(0, 1.01, .1), 1); R = {}
    for k in K:
        C = [S for (kk, *_), S in G.items() if kk == k and 'mix' in S and ref in S and S['mix']['tx'] is not None and S[ref]['tx'] is not None]
        if len(C) < 30: continue
        jours = np.array([S['mix']['d'] for S in C])
        e = lambda w, S: abs((1 - w) * S['mix']['tx'] + w * S[ref]['tx'] - S['mix']['otx']) + abs((1 - w) * S['mix']['tn'] + w * S[ref]['tn'] - S['mix']['otn'])
        E = np.array([[e(w, S) / 2 for w in W] for S in C])
        w_tout = float(W[E.mean(0).argmin()])
        cv = []
        for d in sorted(set(jours)):
            t = jours == d
            if (~t).sum() < 20: continue
            w = E[~t].mean(0).argmin(); cv.append((E[t, w].sum(), E[t, 0].sum(), t.sum()))
        R[k] = dict(n=len(C), jours=len(set(jours)), w=w_tout, gain_dans_echantillon=round(float(E[:, 0].mean() - E.mean(0).min()), 3),
                    gain_valide=round(float(sum(c[1] for c in cv) - sum(c[0] for c in cv)) / max(1, sum(c[2] for c in cv)), 3) if cv else None)
    return R

def rapport_commun(a, Lp, M):
    for x in Lp:
        o = mesure_jour(M, x['v'], dt.date.fromisoformat(x['d'])); x['otx'], x['otn'], x['orr'] = o
    L, ref = derive(Lp)   # les lignes dérivées héritent des mesures de la ligne « mix »
    K = list(range(1, KMAX + 1))
    srcs = [s for s in ('mix',) + MODELES + ENS_SRC + ('modeles_moy', 'modeles_med') if any(x['src'] == s for x in L)]
    srcs += sorted({x['src'] for x in L if x['src'].startswith('bascule_')})
    R = scores(L, srcs, K); W = poids_optimal(L, ref, K) if ref else {}
    os.makedirs(a.sortie, exist_ok=True)
    json.dump(dict(scores={str(k): v for k, v in R.items()}, poids=W, reference=ref), open(os.path.join(a.sortie, 'scores.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(Lp, open(os.path.join(a.sortie, 'lignes.json'), 'w'), separators=(',', ':'))   # prévisions + mesures (sans les options dérivées, recalculables)
    ecrit_md(os.path.join(a.sortie, 'resultats.md'), R, W, ref, srcs)
    try: graphique(os.path.join(a.sortie, 'erreurs.png'), R, srcs)
    except Exception as e: log('graphique impossible :', repr(e)[:150])

def nom(s):
    if s.startswith('bascule_'):
        _, a_, b_, w = s.split('_'); return f'Bascule J+{a_}→J+{b_} ({w} %)'
    return NOMS.get(s, s.replace('modeles_moy', 'Moyenne des 4 modèles').replace('modeles_med', 'Médiane des 4 modèles'))

def ecrit_md(f, R, W, ref, srcs):
    fr = lambda x, d=2: '–' if x is None else f'{x:.{d}f}'.replace('.', ',')
    T = ['# Étude : glisser vers les ensembles au-delà de J+4 ?', '', f'Référence d\'ensemble pour les bascules : **{nom(ref) if ref else "aucune"}**.', '']
    for k, o in R.items():
        T += [f'## J+{k}', '', '| Option | Maxi EAM (°C) | Mini EAM (°C) | Pluie oui/non (% juste) | Cumul EAM (mm) | Cas (maxi / pluie) | Jours |', '|---|---|---|---|---|---|---|']
        for s in srcs:
            x = o.get(s, {})
            if not x.get('n_tx') and not x.get('n_rr'): continue
            T.append(f"| {nom(s)}{'' if x.get('commun_tx', True) else ' *'} | {fr(x.get('eam_tx'))} | {fr(x.get('eam_tn'))} | {fr(x.get('pluie_ok'), 0)} | {fr(x.get('eam_rr'))} | {x.get('n_tx', 0)} / {x.get('n_rr', 0)} | {x.get('jours_tx', 0)} |")
        T.append('')
    if W:
        T += ['## Meilleur poids de l\'ensemble par échéance (maxi + mini)', '', '| Échéance | Poids | Gain dans l\'échantillon (°C) | Gain validé, jour par jour (°C) | Cas | Jours |', '|---|---|---|---|---|---|']
        for k, w in W.items(): T.append(f"| J+{k} | {fr(w['w'], 1)} | {fr(w['gain_dans_echantillon'], 3)} | {fr(w['gain_valide'], 3)} | {w['n']} | {w['jours']} |")
    T += ['', '\\* option absente de plus de la moitié des cas : comparée sur ses seuls cas, pas sur les cas communs.']
    open(f, 'w', encoding='utf-8').write('\n'.join(T) + '\n')

def graphique(f, R, srcs):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    show = [s for s in srcs if not s.startswith('bascule_') or s in ('bascule_3_6_100', 'bascule_4_6_100', 'bascule_3_6_50')]
    fig, ax = plt.subplots(1, 3, figsize=(15, 4.6))
    for i, (g, t) in enumerate((('eam_tx', 'Maxi : erreur absolue moyenne (°C)'), ('eam_tn', 'Mini : erreur absolue moyenne (°C)'), ('pluie_ok', 'Pluie oui/non (≥ 1 mm) : % juste'))):
        for s in show:
            K = [k for k in R if R[k].get(s, {}).get(g) is not None]
            if not K: continue
            st = dict(lw=2.6, color='#111') if s == 'mix' else dict(lw=1.8, ls='--') if s.startswith(('tous', 'ens', 'gefs')) else dict(lw=1.4, ls=':') if s.startswith('bascule') else dict(lw=1, alpha=.7)
            ax[i].plot([f'J+{k}' for k in K], [R[k][s][g] for k in K], marker='o', ms=3, label=nom(s), **st)
        ax[i].set_title(t, fontsize=10); ax[i].grid(alpha=.3)
    ax[2].legend(fontsize=7, loc='lower left'); fig.tight_layout(); fig.savefig(f, dpi=130)

def rapport(a):
    import glob
    Lp = []
    for f in sorted(glob.glob(os.path.join(a.sortie, 'prev-*.json'))):
        if not f.endswith('prev-archive.json'): Lp += json.load(open(f))
    if not Lp: log('aucune prévision dans', a.sortie); return
    ids = {x['v'] for x in Lp}; ds = [dt.date.fromisoformat(x['d']) for x in Lp]
    M = mesures_datagouv(ids, min(ds), max(ds)); rapport_commun(a, Lp, M)

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('mode', choices=('archive', 'retro', 'rapport'))
    p.add_argument('--sortie', default='etude-ens'); p.add_argument('--hist', default='historique'); p.add_argument('--stations', default='obs/stations.csv')
    p.add_argument('--jours', type=int, default=35); p.add_argument('--heure', type=int, default=12); p.add_argument('--tranche', default='0/1'); p.add_argument('--sans-ens', action='store_true')
    a = p.parse_args()
    dict(archive=archive, retro=retro, rapport=rapport)[a.mode](a)
