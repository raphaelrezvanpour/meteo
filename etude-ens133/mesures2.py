"""Neige observée : fichiers horaires Météo-France (data.gouv, Licence Ouverte 2.0), T, humidité, pluie, temps présent, hauteurs de neige ; et relief des modèles
(GEFS HGT:surface, IFS z) aux stations. Sortie : mesures2.json.gz, relief.json"""
import requests, json, gzip, io, csv, sys, re, numpy as np, eccodes
R = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/', timeout=60).json()['resources']
ST = json.load(open('etude-icon-fin/stations_etude.json', encoding='utf-8')); ids = {s['id'] for s in ST}
MONT = {'01','04','05','06','09','15','25','26','31','38','39','42','43','48','63','64','65','66','67','68','70','73','74','83','88','90','20','2A','2B','07','11','12','19','23','30','03','69','71','21'}
C = ['T', 'U', 'RR1', 'WW', 'NEIGETOT', 'HNEIGEF', 'HNEIGEFI1', 'TW', 'TD']; M = {}; S = {}
deps = sorted({i[:2] for i in ids} | MONT)
for dep in deps:
    rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])[-1:]
    for x in rs:
        b = b''
        for k in range(4):
            try: b = requests.get(x['url'], timeout=300).content; break
            except requests.RequestException: pass
        if not b: continue
        f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
        rd = csv.reader(f, delimiter=';'); h = next(rd)
        if dep == deps[0]: print(h)
        g = lambda r, c: (float(r[h.index(c)].replace(',', '.')) if c in h and r[h.index(c)] not in ('', None) else None)
        n = 0
        for r in rd:
            d = r[h.index('AAAAMMJJHH')]; i = r[h.index('NUM_POSTE')]
            if not ('20260101' <= d[:8] <= '20261231'): continue
            alt = g(r, 'ALTI') or 0
            if i not in ids and alt < 500: continue
            if d[4:6] in ('05', '06', '07', '08', '09'): continue
            v = [g(r, c) for c in C]
            if v[0] is None and v[2] is None: continue
            S[i] = [r[h.index('NOM_USUEL')], float(r[h.index('LAT')]), float(r[h.index('LON')]), alt]
            M.setdefault(i, {})[f'{d[:4]}-{d[4:6]}-{d[6:8]}T{d[8:10]}'] = v; n += 1
        print(dep, n, flush=True)
M = {i: v for i, v in M.items() if sum(x[2] is not None for x in v.values()) > 1500 and sum(x[0] is not None for x in v.values()) > 1500}
json.dump(dict(champs=C, st={i: S[i] for i in M}, m=M), gzip.open('mesures2.json.gz', 'wt'), separators=(',', ':'))
print('stations', len(M), 'dont >=700 m', sum(S[i][3] >= 700 for i in M))
# relief
def grib(u, clef=None, js=None):
    if js: L = [json.loads(l) for l in requests.get(js, timeout=60).text.splitlines()]; e = next(e for e in L if clef(e)); rg = (e['_offset'], e['_offset'] + e['_length'] - 1)
    else:
        L = [l.split(':') for l in requests.get(u + '.idx', timeout=60).text.strip().splitlines()]; k = next(i for i, l in enumerate(L) if ':'.join(l[3:5]) == clef); rg = (int(L[k][1]), int(L[k + 1][1]) - 1)
    g = eccodes.codes_new_from_message(requests.get(u, headers={'Range': f'bytes={rg[0]}-{rg[1]}'}, timeout=60).content)
    ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj'); o0 = eccodes.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
    return eccodes.codes_get_values(g).reshape(nj, ni), o0
la = np.arange(51.5, 40.9, -.5); lo = np.arange(-5.5, 10.1, .5); Z = {}
D = '20261208'
for nom, a in dict(gefs=(f'https://noaa-gefs-pds.s3.amazonaws.com/gefs.{D}/00/atmos/pgrb2ap5/gec00.t00z.pgrb2a.0p50.f000', 'HGT:surface'), gfs=(f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{D}/00/atmos/gfs.t00z.pgrb2.0p50.f000', 'HGT:surface')).items():
    try: v, o = grib(*a); Z[nom] = v[np.ix_(((90 - la) / .5).round().astype(int), (((lo - o) % 360) / .5).round().astype(int))]
    except Exception as e: print(nom, repr(e)[:200])
for nom, ch in dict(ifs=f'{D}/00z/ifs/0p25/oper/{D}000000-0h-oper-fc', aifs=f'{D}/00z/aifs-ens/0p25/enfo/{D}000000-0h-enfo-cf').items():
    B = 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com/'
    try: v, o = grib(B + ch + '.grib2', lambda e: e.get('param') == 'z' and e.get('levtype') == 'sfc', B + ch + '.index'); Z[nom] = v[np.ix_(((90 - la) / .25).round().astype(int), (((lo - o) % 360) / .25).round().astype(int))] / 9.80665
    except Exception as e: print(nom, repr(e)[:200])
json.dump(dict(la=la.tolist(), lo=lo.tolist(), **{k: np.round(v, 0).tolist() for k, v in Z.items()}), open('relief.json', 'w')); print({k: (float(v.min()), float(v.max())) for k, v in Z.items()})
