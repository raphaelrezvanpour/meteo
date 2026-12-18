"""Essai hors ligne d'ICON-CH2 (ich2.py, partie « ch2 » de parallele.py, mélange des jours de modeles.py, fichiers m/ de collecte.py).
Le dépôt S3 d'Open-Meteo n'est pas joignable depuis l'espace de travail : faux dépôt local, même arborescence (data_run/meteoswiss_icon_ch2/…, .om écrits
avec omfiles, meta.json, data/…/static/HSURF.om), VRAIE grille tournée (545 x 353, 0,02°), lu par ich2.Depot via ICH2_DEPOT (fsspec, comme s3fs).
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/ich2_test.py   (--vite : sans la partie aux vrais points)
Vérifie :
  1. lecture : choix du run (le plus récent COMPLET), point de grille et valeur, relief, pluie sans premier pas (cumul aligné), heures lues à partir de
     maintenant + 12 h, distance au bord (rectangle et domaine utile), lecture partielle (ICH2_MAX_MO=0) = lecture du fichier entier, fichiers [ny * nx, nt] ;
  2. mélange des jours : part 30 % de J+2 à J+4 seulement (rampe de 3 h), part réduite près du bord, rien à moins de 30 km ni hors du domaine,
     vote de la pluie (un modèle de plus, avec sa part), ICH2=0 = exactement comme sans ICON-CH2, archive (j_ch2_*, j_mixs_*, stations) ;
  3. détail par modèle (par_modele, fichiers m/<dép>.json) et fourchettes : ICON-CH2 aux jours J+2 à J+4, pas de ligne hors de sa zone,
     fichiers des départements hors zone identiques à ceux d'avant ;
  4. partie ch2 de parallele.py aux vrais points (communes, sommets, stations, grille des cartes) : bloc lu, durée."""
import os, sys, json, time, shutil, tempfile, subprocess, pickle, io, contextlib, datetime as dt
import numpy as np, omfiles
os.environ.setdefault('RETARD_PENTE', '0')   # 18/12 : poids exacts attendus ; la baisse du poids selon le retard du run (modeles.RETARD_PENTE) est essayée à part (outils/retard_test.py)
ICI = os.path.dirname(os.path.abspath(__file__)); RAC = os.path.dirname(ICI); sys.path.insert(0, RAC)
import ich2, modeles as MO, collecte as C
UTC = dt.timezone.utc; ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m, flush=True)

# ---------------------------------------------------------------- 1. faux dépôt et lecture
DEP = tempfile.mkdtemp(prefix='faux-openmeteo-'); M_ = ich2.MODELE; nx, ny = ich2.GRILLE[0], ich2.GRILLE[1]
def ecrit(p, A, chunks):
    os.makedirs(os.path.dirname(p), exist_ok=True); w = omfiles.OmFileWriter(p)
    v = w.write_array(np.ascontiguousarray(A, 'f4'), chunks=chunks, scale_factor=100., compression='pfor_delta_2d'); w.close(v)
yy, xx = np.mgrid[0:ny, 0:nx].astype('f4')
# trou (mailles sans relief) autour de Strasbourg : distance au domaine utile
sx_, sy_, _, _ = ich2.points(np.array([48.573]), np.array([7.75])); sx_, sy_ = int(sx_[0]), int(sy_[0])
Z = 300 + 2 * xx + yy; Z[(np.abs(xx - sx_) <= 5) & (np.abs(yy - sy_) <= 5)] = np.nan
ecrit(f'{DEP}/data/{M_}/static/HSURF.om', Z, [64, 64])
champ_t = lambda r, k: 5 + .01 * xx - .02 * yy + 3 * np.sin(2 * np.pi * ((r.hour + k) % 24 - 9) / 24) + (r.hour / 6)   # dépend du run (vérifie le choix)
champ_p = lambda r, k: np.where((xx < 300) & ((r.hour + k) % 24 == 15), 1.5, 0.) + np.where((yy < 100) & ((r.hour + k) % 24 == 3), .4, 0.)   # pluie de l'heure qui finit à k
def run_ecrit(r, complet=True, unix=False, plat=False):
    dos = f'{DEP}/data_run/{M_}/{r:%Y/%m/%d}/{r:%H}00Z'; os.makedirs(dos, exist_ok=True); nt = 121
    vt = [r + dt.timedelta(hours=k) for k in range(nt)]
    json.dump({'reference_time': r.isoformat(), 'valid_times': [int(t.timestamp()) for t in vt] if unix else [t.strftime('%Y-%m-%dT%H:%MZ') for t in vt]}, open(dos + '/meta.json', 'w'))
    T = np.stack([champ_t(r, k) for k in range(nt)], -1); P = np.stack([champ_p(r, k) for k in range(1, nt)], -1)   # pluie : pas de premier pas
    if plat: ecrit(dos + '/temperature_2m.om', T.reshape(ny * nx, nt), [512, nt]); ecrit(dos + '/precipitation.om', P.reshape(ny * nx, nt - 1), [512, nt - 1])
    else:
        ecrit(dos + '/temperature_2m.om', T, [16, 16, nt])
        if complet: ecrit(dos + '/precipitation.om', P, [16, 16, nt - 1])
    open(dos + '/wind_gusts_10m.om', 'wb').write(b'')   # autre fichier listé par la sonde
