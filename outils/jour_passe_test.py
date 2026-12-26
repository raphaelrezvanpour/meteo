"""Essai de jour_passe.py : une journée entière de publications toutes les 3 h, températures connues ; Min. et Max. gardés = vrais extrêmes depuis minuit."""
import datetime as dt, gzip, json, os, shutil, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np
from PIL import Image
import jour_passe as JP
U = dt.timezone.utc; H = dt.timedelta(hours=1); NH = 36; n_ok = n_ko = 0
CO = [['a', 'A', '38'], ['b', 'B', '38'], ['c', 'C', '74']]; SO = [['s', 'x', 0, 0, 0, '38']]; ids = ['v1']; LIEUX = 5
def vrai(i, t): h = (t.hour + t.minute / 60 + 1) % 24; return -2 + i + 6 * np.cos((h - 15) / 24 * 2 * np.pi) + .3 * np.sin(t.timestamp() / 7200 + i)
def dit(ok, m):
    global n_ok, n_ko
    if ok: n_ok += 1
    else: n_ko += 1; print('ÉCHEC', m)
def publie(P, run, TJ):
    shutil.rmtree(P, ignore_errors=True); os.makedirs(f'{P}/c'); os.makedirs(f'{P}/s')
    T = np.array([[vrai(i, run + (k + 1) * H) for k in range(NH)] for i in range(LIEUX)], 'f4'); q = np.clip(np.round((T + 40) * 3), 0, 255).astype('uint8')
    X = np.hstack([np.zeros((LIEUX, NH), 'uint8'), q, np.full((LIEUX, 7), 9, 'uint8')] + ([JP.octets(TJ[1], 0, LIEUX)] if TJ[0] else [])); sig = np.zeros((1, X.shape[1]), 'uint8')
    for d, r in (('c/38', [1, 2]), ('c/74', [3]), ('s/38', [4])): Image.fromarray(np.vstack([X[r], sig])).save(f'{P}/{d}.webp', lossless=True)
    json.dump(dict(run=run.strftime('%Y-%m-%dT%H:%M:%SZ'), heures=NH, communes=dict(cles=['r', 't'], **({'tj': TJ[0]} if TJ[0] else {})),
                   villes=[dict(id='v1', t=[round(float(x), 1) for x in T[0]], **({'tj': [round(float(x), 1) for x in TJ[1][0]]} if TJ[0] and np.isfinite(TJ[1][0]).all() else {}))]), open(f'{P}/previsions.json', 'w'))
D = tempfile.mkdtemp(); P = f'{D}/p'
for jour in (dt.datetime(2026, 12, 25, tzinfo=U), dt.datetime(2026, 7, 14, tzinfo=U)):   # hiver, été
    publie(P, jour - 3 * H, (None, None)); affiches = 0
    for k in range(0, 17):
        run = jour + 3 * k * H; now = run + 5 * H
        TJ = JP.extremes(CO, SO, 1, ids, run.strftime('%Y-%m-%dT%H:%M:%SZ'), NH, now=now, P=P); M = JP.minuit(now)
        ts = [M + j * H for j in range(24) if M + j * H <= run]
        dit(TJ[0] == JP.date(now), f'{run} : date {TJ[0]}')
        if TJ[0] and ts:
            affiches += 1
            for i in range(LIEUX): v = [vrai(i, t) for t in ts]; dit(abs(TJ[1][i, 0] - min(v)) < .4 and abs(TJ[1][i, 1] - max(v)) < .4, f'{run} lieu {i} : {TJ[1][i]} au lieu de {min(v):.1f} {max(v):.1f}')
        elif TJ[0]: dit(not np.isfinite(TJ[1]).any(), f'{run} : rien à garder')
        publie(P, run, TJ)
    dit(affiches >= 10, 'assez de cas')
# trou : une publication trop ancienne, ou une première publication faite l'après-midi, ne donnent rien
publie(P, dt.datetime(2026, 12, 26, 6, tzinfo=U), (None, None)); dit(JP.extremes(CO, SO, 1, ids, '2026-12-26T09:00:00Z', NH, now=dt.datetime(2026, 12, 26, 14, tzinfo=U), P=P)[0] is None, 'première publication en journée')
publie(P, dt.datetime(2026, 12, 24, 12, tzinfo=U), (None, None)); dit(JP.extremes(CO, SO, 1, ids, '2026-12-26T09:00:00Z', NH, now=dt.datetime(2026, 12, 26, 14, tzinfo=U), P=P)[0] is None, 'publication trop ancienne')
# mesures
now = dt.datetime(2026, 12, 26, 15, 20, tzinfo=U); M = JP.minuit(now)
L = [dict(geo_id_insee='1', t=273.15 + vrai(0, M + j * H), validity_time=(M + j * H).strftime('%Y-%m-%dT%H:%M:%SZ')) for j in range(-8, 16)] + [dict(geo_id_insee='2', t=280, validity_time=(M + j * H).strftime('%Y-%m-%dT%H:%M:%SZ')) for j in (0, 1, 2, 9, 10)]
gzip.open(f'{D}/o.gz', 'wt').write(json.dumps(L)); J, R = JP.mesures(['1', '2', '3'], now=now, f=f'{D}/o.gz'); v = [vrai(0, M + j * H) for j in range(16)]
dit(J == '2026-12-26' and abs(R[0][0] - min(v)) < .06 and abs(R[0][1] - max(v)) < .06, f'mesures {R[0]}'); dit(R[1] is None and R[2] is None, 'station avec un trou, station absente')
shutil.rmtree(D); print(n_ok, 'réussis,', n_ko, 'échecs'); sys.exit(1 if n_ko else 0)
