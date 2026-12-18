"""Essai hors ligne : neige de chaque modèle avec la même règle que notre prévision (iso 0, limite pluie-neige, part de neige du modèle lui-même).
Critique de Raph du 18/12 (Saint-Pierre-de-Chartreuse, 891 m, mardi 22) : « 20 mm de pluie et 7 cm de neige » pour notre prévision, aucune neige
pour IFS, ICON et ICON-CH2 (0 à 3 °C) ; « ce n'est pas que lié à la température, c'est surtout lié à l'iso 0 » ; puis « plusieurs modèles donnent
directement la part de neige : en isothermie, iso 0 à 1 600 m et neige à 800 m ».
1. règle seule (modeles.type_precip, borne_part, l7_modele) : cas synthétiques ;
2. modeles.par_modele : iso 0 propre (zr), repli sur l'écart de température, part de neige du modèle (sp, zm), notre prévision ;
3. modeles.melange de bout en bout (sources synthétiques) : les champs arrivent jusqu'à par_modele, rien n'échoue en silence.
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/neige_iso0_test.py"""
import os, sys, io, contextlib, tempfile, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO
OK = []
def verifie(nom, c): OK.append(bool(c)); print(('  ok ' if c else '  ÉCHEC ') + nom)
tp = lambda *a, **k: tuple(int(x) if np.ndim(x) == 0 and isinstance(x, (np.integer,)) else x for x in MO.type_precip(*a, **k))
def un(R, T, Z0, L7=np.nan, H=95, z=891, du=3, borne=None):
    ty, cm = MO.type_precip(R, T, Z0, L7, H, z, du, borne=borne); return int(ty), round(float(cm), 2)

print('1. Règle (même que le site : typeP, bandeF, l7J)')
ty, cm = un(9, 1.0, 1300)   # 3 mm/h : limite 1 300 - 375 = 925 m, mêlée jusqu'à 675 m
verifie(f'1 °C au village (891 m), iso 0 à 1 300 m, forte pluie : neige ou mêlée, pas de la pluie (type {ty})', ty in (1, 2))
ty, cm = un(9, 0.4, 1300)   # air froid au sol : limite abaissée là où l'air passe à +1 °C (891 - 92 m)
verifie(f'0,4 °C, iso 0 1 300 m : neige (air froid au sol) ({ty}, {cm} cm)', ty == 2 and cm > 6)
ty, cm = un(9, 3.0, 2000)
verifie(f'3 °C, iso 0 à 2 000 m : pluie ({ty})', ty == 0 and cm == 0)
ty, cm = un(6, -1.0, 1100)   # GFS froid au village, iso 0 propre 1 100 m
verifie(f'GFS froid (-1 °C), iso 0 1 100 m : neige ({ty}, {cm} cm)', ty == 2 and cm >= 4.9)
ty, cm = un(6, .5, np.nan, H=95); verifie(f'pas d\'iso 0, 0,5 °C : thermomètre mouillé (repli du site) -> neige ({ty})', ty == 2)
ty, cm = un(6, 2.5, np.nan, H=95); verifie(f'pas d\'iso 0, 2,5 °C : thermomètre mouillé -> pluie ({ty})', ty == 0)
ty, cm = un(6, 1.6, np.nan, H=95); tw = float(MO.tw_stull(1.6, 95))
verifie(f'pas d\'iso 0, 1,6 °C (thermomètre mouillé {tw:.2f}) : mêlée, 0 cm (la mêlée tient peu) ({ty}, {cm})', ty == 1 and cm == 0)
ty, cm = un(6, 1.0, 1300, L7=950)
verifie(f'l7 (profil IFS) de 950 m, iso 0 1 300 m : limite 950 m -> mêlée à 891 m ({ty})', ty == 1)
ty, cm = un(6, 1.0, 1700, L7=900)   # plancher : iso 0 - 500 m = 1 200 m
verifie(f'plancher : l7 900 m sous un iso 0 de 1 700 m relevé à 1 200 m -> pluie à 891 m ({ty})', ty == 0)
ty, cm = un(6, 1.0, 1000, L7=990)   # plafond : iso 0 - 150 m = 850 m
verifie(f'plafond : l7 990 m sous un iso 0 de 1 000 m ramené à 850 m -> neige à 891 m ({ty})', ty == 2)
ty, cm = un(6, 3.5, 800); verifie(f'garde-fou : pluie dès un thermomètre mouillé de 2,5 °C (3,5 °C, 95 %), même iso 0 bas ({ty})', ty == 0)
ty, cm = un(.02, -3, 800); verifie(f'pas d\'eau (< 0,05 mm) : -1 ({ty})', ty == -1)
# Saint-Pierre, mardi 22, notre prévision (données publiées, pas de 13 h : 6,4 mm, 0,7 °C, iso 0 1 040 m, l7 920 m) : neige, comme le site
ty, cm = un(6.39, .7, 1040, L7=920, H=98); verifie(f'Saint-Pierre 22/12 13 h (notre prévision) : neige, {cm} cm (le site : 4,1 cm)', ty == 2 and abs(cm - 4.1) < .15)
print('   part de neige du modèle (borne_part) : bande du site, 30 % à hi - 250 m, 70 % à hi')
b0, b1 = MO.borne_part(np.array([1., .7, .5, 0., np.nan]), 1000.)
verifie(f'100 % à 1 000 m : limite au plus 812 m ; 70 % : 1 000 m ; 50 % : 1 125 m ; 0 % : au moins 1 437 m ; inconnue : rien ({b0.tolist()}, {b1.tolist()})',
        np.allclose(b1[:4], [812.5, 1000, 1125, np.inf]) and np.allclose(b0[:4], [-np.inf, 1000, 1125, 1437.5]) and np.isinf(b0[4]) and np.isinf(b1[4]))
