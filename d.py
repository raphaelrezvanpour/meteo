import numpy as np, ens, time
P = dict(Grenoble=(45.188, 5.724), StPierre=(45.34, 5.81), Lyon=(45.76, 4.84), Paris=(48.857, 2.352), Marseille=(43.30, 5.37), Brest=(48.39, -4.49), Lille=(50.63, 3.06))
la = np.array([v[0] for v in P.values()]); lo = np.array([v[1] for v in P.values()])
# + 40 000 points factices pour mesurer le temps à l'échelle des communes
rng = np.random.default_rng(1); la2 = np.r_[la, rng.uniform(42, 51, 40000)]; lo2 = np.r_[lo, rng.uniform(-5, 8, 40000)]
t = time.time(); R = ens.fiabilite(la2, lo2); print('durée', round(time.time() - t, 1), 's')
for k, nom in enumerate(P):
    print('\n==', nom)
    for j, d in enumerate(R['dates']): print(f"  {d}  fiab {R['f'][j,k]:5.0f} %   pluie eu {R['pe'][j,k]*100:4.0f} %  us {R['pa'][j,k]*100:4.0f} %   écart temp {R['st'][j,k]:.1f}")
