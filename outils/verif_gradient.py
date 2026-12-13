"""Essai (GitHub Actions) : gradient vertical fixe (-0,65 °C/100 m) contre gradient local d'AROME, et recalage du site sur 1 ou plusieurs stations.
Prend le run AROME d'il y a ~1 jour (échéances 1 à 24 h), le compare heure par heure aux mesures des stations Météo-France des dernières 24 h
(obs/*.json.gz, outils/observations.py). Rien n'est publié : résultats dans sortie/verif_gradient.json et le journal."""
import csv, datetime as dt, glob, gzip, json, os, sys, time
sys.path.insert(0, '.'); import numpy as np, collecte as C, gradient as GD

t0 = time.time(); NHV = int(os.environ.get('HEURES_VERIF', 24))
# ---- mesures
alt = {}
for r in csv.reader(open('obs/stations.csv', encoding='latin-1'), delimiter=';'):
    try: alt[r[0]] = float(r[5])
    except (ValueError, IndexError): pass
M, POS = {}, {}
for f in sorted(glob.glob('obs/20*.json.gz')):
    for x in json.load(gzip.open(f, 'rt')):
        if x.get('t') is None or x.get('lat') is None or x['geo_id_insee'] not in alt: continue
        v = x['validity_time']
        if not v.endswith(':00:00Z') or v[14:16] != '00': continue
        M[x['geo_id_insee'], v[:13]] = x['t'] - 273.15; POS[x['geo_id_insee']] = (x['lat'], x['lon'], alt[x['geo_id_insee']])