ty, cm = un(6, 1.0, 1650, H=95)
ty2, cm2 = un(6, 1.0, 1650, H=95, borne=MO.borne_part(1., 950.))
verifie(f'isothermie : iso 0 1 650 m, 1 °C à 891 m -> pluie par l\'iso 0 ({ty}) ; le modèle voit 100 % de neige à 950 m -> neige ({ty2}, {cm2} cm)', ty == 0 and ty2 == 2)
ty3, _ = un(6, 1.0, 1650, H=95, borne=MO.borne_part(1., 1300.))
verifie(f'même cas, 100 % de neige mais à 1 300 m (400 m au-dessus du village) : au plus mêlée, pas de neige assurée ({ty3})', ty3 in (0, 1))
ty4, _ = un(6, 1.0, 1100, L7=1000, H=95, borne=MO.borne_part(0., 800.))
verifie(f'iso 0 1 100 m mais le modèle voit 0 % de neige à 800 m : mêlée au plus bas à 988 m -> pluie à 891 m ({ty4})', ty4 == 0)
ty5, _ = un(6, 1.0, np.nan, H=60, borne=MO.borne_part(.85, 900.))
verifie(f'sans iso 0 : 85 % de neige à 900 m -> limite 806 m, neige à 891 m ({ty5})', ty5 == 2)
L = MO.l7_modele(1000., -100., 9., 3., 3.); L0 = MO.l7_modele(1000., 0., 3., 3., 3.)
verifie(f'l7 d\'un modèle : iso 0 100 m plus bas et pluie 3 fois plus forte -> {L:.0f} m ; même pluie, même iso 0 -> la nôtre ({L0:.0f} m)', L < 900 and L0 == 1000.)