NOW = dt.datetime(2026, 12, 16, 9, 30, tzinfo=UTC)
t0 = time.time()
run_ecrit(dt.datetime(2026, 12, 15, 18, tzinfo=UTC), unix=True)
run_ecrit(dt.datetime(2026, 12, 16, 0, tzinfo=UTC))
run_ecrit(dt.datetime(2026, 12, 16, 6, tzinfo=UTC), complet=False)   # pluie pas encore publiée : run écarté
print('faux dépôt écrit en', round(time.time() - t0), 's :', DEP, flush=True)
os.environ['ICH2_DEPOT'] = DEP
D = ich2.Depot()
R = ich2.dernier_run(D, NOW); verifie(R and R[0] == dt.datetime(2026, 12, 16, 0, tzinfo=UTC), f'dernier run COMPLET (00 UTC ; celui de 06 UTC n\'a pas encore sa pluie) : {R and R[0]}')
with contextlib.redirect_stdout(io.StringIO()) as o_: r_s = ich2.sonde(NOW)
verifie(r_s == R[0] and 'wind_gusts_10m.om' in o_.getvalue() and 'forme (353, 545, 121)' in o_.getvalue(), 'sonde : même run, fichiers listés, forme des fichiers dans le journal')
P_ = dict(stp=(45.3418, 5.816), paris=(48.857, 2.352), marseille=(43.297, 5.37), toulon=(43.12, 5.93), ajaccio=(41.92, 8.74), brest=(48.39, -4.486), strasbourg=(48.573, 7.75), colmar=(48.08, 7.36))
la, lo = np.array([v[0] for v in P_.values()]), np.array([v[1] for v in P_.values()]); K = {k: i for i, k in enumerate(P_)}
t1 = time.time(); r = ich2.lire(la, lo, now=NOW, D=D); tl = time.time() - t1
ix, iy, dd, br = ich2.points(la, lo); run = R[0]
verifie(r['run'] == run and r['h'][0] == int(np.ceil((NOW + dt.timedelta(hours=12) - run).total_seconds() / 3600)) and r['h'][-1] == 120, f'heures lues : {r["h"][0]} à {r["h"][-1]} h (maintenant + 12 h -> fin du run)')
i = K['stp']; h = 30; exp = champ_t(run, h)[iy[i], ix[i]]
verifie(abs(r['t'][h][i] - exp) < .011, f'température au point de grille le plus proche : {r["t"][h][i]:.2f} (attendu {exp:.2f})')
verifie(abs(r['oro'][i] - Z[iy[i], ix[i]]) < .011, f'relief du modèle : {r["oro"][i]:.1f} m')
pas_p = [(hh, r['tp'][hh][K['paris']] - r['tp'][hh - 1][K['paris']]) for hh in r['h'] if hh - 1 in r['tp'] and hh in r['tp']]
verifie(all(abs(v - champ_p(run, hh)[iy[K['paris']], ix[K['paris']]]) < .011 for hh, v in pas_p) and any(v > 1 for _, v in pas_p), 'pluie : cumul aligné sur l\'heure qui finit (pas de premier pas dans le fichier)')
verifie(all(np.isnan(r['t'][h][K[k]]) and r['bord'][K[k]] == 0 for k in ('ajaccio', 'brest')), 'hors de la grille : NaN, distance au bord 0')
verifie(r['bord'][K['stp']] > 200 and 25 < r['bord'][K['toulon']] < 33 and 45 < r['bord'][K['marseille']] < 56, f"distance au bord : Saint-Pierre {r['bord'][K['stp']]:.0f}, Marseille {r['bord'][K['marseille']]:.0f}, Toulon {r['bord'][K['toulon']]:.0f} km")
verifie(r['bord'][K['strasbourg']] < 3 and 20 < r['bord'][K['colmar']] < 100 and np.isnan(r['oro'][K['strasbourg']]), f"domaine utile (mailles sans relief autour de Strasbourg) : Strasbourg {r['bord'][K['strasbourg']]:.0f} km, Colmar {r['bord'][K['colmar']]:.0f} km")
W = MO.ich2_poids_points(r, .3); verifie(W[K['stp']] == .3 and 0 < W[K['marseille']] < .3 and W[K['toulon']] == 0 and W[K['ajaccio']] == 0, f"part : Saint-Pierre {W[K['stp']]:.2f}, Marseille {W[K['marseille']]:.2f}, Toulon {W[K['toulon']]:.2f}")
os.environ['ICH2_MAX_MO'] = '0'; r2 = ich2.lire(la, lo, now=NOW, D=ich2.Depot()); os.environ.pop('ICH2_MAX_MO')
verifie(all(np.array_equal(r['t'][hh], r2['t'][hh], equal_nan=True) for hh in r['h']) and all(np.array_equal(r['tp'][hh], r2['tp'][hh], equal_nan=True) for hh in r['tp']), 'lecture partielle (plages d\'octets) = fichier entier')
# fichiers « plats » [ny * nx, nt] (autre forme possible des fichiers d'Open-Meteo)
DEP2 = tempfile.mkdtemp(prefix='faux-openmeteo-plat-'); shutil.copytree(f'{DEP}/data', f'{DEP2}/data'); DEP_ = DEP; DEP = DEP2
run_ecrit(dt.datetime(2026, 12, 16, 0, tzinfo=UTC), plat=True); DEP = DEP_
r3 = ich2.lire(la, lo, now=NOW, D=ich2.Depot(DEP2))
verifie(all(np.array_equal(r['t'][hh], r3['t'][hh], equal_nan=True) for hh in r['h']) and all(np.array_equal(r['tp'][hh], r3['tp'][hh], equal_nan=True) for hh in r['tp']), 'fichiers [ny * nx, nt] : mêmes valeurs')
verifie(ich2.lire(la, lo, now=dt.datetime(2026, 12, 10, tzinfo=UTC), D=ich2.Depot()) is None, 'aucun run complet (date sans fichiers) : None, la partie échoue proprement')
print('lecture aux', len(la), 'points :', round(tl, 1), 's', flush=True)

