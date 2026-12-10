import os, re, requests
K = os.environ.get('METEOFRANCE_CLE', ''); H = {'apikey': K, 'accept': '*/*'}; B = 'https://public-api.meteofrance.fr/public'
def get(u, n=300):
    for i in range(3):
        try: r = requests.get(u, headers=H, timeout=90); break
        except Exception as e: r = None; err = repr(e)[:80]
    if r is None: print('ERR', u[len(B):][:90], err); return None
    t = r.headers.get('content-type', ''); print(r.status_code, len(r.content), t[:30], u[len(B):][:110]); 
    if 'json' in t or 'xml' in t or 'text' in t or 'csv' in t: print('   ', r.text[:n].replace('\n', ' '))
    return r
get(f'{B}/DPObs/v2/liste-stations', 400)
get(f'{B}/DPPaquetObs/v2/paquet/horaire?id-departement=38&format=json', 600)
get(f'{B}/DPPaquetRadar/v1/liste-stations', 300)
r = get(f'{B}/DPPaquetRadar/v1/mosaique/paquet')
if r is not None and r.status_code == 200: open('/tmp/radar.bin', 'wb').write(r.content); import zipfile, tarfile, io; 
for ap, w in (('aromepi', 'MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS'), ('aromepi', 'MF-NWP-HIGHRES-AROMEPI-0025-FRANCE-WCS'), ('pearome', 'MF-NWP-HIGHRES-PEAROME-0025-FRANCE-WCS'), ('pearome', 'MF-NWP-HIGHRES-PEARO-0025-FRANCE-WCS')):
    r = get(f'{B}/{ap}/1.0/wcs/{w}/GetCapabilities?service=WCS&version=2.0.1&language=fre', 200)
    if r is not None and r.status_code == 200:
        ids = re.findall(r'<wcs:CoverageId>([^<]+)</wcs:CoverageId>', r.text); print('    couvertures :', len(ids), sorted({re.sub(r'___.*', '', i) for i in ids})[:40]); print('    exemple :', [i for i in ids if 'PRECIP' in i or 'TOTAL_PRECIPITATION' in i][:3])
