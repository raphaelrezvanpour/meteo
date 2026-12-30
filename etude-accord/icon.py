"""ICON-EU (DWD, CC BY 4.0) : séries passées aux stations, dans les données ouvertes d'Open-Meteo sur AWS (lecture partielle). Relève aussi ce qui existe."""
import s3fs, omfiles, json, os, time, datetime as dt, numpy as np
NT = []; HU = {int(dt.datetime.strptime(d, '%Y%m%d').replace(tzinfo=dt.timezone.utc).timestamp() // 3600) + h for d in json.load(open('etude-accord/runs.json')) for h in range(18, 97, 6)}
fs = s3fs.S3FileSystem(anon=True); B = 'openmeteo/data/dwd_icon_eu'; ST = json.load(open('etude-accord/st_montagne.json'))
V = [x.split('/')[-1] for x in fs.ls(B)]; print(V); R = {}
la, lo = (np.array([s[k] for s in ST]) for k in ('lat', 'lon'))
iy, ix = np.rint((la - 29.5) / .0625).astype(int), np.rint((lo + 23.5) / .0625).astype(int)
print(fs.ls(B + '/static') if 'static' in V else 'pas de static')
h = omfiles.OmFileReader.from_fsspec(fs, B + '/static/HSURF.om'); print('HSURF', h.shape); H = np.array(h[:, :] if len(h.shape) == 2 else h[...]); H = H.reshape(657, 1377); R['oro'] = H[iy, ix]
print('Mende, Chastreix…', [(s['nom'], s['alt'], round(float(o))) for s, o in list(zip(ST, R['oro']))[:6]])
for v in ('temperature_2m', 'freezing_level_height'):
    F = [x for x in fs.ls(f'{B}/{v}') if 'chunk_' in x]; C = sorted((int(x.split('chunk_')[1].split('.')[0]), x) for x in F); print(v, len(C), C[0][0], C[-1][0])
    y0, y1, x0, x1 = iy.min(), iy.max() + 1, ix.min(), ix.max() + 1; o = []
    def un(a):
        n, x = a; t = time.time(); g = f'/tmp/{v}{n}.om'
        try:
            nt = 0 if not NT else NT[0]
            if nt and not any(n * nt <= h < (n + 1) * nt for h in HU): return
            fs.get_file(x, g); r = omfiles.OmFileReader.from_path(g); nt = r.shape[-1]
            a = np.array(r[int(y0):int(y1), int(x0):int(x1), :])[iy - y0, ix - x0].astype('f4'); print('  ', n, r.shape, os.path.getsize(g) // 1000000, 'Mo', round(time.time() - t), 's', flush=True)
            if not NT: NT.append(nt)
            return n * nt, a
        except Exception as e: print('  ', n, repr(e)[:150], flush=True)
        finally:
            if os.path.exists(g): os.remove(g)
    from concurrent.futures import ThreadPoolExecutor
    if not NT: un(C[-1])
    with ThreadPoolExecutor(6) as ex: o = [x for x in ex.map(un, C) if x]
    if o: R[v] = np.concatenate([a for _, a in o], 1); R[v + '_h'] = np.concatenate([np.arange(s, s + a.shape[1]) for s, a in o]); print('  ', R[v].shape)
np.savez_compressed('r-icon.npz', ids=np.array([s['id'] for s in ST]), **R)