# ---------------------------------------------------------------- 2. mélange des jours, synthétique
RIs = '2026-12-16T00:00:00Z'; RI = MO.heure(RIs); R0s = '2026-12-16T12:00:00Z'
pas = list(range(3, 145, 3)) + list(range(150, 241, 6))
NOMS = ['plein', 'partiel', 'bord', 'dehors', 'vote1', 'vote2', 'vote3', 'st_dans', 'st_dehors']; n = len(NOMS); J = {k: i for i, k in enumerate(NOMS)}
BORD = np.array([300, 55, 20, 0, 300, 300, 300, 300, 0], 'f4')
LA = np.array([45.3, 43.4, 43.1, 41.9, 45.2, 45.1, 45.0, 45.31, 41.95]); LO = np.array([5.8, 5.4, 5.9, 8.7, 5.7, 5.6, 5.5, 5.81, 8.75])
base = np.array([2., 4., 6., 8., 1., 3., 5., 2.1, 8.1])
TP = dt.datetime(2026, 12, 19, 12, tzinfo=UTC)   # pas de pluie (J+3) : intervalle ]9 h, 12 h] UTC
PLUIE = dict(ifs=dict(vote2=2., vote3=1.), arp=dict(vote3=1.), icon=dict(vote1=2., vote2=2., vote3=1.), gfs=dict(vote1=2., vote3=1.), ch2=dict(vote2=3.))
def pluie_pt(m): v = np.zeros(n); [v.__setitem__(J[k], x) for k, x in PLUIE.get(m, {}).items()]; return v
tdiu = lambda T: 3 * np.sin(2 * np.pi * (T.hour - 9) / 24)
def source(m, run, heures, dT):
    t, tp, c = {}, {}, np.zeros(n)
    for hh in heures:
        T = run + dt.timedelta(hours=hh)
        if T == TP: c = c + pluie_pt(m)
        t[hh] = base + tdiu(T) + dT; tp[hh] = c.copy()
    return dict(run=run, oro=np.zeros(n), h=list(heures), t=t, tp=tp, w={hh: np.full(n, 10.) for hh in heures}, g={hh: np.full(n, 20.) for hh in heures})
