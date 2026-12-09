"""Cherche le type de précipitation et l'iso 0 dans AROME."""
import os, eccodes as ec, collecte as C
run, nh = C.dernier_run(); print('run', run)
for res, pk, ech in [('0025', 'SP1', '00H06H'), ('0025', 'SP2', '00H06H'), ('0025', 'HP1', '00H06H'), ('0025', 'HP2', '00H06H'), ('001', 'SP2', '06H'), ('001', 'HP1', '06H')]:
    p = C.chemin(run, res, pk, ech)
    try:
        f = C.telecharge(p); vu = {}
        with open(f, 'rb') as fh:
            while (g := ec.codes_grib_new_from_file(fh)) is not None:
                k = lambda n: ec.codes_get(g, n)
                cle = (k('shortName'), k('discipline'), k('parameterCategory'), k('parameterNumber'), k('typeOfLevel'))
                vu.setdefault(cle, set()).add(k('level')); ec.codes_release(g)
        print(res, pk, round(os.path.getsize(f) / 1e6), 'Mo')
        for c, lv in sorted(vu.items()): print('   ', c, sorted(lv)[:20])
    except Exception as e: print(res, pk, 'absent', repr(e)[:100])
