"""ICON-EU (DWD, CC BY 4.0) : séries passées aux stations, dans les données ouvertes d'Open-Meteo sur AWS (lecture partielle). Relève aussi ce qui existe."""
import s3fs, omfiles, json, numpy as np
fs = s3fs.S3FileSystem(anon=True); B = 'openmeteo/data/dwd_icon_eu'; ST = json.load(open('etude-accord/st_montagne.json'))
V = [x.split('/')[-1] for x in fs.ls(B)]; print(V); R = {}
la, lo = (np.array([s[k] for s in ST]) for k in ('lat', 'lon'))
iy, ix = np.rint((la - 29.5) / .0625).astype(int), np.rint((lo + 23.5) / .0625).astype(int)
print(fs.ls(B + '/static') if 'static' in V else 'pas de static')
h = omfiles.OmFileReader.from_fsspec(fs, B + '/static/HSURF.om'); print('HSURF', h.shape); H = np.array(h[:, :] if len(h.shape) == 2 else h[...]); H = H.reshape(657, 1377); R['oro'] = H[iy, ix]
print('Mende, Chastreix…', [(s['nom'], s['alt'], round(float(o))) for s, o in list(zip(ST, R['oro']))[:6]])
for v in ('temperature_2m', 'freezing_level_height', 'precipitation'):
    F = [x for x in fs.ls(f'{B}/{v}') if 'chunk_' in x]; C = sorted((int(x.split('chunk_')[1].split('.')[0]), x) for x in F); print(v, len(C), C[0][0], C[-1][0])
    y0, y1, x0, x1 = iy.min(), iy.max() + 1, ix.min(), ix.max() + 1; o = []
    for n, x in C:
        try:
            r = omfiles.OmFileReader.from_fsspec(fs, x); nt = r.shape[-1]
            if (n + 1) * nt * 3600 < 1767225600 - 864000: continue     # avant fin décembre 2025
            if not o: print('  forme', r.shape)
            a = np.array(r[int(y0):int(y1), int(x0):int(x1), :])[iy - y0, ix - x0]; o.append((n * nt, a.astype('f4')))
        except Exception as e: print('  ', n, repr(e)[:150])
    if o: R[v] = np.concatenate([a for _, a in o], 1); R[v + '_h'] = np.concatenate([np.arange(s, s + a.shape[1]) for s, a in o]); print('  ', R[v].shape)
np.savez_compressed('r-icon.npz', ids=np.array([s['id'] for s in ST]), **R)