print('2. par_modele : iso 0 propre, repli, part de neige, notre prévision')
U = dt.timezone.utc; n = 4; RI = dt.datetime(2026, 12, 18, tzinfo=U)
PAS = list(range(3, 145, 3)); TJ = [RI + dt.timedelta(hours=s) for s in PAS]; dts = np.diff([0] + PAS)
from zoneinfo import ZoneInfo
PZ = ZoneInfo('Europe/Paris'); jour = lambda T, d=1.5: (T.astimezone(PZ) - dt.timedelta(hours=d)).date() == dt.date(2026, 12, 22)
# points : 0 et 1 au village 891 m (relief AROME 891 m), 2 plaine 300 m ; pluie 6 mm par pas le 22/12 de 10 à 19 h pour tous ; notre prévision 1 °C
def pl(T): h = T.astimezone(PZ) - dt.timedelta(hours=1.5); return np.full(n, 6.) if h.date() == dt.date(2026, 12, 22) and 10 <= h.hour < 19 else np.zeros(n)
tm = lambda T: np.array([1., 1., 3., 1.])
dT = dict(ifs=0., arp=0., icon=0., gfs=-1.5, ch2=1.)
FJ = dict(T=TJ, pas=list(PAS), t={k: [tm(T) + (dT[k] if jour(T, 3) else 0) for T in TJ] for k in dT}, tm=[tm(T) for T in TJ],
          p={k: [pl(T) for T in TJ] for k in dT}, pm=np.array([pl(T) for T in TJ]), dt=dts)
Z = np.array([[1300., 1300., 2000., 1300.]] * len(PAS)); FJ.update(tf=np.array([tm(T) for T in TJ]), z0b=Z, l7=np.full(Z.shape, np.nan), h=np.full(Z.shape, 95.))
# iso 0 propre : IFS = la référence ; ICON 300 m plus bas au point 0 ; GFS : pas d'iso 0 (repli : -1,5 °C -> -231 m)
FJ['zref'] = list(Z); FJ['zr'] = {'ifs': list(Z), 'icon': list(Z + np.array([-300., 0, 0, 0]))}
# part de neige du modèle : ARPEGE voit 100 % de neige à 900 m au point 3 (isothermie), rien ailleurs (pas de champ = pas de borne)
FJ['sp'] = {'arp': [np.array([np.nan, np.nan, np.nan, 1.]) * pl(T) for T in TJ]}; FJ['zm'] = {'arp': np.array([np.nan, np.nan, np.nan, 900.])}
MO.ZA = np.array([891., 891., 300., 891.]); MO.ZV = np.array([891., 891., 300., 891.])
P = MO.par_modele(None, FJ, n); D = '2026-12-22'
ne = lambda k: P['ne'].get((D, k)); me = lambda k: P['me'].get((D, k)); s4 = lambda X, i: None if X is None else round(float(np.nansum(X[:, i])), 1)
verifie(f'notre prévision (1 °C, iso 0 1 300 m, 2 mm/h) : mêlée au village ; IFS identique : rien en cm, même mêlée ({s4(ne("ifs"), 0)} cm, {s4(me("ifs"), 0)} mm mêlée)',
        (ne('ifs') is None or s4(ne('ifs'), 0) == 0) and s4(me('ifs'), 0) == 18.)
verifie(f'ICON, iso 0 propre 300 m plus bas au point 0 : neige ({s4(ne("icon"), 0)} cm) ; point 1 (iso 0 comme nous) : mêlée ({s4(ne("icon"), 1)} cm)', s4(ne('icon'), 0) > 10 and s4(ne('icon'), 1) == 0)
verifie(f'GFS sans iso 0 propre, 1,5 °C plus froid : iso 0 déplacé de -231 m et -0,5 °C au village -> neige ({s4(ne("gfs"), 0)} cm)', s4(ne('gfs'), 0) > 10)
verifie(f'ICON-CH2 1 °C plus chaud (iso 0 +154 m) : pluie ou mêlée, pas de neige ({s4(ne("ch2"), 0) if ne("ch2") is not None else 0} cm)', ne('ch2') is None or s4(ne('ch2'), 0) == 0)
verifie(f'plaine (300 m, 3 °C, iso 0 2 000 m) : aucun modèle ne voit de neige', all(X is None or s4(X, 2) == 0 for X in (ne(k) for k in dT)))
verifie(f'isothermie (point 3) : ARPEGE voit 100 % de neige à 900 m -> neige à 891 m ({s4(ne("arp"), 3)} cm) ; IFS (iso 0 seul) : mêlée ({s4(ne("ifs"), 3) if ne("ifs") is not None else 0} cm)',
        s4(ne('arp'), 3) > 10 and (ne('ifs') is None or s4(ne('ifs'), 3) == 0))
