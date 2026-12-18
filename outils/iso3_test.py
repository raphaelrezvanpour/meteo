"""Essai hors ligne (aucun téléchargement) : iso 0 et limite pluie-neige des pas de 3 h ajoutés d'après GFS (modeles.densifie3, borne ISO3_MARGE).
Règle du 18/12 (soir) : milieu des deux voisins + part de GFS dans le mélange de l'iso 0 (ici 1/3, comme IFS 0,30 / GFS 0,15) x écart de GFS,
cet apport borné à ±150 m (avant : forme de GFS entière, bornée à 150 m hors de l'intervalle des voisins).

  python outils/iso3_test.py

Jours synthétiques (pas de 6 h après 144 h), 4 points :
  0 : cas de Saint-Pierre-de-Chartreuse (jeudi 24) : voisins 680 / 1 460 m, GFS qui saute à 2 760 m entre deux (couche douce qui apparaît puis disparaît)
  1 : iso 0 régulier, GFS régulier avec un petit creux (forme gardée, dans la marge)
  2 : GFS qui plonge (couche douce absente à ce pas seulement) entre deux voisins hauts : 3 000 / 3 040 m
  3 : limite pluie-neige absente (None) à un voisin : reste inconnue (comme avant) ; iso 0 qui saute : borné."""
import datetime as dt, os, sys, types
import numpy as np
sys.modules.setdefault('eccodes', types.ModuleType('eccodes')); sys.modules.setdefault('cv2', types.ModuleType('cv2'))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO
run = '2026-12-17T12:00:00Z'; RI = MO.heure(run); fin = 162
pas = list(range(3, 145, 3)) + [150, 156, 162, 168]; n = 4
def serie(f): return [[f(i, s) for s in pas] for i in range(n)]
Z = {0: {150: 700, 156: 680, 162: 1460, 168: 3060}, 1: {150: 1500, 156: 1520, 162: 1560, 168: 1600}, 2: {150: 2900, 156: 3000, 162: 3040, 168: 3000}, 3: {150: 900, 156: 900, 162: 950, 168: 1000}}
z0 = lambda i, s: Z[i].get(s, 1000)
jours = dict(run=run, pas=list(pas), t=serie(lambda i, s: -2.), tp=serie(lambda i, s: s / 10), w=serie(lambda i, s: 10), g=serie(lambda i, s: 20), c=serie(lambda i, s: 50),
             a=serie(lambda i, s: 180), z0=serie(z0), l7=serie(lambda i, s: None if (i == 3 and s == 156) else z0(i, s) - 300))
def gz(T):   # « iso 0 » de GFS : seul l'écart à la moyenne de ses voisins compte
    s = int(round((T - RI).total_seconds() / 3600))
    v = np.zeros(n)
    v[0] = {159: 1400}.get(s, -100)            # saut de 1 500 m au-dessus de ses voisins (-100, -100)
    v[1] = {159: 1480}.get(s, 1540)            # creux de 60 m : forme gardée
    v[2] = {159: -600}.get(s, 2800)            # plongée de 3 400 m
    v[3] = {159: 2500}.get(s, 900)
    return v
src = {'t': lambda T: np.full(n, -2.), 'tp': lambda T: np.full(n, (T - RI).total_seconds() / 36000), 'z0': gz}
MO.fin_j7 = lambda r: fin
PG = np.full((len(pas), n), 1 / 3)   # part de GFS dans le mélange, à chaque pas d'origine
aj = MO.densifie3(jours, src, np.zeros(n) + 45, np.zeros(n) + 5.8, fin=fin, parts={'z0': PG, 'l7': PG})
P = jours['pas']; k = P.index(159); ok = True
def verif(c, m):
    global ok
    print(('  ok  ' if c else '  ÉCHEC ') + m); ok &= bool(c)
z, l = [r[k] for r in jours['z0']], [r[k] for r in jours['l7']]
print('pas ajoutés', aj, '; iso 0 à 159 h :', z, '; limite :', l)
verif(159 in aj and 153 in aj, 'pas de 3 h ajoutés (153, 159 h)')
verif(z[0] == 1070 + 150, f"Saint-Pierre : 1 220 m (milieu 1 070 m + 150 m ; voisins 680 / 1 460 m), avant le 18/12 : 1 610 m, à l'origine {(680 + 1460) // 2 + 1500} m")
verif(z[1] == round((1520 + 1560) / 2 + (1480 - 1540) / 3), 'iso 0 régulier : creux de GFS gardé au tiers (1 520 m)')
verif(z[2] == 3020 - 150, f"plongée de GFS bornée : 2 870 m (voisins 3 000 / 3 040 m), avant : {(3000 + 3040) // 2 - 3400} m")
verif(l[0] == 770 + 150 and l[2] == 2720 - 150, 'limite pluie-neige bornée de même (920 m, 2 570 m)')
verif(all(abs(z[i] - (Z[i][156] + Z[i][162]) / 2) <= 150 for i in range(3)), 'jamais plus de 150 m du milieu des deux voisins')
verif(l[3] is None, 'limite dont un voisin est inconnu : inconnue, comme avant')
verif(all(jours['z0'][i][P.index(s)] == Z[i][s] for i in range(n) for s in (150, 156, 162, 168)), 'pas d\'origine inchangés')
print('TOUT BON' if ok else 'IL Y A DES ÉCHECS'); sys.exit(0 if ok else 1)
