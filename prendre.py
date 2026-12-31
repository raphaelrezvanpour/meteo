import gzip, io, os, requests, h5py, numpy as np
r = requests.get('https://public-api.meteofrance.fr/public/DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit', params={'maille': 500}, headers={'apikey': os.environ['METEOFRANCE_CLE']}, timeout=60)
r.raise_for_status(); b = r.content
if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
f = h5py.File(io.BytesIO(b)); q = dict(f['dataset1/data1/what'].attrs); w = dict(f['where'].attrs); t = dict(f['dataset1/what'].attrs)
d = f['dataset1/data1/data'][()]; print(d.shape, d.dtype, q, w, t)
s = lambda x: x.decode() if isinstance(x, bytes) else x.item() if hasattr(x, 'item') else x
np.savez_compressed('brut.npz', d=d, q=str({k: s(v) for k, v in q.items()}), w=str({k: s(v) for k, v in w.items()}), t=str({k: s(v) for k, v in t.items()}))