f3 = P['f3'][D]; import fiab_v3 as F3; nv, s, ph = F3.evalue(f3)
verifie(f'fiabilité v3, point 0 : neige pour ICON et GFS, mêlée pour IFS, ARPEGE, ICON-CH2 -> la phrase dit « mêlées », pas « pluie » pour eux ({ph[0]})', 'mêlées pour' in ph[0] and 'pluie pour IFS' not in ph[0])
verifie(f'fiabilité v3, plaine : pluie pour tous, fiable ({ph[2]})', nv[2] == 0 and ph[2].startswith('Pluie pour tous'))
import collecte as C
o = dict(jours=P['jours'], mods=P['mods']); C.ne_json(o, P, 0, n); j = o['jours'].index(D); m = o['mods'][j].index('icon')
verifie(f'ne_json : ICON, 22/12 (5e jour : neige du jour seule) en dixièmes de cm ({o["ne"][j][m][0]}) ; champ « me » écrit (mêlée en dixièmes de mm)', o['ne'][j][m][0][0] > 50 and 'me' in o and o['me'][j] is not None)

o2 = dict(jours=P['jours'], mods=P['mods']); C.ne_json(o2, P, 0, n); j2 = o2['jours'].index(D); m2 = o2['mods'][j2].index('icon')
ew = P['v'][(D, 'icon')][2:6, 0].sum(); nw_ = o2['nw'][j2][m2][0][0] / 10; me_ = (o2['me'][j2][m2][0][0] / 10) if o2.get('me') and o2['me'][j2] and o2['me'][j2][m2] else 0
verifie(f'nw (eau tombée en neige, fenêtre Scénarios) : ICON point 0 : neige {nw_} mm + mêlée {me_} mm <= eau {ew:.1f} mm ; cm / eau de neige = table CMM ({o2["ne"][j2][m2][0][0] / 10} cm)',
        'nw' in o2 and 0 < nw_ <= ew + .05 and abs(o2['ne'][j2][m2][0][0] / 10 - nw_ * float(MO.CMM(1.0 - 1.5 * 0))) < 1.5)
print('3. Mélange de bout en bout (sources synthétiques) : les champs arrivent jusqu\'à par_modele')
RIs = '2026-12-18T00:00:00Z'; R0s = '2026-12-18T06:00:00Z'; RIx = MO.heure(RIs)
pas = list(range(3, 145, 3)) + list(range(150, 241, 6)); n = 3; LA = np.array([45.34, 45.2, 45.1]); LO = np.array([5.82, 5.7, 5.6])
PLUIE_T = [RIx + dt.timedelta(hours=h) for h in range(81, 91)]   # 21/12 10 h - 19 h (Paris) : ARPEGE va jusqu'à 102 h
def source(run, heures, dTm, z0=None, sn=None, fz=None, oro=None):
    t, tpc, c, snc, s_ = {}, {}, np.zeros(n), np.zeros(n), {}
    for hh in heures:
        T = run + dt.timedelta(hours=hh)
        if T in PLUIE_T or any(abs((T - x).total_seconds()) < 1800 for x in PLUIE_T): c = c + 2.; snc = snc + 2. * (sn if sn is not None else 0)
        t[hh] = np.array([1., 3., 1.]) + dTm; tpc[hh] = c.copy(); s_[hh] = snc.copy()
    o = dict(run=run, oro=np.array([891., 300., 891.]) if oro is None else oro, h=list(heures), t=t, tp=tpc, w={hh: np.full(n, 10.) for hh in heures}, g={hh: np.full(n, 20.) for hh in heures})
    if z0 is not None: o['z0'] = {hh: np.asarray(z0, 'f4') for hh in heures if hh >= 24}
    if sn is not None: o['sn'] = s_
    if fz is not None: o['fz'] = {hh: np.asarray(fz, 'f4') for hh in heures}
    return o
