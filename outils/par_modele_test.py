"""Essai hors ligne de modeles.par_modele et collecte.par_modele_json (fichiers m/<dép>.json de la fenêtre « Scénarios », aperçu ?scen=v2).
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/par_modele_test.py
Cas fabriqué : 3 lieux, run AROME du 17/12 09 h (51 h), jours IFS du 17/12 00 h au pas de 3 h. Vérifie : jours « heure par heure » (>= 18 h d'AROME)
et jours du mélange, modèles retenus, écarts au mélange, pluie par moment, fiabilité, médiane GEFS au-delà de J+4, encodage et poids."""
import os, sys, json, gzip, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO, collecte as C, fiab_aro as FA
U = dt.timezone.utc; n = 3; R0 = dt.datetime(2026, 12, 17, 9, tzinfo=U); RI = dt.datetime(2026, 12, 17, tzinfo=U)
TS = [R0 + dt.timedelta(hours=i + 1) for i in range(51)]
base = np.array([2., 5., -3.]); tj = lambda T: base + 4 * np.sin((T.hour - 9) / 24 * 2 * np.pi)
# pluie : AROME le soir du 18 (heures locales 19-22) au lieu 0 ; ARPEGE pareil, plus fort ; ICON aussi l'après-midi ; lieu 1 sec ; lieu 2 : AROME sec, ICON pluvieux
def pl(T, k):
    h = (T + dt.timedelta(hours=1)); v = np.zeros(n)
    if h.date() == dt.date(2026, 12, 18):
        if 19 <= h.hour - 1 < 23: v[0] = {'aro': .3, 'arp': .5, 'icon': .6}[k]
        if k == 'icon' and 13 <= h.hour - 1 < 15: v[0] += .35; v[2] = 1.
    return v
FH = dict(T=TS, t={k: [tj(T) + d for T in TS] for k, d in (('aro', 0.), ('arp', 1.), ('icon', -.5))}, tm=[tj(T) + .1 for T in TS],
          p={k: np.array([pl(T, k) for T in TS]) for k in ('aro', 'arp', 'icon')}, pm=np.array([pl(T, 'aro') * 1.5 for T in TS]), dt=1,
          g={k: [np.full(n, v + (25. if (T + dt.timedelta(hours=1)).hour == 19 else 0.)) for T in TS] for k, v in (('aro', 30.), ('arp', 35.), ('icon', 40.))},
          c={k: [np.full(n, v) for T in TS] for k, v in (('aro', 90.), ('arp', 100.), ('icon', 62.))})
PAS = list(range(3, 145, 3)) + list(range(150, 241, 6)); TJ = [RI + dt.timedelta(hours=s) for s in PAS]
dts = np.diff([0] + PAS)
fin = {'ifs': 240, 'arp': 96 + 6, 'icon': 120 + 6, 'gfs': 240}
FJ = dict(T=TJ, t={k: [tj(T) if s <= fin[k] else None for T, s in zip(TJ, PAS)] for k in fin}, tm=[tj(T) for T in TJ],
          p={k: [np.full(n, .2 * d / 3) if s <= fin[k] else None for d, s in zip(dts, PAS)] for k in fin}, pm=np.array([np.full(n, .2 * d / 3) for d in dts]), dt=dts)
