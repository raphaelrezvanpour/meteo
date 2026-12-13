"""Essai mer de nuages : champs AROME 1 km autour de chaque station (points de grilles.json), heure par heure.
Sortie : /tmp/o/mer_arome.npz (<station>__al = altitudes des points ; <station>__<champ> = tableau heures x points)."""
import os, sys, json, numpy as np
sys.path.insert(0, '.')
import collecte as C
from concurrent.futures import ThreadPoolExecutor
run, NH = C.dernier_run(); NH = int(os.environ.get('HEURES') or NH); print('run', run, NH, flush=True)
GR = json.load(open('grilles.json')); P = {k: np.array(v) for k, v in GR.items()}
N = dict(C.NOMS); N.update({'blh': 'blh', 'hpbl': 'blh', 'vis': 'vis', 'ceil': 'ceil', 'cdcb': 'ceil', 'hcct': 'top', 'cdct': 'top', '2d': 'td', 'sp': 'ps'})
O = {k: {} for k in P}; prec = {}
def heure(h): return h, [C.telecharge(C.chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2', 'SP3')]
with ThreadPoolExecutor(4) as ex:
    for h, fs in ex.map(heure, range(1, NH + 1)):
        c = {}
        for f in fs: c.update({k: v for (k, _), v in C.lire(f, N).items()}); os.remove(f)
        if h == 1: print('champs', sorted(c), flush=True)
        tot = sum(c[k] for k in ('rain', 'snow', 'grau') if k in c); c['r'] = np.clip(tot - prec.get('r', 0), 0, None); prec['r'] = tot
        for k, p in P.items():
            for n, v in c.items():
                if n in ('rain', 'snow', 'grau', 'tp', 'u', 'v', 'p', 'z', 'cape', 'gu', 'gv', 'ws', 'wd', 'g'): continue
                O[k].setdefault(n, []).append(C.en(v, p[:, 0], p[:, 1]))
os.makedirs('/tmp/o', exist_ok=True)
np.savez_compressed('/tmp/o/mer_arome.npz', run=run, **{f'{k}__al': P[k][:, 2] for k in P}, **{f'{k}__{n}': np.array(v, 'f4') for k in O for n, v in O[k].items()})
print('fini', flush=True)
