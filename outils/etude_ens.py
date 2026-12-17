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
  python outils/etude_ens.py retro ... --nouveau [--fin AAAA-MM-JJ]
                                                               en plus : « nouveau mélange » (réglages du 16/12 : médiane GEFS au-delà de J+4,
                                                               ICON-EU plus lourd l'après-midi), calculé sur les mêmes séries que « notre mélange »
                                                               avec les fonctions de modeles.py (recopiées ci-dessous), et ses variantes de réglage ;
                                                               --fin : dernier run étudié (mêmes jours que l'étude publiée : 2026-12-13)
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
NOMS = dict(mix='Notre mélange', nouveau='Nouveau mélange (16/12)', ifs='IFS', arp='ARPEGE', icon='ICON-EU', gfs='GFS', aro='AROME',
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

# ============================================================== réglages du 16/12 (copie EXACTE de modeles.py, branche melange-ens : à garder identiques)
GLISSE_ENS = dict(tx=((5., 6., 7., 9.), (0., .3, .3, .5)), tn=((4., 5.), (0., .2)), rr=((4., 5., 6., 7.), (0., .6, .6, .7)))   # poids par grandeur (étude --nouveau du 16/12, validés jour par jour) : maxi 30 % à J+6-J+7, 40 % à J+8, 50 % dès J+9 (baissé le 16/12 au soir : après correction des biais, 50 % dégradait un peu le maxi à J+6-J+7), mini 20 % dès J+5, pluie 60 % à J+5-J+6 puis 70 % dès J+7
ICON_MAXI = .6
def poids_ens(l, g=None):
    """Poids (0-1) de la médiane GEFS à l'échéance l (jours) pour la grandeur g ('tx' maxi, 'tn' mini, 'rr' pluie) ; sans g : le plus grand des trois."""
    if g is None: return max(poids_ens(l, k) for k in ('tx', 'tn', 'rr'))
    e, w = GLISSE_ENS[g]
    return 0. if l <= e[0] else float(np.interp(l, e, w))
def poids_ens3(l):
    """(maxi, mini, pluie) : poids de la médiane GEFS à l'échéance l (jours), pour glisse."""
    return tuple(poids_ens(l, g) for g in ('tx', 'tn', 'rr'))
def part_apres_midi(T):
    """0 la nuit, 1 de 12 à 15 h UTC (le maxi), entre deux de 9 à 12 h et de 15 à 18 h ; T : instant (datetime UTC)."""
    return float(np.interp(T.hour + T.minute / 60, (6., 9., 12., 15., 18., 21.), (0., .5, 1., 1., .5, 0.)))
def poids_maxi(P, a, x=None):
    """Poids {modèle: poids} de la température pour un pas : ceux de P, avec la part d'ICON-EU portée à x (ICON_MAXI) en proportion de a (part_apres_midi)."""
    x = ICON_MAXI if x is None else x
    if not a or 'icon' not in P: return dict(P)
    pi = np.asarray(P['icon'], 'f8'); xi = np.maximum(pi, x); f = (1 - xi) / np.maximum(1 - pi, 1e-9)
    return {m: (1 - a) * np.asarray(v, 'f8') + a * (xi if m == 'icon' else np.asarray(v, 'f8') * f) for m, v in P.items()}
def glisse(h, T, P, J, forme=None):
    """Glissement vers une cible journalière (voir modeles.glisse). Renvoie (T, P) nouveaux."""
    h = np.asarray(h, 'f8'); T = np.array(T, 'f8'); P = np.array(P, 'f8'); ns, n = T.shape; col = np.arange(n); S = np.full((ns, n), np.nan)
    du = np.diff(np.r_[0., h])
    for a, b, w, tx, tn, rr in J:
        wx, wn, wr = (w, w, w) if np.isscalar(w) else w; w = max(wx, wn, wr)   # poids par grandeur (maxi, mini, pluie)
        it = np.where((h >= a) & (h < b))[0]; ip = np.where((h > a) & (h <= b))[0]
        if len(it) >= 4:
            Tj = T[it]; ok = np.isfinite(Tj).all(0); Tz = np.where(ok, Tj, 0)
            kx, kn = it[Tz.argmax(0)], it[Tz.argmin(0)]; mx, mn = Tz.max(0), Tz.min(0)
            with np.errstate(invalid='ignore'):
                dx = np.zeros(n) if wx <= 0 else wx * (np.asarray(tx, 'f8') - mx); dn = np.zeros(n) if wn <= 0 else wn * (np.asarray(tn, 'f8') - mn)
            if wx <= 0 and wn <= 0: S[it] = np.where(ok, 0., np.nan)   # jour sans ensemble : décalage nul à tous ses pas (le glissement ne commence qu'après)
            else:
                for k, d in ((kn, dn), (kx, dx)):
                    m = ok & np.isfinite(d); S[k[m], col[m]] = d[m]
        if wr > 0 and len(ip):
            Pj = P[ip]; r = np.asarray(rr, 'f8'); m = np.isfinite(r) & np.isfinite(Pj).all(0)
            if m.any():
                Rm = Pj.sum(0); Rc = (1 - wr) * Rm + wr * np.clip(r, 0, None)
                Fo = np.clip(np.nan_to_num(np.asarray(forme, 'f8')[ip]), 0, None) if forme is not None else np.zeros_like(Pj)
                sf = Fo.sum(0); eg = du[ip][:, None] / du[ip].sum()
                rep = np.where(sf >= .01, Fo / np.maximum(sf, 1e-9), eg)   # où placer la pluie d'un jour sec dans le mélange
                nv = np.where(Rm >= .05, Pj * (Rc / np.maximum(Rm, 1e-9)), rep * Rc)
                P[ip] = np.where(m, nv, Pj)
    # décalage entre les pas posés : interpolation linéaire dans le temps ; avant le premier et après le dernier, la valeur la plus proche ; aucun : 0
    has = np.isfinite(S); ix = np.arange(ns)[:, None]
    av = np.maximum.accumulate(np.where(has, ix, -1), axis=0); ap = np.minimum.accumulate(np.where(has, ix, ns)[::-1], axis=0)[::-1]
    Sz = np.where(has, S, 0); va = np.take_along_axis(Sz, np.clip(av, 0, ns - 1), 0); vp = np.take_along_axis(Sz, np.clip(ap, 0, ns - 1), 0)
    ha, hp = h[np.clip(av, 0, ns - 1)], h[np.clip(ap, 0, ns - 1)]
    f = np.where(hp > ha, (h[:, None] - ha) / np.maximum(hp - ha, 1e-9), 0)
    D = np.where((av >= 0) & (ap < ns), va + f * (vp - va), np.where(av >= 0, va, np.where(ap < ns, vp, 0)))
    return T + D, P
ICON_GRILLE = (.5, .6, .7, .8, .9, 1.)                  # part d'ICON-EU l'après-midi essayée (0,4 = poids actuel = « notre mélange »)
GLISSE_GRILLE = (.1, .2, .3, .4, .5, .6, .7)            # poids de la médiane GEFS essayé, le même à toutes les échéances (pour choisir échéance par échéance)
def serie_mix(run, hh, T, x=None):
    """Température du mélange des jours au pas hh (comme modeles.py) : poids POIDS_J, ICON-EU à x l'après-midi (None : poids actuels), renormalisés
    sur les modèles présents ; NaN sans IFS."""
    out = np.full(len(hh), np.nan)
    for j, h in enumerate(hh):
        if 'ifs' not in T or not np.isfinite(T['ifs'][j]): continue
        P = POIDS_J if x is None or not ('icon' in T and np.isfinite(T['icon'][j])) else poids_maxi(POIDS_J, part_apres_midi(run + dt.timedelta(hours=h)), x)   # comme modeles.py : seulement là où ICON-EU est
        L = [(float(P[m]), T[m][j]) for m in MODELES if m in T and np.isfinite(T[m][j])]
        out[j] = sum(w * v for w, v in L) / sum(w for w, _ in L)
    return out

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
    if a.fin: auj = dt.datetime.fromisoformat(a.fin).replace(tzinfo=UTC) + dt.timedelta(days=3)   # mêmes runs qu'une étude passée (dernier run : --fin)
    runs = [auj - dt.timedelta(days=n) + dt.timedelta(hours=a.heure) for n in range(3, 3 + a.jours)]
    i, n = (int(x) for x in a.tranche.split('/')); runs = runs[i::n]
    out = []; f = os.path.join(a.sortie, f'prev-{i}.json'); os.makedirs(a.sortie, exist_ok=True)
    zP = np.array([p['z'] for p in P])
    for run in runs:
        t0 = time.time(); log(f'run {run:%Y-%m-%d %H} UTC')
        jours = [(run + dt.timedelta(days=k)).date() for k in range(1, KMAX + 1)]
        L = {}   # (point, k) -> {src: (tx, tn, rr)}
        SER = {}  # point -> (hh, T, PR, tm, pm) : séries du mélange, pour les variantes « nouveau » (--nouveau)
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
                    if a.nouveau: SER[p['id']] = (hh, T, PR, tm, pm)
        else:
            log('  modèles déterministes : repli sur Previous Runs (décalage fixe, pas exactement ce run)')
            R = precedents(jours, P)
            for k, d in enumerate(jours, 1):
                for m in MODELES:
                    for pid, J in R.get(min(k, 7), {}).get(m, {}).items():
                        if d in J and k <= 7: L.setdefault((pid, k), {})[m] = J[d]
        ens_src = {}; GM = {}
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
            if 'gefs' in M_: GM[k] = tuple(np.nanmedian(x, axis=0) for x in M_['gefs'])   # médiane du jour aux points (maxi, mini ramenés à l'altitude des stations, pluie)
            for nom, X in M_.items():
                st = [stats_membres(x) for x in X]
                for j, p in enumerate(P):
                    for q, suf in ((0, 'moy'), (1, 'med')):
                        v = tuple(float(st[g][q][j]) for g in range(3))
                        if all(np.isfinite(v)): L.setdefault((p['id'], k), {})[f'{nom}_{suf}'] = v
        if a.nouveau and SER: variantes(run, jours, P, SER, GM, L)
        for (pid, k), S in L.items():
            d = (run + dt.timedelta(days=k)).date().isoformat()
            for src, v in S.items(): out.append(dict(run=f'{run:%Y-%m-%dT%H}', k=k, v=pid, d=d, src=src, tx=round(v[0], 2), tn=round(v[1], 2), rr=None if v[2] is None else round(v[2], 2)))
        json.dump(out, open(f, 'w'), separators=(',', ':')); log(f'  {len(L)} cas point x échéance, {round(time.time() - t0)} s')

def variantes(run, jours, P, SER, GM, L):
    """« Nouveau mélange » et variantes de réglage, aux mêmes points et sur les mêmes séries que « notre mélange » (src 'mix') :
    mixi<x> : ICON-EU à x l'après-midi ; glis<w> : médiane GEFS à w à toutes les échéances ; glis_cal : médiane GEFS selon GLISSE_ENS seule ;
    nouveau : ICON-EU à ICON_MAXI + médiane selon GLISSE_ENS (la recette de modeles.py, branche melange-ens)."""
    ip = {p['id']: j for j, p in enumerate(P)}; t0 = time.time()
    for pid, (hh, T, PR, tm, pm) in SER.items():
        j = ip[pid]; hh_ = np.asarray(hh, 'f8')
        with np.errstate(all='ignore'), __import__('warnings').catch_warnings():
            __import__('warnings').simplefilter('ignore'); forme = np.nanmean(np.array([PR[m] for m in PR]), axis=0)[:, None] if PR else None
        def jl(w_de_k):   # jours (a, b, w, tx, tn, rr) : jour UTC J+k = [24 k - heure du run, + 24 h[ ; cible absente : NaN
            out = []
            for k, d in enumerate(jours, 1):
                a0 = (dt.datetime(d.year, d.month, d.day, tzinfo=UTC) - run).total_seconds() / 3600; g = GM.get(k)
                out.append((a0, a0 + 24, w_de_k(k), *(np.array([g[i][j]]) if g is not None else np.array([np.nan]) for i in range(3))))
            return out
        def ecrit(src, t, p, seulement=None):
            for k, d in enumerate(jours, 1):
                if seulement and not seulement(k): continue
                v = jour_de_series(run, hh, t, p, d)
                if v: L.setdefault((pid, k), {})[src] = v
        for x in ICON_GRILLE: ecrit(f'mixi{int(round(x * 100))}', serie_mix(run, hh, T, x), pm)
        for w in GLISSE_GRILLE:
            t2, p2 = glisse(hh_, tm[:, None], pm[:, None], jl(lambda k, w=w: w), forme); ecrit(f'glis{int(round(w * 100))}', t2[:, 0], p2[:, 0], lambda k: k in GM)
        t2, p2 = glisse(hh_, tm[:, None], pm[:, None], jl(poids_ens3), forme); ecrit('glis_cal', t2[:, 0], p2[:, 0], lambda k: poids_ens(k) <= 0 or k in GM)
        tn_ = serie_mix(run, hh, T, ICON_MAXI); t2, p2 = glisse(hh_, tn_[:, None], pm[:, None], jl(poids_ens3), forme)
        ecrit('nouveau', t2[:, 0], p2[:, 0], lambda k: poids_ens(k) <= 0 or k in GM)   # sans médiane GEFS ce jour-là, pas de « nouveau » (il ne serait pas la recette)
    log(f'  variantes « nouveau » : {len(SER)} points, médiane GEFS pour {len(GM)} échéances, {round(time.time() - t0)} s')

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
                    if np.nanmean(V[:2]) > 150: V[:2] -= 273.15   # archives écrites par la première version d'ens.py : maxi et mini en kelvins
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
        L = json.load(gzip.open(f))
        if not isinstance(L, list): continue   # relevés Météo-France seulement (listes) : pas les fichiers des stations des pays voisins (obs/voisins-*.json.gz)
        for r in L:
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

# ============================================================== nouveau mélange contre mélange actuel (--nouveau)
def cas_nouveau(L):
    """{k: [cas]} ; cas = {src: (tx, tn, rr), 'o': (otx, otn, orr), 'd': jour, 'v': station, 'run': run}, pour les cas qui ont 'mix' et 'nouveau'."""
    G = collections.defaultdict(dict)
    for x in L: G[(x['k'], x['run'], x['v'])][x['src']] = x
    K = collections.defaultdict(list)
    for (k, run, v), S in G.items():
        if 'mix' not in S or 'nouveau' not in S: continue
        m = S['mix']; c = dict(o=(m.get('otx'), m.get('otn'), m.get('orr')), d=m['d'], v=v, run=run)
        for src, x in S.items(): c[src] = (x['tx'], x['tn'], x['rr'])
        K[k].append(c)
    return K

def eam(C, src, g):
    e = [abs(c[src][g] - c['o'][g]) for c in C if src in c and c[src][g] is not None and c['o'][g] is not None]
    return float(np.mean(e)) if e else None

def valide(C, choix, base='mix', grand=(0, 1)):
    """Validation jour par jour : pour chaque jour vérifié d, la meilleure variante parmi choix (src) est choisie sur les AUTRES jours (EAM moyenne des
    grandeurs grand), puis appliquée au jour d. Renvoie (gain moyen par cas en °C contre base, variante la plus souvent choisie, nombre de jours)."""
    ok = [c for c in C if all(s in c for s in choix + [base]) and all(c['o'][g] is not None and c[base][g] is not None for g in grand)]
    if len(ok) < 30: return None, None, 0
    E = lambda c, s: np.mean([abs(c[s][g] - c['o'][g]) for g in grand])
    M = np.array([[E(c, s) for s in choix] for c in ok]); B = np.array([E(c, base) for c in ok]); dj = np.array([c['d'] for c in ok])
    gain, n, pris = 0., 0, collections.Counter()
    for d in sorted(set(dj)):
        t = dj == d
        if (~t).sum() < 20: continue
        i = int(M[~t].mean(0).argmin()); pris[choix[i]] += 1; gain += (B[t] - M[t, i]).sum(); n += t.sum()
    return (round(float(gain / n), 3) if n else None), (pris.most_common(1)[0][0] if pris else None), len(pris)

def corrige_biais(C, src, g):
    """EAM après retrait du biais appris SANS le jour vérifié (biais moyen de l'échéance, plus l'écart propre à la station, rétréci : n / (n + 5)),
    comme la correction des biais de la collecte (biais/biais.json, appris station par station sur les jours passés)."""
    ok = [c for c in C if src in c and c[src][g] is not None and c['o'][g] is not None]
    if len(ok) < 30: return None
    e = np.array([c[src][g] - c['o'][g] for c in ok]); dj = np.array([c['d'] for c in ok]); st = np.array([c['v'] for c in ok]); r = []
    for d in sorted(set(dj)):
        t = dj == d; bg = e[~t].mean()
        for i in np.where(t)[0]:
            u = (~t) & (st == st[i]); bs = (e[u] - bg).sum() / (u.sum() + 5)
            r.append(abs(e[i] - bg - bs))
    return float(np.mean(r))

def rapport_nouveau(L, K):
    """Tableaux « nouveau mélange contre mélange actuel » (mêmes cas), réglage d'ICON-EU et de la médiane GEFS, validés jour par jour."""
    CK = cas_nouveau(L); R = {}
    for k in K:
        C = CK.get(k, [])
        if not C: continue
        Ct = [c for c in C if all(c[s][g] is not None for s in ('mix', 'nouveau') for g in (0, 1)) and None not in c['o'][:2]]
        Cr = [c for c in C if c['mix'][2] is not None and c['nouveau'][2] is not None and c['o'][2] is not None]
        o = dict(n_t=len(Ct), n_rr=len(Cr), jours=len({c['d'] for c in Ct}), runs=len({c['run'] for c in Ct}))
        for s in ('mix', 'nouveau'):
            o[s] = dict(tx=eam(Ct, s, 0), tn=eam(Ct, s, 1), rr=eam(Cr, s, 2),
                        pluie_ok=round(100 * float(np.mean([(c[s][2] >= 1) == (c['o'][2] >= 1) for c in Cr])), 1) if Cr else None,
                        tx_corr=corrige_biais(Ct, s, 0), tn_corr=corrige_biais(Ct, s, 1))
        if Ct:
            o['gain_t'] = round(((o['mix']['tx'] + o['mix']['tn']) - (o['nouveau']['tx'] + o['nouveau']['tn'])) / 2, 3)
            # jours gagnants : jours où l'EAM (maxi + mini) / 2 du nouveau mélange est plus basse que celle du mélange actuel
            dj = collections.defaultdict(list)
            for c in Ct: dj[c['d']].append(sum(abs(c['mix'][g] - c['o'][g]) - abs(c['nouveau'][g] - c['o'][g]) for g in (0, 1)) / 2)
            o['jours_gagnants'] = int(sum(np.mean(v) > .005 for v in dj.values())); o['jours_perdants'] = int(sum(np.mean(v) < -.005 for v in dj.values()))
            # gain validé : les réglages sont rechoisis sans le jour vérifié (ICON-EU jusqu'à J+4 sur le maxi, médiane GEFS dès J+5 sur maxi + mini)
            if k <= 4: o['gain_valide'], o['choix_valide'], _ = valide(Ct, ['mix'] + [f'mixi{int(round(x * 100))}' for x in ICON_GRILLE], grand=(0, 1))
            else: o['gain_valide'], o['choix_valide'], _ = valide(Ct, ['mix'] + [f'glis{int(round(w * 100))}' for w in GLISSE_GRILLE], grand=(0, 1))
        # réglage fin : meilleure part d'ICON-EU (maxi) et meilleur poids de la médiane pour chaque grandeur, dans l'échantillon et validé jour par jour
        if k <= 5:
            ch = ['mix'] + [f'mixi{int(round(x * 100))}' for x in ICON_GRILLE]; e = {s: eam(Ct, s, 0) for s in ch if any(s in c for c in Ct)}
            if e:
                b = min(e, key=lambda s: e[s] if e[s] is not None else 9e9); gv, cv, _ = valide(Ct, ch, grand=(0,))
                o['icon'] = dict(meilleur=b, eam_tx=e, gain_tx=round(e['mix'] - e[b], 3), gain_tx_valide=gv, choix_valide=cv, tn_au_meilleur=eam(Ct, b, 1), tn_mix=eam(Ct, 'mix', 1))
        if k >= 4:
            ch = ['mix'] + [f'glis{int(round(w * 100))}' for w in GLISSE_GRILLE]; o['glis'] = {}
            for g, nm, CC in ((0, 'tx', Ct), (1, 'tn', Ct), (2, 'rr', Cr)):
                e = {s: eam(CC, s, g) for s in ch if any(s in c for c in CC)}
                if len(e) < 2: continue
                b = min(e, key=lambda s: e[s] if e[s] is not None else 9e9); gv, cv, _ = valide(CC, ch, grand=(g,))
                o['glis'][nm] = dict(meilleur=b, gain=round(e['mix'] - e[b], 3), gain_valide=gv, choix_valide=cv)
        R[k] = o
    return R

def poids_txt(s, mix='0,4 (actuel)'): return '–' if s is None else mix if s == 'mix' else (f"{int(s[4:]) / 100:.1f}".replace('.', ',') if s.startswith('mixi') else f"{int(s[4:]) / 100:.1f}".replace('.', ',') if s.startswith('glis') else s)

def ecrit_nouveau(f, R):
    fr = lambda x, d=2: '–' if x is None else f'{x:.{d}f}'.replace('.', ',')
    sg = lambda x, d=2: '–' if x is None else ('+' if x > 0 else '') + fr(x, d)
    T = ['', '# Nouveau mélange contre mélange actuel (réglages du 16/12)', '',
         f'Nouveau mélange = ICON-EU à {fr(ICON_MAXI, 1)} l\'après-midi (12-15 h UTC, moitié à 9 et 18 h ; poids actuel 0,4) + médiane GEFS selon l\'échéance '
         f'(J+5 {fr(poids_ens(5), 1)}, J+6 {fr(poids_ens(6), 1)}, J+7 {fr(poids_ens(7), 1)}, dès J+8 {fr(poids_ens(8), 1)}), recette de modeles.py (branche melange-ens). '
         'Mêmes cas pour les deux. Gain = baisse de l\'écart moyen (maxi + mini) / 2, positif = mieux. '
         'Gain validé jour par jour : le réglage (part d\'ICON-EU jusqu\'à J+4, poids de la médiane dès J+5) est rechoisi sur les autres jours, puis appliqué au jour vérifié ; '
         'proche du gain du nouveau mélange ou au-dessus : le réglage tient hors de l\'échantillon ; nettement en dessous : il colle à ces 30 jours. '
         'Jours gagnants / perdants : jours où le nouveau fait mieux / moins bien (à plus de 0,005 °C près).', '',
         '| Échéance | Maxi (°C) actuel → nouveau | Mini (°C) actuel → nouveau | Pluie oui/non (% juste) | Cumul (mm) | Cas (temp. / pluie) | Jours | Gain du nouveau (°C) | Gain validé jour par jour (°C) | Jours gagnants / perdants |',
         '|---|---|---|---|---|---|---|---|---|---|']
    for k, o in R.items():
        a, n = o['mix'], o['nouveau']
        T.append(f"| J+{k} | {fr(a['tx'])} → {fr(n['tx'])} | {fr(a['tn'])} → {fr(n['tn'])} | {fr(a['pluie_ok'], 0)} → {fr(n['pluie_ok'], 0)} | {fr(a['rr'])} → {fr(n['rr'])} | "
                 f"{o['n_t']} / {o['n_rr']} | {o['jours']} | {sg(o.get('gain_t'), 3)} | {sg(o.get('gain_valide'), 3)} | {o.get('jours_gagnants', 0)} / {o.get('jours_perdants', 0)} |")
    T += ['', '## Après correction des biais (appris sans le jour vérifié)', '',
          'La collecte retire déjà l\'erreur habituelle de chaque station (biais/biais.json) ; une part du gain peut venir d\'un simple biais (le mélange est trop froid '
          'l\'après-midi). Ici, chaque option perd son biais moyen de l\'échéance et l\'écart propre à la station, appris sur les autres jours : ce qui reste est le gain que la correction des biais ne donne pas déjà.', '',
          '| Échéance | Maxi actuel → nouveau | Mini actuel → nouveau | Gain (°C) |', '|---|---|---|---|']
    for k, o in R.items():
        a, n = o['mix'], o['nouveau']
        g = None if None in (a['tx_corr'], a['tn_corr'], n['tx_corr'], n['tn_corr']) else round((a['tx_corr'] + a['tn_corr'] - n['tx_corr'] - n['tn_corr']) / 2, 3)
        T.append(f"| J+{k} | {fr(a['tx_corr'])} → {fr(n['tx_corr'])} | {fr(a['tn_corr'])} → {fr(n['tn_corr'])} | {sg(g, 3)} |")
    T += ['', '## Part d\'ICON-EU l\'après-midi (maxi)', '', '| Échéance | Meilleure part | Maxi : gain (°C) | Maxi : gain validé jour par jour | Part la plus choisie sans le jour | Mini (°C) actuel → à cette part | Maxi (°C) par part |', '|---|---|---|---|---|---|---|']
    for k, o in R.items():
        i = o.get('icon')
        if not i: continue
        T.append(f"| J+{k} | {poids_txt(i['meilleur'])} | {sg(i['gain_tx'], 3)} | {sg(i['gain_tx_valide'], 3)} | {poids_txt(i['choix_valide'])} | {fr(i['tn_mix'])} → {fr(i['tn_au_meilleur'])} | "
                 + ' · '.join(f"{poids_txt(s)} {fr(v)}" for s, v in i['eam_tx'].items()) + ' |')
    T += ['', '## Poids de la médiane GEFS, grandeur par grandeur', '', '| Échéance | Poids prévu | Maxi : meilleur poids (gain, validé) | Mini : meilleur poids (gain, validé) | Cumul de pluie : meilleur poids (gain, validé) |', '|---|---|---|---|---|']
    for k, o in R.items():
        g = o.get('glis')
        if not g: continue
        c = lambda nm: (lambda x: f"{poids_txt(x['meilleur'], '0')} ({sg(x['gain'], 3)}, {sg(x['gain_valide'], 3)})")(g[nm]) if nm in g else '–'
        T.append(f"| J+{k} | {fr(poids_ens(k), 1)} | {c('tx')} | {c('tn')} | {c('rr')} |")
    open(f, 'a', encoding='utf-8').write('\n'.join(T) + '\n')

def cas_compacts(f, L):
    """Cas individuels (point x échéance) de « notre mélange », du nouveau et des variantes, avec les mesures : de quoi refaire les comptes sans retélécharger."""
    CK = cas_nouveau(L); srcs = sorted({s for C in CK.values() for c in C for s in c if s not in ('o', 'd', 'v', 'run') and not s.startswith(('bascule_', 'modeles_'))})
    r = lambda x: None if x is None else round(float(x), 2)
    out = dict(colonnes=['run', 'k', 'station', 'jour', 'mesure'] + srcs, note='chaque valeur : [maxi, mini, pluie] (°C, mm), null si absent',
               cas=[[c['run'], k, c['v'], c['d'], [r(x) for x in c['o']]] + [[r(x) for x in c[s]] if s in c else None for s in srcs] for k, C in sorted(CK.items()) for c in C])
    with gzip.open(f, 'wt', encoding='utf-8') as o: json.dump(out, o, separators=(',', ':'))
    log('cas individuels :', len(out['cas']), '->', f)

def rapport_commun(a, Lp, M):
    for x in Lp:
        o = mesure_jour(M, x['v'], dt.date.fromisoformat(x['d'])); x['otx'], x['otn'], x['orr'] = o
    L, ref = derive(Lp)   # les lignes dérivées héritent des mesures de la ligne « mix »
    K = list(range(1, KMAX + 1))
    srcs = [s for s in ('mix', 'nouveau') + MODELES + ENS_SRC + ('modeles_moy', 'modeles_med') if any(x['src'] == s for x in L)]
    srcs += sorted({x['src'] for x in L if x['src'].startswith('bascule_')})
    R = scores(L, srcs, K); W = poids_optimal(L, ref, K) if ref else {}
    os.makedirs(a.sortie, exist_ok=True)
    json.dump(dict(scores={str(k): v for k, v in R.items()}, poids=W, reference=ref), open(os.path.join(a.sortie, 'scores.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(Lp, open(os.path.join(a.sortie, 'lignes.json'), 'w'), separators=(',', ':'))   # prévisions + mesures (sans les options dérivées, recalculables)
    ecrit_md(os.path.join(a.sortie, 'resultats.md'), R, W, ref, srcs)
    if any(x['src'] == 'nouveau' for x in Lp):
        RN = rapport_nouveau(L, K); ecrit_nouveau(os.path.join(a.sortie, 'resultats.md'), RN)
        S = json.load(open(os.path.join(a.sortie, 'scores.json'))); S['nouveau'] = {str(k): v for k, v in RN.items()}
        json.dump(S, open(os.path.join(a.sortie, 'scores.json'), 'w'), ensure_ascii=False, indent=1)
        cas_compacts(os.path.join(a.sortie, 'cas.json.gz'), L)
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
    p.add_argument('--nouveau', action='store_true'); p.add_argument('--fin', default='')
    a = p.parse_args()
    dict(archive=archive, retro=retro, rapport=rapport)[a.mode](a)