def ch2_src():
    s = source('ch2', dt.datetime(2026, 12, 16, 6, tzinfo=UTC), range(18, 121), 2.); s['bord'] = BORD.copy()
    for d_ in (s['t'], s['tp']):
        for hh in d_: d_[hh] = np.where(BORD > 0, d_[hh], np.nan)
    s['oro'] = np.where(BORD > 0, 0., np.nan); return s
def jours_ifs():
    c = np.zeros(n); tp = []
    for s_ in pas:
        T = RI + dt.timedelta(hours=s_)
        if T == TP: c = c + pluie_pt('ifs')
        tp.append(c.copy())
    t = np.array([[base[i] + tdiu(RI + dt.timedelta(hours=s_)) - 1 for s_ in pas] for i in range(n)])
    return dict(run=RIs, pas=list(pas), t=t.tolist(), tp=np.array(tp).T.tolist(), w=np.full((n, len(pas)), 10.).tolist(), g=np.full((n, len(pas)), 20.).tolist(), c=np.full((n, len(pas)), 80.).tolist())
OBS = dict(i0=7, id=['01001001', '20004002'], la=LA[7:], lo=LO[7:], z=np.zeros(2), t=[0., 0.], T=[dt.datetime(2026, 12, 10, tzinfo=UTC)] * 2, pack=['RADOME'] * 2)
def lance(ch2=True, env=None, corr='0'):
    env = dict(env or {}); env.setdefault('CORR_EXTREMES', corr); env.setdefault('GLISSE_ENS', '0'); vieux = {k: os.environ.get(k) for k in list(env) + ['ICH2']}
    os.environ.pop('ICH2', None); os.environ.update(env)
    S = {k: [np.zeros(n, 'f4') for _ in range(2)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}; jours = jours_ifs()
    info = dict(za=np.zeros(n), arp=source('arp', RI, range(1, 103), .5), icon=source('icon', RI, range(1, 121), -.5), gfs=source('gfs', RI, range(3, 241, 3), 1.),
                gefs=None, gsp=None, zi=None, ens=None, ch2=ch2_src() if ch2 else None)
    d0 = os.getcwd(); os.chdir(tempfile.mkdtemp()); os.makedirs('sortie', exist_ok=True)
    try:
        with contextlib.redirect_stdout(io.StringIO()) as o: MO.melange(R0s, 2, S, jours, LA, LO, nA=7, obs=dict(OBS), archive='archive/x.npz', info=info)
        A = dict(np.load('archive/x.npz'))
    finally:
        os.chdir(d0)
        for k, v in vieux.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v
    return jours, MO.PARMOD, MO.FOUR, A, o.getvalue()
J0, P0, F0, A0, L0 = lance(False); J1, P1, F1, A1, L1 = lance(True); Jz, Pz, Fz, Az, Lz = lance(True, dict(ICH2='0'))
verifie(J0['pas'] == J1['pas'] == Jz['pas'], f"mêmes pas avec ou sans ICON-CH2 ({len(J1['pas'])}, dont ceux de 3 h ajoutés d'après GFS)")
t0_, t1_ = np.array(J0['t']), np.array(J1['t']); TT = [RI + dt.timedelta(hours=s_) for s_ in J1['pas']]; PZ = __import__('zoneinfo').ZoneInfo('Europe/Paris')
jr = np.array([(T.astimezone(PZ).date() - dt.date(2026, 12, 16)).days for T in TT])
ch2 = ch2_src(); tc = np.array([ch2['t'].get(int((T - ch2['run']).total_seconds() // 3600), np.full(n, np.nan)) for T in TT]).T
fen = np.array([MO.ich2_fenetre(T, dt.date(2026, 12, 16)) for T in TT])
i = J['plein']; plein = (fen == 1) & np.isfinite(tc[i])
verifie(np.allclose(t1_[i, plein], .7 * t0_[i, plein] + .3 * tc[i, plein], atol=.06), f'J+2 à J+4, cœur du domaine : 30 % d\'ICON-CH2 ({plein.sum()} pas ; écart max {np.abs(t1_[i, plein] - (.7 * t0_[i, plein] + .3 * tc[i, plein])).max():.2f} °C, arrondi au dixième)')
rampe = (fen > 0) & (fen < 1)
verifie(rampe.sum() == 2 and np.allclose(t1_[i, rampe], (1 - .3 * fen[rampe]) * t0_[i, rampe] + .3 * fen[rampe] * tc[i, rampe], atol=.06), f'rampe de 3 h : {[(T.astimezone(PZ).strftime("%d/%m %H h"), round(.3 * f, 2)) for T, f in zip(np.array(TT)[rampe], fen[rampe])]}')
verifie(np.array_equal(t1_[:, jr <= 1], t0_[:, jr <= 1]) and np.array_equal(t1_[:, jr >= 5], t0_[:, jr >= 5]), 'rien le lendemain (J+1) ni à partir de J+5')
k = J['partiel']; wpart = .3 * (55 - 30) / 50
verifie(np.allclose(t1_[k, plein], (1 - wpart) * t0_[k, plein] + wpart * tc[k, plein], atol=.08), f'près du bord (55 km) : part {wpart:.2f} (écart max {np.abs(t1_[k, plein] - ((1 - wpart) * t0_[k, plein] + wpart * tc[k, plein])).max():.2f} ; avec 0,3 : {np.abs(t1_[k, plein] - (.7 * t0_[k, plein] + .3 * tc[k, plein])).max():.2f})')
hors = [J['bord'], J['dehors'], J['st_dehors']]
same = lambda Ja, Jb, ix_: all(np.array_equal(np.array(Ja[c], 'f8')[ix_], np.array(Jb[c], 'f8')[ix_], equal_nan=True) for c in ('t', 'tp', 'w', 'g', 'c', 'u', 'pq'))
verifie(same(J1, J0, hors), 'à moins de 30 km du bord et hors du domaine : jours identiques (t, pluie, vent, nuages, incertitude, chances de pluie)')
verifie(all(Jz[c] == J0[c] for c in ('t', 'tp', 'w', 'g', 'c', 'u', 'pq')) and Jz['source'] == J0['source'], 'ICH2=0 : jours exactement comme sans ICON-CH2')
_, _, _, _, Lx = lance(True, dict(ICH2='0.5')); verifie("part 0.5" in Lx, 'ICH2=0.5 : autre part (journal)')
j = TT.index(TP); P0_, P1_ = np.diff(np.c_[np.zeros(n), np.array(J0['tp'])], axis=1), np.diff(np.c_[np.zeros(n), np.array(J1['tp'])], axis=1)
verifie(abs(P0_[J['vote1'], j] - 1) < .05 and P1_[J['vote1'], j] < .05, f"vote : 2 modèles sur 4 (égalité -> médiane de tous, {P0_[J['vote1'], j]:.1f} mm), ICON-CH2 sec -> sec (2 sur 5) : {P1_[J['vote1'], j]:.1f} mm")
verifie(abs(P0_[J['vote2'], j] - 1) < .05 and abs(P1_[J['vote2'], j] - 2) < .05 and J1['pq'][J['vote2']][j] == 65, f"vote : 2 sur 4 + ICON-CH2 (3 mm) -> pluie, médiane pondérée de ceux qui la voient {P1_[J['vote2'], j]:.1f} mm, chances {J1['pq'][J['vote2']][j]} %")
verifie(abs(P1_[J['vote3'], j] - 1) < .05 and J1['pq'][J['vote3']][j] == 70 and J0['pq'][J['vote3']][j] == 100, f"vote : 4 sur 4, ICON-CH2 sec -> pluie gardée (1 mm), chances 100 -> {J1['pq'][J['vote3']][j]} %")
# partie abîmée (mauvais nombre de points, ou une heure illisible au milieu) : mélange d'avant, sans erreur
_ch2 = ch2_src
def ch2_src():
    s_ = _ch2()
    if MAL == 'bord': s_['bord'] = s_['bord'][:3]
    if MAL == 'heure': s_['t'][60] = np.zeros(3)
    return s_
for MAL in ('bord', 'heure'):
    Jm, _, _, Am, Lm = lance(True)
    verifie(all(Jm[c] == J0[c] for c in ('t', 'tp', 'w', 'g', 'c', 'u', 'pq')) and 'j_mixs_t' not in Am and ('illisible' in Lm or 'erreur pendant le mélange' in Lm),
            f'partie ICON-CH2 abîmée ({MAL}) : mélange d\'avant, journal : ' + next((x for x in Lm.splitlines() if 'ICON-CH2 :' in x), '')[:110])
MAL = None
verifie('ICON-CH2' in J1['source'] and 'Open-Meteo' in J1['source'] and 'ICON-CH2' not in J0['source'], 'source des jours : ICON-CH2 cité seulement quand il entre')
verifie(all(k_ in A1 for k_ in ('j_ch2_t', 'j_ch2_p', 'j_ch2_w', 'j_st_ch2_t', 'j_st_ch2_p', 'j_mixs_t', 'j_mixs_p', 'j_st_mixs_t', 'ch2_run')) and A1['j_ch2_t'].shape == A1['j_mix_t'].shape
        and A1['j_st_ch2_t'].shape[1] == 2, 'archive : ICON-CH2 brut (villes et stations), parts, mélange sans lui')
verifie(np.allclose(A1['j_mixs_t'], A0['j_mix_t'], atol=1e-4) and np.allclose(A1['j_mixs_p'], A0['j_mix_p'], atol=1e-5) and np.allclose(A1['j_st_mixs_t'].astype('f4'), A0['j_st_mix_t'].astype('f4'), atol=.02),
        'archive : le mélange sans ICON-CH2 (j_mixs_*) est bien celui d\'avant')
verifie('j_ch2_t' in Az and 'j_mixs_t' not in Az and np.array_equal(Az['j_mix_t'], A0['j_mix_t']), 'ICH2=0 : ICON-CH2 archivé quand même (vérification), mélange inchangé')
egal = lambda a, b: np.array_equal(a, b, equal_nan=a.dtype.kind == 'f')
verifie(all(egal(A0[k_], A1[k_]) for k_ in A0 if k_.startswith(('aro_', 'mix_', 'arp_', 'icon_', 'st_', 'r_')) or k_ in ('j_ifs_t', 'j_arp_t', 'j_icon_t', 'j_gfs_t', 'j_mix0_t', 'j_mix0_p')),
        'archive : heures AROME et modèles des jours inchangés')
Jc0, Jc1 = lance(False, corr='1')[0], lance(True, corr='1')[0]
verifie(same(Jc1, Jc0, hors), 'avec la correction du maxi / mini (CORR_EXT) : hors zone toujours identique')

# ---------------------------------------------------------------- 3. détail par modèle, fourchettes, fichiers m/
dates = P1['jours']; m1 = dict(zip(dates, P1['mods'])); m0 = dict(zip(P0['jours'], P0['mods']))
verifie([D_ for D_ in dates if 'ch2' in m1[D_]] == ['2026-12-18', '2026-12-19', '2026-12-20'], f"par modèle : ICON-CH2 les jours {[D_[5:] for D_ in dates if 'ch2' in m1[D_]]} (J+2 à J+4)")
V2 = P1['v'][('2026-12-19', 'ch2')]
verifie(np.isfinite(V2[:2, J['plein']]).all() and np.isnan(V2[:, hors]).all(), 'par modèle : valeurs dans la zone, rien hors zone')
verifie(all(np.array_equal(P0['v'][(D_, k_)][:, hors], P1['v'][(D_, k_)][:, hors], equal_nan=True) for D_ in P0['jours'] for k_ in m0[D_]), 'par modèle : les autres modèles inchangés hors zone')
f3o = lambda P, D_, ix_: {c: np.asarray(v)[..., ix_] for c, v in P['f3'][D_].items() if isinstance(v, np.ndarray) and v.shape[-1] == n} if D_ in P['f3'] else {}
def egal3(c, a, b):   # « mom » : une ligne par modèle ; celle d'ICON-CH2 (en plus, en dernier) vaut -1 hors zone (« ne voit pas 1 mm »)
    if c == 'mom' and b.shape[0] == a.shape[0] + 1: return np.array_equal(a, b[:-1]) and (b[-1] == -1).all()
    return np.array_equal(a, b, equal_nan=True)
dif3 = [(D_, c) for D_ in P0['jours'] for c, a in f3o(P0, D_, hors).items() if not egal3(c, a, f3o(P1, D_, hors)[c])]
verifie(not dif3, f'fiabilité v3 : inchangée hors zone {dif3[:6]}')
dd_ = list(F1['jours']).index('2026-12-19')
verifie(F1['v'][J['plein'], dd_, 7] == F0['v'][J['plein'], dd_, 7] + 1 and F1['v'][J['dehors'], dd_, 7] == F0['v'][J['dehors'], dd_, 7]
        and np.array_equal(F1['v'][hors][..., :7], F0['v'][hors][..., :7], equal_nan=True), f"fourchettes : un modèle de plus dans la zone ({int(F1['v'][J['plein'], dd_, 7])}), inchangées hors zone")
j0 = '2026-12-17'
o1d = C.par_modele_json(P1, 0, 2, R0s, RIs, j0); o1h = C.par_modele_json(P1, 2, 4, R0s, RIs, j0); o0h = C.par_modele_json(P0, 2, 4, R0s, RIs, j0); ozh = C.par_modele_json(Pz, 2, 4, R0s, RIs, j0)
verifie(any('ch2' in m for m in o1d['mods']) and o1d.get('c2') == [30, round(100 * wpart)], f"m/<dép>.json dans la zone : ICON-CH2 et sa part par commune {o1d.get('c2')}")
verifie(json.dumps(o1h, sort_keys=True) == json.dumps(o0h, sort_keys=True) == json.dumps(ozh, sort_keys=True), 'm/<dép>.json hors zone : identique à avant (et à ICH2=0)')
k3 = o1d['jours'].index('2026-12-19'); X = o1d['x'][k3][o1d['mods'][k3].index('ch2')]
verifie(len(X) == 6 and X[0][0] is not None and len(X[2]) == 2, 'm/<dép>.json : ICON-CH2 avec ses 4 moments de pluie (comme IFS, ARPEGE, ICON, GFS)')
# départements non contigus (par_modele_ecrire, branche « ix » : la part w2 suit)
try:
    import fiab_v3 as F3
    Q = {**P1, 'v': {k_: v[:, np.array([0, 4])] for k_, v in P1['v'].items()}, 'fi': {k_: v[:, np.array([0, 4])] for k_, v in P1['fi'].items()}, 'w2': np.asarray(P1['w2'])[np.array([0, 4])],
         'f3': {k_: F3.tranche(v, np.array([0, 4])) for k_, v in (P1.get('f3') or {}).items()}}
    oq = C.par_modele_json(Q, 0, 2, R0s, RIs, j0); verifie(oq.get('c2') == [30, 30], 'm/<dép>.json, communes non contiguës : part reprise')
except Exception as e: verifie(False, f'communes non contiguës : {e!r}')

# ---------------------------------------------------------------- 4. partie ch2 aux vrais points (parallele.py)
if '--vite' not in sys.argv:
    W_ = tempfile.mkdtemp(prefix='partie-ch2-')
    for f in ('villes.json', 'site', 'stations3d.json', 'grilles.json'):
        if os.path.exists(f'{RAC}/{f}'): os.symlink(f'{RAC}/{f}', f'{W_}/{f}')
    env = dict(os.environ, ICH2_DEPOT=DEP, PARTIES=f'{W_}/parties', ICH2_MAINTENANT=NOW.isoformat())
    t1 = time.time(); q = subprocess.run([sys.executable, f'{RAC}/parallele.py', 'partie', 'ch2'], cwd=W_, env=env, capture_output=True, text=True); tp_ = time.time() - t1
    print('\n'.join('    ' + x for x in (q.stdout + q.stderr).strip().splitlines()[-6:]), flush=True)
    m = json.load(open(f'{W_}/parties/ch2/meta.json')) if os.path.exists(f'{W_}/parties/ch2/meta.json') else {}
    d = pickle.load(open(f'{W_}/parties/ch2/partie.pkl', 'rb')) if m else {}
    c2 = d.get('ch2') or {}; nv = int(np.isfinite(c2['t'][c2['h'][0]]).sum()) if c2 else 0; nw = int((MO.ich2_poids_points(c2, .3) > 0).sum()) if c2 else 0
    verifie(q.returncode == 0 and m.get('complet') and m.get('run') == '2026-12-16T00:00:00Z' and len(c2['bord']) == m['n'],
            f"partie ch2 : {m.get('n')} points, {nv} avec une valeur, {nw} avec une part non nulle ; {round(tp_)} s en tout, pickle {round(os.path.getsize(f'{W_}/parties/ch2/partie.pkl') / 1e6) if m else '-'} Mo")
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
