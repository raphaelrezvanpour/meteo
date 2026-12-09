"""Liste les champs disponibles dans les paquets AROME (pour chercher la hauteur de neige)."""
import requests, eccodes as ec, collecte as C
run, nh = C.dernier_run(); print('run', run)
for res, pk, ech in [('0025', 'SP1', '00H06H'), ('0025', 'SP2', '00H06H'), ('0025', 'SP3', '00H06H'), ('0025', 'HP1', '00H06H'), ('0025', 'IP1', '00H06H'), ('001', 'HP1', '06H'), ('001', 'SP1', '06H')]:
    p = C.chemin(run, res, pk, ech)
    try:
        f = C.telecharge(p); vu = set()
        with open(f, 'rb') as fh:
            while (g := ec.codes_grib_new_from_file(fh)) is not None:
                k = lambda n: ec.codes_get(g, n); vu.add((k('shortName'), k('name'), k('typeOfLevel'))); ec.codes_release(g)
        print(res, pk, sorted(x for x in vu if x[2] in ('surface', 'heightAboveGround', 'unknown') or 'now' in x[1].lower() or 'neige' in x[1].lower()))
    except Exception as e: print(res, pk, 'absent', repr(e)[:100])
