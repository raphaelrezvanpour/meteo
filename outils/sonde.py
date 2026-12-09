"""Identifie le champ inconnu (16,193) d'AROME 0,01° et cherche d'autres paquets."""
import numpy as np, eccodes as ec, collecte as C
run, nh = C.dernier_run(); print('run', run)
for pk in ['SP1', 'SP2', 'SP3', 'SP4', 'HP1', 'HP2', 'HP3', 'IP1', 'IP2']:
    print('paquet 0,01', pk, 'existe' if C.existe(C.chemin(run, '001', pk, '10H')) else 'absent')
f = C.telecharge(C.chemin(run, '001', 'SP2', '10H')); V = {}
with open(f, 'rb') as fh:
    while (g := ec.codes_grib_new_from_file(fh)) is not None:
        k = lambda n: ec.codes_get(g, n); cle = (k('shortName'), k('parameterCategory'), k('parameterNumber'))
        V[cle] = ec.codes_get_values(g).astype('f4'); print(cle, k('stepRange'), 'unité', k('units'), 'nom', k('name')); ec.codes_release(g)
u = V[('unknown', 16, 193)]; u = u[u < 9e20]
print('inconnu : min', u.min(), 'max', u.max(), 'valeurs distinctes', len(np.unique(u)), 'premières', np.unique(u)[:30])
for c in [('tirf', 1, 65), ('tsnowp', 1, 66), ('tgrp', 1, 75)]:
    if c in V: x = V[c]; print(c, 'max', float(np.nanmax(x)))
x = V[('unknown', 16, 193)]; pl = V.get(('tirf', 1, 65)); sn = V.get(('tsnowp', 1, 66))
if pl is not None:
    for val in np.unique(u)[:12]: m = x == val; print('code', val, 'points', int(m.sum()), 'pluie moy', float(pl[m].mean()), 'neige moy', float(sn[m].mean()) if sn is not None else None)
