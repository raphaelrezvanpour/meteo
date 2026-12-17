"""Essai hors ligne : fiabilité v3 d'un jour « heure par heure » qu'AROME ne couvre pas en entier (audit des textes des jours, 18/12).
Lancer depuis un dossier de travail (l'import de collecte crée sortie/ et grib/) : python outils/fiab_fin_test.py
Cas fabriqué : run AROME du 17/12 00 h UTC sur 42 h (fin le 18/12 à 19 h, heure de Paris) ; jours du mélange au pas de 3 h. Le 18/12 est un jour
heure par heure (19 heures d'AROME) ; la fin de journée (19-22 h, 22-1 h) vient du mélange. Trois lieux :
  0 : AROME, ARPEGE, ICON d'accord le matin ; le soir, IFS et GFS voient 10 mm, ARPEGE et ICON rien -> la fin de journée décide (« Après 19 h, … ») ;
  1 : sec partout -> fiable, phrase des heures d'AROME ;
  2 : AROME, ARPEGE, ICON en désaccord le matin, soir sec pour tous -> la phrase reste celle des heures d'AROME."""
import os, sys, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO, collecte as C, fiab_v3 as F3
U = dt.timezone.utc; n = 3; R0 = dt.datetime(2026, 12, 17, tzinfo=U)
TS = [R0 + dt.timedelta(hours=i + 1) for i in range(42)]
loc = lambda T: T.astimezone(dt.timezone(dt.timedelta(hours=1)))
def ph(T, k):   # pluie de l'heure finissant à T (AROME, ARPEGE, ICON)
    h = loc(T - dt.timedelta(minutes=30)); v = np.zeros(n)
    if h.date() == dt.date(2026, 12, 18) and 8 <= h.hour < 11: v[0] = .5; v[2] = {'aro': 0., 'arp': 1.5, 'icon': 3.}[k]
    return v
FH = dict(T=TS, t={k: [np.full(n, 3.) for T in TS] for k in ('aro', 'arp', 'icon')}, tm=[np.full(n, 3.) for T in TS],
          p={k: np.array([ph(T, k) for T in TS]) for k in ('aro', 'arp', 'icon')}, pm=np.array([ph(T, 'aro') for T in TS]), dt=1)
PAS = list(range(3, 145, 3)); TJ = [R0 + dt.timedelta(hours=s) for s in PAS]; dts = np.diff([0] + PAS)
def pj(T, k):   # pluie du pas de 3 h finissant à T (mélange des jours)
    d = loc(T - dt.timedelta(hours=3)); v = np.zeros(n)
    if d.date() == dt.date(2026, 12, 18) and d.hour >= 19 and k in ('ifs', 'gfs'): v[0] = 5.
    return v
FJ = dict(T=TJ, t={k: [np.full(n, 3.) for T in TJ] for k in ('ifs', 'arp', 'icon', 'gfs')}, tm=[np.full(n, 3.) for T in TJ],
          p={k: [pj(T, k) for T in TJ] for k in ('ifs', 'arp', 'icon', 'gfs')}, pm=np.array([pj(T, 'ifs') for T in TJ]), dt=dts)
P = MO.par_modele(FH, FJ, n)
ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m)
D = '2026-12-18'; j = P['jours'].index(D)
verifie(P['mode'][j] == 'h' and P['nh'][j] == 19, f"18/12 heure par heure, 19 heures d'AROME : {P['mode'][j]} {P['nh'][j]}")
R = P['f3'][D]; verifie(R.get('fin') == 19 and list(R['fj']) == [1, 0, 0], f"fin de journée comparée (fin {R.get('fin')}), elle décide au lieu 0 seulement : {list(R.get('fj', []))}")
nv, s, phr = F3.evalue(R)
verifie(nv[0] == 2 and phr[0].startswith('Après 19\u00a0h, ') and 'sec et de la pluie' in phr[0], f'lieu 0 : {nv[0]} « {phr[0]} »')
verifie(nv[1] == 0 and phr[1] == 'Temps sec pour tous les modèles.', f'lieu 1 : {nv[1]} « {phr[1]} »')
verifie(nv[2] >= 1 and not phr[2].startswith('Après') and 'hésitent' in phr[2], f'lieu 2 : {nv[2]} « {phr[2]} »')
verifie(not any(c.isdigit() for c in phr[0].replace('19', '')), 'phrase de fin de journée sans chiffres de modèles (ils ne sont montrés nulle part)')
# jour couvert en entier par AROME : rien ne change (pas de « fin »)
FH2 = {**FH, 'T': [R0 + dt.timedelta(hours=i + 1) for i in range(51)]}; FH2['t'] = {k: [np.full(n, 3.) for T in FH2['T']] for k in FH['t']}
FH2['tm'] = [np.full(n, 3.) for T in FH2['T']]; FH2['p'] = {k: np.array([ph(T, k) for T in FH2['T']]) for k in FH['p']}; FH2['pm'] = np.array([ph(T, 'aro') for T in FH2['T']])
P2 = MO.par_modele(FH2, FJ, n); verifie('fin' not in P2['f3'][D] and P2['nh'][P2['jours'].index(D)] == 24, '18/12 couvert en entier (AROME 51 h) : pas de comparaison de fin de journée')
# fichier m/<dép>.json : phrases et niveaux écrits par la collecte
o = C.par_modele_json(P, 0, n, R0.strftime('%Y-%m-%dT%H:00:00Z'), R0.strftime('%Y-%m-%dT%H:00:00Z'))
i = o['f3j'].index(D); f = o['f3'][i]; T = o['f3t']
verifie(f[0] == [int(x) for x in nv] and T[f[1][0]] == phr[0] and f[2] == 'h', f"m/<dép>.json : niveaux {f[0]}, phrase du lieu 0 « {T[f[1][0]]} »")
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