def jours_ifs():
    c = np.zeros(n); sf = np.zeros(n); tpl, sfl = [], []
    for s_ in pas:
        T = RIx + dt.timedelta(hours=s_)
        if any(0 < (T - x).total_seconds() <= 3 * 3600 for x in PLUIE_T[::3]): c = c + 6.
        tpl.append(c.copy()); sfl.append(sf.copy())
    t = np.array([[[1., 3., 1.][i] for s_ in pas] for i in range(n)])
    Zv = np.array([[1300., 2000., 1650.][i] for s_ in pas] for i in range(n)) if False else np.array([[[1300., 2000., 1650.][i]] * len(pas) for i in range(n)])
    return dict(run=RIs, pas=list(pas), t=t.tolist(), tp=np.array(tpl).T.tolist(), w=np.full((n, len(pas)), 10.).tolist(), g=np.full((n, len(pas)), 20.).tolist(),
                c=np.full((n, len(pas)), 80.).tolist(), z0=Zv.tolist(), z0v=Zv.tolist(), h=np.full((n, len(pas)), 95.).tolist(), sf=np.array(sfl).T.tolist())
S = {k: [np.zeros(n, 'f4') for _ in range(2)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}; jours = jours_ifs()
info = dict(za=np.array([891., 300., 891.]), arp=source(RIx, range(1, 103), 0., sn=np.array([0., 0., 1.]), oro=np.array([891., 300., 900.])),
            icon=source(RIx, range(1, 121), 0., z0=[1000., 2000., 1650.], sn=np.array([0., 0., 0.])), gfs=source(RIx, range(3, 241, 3), -1.5, z0=[1300., 2000., 1650.], fz=[np.nan, 0., np.nan]),
            gefs=None, gsp=None, zi=np.array([891., 300., 891.]), ens=None, ch2=None)
MO.ZV = np.array([891., 300., 891.]); vieux = {k: os.environ.get(k) for k in ('CORR_EXTREMES', 'GLISSE_ENS', 'ICH2')}; os.environ.update(CORR_EXTREMES='0', GLISSE_ENS='0', ICH2='0')
d0 = os.getcwd(); os.chdir(tempfile.mkdtemp()); os.makedirs('sortie', exist_ok=True)
try:
    with contextlib.redirect_stdout(io.StringIO()) as out: MO.melange(R0s, 2, S, jours, LA, LO, info=info)
finally:
    os.chdir(d0)
    for k, v in vieux.items():
        if v is None: os.environ.pop(k, None)
        else: os.environ[k] = v
log = out.getvalue(); P = MO.PARMOD
verifie('pas d\'erreur « indisponible » pour le détail par modèle ni pour l\'iso 0 / la limite affichées', P is not None and 'par modèle indisponible' not in log and 'affichées indisponibles' not in log and 'fiabilité v3 indisponible' not in log)
verifie(f'« sf » d\'IFS retiré des jours (jamais publié) : {"sf" in jours}', 'sf' not in jours)
print('   ', [l for l in log.splitlines() if 'par modèle' in l or 'neige des modèles' in l][:3])
D = '2026-12-21'
if P and D in P['jours']:
    ne = lambda k: P['ne'].get((D, k)); s4 = lambda X, i: None if X is None else round(float(np.nansum(X[:, i])), 1)
    eau = lambda k, i: round(float(np.nansum(P['v'][(D, k)][2:6, i])), 1) if (D, k) in P['v'] else 0
    verifie(f'21/12 : IFS, ARPEGE, ICON, GFS voient l\'eau ({P["mods"][P["jours"].index(D)]} ; {[eau(k, 0) for k in ("ifs", "arp", "icon", "gfs")]} mm au point 0)',
            all(eau(k, 0) >= 5 for k in ('ifs', 'arp', 'icon', 'gfs')))
    verifie(f'ICON (iso 0 propre 1 000 m, part de neige 0 % à 891 m) : pas de neige au point 0 — sa propre part passe avant son iso 0 ({s4(ne("icon"), 0)})', ne('icon') is None or s4(ne('icon'), 0) == 0)
    verifie(f'ARPEGE (100 % de neige à 900 m, iso 0 1 650 m) au point 2 : neige ({s4(ne("arp"), 2)} cm)', ne('arp') is not None and s4(ne('arp'), 2) > 5)
    verifie(f'IFS (sf = 0 : 0 % de neige à 891 m) : pas de neige ({s4(ne("ifs"), 0) if ne("ifs") is not None else 0})', ne('ifs') is None or float(np.nansum(ne('ifs'))) == 0)
    verifie(f'GFS (pas de part gelée au point 0, iso 0 propre = le nôtre, 1,5 °C plus froid À TOUTES LES HEURES : écart constant retiré) : comme nous, mêlée, pas de neige ({s4(ne("gfs"), 0) if ne("gfs") is not None else 0})', ne('gfs') is None or s4(ne('gfs'), 0) == 0)
    verifie(f'GFS (part gelée 0 % en plaine) : pas de neige au point 1 ({s4(ne("gfs"), 1) if ne("gfs") is not None else 0})', ne('gfs') is None or s4(ne('gfs'), 1) == 0)
else: verifie(f'22/12 dans les jours du détail par modèle ({P and P["jours"]})', False)
print('4. Jours heure par heure (AROME, ARPEGE, ICON) : iso 0 d\'AROME, neige d\'AROME lui-même')
NH = 48; TS = [MO.heure(R0s) + dt.timedelta(hours=i + 1) for i in range(NH)]
pluie_h = lambda T: 2. if T.astimezone(PZ).date() == dt.date(2026, 12, 19) and 10 <= (T - dt.timedelta(hours=1)).astimezone(PZ).hour < 16 else 0.
S = {k: [np.zeros(n, 'f4') for _ in range(NH)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}
for i, T in enumerate(TS):
    S['t'][i] = np.array([1., 3., 1.], 'f4'); S['r'][i] = np.full(n, pluie_h(T), 'f4'); S['n'][i] = S['r'][i] * np.array([1., 0., 0.], 'f4')   # AROME : neige au point 0 seulement
S['z0'] = [np.array([1300., 2000., 1300.], 'f4') for _ in range(NH)]; S['h'] = [np.full(n, 95., 'f4') for _ in range(NH)]
PLUIE_T = [T for T in TS if pluie_h(T) > 0]; jours = jours_ifs()
info['arp'] = source(RIx, range(1, 103), 0., sn=np.array([0., 0., 0.])); info['icon'] = source(RIx, range(1, 121), 0., z0=[1300., 2000., 1300.])
vieux = {k: os.environ.get(k) for k in ('CORR_EXTREMES', 'GLISSE_ENS', 'ICH2')}; os.environ.update(CORR_EXTREMES='0', GLISSE_ENS='0', ICH2='0')
d0 = os.getcwd(); os.chdir(tempfile.mkdtemp()); os.makedirs('sortie', exist_ok=True)
try:
    with contextlib.redirect_stdout(io.StringIO()) as out: MO.melange(R0s, NH, S, jours, LA, LO, info=info)
finally:
    os.chdir(d0)
    for k, v in vieux.items():
        if v is None: os.environ.pop(k, None)
        else: os.environ[k] = v
log = out.getvalue(); P = MO.PARMOD; D = '2026-12-19'
verifie(f'19/12 jour heure par heure ({P and list(zip(P["jours"], P["mode"]))[:2]})', P is not None and D in P['jours'] and P['mode'][P['jours'].index(D)] == 'h')
if P is not None and D in P['jours']:
    ne = lambda k: P['ne'].get((D, k)); me = lambda k: P['me'].get((D, k)); s4 = lambda X, i: 0 if X is None else round(float(np.nansum(X[:, i])), 1)
    verifie(f'AROME (100 % de neige à 891 m, son relief) : neige au point 0 ({s4(ne("aro"), 0)} cm) ; ICON (iso 0 1 300 m, 1 °C, sans neige propre) : mêlée ({s4(ne("icon"), 0)} cm, {s4(me("icon"), 0)} mm)',
            s4(ne('aro'), 0) > 5 and s4(ne('icon'), 0) == 0 and s4(me('icon'), 0) > 5)
    verifie(f'ARPEGE (0 % de neige à son relief 891 m) : pluie, ni neige ni mêlée ({s4(ne("arp"), 0)} cm, {s4(me("arp"), 0)} mm)', s4(ne('arp'), 0) == 0 and s4(me('arp'), 0) == 0)
    verifie('aucune erreur « indisponible » pour le détail par modèle', 'par modèle indisponible' not in log and 'fiabilité v3 indisponible' not in log and 'affichées indisponibles' not in log)
print('5. Même règle que le site (app.js : l7J, bandeF, bornP, typeP), cas tirés au hasard, avec et sans bornes de parts de neige')
import json, subprocess, shutil
rg = np.random.default_rng(1); N = 4000; cas = []
for i in range(N):
    R = float(np.round(rg.uniform(.1, 15), 1)); T = float(np.round(rg.uniform(-3, 4), 1)); Z0 = None if rg.random() < .08 else float(rg.uniform(300, 2200))
    L7 = None if rg.random() < .4 else float(rg.uniform(200, 2000)); H = None if rg.random() < .1 else float(rg.uniform(50, 100)); z = None if rg.random() < .05 else float(rg.uniform(150, 2000))
    du = float(rg.choice([3., 6.])); lb = lh = None
    if rg.random() < .6:
        fr = float(rg.choice([0., 1., rg.uniform(0, 1)])); zm = float(rg.uniform(100, 2200)); b0, b1 = MO.borne_part(fr, zm, z if z is not None else np.nan)
        lb = None if not np.isfinite(b0) else float(b0); lh = None if not np.isfinite(b1) else float(b1)
    nan = lambda v: np.nan if v is None else v
    ty, _ = MO.type_precip(R, T, nan(Z0), nan(L7), nan(H), nan(z), du, borne=(nan(lb), nan(lh)))
    cas.append([R, T, Z0, L7, H, z, du, lb, lh, int(ty)])
fj = os.path.join(tempfile.mkdtemp(), 'cas.json'); json.dump(cas, open(fj, 'w'))
if shutil.which('node'):
    r = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'neige_parts_site_test.js'), fj], capture_output=True, text=True)
    verifie(f'{N} cas : même type au site et à la collecte ({(r.stdout or r.stderr).strip()[:300]})', r.returncode == 0)
