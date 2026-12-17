"""Base de jours mesurés pour caler et vérifier la fiabilité v3 (fiab_v3.py). Relancer chaque semaine (voir outils/fiab_v3_cale.py).

Entrées (dossier H, copie de la branche historique : prev/*.npz -> H/*.npz, obs/*.json.gz -> H/obs/, plus villes.json) :
  - J+1 et J+2 (jours « heure par heure ») : archives des runs AROME (toutes les 3 h) : AROME, ARPEGE, ICON et notre mélange heure par heure,
    aux 49 villes (station de mesure la plus proche à moins de 10 km) et aux stations archivées (prévision au point exact) ;
    jour local (heure de Paris) couvert à 23 h au moins ;
  - J+3 à J+9 : fichier cas.json.gz de l'étude des ensembles (IFS, ARPEGE, ICON, GFS et mélange : maxi, mini, pluie du jour, 54 stations,
    33 runs) s'il est donné ; sinon les champs j_* des archives (pluie aux villes seulement) ;
  - mesures horaires (t, rr1, fxi) des stations Météo-France.
Sortie : un .npz (une ligne par lieu, run et jour), lu par fiab_v3_cale.py.
Usage : python3 outils/fiab_v3_base.py H sortie.npz [cas.json.gz]"""
import sys, glob, gzip, json, math, collections, datetime as dt, numpy as np
from zoneinfo import ZoneInfo
PZ = ZoneInfo('Europe/Paris'); U = dt.timezone.utc
H, OUT = sys.argv[1], sys.argv[2]; CAS = sys.argv[3] if len(sys.argv) > 3 else None
OBS = collections.defaultdict(dict); POS = {}
for f in sorted(glob.glob(f'{H}/obs/2026*.json.gz')) + glob.glob(f'{H}/obs/dernieres.json.gz'):   # relevés horaires (pas les fichiers de voisins)
    for r in json.load(gzip.open(f)):
        OBS[r['geo_id_insee']][r['validity_time'][:13]] = (r.get('t'), r.get('rr1'), r.get('fxi')); POS[r['geo_id_insee']] = (r['lat'], r['lon'])
V = json.load(open(f'{H}/villes.json'))
def proche(la, lo, dmax=10):
    best = None
    for s, (a, b) in POS.items():
        d = math.hypot((a - la) * 111.2, (b - lo) * 111.2 * math.cos(math.radians(la)))
        if d <= dmax and (best is None or d < best[1]): best = (s, d)
    return best
VS = [proche(v['la'], v['lo']) for v in V]
def heures(D):
    t0 = dt.datetime(D.year, D.month, D.day, tzinfo=PZ).astimezone(U); return [t0 + dt.timedelta(hours=k + 1) for k in range(24)]
def obs_h(sid, D):
    """Mesures horaires du jour local D (heures finissant de 1 h à 24 h) : t (°C), rr (mm), fxi (km/h) ; None si trop de trous."""
    x = [OBS[sid].get(T.strftime('%Y-%m-%dT%H'), (None, None, None)) for T in heures(D)]
    t = np.array([np.nan if v[0] is None else v[0] - 273.15 for v in x]); r = np.array([np.nan if v[1] is None else v[1] for v in x])
    g = np.array([np.nan if v[2] is None else v[2] * 3.6 for v in x])
    if np.isfinite(r).sum() < 23 or np.isfinite(t).sum() < 22: return None
    return t, r, g
L = collections.defaultdict(list)
def ajoute(**k):
    for a, b in k.items(): L[a].append(b)
