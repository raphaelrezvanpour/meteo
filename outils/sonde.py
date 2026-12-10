import os, io, gzip, tarfile, requests, numpy as np, eccodes as ec
K = os.environ['METEOFRANCE_CLE']; r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': K}, timeout=120)
t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content))); os.makedirs('sortie/radar', exist_ok=True)
for m in t.getmembers():
    if m.isfile() and 'IMFR27' in m.name:
        b = gzip.decompress(t.extractfile(m).read()); open('sortie/radar/' + os.path.basename(m.name)[:-3], 'wb').write(b); print('gardé', m.name, len(b))
f = sorted(x for x in os.listdir('sortie/radar') if 'IMFR27' in x)[-1]; b = open('sortie/radar/' + f, 'rb').read()
h = ec.codes_bufr_new_from_samples('BUFR4'); ec.codes_release(h)
h = ec.codes_new_from_message(b); ec.codes_set(h, 'unpack', 1)
it = ec.codes_bufr_keys_iterator_new(h); ks = []
while ec.codes_bufr_keys_iterator_next(it): ks.append(ec.codes_bufr_keys_iterator_get_name(it))
print(len(ks), ks[:80])
for k in ks:
    try:
        n = ec.codes_get_size(h, k)
        if n > 1000: v = ec.codes_get_array(h, k); print('GRAND', k, n, np.nanmin(v), np.nanmax(v), np.unique(np.round(v[(v < 1e30)], 1))[:30])
        elif n < 4: print(k, ec.codes_get_array(h, k) if n > 1 else ec.codes_get(h, k))
    except Exception as e: pass
