"""Essai hors ligne : neige vue par une partie des modèles seulement (critique de Raph du 18/12, Saint-Pierre-de-Chartreuse, dimanche 20 :
« incertaine : pluie ou neige selon les modèles (jusqu'à 4 cm) » alors que tous voyaient 10 à 16 mm et notre prévision de la pluie).
Vérifie fiab_v3 (minorité, partage vrai, poids, notre prévision, phrases avec les noms), modeles.par_modele (neige à l'altitude du village, neige
par moment) et collecte.ne_json (champ « ne » de m/<dép>.json).
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/neige_modeles_test.py"""
import os, sys, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import fiab_v3 as F
OK = []
def verifie(nom, c): OK.append(bool(c)); print(('  ok ' if c else '  ÉCHEC ') + nom)
NB = '\u00a0'
# poids de la température du mélange des jours au cœur de la zone d'ICON-CH2 (30 %) : IFS 21 %, ARPEGE 10,5 %, ICON 28 %, GFS 10,5 %, ICON-CH2 30 %
WJ = dict(IFS=.21, ARPEGE=.105, ICON=.28, GFS=.105, **{'ICON-CH2': .3})
def jour(noms, rs, cm, mom=None, w=None, nous=None, tx=None, tn=None):
    """Un point, des modèles (noms), pluie du jour rs (mm), neige du jour cm (cm), moment de la neige (0 nuit … 3 soir)."""
    M = []
    for i, (nm, r, c) in enumerate(zip(noms, rs, cm)):
        c4 = np.zeros((4, 1)); c4[mom if mom is not None else 3, 0] = c
        M.append(dict(r=np.array([r], 'f8'), tx=np.array([(tx or [5] * 9)[i]], 'f8'), tn=np.array([(tn or [1] * 9)[i]], 'f8'), cm=np.array([c], 'f8'),
                      cm4=c4, nom=nm, w=(w or WJ).get(nm, 1.)))
    o = F.brut_modeles(M, nous=None if nous is None else dict(cm=np.array([nous], 'f8'))); nv, s, p = F.evalue(o); return int(nv[0]), p[0]
