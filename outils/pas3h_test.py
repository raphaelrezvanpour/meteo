"""Essai hors ligne de modeles.densifie3 (jours 6 à 8 au pas de 3 h) sur un vrai previsions.json, avec un GFS simulé.
Aucun téléchargement : GFS est remplacé par le mélange lui-même, interpolé, plus une courbe de jour simple (essai de la mécanique seulement).

  python outils/pas3h_test.py <previsions.json> [sortie.json]

Vérifie : échéances d'origine intactes, série continue au pas de 3 h jusqu'à fin_j7, cumul de pluie croissant et total conservé,
heures de soleil conservées, rafale maxi conservée sur chaque fenêtre de 6 h, valeurs dans leurs bornes. Écrit le fichier densifié si demandé
(pour voir le rendu du site : ce GFS simulé n'est PAS une prévision)."""
import datetime as dt, json, math, os, sys, types
import numpy as np
sys.modules.setdefault('eccodes', types.ModuleType('eccodes')); sys.modules.setdefault('cv2', types.ModuleType('cv2'))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO

f = sys.argv[1]; D = json.load(open(f)); J = D['jours']; n = len(J['t']); RI = MO.heure(J['run']); pas = list(J['pas'])
V = {v['id']: v for v in json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'villes.json')))}   # les jours publiés : les villes seulement
la = np.array([V[v['id']]['la'] for v in D['villes']]); lo = np.array([V[v['id']]['lo'] for v in D['villes']])
avant = {k: [list(r) for r in v] for k, v in J.items() if isinstance(v, list) and len(v) == n}
A = lambda k: np.array(J[k], 'f8')
def lin(k, T):   # valeur du mélange d'origine à l'instant T, interpolée (sert de « GFS » simulé)
    h = (T - RI).total_seconds() / 3600
    if h < pas[0] or h > pas[-1]: return None
    return np.array([np.interp(h, pas, r) for r in A(k)])
def jour(T):   # courbe de jour simple (heure solaire) : +-3 °C, maxi vers 15 h
    hs = (T.hour + lo / 15) % 24; return 3 * np.cos((hs - 15) / 24 * 2 * math.pi)
SRC = {'t': lambda T: None if lin('t', T) is None else lin('t', T) + jour(T), 'w': lambda T: lin('w', T), 'g': lambda T: lin('g', T), 'c': lambda T: lin('c', T),
       'a': lambda T: lin('a', T), 'pm': lambda T: lin('pm', T) if 'pm' in J else None, 'rh': lambda T: lin('h', T) if 'h' in J else None, 'z0': lambda T: lin('z0', T),
       'tp': lambda T: None if lin('tp', T) is None else lin('tp', T) if T.hour % 6 != 3 else tp2(T)}
def tp2(T):   # pluie partagée 65 / 35 entre les deux moitiés d'une fenêtre de 6 h (partage inégal, pour l'essai)
    a, b = lin('tp', T - dt.timedelta(hours=3)), lin('tp', T + dt.timedelta(hours=3))
    return None if a is None or b is None else a + .65 * (b - a)
fin = MO.fin_j7(J['run']); aj = MO.densifie3(J, SRC, la, lo)
print('run IFS', J['run'], '; fin visée', fin, 'h ; ajoutées', aj)
P = J['pas']; ok = True
def verif(c, m):
    global ok
    print(('  ok  ' if c else '  ÉCHEC ') + m); ok &= bool(c)
verif(all(b - a == 3 for a, b in zip(P, P[1:]) if b <= fin), 'pas de 3 h continu jusqu\'à ' + str(fin) + ' h')
verif(all(s in P for s in pas) and len(P) == len(pas) + len(aj), 'échéances d\'origine toutes présentes')
for k, v in avant.items():
    X = np.array([[np.nan if x is None else x for x in r] for r in v], 'f8'); Y = np.array([[np.nan if x is None else x for x in r] for r in J[k]], 'f8')
    same = [P.index(s) for s in pas if not (k in ('g', 'so') and s - 3 in aj)]; orig = [pas.index(P[j]) for j in same]
    verif(np.allclose(np.nan_to_num(Y[:, same]), np.nan_to_num(X[:, orig]), atol=.051), f'{k} : valeurs d\'origine inchangées')
tp = A('tp'); verif((np.diff(tp, axis=1) >= -.051).all(), 'cumul de pluie croissant')
verif(np.allclose(tp[:, -1], np.array(avant['tp'], 'f8')[:, -1], atol=.051), 'cumul total conservé')
if 'so' in J:
    So0, So = np.array(avant['so'], 'f8'), A('so'); dt0, dt1 = np.diff([0] + pas), np.diff([0] + P)
    h0 = (np.clip(So0, 0, None) * dt0).sum(1) / 100; h1 = (np.clip(So, 0, None) * dt1).sum(1) / 100
    verif(np.allclose(h0, h1, atol=.05 * len(aj) + .01), f'heures de soleil conservées (écart max {np.abs(h0 - h1).max():.2f} h)')
    verif((So <= 100.5).all(), 'ensoleillement <= 100 %')
G0, G1 = np.array(avant['g'], 'f8'), A('g')
W1 = A('w'); Wb = lambda s: np.max([W1[:, P.index(x)] for x in (s - 3, s, s + 3)], axis=0)   # vent moyen aux bouts des deux moitiés
verif(all(np.allclose(np.maximum(G1[:, P.index(s)], G1[:, P.index(s + 3)]), np.maximum(G0[:, pas.index(s + 3)], np.ceil(Wb(s))), atol=1.01) for s in aj),
      'rafale maxi de chaque fenêtre de 6 h conservée (ou relevée au vent moyen, borne du 18/12 : ' + str(sum(int((np.ceil(Wb(s)) > G0[:, pas.index(s + 3)] + 1).sum()) for s in aj)) + ' cas)')
verif(all((G1[:, P.index(x)] >= np.maximum(W1[:, P.index(x)], W1[:, P.index(x) - 1]) - .01).all() for s in aj for x in (s, s + 3)), 'rafale des deux moitiés >= vent moyen à leurs bouts')
verif(((A('c') >= 0) & (A('c') <= 100)).all() and (A('w') >= 0).all(), 'nuages 0-100 %, vent >= 0')
T = A('t'); i0 = 0; print('  Ville 0, températures 138 -> 222 h :', [(s, T[i0, P.index(s)]) for s in P if 138 <= s <= 222])
print('TOUT BON' if ok else 'IL Y A DES ÉCHECS')
if len(sys.argv) > 2: json.dump(D, open(sys.argv[2], 'w'), separators=(',', ':')); print('écrit', sys.argv[2])
sys.exit(0 if ok else 1)
