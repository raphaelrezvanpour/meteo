"""Essai (journal seulement) : champs AROME-PI utiles au type de précipitation partout, même sans pluie prévue.
TPW_27315 / 27415 / 27465 _HEIGHT = altitude de l'iso 0 / 1 / 1,5 °C du thermomètre mouillé (theta'w) ; WETB = thermomètre mouillé près du sol.
Affiche, pour quelques villes et sommets, les valeurs à +15 min et +2 h, pour savoir si ces altitudes sont comptées depuis la mer ou depuis le sol. Ne publie rien."""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import aromepi as A
def grille2(c, t, extra=()):
    import eccodes as ec
    r = A.get(('/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                              ('subset', f'time({t})'), ('subset', 'lat(41.8,51.6)'), ('subset', 'long(-12,10)'), *[('subset', x) for x in extra]]))
    if r is None or r.status_code != 200 or r.content[:4] != b'GRIB': raise RuntimeError(f'{getattr(r, "status_code", "?")} {getattr(r, "text", "")[:160]}')
    g = ec.codes_new_from_message(r.content); k = lambda n: ec.codes_get(g, n); ni, nj = k('Ni'), k('Nj')
    v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); mv = k('missingValue'); v[v >= mv - 1] = np.nan
    la0, lo0, dj, di = k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees')
    sj = 1 if k('jScansPositively') else -1; lo0 -= 360 * (lo0 > 180); ec.codes_release(g); return v, la0, lo0, dj * sj, di
run = A.dernier_complet(None); print('run', A.iso(run), flush=True)
V = {'Paris (35 m)': (48.85, 2.35), 'Dijon (245 m)': (47.27, 5.09), 'Besançon (250 m)': (47.25, 5.99), 'Pontarlier (840 m)': (46.93, 6.32), 'Grenoble (210 m)': (45.19, 5.72),
     'St-Pierre-de-Chartreuse (900 m)': (45.34, 5.81), 'Chamrousse (1700 m)': (45.11, 5.88), 'Clermont (330 m)': (45.79, 3.15), 'Puy de Dôme (1465 m)': (45.77, 2.96),
     'Mont Blanc (4800 m)': (45.83, 6.86), 'Strasbourg (140 m)': (48.58, 7.75), 'Brest (40 m)': (48.39, -4.49)}
for nom in ('TPW_27315_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', 'TPW_27315_HEIGHT__LEVEL_OF_ADIABATIC_CONDENSATION', 'TPW__ISOBARIC_SURFACE'):
    r = A.get(('/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': A.cid(nom, run)}), n=2)
    import re as _re; print('Describe', nom, getattr(r, 'status_code', '?'), _re.findall(r'<[\w:]*axisLabels>([^<]+)<', getattr(r, 'text', ''))[:2], _re.findall(r'<[\w:]*coefficients>([^<]{0,80})', getattr(r, 'text', ''))[:3], flush=True)
for t in (900,):
    print(f'\n== +{t // 60} min', flush=True)
    G = {}
    for n, nom, ex in (('iso0', 'TPW_27315_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', ()), ('iso1', 'TPW_27415_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', ()),
                   ('iso15', 'TPW_27465_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', ()), ('iso0b', 'TPW_27315_HEIGHT__LEVEL_OF_ADIABATIC_CONDENSATION', ('height(0)',)), ('tw', 'WETB_TEMPERATURE__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND', ('height(2)',)),
                   ('tpw850', 'TPW__ISOBARIC_SURFACE', ('pressure(850)',)), ('tpw850b', 'TPW__ISOBARIC_SURFACE', ()), ('t2', 'TEMPERATURE__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND', ('height(2)',))):
        try:
            c = A.cid(nom, run); G[n] = grille2(c, t, ex)
            v = G[n][0]; v = v - 273.15 * (np.nanmean(v) > 200); G[n] = (v, *G[n][1:]); print(f'  {n:6s} ok, forme {v.shape}, min {np.nanmin(v):.1f} max {np.nanmax(v):.1f} moyenne {np.nanmean(v):.1f} ; id {c[:120]}', flush=True)
        except Exception as e: print(f'  {n:6s} indisponible : {repr(e)[:200]}', flush=True)
    for nv, (la, lo) in V.items():
        s = f'  {nv:32s}'
        for n, g in G.items():
            v, la0, lo0, dj, di = g; j, i = int(round((la - la0) / dj)), int(round((lo - lo0) / di))
            if 0 <= j < v.shape[0] and 0 <= i < v.shape[1]: s += f' {n} {v[j, i]:8.1f}'
        print(s, flush=True)
