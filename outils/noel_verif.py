"""Vérification de la climatologie de la page Noël (outils/noel.py) avec les relevés des stations Météo-France (jetable).
  python outils/noel_verif.py prepare : télécharge les données quotidiennes « autres paramètres » (meteo.data.gouv.fr, Licence Ouverte)
      de quelques départements, compte les 25 décembre (1996-2025) avec neige au sol (NEIGETOT >= 1 cm) ou neige fraîche (HNEIGEF >= 1 cm
      le 25 ou le 26), pour les stations qui mesurent la neige ; écrit verif_points.json (pour NOEL_POINTS_VERIF) et verif_obs.json.
  python outils/noel_verif.py compare SORTIE : compare aux années blanches estimées par noel.py pour ces points (cache/clim.npz)."""
import csv, gzip, io, json, os, sys, requests, numpy as np
DEPS = os.environ.get('DEPS', '75,69,67,38,73,74,05,63,15,25,39,88,68,31,65,66,13,06,59,35,21,54,51,48,43,42,01,04,09,87,19,12,71,57,08').split(',')
ANS = list(range(1996, 2026))
if sys.argv[1] == 'prepare':
    R = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-quotidiennes/', timeout=60).json()['resources']
    obs = {}
    for d in DEPS:
        for res in R:
            t = res['title']
            if not t.startswith(f'QUOT_departement_{d}_periode_') or 'autres-parametres' not in t or 'avant-1949' in t: continue
            try: b = requests.get(res['url'], timeout=300).content
            except Exception as e: print(d, t, e); continue
            f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)), encoding='utf-8', errors='replace')
            rd = csv.reader(f, delimiter=';'); H = next(rd); ix = {h: i for i, h in enumerate(H)}
            if d == DEPS[0]: print('colonnes :', H, flush=True)
            iN = next((ix[h] for h in ('NEIGETOT', 'NEIGETOT06', 'NEIGETOTX') if h in ix), None); iH = next((ix[h] for h in ('HNEIGEF', 'HNEIGEFI1', 'HNEIGEFI3') if h in ix), None)
            for r in rd:
                dd = r[ix['AAAAMMJJ']]
                if dd[4:] not in ('1225', '1226') or not (1996 <= int(dd[:4]) <= 2025): continue
                k = r[ix['NUM_POSTE']]
                o = obs.setdefault(k, dict(n=r[ix['NOM_USUEL']], la=float(r[ix['LAT']]), lo=float(r[ix['LON']]), z=float(r[ix['ALTI']] or 0), sol={}, fr={}))
                y = int(dd[:4])
                val = lambda x: float(x.replace(',', '.'))
                if iN is not None and r[iN].strip() != '' and dd[4:] == '1225': o['sol'][y] = val(r[iN])
                if iH is not None and r[iH].strip() != '': o['fr'][y] = max(o['fr'].get(y, 0), val(r[iH]))
            print(d, t, len(obs), flush=True)
    # stations qui mesurent vraiment la neige le 25 : au moins 24 années renseignées (zéros compris)
    import collections
    print('stations par nombre d’années renseignées (neige au sol le 25) :', sorted(collections.Counter(len(o['sol']) for o in obs.values()).items())[-12:])
    S = [dict(k=k, **{a: o[a] for a in ('n', 'la', 'lo', 'z')}, blanc=[y for y in ANS if o['sol'].get(y, 0) >= 1 or o['fr'].get(y, 0) >= 1], nb=len(o['sol']))
         for k, o in obs.items() if len(o['sol']) >= 20]
    print(len(S), 'stations retenues')
    json.dump([[s['n'], s['la'], s['lo'], s['z']] for s in S], open('verif_points.json', 'w'))
    json.dump(S, open('verif_obs.json', 'w'))
else:
    SO = sys.argv[2]; S = json.load(open('verif_obs.json')); C = np.load(os.path.join(SO, 'cache', 'clim.npz')); I = json.load(open(os.path.join(SO, 'cache', 'clim.json')))
    ans = I['ans']; B = np.unpackbits(C['noel_pb'], axis=1)[:, :len(ans)]; nv = len(S); B = B[-nv:]
    est, ob = [], []
    print(f"{'station':34s} {'alt':>5s} obs  est  (années blanches sur 30, Noël 1996-2025)")
    for s, b in zip(S, B):
        e = [a for a, x in zip(ans, b) if x and a in ANS]; o = s['blanc']
        est.append(len(e)); ob.append(len(o))
        print(f"{s['n'][:34]:34s} {s['z']:5.0f} {len(o):3d}  {len(e):3d}   obs {o[-4:]}  est {e[-4:]}")
    est, ob = np.array(est), np.array(ob)
    print(f'\n{nv} stations : moyenne observée {ob.mean():.2f}, estimée {est.mean():.2f} ; écart moyen absolu {np.abs(est - ob).mean():.2f} ; corrélation {np.corrcoef(est, ob)[0, 1]:.2f}')
    for a, b_ in ((0, 300), (300, 600), (600, 1000), (1000, 3000)):
        m = np.array([a <= s['z'] < b_ for s in S])
        if m.any(): print(f'  altitude {a}-{b_} m : {m.sum()} stations, observé {ob[m].mean():.2f}, estimé {est[m].mean():.2f}, écart moyen absolu {np.abs(est[m] - ob[m]).mean():.2f}')

    # calibrage : quels seuils (neige au sol en cm, neige tombée en mm d'eau) font coller l'estimation aux relevés, par tranche d'altitude ?
    X = np.load(os.path.join(SO, 'cache', 'verif_est.npz')); A = list(X['ans']); sel = [A.index(a) for a in ANS]
    D, F = X['noel_sol'][sel], X['noel_chute'][sel]; z = np.array([s['z'] for s in S])
    print('\nseuils (sol cm, chute mm) : biais moyen (estimé - observé) par tranche 0-300 / 300-600 / 600-1000 / 1000+ et écart absolu')
    for a_ in (1, 2, 3, 5, 8):
        for b_ in (1, 2, 3, 5):
            e = ((D >= a_) | (F >= b_)).sum(0)
            bi = [float((e - ob)[(z >= lo) & (z < hi)].mean()) for lo, hi in ((0, 300), (300, 600), (600, 1000), (1000, 4000))]
            print(f'  {a_} cm / {b_} mm : ' + ' / '.join(f'{x:+.1f}' for x in bi) + f'   |écart| {np.abs(e - ob).mean():.2f}  corr {np.corrcoef(e, ob)[0, 1]:.2f}')
    e = ((D >= np.clip(1 + z / 100, 1, 12)) | (F >= np.clip(1 + z / 1000, 1, 2))).sum(0)
    bi = [float((e - ob)[(z >= lo) & (z < hi)].mean()) for lo, hi in ((0, 300), (300, 600), (600, 1000), (1000, 4000))]
    print(f'  seuils selon l’altitude (retenus) : ' + ' / '.join(f'{x:+.1f}' for x in bi) + f'   |écart| {np.abs(e - ob).mean():.2f}  corr {np.corrcoef(e, ob)[0, 1]:.2f}')