for f in sorted(glob.glob(f'{H}/20261*.npz')):
    z = np.load(f); R0 = dt.datetime.fromisoformat(str(z['run']).replace('Z', '+00:00')); nH = z['aro_r'].shape[0]
    TS = [R0 + dt.timedelta(hours=i + 1) for i in range(nH)]; ix = {T: i for i, T in enumerate(TS)}
    lieux = [('v:' + V[i]['id'], vs[0], '', i) for i, vs in enumerate(VS) if vs]
    if 'st_id' in z.files and 'st_arp_r' in z.files: lieux += [('s:' + str(s), str(s), 'st_', j) for j, s in enumerate(z['st_id'])]
    for k in (1, 2):
        D = (R0.astimezone(PZ) + dt.timedelta(days=k)).date(); hh = [ix.get(T) for T in heures(D)]
        if sum(h is not None for h in hh) < 23: continue
        for lid, sid, pre, j in lieux:
            o = obs_h(sid, D)
            if o is None: continue
            def serie(m, q):
                key = f'{pre}{m}_{q}'
                if key not in z.files: return np.full(24, np.nan)
                X = z[key][:, j].astype('f4'); return np.array([X[h] if h is not None else np.nan for h in hh], 'f4')
            S = {f'{m}_{q}': serie(m, q) for m in ('aro', 'arp', 'icon', 'mix') for q in ('t', 'r', 'g')}
            if not all(np.isfinite(S[f'{m}_r']).sum() >= 23 and np.isfinite(S[f'{m}_t']).sum() >= 23 for m in ('aro', 'arp', 'icon', 'mix')): continue
            # écart constant de chaque modèle au mélange (tout le run, comme modeles.par_modele) : relief, résolution
            off = {m: float(np.nanmean(z[f'{pre}{m}_t'][:, j].astype('f4') - z[f'{pre}mix_t'][:, j].astype('f4'))) for m in ('aro', 'arp', 'icon')}
            ajoute(src='h', run=str(z['run']), k=k, jour=str(D), lieu=lid, station=sid, ot=o[0], orr=o[1], og=o[2],
                   **{a: b for a, b in S.items()}, **{f'off_{m}': v for m, v in off.items()}, zs=float(z['st_z'][j]) if pre else np.nan, za=float(z['st_za'][j]) if pre else np.nan)
n_h = len(L['src'])
print('jours heure par heure :', n_h, collections.Counter((k, l[0]) for k, l in zip(L['k'], L['lieu'])), flush=True)
# J+3 à J+9 : modèles du mélange des jours (valeurs du jour), étude des ensembles
M = ('ifs', 'arp', 'icon', 'gfs')
if CAS:
    C = json.load(gzip.open(CAS)); col = C['colonnes']; I = {c: i for i, c in enumerate(col)}
    par = collections.defaultdict(list)
    for c in C['cas']: par[(c[0], c[2])].append(c)
    for (run, sid), cs in par.items():
        off = {}
        for m in M:   # écart constant de chaque modèle au mélange, sur les jours du run (maxi et mini)
            d = [(c[I[m]][0] - c[I['mix']][0], c[I[m]][1] - c[I['mix']][1]) for c in cs if c[I[m]] and c[I['mix']] and c[I[m]][0] is not None and c[I['mix']][0] is not None]
            off[m] = (float(np.mean([x for x, _ in d])), float(np.mean([y for _, y in d]))) if len(d) >= 3 else (0., 0.)
        for c in cs:
            ms = c[I['mesure']]
            if not ms or any(v is None for v in ms) or not c[I['mix']] or any(v is None for v in c[I['mix']]): continue
            v = lambda m, q: np.nan if not c[I[m]] or c[I[m]][q] is None else float(c[I[m]][q])
            ajoute(src='j', run=run, k=int(c[1]), jour=c[3], lieu='s:' + sid, station=sid, tx_o=float(ms[0]), tn_o=float(ms[1]), rr_o=float(ms[2]),
                   **{f'{m}_{q}': v(m, i) for m in M + ('mix', 'gefs_med') for i, q in enumerate(('tx', 'tn', 'rr'))},
                   **{f'offx_{m}': off[m][0] for m in M}, **{f'offn_{m}': off[m][1] for m in M})
print('jours du mélange (cas) :', len(L['src']) - n_h, flush=True)
# colonnes propres à une source (heure par heure d'abord, puis jours du mélange) : complétées par des NaN
nb = len(L['src']); cols = set(L); rows_h = n_h
F = {}
for key in cols:
    v = L[key]
    if len(v) == nb: F[key] = np.array(v); continue
    ex = v[0]; vide = np.full(24, np.nan, 'f4') if isinstance(ex, np.ndarray) else np.nan
    F[key] = np.array(v + [vide] * (nb - len(v))) if len(v) == rows_h else np.array([vide] * rows_h + v)
np.savez_compressed(OUT, **F); print('écrit', OUT, nb, 'lignes')