ids = sorted(k for k in POS if 41 < POS[k][0] < 51.5 and -5.5 < POS[k][1] < 10); la = np.array([POS[k][0] for k in ids]); lo = np.array([POS[k][1] for k in ids]); zs = np.array([POS[k][2] for k in ids])
tmax = max(v for _, v in M); print('mesures :', len(M), 'valeurs,', len(ids), 'stations, dernière', tmax, flush=True)
# ---- run AROME d'il y a ~1 jour
T1 = dt.datetime.strptime(tmax, '%Y-%m-%dT%H').replace(tzinfo=dt.timezone.utc); d0 = T1 - dt.timedelta(hours=NHV); d0 = d0.replace(hour=d0.hour // 3 * 3)
for i in range(6):
    run = (d0 - dt.timedelta(hours=3 * i)).strftime('%Y-%m-%dT%H:00:00Z')
    if C.existe(C.chemin(run, '001', 'SP1', f'{NHV:02d}H')) and C.existe(C.chemin(run, '0025', 'SP2', '00H06H')): break
else: sys.exit('aucun run')
R0 = dt.datetime.fromisoformat(run.replace('Z', '+00:00')); print('run', run, flush=True)
oro = next(iter(C.lire(C.telecharge(C.chemin(run, '0025', 'SP2', '00H06H')), {'h': 'oro'}).values())); zA = C.en(oro, la, lo)
# ---- lieux d'exemple
EX = {'Grenoble': (45.1864, 5.7364, 217), 'Saint-Pierre-de-Chartreuse': (45.3418, 5.816, 891), 'Chamonix': (45.9237, 6.8693, 1041), 'Lyon': (45.7676, 4.835, 186), 'Paris': (48.8564, 2.3525, 44),
      'Aiguille du Midi': (45.8789, 6.8874, 3842), 'Chamrousse (Croix)': (45.1250, 5.8994, 2253)}
ela, elo, ez = (np.array([v[i] for v in EX.values()]) for i in range(3)); ezA = C.en(oro, ela, elo)
CONF = {   # nom : (rayon km, tranche sz m, lam m², part de l'ajustement : écart d'altitude pour 100 % (0 : pente seule), centre de la tranche)
    'pente R15': (15, 150, 100 ** 2, 0, 'tranche'), 'pente R25': (25, 150, 100 ** 2, 0, 'tranche'), 'pente R15 sans tranche': (15, 0, 100 ** 2, 0, 'tranche'),
    'ajust R15': (15, 150, 100 ** 2, 1e-3, 'tranche'), 'ajust R25': (25, 150, 100 ** 2, 1e-3, 'tranche'),
    'mixte100 R15': (15, 150, 100 ** 2, 100, 'tranche'), 'mixte200 R15': (15, 150, 100 ** 2, 200, 'tranche'), 'mixte100 R25': (25, 150, 100 ** 2, 100, 'tranche'),
    'mixte100 R15 l50': (15, 150, 50 ** 2, 100, 'tranche'), 'mixte100 R15 sz100': (15, 100, 100 ** 2, 100, 'tranche'),
    'mixte100 R15 centre zt': (15, 150, 100 ** 2, 100, 'zt'), 'ajust R15 centre zt': (15, 150, 100 ** 2, 1e-3, 'zt'), 'mixte100 R25 centre zt': (25, 150, 100 ** 2, 100, 'zt')}
SEL = os.environ.get('RETENU', 'mixte100 R15 centre zt')
VS, VE, ERR, EXG = {}, {}, {k: [] for k in ['fixe'] + list(CONF)}, {k: [] for k in CONF}
ROWS = []   # (station, heure, obs, prévision fixe, prévision locale retenue)
for h in range(1, NHV + 1):
    T = R0 + dt.timedelta(hours=h); key = T.strftime('%Y-%m-%dT%H'); fs = [C.telecharge(C.chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2')]
    F = {}
    for f in fs: F.update({k: v for (k, _), v in C.lire(f, {'2t': 't', 'sp': 'sp'}).items()}); os.remove(f)
    Tc = F['t'] - 273.15; g = C.GRILLE[Tc.shape]
    if not VS:
        for R in sorted({c[0] for c in CONF.values()}):
            VS[R] = GD.Voisins(g, Tc.shape, la, lo, rayon=R); VS[R].relief(C.en(oro, VS[R].gla, VS[R].glo)); VE[R] = GD.Voisins(g, Tc.shape, ela, elo, rayon=R); VE[R].relief(C.en(oro, VE[R].gla, VE[R].glo))
        print('voisins prêts', {R: VS[R].idx.shape for R in VS}, round(time.time() - t0), 's', flush=True)
    ts = C.en(Tc, la, lo); te = C.en(Tc, ela, elo); obs = np.array([M.get((k, key), np.nan) for k in ids]); ok = np.isfinite(obs)
    zsp = None
    if 'sp' in F:   # relief déduit de la pression de surface (même grille que la température), calé sur le relief du modèle au lieu
        Zp = -29.27 * np.clip(F['t'], 230, 320) * np.log(np.clip(F['sp'], 3e4, 1.1e5) / 1e5)
    ERR['fixe'].append(np.where(ok, obs - (ts + GD.G0 * (zs - zA)), np.nan)); gsel = None
    for nom, (R, sz, lam, mix, cen) in CONF.items():
        g = VS[R].effectif(Tc, ts, zA, zs, sz=sz, lam=lam, mix=mix, centre=cen); ERR[nom].append(np.where(ok, obs - (ts + g * (zs - zA)), np.nan))
        if nom == SEL: gsel = g
        EXG[nom].append([round(float(x) * 100, 2) for x in VE[R].effectif(Tc, te, ezA, ez, sz=sz, lam=lam, mix=mix, centre=cen)])
    ROWS.append((key, obs, ts + GD.G0 * (zs - zA), ts + gsel * (zs - zA)))
    print(key, 'stations mesurées', int(ok.sum()), '| écart moyen fixe', round(float(np.nanmean(np.abs(ERR['fixe'][-1]))), 2), 'local', round(float(np.nanmean(np.abs(ERR[SEL][-1]))), 2), '| gradients exemples (°C/100 m)', dict(zip(EX, EXG[SEL][-1])), round(time.time() - t0), 's', flush=True)
# ---- bilan
dz = zs - zA; BINS = [(0, 50), (50, 150), (150, 300), (300, 2000)]; RG = {'Alpes du nord (38,73,74)': lambda i: ids[i][:2] in ('38', '73', '74'), 'Alpes du sud (04,05,06)': lambda i: ids[i][:2] in ('04', '05', '06'),
      'Pyrénées (09,31,64,65,66)': lambda i: ids[i][:2] in ('09', '31', '64', '65', '66'), 'Massif central (15,43,48,63)': lambda i: ids[i][:2] in ('15', '43', '48', '63'), 'Jura-Vosges (25,39,68,88)': lambda i: ids[i][:2] in ('25', '39', '68', '88')}
HL = [int(r[0][11:13]) for r in ROWS]; nuit = np.array([(x + 1) % 24 < 8 or (x + 1) % 24 >= 18 for x in HL])
res = {'run': run, 'heures': [r[0] for r in ROWS], 'stations': len(ids), 'conf': {}, 'exemples': {'lieux': {k: dict(z=EX[k][2], zA=round(float(z))) for k, z in zip(EX, ezA)}, 'gradients': {k: EXG[k] for k in ('pente R15', SEL)}}}
for nom, L in ERR.items():
    E = np.array(L); n = np.isfinite(E); o = dict(n=int(n.sum()), mae=round(float(np.nanmean(np.abs(E))), 3), biais=round(float(np.nanmean(E)), 3), rmse=round(float(np.sqrt(np.nanmean(E ** 2))), 3))
    for a, b in BINS:
        m = (np.abs(dz) >= a) & (np.abs(dz) < b); o[f'|dz| {a}-{b}'] = [int(n[:, m].sum()), round(float(np.nanmean(np.abs(E[:, m]))), 3), round(float(np.nanmean(E[:, m])), 3)]
    for r, f in RG.items():
        m = np.array([f(i) for i in range(len(ids))]); o[r] = [int(n[:, m].sum()), round(float(np.nanmean(np.abs(E[:, m]))), 3)]
    o['nuit |dz|>=150'] = round(float(np.nanmean(np.abs(E[nuit][:, np.abs(dz) >= 150]))), 3); o['jour |dz|>=150'] = round(float(np.nanmean(np.abs(E[~nuit][:, np.abs(dz) >= 150]))), 3)
    res['conf'][nom] = o; print(f'{nom:28s}', o, flush=True)
# erreur par station, gradient fixe contre retenu, pour les stations à grand écart d'altitude (les 25 plus grands gains et les 10 plus grandes pertes)
Ef, Es = np.nanmean(np.abs(np.array(ERR['fixe'])), 0), np.nanmean(np.abs(np.array(ERR[SEL])), 0); o = np.argsort(Es - Ef)
res['stations_detail'] = [[ids[i], round(float(zs[i])), round(float(zA[i])), round(float(Ef[i]), 2), round(float(Es[i]), 2)] for i in list(o[:25]) + list(o[-10:]) if np.isfinite(Ef[i])]
# ---- recalage du site (laisser-un-dehors) : chaque station est un « lieu » ; on estime sa température à partir des autres stations
def dkm(a1, o1, a2, o2): return np.hypot((o2 - o1) * np.cos(np.radians((a1 + a2) / 2)), a2 - a1) * 111.2
c46 = np.cos(np.radians(46.5)); X = np.c_[la * 111.2, lo * 111.2 * c46]
from scipy.spatial import cKDTree
arb = cKDTree(X); VOI = [np.array([j for j in arb.query_ball_point(X[i], 25) if j != i], int) for i in range(len(ids))]
def ancien(i, obs, fc):
    """Site actuel : relevé brut d'une station à moins de 7 km et d'altitude proche (250 m, 150 m au-dessus de 800 m) ; sinon l'écart de la station la plus proche à moins de 7 km (600 m)."""
    v = VOI[i]; v = v[np.isfinite(obs[v])]
    if not len(v): return fc[i], 0
    d = dkm(la[i], lo[i], la[v], lo[v]); dzz = np.abs(zs[v] - zs[i]); lim = 150 if zs[i] > 800 else 250
    m = (d < 7) & (dzz < lim)
    if m.any(): j = v[m][np.argmin(d[m])]; return obs[j], 1
    m = (d < 7) & (dzz < 600)
    if m.any(): j = v[m][np.argmin(d[m])]; return fc[i] + np.clip(obs[j] - fc[j], -6, 6), 2
    return fc[i], 0
def nouveau(i, obs, fc, w0=0., nmax=5, sz=150, dzmax=400, seuil=3.):
    v = VOI[i]; v = v[np.isfinite(obs[v]) & np.isfinite(fc[v])]
    if not len(v): return fc[i], 0
    d = dkm(la[i], lo[i], la[v], lo[v]); dzz = np.abs(zs[v] - zs[i]); m = dzz <= dzmax; v, d, dzz = v[m], d[m], dzz[m]
    if not len(v): return fc[i], 0
    e = obs[v] - fc[v]; m = np.abs(e) < 8; v, d, dzz, e = v[m], d[m], dzz[m], e[m]
    if not len(v): return fc[i], 0
    w = 1 / (d ** 2 + 1) / (1 + (dzz / sz) ** 2); o = np.argsort(-w)[:nmax]; w, e = w[o], e[o]
    if len(e) >= 3:   # écarts aberrants : loin de la médiane pondérée des autres
        s_ = np.argsort(e); c = np.cumsum(w[s_]); med = e[s_][np.searchsorted(c, c[-1] / 2)]; m = np.abs(e - med) <= seuil; w, e = w[m], e[m]
    return fc[i] + np.clip((w * e).sum() / (w.sum() + w0), -6, 6), len(e)
LOO = {}
for nom, fcol in (('fixe', 2), ('local', 3)):
    for meth, f in (('aucun', None), ('ancien (1 station)', ancien), ('nouveau w0=1/400', lambda i, o, fc: nouveau(i, o, fc, w0=1 / 400)), ('nouveau w0=0 (retenu)', nouveau), ('nouveau w0=1/100', lambda i, o, fc: nouveau(i, o, fc, w0=1 / 100)),
                    ('nouveau w0=0', lambda i, o, fc: nouveau(i, o, fc, w0=0)), ('nouveau nmax=3', lambda i, o, fc: nouveau(i, o, fc, nmax=3)), ('nouveau sans tri aberrants', lambda i, o, fc: nouveau(i, o, fc, seuil=99)),
                    ('nouveau sz=300', lambda i, o, fc: nouveau(i, o, fc, sz=300))):
        E, K, Ea = [], [], []
        for r in ROWS:
            obs, fc = r[1], r[fcol]
            for i in np.nonzero(np.isfinite(obs))[0]:
                est, k = (fc[i], 0) if f is None else f(i, obs, fc); E.append(obs[i] - est); K.append(k); Ea.append(abs(zs[i] - zA[i]) >= 150)
        E, K, Ea = np.array(E), np.array(K), np.array(Ea)
        LOO[f'{nom} | {meth}'] = dict(n=len(E), mae=round(float(np.mean(np.abs(E))), 3), rmse=round(float(np.sqrt(np.mean(E ** 2))), 3), corrigees=int((K > 0).sum()), mae_montagne=round(float(np.mean(np.abs(E[Ea]))), 3), p90=round(float(np.percentile(np.abs(E), 90)), 3))
        print('recalage', f'{nom:6s}', f'{meth:28s}', LOO[f'{nom} | {meth}'], flush=True)
res['recalage_laisser_un_dehors'] = LOO
os.makedirs('sortie', exist_ok=True); json.dump(res, open('sortie/verif_gradient.json', 'w'), ensure_ascii=False, indent=1)
print('fini en', round(time.time() - t0), 's', flush=True)
