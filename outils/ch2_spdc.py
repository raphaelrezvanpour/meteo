"""ICON-CH2 (dernier run complet, copie Open-Meteo) en Chartreuse : relief du modèle, température, précipitations, neige (eau), iso 0, heure par heure."""
import os, sys, subprocess, inspect, datetime as dt, zoneinfo
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs'], check=False)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ['ICH2_SOURCE'] = 'openmeteo'
import numpy as np, ich2
src = inspect.getsource(ich2.lire_openmeteo).replace('now + dt.timedelta(hours=12)', 'now - dt.timedelta(hours=6)')
exec(src, ich2.__dict__)
P = [('Saint-Pierre-de-Chartreuse (village)', 45.3418, 5.816, 891), ('Saint-Pierre, Les Essarts', 45.333, 5.836, 1000), ('Col de Porte', 45.2945, 5.7665, 1326),
     ('Saint-Hugues', 45.3157, 5.8331, 900), ('Chamechaude (sommet)', 45.2875, 5.7885, 2082), ('Grand Som', 45.3815, 5.7912, 2026), ('Dent de Crolles', 45.3088, 5.8524, 2062)]
la = np.array([p[1] for p in P]); lo = np.array([p[2] for p in P])
R = ich2.lire_openmeteo(la, lo)
if R is None: print('rien'); sys.exit()
r = R['run']; PA = zoneinfo.ZoneInfo('Europe/Paris'); print('RUN', r, 'heures', R['h'][0], '->', R['h'][-1], 'sn' in R, 'z0' in R)
fin = dt.datetime(2026, 12, 22, 14, tzinfo=PA)
for i, (nom, a, b, z) in enumerate(P):
    print(f'\n=== {nom} : altitude réelle {z} m, relief du modèle {R["oro"][i]:.0f} m')
    S = dict(tp=0., sn=0.)
    for h in sorted(R['tp']):
        T = r + dt.timedelta(hours=h); loc = T.astimezone(PA)
        if loc > fin: continue
        t = R['t'].get(h, [np.nan] * len(P))[i]; p = R['tp'][h][i]; s = R['sn'][h][i] if 'sn' in R and h in R['sn'] else np.nan; z0 = R['z0'][h][i] if 'z0' in R and h in R['z0'] else np.nan
        S['tp'] += np.nan_to_num(p); S['sn'] += np.nan_to_num(s)
        if p >= .1: print(f'{loc:%a %d %Hh} T={t:5.1f} pr={p:4.1f} neige_eau={s:4.1f} iso0={z0:5.0f}')
    print(f'TOTAL jusqu\'à mar. 14 h : précip {S["tp"]:.1f} mm, dont neige {S["sn"]:.1f} mm d\'eau')
