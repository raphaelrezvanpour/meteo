"""Relief (m) des trois ensembles sur la boîte de 0,5° de la France (51,5 N -> 41 N, 5,5 O -> 10 E) -> outils/relief_ens.json (ne change qu'avec les modèles)."""
import sys, json, numpy as np, requests, eccodes
sys.path.insert(0, 'outils'); import cartes_ensembles_ecmwf as EC
D = '20261208'; la = np.arange(51.5, 40.9, -.5); lo = np.arange(-5.5, 10.1, .5); Z = {}
for nom, ch in dict(ifs=f'{D}/00z/ifs/0p25/oper/{D}000000-0h-oper-fc', aifs=f'{D}/00z/aifs-ens/0p25/enfo/{D}000000-0h-enfo-cf').items():
    e = next(e for e in map(json.loads, EC.get(ch + '.index')[0].decode().splitlines()) if e['param'] == 'z' and e['levtype'] == 'sfc')
    Z[nom] = np.round(EC.decode(EC.get(ch + '.grib2', (e['_offset'], e['_offset'] + e['_length'] - 1))[0], la, lo)[0] / 9.80665).astype(int).tolist()
b = f'https://noaa-gefs-pds.s3.amazonaws.com/gefs.{D}/00/atmos/pgrb2ap5/gec00.t00z.pgrb2a.0p50.f000'
L = [l.split(':') for l in requests.get(b + '.idx', timeout=60).text.strip().splitlines()]; k = next(i for i, l in enumerate(L) if ':'.join(l[3:5]) == 'HGT:surface')
g = eccodes.codes_new_from_message(requests.get(b, headers={'Range': f'bytes={L[k][1]}-{int(L[k + 1][1]) - 1}'}, timeout=60).content)
Z['gefs'] = np.round(eccodes.codes_get_values(g).reshape(361, 720)[np.ix_(((90 - la) * 2).round().astype(int), ((lo % 360) * 2).round().astype(int))]).astype(int).tolist()
json.dump(Z, open('outils/relief_ens.json', 'w'), separators=(',', ':')); print({k: (np.min(v), np.max(v)) for k, v in Z.items()})
