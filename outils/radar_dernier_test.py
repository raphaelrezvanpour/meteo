"""Essai rapide (ne publie rien) : autour de Saint-Pierre-de-Chartreuse, que voient la lame d'eau et la réflectivité (dBZ) de la mosaïque radar Météo-France ?"""
import os, io, gzip, requests, numpy as np, h5py
from pyproj import Transformer
K_ = os.environ['METEOFRANCE_CLE']; B = 'https://public-api.meteofrance.fr/public/DPRadar/v1/mosaiques/METROPOLE/observations'
LIEUX = [('Saint-Pierre-de-Chartreuse', 45.40, 5.81), ('Col de Porte', 45.293, 5.768), ('Grenoble', 45.188, 5.725), ('Chamrousse', 45.125, 5.876)]
for prod, ma in [('REFLECTIVITE', 1000), ('REFLECTIVITE', None)]:
    try:
        r = requests.get(f'{B}/{prod}/produit', params={'maille': ma} if ma else {}, headers={'apikey': K_}, timeout=60); print(prod, ma, r.status_code, r.text[:200] if r.status_code != 200 else ''); r.raise_for_status(); b = r.content
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        f = h5py.File(io.BytesIO(b)); w = f['where'].attrs; q = dict(f['dataset1/data1/what'].attrs); d = f['dataset1/data1/data'][()].astype('f4')
        wt = f['dataset1/what'].attrs; print(f'\n== {prod} {wt["enddate"].decode()} {wt["endtime"].decode()} quantité={q.get("quantity")} gain={q["gain"]} offset={q["offset"]} nodata={q["nodata"]} undetect={q["undetect"]}')
        vals = d[(d != q['nodata']) & (d != q['undetect'])] * q['gain'] + q['offset']; print('  valeurs non nulles : min', float(vals.min()) if vals.size else None, ' 5 plus petites distinctes', np.unique(vals)[:5])
        tr = Transformer.from_proj('+proj=longlat +datum=WGS84', w['projdef'].decode(), always_xy=True); x0, y0 = tr.transform(w['UL_lon'], w['UL_lat'])
        for n, la, lo in LIEUX:
            X, Y = tr.transform(lo, la); i = int((y0 - Y) / w['yscale']); j = int((X - x0) / w['xscale']); bx = d[i - 6:i + 7, j - 6:j + 7]
            ok = (bx != q['nodata']) & (bx != q['undetect']); v = np.where(ok, bx * q['gain'] + q['offset'], np.nan)
            vu = v * 12 if prod == 'LAME_D_EAU' else v
            print(f'  {n:28s} au point : {"rien" if not ok[6,6] else round(float(vu[6,6]),2)}   sur ~3 km : {int(ok.sum())} pixels avec écho, max {None if not ok.any() else round(float(np.nanmax(vu)),2)}', '(mm/h)' if prod == 'LAME_D_EAU' else '(dBZ)')
    except Exception as e: print(prod, 'erreur', repr(e)[:300])