N5 = ['IFS', 'ARPEGE', 'ICON', 'ICON-CH2', 'GFS']; R5 = (9.8, 11, 16, 12, 10)
print('Saint-Pierre-de-Chartreuse, dimanche 20 (eau : 9,8 à 16 mm pour les cinq modèles)')
n, p = jour(N5, R5, (0, 0, 0, 0, 4), mom=0, nous=0)
verifie(f'GFS seul voit 4 cm la nuit, notre prévision de la pluie : moyenne, la phrase nomme GFS ({p})', n == 1 and p == f'Neige possible la nuit selon GFS (jusqu’à 4{NB}cm), pluie pour les autres modèles.')
n, p = jour(N5, R5, (0, 0, 0, 0, 4), mom=3)
verifie(f'même cas, notre prévision inconnue : moyenne (la part pondérée de GFS, 10,5 %, décide) ({p})', n == 1 and 'le soir selon GFS' in p)
n, p = jour(N5, R5, (0, 0, 0, 0, 1.2), mom=0, nous=0)
verifie(f'GFS seul voit 1 cm : fiable, la neige reste dite ({p})', n == 0 and p.endswith(f'un peu de neige possible la nuit selon GFS (1{NB}cm).') and p.startswith('Pluie pour tous les modèles'))
n, p = jour(N5, R5, (0, 0, 0, 0, .6), nous=0)
verifie(f'GFS voit 0,6 cm : rien sur la neige ({p})', n == 0 and 'neige' not in p)
n, p = jour(N5, R5, (0, 0, 0, 0, 4), mom=0, nous=3)
verifie(f'GFS seul voit 4 cm mais notre prévision dit neige (3 cm) : incertaine, nous suivons la minorité ({p})', n == 2 and 'neige la nuit pour GFS' in p and 'pluie pour IFS, ARPEGE, ICON et ICON-CH2' in p)
n, p = jour(N5, R5, (5, 0, 0, 0, 4), mom=3, nous=0)
verifie(f'IFS et GFS (2 sur 5, mais 31,5 % du poids) : moyenne, les deux nommés ({p})', n == 1 and p == f'Neige possible le soir selon IFS et GFS (jusqu’à 5{NB}cm), pluie pour les autres modèles.')
n, p = jour(N5, R5, (5, 0, 0, 0, 4), mom=3, w={k: 1. for k in N5})
verifie(f'mêmes 2 sur 5 à poids égaux (40 %) : partage vrai, incertaine ({p})', n == 2 and p.startswith('Pluie ou neige selon les modèles : neige le soir pour IFS et GFS'))
n, p = jour(N5, R5, (5, 0, 0, 3, 4), mom=3)
verifie(f'IFS, ICON-CH2 et GFS (61,5 % du poids) : partage vrai, incertaine ({p})', n == 2 and 'pour IFS, ICON-CH2 et GFS' in p and 'pluie pour ARPEGE et ICON' in p)
print('Partage vrai et autres cas')
N4 = ['IFS', 'ICON', 'GFS', 'ICON-CH2']
n, p = jour(N4, (14, 15.5, 3.2, 14.4), (9, 4, 0, 0), mom=1)
verifie(f'Maîche, mardi 22 : IFS et ICON neige, GFS et ICON-CH2 pluie (55 % du poids) : incertaine ({p})', n == 2 and p == f'Pluie ou neige selon les modèles : neige le matin pour IFS et ICON (jusqu’à 9{NB}cm), pluie pour GFS et ICON-CH2.')
n, p = jour(N4, (14, 15.5, 3.2, 14.4), (2, 1.5, 0, 0), mom=1)
verifie(f'même partage, mais 1,5 à 2 cm seulement : moyenne (la neige compte peu) ({p})', n == 1)
n, p = jour(N5, R5, (6, 5, 7, 4, 0), mom=2, nous=5)
verifie(f'tous neige sauf GFS, notre prévision neige : moyenne, « pluie selon GFS » ({p})', n == 1 and p == f'Neige l’après-midi pour IFS, ARPEGE, ICON et ICON-CH2 (jusqu’à 7{NB}cm), pluie selon GFS.')
n, p = jour(N5, R5, (6, 5, 7, 4, 0), mom=2, nous=0)
verifie(f'même cas, notre prévision pluie (du côté de GFS) : incertaine ({p})', n == 2)
n, p = jour(['AROME', 'ARPEGE', 'ICON'], (8, 9, 8), (2, 10, 6), w=dict(AROME=.5, ARPEGE=.1, ICON=.4))
verifie(f'neige pour tous, 2 à 10 cm : inchangé, « hésitent entre 2 et 10 cm » ({p})', n >= 1 and 'entre 2 et 10' in p)
n, p = jour(['AROME', 'ARPEGE', 'ICON'], (8, 9, 8), (5, 6, 5), w=dict(AROME=.5, ARPEGE=.1, ICON=.4))
verifie(f'neige pour tous, 5 à 6 cm : fiable, « Neige pour tous » et non plus « Pluie pour tous » ({p})', n == 0 and p == f'Neige pour tous les modèles (5 à 6{NB}cm).')
n, p = jour(['AROME', 'ARPEGE', 'ICON'], (0, 6, 0), (0, 5, 0), w=dict(AROME=.5, ARPEGE=.1, ICON=.4))
verifie(f'un modèle voit 5 cm, les autres rien du tout (pas de pluie) : inchangé, incertaine par la quantité ({p})', n == 2 and 'pluie pour' not in p)
print('Fin de journée (fiab_v3.pire) : noms des modèles du mélange des jours')
def mods(noms, rs, cm):
    return [dict(r=np.array([r], 'f8'), tx=np.zeros(1), tn=np.zeros(1), cm=np.array([c], 'f8'), cm4=np.array([[0], [0], [0], [c]], 'f8'), nom=nm, w=WJ.get(nm, .3)) for nm, r, c in zip(noms, rs, cm)]
a = F.brut_modeles(mods(['AROME', 'ARPEGE', 'ICON'], (3, 3, 3), (0, 0, 0)))
b = F.brut_modeles(mods(['IFS', 'ARPEGE', 'ICON', 'GFS'], (6, 6, 7, 6), (5, 0, 0, 6)))
o = F.pire(a, b, 19); nv, s, p = F.evalue(o)
verifie(f'après 19 h, IFS et GFS neige (45 % du poids), ARPEGE et ICON pluie : incertaine, noms du mélange des jours ({p[0]})', nv[0] == 2 and p[0].startswith('Après 19\u00a0h, pluie ou neige selon les modèles : neige le soir pour IFS et GFS'))
o = F.compact(F.tranche(F.pire(a, b, 19), [0])); verifie('compact et tranche gardent les noms et les masques', o['noms'] == ['AROME', 'ARPEGE', 'ICON'] and o['nomsf'][0] == 'IFS' and int(o['qn'][0]) == 0b1001)
print('Collecte : modeles.par_modele (altitude du village), collecte.ne_json')
import modeles as MO, collecte as C
U = dt.timezone.utc; n = 3; RI = dt.datetime(2026, 12, 17, 12, tzinfo=U)
PAS = list(range(3, 145, 3)); TJ = [RI + dt.timedelta(hours=s) for s in PAS]; dts = np.diff([0] + PAS)
# lieu 0 : -0,5 °C au relief AROME (1 200 m), village à 900 m (+1,45 °C : mêlée au village sous un iso 0 de 1 500 m) ; lieu 1 : -0,5 °C, village
# au relief (neige) ; lieu 2 : +4 °C, pluie. GFS 2,5 °C plus froid que le mélange le 20/12 seulement ; pluie 3 mm par pas pour tous, le 20/12 de 18 à 24 h
loc = lambda T: T.astimezone(MO.ZoneInfo('Europe/Paris')) if hasattr(MO, 'ZoneInfo') else T
from zoneinfo import ZoneInfo
PZ = ZoneInfo('Europe/Paris')
def tm(T): return np.array([-.5, -.5, 4.]) + (0 if (T.astimezone(PZ) - dt.timedelta(hours=1.5)).date() == dt.date(2026, 12, 20) else 2.)
def pl(T): h = (T.astimezone(PZ) - dt.timedelta(hours=1.5)); return np.full(n, 3.) if h.date() == dt.date(2026, 12, 20) and h.hour >= 18 else np.zeros(n)
def tk(k, T): return tm(T) - (2.5 if k == 'gfs' and (T.astimezone(PZ) - dt.timedelta(hours=1.5)).date() == dt.date(2026, 12, 20) else 0.) + (.6 if k == 'arp' else 0.)
fin = {'ifs': 144, 'arp': 102, 'icon': 126, 'gfs': 144}
FJ = dict(T=TJ, t={k: [tk(k, T) if s <= fin[k] else None for T, s in zip(TJ, PAS)] for k in fin}, tm=[tm(T) for T in TJ],
          p={k: [pl(T) if s <= fin[k] else None for T, s in zip(TJ, PAS)] for k in fin}, pm=np.array([pl(T) for T in TJ]), dt=dts)
