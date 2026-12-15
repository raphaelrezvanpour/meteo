"""Essai jetable : carte actuelle (carte_france) puis neige fraîche J+1…J+7 (neige_fraiche), temps et poids, comparaison aux stations (montagne.json)."""
import sys, os, json, time, datetime as dt, zoneinfo
sys.path.insert(0, 'outils'); import numpy as np, neige_monde as NM
T0 = time.time(); SORTIE = 'sortie'; CACHE = 'cache'
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
M = json.load(open('montagne.json'))
pts = [(s['la'], s['lo'], s['z'][0]) for s in M['stations']]
t = time.time(); D2 = NM._icon_d2(log); NM._D2C['d2'] = D2; log('ICON-D2 épaisseur (déjà fait par epaisseur())', round(time.time() - t), 's')
t = time.time(); FR = NM.carte_france(SORTIE, CACHE, log); log('carte_france', round(time.time() - t), 's')
t = time.time(); NF = NM.neige_fraiche(SORTIE, CACHE, log, points=pts); dur = time.time() - t; log('neige_fraiche', round(dur), 's')
P = NF.pop('_points'); FR.pop('fichiers'); NF.pop('fichiers'); FR['avenir'] = NF
json.dump(dict(maj=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), carte_fr=FR), open(os.path.join(SORTIE, 'jour_extrait.json'), 'w'), ensure_ascii=False, indent=1)
# comparaison aux stations : cumul depuis maintenant jusqu'à la fin de chaque jour (Paris), d'après montagne.json (AROME puis IFS)
PAR = zoneinfo.ZoneInfo('Europe/Paris'); now = dt.datetime.fromisoformat(NF['t0'].replace('Z', ':00+00:00'))
run = dt.datetime.fromisoformat(M['run'].replace('Z', '+00:00')); d0 = now.astimezone(PAR).date()
fins = [dt.datetime.combine(d0 + dt.timedelta(days=k + 1), dt.time(0), PAR).astimezone(dt.timezone.utc) for k in range(1, 8)]
i0 = int((now - run).total_seconds() // 3600)
L = ['station;alt;' + ';'.join(f'J{k+1} carte/station' for k in range(7))]; E = {k: [] for k in range(7)}
for j, s in enumerate(M['stations']):
    row = [s['n'], str(s['z'][0])]
    for k, f in enumerate(fins):
        ie = int((f - run).total_seconds() // 3600); st = round(sum(s['nei'][0][max(0, i0):ie]), 1) if ie <= M['heures'] else None
        row.append(f'{P[k][j]:.0f}/{st if st is not None else "-"}')
        if st is not None: E[k].append((P[k][j], st))
    L.append(';'.join(row))
for k in range(7):
    if E[k]:
        a = np.array(E[k]); L.append(f'J{k+1} : n={len(a)} moy carte {a[:,0].mean():.1f} station {a[:,1].mean():.1f} écart moyen {np.abs(a[:,0]-a[:,1]).mean():.1f} corr {np.corrcoef(a[:,0], a[:,1])[0,1] if a[:,1].std() > 0 and a[:,0].std() > 0 else float("nan"):.2f}')
open(os.path.join(SORTIE, 'comparaison_stations.txt'), 'w').write('\n'.join(L)); print('\n'.join(L[-8:]))
print('poids', {f: os.path.getsize(os.path.join(SORTIE, f)) for f in sorted(os.listdir(SORTIE)) if f.endswith('.webp')})
