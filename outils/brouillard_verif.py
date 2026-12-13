"""Essai (agent brouillard-soleil) : champs AROME 0,025° aux stations qui mesurent la visibilité ou l'ensoleillement, pour plusieurs runs passés.
Sortie : journal (lignes « DONNEES » = gzip + base64 d'un JSON). Ne publie rien."""
import base64, datetime as dt, gzip, io, json, os, sys, time, requests, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
BASE = ['https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt', 'https://files.data.gouv.fr/meteofrance-pnt/pnt']
def chemin(run, res, pkg, ech): return f'{run}/arome/{res}/{pkg}/arome__{res}__{pkg}__{ech}__{run}.grib2'
def get(p):
    for e in range(6):
        try:
            r = requests.get(f'{BASE[e % 2]}/{p}', timeout=180); r.raise_for_status(); return r.content
        except Exception as x: print('  nouvel essai', p[-50:], repr(x)[:80], flush=True); time.sleep(3 * (e + 1))
    return None
VOULU = {('2t',): 't', ('2r',): 'rh', ('10u',): 'u', ('10v',): 'v', ('ssrd',): 'ssrd', ('2d',): 'td', ('lcc',): 'cl', ('mcc',): 'cm', ('hcc',): 'ch', ('blh',): 'blh', ('ssr',): 'ssr', ('ssrc',): 'ssrc', (6, 1): 'tcc'}
def lit(b, la, lo):
    o = {}
    if b is None: return o
    for m in iter(lambda: None, 1):
        break
    f = io.BytesIO(b)
    while True:
        g = ec.codes_new_from_message(b) if False else None
        break
    import tempfile
    with tempfile.NamedTemporaryFile(suffix='.grib2') as t:
        t.write(b); t.flush()
        with open(t.name, 'rb') as fh:
            while (g := ec.codes_grib_new_from_file(fh)) is not None:
                sn = ec.codes_get(g, 'shortName'); k = VOULU.get((sn,)) or VOULU.get((ec.codes_get(g, 'parameterCategory'), ec.codes_get(g, 'parameterNumber'))) if ec.codes_get(g, 'discipline') == 0 else None
                if sn == 'unknown' and (ec.codes_get(g, 'parameterCategory'), ec.codes_get(g, 'parameterNumber')) != (6, 1): k = None
                if k:
                    ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan
                    a, b0, dj, di = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees')
                    b0 -= 360 * (b0 > 180); s = 1 if ec.codes_get(g, 'jScansPositively') else -1
                    o[k, int(ec.codes_get(g, 'endStep'))] = map_coordinates(np.nan_to_num(v, nan=-999), [(la - a) / dj * s, (lo - b0) / di], order=1, mode='nearest')
                ec.codes_release(g)
    return o
def main():
    t0 = time.time(); ST = {}
    L = json.load(gzip.open('/tmp/obs.json.gz', 'rt'))
    for x in L:
        if x.get('vv') is not None: ST[x['geo_id_insee']] = (x['lat'], x['lon'])
    print('stations visibilité (historique) :', len(ST), flush=True)
    OB = [x for x in L if x['geo_id_insee'] in ST]
    K = os.environ.get('METEOFRANCE_CLE', ''); LIVE = []
    if K:
        H = {'apikey': K, 'accept': '*/*'}
        for d in [f'{i:02d}' for i in range(1, 96) if i != 20] + ['2A', '2B']:
            for e in range(3):
                try: r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetObs/v2/paquet/horaire', params={'id-departement': d, 'format': 'json'}, headers=H, timeout=60)
                except requests.RequestException: time.sleep(5); continue
                if r.status_code == 429: time.sleep(15); continue
                if r.status_code == 200: LIVE += [{k: x.get(k) for k in ('geo_id_insee', 'lat', 'lon', 'validity_time', 't', 'td', 'u', 'ff', 'vv', 'n', 'insolh', 'ray_glo01', 'rr1')} for x in r.json() if x.get('insolh') is not None or x.get('vv') is not None]
                break
            time.sleep(.65)
        for x in LIVE: ST.setdefault(x['geo_id_insee'], (x['lat'], x['lon']))
        print('obs du jour (insolh ou vv) :', len(LIVE), 'mesures', len({x['geo_id_insee'] for x in LIVE if x.get('insolh') is not None}), 'stations ensoleillement', round(time.time() - t0), 's', flush=True)
    ids = sorted(ST); la = np.array([ST[i][0] for i in ids]); lo = np.array([ST[i][1] for i in ids])
    now = dt.datetime.now(dt.timezone.utc); runs = []
    d = (now - dt.timedelta(days=5, hours=12)).replace(hour=0, minute=0, second=0, microsecond=0)
    while d + dt.timedelta(hours=7) < now:
        runs.append((d, 12)); d += dt.timedelta(hours=12)
    last = now.replace(hour=now.hour // 3 * 3, minute=0, second=0, microsecond=0) - dt.timedelta(hours=6)
    if last > runs[-1][0]: runs.append((last, 6))
    print('runs :', [r.strftime('%d %Hh') for r, _ in runs], flush=True)
    taches = [(r, n, blk) for r, n in runs for blk in (['00H06H', '07H12H'] if n == 12 else ['00H06H'])]
    def une(t):
        r, n, blk = t; run = r.strftime('%Y-%m-%dT%H:00:00Z'); o = {}
        for pkg in ('SP1', 'SP2', 'SP3'): o.update(lit(get(chemin(run, '0025', pkg, blk)), la, lo))
        print('  fait', run, blk, len(o), 'champs', round(time.time() - t0), 's', flush=True); return run, o
    R = {}
    with ThreadPoolExecutor(4) as ex:
        for run, o in ex.map(une, taches): R.setdefault(run, {}).update(o)
    out = dict(ids=ids, la=la.round(4).tolist(), lo=lo.round(4).tolist(), runs={})
    for run, o in R.items():
        steps = sorted({s for (_, s) in o}); out['runs'][run] = {k: {str(s): [None if not np.isfinite(x) or x <= -998 else round(float(x), 1) for x in o[k, s]] for s in steps if (k, s) in o} for k in sorted({k for k, _ in o})}
    out['obs'] = [[x['geo_id_insee'], x['validity_time'], x.get('vv'), x.get('t'), x.get('u'), x.get('ff'), x.get('n'), x.get('rr1')] for x in OB if x.get('vv') is not None]
    out['live'] = LIVE
    b = base64.b64encode(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9)).decode()
    print('taille', len(b), flush=True)
    for i in range(0, len(b), 60000): print(f'DONNEES {i // 60000:04d} {b[i:i + 60000]}')
    # IFS : champs ouverts (rayonnement, nuages par étage ?)
    try:
        B = 'https://data.ecmwf.int/forecasts'; d = now - dt.timedelta(hours=12); z = d.hour // 12 * 12
        u = f'{B}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-24h-oper-fc.index'
        P = sorted({(json.loads(l)['param'], json.loads(l)['levtype']) for l in requests.get(u, timeout=60).text.splitlines() if l.strip()})
        print('IFS champs sfc :', [p for p, lt in P if lt == 'sfc'])
    except Exception as e: print('IFS index', repr(e)[:100])
    print('fini en', round(time.time() - t0), 's')
if __name__ == '__main__': main()
