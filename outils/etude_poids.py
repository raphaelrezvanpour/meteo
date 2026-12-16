"""Étude jetable : volume et nombre de requêtes IFS de la collecte (semaine_run), avec et sans l'humidité des niveaux de pression (r). Index seulement."""
import json, time, requests, sys, datetime as dt
sys.path.insert(0, '.'); import collecte as C
pas = list(range(3, 145, 3)) + list(range(150, C.IFS_FAC + 1, 6)); d = next(C.run_ifs(C.MIROIRS_IFS[0], pas)); z = d.hour
u = lambda s: f'{C.MIROIRS_IFS[0]}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-{s}h-oper-fc.index'
T = {'sfc': [0, 0], 'pl': [0, 0], 'pl+r': [0, 0]}
for s in pas:
    for essai in range(4):
        try: idx = [json.loads(l) for l in requests.get(u(s), timeout=60).text.splitlines()]; break
        except Exception as e: print('index', s, repr(e)[:80], flush=True); time.sleep(10)
    else: continue
    E = {'sfc': [e for e in idx if e['levtype'] == 'sfc' and e['param'] in C.SFCI]}
    if s % 6 == 0 or 33 <= s <= 78:
        E['pl'] = [e for e in idx if e['levtype'] == 'pl' and e['param'] in ('t', 'gh') and int(e.get('levelist') or 0) in C.NIVI]
        E['pl+r'] = E['pl'] + [e for e in idx if e['levtype'] == 'pl' and e['param'] == 'r' and int(e.get('levelist') or 0) in C.NIVR]
    for k, L in E.items():
        G = C.plages(L); T[k][0] += len(G); T[k][1] += sum(g[-1]['_offset'] + g[-1]['_length'] - g[0]['_offset'] for g in G)
    time.sleep(.5)
print('run', d, ':', {k: f'{v[0]} requêtes, {v[1] / 1e6:.0f} Mo' for k, v in T.items()}, flush=True)