MO.ZA = np.array([1200., 900., 300.]); MO.ZV = np.array([900., 900., 300.])
# 18/12 (neige-iso0) : la neige de chaque modèle suit la règle du site (iso 0, limite pluie-neige) : iso 0 de notre prévision 1 500 m aux lieux 0 et 1
# (mêlée au village du lieu 0 à +1,45 °C), 2 000 m au lieu 2 ; GFS, sans iso 0 propre, le sien déplacé de son écart de température (-385 m)
FJ['z0b'] = np.array([[1500., 1500., 2000.]] * len(PAS)); FJ['h'] = np.full((len(PAS), n), 95.)
P = MO.par_modele(None, FJ, n)
D = '2026-12-20'; verifie(f'20/12 : mélange des jours, IFS, ARPEGE, ICON, GFS ({P["mods"][P["jours"].index(D)]})', P['mods'][P['jours'].index(D)] == ['ifs', 'arp', 'icon', 'gfs'])
ne = P['ne'].get((D, 'gfs')); verifie(f'neige de GFS le soir aux lieux 0 et 1, moins au lieu 0 (village 300 m plus bas que le relief, +1,95 °C), rien au lieu 2 ({None if ne is None else ne[3].round(1)})',
                                      ne is not None and ne[3, 1] > ne[3, 0] > 1 and ne[3, 2] == 0 and ne[:3].sum() == 0)
verifie('au lieu 0, ni IFS, ni ARPEGE, ni ICON ne voient de neige au village', all(P['ne'].get((D, k)) is None or P['ne'][(D, k)][3, 0] == 0 for k in ('ifs', 'arp', 'icon')))
nv, s, ph = F.evalue(P['f3'][D])
verifie(f'lieu 1 : tous voient la neige au village : pas de partage, « Neige pour tous » ({ph[1]})', 'pluie pour' not in ph[1] and ph[1].startswith('Neige pour tous'))
verifie(f'lieu 0 : au village, GFS seul voit la neige : moyenne ({ph[0]})', ph[0].startswith('Neige possible le soir selon GFS') and nv[0] == 1)
MO.ZV = None; P0 = MO.par_modele(None, FJ, n); nv0, s0, ph0 = F.evalue(P0['f3'][D])
verifie(f'sans altitude des villages (avant) : au lieu 0, tous voient la neige au relief AROME ({ph0[0]})', ph0[0].startswith('Neige pour tous') and float(P0['f3'][D]['cmmin'][0]) >= 1)
MO.ZV = np.array([900., 900., 300.]); P = MO.par_modele(None, FJ, n)
o = dict(jours=P['jours'], mods=P['mods']); C.ne_json(o, P, 0, n)
j = o['jours'].index(D); m = o['mods'][j].index('gfs')
verifie(f'ne_json : jour du 20/12, GFS, soir en dixièmes de cm par commune ({o["ne"][j][m][3]})', o['ne'][j][m][3][0] >= 10 and o['ne'][j][m][3][1] >= 40 and o['ne'][j][m][3][2] == 0)
verifie('ne_json : null les jours sans neige', all(o['ne'][k] is None for k, d in enumerate(o['jours']) if d != D))
o2 = dict(jours=P['jours'], mods=P['mods']); C.ne_json(o2, P, 2, 3); verifie('ne_json : département sans neige, pas de champ « ne »', 'ne' not in o2)
print(f'{len(OK) - sum(OK)} échec(s) sur {len(OK)}' if not all(OK) else f'tout est bon ({len(OK)}/{len(OK)})')
sys.exit(0 if all(OK) else 1)