dates = [(RI + dt.timedelta(days=k)).date().isoformat() for k in range(10)]
W3 = [list(MO.poids_ens3(k)) for k in range(10)]
glis = dict(dates=dates, w=[max(w) for w in W3], w3=W3, tx=np.full((10, n), 9.), tn=np.full((10, n), 1.), rr=np.full((10, n), 4.))
P = MO.par_modele(FH, FJ, n, glis)
ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m)
j18 = P['jours'].index('2026-12-18'); verifie(P['mode'][j18] == 'h' and P['mods'][j18] == ['aro', 'arp', 'icon'], f"18/12 heure par heure avec AROME, ARPEGE, ICON : {P['mode'][j18]} {P['mods'][j18]}")
verifie(P['mode'][P['jours'].index('2026-12-19')] == 'j', '19/12 (13 h d\'AROME seulement) : mélange des jours')
V = P['v'][('2026-12-18', 'aro')]; verifie(abs(V[5, 0] - 1.2) < 1e-4 and V[2:5, 0].sum() < 1e-6, f'AROME, lieu 0 : 1,2 mm le soir seulement ({V[2:, 0].round(2)})')
V = P['v'][('2026-12-18', 'icon')]; verifie(abs(V[4, 0] - .7) < 1e-4 and abs(V[5, 0] - 2.4) < 1e-4, f'ICON, lieu 0 : 0,7 mm l\'après-midi et 2,4 le soir ({V[2:, 0].round(2)})')
verifie(abs(P['v'][('2026-12-18', 'arp')][0, 0]) < .3, 'écart constant d\'ARPEGE (+1 °C partout) retiré du maxi')
F = P['fi']['2026-12-18']; verifie(F[1].tolist() == [3, 0, 1], f'modèles voyant 1 mm : {F[1].tolist()}')
verifie(F[0][1] > F[0][2] and F[0][1] > F[0][0], f'fiabilité : lieu sec partout ({F[0][1]:.0f}) > lieu à pile ou face ({F[0][2]:.0f}) et lieu aux heures discordantes ({F[0][0]:.0f})')
j22 = P['jours'].index('2026-12-22'); verifie('ens' in P['mods'][j22] and P['ens'][j22] == [round(x, 2) for x in W3[5]], f"22/12 (J+5) : médiane GEFS avec ses poids {P['ens'][j22]}")
verifie('ens' not in P['mods'][P['jours'].index('2026-12-21')], '21/12 (J+4) : pas de médiane GEFS')
verifie('arp' not in P['mods'][P['jours'].index('2026-12-22')], 'ARPEGE absent au-delà de sa portée')
o = C.par_modele_json(P, 0, n, R0.strftime('%Y-%m-%dT%H:00:00Z'), RI.strftime('%Y-%m-%dT%H:00:00Z'))
verifie(o['jours'][0] == '2026-12-18', 'le fichier commence au lendemain du run')
i18 = o['jours'].index('2026-12-18'); x = o['x'][i18][o['mods'][i18].index('aro')]; verifie(x[5] == [12, 0, 0] and len(x) == 7 and x[6] == [55, 55, 55], f'encodage : soir d\'AROME en dixièmes de mm {x[5]}, rafale du jour {x[6]}')
i5 = 4; verifie(all(len(c[3]) == 0 for c in o['x'][i5]), 'à partir du 5e jour : pluie du jour seule')
h = C.par_modele_h3_json(P, 0, n, R0.strftime('%Y-%m-%dT%H:00:00Z'), RI.strftime('%Y-%m-%dT%H:00:00Z'), o['jours'])
verifie(h and h['jours'] == ['2026-12-18'] and h['mods'][0] == ['aro', 'arp', 'icon'], f"détail de 3 h : jours heure par heure seulement {h and h['jours']}")
A3 = h['h3'][0][0]; verifie([A3[0][q][0] for q in range(8)] == [0, 0, 0, 0, 0, 0, 6, 6], f"pluie d'AROME par pas de 3 h, lieu 0 (dixièmes) : {[A3[0][q][0] for q in range(8)]}")
verifie(max(A3[2][q][0] for q in range(8)) == 55 and A3[2][0][0] == 30, f"rafales d'AROME par pas : {[A3[2][q][0] for q in range(8)]}")
verifie(h['h3'][0][2][3][3][0] == 6 and h['h3'][0][1][3][3][0] == 10, 'nuages en dizaines de % (ICON 62 % -> 6, ARPEGE 100 % -> 10)')
verifie(all(v is not None and abs(v) <= 3 for v in h['h3'][0][1][1][4]), f"écart de température d'ARPEGE au mélange (demi-degrés, écart constant retiré) : {h['h3'][0][1][1][4]}")
bh = json.dumps(h, separators=(',', ':')).encode(); print('  détail de 3 h pour 3 lieux :', len(bh), 'octets,', len(gzip.compress(bh)), 'compressés')
b = json.dumps(o, separators=(',', ':')).encode(); print('  poids pour 3 lieux :', len(b), 'octets,', len(gzip.compress(b)), 'compressés')
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
