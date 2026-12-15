"""Essai (agent brouillard-nuit) : humidité, température, vent et nuages bas d'AROME 0,025° aux stations qui mesurent l'humidité ou la visibilité,
pour les runs de 00 h et 12 h du 5/12 au 15/12 (échéances 0 à 12 h). Sert à rejouer brHum (site/app.js) avec la piste « AROME proche de la saturation ».
Entrée : outils/brouillard_nuit_stations.json ({id: [lat, lon]}). Sortie : journal (lignes « DONNEESN » = gzip + base64 d'un JSON). Ne publie rien."""
import base64, datetime as dt, gzip, json, sys, tempfile, time, requests, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
BASE = ['https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt', 'https://files.data.gouv.fr/meteofrance-pnt/pnt']
VOULU = {'2t': 't', '2r': 'rh', '10u': 'u', '10v': 'v', 'lcc': 'cl'}


def chemin(run, pkg, blk): return f'{run}/arome/0025/{pkg}/arome__0025__{pkg}__{blk}__{run}.grib2'


def get(p):
    for e in range(6):
        try:
            r = requests.get(f'{BASE[e % 2]}/{p}', timeout=240)
            if r.status_code == 404 and e >= 1: print('  absent', p[-60:], flush=True); return None
            r.raise_for_status(); return r.content
        except Exception as x: print('  nouvel essai', p[-60:], repr(x)[:80], flush=True); time.sleep(3 * (e + 1))
    return None


def lit(b, la, lo):
    o = {}
    if b is None: return o
    with tempfile.NamedTemporaryFile(suffix='.grib2') as t:
        t.write(b); t.flush()
        with open(t.name, 'rb') as fh:
            while (g := ec.codes_grib_new_from_file(fh)) is not None:
                k = VOULU.get(ec.codes_get(g, 'shortName'))
                if k:
                    ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan
                    a, b0, dj, di = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees')
                    b0 -= 360 * (b0 > 180); s = 1 if ec.codes_get(g, 'jScansPositively') else -1
                    o[k, int(ec.codes_get(g, 'endStep'))] = map_coordinates(np.nan_to_num(v, nan=-999), [(la - a) / dj * s, (lo - b0) / di], order=1, mode='nearest')
                ec.codes_release(g)
    return o


def main():
    t0 = time.time(); ST = json.load(open('outils/brouillard_nuit_stations.json'))
    ids = sorted(ST); la = np.array([ST[i][0] for i in ids]); lo = np.array([ST[i][1] for i in ids])
    d0 = dt.datetime(2026, 12, 5, tzinfo=dt.timezone.utc); now = dt.datetime.now(dt.timezone.utc); runs = []
    while d0 + dt.timedelta(hours=5) < now: runs.append(d0); d0 += dt.timedelta(hours=12)
    print('runs :', [r.strftime('%d %Hh') for r in runs], len(ids), 'stations', flush=True)
    taches = [(r, blk) for r in runs for blk in ('00H06H', '07H12H')]

    def une(t):
        r, blk = t; run = r.strftime('%Y-%m-%dT%H:00:00Z'); o = {}
        for pkg in ('SP1', 'SP2'): o.update(lit(get(chemin(run, pkg, blk)), la, lo))
        print('  fait', run, blk, len(o), 'champs', round(time.time() - t0), 's', flush=True); return run, o
    R = {}
    with ThreadPoolExecutor(6) as ex:
        for run, o in ex.map(une, taches): R.setdefault(run, {}).update(o)
    out = dict(ids=ids, runs={})
    for run, o in R.items():
        steps = sorted({s for (_, s) in o})
        out['runs'][run] = {k: {str(s): [None if not np.isfinite(x) or x <= -998 else round(float(x), 1) for x in o[k, s]] for s in steps if (k, s) in o} for k in sorted({k for k, _ in o})}
    b = base64.b64encode(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9)).decode()
    print('taille', len(b), 'fini en', round(time.time() - t0), 's', flush=True)
    for i in range(0, len(b), 60000): print(f'DONNEESN {i // 60000:04d} {b[i:i + 60000]}')


if __name__ == '__main__': main()
