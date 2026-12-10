import os, io, re, json, tarfile, zipfile, gzip, time, requests
K = os.environ['METEOFRANCE_CLE']; H = {'apikey': K, 'accept': '*/*'}; B = 'https://public-api.meteofrance.fr/public/DPPaquetRadar/v1'
def get(u, **kw):
    for i in range(3):
        try:
            r = requests.get(u, headers=H, timeout=120, **kw); print(r.status_code, len(r.content), r.headers.get('content-type'), u[len(B):]); return r
        except Exception as e: print('ERR', u, repr(e)[:80]); time.sleep(5)
for p in ['/mosaique/paquet', '/mosaique/paquet?maille=500', '/mosaique/paquet?maille=1000']:
    r = get(B + p)
    if r is not None and r.ok:
        b = r.content; print('   début', b[:8])
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b); print('   gzip ->', len(b), b[:8])
        try:
            t = tarfile.open(fileobj=io.BytesIO(b))
            for m in t.getmembers()[:40]: print('    ', m.name, m.size)
            m = [x for x in t.getmembers() if x.isfile()][0]; d = t.extractfile(m).read(); print('   premier fichier', m.name, d[:16])
            open('/tmp/radar1', 'wb').write(d)
            try:
                import h5py; f = h5py.File(io.BytesIO(d)); 
                def vis(n, o): print('      h5', n, getattr(o, 'shape', ''), getattr(o, 'dtype', ''), dict(list(o.attrs.items())[:12]) if hasattr(o, 'attrs') else '')
                f.visititems(vis); print('      racine', dict(f.attrs)); [print('      ', g, dict(f[g].attrs)) for g in ('where', 'what', 'how') if g in f]
            except Exception as e: print('   pas du HDF5 :', repr(e)[:150])
        except Exception as e: print('   pas un tar :', repr(e)[:150])
        break
