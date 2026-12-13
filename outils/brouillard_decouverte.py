"""Essai (agent brouillard-soleil) : quels champs donnent les paquets AROME (0,01° et 0,025°), quels runs restent en ligne, quels champs donnent les observations horaires.
Ne publie rien ; tout part dans le journal."""
import datetime as dt, json, os, sys, time, requests, eccodes as ec
sys.path.insert(0, '.')
BASE = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt'
B2 = 'https://files.data.gouv.fr/meteofrance-pnt/pnt'
def chemin(run, res, pkg, ech): return f'{run}/arome/{res}/{pkg}/arome__{res}__{pkg}__{ech}__{run}.grib2'
def existe(p):
    for b in (BASE, B2):
        try:
            r = requests.get(f'{b}/{p}', timeout=30, headers={'Range': 'bytes=0-3'})
            if r.status_code == 206: return True
        except requests.RequestException: pass
    return False
def liste(p):
    for b in (BASE, B2):
        try:
            r = requests.get(f'{b}/{p}', timeout=180); r.raise_for_status(); break
        except Exception as e: print('  echec', b, e); r = None
    if r is None: print('ABSENT', p); return
    open('/tmp/f.grib2', 'wb').write(r.content); vu = []
    with open('/tmp/f.grib2', 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: (lambda: ec.codes_get(g, n))
            try: x = (ec.codes_get(g, 'shortName'), ec.codes_get(g, 'name'), ec.codes_get(g, 'discipline'), ec.codes_get(g, 'parameterCategory'), ec.codes_get(g, 'parameterNumber'), ec.codes_get(g, 'typeOfLevel'), ec.codes_get(g, 'level'), ec.codes_get(g, 'stepRange'))
            except Exception as e: x = ('?', repr(e)[:60])
            if x[:7] not in [v[:7] for v in vu]: vu.append(x)
            ec.codes_release(g)
    print('==', p.split('/')[-1], round(len(r.content) / 1e6, 1), 'Mo', len(vu), 'champs')
    for v in vu: print('   ', *v)
now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 3 * 3, minute=0, second=0, microsecond=0)
runs = []
for i in range(48):
    d = t - dt.timedelta(hours=3 * i); run = d.strftime('%Y-%m-%dT%H:00:00Z')
    a, b = existe(chemin(run, '001', 'SP1', '06H')), existe(chemin(run, '0025', 'SP1', '00H06H'))
    print('run', run, '001:', a, '0025:', b, flush=True); runs.append((run, a, b))
run = next(r for r, a, b in runs if a and b)
print('run utilisé', run)
for pkg in ('SP1', 'SP2', 'SP3'): liste(chemin(run, '0025', pkg, '07H12H'))
for pkg in ('SP1', 'SP2', 'SP3'): liste(chemin(run, '001', pkg, '06H'))
for pkg in ('IP1', 'HP1'): liste(chemin(run, '0025', pkg, '07H12H'))
K = os.environ.get('METEOFRANCE_CLE', '')
if K:
    H = {'apikey': K, 'accept': '*/*'}
    for v in ('v2', 'v1'):
        r = requests.get(f'https://public-api.meteofrance.fr/public/DPPaquetObs/{v}/paquet/horaire', params={'id-departement': '38', 'format': 'json'}, headers=H, timeout=60)
        print('obs', v, r.status_code)
        if r.status_code == 200:
            L = r.json(); cles = sorted({k for x in L for k in x}); print('cles obs horaires :', cles)
            for k in cles: print('  ', k, sum(x.get(k) is not None for x in L), '/', len(L))
            break