else: print('   (node absent : comparaison au site sautée)')

print('6. Notre prévision des jours en isothermie (iso 0 1 650 m, modèles à 100 % de neige à leur relief de 800 m) : neige à 800 m, pluie à 300 m')
n = 3; LA = np.array([45.34, 45.2, 45.5]); LO = np.array([5.82, 5.7, 6.05]); ZVi = np.array([800., 300., 290.])
PLUIE_T = [RIx + dt.timedelta(hours=h) for h in range(81, 91)]
def source2(run, heures, oro):
    o = source(run, heures, 0., sn=np.array([1., 1., 1.]), oro=oro); o['t'] = {h: np.array([1., 3., 3.]) for h in o['t']}; return o
def jours_iso():
    J_ = jours_ifs(); J_['t'] = np.array([[[1., 3., 3.][i]] * len(pas) for i in range(n)]).tolist(); J_['z0'] = J_['z0v'] = np.full((n, len(pas)), 1650.).tolist()
    J_['sf'] = J_['tp']; return J_   # IFS : toute son eau en neige
M8 = np.array([800., 800., 800.])   # maille des modèles à 800 m partout, même au-dessus de Montmélian (290 m)
info = dict(za=ZVi.copy(), arp=source2(RIx, range(1, 103), M8), icon=dict(source2(RIx, range(1, 121), M8), z0={h: np.full(n, 1650., 'f4') for h in range(24, 121)}),
            gfs=dict(source2(RIx, range(3, 241, 3), M8), fz={h: np.ones(n, 'f4') for h in range(3, 241, 3)}, z0={h: np.full(n, 1650., 'f4') for h in range(3, 241, 3)}),
            gefs=None, gsp=None, zi=M8.copy(), ens=None, ch2=None)
