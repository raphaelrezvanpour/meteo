"""Étude jetable (agent-jours, 16/12) : limite pluie-neige d'après les profils IFS, comparée à celle d'AROME (lpn.json, z30 / z80).
Lit lpn.json et previsions.json de la branche donnees-essai (dossier d/), télécharge pour les mêmes heures (toutes les 3 h) les niveaux de pression
d'IFS (température, humidité, géopotentiel) et la surface (2 m, pluie), aux cases de 0,1° où AROME donne une limite. Sortie : sortie/etude_lpn.npz."""
import json, base64, datetime as dt, time, os
import numpy as np, requests, eccodes as ec
from scipy.ndimage import map_coordinates
L = json.load(open('d/lpn.json')); P = json.load(open('d/previsions.json'))
B = np.frombuffer(base64.b64decode(L['m']), 'uint8').reshape(L['n'], 2, L['nj'], L['ni'])
t0 = dt.datetime.fromisoformat(L['t0'].replace('Z', '+00:00')); ra = dt.datetime.fromisoformat(P['run'].replace('Z', '+00:00'))
NIV = (1000, 925, 850, 700, 600)
def run_ok(d):
    u = f'https://data.ecmwf.int/forecasts/{d:%Y%m%d}/{d.hour:02d}z/ifs/0p25/oper/{d:%Y%m%d}{d.hour:02d}0000-54h-oper-fc.index'
    return requests.get(u, timeout=30).status_code == 200
d = ra.replace(hour=ra.hour // 12 * 12)
while not run_ok(d): d -= dt.timedelta(hours=12)
print('AROME', ra, 'lpn t0', t0, 'heures', L['n'], '; IFS', d, flush=True)
gla, glo = L['la0'] - L['pas'] * np.arange(L['nj']), L['lo0'] + L['pas'] * np.arange(L['ni'])
LA, LO = np.meshgrid(gla, glo, indexing='ij')
out = {k: [] for k in ('h', 'j', 'i', 'a', 'b', 'T', 'R', 'Z', 't2', 'd2', 'tp3', 'sf3')}
tps = time.time(); prev = None
for s in range(3, 58, 3):
    v = d + dt.timedelta(hours=s); h = round((v - t0).total_seconds() / 3600)
    if h < 0 or h >= L['n']: continue
    u = lambda e: f'https://data.ecmwf.int/forecasts/{d:%Y%m%d}/{d.hour:02d}z/ifs/0p25/oper/{d:%Y%m%d}{d.hour:02d}0000-{s}h-oper-fc.{e}'
    idx = [json.loads(l) for l in requests.get(u('index'), timeout=60).text.splitlines()]
    E = [e for e in idx if (e['levtype'] == 'pl' and e['param'] in ('t', 'r', 'gh') and int(e.get('levelist') or 0) in NIV) or (e['levtype'] == 'sfc' and e['param'] in ('2t', '2d', 'tp', 'sf'))]
    o = {}
    for e in E:
        q = requests.get(u('grib2'), headers={'Range': f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"}, timeout=90)
        g = ec.codes_new_from_message(q.content); f = ec.codes_get_values(g).reshape(721, 1440); ec.codes_release(g)
        o[e['param'] + (str(int(e['levelist'])) if e['levtype'] == 'pl' else '')] = map_coordinates(f, [(90 - LA) / .25, ((LO + 180) % 360) / .25], order=1, mode='grid-wrap')
    a, b = B[h, 0], B[h, 1]; m = a < 254
    if prev is None: prev = {k: np.zeros_like(o[k]) for k in ('tp', 'sf')}   # s = 3 : cumul depuis 0 h
    tp3, sf3 = (o['tp'] - prev['tp']) * 1000, (o['sf'] - prev['sf']) * 1000; prev = {k: o[k] for k in ('tp', 'sf')}
    jj, ii = np.nonzero(m)
    out['h'] += [h] * len(jj); out['j'] += list(jj); out['i'] += list(ii); out['a'] += list(a[m] * 20.); out['b'] += list(np.where(b[m] < 254, b[m] * 20., np.nan))
    out['T'] += list(np.stack([o[f't{n}'][m] - 273.15 for n in NIV], 1)); out['R'] += list(np.stack([o[f'r{n}'][m] for n in NIV], 1)); out['Z'] += list(np.stack([o[f'gh{n}'][m] for n in NIV], 1))
    out['t2'] += list(o['2t'][m] - 273.15); out['d2'] += list(o['2d'][m] - 273.15); out['tp3'] += list(tp3[m]); out['sf3'] += list(sf3[m])
    print('échéance', s, 'heure lpn', h, 'cases', int(m.sum()), 'champs', len(o), 'en', round(time.time() - tps), 's', flush=True)
os.makedirs('sortie', exist_ok=True)
np.savez_compressed('sortie/etude_lpn.npz', **{k: np.array(v, 'f4') for k, v in out.items()}, ifs=str(d), arome=str(ra))
print('fini :', len(out['h']), 'cas en', round(time.time() - tps), 's', flush=True)
