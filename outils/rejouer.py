"""Rejoue en local (sans rien télécharger) le mélange, les corrections et l'écriture des points, à partir d'un instantané.
Usage : REJOUER=instantane.pkl.gz ZONE=38 python outils/rejouer.py  -> sortie_locale/ (previsions.json, c/38.webp, s/38.webp)"""
import gzip, json, os, pickle, sys, time
sys.path.insert(0, '.'); import numpy as np, collecte as C, modeles as M
t0 = time.time(); X = pickle.load(gzip.open(os.environ['REJOUER'])); C.OUT = 'sortie_locale'; os.makedirs(C.OUT, exist_ok=True)
V = json.load(open('villes.json')); CO = json.load(open('site/communes.json')); SO = json.load(open('site/sommets.json'))
Z = os.environ.get('ZONE', '').split(','); CO = [x for x in CO if x[2] in Z]; SO = [x for x in SO if x[5] in Z]; nV = len(V)
S, jours = X['S'], X['jours']; run, NH = X['run'], X['NH']
if os.environ.get('GRADIENT') == 'fixe': S.pop('gam', None)   # comparaison : ancien gradient fixe -0,65 °C / 100 m
tend = M.melange(run, NH, S, jours, X['la'], X['lo'], nA=nV, obs=X['obs'])
C.villes_altitude(S, jours, V, nV, run)
C.communes(S, jours, CO, nV, NH, SO, run, tend)
jours = {k: (v[:nV] if k in C.JC and v is not None else v) for k, v in jours.items()}
if tend: tend = {k: (v[:nV] if k in C.TC else v) for k, v in tend.items()}
arr = lambda k, i: [round(float(x[i]), 1) if k in ('r', 'n', 't', 'gl') else int(round(float(x[i]))) for x in S[k]]
json.dump(dict(run=run, heures=NH, jours=jours, tend=tend, communes=dict(cles=C.CC, jcles=C.JC, tcles=C.TC if tend else [], cles2=C.CC2, jcles2=C.JC2 if jours else []), source='Météo-France, modèle AROME, Licence Ouverte 2.0',
               villes=[dict(id=v['id'], **{k: arr(k, i) for k in S if S[k] and k != 'gam'}) for i, v in enumerate(V)]), open(f'{C.OUT}/previsions.json', 'w'), separators=(',', ':'))
print('rejoué en', round(time.time() - t0, 1), 's')
