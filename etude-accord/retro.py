"""Étude (30/12, accord de Raph) : température en montagne et iso 0 quand il tombe quelque chose. IFS (CEPMMT, CC BY 4.0) et GFS (NOAA), anciens runs de 00 UTC,
aux stations de montagne : température à 2 m et relief de chaque modèle, profil d'IFS, iso 0 de GFS. Ne publie rien, ne touche à aucune donnée du site."""
import sys, os, json, re, time, threading, datetime as dt, numpy as np, requests, eccodes
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'outils'); import cartes_ensembles_ecmwf as EC
from scipy.ndimage import map_coordinates
D, OUT = sys.argv[1:3]; PAS = list(range(108, 241, 6)); NIV = (1000, 925, 850, 700, 600, 500); ST = json.load(open('etude-accord/st_montagne.json'))
la, lo = (np.array([s[k] for s in ST]) for k in ('lat', 'lon')); N = len(ST); DEC = threading.Lock(); R = {}
def put(k, j, v): R.setdefault(k, np.full((len(PAS), N), np.nan, 'f4'))[j] = v
def dec(b, dep):   # dep : longitude de la première colonne (-180 IFS, 0 GFS)
    with DEC:
        g = eccodes.codes_new_from_message(b); ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj'); v = eccodes.codes_get_values(g).reshape(nj, ni); m = eccodes.codes_get(g, 'missingValue'); eccodes.codes_release(g)
    v = np.where(v == m, np.nan, v); return map_coordinates(v, [(90 - la) / .25, ((lo - dep) % 360) / .25], order=1, mode='grid-wrap')
def ifs(a):
    j, s = a; ch = f'{D}/00z/ifs/0p25/oper/{D}000000-{s}h-oper-fc'; b = EC.get(ch + '.index')[0]
    if not b: return
    for l in b.decode().splitlines():
        e = json.loads(l); p = e['param']; sfc = e['levtype'] == 'sfc'
        k = p if sfc and (p in ('2t', 'tp', 'sf') or p == 'z') else p + str(e.get('levelist')) if e['levtype'] == 'pl' and p in ('t', 'gh', 'r') and int(e['levelist']) in NIV else None
        if k:
            x = EC.get(ch + '.grib2', (e['_offset'], e['_offset'] + e['_length'] - 1))[0]
            if x:
                if j is None: 
                    if k == 'z': R['ifs_oro'] = dec(x, -180) / 9.80665
                else: put('ifs_' + k, j, dec(x, -180))
def gfs(a):
    j, s = a; u = f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{D}/00/atmos/gfs.t00z.pgrb2.0p25.f{s:03d}'
    for t in range(4):
        try: L = [l.split(':') for l in requests.get(u + '.idx', timeout=60).text.strip().splitlines()]; break
        except requests.RequestException: time.sleep(3); L = []
    for i, l in enumerate(L):
        c = {'APCP:surface': 'p', 'TMP:2 m above ground': 't', 'HGT:surface': 'oro', 'HGT:highest tropospheric freezing level': 'z0'}.get(':'.join(l[3:5]))
        if not c: continue
        q = re.match(r'(\d+)-(\d+) hour', l[5]); 
        if c == 'p' and not (q and int(q.group(1)) == s - 6): continue
        for t in range(4):
            try:
                r = requests.get(u, headers={'Range': f'bytes={l[1]}-{int(L[i + 1][1]) - 1}'}, timeout=60)
                if r.status_code == 206: put('gfs_' + c, j, dec(r.content, 0)); break
            except requests.RequestException: pass
            time.sleep(2)
T = list(enumerate(PAS))
with ThreadPoolExecutor(8) as ex: list(ex.map(gfs, T)); list(ex.map(ifs, T + [(None, 0)]))
np.savez_compressed(OUT, run=D, pas=np.array(PAS), ids=np.array([s['id'] for s in ST]), alt=np.array([s['alt'] for s in ST]), **R)
print(D, {k: round(float(np.isfinite(v).mean()), 2) for k, v in R.items()})
