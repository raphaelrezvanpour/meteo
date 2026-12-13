"""Essai mer de nuages : champs AROME 1 km autour de chaque station (points de grilles.json), heure par heure, pour le dernier run
et pour des runs passés (s'ils sont encore en ligne) ; puis satellite.py (sat.json « mont »).
Sortie : /tmp/o/mer_<run>.npz (<station>__al = altitudes des points ; <station>__<champ> = tableau heures x points)."""
import os, sys, json, subprocess, numpy as np
sys.path.insert(0, '.')
import collecte as C
from concurrent.futures import ThreadPoolExecutor
GR = json.load(open('grilles.json')); P = {k: np.array(v) for k, v in GR.items()}
N = dict(C.NOMS); N.update({'blh': 'blh', 'hpbl': 'blh', 'vis': 'vis', 'ceil': 'ceil', 'cdcb': 'ceil', 'hcct': 'top', 'cdct': 'top', '2d': 'td', 'sp': 'ps'})
os.makedirs('/tmp/o', exist_ok=True)
def un_run(run, heures):
    O = {k: {} for k in P}; prec = {}; H = []
    def heure(h): return h, [C.telecharge(C.chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2', 'SP3')]
    with ThreadPoolExecutor(4) as ex:
        for h, fs in ex.map(heure, heures):
            c = {}
            for f in fs: c.update({k: v for (k, _), v in C.lire(f, N).items()}); os.remove(f)
            if h == heures[0]: print('champs', sorted(c), flush=True)
            tot = sum(c[k] for k in ('rain', 'snow', 'grau') if k in c); c['r'] = np.clip(tot - prec.get('r', 0), 0, None) if prec else np.zeros_like(tot); prec['r'] = tot; H.append(h)
            for k, p in P.items():
                for n, v in c.items():
                    if n in ('rain', 'snow', 'grau', 'tp', 'u', 'v', 'p', 'z', 'cape', 'gu', 'gv', 'ws', 'wd', 'g'): continue
                    O[k].setdefault(n, []).append(C.en(v, p[:, 0], p[:, 1]))
    np.savez_compressed(f'/tmp/o/mer_{run[:13].replace("-", "").replace("T", "")}.npz', run=run, heures=np.array(H), **{f'{k}__al': P[k][:, 2] for k in P}, **{f'{k}__{n}': np.array(v, 'f4') for k in O for n, v in O[k].items()})
    print('run fait', run, len(H), 'heures', flush=True)
for run, hh in [('2026-12-07T00:00:00Z', range(4, 17)), ('2026-12-08T00:00:00Z', range(4, 17))]:   # mer de nuages observée dans les Alpes du Nord
    try:
        if C.existe(C.chemin(run, '001', 'SP1', '06H')): un_run(run, list(hh))
        else: print('run absent', run, flush=True)
    except Exception as e: print('run passé', run, repr(e)[:200], flush=True)
run, NH = C.dernier_run(); NH = int(os.environ.get('HEURES') or NH); print('run', run, NH, flush=True)
un_run(run, list(range(1, NH + 1)))
try:
    os.makedirs('/tmp/sat', exist_ok=True); subprocess.run([sys.executable, 'outils/satellite.py', '/tmp/sat'], timeout=200, env=dict(os.environ, SAT_LIMITE='150'))
    os.system('cp /tmp/sat/sat.json /tmp/o/sat.json')
except Exception as e: print('satellite', repr(e)[:200], flush=True)
print('fini', flush=True)