S = {k: [np.zeros(n, 'f4') for _ in range(2)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}; jours = jours_iso(); MO.ZV = ZVi.copy()
vieux = {k: os.environ.get(k) for k in ('CORR_EXTREMES', 'GLISSE_ENS', 'ICH2')}; os.environ.update(CORR_EXTREMES='0', GLISSE_ENS='0', ICH2='0')
d0 = os.getcwd(); os.chdir(tempfile.mkdtemp()); os.makedirs('sortie', exist_ok=True)
try:
    with contextlib.redirect_stdout(io.StringIO()) as out: MO.melange(R0s, 2, S, jours, LA, LO, info=info)
finally:
    os.chdir(d0)
    for k, v in vieux.items():
        if v is None: os.environ.pop(k, None)
        else: os.environ[k] = v
log = out.getvalue(); P = MO.PARMOD; D = '2026-12-21'
print('   ', [l for l in log.splitlines() if 'bornes tirées' in l or 'parts de neige' in l][:2])
LH = np.array([[np.nan if x is None else x for x in r] for r in jours.get('lh', [[None]] * n)], 'f8')
with np.errstate(all='ignore'): lhm = np.array([np.nanmin(r) if np.isfinite(r).any() else np.nan for r in LH])
verifie(f'bornes publiées (lh, au plus) : {lhm.round().tolist()} m : 100 % à 800 m -> 612 m à 800 et 300 m ; rien à Montmélian (290 m, 510 m sous la maille : garde-fou de 500 m)',
        'lh' in jours and np.allclose(lhm[:2], 612.5, atol=1) and np.isnan(lhm[2]))
# notre prévision : règle du site sur les jours publiés (type_precip, état au début du pas)
J_ = {k: np.array([[np.nan if x is None else x for x in r] for r in jours[k]], 'f8') for k in ('t', 'tp', 'z0', 'l7', 'h', 'lb', 'lh') if jours.get(k)}
rp = np.diff(J_['tp'], axis=1); du_ = np.diff(np.array(jours['pas'], 'f8'))[None]
tyN, cmN = MO.type_precip(rp, J_['t'][:, :-1] + .0065 * 0, J_['z0'][:, :-1], J_.get('l7', np.full(rp.shape, np.nan))[:, :-1] if 'l7' in J_ else np.nan, J_['h'][:, :-1], ZVi[:, None], du_,
                          borne=(J_['lb'][:, :-1], J_['lh'][:, :-1]))
cmj = np.nansum(cmN, 1); tyw = [sorted(set(int(x) for x in r if x >= 0)) for r in tyN]
verifie(f'notre prévision : neige au village de 800 m ({cmj[0]:.1f} cm, types {tyw[0]}), pluie à 300 m ({tyw[1]}) et à Montmélian, 290 m, sous une maille à 800 m ({tyw[2]})',
        cmj[0] > 5 and tyw[1] == [0] and tyw[2] == [0])
if P and D in P['jours']:
    cn = P['f3'][D]['cmnous'] if 'cmnous' in P['f3'][D] else None; ne = lambda k: P['ne'].get((D, k)); s4 = lambda X, i: 0 if X is None else round(float(np.nansum(X[:, i])), 1)
    verifie(f'fenêtre Scénarios : chaque modèle voit la neige à 800 m ({[s4(ne(k), 0) for k in ("ifs", "arp", "icon", "gfs")]} cm), aucun à 300 et 290 m ({[s4(ne(k), 1) + s4(ne(k), 2) for k in ("ifs", "arp", "icon", "gfs")]})',
            all(s4(ne(k), 0) > 3 for k in ('ifs', 'arp', 'icon', 'gfs')) and all(s4(ne(k), 1) + s4(ne(k), 2) == 0 for k in ('ifs', 'arp', 'icon', 'gfs')))
    verifie(f'même neige pour notre prévision dans la fiabilité v3 (cmnous {None if cn is None else np.round(cn, 1).tolist()})', cn is not None and cn[0] > 5 and cn[1] == 0 and cn[2] == 0)
    nv, _, ph = __import__('fiab_v3').evalue(P['f3'][D]); verifie(f'fiabilité v3 à 800 m : neige pour tous, pas « incertaine » ({ph[0]})', nv[0] < 2 and ph[0].startswith('Neige pour tous'))
else: verifie('21/12 dans le détail par modèle', False)
print(f'{len(OK) - sum(OK)} échec(s) sur {len(OK)}' if not all(OK) else f'tout est bon ({len(OK)}/{len(OK)})')
sys.exit(0 if all(OK) else 1)
