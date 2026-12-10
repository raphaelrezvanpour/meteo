import os, io, gzip, tarfile, requests
K = os.environ['METEOFRANCE_CLE']; r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': K}, timeout=120); print(r.status_code, len(r.content))
t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content))); os.makedirs('sortie/radar', exist_ok=True)
for m in t.getmembers():
    if m.isfile() and 'IPRN20' in m.name: open('sortie/radar/' + os.path.basename(m.name), 'wb').write(t.extractfile(m).read()); print('gardé', m.name)
